import {
  Checkbox,
  Alert,
  Button,
  FileButton,
  Group,
  Modal,
  Paper,
  Progress,
  ScrollArea,
  Select,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
} from "@mantine/core";
import { IconFileZip, IconSparkles } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  coursesQuery,
  previewArchive,
  importArchive,
  type ArchiveEntry,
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

const types = [
  "Материал",
  "ДЗ",
  "Практика",
  "КР",
  "Тест",
  "Самостоятельная",
  "Ответы",
];
const valid = (route: string) =>
  [3, 4].includes(route.split("/").length) &&
  route.split("/").every((s) => s.trim() && s.trim().length <= 160);
export function ArchiveDialog({
  course,
  pro,
  onClose,
}: {
  course: Course;
  pro: boolean;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [content, setContent] = useState(false);
  const [version] = useState(course.version);
  const [entries, set] = useState<ArchiveEntry[]>([]);
  const [fileError, setFileError] = useState("");
  const preview = useMutation({
    mutationFn: (file: File) => previewArchive(course.id, file),
    onSuccess: (data) => set(data.entries),
  });
  function close() {
    if (preview.data)
      void api(root(course.id) + "discard", "POST", {
        token: preview.data.token,
      }).catch(() => {});
    onClose();
  }
  const suggest = useMutation({
    mutationFn: () =>
      api<ArchiveEntry[]>(root(course.id) + "suggest", "POST", {
        token: preview.data?.token,
        content,
      }),
    onSuccess: set,
  });
  const start = useMutation({
    mutationFn: () =>
      importArchive(course.id, version, preview.data!.token, entries),
    onSuccess: ({ token }) => {
      client.setQueryData(key(course.id), {
        token,
        finished: false,
        done: 0,
        total: entries.length + 1,
      });
      void client.invalidateQueries({ queryKey: key(course.id) });
      onClose();
    },
  });
  const busy = preview.isPending || suggest.isPending || start.isPending;
  const tests = entries.filter((e) => !["Материал", "Ответы"].includes(e.kind));
  const documents = tests.filter(
    (e) => !e.path.toLowerCase().endsWith(".json"),
  );
  const error = preview.error ?? suggest.error ?? start.error;
  function change(index: number, patch: Partial<ArchiveEntry>) {
    set((prev) => prev.map((e, i) => (i === index ? { ...e, ...patch } : e)));
  }
  return (
    <Modal
      opened
      centered
      onClose={() => {
        if (!busy) close();
      }}
      title="Импорт курса"
      radius="xl"
      size={entries.length ? 860 : 560}
      padding={24}
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.modalTitle,
      }}
    >
      <Stack gap={16}>
        {!entries.length ? (
          <Paper className={styles.secondary} p={24}>
            <Stack align="center">
              <ThemeIcon
                size={52}
                radius="lg"
                bg="var(--element-accent)"
                c="black"
              >
                <IconFileZip size={28} />
              </ThemeIcon>
              <Text fw={600}>Выберите ZIP до 2 ГБ</Text>
              <Text size="xs" c="dimmed">До 50 МБ на файл внутри архива</Text>
              <Text ta="center" size="sm">
                Раздел / Тема / Урок
                <br />
                Раздел / Тема / Подтема / Урок
              </Text>
              <Text size="sm" c="dimmed" ta="center">
                Мы распределим файлы и найдём задания. Перед импортом можно
                изменить путь и тип каждого файла.
              </Text>
              <FileButton
                accept=".zip"
                onChange={(file) => {
                  if (!file) return;
                  preview.reset();
                  if (!file.size || file.size > 2 * 1024 ** 3) {
                    setFileError("Выберите непустой ZIP размером до 2 ГБ.");
                    return;
                  }
                  setFileError("");
                  preview.mutate(file);
                }}
              >
                {(props) => (
                  <Button {...props} loading={preview.isPending}>
                    Выбрать архив
                  </Button>
                )}
              </FileButton>
            </Stack>
          </Paper>
        ) : (
          <>
            <Group justify="space-between">
              <Text fw={600}>
                Файлов — {entries.length} · Уроков —{" "}
                {new Set(entries.map((e) => e.route)).size} · Работ —{" "}
                {tests.length}
              </Text>
              <Button
                leftSection={<IconSparkles size={17} />}
                disabled={!pro || start.isPending}
                loading={suggest.isPending}
                onClick={() => suggest.mutate()}
              >
                Уточнить структуру с ИИ{!pro && " · Pro"}
              </Button>
            </Group>
            <Text size="sm" c="dimmed">
              Укажите раздел, тему, при необходимости подтему и урок через «/».
              При уточнении структуры исходные пути отправятся в Yandex AI Studio. ИИ
              расходует токены и заменит правки в списке.
            </Text>
            {pro && (
              <Checkbox
                checked={content}
                disabled={busy}
                onChange={(e) => setContent(e.currentTarget.checked)}
                label="Также отправить ИИ первые страницы документов и презентаций для уточнения структуры"
              />
            )}
            <ScrollArea.Autosize mah="44dvh" offsetScrollbars>
              <Stack gap={8}>
                {entries.map((entry, i) => (
                  <Paper key={entry.path} className={styles.secondary} p={12}>
                    <Stack gap={6}>
                      <Text
                        size="sm"
                        fw={500}
                        style={{ overflowWrap: "anywhere" }}
                      >
                        {entry.path}
                      </Text>
                      <Group gap={8} align="start">
                        <TextInput
                          aria-label={"Путь урока " + entry.path}
                          flex={1}
                          miw={190}
                          placeholder="Раздел / Тема / Урок"
                          disabled={busy}
                          value={entry.route}
                          error={!valid(entry.route) && "Нужно 3 или 4 уровня"}
                          onChange={(e) =>
                            change(i, { route: e.currentTarget.value })
                          }
                        />
                        <Select
                          aria-label={"Тип файла " + entry.path}
                          w={180}
                          placeholder="Тип файла"
                          disabled={busy}
                          allowDeselect={false}
                          data={
                            /\.(docx?|pdf|json)$/i.test(entry.path)
                              ? types
                              : ["Материал", "Ответы"]
                          }
                          value={entry.kind}
                          onChange={(kind) => {
                            if (kind) change(i, { kind });
                          }}
                        />
                      </Group>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </ScrollArea.Autosize>
            <Text size="sm">
              Каждая работа станет отдельным тестом. Исходники работ и ответы
              будут скрыты. Готовые тесты сразу доступны ученикам.
            </Text>
            {!!documents.length && (
              <Text size="sm" c="dimmed">
                {pro
                  ? "Для распознавания в Yandex AI Studio могут отправляться работы и соответствующие файлы ответов. Количество работ — " +
                    documents.length +
                    ". Расходуются токены ЭлементAI."
                  : "Для распознавания Word и PDF нужен Pro. На вашем тарифе эти файлы будут скрыты без создания тестов."}
              </Text>
            )}
            <Group justify="end">
              <Button variant="light" disabled={busy} onClick={close}>
                Отмена
              </Button>
              <Button
                disabled={
                  suggest.isPending || entries.some((e) => !valid(e.route))
                }
                loading={start.isPending}
                onClick={() => start.mutate()}
              >
                Импортировать
              </Button>
            </Group>
          </>
        )}
        {(fileError || error) && <Alert color="red">{fileError || error?.message}</Alert>}
      </Stack>
    </Modal>
  );
}
