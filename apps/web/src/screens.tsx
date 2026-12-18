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
  ShareFat,
  FirstAidKit,
  MoonStars,
  Scales,
  GearSix,
  UserPlus,
  Wind,
} from '@phosphor-icons/react';
import { STAGES, calendarDays, currentStage, dateText, dayMonthText, daysOf, durationText, elapsed, fmt, fmtShort, isLongStage, perYear, smokeFree, stageKey, stageProgress, streakTotals, timeText, whileSmoking, type Stage, type StageView } from '@chekmayman/core';
import { RECORDS } from './data';
import { useLang, useT, type Dict } from './i18n';
import { getApp, recordCraving, saveHabit, showToast, useApp, useNow } from './store';
import { LINE_ICONS, STAGE_ICONS } from './stageIcons';
import { Bar, Card, Cover, HeadLink, IconTile, LargeTitle, LightButton, Orb, POSE_BREATH, poseProgress, PrimaryButton, Screen, SectionHead, STATIC, Tick, ToggleRow, BottomBar } from './ui';

const NB = '\u00A0';
const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));
const tg = () => (window as any).Telegram?.WebApp;
const params = new URLSearchParams(location.search);

/**
 * Всё, что экраны считают из привычки, серий и текущего времени. Счётчик и этапы идут от начала текущей
 * серии; деньги, сигареты и дни складываются из всех серий, так что срыв их не обнуляет.
 * paused: человек снова курит, счётчик стоит, пока он сам не начнёт заново.
 * planned: отказ запланирован, счётчик ждёт этой даты (clock: настоящее время, а не дата отказа).
 * Этапы: короткие от текущей серии, длинные от первой серии цепочки «одна-две» (longFrom).
 */
