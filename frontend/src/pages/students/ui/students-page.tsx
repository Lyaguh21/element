import { ActionIcon, Badge, Button, Group, Modal, Paper, Progress, SegmentedControl, Select, Stack, Table, Text, TextInput, Title, VisuallyHidden } from '@mantine/core';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useStudentDirectory } from '@/entities/student-directory';
import type { Student, StudyGroup } from '@/entities/student-directory';
import { AssetIcon } from '@/shared/ui/asset-icon';
import { filterStudents } from '../model/filters';
import { DirectoryForm } from './directory-forms';
import styles from './students.module.css';

const tabs = [{ label: 'Ученики', value: 'students' }, { label: 'Группы', value: 'groups' }, { label: 'Архив', value: 'archive' }];
const studentHeaders = ['Ученик', 'Курс / формат', 'Правильность', 'Долг по оплате', 'Долг по ДЗ', ''];
const groupHeaders = ['Группа', 'Курс', 'Участники', 'Состав', 'Ср. успеваемость', ''];

function RowActions({ name, onView, onCopy }: { name: string; onView: () => void; onCopy: () => void }) {
  return <Group gap={6} wrap="nowrap" justify="flex-end">
    <ActionIcon variant="transparent" size={24} aria-label={`Скопировать данные: ${name}`} onClick={onCopy}><AssetIcon name="student-clipboard" /></ActionIcon>
    <ActionIcon variant="transparent" size={24} aria-label={`Посмотреть: ${name}`} onClick={onView}><AssetIcon name="student-preview" /></ActionIcon>
  </Group>;
}

function DebtBadge({ debt, kind }: { debt: number; kind: 'payment' | 'homework' }) {
  const label = kind === 'homework' ? `${debt} ДЗ` : debt === 1 ? 'Не оплачено' : `${debt} занятия`;
  return <Badge className={styles.tag} data-debt={debt > 0 || undefined}
    leftSection={kind === 'payment' && debt === 1 && <AssetIcon name="student-unpaid" />}>
    {debt ? label : 'Нет долга'}
  </Badge>;
}

