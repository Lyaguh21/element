import {
  AiStudioSettings,
  aiUsageKey,
  fetchAiUsage,
} from "@/shared/ui/ai-studio-settings";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useNavigate } from "react-router";
import type { Question } from "@/entities/work";
import type { CourseNode } from "@/entities/course";
import { newTest, saveTest } from "../api/tests";
import {
  Box,
  Loader,
  Tooltip,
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
import { useEffect, useRef, useState } from "react";
import type { Course } from "@/entities/course";
import { api } from "@/shared/api/http";
import {
  IconArrowUp,
  IconPaperclip,
  IconSparkles,
  IconChevronDown,
  IconChevronRight,
  IconInfinity,
  IconInfoCircle,
} from "@tabler/icons-react";
import styles from "./materials.module.css";

type ChatRequest = {
  question: string;
  sources: string[];
  version: number;
  mode: "chat" | "test" | "auto";
  current?: Question[];
  history: string;
};
type Message = {
  request: ChatRequest;
  base?: Question[];
  answer?: string;
  error?: string;
  attachments: string[];
};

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
  const [suggestion, setSuggestion] = useState<{
    questions: Question[];
    base?: Question[];
  }>();
  const proposal =
    suggestion?.base === current ? suggestion?.questions : undefined;
  const accept = useMutation({
    mutationFn: async (questions: Question[]) => {
      if (apply) {
        apply(questions);
        setSuggestion(undefined);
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const isEditor = apply !== undefined;
  const [keySettings, setKeySettings] = useState(false);
  const usage = useQuery({
    queryKey: aiUsageKey,
    enabled: opened,
    refetchInterval: opened ? 30000 : false,
    queryFn: fetchAiUsage,
  });
  const exhausted =
    usage.data &&
    usage.data.limit !== null &&
    usage.data.used >= usage.data.limit;

  const ask = useMutation({
    onSettled: () => {
      void usage.refetch();
    },
    mutationFn: ({
      request,
    }: {
      index: number;
      request: ChatRequest;
      base?: Question[];
    }) =>
      api<{ answer: string; questions?: Question[] }>(
        `learning/courses/${course.id}/ai-chat`,
        "POST",
        request,
      ),
    onSuccess: ({ answer, questions }, { index, base }) => {
      if (questions) setSuggestion({ questions, base });
      setMessages((previous) =>
        previous.map((message, position) =>
          position === index
            ? { ...message, answer, error: undefined }
            : message,
        ),
      );
    },
    onError: (error, { index }) => {
      setMessages((previous) =>
        previous.map((message, position) =>
          position === index ? { ...message, error: error.message } : message,
        ),
      );
    },
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (viewport.current)
        viewport.current.scrollTop = viewport.current.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages, opened, proposal]);

  function submit() {
    const text = question.trim();
    if (!text || exhausted || ask.isPending) return;
    const editing =
      /(?:созда|напиш|придум|состав|сдела|подготов|сгенер|добав|измени|редактир|замени|удал|исправ|перепиш|передела|сократ|убери|оставь)/iu.test(
        text,
      );
    const mode = isEditor
      ? "auto"
      : editing && (proposal || /тест|вопрос|задани|пробник|дз/iu.test(text))
        ? "test"
        : "chat";
    const history = messages
      .flatMap(({ request, answer }) =>
        answer === undefined
          ? []
          : [
              {
                question: request.question.slice(0, 500),
                answer: answer.slice(0, 650),
              },
            ],
      )
      .slice(-4);
    while (JSON.stringify(history).length > 8000) history.shift();
    const request: ChatRequest = {
      question: text,
      version: course.version,
      sources,
      mode,
      current:
        mode !== "chat"
          ? (proposal ?? (current?.length ? current : undefined))
          : undefined,
      history: JSON.stringify(history),
    };
    const attachments = sources.map(
      (source) =>
        options.find((option) => option.value === source)?.label ?? source,
    );
    setMessages((previous) => [
      ...previous,
      { request, attachments, base: current },
    ]);
    setQuestion("");
    setSources([]);
    setSourcesOpen(false);
    ask.mutate({ index: messages.length, request, base: current });
  }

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
            <Group gap={4} wrap="nowrap">
              <Text fw={600} fz={22}>
                ЭлементAI
              </Text>
              <Tooltip
                multiline
                events={{ hover: true, focus: true, touch: true }}
                w={275}
                label={
                  isEditor
                    ? "ИИ может добавить, убрать или переписать вопросы, сократить тест и составить задания по выбранным материалам. Проверьте черновик перед применением."
                    : "ИИ может объяснить тему по выбранным материалам, подготовить выжимку и предложить вопросы для нового теста."
                }
              >
                <ActionIcon
                  variant="subtle"
                  c="dimmed"
                  size="xs"
                  aria-label="Что умеет ЭлементAI"
                >
                  <IconInfoCircle size={15} />
                </ActionIcon>
              </Tooltip>
            </Group>
            <Text size="xs" c={exhausted ? "red" : "dimmed"}>
              {usage.data ? (
                <>
                  {usage.data.personal
                    ? "Свой ключ Yandex AI Studio"
                    : `Бюджет месяца · ${usage.data.used.toFixed(2)} / `}
                  {usage.data.personal ? null : usage.data.limit === null ? (
                    <IconInfinity
                      size={16}
                      aria-label="Без ограничений"
                      role="img"
                      style={{ verticalAlign: "middle" }}
                    />
                  ) : (
                    "$" + usage.data.limit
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
        <Button
          variant="subtle"
          size="compact-sm"
          w="fit-content"
          onClick={() => setKeySettings(!keySettings)}
        >
          Свой ключ Yandex AI Studio · вне бюджета подписки
        </Button>
        {keySettings && (
          <Paper p="sm" withBorder>
            <AiStudioSettings />
          </Paper>
        )}
        <ScrollArea
          flex={1}
          mih={0}
          type="auto"
          offsetScrollbars="y"
          scrollbarSize={8}
          viewportRef={viewport}
        >
          <Stack gap={12} aria-live="polite">
            {messages.map((message, index) => (
              <Stack gap={8} key={index}>
                <Paper
                  className={styles.chatMessage}
                  p="sm"
                  bg="var(--element-secondary)"
                >
                  {message.attachments.length > 0 && (
                    <Text size="xs" c="dimmed" mb={4}>
                      {message.attachments.join(", ")}
                    </Text>
                  )}
                  <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                    {message.request.question}
                  </Text>
                </Paper>
                {message.answer !== undefined ? (
                  <Box className={styles.chatMarkdown}>
                    <Markdown
                      remarkPlugins={[remarkGfm]}
                      skipHtml
                      disallowedElements={["img"]}
                    >
                      {message.answer}
                    </Markdown>
                  </Box>
                ) : message.error ? (
                  <Alert color="red" role="alert">
                    <Stack gap="xs">
                      {message.error}
                      <Button
                        size="compact-sm"
                        variant="light"
                        w="fit-content"
                        disabled={ask.isPending || exhausted}
                        onClick={() => {
                          setMessages((previous) =>
                            previous.map((entry, position) =>
                              position === index
                                ? { ...entry, error: undefined }
                                : entry,
                            ),
                          );
                          ask.mutate({
                            index,
                            request: message.request,
                            base: message.base,
                          });
                        }}
                      >
                        Повторить
                      </Button>
                    </Stack>
                  </Alert>
                ) : (
                  <Group gap={8} role="status">
                    <Loader size="xs" type="dots" />
                    <Text size="sm" c="dimmed">
                      Готовим ответ…
                    </Text>
                  </Group>
                )}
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
                    onClick={() => setSuggestion(undefined)}
                  >
                    Сбросить черновик
                  </Button>
                  {accept.error && (
                    <Alert color="red">{accept.error.message}</Alert>
                  )}
                </Stack>
              </Paper>
            )}
          </Stack>
        </ScrollArea>
        <Stack
          gap={8}
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Group gap={8} wrap="nowrap" align="end">
            <Popover
              opened={sourcesOpen}
              onChange={setSourcesOpen}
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
              placeholder={
                isEditor
                  ? "Спросите о тесте или попросите его изменить…"
                  : "Спросите о материалах курса…"
              }
              value={question}
              maxLength={2000}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  submit();
                }
              }}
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
            Текст и выбранные материалы могут передаваться поставщику ИИ. Не
            добавляйте персональные данные. Проверяйте ответы.
          </Text>
        </Stack>
      </Stack>
    </Drawer>
  );
}
