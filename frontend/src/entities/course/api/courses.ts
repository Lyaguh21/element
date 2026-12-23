import { queryOptions } from "@tanstack/react-query";
import { api } from "@/shared/api/http";

export type Material =
  | { type: "file"; hidden?: boolean; title: string; path: string }
  | {
      type: "text";
      hidden?: boolean;
      title: string;
      markdown: string;
      sourcePath?: string;
    };
export type CourseNode =
  | { type: "folder"; title: string; children: CourseNode[] }
  | {
      type: "lesson";
      lessonId?: string;
      homeworkId?: string;
      homeworkIds?: string[];
      works?: { id: string; title: string }[];
      title: string;
      materials: Material[];
    };
export type Outline = {
  sections: { title: string; children: CourseNode[] }[];
  unclassified: { path: string; reason: string }[];
};
export type Metadata = { title: string; subject: string; direction: string };
export type Course = Metadata & {
  id: string;
  outline: Outline;
  version: number;
  updatedAt: string;
  studentIds?: string[];
};
export type ArchiveEntry = { path: string; route: string; kind: string };
export type ArchivePreview = {
  token: string;
  entries: ArchiveEntry[];
  homeworkCount: number;
  documents: string[];
};

const root = "learning/courses";
export const coursesQuery = queryOptions({
  queryKey: ["materials", "courses"],
  queryFn: () => api<Course[]>(root),
  retry: false,
});
export const courseQuery = (id: string) =>
  queryOptions({
    queryKey: ["materials", "courses", id],
    queryFn: () => api<Course>(`${root}/${id}`),
    retry: false,
  });
export const createCourse = (metadata: Metadata) =>
  api<Course>(root, "POST", metadata);
export const saveCourse = (course: Course) =>
  api<Course>(`${root}/${course.id}`, "PUT", {
    title: course.title,
    subject: course.subject,
    direction: course.direction,
    outline: course.outline,
    version: course.version,
  });
export async function previewArchive(id: string, zip: File) {
  const path = `${root}/${id}/archives/preview`;
  const chunkSize = 8 * 1024 ** 2;
  if (zip.size <= chunkSize) return api<ArchivePreview>(path, "POST", zip);
  let upload: string | undefined;
  for (let offset = 0; offset < zip.size; offset += chunkSize) {
    const query = new URLSearchParams({ size: String(zip.size), offset: String(offset) });
    if (upload) query.set("upload", upload);
    const chunk = new File([zip.slice(offset, offset + chunkSize)], zip.name);
    const result = await api<ArchivePreview | { upload: string; offset: number }>(
      `${path}?${query}`, "POST", chunk,
    );
    if ("entries" in result) return result;
    if (result.offset !== offset + chunk.size) break;
    upload = result.upload;
  }
  throw new Error("Не удалось завершить загрузку ZIP");
}
export const importArchive = (
  id: string,
  version: number,
  token: string,
  entries: ArchiveEntry[],
) =>
  api<{ token: string }>(root + "/" + id + "/archives", "POST", {
    version,
    token,
    entries,
  });
export const assetUrl = (id: string, path: string) =>
  `/api/${root}/${id}/assets?${new URLSearchParams({ path })}`;
export const promptsQuery = queryOptions({
  queryKey: ["materials", "prompts"],
  queryFn: () =>
    api<{ courseArchive: string; testDraft: string; bankImport: string }>(
      "learning/import-prompts",
    ),
  staleTime: 5 * 60_000,
  retry: false,
});
