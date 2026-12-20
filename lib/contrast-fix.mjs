// contrast-fix.mjs - a contrast failure answered with a colour the system already has, never with "pick colours further
// apart" and never with a new value: the agent does not propose adding a colour (the owner's rule, 20 December 2026).
//
// A pair under its ratio leaves the fix to a person: which colour, in which file, and does it still pass in dark. The
// system already holds the answer more often than not. So each failing colour is tried against every colour token the
// system has, on every background it was measured on, in every mode, as it is and then at an opacity, and the ones
// that pass them all are ranked, first by how they are offered:
//   as it is     the token drawn as the system holds it
//   at opacity   only when no token passes as it is: a token drawn at the opacity (in steps of 5%) that reaches the
//                contrast on every background, in every mode. An opacity only moves a colour toward what is behind it,
//                so it reaches a contrast only for a token the system holds see-through (white at 60%), raised.
//   borrowed     another component's own token, only when no other token passes at any opacity, and said so, since it
//                changes the day that component is restyled
// then, inside each, by what the token is:
//   role      a semantic token of the same role (text/secondary → text/strong; for a colour no token holds, a token of
//             the job the finding names: text for text, an icon or foreground colour for an icon, a border for an edge)
//   step      the next step of the failing colour's own scale (grey/400 → grey/700)
//   system    any other of the system's colours: a semantic token named for the job, then a primitive, then another
//             semantic token
// and last by the one that looks closest to what was there (the distance in CIELAB, as drawn on its background). When
// no token passes at any opacity, the answer says so plainly, with the closest, and asks nothing more.
//
//   nearestPassing({ failing, colours, grounds, threshold, palette, kind, components, component })
//     failing    the failing token's name (or null when the colour is not a token)
//     colours    { <mode>: colour } the failing colour as it is in each mode
//     grounds    [{ mode, colour }] every background it was measured on, in each mode
//     palette    { <mode>: { <token>: colour } } the system's colour tokens
//     kind       'text' | 'icon' | 'edge': the job of the colour (text by default)
//     components the system's component names, to tell a component's own token; component: the finding's own
//   → { token, ratios: { <mode>: worst ratio }, rank: 'role' | 'step' | 'system' | 'borrowed', opacity?: 0-1,
//       borrowed?: <component> }
//     | { gap: true, closest?: { token, ratio } }
//   fixWords(fix, { failing, threshold }) → the change in words
//   withOpacity(token, opacity)           → the token at its opacity in words ("text/muted at 80%")
//
// Pure: nothing is read or written here.
import { contrastRatio } from './a11y-check.mjs';
import { parseColor } from './css-values.mjs';
import { primitive } from './token-match.mjs';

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
export const roleOf = (t) => (t.includes('/') ? t.split('/').slice(0, -1).join('/') : t.split(/[-._]/).slice(0, -1).join('-')) || null;
const OFF = /(^|[/._-])(disabled|transparent|overlay|scrim)([/._-]|$)/i;
// The words a token's name uses for each job, read as whole parts of the name.
const part = (words) => new RegExp(`(^|[/._-])(${words})([/._-]|$)`, 'i');
export const ROLE_WORDS = {
  text: part('text|fg|foreground|content|label|on|ink|copy|heading|body|link'),
  icon: part('icon|icons|glyph|fg|foreground|content|on|ink'),
  edge: part('border|borders|outline|stroke|focus|ring|divider|separator|edge|line'),
  ground: part('bg|background|backgrounds|surface|surfaces|fill|container|canvas|layer|backdrop|page|base'),
};
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
// The component a token is made for: a run of its name's parts that is a component's name (button/icon/color,
// tab-label-active), or the part after a components/ group. → the component's name | null
export function componentOfToken(token, components = []) {
  const parts = String(token).split(/[/._-]+/).filter(Boolean), names = new Map(components.map((c) => [norm(c), c]));
  const g = parts.findIndex((p) => /^(components?|comp|cmp)$/i.test(p));
  if (g >= 0 && parts[g + 1]) return names.get(norm(parts[g + 1])) ?? parts[g + 1];
  for (let i = 0; i < parts.length; i++) for (let j = parts.length; j > i; j--) { const c = names.get(norm(parts.slice(i, j).join(''))); if (c) return c; }
  return null;
}
const SORT = ['role', 'step', 'system', 'system', 'system'];
const STEP = 0.05;
// A colour drawn at an opacity: its own alpha replaced, as a layer's opacity or the code's `rgb(from … / 80%)` draws it.
const drawnAt = (c, a) => { const p = rgb(c); return p ? `rgba(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)}, ${a})` : null; };
const pct = (a) => Math.round(a * 100);

