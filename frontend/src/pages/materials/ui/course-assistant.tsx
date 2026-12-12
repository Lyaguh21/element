import { useNavigate } from "react-router";
import type { Question } from "@/entities/work";
import type { CourseNode } from "@/entities/course";
import { newTest, saveTest } from "../api/tests";
import {
  Button,
  Checkbox,
  Popover,
  Indicator,
  ActionIcon,
  Alert,
  Drawer,
  Group,
  Paper,
  ScrollArea,
  Stack,
  Text,
  Textarea,
  ThemeIcon,
} from "@mantine/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Course } from "@/entities/course";
import { api } from "@/shared/api/http";
import {
  IconArrowUp,
  IconPaperclip,
  IconSparkles,
  IconChevronDown,
  IconChevronRight,
  IconInfinity,
} from "@tabler/icons-react";
import styles from "./materials.module.css";

function sourceOptions(course: Course) {
  const items: { label: string; value: string; folder: boolean }[] = [];
  function walk(nodes: CourseNode[], prefix: string, parent: string) {
    nodes.forEach((node, i) => {
      const value = prefix + "." + i;
      const label = parent + " / " + node.title;
      items.push({ value, label: node.title, folder: true });
      if (node.type === "folder") walk(node.children, value, label);
      else
        node.materials.forEach((file, index) =>
          items.push({
            value: value + "." + index,
            label: file.title,
            folder: false,
          }),
        );
    });
  }
  course.outline.sections.forEach((section, i) => {
    items.push({ value: String(i), folder: true, label: section.title });
    walk(section.children, String(i), section.title);
  });
  return items;
}

