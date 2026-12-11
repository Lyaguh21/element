import { useActionNotification } from '@/shared/lib/use-action-notification';
import { Alert, Box, Button, Center, Group, Menu, Modal, Paper, SegmentedControl, Stack, Text, Textarea, TextInput, ThemeIcon, Title } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { assetUrl, courseQuery, coursesQuery, saveCourse } from '@/entities/course';
import { FormulaText } from '@/shared/ui/formula-text';
import type { Course, CourseNode, Material } from '@/entities/course';
import { nodeAt } from '../model/course-outline';
import { ArchiveDialog } from './archive-dialog';
import { CourseForm } from './course-form';
import { CourseTree } from './course-tree';
import { CourseTests } from './course-tests';
import { CourseSharing } from './course-sharing';
import { CourseLoadState } from './load-state';
import styles from './materials.module.css';

type EditAction = 'section' | 'folder' | 'lesson' | 'material';
const actionTitles: Record<EditAction, string> = {
  section: 'Создать раздел', folder: 'Создать подпапку', lesson: 'Создать урок', material: 'Добавить текст',
};

export function CoursePage() {
  const { courseId } = useParams();
  const query = useQuery(courseQuery(courseId ?? ''));
  return <Stack gap={20}>
    <Button component={Link} to="/materials" variant="subtle" size="compact-sm" h={30} px={0}
      w="fit-content" leftSection={<AssetIcon name="chevron-left" />}>Все курсы</Button>
    <CourseLoadState pending={query.isPending} error={query.error} onRetry={() => { void query.refetch(); }} />
    {query.data && <CourseEditor key={query.data.id} course={query.data} />}
  </Stack>;
}

