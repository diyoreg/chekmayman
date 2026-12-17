import type { Unit } from './calc';
import type { Lang } from './lang';

// Форматирование на трёх языках. Числа везде с неразрывным пробелом (это делает fmt в calc.ts).

const NBSP = ' ';

const MONTHS: Record<Lang, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  'uz-Cyrl': ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};

/** День, месяц, год, часы и минуты в часовом поясе (по умолчанию в поясе устройства). */
export const dateParts = (d: Date, timeZone?: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour % 24, minute: +p.minute };
};

/** «25-noyabr», «25 ноябрь», «25 ноября». */
export const dayMonthText = (d: Date, lang: Lang, timeZone?: string) => {
  const { day, month } = dateParts(d, timeZone);
  const m = MONTHS[lang][month - 1];
  return lang === 'uz' ? `${day}-${m}` : `${day}${NBSP}${m}`;
};

/**
 * Дата с годом, если он не текущий: «2027-yil 12-oktabr», «2027 йил 12 октябрь», «12 октября 2027».
 * Этапы на годы вперёд без года читались бы как один и тот же день.
 */
export const dateText = (d: Date, lang: Lang, now: Date, timeZone?: string) => {
  const { year, day, month } = dateParts(d, timeZone);
  if (year === dateParts(now, timeZone).year) return dayMonthText(d, lang, timeZone);
  const m = MONTHS[lang][month - 1];
  if (lang === 'uz') return `${year}-yil ${day}-${m}`;
  if (lang === 'uz-Cyrl') return `${year}${NBSP}йил ${day}${NBSP}${m}`;
  return `${day}${NBSP}${m} ${year}`;
};

/** Сколько календарных дней между датами в поясе устройства: с 17-го 10:00 до 19-го 09:00 это 2 дня. */
export const calendarDays = (from: Date, to: Date, timeZone?: string) => {
  const a = dateParts(from, timeZone);
  const b = dateParts(to, timeZone);
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
};

/** «18:00». */
export const timeText = (d: Date, timeZone?: string) => {
  const { hour, minute } = dateParts(d, timeZone);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

const ruRules = new Intl.PluralRules('ru');
/** Русское множественное число: forms = [один, несколько, много]: «1 день, 2 дня, 5 дней». */
export const ruPlural = (n: number, forms: [string, string, string]) => {
  if (!Number.isInteger(n)) return forms[1]; // «2,5 года»
  const r = ruRules.select(n);
  return r === 'one' ? forms[0] : r === 'few' ? forms[1] : forms[2];
};

const UNITS: Record<Lang, Record<Unit | 'daqiqa', string | [string, string, string]>> = {
  uz: { soat: 'soat', kun: 'kun', hafta: 'hafta', oy: 'oy', yil: 'yil', daqiqa: 'daqiqa' },
  'uz-Cyrl': { soat: 'соат', kun: 'кун', hafta: 'ҳафта', oy: 'ой', yil: 'йил', daqiqa: 'дақиқа' },
  ru: {
    soat: ['час', 'часа', 'часов'],
    kun: ['день', 'дня', 'дней'],
    hafta: ['неделя', 'недели', 'недель'],
    oy: ['месяц', 'месяца', 'месяцев'],
    yil: ['год', 'года', 'лет'],
    daqiqa: ['минута', 'минуты', 'минут'],
  },
};

/** Подпись единицы к числу: «kun», «дня». В узбекском у единиц нет множественного числа после числа. */
export const unitWord = (n: number, unit: Unit | 'daqiqa', lang: Lang) => {
  const u = UNITS[lang][unit];
  return typeof u === 'string' ? u : ruPlural(n, u);
};

/** «5 kun», «5 дней»; дробь через запятую. */
export const amount = (n: number, unit: Unit | 'daqiqa', lang: Lang) => `${String(n).replace('.', ',')}${NBSP}${unitWord(n, unit, lang)}`;

/** Минуты в «5 kun 21 soat» / «5 дней 21 час». */
export const durationText = (min: number, lang: Lang) => {
  const days = Math.floor(min / 1440);
  const hours = Math.round((min - days * 1440) / 60);
  if (days === 0) return amount(hours, 'soat', lang);
  return hours ? `${amount(days, 'kun', lang)} ${amount(hours, 'soat', lang)}` : amount(days, 'kun', lang);
};
