import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ShaderMount } from '@paper-design/shaders-react';
import { BookOpen, CheckCircle, Heartbeat, House, UsersThree } from '@phosphor-icons/react';
import { useT } from './i18n';
import { FORM_FRAGMENT, formPalette } from './form';
import { useTheme } from './theme';

export type Tab = 'home' | 'health' | 'help' | 'community' | 'learn';

const params = new URLSearchParams(location.search);
export const STATIC = params.has('static');
/** Для снимков и тестов: какой кадр формы заморозить (мс) и в какой фазе дыхания (масштаб). */
const FRAME = Number(params.get('frame') ?? 41_000);
const BREATH = Number(params.get('breath') ?? 0.94);

const useReducedMotion = () => {
  const q = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
};

// ---------- Живая форма ----------

/**
 * Как форма стоит в своём холсте. center: центр в долях холста; radius: в долях половины меньшей стороны;
 * wobble: насколько край живёт и форма вращается (0: неподвижный круг); turn: начальный поворот перелива;
 * arcStart и arc: светлая дуга по часовой стрелке от 12 часов, в долях оборота; fade: гасить ли свечение
 * к границам холста.
 */
export type Pose = { center: [number, number]; radius: number; wobble: number; turn: number; arcStart: number; arc: number; fade: boolean };

/** Главный экран: жемчужина целиком, светлая дуга показывает прогресс до следующего этапа. */
export const poseProgress = (progress: number): Pose => ({ center: [0.5, 0.5], radius: 0.83, wobble: 1, turn: 0, arcStart: 0, arc: Math.max(0, Math.min(1, progress)), fade: true });
/** Экран тяги: та же жемчужина меньше, свет слева сверху: здесь кромка ничего не отсчитывает. */
export const POSE_BREATH: Pose = { center: [0.5, 0.5], radius: 0.78, wobble: 1, turn: 1.2, arcStart: 0.74, arc: 0.4, fade: true };
/** Обложка Bilim: жемчужина у правого нижнего угла, треть срезана краем карточки, свет сверху слева. */
export const POSE_COVER: Pose = { center: [0.88, 0.6], radius: 1.05, wobble: 0, turn: 2.4, arcStart: 0.86, arc: 0.36, fade: false };

/** Проверяем WebGL2 один раз; пробный контекст сразу отпускаем. */
export const WEBGL = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
})();

/*
 * Три ступени качества. Слабый Android (мало памяти или ядер; для тестов ?low=1): 0,25 Мп и 30 кадров
 * в секунду. Сильные устройства: до 0,9 Мп, чтобы холст меньше растягивался и зерно не шло пятнами.
 * Остальные: 0,6 Мп.
 */
const nav = navigator as Navigator & { deviceMemory?: number };
export const LOW = params.has('low') || (/Android/i.test(nav.userAgent) && ((nav.deviceMemory ?? 8) <= 3 || (nav.hardwareConcurrency ?? 8) <= 4));
const HIGH = !LOW && (/iPhone|iPad|Macintosh/.test(nav.userAgent) || ((nav.deviceMemory ?? 4) >= 8 && (nav.hardwareConcurrency ?? 4) >= 8));
const MAX_PIXELS = LOW ? 250_000 : HIGH ? 900_000 : 600_000;
const FRAME_GAP = 31; // мс между кадрами на слабых устройствах: около 30 кадров в секунду

const FULL: CSSProperties = { width: '100%', height: '100%' };

type Mount = HTMLDivElement & { paperShaderMount?: { setFrame: (ms: number) => void; getCurrentFrame: () => number } };
type FormProps = { pose: Pose; still: boolean; paused?: boolean; speed?: number; frame?: number; className?: string };

/**
 * Один шейдер на всю форму. Paper Shaders сам ставит его на паузу, когда вкладка скрыта или холст ушёл
 * за экран; при speed 0 рисуется один кадр. memo: таймер экрана тяги перерисовывает родителя раз в секунду,
 * шейдер это трогать не должно.
 */
