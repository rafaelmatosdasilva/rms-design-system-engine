// prop-reach.mjs - whether a component's list of props is whole, and what it takes beyond its own file.
//
// A component rarely says everything it takes in its own file: its props type builds on another (a type of the project's,
// a library's, a button's attributes), or it hands on whatever else it is given to what it draws. Read from its file
// alone, `size` and `disabled` were mistakes. Each way out of the file is followed here as far as the project's own files
// go; what an HTML element takes is known (open-lists.mjs); and where the line leaves the project, its own TypeScript
// compiler is asked (compiler-props.mjs). With none, the list is said to be not complete, and why.
//
//   propReach(file, text, { name, api, ask }) → { props, list }
//     props  { name: fact } the component takes besides those of api, as textComponentApi gives a prop
//     list   { whole, why?, elements?, without?, names?, readBy? }   the contract's propList:
//            whole     no prop can be missing from the list. why: what may hold more, when one can
//            elements  the HTML elements whose attributes it takes too ('every' any one's, 'any' whichever it is told)
//            without   the attributes among those it does not take
//            names     what the component it hands the rest to takes
//            readBy    'compiler' when the project's TypeScript said the rest
//     ask    (file, text, name) → what the compiler says, or null (compiler-props.mjs propAsker)
// Vue, React, Angular and Web Components alike; a Svelte file's own way of taking the rest is read too.

import { extname, basename, dirname } from 'node:path';
import { norm, maskCode, listOf, typeAt, unionParts, fileAt, importedFrom, componentImported, textComponentApi, ownPartOf, apiReach, commentWords, extractProps, topKeys } from './component-source.mjs';
import { classKind } from './class-components.mjs';
import { codeHolds } from './prop-holds.mjs';
import { openOf, takesName } from './open-lists.mjs';
import { markValues, retiredValuesOf, retirementIn } from './retired-props.mjs';

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const DEEPEST = 8;

// ── A type, followed ──────────────────────────────────────────────────────────
// A shape: { props: Map(name → fact), elements, without, names, why, outside, stuck, handed } · why: what could not be read;
// outside: whether it is in a file outside the project's own, where only a compiler can follow; stuck: what no compiler
// can say either; handed: the outside components it hands the rest to.
const empty = () => ({ props: new Map(), elements: new Set(), without: new Set(), names: new Set(), why: null, outside: false, stuck: null, handed: new Set() });
const lost = (why, outside = true) => ({ ...empty(), why, outside, stuck: outside ? null : why });
function join(a, b) {
  for (const [n, e] of b.props) if (!a.props.has(n)) a.props.set(n, e);
  // An attribute one part leaves out and another gives back is taken.
  a.without = new Set([...a.without].filter((n) => !takesIn(b, n)).concat([...b.without].filter((n) => !takesIn(a, n))));
  for (const e of b.elements) a.elements.add(e);
  for (const n of b.names) a.names.add(n);
  if (b.why && !a.why) a.why = b.why;
  a.outside ||= b.outside;
  a.stuck ??= b.stuck;
  for (const h of b.handed) a.handed.add(h);
  return a;
}
const takesIn = (s, n) => s.props.has(n) || takesName({ elements: [...s.elements], without: [...s.without], names: [...s.names] }, n);

// The parts of a type or an argument list, split at its own level by one character.
function split(text, by) {
  if (by === '|') return unionParts(text);
  const out = []; let depth = 0, cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'" || c === '"' || c === '`') { const end = text.indexOf(c, i + 1); if (end < 0) { cur += text.slice(i); break; } cur += text.slice(i, end + 1); i = end; continue; }
    if ('<({['.includes(c)) depth++; else if (')}]'.includes(c) || (c === '>' && text[i - 1] !== '=')) depth--;
    if (c === by && !depth) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}
// From the bracket at `open` to its match: the text inside, and where it ends.
function within(text, open) {
  const close = { '(': ')', '{': '}', '<': '>', '[': ']' }[text[open]];
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "'" || c === '"' || c === '`') { const end = text.indexOf(c, i + 1); if (end < 0) break; i = end; continue; }
    if (c === text[open]) depth++;
    else if (c === close && !(c === '>' && text[i - 1] === '=') && --depth === 0) return { body: text.slice(open + 1, i), end: i };
  }
  return { body: text.slice(open + 1), end: text.length };
}

