import { CourseTile } from "./course-tile";
import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  Group,
  Paper,
  Stack,
  Text,
  Title,
  Button,
  SimpleGrid,
  Badge,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { coursesQuery, createCourse, courseQuery } from "@/entities/course";
import { CourseForm } from "./course-form";
import { CourseLoadState } from "./load-state";
import { lessonCount } from "../model/course-outline";
import styles from "./materials.module.css";

export function MaterialsPage() {
  const notify = useActionNotification();
  const query = useQuery(coursesQuery);
  const client = useQueryClient();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const create = useMutation({
    mutationFn: createCourse,
    onSuccess: (course) => {
      notify("Курс создан");
      client.setQueryData(courseQuery(course.id).queryKey, course);
      void client.invalidateQueries(coursesQuery);
      void navigate(`/materials/courses/${course.id}`);
    },
  });

  return (
    <Stack gap={24} className={styles.catalogPage}>
      <Group justify="space-between">
        <Stack gap={4}>
          <Title order={1}>Материалы</Title>
          <Text size="sm" c="dimmed">
            Личная база знаний преподавателя
          </Text>
        </Stack>
        <Group>
          {query.isSuccess && (
            <Button
              onClick={() => setCreating(true)}
              rightSection={<AssetIcon name="course-plus" />}
            >
              Создать курс
            </Button>
          )}
        </Group>
      </Group>
      <Paper className={styles.library} flex={1}>
        <Stack gap={16}>
          <Group justify="space-between">
            <Stack gap={4}>
              <Title order={2}>Мои курсы</Title>
              {query.isSuccess && (
                <Text size="sm" c="dimmed">
                  Откройте курс, чтобы посмотреть уроки и материалы.
                </Text>
              )}
            </Stack>
            {query.isSuccess && (
              <Badge className={styles.badge}>
                Курсов: {query.data.length}
              </Badge>
            )}
          </Group>
          <CourseLoadState
            pending={query.isPending}
            error={query.error}
            onRetry={() => {
              void query.refetch();
            }}
          />
          {query.isSuccess &&
            (query.data.length ? (
              <SimpleGrid cols={{ base: 1, md: 2, xl: 3 }} spacing={16}>
                {query.data.map((course) => (
                  <CourseTile
                    key={course.id}
                    course={course}
                    to={`/materials/courses/${course.id}`}
                    details={
                      <>
                        Разделов: {course.outline.sections.length} · Уроков:{" "}
                        {course.outline.sections.reduce(
                          (sum, section) => sum + lessonCount(section.children),
                          0,
                        )}
                      </>
                    }
                  />
                ))}
              </SimpleGrid>
            ) : (
              <Text c="dimmed" size="sm">
                Создайте первый курс, чтобы добавить уроки и материалы.
              </Text>
            ))}
        </Stack>
      </Paper>
      <CourseForm
        opened={creating}
        pending={create.isPending}
        error={create.error}
        onSubmit={create.mutate}
        onClose={() => {
          setCreating(false);
          create.reset();
        }}
      />
    </Stack>
  );
}
