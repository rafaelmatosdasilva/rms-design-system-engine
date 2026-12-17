// contrast-fix.mjs - a contrast failure answered with a colour the system already has, of the same role, never with
// "pick colours further apart" and never with a new value.
//
// A pair under its ratio leaves the fix to a person: which colour, in which file, and does it still pass in dark. The
// system already holds the answer more often than not. So each failing colour is tried against every colour token the
// system has, on every background it was measured on, in every mode, and the ones that pass them all are ranked:
//   role      a semantic token of the same role (text/secondary → text/strong; for a colour no token holds, a token of
//             the job the finding names: text for text, an icon or foreground colour for an icon, a border for an edge)
//   step      the next step of the failing colour's own scale (grey/400 → grey/700)
//   borrowed  another component's own token: a colour made for one component, offered to another only last and said
//             so, since it changes the day that component is restyled
// and within each, the one that looks closest to what was there (the distance in CIELAB). A token of another role, or
// a primitive of another scale, is never proposed: when nothing of the role passes, the answer says so and lists what
// passes, for a person to pick one or to have one made.
//
//   nearestPassing({ failing, colours, grounds, threshold, palette, kind, components, component })
//     failing    the failing token's name (or null when the colour is not a token)
//     colours    { <mode>: colour } the failing colour as it is in each mode
//     grounds    [{ mode, colour }] every background it was measured on, in each mode
//     palette    { <mode>: { <token>: colour } } the system's colour tokens
//     kind       'text' | 'icon' | 'edge': the job of the colour (text by default)
//     components the system's component names, to tell a component's own token; component: the finding's own
//   → { token, ratios: { <mode>: worst ratio }, rank: 'role' | 'step' | 'borrowed', borrowed?: <component> }
//     | { gap: true, closest?: { token, ratio }, choices: [{ token, ratios }] }
//   fixWords(fix, { failing, threshold }) → the change in words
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
const RANK = ['role', 'step', 'borrowed'];

export function nearestPassing({ failing = null, colours = {}, grounds = [], threshold = 4.5, palette = {}, kind = 'text', components = [], component = null } = {}) {
  const modes = [...new Set(grounds.map((g) => g.mode))];
  if (!modes.length) return { gap: true, choices: [] };
  const names = [...new Set(modes.flatMap((m) => Object.keys(palette[m] ?? {})))];
  const groundColours = new Set(grounds.map((g) => String(g.colour).toLowerCase()));
  const sScale = failing ? scaleOf(failing) : null, sRole = failing ? roleOf(failing) : null;
  const words = ROLE_WORDS[kind] ?? ROLE_WORDS.text;
  // Of the role: the failing token's own group; for a colour no token holds, a token named for the job and not for a
  // background.
  const ofRole = (t) => (sRole ? roleOf(t) === sRole : words.test(t) && !ROLE_WORDS.ground.test(t));
  const ownKey = norm(component);
  let best = null, closest = null;
  const choices = [];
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
    const owner = componentOfToken(t, components);
    const borrowed = owner && norm(owner) !== ownKey ? owner : null;
    const d = modes.reduce((k, m) => k + distance(palette[m]?.[t], colours[m] ?? colours[modes[0]]), 0) / modes.length;
    const rank = borrowed ? (ofRole(t) || words.test(t) ? 2 : -1)
      : !primitive(t) && ofRole(t) ? 0
      : sScale && scaleOf(t) === sScale ? 1 : -1;
    if (rank < 0) { choices.push({ token: t, d, ratios: per }); continue; }
    if (!best || rank < best.rank || (rank === best.rank && d < best.d)) best = { token: t, rank, d, ratios: per, borrowed };
  }
  const round = (o) => Object.fromEntries(Object.entries(o).map(([m, r]) => [m, Math.round(r * 100) / 100]));
  if (!best) return { gap: true, ...(closest ? { closest } : {}), choices: choices.sort((a, b) => a.d - b.d).slice(0, 5).map((c) => ({ token: c.token, ratios: round(c.ratios) })) };
  return { token: best.token, rank: RANK[best.rank], ...(best.borrowed ? { borrowed: best.borrowed } : {}), ratios: round(best.ratios) };
}

const ratiosWords = (ratios) => Object.entries(ratios ?? {}).map(([m, r]) => `${r}:1 ${m}`).join(', ');
export function fixWords(fix, { failing = null, threshold = 4.5, where = "Figma's variables" } = {}) {
  if (!fix) return null;
  if (fix.gap) {
    const pick = fix.choices?.length ? ` Pick one of the system's (${fix.choices.map((c) => c.token).join(', ')} pass${fix.choices.length === 1 ? 'es' : ''}, of another role) or have one made for this role.` : ' Have one made for this role.';
    return `no colour of this role the system has reaches ${threshold}:1 on this background in every mode${fix.closest ? ` (the closest, ${fix.closest.token}, reaches ${fix.closest.ratio}:1)` : ''}.${pick}`;
  }
  return `use ${fix.token}${failing ? ` in place of ${failing}` : ''} in ${where} (${ratiosWords(fix.ratios)})${fix.borrowed ? `, borrowed from ${fix.borrowed}: it changes when ${fix.borrowed} is restyled` : ''}`;
}
