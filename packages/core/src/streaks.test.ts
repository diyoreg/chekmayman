import { describe, expect, it } from 'vitest';
import { PER_CIG, daysOf, smokeFree, streakTotals } from './index';

const DAY = 86_400_000;
const h = { perDay: 20, packPrice: 20_000, packSize: 20, years: 5, ...PER_CIG };

describe('срыв не обнуляет жизнь', () => {
  const quit = new Date('2026-12-01T10:00:00Z');

  it('без срывов: всё считается от даты отказа', () => {
    const now = new Date(quit.getTime() + 10 * DAY);
    const s = streakTotals({ pastMs: 0, bestMs: 0 }, quit, now);
    expect(s).toEqual({ currentMs: 10 * DAY, totalMs: 10 * DAY, bestMs: 10 * DAY });
    expect(smokeFree(h, s.totalMs).money).toBe(200_000);
  });

  it('после срыва счётчик заново, а дни, деньги и лучшая серия сохраняются', () => {
    // 21 день без сигарет, срыв, ещё 3 дня.
    const restart = new Date(quit.getTime() + 21 * DAY);
    const now = new Date(restart.getTime() + 3 * DAY);
    const s = streakTotals({ pastMs: 21 * DAY, bestMs: 21 * DAY }, restart, now);
    expect(daysOf(s.currentMs)).toBe(3);
    expect(daysOf(s.totalMs)).toBe(24);
    expect(daysOf(s.bestMs)).toBe(21);
    expect(smokeFree(h, s.totalMs).money).toBe(480_000);
    expect(smokeFree(h, s.totalMs).cigs).toBe(480);
  });

  it('новая серия длиннее прошлой становится лучшей', () => {
    const restart = new Date('2026-12-10T10:00:00Z');
    expect(daysOf(streakTotals({ pastMs: 5 * DAY, bestMs: 5 * DAY }, restart, new Date(restart.getTime() + 8 * DAY)).bestMs)).toBe(8);
  });

  it('на паузе (снова курит) текущей серии нет, прошлое на месте', () => {
    const s = streakTotals({ pastMs: 30 * DAY, bestMs: 20 * DAY }, null, new Date());
    expect(s).toEqual({ currentMs: 0, totalMs: 30 * DAY, bestMs: 20 * DAY });
  });

  it('часы телефона позади даты отказа: не уходим в минус', () => {
    const s = streakTotals({ pastMs: DAY, bestMs: DAY }, quit, new Date(quit.getTime() - 60_000));
    expect(s.currentMs).toBe(0);
    expect(smokeFree(h, -5).cigs).toBe(0);
  });
});
