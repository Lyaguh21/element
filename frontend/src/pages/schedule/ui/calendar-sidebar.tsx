import {
  ActionIcon,
  Box,
  Group,
  Paper,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useState } from "react";
import { AssetIcon } from "@/shared/ui/asset-icon";
import { addDays, dayKey, weekStart } from "../model/calendar-dates";
import styles from "./schedule.module.css";

const monthLabel = new Intl.DateTimeFormat("ru-RU", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "full",
  timeZone: "UTC",
});
export function CalendarSidebar({
  selected,
  today,
  onSelect,
}: {
  selected: Date;
  today: Date;
  onSelect: (date: Date) => void;
}) {
  const [monthOffset, setMonthOffset] = useState(0);
  const month = new Date(
    Date.UTC(
      selected.getUTCFullYear(),
      selected.getUTCMonth() + monthOffset,
      1,
    ),
  );
  const first = weekStart(month);
  const last = new Date(
    Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0),
  );
  const end = addDays(weekStart(last), 7);
  const days = [];
  for (let day = first; day < end; day = addDays(day, 1)) days.push(day);

  return (
    <Stack gap={16}>
      <Paper className={styles.surface} p={16}>
        <Stack gap={12}>
          <Group justify="space-between" gap={4}>
            <Title order={2} className={styles.monthTitle}>
              {monthLabel.format(month).replace(/ г\.$/, "")}
            </Title>
            <Group gap={6}>
              <ActionIcon
                className={styles.secondary}
                variant="subtle"
                size={36}
                aria-label="Предыдущий месяц"
                onClick={() => setMonthOffset(monthOffset - 1)}
              >
                <AssetIcon name="chevron-left" />
              </ActionIcon>
              <ActionIcon
                className={styles.secondary}
                variant="subtle"
                size={36}
                aria-label="Следующий месяц"
                onClick={() => setMonthOffset(monthOffset + 1)}
              >
                <AssetIcon name="chevron-right" />
              </ActionIcon>
            </Group>
          </Group>
          <Box className={styles.miniGrid}>
            {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => (
              <Text key={day} ta="center" c="dimmed" size="xs">
                {day}
              </Text>
            ))}
            {days.map((day) => (
              <UnstyledButton
                key={dayKey(day)}
                className={styles.miniDay}
                aria-label={dayLabel.format(day)}
                aria-pressed={dayKey(day) === dayKey(selected)}
                aria-current={
                  dayKey(day) === dayKey(today) ? "date" : undefined
                }
                data-edge={
                  day.getUTCDay() === 1
                    ? "start"
                    : day.getUTCDay() === 0
                      ? "end"
                      : undefined
                }
                data-other={
                  day.getUTCMonth() !== month.getUTCMonth() || undefined
                }
                data-week={
                  dayKey(weekStart(day)) === dayKey(weekStart(selected)) ||
                  undefined
                }
                onClick={() => {
                  setMonthOffset(0);
                  onSelect(day);
                }}
              >
                <Text component="span" size="xs" className={styles.miniDate}>
                  {day.getUTCDate()}
                </Text>
              </UnstyledButton>
            ))}
          </Box>
        </Stack>
      </Paper>
    </Stack>
  );
}
