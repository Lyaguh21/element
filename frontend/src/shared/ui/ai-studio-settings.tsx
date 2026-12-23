import {
  Alert,
  Anchor,
  Button,
  Group,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/shared/api/http";

export const aiUsageKey = ["ai-usage"] as const;
export const fetchAiUsage = () =>
  api<{ used: number; limit: number | null; personal: boolean }>(
    "learning/ai/usage",
  );

export function AiStudioSettings() {
  const [key, setKey] = useState("");
  const [folderId, setFolderId] = useState("");
  const client = useQueryClient();
  const { data, error } = useQuery({
    queryKey: aiUsageKey,
    queryFn: fetchAiUsage,
  });
  const save = useMutation({
    mutationFn: (value: string) =>
      api("learning/ai/key", "POST", { key: value, folderId: folderId.trim() }),
    onSuccess: () => {
      setKey("");
      setFolderId("");
      void client.invalidateQueries({ queryKey: aiUsageKey });
    },
  });
  return (
    <Stack gap="sm">
      <Text fw={600}>Свой ключ Yandex AI Studio</Text>
      <Text size="sm">
        Создайте ключ в{" "}
        <Anchor
          href="https://aistudio.yandex.ru/ru/docs/ai-studio/quickstart/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Yandex AI Studio
        </Anchor>
         по инструкции быстрого старта. Укажите API-ключ сервисного аккаунта и
        ID его каталога из консоли Yandex Cloud. Запросы со своим ключом
        оплачиваются в Yandex Cloud и доступны на любом тарифе Элемента.
      </Text>
      <Text size="sm">
        {data?.personal
          ? "Свой ключ подключён. Его значение скрыто."
          : "Сейчас используется бюджет подписки."}
      </Text>
      <TextInput
        label="ID каталога Yandex Cloud"
        value={folderId}
        onChange={(event) => setFolderId(event.currentTarget.value)}
        autoComplete="off"
        maxLength={20}
      />
      <PasswordInput
        label="Ключ Yandex AI Studio"
        value={key}
        onChange={(event) => setKey(event.currentTarget.value)}
        autoComplete="off"
        maxLength={128}
      />
      <Group>
        <Button
          disabled={!key.trim() || !/^[a-z0-9]{20}$/.test(folderId.trim())}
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
