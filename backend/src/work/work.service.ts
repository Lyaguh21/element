import {
  homeworkDeadline,
  workIds,
  lessonDone,
  type CourseBundle,
  type CourseNode,
} from "../learning/import-contracts.js";
import { metered } from "../learning/ai-limit.js";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Database } from "../database.js";
import type {
  Account,
  Prisma,
  WorkPurpose,
} from "../generated/prisma/client.js";
import { validateTestDraft } from "../learning/import-contracts.js";
import type { DraftQuestion } from "../learning/import-contracts.js";
import { gradeWork, maximumScore, readAnswers } from "./work-scoring.js";
import type { Answer } from "./work-scoring.js";
import { queueTelegram } from "../telegram/telegram-events.js";
import { OpenRouter } from "../learning/openrouter.js";

const include = {
  assignment: true,
  root: { select: { assignmentId: true, homeworkId: true } },
  student: { select: { account: { select: { name: true } } } },
} as const;
type Delivery = Prisma.WorkDeliveryGetPayload<{ include: typeof include }>;

function cutoff({ assignment, startedAt }: Delivery) {
  const due = assignment.dueAt?.getTime() ?? Infinity;
  const timer =
    startedAt && assignment.durationMinutes
      ? startedAt.getTime() + assignment.durationMinutes * 60_000
      : Infinity;
  const boundary = Math.min(due, timer);
  return Number.isFinite(boundary) ? new Date(boundary) : null;
}

function summary(delivery: Delivery) {
  const {
    id,
    assignment,
    student,
    startedAt,
    submittedAt,
    reviewedAt,
    score,
    version,
  } = delivery;
  const until = cutoff(delivery);
  return {
    id,
    homeworkId: delivery.homeworkId,
    title: assignment.title,
    courseTitle: assignment.courseTitle,
    student: student.account.name,
    createdAt: assignment.createdAt,
    dueAt: assignment.dueAt,
    durationMinutes: assignment.durationMinutes,
    startedAt,
    submittedAt,
    reviewedAt,
    cutoff: until,
    score,
    maximum: maximumScore(assignment.questions as DraftQuestion[]),
    questionCount: (assignment.questions as DraftQuestion[]).length,
    version,
    purpose: assignment.purpose,
    rootId: delivery.rootId ?? id,
    expired: !!until && until.getTime() <= Date.now(),
  };
}

function detail(delivery: Delivery, tutor: boolean) {
  const questions = delivery.assignment.questions as DraftQuestion[];
  const submitted = !!delivery.submittedAt;
  const visibleResult =
    submitted &&
    (!delivery.assignment.durationMinutes || !!delivery.reviewedAt);
  const waiting = submitted && !visibleResult;
  const points =
    submitted && (tutor || visibleResult)
      ? delivery.reviewedAt &&
        delivery.reviewPoints?.length === questions.length
        ? delivery.reviewPoints
        : gradeWork(questions, delivery.answers as Answer[]).points
      : undefined;
  return {
    ...summary(delivery),
    ...(!tutor && waiting ? { score: null } : {}),
    feedback: delivery.feedback,
    answers: !tutor && waiting ? [] : delivery.answers,
    questions: tutor
      ? questions
      : !delivery.startedAt || waiting
        ? []
        : questions.map(({ type, text, ...question }) => {
            if (
              visibleResult &&
              type !== "long_answer" &&
              type !== "file_answer"
            )
              return { type, text, ...question };
            return {
              type,
              text,
              imageId: question.imageId,
              extraImages: question.extraImages,
              maxScore: question.maxScore,
              ...("options" in question ? { options: question.options } : {}),
              ...("headers" in question
                ? { headers: question.headers, rows: question.rows }
                : {}),
              ...("statements" in question
                ? { statements: question.statements }
                : {}),
              ...("left" in question ? { left: question.left } : {}),
            };
          }),
    points,
  };
}

@Injectable()
export class WorkService {
  constructor(
    private readonly db: Database,
    private readonly openRouter: OpenRouter,
  ) {}

