// retired-props.mjs - a prop, or one value of a prop, that the code marks as on its way out (@deprecated).
//
// The mark was kept as words in the description, so an agent was still offered the old prop and a screen that used it
// passed in silence. Here it is a fact of its own, kept beside the prop: that it is retired, since when and what to use
// instead. The prop stays in the contract, since the code still takes it; it is left out of what an agent is offered, and
// a use of it is answered with its replacement. Nothing is guessed: with no replacement written, its own words are given.
//
//   retirementIn(comment)        → { since?, why? } from a comment that carries the tag, else null
//   withoutValueMarks(text)      → the text with the comments that retire one value taken out, so the list reads whole
//   retiredValuesOf(options, { name, type, text, file }) → { value: { since?, why? } } the values of a prop that are retired
//   settleRetired(props)         → the same props, each retirement with the prop or value it names (useInstead)
//   offered(props)               → the props an agent is offered: none retired, no retired value among their options
//   retiredLine(what, r)         → 'Tile "kind" is retired since 3.0: use "tone"'
// A prop's fact: { ...prop, retired?: { since?, useInstead?, why? }, retiredValues?: { value: { since?, useInstead?, why? } } }
// Vue, React, Angular and Web Components alike: a comment is the same in each.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMMENT = /\/\*(?:(?!\*\/)[\s\S])*\*\/|\/\/[^\n]*(?:\n[ \t]*\/\/[^\n]*)*/g;
const TAG = /(?:^|[\s*/])@deprecated\b[ \t]*:?/;

export function retirementIn(comment) {
  const raw = String(comment ?? '');
  if (!TAG.test(raw)) return null;
  const text = raw.replace(/^\s*\/\*\*?|\*\/\s*$/g, '').split('\n').map((l) => l.replace(/^\s*(?:\*(?!\/)|\/\/\/?)?\s?/, '')).join('\n');
  const at = TAG.exec(text), after = text.slice(at.index + at[0].length);
  return retirementOf(after.split(/\n[ \t]*(?:\n|@\w)/)[0]);
}
// The same, from the tag's words alone, as a generated file keeps them (true, or the words).
export function retirementOf(words) {
  const why = typeof words === 'string' ? words.replace(/\{@link(?:code|plain)?\s+([^}\s|]+)[^}]*\}/g, '$1').replace(/\s+/g, ' ').trim() : '';
  const since = /\b(?:since|as of|from|in)\s+(?:version\s+)?v?(\d[\w.-]*)/i.exec(why)?.[1] ?? /^v?(\d+\.\d[\w.-]*)(?=[\s:,;-]|$)/.exec(why)?.[1];
  return { ...(since ? { since: since.replace(/[.-]+$/, '') } : {}), ...(why ? { why } : {}) };
}

