import {
  Alert,
  Button,
  Group,
  Modal,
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
        {query.data?.map(({ id, title, durationMinutes }) => (
          <Paper key={id} p={14} className={styles.secondary}>
            <Group justify="space-between">
              <Stack gap={4}>
                <Text fw={500}>{title}</Text>
                <Text size="xs" c="dimmed">
                  {durationMinutes ? durationMinutes + " мин" : "Без времени"}
                </Text>
              </Stack>
              <Button
                component={Link}
                to={`/materials/courses/${courseId}/tests/${id}`}
                variant="light"
              >
                Открыть
              </Button>
            </Group>
          </Paper>
        ))}
      </Stack>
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
