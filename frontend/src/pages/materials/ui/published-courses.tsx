import { PageBreadcrumbs } from "@/shared/ui/page-breadcrumbs";
import { familyWorks, type FamilyCourse } from "@/entities/work";
import {
  rememberLesson,
  resumeLesson,
} from "@/entities/work/model/student-course";
import { sessionQuery } from "@/entities/session";
import { useEffect, useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import {
  queryOptions,
  useQuery,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import {
  Badge,
  Button,
  Group,
  Paper,
  Progress,
  RingProgress,
  SimpleGrid,
  Stack,
  Text,
  Title,
  UnstyledButton,
  ActionIcon,
  Box,
} from "@mantine/core";
import {
  IconArrowRight,
  IconCheck,
  IconDownload,
  IconPlayerPlay,
  IconFileText,
} from "@tabler/icons-react";
import { LessonFile } from "./lesson-file";
import { CourseTile } from "./course-tile";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import { api } from "@/shared/api/http";
import type { Metadata, Outline } from "@/entities/course";
import { FormulaText } from "@/shared/ui/formula-text";
import { nodeAt } from "../model/course-outline";
import { CourseLoadState } from "./load-state";
import styles from "./materials.module.css";
import css from "./student-course.module.css";
const root = "learning/student/courses";
type Published = Metadata & { id: string };
const publishedQuery = queryOptions({
  queryKey: ["materials", "published"],
  retry: false,
  queryFn: () => api<Published[]>(root),
});

export function PublishedCourses() {
  const query = useQuery(publishedQuery);

  const family = useQuery(familyWorks).data;
  const [params] = useSearchParams();
  if (query.data?.length === 1 && params.get("all") !== "1")
    return <Navigate replace to={"/student/materials/" + query.data[0].id} />;
  return (
    <Stack className={styles.catalogPage} gap={24}>
      <Title order={1}>Материалы</Title>
      <Paper className={styles.library} flex={1}>
        <Stack>
          <Group justify="space-between">
            <Title order={2}>Мои курсы</Title>
            {query.data && (
              <Badge className={styles.badge}>
                Курсов: {query.data.length}
              </Badge>
            )}
          </Group>
          <CourseLoadState
            pending={query.isPending}
            error={query.error}
            onRetry={() => void query.refetch()}
          />
          {query.data?.length === 0 && (
            <Text c="dimmed">Репетитор пока не открыл ни одного курса.</Text>
          )}
          <SimpleGrid cols={{ base: 1, md: 2, xl: 3 }} spacing={16}>
            {query.data?.map((c) => {
              const course = family?.courses.find((row) => row.id === c.id);
              return (
                <CourseTile
                  key={c.id}
                  course={c}
                  to={"/student/materials/" + c.id}
                  details={
                    course
                      ? "Разделов: " +
                        course.sectionCount +
                        " · Пройдено " +
                        course.lessons.filter((l) => l.done).length +
                        " из " +
                        course.lessons.length +
                        " уроков"
                      : "Открыть курс"
                  }
                />
              );
            })}
          </SimpleGrid>
        </Stack>
      </Paper>
    </Stack>
  );
}
export function PublishedCourse() {
  const { courseId = "" } = useParams();
  const query = useQuery({
    queryKey: ["materials", "published", courseId],
    retry: false,
    queryFn: () =>
      api<
        Published & { completed: string[]; outline: Pick<Outline, "sections"> }
      >(`${root}/${courseId}`),
  });
  const navigate = useNavigate();
  const notify = useActionNotification();
  const homework = useMutation({
    mutationFn: (id: string) =>
      api<{ id: string }>(root + "/" + courseId + "/homework/" + id, "POST"),
    onSuccess: ({ id }) => {
      void navigate("/student/work/" + id);
    },
    onError: (error) => notify(error.message, "error"),
  });
  const activity = useMutation({
    mutationFn: ({ key, complete }: { key: string; complete: boolean }) =>
      api(root + "/" + courseId + "/lessons/" + key, "POST", { complete }),
    onSuccess: (_, input) => {
      if (input.complete) {
        void query.refetch();
        void client.invalidateQueries(familyWorks);
      }
    },
    onError: (error) => notify(error.message, "error"),
  });

  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const summary = useQuery(familyWorks);
  const user = useQuery(sessionQuery).data?.id;
  const family = summary.data;
  const course = family?.courses.find((c) => c.id === courseId);
  const lessons = course?.lessons ?? [];
  const index = lessons.findIndex((l) => l.path === params.get("lesson"));
  const lesson = lessons[index];
  const { mutate: visit } = activity;
  useEffect(() => {
    if (!lesson || !user) return;
    rememberLesson(courseId, user, lesson.id);
    visit({ key: lesson.id, complete: false });
  }, [courseId, user, lesson?.id, visit]);
  const [file, setFile] = useState("");
  if (!query.data || !course || !family)
    return (
      <Stack gap={20}>
        <PageBreadcrumbs
          parents={[{ label: "Все курсы", to: "/student/materials?all=1" }]}
          current={query.data?.title ?? "Курс"}
        />
        <CourseLoadState
          pending={query.isPending || summary.isPending}
          error={query.error ?? summary.error ?? new Error("Курс недоступен")}
          onRetry={() => {
            void query.refetch();
            void summary.refetch();
          }}
        />
      </Stack>
    );
  const path = "/student/materials/" + courseId;
  const breadcrumbs = (
    <PageBreadcrumbs
      parents={[
        { label: "Все курсы", to: "/student/materials?all=1" },
        ...(lesson ? [{ label: course.title, to: path }] : []),
      ]}
      current={lesson?.title ?? course.title}
    />
  );
  const node = lesson
    ? nodeAt(
        { ...query.data.outline, unclassified: [] },
        lesson.path.split(".").map(Number),
      ).node
    : null;
  if (node?.type === "lesson") {
    const url = (path: string) =>
      "/api/" +
      root +
      "/" +
      courseId +
      "/assets?" +
      new URLSearchParams({ path });
    const files = node.materials.filter((m) => m.type === "file");
    const preview = files.filter((m) =>
      /\.(pdf|docx?|pptx?|txt|md|png|jpe?g|webp|gif)$/i.test(m.path),
    );
    const selected =
      preview.find((m) => m.path === file) ??
      preview.find((m) => /\.pptx?$/i.test(m.path)) ??
      preview.find((m) => /презентац/i.test(m.title)) ??
      preview[0];
    const next = lessons[index + 1];
    const advance = () => {
      setFile("");
      setParams(next ? { lesson: next.path } : {});
    };
    return (
      <Stack gap={12} className={css.lessonPage}>
        {breadcrumbs}
        <Group justify="space-between">
          <Stack gap={4}>
            <Text size="sm" c="dimmed">
              {lesson.topic} · Урок {index + 1} из {lessons.length}
            </Text>
            <Title order={1}>{node.title}</Title>
          </Stack>
          {lesson.done && <Badge color="ink">Урок пройден</Badge>}
        </Group>
        <Box className={css.reader}>
          <Paper className={styles.library}>
            <Stack>
              {selected && (
                <LessonFile
                  key={selected.path}
                  preview
                  name={selected.title}
                  url={url(selected.path)}
                />
              )}
              {node.materials.map(
                (m, i) =>
                  m.type === "text" && (
                    <Stack key={i}>
                      <Title order={3}>{m.title}</Title>
                      <FormulaText value={m.markdown} />
                    </Stack>
                  ),
              )}
              {!selected && !node.materials.some((m) => m.type === "text") && (
                <Text c="dimmed">
                  {files.length
                    ? "Скачайте файл для просмотра."
                    : "В этом уроке нет материалов."}
                </Text>
              )}
            </Stack>
          </Paper>
          <Stack>
            {!!files.length && (
              <Paper className={styles.library}>
                <Stack gap="sm">
                  <Title order={2}>Материалы</Title>
                  {files.map((m) => (
                    <Group key={m.path} wrap="nowrap" gap={8}>
                      <UnstyledButton
                        className={css.file}
                        disabled={!preview.includes(m)}
                        data-active={selected === m || undefined}
                        onClick={() => setFile(m.path)}
                      >
                        {m.path.split("/").at(-1)}
                      </UnstyledButton>
                      <ActionIcon
                        component="a"
                        href={url(m.path)}
                        variant="light"
                        aria-label={"Скачать " + m.title}
                      >
                        <IconDownload size={18} />
                      </ActionIcon>
                    </Group>
                  ))}
                </Stack>
              </Paper>
            )}
            <Paper className={styles.library}>
              <Stack gap="sm">
                {lesson.tasks.length ? (
                  <>
                    <Title order={2}>Домашнее задание</Title>
                    {lesson.tasks.map((task, i) => {
                      const work = family.works.find(
                        (w) => w.homeworkId === task.id,
                      );
                      const expired =
                        !work &&
                        !!task.dueAt &&
                        Date.parse(task.dueAt) < Date.now();
                      return (
                        <Stack key={task.id} gap={6}>
                          <Text size="sm" fw={500}>
                            {lesson.tasks.length > 1
                              ? "ДЗ " + (i + 1) + " · "
                              : ""}
                            Вопросов: {task.count}
                            {task.dueAt &&
                              " · до " +
                                new Date(task.dueAt).toLocaleDateString(
                                  "ru-RU",
                                )}
                          </Text>
                          <Button
                            loading={
                              homework.isPending &&
                              homework.variables === task.id
                            }
                            disabled={expired || homework.isPending}
                            onClick={() =>
                              work
                                ? void navigate("/student/work/" + work.id)
                                : homework.mutate(task.id)
                            }
                          >
                            {work?.submittedAt
                              ? "Сдано · Открыть"
                              : expired
                                ? "Срок сдачи истёк"
                                : work?.startedAt
                                  ? "Продолжить ДЗ"
                                  : "Перейти к ДЗ"}
                          </Button>
                        </Stack>
                      );
                    })}
                  </>
                ) : (
                  !lesson.done && (
                    <Button
                      loading={activity.isPending}
                      onClick={() =>
                        activity.mutate(
                          { key: lesson.id, complete: true },
                          { onSuccess: advance },
                        )
                      }
                    >
                      Завершить урок
                    </Button>
                  )
                )}
                {(lesson.done || lesson.tasks.length > 0) && (
                  <Button
                    variant="light"
                    rightSection={<IconArrowRight size={16} />}
                    onClick={advance}
                  >
                    {next ? "Следующий урок" : "К содержанию"}
                  </Button>
                )}
              </Stack>
            </Paper>
          </Stack>
        </Box>
      </Stack>
    );
  }
  const results = family.works.filter(
    (w) =>
      w.reviewedAt &&
      w.score !== null &&
      w.maximum &&
      (w.homeworkId
        ? lessons.some((l) => l.tasks.some((t) => t.id === w.homeworkId))
        : w.courseTitle === course.title),
  );
  const done = lessons.filter((l) => l.done).length;
  const percent = Math.round((100 * done) / (lessons.length || 1));
  const resume = resumeLesson(course, user);
  return (
    <Stack gap={20}>
      {breadcrumbs}
      <Stack gap={4}>
        <Title order={1}>{course.title}</Title>
        <Text c="dimmed">
          {query.data.subject} · {query.data.direction} · Разделов:{" "}
          {query.data.outline.sections.length}
        </Text>
      </Stack>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Paper className={styles.library} bg="var(--element-accent)">
          <Group justify="space-between" wrap="nowrap">
            <Stack gap={10} miw={0}>
              <Text size="sm">
                Пройдено {done} из {lessons.length} уроков
              </Text>
              <Title order={2}>
                {resume?.title ?? (done ? "Курс пройден" : "Уроков пока нет")}
              </Title>
              {resume && (
                <Button
                  w="fit-content"
                  rightSection={<IconPlayerPlay size={16} />}
                  onClick={() => setParams({ lesson: resume.path })}
                >
                  Продолжить
                </Button>
              )}
            </Stack>
            <RingProgress
              size={106}
              thickness={8}
              rootColor="rgba(0,0,0,.09)"
              sections={[{ value: percent, color: "ink.9" }]}
              label={
                <Text ta="center" fw={600} size="xl">
                  {percent}%
                </Text>
              }
            />
          </Group>
        </Paper>
        <Paper className={styles.library}>
          <Stack gap="md">
            <Group justify="space-between">
              <Title order={2}>Мои результаты</Title>
              <Button
                component={Link}
                to="/student/works"
                variant="light"
                size="compact-sm"
              >
                Мои работы
              </Button>
            </Group>
            <SimpleGrid cols={2}>
              {[
                [results.length, "Проверено работ"],
                [
                  results.length
                    ? Math.round(
                        (results.reduce(
                          (sum, w) => sum + w.score! / w.maximum,
                          0,
                        ) *
                          100) /
                          results.length,
                      ) + "%"
                    : "—",
                  "Средний результат",
                ],
              ].map(([value, label]) => (
                <Stack key={label} gap={0}>
                  <Title order={2}>{value}</Title>
                  <Text size="sm" c="dimmed">
                    {label}
                  </Text>
                </Stack>
              ))}
            </SimpleGrid>
          </Stack>
        </Paper>
      </SimpleGrid>
      {!!lessons.length && (
        <Contents
          key={courseId}
          course={course}
          outline={query.data.outline}
          resume={resume?.path}
        />
      )}
    </Stack>
  );
}

function Contents({
  course,
  outline,
  resume,
}: {
  course: FamilyCourse;
  outline: Pick<Outline, "sections">;
  resume?: string;
}) {
  const topics = new Map<string, FamilyCourse["lessons"]>();
  for (const lesson of course.lessons) {
    const key = lesson.path.split(".").slice(0, -1).join(".");
    const group = topics.get(key) ?? [];
    group.push(lesson);
    topics.set(key, group);
  }
  const [choice, select] = useState("");
  const active = topics.has(choice)
    ? choice
    : (resume?.split(".").slice(0, -1).join(".") ?? [...topics.keys()][0]);
  const list = topics.get(active)!;
  return (
    <Box className={css.contents}>
      <Paper className={styles.library}>
        <Stack gap="sm">
          <Title order={2}>Содержание</Title>
          {[...topics].map(([key, rows]) => {
            const parts = key.split(".").map(Number);
            const labels = parts
              .slice(1)
              .map(
                (_, i) =>
                  nodeAt(
                    { ...outline, unclassified: [] },
                    parts.slice(0, i + 2),
                  ).node?.title,
              );
            const count = rows.filter((l) => l.done).length;
            return (
              <UnstyledButton
                className={css.topic}
                key={key}
                aria-pressed={active === key}
                onClick={() => select(key)}
              >
                <Stack gap={6}>
                  <Text size="xs" c="dimmed">
                    {outline.sections[parts[0]].title}
                  </Text>
                  <Group wrap="nowrap" justify="space-between">
                    <Text fw={600}>{labels.join(" / ") || "Уроки"}</Text>
                    <Text size="sm">
                      {count}/{rows.length}
                    </Text>
                  </Group>
                  <Progress
                    size={4}
                    color="ink.9"
                    bg="rgba(0,0,0,.09)"
                    value={(count * 100) / rows.length}
                  />
                </Stack>
              </UnstyledButton>
            );
          })}
        </Stack>
      </Paper>
      <Paper className={styles.library}>
        <Stack gap="xs">
          <Group mb={4} justify="space-between">
            <Title order={2}>{list[0].topic}</Title>
            <Badge className={styles.badge}>Уроков: {list.length}</Badge>
          </Group>
          {list.map((l) => (
            <UnstyledButton
              key={l.id}
              component={Link}
              to={"?lesson=" + l.path}
              className={css.lesson}
            >
              <Group wrap="nowrap">
                <Box
                  className={css.symbol}
                  bg={
                    l.path === resume || l.done
                      ? "var(--element-accent)"
                      : "var(--element-secondary)"
                  }
                >
                  {l.done ? (
                    <IconCheck size={20} />
                  ) : l.path === resume ? (
                    <IconPlayerPlay size={18} />
                  ) : (
                    <IconFileText size={18} />
                  )}
                </Box>
                <Stack flex={1} gap={2}>
                  <Text fw={600}>{l.title}</Text>
                  <Text size="sm" c="dimmed">
                    {l.done
                      ? "Пройден"
                      : l.path === resume
                        ? "Продолжить"
                        : "Открыть урок"}
                    {l.tasks.length > 0 && " · ДЗ: " + l.tasks.length}
                  </Text>
                </Stack>
                <IconArrowRight size={18} />
              </Group>
            </UnstyledButton>
          ))}
        </Stack>
      </Paper>
    </Box>
  );
}
