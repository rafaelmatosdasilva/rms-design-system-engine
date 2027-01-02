// page-check.mjs - a page written in the system's own framework, held to the system: every component it uses is one
// of the system's, each given only the props, values, events and slots it has, the data it takes, and placed where the
// documentation says it goes. Nothing is invented: a need nothing fits is a gap (data-missing), listed, never built.
//
// Framework-agnostic: Vue single-file components, Svelte, JSX/TSX and HTML with custom elements are read by one markup
// reader, each framework's way of writing a prop, an event, a two-way binding and a slot mapped to the same checks.
// A slot written on the element that fills it (slot="header", or what an Angular component's <ng-content select> picks)
// is held to the component directly around it, as the browser and Angular place it.
//
//   parseMarkup(markup, { syntax })   → the element tree: [{ tag, attrs: [{ kind, name, value, bound }], children, line }]
//   splitSource(file, text)           → { syntax, markup, line, script }
//   pageSystem(ROOT, cfg, catalog)    → the system as a page check reads it (each component's file, props, events,
//                                        slots, fields, and the data the code's own uses give)
//   checkPage(file, text, system, { context }) → { findings: [{ level, line, message }], gaps, used }
//
// Never edits a file. No dependency: the markup reader is the engine's own.

import { pageFileKinds, ownExamples } from './page-files.mjs';
import { typesBeside } from './published-class.mjs';
import { shapeOf } from './type-shapes.mjs';
import { ownInScript, ownStyleSheets } from './only-the-system.mjs';
import { dressedElements, WITHIN_TEXT } from './dressed-elements.mjs';
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join, relative, extname, basename } from 'node:path';
import { keptLayout, layoutValues, readLayout, styleFindings } from './page-layout.mjs';
import { docFields, readLiteral, mappedItems, literalBindings, shapeFindings, requiredKeys, UNKNOWN } from './prop-shapes.mjs';
import { insideFindings, ruledOut, unruledBehaviours, ruledBehaviours } from './prototype-context.mjs';
import { templateBodies, bodyFindings } from './template-body.mjs';
import { nearName } from './ui-catalog.mjs';
import { listNote, notRead, takesName, takesValue, valueWords } from './open-lists.mjs';
import { offered, retiredLine } from './retired-props.mjs';
import { slashed } from './shown-path.mjs';
import { aliasOf, aliasReader, aliasesOf, DISK, EXTS, pathFrom, resolveImport } from './path-aliases.mjs';
import { iconRenames, renamedTo } from './system-renames.mjs';
import { repoOf } from './fixed-point.mjs';
import { ancestors, classKind, picksContent } from './class-components.mjs';
import { iconNamesIn, propUse, unreadByAll } from './prop-use.mjs';
import { noteFired } from './check-fires.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
import { aloneWords, groupLines, insideWords } from './part-words.mjs';

const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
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
const wholeModules = (imports) => WHOLE.get(imports) ?? new Map();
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

// What a module gives by name when it is run: its values ('default' for its default export), its types apart (gone once
// built), and open when it hands on another module whole, so its names cannot all be told from here.
export function exportsOf(text) {
  const src = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const values = new Set(), types = new Set();
  if (/\bexport\s+default\b/.test(src)) values.add('default');
  for (const m of src.matchAll(/\bexport\s+(?:declare\s+)?(?:(?:async\s+)?function\s*\*?|const(?:\s+enum)?|let|var|(?:abstract\s+)?class|enum)\s+([A-Za-z_$][\w$]*)/g)) values.add(m[1]);
  for (const m of src.matchAll(/\bexport\s+(?:declare\s+)?(?:type|interface)\s+([A-Za-z_$][\w$]*)/g)) types.add(m[1]);
  for (const m of src.matchAll(/\bexport\s+(type\s+)?\{([^}]*)\}/g)) {
    for (const item of m[2].split(',').map((x) => x.trim()).filter(Boolean)) {
      const type = m[1] || /^type\s+\S/.test(item) && !/^type\s+as\b/.test(item), [a, b] = (type && !m[1] ? item.replace(/^type\s+/, '') : item).split(/\s+as\s+/);
      (type ? types : values).add((b ?? a).trim());
    }
  }
  for (const m of src.matchAll(/\bexport\s*\*\s*as\s+([A-Za-z_$][\w$]*)/g)) values.add(m[1]);
  return { values, types, open: /\bexport\s*\*\s*from\b|\bmodule\.exports\b|\bexports\.\w/.test(src) };
}

// The system's own package, as a product imports it: ds-config.json → imports.system, else its package.json's name.
// A product checked out beside the system writes `import { Button } from '@acme/ds'`, never a path into the system's
// folder, and that import is the system's own component.
export function systemPackageOf(ROOT, cfg = {}) {
  if (typeof cfg?.imports?.system === 'string' && cfg.imports.system) return cfg.imports.system;
  try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name ?? null; } catch { return null; }
}

// The file the package's bare name leads to, read from its package.json as a bundler reads it (exports' ".", then
// module, then main), else index beside it. null when none of them is a file in the folder (a build not made yet).
export function packageEntry(ROOT, io = DISK) {
  let pkg = {}; try { pkg = JSON.parse(io.read(join(ROOT, 'package.json'))); } catch { /* none: index only */ }
  const dot = typeof pkg.exports === 'string' ? pkg.exports : pkg.exports?.['.'];
  const fromDot = typeof dot === 'string' ? dot : dot && typeof dot === 'object' ? dot.source ?? dot.import ?? dot.default ?? null : null;
  for (const p of [pkg.source, fromDot, pkg.module, pkg.main, 'src/index', 'index'].filter((x) => typeof x === 'string')) {
    for (const e of EXTS) { const f = resolve(ROOT, p + e); if (io.isFile(f)) return f; }
  }
  return null;
}

// What a module hands on under a name, followed to the component file it is: `export { default as Button } from
// './Button.vue'`, `export { Button } from './button'`, `export * from './button'`, or a name it imported and exports
// again. → the system's component name, or null. A few steps deep at most, as an index of indexes goes.
// followed: a Map kept by whoever asks many times over the same files, so each name is followed through them once.
export function exportedComponent(file, name, { ROOT, aliases, byFile, followed = null }, depth = 0) {
  if (!file || depth > 4) return null;
  const key = `${depth}\0${name}\0${file}`;
  if (!followed?.has(key)) { const hit = followExport(file, name, { ROOT, aliases, byFile, followed }, depth); if (!followed) return hit; followed.set(key, hit); }
  return followed.get(key);
}
function followExport(file, name, { ROOT, aliases, byFile, followed }, depth) {
  const part = byFile.parts?.get(file)?.get(name);
  if (part) return part;
  if (byFile.has(file)) return name === 'default' || norm(name) === norm(byFile.get(file)) ? byFile.get(file) : null;
  let text; try { text = readFileSync(file, 'utf8'); } catch { return null; }
  const at = (from, as) => { const r = resolveImport(from, file, { aliases }); return r.file ? exportedComponent(r.file, as, { ROOT, aliases, byFile, followed }, depth + 1) : null; };
  for (const m of text.matchAll(/export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    for (const item of m[1].split(',')) { const [a, b] = item.trim().split(/\s+as\s+/).map((s) => s.trim()); if (a && (b ?? a) === name) { const hit = at(m[2], a); if (hit) return hit; } }
  }
  const own = importsOf(text), lists = [...text.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)].flatMap((m) => m[1].split(',')).map((x) => x.trim().split(/\s+as\s+/));
  // A whole module under one name (export * as Foldout from './foldout'): the component made of what it gives.
  for (const [as, from] of [...[...text.matchAll(/export\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from\s*['"]([^'"]+)['"]/g)].map((m) => [m[1], m[2]]), ...[...wholeModules(own)].flatMap(([a, from]) => lists.filter(([x]) => x === a).map((l) => [l.at(-1).trim(), from]))]) {
    const r = as === name ? resolveImport(from, file, { aliases }).file : null, whole = r && byFile.parts?.get(r)?.get(name); if (whole) return whole;
  }
  for (const m of text.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)) {
    for (const item of m[1].split(',')) { const [a, b] = item.trim().split(/\s+as\s+/).map((s) => s.trim()); if (a && (b ?? a) === name && own.has(a)) { const hit = at(own.get(a), importedName(own, a) ?? 'default'); if (hit) return hit; } }
  }
  for (const m of text.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) { const hit = at(m[1], name); if (hit) return hit; }
  return null;
}

// ── The system, as a page check reads it ───────────────────────────────────────
// catalog: contracts/catalog.json. Each component's own file is found as the audit pairs it (component-api), its API read
// from it (props, events, slots), the fields of its list and object props from its doc comment, and what the code's own
// uses give each of those props (the keys every use gives).
// The browser's own events that reach a page from a web component: what is clicked inside a shadow root is heard on the
// component, what is typed is too, and a field's change is not. A component drawn without one lets that through as well.
// → ['click', 'input'], none when it draws no control
export function nativeEvents(text) {
  const t = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, ''), open = /createRenderRoot\s*\(\s*\)\s*\{\s*return this\b/.test(t);
  const field = /<(input|select|textarea)\b/i.test(t);
  return [...(field || /<(button|a|summary)\b/i.test(t) ? ['click'] : []), ...(field ? ['input'] : []), ...(field && open ? ['change'] : [])];
}

// The file a type is imported from, read beside the one that names it: './types' → types.d.ts, types.ts, types/index.
const typesAt = (home, from) => {
  if (!/^\./.test(from)) return null;
  const base = resolve(dirname(home), from.replace(/\.[mc]?jsx?$/, ''));
  for (const f of [from.match(/\.(vue|svelte|tsx?)$/) ? resolve(dirname(home), from) : null, `${base}.d.ts`, `${base}.ts`, `${base}.tsx`, join(base, 'index.d.ts'), join(base, 'index.ts')].filter(Boolean)) { try { return readFileSync(f, 'utf8'); } catch { /* the next one */ } }
  return null;
};

// A name that only holds its parts, as the check and the cards read it: it takes nothing itself.
const groupCard = (name, group, box) => ({ name, file: group.file, tag: group.name, syntax: /\.vue$/i.test(group.parts.find((p) => p.file)?.file ?? '') ? 'vue' : syntaxOf(group.parts.find((p) => p.file)?.file ?? group.file) ?? 'jsx', aliases: [], group, props: {}, events: [], eventPayloads: {}, slots: { named: [], default: false, props: {} }, fields: {}, commentWords: [], says: {}, box, codeBox: null });

