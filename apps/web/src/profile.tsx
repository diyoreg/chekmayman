import { useState } from 'react';
import { CaretRight, ChatCircleText, Trash } from '@phosphor-icons/react';
import { LANGS, dayMonthText, fmt, timeText, type HabitUpdate } from '@chekmayman/core';
import { HabitFields, QuitFields, habitDraft, habitValid, quitAtOf, quitDraft } from './fields';
import { LANG_NAMES, useLang, useT } from './i18n';
import { CheckRow } from './onboarding';
import { deleteAll, getApp, saveHabit, saveLang, useApp, useNow } from './store';
import { BottomBar, Card, HeadLink, LargeTitle, PrimaryButton, Screen, SectionHead } from './ui';

const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));
const tg = () => (window as any).Telegram?.WebApp;

/** Подтверждение: нативный диалог Telegram, вне Telegram обычный confirm. */
const confirmAsync = (text: string) =>
  new Promise<boolean>((resolve) => {
    const w = tg();
    if (w?.showConfirm && w.platform && w.platform !== 'unknown') w.showConfirm(text, (ok: boolean) => resolve(ok));
    else resolve(window.confirm(text));
  });

/** Вопрос боту: Mini App закрывается, человек оказывается в чате с ботом. */
const askBot = () => tg()?.close?.();

