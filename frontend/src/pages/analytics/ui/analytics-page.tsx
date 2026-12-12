import {
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Paper,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import {
  dateInMoscow,
  financeRangeQuery,
  formatMoney,
  remainingAmount,
} from "@/entities/finance";
import { useDirectoryQuery } from "@/entities/student-directory";
import { bestReviewedAttempts, teacherWorks } from "@/entities/work";
import type { TeacherWork } from "@/entities/work";
import { moscowOffset, wallTime } from "@/shared/config/time-zone";
import styles from "./analytics.module.css";

const dayMs = 86_400_000;
const weekMs = 7 * dayMs;
const dateLabel = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function percent(numerator: number, denominator: number) {
  return denominator ? Math.round((numerator * 100) / denominator) : null;
}

function result(rows: TeacherWork[]) {
  const checked = bestReviewedAttempts(rows);
  return percent(
    checked.reduce((sum, row) => sum + (row.score ?? 0), 0),
    checked.reduce((sum, row) => sum + row.maximum, 0),
  );
}

function byAssignment(rows: TeacherWork[]) {
  const groups = new Map<string, TeacherWork[]>();
  for (const row of rows) {
    const related = groups.get(row.assignmentId);
    if (related) related.push(row);
    else groups.set(row.assignmentId, [row]);
  }
  return [...groups.values()];
}

export function AnalyticsPage() {
  const [group, setGroup] = useState<string | null>(null);
  const [lastDay, setLastDay] = useState(dateInMoscow);
  const end = new Date(lastDay + "T00:00:00+03:00").getTime() + dayMs;
  const start = end - 4 * weekMs;
  const directory = useDirectoryQuery();
  const work = useQuery(teacherWorks);
  const finance = useQuery(financeRangeQuery(new Date(start), new Date(end)));
  const groups = (directory.data?.groups ?? []).filter(
    ({ id }) => !group || group === id,
  );
  const inRange = (value: string) =>
    Date.parse(value) >= start && Date.parse(value) < end;
  const workRows = (work.data ?? []).filter(
    ({ sourceGroupIds }) => !group || sourceGroupIds.includes(group),
  );
  const allIssued = workRows.filter(
    ({ createdAt, purpose }) => inRange(createdAt) && purpose !== "CORRECTION",
  );
  const assigned = allIssued.filter(({ purpose }) => purpose === "INITIAL");
  const reviewed = workRows.filter(
    ({ reviewedAt, purpose }) =>
      reviewedAt && inRange(reviewedAt) && purpose !== "CORRECTION",
  );
  const attention = allIssued.filter(
    ({ submittedAt, reviewedAt }) => submittedAt && !reviewedAt,
  );
  const submitted = assigned.filter(({ submittedAt }) => !!submittedAt);
  const ledger = (finance.data?.rows ?? []).filter(
    (row) => !group || (row.kind === "group" && row.recipientId === group),
  );
  const visited = ledger.filter(
    ({ attendance }) => attendance === "PRESENT",
  ).length;
  const marked = ledger.filter(({ attendance }) => attendance).length;
  const debt = ledger.reduce((sum, row) => sum + remainingAmount(row), 0);
  const payments = ledger.reduce((sum, row) => sum + (row.paidKopecks ?? 0), 0);
  const distinct = new Set([
    ...submitted.map(({ studentId }) => studentId),
    ...ledger
      .filter(({ attendance }) => attendance === "PRESENT")
      .map(({ studentId }) => studentId),
  ]).size;
  const toLabel = (value: number | null) =>
    value === null ? "—" : value + "%";
  const difficult = byAssignment(reviewed)
    .flatMap((items) => {
      const score = result(items);
      return score === null
        ? []
        : [{ id: items[0].assignmentId, title: items[0].title, score }];
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 4);
  const trend = Array.from({ length: 4 }, (_, index) => {
    const from = start + index * weekMs;
    const score = result(
      reviewed.filter(({ reviewedAt }) => {
        const reviewedDate = Date.parse(reviewedAt!);
        return reviewedDate >= from && reviewedDate < from + weekMs;
      }),
    );
    return {
      date: dateLabel.format(wallTime(new Date(from), moscowOffset)),
      score,
    };
  });

  return (
    <Stack gap={16}>
      <Stack gap={4}>
        <Title order={1}>Аналитика</Title>
        <Text size="sm" c="dimmed">
          Успеваемость, посещаемость, пробники и оплаты.
        </Text>
      </Stack>
      <Group align="end" mb={2}>
        <Select
          label="Группа"
          searchable
          clearable
          value={group}
          onChange={setGroup}
          placeholder="Все группы"
          data={(directory.data?.groups ?? []).map(({ id, name }) => ({
            value: id,
            label: name,
          }))}
        />
        <TextInput
          label="Последний день периода (МСК)"
          type="date"
          value={lastDay}
          max={dateInMoscow()}
          onChange={(event) => {
            if (event.currentTarget.value)
              setLastDay(event.currentTarget.value);
          }}
        />
        <Badge variant="light" mb={8}>
          4 недели
        </Badge>
      </Group>
      {(directory.error || work.error || finance.error) && (
        <Alert color="red" role="alert">
          Часть показателей не загрузилась.
        </Alert>
      )}
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 4 }} spacing={16}>
        {[
          {
            label: "Активные ученики",
            value: work.data && finance.data ? String(distinct) : "—",
            detail: "Посещали занятия или сдавали работы",
          },
          {
            label: "Сдача работ",
            value: toLabel(percent(submitted.length, assigned.length)),
            detail: `Сдано ${submitted.length} из ${assigned.length}`,
          },
          {
            label: "Правильность",
            value: toLabel(result(reviewed)),
            detail: "По проверенным работам",
          },
          {
            label: "Посещаемость",
            value: toLabel(percent(visited, marked)),
            detail: `Посещено ${visited} из ${marked} отмеченных занятий`,
          },
        ].map(({ label, value, detail }) => (
          <Paper key={label} p={20} className={styles.card}>
            <Text size="sm" fw={500} c="dimmed">
              {label}
            </Text>
            <Title order={2} mt={12}>
              {value}
            </Title>
            <Text c="dimmed" size="xs" mt={4}>
              {detail}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      <Box className={styles.panels}>
        <Paper p={20} className={styles.card}>
          <Stack gap={10}>
            <Title order={2}>Динамика правильности</Title>
            <Text size="sm" c="dimmed">
              Доля набранных баллов по неделям.
            </Text>
            {trend.map(({ date, score }) => (
              <Group key={date} wrap="nowrap" gap={12}>
                <Text size="xs" w={48}>
                  {date}
                </Text>
                <Progress
                  flex={1}
                  color="ink.9"
                  value={score ?? 0}
                  aria-label={date + " · " + toLabel(score)}
                />
                <Text size="xs" w={36} ta="right">
                  {toLabel(score)}
                </Text>
              </Group>
            ))}
          </Stack>
        </Paper>
        <Paper p={20} className={styles.card}>
          <Stack gap={10}>
            <Title order={2}>Сложные темы</Title>
            <Text size="sm" c="dimmed">
              Работы с самой низкой долей набранных баллов.
            </Text>
            {!difficult.length && (
              <Text size="sm" c="dimmed">
                За период нет проверенных работ.
              </Text>
            )}
            {difficult.map(({ id, title, score }) => (
              <Stack gap={4} key={id}>
                <Group justify="space-between">
                  <Text size="sm">{title}</Text>
                  <Text size="sm">{score}%</Text>
                </Group>
                <Progress
                  color={score < 70 ? "red" : "ink.9"}
                  value={score}
                  aria-label={title + " · " + score + "%"}
                />
              </Stack>
            ))}
          </Stack>
        </Paper>
        <Paper p={20} className={styles.card}>
          <Stack gap={12}>
            <Title order={2}>Пробники по группам</Title>
            <Text size="sm" c="dimmed">
              Последний назначенный пробник за период.
            </Text>
            <Table.ScrollContainer minWidth={420}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Группа</Table.Th>
                    <Table.Th>Написали</Table.Th>
                    <Table.Th>Средний балл</Table.Th>
                    <Table.Th>Динамика</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {groups.map(({ id, name }) => {
                    const tests = byAssignment(
                      [
                        ...assigned,
                        ...allIssued.filter(
                          ({ purpose }) => purpose === "RETAKE",
                        ),
                      ].filter(
                        ({ sourceGroupIds, durationMinutes }) =>
                          sourceGroupIds.includes(id) &&
                          durationMinutes !== null,
                      ),
                    );
                    const [latest, previous] = tests;
                    if (!latest)
                      return (
                        <Table.Tr key={id}>
                          <Table.Td>{name}</Table.Td>
                          <Table.Td>—</Table.Td>
                          <Table.Td>—</Table.Td>
                          <Table.Td>—</Table.Td>
                        </Table.Tr>
                      );
                    const latestResult = result(latest);
                    const previousResult = previous ? result(previous) : null;
                    const change =
                      latestResult !== null && previousResult !== null
                        ? latestResult - previousResult
                        : null;
                    return (
                      <Table.Tr key={id}>
                        <Table.Td>{name}</Table.Td>
                        <Table.Td>
                          {
                            new Set(
                              latest
                                .filter(({ submittedAt }) => submittedAt)
                                .map(({ rootId }) => rootId),
                            ).size
                          }{" "}
                          из {new Set(latest.map(({ rootId }) => rootId)).size}
                        </Table.Td>
                        <Table.Td>{toLabel(latestResult)}</Table.Td>
                        <Table.Td>
                          {change === null
                            ? "—"
                            : (change > 0 ? "+" : "") + change + " п. п."}
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {!groups.length && (
              <Text size="sm" c="dimmed">
                Пока нет учебных групп.
              </Text>
            )}
            <Button
              component={Link}
              to="/assignments"
              variant="light"
              w="fit-content"
            >
              Открыть работы
            </Button>
          </Stack>
        </Paper>
        <Paper p={20} className={styles.card}>
          <Stack gap={12}>
            <Title order={2}>Требует внимания</Title>
            <Group justify="space-between">
              <Text size="sm">Работы на проверку</Text>
              <Badge variant="light">
                {work.data ? attention.length : "—"}
              </Badge>
            </Group>
            <Group justify="space-between">
              <Text size="sm">Долг за занятия</Text>
              <Badge variant="light" color={debt ? "red" : "gray"}>
                {finance.data ? formatMoney(debt) : "—"}
              </Badge>
            </Group>
            <Group justify="space-between">
              <Text size="sm">Поступило за занятия периода</Text>
              <Text fw={500}>{finance.data ? formatMoney(payments) : "—"}</Text>
            </Group>
            <Divider />
            <Group>
              <Button component={Link} to="/assignments" variant="light">
                К работам
              </Button>
              <Button component={Link} to="/finances" variant="light">
                К финансам
              </Button>
            </Group>
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
