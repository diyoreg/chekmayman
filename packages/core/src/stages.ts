import type { Stage } from './calc';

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
