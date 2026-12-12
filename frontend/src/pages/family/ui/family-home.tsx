import {
  Alert,
  Badge,
  Button,
  Divider,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { financeQuery, formatMoney, remainingAmount } from "@/entities/finance";
import {
  bestReviewedAttempts,
  familyWorks,
  formatWorkDate,
  workStatus,
} from "@/entities/work";
import { sessionQuery } from "@/entities/session";
import type { WorkSummary } from "@/entities/work";
import { AssetIcon } from "@/shared/ui/asset-icon";
import styles from "./family.module.css";

function WorkList({
  title,
  rows,
  parent,
}: {
  title: string;
  rows: WorkSummary[];
  parent: boolean;
}) {
  const { data: account } = useQuery(sessionQuery);
  return (
    <Paper className={styles.panel}>
      <Stack gap={14}>
        <Title order={2}>{title}</Title>
        {!rows.length && (
          <Text size="sm" c="dimmed">
            Здесь пока нет работ.
          </Text>
        )}
        {rows.map((item, index) => (
          <Stack gap={12} key={item.id}>
            {index > 0 && <Divider />}
            <Group justify="space-between" gap={12}>
              <Group gap={12} wrap="nowrap">
                <Paper className={styles.secondary} p={10}>
                  <AssetIcon name="book" />
                </Paper>
                <Stack gap={2}>
                  <Text fw={500} size="sm">
                    {item.title}
                  </Text>
                  <Text c="dimmed" size="xs">
                    {item.courseTitle}
                  </Text>
                </Stack>
              </Group>
              <Group gap={8}>
                {item.purpose === "RETAKE" && (
                  <Badge variant="light">Повторная попытка</Badge>
                )}
                {item.score !== null && (
                  <Text fw={500} size="sm">
                    {item.score} из {item.maximum}
                  </Text>
                )}
                {item.dueAt && !item.submittedAt && (
                  <Text c="dimmed" size="xs">
                    До {formatWorkDate(item.dueAt, account?.utcOffsetMinutes)}
                  </Text>
                )}
                <Badge
                  variant="light"
                  color={item.expired && !item.submittedAt ? "red" : "ink"}
                >
                  {workStatus(item)}
                </Badge>
                {!parent && (!item.expired || item.submittedAt) && (
                  <Button
                    component={Link}
                    to={`/student/work/${item.id}`}
                    variant="light"
                    leftSection={<AssetIcon name="chevron-right" />}
                  >
                    {item.submittedAt
                      ? "Результат"
                      : item.startedAt
                        ? "Продолжить"
                        : "Решить"}
                  </Button>
                )}
              </Group>
            </Group>
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}

export function FamilyHome({ parent = false }: { parent?: boolean }) {
  const query = useQuery(familyWorks);
  const finance = useQuery({ ...financeQuery(), enabled: parent });
  const attendance = finance.data?.rows.filter(({ attendance }) => attendance);
  const works = query.data?.works ?? [];
  const main = works.filter(({ purpose }) => purpose !== "CORRECTION");
  const submitted = main.filter(({ submittedAt }) => !!submittedAt);
  const pending = main.filter(({ submittedAt }) => !submittedAt);
  const reviewed = bestReviewedAttempts(main);
  const countAssigned = new Set(main.map((item) => item.rootId)).size;
  const countSubmitted = new Set(submitted.map((item) => item.rootId)).size;
  const corrections = works.filter(({ purpose }) => purpose === "CORRECTION");
  const points = reviewed.reduce((sum, { score }) => sum + (score ?? 0), 0);
  const maximum = reviewed.reduce((sum, { maximum }) => sum + maximum, 0);
  const last = [...reviewed].sort((a, b) =>
    (b.reviewedAt ?? "").localeCompare(a.reviewedAt ?? ""),
  )[0];

  return (
    <Stack gap={24}>
      <Stack gap={4}>
        <Title order={1}>{parent ? "Кабинет родителя" : "Мои работы"}</Title>
        {query.data && (
          <Text c="dimmed" size="sm">
            {query.data.course} · {query.data.subject}
          </Text>
        )}
      </Stack>
      {query.isPending && <Text role="status">Загружаем учебные данные…</Text>}
      {query.error && (
        <Alert color="red" role="alert">
          {query.error.message}
          <Button
            mt={8}
            variant="light"
            onClick={() => {
              void query.refetch();
            }}
          >
            Повторить
          </Button>
        </Alert>
      )}
      {query.data && (
        <>
          {parent && (
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={16}>
              <Paper className={styles.panel}>
                <Stack gap={16}>
                  <Title order={2}>Мой ребёнок</Title>
                  <Text fw={500}>
                    {query.data.name} · {query.data.grade} класс
                  </Text>
                  <Text size="sm" c="dimmed">
                    Сдано {countSubmitted} из {countAssigned}
                  </Text>
                  <Progress
                    aria-label="Доля сданных работ"
                    value={
                      countAssigned ? (countSubmitted / countAssigned) * 100 : 0
                    }
                    color="ink.9"
                  />
                </Stack>
              </Paper>
              <Paper className={styles.panel}>
                <Stack gap={16}>
                  <Title order={2}>Последний результат</Title>
                  {last ? (
                    <>
                      <Text size="sm">{last.title}</Text>
                      <Title order={3}>
                        {last.score} из {last.maximum}
                      </Title>
                      <Text c="dimmed" size="xs">
                        По лучшим проверенным попыткам:{" "}
                        {Math.round((points / maximum) * 100)}%
                      </Text>
                    </>
                  ) : (
                    <Text size="sm" c="dimmed">
                      Проверенных работ пока нет.
                    </Text>
                  )}
                </Stack>
              </Paper>
              <Paper className={styles.panel}>
                <Stack gap={12}>
                  <Title order={2}>Оплата занятий</Title>
                  {finance.data && (
                    <Text>
                      К оплате за месяц ·{" "}
                      {formatMoney(
                        finance.data.rows.reduce(
                          (total, row) => total + remainingAmount(row),
                          0,
                        ),
                      )}
                    </Text>
                  )}
                  {attendance && (
                    <Text size="sm" c="dimmed">
                      Посещено{" "}
                      {
                        attendance.filter((row) => row.attendance === "PRESENT")
                          .length
                      }{" "}
                      из {attendance.length} отмеченных занятий
                    </Text>
                  )}
                  <Button
                    component={Link}
                    to="/parent/finances"
                    variant="light"
                    w="fit-content"
                  >
                    Открыть оплаты
                  </Button>
                </Stack>
              </Paper>
            </SimpleGrid>
          )}
          <WorkList
            title={parent ? "Ближайшие дедлайны" : "К выполнению"}
            rows={pending}
            parent={parent}
          />
          <WorkList title="Сданные работы" rows={submitted} parent={parent} />
          {!!corrections.length && (
            <WorkList
              title="Работа над ошибками"
              rows={corrections}
              parent={parent}
            />
          )}
        </>
      )}
    </Stack>
  );
}
