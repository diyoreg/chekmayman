import { expect, test, type Page, type Route } from '@playwright/test';

/*
 * Сценарии на настоящих данных: Mini App открыт «в Telegram» (подставной WebApp с initData), сервер
 * подменён через page.route. Проверяем, что уходит на сервер и что видит человек.
 */

test.beforeEach(async ({ page }) => {
  await page.route('https://telegram.org/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
});

const HABIT = { quitAt: '2026-12-14T10:00:00.000Z', perDay: 20, packPrice: 20000, packSize: 20, years: 5 };

/** Подставной Telegram с initData, кнопками «Назад» и «Настройки» и нативным подтверждением. */
const telegram = (page: Page, languageCode = 'ru') =>
  page.addInitScript((lc) => {
    const back: Function[] = [];
    (window as any).__tg = { backVisible: false, confirms: [] as string[] };
    // Облако переживает перезагрузку страницы, как настоящее.
    const saved = JSON.parse(sessionStorage.getItem('__cloud') ?? '{}');
    (window as any).__cloud = new Proxy(saved, {
      set: (o, k, v) => ((o[k as string] = v), sessionStorage.setItem('__cloud', JSON.stringify(o)), true),
      deleteProperty: (o, k) => (delete o[k as string], sessionStorage.setItem('__cloud', JSON.stringify(o)), true),
    });
    (window as any).Telegram = {
      WebApp: {
        platform: 'android',
        colorScheme: 'dark',
        initData: 'query_id=q&user=%7B%22id%22%3A42%7D&auth_date=1&hash=abc',
        initDataUnsafe: { user: { id: 42, language_code: lc } },
        ready() {},
        expand() {},
        setHeaderColor() {},
        setBackgroundColor() {},
        setBottomBarColor() {},
        onEvent() {},
        disableVerticalSwipes() {},
        enableVerticalSwipes() {},
        HapticFeedback: { impactOccurred() {}, notificationOccurred() {} },
        isVersionAtLeast: () => true,
        openTelegramLink: (url: string) => ((window as any).__tg.opened = url),
        openLink: (url: string) => ((window as any).__tg.link = url),
        close: () => ((window as any).__tg.closed = true),
        // Облако Telegram: в памяти страницы, видно тесту через __cloud.
        CloudStorage: {
          setItem: (k: string, v: string, cb: Function) => ((window as any).__cloud[k] = v, cb(null, true)),
          getItems: (ks: string[], cb: Function) => cb(null, Object.fromEntries(ks.map((k) => [k, (window as any).__cloud[k] ?? '']))),
          getKeys: (cb: Function) => cb(null, Object.keys((window as any).__cloud)),
          removeItems: (ks: string[], cb: Function) => (ks.forEach((k) => delete (window as any).__cloud[k]), cb(null, true)),
        },
        BackButton: {
          show: () => ((window as any).__tg.backVisible = true),
          hide: () => ((window as any).__tg.backVisible = false),
          onClick: (f: Function) => back.push(f),
          offClick: (f: Function) => back.splice(back.indexOf(f), 1),
        },
        SettingsButton: { show() {}, onClick() {}, offClick() {} },
        showConfirm: (text: string, cb: (ok: boolean) => void) => {
          (window as any).__tg.confirms.push(text);
          cb(true);
        },
      },
    };
    (window as any).__pressBack = () => back.at(-1)?.();
  }, languageCode);

type Call = { method: string; path: string; body: any; auth: string | null };

/** Подменённый сервер: хранит профиль в памяти и записывает все вызовы. */
/** Время теста: часы страницы стоят на нём, подменённый сервер считает серии от него же. */
const NOW = '2026-12-17T10:00:00.000Z';
const NO_STREAKS = { pastMs: 0, bestMs: 0, count: 0, lastAt: null };

/** Технические работы на подменённом сервере: тест включает и выключает. */
const maintenance = { on: false };

const fakeServer = async (page: Page, initial: { user: any; habit: any; streaks?: any } = { user: null, habit: null }, chatUrl: string | null = null) => {
  maintenance.on = false;
  const calls: Call[] = [];
  let me = structuredClone({ streaks: NO_STREAKS, ...initial });
  // Профиль как на сервере: часовой пояс и уведомления по умолчанию.
  if (me.user) me.user = { tz: 'Asia/Tashkent', notifyStages: true, checkinAt: null, ...me.user };
  let undo: any = null;
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api', '');
    const body = req.postData() ? JSON.parse(req.postData()!) : null;
    calls.push({ method: req.method(), path, body, auth: req.headers().authorization ?? null });
    const json = (status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/auth') return json(200, { token: 'T', ...me, chatUrl, botUsername: 'chek_test_bot', support: 'chek_help', ...(maintenance.on ? { maintenance: true } : {}) });
    if (req.headers().authorization !== 'Bearer T') return json(401, { error: 'unauthorized' });
    if (path === '/onboarding') {
      me = { user: { lang: body.lang, createdAt: '2026-12-17T00:00:00Z', tz: body.tz, notifyStages: true, checkinAt: null }, habit: body.habit, streaks: NO_STREAKS };
      return json(201, me);
    }
    if (path === '/me' && req.method() === 'PATCH') {
      Object.assign(me.user, body);
      return json(200, me);
    }
    if (path === '/habit') {
      me.habit = body;
      return json(200, me);
    }
    if (path === '/lapse' && req.method() === 'POST') {
      undo = structuredClone(me);
      const ms = Date.parse(NOW) - Date.parse(me.habit.quitAt);
      const s = me.streaks;
      me.streaks = { pastMs: s.pastMs + ms, bestMs: Math.max(s.bestMs, ms), count: s.count + 1, lastAt: NOW, longFrom: body.kind === 'slip' ? (s.longFrom ?? me.habit.quitAt) : null };
      me.habit.quitAt = body.kind === 'slip' ? NOW : null;
      return json(201, me);
    }
    if (path === '/lapse' && req.method() === 'DELETE') {
      me = undo;
      return json(200, me);
    }
    if (path === '/me' && req.method() === 'DELETE') {
      me = { user: null, habit: null, streaks: NO_STREAKS };
      return route.fulfill({ status: 204 });
    }
    return json(404, { error: 'not_found' });
  });
  return calls;
};

