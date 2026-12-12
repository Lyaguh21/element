import {
  Alert,
  Button,
  Group,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { AssetIcon } from "@/shared/ui/asset-icon";
import type { Metadata } from "@/entities/course";
import styles from "./materials.module.css";

const subjects = [
  "Химия",
  "Биология",
  "География",
  "Математика",
  "Физика",
  "Русский язык",
  "Английский язык",
];
const directions = [
  "ЕГЭ",
  "ОГЭ",
  "Школьная программа",
  "Олимпиадная подготовка",
  ...Array.from({ length: 11 }, (_, n) => `${n + 1} класс`),
];

export function CourseForm({
  initial,
  opened,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  initial?: Metadata;
  opened: boolean;
  pending: boolean;
  error?: Error | null;
  onClose: () => void;
  onSubmit: (metadata: Metadata) => void;
}) {
  return (
    <Modal
      opened={opened}
      onClose={() => {
        if (!pending) onClose();
      }}
      centered
      size={610}
      title={initial ? "Редактировать курс" : "Создать курс"}
      padding={24}
      radius="xl"
      classNames={{
        content: styles.surface,
        header: styles.surface,
        title: styles.modalTitle,
      }}
      closeButtonProps={{
        "aria-label": "Закрыть",
        icon: <AssetIcon name="course-close" />,
      }}
    >
      <Stack
        gap={16}
        renderRoot={(props) => (
          <form
            {...props}
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const read = (key: string) =>
                String(values.get(key) ?? "").trim();
              onSubmit({
                title: read("title"),
                subject: read("subject"),
                direction: read("direction"),
              });
            }}
          />
        )}
      >
        <Text c="dimmed" size="sm">
          Укажите предмет и направление, затем добавьте темы и уроки.
        </Text>
        <TextInput
          name="title"
          label="Название курса"
          placeholder="География ОГЭ"
          defaultValue={initial?.title}
          required
          maxLength={160}
          size="md"
        />
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing={16}>
          <Select
            label="Предмет"
            name="subject"
            required
            defaultValue={initial?.subject}
            size="md"
            data={[
              ...new Set([...subjects, ...(initial ? [initial.subject] : [])]),
            ]}
            allowDeselect={false}
            rightSection={<AssetIcon name="chevron-down" />}
          />
          <Select
            label="Направление"
            name="direction"
            required
            defaultValue={initial?.direction}
            size="md"
            data={[
              ...new Set([
                ...directions,
                ...(initial ? [initial.direction] : []),
              ]),
            ]}
            allowDeselect={false}
            rightSection={<AssetIcon name="chevron-down" />}
          />
        </SimpleGrid>
        {error && (
          <Alert color="red" role="alert">
            {error.message}
          </Alert>
        )}
        <Group justify="flex-end" gap={8}>
          <Button variant="light" onClick={onClose} disabled={pending}>
            Отмена
          </Button>
          <Button type="submit" loading={pending}>
            {initial ? "Сохранить" : "Создать курс"}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
