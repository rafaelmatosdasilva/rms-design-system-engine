// css-values.mjs - read CSS values the way a browser means them, so two spellings of the same value
// compare equal: #fff and #ffffff, every colour function CSS Color 4 has (rgb, hsl, hwb, lab, lch, oklab, oklch
// and color) and hex, 0.5rem and 8px, 200ms and 0.2s. Pure, no dependencies. Anything it cannot read returns null,
// and the caller keeps its own exact comparison (never a guess).

// The CSS colour names (CSS Color 4, all 148), as #rrggbb; transparent is clear black.
const NAMED = Object.fromEntries((
  'aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4 ' +
  'black:000000 blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 ' +
  'chartreuse:7fff00 chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff ' +
  'darkblue:00008b darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 ' +
  'darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 ' +
  'darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f ' +
  'darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969 ' +
  'dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ' +
  'ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f grey:808080 ' +
  'honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa ' +
  'lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff ' +
  'lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 ' +
  'lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 ' +
  'lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000 ' +
  'mediumaquamarine:66cdaa mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 ' +
  'mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 ' +
  'midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 ' +
  'oldlace:fdf5e6 olive:808000 olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa ' +
  'palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f ' +
  'pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f ' +
  'royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee ' +
  'sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa ' +
  'springgreen:00ff7f steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 ' +
  'violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32'
).split(' ').map((p) => { const [n, h] = p.split(':'); return [n, [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1)]; }));
NAMED.transparent = [0, 0, 0, 0];
export const COLOUR_NAMES = Object.keys(NAMED).filter((n) => n !== 'transparent');
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const num = (s) => { const n = parseFloat(s); return Number.isFinite(n) ? n : null; };
// A channel: a number as written, a percentage as that share of `of`, and `none` (a channel left out) as 0.
const pct = (s, of = 1) => (s === 'none' ? 0 : String(s).trim().endsWith('%') ? (num(s) / 100) * of : num(s));
const alpha = (s) => (s == null ? 1 : clamp(pct(s, 1) ?? 1, 0, 1));
const args = (inner) => inner.replace(/\s*\/\s*/, ' / ').split(/[\s,]+/).filter(Boolean);
// A hue in degrees, whichever unit it is written in: 0.5turn, 200grad and 3.1416rad are 180.
const TURN = { deg: 360, grad: 400, rad: 2 * Math.PI, turn: 1 };
const hue = (s) => { const m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(deg|grad|rad|turn)?$/.exec(s ?? ''); return s === 'none' ? 0 : m ? (Number(m[1]) / TURN[m[2] ?? 'deg']) * 360 : null; };

