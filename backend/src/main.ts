import 'dotenv/config';
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { RequestHandler } from 'express';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { Database } from './database.js';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { LearningController } from './learning/learning.controller.js';
import { OpenRouter } from './learning/openrouter.js';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [AuthController, LearningController, AdminController],
  providers: [Database, AuthService, AdminService, OpenRouter, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

async function bootstrap() {
  const configuredOrigin = process.env.APP_ORIGIN;
  if (!configuredOrigin) throw new Error('APP_ORIGIN is required');
  const originUrl = new URL(configuredOrigin);
  if (!['http:', 'https:'].includes(originUrl.protocol) || (process.env.NODE_ENV === 'production' && originUrl.protocol !== 'https:')) {
    throw new Error('APP_ORIGIN must be an HTTPS origin in production');
  }

  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  app.enableCors({ origin: originUrl.origin, credentials: true });
  const protectSessionRequests: RequestHandler = (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.origin !== originUrl.origin) {
      response.status(403).json({ statusCode: 403, message: 'Недопустимый источник запроса' });
      return;
    }
    next();
  };
  app.use('/api', protectSessionRequests);
  await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1');
}

void bootstrap();
