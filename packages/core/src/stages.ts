import { stageEnd, type Stage, type StageState } from './calc';
import type { LapseKind } from './api';

/** 24 этапа восстановления от часа до 15 лет. Описания на трёх языках лежат в текстах Mini App. */
export const STAGES: Stage[] = [
  { n: 1, unit: 'soat' }, { n: 2, unit: 'soat' }, { n: 4, unit: 'soat' }, { n: 8, unit: 'soat' }, { n: 12, unit: 'soat' },
  { n: 1, unit: 'kun' }, { n: 2, unit: 'kun' }, { n: 3, unit: 'kun' }, { n: 5, unit: 'kun' }, { n: 1, unit: 'hafta' },
  { n: 10, unit: 'kun' }, { n: 2, unit: 'hafta' }, { n: 3, unit: 'hafta' }, { n: 1, unit: 'oy' }, { n: 2, unit: 'oy' },
  { n: 3, unit: 'oy' }, { n: 6, unit: 'oy' }, { n: 9, unit: 'oy' }, { n: 1, unit: 'yil' }, { n: 2, unit: 'yil' },
  { n: 3, unit: 'yil' }, { n: 5, unit: 'yil' }, { n: 10, unit: 'yil' }, { n: 15, unit: 'yil' },
];

/** Ключ этапа для текстов: «1oy», «12soat». */
export const stageKey = (s: Stage) => `${s.n}${s.unit}`;

/**
 * Короткие этапы (от часа до трёх недель: никотин, угарный газ, ломка) после любой сигареты идут заново.
 * Длинные (от месяца: лёгкие, сердце, риски) от одной-двух сигарет не обнуляются и идут от первой даты отказа.
 */
export const isLongStage = (s: Stage) => s.unit === 'oy' || s.unit === 'yil';

/** Если «одна-две» случаются так часто, длинные этапы тоже начинаются заново: это уже не отдельные срывы. */
export const SLIP_LIMIT = { count: 3, days: 7 } as const;

const DAY = 86_400_000;

/**
 * С какого момента идут длинные этапы. Цепочка «одна-две» тянет за собой дату начала первой серии;
 * «снова курю» или слишком частые срывы цепочку рвут. null: длинные этапы идут от текущей серии.
 */
export const longStagesFrom = (lapses: { kind: LapseKind; at: Date; streakFrom: Date }[]): Date | null => {
  let anchor: Date | null = null;
  let slips: number[] = [];
  for (const l of [...lapses].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    if (l.kind === 'relapse') {
      anchor = null;
      slips = [];
      continue;
    }
    const at = l.at.getTime();
    slips = [...slips.filter((t) => t > at - SLIP_LIMIT.days * DAY), at];
    if (slips.length >= SLIP_LIMIT.count) {
      anchor = null;
      slips = [];
      continue;
    }
    anchor = anchor ?? l.streakFrom;
  }
  return anchor;
};

export type StageView = { stage: Stage; index: number; from: Date; end: Date; passed: boolean };

/** Все этапы с их точкой отсчёта и концом: короткие от текущей серии, длинные от longFrom (или тоже от неё). */
export const stageViews = (quitAt: Date, longFrom: Date | null, now: Date): StageView[] =>
  STAGES.map((stage, index) => {
    const from = isLongStage(stage) && longFrom ? longFrom : quitAt;
    const end = stageEnd(from, stage);
    return { stage, index, from, end, passed: end.getTime() <= now.getTime() };
  });

/** Текущий этап: ближайший по времени из непройденных. Доля пути считается от его собственной точки отсчёта. */
export const stageProgress = (quitAt: Date, longFrom: Date | null, now: Date): StageState & { views: StageView[] } => {
  const views = stageViews(quitAt, longFrom, now);
  const upcoming = views.filter((v) => !v.passed).sort((a, b) => a.end.getTime() - b.end.getTime());
  const cur = upcoming[0] ?? views[views.length - 1];
  const total = cur.end.getTime() - cur.from.getTime();
  const done = Math.max(0, Math.min(now.getTime() - cur.from.getTime(), total));
  return {
    index: cur.index,
    passed: views.filter((v) => v.passed).length,
    fraction: done / total,
    daysLeft: Math.max(0, Math.ceil((cur.end.getTime() - now.getTime()) / DAY)),
    end: cur.end,
    views,
  };
};