export function StudentsPage() {
  const [params, setParams] = useSearchParams();
  const state = useStudentDirectory();
  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<string | null>(null);
  const [debt, setDebt] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [form, setForm] = useState<'student' | 'group' | null>(null);
  const [message, setMessage] = useState('');
  const tab = tabs.find(({ value }) => value === params.get('tab')) ?? tabs[0];
  const groupsView = tab.value === 'groups';
  const groupMembers = (group: StudyGroup) => state.students.filter((student) => group.memberIds.includes(student.id) && !student.archived);
  const formatFor = (student: Student) => {
    const groups = state.groups.filter(({ memberIds }) => memberIds.includes(student.id));
    if (!groups.length || student.archived) return student.format;
    return student.format === 'Индивидуально' ? 'Совмещённое' : 'Групповое';
  };
  const students = filterStudents(state.students.map((student) => ({ ...student, format: formatFor(student) })), {
    archived: tab.value === 'archive', search, format: format ?? undefined, debt: debt ?? undefined,
  });
  const groups = state.groups.filter((group) => group.name.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru'))
    && (!size || (size === 'small' ? groupMembers(group).length <= 3 : groupMembers(group).length > 3)));
  const student = groupsView ? undefined : state.students.find(({ id }) => id === params.get('item'));
  const group = groupsView ? state.groups.find(({ id }) => id === params.get('item')) : undefined;
  const show = (id?: string) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (id) next.set('item', id);
    else next.delete('item');
    return next;
  });
  async function copy(name: string, details: string) {
    try {
      await navigator.clipboard.writeText([name, details].filter(Boolean).join('\n'));
      setMessage('Данные скопированы');
    } catch {
      setMessage('Не удалось скопировать данные');
    }
  }

  return <Stack gap={20}>
    <Group className={styles.heading} justify="space-between">
      <Title order={1}>{tab.label}</Title>
      <SegmentedControl aria-label="Раздел справочника" data={tabs} value={tab.value} classNames={{ root: styles.segments, indicator: styles.selected }}
        onChange={(value) => { setSearch(''); setMessage(''); setParams(value === 'students' ? {} : { tab: value }); }} />
      {tab.value !== 'archive' ? <Button onClick={() => setForm(groupsView ? 'group' : 'student')}>
        {groupsView ? '+ Создать группу' : '+ Добавить ученика'}
      </Button> : <span />}
    </Group>
    <Paper className={styles.surface}>
      <Stack gap={12}>
        <Group gap={8} className={styles.filters}>
          <TextInput aria-label={groupsView ? 'Поиск по названию группы' : 'Поиск по имени или логину'}
            placeholder={groupsView ? 'Поиск по названию группы' : 'Поиск по имени или логину'}
            value={search} onChange={(event) => setSearch(event.currentTarget.value)} leftSection={<AssetIcon name="search" />} w={330} />
          {groupsView ? <Select placeholder="Размер группы" aria-label="Размер группы" clearable
            data={[{ label: 'До 3 участников', value: 'small' }, { label: 'От 4 участников', value: 'large' }]} value={size} onChange={setSize} w={162} />
            : <>
              <Select placeholder="Формат" aria-label="Формат" data={['Индивидуально', 'Групповое', 'Совмещённое']} clearable value={format} onChange={setFormat} w={156} />
              <Select placeholder="Задолженность" aria-label="Задолженность" data={[{ value: 'payment', label: 'По оплате' }, { value: 'homework', label: 'По ДЗ' }, { value: 'none', label: 'Без долга' }]}
                clearable value={debt} onChange={setDebt} w={166} />
            </>}
        </Group>
        <Table.ScrollContainer minWidth={760}>
          <Table className={styles.table} verticalSpacing={0} horizontalSpacing={0}>
            <Table.Thead><Table.Tr>{(groupsView ? groupHeaders : studentHeaders).map((value) => <Table.Th key={value}>{value || <VisuallyHidden>Действия</VisuallyHidden>}</Table.Th>)}</Table.Tr></Table.Thead>
            <Table.Tbody>
              {groupsView ? groups.map((item) => {
                const members = groupMembers(item);
                const scores = members.flatMap(({ correctness }) => correctness === null ? [] : [correctness]);
                const average = scores.length ? `${Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)}%` : '—';
                return <Table.Tr key={item.id} className={styles.groupRow}>
                  <Table.Td><Text fz={22} fw={500}>{item.name}</Text></Table.Td>
                  <Table.Td>{item.course} · {item.subject}</Table.Td>
                  <Table.Td><Badge className={styles.tag}>{members.length}</Badge></Table.Td>
                  <Table.Td><Stack gap={2}>{members.map(({ id, name }) => <Text key={id} size="sm" fw={500}>{name}</Text>)}</Stack></Table.Td>
                  <Table.Td>{average}</Table.Td>
                  <Table.Td><RowActions name={item.name} onView={() => show(item.id)} onCopy={() => { void copy(item.name, members.map(({ name }) => name).join('\n')); }} /></Table.Td>
                </Table.Tr>;
              }) : students.map((item) => <Table.Tr key={item.id} className={styles.studentRow}>
                <Table.Td><Group gap={12} wrap="nowrap">
                  <Badge className={styles.initials}>{item.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('')}</Badge>
                  <Stack gap={2}><Text size="sm" fw={500}>{item.name}</Text>
                    <Text size="xs" c="dimmed">{item.grade} класс{item.login && ` · ${item.login}`}</Text></Stack>
                </Group></Table.Td>
                <Table.Td><Stack gap={4} align="flex-start"><Text size="sm">{item.course} · {item.subject}</Text>
                  <Badge className={styles.tag}>{state.groups.find(({ memberIds }) => memberIds.includes(item.id))?.name ?? item.format}</Badge></Stack></Table.Td>
                <Table.Td><Group gap={8} wrap="nowrap">{item.correctness === null ? '—' : <>
                  <Text size="sm" fw={500}>{item.correctness}%</Text>
                  <Progress value={item.correctness} color="ink.9" bg="var(--element-secondary)" size={4} w={76} aria-label={`Правильность: ${item.name}`} />
                </>}</Group></Table.Td>
                <Table.Td><DebtBadge debt={item.paymentDebt} kind="payment" /></Table.Td>
                <Table.Td><DebtBadge debt={item.homeworkDebt} kind="homework" /></Table.Td>
                <Table.Td><RowActions name={item.name} onView={() => show(item.id)} onCopy={() => { void copy(item.name, item.login); }} /></Table.Td>
              </Table.Tr>)}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        <Text size="xs" c="dimmed">{(groupsView ? groups : students).length ? `Показано: ${(groupsView ? groups : students).length}` : 'Записей не найдено'}</Text>
        {message && <Text role="status" size="sm">{message}</Text>}
      </Stack>
    </Paper>
    <DirectoryForm mode={form} onClose={() => setForm(null)} onSaved={(result) => { setForm(null); setMessage(result); }} />
    <Modal opened={!!(student || group)} onClose={() => show()} title={student?.name ?? group?.name} size={768} centered radius="xl"
      closeButtonProps={{ 'aria-label': 'Закрыть карточку' }} classNames={{ content: styles.modal, header: styles.previewHeader, title: styles.modalTitle }}>
      <Stack gap={16} pt={16}>
        {student && <>
          <Text>{student.grade} класс · {student.course} · {student.subject}</Text>
          <Group gap={8}><DebtBadge debt={student.paymentDebt} kind="payment" /><DebtBadge debt={student.homeworkDebt} kind="homework" /></Group>
          <Text fw={500}>Контакты</Text>
          <Text size="sm">{[student.phone, student.telegram].filter(Boolean).join(' · ') || 'Контакты ученика не указаны'}</Text>
          <Text size="sm">{[student.parent, student.parentPhone, student.parentTelegram].filter(Boolean).join(' · ') || 'Контакты родителя не указаны'}</Text>
          <Group justify="flex-end"><Button variant="light" onClick={() => { state.setArchived(student.id, !student.archived); show(); }}>
            {student.archived ? 'Восстановить' : 'Переместить в архив'}
          </Button></Group>
        </>}
        {group && <>
          <Text>{group.course} · {group.subject}</Text>
          <Text fw={500}>Участники</Text>
          {groupMembers(group).map(({ id, name }) => <Text key={id} size="sm">{name}</Text>)}
        </>}
      </Stack>
    </Modal>
  </Stack>;
}
