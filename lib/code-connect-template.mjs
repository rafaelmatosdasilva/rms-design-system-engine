// code-connect-template.mjs - the template form of a Code Connect file read as the code it is, not by patterns: each
// variable a Figma property is read into (figma.selectedInstance.getEnum('size', { s: 's' })), and what the example
// (figma.html`<tile-one …>`) does with it, each ${…} evaluated for every branch it can take.
//
//   readTemplateForm(src) → { tag, props: [{ figma, code, kind, role, negated?, equals?, values?, slot? }] }
//
// A property either fills an attribute (role value: caption="${caption}", or a bare `disabled` given when it is true) or
// decides whether an attribute is written at all (role condition: ${revealCaption ? `caption="${caption}"` : ''} makes
// revealCaption the condition of caption; ${!revealCaption ? `icon="${icon}"` : ''} the condition of icon, negated). A comparison
// of a property with a value (${type === 'card' ? 'outlined' : ''}) is a condition with `equals`. A property compared
// with itself only to leave out its default (${size !== 'm' ? `size="${size}"` : ''}) is just its value. An attribute of
// another component inside the example belongs to that component, never to this one. What is written between the
// component's tags fills a slot (role value, slot: true): its default slot ('default'), or the one an element names
// (<span slot="icon">${icon}</span>, <template #icon>); a property that decides whether it is written decides that slot.
// Content inside another component it holds is that component's. A Figma slot property (getSlot) is read like any
// other; a swapped instance written as it renders (icon?.executeTemplate().example) is that instance's own value; a
// nested figma.html`…` is part of the example; React's figma.helpers.react.renderProp('icon', x) and icon={x} fill
// icon, and renderChildren(x) the content. A property used only inside an
// expression the reader cannot follow (a call, an array joined) has code null: it is not one Figma property.
// No dependency: a tokenizer and a small expression parser for what these templates use.

// ── Reading the source: template literals with ${…} inside them, nested to any depth ─────────────────────────────────
// From just after an opening backtick → { parts: [{ text } | { expr }], end } (end: just after the closing backtick).
function scanTemplate(src, i) {
  const parts = []; let text = '';
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { text += src[i + 1] ?? ''; i += 2; continue; }
    if (c === '`') { parts.push({ text }); return { parts, end: i + 1 }; }
    if (c === '$' && src[i + 1] === '{') {
      parts.push({ text }); text = '';
      const { expr, end } = scanExpr(src, i + 2);
      parts.push({ expr }); i = end; continue;
    }
    text += c; i++;
  }
  parts.push({ text }); return { parts, end: i };
}
// From just after ${ → { expr (its source), end (just after the matching }) }, strings and templates inside skipped.
function scanExpr(src, i) {
  const start = i; let depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\'' || c === '"') { i = skipString(src, i); continue; }
    if (c === '`') { i = scanTemplate(src, i + 1).end; continue; }
    if (c === '{') depth++;
    else if (c === '}') { if (!depth) return { expr: src.slice(start, i), end: i + 1 }; depth--; }
    i++;
  }
  return { expr: src.slice(start), end: i };
}
function skipString(src, i) {
  const q = src[i]; i++;
  while (i < src.length && src[i] !== q) i += src[i] === '\\' ? 2 : 1;
  return i + 1;
}

