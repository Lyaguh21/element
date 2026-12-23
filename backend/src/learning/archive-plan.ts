import { BadRequestException } from "@nestjs/common";
import { inferManifest, indexCourseArchive } from "./course-archive.js";
import {
  validateCourseBundle,
  type CourseNode,
  type CourseBundle,
} from "./import-contracts.js";

export const kinds = [
  "Материал",
  "ДЗ",
  "Практика",
  "КР",
  "Тест",
  "Самостоятельная",
  "Ответы",
] as const;
export type Entry = { path: string; route: string; kind: string };
export const testFile = /\.(docx?|pdf|json)$/i;
export function isPresentation(path: string) {
  return /(?:^|[^а-яёa-z])(?:презентаци[а-яё]*|presentation)(?:$|[^а-яёa-z])/iu.test(
    path.split("/").at(-1)!,
  );
}
export function classify(path: string) {
  const name = path.split("/").at(-1)!;
  const words = name.toLowerCase().split(/[^а-яёa-z]+/u);
  if (
    words.some((w) =>
      /^(ответ|ответы|ответами|ключ|ключи|ключами|решение|решения|решениями|answers?|solutions?)$/.test(
        w,
      ),
    )
  )
    return "Ответы";
  if (isPresentation(name) || !testFile.test(name)) return "Материал";
  if (words.some((w) => /^(кр|контрольн[а-яё]*)$/.test(w))) return "КР";
  if (words.some((w) => /^(ср|самостоятельная)$/.test(w)))
    return "Самостоятельная";
  if (words.some((w) => w.startsWith("практи"))) return "Практика";
  if (words.some((w) => /^(тесты?|test|проверочная)$/.test(w))) return "Тест";
  if (words.some((w) => /^(дз|домашн[а-я]*|homework|задания)$/.test(w)))
    return "ДЗ";
  return "Материал";
}
export function answerFor(path: string, keys: string[], works: string[]) {
  if (!keys.length) return;
  const signature = (s: string) =>
    s
      .split("/")
      .at(-1)!
      .toLowerCase()
      .replace(/\.[^.]+$/, "")
      .split(/[^а-яёa-z0-9]+/u)
      .filter(
        (w) =>
          w &&
          !/^(ответы?|ключи?|решения?|answers?|solutions?|домашн[а-яё]*|задани[ея]|дз|к|на|для|тест|практика|кр)$/.test(
            w,
          ),
      )
      .join(" ");
  const name = signature(path);
  const matched = keys.filter((k) => signature(k) === name);
  if (
    name &&
    matched.length === 1 &&
    works.filter((w) => signature(w) === name).length === 1
  )
    return matched[0];
  if (keys.length === 1 && works.length === 1 && (!name || !signature(keys[0])))
    return keys[0];
  if (
    !matched.length &&
    keys.every(
      (k) => signature(k) && works.some((w) => signature(w) === signature(k)),
    )
  )
    return;
  throw new BadRequestException(
    "Неясно, какой файл ответов относится к работе. Укажите одинаковые номера и темы в именах работы и ключа.",
  );
}

