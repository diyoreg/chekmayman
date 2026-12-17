import { useSyncExternalStore } from 'react';

/*
 * Тема приложения. Откуда берётся, по порядку:
 * 1. ?theme=light|dark: для снимков и тестов;
 * 2. Telegram.WebApp.colorScheme и событие themeChanged, если приложение открыто в Telegram;
 * 3. prefers-color-scheme вне Telegram.
 * Тема лежит в <html data-theme>; ту же логику до первой отрисовки повторяет строчка в index.html.
 */

export type Theme = 'light' | 'dark';

/** Фон страницы: в этот же цвет красятся шапка, фон и нижняя панель Telegram. */
export const BG: Record<Theme, string> = { dark: '#0a0c0b', light: '#eef2ee' };

const tg = () => (window as any).Telegram?.WebApp;
/** Вне Telegram скрипт WebApp тоже есть, но платформа у него unknown и colorScheme ничего не значит. */
const inTelegram = () => !!tg()?.platform && tg().platform !== 'unknown';
const query = new URLSearchParams(location.search);
const forced = query.get('theme');
/** Для листа сравнения акцентов: ?accent=45d9a0 подменяет акцент тёмной темы. Обычно undefined. */
const accentParam = query.get('accent');
export const ACCENT = accentParam && /^[0-9a-f]{6}$/i.test(accentParam) ? `#${accentParam.toLowerCase()}` : undefined;
const system = matchMedia('(prefers-color-scheme: light)');

const read = (): Theme => {
  if (forced === 'light' || forced === 'dark') return forced;
  if (inTelegram()) return tg().colorScheme === 'light' ? 'light' : 'dark';
  return system.matches ? 'light' : 'dark';
};

let theme = read();
const listeners = new Set<() => void>();

/** Красит документ и окружение Telegram под тему. */
const apply = () => {
  const root = document.documentElement;
  root.dataset.theme = theme;
  if (ACCENT && theme === 'dark') root.style.setProperty('--c-accent', ACCENT);
  else root.style.removeProperty('--c-accent');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BG[theme]);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  const app = tg();
  app?.setHeaderColor?.(BG[theme]);
  app?.setBackgroundColor?.(BG[theme]);
  app?.setBottomBarColor?.(BG[theme]);
};

const update = () => {
  const next = read();
  if (next === theme) return;
  theme = next;
  apply();
  listeners.forEach((l) => l());
};

/** Вызывается один раз при запуске: применяет тему и подписывается на её смену. */
export const initTheme = () => {
  apply();
  tg()?.onEvent?.('themeChanged', update);
  system.addEventListener('change', update);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => theme);
