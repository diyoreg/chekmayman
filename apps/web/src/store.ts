import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_TZ, NO_STREAKS, PER_CIG, isLang, isTimeZone, langFromTelegram, type AuthDTO, type Habit, type HabitUpdate, type Lang, type LapseKind, type MeDTO, type OnboardingInput, type ProfilePatch, type Streaks } from '@chekmayman/core';
import { HABIT, NOW, PLANNED_AT, QUIT_AT, demoStreaks } from './data';
import { setLang } from './i18n';
import { MAX_REASONS, REASONS_KEY, REASON_LEN, addCraving, cloudStore, cravingKey, parseCravings, parseReasons, removeCraving } from './cloud';
import { THEME_FORCED, isTheme, setTheme, type Theme } from './theme';
import { ARTICLE_IDS, isArticleId, type ArticleId } from './articles';

/*
 * Состояние приложения. Два режима:
 * - live: открыто в Telegram (есть initData). Вход на сервере, данные из базы, время настоящее.
 * - demo: вне Telegram или ?demo=1. Данные демо-пользователя и замороженное время: так снимки и тесты
 *   экранов не зависят от сервера и часов. ?lang= задаёт язык, ?onboarding=1 открывает первый запуск.
 */

export type Phase = 'loading' | 'error' | 'maintenance' | 'onboarding' | 'app';
/** Настройки бота: поздравления с этапами и время вечернего вопроса (null: выключен). */
export type Notify = { notifyStages: boolean; checkinAt: string | null };
/**
 * quitAt: начало текущей серии без сигарет; null в фазе app означает паузу (человек снова курит).
 * streaks: прошлые серии, закрытые срывами. cravings: сколько раз человек переждал тягу (из облака Telegram).
 */
export type State = {
  phase: Phase;
  mode: 'demo' | 'live';
  habit: Habit | null;
  quitAt: Date | null;
  streaks: Streaks;
  cravings: number;
  reasons: string[];
  chatUrl: string | null;
  botUsername: string | null;
  /** Username для связи (без @), если задан на сервере. */
  support: string | null;
  notify: Notify;
  /** Срыв, только что записанный в этой сессии: для экрана после срыва и отмены по ошибке. */
  lapse: { kind: LapseKind } | null;
  /** Открытая статья Bilim и прочитанные (до конца) статьи; прочитанные лежат в облаке Telegram. */
  article: ArticleId;
  read: ArticleId[];
};

const params = new URLSearchParams(location.search);
const tg = () => (window as any).Telegram?.WebApp;
const initData: string = tg()?.initData ?? '';
export const MODE: State['mode'] = initData && params.get('demo') !== '1' ? 'live' : 'demo';

// Демо: ?paused=1 снова курит, ?history=1 с прошлыми срывами, ?kind=relapse для экрана после срыва.
const demoPaused = params.get('paused') === '1';
const NOTIFY_DEFAULT: Notify = { notifyStages: true, checkinAt: null };
const demoArticle = params.get('article');
const base = { streaks: NO_STREAKS, cravings: 0, reasons: [], chatUrl: null, botUsername: null, support: null, notify: NOTIFY_DEFAULT, lapse: null, article: 'trap' as ArticleId, read: [] as ArticleId[] };

/** Прочитанные статьи: id через запятую, неизвестные отбрасываются. */
function parseRead(v: string | undefined | null): ArticleId[] {
  return ARTICLE_IDS.filter((id) => (v ?? '').split(',').includes(id));
}

/** Часовой пояс устройства: по нему бот поздравляет днём и спрашивает вечером вовремя. */
export const deviceTz = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isTimeZone(tz) ? tz : DEFAULT_TZ;
};
let state: State =
  MODE === 'demo'
    ? {
        ...base,
        phase: params.get('maintenance') === '1' ? 'maintenance' : params.get('onboarding') === '1' ? 'onboarding' : 'app',
        mode: 'demo',
        habit: HABIT,
        // ?fresh=1: новая серия три минуты назад, сразу после срыва.
        quitAt: demoPaused ? null : params.get('planned') === '1' ? PLANNED_AT : params.get('fresh') === '1' ? new Date(NOW.getTime() - 180_000) : QUIT_AT,
        streaks: demoPaused || params.get('history') === '1' ? demoStreaks : NO_STREAKS,
        cravings: Number(params.get('cravings') ?? 0),
        // ?chat=0: чата сообщества ещё нет.
        chatUrl: params.get('chat') === '0' ? null : 'https://t.me/',
        botUsername: 'chekmaymanbot',
        support: 'chekmayman_help',
        // ?checkin=1: вечерний вопрос включён (снимки профиля).
        notify: { notifyStages: true, checkinAt: params.get('checkin') === '1' ? '21:00' : null },
        lapse: { kind: params.get('kind') === 'relapse' ? 'relapse' : 'slip' },
        // ?article=harm: какая статья открыта; ?read=trap,harm: прочитанные (по умолчанию «одна сигарета»).
        article: isArticleId(demoArticle) ? demoArticle : 'trap',
        read: parseRead(params.get('read') ?? 'trap'),
      }
    : { ...base, phase: 'loading', mode: 'live', habit: null, quitAt: null };
