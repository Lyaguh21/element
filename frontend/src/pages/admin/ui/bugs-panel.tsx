import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/admin-api";
import type { Bug, BugStatus } from "../api/admin-api";
import styles from "./admin.module.css";

const bugKey = ["admin", "bug-reports"] as const;
const statuses = [
  { value: "OPEN", label: "Новые" },
  { value: "IN_PROGRESS", label: "В работе" },
  { value: "RESOLVED", label: "Закрытые" },
];
const statusNames: Record<BugStatus, string> = {
  OPEN: "Новый",
  IN_PROGRESS: "В работе",
  RESOLVED: "Закрыт",
};
const date = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function BugsPanel() {
  const client = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: bugKey,
    queryFn: () => api<Bug[]>("admin/bug-reports"),
    retry: false,
  });
  const [status, setStatus] = useState("OPEN");
  const [active, setActive] = useState<Bug>();
  const save = useMutation({
    mutationFn: ({
      id,
      status,
      note,
    }: {
      id: string;
      status: string;
      note: string;
    }) => api(`admin/bug-reports/${id}`, "PUT", { status, note }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: bugKey });
      setActive(undefined);
    },
  });
  const reports = (data ?? []).filter(
    (bug) => status === "all" || bug.status === status,
  );

  return (
    <Stack gap={12}>
      <SegmentedControl
        aria-label="Статус баг-репортов"
        value={status}
        onChange={setStatus}
        data={[...statuses, { value: "all", label: "Все" }]}
        classNames={{ root: styles.segments, indicator: styles.indicator }}
      />
      {isPending && <Text role="status">Загружаем баг-репорты…</Text>}
      {error && (
        <Alert color="red" role="alert">
          {error.message}
        </Alert>
      )}
      {data && !reports.length && (
        <Paper className={styles.panel}>
          <Text c="dimmed">В этой очереди пока пусто</Text>
        </Paper>
      )}
      {reports.map((bug) => (
        <Paper key={bug.id} className={styles.panel}>
          <Group justify="space-between" align="start">
            <Stack gap={6}>
              <Group gap={8}>
                <Title order={2} size="h3">
                  {bug.title}
                </Title>
                <Badge color="ink.1" variant="filled" c="ink.9">
                  {statusNames[bug.status]}
                </Badge>
              </Group>
              <Text size="xs" c="dimmed">
                {bug.reporter.name} · {bug.reporter.login} ·{" "}
                {date.format(new Date(bug.createdAt))}
              </Text>
              <Text size="sm" lineClamp={2}>
                {bug.description}
              </Text>
            </Stack>
            <Button
              variant="light"
              onClick={() => {
                save.reset();
                setActive(bug);
              }}
            >
              Разобрать
            </Button>
          </Group>
        </Paper>
      ))}
      <Modal
        opened={!!active}
        onClose={() => setActive(undefined)}
        centered
        radius="xl"
        title={active?.title}
      >
        {active && (
          <Stack
            key={active.id}
            gap={16}
            renderRoot={(props) => (
              <form
                {...props}
                onSubmit={(event) => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  save.mutate({
                    id: active.id,
                    status: String(values.get("status")),
                    note: String(values.get("note")).trim(),
                  });
                }}
              />
            )}
          >
            <Text className={styles.description}>{active.description}</Text>
            <Select
              name="status"
              label="Статус"
              defaultValue={active.status}
              allowDeselect={false}
              data={Object.entries(statusNames).map(([value, label]) => ({
                value,
                label,
              }))}
            />
            <Textarea
              name="note"
              label="Заметка администратора"
              defaultValue={active.note}
              minRows={3}
              maxLength={2000}
            />
            {save.isError && (
              <Alert color="red" role="alert">
                {save.error.message}
              </Alert>
            )}
            <Button type="submit" loading={save.isPending}>
              Сохранить
            </Button>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}
