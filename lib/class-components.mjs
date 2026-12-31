// class-components.mjs - a component written as a class, read into the shape the Vue and React readers give.
//
// Vue, React and Svelte say what a component takes in their own syntax, and component-source.mjs reads each. Two more
// write a component as a class with decorated or declared fields, and were read as plain code: a web component built
// with Lit, and an Angular component. Each says the same things in its own way:
//
//   what it takes   Lit: a reactive property (@property() size = 'm', or static properties = { size: { type: String } })
//                   Angular: an input (@Input() size = 'm', or a signal: size = input('m'), input.required(), model())
//   what it sends   Lit: an event it dispatches (this.dispatchEvent(new CustomEvent('change')))
//                   Angular: an output (@Output() change = new EventEmitter(), or change = output()), and a model's
//                   own <name>Change
//   what it holds   both: the content a person puts in it, Lit's <slot> (named or not) and Angular's <ng-content>,
//                   named by what its select picks ([icon], .icon, [slot=icon])
//   its template    Lit: the html`` its render() returns. Angular: its template, or the file templateUrl names
//
// A Lit component's internal state (@state(), state: true) is never something a person sets, so it is left out, as
// a Vue component's data is. Where a system ships a Custom Elements Manifest too, this reading is
// believed over it on what the class says itself, and the manifest fills the rest (component-api.mjs).
//
//   classKind(file, text)            → 'lit' | 'angular' | null
//   classComponentApi(file, text, { template }) → { props, slots: { named, default }, events, tag? } in
//                                      textComponentApi's shape, null for a file that is neither
//   templateOf(file, text, read)     → the component's template text ('' when none is found)
//   classRootClass(file, text, read) → the class its own element, or its template's first element, carries, or null
//   registeredTag(file, stem)        → the tag the file beside a class registers it as, or null
//   pastDecorators(text, at)         → where the code a class's decorators stand on begins
//
// A reading also says what it could not see, so nothing is called missing on a guess: `unread.props` and `unread.slots`
// (why the class may take or hold more than was read: a mixin, a base class from a package, a template piece from
// another file), `members` (every name the class declares, a plain field among them) and `unsure` (the props whose
// default another part of the code may change). An Angular component's `selects` are its <ng-content> as written.
//   picksContent(select, element)    → whether that <ng-content> takes this element, null when it cannot be told
//
// A component read from its published package (the script its build wrote, the types beside it) is read as the class its
// author wrote (published-class.mjs), so every reading here takes one as it takes a source file.
//
// Pure except for reading the template file an Angular component names, through `read`, and the file beside a class.

import { dirname, resolve, isAbsolute, extname, join } from 'node:path';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { noteTypeText, typeTextOf } from './prop-holds.mjs';
import { namedValues } from './named-values.mjs';
import { asWritten, typesBeside } from './published-class.mjs';
import { listOf } from './component-source.mjs';
import { openOf } from './open-lists.mjs';

const SCRIPT = new Set(['.ts', '.js', '.mts', '.mjs']);
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const unq = (s) => String(s).trim().replace(/^['"`]|['"`]$/g, '');
const blankNow = (t) => String(t ?? '').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:\\])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
// The same file is read by many questions in one run (its element, its props, its ancestors): its comments are blanked
// once. The last texts are kept, never all, so a large system stays light.
const BLANKED = new Map();
const blank = (t) => {
  const k = String(t ?? ''), had = BLANKED.get(k);
  if (had !== undefined) return had;
  if (BLANKED.size >= 600) BLANKED.delete(BLANKED.keys().next().value);
  const out = blankNow(k);
  BLANKED.set(k, out);
  return out;
};

