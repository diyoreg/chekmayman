import { useState } from 'react';
import { ArrowRight, CigaretteSlash } from '@phosphor-icons/react';
import { daysOf, fmtShort, type LapseKind } from '@chekmayman/core';
import { MAX_REASONS, REASON_LEN } from './cloud';
import { QuitFields, quitAtOf, quitDraft } from './fields';
import { useT } from './i18n';
import { CheckRow } from './onboarding';
import { Stat, useModel } from './screens';
import { openArticle, reportLapse, saveHabit, saveReasons, undoLapse, useApp, useNow } from './store';
import { readingMinutes } from './articles';
import { BottomBar, Card, IconTile, PrimaryButton, Screen, SectionHead } from './ui';

const NB = '\u00A0';
const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));

const Title = ({ children }: { children: React.ReactNode }) => (
  <h1 className="mx-5 mt-2 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] short:text-[32px] short:leading-9">{children}</h1>
);
const Sub = ({ children }: { children: React.ReactNode }) => <p className="mx-5 mt-2 text-[17px] leading-[23px] text-[var(--c-label2)]">{children}</p>;
const ErrorLine = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="mx-5 mt-5 text-[15px] font-medium text-[var(--c-danger)]">
    {children}
  </p>
);

// ---------- Срыв: что случилось ----------

/**
 * «Chekib qoʻydim» с экрана тяги. Два честных варианта, оба без осуждения; запись только по кнопке,
 * чтобы случайное касание строки ничего не меняло.
 */
export const Lapse = () => {
  const t = useT();
  const L = t.lapse;
  const [kind, setKind] = useState<LapseKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      await reportLapse(kind!);
      go('lapse-done');
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  const option = (k: LapseKind, title: string, sub: string, first = false) => (
    <CheckRow role="radio" first={first} on={kind === k} onClick={() => setKind(k)}>
      <span className="block font-semibold">{title}</span>
      <span className="mt-0.5 block text-[15px] font-normal leading-5 text-[var(--c-label2)]">{sub}</span>
    </CheckRow>
  );

  return (
    <Screen tabbar={false} bottom={92}>
      <Title>{L.title}</Title>
      <Sub>{L.sub}</Sub>
      <Card className="mt-7 py-1">
        <div role="radiogroup" aria-label={L.title}>
          {option('slip', L.slip, L.slipSub, true)}
          {option('relapse', L.relapse, L.relapseSub)}
        </div>
      </Card>
      {error && <ErrorLine>{t.common.error}</ErrorLine>}
      <BottomBar>
        <PrimaryButton className="w-full" disabled={!kind || busy} onClick={save}>
          {t.common.next}
        </PrimaryButton>
      </BottomBar>
    </Screen>
  );
};

// ---------- После срыва ----------

/** Что сохранилось, статья про «одну сигарету» и следующий шаг. Отмена, если нажали по ошибке. */
export const LapseDone = () => {
  const { t, totals, streak } = useModel(60_000);
  const { lapse } = useApp();
  const L = t.lapse;
  const kind = lapse?.kind ?? 'slip';
  const [error, setError] = useState(false);
  const days = daysOf(streak.totalMs);
  const best = daysOf(streak.bestMs);

  const undo = async () => {
    setError(false);
    try {
      await undoLapse();
      go('home');
    } catch {
      setError(true);
    }
  };

  return (
    <Screen tabbar={false} bottom={kind === 'relapse' ? 144 : 92}>
      <Title>{kind === 'slip' ? L.doneSlip : L.doneRelapse}</Title>
      <p className="mx-5 mt-3 text-[20px] font-medium leading-[28px]">{kind === 'slip' ? L.slipText : L.relapseText}</p>

      {/* Нажали по ошибке: отмена сразу под текстом, тихой строкой, без второго акцента. */}
      {lapse && (
        <div className="mx-5 mt-3 flex items-center justify-between gap-3">
          <span className="text-[15px] leading-5 text-[var(--c-label2)]">{L.undoNote}</span>
          <button onClick={undo} className="-mr-3 flex h-11 shrink-0 items-center rounded-full px-3 text-[15px] font-semibold">
            {t.common.undo}
          </button>
        </div>
      )}
      {error && <ErrorLine>{t.common.error}</ErrorLine>}

      <SectionHead>{L.kept}</SectionHead>
      <div className="mx-4 grid grid-cols-2 gap-3">
        <Stat value={`${days}${NB}${t.units.days(days)}`} label={L.days} />
        <Stat value={`${fmtShort(totals.money, t.units.mln)}${NB}${t.units.som}`} label={t.home.saved} />
        <Stat className="col-span-2" value={`${best}${NB}${t.units.days(best)}`} label={t.home.best} />
      </div>

      {/* Статья про «одну сигарету» только после одной-двух: тому, кто снова курит, она звучит упрёком. */}
      {kind === 'slip' && (
      <button onClick={() => openArticle('trap')} className="mx-4 mt-3 flex w-[calc(100%-32px)] items-center gap-4 rounded-[24px] bg-[var(--c-card)] p-5 text-left active:bg-[var(--c-card-2)]">
        <IconTile>
          <CigaretteSlash size={22} weight="fill" aria-hidden />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-[var(--c-label2)]">{`${L.read}, ${t.learn.minutes(readingMinutes(t.articles.trap))}`}</span>
          <span className="block text-[17px] font-bold">{t.articles.trap.title}</span>
        </span>
        <ArrowRight size={20} weight="bold" color="var(--c-accent)" aria-hidden />
      </button>
      )}

      <BottomBar>
        {kind === 'slip' ? (
          <PrimaryButton className="w-full" onClick={() => go('home')}>
            {t.common.next}
          </PrimaryButton>
        ) : (
          // «Когда будете готовы» не подгоняем акцентной кнопкой: главное действие спокойное, начать сейчас тише.
          <>
            <PrimaryButton className="w-full" onClick={() => go('home')}>
              {t.common.next}
            </PrimaryButton>
            <button onClick={() => go('restart')} className="mt-1 h-12 w-full rounded-full text-[17px] font-semibold">
              {L.startNow}
            </button>
          </>
        )}
      </BottomBar>
    </Screen>
  );
};