const subs = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));
export const useApp = () => useSyncExternalStore(subscribe, () => state);
export const getApp = () => state;

// Язык до ответа сервера: из ?lang= (демо и снимки) или из языка Telegram.
const tgLang = tg()?.initDataUnsafe?.user?.language_code as string | undefined;
setLang(isLang(params.get('lang')) ? (params.get('lang') as Lang) : langFromTelegram(tgLang));

// ---------- API ----------

let token = '';

const request = async (method: string, path: string, body?: unknown, retry = true): Promise<any> => {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  // Токен сессии живёт 12 часов: если истёк, входим заново по initData и повторяем запрос один раз.
  if (res.status === 401 && retry && path !== '/auth') {
    await auth();
    return request(method, path, body, false);
  }
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status}`);
  return res.status === 204 ? null : res.json();
};

const apply = (me: MeDTO) => {
  if (me.user) {
    setLang(me.user.lang);
    set({ notify: { notifyStages: me.user.notifyStages ?? true, checkinAt: me.user.checkinAt ?? null } });
  }
  const h = me.habit;
  const streaks = me.streaks ?? NO_STREAKS;
  set(
    h
      ? { phase: 'app', habit: { perDay: h.perDay, packPrice: h.packPrice, packSize: h.packSize, years: h.years, ...PER_CIG }, quitAt: h.quitAt ? new Date(h.quitAt) : null, streaks }
      : { phase: 'onboarding', habit: null, quitAt: null, streaks },
  );
};

const auth = async () => {
  const me: AuthDTO & { diag?: boolean } = await request('POST', '/auth', { initData }, false);
  token = me.token;
  set({ chatUrl: me.chatUrl ?? null, botUsername: me.botUsername ?? null, support: me.support ?? null });
  if (me.diag) setTimeout(sendDiag, 4000);
  return me;
};

/** Первый вход при открытии Mini App. */
export const start = async () => {
  if (MODE === 'demo') return;
  set({ phase: 'loading' });
  try {
    const me = await auth();
    if (me.maintenance) return set({ phase: 'maintenance' });
    apply(me);
    // Сменил часовой пояс (переехал, путешествует): тихо поправляем, чтобы бот писал вовремя.
    if (me.user && me.user.tz !== deviceTz()) request('PATCH', '/me', { tz: deviceTz() }).catch(() => {});
  } catch {
    set({ phase: 'error' });
    return;
  }
  loadCloud();
};

const demoHabit = (h: HabitUpdate): Pick<State, 'habit' | 'quitAt'> => ({
  habit: { perDay: h.perDay, packPrice: h.packPrice, packSize: h.packSize, years: h.years, ...PER_CIG },
  quitAt: h.quitAt ? new Date(h.quitAt) : null,
});

export const completeOnboarding = async (input: OnboardingInput) => {
  setLang(input.lang);
  if (MODE === 'demo') return set({ phase: 'app', ...demoHabit(input.habit) });
  apply(await request('POST', '/onboarding', { ...input, tz: deviceTz() }));
};

/** Настройки бота. Сразу на экране; если сервер не принял, возвращаем как было. */
export const saveNotify = async (patch: Partial<Notify>) => {
  const was = state.notify;
  set({ notify: { ...was, ...patch } });
  if (MODE === 'demo') return;
  try {
    apply(await request('PATCH', '/me', patch satisfies ProfilePatch));
  } catch (e) {
    set({ notify: was });
    throw e;
  }
};

/**
 * Разрешение боту писать первым. Обычно оно уже есть (человек нажимал /start), но если открыл
 * Mini App по ссылке, Telegram спросит один раз. Вне Telegram считаем, что можно.
 */
export const askWriteAccess = () =>
  new Promise<boolean>((resolve) => {
    const w = tg();
    if (!w?.requestWriteAccess || w.initDataUnsafe?.user?.allows_write_to_pm !== false) return resolve(true);
    w.requestWriteAccess((ok: boolean) => resolve(ok));
  });

/** Вводные и дата отказа. quitAt null: оставить паузу. С датой после паузы: начать заново. */
export const saveHabit = async (h: HabitUpdate) => {
  if (MODE === 'demo') return set(demoHabit(h));
  apply(await request('PUT', '/habit', h));
};

export const saveLang = async (lang: Lang) => {
  setLang(lang);
  if (MODE === 'live') await request('PATCH', '/me', { lang });
};

// ---------- Срыв ----------

/** Срыв: прошлая серия уходит в историю, счётчик заново (slip) или на паузу (relapse). */
// Демо: состояние до срыва, чтобы «Отменить» вернуло его целиком.
let beforeLapse: Pick<State, 'quitAt' | 'streaks'> | null = null;

export const reportLapse = async (kind: LapseKind) => {
  if (MODE === 'live') apply(await request('POST', '/lapse', { kind }));
  else {
    const now = NOW;
    beforeLapse = { quitAt: state.quitAt, streaks: state.streaks };
    const cur = state.quitAt ? Math.max(0, now.getTime() - state.quitAt.getTime()) : 0;
    const s = state.streaks;
    // Как на сервере, но без порога частых срывов: демо его не показывает.
    const longFrom = kind === 'slip' ? (s.longFrom ?? state.quitAt?.toISOString() ?? null) : null;
    set({ streaks: { pastMs: s.pastMs + cur, bestMs: Math.max(s.bestMs, cur), count: s.count + 1, lastAt: now.toISOString(), longFrom }, quitAt: kind === 'slip' ? now : null });
  }
  set({ lapse: { kind } });
  // Мягкий толчок, а не вибрация ошибки: срыв не провинность.
  tg()?.HapticFeedback?.impactOccurred?.('soft');
};

/** Отмена срыва, нажатого по ошибке. Сервер принимает её в первые 15 минут. */
export const undoLapse = async () => {
  if (MODE === 'live') apply(await request('DELETE', '/lapse'));
  else set(beforeLapse ?? { quitAt: QUIT_AT, streaks: NO_STREAKS });
  set({ lapse: null });
};

// ---------- Облако Telegram: причины, записи о тяге, цвет приложения ----------

const cloud = cloudStore(MODE === 'demo');

const THEME_KEY = 'theme';
const READ_KEY = 'read';
const ours = (k: string) => k === REASONS_KEY || k === THEME_KEY || k === READ_KEY || k.startsWith('cr_');

/** Причины, счёт тяги и цвет приложения подгружаются после входа и экран не держат: без них всё работает. */
const loadCloud = async () => {
  try {
    const keys = await cloud.keys();
    const v = await cloud.get(keys.filter(ours));
    set({
      reasons: parseReasons(v[REASONS_KEY]),
      cravings: parseCravings(Object.entries(v).filter(([k]) => k.startsWith('cr_')).map(([, x]) => x)).length,
      read: parseRead(v[READ_KEY]),
    });
    // Цвет, выбранный на другом устройстве.
    if (!THEME_FORCED && isTheme(v[THEME_KEY])) setTheme(v[THEME_KEY]);
  } catch {
    // Облако недоступно: экран тяги покажет общие причины.
  }
};

/** Тяга прошла: запись в облако. Возвращает отмену. */
export const recordCraving = async (): Promise<() => Promise<void>> => {
  const at = MODE === 'demo' ? NOW : new Date();
  const key = cravingKey(at);
  set({ cravings: state.cravings + 1 });
  haptic('success');
  try {
    const cur = (await cloud.get([key]))[key] ?? '';
    await cloud.set(key, addCraving(cur, at));
  } catch {
    // Не записалось в облако: счёт на экране остаётся до следующего открытия.
  }
  return async () => {
    set({ cravings: Math.max(0, state.cravings - 1) });
    try {
      const cur = (await cloud.get([key]))[key] ?? '';
      await cloud.set(key, removeCraving(cur, at));
    } catch {
      // ignore
    }
  };
};

export const saveReasons = async (list: string[]) => {
  const reasons = list.map((r) => r.trim().slice(0, REASON_LEN)).filter(Boolean).slice(0, MAX_REASONS);
  await cloud.set(REASONS_KEY, JSON.stringify(reasons));
  set({ reasons });
};

// ---------- Bilim ----------

/** Открыть статью: экран статьи показывает ту, что в состоянии. */
export const openArticle = (id: ArticleId) => {
  set({ article: id });
  window.dispatchEvent(new CustomEvent('go', { detail: 'article' }));
};

/** Статья дочитана до конца: отметка в облаке Telegram, в списке Bilim появится галочка. */
export const markRead = (id: ArticleId) => {
  if (state.read.includes(id)) return;
  const read = ARTICLE_IDS.filter((x) => x === id || state.read.includes(x));
  set({ read });
  cloud.set(READ_KEY, read.join(',')).catch(() => {
    // Облако недоступно: отметка живёт до закрытия.
  });
};

/** Поделиться: окно выбора чата Telegram со ссылкой на бота и текстом. */
export const shareBot = (text: string) => {
  const link = state.botUsername ? `https://t.me/${state.botUsername}` : location.origin;
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
  if (tg()?.openTelegramLink) tg().openTelegramLink(url);
  else window.open(url, '_blank');
};