  async templates(cabinetId: string) {
    const tests = await this.db.courseTest.findMany({
      where: { isHomework: false, course: { cabinetId } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        durationMinutes: true,
        questions: true,
        course: { select: { title: true } },
      },
    });
    return tests
      .filter(
        ({ questions }) => Array.isArray(questions) && questions.length > 0,
      )
      .map(({ questions, course, ...test }) => ({
        ...test,
        courseTitle: course.title,
        questionCount: (questions as DraftQuestion[]).length,
      }));
  }

  async issue(
    cabinetId: string,
    input: {
      testId: string;
      studentIds: string[];
      groupIds: string[];
      dueAt: Date | null;
      timed: boolean;
    },
  ) {
    return this.db.$transaction(async (tx) => {
      const test = await tx.courseTest.findFirst({
        where: { isHomework: false, id: input.testId, course: { cabinetId } },
        include: { course: { select: { title: true } } },
      });
      if (!test) throw new NotFoundException("Пробник не найден");
      const valid = validateTestDraft({ questions: test.questions });
      if (!valid.value)
        throw new BadRequestException(
          "Сначала сохраните пробник с вопросами и правильными ответами",
        );
      const [students, groups] = await Promise.all([
        tx.studentProfile.findMany({
          where: { cabinetId, archived: false, id: { in: input.studentIds } },
          select: { id: true },
        }),
        tx.studyGroup.findMany({
          where: { cabinetId, id: { in: input.groupIds } },
          select: {
            id: true,
            members: {
              where: { student: { archived: false } },
              select: { studentId: true },
            },
          },
        }),
      ]);
      if (
        students.length !== input.studentIds.length ||
        groups.length !== input.groupIds.length
      )
        throw new BadRequestException("Некоторые получатели недоступны");
      const ids = [
        ...new Set([
          ...students.map(({ id }) => id),
          ...groups.flatMap(({ members }) =>
            members.map(({ studentId }) => studentId),
          ),
        ]),
      ];
      if (!ids.length || ids.length > 100)
        throw new BadRequestException(
          "Выберите от 1 до 100 активных получателей",
        );
      const questions = valid.value.questions;
      const assignment = await tx.workAssignment.create({
        data: {
          cabinetId,
          title: test.title,
          courseTitle: test.course.title,
          dueAt: input.dueAt,
          durationMinutes:
            input.timed && test.durationMinutes ? test.durationMinutes : null,
          questions,
        },
        select: { id: true },
      });
      await tx.workDelivery.createMany({
        data: ids.map((studentId) => ({
          cabinetId,
          assignmentId: assignment.id,
          studentId,
          answers: questions.map(() => null),
          sourceGroupIds: groups
            .filter(({ members }) =>
              members.some((member) => member.studentId === studentId),
            )
            .map(({ id }) => id),
        })),
      });
      if (process.env.TELEGRAM_BOT_TOKEN) {
        const deliveries = await tx.workDelivery.findMany({
          where: {
            assignmentId: assignment.id,
            student: {
              account: {
                enabled: true,
                mustChangePassword: false,
                telegram: { chatId: { not: null } },
              },
            },
          },
          select: { id: true, studentId: true },
        });
        if (deliveries.length)
          await tx.telegramNotice.createMany({
            data: deliveries.map((delivery) => ({
              accountId: delivery.studentId,
              kind: "ASSIGNED",
              eventKey: "assigned@" + delivery.id,
              path: "/student/work/" + delivery.id,
            })),
            skipDuplicates: true,
          });
      }
      return { id: assignment.id, recipients: ids.length };
    });
  }

  private async ownStudent(account: Account) {
    if (
      !account.cabinetId ||
      account.mustChangePassword ||
      !["STUDENT", "PARENT"].includes(account.role)
    )
      throw new ForbiddenException();
    const student = await this.db.studentProfile.findFirst({
      where: {
        cabinetId: account.cabinetId,
        archived: false,
        ...(account.role === "STUDENT"
          ? { id: account.id }
          : { parentAccountId: account.id }),
      },
      select: {
        id: true,
        subject: true,
        grade: true,
        course: true,
        account: { select: { name: true } },
      },
    });
    if (!student) throw new ForbiddenException();
    return { ...student, cabinetId: account.cabinetId };
  }

