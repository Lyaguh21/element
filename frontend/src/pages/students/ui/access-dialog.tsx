import {
  Button,
  Group,
  Modal,
  Paper,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useState } from "react";
import type { TemporaryAccess } from "@/entities/student-directory";
import styles from "./students.module.css";

export function AccessDialog({
  entries,
  onClose,
}: {
  entries: TemporaryAccess[];
  onClose: () => void;
}) {
  const [notice, setNotice] = useState("");
  return (
    <Modal
      opened
      onClose={onClose}
      title="Данные для входа"
      size={520}
      centered
      radius="xl"
      padding={24}
      classNames={{
        content: styles.modal,
        header: styles.modalHeader,
        title: styles.modalTitle,
      }}
      closeButtonProps={{ "aria-label": "Закрыть данные для входа" }}
    >
      <Stack gap={16}>
        <Text size="sm" c="dimmed">
          Временный пароль доступен до смены при первом входе.
        </Text>
        {entries.map(({ role, login, temporaryPassword }) => (
          <Paper key={role} bg="var(--element-secondary)" p={14}>
            <Stack gap={8}>
              <Group justify="space-between">
                <Text fw={500}>
                  {role === "STUDENT" ? "Ученик" : "Родитель"}
                </Text>
                <Button
                  variant="subtle"
                  size="compact-sm"
                  h={30}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        temporaryPassword
                          ? `Логин: ${login}\nВременный пароль: ${temporaryPassword}`
                          : `Логин: ${login}`,
                      );
                      setNotice("Данные скопированы");
                    } catch {
                      setNotice("Не удалось скопировать данные");
                    }
                  }}
                >
                  Скопировать
                </Button>
              </Group>
              <TextInput label="Логин" value={login} readOnly />
              {temporaryPassword ? <TextInput
                label="Временный пароль"
                value={temporaryPassword}
                readOnly
              /> : <Text size="sm" c="dimmed">Если нужен временный пароль, выдайте новый в настройках доступа.</Text>}
            </Stack>
          </Paper>
        ))}
        {notice && (
          <Text role="status" size="sm">
            {notice}
          </Text>
        )}
        <Group justify="flex-end">
          <Button onClick={onClose}>Закрыть</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
