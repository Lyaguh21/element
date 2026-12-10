import { Body, Controller, ForbiddenException, Get, HttpCode, Post, Req, UnprocessableEntityException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { field, sessionToken } from '../auth/session-http.js';
import { Database } from '../database.js';
import { validateCourseBundle, validateTestDraft } from './import-contracts.js';
import { OpenRouter } from './openrouter.js';
import { bankImportPrompt, courseArchivePrompt, testDraftPrompt } from './prompts.js';

@Controller('learning')
export class LearningController {
  constructor(private readonly auth: AuthService, private readonly db: Database, private readonly openRouter: OpenRouter) {}

  private async tutor(request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (account.role !== 'TUTOR' || !account.cabinetId || account.mustChangePassword) throw new ForbiddenException();
    return account.cabinetId;
  }

  @Get('import-prompts')
  async prompts(@Req() request: Request) {
    await this.tutor(request);
    return { courseArchive: courseArchivePrompt, testDraft: testDraftPrompt, bankImport: bankImportPrompt };
  }

  @Post('test-import-preview')
  @HttpCode(200)
  async previewTest(@Req() request: Request, @Body() body: unknown) {
    await this.tutor(request);
    const result = validateTestDraft(body);
    if (!result.value) throw new UnprocessableEntityException({ message: 'Проверьте JSON теста', issues: result.issues });
    return result.value;
  }

  @Post('course-manifest-preview')
  @HttpCode(200)
  async previewCourse(@Req() request: Request, @Body() body: unknown) {
    await this.tutor(request);
    const result = validateCourseBundle(body);
    if (!result.value) throw new UnprocessableEntityException({ message: 'Проверьте манифест курса', issues: result.issues });
    return result.value;
  }

  @Post('ai/test-drafts')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async generateTest(@Req() request: Request, @Body() body: unknown) {
    const cabinetId = await this.tutor(request);
    const cabinet = await this.db.cabinet.findUnique({ where: { id: cabinetId }, select: { plan: true } });
    if (cabinet?.plan !== 'PRO') throw new ForbiddenException('ИИ-агент доступен на тарифе Pro');
    const source = field(body, 'source', 1, 24_000);
    const instructions = field(body, 'instructions', 1, 2000);
    const { draft, usage } = await this.openRouter.generateTestDraft(source, instructions);
    await this.db.aiUsage.create({
      data: { cabinetId, operation: 'TEST_DRAFT', promptTokens: usage?.prompt_tokens, completionTokens: usage?.completion_tokens },
    });
    return draft;
  }
}
