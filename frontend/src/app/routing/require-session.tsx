import { Alert, Button, Center, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router";
import { homeFor, sessionQuery } from "@/entities/session";
import type { Role } from "@/entities/session";

export function RequireSession({ role }: { role?: Role }) {
  const { data, isPending, error, refetch } = useQuery(sessionQuery);
  const { pathname, search, hash } = useLocation();

  if (isPending)
    return (
      <Center mih="100dvh">
        <Text role="status" c="dimmed">
          Проверяем сессию…
        </Text>
      </Center>
    );
  if (error)
    return (
      <Center mih="100dvh" p={24}>
        <Alert color="red" role="alert" title="Не удалось проверить сессию">
          <Stack gap={8} align="flex-start">
            <Text size="sm">{error.message}</Text>
            <Button
              variant="light"
              onClick={() => {
                void refetch();
              }}
            >
              Повторить
            </Button>
          </Stack>
        </Alert>
      </Center>
    );
  if (!data || data.mustChangePassword)
    return (
      <Navigate
        replace
        to="/login"
        state={{ from: pathname + search + hash }}
      />
    );
  if (role && role !== data.role)
    return <Navigate replace to={homeFor(data.role)} />;
  return <Outlet />;
}
