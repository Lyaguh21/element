import {
  S3Client,
  CreateBucketCommand,
  GetObjectCommand,
  PutObjectCommand,
  HeadBucketCommand,
} from "@aws-sdk/client-s3";
import {
  ServiceUnavailableException,
  UnprocessableEntityException,
  StreamableFile,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";

let client: S3Client;
let ready: Promise<void> | undefined;
async function storage() {
  const local =
    !process.env.S3_ENDPOINT && process.env.NODE_ENV !== "production";
  if (
    !local &&
    (!process.env.S3_ENDPOINT ||
      !process.env.S3_BUCKET ||
      !process.env.S3_ACCESS_KEY ||
      !process.env.S3_SECRET_KEY)
  )
    throw new Error("S3 configuration incomplete");
  const Bucket = process.env.S3_BUCKET || "element-courses";
  client ??= new S3Client({
    maxAttempts: 2,
    requestHandler: { connectionTimeout: 5000, socketTimeout: 30000 },
    endpoint: local ? "http://127.0.0.1:9000" : process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || "us-east-1",
    forcePathStyle: true,
    credentials: local
      ? { accessKeyId: "element-local", secretAccessKey: "element-local-dev" }
      : {
          accessKeyId: process.env.S3_ACCESS_KEY || "",
          secretAccessKey: process.env.S3_SECRET_KEY || "",
        },
  });
  if (local) {
    ready ??= client
      .send(new HeadBucketCommand({ Bucket }))
      .then(() => {})
      .catch(async (error) => {
        if (error.$metadata?.httpStatusCode !== 404) throw error;
        await client.send(new CreateBucketCommand({ Bucket }));
      });
    await ready.catch((error) => {
      ready = undefined;
      throw error;
    });
  }
  return Bucket;
}

export async function putObject(Key: string, Body: Buffer) {
  try {
    const Bucket = await storage();
    await client.send(new PutObjectCommand({ Bucket, Key, Body }));
    return Key;
  } catch {
    throw new ServiceUnavailableException(
      "Не удалось записать файл в бакет курсов",
    );
  }
}

export async function readObject(Key: string) {
  try {
    const Bucket = await storage();
    const result = await client.send(new GetObjectCommand({ Bucket, Key }));
    return Buffer.from(await result.Body!.transformToByteArray());
  } catch {
    throw new ServiceUnavailableException("Файл курса недоступен");
  }
}

export type Picture = { task: number; page: number; box: number[] };
export function renderDocument(
  data: Uint8Array,
  ext: string,
): Promise<string[]>;
export function renderDocument(
  data: Uint8Array,
  ext: string,
  inspect: true,
): Promise<{ pages: string[]; pictures: Picture[]; texts: string[] }>;
export async function renderDocument(
  data: Uint8Array,
  ext: string,
  inspect = false,
) {
  const response = await fetch(
    (process.env.DOCUMENT_URL || "http://127.0.0.1:9071") +
      (inspect ? "/inspect/" : "/") +
      ext,
    {
      method: "POST",
      body: Buffer.from(data),
      signal: AbortSignal.timeout(90000),
    },
  ).catch(() => {
    throw new ServiceUnavailableException(
      "Сервис просмотра документов недоступен",
    );
  });
  if (!response.ok)
    throw new UnprocessableEntityException(
      "Не удалось открыть документ. Проверьте формат и размер.",
    );
  return (await response.json()) as
    string[] | { pages: string[]; pictures: Picture[]; texts: string[] };
}

export async function storeFile(courseId: string, data: Buffer) {
  return putObject("courses/" + courseId + "/files/" + randomUUID(), data);
}

type Asset = { objectKey: string | null; contents: Uint8Array | null };
export async function serveAsset(asset: Asset, path: string, view?: string) {
  const contents = async () =>
    asset.objectKey
      ? readObject(asset.objectKey)
      : Buffer.from(asset.contents!);
  const ext = path.split(".").pop()!.toLowerCase();
  if (view && ["pdf", "doc", "docx", "ppt", "pptx"].includes(ext)) {
    const prefix = asset.objectKey && asset.objectKey + "/preview/";
    let count = 0;
    if (prefix) {
      try {
        count = Number((await readObject(prefix + "count")).toString());
      } catch {
        /* first view */
      }
    }
    let pages: string[] = [];
    if (!count) {
      pages = await renderDocument(await contents(), ext);
      count = pages.length;
      if (prefix) {
        for (const [index, page] of pages.entries())
          await putObject(prefix + index, Buffer.from(page, "base64"));
        await putObject(prefix + "count", Buffer.from(String(count)));
      }
    }
    if (view === "info") return { count };
    const index = Number(view);
    if (!Number.isInteger(index) || index < 0 || index >= count)
      throw new UnprocessableEntityException();
    return new StreamableFile(
      pages.length
        ? Buffer.from(pages[index], "base64")
        : await readObject(prefix! + index),
      { type: "image/png" },
    );
  }
  if (view && ["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
    return new StreamableFile(await contents(), {
      type: "image/" + (ext === "jpg" ? "jpeg" : ext),
    });
  }
  if (view && ["txt", "md"].includes(ext))
    return { text: (await contents()).toString("utf8") };
  const name = encodeURIComponent(path.split("/").at(-1)!).replace(
    /['()*]/g,
    (part) => "%" + part.charCodeAt(0).toString(16),
  );
  return new StreamableFile(await contents(), {
    type: "application/octet-stream",
    disposition: "attachment; filename*=UTF-8''" + name,
  });
}
