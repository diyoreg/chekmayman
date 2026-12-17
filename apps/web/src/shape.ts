/*
 * Силуэт бренда: галька с широким верхним левым «плечом», сужается вправо вниз.
 * Радиус в полярных координатах: R(a) = 1 + сумма amp * cos(k * a - phase), угол a математический (y вверх).
 * Одни и те же числа идут в шейдер живой формы (form.ts), в SVG для панели и запасного вида и в иконку
 * приложения (public/icon.svg), поэтому силуэт везде один.
 */
export const HARMONICS: [k: number, amp: number, phase: number][] = [
  [2, 0.06, 3.9],
  [3, 0.04, 5.6],
  [4, 0.01, 2.2],
];

/** Габариты силуэта при R = 1: ширина, высота и смещение центра рамки от полюса (x вправо, y вниз). */
export const SHAPE_BOX = { width: 1.91, height: 2.09, dx: 0.035, dy: -0.033 };

export const shapeR = (a: number) => 1 + HARMONICS.reduce((s, [k, amp, phase]) => s + amp * Math.cos(k * a - phase), 0);

/** Точка силуэта: доля оборота по часовой стрелке от 12 часов, центр и радиус в пикселях SVG. */
export const shapePoint = (turn: number, cx: number, cy: number, r: number, inset = 0): [number, number] => {
  const a = Math.PI / 2 - turn * 2 * Math.PI;
  const R = r * shapeR(a) - inset;
  return [cx + R * Math.cos(a), cy - R * Math.sin(a)];
};

/** Контур силуэта или его дуга (от from до to в долях оборота) как атрибут d для SVG path. */
export const shapePath = (cx: number, cy: number, r: number, from = 0, to = 1, inset = 0): string => {
  const steps = Math.max(8, Math.round(96 * (to - from)));
  const pts = Array.from({ length: steps + 1 }, (_, i) => shapePoint(from + ((to - from) * i) / steps, cx, cy, r, inset));
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
  return to - from >= 1 ? `${d}Z` : d;
};
