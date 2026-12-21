import { queryOptions } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { moscowOffset, wallTime } from "@/shared/config/time-zone";

export type Answer = number[] | string[] | string | null;
export const questionKinds = {
  single_choice: "Один вариант",
  multiple_choice: "Несколько вариантов",
  short_answer: "Короткий ответ",
  numeric: "Число",
  sequence: "Последовательность",
  matching: "Соответствие",
  fill_blank: "Вставить слова",
  true_false: "Верно или неверно",
  table: "Заполнить таблицу",
  long_answer: "Текстовый ответ",
  file_answer: "Развёрнутый ответ с фото",
};
export type QuestionType = keyof typeof questionKinds;
export type Question = {
  imageId?: string;
  extraImages?: string[];
  type: QuestionType;
  text: string;
  options?: string[];
  correct?: number[] | string[];
  acceptedAnswers?: string[][];
  left?: string[];
  statements?: string[];
  headers?: string[];
  rows?: string[][];
  target?: number;
  tolerance?: number;
  rubric?: string;
  reference?: string;
  maxScore?: number;
  scoring?: "exact" | "ege_1err" | "per_item";
};
export type WorkSummary = {
  topic?: string;
  homeworkId?: string | null;
  id: string;
  title: string;
  courseTitle: string;
  student: string;
  score: number | null;
  maximum: number;
  version: number;
  startedAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  dueAt: string | null;
  cutoff: string | null;
  createdAt: string;
  durationMinutes: number | null;
  expired: boolean;
  questionCount: number;
  purpose: "INITIAL" | "RETAKE" | "CORRECTION";
  rootId: string;
};
export type WorkDetails = WorkSummary & {
  questions: Question[];
  answers: Answer[];
  feedback: string;
  points?: (number | null)[];
};
export type TeacherWork = WorkSummary & {
  reviewCount?: number;
  questionResults?: (boolean | null)[];
  assignmentId: string;
  studentId: string;
  sourceGroupIds: string[];
};
export type WorkTemplate = {
  id: string;
  title: string;
  courseTitle: string;
  durationMinutes: number;
  questionCount: number;
};
export type FamilyCourse = {
  sectionCount: number;
  id: string;
  title: string;
  lessons: {
    id: string;
    title: string;
    topic: string;
    done: boolean;
    path: string;
    tasks: { id: string; title: string; dueAt: string | null; count: number }[];
  }[];
};
export type FamilySummary = {
  groups: string[];
  courses: FamilyCourse[];
  name: string;
  subject: string;
  grade: number;
  course: string;
  works: WorkSummary[];
};

export const workTemplates = queryOptions({
  queryKey: ["work", "templates"],
  queryFn: () => api<WorkTemplate[]>("work/templates"),
  retry: false,
});
export const teacherWorks = queryOptions({
  queryKey: ["work", "deliveries"],
  queryFn: () => api<TeacherWork[]>("work/deliveries"),
  retry: false,
});
export const familyWorks = queryOptions({
  queryKey: ["work", "family"],
  queryFn: () => api<FamilySummary>("work/family"),
  retry: false,
});
export const teacherDetail = (id: string) =>
  queryOptions({
    queryKey: ["work", "deliveries", id],
    queryFn: () => api<WorkDetails>(`work/deliveries/${id}`),
    retry: false,
  });
export const studentDetail = (id: string) =>
  queryOptions({
    queryKey: ["work", "student", id],
    queryFn: () => api<WorkDetails>(`work/student/${id}`),
    retry: false,
  });
export const issueWork = (body: {
  testId: string;
  studentIds: string[];
  groupIds: string[];
  dueAt: string | null;
  timed: boolean;
}) => api<{ recipients: number }>("work/assignments", "POST", body);
export const reviewWork = (
  id: string,
  version: number,
  score: number,
  feedback: string,
  points: number[],
) =>
  api<WorkDetails>(`work/deliveries/${id}/review`, "PUT", {
    version,
    score,
    feedback,
    points,
  });
export const gradeSuggestion = (id: string, position: number) =>
  api<{
    score: number;
    maximum: number;
    comment: string;
    position: number;
    version: number;
  }>(`work/deliveries/${id}/grade-suggestion`, "POST", { position });
export const issueRetake = (
  id: string,
  positions: number[],
  correction = false,
) =>
  api<{ id: string }>(`work/deliveries/${id}/retake`, "POST", {
    positions,
    correction,
  });
export const startCorrection = (id: string) =>
  api<{ id: string }>(`work/student/${id}/correction`, "POST");
export const startWork = (id: string) =>
  api<WorkDetails>(`work/student/${id}/start`, "POST");
export const saveWork = (
  work: WorkDetails,
  answers: Answer[],
  submit: boolean,
) =>
  api<WorkDetails>(
    `work/student/${work.id}/${submit ? "submit" : "draft"}`,
    submit ? "POST" : "PUT",
    { version: work.version, answers },
  );

const workDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
export function formatWorkDate(value: string, offset = moscowOffset) {
  return workDate.format(wallTime(new Date(value), offset));
}
export function workStatus(work: WorkSummary) {
  if (work.reviewedAt) return "Проверена";
  if (work.submittedAt) return "Сдана";
  if (work.expired) return "Срок истёк";
  if (work.startedAt) return "В процессе";
  return "Назначена";
}
