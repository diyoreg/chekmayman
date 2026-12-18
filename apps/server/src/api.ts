import { Hono } from 'hono';
import { DEFAULT_TZ, LAPSE_UNDO_MIN, type AuthDTO } from '@chekmayman/core';
import { HabitUpdate, LapseInput, OnboardingInput, ProfilePatch } from '@chekmayman/core/schemas';
import type { z } from 'zod';
import type { Db } from './db';
import { issueSession, readSession, sessionKey, verifyInitData } from './auth';
import { getSetting } from './db/settings';
import { loadMe } from './profile';

type Env = { Variables: { uid: number } };

/**
 * API Mini App. Вход: initData Telegram → токен сессии. Пока человек не прошёл первый запуск с согласием,
 * в базе о нём ничего нет: /auth только проверяет подпись.
 */
type ApiOptions = {
  db: Db;
  botToken: string;
  diag?: boolean;
  chatUrl?: string | null;
  /** Telegram ID админов: их не останавливают технические работы. */
  admins?: number[];
  /** Имя бота для ссылок «поделиться»; известно после запуска бота. */
  botUsername?: () => string | null;
  /** Username для связи без @: в политике конфиденциальности. */
  support?: string | null;
};

export const createApi = ({ db, botToken, diag = false, chatUrl = null, admins = [], botUsername = () => null, support = null }: ApiOptions) => {
  const key = sessionKey(botToken);
  const api = new Hono<Env>();
  const maintenance = async (uid: number) => !admins.includes(uid) && (await getSetting(db, 'maintenance', false));

  const parse = async <S extends z.ZodType>(c: any, schema: S): Promise<z.infer<S> | null> => {
    const body = await c.req.json().catch(() => null);
    const r = schema.safeParse(body);
    return r.success ? r.data : null;
  };

  api.post('/auth', async (c) => {
    const body = await c.req.json().catch(() => null);
    const tg = typeof body?.initData === 'string' ? verifyInitData(body.initData, botToken) : null;
    if (!tg) return c.json({ error: 'bad_init_data' }, 401);
    await db.query('update users set seen_at = now() where id = $1', [tg.id]);
    const res: AuthDTO = {
      token: issueSession(tg.id, key),
      ...(await loadMe(db, tg.id)),
      chatUrl,
      botUsername: botUsername(),
      support,
      ...((await maintenance(tg.id)) ? { maintenance: true } : {}),
    };
    return c.json({ ...res, ...(diag ? { diag: true } : {}) });
  });

  api.use('*', async (c, next) => {
    const uid = readSession(c.req.header('authorization')?.replace(/^Bearer /, ''), key);
    if (uid === null) return c.json({ error: 'unauthorized' }, 401);
    // Технические работы: Mini App показывает заглушку, запросы не принимаются.
    if (await maintenance(uid)) return c.json({ error: 'maintenance' }, 503);
    c.set('uid', uid);
    await next();
  });

  api.get('/me', async (c) => c.json(await loadMe(db, c.get('uid'))));

  /**
   * Диагностика устройства в тестовой среде (DIAG=1): что умеет WebView, без личных данных.
   * Пишется только в лог сервера, в базу не попадает.
   */
  api.post('/diag', async (c) => {
    if (!diag) return c.body(null, 404);
    const body = await c.req.json().catch(() => null);
    console.log('diag', JSON.stringify(body).slice(0, 2000));
    return c.body(null, 204);
  });

  api.post('/onboarding', async (c) => {
    const input = await parse(c, OnboardingInput);
    if (!input) return c.json({ error: 'invalid' }, 400);
    const uid = c.get('uid');
    const h = input.habit;
    await db.tx(async (q) => {
      // Повторный первый запуск (например, после удаления данных) просто перезаписывает всё.
      await q(
        `insert into users (id, lang, tz, consent_health_at, consent_transfer_at, adult_at) values ($1, $2, $3, now(), now(), now())
         on conflict (id) do update set lang = excluded.lang, tz = excluded.tz, consent_health_at = now(), consent_transfer_at = now(),
           adult_at = now(), blocked_at = null, updated_at = now()`,
        [uid, input.lang, input.tz ?? DEFAULT_TZ],
      );
      await q(
        `insert into habits (user_id, quit_at, per_day, pack_price, pack_size, years) values ($1, $2, $3, $4, $5, $6)
         on conflict (user_id, kind) do update set quit_at = excluded.quit_at, per_day = excluded.per_day,
           pack_price = excluded.pack_price, pack_size = excluded.pack_size, years = excluded.years, updated_at = now()`,
        [uid, h.quitAt, h.perDay, h.packPrice, h.packSize, h.years],
      );
    });
    return c.json(await loadMe(db, uid), 201);
  });

  api.patch('/me', async (c) => {
    const input = await parse(c, ProfilePatch);
    if (!input) return c.json({ error: 'invalid' }, 400);
    // Меняется только то, что пришло: язык, часовой пояс, поздравления, время вечернего вопроса.
    const cols: [string, unknown][] = [];
    if (input.lang !== undefined) cols.push(['lang', input.lang]);
    if (input.tz !== undefined) cols.push(['tz', input.tz]);
    if (input.notifyStages !== undefined) cols.push(['notify_stages', input.notifyStages]);
    if (input.checkinAt !== undefined) cols.push(['checkin_at', input.checkinAt]);
    const set = cols.map(([col], i) => `${col} = $${i + 2}`).join(', ');
    const r = await db.query(`update users set ${set}, updated_at = now() where id = $1`, [c.get('uid'), ...cols.map(([, v]) => v)]);
    if (!(r as any).rowCount && !(r as any).affectedRows) return c.json({ error: 'no_user' }, 404);
    return c.json(await loadMe(db, c.get('uid')));
  });

  /**
   * Вводные калькулятора и дата отказа. Дата не раньше последнего срыва: прошлые серии уже посчитаны.
   * Пустая дата (пауза) только если счётчик уже стоит: поставить паузу можно лишь срывом.
   */
  api.put('/habit', async (c) => {
    const h = await parse(c, HabitUpdate);
    if (!h) return c.json({ error: 'invalid' }, 400);
    const uid = c.get('uid');
    const cur = (await db.query("select quit_at from habits where user_id = $1 and kind = 'cigarettes'", [uid])).rows[0];
    if (!cur) return c.json({ error: 'no_habit' }, 404);
    if (h.quitAt === null && cur.quit_at !== null) return c.json({ error: 'invalid' }, 400);
    if (h.quitAt !== null) {
      const last = (await db.query('select max(at) as at from lapses where user_id = $1', [uid])).rows[0].at;
      if (last && Date.parse(h.quitAt) < new Date(last).getTime()) return c.json({ error: 'before_lapse' }, 400);
    }
    await db.query(
      `update habits set quit_at = $2, per_day = $3, pack_price = $4, pack_size = $5, years = $6, updated_at = now()
       where user_id = $1 and kind = 'cigarettes'`,
      [uid, h.quitAt, h.perDay, h.packPrice, h.packSize, h.years],
    );
    return c.json(await loadMe(db, uid));
  });

  /**
   * Срыв. Серия до этой минуты уходит в историю (дни и деньги остаются), счётчик идёт заново
   * (одна-две сигареты) или встаёт на паузу (снова курит).
   */
  api.post('/lapse', async (c) => {
    const input = await parse(c, LapseInput);
    if (!input) return c.json({ error: 'invalid' }, 400);
    const uid = c.get('uid');
    const done = await db.tx(async (q) => {
      // Счётчик должен идти: на паузе и до запланированного отказа срыва не бывает.
      const h = (await q("select quit_at, quit_at > now() as planned from habits where user_id = $1 and kind = 'cigarettes' for update", [uid])).rows[0];
      if (!h || h.quit_at === null || h.planned) return false;
      const at = (await q('insert into lapses (user_id, kind, streak_from) values ($1, $2, $3) returning at', [uid, input.kind, h.quit_at])).rows[0].at;
      await q("update habits set quit_at = $2, updated_at = now() where user_id = $1 and kind = 'cigarettes'", [uid, input.kind === 'slip' ? at : null]);
      return true;
    });
    if (!done) return c.json({ error: 'not_counting' }, 409);
    return c.json(await loadMe(db, uid), 201);
  });

  /** Отмена последнего срыва, если нажали по ошибке: в первые минуты после него. */
  api.delete('/lapse', async (c) => {
    const uid = c.get('uid');
    const done = await db.tx(async (q) => {
      const l = (
        await q(
          `select id, streak_from, created_at > now() - make_interval(mins => $2) as fresh
           from lapses where user_id = $1 order by id desc limit 1 for update`,
          [uid, LAPSE_UNDO_MIN],
        )
      ).rows[0];
      if (!l?.fresh) return false;
      await q("update habits set quit_at = $2, updated_at = now() where user_id = $1 and kind = 'cigarettes'", [uid, l.streak_from]);
      await q('delete from lapses where id = $1', [l.id]);
      return true;
    });
    if (!done) return c.json({ error: 'too_late' }, 409);
    return c.json(await loadMe(db, uid));
  });

  /** Удалить все данные человека. Привычки, срывы и отметки поздравлений уходят каскадом. */
  api.delete('/me', async (c) => {
    await db.query('delete from users where id = $1', [c.get('uid')]);
    return c.body(null, 204);
  });

  return api;
};
