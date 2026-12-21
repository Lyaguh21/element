import {
  Badge,
  Divider,
  Group,
  Paper,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { Sparkline } from "@mantine/charts";
import { formatWorkDate, type TeacherWork } from "@/entities/work";
import { remainingAmount, type LedgerRow } from "@/entities/finance";
import { lessonKindLabel } from "@/entities/calendar";
import styles from "./students.module.css";

export function GroupLessons({
  ledger,
  offset,
}: {
  ledger: LedgerRow[];
  offset?: number;
}) {
  const lessons = new Map<string, LedgerRow[]>();
  for (const row of [...ledger].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = row.lessonId + row.originalAt;
    const entries = lessons.get(key) ?? [];
    entries.push(row);
    lessons.set(key, entries);
  }
  return (
    <Paper className={styles.profileCard}>
      <Stack gap={18}>
        <Group justify="space-between">
          <Title order={2}>Последние занятия</Title>
          <Text size="xs" c="dimmed">
            Оплатили
          </Text>
        </Group>
        {Array.from(lessons.values())
          .slice(0, 4)
          .map(([first, ...others], index) => {
            const billable = [first, ...others].filter(
              (row) => row.chargeKopecks > 0,
            );
            const paid = billable.filter(
              (row) => remainingAmount(row) <= 0,
            ).length;
            return (
              <Stack key={first.lessonId + first.originalAt} gap={18}>
                {index > 0 && <Divider />}
                <Group justify="space-between">
                  <Stack gap={2}>
                    <Text size="sm" fw={600}>
                      {first.title || lessonKindLabel(first.kind)}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {formatWorkDate(first.date, offset)}
                    </Text>
                  </Stack>
                  <Badge
                    tt="none"
                    className={
                      paid === billable.length && paid > 0
                        ? styles.groupAccent
                        : styles.groupBadge
                    }
                  >
                    {billable.length ? paid + " из " + billable.length : "—"}
                  </Badge>
                </Group>
              </Stack>
            );
          })}
        {!lessons.size && (
          <Text size="sm" c="dimmed">
            За выбранный месяц занятий пока нет
          </Text>
        )}
      </Stack>
    </Paper>
  );
}

export function GroupMockAnalytics({ works }: { works: TeacherWork[] }) {
  const reviewed = works.filter(
    (work) =>
      work.purpose === "INITIAL" &&
      !work.homeworkId &&
      work.reviewedAt &&
      work.score !== null,
  );
  const max = reviewed.reduce((total, row) => total + row.maximum, 0);
  const score = max
    ? Math.round(
        (reviewed.reduce((total, row) => total + (row.score ?? 0), 0) * 100) /
          max,
      )
    : null;
  const sessions = new Map<string, TeacherWork[]>();
  for (const work of [...reviewed].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  )) {
    const rows = sessions.get(work.assignmentId) ?? [];
    rows.push(work);
    sessions.set(work.assignmentId, rows);
  }
  const groups = Array.from(sessions.values());
  const latest = groups.at(-1);
  const questions = Array.from(
    { length: latest?.[0]?.questionResults?.length ?? 0 },
    (_, index) => {
      const summarize = (rows: TeacherWork[]) => {
        const graded = rows
          .map((row) => row.questionResults?.[index])
          .filter((value) => value === true || value === false);
        return { count: graded.length, correct: graded.filter(Boolean).length };
      };
      const all = summarize(reviewed);
      const last = summarize(latest ?? []);
      const history = groups.flatMap((rows) => {
        const item = summarize(rows);
        return item.count
          ? [Math.round((item.correct * 100) / item.count)]
          : [];
      });
      return { index, ...all, last, history };
    },
  ).filter((row) => row.count > 0);
  return (
    <Paper className={styles.profileCard}>
      <Stack gap={16}>
        <Group justify="space-between">
          <Title order={2}>Аналитика пробников</Title>
          {score !== null && (
            <Badge tt="none" className={styles.groupAccent}>
              Средний результат {score}%
            </Badge>
          )}
        </Group>
        {questions.length ? (
          <Table.ScrollContainer minWidth={560}>
            <Table verticalSpacing="md" className={styles.mockTable}>
              <Table.Thead>
                <Table.Tr>
                  {[
                    "Задание",
                    "Дано",
                    "Верно",
                    "В последнем пробнике",
                    "Динамика",
                    "Правильность",
                  ].map((label) => (
                    <Table.Th key={label}>{label}</Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {questions.map(({ index, count, correct, last, history }) => (
                  <Table.Tr key={index}>
                    <Table.Td fw={600}>Задание {index + 1}</Table.Td>
                    <Table.Td>{count}</Table.Td>
                    <Table.Td>
                      {correct}/{count}
                    </Table.Td>
                    <Table.Td>
                      <Badge className={styles.groupBadge}>
                        {last.count ? last.correct + "/" + last.count : "—"}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {history.length > 1 ? (
                        <Sparkline
                          w={60}
                          h={22}
                          data={history}
                          color="ink.9"
                          fillOpacity={0}
                        />
                      ) : (
                        "—"
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Badge className={styles.groupAccent}>
                        {Math.round((correct * 100) / count)}%
                      </Badge>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        ) : (
          <Text size="sm" c="dimmed">
            {reviewed.length
              ? "Нет результатов заданий с автоматической проверкой"
              : "Проверенных пробников пока нет"}
          </Text>
        )}
      </Stack>
    </Paper>
  );
}