const next = (page: Page, name: RegExp | string) => page.getByRole('button', { name }).click();

test('первый запуск: язык из Telegram, три согласия, привычки и дата, затем счётчик', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00Z'));
  await telegram(page, 'ru');
  const calls = await fakeServer(page);
  await page.goto('./?static=1');

  // Шаг 1: язык из Telegram уже выбран.
  await expect(page.getByRole('heading', { name: 'Выберите язык' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Русский' })).toHaveAttribute('aria-checked', 'true');
  await next(page, 'Продолжить');

  // Шаг 2: привычки. Значения по умолчанию приглушены, пока их не тронули.
  const price = page.getByRole('textbox', { name: 'Цена пачки' });
  const muted = await price.evaluate((e) => getComputedStyle(e).color);
  await page.getByRole('button', { name: 'Сколько сигарет в день вы курили?: Меньше' }).click();
  await price.fill('25 000');
  await price.blur();
  await expect(price).toHaveValue('25\u00A0000');
  expect(await price.evaluate((e) => getComputedStyle(e).color)).not.toBe(muted);
  await page.getByRole('button', { name: 'Сколько лет вы курили?: Больше' }).click();
  // «Назад» Telegram виден и возвращает на предыдущий шаг.
  expect(await page.evaluate(() => (window as any).__tg.backVisible)).toBe(true);
  await next(page, 'Продолжить');

  // Шаг 3: дата раньше, чем сейчас; под полями видно, с какого момента пойдёт отсчёт.
  await page.getByRole('radio', { name: 'Раньше' }).click();
  await page.getByLabel('Дата').fill('2026-12-14');
  await page.getByLabel('Время').fill('15:00');
  await expect(page.getByText('Отсчёт пойдёт с 14\u00A0декабря, 15:00')).toBeVisible();
  await next(page, 'Продолжить');

  // Шаг 4: без всех трёх согласий не начать; подсказка объясняет почему.
  const go = page.getByRole('button', { name: 'Начать' });
  await expect(go).toBeDisabled();
  await expect(page.getByText('Чтобы продолжить, отметьте все три пункта')).toBeVisible();
  await page.getByRole('checkbox', { name: /обработку данных/ }).click();
  await page.getByRole('checkbox', { name: /Евросоюзе/ }).click();
  await expect(page.getByText('Приложение только для взрослых')).toBeVisible();
  await expect(go).toBeDisabled();
  await page.getByRole('checkbox', { name: /18 лет/ }).click();
  await expect(go).toBeEnabled();
  expect(calls.filter((c) => c.path === '/onboarding')).toHaveLength(0); // до последнего шага на сервер ничего не ушло
  await go.click();

  // На сервер ушли язык, согласия и привычка; дата в поясе устройства (Ташкент).
  await expect(page.getByText('Вы не курите')).toBeVisible();
  const sent = calls.find((c) => c.path === '/onboarding')!;
  expect(sent.auth).toBe('Bearer T');
  expect(sent.body).toEqual({
    lang: 'ru',
    tz: 'Asia/Tashkent',
    consent: { health: true, transfer: true, adult: true },
    habit: { perDay: 19, packPrice: 25000, packSize: 20, years: 5.5, quitAt: '2026-12-14T10:00:00.000Z' },
  });
  // 14.12 15:00 → 17.12 15:00 по Ташкенту: 3 дня.
  await expect(page.getByText(/^3$/)).toBeVisible();
  await expect(page.getByText('дня', { exact: true })).toBeVisible();
});

test('в будущее дату отказа не поставить', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00Z'));
  await telegram(page, 'uz');
  await fakeServer(page);
  await page.goto('./?static=1');
  await next(page, 'Davom etish');
  await next(page, 'Davom etish');
  await page.getByRole('radio', { name: 'Avvalroq' }).click();
  await page.getByLabel('Sana').fill('2026-12-18');
  await expect(page.getByRole('alert')).toHaveText('Kelajakdagi sanani tanlab boʻlmaydi');
  await expect(page.getByRole('button', { name: 'Davom etish' })).toBeDisabled();
});

test('вернувшийся пользователь сразу видит счётчик на своём языке; профиль меняет язык и данные, удаляет всё', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00Z'));
  await telegram(page, 'ru');
  const calls = await fakeServer(page, { user: { lang: 'uz-Cyrl', createdAt: '2026-12-14T00:00:00Z' }, habit: HABIT });
  await page.goto('./?static=1');

  // Язык из профиля сильнее языка Telegram.
  await expect(page.getByText('Чекмаётганингизга')).toBeVisible();
  await expect(page.getByText(/^3$/)).toBeVisible();

  // Профиль: язык.
  await page.getByRole('button', { name: 'Профиль' }).click();
  await page.getByRole('radio', { name: 'Русский' }).click();
  await expect(page.getByRole('heading', { name: 'Профиль', level: 1 })).toBeVisible();
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ lang: 'ru' });
  await expect(page.getByText('20 шт.').first()).toBeVisible();

  // Профиль: изменить стаж и сохранить.
  await page.getByRole('button', { name: 'Изменить' }).click();
  await page.getByRole('button', { name: 'Сколько лет вы курили?: Меньше' }).click();
  await next(page, 'Сохранить');
  await expect(page.getByText('4,5 года')).toBeVisible();
  expect(calls.find((c) => c.path === '/habit')?.body).toEqual({ ...HABIT, years: 4.5 });

  // «Назад» Telegram из профиля ведёт на главный.
  await page.evaluate(() => (window as any).__pressBack());
  await expect(page.getByText('Вы не курите')).toBeVisible();

  // Удаление: нативное подтверждение Telegram, затем снова первый запуск.
  await page.getByRole('button', { name: 'Профиль' }).click();
  await page.getByRole('button', { name: 'Удалить все мои данные' }).click();
  expect(await page.evaluate(() => (window as any).__tg.confirms.length)).toBe(1);
  await expect(page.getByRole('heading', { name: 'Выберите язык' })).toBeVisible();
  expect(calls.some((c) => c.method === 'DELETE' && c.path === '/me')).toBe(true);
});