// ── Expressions: tokens, then a small precedence parser ─────────────────────────────────────────────────────────────
function tokenize(src) {
  const out = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? src.length : j + 2; continue; }
    if (c === '\'' || c === '"') { const end = skipString(src, i); out.push({ t: 'str', v: src.slice(i + 1, end - 1).replace(/\\(.)/g, '$1') }); i = end; continue; }
    if (c === '`') { const { parts, end } = scanTemplate(src, i + 1); out.push({ t: 'tpl', parts }); i = end; continue; }
    const id = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
    if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
    const num = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (num) { out.push({ t: 'num', v: num[0] }); i += num[0].length; continue; }
    const op = /^(===|!==|==|!=|&&|\|\||\?\?|\?\.|<=|>=|=>|\.\.\.|[?:!().,[\]{}+\-*/<>=%])/.exec(src.slice(i));
    if (op) { out.push({ t: 'op', v: op[0] }); i += op[0].length; continue; }
    i++;
  }
  return out;
}
// → a node: { k: 'str'|'tpl'|'id'|'cond'|'and'|'or'|'not'|'cmp'|'opaque', … }. What it does not model (calls, members,
// arithmetic, arrays, objects, arrow functions) becomes `opaque` with the identifiers it uses, so nothing is guessed.
function parse(tokens) {
  let p = 0;
  const peek = (v) => tokens[p]?.t === 'op' && tokens[p].v === v;
  const ternary = () => {
    const test = or();
    if (peek('?')) { p++; const yes = ternary(); if (peek(':')) p++; const no = ternary(); return { k: 'cond', test, yes, no }; }
    return test;
  };
  const or = () => { let l = and(); while (peek('||') || peek('??')) { p++; l = { k: 'or', l, r: and() }; } return l; };
  const and = () => { let l = cmp(); while (peek('&&')) { p++; l = { k: 'and', l, r: cmp() }; } return l; };
  const cmp = () => {
    let l = unary();
    while (['===', '!==', '==', '!=', '<', '>', '<=', '>='].some(peek)) { const op = tokens[p++].v; l = { k: 'cmp', op, l, r: unary() }; }
    return l;
  };
  const unary = () => { if (peek('!')) { p++; return { k: 'not', e: unary() }; } return postfix(); };
  const at = (k, ...vals) => vals.every((v, j) => { const tk = tokens[p + k + j]; return v === 'tpl' ? tk?.t === 'tpl' : v === 'str' ? tk?.t === 'str' : v instanceof RegExp ? tk && v.test(tk.v) : tk?.v === v; });
  const postfix = () => {
    let e = primary();
    // Code Connect's own forms, read as what they write: figma.html`…` (or code, tsx, vue) nested in the example is a
    // part of it; figma.helpers.react.renderProp('icon', x) writes icon={x}; x?.executeTemplate().example is what the
    // instance x renders, so x's own value.
    if (e.k === 'id' && e.v === 'figma' && at(0, '.', /^(html|code|tsx|vue)$/, 'tpl')) { p += 2; e = primary(); }
    else if (e.k === 'id' && e.v === 'figma' && at(0, '.', 'helpers', '.', 'react', '.', 'renderProp', '(', 'str', ',')) {
      p += 7; const name = tokens[p].v; p += 2;
      const value = quoted(ternary()); if (peek(')')) p++;
      e = { k: 'tpl', parts: [{ text: ` ${name}={` }, { expr: value }, { text: '}' }] };
    } else if (e.k === 'id' && e.v === 'figma' && at(0, '.', 'helpers', '.', 'react', '.', 'renderChildren', '(')) {
      p += 7; e = ternary(); if (peek(')')) p++;   // renderChildren(x): x, written between the tags
    }
    if (e.k === 'id' && (at(0, '?.', 'executeTemplate', '(', ')', '.', 'example') || at(0, '.', 'executeTemplate', '(', ')', '.', 'example'))) p += 6;
    // [a, b ? `x` : ''].filter(Boolean).join(', '): a list written as one text, each item on its own.
    if (e.k === 'arr') {
      while (peek('.') && tokens[p + 1]?.v === 'filter') { p += 2; if (peek('(')) { p++; collectUntil(')'); } }
      if (peek('.') && tokens[p + 1]?.v === 'join') { p += 2; if (peek('(')) { p++; collectUntil(')'); } e = { k: 'join', items: e.items }; }
      else e = { k: 'opaque', ids: e.items.flatMap(idsOf) };
    }
    // a member, an index or a call: what it reads is kept, what it does is not followed.
    while (peek('.') || peek('?.') || peek('(') || peek('[')) {
      const ids = idsOf(e);
      if (peek('.') || peek('?.')) { p++; if (tokens[p]?.t === 'id') p++; }
      else { const close = peek('(') ? ')' : ']'; p++; ids.push(...collectUntil(close)); }
      e = { k: 'opaque', ids };
    }
    if (peek('=>')) { p++; const body = ternary(); e = { k: 'opaque', ids: [...idsOf(e), ...idsOf(body)] }; }
    while (['+', '-', '*', '/', '%'].some(peek)) { p++; e = { k: 'opaque', ids: [...idsOf(e), ...idsOf(unary())] }; }
    return e;
  };
  const collectUntil = (close) => {
    const ids = []; let depth = 0;
    while (p < tokens.length) {
      const tk = tokens[p];
      if (tk.t === 'op' && (tk.v === '(' || tk.v === '[' || tk.v === '{')) depth++;
      if (tk.t === 'op' && (tk.v === ')' || tk.v === ']' || tk.v === '}')) { if (!depth && tk.v === close) { p++; return ids; } depth--; }
      if (tk.t === 'id') ids.push(tk.v);
      if (tk.t === 'tpl') for (const part of tk.parts) if (part.expr != null) ids.push(...tokenize(part.expr).filter((x) => x.t === 'id').map((x) => x.v));
      p++;
    }
    return ids;
  };
  // A text written between quotes keeps them in the attribute it fills (open ? 'Close' : 'Open'), so it is told from code.
  const quoted = (n) => (n.k === 'cond' ? { ...n, yes: quoted(n.yes), no: quoted(n.no) } : n.k === 'str' && n.words && n.v ? { ...n, v: `"${n.v}"` } : n.k === 'id' ? { k: 'said', e: n } : n);
  const primary = () => {
    const tk = tokens[p++];
    if (!tk) return { k: 'str', v: '' };
    if (tk.t === 'str') return { k: 'str', v: tk.v, words: true };
    if (tk.t === 'num') return { k: 'str', v: tk.v };
    if (tk.t === 'tpl') return { k: 'tpl', parts: tk.parts.map((x) => (x.expr != null ? { expr: parseExpr(x.expr) } : x)) };
    if (tk.t === 'id') return ['true', 'false', 'null', 'undefined'].includes(tk.v) ? { k: 'str', v: tk.v === 'true' ? 'true' : '' } : { k: 'id', v: tk.v };
    if (tk.t === 'op' && tk.v === '(') { const e = ternary(); if (peek(')')) p++; return e; }
    if (tk.t === 'op' && tk.v === '[') {
      const items = [];
      while (p < tokens.length && !peek(']')) { const at = p; items.push(ternary()); if (peek(',')) p++; else if (p === at) p++; else if (!peek(']')) return { k: 'opaque', ids: [...items.flatMap(idsOf), ...collectUntil(']')] }; }
      if (peek(']')) p++;
      return { k: 'arr', items };
    }
    if (tk.t === 'op' && tk.v === '{') return { k: 'opaque', ids: collectUntil('}') };
    return { k: 'str', v: '' };
  };
  return ternary();
}
const parseExpr = (src) => parse(tokenize(src));
function idsOf(n) {
  if (!n) return [];
  switch (n.k) {
    case 'id': return [n.v];
    case 'opaque': return [...n.ids];
    case 'tpl': return n.parts.flatMap((x) => (x.expr ? idsOf(x.expr) : []));
    case 'cond': return [...idsOf(n.test), ...idsOf(n.yes), ...idsOf(n.no)];
    case 'and': case 'or': return [...idsOf(n.l), ...idsOf(n.r)];
    case 'not': case 'said': return idsOf(n.e);
    case 'arr': case 'join': return n.items.flatMap(idsOf);
    case 'cmp': return [...idsOf(n.l), ...idsOf(n.r)];
    default: return [];
  }
}

