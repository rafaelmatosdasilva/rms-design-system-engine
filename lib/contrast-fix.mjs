// contrast-fix.mjs - a contrast failure answered with the system's own colour that passes, never with "pick colours
// further apart".
//
// A pair under its ratio leaves the fix to a person: which colour, in which file, and does it still pass in dark. The
// system already holds the answer more often than not, a step darker on the same scale or the strong one of the same
// role. So each failing colour is tried against every colour token the system has, on every background it was measured
// on, in every mode, and the nearest one that passes them all is named: one of its own scale first, then one of its own
// role, then any other, and within each the one that looks closest to what was there (the distance in CIELAB, which
// follows the eye better than the RGB numbers). When none passes everywhere the answer is that, said as a gap in the
// system: a new colour belongs on the design team's list, not an override in a product.
//
//   nearestPassing({ failing, colours, grounds, threshold, palette })
//     failing   the failing token's name (or null when the colour is not a token)
//     colours   { <mode>: colour } the failing colour as it is in each mode
//     grounds   [{ mode, colour }] every background it was measured on, in each mode
//     palette   { <mode>: { <token>: colour } } the system's colour tokens
//   → { token, ratios: { <mode>: worst ratio }, rank: 'scale' | 'role' | 'other' } | { gap: true, closest?: { token, ratio } }
//   fixWords(fix, { failing, threshold }) → the change in words
//
// Pure: nothing is read or written here.
import { contrastRatio } from './a11y-check.mjs';
import { parseColor } from './css-values.mjs';

const rgb = (c) => { const p = parseColor(c); return p ? { r: p[0], g: p[1], b: p[2], a: p[3] } : null; };
// What the eye sees of a see-through colour drawn over a solid one.
const over = (f, b) => (f.a < 1 ? { r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 } : f);
export const ratioOn = (fg, bg) => { const f = rgb(fg), b = rgb(bg); return f && b && b.a >= 1 ? contrastRatio(over(f, b), b) : null; };

// sRGB → CIELAB (D65), for "looks closest".
function lab({ r, g, b }) {
  const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
export const distance = (a, b) => { const p = rgb(a), q = rgb(b); if (!p || !q) return Infinity; const [l1, a1, b1] = lab(p), [l2, a2, b2] = lab(q); return Math.hypot(l1 - l2, a1 - a2, b1 - b2); };

// A token's scale (its name without the step: blue/500 → blue) and its role (the group it sits in: text/secondary → text).
const scaleOf = (t) => (/[-/._]?\d+$/.test(t) ? t.replace(/[-/._]?\d+$/, '') : null);
const roleOf = (t) => (t.includes('/') ? t.split('/').slice(0, -1).join('/') : t.split(/[-._]/).slice(0, -1).join('-')) || null;
const OFF = /(^|[/._-])(disabled|transparent|overlay|scrim)([/._-]|$)/i;
const RANK = ['scale', 'role', 'other'];

export function nearestPassing({ failing = null, colours = {}, grounds = [], threshold = 4.5, palette = {} } = {}) {
  const modes = [...new Set(grounds.map((g) => g.mode))];
  if (!modes.length) return { gap: true };
  const names = [...new Set(modes.flatMap((m) => Object.keys(palette[m] ?? {})))];
  const groundColours = new Set(grounds.map((g) => String(g.colour).toLowerCase()));
  const sScale = failing ? scaleOf(failing) : null, sRole = failing ? roleOf(failing) : null;
  let best = null, closest = null;
  for (const t of names) {
    if (t === failing || OFF.test(t)) continue;
    const per = {};
    let ok = true, worstAll = Infinity;
    for (const g of grounds) {
      const c = palette[g.mode]?.[t];
      if (c == null || groundColours.has(String(c).toLowerCase())) { ok = false; break; }
      const r = ratioOn(c, g.colour);
      if (r == null) { ok = false; break; }
      per[g.mode] = Math.min(per[g.mode] ?? Infinity, r);
      worstAll = Math.min(worstAll, r);
    }
    if (!ok) continue;
    if (!closest || worstAll > closest.ratio) closest = { token: t, ratio: Math.round(worstAll * 100) / 100 };
    if (worstAll + 1e-9 < threshold) continue;
    const rank = sScale && scaleOf(t) === sScale ? 0 : sRole && roleOf(t) === sRole ? 1 : 2;
    const d = modes.reduce((k, m) => k + distance(palette[m]?.[t], colours[m] ?? colours[modes[0]]), 0) / modes.length;
    if (!best || rank < best.rank || (rank === best.rank && d < best.d)) best = { token: t, rank, d, ratios: per };
  }
  if (!best) return { gap: true, ...(closest ? { closest } : {}) };
  return { token: best.token, rank: RANK[best.rank], ratios: Object.fromEntries(Object.entries(best.ratios).map(([m, r]) => [m, Math.round(r * 100) / 100])) };
}

const ratiosWords = (ratios) => Object.entries(ratios ?? {}).map(([m, r]) => `${r}:1 ${m}`).join(', ');
export function fixWords(fix, { failing = null, threshold = 4.5, where = "Figma's variables" } = {}) {
  if (!fix) return null;
  if (fix.gap) return `no colour the system has reaches ${threshold}:1 on this background in every mode${fix.closest ? ` (the closest, ${fix.closest.token}, reaches ${fix.closest.ratio}:1)` : ''}: a new colour goes on the design team's list`;
  return `use ${fix.token}${failing ? ` in place of ${failing}` : ''} in ${where} (${ratiosWords(fix.ratios)})`;
}
