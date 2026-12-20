import { useDirectoryQuery } from "@/entities/student-directory";
import { courseQuery } from "@/entities/course";
import { issueWork, teacherWorks } from "@/entities/work";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import type { CourseTest } from "../api/tests";
import {
  Alert,
  Button,
  Group,
  Modal,
  MultiSelect,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { newTest, testsQuery } from "../api/tests";
import { CourseLoadState } from "./load-state";
import styles from "./materials.module.css";

export function CourseTests({ courseId }: { courseId: string }) {
  const query = useQuery(testsQuery(courseId));
  const [opened, setOpened] = useState(false);
  const [issuing, setIssuing] =
    useState<
      Pick<CourseTest, "id" | "title" | "availableUntil" | "durationMinutes">
    >();
  const navigate = useNavigate();
  const client = useQueryClient();
  const create = useMutation({
    mutationFn: (title: string) => newTest(courseId, title),
    onSuccess: ({ id }) => {
      void client.invalidateQueries(testsQuery(courseId));
      void navigate(`/materials/courses/${courseId}/tests/${id}`);
    },
  });
  return (
    <Paper className={styles.library}>
      <Stack gap={16}>
        <Group justify="space-between">
          <Title order={2}>Пробники</Title>
          <Button
            rightSection={<AssetIcon name="course-plus" />}
            onClick={() => setOpened(true)}
          >
            Создать пробник
          </Button>
        </Group>
        <CourseLoadState
          pending={query.isPending}
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
        {query.data?.length === 0 && (
          <Text size="sm" c="dimmed">
            В курсе пока нет пробников.
          </Text>
        )}
        {query.data?.map((test) => (
          <Paper key={test.id} p={14} className={styles.secondary}>
            <Group justify="space-between">
              <Stack gap={4}>
                <Text fw={500}>{test.title}</Text>
                <Text size="xs" c="dimmed">
                  {test.durationMinutes
                    ? test.durationMinutes + " мин"
                    : "Без времени"}
                </Text>
              </Stack>
              <Group gap="xs">
                <Button onClick={() => setIssuing(test)}>
                  Выдать участникам
                </Button>
                <Button
                  component={Link}
                  to={`/materials/courses/${courseId}/tests/${test.id}`}
                  variant="light"
                >
                  Открыть
                </Button>
              </Group>
            </Group>
          </Paper>
        ))}
      </Stack>
      {issuing && (
        <IssueMock
          courseId={courseId}
          test={issuing}
          close={() => setIssuing(undefined)}
        />
      )}
      <Modal
        opened={opened}
        onClose={() => {
          if (!create.isPending) {
            setOpened(false);
            create.reset();
          }
        }}
        title="Создать пробник"
        centered
        radius="xl"
      >
        <Stack
          gap={16}
          renderRoot={(props) => (
            <form
              {...props}
              onSubmit={(event) => {
                event.preventDefault();
                const title = String(
                  new FormData(event.currentTarget).get("title") ?? "",
                ).trim();
                if (title) create.mutate(title);
              }}
            />
          )}
        >
          <TextInput
            name="title"
            placeholder="Например, Итоговый пробник"
            label="Название пробника"
            required
            maxLength={160}
          />
          {create.error && (
            <Alert color="red" role="alert">
              {create.error.message}
            </Alert>
          )}
          <Button type="submit" loading={create.isPending}>
            Создать
          </Button>
        </Stack>
      </Modal>
    </Paper>
  );
}

function IssueMock({
  courseId,
  test,
  close,
}: {
  courseId: string;
  test: Pick<CourseTest, "id" | "title" | "availableUntil" | "durationMinutes">;
  close: () => void;
}) {
  const course = useQuery(courseQuery(courseId));
  const directory = useDirectoryQuery();
  const client = useQueryClient();
  const notify = useActionNotification();
  const members =
    directory.data?.students
      .filter((s) => course.data?.studentIds?.includes(s.id))
      .map((s) => ({ value: s.id, label: s.name })) ?? [];
  const [selected, setSelected] = useState<string[]>([]);
  const due = test.availableUntil?.slice(0, 10);
  const issue = useMutation({
    mutationFn: () =>
      issueWork({
        testId: test.id,
        studentIds: selected,
        groupIds: [],
        dueAt: due ? new Date(due + "T23:59:59+03:00").toISOString() : null,
        timed: !!test.durationMinutes,
      }),
    onSuccess: ({ recipients }) => {
      void client.invalidateQueries(teacherWorks);
      notify("Пробник выдан. Получателей — " + recipients);
      close();
    },
  });
  return (
    <Modal
      opened
      centered
      radius="xl"
      title="Выдать пробник"
      onClose={() => {
        if (!issue.isPending) close();
      }}
    >
      <Stack>
        <Text fw={600}>{test.title}</Text>
        <Text size="sm" c="dimmed">
          {test.durationMinutes ? test.durationMinutes + " мин" : "Без времени"}
          {due &&
            " · до " +
              due.split("-").reverse().join(".") +
              " включительно (МСК)"}
        </Text>
        {course.error || directory.error ? (
          <Alert color="red">Не удалось загрузить участников</Alert>
        ) : course.isPending || directory.isPending ? (
          <Text>Загрузка участников…</Text>
        ) : members.length ? (
          <>
            <MultiSelect
              searchable
              clearable
              label="Участники курса"
              placeholder="Выберите учеников"
              data={members}
              value={selected}
              onChange={setSelected}
              disabled={issue.isPending}
              maxValues={100}
            />
            <Group justify="space-between">
              <Button
                variant="light"
                disabled={issue.isPending || members.length > 100}
                onClick={() => setSelected(members.map((m) => m.value))}
              >
                Выбрать всех
              </Button>
              <Button
                disabled={
                  !selected.length ||
                  selected.some((id) => !members.some((m) => m.value === id))
                }
                loading={issue.isPending}
                onClick={() => issue.mutate()}
              >
                Выдать ({selected.length})
              </Button>
            </Group>
          </>
        ) : (
          <Text>Сначала добавьте учеников на вкладке «Участники».</Text>
        )}
        {issue.error && <Alert color="red">{issue.error.message}</Alert>}
      </Stack>
    </Modal>
  );
}
