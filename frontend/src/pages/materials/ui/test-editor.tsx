import { PageBreadcrumbs } from "@/shared/ui/page-breadcrumbs";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import { CourseAssistant } from "./course-assistant";
import { DatePickerInput } from "@mantine/dates";
import {
  IconBraces,
  IconCalendar,
  IconClock,
  IconCopy,
  IconSparkles,
  IconUpload,
} from "@tabler/icons-react";
import { api } from "@/shared/api/http";
import {
  Image,
  FileInput,
  FileButton,
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Group,
  Modal,
  NumberInput,
  Paper,
  Radio,
  ScrollArea,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { ApiError } from "@/shared/api/http";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { courseQuery, promptsQuery } from "@/entities/course";
import { StructuredFields } from "./structured-fields";
import { questionKinds, structured } from "@/entities/work";
import type { Question, QuestionType } from "@/entities/work";
import { planQuery } from "@/entities/session";
import { saveTest, testImport, testQuery, testsQuery } from "../api/tests";
import type { CourseTest } from "../api/tests";
import { CourseLoadState } from "./load-state";
import styles from "./materials.module.css";

const kinds = questionKinds;
const blank = (): Question => ({
  type: "single_choice",
  text: "",
  options: ["", ""],
  correct: [0],
});

function changeKind(type: QuestionType, text: string): Question {
  if (type === "table")
    return {
      type,
      text,
      headers: ["", ""],
      rows: [
        [" ", ""],
        [" ", ""],
      ],
      correct: ["", ""],
    };
  if (type === "true_false")
    return { type, text, statements: ["", ""], correct: [-1, -1] };
  if (type === "fill_blank")
    return {
      type,
      text: text.includes("___") ? text : text + " ___",
      options: [],
      correct: [""],
    };
  if (type === "numeric") return { type, text, target: 0, tolerance: 0 };
  if (type === "file_answer" || type === "long_answer") return { type, text };
  if (type === "short_answer") return { type, text, correct: [""] };
  if (type === "matching")
    return { type, text, left: ["", ""], options: ["", ""], correct: [-1, -1] };
  return {
    type,
    text,
    options: ["", ""],
    correct: type === "single_choice" ? [0] : [0, 1],
  };
}

function ExtendedFields({
  question,
  update,
}: {
  question: Question;
  update: (question: Question) => void;
}) {
  if (structured(question))
    return <StructuredFields question={question} update={update} />;
  if (question.type === "numeric")
    return (
      <Group grow>
        <NumberInput
          label="Правильное число"
          placeholder="Введите число"
          value={question.target ?? ""}
          onChange={(value) =>
            update({
              ...question,
              target: typeof value === "number" ? value : undefined,
            })
          }
        />
        <NumberInput
          label="Абсолютная погрешность"
          placeholder="0"
          min={0}
          value={question.tolerance ?? ""}
          onChange={(value) =>
            update({
              ...question,
              tolerance: typeof value === "number" ? value : undefined,
            })
          }
        />
      </Group>
    );
  if (question.type === "sequence")
    return <StructuredFields question={question} update={update} />;
  return null;
}

function ImportDraft({
  pro,
  onClose,
  onAppend,
}: {
  pro: boolean;
  onClose: () => void;
  onAppend: (questions: Question[]) => Promise<void>;
}) {
  const [step, setStep] = useState<"json" | "ai" | "prompt">("json");
  const [file, setFile] = useState<File | null>(null);
  const [answer, setAnswer] = useState<File | null>(null);
  const ai = step === "ai";
  const notify = useActionNotification();
  const prompts = useQuery(promptsQuery);
  const run = useMutation({
    mutationFn: async (source: File) => {
      if (ai) {
        const data = new FormData();
        data.append("task", source);
        if (!answer) throw new Error("Выберите файл с ответами");
        if (
          !answer.size ||
          answer.size > 20_971_520 ||
          !/\.(pdf|docx?|txt|md|png|jpe?g)$/i.test(answer.name)
        )
          throw new Error(
            "Выберите непустой файл ответов Word, PDF, TXT, MD, PNG или JPEG до 20 МБ",
          );
        data.append("answer", answer);
        return api<{ questions: Question[] }>(
          "learning/ai/document/" + source.name.split(".").pop()?.toLowerCase(),
          "POST",
          data,
        );
      }
      let input: unknown;
      try {
        input = JSON.parse(await source.text());
      } catch {
        throw new Error("Проверьте синтаксис JSON");
      }
      if (!input || typeof input !== "object" || Array.isArray(input))
        throw new Error("Ожидается объект с массивом questions");
      return testImport(input as Record<string, unknown>);
    },
    onSuccess: async ({ questions }) => {
      await onAppend(questions);
      onClose();
    },
  });
  function choose(source: File | null) {
    if (!source || run.isPending) return;
    if (
      !source.size ||
      !(ai ? /\.(docx?|pdf)$/i : /\.json$/i).test(source.name) ||
      source.size > (ai ? 20_971_520 : 2_000_000)
    ) {
      notify(
        ai ? "Выберите Word или PDF до 20 МБ" : "Выберите JSON до 2 МБ",
        "error",
      );
      return;
    }
    run.reset();
    if (ai) setAnswer(null);
    setFile(source);
    if (!ai) run.mutate(source);
  }
  function back() {
    setAnswer(null);
    setFile(null);
    setStep("json");
    run.reset();
  }
  return (
    <Modal
      opened
      onClose={() => {
        if (!run.isPending) onClose();
      }}
      centered
      size={650}
      radius="xl"
      padding={24}
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.modalTitle,
      }}
      title={
        ai
          ? "ИИ-импорт"
          : step === "prompt"
            ? "Промпт для JSON"
            : "Импорт теста"
      }
    >
      <Stack gap={16}>
        {step === "prompt" ? (
          <>
            <Text c="dimmed" size="sm">
              Скопируйте текст и добавьте свои материалы в ИИ-чат.
            </Text>
            <Paper p={16} className={styles.secondary}>
              <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                {prompts.data?.testDraft}
              </Text>
            </Paper>
            <Group justify="end">
              <Button variant="light" onClick={back}>
                Назад
              </Button>
              <Button
                bg="var(--element-accent)"
                c="black"
                leftSection={<IconCopy size={18} />}
                disabled={!prompts.data}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      prompts.data!.testDraft,
                    );
                    notify("Промпт скопирован");
                    back();
                  } catch {
                    notify("Не удалось скопировать текст", "error");
                  }
                }}
              >
                Скопировать текст
              </Button>
            </Group>
          </>
        ) : (
          <>
            <Text c="dimmed" size="sm">
              {ai
                ? "Выберите задание и отдельный файл с ответами. ИИ извлечёт вопросы, ответы и иллюстрации. Вопросы добавятся к текущим, и тест сразу сохранится. Проверьте ключи и рисунки после импорта. До 20 МБ на файл. При запуске импорта документы могут быть отправлены в Yandex AI Studio."
                : "Вопросы из JSON добавятся к текущим, и тест сразу сохранится. Для Word или PDF выберите импорт с ИИ."}
            </Text>
            {!ai && (
              <>
                <Paper className={styles.secondary} p={16}>
                  <Stack gap={8}>
                    <Text fw={500} size="sm">
                      Пример файла
                    </Text>
                    <Text size="sm" style={{ overflowWrap: "anywhere" }}>
                      {
                        '{"questions":[{"type":"single_choice","text":"Сколько атомов углерода в пропане?","options":["2","3","4"],"correct":[1]}]}'
                      }
                    </Text>
                  </Stack>
                </Paper>
                <Paper className={styles.secondary} p={16}>
                  <Stack gap={10}>
                    <Text fw={500}>Промпт для подготовки JSON</Text>
                    <Text size="sm" c="dimmed">
                      Если тест ещё не в формате JSON, используйте промпт для
                      ИИ.
                    </Text>
                    <Group justify="center" gap={6}>
                      <Button
                        variant="light"
                        leftSection={<IconCopy size={18} />}
                        disabled={run.isPending}
                        onClick={() => setStep("prompt")}
                      >
                        Скопировать промпт
                      </Button>
                      <Button
                        bg="var(--element-accent)"
                        c="black"
                        leftSection={<IconSparkles size={18} />}
                        disabled={!pro || run.isPending}
                        onClick={() => {
                          back();
                          setStep("ai");
                        }}
                      >
                        Импорт с ИИ{!pro && " · Pro"}
                      </Button>
                    </Group>
                  </Stack>
                </Paper>
              </>
            )}
            <Stack
              className={styles.drop}
              align="center"
              gap={8}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                choose(event.dataTransfer.files[0]);
              }}
            >
              <IconUpload size={22} />
              <Text fw={500}>
                {file?.name ||
                  (ai ? "Перетащите Word или PDF" : "Перетащите JSON сюда")}
              </Text>
              <Text c="dimmed" size="xs">
                {ai
                  ? "Поддерживаются DOC, DOCX и PDF"
                  : "Или выберите файл на компьютере"}
              </Text>
              <FileButton
                onChange={choose}
                accept={ai ? ".doc,.docx,.pdf" : ".json"}
              >
                {(props) => (
                  <Button {...props} variant="light" disabled={run.isPending}>
                    {ai ? "Выбрать файл" : "Выбрать JSON"}
                  </Button>
                )}
              </FileButton>
            </Stack>
            {ai && (
              <FileInput
                required
                label="Файл с ответами"
                placeholder="Выберите Word, PDF, TXT, MD, PNG или JPEG"
                clearable
                accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg"
                value={answer}
                onChange={setAnswer}
                disabled={run.isPending}
              />
            )}
            {run.error && <EditorError error={run.error} />}
            <Group justify="end">
              <Button
                variant="light"
                disabled={run.isPending}
                onClick={ai ? back : onClose}
              >
                {ai ? "Назад" : "Отмена"}
              </Button>
              {run.isPending && (
                <Text role="status" size="sm">
                  Создаём и сохраняем тест…
                </Text>
              )}
              {ai && (
                <Button
                  disabled={!file || !answer}
                  loading={run.isPending}
                  onClick={() => file && run.mutate(file)}
                >
                  Импортировать
                </Button>
              )}
              {!ai && run.isError && file && (
                <Button onClick={() => run.mutate(file)}>
                  Повторить импорт
                </Button>
              )}
            </Group>
          </>
        )}
        {step === "prompt" && prompts.error && (
          <Alert color="red">{prompts.error.message}</Alert>
        )}
      </Stack>
    </Modal>
  );
}

