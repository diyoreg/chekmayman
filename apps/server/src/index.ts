import { createHash } from 'node:crypto';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { createBot, registerBot } from './bot';

const env = process.env;
const port = Number(env.PORT ?? 3000);
const here = fileURLToPath(new URL('.', import.meta.url));
const staticRoot = relative(process.cwd(), env.STATIC_ROOT ?? resolve(here, '../../web/dist')) || '.';

// Публичный адрес: PUBLIC_URL вручную или домен, который выдаёт Railway.
const publicUrl = env.PUBLIC_URL ?? (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : undefined);
const token = env.BOT_TOKEN;
// Секрет вебхука выводится из токена, чтобы не заводить отдельную переменную. Можно задать WEBHOOK_SECRET.
const secret = env.WEBHOOK_SECRET ?? (token ? createHash('sha256').update(`webhook:${token}`).digest('hex').slice(0, 48) : undefined);

const bot = token && publicUrl ? createBot(token, `${publicUrl}/`) : undefined;
const app = createApp({ staticRoot, bot, webhookSecret: secret, version: env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? env.RAILWAY_DEPLOYMENT_ID ?? 'dev' });

serve({ fetch: app.fetch, port }, () => {
  console.log(`chekmayman: порт ${port}, Mini App из ${staticRoot}, бот ${bot ? 'включён' : 'выключен'}`);
});

if (bot && publicUrl && secret) {
  await bot.init();
  await registerBot(bot, publicUrl, secret);
  console.log(`бот @${bot.botInfo.username}: вебхук ${publicUrl}/bot`);
}
