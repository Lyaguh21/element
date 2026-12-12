import { lessonKindLabel } from "@/entities/calendar";
import {
  Avatar,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Paper,
  Progress,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { DonutChart, LineChart } from "@mantine/charts";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { coursesQuery } from "@/entities/course";
import {
  dateInMoscow,
  formatMoney,
  remainingAmount,
  type LedgerRow,
} from "@/entities/finance";
import type { Student } from "@/entities/student-directory";
import {
  bestReviewedAttempts,
  formatWorkDate,
  workStatus,
  type TeacherWork,
} from "@/entities/work";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { StudentPayments } from "./student-payments";
import styles from "./students.module.css";

export function StudentContacts({ student }: { student: Student }) {
  return (
    <Stack gap={10}>
      <Title order={3} size="h4">
        Контакты
      </Title>
      {[
        {
          role: "Ученик",
          name: student.name,
          phone: student.phone,
          telegram: student.telegram,
        },
        {
          role: "Родитель",
          name: student.parent,
          phone: student.parentPhone,
          telegram: student.parentTelegram,
        },
      ].map(({ role, name, phone, telegram }, index) => (
        <Stack key={role} gap={8}>
          {index > 0 && <Divider />}
          <Group justify="space-between" wrap="nowrap" gap={8}>
            <Stack gap={2} miw={0}>
              <Text size="xs" c="dimmed">
                {role}
              </Text>
              <Text size="sm" fw={500}>
                {name || "Имя не указано"}
              </Text>
              <Text size="xs" c="dimmed">
                {phone || "Телефон не указан"}
              </Text>
            </Stack>
            {telegram && (
              <Button
                component="a"
                href={telegram}
                target="_blank"
                rel="noreferrer"
                h={38}
                size="xs"
              >
                Telegram
              </Button>
            )}
          </Group>
        </Stack>
      ))}
    </Stack>
  );
}

export function StudentProfile({
  student,
  format,
  works,
  payments,
  nextLesson,
  actions,
  feedback,
}: {
  student: Student;
  format: string;
  works?: TeacherWork[];
  payments?: LedgerRow[];
  nextLesson: ReactNode;
  actions: ReactNode;
  feedback: ReactNode;
}) {
  const [tab, setTab] = useState("overview");
  const { data: courses } = useQuery(coursesQuery);
  const initial = works?.filter(({ purpose }) => purpose === "INITIAL") ?? [];
  const inTime = initial.filter(
    ({ submittedAt, dueAt }) =>
      submittedAt && (!dueAt || Date.parse(submittedAt) <= Date.parse(dueAt)),
  ).length;
  const onTime = initial.length
    ? Math.round((inTime * 100) / initial.length)
    : null;
  const assignedCourses =
    courses?.filter(({ studentIds }) => studentIds?.includes(student.id)) ?? [];
  const visibleCourses = assignedCourses.length
    ? assignedCourses
    : [{ id: student.id, title: `${student.course} · ${student.subject}` }];
  const late = initial.filter(
    ({ submittedAt, dueAt }) =>
      submittedAt && dueAt && Date.parse(submittedAt) > Date.parse(dueAt),
  ).length;
  const results = bestReviewedAttempts(works ?? []).sort(
    (a, b) => Date.parse(b.reviewedAt ?? "") - Date.parse(a.reviewedAt ?? ""),
  );
  const trialResults = results.filter(
    ({ durationMinutes }) => durationMinutes !== null,
  );
  const day = 86_400_000;
  const today = new Date(dateInMoscow() + "T00:00:00+03:00").getTime();
  const monday =
    today - ((new Date(today + 3 * 3_600_000).getUTCDay() + 6) % 7) * day;
  const weekly = Array.from({ length: 4 }, (_, index) => {
    const start = monday - (3 - index) * 7 * day;
    const recorded = results.filter(({ reviewedAt }) => {
      const date = Date.parse(reviewedAt ?? "");
      return date >= start && date < start + 7 * day;
    });
    const max = recorded.reduce((sum, row) => sum + row.maximum, 0);
    return {
      start,
      score: max
        ? Math.round(
            (recorded.reduce((sum, row) => sum + (row.score ?? 0), 0) * 100) /
              max,
          )
        : null,
    };
  });
  const unpaid = payments?.reduce(
    (total, row) => total + Math.max(remainingAmount(row), 0),
    0,
  );
  const paymentsPanel = (
    <Paper className={styles.profileCard}>
      <Stack gap={12}>
        <Title order={2}>Оплаты</Title>
        <Group justify="space-between">
          <Text fw={500} size="sm">
            Задолженность за месяц
          </Text>
          <Badge variant="light" color={unpaid ? "red" : "gray"}>
            {unpaid === undefined
              ? "—"
              : unpaid
                ? formatMoney(unpaid)
                : "Нет долга"}
          </Badge>
        </Group>
        {payments
          ?.slice()
          .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
          .slice(0, 2)
          .map((row) => (
            <Stack key={row.id} gap={8}>
              <Divider />
              <Group justify="space-between">
                <Stack gap={2}>
                  <Text size="sm" fw={500}>
                    {lessonKindLabel(row.kind)}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {formatWorkDate(row.date)} ·{" "}
                    {remainingAmount(row) > 0
                      ? "Остаток " + formatMoney(remainingAmount(row))
                      : "Оплачено"}
                  </Text>
                </Stack>
                <Text size="sm">{formatMoney(row.paidKopecks ?? 0)}</Text>
              </Group>
            </Stack>
          ))}
        {payments?.length === 0 && (
          <Text size="sm" c="dimmed">
            За этот месяц начислений пока нет.
          </Text>
        )}
      </Stack>
    </Paper>
  );

  return (
    <Stack gap={14}>
      <Paper className={styles.profileCard}>
        <Group justify="space-between">
          <Group gap={12} wrap="nowrap">
            <Button
              component={Link}
              variant="light"
              px={12}
              to={student.archived ? "/students?tab=archive" : "/students"}
              aria-label="К списку учеников"
            >
              <AssetIcon name="chevron-left" />
            </Button>
            <Avatar
              color="ink.9"
              variant="filled"
              radius="50%"
              size={54}
              style={{ flexShrink: 0 }}
            >
              {student.name
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")}
            </Avatar>
            <Stack gap={4}>
              <Title order={1} size="h2">
                {student.name}
              </Title>
              <Group gap={8}>
                <Text size="sm" c="dimmed">
                  {student.grade} класс · {student.login}
                </Text>
                <Badge className={styles.tag}>{format}</Badge>
                {student.price && (
                  <Badge className={styles.tag}>
                    {Number(student.price).toLocaleString("ru-RU")} ₽ /{" "}
                    {student.duration} мин
                  </Badge>
                )}
                {student.archived && <Badge color="gray">В архиве</Badge>}
              </Group>
            </Stack>
          </Group>
          <Group gap={10}>
            {actions}
            {!student.archived && (
              <Button
                component={Link}
                to={
                  "/assignments?" + new URLSearchParams({ student: student.id })
                }
              >
                Выдать задание
              </Button>
            )}
          </Group>
        </Group>
      </Paper>
      {feedback}
      <SegmentedControl
        mx="auto"
        size="md"
        value={tab}
        onChange={setTab}
        aria-label="Раздел профиля"
        classNames={{ root: styles.profileTabs, indicator: styles.selected }}
        data={[
          { value: "overview", label: "Общее" },
          { value: "progress", label: "Успеваемость" },
          { value: "payment", label: "Оплата" },
        ]}
      />
      {tab === "payment" ? (
        <StudentPayments student={student} />
      ) : (
        <Box className={styles.profileGrid}>
          <Stack gap={14}>
            {tab === "overview" && (
              <Paper className={styles.profileCourse}>
                <Stack gap={6}>
                  <Title order={2}>
                    {visibleCourses.length === 1
                      ? "Назначенный курс"
                      : "Назначенные курсы"}
                  </Title>
                  {visibleCourses.map(({ id, title }) => {
                    const assigned = assignedCourses.length
                      ? initial.filter(
                          ({ courseTitle }) => courseTitle === title,
                        )
                      : initial;
                    const submitted = assigned.filter(
                      ({ submittedAt }) => submittedAt,
                    ).length;
                    const progress = assigned.length
                      ? Math.round((submitted * 100) / assigned.length)
                      : null;
                    return (
                      <Stack key={id} gap={6}>
                        <Group
                          justify="space-between"
                          align="end"
                          wrap="nowrap"
                        >
                          <Stack gap={2}>
                            <Text fw={500} size="sm">
                              {title}
                            </Text>
                            <Text size="xs">
                              {assigned.length
                                ? `Сдано работ: ${submitted} из ${assigned.length}`
                                : "По курсу пока нет выданных работ"}
                            </Text>
                          </Stack>
                          <Text fw={500} size="sm">
                            {progress === null ? "—" : progress + "%"}
                          </Text>
                        </Group>
                        <Progress
                          value={progress ?? 0}
                          size={6}
                          color="ink.9"
                          bg="rgba(21, 24, 19, .14)"
                          aria-label={title + " · Сданные работы"}
                        />
                      </Stack>
                    );
                  })}
                </Stack>
              </Paper>
            )}
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={14}>
              <Metric
                title="Домашние задания"
                value={onTime}
                segments={[
                  { name: "В срок", value: inTime, color: "lime.4" },
                  { name: "Просрочено", value: late, color: "red.4" },
                  {
                    name: "Не выполнено",
                    value: initial.length - inTime - late,
                    color: "yellow.4",
                  },
                ]}
              />
              <Metric
                title="Ответы в тестах"
                value={student.correctness}
                segments={[
                  {
                    name: "Верно",
                    value: student.correctness ?? 0,
                    color: "lime.4",
                  },
                  {
                    name: "Ошибки",
                    value:
                      student.correctness === null
                        ? 0
                        : 100 - student.correctness,
                    color: "red.4",
                  },
                ]}
              />
            </SimpleGrid>
            <Paper className={styles.profileCard}>
              <Stack gap={10}>
                <Title order={2}>Успеваемость по неделям</Title>
                <Text size="xs" c="dimmed">
                  Доля набранных баллов по лучшим проверенным попыткам
                </Text>
                <LineChart
                  h={190}
                  data={weekly.map(({ start, score }) => ({
                    week: dateInMoscow(new Date(start))
                      .slice(5)
                      .split("-")
                      .reverse()
                      .join("."),
                    score,
                  }))}
                  dataKey="week"
                  series={[
                    { name: "score", label: "Набранные баллы", color: "ink.9" },
                  ]}
                  yAxisProps={{ domain: [0, 100], ticks: [0, 25, 50, 75, 100] }}
                  unit="%"
                  connectNulls={false}
                  withDots
                />
                {weekly.every(({ score }) => score === null) && (
                  <Text size="xs" c="dimmed">
                    За этот период пока нет проверенных работ.
                  </Text>
                )}
              </Stack>
            </Paper>
            <Paper className={styles.profileCard}>
              <Stack gap={12}>
                <Title order={2}>
                  {tab === "progress" ? "История работ" : "Пробники"}
                </Title>
                {(tab === "progress"
                  ? (works ?? [])
                  : trialResults.slice(0, 4)
                ).map((row) => (
                  <Group key={row.id} justify="space-between" gap={8}>
                    <Text size="sm">{row.title}</Text>
                    <Text size="sm" fw={500}>
                      {row.score === null
                        ? workStatus(row)
                        : `${row.score} / ${row.maximum}`}
                    </Text>
                  </Group>
                ))}
                {(tab === "progress"
                  ? !works?.length
                  : !trialResults.length) && (
                  <Text size="sm" c="dimmed">
                    Результатов пока нет.
                  </Text>
                )}
              </Stack>
            </Paper>
          </Stack>
          <Stack gap={14}>
            <Paper className={styles.profileCard}>
              <Stack gap={12}>
                <Title order={2}>Ближайшее занятие</Title>
                {nextLesson}
              </Stack>
            </Paper>
            {paymentsPanel}
            <Paper className={styles.profileCard}>
              <StudentContacts student={student} />
            </Paper>
          </Stack>
        </Box>
      )}
    </Stack>
  );
}

function Metric({
  title,
  value,
  segments,
}: {
  title: string;
  value: number | null;
  segments: { name: string; value: number; color: string }[];
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <Paper className={styles.profileMetric}>
      <Stack gap={8}>
        <Title order={2}>{title}</Title>
        <Group gap={12}>
          <DonutChart
            size={112}
            thickness={15}
            strokeWidth={0}
            withTooltip={false}
            chartLabel={value === null ? "—" : value + "%"}
            styles={{
              label: {
                fill: "var(--element-surface)",
                fontSize: 29,
                fontWeight: 500,
              },
            }}
            data={
              total
                ? segments.filter((segment) => segment.value > 0)
                : [{ name: "Нет данных", value: 1, color: "ink.7" }]
            }
          />
          <Stack gap={8}>
            {segments.map(({ name, color, value }) => (
              <Group key={name} gap={7} wrap="nowrap">
                <Box w={8} h={8} bg={color} style={{ borderRadius: "50%" }} />
                <Text size="xs">
                  {name} ·{" "}
                  {total ? Math.round((value * 100) / total) + "%" : "—"}
                </Text>
              </Group>
            ))}
          </Stack>
        </Group>
      </Stack>
    </Paper>
  );
}
