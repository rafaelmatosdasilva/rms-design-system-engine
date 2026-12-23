// decision-reasons.mjs - a decision's reason, measured again on every run.
//
// A decision is kept with its reason, and the reason is often a fact: the contrast is only 3.2:1, the target is 24px, no
// product uses it. The system moves, the fact stops being true, and the decision stands on nothing while everyone still
// follows it. So each fact a reason states is read out of its words and measured, and one that no longer holds is said
// with the number written then and the number now. The decision still stands: a person decides again, or not.
//
// Three kinds of fact, each with the token, component or option it is about: a contrast ratio, a size in px, and a count
// of uses. What the sentence says of the number is kept: at least, at most, below, or that very number. A number whose
// subject cannot be told, or cannot be measured here, is said as not checkable and never guessed.
//
//   reasonFacts(decision, facts)             → [{ kind, is, value, text, … }] the facts a reason states
//   measureFact(fact, measures)              → { now, holds, where } | null (not measurable here)
//   lapsedReasons(view, facts, measures)     → { found: [{ kind: 'reason-lapsed', … }], measured, unread: [{ decision, text }], facts: the decisions measured }
import { noteFired } from './check-fires.mjs';
import { claimsIn, tokenMapOf, tokenKey } from './decision-claims.mjs';
import { decisionSaid } from './ruled-out-returns.mjs';

