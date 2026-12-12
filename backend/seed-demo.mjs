import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "./dist/auth/credentials.js";
import { Database, databaseConnectionString } from "./dist/database.js";

const destination = new URL(databaseConnectionString());
if (
  !["127.0.0.1", "localhost", "[::1]"].includes(destination.hostname) ||
  process.env.NODE_ENV === "production"
) {
  throw new Error("Демо-сид предназначен для локальной базы разработки.");
}

const password =
  process.env.DEMO_PASSWORD || randomBytes(18).toString("base64url");
if (password.length < 16 || password.length > 128)
  throw new Error("DEMO_PASSWORD должен содержать от 16 до 128 символов.");
const db = new Database();
try {
  const created = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(1718294301)`;
    const accounts = await tx.account.findMany({
      where: {
        login: {
          in: ["demo.admin", "demo.tutor", "demo.student", "demo.parent"],
        },
      },
    });
    if (accounts.length === 4) return false;
    if (accounts.length)
      throw new Error(
        "Часть демо-логинов уже занята. Существующие записи сохранены.",
      );
    const query = (statement, values) =>
      tx.$executeRawUnsafe(statement, ...values);
    const [
      cabinet,
      admin,
      tutor,
      student,
      parent,
      group,
      course,
      test,
      assignment,
      delivery,
      olderLesson,
      futureLesson,
    ] = Array.from({ length: 12 }, () => randomUUID());
    const verifier = await hashPassword(password);
    const past = new Date(Date.now() - 2 * 3600_000).toISOString();
    const future = new Date(Date.now() + 24 * 3600_000);
    future.setUTCMinutes(0, 0, 0);
    const deadline = new Date(Date.now() + 4 * 86400000).toISOString();
    const questions = [
      {
        type: "single_choice",
        text: "Какой класс соединений содержит гидроксильную группу?",
        options: ["Спирты", "Алканы", "Алкены"],
        correct: [0],
      },
      {
        type: "short_answer",
        text: "Назовите вещество с формулой $\\ce{H2O}$.",
        correct: ["вода"],
      },
      {
        type: "long_answer",
        text: "Кратко объясните, почему вода является полярной молекулой.",
        reference: "Связи O–H полярны, а молекула имеет угловую форму.",
        rubric: "Названы полярность связей и угловая форма молекулы.",
      },
    ];
    const outline = {
      sections: [
        {
          title: "Органика",
          children: [
            {
              type: "lesson",
              title: "Спирты",
              materials: [
                {
                  type: "text",
                  title: "Конспект",
                  markdown:
                    "Этанол — одноатомный спирт.\n\nФормула этанола: $\\ce{C2H5OH}$.\n\nОбсудим строение молекулы на следующем занятии.",
                },
              ],
            },
          ],
        },
      ],
    };

    await query(
      'INSERT INTO "Cabinet" (id,name,plan,"transferDetails") VALUES ($1,$2,$3,$4)',
      [
        cabinet,
        "Демо-кабинет химии",
        "PRO",
        "Тестовый получатель. Реальный перевод не требуется.",
      ],
    );
    for (const [id, login, name, role, cabinetId] of [
      [admin, "demo.admin", "Демо-администратор", "ADMIN", null],
      [tutor, "demo.tutor", "Артём Волков", "TUTOR", cabinet],
      [student, "demo.student", "Мария Соколова", "STUDENT", cabinet],
      [parent, "demo.parent", "Анна Соколова", "PARENT", cabinet],
    ])
      await query(
        'INSERT INTO "Account" (id,login,name,role,"cabinetId","passwordHash","mustChangePassword") VALUES ($1,$2,$3,$4,$5,$6,false)',
        [id, login, name, role, cabinetId, verifier],
      );
    await query(
      'INSERT INTO "StudentProfile" (id,"cabinetId","parentAccountId",subject,grade,course,"priceKopecks",duration,format) VALUES ($1,$2,$3,$4,10,$5,150000,60,$6)',
      [student, cabinet, parent, "Химия", "ЕГЭ", "INDIVIDUAL"],
    );
    await query(
      'INSERT INTO "StudentRate" ("studentId","cabinetId","effectiveAt","priceKopecks") VALUES ($1,$2,$3,150000)',
      [student, cabinet, "1970-01-01T00:00:00.000Z"],
    );
    await query(
      'INSERT INTO "StudyGroup" (id,"cabinetId",name,subject,course) VALUES ($1,$2,$3,$4,$5)',
      [group, cabinet, "Орбита", "Химия", "ЕГЭ"],
    );
    await query(
      'INSERT INTO "StudyGroupMember" ("groupId","studentId","cabinetId") VALUES ($1,$2,$3)',
      [group, student, cabinet],
    );
    await query(
      'INSERT INTO "GroupRosterPeriod" (id,"groupId","studentId","cabinetId","joinedAt") VALUES ($1,$2,$3,$4,$5)',
      [randomUUID(), group, student, cabinet, "2026-01-01T00:00:00.000Z"],
    );
    await query(
      'INSERT INTO "Course" (id,"cabinetId",title,subject,direction,outline,"publishedOutline","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,now())',
      [
        course,
        cabinet,
        "Химия ЕГЭ",
        "Химия",
        "ЕГЭ",
        JSON.stringify({ ...outline, unclassified: [] }),
        JSON.stringify(outline),
      ],
    );
    await query(
      'INSERT INTO "CourseEnrollment" ("courseId","studentId","cabinetId") VALUES ($1,$2,$3)',
      [course, student, cabinet],
    );
    await query(
      'INSERT INTO "CourseTest" (id,"courseId",title,"durationMinutes",questions,"updatedAt") VALUES ($1,$2,$3,25,$4,now())',
      [test, course, "Первая проверочная", JSON.stringify(questions)],
    );
    await query(
      'INSERT INTO "WorkAssignment" (id,"cabinetId",title,"courseTitle","dueAt",questions) VALUES ($1,$2,$3,$4,$5,$6)',
      [
        assignment,
        cabinet,
        "Первая проверочная",
        "Химия ЕГЭ",
        deadline,
        JSON.stringify(questions),
      ],
    );
    await query(
      'INSERT INTO "WorkDelivery" (id,"assignmentId","studentId","cabinetId",answers,"sourceGroupIds") VALUES ($1,$2,$3,$4,$5,ARRAY[$6]::uuid[])',
      [delivery, assignment, student, cabinet, "[null,null,null]", group],
    );
    for (const [id, title, start, weekly] of [
      [olderLesson, "Строение молекулы", past, false],
      [futureLesson, "Спирты и их свойства", future.toISOString(), true],
    ]) {
      await query(
        'INSERT INTO "ScheduledLesson" (id,"cabinetId",kind,"recipientId",title,"startsAt",duration,weekly) VALUES ($1,$2,$3,$4,$5,$6,60,$7)',
        [id, cabinet, "GROUP", group, title, start, weekly],
      );
    }
    await query(
      'INSERT INTO "LessonLedger" ("lessonId","cabinetId","studentId","originalAt",attendance,"chargeKopecks") VALUES ($1,$2,$3,$4,$5,150000)',
      [olderLesson, cabinet, student, past, "PRESENT"],
    );
    return true;
  });
  console.log(
    created
      ? "Демо-данные добавлены. Общий пароль: " + password
      : "Демо-аккаунты уже существуют. Пароли сохранены.",
  );
} finally {
  await db.$disconnect();
}
