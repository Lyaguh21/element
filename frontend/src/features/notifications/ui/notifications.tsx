import {
  Box,
  Button,
  Divider,
  Group,
  Popover,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { useState } from "react";
import { Link } from "react-router";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { useNotificationFeed } from "../model/use-notification-feed";
import styles from "./notifications.module.css";

export function Notifications() {
  const [opened, setOpened] = useState(false);
  const { role, unread, hasError, pending, markAll, markOne } =
    useNotificationFeed();
  const page =
    role === "STUDENT"
      ? "/student/notifications"
      : role === "PARENT"
        ? "/parent/notifications"
        : "/notifications";

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-end"
      offset={10}
      width={320}
      shadow="md"
      trapFocus
    >
      <Popover.Target>
        <UnstyledButton
          className={styles.trigger}
          onClick={() => setOpened(!opened)}
          aria-label={
            unread.length
              ? `Уведомления: непрочитанных ${unread.length}`
              : "Уведомления"
          }
        >
          <AssetIcon
            name={unread.length ? "notifications-unread" : "notifications"}
          />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown className={styles.dropdown} p={16}>
        <Stack gap={12}>
          <Group justify="space-between" gap={8} wrap="nowrap">
            <Text fw={500}>Уведомления</Text>
            <Button
              size="xs"
              px={12}
              variant="subtle"
              disabled={!unread.length}
              onClick={markAll}
            >
              Прочитать все
            </Button>
          </Group>
          {hasError && (
            <Text c="red" size="xs">
              Часть уведомлений не загрузилась.
            </Text>
          )}
          {!unread.length && !hasError && (
            <Text c="dimmed" size="sm">
              {pending ? "Загружаем уведомления…" : "Нет новых уведомлений."}
            </Text>
          )}
          {unread.slice(0, 5).map(({ id, title, description, to }) => (
            <UnstyledButton
              key={id}
              component={Link}
              to={to}
              className={styles.item}
              onClick={() => {
                markOne(id);
                setOpened(false);
              }}
            >
              <Group gap={8} wrap="nowrap">
                <Box className={styles.dot} aria-hidden />
                <Text fw={500} size="sm">
                  {title}
                </Text>
              </Group>
              <Text c="dimmed" size="xs">
                {description}
              </Text>
            </UnstyledButton>
          ))}
          <Divider />
          <Button
            component={Link}
            to={page}
            variant="light"
            fullWidth
            onClick={() => setOpened(false)}
          >
            Все уведомления
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