const ASK = 'decide again with the number it has now, or give the reason that still holds';
const NUMBER = { no: 0, none: 0, nothing: 0, nobody: 0, zero: 0, one: 1, single: 1, once: 1, two: 2, twice: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const N = `\\d+|${Object.keys(NUMBER).join('|')}`;
const num = (w) => (/^\d/.test(w) ? Number(w) : NUMBER[String(w).toLowerCase()]);
// What the words before a number (or just after it) say of it.
const LEAST = /\b(?:at least|no less than|over|above|more than|minimum(?: of)?|clears?|cleared|meets?|met|reach(?:es)?|pass(?:es)?(?: at)?)\b[^.;,\d]*$/i;
const BELOW = /\b(?:below|under|less than|fails?|failed|failing|misses|missed|short of|does(?:n't| not) (?:meet|reach|clear|pass))\b[^.;,\d]*$/i;
const MOST = /\b(?:at most|no more than|only|just|barely|up to|maximum(?: of)?)\b[^.;,\d]*$/i;
const comparator = (before, after = '') => (/^\s*(?:or more|or higher|minimum|and up)\b/i.test(after) ? 'least' : /^\s*(?:or less|or fewer|at most|maximum)\b/i.test(after) ? 'most' : BELOW.test(before) ? 'below' : LEAST.test(before) ? 'least' : MOST.test(before) ? 'most' : 'is');

export function reasonFacts(d, facts) {
  // A record's reasons are in its context as well as in the first line of its decision.
  const why = [...new Set([d?.why, d?.context].map((x) => String(x ?? '').trim()).filter(Boolean))].join('\n');
  if (!why) return [];
  const map = tokenMapOf(facts);
  const claims = (t) => claimsIn(t, facts, { component: d.component ?? null });
  const about = claims([d.title ?? d.what, ...(d.ruledOut ?? [])].join('. '));
  const optionOf = (list) => list.find((c) => c.type === 'option' || c.type === 'default');
  const names = Object.keys(facts?.components ?? {});
  const named = (t) => { const low = ` ${t.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `; return names.filter((n) => low.includes(` ${n.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `)).sort((a, b) => b.length - a.length)[0] ?? null; };
  const tokensIn = (t) => [...t.matchAll(/(?:--)?[A-Za-z][A-Za-z0-9]*(?:[/._-][A-Za-z0-9]+)+/g)].map((m) => map.get(tokenKey(m[0]))).filter(Boolean);
  const out = [];
  for (const s of why.split(/(?<=[.;!?])\s+|\n+/)) {
    const component = named(s) ?? d.component ?? about.find((c) => c.component)?.component ?? null;
    const own = tokensIn(s), fromTitle = tokensIn(`${d.title ?? d.what}`);
    const theme = /\b(dark|light)\b/i.exec(s)?.[1]?.toLowerCase() ?? null;
    const option = optionOf(claims(s)) ?? optionOf(about) ?? null;
    const base = { component, theme, sentence: s.trim() };
    for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(?::\s*1\b|to 1\b)/g)) out.push({ ...base, kind: 'contrast', is: comparator(s.slice(0, m.index), s.slice(m.index + m[0].length)), value: Number(m[1]), text: m[0].trim(), tokens: own.length ? own : fromTitle, icon: /\bicons?\b/i.test(s) });
    for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*px\b/gi)) {
      const near = `${s.slice(Math.max(0, m.index - 40), m.index)} ${s.slice(m.index + m[0].length, m.index + m[0].length + 24)}`;
      const dim = /\b(target|touch|min[- ]?height|min[- ]?width|height|tall|high|width|wide|radius|corners?|padding|gap|spacing)\b/i.exec(near)?.[1]?.toLowerCase().replace(/\s/g, '-') ?? null;
      const name = { touch: 'target', tall: 'height', high: 'height', wide: 'width', corner: 'radius', corners: 'radius', spacing: 'gap' }[dim] ?? dim;
      out.push({ ...base, kind: 'size', is: comparator(s.slice(0, m.index), s.slice(m.index + m[0].length)), value: Number(m[1]), text: m[0], dimension: name, tokens: name && !own.length ? [] : own.length ? own : fromTitle });
    }
    const USED = '(?:use|uses|used|using|show|shows|import|imports)';
    const count = (m, n, unit) => out.push({ ...base, kind: 'uses', is: n === 0 ? 'is' : comparator(s.slice(0, m.index)) === 'is' ? 'least' : comparator(s.slice(0, m.index)), value: n, unit, text: m[0].trim(), tokens: own.length ? own : component ? [] : fromTitle, option });
    let hit = null;
    if ((hit = new RegExp(`\\b(${N})\\s+(?:other\\s+)?(products?|apps?|screens?|pages?|files?|places?)\\s+(?:still\\s+|ever\\s+)?${USED}\\b`, 'i').exec(s))) count(hit, num(hit[1]), /^(?:product|app)/i.test(hit[2]) ? 'products' : /^(?:screen|page|file)/i.test(hit[2]) ? 'files' : 'uses');
    else if ((hit = new RegExp(`\\b(?:used|appears|shown)\\s+(?:by|in|on)\\s+(?:only\\s+|just\\s+)?(${N})\\s+(products?|apps?|screens?|pages?|files?|places?)\\b`, 'i').exec(s))) { count(hit, num(hit[1]), /^(?:product|app)/i.test(hit[2]) ? 'products' : /^(?:screen|page|file)/i.test(hit[2]) ? 'files' : 'uses'); if (/\b(?:only|just)\b/i.test(hit[0]) && out[out.length - 1].value) out[out.length - 1].is = 'most'; }
    else if ((hit = new RegExp(`\\b(nothing|nobody|no one)\\s+(?:still\\s+|ever\\s+)?${USED}\\b|\\b(?:is|was|are)?\\s*(?:never used|not used|unused)\\b`, 'i').exec(s))) count(hit, 0, 'uses');
    else if ((hit = new RegExp(`\\bused\\s+(?:only\\s+|just\\s+)?(once|twice|(?:${N})\\s+times)\\b`, 'i').exec(s))) { count(hit, num(hit[1].split(/\s/)[0]), 'uses'); if (/\b(?:only|just|once)\b/i.test(hit[0])) out[out.length - 1].is = 'most'; }
  }
  // A size the decision itself chose is the choice, not its reason: whether it is followed is asked elsewhere.
  const chose = about.filter((c) => c.type === 'size').map((c) => c.value), seen = new Set();
  return out.filter((f) => { const k = `${f.kind}|${f.value}|${f.dimension ?? ''}|${f.component}`; if ((f.kind === 'size' && chose.includes(f.value)) || seen.has(k)) return false; seen.add(k); return true; });
}

// Whether what the sentence said of the number is still so. A ratio is compared at the decimals it was written with.
const stands = (is, then, now, slack = 0) => (is === 'least' ? now >= then - slack : is === 'most' ? now <= then + slack : is === 'below' ? now < then : Math.abs(now - then) <= slack);

