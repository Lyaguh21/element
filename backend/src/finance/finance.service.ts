import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { CalendarService } from "../calendar/calendar.service.js";
import { Database } from "../database.js";
import type {
  Account,
  Attendance,
  Prisma,
} from "../generated/prisma/client.js";
import { queueTelegram } from "../telegram/telegram-events.js";

export type Operation =
  | { action: "attendance"; value: Attendance | null }
  | { action: "charge"; value: number }
  | { action: "payment"; value: number; paidAt: Date; payer: string }
  | { action: "report" | "reject" };

const key = (lessonId: string, originalAt: Date, studentId: string) =>
  [lessonId, originalAt.toISOString(), studentId].join("@");

@Injectable()
export class FinanceService {
  constructor(
    private readonly db: Database,
    private readonly calendar: CalendarService,
  ) {}

  async list(account: Account, from: Date, to: Date) {
    const { cabinetId, studentId } = await this.scope(account);
    const [rows, cabinet] = await Promise.all([
      this.rows(account, cabinetId, studentId, from, to),
      this.db.cabinet.findUniqueOrThrow({
        where: { id: cabinetId },
        select: { name: true, transferDetails: true },
      }),
    ]);
    return {
      rows,
      recipient: cabinet.name,
      transferDetails: cabinet.transferDetails,
    };
  }

  async save(
    account: Account,
    student: string,
    lessonId: string,
    originalAt: Date,
    date: Date,
    version: number,
    operation: Operation,
  ) {
    const { cabinetId, studentId } = await this.scope(account);
    if (
      account.role === "PARENT"
        ? operation.action !== "report" || student !== studentId
        : operation.action === "report"
    )
      throw new ForbiddenException();
    const [row] = (
      await this.rows(
        account,
        cabinetId,
        student,
        date,
        new Date(date.getTime() + 1),
      )
    ).filter(
      (item) =>
        item.lessonId === lessonId &&
        item.originalAt === originalAt.toISOString(),
    );
    if (!row) throw new NotFoundException("Занятие или участник не найдены");
    if (row.version !== version)
      throw new ConflictException("Запись уже изменилась. Обновите страницу.");
    const data: Partial<
      Pick<
        Prisma.LessonLedgerCreateManyInput,
        | "attendance"
        | "chargeKopecks"
        | "paidKopecks"
        | "paidAt"
        | "payer"
        | "reportedAt"
      >
    > = {};
    switch (operation.action) {
      case "attendance":
        data.attendance = operation.value;
        break;
      case "charge":
        if (operation.value < (row.paidKopecks ?? 0))
          throw new BadRequestException("Начисление меньше принятой оплаты");
        data.chargeKopecks = operation.value;
        break;
      case "payment":
        if (operation.value > row.chargeKopecks)
          throw new BadRequestException("Оплата превышает начисление");
        data.paidKopecks = operation.value || null;
        data.paidAt = operation.value ? operation.paidAt : null;
        data.payer = operation.value ? operation.payer : "";
        data.reportedAt = null;
        break;
      case "report":
        if ((row.paidKopecks ?? 0) >= row.chargeKopecks)
          throw new ConflictException("По занятию нет остатка к оплате");
        if (row.reportedAt) return { version };
        data.reportedAt = new Date();
        break;
      case "reject":
        data.reportedAt = null;
        break;
    }
    const where = { cabinetId, studentId: student, lessonId, originalAt };
    const count = await this.db.$transaction(async (tx) => {
      const changed =
        version === 0
          ? await tx.lessonLedger.createMany({
              data: { ...where, chargeKopecks: row.chargeKopecks, ...data },
              skipDuplicates: true,
            })
          : await tx.lessonLedger.updateMany({
              where: { ...where, version },
              data: { ...data, version: { increment: 1 } },
            });
      if (
        changed.count &&
        process.env.TELEGRAM_BOT_TOKEN &&
        (operation.action === "report" || operation.action === "payment")
      ) {
        const tutors = await tx.account.findMany({
          where: { cabinetId, role: "TUTOR", enabled: true },
          select: { id: true },
        });
        await queueTelegram(
          tx,
          tutors.map((tutor) => tutor.id),
          "PAYMENT",
          "payment@" + row.id + "@" + version,
          "/finances",
        );
      }
      if (
        changed.count &&
        operation.action === "payment" &&
        operation.value > (row.paidKopecks ?? 0)
      ) {
        await this.notifyParent(
          tx,
          student,
          "parent-payment@" + row.id + "@" + version,
        );
      }
      return changed.count;
    });
    if (!count)
      throw new ConflictException("Запись уже изменилась. Обновите страницу.");
    return { version: version + 1 };
  }