export async function pageSystem(ROOT, cfg = {}, _catalog = null, { productFiles = null } = {}) {
  const { textComponentApi, apiReach, extractEventPayloads, extractSlotProps, ownPartOf, componentSourceFiles, usageTags } = await import('./component-source.mjs');
  const { callName, loadTypeScript, partReader } = await import('./component-api.mjs');
  const { besidesOf, groupOf, partGroups } = await import('./part-groups.mjs');
  const { wholeApi } = await import('./prop-reach.mjs'), { propAsker } = await import('./compiler-props.mjs');
  const found = await componentFilesOf(ROOT, cfg);
  // The box the design gives each component: how wide it is, whether that width is fixed, hugs its content or fills
  // what holds it, and the least and most it may be. An agent cannot keep a component at a size nobody told it: told
  // only that a filter button is "fixed", it laid three of them beside a search bar that fills the row and every
  // label was cut to a letter. Read from the Figma capture, where it already is.
  let boxes = {};
  try {
    const structure = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8'));
    boxes = Object.fromEntries(Object.entries(structure.components ?? {}).filter(([n]) => !n.startsWith('_')).map(([n, c]) => [n, c?.box ?? null]).filter(([, b]) => b));
  } catch { /* no capture yet: the cards say nothing of the design's box */ }
  // And the width the code itself gives it. A card that says only what the design drew tells an agent half the story:
  // it can keep a button fixed at 90 and lay it beside a search bar the code lets fill the row, and every label is cut
  // to a letter. Read from the saved code capture, never from the component's own file - a width often lives in a rule
  // the component shares (a dropdown's 280 to 500 in its base, through tokens), and a file read alone calls it missing.
  // The saved snapshot only: pageSystem runs inside the audit as well, and reading a card must never start a browser.
  let codeBoxes = {};
  try {
    const { codeSnapshotPath } = await import('./names.mjs');
    const { codeWidth, lowCapture } = await import('./capture-compare.mjs');
    const cap = JSON.parse(readFileSync(resolve(ROOT, codeSnapshotPath(cfg)), 'utf8'));
    for (const [n, c] of Object.entries(cap?.components ?? {})) {
      if (n.startsWith('_') || lowCapture(c)) continue;   // a bare element, or a capture with no measured box
      const b = {};
      for (const k of ['width', 'minWidth', 'maxWidth']) { const w = codeWidth(c, k); if (w) b[k] = w; }
      if (Object.keys(b).length) codeBoxes[n] = b;
    }
  } catch { /* no capture, or one that cannot be read: the cards say nothing of the code's width */ }
  // The icons the code has, by the id each <symbol> carries. A prototype uses the code's icons and never Figma's:
  // an icon only Figma has, or one invented, renders as nothing at all in the product while the page looks finished.
  let icons = [];
  try {
    const { readSymbols } = await import('./icon-source.mjs');
    const sources = [...(cfg.paths?.pluginCSS ?? []).filter((f) => f.endsWith('.html')), ...(cfg.paths?.sharedIconSources ?? [])];
    icons = [...new Set(readSymbols(ROOT, sources).map((x) => x.id))].sort();
  } catch { /* no icon source to read: the check says nothing rather than guessing one */ }
  const components = {}, byFile = new Map(), templates = [], unread = {}, classTexts = {};
  const ask = propAsker(ROOT, loadTypeScript(ROOT), { files: () => found.list.map((k) => k.file) });
  byFile.parts = new Map();
  // The components made of named parts (part-groups.mjs): the outer name as a group, and each part with no file of its
  // own as an entry by its call (Foldout.Item), read like any other.
  let groups = []; try { groups = partGroups(ROOT, cfg, { api: partReader(() => ask) }); } catch { /* none read */ }
  const groupAt = (k) => { const g = groupOf(groups, k.name); return g && !k.of ? g : null; };
  const list = [...found.list, ...sharedFiles(ROOT, cfg, found.list, componentSourceFiles)];
  const known = (p) => list.find((k) => k.file === p.file && !groupAt(k) && (norm(k.name) === norm(p.component) || norm(basename(k.file).replace(/\.[^.]+$/, '')) === norm(p.component) || (p.element && norm(k.name) === norm(p.call))));
  for (const group of groups) for (const part of group.parts) if (!(part.element && part.name === 'Root')) { const k = known(part); if (k) k.in = { group, part }; else list.push({ name: part.call, file: part.file ?? group.file, layer: 'components', aliases: [], part: true, of: { group, part } }); }
  for (const k of list) {
    const abs = resolve(ROOT, k.file), group = groupAt(k);
    // A file that only puts a group together hands on other components too, so it is never taken for one.
    if (group && !group.draws && !/\.[jt]sx$/i.test(k.file)) {
      if (!components[k.name]) { components[k.name] = groupCard(k.name, group, boxes[k.name] ?? null); if (!byFile.parts.has(abs)) byFile.parts.set(abs, new Map()); byFile.parts.get(abs).set(group.name, k.name); }
      continue;
    }
    if (k.part ? components[k.name] : byFile.has(abs)) continue;
    if (group && !group.draws) { components[k.name] = groupCard(k.name, group, boxes[k.name] ?? null); byFile.set(abs, k.name); continue; }
    let text; try { text = readFileSync(abs, 'utf8'); } catch { continue; }
    text = k.of ? k.of.part.text ?? '' : ownPartOf(text, k.name, besidesOf(group, k.file));
    const dresses = dressedElements(text);
    let a = { props: {}, slots: { named: [], default: false }, events: [] };
    try { a = textComponentApi(abs, text); a = wholeApi(abs, text, a, { name: callName(k.name, k.file, text).exportName ?? k.name, ask }); } catch { /* read as having nothing */ }
    if (syntaxOf(k.file, text) === 'jsx') a = withoutItsOwn(a, text);
    const payloads = extractEventPayloads(text), slotProps = extractSlotProps(text);
    const fields = docFields(text);
    const syntax = syntaxOf(k.file, text);
    // What the type of a prop says it takes, where neither its options nor its comments do: from the declarations
    // beside a published script, else from the source itself.
    const typed = {}, home = typesBeside(abs) ?? abs;
    let types = null;
    for (const [p, d] of Object.entries(a.props ?? {})) {
      if (fields[p] || d?.options?.length || /^(string|number|boolean|function|text|any)$/i.test(String(d?.type ?? 'any'))) continue;
      try { types ??= readFileSync(home, 'utf8'); } catch { break; }
      const said = shapeOf(p, types, { read: (from) => typesAt(home, from) });
      if (said) typed[p] = said;
    }
    // An option its code never reads, or only hands to a screen reader: said on its card, and where a page gives it.
    const bases = /\bextends\b/.test(text) ? ancestors(abs, text) : null, propUses = {};
    for (const p of Object.keys(a.props ?? {})) { const u = propUse(text, p, bases); if (u === 'spoken') propUses[p] = u; else if (u) (unread[k.name] ??= []).push(p); }
    if (bases) classTexts[k.name] = { tag: a.tag ?? null, text };
    const icons = /icon/i.test(k.name) ? iconNamesIn(text) : [];
    // What its own comments say: the words in them, so a check can tell a prop, event or slot no comment names.
    const commentWords = [...new Set([...text.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->/g)].flatMap((m) => m[0].match(/[A-Za-z_$][\w$:-]*/g) ?? []).map((w) => w.toLowerCase()))];
    components[k.name] = {
      name: k.name, file: k.file, ...(typesBeside(abs) ? { published: true } : {}), ...(dresses.length ? { dresses } : {}), ...(group ? { group } : {}), ...(k.of ?? k.in ? { memberOf: (k.of ?? k.in).group.name, member: (k.of ?? k.in).part.name, goes: insideWords((k.of ?? k.in).group, (k.of ?? k.in).part), ...((k.of ?? k.in).part.unread ? { unreadWhy: (k.of ?? k.in).part.unread } : {}) } : {}), tag: k.part ? k.name : (['vue', 'svelte'].includes(syntax) ? k.tag : null) ?? callName(k.name, k.file, text).tag ?? null, ...(k.part ? { part: true } : {}), syntax, aliases: k.aliases ?? [],
      props: a.props ?? {}, ...(a.propList ? { propList: a.propList } : {}), events: a.events ?? [], eventPayloads: Object.fromEntries((a.events ?? []).filter((e) => payloads[e]).map((e) => [e, payloads[e]])),
      slots: { named: a.slots?.named ?? [], default: !!a.slots?.default, props: slotProps ?? {}, ...slotReach(abs, text, syntax, apiReach) },
      fields: Object.fromEntries(Object.entries(fields).map(([f, v]) => [Object.keys(a.props ?? {}).find((p) => norm(p) === norm(f)) ?? f, v])),
      ...(Object.keys(typed).length ? { typed } : {}),
      ...(Object.keys(propUses).length ? { propUses } : {}), ...(icons.length ? { icons } : {}),
      ...(/-/.test(a.tag ?? '') ? { native: nativeEvents(text), writes: [...new Set([...text.matchAll(/<([a-z][\w]*-[\w-]*)/g)].map((m) => m[1]))] } : {}),
      commentWords,
      ...(syntax === 'jsx' ? { passes: passedOn(text, Object.keys(a.props ?? {})) } : {}),
      says: { ...(a.description ? { purpose: String(a.description).trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim() } : {}), ...usageTags(abs, text, [k.name, callName(k.name, k.file, text).tag]) },
      box: boxes[k.name] ?? (k.aliases ?? []).map((x) => boxes[x]).find(Boolean) ?? null,
      codeBox: codeBoxes[k.name] ?? (k.aliases ?? []).map((x) => codeBoxes[x]).find(Boolean) ?? null,
    };
    if (k.of) continue;   // written through its group, never imported by this name
    if (k.part) { if (!byFile.parts.has(abs)) byFile.parts.set(abs, new Map()); byFile.parts.get(abs).set(k.name, k.name); continue; }
    byFile.set(abs, k.name);
    if (k.layer === 'templates') templates.push(k.name);
  }
  // One made of the system's other components lets through what they do.
  const byTag = new Map(Object.values(components).filter((c) => c.native && c.tag).map((c) => [c.tag, c]));
  const reach = (c, seen = new Set()) => { if (seen.has(c.name)) return []; seen.add(c.name); return [...new Set([...c.native, ...c.writes.flatMap((t) => (byTag.has(t) ? reach(byTag.get(t), seen) : []))])]; };
  for (const [c, native] of [...byTag.values()].map((x) => [x, reach(x)])) c.native = native;
  for (const c of byTag.values()) delete c.writes;
  // A part with a file of its own is written through its group too, unless the package gives it by its own name.
  { const { namesGiven } = await import('./part-groups.mjs'), given = new Set(groups.length ? namesGiven(ROOT, packageEntry(ROOT)) : []);
    for (const k of list) if (k.in && !k.in.part.element && components[k.name] && !given.has(k.in.part.component)) components[k.name].tag = k.in.part.call; }
  // The folders the system's components live in: an import into one that names no file is a component that does not exist.
  const roots = new Set();
  for (const f of byFile.keys()) { let d = dirname(f); for (let k = 0; k < 2 && d.startsWith(ROOT) && d !== ROOT; k++, d = dirname(d)) roots.add(d); }
  const aliases = aliasesOf(ROOT);
  // The system's own package: a path under its name is a path in this folder, and its bare name is its entry.
  const pkg = systemPackageOf(ROOT, cfg);
  withPackage(aliases, pkg, ROOT);
  // A file of a product reads its own project's aliases, never the system's.
  const reader = aliasReader(ROOT), aliasesAt = (file) => (reader.projectOf(file) === resolve(ROOT) ? aliases : withPackage(reader(file), pkg, ROOT));
  const entry = pkg ? packageEntry(ROOT) : null;
  // A component that shares a file and the package's own entry leaves out is not one to use yet. Said only of an entry
  // written by name and followed to its files (a bundle, or an entry never made, tells nothing).
  if (entry && byFile.parts.size) {
    const hands = (n) => !!exportedComponent(entry, n, { ROOT, aliases, byFile }), main = [...byFile.values()];
    if (main.filter((n) => hands(components[n]?.tag ?? n)).length * 2 > main.length) for (const [f, m] of byFile.parts) for (const n of [...m.keys()]) if (!hands(n)) { delete components[n]; m.delete(n); if (!m.size) byFile.parts.delete(f); }
  }
  // Copies of the system a product holds (ds-config.json → copies): a file of a copy is the system's file it copies.
  const copies = (Array.isArray(cfg.copies) ? cfg.copies : []).filter((c) => c && c.dir).map((c) => ({ dir: resolve(ROOT, c.dir), from: resolve(ROOT, c.from ?? '.') }));
  // The components the app registers once for every page (app.component('Glyph', …)).
  const globals = new Map();
  for (const f of ['src/main.js', 'src/main.ts', 'src/main.mjs', 'main.js', 'main.ts']) {
    let t; try { t = readFileSync(join(ROOT, f), 'utf8'); } catch { continue; }
    const imp = importsOf(t);
    for (const m of t.matchAll(/\.component\(\s*['"]([\w-]+)['"]\s*,\s*([A-Za-z_$][\w$]*)/g)) { const r = imp.has(m[2]) ? resolveImport(imp.get(m[2]), join(ROOT, f), { aliases }) : {}; globals.set(norm(m[1]), r.file ? byFile.get(r.file) ?? m[1] : m[1]); }
  }
  // What the code's own uses give each list or object prop: the data a real page passes.
  const uses = {}, firstUse = {}, together = {}, importSeen = {}, followed = new Map(), protoDir = resolve(ROOT, cfg.prototype?.dir ?? 'prototypes');
  let files = productFiles;
  // A package that holds the system's own components is the system's, never a product.
  if (!files) { try { files = (await import('./usage-map.mjs')).productFiles(ROOT, cfg, { systemFiles: Object.values(components).map((c) => c.file).filter(Boolean) }); } catch { files = []; } }
  const protoOutside = slashed(relative(ROOT, protoDir)).startsWith('..'), seenNear = new Set();
  // A use shown to whoever writes a page is a page's own before an example's, a story's, and last the system's inside.
  files = files.filter((f) => !slashed(resolve(ROOT, f.file)).startsWith(slashed(protoDir) + '/'));
  if (!productFiles) files = [...files, ...scriptStories([...byFile.keys()], files, ROOT)];
  const kinds = pageFileKinds(files, byFile.keys(), { ROOT }), RANK = { product: 3, example: 2, story: 1, system: 0 }, using = new Set();
  for (const f of files) {
    const abs = resolve(ROOT, f.file);
    if (byFile.has(abs) || slashed(abs).startsWith(slashed(protoDir) + '/')) continue;
    const src = splitSource(f.as ?? f.file, f.text);
    if (!src.syntax) continue;
    const imports = importsOf(src.script), bindings = literalBindings(src.script);
    const tree = parseMarkup(src.markup, { syntax: src.syntax, line: src.line });
    // Each system component's import, as the code writes it: a default import as one, a named one in braces. The one
    // written where the prototypes live wins: the system's package where they are in a product beside it, the
    // system's own way inside its folder, where its own package name does not resolve.
    const sys = { ROOT, aliases: aliasesAt, byFile, globals, components, pkg, entry, copies, followed };
    // A page writes the same tag many times: what each one is, is followed through the files once.
    const known = new Map(), isOf = (tag) => { if (!known.has(tag)) known.set(tag, componentOf(tag, { ...sys, imports, file: abs })); return known.get(tag); };
    for (const [local, from] of imports) {
      const n = /^[A-Z]/.test(local) ? isOf(local).name : null;
      if (!n) continue;
      const as = importedName(imports, local);
      // Another name the component's own file gives (the type of its props, the list of its kinds) is not its import.
      if (as && as !== 'default' && ![n, components[n]?.tag].some((x) => x && norm(x) === norm(as)) && byFile.has(resolveImport(from, abs, { aliases: aliasesAt }).file)) continue;
      // Written for a page: one beside the component (./Tile) leads nowhere from the prototypes, so it is written from
      // there; and by the component's own name, never the one another file gave it.
      const at = aliasOf(aliasesAt(abs), from).find((a) => a.assumed);
      if (at) at.used = true;
      const spec = from.startsWith('.') && !protoOutside ? pathFrom(protoDir, resolve(dirname(abs), from)) : from, own = as && norm(as) === norm(components[n]?.tag ?? n);
      const line = !as || as === 'default' ? `import ${local} from '${spec}'` : `import { ${as === local || own ? as : `${as} as ${local}`} } from '${spec}'`;
      const fromPkg = !!pkg && (from === pkg || from.startsWith(pkg + '/'));
      // Never one that would not resolve there: the package's name inside the system's own folder, or a path into
      // the system's folder from a product beside it. Beside it, the package's own import wins over any other.
      const usable = protoOutside ? fromPkg || slashed(relative(ROOT, abs)).startsWith('..') : !fromPkg;
      if (usable && (!importSeen[n] || (protoOutside && fromPkg && !seenNear.has(n)))) { importSeen[n] = line; if (fromPkg) seenNear.add(n); }
    }
    // A story or an example that puts several parts together is how the system itself composes the component it is named for.
    if (/^(?:story|example)$/.test(kinds.get(f))) {
      const parts = new Set(), at = slashed(f.file).split('/').slice(-4).flatMap((x) => [norm(x), norm(x.split(/[.-]/)[0])]); walk(tree, (n) => { if (/^[A-Z]|-/.test(n.tag) && !/^React\./.test(n.tag)) parts.add(n.tag); });
      // Named by its import, or, where a story takes it from the folder above, by being the component of that folder.
      const beside = (t) => [...byFile].find(([file, n]) => (norm(n) === norm(t) || norm(components[n]?.tag ?? '') === norm(t)) && slashed(abs).startsWith(`${slashed(dirname(file))}/`))?.[1];
      const homeOf = (n) => [...byFile].some(([file, x]) => x === n && !/^(?:src|lib|ui|components?|library|packages?)$/i.test(basename(dirname(file))) && slashed(abs).startsWith(`${slashed(dirname(file))}/`));
      if (parts.size >= 4) for (const n of new Set([...parts].map((t) => isOf(t).name ?? beside(t)).filter(Boolean))) if (at.includes(norm(n)) || at.includes(norm(components[n]?.tag ?? n)) || homeOf(n)) (together[n] ??= []).push({ file: slashed(f.file), parts: [...parts] });
    }
    walk(tree, (n) => {
      const name = isOf(n.tag).name;
      if (!name) return;
      using.add(f);
      // The first use of each component in the code, as written: what a card shows an agent.
      const rank = RANK[kinds.get(f)] ?? 0, had = firstUse[name];
      if (!had || rank > had.rank || (rank === had.rank && had.attrs < n.attrs.length && had.attrs < 3)) {

        const data = n.attrs.filter((a) => a.kind === 'prop' && a.bound).map((a) => { const t = String(a.value).replace(/^\{([\s\S]*)\}$/, '$1').trim(); return /^[A-Za-z_$][\w$]*$/.test(t) && bindings[t] ? `${t} = ${bindings[t].replace(/\s+/g, ' ').slice(0, 220)}` : null; }).filter(Boolean);
        firstUse[name] = { file: f.file, line: n.line, rank, from: kinds.get(f), attrs: n.attrs.length, code: src.markup.slice(n.at, n.end).replace(/\s*\n\s*/g, ' ').slice(0, 400), data, imports: [...imports].filter(([local]) => !isOf(local).name).filter(([, from]) => !/^vue$|^react$|^svelte/.test(from)).map(([local, from]) => ({ local, from })) };
      }
      for (const a of n.attrs.filter((x) => x.kind === 'prop' && x.bound)) {
        const v = valueOf(a.value, bindings);
        if (v === UNKNOWN || v == null || typeof v !== 'object') continue;
        const k = `${name}\u0000${a.name}`;
        (uses[k] = uses[k] ?? { file: f.file, line: n.line, values: [] }).values.push(v);
      }
    });
  }
  // How the project writes a page: its pages' script style, how many components take a two-way binding.
  // A page is one that shows a component: the shell an app starts from (index.html, an App that only holds the router) is none.
  const inProduct = files.filter((f) => kinds.get(f) === 'product' && using.has(f)), of = (k) => files.filter((f) => kinds.get(f) === k).length;
  const pageFiles = inProduct.length ? inProduct : files.filter((f) => !byFile.has(resolve(ROOT, f.file)));
  const seen = { product: inProduct.length, story: of('story'), examples: ownExamples(files, kinds) };
  const style = { setup: pageFiles.filter((f) => /<script\b[^>]*\bsetup\b/.test(f.text)).length, pages: pageFiles.length, twoWay: Object.values(components).filter((c) => c.events.some((e) => /^update:/.test(e))).length };
  for (const [name, left] of Object.entries(unreadByAll(Object.fromEntries(Object.entries(classTexts).map(([n, c]) => [n, { ...c, unread: unread[n] ?? [] }]))))) for (const p of left) (components[name].propUses ??= {})[p] = 'unread';
  const layout = await layoutValues(ROOT, cfg);
  return { ROOT, layout, components, byFile, roots, aliases, globals, pkg, entry, copies, protoOutside, uses, firstUse, together, importSeen, style, seen, files, templates, icons, protoDir, intentLayer: found.IL };
}

// The stories beside the system's components that are written as plain scripts (Shelf.stories.js) and draw in JSX: the
// walk of the project reads no plain script that writes no custom element, and these show how the parts go together.
function scriptStories(componentFiles, had, ROOT) {
  const known = new Set(had.map((f) => resolve(ROOT, f.file))), out = [], seen = new Set();
  const look = (dir, deep) => {
    if (seen.has(dir) || out.length > 1500) return; seen.add(dir);
    let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (deep && !/^(?:\.|node_modules$|dist$|build$)/.test(e.name)) look(p, deep - 1); continue; }
      if (!/\.[mc]?[jt]s$/i.test(e.name) || !isStoryFile(p) || known.has(p)) continue;
      let text; try { text = readFileSync(p, 'utf8'); } catch { continue; }
      if (/<\/[A-Za-z][\w.]*>|<[A-Z][^<>]*\/>/.test(text)) out.push({ file: slashed(relative(ROOT, p)), as: `${p}.jsx`, productName: null, text });
    }
  };
  for (const f of componentFiles) if (resolve(dirname(f)) !== resolve(ROOT)) look(dirname(f), 2);
  return out;
}

// The system's own package beside a project's aliases: a path under its name is a path in the system's folder.
function withPackage(aliases, pkg, ROOT) {
  if (pkg && !aliases.some((a) => a.from === pkg)) { aliases.push({ from: pkg, to: ROOT }); aliases.sort((a, b) => b.from.length - a.from.length); }
  return aliases;
}
// The aliases a page being checked can write: its own project's first, then the system's.
function pageAliases(system) {
  const own = system.aliases ?? [], reader = aliasReader(system.ROOT);
  return (file) => (reader.projectOf(file) === resolve(system.ROOT) ? own : [...reader(file), ...own].sort((a, b) => b.from.length - a.from.length));
}

// Where the system's components are, without Figma: the intent layer's pages, each naming its component's code file (its
// components and its templates); else the code's own component files. → { list: [{ name, file, layer, aliases }], IL }
const nameOfEntity = (e) => (e.aliases ?? []).find((a) => /^[a-z][A-Za-z0-9]*$/.test(a)) ?? (e.aliases ?? []).find((a) => /^[A-Za-z][A-Za-z0-9]*$/.test(a))
  ?? String(e.name).split(/[^A-Za-z0-9]+/).filter(Boolean).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1))).join('');
