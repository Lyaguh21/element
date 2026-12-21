import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { DatePicker } from "@mantine/dates";
import "dayjs/locale/ru";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  calendarQuery,
  lessonKindLabel,
  occurrenceLink,
} from "@/entities/calendar";
import {
  dateInMoscow,
  financeQuery,
  formatMoney,
  remainingAmount,
  updateLedger,
  type LedgerRow,
} from "@/entities/finance";
import { useDirectoryQuery, type Student } from "@/entities/student-directory";
import { Link } from "react-router";
import { formatWorkDate } from "@/entities/work";
import { IconCash } from "@tabler/icons-react";
import styles from "./students.module.css";

function status(row: LedgerRow) {
  if (remainingAmount(row) <= 0)
    return {
      label: row.chargeKopecks ? "Оплачено" : "Без начисления",
      color: row.chargeKopecks ? "lime" : "gray",
    };
  return row.reportedAt
    ? { label: "На проверке", color: "orange" }
    : { label: "Не оплачено", color: "red" };
}

export function StudentPayments({ student }: { student: Student }) {
  const notify = useActionNotification();
  const [month, setMonth] = useState(() => dateInMoscow().slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const query = useQuery(financeQuery(month + "-01"));
  const [year, monthNumber] = month.split("-").map(Number);
  const schedule = useQuery(
    calendarQuery(
      new Date(Date.UTC(year, monthNumber - 1, 1, -3)),
      new Date(Date.UTC(year, monthNumber, 1, -3)),
    ),
  );
  const { data: directory } = useDirectoryQuery();
  const client = useQueryClient();
  const pay = useMutation({
    mutationFn: (row: LedgerRow) =>
      updateLedger(row, {
        action: "payment",
        value: row.chargeKopecks,
        paidAt: new Date().toISOString(),
        payer: row.payer,
      }),
    onSuccess: () => notify("Оплата отмечена"),
    onSettled: () => client.invalidateQueries({ queryKey: ["finance"] }),
  });
  const rows = (query.data?.rows ?? [])
    .filter((row) => row.studentId === student.id)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const onDay = (day: string) =>
    rows.filter((row) => dateInMoscow(new Date(row.date)) === day);
  const groups = new Set(
    directory?.groups
      .filter(({ memberIds }) => memberIds.includes(student.id))
      .map(({ id }) => id),
  );
  const now = Date.now();
  const planned = student.archived
    ? []
    : (schedule.data ?? []).filter(
        ({ lesson, date }) =>
          Date.parse(date) + lesson.duration * 60_000 > now &&
          ((lesson.kind === "student" && lesson.recipient === student.id) ||
            (lesson.kind === "group" && groups.has(lesson.recipient))),
      );
  const plannedOn = (day: string) =>
    planned.filter(({ date }) => dateInMoscow(new Date(date)) === day);
  const paid = rows.reduce((total, row) => total + (row.paidKopecks ?? 0), 0);
  const debt = rows.reduce(
    (total, row) => total + Math.max(remainingAmount(row), 0),
    0,
  );

  return (
    <Stack gap={14}>
      <SimpleGrid cols={{ base: 1, xs: 3 }} spacing={14}>
        {[
          {
            title: "Стоимость занятия",
            value: student.price
              ? formatMoney(Number(student.price) * 100)
              : "—",
            note: student.format + " · " + student.duration + " мин",
          },
          {
            title: "Заработано",
            value: query.data ? formatMoney(paid) : "—",
            note:
              "Оплачено занятий: " +
              rows.filter(
                (row) => row.chargeKopecks > 0 && remainingAmount(row) <= 0,
              ).length,
          },
          {
            title: "Долг",
            value: query.data ? formatMoney(debt) : "—",
            note:
              "Занятий с остатком: " +
              rows.filter((row) => remainingAmount(row) > 0).length,
          },
        ].map(({ title, value, note }) => (
          <Paper key={title} className={styles.profileCard}>
            <Stack gap={7}>
              <Text size="sm" fw={500} c="dimmed">
                {title}
              </Text>
              <Text
                fw={600}
                fz={30}
                c={title === "Долг" && debt ? "red.9" : undefined}
              >
                {value}
              </Text>
              <Text size="xs" c="dimmed">
                {note}
              </Text>
            </Stack>
          </Paper>
        ))}
      </SimpleGrid>
      {(query.error || pay.error) && (
        <Alert color="red" role="alert">
          {(query.error ?? pay.error)?.message}
        </Alert>
      )}
      <Paper className={styles.profileCard}>
        <Stack gap={12}>
          <Title order={2}>Последние занятия</Title>
          <Table.ScrollContainer minWidth={590}>
            <Table verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  {[
                    "Дата и время",
                    "Занятие",
                    "Стоимость",
                    "Статус оплаты",
                  ].map((title) => (
                    <Table.Th key={title}>{title}</Table.Th>
                  ))}
                  <Table.Th aria-label="Действия" />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>{formatWorkDate(row.date)}</Table.Td>
                    <Table.Td fw={500}>{lessonKindLabel(row.kind)}</Table.Td>
                    <Table.Td>{formatMoney(row.chargeKopecks)}</Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={status(row).color}>
                        {status(row).label}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      {remainingAmount(row) > 0 && (
                        <ActionIcon
                          variant="light"
                          size={36}
                          radius="md"
                          aria-label="Отметить оплату"
                          title="Отметить оплату"
                          loading={
                            pay.isPending && pay.variables?.id === row.id
                          }
                          disabled={pay.isPending}
                          onClick={() => pay.mutate(row)}
                        >
                          <IconCash size={18} />
                        </ActionIcon>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {!rows.length && (
            <Text size="sm" c="dimmed">
              {query.isPending
                ? "Загрузка…"
                : "За выбранный месяц занятий нет."}
            </Text>
          )}
        </Stack>
      </Paper>
      <Paper className={styles.profileCard}>
        <Stack gap={14}>
          <Title order={2}>Календарь оплат</Title>
          {schedule.error && (
            <Alert color="red" role="alert">
              Не удалось загрузить запланированные занятия:{" "}
              {schedule.error.message}
            </Alert>
          )}
          <Box className={styles.paymentCalendar}>
            <DatePicker
              locale="ru"
              weekendDays={[]}
              value={selected}
              onChange={setSelected}
              date={month + "-01"}
              onDateChange={(date) => {
                setMonth(date.slice(0, 7));
                setSelected(null);
              }}
              classNames={{
                month: styles.paymentMonth,
                calendarHeader: styles.paymentCalendarHeader,
                day: styles.paymentDay,
              }}
              getDayProps={(day) => {
                const entries = onDay(day);
                const row =
                  entries.find(
                    (entry) => remainingAmount(entry) > 0 && !entry.reportedAt,
                  ) ??
                  entries.find((entry) => remainingAmount(entry) > 0) ??
                  entries[0];
                return row
                  ? { "data-payment": status(row).color }
                  : plannedOn(day).length
                    ? { "data-payment": "planned" }
                    : {};
              }}
            />
            <Paper className={styles.paymentDetail}>
              <Stack gap={10}>
                <Text size="sm" c="dimmed">
                  {selected
                    ? new Date(selected + "T12:00Z").toLocaleDateString(
                        "ru-RU",
                        {
                          day: "numeric",
                          month: "long",
                          weekday: "long",
                          timeZone: "UTC",
                        },
                      )
                    : "Выберите день в календаре"}
                </Text>
                {selected &&
                  !onDay(selected).length &&
                  !plannedOn(selected).length && (
                    <Text size="sm">
                      {query.isPending || schedule.isPending
                        ? "Загрузка…"
                        : query.isError || schedule.isError
                          ? "Данные за день загружены не полностью."
                          : "Занятий в этот день нет."}
                    </Text>
                  )}
                {selected &&
                  onDay(selected).map((row) => (
                    <Stack key={row.id} gap={6}>
                      <Text fw={500}>{lessonKindLabel(row.kind)}</Text>
                      <Text size="xs" c="dimmed">
                        {formatWorkDate(row.date)} · {student.name}
                      </Text>
                      <Text fw={600} fz={24}>
                        {formatMoney(row.chargeKopecks)}
                      </Text>
                      <Badge variant="light" color={status(row).color}>
                        {status(row).label}
                      </Badge>
                    </Stack>
                  ))}
                {selected &&
                  plannedOn(selected).map((occurrence) => (
                    <Stack key={occurrence.key} gap={6}>
                      <Text
                        component={Link}
                        to={occurrenceLink(occurrence)}
                        fw={500}
                      >
                        {lessonKindLabel(occurrence.lesson.kind)}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {formatWorkDate(occurrence.date)} ·{" "}
                        {occurrence.lesson.duration} мин
                      </Text>
                      <Badge variant="light" color="blue">
                        Запланировано
                      </Badge>
                    </Stack>
                  ))}
              </Stack>
            </Paper>
          </Box>
          <Group justify="center" gap={12}>
            {[
              ["lime", "Оплачено"],
              ["red", "Не оплачено"],
              ["orange", "На проверке"],
              ["blue", "Запланировано"],
            ].map(([color, label]) => (
              <Group key={color} gap={5}>
                <Box
                  w={9}
                  h={9}
                  bg={color + ".2"}
                  style={{ borderRadius: "50%" }}
                />
                <Text size="xs" c="dimmed">
                  {label}
                </Text>
              </Group>
            ))}
          </Group>
        </Stack>
      </Paper>
    </Stack>
  );
}
