import { Badge, Box, Button, Divider, Group, Modal, Paper, Progress, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Fragment } from 'react';
import { Link } from 'react-router';
import type { Cabinet } from '@/shared/api/cabinet';
import { AssetIcon } from '@/shared/ui/asset-icon';
import styles from './dashboard.module.css';

export function NextLessonCard({ lesson }: { lesson: Cabinet['nextLesson'] }) {
  const [opened, { open, close }] = useDisclosure();

  return (
    <Paper component="section" className={styles.hero}>
      <Stack gap={8}>
        <Group justify="space-between" gap={8}>
          <Title order={1}>Скоро занятие</Title>
          <Badge className={styles.time}>{lesson.time}</Badge>
        </Group>
        <Text size="sm" lh="20px" className={styles.lessonDescription}>{lesson.description}</Text>
        <Text size="xs" lh="16px">{lesson.startsIn}</Text>
      </Stack>
      <Button onClick={open} w="fit-content">Перейти в звонок</Button>
      <Modal opened={opened} onClose={close} title="Химическая связь" centered
        closeButtonProps={{ 'aria-label': 'Закрыть' }}>
        <Text size="sm">Видеозвонок станет доступен после подключения сервиса занятий.</Text>
      </Modal>
    </Paper>
  );
}

export function WeekCard({ week }: { week: Cabinet['week'] }) {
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
              <Text c="dimmed" size="xs" lh="16px">{label}</Text>
            </Stack>
          ))}
        </Box>
        <Stack gap={8}>
          <Divider />
          <Group justify="space-between" gap={6}>
            <Text size="sm" lh="20px">Выполнение домашних</Text>
            <Text fw={500} lh="22px">{week.progress}%</Text>
          </Group>
          <Progress value={week.progress} size={6} color="ink.9"
            bg="var(--element-secondary)" classNames={{ section: styles.progressFill }} aria-label="Выполнение домашних" />
        </Stack>
      </Stack>
    </Paper>
  );
}

export function ScheduleCard({ lessons }: { lessons: Cabinet['lessons'] }) {
  return (
    <Paper component="section" className={styles.schedule}>
      <Stack gap={16}>
        <Group justify="space-between" gap={10}>
          <Title order={2}>Сегодня в расписании</Title>
          <Button component={Link} to="/schedule" rightSection={<AssetIcon name="arrow-up-right" />}>
            Весь календарь
          </Button>
        </Group>
        <Stack gap={0}>
          {lessons.map(({ id, title, group, start, end, status, next }, index) => (
            <Fragment key={id}>
              {index > 0 && <Divider />}
              <Group className={styles.scheduleRow} wrap="nowrap">
                <Stack w={64} gap={2} style={{ flexShrink: 0 }} className={styles.scheduleTime}>
                  <Text fz={20} fw={500} lh="24px">{start}</Text>
                  <Text c="dimmed" size="xs" lh="16px">{end}</Text>
                </Stack>
                <Box className={styles.marker} data-next={next || undefined} />
                <Stack gap={2} flex={1} miw={0}>
                  <Text fw={500} lh="22px">{title}</Text>
                  <Text c="dimmed" size="xs" lh="16px">{group}</Text>
                </Stack>
                <Badge className={styles.badge} data-next={next || undefined}>{status}</Badge>
              </Group>
            </Fragment>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}

export function InformationCard({ title, rows }: { title: string; rows: Cabinet['deadlines'] }) {
  return (
    <Paper component="section" className={styles.infoCard}>
      <Stack gap={16}>
        <Title order={2}>{title}</Title>
        <Stack gap={0}>
          {rows.map(({ id, title, description, value }, index) => (
            <Fragment key={id}>
              {index > 0 && <Divider />}
              <Group className={styles.infoRow} wrap="nowrap" gap={16}>
                <Stack gap={2} flex={1} miw={0}>
                  <Text fw={500} size="sm" lh="20px">{title}</Text>
                  <Text c="dimmed" size="xs" lh="16px">{description}</Text>
                </Stack>
                <Text fw={500} size="sm" lh="20px" style={{ whiteSpace: 'nowrap' }}>{value}</Text>
              </Group>
            </Fragment>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}
