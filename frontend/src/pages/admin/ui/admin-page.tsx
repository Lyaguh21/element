import { Alert, Box, Button, Group, Paper, SegmentedControl, Stack, TextInput, Textarea, Title } from '@mantine/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { homeFor, sessionQuery, useSignOut } from '@/entities/session';
import { api } from '@/shared/api/http';
import { TutorsPanel } from './tutors-panel';
import { BugsPanel } from './bugs-panel';
import styles from './admin.module.css';

export function AdminPage({ support = false }: { support?: boolean }) {
  const [section, setSection] = useState('tutors');
  const { data: account } = useQuery(sessionQuery);
  const signOut = useSignOut();
  const report = useMutation({ mutationFn: (body: { title: string; description: string }) => api('bug-reports', 'POST', body) });

  return <Box component="main" className={styles.page}>
    <Stack gap={24}>
      <Group justify="space-between">
        <Group component="header" gap={10}>
          <img src="/assets/logo.svg" width={40} height={40} alt="" />
          <Title order={1}>{support ? 'Поддержка' : 'Администрирование'}</Title>
        </Group>
        <Group gap={8}>
          {support && account &&
            <Button component={Link} to={homeFor(account.role)} variant="subtle">Кабинет</Button>}
          <Button variant="subtle" onClick={() => signOut.mutate()} loading={signOut.isPending}>Выйти</Button>
        </Group>
      </Group>
      {signOut.isError && <Alert color="red" role="alert">{signOut.error.message}</Alert>}
      {support ? <Paper className={styles.formCard}>
        <Stack gap={16} renderRoot={(props) => <form {...props} onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = new FormData(form);
          report.mutate({ title: String(values.get('title')).trim(), description: String(values.get('description')).trim() },
            { onSuccess: () => form.reset() });
        }} />}>
          <Title order={2}>Сообщить об ошибке</Title>
          <TextInput name="title" label="Что произошло?" required minLength={3} maxLength={140} />
          <Textarea name="description" label="Шаги и ожидаемый результат" required minLength={10} maxLength={4000} minRows={5} />
          {report.isSuccess && <Alert color="green" role="status">Баг-репорт отправлен</Alert>}
          {report.isError && <Alert color="red" role="alert">{report.error.message}</Alert>}
          <Button type="submit" loading={report.isPending}>Отправить</Button>
        </Stack>
      </Paper> : <>
        <SegmentedControl aria-label="Раздел администрирования" value={section} onChange={setSection} data={[
          { value: 'tutors', label: 'Репетиторы' }, { value: 'bugs', label: 'Баг-репорты' },
        ]} classNames={{ root: styles.segments, indicator: styles.indicator }} />
        {section === 'tutors' ? <TutorsPanel /> : <BugsPanel />}
      </>}
    </Stack>
  </Box>;
}
