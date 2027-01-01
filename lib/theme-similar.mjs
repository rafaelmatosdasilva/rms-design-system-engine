// theme-similar.mjs - the tokens of another team's file that mean the same as the system's, under a name that is not the same.
//
//   similarOf(vars, entries, valueOf) → Map(the system's CSS variable → the file's entry)
//   turnedRamps(vars, hits, entries, valueOf) → [[entry, system token]] the steps of a ramp that runs the other way
//
// Names are read for what they say and not letter by letter. Each is split into what it is for: the component, its rank
// (primary), its part (background, border, text, icon, corner), its state (hover, selected) and what it tells (error).
// The two are the same only when every one of those agrees, so a hover never stands for a rest state and a border never
// for a fill. Two that fit as well, with different values, are neither: nothing is guessed.
import { colorHex } from './css-values.mjs';

const split = (n) => String(n).replace(/^(--|\$|@)/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());
const table = (o) => new Map(Object.entries(o).flatMap(([to, from]) => [to, ...from.split(' ')].filter(Boolean).map((w) => [w, to])));
// Words that say where a token is kept and not what it is for.
const NOISE = new Set('component components comp comps semantic semantics primitive primitives global core token tokens theme themes general sys ref color colors colour colours content-color fill-color feedback status alert typography value values default base root rest idle normal enabled resting'.split(' '));
const OLD = /\b(backup|old|deprecated|legacy|archive|archived|unused|test|copy|wip|draft)\b/i;
// Two words, or another word, for one thing.
const JOINED = [[/\b(app|action|top|header|nav) bar\b|\b(appbar|actionbar|topbar|navbar)\b/g, 'appbar'], [/\bnavigation bar\b/g, 'navigationbar'], [/\bstatus bar\b/g, 'statusbar'], [/\bradio button\b/g, 'radio'], [/\bcheck box\b/g, 'checkbox'], [/\b(data|text) (input|field)\b|\btextfield\b/g, 'input'], [/\bsegmented (control|button)\b/g, 'segmented'], [/\blist item\b/g, 'list'], [/\bicon text\b/g, 'label'], [/\b(font|type) family\b/g, 'fontfamily'], [/\b(helper|description) text\b/g, 'description'], [/\berror message\b/g, 'error message'], [/\bcorner radius\b/g, 'radius'], [/\b(app|page|canvas|screen) (background|bg)\b/g, 'canvas background']];
const SAME = table({ button: 'btn', modal: 'dialog', toast: 'snackbar', switch: 'toggle', radio: '', input: 'field', typeface: '', fontfamily: 'typeface', canvas: 'page' });
const RANK = table({ primary: '', secondary: '', tertiary: '', quaternary: '' });
const TELLS = table({ positive: 'success', negative: 'error danger destructive critical invalid', warning: 'caution', info: 'informative information', neutral: '' });
const STATE = table({ hover: 'hovered', pressed: 'press active', selected: 'on checked current', off: 'unselected unchecked', disabled: 'inactive', focus: 'focused', visited: '', required: '' });
const PART = table({ fill: 'background bg surface track backgroundfill', border: 'stroke outline', words: 'text label title content foreground', icon: '', description: '', radius: 'radii corner corners rounded roundness' });

export function meaning(name) {
  let list = split(name).join(' '); for (const [re, to] of JOINED) list = list.replace(re, to);
  const out = { of: new Set(), rank: '', tells: '', state: '', part: '', word: '', old: OLD.test(list) };
  const all = list.split(' ').filter((w) => w && !NOISE.has(w));
  for (const [i, w] of all.entries()) {
    const part = PART.get(w), state = STATE.get(w);
    // The last part said is the one meant: background / default / stroke is a stroke.
    if (part) { if (out.part === 'words' && part === 'words' && out.word !== w) out.word = w; else { out.part = part; out.word = w; } continue; }
    if (state && !(w === 'on' && i === 0)) { out.state = state === 'off' ? '' : state; continue; }
    if (RANK.has(w) && !out.rank) { out.rank = w; continue; }
    if (TELLS.has(w)) { out.tells = TELLS.get(w); continue; }
    out.of.add(SAME.get(w) ?? w);
  }
  // A brand or an accent colour, and nothing more, is the primary one.
  if (!out.rank && !out.part && out.of.size === 1 && (out.of.has('brand') || out.of.has('accent'))) { out.of.clear(); out.rank = 'primary'; } else if (out.of.size || out.rank) out.of.delete('brand');
  return out;
}

