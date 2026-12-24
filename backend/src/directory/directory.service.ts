import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { hashPassword, newSecret } from "../auth/credentials.js";
import { Database } from "../database.js";
import { cancelStudentSchedule } from "../calendar/student-schedule.js";
import { Prisma } from "../generated/prisma/client.js";
import { openOpenRouterKey, sealOpenRouterKey } from "../learning/openrouter-secret.js";
import type { groupInput, studentInput } from "./directory-input.js";

const accountInfo = {
  id: true,
  name: true,
  login: true,
  utcOffsetMinutes: true,
} as const;
const studentInclude = {
  account: { select: accountInfo },
  parentAccount: { select: accountInfo },
} as const;
const groupInclude = {
  members: { select: { studentId: true }, orderBy: { studentId: "asc" } },
} as const;

function studentView(
  student: Prisma.StudentProfileGetPayload<{ include: typeof studentInclude }>,
) {
  const {
    id,
    account,
    parentAccount,
    phone,
    telegram,
    parentPhone,
    parentTelegram,
    subject,
    grade,
    course,
    priceKopecks,
    duration,
    format,
    archived,
  } = student;
  return {
    id,
    name: account.name,
    login: account.login,
    parent: parentAccount?.name ?? "",
    parentLogin: parentAccount?.login ?? "",
    phone,
    telegram,
    parentPhone,
    parentTelegram,
    subject,
    grade: String(grade),
    course,
    notes: student.notes,
    utcOffsetMinutes: account.utcOffsetMinutes,
    price: priceKopecks === null ? "" : String(priceKopecks / 100),
    duration: String(duration),
    format: format === "INDIVIDUAL" ? "Индивидуально" : "Групповое",
    archived,
    correctness: null,
    paymentDebt: 0,
    homeworkDebt: 0,
  };
}

function groupView({
  id,
  name,
  subject,
  course,
  members,
}: Prisma.StudyGroupGetPayload<{ include: typeof groupInclude }>) {
  return {
    id,
    name,
    subject,
    course,
    memberIds: members.map(({ studentId }) => studentId),
  };
}

async function temporaryAccess() {
  const temporaryPassword = newSecret();
  return {
    temporaryPassword,
    passwordHash: await hashPassword(temporaryPassword),
  };
}

