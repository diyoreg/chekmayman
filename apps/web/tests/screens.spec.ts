import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { PNG } from 'pngjs';

// Скрипт Telegram WebApp подменяется пустым: тесты не ходят в сеть, а поддельный Telegram из fakeTelegram
// не перезаписывается настоящим SDK. Поведение вне Telegram проверяет тест с platform unknown.
test.beforeEach(async ({ page }) => {
  await page.route('https://telegram.org/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
});

/** Доля пикселей, которые отличаются между двумя снимками. */
const changed = (a: Buffer, b: Buffer) => {
  const x = PNG.sync.read(a).data;
  const y = PNG.sync.read(b).data;
  let n = 0;
  for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) n++;
  return n / (x.length / 4);
};

/** Видимая часть формы: снимок за краем окна заставляет Chrome менять размер вида, и холст перерисовывается. */
const orbClip = async (page: Page) => {
  const b = (await page.locator('[data-orb]').first().boundingBox())!;
  const w = page.viewportSize()!.width;
  const x = Math.max(0, b.x);
  return { x, y: b.y, width: Math.min(w, b.x + b.width) - x, height: b.height };
};

// onb-N: шаг N первого запуска (?onboarding=1&step=N), варианты из VARIANTS, остальные через ?screen=.
const SCREENS = [
  'home', 'onb-0', 'onb-1', 'onb-2', 'onb-3', 'calc', 'help', 'health', 'community', 'learn', 'article', 'profile', 'profile-edit', 'privacy',
  'home-history', 'home-new-streak', 'home-paused', 'home-planned', 'health-history', 'health-planned', 'stages', 'stages-history', 'stages-paused', 'profile-checkin', 'maintenance', 'health-paused', 'calc-history', 'lapse', 'lapse-done', 'lapse-done-relapse', 'restart', 'reasons', 'profile-paused',
];
/** Состояния после срыва: history — были срывы, paused — снова курит, kind — какой срыв только что записан. */
const VARIANTS: Record<string, string> = {
  'home-history': 'screen=home&history=1&cravings=12',
  'home-paused': 'screen=home&paused=1&cravings=12',
  'home-new-streak': 'screen=home&history=1&fresh=1',
  'home-planned': 'screen=home&planned=1',
  'health-history': 'screen=health&history=1',
  'health-planned': 'screen=health&planned=1',
  'stages-history': 'screen=stages&history=1',
  'stages-paused': 'screen=stages&paused=1',
  'profile-checkin': 'screen=profile&checkin=1',
  maintenance: 'maintenance=1',
  'health-paused': 'screen=health&paused=1',
  'calc-history': 'screen=calc&history=1',
  'lapse-done': 'screen=lapse-done&history=1',
  'lapse-done-relapse': 'screen=lapse-done&paused=1&kind=relapse',
  restart: 'screen=restart&paused=1',
  'profile-paused': 'screen=profile&paused=1',
};
const LANGS = ['uz', 'uz-Cyrl', 'ru'] as const;
const THEMES = ['dark', 'light'] as const;
type Theme = (typeof THEMES)[number];
const BG: Record<Theme, string> = { dark: '#0a0c0b', light: '#eef2ee' };

const settle = async (page: Page) => {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
};

const open = async (page: Page, screen: string, theme: Theme, extra = '&static=1') => {
  const where = screen.startsWith('onb-') ? `onboarding=1&step=${screen.slice(4)}` : (VARIANTS[screen] ?? `screen=${screen}`);
  await page.goto(`./?${where}&theme=${theme}${extra}`);
  await settle(page);
};

const lum = (r: number, g: number, b: number) => {
  const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

/** Текст не обрезан, не уходит за край, нет горизонтальной прокрутки и интерпунктов. */
const layoutProblems = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    // На телефоне слишком широкая страница расширяет и сам layout viewport: сравниваем с видимой областью.
    const screenW = window.visualViewport?.width ?? window.innerWidth;
    if (document.documentElement.scrollWidth > screenW + 0.5 || window.innerWidth > screenW + 0.5) out.push('страница шире экрана');
    document.querySelectorAll('body *').forEach((el) => {
      const e = el as HTMLElement;
      // Название в шапке при прокрутке обрезается многоточием намеренно: место между кнопками Telegram.
      if (e.closest('[data-mock], [data-top-edge]') || e.classList.contains('sr-only') || !e.childNodes.length) return;
      const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!hasText) return;
      const cs = getComputedStyle(e);
      if (e.scrollWidth > e.clientWidth + 1 && cs.overflowX !== 'visible') out.push(`обрезано по ширине: ${e.textContent!.trim().slice(0, 40)}`);
      const r = e.getBoundingClientRect();
      if (r.right > window.innerWidth + 0.5 || r.left < -0.5) out.push(`за краем экрана: ${e.textContent!.trim().slice(0, 40)}`);
    });
    if (/[\u00b7\u2022\u2219]/.test(document.body.innerText)) out.push('интерпункт в тексте');
    return out;
  });

