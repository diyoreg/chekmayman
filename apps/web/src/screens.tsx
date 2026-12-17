import { useEffect, useState } from 'react';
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
  Minus,
  MoonStars,
  Plus,
  Scales,
  UserPlus,
  Wind,
} from '@phosphor-icons/react';
import { currentStage, dayMonth, duration, elapsed, fmt, fmtShort, perYear, sinceQuit, stageEnd, whileSmoking } from '@chekmayman/core';
import { HABIT, NOW, QUIT_AT, RECORDS, STAGES, T } from './data';
import { Bar, BottomBar, Card, Cover, HeadLink, IconTile, LargeTitle, LightButton, Orb, POSE_BREATH, poseProgress, PrimaryButton, Screen, SectionHead, STATIC, Switch, Tick } from './ui';

const L = T.lat;
const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));
const tg = () => (window as any).Telegram?.WebApp;
const params = new URLSearchParams(location.search);

const now = sinceQuit(HABIT, QUIT_AT, NOW);
const el = elapsed(QUIT_AT, NOW);
const cur = currentStage(STAGES, QUIT_AT, NOW);
const curStage = STAGES.at(cur.index)!;

/*
 * Шкала: счётчик 88–112/800, заголовок экрана 40/800, главное число карточки 28/800, секция 24/700,
 * значение 20/700, текст 17, вторичный 15, подпись 13.
 * Акцент только у действий и достигнутого прогресса. Белая капсула только на живой форме.
 * Цифры пропорциональные; то, что тикает, стоит в блоке постоянной ширины (Tick).
 */

/** Плитка «значение крупно, подпись под ним». */
const Stat = ({ value, label }: { value: string; label: string }) => (
  <div className="rounded-[24px] bg-[var(--c-card)] px-4 py-5">
    <div className="text-balance text-[20px] font-extrabold leading-[26px] tracking-[-0.01em]">{value}</div>
    <div className="mt-1 text-[15px] leading-5 text-[var(--c-label2)]">{label}</div>
  </div>
);

// ---------- Bugun ----------

// Светлая дуга на кромке формы показывает ту же долю пути до следующего этапа, что и карточка ниже.
const HOME_POSE = poseProgress(cur.fraction);
// Секунды тикают: выделяем их из готовой строки, чтобы поставить в блок постоянной ширины.
const [, hmsHead, hmsSeconds, hmsTail] = L.home.hms(el.hours, el.minutes, el.seconds).match(/^(.*\D)(\d+)(\D*)$/)!;
// Трёхзначный счёт дней должен оставаться внутри формы.
const daysSize = String(el.days).length > 2 ? 'clamp(68px, calc(68px + (100vw - 360px) * 0.6), 86px)' : 'clamp(88px, calc(88px + (100vw - 360px) * 0.8), 112px)';

