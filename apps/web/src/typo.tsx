import type { ReactNode } from 'react';

/*
 * Типограф длинных текстов (статьи, правила чата, политика): строки не рвутся в неудобных местах.
 * Неразрывный пробел после слов из одной-двух букв (в, на, не, va, u) и между числом и словом за ним;
 * диапазоны «3–5» и короткие слова через дефис (oʻz-oʻzidan, чудо-средства, 24-maydan) не переносятся.
 * Текст в словарях не меняется: правила применяются при выводе.
 */

const L = 'A-Za-zА-Яа-яЁёЎўҚқҒғҲҳʻʼ';
const SHORT = new RegExp(`(^|[\\s(«„“])([${L}]{1,2}) `, 'g');
const NUM_WORD = /(\d) (?=[^\s\d–—-])/g;
const KEEP = new RegExp(`(\\d+(?:[.,]\\d+)?–\\d+(?:[.,]\\d+)?|[${L}\\d]+(?:-[${L}\\d]+)+)`);
/** Длиннее этого слово через дефис может переноситься: иначе вылезет за узкую колонку. */
const MAX_KEEP = 16;

export const typo = (text: string): ReactNode => {
  let s = text;
  // Дважды: подряд идущие короткие слова («и в 2006») делят между собой пробел.
  for (let i = 0; i < 2; i++) s = s.replace(SHORT, '$1$2 ');
  s = s.replace(NUM_WORD, '$1 ');
  const parts = s.split(KEEP);
  if (parts.length === 1) return s;
  return parts.map((p, i) =>
    i % 2 && p.length <= MAX_KEEP ? (
      <span key={i} className="whitespace-nowrap">
        {p}
      </span>
    ) : (
      p
    ),
  );
};
