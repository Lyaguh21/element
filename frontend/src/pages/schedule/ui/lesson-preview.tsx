import { useActionNotification } from '@/shared/lib/use-action-notification';
import { ActionIcon, Alert, Badge, Box, Button, CloseButton, Divider, Group, Popover, ScrollArea, Stack, Text, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatMoney, remainingAmount, updateLedger, type LedgerRow } from '@/entities/finance';
import { useCalendarChanges, type CalendarOccurrence } from '@/entities/calendar';
import { wallTime } from '@/shared/config/time-zone';
import { AssetIcon } from '@/shared/ui/asset-icon';
import styles from './schedule.module.css';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
type Member = { id: string; name: string; price: string };

export function LessonPreview({ item, rows, recipient, members, price, ready, compact, offset, opened, onOpen, onClose, onEdit }: {
  item: CalendarOccurrence; rows: LedgerRow[]; recipient?: string; members: Member[]; price?: string; ready: boolean; compact: boolean;
  offset: number; opened: boolean; onOpen: () => void; onClose: () => void; onEdit: () => void;
}) {
  const notify = useActionNotification();
  const client = useQueryClient();
  const { cancel } = useCalendarChanges();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const stopClosing = () => clearTimeout(closeTimer.current);
  const scheduleClose = () => {
    stopClosing();
    if (!confirmDelete && !cancel.isPending) closeTimer.current = setTimeout(onClose, 250);
  };
  const payment = useMutation({
    mutationFn: (row: LedgerRow) => updateLedger(row, { action: 'payment', value: row.chargeKopecks, paidAt: new Date().toISOString(), payer: row.payer }),
    onSuccess: () => notify('Оплата отмечена'),
    onSettled: () => client.invalidateQueries({ queryKey: ['finance'] }),
  });
  const start = Date.parse(item.date);
  const end = start + item.lesson.duration * 60_000;
  const now = Date.now();
  const finished = end <= now;
  const future = start > now;
  const group = item.lesson.kind === 'group';
  const trial = item.lesson.kind === 'trial';
  const name = recipient ?? (trial ? 'Пробное занятие' : group ? 'Группа' : 'Ученик');
  const payable = rows.filter((row) => row.chargeKopecks > 0);
  const paid = payable.filter((row) => remainingAmount(row) <= 0).length;
  const total = finished ? payable.length : group ? members.length : 1;
  const groupCost = members.length && members.every((member) => member.price)
    ? members.reduce((sum, member) => sum + Math.round(Number(member.price) * 100), 0) : null;
  const cost = finished && ready ? rows.reduce((sum, row) => sum + row.chargeKopecks, 0)
    : group ? groupCost : price ? Math.round(Number(price) * 100) : null;
  const settled = payable.length > 0 && paid === payable.length;
  const paymentStatus = trial ? 'Бесплатно' : !finished ? 'Оплата предстоит' : !ready ? 'Нет данных'
    : !payable.length ? 'Без начисления' : group ? `Оплатили ${paid} из ${total}` : settled ? 'Оплачено' : 'Не оплачено';
  const icon = trial ? 'lesson-gift' : settled ? 'lesson-paid' : 'student-unpaid';
  const color = settled ? 'green' : finished && payable.length ? 'red' : 'gray';
  const recurring = !!item.series || item.lesson.weekly;
  const time = `${timeFormat.format(wallTime(new Date(start), offset))}–${timeFormat.format(wallTime(new Date(end), offset))}`;
  const profilePath = group ? '/students?' + new URLSearchParams({ tab: 'groups', item: item.lesson.recipient }) : '/students/' + item.lesson.recipient;
  const people = finished && rows.length ? rows.map(({ studentId, student }) => ({ id: studentId, name: student })) : members;

  function close() {
    stopClosing();
    setConfirmDelete(false);
    onClose();
  }

  return <Popover opened={opened} onDismiss={close} position="right-start" offset={8} shadow="md" width={344} withinPortal returnFocus={false}>
    <Popover.Target>
      <Stack className={styles.eventContent} gap={2} onMouseEnter={() => { stopClosing(); onOpen(); }} onMouseLeave={scheduleClose}>
        {!compact && <Text fz={11} lh={1.2} c="dimmed" className={styles.eventTime}>{time}</Text>}
        <Text fz={12} lh={1.2} fw={500} truncate>{name}</Text>
        <Group mt={compact ? undefined : 'auto'} gap={4} wrap="nowrap" miw={0}>
          <Box aria-label={paymentStatus} title={paymentStatus}><AssetIcon name={icon} /></Box>
          {group && total > 0 && <Text size="xs" lh={1} title={paymentStatus}>{paid}/{total}</Text>}
          {recurring && <Box aria-label="Повторяется каждую неделю" title="Повторяется каждую неделю"><AssetIcon name="lesson-repeat" /></Box>}
        </Group>
      </Stack>
    </Popover.Target>
    <Popover.Dropdown className={styles.lessonPopover} p={16} onMouseEnter={stopClosing} onMouseLeave={scheduleClose} onClick={(event) => event.stopPropagation()}>
      <Stack gap={14}>
        <Group wrap="nowrap" justify="space-between" align="start">
          <Title order={2} size="h3">{name}</Title>
          <CloseButton className={styles.secondary} size={32} radius={12} aria-label="Закрыть окно занятия" onClick={close} />
        </Group>
        {!trial && <Detail icon={group ? 'users' : 'user'} label={group ? 'Группа' : 'Ученик'}>
          <Text size="sm" fw={600}>{name}</Text>
          {group && people.length > 0 && <ScrollArea.Autosize mah={146} offsetScrollbars>
            <Stack gap={5} mt={4}>{people.map((person) => <Group key={person.id} justify="space-between" wrap="nowrap">
              <Text size="sm">{person.name}</Text>
              <ActionIcon component={Link} to={`/students/${person.id}`} size={28} radius={9} aria-label={`Открыть профиль: ${person.name}`}>
                <AssetIcon name="student-preview" />
              </ActionIcon>
            </Group>)}</Stack>
          </ScrollArea.Autosize>}
        </Detail>}
        <Detail icon="lesson-date" label="Дата и время">
          <Text size="sm" fw={600}>{dateFormat.format(wallTime(new Date(start), offset)).replace(/\s*г\.$/, '')} · {time}</Text>
        </Detail>
        <Detail icon="lesson-cash" label="Стоимость">
          <Group gap={8}>
            <Text size="sm" fw={600}>{trial ? formatMoney(0) : cost === null ? '—' : formatMoney(cost)}</Text>
            <Badge variant="light" color={color} tt="none" fw={500}>{paymentStatus}</Badge>
          </Group>
          {finished && payable.filter((row) => remainingAmount(row) > 0).map((row) => (
            <Group key={row.id} justify="space-between" gap={4}>
              {group && <Text size="xs">{row.student}</Text>}
              <Button size="compact-xs" h={30} variant="light" onClick={() => payment.mutate(row)} disabled={payment.isPending}>Отметить оплату</Button>
            </Group>
          ))}
        </Detail>
        {(payment.error || cancel.error) && <Alert color="red" role="alert">{(payment.error ?? cancel.error)?.message}</Alert>}
        <Divider />
        {future && (confirmDelete ? <Stack gap={8}>
          <Text size="sm">Удалить это занятие{recurring ? ' из расписания серии' : ''}?</Text>
          <Group grow>
            <Button variant="light" onClick={() => setConfirmDelete(false)} disabled={cancel.isPending}>Отмена</Button>
            <Button color="red.9" loading={cancel.isPending} onClick={() => cancel.mutate({
              id: item.lesson.id, originalAt: item.series ? item.originalAt : undefined,
            }, { onSuccess: () => { notify('Занятие удалено'); close(); } })}>Удалить занятие</Button>
          </Group>
        </Stack> : <Group grow gap={8}>
          <Button color="red.9" onClick={() => setConfirmDelete(true)}>Удалить</Button>
          <Button variant="light" onClick={() => { close(); onEdit(); }}>Редактировать</Button>
        </Group>)}
        {!trial && <Button component={Link} to={profilePath} rightSection={<AssetIcon name="lesson-external" />}>Открыть профиль</Button>}
      </Stack>
    </Popover.Dropdown>
  </Popover>;
}

function Detail({ icon, label, children }: { icon: 'user' | 'users' | 'lesson-date' | 'lesson-cash'; label: string; children: ReactNode }) {
  return <Group gap={12} align="start" wrap="nowrap">
    <Box className={styles.lessonDetailIcon}><AssetIcon name={icon} /></Box>
    <Stack flex={1} miw={0} gap={4}><Text size="xs" c="dimmed">{label}</Text>{children}</Stack>
  </Group>;
}