export function lessons(
  nodes: CourseNode[],
): Extract<CourseNode, { type: "lesson" }>[] {
  return nodes.flatMap((n) =>
    n.type === "folder" ? lessons(n.children) : [n],
  );
}
export function checkStructure(sections: CourseBundle["sections"]) {
  function walk(nodes: CourseNode[], depth: number) {
    for (const n of nodes) {
      if (n.type === "folder" && depth < 3) walk(n.children, depth + 1);
      else if (n.type !== "lesson" || depth < 2 || depth > 3)
        throw new BadRequestException(
          "Нужна структура раздел / тема / урок или раздел / тема / подтема / урок",
        );
    }
  }
  for (const s of sections) walk(s.children, 1);
}
export async function planArchive(data: string | Buffer, patch?: unknown, verify = false) {
  const { files, manifest: original, textFiles } = await indexCourseArchive(data, verify);
  if (!files.size) throw new BadRequestException("В архиве нет файлов");
  const paths = [...files.keys()];
  const declared = new Map<string, string[]>(),
    hidden = new Set<string>();
  function walk(nodes: CourseNode[], base: string[]) {
    for (const n of nodes) {
      const route = [...base, n.title];
      if (n.type === "folder") walk(n.children, route);
      else
        for (const m of n.materials) {
          const path = m.type === "file" ? m.path : m.sourcePath;
          if (!path)
            throw new BadRequestException(
              "Укажите файлы материалов в course.json",
            );
          declared.set(path, route);
          if (m.hidden) hidden.add(path);
        }
    }
  }
  for (const s of original?.sections ?? []) walk(s.children, [s.title]);
  const root = paths[0].split("/")[0];
  const wrapper =
    paths.every((p) => p.startsWith(root + "/") && p.split("/").length >= 5) &&
    (paths.some((p) => p.split("/").length > 5) ||
      /^(курс|course)(\s|$)/iu.test(root));
  if (
    patch !== undefined &&
    (!Array.isArray(patch) || patch.length !== paths.length)
  )
    throw new BadRequestException("Список файлов изменился");
  const routes = new Map<string, string[]>();
  const entries: Entry[] = paths.map((path, i) => {
    if (path.length > 463)
      throw new BadRequestException("Слишком длинный путь в ZIP");
    const parts = path.split("/");
    const name = parts.pop()!;
    if (wrapper) parts.shift();
    let route = declared.get(path) ?? parts;
    if (route.length < 3)
      route = [
        route[0] || "Материалы",
        route.length === 2 ? "Общее" : "Основы",
        route[1] || name.replace(/\.[^.]+$/, ""),
      ];
    if (route.length > 4)
      route = [...route.slice(0, 3), route.slice(3).join(" · ")];
    let kind = classify(name);
    if (Array.isArray(patch)) {
      const e = patch[i];
      if (
        !e ||
        e.path !== path ||
        typeof e.route !== "string" ||
        !kinds.includes(e.kind)
      )
        throw new BadRequestException("Некорректное распределение файлов");
      route = e.route.split("/").map((s: string) => s.trim());
      kind = e.kind;
    }
    if (
      ![3, 4].includes(route.length) ||
      route.some((s) => !s.trim() || s.length > 160 || s === ".." || s === ".")
    )
      throw new BadRequestException("Проверьте расположение файла " + name);
    if (!testFile.test(name) && kind !== "Материал" && kind !== "Ответы")
      throw new BadRequestException("Для работы выберите Word, PDF или JSON");
    if (classify(name) === "Ответы") kind = "Ответы";
    else if (isPresentation(name) && kind !== "Ответы") kind = "Материал";
    routes.set(path, route);
    return { path, route: route.join("/"), kind };
  });
  const manifest = inferManifest(new Map(paths.map((path) => [path, textFiles.get(path)])), routes);
  const checked = validateCourseBundle(manifest, new Set(paths));
  if (!checked.value) throw new BadRequestException(checked.issues[0].message);
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const assignments = [];
  for (const section of manifest.sections)
    for (const lesson of lessons(section.children)) {
      const keys = lesson.materials.flatMap((m) => {
        const key = m.type === "file" ? m.path : m.sourcePath!;
        return byPath.get(key)?.kind === "Ответы" ? [key] : [];
      });
      for (const m of lesson.materials) {
        const path = m.type === "file" ? m.path : m.sourcePath!;
        const { kind } = byPath.get(path)!;
        if (hidden.has(path) || kind !== "Материал") m.hidden = true;
        if (kind === "Ответы" || kind === "Материал") continue;
        const ext = path.split(".").at(-1)!.toLowerCase();
        assignments.push({ lesson, path, ext, kind, keys });
      }
    }
  return { entries, manifest, files, assignments };
}