export const Form = memo(({ pose, still, paused = false, speed = 1, frame = FRAME, className = '' }: FormProps) => {
  const theme = useTheme();
  const mount = useRef<Mount>(null);
  const uniforms = useMemo(
    () => ({
      ...formPalette(theme),
      u_center: pose.center,
      u_radius: pose.radius,
      u_wobble: pose.wobble,
      u_turn: pose.turn,
      u_arcStart: pose.arcStart,
      u_arc: pose.arc,
      u_fade: pose.fade ? 1 : 0,
    }),
    [theme, pose],
  );
  const live = !still && !paused;
  useEffect(() => {
    // Слабые устройства: кадры подаём сами, через один, вместо цикла Paper Shaders на частоте экрана.
    if (!LOW || !live) return;
    let raf = 0;
    let last = 0;
    let prev = performance.now();
    let clock = mount.current?.paperShaderMount?.getCurrentFrame() ?? 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) prev = now;
      else if (now - last >= FRAME_GAP) {
        clock += (now - prev) * speed;
        prev = last = now;
        mount.current?.paperShaderMount?.setFrame(clock);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [live, speed]);
  // Без WebGL остаётся неподвижный силуэт тех же цветов.
  if (!WEBGL) return <FormFallback className={className} />;
  return (
    <ShaderMount
      ref={mount as never}
      className={className}
      fragmentShader={FORM_FRAGMENT}
      uniforms={uniforms}
      speed={live && !LOW ? speed : 0}
      frame={still ? frame : 0}
      minPixelRatio={1}
      maxPixelCount={MAX_PIXELS}
      style={FULL}
      aria-hidden
    />
  );
});

/** Знак бренда, как в логотипе: перламутровый круг цветами темы. Стоит в центре нижней панели. */
export const Pebble = ({ size, className = '' }: { size: number; className?: string }) => (
  <span className={`flex shrink-0 items-center justify-center ${className}`} style={{ width: size, height: size }} aria-hidden>
    <span className="sheen block" style={{ width: size * 0.875, height: size * 0.875 }} />
  </span>
);

/** Без WebGL: неподвижная жемчужина тех же цветов, тот же перелив средствами CSS. */
const FormFallback = ({ className }: { className: string }) => (
  <div className={`form-fallback flex items-center justify-center ${className}`} style={FULL} aria-hidden>
    <span className="sheen block aspect-square" style={{ height: '78%' }} />
  </div>
);

/**
 * Живая форма с содержимым внутри. Холст шире и выше блока, чтобы свечению было куда уйти.
 * На экране тяги блок дышит по квадрату 4-4-4-4 (CSS, только transform). На касание форма чуть
 * сжимается и кромка на 150 мс становится ярче.
 * При prefers-reduced-motion и ?static=1 всё неподвижно: один кадр шейдера, ни одной анимации.
 */
export const Orb = ({ height, children, pose, breathing = false }: { height: number | string; children?: ReactNode; pose: Pose; breathing?: boolean }) => {
  const reduced = useReducedMotion();
  const still = STATIC || reduced;
  const box = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    // Под шапкой форму не видно: считаем её ушедшей за экран раньше, чем это сделает сам Paper Shaders.
    const top = document.querySelector<HTMLElement>('[data-top-edge]')?.offsetHeight ?? 0;
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { rootMargin: `-${top}px 0px 0px 0px` });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={box} className="orb relative w-full overflow-x-clip" style={{ height }} onTouchStart={noop}>
      {/* На экране тяги дышит весь блок вместе с текстом: на выдохе текст остаётся внутри формы. */}
      <div className={`absolute inset-0 ${breathing ? 'breath' : ''}`} style={breathing ? ({ '--breath': BREATH } as CSSProperties) : undefined}>
        <div className="pointer-events-none absolute -inset-x-6 -inset-y-6" data-orb data-still={still ? '1' : '0'}>
          <div className="orb-press h-full w-full">
            <Form pose={pose} still={still} paused={away} speed={breathing ? 1.1 : 1.2} />
          </div>
        </div>
        <div className="on-form absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
      </div>
    </div>
  );
};
// Пустой обработчик касания: без него iOS не включает :active у блока.
const noop = () => {};

