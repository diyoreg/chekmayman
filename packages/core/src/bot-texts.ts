import { amount } from './format';
import type { Lang } from './lang';
import { toCyrillic } from './translit';

// Тексты бота. Мастер: узбекская латиница, кириллица транслитерацией, русский переводом.
// start (приветствие, подпись к картинке) и описание бота в BotFather пишет Диёр: их не менять без него.
// Остальное ведёт агент; правки по узбекскому приходят от Диёра по мере вычитки специалистами.

const uz = {
  start:
    'Assalomu alaykum! Chekmayman! chekishni tashlashga yordam beradi: chekmagan vaqtingiz va tejagan pulingizni koʻrsatadi, qiyin paytda yoningizda boʻladi.\n\nBoshlash uchun ilovani oching.',
  startBack: (days: number) => `Chekmayotganingizga ${amount(days, 'kun', 'uz')} boʻldi. Davom etamiz!`,
  open: 'Ilovani ochish',
  stageDone: (title: string) => `Bosqich oʻtildi: ${title}`,
  stageNext: (title: string, date: string) => `Keyingisi: ${title}, ${date}.`,
  share: 'Ulashish',
  shareText: (title: string) => `Chekishni tashlayapman: «${title}» bosqichi ortda.`,
  checkin: 'Bugun qanday oʻtdi?',
  checkinOk: 'Chekmadim',
  checkinHard: 'Qiyin boʻldi',
  checkinLapse: 'Chekib qoʻydim',
  replyOk: (days: number) => `Barakalla, yana bir kun sigaretsiz. Jami: ${amount(days, 'kun', 'uz')}.`,
  replyHard: 'Qiyin kunlar oʻtib ketadi. Chekkingiz kelsa, ilovada nafas mashqini oching: istak 3–5 daqiqada pasayadi.',
  openHelp: 'Nafas mashqi',
  replyLapse: 'Bunday boʻladi. Ilovada belgilang: chekmagan kunlaringiz va tejalgan pul saqlanib qoladi.',
  openLapse: 'Ilovada belgilash',
  maintenance: 'Ilovada texnik ishlar ketmoqda. Birozdan keyin qaytib keling.',
  received: 'Xabaringiz yuborildi. Javobni shu yerda olasiz.',
  noSupport: 'Hozircha bot xabarlarga javob bermaydi. Ilovani oching.',
  reply: 'Chekmayman! jamoasidan javob:',
};

export type BotTexts = typeof uz;

const ru: BotTexts = {
  start:
    'Здравствуйте! Chekmayman! помогает бросить курить: показывает, сколько времени вы не курите и сколько денег сэкономили, и поддерживает в трудную минуту.\n\nЧтобы начать, откройте приложение.',
  startBack: (days) => `Вы не курите уже ${amount(days, 'kun', 'ru')}. Продолжаем!`,
  open: 'Открыть приложение',
  stageDone: (title) => `Этап пройден: ${title}`,
  stageNext: (title, date) => `Следующий: ${title}, ${date}.`,
  share: 'Поделиться',
  shareText: (title) => `Бросаю курить: этап «${title}» позади.`,
  checkin: 'Как прошёл день?',
  checkinOk: 'Без сигарет',
  checkinHard: 'Было тяжело',
  checkinLapse: 'Была сигарета',
  replyOk: (days) => `Отлично, ещё один день без сигарет. Всего: ${amount(days, 'kun', 'ru')}.`,
  replyHard: 'Тяжёлые дни проходят. Если тянет курить, откройте дыхание в приложении: тяга спадает за 3–5 минут.',
  openHelp: 'Дыхание',
  replyLapse: 'Так бывает. Отметьте в приложении: дни без сигарет и деньги сохранятся.',
  openLapse: 'Отметить в приложении',
  maintenance: 'В приложении идут технические работы. Загляните чуть позже.',
  received: 'Сообщение отправлено. Ответ придёт сюда.',
  noSupport: 'Пока бот не отвечает на сообщения. Откройте приложение.',
  reply: 'Ответ команды Chekmayman!:',
};

/** Кириллица: строки и результаты функций через транслитерацию; единицы из core уже приходят по-узбекски. */
const cyr = (Object.fromEntries(
  Object.entries(uz).map(([k, v]) => [k, typeof v === 'function' ? (...a: unknown[]) => toCyrillic((v as (...x: unknown[]) => string)(...a)) : toCyrillic(v)]),
) as unknown) as BotTexts;

export const BOT_TEXTS: Record<Lang, BotTexts> = { uz, 'uz-Cyrl': cyr, ru };
