// Узбекская латиница 1995 → кириллица. Мастер-текст пишется латиницей, кириллица получается отсюда
// и проходит вычитку; слова, где правила не работают (заимствования), правятся словарём исключений.

const SINGLE: Record<string, string> = {
  a: 'а', b: 'б', d: 'д', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о',
  p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'ц', w: 'в',
  'ʼ': 'ъ',
};
// Порядок важен: сначала двухбуквенные сочетания.
const DOUBLE: Record<string, string> = { sh: 'ш', ch: 'ч', 'oʻ': 'ў', 'gʻ': 'ғ', yo: 'ё', yu: 'ю', ya: 'я', ye: 'е' };
const VOWELS = new Set('aeiouʻ'.split(''));

/** Слова целиком: заимствования и месяцы, где побуквенная замена ошибается. Ключ в нижнем регистре. */
const WORDS: Record<string, string> = {
  yanvar: 'январь', fevral: 'февраль', aprel: 'апрель', iyun: 'июнь', iyul: 'июль', sentabr: 'сентябрь',
  oktabr: 'октябрь', noyabr: 'ноябрь', dekabr: 'декабрь',
  profil: 'профиль',
  // Нью-Йорк: «yo» здесь не «ё».
  nyu: 'нью', york: 'йорк', yorkdagi: 'йоркдаги',
};

/**
 * Основы заимствований с окончанием: «sentabrdan» → «сентябрдан», «ratsioniga» → «рационига». Основа меняется
 * по словарю, окончание транслитерируется как обычно. Мягкий знак перед окончанием не пишется.
 */
const STEMS: Record<string, string> = {
  yanvar: 'январ', fevral: 'феврал', aprel: 'апрел', iyun: 'июн', iyul: 'июл', sentabr: 'сентябр',
  oktabr: 'октябр', noyabr: 'ноябр', dekabr: 'декабр', profil: 'профил',
  retseptor: 'рецептор', ratsion: 'рацион', konvensiya: 'конвенция', podyezd: 'подъезд',
};
const STEM_KEYS = Object.keys(STEMS).sort((a, b) => b.length - a.length);

/** Части, которые не транслитерируются: название бренда и чата сообщества, Telegram, @username и всё в фигурных скобках {…}. */
const KEEP = /(Chekmayman!?|Chekmaymiz!?|Telegram(?: ID)?|@[A-Za-z0-9_]+|\{[^}]*\})/;

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Аббревиатура заглавными и, возможно, окончание строчными: AQSh, AQShda, JSSTning, OʻRQ. «Sh» и «Ch»
 * одна буква. Слово с заглавной первой буквой-диграфом (Shu, Oʻzbekiston) сюда тоже попадает, и это верно.
 */
const ACRONYM = /^([A-Zʻ]{2,})([a-zʻʼ]*)$/;

const word = (w: string): string => {
  const acr = w.replace(/([SC])h/g, '$1H').match(ACRONYM);
  if (acr) {
    // Слово целиком (правило «э» зависит от соседних букв), заглавными только буквы аббревиатуры.
    const out = letters(w.toLowerCase());
    const n = letters(acr[1].toLowerCase()).length;
    return out.slice(0, n).toUpperCase() + out.slice(n);
  }
  const lower = w.toLowerCase();
  const isUpper = w !== lower && w.charAt(0) !== lower.charAt(0);
  if (WORDS[lower]) return isUpper ? upper(WORDS[lower]) : WORDS[lower];
  let out = letters(lower);
  const stem = STEM_KEYS.find((s) => lower.startsWith(s));
  if (stem) out = STEMS[stem] + out.slice(letters(stem).length);
  return isUpper ? upper(out) : out;
};

/** Побуквенная замена слова в нижнем регистре. */
function letters(lower: string) {
  let out = '';
  for (let i = 0; i < lower.length; ) {
    const two = lower.slice(i, i + 2);
    const ch = lower[i];
    if (DOUBLE[two]) {
      out += DOUBLE[two];
      i += 2;
    } else if (ch === 'e') {
      // «э» в начале слова и после гласной, иначе «е».
      out += i === 0 || VOWELS.has(lower[i - 1]) ? 'э' : 'е';
      i += 1;
    } else {
      out += SINGLE[ch] ?? ch;
      i += 1;
    }
  }
  return out;
}

export const toCyrillic = (text: string): string =>
  text
    .split(KEEP)
    .map((part, i) => (i % 2 ? part : part.replace(/[A-Za-zʻʼ]+/g, word)))
    .join('');