test('сервер недоступен: понятная ошибка и повтор', async ({ page }) => {
  await telegram(page, 'uz');
  let fail = true;
  await page.route('**/api/auth', (r) =>
    fail ? r.fulfill({ status: 503, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'T', user: null, habit: null }) }),
  );
  await page.goto('./?static=1');
  await expect(page.getByRole('alert')).toContainText('Ulanib boʻlmadi');
  fail = false;
  await next(page, 'Qayta urinish');
  await expect(page.getByRole('heading', { name: 'Tilni tanlang' })).toBeVisible();
});

test('истёкшая сессия: вход заново по initData и повтор запроса', async ({ page }) => {
  await telegram(page, 'ru');
  let auths = 0;
  let patched = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth') {
      auths++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: `T${auths}`, user: { lang: 'ru', createdAt: '', tz: 'Asia/Tashkent' }, habit: HABIT }) });
    }
    // Первый токен «истёк».
    if (route.request().headers().authorization === 'Bearer T1') return route.fulfill({ status: 401, body: '{}' });
    patched++;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: { lang: 'uz', createdAt: '' }, habit: HABIT }) });
  });
  await page.goto('./?static=1&screen=profile');
  await page.getByRole('radio', { name: 'Oʻzbekcha' }).click();
  await expect(page.getByRole('heading', { name: 'Profil', level: 1 })).toBeVisible();
  await expect.poll(() => auths).toBe(2);
  await expect.poll(() => patched).toBe(1);
});

