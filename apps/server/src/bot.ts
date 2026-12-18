import { Bot, GrammyError, InlineKeyboard, type Api, type BotConfig, type Context } from 'grammy';
import { BOT_TEXTS, daysOf, isLang, langFromTelegram, streakTotals, type Lang } from '@chekmayman/core';
import type { Db } from './db';
import { getSetting, setSetting } from './db/settings';
import { loadMe } from './profile';

type Deps = {
  token: string;
  /** Адрес Mini App со слешем на конце. */
  webAppUrl: string;
  db?: Db;
  /** Telegram ID админов: служебные команды и сообщения «написать боту». */
  admins?: number[];
  config?: BotConfig<Context>;
  now?: () => Date;
};

/** Ссылка на экран Mini App для кнопки web_app: ?screen=help, ?screen=lapse. */
export const screenUrl = (webAppUrl: string, screen?: string) => (screen ? `${webAppUrl}?screen=${screen}` : webAppUrl);

/** Отправка, которая помнит, что человек остановил бота (403): дальше ему не пишем. */
export const deliver = async (db: Db | undefined, uid: number, send: () => Promise<unknown>) => {
  try {
    await send();
    return true;
  } catch (e) {
    if (e instanceof GrammyError && e.error_code === 403) {
      await db?.query('update users set blocked_at = now() where id = $1', [uid]);
      return false;
    }
    throw e;
  }
};

/** Дней без сигарет всего и в текущей серии. */
const smokeFreeDays = async (db: Db, uid: number, now: Date) => {
  const me = await loadMe(db, uid);
  const quitAt = me.habit?.quitAt ? new Date(me.habit.quitAt) : null;
  const counting = quitAt && quitAt <= now ? quitAt : null;
  const s = streakTotals(me.streaks, counting, now);
  return { total: daysOf(s.totalMs), current: daysOf(s.currentMs), counting: !!counting };
};

/**
 * Бот: /start с кнопкой Mini App, ответы на вечерний вопрос, «написать боту» (сообщения уходят админам,
 * их ответ возвращается человеку), служебные команды для админов. Поздравления и вечерний вопрос
 * рассылает планировщик (notify.ts).
 */
