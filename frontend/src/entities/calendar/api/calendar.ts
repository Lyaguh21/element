import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/shared/api/http";

export type CalendarLesson = {
  id: string;
  title: string;
  recipient: string;
  kind: "student" | "group" | "trial";
  start: string;
  duration: number;
  weekly: boolean;
};
export type CalendarOccurrence = {
  key: string;
  lesson: CalendarLesson;
  date: string;
  originalAt: string;
  series?: CalendarLesson;
};

export function occurrenceLink(occurrence: CalendarOccurrence) {
  return (
    "/schedule?" +
    new URLSearchParams({ item: occurrence.key, date: occurrence.date })
  );
}

export function calendarQuery(from: Date, to: Date) {
  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });
  return queryOptions({
    queryKey: ["calendar", params.toString()],
    queryFn: () => api<CalendarOccurrence[]>(`calendar?${params}`),
    retry: false,
  });
}

type LessonInput = Omit<CalendarLesson, "id"> & {
  id?: string;
  originalAt?: string;
};

export function useCalendarChanges() {
  const client = useQueryClient();
  const refresh = () =>
    Promise.all(
      ["calendar", "finance", "directory"].map((key) =>
        client.invalidateQueries({ queryKey: [key] }),
      ),
    );
  const save = useMutation({
    mutationFn: ({ id, ...input }: LessonInput) =>
      api(
        id ? `calendar/lessons/${id}` : "calendar/lessons",
        id ? "PUT" : "POST",
        input,
      ),
    onSuccess: refresh,
  });
  const cancel = useMutation({
    mutationFn: ({ id, originalAt }: { id: string; originalAt?: string }) =>
      api(`calendar/lessons/${id}/cancel`, "POST", { originalAt }),
    onSuccess: refresh,
  });
  return { save, cancel };
}
