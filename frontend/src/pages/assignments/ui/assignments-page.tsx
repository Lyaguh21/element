import { PageBreadcrumbs } from "@/shared/ui/page-breadcrumbs";
import { workTitle } from "@/entities/work/model/student-course";
import type { WorkDetails } from "@/entities/work";
import {
  IconChevronDown,
  IconPencil,
  IconCircleCheck,
  IconCircleX,
  IconCheck,
  IconSparkles,
} from "@tabler/icons-react";
import { Box, Avatar, Divider, ThemeIcon, UnstyledButton } from "@mantine/core";
import { IconBook, IconChevronRight } from "@tabler/icons-react";
import { useMediaQuery } from "@mantine/hooks";
import { structured, StructuredAnswer } from "@/entities/work";
import { Image as Figure } from "@mantine/core";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useDirectoryQuery } from "@/entities/student-directory";
import {
  formatWorkDate,
  gradeSuggestion,
  issueRetake,
  issueWork,
  reviewWork,
  teacherDetail,
  teacherWorks,
  workStatus,
  workTemplates,
} from "@/entities/work";
import { planQuery, sessionQuery } from "@/entities/session";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { FormulaText } from "@/shared/ui/formula-text";
import { WorkAttachments } from "@/features/work-attachments";
import styles from "./assignments.module.css";

const filters = [
  { value: "review", label: "На проверку" },
  { value: "assigned", label: "Назначены" },
  { value: "checked", label: "Проверены" },
  { value: "all", label: "Все" },
];