const LinkRow = ({ children, onClick, icon, first }: { children: React.ReactNode; onClick: () => void; icon?: React.ReactNode; first?: boolean }) => (
  <button onClick={onClick} className="block w-full px-5 text-left active:bg-[var(--c-card-2)]">
    <span className={`flex min-h-14 items-center gap-3 py-3 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
      <span className="flex-1 text-[17px] font-semibold leading-[23px]">{children}</span>
      {icon ?? <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />}
    </span>
  </button>
);

const Row = ({ k, v, first }: { k: string; v: string; first?: boolean }) => (
  <div className={`flex min-h-[52px] items-center justify-between gap-3 py-3 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
    <span className="text-[17px] text-[var(--c-label2)]">{k}</span>
    <span className="text-right text-[17px] font-semibold">{v}</span>
  </div>
);

export const Profile = () => {
  const t = useT();
  const p = t.profile;
  const lang = useLang();
  const { habit, quitAt, reasons } = useApp();
  const now = useNow(60_000);
  const [error, setError] = useState(false);

  const pickLang = async (l: typeof lang) => {
    setError(false);
    try {
      await saveLang(l);
    } catch {
      setError(true);
    }
  };

  const remove = async () => {
    if (!(await confirmAsync(p.deleteConfirm))) return;
    try {
      await deleteAll();
    } catch {
      setError(true);
    }
  };

  return (
    <Screen title={p.title} tabbar={false}>
      <LargeTitle>{p.title}</LargeTitle>

      {habit && (
        <>
          <SectionHead first action={<HeadLink onClick={() => go('profile-edit')}>{p.edit}</HeadLink>}>{p.habit}</SectionHead>
          <Card className="px-5 py-1">
            <Row first k={!quitAt ? p.counter : quitAt.getTime() > now.getTime() ? p.plannedAt : p.quitAt} v={quitAt ? `${dayMonthText(quitAt, lang)}, ${timeText(quitAt)}` : p.paused} />
            <Row k={p.perDay} v={`${habit.perDay} ${t.units.ta}`} />
            <Row k={p.price} v={`${fmt(habit.packPrice)} ${t.units.som}`} />
            <Row k={p.pack} v={`${habit.packSize} ${t.units.ta}`} />
            <Row k={p.years} v={t.units.years(habit.years)} />
          </Card>
          {/* Свои причины для экрана тяги: сколько записано видно справа. */}
          <Card className="mt-3 py-1">
            <LinkRow first onClick={() => go('reasons')} icon={reasons.length ? <span className="flex items-center gap-2 text-[17px] text-[var(--c-label2)]">{reasons.length}<CaretRight size={18} weight="bold" aria-hidden /></span> : undefined}>
              {p.reasons}
            </LinkRow>
          </Card>
        </>
      )}

      <SectionHead>{p.lang}</SectionHead>
      <Card className="py-1">
        <div role="radiogroup" aria-label={p.lang}>
          {LANGS.map((l, i) => (
            <CheckRow key={l} role="radio" first={i === 0} on={lang === l} onClick={() => pickLang(l)}>
              <span lang={l}>{LANG_NAMES[l]}</span>
            </CheckRow>
          ))}
        </div>
      </Card>

      <SectionHead>{p.about}</SectionHead>
      <Card className="py-1">
        <LinkRow first onClick={() => go('privacy')}>{p.policy}</LinkRow>
        <LinkRow onClick={askBot} icon={<ChatCircleText size={22} weight="bold" aria-hidden />}>{p.ask}</LinkRow>
      </Card>
      <p className="mx-5 mt-3 text-[15px] leading-5 text-[var(--c-label2)]">{p.disclaimer}</p>

      {error && (
        <p role="alert" className="mx-5 mt-5 text-[15px] font-medium text-[var(--c-danger)]">
          {t.common.error}
        </p>
      )}

      <button onClick={remove} className="mx-4 mt-9 flex h-14 w-[calc(100%-32px)] items-center justify-center gap-2 rounded-full text-[17px] font-semibold text-[var(--c-danger)] active:bg-[var(--c-card)]">
        <Trash size={20} weight="bold" aria-hidden />
        {p.delete}
      </button>
    </Screen>
  );
};

/** Изменение вводных калькулятора и даты отказа. */
export const ProfileEdit = () => {
  const t = useT();
  const now = useNow(60_000);
  const app = getApp();
  const [habit, setHabit] = useState(habitDraft(app.habit));
  const [quit, setQuit] = useState(quitDraft(app.quitAt ?? now, now));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  // На паузе даты нет: здесь меняются только цифры, начать заново можно с главного.
  const paused = !app.quitAt;
  const min = app.streaks.lastAt ? new Date(app.streaks.lastAt) : null;
  const quitAt = paused ? null : quitAtOf(quit, now, min);

  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      await saveHabit({ ...(habit as Omit<HabitUpdate, 'quitAt'>), quitAt: quitAt ? quitAt.toISOString() : null });
      go('profile');
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Screen title={t.profile.editTitle} tabbar={false} bottom={92}>
      <h1 className="mx-5 mt-2 text-[32px] font-extrabold leading-9 tracking-[-0.02em]">{t.profile.editTitle}</h1>
      {!paused && (
        <div className="mt-7">
          <div className="mx-5 mb-2 text-[17px] font-medium">{t.onboarding.quitTitle}</div>
          <QuitFields value={quit} onChange={setQuit} now={now} allowNow={false} min={min} />
        </div>
      )}
      <div className="mt-7">
        <HabitFields value={habit} onChange={setHabit} />
      </div>
      {error && (
        <p role="alert" className="mx-5 mt-5 text-[15px] font-medium text-[var(--c-danger)]">
          {t.common.error}
        </p>
      )}
      <BottomBar>
        <PrimaryButton className="w-full" disabled={busy || !habitValid(habit) || (!paused && !quitAt)} onClick={save}>
          {t.common.save}
        </PrimaryButton>
      </BottomBar>
    </Screen>
  );
};

/** Политика конфиденциальности: черновик, юридическая вычитка до прода. */
export const Privacy = () => {
  const t = useT();
  return (
    <Screen title={t.privacy.title} tabbar={false}>
      <h1 className="mx-5 mt-2 text-[28px] font-extrabold leading-8 tracking-[-0.02em] [hyphens:auto]">{t.privacy.title}</h1>
      <Card className="mt-6 px-5 py-1">
        {t.privacy.sections.map((x, i) => (
          <div key={x.h} className={`py-4 ${i ? 'border-t-2 border-[var(--c-bg)]' : ''}`}>
            <h2 className="text-[15px] font-semibold text-[var(--c-label2)]">{x.h}</h2>
            <p className="mt-1 text-[17px] leading-[24px]">{x.t}</p>
          </div>
        ))}
      </Card>
      <Card className="mt-3 py-1">
        <LinkRow first onClick={askBot} icon={<ChatCircleText size={22} weight="bold" aria-hidden />}>{t.profile.ask}</LinkRow>
      </Card>
      <p className="mx-5 mt-5 text-[15px] leading-5 text-[var(--c-label2)]">{t.profile.disclaimer}</p>
    </Screen>
  );
};
