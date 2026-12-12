import {
  Alert,
  Badge,
  Divider,
  Group,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { lessonKindLabel, calendarQuery } from "@/entities/calendar";
import { sessionQuery } from "@/entities/session";
import { formatWorkDate } from "@/entities/work";
import {
  moscowOffset,
  utcOffsetLabel,
  wallTime,
} from "@/shared/config/time-zone";
import styles from "./family.module.css";

export function FamilyCalendar() {
  const { data: account } = useQuery(sessionQuery);
  const offset = account?.utcOffsetMinutes ?? moscowOffset;
  const [from] = useState(() => new Date());
  const until = new Date(from.getTime() + 30 * 86_400_000);
  const { data, error, isPending } = useQuery(calendarQuery(from, until));

  return (
    <Stack gap={20}>
      <Stack gap={4}>
        <Title order={1}>Расписание</Title>
        <Text c="dimmed" size="sm">
          Ближайшие 30 дней · {utcOffsetLabel(offset)}
        </Text>
      </Stack>
      <Paper className={styles.panel}>
        <Stack gap={14}>
          {isPending && <Text role="status">Загружаем расписание…</Text>}
          {error && (
            <Alert color="red" role="alert">
              {error.message}
            </Alert>
          )}
          {data?.length === 0 && (
            <Text c="dimmed" size="sm">
              Ближайших занятий пока нет.
            </Text>
          )}
          {data?.map(({ key, lesson, date }, index) => (
            <Stack key={key} gap={12}>
              {index > 0 && <Divider />}
              <Group justify="space-between">
                <Stack gap={3}>
                  <Text fw={500}>{lessonKindLabel(lesson.kind)}</Text>
                  <Text size="sm" c="dimmed">
                    {formatWorkDate(date, offset)}–
                    {wallTime(
                      new Date(Date.parse(date) + lesson.duration * 60_000),
                      offset,
                    )
                      .toISOString()
                      .slice(11, 16)}
                  </Text>
                </Stack>
                <Badge variant="light" color="ink">
                  {lesson.kind === "group" ? "Группа" : "Индивидуально"}
                </Badge>
              </Group>
            </Stack>
          ))}
        </Stack>
      </Paper>
    </Stack>
  );
}