/** Внешняя ссылка (источники статей): во встроенном браузере Telegram, вне Telegram в новой вкладке. */
export const openExternal = (url: string) => {
  if (tg()?.openLink) tg().openLink(url);
  else window.open(url, '_blank', 'noopener');
};

/** Ссылка t.me (чат сообщества): внутри Telegram, без браузера. */
export const openTelegram = (url: string) => {
  if (tg()?.openTelegramLink) tg().openTelegramLink(url);
  else window.open(url, '_blank', 'noopener');
};

/** Цвет приложения: сразу на экран и на это устройство, в облако для других устройств. */
export const saveTheme = (theme: Theme) => {
  setTheme(theme);
  tg()?.HapticFeedback?.selectionChanged?.();
  cloud.set(THEME_KEY, theme).catch(() => {
    // Облако недоступно: цвет остаётся на этом устройстве.
  });
};

const haptic = (type: 'success') => tg()?.HapticFeedback?.notificationOccurred?.(type);

// ---------- Всплывающее сообщение с отменой ----------

export type Toast = { text: string; undo?: () => void; id: number };
let toast: Toast | null = null;
const toastSubs = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export const showToast = (text: string, undo?: () => void) => {
  toast = { text, undo, id: Date.now() };
  toastSubs.forEach((f) => f());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 8000);
};
/** Пока палец на сообщении, оно не уходит; после отпускания ещё 4 секунды. */
export const holdToast = (held: boolean) => {
  clearTimeout(toastTimer);
  if (!held && toast) toastTimer = setTimeout(hideToast, 4000);
};
export const hideToast = () => {
  toast = null;
  toastSubs.forEach((f) => f());
};
export const useToast = () => useSyncExternalStore((f) => (toastSubs.add(f), () => toastSubs.delete(f)), () => toast);

