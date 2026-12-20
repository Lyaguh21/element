import {
  IconCalendarWeek,
  IconChevronDown,
  IconChevronRight,
} from "@tabler/icons-react";
import {
  ActionIcon,
  Avatar,
  Checkbox,
  Divider,
  ScrollArea,
} from "@mantine/core";
import { api } from "@/shared/api/http";
import { DatePickerInput, MonthPickerInput } from "@mantine/dates";
import "dayjs/locale/ru";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import { lessonKindLabel } from "@/entities/calendar";
import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  dateInMoscow,
  financeQuery,
  formatMoney,
  remainingAmount,
  updateLedger,
  updateTransferDetails,
} from "@/entities/finance";
import type { LedgerRow } from "@/entities/finance";
import { sessionQuery } from "@/entities/session";
import { formatWorkDate } from "@/entities/work";
import styles from "./finance.module.css";

const sum = (rows: LedgerRow[], amount: (row: LedgerRow) => number) =>
  rows.reduce((total, row) => total + amount(row), 0);

function useLedgerMutation() {
  const notify = useActionNotification();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      row,
      change,
    }: {
      row: LedgerRow;
      change: Parameters<typeof updateLedger>[1];
    }) => updateLedger(row, change),
    onSuccess: (_, { change }) =>
      notify(
        {
          attendance: "Посещаемость сохранена",
          charge: "Начисление сохранено",
          payment: "Оплата отмечена",
          report: "Сообщение о переводе отправлено",
          reject: "Перевод отклонён",
        }[change.action],
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["finance"] }),
  });
}

function TransferDetails({
  value,
  parent,
  close,
}: {
  value: string;
  parent?: boolean;
  close: () => void;
}) {
  const client = useQueryClient();
  const notify = useActionNotification();
  const [details, setDetails] = useState(() => {
    try {
      const parsed = JSON.parse(value);
      if (
        typeof parsed?.recipient === "string" &&
        typeof parsed.phone === "string" &&
        typeof parsed.bank === "string" &&
        typeof parsed.link === "string"
      )
        return {
          recipient: parsed.recipient as string,
          phone: parsed.phone as string,
          bank: parsed.bank as string,
          link: parsed.link as string,
          legacy: "",
        };
    } catch {
      /* Previously saved details were free text. */
    }
    return { recipient: "", phone: "", bank: "", link: "", legacy: value };
  });
  const validLink = !details.link || /^https:\/\/[^\s]+$/i.test(details.link);
  const save = useMutation({
    mutationFn: updateTransferDetails,
    onSuccess: async () => {
      notify("Реквизиты сохранены");
      await client.invalidateQueries({ queryKey: ["finance"] });
      close();
    },
  });
  return (
    <Modal
      opened
      onClose={close}
      centered
      size={560}
      radius="xl"
      padding={24}
      title="Реквизиты для перевода"
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.dialogTitle,
      }}
      closeButtonProps={{ "aria-label": "Закрыть реквизиты" }}
    >
      <Stack>
        {parent ? (
          <>
            {details.legacy && (
              <Text style={{ whiteSpace: "pre-wrap" }}>{details.legacy}</Text>
            )}
            {details.recipient && <Text fw={500}>{details.recipient}</Text>}
            {details.bank && <Text>{details.bank}</Text>}
            {details.phone && <Text>{details.phone}</Text>}
            {details.link && validLink && (
              <Button
                component="a"
                href={details.link}
                target="_blank"
                rel="noopener noreferrer"
              >
                Перейти к оплате по СБП
              </Button>
            )}
            {!value && (
              <Text c="dimmed">Репетитор пока не указал реквизиты.</Text>
            )}
          </>
        ) : (
          <>
            {details.legacy && (
              <Alert title="Ранее сохранённые реквизиты">
                {details.legacy}
              </Alert>
            )}
            {(
              [
                ["recipient", "ФИО получателя", "Иванов Иван Иванович", 120],
                ["phone", "Номер телефона", "+7 (900) 000-00-00", 40],
                ["bank", "Банк", "Введите название банка", 120],
                ["link", "Ссылка для СБП", "https://…", 380],
              ] as const
            ).map(([key, label, placeholder, limit]) => (
              <TextInput
                key={key}
                label={label}
                placeholder={placeholder}
                type={key === "phone" ? "tel" : key === "link" ? "url" : "text"}
                maxLength={limit}
                value={details[key]}
                error={
                  key === "link" && !validLink
                    ? "Укажите HTTPS-ссылку"
                    : undefined
                }
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setDetails((current) => ({ ...current, [key]: value }));
                }}
              />
            ))}
          </>
        )}
        {save.error && (
          <Alert color="red" role="alert">
            {save.error.message}
          </Alert>
        )}
        {!parent && (
          <Button
            loading={save.isPending}
            disabled={!validLink}
            onClick={() =>
              save.mutate(
                JSON.stringify({
                  recipient: details.recipient.trim(),
                  phone: details.phone.trim(),
                  bank: details.bank.trim(),
                  link: details.link.trim(),
                }),
              )
            }
          >
            Сохранить
          </Button>
        )}
      </Stack>
    </Modal>
  );
}

const lessonDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  weekday: "short",
  timeZone: "Europe/Moscow",
});
function shortDate(date: string) {
  const parts = lessonDate.formatToParts(new Date(date));
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return (
    part("day") + " " + part("month")?.replace(".", "") + ", " + part("weekday")
  );
}
const earliest = (a: LedgerRow, b: LedgerRow) =>
  a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
function TransferDialog({
  rows,
  month,
  initialStudent,
  close,
}: {
  rows: LedgerRow[];
  month: string;
  initialStudent?: string;
  close: () => void;
}) {
  const [student, setStudent] = useState<string | null>(initialStudent ?? null);
  const [amount, setAmount] = useState<number | string>("");
  const notify = useActionNotification();
  const client = useQueryClient();
  const [date, setDate] = useState<string | null>(dateInMoscow());
  const [manual, setManual] = useState<string[] | null>(null);
  const lessons = rows
    .filter((row) => row.studentId === student)
    .sort(earliest);
  const debt = sum(lessons, remainingAmount);
  const kopecks =
    Math.round(Number(String(amount).replace(",", ".")) * 100) || 0;
  let left = kopecks;
  const allocations = lessons.map((row) => {
    const value = manual
      ? manual.includes(row.id)
        ? remainingAmount(row)
        : 0
      : Math.min(left, remainingAmount(row));
    left -= value;
    return { id: row.id, amount: value };
  });
  function toggle(id: string) {
    const next = new Set(
      allocations.filter((item) => item.amount > 0).map((item) => item.id),
    );
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setManual([...next]);
    setAmount(
      sum(
        lessons.filter((row) => next.has(row.id)),
        remainingAmount,
      ) / 100 || "",
    );
  }
  const valid =
    !!student && !!date && kopecks > 0 && !left && kopecks <= 999_999_999;
  const save = useMutation({
    mutationFn: () => {
      const [year, monthNumber] = month.split("-").map(Number);
      return api<{ lessons: number }>("finance/transfer", "POST", {
        studentId: student,
        amount: kopecks,
        paidAt: new Date(date + "T00:00:00+03:00").toISOString(),
        allocations: allocations.filter((item) => item.amount > 0),
        from: new Date(Date.UTC(year, monthNumber - 1, 1, -3)).toISOString(),
        to: new Date(Date.UTC(year, monthNumber, 1, -3)).toISOString(),
      });
    },
    onSuccess: async ({ lessons }) => {
      await client.invalidateQueries({ queryKey: ["finance"] });
      notify("Перевод записан. Занятий с обновлённой оплатой: " + lessons);
      close();
    },
    onError: () => client.invalidateQueries({ queryKey: ["finance"] }),
  });
  return (
    <Modal
      opened
      onClose={() => {
        if (!save.isPending) close();
      }}
      centered
      size={620}
      yOffset={12}
      radius="xl"
      padding={24}
      title="Записать перевод"
      styles={{
        header: { paddingBottom: 4 },
        close: {
          background: "var(--element-secondary)",
          borderRadius: 12,
          width: 36,
          height: 36,
        },
      }}
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.dialogTitle,
      }}
    >
      <Stack
        component="form"
        gap="clamp(10px, calc(10vh - 60px), 16px)"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && !save.isPending) save.mutate();
        }}
      >
        <Text size="sm" c="dimmed">
          Добавьте перевод, который уже поступил на ваш счёт.
        </Text>
        <Select
          disabled={save.isPending}
          withAsterisk={false}
          rightSection={<IconChevronDown size={16} />}
          label="Ученик"
          placeholder="Выберите ученика с долгом"
          searchable
          required
          value={student}
          onChange={(id) => {
            setStudent(id);
            setAmount("");
            setManual(null);
          }}
          data={[
            ...new Map(rows.map((row) => [row.studentId, row.student])),
          ].map(([value, label]) => ({ value, label }))}
          nothingFoundMessage="За выбранный месяц должников нет"
        />
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing={16}>
          <NumberInput
            disabled={save.isPending}
            withAsterisk={false}
            hideControls
            thousandSeparator=" "
            suffix=" ₽"
            decimalSeparator=","
            allowedDecimalSeparators={[",", "."]}
            allowNegative={false}
            label="Сумма перевода"
            placeholder="Введите полученную сумму"
            min={0}
            decimalScale={2}
            value={amount}
            onChange={(value) => {
              setManual(null);
              setAmount(value);
            }}
            required
            error={
              !!student &&
              kopecks > debt &&
              "Сумма превышает долг за выбранный месяц"
            }
          />
          <DatePickerInput
            locale="ru"
            label="Дата перевода"
            placeholder="Выберите дату"
            valueFormat="D MMMM YYYY"
            maxDate={dateInMoscow()}
            value={date}
            onChange={setDate}
            disabled={save.isPending}
            rightSection={<IconCalendarWeek size={18} />}
          />
        </SimpleGrid>
        {student && (
          <>
            <Divider />
            <Stack gap={6}>
              <Text fw={600}>Зачесть в оплату занятий</Text>
              <Text size="sm" c="dimmed">
                {manual
                  ? "Сумма рассчитана по выбранным занятиям."
                  : "Предложили самые ранние уроки. Выбор можно изменить."}
              </Text>
              <ScrollArea.Autosize
                mah="clamp(120px, calc(100dvh - 480px), 245px)"
                offsetScrollbars="present"
                className={styles.allocation}
              >
                {lessons.map((row, index) => {
                  const applied = allocations[index].amount;
                  const balance = remainingAmount(row);
                  return (
                    <Group
                      key={row.id}
                      wrap="nowrap"
                      gap={8}
                      className={styles.paymentRow}
                    >
                      <Checkbox
                        checked={applied > 0}
                        disabled={save.isPending}
                        onChange={() => toggle(row.id)}
                        size="md"
                        color="var(--element-accent)"
                        iconColor="black"
                        radius={7}
                        label={row.title || lessonKindLabel(row.kind)}
                        description={
                          shortDate(row.date) +
                          " · к оплате " +
                          formatMoney(balance)
                        }
                        styles={{
                          root: { flex: 1, minWidth: 0 },
                          body: { alignItems: "center" },
                          label: {
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: "pointer",
                            overflowWrap: "anywhere",
                          },
                          description: { fontSize: 12 },
                          labelWrapper: { flex: 1 },
                        }}
                      />
                      <Stack gap={0} align="end">
                        <Text fw={600}>
                          {applied ? formatMoney(applied) : "—"}
                        </Text>
                        {applied > 0 && applied < balance && (
                          <Text size="xs" c="#a32727">
                            Останется {formatMoney(balance - applied)}
                          </Text>
                        )}
                      </Stack>
                    </Group>
                  );
                })}
              </ScrollArea.Autosize>
            </Stack>
            <Group justify="space-between">
              <Text size="sm" fw={600}>
                Распределено
              </Text>
              <Text fw={600}>
                {formatMoney(kopecks - left)} из {formatMoney(kopecks)}
              </Text>
            </Group>
            {manual && left !== 0 && (
              <Text c="red" size="sm">
                Остаток изменился. Выберите занятия заново.
              </Text>
            )}
          </>
        )}
        {save.error && (
          <Alert color="red" role="alert">
            {save.error.message}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="light" onClick={close} disabled={save.isPending}>
            Отмена
          </Button>
          <Button type="submit" disabled={!valid} loading={save.isPending}>
            Записать перевод
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function EntryDialog({
  rows,
  initial,
  close,
}: {
  rows: LedgerRow[];
  initial?: string;
  close: () => void;
}) {
  const [id, setId] = useState<string | null>(initial ?? null);
  const row = rows.find((item) => item.id === id);
  return (
    <Modal
      opened
      onClose={close}
      centered
      title={row?.paidAt ? "Изменить перевод" : "Записать перевод"}
    >
      <Stack gap={16}>
        {!initial && (
          <Select
            searchable
            label="Ученик и занятие"
            required
            value={id}
            onChange={setId}
            data={rows.map((candidate) => ({
              value: candidate.id,
              label:
                candidate.student +
                " · " +
                lessonKindLabel(candidate.kind) +
                " · " +
                formatWorkDate(candidate.date),
            }))}
          />
        )}
        {row && <EntryFields key={row.id} row={row} close={close} />}
        {!rows.length && (
          <Text size="sm" c="dimmed">
            В этом месяце пока нет завершённых занятий.
          </Text>
        )}
      </Stack>
    </Modal>
  );
}

function EntryFields({ row, close }: { row: LedgerRow; close: () => void }) {
  const save = useLedgerMutation();
  const [action, setAction] = useState("payment");
  const [amount, setAmount] = useState<number | string>(
    (row.paidKopecks ?? row.chargeKopecks) / 100,
  );
  const [charge, setCharge] = useState<number | string>(
    row.chargeKopecks / 100,
  );
  const [paidDate, setPaidDate] = useState(
    dateInMoscow(row.paidAt ? new Date(row.paidAt) : undefined),
  );
  const [payer, setPayer] = useState(row.payer);
  const supportsAmount =
    action === "payment"
      ? typeof amount === "number" && !!paidDate
      : typeof charge === "number";
  return (
    <Stack>
      <Text fw={500}>
        {row.student} · {lessonKindLabel(row.kind)}
      </Text>
      <Text size="sm" c="dimmed">
        Начислено {formatMoney(row.chargeKopecks)} · остаток{" "}
        {formatMoney(remainingAmount(row))}
      </Text>
      <SegmentedControl
        aria-label="Что изменить"
        data={[
          { value: "payment", label: "Перевод" },
          { value: "charge", label: "Начисление" },
        ]}
        value={action}
        onChange={setAction}
      />
      {action === "payment" ? (
        <>
          <NumberInput
            label="Сумма перевода, ₽"
            min={0}
            max={row.chargeKopecks / 100}
            decimalScale={2}
            value={amount}
            onChange={setAmount}
          />
          <DatePickerInput
            label="Дата перевода (МСК)"
            locale="ru"
            valueFormat="DD.MM.YYYY"
            maxDate={dateInMoscow()}
            value={paidDate}
            onChange={(value) => setPaidDate(value ?? "")}
          />
          <TextInput
            label="Плательщик"
            maxLength={120}
            value={payer}
            onChange={(event) => setPayer(event.currentTarget.value)}
          />
        </>
      ) : (
        <NumberInput
          label="Начисление, ₽"
          min={(row.paidKopecks ?? 0) / 100}
          max={9_999_999.99}
          decimalScale={2}
          value={charge}
          onChange={setCharge}
        />
      )}
      {save.error && (
        <Alert color="red" role="alert">
          {save.error.message}
        </Alert>
      )}
      <Group justify="flex-end">
        {row.reportedAt && (
          <Button
            variant="light"
            color="red"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                { row, change: { action: "reject" } },
                { onSuccess: close },
              )
            }
          >
            Перевод не найден
          </Button>
        )}
        <Button
          disabled={!supportsAmount}
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              {
                row,
                change:
                  action === "charge"
                    ? { action, value: Math.round(Number(charge) * 100) }
                    : {
                        action: "payment",
                        value: Math.round(Number(amount) * 100),
                        paidAt: new Date(
                          paidDate + "T00:00:00+03:00",
                        ).toISOString(),
                        payer,
                      },
              },
              { onSuccess: close },
            )
          }
        >
          {action === "charge" ? "Сохранить начисление" : "Подтвердить перевод"}
        </Button>
      </Group>
    </Stack>
  );
}

