export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: { path: string; message: string }[] = [],
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  method = "GET",
  data?: Record<string, unknown> | File | FormData,
  fileType = "application/zip",
): Promise<T> {
  const file = data instanceof File;
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: "include",
    headers:
      data && !(data instanceof FormData)
        ? { "Content-Type": file ? fileType : "application/json" }
        : undefined,
    body:
      file || data instanceof FormData
        ? data
        : data
          ? JSON.stringify(data)
          : undefined,
  });
  if (response.status === 204) return undefined as T;
  const json: unknown = await response.json().catch(() => undefined);
  if (!response.ok || json === undefined) {
    const payload =
      json && typeof json === "object"
        ? (json as Record<string, unknown>)
        : undefined;
    const message =
      typeof payload?.message === "string"
        ? payload.message
        : "Не удалось получить ответ от API";
    const issues = Array.isArray(payload?.issues)
      ? payload.issues.filter(
          (issue) =>
            issue &&
            typeof issue === "object" &&
            typeof issue.path === "string" &&
            typeof issue.message === "string",
        )
      : [];
    throw new ApiError(message, response.status, issues);
  }
  return json as T;
}
