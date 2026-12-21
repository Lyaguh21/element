import {
  Alert,
  Button,
  FileButton,
  Group,
  Image,
  Loader,
  Menu,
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

export function uploadAsset(courseId: string, file: File) {
  return api<{ path: string }>(
    "learning/courses/" +
      courseId +
      "/assets?name=" +
      encodeURIComponent(file.name),
    "POST",
    file,
    "application/octet-stream",
  );
}

export function LessonFile({
  url,
  name,
  children,
  visibility,
  preview = false,
}: React.PropsWithChildren<{
  preview?: boolean;
  visibility?: React.ReactNode;
  url: string;
  name: string;
}>) {
  const document = /\.(pdf|docx?|pptx?|txt|md)$/i.test(name);
  const image = /\.(png|jpe?g|webp|gif)$/i.test(name);
  const [opened, setOpened] = useState(preview);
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
      {!preview && (
        <>
          <Group justify="space-between" wrap="nowrap">
            <Text
              fw={500}
              style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}
            >
              {name}
            </Text>
            {visibility}
          </Group>
          <Group justify="space-between" gap="xs">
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
              <Button
                component="a"
                href={url}
                size="compact-sm"
                variant="white"
              >
                Скачать
              </Button>
            </Group>
            {children && (
              <Group gap="xs" ml="auto">
                {children}
              </Group>
            )}
          </Group>
        </>
      )}{" "}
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
        const { path } = await uploadAsset(course.id, file);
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
        <Menu.Item
          {...props}
          closeMenuOnClick={false}
          disabled={upload.isPending}
        >
          {upload.isPending ? progress : "Файл в выбранный урок"}
        </Menu.Item>
      )}
    </FileButton>
  );
}
