import { describe, expect, it } from 'vitest';
import { amount, dayMonthText, durationText, ruPlural, timeText, toCyrillic } from './index';

const NB = ' ';

describe('транслитерация в кириллицу', () => {
  // Эталон: кириллица прототипа, вычитанная ревьюером.
  it.each([
    ['Hisob-kitob', 'Ҳисоб-китоб'],
    ['Tejalgan pul', 'Тежалган пул'],
    ['Chekilmagan sigaretlar', 'Чекилмаган сигаретлар'],
    ['Uzaygan umr', 'Узайган умр'],
    ['Chekkan 2 yilingizda', 'Чеккан 2 йилингизда'],
    ['Bir yilda tejaysiz', 'Бир йилда тежайсиз'],
    ['Qanday hisoblanadi?', 'Қандай ҳисобланади?'],
    ['Sogʻliq', 'Соғлиқ'],
    ['Yordam', 'Ёрдам'],
    ['Jamoa', 'Жамоа'],
    ['soʻm', 'сўм'],
    ['meʼyorga', 'меъёрга'],
    ['Taʼm va hidni yaxshiroq sezasiz', 'Таъм ва ҳидни яхшироқ сезасиз'],
    ['Eng muhimi', 'Энг муҳими'],
    ['25-noyabr', '25-ноябрь'],
    ['Miyadagi retseptorlar', 'Миядаги рецепторлар'],
    ['Chekmayman! ilovasi', 'Chekmayman! иловаси'],
  ])('%s → %s', (lat, cyr) => expect(toCyrillic(lat)).toBe(cyr));
});

describe('формат на трёх языках', () => {
  const d = new Date('2026-11-25T18:00:00+05:00');
  it('даты: узбекская латиница, кириллица и русский', () => {
    expect(dayMonthText(d, 'uz', 'Asia/Tashkent')).toBe('25-noyabr');
    expect(dayMonthText(d, 'uz-Cyrl', 'Asia/Tashkent')).toBe(`25${NB}ноябрь`);
    expect(dayMonthText(d, 'ru', 'Asia/Tashkent')).toBe(`25${NB}ноября`);
    expect(timeText(d, 'Asia/Tashkent')).toBe('18:00');
    expect(timeText(new Date('2026-11-25T00:05:00+05:00'), 'Asia/Tashkent')).toBe('00:05');
  });

  it('русское множественное число', () => {
    expect([1, 2, 5, 11, 21, 22, 25].map((n) => ruPlural(n, ['день', 'дня', 'дней']))).toEqual(['день', 'дня', 'дней', 'дней', 'день', 'дня', 'дней']);
    expect(amount(2.5, 'yil', 'ru')).toBe(`2,5${NB}года`);
    expect(amount(5, 'yil', 'ru')).toBe(`5${NB}лет`);
    expect(amount(5, 'yil', 'uz')).toBe(`5${NB}yil`);
  });

  it('длительность', () => {
    expect(durationText(8460, 'uz')).toBe(`5${NB}kun 21${NB}soat`);
    expect(durationText(8460, 'uz-Cyrl')).toBe(`5${NB}кун 21${NB}соат`);
    expect(durationText(8460, 'ru')).toBe(`5${NB}дней 21${NB}час`);
    expect(durationText(120, 'ru')).toBe(`2${NB}часа`);
  });
});
