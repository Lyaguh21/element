import { LineChart } from "@mantine/charts";
import { Stack, Text, Title } from "@mantine/core";

export function AccuracyChart({
  data,
}: {
  data: { date: string; score: number | null }[];
}) {
  return (
    <Stack gap="xs">
      <Title order={2}>Динамика правильности</Title>
      <Text size="sm" c="dimmed">
        Доля набранных баллов по проверенным работам за неделю.
      </Text>
      {data.some((point) => point.score !== null) ? (
        <LineChart
          h={200}
          data={data}
          dataKey="date"
          series={[{ name: "score", label: "Правильность", color: "teal.8" }]}
          curveType="linear"
          connectNulls={false}
          withDots
          yAxisProps={{
            domain: [0, 100],
            ticks: [0, 25, 50, 75, 100],
            width: 50,
            tickFormatter: (value: number) => value + "%",
          }}
          valueFormatter={(value) => value + "%"}
          gridAxis="y"
          aria-label="Динамика правильности за четыре недели"
        />
      ) : (
        <Text size="sm" c="dimmed">
          За период нет проверенных работ.
        </Text>
      )}
    </Stack>
  );
}