/** Удалить все данные и вернуться к первому запуску: сервер и облако Telegram. */
export const deleteAll = async () => {
  if (MODE === 'live') await request('DELETE', '/me');
  try {
    const keys = await cloud.keys();
    await cloud.remove(keys.filter(ours));
  } catch {
    // Облако недоступно: на сервере данных уже нет, записи в облаке Telegram удалятся при следующем удалении.
  }
  set({ phase: 'onboarding', habit: null, quitAt: null, streaks: NO_STREAKS, cravings: 0, reasons: [], read: [], lapse: null });
};

// ---------- Диагностика (только тестовая среда) ----------

/** Что умеет WebView: WebGL, «уменьшить движение», слабое устройство, сколько кадров нарисовала форма за 3 с. */
const sendDiag = async () => {
  const { WEBGL, LOW } = await import('./ui');
  const w = window as any;
  w.__draws = 0;
  for (const C of [w.WebGLRenderingContext, w.WebGL2RenderingContext].filter(Boolean)) {
    const draw = C.prototype.drawArrays;
    C.prototype.drawArrays = function (...a: unknown[]) {
      w.__draws++;
      return draw.apply(this, a);
    };
  }
  await new Promise((r) => setTimeout(r, 3000));
  const gl1 = (() => {
    try {
      return !!document.createElement('canvas').getContext('webgl');
    } catch {
      return false;
    }
  })();
  const orb = document.querySelector('[data-orb]');
  const info = {
    ua: navigator.userAgent,
    platform: tg()?.platform,
    version: tg()?.version,
    webgl2: WEBGL,
    webgl1: gl1,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    low: LOW,
    cores: navigator.hardwareConcurrency,
    memory: (navigator as any).deviceMemory,
    dpr: devicePixelRatio,
    viewport: [innerWidth, innerHeight],
    hidden: document.hidden,
    orb: orb ? { still: orb.getAttribute('data-still'), canvas: !!orb.querySelector('canvas'), fallback: !!orb.querySelector('.form-fallback') } : null,
    draws3s: w.__draws,
  };
  request('POST', '/diag', info).catch(() => {});
};

// ---------- Время ----------

/** Текущее время: в демо замороженное, в Telegram тикает с заданным шагом. */
export const useNow = (stepMs = 1000) => {
  const [now, setNow] = useState(() => (MODE === 'demo' ? NOW : new Date()));
  useEffect(() => {
    if (MODE === 'demo') return;
    const id = setInterval(() => setNow(new Date()), stepMs);
    return () => clearInterval(id);
  }, [stepMs]);
  return now;
};
