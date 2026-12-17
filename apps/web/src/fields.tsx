import { useState } from 'react';
import { Minus, Plus } from '@phosphor-icons/react';
import { HABIT_DEFAULTS, dateParts, fmt, type HabitInput } from '@chekmayman/core';
import { useT } from './i18n';

/**
 * Поле ввода числа: капсула, единица сразу за числом, справа кнопки «меньше» и «больше».
 * hint: значение по умолчанию, а не ответ человека; приглушено, пока поле не тронули.
 */
const NumberField = ({
  label, value, onChange, unit, step, min, max, decimal = false, hint = false,
}: { label: string; value: number | null; onChange: (v: number | null) => void; unit: string; step?: number; min: number; max: number; decimal?: boolean; hint?: boolean }) => {
  const t = useT();
  const [text, setText] = useState(value === null ? '' : fmt(value));
  const [focus, setFocus] = useState(false);
  const [touched, setTouched] = useState(!hint);
  const bad = value === null || value < min || value > max;
  const commit = (v: number | null) => {
    setTouched(true);
    onChange(v);
    setText(v === null ? '' : fmt(v));
  };
  const parse = (s: string) => {
    const clean = s.replace(/[\s ]/g, '').replace(',', '.');
    if (!clean) return null;
    const n = Number(clean);
    return Number.isFinite(n) ? n : null;
  };
  const bump = (d: number) => commit(Math.min(max, Math.max(min, Math.round(((value ?? min) + d) * 2) / 2)));
  return (
    <div>
      <div className="px-1 text-[17px] font-medium leading-[22px]">{label}</div>
      <div className={`mt-2 flex h-14 items-center gap-1.5 rounded-full bg-[var(--c-field)] pl-5 ${step ? 'pr-1' : 'pr-5'} ${focus ? 'ring-2 ring-[var(--c-accent)]' : ''}`}>
        <label className="flex h-full min-w-0 flex-1 items-center gap-1.5">
          <input
            className={`min-w-0 bg-transparent text-[22px] font-bold outline-none ${touched || focus ? 'text-[var(--c-label)]' : 'text-[var(--c-label2)]'}`}
            style={{ width: `${Math.max(1, text.length) + 0.6}ch` }}
            value={text}
            inputMode={decimal ? 'decimal' : 'numeric'}
            aria-label={label}
            aria-invalid={bad}
            size={1}
            onFocus={() => setFocus(true)}
            onChange={(e) => {
              setTouched(true);
              setText(e.target.value);
              onChange(parse(e.target.value));
            }}
            onBlur={() => {
              setFocus(false);
              const v = parse(text);
              commit(v === null ? null : decimal ? Math.round(v * 2) / 2 : Math.round(v));
            }}
          />
          <span className="shrink-0 text-[17px] text-[var(--c-label2)]">{unit}</span>
          <span className="flex-1" aria-hidden />
        </label>
        {step && (
          <span className="ml-2 flex shrink-0 gap-1">
            <button type="button" onClick={() => bump(-step)} className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--c-fill-strong)]" aria-label={`${label}: ${t.common.less}`}>
              <Minus size={18} weight="bold" aria-hidden />
            </button>
            <button type="button" onClick={() => bump(step)} className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--c-fill-strong)]" aria-label={`${label}: ${t.common.more}`}>
              <Plus size={18} weight="bold" aria-hidden />
            </button>
          </span>
        )}
      </div>
    </div>
  );
};

export type HabitDraft = { perDay: number | null; packPrice: number | null; packSize: number | null; years: number | null };
/** Черновик формы: только четыре поля, без никотина и смолы, которые человек не вводит. */
export const habitDraft = (h?: Partial<HabitInput> | null): HabitDraft => {
  const v = { ...HABIT_DEFAULTS, ...h };
  return { perDay: v.perDay, packPrice: v.packPrice, packSize: v.packSize, years: v.years };
};
export const habitValid = (h: HabitDraft) =>
  h.perDay !== null && h.perDay >= 1 && h.perDay <= 100 &&
  h.packPrice !== null && h.packPrice >= 1000 && h.packPrice <= 1_000_000 &&
  h.packSize !== null && h.packSize >= 1 && h.packSize <= 50 &&
  h.years !== null && h.years >= 0 && h.years <= 70;

