import { AsyncLocalStorage } from "node:async_hooks";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ServiceUnavailableException } from "@nestjs/common";

export const personalOpenRouter = new AsyncLocalStorage<string>();
function encryptionKey() {
  const value = process.env.OPENROUTER_SECRET_ENCRYPTION_KEY;
  if (!value || !/^[a-f0-9]{64}$/i.test(value))
    throw new ServiceUnavailableException(
      "Шифрование ключей OpenRouter ещё не настроено",
    );
  return Buffer.from(value, "hex");
}
export function sealOpenRouterKey(key: string, cabinetId: string, purpose = "openrouter") {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), nonce);
  cipher.setAAD(Buffer.from(purpose + ":v1:" + cabinetId));
  const encrypted = Buffer.concat([cipher.update(key, "utf8"), cipher.final()]);
  return [
    "v1",
    nonce.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(".");
}
export function openOpenRouterKey(sealed: string, cabinetId: string, purpose = "openrouter") {
  const key = encryptionKey();
  try {
    const [version, nonce, tag, encrypted] = sealed.split(".");
    if (version !== "v1") throw new Error();
    const cipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(nonce, "base64"),
      { authTagLength: 16 },
    );
    cipher.setAAD(Buffer.from(purpose + ":v1:" + cabinetId));
    cipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([
      cipher.update(Buffer.from(encrypted, "base64")),
      cipher.final(),
    ]).toString("utf8");
  } catch {
    throw new ServiceUnavailableException(
      "Не удалось открыть сохранённый ключ OpenRouter",
    );
  }
}
