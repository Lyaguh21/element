import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export function normalizeLogin(login: string) {
  const normalized = login.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(normalized)) {
    throw new Error(
      "Логин должен содержать от 3 до 64 символов: латиницу, цифры, точку, дефис или подчёркивание",
    );
  }
  return normalized;
}

export function normalizeAccountLogin(login: string) {
  const value = login.trim().toLowerCase();
  if (
    value.length <= 64 &&
    /^[a-z0-9][a-z0-9._+\-]*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
      value,
    )
  )
    return value;
  return normalizeLogin(value);
}

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      32,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  if (!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored)) return false;
  const [salt, expected] = stored.split(":");
  const actual = await derive(password, Buffer.from(salt, "hex"));
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}

export const dummyPasswordHash = `${"0".repeat(32)}:${"0".repeat(64)}`;

export function newSecret() {
  return randomBytes(32).toString("base64url");
}

export function tokenHash(token: string) {
  return createHash("sha256").update(token, "ascii").digest("hex");
}
