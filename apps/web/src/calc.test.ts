import { describe, expect, it } from 'vitest';
import { currentStage, dayMonth, duration, elapsed, fmt, fmtShort, perYear, sinceQuit, stageEnd, whileSmoking } from '@chekmayman/core';
import { HABIT, NOW, QUIT_AT, STAGES, T } from './data';

const NB = ' ';

describe('калькулятор: цифры совпадают с макетами и презентацией', () => {
  const s = sinceQuit(HABIT, QUIT_AT, NOW);

  // Счёт непрерывный: 21 день 4 часа × 20 в день = 423 сигареты (в макетах v1 было 420 по полным дням).
  it('за 21 день 4 часа: 423 сигареты, 317 250 сумов, 338,4 мг никотина, 4,2 г смолы', () => {
    expect(s.cigs).toBe(423);
    expect(s.money).toBe(317250);
    expect(s.nicotineMg).toBe(338.4);
    expect(s.tarG).toBe(4.2);
  });

  it('35 часов не потрачено на курение, жизнь длиннее на 5 дней 21 час', () => {
    expect(Math.floor(s.timeMin / 60)).toBe(35);
    expect(duration(s.lifeMin)).toBe('5 kun 21 soat');
    expect(duration(s.lifeMin, 'cyr')).toBe('5 кун 21 соат');
  });

  it('каждые 72 минуты прибавляется одна сигарета', () => {
    const later = new Date(NOW.getTime() + 72 * 60_000);
    expect(sinceQuit(HABIT, QUIT_AT, later).cigs - s.cigs).toBe(1);
  });

  it('за 2 года курения: 14 600 сигарет, 10 950 000 сумов, 146 г смолы, около 51 дня', () => {
    const w = whileSmoking(HABIT);
    expect(w.cigs).toBe(14600);
    expect(w.money).toBe(10950000);
    expect(w.tarG).toBe(146);
    expect(Math.round(w.timeMin / 1440)).toBe(51);
  });

  it('год без сигарет: 5 475 000 сумов', () => {
    expect(perYear(HABIT)).toBe(5475000);
  });

  it('счётчик: 21 день 4 часа 12 минут 37 секунд', () => {
    expect(elapsed(QUIT_AT, NOW)).toEqual({ days: 21, hours: 4, minutes: 12, seconds: 37 });
  });

  it('нулевой день: ничего не выкурено и не сэкономлено', () => {
    const z = sinceQuit(HABIT, QUIT_AT, QUIT_AT);
    expect(z.cigs).toBe(0);
    expect(z.money).toBe(0);
  });
});

describe('этапы', () => {
  it('ровно 24 этапа, от 1 часа до 15 лет, по возрастанию', () => {
    expect(STAGES).toHaveLength(24);
    const ends = STAGES.map((st) => stageEnd(QUIT_AT, st).getTime());
    expect([...ends].sort((a, b) => a - b)).toEqual(ends);
  });

  it('на 21-й день пройдено 13 этапов, текущий 1 oy: 70%, осталось 9 дней', () => {
    const c = currentStage(STAGES, QUIT_AT, NOW);
    expect(c.passed).toBe(13);
    expect(STAGES.at(c.index)?.title).toBe('1 oy');
    expect(Math.floor(c.fraction * 100)).toBe(70);
    expect(c.daysLeft).toBe(9);
  });

  it('месяцы считаются по календарю: 2 oy 25-yanvar, 3 oy 25-fevral, 6 oy 25-may', () => {
    const at = (title: string) => dayMonth(stageEnd(QUIT_AT, STAGES.find((s) => s.title === title)!));
    expect(at('1 oy')).toBe('25-dekabr');
    expect(at('2 oy')).toBe('25-yanvar');
    expect(at('3 oy')).toBe('25-fevral');
    expect(at('6 oy')).toBe('25-may');
  });

  it('после последнего этапа прогресс не выходит за 100%', () => {
    const far = new Date(QUIT_AT.getTime() + 20 * 365 * 86_400_000);
    const c = currentStage(STAGES, QUIT_AT, far);
    expect(c.passed).toBe(24);
    expect(c.fraction).toBe(1);
  });
});

describe('формат', () => {
  it('тысячи через неразрывный пробел, дробь через запятую', () => {
    expect(fmt(315000)).toBe(`315${NB}000`);
    expect(fmt(10950000)).toBe(`10${NB}950${NB}000`);
    expect(fmt(4.2)).toBe('4,2');
    expect(fmt(21)).toBe('21');
  });

  it('от миллиона сумма сокращается, чтобы влезать в колонку', () => {
    expect(fmtShort(317250)).toBe(`317${NB}250`);
    expect(fmtShort(1840000)).toBe(`1,8${NB}mln`);
    expect(fmtShort(10950000)).toBe(`10,9${NB}mln`);
  });
});

// ---------- Тексты ----------

const collect = (v: unknown, out: string[] = []): string[] => {
  if (typeof v === 'string') out.push(v);
  else if (typeof v === 'function') out.push(String((v as (...a: number[]) => string)(1, 2, 3)));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => collect(x, out));
  return out;
};

describe('тексты интерфейса', () => {
  const lat = collect(T.lat).concat(STAGES.map((s) => s.text));
  const all = lat.concat(collect(T.cyr));

  it('нет интерпунктов (средних точек)', () => {
    expect(all.filter((s) => /[\u00b7\u2022\u2219]/.test(s))).toEqual([]);
  });

  it('в латинице oʻ и gʻ пишутся через ʻ (U+02BB), а не апострофом или кавычкой', () => {
    expect(lat.filter((s) => /[og]['‘’`ʼ]/i.test(s))).toEqual([]);
  });

  it('тутуқ белгиси пишется через ʼ (U+02BC): maʼlumot, meʼyor, taʼm', () => {
    expect(lat.filter((s) => /[a-z]['’][a-z]/i.test(s))).toEqual([]);
  });

  it('в числах неразрывный пробел: «450 000» не рвётся при переносе', () => {
    expect(all.filter((s) => /\d \d{3}/.test(s))).toEqual([]);
  });

  it('в кириллице нет латинских букв-двойников', () => {
    expect(collect(T.cyr).filter((s) => /[a-zA-Z]/.test(s))).toEqual([]);
  });
});
