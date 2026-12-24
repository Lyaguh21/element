import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Modal,
  Alert,
  Box,
  Button,
  Divider,
  Group,
  Paper,
  ScrollArea,
  SegmentedControl,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import ruLocale from "@fullcalendar/core/locales/ru";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { sessionQuery } from "@/entities/session";
import { calendarQuery, useCalendarChanges } from "@/entities/calendar";
import { financeRangeQuery } from "@/entities/finance";
import { useDirectoryQuery } from "@/entities/student-directory";
import type { CalendarOccurrence } from "@/entities/calendar";
import {
  absoluteTime,
  moscowOffset,
  wallTime,
} from "@/shared/config/time-zone";
import { addDays, dayKey, weekStart } from "../model/calendar-dates";
import { CalendarSidebar } from "./calendar-sidebar";
import { LessonForm } from "./lesson-form";
import { LessonPreview } from "./lesson-preview";
import { StudentScheduleDialog } from "./student-schedule-dialog";
import { IconPackage } from "@tabler/icons-react";
import styles from "./schedule.module.css";

const plugins = [dayGridPlugin, timeGridPlugin, interactionPlugin];
const dayFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const monthFormat = new Intl.DateTimeFormat("ru-RU", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const weekdayFormat = new Intl.DateTimeFormat("ru-RU", {
  weekday: "short",
  timeZone: "UTC",
});

export function SchedulePage() {
  const notify = useActionNotification();
  const calendar = useRef<FullCalendar>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const { data: account } = useQuery(sessionQuery);
  const offset = account?.utcOffsetMinutes ?? moscowOffset;
  const [params, setParams] = useSearchParams();
  const [date, setDate] = useState(() => {
    const requested = new Date(params.get("date") ?? "");
    return wallTime(
      Number.isFinite(requested.getTime()) ? requested : new Date(),
      offset,
    );
  });
  const [view, setView] = useState(() =>
    window.matchMedia("(max-width: 640px)").matches
      ? "timeGridDay"
      : "timeGridWeek",
  );
  const [range, setRange] = useState(() => ({
    start: weekStart(date),
    end: addDays(weekStart(date), 7),
  }));
  const [creating, setCreating] = useState<{ date: Date; duration?: number }>();
  const [editing, setEditing] = useState<CalendarOccurrence>();
  const [preview, setPreview] = useState<string>();
  const [studentSchedule, setStudentSchedule] = useState<string | null>();
  const { save } = useCalendarChanges();
  const result = useQuery(
    calendarQuery(
      absoluteTime(range.start, offset),
      absoluteTime(range.end, offset),
    ),
  );
  const readonly = account?.role !== "TUTOR";
  const finance = useQuery({
    ...financeRangeQuery(
      absoluteTime(range.start, offset),
      absoluteTime(range.end, offset),
    ),
    enabled: !readonly,
  });
  const { data: directory } = useDirectoryQuery(!readonly);
  const occurrences = result.data ?? [];
  const chosen = occurrences.find((o) => o.key === preview);
  const week = weekStart(date);
  const weekFrom = absoluteTime(week, offset);
  const weekUntil = absoluteTime(addDays(week, 7), offset);
  const weekResult = useQuery(calendarQuery(weekFrom, weekUntil));
  const focusId = params.get("item");

  useEffect(() => {
    if (view === "dayGridMonth") return;
    const scroller = viewport.current;
    const slot = scroller?.querySelector('[data-time="14:00:00"]');
    const header = scroller?.querySelector(".fc-scrollgrid-section-header");
    if (scroller && slot && header) {
      scroller.scrollTop +=
        slot.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top -
        header.getBoundingClientRect().height;
    }
  }, [view]);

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

  const periodLabel =
    view === "dayGridMonth"
      ? monthFormat.format(date).replace(/ г\.$/, "")
      : view === "timeGridDay"
        ? `${dayFormat.format(date)} ${date.getUTCFullYear()}`
        : `${dayFormat.format(week)} – ${dayFormat.format(addDays(week, 6))} ${addDays(week, 6).getUTCFullYear()}`;

  return (
    <Stack className={styles.page} gap={20}>
      <Group justify="space-between">
        <Title order={1}>Расписание</Title>
        {!readonly && (
          <Group>
          <Button variant="light" leftSection={<IconPackage size={18} />} onClick={() => setStudentSchedule(null)}>
            Занятия и пакеты
          </Button>
          <Button
            onClick={() =>
              setCreating({
                date: absoluteTime(new Date(`${dayKey(date)}T18:00Z`), offset),
              })
            }
          >
            Добавить занятие +
          </Button>
          </Group>
        )}
      </Group>
      <Box className={styles.layout}>
        <Paper className={styles.calendarPanel} p={16} miw={0}>
          <Stack gap={12} h="100%">
            <Group justify="space-between" gap={8}>
              <Group gap={6}>
                <ActionIcon
                  className={styles.secondary}
                  variant="subtle"
                  size={34}
                  radius="md"
                  aria-label="Предыдущий период"
                  onClick={() => step(-1)}
                >
                  <AssetIcon name="chevron-left" />
                </ActionIcon>
                <ActionIcon
                  className={styles.secondary}
                  variant="subtle"
                  size={34}
                  radius="md"
                  aria-label="Следующий период"
                  onClick={() => step(1)}
                >
                  <AssetIcon name="chevron-right" />
                </ActionIcon>
                <Button
                  variant="subtle"
                  h={34}
                  radius="md"
                  className={styles.secondary}
                  onClick={() => navigate(wallTime(new Date(), offset))}
                >
                  Сегодня
                </Button>
                <Text size="sm" fw={500}>
                  {periodLabel}
                </Text>
              </Group>
              <SegmentedControl
                aria-label="Вид календаря"
                value={view}
                onChange={(value) => {
                  calendar.current?.getApi().changeView(value, date);
                  setView(value);
                }}
                data={[
                  { value: "dayGridMonth", label: "Месяц" },
                  { value: "timeGridWeek", label: "Неделя" },
                  { value: "timeGridDay", label: "День" },
                ]}
                classNames={{
                  indicator: styles.highlight,
                  root: styles.secondary,
                }}
              />
            </Group>
            {result.error && (
              <Alert color="red" role="alert">
                {result.error.message}
                <Button
                  mt={8}
                  variant="light"
                  onClick={() => {
                    void result.refetch();
                  }}
                >
                  Повторить
                </Button>
              </Alert>
            )}
            <ScrollArea
              className={styles.calendarViewport}
              viewportRef={viewport}
              type="auto"
              scrollbarSize={10}
              classNames={{ thumb: styles.scrollThumb }}
              aria-label="Сетка расписания"
            >
              <Box className={styles.calendar} data-view={view}>
                <FullCalendar
                  ref={calendar}
                  plugins={plugins}
                  locale={ruLocale}
                  timeZone="UTC"
                  initialView={view}
                  initialDate={date}
                  firstDay={1}
                  headerToolbar={false}
                  allDaySlot={false}
                  eventInteractive
                  slotDuration="00:30:00"
                  slotLabelInterval="00:30:00"
                  snapDuration="00:15:00"
                  height="auto"
                  stickyHeaderDates
                  dayMaxEvents={3}
                  selectable={!readonly && view !== "dayGridMonth"}
                  unselectAuto={false}
                  editable={
                    !readonly && !save.isPending && view !== "dayGridMonth"
                  }
                  eventDurationEditable={false}
                  selectAllow={({ start, end }) => {
                    const minutes = (end.getTime() - start.getTime()) / 60_000;
                    return (
                      minutes <= 360 &&
                      dayKey(start) === dayKey(new Date(end.getTime() - 1))
                    );
                  }}
                  select={({ start, end }) => {
                    setPreview(undefined);
                    setCreating({
                      date: absoluteTime(start, offset),
                      duration: (end.getTime() - start.getTime()) / 60_000,
                    });
                  }}
                  eventDragStart={() => setPreview(undefined)}
                  eventDrop={({ event, revert }) => {
                    const item = occurrences.find(
                      ({ key }) => key === event.id,
                    );
                    if (
                      !item ||
                      !event.start ||
                      event.allDay ||
                      Date.parse(item.date) <= Date.now() ||
                      absoluteTime(event.start, offset).getTime() <= Date.now()
                    ) {
                      revert();
                      return;
                    }
                    const { lesson, originalAt, series } = item;
                    save.mutate(
                      {
                        ...lesson,
                        start: absoluteTime(event.start, offset).toISOString(),
                        weekly: false,
                        originalAt: series ? originalAt : undefined,
                      },
                      {
                        onSuccess: () => notify("Занятие перенесено"),
                        onError: (error) => {
                          revert();
                          notify(error.message, "error");
                        },
                      },
                    );
                  }}
                  slotLabelFormat={{
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  }}
                  dayHeaderClassNames={({ date: column }) =>
                    dayKey(column) === dayKey(date) ? [styles.selectedDay] : []
                  }
                  dayCellClassNames={({ date: column }) =>
                    dayKey(column) === dayKey(date) ? [styles.selectedDay] : []
                  }
                  dayHeaderContent={({ date: column, text }) =>
                    view === "dayGridMonth" ? (
                      text
                    ) : (
                      <Stack gap={2} align="center">
                        <Text c="dimmed" fz={11} fw={500} tt="uppercase">
                          {weekdayFormat.format(column)}
                        </Text>
                        <Text className={styles.dayNumber} fw={600} fz={20}>
                          {String(column.getUTCDate()).padStart(2, "0")}
                        </Text>
                      </Stack>
                    )
                  }
                  datesSet={({ start, end }) => setRange({ start, end })}
                  dateClick={({ date: start, allDay }) => {
                    if (!readonly && allDay)
                      setCreating({
                        date: absoluteTime(
                          new Date(`${dayKey(start)}T18:00Z`),
                          offset,
                        ),
                      });
                  }}
                  events={occurrences.map(({ key, lesson, date }) => ({
                    id: key,
                    title: readonly
                      ? lesson.title || "Занятие"
                      : ((lesson.kind === "group"
                          ? directory?.groups
                          : directory?.students
                        )?.find(({ id }) => id === lesson.recipient)?.name ??
                        (lesson.kind === "trial"
                          ? "Пробное занятие"
                          : "Занятие")),
                    start: wallTime(new Date(date), offset),
                    end: wallTime(
                      new Date(Date.parse(date) + lesson.duration * 60_000),
                      offset,
                    ),
                    classNames: [
                      styles.event,
                      ...(lesson.kind === "group" ? [styles.groupEvent] : []),
                      ...(focusId === key || focusId === lesson.id
                        ? [styles.activeEvent]
                        : []),
                    ],
                  }))}
                  eventContent={({ event }) => {
                    const item = occurrences.find(
                      ({ key }) => key === event.id,
                    );
                    if (!item) return event.title;
                    if (readonly)
                      return (
                        <Stack gap={2} p={6} c="ink">
                          <Text size="xs">
                            {event.start?.toISOString().slice(11, 16)}–
                            {event.end?.toISOString().slice(11, 16)}
                          </Text>
                          <Text size="xs" fw={600} lineClamp={3}>
                            {event.title}
                          </Text>
                        </Stack>
                      );
                    const rows =
                      finance.data?.rows.filter(
                        (row) =>
                          row.lessonId === item.lesson.id &&
                          Date.parse(row.originalAt) ===
                            Date.parse(item.originalAt),
                      ) ?? [];
                    const group =
                      item.lesson.kind === "group"
                        ? directory?.groups.find(
                            ({ id }) => id === item.lesson.recipient,
                          )
                        : undefined;
                    const student =
                      item.lesson.kind === "student"
                        ? directory?.students.find(
                            ({ id }) => id === item.lesson.recipient,
                          )
                        : undefined;
                    const members = group
                      ? (directory?.students.filter(
                          ({ id, archived }) =>
                            !archived && group.memberIds.includes(id),
                        ) ?? [])
                      : [];
                    return (
                      <LessonPreview
                        key={item.key}
                        item={item}
                        rows={rows}
                        compact={view === "dayGridMonth"}
                        recipient={group?.name ?? student?.name}
                        members={members}
                        price={student?.price}
                        ready={finance.isSuccess}
                        offset={offset}
                        opened={preview === item.key && !creating && !editing}
                        onOpen={() => setPreview(item.key)}
                        onClose={() =>
                          setPreview((open) =>
                            open === item.key ? undefined : open,
                          )
                        }
                        onEdit={() => setEditing(item)}
                        onStudent={(id) => {
                          if (directory?.students.some((student) => student.id === id && !student.archived)) {
                            setStudentSchedule(id);
                          }
                        }}
                        activeStudent={!!student && !student.archived}
                      />
                    );
                  }}
                  eventClick={({ event }) => {
                    const item = occurrences.find(
                      ({ key }) => key === event.id,
                    );
                    if (item) setPreview(item.key);
                  }}
                />
              </Box>
            </ScrollArea>
            <Divider />
            <Group justify="space-between" gap={10}>
              <Text size="sm" fw={500}>
                Занятий за неделю: {weekResult.data?.length ?? "—"}
              </Text>
              <Group gap={12} c="dimmed">
                <Group gap={4}>
                  <Box className={styles.groupLegend} />
                  <Text size="xs">Группа</Text>
                </Group>
                <Group gap={4}>
                  <Box className={styles.studentLegend} />
                  <Text size="xs">Индивидуально</Text>
                </Group>
              </Group>
            </Group>
          </Stack>
        </Paper>
        <CalendarSidebar
          selected={date}
          today={wallTime(new Date(), offset)}
          onSelect={navigate}
        />
      </Box>
      {!readonly && studentSchedule !== undefined && (
        <StudentScheduleDialog
          students={directory?.students.filter(({ archived }) => !archived) ?? []}
          initialId={studentSchedule}
          onClose={() => setStudentSchedule(undefined)}
        />
      )}
      {readonly && chosen && (
        <Modal
          opened
          centered
          radius="xl"
          title={chosen.lesson.title || "Занятие"}
          onClose={() => setPreview(undefined)}
        >
          <Stack>
            <Text>
              {chosen.lesson.kind === "group" ? "Групповое" : "Индивидуальное"}{" "}
              занятие
            </Text>
            <Text>
              {wallTime(new Date(chosen.date), offset).toLocaleString("ru-RU", {
                dateStyle: "long",
                timeStyle: "short",
                timeZone: "UTC",
              })}{" "}
              · {chosen.lesson.duration} мин
            </Text>
          </Stack>
        </Modal>
      )}
      {!readonly && (creating || editing) && (
        <LessonForm
          date={editing ? new Date(editing.date) : creating!.date}
          selectedDuration={creating?.duration}
          current={editing}
          onClose={() => {
            setCreating(undefined);
            setEditing(undefined);
            calendar.current?.getApi().unselect();
            if (focusId) setParams({});
          }}
        />
      )}
    </Stack>
  );
}