function PaymentStatus({ row }: { row: LedgerRow }) {
  return (
    <Badge
      variant="light"
      color={
        row.reportedAt ? "yellow" : remainingAmount(row) ? "gray" : "green"
      }
    >
      {row.reportedAt
        ? "На проверке"
        : !remainingAmount(row)
          ? row.paidAt
            ? "Оплачено"
            : "Без начисления"
          : row.paidAt
            ? "Частично оплачено"
            : "К оплате"}
    </Badge>
  );
}

const plural = new Intl.PluralRules("ru");
function DebtRow({
  items,
  record,
}: {
  items: LedgerRow[];
  record: () => void;
}) {
  const [opened, setOpened] = useState(false);
  const name = items[0].student;
  const form = plural.select(items.length);
  const toggle = () => setOpened((value) => !value);
  return (
    <>
      <Table.Tr
        className={styles.debtRow}
        onClick={toggle}
        data-opened={opened || undefined}
      >
        <Table.Td>
          <Group gap={8} wrap="nowrap">
            <Avatar
              size={36}
              radius={12}
              bg="var(--element-secondary)"
              c="black"
              name={name}
            />
            <Text fw={600}>{name}</Text>
          </Group>
        </Table.Td>
        <Table.Td>
          {items.length}{" "}
          {form === "one" ? "занятие" : form === "few" ? "занятия" : "занятий"}
        </Table.Td>
        <Table.Td ta="right">
          <Text fw={600}>{formatMoney(sum(items, remainingAmount))}</Text>
        </Table.Td>
        <Table.Td>
          <Group gap={14} justify="end" wrap="nowrap">
            <Button
              variant="light"
              bg="var(--element-secondary)"
              onClick={(event) => {
                event.stopPropagation();
                record();
              }}
            >
              Записать перевод
            </Button>
            <ActionIcon
              variant="transparent"
              c="inherit"
              size={20}
              aria-expanded={opened}
              aria-label={
                (opened ? "Свернуть занятия · " : "Показать занятия · ") + name
              }
            >
              {opened ? (
                <IconChevronDown size={16} />
              ) : (
                <IconChevronRight size={16} />
              )}
            </ActionIcon>
          </Group>
        </Table.Td>
      </Table.Tr>
      {opened && (
        <Table.Tr>
          <Table.Td colSpan={4} pt={0} pb={4}>
            <Stack gap={0} className={styles.breakdown}>
              {[...items].sort(earliest).map((row) => (
                <Group key={row.id} wrap="nowrap" py={8}>
                  <Text size="sm" c="dimmed" w="13%">
                    {shortDate(row.date)}
                  </Text>
                  <Text size="sm" flex={1}>
                    {row.title || lessonKindLabel(row.kind)}
                  </Text>
                  <Text size="sm" c="dimmed" w="17%">
                    {row.kind === "group" ? "В группе" : "Индивидуально"}
                  </Text>
                  <Text size="sm" fw={600} ta="right" w="10%">
                    {formatMoney(remainingAmount(row))}
                  </Text>
                </Group>
              ))}
            </Stack>
          </Table.Td>
        </Table.Tr>
      )}
    </>
  );
}

