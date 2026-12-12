import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Database } from "../database.js";
import type { Account, ScheduledLesson } from "../generated/prisma/client.js";

type Input = Pick<
  ScheduledLesson,
  "kind" | "title" | "startsAt" | "duration" | "weekly" | "recipientId"
>;
type LessonSource = Pick<
  ScheduledLesson,
  "kind" | "title" | "startsAt" | "duration" | "recipientId"
>;

const dayMs = 86_400_000;
const weekMs = dayMs * 7;

function lessonView(id: string, source: LessonSource, weekly: boolean) {
  return {
    id,
    kind: source.kind.toLowerCase(),
    title: source.title,
    start: source.startsAt.toISOString(),
    duration: source.duration,
    weekly,
    recipient: source.recipientId ?? "",
  };
}

@Injectable()
export class CalendarService {
  constructor(private readonly db: Database) {}

  async list(account: Account, from: Date, to: Date) {
    const { cabinetId, role } = account;
    if (
      !cabinetId ||
      account.mustChangePassword ||
      (role !== "TUTOR" && role !== "STUDENT" && role !== "PARENT")
    )
      throw new ForbiddenException();
    if (to <= from || to.getTime() - from.getTime() > dayMs * 62)
      throw new BadRequestException("Укажите период до 62 дней");
    const student =
      role === "TUTOR"
        ? null
        : await this.db.studentProfile.findFirst({
            where: {
              cabinetId,
              archived: false,
              ...(role === "STUDENT"
                ? { id: account.id }
                : { parentAccountId: account.id }),
            },
            select: { id: true },
          });
    if (role !== "TUTOR" && !student) throw new ForbiddenException();
    const roster = student
      ? await this.db.groupRosterPeriod.findMany({
          where: { cabinetId, studentId: student.id },
        })
      : [];
    const now = Date.now();
    function visible(source: LessonSource, date: Date) {
      if (!student) return true;
      if (source.kind === "STUDENT") return source.recipientId === student.id;
      const asOf = Math.min(date.getTime(), now);
      return (
        source.kind === "GROUP" &&
        roster.some(
          (period) =>
            period.groupId === source.recipientId &&
            period.joinedAt.getTime() <= asOf &&
            (!period.leftAt || period.leftAt.getTime() > asOf),
        )
      );
    }

    const series = await this.db.scheduledLesson.findMany({
      where: {
        cabinetId,
        OR: [
          {
            startsAt: { lt: to },
            OR: [{ endsBefore: null }, { endsBefore: { gt: from } }],
            AND: [{ OR: [{ weekly: true }, { startsAt: { gte: from } }] }],
          },
          { overrides: { some: { startsAt: { gte: from, lt: to } } } },
        ],
      },
      include: {
        overrides: {
          where: {
            OR: [
              { originalAt: { gte: from, lt: to } },
              { startsAt: { gte: from, lt: to } },
            ],
          },
        },
      },
    });
    const entries = [];
    for (const lesson of series) {
      const base = lesson.startsAt.getTime();
      const limit = Math.min(
        lesson.endsBefore?.getTime() ?? Infinity,
        to.getTime(),
      );
      const overrides = new Map(
        lesson.overrides.map((item) => [item.originalAt.getTime(), item]),
      );
      const localSeries =
        student || !lesson.weekly
          ? undefined
          : lessonView(lesson.id, lesson, true);
      const first = lesson.weekly
        ? base +
          Math.max(0, Math.ceil((from.getTime() - base) / weekMs)) * weekMs
        : base;
      for (
        let time = first;
        time >= from.getTime() && time < limit;
        time += weekMs
      ) {
        const date = new Date(time);
        if (!overrides.has(time) && visible(lesson, date))
          entries.push({
            key: `${lesson.id}@${date.toISOString()}`,
            date,
            lesson: lessonView(lesson.id, lesson, lesson.weekly),
            series: localSeries,
            originalAt: date,
          });
        if (!lesson.weekly) break;
      }
      for (const override of overrides.values()) {
        if (
          !override.startsAt ||
          !override.kind ||
          !override.title ||
          !override.duration ||
          override.startsAt < from ||
          override.startsAt >= to ||
          (lesson.endsBefore && override.originalAt >= lesson.endsBefore)
        )
          continue;
        const source = {
          ...override,
          startsAt: override.startsAt,
          kind: override.kind,
          title: override.title,
          duration: override.duration,
        };
        if (visible(source, override.startsAt))
          entries.push({
            key: `${lesson.id}@${override.originalAt.toISOString()}`,
            date: override.startsAt,
            lesson: lessonView(lesson.id, source, false),
            series: localSeries,
            originalAt: override.originalAt,
          });
      }
    }
    return entries.sort(
      (left, right) => left.date.getTime() - right.date.getTime(),
    );
  }