// How far a component's slots were read: unread (why it may have more than its file shows, when it may), an Angular
// component's selects as written, and through, where it hands what it is given on to a custom element of its own, whose
// slots a slot="…" then names.
function slotReach(file, text, syntax, apiReach) {
  if (!['vue', 'html', 'angular'].includes(syntax)) return {};
  try {
    const reach = apiReach(file, text), unread = reach.unread.slots ?? (reach.unsure('', 'slot') ? 'its file holds more than one component' : null);
    let through = false;
    if (syntax === 'angular') walk(parseMarkup(splitSource(file, text).markup, { syntax }), (n, parents) => { if (n.tag === 'slot' || (n.tag === 'ng-content' && /-/.test(parents.filter((p) => p.tag !== 'ng-container').at(-1)?.tag ?? ''))) through = true; });
    return { ...(unread ? { unread } : {}), ...(reach.selects ? { selects: reach.selects } : {}), ...(through ? { through } : {}), ...(syntax === 'angular' && /\bcontentChild(?:ren)?\b/i.test(text) ? { finds: true } : {}) };
  } catch { return { unread: 'its file could not be read' }; }
}

// React's components that share a file with others (InlineNote and ToastNote in Note.tsx; Step beside Steps): each one
// the file exports, draws and types the props of, and its folder hands on. → [{ name, file, part: true }]
function sharedFiles(ROOT, cfg, list, componentSourceFiles) {
  const out = [], have = new Set(list.map((k) => k.name)), main = new Map(list.map((k) => [resolve(ROOT, k.file), k.name]));
  const folders = new Set([...main.keys()].map((f) => dirname(dirname(f))));
  let files; try { files = componentSourceFiles(ROOT, cfg).filter((f) => /\.[jt]sx$/i.test(f) && (main.has(f) || folders.has(dirname(dirname(f)))) && !isTestFile(f, { root: ROOT }) && !isStoryFile(f, { root: ROOT })); } catch { return out; }
  for (const f of files) {
    let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
    const names = [...exportsOf(text).values].filter((n) => /^[A-Z][a-z]\w*$/.test(n) && !have.has(n) && n !== main.get(f) && new RegExp(`(?:interface|type)\\s+${n}Props\\b`).test(text)
      && new RegExp(`(?:function\\s+${n}\\b|(?:const|let|var)\\s+${n}\\b[^=]*=\\s*(?:\\(|function|[a-z(]|(?:React\\.)?(?:forwardRef|memo)))`).test(text));
    if (!names.length) continue;
    let index = null; for (const i of ['index.ts', 'index.tsx', 'index.js', 'index.jsx']) { try { index = readFileSync(join(dirname(f), i), 'utf8'); break; } catch { /* the next */ } }
    const stem = basename(f).replace(/\.[^.]+$/, '');
    for (const n of names) {
      if (index != null && basename(f) !== 'index.tsx' && basename(f) !== 'index.jsx' && !new RegExp(`\\b${escRe(n)}\\b|export\\s*\\*\\s*from\\s*['"]\\./${escRe(stem)}(?:\\.\\w+)?['"]`).test(index)) continue;
      have.add(n); out.push({ name: n, file: slashed(relative(ROOT, f)), layer: 'components', aliases: [], part: true });
    }
  }
  return out;
}

