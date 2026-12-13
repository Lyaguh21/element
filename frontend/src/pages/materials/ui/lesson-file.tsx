import {
  Alert,
  Button,
  FileButton,
  Group,
  Image,
  Loader,
  Pagination,
  Stack,
  Text,
} from "@mantine/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Course } from "@/entities/course";
import { saveCourse } from "@/entities/course";
import { api } from "@/shared/api/http";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import { nodeAt } from "../model/course-outline";

export function LessonFile({ url, name }: { url: string; name: string }) {
  const slides = /\.pptx?$/i.test(name);
  const document = /\.(pdf|docx?|pptx?|txt|md)$/i.test(name);
  const image = /\.(png|jpe?g|webp|gif)$/i.test(name);
  const [opened, setOpened] = useState(slides || image);
  const [page, setPage] = useState(1);
  const info = useQuery({
    queryKey: ["materials", "preview", url],
    enabled: opened && document,
    retry: false,
    staleTime: Infinity,
    queryFn: () =>
      api<{ count?: number; text?: string }>(url.slice(5) + "&view=info"),
  });
  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text fw={500} style={{ overflowWrap: "anywhere" }}>
          {name}
        </Text>
        <Group gap="xs">
          {(document || image) && (
            <Button
              size="compact-sm"
              variant="white"
              onClick={() => setOpened(!opened)}
            >
              {opened ? "Свернуть" : "Открыть"}
            </Button>
          )}
          <Button component="a" href={url} size="compact-sm" variant="subtle">
            Скачать
          </Button>
        </Group>
      </Group>
      {opened && (
        <>
          {info.isFetching && <Loader size="sm" />}
          {info.error && <Alert color="red">{info.error.message}</Alert>}
          {info.data?.text && (
            <Text style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {info.data.text}
            </Text>
          )}
          {(image || info.data?.count) && (
            <Image
              radius="md"
              fit="contain"
              mah="70vh"
              src={url + "&view=" + (page - 1)}
              alt={name + " · " + page}
            />
          )}
          {info.data?.count && info.data.count > 1 && (
            <Pagination
              mx="auto"
              size="sm"
              siblings={0}
              total={info.data.count}
              value={page}
              onChange={setPage}
            />
          )}
        </>
      )}
    </Stack>
  );
}

export function CourseUpload({
  course,
  selected,
  refresh,
}: {
  course: Course;
  selected: number[];
  refresh: (course: Course) => void;
}) {
  const notify = useActionNotification();
  const [progress, setProgress] = useState("");
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const draft = structuredClone(course);
      const lesson = nodeAt(draft.outline, selected).node;
      if (lesson?.type !== "lesson") throw new Error("Выберите урок");
      if (files.some((file) => !file.size || file.size > 50 * 1024 * 1024))
        throw new Error("Нужны непустые файлы до 50 МБ каждый");
      for (const [index, file] of files.entries()) {
        setProgress(index + 1 + " из " + files.length);
        const { path } = await api<{ path: string }>(
          "learning/courses/" +
            course.id +
            "/assets?name=" +
            encodeURIComponent(file.name),
          "POST",
          file,
          "application/octet-stream",
        );
        lesson.materials.push({ type: "file", title: file.name, path });
      }
      return saveCourse(draft);
    },
    onSuccess: (updated) => {
      refresh(updated);
      notify("Материалы добавлены");
    },
    onError: (error) => notify(error.message, "error"),
  });
  return (
    <FileButton
      accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpeg,.jpg,.gif,.webp"
      multiple
      onChange={(files) => {
        if (files.length) upload.mutate(files);
      }}
    >
      {(props) => (
        <Button {...props} disabled={upload.isPending} variant="light">
          {upload.isPending ? progress : "Загрузить файл"}
        </Button>
      )}
    </FileButton>
  );
}