// ---------- Этап 2: тяга, срыв, пауза, свои причины ----------

const RETURNING = { user: { lang: 'ru', createdAt: '2026-12-14T00:00:00Z' }, habit: HABIT };
const cloud = (page: Page) => page.evaluate(() => (window as any).__cloud);

test('тяга прошла: запись в облако Telegram, счёт на главном и отмена', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1');
  await page.getByRole('button', { name: 'Хочется курить' }).click();
  await expect(page.getByRole('heading', { name: 'Хочется курить' })).toBeVisible();
  // Своих причин нет: общая причина с деньгами из его цифр (20 в день по 20 000 за пачку: 608 000 в месяц).
  await expect(page.getByText('Чтобы экономить 608 000 сум в месяц')).toBeVisible();
  // Чата сообщества ещё нет: кнопки нет, «Была сигарета» одна.
  await expect(page.getByRole('button', { name: 'Написать в чат' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Прошло' }).click();
  await expect(page.getByRole('status')).toContainText('Справились в 1-й раз');
  await expect(page.getByText('1 раз', { exact: true })).toBeVisible();
  expect((await cloud(page)).cr_202612.split(',')).toHaveLength(1);

  await page.getByRole('status').getByRole('button', { name: 'Отменить' }).click();
  await expect(page.getByText('1 раз', { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await cloud(page)).cr_202612).toBe('');
});

test('чат сообщества открывается ссылкой Telegram, если он есть', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING, 'https://t.me/example_chat');
  await page.goto('./?static=1&screen=help');
  await page.getByRole('button', { name: 'Написать в чат' }).click();
  expect(await page.evaluate(() => (window as any).__tg.opened)).toBe('https://t.me/example_chat');
});

test('срыв «одна-две»: счётчик заново, дни и деньги остались, статья про одну сигарету', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'ru');
  const calls = await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=help');
  await page.getByRole('button', { name: 'Была сигарета' }).click();

  const go = page.getByRole('button', { name: 'Продолжить' });
  await expect(go).toBeDisabled(); // случайное касание ничего не записывает
  await page.getByRole('radio', { name: /Одна-две сигареты/ }).click();
  await go.click();
  expect(calls.find((c) => c.path === '/lapse')?.body).toEqual({ kind: 'slip' });

  await expect(page.getByRole('heading', { name: 'Началась новая серия' })).toBeVisible();
  await expect(page.getByText('3 дня', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/^60\s000\sсум$/)).toBeVisible();
  await page.getByRole('button', { name: /Ловушка «одной сигареты»/ }).click();
  await expect(page.getByRole('heading', { name: 'Ловушка «одной сигареты»', level: 1 })).toBeVisible();
  await expect(page.getByText('«От одной ничего не будет»: в эту ловушку')).toBeVisible();

  // На главном: счётчик с нуля, а деньги за все дни под заголовком «Всего».
  await page.getByRole('button', { name: 'Сегодня' }).click();
  await expect(page.getByText(/^0$/).first()).toBeVisible();
  await expect(page.getByText('0 часов 0 минут')).toBeVisible();
  await expect(page.getByText('Новая серия')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Всего' })).toBeVisible();
  await expect(page.getByText(/^3\sдня$/)).toBeVisible();
  await expect(page.getByText(/^60\s000\sсум$/)).toBeVisible();

  // Здоровье: короткие этапы заново, длинные идут от первой даты, и это написано.
  await page.getByRole('button', { name: 'Здоровье' }).click();
  await expect(page.getByText('Месяцы и годы считаются с 14\u00A0декабря')).toBeVisible();
});

