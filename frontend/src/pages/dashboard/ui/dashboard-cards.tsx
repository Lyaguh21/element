import {
  Anchor,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Paper,
  Progress,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { Fragment } from "react";
import { Link } from "react-router";
import type {
  InformationRow,
  NextLesson,
  ScheduleRow,
  Week,
} from "../model/dashboard";
import { IconArrowUpRight } from "@tabler/icons-react";
import styles from "./dashboard.module.css";

export function NextLessonCard({
  lesson,
  pending,
}: {
  lesson: NextLesson | null;
  pending: boolean;
}) {
  return (
    <Paper component="section" className={styles.hero}>
      <Stack gap={8}>
        <Group justify="space-between" gap={8}>
          <Title order={1}>Ближайшее занятие</Title>
          {lesson && <Badge className={styles.time}>{lesson.time}</Badge>}
        </Group>
        <Text size="sm" lh="20px" className={styles.lessonDescription}>
          {lesson?.description ??
            (pending ? "Загружаем расписание…" : "Нет ближайших занятий.")}
        </Text>
        {lesson && (
          <Text size="sm" fw={500} lh="20px">
            {lesson.startsIn}
          </Text>
        )}
      </Stack>
      <Button component={Link} to={lesson?.to ?? "/schedule"} w="fit-content">
        Открыть расписание
      </Button>
    </Paper>
  );
}

export function WeekCard({ week }: { week: Week }) {
  return (
    <Paper component="section" className={styles.card}>
      <Stack gap={16}>
        <Group justify="space-between" gap={8}>
          <Title order={2}>Неделя в цифрах</Title>
          <Badge className={styles.period}>{week.period}</Badge>
        </Group>
        <Box className={styles.metrics}>
          {week.metrics.map(({ value, label }) => (
            <Stack key={label} gap={2}>
              <Text className={styles.metricValue}>{value}</Text>
              <Text c="dimmed" size="xs" lh="16px">
                {label}
              </Text>
            </Stack>
          ))}
        </Box>
        <Stack gap={8}>
          <Divider />
          <Group justify="space-between" gap={6}>
            <Text size="sm" lh="20px">
              Сдано работ
            </Text>
            <Text fw={500} lh="22px">
              {week.progress === null
                ? "—"
                : week.progress.submitted + " из " + week.progress.total}
            </Text>
          </Group>
          {week.progress !== null && (
            <Progress
              value={
                week.progress.total
                  ? (100 * week.progress.submitted) / week.progress.total
                  : 0
              }
              size={6}
              color="ink.9"
              bg="var(--element-secondary)"
              classNames={{ section: styles.progressFill }}
              aria-label="Сдано работ"
            />
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}

export function ScheduleCard({
  lessons,
  pending,
}: {
  lessons: ScheduleRow[];
  pending: boolean;
}) {
  return (
    <Paper component="section" className={styles.schedule}>
      <Stack gap={16}>
        <Group justify="space-between" gap={10}>
          <Title order={2}>Сегодня в расписании</Title>
          <Button
            component={Link}
            to="/schedule"
            variant="light"
            rightSection={<IconArrowUpRight size={16} aria-hidden />}
          >
            Весь календарь
          </Button>
        </Group>
        <Stack gap={0}>
          {!lessons.length && (
            <Text size="sm" c="dimmed">
              {pending
                ? "Загружаем расписание…"
                : "На сегодня занятий не осталось"}
            </Text>
          )}
          {lessons.map(
            ({ id, title, group, start, end, status, next }, index) => (
              <Fragment key={id}>
                {index > 0 && <Divider />}
                <Group className={styles.scheduleRow} wrap="nowrap">
                  <Stack
                    w={64}
                    gap={2}
                    style={{ flexShrink: 0 }}
                    className={styles.scheduleTime}
                  >
                    <Text fz={20} fw={500} lh="24px">
                      {start}
                    </Text>
                    <Text c="dimmed" size="xs" lh="16px">
                      {end}
                    </Text>
                  </Stack>
                  <Box
                    className={styles.marker}
                    data-next={next || undefined}
                  />
                  <Stack gap={2} flex={1} miw={0}>
                    <Text fw={500} lh="22px">
                      {title}
                    </Text>
                    <Text c="dimmed" size="xs" lh="16px">
                      {group}
                    </Text>
                  </Stack>
                  <Badge className={styles.badge} data-next={next || undefined}>
                    {status}
                  </Badge>
                </Group>
              </Fragment>
            ),
          )}
        </Stack>
      </Stack>
    </Paper>
  );
}

export function InformationCard({
  title,
  rows,
  empty,
  finances,
}: {
  finances?: boolean;
  title: string;
  rows: InformationRow[];
  empty: string;
}) {
  return (
    <Paper component="section" className={styles.infoCard}>
      <Stack gap={16}>
        <Group justify="space-between" gap="xs">
          <Title order={2}>{title}</Title>
          {finances && (
            <Button
              component={Link}
              to="/finances"
              variant="light"
              size="compact-sm"
              rightSection={<IconArrowUpRight size={16} />}
            >
              К финансам
            </Button>
          )}
        </Group>
        <Stack gap={0}>
          {!rows.length && (
            <Text size="sm" c="dimmed">
              {empty}
            </Text>
          )}
          {rows.map(({ id, title, description, value, to }, index) => (
            <Fragment key={id}>
              {index > 0 && <Divider />}
              <Group className={styles.infoRow} wrap="nowrap" gap={16}>
                <Stack gap={2} flex={1} miw={0}>
                  {to ? (
                    <Anchor
                      component={Link}
                      to={to}
                      fw={500}
                      size="sm"
                      lh="20px"
                    >
                      {title}
                    </Anchor>
                  ) : (
                    <Text fw={500} size="sm" lh="20px">
                      {title}
                    </Text>
                  )}
                  <Text c="dimmed" size="xs" lh="16px">
                    {description}
                  </Text>
                </Stack>
                {to && !finances ? (
                  <Button
                    component={Link}
                    to={to}
                    variant="light"
                    size="compact-sm"
                    rightSection={<IconArrowUpRight size={14} />}
                    aria-label={"Перейти к работе «" + title + "»"}
                  >
                    {value}
                  </Button>
                ) : (
                  <Text
                    fw={500}
                    size="sm"
                    lh="20px"
                    style={{ whiteSpace: "nowrap" }}
                  >
                    {value}
                  </Text>
                )}
              </Group>
            </Fragment>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}