export const Home = () => (
  <Screen title={L.tabs.home}>
    <h1 className="sr-only">{L.tabs.home}</h1>
    <div className="-mt-4">
      <Orb height="clamp(404px, calc(100vw + 50px), 440px)" pose={HOME_POSE}>
        <div data-on-mesh className="text-[17px] font-medium">{L.home.since}</div>
        {/* Число стоит по оси формы, «kun» висит справа на его базовой линии и ширины не занимает. */}
        <div className="mt-1 flex items-baseline justify-center">
          <span data-on-mesh className="font-extrabold leading-[0.9] tracking-[-0.02em]" style={{ fontSize: daysSize }}>
            {el.days}
          </span>
          <span className="w-0 whitespace-nowrap">
            <span data-on-mesh className="ml-2 text-[28px] font-bold">{L.home.days}</span>
          </span>
        </div>
        <div data-on-mesh className="mt-3 text-[15px] font-medium">
          {hmsHead}
          <Tick width="1.2em">{hmsSeconds}</Tick>
          {hmsTail}
        </div>
        <LightButton className="mt-6" onClick={() => go('help')}>
          {L.home.help}
        </LightButton>
      </Orb>
    </div>

    <Card className="mt-4 p-5">
      <div className="flex items-baseline justify-between gap-3 text-[15px] text-[var(--c-label2)]">
        <span className="font-medium">{L.home.next}</span>
        <span>{dayMonth(cur.end)}</span>
      </div>
      <div className="mt-1 text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{curStage.title}</div>
      <div className="mt-1 text-[17px] leading-[23px]">{curStage.text}</div>
      <div className="mt-3 text-[15px] font-semibold text-[var(--c-accent)]">{L.home.left(cur.daysLeft)}</div>
    </Card>

    <SectionHead action={<HeadLink onClick={() => go('calc')}>{L.home.calc}</HeadLink>}>{L.home.meanwhile}</SectionHead>
    <Card className="p-5">
      <div className="text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{`${fmtShort(now.money, L.home.mln)} ${L.home.unitSom}`}</div>
      <div className="mt-1 text-[15px] leading-5 text-[var(--c-label2)]">{L.home.saved.replace(`${L.home.unitSom} `, '')}</div>
    </Card>
    <div className="mx-4 mt-3 grid grid-cols-2 gap-3">
      <Stat value={`${now.cigs} ${L.home.unitTa}`} label={L.home.notSmoked} />
      <Stat value={`${Math.floor(now.timeMin / 60)} ${L.home.unitSoat}`} label={L.home.timeSaved} />
    </div>

    <Card className="mt-3 flex items-center gap-3 py-4 pl-5 pr-4">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-[var(--c-label2)]">{L.home.tipTitle}</span>
        <span className="mt-1 block text-[17px] leading-[23px]">{L.home.tip}</span>
      </span>
      <button aria-label={L.home.tipNext} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--c-fill)]">
        <ArrowClockwise size={20} weight="bold" aria-hidden />
      </button>
    </Card>
  </Screen>
);

// ---------- Sozlash, шаг 2 ----------

const Field = ({ label, value, unit, step, focus }: { label: string; value: string; unit: string; step?: boolean; focus?: boolean }) => (
  <div>
    <div className="px-1 text-[17px] font-medium leading-[22px]">{label}</div>
    <div className={`mt-2 flex h-14 items-center gap-1.5 rounded-full bg-[var(--c-fill)] pl-5 ${step ? 'pr-1' : 'pr-5'} ${focus ? 'ring-2 ring-[var(--c-accent)]' : ''}`}>
      <label className="flex h-full min-w-0 flex-1 items-center gap-1.5">
        <input
          className="w-0 min-w-0 flex-1 bg-transparent text-[22px] font-bold text-[var(--c-label)] outline-none"
          defaultValue={value}
          inputMode={step ? 'numeric' : 'decimal'}
          aria-label={label}
          size={1}
        />
        <span className="shrink-0 text-[17px] text-[var(--c-label2)]">{unit}</span>
      </label>
      {step && (
        <span className="ml-2 flex shrink-0 gap-1">
          <button className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--c-fill-strong)]" aria-label={`${label}: ${L.setup.less}`}>
            <Minus size={18} weight="bold" aria-hidden />
          </button>
          <button className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--c-fill-strong)]" aria-label={`${label}: ${L.setup.more}`}>
            <Plus size={18} weight="bold" aria-hidden />
          </button>
        </span>
      )}
    </div>
  </div>
);

export const Setup = () => (
  <Screen tabbar={false} bottom={92}>
    <div className="mx-5 mt-2 flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={2} aria-label={L.setup.step}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 2 ? 'bg-[var(--c-accent)]' : 'bg-[var(--c-fill-strong)]'}`} />
      ))}
    </div>
    <div className="mx-5 mt-4 text-[15px] font-medium text-[var(--c-label2)]">{L.setup.step}</div>
    {/* На невысоком экране заголовок шага меньше и поля плотнее: все четыре видны над кнопкой. */}
    <h1 className="mx-5 mt-1 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] short:text-[32px] short:leading-9">{L.setup.title}</h1>
    <p className="mx-5 mt-2 text-[17px] text-[var(--c-label2)]">{L.setup.sub}</p>
    <div className="mx-4 mt-7 space-y-5 short:mt-5 short:space-y-3.5">
      <Field label={L.setup.perDay} value="20" unit={L.home.unitTa} step />
      <Field label={L.setup.price} value={fmt(15000)} unit={L.home.unitSom} focus />
      <Field label={L.setup.pack} value="20" unit={L.home.unitTa} step />
      <Field label={L.setup.years} value="2" unit={L.setup.yil} step />
    </div>
    <BottomBar>
      <PrimaryButton className="w-full">
        {L.setup.next}
        <ArrowRight size={20} weight="bold" aria-hidden />
      </PrimaryButton>
    </BottomBar>
  </Screen>
);

