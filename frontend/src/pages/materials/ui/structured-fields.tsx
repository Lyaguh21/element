import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { StructuredAnswer, type Question } from "@/entities/work";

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

export function StructuredFields({ question, update }: Props) {
  if (question.type === "table")
    return <TableFields question={question} update={update} />;
  const binary = question.type === "true_false";
  const matching = question.type === "matching";
  const options = question.options ?? [];
  const usable =
    new Set(options).size === options.length && options.every((s) => s.trim());
  return (
    <Stack gap="sm">
      {(binary || matching) && (
        <Textarea
          label={binary ? "Утверждения" : "Левый столбец"}
          placeholder="По одному на строку"
          minRows={3}
          autosize
          value={
            (binary ? question.statements : question.left)?.join("\n") ?? ""
          }
          onChange={(e) => {
            const lines = e.currentTarget.value.split("\n");
            update({
              ...question,
              [binary ? "statements" : "left"]: lines,
              correct: lines.map((_, i) => Number(question.correct?.[i] ?? -1)),
            });
          }}
        />
      )}
      {!binary && (
        <Textarea
          label={matching ? "Правый столбец" : "Варианты слов"}
          placeholder="По одному на строку"
          minRows={2}
          autosize
          description={
            matching
              ? "Для каждой строки слева выберите соответствие ниже."
              : "Обозначьте каждый пропуск в тексте тремя подчёркиваниями ___. Оставьте варианты пустыми для свободного ввода."
          }
          value={options.join("\n")}
          onChange={(e) => {
            const value = e.currentTarget.value;
            update({ ...question, options: value ? value.split("\n") : [] });
          }}
        />
      )}
      <Text fw={500}>Правильные ответы</Text>
      {binary || usable ? (
        <StructuredAnswer
          item={question}
          value={question.correct ?? []}
          update={(v) => {
            if (Array.isArray(v)) update({ ...question, correct: v });
          }}
        />
      ) : (
        <Text c="dimmed" size="sm">
          Заполните все строки вариантов без повторов.
        </Text>
      )}
    </Stack>
  );
}
