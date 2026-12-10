import { ActionIcon, Box, Group, Paper, SimpleGrid, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import { useState } from 'react';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { addDays, dayKey, weekStart } from '../model/calendar-dates';
import type { Occurrence } from '../model/lessons';
import styles from './schedule.module.css';

const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const dayLabel = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'full' });
const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function CalendarSidebar({ selected, onSelect, lessons }: {
  selected: Date; onSelect: (date: Date) => void; lessons: Occurrence[];
}) {
  const [monthOffset, setMonthOffset] = useState(0);
  const month = new Date(selected.getFullYear(), selected.getMonth() + monthOffset, 1);
  const first = weekStart(month);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const end = addDays(weekStart(last), 7);
  const days = [];
  for (let day = first; day < end; day = addDays(day, 1)) days.push(day);
  const paid = lessons.filter(({ lesson }) => lesson.charge > 0 && lesson.received >= lesson.charge).length;
  const plan = lessons.reduce((sum, { lesson }) => sum + lesson.charge, 0);
  const received = lessons.reduce((sum, { lesson }) => sum + lesson.received, 0);
  const debt = lessons.reduce((sum, { lesson }) => sum + Math.max(0, lesson.charge - lesson.received), 0);

  return <Stack gap={16}>
    <Paper className={styles.surface} p={16}>
      <Stack gap={12}>
        <Group justify="space-between" gap={4}>
          <Title order={2} className={styles.monthTitle}>{monthLabel.format(month).replace(/ г\.$/, '')}</Title>
          <Group gap={6}>
            <ActionIcon className={styles.secondary} variant="subtle" size={36} aria-label="Предыдущий месяц" onClick={() => setMonthOffset(monthOffset - 1)}><AssetIcon name="chevron-left" /></ActionIcon>
            <ActionIcon className={styles.secondary} variant="subtle" size={36} aria-label="Следующий месяц" onClick={() => setMonthOffset(monthOffset + 1)}><AssetIcon name="chevron-right" /></ActionIcon>
          </Group>
        </Group>
        <Box className={styles.miniGrid}>
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => <Text key={day} ta="center" c="dimmed" size="xs">{day}</Text>)}
          {days.map((day) => <UnstyledButton key={dayKey(day)} className={styles.miniDay}
            aria-label={dayLabel.format(day)} aria-pressed={dayKey(day) === dayKey(selected)}
            data-other={day.getMonth() !== month.getMonth() || undefined}
            data-week={dayKey(weekStart(day)) === dayKey(weekStart(selected)) || undefined}
            onClick={() => { setMonthOffset(0); onSelect(day); }}>{day.getDate()}</UnstyledButton>)}
        </Box>
      </Stack>
    </Paper>
    <Paper className={styles.surface} p={16}>
      <Stack gap={12}>
        <Title order={2}>Финансы за неделю</Title>
        <SimpleGrid cols={2} spacing={12}>
          {[['Поступило', `${money.format(received)} ₽`], ['План', `${money.format(plan)} ₽`], ['Долг', `${money.format(debt)} ₽`], ['Оплачено', `${paid} из ${lessons.length}`]].map(([label, value]) =>
            <Paper className={styles.secondary} key={label} p={12}>
              <Text size="xs" c="dimmed">{label}</Text>
              <Text fz={20} fw={600} c={label === 'Долг' && debt ? 'red.9' : undefined}>{value}</Text>
            </Paper>)}
        </SimpleGrid>
      </Stack>
    </Paper>
  </Stack>;
}