/**
 * Карточка-обложка: галька справа, срезана краем карточки, текст слева на фоне карточки.
 * Кадр неподвижный. Внутри кнопки обложка собирается из span (as="span"), иначе из div.
 */
export const Cover = ({ height, children, pose = POSE_COVER, frame, as: Tag = 'div' }: { height: number; children?: ReactNode; pose?: Pose; frame?: number; as?: 'div' | 'span' }) => (
  <Tag className="relative block overflow-hidden rounded-[24px] bg-[var(--c-card)]" style={{ height }}>
    <Tag className="absolute inset-0 block" data-cover>
      <Form pose={pose} still frame={frame} />
    </Tag>
    <Tag className="relative flex h-full flex-col justify-end p-5">{children}</Tag>
  </Tag>
);

/** Число, которое тикает: блок постоянной ширины, чтобы соседний текст не дрожал. Цифры при этом обычные. */
const ALIGN = { center: 'text-center', left: 'text-left', right: 'text-right' } as const;
export const Tick = ({ children, width, className = '', align = 'center' }: { children: ReactNode; width: string; className?: string; align?: keyof typeof ALIGN }) => (
  <span data-ticking className={`inline-block ${ALIGN[align]} ${className}`} style={{ width }}>
    {children}
  </span>
);

// ---------- Макет телефона: статус-бар и кнопки Telegram в полноэкранном режиме ----------

const StatusIcons = () => (
  <svg width="78" height="13" viewBox="0 0 78 13" fill="currentColor" aria-hidden>
    <rect x="0" y="8" width="3" height="5" rx="1" />
    <rect x="5" y="5.5" width="3" height="7.5" rx="1" />
    <rect x="10" y="3" width="3" height="10" rx="1" />
    <rect x="15" y="0.5" width="3" height="12.5" rx="1" />
    <path d="M33 3.2a9.6 9.6 0 0 1 12.8 0l-1.4 1.5a7.6 7.6 0 0 0-10 0Zm2.4 2.6a6 6 0 0 1 8 0l-1.4 1.5a4 4 0 0 0-5.2 0Zm2.4 2.6a2.4 2.4 0 0 1 3.2 0l-1.6 1.7Z" />
    <rect x="51" y="0.5" width="24" height="12" rx="3.6" fill="none" stroke="currentColor" opacity="0.4" />
    <rect x="53" y="2.5" width="17" height="8" rx="2" />
    <path d="M76.5 4.5v4a2 2 0 0 0 0-4Z" opacity="0.4" />
  </svg>
);

export const MockChrome = ({ back }: { back?: boolean }) => {
  const t = useT();
  return (
  <div data-mock aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 text-[var(--c-label)]">
    <div className="relative flex h-[54px] items-center justify-between px-8 pt-1">
      <span className="text-[17px] font-semibold">22:14</span>
      <div className="absolute left-1/2 top-[11px] h-[37px] w-[124px] -translate-x-1/2 rounded-full bg-black" />
      <StatusIcons />
    </div>
    <div className="flex h-[46px] items-center justify-between px-4">
      <span className="flex h-8 items-center gap-1.5 rounded-full bg-[var(--c-chrome)] px-3.5 text-[15px] font-medium backdrop-blur-xl">
        {back ? (
          <svg width="9" height="15" viewBox="0 0 9 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7.5 1.5 1.5 7.5l6 6" /></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" /></svg>
        )}
        {back ? t.tg.back : t.tg.close}
      </span>
      <span className="flex h-8 w-12 items-center justify-center gap-[3px] rounded-full bg-[var(--c-chrome)] backdrop-blur-xl">
        <i className="h-1 w-1 rounded-full bg-current" />
        <i className="h-1 w-1 rounded-full bg-current" />
        <i className="h-1 w-1 rounded-full bg-current" />
      </span>
    </div>
    <div className="fixed bottom-2 left-1/2 z-50 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-[var(--c-label)]" />
  </div>
  );
};

/** Кнопка «Назад» Telegram: показана, пока есть обработчик. Вне Telegram ничего не делает. */
export const useBackButton = (onBack: (() => void) | null) => {
  useEffect(() => {
    const b = (window as any).Telegram?.WebApp?.BackButton;
    if (!b || !onBack) {
      b?.hide?.();
      return;
    }
    b.onClick(onBack);
    b.show();
    return () => {
      b.offClick(onBack);
      b.hide();
    };
  }, [onBack]);
};

