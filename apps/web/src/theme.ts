import { useSyncExternalStore } from 'react';

/*
 * Приложение всегда тёмное. Тема здесь: цвет приложения, один из трёх, выбирается в профиле.
 * pearl: белый перламутр (основная), blue: #5086c3, pink: #f8b9c1. У каждой свой перелив живой формы (form.ts)
 * и свои переменные в index.css.
 * Откуда берётся, по порядку: ?theme= (снимки и тесты), выбор человека с этого устройства (localStorage),
 * перламутр. Выбор ещё лежит в CloudStorage Telegram: store.ts при запуске подтягивает его с других устройств.
 * Тема лежит в <html data-theme>; ту же логику до первой отрисовки повторяет строчка в index.html.
 */

export const THEMES = ['pearl', 'blue', 'pink'] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme);

/** Фон страницы: в этот же цвет красятся шапка, фон и нижняя панель Telegram. */
export const BG = '#0b0b0d';

const tg = () => (window as any).Telegram?.WebApp;
const KEY = 'chekmayman:theme';
const forced = new URLSearchParams(location.search).get('theme');
/** ?theme= задаёт тему снимков и тестов: выбор с устройства её не перекрывает. */
export const THEME_FORCED = isTheme(forced);

const saved = (): Theme | null => {
  try {
    const v = localStorage.getItem(KEY);
    return isTheme(v) ? v : null;
  } catch {
    return null;
  }
};

let theme: Theme = THEME_FORCED ? (forced as Theme) : (saved() ?? 'pearl');
const listeners = new Set<() => void>();

const apply = () => {
  document.documentElement.dataset.theme = theme;
};

/** Вызывается один раз при запуске: тема на документ, шапка и панели Telegram в цвет фона. */
export const initTheme = () => {
  apply();
  const app = tg();
  app?.setHeaderColor?.(BG);
  app?.setBackgroundColor?.(BG);
  app?.setBottomBarColor?.(BG);
};

/** Сменить тему и запомнить на этом устройстве. В облако её пишет store.ts. */
export const setTheme = (next: Theme) => {
  if (next === theme) return;
  theme = next;
  apply();
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Приватный режим или запрет хранилища: тема действует до закрытия.
  }
  listeners.forEach((l) => l());
};

export const getTheme = () => theme;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => theme);
