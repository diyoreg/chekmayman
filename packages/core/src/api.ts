import type { Lang } from './lang';

// Типы и константы API, общие для Mini App и сервера. Схемы проверки лежат в schemas.ts.

export type HabitInput = { quitAt: string; perDay: number; packPrice: number; packSize: number; years: number };
/**
 * PUT /habit. quitAt null: счётчик на паузе после возврата к курению. Поставить паузу так нельзя,
 * только сохранить её, меняя цифры; начать заново можно с любого момента после последнего срыва.
 */
export type HabitUpdate = Omit<HabitInput, 'quitAt'> & { quitAt: string | null };
export type OnboardingInput = { lang: Lang; consent: { health: true; transfer: true; adult: true }; habit: HabitInput };
export type ProfilePatch = { lang: Lang };

/** Срыв: одна-две сигареты (счётчик сразу идёт заново) или возврат к курению (счётчик на паузе). */
export type LapseKind = 'slip' | 'relapse';
export type LapseInput = { kind: LapseKind };

/** Прошлые серии без сигарет, закрытые срывами. Текущая серия считается от habit.quitAt. */
export type Streaks = {
  /** Сколько всего длились прошлые серии, мс. */
  pastMs: number;
  /** Самая длинная из прошлых серий, мс. */
  bestMs: number;
  /** Сколько было срывов. */
  count: number;
  /** Когда был последний срыв: раньше него новую дату отказа не поставить. */
  lastAt: string | null;
};

export const NO_STREAKS: Streaks = { pastMs: 0, bestMs: 0, count: 0, lastAt: null };

/** Что сервер отдаёт о пользователе. Имени и фото нет: мы их не храним. */
export type MeDTO = {
  user: { lang: Lang; createdAt: string } | null;
  habit: HabitUpdate | null;
  streaks: Streaks;
  /** Ссылка на чат сообщества, если он уже есть. */
  chatUrl?: string | null;
};

/** Значения мастера по умолчанию: типичная пачка в Узбекистане на конец 2026 года. */
export const HABIT_DEFAULTS = { perDay: 20, packPrice: 20_000, packSize: 20, years: 5 } as const;
/** Никотин и смола на одну сигарету, мг: средние по рынку, человек их не вводит. */
export const PER_CIG = { nicotineMg: 0.8, tarMg: 10 } as const;
/** Сколько минут после срыва его можно отменить, если нажали по ошибке. */
export const LAPSE_UNDO_MIN = 15;