  async updateDetails(cabinetId: string, value: string) {
    await this.db.cabinet.update({
      where: { id: cabinetId },
      data: { transferDetails: value },
    });
  }

  async allocateTransfer(
    account: Account,
    studentId: string,
    amount: number,
    from: Date,
    to: Date,
    paidAt = new Date(),
    selected?: ReadonlyMap<string, number>,
  ) {
    const { cabinetId } = await this.scope(account);
    if (account.role !== "TUTOR") throw new ForbiddenException();
    const rows = (await this.rows(account, cabinetId, studentId, from, to))
      .filter((row) => row.chargeKopecks > (row.paidKopecks ?? 0))
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    if (selected) {
      const balances = new Map(
        rows.map((row) => [row.id, row.chargeKopecks - (row.paidKopecks ?? 0)]),
      );
      for (const [id, value] of selected)
        if (value > (balances.get(id) ?? 0))
          throw new ConflictException(
            "Долг по выбранным занятиям изменился. Проверьте распределение.",
          );
    }
    const debt = rows.reduce(
      (sum, row) => sum + row.chargeKopecks - (row.paidKopecks ?? 0),
      0,
    );
    if (amount > debt)
      throw new ConflictException(
        "Сумма превышает остаток долга за выбранный месяц. Обновите данные.",
      );

    return this.db.$transaction(async (tx) => {
      let left = amount;
      let lessons = 0;

      for (const row of rows) {
        if (!left) break;
        const previous = row.paidKopecks ?? 0;
        const applied = selected
          ? selected.get(row.id)
          : Math.min(left, row.chargeKopecks - previous);
        if (!applied) continue;
        const where = {
          cabinetId,
          studentId,
          lessonId: row.lessonId,
          originalAt: new Date(row.originalAt),
        };
        const data = {
          paidKopecks: previous + applied,
          paidAt,
          reportedAt: null,
        };
        const change = row.version
          ? await tx.lessonLedger.updateMany({
              where: { ...where, version: row.version },
              data: { ...data, version: { increment: 1 } },
            })
          : await tx.lessonLedger.createMany({
              data: { ...where, ...data, chargeKopecks: row.chargeKopecks },
              skipDuplicates: true,
            });
        if (!change.count)
          throw new ConflictException(
            "Долг изменился. Обновите данные и повторите операцию.",
          );
        left -= applied;
        lessons++;
      }
      if (lessons) {
        await this.notifyParent(
          tx,
          studentId,
          "parent-transfer@" +
            rows[0].id +
            "@" +
            rows[0].version +
            "@" +
            paidAt.toISOString(),
        );
      }
      return { lessons };
    });
  }

  private async notifyParent(
    tx: Prisma.TransactionClient,
    studentId: string,
    eventKey: string,
  ) {
    if (!process.env.TELEGRAM_BOT_TOKEN) return;
    const profile = await tx.studentProfile.findUnique({
      where: { id: studentId },
      select: { parentAccountId: true },
    });
    if (profile?.parentAccountId) {
      await queueTelegram(
        tx,
        [profile.parentAccountId],
        "PAYMENT",
        eventKey,
        "/parent/finances",
      );
    }
  }

  private async scope(account: Account) {
    const { cabinetId, role } = account;
    if (
      !cabinetId ||
      account.mustChangePassword ||
      (role !== "TUTOR" && role !== "PARENT")
    )
      throw new ForbiddenException();
    if (role === "TUTOR") return { cabinetId, studentId: undefined };
    const child = await this.db.studentProfile.findFirst({
      where: { cabinetId, parentAccountId: account.id, archived: false },
      select: { id: true },
    });
    if (!child) throw new ForbiddenException();
    return { cabinetId, studentId: child.id };
  }

