import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { field, sessionToken } from '../auth/session-http.js';
import { Database } from '../database.js';
import { Prisma } from '../generated/prisma/client.js';
import type { Account } from '../generated/prisma/client.js';

const author = { select: { id: true, name: true } } as const;

function scope(account: Account) {
  if (!account.cabinetId || account.mustChangePassword || (account.role !== 'TUTOR' && account.role !== 'STUDENT')) throw new ForbiddenException();
  return { cabinetId: account.cabinetId, ...(account.role === 'STUDENT' && {
    members: { some: { studentId: account.id, student: { archived: false } } },
  }) };
}

function seq(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > 9_223_372_036_854_775_807n) {
    throw new BadRequestException('Некорректный указатель сообщения');
  }
  return BigInt(value);
}

@Controller('chat')
export class ChatController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  private async group(request: Request, id: string) {
    const account = await this.auth.authenticate(sessionToken(request));
    const where = scope(account);
    const group = await this.db.studyGroup.findFirst({
      where: { ...where, id }, select: { id: true, name: true, cabinetId: true },
    });
    if (!group) throw new NotFoundException('Чат не найден');
    return { group, account };
  }

  @Get()
  async list(@Req() request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    const match = scope(account);
    const groups = await this.db.studyGroup.findMany({
      where: match, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: { id: true, name: true, subject: true },
    });
    if (!groups.length) return [];
    const pending = await this.db.$queryRaw<{ groupId: string; unread: bigint }[]>`
      SELECT message."groupId", count(*) AS unread
      FROM "GroupMessage" AS message
      LEFT JOIN "GroupChatRead" AS marker
        ON marker."groupId" = message."groupId" AND marker."accountId" = ${account.id}::uuid
      WHERE message."cabinetId" = ${match.cabinetId}::uuid
        AND message."groupId" IN (${Prisma.join(groups.map(({ id }) => Prisma.sql`${id}::uuid`))})
        AND message.id > COALESCE(marker.seen, 0) AND message."authorId" <> ${account.id}::uuid
      GROUP BY message."groupId"
    `;
    const counts = new Map(pending.map(({ groupId, unread }) => [groupId, Number(unread)]));
    return groups.map((group) => ({ ...group, unread: counts.get(group.id) ?? 0 }));
  }

  @Get(':id/messages')
  async messages(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Query('before') before?: string) {
    const { group } = await this.group(request, id);
    const records = await this.db.groupMessage.findMany({
      where: { cabinetId: group.cabinetId, groupId: id, ...(before && { id: { lt: seq(before) } }) },
      orderBy: { id: 'desc' }, take: 51, include: { author },
    });
    const messages = records.slice(0, 50).map(({ id: counter, author, content, sentAt }) => ({ id: String(counter), author, content, sentAt }));
    return { messages: messages.reverse(), before: records.length > 50 ? String(records[49].id) : null };
  }

  @Post(':id/messages')
  async post(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { group, account } = await this.group(request, id);
    const content = field(body, 'content', 1, 2000);
    const clientKey = field(body, 'clientKey', 36, 36);
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(clientKey)) throw new BadRequestException('Некорректный идентификатор отправки');
    const message = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "StudyGroup" WHERE id = ${id}::uuid AND "cabinetId" = ${group.cabinetId}::uuid FOR UPDATE`;
      if (!await tx.studyGroup.findFirst({ where: { id, ...scope(account) }, select: { id: true } })) throw new NotFoundException('Чат не найден');
      return tx.groupMessage.upsert({
        where: { groupId_authorId_clientKey: { groupId: id, authorId: account.id, clientKey } },
        create: { groupId: id, cabinetId: group.cabinetId, authorId: account.id, content, clientKey }, update: {},
        select: { id: true },
      });
    });
    return { id: String(message.id) };
  }

  @Put(':id/read')
  @HttpCode(204)
  async read(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { group, account } = await this.group(request, id);
    const seen = seq(field(body, 'messageId', 1, 19));
    const result = await this.db.groupMessage.findFirst({ where: { id: seen, cabinetId: group.cabinetId, groupId: id }, select: { id: true } });
    if (!result) throw new NotFoundException('Сообщение не найдено');
    await this.db.$executeRaw`
      INSERT INTO "GroupChatRead" ("cabinetId", "groupId", "accountId", seen)
      VALUES (${group.cabinetId}::uuid, ${id}::uuid, ${account.id}::uuid, ${seen})
      ON CONFLICT ("groupId", "accountId") DO UPDATE SET seen = GREATEST("GroupChatRead".seen, EXCLUDED.seen)
    `;
  }
}