  async create(cabinetId: string, input: Input) {
    await this.validate(cabinetId, input, true);
    const lesson = await this.db.scheduledLesson.create({
      data: { ...input, cabinetId },
      select: { id: true },
    });
    return lesson;
  }

  async update(cabinetId: string, id: string, input: Input, originalAt?: Date) {
    const lesson = await this.find(cabinetId, id, originalAt);
    await this.validate(cabinetId, input, !!originalAt || !lesson.weekly);
    if (originalAt || !lesson.weekly)
      await this.checkPayments(cabinetId, id, originalAt ?? lesson.startsAt);
    if (originalAt) {
      this.validateOccurrence(lesson, originalAt);
      await this.db.scheduledLessonOverride.upsert({
        where: { lessonId_originalAt: { lessonId: id, originalAt } },
        create: {
          lessonId: id,
          cabinetId,
          originalAt,
          ...this.overrideInput(input),
        },
        update: this.overrideInput(input),
      });
      return { id };
    }
    if (lesson.weekly && lesson.startsAt < new Date()) {
      return this.db.$transaction(async (tx) => {
        const update = await tx.scheduledLesson.updateMany({
          where: { id, cabinetId, endsBefore: null },
          data: { endsBefore: new Date() },
        });
        if (!update.count)
          throw new ConflictException(
            "Серия была изменена. Обновите расписание.",
          );
        return tx.scheduledLesson.create({
          data: { ...input, cabinetId },
          select: { id: true },
        });
      });
    }
    return this.db.$transaction(async (tx) => {
      const updated = await tx.scheduledLesson.updateMany({
        where: { id, cabinetId, endsBefore: null },
        data: input,
      });
      if (!updated.count)
        throw new ConflictException(
          "Серия была изменена. Обновите расписание.",
        );
      if (
        lesson.startsAt.getTime() !== input.startsAt.getTime() ||
        !input.weekly
      ) {
        await tx.scheduledLessonOverride.deleteMany({
          where: { cabinetId, lessonId: id },
        });
      }
      return { id };
    });
  }

  async cancel(cabinetId: string, id: string, originalAt?: Date) {
    const lesson = await this.find(cabinetId, id, originalAt);
    if (originalAt || !lesson.weekly)
      await this.checkPayments(cabinetId, id, originalAt ?? lesson.startsAt);
    if (originalAt) {
      this.validateOccurrence(lesson, originalAt);
      await this.db.scheduledLessonOverride.upsert({
        where: { lessonId_originalAt: { lessonId: id, originalAt } },
        create: { lessonId: id, cabinetId, originalAt },
        update: { startsAt: null },
      });
    } else {
      await this.db.scheduledLesson.updateMany({
        where: { id, cabinetId, endsBefore: null },
        data: { endsBefore: lesson.weekly ? new Date() : lesson.startsAt },
      });
    }
    return { id };
  }

  private async validate(cabinetId: string, input: Input, allowPast = false) {
    if (!allowPast && input.startsAt.getTime() < Date.now() - 60_000)
      throw new BadRequestException("Выберите дату и время будущего занятия");
    if (input.kind === "TRIAL") return;
    const id = input.recipientId ?? "";
    const recipient =
      input.kind === "STUDENT"
        ? await this.db.studentProfile.findFirst({
            where: { id, cabinetId, archived: false },
            select: { id: true },
          })
        : await this.db.studyGroup.findFirst({
            where: { id, cabinetId },
            select: { id: true },
          });
    if (!recipient)
      throw new BadRequestException("Участник не найден в вашем кабинете");
  }

  private async checkPayments(
    cabinetId: string,
    lessonId: string,
    originalAt: Date,
  ) {
    const payment = await this.db.lessonLedger.findFirst({
      where: {
        cabinetId,
        lessonId,
        originalAt,
        OR: [{ paidKopecks: { gt: 0 } }, { reportedAt: { not: null } }],
      },
      select: { studentId: true },
    });
    if (payment)
      throw new ConflictException(
        "У занятия есть оплата или перевод на проверке. Сначала скорректируйте запись в финансах.",
      );
  }

  private async find(cabinetId: string, id: string, originalAt?: Date) {
    const lesson = await this.db.scheduledLesson.findFirst({
      where: { id, cabinetId },
    });
    if (!lesson) throw new NotFoundException("Занятие не найдено");
    if (lesson.endsBefore && (!originalAt || originalAt >= lesson.endsBefore))
      throw new ConflictException("Серия уже завершена");
    return lesson;
  }

  private validateOccurrence(lesson: ScheduledLesson, originalAt: Date) {
    const gap = originalAt.getTime() - lesson.startsAt.getTime();
    if (!lesson.weekly || gap < 0 || gap % weekMs !== 0) {
      throw new ConflictException("Занятие не входит в эту серию");
    }
  }

  private overrideInput({
    title,
    startsAt,
    kind,
    recipientId,
    duration,
  }: Input) {
    return { title, startsAt, kind, recipientId, duration };
  }
}