  async family(account: Account) {
    const student = await this.ownStudent(account);
    const [items, enrollments, memberships] = await Promise.all([
      this.deliveries(student.cabinetId, student.id),
      this.db.courseEnrollment.findMany({
        where: { studentId: student.id, cabinetId: student.cabinetId },
        orderBy: { lastActivity: { sort: "desc", nulls: "last" } },
        select: {
          completed: true,
          course: {
            select: {
              id: true,
              title: true,
              outline: true,
              tests: {
                where: { isHomework: true, hidden: false },
                select: {
                  id: true,
                  title: true,
                  availableUntil: true,
                  questions: true,
                },
              },
            },
          },
        },
      }),
      this.db.studyGroupMember.findMany({
        where: { studentId: student.id, cabinetId: student.cabinetId },
        select: { group: { select: { name: true } } },
      }),
    ]);
    const submitted = new Set(
      items.flatMap((w) =>
        w.submittedAt && w.homeworkId ? [w.homeworkId] : [],
      ),
    );
    const courses = enrollments.map(({ completed, course }) => {
      const lessons: {
        id: string;
        title: string;
        topic: string;
        done: boolean;
        path: string;
        tasks: {
          id: string;
          title: string;
          dueAt: Date | null;
          count: number;
        }[];
      }[] = [];
      const tests = new Map(
        course.tests
          .filter((t) => Array.isArray(t.questions) && t.questions.length)
          .map((t) => [t.id, t]),
      );
      function visit(nodes: CourseNode[], prefix: string, topic: string) {
        nodes.forEach((node, index) => {
          const path = prefix + "." + index;
          if (node.type === "folder")
            return visit(node.children, path, node.title);
          const id = node.lessonId ?? path;
          lessons.push({
            id,
            title: node.title,
            topic,
            path,
            done: lessonDone(
              id,
              workIds(node).filter((key) => tests.has(key)),
              completed,
              submitted,
            ),
            tasks: workIds(node).flatMap((key) => {
              const test = tests.get(key);
              return test && Array.isArray(test.questions)
                ? [
                    {
                      id: key,
                      title: test.title,
                      count: test.questions.length,
                      dueAt: homeworkDeadline(test.availableUntil),
                    },
                  ]
                : [];
            }),
          });
        });
      }
      (course.outline as CourseBundle).sections.forEach((section, index) =>
        visit(section.children, String(index), section.title),
      );
      return {
        id: course.id,
        title: course.title,
        sectionCount: (course.outline as CourseBundle).sections.length,
        lessons,
      };
    });
    return {
      name: student.account.name,
      subject: student.subject,
      grade: student.grade,
      course: student.course,
      works: items,
      courses,
      groups: memberships.map((m) => m.group.name),
    };
  }

