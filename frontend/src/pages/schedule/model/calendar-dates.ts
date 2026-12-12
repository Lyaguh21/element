export function addDays(value: Date, amount: number) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return date;
}

export function weekStart(value: Date) {
  const monday = addDays(value, -((value.getUTCDay() + 6) % 7));
  monday.setUTCHours(0, 0, 0, 0);
  return monday;
}

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function occurrenceDates(
  start: Date,
  from: Date,
  until: Date,
  weekly: boolean,
) {
  if (!weekly) return start >= from && start < until ? [start] : [];
  const dayDifference =
    (Date.parse(dayKey(from)) - Date.parse(dayKey(start))) / 86_400_000;
  let weekIndex = Math.max(0, Math.floor(dayDifference / 7));
  const dates = [];
  for (
    let date = addDays(start, weekIndex * 7);
    date < until;
    date = addDays(start, ++weekIndex * 7)
  ) {
    if (date >= from) dates.push(date);
  }
  return dates;
}
