import { AccuracyChart } from "@/entities/work/ui/accuracy-chart";
import { WorkScore } from "@/entities/work/ui/work-score";
import { bestReviewedAttempts } from "@/entities/work";
import {
  resumeLesson,
  taskTitle,
  workTitle,
} from "@/entities/work/model/student-course";
import {
  Box,
  Alert,
  Avatar,
  Badge,
  Button,
  Divider,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  IconClock,
  IconCalendarWeek,
  IconChevronRight,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import {
  dateInMoscow,
  financeQuery,
  formatMoney,
  remainingAmount,
} from "@/entities/finance";
import { calendarQuery } from "@/entities/calendar";
import { sessionQuery } from "@/entities/session";
import {
  familyWorks,
  formatWorkDate,
  workStatus,
  type FamilySummary,
  type FamilyCourse,
  type WorkSummary,
} from "@/entities/work";
import { wallTime, moscowOffset } from "@/shared/config/time-zone";
import styles from "./family.module.css";

function pending(data: FamilySummary) {
  const available = data.courses.flatMap((c) =>
    c.lessons.flatMap((l) =>
      l.tasks
        .filter(
          (t) =>
            (!t.dueAt || Date.parse(t.dueAt) >= Date.now()) &&
            !data.works.some((w) => w.homeworkId === t.id),
        )
        .map((t) => ({
          id: t.id,
          title: taskTitle(l.title, "Домашнее задание"),
          courseTitle: c.title,
          type: "ДЗ",
          due: t.dueAt,
          url: "/student/materials/" + c.id + "?lesson=" + l.path,
          started: false,
        })),
    ),
  );
  return [
    ...available,
    ...data.works
      .filter((w) => !w.submittedAt && !w.expired)
      .map((w) => ({
        id: w.id,
        title: workTitle(w, data),
        courseTitle: w.courseTitle,
        type:
          w.purpose === "CORRECTION"
            ? "РНО"
            : w.homeworkId
              ? "ДЗ"
              : w.purpose === "INITIAL"
                ? "Пробник"
                : "Повторная работа",
        due: w.cutoff ?? w.dueAt,
        url: "/student/work/" + w.id,
        started: !!w.startedAt,
      })),
  ].sort((a, b) => (a.due ?? "z").localeCompare(b.due ?? "z"));
}
function reviewed(works: WorkSummary[]) {
  return works
    .filter((w) => w.reviewedAt && w.score !== null && w.maximum > 0)
    .sort((a, b) => b.reviewedAt!.localeCompare(a.reviewedAt!));
}
function average(works: WorkSummary[]) {
  return works.length
    ? Math.round(
        (works.reduce((n, w) => n + w.score! / w.maximum, 0) * 100) /
          works.length,
      )
    : null;
}
const pct = (n: number | null) => (n === null ? "—" : n + "%");
const context = (data: FamilySummary) =>
  [
    data.subject + " " + data.course,
    ...data.groups.map((g) => "группа «" + g + "»"),
  ].join(" · ");
export function CourseCard({
  course,
  parent,
  profile,
}: {
  course: FamilyCourse;
  parent?: boolean;
  profile?: FamilySummary;
}) {
  const user = useQuery(sessionQuery).data?.id;
  const done = course.lessons.filter((l) => l.done).length,
    total = course.lessons.length,
    next = resumeLesson(course, user);
  const percent = total ? Math.round((done * 100) / total) : 0;
  return (
    <Paper
      className={styles.panel}
      bg={parent ? "var(--element-surface)" : "var(--element-accent)"}
    >
      <Stack h="100%" justify="space-between">
        <Group justify="space-between">
          <Text fw={600}>{parent ? "Мой ребёнок" : "Прогресс по курсу"}</Text>
          <Badge variant="white" c="black" tt="none">
            {course.title}
          </Badge>
        </Group>
        <Group justify="space-between">
          {parent && (
            <Avatar name={profile?.name} size={54} radius="50%" color="ink" />
          )}
          <Stack gap={3} flex={1}>
            <Title order={2}>{parent ? profile?.name : course.title}</Title>
            {parent && profile && (
              <Text size="sm" c="dimmed">
                {context(profile)}
              </Text>
            )}
            <Text size="sm">
              Пройдено {done} из {total} уроков
            </Text>
          </Stack>
          <Text fw={600} fz={parent ? 18 : 34}>
            {pct(percent)}
          </Text>
        </Group>
        <Progress
          value={percent}
          color="ink"
          bg="var(--element-secondary)"
          size={8}
        />
        <Group justify="space-between">
          {!parent && (
            <Text fw={600} size="sm">
              {next
                ? "Следующий урок · " + next.title
                : total
                  ? "Курс пройден"
                  : "Уроков пока нет"}
            </Text>
          )}
          <Button
            component={Link}
            variant={parent ? "light" : "filled"}
            to={
              parent
                ? "/parent/progress"
                : "/student/materials/" +
                  course.id +
                  (next ? "?lesson=" + next.path : "")
            }
          >
            {parent ? "Прогресс по курсу" : next ? "Продолжить" : "Содержание"}
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}
function Stats({ data }: { data: FamilySummary }) {
  const offset = useQuery(sessionQuery).data?.utcOffsetMinutes ?? moscowOffset;
  const day = (date: Date) => wallTime(date, offset).toISOString().slice(0, 10);
  const list = pending(data),
    mean = average(reviewed(data.works));
  return (
    <Paper className={styles.panel}>
      <Stack justify="space-between" h="100%">
        <Title order={2}>Учёба в цифрах</Title>
        <SimpleGrid cols={3}>
          {[
            [data.works.filter((w) => w.submittedAt).length, "Сдано работ"],
            [
              list.filter(
                (w) => w.due && day(new Date(w.due)) === day(new Date()),
              ).length,
              "Срок сегодня",
            ],
            [list.length, "К выполнению"],
          ].map(([value, label]) => (
            <Stack key={label} gap={2}>
              <Text fz={34} fw={600}>
                {value}
              </Text>
              <Text c="dimmed" size="xs">
                {label}
              </Text>
            </Stack>
          ))}
        </SimpleGrid>
        <Divider />
        <Group justify="space-between">
          <Text size="sm">Средний балл по тестам</Text>
          <Text fw={600}>{pct(mean)}</Text>
        </Group>
        <Progress color="ink" value={mean ?? 0} />
      </Stack>
    </Paper>
  );
}

export function FamilyHome({ parent = false }: { parent?: boolean }) {
  const query = useQuery(familyWorks),
    data = query.data;
  const offset = useQuery(sessionQuery).data?.utcOffsetMinutes ?? moscowOffset;
  const [now] = useState(() => new Date());
  const calendar = useQuery(
    calendarQuery(
      new Date(now.getTime() - 86400000),
      new Date(now.getTime() + 60 * 86400000),
    ),
  );
  const next = calendar.data
    ?.filter((l) => Date.parse(l.date) + l.lesson.duration * 60000 > Date.now())
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const finance = useQuery({ ...financeQuery(), enabled: parent });
  const unpaid =
    finance.data?.rows.filter((r) => remainingAmount(r) > 0 && !r.reportedAt) ??
    [];
  const last = data && reviewed(data.works)[0],
    deadlines = data
      ? pending(data)
          .filter((w) => w.due)
          .slice(0, 3)
      : [];
  const base = parent ? "/parent" : "/student";
  const date = wallTime(now, offset).toLocaleDateString("ru-RU", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  return (
    <Stack gap={24}>
      <Stack gap={4}>
        <Title order={1}>{parent ? "Кабинет родителя" : "Моя учёба"}</Title>
        <Text c="dimmed" size="sm">
          {date[0].toUpperCase() + date.slice(1)}
        </Text>
      </Stack>
      {query.error && <Alert color="red">{query.error.message}</Alert>}
      {query.isPending && <Text>Загружаем учебные данные…</Text>}
      {data && (
        <>
          <Box className={styles.dashboard}>
            {data.courses.length ? (
              <CourseCard
                course={data.courses[0]}
                parent={parent}
                profile={data}
              />
            ) : (
              <Paper className={styles.panel}>
                <Stack>
                  <Title order={2}>
                    {parent ? "Мой ребёнок" : "Прогресс по курсу"}
                  </Title>
                  <Text fw={600}>
                    {data.name} · {data.grade} класс
                  </Text>
                  <Text>{context(data)}</Text>
                  <Text c="dimmed">Курс пока не назначен</Text>
                </Stack>
              </Paper>
            )}
            {parent ? (
              <Paper className={styles.panel} bg="var(--element-accent)">
                <Stack>
                  <Title order={2}>Оплата занятий</Title>
                  <Text fz={36} fw={600}>
                    {finance.data
                      ? formatMoney(
                          unpaid.reduce((n, r) => n + remainingAmount(r), 0),
                        )
                      : "—"}
                  </Text>
                  <Text size="sm">
                    {finance.error?.message ??
                      "К оплате за месяц · " + unpaid.length + " зан."}
                  </Text>
                  <Text size="xs">
                    Перевод по реквизитам в приложении банка.
                  </Text>
                  <Group gap={8}>
                    <Button component={Link} to="/parent/finances?details=1">
                      Реквизиты и QR
                    </Button>
                    <Button
                      component={Link}
                      variant="white"
                      to="/parent/finances#history"
                    >
                      История оплат
                    </Button>
                  </Group>
                </Stack>
              </Paper>
            ) : (
              <Stats data={data} />
            )}
            <Paper className={styles.panel}>
              <Stack h="100%" justify="space-between">
                <Group justify="space-between">
                  <Title order={2}>
                    {parent ? "Ближайшее" : "Следующее"} занятие
                  </Title>
                  <IconCalendarWeek size={20} />
                </Group>
                {next ? (
                  <Stack gap={6}>
                    <Text fz={32} fw={600}>
                      {next.lesson.title || "Занятие"}
                    </Text>
                    <Text fw={500} size="sm">
                      {formatWorkDate(next.date, offset)}–
                      {wallTime(
                        new Date(
                          Date.parse(next.date) + next.lesson.duration * 60000,
                        ),
                        offset,
                      )
                        .toISOString()
                        .slice(11, 16)}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {context(data)}
                    </Text>
                  </Stack>
                ) : (
                  <Text c="dimmed">
                    {calendar.error?.message ??
                      (calendar.isPending
                        ? "Загружаем…"
                        : "В ближайшие 60 дней занятий нет")}
                  </Text>
                )}
                <Button
                  component={Link}
                  w="fit-content"
                  variant="light"
                  leftSection={<IconChevronRight size={16} />}
                  to={
                    base +
                    "/schedule" +
                    (next ? "?date=" + encodeURIComponent(next.date) : "")
                  }
                >
                  Открыть расписание
                </Button>
              </Stack>
            </Paper>
            <Paper className={styles.panel}>
              <Stack gap={12}>
                <Group justify="space-between">
                  <Title order={2}>
                    {parent ? "Последний результат" : "Последняя работа"}
                  </Title>
                  {last && (
                    <Badge color="green" variant="light">
                      Проверено
                    </Badge>
                  )}
                </Group>
                {last ? (
                  <>
                    <Text fw={600}>{workTitle(last, data)}</Text>
                    <Text size="sm" c="dimmed">
                      Проверено {formatWorkDate(last.reviewedAt!, offset)}
                    </Text>
                    <WorkScore
                      score={last.score}
                      maximum={last.maximum}
                      prominent
                    />
                    <Button
                      w="fit-content"
                      component={Link}
                      to={
                        parent ? "/parent/progress" : "/student/work/" + last.id
                      }
                      variant="light"
                    >
                      {parent ? "Подробнее" : "Посмотреть"}
                    </Button>
                  </>
                ) : (
                  <Text c="dimmed">Проверенных работ пока нет</Text>
                )}
              </Stack>
            </Paper>
          </Box>
          <Paper className={styles.panel}>
            <Stack>
              <Title order={2}>Ближайшие дедлайны</Title>
              {!deadlines.length && (
                <Text c="dimmed">Ближайших сроков сдачи нет</Text>
              )}
              {deadlines.map((w) => (
                <Group key={w.id} wrap="nowrap" className={styles.row}>
                  <ThemeIcon variant="light" color="ink" size={40}>
                    <IconClock size={20} />
                  </ThemeIcon>
                  <Stack gap={2} flex={1}>
                    {parent ? (
                      <Text fw={600}>{w.title}</Text>
                    ) : (
                      <Text component={Link} to={w.url} fw={600}>
                        {w.title}
                      </Text>
                    )}
                    <Text size="xs" c="dimmed">
                      {w.courseTitle}
                    </Text>
                  </Stack>
                  <Badge
                    tt="none"
                    color={
                      Date.parse(w.due!) < Date.now() + 86400000
                        ? "red"
                        : "gray"
                    }
                    variant="light"
                  >
                    {formatWorkDate(w.due!, offset)}
                  </Badge>
                </Group>
              ))}
            </Stack>
          </Paper>
        </>
      )}
    </Stack>
  );
}

function Results({ data, parent }: { data: FamilySummary; parent: boolean }) {
  const offset = useQuery(sessionQuery).data?.utcOffsetMinutes;
  const rows = data.works.filter((w) => w.submittedAt || w.expired);
  return (
    <Paper className={styles.panel}>
      <Stack>
        <Title order={2}>Сданные работы</Title>
        {!rows.length ? (
          <Text c="dimmed">Результатов пока нет</Text>
        ) : (
          <Table.ScrollContainer minWidth={530}>
            <Table verticalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Работа</Table.Th>
                  <Table.Th>Статус</Table.Th>
                  <Table.Th>Баллы</Table.Th>
                  {!parent && <Table.Th />}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((w) => (
                  <Table.Tr key={w.id}>
                    <Table.Td>
                      <Text fw={600}>{workTitle(w, data)}</Text>
                      <Text c="dimmed" size="xs">
                        {w.courseTitle}
                        {w.submittedAt &&
                          " · " + formatWorkDate(w.submittedAt, offset)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={w.reviewedAt ? "green" : "orange"}
                        tt="none"
                      >
                        {workStatus(w)}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <WorkScore
                        score={w.reviewedAt ? w.score : null}
                        maximum={w.maximum}
                      />
                    </Table.Td>
                    {!parent && (
                      <Table.Td ta="right">
                        <Button
                          component={Link}
                          to={"/student/work/" + w.id}
                          variant="light"
                        >
                          Результат
                        </Button>
                      </Table.Td>
                    )}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}
      </Stack>
    </Paper>
  );
}
export function FamilyWorks() {
  const { data, error } = useQuery(familyWorks);
  const offset = useQuery(sessionQuery).data?.utcOffsetMinutes;
  if (!data) return <Text>{error?.message ?? "Загружаем работы…"}</Text>;
  const tasks = pending(data);
  return (
    <Stack gap={24}>
      <Stack gap={4}>
        <Title order={1}>Мои работы</Title>
        <Text c="dimmed">{context(data)}</Text>
      </Stack>
      <Paper className={styles.panel}>
        <Stack>
          <Title order={2}>К выполнению</Title>
          {!tasks.length ? (
            <Text c="dimmed">Новых работ нет</Text>
          ) : (
            <Table.ScrollContainer minWidth={560}>
              <Table verticalSpacing="md">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Работа</Table.Th>

                    <Table.Th>Срок сдачи</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {tasks.map((w) => (
                    <Table.Tr key={w.id}>
                      <Table.Td>
                        <Text fw={600}>{w.title}</Text>
                        <Text size="xs" c="dimmed">
                          {w.courseTitle}
                        </Text>
                      </Table.Td>

                      <Table.Td>
                        {w.due ? formatWorkDate(w.due, offset) : "Без срока"}
                      </Table.Td>
                      <Table.Td ta="right">
                        <Button
                          component={Link}
                          to={w.url}
                          variant={w.started ? "filled" : "light"}
                          miw={140}
                        >
                          {w.started ? "Продолжить" : "Перейти"}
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
      <Results data={data} parent={false} />
    </Stack>
  );
}
function ParentMonth() {
  const { data, error } = useQuery(financeQuery());
  if (!data)
    return (
      <Text c="dimmed">{error?.message ?? "Загружаем данные о занятиях…"}</Text>
    );
  const past = data.rows.filter((row) => Date.parse(row.date) <= Date.now());
  const attended = past.filter((r) => r.attendance === "PRESENT").length;
  const missed = past.filter((r) => r.attendance === "ABSENT").length;
  const excused = past.filter((r) => r.attendance === "EXCUSED").length;
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }}>
      <Paper className={styles.panel}>
        <Stack gap="xs">
          <Title order={2}>Посещаемость за месяц</Title>
          <Text>
            Посещено · {attended} · Пропущено · {missed}
          </Text>
          <Text c="dimmed" size="sm">
            По уважительной причине · {excused} · Без отметки ·{" "}
            {past.length - attended - missed - excused}
          </Text>
        </Stack>
      </Paper>
      <Paper className={styles.panel}>
        <Stack gap="xs">
          <Title order={2}>Оплата за месяц</Title>
          <Text>
            Оплачено ·{" "}
            {formatMoney(
              data.rows.reduce((sum, r) => sum + (r.paidKopecks ?? 0), 0),
            )}
          </Text>
          <Button
            component={Link}
            to="/parent/finances"
            variant="light"
            w="fit-content"
          >
            Оплата занятий
          </Button>
        </Stack>
      </Paper>
    </SimpleGrid>
  );
}
export function FamilyProgress() {
  const { data, error } = useQuery(familyWorks);
  const parent = useQuery(sessionQuery).data?.role === "PARENT";
  if (!data) return <Text>{error?.message ?? "Загружаем прогресс…"}</Text>;
  const results = bestReviewedAttempts(reviewed(data.works));
  const weekMs = 7 * 86400000;
  const end = Date.parse(dateInMoscow() + "T00:00:00+03:00") + 86400000;
  const label = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Moscow",
  });
  const trend = [4, 3, 2, 1].map((week) => {
    const start = end - week * weekMs;
    const checked = bestReviewedAttempts(
      data.works.filter((work) => {
        const date = Date.parse(work.reviewedAt ?? "");
        return date >= start && date < start + weekMs;
      }),
    );
    const total = checked.reduce((sum, work) => sum + work.maximum, 0);
    const score = total
      ? Math.round(
          (100 * checked.reduce((sum, work) => sum + (work.score ?? 0), 0)) /
            total,
        )
      : null;
    return { date: label.format(start), score };
  });
  const mocks = results.filter((w) => !w.homeworkId && w.purpose === "INITIAL");
  return (
    <Stack gap={20}>
      <Stack gap={4}>
        <Title order={1}>
          {parent ? "Прогресс ребёнка" : "Прогресс по курсу"}
        </Title>
        <Text c="dimmed">
          {data.name} · {context(data)}
        </Text>
      </Stack>
      <Stats data={data} />
      <Paper className={styles.panel}>
        <AccuracyChart data={trend} />
      </Paper>
      {parent && <ParentMonth />}
      <Paper className={styles.panel}>
        <Stack gap="xs">
          <Title order={2}>Пробники</Title>
          {mocks.length ? (
            <Group justify="space-between">
              <Text>Проверено · {mocks.length}</Text>
              <Text>Средний результат · {pct(average(mocks))}</Text>
              <Text>
                Последний · {workTitle(mocks[0], data)} · {mocks[0].score} из{" "}
                {mocks[0].maximum}
              </Text>
            </Group>
          ) : (
            <Text c="dimmed">Проверенных пробников пока нет</Text>
          )}
        </Stack>
      </Paper>
      {data.courses.map((course) => {
        const done = course.lessons.filter((l) => l.done).length,
          next = course.lessons.find((l) => !l.done);
        return (
          <Paper className={styles.panel} key={course.id}>
            <Stack>
              <Group justify="space-between">
                <Title order={2}>{course.title}</Title>
                <Text>
                  Пройдено {done} из {course.lessons.length} уроков
                </Text>
              </Group>
              <Progress
                color="ink"
                value={(100 * done) / (course.lessons.length || 1)}
              />
              {course.lessons.map((l, i) => (
                <Group
                  className={styles.row}
                  key={l.id}
                  justify="space-between"
                >
                  <Stack gap={3}>
                    <Text fw={600}>{l.title}</Text>
                    <Text c="dimmed" size="sm">
                      {l.topic} · урок {i + 1}
                    </Text>
                  </Stack>
                  <Group>
                    <Badge variant="light" color={l.done ? "green" : "gray"}>
                      {l.done
                        ? "Пройден"
                        : l === next
                          ? "Следующий урок"
                          : "Впереди"}
                    </Badge>
                    {!parent && (
                      <Button
                        variant="light"
                        component={Link}
                        to={
                          "/student/materials/" +
                          course.id +
                          "?lesson=" +
                          l.path
                        }
                      >
                        Открыть урок
                      </Button>
                    )}
                  </Group>
                </Group>
              ))}
            </Stack>
          </Paper>
        );
      })}
      {!data.courses.length && <Text c="dimmed">Нет назначенных курсов</Text>}

      <Results data={data} parent={parent} />
    </Stack>
  );
}
