import {
  Alert,
  Button,
  FileButton,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/shared/api/http";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { importArchive, previewArchive, promptsQuery } from "@/entities/course";
import type { Course, CourseNode } from "@/entities/course";
import styles from "./materials.module.css";

function PreviewNodes({ nodes }: { nodes: CourseNode[] }) {
  return (
    <Stack pl={14} gap={4}>
      {nodes.map((node, index) => (
        <Stack key={index} gap={4}>
          <Group gap={8} wrap="nowrap">
            <AssetIcon
              name={node.type === "folder" ? "course-folder" : "course-file"}
            />
            <Text size="sm">{node.title}</Text>
          </Group>
          {node.type === "folder" ? (
            <PreviewNodes nodes={node.children} />
          ) : (
            node.materials.map((file, index) => (
              <Text key={index} pl={24} size="xs" c="dimmed">
                {file.title}
              </Text>
            ))
          )}
        </Stack>
      ))}
    </Stack>
  );
}

function ArchiveError({ error }: { error: Error }) {
  return (
    <Alert color="red" role="alert" title={error.message}>
      {error instanceof ApiError &&
        error.issues.slice(0, 8).map(({ path, message }, index) => (
          <Text key={index} size="xs">
            {path ? `${path} — ${message}` : message}
          </Text>
        ))}
    </Alert>
  );
}

export function ArchiveDialog({
  course,
  onImport,
  onClose,
}: {
  course: Course;
  onImport: (result: Course) => void;
  onClose: () => void;
}) {
  const prompts = useQuery(promptsQuery);
  const [file, setFile] = useState<File>();
  const [baseVersion, setBaseVersion] = useState(course.version);
  const [notice, setNotice] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);
  const preview = useMutation({
    mutationFn: (zip: File) => previewArchive(course.id, zip),
  });
  const commit = useMutation({
    mutationFn: (zip: File) => importArchive(course.id, baseVersion, zip),
    onSuccess: onImport,
  });
  const busy = preview.isPending || commit.isPending;

  function select(zip: File | null) {
    if (!zip || busy) return;
    setNotice("");
    preview.reset();
    commit.reset();
    setFile(undefined);
    if (
      !zip.name.toLowerCase().endsWith(".zip") ||
      !zip.size ||
      zip.size > 100 * 1024 * 1024
    ) {
      setNotice("Выберите непустой ZIP до 100 МБ");
      return;
    }
    setFile(zip);
    setBaseVersion(course.version);
    preview.mutate(zip);
  }

  return (
    <>
      <Modal
        opened
        onClose={() => {
          if (!busy) onClose();
        }}
        centered
        size={650}
        radius="xl"
        padding={24}
        title="Импорт ZIP"
        closeButtonProps={{
          "aria-label": "Закрыть импорт",
          icon: <AssetIcon name="course-close" />,
        }}
        classNames={{
          content: styles.surface,
          header: styles.surface,
          title: styles.modalTitle,
        }}
      >
        <Stack gap={16}>
          <Text size="sm" c="dimmed">
            {preview.data
              ? "Проверьте структуру перед добавлением в курс."
              : "Загрузите ZIP-архив с материалами для курса."}
          </Text>
          <Text size="xs" c="dimmed">
            Шаг {preview.data ? "2 из 2 · Предпросмотр" : "1 из 2 · Загрузка"}
          </Text>
          {!preview.data && (
            <>
              <Paper className={styles.secondary} p={16}>
                <Stack gap={4}>
                  <Text fw={500}>Структура ZIP-архива</Text>
                  <Text size="sm" c="dimmed">
                    В корне ZIP разместите разделы. Структура обязательна:
                    раздел → подраздел → урок → файлы.
                  </Text>
                  <Text size="sm">
                    В папку урока можно положить ДЗ.docx, ДЗ.doc, ДЗ.pdf или
                    ДЗ.json. Тест сохранится автоматически. Для Word и PDF нужен
                    Pro.
                  </Text>
                  <Stack gap={4} mt={8}>
                    <Group gap={6}>
                      <AssetIcon name="course-folder" />
                      <Text size="sm">Органическая химия</Text>
                    </Group>
                    <Group gap={6} pl={16}>
                      <AssetIcon name="course-folder" />
                      <Text size="sm">Спирты</Text>
                    </Group>
                    <Group gap={6} pl={32}>
                      <AssetIcon name="course-folder" />
                      <Text size="sm">Одноатомные спирты</Text>
                    </Group>
                    <Group gap={6} pl={48}>
                      <AssetIcon name="course-file" />
                      <Text size="sm">ДЗ.docx</Text>
                    </Group>
                  </Stack>
                </Stack>
              </Paper>
              <Paper className={styles.secondary} p={16}>
                <Group justify="space-between">
                  <Text fw={500}>Промпт для подготовки ZIP</Text>
                  <Button
                    variant="light"
                    disabled={!prompts.data}
                    onClick={() => setPromptOpen(true)}
                    leftSection={<AssetIcon name="course-copy" />}
                  >
                    Показать промпт
                  </Button>
                </Group>
                {prompts.isError && (
                  <Text size="xs" c="red.9">
                    {prompts.error.message}
                  </Text>
                )}
              </Paper>
            </>
          )}
          {preview.data && (
            <Paper className={styles.secondary} p={16}>
              <Stack gap={12}>
                <Text size="sm" fw={500}>
                  {preview.data.outline.sections.length} разделов ·{" "}
                  {preview.data.fileCount} файлов
                </Text>
                {preview.data.homeworkCount > 0 && (
                  <Stack gap={4}>
                    <Text fw={600} size="sm">
                      Будет создано ДЗ — {preview.data.homeworkCount}
                    </Text>
                    <Text size="sm">
                      Тесты сразу станут доступны участникам курса. Исходники
                      увидите только вы.
                    </Text>
                    {!!preview.data.documents.length && (
                      <>
                        <Text size="sm">
                          Эти документы отправятся в OpenRouter с расходом
                          токенов ЭлементAI
                        </Text>
                        {preview.data.documents.map((path) => (
                          <Text key={path} size="xs" c="dimmed">
                            {path}
                          </Text>
                        ))}
                      </>
                    )}
                  </Stack>
                )}
                {preview.data.outline.sections.map((section, index) => (
                  <Stack key={index} gap={4}>
                    <Text fw={500}>{section.title}</Text>
                    <PreviewNodes nodes={section.children} />
                  </Stack>
                ))}
                {preview.data.outline.unclassified.length > 0 && (
                  <Stack gap={4}>
                    <Text size="sm" fw={500}>
                      Файлы без раздела
                    </Text>
                    {preview.data.outline.unclassified.map(
                      ({ path, reason }) => (
                        <Text key={path} size="xs" c="dimmed">
                          {path} — {reason}
                        </Text>
                      ),
                    )}
                  </Stack>
                )}
              </Stack>
            </Paper>
          )}
          {!preview.data && (
            <Paper
              className={styles.drop}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                select(event.dataTransfer.files[0] ?? null);
              }}
            >
              <Stack align="center" gap={8}>
                <ThemeIcon size={40} bg="var(--element-surface)">
                  <AssetIcon name="course-upload" />
                </ThemeIcon>
                <Text fw={500}>Перетащите сюда ZIP-архив</Text>
                <Text c="dimmed" size="xs">
                  Или выберите файл на компьютере
                </Text>
                <FileButton accept=".zip,application/zip" onChange={select}>
                  {(props) => (
                    <Button
                      {...props}
                      variant="light"
                      disabled={busy}
                      leftSection={<AssetIcon name="course-zip" />}
                    >
                      Выбрать ZIP
                    </Button>
                  )}
                </FileButton>
                {file && (
                  <Text size="xs" c="dimmed">
                    {file.name}
                  </Text>
                )}
                {preview.isPending && (
                  <Text role="status" size="sm">
                    Проверяем архив…
                  </Text>
                )}
              </Stack>
            </Paper>
          )}
          {notice && !promptOpen && (
            <Text size="sm" role="status">
              {notice}
            </Text>
          )}
          {commit.isPending && (
            <Text role="status" size="sm">
              Добавляем материалы и создаём тесты. Оставьте окно открытым до
              завершения импорта.
            </Text>
          )}
          {(preview.error || commit.error) && (
            <ArchiveError error={(preview.error ?? commit.error)!} />
          )}
          <Group justify="flex-end">
            <Button variant="light" onClick={onClose} disabled={busy}>
              Отмена
            </Button>
            {file && preview.data && (
              <Button
                onClick={() => commit.mutate(file)}
                loading={commit.isPending}
              >
                Импортировать
              </Button>
            )}
          </Group>
        </Stack>
      </Modal>
      <Modal
        opened={promptOpen}
        onClose={() => {
          setPromptOpen(false);
          setNotice("");
        }}
        centered
        size={650}
        radius="xl"
        padding={24}
        title="Промпт для подготовки ZIP"
        closeButtonProps={{ "aria-label": "Закрыть промпт" }}
        classNames={{
          content: styles.surface,
          header: styles.surface,
          title: styles.modalTitle,
        }}
      >
        <Stack gap={16}>
          <Text size="sm" c="dimmed">
            Скопируйте текст в свой ИИ-чат и приложите список файлов или архив.
          </Text>
          <Paper className={styles.secondary} p={16}>
            <Text size="sm" className={styles.preserve}>
              {prompts.data?.courseArchive}
            </Text>
          </Paper>
          {notice && (
            <Text role="status" size="sm">
              {notice}
            </Text>
          )}
          <Group justify="flex-end">
            <Button
              color="lime.4"
              c="ink.9"
              leftSection={<AssetIcon name="course-copy" />}
              onClick={async () => {
                if (!prompts.data) return;
                try {
                  await navigator.clipboard.writeText(
                    prompts.data.courseArchive,
                  );
                  setNotice("Промпт скопирован");
                } catch {
                  setNotice("Не удалось скопировать текст");
                }
              }}
            >
              Скопировать текст
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
