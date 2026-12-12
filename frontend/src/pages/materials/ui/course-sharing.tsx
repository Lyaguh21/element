import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  ActionIcon,
  Alert,
  Avatar,
  Badge,
  Button,
  Group,
  Menu,
  Modal,
  MultiSelect,
  Paper,
  Progress,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { IconDots, IconPlus, IconSearch } from "@tabler/icons-react";
import { Link } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useDirectoryQuery } from "@/entities/student-directory";
import { api } from "@/shared/api/http";
import type { Course } from "@/entities/course";
import styles from "./materials.module.css";

export function CourseSharing({
  course,
  onChange,
}: {
  course: Course;
  onChange: (updated: Course) => void;
}) {
  const directory = useDirectoryQuery();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const ids = course.studentIds ?? [];
  const students = directory.data?.students ?? [];
  const members = students.filter((student) => ids.includes(student.id));
  const progress = useQuery({
    queryKey: ["course-progress", course.id, course.version],
    queryFn: () =>
      api<
        {
          studentId: string;
          done: number;
          total: number;
          lastActivity: string | null;
        }[]
      >("learning/courses/" + course.id + "/progress"),
  });
  const notify = useActionNotification();
  const save = useMutation({
    mutationFn: (studentIds: string[]) =>
      api<{ version: number; studentIds: string[] }>(
        "learning/courses/" + course.id + "/enrollment",
        "PUT",
        {
          version: course.version,
          studentIds,
        },
      ),
    onSuccess: (result) => {
      onChange({ ...course, ...result });
      setAdding(false);
      setSelected([]);
      notify("Участники обновлены");
    },
    onError: (error) => notify(error.message, "error"),
  });
  const filtered = members.filter((student) =>
    student.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <Paper className={styles.library} mih="calc(100dvh - 235px)">
      <Stack gap={16}>
        <Group justify="space-between">
          <Stack gap={4}>
            <Title order={2}>Участники курса</Title>
            <Text c="dimmed" size="sm">
              Список учеников с доступом и их прогресс по урокам.
            </Text>
          </Stack>
          <Button
            rightSection={<IconPlus size={16} />}
            onClick={() => setAdding(true)}
          >
            Добавить
          </Button>
        </Group>
        <Group justify="space-between">
          <TextInput
            w={290}
            maw="100%"
            leftSection={<IconSearch size={18} />}
            placeholder="Найти ученика"
            aria-label="Найти ученика"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <Badge className={styles.badge}>
            {members.length}{" "}
            {new Intl.PluralRules("ru").select(members.length) === "one"
              ? "ученик"
              : new Intl.PluralRules("ru").select(members.length) === "few"
                ? "ученика"
                : "учеников"}
          </Badge>
        </Group>
        {(directory.error || progress.error) && (
          <Alert color="red">
            {(directory.error ?? progress.error)?.message}
          </Alert>
        )}
        <Table.ScrollContainer minWidth={610}>
          <Table verticalSpacing="md" horizontalSpacing={0}>
            <Table.Thead>
              <Table.Tr>
                {["Ученик", "Прогресс", "Последняя активность", ""].map(
                  (label) => (
                    <Table.Th key={label} c="dimmed" fw={400} fz="xs">
                      {label}
                    </Table.Th>
                  ),
                )}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filtered.map((student) => {
                const row = progress.data?.find(
                  (item) => item.studentId === student.id,
                );
                const percent = row?.total
                  ? Math.round((row.done * 100) / row.total)
                  : 0;
                return (
                  <Table.Tr key={student.id}>
                    <Table.Td>
                      <Group gap={8}>
                        <Avatar
                          name={student.name}
                          size={36}
                          radius="md"
                          bg="var(--element-secondary)"
                          c="black"
                        />
                        <Text fw={500} size="sm">
                          {student.name}
                        </Text>
                      </Group>
                    </Table.Td>
                    <Table.Td w={165}>
                      {row ? (
                        <Stack gap={4} w={140}>
                          <Text size="xs" fw={600}>
                            {percent}% · {row.done} из {row.total}
                          </Text>
                          <Progress
                            value={percent}
                            size={5}
                            color="var(--element-ink)"
                          />
                        </Stack>
                      ) : (
                        "—"
                      )}
                    </Table.Td>
                    <Table.Td w={170} c="dimmed">
                      {row?.lastActivity
                        ? new Date(row.lastActivity).toLocaleDateString(
                            "ru-RU",
                            {
                              day: "numeric",
                              month: "long",
                              timeZone: "Europe/Moscow",
                            },
                          )
                        : "Нет активности"}
                    </Table.Td>
                    <Table.Td w={32}>
                      <Menu position="bottom-end">
                        <Menu.Target>
                          <ActionIcon
                            aria-label={"Действия · " + student.name}
                            variant="subtle"
                          >
                            <IconDots size={20} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item
                            component={Link}
                            to={"/students/" + student.id}
                          >
                            Открыть профиль
                          </Menu.Item>
                          <Menu.Item
                            color="red"
                            disabled={save.isPending}
                            onClick={() => {
                              if (
                                window.confirm(
                                  "Закрыть доступ к курсу для " +
                                    student.name +
                                    "? Прогресс будет удалён.",
                                )
                              )
                                save.mutate(
                                  ids.filter((id) => id !== student.id),
                                );
                            }}
                          >
                            Удалить из курса
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {!filtered.length && !directory.isPending && (
          <Text size="sm" c="dimmed">
            {search ? "Совпадений нет" : "Пока нет участников"}
          </Text>
        )}
      </Stack>
      <Modal
        opened={adding}
        onClose={() => setAdding(false)}
        centered
        title="Добавить участников"
      >
        <Stack>
          <MultiSelect
            searchable
            label="Ученики"
            placeholder="Выберите учеников"
            value={selected}
            onChange={setSelected}
            nothingFoundMessage="Нет доступных учеников"
            data={students
              .filter((item) => !item.archived && !ids.includes(item.id))
              .map((item) => ({ value: item.id, label: item.name }))}
          />
          <Button
            disabled={!selected.length}
            loading={save.isPending}
            onClick={() => save.mutate([...ids, ...selected])}
          >
            Добавить
          </Button>
        </Stack>
      </Modal>
    </Paper>
  );
}
