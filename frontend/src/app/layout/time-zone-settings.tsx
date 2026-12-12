import { useActionNotification } from "@/shared/lib/use-action-notification";
import { Alert, Button, Group, Select, Stack, Text } from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sessionQuery } from "@/entities/session";
import type { Account } from "@/entities/session";
import { api } from "@/shared/api/http";
import { moscowOffset, timeZoneChoices } from "@/shared/config/time-zone";

export function TimeZoneSettings() {
  const notify = useActionNotification();
  const client = useQueryClient();
  const { data } = useQuery(sessionQuery);
  const [value, setValue] = useState(
    String(data?.utcOffsetMinutes ?? moscowOffset),
  );
  const save = useMutation({
    mutationFn: () =>
      api<Account>("account/time-zone", "PUT", {
        utcOffsetMinutes: Number(value),
      }),
    onSuccess: (account) => {
      client.setQueryData<Account>(sessionQuery.queryKey, (current) =>
        current
          ? { ...current, utcOffsetMinutes: account.utcOffsetMinutes }
          : account,
      );
      notify("Часовой пояс сохранён");
    },
  });
  return (
    <Stack gap={16}>
      <Text size="sm" c="dimmed">
        Занятия планируются по Москве. Этот параметр меняет время в календаре.
        Смещение фиксированное.
      </Text>
      <Select
        label="Часовой пояс календаря"
        searchable
        data={timeZoneChoices}
        value={value}
        allowDeselect={false}
        onChange={(zone) => {
          if (zone) setValue(zone);
        }}
        nothingFoundMessage="Часовой пояс не найден"
      />
      {save.error && (
        <Alert color="red" role="alert">
          {save.error.message}
        </Alert>
      )}
      <Group justify="flex-end">
        <Button
          onClick={() => save.mutate()}
          loading={save.isPending}
          disabled={Number(value) === (data?.utcOffsetMinutes ?? moscowOffset)}
        >
          Сохранить
        </Button>
      </Group>
    </Stack>
  );
}
