// decision-claims.mjs - what a decision or a kept correction asks of the system, and when two of them ask the opposite.
//
// Two decisions both in force can say opposite things: one rules a Large size out, another chooses it. Whoever reads
// only one follows it in good faith. Finding them needs one reading of what each asks, and one comparison, which the
// decisions (decision-conflicts.mjs) and the lessons and guards (lessons.mjs) share.
//
// A claim is one thing the system has (or a value it is given), and whether it is chosen or ruled out:
//   { component, type, name, value, stance: 'yes' | 'no', only?, place }
//   option   a value of a prop            name: the prop, value: the option
//   default  the value a prop starts at   name: the prop, value; only one can hold
//   prop     a prop                       name
//   token    a token, in a slot or not    name: the slot (text, fill, border, icon, padding, gap, radius) or null, value
//   nesting  a component inside another   component: the outer, name: the inner
//   use      a component used at all      name
//   size     a length in px               name: height, width, …; only one can hold
//   value    a value written by hand      value
//   import   where a thing is taken from  name: the source
//   max      how many on one screen       name: the component (with its props), value; only one can hold
//
// Precise before complete. A name counts only when the system has it, or when it is written as a name (quoted, or
// capitalised beside its prop: "a Large size"). What names nothing here gives no claim, and is said as not checkable:
// it is never guessed at.
//
//   claimsIn(text, facts, { component, stance })   → [claim]
//   guardClaims(guard, place)                      → [claim]
//   decisionClaims(decision, facts)                → [claim]
//   opposed(a, b)                                  → why two claims cannot both hold, in words, or null
//   clashes(a, b, { narrow })                      → [{ a, b, why }] over two lists
//   tokenMapOf(facts), tokenKey(name)              → a token found however it is written
import { placeOf, overlap, placeKey } from './holds-where.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const words = (t) => String(t ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLAIN = new Set(['true', 'false', 'on', 'off', 'yes', 'no', 'none', 'default', 'auto', 'normal']);
// A word before a prop's name that is never one of its values: "its size", "every size", "the same tone".
const NOT_A_VALUE = new Set('a an the its it their this that these those any no new one two three each every same other another own own only all both default first last next fixed font text line icon screen page more less fewer extra which what whose in on of for by with without to from as at is are was has have had set use uses using keep keeps chosen given right wrong correct current'.split(' '));

