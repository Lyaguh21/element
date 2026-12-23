import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  Alert,
  Anchor,
  Box,
  Button,
  Group,
  Image,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router";
import { useState } from "react";
import {
  homeFor,
  replaceSession,
  sessionQuery,
  useSignOut,
} from "@/entities/session";
import type { Account } from "@/entities/session";
import { api } from "@/shared/api/http";
import styles from "./login.module.css";

const cookieNoticeKey = "element:cookie-notice";

function hasAcceptedCookies() {
  try {
    return window.localStorage.getItem(cookieNoticeKey) === "accepted";
  } catch {
    return false;
  }
}

function safeReturn(state: unknown, account: Account) {
  const from =
    state && typeof state === "object" && "from" in state
      ? state.from
      : undefined;
  return typeof from === "string" &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    !from.includes("\\") &&
    !from.startsWith("/login")
    ? from
    : homeFor(account.role);
}

export function LoginPage() {
  const { state } = useLocation();
  const client = useQueryClient();
  const session = useQuery(sessionQuery);
  const signOut = useSignOut();
  const notify = useActionNotification();
  const [validation, setValidation] = useState("");
  const [cookieAccepted, setCookieAccepted] = useState(hasAcceptedCookies);
  const login = useMutation({
    gcTime: 0,
    mutationFn: (values: { login: string; password: string }) =>
      api<Account>("session", "POST", values),
    onSuccess: (account) => {
      if (!account.mustChangePassword) {
        window.location.replace(safeReturn(state, account));
        return;
      }
      replaceSession(client, account);
    },
  });
  const update = useMutation({
    gcTime: 0,
    mutationFn: (values: { password: string; newPassword: string }) =>
      api("account/password", "PUT", values),
    onSuccess: () => {
      replaceSession(client, null);
      notify("Пароль обновлён. Войдите с новым паролем.");
      login.reset();
    },
  });
  if (session.data && !session.data.mustChangePassword)
    return <Navigate to={safeReturn(state, session.data)} replace />;

  const changing = !!session.data?.mustChangePassword;
  const temporary =
    changing && login.data?.id === session.data?.id
      ? login.variables?.password
      : undefined;
  const error = changing ? (update.error ?? signOut.error) : login.error;
  const busy = login.isPending || update.isPending || signOut.isPending;
  const canSubmit = session.isSuccess && !busy;

  return (
    <Box component="main" className={styles.page} data-cookie-notice={!cookieAccepted || undefined}>
      <Paper className={styles.card} aria-labelledby="login-heading">
        <Stack gap={24}>
          <Group gap={10} wrap="nowrap" justify="center">
            <Image src="/assets/logo.svg" alt="" w={40} h={40} />
            <Text component="span" fz={26} fw={500} lh={1}>
              Элемент
            </Text>
          </Group>
          <Stack gap={4}>
            <Title id="login-heading" order={1} className={styles.title}>
              {changing ? "Смена пароля" : "Вход"}
            </Title>
            <Text c="dimmed" size="sm">
              {changing
                ? "Установите постоянный пароль для аккаунта."
                : "Используйте логин, выданный при подключении."}
            </Text>
          </Stack>
          {session.isError && (
            <Alert title="Не удалось проверить сессию" color="red">
              <Button
                variant="light"
                onClick={() => {
                  void session.refetch();
                }}
              >
                Повторить
              </Button>
            </Alert>
          )}
          <Stack
            gap={16}
            key={changing ? session.data?.id : "login"}
            renderRoot={(props) => (
              <form
                {...props}
                onInput={() => {
                  setValidation("");
                  if (update.isError) update.reset();
                }}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!canSubmit) return;
                  const fields = new FormData(event.currentTarget);
                  const password =
                    temporary ?? String(fields.get("password") ?? "");
                  if (changing) {
                    const newPassword = String(
                      fields.get("newPassword") ?? "",
                    );
                    if (newPassword !== fields.get("confirmation")) {
                      setValidation(
                        "Пароли не совпадают. Повторите новый пароль.",
                      );
                      return;
                    }
                    if (newPassword === password) {
                      setValidation(
                        "Новый пароль должен отличаться от временного.",
                      );
                      return;
                    }
                    update.mutate({ password, newPassword });
                  } else
                    login.mutate({
                      login: String(fields.get("login") ?? "").trim(),
                      password,
                    });
                }}
              />
            )}
          >
            {!changing && (
              <TextInput
                size="lg"
                name="login"
                label="Логин"
                placeholder="Введите логин"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                withAsterisk={false}
                maxLength={64}
                disabled={busy}
              />
            )}
            {!temporary && (
              <PasswordInput
                size="lg"
                placeholder={
                  changing ? "Введите временный пароль" : "Введите пароль"
                }
                visibilityToggleButtonProps={{
                  "aria-label": "Показать или скрыть пароль",
                }}
                name="password"
                label={changing ? "Временный пароль" : "Пароль"}
                autoComplete="current-password"
                required
                withAsterisk={false}
                maxLength={128}
                disabled={busy}
              />
            )}
            {changing && (
              <>
                <PasswordInput
                  size="lg"
                  placeholder="Введите новый пароль"
                  visibilityToggleButtonProps={{
                    "aria-label": "Показать или скрыть новый пароль",
                  }}
                  name="newPassword"
                  label="Новый пароль"
                  description="Не менее 6 символов"
                  autoComplete="new-password"
                  required
                  withAsterisk={false}
                  minLength={6}
                  maxLength={128}
                  disabled={busy}
                />
                <PasswordInput
                  size="lg"
                  name="confirmation"
                  label="Повторите новый пароль"
                  placeholder="Введите новый пароль ещё раз"
                  autoComplete="new-password"
                  visibilityToggleButtonProps={{
                    "aria-label": "Показать или скрыть подтверждение пароля",
                  }}
                  required
                  withAsterisk={false}
                  minLength={6}
                  maxLength={128}
                  disabled={busy}
                />
              </>
            )}
            {(validation || error) && (
              <Alert color="red" role="alert">
                {validation || error?.message}
              </Alert>
            )}
            <Button type="submit" mt={4} h={50} loading={busy} disabled={!canSubmit}>
              {changing ? "Сохранить пароль" : "Войти"}
            </Button>
            {changing && (
              <Button
                type="button"
                variant="subtle"
                disabled={busy}
                onClick={() => {
                  setValidation("");
                  login.reset();
                  update.reset();
                  signOut.mutate();
                }}
              >
                Войти в другой аккаунт
              </Button>
            )}
          </Stack>
        </Stack>
      </Paper>
      {!cookieAccepted && (
        <Paper
          component="section"
          className={styles.cookieNotice}
          aria-labelledby="cookie-notice-heading"
          withBorder
          shadow="md"
          p="md"
          radius="lg"
        >
          <Stack gap={8}>
            <Title id="cookie-notice-heading" order={2} size="h5">
              Мы используем файлы cookie
            </Title>
            <Text size="sm" c="dimmed">
              Продолжая пользоваться сайтом, вы соглашаетесь с этим.{" "}
              <Anchor
                href={(import.meta.env.VITE_LEGAL_URL || "https://element-edu.ru/legal") + "#cookies"}
                size="sm"
              >
                Политика файлов cookie
              </Anchor>
            </Text>
            <Button
              size="compact-sm"
              ml="auto"
              onClick={() => {
                try {
                  window.localStorage.setItem(cookieNoticeKey, "accepted");
                } catch {
                  // The notice can still be dismissed if storage is blocked.
                }
                setCookieAccepted(true);
              }}
            >
              Согласен
            </Button>
          </Stack>
        </Paper>
      )}
    </Box>
  );
}
