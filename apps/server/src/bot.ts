import { Bot, InlineKeyboard, type BotConfig, type Context } from 'grammy';
import { BOT_TEXTS, langFromTelegram } from '@chekmayman/core';

/** Бот: пока только /start с кнопкой Mini App. Поздравления и вечерняя проверка появятся на этапе 3. */
export const createBot = (token: string, webAppUrl: string, config?: BotConfig<Context>) => {
  const bot = new Bot(token, config);

  bot.command('start', async (ctx) => {
    const t = BOT_TEXTS[langFromTelegram(ctx.from?.language_code)];
    await ctx.reply(t.start, { reply_markup: new InlineKeyboard().webApp(t.open, webAppUrl) });
  });

  bot.catch((err) => console.error('bot error', err.error));
  return bot;
};

/** Вебхук и кнопка меню в чате с ботом. Вызывается при каждом запуске сервера. */
export const registerBot = async (bot: Bot, publicUrl: string, secret: string) => {
  await bot.api.setWebhook(`${publicUrl}/bot`, {
    secret_token: secret,
    allowed_updates: ['message', 'callback_query'],
  });
  await bot.api.setChatMenuButton({
    menu_button: { type: 'web_app', text: 'Chekmayman!', web_app: { url: `${publicUrl}/` } },
  });
};
