import { Button, Paper, Stack, Title } from "@mantine/core";
import { Link } from "react-router";

export function SectionPage({ title }: { title: string }) {
  return (
    <Paper bg="var(--element-surface)" radius="xl" p={24}>
      <Stack gap={20}>
        <Title order={1}>{title}</Title>
        <Button component={Link} to="/" w="fit-content">
          На главную
        </Button>
      </Stack>
    </Paper>
  );
}