// ── What it names ─────────────────────────────────────────────────────────────
const NAMED = String.raw`(?:the\s+|an?\s+)?(?:(?:new|prop|property|attribute|input|option|value)\s+)*([\x60'"]?)([A-Za-z_$][\w$-]*)\1(\s*(?:=|:)\s*\{?\s*(?:"[^"]*"|'[^']*'|true|false|\d+)\s*\}?)?`;
const SAYS = [String.raw`\b(?:use|prefer|pass|set|try)\s+`, String.raw`\b(?:replaced|superseded)\s+(?:by|with)\s+`, String.raw`\bin\s+fav(?:ou|o)r\s+of\s+`, String.raw`\b(?:renamed|moved|migrate|move|switch|changed?)\s+to\s+`, String.raw`^`].map((x) => new RegExp(x + NAMED, 'gi'));
const LEFT = /^(?:\s|[.,;:\x60'"()-]|\b(?:since|as of|from|in|version|v?\d[\w.-]*|instead|please|prop|property|attribute|input|option|value)\b)*$/i;
// known: the names it may be (the component's other props, or the prop's other values), as the code writes them.
function settle(r, known, self) {
  const { useInstead: _, ...kept } = r, why = kept.why ?? '';
  for (const re of SAYS) for (const m of why.matchAll(re)) {
    const name = known.find((k) => k === m[2]) ?? known.find((k) => norm(k) === norm(m[2]));
    if (!name || norm(name) === norm(self)) continue;
    const set = m[3] ? /"[^"]*"|'[^']*'|true|false|\d+/.exec(m[3])[0].replace(/'/g, '"') : null;
    // Words that say no more than what replaces it are not a reason.
    const more = (why.slice(0, m.index) + ' ' + why.slice(m.index + m[0].length));
    if (LEFT.test(more)) delete kept.why;
    return { ...kept, useInstead: set ? `${name}=${set}` : name };
  }
  return r;
}
// Each prop of a reading with the values of it that are retired, where its options say so and nothing did yet.
export function markValues(props, { text = '', file = null } = {}) {
  for (const [name, e] of Object.entries(props ?? {})) if (e?.options && !e.retiredValues) { const r = retiredValuesOf(e.options, { name, text, file }); if (r) e.retiredValues = r; }
  return settleRetired(props);
}
export function settleRetired(props) {
  const names = Object.keys(props ?? {});
  for (const [n, e] of Object.entries(props ?? {})) {
    if (e?.retired && !e.retired.useInstead) e.retired = settle(e.retired, names, n);
    if (e?.retiredValues) for (const [v, r] of Object.entries(e.retiredValues)) if (!r.useInstead) e.retiredValues[v] = settle(r, (e.options ?? Object.keys(e.retiredValues)).map(String), v);
  }
  // One that names another retired one leads on to where that one leads.
  const follow = (of, from) => { const seen = new Set([from]); let to = of(from)?.useInstead; while (to && !seen.has(to) && of(to)?.useInstead) { seen.add(to); to = of(to).useInstead; } return to; };
  for (const [n, e] of Object.entries(props ?? {})) {
    if (e?.retired?.useInstead) e.retired.useInstead = follow((x) => props[x]?.retired, n);
    for (const v of Object.keys(e?.retiredValues ?? {})) if (e.retiredValues[v].useInstead) e.retiredValues[v].useInstead = follow((x) => e.retiredValues[x], v);
  }
  return props;
}

// ── One value of a list ───────────────────────────────────────────────────────
// Each comment that retires one value: the value, the comment, where it stands, and the names it stands under, nearest
// first (a union's type, a list's or an object's constant, the prop it is written in).
const WORD = String.raw`(['"\x60])([^'"\x60\n]*)\1`;
function valueMarks(text) {
  const src = String(text ?? '');
  if (!src.includes('@deprecated')) return [];
  const out = [];
  for (const m of src.matchAll(COMMENT)) {
    const said = retirementIn(m[0]);
    if (!said) continue;
    const end = m.index + m[0].length, line = src.slice(src.lastIndexOf('\n', m.index - 1) + 1, m.index), rest = src.slice(end);
    // At the end of a line, or before the | that leads to the next value on it: the value it follows.
    const ends = /^[ \t]*(?:\n|$)/.test(rest), had = (ends || /^[ \t]*[|,)\]]/.test(rest)) && new RegExp(`${WORD}\\s*[,;|]?\\s*$`).exec(line);
    const key = ends && !had && /^\s*(?:(['"])([^'"]+)\1|([A-Za-z_$][\w$]*))\s*[:=].*[,;]\s*$/.exec(line);
    let value = null, prop = false;
    if (had) value = had[2];
    else if (key) value = key[2] ?? key[3];
    else if (line.trim() && ends && m[0].startsWith('//') && !/[|[,(=:]\s*$/.test(line)) continue;
    else {
      const next = new RegExp(`^\\s*\\|?\\s*${WORD}(?!\\s*\\??\\s*:)`).exec(rest);
      const member = /^\s*[A-Za-z_$][\w$]*\s*=\s*(['"])([^'"\n]*)\1\s*(?=[,}\n])/.exec(rest), named = /^\s*(?:(['"])([^'"\n]+)\1|([A-Za-z_$][\w$]*))\s*:/.exec(rest);
      value = next?.[2] ?? member?.[2] ?? named?.[2] ?? named?.[3] ?? null; prop = !next && !member;
    }
    if (value == null) continue;
    out.push({ value, said, at: m.index, end, key: prop || !!key, under: namesOver(src, m.index) });
  }
  return out;
}
// The names a place in the code stands under: what its own statement declares, then what each bracket around it belongs to.
function namesOver(src, at) {
  const t = src.slice(0, at).replace(COMMENT, (c) => c.replace(/[^\n]/g, ' ')).replace(/(['"`])(?:(?!\1)[^\n\\]|\\.)*\1/g, (s) => ' '.repeat(s.length));
  const out = [];
  let depth = 0, end = at, closed = false;
  const say = (from) => {
    const s = t.slice(from, end), m = /\b(?:type|enum|interface|const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(s) ?? /(?:^|[\s?])([A-Za-z_$][\w$-]*)\s*[?!]?\s*[:=](?!>)/.exec(s);
    const quoted = !m && /(['"])([\w$-]+)\1\s*\??\s*[:=]/.exec(src.slice(from, end));
    const n = m?.[1] ?? quoted?.[2];
    if (n && !out.includes(n)) out.push(n);
  };
  for (let i = at - 1; i >= 0; i--) {
    const c = t[i];
    if (')}]'.includes(c)) { depth++; continue; }
    if ('({['.includes(c)) { if (depth) { depth--; continue; } if (!closed) say(i + 1); end = i; closed = false; continue; }
    if (!depth && !closed && (c === ';' || c === ',')) { say(i + 1); closed = true; }
  }
  if (!closed) {
    // At the top of a file, the last statement before it.
    const s = t.slice(0, end), last = [...s.matchAll(/\b(?:type|enum|interface|const|let|var)\s+([A-Za-z_$][\w$]*)/g)].at(-1)?.[1];
    if (last && !out.includes(last)) out.push(last);
  }
  return out;
}
export function withoutValueMarks(text) {
  const src = String(text ?? '');
  let out = src;
  for (const m of valueMarks(src)) {
    if (m.key) continue;
    // The blank line a comment leaves behind would end the list, so the space before it goes too.
    const from = src.slice(0, m.at).replace(/\s+$/, '').length;
    out = out.slice(0, from) + ' '.repeat(m.end - from) + out.slice(m.end);
  }
  return out;
}

const fileOf = (from, file) => {
  const base = join(dirname(file), from.replace(/\.[cm]?js$/, '')), ends = ['.tsx', '.ts', '.d.ts', '.jsx', '.js', '.mjs'];
  for (const f of [base, ...ends.map((x) => base + x), ...ends.map((x) => join(base, `index${x}`))]) { try { return { file: f, text: readFileSync(f, 'utf8') }; } catch { /* not this one */ } }
  return null;
};
// options: the prop's values, as the code writes them. name: the prop; type: its type as written, when known.
export function retiredValuesOf(options, { name = '', type = null, text = '', file = null } = {}) {
  const has = new Map([...(options ?? [])].map((o) => [String(o), o])), out = {};
  if (!has.size) return null;
  const take = (marks) => { for (const m of marks) if (has.has(m.value)) out[m.value] ??= m.said; };
  const src = String(text ?? ''), mine = valueMarks(src);
  if (name) take(mine.filter((m) => m.under.some((u) => norm(u) === norm(name))));
  // Then the names its type is made of, each followed to where it is said, here or in the file it comes from.
  const seen = new Set();
  const look = (expr, t, f, marks, depth) => {
    for (const [id] of String(expr).replace(COMMENT, ' ').replace(/(['"`])[^'"`\n]*\1/g, ' ').matchAll(/(?<![\w$.-])[A-Za-z_$][\w$]*/g)) {
      const k = `${f}#${id}`;
      if (depth > 8 || seen.has(k) || /^(?:string|number|boolean|undefined|null|typeof|keyof|readonly|const|as|type|export|default)$/.test(id)) continue;
      seen.add(k);
      const said = new RegExp(`\\b(?:type|enum|interface|const|let|var)\\s+${esc(id)}\\b`).exec(t);
      if (said) {
        take(marks.filter((m) => m.under.includes(id)));
        const rest = t.slice(said.index + said[0].length), end = /;|\n\s*\n(?!\s*\|)|\n(?=(?:export|const|type|interface|function|enum|class)\b)/.exec(rest);
        look(rest.slice(0, end?.index ?? 2000), t, f, marks, depth + 1);
        continue;
      }
      const from = f && new RegExp(`(?:import|export)\\s*(?:type\\s*)?(?:[\\w$]+\\s*,\\s*)?\\{([^}]*\\b${esc(id)}\\b[^}]*)\\}\\s*from\\s*['"](\\.[^'"]*)['"]`).exec(t);
      const nexts = from ? [[new RegExp(`([\\w$]+)\\s+as\\s+${esc(id)}\\b`).exec(from[1])?.[1] ?? id, from[2]]] : f && depth ? [...t.matchAll(/export\s*(?:type\s*)?\*\s*from\s*['"](\.[^'"]*)['"]/g)].map((m) => [id, m[1]]) : [];
      for (const [as, spec] of nexts) { const next = fileOf(spec, f); if (next) look(as, next.text, next.file, valueMarks(next.text), depth + 1); }
    }
  };
  const types = type ? [type] : name ? declaredAs(name, src) : [];
  for (const t of types) look(t, src, file, mine, 0);
  return Object.keys(out).length ? out : null;
}
// What the code writes after a prop's name, wherever it declares one of that name.
const declaredAs = (name, src) => [...src.matchAll(new RegExp(`(?<![\\w$.-])['"]?${esc(name)}['"]?\\s*[?!]?\\s*[:=](?![=>])\\s*([^;\\n]*(?:\\n\\s*[|&][^;\\n]*)*)`, 'g'))].map((m) => m[1]);

// ── What an agent is offered ──────────────────────────────────────────────────
export function offered(props) {
  return Object.fromEntries(Object.entries(props ?? {}).filter(([, e]) => !e?.retired).map(([n, e]) => [n, e?.retiredValues && Array.isArray(e.options) ? { ...e, options: e.options.filter((o) => !(String(o) in e.retiredValues)) } : e]));
}
const stop = (s) => String(s).replace(/[\s.]+$/, '');
export function retiredLine(what, r = {}, { value = false } = {}) {
  const to = r.useInstead ? (/=/.test(r.useInstead) ? r.useInstead : `"${r.useInstead}"`) : null;
  return `${what} is retired${r.since ? ` since ${r.since}` : ''}${to ? `: use ${to}${value ? '' : ' instead'}${r.why ? ` (${stop(r.why)})` : ''}` : r.why ? `: ${stop(r.why)}` : ', and its code does not say what replaces it'}`;
}
