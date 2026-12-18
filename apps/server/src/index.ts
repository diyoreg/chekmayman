import { createHash } from 'node:crypto';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createAlerts } from './alerts';
import { createApi } from './api';
import { createApp } from './app';
import { createBot, registerBot } from './bot';
import { migrate, pgDb, type Db } from './db';
import { markStart, markStop } from './run';
import { runTick } from './notify';

const env = process.env;
const port = Number(env.PORT ?? 3000);
const here = fileURLToPath(new URL('.', import.meta.url));
const staticRoot = relative(process.cwd(), env.STATIC_ROOT ?? resolve(here, '../../web/dist')) || '.';

// Публичный адрес: PUBLIC_URL вручную или домен, который выдаёт Railway.
const publicUrl = env.PUBLIC_URL ?? (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : undefined);
const token = env.BOT_TOKEN;
// Секрет вебхука выводится из токена, чтобы не заводить отдельную переменную. Можно задать WEBHOOK_SECRET.
const secret = env.WEBHOOK_SECRET ?? (token ? createHash('sha256').update(`webhook:${token}`).digest('hex').slice(0, 48) : undefined);
// Админы: Telegram ID через запятую. Алерты в канал OPS_CHAT_ID, пока его нет, админам в личку.
const ids = (v?: string) => (v ?? '').split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isSafeInteger);
const admins = ids(env.ADMIN_IDS);
const opsTargets = env.OPS_CHAT_ID ? ids(env.OPS_CHAT_ID) : admins;

// База: Postgres Railway по DATABASE_URL. Локально без неё API работает на Postgres в памяти (PGlite).
let db: Db | undefined;
if (env.DATABASE_URL) db = await pgDb(env.DATABASE_URL);
else if (env.NODE_ENV !== 'production') db = await (await import('./db/pglite')).memoryDb();
if (db) await migrate(db);

const webAppUrl = publicUrl ? `${publicUrl}/` : undefined;
// Контакт для связи: username Telegram, с @ или без.
const support = env.SUPPORT_USERNAME?.trim().replace(/^@/, '') || null;
if (support && !/^[A-Za-z0-9_]{5,32}$/.test(support)) console.error(`SUPPORT_USERNAME не похож на username Telegram: ${support}`);
const bot = token && webAppUrl ? createBot({ token, webAppUrl, db, admins, support }) : undefined;
const botUsername = () => {
  try {
    return bot?.botInfo.username ?? null;
  } catch {
    return null; // бот ещё не инициализирован
  }
};
const alert = createAlerts(bot?.api ?? null, opsTargets, env.RAILWAY_ENVIRONMENT_NAME ?? 'local');

const api = db && token ? createApi({ db, botToken: token, diag: env.DIAG === '1', chatUrl: env.COMMUNITY_URL || null, admins, botUsername, support }) : undefined;
const app = createApp({
  staticRoot,
  bot,
  webhookSecret: secret,
  api,
  version: env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? env.RAILWAY_DEPLOYMENT_ID ?? 'dev',
  onError: (e) => void alert('api', `Ошибка API: ${e.message}`),
});

// Падение процесса: алерт и выход, Railway перезапустит сервис.
process.on('uncaughtException', (e) => {
  void alert('crash', `Сервер упал: ${e.message}`, 0).finally(() => process.exit(1));
});
process.on('unhandledRejection', (e) => void alert('rejection', `Необработанная ошибка: ${String(e)}`));

// Штатная остановка отмечается в базе. Если та же выкладка поднялась без отметки, прошлый процесс
// умер сам (нехватка памяти, сбой): об этом алерт. Подробности в src/run.ts.
const deploy = env.RAILWAY_DEPLOYMENT_ID ?? 'local';
const crashedBefore = db ? await markStart(db, deploy) : false;
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    void (db ? markStop(db, deploy) : Promise.resolve()).catch(() => {}).finally(() => process.exit(0));
  });
}

serve({ fetch: app.fetch, port }, () => {
  console.log(`chekmayman: порт ${port}, Mini App из ${staticRoot}, бот ${bot ? 'включён' : 'выключен'}, API ${api ? (env.DATABASE_URL ? 'на Postgres' : 'на базе в памяти') : 'выключен'}, админов ${admins.length}`);
});

if (bot && publicUrl && secret) {
  await bot.init();
  await registerBot(bot, publicUrl, secret, admins);
  console.log(`бот @${bot.botInfo.username}: вебхук ${publicUrl}/bot`);
  if (crashedBefore) void alert('restart', 'Сервер перезапустился после сбоя', 0);

  // Планировщик: раз в минуту поздравления с этапами и вечерние вопросы.
  if (db && webAppUrl) {
    const tick = () =>
      runTick({ db: db!, api: bot.api, webAppUrl, botUsername: botUsername(), now: new Date() }).catch((e) => alert('tick', `Планировщик: ${e.message}`));
    setInterval(tick, 60_000);
    void tick();
  }
}
