import type { Lang } from './lang';

// Черновик для этапа 0. Все тексты бота пройдут вычитку на этапе 4 (русский: Диёр, узбекский: ревьюер).
export const BOT_TEXTS: Record<Lang, { start: string; open: string }> = {
  uz: {
    start:
      'Assalomu alaykum! Chekmayman! chekishni tashlashga yordam beradi: chekmagan vaqtingiz va tejagan pulingizni koʻrsatadi, qiyin paytda yoningizda boʻladi.\n\nBoshlash uchun ilovani oching.',
    open: 'Ilovani ochish',
  },
  'uz-Cyrl': {
    start:
      'Ассалому алайкум! Chekmayman! чекишни ташлашга ёрдам беради: чекмаган вақтингиз ва тежаган пулингизни кўрсатади, қийин пайтда ёнингизда бўлади.\n\nБошлаш учун иловани очинг.',
    open: 'Иловани очиш',
  },
  ru: {
    start:
      'Здравствуйте! Chekmayman! помогает бросить курить: показывает, сколько времени вы не курите и сколько денег сэкономили, и поддерживает в трудную минуту.\n\nЧтобы начать, откройте приложение.',
    open: 'Открыть приложение',
  },
};
