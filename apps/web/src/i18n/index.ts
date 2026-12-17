import { useSyncExternalStore } from 'react';
import type { Lang } from '@chekmayman/core';
import { cyr } from './cyr';
import { ru } from './ru';
import { uz, type Dict } from './uz';

export { LANG_NAMES } from './cyr';
export type { Dict };

export const DICTS: Record<Lang, Dict> = { uz, 'uz-Cyrl': cyr, ru };

// Текущий язык интерфейса. Меняется при выборе в первом запуске и в профиле, экраны подписаны через useT.
let lang: Lang = 'uz';
const subs = new Set<() => void>();

export const setLang = (l: Lang) => {
  if (l === lang) return;
  lang = l;
  document.documentElement.lang = l === 'ru' ? 'ru' : l === 'uz-Cyrl' ? 'uz-Cyrl' : 'uz';
  subs.forEach((f) => f());
};
export const getLang = () => lang;

const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));
export const useLang = () => useSyncExternalStore(subscribe, getLang);
export const useT = () => DICTS[useLang()];
