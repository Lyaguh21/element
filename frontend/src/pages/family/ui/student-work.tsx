import { Image as Figure } from "@mantine/core";
import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Divider,
  Group,
  Paper,
  Radio,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  familyWorks,
  formatWorkDate,
  questionKinds,
  saveWork,
  startCorrection,
  startWork,
  studentDetail,
} from "@/entities/work";
import { sessionQuery } from "@/entities/session";
import type { Answer, Question, WorkDetails } from "@/entities/work";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { FormulaText } from "@/shared/ui/formula-text";
import { WorkAttachments } from "@/features/work-attachments";
import styles from "./family.module.css";

export function StudentWork() {
  const { id = "" } = useParams();
  const query = useQuery(studentDetail(id));
  return (
    <Stack gap={20}>
      <Button
        component={Link}
        to="/student"
        variant="subtle"
        w="fit-content"
        px={0}
        leftSection={<AssetIcon name="chevron-left" />}
      >
        Мои работы
      </Button>
      {query.isPending && <Text role="status">Загружаем работу…</Text>}
      {query.error && (
        <Alert color="red" role="alert">
          {query.error.message}
        </Alert>
      )}
      {query.data && <Attempt key={id} initial={query.data} />}
    </Stack>
  );
}

function remaining(cutoff: string | null) {
  if (!cutoff) return null;
  return Math.max(0, Math.ceil((Date.parse(cutoff) - Date.now()) / 1000));
}

function OrderedAnswer({
  item,
  value,
  update,
  disabled,
}: {
  item: Question;
  value: number[];
  update: (value: Answer) => void;
  disabled: boolean;
}) {
  const options = item.options ?? [];
  const rows =
    item.type === "matching"
      ? (item.left ?? [])
      : options.map((_, index) => `Позиция ${index + 1}`);
  return (
    <Stack gap={8}>
      {rows.map((label, index) => (
        <Select
          key={index}
          label={label}
          clearable
          disabled={disabled}
          value={value[index] >= 0 ? String(value[index]) : null}
          data={options.map((text, candidate) => ({
            label: text,
            value: String(candidate),
            disabled: value.some(
              (chosen, position) => position !== index && chosen === candidate,
            ),
          }))}
          onChange={(selected) =>
            update(
              rows.map((_, position) =>
                position === index
                  ? selected === null
                    ? -1
                    : Number(selected)
                  : (value[position] ?? -1),
              ),
            )
          }
        />
      ))}
    </Stack>
  );
}