// ---------- Ҳисоб-китоб (кириллица) ----------

const C = T.cyr.calc;

export const Calc = () => {
  const w = whileSmoking(HABIT);
  return (
    <Screen title={C.title}>
      <LargeTitle>{C.title}</LargeTitle>
      <Card className="p-5">
        <div className="text-[15px] font-medium text-[var(--c-label2)]">{C.year}</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-[40px] font-extrabold leading-[44px] tracking-[-0.03em]">{fmt(perYear(HABIT))}</span>
          <span className="text-[22px] font-bold">{C.som}</span>
        </div>
        <div className="mt-2 text-[15px] text-[var(--c-label2)]">{C.yearNote}</div>
      </Card>

      <SectionHead action={<HeadLink>{C.how}</HeadLink>}>{C.in21}</SectionHead>
      <div className="mx-4 grid grid-cols-2 gap-3">
        <Stat value={`${fmt(now.money)} ${C.som}`} label={C.money} />
        <Stat value={`${now.cigs} ${C.ta}`} label={C.cigs} />
        <Stat value={`${Math.floor(now.timeMin / 60)} ${C.soat}`} label={C.time} />
        <Stat value={`≈ ${duration(now.lifeMin, 'cyr')}`} label={C.life} />
      </div>
      <Card className="mt-3 grid grid-cols-2 gap-3 px-5 py-4 text-[17px]">
        {[
          [C.nicotine, `${fmt(now.nicotineMg)} ${C.mg}`],
          [C.tar, `${fmt(now.tarG)} ${C.g}`],
        ].map(([k, v]) => (
          <span key={k} className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[var(--c-label2)]">{k}</span>
            <span className="whitespace-nowrap font-bold">{v}</span>
          </span>
        ))}
      </Card>

      {/* Годы курения: одно крупное число и три коротких под ним. */}
      <SectionHead>{C.inYears}</SectionHead>
      <Card className="p-5">
        <div className="text-[15px] font-medium text-[var(--c-label2)]">{C.moneyShort}</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-[34px] font-extrabold leading-10 tracking-[-0.02em]">{fmt(w.money)}</span>
          <span className="text-[20px] font-bold">{C.som}</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 border-t-2 border-[var(--c-bg)] pt-4">
          {[
            [`${fmt(w.cigs)} ${C.ta}`, C.cigsShort],
            [`${fmt(w.tarG)} ${C.g}`, C.tar],
            [`≈ ${Math.round(w.timeMin / 1440)} ${C.kun}`, C.timeShort],
          ].map(([v, k]) => (
            <div key={k}>
              <div className="whitespace-nowrap text-[17px] font-bold">{v}</div>
              <div className="text-[13px] leading-[18px] text-[var(--c-label2)]">{k}</div>
            </div>
          ))}
        </div>
      </Card>
    </Screen>
  );
};

// ---------- Yordam: экран тяги ----------

const PHASES = [L.help.inhale, L.help.hold, L.help.exhale, L.help.hold];
const TOTAL = 300;
/** Первую минуту «Oʻtib ketdi» тональная: не зовём уйти с первой секунды. */
const CALM = 60;
/** Для снимков: ?tick=N задаёт прошедшие секунды; без него снимок стоит на 65-й, кнопка уже зелёная. */
const TICK = Number(params.get('tick') ?? 65);

