import { familyWorks } from "@/entities/work";
import { useSearchParams } from "react-router";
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
  const profile = useQuery(familyWorks).data;
  const [params] = useSearchParams();
  const [from] = useState(
    () =>
      new Date(
        (Date.parse(params.get("date") ?? "") || Date.now()) - 30 * 86400000,
      ),
  );
  const until = new Date(from.getTime() + 61 * 86_400_000);
  const { data, error, isPending } = useQuery(calendarQuery(from, until));

  return (
    <Stack gap={20}>
      <Stack gap={4}>
        <Title order={1}>Расписание</Title>
        <Text c="dimmed" size="sm">
          {profile?.name} · {profile?.subject} {profile?.course} ·{" "}
          {utcOffsetLabel(offset)}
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
              Занятий за этот период нет.
            </Text>
          )}
          {data
            ?.slice()
            .sort((a, b) => b.date.localeCompare(a.date))
            .map(({ key, lesson, date }, index) => (
              <Stack key={key} gap={12}>
                {index > 0 && <Divider />}
                <Group justify="space-between">
                  <Stack gap={3}>
                    <Text fw={500}>
                      {lesson.title || lessonKindLabel(lesson.kind)}
                    </Text>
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
                    {Date.parse(date) + lesson.duration * 60000 < Date.now()
                      ? "Занятие прошло"
                      : Date.parse(date) > Date.now()
                        ? "Предстоит"
                        : "Идёт сейчас"}
                  </Badge>
                </Group>
              </Stack>
            ))}
        </Stack>
      </Paper>
    </Stack>
  );
}