export const createBot = ({ token, webAppUrl, db, admins = [], config, now = () => new Date() }: Deps) => {
  const bot = new Bot(token, config);
  const isAdmin = (ctx: Context) => !!ctx.from && admins.includes(ctx.from.id);

  /** Язык человека: из профиля, иначе из Telegram. */
  const langOf = async (ctx: Context): Promise<Lang> => {
    const row = db && ctx.from ? (await db.query<{ lang: string }>('select lang from users where id = $1', [ctx.from.id])).rows[0] : undefined;
    return row && isLang(row.lang) ? row.lang : langFromTelegram(ctx.from?.language_code);
  };
  const maintenance = async (ctx: Context) => !!db && !isAdmin(ctx) && (await getSetting(db, 'maintenance', false));
  // Картинка приветствия (надпись «Chekmayman!» на белом, одна на все языки) лежит рядом с Mini App.
  // Первый раз Telegram скачивает её по адресу, дальше шлём file_id из ответа.
  let welcomePhoto: string | null = null;

  bot.command('start', async (ctx) => {
    const t = BOT_TEXTS[await langOf(ctx)];
    // Нажал /start снова: значит, бот ему снова нужен.
    await db?.query('update users set blocked_at = null where id = $1', [ctx.from!.id]);
    if (await maintenance(ctx)) return void (await ctx.reply(t.maintenance));
    const days = db ? await smokeFreeDays(db, ctx.from!.id, now()) : null;
    const kb = new InlineKeyboard().webApp(t.open, webAppUrl);
    if (days?.counting && days.current >= 1) return void (await ctx.reply(t.startBack(days.current), { reply_markup: kb }));
    try {
      const msg = await ctx.replyWithPhoto(welcomePhoto ?? `${webAppUrl}welcome.png`, { caption: t.start, reply_markup: kb });
      welcomePhoto ??= msg.photo?.at(-1)?.file_id ?? null;
    } catch (e) {
      if (e instanceof GrammyError && e.error_code === 403) throw e;
      // Картинка не дошла (адрес недоступен Telegram): приветствие текстом.
      await ctx.reply(t.start, { reply_markup: kb });
    }
  });

  // Свой Telegram ID: нужен, чтобы назначить админа (переменная ADMIN_IDS).
  bot.command('id', (ctx) => ctx.reply(`Telegram ID: ${ctx.from!.id}`));

  // ---------- Вечерний вопрос ----------

  bot.callbackQuery(/^ci:(ok|hard|lapse)$/, async (ctx) => {
    const t = BOT_TEXTS[await langOf(ctx)];
    await ctx.answerCallbackQuery();
    // Ответ выбран: кнопки убираем, чтобы не нажать второй раз.
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => {});
    const answer = ctx.match[1];
    if (answer === 'ok') {
      const days = db ? await smokeFreeDays(db, ctx.from.id, now()) : { total: 0 };
      await ctx.reply(t.replyOk(days.total));
    } else if (answer === 'hard') {
      await ctx.reply(t.replyHard, { reply_markup: new InlineKeyboard().webApp(t.openHelp, screenUrl(webAppUrl, 'help')) });
    } else {
      await ctx.reply(t.replyLapse, { reply_markup: new InlineKeyboard().webApp(t.openLapse, screenUrl(webAppUrl, 'lapse')) });
    }
  });

  // Остановил или снова запустил бота.
  bot.on('my_chat_member', async (ctx) => {
    const status = ctx.myChatMember.new_chat_member.status;
    if (status === 'kicked') await db?.query('update users set blocked_at = now() where id = $1', [ctx.from.id]);
    if (status === 'member') await db?.query('update users set blocked_at = null where id = $1', [ctx.from.id]);
  });

  // ---------- Служебные команды ----------

  bot.command('stats', async (ctx) => {
    if (!isAdmin(ctx) || !db) return;
    const r = (
      await db.query(`select
        (select count(*) from users)::int as users,
        (select count(*) from users where created_at > now() - interval '7 days')::int as new7,
        (select count(*) from users where seen_at > now() - interval '7 days')::int as active7,
        (select count(*) from habits where quit_at is not null and quit_at <= now())::int as counting,
        (select count(*) from habits where quit_at is null)::int as paused,
        (select count(*) from habits where quit_at > now())::int as planned,
        (select count(*) from lapses where at > now() - interval '7 days')::int as lapses7,
        (select count(*) from users where notify_stages)::int as notify,
        (select count(*) from users where checkin_at is not null)::int as checkin,
        (select count(*) from users where blocked_at is not null)::int as blocked`)
    ).rows[0];
    await ctx.reply(
      [
        `Пользователей: ${r.users} (новых за неделю ${r.new7}, заходили за неделю ${r.active7})`,
        `Не курят: ${r.counting}, на паузе: ${r.paused}, планируют: ${r.planned}`,
        `Срывов за неделю: ${r.lapses7}`,
        `Поздравления включены: ${r.notify}, вечерний вопрос: ${r.checkin}, остановили бота: ${r.blocked}`,
      ].join('\n'),
    );
  });

  // Рассылка: сначала предпросмотр с числом получателей, отправка только по кнопке.
  const pending = new Map<number, string>();
  const recipients = async () =>
    db ? (await db.query<{ id: number }>('select id from users where blocked_at is null order by id')).rows.map((r) => r.id) : [];

  bot.command('broadcast', async (ctx) => {
    if (!isAdmin(ctx) || !db) return;
    const text = ctx.match.trim();
    if (!text) return void (await ctx.reply('Напишите текст после команды: /broadcast текст рассылки'));
    pending.set(ctx.from!.id, text);
    const n = (await recipients()).length;
    await ctx.reply(`Разослать ${n} получателям?\n\n${text}`, {
      reply_markup: new InlineKeyboard().text('Отправить', 'bc:send').text('Отмена', 'bc:cancel'),
    });
  });

  bot.callbackQuery(/^bc:(send|cancel)$/, async (ctx) => {
    if (!isAdmin(ctx)) return void (await ctx.answerCallbackQuery());
    const text = pending.get(ctx.from.id);
    pending.delete(ctx.from.id);
    await ctx.answerCallbackQuery();
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => {});
    if (ctx.match[1] === 'cancel' || !text) return void (await ctx.reply('Рассылка отменена'));
    await ctx.reply('Рассылка началась');
    const admin = ctx.from.id;
    // В фоне: вебхук отвечает сразу, а Telegram пропускает около 30 сообщений в секунду.
    void broadcast(bot.api, db!, await recipients(), text)
      .then((r) => bot.api.sendMessage(admin, `Рассылка закончена: доставлено ${r.ok}, не доставлено ${r.failed}`))
      .catch((e) => console.error('broadcast', e));
  });

  bot.command('maintenance', async (ctx) => {
    if (!isAdmin(ctx) || !db) return;
    const arg = ctx.match.trim();
    if (arg === 'on' || arg === 'off') await setSetting(db, 'maintenance', arg === 'on');
    const on = await getSetting(db, 'maintenance', false);
    await ctx.reply(`Технические работы ${on ? 'включены' : 'выключены'}. Команды: /maintenance on, /maintenance off`);
  });

  // ---------- «Написать боту» ----------

  bot.on('message', async (ctx) => {
    if (ctx.chat.type !== 'private' || ctx.message.text?.startsWith('/')) return;
    const from = ctx.from.id;

    // Админ отвечает на пересланное сообщение: ответ уходит человеку.
    if (isAdmin(ctx)) {
      const reply = ctx.message.reply_to_message;
      if (!reply || !db) return;
      const row = (
        await db.query<{ user_id: number }>('select user_id from support_messages where admin_chat_id = $1 and admin_message_id = $2', [from, reply.message_id])
      ).rows[0];
      if (!row) return;
      const lang = (await db.query<{ lang: string }>('select lang from users where id = $1', [row.user_id])).rows[0]?.lang;
      const t = BOT_TEXTS[isLang(lang) ? lang : 'uz'];
      const ok = await deliver(db, row.user_id, async () => {
        if (ctx.message.text) await ctx.api.sendMessage(row.user_id, `${t.reply}\n\n${ctx.message.text}`);
        else {
          await ctx.api.sendMessage(row.user_id, t.reply);
          await ctx.api.copyMessage(row.user_id, ctx.chat.id, ctx.message.message_id);
        }
      });
      await ctx.reply(ok ? 'Ответ отправлен' : 'Не доставлено: человек остановил бота');
      return;
    }

    const t = BOT_TEXTS[await langOf(ctx)];
    if (!admins.length || !db) return void (await ctx.reply(t.noSupport));
    // Админу копия сообщения без имени отправителя: только Telegram ID и язык.
    for (const admin of admins) {
      try {
        await ctx.api.sendMessage(admin, `Сообщение от ${from} (${ctx.from.language_code ?? 'язык неизвестен'}). Ответьте на него, чтобы ответить человеку.`);
        const copy = await ctx.api.copyMessage(admin, ctx.chat.id, ctx.message.message_id);
        await db.query('insert into support_messages (admin_chat_id, admin_message_id, user_id) values ($1, $2, $3) on conflict do nothing', [admin, copy.message_id, from]);
      } catch (e) {
        console.error('support relay', e);
      }
    }
    await ctx.reply(t.received);
  });

  bot.catch((err) => console.error('bot error', err.error));
  return bot;
};