function EditorError({ error }: { error: Error }) {
  return (
    <Alert role="alert" color="red" title={error.message}>
      {error instanceof ApiError &&
        error.issues.slice(0, 5).map(({ path, message }, index) => (
          <Text key={index} size="sm">
            {path
              .replace(
                /^questions\[(\d+)\].*$/,
                (_, n) => "Вопрос " + (Number(n) + 1),
              )
              .replace(/^questions$/, "Вопросы")}{" "}
            — {message}
          </Text>
        ))}
    </Alert>
  );
}

export function TestEditorPage() {
  const { courseId = "", testId = "" } = useParams();
  const draft = useQuery(testQuery(courseId, testId));
  const course = useQuery(courseQuery(courseId));
  const coursePath = "/materials/courses/" + courseId;
  return (
    <Stack gap={16}>
      <PageBreadcrumbs
        parents={[
          { label: "Все курсы", to: "/materials" },
          { label: course.data?.title ?? "Курс", to: coursePath },
          ...(draft.data
            ? [
                {
                  label: draft.data.isHomework ? "Содержание" : "Пробники",
                  to:
                    coursePath +
                    (draft.data.isHomework ? "?tab=contents" : "?tab=tests"),
                },
              ]
            : []),
        ]}
        current={draft.data?.title ?? "Тест"}
      />
      <CourseLoadState
        pending={draft.isPending}
        error={draft.error}
        onRetry={() => {
          void draft.refetch();
        }}
      />
      {draft.data && <Editor key={testId} initial={draft.data} />}
    </Stack>
  );
}

