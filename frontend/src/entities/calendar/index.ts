export {
  calendarQuery,
  occurrenceLink,
  useCalendarChanges,
} from "./api/calendar";
export type { CalendarLesson, CalendarOccurrence } from "./api/calendar";

export function lessonKindLabel(kind: "student" | "group" | "trial") {
  if (kind === "group") return "Групповое занятие";
  if (kind === "trial") return "Пробное занятие";
  return "Индивидуальное занятие";
}
