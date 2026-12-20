import { structured, StructuredAnswer } from "@/entities/work";
import { Image as Figure } from "@mantine/core";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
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
import { useState } from "react";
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

function ReviewDialog({ id, close }: { id: string; close: () => void }) {
  const query = useQuery(teacherDetail(id));
  return (
    <Modal
      opened
      centered
      size={820}
      radius="xl"
      padding={24}
      title={query.data?.title ?? "Работа"}
      onClose={close}
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.modalTitle,
      }}
      closeButtonProps={{ "aria-label": "Закрыть" }}
    >
      {query.isPending && <Text role="status">Загружаем работу…</Text>}
      {query.error && (
        <Alert color="red" role="alert">
          {query.error.message}
        </Alert>
      )}
      {query.data && <ReviewForm id={id} close={close} />}
    </Modal>
  );
}

function ReviewForm({ id, close }: { id: string; close: () => void }) {
  const notify = useActionNotification();
  const client = useQueryClient();
  const { data: detail } = useQuery(teacherDetail(id));
  const plan = useQuery(planQuery);
  const [score, setScore] = useState<number | string>(
    detail?.score ??
      detail?.points?.reduce<number>((sum, points) => sum + (points ?? 0), 0) ??
      0,
  );
  const [feedback, setFeedback] = useState(detail?.feedback ?? "");
  const [repeatQuestions, setRepeatQuestions] = useState<string[]>([]);
  const repeat = useMutation({
    mutationFn: () => issueRetake(id, repeatQuestions.map(Number)),
    onSuccess: () => {
      notify("Повторная работа доступна ученику");
      return client.invalidateQueries(teacherWorks);
    },
  });
  const save = useMutation({
    mutationFn: ({ version, score }: { version: number; score: number }) =>
      reviewWork(id, version, score, feedback.trim()),
    onSuccess: (result) => {
      client.setQueryData(teacherDetail(id).queryKey, result);
      void client.invalidateQueries(teacherWorks);
      notify("Проверка сохранена");
      close();
    },
  });
  if (!detail) return null;

  return (
    <Stack gap={16}>
      <Text size="sm" c="dimmed">
        {detail.student} · {detail.courseTitle} · {workStatus(detail)}
      </Text>
      {detail.submittedAt &&
        detail.questions.map((question, index) => {
          const answer = detail.answers[index];
          const correct = question.correct ?? [];
          const readable = (values: number[] | string[]) =>
            values
              .map((key) =>
                typeof key === "number"
                  ? (question.options?.[key] ?? "—")
                  : key,
              )
              .join(", ");
          const points = detail.points?.[index];
          return (
            <Paper p={16} className={styles.secondary} key={index}>
              <Stack gap={6}>
                <Group justify="space-between">
                  <Text size="sm" fw={500}>
                    <FormulaText value={`${index + 1}. ${question.text}`} />
                    {[question.imageId, ...(question.extraImages ?? [])].map(
                      (id, i) =>
                        id && (
                          <Figure
                            key={i}
                            fit="contain"
                            mah={400}
                            src={"/api/learning/figures/" + id}
                            alt={"Рисунок " + (i + 1)}
                          />
                        ),
                    )}
                  </Text>
                  <Badge
                    variant="light"
                    color={points === null ? "gray" : points ? "green" : "red"}
                  >
                    {points === null
                      ? "Ручная проверка"
                      : `${points ?? 0} / ${question.maxScore ?? 1}`}
                  </Badge>
                </Group>
                {structured(question) ? (
                  <>
                    <Text size="sm">Ответ ученика</Text>
                    <StructuredAnswer item={question} value={answer} />
                    <Text size="sm">Правильный ответ</Text>
                    <StructuredAnswer item={question} value={correct} />
                  </>
                ) : question.type === "file_answer" ? (
                  <WorkAttachments
                    deliveryId={detail.id}
                    position={index}
                    teacher
                  />
                ) : (
                  <Text size="sm">
                    <FormulaText
                      value={
                        "Ответ ученика: " +
                        ((Array.isArray(answer) ? readable(answer) : answer) ||
                          "Без ответа")
                      }
                    />
                  </Text>
                )}
                {!structured(question) && (
                  <Text size="sm" c="dimmed">
                    <FormulaText
                      value={
                        "Ключ: " +
                        (question.type === "numeric"
                          ? String(question.target) +
                            " ± " +
                            String(question.tolerance)
                          : question.type === "long_answer" ||
                              question.type === "file_answer"
                            ? (question.reference ?? "")
                            : readable(correct))
                      }
                    />
                  </Text>
                )}
                {question.rubric && (
                  <Text size="sm" c="dimmed">
                    <FormulaText value={"Критерии: " + question.rubric} />
                  </Text>
                )}
                {plan.data?.aiAgentAvailable &&
                  question.type === "long_answer" &&
                  typeof answer === "string" &&
                  answer.trim() && (
                    <GradeSuggestion
                      id={id}
                      position={index}
                      version={detail.version}
                    />
                  )}
              </Stack>
            </Paper>
          );
        })}
      {detail.submittedAt && (
        <>
          <NumberInput
            label={`Итоговый балл из ${detail.maximum}`}
            min={0}
            max={detail.maximum}
            allowDecimal={false}
            value={score}
            onChange={setScore}
          />
          <Textarea
            label="Комментарий ученику"
            value={feedback}
            minRows={3}
            maxLength={4000}
            onChange={(event) => setFeedback(event.currentTarget.value)}
          />
          {save.error && (
            <Alert color="red" role="alert">
              {save.error.message}
            </Alert>
          )}
          <Group justify="flex-end">
            <Button
              loading={save.isPending}
              disabled={score === ""}
              onClick={() =>
                save.mutate({ version: detail.version, score: Number(score) })
              }
            >
              Сохранить результат
            </Button>
          </Group>
          {detail.purpose !== "CORRECTION" && (
            <Paper className={styles.secondary} p={16}>
              <Stack gap={8}>
                <MultiSelect
                  label="Вопросы для повторения"
                  placeholder="Все вопросы"
                  clearable
                  description="Выбранная часть попадёт в работу над ошибками. Для повторной попытки выдайте все вопросы."
                  data={detail.questions.map(({ text }, index) => ({
                    value: String(index),
                    label: `${index + 1}. ${text.slice(0, 90)}`,
                  }))}
                  value={repeatQuestions}
                  onChange={setRepeatQuestions}
                />
                {repeat.error && (
                  <Alert color="red" role="alert">
                    {repeat.error.message}
                  </Alert>
                )}
                <Button
                  variant="light"
                  w="fit-content"
                  loading={repeat.isPending}
                  onClick={() => repeat.mutate()}
                >
                  Выдать повторно
                </Button>
              </Stack>
            </Paper>
          )}
        </>
      )}
    </Stack>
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
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const { data: account } = useQuery(sessionQuery);
  const query = useQuery(teacherWorks);
  const [filter, setFilter] = useState("review");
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

  return (
    <Stack gap={24}>
      <Group justify="space-between">
        <Stack gap={4}>
          <Title order={1}>Работы</Title>
          <Text size="sm" c="dimmed">
            Выдавайте работы и проверяйте ответы учеников.
          </Text>
        </Stack>
        <Button onClick={() => setIssue(true)}>Выдать работу</Button>
      </Group>
      <Paper className={styles.panel}>
        <Stack gap={16}>
          <Group justify="space-between">
            <Title order={2}>
              {filters.find(({ value }) => value === filter)?.label}
            </Title>
            <SegmentedControl
              aria-label="Статус работ"
              data={filters}
              value={filter}
              onChange={setFilter}
              classNames={{
                root: styles.secondary,
                indicator: styles.indicator,
              }}
            />
          </Group>
          {query.isPending && <Text role="status">Загружаем работы…</Text>}
          {query.error && (
            <Alert color="red" role="alert">
              {query.error.message}
            </Alert>
          )}
          {query.isSuccess && !shown.length && (
            <Text c="dimmed" size="sm">
              В этом разделе пока нет работ.
            </Text>
          )}
          {!!shown.length && (
            <Table.ScrollContainer minWidth={650}>
              <Table verticalSpacing={12}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Работа</Table.Th>
                    <Table.Th>Ученик</Table.Th>
                    <Table.Th>Сдано</Table.Th>
                    <Table.Th>Статус</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {shown.map((item) => (
                    <Table.Tr key={item.id}>
                      <Table.Td>
                        <Group gap={10} wrap="nowrap">
                          <Paper className={styles.secondary} p={10}>
                            <AssetIcon name="book" />
                          </Paper>
                          <Stack gap={2}>
                            <Text fw={500} size="sm">
                              {item.title}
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
                      <Table.Td>{item.student}</Table.Td>
                      <Table.Td>
                        {item.submittedAt
                          ? formatWorkDate(
                              item.submittedAt,
                              account?.utcOffsetMinutes,
                            )
                          : "—"}
                      </Table.Td>
                      <Table.Td>
                        <Badge variant="light">{workStatus(item)}</Badge>
                      </Table.Td>
                      <Table.Td>
                        <Button
                          variant="light"
                          onClick={() => setParams({ item: item.id })}
                          leftSection={<AssetIcon name="chevron-right" />}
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
            setFilter("assigned");
            notify(`Работа выдана. Получателей: ${count}`);
            void client.invalidateQueries(teacherWorks);
          }}
        />
      )}
      {selected && (
        <ReviewDialog
          key={selected}
          id={selected}
          close={() => setParams({})}
        />
      )}
    </Stack>
  );
}
