import { useActionNotification } from "@/shared/lib/use-action-notification";
import { Alert, Button, Group, Stack, TextInput } from "@mantine/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sessionQuery, type Account } from "@/entities/session";
import { api } from "@/shared/api/http";

export function TutorNameSettings({ name }: { name: string }) {
  const notify = useActionNotification();
  const client = useQueryClient();
  const [value, setValue] = useState(name);
  const save = useMutation({
    mutationFn: (nextName: string) =>
      api<Account>("account/name", "PUT", { name: nextName }),
    onSuccess: (account) => {
      client.setQueryData<Account>(sessionQuery.queryKey, (current) =>
        current ? { ...current, name: account.name } : account,
      );
      setValue(account.name);
      notify("ФИО сохранено");
    },
  });

  return (
    <Stack
      component="form"
      gap="sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim().length >= 2 && value.trim() !== name)
          save.mutate(value.trim());
      }}
    >
      <TextInput
        label="ФИО"
        value={value}
        onChange={(event) => setValue(event.currentTarget.value)}
        required
        minLength={2}
        maxLength={120}
      />
      {save.error && (
        <Alert color="red" role="alert">
          {save.error.message}
        </Alert>
      )}
      <Group justify="flex-end">
        <Button
          type="submit"
          loading={save.isPending}
          disabled={value.trim().length < 2 || value.trim() === name}
        >
          Сохранить ФИО
        </Button>
      </Group>
    </Stack>
  );
}
