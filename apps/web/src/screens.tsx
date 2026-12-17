import { memo, useEffect, useMemo, useState } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  Books,
  CaretRight,
  ChatsCircle,
  CheckCircle,
  CigaretteSlash,
  ClockCounterClockwise,
  Export,
  FirstAidKit,
  MoonStars,
  Scales,
  GearSix,
  UserPlus,
  Wind,
} from '@phosphor-icons/react';
import { STAGES, currentStage, dayMonthText, daysOf, durationText, elapsed, fmt, fmtShort, perYear, smokeFree, stageEnd, stageKey, streakTotals, whileSmoking, type Stage } from '@chekmayman/core';
import { RECORDS } from './data';
import { useLang, useT, type Dict } from './i18n';
import { getApp, recordCraving, showToast, useApp, useNow } from './store';
import { Bar, Card, Cover, HeadLink, IconTile, LargeTitle, LightButton, Orb, POSE_BREATH, poseProgress, PrimaryButton, Screen, SectionHead, STATIC, Switch, Tick, BottomBar } from './ui';

const NB = '\u00A0';
const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));
const tg = () => (window as any).Telegram?.WebApp;
const params = new URLSearchParams(location.search);

/**
 * Всё, что экраны считают из привычки, серий и текущего времени. Счётчик и этапы идут от начала текущей
 * серии; деньги, сигареты и дни складываются из всех серий, так что срыв их не обнуляет.
 * paused: человек снова курит, счётчик стоит, пока он сам не начнёт заново.
 */
export const useModel = (stepMs = 1000) => {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const habit = app.habit!;
  const clock = useNow(stepMs);
  const paused = !app.quitAt;
  const quitAt = app.quitAt ?? clock;
  // Часы телефона могут отставать от даты отказа на секунды: счётчик не уходит в минус.
  const now = clock < quitAt ? quitAt : clock;
  const cur = currentStage(STAGES, quitAt, now);
  const streak = streakTotals(app.streaks, app.quitAt, now);
  return {
    t, lang, habit, quitAt, now, paused, streak,
    history: app.streaks.count > 0,
    totals: smokeFree(habit, streak.totalMs),
    el: elapsed(quitAt, now),
    cur, curStage: STAGES[cur.index],
  };
};

/** Сколько осталось до конца этапа: меньше суток в часах, иначе в днях («1 kun qoldi» до этапа через 50 минут вводит в заблуждение). */
const leftText = (t: Dict, end: Date, now: Date, daysLeft: number) => {
  const ms = end.getTime() - now.getTime();
  return ms < 86_400_000 ? t.home.leftHours(Math.max(1, Math.ceil(ms / 3_600_000))) : t.home.left(daysLeft);
};

const stageTitle = (t: Dict, s: Stage) => t.stage.title(s.n, s.unit);
const stageText = (t: Dict, s: Stage) => t.stage.text[stageKey(s)] ?? '';

/*
 * Шкала: счётчик 88–112/800, заголовок экрана 40/800, главное число карточки 28/800, секция 24/700,
 * значение 20/700, текст 17, вторичный 15, подпись 13.
 * Акцент только у действий и достигнутого прогресса. Белая капсула только на живой форме.
 * Цифры пропорциональные; то, что тикает, стоит в блоке постоянной ширины (Tick).
 */

/** Плитка «значение крупно, подпись под ним». */
export const Stat = ({ value, label, className = '' }: { value: string; label: string; className?: string }) => (
  <div className={`rounded-[24px] bg-[var(--c-card)] px-4 py-5 ${className}`}>
    <div className="text-balance text-[20px] font-extrabold leading-[26px] tracking-[-0.01em]">{value}</div>
    <div className="mt-1 text-[15px] leading-5 text-[var(--c-label2)]">{label}</div>
  </div>
);

// ---------- Bugun ----------

