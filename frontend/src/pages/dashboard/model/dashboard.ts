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
  progress: { submitted: number; total: number } | null;
};
export type NextLesson = {
  time: string;
  description: string;
  startsIn: string;
  to: string;
};

export function weeklyWorks(
  works: readonly { createdAt: string; submittedAt: string | null }[],
  start: number,
  end: number,
) {
  const inWeek = (date: string) => {
    const time = Date.parse(date);
    return time >= start && time < end;
  };
  let issued = 0,
    submitted = 0,
    total = 0;
  for (const work of works) {
    const created = inWeek(work.createdAt);
    const delivered = work.submittedAt && inWeek(work.submittedAt);
    if (created) issued++;
    if (delivered) submitted++;
    if (created || delivered) total++;
  }
  return { issued, submitted, total };
}
