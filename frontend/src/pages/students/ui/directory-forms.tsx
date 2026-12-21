import {
  Alert,
  Button,
  Divider,
  Group,
  Modal,
  MultiSelect,
  NumberInput,
  ScrollArea,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import type { FormEvent } from "react";
import { useStudentDirectory } from "@/entities/student-directory";
import type {
  Student,
  StudentInput,
  StudyGroup,
  TemporaryAccess,
} from "@/entities/student-directory";
import { AssetIcon } from "@/shared/ui/asset-icon";
import styles from "./students.module.css";

const subjects = [
  "Химия",
  "Биология",
  "Математика",
  "Физика",
  "Русский язык",
  "Английский язык",
];
const courses = ["ЕГЭ", "ОГЭ", "Школьная программа", "Олимпиадная подготовка"];
const selectIcon = <AssetIcon name="chevron-down" />;

function ContactFields({
  parent = false,
  initial,
}: {
  parent?: boolean;
  initial?: Student;
}) {
  return (
    <Stack gap={10}>
      <Text fw={500}>{parent ? "Родитель" : "Ученик"}</Text>
      <TextInput
        name={parent ? "parent" : "name"}
        label="Имя и отчество"
        required={!parent}
        description={
          parent && initial?.parentLogin
            ? "Очистите имя и контакты, чтобы отозвать доступ."
            : undefined
        }
        defaultValue={parent ? initial?.parent : initial?.name}
        maxLength={120}
        placeholder="Введите имя и отчество"
      />
      <TextInput
        name={parent ? "parentPhone" : "phone"}
        label="Номер телефона"
        type="tel"
        maxLength={40}
        defaultValue={parent ? initial?.parentPhone : initial?.phone}
        placeholder="+7 (___) ___-__-__"
      />
      <TextInput
        name={parent ? "parentTelegram" : "telegram"}
        label="Ссылка на Telegram"
        type="url"
        maxLength={180}
        defaultValue={parent ? initial?.parentTelegram : initial?.telegram}
        placeholder="https://t.me/username"
      />
      {!parent && !initial && (
        <TextInput
          name="login"
          label="Логин"
          description="Оставьте пустым, чтобы создать логин автоматически"
          maxLength={64}
        />
      )}
    </Stack>
  );
}

export function DirectoryForm({
  mode,
  initialGroup,
  initialStudent,
  inline = false,
  onClose,
  onSaved,
}: {
  mode: "student" | "group";
  initialGroup?: StudyGroup;
  initialStudent?: Student;
  inline?: boolean;
  onClose: () => void;
  onSaved: (message: string, credentials?: TemporaryAccess[]) => void;
}) {
  const { students, createStudent, saveGroup } = useStudentDirectory();
  const group = mode === "group";
  const error = group ? saveGroup.error : createStudent.error;
  const pending = saveGroup.isPending || createStudent.isPending;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    if (!read("name")) return;
    if (group) {
      saveGroup.mutate(
        {
          id: initialGroup?.id,
          name: read("name"),
          subject: read("subject"),
          course: read("course"),
          memberIds: read("members").split(",").filter(Boolean),
        },
        {
          onSuccess: () =>
            onSaved(initialGroup ? "Группа обновлена" : "Группа создана"),
        },
      );
    } else {
      const keys = [
        "name",
        "phone",
        "telegram",
        "parent",
        "parentPhone",
        "parentTelegram",
        "subject",
        "grade",
        "course",
        "price",
        "format",
        "duration",
        "notes",
        "login",
      ] as const;
      const input = Object.fromEntries(
        keys.map((key) => [key, read(key)]),
      ) as StudentInput;
      createStudent.mutate(
        { ...input, id: initialStudent?.id },
        {
          onSuccess: ({ credentials }) =>
            onSaved(
              initialStudent ? "Профиль обновлён" : "Ученик создан",
              credentials,
            ),
        },
      );
    }
  }

  const fields = (
    <Stack
      key={mode}
      gap={16}
      renderRoot={(props) => <form {...props} onSubmit={submit} />}
      className={styles.form}
    >
      {group ? (
        <>
          <TextInput
            description="Для кабинета достаточно имени. Если ученик несовершеннолетний, проверьте основание обработки его данных и полномочия законного представителя."
            name="name"
            label="Название группы"
            required
            maxLength={10}
            autoComplete="off"
            defaultValue={initialGroup?.name}
          />
          <MultiSelect
            name="members"
            label="Ученики"
            searchable
            nothingFoundMessage="Ученики не найдены"
            data={students
              .filter(({ archived }) => !archived)
              .map(({ id, name }) => ({ value: id, label: name }))}
            defaultValue={initialGroup?.memberIds.filter((id) =>
              students.some(
                ({ id: studentId, archived }) => studentId === id && !archived,
              ),
            )}
          />
        </>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={20}>
            <ContactFields initial={initialStudent} />
            <ContactFields parent initial={initialStudent} />
          </SimpleGrid>
          <Divider />
          <Text fw={500}>Обучение</Text>
        </>
      )}
      <SimpleGrid cols={{ base: 1, sm: group ? 2 : 3 }} spacing={14}>
        <Select
          name="subject"
          required
          label="Предмет"
          placeholder="Выберите предмет"
          data={[
            ...new Set([
              ...subjects,
              initialGroup?.subject ?? initialStudent?.subject ?? "",
            ]),
          ].filter(Boolean)}
          rightSection={selectIcon}
          defaultValue={initialGroup?.subject ?? initialStudent?.subject}
        />
        {!group && (
          <Select
            name="grade"
            required
            label="Класс"
            placeholder="Выберите класс"
            defaultValue={initialStudent?.grade}
            data={Array.from({ length: 11 }, (_, n) => String(n + 1))}
            rightSection={selectIcon}
          />
        )}
        <Select
          name="course"
          required
          label="Курс подготовки"
          placeholder="Выберите курс"
          data={[
            ...new Set([
              ...courses,
              initialGroup?.course ?? initialStudent?.course ?? "",
            ]),
          ].filter(Boolean)}
          rightSection={selectIcon}
          defaultValue={initialGroup?.course ?? initialStudent?.course}
        />
      </SimpleGrid>
      {!group && (
        <>
          <Text fw={500}>Условия занятия</Text>
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing={14}>
            <NumberInput
              name="price"
              label="Цена за занятие"
              min={0}
              max={9_999_999.99}
              decimalScale={2}
              defaultValue={initialStudent?.price || undefined}
              placeholder="Введите цену за занятие"
            />
            <Select
              name="format"
              required
              label="Тип занятия"
              placeholder="Выберите тип занятия"
              defaultValue={initialStudent?.format}
              data={["Индивидуально", "Групповое"]}
              rightSection={selectIcon}
            />
            <Select
              name="duration"
              required
              label="Длительность"
              placeholder="Выберите длительность"
              defaultValue={initialStudent?.duration}
              data={[
                ...new Set([
                  30,
                  45,
                  60,
                  75,
                  90,
                  120,
                  Number(initialStudent?.duration ?? 0),
                ]),
              ]
                .filter(Boolean)
                .map((value) => ({
                  value: String(value),
                  label: `${value} мин`,
                }))}
              rightSection={selectIcon}
            />
          </SimpleGrid>
          <Textarea
            name="notes"
            label="Приватные заметки"
            description="Видны только репетитору"
            maxLength={4000}
            defaultValue={initialStudent?.notes}
          />
        </>
      )}
      <Divider />
      {error && (
        <Alert color="red" role="alert">
          {error.message}
        </Alert>
      )}
      <Group justify="flex-end">
        <Button variant="light" onClick={onClose} disabled={pending}>
          Отмена
        </Button>
        <Button type="submit" loading={pending}>
          {initialGroup || initialStudent ? "Сохранить" : "Создать"}
        </Button>
      </Group>
    </Stack>
  );
  if (inline) return fields;
  return (
    <Modal
      opened
      onClose={() => {
        if (!pending) onClose();
      }}
      size={group ? 610 : 928}
      centered
      radius="xl"
      withCloseButton={false}
      scrollAreaComponent={group ? undefined : ScrollArea.Autosize}
      title={
        group
          ? initialGroup
            ? "Редактирование группы"
            : "Создание группы"
          : initialStudent
            ? "Редактирование ученика"
            : "Создание ученика"
      }
      classNames={{
        content: styles.modal,
        header: styles.modalHeader,
        title: styles.modalTitle,
      }}
      padding={24}
    >
      {fields}
    </Modal>
  );
}
