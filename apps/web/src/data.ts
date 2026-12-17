import { PER_CIG, type Habit } from '@chekmayman/core';

// Демо-пользователь для снимков и тестов: бросил 25 ноября 2026 в 18:00 по Ташкенту, сейчас 22:14 через 21 день.
export const QUIT_AT = new Date('2026-11-25T18:00:00+05:00');
export const NOW = new Date(QUIT_AT.getTime() + ((21 * 24 + 4) * 60 + 12) * 60_000 + 37_000);
export const HABIT: Habit = { perDay: 20, packPrice: 15000, packSize: 20, years: 2, ...PER_CIG };

// Рейтинг сообщества появится в v0.2, пока демо.
export const RECORDS = [
  { rank: 1, name: 'aziz_t', days: 412 },
  { rank: 2, name: 'Malika', days: 305 },
  { rank: 3, name: 'bobur.k', days: 288 },
  { rank: 4, name: 'Sardor', days: 251 },
  { rank: 5, name: 'dilnoza_m', days: 198 },
];
