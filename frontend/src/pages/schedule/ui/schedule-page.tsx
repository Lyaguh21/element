import { ActionIcon, Box, Button, Divider, Group, Paper, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import ruLocale from '@fullcalendar/core/locales/ru';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { addDays, dayKey, weekStart } from '../model/calendar-dates';
import { lessonsInRange, useLessons } from '../model/lessons';
import type { Occurrence } from '../model/lessons';
import { CalendarSidebar } from './calendar-sidebar';
import { LessonForm } from './lesson-form';
import styles from './schedule.module.css';

const plugins = [dayGridPlugin, timeGridPlugin, interactionPlugin];
const demoDate = new Date(2026, 11, 4);
const dayFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });

export function SchedulePage() {
  const calendar = useRef<FullCalendar>(null);
  const { lessons, exceptions } = useLessons();
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(demoDate);
  const [view, setView] = useState('timeGridWeek');
  const [range, setRange] = useState({ start: weekStart(demoDate), end: addDays(weekStart(demoDate), 7) });
  const [creating, setCreating] = useState<Date>();
  const [editing, setEditing] = useState<Occurrence>();
  const occurrences = lessonsInRange(lessons, exceptions, range.start, range.end);
  const week = weekStart(date);
  const weekLessons = lessonsInRange(lessons, exceptions, week, addDays(week, 7));
  const focusId = params.get('item');

  useEffect(() => {
    const lesson = lessons.find(({ id }) => id === focusId);
    if (!lesson) return;
    const date = new Date(lesson.start);
    setDate(date);
    calendar.current?.getApi().gotoDate(date);
  }, [focusId, lessons]);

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
    : view === 'timeGridDay' ? `${dayFormat.format(date)} ${date.getFullYear()}`
      : `${dayFormat.format(week)} – ${dayFormat.format(addDays(week, 6))} ${addDays(week, 6).getFullYear()}`;

  return <Stack gap={20}>
    <Group justify="space-between">
      <Title order={1}>Расписание</Title>
      <Button onClick={() => setCreating(new Date(`${dayKey(date)}T18:00`))}>Добавить занятие +</Button>
    </Group>
    <Box className={styles.layout}>
      <Paper className={styles.surface} p={16} miw={0}>
        <Stack gap={12}>
          <Group justify="space-between" gap={8}>
            <Group gap={6}>
              <ActionIcon className={styles.secondary} variant="subtle" size={36} aria-label="Предыдущий период" onClick={() => step(-1)}><AssetIcon name="chevron-left" /></ActionIcon>
              <ActionIcon className={styles.secondary} variant="subtle" size={36} aria-label="Следующий период" onClick={() => step(1)}><AssetIcon name="chevron-right" /></ActionIcon>
              <Button variant="subtle" className={styles.secondary} onClick={() => navigate(new Date())}>Сегодня</Button>
              <Box className={styles.dateJump}>
                <Text size="sm" fw={500}>{periodLabel}</Text>
                <AssetIcon name="chevron-down" />
                <TextInput aria-label="Перейти к дате" type="date" value={dayKey(date)} onClick={(event) => {
                  try { event.currentTarget.showPicker(); } catch { /* native control remains available */ }
                }} onChange={(event) => {
                  if (event.currentTarget.value) navigate(new Date(`${event.currentTarget.value}T12:00`));
                }} />
              </Box>
            </Group>
            <SegmentedControl aria-label="Вид календаря" value={view} onChange={(value) => {
              calendar.current?.getApi().changeView(value, date);
              setView(value);
            }} data={[{ value: 'dayGridMonth', label: 'Месяц' }, { value: 'timeGridWeek', label: 'Неделя' }, { value: 'timeGridDay', label: 'День' }]}
              classNames={{ indicator: styles.highlight, root: styles.secondary }} />
          </Group>
          <Box className={styles.calendarViewport}>
            <Box className={styles.calendar} data-view={view}>
              <FullCalendar ref={calendar} plugins={plugins} locale={ruLocale} initialView="timeGridWeek" initialDate={demoDate}
                firstDay={1} headerToolbar={false} allDaySlot={false} eventInteractive slotDuration="01:00:00" snapDuration="00:15:00"
                scrollTime="14:00:00" scrollTimeReset={false} height={772} dayMaxEvents={3}
                slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
                dayHeaderClassNames={({ date: column }) => dayKey(column) === dayKey(date) ? [styles.selectedDay] : []
                } dayCellClassNames={({ date: column }) => dayKey(column) === dayKey(date) ? [styles.selectedDay] : []}
                dayHeaderContent={({ date: column, text }) => view === 'dayGridMonth' ? text : <Stack gap={2} align="center">
                  <Text c="dimmed" fz={11} fw={500} tt="uppercase">{new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(column)}</Text>
                  <Text className={styles.dayNumber} fw={600} fz={20}>{String(column.getDate()).padStart(2, '0')}</Text>
                </Stack>}
                datesSet={({ start, end }) => setRange({ start, end })}
                dateClick={({ date: start, allDay }) => setCreating(allDay ? new Date(`${dayKey(start)}T18:00`) : start)}
                events={occurrences.map(({ key, lesson, date }) => ({
                  id: key, title: lesson.title, start: date,
                  end: new Date(date.getTime() + lesson.duration * 60_000),
                  classNames: [styles.event, ...(lesson.kind === 'group' ? [styles.groupEvent] : []),
                    ...((focusId === lesson.id || lesson.id === 'fixture-12') ? [styles.activeEvent] : [])],
                  extendedProps: { lesson },
                }))}
                eventContent={({ event, timeText }) => {
                  const { lesson } = event.extendedProps as { lesson: Occurrence['lesson'] };
                  const paid = lesson.received >= lesson.charge && lesson.charge > 0;
                  const partial = !paid && lesson.received > 0;
                  return <Stack className={styles.eventContent} gap={2}>
                    {!event.allDay && <Text fz={11} lh={1.2} c="dimmed" className={styles.eventTime}>{timeText.replace(/\s*-\s*/, "–")}</Text>}
                    <Text fz={12} lh={1.2} fw={500} lineClamp={2}>{event.title}</Text>
                    <Group gap={4} mt="auto" aria-label={paid ? 'Оплачено' : partial ? 'Оплачено частично' : 'Не оплачено'}>
                      <AssetIcon name={paid ? 'lesson-paid' : 'student-unpaid'} />
                      {partial && <Text fz={11}>{Math.round(lesson.received / lesson.charge * 100)}%</Text>}
                    </Group>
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
            <Text size="sm" fw={500}>Занятий за неделю: {weekLessons.length}</Text>
            <Group gap={12} c="dimmed">
              <Group gap={4}><Box className={styles.groupLegend} /><Text size="xs">Группа</Text></Group>
              <Group gap={4}><Box className={styles.studentLegend} /><Text size="xs">Индивидуально</Text></Group>
              <Group gap={4}><AssetIcon name="lesson-paid" /><Text size="xs">Оплачено</Text></Group>
              <Group gap={4}><AssetIcon name="student-unpaid" /><Text size="xs">Не оплачено</Text></Group>
            </Group>
          </Group>
        </Stack>
      </Paper>
      <CalendarSidebar selected={date} onSelect={navigate} lessons={weekLessons} />
    </Box>
    {(creating || editing) && <LessonForm date={editing?.date ?? creating!} current={editing} onClose={() => {
      setCreating(undefined); setEditing(undefined);
      if (focusId) setParams({});
    }} />}
  </Stack>;
}
