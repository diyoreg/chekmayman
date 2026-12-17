// Калькулятор Chekmayman! Формулы те же, что в презентации (раздел «Калькулятор»).

export type Habit = {
  perDay: number; // сигарет в день
  packPrice: number; // цена пачки, сумы
  packSize: number; // сигарет в пачке
  years: number; // стаж курения
  nicotineMg: number; // никотин на сигарету, мг
  tarMg: number; // смола на сигарету, мг
};

export const MIN_SMOKING_PER_CIG = 5; // время на одну сигарету
export const MIN_LIFE_PER_CIG = 20; // Jackson, Jarvis, West 2024

const DAY = 86_400_000;

export type Totals = {
  cigs: number;
  money: number;
  nicotineMg: number;
  tarG: number;
  timeMin: number;
  lifeMin: number;
};

const totals = (h: Habit, cigs: number): Totals => ({
  cigs,
  money: Math.round((cigs * h.packPrice) / h.packSize),
  nicotineMg: Math.round(cigs * h.nicotineMg * 10) / 10,
  tarG: Math.round((cigs * h.tarMg) / 100) / 10,
  timeMin: cigs * MIN_SMOKING_PER_CIG,
  lifeMin: cigs * MIN_LIFE_PER_CIG,
});

/** Что не выкурено с момента отказа. */
export const sinceQuit = (h: Habit, quitAt: Date, now: Date): Totals =>
  totals(h, Math.floor(((now.getTime() - quitAt.getTime()) / DAY) * h.perDay));

/** Что не выкурено за время без сигарет, мс (все серии вместе). */
export const smokeFree = (h: Habit, ms: number): Totals => totals(h, Math.floor((Math.max(0, ms) / DAY) * h.perDay));

/**
 * Серии без сигарет. Срыв не обнуляет прошлое: дни, деньги и лучшая серия складываются из всех попыток,
 * заново начинается только текущий счётчик. quitAt null: счётчик на паузе (человек снова курит).
 */
export const streakTotals = (s: { pastMs: number; bestMs: number }, quitAt: Date | null, now: Date) => {
  const currentMs = quitAt ? Math.max(0, now.getTime() - quitAt.getTime()) : 0;
  return { currentMs, totalMs: s.pastMs + currentMs, bestMs: Math.max(s.bestMs, currentMs) };
};

/** Полных дней в миллисекундах. */
export const daysOf = (ms: number) => Math.floor(Math.max(0, ms) / DAY);

/** Сколько ушло за годы курения. */
export const whileSmoking = (h: Habit): Totals => totals(h, Math.round(h.years * 365 * h.perDay));

/** Сколько сэкономит год без сигарет. */
export const perYear = (h: Habit): number => Math.round((365 * h.perDay * h.packPrice) / h.packSize);

/** Разбивка прошедшего времени для счётчика. */
export const elapsed = (quitAt: Date, now: Date) => {
  let s = Math.floor((now.getTime() - quitAt.getTime()) / 1000);
  const days = Math.floor(s / 86400);
  s -= days * 86400;
  const hours = Math.floor(s / 3600);
  s -= hours * 3600;
  const minutes = Math.floor(s / 60);
  return { days, hours, minutes, seconds: s - minutes * 60 };
};

// ---------- Этапы ----------

export type Unit = 'soat' | 'kun' | 'hafta' | 'oy' | 'yil';
export type Stage = { n: number; unit: Unit };

/** Конец этапа от даты отказа: часы и дни считаем точно, месяцы и годы по календарю. */
export const stageEnd = (quitAt: Date, st: Stage): Date => {
  const d = new Date(quitAt.getTime());
  if (st.unit === 'soat') return new Date(d.getTime() + st.n * 3_600_000);
  if (st.unit === 'kun') return new Date(d.getTime() + st.n * DAY);
  if (st.unit === 'hafta') return new Date(d.getTime() + st.n * 7 * DAY);
  if (st.unit === 'oy') {
    d.setUTCMonth(d.getUTCMonth() + st.n);
    return d;
  }
  d.setUTCFullYear(d.getUTCFullYear() + st.n);
  return d;
};

export type StageState = { index: number; passed: number; fraction: number; daysLeft: number; end: Date };

/** Текущий этап: сколько пройдено, доля пути к нему от даты отказа, дней осталось. */
export const currentStage = (stages: Stage[], quitAt: Date, now: Date): StageState => {
  const t = now.getTime();
  const idx = stages.findIndex((s) => stageEnd(quitAt, s).getTime() > t);
  const index = idx === -1 ? stages.length - 1 : idx;
  const end = stageEnd(quitAt, stages[index]);
  const total = end.getTime() - quitAt.getTime();
  const done = Math.min(t - quitAt.getTime(), total);
  return {
    index,
    passed: idx === -1 ? stages.length : idx,
    fraction: done / total,
    daysLeft: Math.max(0, Math.ceil((end.getTime() - t) / DAY)),
    end,
  };
};

// ---------- Формат ----------

const NBSP = ' ';

/** 315000 → «315 000» с неразрывными пробелами, как принято в Узбекистане. */
export const fmt = (n: number): string => {
  const [int, frac] = String(n).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return frac ? `${grouped},${frac}` : grouped;
};

/** Короткая запись больших сумм: 1 840 000 → «1,8 mln». */
export const fmtShort = (n: number, mln = 'mln'): string =>
  n >= 1_000_000 ? `${String(Math.floor(n / 100_000) / 10).replace('.', ',')}${NBSP}${mln}` : fmt(n);

const MONTHS_LAT = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** Дата в часовом поясе Ташкента (UTC+5), например «25-yanvar». */
export const dayMonth = (d: Date): string => {
  const local = new Date(d.getTime() + 5 * 3_600_000);
  return `${local.getUTCDate()}-${MONTHS_LAT.at(local.getUTCMonth())}`;
};

/** Минуты в «5 kun 20 soat» / «5 кун 20 соат». */
export const duration = (min: number, script: 'lat' | 'cyr' = 'lat'): string => {
  const w = script === 'lat' ? { d: 'kun', h: 'soat' } : { d: 'кун', h: 'соат' };
  const days = Math.floor(min / 1440);
  const hours = Math.round((min - days * 1440) / 60);
  if (days === 0) return `${hours} ${w.h}`;
  return hours ? `${days} ${w.d} ${hours} ${w.h}` : `${days} ${w.d}`;
};
