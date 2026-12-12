import type { CourseNode, Outline } from "@/entities/course";

export function lessonCount(nodes: CourseNode[]): number {
  return nodes.reduce(
    (count, node) =>
      count + (node.type === "lesson" ? 1 : lessonCount(node.children)),
    0,
  );
}

export function nodeAt(outline: Outline, path: number[]) {
  const [sectionIndex, ...indices] = path;
  const section = outline.sections[sectionIndex];
  let node: CourseNode | undefined;
  let children: CourseNode[] | undefined = section?.children;
  for (const index of indices) {
    node = children?.[index];
    children = node?.type === "folder" ? node.children : undefined;
  }
  return { section, node, children };
}

export function matchesNode(node: CourseNode, search: string): boolean {
  return (
    node.title.toLocaleLowerCase("ru").includes(search) ||
    (node.type === "folder" &&
      node.children.some((child) => matchesNode(child, search)))
  );
}
