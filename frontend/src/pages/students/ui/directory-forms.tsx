import { Button, Divider, Group, Modal, MultiSelect, NumberInput, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import type { FormEvent } from 'react';
import { useStudentDirectory } from '@/entities/student-directory';
import type { StudentInput } from '@/entities/student-directory';
import { AssetIcon } from '@/shared/ui/asset-icon';
import styles from './students.module.css';

const subjects = ['Химия', 'Биология', 'Математика', 'Физика', 'Русский язык', 'Английский язык'];
const courses = ['ЕГЭ', 'ОГЭ', 'Школьная программа', 'Олимпиадная подготовка'];
const selectIcon = <AssetIcon name="chevron-down" />;

function ContactFields({ parent = false }: { parent?: boolean }) {
  return (
    <Stack gap={10}>
      <Text fw={500}>{parent ? 'Родитель' : 'Ученик'}</Text>
      <TextInput name={parent ? 'parent' : 'name'} label="Имя и отчество" required={!parent}
        pattern={parent ? undefined : '.*\\S.*'} maxLength={120} placeholder="Введите имя и отчество" />
      <TextInput name={parent ? 'parentPhone' : 'phone'} label="Номер телефона" type="tel" placeholder="+7 (___) ___-__-__" />
      <TextInput name={parent ? 'parentTelegram' : 'telegram'} label="Ссылка на Telegram" type="url" placeholder="https://t.me/username" />
    </Stack>
  );
}

export function DirectoryForm({ mode, onClose, onSaved }: {
  mode: 'student' | 'group' | null; onClose: () => void; onSaved: (message: string) => void;
}) {
  const { students, addStudent, addGroup } = useStudentDirectory();
  const group = mode === 'group';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    if (!read('name')) return;
    if (group) {
      addGroup({ name: read('name'), subject: read('subject'), course: read('course'), memberIds: read('members').split(',').filter(Boolean) });
    } else {
      const keys = ['name', 'phone', 'telegram', 'parent', 'parentPhone', 'parentTelegram', 'subject', 'grade', 'course', 'price', 'format', 'duration'] as const;
      addStudent(Object.fromEntries(keys.map((key) => [key, read(key)])) as StudentInput);
    }
    onSaved(group ? 'Группа создана' : 'Ученик создан');
  }

  return (
    <Modal opened={mode !== null} onClose={onClose} size={group ? 610 : 928} centered radius="xl" withCloseButton={false}
      title={group ? 'Создание группы' : 'Создание ученика'} classNames={{ content: styles.modal, header: styles.modalHeader, title: styles.modalTitle }}
      padding={24}>
      <Stack key={mode} gap={16} renderRoot={(props) => <form {...props} onSubmit={submit} />} className={styles.form}>
        {group ? (
          <>
            <TextInput name="name" label="Название группы" required pattern=".*\\S.*" maxLength={120} />
            <MultiSelect name="members" label="Ученики" searchable nothingFoundMessage="Ученики не найдены"
              data={students.filter(({ archived }) => !archived).map(({ id, name }) => ({ value: id, label: name }))} />
          </>
        ) : (
          <>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={20}><ContactFields /><ContactFields parent /></SimpleGrid>
            <Divider />
            <Text fw={500}>Обучение</Text>
          </>
        )}
        <SimpleGrid cols={{ base: 1, sm: group ? 2 : 3 }} spacing={14}>
          <Select name="subject" required label="Предмет" placeholder="Выберите предмет" data={subjects} rightSection={selectIcon} />
          {!group && <Select name="grade" required label="Класс" placeholder="Выберите класс" data={Array.from({ length: 11 }, (_, n) => String(n + 1))} rightSection={selectIcon} />}
          <Select name="course" required label="Курс подготовки" placeholder="Выберите курс" data={courses} rightSection={selectIcon} />
        </SimpleGrid>
        {!group && <>
          <Text fw={500}>Условия занятия</Text>
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing={14}>
            <NumberInput name="price" label="Цена за занятие" min={0} decimalScale={2} placeholder="Введите цену за занятие" />
            <Select name="format" required label="Тип занятия" placeholder="Выберите тип занятия" data={['Индивидуально', 'Групповое']} rightSection={selectIcon} />
            <Select name="duration" required label="Длительность" placeholder="Выберите длительность"
              data={[30, 45, 60, 75, 90, 120].map((value) => ({ value: String(value), label: `${value} мин` }))} rightSection={selectIcon} />
          </SimpleGrid>
        </>}
        <Divider />
        <Group justify="flex-end">
          <Button variant="light" onClick={onClose}>Отмена</Button>
          <Button type="submit">Создать</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