test('снова курю: счётчик на паузе, отмена по ошибке, затем начать заново', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'ru');
  const calls = await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=lapse');
  await page.getByRole('radio', { name: /Снова курю/ }).click();
  await next(page, 'Продолжить');
  await expect(page.getByRole('heading', { name: 'Счётчик на паузе' })).toBeVisible();
  // Тому, кто снова курит, статью про «одну сигарету» не подсовываем.
  await expect(page.getByRole('button', { name: /Ловушка/ })).toHaveCount(0);

  // Нажал по ошибке: отмена возвращает прежний счётчик.
  await page.getByRole('button', { name: 'Отменить' }).click();
  expect(calls.some((c) => c.method === 'DELETE' && c.path === '/lapse')).toBe(true);
  await expect(page.getByText(/^3$/)).toBeVisible();

  // Теперь всерьёз: пауза, на главном лучшая серия и «Начать заново».
  await page.goto('./?static=1&screen=lapse');
  await page.getByRole('radio', { name: /Снова курю/ }).click();
  await next(page, 'Продолжить');
  await next(page, 'Продолжить');
  await expect(page.getByText('Счётчик на паузе')).toBeVisible();
  await expect(page.getByText('Ваша самая долгая серия')).toBeVisible();
  await page.getByRole('button', { name: 'Здоровье' }).click();
  await expect(page.getByText('Этапы начнутся снова, когда будете готовы.')).toBeVisible();
  // На паузе «Была сигарета» не предлагаем.
  await page.goto('./?static=1&screen=help');
  await expect(page.getByRole('button', { name: 'Была сигарета' })).toHaveCount(0);

  await page.goto('./?static=1');
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await next(page, 'Начать');
  expect(calls.findLast((c) => c.path === '/habit')?.body).toEqual({ ...HABIT, quitAt: NOW });
  // Счётчик снова идёт, это новая серия после прошлых попыток.
  await expect(page.getByText('Новая серия')).toBeVisible();
});

test('начать заново раньше последнего срыва нельзя', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'uz');
  await fakeServer(page, { user: { lang: 'uz', createdAt: '' }, habit: { ...HABIT, quitAt: null }, streaks: { pastMs: 86_400_000, bestMs: 86_400_000, count: 1, lastAt: '2026-12-16T10:00:00.000Z' } });
  await page.goto('./?static=1&screen=restart');
  await page.getByRole('radio', { name: 'Avvalroq' }).click();
  await page.getByLabel('Sana').fill('2026-12-15');
  await expect(page.getByRole('alert')).toHaveText('Oxirgi marta chekib qoʻygan paytingizdan oldin boʻlmaydi');
  await expect(page.getByRole('button', { name: 'Boshlash' })).toBeDisabled();
  await page.getByLabel('Sana').fill('2026-12-16');
  await page.getByLabel('Vaqt').fill('16:00');
  await expect(page.getByRole('button', { name: 'Boshlash' })).toBeEnabled();
});

test('свои причины: в облаке Telegram, на экране тяги; удаление данных чистит облако', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=profile');
  await page.getByRole('button', { name: 'Мои причины бросить' }).click();
  await page.getByRole('textbox', { name: 'Причина 1' }).fill('Ради дочки');
  await next(page, 'Сохранить');
  await expect(page.getByRole('heading', { name: 'Профиль', level: 1 })).toBeVisible();
  expect(JSON.parse((await cloud(page)).reasons)).toEqual(['Ради дочки']);

  await page.goto('./?static=1&screen=help');
  await expect(page.getByText('Ради дочки')).toBeVisible();
  // Прочитанная статья тоже лежит в облаке и удаляется вместе со всем.
  await page.evaluate(() => ((window as any).__cloud.read = 'trap,harm'));

  await page.goto('./?static=1&screen=profile');
  await page.getByRole('button', { name: 'Удалить все мои данные' }).click();
  await expect(page.getByRole('heading', { name: 'Выберите язык' })).toBeVisible();
  expect(await cloud(page)).toEqual({});
});

