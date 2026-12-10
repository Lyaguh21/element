import { create } from 'zustand';
import { dayKey, occurrenceDates } from './calendar-dates';

export type Lesson = {
  id: string;
  title: string;
  recipient: string;
  kind: 'student' | 'group' | 'trial';
  start: string;
  duration: number;
  weekly: boolean;
  charge: number;
  received: number;
};

const samples = [
  ['30', '14:00', 'Даниил', 'group', 1800], ['30', '16:00', 'Строение атома', 'student', 1800],
  ['30', '18:00', 'Органика', 'group', 720], ['01', '15:00', 'Генетика', 'student', 1800],
  ['01', '17:00', 'Растворы', 'student', 1800], ['01', '19:00', 'Хим. реакции', 'group', 720],
  ['02', '16:00', 'Химическая связь', 'group', 1800], ['02', '17:30', 'Генетика', 'student', 0],
  ['02', '19:00', 'Строение атома', 'student', 1800], ['03', '14:00', 'Клетка', 'group', 1800],
  ['03', '16:00', 'Электролиз', 'student', 1800], ['03', '18:00', 'Органика', 'group', 720],
  ['04', '15:00', 'Эволюция', 'student', 0], ['04', '17:00', 'Хим. связь', 'group', 1800],
  ['04', '19:00', 'Практикум', 'student', 0], ['05', '14:00', 'Биология', 'student', 1800],
  ['05', '16:00', 'Пробник ЕГЭ', 'student', 1800], ['06', '15:00', 'Консультация', 'trial', 0],
] as const;

const seeded = samples.map(([day, time, title, kind, received], index): Lesson => ({
  id: index === 6 ? 'bonds' : index === 7 ? 'genetics' : index === 8 ? 'atom' : `fixture-${index}`,
  kind, title, received, charge: 1800, recipient: '', duration: 60, weekly: false,
  start: new Date(`2026-${day === '30' ? '11' : '12'}-${day}T${time}`).toISOString(),
}));

type Calendar = {
  lessons: Lesson[];
  exceptions: Record<string, Lesson | null>;
  save: (lesson: Lesson, occurrence?: string) => void;
  remove: (lessonId: string, occurrence?: string) => void;
};

export const useLessons = create<Calendar>((set) => ({
  lessons: seeded,
  exceptions: {},
  save: (lesson, occurrence) => set(({ lessons, exceptions }) => occurrence
    ? { exceptions: { ...exceptions, [occurrence]: lesson } }
    : { lessons: [...lessons.filter(({ id }) => id !== lesson.id), lesson] }),
  remove: (lessonId, occurrence) => set(({ lessons, exceptions }) => occurrence
    ? { exceptions: { ...exceptions, [occurrence]: null } }
    : {
        lessons: lessons.filter(({ id }) => id !== lessonId),
        exceptions: Object.fromEntries(Object.entries(exceptions).filter(([id]) => !id.startsWith(`${lessonId}@`))),
      }),
}));

export type Occurrence = { key: string; lesson: Lesson; date: Date; series?: Lesson };

export function lessonsInRange(lessons: Lesson[], exceptions: Calendar['exceptions'], from: Date, until: Date): Occurrence[] {
  const occurrences: Occurrence[] = lessons.flatMap((lesson) =>
    occurrenceDates(new Date(lesson.start), from, until, lesson.weekly).map((date) => ({
      key: `${lesson.id}@${dayKey(date)}`, lesson, date, series: lesson.weekly ? lesson : undefined,
    })),
  ).filter(({ key }) => !Object.hasOwn(exceptions, key));
  for (const [key, lesson] of Object.entries(exceptions)) {
    const series = lessons.find(({ id, weekly }) => weekly && key.startsWith(`${id}@`));
    if (!lesson || !series) continue;
    const date = new Date(lesson.start);
    if (date >= from && date < until) occurrences.push({ key, lesson, date, series });
  }
  return occurrences;
}