export const useModel = (stepMs = 1000) => {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const habit = app.habit!;
  const clock = useNow(stepMs);
  const paused = !app.quitAt;
  const planned = !!app.quitAt && app.quitAt.getTime() > clock.getTime() + 60_000;
  const quitAt = app.quitAt ?? clock;
  // Часы телефона могут отставать от даты отказа на секунды: счётчик не уходит в минус.
  const now = clock < quitAt ? quitAt : clock;
  const longFrom = app.streaks.longFrom ? new Date(app.streaks.longFrom) : null;
  const cur = stageProgress(quitAt, longFrom, now);
  const streak = streakTotals(app.streaks, app.quitAt, now);
  return {
    t, lang, habit, quitAt, now, clock, paused, planned, longFrom, streak,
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
  const { t, lang, habit, totals, el, cur, curStage, paused, planned, history, streak, now, clock, quitAt } = useModel(1000);
  const { cravings } = useApp();
  // До запланированного отказа: сколько осталось, крупно днями, в последние сутки часами.
  // Дни считаем календарные (с 17-го до 19-го это 2 дня, как считают люди), в последние сутки часы.
  const until = quitAt.getTime() - clock.getTime();
  const untilDays = calendarDays(clock, quitAt);
  const [untilNum, untilUnit] =
    until >= 86_400_000 && untilDays >= 1 ? [untilDays, t.units.days(untilDays)] : t.stage.title(Math.max(1, Math.ceil(until / 3_600_000)), 'soat').split(NB);
  const { reasons } = useApp();
  // «Начать сейчас» стирает запланированную дату: сообщение с отменой возвращает её.
  const startNow = async () => {
    const h = { perDay: habit.perDay, packPrice: habit.packPrice, packSize: habit.packSize, years: habit.years };
    const was = quitAt.toISOString();
    await saveHabit({ ...h, quitAt: clock.toISOString() });
    showToast(t.home.started, () => saveHabit({ ...h, quitAt: was }));
  };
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
        {planned ? (
          // Отказ запланирован: обратный отсчёт до даты и «начать сейчас», если человек готов раньше.
          <HomeOrb progress={0}>
            <div data-on-mesh className="text-[17px] font-medium">{t.home.planned}</div>
            <div className="mt-1 flex items-baseline justify-center">
              <span data-on-mesh className="text-[88px] font-extrabold leading-[0.9] tracking-[-0.02em]">{untilNum}</span>
              <span className="w-0 whitespace-nowrap">
                <span data-on-mesh className="ml-2 text-[28px] font-bold">{untilUnit}</span>
              </span>
            </div>
            <div data-on-mesh className="mt-3 text-[15px] font-medium">{`${dayMonthText(quitAt, lang)}, ${timeText(quitAt)}`}</div>
            <LightButton className="mt-6" onClick={startNow}>
              {t.home.startNow}
            </LightButton>
          </HomeOrb>
        ) : paused ? (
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

      {planned && (
        <>
          <SectionHead>{t.home.prep}</SectionHead>
          <Card className="px-5 py-1">
            <ol>
              {t.home.prepItems.map((x, i) => (
                <li key={x} className={`flex gap-3 py-4 ${i ? 'border-t-2 border-[var(--c-bg)]' : ''}`}>
                  <span className="w-5 shrink-0 text-[17px] font-extrabold leading-[23px] text-[var(--c-accent)]">{i + 1}</span>
                  <span className="text-[17px] leading-[23px]">{x}</span>
                </li>
              ))}
            </ol>
          </Card>
          <button onClick={() => go('reasons')} className="mx-4 mt-3 flex min-h-14 w-[calc(100%-32px)] items-center gap-3 rounded-[24px] bg-[var(--c-card)] px-5 py-3 text-left active:bg-[var(--c-card-2)]">
            <span className="flex-1 text-[17px] font-semibold">{reasons.length ? t.home.prepReasonsEdit : t.home.prepReasons}</span>
            <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />
          </button>
        </>
      )}

      {!paused && !planned && (
      <Card className="mt-4 p-5">
        <div className="flex items-baseline justify-between gap-3 text-[15px] text-[var(--c-label2)]">
          <span className="font-medium">{t.home.next}</span>
          <span>{dateText(cur.end, lang, now)}</span>
        </div>
        <div className="mt-1 text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{stageTitle(t, curStage)}</div>
        <div className="mt-1 text-[17px] leading-[23px]">{stageText(t, curStage)}</div>
        <div className="mt-3 text-[15px] font-semibold text-[var(--c-accent)]">{leftText(t, cur.end, now, cur.daysLeft)}</div>
      </Card>
      )}

      {/* После срыва здесь всё время без сигарет по всем попыткам, поэтому «Jami», а не «за это время».
          До запланированного отказа считать нечего: показываем, сколько сэкономит год. */}
      <SectionHead action={<HeadLink onClick={() => go('calc')}>{t.home.calc}</HeadLink>}>{history ? t.home.total : planned ? t.calc.title : t.home.meanwhile}</SectionHead>
      {planned && !history ? (
        <Card className="p-5">
          <div className="text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{`${fmt(perYear(habit))}${NB}${t.units.som}`}</div>
          <div className="mt-1 text-[15px] leading-5 text-[var(--c-label2)]">{t.calc.year}</div>
        </Card>
      ) : history ? (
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
  const { t, lang, habit, totals, el, history, streak, planned } = useModel(60_000);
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

      {/* До запланированного отказа этих цифр ещё нет. */}
      {!(planned && !history) && (
      <>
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
      </>
      )}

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
/** Дыхание: вдох 4 секунды, выдох 6, без задержек. Удлинённый выдох успокаивает; цикл совпадает с анимацией формы. */
const INHALE = 4;
const CYCLE = 10;
/** Первую минуту «Oʻtib ketdi» тональная: не зовём уйти с первой секунды. */
const CALM = 60;
/** Для снимков: ?tick=N задаёт прошедшие секунды; без него снимок стоит на 65-й, кнопка уже зелёная. */
const TICK = Number(params.get('tick') ?? 65);

export const Help = () => {
  const t = useT();
  const app = useApp();

  // Свои причины человека; пока их нет, общие, а деньги в них из его же цифр.
  const reasons = app.reasons.length ? app.reasons : t.help.reasons(Math.round(perYear(app.habit!) / 12 / 1000) * 1000);
  // На каждой смене вдоха и выдоха лёгкая вибрация Telegram.
  const [tick, setTick] = useState(STATIC ? TICK : 0);
  const [reason, setReason] = useState(0);
  const [busy, setBusy] = useState(false);
  const clock = useNow(60_000);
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
    const pos = tick % CYCLE;
    if (!STATIC && (pos === 0 || pos === INHALE)) tg()?.HapticFeedback?.impactOccurred?.('soft');
  }, [tick]);
  const pos = tick % CYCLE;
  const inhale = pos < INHALE;
  const phase = inhale ? t.help.inhale : t.help.exhale;
  const count = inhale ? INHALE - pos : CYCLE - pos;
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
  // Срыв возможен, только когда счётчик идёт: не на паузе и не до запланированного отказа.
  const canLapse = !!app.quitAt && app.quitAt.getTime() <= clock.getTime() + 60_000;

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
            {/* Блок постоянной ширины прижат к словам рядом: без двойного пробела. */}
            <Tick width="2.1em" align={leftTail ? 'right' : 'left'}>{timer}</Tick>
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

/** Поделиться результатом: окно выбора чата Telegram со ссылкой на бота. */
const shareStages = (text: string) => {
  const bot = getApp().botUsername;
  const link = bot ? `https://t.me/${bot}` : location.origin;
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
  if (tg()?.openTelegramLink) tg().openTelegramLink(url);
  else window.open(url, '_blank');
};

/** Значок этапа на круглой подложке: пройден (акцент), текущий (заливка акцентом), впереди (приглушён). */
export const StageIcon = ({ stage, state, size = 44 }: { stage: Stage; state: 'passed' | 'current' | 'upcoming'; size?: number }) => {
  const Icon = STAGE_ICONS[stageKey(stage)] ?? CheckCircle;
  // Впереди: контур; пройден: мягкая заливка; текущий: сплошной акцент. Различимо и без цвета.
  const cls =
    state === 'current'
      ? 'accent-fill'
      : state === 'passed'
        ? 'bg-[var(--c-accent-soft)] text-[var(--c-accent)]'
        : 'bg-transparent text-[var(--c-label2)] ring-2 ring-inset ring-[var(--c-fill-strong)]';
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${cls}`} style={{ width: size, height: size }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} weight={state === 'upcoming' ? 'regular' : LINE_ICONS.has(Icon) ? 'bold' : 'fill'} />
    </span>
  );
};

/** Строка этапа в списке: значок, название, дата справа, описание. */
const StageRow = ({ view, state, now, first, children }: { view: StageView; state: 'passed' | 'current' | 'upcoming'; now: Date | null; first?: boolean; children?: React.ReactNode }) => {
  const t = useT();
  const lang = useLang();
  const showDate = !!now;
  return (
    <li data-current={state === 'current' ? '' : undefined} className={`flex gap-4 py-4 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
      <StageIcon stage={view.stage} state={state} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-[17px] font-bold leading-[23px]">{stageTitle(t, view.stage)}</span>
          {showDate && <span className="shrink-0 text-[15px] text-[var(--c-label2)]">{dateText(view.end, lang, now)}</span>}
        </span>
        <span className="sr-only">{state === 'passed' ? t.stages.passed : state === 'current' ? t.stages.current : t.stages.upcoming}</span>
        <span className="mt-0.5 block text-[15px] leading-5 text-[var(--c-label2)]">{stageText(t, view.stage)}</span>
        {children}
      </span>
    </li>
  );
};

/** Ссылка на экран всех этапов. */
const AllStagesLink = () => {
  const t = useT();
  return (
    <button onClick={() => go('stages')} className="mx-4 mt-3 flex min-h-14 w-[calc(100%-32px)] items-center gap-3 rounded-[24px] bg-[var(--c-card)] px-5 py-3 text-left active:bg-[var(--c-card-2)]">
      <span className="flex-1 text-[17px] font-semibold">{t.health.allStages}</span>
      <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />
    </button>
  );
};

/** На паузе: какие этапы тело успело пройти в лучшей из попыток. Это было, и это не стирается. */
const reachedInBest = (bestMs: number) => currentStage(STAGES, new Date(0), new Date(bestMs)).passed;

export const Health = () => {
  const { t, lang, quitAt, cur, curStage, paused, planned, longFrom, streak, now } = useModel(60_000);
  if (paused || planned) {
    // До запланированного отказа: что принесут первые сутки и дни, с часом или датой.
    const first = planned ? [0, 3, 5, 7].map((i) => cur.views[i]) : [];
    const sameDay = (d: Date) => dayMonthText(d, lang) === dayMonthText(quitAt, lang);
    const reached = paused ? reachedInBest(streak.bestMs) : 0;
    const before = STAGES.slice(0, reached).filter((s) => stageText(t, s)).reverse().slice(0, 4);
    return (
      <Screen title={t.health.title}>
        <LargeTitle>{t.health.title}</LargeTitle>
        <Card className="p-5">
          <p className="text-[17px] leading-[23px]">{paused ? t.health.paused : t.health.planned(quitAt)}</p>
          {paused && (
            <PrimaryButton className="mt-5 w-full" onClick={() => go('restart')}>
              {t.home.restart}
            </PrimaryButton>
          )}
        </Card>
        {before.length > 0 && (
          <>
            <SectionHead>{t.health.before}</SectionHead>
            <Card className="px-5 py-1">
              <ol>
                {before.map((s, i) => (
                  <StageRow key={stageKey(s)} first={i === 0} view={{ stage: s, index: 0, from: quitAt, end: quitAt, passed: true }} state="passed" now={null} />
                ))}
              </ol>
            </Card>
          </>
        )}
        {first.length > 0 && (
          <>
            <SectionHead>{t.health.upcoming}</SectionHead>
            <Card className="px-5 py-3">
              {first.map((v, i) => (
                <Step key={stageKey(v.stage)} at={i === 0 ? 'first' : i === first.length - 1 ? 'last' : 'middle'} dot={<span className="relative mt-[16px] h-3 w-3 rounded-full border-2 border-[var(--c-label2)] bg-[var(--c-card)]" />}>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[20px] font-bold leading-7">{stageTitle(t, v.stage)}</span>
                    <span className="text-[15px] text-[var(--c-label2)]">{sameDay(v.end) ? timeText(v.end) : dateText(v.end, lang, now)}</span>
                  </span>
                  <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{stageText(t, v.stage)}</span>
                </Step>
              ))}
            </Card>
          </>
        )}
        <AllStagesLink />
      </Screen>
    );
  }
  // Ближайшие по времени этапы после текущего и последние пройденные: с двумя точками отсчёта порядок по датам.
  const byEnd = (a: StageView, b: StageView) => a.end.getTime() - b.end.getTime();
  const next = cur.views.filter((v) => !v.passed && v.index !== cur.index).sort(byEnd).slice(0, 3);
  const done = cur.views.filter((v) => v.passed && stageText(t, v.stage)).sort(byEnd).reverse().slice(0, 3);
  const keptLong = longFrom && longFrom.getTime() < quitAt.getTime();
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
            {/* После «одной-двух»: длинные этапы не начались заново, и это видно. */}
            {keptLong && <div className="mt-1 text-[15px] leading-5 text-[var(--c-label2)]">{t.health.longKept(longFrom)}</div>}
          </div>
          {/* Делиться пока нечем, пока не пройден первый этап. */}
          {cur.passed > 0 && (
            <button onClick={() => shareStages(t.health.shareText(daysOf(now.getTime() - quitAt.getTime()), cur.passed, STAGES.length))} aria-label={t.health.share} className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--c-fill)]">
              <ShareFat size={22} weight="bold" aria-hidden />
            </button>
          )}
        </div>
        <Bar value={(cur.passed + cur.fraction) / STAGES.length} className="mt-4" />
      </Card>

      <SectionHead action={<HeadLink onClick={() => go('stages')}>{t.health.all}</HeadLink>}>{t.health.upcoming}</SectionHead>
      <Card className="px-5 py-3">
        {/* Текущий этап первым и выделен: точка акцентом, полоса и сколько осталось. */}
        <Step at={next.length ? 'first' : 'last'} dot={<span className="accent-fill relative mt-[17px] h-3 w-3 rounded-full" />}>
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] font-extrabold leading-8">{stageTitle(t, curStage)}</span>
            <span className="text-[15px] text-[var(--c-label2)]">{dateText(cur.end, lang, now)}</span>
          </span>
          <span className="mt-1 block text-[17px] leading-[23px]">{stageText(t, curStage)}</span>
          <Bar value={cur.fraction} className="mt-3" />
          <span className="mt-2 block text-[15px] font-semibold text-[var(--c-accent)]">{leftText(t, cur.end, now, cur.daysLeft)}</span>
        </Step>
        {next.map((v, i) => (
          <Step key={stageKey(v.stage)} at={i === next.length - 1 ? 'last' : 'middle'} dot={<span className="relative mt-[16px] h-3 w-3 rounded-full border-2 border-[var(--c-label2)] bg-[var(--c-card)]" />}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-[20px] font-bold leading-7">{stageTitle(t, v.stage)}</span>
              <span className="text-[15px] text-[var(--c-label2)]">{dateText(v.end, lang, now)}</span>
            </span>
            <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{stageText(t, v.stage)}</span>
          </Step>
        ))}
      </Card>

      {/* Пройденные с датами: с двумя точками отсчёта порядок по дате иначе выглядел бы ошибкой. */}
      {done.length > 0 && (
        <>
          <SectionHead>{t.health.done}</SectionHead>
          <Card className="px-5 py-1">
            <ol>
              {done.map((v, i) => (
                <StageRow key={stageKey(v.stage)} first={i === 0} view={v} state="passed" now={now} />
              ))}
            </ol>
          </Card>
        </>
      )}
    </Screen>
  );
};