// ---------- Хвосты этапа 2: запланированный отказ, все этапы, дыхание ----------

test('запланированный отказ: «Позже», обратный отсчёт и подготовка, затем «Начать сейчас»', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'ru');
  const calls = await fakeServer(page);
  await page.goto('./?static=1');
  await next(page, 'Продолжить');
  await next(page, 'Продолжить');
  await page.getByRole('radio', { name: 'Позже' }).click();
  // По умолчанию завтра в 9:00 (17.12 15:00 по Ташкенту → 18.12 09:00).
  await expect(page.getByText('Отсчёт пойдёт с 18 декабря, 09:00')).toBeVisible();
  await page.getByLabel('Дата').fill('2027-02-01');
  await expect(page.getByRole('alert')).toHaveText('Не дальше чем на 30 дней вперёд');
  await page.getByLabel('Дата').fill('2026-12-20');
  await next(page, 'Продолжить');
  for (const name of [/обработку данных/, /Евросоюзе/, /18 лет/]) await page.getByRole('checkbox', { name }).click();
  await page.getByRole('button', { name: 'Начать' }).click();
  expect(calls.find((c) => c.path === '/onboarding')?.body.habit.quitAt).toBe('2026-12-20T04:00:00.000Z');

  await expect(page.getByText('Бросаете через')).toBeVisible();
  // С 17-го по 20-е: 3 календарных дня, хотя до 9:00 20-го меньше 3 суток.
  await expect(page.locator('[data-on-mesh]', { hasText: /^3$/ })).toBeVisible();
  await expect(page.getByText('20\u00A0декабря, 09:00')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Подготовка' })).toBeVisible();
  // Причины с главного: после сохранения обратно на главный, а не в профиль.
  await page.getByRole('button', { name: 'Запишите, зачем вы бросаете' }).click();
  await page.getByRole('textbox', { name: 'Причина 1' }).fill('Ради сына');
  await next(page, 'Сохранить');
  await expect(page.getByRole('button', { name: 'Изменить мои причины' })).toBeVisible();
  // Срыва до даты отказа не бывает.
  await page.goto('./?static=1&screen=help');
  await expect(page.getByRole('button', { name: 'Была сигарета' })).toHaveCount(0);

  await page.goto('./?static=1');
  await page.getByRole('button', { name: 'Начать сейчас' }).click();
  expect(calls.findLast((c) => c.path === '/habit')?.body.quitAt).toBe(NOW);
  await expect(page.getByText('Вы не курите')).toBeVisible();
  // Нажал случайно: отмена возвращает запланированную дату.
  await page.getByRole('status').getByRole('button', { name: 'Отменить' }).click();
  await expect(page.getByText('Бросаете через')).toBeVisible();
  expect(calls.findLast((c) => c.path === '/habit')?.body.quitAt).toBe('2026-12-20T04:00:00.000Z');
});

test('все этапы: 24 со значками, пройденные отмечены, открываются из «Здоровья»', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=health');
  await page.getByRole('button', { name: 'Все', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Все этапы', level: 1 })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(24);
  // Бросил 3 дня назад: пройдены 8 этапов, от часа до трёх дней; текущий «5 дней».
  await expect(page.getByText('Пройден', { exact: true })).toHaveCount(8);
  await expect(page.getByText('Текущий этап', { exact: true })).toHaveCount(1);
  await page.evaluate(() => (window as any).__pressBack());
  await expect(page.getByRole('heading', { name: 'Здоровье', level: 1 })).toBeVisible();
});

// ---------- Этап 3: бот и уведомления ----------

test('уведомления в профиле: поздравления, вечерний вопрос и его время уходят на сервер', async ({ page }) => {
  await telegram(page, 'ru');
  const calls = await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=profile');
  const stages = page.getByRole('switch', { name: 'Поздравления с этапами' });
  const checkin = page.getByRole('switch', { name: 'Вечерний вопрос' });
  await expect(stages).toHaveAttribute('aria-checked', 'true');
  await expect(checkin).toHaveAttribute('aria-checked', 'false');

  await checkin.click();
  await expect(checkin).toHaveAttribute('aria-checked', 'true');
  expect(calls.findLast((c) => c.method === 'PATCH')?.body).toEqual({ checkinAt: '21:00' });
  // Время уходит одним запросом, когда значение установилось.
  const before = calls.length;
  await page.getByLabel('Время вопроса').fill('20:30');
  await expect.poll(() => calls.findLast((c) => c.method === 'PATCH')?.body).toEqual({ checkinAt: '20:30' });
  expect(calls.slice(before).filter((c) => c.method === 'PATCH')).toHaveLength(1);

  // Строка нажимается целиком, не только переключатель.
  await page.getByText('Вечерний вопрос').click();
  await expect(checkin).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByLabel('Время вопроса')).toHaveCount(0);

  await stages.click();
  await expect(stages).toHaveAttribute('aria-checked', 'false');
  expect(calls.findLast((c) => c.method === 'PATCH')?.body).toEqual({ notifyStages: false });
});

