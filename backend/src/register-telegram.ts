import "dotenv/config";

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const bot = process.env.TELEGRAM_BOT_USERNAME;
const origin = process.env.APP_ORIGIN;

async function register() {
  if (
    !token ||
    !secret ||
    !/^[A-Za-z0-9_-]{32,256}$/.test(secret) ||
    !bot ||
    !origin
  )
    throw new Error("Задайте параметры бота и APP_ORIGIN");
  const address = new URL("/api/telegram/webhook", origin);
  if (address.protocol !== "https:")
    throw new Error("Для вебхука нужен публичный адрес HTTPS");
  const reply = await fetch(
    "https://api.telegram.org/bot" + token + "/setWebhook",
    {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: address.href,
        secret_token: secret,
        allowed_updates: ["message"],
      }),
    },
  );
  if (!reply.ok || !((await reply.json()) as { ok?: boolean }).ok)
    throw new Error("Telegram отклонил регистрацию вебхука");
  console.log("Telegram webhook зарегистрирован.");
}

void register().catch(() => {
  console.error(
    "Вебхук не зарегистрирован. Проверьте настройки бота и публичный HTTPS-адрес приложения.",
  );
  process.exitCode = 1;
});
