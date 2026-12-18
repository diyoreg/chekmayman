import { useEffect, useState } from 'react';
import { CaretRight, Trash } from '@phosphor-icons/react';
import { CHECKIN_DEFAULT, LANGS, dayMonthText, fmt, timeText, type HabitUpdate } from '@chekmayman/core';
import { HabitFields, QuitFields, habitDraft, habitValid, quitAtOf, quitDraft } from './fields';
import { LANG_NAMES, useLang, useT } from './i18n';
import { CheckRow } from './onboarding';
import { askWriteAccess, deleteAll, getApp, openTelegram, saveHabit, saveLang, saveNotify, saveTheme, useApp, useNow, type Notify } from './store';
import { THEMES, useTheme } from './theme';
import { typo } from './typo';
import { BottomBar, Card, DetailTitle, HeadLink, LargeTitle, PrimaryButton, Screen, SectionHead, ToggleRow } from './ui';

const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));
const tg = () => (window as any).Telegram?.WebApp;

/** Подтверждение: нативный диалог Telegram, вне Telegram обычный confirm. */
const confirmAsync = (text: string) =>
  new Promise<boolean>((resolve) => {
    const w = tg();
    if (w?.showConfirm && w.platform && w.platform !== 'unknown') w.showConfirm(text, (ok: boolean) => resolve(ok));
    else resolve(window.confirm(text));
  });


