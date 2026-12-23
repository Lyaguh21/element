import { Button, Center, Group, Paper, Stack, Text, Title } from "@mantine/core";

export function ApplicationError() {
  return (
    <Center component="main" mih="100dvh" p="md" bg="var(--element-background)">
      <Paper p="xl" radius="xl" maw={480} w="100%" withBorder>
        <Stack gap="md">
          <Title order={1} size="h2">Ой, видимо, у нас возникла ошибка</Title>
          <Text c="dimmed">Обновите страницу. Если ошибка повторится, расскажите нам о ней.</Text>
          <Group>
            <Button onClick={() => window.location.reload()}>Обновить страницу</Button>
            <Button component="a" href="/support" variant="light">
              Пожаловаться об ошибке
            </Button>
          </Group>
        </Stack>
      </Paper>
    </Center>
  );
}