/** Живая форма главного экрана. Отдельно и в memo: счётчик тикает раз в секунду, а форма меняется только с прогрессом. */
const HomeOrb = memo(({ progress, children }: { progress: number; children: React.ReactNode }) => {
  // Светлая дуга на кромке формы показывает ту же долю пути до следующего этапа, что и карточка ниже.
  const pose = useMemo(() => poseProgress(progress / 1000), [progress]);
  return (
    <Orb height="clamp(404px, calc(100vw + 50px), 440px)" pose={pose}>
      {children}
    </Orb>
  );
});

export const Home = () => {
  const { t, lang, totals, el, cur, curStage, paused, history, streak, now } = useModel(1000);
  const { cravings } = useApp();
  // Секунды тикают: выделяем их из готовой строки, чтобы поставить в блок постоянной ширины.
  const [, hmsHead, hmsSeconds, hmsTail] = t.home.hms(el.hours, el.minutes, el.seconds).match(/^(.*\D)(\d+)(\D*)$/)!;
  // Трёхзначный счёт дней должен оставаться внутри формы.
  const daysSize = String(el.days).length > 2 ? 'clamp(68px, calc(68px + (100vw - 360px) * 0.6), 86px)' : 'clamp(88px, calc(88px + (100vw - 360px) * 0.8), 112px)';
  return (
    <Screen title={t.tabs.home}>
      <h1 className="sr-only">{t.tabs.home}</h1>
      <div className="relative -mt-4">
        <button
          onClick={() => go('profile')}
          aria-label={t.home.profile}
          className="absolute right-4 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-[var(--c-label)] opacity-80"
        >
          <GearSix size={26} aria-hidden />
        </button>
        {paused ? (
          // Снова курит: на форме лучшая серия и одно действие, начать заново. Без упрёка и без таймера.
          <HomeOrb progress={0}>
            <div data-on-mesh className="text-[17px] font-medium">{t.home.best}</div>
            <div className="mt-1 flex items-baseline justify-center">
              <span data-on-mesh className="text-[72px] font-extrabold leading-[0.9] tracking-[-0.02em]">{daysOf(streak.bestMs)}</span>
              <span className="w-0 whitespace-nowrap">
                <span data-on-mesh className="ml-2 text-[24px] font-bold">{t.units.days(daysOf(streak.bestMs))}</span>
              </span>
            </div>
            <div data-on-mesh className="mt-3 text-[15px] font-medium">{t.home.paused}</div>
            <LightButton className="mt-6" onClick={() => go('restart')}>
              {t.home.restart}
            </LightButton>
          </HomeOrb>
        ) : (
        <HomeOrb progress={Math.round(cur.fraction * 1000)}>
          {/* После срыва: «новая серия», чтобы ноль на счётчике не читался как «всё пропало». */}
          <div data-on-mesh className="text-[17px] font-medium">{history ? t.home.sinceLapse : t.home.since}</div>
          {/* Число стоит по оси формы, «kun» висит справа на его базовой линии и ширины не занимает. */}
          <div className="mt-1 flex items-baseline justify-center">
            <span data-on-mesh className="font-extrabold leading-[0.9] tracking-[-0.02em]" style={{ fontSize: daysSize }}>
              {el.days}
            </span>
            <span className="w-0 whitespace-nowrap">
              <span data-on-mesh className="ml-2 text-[28px] font-bold">{t.units.days(el.days)}</span>
            </span>
          </div>
          <div data-on-mesh className="mt-3 text-[15px] font-medium">
            {hmsHead}
            <Tick width="1.2em">{hmsSeconds}</Tick>
            {hmsTail}
          </div>
          <LightButton className="mt-6" onClick={() => go('help')}>
            {t.home.help}
          </LightButton>
        </HomeOrb>
        )}
      </div>

      {!paused && (
      <Card className="mt-4 p-5">
        <div className="flex items-baseline justify-between gap-3 text-[15px] text-[var(--c-label2)]">
          <span className="font-medium">{t.home.next}</span>
          <span>{dayMonthText(cur.end, lang)}</span>
        </div>
        <div className="mt-1 text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{stageTitle(t, curStage)}</div>
        <div className="mt-1 text-[17px] leading-[23px]">{stageText(t, curStage)}</div>
        <div className="mt-3 text-[15px] font-semibold text-[var(--c-accent)]">{leftText(t, cur.end, now, cur.daysLeft)}</div>
      </Card>
      )}

      {/* После срыва здесь всё время без сигарет по всем попыткам, поэтому «Jami», а не «за это время». */}
      <SectionHead action={<HeadLink onClick={() => go('calc')}>{t.home.calc}</HeadLink>}>{history ? t.home.total : t.home.meanwhile}</SectionHead>
      {history ? (
        // Все дни без сигарет по всем попыткам стоят первыми: их срыв не отнял.
        <div className="mx-4 grid grid-cols-2 gap-3">
          <Stat value={`${daysOf(streak.totalMs)}${NB}${t.units.days(daysOf(streak.totalMs))}`} label={t.lapse.days} />
          <Stat value={`${fmtShort(totals.money, t.units.mln)}${NB}${t.units.som}`} label={t.home.saved} />
          <Stat value={t.units.cigs(totals.cigs)} label={t.home.notSmoked} />
          <Stat value={t.units.hours(Math.floor(totals.timeMin / 60))} label={t.home.timeSaved} />
        </div>
      ) : (
        <>
          <Card className="p-5">
            <div className="text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{`${fmtShort(totals.money, t.units.mln)}${NB}${t.units.som}`}</div>
            <div className="mt-1 text-[15px] leading-5 text-[var(--c-label2)]">{t.home.saved}</div>
          </Card>
          <div className="mx-4 mt-3 grid grid-cols-2 gap-3">
            <Stat value={t.units.cigs(totals.cigs)} label={t.home.notSmoked} />
            <Stat value={t.units.hours(Math.floor(totals.timeMin / 60))} label={t.home.timeSaved} />
          </div>
        </>
      )}

      {/* Сколько раз тяга прошла: отметки «Oʻtib ketdi» из облака Telegram. */}
      {cravings > 0 && (
        <Card className="mt-3 flex items-center gap-4 px-5 py-4">
          <IconTile>
            <Wind size={22} weight="fill" aria-hidden />
          </IconTile>
          <span className="min-w-0">
            <span className="block text-[20px] font-extrabold leading-[26px]">{t.units.times(cravings)}</span>
            <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{t.home.cravings}</span>
          </span>
        </Card>
      )}

      <Card className="mt-3 flex items-center gap-3 py-4 pl-5 pr-4">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[var(--c-label2)]">{t.home.tipTitle}</span>
          <span className="mt-1 block text-[17px] leading-[23px]">{t.home.tip}</span>
        </span>
        <button aria-label={t.home.tipNext} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--c-fill)]">
          <ArrowClockwise size={20} weight="bold" aria-hidden />
        </button>
      </Card>
    </Screen>
  );
};

