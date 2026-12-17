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
  retseptorlar: 'рецепторлар', retseptor: 'рецептор', profil: 'профиль', profilda: 'профилда',
};

/** Части, которые не транслитерируются: название бренда, Telegram и всё в фигурных скобках {…}. */
const KEEP = /(Chekmayman!?|Telegram(?: ID)?|\{[^}]*\})/;

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const word = (w: string): string => {
  const lower = w.toLowerCase();
  const isUpper = w !== lower && w.charAt(0) !== lower.charAt(0);
  if (WORDS[lower]) return isUpper ? upper(WORDS[lower]) : WORDS[lower];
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
  return isUpper ? upper(out) : out;
};

export const toCyrillic = (text: string): string =>
  text
    .split(KEEP)
    .map((part, i) => (i % 2 ? part : part.replace(/[A-Za-zʻʼ]+/g, word)))
    .join('');
