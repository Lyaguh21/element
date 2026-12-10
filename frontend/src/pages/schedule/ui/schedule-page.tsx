import { ActionIcon, Alert, Box, Button, Divider, Group, Paper, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import ruLocale from '@fullcalendar/core/locales/ru';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { sessionQuery } from '@/entities/session';
import { calendarQuery } from '@/entities/calendar';
import type { CalendarOccurrence } from '@/entities/calendar';
import { absoluteTime, moscowOffset, utcOffsetLabel, wallTime } from '@/shared/config/time-zone';
import { addDays, dayKey, weekStart } from '../model/calendar-dates';
import { CalendarSidebar } from './calendar-sidebar';
import { LessonForm } from './lesson-form';
import styles from './schedule.module.css';

const plugins = [dayGridPlugin, timeGridPlugin, interactionPlugin];
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekdayFormat = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' });

export function SchedulePage() {
  const calendar = useRef<FullCalendar>(null);
  const { data: account } = useQuery(sessionQuery);
  const offset = account?.utcOffsetMinutes ?? moscowOffset;
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(() => {
    const requested = new Date(params.get('date') ?? '');
    return wallTime(Number.isFinite(requested.getTime()) ? requested : new Date(), offset);
  });
  const [view, setView] = useState('timeGridWeek');
  const [range, setRange] = useState(() => ({ start: weekStart(date), end: addDays(weekStart(date), 7) }));
  const [creating, setCreating] = useState<Date>();
  const [editing, setEditing] = useState<CalendarOccurrence>();
  const result = useQuery(calendarQuery(absoluteTime(range.start, offset), absoluteTime(range.end, offset)));
  const occurrences = result.data ?? [];
  const week = weekStart(date);
  const weekFrom = absoluteTime(week, offset);
  const weekUntil = absoluteTime(addDays(week, 7), offset);
  const weekResult = useQuery(calendarQuery(weekFrom, weekUntil));
  const focusId = params.get('item');

  function navigate(date: Date) {
    setDate(date);
    calendar.current?.getApi().gotoDate(date);
  }

  function step(direction: number) {
    const api = calendar.current?.getApi();
    if (!api) return;
    if (direction < 0) api.prev();
    else api.next();
    setDate(api.getDate());
  }

  const periodLabel = view === 'dayGridMonth'
    ? monthFormat.format(date).replace(/ г\.$/, '')
    : view === 'timeGridDay' ? `${dayFormat.format(date)} ${date.getUTCFullYear()}`
      : `${dayFormat.format(week)} – ${dayFormat.format(addDays(week, 6))} ${addDays(week, 6).getUTCFullYear()}`;

  return <Stack gap={20}>
    <Group justify="space-between">
      <Stack gap={4}><Title order={1}>Расписание</Title><Text size="xs" c="dimmed">{utcOffsetLabel(offset)}</Text></Stack>
      <Button onClick={() => setCreating(new Date(`${dayKey(date)}T18:00+03:00`))}>Добавить занятие +</Button>
    </Group>
    <Box className={styles.layout}>
      <Paper className={styles.surface} p={16} miw={0}>
        <Stack gap={12}>
          <Group justify="space-between" gap={8}>
            <Group gap={6}>
              <ActionIcon className={styles.secondary} variant="subtle" size={36} aria-label="Предыдущий период" onClick={() => step(-1)}><AssetIcon name="chevron-left" /></ActionIcon>
              <ActionIcon className={styles.secondary} variant="subtle" size={36} aria-label="Следующий период" onClick={() => step(1)}><AssetIcon name="chevron-right" /></ActionIcon>
              <Button variant="subtle" className={styles.secondary} onClick={() => navigate(wallTime(new Date(), offset))}>Сегодня</Button>
              <Box className={styles.dateJump}>
                <Text size="sm" fw={500}>{periodLabel}</Text>
                <AssetIcon name="chevron-down" />
                <TextInput aria-label="Перейти к дате" type="date" value={dayKey(date)} onClick={(event) => {
                  try { event.currentTarget.showPicker(); } catch { /* native control remains available */ }
                }} onChange={(event) => {
                  if (event.currentTarget.value) navigate(new Date(`${event.currentTarget.value}T12:00Z`));
                }} />
              </Box>
            </Group>
            <SegmentedControl aria-label="Вид календаря" value={view} onChange={(value) => {
              calendar.current?.getApi().changeView(value, date);
              setView(value);
            }} data={[{ value: 'dayGridMonth', label: 'Месяц' }, { value: 'timeGridWeek', label: 'Неделя' }, { value: 'timeGridDay', label: 'День' }]}
              classNames={{ indicator: styles.highlight, root: styles.secondary }} />
          </Group>
          {result.error && <Alert color="red" role="alert">{result.error.message}
            <Button mt={8} variant="light" onClick={() => { void result.refetch(); }}>Повторить</Button></Alert>}
          <Box className={styles.calendarViewport}>
            <Box className={styles.calendar} data-view={view}>
              <FullCalendar ref={calendar} plugins={plugins} locale={ruLocale} timeZone="UTC" initialView="timeGridWeek" initialDate={date}
                firstDay={1} headerToolbar={false} allDaySlot={false} eventInteractive slotDuration="01:00:00" snapDuration="00:15:00"
                scrollTime="14:00:00" scrollTimeReset={false} height={772} dayMaxEvents={3}
                slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
                dayHeaderClassNames={({ date: column }) => dayKey(column) === dayKey(date) ? [styles.selectedDay] : []
                } dayCellClassNames={({ date: column }) => dayKey(column) === dayKey(date) ? [styles.selectedDay] : []}
                dayHeaderContent={({ date: column, text }) => view === 'dayGridMonth' ? text : <Stack gap={2} align="center">
                  <Text c="dimmed" fz={11} fw={500} tt="uppercase">{weekdayFormat.format(column)}</Text>
                  <Text className={styles.dayNumber} fw={600} fz={20}>{String(column.getUTCDate()).padStart(2, '0')}</Text>
                </Stack>}
                datesSet={({ start, end }) => setRange({ start, end })}
                dateClick={({ date: start, allDay }) => setCreating(allDay ? new Date(`${dayKey(start)}T18:00+03:00`) : absoluteTime(start, offset))}
                events={occurrences.map(({ key, lesson, date }) => ({
                  id: key, title: lesson.title, start: wallTime(new Date(date), offset),
                  end: wallTime(new Date(Date.parse(date) + lesson.duration * 60_000), offset),
                  classNames: [styles.event, ...(lesson.kind === 'group' ? [styles.groupEvent] : []),
                    ...(focusId === key || focusId === lesson.id ? [styles.activeEvent] : [])],
                }))}
                eventContent={({ event, timeText }) => {
                  return <Stack className={styles.eventContent} gap={2}>
                    {!event.allDay && <Text fz={11} lh={1.2} c="dimmed" className={styles.eventTime}>{timeText.replace(/\s*-\s*/, "–")}</Text>}
                    <Text fz={12} lh={1.2} fw={500} lineClamp={2}>{event.title}</Text>
                  </Stack>;
                }}
                eventClick={({ event }) => {
                  const item = occurrences.find(({ key }) => key === event.id);
                  if (item) setEditing(item);
                }}
              />
            </Box>
          </Box>
          <Divider />
          <Group justify="space-between" gap={10}>
            <Text size="sm" fw={500}>Занятий за неделю: {weekResult.data?.length ?? '—'}</Text>
            <Group gap={12} c="dimmed">
              <Group gap={4}><Box className={styles.groupLegend} /><Text size="xs">Группа</Text></Group>
              <Group gap={4}><Box className={styles.studentLegend} /><Text size="xs">Индивидуально</Text></Group>
            </Group>
          </Group>
        </Stack>
      </Paper>
      <CalendarSidebar selected={date} onSelect={navigate} />
    </Box>
    {(creating || editing) && <LessonForm date={editing ? new Date(editing.date) : creating!} current={editing} onClose={() => {
      setCreating(undefined); setEditing(undefined);
      if (focusId) setParams({});
    }} />}
  </Stack>;
}
