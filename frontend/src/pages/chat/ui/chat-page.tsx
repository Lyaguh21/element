import { Alert, Anchor, Badge, Button, Group, NavLink, Paper, SimpleGrid, Stack, Text, Textarea, Title } from '@mantine/core';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { sessionQuery } from '@/entities/session';
import { formatWorkDate } from '@/entities/work';
import { api } from '@/shared/api/http';
import styles from './chat.module.css';

type Chat = { id: string; name: string; subject: string; unread: number };
type Message = { id: string; author: { id: string; name: string }; content: string; sentAt: string };
type Batch = { messages: Message[]; before: string | null };

const chats = queryOptions({ queryKey: ['chat', 'list'], queryFn: () => api<Chat[]>('chat'), retry: false, refetchInterval: 12_000 });
const history = (id: string, before?: string) => api<Batch>(`chat/${id}/messages` + (before ? '?' + new URLSearchParams({ before }) : ''));

function Links({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"']+)/g).map((part, index) => /^https?:\/\//.test(part)
    ? <Anchor href={part} key={index} target="_blank" rel="noreferrer noopener">{part}</Anchor> : part);
}

function Conversation({ chat }: { chat: Chat }) {
  const { data: account } = useQuery(sessionQuery);
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [batches, setBatches] = useState<Batch[]>([]);
  const sent = useRef<{ content: string; clientKey: string } | null>(null);
  const marked = useRef<string | undefined>(undefined);
  const viewport = useRef<HTMLDivElement>(null);
  const queryKey = ['chat', chat.id, 'messages'];
  const current = useQuery({ queryKey, queryFn: () => history(chat.id), retry: false, refetchInterval: 8_000 });
  const older = useMutation({ mutationFn: (before: string) => history(chat.id, before), onSuccess: (batch) => setBatches((previous) => [batch, ...previous]) });
  const post = useMutation({
    mutationFn: (body: { content: string; clientKey: string }) => api(`chat/${chat.id}/messages`, 'POST', body),
    onSuccess: async () => {
      sent.current = null;
      setText('');
      await client.invalidateQueries({ queryKey });
    },
  });
  const last = current.data?.messages.at(-1)?.id;
  useEffect(() => {
    const container = viewport.current;
    if (!last || !container) return;
    if (!marked.current || container.scrollHeight - container.scrollTop - container.clientHeight < 180) {
      container.scrollTop = container.scrollHeight;
    }
    const markVisible = () => {
      if (marked.current === last || document.visibilityState !== 'visible'
        || container.scrollHeight - container.scrollTop - container.clientHeight > 24) return;
      marked.current = last;
      void api(`chat/${chat.id}/read`, 'PUT', { messageId: last })
        .then(() => client.invalidateQueries(chats))
        .catch(() => { if (marked.current === last) marked.current = undefined; });
    };
    markVisible();
    container.addEventListener('scroll', markVisible);
    document.addEventListener('visibilitychange', markVisible);
    return () => {
      container.removeEventListener('scroll', markVisible);
      document.removeEventListener('visibilitychange', markVisible);
    };
  }, [chat.id, last, client]);
  const timeline = new Map<string, Message>();
  for (const batch of [...batches, ...(current.data ? [current.data] : [])]) {
    for (const message of batch.messages) timeline.set(message.id, message);
  }
  const before = (batches[0] ?? current.data)?.before;
  const error = current.error ?? post.error ?? older.error;

  return <Paper p={20} className={styles.card}><Stack gap={12}>
    <Title order={2}>{chat.name}</Title>
    {error && <Alert color="red" role="alert">{error.message}</Alert>}
    {current.isPending && <Text role="status">Загружаем сообщения…</Text>}
    {current.isSuccess && <Stack gap={12} className={styles.thread} ref={viewport} aria-label="Сообщения">
      {before && <Button variant="subtle" loading={older.isPending} onClick={() => older.mutate(before)}>Ранние сообщения</Button>}
      {!timeline.size && <Text size="sm" c="dimmed">В чате пока нет сообщений.</Text>}
      {[...timeline.values()].map((message) => <Stack key={message.id} className={styles.message} data-own={account?.id === message.author.id || undefined} gap={4}>
        <Group gap={8}>
          <Text size="xs" fw={500}>{message.author.name}</Text>
          <Text size="xs" c="dimmed">{formatWorkDate(message.sentAt, account?.utcOffsetMinutes)}</Text>
        </Group>
        <Text size="sm" className={styles.content}><Links text={message.content} /></Text>
      </Stack>)}
    </Stack>}
    <Stack renderRoot={(props) => <form {...props} onSubmit={(event) => {
      event.preventDefault();
      const content = text.trim();
      if (!content || post.isPending) return;
      const attempt = sent.current?.content === content ? sent.current : { content, clientKey: crypto.randomUUID() };
      sent.current = attempt;
      post.mutate(attempt);
    }} />}>
      <Textarea label="Сообщение" maxLength={2000} value={text} disabled={post.isPending || current.isError} onChange={(event) => setText(event.currentTarget.value)} />
      <Button type="submit" w="fit-content" loading={post.isPending} disabled={!text.trim() || current.isError}>Отправить</Button>
    </Stack>
  </Stack></Paper>;
}

export function ChatPage() {
  const [params, setParams] = useSearchParams();
  const query = useQuery(chats);
  const available = query.data ?? [];
  const id = params.get('group');
  const selected = id ? available.find((group) => group.id === id) : available[0];
  return <Stack gap={20}>
    <Title order={1}>Чаты групп</Title>
    {query.isPending && <Text role="status">Загружаем чаты…</Text>}
    {query.error && <Alert color="red" role="alert">{query.error.message}</Alert>}
    {query.isSuccess && !available.length && <Text c="dimmed">У вас пока нет доступных групп.</Text>}
    {!!available.length && <SimpleGrid cols={{ base: 1, md: 2 }} spacing={16}>
      <Paper p={12} className={styles.card}><Stack gap={4}>{available.map((group) => <NavLink
        key={group.id} component="button" type="button" label={group.name} description={group.subject}
        active={group.id === selected?.id} onClick={() => setParams({ group: group.id })}
        rightSection={group.unread > 0 ? <Badge>{group.unread}</Badge> : undefined} />)}</Stack></Paper>
      {selected ? <Conversation key={selected.id} chat={selected} /> : <Text c="dimmed">Чат этой группы недоступен.</Text>}
    </SimpleGrid>}
  </Stack>;
}

