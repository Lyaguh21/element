export type Account = {
  id: string;
  login: string;
  name: string;
  role: "ADMIN" | "TUTOR" | "STUDENT" | "PARENT";
  mustChangePassword: boolean;
};
export type Plan = "BASIC" | "PRO";
export type Tutor = {
  id: string;
  name: string;
  login: string;
  enabled: boolean;
  plan: Plan;
  createdAt: string;
  aiLimit: number | null;
  students: number;
  tokens30d: number;
  requests30d: number;
};
export type BugStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";
export type Bug = {
  id: string;
  title: string;
  description: string;
  status: BugStatus;
  note: string;
  createdAt: string;
  reporter: { name: string; login: string };
};

export { api, ApiError } from "@/shared/api/http";
