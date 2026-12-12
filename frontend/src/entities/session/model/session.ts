import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/shared/api/http";

export type Role = "ADMIN" | "TUTOR" | "STUDENT" | "PARENT";
export type Account = {
  id: string;
  login: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  utcOffsetMinutes: number;
};

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  retry: false,
  queryFn: () =>
    api<Account>("session").catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
});

export const planQuery = queryOptions({
  queryKey: ["plan"],
  queryFn: () => api<{ aiAgentAvailable: boolean }>("account/plan"),
  retry: false,
});

export function homeFor(role: Role) {
  if (role === "ADMIN") return "/admin";
  if (role === "TUTOR") return "/";
  return role === "STUDENT" ? "/student" : "/parent";
}

export function replaceSession(client: QueryClient, account: Account | null) {
  void client.cancelQueries();
  client.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== sessionQuery.queryKey[0],
  });
  client.setQueryData(sessionQuery.queryKey, account);
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api("session", "DELETE"),
    onSuccess: () => {
      replaceSession(client, null);
      window.location.replace("/login");
    },
  });
}