function IssueDialog({
  onClose,
  onIssued,
  studentId,
  groupId,
}: {
  onClose: () => void;
  onIssued: (count: number) => void;
  studentId?: string | null;
  groupId?: string | null;
}) {
  const { data: directory, error: directoryError } = useDirectoryQuery();
  const { data: templates, error: templateError } = useQuery(workTemplates);
  const [testId, setTestId] = useState<string | null>(null);
  const [targets, setTargets] = useState<string[]>(
    studentId ? ["s:" + studentId] : groupId ? ["g:" + groupId] : [],
  );
  const [date, setDate] = useState("");
  const [timed, setTimed] = useState(false);
  const issue = useMutation({
    mutationFn: issueWork,
    onSuccess: ({ recipients }) => onIssued(recipients),
  });

  return (
    <Modal
      opened
      centered
      size={504}
      radius="xl"
      padding={24}
      title="Выдать работу"
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.modalTitle,
      }}
      closeButtonProps={{ "aria-label": "Закрыть" }}
      onClose={() => {
        if (!issue.isPending) onClose();
      }}
    >
      <Stack gap={16}>
        <Select
          label="Работа"
          placeholder="Выберите пробник"
          searchable
          value={testId}
          onChange={setTestId}
          data={
            templates?.map(({ id, title, courseTitle }) => ({
              value: id,
              label: `${title} · ${courseTitle}`,
            })) ?? []
          }
          rightSection={<AssetIcon name="chevron-down" />}
          nothingFoundMessage="Сохранённых пробников нет"
        />
        <MultiSelect
          label="Кому выдать"
          placeholder="Ученики или группы"
          searchable
          value={targets}
          onChange={setTargets}
          data={[
            {
              group: "Ученики",
              items: (directory?.students ?? [])
                .filter(({ archived }) => !archived)
                .map(({ name, id }) => ({ label: name, value: `s:${id}` })),
            },
            {
              group: "Группы",
              items: (directory?.groups ?? []).map(({ name, id }) => ({
                label: name,
                value: `g:${id}`,
              })),
            },
          ]}
          nothingFoundMessage="Получатели не найдены"
        />
        <TextInput
          label="Срок сдачи (МСК)"
          type="datetime-local"
          value={date}
          onChange={(event) => setDate(event.currentTarget.value)}
        />
        <Switch
          label="Ограничить время после начала"
          disabled={
            !templates?.find((item) => item.id === testId)?.durationMinutes
          }
          checked={
            timed &&
            !!templates?.find((item) => item.id === testId)?.durationMinutes
          }
          onChange={(event) => setTimed(event.currentTarget.checked)}
        />
        {(issue.error || directoryError || templateError) && (
          <Alert color="red" role="alert">
            {(issue.error ?? directoryError ?? templateError)?.message}
          </Alert>
        )}
        <Group justify="space-between" gap={8}>
          <Button component={Link} to="/materials" variant="light">
            Создать в конструкторе
          </Button>
          <Button
            loading={issue.isPending}
            disabled={!testId || !targets.length}
            onClick={() => {
              if (!testId) return;
              issue.mutate({
                testId,
                dueAt: date ? new Date(`${date}+03:00`).toISOString() : null,
                timed,
                studentIds: targets
                  .filter((id) => id.startsWith("s:"))
                  .map((id) => id.slice(2)),
                groupIds: targets
                  .filter((id) => id.startsWith("g:"))
                  .map((id) => id.slice(2)),
              });
            }}
          >
            Выдать работу
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function ReviewPage({ id, close }: { id: string; close: () => void }) {
  const query = useQuery(teacherDetail(id));
  const detail = query.data;
  const offset = useQuery(sessionQuery).data?.utcOffsetMinutes;
  return (
    <Stack className={styles.page} gap={14}>
      <PageBreadcrumbs
        parents={[{ label: "Работы", to: "/assignments" }]}
        current={detail?.homeworkId ? "Проверка ДЗ" : "Проверка работы"}
      />
      {query.isPending && <Text>Загружаем работу…</Text>}
      {query.error && <Alert color="red">{query.error.message}</Alert>}
      {detail && (
        <>
          <Group justify="space-between">
            <Stack gap={4} flex="1 1 280px">
              <Title order={1}>{workTitle(detail)}</Title>
              <Text c="dimmed" size="sm">
                {detail.courseTitle}
              </Text>
            </Stack>
            <Paper className={styles.surface} p={10}>
              <Group gap={8}>
                <Avatar radius="md" color="ink" name={detail.student} />
                <Stack gap={0}>
                  <Text fw={600} size="sm">
                    {detail.student}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {detail.submittedAt
                      ? "Сдано " + formatWorkDate(detail.submittedAt, offset)
                      : workStatus(detail)}
                  </Text>
                </Stack>
              </Group>
            </Paper>
          </Group>
          {detail.submittedAt ? (
            <ReviewForm detail={detail} close={close} />
          ) : (
            <Paper className={styles.panel}>Ученик ещё не сдал работу.</Paper>
          )}
        </>
      )}
    </Stack>
  );
}
function ReviewForm({
  detail,
  close,
}: {
  detail: WorkDetails;
  close: () => void;
}) {
  const { id, questions, answers } = detail;
  const indexes = questions.map((_, i) => i);
  const manual = indexes.filter((i) =>
    ["file_answer", "long_answer"].includes(questions[i].type),
  );
  const auto = indexes.filter((i) => !manual.includes(i));
  const [view, show] = useState<number | "auto" | "summary">(
    detail.reviewedAt
      ? "summary"
      : auto.length
        ? "auto"
        : (manual[0] ?? "summary"),
  );
  const [marks, setMarks] = useState(() =>
    indexes.map((i) => detail.points?.[i] ?? null),
  );
  const [draft, setDraft] = useState<number | string>("");
  const [editAuto, setEditAuto] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const sent = !!detail.reviewedAt && !editing;
  const missing = manual.filter((i) => marks[i] == null);
  const max = (i: number) => questions[i].maxScore ?? 1;
  const sum = (ids: number[], maximum = false) =>
    ids.reduce((n, i) => n + (maximum ? max(i) : (marks[i] ?? 0)), 0);
  const score = sent ? (detail.score ?? sum(indexes)) : sum(indexes);
  const navigate = (v: typeof view) => {
    show(v);
    setDraft(typeof v === "number" ? (marks[v] ?? "") : "");
  };
  const notify = useActionNotification();
  const client = useQueryClient();
  const plan = useQuery(planQuery);
  const [feedback, setFeedback] = useState(detail?.feedback ?? "");
  const [repeatMode, setRepeatMode] = useState<"correction" | "retake" | null>(
    null,
  );
  const [repeatQuestions, setRepeatQuestions] = useState<string[]>([]);
  const repeat = useMutation({
    mutationFn: () =>
      issueRetake(
        id,
        repeatMode === "correction" ? repeatQuestions.map(Number) : [],
        repeatMode === "correction",
      ),
    onSuccess: () => {
      notify(
        repeatMode === "correction"
          ? "РНО выдана"
          : "Повторная работа доступна ученику",
      );
      setRepeatMode(null);
      void client.invalidateQueries(teacherWorks);
      return client.invalidateQueries(teacherWorks);
    },
  });
  const save = useMutation({
    mutationFn: ({ version, score }: { version: number; score: number }) =>
      reviewWork(id, version, score, feedback.trim(), marks.map(Number)),
    onSuccess: (result) => {
      client.setQueryData(teacherDetail(id).queryKey, result);
      void client.invalidateQueries(teacherWorks);
      notify("Проверка сохранена");
      setEditAuto(null);
      setEditing(false);
    },
  });
  const row = (label: string, points: number | string, total: number) => (
    <Group justify="space-between" gap="xs">
      <Text size="sm">{label}</Text>
      <Text size="sm" fw={600}>
        {points} / {total}
      </Text>
    </Group>
  );
  const total = (
    <Group align="baseline" gap={6}>
      <Text fz={28} fw={600}>
        {score}
      </Text>
      <Text fw={600} c="dimmed">
        / {detail.maximum}
      </Text>
    </Group>
  );
  const nav = (key: typeof view, title: string, note: string) => (
    <UnstyledButton
      key={key}
      className={styles.nav}
      aria-pressed={view === key}
      onClick={() => navigate(key)}
    >
      <Group gap={8} wrap="nowrap">
        <ThemeIcon variant="white" color="ink" radius="md">
          {key === "auto" ? (
            <IconCheck size={18} />
          ) : (
            <IconSparkles size={18} />
          )}
        </ThemeIcon>
        <Stack gap={2}>
          <Text size="sm" fw={600}>
            {title}
          </Text>
          <Text size="xs" c="dimmed">
            {note}
          </Text>
        </Stack>
      </Group>
    </UnstyledButton>
  );
  const prompt = (i: number) => (
    <Stack gap={6}>
      <Text fw={600} component="div">
        <FormulaText
          value={(view === "auto" ? i + 1 + ". " : "") + questions[i].text}
        />
      </Text>
      {[questions[i].imageId, ...(questions[i].extraImages ?? [])].map(
        (img, j) =>
          img && (
            <Figure
              key={j}
              fit="contain"
              mah={400}
              src={"/api/learning/figures/" + img}
              alt={"Рисунок " + (j + 1)}
            />
          ),
      )}
    </Stack>
  );
  const display = (i: number, key: boolean) => {
    const q = questions[i];
    const value = key ? (q.correct ?? []) : answers[i];
    if (structured(q)) return <StructuredAnswer item={q} value={value} />;
    const text =
      key && q.type === "numeric"
        ? String(q.target) + (q.tolerance ? " ± " + q.tolerance : "")
        : Array.isArray(value)
          ? value
              .map((v) => (typeof v === "number" ? q.options?.[v] : v))
              .join(", ")
          : value;
    return <FormulaText value={text || "Без ответа"} />;
  };
  const q = typeof view === "number" ? questions[view] : null;
  return (
    <Box className={styles.review} data-wide={view === "summary" || undefined}>
      {view !== "summary" && (
        <Paper className={styles.panel}>
          <Stack gap={10}>
            <Title order={2} mb={6}>
              Задания
            </Title>
            {!!auto.length &&
              nav("auto", "Тестовые задания", auto.length + " · автоматически")}
            {manual.map((i) =>
              nav(
                i,
                "Задание " + (i + 1),
                sent || marks[i] != null ? "Проверено" : "На проверке",
              ),
            )}
          </Stack>
        </Paper>
      )}
      <Paper className={styles.panel}>
        {view === "auto" ? (
          <Stack>
            <Group justify="space-between">
              <Title order={2}>Тестовые задания</Title>
              <Text size="xs" className={styles.tag}>
                Проверено автоматически
              </Text>
            </Group>
            <Text c="dimmed" size="sm">
              Ответы сопоставлены с ключами. Верно{" "}
              {auto.filter((i) => marks[i] === max(i)).length} из {auto.length}.
            </Text>
            <Table.ScrollContainer minWidth={465}>
              <Table
                className={styles.answers}
                verticalSpacing="lg"
                horizontalSpacing={8}
              >
                <Table.Thead>
                  <Table.Tr>
                    {[
                      "Вопрос",
                      "Ответ ученика",
                      "Правильный ответ",
                      "Балл",
                    ].map((t) => (
                      <Table.Th key={t}>{t}</Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {auto.map((i) => {
                    const complex = structured(questions[i]);
                    const open = expanded === i;
                    return (
                      <Fragment key={i}>
                        <Table.Tr>
                          <Table.Td colSpan={complex ? 3 : 1}>
                            <UnstyledButton
                              w="100%"
                              aria-expanded={open}
                              onClick={() => setExpanded(open ? null : i)}
                            >
                              <Group gap={6} wrap="nowrap" align="flex-start">
                                <ThemeIcon size="sm" variant="light">
                                  {open ? (
                                    <IconChevronDown size={16} />
                                  ) : (
                                    <IconChevronRight size={16} />
                                  )}
                                </ThemeIcon>
                                <Text
                                  component="span"
                                  fw={600}
                                  size="sm"
                                  lineClamp={open ? 1 : 3}
                                >
                                  {i + 1}. {questions[i].text}
                                </Text>
                              </Group>
                            </UnstyledButton>
                          </Table.Td>
                          {!complex && (
                            <>
                              <Table.Td>{display(i, false)}</Table.Td>
                              <Table.Td>{display(i, true)}</Table.Td>
                            </>
                          )}
                          <Table.Td>
                            {!sent && editAuto === i ? (
                              <Group gap={4} wrap="nowrap" justify="end">
                                <NumberInput
                                  w={66}
                                  clampBehavior="strict"
                                  autoFocus
                                  onFocus={(e) => e.currentTarget.select()}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") setEditAuto(null);
                                  }}
                                  aria-label={"Балл за задание " + (i + 1)}
                                  size="xs"
                                  min={0}
                                  max={max(i)}
                                  allowDecimal={false}
                                  value={marks[i] ?? 0}
                                  onChange={(v) =>
                                    setMarks(
                                      marks.map((m, j) =>
                                        i === j
                                          ? Math.min(
                                              max(i),
                                              Math.max(0, Number(v) || 0),
                                            )
                                          : m,
                                      ),
                                    )
                                  }
                                />
                                <ActionIcon
                                  variant="light"
                                  aria-label="Готово"
                                  onClick={() => setEditAuto(null)}
                                >
                                  <IconCheck size={16} />
                                </ActionIcon>
                              </Group>
                            ) : (
                              <Group gap={4} justify="end" wrap="nowrap">
                                {marks[i] === max(i) ? (
                                  <IconCircleCheck
                                    size={16}
                                    color="var(--mantine-color-green-8)"
                                  />
                                ) : (
                                  <IconCircleX
                                    size={16}
                                    color="var(--mantine-color-red-7)"
                                  />
                                )}
                                <Text size="sm" fw={600}>
                                  {marks[i]} / {max(i)}
                                </Text>
                                {!sent && (
                                  <ActionIcon
                                    variant="light"
                                    aria-label={
                                      "Изменить балл за задание " + (i + 1)
                                    }
                                    onClick={() => setEditAuto(i)}
                                  >
                                    <IconPencil size={16} />
                                  </ActionIcon>
                                )}
                              </Group>
                            )}
                          </Table.Td>
                        </Table.Tr>
                        {open && (
                          <Table.Tr>
                            <Table.Td colSpan={4} pt={0}>
                              <Paper className={styles.secondary} p="md">
                                <Stack gap="sm">
                                  {prompt(i)}
                                  {!!questions[i].options?.length && (
                                    <Stack gap={4}>
                                      <Text size="sm" fw={600}>
                                        Варианты ответа
                                      </Text>
                                      {questions[i].options?.map(
                                        (option, j) => (
                                          <Box key={j}>
                                            <FormulaText value={option} />
                                          </Box>
                                        ),
                                      )}
                                    </Stack>
                                  )}
                                  <Divider />
                                  <Text size="sm" fw={600}>
                                    Ответ ученика
                                  </Text>
                                  {display(i, false)}
                                  <Text size="sm" fw={600} c="green.9">
                                    Правильный ответ
                                  </Text>
                                  {display(i, true)}
                                </Stack>
                              </Paper>
                            </Table.Td>
                          </Table.Tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </Stack>
        ) : q && typeof view === "number" ? (
          <Stack>
            <Group justify="space-between">
              <Title order={2}>Задание {view + 1}</Title>
              <Text className={styles.tag} size="xs">
                Развёрнутый ответ
              </Text>
            </Group>
            {prompt(view)}
            <Paper p={16} className={styles.secondary}>
              <Stack gap={8}>
                <Text size="sm" c="dimmed" fw={600}>
                  Ответ ученика
                </Text>
                {q.type === "file_answer" ? (
                  <WorkAttachments teacher deliveryId={id} position={view} />
                ) : (
                  display(view, false)
                )}
              </Stack>
            </Paper>
            {q.reference && (
              <Stack gap={4}>
                <Text size="sm" fw={600} c="dimmed">
                  Эталон ответа
                </Text>
                <FormulaText value={q.reference} />
              </Stack>
            )}
            {q.rubric && (
              <Stack gap={4}>
                <Text size="sm" fw={600} c="dimmed">
                  Критерии проверки
                </Text>
                <FormulaText value={q.rubric} />
              </Stack>
            )}
            {!sent &&
              plan.data?.aiAgentAvailable &&
              q.type === "long_answer" &&
              !!answers[view] && (
                <Paper className={styles.secondary} p={16}>
                  <GradeSuggestion
                    key={view}
                    id={id}
                    position={view}
                    version={detail.version}
                  />
                </Paper>
              )}
            <Divider />
            {sent ? (
              row("Балл за задание", marks[view] ?? "—", max(view))
            ) : (
              <Group justify="space-between" align="end">
                <NumberInput
                  label={"Балл за задание из " + max(view)}
                  placeholder="Введите балл"
                  min={0}
                  max={max(view)}
                  allowDecimal={false}
                  value={draft}
                  onChange={setDraft}
                />
                <Button
                  disabled={
                    typeof draft !== "number" || draft < 0 || draft > max(view)
                  }
                  onClick={() => {
                    if (typeof draft !== "number") return;
                    setMarks(marks.map((m, i) => (i === view ? draft : m)));
                    navigate(missing.find((i) => i !== view) ?? "summary");
                  }}
                >
                  Подтвердить оценку
                </Button>
              </Group>
            )}
          </Stack>
        ) : (
          <Stack h="100%">
            <Group justify="space-between">
              <Title order={2}>Итог работы</Title>
              {total}
            </Group>
            {sent ? (
              <Paper p={16} className={styles.secondary}>
                <Text fw={600}>Результат отправлен ученику</Text>
                <Text size="sm" c="dimmed">
                  {detail.feedback || "Ученик увидит баллы в карточке работы."}
                </Text>
              </Paper>
            ) : (
              !!missing.length && (
                <Paper p={16} className={styles.secondary}>
                  <Stack gap={8}>
                    <Text fw={600}>Остались ответы на проверку</Text>
                    <Button
                      w="fit-content"
                      variant="light"
                      onClick={() => navigate(missing[0])}
                    >
                      Продолжить проверку
                    </Button>
                  </Stack>
                </Paper>
              )
            )}
            <Divider />
            {row("Тестовая часть", sum(auto), sum(auto, true))}
            {manual.map((i) => (
              <Box key={i}>
                {row(
                  "Задание " + (i + 1) + " · развёрнутый ответ",
                  marks[i] ?? "—",
                  max(i),
                )}
              </Box>
            ))}
            <Divider />
            {!sent && (
              <>
                {" "}
                <Textarea
                  label="Комментарий ученику"
                  placeholder="Добавьте комментарий, если нужно"
                  minRows={3}
                  autosize
                  maxLength={4000}
                  value={feedback}
                  onChange={(e) => setFeedback(e.currentTarget.value)}
                />
                {save.error && <Alert color="red">{save.error.message}</Alert>}
                <Group justify="space-between" mt="auto">
                  <Button
                    variant="light"
                    onClick={() => navigate(auto.length ? "auto" : manual[0])}
                  >
                    К заданиям
                  </Button>
                  <Button
                    disabled={!!missing.length}
                    loading={save.isPending}
                    onClick={() =>
                      save.mutate({ version: detail.version, score })
                    }
                  >
                    Закончить проверку
                  </Button>
                </Group>
              </>
            )}
            {sent && (
              <Stack mt="auto">
                <Group justify="space-between">
                  <Button
                    variant="light"
                    onClick={() => {
                      setEditing(true);
                      navigate(auto.length ? "auto" : manual[0]);
                    }}
                  >
                    Изменить оценку
                  </Button>
                  {detail.purpose !== "CORRECTION" && (
                    <>
                      <Button
                        variant="light"
                        onClick={() => {
                          repeat.reset();
                          setRepeatQuestions(
                            indexes
                              .filter((i) => (marks[i] ?? 0) < max(i))
                              .map(String),
                          );
                          setRepeatMode("correction");
                        }}
                      >
                        Выдать РНО
                      </Button>
                      <Button
                        variant="light"
                        onClick={() => {
                          repeat.reset();
                          setRepeatMode("retake");
                        }}
                      >
                        Выдать повторно
                      </Button>
                    </>
                  )}
                  <Button onClick={close}>Вернуться к работам</Button>
                </Group>
              </Stack>
            )}
          </Stack>
        )}
      </Paper>
      {view !== "summary" && (
        <Paper className={styles.panel}>
          <Stack gap={16}>
            <Title order={3}>Итог работы</Title>
            <Text
              size="xs"
              className={styles.tag}
              bg={sent ? undefined : "orange.1"}
            >
              {sent ? "Отправлено" : "Предварительно"}
            </Text>
            {total}
            <Divider />
            {row("Тестовая часть", sum(auto), sum(auto, true))}
            {row("Развёрнутые", sum(manual), sum(manual, true))}
            <Button
              fullWidth
              leftSection={<IconChevronRight size={16} />}
              onClick={() => navigate("summary")}
            >
              Перейти к итогу
            </Button>
          </Stack>
        </Paper>
      )}
      {repeatMode && (
        <Modal
          opened
          centered
          onClose={() => {
            if (!repeat.isPending) setRepeatMode(null);
          }}
          title={
            repeatMode === "correction"
              ? "Выдать РНО"
              : "Выдать повторную работу"
          }
        >
          <Stack>
            {repeatMode === "correction" ? (
              <MultiSelect
                label="Вопросы для работы над ошибками"
                placeholder="Выберите задания"
                data={questions.map(({ text }, index) => ({
                  value: String(index),
                  label: index + 1 + ". " + text.slice(0, 90),
                }))}
                value={repeatQuestions}
                onChange={setRepeatQuestions}
                searchable
                clearable
              />
            ) : (
              <Text size="sm">
                Ученику будут назначены все задания этой работы.
              </Text>
            )}
            {repeat.error && <Alert color="red">{repeat.error.message}</Alert>}
            <Button
              loading={repeat.isPending}
              disabled={repeatMode === "correction" && !repeatQuestions.length}
              onClick={() => repeat.mutate()}
            >
              {repeatMode === "correction" ? "Выдать РНО" : "Выдать повторно"}
            </Button>
          </Stack>
        </Modal>
      )}
    </Box>
  );
}
function GradeSuggestion({
  id,
  position,
  version,
}: {
  id: string;
  position: number;
  version: number;
}) {
  const grade = useMutation({
    mutationFn: () => gradeSuggestion(id, position),
  });
  const result = grade.data?.version === version ? grade.data : undefined;
  return (
    <Stack gap={6}>
      <Button
        variant="light"
        w="fit-content"
        loading={grade.isPending}
        onClick={() => grade.mutate()}
      >
        Оценить с ИИ
      </Button>
      {grade.error && (
        <Alert color="red" role="alert">
          {grade.error.message} Можно выставить балл вручную.
        </Alert>
      )}
      {result && (
        <>
          <Text size="sm" fw={500}>
            Рекомендация ИИ · {result.score} из {result.maximum}
          </Text>
          <Text size="sm">
            <FormulaText value={result.comment} />
          </Text>
        </>
      )}
    </Stack>
  );
}

export function AssignmentsPage() {
  const directory = useDirectoryQuery();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const { data: account } = useQuery(sessionQuery);
  const query = useQuery(teacherWorks);
  const compact = useMediaQuery("(max-width: 480px)");
  const [filter, setFilter] = useState("review");
  const [kind, setKind] = useState("all");
  const [issue, setIssue] = useState(
    params.has("student") || params.has("group"),
  );
  const selected = params.get("item");
  const notify = useActionNotification();
  const shown = (query.data ?? []).filter(
    (row) =>
      filter === "all" ||
      (filter === "review" && row.submittedAt && !row.reviewedAt) ||
      (filter === "assigned" && !row.submittedAt) ||
      (filter === "checked" && row.reviewedAt),
  );

  const isHomework = (work: (typeof shown)[number]) =>
    !!(
      work.homeworkId ||
      query.data?.find(({ id }) => id === work.rootId)?.homeworkId
    );
  const categories = [
    { value: "all", label: "Все", items: shown },
    { value: "homework", label: "ДЗ", items: shown.filter(isHomework) },
    {
      value: "test",
      label: "Тесты",
      items: shown.filter((w) => !isHomework(w) && w.purpose !== "INITIAL"),
    },
    {
      value: "mock",
      label: "Пробники",
      items: shown.filter((w) => !isHomework(w) && w.purpose === "INITIAL"),
    },
  ];
  const visible = (categories.find((c) => c.value === kind) ?? categories[0])
    .items;
  const changeStatus = (value: string) => {
    setFilter(value);
    setKind("all");
  };

  if (selected)
    return (
      <ReviewPage key={selected} id={selected} close={() => setParams({})} />
    );
  return (
    <Stack gap={24} className={styles.page}>
      <Group justify="space-between">
        <Stack gap={4}>
          <Title order={1}>Работы</Title>
          <Text size="sm" c="dimmed">
            Выдавайте работы и проверяйте ответы учеников.
          </Text>
        </Stack>
        <Button onClick={() => setIssue(true)}>Выдать работу</Button>
      </Group>
      <Group>
        {" "}
        {compact ? (
          <Select
            aria-label="Статус работ"
            placeholder="Выберите статус"
            data={filters}
            value={filter}
            onChange={(value) => value && changeStatus(value)}
            allowDeselect={false}
            w="100%"
          />
        ) : (
          <SegmentedControl
            aria-label="Статус работ"
            data={filters}
            value={filter}
            onChange={changeStatus}
            classNames={{
              root: styles.secondary,
              indicator: styles.indicator,
            }}
          />
        )}
      </Group>
      <Paper className={styles.panel} flex={1}>
        <Stack gap={16}>
          <Group justify="space-between" gap={12}>
            <Title order={2}>
              {filters.find(({ value }) => value === filter)?.label}
            </Title>
            <Group gap={8} role="group" aria-label="Тип работы">
              {categories.map(({ value, label, items }) => (
                <Button
                  key={value}
                  size="compact-md"
                  px={12}
                  radius="md"
                  variant="light"
                  className={styles.category}
                  data-active={kind === value || undefined}
                  aria-pressed={kind === value}
                  onClick={() => setKind(value)}
                >
                  {label}
                  <Text component="span" size="xs" c="dimmed" ml={6}>
                    {items.length}
                  </Text>
                </Button>
              ))}
            </Group>
          </Group>
          {query.isPending && <Text role="status">Загружаем работы…</Text>}
          {query.error && (
            <Alert color="red" role="alert">
              {query.error.message}
            </Alert>
          )}
          {query.isSuccess && !visible.length && (
            <Text c="dimmed" size="sm">
              В этом разделе пока нет работ.
            </Text>
          )}
          {!!visible.length && (
            <Table.ScrollContainer minWidth={650}>
              <Table verticalSpacing={12} className={styles.workTable}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Работа</Table.Th>
                    <Table.Th>Ученик</Table.Th>
                    <Table.Th>Сдано</Table.Th>
                    <Table.Th>
                      {filter === "review" ? "Что проверить" : "Статус"}
                    </Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {visible.map((item) => (
                    <Table.Tr key={item.id}>
                      <Table.Td>
                        <Group gap={10} wrap="nowrap">
                          <Paper
                            className={styles.secondary}
                            p={10}
                            style={{
                              display: "grid",
                              placeItems: "center",
                              flexShrink: 0,
                            }}
                          >
                            <IconBook size={18} />
                          </Paper>
                          <Stack gap={2}>
                            <Text fw={500} size="sm">
                              {workTitle(item)}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {item.courseTitle}
                              {item.purpose === "RETAKE"
                                ? " · Повторная попытка"
                                : item.purpose === "CORRECTION"
                                  ? " · Работа над ошибками"
                                  : ""}
                            </Text>
                          </Stack>
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Text fw={600} size="sm">
                          {item.student}
                        </Text>
                        {item.sourceGroupIds.length > 0 && (
                          <Text size="xs" c="dimmed">
                            {directory.data?.groups
                              .filter(({ id }) =>
                                item.sourceGroupIds.includes(id),
                              )
                              .map(({ name }) => name)
                              .join(", ")}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        {item.submittedAt
                          ? formatWorkDate(
                              item.submittedAt,
                              account?.utcOffsetMinutes,
                            )
                          : "—"}
                      </Table.Td>
                      <Table.Td>
                        {filter === "review" && item.reviewCount ? (
                          <Badge variant="light" color="orange" tt="none">
                            Ответов · {item.reviewCount}
                          </Badge>
                        ) : (
                          <Badge
                            variant="light"
                            color={
                              item.reviewedAt
                                ? "green"
                                : item.submittedAt
                                  ? "orange"
                                  : item.expired
                                    ? "red"
                                    : item.startedAt
                                      ? "blue"
                                      : "gray"
                            }
                            tt="none"
                          >
                            {workStatus(item)}
                          </Badge>
                        )}
                      </Table.Td>
                      <Table.Td>
                        <Button
                          variant="light"
                          onClick={() => setParams({ item: item.id })}
                          leftSection={<IconChevronRight size={18} />}
                        >
                          {item.submittedAt && !item.reviewedAt
                            ? "Проверить"
                            : "Открыть"}
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
        </Stack>
      </Paper>
      {issue && (
        <IssueDialog
          studentId={params.get("student")}
          groupId={params.get("group")}
          onClose={() => {
            setIssue(false);
            if (params.has("student") || params.has("group")) setParams({});
          }}
          onIssued={(count) => {
            if (params.has("student") || params.has("group")) setParams({});
            setIssue(false);
            changeStatus("assigned");
            notify(`Работа выдана. Получателей: ${count}`);
            void client.invalidateQueries(teacherWorks);
          }}
        />
      )}
    </Stack>
  );
}