export function measureFact(f, m) {
  if (f.kind === 'contrast') {
    let [fg, bg] = f.tokens;
    if (fg && !bg) { const on = m.surfaceOf(fg) ?? (f.component ? m.colourOf(f.component, 'fill') : null); bg = on && !m.sameToken(on, fg) ? on : f.component ? m.colourOf(f.component, 'text') : null; }
    if (!fg && f.component) { fg = m.colourOf(f.component, 'text'); bg = m.colourOf(f.component, 'fill'); }
    const r = fg && bg ? m.contrast(fg, bg, f.theme) : null;
    if (!r) return null;
    const decimals = (/\.(\d+)/.exec(f.text)?.[1] ?? '').length;
    return { now: `${r.ratio}:1`, holds: stands(f.is, f.value, r.ratio, f.is === 'below' || f.is === 'least' ? 0 : 0.5 / 10 ** decimals + 1e-9), where: `${fg} on ${bg}${r.mode ? `, ${r.mode}` : ''}` };
  }
  if (f.kind === 'size') {
    if (f.dimension && f.component) {
      const sides = [['Figma', m.figma(f.component)?.sizes?.[f.dimension]], ['the code', m.code(f.component)?.sizes?.[f.dimension]]].filter(([, l]) => l?.length);
      if (!sides.length) return null;
      // Several sizes drawn: the reason still holds while one of them is what it says, or while all clear its limit.
      const off = sides.find(([, l]) => (f.is === 'is' || f.is === 'below' ? !l.some((n) => stands(f.is, f.value, n)) : !l.every((n) => stands(f.is, f.value, n))));
      const [side, l] = off ?? sides[0];
      return { now: `${(f.is === 'least' ? Math.min(...l) : f.is === 'most' ? Math.max(...l) : l[0])}px`, holds: !off, where: `the ${f.dimension.replace(/-/g, ' ')} of ${f.component} in ${side}` };
    }
    const px = f.tokens.length === 1 ? m.length(f.tokens[0]) : null;
    return px == null ? null : { now: `${px}px`, holds: stands(f.is, f.value, px), where: f.tokens[0] };
  }
  if (f.kind === 'uses') {
    const token = f.tokens[0] && !f.option;
    if (token) { if (f.value !== 0) return null; const n = m.tokenUses(f.tokens[0]); return n == null ? null : { now: String(n), n, holds: n === 0, where: f.tokens[0] }; }
    if (!f.component) return null;
    const u = m.uses(f.component, f.option ? { prop: f.option.name, value: f.option.value } : {});
    if (!u) return null;
    const n = f.unit === 'products' ? u.products.length : u[f.unit] ?? u.uses;
    // No product using it is said of the products: the system's own pages are not one.
    const now = f.unit === 'products' && f.value === 0 && !u.products.length ? 0 : n;
    return { now: `${now}`, n: now, holds: stands(f.is, f.value, now), where: `${f.component}${f.option ? ` with ${f.option.name} ${f.option.value}` : ''}`, ...(u.products.length ? { products: u.products } : {}) };
  }
  return null;
}

const unitSaid = (u, n) => (u === 'products' ? `product${n === 1 ? '' : 's'}` : u === 'files' ? `file${n === 1 ? '' : 's'}` : `use${n === 1 ? '' : 's'}`);
const THEN = { least: 'at least ', most: 'at most ', below: 'below ', is: '' };
export function lapsedReasons(view, facts, measures) {
  const found = [], unread = [], measuredOf = new Set();
  let measured = 0;
  for (const d of view?.all ?? []) {
    if (d.status === 'replaced' || !d.reads || !(d.why || d.context)) continue;
    for (const f of reasonFacts(d, facts)) {
      const x = measureFact(f, measures);
      if (!x) { unread.push({ decision: d, text: f.text }); continue; }
      measured++; measuredOf.add(d);
      if (x.holds) continue;
      const what = { contrast: 'the contrast', size: 'the size', uses: 'the count' }[f.kind];
      const subject = f.kind === 'contrast' ? `the contrast of ${x.where.replace(/^(.+) on (.+?)(?:, (.+))?$/, (_, a, b, m) => `\`${a}\` on \`${b}\`${m ? ` in ${m}` : ''}`)}` : f.kind === 'uses' ? `the use of ${x.where}` : /^the /.test(x.where) ? x.where : `\`${x.where}\``;
      const then = f.kind === 'uses' ? `${THEN[f.is]}${f.value} ${unitSaid(f.unit, f.value)}` : `${THEN[f.is]}${f.text}`, now = f.kind === 'uses' ? `${x.now} ${unitSaid(f.unit, x.n)}` : x.now;
      const said = `${decisionSaid(d)} rests on ${then}, and it is ${now} now (${x.where}${x.products?.length ? `, in ${x.products.map((p) => p.name).join(' · ')}` : ''})`;
      found.push({ kind: 'reason-lapsed', decision: d, component: f.component ?? d.component ?? null, fact: f.kind, subject, then, now, where: x.where, short: `${what} was ${then} and is ${now} now`, what: said, says: `${said}: ${ASK}` });
    }
  }
  noteFired('decision-reasons.mjs', found);
  return { found, measured, unread, facts: measuredOf };
}
