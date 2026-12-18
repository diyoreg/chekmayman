import { describe, expect, it } from 'vitest';
import { amount, calendarDays, dateText, dayMonthText, durationText, ruPlural, timeText, toCyrillic } from './index';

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
    // Аббревиатуры с окончаниями, Нью-Йорк, заглавный диграф.
    ['AQSh bozorining', 'АҚШ бозорининг'],
    ['AQShda', 'АҚШда'],
    ['JSSTning konvensiyasi', 'ЖССТнинг конвенцияси'],
    ['OʻRQ-844', 'ЎРҚ-844'],
    ['BHM', 'БҲМ'],
    ['Nyu-Yorkdagi paradga', 'Нью-Йоркдаги парадга'],
    ['Shu yerda', 'Шу ерда'],
    ['Oʻzbekistonda', 'Ўзбекистонда'],
    ['Chekmaymiz! chati', 'Chekmaymiz! чати'],
    ['Savollar: @chek_help', 'Саволлар: @chek_help'],
    ['Miyadagi retseptorlar', 'Миядаги рецепторлар'],
    ['2026-yil 1-sentabrdan, sentabr', '2026-йил 1-сентябрдан, сентябрь'],
    ['askar ratsioniga, retseptorlari', 'аскар рационига, рецепторлари'],
    ['konvensiyasiga, podyezdlari, profilda', 'конвенциясига, подъездлари, профилда'],
    ['Doll va Hill, mashʼallari', 'Долл ва Ҳилл, машъаллари'],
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

describe('даты этапов', () => {
  const now = new Date('2026-12-17T10:00:00+05:00');
  const next = new Date('2027-10-12T10:00:00+05:00');
  it('год только если он не текущий', () => {
    expect(dateText(new Date('2026-12-20T10:00:00+05:00'), 'uz', now, 'Asia/Tashkent')).toBe('20-dekabr');
    expect(dateText(next, 'uz', now, 'Asia/Tashkent')).toBe('2027-yil 12-oktabr');
    expect(dateText(next, 'uz-Cyrl', now, 'Asia/Tashkent')).toBe(`2027${NB}йил 12${NB}октябрь`);
    expect(dateText(next, 'ru', now, 'Asia/Tashkent')).toBe(`12${NB}октября 2027`);
  });
  it('календарные дни до запланированного отказа', () => {
    expect(calendarDays(now, new Date('2026-12-19T09:00:00+05:00'), 'Asia/Tashkent')).toBe(2);
    expect(calendarDays(now, new Date('2026-12-17T23:00:00+05:00'), 'Asia/Tashkent')).toBe(0);
  });
});
