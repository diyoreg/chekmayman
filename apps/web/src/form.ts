import { HARMONICS } from './shape';

/*
 * Живая форма «Nafas»: свой фрагментный шейдер, монтируется через ShaderMount из Paper Shaders
 * (низкое разрешение, пауза при скрытой вкладке и за экраном, кадр по требованию).
 *
 * Это предмет, а не пятно: живая капля: основа силуэта из shape.ts, по контуру бегут волны, форма всё время переливается.
 * Свет у формы со смыслом: яркая кромка идёт дугой от 12 часов по часовой стрелке и показывает прогресс,
 * на её конце точка-блик. От кромки свет заходит в тело, остальной край тусклый.
 * Внутри тела медленно течёт шёлковый градиент одной зелёной семьи.
 * В тёмной теме кромка светится в черноту. В светлой камень лежит на бумаге: свечения нет, под ним
 * нейтральная тень, блик отступает от края, сам край очерчен тёмной линией.
 * Середина тела всегда остаётся в тоне, на котором читается текст.
 */

const f = (n: number) => n.toFixed(4);
// Силуэт: постоянные гармоники из shape.ts, их фазы слегка качаются во времени.
const SWAY = ['0.9 * sin(t * 0.43)', '1.3 * sin(t * 0.37 + 1.0)', '2.0 * sin(t * 0.52 + 2.0)'];
const SHAPE_SUM = HARMONICS.map(([k, amp, phase], i) => `    + ${f(amp)} * cos(${f(k)} * a - ${f(phase)} + u_wobble * ${SWAY[i]})`).join('\n');

