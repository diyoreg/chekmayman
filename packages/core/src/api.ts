import type { Lang } from './lang';

// Типы и константы API, общие для Mini App и сервера. Схемы проверки лежат в schemas.ts.

export type HabitInput = { quitAt: string; perDay: number; packPrice: number; packSize: number; years: number };
export type OnboardingInput = { lang: Lang; consent: { health: true; transfer: true; adult: true }; habit: HabitInput };
export type ProfilePatch = { lang: Lang };

/** Что сервер отдаёт о пользователе. Имени и фото нет: мы их не храним. */
export type MeDTO = {
  user: { lang: Lang; createdAt: string } | null;
  habit: (Omit<HabitInput, 'quitAt'> & { quitAt: string }) | null;
};

/** Значения мастера по умолчанию: типичная пачка в Узбекистане на конец 2026 года. */
export const HABIT_DEFAULTS = { perDay: 20, packPrice: 20_000, packSize: 20, years: 5 } as const;
/** Никотин и смола на одну сигарету, мг: средние по рынку, человек их не вводит. */
export const PER_CIG = { nicotineMg: 0.8, tarMg: 10 } as const;
