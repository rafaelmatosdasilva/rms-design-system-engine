// contrast-fix.mjs - a contrast failure answered with a colour the system already has, never with "pick colours further
// apart" and never with a new value: the agent does not propose adding a colour (the owner's rule, 20 December 2026).
//
// A pair under its ratio leaves the fix to a person: which colour, in which file, and does it still pass in dark. The
// system already holds the answer more often than not. So each failing colour is tried against every colour token the
// system has that can do its job, on every background it was measured on, in every mode, and the ones that pass them
// all are ranked, each rank tried only when the one before has nothing that passes (the owner's, 22 December 2026):
//   own       another token of the component's own, for the same job (badge/label/neutral for badge/label/warning)
//   role      a semantic token of the same role (text/secondary → text/strong; for a colour no token holds, a token of
//             the job the finding names: text for text, an icon or foreground colour for an icon, a border for an edge)
//   step      the next step of the failing colour's own semantic scale
//   job       another semantic token named for the same job
//   borrowed  another component's own token for the same job, said so, since it changes the day that component is
//             restyled
//   primitive a raw colour of the system (grey/900), last. While the team's construction rule keeps components off raw
//             colours (colour-no-primitive, on unless turned off), it is offered only as what the failing token points
//             at, never in the component's place
// A semantic token made for another job (a surface, a border for a text) is never proposed: a label pointing at a
// surface is a finding of its own (token-layers.mjs). Each token is drawn at the opacity, in steps of 5%, that passes
// on every background in every mode and looks closest to what was there (black at 60% for a grey), so the system's
// look is kept; at 100% no opacity is said. Inside each rank, the closest look wins (the distance in CIELAB, as drawn on
// its background). When nothing passes at any opacity, the answer says so plainly, with the closest, and asks nothing
// more.
//
//   nearestPassing({ failing, colours, grounds, threshold, palette, kind, components, component })
//     failing    the failing token's name (or null when the colour is not a token)
//     colours    { <mode>: colour } the failing colour as it is in each mode
//     grounds    [{ mode, colour }] every background it was measured on, in each mode
//     palette    { <mode>: { <token>: colour } } the system's colour tokens
//     kind       'text' | 'icon' | 'edge': the job of the colour (text by default)
//     components the system's component names, to tell a component's own token; component: the finding's own
//     primitives whether a raw colour may be used straight (the team turned colour-no-primitive off); false by default
//   → { token, ratios: { <mode>: worst ratio }, rank: 'own' | 'role' | 'step' | 'job' | 'borrowed' | 'primitive',
//       opacity?: 0-1, borrowed?: <component> }
//     | { perMode: { <mode>: { token, rank, opacity?, borrowed?, ratio } } }: no one token passes in every mode
//     | { gap: true, closest?: { token, ratio } }
//   fixWords(fix, { failing, threshold }) → the change in words
//   withOpacity(token, opacity)           → the token at its opacity in words ("`grey/900` at 60%")
//   drawnAt(colour, opacity)              → the colour at that opacity, as CSS (rgba)
//
// Pure: nothing is read or written here.
import { contrastRatio, relLuminance } from './a11y-check.mjs';
import { parseColor } from './css-values.mjs';
import { primitive } from './token-match.mjs';

// What a function gives for a key, kept: a search tries every token of a system at every opacity on every ground, in each
// theme, and meets the same few thousand colours millions of times. Emptied when it grows past what a system holds.
const kept = (fn, most = 200000) => { const m = new Map(); return (k) => { let v = m.get(k); if (v === undefined) { if (m.size >= most) m.clear(); m.set(k, v = fn(k)); } return v; }; };
const rgb = kept((c) => { const p = parseColor(c); return p ? Object.freeze({ r: p[0], g: p[1], b: p[2], a: p[3] }) : null; });
// What the eye sees of a see-through colour drawn over a solid one.
const over = (f, b) => (f.a < 1 ? { r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 } : f);
// A colour drawn at opacity a over a solid one, as the eye sees it. → 'rgb(…)' | null
export const flatten = (c, a, under) => { const f = rgb(c), b = rgb(under); if (!f || !b || b.a < 1) return null; const p = over({ ...f, a: f.a * a }, b); return `rgb(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)})`; };
export const ratioOn = (fg, bg) => { const f = rgb(fg), b = rgb(bg); return f && b && b.a >= 1 ? contrastRatio(over(f, b), b) : null; };