// ── Branches: every text an expression can give, each with the conditions it holds under ────────────────────────────
// A text keeps a mark where a property's own value goes: \u0001name\u0002. Conditions: [{ v, negated?, equals? }].
const MARK = (v) => `\u0001${v}\u0002`;
const MAX_BRANCHES = 64;
// A local is read as what it holds (const hasBox = type === 'selectable', then ${hasBox ? … : ''}).
function conditionsOf(n, vars, negated = false, locals = null, seen = new Set()) {
  if (!n) return [];
  const again = (x, neg = negated) => conditionsOf(x, vars, neg, locals, seen);
  if (n.k === 'id' && vars.has(n.v)) return [{ v: n.v, negated }];
  if (n.k === 'id' && locals?.has(n.v) && !seen.has(n.v)) { seen.add(n.v); return again(locals.get(n.v)); }
  if (n.k === 'not') return again(n.e, !negated);
  if (n.k === 'and' && !negated) return [...again(n.l), ...again(n.r)];
  if (n.k === 'cmp') {
    const side = n.l.k === 'id' && vars.has(n.l.v) ? n.l : n.r.k === 'id' && vars.has(n.r.v) ? n.r : null;
    const other = side === n.l ? n.r : n.l;
    if (side && other.k === 'str') {
      const differs = n.op === '!==' || n.op === '!=';
      return [{ v: side.v, equals: other.v, negated: differs !== negated }];
    }
  }
  // Anything else (an or, a negated and): each property it reads is a condition, its direction unknown.
  const ids = (x, sn = new Set()) => idsOf(x).flatMap((id) => (vars.has(id) ? [id] : locals?.has(id) && !sn.has(id) ? (sn.add(id), ids(locals.get(id), sn)) : []));
  return [...new Set(ids(n))].map((v) => ({ v, unclear: true }));
}
function branches(n, vars, locals, seen = new Set()) {
  if (!n) return [{ text: '', conds: [] }];
  switch (n.k) {
    case 'str': return [{ text: n.v, conds: [], ...(n.words ? { words: true } : {}) }];
    // A variable worked out above (const layout = wide ? 'row' : undefined): the words it holds, told from code the same way.
    case 'said': return branches(n.e, vars, locals, seen).map((b) => (b.words && b.text ? { ...b, text: `"${b.text}"` } : b));
    case 'id': {
      if (vars.has(n.v)) return [{ text: MARK(n.v), conds: [] }];
      if (locals.has(n.v) && !seen.has(n.v)) return branches(locals.get(n.v), vars, locals, new Set([...seen, n.v]));
      return [{ text: '', conds: [] }];
    }
    case 'tpl': {
      let acc = [{ text: '', conds: [] }];
      for (const part of n.parts) {
        const next = part.expr ? branches(part.expr, vars, locals, seen) : [{ text: part.text, conds: [] }];
        const joined = [];
        for (const a of acc) for (const b of next) joined.push({ text: a.text + b.text, conds: [...a.conds, ...b.conds] });
        acc = joined.length > MAX_BRANCHES ? joined.slice(0, MAX_BRANCHES) : joined;
      }
      return acc;
    }
    case 'cond': {
      const yes = branches(n.yes, vars, locals, seen).map((b) => ({ ...b, conds: [...conditionsOf(n.test, vars, false, locals), ...b.conds] }));
      const no = branches(n.no, vars, locals, seen).map((b) => ({ ...b, conds: [...conditionsOf(n.test, vars, true, locals), ...b.conds] }));
      return [...yes, ...no];
    }
    case 'and': return [...branches(n.r, vars, locals, seen).map((b) => ({ ...b, conds: [...conditionsOf(n.l, vars, false, locals), ...b.conds] })), { text: '', conds: [] }];
    case 'or': return [...branches(n.l, vars, locals, seen), ...branches(n.r, vars, locals, seen)];
    // A list joined into one text: each item is read on its own, so one item's conditions never reach another's text.
    case 'join': return [...n.items.flatMap((it) => branches(it, vars, locals, seen)), { text: '', conds: [] }];
    case 'arr': return [{ text: '', conds: [], opaque: idsOf(n).filter((x) => vars.has(x)) }];
    // A property written the other way round (:hidden="${!shown}"): its value, marked negated.
    case 'not': if (n.e?.k === 'id' && vars.has(n.e.v)) return [{ text: MARK(`!${n.e.v}`), conds: [] }];
    // An expression it cannot follow: no text, and the properties it reads are noted as used that way.
    // A value computed from one property and nothing else (its words split, an icon resolved from it): that property's
    // value, marked as computed.
    // falls through
    case 'opaque': { const from = [...new Set(idsOf(n).flatMap((x) => (vars.has(x) ? [x] : locals.has(x) ? idsOf(locals.get(x)).filter((y) => vars.has(y)) : [])))]; if (from.length === 1) return [{ text: MARK(`~${from[0]}`), conds: [] }]; return [{ text: '', conds: [], opaque: from }]; }
    case 'cmp': return [{ text: '', conds: [], opaque: [...new Set(idsOf(n).flatMap((x) => (vars.has(x) ? [x] : locals.has(x) ? idsOf(locals.get(x)).filter((y) => vars.has(y)) : [])))] }];
    default: return [{ text: '', conds: [] }];
  }
}

