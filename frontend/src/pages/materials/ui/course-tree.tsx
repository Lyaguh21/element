import { NavLink, Stack, Text } from "@mantine/core";
import { AssetIcon } from "@/shared/ui/asset-icon";
import type { CourseNode, Outline } from "@/entities/course";
import { matchesNode } from "../model/course-outline";
import styles from "./materials.module.css";

function Branch({
  node,
  path,
  selected,
  search,
  select,
}: {
  node: CourseNode;
  path: number[];
  selected: string;
  search: string;
  select: (next: number[]) => void;
}) {
  if (!matchesNode(node, search)) return null;
  return (
    <NavLink
      label={node.title}
      leftSection={
        <AssetIcon
          name={node.type === "folder" ? "course-folder" : "course-file"}
        />
      }
      active={selected === path.join(".")}
      onClick={() => select(path)}
      className={styles.branch}
      defaultOpened={!!search}
      childrenOffset={18}
      rightSection={
        node.type === "folder" ? <AssetIcon name="chevron-down" /> : undefined
      }
    >
      {node.type === "folder" &&
        node.children.map((child, index) => (
          <Branch
            key={index}
            node={child}
            path={[...path, index]}
            selected={selected}
            search={search}
            select={select}
          />
        ))}
    </NavLink>
  );
}

export function CourseTree({
  outline,
  selected,
  search,
  select,
}: {
  outline: Outline;
  selected: number[];
  search: string;
  select: (next: number[]) => void;
}) {
  const normalized = search.toLocaleLowerCase("ru").trim();
  const path = selected.join(".");
  const sections = outline.sections.flatMap((section, index) => {
    const named = section.title.toLocaleLowerCase("ru").includes(normalized);
    return named ||
      section.children.some((child) => matchesNode(child, normalized))
      ? [{ section, index, named }]
      : [];
  });
  return (
    <Stack gap={2}>
      {sections.map(({ section, index, named }) => (
        <NavLink
          key={index}
          label={section.title}
          className={styles.branch}
          leftSection={<AssetIcon name="course-folder" />}
          rightSection={<AssetIcon name="chevron-down" />}
          active={path === String(index)}
          onClick={() => select([index])}
          defaultOpened
          childrenOffset={18}
        >
          {section.children.map((node, child) => (
            <Branch
              key={child}
              node={node}
              path={[index, child]}
              selected={path}
              search={named ? "" : normalized}
              select={select}
            />
          ))}
        </NavLink>
      ))}
      {!sections.length && (
        <Text c="dimmed" size="sm">
          {search ? "Совпадений нет" : "Разделов пока нет"}
        </Text>
      )}
    </Stack>
  );
}
