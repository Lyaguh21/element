import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Database } from "../database.js";
import { Prisma } from "../generated/prisma/client.js";
import type { Account, Plan } from "../generated/prisma/client.js";
import {
  dummyPasswordHash,
  hashPassword,
  newSecret,
  normalizeAccountLogin,
  tokenHash,
  verifyPassword,
} from "./credentials.js";

const lifetime = 8 * 60 * 60 * 1000;

export function publicAccount({
  id,
  login,
  name,
  role,
  cabinetId,
  mustChangePassword,
  utcOffsetMinutes,
}: Account) {
  return {
    id,
    login,
    name,
    role,
    cabinetId,
    mustChangePassword,
    utcOffsetMinutes,
  };
}

function validatedLogin(value: string) {
  try {
    return normalizeAccountLogin(value);
  } catch {
    throw new BadRequestException("Некорректный логин");
  }
}

@Injectable()
export class AuthService {
  constructor(private readonly db: Database) {}

  async login(rawLogin: string, password: string) {
    const login = validatedLogin(rawLogin);
    const account = await this.db.account.findUnique({ where: { login } });
    const verified = await verifyPassword(
      password,
      account?.passwordHash ?? dummyPasswordHash,
    );
    if (!account?.enabled || !verified)
      throw new UnauthorizedException("Неверный логин или пароль");
    const token = newSecret();
    const expiresAt = new Date(Date.now() + lifetime);
    await this.db.$transaction([
      this.db.session.deleteMany({
        where: { accountId: account.id, expiresAt: { lte: new Date() } },
      }),
      this.db.session.create({
        data: {
          tokenHash: tokenHash(token),
          accountId: account.id,
          credentialVersion: account.credentialVersion,
          expiresAt,
        },
      }),
    ]);
    return { account: publicAccount(account), token, expiresAt };
  }

  async authenticate(token?: string) {
    if (!token) throw new UnauthorizedException();
    const session = await this.db.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { account: true },
    });
    if (
      !session?.account.enabled ||
      session.expiresAt.getTime() <= Date.now() ||
      session.credentialVersion !== session.account.credentialVersion
    ) {
      throw new UnauthorizedException();
    }
    return session.account;
  }

  async tutorCabinet(token?: string) {
    const account = await this.authenticate(token);
    if (
      account.role !== "TUTOR" ||
      !account.cabinetId ||
      account.mustChangePassword
    )
      throw new ForbiddenException();
    return account.cabinetId;
  }

  async logout(token?: string) {
    if (token)
      await this.db.session.deleteMany({
        where: { tokenHash: tokenHash(token) },
      });
  }

  async changePassword(
    account: Account,
    password: string,
    replacement: string,
  ) {
    if (!(await verifyPassword(password, account.passwordHash)))
      throw new UnauthorizedException("Неверный текущий пароль");
    if (password === replacement)
      throw new BadRequestException(
        "Новый пароль должен отличаться от текущего.",
      );
    const passwordHash = await hashPassword(replacement);
    await this.db.$transaction(async (tx) => {
      const result = await tx.account.updateMany({
        where: { id: account.id, credentialVersion: account.credentialVersion },
        data: {
          passwordHash,
          mustChangePassword: false,
          temporaryPasswordCiphertext: null,
          credentialVersion: { increment: 1 },
        },
      });
      if (result.count !== 1) throw new ConflictException("Пароль уже изменён");
      await tx.session.deleteMany({ where: { accountId: account.id } });
    });
  }

  async createTutor(
    admin: Account,
    {
      name,
      login: rawLogin,
      plan,
    }: { name: string; login: string; plan: Plan },
  ) {
    if (admin.role !== "ADMIN" || admin.mustChangePassword)
      throw new ForbiddenException();
    const login = validatedLogin(rawLogin);
    const temporaryPassword = newSecret();
    const passwordHash = await hashPassword(temporaryPassword);
    try {
      const account = await this.db.account.create({
        data: {
          name,
          login,
          passwordHash,
          role: "TUTOR",
          cabinet: { create: { name, plan } },
        },
      });
      return { account: publicAccount(account), temporaryPassword };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Логин уже используется");
      }
      throw error;
    }
  }

  async setTutorPlan(admin: Account, tutorId: string, plan: Plan) {
    if (admin.role !== "ADMIN" || admin.mustChangePassword)
      throw new ForbiddenException();
    const tutor = await this.db.account.findUnique({
      where: { id: tutorId },
      select: { role: true, cabinetId: true },
    });
    if (tutor?.role !== "TUTOR" || !tutor.cabinetId)
      throw new NotFoundException("Репетитор не найден");
    await this.db.cabinet.update({
      where: { id: tutor.cabinetId },
      data: { plan },
    });
    return { plan };
  }

  async plan(account: Account) {
    if (!account.cabinetId || account.mustChangePassword)
      throw new ForbiddenException();
    const cabinet = await this.db.cabinet.findUniqueOrThrow({
      where: { id: account.cabinetId },
      select: { plan: true },
    });
    return { plan: cabinet.plan, aiAgentAvailable: true };
  }

  async changeTimeZone(account: Account, utcOffsetMinutes: number) {
    if (account.mustChangePassword) throw new ForbiddenException();
    const updated = await this.db.account.update({
      where: { id: account.id },
      data: { utcOffsetMinutes },
    });
    return publicAccount(updated);
  }

  async changeName(account: Account, name: string) {
    if (account.role !== "TUTOR" || account.mustChangePassword)
      throw new ForbiddenException();
    return publicAccount(
      await this.db.account.update({
        where: { id: account.id },
        data: { name },
      }),
    );
  }
}