const LinkRow = ({ children, onClick, icon, first }: { children: React.ReactNode; onClick: () => void; icon?: React.ReactNode; first?: boolean }) => (
  <button data-row onClick={onClick} className="block w-full px-5 text-left active:bg-[var(--c-card-2)]">
    <span className={`flex min-h-14 items-center gap-3 py-3 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
      <span className="flex-1 text-[17px] font-semibold leading-[23px]">{children}</span>
      {icon ?? <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />}
    </span>
  </button>
);

/**
 * Время вечернего вопроса. Колесо iPhone и поле Chrome шлют изменения на каждый шаг, поэтому
 * сохраняем, когда значение постоит 700 мс или поле потеряет фокус.
 */
const TimeRow = ({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) => {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const ok = /^\d\d:\d\d$/.test(v) && v !== value;
  useEffect(() => {
    if (!ok) return;
    const id = setTimeout(() => onSave(v), 700);
    return () => clearTimeout(id);
  }, [v, value]);
  return (
    <label className="mx-5 flex min-h-14 items-center justify-between gap-3 border-t-2 border-[var(--c-bg)] py-2">
      <span className="text-[17px] text-[var(--c-label2)]">{label}</span>
      <input
        type="time"
        aria-label={label}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => ok && onSave(v)}
        className="h-11 min-w-0 rounded-full bg-[var(--c-fill)] px-4 text-[17px] font-bold text-[var(--c-label)] outline-none focus:ring-2 focus:ring-[var(--c-accent)]"
      />
    </label>
  );
};

/** Цвет приложения: три перламутровых круга, выбранный обведён, подпись под ним жирнее. */
const ThemePicker = () => {
  const p = useT().profile;
  const current = useTheme();
  return (
    <div role="radiogroup" aria-label={p.theme} className="flex justify-around px-3 py-4">
      {THEMES.map((th) => {
        const on = th === current;
        return (
          <button key={th} role="radio" aria-checked={on} onClick={() => saveTheme(th)} className="flex min-w-[88px] flex-col items-center gap-2 rounded-[18px] py-1">
            <span className={`flex h-[60px] w-[60px] items-center justify-center rounded-full ring-2 ${on ? 'ring-[var(--c-label)]' : 'ring-transparent'}`}>
              <span className={`sheen t-${th} block h-12 w-12`} />
            </span>
            <span className={`text-[15px] ${on ? 'font-bold text-[var(--c-label)]' : 'font-medium text-[var(--c-label2)]'}`}>{p.themes[th]}</span>
          </button>
        );
      })}
    </div>
  );
};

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
  const { habit, quitAt, reasons, notify } = useApp();
  const now = useNow(60_000);
  const [error, setError] = useState(false);
  // Ответ на переключатели уведомлений показываем прямо под ними, а не внизу экрана.
  const [notifyMsg, setNotifyMsg] = useState<'denied' | 'error' | null>(null);

  // Включая что-то, сначала убеждаемся, что боту можно писать человеку.
  const changeNotify = async (patch: Partial<Notify>) => {
    setNotifyMsg(null);
    const enabling = patch.notifyStages === true || (patch.checkinAt !== undefined && patch.checkinAt !== null && !notify.checkinAt);
    if (enabling && !(await askWriteAccess())) return setNotifyMsg('denied');
    try {
      await saveNotify(patch);
    } catch {
      setNotifyMsg('error');
    }
  };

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
          <Card className="mt-3 overflow-hidden py-1">
            <LinkRow first onClick={() => go('reasons')} icon={reasons.length ? <span className="flex items-center gap-2 text-[17px] text-[var(--c-label2)]">{reasons.length}<CaretRight size={18} weight="bold" aria-hidden /></span> : undefined}>
              {p.reasons}
            </LinkRow>
          </Card>
        </>
      )}

      <SectionHead>{p.notify}</SectionHead>
      <Card className="overflow-hidden py-1">
        <ToggleRow first title={p.notifyStages} note={p.notifyStagesNote} checked={notify.notifyStages} onChange={() => changeNotify({ notifyStages: !notify.notifyStages })} />
        <ToggleRow title={p.checkin} note={p.checkinNote} checked={!!notify.checkinAt} onChange={() => changeNotify({ checkinAt: notify.checkinAt ? null : CHECKIN_DEFAULT })} />
        {notify.checkinAt && <TimeRow label={p.checkinTime} value={notify.checkinAt} onSave={(v) => changeNotify({ checkinAt: v })} />}
      </Card>
      {notifyMsg === 'denied' && (
        <p role="status" className="mx-5 mt-3 text-[15px] leading-5 text-[var(--c-label)]">
          {p.writeDenied}
        </p>
      )}
      {notifyMsg === 'error' && (
        <p role="alert" className="mx-5 mt-3 text-[15px] font-medium text-[var(--c-danger)]">
          {t.common.error}
        </p>
      )}

      <SectionHead>{p.theme}</SectionHead>
      <Card>
        <ThemePicker />
      </Card>

      <SectionHead>{p.lang}</SectionHead>
      <Card className="overflow-hidden py-1">
        <div role="radiogroup" aria-label={p.lang}>
          {LANGS.map((l, i) => (
            <CheckRow key={l} role="radio" first={i === 0} on={lang === l} onClick={() => pickLang(l)}>
              <span lang={l}>{LANG_NAMES[l]}</span>
            </CheckRow>
          ))}
        </div>
      </Card>

      <SectionHead>{p.about}</SectionHead>
      <Card className="overflow-hidden py-1">
        <LinkRow first onClick={() => go('privacy')}>{p.policy}</LinkRow>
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
      <DetailTitle>{t.profile.editTitle}</DetailTitle>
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
  const { support } = useApp();
  // Длинный текст без карточки, как статья: подзаголовки и абзацы в колонке, дата обновления сверху.
  return (
    <Screen title={t.privacy.title} tabbar={false}>
      <DetailTitle>{t.privacy.title}</DetailTitle>
      <p className="mx-5 mt-2 text-[15px] text-[var(--c-label2)]">{t.privacy.updated}</p>
      {t.privacy.sections.map((x) => (
        <section key={x.h} className="mx-5 mt-7">
          <h2 className="text-[17px] font-semibold leading-6">{x.h}</h2>
          <p className="mt-1 text-pretty text-[17px] leading-[26px]">{typo(x.t)}</p>
        </section>
      ))}
      {/* Контакт для вопросов о данных: username из SUPPORT_USERNAME на сервере, открывается в Telegram. */}
      {support && (
        <section className="mx-5 mt-7">
          <h2 className="text-[17px] font-semibold leading-6">{t.privacy.contactH}</h2>
          <p className="mt-1 text-pretty text-[17px] leading-[26px]">{typo(t.privacy.contact)}</p>
          <button onClick={() => openTelegram(`https://t.me/${support}`)} className="-ml-1 flex h-11 items-center px-1 text-[17px] font-semibold text-[var(--c-accent)]">
            {`@${support}`}
          </button>
        </section>
      )}
      <p className="mx-5 mt-8 text-pretty text-[15px] leading-5 text-[var(--c-label2)]">{typo(t.profile.disclaimer)}</p>
    </Screen>
  );
};
