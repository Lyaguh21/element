import { queryOptions } from '@tanstack/react-query';

const cabinet = {
  lessons: [
    { id: 'bonds', title: 'Химическая связь', group: 'Орбита · 5 учеников', start: '16:00', end: '17:00', status: 'Через 15 минут', next: true },
    { id: 'genetics', title: 'Генетика. Решение задач', group: 'Мария Соколова', start: '17:30', end: '18:30', status: 'Через 1 ч 45 мин' },
    { id: 'atom', title: 'Строение атома', group: 'Даниил Козлов', start: '19:00', end: '20:00', status: 'Сегодня' },
  ],
  nextLesson: { time: '16:00–17:00', description: 'ЕГЭ · Химия   /   Группа 1 · 5 учеников', startsIn: 'Начнётся через 15 минут' },
  deadlines: [
    { id: 'bond-test', title: 'Тест по химической связи', description: 'Группа 1 · химия', value: 'Сегодня, 21:00' },
    { id: 'genetics-homework', title: 'Генетика. Задачи на скрещивание', description: 'Мария Соколова · биология', value: '3 дек., 18:00' },
    { id: 'atom-test', title: 'Строение атома · тест', description: 'Даниил Козлов · химия', value: '4 дек., 20:00' },
  ],
  payments: [
    { id: 'maria-payment', title: 'Мария Соколова', description: 'Индивидуальное занятие · 2 дек.', value: '+1 800 ₽' },
    { id: 'daniil-payment', title: 'Даниил Козлов', description: 'Индивидуальное занятие · 1 дек.', value: '+1 500 ₽' },
    { id: 'group-payment', title: 'Группа 1', description: 'Групповое занятие · 1 дек.', value: '+2 400 ₽' },
  ],
  week: {
    period: '30.11 — 06.12',
    metrics: [
      { value: '17', label: 'активных ученика' },
      { value: '17', label: 'занятий в плане' },
      { value: '4252₽', label: 'заработано' },
    ],
    progress: 83,
  },
  students: [
    { id: 'maria', title: 'Мария Соколова', description: 'Ученица · биология' },
    { id: 'daniil', title: 'Даниил Козлов', description: 'Ученик · химия' },
    { id: 'group-1', title: 'Группа 1', description: 'Группа · ЕГЭ по химии · 5 учеников' },
    { id: 'orbita', title: 'Орбита', description: 'Группа · химия' },
  ],
  materials: [
    { id: 'bond-notes', title: 'Химическая связь', description: 'Материал · конспект по химии' },
    { id: 'genetics-notes', title: 'Генетика. Задачи на скрещивание', description: 'Материал · подборка задач по биологии' },
    { id: 'atom-notes', title: 'Строение атома', description: 'Материал · конспект по химии' },
  ],
  notifications: [
    { id: 'lesson-reminder', title: 'Скоро занятие', description: 'Химическая связь начнётся через 15 минут', to: '/schedule?item=bonds' },
    { id: 'new-payment', title: 'Поступила оплата', description: 'Мария Соколова · +1 800 ₽', to: '/finances?item=maria-payment' },
  ],
};

export type Cabinet = typeof cabinet;

export const cabinetQuery = queryOptions({
  queryKey: ['cabinet'],
  queryFn: async () => cabinet,
  staleTime: 60_000,
});
