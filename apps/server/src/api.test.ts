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
    const bad = [{ perDay: 0 }, { perDay: 2.5 }, { packPrice: 10 }, { packSize: 0 }, { years: -1 }, { years: 1.3 }, { quitAt: 'вчера' }, { quitAt: new Date(Date.now() + 31 * 86_400_000).toISOString() }];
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
    expect(((await (await call('GET', '/me', undefined, a.token)).json()) as any)).toEqual({ user: null, habit: null, streaks: { pastMs: 0, bestMs: 0, count: 0, lastAt: null, longFrom: null } });
    expect((await db.query('select count(*)::int as n from habits')).rows[0].n).toBe(1);
    expect(((await (await call('GET', '/me', undefined, b.token)).json()) as any).habit).toEqual(habit);
  });

  /** Сдвигает все даты человека в прошлое: так проверяем длительность серий без ожидания. */
  const ago = async (uid: number, ms: number) => {
    await db.query(`update habits set quit_at = quit_at - make_interval(secs => $2) where user_id = $1`, [uid, ms / 1000]);
    await db.query(
      `update lapses set at = at - make_interval(secs => $2), streak_from = streak_from - make_interval(secs => $2), created_at = created_at - make_interval(secs => $2) where user_id = $1`,
      [uid, ms / 1000],
    );
  };
  const DAY = 86_400_000;

  it('срыв «одна-две»: счётчик заново, прошлая серия в истории (дни, лучшая серия)', async () => {
    const { token } = await login();
    await call('POST', '/onboarding', onboarding, token); // бросил 3 дня назад
    const res = await call('POST', '/lapse', { kind: 'slip' }, token);
    expect(res.status).toBe(201);
    const me = (await res.json()) as any;
    expect(Date.now() - Date.parse(me.habit.quitAt)).toBeLessThan(5000);
    expect(me.streaks.count).toBe(1);
    expect(Math.round(me.streaks.pastMs / DAY)).toBe(3);
    expect(me.streaks.bestMs).toBe(me.streaks.pastMs);
    expect(Date.parse(me.streaks.lastAt)).toBe(Date.parse(me.habit.quitAt));

    // Ещё 5 дней без сигарет и второй срыв: история складывается, лучшая серия обновляется.
    await ago(42, 5 * DAY);
    const two = (await (await call('POST', '/lapse', { kind: 'slip' }, token)).json()) as any;
    expect(two.streaks.count).toBe(2);
    expect(Math.round(two.streaks.pastMs / DAY)).toBe(8);
    expect(Math.round(two.streaks.bestMs / DAY)).toBe(5);
  });

  it('снова курит: счётчик на паузе, повторный срыв нельзя; начать заново не раньше срыва', async () => {
    const { token } = await login();
    await call('POST', '/onboarding', onboarding, token);
    const me = (await (await call('POST', '/lapse', { kind: 'relapse' }, token)).json()) as any;
    expect(me.habit.quitAt).toBeNull();
    expect(me.habit.perDay).toBe(20);
    expect((await call('POST', '/lapse', { kind: 'slip' }, token)).status).toBe(409);

    // На паузе можно менять цифры, пауза сохраняется.
    const paused = { ...habit, quitAt: null, packPrice: 30000 };
    expect(((await (await call('PUT', '/habit', paused, token)).json()) as any).habit).toEqual(paused);

    // Начать заново раньше срыва нельзя: эти дни человек курил.
    const before = { ...habit, quitAt: new Date(Date.parse(me.streaks.lastAt) - 3_600_000).toISOString() };
    expect(await (await call('PUT', '/habit', before, token)).json()).toEqual({ error: 'before_lapse' });
    const again = { ...habit, quitAt: new Date().toISOString() };
    expect(((await (await call('PUT', '/habit', again, token)).json()) as any).habit.quitAt).toBe(again.quitAt);
  });

  it('паузу нельзя поставить правкой профиля, только срывом', async () => {
    const { token } = await login();
    await call('POST', '/onboarding', onboarding, token);
    expect((await call('PUT', '/habit', { ...habit, quitAt: null }, token)).status).toBe(400);
  });

  it('срыв по ошибке отменяется в первые 15 минут, позже нет', async () => {
    const { token } = await login();
    await call('POST', '/onboarding', onboarding, token);
    await call('POST', '/lapse', { kind: 'relapse' }, token);
    const undone = (await (await call('DELETE', '/lapse', undefined, token)).json()) as any;
    expect(undone.habit.quitAt).toBe(habit.quitAt);
    expect(undone.streaks.count).toBe(0);
    expect((await call('DELETE', '/lapse', undefined, token)).status).toBe(409); // отменять больше нечего

    await call('POST', '/lapse', { kind: 'slip' }, token);
    await ago(42, 16 * 60_000);
    expect((await call('DELETE', '/lapse', undefined, token)).status).toBe(409);
  });

  it('срыв: неверный вид не принимается, без профиля 409; удаление стирает и срывы', async () => {
    const { token } = await login();
    expect((await call('POST', '/lapse', { kind: 'slip' }, token)).status).toBe(409);
    await call('POST', '/onboarding', onboarding, token);
    expect((await call('POST', '/lapse', { kind: 'many' }, token)).status).toBe(400);
    await call('POST', '/lapse', { kind: 'slip' }, token);
    await call('DELETE', '/me', undefined, token);
    expect((await db.query('select count(*)::int as n from lapses')).rows[0].n).toBe(0);
  });

  it('длинные этапы после «одной-двух» идут от первой даты, после «снова курю» нет', async () => {
    const { token } = await login();
    await call('POST', '/onboarding', onboarding, token);
    const one = (await (await call('POST', '/lapse', { kind: 'slip' }, token)).json()) as any;
    expect(one.streaks.longFrom).toBe(habit.quitAt);
    await ago(42, 5 * DAY);
    const two = (await (await call('POST', '/lapse', { kind: 'slip' }, token)).json()) as any;
    expect(Date.parse(two.streaks.longFrom)).toBe(Date.parse(habit.quitAt) - 5 * DAY);
    const three = (await (await call('POST', '/lapse', { kind: 'relapse' }, token)).json()) as any;
    expect(three.streaks.longFrom).toBeNull();
  });

  it('запланированный отказ: дата до 30 дней вперёд, срыва до неё не бывает', async () => {
    const { token } = await login();
    const planned = { ...habit, quitAt: new Date(Date.now() + 3 * DAY).toISOString() };
    const res = await call('POST', '/onboarding', { ...onboarding, habit: planned }, token);
    expect(res.status).toBe(201);
    expect(((await res.json()) as any).habit.quitAt).toBe(planned.quitAt);
    expect((await call('POST', '/lapse', { kind: 'slip' }, token)).status).toBe(409);
    // Перенести дату можно, в том числе на «сейчас».
    const now = { ...habit, quitAt: new Date().toISOString() };
    expect((await call('PUT', '/habit', now, token)).status).toBe(200);
    expect((await call('POST', '/lapse', { kind: 'slip' }, token)).status).toBe(201);
  });

  it('часовой пояс и уведомления: по умолчанию Ташкент и поздравления включены, меняются по частям', async () => {
    const { token } = await login();
    expect((await call('POST', '/onboarding', { ...onboarding, tz: 'Mars/Olympus' }, token)).status).toBe(400);
    const me = (await (await call('POST', '/onboarding', onboarding, token)).json()) as any;
    expect(me.user).toMatchObject({ tz: 'Asia/Tashkent', notifyStages: true, checkinAt: null });
    const patched = (await (await call('PATCH', '/me', { tz: 'Europe/Moscow', checkinAt: '20:30', notifyStages: false }, token)).json()) as any;
    expect(patched.user).toMatchObject({ lang: 'ru', tz: 'Europe/Moscow', notifyStages: false, checkinAt: '20:30' });
    expect(((await (await call('PATCH', '/me', { checkinAt: null }, token)).json()) as any).user.checkinAt).toBeNull();
    for (const bad of [{}, { checkinAt: '25:00' }, { checkinAt: '9:00' }, { tz: '' }, { notifyStages: 'yes' }]) {
      expect((await call('PATCH', '/me', bad, token)).status).toBe(400);
    }
  });

  it('при входе приходит имя бота для ссылок «поделиться»', async () => {
    const withBot = createApp({ staticRoot: '.', api: createApi({ db, botToken: TOKEN, botUsername: () => 'chek_bot', support: 'chek_help' }) });
    const res = await withBot.request('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ initData: initData() }) });
    const me = (await res.json()) as any;
    expect(me.botUsername).toBe('chek_bot');
    expect(me.support).toBe('chek_help');
  });

  it('ссылка на чат сообщества приходит при входе, если задана', async () => {
    const withChat = createApp({ staticRoot: '.', api: createApi({ db, botToken: TOKEN, chatUrl: 'https://t.me/example' }) });
    const res = await withChat.request('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ initData: initData() }) });
    expect(((await res.json()) as any).chatUrl).toBe('https://t.me/example');
    expect((await login()).chatUrl).toBeNull();
  });

  it('неизвестный адрес API: 404 в JSON (с сессией), а не страница Mini App', async () => {
    const { token } = await login();
    const res = await call('GET', '/nope', undefined, token);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect((await app.request('/api/nope')).status).toBe(401);
  });
});
