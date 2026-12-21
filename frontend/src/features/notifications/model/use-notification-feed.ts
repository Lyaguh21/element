import { workTitle } from "@/entities/work/model/student-course";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  lessonKindLabel,
  calendarQuery,
  occurrenceLink,
} from "@/entities/calendar";
import { financeQuery, formatMoney } from "@/entities/finance";
import { sessionQuery } from "@/entities/session";
import { familyWorks, formatWorkDate, teacherWorks } from "@/entities/work";
import { moscowOffset } from "@/shared/config/time-zone";
import { useReadNotifications, type Notice } from "./read-notifications";

const empty: Notice[] = [];
const hour = 3_600_000;
const refresh = 60_000;

export function useNotificationFeed() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), refresh);
    return () => window.clearInterval(timer);
  }, []);

  const { data: account } = useQuery(sessionQuery);
  const role = account?.role;
  const accountId = account?.id;
  const offset = account?.utcOffsetMinutes;
  const from = Math.floor(now / hour) * hour;
  const calendar = useQuery({
    ...calendarQuery(new Date(from), new Date(from + 2 * hour)),
    enabled: !!role && role !== "PARENT",
    refetchInterval: refresh,
  });
  const works = useQuery({
    ...teacherWorks,
    enabled: role === "TUTOR",
    refetchInterval: refresh,
  });
  const family = useQuery({
    ...familyWorks,
    enabled: role === "STUDENT",
    refetchInterval: refresh,
  });
  const finance = useQuery({
    ...financeQuery(),
    enabled: role === "TUTOR" || role === "PARENT",
    refetchInterval: refresh,
  });
  const history = useReadNotifications((state) =>
    accountId ? (state.history[accountId] ?? empty) : empty,
  );
  const readIds = useReadNotifications((state) => state.readIds);
  const markRead = useReadNotifications((state) => state.markRead);
  const remember = useReadNotifications((state) => state.remember);

  const current = useMemo<Notice[]>(
    () => [
      ...(role === "PARENT" ? [] : (calendar.data ?? []))
        .filter(
          ({ date }) =>
            Date.parse(date) >= now && Date.parse(date) <= now + hour,
        )
        .map(
          (occurrence): Notice => ({
            id: occurrence.key + "@" + occurrence.date,
            title: "Скоро занятие",
            date: new Date(Date.parse(occurrence.date) - hour).toISOString(),
            kind: "calendar",
            description:
              lessonKindLabel(occurrence.lesson.kind) +
              " · " +
              formatWorkDate(occurrence.date, offset),
            to:
              role === "STUDENT"
                ? "/student/schedule"
                : role === "PARENT"
                  ? "/parent/schedule"
                  : occurrenceLink(occurrence),
          }),
        ),
      ...(role === "TUTOR" ? (works.data ?? []) : []).flatMap(
        (item): Notice[] =>
          item.submittedAt
            ? [
                {
                  id: item.id,
                  title: item.durationMinutes ? "Пробник сдан" : "ДЗ сдано",
                  kind: "work",
                  date: item.submittedAt,
                  description: item.student + " · " + workTitle(item),
                  to: "/assignments?" + new URLSearchParams({ item: item.id }),
                },
              ]
            : [],
      ),
      ...(role === "STUDENT" ? (family.data?.works ?? []) : []).flatMap(
        (item): Notice[] => {
          const to =
            role === "STUDENT" ? "/student/work/" + item.id : "/parent";
          const assigned: Notice = {
            id: item.id + "@issued",
            title:
              item.purpose === "CORRECTION" ? "Выдана РНО" : "Новая работа",
            kind: "work",
            date: item.createdAt,
            description: workTitle(item, family.data),
            to,
          };
          return item.reviewedAt
            ? [
                assigned,
                {
                  ...assigned,
                  id: item.id + item.reviewedAt,
                  date: item.reviewedAt,
                  title: "Работа проверена",
                },
              ]
            : [assigned];
        },
      ),
      ...(role === "TUTOR" || role === "PARENT"
        ? (finance.data?.rows ?? [])
        : []
      ).flatMap((item): Notice[] => {
        const rows: Notice[] = [];
        if (role === "TUTOR" && item.reportedAt)
          rows.push({
            id: item.id + "@" + item.reportedAt + "@" + item.version,
            title: "Сообщили о переводе",
            kind: "payment",
            date: item.reportedAt,
            description: item.student + " · " + lessonKindLabel(item.kind),
            to: "/finances",
          });
        if (item.paidAt)
          rows.push({
            id:
              role === "TUTOR"
                ? item.id + "@paid@" + item.paidAt
                : item.id + "@" + item.paidAt + "@" + item.version,
            title: role === "TUTOR" ? "Оплата записана" : "Перевод подтверждён",
            kind: "payment",
            date: item.paidAt,
            description:
              (role === "TUTOR" ? item.student : lessonKindLabel(item.kind)) +
              " · " +
              formatMoney(item.paidKopecks ?? 0),
            to: role === "TUTOR" ? "/finances" : "/parent/finances",
          });
        return rows;
      }),
    ],
    [
      calendar.data,
      finance.data?.rows,
      family.data?.works,
      now,
      offset,
      role,
      works.data,
    ],
  );

  useEffect(() => {
    if (accountId && current.length) remember(accountId, current);
  }, [accountId, current, remember]);

  const combined = new Map(
    [...history, ...current].map((notice) => [notice.id, notice]),
  );
  const read = new Set(readIds);
  const keyFor = (id: string) => accountId + "@" + id;
  const notices = [...combined.values()]
    .filter((notice) => role !== "PARENT" || notice.kind === "payment")
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .map((notice) => ({ ...notice, read: read.has(keyFor(notice.id)) }));
  const unread = notices.filter((notice) => !notice.read);
  return {
    notices,
    unread,
    role,
    now,
    offset: offset ?? moscowOffset,
    hasError:
      calendar.isError || works.isError || family.isError || finance.isError,
    pending:
      !!role &&
      ((role === "PARENT" ? finance.isPending : calendar.isPending) ||
        (role === "TUTOR" && works.isPending) ||
        (role === "STUDENT" && family.isPending)),
    markOne: (id: string) => {
      if (accountId) markRead([keyFor(id)]);
    },
    markAll: () => {
      if (accountId && unread.length)
        markRead(unread.map(({ id }) => keyFor(id)));
    },
  };
}
