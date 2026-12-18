import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { createBot } from './bot';

const dir = mkdtempSync(join(tmpdir(), 'chek-web-'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Chekmayman!</title>');
mkdirSync(join(dir, 'assets'));
writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'console.log(1)');
const staticRoot = relative(process.cwd(), dir);

const SECRET = 'test-secret';
const botInfo = {
  id: 1, is_bot: true as const, first_name: 'Chekmayman!', username: 'chekmayman_test_bot',
  can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false,
  can_connect_to_business: false, has_main_web_app: false,
};

/** Бот без сети: исходящие вызовы Bot API записываются в calls. */
const fakeBot = () => {
  const calls: { method: string; payload: any }[] = [];
  const bot = createBot({ token: '1:fake', webAppUrl: 'https://test.example/', config: { botInfo: botInfo as any } });
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload });
    return { ok: true, result: true } as any;
  });
  return { bot, calls };
};

const startUpdate = (language_code: string) => ({
  update_id: 1,
  message: {
    message_id: 1, date: 0, text: '/start',
    entities: [{ type: 'bot_command', offset: 0, length: 6 }],
    chat: { id: 42, type: 'private', first_name: 'A' },
    from: { id: 42, is_bot: false, first_name: 'A', language_code },
  },
});

const post = (app: ReturnType<typeof createApp>, body: unknown, secret?: string) =>
  app.request('/bot', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(secret ? { 'X-Telegram-Bot-Api-Secret-Token': secret } : {}) },
    body: JSON.stringify(body),
  });

describe('сервер', () => {
  it('/health отвечает ok', async () => {
    const res = await createApp({ staticRoot }).request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  it('отдаёт Mini App: index.html без кеша, файлы сборки с долгим кешем, неизвестный путь ведёт на index.html', async () => {
    const app = createApp({ staticRoot });
    const index = await app.request('/');
    expect(index.status).toBe(200);
    expect(await index.text()).toContain('Chekmayman!');
    const asset = await app.request('/assets/app-abc123.js');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    const deep = await app.request('/some/screen');
    expect(deep.status).toBe(200);
    expect(deep.headers.get('cache-control')).toBe('no-cache');
  });

  it('вебхук без секрета или с чужим секретом отклоняется, бот ничего не отправляет', async () => {
    const { bot, calls } = fakeBot();
    const app = createApp({ staticRoot, bot, webhookSecret: SECRET });
    expect((await post(app, startUpdate('ru'))).status).toBe(401);
    expect((await post(app, startUpdate('ru'), 'wrong')).status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('/start отвечает на языке Telegram и даёт кнопку Mini App', async () => {
    const { bot, calls } = fakeBot();
    const app = createApp({ staticRoot, bot, webhookSecret: SECRET });

    expect((await post(app, startUpdate('ru'), SECRET)).status).toBe(200);
    expect((await post(app, startUpdate('uz'), SECRET)).status).toBe(200);

    // Приветствие подписью к картинке; картинка одна на все языки.
    const [ru, uz] = calls.filter((c) => c.method === 'sendPhoto').map((c) => c.payload);
    expect(ru.photo).toBe('https://test.example/welcome.png');
    expect(ru.caption).toContain('Здравствуйте');
    expect(ru.reply_markup.inline_keyboard[0][0]).toEqual({ text: 'Открыть приложение', web_app: { url: 'https://test.example/' } });
    expect(uz.caption).toContain('Assalomu alaykum');
  });
});
