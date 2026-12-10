import { Alert, Anchor, Button, Group, Modal, Stack, Text } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/http';

type Status = { enabled: boolean; connected: boolean; candidate: string | null };
type Link = { url: string; expiresAt: string };

const key = ['telegram', 'status'];

export function TelegramSettings({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const status = useQuery({ queryKey: key, queryFn: () => api<Status>('telegram'), refetchInterval: 3000, retry: false });
  const reload = () => client.invalidateQueries({ queryKey: key });
  const link = useMutation({ mutationFn: () => api<Link>('telegram/link', 'POST'), onSuccess: reload });
  const confirm = useMutation({ mutationFn: () => api<void>('telegram/confirm', 'POST'), onSuccess: async () => { link.reset(); await reload(); } });
  const disconnect = useMutation({ mutationFn: () => api<void>('telegram/link', 'DELETE'), onSuccess: async () => { link.reset(); await reload(); } });
  const error = status.error ?? link.error ?? confirm.error ?? disconnect.error;
  const linked = status.data?.connected;
  const candidate = status.data?.candidate;
  const linkActive = link.data && Date.parse(link.data.expiresAt) > Date.now();
  return <Modal opened centered title="Уведомления в Telegram" onClose={onClose}>
    <Stack gap={16}>
      {status.isPending && <Text role="status">Проверяем подключение…</Text>}
      {error && <Alert color="red" role="alert">{error.message}</Alert>}
      {status.data && !status.data.enabled && <Text c="dimmed">Бот платформы ещё не настроен.</Text>}
      {status.data?.enabled && (linked ? <>
        <Text>Telegram подключён.</Text>
        <Button variant="light" color="red" loading={disconnect.isPending} onClick={() => disconnect.mutate()}>Отключить</Button>
      </> : <>
        <Text size="sm">Откройте ссылку, нажмите «Запустить» в Telegram и подтвердите аккаунт здесь.</Text>
        {linkActive && <Anchor href={link.data.url} target="_blank" rel="noreferrer">Открыть бота платформы</Anchor>}
        {candidate && <Text size="sm">Аккаунт для привязки · {candidate}</Text>}
        <Group>
          <Button variant={candidate ? 'light' : 'filled'} loading={link.isPending} onClick={() => link.mutate()}>{linkActive ? 'Обновить ссылку' : 'Получить ссылку'}</Button>
          {candidate && <Button loading={confirm.isPending} onClick={() => confirm.mutate()}>Подтвердить привязку</Button>}
        </Group>
      </>)}
    </Stack>
  </Modal>;
}

