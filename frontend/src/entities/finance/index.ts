import { queryOptions } from "@tanstack/react-query";
import { api } from "@/shared/api/http";
import { moscowOffset, wallTime } from "@/shared/config/time-zone";

export type Attendance = "PRESENT" | "ABSENT" | "EXCUSED";
export type LedgerRow = {
  id: string;
  lessonId: string;
  studentId: string;
  student: string;
  title: string;
  kind: "student" | "group";
  recipientId: string;
  date: string;
  originalAt: string;
  chargeKopecks: number;
  paidKopecks: number | null;
  paidAt: string | null;
  payer: string;
  reportedAt: string | null;
  attendance: Attendance | null;
  version: number;
};
type Ledger = { rows: LedgerRow[]; recipient: string; transferDetails: string };
type Change =
  | { action: "attendance"; value: Attendance | null }
  | { action: "charge"; value: number }
  | { action: "payment"; value: number; paidAt: string; payer: string }
  | { action: "report" | "reject" };

export const remainingAmount = (row: LedgerRow) =>
  row.chargeKopecks - (row.paidKopecks ?? 0);
export const formatMoney = (value: number) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: value % 100 ? 2 : 0,
    minimumFractionDigits: 0,
  }).format(value / 100);

export const dateInMoscow = (value = new Date()) =>
  wallTime(value, moscowOffset).toISOString().slice(0, 10);

export function financeQuery(date = dateInMoscow()) {
  const [year, month] = date.split("-").map(Number);
  const from = new Date(Date.UTC(year, month - 1, 1, -3));
  const to = new Date(Date.UTC(year, month, 1, -3));
  return financeRangeQuery(from, to);
}

export function financeRangeQuery(from: Date, to: Date) {
  const range = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });
  return queryOptions({
    queryKey: ["finance", range.toString()],
    queryFn: () => api<Ledger>("finance?" + range),
    retry: false,
  });
}

export function updateLedger(row: LedgerRow, change: Change) {
  const { lessonId, studentId, date, originalAt, version } = row;
  return api<{ version: number }>("finance/lesson", "PUT", {
    lessonId,
    studentId,
    date,
    originalAt,
    version,
    ...change,
  });
}

export const updateTransferDetails = (value: string) =>
  api<void>("finance/details", "PUT", { value });
