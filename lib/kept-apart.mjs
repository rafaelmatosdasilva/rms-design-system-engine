// kept-apart.mjs - two tokens that hold one value and are two decisions, kept apart on purpose.
//
// The merge offers (colour-merges.mjs: colours no one can tell apart; prune-check.mjs: the same value written by hand
// in two tokens) read equal as the same decision. Equal is often chance: a spacing step and a root font size agree
// today, and a merge would tie one to the other for good, so the next change to either moves both. The test is one
// question: if one changed, would the other have to? When not, the team says so once, and the offer never comes back:
//   • in Figma, in either variable's description, naming the other ("kept apart from text/primary", "separate from
//     --gap-s", "not the same as padding/m", "independente de …"), read from the vars snapshot's tokenMeta;
//   • or with `--apart <a>,<b> --reason "<why>"`, a kept note in design-system-engine-kept.json (kept.mjs) under the
//     check Kept apart, with the person's reason, who and when, taken back with --unkeep --match <a name>.
// A pair in different families (a length that spaces, one that sizes type, a radius, a stroke, a duration) is read as
// chance from the start: said as such, never offered as one.
//
//   apartPairs({ vars, decisions })   → { pairs: [{ a, b, reason, said: 'figma' | 'kept', by, at }], has(a, b) }
//   familyOf(name)                    → 'space' | 'type' | 'radius' | 'stroke' | 'motion' | 'opacity' | 'size' | null
//   chanceAlike(vars)                 → [{ value, tokens: [{ name, family }] }]: one value held by tokens of two families
//   apartLines(pairs), chanceLines(groups), APART_QUESTION   → the System health lines
//   recordApart(ROOT, a, b, opts)     → the kept note written (kept.mjs recordKept)
// A name matches however it is written: --text-primary, text/primary and text.primary.color are one token.
import { recordKept } from './kept.mjs';

export const APART_CHECK = 'Kept apart';
export const APART_QUESTION = 'If one changed, would the other have to? When not, they are two decisions that agree today: keep them apart with --apart <a>,<b> --reason "<why>", or say so in either one\'s description in Figma (kept apart from <the other>), and the merge is never offered again.';

