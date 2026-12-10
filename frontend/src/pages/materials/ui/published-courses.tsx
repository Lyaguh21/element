import { Button, Group, Paper, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '@/shared/api/http';
import { AssetIcon } from '@/shared/ui/asset-icon';
import type { Metadata, Outline } from '@/entities/course';
import { FormulaText } from '@/shared/ui/formula-text';
import { nodeAt } from '../model/course-outline';
import { CourseLoadState } from './load-state';
import { CourseTree } from './course-tree';
import styles from './materials.module.css';

const root = 'learning/student/courses';
type Published = Metadata & { id: string };
const publishedQuery = queryOptions({ queryKey: ['materials', 'published'], retry: false, queryFn: () => api<Published[]>(root) });

export function PublishedCourses() {
  const query = useQuery(publishedQuery);
  return <Stack gap={20}>
    <Title order={1}>Мои материалы</Title>
    <CourseLoadState pending={query.isPending} error={query.error} onRetry={() => { void query.refetch(); }} />
    <Paper className={styles.library}>
      <Stack gap={12}>
        {query.data?.length === 0 && <Text size="sm" c="dimmed">Репетитор пока не открыл ни одного курса.</Text>}
        {query.data?.map((course) => <UnstyledButton key={course.id} component={Link} to={`/student/materials/${course.id}`} className={styles.secondary} p={16}>
          <Group justify="space-between"><Stack gap={2}><Text fw={500}>{course.title}</Text><Text size="sm" c="dimmed">{course.subject} · {course.direction}</Text></Stack>
            <AssetIcon name="chevron-right" /></Group>
        </UnstyledButton>)}
      </Stack>
    </Paper>
  </Stack>;
}

export function PublishedCourse() {
  const { courseId = '' } = useParams();
  const query = useQuery({
    queryKey: ['materials', 'published', courseId], retry: false,
    queryFn: () => api<Published & { outline: Pick<Outline, 'sections'> }>(`${root}/${courseId}`),
  });
  const [selected, setSelected] = useState<number[]>([]);
  const outline: Outline = { unclassified: [], sections: query.data?.outline.sections ?? [] };
  const current = nodeAt(outline, selected);
  const url = (path: string) => `/api/${root}/${courseId}/assets?${new URLSearchParams({ path })}`;

  return <Stack gap={20}>
    <Button component={Link} to="/student/materials" variant="subtle" w="fit-content" leftSection={<AssetIcon name="chevron-left" />}>Все курсы</Button>
    <CourseLoadState pending={query.isPending} error={query.error} onRetry={() => { void query.refetch(); }} />
    {query.data && <>
      <Title order={1}>{query.data.title}</Title>
      <Group align="stretch" gap={16}>
        <Paper className={styles.library} w={300} maw="100%">
          <Stack gap={14}><Title order={2}>Содержание</Title><CourseTree outline={outline} selected={selected} search="" select={setSelected} /></Stack>
        </Paper>
        <Paper className={styles.library} flex={1} miw={230}>
          {current.node?.type === 'lesson' ? <Stack gap={16}>
            <Title order={2}>{current.node.title}</Title>
            {!current.node.materials.length && <Text size="sm" c="dimmed">В уроке пока нет материалов.</Text>}
            {current.node.materials.map((material, index) => <Paper p={16} className={styles.secondary} key={index}>
              <Stack gap={8}><Text fw={500}>{material.title}</Text>
                {material.type === 'file' ? <Button component="a" href={url(material.path)} variant="white" w="fit-content">Скачать</Button>
                  : <FormulaText value={material.markdown} />}</Stack>
            </Paper>)}
          </Stack> : <Text c="dimmed" size="sm">Выберите урок в содержании курса.</Text>}
        </Paper>
      </Group>
    </>}
  </Stack>;
}