function Attempt({ initial }: { initial: WorkDetails }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data: account } = useQuery(sessionQuery);
  const [work, setWork] = useState(initial);
  const [answers, setAnswers] = useState(initial.answers);
  const [selected, setSelected] = useState(0);
  const [seconds, setSeconds] = useState(() => remaining(initial.cutoff));
  const [end, setEnd] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  const [expiryError, setExpiryError] = useState(false);
  const [filesBusy, setFilesBusy] = useState(false);
  const dirty = JSON.stringify(answers) !== JSON.stringify(work.answers);
  const complete = (result: WorkDetails) => {
    setWork(result);
    if (result.submittedAt || !work.startedAt) setAnswers(result.answers);
    client.setQueryData(studentDetail(result.id).queryKey, result);
    void client.invalidateQueries(familyWorks);
  };
  const start = useMutation({
    mutationFn: () => startWork(work.id),
    onSuccess: complete,
  });
  const correction = useMutation({
    mutationFn: () => startCorrection(work.id),
    onSuccess: (result) => {
      void client.invalidateQueries(familyWorks);
      void navigate("/student/work/" + result.id);
    },
  });
  const record = useMutation({
    mutationFn: ({
      submit,
      snapshot,
      values,
    }: {
      submit: boolean;
      snapshot: WorkDetails;
      values: Answer[];
    }) => saveWork(snapshot, values, submit),
    onSuccess: complete,
  });

  useEffect(() => {
    if (!work.cutoff || work.submittedAt) return;
    const update = () => {
      const value = remaining(work.cutoff);
      setSeconds(value);
      if (value === 0) setEnd(true);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [work.cutoff, work.submittedAt]);

  useEffect(() => {
    if (!end || !work.startedAt || work.submittedAt || awaiting) return;
    setAwaiting(true);
    void client
      .fetchQuery(studentDetail(work.id))
      .then((result) => {
        setWork(result);
        setAnswers(result.answers);
        void client.invalidateQueries(familyWorks);
      })
      .catch(() => setExpiryError(true));
  }, [client, end, work.id, work.startedAt, work.submittedAt, awaiting]);

  useEffect(() => {
    if (
      !work.startedAt ||
      work.submittedAt ||
      end ||
      !dirty ||
      record.isPending ||
      record.isError
    )
      return;
    const id = window.setTimeout(
      () => record.mutate({ submit: false, snapshot: work, values: answers }),
      750,
    );
    return () => window.clearTimeout(id);
  }, [
    answers,
    dirty,
    work,
    end,
    record.isPending,
    record.isError,
    record.mutate,
  ]);

  const item = work.questions[selected];
  const hasMistakes =
    work.purpose !== "CORRECTION" &&
    work.questions.some((question, index) => {
      const points = work.points?.[index];
      return points != null && points < (question.maxScore ?? 1);
    });
  const selectedOptions = Array.isArray(answers[selected])
    ? (answers[selected] as number[])
    : [];

  function answer(value: Answer) {
    setAnswers((previous) =>
      previous.map((item, index) => (selected === index ? value : item)),
    );
  }

  return (
    <>
      <Stack gap={4}>
        <Title order={1}>{work.title}</Title>
        <Text c="dimmed" size="sm">
          {work.courseTitle}
        </Text>
      </Stack>
      {work.submittedAt ? (
        <Paper className={styles.panel}>
          <Stack gap={12}>
            <Title order={2}>
              {work.reviewedAt ? "Проверено" : "Работа отправлена"}
            </Title>
            <Text fw={500}>
              {work.score === null
                ? "Ожидает проверки"
                : `${work.score} из ${work.maximum}`}
            </Text>
            {work.feedback && <FormulaText value={work.feedback} />}
            {work.questions.map((question, index) => {
              const answer = work.answers[index];
              const readable = (values: string[] | number[]) =>
                values
                  .map((value) =>
                    typeof value === "number"
                      ? (question.options?.[value] ?? "—")
                      : value,
                  )
                  .join(", ");
              const key =
                question.type === "numeric"
                  ? `${question.target} ± ${question.tolerance}`
                  : readable(question.correct ?? []);
              const points = work.points?.[index];
              return (
                <Paper key={index} className={styles.secondary} p={12}>
                  <Stack gap={4}>
                    <Text fw={500}>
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
                    {question.type === "file_answer" ? (
                      <WorkAttachments deliveryId={work.id} position={index} />
                    ) : (
                      <Text size="sm">
                        <FormulaText
                          value={
                            "Ваш ответ: " +
                            ((Array.isArray(answer)
                              ? readable(answer)
                              : answer) || "Без ответа")
                          }
                        />
                      </Text>
                    )}
                    {key && (
                      <Text size="sm" c="dimmed">
                        <FormulaText value={"Правильный ответ: " + key} />
                      </Text>
                    )}
                    {points != null && (
                      <Text size="sm">
                        Баллы: {points} из {question.maxScore ?? 1}
                      </Text>
                    )}
                  </Stack>
                </Paper>
              );
            })}
            {correction.error && (
              <Alert color="red" role="alert">
                {correction.error.message}
              </Alert>
            )}
            {hasMistakes && (
              <Button
                w="fit-content"
                variant="light"
                loading={correction.isPending}
                onClick={() => correction.mutate()}
              >
                Работа над ошибками
              </Button>
            )}
          </Stack>
        </Paper>
      ) : !work.startedAt ? (
        <Paper className={styles.panel}>
          <Stack gap={16} align="flex-start">
            <Title order={2}>Готовы начать?</Title>
            <Text size="sm" c="dimmed">
              Вопросов: {work.questionCount}
              {work.durationMinutes
                ? ` · ${work.durationMinutes} минут после начала`
                : ""}
            </Text>
            {start.error && (
              <Alert color="red" role="alert">
                {start.error.message}
              </Alert>
            )}
            <Button
              disabled={work.expired || end}
              loading={start.isPending}
              onClick={() => start.mutate()}
            >
              Начать работу
            </Button>
          </Stack>
        </Paper>
      ) : (
        item && (
          <Box className={styles.editor}>
            <Paper className={styles.panel}>
              <Stack gap={16}>
                <Group justify="space-between">
                  <Title order={2}>
                    Вопрос {selected + 1} из {work.questions.length}
                  </Title>
                  <Badge variant="light" color="ink">
                    {questionKinds[item.type]}
                  </Badge>
                </Group>
                <Text fw={500}>
                  <FormulaText value={item.text} />
                </Text>
                {item.type === "short_answer" || item.type === "numeric" ? (
                  <TextInput
                    label="Ответ"
                    maxLength={item.type === "numeric" ? 120 : 800}
                    value={
                      typeof answers[selected] === "string"
                        ? (answers[selected] as string)
                        : ""
                    }
                    onChange={(event) => answer(event.currentTarget.value)}
                    disabled={end}
                  />
                ) : item.type === "long_answer" ? (
                  <Textarea
                    label="Развёрнутый ответ"
                    minRows={4}
                    maxLength={12_000}
                    value={
                      typeof answers[selected] === "string"
                        ? (answers[selected] as string)
                        : ""
                    }
                    onChange={(event) => answer(event.currentTarget.value)}
                    disabled={end}
                  />
                ) : item.type === "file_answer" ? (
                  <WorkAttachments
                    key={selected}
                    deliveryId={work.id}
                    position={selected}
                    editable={!end}
                    onBusy={setFilesBusy}
                  />
                ) : item.type === "matching" || item.type === "sequence" ? (
                  <OrderedAnswer
                    item={item}
                    value={selectedOptions}
                    update={answer}
                    disabled={end}
                  />
                ) : (
                  item.options?.map((option, index) => (
                    <Paper className={styles.secondary} p={14} key={index}>
                      {item.type === "single_choice" ? (
                        <Radio
                          label={<FormulaText value={option} inline />}
                          checked={selectedOptions.includes(index)}
                          onChange={() => answer([index])}
                          disabled={end}
                        />
                      ) : (
                        <Checkbox
                          label={<FormulaText value={option} inline />}
                          checked={selectedOptions.includes(index)}
                          disabled={end}
                          onChange={(event) =>
                            answer(
                              event.currentTarget.checked
                                ? [...selectedOptions, index]
                                : selectedOptions.filter(
                                    (value) => value !== index,
                                  ),
                            )
                          }
                        />
                      )}
                    </Paper>
                  ))
                )}
                <Divider />
                {record.error && (
                  <Alert color="red" role="alert">
                    {record.error.message}
                  </Alert>
                )}
                {end && (
                  <Text role="status">
                    {expiryError
                      ? "Время истекло. Обновите страницу, чтобы увидеть результат."
                      : "Время истекло. Загружаем результат последнего сохранённого черновика."}
                  </Text>
                )}
                <Group justify="space-between">
                  <Button
                    variant="light"
                    onClick={() =>
                      record.mutate({
                        submit: false,
                        snapshot: work,
                        values: answers,
                      })
                    }
                    disabled={record.isPending || end || !dirty}
                  >
                    Сохранить черновик
                  </Button>
                  {selected + 1 < work.questions.length ? (
                    <Button
                      disabled={filesBusy}
                      onClick={() => setSelected(selected + 1)}
                    >
                      Следующий вопрос
                    </Button>
                  ) : (
                    <Button
                      onClick={() =>
                        record.mutate({
                          submit: true,
                          snapshot: work,
                          values: answers,
                        })
                      }
                      loading={record.isPending}
                      disabled={end || filesBusy}
                    >
                      Сдать работу
                    </Button>
                  )}
                </Group>
              </Stack>
            </Paper>
            <Paper className={styles.panel}>
              <Stack gap={14}>
                <Title order={2}>Вопросы</Title>
                <Group gap={8}>
                  {work.questions.map((_, index) => (
                    <Button
                      key={index}
                      px={12}
                      aria-label={`Вопрос ${index + 1}`}
                      disabled={filesBusy}
                      aria-pressed={index === selected}
                      color={index === selected ? "lime.4" : "ink.1"}
                      c="ink.9"
                      onClick={() => setSelected(index)}
                    >
                      {index + 1}
                    </Button>
                  ))}
                </Group>
                <Divider />
                {work.durationMinutes && seconds !== null && (
                  <Group gap={8}>
                    <AssetIcon name="lesson-clock" />
                    <Text fw={500}>
                      {Math.floor(seconds / 60)}:
                      {String(seconds % 60).padStart(2, "0")}
                    </Text>
                  </Group>
                )}
                {work.dueAt && (
                  <Text c="dimmed" size="sm">
                    До {formatWorkDate(work.dueAt, account?.utcOffsetMinutes)}
                  </Text>
                )}
                <Text c="dimmed" size="xs">
                  {record.isPending
                    ? "Сохраняем…"
                    : dirty
                      ? "Есть несохранённые изменения"
                      : "Черновик сохранён"}
                </Text>
              </Stack>
            </Paper>
          </Box>
        )
      )}
    </>
  );
}