/**
 * Контраст текста на форме и на обложках по пикселям: прячем текст, снимаем фон под каждой строкой и
 * сравниваем цвет текста с самым неудобным местом под ним: самым светлым и самым тёмным (2-й и 98-й
 * процентили), берём худшее. WCAG: 4,5:1, крупный текст 3:1.
 */
const formContrast = async (page: Page) => {
  const boxes = await page.$$eval('[data-on-mesh]', (els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight) >= 700);
      const rgb = cs.color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
      (e as HTMLElement).style.color = 'transparent';
      return { name: e.textContent!.trim(), need: large ? 3 : 4.5, rgb, clip: { x: r.x, y: r.y, width: r.width, height: r.height } };
    }),
  );
  expect(boxes.length).toBeGreaterThan(0);
  const out: { name: string; need: number; ratio: number }[] = [];
  for (const b of boxes) {
    const png = PNG.sync.read(await page.screenshot({ clip: b.clip }));
    const ls: number[] = [];
    for (let i = 0; i < png.data.length; i += 4) ls.push(lum(png.data[i], png.data[i + 1], png.data[i + 2]));
    ls.sort((a, c) => a - c);
    const text = lum(b.rgb[0], b.rgb[1], b.rgb[2]);
    const against = (bg: number) => (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05);
    const ratio = Math.min(against(ls[Math.floor(ls.length * 0.02)]), against(ls[Math.floor(ls.length * 0.98)]));
    out.push({ name: b.name, need: b.need, ratio: Math.round(ratio * 100) / 100 });
  }
  return out;
};

/** Проверяет все строки и запоминает худший запас: самый низкий контраст мелкого и крупного текста за тест. */
const worst = { small: Infinity, large: Infinity };
const expectContrast = async (page: Page, where: string) => {
  for (const r of await formContrast(page)) {
    expect(r.ratio, `${where}: ${r.name}`).toBeGreaterThanOrEqual(r.need);
    const k = r.need === 3 ? 'large' : 'small';
    worst[k] = Math.min(worst[k], r.ratio);
  }
};
test.afterAll(() => {
  if (worst.small < Infinity) console.log(`Худший контраст текста на форме: мелкий ${worst.small}:1 (нужно 4,5), крупный ${worst.large}:1 (нужно 3)`);
});

// Кадры анимации, на которых проверяется текст: форма за это время проходит разные силуэты и положения света.
const FRAMES = [0, 7_000, 14_000, 21_000, 28_000, 41_000, 60_000, 95_000];