// sRGB → CIELAB (D65), for "looks closest".
function lab({ r, g, b }) {
  const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const labOf = kept((c) => { const p = rgb(c); return p ? lab(p) : null; });
export const distance = (a, b) => { const p = labOf(a), q = labOf(b); if (!p || !q) return Infinity; const [l1, a1, b1] = p, [l2, a2, b2] = q; return Math.hypot(l1 - l2, a1 - a2, b1 - b2); };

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
  // Kept per list of components as it is now (its names, not only the array, which a caller may add to).
  let of = OWNERS.get(components);
  if (!of || of.n !== components.length) OWNERS.set(components, of = { n: components.length, names: new Map(components.map((c) => [norm(c), c])), said: new Map() });
  if (!of.said.has(token)) of.said.set(token, ownerIn(token, of.names));
  return of.said.get(token);
}
const OWNERS = new WeakMap();
function ownerIn(token, names) {
  const parts = String(token).split(/[/._-]+/).filter(Boolean);
  const g = parts.findIndex((p) => /^(components?|comp|cmp)$/i.test(p));
  if (g >= 0 && parts[g + 1]) return names.get(norm(parts[g + 1])) ?? parts[g + 1];
  for (let i = 0; i < parts.length; i++) for (let j = parts.length; j > i; j--) { const c = names.get(norm(parts.slice(i, j).join(''))); if (c) return c; }
  return null;
}
const SORT = ['own', 'role', 'step', 'job', 'borrowed', 'primitive'];
const STEP = 0.05;
// A colour drawn at an opacity: its own alpha replaced, as a layer's opacity or the code's `rgb(from … / 60%)` draws it.
export const drawnAt = (c, a) => { const p = rgb(c); return p ? `rgba(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)}, ${a})` : null; };
const pct = (a) => Math.round(a * 100);
const OPACITIES = Array.from({ length: Math.round(1 / STEP) }, (_, i) => Math.round((i + 1) * STEP * 100) / 100);

// The system's own opacities: Figma's number variables made for an opacity (scoped to it, or named for it), each
// { token, value: 0-1 }. When a system has them, a colour is offered only at one of them, named by it, never at a
// step of its own (the owner's, 22 December 2026). → [] when it has none.
export function opacityTokens(vars = {}) {
  const out = [];
  for (const t of vars?.figmaTokens?.tokens ?? []) {
    if (t.kind !== 'FLOAT') continue;
    const scoped = (t.scopes ?? []).some((x) => /OPACITY/.test(x)), named = /(^|[/._-])(opacity|alpha)([/._-]|$)/i.test(t.name);
    if (!scoped && !named) continue;
    const v = parseFloat(Object.values(t.values ?? {})[0]);
    if (!Number.isFinite(v) || v <= 0) continue;
    const a = Math.round((v > 1 ? v / 100 : v) * 1000) / 1000;
    if (a > 0 && a < 1) out.push({ token: t.name, value: a });
  }
  return out.sort((x, y) => x.value - y.value);
}