export const tokenKey = (s) => String(s ?? '').replace(/^var\(\s*|\s*\)$/g, '').replace(/^--/, '').replace(/\/colou?r$/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function tokenMapOf(facts) {
  if (facts?._tokenMap) return facts._tokenMap;
  const map = new Map();
  const add = (t) => { const k = tokenKey(t); if (k && !map.has(k)) map.set(k, String(t)); };
  for (const t of facts?.tokens ?? []) add(t);
  for (const c of Object.values(facts?.components ?? {})) for (const t of c.tokens ?? []) add(t);
  if (facts) Object.defineProperty(facts, '_tokenMap', { value: map, enumerable: false, configurable: true });
  return map;
}

// The part of a component a token is chosen for, as people name it.
export const SLOTS = {
  text: /\b(?:text|label|foreground|title)\b/i,
  fill: /\b(?:background|fill|surface)\b/i,
  border: /\b(?:border|stroke|outline)\b/i,
  icon: /\bicons?\b/i,
  padding: /\bpadding\b/i,
  gap: /\b(?:gap|spacing)\b/i,
  radius: /\b(?:radius|corners?)\b/i,
};
const DIMENSIONS = 'min[- ]?height|max[- ]?height|min[- ]?width|max[- ]?width|height|width|radius|padding|gap|font size|target(?: size)?|touch target';
const dimension = (s) => { const w = words(s).replace(/ /g, '-'); return /target/.test(w) ? 'target' : w; };

const NO = /\b(?:no|not|never|without|instead of|rather than|don'?t|doesn'?t|do not|does not|must not|cannot|can'?t|avoid|avoids|stop|stops|stays? out|remove|removes|drop|drops|delete|deletes|declined|against|over)\b/gi;
const YES = /\b(?:use|uses|using|used|but|only|always|keep|keeps|choose|chooses|chose|instead,|add|adds|takes?|has|have)\b/gi;
// "Never takes", "does not use", "don't add", "has no": the no holds the verb beside it.
const VERB_AFTER_NO = /^\s*(?:be\s+|to\s+)?(?:use|uses|using|used|add|adds|take|takes|has|have|keep|keeps|contains?|holds?|put|given|written|set|sets)\b/i;

// The marks of a clause that turn what follows into chosen or ruled out, in order. → [{ at, no }]
function marks(clause) {
  const out = [];
  for (const m of clause.matchAll(NO)) out.push({ at: m.index, end: m.index + m[0].length, no: true });
  for (const m of clause.matchAll(YES)) {
    const before = out.filter((x) => x.no && x.end <= m.index).sort((a, b) => b.end - a.end)[0];
    // The verb a no holds is no yes of its own, with an adverb between them or not.
    if (before && VERB_AFTER_NO.test(clause.slice(before.end)) && clause.slice(before.end, m.index).trim().split(/\s+/).filter(Boolean).length <= 1) continue;
    out.push({ at: m.index, end: m.index + m[0].length, no: false });
  }
  return out.sort((a, b) => a.at - b.at);
}
// "X is never written": a no after the name, with nothing chosen between, rules it out too.
function saysNo(clause, list, at, end) {
  const before = list.filter((m) => m.end <= at).pop();
  if (before) return before.no;
  return /^[\s`'"]*(?:(?:\w+\s+){0,3}?)(?:is|are|was|must|should|stays?|does|do)?\s*(?:never|not|no longer|out of)\b/i.test(clause.slice(end));
}

// Where a sentence says it holds, beyond the component it names: "on mobile", "in the dark theme", "when it is empty".
function contextsOf(text, facts, component) {
  const comps = Object.keys(facts?.components ?? {});
  const out = [], except = [];
  const t = String(text);
  for (const m of t.matchAll(/\b(except(?: for)?(?: in| on| when)?|but not|unless|only (?:in|on|when|for|inside)|in|on|when|while|inside|for|below|above|under|over|from|at least|up to)\s+((?:the\s+|an?\s+)?[^,.;:()]+)/gi)) {
    const lead = m[1].toLowerCase(), rest = m[2].replace(/\s+(?:in|on|when|while|inside|for|below|above|under|over|except|unless|but|use|uses|is|are|has|takes|never|must|not)\b[\s\S]*$/i, '').trim();
    const leftOut = /^(?:except|but not|unless)/.test(lead);
    // A length is a place only with its own word of width: "below 600px". Any other number is what was decided.
    if (/^(?:below|above|under|over|from|at least|up to)$/.test(lead)) { if (/^\d+\s*px$/i.test(rest) && !new RegExp(`(?:${DIMENSIONS})[^,.;]*$`, 'i').test(t.slice(0, m.index))) out.push(placeOf(`${lead} ${rest}`)); continue; }
    const bare = rest.replace(/^(?:the|its?)\s+/i, '');
    if (!bare || norm(bare) === norm(component) || /^(?:(?:system|design system|code|figma|component|(?:one|a|every|each) (?:screen|page))|by hand)$/i.test(bare)) continue;
    // The component itself, or a nesting said as one: what is decided, not where.
    if (!leftOut && comps.some((c) => norm(c) === norm(bare))) continue;
    if (Object.values(SLOTS).some((re) => new RegExp(`^${re.source}$`, 'i').test(bare)) || /^\W*(?:--|`)/.test(bare)) continue;
    const p = placeOf(/^inside/.test(lead) ? `inside ${rest}` : rest, comps);
    if (p) (leftOut ? except : out).push(p);
  }
  return { in: out, except };
}

