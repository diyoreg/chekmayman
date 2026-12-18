import { beforeEach, describe, expect, it } from 'vitest';
import { dateParts } from '@chekmayman/core';
import { createApi } from './api';
import { createApp } from './app';
import { signInitData } from './auth';
import { createBot } from './bot';
import { migrate, type Db } from './db';
import { memoryDb } from './db/pglite';
import { runTick } from './notify';

/*
 * Бот на подменённом времени: Bot API не ходит в сеть, все исходящие вызовы записываются вместе с
 * «текущим» временем планировщика. Время сдвигается проходами runTick, как раз в 10 минут на сервере.
 */

const TOKEN = '123456:test-token';
const ADMIN = 7;
const TZ = 'Asia/Tashkent';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NB = ' ';
const URL = 'https://test.example/';

const botInfo = {
  id: 1, is_bot: true, first_name: 'Chekmayman!', username: 'chekmayman_test_bot',
  can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false,
  can_connect_to_business: false, has_main_web_app: false,
};

type Call = { method: string; payload: any; at: number };

let db: Db;
let app: ReturnType<typeof createApp>;
let bot: ReturnType<typeof createBot>;
let calls: Call[];
let clock: number;
let blocked: Set<number>;
let msgId: number;

beforeEach(async () => {
  db = await memoryDb();
  await migrate(db);
  calls = [];
  clock = Date.now();
  blocked = new Set();
  msgId = 100;
  bot = createBot({ token: TOKEN, webAppUrl: URL, db, admins: [ADMIN], support: 'support_test', config: { botInfo: botInfo as any }, now: () => new Date(clock) });
  bot.api.config.use(async (_prev, method, payload: any) => {
    calls.push({ method, payload, at: clock });
    if (blocked.has(payload?.chat_id)) return { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' } as any;
    const msg = { message_id: ++msgId, date: 0, chat: { id: payload.chat_id, type: 'private' } };
    if (method === 'sendPhoto') return { ok: true, result: { ...msg, photo: [{ file_id: 'small', width: 90, height: 51 }, { file_id: 'welcome-id', width: 1280, height: 720 }] } } as any;
    return { ok: true, result: method === 'sendMessage' || method === 'copyMessage' ? msg : true } as any;
  });
  app = createApp({ staticRoot: '.', api: createApi({ db, botToken: TOKEN, admins: [ADMIN], botUsername: () => 'chekmayman_test_bot' }) });
});

const call = (method: string, path: string, body?: unknown, token?: string) =>
  app.request(`/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const login = async (id: number) => {
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, language_code: 'ru' }) }, TOKEN);
  return (await (await call('POST', '/auth', { initData })).json()) as any;
};
/** Первый запуск: бросил в quitAt, русский, Ташкент. */
const onboard = async (id: number, quitAt: Date, lang = 'ru') => {
  const { token } = await login(id);
  const habit = { quitAt: quitAt.toISOString(), perDay: 20, packPrice: 20000, packSize: 20, years: 5 };
  expect((await call('POST', '/onboarding', { lang, tz: TZ, consent: { health: true, transfer: true, adult: true }, habit }, token)).status).toBe(201);
  return token as string;
};

/** Проходы планировщика каждые step от from до to. */
const run = async (from: number, to: number, step = 10 * MIN) => {
  for (clock = from; clock <= to; clock += step) await runTick({ db, api: bot.api, webAppUrl: URL, botUsername: 'chekmayman_test_bot', now: new Date(clock) });
};
const sent = (chat: number) => calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === chat);
const localHour = (at: number) => dateParts(new Date(at), TZ).hour;

let upd = 0;
const from = (id: number) => ({ id, is_bot: false, first_name: 'A', language_code: 'ru' });
const message = (id: number, text: string, extra: object = {}) =>
  bot.handleUpdate({
    update_id: ++upd,
    message: {
      message_id: ++msgId, date: 0, text, chat: { id, type: 'private', first_name: 'A' }, from: from(id),
      ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}),
      ...extra,
    },
  } as any);
/** Сообщение в группе сообщества: чат группы, отправитель человек. */
const groupMessage = (user: number, text: string) =>
  bot.handleUpdate({
    update_id: ++upd,
    message: {
      message_id: ++msgId, date: 0, text, chat: { id: -100500, type: 'supergroup', title: 'Chekmaymiz!' }, from: from(user),
      ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}),
    },
  } as any);
const press = (id: number, data: string) =>
  bot.handleUpdate({
    update_id: ++upd,
    callback_query: { id: String(++upd), from: from(id), chat_instance: 'c', data, message: { message_id: 1, date: 0, chat: { id, type: 'private' } } },
  } as any);

describe('поздравления с этапами', () => {
  it('путь до «1 недели»: пять поздравлений по порядку, только днём по Ташкенту, без повторов', async () => {
    const start = Date.now();
    await onboard(42, new Date(start));
    await run(start, start + 7 * DAY + 13 * HOUR);

    const msgs = sent(42);
    expect(msgs.map((m) => m.payload.text.split('\n')[0])).toEqual(
      [`1${NB}день`, `2${NB}дня`, `3${NB}дня`, `5${NB}дней`, `1${NB}неделя`].map((x) => `<b>Этап пройден: ${x}</b>`),
    );
    const ends = [1, 2, 3, 5, 7].map((d) => start + d * DAY);
    msgs.forEach((m, i) => {
      expect(localHour(m.at)).toBeGreaterThanOrEqual(9);
      expect(localHour(m.at)).toBeLessThan(21);
      // Не раньше этапа и не позже утра после него.
      expect(m.at).toBeGreaterThanOrEqual(ends[i]);
      expect(m.at - ends[i]).toBeLessThan(12 * HOUR + 10 * MIN);
    });
    // Описание этапа, следующий этап, «Поделиться» и кнопка на экран всех этапов.
    const week = msgs.at(-1)!.payload;
    expect(week.text).toContain('Тяга ещё сильная, это нормально.');
    expect(week.text).toContain(`Следующий: 10${NB}дней`);
    const [[share], [open]] = week.reply_markup.inline_keyboard;
    expect(share.text).toBe('Поделиться');
    expect(decodeURIComponent(share.url)).toContain('https://t.me/share/url?url=https://t.me/chekmayman_test_bot');
    expect(decodeURIComponent(share.url)).toContain(`этап «1${NB}неделя» позади`);
    expect(open.web_app.url).toBe(`${URL}?screen=stages`);
    expect(week.parse_mode).toBe('HTML');
  });

  it('этап ночью: поздравление в 9:00 по Ташкенту, а не в 3:00', async () => {
    // Последние 3:00 по Ташкенту (UTC+5) в прошлом: этап «1 день» придётся на 3:00 завтра.
    const now = Date.now();
    let quit = Math.floor((now + 5 * HOUR) / DAY) * DAY - 5 * HOUR + 3 * HOUR;
    if (quit > now) quit -= DAY;
    await onboard(42, new Date(quit));
    await run(quit + DAY - HOUR, quit + DAY + 8 * HOUR);
    const [m] = sent(42);
    expect(m.payload.text).toContain(`Этап пройден: 1${NB}день`);
    expect(localHour(m.at)).toBe(9);
    expect(m.at - (quit + DAY)).toBeLessThan(6 * HOUR + 10 * MIN);
  });

  it('бросил давно: старые этапы не сыплются, поздравление только со следующим', async () => {
    const start = Date.now();
    await onboard(42, new Date(start - 40 * DAY));
    await run(start, start + 2 * DAY, 30 * MIN);
    expect(sent(42)).toEqual([]);
  });

  it('выключенные поздравления и остановленный бот: не пишем', async () => {
    const start = Date.now();
    const token = await onboard(42, new Date(start));
    await call('PATCH', '/me', { notifyStages: false }, token);
    await onboard(43, new Date(start));
    blocked.add(43);
    await run(start + DAY, start + 2 * DAY, 30 * MIN);
    expect(sent(42)).toEqual([]);
    // Одна попытка: Telegram ответил 403, дальше человеку не пишем.
    expect(sent(43)).toHaveLength(1);
    expect((await db.query('select blocked_at from users where id = 43')).rows[0].blocked_at).not.toBeNull();
    await run(start + 2 * DAY, start + 4 * DAY, 30 * MIN);
    expect(sent(43)).toHaveLength(1);
  });

  it('после «одной-двух» короткие этапы поздравляются заново, длинные не повторяются', async () => {
    const start = Date.now();
    const token = await onboard(42, new Date(start));
    await run(start, start + 2 * DAY + 13 * HOUR, 30 * MIN);
    expect(sent(42)).toHaveLength(2); // 1 и 2 дня
    expect((await call('POST', '/lapse', { kind: 'slip' }, token)).status).toBe(201);
    // Срыв записан «сейчас» по настоящим часам, новая серия идёт от него.
    // Первое поздравление после срыва снова «1 день». Днём к концу прогона успевает и «2 дня», ночью нет.
    await run(Date.now() + DAY, Date.now() + 2 * DAY, 30 * MIN);
    expect(sent(42)[2].payload.text).toContain(`Этап пройден: 1${NB}день`);
  });
});

describe('вечерний вопрос', () => {
  it('в выбранное время раз в день, ответы ведут в нужные экраны', async () => {
    const token = await onboard(42, new Date(Date.now() - 3 * DAY));
    expect((await call('PATCH', '/me', { checkinAt: '21:00' }, token)).status).toBe(200);
    // С ближайшего полудня по Ташкенту двое суток: ровно два вечера.
    const start = Math.ceil((Date.now() + 5 * HOUR) / DAY) * DAY - 5 * HOUR + 12 * HOUR;
    await run(start, start + 2 * DAY);
    const asks = sent(42).filter((m) => m.payload.text === 'Как прошёл день?');
    expect(asks).toHaveLength(2);
    for (const a of asks) {
      const p = dateParts(new Date(a.at), TZ);
      expect(p.hour * 60 + p.minute).toBeGreaterThanOrEqual(21 * 60);
      expect(p.hour * 60 + p.minute).toBeLessThan(21 * 60 + 10);
    }
    expect(asks[0].payload.reply_markup.inline_keyboard.flat().map((b: any) => b.text)).toEqual(['Без сигарет', 'Было тяжело', 'Была сигарета']);

    clock = Date.now();
    await press(42, 'ci:ok');
    expect(sent(42).at(-1)!.payload.text).toBe(`Отлично, ещё один день без сигарет. Всего: 3${NB}дня.`);
    await press(42, 'ci:lapse');
    expect(sent(42).at(-1)!.payload.reply_markup.inline_keyboard[0][0].web_app.url).toBe(`${URL}?screen=lapse`);
    await press(42, 'ci:hard');
    expect(sent(42).at(-1)!.payload.reply_markup.inline_keyboard[0][0].web_app.url).toBe(`${URL}?screen=help`);
    // После ответа кнопки у вопроса убираются.
    expect(calls.filter((c) => c.method === 'editMessageReplyMarkup')).toHaveLength(3);
  });

  it('на паузе (снова курит) и до запланированного отказа не спрашиваем', async () => {
    const start = Date.now();
    const token = await onboard(42, new Date(start - DAY));
    await call('PATCH', '/me', { checkinAt: '21:00' }, token);
    await call('POST', '/lapse', { kind: 'relapse' }, token);
    await run(start, start + DAY);
    expect(sent(42)).toEqual([]);
  });
});

describe('команды и сообщения', () => {
  it('/start: язык из профиля, вернувшемуся сколько дней он не курит', async () => {
    clock = Date.now();
    // Новому: картинка с приветствием; второй раз картинка уходит по file_id, без скачивания.
    await message(50, '/start');
    const photos = () => calls.filter((c) => c.method === 'sendPhoto');
    expect(photos()[0].payload.photo).toBe(`${URL}welcome.png`);
    expect(photos()[0].payload.caption).toContain('Здравствуйте');
    expect(photos()[0].payload.reply_markup.inline_keyboard[0][0].web_app.url).toBe(URL);
    await message(52, '/start');
    expect(photos()[1].payload.photo).toBe('welcome-id');
    await onboard(51, new Date(Date.now() - 4 * DAY - HOUR), 'uz');
    await message(51, '/start');
    expect(sent(51)[0].payload.text).toBe(`Chekmayotganingizga 4${NB}kun boʻldi. Davom etamiz!`);
    expect(sent(51)[0].payload.reply_markup.inline_keyboard[0][0].web_app.url).toBe(URL);
    await message(51, '/id');
    expect(sent(51)[1].payload.text).toBe('Telegram ID: 51');
  });

  it('остановил бота и запустил снова: отметка снимается', async () => {
    await onboard(42, new Date());
    const member = (status: string) =>
      bot.handleUpdate({
        update_id: ++upd,
        my_chat_member: {
          chat: { id: 42, type: 'private' }, from: from(42), date: 0,
          old_chat_member: { status: 'member', user: botInfo }, new_chat_member: { status, user: botInfo, ...(status === 'kicked' ? { until_date: 0 } : {}) },
        },
      } as any);
    await member('kicked');
    expect((await db.query('select blocked_at from users where id = 42')).rows[0].blocked_at).not.toBeNull();
    await member('member');
    expect((await db.query('select blocked_at from users where id = 42')).rows[0].blocked_at).toBeNull();
  });

  it('служебные команды только для админа: статистика, технические работы, рассылка', async () => {
    await onboard(42, new Date());
    await onboard(43, new Date(Date.now() + 2 * DAY));
    await message(42, '/stats');
    expect(sent(42)).toEqual([]);
    await message(ADMIN, '/stats');
    expect(sent(ADMIN)[0].payload.text).toContain('Пользователей: 2');
    expect(sent(ADMIN)[0].payload.text).toContain('Не курят: 1, на паузе: 0, планируют: 1');

    await message(ADMIN, '/maintenance on');
    expect(sent(ADMIN).at(-1)!.payload.text).toContain('Технические работы включены');
    expect((await login(42)).maintenance).toBe(true);
    expect((await login(ADMIN)).maintenance).toBeUndefined();
    expect((await call('GET', '/me', undefined, (await login(42)).token)).status).toBe(503);
    await message(42, '/start');
    expect(sent(42).at(-1)!.payload.text).toBe('В приложении идут технические работы. Загляните чуть позже.');
    await message(ADMIN, '/maintenance off');
    expect((await login(42)).maintenance).toBeUndefined();

    await message(ADMIN, '/broadcast Новая версия');
    expect(sent(ADMIN).at(-1)!.payload.text).toBe('Разослать 2 получателям?\n\nНовая версия');
    await press(ADMIN, 'bc:send');
    await new Promise((r) => setTimeout(r, 400));
    expect(sent(42).at(-1)!.payload.text).toBe('Новая версия');
    expect(sent(43).at(-1)!.payload.text).toBe('Новая версия');
    expect(sent(ADMIN).at(-1)!.payload.text).toBe('Рассылка закончена: доставлено 2, не доставлено 0');
  });

  it('в группе сообщества бот молчит: ни команд (даже от админа), ни ответов, удаление из группы не блокировка', async () => {
    await onboard(ADMIN, new Date());
    for (const text of ['/stats', '/start', '/id', '/maintenance on', 'Всем привет']) await groupMessage(ADMIN, text);
    expect(calls.filter((c) => c.method.startsWith('send') || c.method === 'copyMessage')).toHaveLength(0);
    await bot.handleUpdate({
      update_id: ++upd,
      my_chat_member: {
        chat: { id: -100500, type: 'supergroup', title: 'Chekmaymiz!' }, from: from(ADMIN), date: 0,
        old_chat_member: { status: 'administrator', user: botInfo }, new_chat_member: { status: 'kicked', user: botInfo, until_date: 0 },
      },
    } as any);
    expect((await db.query('select blocked_at from users where id = $1', [ADMIN])).rows[0].blocked_at).toBeNull();
    expect((await login(42)).maintenance).toBeUndefined();
  });

  it('сообщение боту: в ответ контакт для связи, админу ничего не уходит и ничего не хранится', async () => {
    await onboard(42, new Date());
    await message(42, 'Не открывается экран');
    expect(sent(42).at(-1)!.payload.text).toBe('Если есть вопрос или предложение, пишите: @support_test');
    expect(sent(ADMIN)).toHaveLength(0);
    expect(calls.filter((c) => c.method === 'copyMessage')).toHaveLength(0);
    // Таблицы переписки больше нет.
    expect((await db.query(`select to_regclass('support_messages') as t`)).rows[0].t).toBeNull();
  });
});
