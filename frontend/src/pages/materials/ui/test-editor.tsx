import { ActionIcon, Alert, Badge, Box, Button, Checkbox, Group, Modal, NumberInput, Paper, Radio, Select, Stack, Text, Textarea, TextInput, Title, UnstyledButton } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '@/shared/api/http';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { courseQuery, promptsQuery } from '@/entities/course';
import { questionKinds } from '@/entities/work';
import type { Question, QuestionType } from '@/entities/work';
import { planQuery } from '@/entities/session';
import { saveTest, testGenerate, testImport, testQuery, testsQuery } from '../api/tests';
import type { CourseTest } from '../api/tests';
import { CourseLoadState } from './load-state';
import styles from './materials.module.css';

const kinds = questionKinds;
const blank = (): Question => ({ type: 'single_choice', text: '', options: ['', ''], correct: [0] });

function changeKind(type: QuestionType, text: string): Question {
  if (type === 'numeric') return { type, text, target: 0, tolerance: 0 };
  if (type === 'long_answer' || type === 'file_answer') return { type, text, reference: '', rubric: '' };
  if (type === 'short_answer') return { type, text, correct: [''] };
  if (type === 'matching') return { type, text, left: ['', ''], options: ['', ''], correct: [0, 1] };
  return { type, text, options: ['', ''], correct: type === 'single_choice' ? [0] : [0, 1] };
}

function ExtendedFields({ question, update }: { question: Question; update: (question: Question) => void }) {
  if (question.type === 'numeric') return <Group grow>
    <NumberInput label="Правильное число" value={question.target ?? ''} onChange={(value) => update({ ...question, target: typeof value === 'number' ? value : undefined })} />
    <NumberInput label="Абсолютная погрешность" min={0} value={question.tolerance ?? ''} onChange={(value) => update({ ...question, tolerance: typeof value === 'number' ? value : undefined })} />
  </Group>;
  if (question.type === 'long_answer' || question.type === 'file_answer') return <>
    <Textarea label="Эталон ответа" maxLength={12_000} value={question.reference ?? ''} onChange={(event) => update({ ...question, reference: event.currentTarget.value })} />
    <Textarea label="Критерии ручной проверки" maxLength={4000} value={question.rubric ?? ''} onChange={(event) => update({ ...question, rubric: event.currentTarget.value })} />
  </>;
  return <>
    {question.type === 'matching' && <Textarea label="Левый столбец" description="По одному элементу на строку"
      value={question.left?.join('\n') ?? ''} onChange={(event) => update({ ...question, left: event.currentTarget.value.split('\n') })} />}
    <Textarea label={question.type === 'matching' ? 'Правый столбец' : 'Элементы'} description="По одному элементу на строку"
      value={question.options?.join('\n') ?? ''} onChange={(event) => update({ ...question, options: event.currentTarget.value.split('\n') })} />
    <TextInput key={question.type} label="Порядок правильных вариантов" description="Номера строк, начиная с 1, через запятую"
      defaultValue={(question.correct as number[] | undefined)?.map((value) => value + 1).join(', ')}
      onChange={(event) => update({ ...question, correct: event.currentTarget.value.split(',').map((value) => Number(value.trim()) - 1) })} />
  </>;
}

