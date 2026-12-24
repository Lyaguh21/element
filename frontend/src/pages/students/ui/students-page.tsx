import { PageBreadcrumbs } from "@/shared/ui/page-breadcrumbs";
import {
  IconEdit,
  IconEye,
  IconRosetteNumber1,
  IconRosetteNumber2,
  IconRosetteNumber3,
  IconUsers,
} from "@tabler/icons-react";
import { GroupLessons, GroupMockAnalytics } from "./group-insights";
import { LineChart } from "@mantine/charts";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Anchor,
  Alert,
  Badge,
  Button,
  Group,
  Image,
  Modal,
  Paper,
  Progress,
  ScrollArea,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  ThemeIcon,
  Divider,
  SimpleGrid,
  CloseButton,
  VisuallyHidden,
} from "@mantine/core";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { calendarQuery, occurrenceLink } from "@/entities/calendar";
import { financeQuery, remainingAmount } from "@/entities/finance";
import { sessionQuery } from "@/entities/session";
import { useStudentDirectory } from "@/entities/student-directory";
import type {
  Student,
  StudyGroup,
  TemporaryAccess,
} from "@/entities/student-directory";
import { bestReviewedAttempts, teacherWorks } from "@/entities/work";
import { moscowOffset, wallTime } from "@/shared/config/time-zone";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { filterStudents } from "../model/filters";
import { DirectoryForm } from "./directory-forms";
import { AccessDialog } from "./access-dialog";
import { StudentContacts, StudentProfile } from "./student-profile";
import styles from "./students.module.css";

const tabs = [
  { label: "Ученики", value: "students" },
  { label: "Группы", value: "groups" },
  { label: "Архив", value: "archive" },
];
const studentHeaders = [
  "Ученик",
  "Курс / формат",
  "Правильность",
  "Долг по оплате",
  "Долг по ДЗ",
  "",
];
const groupHeaders = [
  "Группа",
  "Курс",
  "Участники",
  "Состав",
  "Ср. успеваемость",
  "",
];

function RowActions({ name, onView }: { name: string; onView: () => void }) {
  return (
    <Group justify="flex-end">
      <ActionIcon
        size={34}
        radius={10}
        aria-label={`Открыть карточку: ${name}`}
        onClick={onView}
      >
        <AssetIcon name="student-preview" />
      </ActionIcon>
    </Group>
  );
}
function DebtBadge({
  debt,
  kind,
}: {
  debt: number;
  kind: "payment" | "homework";
}) {
  const label =
    kind === "homework"
      ? `${debt} ДЗ`
      : debt === 1
        ? "Не оплачено"
        : `${debt} занятия`;
  return (
    <Badge
      className={styles.tag}
      data-debt={debt > 0 || undefined}
      leftSection={
        kind === "payment" && debt === 1 && <AssetIcon name="student-unpaid" />
      }
    >
      {debt ? label : "Нет долга"}
    </Badge>
  );
}

