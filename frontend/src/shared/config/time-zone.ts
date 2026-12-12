export const moscowOffset = 180;

export function utcOffsetLabel(minutes: number) {
  const absolute = Math.abs(minutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, "0");
  const rest = String(absolute % 60).padStart(2, "0");
  return minutes === moscowOffset
    ? "Москва (UTC+03:00)"
    : `UTC${minutes < 0 ? "−" : "+"}${hours}:${rest}`;
}

export function wallTime(instant: Date, offsetMinutes: number) {
  return new Date(instant.getTime() + offsetMinutes * 60_000);
}

export function absoluteTime(wall: Date, offsetMinutes: number) {
  return new Date(wall.getTime() - offsetMinutes * 60_000);
}

export const timeZoneChoices = Array.from(
  { length: 105 },
  (_, index) => index * 15 - 720,
).map((minutes) => ({
  value: String(minutes),
  label: utcOffsetLabel(minutes),
}));
