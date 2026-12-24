import {
  Alert,
  Button,
  FileButton,
  Modal,
  Paper,
  Progress,
  ScrollArea,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import { IconFileZip } from "@tabler/icons-react";
import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  coursesQuery,
  previewArchive,
  importArchive,
  type Course,
} from "@/entities/course";
import styles from "./materials.module.css";

type Job = {
  token?: string;
  finished: boolean;
  total: number;
  done: number;
  createdTests?: number;
  warnings?: string[];
  error?: string;
};
const key = (id: string) => ["course-import", id];
const root = (id: string) => "learning/courses/" + id + "/archives/";
export function ArchiveStatus({ course }: { course: Course }) {
  const client = useQueryClient();
  const notify = useActionNotification();
  const { data: job, error } = useQuery({
    queryKey: key(course.id),
    queryFn: () => api<Job>(root(course.id) + "status"),
    refetchInterval: (q) => (q.state.data?.finished === false ? 2500 : false),
  });
  useEffect(() => {
    if (
      !job?.finished ||
      !job.token ||
      sessionStorage.getItem("import-" + job.token)
    )
      return;
    sessionStorage.setItem("import-" + job.token, "seen");
    if (job.error) notify(job.error, "error");
    else {
      void client.invalidateQueries({ queryKey: coursesQuery.queryKey });
      notify("Курс дополнен. Создано работ — " + job.createdTests);
    }
  }, [job, client, notify]);
  if (error) return <Alert color="red">{error.message}</Alert>;
  if (!job?.token || sessionStorage.getItem("dismiss-" + job.token))
    return null;
  if (!job.finished)
    return (
      <Paper className={styles.library}>
        <Stack gap={8}>
          <Text fw={600}>
            Импорт курса · {job.done} из {job.total}
          </Text>
          <Progress value={(100 * job.done) / job.total} />
          <Text size="sm">
            Распознаём материалы и задания. Это может занять до 5 минут.
            Можно уйти со страницы. До завершения не меняйте структуру курса.
          </Text>
        </Stack>
      </Paper>
    );
  if (!job.error && !job.warnings?.length) return null;
  return (
    <Alert
      color="orange"
      title={
        job.error ||
        "Часть работ требует проверки. Исходники скрыты от учеников."
      }
      withCloseButton
      onClose={() => {
        sessionStorage.setItem("dismiss-" + job.token, "1");
        client.setQueryData(key(course.id), { finished: true });
      }}
    >
      <ScrollArea.Autosize mah={160}>
        {job.warnings?.map((w) => (
          <Text key={w} size="sm">
            {w}
          </Text>
        ))}
      </ScrollArea.Autosize>
    </Alert>
  );
}

export function useArchiveImport(course: Course) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (!/\.zip$/i.test(file.name) || !file.size || file.size > 2 * 1024 ** 3)
        throw new Error("Выберите непустой ZIP размером до 2 ГБ.");
      const { token, entries } = await previewArchive(course.id, file);
      try {
        await importArchive(course.id, course.version, token, entries);
      } catch (error) {
        void api(root(course.id) + "discard", "POST", { token }).catch(() => {});
        throw error;
      }
      return { token, total: entries.length + 1 };
    },
    onSuccess: ({ token, total }) => {
      client.setQueryData<Job>(key(course.id), {
        token, total, finished: false, done: 0,
      });
      void client.invalidateQueries({ queryKey: key(course.id) });
    },
  });
}

export function ArchiveDialog({
  pro,
  onSelect,
  onClose,
}: {
  pro: boolean;
  onSelect: (file: File) => void;
  onClose: () => void;
}) {
  return (
    <Modal opened centered onClose={onClose} title="Импорт курса" radius="xl" size={560}
      classNames={{ content: styles.surface, header: styles.surface, title: styles.modalTitle }}>
      <Paper
        className={styles.drop}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) onSelect(file);
        }}
      >
        <Stack align="center">
          <ThemeIcon size={52} radius="lg" bg="var(--element-accent)" c="black">
            <IconFileZip size={28} />
          </ThemeIcon>
          <Text fw={600}>Перетащите ZIP до 2 ГБ</Text>
          <Text size="sm" ta="center" c="dimmed">
            До 50 МБ на файл. Используйте папки «Раздел / Тема / Урок»
            или «Раздел / Тема / Подтема / Урок».
          </Text>
          <Text size="sm" ta="center" c="dimmed">
            {pro
              ? "Для распознавания задания и ключи могут отправляться в Yandex AI Studio."
              : "Для распознавания заданий из Word и PDF нужен Pro."}{" "}
            Готовые тесты сразу доступны ученикам.
          </Text>
          <FileButton accept=".zip" onChange={(file) => file && onSelect(file)}>
            {(props) => <Button {...props}>Выбрать архив</Button>}
          </FileButton>
        </Stack>
      </Paper>
    </Modal>
  );
}
