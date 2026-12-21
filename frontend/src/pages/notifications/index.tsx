import {
  Alert,
  Box,
  Button,
  Group,
  Image,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useState } from "react";
import { Link } from "react-router";
import { useNotificationFeed } from "@/features/notifications";
import { TelegramSettings } from "@/features/telegram";
import { wallTime } from "@/shared/config/time-zone";
import { AssetIcon } from "@/shared/ui/asset-icon";
import styles from "./notifications-page.module.css";

const dayFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const icons = {
  work: "nav-checkbox",
  calendar: "nav-calendar",
  payment: "nav-wallet",
};

export function NotificationsPage() {
  const [filter, setFilter] = useState("all");
  const {
    notices,
    unread,
    pending,
    hasError,
    role,
    now,
    offset,
    markOne,
    markAll,
  } = useNotificationFeed();
  const hasTelegram =
    role === "TUTOR" || role === "STUDENT" || role === "PARENT";
  const groups = new Map<string, typeof notices>();
  const today = dayKey(wallTime(new Date(now), offset));
  const yesterday = dayKey(wallTime(new Date(now - 86_400_000), offset));
  for (const notice of filter === "all" ? notices : unread) {
    const key = dayKey(wallTime(new Date(notice.date), offset));
    const rows = groups.get(key);
    if (rows) rows.push(notice);
    else groups.set(key, [notice]);
  }

  return (
    <Stack gap={28} className={styles.page}>
      <Stack gap={4}>
        <Title order={1} fw={600}>
          Уведомления
        </Title>
        <Text size="sm" c="dimmed">
          {role === "PARENT"
            ? "Уведомления об оплате занятий."
            : hasTelegram
              ? "Последние события в кабинете и доставка в Telegram."
              : "Последние события в кабинете."}
        </Text>
      </Stack>
      <Box className={styles.columns} data-telegram={hasTelegram || undefined}>
        <Paper className={styles.feed}>
          <Stack gap={16}>
            <Group justify="space-between" gap={10}>
              <SegmentedControl
                value={filter}
                onChange={setFilter}
                aria-label="Фильтр уведомлений"
                data={[
                  { value: "all", label: "Все" },
                  { value: "unread", label: "Непрочитанные" },
                ]}
                classNames={{
                  root: styles.segments,
                  indicator: styles.selected,
                }}
              />
              <Button
                variant="light"
                disabled={!unread.length}
                onClick={markAll}
              >
                Отметить все прочитанными
              </Button>
            </Group>
            {hasError && (
              <Alert color="red" role="alert">
                Часть уведомлений не загрузилась.
              </Alert>
            )}
            {groups.size === 0 && (
              <Text c="dimmed" size="sm" role="status">
                {pending
                  ? "Загружаем уведомления…"
                  : filter === "unread"
                    ? "Непрочитанных уведомлений нет."
                    : "Уведомлений пока нет."}
              </Text>
            )}
            {[...groups].map(([date, rows]) => (
              <Stack key={date} gap={0}>
                <Title order={2} size="sm" fw={500} c="dimmed">
                  {date === today
                    ? "Сегодня, "
                    : date === yesterday
                      ? "Вчера, "
                      : ""}
                  {dayFormat.format(new Date(date))}
                </Title>
                {rows.map(
                  ({ id, title, description, to, kind, read, date }) => (
                    <UnstyledButton
                      key={id}
                      component={Link}
                      to={to}
                      className={styles.row}
                      onClick={() => markOne(id)}
                    >
                      <Box
                        className={styles.indicator}
                        data-unread={!read || undefined}
                        aria-label={read ? undefined : "Непрочитанное"}
                      />
                      <Box className={styles.icon}>
                        <Image
                          src={`/assets/${icons[kind]}.svg`}
                          alt=""
                          w={20}
                          h={20}
                        />
                      </Box>
                      <Stack gap={4} miw={0}>
                        <Text fw={500}>{title}</Text>
                        <Text c="dimmed" size="sm">
                          {description}
                        </Text>
                      </Stack>
                      <Text
                        component="time"
                        dateTime={date}
                        size="xs"
                        c="dimmed"
                      >
                        {timeFormat.format(wallTime(new Date(date), offset))}
                      </Text>
                      <AssetIcon name="chevron-right" />
                    </UnstyledButton>
                  ),
                )}
              </Stack>
            ))}
          </Stack>
        </Paper>
        {hasTelegram && <TelegramSettings panel />}
      </Box>
    </Stack>
  );
}
