export type InformationRow = {
  id: string;
  title: string;
  description: string;
  value: string;
  to?: string;
};
export type ScheduleRow = {
  id: string;
  title: string;
  group: string;
  start: string;
  end: string;
  status: string;
  next: boolean;
};
export type Week = {
  period: string;
  metrics: { label: string; value: string }[];
  progress: number | null;
};
export type NextLesson = {
  time: string;
  description: string;
  startsIn: string;
  to: string;
};