// ---------- Hisob-kitob ----------

export const Calc = () => {
  const { t, lang, habit, totals, el, history, streak } = useModel(60_000);
  const C = t.calc;
  const u = t.units;
  const w = whileSmoking(habit);
  return (
    <Screen title={C.title}>
      <LargeTitle>{C.title}</LargeTitle>
      <Card className="p-5">
        <div className="text-[15px] font-medium text-[var(--c-label2)]">{C.year}</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-[40px] font-extrabold leading-[44px] tracking-[-0.03em]">{fmt(perYear(habit))}</span>
          <span className="text-[22px] font-bold">{u.som}</span>
        </div>
        <div className="mt-2 text-[15px] text-[var(--c-label2)]">{C.yearNote(habit.perDay, habit.packPrice)}</div>
      </Card>

      <SectionHead action={<HeadLink>{C.how}</HeadLink>}>{history ? C.allDays(daysOf(streak.totalMs)) : C.inDays(el.days)}</SectionHead>
      <div className="mx-4 grid grid-cols-2 gap-3">
        <Stat value={`${fmt(totals.money)}${NB}${u.som}`} label={C.money} />
        <Stat value={`${fmt(totals.cigs)}${NB}${u.ta}`} label={C.cigs} />
        <Stat value={u.hours(Math.floor(totals.timeMin / 60))} label={C.time} />
        <Stat value={`≈ ${durationText(totals.lifeMin, lang)}`} label={C.life} />
        {history && <Stat className="col-span-2" value={`${daysOf(streak.bestMs)}${NB}${u.days(daysOf(streak.bestMs))}`} label={t.home.best} />}
      </div>
      <Card className="mt-3 grid grid-cols-2 gap-3 px-5 py-4 text-[17px]">
        {[
          [C.nicotine, `${fmt(totals.nicotineMg)} ${u.mg}`],
          [C.tar, `${fmt(totals.tarG)} ${u.g}`],
        ].map(([k, v]) => (
          <span key={k} className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[var(--c-label2)]">{k}</span>
            <span className="whitespace-nowrap font-bold">{v}</span>
          </span>
        ))}
      </Card>

      {/* Годы курения: одно крупное число и три коротких под ним. Без стажа секции нет. */}
      {habit.years > 0 && (
        <>
          <SectionHead>{C.inYears(habit.years)}</SectionHead>
          <Card className="p-5">
            <div className="text-[15px] font-medium text-[var(--c-label2)]">{C.moneyShort}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[34px] font-extrabold leading-10 tracking-[-0.02em]">{fmt(w.money)}</span>
              <span className="text-[20px] font-bold">{u.som}</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t-2 border-[var(--c-bg)] pt-4">
              {[
                [`${fmt(w.cigs)} ${u.ta}`, C.cigsShort],
                [`${fmt(w.tarG)} ${u.g}`, C.tar],
                [`≈ ${Math.round(w.timeMin / 1440)} ${u.days(Math.round(w.timeMin / 1440))}`, C.timeShort],
              ].map(([v, k]) => (
                <div key={k}>
                  <div className="whitespace-nowrap text-[17px] font-bold">{v}</div>
                  <div className="text-[13px] leading-[18px] text-[var(--c-label2)]">{k}</div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </Screen>
  );
};

// ---------- Yordam: экран тяги ----------

const TOTAL = 300;
/** Первую минуту «Oʻtib ketdi» тональная: не зовём уйти с первой секунды. */
const CALM = 60;
/** Для снимков: ?tick=N задаёт прошедшие секунды; без него снимок стоит на 65-й, кнопка уже зелёная. */
const TICK = Number(params.get('tick') ?? 65);

export const Help = () => {
  const t = useT();
  const app = useApp();
  const PHASES = [t.help.inhale, t.help.hold, t.help.exhale, t.help.hold];
  // Свои причины человека; пока их нет, общие, а деньги в них из его же цифр.
  const reasons = app.reasons.length ? app.reasons : t.help.reasons(Math.round(perYear(app.habit!) / 12 / 1000) * 1000);
  // Цикл 4-4-4-4 совпадает с анимацией формы. На каждой смене фазы лёгкая вибрация Telegram.
  const [tick, setTick] = useState(STATIC ? TICK : 0);
  const [reason, setReason] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Во время дыхания свайп вниз не должен закрывать Mini App.
    tg()?.disableVerticalSwipes?.();
    if (STATIC) return () => tg()?.enableVerticalSwipes?.();
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    const r = setInterval(() => setReason((i) => i + 1), 15000);
    return () => {
      clearInterval(id);
      clearInterval(r);
      tg()?.enableVerticalSwipes?.();
    };
  }, []);
  useEffect(() => {
    if (!STATIC && tick % 4 === 0) tg()?.HapticFeedback?.impactOccurred?.('soft');
  }, [tick]);
  const phase = PHASES.at(Math.floor(tick / 4) % 4)!;
  const count = 4 - (tick % 4);
  const left = Math.max(0, TOTAL - tick);
  const timer = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const [leftHead, leftTail] = t.help.left('\u0000').split('\u0000');

  // Тяга прошла: отметка в облаке Telegram, на главном счёт и сообщение с отменой.
  const passed = async () => {
    setBusy(true);
    const undo = await recordCraving();
    go('home');
    showToast(t.help.recorded(getApp().cravings), undo);
  };
  const chat = app.chatUrl;
  const openChat = () => (tg()?.openTelegramLink ? tg().openTelegramLink(chat) : window.open(chat!, '_blank'));
  const canLapse = !!app.quitAt;

  return (
    <Screen tabbar={false} bottom={140}>
      <h1 className="mx-6 mt-1 text-center text-[24px] font-bold leading-7">{t.help.title}</h1>
      {/* Под заголовком причина самого человека, а не общая фраза. */}
      <div className="mx-8 mt-2 text-center">
        <div className="text-[13px] font-semibold leading-[18px] text-[var(--c-label2)]">{app.reasons.length ? t.help.why : t.help.whyDefault}</div>
        {/* Две строки всегда: смена причины не двигает дышащую форму. */}
        <div className="mt-0.5 line-clamp-2 min-h-[46px] text-balance text-[17px] font-semibold leading-[23px] [overflow-wrap:anywhere]">{reasons[reason % reasons.length]}</div>
      </div>

      <div className="mt-1" role="timer" aria-label={`${phase}, ${t.help.left(timer)}`}>
        <Orb height="clamp(340px, calc(100dvh - 420px), 440px)" breathing pose={POSE_BREATH}>
          <div data-on-mesh className="text-[28px] font-extrabold leading-9 tracking-[-0.01em]" aria-hidden>
            {phase}
          </div>
          <div data-on-mesh className="text-[72px] font-extrabold leading-[76px] tracking-[-0.03em]" aria-hidden>
            <Tick width="0.9em">{count}</Tick>
          </div>
          <div data-on-mesh data-tick className="mt-1 text-[15px] font-medium" aria-hidden>
            {leftHead}
            <Tick width="2.4em">{timer}</Tick>
            {leftTail}
          </div>
        </Orb>
      </div>

      <BottomBar>
        <PrimaryButton className="w-full" calm={tick < CALM} disabled={busy} onClick={passed}>
          {t.help.passed}
        </PrimaryButton>
        {/* Два равных тихих действия: ни одно не спорит с главным, «Chekib qoʻydim» без осуждения и без нажима.
            Чата пока нет или человек уже на паузе: остаётся одно, по центру. */}
        {(chat || canLapse) && (
          <div className={`mt-1 grid ${chat && canLapse ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {chat && (
              <button onClick={openChat} className="h-12 rounded-full text-[17px] font-semibold">
                {t.help.chat}
              </button>
            )}
            {canLapse && (
              <button onClick={() => go('lapse')} className="h-12 rounded-full text-[17px] font-semibold">
                {t.help.lapse}
              </button>
            )}
          </div>
        )}
      </BottomBar>
    </Screen>
  );
};

// ---------- Sogʻliq ----------

/** Строка таймлайна. Рельс идёт одной линией через все строки: у первой от точки вниз, у последней до точки. */
const Step = ({ at, dot, children }: { at: 'first' | 'middle' | 'last'; dot: React.ReactNode; children: React.ReactNode }) => (
  <div className="flex gap-4">
    <span className="relative flex w-3 shrink-0 justify-center" aria-hidden>
      <span className={`absolute w-0.5 bg-[var(--c-fill-strong)] ${at === 'first' ? 'bottom-0 top-[22px]' : at === 'last' ? 'top-0 h-[22px]' : 'inset-y-0'}`} />
      {dot}
    </span>
    <span className={`min-w-0 flex-1 pt-2 ${at === 'last' ? 'pb-2' : 'pb-5'}`}>{children}</span>
  </div>
);

export const Health = () => {
  const { t, lang, quitAt, cur, curStage, paused, streak, now } = useModel(60_000);
  if (paused) {
    // Что тело успело в лучшей из попыток: это было, и это не стирается.
    const reached = currentStage(STAGES, new Date(0), new Date(streak.bestMs)).passed;
    const before = STAGES.slice(0, reached).filter((s) => stageText(t, s)).reverse().slice(0, 4);
    return (
      <Screen title={t.health.title}>
        <LargeTitle>{t.health.title}</LargeTitle>
        <Card className="p-5">
          <p className="text-[17px] leading-[23px]">{t.health.paused}</p>
          <PrimaryButton className="mt-5 w-full" onClick={() => go('restart')}>
            {t.home.restart}
          </PrimaryButton>
        </Card>
        {before.length > 0 && (
          <>
            <SectionHead>{t.health.before}</SectionHead>
            <Card className="px-5 py-2">
              {before.map((s) => (
                <div key={stageKey(s)} className="flex items-start gap-3 py-3">
                  <CheckCircle size={26} weight="fill" color="var(--c-label2)" className="shrink-0" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[17px] font-bold">{stageTitle(t, s)}</span>
                    <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{stageText(t, s)}</span>
                  </span>
                </div>
              ))}
            </Card>
          </>
        )}
      </Screen>
    );
  }
  const next = STAGES.slice(cur.index + 1, cur.index + 4);
  const done = STAGES.slice(0, cur.passed).filter((s) => stageText(t, s)).reverse().slice(0, 3);
  return (
    <Screen title={t.health.title}>
      <LargeTitle>{t.health.title}</LargeTitle>
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          {/* Сводка цифрой; полная фраза остаётся для экранного диктора. */}
          <div>
            <div className="sr-only">{t.health.summary(cur.passed, STAGES.length)}</div>
            <div className="flex items-baseline gap-1" aria-hidden>
              <span className="text-[56px] font-extrabold leading-[56px] tracking-[-0.03em]">{cur.passed}</span>
              <span className="text-[24px] font-bold text-[var(--c-label2)]">{`/${STAGES.length}`}</span>
              <span className="ml-1 text-[17px] font-semibold text-[var(--c-label2)]">{t.health.unit}</span>
            </div>
            <div className="mt-2 text-[15px] leading-5 text-[var(--c-label2)]">{t.home.from(quitAt)}</div>
          </div>
          <button aria-label={t.health.share} className="-mr-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--c-fill)]">
            <Export size={22} weight="bold" aria-hidden />
          </button>
        </div>
        <Bar value={(cur.passed + cur.fraction) / STAGES.length} className="mt-4" />
      </Card>

      <SectionHead>{t.health.upcoming}</SectionHead>
      <Card className="px-5 py-3">
        {/* Текущий этап первым и выделен: точка акцентом, полоса и сколько осталось. */}
        <Step at="first" dot={<span className="relative mt-[17px] h-3 w-3 rounded-full bg-[var(--c-accent)]" />}>
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] font-extrabold leading-8">{stageTitle(t, curStage)}</span>
            <span className="text-[15px] text-[var(--c-label2)]">{dayMonthText(cur.end, lang)}</span>
          </span>
          <span className="mt-1 block text-[17px] leading-[23px]">{stageText(t, curStage)}</span>
          <Bar value={cur.fraction} className="mt-3" />
          <span className="mt-2 block text-[15px] font-semibold text-[var(--c-accent)]">{leftText(t, cur.end, now, cur.daysLeft)}</span>
        </Step>
        {next.map((s, i) => (
          <Step key={stageKey(s)} at={i === next.length - 1 ? 'last' : 'middle'} dot={<span className="relative mt-[16px] h-3 w-3 rounded-full border-2 border-[var(--c-label2)] bg-[var(--c-card)]" />}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-[20px] font-bold leading-7">{stageTitle(t, s)}</span>
              <span className="text-[15px] text-[var(--c-label2)]">{dayMonthText(stageEnd(quitAt, s), lang)}</span>
            </span>
            <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{stageText(t, s)}</span>
          </Step>
        ))}
      </Card>

      <SectionHead action={<HeadLink>{t.health.all}</HeadLink>}>{t.health.done}</SectionHead>
      <Card className="px-5 py-2">
        {done.map((s) => (
          <div key={stageKey(s)} className="flex items-start gap-3 py-3">
            <CheckCircle size={26} weight="fill" color="var(--c-accent)" className="shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block text-[17px] font-bold">{stageTitle(t, s)}</span>
              <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{stageText(t, s)}</span>
            </span>
          </div>
        ))}
      </Card>
    </Screen>
  );
};

// ---------- Jamoa ----------

export const Community = () => {
  const { t, el } = useModel(60_000);
  const [show, setShow] = useState(params.get('show') === '1');
  return (
    <Screen title={t.community.title}>
      <LargeTitle>{t.community.title}</LargeTitle>
      <Card className="px-5 pb-2 pt-5">
        <div className="flex items-center gap-3">
          <IconTile size={52}>
            <ChatsCircle size={28} weight="fill" aria-hidden />
          </IconTile>
          <div className="min-w-0">
            <div className="text-[20px] font-bold leading-6">{t.community.chatName}</div>
            <div className="mt-0.5 text-[15px] leading-5 text-[var(--c-label2)]">{t.community.chatSub}</div>
          </div>
        </div>
        <PrimaryButton className="mt-5 w-full">{t.community.join}</PrimaryButton>
        <button className="mx-auto mt-1 block h-11 rounded-full px-4 text-[15px] font-semibold text-[var(--c-accent)]">{t.community.rules}</button>
      </Card>

      <SectionHead>{t.community.records}</SectionHead>
      <Card className="px-2 py-2">
        <ol>
          {RECORDS.map((r) => (
            <li key={r.rank} className="flex min-h-[52px] items-center gap-3 px-3">
              <span className="w-7 text-center text-[17px] font-bold text-[var(--c-label2)]">{r.rank}</span>
              <span className="min-w-0 flex-1 text-[17px] font-medium">{r.name}</span>
              <span className="text-[17px] font-bold">{`${r.days} ${t.community.daysCol}`}</span>
            </li>
          ))}
        </ol>
        <div className="mx-3 my-1 h-0.5 bg-[var(--c-bg)]" aria-hidden />
        {/* Своя строка: пока показ выключен, места в рейтинге нет и строка приглушена. */}
        <div data-you={show ? 'shown' : 'hidden'} className={`flex min-h-[52px] items-center gap-3 rounded-[18px] px-3 ${show ? 'bg-[var(--c-accent-soft)]' : 'text-[var(--c-label2)]'}`}>
          <span className="w-7 text-center text-[17px] font-bold">{show ? 37 : '—'}</span>
          <span className={`min-w-0 flex-1 text-[17px] ${show ? 'font-bold' : 'font-medium'}`}>{t.community.you}</span>
          <span className={`text-[17px] font-bold ${show ? 'text-[var(--c-accent)]' : ''}`}>{`${el.days} ${t.community.daysCol}`}</span>
        </div>
      </Card>

      <Card className="mt-3 flex items-center gap-3 py-2 pl-5 pr-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-medium">{t.community.show}</span>
          <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{t.community.showNote}</span>
        </span>
        <Switch checked={show} onChange={() => setShow(!show)} label={t.community.show} />
      </Card>

      <button className="mx-4 mt-3 flex h-16 w-[calc(100%-32px)] items-center gap-3 rounded-[24px] bg-[var(--c-card)] px-5 text-left active:bg-[var(--c-card-2)]">
        <UserPlus size={24} weight="fill" aria-hidden />
        <span className="flex-1 text-[17px] font-semibold">{t.community.invite}</span>
        <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />
      </button>
    </Screen>
  );
};

// ---------- Bilim ----------

const TopicRow = ({ title, icon, min, read = false, first = false, onClick }: { title: string; icon: React.ReactNode; min: number; read?: boolean; first?: boolean; onClick?: () => void }) => {
  const t = useT();
  return (
  <button onClick={onClick} className="block w-full px-5 text-left">
    <span className={`flex min-h-[72px] items-center gap-4 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
      <IconTile>{icon}</IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-[22px]">{title}</span>
        <span className="mt-0.5 block text-[15px] leading-5 text-[var(--c-label2)]">{t.learn.minutes(min)}</span>
      </span>
      {read ? <CheckCircle size={24} weight="fill" color="var(--c-accent)" aria-hidden /> : <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />}
    </span>
  </button>
  );
};

export const Learn = () => {
  const t = useT();
  return (
  <Screen title={t.learn.title}>
    <LargeTitle>{t.learn.title}</LargeTitle>
    {/* Обложка: галька бренда справа, слева на карточке надстрочник, заголовок и время чтения. */}
    <button className="mx-4 block w-[calc(100%-32px)] rounded-[24px] text-left">
      <Cover height={196} as="span">
        <span className="block max-w-[52%]">
          <span data-on-mesh className="block text-[15px] font-semibold text-[var(--c-label2)]">{t.learn.main}</span>
          <span data-on-mesh className="mt-1 block text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{t.learn.craving}</span>
          <span data-on-mesh className="mt-2 block text-[15px] text-[var(--c-label2)]">{t.learn.minutes(3)}</span>
        </span>
      </Cover>
    </button>
    <SectionHead>{t.learn.topics}</SectionHead>
    <Card className="py-1">
      <TopicRow first title={t.learn.trap} icon={<CigaretteSlash size={22} weight="fill" aria-hidden />} min={4} read onClick={() => go('article')} />
      <TopicRow title={t.learn.harm} icon={<FirstAidKit size={22} weight="fill" aria-hidden />} min={6} />
      <TopicRow title={t.learn.law} icon={<Scales size={22} weight="fill" aria-hidden />} min={5} />
      <TopicRow title={t.learn.islam} icon={<MoonStars size={22} weight="fill" aria-hidden />} min={4} />
      <TopicRow title={t.learn.history} icon={<ClockCounterClockwise size={22} weight="fill" aria-hidden />} min={7} />
      <TopicRow title={t.learn.sources} icon={<Books size={22} weight="fill" aria-hidden />} min={2} />
    </Card>
  </Screen>
);
};

// ---------- Статья ----------

export const Article = () => {
  const t = useT();
  return (
  <Screen title={t.learn.title}>
    {/* Статья для чтения: без обложки, галька уже есть в Bilim. */}
    <p className="mx-5 mt-2 text-[15px] font-medium text-[var(--c-label2)]">{`${t.learn.title}, ${t.learn.minutes(4)}`}</p>
    <h1 className="mx-5 mt-2 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] short:text-[34px] short:leading-[38px]">{t.article.h}</h1>
    <p className="mx-5 mt-4 text-[20px] font-medium leading-[28px]">{t.article.lead}</p>
    <ol className="mx-5 mt-7 space-y-5">
      {t.article.points.map((p, i) => (
        <li key={p} className="flex gap-3">
          <span className="w-6 shrink-0 text-[20px] font-extrabold leading-[26px] text-[var(--c-accent)]">{i + 1}</span>
          <span className="text-[17px] leading-[26px]">{p}</span>
        </li>
      ))}
    </ol>
    <p className="mx-5 mt-8 text-[13px] leading-[18px] text-[var(--c-label2)]">{t.article.sources}</p>
    <button className="mx-4 mt-6 flex w-[calc(100%-32px)] items-center gap-4 rounded-[24px] bg-[var(--c-card)] p-5 text-left active:bg-[var(--c-card-2)]">
      <IconTile>
        <Wind size={22} weight="fill" aria-hidden />
      </IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-[var(--c-label2)]">{t.article.next}</span>
        <span className="block text-[17px] font-bold">{t.learn.craving}</span>
      </span>
      <ArrowRight size={20} weight="bold" color="var(--c-accent)" aria-hidden />
    </button>
  </Screen>
);
};