export function claimsIn(text, facts, { component = null, stance = 'yes' } = {}) {
  const out = [];
  const comps = facts?.components ?? {};
  const names = Object.keys(comps);
  const byName = new Map(names.map((n) => [norm(n), n]));
  const tokens = tokenMapOf(facts);
  const own = component ? byName.get(norm(component)) ?? component : null;
  const said = String(text ?? '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
  let last = null;   // the component the clause before was about: "never written on Chip; use --y"
  for (const clause of said.split(/(?<=[.;!?])\s+/)) {
    if (!clause.trim()) continue;
    const list = marks(clause);
    const put = (c, at, end) => {
      const no = saysNo(clause, list, at, end) !== (stance === 'no');
      out.push({ component: null, name: null, value: null, ...c, stance: no ? 'no' : 'yes', place, at });
    };
    // The components it names, each by the system's name for it.
    const named = [];
    const toks = [...clause.matchAll(/[A-Za-z][\w]*/g)];
    for (let i = 0; i < toks.length; i++) for (const span of [3, 2, 1]) {
      const part = toks.slice(i, i + span);
      if (part.length < span) continue;
      const gap = part.slice(1).every((t, k) => /^[\s-]$/.test(clause.slice(part[k].index + part[k][0].length, t.index)));
      const hit = gap && byName.get(norm(part.map((t) => t[0]).join('')));
      // A common word that is also a component ("button") counts only beside another of the same words, capitalised or alone.
      if (hit && norm(hit).length > 2) { const end = part[span - 1].index + part[span - 1][0].length; named.push({ name: hit, at: part[0].index, end }); i += span - 1; break; }
    }
    const inside = named.length > 1 && nestingIn(clause, named);
    const who = own ?? (inside ? null : named[0]?.name ?? last);
    if (who && clause.trimEnd().endsWith(';')) last = who; else last = null;
    const place = contextsOf(clause, facts, who);
    const before = out.length;
    if (inside) { put({ component: inside.outer, type: 'nesting', name: inside.inner }, inside.at, inside.end); }
    const props = who ? comps[who]?.props ?? {} : Object.assign({}, ...Object.values(comps).map((c) => c.props ?? {}));
    const propNames = Object.keys(props);
    // A prop set to a value, as the code writes it, or an option beside its prop's name.
    const taken = [];
    for (const m of clause.matchAll(/([A-Za-z][\w-]*)\s*=\s*["'{]*\s*["']?([\w-]+)["']?\}?/g)) { taken.push([m.index, m.index + m[0].length]); put({ component: who, type: 'option', name: m[1], value: m[2] }, m.index, m.index + m[0].length); }
    for (const prop of propNames) {
      const pw = words(prop).split(' ').map(esc).join('[\\s-]?');
      const options = (props[prop].options ?? []).map(String);
      const known = (v) => options.find((o) => norm(o) === norm(v));
      for (const m of clause.matchAll(new RegExp(`\\bdefault\\s+${pw}\\s+(?:is|stays|:)\\s+["'\`]?([\\w-]+)|\\b${pw}\\s+(?:defaults to|is\\s+["'\`]?([\\w-]+)["'\`]?\\s+by default|starts (?:at|as))\\s*["'\`]?([\\w-]*)|["'\`]?([\\w-]+)["'\`]?\\s+(?:is|as) the default ${pw}\\b`, 'gi'))) {
        const v = m[1] ?? m[2] ?? (m[3] || null) ?? m[4];
        if (!v || NOT_A_VALUE.has(v.toLowerCase())) continue;
        taken.push([m.index, m.index + m[0].length]);
        put({ component: who, type: 'default', name: prop, value: known(v) ?? v, only: true }, m.index, m.index + m[0].length);
      }
      const free = (at) => !taken.some(([a, b]) => at >= a && at < b);
      for (const m of clause.matchAll(new RegExp(`(["'\`]?)([A-Za-z0-9][\\w-]*)\\1\\s+${pw}s?\\b`, 'gi'))) {
        const v = m[2], low = v.toLowerCase();
        if (!free(m.index) || NOT_A_VALUE.has(low) || PLAIN.has(low) || byName.has(norm(v))) continue;
        const written = m[1] || (/^[A-Z]/.test(v) && m.index > 0);
        if (!known(v) && !written) continue;
        taken.push([m.index, m.index + m[0].length]);
        put({ component: who, type: 'option', name: prop, value: known(v) ?? v }, m.index, m.index + m[0].length);
      }
      // The prop named for itself: "a badge prop", "its `label`".
      for (const m of clause.matchAll(new RegExp(`\`${esc(prop)}\`|\\b${pw}\\s+(?:prop|property)\\b`, 'gi'))) {
        if (!free(m.index)) continue;
        taken.push([m.index, m.index + m[0].length]);
        put({ component: who, type: 'prop', name: prop }, m.index, m.index + m[0].length);
      }
    }
    // A prop only the decision names: "a badge prop".
    for (const m of clause.matchAll(/\b([a-z][\w-]*)\s+(?:prop|property)\b/gi)) {
      if (!who || NOT_A_VALUE.has(m[1].toLowerCase()) || taken.some(([a, b]) => m.index >= a && m.index < b)) continue;
      put({ component: who, type: 'prop', name: m[1] }, m.index, m.index + m[0].length);
    }
    // An option quoted, or capitalised in the middle of the sentence, that one prop of its component alone takes.
    if (who) for (const m of clause.matchAll(/(["'`])([A-Za-z0-9][\w-]*)\1|(?<=[a-z,]\s)([A-Z][a-z0-9]+)\b/g)) {
      const v = m[2] ?? m[3];
      if (taken.some(([a, b]) => m.index >= a - 1 && m.index < b) || PLAIN.has(v.toLowerCase()) || byName.has(norm(v)) || v.length < 2) continue;
      const by = propNames.filter((p) => (props[p].options ?? []).some((o) => norm(o) === norm(v)));
      if (by.length === 1) put({ component: who, type: 'option', name: by[0], value: (props[by[0]].options ?? []).find((o) => norm(o) === norm(v)) }, m.index, m.index + m[0].length);
    }
    // Tokens, by a name with a separator the system has, or written as a CSS variable or beside the word token.
    const tk = [...clause.matchAll(/(?:var\(\s*)?(?:--)?[A-Za-z][A-Za-z0-9]*(?:[/._-][A-Za-z0-9]+)+/g)].map((m) => ({ raw: m[0].replace(/^var\(\s*/, ''), at: m.index, end: m.index + m[0].length }))
      .filter((m) => tokens.has(tokenKey(m.raw)) || /^--/.test(m.raw) || /^[`'"\s)]*token\b/i.test(clause.slice(m.end)) || /\btoken\s+[`'"]?$/i.test(clause.slice(0, m.at)));
    const blank = tk.reduce((s, m) => s.slice(0, m.at) + ' '.repeat(m.end - m.at) + s.slice(m.end), clause);
    for (const m of tk) {
      // The slot said nearest before the token, else nearest after it: "Button text uses color/brand".
      const near = Object.entries(SLOTS).flatMap(([slot, re]) => [...blank.matchAll(new RegExp(re.source, 'gi'))].map((x) => ({ slot, d: x.index < m.at ? m.at - x.index : 1000 + x.index - m.at }))).sort((a, b) => a.d - b.d)[0];
      put({ component: who, type: 'token', name: near?.slot ?? null, value: tokens.get(tokenKey(m.raw)) ?? m.raw, ...(near ? { only: true } : {}) }, m.at, m.end);
    }
    // A length: "its height is 40px", "a 24px target".
    for (const m of blank.matchAll(new RegExp(`\\b(${DIMENSIONS})\\b[^,.;\\d]{0,24}?(\\d+(?:\\.\\d+)?)\\s*px|(\\d+(?:\\.\\d+)?)\\s*px\\s+(${DIMENSIONS})\\b`, 'gi'))) {
      if (!who) continue;
      put({ component: who, type: 'size', name: dimension(m[1] ?? m[4]), value: Number(m[2] ?? m[3]), only: true }, m.index, m.index + m[0].length);
    }
    for (const m of clause.matchAll(/\bat most (one|two|three|\d+) ([A-Za-z][\w-]*)/gi)) {
      const c = byName.get(norm(m[2]));
      if (c) put({ component: null, type: 'max', name: c, value: { one: 1, two: 2, three: 3 }[m[1].toLowerCase()] ?? Number(m[1]), only: true }, m.index, m.index + m[0].length);
    }
    for (const m of clause.matchAll(/#[0-9a-f]{3,8}\b/gi)) put({ component: who, type: 'value', value: m[0].toLowerCase() }, m.index, m.index + m[0].length);
    // A component chosen or ruled out as a whole, only where the sentence decides nothing smaller about one.
    if (out.length === before && !own) {
      for (const n of named) {
        const chosen = /\b(?:use|uses|using|instead of|rather than|add|keep|prefer)\s+(?:an?\s+|the\s+)?["'`]?$/i.test(clause.slice(0, n.at)) || /^["'`]?\s+(?:stays? out|is never used|is not used|component\b)/i.test(clause.slice(n.end));
        if (chosen || (named.length === 1 && norm(clause) === norm(n.name))) put({ type: 'use', name: n.name }, n.at, n.end);
      }
    }
  }
  const seen = new Set();
  return out.map(({ at, ...c }) => c).filter((c) => { const k = `${claimKey(c)}|${norm(c.value)}|${c.stance}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// One component inside another, from the words between them. → { outer, inner, at, end } | null
function nestingIn(clause, [a, b]) {
  const between = clause.slice(a.end, b.at);
  if (/\b(?:inside|within|into|nested in|in)\s+(?:an?\s+|the\s+|another\s+)?["'`]?$/i.test(between)) return { outer: b.name, inner: a.name, at: a.at, end: a.end };
  if (/\b(?:contains?|containing|holds?|holding|wraps?)\b/i.test(between)) return { outer: a.name, inner: b.name, at: b.at, end: b.end };
  return null;
}

const claimKey = (c) => `${c.type}|${norm(c.component)}|${norm(c.name)}`;

// What a guard asks, as claims: what the edit check holds is what it rules out, and what it says to use is chosen.
export function guardClaims(guard, place = guard?.holds ?? null) {
  if (!guard) return [];
  const p = { in: (place?.in ?? []).filter((x) => x.kind !== 'component'), except: place?.except ?? [] };
  const c = (x) => ({ component: guard.component ?? null, name: null, value: null, stance: 'no', place: p, ...x });
  if (guard.kind === 'pairing') return [c({ component: guard.parent, type: 'nesting', name: guard.child })];
  if (guard.kind === 'import') return [c({ type: 'import', name: guard.from }), ...(guard.to ? [c({ type: 'import', name: guard.to, stance: 'yes' })] : [])];
  if (guard.kind === 'value') return [guard.value, guard.use].flatMap((v, i) => (v ? [c({ ...(/^(?:var\(\s*)?--/.test(v) ? { type: 'token', value: v.replace(/^var\(\s*|\s*\)$/g, '') } : { type: 'value', value: String(v).toLowerCase() }), stance: i ? 'yes' : 'no' })] : []));
  if (guard.kind === 'requires') return [c({ type: 'prop', name: guard.prop ?? guard.slot, stance: 'yes' })];
  if (guard.kind === 'max') return [c({ component: null, type: 'max', name: guard.component, value: Number(guard.max), stance: 'yes', only: true, ...(guard.props ? { withProps: propsKey(guard.props) } : {}) })];
  // One prop's value is that option ruled out. Two together rule out neither alone.
  if (guard.kind === 'props') { const e = Object.entries(guard.props ?? {}); return [c(e.length === 1 ? { type: 'option', name: e[0][0], value: String(e[0][1]) } : { type: 'props', name: propsKey(guard.props), value: null })]; }
  return [];
}
const propsKey = (p) => Object.entries(p ?? {}).map(([k, v]) => `${k}=${v}`).sort().join('&');

// What a decision asks: what it chose, and each option it ruled out. A decision checked by hand, a need nothing fitted,
// a check a person said no to and a wording turned down ask nothing of the system.
export function decisionClaims(d, facts) {
  if (!d || d.status === 'replaced' || !d.reads || d.reads === 'confirmed' || d.kind === 'gap' || d.kind === 'kept' || d.kind === 'debt') return [];
  if (d.guard) return guardClaims(d.guard, d.holds);
  if (d.kind === 'lesson' || d.kind === 'rule') return d.kind === 'rule' ? claimsIn(d.what, facts) : [];
  if (d.ofRule) return d.ruleKind === 'guard' && d.reads === 'choice' ? claimsIn(d.proposed, facts, { component: d.part?.component ?? null }) : [];
  const component = d.component ?? null;
  const out = (d.ruledOut ?? []).flatMap((t) => claimsIn(String(t).replace(/^asking the system for\s+/i, ''), facts, { component, stance: 'no' }));
  // A no is what it ruled out. What it says of itself is the same thing in other words.
  if (d.reads !== 'ruledOut' || !out.length) out.push(...claimsIn(d.title && d.kind !== 'record' ? d.title : d.what, facts, { component }));
  const ctx = out.find((c) => c.place?.in?.length)?.place;
  // A place said beside what was chosen holds for what it ruled out too.
  return ctx ? out.map((c) => (c.place?.in?.length ? c : { ...c, place: { in: ctx.in, except: [...(c.place?.except ?? []), ...ctx.except] } })) : out;
}

export function claimSaid(c) {
  const on = c.component ? `${c.component}'s ` : '';
  const token = String(c.value ?? '').replace(/^var\(\s*|\s*\)$/g, '');
  return { option: `${on}${c.name} \`${c.value}\``, default: `${on}default ${c.name}, \`${c.value}\``, prop: `${on}\`${c.name}\` prop`, token: `\`${token}\`${c.name ? ` for ${on}${c.name}` : c.component ? ` on ${c.component}` : ''}`,
    nesting: `${c.name} inside ${c.component}`, use: `${c.name}`, size: `${on}${String(c.name).replace(/-/g, ' ')} of ${c.value}px`, value: `\`${c.value}\`${c.component ? ` on ${c.component}` : ''}`, import: `imports from \`${c.name}\``, max: `at most ${c.value} ${c.name} on one screen`, props: `${on}${String(c.name).replace(/&/g, ' with ')}` }[c.type] ?? c.type;
}

export function opposed(a, b) {
  if (a.type !== b.type) return null;
  // A rule for no component in particular is about every one. Two components each choosing for themselves agree.
  if (a.component && b.component && norm(a.component) !== norm(b.component)) return null;
  const val = (c) => (c.type === 'token' ? tokenKey(c.value) : norm(c.value));
  const same = val(a) === val(b);
  if (a.type === 'token') {
    if (same && a.stance !== b.stance) return a.name && b.name && a.name !== b.name ? null : { how: 'ruled-out' };
    return !same && a.name && a.name === b.name && a.component && b.component && a.stance === 'yes' && b.stance === 'yes' ? { how: 'another' } : null;
  }
  if (norm(a.name) !== norm(b.name) || (a.withProps ?? '') !== (b.withProps ?? '')) return null;
  if (a.stance !== b.stance) return same || a.type === 'prop' || a.type === 'nesting' || a.type === 'use' || a.type === 'import' ? { how: 'ruled-out' } : null;
  return a.only && b.only && !same && a.stance === 'yes' ? { how: 'another' } : null;
}

// narrow: a place only one of them says is a case the wider one leaves (the decisions). Without it, a wide rule covers
// every narrower place it does not leave out (the lessons, which say their exceptions).
export function clashes(listA, listB, { narrow = false } = {}) {
  const out = [];
  for (const a of listA) for (const b of listB) {
    const o = opposed(a, b);
    if (!o || !overlap(a.place, b.place)) continue;
    const keys = (c) => (c.place?.in ?? []).map(placeKey).sort().join('|');
    if (narrow && keys(a) !== keys(b)) continue;
    out.push({ a, b, how: o.how });
  }
  return out;
}
