// page-markup.mjs - a page file read as its markup, its script and what it imports, for whatever judges it (page-check.mjs,
// side-by-side.mjs). It reads and decides nothing, and it imports no part that judges, so anything can read a page
// without the modules loading one another in a loop.
import { readFileSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { classKind } from './class-components.mjs';

const camel = (s) => String(s).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

// A .ts or .js file is read by its class when its text is given: an Angular component's template is Angular's own,
// a Lit component's or a plain custom element's markup is HTML with custom elements. Only one with neither is JSX.
export function syntaxOf(file, text = null) {
  const ext = extname(String(file)).toLowerCase();
  if (text != null && /^\.(m?js|ts)$/.test(ext)) {
    const kind = classKind(String(file), String(text));
    if (kind === 'angular') return 'angular';
    if (kind === 'lit' || kind === 'web component') return 'html';
  }
  return ext === '.vue' ? 'vue' : ext === '.svelte' ? 'svelte' : /^\.(jsx|tsx|js|ts|mjs)$/.test(ext) ? 'jsx' : /^\.html?$/.test(ext) ? 'html' : null;
}

// ── Where the markup and the script are ─────────────────────────────────────────
export function splitSource(file, text, { read = (p) => readFileSync(p, 'utf8') } = {}) {
  const syntax = syntaxOf(file, text);
  const t = String(text ?? '');
  const lineAt = (i) => t.slice(0, i).split('\n').length;
  // What a template string writes, each part where it stands and every interpolation blanked, so its lines stay true:
  // one that is an attribute's value becomes a quoted value of its own length, so the attribute after it is still one.
  const keepOnly = (spans) => { const keep = new Array(t.length).fill(false); for (const [a, b] of spans) for (let i = a; i < b; i++) keep[i] = true; return [...t].map((c, i) => (keep[i] || c === '\n' ? c : ' ')).join('').replace(/(=\s*)?\$\{[^}]*\}/g, (x, eq) => (eq ? eq + '"' + '_'.repeat(x.length - eq.length - 2) + '"' : ' '.repeat(x.length))); };
  if (syntax === 'angular' && /^\.(m?js|ts)$/i.test(extname(String(file)))) {
    // An Angular component's template: its inline template, else the file its templateUrl names.
    const meta = /@Component\s*\(\s*\{[\s\S]*?\}\s*\)/.exec(t);
    const inline = meta && /\btemplate\s*:\s*(`[\s\S]*?`|'[^']*'|"[^"]*")/.exec(meta[0]);
    if (inline) { const at = meta.index + inline.index + inline[0].indexOf(inline[1]) + 1; return { syntax, markup: keepOnly([[at, at + inline[1].length - 2]]), line: 1, script: t }; }
    const url = meta && /\btemplateUrl\s*:\s*['"`]([^'"`]+)['"`]/.exec(meta[0])?.[1];
    if (url) { let markup = ''; try { markup = read(resolve(dirname(String(file)), url)); } catch { /* no template file: nothing to read */ } return { syntax, markup, line: 1, script: t }; }
    return { syntax, markup: '', line: 1, script: t };
  }
  if (syntax === 'html' && /^\.(m?js|ts)$/i.test(extname(String(file)))) {
    // A Lit component's html`` templates, and the markup a plain custom element writes into its shadow root.
    return { syntax, markup: templateMarkup(t).replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (x) => x.replace(/[^\n]/g, ' ')), line: 1, script: t };
  }
  const scripts = [...t.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]).join('\n');
  if (syntax === 'vue') {
    // The top-level <template> block, its own nested <template> tags counted.
    const open = /<template\b[^>]*>/i.exec(t);
    if (!open) return { syntax, markup: '', line: 1, script: scripts };
    let d = 1, j = open.index + open[0].length;
    const re = /<\/?template\b[^>]*>/gi;
    re.lastIndex = j;
    let m;
    while ((m = re.exec(t))) { if (m[0][1] === '/') { if (--d === 0) break; } else if (!m[0].endsWith('/>')) d++; }
    return { syntax, markup: t.slice(j, m ? m.index : t.length), line: lineAt(j), script: scripts };
  }
  if (syntax === 'svelte' || syntax === 'html') {
    const markup = t.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (x) => x.replace(/[^\n]/g, ' '));
    return { syntax, markup, line: 1, script: scripts };
  }
  return { syntax, markup: t, line: 1, script: t };
}

// The markup a class file writes in template strings, each piece where it stands and all else blank, so its lines stay
// true: a Lit component's html``, and what a plain custom element gives innerHTML. A template inside another's ${…} (a
// condition, a list) stays inside it, so what it holds keeps its real parent. A ${…} that is an attribute's value
// becomes a quoted value of its own length, any other a blank.
function templateMarkup(t) {
  const out = t.split('').map((c) => (c === '\n' ? c : ' '));
  // From the character after an opening backtick to its closing one. keep: this one is markup; bare: an untagged one in it is too.
  const template = (from, keep, bare) => {
    let i = from;
    for (; i < t.length && t[i] !== '`'; i++) {
      if (t[i] === '\\') { i++; continue; }
      if (t[i] !== '$' || t[i + 1] !== '{') { if (keep) out[i] = t[i]; continue; }
      const start = i, value = keep && /=\s*$/.test(t.slice(Math.max(from, i - 20), i));
      i = code(i + 2, keep && !value, bare);
      if (value) for (let k = start; k <= i && k < t.length; k++) if (t[k] !== '\n') out[k] = k === start || k === i ? '"' : '_';
    }
    return i;
  };
  // Code, to the } that ends it: its strings and comments passed over, its templates read.
  const code = (from, keep, bare) => {
    let depth = 0, i = from;
    for (; i < t.length; i++) {
      const c = t[i];
      if (c === '"' || c === "'") { for (i++; i < t.length && t[i] !== c && t[i] !== '\n'; i++) if (t[i] === '\\') i++; continue; }
      if (c === '/' && t[i + 1] === '*') { const e = t.indexOf('*/', i + 2); i = e < 0 ? t.length : e + 1; continue; }
      if (c === '`') { const tag = /([\w$.]*)\s*$/.exec(t.slice(Math.max(0, i - 40), i))[1]; i = template(i + 1, keep && (tag === 'html' || tag === 'svg' || (bare && !tag)), bare); continue; }
      if (c === '{') depth++;
      else if (c === '}' && depth-- === 0) break;
    }
    return i;
  };
  for (const re = /\bhtml\s*`|\.innerHTML\s*=\s*`/g; ;) { const m = re.exec(t); if (!m) break; re.lastIndex = template(m.index + m[0].length, true, m[0][0] === '.') + 1; }
  return out.join('');
}

