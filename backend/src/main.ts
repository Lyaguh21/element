import "dotenv/config";
import "reflect-metadata";
import { Module } from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { raw } from "express";
import type { RequestHandler } from "express";
import { AuthController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import { Database } from "./database.js";
import { AdminController } from "./admin/admin.controller.js";
import { AdminService } from "./admin/admin.service.js";
import { LearningController } from "./learning/learning.controller.js";
import { OpenRouter } from "./learning/openrouter.js";
import { maxArchiveBytes, maxCourseBytes } from "./learning/course-archive.js";
import { CoursesController } from "./learning/courses.controller.js";
import { CoursesService } from "./learning/courses.service.js";
import { CourseTestsController } from "./learning/course-tests.controller.js";
import { DirectoryController } from "./directory/directory.controller.js";
import { DirectoryService } from "./directory/directory.service.js";
import { WorkController } from "./work/work.controller.js";
import { WorkService } from "./work/work.service.js";
import { CourseSharingController } from "./learning/course-sharing.controller.js";
import { CalendarController } from "./calendar/calendar.controller.js";
import { CalendarService } from "./calendar/calendar.service.js";
import { FinanceController } from "./finance/finance.controller.js";
import { FinanceService } from "./finance/finance.service.js";
import {
  TelegramController,
  telegramWebhookPath,
} from "./telegram/telegram.controller.js";
import { TelegramService } from "./telegram/telegram.service.js";
import {
  WorkFilesController,
  maxWorkFileBytes,
} from "./work/work-files.controller.js";
import { TaskBankController } from "./learning/task-bank.controller.js";

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [
    AuthController,
    LearningController,
    AdminController,
    CoursesController,
    CourseTestsController,
    DirectoryController,
    WorkController,
    CourseSharingController,
    CalendarController,
    FinanceController,
    TelegramController,
    WorkFilesController,
    TaskBankController,
  ],
  providers: [
    Database,
    AuthService,
    AdminService,
    OpenRouter,
    CoursesService,
    DirectoryService,
    WorkService,
    CalendarService,
    FinanceService,
    TelegramService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
class AppModule {}

async function bootstrap() {
  const configuredOrigin = process.env.APP_ORIGIN;
  if (!configuredOrigin) throw new Error("APP_ORIGIN is required");
  const originUrl = new URL(configuredOrigin);
  if (
    !["http:", "https:"].includes(originUrl.protocol) ||
    (process.env.NODE_ENV === "production" && originUrl.protocol !== "https:")
  ) {
    throw new Error("APP_ORIGIN must be an HTTPS origin in production");
  }
  const allowedOrigins = [originUrl.origin];
  if (
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(originUrl.hostname)
  ) {
    const alias = new URL(originUrl);
    alias.hostname =
      originUrl.hostname === "localhost" ? "127.0.0.1" : "localhost";
    allowedOrigins.push(alias.origin);
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix("api");
  app.enableShutdownHooks();
  app.enableCors({ origin: allowedOrigins, credentials: true });
  const protectSessionRequests: RequestHandler = (request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const telegramRequest =
      request.method === "POST" && request.path === telegramWebhookPath;
    if (
      !telegramRequest &&
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      !allowedOrigins.includes(request.headers.origin ?? "")
    ) {
      response
        .status(403)
        .json({ statusCode: 403, message: "Недопустимый источник запроса" });
      return;
    }
    next();
  };
  app.use("/api", protectSessionRequests);
  app.use(
    "/api/learning/courses/:id/assets",
    raw({ type: "application/octet-stream", limit: "50mb", inflate: false }),
  );
  app.use(
    "/api/learning/courses/:id/archives",
    raw({ type: "application/zip", limit: maxCourseBytes, inflate: false }),
  );
  app.use(
    "/api/learning/figures",
    raw({ type: "application/octet-stream", limit: "5mb", inflate: false }),
  );
  app.use(
    "/api/learning/ai/document",
    raw({ type: "application/octet-stream", limit: "20mb", inflate: false }),
  );
  app.use(
    "/api/learning/bank",
    raw({ type: "application/zip", limit: maxArchiveBytes, inflate: false }),
  );
  app.use(
    "/api/work/student/:id/files",
    raw({
      type: "application/octet-stream",
      limit: maxWorkFileBytes,
      inflate: false,
    }),
  );
  app.useBodyParser("json", { limit: "2mb" });
  await app.listen(
    Number(process.env.PORT ?? 3000),
    process.env.HOST ?? "127.0.0.1",
  );
}

void bootstrap();
