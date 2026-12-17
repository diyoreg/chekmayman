import { useState } from 'react';
import { ArrowRight, Check, CaretRight } from '@phosphor-icons/react';
import { LANGS, type HabitInput, type Lang } from '@chekmayman/core';
import { HabitFields, QuitFields, habitDraft, habitValid, quitAtOf, quitDraft } from './fields';
import { LANG_NAMES, setLang, useLang, useT } from './i18n';
import { completeOnboarding, useNow } from './store';
import { BottomBar, Card, PrimaryButton, Screen, useBackButton } from './ui';
import { Privacy } from './profile';

const params = new URLSearchParams(location.search);
const STEPS = 4;

/** Строка выбора с галочкой справа: язык, согласие. Роль задаёт вызывающий. */
export const CheckRow = ({ on, onClick, children, role, first }: { on: boolean; onClick: () => void; children: React.ReactNode; role: 'radio' | 'checkbox'; first?: boolean }) => (
  <button type="button" role={role} aria-checked={on} onClick={onClick} className="block w-full px-5 text-left">
    <span className={`flex min-h-[56px] items-center gap-3 py-3 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
      <span className="min-w-0 flex-1 text-[17px] font-medium leading-[23px]">{children}</span>
      {/* Выбор одного (радио) круглый, независимые согласия квадратные. */}
      <span
        aria-hidden
        className={`flex shrink-0 items-center justify-center ${role === 'radio' ? 'h-7 w-7 rounded-full' : 'h-[26px] w-[26px] rounded-[7px]'} ${on ? 'bg-[var(--c-accent)] text-[var(--c-on-accent)]' : 'border-2 border-[var(--c-switch-off)]'}`}
      >
        {on && <Check size={16} weight="bold" />}
      </span>
    </span>
  </button>
);

/**
 * Первый запуск: язык → привычки → дата отказа → согласия. Согласия последними: к ним человек приходит,
 * уже вложив свои цифры. Ничего не уходит на сервер до последнего шага, сервер не примет данные без трёх согласий.
 */
export const Onboarding = () => {
  const t = useT();
  const o = t.onboarding;
  const lang = useLang();
  const now = useNow(60_000);
  const [step, setStep] = useState(Math.min(STEPS - 1, Number(params.get('step') ?? 0)));
  const [consent, setConsent] = useState({ health: false, transfer: false, adult: false });
  const [habit, setHabit] = useState(habitDraft());
  const [quit, setQuit] = useState(quitDraft(null, now));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [privacy, setPrivacy] = useState(false);

  useBackButton(privacy ? () => setPrivacy(false) : step > 0 ? () => setStep(step - 1) : null);

  if (privacy) return <Privacy />;

  const quitAt = quitAtOf(quit, now);
  const agreed = consent.health && consent.transfer && consent.adult;
  const ready = [true, habitValid(habit), quitAt !== null, agreed][step];

  const finish = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await completeOnboarding({
        lang,
        consent: { health: true, transfer: true, adult: true },
        habit: { ...(habit as Omit<HabitInput, 'quitAt'>), quitAt: quitAt!.toISOString() },
      });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const title = [o.langTitle, o.habitTitle, o.quitTitle, o.consentTitle][step];
  const sub = [o.langSub, o.habitSub, o.quitSub, o.consentSub][step];

  return (
    <Screen tabbar={false} bottom={step === 3 ? 132 : 92}>
      <div className="mx-5 mt-2 flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-label={o.step(step + 1, STEPS)}>
        {Array.from({ length: STEPS }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i === step ? 'bg-[var(--c-accent)]' : i < step ? 'bg-[var(--c-accent)] opacity-60' : 'bg-[var(--c-fill-strong)]'}`} />
        ))}
      </div>
      <h1 className="mx-5 mt-6 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] short:text-[32px] short:leading-9">{title}</h1>
      <p className="mx-5 mt-2 text-[17px] text-[var(--c-label2)]">{sub}</p>

      <div className="mt-7 short:mt-5">
        {step === 0 && (
          <Card className="py-1" >
            <div role="radiogroup" aria-label={o.langTitle}>
              {LANGS.map((l: Lang, i) => (
                <CheckRow key={l} role="radio" first={i === 0} on={lang === l} onClick={() => setLang(l)}>
                  <span lang={l}>{LANG_NAMES[l]}</span>
                </CheckRow>
              ))}
            </div>
          </Card>
        )}

        {step === 3 && (
          <>
            <Card className="py-1">
              <CheckRow role="checkbox" first on={consent.health} onClick={() => setConsent({ ...consent, health: !consent.health })}>
                {o.consentHealth}
              </CheckRow>
              <CheckRow role="checkbox" on={consent.transfer} onClick={() => setConsent({ ...consent, transfer: !consent.transfer })}>
                {o.consentTransfer}
              </CheckRow>
              <CheckRow role="checkbox" on={consent.adult} onClick={() => setConsent({ ...consent, adult: !consent.adult })}>
                {o.consentAdult}
              </CheckRow>
            </Card>
            <button type="button" onClick={() => setPrivacy(true)} className="mx-4 mt-3 flex min-h-14 w-[calc(100%-32px)] py-3 items-center gap-3 rounded-[24px] bg-[var(--c-card)] px-5 text-left">
              <span className="flex-1 text-[17px] font-semibold">{t.profile.policy}</span>
              <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />
            </button>
            <p className="mx-5 mt-3 text-[15px] leading-5 text-[var(--c-label2)]">{o.consentNote}</p>
          </>
        )}

        {step === 1 && <HabitFields value={habit} onChange={setHabit} hint />}

        {step === 2 && <QuitFields value={quit} onChange={setQuit} now={now} />}
      </div>

      {failed && (
        <p role="alert" className="mx-5 mt-5 text-[15px] font-medium text-[var(--c-danger)]">
          {t.common.error}
        </p>
      )}

      <BottomBar>
        {/* Почему кнопка неактивна: на шаге согласий подсказка прямо над ней. */}
        {step === 3 && !agreed && (
          <p className="mb-2 px-2 text-center text-[15px] leading-5 text-[var(--c-label2)]">
            {consent.health && consent.transfer ? o.adultOnly : o.consentNeed}
          </p>
        )}
        <PrimaryButton className="w-full" disabled={!ready || busy} onClick={step < STEPS - 1 ? () => setStep(step + 1) : finish}>
          {step < STEPS - 1 ? t.common.next : o.start}
          <ArrowRight size={20} weight="bold" aria-hidden />
        </PrimaryButton>
      </BottomBar>
    </Screen>
  );
};
