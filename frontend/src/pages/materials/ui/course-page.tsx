import { IconSparkles, IconTrash } from "@tabler/icons-react";
import { Switch } from "@mantine/core";
import { CourseUpload, LessonFile } from "./lesson-file";
import { useNavigate } from "react-router";
import { testQuery } from "../api/tests";
import { Badge } from "@mantine/core";
import { api } from "@/shared/api/http";

import { planQuery } from "@/entities/session";
import { CourseAssistant } from "./course-assistant";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Center,
  Group,
  Menu,
  Modal,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { AssetIcon } from "@/shared/ui/asset-icon";
import {
  assetUrl,
  courseQuery,
  coursesQuery,
  saveCourse,
} from "@/entities/course";
import { FormulaText } from "@/shared/ui/formula-text";
import type { Course, CourseNode } from "@/entities/course";
import { nodeAt } from "../model/course-outline";
import { ArchiveDialog, ArchiveStatus } from "./archive-dialog";
import { CourseForm } from "./course-form";
import { StructureEditor } from "./structure-editor";
import { CourseTests } from "./course-tests";
import { CourseSharing } from "./course-sharing";
import { CourseLoadState } from "./load-state";
import styles from "./materials.module.css";

type EditAction = "section" | "folder" | "lesson";
const actionTitles: Record<EditAction, string> = {
  section: "Создать раздел",
  folder: "Создать подпапку",
  lesson: "Создать урок",
};

export function CoursePage() {
  const { courseId } = useParams();
  const query = useQuery(courseQuery(courseId ?? ""));
  return (
    <Stack gap={20} className={styles.coursePage}>
      <Button
        component={Link}
        to="/materials"
        variant="subtle"
        size="compact-sm"
        h={30}
        px={0}
        w="fit-content"
        leftSection={<AssetIcon name="chevron-left" />}
      >
        Все курсы
      </Button>
      <CourseLoadState
        pending={query.isPending}
        error={query.error}
        onRetry={() => {
          void query.refetch();
        }}
      />
      {query.data && <CourseEditor key={query.data.id} course={query.data} />}
    </Stack>
  );
}