// ── The markup reader ───────────────────────────────────────────────────────────
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'pre']);

// How each framework writes what a component is given. → { kind: prop|event|model|slot|slotTarget|directive|native, name, value, bound }
function attrKind(raw, value, syntax, hasValue) {
  const bound = value != null && /^\{[\s\S]*\}$/.test(value);
  const inner = bound ? value.slice(1, -1).trim() : value;
  if (syntax === 'vue') {
    if (/^(?::|v-bind:)/.test(raw)) return { kind: 'prop', name: camel(raw.replace(/^(?::|v-bind:)/, '').split('.')[0]), value, bound: true };
    if (/^(?:@|v-on:)/.test(raw)) return { kind: 'event', name: raw.replace(/^(?:@|v-on:)/, '').split('.')[0], value };
    if (/^v-model(?::|$)/.test(raw)) return { kind: 'model', name: camel(raw.split(':')[1]?.split('.')[0] ?? 'modelValue'), value };
    if (/^(?:#|v-slot(?::|$))/.test(raw)) return { kind: 'slot', name: raw.replace(/^(?:#|v-slot:?)/, '').split(/[.=]/)[0] || 'default' };
    if (/^v-/.test(raw)) return { kind: 'directive', name: raw };
  }
  if (syntax === 'svelte') {
    if (/^on:/.test(raw)) return { kind: 'event', name: raw.slice(3).split('|')[0], value };
    if (/^bind:/.test(raw)) return { kind: 'model', name: raw.slice(5), value };
    if (/^(?:let|use|transition|in|out|animate|class|style):/.test(raw)) return { kind: 'directive', name: raw };
    if (raw === 'slot') return { kind: 'slotTarget', name: inner ?? 'default', value };
    if (/^\{[\s\S]*\}$/.test(raw)) { const n = raw.slice(1, -1).trim(); return /^[A-Za-z_$][\w$]*$/.test(n) ? { kind: 'prop', name: n, value: raw, bound: true } : { kind: 'directive', name: raw }; }
  }
  if (syntax === 'angular') {
    // Angular's own words: [(x)] two-way, [x] bound, (x) an event, *ngX and #ref and [attr.x] / [class.x] / [style.x]
    // directives on the element.
    if (/^\[\(.+\)\]$/.test(raw)) return { kind: 'model', name: raw.slice(2, -2), value };
    if (/^\[(attr|class|style)\./.test(raw) || /^\*/.test(raw) || /^#/.test(raw)) return { kind: 'directive', name: raw };
    if (/^\[.+\]$/.test(raw)) return { kind: 'prop', name: raw.slice(1, -1), value, bound: true };
    if (/^\(.+\)$/.test(raw)) return { kind: 'event', name: raw.slice(1, -1), value };
  }
  if (syntax === 'html') {
    if (/^@/.test(raw)) return { kind: 'event', name: raw.slice(1), value };
    if (/^[.?]/.test(raw)) return { kind: 'prop', name: camel(raw.slice(1)), value, bound: true };
    if (raw === 'slot') return { kind: 'slotTarget', name: inner ?? 'default', value };
  }
  if (syntax === 'jsx' && /^\{\s*\.\.\./.test(raw)) return { kind: 'directive', name: raw };
  if (syntax !== 'jsx' && raw === 'slot') return { kind: 'slotTarget', name: inner ?? 'default', value };
  return { kind: 'prop', name: syntax === 'jsx' ? raw : camel(raw), value: hasValue ? value : true, bound };
}

// Where each stands is kept too, for whoever writes a patch: an element's at, end (past its opening tag) and close (its
// closing tag, none when it closes itself), an attribute's at, end and valueAt.
export function parseMarkup(markup, { syntax = 'vue', line = 1 } = {}) {
  const s = String(markup ?? '');
  const root = { tag: '#root', attrs: [], children: [], line };
  const stack = [root];
  let i = 0, ln = line;
  const adv = (to) => { for (; i < to; i++) if (s[i] === '\n') ln++; };
  // In JSX a "<" starts a tag only where an element can start: not in a comparison or a type argument.
  // Inside an element's children and outside {…}, a "<" before a name is always a tag (<label>Name<input /></label>).
  let braces = 0;
  const canOpen = (at) => { if (syntax !== 'jsx') return true; if (stack.length > 1 && braces === 0 && stack[stack.length - 1].tag !== '#root') return true; let k = at - 1; while (k >= 0 && /\s/.test(s[k])) k--; return k < 0 || /[(>{},=?:&|\n]/.test(s[k]) || /\breturn$/.test(s.slice(Math.max(0, k - 6), k + 1)); };
  while (i < s.length) {
    if (s.startsWith('<!--', i)) { const e = s.indexOf('-->', i); adv(e < 0 ? s.length : e + 3); continue; }
    if (s[i] === '<' && s[i + 1] === '/') {
      const m = /^<\/\s*([A-Za-z][\w.:-]*)\s*>/.exec(s.slice(i));
      if (m) {
        const at = stack.map((n) => n.tag).lastIndexOf(m[1]);
        if (at > 0) { stack[at].close = i; stack.length = at; }
        adv(i + m[0].length); continue;
      }
      if (syntax === 'jsx' && s.startsWith('</>', i)) { const at = stack.map((n) => n.tag).lastIndexOf('#fragment'); if (at > 0) stack.length = at; adv(i + 3); continue; }
    }
    if (s[i] === '<' && syntax === 'jsx' && s[i + 1] === '>' && canOpen(i)) { const n = { tag: '#fragment', attrs: [], children: [], line: ln }; stack[stack.length - 1].children.push(n); stack.push(n); adv(i + 2); continue; }
    if (s[i] === '<' && /[A-Za-z]/.test(s[i + 1] ?? '') && canOpen(i)) {
      const nameM = /^<([A-Za-z][\w.:-]*)/.exec(s.slice(i));
      const node = { tag: nameM[1], attrs: [], children: [], line: ln, at: i };
      // Written behind a condition ({failed && <Alert/>}): there only sometimes, so never counted with what is always there.
      if (syntax === 'jsx' && /(?:&&|\|\||\?\??|[^:]:)\s*\(?\s*$/.test(s.slice(Math.max(0, i - 40), i))) node.sometimes = true;
      adv(i + nameM[0].length);
      let selfClosing = false;
      while (i < s.length) {
        while (i < s.length && /\s/.test(s[i])) adv(i + 1);
        // A comment between two attributes says nothing to the component.
        if (syntax === 'jsx' && s[i] === '/' && /[/*]/.test(s[i + 1] ?? '')) { const line = s[i + 1] === '/', e = s.indexOf(line ? '\n' : '*/', i + 2); adv(e < 0 ? s.length : e + (line ? 1 : 2)); continue; }
        if (s.startsWith('/>', i)) { selfClosing = true; adv(i + 2); break; }
        if (s[i] === '>') { adv(i + 1); break; }
        // An attribute: its name (a JSX or Svelte spread or shorthand in braces), then its value if it has one.
        const nameAt = i;
        let raw;
        if (s[i] === '{') { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) break; } raw = s.slice(i, j + 1); adv(j + 1); }
        else { const m = /^[^\s=/>]+/.exec(s.slice(i)); if (!m) { adv(i + 1); continue; } raw = m[0]; adv(i + raw.length); }
        let done = i;
        while (i < s.length && /[ \t]/.test(s[i])) adv(i + 1);
        let value = null, hasValue = false, from = i, fromLine = ln;
        if (s[i] === '=') {
          adv(i + 1); while (i < s.length && /\s/.test(s[i])) adv(i + 1);
          hasValue = true; from = i; fromLine = ln;
          const q = s[i];
          if (q === '"' || q === "'") { const e = s.indexOf(q, i + 1); value = s.slice(i + 1, e < 0 ? s.length : e); adv(e < 0 ? s.length : e + 1); }
          else if (q === '{') { let d = 0, j = i; for (; j < s.length; j++) { const ch = s[j]; if (ch === '"' || ch === "'" || ch === '`') { const e = s.indexOf(ch, j + 1); j = e < 0 ? s.length : e; continue; } if (ch === '{') d++; else if (ch === '}' && --d === 0) break; } value = s.slice(i, j + 1); adv(j + 1); }
          else { const m = /^[^\s>]+/.exec(s.slice(i)); value = m ? m[0] : ''; adv(i + value.length); }
          done = i;
        }
        node.attrs.push({ raw, ...attrKind(raw, value, syntax, hasValue), line: ln, at: nameAt, end: done, ...(hasValue ? { valueAt: from } : {}) });
        // What a prop is given to draw (a table's render, a panel's title) is on the page like any other part: read, or a
        // whole table written in one was never checked.
        if (syntax === 'jsx' && value?.[0] === '{' && /<[A-Za-z>]/.test(value)) {
          const placed = (n) => { if (n.at != null) { n.at += from + 1; n.end += from + 1; if (n.close != null) n.close += from + 1; for (const a of n.attrs) { a.at += from + 1; a.end += from + 1; if (a.valueAt != null) a.valueAt += from + 1; } } for (const c of [...n.children, ...(n.given ?? [])]) placed(c); return n; };
          const given = parseMarkup(value.slice(1, -1), { syntax, line: fromLine }).children;
          if (given.length) (node.given ??= []).push(...given.map(placed));
        }
      }
      node.end = i;
      stack[stack.length - 1].children.push(node);
      const lower = node.tag.toLowerCase();
      if (!selfClosing && RAW.has(lower)) { const e = s.toLowerCase().indexOf(`</${lower}`, i); adv(e < 0 ? s.length : e); continue; }
      if (!selfClosing && !VOID.has(lower)) stack.push(node);
      continue;
    }
    if (syntax === 'jsx' && stack.length > 1) { if (s[i] === '{') braces++; else if (s[i] === '}' && braces > 0) braces--; }
    adv(i + 1);
  }
  return root;
}

export function walk(node, fn, parents = []) {
  for (const c of [...(node.given ?? []), ...(node.children ?? [])]) { fn(c, parents); walk(c, fn, [...parents, c]); }
}

// ── Imports and where they lead ─────────────────────────────────────────────────
// Each local name → where it comes from. The name each one has where it comes from ('default', or the name exported) is
// kept beside it, read with importedName: `import { Button as Btn } from '@acme/ds'` is the package's Button, whatever
// the page calls it.
const IMPORTED = new WeakMap(), WHOLE = new WeakMap();
// A whole module a file imports under one name (import * as Foldout from './foldout'): the name → where from.
export const wholeModules = (imports) => WHOLE.get(imports) ?? new Map();
export const importedName = (imports, local) => IMPORTED.get(imports)?.get(local) ?? null;
export function importsOf(script) {
  const out = new Map(), names = new Map();
  for (const m of String(script ?? '').matchAll(/import\s+([^'"]+?)\s+from\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1].trim(), from = m[2];
    if (/^type\s+[^,]/.test(spec) && !/^type\s*,/.test(spec)) continue;   // a type's own import: gone once the page is built
    const def = /^([A-Za-z_$][\w$]*)/.exec(spec)?.[1];
    if (def && def !== 'type') { out.set(def, from); names.set(def, 'default'); }
    const named = /\{([^}]*)\}/.exec(spec)?.[1];
    for (const n of named?.split(',') ?? []) { if (/^\s*type\s+(?!as\b)\S/.test(n)) continue; const [a, b] = n.trim().split(/\s+as\s+/); if (a) { out.set((b ?? a).trim(), from); names.set((b ?? a).trim(), a.trim()); } }
  }
  // Vue's defineAsyncComponent(() => import('…')) and React's lazy(() => import('…')).
  for (const m of String(script ?? '').matchAll(/(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:defineAsyncComponent|lazy|React\.lazy)\(\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]/g)) { out.set(m[1], m[2]); names.set(m[1], 'default'); }
  WHOLE.set(out, new Map([...String(script ?? '').matchAll(/import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]/g)].map((m) => [m[1], m[2]])));
  IMPORTED.set(out, names);
  return out;
}
