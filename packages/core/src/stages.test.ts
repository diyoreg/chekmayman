import { describe, expect, it } from 'vitest';
import { STAGES, longStagesFrom, stageKey, stageProgress } from './index';

const DAY = 86_400_000;
const d = (s: string) => new Date(s);
const slip = (at: string, from: string) => ({ kind: 'slip' as const, at: d(at), streakFrom: d(from) });
const relapse = (at: string, from: string) => ({ kind: 'relapse' as const, at: d(at), streakFrom: d(from) });

describe('длинные этапы после срыва', () => {
  it('без срывов длинные этапы идут от текущей серии', () => {
    expect(longStagesFrom([])).toBeNull();
  });

  it('«одна-две» тянут за собой дату первой серии, даже несколько раз подряд', () => {
    const from = longStagesFrom([slip('2026-11-15T10:00Z', '2026-10-12T10:00Z'), slip('2026-11-25T10:00Z', '2026-11-15T10:00Z')]);
    expect(from).toEqual(d('2026-10-12T10:00Z'));
  });

  it('«снова курю» рвёт цепочку: после нового старта всё идёт от него', () => {
    expect(longStagesFrom([slip('2026-11-15T10:00Z', '2026-10-12T10:00Z'), relapse('2026-11-20T10:00Z', '2026-11-15T10:00Z')])).toBeNull();
    expect(
      longStagesFrom([relapse('2026-11-20T10:00Z', '2026-10-12T10:00Z'), slip('2026-12-10T10:00Z', '2026-12-01T10:00Z')]),
    ).toEqual(d('2026-12-01T10:00Z'));
  });

  it('три срыва за неделю обнуляют и длинные этапы', () => {
    const a = slip('2026-12-01T10:00Z', '2026-10-01T10:00Z');
    const b = slip('2026-12-03T10:00Z', '2026-12-01T10:00Z');
    expect(longStagesFrom([a, b])).toEqual(d('2026-10-01T10:00Z'));
    expect(longStagesFrom([a, b, slip('2026-12-06T10:00Z', '2026-12-03T10:00Z')])).toBeNull();
    // Третий срыв через 8 дней после первого: в неделю укладываются только два, цепочка жива.
    expect(longStagesFrom([a, b, slip('2026-12-09T11:00Z', '2026-12-03T10:00Z')])).toEqual(d('2026-10-01T10:00Z'));
  });
});

describe('текущий этап с двумя точками отсчёта', () => {
  const longFrom = d('2026-10-12T10:00Z'); // 65 дней назад
  const quitAt = d('2026-12-14T10:00Z'); // сорвался 3 дня назад
  const now = d('2026-12-17T10:00Z');

  it('короткие этапы заново, длинные сохранены', () => {
    const p = stageProgress(quitAt, longFrom, now);
    const passed = p.views.filter((v) => v.passed).map((v) => stageKey(v.stage));
    expect(passed).toEqual(['1soat', '2soat', '4soat', '8soat', '12soat', '1kun', '2kun', '3kun', '1oy', '2oy']);
    expect(stageKey(STAGES[p.index])).toBe('5kun'); // ближайший по времени
    expect(p.daysLeft).toBe(2);
    expect(p.fraction).toBeCloseTo(3 / 5);
    expect(p.views.find((v) => stageKey(v.stage) === '3oy')!.end).toEqual(d('2027-01-12T10:00Z'));
  });

  it('без longFrom всё идёт от текущей серии, как раньше', () => {
    const p = stageProgress(quitAt, null, now);
    expect(p.passed).toBe(8);
    expect(p.views.every((v) => v.from.getTime() === quitAt.getTime())).toBe(true);
  });

  it('все этапы пройдены: последний, доля 1', () => {
    const p = stageProgress(d('2000-01-01T00:00Z'), null, now);
    expect(p.passed).toBe(STAGES.length);
    expect(p.fraction).toBe(1);
  });

  it('запланированный отказ: ничего не пройдено, доля 0', () => {
    const p = stageProgress(d('2026-12-20T10:00Z'), null, d('2026-12-20T10:00Z'));
    expect(p.passed).toBe(0);
    expect(p.fraction).toBe(0);
    expect(p.daysLeft * DAY).toBeGreaterThan(0);
  });
});