function CourseEditor({ course }: { course: Course }) {
  const [assistantOpen, setAssistantOpen] = useState(false);
  const { data: plan } = useQuery(planQuery);
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab =
    requested === "tests" || requested === "participants"
      ? requested
      : "contents";
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<EditAction>();
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  const notify = useActionNotification();
  const current = nodeAt(course.outline, selected);
  const currentTitle = current.node?.title ?? current.section?.title;
  const activeLesson =
    current.node?.type === "lesson" ? current.node : undefined;

  const ids = [
    ...(activeLesson?.homeworkId ? [activeLesson.homeworkId] : []),
    ...(activeLesson?.homeworkIds ?? []),
  ];
  const assignments = useQueries({
    queries: ids.map((id) => testQuery(course.id, id)),
  });
  const navigate = useNavigate();
  const homework = useMutation({
    mutationFn: (source: string | undefined) =>
      api<{ updated: Course; homeworkId: string }>(
        "learning/courses/" + course.id + "/homework",
        "POST",
        { version: course.version, path: selected, source },
      ),
    onSuccess: ({ updated, homeworkId }, input) => {
      if (input)
        notify("Тест доступен ученикам курса. Проверьте ключи и рисунки.");

      refresh(updated);
      void navigate("/materials/courses/" + course.id + "/tests/" + homeworkId);
    },
    onError: (error) => notify(error.message, "error"),
  });

  function refresh(updated: Course) {
    client.setQueryData(courseQuery(course.id).queryKey, {
      ...course,
      ...updated,
    });
    void client.invalidateQueries({
      queryKey: coursesQuery.queryKey,
      exact: true,
    });
  }

  const save = useMutation({
    mutationFn: saveCourse,
    onError: (error) => notify(error.message, "error"),
    onSuccess: (updated) => {
      refresh(updated);
      notify("Курс обновлён");
      setEditing(false);
      setAction(undefined);
    },
  });

  function addNode(title: string) {
    if (!action || !title) return;
    const outline = structuredClone(course.outline);
    const target = nodeAt(outline, selected);
    if (action === "section") {
      outline.sections.push({ title, children: [] });
    } else {
      if (!target.children) return;
      const node: CourseNode =
        action === "folder"
          ? { type: "folder", title, children: [] }
          : { type: "lesson", title, materials: [] };
      target.children.push(node);
    }
    save.mutate(
      { ...course, outline },
      {
        onSuccess: () => {
          if (action === "section") setSelected([outline.sections.length - 1]);
          if (action === "folder" || action === "lesson")
            setSelected([...selected, (target.children?.length ?? 1) - 1]);
        },
      },
    );
  }

  function openAction(next: EditAction) {
    save.reset();
    setAction(next);
  }

  return (
    <>
      <Group justify="space-between">
        <Stack gap={4}>
          <Title order={1}>{course.title}</Title>
          <Text size="sm" c="dimmed">
            {course.subject} · {course.direction}
          </Text>
        </Stack>
        <Group gap={8}>
          <Button
            variant="light"
            onClick={() => {
              save.reset();
              setEditing(true);
            }}
            leftSection={<AssetIcon name="course-edit" />}
          >
            Редактировать
          </Button>
          {plan?.aiAgentAvailable && (
            <ActionIcon
              size={44}
              radius="md"
              aria-label="Открыть ЭлементAI"
              title="ЭлементAI"
              onClick={() => setAssistantOpen(true)}
            >
              <IconSparkles size={23} color="white" fill="white" />
            </ActionIcon>
          )}
        </Group>
      </Group>
      {plan?.aiAgentAvailable && (
        <CourseAssistant
          key={course.version}
          course={course}
          opened={assistantOpen}
          onClose={() => setAssistantOpen(false)}
        />
      )}
      <SegmentedControl
        size="md"
        mx="auto"
        aria-label="Раздел курса"
        value={tab}
        onChange={(value) =>
          setParams(value === "contents" ? {} : { tab: value })
        }
        data={[
          { value: "contents", label: "Содержание" },
          { value: "tests", label: "Пробники" },
          { value: "participants", label: "Участники" },
        ]}
        classNames={{ root: styles.segments, indicator: styles.selected }}
      />
      <ArchiveStatus course={course} />
      {tab === "tests" ? (
        <CourseTests courseId={course.id} />
      ) : tab === "participants" ? (
        <CourseSharing course={course} onChange={refresh} />
      ) : (
        <Box className={styles.detailGrid}>
          <Paper component="aside" className={styles.library}>
            <Stack gap={16}>
              <Group justify="space-between" gap={6}>
                <Text fw={500}>Структура курса</Text>
                <Menu keepMounted shadow="md" position="bottom-end">
                  <Menu.Target>
                    <Button variant="light" h={36} px={10}>
                      Добавить
                    </Button>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item onClick={() => openAction("section")}>
                      Новый раздел
                    </Menu.Item>
                    <Menu.Item
                      onClick={() => openAction("folder")}
                      disabled={
                        !current.children || ![1, 2].includes(selected.length)
                      }
                    >
                      {selected.length === 2 ? "Новая подтема" : "Новая тема"}
                    </Menu.Item>
                    <Menu.Item
                      onClick={() => openAction("lesson")}
                      disabled={
                        ![2, 3].includes(selected.length) || !current.children
                      }
                    >
                      Новый урок
                    </Menu.Item>
                    {activeLesson && (
                      <CourseUpload
                        course={course}
                        selected={selected}
                        refresh={refresh}
                      />
                    )}
                    <Menu.Item
                      onClick={() => setImporting(true)}
                      leftSection={<AssetIcon name="course-zip" />}
                    >
                      Импорт ZIP
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              </Group>
              {course.outline.sections.length > 0 && (
                <TextInput
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  placeholder="Поиск по темам и урокам"
                  aria-label="Поиск по темам и урокам"
                  leftSection={<AssetIcon name="search" />}
                />
              )}
              <StructureEditor
                key={course.version}
                save={(outline, path) =>
                  save.mutate(
                    { ...course, outline },
                    { onSuccess: () => setSelected(path) },
                  )
                }
                outline={course.outline}
                selected={selected}
                search={search}
                select={setSelected}
              />
            </Stack>
          </Paper>
          <Paper className={styles.library}>
            {activeLesson ? (
              <Stack gap={16}>
                <Group justify="space-between">
                  <Stack gap={4}>
                    <Text size="xs" c="dimmed">
                      {current.section?.title}
                    </Text>
                    <Title order={2}>{activeLesson.title}</Title>
                    <Text size="sm" c="dimmed">
                      Материалов: {activeLesson.materials.length}
                    </Text>
                  </Stack>
                  <Group gap={8}>
                    <Button
                      loading={
                        homework.isPending && homework.variables === undefined
                      }
                      disabled={homework.isPending}
                      onClick={() => homework.mutate(undefined)}
                    >
                      Создать ДЗ
                    </Button>
                  </Group>
                </Group>
                {activeLesson.materials.map((material, index) => {
                  const visibility = (
                    <Switch
                      label="Виден ученикам"
                      disabled={save.isPending}
                      checked={!material.hidden}
                      onChange={() => {
                        const outline = structuredClone(course.outline);
                        const lesson = nodeAt(outline, selected).node;
                        if (lesson?.type !== "lesson") return;
                        lesson.materials[index].hidden = !material.hidden;
                        save.mutate({ ...course, outline });
                      }}
                    />
                  );
                  const actions = (
                    <>
                      {material.type === "file" &&
                        /\.(docx?|pdf)$/i.test(material.path) &&
                        plan?.aiAgentAvailable && (
                          <Button
                            size="compact-sm"
                            variant="white"
                            leftSection={<IconSparkles size={16} />}
                            disabled={homework.isPending || save.isPending}
                            loading={
                              homework.isPending &&
                              homework.variables === material.path
                            }
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Создать отдельное ДЗ? При необходимости работа и файл ответов из урока будут отправлены в OpenRouter. Тест станет доступен ученикам, а исходник будет скрыт.",
                                )
                              )
                                homework.mutate(material.path);
                            }}
                          >
                            Создать ДЗ из файла
                          </Button>
                        )}
                      <ActionIcon
                        aria-label={"Удалить " + material.title}
                        disabled={save.isPending}
                        color="red"
                        size={44}
                        radius="md"
                        variant="white"
                        onClick={() => {
                          const outline = structuredClone(course.outline);
                          const lesson = nodeAt(outline, selected).node;
                          if (
                            lesson?.type !== "lesson" ||
                            !window.confirm("Удалить материал из урока?")
                          )
                            return;
                          lesson.materials.splice(index, 1);
                          save.mutate({ ...course, outline });
                        }}
                      >
                        <IconTrash size={18} />
                      </ActionIcon>
                    </>
                  );
                  return (
                    <Paper
                      key={material.type === "file" ? material.path : index}
                      p={16}
                      className={styles.secondary}
                    >
                      {material.type === "file" ? (
                        <LessonFile
                          visibility={visibility}
                          url={assetUrl(course.id, material.path)}
                          name={material.path.split("/").at(-1)!}
                        >
                          {actions}
                        </LessonFile>
                      ) : (
                        <Stack gap="xs">
                          <Group justify="space-between">
                            <Text fw={500}>{material.title}</Text>
                            {visibility}
                            {actions}
                          </Group>
                          <FormulaText value={material.markdown} />
                        </Stack>
                      )}
                    </Paper>
                  );
                })}
                {assignments.map((assignment, i) => (
                  <Paper key={ids[i]} className={styles.secondary} p={16}>
                    <Stack gap={8}>
                      <Group justify="space-between">
                        <Title order={3}>
                          {assignment.data?.title ?? "Работа"}
                        </Title>
                        {assignment.data && (
                          <Badge
                            className={styles.badge}
                            bg="var(--element-surface)"
                          >
                            {assignment.data.questions.length
                              ? "Доступно ученикам"
                              : "Черновик"}
                          </Badge>
                        )}
                      </Group>
                      {assignment.data && (
                        <>
                          <Text size="sm" c="dimmed">
                            Вопросов: {assignment.data.questions.length} ·{" "}
                            {assignment.data.durationMinutes
                              ? assignment.data.durationMinutes + " мин"
                              : "Без времени"}
                          </Text>
                        </>
                      )}
                      <CourseLoadState
                        pending={assignment.isPending}
                        error={assignment.error}
                        onRetry={() => {
                          void assignment.refetch();
                        }}
                      />
                    </Stack>
                    <Button
                      component={Link}
                      to={
                        "/materials/courses/" + course.id + "/tests/" + ids[i]
                      }
                      variant="light"
                      mt={12}
                    >
                      Редактировать тест
                    </Button>
                  </Paper>
                ))}
                {!activeLesson.materials.length && (
                  <Text c="dimmed" size="sm">
                    В уроке пока нет материалов.
                  </Text>
                )}
              </Stack>
            ) : (
              <Center className={styles.empty}>
                <Stack align="center" gap={12} ta="center">
                  <ThemeIcon size={64} bg="var(--element-accent)">
                    <AssetIcon
                      name={currentTitle ? "course-folder" : "course-zip"}
                    />
                  </ThemeIcon>
                  <Title order={2}>
                    {currentTitle ??
                      (course.outline.sections.length
                        ? "Выберите раздел или урок"
                        : "В курсе пока нет материалов")}
                  </Title>
                  {!currentTitle && (
                    <Text size="sm" c="dimmed">
                      Загрузите ZIP-архив или создайте раздел вручную.
                    </Text>
                  )}
                  <Group justify="center" gap={8}>
                    {current.children ? (
                      selected.length === 1 ? (
                        <Button onClick={() => openAction("folder")}>
                          Создать тему
                        </Button>
                      ) : (
                        <>
                          {selected.length === 2 && (
                            <Button
                              variant="light"
                              onClick={() => openAction("folder")}
                            >
                              Создать подтему
                            </Button>
                          )}
                          <Button onClick={() => openAction("lesson")}>
                            Создать урок
                          </Button>
                        </>
                      )
                    ) : (
                      <>
                        <Button onClick={() => setImporting(true)}>
                          Импорт ZIP
                        </Button>
                        <Button
                          variant="light"
                          onClick={() => openAction("section")}
                        >
                          Создать раздел
                        </Button>
                      </>
                    )}
                  </Group>
                </Stack>
              </Center>
            )}
            {course.outline.unclassified.length > 0 && (
              <Stack mt={20} gap={6}>
                <Title order={3}>Файлы без раздела</Title>
                {course.outline.unclassified.map(({ path, reason }) => (
                  <Group key={path} justify="space-between">
                    <Text size="sm">
                      {path} — {reason}
                    </Text>
                    <Button
                      component="a"
                      variant="light"
                      href={assetUrl(course.id, path)}
                      h={36}
                    >
                      Скачать
                    </Button>
                  </Group>
                ))}
              </Stack>
            )}
          </Paper>
        </Box>
      )}
      {editing && (
        <CourseForm
          initial={course}
          opened
          pending={save.isPending}
          error={save.error}
          onClose={() => setEditing(false)}
          onSubmit={(metadata) => save.mutate({ ...course, ...metadata })}
        />
      )}

      {importing && (
        <ArchiveDialog
          course={course}
          pro={!!plan?.aiAgentAvailable}
          onClose={() => setImporting(false)}
        />
      )}
      {!!action && (
        <Modal
          opened
          onClose={() => {
            if (!save.isPending) setAction(undefined);
          }}
          centered
          size={610}
          padding={24}
          radius="xl"
          title={
            action === "folder"
              ? selected.length === 2
                ? "Создать подтему"
                : "Создать тему"
              : actionTitles[action]
          }
          classNames={{
            content: styles.surface,
            header: styles.surface,
            title: styles.modalTitle,
          }}
          closeButtonProps={{
            "aria-label": "Закрыть",
            icon: <AssetIcon name="course-close" />,
          }}
        >
          <Stack
            gap={16}
            renderRoot={(props) => (
              <form
                {...props}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  addNode(String(form.get("title") ?? "").trim());
                }}
              />
            )}
          >
            <TextInput
              name="title"
              label="Название"
              placeholder="Введите название"
              required
              maxLength={160}
            />
            {save.error && (
              <Alert color="red" role="alert">
                {save.error.message}
              </Alert>
            )}
            <Group justify="flex-end">
              <Button
                variant="light"
                onClick={() => setAction(undefined)}
                disabled={save.isPending}
              >
                Отмена
              </Button>
              <Button type="submit" loading={save.isPending}>
                Сохранить
              </Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </>
  );
}
