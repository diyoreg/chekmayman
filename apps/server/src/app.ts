import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { webhookCallback, type Bot } from 'grammy';
import type { Hono as HonoT } from 'hono';

type Options = {
  /** Папка со сборкой Mini App, относительно текущей папки процесса. */
  staticRoot: string;
  bot?: Bot;
  webhookSecret?: string;
  version?: string;
  /** API Mini App, монтируется в /api. */
  api?: HonoT<any>;
  /** Необработанная ошибка: алерт. Человек получает 500 без подробностей. */
  onError?: (e: Error) => void;
};

/** HTTP-приложение: проверка здоровья, вебхук бота и раздача Mini App. */
export const createApp = ({ staticRoot, bot, webhookSecret, version = 'dev', api, onError }: Options) => {
  const app = new Hono();
  app.onError((e, c) => {
    onError?.(e);
    return c.json({ error: 'internal' }, 500);
  });

  app.get('/health', (c) => c.json({ ok: true, version }));

  if (api) app.route('/api', api);
  // Неизвестный адрес API: 404 в JSON, а не index.html Mini App.
  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

  if (bot) {
    // grammY сам отвечает 401, если заголовок X-Telegram-Bot-Api-Secret-Token не совпал.
    app.post('/bot', webhookCallback(bot, 'hono', { secretToken: webhookSecret }));
  }

  // Файлы сборки с хешем в имени не меняются: кешируем надолго. index.html всегда свежий.
  app.use('/assets/*', async (c, next) => {
    await next();
    if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('/*', serveStatic({ root: staticRoot }));
  app.get('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-cache');
  }, serveStatic({ root: staticRoot, path: 'index.html' }));

  return app;
};
