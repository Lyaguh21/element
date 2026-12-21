import { queueTelegram } from "../telegram/telegram-events.js";
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Account, BugStatus } from "../generated/prisma/client.js";
import { Database } from "../database.js";

export function requireAdmin(account: Account) {
  if (account.role !== "ADMIN" || account.mustChangePassword)
    throw new ForbiddenException();
}

@Injectable()
export class AdminService {
  constructor(private readonly db: Database) {}

  async tutors(admin: Account) {
    requireAdmin(admin);
    const since = new Date(Date.now() - 30 * 86_400_000);
    const tutorQuery = this.db.account.findMany({
      where: { role: "TUTOR" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        login: true,
        enabled: true,
        createdAt: true,
        cabinetId: true,
        cabinet: { select: { plan: true, aiLimit: true } },
      },
    });
    const studentCounts = this.db.account.groupBy({
      by: ["cabinetId"],
      where: { role: "STUDENT", enabled: true },
      _count: { _all: true },
    });
    const usageQuery = this.db.aiUsage.groupBy({
      by: ["cabinetId"],
      where: { createdAt: { gte: since } },
      _sum: { promptTokens: true, completionTokens: true },
      _count: { _all: true },
    });
    const [accounts, counts, usage] = await this.db.$transaction([
      tutorQuery,
      studentCounts,
      usageQuery,
    ]);
    const studentsByCabinet = new Map(
      counts.map(({ cabinetId, _count }) => [cabinetId, _count._all]),
    );
    const usageByCabinet = new Map(
      usage.map((entry) => [entry.cabinetId, entry]),
    );
    return accounts.map(({ cabinetId, cabinet, ...account }) => {
      const stats = cabinetId ? usageByCabinet.get(cabinetId) : undefined;
      return {
        ...account,
        aiLimit: cabinet?.aiLimit ?? null,
        plan: cabinet?.plan ?? "BASIC",
        students: studentsByCabinet.get(cabinetId) ?? 0,
        requests30d: stats?._count._all ?? 0,
        tokens30d:
          (stats?._sum.promptTokens ?? 0) + (stats?._sum.completionTokens ?? 0),
      };
    });
  }

  async setLimit(admin: Account, id: string, aiLimit: number | null) {
    requireAdmin(admin);
    const tutor = await this.db.account.findFirst({
      where: { id, role: "TUTOR" },
      select: { cabinetId: true },
    });
    if (!tutor?.cabinetId) throw new NotFoundException("Репетитор не найден");
    return this.db.cabinet.update({
      where: { id: tutor.cabinetId },
      data: { aiLimit },
      select: { aiLimit: true },
    });
  }

  async setTutorEnabled(admin: Account, id: string, enabled: boolean) {
    requireAdmin(admin);
    return this.db.$transaction(async (tx) => {
      const result = await tx.account.updateMany({
        where: { id, role: "TUTOR" },
        data: enabled
          ? { enabled }
          : { enabled, credentialVersion: { increment: 1 } },
      });
      if (!result.count) throw new NotFoundException("Репетитор не найден");
      if (!enabled) await tx.session.deleteMany({ where: { accountId: id } });
      return { enabled };
    });
  }

  async bugReports(admin: Account) {
    requireAdmin(admin);
    return this.db.bugReport.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        note: true,
        createdAt: true,
        reporter: { select: { name: true, login: true } },
      },
    });
  }

  async reviewBug(admin: Account, id: string, status: BugStatus, note: string) {
    requireAdmin(admin);
    const result = await this.db.bugReport.updateMany({
      where: { id },
      data: { status, note, reviewedById: admin.id },
    });
    if (!result.count) throw new NotFoundException("Баг-репорт не найден");
    return { status, note };
  }

  async reportBug(reporter: Account, title: string, description: string) {
    if (reporter.mustChangePassword) throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      const report = await tx.bugReport.create({
        data: { reporterId: reporter.id, title, description },
        select: { id: true, status: true },
      });
      if (process.env.TELEGRAM_BOT_TOKEN) {
        const admins = await tx.account.findMany({
          where: { role: "ADMIN", enabled: true, mustChangePassword: false },
          select: { id: true },
        });
        await queueTelegram(
          tx,
          admins.map(({ id }) => id),
          "BUG_REPORT",
          "bug@" + report.id,
          "/admin?tab=bugs",
        );
      }
      return report;
    });
  }
}
