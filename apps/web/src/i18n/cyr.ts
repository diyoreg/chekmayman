import { toCyrillic, type Lang } from '@chekmayman/core';
import { uz, type Dict } from './uz';

/**
 * Узбекская кириллица: мастер-текст через транслитерацию. Строки и результаты функций переводятся
 * целиком; единицы и даты, которые формирует core, уже приходят на нужном языке через LANG_OVERRIDE.
 */
const deep = (v: unknown): unknown => {
  if (typeof v === 'string') return toCyrillic(v);
  if (typeof v === 'function') return (...a: unknown[]) => deep((v as (...x: unknown[]) => unknown)(...a));
  if (Array.isArray(v)) return v.map(deep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]));
  return v;
};

export const cyr = deep(uz) as Dict;

/** Названия языков всегда на своём языке и своей письменностью. */
export const LANG_NAMES: Record<Lang, string> = { uz: 'Oʻzbekcha', 'uz-Cyrl': 'Ўзбекча', ru: 'Русский' };
