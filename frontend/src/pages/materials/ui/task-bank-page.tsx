import { useActionNotification } from "@/shared/lib/use-action-notification";
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Code,
  Group,
  Image,
  Modal,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { FileInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { promptsQuery } from "@/entities/course";
import { api, ApiError } from "@/shared/api/http";
import { FormulaText } from "@/shared/ui/formula-text";
import { AssetIcon } from "@/shared/ui/asset-icon";
import styles from "./materials.module.css";

type BankRow = {
  externalId: string;
  subject: string;
  exam: string;
  kind: string;
  topic: string;
  statement: string;
  version: number;
};
type ImportPreview = {
  entries: Omit<BankRow, "version">[];
  total: number;
  replacements: number;
  images: number;
};
type BankDetail = BankRow & { body: Record<string, unknown>; packId: string };
type DetailContent = {
  text?: string;
  images?: string[];
  solution?: string;
  answer?: unknown;
  criteria?: unknown;
  variants?: DetailContent[];
};

function BankImport({
  close,
  saved,
}: {
  close: () => void;
  saved: (count: number) => void;
}) {
  const [text, setText] = useState("");
  const [archive, setArchive] = useState<File | null>(null);
  const [source, setSource] = useState<File | Record<string, unknown>>();
  const notify = useActionNotification();
  const prompts = useQuery(promptsQuery);
  const preview = useMutation({
    mutationFn: async () => {
      let data: unknown = archive;
      if (!archive) {
        try {
          data = JSON.parse(text) as unknown;
        } catch {
          throw new Error("Проверьте синтаксис JSON");
        }
      }
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new Error("Ожидается объект с массивом tasks");
      const input = data as File | Record<string, unknown>;
      const result = await api<ImportPreview>(
        "learning/bank/preview",
        "POST",
        input,
      );
      setSource(input);
      return result;
    },
  });
  const commit = useMutation({
    mutationFn: () =>
      api<{ imported: number }>("learning/bank/imports", "POST", source),
    onSuccess: (result) => saved(result.imported),
  });
  const error = commit.error ?? preview.error;
  const busy = preview.isPending || commit.isPending;
  return (
    <Modal
      opened
      centered
      size={780}
      radius="xl"
      title="Импорт банка заданий"
      onClose={close}
    >
      <Stack gap={14}>
        <Group gap={12}>
          <FileInput
            label="ZIP с JSON и папкой images"
            accept=".zip,application/zip"
            value={archive}
            disabled={busy}
            clearable
            onChange={(file) => {
              setArchive(file);
              setSource(undefined);
              preview.reset();
            }}
            flex={1}
          />
          <Button
            variant="light"
            mt="auto"
            disabled={!prompts.data}
            onClick={async () => {
              if (!prompts.data) return;
              try {
                await navigator.clipboard.writeText(prompts.data.bankImport);
                notify("Промпт скопирован");
              } catch {
                notify("Не удалось скопировать промпт", "error");
              }
            }}
          >
            Скопировать промпт
          </Button>
        </Group>
        {!archive && (
          <Textarea
            label="Или вставьте исходный JSON"
            autosize
            minRows={5}
            maxRows={12}
            value={text}
            disabled={busy}
            onChange={(event) => {
              setText(event.currentTarget.value);
              setSource(undefined);
              preview.reset();
            }}
          />
        )}
        {error && (
          <Alert color="red" role="alert" title={error.message}>
            {error instanceof ApiError &&
              error.issues.slice(0, 6).map(({ path, message }, index) => (
                <Text size="sm" key={index}>
                  {path} · {message}
                </Text>
              ))}
          </Alert>
        )}
        {preview.data && (
          <Stack gap={8}>
            <Group>
              <Badge>Заданий · {preview.data.total}</Badge>
              <Badge>Изображений · {preview.data.images}</Badge>
              {!!preview.data.replacements && (
                <Badge color="yellow">
                  Обновятся записи · {preview.data.replacements}
                </Badge>
              )}
            </Group>
            {preview.data.entries.map((entry) => (
              <Text key={entry.externalId} size="sm" lineClamp={2}>
                {entry.externalId} · {entry.statement}
              </Text>
            ))}
            {preview.data.total > preview.data.entries.length && (
              <Text size="xs" c="dimmed">
                В предпросмотре показаны первые 30 заданий.
              </Text>
            )}
          </Stack>
        )}
        <Group justify="flex-end">
          <Button
            variant="light"
            disabled={busy || (!archive && !text.trim())}
            onClick={() => preview.mutate()}
          >
            Проверить импорт
          </Button>
          <Button
            loading={commit.isPending}
            disabled={!source || busy}
            onClick={() => commit.mutate()}
          >
            Сохранить в банк
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function TaskBody({ value, packId }: { value: DetailContent; packId: string }) {
  return (
    <Stack gap={10}>
      {value.text && <FormulaText value={value.text} />}
      {!!value.images?.length && (
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          {value.images.map((name, index) => {
            const href =
              `/api/learning/bank/packs/${packId}/image?` +
              new URLSearchParams({ path: "images/" + name });
            return (
              <Anchor key={index} href={href} target="_blank" rel="noreferrer">
                <Image src={href} alt={name} mah={180} fit="contain" />
              </Anchor>
            );
          })}
        </SimpleGrid>
      )}
      {value.answer !== undefined && (
        <Text size="sm">
          <FormulaText
            value={
              "Ответ · " +
              (typeof value.answer === "string"
                ? value.answer
                : JSON.stringify(value.answer))
            }
          />
        </Text>
      )}
      {value.criteria !== undefined && (
        <Text size="sm">
          <FormulaText
            value={
              "Критерии · " +
              (typeof value.criteria === "string"
                ? value.criteria
                : JSON.stringify(value.criteria))
            }
          />
        </Text>
      )}
      {value.solution && <FormulaText value={value.solution} />}
    </Stack>
  );
}

function TaskPreview({ id, close }: { id: string; close: () => void }) {
  const query = useQuery({
    queryKey: ["bank", "task", id],
    queryFn: () =>
      api<BankDetail>("learning/bank/task?" + new URLSearchParams({ id })),
    retry: false,
  });
  const item = query.data;
  const [showJson, setShowJson] = useState(false);
  return (
    <Modal opened centered title={item?.topic || id} size={800} onClose={close}>
      {query.isPending && <Text role="status">Загружаем задание…</Text>}
      {query.error && (
        <Alert color="red" role="alert">
          {query.error.message}
        </Alert>
      )}
      {item && (
        <Stack gap={16}>
          <Text c="dimmed" size="sm">
            {item.subject} · {item.exam} · {item.kind} · версия {item.version}
          </Text>
          <TaskBody value={item.body} packId={item.packId} />
          {Array.isArray(item.body.variants) &&
            item.body.variants.map((variant, index) => (
              <Paper p={12} bg="var(--element-secondary)" key={index}>
                <Text fw={500} mb={6}>
                  Вариант {index + 1}
                </Text>
                <TaskBody
                  value={variant as DetailContent}
                  packId={item.packId}
                />
              </Paper>
            ))}
          <Button
            variant="light"
            w="fit-content"
            onClick={() => setShowJson(!showJson)}
          >
            {showJson ? "Скрыть исходный JSON" : "Показать исходный JSON"}
          </Button>
          {showJson && <Code block>{JSON.stringify(item.body, null, 2)}</Code>}
        </Stack>
      )}
    </Modal>
  );
}

export function TaskBankPage() {
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 250);
  const [offset, setOffset] = useState(0);
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string>();
  const notify = useActionNotification();
  const query = useQuery({
    queryKey: ["bank", "rows", debounced, offset],
    retry: false,
    queryFn: () =>
      api<{ items: BankRow[]; next: number | null }>(
        "learning/bank?" +
          new URLSearchParams({ search: debounced, offset: String(offset) }),
      ),
  });
  return (
    <Stack gap={20}>
      <Button
        component={Link}
        to="/materials"
        variant="subtle"
        h={32}
        px={0}
        w="fit-content"
        leftSection={<AssetIcon name="chevron-left" />}
      >
        Материалы
      </Button>
      <Group justify="space-between">
        <Title order={1}>Банк заданий</Title>
        <Button onClick={() => setOpen(true)}>Импортировать задания</Button>
      </Group>
      <Paper className={styles.library}>
        <Stack gap={16}>
          <TextInput
            label="Поиск по банку"
            placeholder="Предмет, тема, условие или ID"
            value={search}
            maxLength={140}
            leftSection={<AssetIcon name="search" />}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setOffset(0);
            }}
          />
          {query.isPending && <Text role="status">Загружаем банк…</Text>}
          {query.error && (
            <Alert color="red" role="alert">
              {query.error.message}
            </Alert>
          )}
          {query.isSuccess && !query.data.items.length && (
            <Text size="sm" c="dimmed">
              Заданий по этому запросу нет.
            </Text>
          )}
          {!!query.data?.items.length && (
            <Table.ScrollContainer minWidth={680}>
              <Table verticalSpacing={10}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Задание</Table.Th>
                    <Table.Th>Предмет</Table.Th>
                    <Table.Th>Экзамен</Table.Th>
                    <Table.Th />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {query.data.items.map((item) => (
                    <Table.Tr key={item.externalId}>
                      <Table.Td>
                        <Text size="sm" fw={500}>
                          {item.topic || item.externalId}
                        </Text>
                        <Text size="xs" c="dimmed" lineClamp={2}>
                          {item.statement}
                        </Text>
                      </Table.Td>
                      <Table.Td>{item.subject}</Table.Td>
                      <Table.Td>{item.exam}</Table.Td>
                      <Table.Td>
                        <Button
                          size="compact-sm"
                          variant="light"
                          onClick={() => setSelected(item.externalId)}
                        >
                          Открыть
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
          {(offset > 0 || (query.data?.next ?? 0) > 0) && (
            <Group>
              <Button
                disabled={!offset}
                variant="light"
                onClick={() => setOffset(Math.max(0, offset - 50))}
              >
                Назад
              </Button>
              <Button
                disabled={!query.data?.next}
                variant="light"
                onClick={() => setOffset(query.data?.next ?? offset)}
              >
                Дальше
              </Button>
            </Group>
          )}
        </Stack>
      </Paper>
      {open && (
        <BankImport
          close={() => setOpen(false)}
          saved={(count) => {
            setOpen(false);
            notify("Заданий импортировано: " + count);
            setOffset(0);
            void client.invalidateQueries({ queryKey: ["bank"] });
          }}
        />
      )}
      {selected && (
        <TaskPreview id={selected} close={() => setSelected(undefined)} />
      )}
    </Stack>
  );
}
