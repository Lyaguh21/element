import { Alert, Button, Group, Modal, Paper, Stack, Text, Textarea } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/shared/api/http';

export function GuideDialog({ close }: { close: () => void }) {
  const [question, setQuestion] = useState('');
  const result = useMutation({ mutationFn: () => api<{ answer: string; to: string }>('learning/ai/guide', 'POST', { question: question.trim() }) });
  return <Modal opened title="Помощник по кабинету" onClose={close} centered>
    <Stack gap={14} renderRoot={(props) => <form {...props} onSubmit={(event) => {
      event.preventDefault();
      if (question.trim() && !result.isPending) result.mutate();
    }} />}>
      <Textarea label="Что хотите найти в кабинете?" value={question} maxLength={1400} minRows={3} autosize
        placeholder="Например, где посмотреть проверенные работы?" onChange={(event) => setQuestion(event.currentTarget.value)} />
      {result.error && <Alert role="alert" color="red">{result.error.message}</Alert>}
      {result.data && <Paper p={12} bg="var(--element-secondary)">
        <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{result.data.answer}</Text>
      </Paper>}
      <Group justify="flex-end">
        {result.data?.to && <Button variant="light" component={Link} to={result.data.to} onClick={close}>Открыть раздел</Button>}
        <Button type="submit" loading={result.isPending} disabled={!question.trim()}>Спросить</Button>
      </Group>
    </Stack>
  </Modal>;
}

