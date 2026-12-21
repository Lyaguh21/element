import {
  Box,
  Group,
  Radio,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { shuffleOptions } from "../model/shuffle-options";
import { Fragment } from "react";
import type { Answer, Question } from "../api/work";
import { FormulaText } from "@/shared/ui/formula-text";

export const structured = (item: Question) =>
  ["table", "true_false", "matching", "fill_blank"].includes(item.type);

export function StructuredAnswer({
  item,
  value,
  update,
  disabled = false,
  shuffleKey,
}: {
  item: Question;
  value: Answer;
  update?: (value: Answer) => void;
  disabled?: boolean;
  shuffleKey?: string;
}) {
  const values = Array.isArray(value) ? value : [];
  const bank = item.options ?? [];
  const field = (index: number, count: number, label: string) => {
    const current = String(values[index] ?? "");
    if (!update)
      return (
        <Text span fw={600} c="ink.9" td="underline">
          {current || "—"}
        </Text>
      );
    const props = {
      "aria-label": label,
      disabled,
      value: current,
      placeholder: item.type === "fill_blank" ? "Слово" : "Ответ",
    };
    const write = (s: string) =>
      update(
        Array.from({ length: count }, (_, i) =>
          i === index ? s : String(values[i] ?? ""),
        ),
      );
    return bank.length && item.type === "fill_blank" ? (
      <Select
        {...props}
        placeholder="Выберите слово"
        clearable
        data={bank}
        value={current || null}
        onChange={(v) => write(v ?? "")}
      />
    ) : (
      <TextInput
        {...props}
        maxLength={800}
        onChange={(e) => write(e.currentTarget.value)}
      />
    );
  };
  if (item.type === "fill_blank") {
    const parts = item.text.split("___");
    return (
      <Box lh={2.4}>
        {parts.map((part, i) => (
          <Fragment key={i}>
            <FormulaText value={part} inline />
            {i < parts.length - 1 && (
              <Box
                display="inline-block"
                mx={4}
                w={update ? (bank.length ? 200 : 150) : undefined}
                maw="100%"
                style={{ verticalAlign: "middle" }}
              >
                {field(i, parts.length - 1, "Пропуск " + (i + 1))}
              </Box>
            )}
          </Fragment>
        ))}
      </Box>
    );
  }
  if (item.type === "table") {
    const rows = item.rows ?? [];
    const count = rows.flat().filter((v) => v === "").length;
    let index = 0;
    return (
      <Table.ScrollContainer minWidth={(item.headers?.length ?? 1) * 130}>
        <Table withColumnBorders withTableBorder verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              {item.headers?.map((h, i) => (
                <Table.Th key={i}>
                  <FormulaText value={h} />
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row, r) => (
              <Table.Tr key={r}>
                {row.map((cell, c) => (
                  <Table.Td key={c}>
                    {cell === "" ? (
                      field(
                        index++,
                        count,
                        "Строка " + (r + 1) + ", " + item.headers?.[c],
                      )
                    ) : (
                      <FormulaText value={cell} />
                    )}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    );
  }
  const binary = item.type === "true_false";
  const rows = (binary ? item.statements : item.left) ?? [];
  const choices = binary ? ["Неверно", "Верно"] : bank;
  const write = (i: number, key: string | null) =>
    update?.(
      rows.map((_, j) =>
        j === i ? (key === null ? -1 : Number(key)) : Number(values[j] ?? -1),
      ),
    );
  return (
    <Stack gap={6}>
      <Table.ScrollContainer minWidth={binary ? 390 : 340}>
        <Table verticalSpacing="sm" withTableBorder withColumnBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{binary ? "Утверждение" : "Элемент"}</Table.Th>
              <Table.Th w={binary ? 220 : "50%"}>
                {binary ? "Оценка" : "Соответствие"}
              </Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((label, i) => {
              const selected = Number(values[i] ?? -1);
              return (
                <Table.Tr key={i}>
                  <Table.Td>
                    <FormulaText value={label} />
                  </Table.Td>
                  <Table.Td>
                    {!update ? (
                      <FormulaText value={choices[selected] ?? "—"} />
                    ) : binary ? (
                      <Radio.Group
                        aria-label={label}
                        value={String(selected)}
                        onChange={(v) => write(i, v)}
                      >
                        <Group gap="md" wrap="nowrap">
                          {[1, 0].map((key) => (
                            <Radio
                              key={key}
                              value={String(key)}
                              disabled={disabled}
                              label={choices[key]}
                            />
                          ))}
                        </Group>
                      </Radio.Group>
                    ) : (
                      <Select
                        aria-label={"Соответствие для " + label}
                        placeholder="Выберите пару"
                        clearable
                        disabled={disabled}
                        value={selected >= 0 ? String(selected) : null}
                        data={(shuffleKey
                          ? shuffleOptions(choices.length, shuffleKey)
                          : choices.map((_, k) => k)
                        ).map((k) => ({
                          label: choices[k],
                          value: String(k),
                        }))}
                        onChange={(key) => write(i, key)}
                      />
                    )}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
}