test('часовой пояс: при первом запуске уходит пояс устройства, при переезде поправляется сам', async ({ page }) => {
  await telegram(page, 'ru');
  const calls = await fakeServer(page, { ...RETURNING, user: { ...RETURNING.user, tz: 'Europe/Moscow' } });
  await page.goto('./?static=1');
  await expect(page.getByText('Вы не курите')).toBeVisible();
  await expect.poll(() => calls.find((c) => c.method === 'PATCH')?.body).toEqual({ tz: 'Asia/Tashkent' });
});

test('технические работы: заглушка вместо приложения, «Повторить» пускает после окончания', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  maintenance.on = true;
  await page.goto('./?static=1');
  await expect(page.getByRole('heading', { name: 'Идут технические работы' })).toBeVisible();
  await expect(page.getByText('Дни без сигарет считаются как обычно. Загляните чуть позже.')).toBeVisible();
  maintenance.on = false;
  await next(page, 'Повторить');
  await expect(page.getByText('Вы не курите')).toBeVisible();
});

test('«Поделиться результатом» открывает окно Telegram со ссылкой на бота', async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW));
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=health');
  await page.getByRole('button', { name: 'Поделиться результатом' }).click();
  const url = decodeURIComponent(await page.evaluate(() => (window as any).__tg.opened));
  expect(url).toContain('https://t.me/share/url?url=https://t.me/chek_test_bot');
  expect(url).toContain('без сигарет. Позади 8 из 24 этапов восстановления.');
});

// ---------- Цвет приложения ----------

