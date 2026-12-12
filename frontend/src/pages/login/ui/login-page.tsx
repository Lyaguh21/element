import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  Alert,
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
import {
  homeFor,
  replaceSession,
  sessionQuery,
  useSignOut,
} from "@/entities/session";
import type { Account } from "@/entities/session";
import { api } from "@/shared/api/http";
import styles from "./login.module.css";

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
  const login = useMutation({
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
  const error = changing ? (update.error ?? signOut.error) : login.error;
  const busy = login.isPending || update.isPending || signOut.isPending;

  return (
    <Box component="main" className={styles.page}>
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
          {session.isPending && (
            <Text role="status" size="sm" c="dimmed">
              Проверяем сессию…
            </Text>
          )}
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
          {session.isSuccess && (
            <Stack
              gap={16}
              key={changing ? "password-change" : "login"}
              renderRoot={(props) => (
                <form
                  {...props}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    const password = String(fields.get("password") ?? "");
                    if (changing)
                      update.mutate({
                        password,
                        newPassword: String(fields.get("newPassword") ?? ""),
                      });
                    else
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
              {changing && (
                <PasswordInput
                  size="lg"
                  placeholder="Введите новый пароль"
                  visibilityToggleButtonProps={{
                    "aria-label": "Показать или скрыть новый пароль",
                  }}
                  name="newPassword"
                  label="Новый пароль"
                  description="Не менее 12 символов"
                  autoComplete="new-password"
                  required
                  withAsterisk={false}
                  minLength={12}
                  maxLength={128}
                  disabled={busy}
                />
              )}
              {error && (
                <Alert color="red" role="alert">
                  {error.message}
                </Alert>
              )}
              <Button type="submit" mt={4} h={50} loading={busy}>
                {changing ? "Сохранить пароль" : "Войти"}
              </Button>
              {changing && (
                <Button
                  variant="subtle"
                  disabled={busy}
                  onClick={() => {
                    login.reset();
                    update.reset();
                    signOut.mutate();
                  }}
                >
                  Войти в другой аккаунт
                </Button>
              )}
            </Stack>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