async function createAccount(
  tx: Prisma.TransactionClient,
  cabinetId: string,
  role: "STUDENT" | "PARENT",
  name: string,
  secret: Awaited<ReturnType<typeof temporaryAccess>>,
  requested = "",
) {
  const login =
    requested || `${role.toLowerCase()}-${randomBytes(8).toString("hex")}`;
  try {
    return await tx.account.create({
      data: {
        cabinetId, role, name, login,
        passwordHash: secret.passwordHash,
        temporaryPasswordCiphertext: sealOpenRouterKey(secret.temporaryPassword, cabinetId + ":" + login, "temporary-access"),
      },
      select: accountInfo,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new ConflictException("Логин уже используется");
    throw error;
  }
}

@Injectable()
export class DirectoryService {
  constructor(private readonly db: Database) {}

  async list(cabinetId: string) {
    const [students, groups] = await this.db.$transaction([
      this.db.studentProfile.findMany({
        where: { cabinetId, deletedAt: null },
        include: studentInclude,
        orderBy: [{ account: { name: "asc" } }, { id: "asc" }],
      }),
      this.db.studyGroup.findMany({
        where: { cabinetId },
        include: groupInclude,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
    ]);
    return {
      students: students.map(studentView),
      groups: groups.map(groupView),
    };
  }

  async createStudent(
    cabinetId: string,
    input: ReturnType<typeof studentInput>,
  ) {
    const { name, parent, login, ...profile } = input;
    const [studentSecret, parentSecret] = await Promise.all([
      temporaryAccess(),
      parent ? temporaryAccess() : undefined,
    ]);
    return this.db.$transaction(async (tx) => {
      const student = await createAccount(
        tx,
        cabinetId,
        "STUDENT",
        name,
        studentSecret,
        login,
      );
      const guardian = parentSecret
        ? await createAccount(
            tx,
            cabinetId,
            "PARENT",
            parent,
            parentSecret,
          )
        : undefined;
      const created = await tx.studentProfile.create({
        data: {
          ...profile,
          id: student.id,
          cabinetId,
          parentAccountId: guardian?.id,
        },
        include: studentInclude,
      });
      await tx.studentRate.create({
        data: {
          cabinetId,
          studentId: student.id,
          effectiveAt: new Date(0),
          priceKopecks: profile.priceKopecks,
        },
      });
      return {
        student: studentView(created),
        credentials: [
          {
            role: "STUDENT",
            login: student.login,
            temporaryPassword: studentSecret.temporaryPassword,
          },
          ...(guardian && parentSecret
            ? [
                {
                  role: "PARENT",
                  login: guardian.login,
                  temporaryPassword: parentSecret.temporaryPassword,
                },
              ]
            : []),
        ],
      };
    });
  }

  async updateStudent(
    cabinetId: string,
    id: string,
    input: ReturnType<typeof studentInput>,
  ) {
    const { name, parent, login, ...profile } = input;
    if (login)
      throw new BadRequestException("Логин задаётся при создании ученика");
    const before = await this.db.studentProfile.findUnique({
      where: { id_cabinetId: { id, cabinetId } },
      select: { parentAccountId: true },
    });
    if (!before) throw new NotFoundException("Ученик не найден");
    const secret =
      parent && !before.parentAccountId ? await temporaryAccess() : null;
    return this.db.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<
        {
          parentAccountId: string | null;
          archived: boolean;
          priceKopecks: number | null;
        }[]
      >`
        SELECT "parentAccountId", "archived", "priceKopecks" FROM "StudentProfile"
        WHERE "id" = ${id}::uuid AND "cabinetId" = ${cabinetId}::uuid FOR UPDATE
      `;
      if (!current) throw new NotFoundException("Ученик не найден");
      if (
        current.archived ||
        before.parentAccountId !== current.parentAccountId
      )
        throw new ConflictException(
          "Данные доступа изменились. Обновите страницу.",
        );
      const guardian = secret
        ? await createAccount(
            tx,
            cabinetId,
            "PARENT",
            parent,
            secret,
          )
        : null;
      await tx.account.update({
        where: { id_cabinetId: { id, cabinetId } },
        data: { name },
      });
      if (current.parentAccountId) {
        await tx.account.update({
          where: { id_cabinetId: { id: current.parentAccountId, cabinetId } },
          data: parent
            ? { name: parent }
            : { enabled: false, temporaryPasswordCiphertext: null, credentialVersion: { increment: 1 } },
        });
        if (!parent)
          await tx.session.deleteMany({
            where: { accountId: current.parentAccountId },
          });
      }
      const saved = await tx.studentProfile.update({
        where: { id_cabinetId: { id, cabinetId } },
        include: studentInclude,
        data: {
          ...profile,
          parentAccountId: parent
            ? (guardian?.id ?? current.parentAccountId)
            : null,
        },
      });
      if (current.priceKopecks !== saved.priceKopecks) {
        const effectiveAt = new Date();
        await tx.studentRate.upsert({
          where: { studentId_effectiveAt: { studentId: id, effectiveAt } },
          create: {
            cabinetId,
            studentId: id,
            effectiveAt,
            priceKopecks: saved.priceKopecks,
          },
          update: { priceKopecks: saved.priceKopecks },
        });
      }
      return {
        student: studentView(saved),
        credentials:
          guardian && secret
            ? [
                {
                  role: "PARENT",
                  login: guardian.login,
                  temporaryPassword: secret.temporaryPassword,
                },
              ]
            : [],
      };
    });
  }

  async archive(
    cabinetId: string,
    id: string,
    archived: boolean,
    deletedAt?: Date,
  ) {
    return this.db.$transaction(async (tx) => {
      const students = await tx.studentProfile.updateManyAndReturn({
        where: { id, cabinetId, deletedAt: null },
        data: { archived, deletedAt },
        select: { parentAccountId: true },
      });
      if (!students.length) throw new NotFoundException("Ученик не найден");
      const ids = [
        id,
        ...(students[0].parentAccountId ? [students[0].parentAccountId] : []),
      ];
      await tx.account.updateMany({
        where: { cabinetId, id: { in: ids } },
        data: archived
          ? { enabled: false, credentialVersion: { increment: 1 } }
          : { enabled: true },
      });
      if (archived) {
        const cutoff = new Date();
        await cancelStudentSchedule(tx, cabinetId, id, cutoff);
        await tx.session.deleteMany({ where: { accountId: { in: ids } } });
        await tx.groupRosterPeriod.updateMany({
          where: { cabinetId, studentId: id, leftAt: null },
          data: { leftAt: cutoff },
        });
      } else {
        const memberships = await tx.studyGroupMember.findMany({
          where: { cabinetId, studentId: id },
          select: { groupId: true },
        });
        if (memberships.length)
          await tx.groupRosterPeriod.createMany({
            data: memberships.map(({ groupId }) => ({
              cabinetId,
              groupId,
              studentId: id,
            })),
            skipDuplicates: true,
          });
      }
      return { archived };
    });
  }

  async getAccess(cabinetId: string, id: string) {
    const select = {
      login: true, role: true, enabled: true, mustChangePassword: true,
      temporaryPasswordCiphertext: true,
    } as const;
    const student = await this.db.studentProfile.findFirst({
      where: { id, cabinetId, archived: false, deletedAt: null },
      select: { account: { select }, parentAccount: { select } },
    });
    if (!student) throw new NotFoundException("Ученик не найден");
    return [student.account, student.parentAccount].flatMap((account) => {
      if (!account?.enabled) return [];
      return [{
        role: account.role,
        login: account.login,
        temporaryPassword: account.mustChangePassword && account.temporaryPasswordCiphertext
          ? openOpenRouterKey(account.temporaryPasswordCiphertext, cabinetId + ":" + account.login, "temporary-access")
          : null,
      }];
    });
  }

  async resetAccess(cabinetId: string, id: string, role: "STUDENT" | "PARENT") {
    const student = await this.db.studentProfile.findFirst({
      where: { id, cabinetId, deletedAt: null },
      select: { parentAccountId: true, archived: true },
    });
    const accountId =
      role === "PARENT" ? student?.parentAccountId : student ? id : null;
    if (!accountId) throw new NotFoundException("Учётная запись не найдена");
    if (student?.archived)
      throw new ConflictException("Сначала восстановите ученика из архива");
    const secret = await temporaryAccess();
    return this.db.$transaction(async (tx) => {
      const where = { id: accountId, cabinetId, role, enabled: true };
      const account = await tx.account.findFirst({ where, select: { login: true } });
      if (!account) throw new ConflictException("Учётная запись недоступна");
      const changed = await tx.account.updateMany({
        where: { ...where, login: account.login },
        data: {
          passwordHash: secret.passwordHash,
          temporaryPasswordCiphertext: sealOpenRouterKey(secret.temporaryPassword, cabinetId + ":" + account.login, "temporary-access"),
          mustChangePassword: true,
          credentialVersion: { increment: 1 },
        },
      });
      if (!changed.count)
        throw new ConflictException("Учётная запись недоступна");
      await tx.session.deleteMany({ where: { accountId } });
      return {
        role,
        login: account.login,
        temporaryPassword: secret.temporaryPassword,
      };
    });
  }

  async saveGroup(
    cabinetId: string,
    input: ReturnType<typeof groupInput>,
    id?: string,
  ) {
    const { memberIds, ...details } = input;
    return this.db.$transaction(async (tx) => {
      const changed = id
        ? await tx.studyGroup.updateManyAndReturn({
            where: { id, cabinetId },
            data: details,
            select: { id: true },
          })
        : [
            await tx.studyGroup.create({
              data: { cabinetId, ...details },
              select: { id: true },
            }),
          ];
      if (!changed.length) throw new NotFoundException("Группа не найдена");
      const groupId = changed[0].id;
      const active = await tx.studentProfile.count({
        where: { cabinetId, archived: false, id: { in: memberIds } },
      });
      if (active !== memberIds.length)
        throw new BadRequestException(
          "Участники должны быть активными учениками вашего кабинета",
        );
      await tx.studyGroupMember.deleteMany({
        where: { groupId, cabinetId, studentId: { notIn: memberIds } },
      });
      await tx.groupRosterPeriod.updateMany({
        where: {
          groupId,
          cabinetId,
          leftAt: null,
          studentId: { notIn: memberIds },
        },
        data: { leftAt: new Date() },
      });
      if (memberIds.length)
        await tx.studyGroupMember.createMany({
          data: memberIds.map((studentId) => ({
            cabinetId,
            groupId,
            studentId,
          })),
          skipDuplicates: true,
        });
      if (memberIds.length)
        await tx.groupRosterPeriod.createMany({
          data: memberIds.map((studentId) => ({
            cabinetId,
            groupId,
            studentId,
          })),
          skipDuplicates: true,
        });
      return groupView(
        await tx.studyGroup.findUniqueOrThrow({
          where: { id: groupId },
          include: groupInclude,
        }),
      );
    });
  }
}
