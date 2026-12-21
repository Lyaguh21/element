import {
  Alert,
  Anchor,
  Button,
  Group,
  PasswordInput,
  Stack,
  Text,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/shared/api/http";

export const aiUsageKey = ["ai-usage"] as const;
export const fetchAiUsage = () =>
  api<{ used: number; limit: number | null; personal: boolean }>(
    "learning/ai/usage",
  );

export function OpenRouterSettings() {
  const [key, setKey] = useState("");
  const client = useQueryClient();
  const { data, error } = useQuery({
    queryKey: aiUsageKey,
    queryFn: fetchAiUsage,
  });
  const save = useMutation({
    mutationFn: (value: string) =>
      api("learning/ai/key", "POST", { key: value }),
    onSuccess: () => {
      setKey("");
      void client.invalidateQueries({ queryKey: aiUsageKey });
    },
  });
  return (
    <Stack gap="sm">
      <Text fw={600}>Свой ключ OpenRouter</Text>
      <Text size="sm">
        Создайте ключ в{" "}
        <Anchor
          href="https://openrouter.ai/settings/keys"
          target="_blank"
          rel="noopener noreferrer"
        >
          настройках OpenRouter
        </Anchor>
        , вставьте его и сохраните. При использовании своего ключа действует
        баланс и лимиты OpenRouter, а бюджет подписки Элемента не расходуется.
      </Text>
      <Text size="sm">
        {data?.personal
          ? "Свой ключ подключён. Его значение скрыто."
          : "Сейчас используется бюджет подписки."}
      </Text>
      <PasswordInput
        label="Ключ OpenRouter"
        value={key}
        onChange={(event) => setKey(event.currentTarget.value)}
        autoComplete="off"
        maxLength={128}
      />
      <Group>
        <Button
          disabled={!key.trim()}
          loading={save.isPending}
          onClick={() => save.mutate(key.trim())}
        >
          Сохранить ключ
        </Button>
        {data?.personal && (
          <Button
            variant="light"
            disabled={save.isPending}
            onClick={() => save.mutate("")}
          >
            Удалить ключ
          </Button>
        )}
      </Group>
      {(save.error ?? error) && (
        <Alert color="red">{(save.error ?? error)?.message}</Alert>
      )}
    </Stack>
  );
}
