import { Badge, Group, Stack, Text } from "@mantine/core";

export function WorkScore({
  score,
  maximum,
  prominent = false,
}: {
  score: number | null;
  maximum: number;
  prominent?: boolean;
}) {
  if (score === null)
    return (
      <Text size="sm" c="dimmed">
        —
      </Text>
    );
  const percent = maximum > 0 ? Math.round((100 * score) / maximum) : null;
  const level =
    percent === null
      ? null
      : percent >= 80
        ? ["green", "Высокий результат"]
        : percent >= 50
          ? ["orange", "Средний результат"]
          : ["red", "Есть над чем поработать"];
  const label = score + " из " + maximum;
  if (!prominent)
    return (
      <Badge variant="light" color={level?.[0] ?? "gray"} tt="none">
        {label}
      </Badge>
    );
  return (
    <Stack gap={6}>
      <Text fz="clamp(2rem, 4vw, 3rem)" fw={700} lh={1.1}>
        {label}
      </Text>
      {level && (
        <Group gap="xs">
          <Text fw={600}>{percent}%</Text>
          <Badge variant="light" color={level[0]} tt="none">
            {level[1]}
          </Badge>
        </Group>
      )}
    </Stack>
  );
}
