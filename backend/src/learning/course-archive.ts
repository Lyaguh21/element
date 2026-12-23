import { crc32 } from "node:zlib";
import { stat } from "node:fs/promises";
import yauzl from "yauzl";
import type { Entry, ZipFile } from "yauzl";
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
  files: ReadonlyMap<string, Buffer | undefined>,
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
    if (content && /\.(?:md|txt)$/i.test(title) && content.length <= 100_000) {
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

export const maxCourseBytes = 2 * 1024 ** 3;
const maxCourseEntryBytes = 50 * 1024 ** 2;
const zipOptions = {
  lazyEntries: true,
  strictFileNames: true,
  validateEntrySizes: true,
  autoClose: false,
};

async function readEntry(archive: ZipFile, entry: Entry) {
  const stream = await archive.openReadStreamPromise(entry);
  const content = Buffer.alloc(entry.uncompressedSize);
  let offset = 0;
  for await (const chunk of stream) {
    const bytes = chunk as Buffer;
    if (offset + bytes.length > content.length)
      throw new CourseArchiveError("Размер файла не совпадает с данными ZIP");
    offset += bytes.copy(content, offset);
  }
  if (offset !== content.length || crc32(content) !== entry.crc32)
    throw new CourseArchiveError("Контрольная сумма файла в ZIP не совпадает");
  return content;
}

async function collectZipFiles<T>(
  source: Buffer | string,
  course: boolean,
  collect: (archive: ZipFile, entry: Entry) => T | Promise<T>,
) {
  const size = typeof source === "string" ? (await stat(source)).size : source.length;
  if (
    !size ||
    size > (course ? maxCourseBytes : maxArchiveBytes)
  )
    throw new CourseArchiveError(
      course ? "Выберите ZIP до 2 ГБ" : "Выберите ZIP до 12 МБ",
    );
  try {
    const archive = typeof source === "string"
      ? await yauzl.openPromise(source, zipOptions)
      : await yauzl.fromBufferPromise(source, zipOptions);
    const files = new Map<string, T>();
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
          entry.uncompressedSize > (course ? maxCourseEntryBytes : maxEntryBytes)
        ) {
          throw new CourseArchiveError(
            "Превышен распакованный размер ZIP или отдельного файла",
          );
        }
        files.set(path, await collect(archive, entry));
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

export function readZipFiles(buffer: Buffer, course = false) {
  return collectZipFiles(buffer, course, readEntry);
}

export async function indexCourseArchive(source: string | Buffer, verify = false) {
  const entries = await collectZipFiles(source, true, async (archive, entry) => {
    if (verify) {
      let checksum = 0;
      for await (const chunk of await archive.openReadStreamPromise(entry))
        checksum = crc32(chunk as Buffer, checksum);
      if (checksum !== entry.crc32)
        throw new CourseArchiveError("Контрольная сумма файла в ZIP не совпадает");
    }
    return entry;
  });
  const files = new Map<string, () => Promise<Buffer>>();
  const textFiles = new Map<string, Buffer>();
  for (const [path, entry] of entries) {
    if (/(^|\/)(__MACOSX\/|\.DS_Store$|\._|~\$|Thumbs\.db$)/i.test(path)) continue;
    const read = async () => {
      const archive = typeof source === "string"
        ? await yauzl.openPromise(source, zipOptions)
        : await yauzl.fromBufferPromise(source, zipOptions);
      try {
        return await readEntry(archive, entry);
      } finally {
        archive.close();
      }
    };
    files.set(path, read);
    if (/\.(?:md|txt)$/i.test(path) && entry.uncompressedSize <= 100_000)
      textFiles.set(path, await read());
  }
  const manifestFile = files.get("course.json");
  const manifest = manifestFile
    ? parseManifest(await manifestFile(), new Set([...files.keys()].filter((path) => path !== "course.json")))
    : undefined;
  files.delete("course.json");
  return { files, manifest, textFiles };
}

function parseManifest(content: Buffer, paths: Set<string>) {
  let candidate: unknown;
  try {
    candidate = JSON.parse(decode(content));
  } catch {
    throw new CourseArchiveError("В course.json ожидается валидный JSON в UTF-8");
  }
  const result = validateCourseBundle(candidate, paths);
  if (!result.value)
    throw new CourseArchiveError(result.issues[0].message, result.issues);
  return result.value;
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
