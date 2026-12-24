import {
  Alert, Button, Divider, Group, Modal, NumberInput, Paper, Select, Stack, Text,
} from "@mantine/core";
import { IconPackage, IconTrash } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatMoney } from "@/entities/finance";
import { api } from "@/shared/api/http";
import { useActionNotification } from "@/shared/lib/use-action-notification";

type Package = {
  id: string;
  purchasedAt: string;
  lessonCount: number;
  priceKopecks: number;
  remaining: number;
};

export function StudentScheduleDialog({
  students, initialId, onClose,
}: {
  students: { id: string; name: string }[];
  initialId: string | null;
  onClose: () => void;
}) {
  const [id, setId] = useState(initialId);
  return (
    <Modal opened title="Занятия ученика" centered onClose={onClose}>
      <Stack>
        <Select
          label="Ученик"
          placeholder="Выберите ученика"
          searchable
          data={students.map(({ id, name }) => ({ value: id, label: name }))}
          value={id}
          onChange={setId}
        />
        {id && <StudentSchedule key={id} id={id} />}
      </Stack>
    </Modal>
  );
}

function StudentSchedule({ id }: { id: string }) {
  const client = useQueryClient();
  const notify = useActionNotification();
  const [lessonCount, setLessonCount] = useState<number | string>("");
  const [price, setPrice] = useState<number | string>("");
  const [confirm, setConfirm] = useState(false);
  const queryKey = ["calendar", "packages", id];
  const path = `calendar/students/${id}`;
  const packages = useQuery({
    queryKey,
    queryFn: () => api<Package[]>(`${path}/packages`),
    refetchInterval: 60_000,
  });
  const add = useMutation({
    mutationFn: (input: { lessonCount: number; priceKopecks: number }) =>
      api(`${path}/packages`, "POST", input),
    onSuccess: async () => {
      setLessonCount("");
      setPrice("");
      notify("Пакет добавлен");
      await client.invalidateQueries({ queryKey });
    },
  });
  const cancel = useMutation({
    mutationFn: () => api(`${path}/cancel`, "POST"),
    onSuccess: async () => {
      setConfirm(false);
      notify("Будущие занятия отменены");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["calendar"] }),
        client.invalidateQueries({ queryKey: ["finance"] }),
      ]);
    },
  });
  const priceKopecks = typeof price === "number" ? Math.round(price * 100) : 0;
  const error = packages.error ?? add.error ?? cancel.error;
  return (
    <Stack gap="sm">
      {error && <Alert color="red" role="alert">{error.message}</Alert>}
      {packages.isPending && <Text size="sm" c="dimmed">Загружаем пакеты…</Text>}
      {packages.data && (
        <Text fw={600}>Осталось оплаченных занятий: {packages.data.reduce((sum, pack) => sum + pack.remaining, 0)}</Text>
      )}
      {packages.data?.slice().reverse().map((pack) => (
        <Paper withBorder p="sm" key={pack.id}>
          <Group justify="space-between">
            <Text size="sm" fw={500}>Осталось {pack.remaining} из {pack.lessonCount}</Text>
            <Text size="sm">{formatMoney(pack.priceKopecks)}</Text>
          </Group>
          <Text size="xs" c="dimmed">{new Date(pack.purchasedAt).toLocaleDateString("ru-RU")}</Text>
        </Paper>
      ))}
      <Text size="sm" c="dimmed">Пакет расходуется на завершившиеся занятия после покупки. Пробные занятия и отмеченные пропуски не списываются. Оплаты в разделе «Финансы» учитываются отдельно.</Text>
      <Stack
        component="form"
        gap="sm"
        onSubmit={(event) => {
          event.preventDefault();
          if (typeof lessonCount === "number" && Number.isInteger(lessonCount) &&
              lessonCount >= 1 && lessonCount <= 1000 && priceKopecks > 0 &&
              priceKopecks <= 2_147_483_647 && !add.isPending)
            add.mutate({ lessonCount, priceKopecks });
        }}
      >
        <NumberInput label="Занятий в пакете" min={1} max={1000} allowDecimal={false} required value={lessonCount} onChange={setLessonCount} />
        <NumberInput label="Стоимость пакета, ₽" min={0.01} max={21_474_836.47} decimalScale={2} required value={price} onChange={setPrice} />
        <Button type="submit" leftSection={<IconPackage size={18} />} loading={add.isPending}>
          Добавить оплаченный пакет
        </Button>
      </Stack>
      <Divider />
      {confirm ? (
        <Stack gap="xs">
          <Text size="sm">Отменить все будущие индивидуальные занятия ученика, включая еженедельные?</Text>
          <Group>
            <Button variant="default" disabled={cancel.isPending} onClick={() => setConfirm(false)}>Назад</Button>
            <Button color="red" loading={cancel.isPending} onClick={() => cancel.mutate()}>Подтвердить отмену</Button>
          </Group>
        </Stack>
      ) : (
        <Button color="red" variant="subtle" leftSection={<IconTrash size={18} />} onClick={() => setConfirm(true)}>
          Отменить будущие занятия
        </Button>
      )}
    </Stack>
  );
}
