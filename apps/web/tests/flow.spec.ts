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
        HapticFeedback: { impactOccurred() {} },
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
const fakeServer = async (page: Page, initial: { user: any; habit: any } = { user: null, habit: null }) => {
  const calls: Call[] = [];
  let me = structuredClone(initial);
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api', '');
    const body = req.postData() ? JSON.parse(req.postData()!) : null;
    calls.push({ method: req.method(), path, body, auth: req.headers().authorization ?? null });
    const json = (status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/auth') return json(200, { token: 'T', ...me });
    if (req.headers().authorization !== 'Bearer T') return json(401, { error: 'unauthorized' });
    if (path === '/onboarding') {
      me = { user: { lang: body.lang, createdAt: '2026-12-17T00:00:00Z' }, habit: body.habit };
      return json(201, me);
    }
    if (path === '/me' && req.method() === 'PATCH') {
      me.user.lang = body.lang;
      return json(200, me);
    }
    if (path === '/habit') {
      me.habit = body;
      return json(200, me);
    }
    if (path === '/me' && req.method() === 'DELETE') {
      me = { user: null, habit: null };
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
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: `T${auths}`, user: { lang: 'ru', createdAt: '' }, habit: HABIT }) });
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
