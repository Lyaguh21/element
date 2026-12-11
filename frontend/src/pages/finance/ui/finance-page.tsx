import { useActionNotification } from '@/shared/lib/use-action-notification';
import { lessonKindLabel } from '@/entities/calendar';
import { Accordion, Alert, Badge, Button, Group, Modal, NumberInput, Paper, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { dateInMoscow, financeQuery, formatMoney, remainingAmount, updateLedger, updateTransferDetails } from '@/entities/finance';
import type { Attendance, LedgerRow } from '@/entities/finance';
import { sessionQuery } from '@/entities/session';
import { formatWorkDate } from '@/entities/work';
import styles from './finance.module.css';

const attendanceLabels = { PRESENT: 'Был', ABSENT: 'Пропустил', EXCUSED: 'По уважительной причине' };
const sum = (rows: LedgerRow[], amount: (row: LedgerRow) => number) => rows.reduce((total, row) => total + amount(row), 0);

function useLedgerMutation() {
  const notify = useActionNotification();
  const client = useQueryClient();
  return useMutation({ mutationFn: ({ row, change }: { row: LedgerRow; change: Parameters<typeof updateLedger>[1] }) => updateLedger(row, change),
    onSuccess: (_, { change }) => notify({
      attendance: 'Посещаемость сохранена', charge: 'Начисление сохранено', payment: 'Оплата отмечена',
      report: 'Сообщение о переводе отправлено', reject: 'Перевод отклонён',
    }[change.action]),
    onSettled: () => client.invalidateQueries({ queryKey: ['finance'] }) });
}

function TransferDetails({ value, parent, close }: { value: string; parent?: boolean; close: () => void }) {
  const client = useQueryClient();
  const notify = useActionNotification();
  const [details, setDetails] = useState(value);
  const save = useMutation({
    mutationFn: updateTransferDetails,
    onSuccess: async () => { notify('Реквизиты сохранены'); await client.invalidateQueries({ queryKey: ['finance'] }); close(); },
  });
  return <Modal opened onClose={close} centered title="Реквизиты для перевода">
    <Stack>
      {parent ? <Text style={{ whiteSpace: 'pre-wrap' }}>{value || 'Репетитор пока не указал реквизиты.'}</Text>
        : <Textarea label="Реквизиты для семьи" placeholder="Получатель, банк и телефон для СБП" minRows={4}
          value={details} maxLength={800} onChange={(event) => setDetails(event.currentTarget.value)} />}
      {save.error && <Alert color="red" role="alert">{save.error.message}</Alert>}
      {!parent && <Button loading={save.isPending} onClick={() => save.mutate(details)}>Сохранить</Button>}
    </Stack>
  </Modal>;
}

function EntryDialog({ rows, initial, close }: { rows: LedgerRow[]; initial?: string; close: () => void }) {
  const [id, setId] = useState<string | null>(initial ?? null);
  const row = rows.find((item) => item.id === id);
  return <Modal opened onClose={close} centered title={row?.paidAt ? 'Изменить перевод' : 'Записать перевод'}>
    <Stack gap={16}>
      {!initial && <Select searchable label="Ученик и занятие" required value={id} onChange={setId}
        data={rows.map((candidate) => ({ value: candidate.id, label: candidate.student + ' · ' + candidate.title + ' · ' + formatWorkDate(candidate.date) }))} />}
      {row && <EntryFields key={row.id} row={row} close={close} />}
      {!rows.length && <Text size="sm" c="dimmed">В этом месяце пока нет завершённых занятий.</Text>}
    </Stack>
  </Modal>;
}

function EntryFields({ row, close }: { row: LedgerRow; close: () => void }) {
  const save = useLedgerMutation();
  const [action, setAction] = useState('payment');
  const [amount, setAmount] = useState<number | string>((row.paidKopecks ?? row.chargeKopecks) / 100);
  const [charge, setCharge] = useState<number | string>(row.chargeKopecks / 100);
  const [paidDate, setPaidDate] = useState(dateInMoscow(row.paidAt ? new Date(row.paidAt) : undefined));
  const [payer, setPayer] = useState(row.payer);
  const supportsAmount = action === 'payment' ? typeof amount === 'number' && !!paidDate : typeof charge === 'number';
  return <Stack>
    <Text fw={500}>{row.student} · {lessonKindLabel(row.kind)}</Text>
    <Text size="sm" c="dimmed">Начислено {formatMoney(row.chargeKopecks)} · остаток {formatMoney(remainingAmount(row))}</Text>
    <SegmentedControl aria-label="Что изменить" data={[{ value: 'payment', label: 'Перевод' }, { value: 'charge', label: 'Начисление' }]} value={action} onChange={setAction} />
    {action === 'payment' ? <>
      <NumberInput label="Сумма перевода, ₽" min={0} max={row.chargeKopecks / 100} decimalScale={2} value={amount} onChange={setAmount} />
      <TextInput type="date" label="Дата перевода (МСК)" max={dateInMoscow()} value={paidDate} onChange={(event) => setPaidDate(event.currentTarget.value)} />
      <TextInput label="Плательщик" maxLength={120} value={payer} onChange={(event) => setPayer(event.currentTarget.value)} />
    </> : <NumberInput label="Начисление, ₽" min={(row.paidKopecks ?? 0) / 100} max={9_999_999.99} decimalScale={2} value={charge} onChange={setCharge} />}
    {save.error && <Alert color="red" role="alert">{save.error.message}</Alert>}
    <Group justify="flex-end">
      {row.reportedAt && <Button variant="light" color="red" disabled={save.isPending}
        onClick={() => save.mutate({ row, change: { action: 'reject' } }, { onSuccess: close })}>Перевод не найден</Button>}
      <Button disabled={!supportsAmount} loading={save.isPending} onClick={() => save.mutate({
        row, change: action === 'charge' ? { action, value: Math.round(Number(charge) * 100) }
          : { action: 'payment', value: Math.round(Number(amount) * 100), paidAt: new Date(paidDate + 'T00:00:00+03:00').toISOString(), payer },
      }, { onSuccess: close })}>{action === 'charge' ? 'Сохранить начисление' : 'Подтвердить перевод'}</Button>
    </Group>
  </Stack>;
}

function PaymentStatus({ row }: { row: LedgerRow }) {
  return <Badge variant="light" color={row.reportedAt ? 'yellow' : remainingAmount(row) ? 'gray' : 'green'}>
    {row.reportedAt ? 'На проверке' : !remainingAmount(row) ? (row.paidAt ? 'Оплачено' : 'Без начисления') : row.paidAt ? 'Частично оплачено' : 'К оплате'}
  </Badge>;
}

export function FinancePage() {
  const [month, setMonth] = useState(dateInMoscow().slice(0, 7));
  const query = useQuery(financeQuery(month + '-01'));
  const { data: account } = useQuery(sessionQuery);
  const offset = account?.utcOffsetMinutes;
  const action = useLedgerMutation();
  const [tab, setTab] = useState('unpaid');
  const [details, setDetails] = useState(false);
  const [entry, setEntry] = useState<{ id?: string }>();
  const rows = query.data?.rows ?? [];
  const unpaid = rows.filter((row) => remainingAmount(row) > 0);
  const history = rows.filter((row) => row.paidAt).sort((left, right) => Date.parse(right.paidAt!) - Date.parse(left.paidAt!));
  const byStudent = new Map<string, LedgerRow[]>();
  for (const row of unpaid) {
    const studentRows = byStudent.get(row.studentId);
    if (studentRows) studentRows.push(row);
    else byStudent.set(row.studentId, [row]);
  }
  return <Stack gap={24}>
    <Group justify="space-between" align="flex-start">
      <Stack gap={4}><Title order={1}>Финансы</Title><Text c="dimmed" size="sm">Оплаты за занятия и учёт переводов</Text></Stack>
      <Group><Button variant="light" onClick={() => setDetails(true)} disabled={!query.data}>Реквизиты</Button>
        <Button onClick={() => setEntry({})}>Записать перевод +</Button></Group>
    </Group>
    <SimpleGrid cols={{ base: 1, sm: 3 }}>
      {[
        ['Поступило за занятия месяца', formatMoney(sum(history, (row) => row.paidKopecks ?? 0))],
        ['Задолженность за месяц', formatMoney(sum(unpaid, remainingAmount))],
        ['Занятия к оплате', String(unpaid.length)],
      ].map(([label, value]) => <Paper key={label} p={24} className={styles.surface}>
        <Text size="sm" c="dimmed" fw={500}>{label}</Text><Title order={2} mt={10}>{query.data ? value : '—'}</Title>
      </Paper>)}
    </SimpleGrid>
    <Paper p={{ base: 16, sm: 24 }} className={styles.surface}>
      <Stack gap={20}>
        <Group justify="space-between">
          <SegmentedControl aria-label="Раздел финансов" value={tab} onChange={setTab}
            data={[{ value: 'unpaid', label: 'К оплате' }, { value: 'history', label: 'История переводов' }, { value: 'attendance', label: 'Посещаемость' }]} />
          <TextInput type="month" aria-label="Месяц занятий" value={month} max={dateInMoscow().slice(0, 7)}
            onChange={(event) => { if (event.currentTarget.value) setMonth(event.currentTarget.value); }} />
        </Group>
        {query.isPending && <Text role="status">Загружаем занятия…</Text>}
        {(query.error || action.error) && <Alert color="red" role="alert">{query.error?.message ?? action.error?.message}</Alert>}
        {tab === 'unpaid' && <>
          <Title order={2}>Задолженность по ученикам</Title>
          {query.data && !unpaid.length && <Text c="dimmed">За выбранный месяц задолженности нет.</Text>}
          <Accordion>
            {[...byStudent].map(([studentId, items]) => <Accordion.Item key={studentId} value={studentId}>
              <Accordion.Control><Group justify="space-between">
                <Text fw={500}>{items[0].student}</Text><Text>{items.length} зан.</Text><Text fw={500}>{formatMoney(sum(items, remainingAmount))}</Text>
              </Group></Accordion.Control>
              <Accordion.Panel><Stack gap={8}>{items.map((row) => <Group className={styles.details} p={12} key={row.id} justify="space-between">
                <Stack gap={4}><Text fw={500}>{lessonKindLabel(row.kind)}</Text><Text c="dimmed" size="xs">{formatWorkDate(row.date, offset)}</Text></Stack>
                <PaymentStatus row={row} /><Text>{formatMoney(remainingAmount(row))}</Text>
                <Button variant="light" onClick={() => setEntry({ id: row.id })}>Записать перевод</Button>
              </Group>)}</Stack></Accordion.Panel>
            </Accordion.Item>)}
          </Accordion>
        </>}
        {tab !== 'unpaid' && <Table.ScrollContainer minWidth={630}><Table verticalSpacing={12}>
          <Table.Thead><Table.Tr><Table.Th>Ученик</Table.Th><Table.Th>Занятие</Table.Th>
            <Table.Th>{tab === 'history' ? 'Перевод' : 'Отметка'}</Table.Th><Table.Th /></Table.Tr></Table.Thead>
          <Table.Tbody>{(tab === 'history' ? history : rows).map((row) => <Table.Tr key={row.id}>
            <Table.Td>{row.student}</Table.Td><Table.Td>{lessonKindLabel(row.kind)}<Text size="xs" c="dimmed">{formatWorkDate(row.date, offset)}</Text></Table.Td>
            <Table.Td>{tab === 'history' ? <>{formatMoney(row.paidKopecks ?? 0)}
              <Text c="dimmed" size="xs">{row.paidAt && dateInMoscow(new Date(row.paidAt))} · {row.payer || 'Банковский перевод'}</Text></>
              : <Select aria-label={'Посещаемость · ' + row.student + ' · ' + lessonKindLabel(row.kind)} allowDeselect={false}
                value={row.attendance ?? 'none'} disabled={action.isPending}
                data={[{ label: 'Не отмечено', value: 'none' }, ...Object.entries(attendanceLabels).map(([value, label]) => ({ value, label }))]}
                onChange={(value) => action.mutate({ row, change: { action: 'attendance', value: value === 'none' ? null : value as Attendance } })} />}</Table.Td>
            <Table.Td><Button variant="light" onClick={() => setEntry({ id: row.id })}>{tab === 'history' ? 'Изменить' : 'Учёт занятия'}</Button></Table.Td>
          </Table.Tr>)}</Table.Tbody>
        </Table></Table.ScrollContainer>}
        {query.data && tab === 'history' && !history.length && <Text size="sm" c="dimmed">Переводов за выбранный месяц пока нет.</Text>}
        {query.data && tab === 'attendance' && !rows.length && <Text size="sm" c="dimmed">Завершённых занятий за выбранный месяц пока нет.</Text>}
      </Stack>
    </Paper>
    {entry && <EntryDialog initial={entry.id} rows={rows} close={() => setEntry(undefined)} />}
    {details && query.data && <TransferDetails value={query.data.transferDetails} close={() => setDetails(false)} />}
  </Stack>;
}

export function ParentFinance() {
  const [month, setMonth] = useState(dateInMoscow().slice(0, 7));
  const [details, setDetails] = useState(false);
  const query = useQuery(financeQuery(month + '-01'));
  const { data: account } = useQuery(sessionQuery);
  const action = useLedgerMutation();
  const rows = query.data?.rows ?? [];
  return <Stack gap={24}>
    <Group justify="space-between"><Title order={1}>Оплата занятий</Title>
      <TextInput type="month" aria-label="Месяц занятий" value={month} max={dateInMoscow().slice(0, 7)}
        onChange={(event) => { if (event.currentTarget.value) setMonth(event.currentTarget.value); }} /></Group>
    <Paper p={24} className={styles.surface}><Group justify="space-between">
      <Stack gap={4}><Text c="dimmed">К оплате за месяц</Text>
        <Title order={2}>{query.data ? formatMoney(sum(rows, remainingAmount)) : '—'}</Title>
        {query.data && <Text size="sm">Получатель · {query.data.recipient}</Text>}
      </Stack>
      <Button onClick={() => setDetails(true)} disabled={!query.data}>Открыть реквизиты</Button>
    </Group></Paper>
    {(query.error || action.error) && <Alert color="red" role="alert">{query.error?.message ?? action.error?.message}</Alert>}
    {query.isPending && <Text role="status">Загружаем оплаты…</Text>}
    {query.data && !rows.length && <Text c="dimmed">В этом месяце пока нет завершённых занятий.</Text>}
    {[
      { label: 'Неоплаченные занятия', items: rows.filter((row) => remainingAmount(row) && !row.reportedAt) },
      { label: 'Перевод на проверке', items: rows.filter((row) => row.reportedAt) },
      { label: 'История и посещаемость', items: rows.filter((row) => !remainingAmount(row)) },
    ].filter(({ items }) => items.length).map(({ label, items }) => <Paper key={label} p={24} className={styles.surface}>
      <Stack gap={12}><Title order={2}>{label}</Title>
        {items.map((row) => <Group key={row.id} justify="space-between" className={styles.details} p={12}>
          <Stack gap={4}><Text fw={500}>{lessonKindLabel(row.kind)}</Text><Text size="xs" c="dimmed">
            {formatWorkDate(row.date, account?.utcOffsetMinutes)} · {row.attendance ? attendanceLabels[row.attendance] : 'Не отмечено'}
          </Text></Stack>
          <PaymentStatus row={row} /><Text>{formatMoney(remainingAmount(row) || row.paidKopecks || 0)}</Text>
          {!row.reportedAt && remainingAmount(row) > 0 && <Button size="compact-sm" variant="light" disabled={action.isPending}
            onClick={() => action.mutate({ row, change: { action: 'report' } })}>Я перевёл оплату</Button>}
        </Group>)}
      </Stack>
    </Paper>)}
    {details && query.data && <TransferDetails parent value={query.data.transferDetails} close={() => setDetails(false)} />}
  </Stack>;
}