// ---------- Каркас экрана ----------

/** Сплошной фон под часами и кнопками Telegram; при прокрутке там появляются название экрана и волосяная линия. */
const TopEdge = ({ title, shown }: { title?: string; shown: boolean }) => (
  <div
    aria-hidden
    data-top-edge
    className={`pointer-events-none fixed inset-x-0 top-0 z-40 border-b bg-[var(--c-bg)] transition-opacity duration-200 ${shown ? 'border-[var(--c-hairline)] opacity-100' : 'border-transparent opacity-0'}`}
    style={{ height: 'calc(var(--safe-top) + 4px)' }}
  >
    {/* Между кнопками Telegram «Назад» и «...»: длинное название обрезается, а не уходит под них. */}
    {title && <div className="absolute left-[112px] right-[112px] top-[66px] truncate text-center text-[17px] font-semibold">{title}</div>}
  </div>
);

export const Screen = ({ children, tabbar = true, title, bottom }: { children: ReactNode; tabbar?: boolean; title?: string; bottom?: number }) => {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => {
      setScrolled(scrollY > 24);
      // Есть ли содержимое под нижней панелью: по этому признаку у неё появляется волосяная линия.
      document.documentElement.toggleAttribute('data-more', scrollY + innerHeight < document.documentElement.scrollHeight - 2);
    };
    on();
    addEventListener('scroll', on, { passive: true });
    addEventListener('resize', on);
    return () => {
      removeEventListener('scroll', on);
      removeEventListener('resize', on);
    };
  }, []);
  return (
    <main className="rise min-h-dvh" style={{ paddingTop: 'calc(var(--safe-top) + 8px)', paddingBottom: `calc(var(--safe-bottom) + ${bottom ?? (tabbar ? 84 : 24)}px)` }}>
      <TopEdge title={title} shown={scrolled} />
      {children}
    </main>
  );
};

/** Закреплённый низ экрана без панели вкладок: сплошной фон, волосяная линия, когда под ним есть содержимое. */
export const BottomBar = ({ children }: { children: ReactNode }) => (
  <div className="bottom-bar fixed inset-x-0 bottom-0 z-30 px-4 pt-3" style={{ paddingBottom: 'calc(var(--safe-bottom) + 8px)' }}>
    {children}
  </div>
);

export const LargeTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="px-5 pb-5 pt-2 text-[40px] font-extrabold leading-[44px] tracking-[-0.02em]">{children}</h1>
);

/** Заголовок вложенного экрана (статья, политика, правка профиля): один размер везде. */
export const DetailTitle = ({ children }: { children: ReactNode }) => (
  <h1 className="mx-5 mt-2 text-balance text-[34px] font-extrabold leading-[40px] tracking-[-0.02em] [hyphens:auto] short:text-[30px] short:leading-9">{children}</h1>
);

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`mx-4 rounded-[24px] bg-[var(--c-card)] ${className}`}>{children}</div>
);

export const SectionHead = ({ children, action, first = false }: { children: ReactNode; action?: ReactNode; first?: boolean }) => (
  <div className={`mx-5 mb-3 ${first ? 'mt-3' : 'mt-9'} flex min-h-[28px] items-end justify-between`}>
    <h2 className="min-w-0 text-balance text-[24px] font-bold leading-7 tracking-[-0.01em]">{children}</h2>
    {action}
  </div>
);

/** Ссылка-действие справа от заголовка секции; зона нажатия 44 pt. */
export const HeadLink = ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => (
  <button onClick={onClick} className="-mb-2.5 -mr-3 flex h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[15px] font-semibold text-[var(--c-accent)]">
    {children}
  </button>
);

/** Тонкая полоса прогресса: дорожка и заливка акцентом. */
export const Bar = ({ value, className = '' }: { value: number; className?: string }) => (
  <div className={`h-2 overflow-hidden rounded-full bg-[var(--c-fill-strong)] ${className}`} aria-hidden>
    {/* Перелив привязан к дорожке: короткая полоса показывает его начало, а не весь, сжатый в отрезок. */}
    <div className="accent-fill h-full rounded-full" style={{ width: `${Math.min(100, value * 100)}%`, backgroundSize: `${100 / Math.max(0.01, Math.min(1, value))}% 100%` }} />
  </div>
);