// ---------- Начать заново ----------

/** После возврата к курению: новая дата отказа, сейчас или раньше, но не раньше последнего срыва. */
export const Restart = () => {
  const t = useT();
  const o = t.onboarding;
  const app = useApp();
  const now = useNow(60_000);
  const min = app.streaks.lastAt ? new Date(app.streaks.lastAt) : null;
  const [quit, setQuit] = useState(quitDraft(null, now));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const quitAt = quitAtOf(quit, now, min);

  const save = async () => {
    const h = app.habit!;
    setBusy(true);
    setError(false);
    try {
      await saveHabit({ perDay: h.perDay, packPrice: h.packPrice, packSize: h.packSize, years: h.years, quitAt: quitAt!.toISOString() });
      go('home');
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Screen tabbar={false} bottom={92}>
      <Title>{o.quitTitle}</Title>
      <Sub>{o.quitSub}</Sub>
      <div className="mt-7">
        <QuitFields value={quit} onChange={setQuit} now={now} min={min} />
      </div>
      {error && <ErrorLine>{t.common.error}</ErrorLine>}
      <BottomBar>
        <PrimaryButton className="w-full" disabled={!quitAt || busy} onClick={save}>
          {o.start}
        </PrimaryButton>
      </BottomBar>
    </Screen>
  );
};

// ---------- Свои причины ----------

const reasonCls =
  'h-14 w-full min-w-0 rounded-full bg-[var(--c-field)] px-5 text-[17px] font-medium text-[var(--c-label)] outline-none placeholder:font-normal placeholder:text-[var(--c-label2)] focus:ring-2 focus:ring-[var(--c-accent)]';

/** До трёх причин бросить. Показываются на экране тяги; хранятся в облаке Telegram, не у нас. */
export const Reasons = () => {
  const t = useT();
  const R = t.reasons;
  const app = useApp();
  const [list, setList] = useState(() => Array.from({ length: MAX_REASONS }, (_, i) => app.reasons[i] ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      await saveReasons(list);
      go('back');
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Screen tabbar={false} bottom={92}>
      <Title>{R.title}</Title>
      <Sub>{R.sub}</Sub>
      <div className="mx-4 mt-7 space-y-3">
        {list.map((v, i) => (
          <input
            key={i}
            className={reasonCls}
            value={v}
            maxLength={REASON_LEN}
            aria-label={R.label(i + 1)}
            placeholder={R.placeholder[i]}
            enterKeyHint={i < MAX_REASONS - 1 ? 'next' : 'done'}
            onChange={(e) => setList(list.map((x, j) => (j === i ? e.target.value : x)))}
          />
        ))}
      </div>
      {error && <ErrorLine>{t.common.error}</ErrorLine>}
      <BottomBar>
        <PrimaryButton className="w-full" disabled={busy} onClick={save}>
          {t.common.save}
        </PrimaryButton>
      </BottomBar>
    </Screen>
  );
};
