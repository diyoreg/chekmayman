import { PER_CIG, type Habit, type Streaks } from '@chekmayman/core';

// Демо-пользователь для снимков и тестов: бросил 25 ноября 2026 в 18:00 по Ташкенту, сейчас 22:14 через 21 день.
export const QUIT_AT = new Date('2026-11-25T18:00:00+05:00');
export const NOW = new Date(QUIT_AT.getTime() + ((21 * 24 + 4) * 60 + 12) * 60_000 + 37_000);
export const HABIT: Habit = { perDay: 20, packPrice: 15000, packSize: 20, years: 2, ...PER_CIG };

// Прошлые попытки демо-пользователя (?history=1, ?paused=1): бросил 12 октября, через 34 дня «одна-две»,
// ещё через 10 дней снова, 25 ноября. Длинные этапы идут с 12 октября, короткие с 25 ноября.
const DAY = 86_400_000;
export const demoStreaks: Streaks = { pastMs: 44 * DAY, bestMs: 34 * DAY, count: 2, lastAt: QUIT_AT.toISOString(), longFrom: '2026-10-12T13:00:00.000Z' };
/** ?planned=1: отказ запланирован на 19 декабря, 9:00. */
export const PLANNED_AT = new Date('2026-12-19T09:00:00+05:00');

// Рейтинг сообщества появится в v0.2, пока демо.
export const RECORDS = [
  { rank: 1, name: 'aziz_t', days: 412 },
  { rank: 2, name: 'Malika', days: 305 },
  { rank: 3, name: 'bobur.k', days: 288 },
  { rank: 4, name: 'Sardor', days: 251 },
  { rank: 5, name: 'dilnoza_m', days: 198 },
];