type Btn = { children: ReactNode; onClick?: () => void; className?: string; disabled?: boolean };

/** Главная кнопка. calm: тональная, пока действие не хочется подсказывать; в акцент переходит плавно. */
export const PrimaryButton = ({ children, onClick, className = '', calm = false, disabled = false }: Btn & { calm?: boolean }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    data-calm={calm ? '1' : '0'}
    className={`flex h-14 items-center justify-center gap-2 rounded-full px-6 text-[17px] font-bold transition-colors duration-700 ${disabled ? 'bg-[var(--c-fill-strong)] text-[var(--c-label)] opacity-60' : calm ? 'bg-[var(--c-fill)] text-[var(--c-label)]' : 'accent-fill'} ${className}`}
  >
    {children}
  </button>
);

/** Светлая капсула: единственная кнопка на живой форме. Одинаковая в обеих темах, как и сама форма. */
export const LightButton = ({ children, onClick, className = '' }: Btn) => (
  <button onClick={onClick} className={`flex h-14 items-center justify-center rounded-full bg-[var(--c-form-btn)] px-8 text-[17px] font-bold text-[var(--c-form-btn-text)] ${className}`}>
    {children}
  </button>
);

/** Номер пункта: один вид для пунктов статьи и правил чата. */
export const Num = ({ n, leading = 'leading-[26px]' }: { n: number; leading?: string }) => (
  <span className={`w-5 shrink-0 text-[17px] font-bold text-[var(--c-accent)] ${leading}`} aria-hidden>
    {n}
  </span>
);

/** Круглая иконка раздела на тонированной подложке. done: пройдено (прочитано), мягкий акцент, как у этапов. */
export const IconTile = ({ children, size = 44, done = false }: { children: ReactNode; size?: number; done?: boolean }) => (
  <span className={`flex shrink-0 items-center justify-center rounded-full ${done ? 'bg-[var(--c-accent-soft)] text-[var(--c-accent)]' : 'bg-[var(--c-fill)] text-[var(--c-label)]'}`} style={{ width: size, height: size }}>
    {children}
  </span>
);

/**
 * Шаг шкалы времени: точка и линия до соседних шагов без разрывов. Этапы в «Здоровье», события в статье.
 * Точку передаёт вызывающий: её отступ сверху ставит центр точки на первую строку.
 */
export const Step = ({ at, dot, children }: { at: 'first' | 'middle' | 'last' | 'only'; dot: ReactNode; children: ReactNode }) => (
  <div className="flex gap-4">
    <span className="relative flex w-3 shrink-0 justify-center" aria-hidden>
      {at !== 'only' && <span className={`absolute w-0.5 bg-[var(--c-fill-strong)] ${at === 'first' ? 'bottom-0 top-[22px]' : at === 'last' ? 'top-0 h-[22px]' : 'inset-y-0'}`} />}
      {dot}
    </span>
    <span className={`min-w-0 flex-1 pt-2 ${at === 'last' || at === 'only' ? 'pb-2' : 'pb-5'}`}>{children}</span>
  </div>
);