function Editor({ initial }: { initial: CourseTest }) {
  const client = useQueryClient();
  const [assistant, setAssistant] = useState(false);
  const course = useQuery(courseQuery(initial.courseId));
  const [draft, setDraft] = useState(initial);
  const [selected, setSelected] = useState(0);
  const questionPanel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = questionPanel.current;
    if (!panel) return;
    const fit = () => {
      const top = Math.max(16, panel.getBoundingClientRect().top);
      panel.style.setProperty("--question-panel-height", `${Math.max(180, window.innerHeight - top - 16)}px`);
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (panel.parentElement?.parentElement) observer.observe(panel.parentElement.parentElement);
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit, true);
    };
  }, []);
  const [uploading, setUploading] = useState<number>();
  const [dialog, setDialog] = useState<"import">();
  const notify = useActionNotification();
  const plan = useQuery(planQuery);
  const save = useMutation({
    mutationFn: saveTest,
    onSuccess: (updated) => {
      setDraft(updated);
      notify(updated.isHomework ? "ДЗ сохранено" : "Пробник сохранён");
      client.setQueryData(
        testQuery(updated.courseId, updated.id).queryKey,
        updated,
      );
      void client.invalidateQueries({
        queryKey: testsQuery(updated.courseId).queryKey,
        exact: true,
      });
    },
  });

  function change(patch: Partial<CourseTest>) {
    setDraft((previous) => ({ ...previous, ...patch }));
  }

  const question = draft.questions[selected];
  const short = question?.type === "short_answer";
  const basic =
    short ||
    question?.type === "single_choice" ||
    question?.type === "multiple_choice";
  function update(next: Question) {
    change({
      questions: draft.questions.map((item, index) =>
        index === selected ? next : item,
      ),
    });
  }

  function append(incoming: Question[]) {
    if (draft.questions.length + incoming.length > 100)
      return notify("В тесте может быть до 100 вопросов", "error");
    change({ questions: [...draft.questions, ...incoming] });
    if (draft.questions.length < 100) setSelected(draft.questions.length);
  }

  return (
    <>
      <Group justify="space-between">
        <Stack gap={4}>
          <TextInput
            variant="unstyled"
            aria-label="Название теста"
            placeholder="Название теста"
            value={draft.title}
            size="xl"
            styles={{ input: { fontSize: 30, fontWeight: 600, padding: 0 } }}
            onChange={(event) => change({ title: event.currentTarget.value })}
            maxLength={160}
          />
          <Text size="sm" c="dimmed">
            {draft.isHomework ? "Домашнее задание" : "Конструктор теста"}
          </Text>
        </Stack>
        <Button
          onClick={() => save.mutate(draft)}
          loading={save.isPending}
          disabled={!draft.questions.length || uploading !== undefined}
        >
          Сохранить тест
        </Button>
      </Group>
      {save.error && <EditorError error={save.error} />}
      <Paper className={styles.library}>
        <Group gap={12} align="flex-end">
          <DatePickerInput
            label="Доступен до"
            clearable
            placeholder="Выберите дату"
            locale="ru"
            valueFormat="DD.MM.YYYY"
            leftSection={<IconCalendar size={18} />}
            value={draft.availableUntil?.slice(0, 10) ?? null}
            onChange={(availableUntil) => change({ availableUntil })}
            flex={1}
            miw={170}
          />
          <Select
            label="Время на выполнение"
            placeholder="Без времени"
            flex={1}
            miw={180}
            leftSection={<IconClock size={18} />}
            allowDeselect={false}
            value={String(draft.durationMinutes)}
            onChange={(value) => change({ durationMinutes: Number(value) })}
            data={Array.from({ length: 37 }, (_, i) => ({
              value: String(i * 5),
              label: i ? i * 5 + " мин" : "Без времени",
            }))}
          />
          <Button
            variant="light"
            disabled={save.isPending || uploading !== undefined}
            onClick={() => setDialog("import")}
            leftSection={<IconBraces size={18} />}
          >
            Импорт
          </Button>
          {plan.data?.aiAgentAvailable && (
            <>
              <ActionIcon
                size={44}
                radius="md"
                aria-label="Открыть ЭлементAI"
                title="ЭлементAI"
                disabled={!course.data || uploading !== undefined}
                onClick={() => setAssistant(true)}
              >
                <IconSparkles size={23} color="white" fill="white" />
              </ActionIcon>
              {course.data && (
                <CourseAssistant
                  opened={assistant}
                  course={course.data}
                  current={draft.questions}
                  apply={(questions) => {
                    change({ questions });
                    setSelected(0);
                  }}
                  onClose={() => setAssistant(false)}
                />
              )}
            </>
          )}
        </Group>
      </Paper>
      <Box className={styles.detailGrid}>
        <Paper className={`${styles.library} ${styles.questionPanel}`} ref={questionPanel}>
          <Group justify="space-between">
            <Title order={2}>Вопросы</Title>
            <Badge className={styles.badge}>{draft.questions.length}</Badge>
          </Group>
          <ScrollArea type="auto" offsetScrollbars="present" className={styles.questionScroll}
            viewportProps={{ tabIndex: 0, "aria-label": "Список вопросов" }}>
            <Stack gap={12}>
              {draft.questions.map((item, index) => (
                <UnstyledButton
                  key={index}
                  className={styles.question}
                  data-active={index === selected || undefined}
                  aria-pressed={index === selected}
                  onClick={() => setSelected(index)}
                >
                  <Group wrap="nowrap" gap={10}>
                    <Badge
                      className={styles.badge}
                      size="lg"
                      miw={30}
                      px={6}
                      style={{ flexShrink: 0 }}
                    >
                      {index + 1}
                    </Badge>
                    <Stack gap={2} miw={0}>
                      <Text fw={500} size="sm" truncate>
                        {item.text || "Новый вопрос"}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {kinds[item.type]}
                      </Text>
                    </Stack>
                  </Group>
                </UnstyledButton>
              ))}
            </Stack>
          </ScrollArea>
          <Button
            variant="light"
            onClick={() => append([blank()])}
            disabled={draft.questions.length >= 100}
          >
            Добавить вопрос
          </Button>
        </Paper>
        <Paper className={styles.library}>
          {question ? (
            <Stack gap={16}>
              <Group justify="space-between" align="end">
                <Title order={2} mr="auto">
                  Вопрос {selected + 1}
                </Title>
                <NumberInput
                  label="Максимальный балл"
                  w={145}
                  min={1}
                  max={100}
                  allowDecimal={false}
                  value={question.maxScore ?? 1}
                  onChange={(value) => {
                    if (typeof value === "number")
                      update({ ...question, maxScore: value });
                  }}
                />

                <Select
                  label="Тип ответа"
                  maw="100%"
                  w={245}
                  aria-label="Тип вопроса"
                  data={Object.entries(kinds)
                    .filter(
                      ([k]) =>
                        k !== "long_answer" || question.type === "long_answer",
                    )
                    .map(([value, label]) => ({
                      value,
                      label,
                    }))}
                  value={question.type}
                  allowDeselect={false}
                  onChange={(value) => {
                    if (!value || value === question.type) return;
                    update({
                      ...changeKind(value as QuestionType, question.text),
                      maxScore: question.maxScore,
                      imageId: question.imageId,
                      extraImages: question.extraImages,
                    });
                  }}
                />
              </Group>
              <FileButton
                accept="image/png,image/jpeg,image/webp"
                onChange={async (file) => {
                  if (!file || uploading !== undefined) return;
                  setUploading(selected);
                  try {
                    const bitmap = await createImageBitmap(file);
                    const scale = Math.min(
                      1,
                      1600 / Math.max(bitmap.width, bitmap.height),
                    );
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.max(
                      1,
                      Math.round(bitmap.width * scale),
                    );
                    canvas.height = Math.max(
                      1,
                      Math.round(bitmap.height * scale),
                    );
                    canvas
                      .getContext("2d")!
                      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
                    bitmap.close();
                    const blob = await new Promise<Blob | null>((resolve) =>
                      canvas.toBlob(resolve),
                    );
                    if (!blob || blob.size > 5 * 1024 * 1024) throw new Error();
                    const { imageId } = await api<{ imageId: string }>(
                      "learning/figures",
                      "POST",
                      new File([blob], "figure.png"),
                      "application/octet-stream",
                    );
                    setDraft((previous) => ({
                      ...previous,
                      questions: previous.questions.map((item, index) =>
                        index === selected
                          ? item.imageId
                            ? {
                                ...item,
                                extraImages: [
                                  ...(item.extraImages ?? []),
                                  imageId,
                                ],
                              }
                            : { ...item, imageId }
                          : item,
                      ),
                    }));
                  } catch {
                    notify(
                      "Не удалось добавить рисунок. Выберите изображение меньшего размера",
                      "error",
                    );
                  } finally {
                    setUploading(undefined);
                  }
                }}
              >
                {(props) => (
                  <Button
                    {...props}
                    variant="light"
                    w="fit-content"
                    disabled={
                      uploading !== undefined ||
                      save.isPending ||
                      (question.extraImages?.length ?? 0) >= 9
                    }
                    loading={uploading === selected}
                  >
                    {question.imageId
                      ? "Добавить ещё рисунок"
                      : "Добавить рисунок"}
                  </Button>
                )}
              </FileButton>
              {[question.imageId, ...(question.extraImages ?? [])]
                .filter(Boolean)
                .map((id, i, all) => (
                  <Stack key={i}>
                    <Image
                      fit="contain"
                      mah={300}
                      src={"/api/learning/figures/" + id}
                      alt={"Рисунок " + (i + 1)}
                    />
                    <Button
                      variant="light"
                      onClick={() => {
                        const [imageId, ...rest] = all.filter(
                          (_, n) => n !== i,
                        );
                        update({
                          ...question,
                          imageId,
                          extraImages: rest as string[],
                        });
                      }}
                    >
                      Убрать рисунок
                    </Button>
                  </Stack>
                ))}
              <Textarea
                label="Текст вопроса"
                placeholder={
                  question.type === "fill_blank"
                    ? "Обозначьте пропуски тремя подчёркиваниями ___"
                    : "Введите условие задания"
                }
                value={question.text}
                onChange={(event) =>
                  update({ ...question, text: event.currentTarget.value })
                }
                maxLength={12_000}
                minRows={2}
                autosize
              />
              {[
                "multiple_choice",
                "matching",
                "sequence",
                "fill_blank",
                "table",
                "true_false",
              ].includes(question.type) && (
                <Select
                  label="Схема начисления"
                  w="fit-content"
                  allowDeselect={false}
                  data={[
                    { value: "exact", label: "Точное совпадение" },
                    { value: "ege_1err", label: "Допуск одной ошибки" },
                    { value: "per_item", label: "Баллы за элементы" },
                  ]}
                  value={question.scoring ?? "exact"}
                  onChange={(value) => {
                    if (value)
                      update({
                        ...question,
                        scoring: value as Question["scoring"],
                      });
                  }}
                />
              )}
              {basic ? (
                <>
                  <Text fw={500}>
                    {short ? "Допустимые ответы" : "Варианты ответа"}
                  </Text>
                  {!short && (
                    <Text size="sm" c="dimmed">
                      Отметьте{" "}
                      {question.type === "single_choice"
                        ? "один правильный вариант."
                        : "все правильные варианты."}
                    </Text>
                  )}
                  {(short
                    ? (question.correct as string[])
                    : (question.options ?? [])
                  ).map((answer, index, answers) => (
                    <Group
                      key={index}
                      gap={8}
                      wrap="nowrap"
                      className={styles.answer}
                    >
                      {!short &&
                        (question.type === "single_choice" ? (
                          <Radio
                            aria-label={`Верный вариант ${index + 1}`}
                            checked={(question.correct as number[]).includes(
                              index,
                            )}
                            onChange={() =>
                              update({ ...question, correct: [index] })
                            }
                          />
                        ) : (
                          <Checkbox
                            aria-label={`Верный вариант ${index + 1}`}
                            checked={(question.correct as number[]).includes(
                              index,
                            )}
                            onChange={(event) => {
                              const current = question.correct as number[];
                              update({
                                ...question,
                                correct: event.currentTarget.checked
                                  ? [...current, index]
                                  : current.filter((value) => value !== index),
                              });
                            }}
                          />
                        ))}
                      <TextInput
                        aria-label={`Ответ ${index + 1}`}
                        flex={1}
                        maxLength={short ? 800 : 4000}
                        value={answer}
                        placeholder="Введите ответ"
                        onChange={(event) => {
                          const entries = answers.map((value, position) =>
                            position === index
                              ? event.currentTarget.value
                              : value,
                          );
                          update(
                            short
                              ? { ...question, correct: entries }
                              : { ...question, options: entries },
                          );
                        }}
                      />
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Удалить вариант ${index + 1}`}
                        disabled={answers.length <= (short ? 1 : 2)}
                        onClick={() => {
                          const entries = answers.filter(
                            (_, position) => position !== index,
                          );
                          if (short) update({ ...question, correct: entries });
                          else
                            update({
                              ...question,
                              options: entries,
                              correct: (question.correct as number[])
                                .filter((value) => value !== index)
                                .map((value) =>
                                  value > index ? value - 1 : value,
                                ),
                            });
                        }}
                      >
                        <AssetIcon name="course-close" />
                      </ActionIcon>
                    </Group>
                  ))}
                  <Button
                    variant="light"
                    w="fit-content"
                    disabled={
                      (short
                        ? (question.correct?.length ?? 0)
                        : (question.options?.length ?? 0)) >= 24
                    }
                    onClick={() =>
                      update(
                        short
                          ? {
                              ...question,
                              correct: [...(question.correct as string[]), ""],
                            }
                          : {
                              ...question,
                              options: [...(question.options ?? []), ""],
                            },
                      )
                    }
                  >
                    Добавить вариант
                  </Button>
                </>
              ) : (
                <ExtendedFields
                  key={selected + ":" + question.type}
                  question={question}
                  update={update}
                />
              )}
              <Group justify="flex-end">
                <Button
                  variant="subtle"
                  color="red"
                  disabled={uploading !== undefined}
                  onClick={() => {
                    change({
                      questions: draft.questions.filter(
                        (_, index) => index !== selected,
                      ),
                    });
                    setSelected(
                      Math.max(
                        0,
                        Math.min(selected, draft.questions.length - 2),
                      ),
                    );
                  }}
                >
                  Удалить вопрос
                </Button>
              </Group>
            </Stack>
          ) : (
            <Text c="dimmed">
              {plan.data?.aiAgentAvailable
                ? "Добавьте вопрос или импортируйте тест из Word, PDF или JSON."
                : "Добавьте вопрос или импортируйте тест из JSON."}
            </Text>
          )}
        </Paper>
      </Box>
      {dialog && (
        <ImportDraft
          pro={!!plan.data?.aiAgentAvailable}
          onClose={() => setDialog(undefined)}
          onAppend={async (incoming) => {
            if (draft.questions.length + incoming.length > 100)
              throw new Error("В тесте может быть до 100 вопросов");
            const updated = {
              ...draft,
              questions: [...draft.questions, ...incoming],
            };
            setSelected(draft.questions.length);
            setDraft(updated);
            try {
              await save.mutateAsync(updated);
            } catch {
              notify(
                "Вопросы добавлены в редактор. Исправьте ошибку и сохраните тест вручную.",
                "error",
              );
            }
          }}
        />
      )}
    </>
  );
}