/** Четыре вводных калькулятора: в первом запуске и в профиле. */
export const HabitFields = ({ value, onChange, hint = false }: { value: HabitDraft; onChange: (h: HabitDraft) => void; hint?: boolean }) => {
  const t = useT();
  const o = t.onboarding;
  return (
    <div className="mx-4 space-y-5 short:space-y-3.5">
      <NumberField label={o.perDay} value={value.perDay} onChange={(perDay) => onChange({ ...value, perDay })} unit={t.units.ta} step={1} min={1} max={100} hint={hint} />
      <NumberField label={o.price} value={value.packPrice} onChange={(packPrice) => onChange({ ...value, packPrice })} unit={t.units.som} min={1000} max={1_000_000} hint={hint} />
      <NumberField label={o.pack} value={value.packSize} onChange={(packSize) => onChange({ ...value, packSize })} unit={t.units.ta} step={1} min={1} max={50} hint={hint} />
      <NumberField label={o.years} value={value.years} onChange={(years) => onChange({ ...value, years })} unit={o.yearsUnit} step={0.5} min={0} max={70} decimal hint={hint} />
    </div>
  );
};

// ---------- Дата отказа ----------

const pad = (n: number) => String(n).padStart(2, '0');
/** Дата и время в поясе устройства для полей <input type="date|time">. */
export const toInputs = (d: Date) => {
  const p = dateParts(d);
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
};
export const fromInputs = (date: string, time: string) => new Date(`${date}T${time || '00:00'}`);

export type QuitDraft = { mode: 'now' | 'earlier'; date: string; time: string };
export const quitDraft = (at?: Date | null, now = new Date()): QuitDraft => ({ mode: at ? 'earlier' : 'now', ...toInputs(at ?? now) });
/** Дата отказа из черновика; null, если дата пустая, в будущем или раньше min (последнего срыва). */
export const quitAtOf = (q: QuitDraft, now = new Date(), min?: Date | null): Date | null => {
  if (q.mode === 'now') return now;
  const d = fromInputs(q.date, q.time);
  if (Number.isNaN(d.getTime()) || d.getTime() > now.getTime() + 60_000) return null;
  // Поля точны до минуты, срыв до секунды: та же минута, что и срыв, считается допустимой.
  return min && d.getTime() < Math.floor(min.getTime() / 60_000) * 60_000 ? null : d;
};

/** Сегмент переключателя «Сейчас / Раньше»: один акцент на экране остаётся у главной кнопки. */
const Segment = ({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) => (
  <button
    type="button"
    role="radio"
    aria-checked={on}
    onClick={onClick}
    className={`h-11 flex-1 rounded-full text-[17px] font-semibold ${on ? 'bg-[var(--c-card-2)] text-[var(--c-label)] shadow-[0_1px_3px_rgba(0,0,0,0.25)]' : 'text-[var(--c-label2)]'}`}
  >
    {children}
  </button>
);

// min-w-0: у полей даты и времени в Chrome на Android своя минимальная ширина, без этого страница шире экрана.
const inputCls = 'h-14 w-full min-w-0 rounded-full bg-[var(--c-field)] px-5 text-[20px] font-bold text-[var(--c-label)] outline-none focus:ring-2 focus:ring-[var(--c-accent)]';

/** «Сейчас» или «раньше» с датой и временем. now: текущее время экрана (в демо замороженное). */
export const QuitFields = ({ value, onChange, now, allowNow = true, min = null }: { value: QuitDraft; onChange: (q: QuitDraft) => void; now: Date; allowNow?: boolean; min?: Date | null }) => {
  const t = useT();
  const o = t.onboarding;
  const at = quitAtOf(value, now, min);
  const wrong = value.mode === 'earlier' && at === null && !!value.date;
  const early = wrong && quitAtOf(value, now) !== null;
  const today = toInputs(now).date;
  return (
    <div className="mx-4">
      {allowNow && (
        <div role="radiogroup" className="flex gap-1 rounded-full bg-[var(--c-field)] p-1.5">
          <Segment on={value.mode === 'now'} onClick={() => onChange({ ...value, mode: 'now' })}>{o.quitNow}</Segment>
          <Segment on={value.mode === 'earlier'} onClick={() => onChange({ ...value, mode: 'earlier' })}>{o.quitEarlier}</Segment>
        </div>
      )}
      {value.mode === 'earlier' && (
        <div className={`${allowNow ? 'mt-4' : ''} grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3`}>
          <input type="date" aria-label={o.date} className={inputCls} value={value.date} min={min ? toInputs(min).date : undefined} max={today} onChange={(e) => onChange({ ...value, date: e.target.value })} />
          <input type="time" aria-label={o.time} className={inputCls} value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} />
        </div>
      )}
      {wrong ? (
        <p role="alert" className="mt-3 px-1 text-[15px] font-medium text-[var(--c-danger)]">
          {early ? o.beforeLapse : o.future}
        </p>
      ) : (
        at && <p className="mt-3 px-1 text-[15px] text-[var(--c-label2)]">{o.startsAt(at)}</p>
      )}
    </div>
  );
};
