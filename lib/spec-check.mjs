// spec-check.mjs - a spec the engine wrote, held to the system it was written from.
//
// A spec is made only of what the system has on the day it is written, and after that nothing looks at it again. A
// prop removed, an option renamed, a token retired: the spec goes on describing a component that no longer exists in
// that shape, and a developer building from it writes code the system will not take. The engine's other spec checks
// are all about the formats it exports to (Code Connect, the token files), never about whether what a spec says is
// still true.
//
// This reads a written spec against the contract its component has now, and the tokens the theme declares now:
//
//   specDrift(doc, { contract, tokens, text }) → [{ kind, what, where, line, says }]
//     doc:      the spec as written (the parsed JSON of one spec file)
//     contract: that component's contract as it is now (props, anatomy); null when the component itself is gone
//     tokens:   the token names the system declares now (a Set); null leaves every token alone
//     text:     the spec file's own text, so each finding carries the line it is on
//
//   gone-component   the component the spec is for is not in the system any more
//   gone-prop        a prop the spec names that the component has no longer
//   gone-option      an option of a prop the spec names that the prop does not take any more
//   gone-token       a token a style in the spec names that the system does not declare any more
//
// Only what is written in the spec is read: a prop the component gained is not a fault of the spec, it is a spec that
// is behind, which is the same finding read from the other side and already belongs to the generator.
//
// Pure: nothing is read or written here.
import { noteFired } from './check-fires.mjs';

// The line a key or a value sits on in the spec's own text, so a finding can be opened where it is.
export const lineOfText = (text, needle) => { const i = String(text ?? '').indexOf(`"${needle}"`); return i < 0 ? null : String(text).slice(0, i).split('\n').length; };

// Every token name a spec's styles reference, each with the style key that names it. A style's value is a token when
// it is written as the format writes one: `{ $value: "{a.b.c}" }`, or the reference on its own.
export function tokensIn(doc) {
  const out = [];
  const walk = (node, at) => {
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      const where = at ? `${at}.${k}` : k;
      if (typeof v === 'string') { const m = /^\{([^}]+)\}$/.exec(v.trim()); if (m) out.push({ token: m[1], at: where }); }
      else walk(v, where);
    }
  };
  for (const [el, e] of Object.entries(doc?.elements ?? {})) walk(e?.styles, `elements.${el}.styles`);
  for (const v of doc?.variants ?? []) walk(v?.elements, 'variants');
  return out;
}

const optionsOf = (p) => (Array.isArray(p?.options) ? p.options : Array.isArray(p?.values) ? p.values : Array.isArray(p?.enum) ? p.enum : []);
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

export function specDrift(doc = {}, { contract = null, tokens = null, text = '' } = {}) {
  const out = [];
  const name = doc?.name ?? doc?.$name ?? null;
  const at = (needle) => lineOfText(text, needle);
  if (!contract) {
    return noteFired('spec-check.mjs', [{ kind: 'gone-component', what: name, where: name, line: at(name) ?? 1,
      says: `the spec is for ${name}, which the system has no component for any more` }], { kinds: ['gone-component'] });
  }
  // What the component takes now, by the key the spec would have written for it and by its own name alike: a spec
  // written before a prop was renamed in the code still names it the way it was.
  const now = new Map();
  for (const p of contract.props ?? []) { const n = String(p.name ?? ''); if (n) now.set(n.toLowerCase(), p); }
  for (const [key, p] of Object.entries(doc?.props ?? {})) {
    const has = now.get(String(key).toLowerCase()) ?? [...now.values()].find((x) => same(x.codeName ?? '', key));
    if (!has) {
      out.push({ kind: 'gone-prop', what: key, where: `props.${key}`, line: at(key) ?? 1,
        says: `the spec names the prop ${key}, which ${contract.name ?? 'the component'} does not take any more` });
      continue;
    }
    const theirs = optionsOf(has);
    if (!theirs.length) continue;
    for (const o of optionsOf(p)) {
      if (theirs.some((x) => same(x, o))) continue;
      out.push({ kind: 'gone-option', what: `${key}=${o}`, where: `props.${key}.options`, line: at(o) ?? at(key) ?? 1,
        says: `the spec says ${key} takes ${o}, which it does not any more (it takes ${theirs.join(', ')})` });
    }
  }
  if (tokens) for (const { token, at: where } of tokensIn(doc)) {
    // A spec writes a token as the format does (a.b.c); the system declares it its own way (a/b/c, --a-b-c).
    const spellings = [token, token.replace(/\./g, '/'), `--${token.replace(/\./g, '-')}`];
    if (spellings.some((s) => tokens.has(s))) continue;
    out.push({ kind: 'gone-token', what: token, where, line: at(`{${token}}`) ?? 1,
      says: `the spec styles ${where.split('.')[1] ?? 'a part'} with ${token}, which the system does not declare any more` });
  }
  return noteFired('spec-check.mjs', out);
}

// What a run says, once, with the count. Not a failure of the component: the spec is what is out of date.
export function specDriftLines(found = [], { most = 6 } = {}) {
  if (!found.length) return [];
  const one = (f) => `   • ${f.file ? `${f.file}:${f.line} ` : ''}${f.says}`;
  return ['', `📄 A SPEC THAT NO LONGER MATCHES ITS COMPONENT  ${found.length}:`,
    ...found.slice(0, most).map(one),
    ...(found.length > most ? [`   • and ${found.length - most} more`] : []),
    '   Write the specs again to put them in step with the system as it is now.'];
}