  private async rows(
    account: Account,
    cabinetId: string,
    studentId: string | undefined,
    from: Date,
    to: Date,
  ) {
    const now = Date.now();
    const completed = (await this.calendar.list(account, from, to)).filter(
      ({ date, lesson }) =>
        lesson.kind !== "trial" &&
        date.getTime() + lesson.duration * 60_000 <= now,
    );
    const groupIds = [
      ...new Set(
        completed
          .filter(({ lesson }) => lesson.kind === "group")
          .map(({ lesson }) => lesson.recipient),
      ),
    ];
    const individualIds = [
      ...new Set(
        completed
          .filter(({ lesson }) => lesson.kind === "student")
          .map(({ lesson }) => lesson.recipient),
      ),
    ];
    const periods = groupIds.length
      ? await this.db.groupRosterPeriod.findMany({
          where: {
            cabinetId,
            studentId,
            groupId: { in: groupIds },
            joinedAt: { lt: to },
            OR: [{ leftAt: null }, { leftAt: { gt: from } }],
          },
          select: {
            groupId: true,
            studentId: true,
            joinedAt: true,
            leftAt: true,
          },
        })
      : [];
    const ids = [
      ...new Set([
        ...individualIds,
        ...periods.map((period) => period.studentId),
      ]),
    ].filter((id) => !studentId || id === studentId);
    if (!ids.length) return [];
    const [students, records] = await this.db.$transaction([
      this.db.studentProfile.findMany({
        where: { cabinetId, id: { in: ids } },
        select: {
          id: true,
          account: { select: { name: true } },
          rates: {
            where: { effectiveAt: { lt: to } },
            orderBy: { effectiveAt: "desc" },
            select: { effectiveAt: true, priceKopecks: true },
          },
        },
      }),
      this.db.lessonLedger.findMany({
        where: {
          cabinetId,
          studentId: { in: ids },
          lessonId: {
            in: [...new Set(completed.map(({ lesson }) => lesson.id))],
          },
        },
      }),
    ]);
    const studentMap = new Map(
      students.map((student) => [student.id, student]),
    );
    const ledger = new Map(
      records.map((record) => [
        key(record.lessonId, record.originalAt, record.studentId),
        record,
      ]),
    );
    const groups = new Map<string, typeof periods>();
    for (const period of periods) {
      const group = groups.get(period.groupId);
      if (group) group.push(period);
      else groups.set(period.groupId, [period]);
    }
    return completed.flatMap(({ lesson, date, originalAt }) => {
      const candidates =
        lesson.kind === "student"
          ? [lesson.recipient]
          : (groups.get(lesson.recipient) ?? [])
              .filter(
                ({ joinedAt, leftAt }) =>
                  joinedAt <= date && (!leftAt || leftAt > date),
              )
              .map((period) => period.studentId);
      return [...new Set(candidates)].flatMap((id) => {
        const student = studentMap.get(id);
        if (!student) return [];
        const rowKey = key(lesson.id, originalAt, id);
        const record = ledger.get(rowKey);
        return [
          {
            id: rowKey,
            lessonId: lesson.id,
            studentId: id,
            student: student.account.name,
            title: lesson.title,
            kind: lesson.kind,
            recipientId: lesson.recipient,
            date: date.toISOString(),
            originalAt: originalAt.toISOString(),
            attendance: record?.attendance ?? null,
            paidKopecks: record?.paidKopecks ?? null,
            paidAt: record?.paidAt?.toISOString() ?? null,
            payer: record?.payer ?? "",
            chargeKopecks:
              record?.chargeKopecks ??
              student.rates.find(({ effectiveAt }) => effectiveAt <= date)
                ?.priceKopecks ??
              0,
            reportedAt: record?.reportedAt?.toISOString() ?? null,
            version: record?.version ?? 0,
          },
        ];
      });
    });
  }
}
