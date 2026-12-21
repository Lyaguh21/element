import QRCode from "react-qr-code";
import { familyWorks } from "@/entities/work";
import { useLocation, useNavigate } from "react-router";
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
  summary,
  close,
}: {
  value: string;
  parent?: boolean;
  summary?: React.ReactNode;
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
            {details.link && validLink && (
              <Stack align="center">
                <Paper p="sm" bg="white">
                  <QRCode size={164} value={details.link} />
                </Paper>
                <Text size="sm">Отсканируйте QR в приложении банка</Text>
              </Stack>
            )}
            {details.legacy &&
              details.legacy.trim() !==
                "Тестовый получатель. Реальный перевод не требуется." && (
                <Text style={{ whiteSpace: "pre-wrap" }}>{details.legacy}</Text>
              )}
            {details.recipient && (
              <Text fw={500}>Получатель · {details.recipient}</Text>
            )}
            {details.bank && <Text>Банк · {details.bank}</Text>}
            {details.phone && <Text>Телефон · {details.phone}</Text>}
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
            {summary}
            {!value && (
              <Text c="dimmed">Репетитор пока не указал реквизиты.</Text>
            )}
          </>
        ) : (
          <>
            <Alert>
              Эти реквизиты будут доступны родителю для оплаты занятий.
            </Alert>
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
  const location = useLocation(),
    navigate = useNavigate();
  const [details, setDetails] = useState(location.search.includes("details=1"));
  const history = location.hash === "#history";
  const query = useQuery(financeQuery(month + "-01"));
  const data = useQuery(familyWorks).data;
  const [selected, setSelected] = useState<string[]>([]);
  const client = useQueryClient();
  const notify = useActionNotification();
  const report = useMutation({
    mutationFn: async (chosen: LedgerRow[]) => {
      const results = await Promise.allSettled(
        chosen.map((row) => updateLedger(row, { action: "report" })),
      );
      const sent = chosen.filter(
        (_, index) => results[index].status === "fulfilled",
      );
      setSelected((current) =>
        current.filter((id) => !sent.some((row) => row.id === id)),
      );
      if (sent.length) notify("Сообщение о переводе отправлено");
      await client.invalidateQueries({ queryKey: ["finance"] });
      if (sent.length < chosen.length) {
        throw new Error(
          sent.length
            ? "Часть занятий отправлена на проверку. Проверьте оставшиеся и повторите отправку."
            : "Не удалось сообщить о переводе. Проверьте список занятий и повторите отправку.",
        );
      }
    },
  });
  const rows = query.data?.rows ?? [],
    unpaid = rows.filter((r) => remainingAmount(r) > 0 && !r.reportedAt),
    reported = rows.filter((r) => r.reportedAt),
    paid = rows.filter((r) => r.paidKopecks);
  const total = sum(unpaid, remainingAmount);
  const chosen = unpaid.filter((row) => selected.includes(row.id));
  return (
    <Stack gap={24}>
      <Group justify="space-between">
        <Stack gap={3}>
          <Title order={1}>Оплата занятий</Title>
          <Text c="dimmed" size="sm">
            {data?.name} · {data?.subject} {data?.course}
          </Text>
        </Stack>
        <MonthPickerInput
          aria-label="Месяц занятий"
          locale="ru"
          valueFormat="MMMM YYYY"
          value={month + "-01"}
          maxDate={dateInMoscow()}
          onChange={(v) => v && setMonth(v.slice(0, 7))}
        />
      </Group>
      {query.isPending && <Text>Загружаем оплаты…</Text>}
      {query.error && <Alert color="red">{query.error.message}</Alert>}
      {query.data && (
        <SimpleGrid cols={{ base: 1, md: 2 }} className={styles.parentGrid}>
          <Stack>
            {[
              { title: "Неоплаченные занятия", items: unpaid },
              { title: "Перевод на проверке", items: reported },
              { title: "История оплат", items: paid },
            ].map(({ title, items }) =>
              items === reported && !items.length ? null : (
                <Paper key={title} className={styles.surface} p={24}>
                  <Stack>
                    <Group justify="space-between">
                      <Title order={2}>{title}</Title>
                      <Badge variant="light" color="gray">
                        {items.length}
                      </Badge>
                    </Group>
                    {items.length ? (
                      <Table verticalSpacing="md" horizontalSpacing={0}>
                        <Table.Thead>
                          <Table.Tr>
                            <Table.Th>Занятие и дата</Table.Th>
                            <Table.Th>Стоимость</Table.Th>
                            <Table.Th>Статус</Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {items.map((r) => (
                            <Table.Tr key={r.id}>
                              <Table.Td>
                                <Text size="sm" fw={600}>
                                  {r.title || lessonKindLabel(r.kind)} ·{" "}
                                  {shortDate(r.date)}
                                </Text>
                                <Text c="dimmed" size="xs">
                                  {data?.subject} {data?.course}
                                  {items === paid &&
                                    r.paidAt &&
                                    " · " + shortDate(r.paidAt)}
                                </Text>
                              </Table.Td>
                              <Table.Td fw={600}>
                                {formatMoney(
                                  items === paid
                                    ? r.paidKopecks!
                                    : remainingAmount(r),
                                )}
                              </Table.Td>
                              <Table.Td>
                                <Text size="xs" c="dimmed">
                                  {items === paid
                                    ? "Оплачено"
                                    : r.reportedAt
                                      ? "На проверке"
                                      : "К оплате"}
                                </Text>
                              </Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    ) : (
                      <Text size="sm" c="dimmed">
                        {items === paid
                          ? "В этом месяце оплат пока нет"
                          : "Задолженности за месяц нет"}
                      </Text>
                    )}
                  </Stack>
                </Paper>
              ),
            )}
          </Stack>
          <Paper p={24} className={styles.surface} bg="var(--element-accent)">
            <Stack>
              <Group justify="space-between">
                <Title order={2}>К оплате</Title>
                <Badge variant="white" c="black">
                  СБП
                </Badge>
              </Group>
              <Text fz={36} fw={600}>
                {formatMoney(total)}
              </Text>
              <Text size="sm">Занятий к оплате · {unpaid.length}</Text>
              <Button w="fit-content" onClick={() => setDetails(true)}>
                {total ? "Перейти к оплате" : "Открыть реквизиты"}
              </Button>
              <Text size="xs">
                Реквизиты и QR доступны, если их добавил репетитор.
              </Text>
            </Stack>
          </Paper>
        </SimpleGrid>
      )}
      {history && (
        <Modal
          opened
          centered
          radius="xl"
          title="История оплат"
          onClose={() => navigate("/parent/finances", { replace: true })}
        >
          <Stack>
            {paid.length ? (
              paid.map((r) => (
                <Text key={r.id}>
                  {shortDate(r.paidAt ?? r.date)} · {r.title} ·{" "}
                  {formatMoney(r.paidKopecks!)}
                </Text>
              ))
            ) : (
              <Text>За выбранный месяц оплат нет</Text>
            )}
          </Stack>
        </Modal>
      )}
      {details && query.data && (
        <TransferDetails
          parent
          value={query.data.transferDetails}
          close={() => {
            setDetails(false);
            setSelected([]);
            report.reset();
            if (location.search)
              navigate("/parent/finances", { replace: true });
          }}
          summary={
            <Stack gap="sm">
              <Divider />
              <Text fw={600}>За какие занятия вы перевели оплату?</Text>
              {unpaid.length ? (
                <>
                  <Checkbox.Group value={selected} onChange={setSelected}>
                    <Stack gap="sm">
                      {unpaid.map((row) => (
                        <Checkbox
                          key={row.id}
                          value={row.id}
                          disabled={report.isPending}
                          label={
                            row.title +
                            " · " +
                            shortDate(row.date) +
                            " · " +
                            formatMoney(remainingAmount(row))
                          }
                        />
                      ))}
                    </Stack>
                  </Checkbox.Group>
                  <Text fw={600}>
                    Выбрано на {formatMoney(sum(chosen, remainingAmount))}
                  </Text>
                  <Button
                    disabled={!chosen.length}
                    loading={report.isPending}
                    onClick={() => report.mutate(chosen)}
                  >
                    Сообщить о переводе
                  </Button>
                </>
              ) : (
                <Text size="sm" c="dimmed">
                  Нет занятий, по которым нужно сообщить о переводе.
                </Text>
              )}
              {report.error && (
                <Alert color="red">{report.error.message}</Alert>
              )}
            </Stack>
          }
        />
      )}
    </Stack>
  );
}
