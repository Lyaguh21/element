import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Stack,
  Table,
  Text,
  Radio,
  TextInput,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { type Question } from "@/entities/work";

type Props = { question: Question; update: (question: Question) => void };

function TableFields({ question, update }: Props) {
  const headers = question.headers ?? [];
  let next = 0;
  const cells = (question.rows ?? []).map((row) =>
    row.map((value) => ({
      input: value === "",
      value: value === "" ? String(question.correct?.[next++] ?? "") : value,
    })),
  );
  function save(rows: typeof cells, columns = headers) {
    update({
      ...question,
      headers: columns,
      rows: rows.map((row) => row.map((c) => (c.input ? "" : c.value || " "))),
      correct: rows
        .flat()
        .filter((c) => c.input)
        .map((c) => c.value),
    });
  }
  return (
    <Stack gap="sm">
      <Text fw={500}>Таблица и ключи</Text>
      <Text size="sm" c="dimmed">
        Отметьте ячейки, которые заполняет ученик. Введите в них правильные
        ответы. Остальные значения будут видны в условии.
      </Text>
      <Table.ScrollContainer minWidth={headers.length * 210 + 54}>
        <Table withColumnBorders withTableBorder verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              {headers.map((h, j) => (
                <Table.Th key={j}>
                  <Group wrap="nowrap" gap={4}>
                    <TextInput
                      aria-label={"Столбец " + (j + 1)}
                      placeholder="Заголовок"
                      value={h}
                      maxLength={400}
                      onChange={(e) =>
                        save(
                          cells,
                          headers.map((s, k) =>
                            j === k ? e.currentTarget.value : s,
                          ),
                        )
                      }
                    />
                    <ActionIcon
                      color="red"
                      variant="subtle"
                      aria-label={"Удалить столбец " + (j + 1)}
                      disabled={headers.length <= 1}
                      onClick={() =>
                        save(
                          cells.map((row) => row.filter((_, k) => j !== k)),
                          headers.filter((_, k) => j !== k),
                        )
                      }
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                </Table.Th>
              ))}
              <Table.Th w={45} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {cells.map((row, i) => (
              <Table.Tr key={i}>
                {row.map((c, j) => (
                  <Table.Td key={j}>
                    <Stack gap={6}>
                      <TextInput
                        value={c.value === " " ? "" : c.value}
                        aria-label={
                          "Строка " + (i + 1) + ", столбец " + (j + 1)
                        }
                        placeholder={c.input ? "Правильный ответ" : "Значение"}
                        maxLength={800}
                        onChange={(e) => {
                          c.value = e.currentTarget.value;
                          save(cells);
                        }}
                      />
                      <Checkbox
                        size="xs"
                        checked={c.input}
                        label="Заполняет ученик"
                        onChange={(e) => {
                          c.input = e.currentTarget.checked;
                          save(cells);
                        }}
                      />
                    </Stack>
                  </Table.Td>
                ))}
                <Table.Td>
                  <ActionIcon
                    color="red"
                    variant="subtle"
                    aria-label={"Удалить строку " + (i + 1)}
                    disabled={cells.length <= 1}
                    onClick={() => save(cells.filter((_, k) => i !== k))}
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Group>
        <Button
          variant="light"
          leftSection={<IconPlus size={16} />}
          disabled={cells.length >= 30}
          onClick={() =>
            save([...cells, headers.map(() => ({ input: true, value: "" }))])
          }
        >
          Строка
        </Button>
        <Button
          variant="light"
          leftSection={<IconPlus size={16} />}
          disabled={headers.length >= 12}
          onClick={() =>
            save(
              cells.map((row) => [...row, { input: true, value: "" }]),
              [...headers, ""],
            )
          }
        >
          Столбец
        </Button>
      </Group>
    </Stack>
  );
}

function RemoveRow({
  index,
  disabled,
  onClick,
}: {
  index: number;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <ActionIcon
      color="red"
      variant="subtle"
      aria-label={"Удалить строку " + (index + 1)}
      disabled={disabled}
      onClick={onClick}
    >
      <IconTrash size={16} />
    </ActionIcon>
  );
}

function SequenceFields({ question, update }: Props) {
  const options = question.options ?? [];
  const correct = question.correct as number[] | undefined;
  const order =
    correct?.length === options.length &&
    new Set(correct).size === options.length &&
    correct.every((index) => index >= 0 && index < options.length)
      ? correct
      : options.map((_, i) => i);
  const rows = order.map((index) => options[index]);
  const save = (values: string[]) =>
    update({ ...question, options: values, correct: values.map((_, i) => i) });
  const move = (index: number, to: number) => {
    const next = [...rows];
    [next[index], next[to]] = [next[to], next[index]];
    save(next);
  };
  return (
    <Stack gap="xs">
      <Text fw={500}>Элементы в правильном порядке</Text>
      {rows.map((value, index) => (
        <Group wrap="nowrap" key={index} gap={6}>
          <Text size="sm" w={22}>
            {index + 1}
          </Text>
          <TextInput
            flex={1}
            miw={0}
            aria-label={"Элемент " + (index + 1)}
            placeholder="Введите элемент"
            value={value}
            onChange={(event) =>
              save(
                rows.map((item, i) =>
                  i === index ? event.currentTarget.value : item,
                ),
              )
            }
          />
          <ActionIcon
            variant="light"
            disabled={index === 0}
            aria-label={"Поднять элемент " + (index + 1)}
            onClick={() => move(index, index - 1)}
          >
            <IconArrowUp size={16} />
          </ActionIcon>
          <ActionIcon
            variant="light"
            disabled={index === rows.length - 1}
            aria-label={"Опустить элемент " + (index + 1)}
            onClick={() => move(index, index + 1)}
          >
            <IconArrowDown size={16} />
          </ActionIcon>
          <RemoveRow
            index={index}
            disabled={rows.length <= 2}
            onClick={() => save(rows.filter((_, i) => i !== index))}
          />
        </Group>
      ))}
      <Button
        variant="light"
        w="fit-content"
        leftSection={<IconPlus size={16} />}
        disabled={rows.length >= 24}
        onClick={() => save([...rows, ""])}
      >
        Добавить элемент
      </Button>
    </Stack>
  );
}

function PairFields({ question, update }: Props) {
  const binary = question.type === "true_false";
  const options = question.options ?? [];
  const rows = (binary ? question.statements : question.left) ?? [];
  const keys = question.correct ?? [];
  const pairs = rows.map((label, index) => ({
    label,
    key: binary
      ? String(keys[index] ?? -1)
      : (options[Number(keys[index])] ?? ""),
  }));
  const used = new Set(keys.map(Number));
  const distractors = binary
    ? []
    : options.filter((option, index) => option.trim() && !used.has(index));
  function save(next: typeof pairs) {
    if (binary) {
      update({
        ...question,
        statements: next.map((row) => row.label),
        correct: next.map((row) => Number(row.key)),
      });
      return;
    }
    const bank = [...new Set([...next.map((row) => row.key), ...distractors])];
    update({
      ...question,
      left: next.map((row) => row.label),
      options: bank,
      correct: next.map((row) => bank.indexOf(row.key)),
    });
  }
  const set = (index: number, change: Partial<(typeof pairs)[number]>) =>
    save(pairs.map((pair, i) => (i === index ? { ...pair, ...change } : pair)));
  return (
    <Stack gap="xs">
      <Table.ScrollContainer minWidth={binary ? 380 : 360}>
        <Table verticalSpacing="sm" withTableBorder withColumnBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{binary ? "Утверждение" : "Левый столбец"}</Table.Th>
              <Table.Th w={binary ? 210 : "46%"}>
                {binary ? "Оценка" : "Правый столбец"}
              </Table.Th>
              <Table.Th w={42} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {pairs.map((pair, index) => (
              <Table.Tr key={index}>
                <Table.Td>
                  <TextInput
                    aria-label={
                      (binary ? "Утверждение " : "Левый элемент ") + (index + 1)
                    }
                    placeholder={
                      binary ? "Введите утверждение" : "Введите элемент"
                    }
                    value={pair.label}
                    onChange={(event) =>
                      set(index, { label: event.currentTarget.value })
                    }
                  />
                </Table.Td>
                <Table.Td>
                  {binary ? (
                    <Radio.Group
                      aria-label={"Оценка утверждения " + (index + 1)}
                      value={pair.key}
                      onChange={(key) => set(index, { key })}
                    >
                      <Group gap={12} wrap="nowrap">
                        <Radio value="1" label="Верно" />
                        <Radio value="0" label="Неверно" />
                      </Group>
                    </Radio.Group>
                  ) : (
                    <TextInput
                      aria-label={"Правый элемент " + (index + 1)}
                      placeholder="Введите соответствие"
                      value={pair.key}
                      onChange={(event) =>
                        set(index, { key: event.currentTarget.value })
                      }
                    />
                  )}
                </Table.Td>
                <Table.Td>
                  <RemoveRow
                    index={index}
                    disabled={pairs.length <= 2}
                    onClick={() => save(pairs.filter((_, i) => i !== index))}
                  />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Button
        variant="light"
        w="fit-content"
        leftSection={<IconPlus size={16} />}
        disabled={pairs.length >= 24}
        onClick={() => save([...pairs, { label: "", key: binary ? "-1" : "" }])}
      >
        {binary ? "Добавить утверждение" : "Добавить пару"}
      </Button>
    </Stack>
  );
}

function BlankFields({ question, update }: Props) {
  const count = Math.min(24, question.text.split("___").length - 1);
  const variants = (value: string) =>
    Array.from(
      value.matchAll(/"([^"]+)"|([^\s"]+)/gu),
      (match) => match[1] ?? match[2],
    );
  const format = (values: string[]) =>
    values
      .map((value) => (/\s/u.test(value) ? '"' + value + '"' : value))
      .join(" ");
  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">
        Обозначьте пропуски в тексте тремя подчёркиваниями ___. Введите
        допустимые ответы через пробел. Фразу из нескольких слов заключите в
        кавычки.
      </Text>
      {question.options?.length ? (
        <Button
          variant="light"
          w="fit-content"
          onClick={() => update({ ...question, options: [] })}
        >
          Перейти на свободный ввод
        </Button>
      ) : null}
      {Array.from({ length: count }, (_, index) => (
        <TextInput
          key={index}
          label={"Ответы для пропуска " + (index + 1)}
          placeholder="Например, этан C₂H₆"
          defaultValue={format(
            question.acceptedAnswers?.[index] ??
              (question.correct?.[index]
                ? [String(question.correct[index])]
                : []),
          )}
          onChange={(event) => {
            const words = variants(event.currentTarget.value);
            const acceptedAnswers = Array.from({ length: count }, (_, i) =>
              i === index
                ? words
                : (question.acceptedAnswers?.[i] ??
                  (question.correct?.[i] ? [String(question.correct[i])] : [])),
            );
            update({
              ...question,
              acceptedAnswers,
              correct: acceptedAnswers.map((row) => row[0] ?? ""),
              options: question.options?.length
                ? [...new Set([...question.options, ...words])]
                : [],
            });
          }}
        />
      ))}
    </Stack>
  );
}

export function StructuredFields(props: Props) {
  switch (props.question.type) {
    case "table":
      return <TableFields {...props} />;
    case "sequence":
      return <SequenceFields {...props} />;
    case "fill_blank":
      return <BlankFields {...props} />;
    default:
      return <PairFields {...props} />;
  }
}
