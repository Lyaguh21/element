import { Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Post, Req, UnprocessableEntityException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { field, sessionToken } from '../auth/session-http.js';
import { Database } from '../database.js';
import { validateCourseBundle, validateTestDraft } from './import-contracts.js';
import { OpenRouter } from './openrouter.js';
import { bankImportPrompt, courseArchivePrompt, testDraftPrompt } from './prompts.js';

const tutorPages: Record<string, string> = {
  '/': 'Главная: ближайшее занятие, дедлайны, отметки о переводах',
  '/students': 'Ученики и группы: доступ семьи, профиль, настройки ученика',
  '/schedule': 'Расписание: занятия, переносы и повторяющиеся серии',
  '/materials': 'Материалы: импорт курсов и конструктор пробников',
  '/assignments': 'Работы: выдача, ответы и проверка',
  '/finances': 'Финансы: переводы, начисления, реквизиты и посещаемость',
  '/analytics': 'Аналитика: успеваемость и посещаемость по группам',
  '/chats': 'Чаты групп', '/support': 'Сообщить об ошибке',
};
const studentPages: Record<string, string> = {
  '/student': 'Мои работы: выполнение, состояние и результаты',
  '/student/schedule': 'Расписание ученика', '/student/materials': 'Опубликованные материалы доступных курсов',
  '/student/chats': 'Чаты моих групп', '/support': 'Сообщить об ошибке',
};

@Controller('learning')
export class LearningController {
  constructor(private readonly auth: AuthService, private readonly db: Database, private readonly openRouter: OpenRouter) {}

  private async tutor(request: Request) {
    return this.auth.tutorCabinet(sessionToken(request));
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

  @Post('ai/guide')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async guide(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    const { cabinetId, role } = account;
    if (!cabinetId || account.mustChangePassword || (role !== 'TUTOR' && role !== 'STUDENT')) throw new ForbiddenException();
    const { aiAgentAvailable } = await this.auth.plan(account);
    if (!aiAgentAvailable) throw new ForbiddenException('ИИ-агент доступен на тарифе Pro');
    if (role === 'STUDENT') {
      const now = Date.now();
      const current = await this.db.workDelivery.findMany({
        where: { cabinetId, studentId: account.id, startedAt: { gt: new Date(now - 720 * 60_000) }, submittedAt: null,
          assignment: { durationMinutes: { not: null }, OR: [{ dueAt: null }, { dueAt: { gt: new Date(now) } }] } },
        select: { startedAt: true, assignment: { select: { durationMinutes: true } } },
      });
      if (current.some((row) => row.startedAt!.getTime() + row.assignment.durationMinutes! * 60_000 > now)) {
        throw new ConflictException('Помощник временно недоступен во время проверочной');
      }
    }
    const { answer, to, usage } = await this.openRouter.guide(field(body, 'question', 1, 1400), role === 'TUTOR' ? tutorPages : studentPages);
    await this.db.aiUsage.create({ data: { cabinetId, operation: 'CABINET_GUIDE', promptTokens: usage?.prompt_tokens, completionTokens: usage?.completion_tokens } });
    return { answer, to };
  }
}
