// own-values.mjs - a token's new value written the way its file writes the old one.
//
// A file says a colour as #0A5FFF, #fff, rgb(10 95 255), hsl(), oklch() or bare channels (222 47% 11%), a size in rem or
// px, a time in s or ms, .5 or 0.5. The new value takes the same notation, unit, case and number of decimals, with more
// decimals only where the value would not come back the same when read again. What has no such notation is written as given.
//
//   sameText(a, b)         → whether two values as CSS writes them are one value
//   writeAs(old, now, like) → the new value's text; like: another value of the file, for one that had none of its own (a
//                            token that pointed at another, or one that is new)
//   notationOf(text)       → 'hex' | 'rgb' | 'hsl' | 'oklch' | 'oklab' | 'hsl-bare' | 'rgb-bare' | null
import { parseColorWide, lengthPx, timeMs, rgbToOklab, bezierOf } from './css-values.mjs';

const BARE_HSL = /^-?[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+[\d.]+%(?:\s*\/\s*[\d.]+%?)?$/, BARE_RGB = /^\d{1,3}(?:\s*,\s*|\s+)\d{1,3}(?:\s*,\s*|\s+)\d{1,3}$/;
const text = (v) => String(v ?? '').trim();
export function notationOf(v) {
  const s = text(v);
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return parseColorWide(s) ? 'hex' : null;
  const fn = /^(rgb|hsl|oklch|oklab)a?\([^()]*\)$/i.exec(s);
  if (fn) return parseColorWide(s) ? fn[1].toLowerCase() : null;
  return BARE_HSL.test(s) ? 'hsl-bare' : BARE_RGB.test(s) ? 'rgb-bare' : null;
}
const colourOf = (v) => { const s = text(v), n = notationOf(s); return n === 'hsl-bare' ? parseColorWide(`hsl(${s})`) : n === 'rgb-bare' ? parseColorWide(`rgb(${s})`) : parseColorWide(s); };
const sameRgb = (a, b) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 0.5) && Math.abs(a[3] - b[3]) < 0.0025;
const spaced = (s) => text(s).replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/["']/g, '"').toLowerCase();

export function sameText(a, b) {
  const x = text(a), y = text(b);
  if (x === y || spaced(x) === spaced(y)) return true;
  if (/^(var\(|\{)/.test(x) || /^(var\(|\{)/.test(y)) return false;
  const p = colourOf(x), q = colourOf(y);
  if (p && q) return sameRgb(p, q);
  if (p || q) return false;
  const s = timeMs(x), t = timeMs(y); if (s != null && t != null) return Math.abs(s - t) < 0.01;
  const m = lengthPx(x), n = lengthPx(y); if (m != null && n != null) return Math.abs(m - n) < 0.001;
  const c = bezierOf(x), d = bezierOf(y); if (c && d) return c.every((k, i) => Math.abs(k - d[i]) < 1e-6);
  return x !== '' && y !== '' && Number.isFinite(+x) && Number.isFinite(+y) && Math.abs(+x - +y) < 1e-9;
}

const places = (s) => (/\.(\d+)/.exec(s)?.[1].length ?? 0);
const put = (n, d, like) => { let s = Number(n.toFixed(d)).toString(); if (/e/.test(s)) s = n.toFixed(d); return /(^|[^\d])\.\d/.test(like) ? s.replace(/^(-?)0\./, '$1.') : s; };
function hslOf([r, g, b]) {
  const [x, y, z] = [r / 255, g / 255, b / 255], hi = Math.max(x, y, z), lo = Math.min(x, y, z), l = (hi + lo) / 2, d = hi - lo;
  if (!d) return [0, 0, l * 100];
  const h = hi === x ? ((y - z) / d) % 6 : hi === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [(h * 60 + 360) % 360, (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100];
}

function colourAs(kind, like, c, now) {
  const [r, g, b, a] = c, cut = (x) => Math.round(Math.max(0, Math.min(255, x)));
  if (kind === 'hex') {
    const h = (x) => cut(x).toString(16).padStart(2, '0');
    let s = h(r) + h(g) + h(b) + (a < 1 ? h(a * 255) : '');
    if (/^#[0-9a-f]{3,4}$/i.test(like) && /^(?:(.)\1){3,4}$/.test(s)) s = s.replace(/(.)\1/g, '$1');
    return '#' + (/[A-F]/.test(like) ? s.toUpperCase() : s);
  }
  // The words, commas and spaces around the old numbers stay: each number is put in the place of the one that was there.
  const bare = /-bare$/.test(kind), fn = kind.replace('-bare', ''), nums = [...like.matchAll(/-?\d*\.?\d+/g)].map((m) => m[0]);
  const lab = /^oklch|^oklab/.test(fn) ? rgbToOklab([r, g, b]) : null, C = lab && Math.hypot(lab[1], lab[2]);
  const old = colourOf(like), was = nums.slice(0, 3).map(Number);
  let parts = fn === 'rgb' ? [cut(r), cut(g), cut(b)] : fn === 'hsl' ? hslOf(c) : fn === 'oklab' ? lab : [lab[0], C < 0.0004 ? 0 : C, C < 0.0004 ? was[2] ?? 0 : ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360];
  if (fn === 'hsl' && parts[1] < 0.01) parts = [was[0] ?? 0, 0, parts[2]];   // a grey has no hue of its own: the one that was there stays
  const units = [...like.matchAll(/-?\d*\.?\d+(%|deg|rad|grad|turn)?/g)].map((m) => m[1] ?? '');
  if (/rad|turn/.test(units.join('')) || nums.length < 3 || !old) return null;
  if (fn === 'rgb' && units[0] === '%') parts = parts.map((x) => (x / 255) * 100);
  if (lab && units[0] === '%') parts[0] *= 100;
  if (lab && units[1] === '%') { parts[1] = (parts[1] / 0.4) * 100; if (fn === 'oklab') parts[2] = (parts[2] / 0.4) * 100; }
  const comma = like.includes(','), name = bare ? '' : /^\w+/.exec(like)[0];
  for (let more = 0; more <= 6; more++) {
    const said = parts.map((x, i) => put(x, places(nums[i]) + more, nums[i]) + units[i]);
    const share = units[3] === '%' ? put(a * 100, places(nums[3] ?? '') + more, '') + '%' : put(a, Math.max(2, places(nums[3] ?? '')) + more, nums[3] ?? '');
    const seps = [...like.replace(/^\w+\(/, '').matchAll(/-?\d*\.?\d+(?:%|deg)?([^\d.-]*)/g)].map((m) => m[1]);
    const alpha = a < 1 || nums.length > 3;
    const inner = said[0] + seps[0] + said[1] + seps[1] + said[2] + (alpha ? (nums.length > 3 ? seps[2] : comma ? (/,\s/.test(like) ? ', ' : ',') : ' / ') + share : '');
    const fnName = comma && a < 1 && !/a$/i.test(name) ? `${name}a` : name;
    const out = bare ? inner : `${fnName}(${/\(\s/.test(like) ? ' ' : ''}${inner}${/\s\)$/.test(like) ? ' ' : ''})`, back = colourOf(out);
    if (back && sameRgb(back, c)) return out;
  }
  return notationOf(now) ? text(now) : null;
}

const QUANT = /^(-?\d*\.?\d+)([a-z%]*)$/i;
export function writeAs(old, now, like = null) {
  const was = text(old), is = text(now), sample = notationOf(was) || QUANT.test(was) ? was : text(like ?? '');
  if (sameText(was, is)) return was;
  if (/^(var\(|\{|\$|#\{)/.test(is)) return is;
  const kind = notationOf(sample), c = colourOf(is);
  if (kind && c && (notationOf(is) || parseColorWide(is))) return colourAs(kind, sample, c, is) ?? is;
  const o = QUANT.exec(sample), n = QUANT.exec(is);
  if (!o || !n) return is;
  const [, num, unit] = o, u = unit.toLowerCase(), v = n[2].toLowerCase();
  const tail = (x, d) => { for (let k = Math.max(d, 0); k <= 6; k++) { const s = put(x, k, num); if (Math.abs(Number(s) - x) < 1e-9 || k === 6) return s; } };
  if (u === v) return tail(Number(n[1]), 0) + (n[2] ? unit : '');
  const to = { px: 1, rem: 16, em: 16, pt: 96 / 72 }, time = { ms: 1, s: 1000 };
  for (const t of [to, time]) if (t[u] && t[v]) return tail((Number(n[1]) * t[v]) / t[u], 0) + unit;
  if (!v && Number(n[1]) === 0 && to[u]) return `0${was === '0' ? '' : unit}`;
  if (u === '%' && !v) return tail(Number(n[1]) * 100, 0) + '%';
  return is;
}