export function CourseAssistant({
  course,
  opened,
  onClose,
  current,
  apply,
}: {
  current?: Question[];
  apply?: (questions: Question[]) => void;
  course: Course;
  opened: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const options = sourceOptions(course);
  const [proposal, setProposal] = useState<Question[]>();
  const accept = useMutation({
    mutationFn: async (questions: Question[]) => {
      if (apply) {
        apply(questions);
        onClose();
        return;
      }
      const test = await newTest(
        course.id,
        ("Тест · " + course.title).slice(0, 160),
      );
      await saveTest({ ...test, questions });
      void navigate("/materials/courses/" + course.id + "/tests/" + test.id);
    },
  });
  const [question, setQuestion] = useState("");
  const [sources, setSources] = useState<string[]>([]);
  const [messages, setMessages] = useState<
    { question: string; answer: string }[]
  >([]);
  const usage = useQuery({
    queryKey: ["ai-usage", course.id],
    enabled: opened,
    refetchInterval: opened ? 30000 : false,
    queryFn: () =>
      api<{ used: number; limit: number | null }>("learning/ai/usage"),
  });
  const exhausted =
    usage.data &&
    usage.data.limit !== null &&
    usage.data.used >= usage.data.limit;
  const ask = useMutation({
    onSettled: () => {
      void usage.refetch();
    },
    mutationFn: (text: string) => {
      const mode =
        /(?:созда|созд[а-я]*|напиш|придум|состав|сдела|подготов|сгенер|добав|измени|редактир|замени|удал|исправ|перепиш|передела)/iu.test(
          text,
        ) &&
        (proposal || apply || /тест|вопрос|задани|пробник|дз/iu.test(text))
          ? "test"
          : "chat";
      return api<{ answer: string; questions?: Question[] }>(
        `learning/courses/${course.id}/ai-chat`,
        "POST",
        {
          question: text,
          version: course.version,
          sources,
          mode,
          current:
            mode === "test"
              ? (proposal ?? (current?.length ? current : undefined))
              : undefined,
          history: JSON.stringify(messages.slice(-6)).slice(-8000),
        },
      );
    },
    onSuccess: ({ answer, questions }, text) => {
      if (questions) setProposal(questions);
      setMessages((current) => [...current, { question: text, answer }]);
      setQuestion("");
    },
  });

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size={500}
      padding={24}
      classNames={{
        content: styles.assistantDrawer,
        header: styles.assistantHeader,
        body: styles.assistantBody,
      }}
      title={
        <Group gap={10}>
          <ThemeIcon size={44} bg="black">
            <IconSparkles size={23} fill="white" color="white" />
          </ThemeIcon>
          <Stack gap={0}>
            <Text fw={600} fz={22}>
              ЭлементAI
            </Text>
            <Text size="xs" c={exhausted ? "red" : "dimmed"}>
              {usage.data ? (
                <>
                  Токены за 30 дней · {usage.data.used.toLocaleString("ru-RU")}{" "}
                  /{" "}
                  {usage.data.limit === null ? (
                    <IconInfinity
                      size={16}
                      aria-label="Без ограничений"
                      role="img"
                      style={{ verticalAlign: "middle" }}
                    />
                  ) : (
                    usage.data.limit.toLocaleString("ru-RU")
                  )}
                </>
              ) : usage.error ? (
                "Лимит недоступен"
              ) : (
                "Загрузка лимита…"
              )}
            </Text>
          </Stack>
        </Group>
      }
      closeButtonProps={{ "aria-label": "Закрыть ИИ-агента" }}
    >
      <Stack gap={16} h="100%">
        <ScrollArea flex={1} mih={0} type="auto">
          <Stack gap={12} aria-live="polite">
            {messages.map((message, index) => (
              <Stack gap={8} key={index}>
                <Paper p={12} bg="var(--element-secondary)" ml={24}>
                  <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                    {message.question}
                  </Text>
                </Paper>
                <Text
                  size="sm"
                  style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {message.answer}
                </Text>
              </Stack>
            ))}
            {proposal && (
              <Paper p="sm" withBorder>
                <Stack gap="xs">
                  {proposal.map((item, i) => (
                    <Text key={i} size="sm">
                      {i + 1}. {item.text}
                    </Text>
                  ))}
                  {current?.length ? (
                    <Text size="xs">
                      Черновик заменит вопросы в редакторе. Проверьте рисунки и
                      ответы перед сохранением.
                    </Text>
                  ) : null}
                  <Button
                    loading={accept.isPending}
                    disabled={ask.isPending}
                    onClick={() => accept.mutate(proposal)}
                  >
                    {apply ? "Применить в редакторе" : "Открыть в новом тесте"}
                  </Button>
                  <Button
                    variant="light"
                    onClick={() => setProposal(undefined)}
                  >
                    Сбросить черновик
                  </Button>
                  {accept.error && (
                    <Alert color="red">{accept.error.message}</Alert>
                  )}
                </Stack>
              </Paper>
            )}
            {ask.isPending && (
              <Text size="sm" c="dimmed">
                Готовим ответ…
              </Text>
            )}
          </Stack>
        </ScrollArea>
        {ask.error && (
          <Alert color="red" role="alert">
            {ask.error.message}
          </Alert>
        )}
        <Stack
          gap={8}
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!exhausted && question.trim() && !ask.isPending)
              ask.mutate(question.trim());
          }}
        >
          <Group gap={8} wrap="nowrap" align="end">
            <Popover
              position="top-start"
              shadow="md"
              width="min(380px, 85vw)"
              withinPortal={false}
            >
              <Popover.Target>
                <ActionIcon
                  variant="light"
                  size={44}
                  aria-label="Выбрать источники"
                  disabled={ask.isPending}
                >
                  <Indicator
                    disabled={!sources.length}
                    label={sources.length}
                    size={16}
                  >
                    <IconPaperclip size={21} />
                  </Indicator>
                </ActionIcon>
              </Popover.Target>
              <Popover.Dropdown>
                <Stack gap="sm">
                  <Group justify="space-between">
                    <Text fw={600}>Источники курса</Text>
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      onClick={() => setSources([])}
                    >
                      Сбросить
                    </Button>
                  </Group>
                  <ScrollArea.Autosize mah="45vh">
                    {!options.length && (
                      <Text size="sm">Материалов пока нет</Text>
                    )}
                    {options.map(({ value, label, folder }) => {
                      if (collapsed.some((key) => value.startsWith(key + ".")))
                        return null;
                      const inherited = sources.some((key) =>
                        value.startsWith(key + "."),
                      );
                      const checked = inherited || sources.includes(value);
                      const folded = collapsed.includes(value);
                      return (
                        <Group
                          key={value}
                          gap={4}
                          py={5}
                          ml={(value.split(".").length - 1) * 14}
                          wrap="nowrap"
                        >
                          {folder && (
                            <ActionIcon
                              size="xs"
                              variant="subtle"
                              aria-label={folded ? "Развернуть" : "Свернуть"}
                              onClick={() =>
                                setCollapsed(
                                  folded
                                    ? collapsed.filter((key) => key !== value)
                                    : [...collapsed, value],
                                )
                              }
                            >
                              {folded ? (
                                <IconChevronRight size={14} />
                              ) : (
                                <IconChevronDown size={14} />
                              )}
                            </ActionIcon>
                          )}
                          <Checkbox
                            size="sm"
                            ml={folder ? 0 : 22}
                            label={label}
                            checked={checked}
                            disabled={
                              inherited || (!checked && sources.length >= 30)
                            }
                            indeterminate={
                              !checked &&
                              sources.some((key) => key.startsWith(value + "."))
                            }
                            onChange={() =>
                              setSources(
                                checked
                                  ? sources.filter((key) => key !== value)
                                  : [
                                      ...sources.filter(
                                        (key) => !key.startsWith(value + "."),
                                      ),
                                      value,
                                    ],
                              )
                            }
                          />
                        </Group>
                      );
                    })}
                  </ScrollArea.Autosize>
                  <Text c="dimmed" size="xs">
                    Выберите все файлы курса, которые нужно приложить в качестве
                    контекста.
                  </Text>
                </Stack>
              </Popover.Dropdown>
            </Popover>
            <Textarea
              flex={1}
              aria-label="Сообщение ИИ-агенту"
              placeholder="Спросите о материалах курса…"
              value={question}
              maxLength={2000}
              readOnly={ask.isPending}
              onChange={(event) => setQuestion(event.currentTarget.value)}
              autosize
              maxRows={5}
              rightSection={
                <ActionIcon
                  type="submit"
                  aria-label="Отправить"
                  disabled={exhausted || !question.trim()}
                  loading={ask.isPending}
                >
                  <IconArrowUp size={16} />
                </ActionIcon>
              }
            />
          </Group>
          <Text size="xs" ta="center" c="dimmed">
            ИИ может допускать ошибки. Проверяйте важную информацию.
          </Text>
        </Stack>
      </Stack>
    </Drawer>
  );
}
