import {
  Alert,
  Anchor,
  Button,
  Collapse,
  Group,
  List,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconChevronDown, IconExternalLink } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { api } from "@/shared/api/http";

export const aiUsageKey = ["ai-usage"] as const;
export const fetchAiUsage = () =>
  api<{ used: number; limit: number | null; personal: boolean }>(
    "learning/ai/usage",
  );

export function AiStudioSettings() {
  const [key, setKey] = useState("");
  const [folderId, setFolderId] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const guideId = useId();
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
        Привяжите свой ключ, чтобы снять лимит Элемента на ИИ.
      </Text>
      <Button
        variant="subtle"
        size="compact-sm"
        px={0}
        w="fit-content"
        rightSection={<IconChevronDown size={16} aria-hidden="true" />}
        aria-controls={guideId}
        aria-expanded={guideOpen}
        onClick={() => setGuideOpen((open) => !open)}
      >
        {guideOpen ? "Скрыть инструкцию" : "Открыть инструкцию"}
      </Button>
      <Collapse id={guideId} in={guideOpen}>
        <Stack gap="xs">
          <List type="ordered" size="sm" spacing="xs">
            <List.Item>
              В Yandex AI Studio выберите каталог и нажмите «Создать API-ключ».
              Скопируйте секретную часть ключа.
            </List.Item>
            <List.Item>
              Скопируйте ID рядом с названием каталога вверху. По этому ID
              Элемент подключается к моделям в вашем каталоге.
            </List.Item>
            <List.Item>
              Вставьте оба значения ниже и нажмите «Сохранить ключ».
            </List.Item>
          </List>
          <Text size="sm" c="dimmed">
            Свои ключи можно найти в разделе «Управление → Доступ → API-ключи»,
            а статистику запросов и токенов — в разделе «Мониторинг».
            Свой ключ доступен на любом тарифе Элемента. Квоты и оплата действуют по условиям Яндекса.
          </Text>
          <Group gap="sm">
            <Anchor
              size="sm"
              href="https://aistudio.yandex.ru/ru/docs/ai-studio/operations/get-api-key"
              target="_blank"
              rel="noopener noreferrer"
            >
              Инструкция Яндекса <IconExternalLink size={13} aria-hidden="true" />
            </Anchor>
            <Anchor
              size="sm"
              href="https://aistudio.yandex.ru/ru/docs/ai-studio/concepts/limits"
              target="_blank"
              rel="noopener noreferrer"
            >
              Квоты и лимиты <IconExternalLink size={13} aria-hidden="true" />
            </Anchor>
          </Group>
        </Stack>
      </Collapse>
      {data?.personal && <Text size="sm" c="dimmed">Ключ подключён. Его значение скрыто.</Text>}
      <TextInput
        label="ID каталога Yandex Cloud"
        name="yandex-cloud-folder-id"
        placeholder="Введите ID каталога"
        value={folderId}
        onChange={(event) => setFolderId(event.currentTarget.value)}
        autoComplete="off"
        maxLength={20}
      />
      <PasswordInput
        label="API-ключ Yandex AI Studio"
        name="yandex-ai-studio-api-key"
        placeholder="Вставьте секретную часть ключа"
        value={key}
        onChange={(event) => setKey(event.currentTarget.value)}
        autoComplete="new-password"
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