/** Переключатель-капсула с ролью switch. Выключенная дорожка видна на карточке не хуже 3:1. */
/** Дорожка переключателя: только рисунок, нажимается вся строка (ToggleRow). */
const SwitchTrack = ({ checked }: { checked: boolean }) => (
  <span aria-hidden className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-200 ${checked ? 'accent-fill' : 'bg-[var(--c-switch-off)]'}`}>
    <span className={`absolute top-1 h-6 w-6 rounded-full transition-[left] duration-200 ${checked ? 'left-[24px] bg-[var(--c-on-accent)]' : 'left-1 bg-[var(--c-knob)]'}`} />
  </span>
);

/** Строка с переключателем, как строки выбора: название, пояснение под ним, справа switch; нажимается целиком. */
export const ToggleRow = ({ title, note, checked, onChange, first }: { title: string; note: string; checked: boolean; onChange: () => void; first?: boolean }) => {
  const id = useId();
  return (
    <button data-row role="switch" aria-checked={checked} aria-labelledby={`${id}t`} aria-describedby={`${id}n`} onClick={onChange} className="block w-full px-5 text-left active:bg-[var(--c-card-2)]">
      <span className={`flex min-h-[56px] items-center gap-3 py-3 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
        <span className="min-w-0 flex-1">
          <span id={`${id}t`} className="block text-[17px] font-semibold leading-[23px]">{title}</span>
          <span id={`${id}n`} className="mt-0.5 block text-pretty text-[15px] leading-5 text-[var(--c-label2)]">{note}</span>
        </span>
        <SwitchTrack checked={checked} />
      </span>
    </button>
  );
};

// ---------- Сообщение с отменой ----------

/** Короткое сообщение над нижней панелью: что сделано и, если можно, «отменить». Пока палец на нём, не уходит. */
export const ToastView = ({ text, undo, aboveTabbar, onHold }: { text: string; undo?: { label: string; run: () => void }; aboveTabbar: boolean; onHold?: (held: boolean) => void }) => (
  <div
    role="status"
    aria-live="polite"
    onPointerDown={() => onHold?.(true)}
    onPointerUp={() => onHold?.(false)}
    onPointerCancel={() => onHold?.(false)}
    className="rise fixed inset-x-4 z-50 flex min-h-14 items-center gap-3 rounded-[20px] bg-[var(--c-toast)] py-1.5 pl-5 pr-1.5 text-[var(--c-toast-text)] shadow-[0_8px_24px_rgba(0,0,0,0.28)] ring-1 ring-[var(--c-hairline)]"
    style={{ bottom: `calc(var(--safe-bottom) + ${aboveTabbar ? 76 : 16}px)` }}
  >
    <CheckCircle size={22} weight="fill" color="var(--c-toast-action)" className="shrink-0" aria-hidden />
    <span className="min-w-0 flex-1 text-[17px] font-semibold leading-[22px]">{text}</span>
    {undo && (
      <button onClick={undo.run} className="flex h-11 shrink-0 items-center rounded-full bg-[rgba(255,255,255,0.1)] px-4 text-[17px] font-semibold text-[var(--c-toast-action)]">
        {undo.label}
      </button>
    )}
  </div>
);

// ---------- Нижняя панель ----------

/**
 * Четыре вкладки и в центре действие «Yordam»: маленькая галька того же силуэта, что живая форма,
 * открывает экран тяги поверх. Активную вкладку отмечают полоска над иконкой, залитая иконка и вес подписи.
 */
export const AppTabbar = ({ active, onTab }: { active: Tab; onTab: (t: Tab) => void }) => {
  const L = useT().tabs;
  const item = (t: Tab, Icon: typeof House, label: string) => {
    const on = active === t;
    return (
      <button
        key={t}
        onClick={() => onTab(t)}
        aria-current={on ? 'page' : undefined}
        className={`relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] ${on ? 'font-bold text-[var(--c-label)]' : 'font-medium text-[var(--c-label2)]'}`}
      >
        {on && <span className="absolute top-0 h-[3px] w-4 rounded-full bg-[var(--c-label)]" aria-hidden />}
        <Icon size={26} weight={on ? 'fill' : 'regular'} aria-hidden />
        <span className="max-w-full">{label}</span>
      </button>
    );
  };
  return (
    <nav className="bottom-bar fixed inset-x-0 bottom-0 z-40 px-2 pt-1.5" style={{ paddingBottom: 'calc(var(--safe-bottom) + 2px)' }}>
      <div className="flex items-center">
        {item('home', House, L.home)}
        {item('health', Heartbeat, L.health)}
        <button onClick={() => onTab('help')} className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] font-semibold text-[var(--c-help-label)]">
          <Pebble size={32} className="-my-[3px]" />
          <span className="max-w-full">{L.help}</span>
        </button>
        {item('community', UsersThree, L.community)}
        {item('learn', BookOpen, L.learn)}
      </div>
    </nav>
  );
};
