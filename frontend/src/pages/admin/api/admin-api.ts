export type Account = { id: string; login: string; name: string; role: 'ADMIN' | 'TUTOR' | 'STUDENT' | 'PARENT'; mustChangePassword: boolean };
export type Plan = 'BASIC' | 'PRO';
export type Tutor = {
  id: string; name: string; login: string; enabled: boolean; plan: Plan; createdAt: string;
  students: number; tokens30d: number; requests30d: number;
};
export type BugStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type Bug = {
  id: string; title: string; description: string; status: BugStatus; note: string;
  createdAt: string; reporter: { name: string; login: string };
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(path: string, method = 'GET', data?: Record<string, unknown>): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method, credentials: 'include', headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 204) return undefined as T;
  const json: unknown = await response.json().catch(() => undefined);
  if (!response.ok || json === undefined) {
    const message = json && typeof json === 'object' && 'message' in json && typeof json.message === 'string'
      ? json.message : 'Не удалось получить ответ от API';
    throw new ApiError(message, response.status);
  }
  return json as T;
}