export function StudentsPage() {
  const { studentId, groupId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const state = useStudentDirectory();
  const work = useQuery(teacherWorks);
  const finance = useQuery(financeQuery());
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState<string | null>(null);
  const [debt, setDebt] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [form, setForm] = useState<"student" | "group" | null>(null);
  const [editingGroup, setEditingGroup] = useState<StudyGroup>();
  const [editGroupPage, setEditGroupPage] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    id: string;
    action: "archive" | "restore" | "delete";
  }>();
  const [editingStudent, setEditingStudent] = useState<Student>();
  const [credentials, setCredentials] = useState<TemporaryAccess[]>([]);
  const notify = useActionNotification();
  const tab = tabs.find(({ value }) => value === params.get("tab")) ?? tabs[0];
  const groupsView = !studentId && tab.value === "groups";
  const figures = new Map<
    string,
    { points: number; maximum: number; homework: number; payments: number }
  >();
  for (const { id } of state.students)
    figures.set(id, { points: 0, maximum: 0, homework: 0, payments: 0 });
  for (const row of bestReviewedAttempts(work.data ?? [])) {
    const stats = figures.get(row.studentId);
    if (stats) {
      stats.points += row.score ?? 0;
      stats.maximum += row.maximum;
    }
  }
  for (const row of work.data ?? []) {
    const stats = figures.get(row.studentId);
    if (stats && row.purpose === "INITIAL" && !row.submittedAt && row.expired)
      stats.homework++;
  }
  for (const row of finance.data?.rows ?? []) {
    const stats = figures.get(row.studentId);
    if (stats && remainingAmount(row) > 0) stats.payments++;
  }
  const directory = state.students.map((student) => {
    const stats = figures.get(student.id)!;
    return {
      ...student,
      correctness: stats.maximum
        ? Math.round((stats.points * 100) / stats.maximum)
        : null,
      homeworkDebt: stats.homework,
      paymentDebt: stats.payments,
    };
  });
  const groupMembers = (group: StudyGroup) =>
    directory.filter(
      (student) => group.memberIds.includes(student.id) && !student.archived,
    );
  const formatFor = (student: Student) => {
    const groups = state.groups.filter(({ memberIds }) =>
      memberIds.includes(student.id),
    );
    if (!groups.length || student.archived) return student.format;
    return student.format === "Индивидуально" ? "Совмещённое" : "Групповое";
  };
  const students = filterStudents(
    directory.map((student) => ({ ...student, format: formatFor(student) })),
    {
      archived: tab.value === "archive",
      search,
      format: format ?? undefined,
      debt: debt ?? undefined,
    },
  );
  const groups = state.groups.filter(
    (group) =>
      group.name
        .toLocaleLowerCase("ru")
        .includes(search.trim().toLocaleLowerCase("ru")) &&
      (!size ||
        (size === "small"
          ? groupMembers(group).length <= 3
          : groupMembers(group).length > 3)),
  );
  const student = groupsView
    ? undefined
    : directory.find(({ id }) => id === (studentId ?? params.get("item")));
  const profile = !!studentId;
  const group = groupsView
    ? state.groups.find(({ id }) => id === params.get("item"))
    : undefined;
  const { data: account } = useQuery(sessionQuery);
  const now = Date.now();
  const day = 86_400_000;
  const from = Math.floor(now / day) * day;
  const calendar = useQuery({
    ...calendarQuery(new Date(from), new Date(from + 31 * day)),
    enabled: !!group || !!groupId || (!!student && !student.archived),
  });
  const groupNext = calendar.data?.find(
    ({ date, lesson }) =>
      Date.parse(date) > now &&
      lesson.kind === "group" &&
      lesson.recipient === (groupId ?? group?.id),
  );
  const groupIds = state.groups
    .filter(({ memberIds }) => student && memberIds.includes(student.id))
    .map(({ id }) => id);
  const nextLesson =
    student && !student.archived
      ? calendar.data
          ?.filter(
            ({ date, lesson }) =>
              Date.parse(date) > now &&
              (lesson.kind === "group"
                ? groupIds.includes(lesson.recipient)
                : lesson.recipient === student.id),
          )
          .sort(
            (first, second) => Date.parse(first.date) - Date.parse(second.date),
          )[0]
      : undefined;
  const show = (id?: string) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (id) next.set("item", id);
      else next.delete("item");
      return next;
    });
  };
  const lessonDetails = nextLesson ? (
    <>
      <Text size="sm" fw={500}>
        {nextLesson.lesson.kind === "group"
          ? (state.groups.find(({ id }) => id === nextLesson.lesson.recipient)
              ?.name ?? "Групповое занятие")
          : "Индивидуальное занятие"}{" "}
        · {nextLesson.lesson.duration} мин
      </Text>
      <Text size="sm">
        {wallTime(
          new Date(nextLesson.date),
          account?.utcOffsetMinutes ?? moscowOffset,
        ).toLocaleString("ru-RU", {
          timeZone: "UTC",
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </Text>
      <Button
        component={Link}
        to={occurrenceLink(nextLesson)}
        variant="light"
        size="compact-sm"
        w="fit-content"
      >
        Перейти
      </Button>
    </>
  ) : (
    <Text size="sm" c="dimmed">
      {!student?.archived && calendar.isPending
        ? "Загружаем расписание…"
        : calendar.isError
          ? "Не удалось загрузить расписание"
          : student?.archived
            ? "Ученик в архиве"
            : "В ближайшие 30 дней занятий нет"}
    </Text>
  );
  if (groupId) {
    const current = state.groups.find(({ id }) => id === groupId);
    if (!current)
      return (
        <Stack gap={16}>
          <PageBreadcrumbs
            parents={[
              { label: "Ученики", to: "/students" },
              { label: "Группы", to: "/students?tab=groups" },
            ]}
            current="Группа"
          />
          <Alert role="status">
            {state.query.isPending
              ? "Загружаем группу…"
              : (state.query.error?.message ?? "Группа не найдена")}
          </Alert>
        </Stack>
      );
    const members = groupMembers(current);
    const scores = members.flatMap(({ correctness }) =>
      correctness === null ? [] : [correctness],
    );
    const average = scores.length
      ? Math.round(
          scores.reduce((sum, score) => sum + score, 0) / scores.length,
        )
      : null;
    const best = [...members].sort(
      (a, b) => (b.correctness ?? -1) - (a.correctness ?? -1),
    )[0];
    const ledger =
      finance.data?.rows.filter(
        (row) => row.kind === "group" && row.recipientId === current.id,
      ) ?? [];
    const billable = ledger.filter((row) => row.chargeKopecks > 0);
    const paid = billable.filter((row) => remainingAmount(row) <= 0).length;
    const groupWorks = (work.data ?? []).filter((row) =>
      row.sourceGroupIds.includes(current.id),
    );
    const attempts = bestReviewedAttempts(groupWorks);
    const ranked = [...members].sort(
      (a, b) => (b.correctness ?? -1) - (a.correctness ?? -1),
    );
    const rankIcons = [
      IconRosetteNumber1,
      IconRosetteNumber2,
      IconRosetteNumber3,
    ];
    const trend = Array.from({ length: 4 }, (_, index) => {
      const start = from - (3 - index) * 7 * day;
      const reviewed = attempts.filter(
        (row) =>
          row.reviewedAt &&
          Date.parse(row.reviewedAt) >= start &&
          Date.parse(row.reviewedAt) < start + 7 * day,
      );
      const maximum = reviewed.reduce((total, row) => total + row.maximum, 0);
      return {
        week: new Date(start).toLocaleDateString("ru-RU", {
          day: "numeric",
          month: "numeric",
          timeZone: "UTC",
        }),
        score: maximum
          ? Math.round(
              (100 *
                reviewed.reduce((total, row) => total + (row.score ?? 0), 0)) /
                maximum,
            )
          : null,
      };
    });
    return (
      <Stack gap={16} className={styles.page}>
        <PageBreadcrumbs
          parents={[
            { label: "Ученики", to: "/students" },
            { label: "Группы", to: "/students?tab=groups" },
          ]}
          current={current.name}
        />
        <Paper className={styles.profileCard}>
          <Stack gap={12}>
            <Group justify="space-between">
              <Group gap={10} wrap="nowrap">
                <IconUsers size={22} aria-hidden />
                <Stack gap={2}>
                  <Title order={1} fz={24}>
                    {current.name}
                  </Title>
                  <Text size="sm" fw={600} c="dimmed">
                    {current.course} · {current.subject}
                  </Text>
                </Stack>
              </Group>
              {!editGroupPage && (
                <Group gap={8}>
                  <Button
                    component={Link}
                    to={"/assignments?group=" + current.id}
                  >
                    Выдать задание
                  </Button>
                  <ActionIcon
                    size={44}
                    variant="light"
                    aria-label="Редактировать группу"
                    onClick={() => setEditGroupPage(true)}
                  >
                    <IconEdit size={18} />
                  </ActionIcon>
                </Group>
              )}
            </Group>
            <Group gap={8}>
              <Badge tt="none" className={styles.groupAccent}>
                Участников: {members.length}
              </Badge>
              <Badge tt="none" className={styles.groupBadge}>
                Групповые занятия
              </Badge>
            </Group>
          </Stack>
        </Paper>
        {editGroupPage ? (
          <Paper className={styles.profileCard}>
            <DirectoryForm
              mode="group"
              initialGroup={current}
              inline
              onClose={() => setEditGroupPage(false)}
              onSaved={(message) => {
                setEditGroupPage(false);
                notify(message);
              }}
            />
          </Paper>
        ) : (
          <Stack gap={14}>
            <Title order={2}>Статистика группы</Title>
            <SimpleGrid cols={{ base: 1, sm: 3 }}>
              <Paper className={styles.profileCourse}>
                <Text fw={500}>Средний балл по тестам</Text>
                <Title order={2} mt={8}>
                  {average === null ? "—" : average + " / 100"}
                </Title>
              </Paper>
              <Paper className={styles.profileCard}>
                <Text fw={500}>Лучший результат</Text>
                <Title order={2} mt={8}>
                  {best?.correctness == null
                    ? "—"
                    : best.correctness + " / 100"}
                </Title>
                {best?.correctness != null && (
                  <Text size="xs" c="dimmed">
                    {best.name}
                  </Text>
                )}
              </Paper>
              <Paper className={styles.profileCard}>
                <Text fw={500}>Оплаты за месяц</Text>
                <Title order={2} mt={8}>
                  {billable.length
                    ? Math.round((paid * 100) / billable.length) + "%"
                    : "—"}
                </Title>
                <Text size="xs" c="dimmed">
                  {paid} из {billable.length} оплачено
                </Text>
              </Paper>
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Paper className={styles.profileCard}>
                <Title order={2}>Успеваемость по неделям</Title>
                <LineChart
                  h={205}
                  mt={12}
                  data={trend}
                  dataKey="week"
                  series={[
                    { name: "score", label: "Набранные баллы", color: "ink.9" },
                  ]}
                  yAxisProps={{ domain: [0, 100] }}
                  unit="%"
                  connectNulls={false}
                />
              </Paper>
              <Paper className={styles.profileCard}>
                <Stack gap={12}>
                  <Title order={2}>Состав группы</Title>
                  {ranked.map((member, index) => {
                    const Rank = rankIcons[index];
                    return (
                      <Stack key={member.id} gap={16}>
                        {index > 0 && <Divider />}
                        <Group wrap="nowrap" gap={10}>
                          {Rank && member.correctness !== null && (
                            <ThemeIcon
                              variant="light"
                              color={["yellow", "blue", "orange"][index]}
                              size={36}
                            >
                              <Rank size={20} />
                            </ThemeIcon>
                          )}
                          <Stack gap={2} flex={1} miw={0}>
                            <Anchor
                              component={Link}
                              to={"/students/" + member.id}
                              size="sm"
                              fw={600}
                              c="black"
                              underline="hover"
                            >
                              {member.name}
                            </Anchor>
                            <Text size="xs" c="dimmed">
                              {member.grade} класс
                              {member.login && " · " + member.login}
                            </Text>
                          </Stack>
                          <Badge className={styles.groupBadge}>
                            {member.correctness === null
                              ? "—"
                              : member.correctness + " / 100"}
                          </Badge>
                          <ActionIcon
                            component={Link}
                            to={"/students/" + member.id}
                            size={40}
                            radius="xl"
                            aria-label={"Профиль · " + member.name}
                          >
                            <IconEye size={18} />
                          </ActionIcon>
                        </Group>
                      </Stack>
                    );
                  })}
                  <Button ml="auto" onClick={() => setEditGroupPage(true)}>
                    Редактировать
                  </Button>
                  {!members.length && (
                    <Text size="sm" c="dimmed">
                      В группе пока нет учеников.
                    </Text>
                  )}
                </Stack>
              </Paper>
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, lg: 2 }}>
              <GroupMockAnalytics works={groupWorks} />
              <GroupLessons
                ledger={ledger}
                offset={account?.utcOffsetMinutes}
              />
            </SimpleGrid>
          </Stack>
        )}
      </Stack>
    );
  }
  return (
    <Stack gap={20} className={styles.page}>
      {profile ? (
        student ? (
          <StudentProfile
            key={student.id}
            student={student}
            format={formatFor(student)}
            works={work.data?.filter((row) => row.studentId === student.id)}
            payments={finance.data?.rows.filter(
              (row) => row.studentId === student.id,
            )}
            nextLesson={lessonDetails}
            actions={
              <Group gap={6}>
                {!student.archived && (
                  <>
                    <ProfileAction
                      icon="edit"
                      label="Редактировать профиль"
                      onClick={() => {
                        setEditingGroup(undefined);
                        setEditingStudent(student);
                        setForm("student");
                      }}
                    />
                    <ProfileAction
                      icon="key"
                      label="Обновить доступ"
                      onClick={() => setAccessOpen(true)}
                    />
                  </>
                )}
                <ProfileAction
                  icon={student.archived ? "restore" : "archive"}
                  label={
                    student.archived ? "Восстановить" : "Переместить в архив"
                  }
                  disabled={state.archive.isPending}
                  onClick={() =>
                    setConfirmation({
                      id: student.id,
                      action: student.archived ? "restore" : "archive",
                    })
                  }
                />
                <ProfileAction
                  icon="trash"
                  label="Удалить ученика"
                  onClick={() =>
                    setConfirmation({ id: student.id, action: "delete" })
                  }
                />
              </Group>
            }
            feedback={
              <>
                {state.archive.error && (
                  <Alert color="red" role="alert">
                    {state.archive.error.message}
                  </Alert>
                )}
              </>
            }
          />
        ) : (
          <Stack gap={14}>
            <PageBreadcrumbs
              parents={[{ label: "Ученики", to: "/students" }]}
              current="Профиль ученика"
            />
            <Alert color={state.query.isError ? "red" : "gray"}>
              {state.query.isPending
                ? "Загружаем профиль…"
                : state.query.error?.message || "Ученик не найден"}
            </Alert>
          </Stack>
        )
      ) : (
        <>
          <Group className={styles.heading} justify="space-between">
            <Title order={1}>{tab.label}</Title>
            <SegmentedControl
              size="md"
              withItemsBorders={false}
              aria-label="Раздел справочника"
              data={tabs}
              value={tab.value}
              classNames={{ root: styles.segments, indicator: styles.selected }}
              onChange={(value) => {
                setSearch("");
                setParams(value === "students" ? {} : { tab: value });
              }}
            />
            {tab.value !== "archive" ? (
              <Button
                disabled={!state.query.isSuccess}
                onClick={() => {
                  setEditingGroup(undefined);
                  setEditingStudent(undefined);
                  setForm(groupsView ? "group" : "student");
                }}
              >
                {groupsView ? "+ Создать группу" : "+ Добавить ученика"}
              </Button>
            ) : (
              <span />
            )}
          </Group>
          <Paper className={styles.surface}>
            <Stack gap={12}>
              <Group gap={8} className={styles.filters}>
                <TextInput
                  aria-label={
                    groupsView
                      ? "Поиск по названию группы"
                      : "Поиск по имени или логину"
                  }
                  placeholder={
                    groupsView
                      ? "Поиск по названию группы"
                      : "Поиск по имени или логину"
                  }
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  leftSection={<AssetIcon name="search" />}
                  w={330}
                />
                {groupsView ? (
                  <Select
                    placeholder="Размер группы"
                    aria-label="Размер группы"
                    clearable
                    data={[
                      { label: "До 3 участников", value: "small" },
                      { label: "От 4 участников", value: "large" },
                    ]}
                    value={size}
                    onChange={setSize}
                    w={162}
                  />
                ) : (
                  <>
                    <Select
                      placeholder="Формат"
                      aria-label="Формат"
                      data={["Индивидуально", "Групповое", "Совмещённое"]}
                      clearable
                      value={format}
                      onChange={setFormat}
                      w={156}
                    />
                    <Select
                      placeholder="Задолженность"
                      aria-label="Задолженность"
                      data={[
                        { value: "payment", label: "По оплате" },
                        { value: "homework", label: "По ДЗ" },
                        { value: "none", label: "Без долга" },
                      ]}
                      clearable
                      value={debt}
                      onChange={setDebt}
                      w={{ base: "100%", xs: 208 }}
                    />
                  </>
                )}
              </Group>
              <Table.ScrollContainer minWidth={760}>
                <Table
                  className={styles.table}
                  verticalSpacing={0}
                  horizontalSpacing={0}
                >
                  <Table.Thead>
                    <Table.Tr>
                      {(groupsView ? groupHeaders : studentHeaders).map(
                        (value) => (
                          <Table.Th key={value}>
                            {value || <VisuallyHidden>Действия</VisuallyHidden>}
                          </Table.Th>
                        ),
                      )}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {groupsView
                      ? groups.map((item) => {
                          const members = groupMembers(item);
                          const scores = members.flatMap(({ correctness }) =>
                            correctness === null ? [] : [correctness],
                          );
                          const average = scores.length
                            ? `${Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)}%`
                            : "—";
                          return (
                            <Table.Tr key={item.id} className={styles.groupRow}>
                              <Table.Td>
                                <Text fz={22} fw={500}>
                                  {item.name}
                                </Text>
                              </Table.Td>
                              <Table.Td>
                                {item.course} · {item.subject}
                              </Table.Td>
                              <Table.Td>
                                <Badge className={styles.tag}>
                                  {members.length}
                                </Badge>
                              </Table.Td>
                              <Table.Td>
                                <Stack gap={2}>
                                  {members.map(({ id, name }) => (
                                    <Text key={id} size="sm" fw={500}>
                                      {name}
                                    </Text>
                                  ))}
                                </Stack>
                              </Table.Td>
                              <Table.Td>{average}</Table.Td>
                              <Table.Td>
                                <RowActions
                                  name={item.name}
                                  onView={() => show(item.id)}
                                />
                              </Table.Td>
                            </Table.Tr>
                          );
                        })
                      : students.map((item) => (
                          <Table.Tr key={item.id} className={styles.studentRow}>
                            <Table.Td>
                              <Group gap={12} wrap="nowrap">
                                <Badge className={styles.initials}>
                                  {item.name
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((part) => part[0])
                                    .join("")}
                                </Badge>
                                <Stack gap={2}>
                                  <Anchor
                                    component={Link}
                                    to={"/students/" + item.id}
                                    c="black"
                                    underline="hover"
                                    size="sm"
                                    fw={500}
                                  >
                                    {item.name}
                                  </Anchor>
                                  <Text size="xs" c="dimmed">
                                    {item.grade} класс
                                    {item.login && ` · ${item.login}`}
                                  </Text>
                                </Stack>
                              </Group>
                            </Table.Td>
                            <Table.Td>
                              <Stack gap={4} align="flex-start">
                                <Text size="sm">
                                  {item.course} · {item.subject}
                                </Text>
                                <Badge className={styles.tag}>
                                  {item.format}
                                </Badge>
                              </Stack>
                            </Table.Td>
                            <Table.Td>
                              <Group gap={8} wrap="nowrap">
                                {item.correctness === null ? (
                                  "—"
                                ) : (
                                  <>
                                    <Text size="sm" fw={500}>
                                      {item.correctness}%
                                    </Text>
                                    <Progress
                                      value={item.correctness}
                                      color="ink.9"
                                      bg="var(--element-secondary)"
                                      size={4}
                                      w={76}
                                      aria-label={`Правильность: ${item.name}`}
                                    />
                                  </>
                                )}
                              </Group>
                            </Table.Td>
                            <Table.Td>
                              {finance.data ? (
                                <DebtBadge
                                  debt={item.paymentDebt}
                                  kind="payment"
                                />
                              ) : (
                                "—"
                              )}
                            </Table.Td>
                            <Table.Td>
                              {work.data ? (
                                <DebtBadge
                                  debt={item.homeworkDebt}
                                  kind="homework"
                                />
                              ) : (
                                "—"
                              )}
                            </Table.Td>
                            <Table.Td>
                              <RowActions
                                name={item.name}
                                onView={() => show(item.id)}
                              />
                            </Table.Td>
                          </Table.Tr>
                        ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
              {state.query.isPending && (
                <Text role="status" size="sm">
                  Загружаем справочник…
                </Text>
              )}
              {state.query.error && (
                <Alert color="red" role="alert">
                  {state.query.error.message}
                  <Button
                    mt={8}
                    variant="light"
                    onClick={() => {
                      void state.query.refetch();
                    }}
                  >
                    Повторить
                  </Button>
                </Alert>
              )}
              {state.query.isSuccess && (
                <Text size="xs" c="dimmed">
                  {(groupsView ? groups : students).length
                    ? `Показано: ${(groupsView ? groups : students).length}`
                    : "Записей не найдено"}
                </Text>
              )}
            </Stack>
          </Paper>
        </>
      )}
      {form && (
        <DirectoryForm
          mode={form}
          initialGroup={editingGroup}
          initialStudent={editingStudent}
          onClose={() => setForm(null)}
          onSaved={(result, access) => {
            setForm(null);
            notify(result);
            if (access) setCredentials(access);
          }}
        />
      )}
      {student &&
        confirmation?.id === student.id &&
        (() => {
          const { action } = confirmation;
          const deleting = action === "delete";
          const restoring = action === "restore";
          const mutation = deleting ? state.remove : state.archive;
          const close = () => {
            if (mutation.isPending) return;
            mutation.reset();
            setConfirmation(undefined);
          };
          const success = () => {
            setConfirmation(undefined);
            notify(
              deleting
                ? "Ученик удалён"
                : restoring
                  ? "Ученик восстановлен"
                  : "Ученик в архиве",
            );
            if (deleting) navigate("/students");
          };
          return (
            <Modal
              opened
              centered
              title={
                deleting
                  ? "Удалить ученика?"
                  : restoring
                    ? "Восстановить ученика?"
                    : "Переместить ученика в архив?"
              }
              onClose={close}
            >
              <Stack gap={12}>
                <Text size="sm">
                  {student.name}.{" "}
                  {deleting
                    ? "Профиль исчезнет из справочника. Будущие индивидуальные занятия отменятся. История работ и оплат сохранится."
                    : restoring
                      ? "Профиль вернётся в список активных учеников."
                      : "Профиль переместится в архив. Будущие индивидуальные занятия отменятся. Профиль можно восстановить."}
                </Text>
                {mutation.error && (
                  <Alert color="red" role="alert">
                    {mutation.error.message}
                  </Alert>
                )}
                <Group justify="flex-end">
                  <Button
                    variant="light"
                    disabled={mutation.isPending}
                    onClick={close}
                  >
                    Отмена
                  </Button>
                  <Button
                    color={deleting ? "red" : undefined}
                    loading={mutation.isPending}
                    onClick={() => {
                      if (deleting)
                        state.remove.mutate(student.id, { onSuccess: success });
                      else
                        state.archive.mutate(
                          { id: student.id, archived: !restoring },
                          { onSuccess: success },
                        );
                    }}
                  >
                    {deleting
                      ? "Удалить"
                      : restoring
                        ? "Восстановить"
                        : "В архив"}
                  </Button>
                </Group>
              </Stack>
            </Modal>
          );
        })()}
      {accessOpen && student && (
        <Modal
          opened
          centered
          title="Доступ к кабинету"
          onClose={() => {
            if (!state.resetAccess.isPending && !state.viewAccess.isPending) {
              setAccessOpen(false);
              state.resetAccess.reset();
              state.viewAccess.reset();
            }
          }}
        >
          <Stack gap={12}>
            <Text size="sm" c="dimmed">
              Посмотрите данные для входа или выдайте новый временный пароль.
            </Text>
            {state.resetAccess.error && (
              <Alert color="red" role="alert">
                {state.resetAccess.error.message}
              </Alert>
            )}
            {state.viewAccess.error && (
              <Alert color="red" role="alert">{state.viewAccess.error.message}</Alert>
            )}
            <Button
              loading={state.viewAccess.isPending}
              disabled={state.resetAccess.isPending}
              onClick={() => state.viewAccess.mutate(student.id, {
                onSuccess: (access) => {
                  if (!access.length) return;
                  setAccessOpen(false);
                  setCredentials(access);
                  state.viewAccess.reset();
                },
              })}
            >
              Посмотреть данные для входа
            </Button>
            {(["STUDENT", "PARENT"] as const)
              .filter((role) => role === "STUDENT" || student.parentLogin)
              .map((role) => (
                <Button
                  key={role}
                  variant="light"
                  disabled={state.resetAccess.isPending || state.viewAccess.isPending}
                  onClick={() =>
                    state.resetAccess.mutate(
                      { id: student.id, role },
                      {
                        onSuccess: (access) => {
                          setAccessOpen(false);
                          setCredentials([access]);
                        },
                      },
                    )
                  }
                >
                  {role === "STUDENT"
                    ? "Обновить пароль ученика"
                    : "Обновить пароль родителя"}
                </Button>
              ))}
          </Stack>
        </Modal>
      )}
      {credentials.length > 0 && (
        <AccessDialog
          entries={credentials}
          onClose={() => {
            setCredentials([]);
            state.resetAccess.reset();
          }}
        />
      )}
      {student && !profile && !form && !credentials.length && (
        <Modal
          opened
          onClose={() => show()}
          withCloseButton={false}
          size={768}
          centered
          radius="xl"
          padding={0}
          scrollAreaComponent={ScrollArea.Autosize}
          aria-label="Карточка ученика"
          classNames={{ content: styles.modal }}
        >
          <Stack gap={0}>
            <Stack className={styles.previewHeader} p={24} gap={6}>
              <Group justify="space-between">
                <Text size="xs" tt="uppercase">
                  Карточка ученика
                </Text>
                <CloseButton
                  aria-label="Закрыть карточку"
                  onClick={() => show()}
                />
              </Group>
              <Title order={2}>{student.name}</Title>
              <Group justify="space-between">
                <Text size="sm">
                  {student.grade} класс · {student.course} · {student.subject}
                </Text>
                <Badge className={styles.tag}>{formatFor(student)}</Badge>
              </Group>
            </Stack>
            <Stack p={24} gap={16}>
              <Stack gap={4}>
                <Title order={3} size="h4">
                  {student.course} · {student.subject}
                </Title>
                <Text size="xs" c="dimmed">
                  Прогресс по темам пока недоступен
                </Text>
              </Stack>
              <Divider />
              <SimpleGrid
                cols={{ base: 1, sm: 2 }}
                spacing={14}
                className={styles.previewGrid}
              >
                <Stack gap={14}>
                  <Paper p={16} bg="var(--element-secondary)">
                    <Stack gap={10}>
                      <Text fw={500}>Тесты</Text>
                      <Group grow>
                        <Stack gap={2}>
                          <Title order={3}>
                            {work.data?.filter(
                              (row) =>
                                row.studentId === student.id &&
                                !row.submittedAt &&
                                row.purpose === "INITIAL",
                            ).length ?? "—"}
                          </Title>
                          <Text size="xs" c="dimmed">
                            Ещё не пройдено
                          </Text>
                        </Stack>
                        <Stack gap={2}>
                          <Title order={3}>
                            {student.correctness === null
                              ? "—"
                              : student.correctness + "%"}
                          </Title>
                          <Text size="xs" c="dimmed">
                            Средний результат
                          </Text>
                        </Stack>
                      </Group>
                    </Stack>
                  </Paper>
                  {!student.archived && (
                    <Paper p={16} bg="var(--element-secondary)">
                      <Stack gap={8}>
                        <Text fw={500}>Ближайшее занятие</Text>
                        {lessonDetails}
                      </Stack>
                    </Paper>
                  )}
                </Stack>
                <Paper p={14} bg="var(--element-secondary)">
                  <StudentContacts student={student} />
                </Paper>
              </SimpleGrid>
              <Group justify="flex-end">
                <Button component={Link} to={`/students/${student.id}`}>
                  Открыть профиль
                </Button>
                {!student.archived && (
                  <Button
                    component={Link}
                    to={
                      "/assignments?" +
                      new URLSearchParams({ student: student.id })
                    }
                    variant="light"
                  >
                    Выдать работу
                  </Button>
                )}
              </Group>
            </Stack>
          </Stack>
        </Modal>
      )}
      {group && !form && !credentials.length && (
        <Modal
          opened
          onClose={() => show()}
          withCloseButton={false}
          size={768}
          centered
          radius="xl"
          padding={0}
          scrollAreaComponent={ScrollArea.Autosize}
          aria-label="Карточка группы"
          classNames={{ content: styles.modal }}
        >
          <Stack gap={0}>
            <Stack className={styles.previewHeader} p={24} gap={6}>
              <Group justify="space-between">
                <Text size="xs" tt="uppercase">
                  Карточка группы
                </Text>
                <CloseButton
                  aria-label="Закрыть карточку"
                  onClick={() => show()}
                />
              </Group>
              <Title order={2}>{group.name}</Title>
              <Group gap={8}>
                <Badge className={styles.tag}>
                  {group.course} · {group.subject}
                </Badge>
                <Badge className={styles.tag}>
                  Участников: {groupMembers(group).length}
                </Badge>
              </Group>
            </Stack>
            <Stack p={24} gap={16}>
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={14}>
                <Paper p={16} bg="var(--element-secondary)">
                  <Stack gap={10}>
                    <Title order={3}>Состав группы</Title>
                    {groupMembers(group).map((member) => (
                      <Group key={member.id} justify="space-between">
                        <Stack gap={2}>
                          <Text size="sm" fw={500}>
                            {member.name}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {member.grade} класс · {member.login}
                          </Text>
                        </Stack>
                        <Group gap={8}>
                          <Text size="xs">
                            {member.correctness === null
                              ? "—"
                              : member.correctness + "%"}
                          </Text>
                          <ActionIcon
                            component={Link}
                            to={"/students/" + member.id}
                            aria-label={"Открыть профиль: " + member.name}
                          >
                            <AssetIcon name="student-preview" />
                          </ActionIcon>
                        </Group>
                      </Group>
                    ))}
                  </Stack>
                </Paper>
                <Stack gap={14}>
                  <Paper p={16} bg="var(--element-secondary)">
                    <Title order={3}>Средняя правильность</Title>
                    <Text size="sm" mt={6}>
                      {(() => {
                        const scores = groupMembers(group).flatMap(
                          ({ correctness }) =>
                            correctness === null ? [] : [correctness],
                        );
                        return scores.length
                          ? Math.round(
                              scores.reduce((sum, value) => sum + value, 0) /
                                scores.length,
                            ) + "%"
                          : "Пока нет результатов";
                      })()}
                    </Text>
                  </Paper>
                  <Paper p={16} bg="var(--element-secondary)">
                    <Title order={3}>Ближайшее занятие</Title>
                    <Text size="sm" mt={6}>
                      {groupNext
                        ? wallTime(
                            new Date(groupNext.date),
                            account?.utcOffsetMinutes ?? moscowOffset,
                          ).toLocaleString("ru-RU", {
                            timeZone: "UTC",
                            day: "numeric",
                            month: "long",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : calendar.isPending
                          ? "Загрузка…"
                          : "Нет запланированных занятий"}
                    </Text>
                  </Paper>
                </Stack>
              </SimpleGrid>
              <Group justify="flex-end">
                <Button component={Link} to={"/students/groups/" + group.id}>
                  Открыть профиль
                </Button>
                <Button
                  component={Link}
                  variant="light"
                  to={"/assignments?group=" + group.id}
                >
                  Выдать работу
                </Button>
              </Group>
            </Stack>
          </Stack>
        </Modal>
      )}
    </Stack>
  );
}

function ProfileAction({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <ActionIcon
      variant="light"
      size={44}
      radius="md"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Image src={`/assets/profile-${icon}.svg`} alt="" w={20} h={20} />
    </ActionIcon>
  );
}
