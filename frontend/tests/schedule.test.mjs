import assert from 'node:assert/strict';
import test from 'node:test';
import { occurrenceDates, weekStart } from '../src/pages/schedule/model/calendar-dates.ts';

test('weekly recurrence keeps the local time and includes only the requested range', () => {
  const start = new Date(2026, 11, 4, 17, 30);
  const from = new Date(2026, 11, 7);
  const until = new Date(2026, 11, 20);
  assert.deepEqual(occurrenceDates(start, from, until, true).map((date) => [date.getDate(), date.getHours(), date.getMinutes()]), [[11, 17, 30], [18, 17, 30]]);
  assert.deepEqual(occurrenceDates(start, from, until, false), []);
});

test('weeks start on Monday, including the previous month', () => {
  assert.equal(weekStart(new Date(2026, 11, 4)).getDate(), 30);
  assert.equal(weekStart(new Date(2026, 11, 6)).getDate(), 30);
});
