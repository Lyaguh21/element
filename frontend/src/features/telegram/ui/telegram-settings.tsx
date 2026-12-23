import {
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Group,
  Image,
  List,
  Modal,
  Paper,
  Stack,
  Switch,
  Text,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { sessionQuery } from "@/entities/session";
import { api } from "@/shared/api/http";
import styles from "./telegram-settings.module.css";

const categories = [
  {
    key: "notifyWork",
    label: "Работы",
    description: "Новые ответы и проверки",
  },
  {
    key: "notifyLessons",
    label: "Занятия",
    description: "Напоминания о занятиях",
  },
  {
    key: "notifyBugReports",
    label: "Баг-репорты",
    description: "Новые обращения в поддержку",
  },
  { key: "notifyPayments", label: "Оплаты", description: "Записи о переводах" },
] as const;
type Category = (typeof categories)[number]["key"];
type Status = {
  enabled: boolean;
  connected: boolean;
  candidate: string | null;
  preferences?: Record<Category, boolean>;
};
type BotLink = { url: string; expiresAt: string };

export function TelegramSettings({ panel = false }: { panel?: boolean }) {
  const [opened, setOpened] = useState(false);
  const [params, setParams] = useSearchParams();
  const { data: account } = useQuery(sessionQuery);
  const client = useQueryClient();
  const key = ["telegram", "status", account?.id];
  const status = useQuery({
    queryKey: key,
    queryFn: () => api<Status>("telegram"),
    enabled: !!account?.id,
    refetchInterval: opened ? 3000 : false,
    retry: false,
  });
  const reload = () => client.invalidateQueries({ queryKey: key });
  const link = useMutation({
    mutationFn: () => api<BotLink>("telegram/link", "POST"),
    onSuccess: reload,
  });
  const confirm = useMutation({
    mutationFn: () => api<void>("telegram/confirm", "POST"),
    onSuccess: async () => {
      setOpened(false);
      link.reset();
      await reload();
    },
  });
  const disconnect = useMutation({
    mutationFn: () => api<void>("telegram/link", "DELETE"),
    onSuccess: async () => {
      link.reset();
      await reload();
    },
  });
  const preference = useMutation({
    mutationFn: ({
      category,
      enabled,
    }: {
      category: Category;
      enabled: boolean;
    }) => api("telegram/preferences", "PATCH", { category, enabled }),
    onSuccess: reload,
  });
  const begin = () => {
    setOpened(true);
    if (!link.data || Date.parse(link.data.expiresAt) <= Date.now())
      link.mutate();
  };
  const activeLink =
    link.data && Date.parse(link.data.expiresAt) > Date.now()
      ? link.data
      : null;
  const connected = status.data?.connected;
  useEffect(() => {
    if (!panel || params.get("telegram") !== "connect" || !status.data) return;
    if (!status.data.connected) setOpened(true);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("telegram");
      return next;
    }, { replace: true });
  }, [panel, params, setParams, status.data]);
  const error = status.error ?? disconnect.error ?? preference.error;
  const contents = (
    <Stack gap={16}>
      {panel && (
        <Group gap={8} wrap="nowrap">
          <TelegramIcon />
          <Stack gap={3}>
            <Title order={2}>Telegram</Title>
            <Badge className={styles.status}>
              {status.isPending
                ? "Проверяем…"
                : connected
                  ? "Подключён"
                  : "Не подключён"}
            </Badge>
          </Stack>
        </Group>
      )}
      {error && (
        <Alert color="red" role="alert">
          {error.message}
        </Alert>
      )}
      {connected ? (
        <>
          <Text size="sm" c="dimmed">
            Выберите, какие события получать в боте.
          </Text>
          <Divider />
          <Stack gap={12}>
            {categories
              .filter(({ key }) => {
                if (account?.role === "ADMIN")
                  return key === "notifyBugReports";
                if (account?.role === "PARENT") return key === "notifyPayments";
                return key !== "notifyBugReports";
              })
              .map(({ key: category, label, description }) => (
                <Group key={category} justify="space-between" wrap="nowrap">
                  <Stack gap={2}>
                    <Text size="sm" fw={500}>
                      {label}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {description}
                    </Text>
                  </Stack>
                  <Switch
                    aria-label={label}
                    checked={status.data?.preferences?.[category] ?? true}
                    disabled={preference.isPending || !status.data?.preferences}
                    onChange={(event) =>
                      preference.mutate({
                        category,
                        enabled: event.currentTarget.checked,
                      })
                    }
                    classNames={{ track: styles.track, thumb: styles.thumb }}
                  />
                </Group>
              ))}
          </Stack>
          <Divider />
          <Button
            variant="light"
            w="fit-content"
            loading={disconnect.isPending}
            onClick={() => disconnect.mutate()}
          >
            Отключить Telegram
          </Button>
        </>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            {account?.role === "ADMIN"
              ? "Получайте уведомления о новых обращениях без содержимого баг-репортов."
              : account?.role === "PARENT"
                ? "Получайте уведомления об оплате занятий в Telegram."
                : "Получайте уведомления о работах, занятиях и оплатах в Telegram."}
          </Text>
          {status.data && !status.data.enabled && (
            <Text c="dimmed" size="xs">
              Бот платформы ещё не настроен.
            </Text>
          )}
          <Button
            w="fit-content"
            disabled={!status.data?.enabled}
            onClick={begin}
          >
            Подключить Telegram
          </Button>
        </>
      )}
    </Stack>
  );

  return (
    <>
      {panel ? <Paper className={styles.panel}>{contents}</Paper> : contents}
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        centered
        radius="xl"
        size={600}
        padding={24}
        title={
          <Group gap={10}>
            <TelegramIcon />
            <Title order={2}>Подключить Telegram</Title>
          </Group>
        }
        closeButtonProps={{ "aria-label": "Закрыть подключение" }}
        classNames={{ content: styles.modal, header: styles.modal }}
      >
        <Stack gap={16}>
          <Text size="sm" c="dimmed">
            Привяжите Telegram, чтобы получать уведомления из кабинета.
          </Text>
          <Box className={styles.steps}>
            <List type="ordered" spacing="xs" size="sm" fw={500}>
              <List.Item>Откройте бота из кабинета.</List.Item>
              <List.Item>Нажмите «Старт» в Telegram.</List.Item>
              <List.Item>Вернитесь и подтвердите подключение.</List.Item>
            </List>
          </Box>
          {(link.error || confirm.error) && (
            <Alert color="red" role="alert">
              {(link.error ?? confirm.error)?.message}
            </Alert>
          )}
          {status.data?.candidate && (
            <Text size="sm">
              Аккаунт для привязки · {status.data.candidate}
            </Text>
          )}
          <Group justify="flex-end" gap={8}>
            <Button variant="light" onClick={() => setOpened(false)}>
              Отмена
            </Button>
            {status.data?.candidate ? (
              <Button
                loading={confirm.isPending}
                onClick={() => confirm.mutate()}
              >
                Подтвердить подключение
              </Button>
            ) : activeLink ? (
              <Button
                component="a"
                href={activeLink.url}
                target="_blank"
                rel="noreferrer"
              >
                Открыть бота
              </Button>
            ) : (
              <Button loading={link.isPending} onClick={() => link.mutate()}>
                Получить ссылку
              </Button>
            )}
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

function TelegramIcon() {
  return (
    <Box className={styles.icon}>
      <Image src="/assets/telegram.svg" alt="" w={20} h={20} />
    </Box>
  );
}