function search({ failing, colours, grounds, threshold, palette, kind, components, component, opacities = [], leaving = null }) {
  const steps = opacities.length ? opacities.map((o) => o.value) : OPACITIES, opName = (a) => opacities.find((o) => o.value === a)?.token ?? null;
  const modes = [...new Set(grounds.map((g) => g.mode))];
  if (!modes.length) return { gap: true };
  const names = [...new Set(modes.flatMap((m) => Object.keys(palette[m] ?? {})))];
  const groundColours = new Set(grounds.map((g) => String(g.colour).toLowerCase()));
  // A component's own token (badge/icon/warning) has no semantic group of its own: its role is its job (an icon).
  const fromComponent = failing && (componentOfToken(failing, components) || (component && norm(String(failing).split(/[/._-]/)[0]) === norm(component)));
  const sScale = failing ? scaleOf(failing) : null, sRole = failing && !fromComponent ? roleOf(failing) : null;
  const words = ROLE_WORDS[kind] ?? ROLE_WORDS.text;
  // Of the role: the failing token's own group; for a colour no token holds, a token named for the job and not for a
  // background. Of the job: named for it and not for a background.
  const ofJob = (t) => words.test(t) && !ROLE_WORDS.ground.test(t);
  const ofRole = (t) => (sRole ? roleOf(t) === sRole : ofJob(t));
  const ownKey = norm(component);
  // What it looks like where it is drawn: the colour over the first background of each mode.
  const firstGround = Object.fromEntries(modes.map((m) => [m, rgb(grounds.find((g) => g.mode === m).colour)]));
  const lookOf = (f, m) => { const b = firstGround[m]; return f && b && b.a >= 1 ? over(f, b) : f; };
  const labs = new Map(modes.map((m) => { const p = lookOf(rgb(colours[m] ?? colours[modes[0]]), m); return [m, p && lab(p)]; }));
  // How far a token's colour at an opacity looks from what is there now, in one mode.
  const away = (f, m) => { const p = lookOf(f, m), q = labs.get(m); if (!p || !q) return Infinity; const [l, x, y] = lab(p); return Math.hypot(l - q[0], x - q[1], y - q[2]); };
  // Each background once (two surfaces of one colour ask the same), read and its luminance worked out before the search.
  const under = [...new Map(grounds.map((g) => [`${g.mode}|${g.colour}`, g])).values()].map((g) => { const b = rgb(g.colour); return { mode: g.mode, b: b && b.a >= 1 ? b : null, l: b && relLuminance(b) }; });
  // A token's colour in a mode, drawn at opacity a (null: as it is), as drawnAt writes it.
  const seenAt = (t, m, a) => { const c = palette[m]?.[t], p = c == null ? null : rgb(c); return p && (a == null ? p : { r: Math.round(p.r), g: Math.round(p.g), b: Math.round(p.b), a }); };
  // The worst ratio of a token on every background, drawn at opacity a. → { per, worst } | null
  const measure = (t, a) => {
    const per = {}, own = {};
    let worst = Infinity;
    for (const g of under) {
      const f = own[g.mode] ??= seenAt(t, g.mode, a);
      if (!f || !g.b) return null;
      const l = relLuminance(over(f, g.b)), r = (Math.max(l, g.l) + 0.05) / (Math.min(l, g.l) + 0.05);
      per[g.mode] = Math.min(per[g.mode] ?? Infinity, r);
      worst = Math.min(worst, r);
    }
    return { per, worst };
  };
  // Each token that may take its place, with its rank: 0 is asked first, and a rank is only tried when none before it has
  // one that passes, so a system's hundreds of raw colours are measured only where nothing better exists.
  const may = [];
  for (const [at, t] of names.entries()) {
    if (t === failing || OFF.test(t) || leaving?.has(t)) continue;   // nor one the team keeps out of new work (not-for-new.mjs)
    if (grounds.some((g) => { const c = palette[g.mode]?.[t]; return c == null || groundColours.has(String(c).toLowerCase()); })) continue;
    const prim = primitive(t);
    // A semantic token made for another job is never proposed, borrowed or not.
    if (!prim && !ofRole(t) && !ofJob(t) && !(sScale && scaleOf(t) === sScale)) continue;
    const owner = componentOfToken(t, components);
    const borrowed = owner && norm(owner) !== ownKey ? owner : null;
    // The component's own other tokens first, then the system's semantic ones, then another component's, and a raw
    // colour last, each tried only when the one before has nothing that passes (the owner's, 22 December 2026).
    const own = !!owner && !borrowed;
    const sub = own ? 0 : borrowed ? 4 : prim ? 5 : ofRole(t) ? 1 : sScale && scaleOf(t) === sScale ? 2 : 3;
    may.push({ t, at, sub, borrowed });
  }
  may.sort((a, b) => a.sub - b.sub || a.at - b.at);
  let best = null, closest = null;
  const reaches = [];
  for (const { t, at, sub, borrowed } of may) {
    if (best && sub > best.sub) break;
    // Every opacity that passes everywhere (and the token as it is), the closest look kept.
    let pick = null, reach = -Infinity;
    for (const a of [null, ...steps]) {
      const m = measure(t, a);
      if (!m) break;
      reach = Math.max(reach, m.worst);
      if (m.worst + 1e-9 < threshold) continue;
      const d = modes.reduce((k, md) => k + away(seenAt(t, md, a), md), 0) / modes.length;
      if (!pick || d < pick.d - 1e-9) pick = { ...m, opacity: a == null || a >= 1 ? null : a, opacityToken: a == null || a >= 1 ? null : opName(a), d };
    }
    if (reach > -Infinity) reaches.push({ t, at, reach });
    if (!pick) continue;
    if (!best || pick.d < best.d) best = { token: t, sub, d: pick.d, ratios: pick.per, opacity: pick.opacity, opacityToken: pick.opacityToken, borrowed };
  }
  // Nothing passes: the one that comes closest, in the order the system lists them.
  if (!best) for (const { t, reach } of reaches.sort((a, b) => a.at - b.at)) if (!closest || reach > closest.ratio) closest = { token: t, ratio: Math.round(reach * 100) / 100 };
  if (!best) return { gap: true, ...(closest ? { closest } : {}) };
  return { token: best.token, rank: SORT[best.sub], ...(best.opacity != null ? { opacity: best.opacity } : {}), ...(best.opacityToken ? { opacityToken: best.opacityToken } : {}), ...(best.borrowed ? { borrowed: best.borrowed } : {}), ratios: round(best.ratios) };
}