const squash = (s) => String(s ?? '').replace(/^--/, '').replace(/\/colou?r$/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const pairKey = (a, b) => [squash(a), squash(b)].sort().join('|');
const sorted = (a, b) => (String(a).localeCompare(String(b)) <= 0 ? [a, b] : [b, a]);

// A description's words that keep this token apart from the one it names next: the name as a CSS variable (--gap-s),
// a Figma path (text/primary, with or without backticks or quotes), or a dotted one.
const NAME = String.raw`[\x60'"]?((?:--)?[A-Za-z0-9_][\w./-]*)[\x60'"]?`;
const APART_SAYS = new RegExp(String.raw`\b(?:(?:kept|keep|stays?|held) apart from|separate(?:ly)? from|independent(?:ly)? of|not (?:the same (?:decision |value |token )?as|tied to|an alias (?:of|for)|merged with|to be merged with)|never (?:merged?|tied) (?:with|to|into)|separad[oa]s? d[eo]|independente d[eo]|n[ãa]o [ée] o mesmo que)\s+${NAME}`, 'gi');

// From the vars snapshot: each variable whose description names another it is kept apart from.
export function apartFromDescriptions(vars = {}) {
  const out = [];
  for (const [name, meta] of Object.entries(vars?.tokenMeta ?? {})) {
    const d = String(meta?.description ?? '');
    for (const m of d.matchAll(APART_SAYS)) {
      const other = m[1].replace(/[.,;:]+$/, '');
      if (!other || squash(other) === squash(name)) continue;
      const [a, b] = sorted(name, other);
      out.push({ a, b, reason: d.trim(), said: 'figma', by: null, at: null });
    }
  }
  return out;
}

// From the kept notes (kept.mjs decisions): the ones made with --apart.
export function apartFromKept(decisions = []) {
  const out = [];
  for (const d of decisions ?? []) {
    if (d?.check !== APART_CHECK) continue;
    const m = /^(\S+) and (\S+)$/.exec(String(d.what ?? ''));
    if (!m) continue;
    out.push({ a: m[1], b: m[2], reason: d.reason ?? '', said: 'kept', by: d.by ?? null, at: d.at ?? null });
  }
  return out;
}

export function apartPairs({ vars = {}, decisions = [] } = {}) {
  const pairs = [...apartFromKept(decisions), ...apartFromDescriptions(vars)];
  const keys = new Set(pairs.map((p) => pairKey(p.a, p.b)));
  const seen = new Set();
  const unique = pairs.filter((p) => { const k = pairKey(p.a, p.b); if (seen.has(k)) return false; seen.add(k); return true; });
  return { pairs: unique, has: (a, b) => keys.has(pairKey(a, b)) };
}

// What kind of length a token's name says it holds, read from the last word that says one: padding/m spaces,
// type/m/size sizes type, radii/button rounds a corner. A plain size (button/height) is a size of its own.
const FAMILIES = [
  ['space', /^(space|spacing|spacer|gap|padding|margin|inset|offset)$/],
  ['type', /^(font|fonts|type|typography|text|fontsize|lineheight|leading|letterspacing|tracking|measure)$/],
  ['radius', /^(radius|radii|corner|corners|rounded|rounding)$/],
  ['stroke', /^(border|stroke|outline|ring|divider|hairline)$/],
  ['motion', /^(duration|delay|easing|motion|transition|animation)$/],
  ['opacity', /^(opacity|alpha)$/],
  ['size', /^(size|sizes|sizing|width|height|dimension|icon|breakpoint|container|column|columns|grid)$/],
];
export function familyOf(name) {
  const words = String(name ?? '').replace(/^--/, '').split(/[-_/.\s]+|(?<=[a-z])(?=[A-Z])/).map((w) => w.toLowerCase()).filter(Boolean);
  // A word that names what the length is of wins wherever it stands: font/size/m sizes type, border/width is a stroke.
  for (const [family, re] of FAMILIES) if (family !== 'space' && family !== 'size' && words.some((w) => re.test(w))) return family;
  for (let i = words.length - 1; i >= 0; i--) for (const [family, re] of FAMILIES) if (re.test(words[i])) return family;
  return null;
}

// Each length (sizing, and a text style's size) with its family, from the vars snapshot. → [{ name, family, value }]
function lengths(vars = {}) {
  const out = [];
  for (const [name, v] of Object.entries(vars?.sizing ?? {})) {
    if (name.startsWith('_')) continue;
    const family = familyOf(name);
    if (family) out.push({ name, family, value: String(v).trim().toLowerCase() });
  }
  for (const [name, style] of Object.entries(vars?.typography ?? {})) {
    if (name.startsWith('_') || !style || typeof style !== 'object' || style.size == null) continue;
    out.push({ name: `typography/${name}/size`, family: 'type', value: String(style.size).trim().toLowerCase() });
  }
  return out.filter((x) => /^-?\d+(\.\d+)?(px|rem|em|pt|%)?$/.test(x.value));
}

// One value held by tokens of two families or more: two decisions that agree today, read as chance.
// → [{ value, tokens: [{ name, family }] }], the value with most tokens first.
export function chanceAlike(vars = {}) {
  const byValue = new Map();
  for (const t of lengths(vars)) { if (!byValue.has(t.value)) byValue.set(t.value, []); byValue.get(t.value).push(t); }
  const out = [];
  for (const [value, tokens] of byValue) {
    if (new Set(tokens.map((t) => t.family)).size < 2) continue;
    out.push({ value, tokens: tokens.map(({ name, family }) => ({ name, family })).sort((x, y) => x.family.localeCompare(y.family) || x.name.localeCompare(y.name)) });
  }
  return out.sort((x, y) => y.tokens.length - x.tokens.length || parseFloat(x.value) - parseFloat(y.value));
}

const some = (list, n = 3) => list.slice(0, n).join(', ') + (list.length > n ? `, … ${list.length}` : '');

// The pairs kept apart, as System health says them: never offered as one, with each one's reason.
export function apartLines(pairs = []) {
  if (!pairs.length) return [];
  const out = [`${pairs.length} pair${pairs.length === 1 ? '' : 's'} of tokens kept apart on purpose, never offered as one:`];
  for (const p of pairs.slice(0, 6)) out.push(`   · ${p.a} and ${p.b} (${p.said === 'figma' ? 'said in Figma' : `kept${p.by ? ` by ${p.by}` : ''}${p.at ? ` on ${String(p.at).slice(0, 10)}` : ''}`}: ${String(p.reason).replace(/;/g, ',').replace(/\s+/g, ' ').trim().slice(0, 120)})`);
  if (pairs.length > 6) out.push(`   · … ${pairs.length - 6} more`);
  return out;
}

// One value held across families, as System health says it: probably chance, nothing to merge.
export function chanceLines(groups = []) {
  if (!groups.length) return [];
  const say = (g) => `${g.tokens.map((t) => `${t.name} (${t.family})`).join(' and ')} are ${g.tokens.length === 2 ? 'both' : 'all'} ${g.value}`;
  return [`${groups.length} value${groups.length === 1 ? ' is' : 's are'} held by tokens of different families (${some(groups.map(say), 2)}): two decisions that agree today, probably by chance, so nothing to merge. ${APART_QUESTION.split('When not')[0].trim()}`];
}

// The note itself: a kept decision (kept.mjs) under the check Kept apart, the two names in a fixed order.
export function recordApart(ROOT, a, b, opts = {}) {
  const [x, y] = sorted(String(a).trim(), String(b).trim());
  return recordKept(ROOT, [{ check: APART_CHECK, what: `${x} and ${y}`, component: null }], opts);
}