function CourseEditor({ course }: { course: Course }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = requested === 'tests' || requested === 'participants' ? requested : 'contents';
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState<EditAction>();
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [materialIndex, setMaterialIndex] = useState<number>();
  const notify = useActionNotification();
  const current = nodeAt(course.outline, selected);
  const currentTitle = current.node?.title ?? current.section?.title;
  const activeLesson = current.node?.type === 'lesson' ? current.node : undefined;
  const currentMaterial = activeLesson && materialIndex !== undefined ? activeLesson.materials[materialIndex] : undefined;

  function refresh(updated: Course) {
    client.setQueryData(courseQuery(course.id).queryKey, { ...course, ...updated });
    void client.invalidateQueries({ queryKey: coursesQuery.queryKey, exact: true });
  }

  const save = useMutation({
    mutationFn: saveCourse,
    onSuccess: (updated) => {
      refresh(updated);
      notify('Курс обновлён');
      setEditing(false);
      setAction(undefined);
      setMaterialIndex(undefined);
    },
  });

  function addNode(title: string, markdown: string) {
    if (!action || !title || (action === 'material' && !markdown)) return;
    const outline = structuredClone(course.outline);
    const target = nodeAt(outline, selected);
    if (action === 'section') {
      outline.sections.push({ title, children: [] });
    } else if (action === 'material') {
      if (target.node?.type !== 'lesson') return;
      const material: Material = { type: 'text', title, markdown, sourcePath: currentMaterial?.type === 'text' ? currentMaterial.sourcePath : undefined };
      if (materialIndex === undefined) target.node.materials.push(material);
      else target.node.materials[materialIndex] = material;
    } else {
      if (!target.children) return;
      const node: CourseNode = action === 'folder' ? { type: 'folder', title, children: [] } : { type: 'lesson', title, materials: [] };
      target.children.push(node);
    }
    save.mutate({ ...course, outline }, { onSuccess: () => {
      if (action === 'section') setSelected([outline.sections.length - 1]);
      if (action === 'folder' || action === 'lesson') setSelected([...selected, (target.children?.length ?? 1) - 1]);
    } });
  }

  function openAction(next: EditAction, index?: number) {
    save.reset();
    setMaterialIndex(index);
    setAction(next);
  }

  return <>
    <Group justify="space-between">
      <Stack gap={4}><Title order={1}>{course.title}</Title><Text size="sm" c="dimmed">{course.subject} · {course.direction}</Text></Stack>
      <Button variant="light" onClick={() => { save.reset(); setEditing(true); }} leftSection={<AssetIcon name="course-edit" />}>Редактировать</Button>
    </Group>
    <SegmentedControl aria-label="Раздел курса" value={tab} onChange={(value) => setParams(value === 'contents' ? {} : { tab: value })}
      data={[{ value: 'contents', label: 'Содержание' }, { value: 'tests', label: 'Пробники' }, { value: 'participants', label: 'Участники' }]}
      classNames={{ root: styles.segments, indicator: styles.selected }} />
    {tab === 'tests' ? <CourseTests courseId={course.id} /> : tab === 'participants' ? <CourseSharing course={course} onChange={refresh} /> : <Box className={styles.detailGrid}>
      <Paper component="aside" className={styles.library}>
        <Stack gap={16}>
          <Group justify="space-between" gap={6}>
            <Text fw={500}>Структура курса</Text>
            <Menu shadow="md" position="bottom-end">
              <Menu.Target><Button variant="light" h={36} px={10}>Добавить</Button></Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={() => openAction('section')}>Новый раздел</Menu.Item>
                <Menu.Item onClick={() => openAction('folder')} disabled={!current.children}>Новая подпапка</Menu.Item>
                <Menu.Item onClick={() => openAction('lesson')} disabled={!current.children}>Новый урок</Menu.Item>
                <Menu.Item onClick={() => setImporting(true)} leftSection={<AssetIcon name="course-zip" />}>Импорт ZIP</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
          {course.outline.sections.length > 0 && <TextInput value={search} onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Поиск по темам и урокам" aria-label="Поиск по темам и урокам" leftSection={<AssetIcon name="search" />} />}
          <CourseTree key={search} outline={course.outline} selected={selected} search={search} select={setSelected} />
        </Stack>
      </Paper>
      <Paper className={styles.library}>
        {activeLesson ? <Stack gap={16}>
          <Group justify="space-between">
            <Stack gap={4}><Text size="xs" c="dimmed">{current.section?.title}</Text>
              <Title order={2}>{activeLesson.title}</Title>
              <Text size="sm" c="dimmed">Материалов: {activeLesson.materials.length}</Text>
            </Stack>
            <Button variant="light" onClick={() => openAction('material')}>Добавить текст</Button>
          </Group>
          {activeLesson.materials.map((material, index) => <Paper key={index} p={16} className={styles.secondary}>
            <Group justify="space-between">
              <Group gap={12} wrap="nowrap"><AssetIcon name="course-file" /><Text fw={500} size="sm">{material.title}</Text></Group>
              {material.type === 'file' ? <Button component="a" href={assetUrl(course.id, material.path)} variant="white" h={36}>Скачать</Button>
                : <Group gap={8}>
                  {material.sourcePath && <Button component="a" href={assetUrl(course.id, material.sourcePath)} variant="subtle" h={36}>Оригинал</Button>}
                  <Button variant="white" h={36} onClick={() => openAction('material', index)}>Редактировать</Button>
                </Group>}
            </Group>
            {material.type === 'text' && <Text component="div" size="sm" mt={8}><FormulaText value={material.markdown} /></Text>}
          </Paper>)}
          {!activeLesson.materials.length && <Text c="dimmed" size="sm">В уроке пока нет материалов.</Text>}
        </Stack> : <Center className={styles.empty}>
          <Stack align="center" gap={12} ta="center">
            <ThemeIcon size={64} bg="var(--element-accent)"><AssetIcon name={currentTitle ? 'course-folder' : 'course-zip'} /></ThemeIcon>
            <Title order={2}>{currentTitle ?? (course.outline.sections.length ? 'Выберите раздел или урок' : 'В курсе пока нет материалов')}</Title>
            {!currentTitle && <Text size="sm" c="dimmed">Загрузите ZIP-архив или создайте раздел вручную.</Text>}
            <Group justify="center" gap={8}>
              {current.children ? <><Button onClick={() => openAction('lesson')}>Создать урок</Button><Button variant="light" onClick={() => openAction('folder')}>Создать подпапку</Button></>
                : <><Button onClick={() => setImporting(true)}>Импорт ZIP</Button><Button variant="light" onClick={() => openAction('section')}>Создать раздел</Button></>}
            </Group>
          </Stack>
        </Center>}
        {course.outline.unclassified.length > 0 && <Stack mt={20} gap={6}>
          <Title order={3}>Файлы без раздела</Title>
          {course.outline.unclassified.map(({ path, reason }) => <Group key={path} justify="space-between">
            <Text size="sm">{path} — {reason}</Text><Button component="a" variant="light" href={assetUrl(course.id, path)} h={36}>Скачать</Button>
          </Group>)}
        </Stack>}
      </Paper>
    </Box>}
    {editing && <CourseForm initial={course} opened pending={save.isPending} error={save.error}
      onClose={() => setEditing(false)} onSubmit={(metadata) => save.mutate({ ...course, ...metadata })} />}
    {importing && <ArchiveDialog course={course} onClose={() => setImporting(false)} onImport={(updated) => {
      refresh(updated);
      notify('Курс обновлён');
      setImporting(false);
      notify('Материалы добавлены в курс');
    }} />}
    {!!action && <Modal opened onClose={() => { if (!save.isPending) setAction(undefined); }} centered size={610}
      padding={24} radius="xl" title={currentMaterial ? 'Редактировать материал' : actionTitles[action]}
      classNames={{ content: styles.surface, header: styles.surface, title: styles.modalTitle }}
      closeButtonProps={{ 'aria-label': 'Закрыть', icon: <AssetIcon name="course-close" /> }}>
      <Stack gap={16} renderRoot={(props) => <form {...props} onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        addNode(String(form.get('title') ?? '').trim(), String(form.get('markdown') ?? '').trim());
      }} />}>
        <TextInput name="title" label="Название" required maxLength={160} defaultValue={currentMaterial?.title} />
        {action === 'material' && <Textarea name="markdown" label="Текст материала" minRows={6} required maxLength={100_000}
          defaultValue={currentMaterial?.type === 'text' ? currentMaterial.markdown : undefined} />}
        {save.error && <Alert color="red" role="alert">{save.error.message}</Alert>}
        <Group justify="flex-end">
          <Button variant="light" onClick={() => setAction(undefined)} disabled={save.isPending}>Отмена</Button>
          <Button type="submit" loading={save.isPending}>Сохранить</Button>
        </Group>
      </Stack>
    </Modal>}
  </>;
}