const round = (o) => Object.fromEntries(Object.entries(o).map(([m, r]) => [m, Math.round(r * 100) / 100]));

export function nearestPassing({ failing = null, colours = {}, grounds = [], threshold = 4.5, palette = {}, kind = 'text', components = [], component = null, primitives = false, keepPassing = true, opacities = [], leaving = null } = {}) {
  const args = { failing, colours, threshold, palette, kind, components, component, primitives, opacities, leaving };
  // Only the modes that fail change: a mode that already passes keeps its colour, so a fix never makes it worse
  // (the owner's, 22 December 2026). The failing token is then pointed, in each failing mode, at what passes there.
  {
    const ms = [...new Set(grounds.map((g) => g.mode))];
    const passesIn = (m) => colours[m] != null && grounds.filter((g) => g.mode === m).every((g) => (ratioOn(colours[m], g.colour) ?? 0) + 1e-9 >= threshold);
    const kept = ms.filter(passesIn);
    if (keepPassing && failing && !primitive(failing) && kept.length && kept.length < ms.length) {
      const fix = nearestPassing({ ...args, keepPassing: false, grounds: grounds.filter((g) => !kept.includes(g.mode)) });
      if (fix.gap) return fix;
      const perMode = fix.perMode ?? Object.fromEntries(Object.keys(fix.ratios).map((m) => [m, { token: fix.token, rank: fix.rank, ...(fix.opacity != null ? { opacity: fix.opacity } : {}), ...(fix.opacityToken ? { opacityToken: fix.opacityToken } : {}), ...(fix.borrowed ? { borrowed: fix.borrowed } : {}), ratio: fix.ratios[m] }]));
      return { perMode, kept };
    }
  }
  const one = search({ ...args, grounds });
  const modes = [...new Set(grounds.map((g) => g.mode))];
  // A raw colour comes last, and while the team's rule keeps a component off raw colours (colour-no-primitive, on
  // unless turned off) it is never put in the component's place: the failing token is pointed at it instead.
  if (one.rank === 'primitive' && !primitives && failing && !primitive(failing))
    return { perMode: Object.fromEntries(modes.map((m) => [m, { token: one.token, rank: one.rank, ...(one.opacity != null ? { opacity: one.opacity } : {}), ...(one.opacityToken ? { opacityToken: one.opacityToken } : {}), ratio: one.ratios[m] }])) };
  if (!one.gap || !failing || modes.length < 2) return one;
  // No one token passes in every mode, while each mode has one: the failing token is a variable with a value per mode,
  // so each mode's value is pointed at a colour the system has that passes there, in the same order.
  const each = Object.fromEntries(modes.map((m) => [m, search({ ...args, grounds: grounds.filter((g) => g.mode === m) })]));
  if (Object.values(each).some((x) => x.gap)) return one;
  return { perMode: Object.fromEntries(modes.map((m) => { const x = each[m]; return [m, { token: x.token, rank: x.rank, ...(x.opacity != null ? { opacity: x.opacity } : {}), ...(x.opacityToken ? { opacityToken: x.opacityToken } : {}), ...(x.borrowed ? { borrowed: x.borrowed } : {}), ratio: x.ratios[m] }]; })) };
}

