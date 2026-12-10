import { Button, Divider, Group, Modal, NumberInput, Paper, SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useStudentDirectory } from '@/entities/student-directory';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { dayKey } from '../model/calendar-dates';
import { useLessons } from '../model/lessons';
import type { Lesson, Occurrence } from '../model/lessons';
import styles from './schedule.module.css';

export function LessonForm({ date, current, onClose }: { date: Date; current?: Occurrence; onClose: () => void }) {
  const [kind, setKind] = useState<Lesson['kind']>(current?.lesson.kind ?? 'student');
  const [scope, setScope] = useState('one');
  const { students, groups } = useStudentDirectory();
  const { save, remove } = useLessons();
  const source = scope === 'all' ? current?.series : current?.lesson;
  const initialDate = scope === 'all' && source ? new Date(source.start) : date;
  const recipients = (kind === 'group' ? groups : students.filter(({ archived }) => !archived))
    .map(({ id, name }) => ({ value: id, label: name }));
  const [recipient, setRecipient] = useState(source?.recipient || null);
  const suggestedDuration = students.find(({ id }) => id === recipient)?.duration || '60';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? '').trim();
    const start = new Date(`${read('date')}T${read('time')}`);
    const duration = Number(read('duration'));
    const recipientName = recipients.find(({ value }) => value === recipient)?.label;
    const title = read('title') || recipientName;
    if (!title || (kind !== 'trial' && !recipientName && !(source?.kind === kind && !source.recipient)) || !Number.isFinite(start.getTime()) || duration < 15 || duration > 360) return;
    save({
      id: source?.id ?? crypto.randomUUID(),
      kind, title, recipient: kind === 'trial' ? '' : recipient ?? '', duration,
      start: start.toISOString(),
      weekly: !current?.series || scope === 'all' ? form.has('weekly') : false,
      charge: source?.charge ?? Number(students.find(({ id }) => id === recipient)?.price ?? 0),
      received: source?.received ?? 0,
    }, scope === 'one' && current?.series ? current.key : undefined);
    onClose();
  }

  return <Modal opened onClose={onClose} size={620} centered radius="xl" padding={24} closeButtonProps={{ 'aria-label': 'Закрыть', icon: <AssetIcon name="lesson-close" /> }}
    title={current ? 'Занятие' : 'Создание занятия'} classNames={{ content: styles.surface, header: styles.surface, title: styles.formTitle }}>
    <Stack gap={16} renderRoot={(props) => <form {...props} onSubmit={submit} />}>
      {current?.series && <SegmentedControl aria-label="Область изменения" value={scope} onChange={setScope}
        data={[{ value: 'one', label: 'Это занятие' }, { value: 'all', label: 'Вся серия' }]} />}
      <SegmentedControl fullWidth aria-label="Тип занятия" value={kind} onChange={(value) => { setKind(value as Lesson['kind']); setRecipient(null); }}
        data={[{ value: 'student', label: 'Ученик' }, { value: 'group', label: 'Группа' }, { value: 'trial', label: 'Пробное' }]}
        classNames={{ indicator: styles.highlight, root: styles.secondary }} />
      {kind !== 'trial' && <Select searchable label={kind === 'group' ? 'Группа' : 'Ученик'} placeholder="Начните вводить имя"
        required={!source || source.kind !== kind || !!source.recipient} data={recipients} value={recipient} onChange={setRecipient} leftSection={<AssetIcon name="search" />}
        rightSection={<AssetIcon name="chevron-down" />} nothingFoundMessage="Совпадений нет" />}
      {(kind === 'trial' || current) && <TextInput key={source?.id ?? 'new'} name="title" required={kind === 'trial'} label="Название" defaultValue={source?.title} />}
      <SimpleGrid key={scope} cols={{ base: 1, xs: 3 }} spacing={12}>
        <TextInput name="date" label="Дата" type="date" defaultValue={dayKey(initialDate)} required leftSection={<AssetIcon name="lesson-date" />} />
        <TextInput name="time" label="Начало" type="time" defaultValue={initialDate.toTimeString().slice(0, 5)} required leftSection={<AssetIcon name="lesson-clock" />} />
        <NumberInput key={recipient} name="duration" label="Длительность" min={15} max={360} clampBehavior="none" step={15} suffix=" мин" required
          defaultValue={source?.duration ?? Number(suggestedDuration)} leftSection={<AssetIcon name="lesson-hourglass" />} />
      </SimpleGrid>
      {(!current?.series || scope === 'all') && <Paper className={styles.secondary} p={14}>
        <Group justify="space-between" wrap="nowrap">
          <Group wrap="nowrap"><AssetIcon name="lesson-repeat" /><Stack gap={2}>
            <Text size="sm" fw={500}>Повторять каждую неделю</Text>
            <Text size="xs" c="dimmed">В тот же день недели и время</Text>
          </Stack></Group>
          <Switch name="weekly" aria-label="Повторять каждую неделю" defaultChecked={source?.weekly} />
        </Group>
      </Paper>}
      <Divider />
      <Group justify={current ? 'space-between' : 'flex-end'}>
        {current && <Button variant="subtle" color="red" onClick={() => {
          remove(current.lesson.id, current.series && scope === 'one' ? current.key : undefined);
          onClose();
        }}>{scope === 'all' ? 'Отменить серию' : 'Отменить занятие'}</Button>}
        <Group gap={8}>
          <Button variant="light" onClick={onClose}>Закрыть</Button>
          <Button type="submit">{current ? 'Сохранить' : 'Создать занятие'}</Button>
        </Group>
      </Group>
    </Stack>
  </Modal>;
}