function ImportDraft({ ai, onClose, onAppend }: { ai: boolean; onClose: () => void; onAppend: (questions: Question[]) => void }) {
  const [json, setJson] = useState('');
  const [source, setSource] = useState('');
  const [instructions, setInstructions] = useState('Создай тест из пяти вопросов по материалу.');
  const [copied, setCopied] = useState('');
  const prompts = useQuery({ ...promptsQuery, enabled: !ai });
  const run = useMutation({ mutationFn: async () => {
    if (ai) return testGenerate(source, instructions);
    let input: unknown;
    try { input = JSON.parse(json); } catch { throw new Error('Проверьте синтаксис JSON'); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Ожидается объект с массивом questions');
    return testImport(input as Record<string, unknown>);
  }, onSuccess: ({ questions }) => { onAppend(questions); onClose(); } });
  return <Modal opened onClose={() => { if (!run.isPending) onClose(); }} title={ai ? 'AI-агент' : 'Импорт JSON'} centered size={680} radius="xl">
    <Stack gap={14}>
      {ai ? <>
        <Textarea label="Материалы для теста" value={source} onChange={(event) => setSource(event.currentTarget.value)} minRows={7} maxLength={24_000}
          description="Вставьте учебный текст без персональных данных." />
        <Textarea label="Что должен подготовить агент" value={instructions} onChange={(event) => setInstructions(event.currentTarget.value)} maxLength={2000} />
      </> : <>
        <Textarea label="JSON с вопросами" value={json} onChange={(event) => setJson(event.currentTarget.value)} minRows={8} autosize maxRows={16} />
        <Button variant="light" w="fit-content" disabled={!prompts.data} leftSection={<AssetIcon name="course-copy" />}
          onClick={async () => {
            if (!prompts.data) return;
            try { await navigator.clipboard.writeText(prompts.data.testDraft); setCopied('Промпт скопирован'); }
            catch { setCopied('Не удалось скопировать промпт'); }
          }}>Скопировать промпт</Button>
        {copied && <Text size="xs" role="status">{copied}</Text>}
      </>}
      {run.error && <EditorError error={run.error} />}
      <Group justify="flex-end">
        <Button onClick={() => run.mutate()} loading={run.isPending} disabled={ai ? !source.trim() || !instructions.trim() : !json.trim()}>
          {ai ? 'Создать черновик' : 'Добавить вопросы'}
        </Button>
      </Group>
    </Stack>
  </Modal>;
}

function EditorError({ error }: { error: Error }) {
  return <Alert role="alert" color="red" title={error.message}>{error instanceof ApiError &&
    error.issues.slice(0, 5).map(({ path, message }, index) => <Text key={index} size="sm">{path} — {message}</Text>)}</Alert>;
}

export function TestEditorPage() {
  const { courseId = '', testId = '' } = useParams();
  const draft = useQuery(testQuery(courseId, testId));
  const course = useQuery(courseQuery(courseId));
  return <Stack gap={16}>
    <Button component={Link} to={`/materials/courses/${courseId}?tab=tests`} variant="subtle" size="compact-sm" h={30} px={0}
      w="fit-content" leftSection={<AssetIcon name="chevron-left" />}>{course.data?.title ?? 'Курс'} / Пробники</Button>
    <CourseLoadState pending={draft.isPending} error={draft.error} onRetry={() => { void draft.refetch(); }} />
    {draft.data && <Editor key={testId} initial={draft.data} />}
  </Stack>;
}

function Editor({ initial }: { initial: CourseTest }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(initial);
  const [selected, setSelected] = useState(0);
  const [dialog, setDialog] = useState<'import' | 'ai'>();
  const [saved, setSaved] = useState(false);
  const plan = useQuery(planQuery);
  const save = useMutation({ mutationFn: saveTest, onSuccess: (updated) => {
    setDraft(updated); setSaved(true);
    client.setQueryData(testQuery(updated.courseId, updated.id).queryKey, updated);
    void client.invalidateQueries({ queryKey: testsQuery(updated.courseId).queryKey, exact: true });
  } });

  function change(patch: Partial<CourseTest>) {
    setSaved(false);
    setDraft((previous) => ({ ...previous, ...patch }));
  }

  const question = draft.questions[selected];
  const short = question?.type === 'short_answer';
  const basic = short || question?.type === 'single_choice' || question?.type === 'multiple_choice';
  function update(next: Question) {
    change({ questions: draft.questions.map((item, index) => index === selected ? next : item) });
  }

  function append(incoming: Question[]) {
    change({ questions: [...draft.questions, ...incoming].slice(0, 100) });
    if (draft.questions.length < 100) setSelected(draft.questions.length);
  }

  return <>
    <Group justify="space-between">
      <Stack gap={4}>
        <Title order={1}>{draft.title}</Title>
        <Text size="sm" c="dimmed">Конструктор теста</Text>
      </Stack>
      <Button onClick={() => save.mutate(draft)} loading={save.isPending} disabled={!draft.questions.length}>Сохранить тест</Button>
    </Group>
    {save.error && <EditorError error={save.error} />}
    {saved && <Text role="status" size="sm">Пробник сохранён</Text>}
    <Paper className={styles.library}>
      <Group gap={12} align="flex-end">
        <TextInput label="Название" value={draft.title} onChange={(event) => change({ title: event.currentTarget.value })} maxLength={160} flex={2} miw={150} />
        <TextInput type="date" label="Доступен до" value={draft.availableUntil?.slice(0, 10) ?? ''}
          onChange={(event) => change({ availableUntil: event.currentTarget.value || null })} flex={1} miw={135} />
        <NumberInput label="Время на выполнение" min={1} max={720} value={draft.durationMinutes} suffix=" минут" flex={1} miw={145}
          onChange={(value) => change({ durationMinutes: Number(value) })} />
        <Button variant="light" onClick={() => setDialog('import')} leftSection={<AssetIcon name="course-file" />}>Импорт</Button>
        {plan.data?.aiAgentAvailable && <Button color="lime.4" c="ink.9" onClick={() => setDialog('ai')} leftSection={<AssetIcon name="course-ai" />}>AI-агент</Button>}
      </Group>
    </Paper>
    <Box className={styles.detailGrid}>
      <Paper className={styles.library}>
        <Stack gap={12}>
          <Group justify="space-between"><Title order={2}>Вопросы</Title><Badge className={styles.badge}>{draft.questions.length}</Badge></Group>
          {draft.questions.map((item, index) => <UnstyledButton key={index} className={styles.question} data-active={index === selected || undefined}
            aria-pressed={index === selected} onClick={() => setSelected(index)}>
            <Group wrap="nowrap" gap={10}><Badge className={styles.badge}>{index + 1}</Badge>
              <Stack gap={2} miw={0}><Text fw={500} size="sm" truncate>{item.text || 'Новый вопрос'}</Text>
                <Text size="xs" c="dimmed">{kinds[item.type]}</Text></Stack>
            </Group>
          </UnstyledButton>)}
          <Button variant="light" onClick={() => append([blank()])} disabled={draft.questions.length >= 100}>Добавить вопрос</Button>
        </Stack>
      </Paper>
      <Paper className={styles.library}>
        {question ? <Stack gap={16}>
          <Group justify="space-between">
            <Title order={2}>Вопрос {selected + 1}</Title>
            <Select aria-label="Тип вопроса" data={Object.entries(kinds).map(([value, label]) => ({ value, label }))}
              value={question.type} allowDeselect={false} onChange={(value) => {
                if (!value || value === question.type) return;
                update(changeKind(value as QuestionType, question.text));
              }} />
          </Group>
          <Textarea label="Текст вопроса" value={question.text} onChange={(event) => update({ ...question, text: event.currentTarget.value })}
            maxLength={12_000} minRows={2} autosize />
          <Group align="end" grow>
            <NumberInput label="Максимальный балл" min={1} max={100} allowDecimal={false} value={question.maxScore ?? 1}
              onChange={(value) => { if (typeof value === 'number') update({ ...question, maxScore: value }); }} />
            {['multiple_choice', 'matching', 'sequence'].includes(question.type) && <Select label="Схема начисления" allowDeselect={false}
              data={[{ value: 'exact', label: 'Точное совпадение' }, { value: 'ege_1err', label: 'Допуск одной ошибки' }, { value: 'per_item', label: 'Баллы за элементы' }]}
              value={question.scoring ?? 'exact'} onChange={(value) => { if (value) update({ ...question, scoring: value as Question['scoring'] }); }} />}
          </Group>
          {basic ? <>
          <Text fw={500}>{short ? 'Допустимые ответы' : 'Варианты ответа'}</Text>
          {!short && <Text size="sm" c="dimmed">Отметьте {question.type === 'single_choice' ? 'один правильный вариант.' : 'все правильные варианты.'}</Text>}
          {(short ? question.correct as string[] : question.options ?? []).map((answer, index, answers) => <Group key={index} gap={8} wrap="nowrap" className={styles.answer}>
            {!short && (question.type === 'single_choice'
              ? <Radio aria-label={`Верный вариант ${index + 1}`} checked={(question.correct as number[]).includes(index)} onChange={() => update({ ...question, correct: [index] })} />
              : <Checkbox aria-label={`Верный вариант ${index + 1}`} checked={(question.correct as number[]).includes(index)} onChange={(event) => {
                const current = question.correct as number[];
                update({ ...question, correct: event.currentTarget.checked ? [...current, index] : current.filter((value) => value !== index) });
              }} />)}
            <TextInput aria-label={`Ответ ${index + 1}`} flex={1} maxLength={short ? 800 : 4000}
              value={answer} placeholder="Введите ответ" onChange={(event) => {
                const entries = answers.map((value, position) => position === index ? event.currentTarget.value : value);
                update(short ? { ...question, correct: entries } : { ...question, options: entries });
              }} />
            <ActionIcon variant="subtle" aria-label={`Удалить вариант ${index + 1}`} disabled={answers.length <= (short ? 1 : 2)} onClick={() => {
              const entries = answers.filter((_, position) => position !== index);
              if (short) update({ ...question, correct: entries });
              else update({ ...question, options: entries, correct: (question.correct as number[]).filter((value) => value !== index).map((value) => value > index ? value - 1 : value) });
            }}><AssetIcon name="course-close" /></ActionIcon>
          </Group>)}
            <Button variant="light" w="fit-content" disabled={(short ? question.correct?.length ?? 0 : question.options?.length ?? 0) >= 24}
              onClick={() => update(short ? { ...question, correct: [...question.correct as string[], ''] }
                : { ...question, options: [...question.options ?? [], ''] })}>Добавить вариант</Button>
          </> : <ExtendedFields key={selected} question={question} update={update} />}
          <Group justify="flex-end">
            <Button variant="subtle" color="red" onClick={() => {
              change({ questions: draft.questions.filter((_, index) => index !== selected) });
              setSelected(Math.max(0, Math.min(selected, draft.questions.length - 2)));
            }}>Удалить вопрос</Button>
          </Group>
        </Stack> : <Text c="dimmed">Добавьте вопрос вручную или импортируйте JSON.</Text>}
      </Paper>
    </Box>
    {dialog && <ImportDraft ai={dialog === 'ai'} onClose={() => setDialog(undefined)} onAppend={append} />}
  </>;
}