// At the system's own opacity token when it has one: "`grey/900` at `opacity/medium` (60%)".
export const withOpacity = (token, opacity, opacityToken = null) => (opacity != null ? `\`${token}\` at ${opacityToken ? `\`${opacityToken}\` (${pct(opacity)}%)` : `${pct(opacity)}%`}` : `\`${token}\``);
// Each name in backticks, so a page draws it as a pill (the owner's, 20 December 2026), in short plain words.
const tick = (s) => `\`${String(s).replace(/^`|`$/g, '')}\``;
const ratiosWords = (ratios) => Object.entries(ratios ?? {}).map(([m, r]) => `${r}:1 in ${m}`).join(', ');
export function fixWords(fix, { failing = null } = {}) {
  if (!fix) return null;
  if (fix.perMode) {
    const ms = Object.entries(fix.perMode), lent = [...new Set(ms.map(([, x]) => x.borrowed).filter(Boolean))];
    const one = new Set(ms.map(([, x]) => `${x.token}@${x.opacity ?? 1}`)).size === 1;
    const at = one ? `at ${withOpacity(ms[0][1].token, ms[0][1].opacity, ms[0][1].opacityToken)} (${ms.map(([m, x]) => `${x.ratio}:1 in ${m}`).join(', ')})`
      : ms.map(([m, x]) => `at ${withOpacity(x.token, x.opacity, x.opacityToken)} in ${m} (${x.ratio}:1)`).join(' and ');
    const lower = one || !!fix.kept?.length;
    const keep = fix.kept?.length ? `. It stays as it is in ${fix.kept.join(' and ')}, where it already passes` : '';
    return `${one || fix.kept?.length ? '' : 'no one colour passes in every mode. '}${failing ? `${lower ? 'point' : 'Point'} ${tick(failing)}` : `${lower ? 'point' : 'Point'} it`} ${at}${keep}${lent.length ? `. Borrowed from ${lent.map(tick).join(' and ')}, so it changes when ${lent.length > 1 ? 'they are' : 'it is'} restyled` : ''}`;
  }
  if (fix.gap) return `no colour the system has passes here in every mode, at any opacity${fix.closest ? `. The closest is ${tick(fix.closest.token)}, at ${fix.closest.ratio}:1` : ''}`;
  return `use ${withOpacity(fix.token, fix.opacity, fix.opacityToken)}${failing ? ` instead of ${tick(failing)}` : ''} (${ratiosWords(fix.ratios)})${fix.borrowed ? `. Borrowed from ${tick(fix.borrowed)}, so it changes when ${tick(fix.borrowed)} is restyled` : ''}`;
}
