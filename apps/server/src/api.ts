import { Hono } from 'hono';
import type { MeDTO } from '@chekmayman/core';
import { HabitInput, OnboardingInput, ProfilePatch } from '@chekmayman/core/schemas';
import type { z } from 'zod';
import type { Db } from './db';
import { issueSession, readSession, sessionKey, verifyInitData } from './auth';

type Env = { Variables: { uid: number } };

const userRow = (r: any): MeDTO['user'] => (r ? { lang: r.lang, createdAt: new Date(r.created_at).toISOString() } : null);
const habitRow = (r: any): MeDTO['habit'] =>
  r ? { quitAt: new Date(r.quit_at).toISOString(), perDay: r.per_day, packPrice: r.pack_price, packSize: r.pack_size, years: r.years } : null;

const loadMe = async (db: Db, uid: number): Promise<MeDTO> => {
  const [u, h] = await Promise.all([
    db.query('select lang, created_at from users where id = $1', [uid]),
    db.query("select * from habits where user_id = $1 and kind = 'cigarettes'", [uid]),
  ]);
  return { user: userRow(u.rows[0]), habit: habitRow(h.rows[0]) };
};

/**
 * API Mini App. Вход: initData Telegram → токен сессии. Пока человек не прошёл первый запуск с согласием,
 * в базе о нём ничего нет: /auth только проверяет подпись.
 */
export const createApi = ({ db, botToken, diag = false }: { db: Db; botToken: string; diag?: boolean }) => {
  const key = sessionKey(botToken);
  const api = new Hono<Env>();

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
    return c.json({ token: issueSession(tg.id, key), ...(await loadMe(db, tg.id)), ...(diag ? { diag: true } : {}) });
  });

  api.use('*', async (c, next) => {
    const uid = readSession(c.req.header('authorization')?.replace(/^Bearer /, ''), key);
    if (uid === null) return c.json({ error: 'unauthorized' }, 401);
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
        `insert into users (id, lang, consent_health_at, consent_transfer_at, adult_at) values ($1, $2, now(), now(), now())
         on conflict (id) do update set lang = excluded.lang, consent_health_at = now(), consent_transfer_at = now(),
           adult_at = now(), updated_at = now()`,
        [uid, input.lang],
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
    const r = await db.query('update users set lang = $2, updated_at = now() where id = $1', [c.get('uid'), input.lang]);
    if (!(r as any).rowCount && !(r as any).affectedRows) return c.json({ error: 'no_user' }, 404);
    return c.json(await loadMe(db, c.get('uid')));
  });

  api.put('/habit', async (c) => {
    const h = await parse(c, HabitInput);
    if (!h) return c.json({ error: 'invalid' }, 400);
    const r = await db.query(
      `update habits set quit_at = $2, per_day = $3, pack_price = $4, pack_size = $5, years = $6, updated_at = now()
       where user_id = $1 and kind = 'cigarettes'`,
      [c.get('uid'), h.quitAt, h.perDay, h.packPrice, h.packSize, h.years],
    );
    if (!(r as any).rowCount && !(r as any).affectedRows) return c.json({ error: 'no_habit' }, 404);
    return c.json(await loadMe(db, c.get('uid')));
  });

  /** Удалить все данные человека. Привычки уходят каскадом. */
  api.delete('/me', async (c) => {
    await db.query('delete from users where id = $1', [c.get('uid')]);
    return c.body(null, 204);
  });

  return api;
};