const alike = (a, b) => a.size === b.size && [...a].every((w) => b.has(w));
// How near the file's name is to the system's: 0 when it means something else.
function nearness(own, its) {
  if (!alike(own.of, its.of) || own.state !== its.state || own.tells !== its.tells) return 0;
  // Nothing but a part (text, background) says too little to go by.
  if (!own.of.size && !own.rank && !own.tells) return 0;
  // The system's one card is the file's primary one; its secondary one is no one else's.
  if (own.rank !== its.rank && !(own.rank === '' && its.rank === 'primary' && own.of.size)) return 0;
  if (own.part !== its.part && !(!own.of.size && own.rank && (own.part === 'fill' || its.part === 'fill') && (!own.part || !its.part))) return 0;
  return 4 + (own.rank === its.rank ? 2 : 0) + (own.word === its.word ? 1 : 0);
}

export function similarOf(vars, entries, valueOf) {
  const out = new Map(), read = entries.map((e) => ({ e, m: meaning(e.label) })).filter((x) => !x.m.old);
  const best = (own, v) => {
    let top = 0, at = [];
    for (const x of read) { const n = nearness(own, x.m); if (!n || n < top || !valueOf(x.e, v)) continue; if (n > top) { top = n; at = []; } at.push(x.e); }
    return at.length && new Set(at.map((e) => valueOf(e, v))).size === 1 ? at[0] : null;
  };
  for (const v of vars) {
    const own = meaning(v.figma);
    // A main button of no colour of its own in the file is the colour the file calls primary.
    const e = best(own, v) ?? (own.of.size === 1 && own.of.has('button') && own.rank === 'primary' && own.part === 'fill' && !own.state ? best({ ...own, of: new Set(), part: '', word: '' }, v) : null);
    if (e) out.set(v.var, e);
  }
  return out;
}

// ── A ramp ────────────────────────────────────────────────────────────────────────────────────────────────────────
const step = (name) => { const m = /^(.*?)[\s/._-]*(\d+)$/.exec(String(name).trim()); return m ? { stem: split(m[1]).filter((w) => !NOISE.has(w)).join(' '), n: +m[2] } : null; };
export const light = (c) => { const h = colorHex(c); if (!h) return null; const [r, g, b] = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = light(a), y = light(b); return x == null || y == null ? null : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Which way a ramp runs, by its two ends: 1 lighter as it counts up, -1 darker, 0 when it does not say.
const way = (list) => { const d = list.at(-1).l - list[0].l; return Math.abs(d) < 0.2 ? 0 : Math.sign(d); };

// Lightness as it is seen (CIE L*), from 0 to 100.
const seen = (y) => (y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y);
// For each of a, in order, one of b, in order and none twice, with the least difference in all.
function nearest(a, b) {
  const cost = a.map(() => b.map(() => Infinity)), from = a.map(() => b.map(() => -1));
  a.forEach((x, i) => { let low = i ? Infinity : 0, at = -1; b.forEach((y, j) => { if (i && j && cost[i - 1][j - 1] < low) { low = cost[i - 1][j - 1]; at = j - 1; } cost[i][j] = low + Math.abs(x - y); from[i][j] = at; }); });
  let j = cost.at(-1).indexOf(Math.min(...cost.at(-1))); const out = []; for (let i = a.length - 1; i >= 0; i--) { out.unshift(j); j = from[i][j]; } return out;
}

// 100 is the darkest step in one system and the lightest in another. Matched by number, text would be drawn on its own
// colour: such a ramp is matched by how light its steps are instead, as the eye sees it, each to a step of its own and in order.
export function turnedRamps(vars, hits, entries, valueOf) {
  const own = new Map(), its = new Map(), put = (m, k, x) => { if (!m.has(k)) m.set(k, []); m.get(k).push(x); };
  const met = new Map(); for (const [e, v] of hits) { const s = step(v.figma), f = step(e.label); if (s && f && s.stem === f.stem && light(v.values?.[0]) != null) met.set(f.stem, (met.get(f.stem) ?? 0) + 1); }
  // Every step the system has, those the file has no number for included: one left behind would be the old colour among the new.
  for (const v of vars) { const s = step(v.figma), l = light(v.values?.[0]); if (s && l != null && met.get(s.stem) >= 3) put(own, s.stem, { v, n: s.n, l }); }
  for (const e of entries) { const s = step(e.label); if (!s || !own.has(s.stem)) continue; const l = light(valueOf(e, own.get(s.stem)[0].v)); if (l != null) put(its, s.stem, { e, n: s.n, l }); }
  const out = [];
  for (const [stem, mine] of own) {
    const theirs = its.get(stem) ?? []; if (mine.length < 4 || theirs.length < mine.length) continue;
    for (const list of [mine, theirs]) list.sort((a, b) => a.n - b.n);
    if (way(mine) * way(theirs) !== -1) continue;
    theirs.reverse(); nearest(mine.map((x) => seen(x.l)), theirs.map((x) => seen(x.l))).forEach((at, i) => out.push([theirs[at].e, mine[i].v]));
  }
  return out;
}