export function factOf(type, text, file) {
  const e = {}, t = String(type ?? '').replace(/\s+/g, ' ').trim(), list = listOf(t, text, file);
  const plain = /^(string|boolean|number)(?:\s*\|\s*(?:undefined|null))*$/.exec(t)?.[1];
  if (list?.length >= 2) { e.options = [...list]; if (openOf(list)) e.open = openOf(list); }
  else if (plain) e.type = plain;
  else if (/=>/.test(t)) e.type = 'function';
  else if (/\[\]$|^(?:Readonly)?Array</.test(t)) e.type = 'array';
  const holds = e.options ? null : codeHolds(t);
  if (holds) e.holds = holds;
  return e;
}
// The members a type's own braces hold.
function members(body, text, file) {
  const s = empty(), b = String(body), masked = maskCode(b);
  let i = 0;
  while (i < b.length) {
    const m = /\S/.exec(masked.slice(i));
    if (!m) break;
    const from = i, at = i + m.index;
    if (';,'.includes(b[at])) { i = at + 1; continue; }
    const key = /^(?:readonly\s+)?(?:(['"])([^'"]+)\1|([A-Za-z_$][\w$]*))\s*(\?)?\s*(:|\()/.exec(b.slice(at));
    if (!key) {
      if (b[at] === '[') s.why ??= s.stuck = 'its props type takes any name';
      const end = typeAt(masked, at).length;
      i = at + Math.max(1, end); continue;
    }
    const start = at + key[0].length, method = key[5] === '(', type = method ? '() => void' : typeAt(masked, start);
    const where = method ? within(masked, start - 1).end : start + masked.slice(start).indexOf(type) + type.length;
    const written = method ? type : b.slice(start, where).trim();
    const fact = { ...factOf(written, text, file), required: !key[4] };
    const said = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/|\/\/[^\n]*)\s*$/.exec(b.slice(from, at))?.[1];
    const words = said && commentWords(said); if (words) fact.description = words;
    const gone = said && retirementIn(said); if (gone) fact.retired = gone;
    const left = fact.options && retiredValuesOf(fact.options, { type: written, text, file }); if (left) fact.retiredValues = left;
    s.props.set(key[2] ?? key[3], fact);
    i = method ? where + 1 + typeAt(masked, where + 1).length : where;
    if (i <= at) i = at + 1;
  }
  return s;
}

const ELEMENT_OF = { anchor: 'a', img: 'img', ol: 'ol', colgroup: 'colgroup', col: 'col', html: 'every', '': 'every', all: 'any' };
// The element an attributes type is for: ButtonHTMLAttributes → button, HTMLAttributes → every one's.
export function elementOfType(name) {
  if (/^(?:SVG(?:Props|Attributes)|SvgProperties)$/.test(name)) return 'svg';
  if (/^(?:AriaAttributes|DOMAttributes|DataAttributes)$/.test(name)) return 'every';
  if (/^(?:HTMLProps|AllHTMLAttributes)$/.test(name)) return 'any';
  const m = /^([A-Z][a-zA-Z]*)?HTMLAttributes$/.exec(name);
  return m ? ELEMENT_OF[(m[1] ?? '').toLowerCase()] ?? m[1].toLowerCase() : null;
}
const onElement = (e) => { const s = empty(); s.elements.add(e); return s; };

function shape(expr, at) {
  const t = String(expr ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1').trim().replace(/^[|&]\s*/, '');
  if (!t || at.depth > DEEPEST) return empty();
  const deeper = (x, more = {}) => shape(x, { ...at, depth: at.depth + 1, ...more });
  for (const by of ['|', '&']) { const parts = split(t, by); if (parts.length > 1) return parts.filter((p) => !/^(?:undefined|null|never|unknown|object)$/.test(p)).map((p) => deeper(p)).reduce(join, empty()); }
  if (t[0] === '(') return deeper(within(t, 0).body);
  if (t[0] === '{') return /^\{\s*(?:readonly\s+)?\[\s*\w+\s+in\b/.test(t) ? lost('its props type is worked out from another', true) : members(within(t, 0).body, at.text, at.file);
  const named = /^(?:typeof\s+)?([A-Za-z_$][\w$.]*)\s*(<[\s\S]*>)?(\[[\s\S]*\])?$/.exec(t);
  if (!named) return lost('its props type is worked out from another', true);
  const full = named[1], name = full.split('.').pop(), args = named[2] ? split(within(named[2], 0).body, ',') : [];
  const own = declared(name, at.text);
  if (!own) {
    if (/^(?:Omit|DistributiveOmit|StrictOmit|Pick)$/.test(name) && args.length === 2) {
      const base = deeper(args[0]), said = listOf(args[1], at.text, at.file), out = !/Pick/.test(name);
      if (!said || openOf(said)) return out ? join(base, lost('its props type leaves out names not read', true)) : lost('its props type picks names not read', true);
      if (!out) { const s = empty(); for (const n of said) s.props.set(n, base.props.get(n) ?? {}); return s; }
      for (const n of said) { base.props.delete(n); base.names.delete(n); base.without.add(n); }
      return base;
    }
    if (/^(?:Partial|Required|Readonly|NonNullable|PropsWithChildren|PropsWithRef|PropsWithoutRef|Prettify|Simplify|Expand)$/.test(name) && args.length) {
      const s = deeper(args[0]);
      if (/^(?:Partial|Required)$/.test(name)) for (const [n, e] of s.props) s.props.set(n, { ...e, required: name === 'Required' });
      return s;
    }
    if (/^(?:RefAttributes|ClassAttributes|Attributes)$/.test(name)) return empty();
    const local = importedFrom(name, at.text, at.file);
    const element = local ? null : elementOfType(name);
    if (element) return onElement(element);
    if (name === 'IntrinsicElements' && named[3]) { const e = /['"]([\w-]+)['"]/.exec(named[3])?.[1]; return e ? onElement(e) : onElement('any'); }
    if (/^ComponentProps(?:WithRef|WithoutRef)?$/.test(name) && args.length) {
      const e = /^['"]([\w-]+)['"]$/.exec(args[0])?.[1]; if (e) return onElement(e);
      const of = /^typeof\s+([A-Z][\w$]*)$/.exec(args[0])?.[1];
      return of ? onto(of, at) : lost(`its props type takes in ${t.slice(0, 60)}`, true);
    }
    // The axes of the cva or tv call in the same file are read with the component's own props (shadcn.mjs).
    if (name === 'VariantProps' && /\b(?:cva|tv)\s*\(/.test(at.text)) return empty();
    if (local) return deeper(t, { text: local.text, file: local.file, depth: at.depth + 1 });
    for (const m of at.file ? at.text.matchAll(/export\s*(?:type\s*)?\*\s*from\s*['"](\.[^'"]*)['"]/g) : []) {
      const next = fileAt(m[1], at.file);
      if (next && !at.seen.has(`${next.file}#*${name}`)) { at.seen.add(`${next.file}#*${name}`); const got = deeper(t, { text: next.text, file: next.file }); if (!got.why || !got.missing) return got; }
    }
    // Under another name (import { TileBase as Base } from './base'), or a default import.
    const as = new RegExp(`(?:import|export)\\s*(?:type\\s*)?\\{[^}]*?\\b([A-Za-z_$][\\w$]*)\\s+as\\s+${esc(name)}\\b[^}]*\\}\\s*from\\s*['"](\\.[^'"]*)['"]`).exec(at.text), next = as && at.file && fileAt(as[2], at.file);
    if (next) return deeper(as[1], { text: next.text, file: next.file });
    const from = new RegExp(`import\\s*(?:type\\s*)?[^;'"]*\\b${esc(full.split('.')[0])}\\b[^;'"]*from\\s*['"]([^'"]+)['"]`).exec(at.text)?.[1];
    return { ...lost(from ? `it takes in ${name} from ${from}` : `its props type takes in ${name}, which is not written in its file`, true), missing: true };
  }
  if (named[3]) return lost('its props type is worked out from another', true);
  const key = `${at.file}#${name}`;
  if (at.seen.has(key)) return empty();
  const here = { ...at, seen: new Set([...at.seen, key]), depth: at.depth + 1 };
  if (own.alias) return shape(own.alias, here);
  return own.extends.map((x) => shape(x, here)).reduce(join, members(own.body, at.text, at.file));
}
// A type a text declares: { alias } its expression, or { body, extends } an interface's (each of its parts, when several).
function declared(name, text) {
  const masked = maskCode(text);
  const alias = new RegExp(`\\btype\\s+${esc(name)}\\s*(<)?`).exec(masked);
  if (alias) {
    let i = alias.index + alias[0].length;
    if (alias[1]) i = within(masked, i - 1).end + 1;
    const eq = /^\s*=/.exec(masked.slice(i));
    if (eq) { const start = i + eq[0].length, type = typeAt(masked, start), lead = masked.slice(start).indexOf(type); return { alias: text.slice(start + lead, start + lead + type.length) }; }
  }
  const out = { body: '', extends: [] };
  let any = false;
  for (const m of masked.matchAll(new RegExp(`\\binterface\\s+${esc(name)}(?![\\w$])`, 'g'))) {
    let i = m.index + m[0].length;
    const generic = /^\s*</.exec(masked.slice(i)); if (generic) i = within(masked, i + generic[0].length - 1).end + 1;
    // Its { is the first at its own level: one inside what it extends (Base<{ a: 1 }>) is not.
    let depth = 0, open = i; for (; open < masked.length; open++) { const c = masked[open]; if (c === '<') depth++; else if (c === '>') depth--; else if (c === '{' && !depth) break; }
    const head = /^\s*extends\s+([\s\S]+)$/.exec(text.slice(i, open)); if (head) out.extends.push(...split(head[1], ','));
    const { end } = within(masked, open);
    out.body += `${text.slice(open + 1, end)}\n`; any = true;
  }
  return any ? out : null;
}

// ── Where the rest goes ───────────────────────────────────────────────────────
// What a component of this name takes, for one that hands it what it is given.
function onto(tag, at) {
  if (at.depth > DEEPEST) return empty();
  const home = at.file ? componentImported(tag, at.text, at.file) : null;
  const same = !home && new RegExp(`\\b(?:function|class|const|let|var)\\s+${esc(tag)}\\b`).test(maskCode(at.text));
  if (!home && !same) {
    const from = new RegExp(`import\\s*[^;'"]*\\b${esc(tag.split('.')[0])}\\b[^;'"]*from\\s*['"]([^'"]+)['"]`).exec(at.text)?.[1];
    return { ...lost(`it hands what it is given to ${tag}${from ? ` from ${from}` : ''}`, true), handed: new Set([at.depth ? '' : tag]) };
  }
  const file = home?.file ?? at.file, name = home?.name ?? tag, key = `${file}#<${name}>`;
  if (at.seen.has(key)) return empty();
  const text = ownPartOf(home?.text ?? at.text, name), s = empty();
  let props;
  try { props = Object.keys(textComponentApi(file, text).props); } catch { return lost(`it hands what it is given to ${tag}, which could not be read`, false); }
  const more = reachOf(file, text, name, { ...at, seen: new Set([...at.seen, key]), depth: at.depth + 1 });
  for (const n of [...props, ...more.props.keys(), ...more.names]) s.names.add(n);
  return { ...s, elements: more.elements, without: more.without, why: more.why, outside: more.outside, stuck: more.stuck, handed: more.handed };
}
// The elements a name stands for when it is chosen as it runs (const Tag = href ? 'a' : 'button', as: Tag = 'button').
function chosen(name, code) {
  const given = new RegExp(`(?:[,{]\\s*(?:as|component|tag)\\s*:\\s*${esc(name)}|[,{]\\s*${esc(name)})\\s*=\\s*['"]([a-z][\\w-]*)['"]`).exec(code)?.[1];
  const said = new RegExp(`\\b(?:const|let|var)\\s+${esc(name)}\\b[^=\\n]*=(?!=)([^;\\n]*(?:\\n\\s*[?:|&][^;\\n]*)*)`).exec(code)?.[1];
  const tags = given ? [given] : [...(said ?? '').matchAll(/['"]([a-z][a-z0-9]*)['"]/g)].map((m) => m[1]).filter((x) => new RegExp(`(?:[?:|&(]|^)\\s*['"]${x}['"]`).test(said.trim()));
  if (!given && !tags.length) return null;
  const s = empty(); for (const t of tags) s.elements.add(t);
  if (given || /\bas\b|\bprops\b/.test(said ?? '')) s.why = s.stuck = 'the element it draws is the one it is told to';
  return s;
}
// Each tag these names are spread on (<button {...rest}>, <Panel {...props} />), or null when they go nowhere readable.
function spreadOn(names, code, at) {
  const found = [], masked = maskCode(code);
  for (const n of names) for (const m of masked.matchAll(new RegExp(`\\{\\s*\\.\\.\\.\\s*\\(?\\s*${esc(n)}\\b[^{}]*\\}`, 'g'))) {
    let depth = 0, i = m.index - 1;
    for (; i >= 0; i--) { const c = masked[i]; if (c === '}') depth++; else if (c === '{') { if (!depth) break; depth--; } else if (!depth && c === '>' && masked[i - 1] !== '=') break; else if (!depth && c === '<' && /[A-Za-z]/.test(masked[i + 1])) break; }
    const tag = masked[i] === '<' ? /^<([A-Za-z][\w$.-]*)/.exec(masked.slice(i))?.[1] : null;
    if (!tag) continue;
    found.push(/^[a-z]/.test(tag) ? onElement(tag) : chosen(tag, code) ?? onto(tag, at));
  }
  return found.length ? found.reduce(join, empty()) : null;
}

// ── Each framework ────────────────────────────────────────────────────────────
// The type a React component's props are written with, as its own declaration gives it; else the type named for it.
function reactType(code, name) {
  const masked = maskCode(code), names = [...masked.matchAll(/\b(?:function|const|let|var)\s+([A-Z][\w$]*)/g)];
  const me = names.find((m) => norm(m[1]) === norm(name)) ?? (names.length === 1 ? names[0] : null);
  let param = null;
  if (me) {
    let i = me.index + me[0].length;
    const typed = /^\s*:\s*(?:React\.)?(?:FC|FunctionComponent|VFC|ComponentType)\s*</.exec(masked.slice(i));
    if (typed) return { type: within(code, i + typed[0].length - 1).body };
    const eq = /^[^=(\n]*=\s*/.exec(masked.slice(i)); if (/^(?:const|let|var)/.test(me[0])) { if (!eq) return {}; i += eq[0].length; }
    for (let guard = 0; guard < 8; guard++) {
      const s = masked.slice(i), fn = /^\s*(?:async\s+)?function\b\s*[\w$]*\s*/.exec(s);
      if (fn) { i += fn[0].length; const g = /^\s*</.exec(masked.slice(i)); if (g) i = within(masked, i + g[0].length - 1).end + 1; }
      const wrap = !fn && /^\s*([A-Za-z_$][\w$.]*)\s*(?=[<(])/.exec(s);
      if (wrap) {
        i += wrap[0].length;
        if (masked[i] === '<') { const g = within(code, i), args = split(g.body, ','); if (/forwardRef$/.test(wrap[1]) && args.length > 1) return { type: args[1] }; if (/memo$/.test(wrap[1]) && args.length) return { type: args[0] }; i = g.end + 1; }
        if (masked[i] !== '(') break;
        i++; continue;
      }
      const g = /^\s*</.exec(masked.slice(i)); if (g) i = within(masked, i + g[0].length - 1).end + 1;
      const open = /^\s*\(/.exec(masked.slice(i)); if (!open) break;
      const at = i + open[0].length - 1, all = within(masked, at), first = split(all.body, ',')[0] ?? '', lead = at + 1 + all.body.indexOf(first);
      param = code.slice(lead, lead + first.length);
      break;
    }
    if (param != null) {
      const p = maskCode(param), end = /^\s*\{/.test(p) ? within(p, p.indexOf('{')).end + 1 : /^\s*[\w$]+/.exec(p)?.[0].length ?? 0;
      const type = /^\s*:\s*([\s\S]+)$/.exec(param.slice(end))?.[1];
      if (type) return { type, param };
    }
  }
  const types = [...masked.matchAll(/\b(?:interface|type)\s+([\w$]*Props)\b/g)].map((m) => m[1]);
  const type = types.find((t) => norm(t) === `${norm(name)}props`) ?? (types.length === 1 ? types[0] : null);
  return { ...(type ? { type } : {}), param };
}
const restOf = (param) => { const m = /^\s*(?:\{[\s\S]*?\.\.\.\s*([A-Za-z_$][\w$]*)\s*,?\s*\}|([A-Za-z_$][\w$]*))/.exec(param ?? ''); return m ? m[1] ?? m[2] : null; };
function reactReach(code, name, at) {
  const { type, param } = reactType(code, name);
  if (type) return shape(type, at);
  if (param == null) return extractProps('x.jsx', code).size ? empty() : lost('no props could be read in it', true);
  // No type: what it takes apart is its own, and the rest goes where it is spread.
  let rest = restOf(param);
  if (!rest) return empty();
  const taken = new RegExp(`\\{([^{}]*)\\.\\.\\.\\s*([\\w$]+)\\s*,?\\s*\\}\\s*=\\s*${esc(rest)}\\b`).exec(code), names = [rest, ...(taken ? [taken[2]] : [])];
  const on = spreadOn(names, code, at);
  if (on) return on;
  return /^\s*\{/.test(param) || new RegExp(`\\.\\.\\.\\s*${esc(rest)}\\b|[(,]\\s*${esc(rest)}\\s*[,)]`).test(code.slice(code.indexOf(param) + param.length)) ? lost('it passes on what it is given', true) : empty();
}

function vueReach(file, text, at) {
  const scripts = [...text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)], code = scripts.map((m) => m[2]).join('\n'), masked = maskCode(code);
  const here = { ...at, text: code, file };
  let s = empty();
  const generic = /\bdefineProps\s*</.exec(masked);
  if (generic) s = shape(within(code, generic.index + generic[0].length - 1).body, here);
  else {
    const why = apiReach(file, text).unread.props;
    // Objects it takes in by name (...sizeProps): read here or in the project's file they come from.
    const spread = [...masked.matchAll(/(?:defineProps\s*\(|[^.\w]props\s*:)\s*(\{|[A-Za-z_$][\w$]*)/g)];
    const names = spread.flatMap((m) => { const open = m.index + m[0].length - m[1].length; return m[1] === '{' ? split(within(masked, open).body, ',').map((x) => /^\.\.\.\s*([A-Za-z_$][\w$]*)$/.exec(x)?.[1] ?? (/^\.\.\./.test(x) ? '?' : null)).filter(Boolean) : [m[1]]; });
    if (names.length && !/mixin|another component|script is/.test(why ?? '')) for (const n of names) s = join(s, objectKeys(n, here));
    else if (why) s = lost(why, false);
  }
  // Whatever is no prop of its own falls to its root, or to where $attrs is written.
  const from = text.search(/<template\b/i), to = text.lastIndexOf('</template>');
  const tpl = from >= 0 && to > from ? text.slice(text.indexOf('>', from) + 1, to).replace(/<!--[\s\S]*?(?:-->|$)/g, ' ') : '';
  const TAG = /<([A-Za-z][\w.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  const tags = [...tpl.matchAll(TAG)], told = tags.filter((m) => /\sv-bind\s*=\s*["'][^"']*\$?attrs\b/.test(m[2]));
  const first = tags.find((m) => !/^template$/i.test(m[1]) || !/\sv-(?:if|else)/.test(m[2]));
  const roots = told.length ? told : /\binheritAttrs\s*:\s*false/.test(masked) || !first ? [] : [first, ...branches(tpl, first)];
  for (const m of roots) s = join(s, vueTag(m, here));
  return s;
}
// The root's other branches (v-else-if, v-else), one of which it draws instead.
const branches = (tpl, first) => (/\sv-if\s*=/.test(first[2]) ? [...tpl.matchAll(/^[ \t]{0,4}<([A-Za-z][\w.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*\sv-else(?:-if)?\b(?:"[^"]*"|'[^']*'|[^>"'])*)>/gm)] : []);
const SETTLED = /^(?:transition|transitiongroup|keepalive|suspense|teleport|slot|template)$/i;
function vueTag([, tag, attrs], at) {
  if (SETTLED.test(tag.replace(/-/g, ''))) return empty();
  if (tag === 'component') {
    const is = /\s:is\s*=\s*"([^"]*)"/.exec(attrs)?.[1] ?? '', tags = [...is.matchAll(/'([a-z][\w]*)'/g)].map((m) => m[1]);
    if (tags.length && !/\|\||\?\?/.test(is)) { const s = empty(); for (const t of tags) s.elements.add(t); return s; }
    const named = /^[\w$]+$/.test(is) ? chosen(is, at.text) ?? computedTags(is, at.text) : null;
    return named ?? join(onElement('any'), lost('the element it draws is the one it is told to', false));
  }
  const pascal = tag.replace(/(?:^|-)(\w)/g, (_, c) => c.toUpperCase());
  const known = /[A-Z-]/.test(tag) || new RegExp(`import\\s+${pascal}\\b`).test(at.text);
  return known ? onto(pascal, at) : onElement(tag);
}
function computedTags(name, code) {
  const body = new RegExp(`\\b${esc(name)}\\s*=\\s*computed\\s*(?:<[^>]*>)?\\(([\\s\\S]{0,300}?)\\)\\s*;?\\n`).exec(code)?.[1];
  const tags = body ? [...body.matchAll(/(?:[?:]|return|=>)\s*\(?\s*'([a-z][a-z0-9]*)'/g)].map((m) => m[1]) : [];
  if (!tags.length || /\bprops\.(?:as|tag|is)\b/.test(body)) return null;
  const s = empty(); for (const t of tags) s.elements.add(t); return s;
}
// The keys of a props object by its name: here, or in the project's file it is brought in from.
function objectKeys(name, at) {
  if (name !== '?') for (const home of [{ text: at.text, file: at.file }, importedFrom(name, at.text, at.file)]) {
    const d = home && new RegExp(`\\b(?:const|let|var)\\s+${esc(name)}\\b[^=\\n]*=\\s*(?:[\\w$.]+\\(\\s*)?\\{`).exec(maskCode(home.text));
    if (!d) continue;
    const open = d.index + d[0].length - 1, s = empty(), body = within(maskCode(home.text), open).body;
    for (const k of topKeys(home.text, open)) s.props.set(k, {});
    for (const x of split(body, ',')) { const n = /^\.\.\.\s*([A-Za-z_$][\w$]*)$/.exec(x)?.[1]; if (n && at.depth < DEEPEST) join(s, objectKeys(n, { ...at, ...home, depth: at.depth + 1 })); else if (/^\.\.\./.test(x)) join(s, lost('its props take in others by name', true)); }
    return s;
  }
  return lost(name === '?' ? 'its props take in others by name' : `its props take in ${name}, which is written in another place`, true);
}

function classReach(file, text) {
  const masked = maskCode(text), angular = classKind(file, text) === 'angular';
  let why = apiReach(file, text).unread.props, s = empty();
  // What it takes in by name is in the reading of the class it stands on when that is the class's own list.
  if (/take in others by name/.test(why ?? '')) { const list = /static\s+(?:get\s+)?properties\b[\s\S]*?\n\s*\}/.exec(masked)?.[0] ?? ''; why = [...list.matchAll(/\.\.\.\s*([\w$.]+)/g)].every((m) => /\.properties$/.test(m[1])) ? null : why; if (why) return lost(why, false); }
  // Angular's host directives add only the inputs named beside each: inputs: ['size', 'color: tone'].
  if (/host directives/.test(why ?? '')) why = null;
  const hosts = angular ? /\bhostDirectives\s*:\s*/.exec(masked) : null;
  if (hosts) {
    const open = hosts.index + hosts[0].length, all = masked[open] === '[' ? split(within(text, open).body, ',') : ['?'];
    for (const x of all) {
      const inputs = /\binputs\s*:\s*(\[[^\]]*\])?/.exec(x);
      if (!/^(?:\{[\s\S]*\bdirective\s*:|[A-Z][\w$]*$)/.test(x) || (inputs && !inputs[1])) join(s, lost('its host directives add inputs of their own', false));
      else for (const m of (inputs?.[1] ?? '').matchAll(/(['"`])([^'"`]+)\1/g)) s.props.set(m[2].split(':').pop().trim(), {});
    }
  }
  if (why) join(s, lost(why, true));
  // An Angular component that is an attribute of a real element (button[acmeButton]) takes what the element does.
  const host = /\bselector\s*:\s*['"`]([^'"`]+)/.exec(text)?.[1];
  if (angular && host) for (const x of host.split(',')) { const e = /^\s*([a-z][a-z0-9]*)\s*[[.]/.exec(x)?.[1]; if (e) s.elements.add(e); }
  return s;
}

function reachOf(file, text, name, at) {
  const ext = extname(String(file)).toLowerCase();
  if (classKind(file, text)) return classReach(file, text);
  if (ext === '.vue') return vueReach(file, text, at);
  if (ext === '.svelte') {
    const code = [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]).join('\n');
    const typed = /\}\s*:\s*([^=]+)=\s*\$props\s*\(/.exec(code)?.[1], rest = /\.\.\.\s*([\w$]+)\s*\}\s*(?::[^=]*)?=\s*\$props/.exec(code)?.[1];
    if (typed) return shape(typed, { ...at, text: code });
    const names = [...(rest ? [rest] : []), ...(/\$\$(?:rest)?[pP]rops/.test(text) ? ['$$restProps', '$$props'] : [])];
    return names.length ? spreadOn(names, text, at) ?? lost('it passes on what it is given', false) : empty();
  }
  return /^\.[mc]?[jt]sx?$/.test(ext) ? reactReach(text, name, { ...at, text, file }) : lost('it is not a file read this far', false);
}

export function propReach(file, text, { name = basename(String(file)).replace(/\.[^.]+$/, ''), api = null, ask = null } = {}) {
  let s;
  try { s = reachOf(file, String(text), /^index$/i.test(name) ? basename(dirname(file)) : name, { text: String(text), file, depth: 0, seen: new Set() }); } catch { s = lost('its props type could not be followed', true); }
  let readBy = null;
  const own = new Map(Object.keys(api?.props ?? {}).map((n) => [norm(n), n]));
  const unread = Object.values(api?.props ?? {}).some((e) => e.open?.includes('unread'));
  if (ask && ((s.why && s.outside) || unread)) {
    let got = null; try { got = ask(file, String(text), name, { handed: [...s.handed] }); } catch { /* the compiler could not: what was read stands */ }
    if (got) {
      const why = got.why ?? s.stuck;
      if (s.why && !why) { readBy = 'compiler'; s.why = null; } else if (s.why) s.why = why;
      for (const n of got.names ?? []) s.names.add(n);
      if (s.why == null && readBy && !/\.vue$/.test(file)) { s.elements = new Set([...s.elements, ...got.elements]); s.without = new Set(got.without); }
      else for (const e of got.elements) s.elements.add(e);
      for (const [n, e] of got.props) { const had = s.props.get(n); if (!had || !Object.keys(had).length || had.open?.includes('unread')) s.props.set(n, e); }
    }
  }
  const props = {};
  for (const [n, e] of s.props) {
    const k = own.get(norm(n));
    if (!k) { if (!/^(?:children|key|ref)$/.test(n)) props[n] = e; }
    else if (api.props[k].open?.includes('unread') && e.options && !e.open?.includes('unread')) props[k] = e;   // the rest of its list, read
  }
  const taken = new Set([...own.keys(), ...Object.keys(props).map(norm)]), names = [...s.names].filter((n) => !taken.has(norm(n)));
  const without = [...s.without].filter((n) => !taken.has(norm(n)) && takesName({ elements: [...s.elements] }, n));
  return { props, list: { whole: !s.why, ...(s.why ? { why: s.why } : {}), ...(s.elements.size ? { elements: [...s.elements] } : {}), ...(without.length ? { without } : {}), ...(names.length ? { names } : {}), ...(readBy ? { readBy } : {}) } };
}

// What a reading of one component's file gives, with what its props type and what it draws add. ask: propAsker()'s.
export function wholeApi(file, text, api, { name, ask = null } = {}) {
  const { props, list } = propReach(file, text, { name, api, ask });
  const all = { ...api.props };
  for (const [n, e] of Object.entries(props)) {
    if (!all[n]) { all[n] = e; continue; }
    const { open: _, ...had } = all[n];
    all[n] = { ...had, options: e.options, ...(e.open ? { open: e.open } : {}), ...(e.retired && !had.retired ? { retired: e.retired } : {}), ...(e.retiredValues ? { retiredValues: e.retiredValues } : {}) };
  }
  return { ...api, props: markValues(all, { text, file }), propList: list };
}