/** Рассылка всем, кто не остановил бота, около 20 сообщений в секунду. */
export const broadcast = async (api: Api, db: Db, ids: number[], text: string, pauseMs = 50) => {
  let ok = 0;
  let failed = 0;
  for (const id of ids) {
    try {
      (await deliver(db, id, () => api.sendMessage(id, text))) ? ok++ : failed++;
    } catch {
      failed++;
    }
    if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
  }
  return { ok, failed };
};

/** Вебхук, кнопка меню и списки команд. Вызывается при каждом запуске сервера. */
export const registerBot = async (bot: Bot, publicUrl: string, secret: string, admins: number[] = []) => {
  await bot.api.setWebhook(`${publicUrl}/bot`, {
    secret_token: secret,
    allowed_updates: ['message', 'callback_query', 'my_chat_member'],
  });
  await bot.api.setChatMenuButton({
    menu_button: { type: 'web_app', text: 'Chekmayman!', web_app: { url: `${publicUrl}/` } },
  });
  await bot.api.setMyCommands([{ command: 'start', description: 'Chekmayman!' }]);
  for (const admin of admins) {
    await bot.api
      .setMyCommands(
        [
          { command: 'start', description: 'Chekmayman!' },
          { command: 'stats', description: 'Статистика' },
          { command: 'broadcast', description: 'Рассылка: /broadcast текст' },
          { command: 'maintenance', description: 'Технические работы: on или off' },
          { command: 'id', description: 'Мой Telegram ID' },
        ],
        { scope: { type: 'chat', chat_id: admin } },
      )
      // Админ ещё не писал боту: Telegram не даст поставить команды для его чата.
      .catch(() => {});
  }
};
