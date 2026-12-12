import { Alert, Button, Stack, Text } from "@mantine/core";
import { Link } from "react-router";
import { ApiError } from "@/shared/api/http";

export function CourseLoadState({
  pending,
  error,
  onRetry,
}: {
  pending: boolean;
  error: Error | null;
  onRetry: () => void;
}) {
  if (pending)
    return (
      <Text role="status" c="dimmed">
        Загружаем материалы…
      </Text>
    );
  if (!error) return null;
  const signIn = error instanceof ApiError && [401, 403].includes(error.status);
  return (
    <Alert
      color={signIn ? "ink" : "red"}
      role="alert"
      title={signIn ? "Войдите в кабинет репетитора" : error.message}
    >
      <Stack gap={8} align="flex-start">
        {signIn ? (
          <Button component={Link} to="/login" variant="light">
            Войти
          </Button>
        ) : (
          <Button variant="light" onClick={onRetry}>
            Повторить
          </Button>
        )}
      </Stack>
    </Alert>
  );
}
