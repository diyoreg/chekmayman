import type { Theme } from './theme';

/*
 * Живая форма: свой фрагментный шейдер, монтируется через ShaderMount из Paper Shaders
 * (низкое разрешение, пауза при скрытой вкладке и за экраном, кадр по требованию).
 *
 * Это жемчужина: почти круг, край чуть дышит, вся форма медленно вращается (оборот примерно за полторы минуты).
 * Тело светлое, с объёмом шара: свет сверху слева, к краю тон уходит в тень, по поверхности течёт перелив
 * четырьмя оттенками темы, к краю перелив сильнее, как у перламутра.
 * Свет у формы со смыслом: светлая кромка идёт дугой от 12 часов по часовой стрелке и показывает прогресс,
 * снаружи вдоль неё мягкое свечение. Дуга и свет стоят на месте, вращается только сама жемчужина.
 * Середина тела всегда остаётся светлой: тёмный текст на ней читается в любом кадре.
 */

export const FORM_FRAGMENT = `#version 300 es
precision highp float;

// Эти три задаёт ShaderMount; точность как в его вершинном шейдере.
uniform mediump float u_time;
uniform mediump vec2 u_resolution;
uniform mediump float u_pixelRatio;

uniform vec2 u_center;     // центр в долях контейнера, x вправо, y вниз
uniform float u_radius;    // радиус в долях половины меньшей стороны
uniform float u_wobble;    // насколько край живёт и форма вращается: 0 = неподвижный круг
uniform float u_turn;      // начальный поворот перелива, радианы
uniform float u_arcStart;  // где начинается светлая дуга: доля оборота по часовой стрелке от 12 часов
uniform float u_arc;       // длина дуги в долях оборота: на главном это прогресс до следующего этапа
uniform vec3 u_base;       // тело: основной тон
uniform vec3 u_deep;       // тень у края
uniform vec3 u_iri0;       // четыре оттенка перелива по кругу
uniform vec3 u_iri1;
uniform vec3 u_iri2;
uniform vec3 u_iri3;
uniform float u_iri;       // сила перелива
uniform vec3 u_edge;       // светлая кромка дуги
uniform vec4 u_halo;       // свечение снаружи (цвет и сила)
uniform float u_fade;      // 1: к границам холста свечение сходит на нет
uniform float u_grain;
uniform vec2 u_shade;      // объём: тон в тени и на свету (множители)
uniform float u_spec;      // сила блика

out vec4 fragColor;

const float TWO_PI = 6.28318530718;
// Вращение: радиан в секунду, оборот примерно за 90 секунд.
const float SPIN = 0.07;

// Хеш для зерна: proceduralHash21 из Paper Shaders (Apache-2.0).
float hash(vec2 p) {
  p = fract(p * vec2(0.3183099, 0.3678794)) + 0.1;
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

// Край: почти круг, по нему медленно бегут слабые волны и вращаются вместе с телом.
float shape(float a, float t) {
  a -= u_turn + u_wobble * SPIN * t;
  return 1.0 + u_wobble * (0.011 * cos(2.0 * a - t * 0.37 + 0.6)
                         + 0.007 * cos(3.0 * a + t * 0.29 + 1.9)
                         + 0.004 * cos(4.0 * a - t * 0.47 + 2.7));
}

// Перелив: четыре оттенка по кругу, переходы мягкие.
vec3 iridescence(float x) {
  x = fract(x) * 4.0;
  float f = smoothstep(0.0, 1.0, fract(x));
  if (x < 1.0) return mix(u_iri0, u_iri1, f);
  if (x < 2.0) return mix(u_iri1, u_iri2, f);
  if (x < 3.0) return mix(u_iri2, u_iri3, f);
  return mix(u_iri3, u_iri0, f);
}

void main() {
  float t = u_time;
  vec2 size = u_resolution / u_pixelRatio;
  float unit = 0.5 * min(size.x, size.y);
  vec2 px = gl_FragCoord.xy / u_pixelRatio;
  vec2 c = vec2(u_center.x, 1.0 - u_center.y) * size;
  vec2 p = (px - c) / unit;

  float R0 = u_radius * (1.0 + u_wobble * 0.006 * sin(t * 0.7));
  float r = length(p);
  float R = R0 * shape(atan(p.y, p.x), t);
  float rho = r / R;
  float rc = min(rho, 1.0);
  float aa = 1.4 / (unit * R * u_pixelRatio);
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rho);

  // Объём шара: нормаль из положения в круге, свет сверху слева и чуть спереди.
  vec2 d = p / R;
  float z = sqrt(max(0.0, 1.0 - rc * rc));
  vec3 n = vec3(d * min(1.0, 1.0 / max(rho, 1e-3)), z);
  vec3 L = normalize(vec3(-0.42, 0.52, 0.74));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 18.0);

  // Перелив вращается вместе с телом: координаты поворачиваются со временем.
  float spin = u_turn + u_wobble * SPIN * t;
  vec2 q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * d;
  // Мягкое течение без складок: искажение слабее единицы по производной.
  q += 0.22 * sin(q.yx * 2.1 + vec2(0.11, 0.08) * t + vec2(1.3, 0.4));
  q += 0.11 * sin(q.yx * 3.7 - vec2(0.07, 0.12) * t + vec2(2.9, 1.7));
  // Пятна (произведение синусов даёт округлые ячейки, а не полосы) и медленные волны вокруг центра.
  float blob = sin(q.x * 2.3 + 0.6) * sin(q.y * 1.9 - 0.4) + 0.5 * sin(q.x * 1.1 - q.y * 1.6 + 2.2);
  float ang = atan(q.y, q.x);
  float swirl = sin(2.0 * ang + 1.4 * length(q)) + 0.5 * sin(3.0 * ang - 0.9);
  // Главное у перламутра: оттенок зависит от угла к поверхности, к краю перелив идёт кольцами.
  float phase = 0.7 * (1.0 - z) + 0.16 * blob + 0.07 * swirl + spin / TWO_PI;
  vec3 iri = iridescence(phase);

  // У края перелив сильнее (как у перламутра под углом), в середине тон спокойнее.
  float rim = smoothstep(0.3, 1.0, rc);
  vec3 col = mix(u_base, iri, u_iri * (0.4 + 0.6 * rim));
  // Тень у края со стороны, противоположной свету.
  col = mix(col, u_deep, smoothstep(0.6, 1.0, rc) * (0.7 - 0.2 * diff));
  col *= mix(u_shade.x, u_shade.y, diff);
  col = mix(col, vec3(1.0), spec * u_spec);

  // Светлая дуга: g идёт от 0 в её начале до u_arc в конце, вне дуги уходит в минус или дальше.
  float g = fract(atan(p.x, p.y) / TWO_PI - u_arcStart);
  if (g > 0.5 * (1.0 + u_arc)) g -= 1.0;
  float full = step(0.999, u_arc);
  float onArc = max(full, smoothstep(0.0, 0.07, g) * (1.0 - smoothstep(u_arc - 0.07, u_arc + 0.07, g)));
  onArc *= step(0.004, u_arc);
  float along = clamp(g / max(u_arc, 1e-3), 0.0, 1.0);
  // Свет вдоль дуги набирает силу к её концу.
  float power = onArc * mix(0.55, 1.0, max(full, along));
  float line = smoothstep(0.94, 0.98, rc) * power;
  col = mix(col, u_edge, line);

  float grain = hash(gl_FragCoord.xy) - 0.5;
  col += grain * u_grain;

  // Снаружи: слабое свечение по всему краю и сильнее вдоль дуги.
  float outD = max(r - R, 0.0) / u_radius;
  float glow = u_halo.a * exp(-outD / 0.12) * (0.07 + 0.93 * power);
  vec4 around = vec4(u_halo.rgb * glow, glow);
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

/** Перелив формы у каждой темы. Оттенки те же, что у .sheen в index.css. */
const PALETTES: Record<Theme, FormPalette> = {
  // Перламутр: тёплый белый, розовый, сиреневый, голубой, шампань. Объём и блик сильнее: тело очень светлое.
  pearl: {
    u_base: hex('#efece7'),
    u_deep: hex('#a8a1b6'),
    u_iri0: hex('#f4d2da'),
    u_iri1: hex('#d8d2f2'),
    u_iri2: hex('#cde6f3'),
    u_iri3: hex('#efe4d4'),
    u_iri: 0.8,
    u_edge: hex('#ffffff'),
    u_halo: rgba('#f1eee9', 0.26),
    u_grain: 0.02,
    u_shade: [0.84, 1.04],
    u_spec: 0.8,
  },
  // Синий #5086c3: барвинок, бирюза, лёд. Тело не темнее #5086c3 там, где текст.
  blue: {
    u_base: hex('#5f92cc'),
    u_deep: hex('#2b4c7c'),
    u_iri0: hex('#6d9fd8'),
    u_iri1: hex('#8a8fd8'),
    u_iri2: hex('#68a5d8'),
    u_iri3: hex('#93b8e6'),
    u_iri: 0.85,
    u_edge: hex('#e4eeff'),
    u_halo: rgba('#5086c3', 0.32),
    u_grain: 0.024,
    u_shade: [0.95, 1.03],
    u_spec: 0.55,
  },
  // Розовый #f8b9c1: персик, сирень, абрикос, бледно-розовый.
  pink: {
    u_base: hex('#f8bfc6'),
    u_deep: hex('#b47b8b'),
    u_iri0: hex('#fbd3cf'),
    u_iri1: hex('#eabfe0'),
    u_iri2: hex('#f9d9c0'),
    u_iri3: hex('#fde4e8'),
    u_iri: 0.8,
    u_edge: hex('#fff3f5'),
    u_halo: rgba('#f8b9c1', 0.32),
    u_grain: 0.022,
    u_shade: [0.95, 1.03],
    u_spec: 0.55,
  },
};

export const formPalette = (theme: Theme) => PALETTES[theme];
