import type { FamilyCourse, FamilySummary, WorkSummary } from "../api/work";

export function resumeLesson(course: FamilyCourse, user?: string) {
  let id: string | null = null;
  try {
    id = localStorage.getItem("lesson:" + user + ":" + course.id);
  } catch {}
  const index = course.lessons.findIndex((l) => l.id === id);
  return (
    course.lessons.slice(Math.max(index, 0)).find((l) => !l.done) ??
    course.lessons.find((l) => !l.done)
  );
}
export function rememberLesson(courseId: string, user: string, id: string) {
  try {
    localStorage.setItem("lesson:" + user + ":" + courseId, id);
  } catch {}
}
export function taskTitle(title: string, kind: string) {
  const clean = title
    .replace(
      /^(?:(?:\d+[.)]|(?:дз|домашнее задание|пробник|рно)(?=\s|[·:—–-]))\s*[·:—–-]?\s*)+/iu,
      "",
    )
    .replace(/^(?:(?:практика|задания)\s*[·:—–-]\s*)+/iu, "")
    .trim();
  return kind + " · " + (clean || title);
}
export function workTitle(w: WorkSummary, data?: FamilySummary) {
  const lesson = w.homeworkId
    ? data?.courses
        .flatMap((c) => c.lessons)
        .find((l) => l.tasks.some((t) => t.id === w.homeworkId))
    : undefined;
  return taskTitle(
    lesson?.title ?? w.topic ?? w.title,
    w.purpose === "CORRECTION"
      ? "РНО"
      : w.purpose === "RETAKE"
        ? "Повторная работа"
        : w.homeworkId
          ? "Домашнее задание"
          : "Пробник",
  );
}