  async deliveries(cabinetId: string, studentId?: string) {
    const rows = await this.db.workDelivery.findMany({
      where: { cabinetId, studentId },
      include,
      orderBy: [{ assignment: { createdAt: "desc" } }, { id: "asc" }],
    });
    const settled = await Promise.all(
      rows.map((row) => this.settleExpired(row)),
    );
    const homeworkIds = [
      ...new Set(
        settled.flatMap((row) => {
          const id = row.homeworkId ?? row.root?.homeworkId;
          return id ? [id] : [];
        }),
      ),
    ];
    const topics = new Map<string, string>();
    if (homeworkIds.length) {
      const courses = await this.db.course.findMany({
        where: { cabinetId, tests: { some: { id: { in: homeworkIds } } } },
        select: { outline: true },
      });
      const visit = (nodes: CourseNode[]) => {
        for (const node of nodes) {
          if (node.type === "folder") visit(node.children);
          else for (const id of workIds(node)) topics.set(id, node.title);
        }
      };
      for (const { outline } of courses)
        for (const section of (outline as CourseBundle).sections)
          visit(section.children);
    }
    return settled.map((row) => ({
      ...summary(row),
      topic: topics.get(row.homeworkId ?? row.root?.homeworkId ?? ""),

      ...(studentId
        ? row.assignment.durationMinutes && !row.reviewedAt
          ? { score: null }
          : {}
        : {
            studentId: row.studentId,
            reviewCount: (row.assignment.questions as DraftQuestion[]).filter(
              ({ type }) => type === "long_answer" || type === "file_answer",
            ).length,
            questionResults:
              row.reviewedAt &&
              row.sourceGroupIds.length &&
              !row.homeworkId &&
              row.assignment.purpose === "INITIAL"
                ? gradeWork(
                    row.assignment.questions as DraftQuestion[],
                    row.answers as Answer[],
                  ).points.map((points, index) =>
                    points === null
                      ? null
                      : points ===
                        ((row.assignment.questions as DraftQuestion[])[index]
                          .maxScore ?? 1),
                  )
                : undefined,
            assignmentId: row.root?.assignmentId ?? row.assignmentId,
            sourceGroupIds: row.sourceGroupIds,
          }),
    }));
  }

  async teacherDetail(cabinetId: string, id: string) {
    return detail(
      await this.settleExpired(await this.find(cabinetId, id)),
      true,
    );
  }

  async retake(
    cabinetId: string,
    id: string,
    positions: number[],
    correction = false,
  ) {
    const row = await this.settleExpired(await this.find(cabinetId, id));
    if (!row.submittedAt || row.assignment.purpose === "CORRECTION")
      throw new ConflictException(
        "Повтор можно выдать после сдачи основной работы",
      );
    const rootId = row.rootId ?? row.id;
    const root = rootId === row.id ? row : await this.find(cabinetId, rootId);
    const questions = root.assignment.questions as DraftQuestion[];
    const chosen = positions.length
      ? positions.map((position) => questions[position])
      : questions;
    if (chosen.some((question) => !question))
      throw new BadRequestException("Некоторые вопросы недоступны");
    const purpose =
      correction || chosen.length < questions.length ? "CORRECTION" : "RETAKE";
    return this.createRepeat(root, chosen, purpose);
  }

  async correct(account: Account, id: string) {
    if (account.role !== "STUDENT") throw new ForbiddenException();
    const student = await this.ownStudent(account);
    const row = await this.settleExpired(
      await this.find(student.cabinetId, id, student.id),
    );
    if (
      !row.submittedAt ||
      (row.assignment.durationMinutes && !row.reviewedAt) ||
      row.assignment.purpose === "CORRECTION"
    ) {
      throw new ConflictException(
        "Работа над ошибками откроется после результата",
      );
    }
    const assigned = await this.db.workDelivery.findFirst({
      where: {
        cabinetId: student.cabinetId,
        studentId: student.id,
        rootId: row.rootId ?? row.id,
        assignment: { purpose: "CORRECTION" },
        submittedAt: null,
      },
      orderBy: { assignment: { createdAt: "desc" } },
      select: { id: true },
    });
    if (!assigned)
      throw new ConflictException("Репетитор ещё не выдал работу над ошибками");
    return assigned;
  }

