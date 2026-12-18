import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import { Calc, Health, Help, Home, Stages } from './screens';
import { Article, Learn } from './learn';
import { Community } from './community';
import { Onboarding } from './onboarding';
import { Privacy, Profile, ProfileEdit } from './profile';
import { Lapse, LapseDone, Reasons, Restart } from './lapse';
import { AppTabbar, MockChrome, Pebble, PrimaryButton, Screen, ToastView, useBackButton, type Tab } from './ui';
import { initTheme } from './theme';
import { useT } from './i18n';
import { hideToast, holdToast, start, useApp, useToast } from './store';

type ScreenId = Tab | 'calc' | 'article' | 'profile' | 'profile-edit' | 'privacy' | 'lapse' | 'lapse-done' | 'restart' | 'reasons' | 'stages';

/** Экраны: вкладка в нижней панели и куда ведёт «Назад» Telegram. */
/** parent: куда ведёт «Назад»; 'last-tab': последняя вкладка, 'previous': экран, с которого пришли. */
const SCREENS: Record<ScreenId, { view: () => JSX.Element; tab?: Tab; parent?: ScreenId | 'last-tab' | 'previous' }> = {
  home: { view: Home, tab: 'home' },
  calc: { view: Calc, tab: 'home', parent: 'home' },
  help: { view: Help, parent: 'last-tab' },
  health: { view: Health, tab: 'health' },
  stages: { view: Stages, tab: 'health', parent: 'health' },
  community: { view: Community, tab: 'community' },
  learn: { view: Learn, tab: 'learn' },
  // Статья открывается из Bilim и после срыва: «Назад» возвращает туда, откуда пришли.
  article: { view: Article, tab: 'learn', parent: 'previous' },
  profile: { view: Profile, parent: 'home' },
  'profile-edit': { view: ProfileEdit, parent: 'profile' },
  privacy: { view: Privacy, parent: 'profile' },
  lapse: { view: Lapse, parent: 'help' },
  'lapse-done': { view: LapseDone, parent: 'home' },
  restart: { view: Restart, parent: 'home' },
  // Причины открываются из профиля и с главного (подготовка к отказу): возвращаемся туда, откуда пришли.
  reasons: { view: Reasons, parent: 'previous' },
};

const params = new URLSearchParams(location.search);
const tg = (window as any).Telegram?.WebApp;
const inTelegram = !!tg?.platform && tg.platform !== 'unknown';
// Нарисованные шапка и кнопки Telegram нужны только вне Telegram (снимки, браузер). ?mock=0 и ?mock=1 перекрывают.
const MOCK = params.get('mock') === '1' || (params.get('mock') !== '0' && !inTelegram);
const STATIC_PARAM = params.has('static');

// До первой отрисовки: от этих классов зависят отступы, по которым экраны меряют шапку.
document.documentElement.classList.toggle('mock', MOCK);
document.documentElement.classList.toggle('static', STATIC_PARAM);

const Loading = () => {
  const t = useT();
  return (
    <main className="flex min-h-dvh items-center justify-center" aria-busy>
      <Pebble size={56} />
      <span className="sr-only">{t.common.loading}</span>
    </main>
  );
};

/** Технические работы: заглушка и «повторить». Включается командой /maintenance в боте. */
const Maintenance = () => {
  const t = useT();
  return (
    <Screen tabbar={false}>
      {MOCK && <MockChrome />}
      {/* Почти всегда «Повторить» во время работ не поможет: кнопка спокойная, главное здесь текст. */}
      <div role="status" className="mx-6 flex min-h-[60dvh] flex-col items-center justify-center text-center">
        <Pebble size={56} />
        <h1 className="mt-6 text-[20px] font-bold leading-7">{t.common.maintenanceTitle}</h1>
        <p className="mt-2 text-pretty text-[17px] leading-[23px] text-[var(--c-label2)]">{t.common.maintenanceText}</p>
        <PrimaryButton calm className="mt-8 w-full" onClick={start}>{t.common.retry}</PrimaryButton>
      </div>
    </Screen>
  );
};

const Failed = () => {
  const t = useT();
  return (
    <Screen tabbar={false}>
      {MOCK && <MockChrome />}
      <div className="mx-6 flex min-h-[60dvh] flex-col items-center justify-center text-center">
        <Pebble size={56} />
        <p role="alert" className="mt-6 text-[20px] font-semibold leading-7">{t.common.error}</p>
        <PrimaryButton className="mt-6 w-full" onClick={start}>{t.common.retry}</PrimaryButton>
      </div>
    </Screen>
  );
};

export default function App() {
  const { phase } = useApp();
  const toast = useToast();
  const t = useT();
  const [screen, setScreen] = useState<ScreenId>(() => {
    const p = params.get('screen') as ScreenId;
    return p in SCREENS ? p : 'home';
  });
  const [lastTab, setLastTab] = useState<Tab>('home');
  const previous = useRef<ScreenId>('home');
  const current = useRef<ScreenId>(screen);
  if (current.current !== screen) {
    previous.current = current.current;
    current.current = screen;
  }

  useEffect(() => {
    // Цвет приложения на документ, шапка и панели Telegram в цвет фона.
    tg?.ready?.();
    tg?.expand?.();
    initTheme();
    start();
    // go('back'): на экран, с которого пришли.
    const onGo = (e: Event) => {
      const to = (e as CustomEvent).detail;
      setScreen(to === 'back' ? previous.current : to);
    };
    window.addEventListener('go', onGo);
    // Пункт «Настройки» в меню Telegram ведёт в профиль.
    const toProfile = () => setScreen('profile');
    tg?.SettingsButton?.onClick?.(toProfile);
    tg?.SettingsButton?.show?.();
    return () => {
      window.removeEventListener('go', onGo);
      tg?.SettingsButton?.offClick?.(toProfile);
    };
  }, []);

  useEffect(() => {
    scrollTo(0, 0);
    const tab = SCREENS[screen]?.tab;
    if (tab) setLastTab(tab);
  }, [screen]);

  // После удаления данных и нового первого запуска человек попадает на главный экран.
  useEffect(() => {
    if (phase === 'onboarding') setScreen('home');
  }, [phase]);

  const s = SCREENS[screen] ?? SCREENS.home;
  const parent = s.parent === 'last-tab' ? lastTab : s.parent === 'previous' ? previous.current : s.parent;
  const back = useCallback(() => parent && setScreen(parent), [parent]);
  useBackButton(phase === 'app' && parent ? back : null);

  if (phase === 'loading') return <Loading />;
  if (phase === 'error') return <Failed />;
  if (phase === 'maintenance') return <Maintenance />;
  if (phase === 'onboarding')
    return (
      <>
        <Onboarding />
        {MOCK && <MockChrome back />}
      </>
    );

  const View = s.view;
  return (
    <>
      <View key={screen} />
      {s.tab && <AppTabbar active={s.tab} onTab={(t) => setScreen(t)} />}
      {toast && (
        <ToastView
          key={toast.id}
          text={toast.text}
          aboveTabbar={!!s.tab}
          onHold={holdToast}
          undo={toast.undo && { label: t.common.undo, run: () => (toast.undo!(), hideToast()) }}
        />
      )}
      {MOCK && <MockChrome back={!!s.parent} />}
    </>
  );
}