test('цвет приложения: выбор уходит в облако Telegram, с другого устройства подхватывается', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=profile');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'pearl');
  await page.getByRole('radio', { name: 'Синий' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blue');
  await expect.poll(async () => (await cloud(page)).theme).toBe('blue');

  // Другое устройство выбрало розовый: при следующем запуске цвет приходит из облака.
  await page.evaluate(() => {
    (window as any).__cloud.theme = 'pink';
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'pink');
});

// ---------- Этап 4: Bilim, Jamoa, политика ----------

test('Bilim: статья открывается из списка, дочитанная отмечается в облаке, источники открываются в Telegram', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=learn');
  const row = page.getByRole('button', { name: /Вред и болезни/ });
  await expect(row).not.toContainText('Прочитано');
  await row.click();
  await expect(page.getByRole('heading', { name: 'Вред и болезни', level: 1 })).toBeVisible();
  await expect(page.getByText('риск в 15–30 раз выше')).toBeVisible();
  expect((await cloud(page)).read ?? '').toBe('');

  // До конца статьи: отметка «прочитано» в облаке Telegram.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(async () => (await cloud(page)).read).toBe('harm');
  // Источники свёрнуты в строку с их числом.
  await expect(page.getByRole('link', { name: 'CDC: Lung cancer risk factors' })).toHaveCount(0);
  await page.getByRole('button', { name: /Источники/ }).click();
  await page.getByRole('link', { name: 'CDC: Lung cancer risk factors' }).click();
  expect(await page.evaluate(() => (window as any).__tg.link)).toBe('https://www.cdc.gov/lung-cancer/risk-factors/index.html');

  // «Следующая статья» открывает следующую с начала.
  await page.getByRole('button', { name: /Следующая статья/ }).click();
  await expect(page.getByRole('heading', { name: 'Закон и штрафы', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByText('около 146 700 сум')).toBeVisible();
  // Закон: источники на языке интерфейса, русская ссылка на lex.uz.
  await page.getByRole('button', { name: /Источники/ }).click();
  await page.getByRole('link', { name: 'lex.uz: КоАО, статьи 56-1 и 186-1' }).click();
  expect(await page.evaluate(() => (window as any).__tg.link)).toBe('https://lex.uz/ru/docs/97661');

  // Назад в Bilim: у прочитанной галочка, и так же после перезапуска (из облака).
  await page.evaluate(() => (window as any).__pressBack());
  await page.goto('./?static=1&screen=learn');
  await expect(page.getByRole('button', { name: /Вред и болезни/ })).toContainText('Прочитано');
});

test('Bilim: главная статья с обложки ведёт к дыханию; в статье об исламе источников нет', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=learn');
  await page.getByRole('button', { name: /Когда хочется курить/ }).click();
  await expect(page.getByRole('heading', { name: 'Когда хочется курить', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Хочется курить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Хочется курить' })).toBeVisible();

  await page.goto('./?static=1&screen=learn');
  await page.getByRole('button', { name: /Что говорит ислам/ }).click();
  await expect(page.getByRole('heading', { name: 'Что говорит ислам', level: 1 })).toBeVisible();
  await expect(page.getByText('Сура «Корова», аят 195')).toBeVisible();
  await expect(page.getByRole('button', { name: /Источники/ })).toHaveCount(0);
  await expect(page.getByText('Вопросы веры')).toBeVisible();
});

test('Jamoa: вступить в чат по ссылке, правила на месте, пригласить друга ссылкой на бота; без ссылки чат «скоро»', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING, 'https://t.me/+chat');
  await page.goto('./?static=1&screen=community');
  await expect(page.getByText('Поддерживаем, а не стыдим: срывы бывают у многих.')).toBeVisible();
  await page.getByRole('button', { name: 'Вступить в чат' }).click();
  expect(await page.evaluate(() => (window as any).__tg.opened)).toBe('https://t.me/+chat');
  await page.getByRole('button', { name: /Пригласить друга/ }).click();
  const url = decodeURIComponent(await page.evaluate(() => (window as any).__tg.opened));
  expect(url).toContain('https://t.me/share/url?url=https://t.me/chek_test_bot');
  expect(url).toContain('Бросаю курить с Chekmayman!');
});

test('Jamoa без чата: вместо кнопки «скоро откроется»', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=community');
  await expect(page.getByText('Чат скоро откроется.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Вступить в чат' })).toHaveCount(0);
  // Правила чата, которого ещё нет, не показываем; пригласить друга можно.
  await expect(page.getByText('Правила чата')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Пригласить друга/ })).toBeVisible();
});

test('политика: зачем храним, сколько и контакт для вопросов о данных', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=privacy');
  await expect(page.getByText('Пока вы сами их не удалите.')).toBeVisible();
  await expect(page.getByText('Обновлено 18 декабря 2026 года')).toBeVisible();
  await expect(page.getByText('Если есть вопросы о ваших данных, напишите в Telegram:')).toBeVisible();
  await page.getByRole('button', { name: '@chek_help' }).click();
  expect(await page.evaluate(() => (window as any).__tg.opened)).toBe('https://t.me/chek_help');
});

test('статья про одну сигарету: из заметки можно отметить срыв, на паузе кнопки нет', async ({ page }) => {
  await telegram(page, 'ru');
  await fakeServer(page, RETURNING);
  await page.goto('./?static=1&screen=learn');
  await page.getByRole('button', { name: /Ловушка «одной сигареты»/ }).click();
  await expect(page.getByText('Если закурили')).toBeVisible();
  await page.getByRole('button', { name: 'Была сигарета' }).click();
  await expect(page.getByRole('radio', { name: /Одна-две сигареты/ })).toBeVisible();
});

test('статья про одну сигарету на паузе: заметка есть, кнопки срыва нет', async ({ page }) => {
  await page.goto('./?static=1&lang=ru&screen=article&article=trap&paused=1');
  await expect(page.getByText('Если закурили')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Была сигарета' })).toHaveCount(0);
});
