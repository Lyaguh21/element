import { crc32 } from "node:zlib";
import yauzl from "yauzl";
import { validateCourseBundle } from "./import-contracts.ts";
import type {
  CourseBundle,
  CourseNode,
  ImportIssue,
} from "./import-contracts.ts";

export const maxArchiveBytes = 12 * 1024 * 1024;
const maxExpandedBytes = 32 * 1024 * 1024;
const maxEntryBytes = 10 * 1024 * 1024;
const maxEntries = 400;

export class CourseArchiveError extends Error {
  issues: ImportIssue[];

  constructor(message: string, issues: ImportIssue[] = []) {
    super(message);
    this.issues = issues;
  }
}

function decode(buffer: Buffer) {
  return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
}

function getFolder(nodes: CourseNode[], title: string) {
  const found = nodes.find(
    (node) => node.type === "folder" && node.title === title,
  );
  if (found?.type === "folder") return found;
  const folder: Extract<CourseNode, { type: "folder" }> = {
    type: "folder",
    title,
    children: [],
  };
  nodes.push(folder);
  return folder;
}

function getLesson(nodes: CourseNode[], title: string) {
  const found = nodes.find(
    (node) => node.type === "lesson" && node.title === title,
  );
  if (found?.type === "lesson") return found;
  const lesson: Extract<CourseNode, { type: "lesson" }> = {
    type: "lesson",
    title,
    materials: [],
  };
  nodes.push(lesson);
  return lesson;
}

export function inferManifest(
  files: Map<string, Buffer>,
  routes?: Map<string, string[]>,
): CourseBundle {
  const manifest: CourseBundle = {
    schemaVersion: 1,
    title: "Импорт курса",
    subject: "Материалы",
    sections: [],
    unclassified: [],
  };
  for (const [path, content] of files) {
    const parts = routes?.has(path)
      ? [...routes.get(path)!, path.split("/").at(-1)!]
      : path.split("/");
    if (parts.length < 3 || parts.length > 7) {
      manifest.unclassified.push({
        path,
        reason: "Не удалось определить раздел и урок по пути файла",
      });
      continue;
    }
    const sectionTitle = parts[0];
    let section = manifest.sections.find(({ title }) => title === sectionTitle);
    if (!section) {
      section = { title: sectionTitle, children: [] };
      manifest.sections.push(section);
    }
    let nodes = section.children;
    for (const folderTitle of parts.slice(1, -2))
      nodes = getFolder(nodes, folderTitle).children;
    const lesson = getLesson(nodes, parts[parts.length - 2]);
    const title = parts[parts.length - 1];
    let markdown: string | undefined;
    if (/\.(?:md|txt)$/i.test(title) && content.length <= 100_000) {
      try {
        markdown = decode(content).trim() || undefined;
      } catch {
        /* Keep the original as a file. */
      }
    }
    lesson.materials.push(
      markdown
        ? { type: "text", title, markdown, sourcePath: path }
        : { type: "file", title, path },
    );
  }
  return manifest;
}

export const maxCourseBytes = 100 * 1024 * 1024;
export async function readZipFiles(buffer: Buffer, course = false) {
  if (
    !buffer.length ||
    buffer.length > (course ? maxCourseBytes : maxArchiveBytes)
  )
    throw new CourseArchiveError(
      course ? "Выберите ZIP до 100 МБ" : "Выберите ZIP до 12 МБ",
    );
  try {
    const archive = await yauzl.fromBufferPromise(buffer, {
      lazyEntries: true,
      strictFileNames: true,
      validateEntrySizes: true,
      autoClose: false,
    });
    const files = new Map<string, Buffer>();
    const seen = new Set<string>();
    let expanded = 0;
    try {
      if (archive.entryCount > maxEntries)
        throw new CourseArchiveError("В архиве больше 400 записей");
      for await (const entry of archive.eachEntry()) {
        const path = entry.fileName;
        const directory = path.endsWith("/");
        const name = directory ? path.slice(0, -1) : path;
        if (
          name.length > 500 ||
          /[\\:\u0000-\u001f\u007f]/u.test(name) ||
          name
            .split("/")
            .some(
              (part) =>
                !part || part !== part.trim() || part === "." || part === "..",
            )
        ) {
          throw new CourseArchiveError("ZIP содержит недопустимый путь");
        }
        const canonical = name.normalize("NFC").toLowerCase();
        if (seen.has(canonical))
          throw new CourseArchiveError("Путь в архиве повторяется");
        seen.add(canonical);
        const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
        if (mode && mode !== (directory ? 0x4000 : 0x8000))
          throw new CourseArchiveError(
            "ZIP содержит ссылку или специальный файл",
          );
        if (directory) continue;
        if (entry.isEncrypted())
          throw new CourseArchiveError(
            "Защищённые паролем записи в ZIP не поддерживаются",
          );
        expanded += entry.uncompressedSize;
        if (
          expanded > (course ? 2 * maxCourseBytes : maxExpandedBytes) ||
          entry.uncompressedSize > (course ? maxCourseBytes / 2 : maxEntryBytes)
        ) {
          throw new CourseArchiveError(
            "Превышен распакованный размер ZIP или отдельного файла",
          );
        }
        const stream = await archive.openReadStreamPromise(entry);
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(chunk as Buffer);
        const content = Buffer.concat(chunks, entry.uncompressedSize);
        if (crc32(content) !== entry.crc32)
          throw new CourseArchiveError(
            "Контрольная сумма файла в ZIP не совпадает",
          );
        files.set(path, content);
      }
    } finally {
      archive.close();
    }

    return files;
  } catch (error) {
    if (error instanceof CourseArchiveError) throw error;
    if (
      error instanceof Error &&
      /relative path|absolute path|invalid characters/i.test(error.message)
    ) {
      throw new CourseArchiveError("ZIP содержит недопустимый путь");
    }
    throw new CourseArchiveError(
      "Не удалось прочитать ZIP. Проверьте формат и целостность файла.",
    );
  }
}

export async function readCourseArchive(buffer: Buffer, normalize = false) {
  const files = await readZipFiles(buffer, true);
  if (normalize)
    for (const key of files.keys())
      if (/(^|\/)(__MACOSX\/|\.DS_Store$|\._|~\$|Thumbs\.db$)/i.test(key))
        files.delete(key);
  const manifestFile = files.get("course.json");
  let candidate: unknown;
  if (manifestFile) {
    try {
      candidate = JSON.parse(decode(manifestFile));
    } catch {
      throw new CourseArchiveError(
        "В course.json ожидается валидный JSON в UTF-8",
      );
    }
    files.delete("course.json");
  } else if (normalize) return { files, manifest: undefined };
  else candidate = inferManifest(files);
  const result = validateCourseBundle(candidate, new Set(files.keys()));
  if (!result.value)
    throw new CourseArchiveError(result.issues[0].message, result.issues);
  return { manifest: result.value, files };
}