// ── Where a branch's text sits in the example: which tag, which attribute, which key of an object value ─────────────
// Code written in an attribute's braces keeps its place, but its own < > { } are blanked, so an arrow (onChange={() => …})
// never reads as the end of the tag. A brace still open is left: what is written in it is that attribute's value.
function flat(html) {
  const out = [...html];
  for (let i = 0; i < html.length; i++) {
    if (html[i] !== '{' || !/=\s*$/.test(html.slice(0, i))) continue;
    let depth = 0, j = i;
    for (; j < html.length; j++) { if (html[j] === '{') depth++; else if (html[j] === '}' && !--depth) break; }
    if (j >= html.length) break;
    for (let k = i + 1; k < j; k++) if (/[<>{}"'=]/.test(html[k])) out[k] = ' ';
    i = j;
  }
  return out.join('');
}
// The tag open at the end of `html` (its name), or null when between tags.
function openTag(html) {
  html = flat(html);
  const lt = html.lastIndexOf('<'), gt = html.lastIndexOf('>');
  if (lt < 0 || gt > lt) return null;
  return /^<\s*([A-Za-z][\w.-]*)/.exec(html.slice(lt))?.[1] ?? null;
}
// The attribute whose quoted value is open at the end of `html`: { name, value (what of it is written so far) } or null.
function openAttribute(html) {
  html = flat(html);
  const tagStart = html.lastIndexOf('<');
  const inTag = html.slice(tagStart);
  // A quoted value, or a JSX one in braces (header={…}).
  const re = /([:@]?[A-Za-z_][\w:.-]*)\s*=\s*(["'{])/g;
  let m, last = null;
  while ((m = re.exec(inTag))) {
    const close = inTag.indexOf(m[2] === '{' ? '}' : m[2], m.index + m[0].length);
    if (close < 0) last = { name: m[1], value: inTag.slice(m.index + m[0].length) };
    else re.lastIndex = close + 1;
  }
  return last;
}
const attrName = (a) => String(a).replace(/^v-bind:|^[:@]/, '');
// Where content written at the end of `html` goes, when it sits between the tags of the component `tag`: 'default' (its
// default slot), the name of a slot (<span slot="icon">, <template #icon>, <template v-slot:icon>), or null (outside
// the component, or inside another component it holds, whose content that is).
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const isComponent = (name) => /-|^[A-Z]|[.:]/.test(name) && name !== 'svelte:fragment';
function slotOf(name, attrs) {
  const own = /(?:^|\s)slot\s*=\s*(["'])([^"']+)\1/.exec(attrs)?.[2];
  if (own) return own;
  if (name === 'template') { const m = /(?:^|\s)(?:#|v-slot:?)([\w-]*)/.exec(attrs); if (m) return m[1] || 'default'; }
  return null;
}
function contentPlace(html, tag) {
  if (!tag || openTag(html)) return null;   // inside a tag: an attribute, not content
  html = flat(html);
  const stack = [];
  for (const m of html.matchAll(/<(\/?)([A-Za-z][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    const [, close, name, attrs, self] = m;
    if (close) { const at = stack.map((x) => x.name).lastIndexOf(name); if (at >= 0) stack.length = at; continue; }
    if (self || VOID.has(name)) continue;   // <link>, never a component named Link
    stack.push({ name, attrs });
  }
  const at = stack.map((x) => x.name).lastIndexOf(tag);
  if (at < 0) return null;
  const inner = stack.slice(at + 1);
  if (!inner.length) return 'default';
  // Inside another component (even one placed in a slot of this one): that component's content.
  if (inner.some((x) => isComponent(x.name))) return null;
  return slotOf(inner[0].name, inner[0].attrs) ?? 'default';
}
// The slot an element written at the start of `text` fills, when `text` starts with one (<tile-badge slot="badge" />).
function slotStarted(text) {
  const m = /^\s*<([A-Za-z][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)\/?>/.exec(text);
  return m ? slotOf(m[1], m[2]) : null;
}

// The same file written with less repetition, put back in the long form the reader knows: a name given to the selected
// instance (const instance = figma.selectedInstance), and a function that only returns one value (function getSize() {
// return instance.getEnum(…); }) read where it is called.
const GETTER = /^figma\.(?:selectedInstance|currentLayer)\.get(Enum|Boolean|String|InstanceSwap|Slot|PropertyValue)\(\s*(['"])([^'"]+)\2/;
function longForm(text, component = null) {
  let src = text;
  // const { renderProp } = figma.helpers.react: the helper by its own name.
  for (const m of [...src.matchAll(/const\s*\{([^}]*)\}\s*=\s*figma\.helpers\.react\s*;?/g)]) {
    src = src.replace(m[0], '');
    for (const h of m[1].split(',').map((x) => x.trim()).filter((x) => /^[A-Za-z]+$/.test(x))) src = src.replace(/(?<![\w$.])([A-Za-z]+)\(/g, (all, n) => (n === h ? `figma.helpers.react.${h}(` : all));
  }
  // <${tag} …>, the tag one of two names (const tag = wide ? 'WideTile' : 'Tile'): the component the file is for, else the last.
  for (const m of [...src.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*[^;?\n]+\?\s*(['"])([A-Z]\w*)\2\s*:\s*(['"])([A-Z]\w*)\4\s*;/g)])
    src = src.replaceAll(`<\${${m[1]}}`, `<${m[3] === component ? m[3] : m[5]}`);
  for (const m of [...src.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(figma\.(?:selectedInstance|currentLayer))\s*;?[ \t]*(?=\n|$)/g)])
    src = src.replace(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\.\s*(?=get[A-Z])/g, (all, n) => (n === m[1] ? `${m[2]}.` : all));
  for (const m of [...src.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(\s*\)\s*\{\s*return\s+/g)]) {
    const from = m.index + m[0].length, value = readStatement(src, from).replace(/;\s*$/, '');
    if (!/^\s*;?\s*\}/.test(src.slice(from + value.length)) || !GETTER.test(value)) continue;
    src = src.replace(/(=\s*)([A-Za-z_$][\w$]*)\(\s*\)/g, (all, eq, n) => (n === m[1] ? eq + value : all));
  }
  // getBoolean('Title', { true: getString('Words'), false: '' }): a choice, each side read as what it is.
  const yesNo = /figma\.(?:selectedInstance|currentLayer)\.getBoolean\(\s*(['"])[^'"]+\1\s*,\s*\{/g;
  for (let m; (m = yesNo.exec(src));) {
    const end = callEnd(src, m.index), call = src.slice(m.index, end), sides = {};
    let at = call.indexOf('{') + 1;
    for (let k; (k = /^[\s,]*(['"]?)(true|false)\1\s*:\s*/.exec(call.slice(at)));) { const from = at + k[0].length; at = upTo(call, from); sides[k[2]] = call.slice(from, at).trim(); }
    if (!sides.true && !sides.false) continue;
    const bare = `${call.slice(0, call.indexOf(',')).trimEnd()})`, plain = [sides.true, sides.false].join();
    src = src.slice(0, m.index) + (plain === 'true,false' ? bare : plain === 'false,true' ? `!${bare}` : `(${bare} ? ${sides.true || 'undefined'} : ${sides.false || 'undefined'})`) + src.slice(end);
    yesNo.lastIndex = m.index + 1;
  }
  return src;
}
// Where a value written in an object ends: its comma, or the object's own brace.
function upTo(src, i) {
  for (let depth = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\'' || c === '"') { i = skipString(src, i) - 1; continue; }
    if (c === '`') { i = scanTemplate(src, i + 1).end - 1; continue; }
    if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { if (!depth) return i; depth--; }
    else if (c === ',' && !depth) return i;
  }
  return i;
}
// The end of the call that starts at `i` (just after its closing bracket).
function callEnd(src, i) {
  let depth = 0;
  for (let j = src.indexOf('(', i); j < src.length && j >= 0; j++) {
    if (src[j] === '\'' || src[j] === '"') { j = skipString(src, j) - 1; continue; }
    if (src[j] === '(') depth++;
    else if (src[j] === ')' && !--depth) return j + 1;
  }
  return src.length;
}

// The functions a file writes its attributes with (attribute('size', size) for ` size="${size}"`), its own or those of a file
// it imports: name → { params, text, uses }, the markup each one writes and the parameters it holds.
function writersOf(code) {
  const out = new Map();
  const at = /(?:^|\n)\s*(?:export\s+)?(?:function\s+([A-Za-z_$][\w$]*)\s*(?=\()|const\s+([A-Za-z_$][\w$]*)\s*=\s*(?=\([^()]*\)\s*(?::[^=]+)?=>))/g;
  for (let m; (m = at.exec(code));) {
    const open = m.index + m[0].length, close = callEnd(code, open);
    const params = code.slice(open + 1, close - 1).split(',').map((x) => /^\s*([A-Za-z_$][\w$]*)/.exec(x)?.[1]).filter(Boolean);
    const next = code.slice(close).search(/\n(?:export\s|function\s|const\s|\})/), body = code.slice(close, next < 0 ? undefined : close + next);
    const tpl = /(?:figma\.(?:html|code|tsx|vue)\s*|return\s+|[?:(]\s*|=>\s*)`/.exec(body);
    if (!params.length || !tpl) continue;
    // A local made from a parameter (its quotes escaped) is that parameter.
    const from = new Map(params.map((x) => [x, x]));
    for (const d of body.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;\n]+)/g)) { const p = params.find((x) => new RegExp(`(?<![\\w$.])${patternOf(x)}(?![\\w$])`).test(d[2])); if (p) from.set(d[1], p); }
    const parts = scanTemplate(body, tpl.index + tpl[0].length).parts.map((x) => (x.expr == null ? x : { param: from.get(x.expr.trim()) ?? null }));
    if (parts.some((x) => x.param === null)) continue;
    out.set(m[1] ?? m[2], { params, parts });
  }
  return out;
}
// A name as a pattern reads it: each sign a pattern takes as its own, written plain.
const patternOf = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Each call to one written as the markup it writes: a parameter it holds in its place, and one it only asks about
// (whether it is on) deciding whether the rest is written at all.
function writtenOut(src, writers) {
  if (!writers.size) return src;
  const call = new RegExp(`(?<![\\w$.]|function\\s)(${[...writers.keys()].map((x) => patternOf(x)).join('|')})\\(`, 'g');
  let out = '', at = 0;
  for (let m; (m = call.exec(src));) {
    const end = callEnd(src, m.index), { params, parts } = writers.get(m[1]), args = [''];
    let depth = 0;
    const inside = src.slice(m.index + m[0].length, end - 1);
    for (let i = 0; i < inside.length; i++) {
      if (inside[i] === "'" || inside[i] === '"') { const to = skipString(inside, i); args[args.length - 1] += inside.slice(i, to); i = to - 1; continue; }
      if ('([{'.includes(inside[i])) depth++; else if (')]}'.includes(inside[i])) depth--;
      if (inside[i] === ',' && !depth) args.push(''); else args[args.length - 1] += inside[i];
    }
    const given = (p) => args[params.indexOf(p)]?.trim() ?? '', fixed = (p) => /^(['"])([^'"`$]*)\1$/.exec(given(p))?.[2];
    const text = parts.map((x) => (x.param == null ? x.text : fixed(x.param) ?? `\${${given(x.param)}}`)).join('');
    const asked = params.filter((p) => given(p) && fixed(p) === undefined && !parts.some((x) => x.param === p));
    out += src.slice(at, m.index) + (asked.length === 1 ? `(${given(asked[0])} ? \`${text}\` : '')` : `\`${text}\``);
    at = call.lastIndex = end;
  }
  return out + src.slice(at);
}

// helpers: the code of the files it imports by a relative path (code-connect-map.mjs reads them).
export function readTemplateForm(text, component = null, helpers = '') {
  const src = writtenOut(longForm(text, component), writersOf(`${helpers}\n${text}`));
  const vars = new Map(), locals = new Map(), order = [];
  const decl = /(?:^|\n)\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*/g;
  let m;
  while ((m = decl.exec(src))) {
    const name = m[1], from = m.index + m[0].length;
    const init = readStatement(src, from);
    const read1 = GETTER.exec(init);
    // Followed by a choice or a comparison, it is one property inside an expression, not the whole value.
    const getter = read1 && !/^\s*(?:\?(?!\.)|&&|\|\||[=!]==?)/.test(init.slice(callEnd(init, 0))) ? read1 : null;
    const helper = /^[\w$.]+\(\s*figma\.(?:selectedInstance|currentLayer)\s*,\s*(['"])([^'"]+)\1/.exec(init);
    if (getter) {
      const kind = getter[1].toLowerCase();
      vars.set(name, { figma: getter[3], kind, ...(kind === 'enum' ? valueMapOf(init) : {}) }); order.push(name);
    } else if (helper) { vars.set(name, { figma: helper[2], kind: 'instance' }); order.push(name); }
    else if (!/^\{/.test(init)) {
      // Properties read inside the expression (getBoolean('Filled') ? getString('Text') : undefined): each one named.
      let rest = init, code = '';
      for (let at; (at = rest.search(/figma\.(?:selectedInstance|currentLayer)\.get[A-Z]/)) >= 0;) {
        const end = callEnd(rest, at), call = rest.slice(at, end), g = GETTER.exec(call);
        if (!g) { code += rest.slice(0, end); rest = rest.slice(end); continue; }
        const v = `$read${order.length}`, kind = g[1].toLowerCase();
        vars.set(v, { figma: g[3], kind, ...(kind === 'enum' ? valueMapOf(call) : {}) }); order.push(v);
        code += rest.slice(0, at) + v; rest = rest.slice(end);
      }
      locals.set(name, parseExpr(code + rest));
    }
  }
  // The example: the figma.html`…` (or figma.code / tsx / vue) template of the component the file names, when it writes
  // several (a loading placeholder returned first, then the component); else the first one.
  const tagOf = (parts) => /<\s*([a-z][\w-]*|[A-Z][\w.]*)/.exec(parts.filter((x) => x.expr == null).map((x) => x.text).join(''))?.[1] ?? null;
  const written = [...src.matchAll(/figma\.(?:html|code|tsx|vue)\s*`/g)].map((x) => scanTemplate(src, x.index + x[0].length).parts);
  const tpl = (component && written.find((x) => tagOf(x) === component)) || written.find((x) => tagOf(x)) || written[0] || [];
  // The component the file is for, where its example writes it after something else (its label, then it).
  const tag = component && /^[\w.-]+$/.test(component) && new RegExp(`<\\s*${patternOf(component)}(?![\\w.-])`).test(tpl.filter((x) => x.expr == null).map((x) => x.text).join('')) ? component : tagOf(tpl);

  const found = new Map(order.map((v) => [v, []]));
  const opaque = new Set();
  const add = (v, entry) => { const list = found.get(v); if (list && !list.some((e) => JSON.stringify(e) === JSON.stringify(entry))) list.push(entry); };
  let before = '';
  tpl.forEach((part, i) => {
    if (part.expr == null) { before += part.text; return; }
    for (const b of branches(parseExpr(part.expr), vars, locals)) {
      // One that needs a property both on and off is never written.
      if (b.conds.some((x) => !x.unclear && b.conds.some((y) => !y.unclear && y.v === x.v && y.equals === x.equals && !!y.negated !== !!x.negated))) continue;
      for (const v of b.opaque ?? []) opaque.add(v);
      read(before, b, (v, entry) => add(v, entry));
    }
    void i;
  });
  // A whole-template local written as one value (params built in JavaScript, then :params="${params}") was read above
  // as the branches of that local, so its keys are attributed the same way.

  function read(context, b, emit, inner = null) {
    const text = b.text;
    if (!text) return;
    const tagHere = openTag(context);
    const self = new Set([...text.matchAll(/\u0001[!~]?([^\u0002]+)\u0002/g)].map((x) => x[1]));
    // A mark is the property's own value (!: written the other way round; ~: computed from it, as a part of its words).
    const valueOf = (mark, code, extra = {}) => (mark.startsWith('!') ? emit(mark.slice(1), { code, role: 'value', negated: true, mark: true, ...extra }) : mark.startsWith('~') ? emit(mark.slice(1), { code, role: 'value', derived: true, mark: true, ...extra }) : emit(mark, { code, role: 'value', mark: true, ...extra }));
    // Between the component's tags: the content of its default slot or of a named one, filled with a property's value
    // (an instance it swaps, a text), or written only when its conditions hold.
    if (!tagHere) {
      const slotFlags = (c) => ({ slot: true, ...(c.negated ? { negated: true } : {}), ...(c.equals != null ? { equals: c.equals } : {}), ...(c.unclear ? { unclear: true } : {}) });
      const marks = [...text.matchAll(/\u0001([^\u0002]+)\u0002/g)];
      const filled = new Set(), whose = {};
      for (const mk of marks) {
        const where = contentPlace(context + text.slice(0, mk.index), tag);
        if (where == null) continue;
        valueOf(mk[1], where, { slot: true });
        filled.add(where); (whose[where] ??= new Set()).add(vars.get(mk[1].replace(/^[!~]/, ''))?.figma);
      }
      // What the branch writes there decides it: an element filling a slot, or content of the default one.
      const here = contentPlace(context, tag);
      const target = here === 'default' ? slotStarted(text) ?? (text.trim() ? 'default' : null) : here;
      for (const where of new Set([...filled, ...(target && !marks.length ? [target] : [])])) {
        for (const c of b.conds) if (!(self.has(c.v) && (c.equals != null || !c.negated))) emit(c.v, { code: where, role: 'condition', ...slotFlags(c), ...(whose[where] ? { of: [...whose[where]].filter(Boolean) } : {}) });
      }
      return;
    }
    // Inside the tag of another component it holds (the field of a date picker): that one's attribute, kept apart by its tag.
    if (tag && tagHere !== tag) { if (isComponent(tagHere) && !inner) read(context, b, (v, entry) => emit(v, { ...entry, part: tagHere }), tagHere); if (tagHere !== inner) return; }
    // A fixed true or false written under one property's own on/off (${!framed ? ':framed="false"' : ''}) is that
    // property's value: the code prop holds it (the other way round when they disagree).
    const ownValue = (literal) => {
      const c = b.conds.length === 1 ? b.conds[0] : null;
      if (!c || c.equals != null || c.unclear || !/^(true|false)$/.test(String(literal).trim())) return null;
      const negated = (String(literal).trim() === 'false') !== !!c.negated;
      return { v: c.v, ...(negated ? { negated: true } : {}) };
    };
    const condition = (target) => {
      for (const c of b.conds) {
        if (self.has(c.v) && (c.equals != null || !c.negated)) continue;   // a property tested against itself: its value
        emit(c.v, { code: target, role: 'condition', ...(c.negated ? { negated: true } : {}), ...(c.equals != null ? { equals: c.equals } : {}), ...(c.unclear ? { unclear: true } : {}) });
      }
    };
    // Inside an attribute's quoted value already: the marks are values of that attribute (or of a key of its object).
    const open = openAttribute(context);
    if (open) {
      for (const mk of text.matchAll(/\u0001([^\u0002]+)\u0002/g)) {
        const sofar = open.value + text.slice(0, mk.index);
        const key = /([A-Za-z_$][\w$]*)\s*:\s*['"`]?\s*$/.exec(sofar)?.[1];
        const target = attrName(open.name) + (key ? `.${key}` : '');
        valueOf(mk[1], target);
        condition(target);
      }
      // Keys written with a fixed value inside the attribute (mandatory: true): decided by the branch's conditions.
      if (!/\u0001/.test(text)) {
        for (const kv of text.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*([^,}\n]+)/g)) {
          const target = `${attrName(open.name)}.${kv[1]}`, own = ownValue(kv[2]);
          if (own) emit(own.v, { code: target, role: 'value', ...(own.negated ? { negated: true } : {}) });
          else for (const c of b.conds) emit(c.v, { code: target, role: 'condition', ...(c.negated ? { negated: true } : {}), ...(c.equals != null ? { equals: c.equals } : {}), ...(c.unclear ? { unclear: true } : {}) });
        }
      }
      return;
    }
    // Attributes the branch writes itself: name="…${v}…" (its value), name="fixed" (written when its conditions hold:
    // they decide it), a bare one (the property that switches it on), or an event listener (@name: never a prop).
    const re = /((?:v-on:|@|v-bind:|:)?[A-Za-z_][\w:.-]*)(?:\s*=\s*(?:(["'])([\s\S]*?)\2|\{([^{}]*)\}))?/g;
    const flags = (c) => ({ ...(c.negated ? { negated: true } : {}), ...(c.equals != null ? { equals: c.equals } : {}), ...(c.unclear ? { unclear: true } : {}) });
    // A switch one option turns on, on a component inside (boxed, while Style is Boxed): on with it, and nothing else said.
    const bare = (c, v) => (inner && b.conds.length === 1 && c.equals != null && !c.unclear && (v == null || v.trim() === 'true') ? { bare: true } : {});
    // Angular's [name]="…" is a binding, as Vue's :name="…" is.
    const said = text.replace(/\[([A-Za-z_][\w.-]*)\](?=\s*=)/g, ':$1');
    let a;
    while ((a = re.exec(said))) {
      const event = /^(?:@|v-on:)/.test(a[1]);
      const name = attrName(a[1].replace(/^v-on:/, '@')); const written = a[3] ?? /^\s*("|')(.*)\1\s*$/.exec(a[4] ?? '')?.[2], value = written ?? a[4];
      // A bound one is code, never words: :items="items" names a variable of whoever writes it, and :layout="'row'" the word row.
      const binds = /^(?:v-bind:|:)/.test(a[1]), words = binds ? /^\s*'([^']*)'\s*$/.exec(written ?? '')?.[1] ?? (/^\s*(?:true|false|-?[\d.]+)\s*$/.test(written ?? '') ? written.trim() : null) : written;
      const bound = !event && b.conds.length > 0 && (binds ? /^\s*(?!(?:true|false|null|undefined)\s*$)[A-Za-z_$][\w$.]*\s*$/.test(written ?? '') : false);
      if (a[4] === '' || (a[3] === '' && b.conds.length)) continue;   // icon={} or hint="" is what a branch without a value leaves: nothing is written there
      const extra = event ? { event: true } : {};
      if (value != null) {
        const found = [...value.matchAll(/\u0001([^\u0002]+)\u0002/g)];
        const marks = found.map((x) => x[1]);
        // A mark inside an object the attribute writes ([{ owner: '${owner}' }]) fills that key of it.
        const keyAt = (m) => (event ? null : /([A-Za-z_$][\w$]*)\s*:\s*['"`]?\s*$/.exec(value.slice(0, m.index))?.[1] ?? null);
        // The property's own word, written only while it is one of them (shelfStyle="${state}" when state is raised): that word alone.
        const only = !event && marks.length === 1 && value === found[0][0] ? b.conds.filter((c) => c.v === marks[0] && c.equals != null && !c.negated && !c.unclear) : [];
        for (const m of found) { const k = keyAt(m); valueOf(m[1], k ? `${name}.${k}` : name, only.length === 1 ? { ...extra, only: only[0].equals } : extra); if (k) condition(`${name}.${k}`); }
        const own = !marks.length && !event ? ownValue(value) : null;
        if (found.some((m) => !keyAt(m))) condition(name);
        else if (own) emit(own.v, { code: name, role: 'value', ...(own.negated ? { negated: true } : {}) });
        else for (const c of b.conds) emit(c.v, { code: name, role: 'condition', ...flags(c), ...extra, ...(bound ? { bound: true } : {}), ...(b.conds.length === 1 && !marks.length && words != null ? { fixed: words } : {}), ...(event || marks.length ? {} : bare(c, value)) });
      } else {
        for (const c of b.conds) emit(c.v, { code: name, role: c.equals != null || c.unclear || event ? 'condition' : 'value', ...flags(c), ...extra, ...(event ? {} : bare(c)) });
      }
    }
  }

  const props = [], parts = [];
  for (const v of order) for (const part of new Set([undefined, ...found.get(v).map((e) => e.part)])) {
    const info = vars.get(v);
    // An attribute written either way, with a different fixed value on and off (${on ? ':picked="a"' : ':picked="b"'}), is not
    // decided by the property: the property picks its value.
    // A property that fills an attribute (or a key of it) does not also decide that attribute: the branch that leaves its
    // value out (${name ? `title: '${name}'` : ''}) is that same value, empty.
    const all = found.get(v).filter((e) => e.part === part);
    const fills = new Set(all.filter((e) => e.role === 'value' && e.code).map((e) => e.code));
    const own = (e) => e.role === 'condition' && [...fills].some((f) => f === e.code || f.startsWith(`${e.code}.`));
    const raw = all.filter((e) => !own(e));
    const plainCond = (e) => e.role === 'condition' && e.code && e.equals == null && !e.unclear;
    const picks = new Set(raw.filter((e) => plainCond(e) && e.negated && raw.some((o) => plainCond(o) && !o.negated && o.code === e.code)).map((e) => e.code));
    const entries = [...raw.filter((e) => !(plainCond(e) && picks.has(e.code))), ...[...picks].filter((c) => !raw.some((e) => e.role === 'value' && e.code === c)).map((c) => {
      // Two fixed texts, one for on and one for off (label={open ? 'Close' : 'Open'}): each side's own words, never the on or off itself.
      const said = (off) => raw.find((e) => plainCond(e) && e.code === c && !!e.negated === off)?.fixed, on = said(false), off = said(true);
      return { code: c, role: 'value', ...(info.kind === 'boolean' && on != null && off != null ? { picks: { true: on, false: off } } : {}) };
    })];
    const base = { figma: info.figma, kind: info.kind }, list = part ? parts : props;
    // Its value map belongs where its own value is written (size="${size}"), never where it picks or switches one on.
    // One that only says which of its options switch something on (State: { Error: true }) keeps them on what it decides.
    // A yes or a no per option ({ Inline: true, Alone: false }): a condition holds on its yeses alone.
    const yes = info.values && Object.entries(info.values).some(([k, x]) => k !== x) && Object.values(info.values).every((x) => /^(true|false)$/.test(x)) ? Object.fromEntries(Object.entries(info.values).filter(([, x]) => x === 'true')) : {};
    const switches = Object.keys(yes).length > 0;
    const mapOf = (e) => (switches && e.equals == null && !e.derived ? { values: e.role === 'value' ? info.values : yes } : info.values && e.role === 'value' && e.mark ? { values: info.values } : {});
    // Its value first, then what it decides; one property used only where the reader cannot follow pairs with none.
    // A reading whose direction is unclear adds nothing beside a clear one of the same attribute.
    const clear = entries.filter((e) => (!e.unclear || !entries.some((o) => !o.unclear && o.code === e.code && o.role === e.role)));
    const sorted = [...clear].sort((x, y) => (x.role === y.role ? 0 : x.role === 'value' ? -1 : 1));
    if (!sorted.length) list.push({ ...base, code: null, role: 'value', ...(opaque.has(v) ? { reason: 'built into a value the reader does not follow' } : {}) });
    // A comparison is written in the code's word (state === 'raised'): said in Figma's own (Raised), when one option alone has it.
    const inFigma = (w) => { const v = info.values; if (w == null || !v || w in v) return w; const of = Object.keys(v).filter((k) => String(v[k]) === String(w)); return of.length === 1 ? of[0] : w; };
    for (const e of sorted) {
      const { mark, fixed, picks: said, only, ...rest } = e;
      if (rest.equals != null) rest.equals = inFigma(rest.equals);
      if (only != null) { if (!sorted.some((o) => o !== e && o.code === e.code && o.role === 'value' && o.only == null)) list.push({ ...base, ...rest, role: 'condition', equals: inFigma(only), fixed: info.values?.[only] ?? only }); continue; }
      list.push({ ...base, ...mapOf(e), ...(said ? { values: said } : {}), ...rest, ...(fixed != null && e.role === 'condition' && !/^(?:true|false)?$/.test(fixed) ? { fixed } : {}) });
    }
  }
  // A place several properties fill (a cell's words, and what is swapped in beside them), each under a condition of its own:
  // the condition says which it is for. With one alone there is nothing to tell apart.
  for (const x of props) if (x.of && (!x.of.length || new Set(props.filter((y) => y.slot && y.role === 'value' && y.code === x.code).map((y) => y.figma)).size < 2)) delete x.of;
  // The same property read again for another of the file's examples: said once, and never as paired with nothing when
  // one of its readings has its prop.
  const paired = new Set(props.filter((x) => x.code).map((x) => x.figma)), said = new Set();
  return { tag, ...(parts.length ? { parts } : {}), props: props.filter((x) => { const k = JSON.stringify(x); if ((!x.code && paired.has(x.figma) && written.length > 1) || said.has(k)) return false; said.add(k); return true; }) };
}

// The statement that starts at `from` (a variable's value), brackets and strings balanced, up to its line end or ;.
function readStatement(src, from) {
  let i = from, depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\'' || c === '"') { i = skipString(src, i); continue; }
    if (c === '`') { i = scanTemplate(src, i + 1).end; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (!depth && (c === ';' || c === '\n')) { const rest = src.slice(i + 1).replace(/^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)+/, ''); if (c === ';' || !/^[.?:&|+\-*/]/.test(rest)) break; }
    i++;
  }
  return src.slice(from, i).trim();
}
// getEnum('x', { s: 's', Large: 'lg', 'Extra large': 'xl' }) → { values: { s: 's', Large: 'lg', 'Extra large': 'xl' } }
function valueMapOf(init) {
  const body = /,\s*\{([\s\S]*)\}\s*\)\s*$/.exec(init)?.[1];
  if (!body) return {};
  const values = {};
  for (const m of body.matchAll(/(?:^|[,{\s])(?:'([^']+)'|"([^"]+)"|([^'":,{}\s]+))\s*:\s*(?:(['"])([^'"]*)\4|(true|false|\d+))/g)) values[m[1] ?? m[2] ?? m[3]] = m[5] ?? m[6];
  return Object.keys(values).length ? { values } : {};
}
