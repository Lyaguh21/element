import { Box, Button, Group, Popover, Stack, Text, UnstyledButton } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { calendarQuery, occurrenceLink } from '@/entities/calendar';
import { financeQuery, formatMoney } from '@/entities/finance';
import { sessionQuery } from '@/entities/session';
import { familyWorks, formatWorkDate, teacherWorks } from '@/entities/work';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { useReadNotifications } from '../model/read-notifications';
import styles from './notifications.module.css';

export function Notifications() {
  const [opened, setOpened] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const { data: account } = useQuery(sessionQuery);
  const role = account?.role;
  const hour = 3_600_000;
  const from = Math.floor(now / hour) * hour;
  const calendar = useQuery({ ...calendarQuery(new Date(from), new Date(from + 2 * hour)), refetchInterval: 60_000 });
  const works = useQuery({ ...teacherWorks, enabled: role === 'TUTOR', refetchInterval: 60_000 });
  const family = useQuery({ ...familyWorks, enabled: role === 'STUDENT' || role === 'PARENT', refetchInterval: 60_000 });
  const finance = useQuery({ ...financeQuery(), enabled: role === 'TUTOR' || role === 'PARENT', refetchInterval: 60_000 });
  const readIds = useReadNotifications((state) => state.readIds);
  const markRead = useReadNotifications((state) => state.markRead);
  const notifications = [
    ...(calendar.data ?? []).filter(({ date }) => Date.parse(date) >= now && Date.parse(date) <= now + hour)
      .map((occurrence) => ({
        id: occurrence.key + '@' + occurrence.date, title: 'Скоро занятие',
        description: occurrence.lesson.title + ' · ' + formatWorkDate(occurrence.date, account?.utcOffsetMinutes),
        to: role === 'STUDENT' ? '/student/schedule' : role === 'PARENT' ? '/parent/schedule' : occurrenceLink(occurrence),
      })),
    ...(works.data ?? []).filter(({ submittedAt, reviewedAt }) => submittedAt && !reviewedAt).slice(0, 10)
      .map((item) => ({ id: item.id, title: 'Сдана работа', description: item.student + ' · ' + item.title,
        to: '/assignments?' + new URLSearchParams({ item: item.id }) })),
    ...(family.data?.works ?? []).filter(({ reviewedAt, submittedAt, expired }) => reviewedAt || (!submittedAt && !expired)).slice(0, 10)
      .map((item) => ({ id: item.id + (item.reviewedAt ?? '@issued'), title: item.reviewedAt ? 'Работа проверена' : 'Новая работа',
        description: item.title, to: role === 'STUDENT' ? '/student/work/' + item.id : '/parent' })),
    ...(finance.data?.rows ?? []).filter(({ paidAt, reportedAt }) => role === 'TUTOR' ? reportedAt : paidAt).slice(-6).reverse()
      .map((item) => ({ id: item.id + '@' + (item.reportedAt ?? item.paidAt) + '@' + item.version,
        title: role === 'TUTOR' ? 'Сообщили о переводе' : 'Перевод подтверждён',
        description: role === 'TUTOR' ? item.student + ' · ' + item.title : item.title + ' · ' + formatMoney(item.paidKopecks ?? 0),
        to: role === 'TUTOR' ? '/finances' : '/parent/finances' })),
  ];
  const keyFor = (id: string) => (account?.id ?? '') + '@' + id;
  const unreadIds = notifications.map(({ id }) => keyFor(id)).filter((id) => !readIds.includes(id));
  const hasError = calendar.isError || works.isError || family.isError || finance.isError;

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" offset={10}
      width={320} shadow="md" trapFocus>
      <Popover.Target>
        <UnstyledButton
          className={styles.trigger}
          data-empty={unreadIds.length === 0 || undefined}
          aria-label={unreadIds.length ? `Уведомления: непрочитанных ${unreadIds.length}` : 'Уведомления'}
          onClick={() => setOpened(!opened)}>
          <AssetIcon name="notifications" />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown className={styles.dropdown}>
        <Stack gap={8}>
          <Group justify="space-between" gap={4}>
            <Text fw={500}>Уведомления</Text>
            <Button size="compact-xs" h="auto" px={4} variant="subtle" disabled={!unreadIds.length}
              onClick={() => markRead(unreadIds)}>Прочитать все</Button>
          </Group>
          {hasError && <Text c="red" size="xs">Часть уведомлений не загрузилась.</Text>}
          {!notifications.length && !hasError && <Text c="dimmed" size="sm">Нет новых уведомлений.</Text>}
          {notifications.map(({ id, title, description, to }) => (
            <UnstyledButton key={id} component={Link} to={to} className={styles.item}
              onClick={() => { markRead([keyFor(id)]); setOpened(false); }}>
              <Group gap={8} wrap="nowrap">
                {!readIds.includes(keyFor(id)) && <Box className={styles.dot} aria-label="Непрочитанное" />}
                <Text fw={500} size="sm">{title}</Text>
              </Group>
              <Text c="dimmed" size="xs">{description}</Text>
            </UnstyledButton>
          ))}
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
