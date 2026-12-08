import { Button, Divider, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { Link, useSearchParams } from 'react-router';
import { cabinetQuery } from '@/shared/api/cabinet';
import type { Cabinet } from '@/shared/api/cabinet';

function rowsFor(path: string, data: Cabinet) {
  switch (path) {
    case '/students': return data.students;
    case '/schedule': return data.lessons.map(({ id, title, group, start, end }) => ({
      id, title, description: `${start}–${end} · ${group}`,
    }));
    case '/materials': return data.materials;
    case '/assignments': return data.deadlines.map(({ id, title, description, value }) => ({
      id, title, description: `${description} · ${value}`,
    }));
    case '/finances': return data.payments.map(({ id, title, description, value }) => ({
      id, title, description: `${description} · ${value}`,
    }));
    case '/analytics': return data.week.metrics.map(({ label, value }) => ({
      id: label, title: value, description: label,
    }));
    default: return [];
  }
}

export function SectionPage({ path, title }: { path?: string; title: string }) {
  const [params] = useSearchParams();
  const { data, isError } = useQuery(cabinetQuery);
  const rows = path && data ? rowsFor(path, data) : [];
  const selected = rows.find(({ id }) => id === params.get('item'));

  return (
    <Paper bg="var(--element-surface)" radius="xl" p={24}>
      <Stack gap={20}>
        <Group justify="space-between">
          <Title order={1}>{title}</Title>
          {selected && path && <Button component={Link} to={path} variant="light">Показать все</Button>}
        </Group>
        {!path && <Button component={Link} to="/" w="fit-content">На главную</Button>}
        {path && isError && <Text role="alert">Не удалось загрузить данные</Text>}
        {path && !data && !isError && <Text role="status">Загружаем данные…</Text>}
        <Stack gap={12}>
          {(selected ? [selected] : rows).map(({ id, title, description }, index) => (
            <Fragment key={id}>
              {index > 0 && <Divider />}
              <Stack gap={4}>
                <Text fw={500}>{title}</Text>
                <Text size="sm" c="dimmed">{description}</Text>
              </Stack>
            </Fragment>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}
