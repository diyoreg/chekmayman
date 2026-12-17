import { beforeEach, describe, expect, it } from 'vitest';
import { createApi } from './api';
import { createApp } from './app';
import { issueSession, readSession, sessionKey, signInitData, verifyInitData } from './auth';
import { migrate, type Db } from './db';
import { memoryDb } from './db/pglite';

const TOKEN = '123456:test-token';
const authDate = () => String(Math.floor(Date.now() / 1000));
const initData = (id = 42, extra: Record<string, string> = {}) =>
  signInitData({ auth_date: authDate(), query_id: 'q', user: JSON.stringify({ id, first_name: 'A', language_code: 'ru' }), ...extra }, TOKEN);

const habit = { quitAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), perDay: 20, packPrice: 20000, packSize: 20, years: 5 };
const onboarding = { lang: 'ru', consent: { health: true, transfer: true, adult: true }, habit };

describe('initData и сессия', () => {
  it('подпись Telegram сходится, чужой токен и подделка не проходят', () => {
    const data = initData();
    expect(verifyInitData(data, TOKEN)).toEqual({ id: 42, language_code: 'ru' });
    expect(verifyInitData(data, '999:other')).toBeNull();
    expect(verifyInitData(data.replace('%22id%22%3A42', '%22id%22%3A43'), TOKEN)).toBeNull();
    expect(verifyInitData('', TOKEN)).toBeNull();
    expect(verifyInitData('hash=zz', TOKEN)).toBeNull();
  });

  it('поле signature (новые клиенты Telegram) тоже входит в проверку', () => {
    expect(verifyInitData(initData(42, { signature: 'abc' }), TOKEN)?.id).toBe(42);
  });

  it('initData старше суток отклоняется', () => {
    const old = signInitData({ auth_date: String(Math.floor(Date.now() / 1000) - 90_000), user: '{"id":1}' }, TOKEN);
    expect(verifyInitData(old, TOKEN)).toBeNull();
  });

  it('токен сессии: свой читается, чужой, испорченный и просроченный нет', () => {
    const key = sessionKey(TOKEN);
    const t = issueSession(42, key);
    expect(readSession(t, key)).toBe(42);
    expect(readSession(t, sessionKey('1:x'))).toBeNull();
    expect(readSession(t.slice(0, -2) + 'AA', key)).toBeNull();
    expect(readSession(issueSession(42, key, 60, Date.now() - 120_000), key)).toBeNull();
    expect(readSession(undefined, key)).toBeNull();
  });
});

describe('API', () => {
  let db: Db;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = await memoryDb();
    await migrate(db);
    await migrate(db); // повторный запуск ничего не ломает
    app = createApp({ staticRoot: '.', api: createApi({ db, botToken: TOKEN }) });
  });

  const call = (method: string, path: string, body?: unknown, token?: string) =>
    app.request(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const login = async (id = 42) => {
    const res = await call('POST', '/auth', { initData: initData(id) });
    expect(res.status).toBe(200);
    return (await res.json()) as any;
  };

  it('вход: до первого запуска в базе ничего нет', async () => {
    const me = await login();
    expect(me.token).toBeTruthy();
    expect(me.user).toBeNull();
    expect(me.habit).toBeNull();
    expect((await db.query('select count(*)::int as n from users')).rows[0].n).toBe(0);
  });

  it('без initData или с поддельным: 401', async () => {
    expect((await call('POST', '/auth', {})).status).toBe(401);
    expect((await call('POST', '/auth', { initData: initData().replace('hash=', 'hash=0') })).status).toBe(401);
  });

  it('без токена сессии закрытые адреса отвечают 401', async () => {
    expect((await call('GET', '/me')).status).toBe(401);
    expect((await call('GET', '/me', undefined, 'bad.token')).status).toBe(401);
    expect((await call('DELETE', '/me')).status).toBe(401);
  });

  it('первый запуск сохраняет язык, согласия и привычку; данные видны при следующем входе', async () => {
    const { token } = await login();
    const res = await call('POST', '/onboarding', onboarding, token);
    expect(res.status).toBe(201);
    const saved = (await res.json()) as any;
    expect(saved.user.lang).toBe('ru');
    expect(saved.habit).toEqual(habit);

    const again = await login();
    expect(again.habit).toEqual(habit);
    const row = (await db.query('select consent_health_at, consent_transfer_at, adult_at from users where id = 42')).rows[0];
    expect(row.consent_health_at && row.consent_transfer_at && row.adult_at).toBeTruthy();
  });

  it('без любого из трёх согласий или с неверными числами первый запуск не проходит', async () => {
    const { token } = await login();
    for (const consent of [{ health: false, transfer: true, adult: true }, { health: true, transfer: true }, {}]) {
      expect((await call('POST', '/onboarding', { ...onboarding, consent }, token)).status).toBe(400);
    }
    const bad = [{ perDay: 0 }, { perDay: 2.5 }, { packPrice: 10 }, { packSize: 0 }, { years: -1 }, { years: 1.3 }, { quitAt: 'вчера' }, { quitAt: new Date(Date.now() + 86_400_000).toISOString() }];
    for (const b of bad) expect((await call('POST', '/onboarding', { ...onboarding, habit: { ...habit, ...b } }, token)).status).toBe(400);
    expect((await call('POST', '/onboarding', { ...onboarding, lang: 'en' }, token)).status).toBe(400);
    expect((await db.query('select count(*)::int as n from users')).rows[0].n).toBe(0);
  });

  it('профиль: смена языка и вводных калькулятора', async () => {
    const { token } = await login();
    expect((await call('PATCH', '/me', { lang: 'uz' }, token)).status).toBe(404); // профиля ещё нет
    await call('POST', '/onboarding', onboarding, token);
    expect(((await (await call('PATCH', '/me', { lang: 'uz-Cyrl' }, token)).json()) as any).user.lang).toBe('uz-Cyrl');
    const next = { ...habit, packPrice: 25000, years: 7.5 };
    expect(((await (await call('PUT', '/habit', next, token)).json()) as any).habit).toEqual(next);
  });

  it('удаление стирает человека и его привычку; другие не задеты', async () => {
    const a = await login(42);
    const b = await login(43);
    await call('POST', '/onboarding', onboarding, a.token);
    await call('POST', '/onboarding', onboarding, b.token);
    expect((await call('DELETE', '/me', undefined, a.token)).status).toBe(204);
    expect(((await (await call('GET', '/me', undefined, a.token)).json()) as any)).toEqual({ user: null, habit: null });
    expect((await db.query('select count(*)::int as n from habits')).rows[0].n).toBe(1);
    expect(((await (await call('GET', '/me', undefined, b.token)).json()) as any).habit).toEqual(habit);
  });

  it('неизвестный адрес API: 404 в JSON (с сессией), а не страница Mini App', async () => {
    const { token } = await login();
    const res = await call('GET', '/nope', undefined, token);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect((await app.request('/api/nope')).status).toBe(401);
  });
});
