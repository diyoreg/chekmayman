import type { Lang } from './lang';

// Типы и константы API, общие для Mini App и сервера. Схемы проверки лежат в schemas.ts.

/** quitAt в будущем (до PLAN_MAX_DAYS): отказ запланирован, счётчик ждёт этого момента. */
export type HabitInput = { quitAt: string; perDay: number; packPrice: number; packSize: number; years: number };
/**
 * PUT /habit. quitAt null: счётчик на паузе после возврата к курению. Поставить паузу так нельзя,
 * только сохранить её, меняя цифры; начать заново можно с любого момента после последнего срыва.
 */
export type HabitUpdate = Omit<HabitInput, 'quitAt'> & { quitAt: string | null };
/** tz: часовой пояс устройства (IANA), по нему бот поздравляет днём и задаёт вечерний вопрос вовремя. */
export type OnboardingInput = { lang: Lang; consent: { health: true; transfer: true; adult: true }; habit: HabitInput; tz?: string };
/** Профиль меняется по частям: язык, часовой пояс, поздравления с этапами, время вечерней проверки (null: выключена). */
export type ProfilePatch = { lang?: Lang; tz?: string; notifyStages?: boolean; checkinAt?: string | null };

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
  /** С какого момента идут длинные этапы (от месяца), если их не обнулили срывы; null: от текущей серии. */
  longFrom: string | null;
};

export const NO_STREAKS: Streaks = { pastMs: 0, bestMs: 0, count: 0, lastAt: null, longFrom: null };

/** Что сервер отдаёт о пользователе. Имени и фото нет: мы их не храним. */
export type MeDTO = {
  user: { lang: Lang; createdAt: string; tz: string; notifyStages: boolean; checkinAt: string | null } | null;
  habit: HabitUpdate | null;
  streaks: Streaks;
  /** Ссылка на чат сообщества, если он уже есть. */
  chatUrl?: string | null;
};

/** Ответ на вход: профиль, токен сессии и то, что нужно Mini App от окружения. */
export type AuthDTO = MeDTO & {
  token: string;
  chatUrl: string | null;
  /** Имя бота для ссылок «поделиться». */
  botUsername: string | null;
  /** Технические работы: Mini App показывает заглушку. */
  maintenance?: boolean;
  /** Username для связи без @ (SUPPORT_USERNAME): в политике конфиденциальности. */
  support?: string | null;
};

/** Время вечерней проверки по умолчанию, когда её включают. */
export const CHECKIN_DEFAULT = '21:00';
export const DEFAULT_TZ = 'Asia/Tashkent';

/** Есть ли такой часовой пояс (IANA) в этом рантайме. */
export const isTimeZone = (tz: unknown): tz is string => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Значения мастера по умолчанию: типичная пачка в Узбекистане на конец 2026 года. */
export const HABIT_DEFAULTS = { perDay: 20, packPrice: 20_000, packSize: 20, years: 5 } as const;
/** Никотин и смола на одну сигарету, мг: средние по рынку, человек их не вводит. */
export const PER_CIG = { nicotineMg: 0.8, tarMg: 10 } as const;
/** На сколько дней вперёд можно запланировать отказ. */
export const PLAN_MAX_DAYS = 30;
/** Сколько минут после срыва его можно отменить, если нажали по ошибке. */
export const LAPSE_UNDO_MIN = 15;
