import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  pointerWithin,
} from "@dnd-kit/core";
import {
  ActionIcon,
  Button,
  Group,
  Menu,
  Modal,
  Paper,
  Select,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import {
  IconChevronDown,
  IconChevronRight,
  IconDots,
  IconFile,
  IconGripVertical,
} from "@tabler/icons-react";
import { useState } from "react";
import type { CourseNode, Outline } from "@/entities/course";
import { matchesNode, nodeAt } from "../model/course-outline";

type Item = Outline["sections"][number] | CourseNode;
type Row = {
  path: number[];
  item: Item;
  index: number;
  size: number;
  parent: string;
};
type Props = {
  outline: Outline;
  selected: number[];
  search: string;
  select: (path: number[]) => void;
  save: (outline: Outline, path: number[]) => void;
};
type Command = "rename" | "remove" | "move" | "up" | "down";
const key = (path: number[]) => path.join(".");
const children = (outline: Outline, path: number[]): Item[] =>
  path.length ? (nodeAt(outline, path).children ?? []) : outline.sections;

function TreeRow({
  row,
  active,
  folded,
  toggle,
  select,
  command,
  depth,
}: {
  row: Row;
  active: boolean;
  folded: boolean;
  toggle: () => void;
  select: () => void;
  command: (name: Command) => void;
  depth?: number;
}) {
  const { item, path, index, size } = row;
  const drag = useDraggable({ id: key(path), data: row });
  const drop = useDroppable({
    id: key(path),
    data: row,
    disabled:
      depth !== path.length &&
      depth !== path.length + 1 &&
      !(depth === 4 && path.length === 2 && "children" in item),
  });
  const folder = "children" in item;
  return (
    <Group
      ref={drop.setNodeRef}
      gap={2}
      wrap="nowrap"
      ml={(path.length - 1) * 12}
      p={3}
      opacity={drag.isDragging ? 0.4 : 1}
      bdrs="md"
      bg={
        drop.isOver
          ? "var(--element-secondary)"
          : active
            ? "var(--element-accent)"
            : undefined
      }
    >
      <ActionIcon
        variant="subtle"
        size="sm"
        ref={drag.setNodeRef}
        {...drag.attributes}
        {...drag.listeners}
        aria-label={"Перетащить " + item.title}
        style={{ touchAction: "none", cursor: "grab" }}
      >
        <IconGripVertical size={15} />
      </ActionIcon>
      <UnstyledButton
        flex={1}
        miw={0}
        py={6}
        title={item.title}
        onClick={() => {
          select();
          if (folder) toggle();
        }}
      >
        <Group gap={5} wrap="nowrap">
          {folder ? (
            folded ? (
              <IconChevronRight size={16} />
            ) : (
              <IconChevronDown size={16} />
            )
          ) : (
            <IconFile size={16} />
          )}
          <Text size="sm" fw={folder ? 600 : 400} truncate flex={1}>
            {item.title}
          </Text>
        </Group>
      </UnstyledButton>
      <Menu position="bottom-end" shadow="md">
        <Menu.Target>
          <ActionIcon
            size="sm"
            variant="subtle"
            aria-label={"Действия · " + item.title}
          >
            <IconDots size={16} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item onClick={() => command("rename")}>Переименовать</Menu.Item>
          <Menu.Item disabled={!index} onClick={() => command("up")}>
            Выше
          </Menu.Item>
          <Menu.Item
            disabled={index === size - 1}
            onClick={() => command("down")}
          >
            Ниже
          </Menu.Item>
          {path.length > 1 && (
            <Menu.Item onClick={() => command("move")}>
              Переместить в…
            </Menu.Item>
          )}
          <Menu.Item color="red" onClick={() => command("remove")}>
            Удалить
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </Group>
  );
}

export function StructureEditor({
  outline,
  selected,
  search,
  select,
  save,
}: Props) {
  const [drag, setDrag] = useState<Row>();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [dialog, setDialog] = useState<{ row: Row; mode: Command }>();
  const [value, setValue] = useState("");
  const rows: Row[] = [];
  const targets: { label: string; value: string }[] = [];
  function walk(
    items: Item[],
    prefix: number[],
    parent: string,
    query: string,
    visible: boolean,
  ) {
    items.forEach((item, index) => {
      const path = [...prefix, index];
      const label = parent ? parent + " / " + item.title : item.title;
      const match = item.title.toLocaleLowerCase("ru").includes(query);
      const show =
        visible &&
        (match ||
          ("children" in item &&
            item.children.some((child) => matchesNode(child, query))));
      if (show) rows.push({ item, path, parent, index, size: items.length });
      if ("children" in item) {
        if (
          dialog &&
          ("children" in dialog.row.item
            ? dialog.row.path.length === path.length + 1
            : [2, 3].includes(path.length))
        )
          targets.push({ label, value: key(path) });
        walk(
          item.children,
          path,
          label,
          match ? "" : query,
          show && (!!search || !collapsed.includes(key(path))),
        );
      }
    });
  }
  walk(outline.sections, [], "", search.trim().toLocaleLowerCase("ru"), true);

  function change(
    row: Row,
    mode: Command,
    target?: number[],
    position?: number,
  ) {
    const copy = structuredClone(outline);
    const parent = row.path.slice(0, -1);
    const list = children(copy, parent);
    const item = list[row.index];
    let next = row.path;
    const destinationList = target ? children(copy, target) : undefined;
    if (mode === "rename") item.title = value.trim();
    else {
      list.splice(row.index, 1);
      if (mode === "remove") next = parent;
      else {
        const destination = target ?? parent;
        const items = destinationList ?? children(copy, destination);
        if (
          target &&
          target.length > parent.length &&
          target.slice(0, parent.length).every((v, i) => v === parent[i]) &&
          target[parent.length] > row.index
        )
          destination[parent.length]--;
        const index =
          position ??
          (mode === "move"
            ? items.length
            : row.index + (mode === "up" ? -1 : 1));
        items.splice(index, 0, item);
        next = [...destination, index];
      }
    }
    setDialog(undefined);
    setCollapsed([]);
    save(copy, next);
  }

  return (
    <Stack gap={2}>
      <DndContext
        collisionDetection={pointerWithin}
        onDragStart={(event) => setDrag(event.active.data.current as Row)}
        onDragCancel={() => setDrag(undefined)}
        onDragEnd={({ over }) => {
          setDrag(undefined);
          if (!drag || !over || over.id === key(drag.path)) return;
          const target = over.data.current as Row;
          if (
            !("children" in drag.item) &&
            "children" in target.item &&
            [2, 3].includes(target.path.length)
          )
            change(drag, "move", target.path);
          else if (target.path.length === drag.path.length)
            change(drag, "move", target.path.slice(0, -1), target.index);
          else if (
            target.path.length + 1 === drag.path.length &&
            "children" in target.item
          )
            change(drag, "move", target.path);
        }}
      >
        {rows.map((row) => {
          const id = key(row.path);
          const folded = !search && collapsed.includes(id);
          return (
            <TreeRow
              key={id}
              row={row}
              active={id === key(selected)}
              depth={drag?.path.length}
              folded={folded}
              select={() => select(row.path)}
              toggle={() =>
                setCollapsed(
                  folded
                    ? collapsed.filter((x) => x !== id)
                    : [...collapsed, id],
                )
              }
              command={(mode) => {
                if (mode === "up" || mode === "down") return change(row, mode);
                setValue(mode === "rename" ? row.item.title : "");
                setDialog({ mode, row });
              }}
            />
          );
        })}
        <DragOverlay>
          {drag && (
            <Paper shadow="md" p="sm" bg="var(--element-accent)">
              {drag.item.title}
            </Paper>
          )}
        </DragOverlay>
      </DndContext>
      {!rows.length && (
        <Text size="sm" c="dimmed">
          {search ? "Совпадений нет" : "Разделов пока нет"}
        </Text>
      )}
      {dialog && (
        <Modal
          opened
          centered
          onClose={() => setDialog(undefined)}
          title={
            dialog.mode === "remove"
              ? "Удалить из курса?"
              : dialog.mode === "move"
                ? "Переместить"
                : "Переименовать"
          }
        >
          <Stack
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              change(
                dialog.row,
                dialog.mode,
                dialog.mode === "move"
                  ? value.split(".").map(Number)
                  : undefined,
              );
            }}
          >
            {dialog.mode === "remove" ? (
              <Text>
                «{dialog.row.item.title}» и всё содержимое будут удалены из
                курса.
              </Text>
            ) : dialog.mode === "move" ? (
              <Select
                label="Куда перенести"
                placeholder="Выберите папку"
                data={targets}
                searchable
                onChange={(id) => setValue(id ?? "")}
              />
            ) : (
              <TextInput
                data-autofocus
                label="Название"
                placeholder="Введите название"
                maxLength={160}
                value={value}
                onChange={(event) => setValue(event.currentTarget.value)}
              />
            )}
            <Group justify="end">
              <Button variant="light" onClick={() => setDialog(undefined)}>
                Отмена
              </Button>
              {dialog.mode === "remove" ? (
                <Button type="submit" color="red">
                  Удалить
                </Button>
              ) : (
                <Button type="submit" disabled={!value.trim()}>
                  Сохранить
                </Button>
              )}
            </Group>
          </Stack>
        </Modal>
      )}
    </Stack>
  );
}