export function FinancePage() {
  const [month, setMonth] = useState(dateInMoscow().slice(0, 7));
  const query = useQuery(financeQuery(month + "-01"));
  const { data: account } = useQuery(sessionQuery);
  const offset = account?.utcOffsetMinutes;
  const action = useLedgerMutation();
  const [tab, setTab] = useState("unpaid");
  const [details, setDetails] = useState(false);
  const [entry, setEntry] = useState<{ id?: string; studentId?: string }>();
  const rows = query.data?.rows ?? [];
  const unpaid = rows.filter((row) => remainingAmount(row) > 0);
  const history = rows
    .filter((row) => row.paidAt)
    .sort(
      (left, right) => Date.parse(right.paidAt!) - Date.parse(left.paidAt!),
    );
  const byStudent = new Map<string, LedgerRow[]>();
  for (const row of unpaid) {
    const studentRows = byStudent.get(row.studentId);
    if (studentRows) studentRows.push(row);
    else byStudent.set(row.studentId, [row]);
  }
  return (
    <Stack gap={24} className={styles.financePage}>
      <Group justify="space-between" align="flex-start">
        <Stack gap={4}>
          <Title order={1}>Финансы</Title>
          <Text c="dimmed" size="sm">
            Оплаты за занятия и учёт переводов
          </Text>
        </Stack>
        <Group>
          <Button
            variant="light"
            onClick={() => setDetails(true)}
            disabled={!query.data}
          >
            Реквизиты
          </Button>
          <Button onClick={() => setEntry({})}>Записать перевод +</Button>
        </Group>
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        {[
          [
            "Поступило за занятия месяца",
            formatMoney(sum(history, (row) => row.paidKopecks ?? 0)),
          ],
          ["Задолженность за месяц", formatMoney(sum(unpaid, remainingAmount))],
          ["Занятия к оплате", String(unpaid.length)],
        ].map(([label, value]) => (
          <Paper key={label} p={24} className={styles.surface}>
            <Text size="sm" c="dimmed" fw={500}>
              {label}
            </Text>
            <Title order={2} mt={10}>
              {query.data ? value : "—"}
            </Title>
          </Paper>
        ))}
      </SimpleGrid>
      <Paper p={{ base: 16, sm: 24 }} className={styles.ledger}>
        <Stack gap={20}>
          <Group justify="space-between">
            <SegmentedControl
              classNames={{ root: styles.tabs, indicator: styles.tabIndicator }}
              aria-label="Раздел финансов"
              value={tab}
              onChange={setTab}
              data={[
                { value: "unpaid", label: "К оплате" },
                { value: "history", label: "История переводов" },
              ]}
            />
            <MonthPickerInput
              aria-label="Месяц занятий"
              variant="unstyled"
              leftSection={<IconCalendarWeek size={18} />}
              w={185}
              styles={{
                input: {
                  fontWeight: 600,
                  color: "#626d60",
                  fontSize: 14,
                  whiteSpace: "nowrap",
                  background: "transparent",
                },
              }}
              locale="ru"
              valueFormat={
                month === dateInMoscow().slice(0, 7)
                  ? "[Текущий остаток]"
                  : "MMMM YYYY"
              }
              value={month + "-01"}
              maxDate={dateInMoscow()}
              onChange={(value) => {
                if (value) setMonth(value.slice(0, 7));
              }}
            />
          </Group>
          {query.isPending && <Text role="status">Загружаем занятия…</Text>}
          {(query.error || action.error) && (
            <Alert color="red" role="alert">
              {query.error?.message ?? action.error?.message}
            </Alert>
          )}
          {tab === "unpaid" && (
            <>
              <Stack gap={4}>
                <Title order={2}>Задолженность по ученикам</Title>
                {!!unpaid.length && (
                  <Text size="sm" c="dimmed">
                    Раскройте строку, чтобы увидеть занятия и остаток по
                    каждому.
                  </Text>
                )}
              </Stack>
              {query.data && !unpaid.length && (
                <Text c="dimmed">За выбранный месяц задолженности нет.</Text>
              )}
              {unpaid.some((row) => row.reportedAt) && (
                <Stack gap={8}>
                  <Title order={3}>Ожидают подтверждения</Title>
                  {unpaid
                    .filter((row) => row.reportedAt)
                    .map((row) => (
                      <Group
                        key={row.id}
                        justify="space-between"
                        className={styles.details}
                        p={12}
                      >
                        <Stack gap={4}>
                          <Text fw={500}>{row.student}</Text>
                          <Text size="xs" c="dimmed">
                            {formatWorkDate(row.date, offset)} ·{" "}
                            {formatMoney(remainingAmount(row))}
                          </Text>
                        </Stack>
                        <Badge color="yellow" variant="light">
                          Ожидает подтверждения
                        </Badge>
                        <Button
                          loading={
                            action.isPending &&
                            action.variables?.row.id === row.id
                          }
                          disabled={action.isPending}
                          onClick={() =>
                            action.mutate({
                              row,
                              change: {
                                action: "payment",
                                value: row.chargeKopecks,
                                paidAt: row.reportedAt!,
                                payer: row.payer,
                              },
                            })
                          }
                        >
                          Подтвердить
                        </Button>
                      </Group>
                    ))}
                </Stack>
              )}
              {!!unpaid.length && (
                <Table.ScrollContainer minWidth={720}>
                  <Table
                    className={styles.debtTable}
                    horizontalSpacing={0}
                    verticalSpacing={8}
                  >
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th w="44%">Ученик</Table.Th>
                        <Table.Th>Занятия к оплате</Table.Th>
                        <Table.Th ta="right">Остаток</Table.Th>
                        <Table.Th aria-label="Действия" />
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {[...byStudent]
                        .sort(
                          (a, b) =>
                            sum(b[1], remainingAmount) -
                            sum(a[1], remainingAmount),
                        )
                        .map(([studentId, items]) => (
                          <DebtRow
                            key={studentId}
                            items={items}
                            record={() => setEntry({ studentId })}
                          />
                        ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              )}
            </>
          )}
          {tab !== "unpaid" && (
            <Table.ScrollContainer minWidth={630}>
              <Table verticalSpacing={12}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Ученик</Table.Th>
                    <Table.Th>Занятие</Table.Th>
                    <Table.Th>Перевод</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {history.map((row) => (
                    <Table.Tr key={row.id}>
                      <Table.Td>{row.student}</Table.Td>
                      <Table.Td>
                        {lessonKindLabel(row.kind)}
                        <Text size="xs" c="dimmed">
                          {formatWorkDate(row.date, offset)}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {formatMoney(row.paidKopecks ?? 0)}
                        <Text c="dimmed" size="xs">
                          {row.paidAt && dateInMoscow(new Date(row.paidAt))} ·{" "}
                          {row.payer || "Банковский перевод"}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Button
                          variant="light"
                          onClick={() => setEntry({ id: row.id })}
                        >
                          Изменить
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
          {query.data && tab === "history" && !history.length && (
            <Text size="sm" c="dimmed">
              Переводов за выбранный месяц пока нет.
            </Text>
          )}
        </Stack>
      </Paper>
      {entry?.id ? (
        <EntryDialog
          initial={entry.id}
          rows={rows}
          close={() => setEntry(undefined)}
        />
      ) : (
        entry && (
          <TransferDialog
            rows={unpaid}
            month={month}
            initialStudent={entry.studentId}
            close={() => setEntry(undefined)}
          />
        )
      )}
      {details && query.data && (
        <TransferDetails
          value={query.data.transferDetails}
          close={() => setDetails(false)}
        />
      )}
    </Stack>
  );
}

export function ParentFinance() {
  const [month, setMonth] = useState(dateInMoscow().slice(0, 7));
  const [details, setDetails] = useState(false);
  const query = useQuery(financeQuery(month + "-01"));
  const { data: account } = useQuery(sessionQuery);
  const action = useLedgerMutation();
  const rows = query.data?.rows ?? [];
  return (
    <Stack gap={24} className={styles.financePage}>
      <Group justify="space-between">
        <Title order={1}>Оплата занятий</Title>
        <MonthPickerInput
          aria-label="Месяц занятий"
          locale="ru"
          valueFormat="MMMM YYYY"
          value={month + "-01"}
          maxDate={dateInMoscow()}
          onChange={(value) => {
            if (value) setMonth(value.slice(0, 7));
          }}
        />
      </Group>
      <Paper p={24} className={styles.surface}>
        <Group justify="space-between">
          <Stack gap={4}>
            <Text c="dimmed">К оплате за месяц</Text>
            <Title order={2}>
              {query.data ? formatMoney(sum(rows, remainingAmount)) : "—"}
            </Title>
            {query.data && (
              <Text size="sm">Получатель · {query.data.recipient}</Text>
            )}
          </Stack>
          <Button onClick={() => setDetails(true)} disabled={!query.data}>
            Открыть реквизиты
          </Button>
        </Group>
      </Paper>
      {(query.error || action.error) && (
        <Alert color="red" role="alert">
          {query.error?.message ?? action.error?.message}
        </Alert>
      )}
      {query.isPending && <Text role="status">Загружаем оплаты…</Text>}
      {query.data && !rows.length && (
        <Text c="dimmed">В этом месяце пока нет завершённых занятий.</Text>
      )}
      {[
        {
          label: "Неоплаченные занятия",
          items: rows.filter((row) => remainingAmount(row) && !row.reportedAt),
        },
        {
          label: "Перевод на проверке",
          items: rows.filter((row) => row.reportedAt),
        },
        {
          label: "История и посещаемость",
          items: rows.filter((row) => !remainingAmount(row)),
        },
      ]
        .filter(({ items }) => items.length)
        .map(({ label, items }) => (
          <Paper key={label} p={24} className={styles.surface}>
            <Stack gap={12}>
              <Title order={2}>{label}</Title>
              {items.map((row) => (
                <Group
                  key={row.id}
                  justify="space-between"
                  className={styles.details}
                  p={12}
                >
                  <Stack gap={4}>
                    <Text fw={500}>{lessonKindLabel(row.kind)}</Text>
                    <Text size="xs" c="dimmed">
                      {formatWorkDate(row.date, account?.utcOffsetMinutes)}
                    </Text>
                  </Stack>
                  <PaymentStatus row={row} />
                  <Text>
                    {formatMoney(remainingAmount(row) || row.paidKopecks || 0)}
                  </Text>
                  {!row.reportedAt && remainingAmount(row) > 0 && (
                    <Button
                      size="compact-sm"
                      variant="light"
                      disabled={action.isPending}
                      onClick={() =>
                        action.mutate({ row, change: { action: "report" } })
                      }
                    >
                      Я перевёл оплату
                    </Button>
                  )}
                </Group>
              ))}
            </Stack>
          </Paper>
        ))}
      {details && query.data && (
        <TransferDetails
          parent
          value={query.data.transferDetails}
          close={() => setDetails(false)}
        />
      )}
    </Stack>
  );
}
