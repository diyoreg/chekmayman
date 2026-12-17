// Три языка: узбекский на латинице 1995 (мастер-текст), узбекский на кириллице, русский.
export const LANGS = ['uz', 'uz-Cyrl', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);

/**
 * Язык по умолчанию из language_code Telegram: русский для ru, иначе латиница.
 * Кириллицу Telegram не различает (у узбекского один код uz), её выбирают в профиле.
 */
export const langFromTelegram = (code?: string): Lang => (code?.toLowerCase().startsWith('ru') ? 'ru' : 'uz');
