import { useEffect, useState, type JSX } from 'react';
import { Article, Calc, Community, Health, Help, Home, Learn, Setup } from './screens';
import { AppTabbar, MockChrome, STATIC, type Script, type Tab } from './ui';
import { initTheme } from './theme';

type ScreenId = Tab | 'setup' | 'calc' | 'article';

const SCREENS: Record<ScreenId, { view: () => JSX.Element; tab?: Tab; back?: boolean; script?: Script }> = {
  home: { view: Home, tab: 'home' },
  setup: { view: Setup, back: true },
  calc: { view: Calc, tab: 'home', back: true, script: 'cyr' },
  help: { view: Help, back: true },
  health: { view: Health, tab: 'health' },
  community: { view: Community, tab: 'community' },
  learn: { view: Learn, tab: 'learn' },
  article: { view: Article, tab: 'learn', back: true },
};

const params = new URLSearchParams(location.search);
const tg = (window as any).Telegram?.WebApp;
const inTelegram = !!tg?.platform && tg.platform !== 'unknown';
// Нарисованные шапка и кнопки Telegram нужны только вне Telegram (снимки, браузер). ?mock=0 и ?mock=1 перекрывают.
const MOCK = params.get('mock') === '1' || (params.get('mock') !== '0' && !inTelegram);

// До первой отрисовки: от этих классов зависят отступы, по которым экраны меряют шапку.
document.documentElement.classList.toggle('mock', MOCK);
document.documentElement.classList.toggle('static', STATIC);

export default function App() {
  const [screen, setScreen] = useState<ScreenId>((params.get('screen') as ScreenId) || 'home');

  useEffect(() => {
    // Тема: шапка, фон и нижняя панель Telegram красятся в цвет приложения и следят за themeChanged.
    tg?.ready?.();
    initTheme();
    const onGo = (e: Event) => setScreen((e as CustomEvent).detail);
    window.addEventListener('go', onGo);
    return () => window.removeEventListener('go', onGo);
  }, []);

  useEffect(() => {
    scrollTo(0, 0);
  }, [screen]);

  const s = SCREENS[screen] ?? SCREENS.home;
  const View = s.view;
  return (
    <>
      <View key={screen} />
      {s.tab && <AppTabbar active={s.tab} onTab={(t) => setScreen(t)} script={s.script} />}
      {MOCK && <MockChrome back={s.back} />}
    </>
  );
}
