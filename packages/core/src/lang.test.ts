import { describe, expect, it } from 'vitest';
import { BOT_TEXTS, LANGS, langFromTelegram } from './index';

describe('языки', () => {
  it('язык по умолчанию из Telegram: ru → русский, остальное → латиница', () => {
    expect(langFromTelegram('ru')).toBe('ru');
    expect(langFromTelegram('ru-RU')).toBe('ru');
    expect(langFromTelegram('uz')).toBe('uz');
    expect(langFromTelegram('en')).toBe('uz');
    expect(langFromTelegram(undefined)).toBe('uz');
  });

  it('у каждого текста бота есть все три языка', () => {
    for (const lang of LANGS) {
      expect(BOT_TEXTS[lang].start.length).toBeGreaterThan(0);
      expect(BOT_TEXTS[lang].open.length).toBeGreaterThan(0);
    }
  });

  it('письменности не смешаны, апострофы узбекской латиницы правильные, без интерпунктов', () => {
    const strip = (s: string) => s.replaceAll('Chekmayman!', '');
    const cyr = Object.values(BOT_TEXTS['uz-Cyrl']).map(strip).join(' ');
    const ru = Object.values(BOT_TEXTS.ru).map(strip).join(' ');
    const lat = Object.values(BOT_TEXTS.uz).join(' ');
    expect(cyr).not.toMatch(/[a-zA-Z]/);
    expect(ru).not.toMatch(/[a-zA-Z]/);
    expect(lat).not.toMatch(/[а-яА-ЯёЁ]/);
    expect(lat).not.toMatch(/[‘’'`]/); // только ʻ (U+02BB) и ʼ (U+02BC)
    for (const t of LANGS.map((l) => Object.values(BOT_TEXTS[l]).join(' '))) expect(t).not.toContain('·');
  });
});
