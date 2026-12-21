import { workTitle } from "@/entities/work/model/student-course";
import { Alert, Box, Stack } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  lessonKindLabel,
  calendarQuery,
  occurrenceLink,
} from "@/entities/calendar";
import { financeQuery, formatMoney } from "@/entities/finance";
import { sessionQuery } from "@/entities/session";
import { useDirectoryQuery } from "@/entities/student-directory";
import { formatWorkDate, teacherWorks } from "@/entities/work";
import {
  absoluteTime,
  moscowOffset,
  wallTime,
} from "@/shared/config/time-zone";
import {
  InformationCard,
  NextLessonCard,
  ScheduleCard,
  WeekCard,
} from "./dashboard-cards";
import { weeklyWorks, type Week } from "../model/dashboard";
import styles from "./dashboard.module.css";

const dayMs = 86_400_000;
const clock = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
const day = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "UTC",
});
const lessonDate = new Intl.DateTimeFormat("ru-RU", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const participantsPlural = new Intl.PluralRules("ru-RU");

function participantCount(count: number) {
  return `${count} ${participantsPlural.select(count) === "few" ? "человека" : "человек"}`;
}

function startsIn(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const rest = minutes % 60;
  return (
    "Начнётся через " +
    [
      days && `${days} дн.`,
      hours && `${hours} ч`,
      !days && rest && `${rest} мин`,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

export function DashboardPage() {
  const { data: account } = useQuery(sessionQuery);
  const directory = useDirectoryQuery();
  const work = useQuery(teacherWorks);
  const finance = useQuery(financeQuery());
  const offset = account?.utcOffsetMinutes ?? moscowOffset;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const local = wallTime(new Date(now), offset);
  const today = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
  );
  const monday = today - ((local.getUTCDay() + 6) % 7) * dayMs;
  const weekStart = absoluteTime(new Date(monday), offset).getTime();
  const weekEnd = weekStart + dayMs * 7;
  const todayStart = absoluteTime(new Date(today), offset).getTime();
  const calendar = useQuery(
    calendarQuery(new Date(weekStart), new Date(weekEnd + dayMs * 7)),
  );
  const occurrences = calendar.data ?? [];
  const next = occurrences.find(({ date }) => Date.parse(date) > now);
  const nextGroup = directory.data?.groups.find(
    ({ id }) => id === next?.lesson.recipient,
  );
  const nextStudent = directory.data?.students.find(
    ({ id }) => id === next?.lesson.recipient,
  );
  const nextRecipient = nextGroup ?? nextStudent;
  const activeIds = new Set(
    directory.data?.students
      .filter(({ archived }) => !archived)
      .map(({ id }) => id),
  );
  const recipients = new Map<string, string>([
    ...(directory.data?.students ?? []).map(
      ({ id, name }): [string, string] => [id, name],
    ),
    ...(directory.data?.groups ?? []).map(({ id, name }): [string, string] => [
      id,
      name,
    ]),
  ]);
  const lessons = occurrences
    .filter(
      ({ date }) =>
        Date.parse(date) > now && Date.parse(date) < todayStart + dayMs,
    )
    .map(({ key, lesson, date }) => {
      const start = Date.parse(date);
      const end = start + lesson.duration * 60_000;
      const isNext = next?.key === key;
      return {
        id: key,
        title: recipients.get(lesson.recipient) ?? lessonKindLabel(lesson.kind),
        group: lessonKindLabel(lesson.kind),
        start: clock.format(wallTime(new Date(start), offset)),
        end: clock.format(wallTime(new Date(end), offset)),
        status: isNext ? "Следующее" : "Запланировано",
        next: isNext,
      };
    });
  const active = directory.data?.students.filter(
    ({ archived }) => !archived,
  ).length;
  const stats = work.data ? weeklyWorks(work.data, weekStart, weekEnd) : null;
  const week: Week = {
    period: day.format(monday) + " — " + day.format(monday + 6 * dayMs),
    metrics: [
      {
        label: "Активные ученики",
        value: active === undefined ? "—" : String(active),
      },
      {
        label: "Занятий",
        value: calendar.data
          ? String(
              occurrences.filter(({ date }) => Date.parse(date) < weekEnd)
                .length,
            )
          : "—",
      },
      {
        label: "Выдано работ",
        value: stats ? String(stats.issued) : "—",
      },
    ],
    progress: stats,
  };
  const awaitingReview = (work.data ?? [])
    .filter((item) => item.submittedAt && !item.reviewedAt)
    .sort((a, b) => Date.parse(a.submittedAt!) - Date.parse(b.submittedAt!))
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      title: workTitle(item),
      description:
        item.student + " · " + formatWorkDate(item.submittedAt!, offset),
      value: "Перейти",
      to: "/assignments?" + new URLSearchParams({ item: item.id }),
    }));
  const nextLesson = next
    ? {
        description: [
          nextRecipient?.name ?? lessonKindLabel(next.lesson.kind),
          nextRecipient?.subject,
          nextRecipient?.course,
          nextGroup
            ? participantCount(
                nextGroup.memberIds.filter((id) => activeIds.has(id)).length,
              )
            : nextStudent
              ? participantCount(1)
              : undefined,
        ]
          .filter(Boolean)
          .join(" · "),
        startsIn: [
          lessonDate.format(wallTime(new Date(next.date), offset)),
          Date.parse(next.date) - now < dayMs &&
            startsIn(Date.parse(next.date) - now),
        ]
          .filter(Boolean)
          .join(" · "),
        time:
          clock.format(wallTime(new Date(next.date), offset)) +
          "–" +
          clock.format(
            wallTime(
              new Date(Date.parse(next.date) + next.lesson.duration * 60_000),
              offset,
            ),
          ),
        to: occurrenceLink(next),
      }
    : null;
  const payments = (finance.data?.rows ?? [])
    .filter(({ paidAt }) => paidAt)
    .sort((left, right) => Date.parse(right.paidAt!) - Date.parse(left.paidAt!))
    .slice(0, 5)
    .map((row) => ({
      id: row.id,
      title: row.student,
      description: lessonKindLabel(row.kind),
      value: formatMoney(row.paidKopecks ?? 0),
      to: "/finances",
    }));

  return (
    <Stack className={styles.dashboard} gap={20}>
      {(directory.isError ||
        calendar.isError ||
        work.isError ||
        finance.isError) && (
        <Alert color="red" role="alert">
          Часть данных кабинета не загрузилась.
        </Alert>
      )}
      <Box className={styles.top}>
        <NextLessonCard lesson={nextLesson} pending={calendar.isPending} />
        <WeekCard week={week} />
      </Box>
      <Box className={styles.bottom}>
        <Stack gap={20}>
          <ScheduleCard lessons={lessons} pending={calendar.isPending} />
          <InformationCard
            title="Работы ожидают проверки"
            rows={awaitingReview}
            empty={
              work.isPending
                ? "Загружаем работы…"
                : "Нет работ, ожидающих проверки."
            }
          />
        </Stack>
        <InformationCard
          title="Последние оплаты"
          finances
          rows={payments}
          empty={
            finance.isPending
              ? "Загружаем оплаты…"
              : "За занятия этого месяца оплат пока нет."
          }
        />
      </Box>
    </Stack>
  );
}
