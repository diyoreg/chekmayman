import { useEffect, useState, useSyncExternalStore } from 'react';
import { PER_CIG, isLang, langFromTelegram, type Habit, type HabitInput, type Lang, type MeDTO, type OnboardingInput } from '@chekmayman/core';
import { HABIT, NOW, QUIT_AT } from './data';
import { setLang } from './i18n';

/*
 * Состояние приложения. Два режима:
 * - live: открыто в Telegram (есть initData). Вход на сервере, данные из базы, время настоящее.
 * - demo: вне Telegram или ?demo=1. Данные демо-пользователя и замороженное время: так снимки и тесты
 *   экранов не зависят от сервера и часов. ?lang= задаёт язык, ?onboarding=1 открывает первый запуск.
 */

export type Phase = 'loading' | 'error' | 'onboarding' | 'app';
export type State = { phase: Phase; mode: 'demo' | 'live'; habit: Habit | null; quitAt: Date | null };

const params = new URLSearchParams(location.search);
const tg = () => (window as any).Telegram?.WebApp;
const initData: string = tg()?.initData ?? '';
export const MODE: State['mode'] = initData && params.get('demo') !== '1' ? 'live' : 'demo';

let state: State =
  MODE === 'demo'
    ? { phase: params.get('onboarding') === '1' ? 'onboarding' : 'app', mode: 'demo', habit: HABIT, quitAt: QUIT_AT }
    : { phase: 'loading', mode: 'live', habit: null, quitAt: null };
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
  if (me.user) setLang(me.user.lang);
  const h = me.habit;
  set(
    h
      ? { phase: 'app', habit: { perDay: h.perDay, packPrice: h.packPrice, packSize: h.packSize, years: h.years, ...PER_CIG }, quitAt: new Date(h.quitAt) }
      : { phase: 'onboarding', habit: null, quitAt: null },
  );
};

const auth = async () => {
  const me = await request('POST', '/auth', { initData }, false);
  token = me.token;
  if (me.diag) setTimeout(sendDiag, 4000);
  return me as MeDTO;
};

/** Первый вход при открытии Mini App. */
export const start = async () => {
  if (MODE === 'demo') return;
  set({ phase: 'loading' });
  try {
    apply(await auth());
  } catch {
    set({ phase: 'error' });
  }
};

const demoHabit = (h: HabitInput): Pick<State, 'habit' | 'quitAt'> => ({
  habit: { perDay: h.perDay, packPrice: h.packPrice, packSize: h.packSize, years: h.years, ...PER_CIG },
  quitAt: new Date(h.quitAt),
});

export const completeOnboarding = async (input: OnboardingInput) => {
  setLang(input.lang);
  if (MODE === 'demo') return set({ phase: 'app', ...demoHabit(input.habit) });
  apply(await request('POST', '/onboarding', input));
};

export const saveHabit = async (h: HabitInput) => {
  if (MODE === 'demo') return set(demoHabit(h));
  apply(await request('PUT', '/habit', h));
};

export const saveLang = async (lang: Lang) => {
  setLang(lang);
  if (MODE === 'live') await request('PATCH', '/me', { lang });
};

/** Удалить все данные и вернуться к первому запуску. */
export const deleteAll = async () => {
  if (MODE === 'live') await request('DELETE', '/me');
  set({ phase: 'onboarding', habit: null, quitAt: null });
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
