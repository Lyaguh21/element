import { Box, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { cabinetQuery } from '@/shared/api/cabinet';
import { InformationCard, NextLessonCard, ScheduleCard, WeekCard } from './dashboard-cards';
import styles from './dashboard.module.css';

export function DashboardPage() {
  const { data, isError } = useQuery(cabinetQuery);

  if (isError) return <Text role="alert">Не удалось загрузить дашборд</Text>;
  if (!data) return <Text role="status">Загружаем дашборд…</Text>;

  return (
    <Stack className={styles.dashboard} gap={20}>
      <Box className={styles.top}>
        <NextLessonCard lesson={data.nextLesson} />
        <WeekCard week={data.week} />
      </Box>
      <Box className={styles.bottom}>
        <Stack gap={20}>
          <ScheduleCard lessons={data.lessons} />
          <InformationCard title="Ближайшие дедлайны" rows={data.deadlines} />
        </Stack>
        <InformationCard title="Последние оплаты" rows={data.payments} />
      </Box>
    </Stack>
  );
}
