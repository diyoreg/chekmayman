import { z } from 'zod';
import { LANGS } from './lang';
import { PLAN_MAX_DAYS, isTimeZone } from './api';
import type * as Api from './api';

// Схемы запросов API для проверки на сервере. Отдельный вход @chekmayman/core/schemas, чтобы zod
// не попадал в сборку Mini App.

/** Самая ранняя допустимая дата отказа: 20 лет назад. Самая поздняя: запланированный отказ через PLAN_MAX_DAYS. */
const MAX_PAST_MS = 20 * 365.25 * 86_400_000;
/** Небольшой запас на расхождение часов телефона и сервера. */
const CLOCK_SKEW_MS = 5 * 60_000;

export const HabitInput = z.object({
  quitAt: z.iso.datetime({ offset: true }).refine((s) => {
    const t = Date.parse(s);
    return t <= Date.now() + PLAN_MAX_DAYS * 86_400_000 + CLOCK_SKEW_MS && t >= Date.now() - MAX_PAST_MS;
  }, 'quitAt вне допустимого диапазона'),
  perDay: z.int().min(1).max(100),
  packPrice: z.int().min(1000).max(1_000_000),
  packSize: z.int().min(1).max(50),
  years: z.number().min(0).max(70).multipleOf(0.5),
});

export const HabitUpdate = HabitInput.extend({ quitAt: HabitInput.shape.quitAt.nullable() });

export const OnboardingInput = z.object({
  lang: z.enum(LANGS),
  /** Три отдельных согласия: обработка данных о здоровье, передача за рубеж (сервер в ЕС), возраст 18+. */
  consent: z.object({ health: z.literal(true), transfer: z.literal(true), adult: z.literal(true) }),
  habit: HabitInput,
  tz: z.string().refine(isTimeZone).optional(),
});

export const ProfilePatch = z
  .object({
    lang: z.enum(LANGS).optional(),
    tz: z.string().refine(isTimeZone).optional(),
    notifyStages: z.boolean().optional(),
    checkinAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  })
  .refine((p) => Object.values(p).some((v) => v !== undefined), 'пустое изменение');

export const LapseInput = z.object({ kind: z.enum(['slip', 'relapse']) });


// Типы в api.ts (их видит Mini App) должны совпадать со схемами: иначе проверка типов падает здесь.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
export const _typesMatch: [
  Same<z.infer<typeof HabitInput>, Api.HabitInput>,
  Same<z.infer<typeof HabitUpdate>, Api.HabitUpdate>,
  Same<z.infer<typeof OnboardingInput>, Api.OnboardingInput>,
  Same<z.infer<typeof ProfilePatch>, Api.ProfilePatch>,
  Same<z.infer<typeof LapseInput>, Api.LapseInput>,
] = [true, true, true, true, true];