export async function componentFilesOf(ROOT, cfg = {}) {
  let IL = null;
  try { IL = (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg); } catch { /* no intent layer */ }
  const list = [];
  for (const e of IL?.entities ?? []) {
    if (!['components', 'templates'].includes(e.layer) || !e.code) continue;
    const rel = String(e.code).replace(/^\.?\//, '');
    if (existsSync(resolve(ROOT, rel))) list.push({ name: nameOfEntity(e), file: rel, layer: e.layer, aliases: e.aliases ?? [], entity: e });
  }
  if (!list.length) {
    try { const { codeComponents, apartByFolder } = await import('./component-source.mjs'); for (const k of apartByFolder(codeComponents(ROOT, cfg))) list.push({ name: k.name, file: k.file, layer: 'components', aliases: [], ...(k.shared ? { tag: k.name } : {}) }); } catch { /* none */ }
  }
  return { list, IL };
}

// What the documentation says, without Figma: each component's intent layer page, and the pages of the other layers as
// the rules (prototype-context.mjs contextFrom, read from the intent layer alone). → the prototype context
export async function pageContext(ROOT, cfg, page) {
  const { contextFrom } = await import('./prototype-context.mjs');
  const { componentIntent } = await import('./intent-layer.mjs');
  const IL = page.intentLayer;
  const names = Object.keys(page.components);
  const intent = { components: {} };
  // A component's page by the name the code gives it, else by the page's title or another name it goes by, however each
  // writes it (Data table, data-table and DataTable): the page's own title before another page's other name.
  const paged = (IL?.entities ?? []).filter((e) => ['components', 'templates'].includes(e.layer)), byName = new Map(paged.map((e) => [nameOfEntity(e), e])), byTitle = new Map();
  for (const e of paged) if (e.name && !byTitle.has(norm(e.name))) byTitle.set(norm(e.name), e);
  for (const e of paged) for (const a of e.aliases ?? []) if (!byTitle.has(norm(a))) byTitle.set(norm(a), e);
  // Several components whose folder is what the page is about, with none of that name: Note's page is InlineNote's too.
  const ofFolder = (n) => { const c = page.components[n], d = c?.part && basename(dirname(c.file)); return d && !names.some((x) => norm(x) === norm(d)) ? byTitle.get(norm(d)) : undefined; };
  const entityOf = Object.fromEntries(names.map((n) => [n, byName.get(n) ?? byTitle.get(norm(n)) ?? byTitle.get(norm(page.components[n]?.tag ?? n)) ?? ofFolder(n)]));
  // What the code says of a component in the comment on it: what it is for, and how to use it (@useWhen, @dontUse). Its
  // page in the intent layer, where there is one, is the team's own word and stands alone.
  const saysOf = (n) => (entityOf[n] ? null : page.components[n].says);
  const catalog = { components: Object.fromEntries(names.map((n) => [n, { description: saysOf(n)?.purpose ?? '', props: {} }])) };
  for (const n of names) {
    const e = entityOf[n], { purpose: _purpose, accessibility: _a11y, ...guidance } = saysOf(n) ?? {};
    intent.components[n] = { design: { annotations: [] }, code: {}, ...(Object.keys(guidance).length ? { guidance } : {}), ...(e ? { intentLayer: componentIntent(e, IL._source) } : {}) };
  }
  for (const L of ['system', 'foundations', 'patterns', 'templates', 'pages', 'flows']) intent[L] = { intentLayer: (IL?.entities ?? []).filter((e) => e.layer === L).map((e) => componentIntent(e, IL._source)) };
  const aliases = Object.fromEntries(Object.values(page.components).flatMap((c) => (c.aliases ?? []).map((a) => [a, c.name])));
  // The team's guidelines files (Notion, GitLab or committed), section by section: the team's words, not Figma's.
  const sections = [];
  try {
    const { guidelineFiles } = await import('./intent-gen.mjs');
    const { sectionsOf } = await import('./prototype-context.mjs');
    for (const rel of guidelineFiles(cfg)) { let t = ''; try { t = readFileSync(resolve(ROOT, rel), 'utf8'); } catch { continue; } if (/\.json$/i.test(rel)) { for (const [k, v] of Object.entries(JSON.parse(t) ?? {})) if (typeof v === 'string' && v.trim()) sections.push({ heading: /^_?general$/i.test(k) ? null : k, body: v.trim(), file: rel }); } else for (const x of sectionsOf(t)) sections.push({ ...x, file: rel }); }
  } catch { /* no guidelines */ }
  const ctx = contextFrom(catalog, intent, sections, { aliases });
  const src = IL?._source ?? {};
  const sources = [
    ...[...new Set(sections.map((x) => x.file))].map((f) => ({ what: 'guidelines', detail: f })),
    { what: 'the code', detail: `${names.length} components, each read from its own file: its props, events and slots, and the fields of each list it takes` },
    ...(IL ? [{ what: 'the intent layer', detail: `${IL.entities.length} pages from ${String(src.url ?? src.label ?? 'the intent layer').replace(/^https?:\/\//, '')}${src.ref ? ` @ ${src.ref}` : ''}${src.sha ? ` ${String(src.sha).slice(0, 8)}` : ''} (a line marked Draft is left out)` }] : []),
    ...(!page.seen ? [productPagesRead(page.files ?? [])] : !page.seen.product ? [{ what: 'no product', detail: `nothing here makes a page with the system yet, so how a page is put together comes from ${sections.length ? 'the guidelines and the cards' : 'the cards'} alone${page.seen.story || page.seen.examples.length ? ` (each component's use is read from the system's own ${[page.seen.examples.length ? `${page.seen.examples.length} example${page.seen.examples.length === 1 ? '' : 's'}` : null, page.seen.story ? `${page.seen.story} stor${page.seen.story === 1 ? 'y' : 'ies'}` : null].filter(Boolean).join(' and ')})` : ''}` }]
      : [{ what: 'the product', detail: `${page.seen?.product ?? (page.files ?? []).length} pages and screens, read for how each component is used` }]),
  ];
  return { ...ctx, sources, templates: page.templates ?? [], productScreens: [], screens: [] };
}

// The literal a bound value is: written in place ([{ … }]) or a name the script gives one (tabs, tabs.value, {tabs}).
function valueOf(raw, bindings) {
  const t = String(raw ?? '').trim().replace(/^\{([\s\S]*)\}$/, '$1').trim();
  if (/^[[{]/.test(t)) return readLiteral(t);
  const name = /^([A-Za-z_$][\w$]*)(?:\.value)?$/.exec(t)?.[1];
  if (!name) return mappedItems(t);
  if (bindings[name] == null) return UNKNOWN;
  const v = readLiteral(bindings[name]);
  return v === UNKNOWN ? mappedItems(bindings[name]) : v;
}

const HTML = new Set('a abbr address article aside audio b bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp section select slot small source span strong sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr svg path g circle rect line polyline polygon use defs symbol'.split(' '));
const BUILTIN = new Set(['component', 'transition', 'transitiongroup', 'keepalive', 'teleport', 'suspense', 'routerlink', 'routerview', 'nuxtlink', 'nuxtpage', 'slot', 'fragment', 'reactfragment', 'svelteself', 'sveltecomponent', 'sveltewindow', 'sveltehead', 'sveltebody', 'svelteelement', 'sveltefragment', 'sveltedocument', 'svelteoptions']);
const LOOKALIKE = /^(button|input|table|modal|dialog|header|toast|dropdown|card|toolbar|tooltip|popover|select|checkbox|radio|switch|toggle|tab|tabs|badge|chip|tag|avatar|menu|drawer|panel|alert|banner|snackbar)$/;

// What a tag is: the system component it resolves to, an element, a built-in, or a component the system does not have.
// A file of a copy of the system, as the system's own file it copies (null when it is not in a copy).
const copiedFrom = (f, copies = []) => { const c = f && copies.find((x) => slashed(f).startsWith(slashed(x.dir) + '/')); return c ? join(c.from, slashed(relative(c.dir, f))) : null; };
function componentOf(tag, { imports, file, ROOT, aliases, byFile, globals, components, pkg = null, entry = null, copies = [], followed = null }) {
  const t = String(tag), key = norm(t);
  if (t === '#fragment' || BUILTIN.has(key) || BUILTIN.has(norm(t.replace(/^svelte:/, 'svelte')))) return { builtin: true };
  // Imported under this name (PascalCase, or kebab-case in a template).
  const local = [...imports.keys()].find((n) => n === t || norm(n) === key);
  if (local) {
    const from = imports.get(local);
    const own = !!pkg && (from === pkg || from.startsWith(pkg + '/'));
    const r = own && from === pkg ? (entry ? { file: entry } : { file: null, wanted: ROOT }) : resolveImport(from, file, { aliases });
    const part = r.file ? byFile.parts?.get(r.file)?.get(importedName(imports, local) ?? local) : null;
    if (part) return { name: part, local };
    if (r.file && byFile.has(r.file)) return { name: byFile.get(r.file), local };
    const copied = copiedFrom(r.file, copies);
    if (copied && byFile.has(copied)) return { name: byFile.get(copied), local, copy: r.file };
    if (own) {
      // From the system's own package: what its entry hands on under that name, else the component the code calls by
      // it (a package whose entry is a build not made yet still names its components).
      const as = importedName(imports, local) ?? local;
      const via = exportedComponent(r.file, as, { ROOT, aliases, byFile, followed });
      if (via) return { name: via, local };
      const want = norm(as === 'default' ? local : as);
      const named = Object.values(components).find((c) => norm(c.name) === want || (c.tag && norm(c.tag) === want) || (c.aliases ?? []).some((a) => norm(a) === want));
      if (named) return { name: named.name, local };
      return { imported: from, resolved: r, local, ownPackage: true, as: as === 'default' ? local : as };
    }
    // Through the folder's index, which hands the system's own component on.
    const handed = r.file && /^index\.[jt]sx?$/.test(basename(r.file)) ? exportedComponent(r.file, importedName(imports, local) ?? local, { ROOT, aliases, byFile, followed }) : null;
    if (handed) return { name: handed, local };
    // An icon or a pictogram of the system's own package for them: the system's, though no component of it.
    const scope = /^(@[^/]+)\//.exec(pkg ?? '')?.[1];
    if (scope && from.startsWith(`${scope}/`) && /(^|[-/])(icons?|pictograms?)([-/]|$)/i.test(from.slice(scope.length + 1))) return { builtin: true };
    return { imported: from, resolved: r, local };
  }
  // A part written on the component it belongs to (<Tile.Header>), as the component's own file hangs it there.
  const dotted = /^([A-Z][\w$]*)\.([A-Z][\w$]*)$/.exec(t), space = dotted && !imports.has(dotted[1]) ? wholeModules(imports).get(dotted[1]) : null;
  if (space) {
    const at = pkg && space === pkg ? entry : resolveImport(space, file, { aliases }).file, names = at && byFile.parts?.get(at);
    const g = names && Object.values(components).find((c) => c.group && names.get(c.group.name) === c.name)?.group, p = g?.parts.find((x) => x.name === dotted[2]);
    const n = p && Object.values(components).find((c) => c.memberOf === g.name && c.member === p.name)?.name; if (n) return { name: n, local: dotted[1] };
  }
  if (dotted && imports.has(dotted[1])) {
    const whole = componentOf(dotted[1], { imports, file, ROOT, aliases, byFile, globals, components, pkg, entry, copies, followed }).name, c = components[whole];
    if (c?.group) { const n = Object.values(components).find((x) => x.memberOf === c.group.name && x.member === dotted[2])?.name; return n ? { name: n, local: dotted[1] } : { unknown: true }; }
    let text = ''; try { text = c ? readFileSync(resolve(ROOT, c.file), 'utf8') : ''; } catch { /* no file: no parts known */ }
    const is = new RegExp(`\\b${dotted[1]}\\.${dotted[2]}\\s*=\\s*([A-Z][\\w$]*)`).exec(text)?.[1] ?? (new RegExp(`Object\\.assign\\([^;]*\\b${dotted[2]}\\b`).test(text) ? new RegExp(`\\bconst\\s+${dotted[2]}\\s*=\\s*([A-Z][\\w$]*)\\s*;`).exec(text)?.[1] ?? dotted[2] : null);
    if (is) { const n = Object.values(components).find((x) => x.name === is || x.tag === is)?.name; return n ? { name: n, local: dotted[1] } : { builtin: true }; }
  }
  if (globals.has(key)) { const g = globals.get(key); return components[g] ? { name: g } : { builtin: true }; }
  if (HTML.has(t.toLowerCase()) && !/[A-Z]/.test(t)) return { element: true };
  // A custom element: one of the system's by its tag.
  if (t.includes('-')) { const n = Object.values(components).find((c) => c.tag && c.tag.toLowerCase() === t.toLowerCase()); if (n) return { name: n.name }; }
  if (!/[A-Z]/.test(t) && !t.includes('-')) return { element: true };   // an element the list does not have (an SVG one)
  return { unknown: true };
}

// The system's components whose name says a need ("secret field" → secretField, "a grid of rates" → rateGrid): the
// words of the name that say what it is, not the ones every name shares.
const NAME_FILLER = new Set(['input', 'button', 'general', 'primary', 'secondary', 'tertiary', 'quaternary', 'group', 'field', 'item', 'container', 'base', 'main', 'default', 'list', 'card', 'page', 'header', 'template', 'new', 'old', 'v2', 'simple', 'basic', 'panel', 'bar', 'view', 'text', 'title', 'content', 'wrapper', 'layout', 'section', 'row', 'cell', 'body', 'icon', 'label', 'state']);
const nameWords = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !NAME_FILLER.has(w));
export function systemFor(need, components) {
  const words = new Set(String(need).toLowerCase().split(/[^a-z0-9]+/).map((w) => w.replace(/s$/, '')));
  return Object.keys(components ?? {}).filter((n) => { const own = nameWords(n).map((w) => w.replace(/s$/, '')); return own.length && own.every((w) => words.has(w)); });
}

// The elements a page may hold besides the system's components: they group and draw nothing of their own.
const GROUPING = new Set(['div', 'span', 'template', 'slot', 'main', 'section', 'header', 'footer', 'nav', 'aside', 'article', 'form']);
// What a whole HTML page is written in, drawing nothing of its own (a fragment has none of them).
const DOCUMENT = new Set(['html', 'head', 'body', 'title', 'meta', 'link', 'base', 'script', 'noscript']);

// HTML's global attributes: what any element, a component's root included, takes without a prop.
const GLOBAL_ATTR = /^(class|classname|style|id|key|ref|slot|role|title|tabindex|hidden|lang|dir|draggable|part|is|name|for|htmlfor|aria-.*|data-.*|v-.*)$/i;
const DOM_EVENT = /^(click|dblclick|input|change|focus|blur|focusin|focusout|keydown|keyup|keypress|mousedown|mouseup|mouseenter|mouseleave|mouseover|mouseout|mousemove|pointerdown|pointerup|pointerenter|pointerleave|pointermove|submit|scroll|wheel|contextmenu|touchstart|touchend|touchmove|dragstart|dragend|drop|load|error|animationend|transitionend)$/i;
// The attributes of an element a component hands on to it with the rest of what it is given ({...rest}): a link's, where
// what it draws is one, and a form's or a field's. Its own types name them as "a link's props", which no card spelled out,
// so a menu link was refused its address.
const HANDED_ON = [
  [/<a\b|\bLink\b|\bAnchor|\bhref\b/, ['href', 'target', 'rel', 'download']],
  [/<form\b/, ['noValidate', 'autoComplete', 'method', 'action']],
  [/<input\b|<textarea\b/, ['autoComplete', 'autoFocus', 'inputMode', 'spellCheck', 'maxLength', 'minLength', 'pattern', 'enterKeyHint']],
];
const restNames = (text) => {
  const names = [...String(text).matchAll(/\.\.\.\s*([A-Za-z_$][\w$]*)\s*,?\s*\}\s*(?:=|:|\)|,)/g)].map((m) => m[1]);
  return [...new Set([...names, ...names.flatMap((n) => [...String(text).matchAll(new RegExp(`\\b(?:const|let)\\s+([\\w$]+)\\s*(?::[^=\\n]+)?=\\s*${escRe(n)}\\b`, 'g'))].map((m) => m[1]))])];
};
// The rest gathered into an object of its own first (`const shared = { id, ...rest }`), then spread or given to what makes
// the element's props (`{...inputProps({ shared })}`): the names of those objects.
const gathered = (text, names) => {
  const out = [], t = String(text);
  for (const m of t.matchAll(/\b(?:const|let)\s+([\w$]+)\s*(?::[^=\n]+)?=\s*\{/g)) {
    let i = m.index + m[0].length, d = 1; for (; i < t.length && d; i++) d += t[i] === '{' ? 1 : t[i] === '}' ? -1 : 0;
    if (names.some((n) => new RegExp(`\\.\\.\\.\\s*${escRe(n)}\\b`).test(t.slice(m.index + m[0].length, i)))) out.push(m[1]);
  }
  return out;
};
const handsOnAt = (text) => {
  const rest = restNames(text), re = escRe;
  const at = [...rest, ...gathered(text, rest)].flatMap((n) => [`[\\s>(]\\{\\s*\\.\\.\\.\\s*\\(?\\s*${re(n)}\\b[^{},]*\\}`, `[\\s>(]\\{\\s*\\.\\.\\.\\s*[\\w$.]+\\(\\s*\\{?[^()]*\\b${re(n)}\\b`]).map((p) => String(text).search(new RegExp(p))).filter((i) => i >= 0);
  return at.length ? Math.min(...at) : -1;
};
export function passedOn(text, props = []) {
  if (handsOnAt(text) < 0) return [];
  const own = new Set(props.map(norm));
  return [...new Set(HANDED_ON.filter(([is]) => is.test(text)).flatMap(([, names]) => names))].filter((n) => !own.has(norm(n)));
}
// A prop its types ask for and the component sets itself on what it draws, after everything it was given: whatever a page
// passes never arrives, so it is not one to give.
export function withoutItsOwn(api, text) {
  const at = handsOnAt(text); if (at < 0) return api;
  const after = String(text).slice(at), tag = after.slice(0, after.search(/\/>|\n\s*>/) + 1);
  // What it takes out of its props by name, beside the rest it hands on.
  const taken = [...String(text).matchAll(/\{((?:[^{}]|\{[^{}]*\})*?),\s*\.\.\.\s*[\w$]+\s*,?\s*\}/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')).join(',');
  const own = Object.keys(api.props ?? {}).filter((p) => new RegExp(`\\s${p}=\\{`).test(tag) && !new RegExp(`(?:^|,)\\s*['"]?${p}['"]?\\s*(?:[,=:]|$)`).test(taken) && !new RegExp(`\\bprops\\.${p}\\b`).test(text));
  if (!own.length) return api;
  return { ...api, props: Object.fromEntries(Object.entries(api.props).filter(([p]) => !own.includes(p))), events: (api.events ?? []).filter((e) => !own.some((p) => norm(p) === norm(e) || norm(p) === norm(`on${e}`))) };
}

const SYSTEM_PROP_OF = (c, name) => Object.keys(c.props ?? {}).find((p) => p === name || norm(p) === norm(name));

// ── The check ───────────────────────────────────────────────────────────────────
// context: the prototype context (prototype-context.mjs loadContext): its containment rules, limits, "never" sentences
// and template pages. → { findings: [{ level, line, message, kind }], gaps: [{ need, searched, why, line }], used }
// An icon a page passes, held against the ones the code has. The rule is the owner's: a prototype uses the code's
// icons, never Figma's. An icon the code lacks renders as nothing in the product - a blank where a control should be -
// and until now the page was called made of the system all the same.
//
// A prop carries one when its name is "icon" or ends in "Icon" (leadingIcon, trailingIcon, startIcon). The value is
// compared on its bare name, so "chevron-down" and "icon-chevron-down" are the same icon however the project writes it.
export const ICON_PROP = /^icon$|icon$/i;
export const bareIcon = (v) => String(v ?? '').trim().toLowerCase().replace(/^icon[-_]?/, '').replace(/[^a-z0-9]+/g, '');
// The icon it meant: one letter added, missing, changed or two swapped, else one whose bare name starts the same.
export function nearestIcon(value, icons = []) {
  const want = bareIcon(value);
  if (!want) return null;
  const near = (a, b) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  };
  const by = icons.map((id) => [bareIcon(id), id]);
  return (by.find(([b]) => near(b, want)) ?? by.find(([b]) => b.startsWith(want) || want.startsWith(b)))?.[1] ?? null;
}
// → the icons this page passes that the code does not have, each with the nearest the code does.
export function unknownIcons(nodes = [], icons = []) {
  if (!icons.length) return [];                                  // nothing read: never call an icon missing on no evidence
  const have = new Set(icons.map(bareIcon));
  const out = [];
  for (const n of nodes) for (const a of n.attrs ?? []) {
    if (a.kind !== 'prop' || a.bound) continue;                  // a bound value is decided at runtime, not here
    if (!ICON_PROP.test(a.name) || typeof a.value !== 'string') continue;
    const bare = bareIcon(a.value);
    if (!bare || have.has(bare)) continue;
    out.push({ tag: n.tag, prop: a.name, value: String(a.value).trim(), line: a.line ?? n.line, near: nearestIcon(a.value, icons) });
  }
  return out;
}

const slotsSay = (c) => (c.slots.named.length ? ` (its slots: ${[...(c.slots.default ? ['default'] : []), ...c.slots.named].join(', ')})` : '');

// What an element asks of the component directly around it, by the slot it names or by what an Angular component picks:
// the words of what is wrong, or null. Its own parent alone is asked, never a component further out: a piece inside a
// plain element goes where that element goes. A <slot> passed on through another component is held the same way, by its
// slot="…", its own name being a slot of the page's.
function slotFault(n, parents, pageSyntax, system) {
  if (pageSyntax === 'svelte') return null;
  let at = parents.length - 1, stepped = false;
  // Written in the page and never in what it becomes: a condition or a list around the element.
  while (at >= 0 && (parents[at].tag === '#fragment' || parents[at].tag === 'ng-container' || (pageSyntax === 'vue' && parents[at].tag === 'template' && !parents[at].attrs.some((a) => a.kind === 'slot' || a.kind === 'slotTarget')))) { at--; stepped = true; }
  const parent = parents[at], c = parent?.system ? system.components[parent.system] : null;
  if (!c || c.slots.unread || !(c.slots.named.length || c.slots.default)) return null;
  const says = n.attrs.find((a) => a.raw === 'slot');
  const written = !says ? null : says.bound ? readLiteral(String(says.value).replace(/^\{([\s\S]*)\}$/, '$1')) : says.value ?? '';
  // A name only known when the page runs: said nothing of.
  if (says && (typeof written !== 'string' || /[\s{}$]|^_+$/.test(written))) return null;
  const name = written || null, line = says?.line ?? n.line;
  const fault = (message) => ({ line, message, component: parent.system });
  if (c.syntax === 'html') {
    if (!name || c.slots.named.includes(name)) return null;
    if (name === 'default' && c.slots.default) return fault(`${parent.tag} has no slot named "default": its own is the one with no name, so take slot="default" off`);
    return fault(`${parent.tag} has no slot "${name}"${slotsSay(c)}`);
  }
  if (c.syntax !== 'angular' || stepped || n.tag === 'ng-container' || n.tag === 'ng-template' || c.slots.finds) return null;
  const selects = c.slots.selects ?? [], as = n.attrs.find((a) => /^ngProjectAs$/i.test(a.raw))?.value;
  const tidy = (x) => String(x).replace(/['"\s]/g, '');
  const picks = selects.map((s) => (typeof as === 'string' ? s.split(',').some((x) => tidy(x) === tidy(as)) : picksContent(s, n)));
  if (picks.some((p) => p !== false)) return null;
  if (name && !c.slots.through) {
    if (name === 'default' && c.slots.default) return null;
    const by = selects.filter((s) => norm(s.replace(/^\[\s*slot\s*=/, '')) === norm(name));
    return fault(by.length ? `${parent.tag} takes its "${name}" by ${by[0]}, which slot="${name}" is not` : `${parent.tag} has no slot "${name}"${slotsSay(c)}`);
  }
  return c.slots.default || !selects.length ? null : fault(`<${n.tag}> is not shown in ${parent.tag}, which takes only ${selects.join(', ')}`);
}

export function checkPage(file, text, system, { context = null, within = [] } = {}) {
  const findings = [], gaps = [], used = {};
  let cur = {};   // the component being read, and the prop a finding is about
  const add = (level, line, message, kind, extra = {}) => findings.push({ level, line, message, kind, ...cur, ...extra });
  const src = splitSource(file, text);
  if (!src.syntax) return { findings: noteFired('page-check.mjs', [{ level: 'error', line: 1, message: `${file}: not a page the check reads (Vue, Svelte, JSX/TSX or HTML)`, kind: 'file' }], { kinds: ['file'] }), gaps, used };
  const abs = resolve(system.ROOT, file), aliases = pageAliases(system);
  const imports = importsOf(src.script), bindings = literalBindings(src.script);
  const tree = parseMarkup(src.markup, { syntax: src.syntax, line: src.line });
  // An import a file does not give stops the page before it draws a thing: said with the names that file does give.
  for (const [local, from] of imports) {
    const at = resolveImport(from, abs, { aliases }).file;
    if (!at || !/\.[cm]?[jt]sx?$/.test(at)) continue;
    let gives; try { gives = exportsOf(readFileSync(at, 'utf8')); } catch { continue; }
    const as = importedName(imports, local) ?? local;
    if (gives.open || gives.values.has(as) || gives.types.has(as) || !gives.values.size) continue;
    const hint = gives.values.has(local) ? `write import { ${local} } from '${from}'` : as !== 'default' && gives.values.has('default') ? `write import ${local} from '${from}'` : `it gives ${[...gives.values].slice(0, 6).join(', ')}`;
    const line = Math.max(1, text.split('\n').findIndex((l) => l.includes(`'${from}'`) || l.includes(`"${from}"`)) + 1);
    add('error', line, `import of ${as === 'default' ? `${local}, as the default,` : as} from '${from}': that file does not give it, so the page would not draw; ${hint}`, 'import');
  }
  const names = Object.keys(system.components);
  const tagOf = (n) => system.components[n]?.tag ?? n;
  const nodes = [];
  const markupNodes = [];   // the nodes as written, for the checks that read what a page passes (its icons)
  const idOf = new Map();
  let seq = 0;
  const outside = [];   // the elements that are not components: said to the person, so nothing of the page's own is quiet
  const isHtml = /\.html?$/i.test(String(file));
  for (const x of ownInScript(text, { html: isHtml, tags: new Set(Object.values(system.components).map((c) => c.tag).filter(Boolean)) })) add('error', x.line, x.message, 'style');
  if (isHtml) for (const x of ownStyleSheets(text, (href) => !/^(?:[a-z]+:)?\/\//i.test(href) && existsSync(resolve(dirname(abs), href)) && dirname(resolve(dirname(abs), href)) !== dirname(abs) && resolve(dirname(abs), href).startsWith(system.ROOT))) add('error', x.line, x.message, 'style');

  walk(tree, (n, parents) => {
    const what = componentOf(n.tag, { imports, file: abs, ROOT: system.ROOT, aliases, byFile: system.byFile, globals: system.globals, components: system.components, pkg: system.pkg ?? null, entry: system.entry ?? null, copies: system.copies ?? [] });
    // An element that carries a part's own attribute (Angular: <button acmeFoldoutTrigger>) is that part.
    const held = what.element && src.syntax !== 'jsx' ? Object.values(system.components).find((c) => / /.test(c.tag ?? '') && c.memberOf && n.attrs.some((a) => norm(a.raw ?? a.name) === norm(c.tag.split(' ').pop()))) : null;
    if (held) { used[held.name] = (used[held.name] ?? 0) + 1; n.dressed = true; }
    cur = what.name ? { component: what.name } : {};
    n.system = what.name ?? null;   // for the page's quality review (page-quality.mjs), the same for every framework
    const id = `n${++seq}`;
    idOf.set(n, id);
    const parentId = parents.length ? idOf.get(parents[parents.length - 1]) : null;
    nodes.push({ id, component: what.name ?? '#element', children: [], parent: parentId, line: n.line });
    markupNodes.push(n);
    if (parentId) nodes.find((x) => x.id === parentId).children.push(id);
    const misplaced = slotFault(n, parents, src.syntax, system);
    if (misplaced) add('error', misplaced.line, misplaced.message, 'slot', { component: misplaced.component });

    // Nothing of the page's own: a style that is not the system's, or an element that draws (a heading,
    // a paragraph, a button, an image) instead of the system's component for it. Watched in a real run: the menu was
    // set beside the page with the page's own flex and a width read from Figma, and the check called it "made of the
    // system". Only elements that group and draw nothing stay; whatever the code does not give is a data-missing box.
    for (const a of n.attrs) if (/^(?:(?::|v-bind:)?style|style:.+)$/i.test(a.raw ?? '')) {
      // A page may arrange itself with the system's own spaces, widths and text styles (page-layout.mjs): nothing else.
      const wrong = system.layout ? styleFindings(a, system.layout, { imports, bindings, scope: /^(@[^/]+)\//.exec(system.pkg?.name ?? system.pkg ?? '')?.[1] ?? null, own: !what.name && GROUPING.has(String(n.tag).toLowerCase()) }) : [];   // kept by an engine that did not read them yet: the next full check does
      if (wrong.length) add('error', a.line ?? n.line, `<${n.tag}> ${a.raw}: a style of the page's own (${wrong.join('; ')}). A page may arrange its parts with the system's spaces, widths and text styles; how a part looks is the component's, and what the code does not give is a data-missing div`, 'style');
    }
    // A plain element the component round it is made to be given (its own styles dress it), and the words inside one.
    const round = parents[parents.length - 1], el = n.tag.toLowerCase();
    n.dressed = !!held || !!what.element && !!round && ((round.system && !!system.components[round.system]?.dresses?.includes(el)) || (!!round.dressed && (WITHIN_TEXT.has(el) || (el === 'li' && /^(ul|ol)$/i.test(round.tag)))));
    const missing = n.attrs.find((a) => /^data-missing$/i.test(a.raw ?? a.name));
    if (what.element && !missing && !DOCUMENT.has(el) && !((src.syntax === 'html' || src.syntax === 'vue') && el === 'template')) outside.push({ tag: el, line: n.line, ...(n.dressed ? { given: true } : {}) });
    // Something the page waits for from a person (a picture, a film): the system has the place for it, so it is no gap.
    const coming = what.element && n.attrs.find((a) => /^data-to-come$/i.test(a.raw ?? a.name));
    if (coming) { if (!coming.value || coming.value === true) add('error', n.line, 'data-to-come names nothing: write what is to come ("a picture of the harbour")', 'gap'); return; }
    // A gap marked on a component the page does use: it is there, and a part of it does not meet the request (its
    // words in another language, with no prop to change them). The component stays; the part is the team's to add.
    const marked = n.attrs.find((a) => /^data-gap$/i.test(a.raw ?? a.name));
    if (marked) {
      const at = (k) => n.attrs.find((a) => new RegExp(`^data-${k}$`, 'i').test(a.raw ?? ''))?.value ?? null;
      if (!marked.value) add('error', n.line, 'data-gap names no need: write what the component lacks for this page', 'gap');
      else gaps.push({ need: String(marked.value), kind: 'part', part: at('gap-part'), searched: at('searched'), why: at('why'), line: n.line });
    }
    if (what.element && !missing && !n.dressed && !GROUPING.has(n.tag.toLowerCase()) && !(src.syntax === 'html' && DOCUMENT.has(n.tag.toLowerCase()))) add('error', n.line, `<${n.tag}> is the page's own element, not the system's: use the system's component for it (its card: --prototype --catalog --for "<the need>"), or write the need as a data-missing div`, 'component');
    if (missing) {
      const at = (k) => n.attrs.find((a) => new RegExp(`^data-${k}$`, 'i').test(a.raw ?? ''))?.value ?? null;
      gaps.push({ need: String(missing.value ?? ''), searched: at('searched'), why: at('why'), line: n.line });
      if (!missing.value) add('error', n.line, 'data-missing names no need: write the need it stands for', 'gap');
      // A need the system has a component for is not a gap: one whose name says the need, unless the page says it looked
      // at it (data-searched) and why it does not fit (data-why).
      const has = systemFor(String(missing.value ?? ''), system.components).filter((x) => !norm(at('searched') ?? '').includes(norm(x)));
      if (has.length && !at('why')) add('error', n.line, `"${missing.value}" is not missing: the system has ${has.slice(0, 3).join(', ')} (its card: --prototype --catalog --detail ${has[0]}). Use it, or name it in data-searched and say in data-why why it does not fit`, 'gap', { component: has[0] });
      else if (has.length) add('warning', n.line, `"${missing.value}": the system has ${has.slice(0, 3).join(', ')}; the page says why none fits, so it stays a gap for the design team to decide`, 'gap');
      return;
    }

    // The page itself, shown in another state from its own file (export const Empty = () => <Orders empty />): what it
    // draws is read where it is written.
    if (what.unknown && src.syntax === 'jsx' && new RegExp(`export\\s+default\\s+(?:async\\s+)?(?:function\\s+)?${n.tag}\\b`).test(text)) return;
    if (what.unknown && src.syntax === 'jsx' && [...text.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:const|let|function|class)\s+([A-Z]\w*)\b/g)].some((m) => m[1] === n.tag)) { add('error', n.line, `<${n.tag}> is a part this page makes for itself, and what it holds is not read: write it where it stands, or keep it as a function called there ({${n.tag[0].toLowerCase()}${n.tag.slice(1)}(…)})`, 'component'); return; }
    if (what.unknown) { const guess = nearName(n.tag, names.map(tagOf)); add('error', n.line, `<${n.tag}> is not a component of the system${guess ? ` (did you mean ${guess}?)` : ''}: import the system's component, or write the need as a data-missing box`, 'component'); return; }
    if (what.imported) {
      if (what.ownPackage) { const guess = nearName(what.as, names.map(tagOf)); add('error', n.line, `<${n.tag}> is imported from ${what.imported}, the system's own package, which has no ${what.as}${guess ? ` (did you mean ${guess}?)` : ''}: use one of the system's components, or write the need as a data-missing box`, 'component'); return; }
      if (what.resolved.file === null && [...system.roots].some((r) => slashed(what.resolved.wanted).startsWith(slashed(r) + '/'))) { add('error', n.line, `<${n.tag}> is imported from ${what.imported}, which is not a file of the system${nearName(what.imported.split('/').pop(), names.map(tagOf)) ? ` (did you mean ${nearName(what.imported.split('/').pop(), names.map(tagOf))}?)` : ''}`, 'component'); return; }
      const inSystem = what.resolved.file && [...system.roots].some((r) => slashed(what.resolved.file).startsWith(slashed(r) + '/'));
      if (inSystem) return;   // a part of a system component (its cell, its row): the system's own
      // Another prototype beside this one, shown in another state (<Orders empty />): a page, held to the same check here,
      // so what it writes of its own is still said.
      const other = what.resolved.file;
      if (other && dirname(other) === dirname(abs) && syntaxOf(other) && other !== abs && importedName(imports, n.tag) === 'default') {
        let its = null; try { its = within.includes(other) ? { findings: [], gaps: [], used: {} } : checkPage(slashed(relative(system.ROOT, other)), readFileSync(other, 'utf8'), system, { context, within: [...within, abs] }); } catch { /* not there: said below */ }
        if (its) {
          for (const f of its.findings) if (f.level === 'error') add('error', n.line, `${slashed(relative(system.ROOT, other))}:${f.line}  ${f.message}`, f.kind);
          for (const [k, v] of Object.entries(its.used)) used[k] = (used[k] ?? 0) + v;
          gaps.push(...its.gaps);
          return;
        }
      }
      const like = names.find((x) => norm(x) === norm(n.tag)) ?? (LOOKALIKE.test(norm(n.tag)) ? n.tag : null);
      add('error', n.line, `<${n.tag}> is a component of its own (from ${what.imported}), not the system's${like ? `; it is named like the system's ${like}: use it` : ''}. A page is made of the system's components; a need nothing fits is a data-missing box`, 'component');
      return;
    }
    if (!what.name) return;
    const c = system.components[what.name];
    used[what.name] = (used[what.name] ?? 0) + 1;
    // The whole a part belongs to is used where its outermost part stands.
    if (c.memberOf && /\./.test(c.tag ?? '') && !parents.some((p) => p.system === c.memberOf || system.components[p.system]?.memberOf === c.memberOf)) used[c.memberOf] = (used[c.memberOf] ?? 0) + 1;
    if (c.group && !c.group.draws) { add('error', n.line, `<${n.tag}> ${aloneWords(c.group)}`, 'component'); return; }
    const given = new Set();
    for (const a of n.attrs) {
      if (a.kind === 'directive' || a.kind === 'slotTarget') continue;   // the slot it fills is its parent's (slotFault)
      if (a.kind === 'slot') {
        const ok = a.name === 'default' ? c.slots.default || !c.slots.named.length : c.slots.named.includes(a.name);
        if (!ok && !c.slots.unread && (c.slots.named.length || c.slots.default)) add('error', a.line, `${n.tag} has no slot "${a.name}"${slotsSay(c)}`, 'slot');
        continue;
      }
      if (a.kind === 'event') {
        // A listener is how an event the component marks as required is given.
        const asProp = SYSTEM_PROP_OF(c, `on${a.name}`) ?? SYSTEM_PROP_OF(c, a.name);
        if (asProp) given.add(asProp);
        if (c.events.some((e) => norm(e) === norm(a.name) || norm(e) === norm(`on${a.name}`))) continue;
        if (DOM_EVENT.test(a.name)) continue;
        const guess = nearName(a.name, c.events);
        add('error', a.line, `${n.tag} emits no "${a.name}"${guess ? ` (did you mean ${guess}?)` : c.events.length ? ` (it emits: ${c.events.join(', ')})` : ' (it emits nothing)'}`, 'event');
        continue;
      }
      if (a.kind === 'model') {
        const p = SYSTEM_PROP_OF(c, a.name);
        const back = c.events.some((e) => norm(e) === norm(`update:${a.name}`) || (src.syntax === 'svelte'));
        if (!p || !back) add('error', a.line, `${n.tag} takes no two-way "${a.name}"${p ? `: it emits no update:${a.name}; give :${a.name} and listen to its event` : ''}`, 'model');
        else { given.add(p); if (c.props[p].retired) add('warning', a.line, retiredLine(`${n.tag} "${p}"`, c.props[p].retired), 'prop', { component: what.name }); }
        continue;
      }
      // A prop.
      const nameIs = a.name;
      if (src.syntax === 'jsx' && /^on[A-Z]/.test(nameIs)) {
        // An on… prop is a prop too: one the component requires is given here.
        const asProp = SYSTEM_PROP_OF(c, nameIs);
        if (asProp) given.add(asProp);
        if (asProp || c.events.some((e) => norm(e) === norm(nameIs) || norm(`on${e}`) === norm(nameIs)) || DOM_EVENT.test(nameIs.slice(2)) || c.propList?.names?.includes(nameIs)) continue;
        if (c.propList?.whole === false) { add('warning', a.line, notRead(n.tag, nameIs, c.propList), 'event'); continue; }
        add('error', a.line, `${n.tag} has no "${nameIs}"${nearName(nameIs, [...Object.keys(offered(c.props)), ...c.events]) ? ` (did you mean ${nearName(nameIs, [...Object.keys(offered(c.props)), ...c.events])}?)` : ''}`, 'event');
        continue;
      }
      const p = SYSTEM_PROP_OF(c, nameIs);
      if (!p) {
        if (GLOBAL_ATTR.test(a.raw ?? nameIs) || GLOBAL_ATTR.test(nameIs)) continue;
        if (c.passes?.some((x) => norm(x) === norm(nameIs)) || takesName(c.propList, nameIs)) continue;   // its element's own, handed on
        if (c.propList?.whole === false) { add('warning', a.line, notRead(n.tag, nameIs, c.propList), 'prop'); continue; }
        const guess = nearName(nameIs, Object.keys(offered(c.props)));
        add('error', a.line, `${n.tag} has no prop "${nameIs}"${guess ? ` (did you mean ${guess}?)` : ''}`, 'prop');
        continue;
      }
      given.add(p);
      const def = c.props[p] ?? {};
      if (def.retired) { add('warning', a.line, retiredLine(`${n.tag} "${p}"`, def.retired), 'prop', { component: what.name }); continue; }
      const type = String(def.type ?? '').toLowerCase();
      if (c.propUses?.[p] === 'unread') {
        const same = Object.entries(c.props).filter(([q, d]) => q !== p && !c.propUses[q] && String(d?.type ?? '').toLowerCase() === type).map(([q]) => q);
        add('warning', a.line, `${n.tag} takes "${p}" and its own code never reads it, so giving it shows nothing${/^number$/.test(type) && same.length && same.length <= 6 ? `. Its other number options are ${same.join(', ')}` : ''}`, 'prop', { component: what.name });
      }
      // A value as written: static, or a bound literal ('primary', 2, true).
      const lit = !a.bound ? (a.value === true ? true : a.value) : (() => { const v = readLiteral(String(a.value).replace(/^\{([\s\S]*)\}$/, '$1')); return v === UNKNOWN ? UNKNOWN : v; })();
      if (typeof lit === 'string' && def.retiredValues?.[lit]) add('warning', a.line, retiredLine(`${n.tag} ${p}="${lit}"`, def.retiredValues[lit], { value: true }), 'value', { component: what.name });
      if (Array.isArray(def.options) && def.options.length && (typeof lit === 'string' || typeof lit === 'number') && takesValue(def, lit) !== 'yes') add(takesValue(def, lit) === 'no' ? 'error' : 'warning', a.line, `${n.tag} ${p}="${lit}" is not one of ${valueWords(offered({ p: def }).p ?? def).join(', ')}`, 'value');
      if (/^bool/.test(type) && !a.bound && typeof a.value === 'string' && /^(false|0|no|off)$/i.test(a.value) && src.syntax !== 'html') add('error', a.line, `${n.tag} ${p}="${a.value}" is the text "${a.value}", which turns it on: write ${src.syntax === 'vue' ? `:${p}="false"` : `${p}={false}`}`, 'value');
      // The data a list or object prop is given, against what it takes.
      if (a.bound && (c.fields[p] || system.uses[`${what.name}\u0000${p}`])) {
        const v = valueOf(a.value, bindings);
        if (v !== UNKNOWN && v != null && typeof v === 'object') {
          const real = system.uses[`${what.name}\u0000${p}`];
          const known = c.fields[p] ? Object.keys(c.fields[p]) : null;
          const required = requiredKeys(real?.values ?? []).filter((k) => !known || known.includes(k));
          for (const f of shapeFindings(v, c.fields[p] ?? null, { required })) {
            if (f.kind === 'unknown' && codeReads(system, c).has(f.key)) continue;   // its code reads it: the comment left it out
            if (f.kind === 'type') { add('error', a.line, `${n.tag} ${p}: "${f.path}${f.key}" takes ${f.takes === 'array' ? 'a list' : 'an object'}, and ${JSON.stringify(f.given)} is neither: leave it out for what the component does by itself, or give it what its comment describes`, 'shape', { prop: p }); continue; }
            if (f.kind === 'unknown') { const guess = nearName(f.key, f.known); add('error', a.line, `${n.tag} ${p}: "${f.path}${f.key}" is not a field it takes${guess ? ` (did you mean ${guess}?)` : ` (its fields: ${f.known.join(', ')})`}`, 'shape', { prop: p }); }
            else add('error', a.line, `${n.tag} ${p}: item ${f.item + 1} has no "${f.key}", which every use in the code gives (${real.file}:${real.line})`, 'shape', { prop: p });
          }
        }
      }
    }
    // What a spread holds ({...getSelectionProps()}) is known only when it runs: nothing is said to be missing beside one.
    const spread = src.syntax !== 'vue' && n.attrs.some((a) => /^\{\s*\.\.\./.test(a.raw ?? '')) || n.attrs.some((a) => /^v-bind$/.test(a.raw ?? a.name ?? '') || a.kind === 'spread');
    if (!spread) for (const [p, def] of Object.entries(c.props)) if (def.required && !def.retired && !given.has(p) && !(p === 'children' && (n.children.length || !/\/>\s*$/.test(src.markup.slice(n.at, n.end)))) && !n.attrs.some((a) => a.kind === 'model' && norm(a.name) === norm(p)) && !handedDown(p, parents, system)) add('error', n.line, `${n.tag} needs "${p}" (required)`, 'prop');
    // A component that emits a new value of one of its own props holds that state for nobody: the page does. Used with
    // neither side - no value given and nothing listening - whatever it controls cannot move, and a control that does
    // nothing reads as broken in a review. Its own documentation says to bind both.
    for (const p of Object.keys(c.props)) {
      if (given.has(p)) continue;
      const emits = c.events.find((e) => norm(e) === norm(`update:${p}`) || norm(e) === norm(`${p}Change`) || norm(e) === norm(`${p}Changed`));
      if (!emits) continue;
      const heard = n.attrs.some((a) => (a.kind === 'model' && norm(a.name) === norm(p))
        || (a.kind === 'event' && (norm(a.name) === norm(emits) || norm(a.name) === norm(`on${emits}`)))
        || (a.kind === 'prop' && norm(a.name) === norm(`on${emits}`)));
      if (!heard) add('error', n.line, `${n.tag} holds no "${p}" of its own: it emits ${emits}, so the page keeps that state and gives it back. With neither side bound, nothing it changes moves. Give :${p} and listen to ${emits}${src.syntax === 'vue' ? `, or v-model:${p}` : ''}`, 'controlled', { prop: p });
    }
    // Children for a component with nowhere to show them.
    const kids = n.children.filter((k) => k.tag !== 'template' || !k.attrs.some((a) => a.kind === 'slot'));
    if (kids.length && !c.slots.unread && !c.slots.default && !c.slots.named.length && src.syntax !== 'jsx' && !(c.props.children)) add('error', n.line, `${n.tag} has no slot: what is written inside it is not shown`, 'slot');
    for (const k of n.children.filter((x) => x.tag === 'template')) for (const s of k.attrs.filter((a) => a.kind === 'slot')) if (!(s.name === 'default' ? c.slots.default : c.slots.named.includes(s.name)) && !c.slots.unread && (c.slots.named.length || c.slots.default)) add('error', s.line, `${n.tag} has no slot "${s.name}"${slotsSay(c)}`, 'slot');
    // A label a documented "never" rules out.
    const label = n.attrs.find((a) => a.kind === 'prop' && !a.bound && /^(label|text|title|labelContent)$/i.test(a.name))?.value;
    if (context && typeof label === 'string') for (const r of ruledOut(context.components?.[what.name], label, what.name)) add('warning', n.line, `${n.tag} "${label}": its documentation says "${r.sentence}"; check this use`, 'rule');
  });

  // Where the design's width and the code's disagree, for a component this page actually uses. A finding, never a gap:
  // a gap is what the design system lacks and that list writes into Figma, while this is the code and the design
  // saying different things about the same component. A warning, because the page may still be right - but whoever
  // lays the page out should know the component will not hold the width the design gives it.
  for (const n of new Set(markupNodes.map((x) => x.system).filter(Boolean))) {
    const c = system.components[n];
    for (const d of widthDifferences(c?.box, c?.codeBox)) {
      cur = { component: n };
      add('warning', 1, `${n}: the design says ${d.field} ${d.design}px, the code says ${d.code}${d.rule ? ` (${d.rule})` : ''}: it will not hold the width the design gives it`, 'width');
    }
  }

  // A behaviour this page wires that no rule describes. The request that asked for it is a question about the
  // documentation, not an instruction: built silently it teaches the team a pattern nobody decided, and the system's
  // own helper may already do otherwise. Said once per component and behaviour, never once per use.
  for (const u of unruledBehaviours(markupNodes, context)) {
    cur = { component: u.component };
    add('warning', u.line, `${u.component} wires ${u.behaviour} (${u.attr}) and no rule describes it: leave it as the code does it, and put the question to the team`, 'behaviour');
  }
  cur = {};

  // An icon the code does not have. The owner's rule: a prototype uses the code's icons, never Figma's - an icon only
  // Figma has renders as nothing in the product, and the page looked finished. A project whose icons could not be read
  // says nothing here rather than calling every icon missing.
  for (const u of unknownIcons(markupNodes, system.icons ?? [])) {
    cur = {};
    const to = renamedTo(system.iconRenames ?? (system.ROOT ? iconRenames(repoOf(system.ROOT)) : null), bareIcon(u.value));
    add('error', u.line, to ? `${u.tag} ${u.prop}="${u.value}": the system renamed this icon to "${to}": write "${to}"` : `${u.tag} ${u.prop}="${u.value}": the code has no such icon, so it draws nothing${u.near ? ` (its nearest is "${u.near}")` : ''}`, 'icon');
  }

  // Where the documentation says a component goes, and how many a page may hold.
  cur = {};
  for (const f of insideFindings(context?.inside ?? [], nodes, ['#element'])) {
    const n = [...idOf].find(([, v]) => v === f.id)?.[0];
    add('error', n?.line ?? 1, f.message, 'rule', { component: nodes.find((x) => x.id === f.id)?.component });
  }
  for (const l of context?.limits ?? []) if ((used[l.component] ?? 0) > l.max) add('error', 1, `${used[l.component]} ${l.component} on this ${l.per}, and the guidelines allow ${l.max}: "${l.sentence}" (${l.from})`, 'rule');
  // The template first, where the documentation has templates: a page made of none starts from no template.
  // A stylesheet of the page's own: the same rule, for every rule in it.
  cur = {};
  for (const m of String(text).matchAll(/<style\b[^>]*>/gi)) add('error', text.slice(0, m.index).split('\n').length, 'a <style> of the page\'s own: a page is only the system\'s components, laid out by its templates and slots. A layout, a size or a colour the code does not give is a need the system lacks: write a data-missing div for it, never a value of your own', 'style');
  const templates = context?.templates?.length ? context.templates.filter((t) => names.includes(t)) : templatesOf(context, names);
  if (templates.length && Object.keys(used).length && !templates.some((t) => used[t])) add('error', tree.children[0]?.line ?? 1, `the page starts from no template: the documentation chooses a template first (${templates.join(', ')})`, 'rule');
  // What the template was filled with, against what its documentation says it holds. The check read that a page
  // started from a template and never read the body: an agent put one kind of control inside a panel where the team
  // uses another, nothing in the documentation said which a panel takes, and the check had nothing to hold it to.
  // A warning and never an error, said once a template: the page may well be right, and what is wrong is that
  // nobody decided it.
  // Each component's other names (its aliases → its name): system.aliases is where imports lead, not what a component is called.
  const nameAliases = Object.fromEntries(Object.values(system.components ?? {}).flatMap((c) => (c.aliases ?? []).map((a) => [a, c.name])));
  for (const f of bodyFindings(templateBodies(nodes, context, templates, { aliases: nameAliases }))) {
    cur = { component: f.template };
    add(f.level, f.line, f.message, 'rule');
  }
  cur = {};
  noteFired('page-check.mjs', findings);
  return { findings: findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1) || a.line - b.line), gaps, used, outside, syntax: src.syntax, tree, markup: src.markup, script: src.script };
}

// The keys a component's own code reads (row.hint, { cellId }, 'tooltipText'), in its file and the files of its
// folder: a field its doc comment leaves out is still one it takes.
// Whether a component around it gives its children this very prop (a group its options' name): the group was given it, and
// its own code hands it on. Asked again of each option, the check refused a page that worked.
const HANDS_DOWN = /\bcloneElement\s*\(|\bcreateContext\b|\.Provider\b|\bprovide\s*\(|\bsetContext\s*\(|\bquerySelectorAll\s*\(|\bcontentChildren\b|@ContentChildren\b/;
function handedDown(p, parents, system) {
  return parents.some((n) => {
    const c = n.system ? system.components[n.system] : null;
    if (!c || !n.attrs?.some((a) => norm(a.name) === norm(p))) return false;
    if (c._hands == null) { try { c._hands = readFileSync(resolve(system.ROOT, c.file), 'utf8'); } catch { c._hands = ''; } }
    return HANDS_DOWN.test(c._hands) && new RegExp(`\\b${p}\\b\\s*[:,}=]`).test(c._hands);
  });
}

function codeReads(system, c) {
  if (c._reads) return c._reads;
  const out = new Set();
  const dir = dirname(resolve(system.ROOT, c.file));
  const files = [];
  const scan = (d, depth = 0) => { if (depth > 3 || files.length > 300) return; let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of list) { const q = join(d, e.name); if (e.isDirectory()) scan(q, depth + 1); else if (/\.(vue|svelte|[jt]sx?|mjs)$/.test(e.name)) files.push(q); } };
  scan(dir);
  for (const f of files) {
    let t; try { t = readFileSync(f, 'utf8'); } catch { continue; }
    for (const m of t.matchAll(/(?:\??\.|\[['"])([A-Za-z_$][\w$]*)/g)) out.add(m[1]);
    for (const m of t.matchAll(/\{\s*([A-Za-z_$][\w$]*(?:\s*,\s*[A-Za-z_$][\w$]*)*)\s*\}\s*=/g)) for (const k of m[1].split(',')) out.add(k.trim());
  }
  c._reads = out;
  return out;
}

// The system's templates: the components the intent layer's template pages are about.
export function templatesOf(context, names) {
  const pages = [...new Set((context?.rules ?? []).filter((r) => /\(templates?,\s*intent layer\)/i.test(r.title)).map((r) => r.title.split(' · ')[0].replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+template$/i, '').trim()))];
  return pages.map((p) => names.find((n) => norm(n) === norm(p)) ?? names.find((n) => norm(n) === norm(`${p}template`))).filter(Boolean);
}

// ── What an agent reads before writing a page ───────────────────────────────────
// How the framework writes an event listener and a two-way binding.
const ON = { vue: (e) => `@${e}`, svelte: (e) => `on:${e}`, jsx: (e) => (/^on[A-Z]/.test(e) ? e : `on${e[0].toUpperCase()}${e.slice(1)}`), html: (e) => `@${e}` };
// A prop's kind as the code says it: its declared type, else the kind of its default (text, number, true/false).
const typeWord = (d) => String(d?.type ?? (typeof d?.default === 'string' ? 'text' : typeof d?.default === 'number' ? 'number' : typeof d?.default === 'boolean' ? 'boolean' : 'any')).replace(/\s*\|\s*/g, '|');
const fieldWords = (fields, depth = 0) => Object.entries(fields ?? {}).map(([k, v]) => (v.fields && depth < 1 ? `${k}{${fieldWords(v.fields, depth + 1)}}` : k)).join(', ');

// The width the code itself gives a component, beside the design's. Every value says how sure the reading is, because
// the capture knows: a reading taken from one source alone, or one the two readings disagreed on, is said as such
// rather than printed as plain fact. A width the capture could not read is said out loud too - silence here reads as
// "the code constrains nothing", which is the opposite.
// → one line, or null when the capture says nothing about this component's width.
const pxOf = (v) => (typeof v === 'number' && v > 0 && Number.isFinite(v) ? `${Math.round(v)}px` : null);
const SURE = { 'single-source': ' (read from one source)', uncertain: ' (the two readings disagreed)', 'not-read': ' (not read)' };
export function codeWidthLine(codeBox) {
  if (!codeBox) return null;
  const say = (w) => {
    if (!w) return null;
    if (w.how) return w.how;                                        // not a width to compare: say what it does instead
    if (w.confidence === 'not-read') return null;                   // nothing was read: nothing to say about it
    const px = pxOf(w.code);
    return px ? px + (SURE[w.confidence] ?? '') : null;
  };
  const how = say(codeBox.width);
  const bounds = [
    !codeBox.minWidth?.unset && say(codeBox.minWidth) && `never under ${say(codeBox.minWidth)}`,
    !codeBox.maxWidth?.unset && say(codeBox.maxWidth) && `never over ${say(codeBox.maxWidth)}`,
  ].filter(Boolean);
  if (!how && !bounds.length) return null;
  return [how && (codeBox.width?.how ? how : `fixed at ${how}`), bounds.join(' and ')].filter(Boolean).join(', ');
}

// Where the design's box and the code's disagree. A difference is a finding about the code, never a gap: a gap is what
// the design system lacks, and that list writes into Figma. → [{ field, design, code }]
export function widthDifferences(box, codeBox) {
  if (!box || !codeBox) return [];
  const out = [];
  for (const k of ['minWidth', 'maxWidth']) {
    const fig = box[k], w = codeBox[k];
    if (typeof fig !== 'number' || !(fig > 0) || !w || w.how || w.unset) continue;   // nothing to compare, or not comparable
    if (w.confidence === 'not-read' || !Number.isFinite(w.code)) continue;
    if (Math.abs(w.code - fig) < 0.5) continue;
    out.push({ field: w.field, design: Math.round(fig), code: w.value ?? `${Math.round(w.code)}px`, rule: w.rule });
  }
  return out;
}

// The box the design gives a component, as a card says it: how it takes its width, how wide it is there, and the least
// and most it may be. "fills its row" and "hugs its content" are what an agent needs to lay things out; a width in
// pixels is what it needs to know a fixed one. → one line, or null when the design says nothing.
export function boxLine(box) {
  if (!box) return null;
  const h = String(box.sizing?.h ?? '').toUpperCase();
  const px = (v) => (typeof v === 'number' && v > 0 ? `${Math.round(v)}px` : null);
  const how = h === 'FILL' ? 'fills what holds it' : h === 'HUG' ? 'hugs its content' : h === 'FIXED' ? `fixed at ${px(box.width) ?? 'a width the capture did not read'}` : null;
  const bounds = [px(box.minWidth) && `never under ${px(box.minWidth)}`, px(box.maxWidth) && `never over ${px(box.maxWidth)}`].filter(Boolean);
  // A width worth saying for a component that hugs or fills too: it is what the design drew it at.
  const drawn = how && h !== 'FIXED' && px(box.width) ? `, ${px(box.width)} in the design` : '';
  if (!how && !bounds.length) return null;
  return [how ?? 'width not read', bounds.join(' and ')].filter(Boolean).join(', ') + drawn;
}

// The components in its own folder that draw a component inside them, when nothing outside the folder does: a part (a
// file's name inside a file's row), whose look comes from the whole. Read from the files' own imports. → names
export function partOf(page, name) {
  const c = page.components[name]; if (!c?.file || !page.ROOT) return [];
  const dir = dirname(c.file), base = basename(c.file).replace(/\.[^.]+$/, ''); if (/^index$/i.test(base)) return [];
  const all = Object.values(page.components), reads = (f) => { try { return readFileSync(resolve(page.ROOT, f), 'utf8'); } catch { return ''; } };
  const kin = all.filter((o) => o !== c && o.file && o.file !== c.file && dirname(o.file) === dir); if (!kin.length) return [];
  const inside = kin.filter((o) => new RegExp(`from\\s+['"]\\./${base}(?:\\.\\w+)?['"]`).test(reads(o.file))).map((o) => o.name);
  // Named after the whole it belongs to (AcmeTabs, AcmeTabsBar) it is one of its pieces by design: said for others only.
  return inside.length > 1 && !inside.some((n) => name.startsWith(n)) ? inside.sort((a, b) => b.length - a.length).slice(0, 2) : [];
}

// One card per component: how to import it, write it, what it takes (each list's fields), emits and holds, and its first
// use in the code. names: the components to show. → lines
export function usageCards(page, names, { importLine = null, context = null } = {}) {
  const out = [];
  for (const name of names) {
    const c = page.components[name];
    if (!c) continue;
    const on = ON[c.syntax] ?? ON.vue;
    const imp = importLine ? importLine(c.memberOf && /\./.test(c.tag ?? '') ? page.components[c.memberOf] ?? c : c) : null;
    out.push(`  ${name}${imp ? `  ${imp}` : ''}`);
    const props = Object.entries(offered(c.props)).map(([p, d]) => {
      const f = c.fields[p];
      const kind = f ? `${typeWord(d).includes('array') ? 'list' : 'object'} of {${fieldWords(f)}}` : Array.isArray(d.options) && d.options.length ? valueWords(d).join('|') : c.typed?.[p] ?? typeWord(d);
      return `${p}${d.required ? '*' : ''} ${kind}${d.default != null && d.default !== '' && typeof d.default !== 'object' ? ` = ${d.default}` : ''}${c.propUses?.[p] === 'unread' ? ' (its code never reads it: nothing shows it)' : c.propUses?.[p] === 'spoken' ? ' (read out by screen readers, never drawn)' : ''}`;
    });
    const within = partOf(page, name);
    if (c.group) out.push(...groupLines(c.group, { indent: '      ' }));
    if (c.group && !c.group.draws) { cardUse(name); continue; }
    if (c.memberOf) out.push(`      a part of ${c.memberOf}, written <${c.tag}>, ${c.goes}`);
    if (c.unreadWhy) { out.push(`      its props are not listed: ${c.unreadWhy}`); continue; }
    if (within.length) out.push(`      a part ${within.join(' and ')} ${within.length > 1 ? 'are' : 'is'} made of: use the whole one, which gives it its look and its words; alone it may show neither`);
    if (props.length) out.push(`      props: ${props.join(' · ')}${Object.values(c.props).some((d) => d.required) ? '   (* required)' : ''}`);
    const gone = Object.entries(c.props).flatMap(([p, d]) => (d.retired ? [[p, d.retired]] : Object.entries(d.retiredValues ?? {}).map(([v, r]) => [`${p}="${v}"`, r])));
    if (gone.length) out.push(`      retired, never write: ${gone.map(([w, r]) => `${w}${r.useInstead ? ` → ${r.useInstead}` : r.why ? ` (${r.why})` : ''}`).join(' · ')}`);
    if (c.passes?.length) out.push(`      also takes, for the element it draws: ${c.passes.join(' · ')}`);
    const more = listNote(c.propList); if (more) out.push(`      ${more}`);
    if (c.events.length) out.push(`      events: ${c.events.map((e) => `${on(e)}${c.eventPayloads[e] ? `(${c.eventPayloads[e]})` : ''}`).join(' · ')}`);
    // A web component with none of its own is heard all the same, and a card that says nothing leaves that to a guess.
    if (c.native) {
      const through = c.native.filter((e) => !c.events.includes(e));
      if (through.length) out.push(`      ${c.events.length ? 'also heard on it' : 'sends no event of its own, heard on it'}: ${through.map(on).join(' · ')}, the browser's own, from what is inside it (event.composedPath()[0] is the part itself)`);
      else if (!c.events.length) out.push(`      sends no event${c.slots.default ? ': listen to what is put inside it' : ''}`);
    }
    if (c.icons?.length) out.push(`      icons it has, by name (for its own option and any other component's icon name): ${c.icons.join(', ')}`);
    const slots = [...(c.slots.default ? ['default'] : []), ...c.slots.named];
    out.push(`      slots: ${slots.length ? slots.map((x) => `${x}${c.slots.props?.[x] ? ` (gives ${[c.slots.props[x]].flat().join(', ')})` : ''}`).join(' · ') : 'none: nothing goes inside it'}`);
    const width = boxLine(c.box);
    if (width) out.push(`      width: ${width}`);
    // What the code does with that width, which is not always what the design drew.
    const inCode = codeWidthLine(c.codeBox);
    if (inCode) out.push(`      width in the code: ${inCode}`);
    // Which behaviours the documentation describes for it, when it describes any. Nothing is said where it describes
    // none: most components select, sort, expand and filter nothing, and a line on every card saying so is noise.
    // Wiring one the documentation does not describe is caught by the check, at the moment it is wired.
    const ruled = context ? [...ruledBehaviours(context, name)] : [];
    if (ruled.length) out.push(`      documented behaviour: ${ruled.join(' · ')}`);
    if (!c.events.some((e) => /^update:/.test(e))) out.push('      no two-way binding: give the value, listen to its event, set the value yourself');
    else {
      // The props it gives back: it holds none of them, so a page that binds neither side gets a control that moves
      // nothing. Said here as well as refused by the check, since the card is what an agent reads before it writes.
      const held = c.events.filter((e) => /^update:/.test(e)).map((e) => e.slice(7)).filter((p) => Object.keys(c.props).some((x) => norm(x) === norm(p)));
      if (held.length) out.push(`      holds none of ${held.join(', ')}: the page keeps ${held.length === 1 ? 'it' : 'them'}. Give the value and listen to its update, or v-model it`);
    }
    cardUse(name);
  }
  return out;
  // Its first use in the code, and how its parts go together as the system's own stories have it: the fullest first,
  // each named by its file.
  function cardUse(name) {
    const u = page.firstUse?.[name];
    if (u) { out.push(`      in the code (${u.file}:${u.line}): ${u.code}`); for (const d of u.data.slice(0, 2)) out.push(`        ${d}`); }
    const whole = [...(page.together?.[name] ?? [])].sort((a, b) => b.parts.length - a.parts.length || a.file.localeCompare(b.file));
    const folders = new Map(); for (const w of whole.slice(0, 10)) { const d = w.file.slice(0, w.file.lastIndexOf('/') + 1); folders.set(d, [...(folders.get(d) ?? []), w.file.slice(d.length)]); }
    if (whole.length) out.push(`      put together by the system itself (open the one nearest the request before writing, and compose it the same way): ${[...folders].map(([d, f]) => `${d}${f.length > 1 ? `{${f.join(', ')}}` : f[0]}`).join(' · ')}`);
  }
}

// A name a build shortened to a letter or two, or one from its own chunks, is no helper anyone wrote.
const builtChunk = (i) => /(^|\/)(chunks?|assets)\//.test(i.from) || i.local.length <= 2;

// How the project writes a page, read from its code. → lines
export function pageConventions(page, { cmd = 'rms-design-system-engine', names = null } = {}) {
  const syntax = Object.values(page.components).map((c) => c.syntax).filter(Boolean).sort((a, b) => Object.values(page.components).filter((c) => c.syntax === b).length - Object.values(page.components).filter((c) => c.syntax === a).length)[0] ?? 'vue';
  const ext = { vue: '.vue', svelte: '.svelte', jsx: '.jsx', html: '.html' }[syntax];
  // The project's own alias, never the system's package name: that one leads to the whole folder, and how a product
  // beside the system imports it is said on each card.
  // Never one no setting declares and no file uses: nothing resolves it.
  const alias = page.aliases?.find((a) => a.from && !a.exact && !a.glued && a.from !== page.pkg && !(a.assumed && !a.used) && existsSync(a.to) && Object.values(page.components).some((c) => slashed(resolve(page.ROOT, c.file)).startsWith(slashed(a.to) + '/')));
  const helpers = new Map();
  for (const u of Object.entries(page.firstUse ?? {}).filter(([n]) => !names || names.includes(n)).map(([, u]) => u)) for (const i of (u.from ?? 'product') === 'product' ? u.imports ?? [] : []) if (/[/@~.]/.test(i.from) && !/\.(css|scss|svg|png)$/.test(i.from) && !/^[A-Z]/.test(i.local) && !builtChunk(i)) helpers.set(i.from, [...new Set([...(helpers.get(i.from) ?? []), i.local])]);
  return [
    `  a page is ${ext === '.jsx' ? 'a .jsx or .tsx' : `a ${ext}`} file in prototypes/${page.seen && !page.seen.product ? ', made of the components as their cards write them (there is no product here to follow)' : ', written as the product\'s own pages are'}${syntax === 'vue' && page.style?.setup > page.style.pages / 2 ? ', with <script setup>' : ''}`,
    ...(alias ? [`  imports go through ${alias.from}/ (${slashed(relative(page.ROOT, alias.to))}/), as each card writes them${syntax === 'vue' ? ', without the .vue' : ''}`] : [`  imports are written from the page itself (../), as each card writes them`]),
    ...(syntax === 'html' && Object.values(page.components).some((c) => /-/.test(c.tag ?? '')) ? ['  each component is written as its tag alone: the check draws the page with the system\'s own scripts and theme, so the page needs no import and no link to them'] : []),
    ...(!page.style?.twoWay ? ['  no component takes a two-way binding (v-model / bind:): data goes in by its props and comes back by its events'] : []),
    ...[...helpers].slice(0, 6).map(([from, names]) => `  ${from} already has ${names.join(', ')}: use them, never a copy`),
    `  a need the system has nothing for is <div data-missing="<the need>" data-searched="<what you looked at>" data-why="<why none fits>" />, listed for the design team; never a component, a colour or a size of its own`,
    '  a picture or a film nobody has given yet is <div data-to-come="<what it shows>"></div>, in the place it goes: the system has the component for it, so it is not a gap',
    `  then ${cmd} --prototype prototypes/<Name>${ext}, and fix each ❌ until it says the page is ready`,
  ];
}

// What the use of each component was read from: a product's pages, or the system's own files when there are none.
export function productPagesRead(files) {
  const pages = files.filter((f) => f.productName).length;
  return pages ? { what: 'the product', detail: `${pages} pages and screens, read for how each component is used` }
    : { what: 'no product', detail: `${files.length ? `${files.length} of the system's own files, read for how each component is used. ` : ''}No product's page was found, so nothing here shows a whole page: build it from the cards and the rules below, and say so to the person` };
}

// The page system and the rules the check holds a page to, kept for the edit hook (which must answer at once).
export function pageCache(page, context) {
  return {
    at: new Date().toISOString(), ROOT: page.ROOT, layout: keptLayout(page.layout),
    components: Object.fromEntries(Object.entries(page.components).map(([n, c]) => [n, { ...c, _reads: undefined, commentWords: undefined }])), templates: page.templates ?? [],
    byFile: [...page.byFile], parts: [...(page.byFile.parts ?? [])].map(([f, m]) => [f, [...m]]), roots: [...page.roots], aliases: page.aliases, globals: [...page.globals], pkg: page.pkg ?? null, entry: page.entry ?? null, copies: page.copies ?? [], protoOutside: !!page.protoOutside, uses: page.uses, firstUse: page.firstUse, importSeen: page.importSeen, style: page.style,
    context: { inside: context?.inside ?? [], limits: context?.limits ?? [], templates: context?.templates ?? [], rules: (context?.rules ?? []).filter((r) => /\(templates?,\s*intent layer\)/i.test(r.title)).map((r) => ({ title: r.title })), components: Object.fromEntries(Object.entries(context?.components ?? {}).map(([n, k]) => [n, { never: k.never ?? [], ...(k.intentLayer ? { intentLayer: { examples: k.intentLayer.examples ?? [] } } : {}) }])) },
  };
}
export function fromCache(j) {
  return { page: { ...j, layout: readLayout(j.layout), byFile: Object.assign(new Map(j.byFile), { parts: new Map((j.parts ?? []).map(([f, m]) => [f, new Map(m)])) }), roots: new Set(j.roots), globals: new Map(j.globals) }, context: j.context };
}

// The system components a piece of code imports (an intent layer example: import TabStrip from '@/…/tabs/TabStrip'), by
// where each import leads. → [names]
export function importedComponents(page, text) {
  const out = [];
  const imports = importsOf(String(text ?? '').replace(/```\w*/g, '\n'));
  for (const local of imports.keys()) {
    const n = componentOf(local, { imports, file: join(page.ROOT, 'src', 'x.js'), ROOT: page.ROOT, aliases: page.aliases ?? [], byFile: page.byFile, globals: new Map(), components: page.components ?? {}, pkg: page.pkg ?? null, entry: page.entry ?? null, copies: page.copies ?? [] }).name;
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

// The edit hook: a page written in prototypes/ is held to the system the moment it is written, from the system the last
// --prototype run kept (OUT_DIR/prototypes/page-system.json), so the hook answers at once. → the reason text, or null.
export function pageHookCheck(event, { root, cfg = {}, outDir = '.design-system-engine-out' } = {}) {
  if (cfg.hooks === false || cfg.editCheck === false) return null;
  const file = event?.tool_input?.file_path;
  if (!file || !syntaxOf(file) || /\.json$/i.test(file)) return null;
  const abs = resolve(root, file), dir = resolve(root, cfg.prototype?.dir ?? 'prototypes');
  if (!slashed(abs).startsWith(slashed(dir) + '/')) return null;
  let cache;
  try { cache = JSON.parse(readFileSync(join(root, outDir, 'prototypes', 'page-system.json'), 'utf8')); } catch { return null; }
  let text;
  try { text = readFileSync(abs, 'utf8'); } catch { return null; }
  const { page, context } = fromCache(cache);
  const r = checkPage(slashed(relative(root, abs)), text, page, { context });
  recordInventions(root, outDir, slashed(relative(root, abs)), r, { page, context, by: 'edit' });
  const errors = r.findings.filter((f) => f.level === 'error');
  if (!errors.length) return null;
  return [`rms-design-system-engine checked this page against the design system: ${errors.length} thing${errors.length === 1 ? '' : 's'} the system does not have, or a rule it breaks.`,
    ...errors.map((f) => `  ${slashed(relative(root, abs))}:${f.line}  ${f.message}`),
    'Fix them in this file now, from the cards of rms-design-system-engine --prototype --catalog (--detail <name> for one).'].join('\n');
}

// ── Why an agent got it wrong ───────────────────────────────────────────────────
// Each mistake, held against the documentation it had: a gap (its page is missing, shows no example, or the code's
// comment says nothing of what a list takes), or written and not followed. → { gap, need, why }
export function whyOf(f, page, context) {
  const name = f.component;
  if (!name) return { gap: false, need: null, why: f.kind === 'component' ? 'it wrote a component the system does not have' : 'the page' };
  const il = context?.components?.[name]?.intentLayer;
  const c = page.components?.[name];
  if (f.kind === 'rule') return { gap: false, need: null, why: 'the rule is written; the agent did not follow it' };
  if (!il) return { gap: true, need: 'page', why: 'it has no page in the intent layer' };
  if (f.kind === 'shape' && c && f.prop && !c.fields?.[f.prop]) return { gap: true, need: 'fields', why: `the code's comment does not say what ${f.prop} takes` };
  if (!(il.examples ?? []).length) return { gap: true, need: 'example', why: 'its page shows no example of it in use' };
  return { gap: false, need: null, why: 'its page has an example; the agent wrote it otherwise' };
}

// Every check's mistakes, kept: how much agents invent, where, and why. OUT_DIR/prototypes/inventions.json holds each
// run (the page, when, by the command or the edit hook, each mistake with its why) and, per component, the count, the
// kinds and what its documentation lacked. → the record
export function recordInventions(root, outDir, file, result, { page, context, by = 'command', now = new Date().toISOString() } = {}) {
  const path = join(root, outDir, 'prototypes', 'inventions.json');
  let rec = { runs: [] };
  try { rec = JSON.parse(readFileSync(path, 'utf8')); } catch { /* the first */ }
  const items = result.findings.filter((f) => f.level === 'error').map((f) => ({ kind: f.kind, component: f.component ?? null, prop: f.prop ?? null, message: f.message, ...whyOf(f, page, context) }));
  rec.runs = [...(rec.runs ?? []), { at: now, page: file, by, errors: items.length, gaps: result.gaps.length, items }].slice(-300);
  const byComponent = {};
  for (const r of rec.runs) for (const it of r.items) {
    if (!it.component) continue;
    const b = byComponent[it.component] ?? (byComponent[it.component] = { count: 0, kinds: {}, needs: {}, followed: 0, last: [] });
    b.count++; b.kinds[it.kind] = (b.kinds[it.kind] ?? 0) + 1;
    if (it.gap) b.needs[it.need] = { why: it.why, n: (b.needs[it.need]?.n ?? 0) + 1 }; else b.followed++;
    b.last = [{ message: it.message, page: r.page, at: r.at }, ...b.last].slice(0, 5);
  }
  rec.byComponent = byComponent;
  rec.$description = 'What agents got wrong in prototypes, each mistake with why (a gap in the documentation, or written and not followed). Generated by rms-design-system-engine --prototype and the edit hook.';
  try { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(rec, null, 2) + '\n'); } catch { /* the report still says it */ }
  return { rec, items };
}