// ── Colour spaces ─────────────────────────────────────────────────────────────────────────────────────────────────
// Every space is brought to XYZ (D65) in linear light, and from there to sRGB, which is what the engine compares and
// measures in (CSS Color 4). The channels may come out under 0 or over 1: the colour is then outside sRGB.
const mul = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const inverse = ([[a, b, c], [d, e, f], [g, h, i]]) => {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A, c * h - b * i, b * f - c * e], [B, a * i - c * g, c * d - a * f], [C, b * g - a * h, a * e - b * d]].map((r) => r.map((x) => x / det));
};
const white = (x, y) => [x / y, 1, (1 - x - y) / y];
const D65 = white(0.3127, 0.3290), D50 = white(0.3457, 0.3585);
// A space's red, green and blue and its white, as the matrix from its linear light to XYZ.
const primaries = (rgb, w) => {
  const cols = rgb.map(([x, y]) => white(x, y)), m = [0, 1, 2].map((r) => cols.map((c) => c[r])), s = mul(inverse(m), w);
  return m.map((r) => r.map((x, i) => x * s[i]));
};
// Bradford's adaptation, for the spaces whose white is D50 (Lab, LCH, ProPhoto RGB).
const D50_TO_D65 = [[0.955473421488075, -0.02309845494876471, 0.06325924320057072], [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323], [0.012314014864481998, -0.020507649298898964, 1.330365926242124]];
const signed = (f) => (x) => Math.sign(x) * f(Math.abs(x));
const srgbLight = signed((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
const srgbGamma = signed((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
const SRGB = primaries([[0.64, 0.33], [0.30, 0.60], [0.15, 0.06]], D65), TO_SRGB = inverse(SRGB);
const RGB_SPACES = {
  'srgb-linear': { m: SRGB, light: (x) => x },
  'display-p3': { m: primaries([[0.68, 0.32], [0.265, 0.69], [0.15, 0.06]], D65), light: srgbLight },
  'a98-rgb': { m: primaries([[0.64, 0.33], [0.21, 0.71], [0.15, 0.06]], D65), light: signed((x) => x ** (563 / 256)) },
  'rec2020': { m: primaries([[0.708, 0.292], [0.170, 0.797], [0.131, 0.046]], D65), light: signed((x) => x ** 2.4) },
  'prophoto-rgb': { m: primaries([[0.734699, 0.265301], [0.159597, 0.840403], [0.036598, 0.000105]], D50), light: signed((x) => (x <= 16 / 512 ? x / 16 : x ** 1.8)), d50: true },
};
const xyzToRgb = (xyz, d50 = false) => mul(TO_SRGB, d50 ? mul(D50_TO_D65, xyz) : xyz).map((x) => srgbGamma(x) * 255);

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
function hwbToRgb(h, w, b) {
  w = clamp(w, 0, 1); b = clamp(b, 0, 1);
  if (w + b >= 1) { const grey = (w / (w + b)) * 255; return [grey, grey, grey]; }
  return hslToRgb(h, 1, 0.5).map((c) => c * (1 - w - b) + w * 255);
}
// Oklab to the three cone responses (their cube roots), and those to sRGB's linear light.
const OKLAB_TO_CONES = [[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.2914855480]];
const CONES_TO_SRGB = [[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.7076147010]];
const CONES_TO_OKLAB = inverse(OKLAB_TO_CONES), SRGB_TO_CONES = inverse(CONES_TO_SRGB);
export const oklabToRgb = (L, a, b) => mul(CONES_TO_SRGB, mul(OKLAB_TO_CONES, [L, a, b]).map((x) => x ** 3)).map((x) => srgbGamma(x) * 255);
export const rgbToOklab = (rgb) => mul(CONES_TO_OKLAB, mul(SRGB_TO_CONES, rgb.map((x) => srgbLight(x / 255))).map(Math.cbrt));
function labToRgb(L, a, b) {
  const y = (L + 16) / 116, K = 24389 / 27, E = 216 / 24389;
  const back = (f) => (f ** 3 > E ? f ** 3 : (116 * f - 16) / K);
  return xyzToRgb([back(y + a / 500), back(y), back(y - b / 200)].map((x, i) => x * D50[i]), true);
}
const polar = (C, H) => [C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];

// Any CSS colour in sRGB, its channels as they come out: under 0 or over 255 when the colour is outside sRGB.
// → { rgb, a, fn } | null
// Each is read once: a large system's contrast search reads the same few thousand colours millions of times. What is
// kept is never handed out itself (every reader below copies its channels), and the store is emptied when it is full.
const READ = new Map(), READ_MAX = 50000;
function readColor(input) {
  const s = String(input ?? '').trim().toLowerCase();
  let c = READ.get(s);
  if (c === undefined) { c = readAnew(s); if (READ.size >= READ_MAX) READ.clear(); READ.set(s, c); }
  return c;
}
function readAnew(s) {
  if (!s) return null;
  if (Object.hasOwn(NAMED, s)) return { rgb: NAMED[s].slice(0, 3), a: NAMED[s][3] };   // own keys only: '__proto__' or 'constructor' is no colour
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const v = (i) => parseInt(h.slice(i, i + 2), 16);
    return { rgb: [v(0), v(2), v(4)], a: h.length === 8 ? +(v(6) / 255).toFixed(4) : 1 };
  }
  m = s.match(/^(rgba?|hsla?|hwb|lab|lch|oklch|oklab|color)\((.*)\)$/);
  if (!m) return null;
  const [fn, inner] = [m[1], m[2]];
  const older = /^(rgb|hsl)/.test(fn);
  if (!older && inner.includes(',')) return null;   // only rgb() and hsl() take commas: a browser drops the rest
  const parts = args(inner);
  const slash = parts.indexOf('/');
  const main = slash === -1 ? parts : parts.slice(0, slash);
  const space = fn === 'color' ? main.shift() : null;   // color() names its space first
  if (main.length < 3 || main.length > (older ? 4 : 3)) return null;
  const a = alpha(slash === -1 ? main[3] : parts[slash + 1]);
  const read = (...of) => { const v = of.map((x, i) => (x === 'hue' ? hue(main[i]) : pct(main[i], x))); return v.some((x) => x == null || Number.isNaN(x)) ? null : v; };
  // The s and l of hsl(), the w and b of hwb(): a percentage, or since CSS Color 4 the same number without its sign.
  const share = () => { const v = read('hue', 100, 100); return v && [v[0], v[1] / 100, v[2] / 100]; };
  let v, rgb = null;
  if (/^rgb/.test(fn)) rgb = read(255, 255, 255);
  else if (/^hsl/.test(fn)) rgb = (v = share()) && hslToRgb(...v);
  else if (fn === 'hwb') rgb = (v = share()) && hwbToRgb(...v);
  else if (fn === 'oklab') rgb = (v = read(1, 0.4, 0.4)) && oklabToRgb(clamp(v[0], 0, 1), v[1], v[2]);
  else if (fn === 'oklch') rgb = (v = read(1, 0.4, 'hue')) && oklabToRgb(clamp(v[0], 0, 1), ...polar(Math.max(0, v[1]), v[2]));
  else if (fn === 'lab') rgb = (v = read(100, 125, 125)) && labToRgb(clamp(v[0], 0, 100), v[1], v[2]);
  else if (fn === 'lch') rgb = (v = read(100, 150, 'hue')) && labToRgb(clamp(v[0], 0, 100), ...polar(Math.max(0, v[1]), v[2]));
  else if ((v = read(1, 1, 1))) {
    if (space === 'srgb') rgb = v.map((x) => x * 255);
    else if (/^xyz(-d65|-d50)?$/.test(space)) rgb = xyzToRgb(v, space === 'xyz-d50');
    else if (Object.hasOwn(RGB_SPACES, space)) { const { m: toXyz, light, d50 } = RGB_SPACES[space]; rgb = xyzToRgb(mul(toXyz, v.map(light)), d50); }
  }
  return rgb && { rgb, a, fn };
}
// A channel this far past sRGB's ends is rounding between spaces, not another colour (as sameColor reads it).
const OUTSIDE = 1;
const outside = (c) => c.rgb.some((x) => x < -OUTSIDE || x > 255 + OUTSIDE);

// Any CSS colour → [r, g, b, a] (r/g/b 0..255, a 0..1), or null. A colour outside sRGB is cut to it channel by channel,
// as an ordinary screen draws it; one color() writes in a wider space (display-p3 …) has no sRGB colour to be compared
// as, and gives null: the caller says it is not comparable.
export function parseColor(input) {
  const c = readColor(input);
  if (!c || (c.fn === 'color' && outside(c))) return null;
  return [...c.rgb.map((x) => clamp(x, 0, 255)), c.a];
}
// The same colour with nothing cut: its channels go under 0 or over 255 where it is outside sRGB, so its luminance on a
// screen that can show it can be measured. null when unreadable.
export function parseColorWide(input) {
  const c = readColor(input);
  return c && [...c.rgb, c.a];
}
// Is the colour outside sRGB, so an ordinary screen draws another one? null when unreadable.
export function outsideSrgb(input) {
  const c = readColor(input);
  return c && outside(c);
}

// Canonical hex: #rrggbb, or #rrggbbaa when not opaque. null when unreadable.
export function colorHex(input) {
  const c = parseColor(input);
  if (!c) return null;
  const h = (x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0');
  return '#' + h(c[0]) + h(c[1]) + h(c[2]) + (c[3] < 1 ? h(c[3] * 255) : '');
}

// Two hex colours written alike? Case aside and the alpha byte of an opaque one aside (#0037fa = #0037FA = #0037faff).
// null when either is not a hex colour, so a caller falls back to its own comparison.
export function sameHex(a, b) {
  const hex = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const x = String(a ?? '').trim(), y = String(b ?? '').trim();
  return hex.test(x) && hex.test(y) ? colorHex(x) === colorHex(y) : null;
}

// Same colour? Channels within 1/255 (rounding across colour spaces), alpha within 0.01.
export function sameColor(a, b) {
  const x = parseColor(a), y = parseColor(b);
  if (!x || !y) return null;
  return Math.abs(x[0] - y[0]) <= 1 && Math.abs(x[1] - y[1]) <= 1 && Math.abs(x[2] - y[2]) <= 1 && Math.abs(x[3] - y[3]) <= 0.01;
}

// A length in CSS px: px, rem (rootPx, default 16), em (emPx), pt, and calc() of those added or
// subtracted. Unitless numbers are returned only with { unitless: true }. null when unreadable.
export function lengthPx(input, { rootPx = 16, emPx = rootPx, unitless = false } = {}) {
  let s = String(input ?? '').trim().toLowerCase();
  if (!s) return null;
  const calc = s.match(/^calc\((.*)\)$/);
  if (calc) s = calc[1];
  const terms = s.match(/[+-]?\s*[\d.]+[a-z%]*/g);
  if (!terms || terms.join('').replace(/\s+/g, '') !== s.replace(/\s+/g, '')) return null;
  if (!calc && terms.length > 1) return null;
  let total = 0;
  for (const t of terms) {
    const m = t.replace(/\s+/g, '').match(/^([+-]?[\d.]+)([a-z%]*)$/);
    if (!m) return null;
    const n = parseFloat(m[1]);
    if (!Number.isFinite(n)) return null;
    const u = m[2];
    if (u === 'px') total += n;
    else if (u === 'rem') total += n * rootPx;
    else if (u === 'em') total += n * emPx;
    else if (u === 'pt') total += (n * 96) / 72;
    else if (u === '' && (unitless || n === 0)) total += n;
    else return null;
  }
  return +total.toFixed(4);
}

// A duration in ms: ms or s. null when unreadable.
export function timeMs(input) {
  const m = String(input ?? '').trim().toLowerCase().match(/^([\d.]+)(ms|s)$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) ? +(m[2] === 's' ? n * 1000 : n).toFixed(4) : null;
}

// Do two scalar values mean the same? true / false, or null when neither reading applies.
// kind: 'length' (unitless numbers count as px, as Figma floats are px), 'time', 'color', 'any'.
export function sameValue(a, b, kind = 'any', opts = {}) {
  const sa = String(a ?? '').trim(), sb = String(b ?? '').trim();
  if (sa === sb) return true;
  if (kind === 'color' || kind === 'any') { const c = sameColor(sa, sb); if (c !== null) return c; }
  if (kind === 'time' || kind === 'any') { const x = timeMs(sa), y = timeMs(sb); if (x !== null && y !== null) return Math.abs(x - y) < 0.01; }
  if (kind === 'length' || kind === 'any') {
    const u = kind === 'length';
    const x = lengthPx(sa, { ...opts, unitless: u }), y = lengthPx(sb, { ...opts, unitless: u });
    if (x !== null && y !== null) return Math.abs(x - y) < 0.01;
  }
  const x = Number(sa), y = Number(sb);
  if (sa !== '' && sb !== '' && Number.isFinite(x) && Number.isFinite(y)) return Math.abs(x - y) < 1e-6;
  return null;
}

// Easing curves: keywords and cubic-bezier() compared by their four numbers (so ".4" = "0.4" and
// "ease-in-out" = "cubic-bezier(0.42, 0, 0.58, 1)"). null when either is not a curve.
const EASE = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
export function bezierOf(input) {
  const s = String(input ?? '').trim().toLowerCase();
  if (Object.hasOwn(EASE, s)) return EASE[s];
  const m = s.match(/^cubic-bezier\(([^)]*)\)$/);
  if (!m) return null;
  const n = m[1].split(',').map((x) => parseFloat(x));
  return n.length === 4 && n.every(Number.isFinite) ? n : null;
}
export function sameEasing(a, b) {
  const x = bezierOf(a), y = bezierOf(b);
  if (!x || !y) return null;
  return x.every((v, i) => Math.abs(v - y[i]) < 1e-3);
}