// ---------- Все этапы ----------

/**
 * Все 24 этапа двумя группами: первые недели (после сигареты идут заново) и месяцы и годы (идут от первой
 * даты, одна-две сигареты их не обнуляют). У каждого свой значок; текущий с полосой и сколько осталось.
 * На паузе пройденными отмечены этапы лучшей попытки, без дат.
 */
export const Stages = () => {
  const { t, cur, paused, planned, streak, now, quitAt, longFrom, history } = useModel(60_000);
  // Текущий этап может быть 15-м из 24: экран открывается на нём, а не на часах из первого дня.
  useEffect(() => {
    requestAnimationFrame(() => document.querySelector('[data-current]')?.scrollIntoView({ block: 'center' }));
  }, []);
  const reached = paused ? reachedInBest(streak.bestMs) : 0;
  const stateOf = (v: StageView): 'passed' | 'current' | 'upcoming' =>
    paused ? (v.index < reached ? 'passed' : 'upcoming') : v.passed ? 'passed' : v.index === cur.index && !planned ? 'current' : 'upcoming';
  // После срывов у групп разные точки отсчёта: пишем, от какой даты считается каждая.
  const shortNote = history ? `${t.stages.shortFrom(quitAt)} ${t.stages.shortNote}` : t.stages.shortNote;
  const longNote = history && longFrom ? `${t.stages.longFrom(longFrom)} ${t.stages.longNote}` : t.stages.longNote;
  const group = (long: boolean, title: string, note: string) => {
    const list = cur.views.filter((v) => isLongStage(v.stage) === long);
    return (
      <>
        <SectionHead>{title}</SectionHead>
        {/* На паузе правила групп ни к чему: этапы не идут. */}
        {!paused && <p className="-mt-1 mx-5 mb-3 text-[15px] leading-5 text-[var(--c-label2)]">{note}</p>}
        <Card className="px-5 py-1">
          <ol>
            {list.map((v, i) => {
              const state = stateOf(v);
              return (
                <StageRow key={stageKey(v.stage)} first={i === 0} view={v} state={state} now={paused ? null : now}>
                  {state === 'current' && (
                    <>
                      <Bar value={cur.fraction} className="mt-3" />
                      <span className="mt-2 block text-[15px] font-semibold text-[var(--c-accent)]">{leftText(t, cur.end, now, cur.daysLeft)}</span>
                    </>
                  )}
                </StageRow>
              );
            })}
          </ol>
        </Card>
      </>
    );
  };
  return (
    <Screen title={t.stages.title}>
      <h1 className="mx-5 mt-2 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] short:text-[32px] short:leading-9">{t.stages.title}</h1>
      {paused ? <p className="mx-5 mt-2 text-[15px] leading-5 text-[var(--c-label2)]">{t.stages.pausedNote}</p> : <div className="h-2" />}
      {group(false, t.stages.short, shortNote)}
      {group(true, t.stages.long, longNote)}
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

      <Card className="mt-3 py-1">
        <ToggleRow first title={t.community.show} note={t.community.showNote} checked={show} onChange={() => setShow(!show)} />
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
