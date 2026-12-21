import { queryOptions } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import type { Question } from "@/entities/work";

export type CourseTest = {
  isHomework: boolean;
  hidden: boolean;
  id: string;
  courseId: string;
  title: string;
  durationMinutes: number;
  version: number;
  availableUntil: string | null;
  questions: Question[];
};

const root = (courseId: string) => `learning/courses/${courseId}/tests`;
export const testsQuery = (courseId: string) =>
  queryOptions({
    queryKey: ["materials", "tests", courseId],
    queryFn: () =>
      api<
        Pick<
          CourseTest,
          "id" | "title" | "availableUntil" | "durationMinutes"
        >[]
      >(root(courseId)),
    retry: false,
  });
export const testQuery = (courseId: string, id: string) =>
  queryOptions({
    queryKey: ["materials", "tests", courseId, id],
    queryFn: () => api<CourseTest>(`${root(courseId)}/${id}`),
    retry: false,
  });
export const newTest = (courseId: string, title: string) =>
  api<CourseTest>(root(courseId), "POST", { title });
export const saveTest = (draft: CourseTest) =>
  api<CourseTest>(`${root(draft.courseId)}/${draft.id}`, "PUT", {
    title: draft.title,
    availableUntil: draft.availableUntil?.slice(0, 10) || null,
    durationMinutes: draft.durationMinutes,
    questions: draft.questions,
    version: draft.version,
  });
export const testImport = (input: Record<string, unknown>) =>
  api<{ questions: Question[] }>("learning/test-import-preview", "POST", input);
export const testGenerate = (source: string, instructions: string) =>
  api<{ questions: Question[] }>("learning/ai/test-drafts", "POST", {
    source,
    instructions,
  });

export const setHomeworkVisibility = (
  courseId: string,
  id: string,
  hidden: boolean,
) => api<CourseTest>(`${root(courseId)}/${id}/visibility`, "PATCH", { hidden });
export const deleteHomework = (courseId: string, id: string) =>
  api<{ id: string }>(`${root(courseId)}/${id}`, "DELETE");
