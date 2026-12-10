import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Database } from '../database.js';
import { Prisma } from '../generated/prisma/client.js';
import type { Account } from '../generated/prisma/client.js';
import { dummyPasswordHash, hashPassword, newSecret, normalizeLogin, tokenHash, verifyPassword } from './credentials.js';

const lifetime = 8 * 60 * 60 * 1000;

export function publicAccount({ id, login, name, role, cabinetId, mustChangePassword }: Account) {
  return { id, login, name, role, cabinetId, mustChangePassword };
}

function validatedLogin(value: string) {
  try { return normalizeLogin(value); }
  catch { throw new BadRequestException('Некорректный логин'); }
}

@Injectable()
export class AuthService {
  constructor(private readonly db: Database) {}

  async login(rawLogin: string, password: string) {
    const login = validatedLogin(rawLogin);
    const account = await this.db.account.findUnique({ where: { login } });
    const verified = await verifyPassword(password, account?.passwordHash ?? dummyPasswordHash);
    if (!account || !verified) throw new UnauthorizedException('Неверный логин или пароль');
    const token = newSecret();
    const expiresAt = new Date(Date.now() + lifetime);
    await this.db.$transaction([
      this.db.session.deleteMany({ where: { accountId: account.id, expiresAt: { lte: new Date() } } }),
      this.db.session.create({ data: { tokenHash: tokenHash(token), accountId: account.id, credentialVersion: account.credentialVersion, expiresAt } }),
    ]);
    return { account: publicAccount(account), token, expiresAt };
  }

  async authenticate(token?: string) {
    if (!token) throw new UnauthorizedException();
    const session = await this.db.session.findUnique({ where: { tokenHash: tokenHash(token) }, include: { account: true } });
    if (!session || session.expiresAt.getTime() <= Date.now() || session.credentialVersion !== session.account.credentialVersion) {
      throw new UnauthorizedException();
    }
    return session.account;
  }

  async logout(token?: string) {
    if (token) await this.db.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
  }

  async changePassword(account: Account, password: string, replacement: string) {
    if (password === replacement) throw new BadRequestException('Выберите другой пароль');
    if (!await verifyPassword(password, account.passwordHash)) throw new UnauthorizedException('Неверный пароль');
    const passwordHash = await hashPassword(replacement);
    await this.db.$transaction(async (tx) => {
      const result = await tx.account.updateMany({
        where: { id: account.id, credentialVersion: account.credentialVersion },
        data: { passwordHash, mustChangePassword: false, credentialVersion: { increment: 1 } },
      });
      if (result.count !== 1) throw new ConflictException('Пароль уже изменён');
      await tx.session.deleteMany({ where: { accountId: account.id } });
    });
  }

  async createTutor(admin: Account, { name, login: rawLogin }: { name: string; login: string }) {
    if (admin.role !== 'ADMIN' || admin.mustChangePassword) throw new ForbiddenException();
    const login = validatedLogin(rawLogin);
    const temporaryPassword = newSecret();
    const passwordHash = await hashPassword(temporaryPassword);
    try {
      const account = await this.db.account.create({
        data: { name, login, passwordHash, role: 'TUTOR', cabinet: { create: { name } } },
      });
      return { account: publicAccount(account), temporaryPassword };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Логин уже используется');
      }
      throw error;
    }
  }
}