export const FORM_FRAGMENT = `#version 300 es
precision highp float;

// Эти три задаёт ShaderMount; точность как в его вершинном шейдере.
uniform mediump float u_time;
uniform mediump vec2 u_resolution;
uniform mediump float u_pixelRatio;

uniform vec2 u_center;     // полюс тела в долях контейнера, x вправо, y вниз
uniform float u_radius;    // радиус в долях половины меньшей стороны
uniform float u_wobble;    // насколько силуэт живёт: 0 = неподвижный
uniform float u_turn;      // поворот силуэта, радианы
uniform float u_arcStart;  // где начинается светлая дуга: доля оборота по часовой стрелке от 12 часов
uniform float u_arc;       // длина дуги в долях оборота: на главном это прогресс до следующего этапа
uniform float u_dot;       // точка-блик на конце дуги: 1 есть, 0 нет
uniform vec3 u_shade;      // тело вдали от света
uniform vec3 u_body;       // середина тела, под текстом
uniform vec3 u_lit;        // тело у светлой дуги: светлее этого под текстом не бывает
uniform vec3 u_tint;       // второй оттенок течения внутри
uniform vec3 u_edge;       // свет кромки
uniform vec3 u_hot;        // сердцевина светлой линии и точка
uniform vec4 u_halo;       // свечение снаружи вдоль дуги (цвет и сила)
uniform vec4 u_shadow;     // контактная тень под телом (цвет и сила)
uniform vec4 u_rim;        // линия по всему краю (цвет и сила)
uniform float u_limb;      // с какой доли радиуса свет заходит в тело
uniform float u_inset;     // отступ светлой линии от края, в долях радиуса
uniform float u_line;      // толщина светлой линии, в долях радиуса
uniform float u_fade;      // 1: к границам холста свечение и тень сходят на нет
uniform float u_grain;

out vec4 fragColor;

const float TWO_PI = 6.28318530718;

// Хеш для зерна: proceduralHash21 из Paper Shaders (Apache-2.0).
float hash(vec2 p) {
  p = fract(p * vec2(0.3183099, 0.3678794)) + 0.1;
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

// Силуэт: радиус гальки по углу, в долях u_radius.
float shape(float a, float t) {
  a -= u_turn;
  return 1.0
${SHAPE_SUM}
    // Живое течение: волны бегут по контуру в разные стороны, форма заметно переливается.
    // Сверху над подписью волны слабее, чтобы светлая кромка не подходила к тексту.
    + u_wobble * (1.0 - 0.7 * pow(max(sin(a + u_turn), 0.0), 2.0)) * (0.026 * cos(2.0 * a - t * 0.83)
                + 0.019 * cos(3.0 * a + t * 0.67 + 1.3)
                + 0.012 * cos(4.0 * a - t * 1.21 + 2.1)
                + 0.007 * cos(5.0 * a + t * 1.57 + 0.4));
}

void main() {
  float t = u_time;
  vec2 size = u_resolution / u_pixelRatio;
  float unit = 0.5 * min(size.x, size.y);
  vec2 px = gl_FragCoord.xy / u_pixelRatio;
  vec2 c = vec2(u_center.x, 1.0 - u_center.y) * size;
  vec2 p = (px - c) / unit;

  float R0 = u_radius * (1.0 + u_wobble * 0.013 * sin(t * 0.9));
  float r = length(p);
  float R = R0 * shape(atan(p.y, p.x), t);
  float rho = r / R;
  float rc = min(rho, 1.0);
  float aa = 1.4 / (unit * R * u_pixelRatio);
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rho);

  // Положение на светлой дуге: g идёт от 0 в её начале до u_arc в конце, вне дуги уходит в минус или дальше.
  float g = fract(atan(p.x, p.y) / TWO_PI - u_arcStart);
  if (g > 0.5 * (1.0 + u_arc)) g -= 1.0;
  float full = step(0.999, u_arc);
  // Оба конца дуги мягкие. С точкой свет держится до неё и плавно гаснет за ней, как хвост кометы,
  // примерно за треть четверти оборота: линия не обрывается.
  float endFrom = u_arc - mix(0.07, 0.006, u_dot);
  float endTo = u_arc + mix(0.07, 0.085, u_dot);
  float onArc = max(full, smoothstep(0.0, mix(0.07, 0.03, u_dot), g) * (1.0 - smoothstep(endFrom, endTo, g)));
  float along = clamp(g / max(u_arc, 1e-3), 0.0, 1.0);
  // Свет вдоль дуги набирает силу к её концу; для тела и свечения края дуги мягче.
  float power = onArc * mix(0.5, 1.0, max(full, along));
  float near = max(full, smoothstep(-0.05, 0.08, g) * (1.0 - smoothstep(u_arc - 0.03, u_arc + 0.07, g)));
  near *= step(0.004, u_arc);

  // Течение внутри: несколько шагов синусного искажения, без текстур.
  vec2 q = p * 1.05 + vec2(0.11 * t, -0.08 * t);
  for (float i = 1.0; i <= 4.0; i++) {
    q += (0.62 / i) * sin(q.yx * (1.2 * i) + vec2(0.29, 0.21) * t * i + i * 1.7);
  }
  float flow = 0.5 + 0.5 * sin(q.x + q.y);
  float flow2 = 0.5 + 0.5 * sin(q.x * 0.6 - q.y * 0.9 + 2.0);

  // Тон тела: у светлой дуги оно светлее, вдали от неё глубже; течение добавляет складки.
  float fold = (flow - 0.5) * (1.0 - 0.3 * rc * rc);
  float v = 0.40 + 0.34 * near * rc * rc + 0.46 * fold;
  vec3 col = mix(u_shade, u_body, smoothstep(0.0, 0.52, v));
  col = mix(col, u_lit, smoothstep(0.42, 0.95, v));
  col = mix(col, u_tint, 0.5 * flow2 * (1.0 - smoothstep(0.2, 0.95, v)));

  // Свет заходит в тело от кромки и собирается в яркую линию. В светлой теме линия отступает от края.
  float lineOut = 1.0 - u_inset;
  float outer = 1.0 - step(1e-4, u_inset) * smoothstep(lineOut, lineOut + 0.6 * u_inset, rc);
  float enter = smoothstep(u_limb, lineOut, rc);
  col = mix(col, u_edge, enter * enter * enter * 0.8 * power * outer);
  float line = smoothstep(lineOut - u_line, lineOut - 0.25 * u_line, rc) * outer * power;
  col = mix(col, u_edge, line);
  col = mix(col, u_hot, line * line * smoothstep(0.55, 1.0, along + full) * 0.75);

  // Точка-блик на конце дуги.
  float endTurn = (u_arcStart + u_arc) * TWO_PI;
  vec2 endDir = vec2(sin(endTurn), cos(endTurn));
  vec2 endAt = endDir * R0 * shape(atan(endDir.y, endDir.x), t) * (lineOut - 0.5 * u_line);
  float endD = length(p - endAt) / u_radius;
  float hasDot = u_dot * (1.0 - full) * step(0.004, u_arc);
  col = mix(col, u_hot, (1.0 - smoothstep(0.016, 0.04, endD)) * hasDot);

  // Линия по всему краю: в темноте тусклая зелёная, на бумаге тёмная, чтобы край был чётким.
  col = mix(col, u_rim.rgb, smoothstep(0.972, 1.0, rc) * u_rim.a * (1.0 - line));

  // Зерно: по пикселям холста, неподвижное.
  float grain = hash(gl_FragCoord.xy) - 0.5;
  col += grain * u_grain;

  // Снаружи: свечение вдоль дуги и вокруг точки; на бумаге вместо него контактная тень под телом.
  float outD = max(r - R, 0.0) / u_radius;
  float glow = u_halo.a * (exp(-outD / 0.13) * (0.08 + 0.92 * near * mix(0.45, 1.0, max(full, along))) + 0.7 * hasDot * exp(-endD / 0.07));
  vec2 ps = p + vec2(0.0, 0.10 * u_radius);
  float sd = (length(ps) - R0 * shape(atan(ps.y, ps.x), t)) / u_radius;
  float shadow = u_shadow.a * (1.0 - smoothstep(-0.10, 0.25, sd));
  vec4 around = vec4(u_halo.rgb * glow + u_shadow.rgb * shadow, glow + shadow);
  around.rgb += grain * u_grain * 0.5 * glow;
  // К границам холста всё сходит на нет: шва на странице нет, даже когда блок сжат на выдохе.
  vec2 e = min(px, size - px) / size;
  around *= mix(1.0, smoothstep(0.0, 0.09, e.x) * smoothstep(0.0, 0.09, e.y), u_fade);

  fragColor = vec4(col * inside, inside) + around * (1.0 - inside);
}
`;

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const rgba = (h: string, a: number): [number, number, number, number] => [...hex(h), a];

