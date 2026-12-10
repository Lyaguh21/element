import { Alert, Box, Button, Group, Paper, PasswordInput, SegmentedControl, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, ApiError } from '../api/admin-api';
import type { Account } from '../api/admin-api';
import { TutorsPanel } from './tutors-panel';
import { BugsPanel } from './bugs-panel';
import styles from './admin.module.css';

const sessionKey = ['admin', 'session'] as const;

export function AdminPage() {
  const client = useQueryClient();
  const [section, setSection] = useState('tutors');
  const [passwordChanged, setPasswordChanged] = useState(false);
  const session = useQuery({
    queryKey: sessionKey, retry: false,
    queryFn: () => api<Account>('session').catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
  });
  const signIn = useMutation({
    mutationFn: (credentials: { login: string; password: string }) => api<Account>('session', 'POST', credentials),
    onSuccess: (account) => { client.setQueryData(sessionKey, account); setPasswordChanged(false); },
  });
  const signOut = useMutation({
    mutationFn: () => api('session', 'DELETE'),
    onSuccess: () => {
      client.setQueryData(sessionKey, null);
      client.removeQueries({ queryKey: ['admin'], predicate: ({ queryKey }) => queryKey[1] !== 'session' });
      signIn.reset();
    },
  });
  const change = useMutation({
    mutationFn: (passwords: { password: string; newPassword: string }) => api('account/password', 'PUT', passwords),
    onSuccess: () => { client.setQueryData(sessionKey, null); setPasswordChanged(true); },
  });
  const report = useMutation({ mutationFn: (body: { title: string; description: string }) => api('bug-reports', 'POST', body) });
  const account = session.data;

  return <Box component="main" className={styles.page}>
    <Stack gap={24}>
      <Group justify="space-between">
        <Group component="header" gap={10}>
          <img src="/assets/logo.svg" width={40} height={40} alt="" />
          <Title order={1}>Администрирование</Title>
        </Group>
        <Group gap={8}>
          <Button component={Link} to="/" variant="subtle">Кабинет</Button>
          {account && <Button variant="subtle" onClick={() => signOut.mutate()} loading={signOut.isPending}>Выйти</Button>}
        </Group>
      </Group>
      {session.isPending && <Text role="status">Проверяем сессию…</Text>}
      {session.isError && <Alert color="red" title="API недоступен">{session.error.message}
        <Button mt={12} variant="light" onClick={() => { void session.refetch(); }}>Повторить</Button>
      </Alert>}
      {signOut.isError && <Alert color="red" role="alert">{signOut.error.message}</Alert>}
      {session.isSuccess && !account && <Paper className={styles.formCard}>
        <Stack gap={16} renderRoot={(props) => <form {...props} onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          signIn.mutate({ login: String(values.get('login')), password: String(values.get('password')) });
        }} />}>
          <Title order={2}>Вход в аккаунт</Title>
          {passwordChanged && <Alert color="green">Пароль обновлён. Войдите с новым паролем.</Alert>}
          <TextInput label="Логин" name="login" autoComplete="username" required maxLength={64} />
          <PasswordInput label="Пароль" name="password" autoComplete="current-password" required maxLength={128} />
          {signIn.isError && <Alert color="red" role="alert">{signIn.error.message}</Alert>}
          <Button type="submit" loading={signIn.isPending}>Войти</Button>
        </Stack>
      </Paper>}
      {account?.mustChangePassword && <Paper className={styles.formCard}>
        <Stack gap={16} renderRoot={(props) => <form {...props} onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          change.mutate({ password: String(values.get('password')), newPassword: String(values.get('newPassword')) });
        }} />}>
          <Title order={2}>Установите постоянный пароль</Title>
          <PasswordInput label="Временный пароль" name="password" autoComplete="current-password" maxLength={128} required />
          <PasswordInput label="Новый пароль" name="newPassword" autoComplete="new-password" description="От 12 символов" minLength={12} maxLength={128} required />
          {change.isError && <Alert color="red" role="alert">{change.error.message}</Alert>}
          <Button type="submit" loading={change.isPending}>Сохранить пароль</Button>
        </Stack>
      </Paper>}
      {account && !account.mustChangePassword && (account.role === 'ADMIN' ? <>
        <SegmentedControl aria-label="Раздел администрирования" value={section} onChange={setSection} data={[
          { value: 'tutors', label: 'Репетиторы' }, { value: 'bugs', label: 'Баг-репорты' },
        ]} classNames={{ root: styles.segments, indicator: styles.indicator }} />
        {section === 'tutors' ? <TutorsPanel /> : <BugsPanel />}
      </> : <Paper className={styles.formCard}>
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
      </Paper>)}
    </Stack>
  </Box>;
}