  private async createRepeat(
    row: Delivery,
    questions: DraftQuestion[],
    purpose: Exclude<WorkPurpose, "INITIAL">,
  ) {
    const { cabinetId, studentId, sourceGroupIds, assignment } = row;
    const rootId = row.rootId ?? row.id;
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "WorkDelivery" WHERE id=${rootId}::uuid AND "cabinetId"=${cabinetId}::uuid FOR UPDATE`;
      const active = await tx.studentProfile.findFirst({
        where: { id: studentId, cabinetId, archived: false },
        select: { id: true },
      });
      if (!active) throw new ConflictException("Ученик недоступен");
      const pending = await tx.workDelivery.findFirst({
        where: {
          cabinetId,
          studentId,
          rootId,
          submittedAt: null,
          assignment: { purpose },
        },
        select: { id: true },
      });
      if (pending) return pending;
      const issued = await tx.workAssignment.create({
        data: {
          cabinetId,
          purpose,
          questions,
          title: assignment.title,
          courseTitle: assignment.courseTitle,
          durationMinutes:
            purpose === "RETAKE" ? assignment.durationMinutes : null,
        },
        select: { id: true },
      });
      const delivery = await tx.workDelivery.create({
        data: {
          cabinetId,
          studentId,
          rootId,
          sourceGroupIds,
          assignmentId: issued.id,
          answers: questions.map(() => null),
        },
        select: { id: true },
      });
      if (purpose === "RETAKE")
        await queueTelegram(
          tx,
          [studentId],
          "ASSIGNED",
          "assigned@" + delivery.id,
          "/student/work/" + delivery.id,
        );
      return delivery;
    });
  }

  async suggestGrade(cabinetId: string, id: string, position: number) {
    const row = await this.settleExpired(await this.find(cabinetId, id));
    if (!row.submittedAt) throw new ConflictException("Работа ещё не сдана");
    const questions = row.assignment.questions as DraftQuestion[];
    const question = questions[position];
    const answer = (row.answers as Answer[])[position];
    if (
      question?.type !== "long_answer" ||
      typeof answer !== "string" ||
      !answer.trim()
    )
      throw new BadRequestException("Выберите развёрнутый ответ ученика");
    const { text, reference, rubric } = question;
    const maximum = question.maxScore ?? 1;
    const { score, comment } = await metered(
      this.db,
      cabinetId,
      "GRADE_SUGGESTION",
      () =>
        this.openRouter.suggestGrade({
          text,
          reference,
          rubric,
          answer,
          maximum,
        }),
    );

    return { score, maximum, comment, position, version: row.version };
  }

  async studentDetail(account: Account, id: string) {
    if (account.role !== "STUDENT") throw new ForbiddenException();
    const student = await this.ownStudent(account);
    return detail(
      await this.settleExpired(
        await this.find(student.cabinetId, id, student.id),
      ),
      false,
    );
  }

  async start(account: Account, id: string) {
    if (account.role !== "STUDENT") throw new ForbiddenException();
    const student = await this.ownStudent(account);
    const row = await this.find(student.cabinetId, id, student.id);
    const now = new Date();
    if (
      row.submittedAt ||
      (row.assignment.dueAt && now >= row.assignment.dueAt)
    )
      throw new ConflictException("Срок работы истёк или она уже сдана");
    if (!row.startedAt)
      await this.db.workDelivery.updateMany({
        where: {
          id,
          studentId: student.id,
          cabinetId: student.cabinetId,
          startedAt: null,
          submittedAt: null,
        },
        data: { startedAt: now, version: { increment: 1 } },
      });
    return detail(await this.find(student.cabinetId, id, student.id), false);
  }

  async studentSave(
    account: Account,
    id: string,
    input: { version: number; answers: unknown },
    submit: boolean,
  ) {
    if (account.role !== "STUDENT") throw new ForbiddenException();
    const student = await this.ownStudent(account);
    const row = await this.settleExpired(
      await this.find(student.cabinetId, id, student.id),
    );
    if (row.submittedAt && submit) return detail(row, false);
    if (!row.startedAt || row.submittedAt)
      throw new ConflictException("Работа недоступна для редактирования");
    const until = cutoff(row);
    if (until && until.getTime() <= Date.now())
      throw new ConflictException("Время работы истекло. Обновите страницу.");
    const questions = row.assignment.questions as DraftQuestion[];
    const answers = readAnswers(questions, input.answers);
    if (!answers)
      throw new BadRequestException(
        "Ответы не соответствуют вопросам выданной работы",
      );
    const result = await this.db.$transaction(async (tx) => {
      const changed = await tx.workDelivery.updateMany({
        where: {
          id,
          cabinetId: student.cabinetId,
          studentId: student.id,
          version: input.version,
          submittedAt: null,
        },
        data: {
          answers,
          version: { increment: 1 },
          ...(submit
            ? {
                submittedAt: new Date(),
                score: questions.some(
                  ({ type }) =>
                    type === "long_answer" || type === "file_answer",
                )
                  ? null
                  : gradeWork(questions, answers).score,
              }
            : {}),
        },
      });
      if (submit && changed.count)
        await this.notifyTutor(tx, student.cabinetId, id);
      return changed;
    });
    if (!result.count)
      throw new ConflictException("Работа изменилась. Обновите страницу.");
    return detail(await this.find(student.cabinetId, id, student.id), false);
  }

  async review(
    cabinetId: string,
    id: string,
    input: {
      version: number;
      score: number;
      points?: unknown;
      feedback: string;
    },
  ) {
    const row = await this.settleExpired(await this.find(cabinetId, id));
    if (!row.submittedAt) throw new ConflictException("Работа ещё не сдана");
    if (
      input.score < 0 ||
      input.score > maximumScore(row.assignment.questions as DraftQuestion[])
    )
      throw new BadRequestException(
        "Оценка выходит за пределы максимального балла",
      );
    const questions = row.assignment.questions as DraftQuestion[];
    const points = input.points ?? [];
    if (
      input.points !== undefined &&
      (!Array.isArray(points) ||
        points.length !== questions.length ||
        points.some(
          (p, i) =>
            !Number.isInteger(p) || p < 0 || p > (questions[i].maxScore ?? 1),
        ) ||
        points.reduce((s, p) => s + p, 0) !== input.score)
    )
      throw new BadRequestException("Проверьте баллы за задания");
    const result = await this.db.$transaction(async (tx) => {
      const changed = await tx.workDelivery.updateMany({
        where: { id, cabinetId, version: input.version },
        data: {
          reviewedAt: new Date(),
          reviewPoints: points as number[],
          score: input.score,
          feedback: input.feedback,
          version: { increment: 1 },
        },
      });
      if (changed.count)
        await queueTelegram(
          tx,
          [row.studentId],
          "REVIEWED",
          "reviewed@" + id + "@" + input.version,
          "/student/work/" + id,
        );
      return changed;
    });
    if (!result.count)
      throw new ConflictException("Работа изменилась. Обновите страницу.");
    return detail(await this.find(cabinetId, id), true);
  }

  private async find(cabinetId: string, id: string, studentId?: string) {
    const row = await this.db.workDelivery.findFirst({
      where: { id, cabinetId, studentId },
      include,
    });
    if (!row) throw new NotFoundException("Работа не найдена");
    return row;
  }

  private async settleExpired(row: Delivery) {
    const until = cutoff(row);
    if (
      !row.startedAt ||
      row.submittedAt ||
      !until ||
      until.getTime() > Date.now()
    )
      return row;
    const questions = row.assignment.questions as DraftQuestion[];
    const score = questions.some(
      ({ type }) => type === "long_answer" || type === "file_answer",
    )
      ? null
      : gradeWork(questions, row.answers as Answer[]).score;
    await this.db.$transaction(async (tx) => {
      const changed = await tx.workDelivery.updateMany({
        where: {
          id: row.id,
          cabinetId: row.cabinetId,
          studentId: row.studentId,
          version: row.version,
          submittedAt: null,
        },
        data: { submittedAt: until, score, version: { increment: 1 } },
      });
      if (changed.count) await this.notifyTutor(tx, row.cabinetId, row.id);
    });
    return this.find(row.cabinetId, row.id, row.studentId);
  }

  private async notifyTutor(
    tx: Prisma.TransactionClient,
    cabinetId: string,
    id: string,
  ) {
    if (!process.env.TELEGRAM_BOT_TOKEN) return;
    const tutors = await tx.account.findMany({
      where: { cabinetId, role: "TUTOR", enabled: true },
      select: { id: true },
    });
    await queueTelegram(
      tx,
      tutors.map((tutor) => tutor.id),
      "SUBMITTED",
      "submitted@" + id,
      "/assignments?" + new URLSearchParams({ item: id }),
    );
  }
}