export type FormPalette = Record<string, number | number[]>;

/** Тёмная тема: глубокий изумруд, кромка светится акцентом в черноту. */
export const formDark = (accent = '#3ddc84'): FormPalette => ({
  u_shade: hex('#04302a'),
  u_body: hex('#095a3c'),
  u_lit: hex('#107a47'),
  u_tint: hex('#07504e'),
  u_edge: hex(accent),
  u_hot: hex('#d4ffe6'),
  u_halo: rgba(accent, 0.34),
  u_shadow: rgba('#000000', 0),
  u_rim: rgba(accent, 0.16),
  u_limb: 0.8,
  u_inset: 0,
  u_line: 0.028,
  u_grain: 0.028,
});

/** Светлая тема: камень лежит на бумаге. Без свечения, с тенью, блик-серп отступает от края, край тёмный. */
export const formLight = (): FormPalette => ({
  u_shade: hex('#0a5a3e'),
  u_body: hex('#0c6c45'),
  u_lit: hex('#107a47'),
  u_tint: hex('#0a6a5e'),
  u_edge: hex('#3ddc84'),
  u_hot: hex('#d9ffe9'),
  u_halo: rgba('#3ddc84', 0),
  u_shadow: rgba('#0b2a1c', 0.16),
  u_rim: rgba('#053a2a', 0.7),
  u_limb: 0.84,
  u_inset: 0.024,
  u_line: 0.02,
  u_grain: 0.024,
});