export const Help = () => {
  // Цикл 4-4-4-4 совпадает с анимацией формы. На каждой смене фазы лёгкая вибрация Telegram.
  const [tick, setTick] = useState(STATIC ? TICK : 0);
  const [reason, setReason] = useState(1);
  useEffect(() => {
    // Во время дыхания свайп вниз не должен закрывать Mini App.
    tg()?.disableVerticalSwipes?.();
    if (STATIC) return () => tg()?.enableVerticalSwipes?.();
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    const r = setInterval(() => setReason((i) => (i + 1) % L.help.reasons.length), 15000);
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
  const [leftHead, leftTail] = L.help.left('\u0000').split('\u0000');

  return (
    <Screen tabbar={false} bottom={140}>
      <h1 className="mx-6 mt-1 text-center text-[24px] font-bold leading-7">{L.help.title}</h1>
      {/* Под заголовком причина самого человека, а не общая фраза. */}
      <div className="mx-8 mt-2 text-center">
        <div className="text-[13px] font-semibold leading-[18px] text-[var(--c-label2)]">{L.help.why}</div>
        <div className="mt-0.5 text-[17px] font-semibold leading-[23px]">{L.help.reasons.at(reason)}</div>
      </div>

      <div className="mt-1" role="timer" aria-label={`${phase}, ${L.help.left(timer)}`}>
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
        <PrimaryButton className="w-full" calm={tick < CALM}>
          {L.help.passed}
        </PrimaryButton>
        {/* Два равных тихих действия: ни одно не спорит с главным, «Chekib qoʻydim» без осуждения и без нажима. */}
        <div className="mt-1 grid grid-cols-2">
          <button className="h-12 rounded-full text-[17px] font-semibold">{L.help.chat}</button>
          <button className="h-12 rounded-full text-[17px] font-semibold text-[var(--c-label2)]">{L.help.lapse}</button>
        </div>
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
  const next = STAGES.slice(cur.index + 1, cur.index + 4);
  const done = STAGES.slice(0, cur.passed).filter((s) => s.text).reverse().slice(0, 3);
  return (
    <Screen title={L.health.title}>
      <LargeTitle>{L.health.title}</LargeTitle>
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          {/* Сводка цифрой; полная фраза остаётся для экранного диктора. */}
          <div>
            <div className="sr-only">{L.health.summary(cur.passed, STAGES.length)}</div>
            <div className="flex items-baseline gap-1" aria-hidden>
              <span className="text-[56px] font-extrabold leading-[56px] tracking-[-0.03em]">{cur.passed}</span>
              <span className="text-[24px] font-bold text-[var(--c-label2)]">{`/${STAGES.length}`}</span>
              <span className="ml-1 text-[17px] font-semibold text-[var(--c-label2)]">{L.health.unit}</span>
            </div>
            <div className="mt-2 text-[15px] leading-5 text-[var(--c-label2)]">{L.home.from}</div>
          </div>
          <button aria-label={L.health.share} className="-mr-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--c-fill)]">
            <Export size={22} weight="bold" aria-hidden />
          </button>
        </div>
        <Bar value={(cur.passed + cur.fraction) / STAGES.length} className="mt-4" />
      </Card>

      <SectionHead>{L.health.upcoming}</SectionHead>
      <Card className="px-5 py-3">
        {/* Текущий этап первым и выделен: точка акцентом, полоса и сколько осталось. */}
        <Step at="first" dot={<span className="relative mt-[17px] h-3 w-3 rounded-full bg-[var(--c-accent)]" />}>
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] font-extrabold leading-8">{curStage.title}</span>
            <span className="text-[15px] text-[var(--c-label2)]">{dayMonth(cur.end)}</span>
          </span>
          <span className="mt-1 block text-[17px] leading-[23px]">{curStage.text}</span>
          <Bar value={cur.fraction} className="mt-3" />
          <span className="mt-2 block text-[15px] font-semibold text-[var(--c-accent)]">{L.home.left(cur.daysLeft)}</span>
        </Step>
        {next.map((s, i) => (
          <Step key={s.title} at={i === next.length - 1 ? 'last' : 'middle'} dot={<span className="relative mt-[16px] h-3 w-3 rounded-full border-2 border-[var(--c-label2)] bg-[var(--c-card)]" />}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-[20px] font-bold leading-7">{s.title}</span>
              <span className="text-[15px] text-[var(--c-label2)]">{dayMonth(stageEnd(QUIT_AT, s))}</span>
            </span>
            <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{s.text}</span>
          </Step>
        ))}
      </Card>

      <SectionHead action={<HeadLink>{L.health.all}</HeadLink>}>{L.health.done}</SectionHead>
      <Card className="px-5 py-2">
        {done.map((s) => (
          <div key={s.title} className="flex items-start gap-3 py-3">
            <CheckCircle size={26} weight="fill" color="var(--c-accent)" className="shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block text-[17px] font-bold">{s.title}</span>
              <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{s.text}</span>
            </span>
          </div>
        ))}
      </Card>
    </Screen>
  );
};

// ---------- Jamoa ----------

export const Community = () => {
  const [show, setShow] = useState(params.get('show') === '1');
  return (
    <Screen title={L.community.title}>
      <LargeTitle>{L.community.title}</LargeTitle>
      <Card className="px-5 pb-2 pt-5">
        <div className="flex items-center gap-3">
          <IconTile size={52}>
            <ChatsCircle size={28} weight="fill" aria-hidden />
          </IconTile>
          <div className="min-w-0">
            <div className="text-[20px] font-bold leading-6">{L.community.chatName}</div>
            <div className="mt-0.5 text-[15px] leading-5 text-[var(--c-label2)]">{L.community.chatSub}</div>
          </div>
        </div>
        <PrimaryButton className="mt-5 w-full">{L.community.join}</PrimaryButton>
        <button className="mx-auto mt-1 block h-11 rounded-full px-4 text-[15px] font-semibold text-[var(--c-accent)]">{L.community.rules}</button>
      </Card>

      <SectionHead>{L.community.records}</SectionHead>
      <Card className="px-2 py-2">
        <ol>
          {RECORDS.map((r) => (
            <li key={r.rank} className="flex min-h-[52px] items-center gap-3 px-3">
              <span className="w-7 text-center text-[17px] font-bold text-[var(--c-label2)]">{r.rank}</span>
              <span className="min-w-0 flex-1 text-[17px] font-medium">{r.name}</span>
              <span className="text-[17px] font-bold">{`${r.days} ${L.community.daysCol}`}</span>
            </li>
          ))}
        </ol>
        <div className="mx-3 my-1 h-0.5 bg-[var(--c-bg)]" aria-hidden />
        {/* Своя строка: пока показ выключен, места в рейтинге нет и строка приглушена. */}
        <div data-you={show ? 'shown' : 'hidden'} className={`flex min-h-[52px] items-center gap-3 rounded-[18px] px-3 ${show ? 'bg-[var(--c-accent-soft)]' : 'text-[var(--c-label2)]'}`}>
          <span className="w-7 text-center text-[17px] font-bold">{show ? 37 : '—'}</span>
          <span className={`min-w-0 flex-1 text-[17px] ${show ? 'font-bold' : 'font-medium'}`}>{L.community.you}</span>
          <span className={`text-[17px] font-bold ${show ? 'text-[var(--c-accent)]' : ''}`}>{`${el.days} ${L.community.daysCol}`}</span>
        </div>
      </Card>

      <Card className="mt-3 flex items-center gap-3 py-2 pl-5 pr-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-medium">{L.community.show}</span>
          <span className="block text-[15px] leading-5 text-[var(--c-label2)]">{L.community.showNote}</span>
        </span>
        <Switch checked={show} onChange={() => setShow(!show)} label={L.community.show} />
      </Card>

      <button className="mx-4 mt-3 flex h-16 w-[calc(100%-32px)] items-center gap-3 rounded-[24px] bg-[var(--c-card)] px-5 text-left active:bg-[var(--c-card-2)]">
        <UserPlus size={24} weight="fill" aria-hidden />
        <span className="flex-1 text-[17px] font-semibold">{L.community.invite}</span>
        <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />
      </button>
    </Screen>
  );
};

// ---------- Bilim ----------

const TopicRow = ({ title, icon, min, read = false, first = false, onClick }: { title: string; icon: React.ReactNode; min: number; read?: boolean; first?: boolean; onClick?: () => void }) => (
  <button onClick={onClick} className="block w-full px-5 text-left">
    <span className={`flex min-h-[72px] items-center gap-4 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
      <IconTile>{icon}</IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-[22px]">{title}</span>
        <span className="mt-0.5 block text-[15px] leading-5 text-[var(--c-label2)]">{L.learn.minutes(min)}</span>
      </span>
      {read ? <CheckCircle size={24} weight="fill" color="var(--c-accent)" aria-hidden /> : <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />}
    </span>
  </button>
);

export const Learn = () => (
  <Screen title={L.learn.title}>
    <LargeTitle>{L.learn.title}</LargeTitle>
    {/* Обложка: галька бренда справа, слева на карточке надстрочник, заголовок и время чтения. */}
    <button className="mx-4 block w-[calc(100%-32px)] rounded-[24px] text-left">
      <Cover height={196} as="span">
        <span className="block max-w-[52%]">
          <span data-on-mesh className="block text-[15px] font-semibold text-[var(--c-label2)]">{L.learn.main}</span>
          <span data-on-mesh className="mt-1 block text-[28px] font-extrabold leading-8 tracking-[-0.01em]">{L.learn.craving}</span>
          <span data-on-mesh className="mt-2 block text-[15px] text-[var(--c-label2)]">{L.learn.minutes(3)}</span>
        </span>
      </Cover>
    </button>
    <SectionHead>{L.learn.topics}</SectionHead>
    <Card className="py-1">
      <TopicRow first title={L.learn.trap} icon={<CigaretteSlash size={22} weight="fill" aria-hidden />} min={4} read onClick={() => go('article')} />
      <TopicRow title={L.learn.harm} icon={<FirstAidKit size={22} weight="fill" aria-hidden />} min={6} />
      <TopicRow title={L.learn.law} icon={<Scales size={22} weight="fill" aria-hidden />} min={5} />
      <TopicRow title={L.learn.islam} icon={<MoonStars size={22} weight="fill" aria-hidden />} min={4} />
      <TopicRow title={L.learn.history} icon={<ClockCounterClockwise size={22} weight="fill" aria-hidden />} min={7} />
      <TopicRow title={L.learn.sources} icon={<Books size={22} weight="fill" aria-hidden />} min={2} />
    </Card>
  </Screen>
);

// ---------- Статья ----------

export const Article = () => (
  <Screen title={L.learn.title}>
    {/* Статья для чтения: без обложки, галька уже есть в Bilim. */}
    <p className="mx-5 mt-2 text-[15px] font-medium text-[var(--c-label2)]">{`${L.learn.title}, ${L.learn.minutes(4)}`}</p>
    <h1 className="mx-5 mt-2 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em] short:text-[34px] short:leading-[38px]">{L.article.h}</h1>
    <p className="mx-5 mt-4 text-[20px] font-medium leading-[28px]">{L.article.lead}</p>
    <ol className="mx-5 mt-7 space-y-5">
      {L.article.points.map((p, i) => (
        <li key={p} className="flex gap-3">
          <span className="w-6 shrink-0 text-[20px] font-extrabold leading-[26px] text-[var(--c-accent)]">{i + 1}</span>
          <span className="text-[17px] leading-[26px]">{p}</span>
        </li>
      ))}
    </ol>
    <p className="mx-5 mt-8 text-[13px] leading-[18px] text-[var(--c-label2)]">{L.article.sources}</p>
    <button className="mx-4 mt-6 flex w-[calc(100%-32px)] items-center gap-4 rounded-[24px] bg-[var(--c-card)] p-5 text-left active:bg-[var(--c-card-2)]">
      <IconTile>
        <Wind size={22} weight="fill" aria-hidden />
      </IconTile>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-[var(--c-label2)]">{L.article.next}</span>
        <span className="block text-[17px] font-bold">{L.learn.craving}</span>
      </span>
      <ArrowRight size={20} weight="bold" color="var(--c-accent)" aria-hidden />
    </button>
  </Screen>
);
