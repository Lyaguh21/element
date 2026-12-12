import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  Alert,
  NumberInput,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/admin-api";
import type { Account, Plan, Tutor } from "../api/admin-api";
import styles from "./admin.module.css";

const tutorKey = ["admin", "tutors"] as const;
const plans = [
  { value: "BASIC", label: "Базовый" },
  { value: "PRO", label: "Pro" },
];
const number = new Intl.NumberFormat("ru-RU");

export function TutorsPanel() {
  const notify = useActionNotification();
  const client = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: tutorKey,
    queryFn: () => api<Tutor[]>("admin/tutors"),
    retry: false,
  });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState("");
  const tutors = data ?? [];
  const filter = search.toLocaleLowerCase("ru").trim();
  const shown = tutors.filter(({ name, login }) =>
    `${name} ${login}`.toLocaleLowerCase("ru").includes(filter),
  );
  const tutor = tutors.find(({ id }) => id === selected);
  const refresh = () => client.invalidateQueries({ queryKey: tutorKey });
  const create = useMutation({
    mutationFn: (details: { name: string; login: string; plan: Plan }) =>
      api<{ account: Account; temporaryPassword: string }>(
        "admin/tutors",
        "POST",
        details,
      ),
    onSuccess: () => {
      notify("Репетитор добавлен");
      return refresh();
    },
  });
  const plan = useMutation({
    mutationFn: ({ id, plan }: { id: string; plan: Plan }) =>
      api(`admin/tutors/${id}/plan`, "PUT", { plan }),
    onSuccess: () => {
      notify("Тариф обновлён");
      return refresh();
    },
  });
  const [limit, setLimit] = useState<number | string>("");
  const quota = useMutation({
    mutationFn: (id: string) =>
      api("admin/tutors/" + id + "/ai-limit", "PUT", {
        limit: limit === "" ? null : Number(limit),
      }),
    onSuccess: () => {
      notify("Лимит ЭлементAI обновлён");
      return refresh();
    },
    onError: (error) => notify(error.message, "error"),
  });
  const access = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api(`admin/tutors/${id}/access`, "PUT", { enabled }),
    onSuccess: () => {
      notify("Доступ обновлён");
      return refresh();
    },
  });

  return (
    <Stack gap={16}>
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing={12}>
        {[
          ["Репетиторы", tutors.length],
          ["Активные кабинеты", tutors.filter(({ enabled }) => enabled).length],
          [
            "Активные ученики",
            tutors.reduce((sum, { students }) => sum + students, 0),
          ],
          [
            "Запросы ИИ за 30 дней",
            tutors.reduce((sum, { requests30d }) => sum + requests30d, 0),
          ],
        ].map(([label, value]) => (
          <Paper key={label} className={styles.metric}>
            <Text size="sm" c="dimmed">
              {label}
            </Text>
            <Text fz={26} fw={600}>
              {isPending || error ? "—" : number.format(Number(value))}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      <Paper className={styles.panel}>
        <Stack gap={16}>
          <Group justify="space-between">
            <TextInput
              aria-label="Поиск репетитора"
              placeholder="Имя или логин"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
            <Button
              onClick={() => {
                create.reset();
                setCopied("");
                setCreating(true);
              }}
            >
              Добавить репетитора
            </Button>
          </Group>
          {isPending && <Text role="status">Загружаем репетиторов…</Text>}
          {error && (
            <Alert color="red" role="alert">
              {error.message}
            </Alert>
          )}
          {data && (
            <Table.ScrollContainer minWidth={760}>
              <Table verticalSpacing={14}>
                <Table.Thead>
                  <Table.Tr>
                    {[
                      "Репетитор",
                      "Тариф",
                      "Доступ",
                      "Ученики",
                      "ИИ-запросы / токены за 30 дней",
                      "",
                    ].map((label) => (
                      <Table.Th key={label}>{label}</Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {shown.map((row) => (
                    <Table.Tr key={row.id}>
                      <Table.Td>
                        <Text fw={500} size="sm">
                          {row.name}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {row.login}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge
                          color={row.plan === "PRO" ? "lime.4" : "ink.1"}
                          c="ink.9"
                          variant="filled"
                        >
                          {plans.find(({ value }) => value === row.plan)?.label}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm">
                          {row.enabled ? "Активен" : "Заблокирован"}
                        </Text>
                      </Table.Td>
                      <Table.Td>{number.format(row.students)}</Table.Td>
                      <Table.Td>
                        {number.format(row.requests30d)} /{" "}
                        {number.format(row.tokens30d)}
                      </Table.Td>
                      <Table.Td>
                        <Button
                          variant="light"
                          size="compact-sm"
                          h={32}
                          aria-label={`Управлять: ${row.name}`}
                          onClick={() => {
                            plan.reset();
                            access.reset();
                            setLimit(row.aiLimit ?? "");
                            setSelected(row.id);
                          }}
                        >
                          Управлять
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
              {!shown.length && (
                <Text c="dimmed" py={12}>
                  {filter ? "Репетиторы не найдены" : "Репетиторов пока нет"}
                </Text>
              )}
            </Table.ScrollContainer>
          )}
        </Stack>
      </Paper>
      <Modal
        opened={creating}
        onClose={() => {
          if (!create.isPending) {
            setCreating(false);
            create.reset();
          }
        }}
        centered
        radius="xl"
        title={create.data ? "Репетитор добавлен" : "Новый репетитор"}
      >
        {create.data ? (
          <Stack gap={16}>
            <Text size="sm">
              Передайте временные данные репетитору. Пароль отображается один
              раз.
            </Text>
            <TextInput
              label="Логин"
              value={create.data.account.login}
              readOnly
            />
            <TextInput
              label="Временный пароль"
              value={create.data.temporaryPassword}
              readOnly
            />
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    `Логин: ${create.data.account.login}\nВременный пароль: ${create.data.temporaryPassword}`,
                  );
                  setCopied("Данные скопированы");
                } catch {
                  setCopied("Не удалось скопировать данные");
                }
              }}
            >
              Скопировать данные
            </Button>
            {copied && (
              <Text role="status" size="sm">
                {copied}
              </Text>
            )}
          </Stack>
        ) : (
          <Stack
            gap={16}
            renderRoot={(props) => (
              <form
                {...props}
                onSubmit={(event) => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  create.mutate({
                    name: String(fields.get("name")).trim(),
                    login: String(fields.get("login")).trim(),
                    plan: fields.get("plan") === "PRO" ? "PRO" : "BASIC",
                  });
                }}
              />
            )}
          >
            <TextInput
              label="Имя репетитора"
              name="name"
              minLength={2}
              maxLength={120}
              required
            />
            <TextInput
              label="Логин"
              name="login"
              minLength={3}
              maxLength={64}
              description="Латиница, цифры, точка, дефис и подчёркивание"
              required
            />
            <Select
              label="Тариф"
              name="plan"
              data={plans}
              defaultValue="BASIC"
              allowDeselect={false}
            />
            {create.isError && (
              <Alert color="red" role="alert">
                {create.error.message}
              </Alert>
            )}
            <Button type="submit" loading={create.isPending}>
              Создать кабинет
            </Button>
          </Stack>
        )}
      </Modal>
      <Modal
        opened={!!tutor}
        onClose={() => setSelected(undefined)}
        centered
        radius="xl"
        title={tutor?.name}
      >
        {tutor && (
          <Stack gap={16}>
            <Title order={2} size="h3">
              Доступ к кабинету
            </Title>
            <Select
              label="Тариф"
              data={plans}
              value={tutor.plan}
              allowDeselect={false}
              disabled={plan.isPending}
              onChange={(value) => {
                if (value === "BASIC" || value === "PRO")
                  plan.mutate({ id: tutor.id, plan: value });
              }}
            />
            <NumberInput
              label="Лимит токенов ЭлементAI за 30 дней"
              placeholder="Без ограничения"
              min={0}
              max={2147483647}
              description={
                "Использовано: " +
                number.format(tutor.tokens30d) +
                ". Оставьте пустым для снятия лимита. Ноль отключает запросы."
              }
              allowDecimal={false}
              allowNegative={false}
              value={limit}
              onChange={setLimit}
            />
            <Button
              variant="light"
              loading={quota.isPending}
              onClick={() => quota.mutate(tutor.id)}
            >
              Сохранить лимит
            </Button>
            <Text size="sm">
              {tutor.enabled
                ? "Доступ открыт. Блокировка завершит действующие сессии."
                : "Доступ заблокирован."}
            </Text>
            {(plan.error || access.error) && (
              <Alert color="red" role="alert">
                {(plan.error ?? access.error)?.message}
              </Alert>
            )}
            <Button
              color={tutor.enabled ? "red" : "ink"}
              variant={tutor.enabled ? "light" : "filled"}
              loading={access.isPending}
              onClick={() =>
                access.mutate({ id: tutor.id, enabled: !tutor.enabled })
              }
            >
              {tutor.enabled ? "Заблокировать доступ" : "Восстановить доступ"}
            </Button>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}
