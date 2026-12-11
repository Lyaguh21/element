import { useActionNotification } from '@/shared/lib/use-action-notification';
import { Alert, Button, Group, MultiSelect, Paper, Stack, Text, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useDirectoryQuery } from '@/entities/student-directory';
import { api } from '@/shared/api/http';
import type { Course } from '@/entities/course';
import styles from './materials.module.css';

export function CourseSharing({ course, onChange }: { course: Course; onChange: (updated: Course) => void }) {
  const directory = useDirectoryQuery();
  const [selected, setSelected] = useState(course.studentIds ?? []);
  const notify = useActionNotification();
  const save = useMutation({
    mutationFn: () => api<{ version: number; studentIds: string[] }>(`learning/courses/${course.id}/enrollment`, 'PUT', {
      version: course.version, studentIds: selected,
    }),
    onSuccess: ({ studentIds, version }) => { onChange({ ...course, studentIds, version }); notify('Участники сохранены'); },
  });
  const publish = useMutation({
    mutationFn: (published: boolean) => api<{ version: number; published: boolean }>(`learning/courses/${course.id}/publication`, 'PUT', {
      version: course.version, published,
    }),
    onSuccess: ({ published, version }) => { onChange({ ...course, published, version }); notify(published ? 'Материалы опубликованы' : 'Материалы скрыты'); },
  });
  const busy = save.isPending || publish.isPending;
  return <Paper className={styles.library}>
    <Stack gap={16} maw={650}>
      <Title order={2}>Участники курса</Title>
      <MultiSelect label="Ученики с доступом к курсу" searchable value={selected} onChange={setSelected}
        disabled={busy || !directory.data}
        data={(directory.data?.students ?? []).filter((student) => !student.archived || selected.includes(student.id))
          .map(({ id, name, archived }) => ({ value: id, label: archived ? `${name} (архив)` : name, disabled: archived }))} />
      <Group><Button loading={save.isPending} disabled={publish.isPending || !directory.data} onClick={() => save.mutate()}>Сохранить участников</Button></Group>
      <Title order={2}>Публикация</Title>
      <Text size="sm" c="dimmed">{course.published
        ? 'Участники видят опубликованную версию. После правок опубликуйте материалы снова.'
        : 'Материалы появятся у участников после публикации.'}</Text>
      <Group>
        <Button loading={publish.isPending} disabled={save.isPending} onClick={() => publish.mutate(true)}>
          {course.published ? 'Опубликовать изменения' : 'Опубликовать материалы'}
        </Button>
        {course.published && <Button variant="light" disabled={busy} onClick={() => publish.mutate(false)}>Скрыть материалы</Button>}
      </Group>
      {(save.error || publish.error || directory.error) && <Alert color="red" role="alert">{(save.error ?? publish.error ?? directory.error)?.message}</Alert>}
    </Stack>
  </Paper>;
}