export function nearestPassing({ failing = null, colours = {}, grounds = [], threshold = 4.5, palette = {}, kind = 'text', components = [], component = null } = {}) {
  const modes = [...new Set(grounds.map((g) => g.mode))];
  if (!modes.length) return { gap: true };
  const names = [...new Set(modes.flatMap((m) => Object.keys(palette[m] ?? {})))];
  const groundColours = new Set(grounds.map((g) => String(g.colour).toLowerCase()));
  const sScale = failing ? scaleOf(failing) : null, sRole = failing ? roleOf(failing) : null;
  const words = ROLE_WORDS[kind] ?? ROLE_WORDS.text;
  // Of the role: the failing token's own group; for a colour no token holds, a token named for the job and not for a
  // background.
  const ofRole = (t) => (sRole ? roleOf(t) === sRole : words.test(t) && !ROLE_WORDS.ground.test(t));
  const ofJob = (t) => words.test(t) && !ROLE_WORDS.ground.test(t);
  const ownKey = norm(component);
  // What it looks like where it is drawn: the colour over the first background of each mode.
  const firstGround = Object.fromEntries(modes.map((m) => [m, rgb(grounds.find((g) => g.mode === m).colour)]));
  const looks = (c, m) => { const f = rgb(c), b = firstGround[m]; return f && b && b.a >= 1 ? over(f, b) : f; };
  const hex = (p) => (p ? `rgb(${p.r}, ${p.g}, ${p.b})` : null);
  const lookOf = (c, m) => hex(looks(c, m));
  // The worst ratio of a token on every background, drawn by `paint` (as it is, or at an opacity). → { per, worst } | null
  const measure = (t, paint) => {
    const per = {};
    let worst = Infinity;
    for (const g of grounds) {
      const c = palette[g.mode]?.[t];
      const r = c == null ? null : ratioOn(paint(c), g.colour);
      if (r == null) return null;
      per[g.mode] = Math.min(per[g.mode] ?? Infinity, r);
      worst = Math.min(worst, r);
    }
    return { per, worst };
  };
  let best = null, closest = null;
  for (const t of names) {
    if (t === failing || OFF.test(t)) continue;
    if (grounds.some((g) => { const c = palette[g.mode]?.[t]; return c == null || groundColours.has(String(c).toLowerCase()); })) continue;
    const asIs = measure(t, (c) => c);
    if (!asIs) continue;
    let pass = asIs.worst + 1e-9 >= threshold ? { ...asIs, opacity: null } : null;
    // See-through in some mode: the lowest opacity that reaches the contrast everywhere.
    const seeThrough = modes.some((m) => (rgb(palette[m]?.[t])?.a ?? 1) < 1);
    let reach = asIs.worst;
    if (!pass && seeThrough) {
      for (let a = STEP; a <= 1 + 1e-9; a += STEP) {
        const o = Math.min(1, Math.round(a * 100) / 100), m = measure(t, (c) => drawnAt(c, o));
        if (!m) break;
        reach = Math.max(reach, m.worst);
        if (m.worst + 1e-9 >= threshold) { pass = { ...m, opacity: o }; break; }
      }
    }
    if (!closest || reach > closest.ratio) closest = { token: t, ratio: Math.round(reach * 100) / 100 };
    if (!pass) continue;
    const owner = componentOfToken(t, components);
    const borrowed = owner && norm(owner) !== ownKey ? owner : null;
    const sub = !primitive(t) && ofRole(t) ? 0 : sScale && scaleOf(t) === sScale ? 1 : !primitive(t) && ofJob(t) ? 2 : primitive(t) ? 3 : 4;
    const tier = (borrowed ? 2 : 0) + (pass.opacity != null ? 1 : 0);
    const key = tier * 10 + sub;
    const paint = (c) => (pass.opacity != null ? drawnAt(c, pass.opacity) : c);
    const d = modes.reduce((k, m) => k + distance(lookOf(paint(palette[m]?.[t]), m), lookOf(colours[m] ?? colours[modes[0]], m)), 0) / modes.length;
    if (!best || key < best.key || (key === best.key && d < best.d)) best = { token: t, key, sub, d, ratios: pass.per, opacity: pass.opacity, borrowed };
  }
  const round = (o) => Object.fromEntries(Object.entries(o).map(([m, r]) => [m, Math.round(r * 100) / 100]));
  if (!best) return { gap: true, ...(closest ? { closest } : {}) };
  return { token: best.token, rank: best.borrowed ? 'borrowed' : SORT[best.sub], ...(best.opacity != null ? { opacity: best.opacity } : {}), ...(best.borrowed ? { borrowed: best.borrowed } : {}), ratios: round(best.ratios) };
}

export const withOpacity = (token, opacity) => (opacity != null ? `${token} at ${pct(opacity)}%` : token);
const ratiosWords = (ratios) => Object.entries(ratios ?? {}).map(([m, r]) => `${r}:1 ${m}`).join(', ');
export function fixWords(fix, { failing = null, threshold = 4.5, where = "Figma's variables" } = {}) {
  if (!fix) return null;
  if (fix.gap) return `no colour the system has reaches ${threshold}:1 on this background in every mode, at any opacity${fix.closest ? ` (the closest, ${fix.closest.token}, reaches ${fix.closest.ratio}:1)` : ''}`;
  return `use ${withOpacity(fix.token, fix.opacity)}${failing ? ` in place of ${failing}` : ''} in ${where} (${ratiosWords(fix.ratios)})${fix.borrowed ? `, borrowed from ${fix.borrowed}: it changes when ${fix.borrowed} is restyled` : ''}`;
}