export function classKind(file, text) {
  if (!SCRIPT.has(extname(String(file)).toLowerCase())) return null;
  const t = blank(asWritten(file, text));
  if (/@Component\s*\(\s*\{/.test(t) && /from\s+['"]@angular\/core['"]/.test(t)) return 'angular';
  if (/\bextends\s+(?:LitElement|[A-Z]\w*\(\s*LitElement\s*\))/.test(t) || (/from\s+['"]lit(?:-element)?(?:\/[\w-]+)?['"]/.test(t) && /\bclass\s+[A-Z]\w*\s+extends\b/.test(t))) return 'lit';
  // A Web Component written with no library: a class of the platform's own elements, defined as a custom element. A
  // class that is never defined is not a component yet, which is the project's own reading and stays. What it missed is
  // the class written straight into the define, with no name of its own to export - the shortest way to write one, and
  // it was read as no component at all and then as JSX by whatever the file happened to export.
  if (/\bclass\s+[A-Z]\w*\s+extends\s+HTML[A-Za-z]*Element\b/.test(t) && /\bcustomElements\.define\s*\(/.test(t)) return 'web component';
  if (/\bcustomElements\.define\s*\(\s*['"][\w-]+['"]\s*,\s*class\b[^{]*\bextends\s+HTML[A-Za-z]*Element\b/.test(t)) return 'web component';
  return null;
}

// The tag a component is known by when its own file does not define it: the file beside it that registers it
// (Button.define('acme-button'), customElements.define('acme-button', Button)) after importing it. The harness draws it
// by that tag, and its contract and its page name it so.
export function registeredTag(file, stem) {
  const dir = String(file).replace(/[\\/][^\\/]+$/, '');
  const base = String(stem).replace(/\.component$/, '');
  for (const f of ['ts', 'js'].map((e) => join(dir, `${base}.${e}`))) {
    if (f === file || !existsSync(f)) continue;
    let t; try { t = readFileSync(f, 'utf8'); } catch { continue; }
    const m = /\.define\s*\(\s*['"]([a-z][a-z0-9]*-[a-z0-9-]*)['"]/.exec(t);
    if (m) return m[1];
  }
  return null;
}

// A literal as the code writes it: a number or a boolean as one, a string unquoted, anything else not a default.
function literal(raw) {
  const v = String(raw ?? '').trim();
  if (/^-?\d+(\.\d+)?$/.test(v)) return { value: Number(v) };
  if (v === 'true' || v === 'false') return { value: v === 'true' };
  if (/^(['"`])[^'"`$]*\1$/.test(v)) return { value: unq(v) };
  return v ? { expression: v } : null;
}
// The options a union of strings gives ('sm' | 'md'), and a plain type said in words.
function fromType(type) {
  const t = String(type ?? '').replace(/\s+/g, ' ').trim().replace(/^\|\s*/, '');
  const opts = [...t.matchAll(/['"`]([^'"`]*)['"`]/g)].map((m) => m[1]);
  // One value alone (variant?: 'compact') is a choice too: that look, or the plain one.
  if (opts.length && /^(['"`][^'"`]*['"`]\s*\|\s*)*['"`][^'"`]*['"`](\s*\|\s*(undefined|null))*$/.test(t)) return { options: opts, type: 'string' };
  // A list that takes other text too ('sm' | 'md' | (string & {})): its names, and what else it takes.
  const list = opts.length > 1 ? listOf(t, '', null) : null, open = openOf(list);
  if (list?.length > 1 && open?.every((k) => k === 'text')) return { options: list, open, type: 'string' };
  const plain = /^(string|boolean|number)(\s*\|\s*(undefined|null))*$/.exec(t)?.[1];
  return plain ? { type: plain } : {};
}
const LIT_TYPES = { String: 'string', Boolean: 'boolean', Number: 'number', Object: 'object', Array: 'array' };

// The index of the quote that closes the string opening at `i`. A template literal's ${…} is code, read through to its
// own closing brace, so a template inside a template (html`${x ? html`<b>` : ''}`) never ends the outer one.
function closeOf(s, i) {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === q) return j;
    if (q === '`' && c === '$' && s[j + 1] === '{') {
      let depth = 0;
      for (j = j + 1; j < s.length; j++) {
        const d = s[j];
        if (d === '"' || d === "'" || d === '`') { j = closeOf(s, j); continue; }
        if (d === '{') depth++;
        else if (d === '}' && --depth === 0) break;
      }
    }
  }
  return s.length;
}
const QUOTES = new Set(['"', "'", '`']);
// The text between a bracket and its match, from the bracket at `open`. Its strings are skipped whole, and its comments
// are read blanked, so an apostrophe in a comment (the button's) never opens one.
function inside(text, open) {
  const pairs = { '(': ')', '{': '}', '<': '>', '[': ']' };
  const want = pairs[text[open]], b = blank(text);
  let depth = 0;
  for (let i = open; i < b.length; i++) {
    const c = b[i];
    if (QUOTES.has(c)) { i = closeOf(b, i); continue; }
    if (c === b[open]) depth++;
    else if (c === want && --depth === 0) return text.slice(open + 1, i);
  }
  return '';
}
// Where the code a decorator stands on begins: past every decorator from `at` on, each with what it is given (the whole
// @Component({ … }), its template's own brackets and quotes included).
export function pastDecorators(text, at = 0) {
  for (let i = at; ;) {
    const m = /^\s*@[A-Za-z_$][\w$.]*\s*/.exec(text.slice(i, i + 200));
    if (!m) return i;
    i += m[0].length;
    if (text[i] !== '(') continue;
    const end = i + 1 + inside(text, i).length;
    if (text[end] !== ')') return i;   // never closed: what it stands on cannot be told
    i = end + 1;
  }
}
// The rest of a class field after its name: its type (after a colon) and its value (after =), up to the end of the line
// or its semicolon.
function fieldAfter(text, at) {
  let end = at, depth = 0;
  for (; end < text.length; end++) {
    const c = text[end];
    if (QUOTES.has(c)) { end = closeOf(text, end); continue; }
    if ('([{<'.includes(c)) depth++;
    else if (c === '>' && text[end - 1] === '=') continue;   // the arrow of a function's type
    else if (')]}>'.includes(c)) { if (!depth) break; depth--; }
    // A line that ends on = | : or , goes on to the next (a union or a default a formatter wrapped).
    else if (c === ';' && !depth) break;
    else if (c === '\n' && !depth && !/[=|:,]\s*$/.test(text.slice(at, end)) && !/^\s*[|=]/.test(text.slice(end + 1))) break;
  }
  const rest = text.slice(at, end);
  const eq = topLevel(rest, '='), colon = topLevel(rest, ':');
  const type = colon >= 0 && (eq < 0 || colon < eq) ? rest.slice(colon + 1, eq >= 0 ? eq : undefined).trim() : '';
  const value = eq >= 0 ? rest.slice(eq + 1).trim() : '';
  return { type, value };
}
function topLevel(s, ch) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (QUOTES.has(c)) { i = closeOf(s, i); continue; }
    if ('([{<'.includes(c)) depth++;
    else if (c === '>' && s[i - 1] === '=') continue;
    else if (')]}>'.includes(c)) depth--;
    else if (c === ch && !depth && !(ch === '=' && (s[i + 1] === '>' || s[i + 1] === '=' || s[i - 1] === '!' || s[i - 1] === '<' || s[i - 1] === '>'))) return i;
  }
  return -1;
}
// A field's options from its decorator: { type: String, attribute: 'aria-label', state: true }.
// The attribute it is read from (attribute: 'hide-label'), or false where it says it has none.
const attrOf = (opts) => { const v = optionOf(opts, 'attribute'); return v === 'false' ? { attr: false } : /^(['"`])[\w:-]+\1$/.test(v ?? '') ? { attr: v.slice(1, -1) } : {}; };
const optionOf = (opts, key) => new RegExp(`\\b${key}\\s*:\\s*([^,}]+)`).exec(opts ?? '')?.[1]?.trim() ?? null;

function put(props, name, { type = '', value = '', declared = null, required = null } = {}) {
  const e = props[name] ?? {};
  const t = fromType(type);
  if (t.options) { e.options = t.options; if (t.open) e.open = t.open; else delete e.open; }
  if (t.type || declared) e.type ??= t.type ?? declared;
  const lit = literal(value);
  if (lit && 'value' in lit) e.default = lit.value;
  else if (lit?.expression && e.default === undefined) e.defaultExpression = lit.expression;
  if (required != null) e.required = required;
  props[name] = noteTypeText(e, type || typeTextOf(e) || '');
}

const readsWords = (opts) => !LIT_TYPES[optionOf(opts, 'type')] && !optionOf(opts, 'converter');
function litProps(t) {
  const props = {}, asText = new Set();   // asText: read from its attribute as words
  // @property({ … }) name: type = value, with or without `accessor`, `declare`, `override`.
  for (const m of t.matchAll(/@property\s*\(/g)) {
    const opts = inside(t, m.index + m[0].length - 1);
    if (/\bstate\s*:\s*true\b/.test(opts)) continue;
    const after = m.index + m[0].length + opts.length + 1;
    const f = /^\s*(?:(?:public|protected|private|override|declare|accessor|readonly)\s+)*(?:(get|set)\s+(?=[A-Za-z_$]))?([A-Za-z_$][\w$]*)\s*([!?])?/.exec(t.slice(after));
    if (!f) continue;
    // One the class keeps to itself (private) is no prop of the component's, whatever it renders with it.
    if (/\bprivate\s/.test(f[0])) continue;
    // Written as an accessor (@property() get name()), a getter's type is what it returns and a setter's its parameter's.
    const { type, value } = f[1] === 'get' ? { type: /^\s*\(\s*\)\s*:\s*([^{]+)\{/.exec(t.slice(after + f[0].length))?.[1]?.trim() ?? '', value: '' }
      : f[1] === 'set' ? { type: /^\s*\(\s*\w+\s*:\s*([^)]+)\)/.exec(t.slice(after + f[0].length))?.[1]?.trim() ?? '', value: '' } : fieldAfter(t, after + f[0].length);
    put(props, f[2], { type, value, declared: LIT_TYPES[optionOf(opts, 'type')] ?? null });
    Object.assign(props[f[2]], attrOf(opts));
    if (readsWords(opts)) asText.add(f[2]);
  }
  // static properties = { … } and static get properties() { return { … } }
  const stat = /static\s+(?:override\s+)?(?:properties\s*=\s*|get\s+properties\s*\(\s*\)\s*\{\s*return\s*)\{/.exec(t);
  if (stat) {
    const body = inside(t, stat.index + stat[0].length - 1);
    for (const m of body.matchAll(/(?:^|[,{\n])\s*['"]?([A-Za-z_$][\w$]*)['"]?\s*:\s*\{/g)) {
      const opts = inside(body, m.index + m[0].length - 1);
      if (/\bstate\s*:\s*true\b/.test(opts)) continue;
      put(props, m[1], { declared: LIT_TYPES[optionOf(opts, 'type')] ?? null });
      Object.assign(props[m[1]], attrOf(opts));
      if (readsWords(opts)) asText.add(m[1]);
    }
  }
  // A default given in the constructor: this.size = 'm'.
  const ctor = /\bconstructor\s*\([^)]*\)\s*\{/.exec(t);
  if (ctor) for (const m of inside(t, ctor.index + ctor[0].length - 1).matchAll(/this\.([A-Za-z_$][\w$]*)\s*=\s*([^;\n]+)/g)) {
    if (props[m[1]] && props[m[1]].default === undefined) put(props, m[1], { value: m[2] });
  }
  // A switch Lit is not told is one (no type: Boolean) reads its attribute as words: written bare it is '', which is off.
  // So a template sets it as a property, never as an attribute that does nothing.
  for (const n of asText) if (/^boolean$/i.test(props[n]?.type ?? '') || /^(true|false)$/.test(String(props[n]?.default ?? ''))) props[n].attr = false;
  return props;
}

function angularProps(t) {
  const props = {}, events = [];
  const field = (at) => /^\s*(?:(?:public|protected|override|readonly)\s+)*(?:(?:get|set)\s+(?=[A-Za-z_$]))?([A-Za-z_$][\w$]*)\s*([!?])?/.exec(t.slice(at));
  // @Input() name: type = value · @Input('alias') · @Input({ required: true, alias: 'x' }) · @Input() set name(v: T)
  for (const m of t.matchAll(/@Input\s*\(/g)) {
    const args = inside(t, m.index + m[0].length - 1), after = m.index + m[0].length + args.length + 1;
    const f = field(after);
    if (!f) continue;
    const alias = /^\s*['"]([\w-]+)['"]/.exec(args)?.[1] ?? (optionOf(args, 'alias') ? unq(optionOf(args, 'alias')) : null);
    const accessor = /^\s*(?:(?:public|protected|override)\s+)*(get|set)\s/.exec(t.slice(after))?.[1];
    // A setter's type is its parameter's, a getter's what it returns, and neither has a default of its own.
    const { type, value } = accessor === 'set' ? { type: /\(\s*\w+\s*:\s*([^)]+)\)/.exec(t.slice(after))?.[1] ?? '', value: '' }
      : accessor === 'get' ? { type: /\)\s*:\s*([^{]+)\{/.exec(t.slice(after))?.[1] ?? '', value: '' } : fieldAfter(t, after + f[0].length);
    put(props, alias ?? f[1], { type, value, required: /\brequired\s*:\s*true\b/.test(args) ? true : null });
  }
  // name = input<T>(value) · input.required<T>() · model<T>(value)
  for (const m of t.matchAll(/(?:^|[\s;{])(?:(?:public|protected|readonly)\s+)*([A-Za-z_$][\w$]*)\s*=\s*(input|model)(\.required)?\s*(<)?/g)) {
    let i = m.index + m[0].length - (m[4] ? 1 : 0), type = '';
    if (m[4]) { type = inside(t, i); i += type.length + 2; }
    const paren = t.indexOf('(', i);
    if (paren < 0 || t.slice(i, paren).trim()) continue;
    const args = inside(t, paren);
    const first = args.slice(0, topLevel(args, ',') >= 0 ? topLevel(args, ',') : undefined).trim();
    const opts = /\{[\s\S]*\}/.exec(args.slice(first.length))?.[0] ?? (first.startsWith('{') ? first : '');
    const name = optionOf(opts, 'alias') ? unq(optionOf(opts, 'alias')) : m[1];
    put(props, name, { type, value: m[3] || first.startsWith('{') ? '' : first, required: m[3] ? true : null });
    if (m[2] === 'model') events.push(`${name}Change`);
  }
  // @Output() name = new EventEmitter<T>() · @Output('alias') · name = output<T>() · outputFromObservable(…)
  for (const m of t.matchAll(/@Output\s*\(/g)) {
    const args = inside(t, m.index + m[0].length - 1), f = field(m.index + m[0].length + args.length + 1);
    if (f) events.push(/^\s*['"]([\w-]+)['"]/.exec(args)?.[1] ?? f[1]);
  }
  for (const m of t.matchAll(/(?:^|[\s;{])(?:(?:public|protected|readonly)\s+)*([A-Za-z_$][\w$]*)\s*=\s*(?:output|outputFromObservable)\s*[<(]/g)) events.push(m[1]);
  // inputs: ['size', 'label: ariaLabel'] in the component's own metadata.
  const meta = componentMeta(t);
  for (const m of (/\binputs\s*:\s*\[([^\]]*)\]/.exec(meta)?.[1] ?? '').matchAll(/['"]([\w-]+)(?:\s*:\s*([\w-]+))?['"]/g)) put(props, m[2] ?? m[1]);
  for (const m of (/\boutputs\s*:\s*\[([^\]]*)\]/.exec(meta)?.[1] ?? '').matchAll(/['"]([\w-]+)(?:\s*:\s*([\w-]+))?['"]/g)) events.push(m[2] ?? m[1]);
  return { props, events };
}
// The doc comment right above the component's class.
const classDoc = (text) => /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*(?:@\w+\s*\((?:[^()]|\([^()]*\))*\)\s*)*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s/.exec(String(text ?? ''))?.[1] ?? '';
const componentMeta = (t) => { const m = /@Component\s*\(\s*\{/.exec(t); return m ? inside(t, m.index + m[0].length - 1) : ''; };

// The template text: Lit's html`` (the one render() returns first, else the first in the file), Angular's template or
// the file its templateUrl names.
export function templateOf(file, text, read = null) {
  const t = asWritten(file, text);
  const kind = classKind(file, t);
  if (kind === 'lit') {
    const r = /\brender\s*\(\s*\)\s*(?::\s*[\w.<>| ]+)?\s*\{/.exec(t);
    const scope = r ? inside(t, r.index + r[0].length - 1) : t;
    const drawn = (s) => [...s.matchAll(/\bhtml\s*`/g)].map((m) => templateLiteral(s, m.index + m[0].length - 1));
    const all = drawn(scope);
    // What render() leaves to methods of its own (return this.href ? this.asLink(c) : this.asButton(c)) is its template too.
    const seen = new Set(['render']), calls = (s) => [...s.matchAll(/\bthis\.([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]);
    for (const queue = calls(scope); r && queue.length;) {
      const name = queue.shift();
      if (seen.has(name)) continue;
      seen.add(name);
      const def = new RegExp(`(?:^|[\\s;}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\([^()]*\\)\\s*(?::\\s*[\\w.<>| ]+)?\\s*\\{`).exec(t);
      if (!def) continue;
      const body = inside(t, def.index + def[0].length - 1), own = drawn(body);
      if (own.length) { all.push(...own.filter((x) => !all.some((y) => y.includes(x)))); queue.push(...calls(body)); }
    }
    return all.join('\n');
  }
  if (kind === 'web component') {
    // What it writes into itself or its shadow root: innerHTML = `…`, a <template>'s innerHTML, insertAdjacentHTML.
    const all = [...t.matchAll(/\b(?:innerHTML\s*=|insertAdjacentHTML\s*\([^,]*,)\s*`/g)].map((m) => templateLiteral(t, m.index + m[0].length - 1));
    return all.join('\n');
  }
  if (kind === 'angular') {
    const meta = componentMeta(t);
    const inline = /\btemplate\s*:\s*(`)/.exec(meta);
    if (inline) return templateLiteral(meta, inline.index + inline[0].length - 1);
    const quoted = /\btemplate\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(meta);
    if (quoted) return quoted[2];
    const url = /\btemplateUrl\s*:\s*['"]([^'"]+)['"]/.exec(meta)?.[1];
    if (!url) return '';
    const path = resolve(isAbsolute(String(file)) ? dirname(String(file)) : resolve(process.cwd(), dirname(String(file))), url);
    try { return (read ?? ((p) => readFileSync(p, 'utf8')))(path) ?? ''; } catch { return ''; }
  }
  return '';
}
// A template literal from its opening backtick, with each ${…} kept as written.
const templateLiteral = (s, open) => s.slice(open + 1, closeOf(s, open));

// The attributes of each <slot> a text writes, what stands in ${…} left out: a listener before the name
// (@slotchange=${(e) => this.fill(e)}) holds a > of its own, which never ends the tag.
function slotTags(text) {
  const out = [];
  for (const m of text.matchAll(/<slot(?=[\s/>])/g)) {
    let attrs = '';
    for (let i = m.index + m[0].length, depth = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '$' && text[i + 1] === '{') { depth++; i++; if (depth === 1) attrs += '${'; continue; }
      if (depth) { if (c === '{') depth++; else if (c === '}' && --depth === 0) attrs += '}'; continue; }
      if (c === '>') break;
      attrs += c;
    }
    out.push(attrs);
  }
  return out;
}

// What a template holds: Lit's <slot> (named or the default), Angular's <ng-content>, named by its select. selects: each
// <ng-content>'s select as written; dynamic: one whose name is only known when it runs.
function slotsIn(tpl, kind) {
  const named = new Map(), selects = [];
  let hasDefault = false, dynamic = false;
  if (kind === 'angular') {
    for (const m of tpl.matchAll(/<ng-content\b([^>]*)>/g)) {
      const sel = /\bselect\s*=\s*(['"])((?:(?!\1).)+)\1/.exec(m[1])?.[2];
      if (!sel || sel.trim() === '*') { hasDefault = true; continue; }
      selects.push(sel);
      const name = selectorName(sel);
      if (!named.has(norm(name))) named.set(norm(name), name);
    }
  } else {
    for (const attrs of slotTags(tpl)) {
      const name = /(?:^|\s)name\s*=\s*(['"])([^'"]*)\1/.exec(attrs)?.[2] ?? /(?:^|\s)name\s*=\s*([^\s"'>/]+)/.exec(attrs)?.[1] ?? '';
      if (name.includes('${')) dynamic = true;
      else if (name) named.set(name, name);   // as written: the browser tells Header from header
      else hasDefault = true;
    }
  }
  return { named: [...named.values()], default: hasDefault, selects, dynamic };
}

// Whether an <ng-content select="…"> takes an element, as Angular projects it: by its element, its classes and its
// attributes (one bound, [icon]="…", among them), what a :not(…) rules out left out. element: { tag, attrs: [{ raw,
// value }] }. null when the element's classes are only known when it runs, or the select is written in a way not read.
export function picksContent(select, element) {
  const plain = (raw) => String(raw ?? '').replace(/^\[\((.+)\)\]$|^\[(.+)\]$|^\((.+)\)$|^\*(.+)$/, (_, a, b, c, d) => a ?? b ?? c ?? d);
  const attrs = (element.attrs ?? []).map((a) => ({ name: plain(a.raw), raw: String(a.raw ?? ''), value: typeof a.value === 'string' ? a.value : '' }));
  const classes = new Set(attrs.filter((a) => a.raw === 'class').flatMap((a) => a.value.split(/\s+/)));
  const boundClass = attrs.some((a) => /^(class|ngclass)(\.|$)/i.test(a.name) && a.raw !== 'class') || attrs.some((a) => a.raw === 'class' && /\{\{/.test(a.value));
  const one = (compound) => {
    let rest = compound.trim(), unsure = false;
    for (let not = /:not\(([^()]*)\)/.exec(rest); not; not = /:not\(([^()]*)\)/.exec(rest)) {
      const inner = one(not[1]);
      if (inner === true) return false;
      if (inner === null) unsure = true;
      rest = rest.replace(not[0], '');
    }
    const parts = rest.match(/\[[^\]]*\]|\.[\w-]+|[A-Za-z][\w-]*|\*/g) ?? [];
    if (parts.join('') !== rest) return null;   // a descendant, a sibling: written in a way not read
    for (const p of parts) {
      if (p === '*') continue;
      if (p[0] === '.') { if (!classes.has(p.slice(1))) { if (boundClass) unsure = true; else return false; } continue; }
      if (p[0] === '[') {
        const m = /^\[\s*([\w.:-]+)\s*(?:=\s*['"]?([^'"\]]*)['"]?\s*)?\]$/.exec(p);
        if (!m) return null;
        const had = attrs.filter((a) => a.name.toLowerCase() === m[1].toLowerCase());
        if (!had.length) return false;
        if (m[2] != null && !had.some((a) => a.value === m[2])) { if (had.some((a) => a.raw !== a.name || /\{\{/.test(a.value))) unsure = true; else return false; }
        continue;
      }
      if (p.toLowerCase() !== String(element.tag ?? '').toLowerCase()) return false;
    }
    return unsure ? null : true;
  };
  const says = String(select ?? '').split(',').map((x) => x.trim()).filter(Boolean).map(one);
  return says.includes(true) ? true : says.includes(null) ? null : false;
}

// What the code says of each prop, in the comment right above it (over its decorator, when it has one).
// → Map(normalised name → the comment's words), read with commentWords.
export function classPropComments(text, commentWords) {
  const out = new Map();
  const re = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/|(?:^[ \t]*\/\/[^\n]*\n)+)\s*(?:@(?:property|Input)\s*\((?:[^()]|\([^()]*\))*\)\s*)?(?:(?:public|protected|override|declare|accessor|readonly)\s+)*(?:set\s+)?['"]?([A-Za-z_$][\w$]*)['"]?\s*[!?]?\s*[:=(]/gm;
  for (const m of String(text ?? '').matchAll(re)) {
    const words = commentWords(m[1]);
    if (words && !out.has(norm(m[2]))) out.set(norm(m[2]), words);
  }
  return out;
}

// The name a select gives the content it picks: [slot=icon] → icon, else the attribute it asks for ([matChipAvatar];
// the last when one part asks for two, [matButtonIcon][iconPositionEnd]), else its class (.hint), else its element.
// What a part rules out (:not(…)) never names it.
export function selectorName(sel) {
  const s = String(sel ?? '').trim();
  const slot = /\[\s*slot\s*=\s*['"]?([\w-]+)['"]?\s*\]/.exec(s)?.[1];
  if (slot) return slot;
  const parts = s.split(',').map((p) => p.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '').trim()).filter(Boolean);
  for (const p of parts) { const attrs = [...p.matchAll(/\[\s*([\w-]+)/g)].map((m) => m[1]); if (attrs.length) return attrs.at(-1); }
  for (const p of parts) { const c = /\.([\w-]+)/.exec(p)?.[1]; if (c) return c; }
  return /^[a-z][\w-]*/.exec(parts[0] ?? '')?.[0] ?? s;
}

// The classes a component's own class stands on: each one it extends that is the project's own (imported from a path that
// starts with a dot, or from an installed package by the whole path of its file), three up at most, nearest first; and why the line stops short of the platform's or the framework's
// own class, when it does (a mixin, a class from a package, a file that cannot be read). → { list: [{ file, text }], stops }
// A package's file a class is imported from by its whole path ('@acme/elements/base.js'), as Node finds it: the installed
// packages of the folder the import stands in, then of each one above it. A monorepo's own packages are links there.
function inPackage(spec, from) {
  if (!/^(?:@[^/]+\/)?[^/]+\/./.test(spec)) return null;
  for (let dir = from; ; dir = dirname(dir)) {
    const p = join(dir, 'node_modules', spec);
    for (const f of [p, `${p}.js`, `${p}.mjs`, `${p}.ts`]) if (existsSync(f)) { try { return realpathSync(f); } catch { return f; } }
    if (dirname(dir) === dir) return null;
  }
}
const PLATFORM = /^(?:LitElement|ReactiveElement|UpdatingElement|HTML[A-Za-z]*Element)$/;
export function ancestors(file, text, read) {
  const list = [], seen = new Set(), reader = read ?? ((p) => readFileSync(p, 'utf8'));
  let at = file, t = blank(asWritten(file, text));
  for (;;) {
    const ext = /\bclass\s+(?:[A-Z]\w*)?\s*(?:<[^>{]*>)?\s*extends\s+([^{]+?)\s*(?:\bimplements\b[^{]*)?\{/.exec(t)?.[1]?.trim();
    if (!ext) return { list, stops: null };
    const mixed = /\(/.test(ext), base = /([A-Z]\w*)\s*(?:<[\s\S]*>)?\s*\)*$/.exec(ext)?.[1] ?? null;
    if (!mixed && base && PLATFORM.test(base)) return { list, stops: null };
    const stops = `it extends ${ext.replace(/\s+/g, ' ').slice(0, 60)}`;
    const from = base && new RegExp(`import\\s*(?:type\\s*)?\\{[^}]*\\b${base}\\b[^}]*\\}\\s*from\\s*['"]([^'"]+)['"]|import\\s+${base}\\s+from\\s*['"]([^'"]+)['"]`).exec(t);
    const spec = from?.[1] ?? from?.[2];
    if (!spec || !at || list.length >= 3) return { list, stops };
    const here = dirname(isAbsolute(String(at)) ? String(at) : resolve(process.cwd(), String(at))), local = spec.startsWith('.');
    const place = local ? resolve(here, spec) : inPackage(spec, here);
    if (!place) return { list, stops };
    const stem = place.replace(/\.(js|mjs|ts|mts)$/, '');
    let next = null;
    for (const p of [`${stem}.ts`, `${stem}.js`, `${stem}.mts`, `${stem}.mjs`, join(stem, 'index.ts'), join(stem, 'index.js')]) {
      if (seen.has(p)) continue;
      let src = null;
      try { src = reader(p); } catch { /* not this one */ }
      if (!src) continue;
      seen.add(p);
      // A package's file that only hands the class on is not the class: what it holds is not known from it.
      const whole = asWritten(p, src);
      if (local || new RegExp(`\\bclass\\s+${base}\\b`).test(whole)) next = { file: p, text: whole };
      break;
    }
    if (!next) return { list, stops };
    list.push(next);
    // A mixin around the project's own class still adds what its own file says, which is not read here.
    if (mixed) return { list: [...list, ...ancestors(next.file, next.text, read).list].slice(0, 3), stops };
    at = next.file; t = blank(next.text);
  }
}

// What each class in that line declares of its own.
const ownApi = (t, kind) => (kind === 'lit' ? { props: litProps(t), events: litEvents(t) } : kind === 'web component' ? { props: elementProps(t), events: litEvents(t) } : angularProps(t));

// The body of the class a file declares (its first), and the names it declares at its own level: fields, accessors and
// methods, and what its constructor sets on itself.
function classMembers(t) {
  const out = new Set();
  for (const m of t.matchAll(/\bclass\b[^{;]*\{/g)) {
    const body = inside(t, m.index + m[0].length - 1);
    let depth = 0, own = '';
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (QUOTES.has(c)) { const end = closeOf(body, i); if (!depth) own += ' '; i = end; continue; }
      if ('{[('.includes(c)) { if (!depth) own += c; depth++; continue; }
      if ('}])'.includes(c)) { depth--; if (!depth) own += c + (c === '}' ? '\n' : ''); continue; }
      if (!depth) own += c;
    }
    for (const f of own.matchAll(/(?:^|[;}\n)])\s*(?:@[\w.]+(?:\(\))?\s*)*(?:(?:public|private|protected|static|override|declare|accessor|readonly|async|get|set)\s+)*([A-Za-z_$][\w$]*)\s*(?=[?!:=;({<\n]|$)/g)) out.add(f[1]);
  }
  for (const m of t.matchAll(/\bthis\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) out.add(m[1]);
  return out;
}
// A plain custom element's props: each attribute it watches (observedAttributes), read as the property its accessor
// gives it (a kebab name as camelCase), a yes-or-no where its accessor asks hasAttribute or toggles it; and each public
// accessor pair (get x / set x) besides, as Lit's are read. Which attributes it reflects is said, so a drawing sets them.
function elementProps(t) {
  const props = {};
  const listed = /static\s+(?:get\s+observedAttributes\s*\(\s*\)\s*\{\s*return\s*|observedAttributes\s*=\s*)\[([^\]]*)\]/.exec(t)?.[1] ?? '';
  const camel = (a) => a.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  for (const m of listed.matchAll(/['"`]([\w-]+)['"`]/g)) {
    const attr = m[1], name = camel(attr);
    const getter = new RegExp(`\\bget\\s+${name}\\s*\\(\\s*\\)\\s*(?::[^{]*)?\\{`).exec(t);
    const body = getter ? inside(t, getter.index + getter[0].length - 1) : '';
    const yesNo = new RegExp(`hasAttribute\\(\\s*['"\`]${attr}['"\`]`).test(body) || new RegExp(`toggleAttribute\\(\\s*['"\`]${attr}['"\`]`).test(t);
    put(props, name, { type: getter ? (/\)\s*:\s*([^{]+)\{/.exec(t.slice(getter.index, getter.index + getter[0].length))?.[1] ?? '') : '', declared: yesNo ? 'boolean' : 'string' });
    props[name].attribute = attr;
    // Its value where the attribute is not there (getAttribute('size') ?? 'm'), and a type it says itself. An attribute
    // is text until its accessor says otherwise, so one that says nothing is only taken for text.
    const def = new RegExp(`getAttribute\\(\\s*['"\`]${attr}['"\`]\\s*\\)\\s*(?:\\?\\?|\\|\\|)\\s*(['"\`][^'"\`$]*['"\`]|-?\\d+(?:\\.\\d+)?)\\s*[;})\\n]`).exec(body)?.[1];
    if (def) put(props, name, { value: def });
    if (yesNo && !typeTextOf(props[name])) noteTypeText(props[name], 'boolean');
  }
  for (const m of t.matchAll(/(?:^|\n)\s*(?:public\s+)?get\s+([a-zA-Z][\w$]*)\s*\(\s*\)\s*(?::\s*([^{]+))?\{/g)) {
    if (props[m[1]] || !new RegExp(`\\bset\\s+${m[1]}\\s*\\(`).test(t)) continue;
    put(props, m[1], { type: m[2] ?? '' });
  }
  return props;
}
// Sent through a helper of the system's own too: this.dispatch({ eventName: 'submit', … }).
const litEvents = (t) => [...t.matchAll(/new\s+(?:CustomEvent|Event)\s*(?:<[^>]*>)?\s*\(\s*['"`]([\w:-]+)['"`]/g), ...t.matchAll(/\bthis\.emit\s*\(\s*['"`]([\w:-]+)['"`]/g), ...t.matchAll(/\.(?:dispatch|emit|fire|send)\w*\s*\(\s*\{(?:[^{}]|\{[^{}]*\})*?\b(?:eventName|eventType)\s*:\s*['"`]([\w:-]+)['"`]/g)].map((m) => m[1]);

// A prop's words where the code writes a name for them (type = TILE_KIND.PLAIN, size: TileSize): the options and the
// default the name stands for, read from where it is said (named-values.mjs). One that is not words stays as written.
function said(props, file, text, read) {
  for (const e of Object.values(props)) {
    const at = /^([A-Za-z_$][\w$]*)(?:\.([\w$]+)|\[\s*['"]([^'"]+)['"]\s*\])?$/.exec(String(e.defaultExpression ?? '').replace(/\s+as\s+[\w$.<>\s]+$/, '').trim());
    if (at && !/^(undefined|null|this|true|false)$/.test(at[1])) {
      const v = namedValues(file, text, at[1], { read }), key = at[2] ?? at[3], word = key ? v?.values?.[key] : v?.value;
      if (word != null) { e.default = word; delete e.defaultExpression; if (key && !e.options) e.options = [...new Set(Object.values(v.values))]; }
    }
    const type = !e.options && /^([A-Za-z_$][\w$]*)(?:\s*\|\s*(?:undefined|null))*$/.exec(String(typeTextOf(e) ?? '').trim())?.[1];
    if (type && !/^(string|boolean|number|any|unknown|object|never|void|undefined|null|String|Boolean|Number|Object|Array|Date|Function)$/.test(type)) {
      const v = namedValues(file, text, type, { read }), words = v?.options ?? (v?.values && Object.values(v.values));
      if (words) e.options = [...new Set(words)];
    }
    // A type made of several names, or of a list's members (Tone | 'quiet', (typeof SIZES)[number], TileSpec['kind']), and
    // one only the declarations beside a published script still have.
    const whole = String(typeTextOf(e) ?? '').replace(/\s+/g, ' ').trim();
    if (!e.options && /[A-Z]/.test(whole)) {
      const beside = typesBeside(file);
      for (const [f, t] of [[file, text], ...(beside ? [[beside, readFileSync(beside, 'utf8')]] : [])]) {
        const list = listOf(whole, t, f), words = list?.filter(Boolean), open = openOf(list);
        // One that takes a yes or no, a number or an object beside its words is said as written, whole.
        if (words?.length && !open?.some((k) => !/^(?:text|unread)$/.test(k))) { e.options = words; if (open) e.open = open; if (!open?.includes('unread')) break; }
      }
    }
    if (e.options && !e.type) e.type = 'string';
    // What is no plain kind and no list is said as the code writes it, rather than not at all.
    if (whole && (!e.type || (e.type === 'number' && /^-?\d[\d.]*(?:\s*\|\s*(?:-?\d[\d.]*|undefined|null))*$/.test(whole)))) e.type = whole;
  }
  return props;
}

// The element a component draws as itself: Lit's custom element tag, Angular's selector.
function tagOf(t, kind, file = null, read = null) {
  // Begun with a prefix its library keeps in one place (`${prefix}-tile`).
  const built = kind === 'angular' ? null : /(?:@customElement|customElements\.define)\s*\(\s*`([^`]+)`/.exec(t)?.[1];
  if (built) {
    const whole = built.replace(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g, (all, n) => namedValues(file, t, n, { read })?.value ?? all);
    if (/^[a-z][\w]*-[\w-]*$/.test(whole)) return whole;
  }
  if (kind === 'lit' || kind === 'web component') return /@tag(?:name)?\s+([a-z][\w]*-[\w-]*)/.exec(classDoc(t))?.[1] ?? /@customElement\s*\(\s*['"]([\w-]+)['"]/.exec(t)?.[1] ?? /customElements\.define\s*\(\s*['"]([\w-]+)['"]/.exec(t)?.[1] ?? null;
  return /\bselector\s*:\s*['"`]([^'"`]+)['"`]/.exec(componentMeta(t))?.[1]?.split(',')[0].trim() ?? null;
}

// Why a class's slots may be more than its own template shows, null when it shows them all.
function slotsUnread(t, kind, tpl, chain, slots) {
  if (kind === 'angular') {
    if (tpl) return null;
    const meta = componentMeta(t);
    return /\btemplateUrl\s*:/.test(meta) ? 'its template file could not be read' : /\btemplate\s*:\s*(?:``|''|"")/.test(meta) ? null : 'its template could not be read';
  }
  if (slots.dynamic) return 'a slot\'s name is only known when it runs';
  if (/\bslotAssignment\s*:\s*['"`]manual['"`]/.test(t)) return 'it fills its slots by hand';
  if (/createElement\s*\(\s*['"`]slot['"`]\s*\)/.test(t)) return 'it makes a slot by hand';
  const all = [t, ...chain.list.map((x) => blank(x.text))].join('\n');
  if (!(kind === 'lit' ? /\bhtml\s*`/ : /<[a-z][\w-]*[\s/>]/).test(all)) return chain.stops ?? 'its template could not be read';
  // A piece of its template another file writes: a function it imports, or one of a class that was not read.
  const has = (n) => new RegExp(`(?:^|[\\s;}])(?:(?:public|protected|private|override|static|async|get)\\s+)*${n}\\s*(?:[(=:<]|$)`, 'm').test(all);
  for (const m of tpl.matchAll(/\$\{[^}`]*?\b(this\.)?([A-Za-z_$][\w$]*)\s*\(/g)) {
    if (m[1]) { if (chain.stops && !has(m[2])) return chain.stops; continue; }
    const from = new RegExp(`import\\s*(?:[\\w$]+\\s*,\\s*)?\\{[^}]*\\b${m[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^}]*\\}\\s*from\\s*['"](\\.[^'"]+)['"]`).exec(t)?.[1];
    if (from) return `part of its template is in ${from}`;
  }
  if (kind === 'web component' && (/\binnerHTML\s*=\s*(?!['"`])[A-Za-z_$]/.test(t) || /\bimport\b[^;]*\btemplate\w*\b[^;]*\bfrom\s*['"]\./i.test(t))) return 'its template comes from elsewhere';
  if (chain.stops && !/\brender\s*\(/.test(t) && kind === 'lit') return chain.stops;
  return null;
}

export function classComponentApi(file, text, { template = null, read = null } = {}) {
  text = asWritten(file, text);
  const kind = classKind(file, text);
  if (!kind) return null;
  const t = blank(text);
  const tpl = template ?? templateOf(file, text, read);
  const chain = ancestors(file, text, read), unsure = new Set();
  // From the farthest class to the component's own: a prop it declares itself wins, and a value it only sets again
  // (this.size = 'l' in its constructor, override size = 'l') is the default of the one it inherits.
  let props = {}, events = [];
  for (const { file: from, text: one } of [...chain.list.map((x) => ({ file: x.file, text: blank(x.text) })).reverse(), { file, text: t }]) {
    const own = ownApi(one, kind);
    if (kind !== 'angular') {
      const ctor = /\bconstructor\s*\([^)]*\)\s*\{/.exec(one);
      if (ctor) for (const m of inside(one, ctor.index + ctor[0].length - 1).matchAll(/this\.([A-Za-z_$][\w$]*)\s*=\s*([^;\n]+)/g)) {
        if (props[m[1]] && !own.props[m[1]]) { const e = noteTypeText({ ...props[m[1]] }, typeTextOf(props[m[1]]) ?? ''); delete e.default; delete e.defaultExpression; props = { ...props, [m[1]]: e }; put(props, m[1], { value: m[2] }); }
      }
    }
    for (const n of Object.keys(props)) if (!own.props[n] && new RegExp(`(?:^|[;}\\n])\\s*(?:(?:public|protected|override|readonly)\\s+)*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(?::[^=;\\n]+)?=(?!=|>)`).test(one)) unsure.add(n);
    props = said({ ...props, ...own.props }, from, one, read);
    events = [...events, ...own.events];
  }
  // What the class's own doc comment says it sends and holds (@event, @fires, @slot), the tags a manifest is built from.
  const doc = classDoc(text);
  for (const m of doc.matchAll(/@(?:event|fires)\s+(?:\{[^}]*\}\s*)?([\w:-]+)/g)) if (!/^\{/.test(m[1])) events.push(m[1]);
  const docSlots = [...doc.matchAll(/@slot\s+(?!-)([\w-]+)/g)].map((m) => m[1]), docDefault = /@slot\s+-/.test(doc);
  const tag = tagOf(t, kind, file, read);
  // Every slot the file writes, a part drawn by a method of its own among them (renderHeader() { return html`…` }), and
  // those of the class it extends where it draws through it. A manifest reads the same ones.
  const read1 = (x) => slotsIn(kind === 'angular' ? withoutComments(tpl) : withoutComments(x), kind);
  const slots = read1(t);
  const through = kind !== 'angular' && chain.list.length && (!tpl || /\bsuper\.render\b/.test(t) || [...tpl.matchAll(/\bthis\.([A-Za-z_$][\w$]*)\s*\(/g)].some((m) => !classMembers(t).has(m[1])));
  if (through) for (const x of chain.list) { const up = read1(blank(x.text)); for (const n of up.named) if (!slots.named.some((y) => norm(y) === norm(n))) slots.named.push(n); slots.default ||= up.default; slots.dynamic ||= up.dynamic; }
  for (const n of docSlots) if (!slots.named.some((x) => norm(x) === norm(n))) slots.named.push(n);
  if (docDefault) slots.default = true;
  // One that draws into itself and has nothing of its own to draw (a column) holds what a page puts in it.
  if (kind === 'lit' && /\bcreateRenderRoot\s*\([^)]*\)[^{]*\{\s*return\s+this\b/.test(t) && !/\brender\s*\(/.test(t)) slots.default = true;
  // Content it finds by itself (querySelector('[slot=icon]')) is a place it has, though no <slot> of that name stands.
  const looked = kind === 'angular' ? [] : [...t.matchAll(/\[\s*slot\s*=\s*['"]?([\w-]+)['"]?\s*\]/g)].map((m) => m[1]).filter((n) => !slots.named.includes(n));
  const several = [...t.matchAll(/@Component\s*\(|@customElement\s*\(|\bcustomElements\.define\s*\(/g)].length > 1;
  const more = kind === 'angular' && /\bhostDirectives\s*:/.test(componentMeta(t)) ? 'its host directives add inputs of their own' : /static\s+(?:get\s+)?properties\b[^;]*?\{\s*(?:return\s*\{)?[^}]*\.\.\./.test(t) ? 'its properties take in others by name' : null;
  const unread = { props: chain.stops ?? more, slots: slotsUnread(t, kind, tpl, chain, slots) ?? (looked.length ? `it looks for its content itself ([slot=${looked[0]}])` : null) };
  const members = new Set([t, ...chain.list.map((x) => blank(x.text))].flatMap((x) => [...classMembers(x), ...[...x.matchAll(/\battribute\s*:\s*['"`]([\w-]+)['"`]/g)].map((m) => m[1])]));
  for (const m of String(text).matchAll(/@(?:prop|property|attr|attribute)\s+(?:\{[^}]*\}\s*)?\[?([A-Za-z_$][\w$-]*)/g)) members.add(m[1]);
  return { props, slots: { named: slots.named, default: slots.default }, events: [...new Set(events)], kind, ...(tag ? { tag } : {}),
    ...(kind === 'angular' ? { selects: slots.selects } : {}), unread, members, unsure: several ? true : unsure };
}

// A template with its <!-- … --> comments cut, each read from its opening to its close (an unclosed one runs to the end).
function withoutComments(tpl) {
  let out = '', i = 0;
  for (let at = tpl.indexOf('<!--'); at !== -1; at = tpl.indexOf('<!--', i)) {
    out += tpl.slice(i, at);
    const end = tpl.indexOf('-->', at + 4);
    i = end === -1 ? tpl.length : end + 3;
  }
  return out + tpl.slice(i);
}

// The element a web component defines (acme-tile), null for any other file.
export function elementOf(file, text) {
  const kind = classKind(file, text);
  return kind && kind !== 'angular' ? classComponentApi(file, text)?.tag ?? registeredTag(file, String(file).split(/[\\/]/).pop().replace(/\.[^.]+$/, '')) ?? null : null;
}

// Whether a class is a component's own: its words, less the prefix each has (acme-card and acme-c-card, or card).
export const isOwnClass = (cls, tag) => { const w = String(tag ?? '').split('-').slice(1).join('-'); return !!w && (cls === tag || cls === w || cls.endsWith(`-${w}`)); };

// The class a web component carries. The first element its file writes may be one of its parts, drawn into a name of its
// own before the template that holds it (when = html`<time class="acme-entry__date">`), or stand before the element
// with its class (a skip link, a scroll area). Then the class its name says is its own, where the file gives it to an
// element or joins it with modifiers, and else the one class the file joins with modifiers of its own.
export function classRootClass(file, text, read = null) {
  const drawn = drawnRootClass(file, text, read), kind = classKind(file, asWritten(file, text));
  if (!kind || kind === 'angular') return drawn;
  const tag = elementOf(file, text), t = asWritten(file, text);
  if (!tag || drawn && isOwnClass(drawn, tag)) return drawn;
  const given = [...t.matchAll(/\(\s*(['"])([A-Za-z_][\w-]*)\1\s*,\s*\{/g)].map((m) => m[2]);
  for (const m of t.matchAll(/\sclass\s*=\s*(["'])([^"'`]*)\1/g)) given.push(...m[2].split(/\s+/).filter((c) => /^-?[A-Za-z_][\w-]*$/.test(c)));
  const own = given.filter((c) => isOwnClass(c, tag)).sort((a, b) => a.length - b.length)[0];
  if (own) return own;
  return drawn && /__/.test(drawn) ? joinedClass(t) ?? drawn : drawn;
}
// The one class a file joins with modifiers of that class ('tile', { 'tile--wide': … }), null for none or several.
const joinedClass = (text) => {
  const joins = new Set([...text.matchAll(/\(\s*(['"])([A-Za-z_][\w-]*)\1\s*,\s*\{[^{}]*?['"]\2--/g)].map((m) => m[2]));
  return joins.size === 1 ? [...joins][0] : null;
};

// The class its first element carries: Angular's host class, else the first class its template's first element
// carries (a Lit component's own element is its tag, styled through :host, so its first element is what carries one).
function drawnRootClass(file, text, read = null) {
  text = asWritten(file, text);
  const kind = classKind(file, text);
  if (!kind) return null;
  const host = kind === 'angular' ? /\bhost\s*:\s*\{[^}]*?['"]?class['"]?\s*:\s*['"]([^'"]+)['"]/.exec(componentMeta(blank(text)))?.[1] : null;
  const first = (s) => String(s ?? '').split(/\s+/).find((c) => /^-?[A-Za-z_][\w-]*$/.test(c)) ?? null;
  if (host && first(host)) return first(host);
  // The class of a component drawn by a method of its own (render() { return this.asButton(classes) }): the one call in the
  // file that joins a class with modifiers of that class ('tile', { 'tile--wide': … }).
  const joined = () => joinedClass(text);
  const tpl = withoutComments(templateOf(file, text, read));
  // Its first element, a tag chosen at render (<${tag}) among them, its attributes read past the ${…} they hold.
  // A <slot> is the content a person puts in, never the component's own element.
  const open = /<(?!slot[\s>])(?:[a-z][\w-]*|\$\{[^}]*\})[\s>]/.exec(tpl);
  if (!open) return kind === 'lit' ? joined() : null;
  let i = open.index + open[0].length, attrs = '';
  for (let depth = 0; i < tpl.length; i++) { const c = tpl[i]; if (c === '{') depth++; else if (c === '}') depth--; else if (c === '>' && depth <= 0) break; attrs += c; }
  // class=${classMap({ button: true, … })}: the first class it always sets.
  const mapped = /(?:^|\s)class\s*=\s*["']?\$\{\s*classMap\s*\(\s*\{\s*['"]?([A-Za-z_][\w-]*)['"]?\s*:\s*true\b/.exec(attrs);
  if (mapped) return mapped[1];
  // class=${classes}, a name given just above from a call that joins classes (classes = join('tile', { … })): the first
  // class that call always sets, which is the plain string it opens with.
  const held = /(?:^|\s)class\s*=\s*["']?\$\{\s*([A-Za-z_$][\w$]*)\s*\}/.exec(attrs)?.[1];
  if (held) {
    const call = [...text.matchAll(new RegExp(`(?:^|[^\\w$.])${held.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*[\\w$.]+\\(\\s*(['"])([^'"]+)\\1`, 'g'))].map((m) => first(m[2])).filter(Boolean);
    if (call.length && new Set(call).size === 1) return call[0];
    if (joined()) return joined();
  }
  const own = /(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
  // Its static classes only: one written with ${…} (acmeButton--${tone}) is a modifier, never the component's name.
  return own ? first(String(own[1] ?? own[2]).replace(/\S*\$\{[^}]*\}\S*/g, ' ')) : null;
}
