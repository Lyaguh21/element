import "dotenv/config";
import { hashPassword, normalizeLogin } from "./auth/credentials.js";
import { Database } from "./database.js";

const login = normalizeLogin(process.env.BOOTSTRAP_ADMIN_LOGIN ?? "");
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
if (password.length < 16 || password.length > 128)
  throw new Error("BOOTSTRAP_ADMIN_PASSWORD must be 16–128 characters");

const db = new Database();
try {
  if (
    await db.account.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    })
  ) {
    throw new Error("Administrator already exists");
  }
  await db.account.create({
    data: {
      login,
      name: "Администратор",
      role: "ADMIN",
      passwordHash: await hashPassword(password),
      mustChangePassword: false,
    },
  });
  process.stdout.write("Администратор создан.\n");
} finally {
  await db.$disconnect();
}