for (const theme of THEMES) {
  test.describe(theme, () => {
    for (const screen of SCREENS) {
      test.describe(screen, () => {
        test('снимок экрана', async ({ page }) => {
          await open(page, screen, theme);
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          await page.screenshot({ path: `shots/${theme}-${screen}.png` });
          const scrolled = await page.evaluate(() => {
            const max = document.documentElement.scrollHeight - innerHeight;
            if (max < 40) return false;
            scrollTo(0, max);
            return true;
          });
          if (scrolled) {
            await page.waitForTimeout(350);
            await page.screenshot({ path: `shots/${theme}-${screen}-end.png` });
          }
        });

        test('доступность WCAG 2.1 AA, включая контраст', async ({ page }) => {
          await open(page, screen, theme);
          const res = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .exclude('[data-mock]')
            .analyze();
          const report = res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.failureSummary ?? '').split('\n').slice(1, 2).join('')).join(' | ')}`);
          expect(report).toEqual([]);
        });

        test('зоны нажатия не меньше 44×44 pt', async ({ page }) => {
          await open(page, screen, theme);
          const small = await page.$$eval('button, a, input, [role=button], [role=switch], label', (els) =>
            els
              .filter((e) => !e.closest('[data-mock]'))
              .map((e) => {
                const r = e.getBoundingClientRect();
                const hit = (e.closest('label, button, a') ?? e).getBoundingClientRect();
                return { what: (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 40), w: Math.round(Math.max(r.width, hit.width)), h: Math.round(Math.max(r.height, hit.height)), visible: r.width > 0 && r.height > 0 };
              })
              .filter((x) => x.visible && (x.w < 44 || x.h < 44)),
          );
          expect(small).toEqual([]);
        });

        test('текст не обрезан, нет горизонтальной прокрутки и интерпунктов', async ({ page }) => {
          await open(page, screen, theme);
          expect(await layoutProblems(page)).toEqual([]);
        });
      });
    }

    // ---------- Живая форма ----------

    test('home: текст на форме контрастен в любом кадре анимации (по пикселям)', async ({ page }) => {
        // Десятки снимков по кадрам: на загруженной машине дольше 30 секунд.
        test.setTimeout(120_000);
      for (const screen of ['home', 'home-paused']) {
        for (const frame of FRAMES) {
          await open(page, screen, theme, `&static=1&frame=${frame}`);
          await expectContrast(page, `${screen}, кадр ${frame}`);
        }
      }
    });

    test('help: текст на форме контрастен на вдохе и на выдохе, в каждой фазе (по пикселям)', async ({ page }) => {
        // Десятки снимков по кадрам: на загруженной машине дольше 30 секунд.
        test.setTimeout(120_000);
      // Секунды 61 и 65: «Nafas oling» и самая длинная подпись «Nafas chiqaring».
      for (const breath of [0.82, 1]) {
        for (const tick of [61, 65]) {
          for (const frame of [0, 21_000, 41_000, 95_000]) {
            await open(page, 'help', theme, `&static=1&frame=${frame}&breath=${breath}&tick=${tick}`);
            await expectContrast(page, `масштаб ${breath}, секунда ${tick}, кадр ${frame}`);
          }
        }
      }
    });

    for (const screen of ['learn']) {
      test(`${screen}: текст обложки не заходит на гальку и контрастен (по пикселям)`, async ({ page }) => {
        await open(page, screen, theme);
        await expectContrast(page, screen);
      });
    }

    test('форма живая: без static шейдер рисует кадры и картинка меняется', async ({ page }) => {
      await countDraws(page);
      await open(page, 'home', theme, '');
      await page.waitForTimeout(600);
      expect(await drawsDuring(page, 2000)).toBeGreaterThan(10);
      const clip = await orbClip(page);
      const a = await page.screenshot({ clip, animations: 'allow' });
      await page.waitForTimeout(1000);
      const b = await page.screenshot({ clip, animations: 'allow' });
      expect(changed(a, b)).toBeGreaterThan(0.2);
    });

    test('форма на паузе, когда вкладка скрыта', async ({ page }) => {
      await countDraws(page);
      await open(page, 'home', theme, '');
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForTimeout(300);
      expect(await drawsDuring(page, 2000)).toBe(0);
    });

    test('форма на паузе, когда ушла под шапку, и снова живая после возврата', async ({ page }) => {
      await countDraws(page);
      await open(page, 'home', theme, '');
      // Главный экран короткий: добавляем места снизу, чтобы форму можно было увести под шапку целиком.
      await page.evaluate(() => {
        document.body.style.paddingBottom = '600px';
        scrollTo(0, 560);
      });
      await page.waitForTimeout(600);
      expect(await drawsDuring(page, 2000)).toBe(0);
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(600);
      expect(await drawsDuring(page, 1000)).toBeGreaterThan(5);
    });

    for (const screen of ['home', 'help']) {
      // На экране тяги таймер при этом идёт: ноль кадров значит, что он шейдер не перерисовывает.
      test(`${screen}: при prefers-reduced-motion форма неподвижна`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await countDraws(page);
        await open(page, screen, theme, '');
        await expect(page.locator('[data-orb]').first()).toHaveAttribute('data-still', '1');
        await page.waitForTimeout(1000);
        if (screen === 'help') {
          const before = await page.locator('[data-tick]').textContent();
          await page.waitForTimeout(1200);
          expect(await page.locator('[data-tick]').textContent()).not.toBe(before);
        }
        // Ни одного кадра шейдера за 3 секунды и ни одной идущей CSS-анимации.
        expect(await drawsDuring(page, 3000)).toBe(0);
        const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
        expect(running).toBe(0);
      });
    }

    test('help: ?static=1 замораживает форму и анимации', async ({ page }) => {
      await countDraws(page);
      await open(page, 'help', theme);
      await page.waitForTimeout(500);
      expect(await drawsDuring(page, 2000)).toBe(0);
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
      expect(running).toBe(0);
    });

    test('цифры не табличные: числа не рвутся, тикающее стоит в блоке постоянной ширины', async ({ page }) => {
      for (const screen of SCREENS) {
        await open(page, screen, theme);
        const res = await page.evaluate(() => {
          const tabular: string[] = [];
          document.querySelectorAll('body *').forEach((el) => {
            if (el.closest('[data-mock]')) return;
            const own = [...el.childNodes].some((n) => n.nodeType === 3 && /\d/.test(n.textContent!));
            if (own && getComputedStyle(el).fontVariantNumeric.includes('tabular')) tabular.push(el.textContent!.trim().slice(0, 30));
          });
          const loose = [...document.querySelectorAll<HTMLElement>('[data-ticking]')].filter((e) => getComputedStyle(e).display !== 'inline-block' || !e.style.width).map((e) => e.textContent!);
          return { tabular, loose, ticking: document.querySelectorAll('[data-ticking]').length };
        });
        expect(res.tabular, screen).toEqual([]);
        expect(res.loose, screen).toEqual([]);
        if (screen === 'home') expect(res.ticking).toBe(1);
        if (screen === 'help') expect(res.ticking).toBe(2);
      }
    });

    test('help: «Oʻtib ketdi» первую минуту тональная, потом акцентная', async ({ page }) => {
      await open(page, 'help', theme, '&static=1&tick=10');
      const button = page.locator('[data-calm]');
      await expect(button).toHaveAttribute('data-calm', '1');
      const calm = await button.evaluate((e) => getComputedStyle(e).backgroundColor);
      await open(page, 'help', theme);
      await expect(button).toHaveAttribute('data-calm', '0');
      expect(await button.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(calm);
    });

    test('community: своя строка приглушена и без места, пока показ в рейтинге выключен', async ({ page }) => {
      await open(page, 'community', theme);
      const you = page.locator('[data-you]');
      await expect(you).toHaveAttribute('data-you', 'hidden');
      await expect(you).toContainText('—');
      await page.getByRole('switch').click();
      await expect(you).toHaveAttribute('data-you', 'shown');
      await expect(you).toContainText('37');
    });

    test('слабое устройство (?low=1): холст до 0,25 Мп и около 30 кадров в секунду, пауза при скрытой вкладке', async ({ page }) => {
      await countDraws(page);
      await open(page, 'home', theme, '&low=1');
      await page.waitForTimeout(600);
      const pixels = await page.evaluate(() => {
        const c = document.querySelector('canvas')!;
        return c.width * c.height;
      });
      expect(pixels).toBeLessThanOrEqual(250_000);
      const draws = await drawsDuring(page, 2000);
      expect(draws).toBeGreaterThan(20);
      expect(draws).toBeLessThan(75);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForTimeout(300);
      expect(await drawsDuring(page, 1500)).toBe(0);
    });

    // ---------- Узкий Android 360×800 ----------

    test.describe('Android 360×800', () => {
      test.use({ viewport: { width: 360, height: 800 } });

      // Русский длиннее узбекского: вёрстка проверяется на всех трёх языках.
      for (const screen of SCREENS) {
        for (const lang of LANGS) {
          test(`${screen} ${lang}: вёрстка и снимок`, async ({ page }) => {
            await open(page, screen, theme, `&static=1&lang=${lang}`);
            expect(await layoutProblems(page)).toEqual([]);
            await page.screenshot({ path: `shots/360/${theme}-${screen}-${lang}.png` });
          });
        }
      }

      test('home, help и обложки: текст контрастен (по пикселям)', async ({ page }) => {
        // Десятки снимков по кадрам: на загруженной машине дольше 30 секунд.
        test.setTimeout(120_000);
        for (const [screen, extra] of [['home', ''], ['home-paused', ''], ['home-planned', ''], ['help', '&breath=0.82&tick=65'], ['help', '&breath=1&tick=65']]) {
          for (const frame of FRAMES) {
            await open(page, screen, theme, `&static=1&frame=${frame}${extra}`);
            await expectContrast(page, `${screen}${extra}, кадр ${frame}`);
          }
        }
        for (const screen of ['learn']) {
          await open(page, screen, theme);
          await expectContrast(page, screen);
        }
      });
    });
  });
}

// Считаем вызовы отрисовки WebGL: прямой показатель того, тратит ли форма батарею.
function countDraws(page: Page) {
  return page.addInitScript(() => {
    (window as any).__draws = 0;
    for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const draw = C.prototype.drawArrays;
      C.prototype.drawArrays = function (this: WebGLRenderingContext, ...a: Parameters<typeof draw>) {
        (window as any).__draws++;
        return draw.apply(this, a);
      };
    }
  });
}
async function drawsDuring(page: Page, ms: number) {
  const a = await page.evaluate(() => (window as any).__draws as number);
  await page.waitForTimeout(ms);
  return (await page.evaluate(() => (window as any).__draws as number)) - a;
}

// ---------- Откуда берётся тема ----------

/** Подставной Telegram.WebApp: запоминает, в какие цвета его красили, и умеет сменить тему. */
const fakeTelegram = (page: Page, colorScheme: Theme, platform = 'ios') =>
  page.addInitScript(
    ([scheme, plat]) => {
      const handlers: Record<string, () => void> = {};
      const calls: string[][] = [];
      (window as any).__tgCalls = calls;
      (window as any).Telegram = {
        WebApp: {
          platform: plat,
          colorScheme: scheme,
          ready() {},
          setHeaderColor: (c: string) => calls.push(['header', c]),
          setBackgroundColor: (c: string) => calls.push(['background', c]),
          setBottomBarColor: (c: string) => calls.push(['bottomBar', c]),
          onEvent: (name: string, cb: () => void) => (handlers[name] = cb),
          switchTheme(next: string) {
            this.colorScheme = next;
            handlers.themeChanged?.();
          },
        },
      };
    },
    [colorScheme, platform],
  );

const tgColors = (page: Page) => page.evaluate(() => Object.fromEntries(((window as any).__tgCalls as string[][]).slice(-3)));
const pageBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

test.describe('тема', () => {
  for (const theme of THEMES) {
    test(`вне Telegram берётся из prefers-color-scheme: ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('./?screen=home&static=1');
      await settle(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      expect(await pageBg(page)).toBe(rgb(BG[theme]));
    });

    test(`в Telegram берётся из colorScheme, шапка, фон и нижняя панель красятся под неё: ${theme}`, async ({ page }) => {
      const system = theme === 'light' ? 'dark' : 'light';
      await page.emulateMedia({ colorScheme: system });
      await fakeTelegram(page, theme);
      await page.goto('./?screen=home&static=1');
      await settle(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      expect(await tgColors(page)).toEqual({ header: BG[theme], background: BG[theme], bottomBar: BG[theme] });
    });
  }

  test('themeChanged переключает тему на лету вместе с цветами Telegram', async ({ page }) => {
    await fakeTelegram(page, 'dark');
    await page.goto('./?screen=home&static=1');
    await settle(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.evaluate(() => (window as any).Telegram.WebApp.switchTheme('light'));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await pageBg(page)).toBe(rgb(BG.light));
    expect(await tgColors(page)).toEqual({ header: BG.light, background: BG.light, bottomBar: BG.light });
    await page.evaluate(() => (window as any).Telegram.WebApp.switchTheme('dark'));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await tgColors(page)).toEqual({ header: BG.dark, background: BG.dark, bottomBar: BG.dark });
  });

  test('смена системной темы вне Telegram подхватывается без перезагрузки', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('./?screen=home&static=1');
    await settle(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('скрипт Telegram вне Telegram (platform unknown) не решает за систему', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await fakeTelegram(page, 'light', 'unknown');
    await page.goto('./?screen=home&static=1');
    await settle(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  // Для листа sheets/0-accent.png: главный экран с акцентом по умолчанию и с более бирюзовым.
  for (const accent of ['3ddc84', '45d9a0']) {
    test(`?accent=${accent}: акцент тёмной темы подменяется, контраст сохраняется`, async ({ page }) => {
      await page.goto(`./?screen=home&static=1&theme=dark&accent=${accent}`);
      await settle(page);
      const used = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-accent').trim());
      expect(used).toBe(`#${accent}`);
      const res = await new AxeBuilder({ page }).withTags(['wcag2aa']).exclude('[data-mock]').analyze();
      expect(res.violations.map((v) => v.id)).toEqual([]);
      await page.screenshot({ path: `shots/accent/dark-home-${accent}.png` });
      await expectContrast(page, `акцент ${accent}`);
    });
  }

  test('?theme= сильнее Telegram и системы', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await fakeTelegram(page, 'light');
    await page.goto('./?screen=home&static=1&theme=dark');
    await settle(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await tgColors(page)).toEqual({ header: BG.dark, background: BG.dark, bottomBar: BG.dark });
  });
});
