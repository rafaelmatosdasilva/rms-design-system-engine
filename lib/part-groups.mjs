// part-groups.mjs - a component made of named parts: one name that holds them (Foldout.Root, Foldout.Item), or one
// element whose parts are elements of their own (acme-foldout, acme-foldout-item).
//
// Many systems export a name that draws nothing by itself. Listed as a component with no props, it had an agent write
// <Foldout />, which draws nothing. So the parts are read one by one, each with its own props, slots and events, how
// it is really written, and which part the team's own examples put it in. What no example shows is said as not shown,
// never guessed.
//
// The ways a system keeps its parts, each read from the code:
//   object     export const Foldout = { Root: FoldoutRoot, Item: FoldoutItem }        (React, Vue)
//   namespace  export * as Foldout from './foldout', or import * as … export { … }       (React, Vue)
//   static     Card.Header = CardHeader, Object.assign(CardRoot, { Header: CardHeader })     (React, Vue)
//   list       export const ACME_FOLDOUT = [AcmeFoldout, AcmeFoldoutItem], or an NgModule's exports (Angular)
//   elements   <acme-foldout> and <acme-foldout-item>: the part's name carries the whole's and the team's own
//              examples put it inside (Web Components, Angular)
// An object of things that are not parts of one (a set of icons, a map of pages) is no group: its parts carry its name,
// or one of them is its Root.
//
//   declaredGroups(ROOT, cfg, { read, files }) → [{ name, file, form, draws, parts: [{ name, component, file, local, call }] }]
//     name: the outer name · file: where it is put together · draws: whether the outer name draws by itself
//     a part's file is null and its package named where it is another library's
//   partGroups(ROOT, cfg, { read, files, api }) → the same and the elements form, each part with props, slots, events,
//     inside: [{ part, at: [file:line] }] and shown (whether any example shows it), each group with example
//   groupOf(groups, name) · partAt(groups, file, exported) → { group, part }
//   onlyPart(text, local, others) → the file's text with the other parts blanked
//
// Read-only. No dependency.
import { readdirSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { aliasReader, resolveImport } from './path-aliases.mjs';
import { importsOf, importedName, parseMarkup, splitSource } from './page-markup.mjs';
import { classKind, registeredTag } from './class-components.mjs';
import { angularSelectors, registeredTags } from './import-uses.mjs';
import { componentSourceFiles, SKIP_DIR, textReader } from './component-source.mjs';
import { ofAProduct } from './code-roots.mjs';
import { isStoryFile, isTestFile, isTestFolder } from './test-files.mjs';
import { slashed } from './shown-path.mjs';

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const flat = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const PASCAL = /^[A-Z][\w$]*$/;
const SFC = /\.(vue|svelte)$/i;

// The code with its comments blanked and every character still where it was.
const bare = (t) => String(t ?? '').replace(/('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/[^\n]*/g, (x, q) => (q ? x : x.replace(/[^\n]/g, ' ')));

// From an opening bracket to the one that closes it, the strings passed over. → the index after it
function closing(t, at) {
  let d = 0;
  for (let i = at; i < t.length; i++) {
    const c = t[i];
    if (c === '"' || c === "'" || c === '`') { for (i++; i < t.length && t[i] !== c; i++) if (t[i] === '\\') i++; continue; }
    if ('{[('.includes(c)) d++; else if ('}])'.includes(c) && --d === 0) return i + 1;
  }
  return t.length;
}
// What is between the commas of a list or an object, outside any bracket.
function between(t) {
  const out = []; let from = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '"' || c === "'" || c === '`') { for (i++; i < t.length && t[i] !== c; i++) if (t[i] === '\\') i++; continue; }
    if ('{[('.includes(c)) { i = closing(t, i) - 1; continue; }
    if (c === ',') { out.push(t.slice(from, i)); from = i + 1; }
  }
  return [...out, t.slice(from)].map((x) => x.trim()).filter(Boolean);
}
// An object's entries: { Root: FoldoutRoot, Item } → [{ key, value }]; what is no plain entry has a null key.
const entriesOf = (body) => between(body).map((x) => {
  const m = /^(['"]?)([\w$]+)\1\s*:\s*([\s\S]+)$/.exec(x);
  return m ? { key: m[2], value: m[3].replace(/\s+(?:as|satisfies)\s+[\s\S]*$/, '').trim() } : { key: /^[\w$]+$/.test(x) ? x : null, value: x };
});
const INLINE = /^(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[a-z_$][\w$]*\s*=>|(?:React\.)?(?:forwardRef|memo)\b|defineComponent\b)/;

// Where names lead, over one set of files.
function reading(ROOT, read) {
  const root = resolve(ROOT), aliases = aliasReader(root), texts = new Map(), imps = new Map();
  const text = (f) => { if (!texts.has(f)) texts.set(f, bare(read(f))); return texts.get(f); };
  const importsIn = (f) => { if (!imps.has(f)) imps.set(f, importsOf(text(f))); return imps.get(f); };
  const at = (spec, from) => resolveImport(spec, from, { aliases }).file ?? null;
  const declared = (f, n) => new RegExp(`\\b(?:function|class|const|let|var)\\s+${esc(n)}(?![\\w$])`).test(text(f));
  // A name as a file uses it → { file, local } in the project, { pkg, member } in another's, or null.
  const homeOf = (f, n, depth = 0) => {
    if (depth > 8) return null;
    if (declared(f, n)) { const same = new RegExp(`\\b(?:const|let|var)\\s+${esc(n)}\\s*(?::[^=\\n]+)?=\\s*([A-Z][\\w$]*)\\s*(?:as\\s[^;\\n]*)?(?:;|\\n|$)`).exec(text(f))?.[1]; return same && same !== n ? homeOf(f, same, depth + 1) ?? { file: f, local: n } : { file: f, local: n }; }
    const i = importsIn(f), spec = i.get(n); if (!spec) return null;
    const to = at(spec, f), as = importedName(i, n) ?? 'default';
    return to ? handed(to, as, depth + 1) : /^[./~#]/.test(spec) ? null : { pkg: spec, member: as };
  };
  // A name a file hands on.
  const handed = (f, n, depth = 0) => {
    if (depth > 8) return null;
    if (SFC.test(f)) return { file: f, local: basename(f).replace(/\.[^.]+$/, '') };
    const t = text(f);
    if (n === 'default') {
      const d = /export\s+default\s+(?:(?:React\.)?(?:memo|forwardRef)\s*\(\s*)?(?:abstract\s+)?(?:(?:function|class)\s+)?([A-Z][\w$]*)/.exec(t)?.[1];
      if (d) return homeOf(f, d, depth + 1) ?? { file: f, local: d };
      if (/export\s+default\b/.test(t)) return { file: f, local: basename(f).replace(/\.[^.]+$/, '') };
    }
    for (const m of t.matchAll(/export\s*\{([^}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?/g)) for (const x of m[1].split(',')) {
      const [a, b] = x.trim().split(/\s+as\s+/).map((s) => s.trim());
      if (!a || /^type\s/.test(a) || (b ?? a) !== n) continue;
      if (!m[2]) return homeOf(f, a, depth + 1);
      const to = at(m[2], f); return to ? handed(to, a, depth + 1) : /^[./~#]/.test(m[2]) ? null : { pkg: m[2], member: a };
    }
    if (n !== 'default' && declared(f, n)) return homeOf(f, n, depth + 1);
    for (const m of t.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) { const to = at(m[1], f), got = to && handed(to, n, depth + 1); if (got) return got; }
    return null;
  };
  // Every value a file hands on, by name.
  const gives = (f, depth = 0) => {
    if (depth > 5) return [];
    const t = text(f), out = new Set();
    for (const m of t.matchAll(/export\s*\{([^}]*)\}/g)) for (const x of m[1].split(',')) { const a = x.trim(); if (a && !/^type\s/.test(a)) out.add(a.split(/\s+as\s+/).pop().trim()); }
    for (const m of t.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([\w$]+)/g)) out.add(m[1]);
    for (const m of t.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) { const to = at(m[1], f); if (to) for (const n of gives(to, depth + 1)) out.add(n); }
    return [...out];
  };
  // Whether what a name is declared as draws: a function, a class or a file of its own, never a list, a context or a word.
  const draws = (h) => {
    if (!h) return false;
    if (h.pkg) return !/^use[A-Z]/.test(h.member ?? '');
    if (SFC.test(h.file)) return true;
    const t = text(h.file), n = esc(h.local);
    if (new RegExp(`\\b(?:function|class)\\s+${n}(?![\\w$])`).test(t)) return true;
    const value = new RegExp(`\\b(?:const|let|var)\\s+${n}(?![\\w$])\\s*(?::(?:[^=]|=>)+)?=\\s*([\\s\\S]{0,80})`).exec(t)?.[1];
    return value != null && !/^(?:[{['"`\d]|new\b|true\b|false\b|null\b|(?:React\.)?create(?:Context|Store)|use[A-Z]|Symbol\b)/.test(value);
  };
  return { root, text, importsIn, at, homeOf, handed, gives, draws };
}

// Every value an entry hands on, by name.
export const namesGiven = (ROOT, entry, read = textReader()) => (entry ? reading(ROOT, read).gives(entry) : []);

// Whether the parts are parts of this name: one is its Root, or most carry its name.
const family = (name, parts) => parts.some((p) => p.name === 'Root') || parts.filter((p) => p.component && flat(p.component) !== flat(p.name) && flat(p.component).includes(flat(name))).length * 2 >= parts.length;

const MAYBE = /\bObject\.assign\b|\bexport\s*\*\s*as\b|\bimport\s*\*\s*as\b|\b(?:const|let|var)\s+[A-Z][\w$]*[^=\n]*=\s*(?:Object\.freeze\s*\(\s*)?\{|^[A-Z][\w$]*\.[A-Z][\w$]*\s*=|@NgModule|\bexport\s+const\s+[A-Z][\w$]*[^=\n]*=\s*\[/m;

/** @param {string} ROOT @param {object} [cfg] @param {{ read?: Function, files?: string[] | null }} [opts] */
export function declaredGroups(ROOT, cfg = {}, { read = textReader(), files = null } = {}) {
  if (cfg.frameworkComponents === false) return [];   // a system of HTML and CSS has no component to read
  const product = ofAProduct(ROOT, cfg), R = reading(ROOT, read), out = new Map(), rel = (f) => slashed(relative(R.root, f));
  const list = (files ?? componentSourceFiles(ROOT, cfg, { own: true })).filter((f) => /\.[mc]?[jt]sx?$/i.test(f) && !/\.d\.[mc]?ts$/i.test(f) && !product(f));
  const exportedAs = (f, n) => { const t = R.text(f); return new RegExp(`\\bexport\\s+(?:default\\s+)?(?:const|let|var|function|class)\\s+${esc(n)}(?![\\w$])|\\bexport\\s+default\\s+(?:\\w+\\()?${esc(n)}\\b`).test(t) ? n : [...t.matchAll(/\bexport\s*\{([^}]*)\}(?!\s*from)/g)].flatMap((m) => m[1].split(',')).map((x) => x.trim().split(/\s+as\s+/)).find(([a]) => a === n)?.pop()?.replace(/^default$/, n) ?? null; };
  const partOf = (f, { key, value }) => {
    if (!key || !PASCAL.test(key)) return null;
    if (INLINE.test(value)) return { name: key, component: null, file: f, local: null, inline: value };
    const member = /^([A-Z][\w$]*)\.([A-Z][\w$]*)$/.exec(value);
    const home = member ? (() => { const spec = R.importsIn(f).get(member[1]), to = spec && R.at(spec, f); return to ? R.handed(to, member[2]) : spec ? { pkg: spec, member: member[2] } : null; })() : PASCAL.test(value) ? R.homeOf(f, value) : null;
    return R.draws(home) ? made(key, home) : null;
  };
  const made = (name, h) => (h.pkg ? { name, component: null, file: null, local: null, package: h.pkg } : { name, component: h.local, file: h.file, local: h.local });
  const keep = (g) => {
    const had = out.get(g.name);
    if (had) { for (const p of g.parts) if (had.file === g.file && !had.parts.some((x) => x.name === p.name)) had.parts.push(p); return; }
    out.set(g.name, g);
  };
  for (const f of list) {
    if (!MAYBE.test(read(f))) continue;
    const t = R.text(f);
    // An object of parts, or one put onto the component that is its root.
    for (const m of t.matchAll(/\b(?:const|let|var)\s+([A-Z][\w$]*)\s*(?::[^=\n]+)?=\s*(?:(Object\.freeze)\s*\(\s*)?(\{|Object\.assign\s*\()/g)) {
      const name = exportedAs(f, m[1]); if (!name) continue;
      const at = m.index + m[0].length - 1;
      if (m[3] === '{') {
        const all = entriesOf(t.slice(at + 1, closing(t, at) - 1)).filter((e) => !/^\.\.\./.test(e.value)), parts = all.map((e) => partOf(f, e));
        if (parts.length >= 2 && parts.every(Boolean) && family(name, parts)) keep({ name, file: f, form: 'object', draws: false, parts });
      } else {
        const args = between(t.slice(at + 1, closing(t, at) - 1)), body = args.slice(1).filter((a) => a.startsWith('{')).flatMap((a) => entriesOf(a.slice(1, -1)));
        const parts = body.map((e) => partOf(f, e)).filter(Boolean), head = PASCAL.test(args[0] ?? '') ? R.homeOf(f, args[0]) : { file: f, local: m[1] };
        if (parts.length && head?.file) keep({ name, file: f, form: 'static', draws: true, head, parts });
      }
    }
    // Hung on the component one by one.
    const hung = new Map();
    for (const m of t.matchAll(/^([A-Z][\w$]*)\.([A-Z][\w$]*)\s*=(?![=>])\s*/gm)) {
      const rest = t.slice(m.index + m[0].length), end = rest.search(INLINE.test(rest) ? /\n(?=[A-Za-z@])/ : /[;\n]/);
      const p = partOf(f, { key: m[2], value: (end < 0 ? rest : rest.slice(0, end)).replace(INLINE.test(rest) ? /\s+$/ : /\s+as\s+.*$/, '').trim() });
      if (p) hung.set(m[1], [...(hung.get(m[1]) ?? []), p]);
    }
    for (const m of t.matchAll(/^Object\.assign\s*\(\s*([A-Z][\w$]*)\s*,\s*\{/gm)) {
      const at = m.index + m[0].length - 1, parts = entriesOf(t.slice(at + 1, closing(t, at) - 1)).map((e) => partOf(f, e)).filter(Boolean);
      if (parts.length) hung.set(m[1], [...(hung.get(m[1]) ?? []), ...parts]);
    }
    for (const [n, parts] of hung) { const name = exportedAs(f, n), head = name && R.homeOf(f, n); if (head?.file && R.draws(head)) keep({ name, file: head.file, form: 'static', draws: true, head, parts }); }
    // A module's names under one.
    const spaces = [...t.matchAll(/\bexport\s*\*\s*as\s+([A-Z][\w$]*)\s+from\s*['"]([^'"]+)['"]/g)].map((m) => [m[1], m[2]]);
    for (const m of t.matchAll(/\bimport\s*\*\s*as\s+([A-Z][\w$]*)\s+from\s*['"]([^'"]+)['"]/g)) { const as = exportedAs(f, m[1]); if (as) spaces.push([as, m[2]]); }
    for (const [name, spec] of spaces) {
      const to = R.at(spec, f); if (!to || product(to)) continue;
      const parts = R.gives(to).filter((n) => PASCAL.test(n)).map((n) => { const h = R.handed(to, n); return R.draws(h) ? made(n, h) : null; }).filter(Boolean);
      if (parts.length >= 2 && family(name, parts)) keep({ name, file: to, from: f, form: 'namespace', draws: false, parts });
    }
    // Angular: the list a page imports whole, or the module that hands its parts on.
    const lists = [...t.matchAll(/\bexport\s+const\s+([A-Z][\w$]*)\s*(?::[^=\n]+)?=\s*\[([^\]]*)\]/g)].map((m) => [m[1], m[2]]);
    for (const m of t.matchAll(/@NgModule\s*\(\s*\{([\s\S]*?)\}\s*\)\s*export\s+class\s+([A-Z][\w$]*)/g)) { const x = /\bexports\s*:\s*\[([^\]]*)\]/.exec(m[1]); if (x) lists.push([m[2], x[1]]); }
    for (const [said, body] of lists) {
      const names = between(body); if (names.length < 2 || !names.every((n) => PASCAL.test(n))) continue;
      const parts = names.map((n) => R.homeOf(f, n)).map((h) => (h?.file && selectorsIn(R.text(h.file), h.local).length ? { component: h.local, file: h.file, local: h.local } : null));
      if (!parts.every(Boolean)) continue;
      const stem = (c) => c.replace(/(?:Component|Directive)$/, ''), whole = [...parts].sort((a, b) => stem(a.component).length - stem(b.component).length)[0];
      const root = parts.every((p) => p === whole || (stem(p.component).startsWith(stem(whole.component)) && /^[A-Z]/.test(stem(p.component).slice(stem(whole.component).length)))) ? whole : null;
      if (!root) continue;   // a list of several components: none of them is the whole
      for (const p of parts) p.name = p === root ? 'Root' : stem(p.component).slice(stem(root.component).length);
      keep({ name: basename(root.file).replace(/\.[^.]+$/, '').replace(/\.component$/, ''), file: root.file, form: 'list', draws: true, import: { name: said, file: f }, elements: true, parts });
    }
  }
  return [...out.values()].map((g) => {
    for (const p of g.parts) { p.call = g.elements ? callOf(R.text(p.file), p) : `${g.name}.${p.name}`; if (g.elements) p.element = true; if (p.file) p.file = rel(p.file); }
    return { ...g, file: rel(g.file), ...(g.from ? { from: rel(g.from) } : {}), ...(g.head ? { head: { ...g.head, file: rel(g.head.file) } } : {}), ...(g.import ? { import: { ...g.import, file: rel(g.import.file) } } : {}) };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// An Angular part's selectors, from the decorator right above its own class.
export function selectorsIn(text, cls) {
  const at = new RegExp(`\\bclass\\s+${esc(cls)}(?![\\w$])`).exec(text)?.index; if (at == null) return [];
  const before = text.slice(0, at), d = Math.max(before.lastIndexOf('@Component'), before.lastIndexOf('@Directive'));
  return d < 0 ? [] : angularSelectors(text.slice(d, at));
}
// How a part that is an element is written: its tag, or an element that carries its attribute, in the case its
// selector has (button acmeFoldoutTrigger).
function callOf(text, p) {
  const s = selectorsIn(text, p.local)[0]; if (!s) return p.tag ?? null;
  return [s.tag ?? 'div', ...s.attrs.map((a) => new RegExp(`\\[(${esc(a)})(?![\\w-])`, 'i').exec(text)?.[1] ?? a)].join(' ');
}

// ── The elements form ─────────────────────────────────────────────────────────
// Every element the system's own files define, each with its class.
function elementsIn(files, read) {
  const out = [];
  for (const f of files) {
    if (!/\.[mc]?[jt]s$/i.test(f) || /\.d\.[mc]?ts$/i.test(f)) continue;
    const t = read(f), kind = classKind(f, t);
    if (kind === 'angular' || (/@Directive\s*\(/.test(t) && /@angular\/core/.test(t))) {
      for (const m of bare(t).matchAll(/\bexport\s+(?:default\s+)?class\s+([A-Z][\w$]*)/g)) { const s = selectorsIn(bare(t), m[1])[0]; if (s) out.push({ file: f, local: m[1], component: m[1], tag: s.tag && !s.attrs.length ? s.tag : null, id: s.attrs[0] ?? s.tag, angular: true, selector: s, call: callOf(bare(t), { local: m[1] }) }); }
    } else if (kind) {
      const own = registeredTags(t), tags = own.length ? own : [registeredTag(f, basename(f).replace(/\.[^.]+$/, ''))].filter(Boolean);
      for (const tag of tags) {
        const local = new RegExp(`@customElement\\(\\s*['"]${esc(tag)}['"]\\s*\\)\\s*(?:export\\s+)?(?:default\\s+)?class\\s+([A-Z][\\w$]*)`).exec(t)?.[1] ?? new RegExp(`\\.define\\(\\s*['"]${esc(tag)}['"]\\s*,\\s*([A-Z][\\w$]*)`).exec(t)?.[1] ?? /\bclass\s+([A-Z][\w$]*)/.exec(t)?.[1] ?? null;
        out.push({ file: f, local, component: local, tag, id: tag, call: tag });
      }
    }
  }
  return out;
}
const dashed = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
// The words a part's name adds to the whole's: acme-foldout-item to acme-foldout → Item; acme-tab to acme-tabs → Tab.
function added(whole, part) {
  const w = dashed(whole), p = dashed(part), one = w.replace(/s$/, '');
  const more = p.startsWith(w + '-') ? p.slice(w.length + 1) : one !== w && p === one ? p.split('-').pop() : one !== w && p.startsWith(one + '-') ? p.slice(one.length + 1) : null;
  return more ? more.replace(/(^|-)(\w)/g, (m, s, c) => c.toUpperCase()) : null;
}

// ── The team's own examples ───────────────────────────────────────────────────
// Its stories, its example and demo folders and its written pages (the code in a fence), never a product's page.
const EXAMPLE_DIR = /^(?:examples?|demos?|docs?|documentation|playground|stories)$/i;
function examplesIn(ROOT, cfg, read) {
  const root = resolve(ROOT), product = ofAProduct(ROOT, cfg), out = [];
  const walk = (dir, shown, depth) => {
    if (depth > 9 || out.length > 2000) return;
    let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (e.name.startsWith('.') || SKIP_DIR.has(e.name) || e.name === 'contracts') continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (!isTestFolder(e.name) && !product(join(p, 'x'))) walk(p, shown || EXAMPLE_DIR.test(e.name), depth + 1); continue; }
      if (product(p)) continue;
      const doc = /\.mdx?$/i.test(e.name);
      if (!doc && (!/\.(?:[mc]?[jt]sx?|vue|svelte|html?)$/i.test(e.name) || isTestFile(p) || !(shown || isStoryFile(p)))) continue;
      out.push(p);
    }
  };
  walk(root, false, 0);
  return out.sort();
}
// A written page's fences, each as a file of its own kind, where it stands.
const FENCE = { jsx: 'x.jsx', tsx: 'x.tsx', js: 'x.jsx', ts: 'x.tsx', vue: 'x.vue', html: 'x.html', svelte: 'x.svelte', typescript: 'x.tsx', javascript: 'x.jsx' };
function piecesOf(file, text) {
  if (!/\.mdx?$/i.test(file)) return [{ as: file, text }];
  const out = [], plain = text.replace(/^([ \t]*)(```+|~~~+)[ \t]*(\w*)[^\n]*\n([\s\S]*?)^\1\2[^\n]*$/gm, (all, i, f, lang, body, at) => {
    const as = FENCE[lang.toLowerCase()]; if (as) out.push({ as, text: '\n'.repeat(text.slice(0, at).split('\n').length) + body });
    return all.replace(/[^\n]/g, ' ');
  });
  return /\.mdx$/i.test(file) ? [{ as: file.replace(/x$/i, 'x'), text: plain, mdx: true }, ...out] : out;
}
const treeOf = (piece) => {
  const src = splitSource(piece.mdx ? piece.as.replace(/\.mdx$/i, '.jsx') : piece.as, piece.text);
  // A story of a Web Component or an Angular one keeps its markup in a template string of a script.
  if (src.syntax === 'jsx' && /\.[mc]?[jt]s$/i.test(piece.as)) {
    const t = piece.text, keep = t.split('').map((c) => (c === '\n' ? c : ' '));
    for (const m of t.matchAll(/`(?:[^`\\]|\\.)*`/g)) for (let i = m.index + 1; i < m.index + m[0].length - 1; i++) keep[i] = t[i];
    return { markup: keep.join(''), line: 1, syntax: 'html', script: t };
  }
  return src;
};

// Which part sits in which, and each group's fullest example, from the files that put it together.
function placed(ROOT, files, read, groups) {
  const seen = new Map(groups.map((g) => [g, { in: new Map(), shown: new Set(), best: null }]));
  const wanted = new RegExp(groups.flatMap((g) => [g.name, ...g.parts.flatMap((p) => [p.component, p.element ? p.id ?? p.call : null])]).filter(Boolean).map(esc).join('|') || '$^');
  for (const f of files) {
    const text = read(f); if (!wanted.test(text)) continue;
    for (const piece of piecesOf(f, text)) {
      let src, tree; try { src = treeOf(piece); if (!src.markup) continue; tree = parseMarkup(src.markup, { syntax: src.syntax, line: src.line }); } catch { continue; }
      const imports = importsOf(src.script ?? ''), loose = new Map();
      // const { Root, Item } = Foldout
      for (const m of String(src.script ?? '').matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*([A-Z][\w$]*)\s*(?:;|\n|$)/g)) for (const x of m[1].split(',')) { const [a, b] = x.split(':').map((s) => s.trim()); if (a) loose.set(b ?? a, `${m[2]}.${a}`); }
      const is = (n) => {
        const attrs = new Set(n.attrs.map((a) => String(a.raw ?? a.name ?? '').replace(/^[[(*#]+|[\])]+$/g, '').toLowerCase()));
        const tag = loose.get(n.tag) ?? n.tag, bits = tag.split('.'), local = bits.at(-2) ?? null;
        for (const g of groups) {
          if (g.elements) { const p = g.parts.find((x) => (x.selectors ?? [{ tag: x.tag ?? x.call, attrs: [] }]).some((s) => (!s.tag || s.tag === n.tag.toLowerCase()) && s.attrs.every((a) => attrs.has(a)) && (s.tag || s.attrs.length))); if (p) return { g, p }; continue; }
          if (local && (local === g.name || importedName(imports, local) === g.name)) { const p = g.parts.find((x) => x.name === bits.at(-1)); if (p) return { g, p }; }
          const as = importedName(imports, tag) ?? tag;
          if (g.draws && as === g.name) return { g, p: { name: g.name, whole: true } };
          const p = imports.has(tag) && g.parts.find((x) => x.component === (as === 'default' ? tag : as) && flat(x.component).includes(flat(g.name))); if (p) return { g, p };
        }
        return null;
      };
      const visit = (n, above) => {
        const hit = n.tag === '#root' ? null : is(n);
        if (hit) {
          const s = seen.get(hit.g), up = [...above].reverse().find((a) => a.g === hit.g), where = `${slashed(relative(resolve(ROOT), f))}:${n.line}`;
          s.shown.add(hit.p.name);
          if (up) { const key = `${hit.p.name}\0${up.p.name}`; s.in.set(key, [...(s.in.get(key) ?? []), where]); up.held?.add(hit.p.name); }
          const me = { ...hit, held: up?.held ?? new Set() };
          if (!up) { const end = n.close != null ? src.markup.indexOf('>', n.close) + 1 : n.end, code = src.markup.slice(n.at, end); me.whole = { code, file: slashed(relative(resolve(ROOT), f)), line: n.line }; }
          for (const c of [...(n.given ?? []), ...n.children]) visit(c, [...above, me]);
          if (me.whole && me.held.size && me.whole.code.length <= 1200 && (!s.best || me.held.size > s.best.held)) s.best = { held: me.held.size, ...me.whole };
        } else for (const c of [...(n.given ?? []), ...(n.children ?? [])]) visit(c, above);
      };
      visit(tree, []);
    }
  }
  return seen;
}

// ── One part's own code ───────────────────────────────────────────────────────
// The text with every other part's declaration blanked, and the type of its props where this one does not name it: a
// file that holds four parts has the props of none of them on another.
export function onlyPart(text, local, others = []) {
  const src = String(text ?? '');
  if (!local || !others.length) return src;
  const starts = [...src.matchAll(/^(?:export\b|const\b|let\b|var\b|function\b|class\b|abstract\b|interface\b|type\b|import\b|customElements\b|async\s+function\b|@[A-Z]\w*|@customElement|[A-Z]\w*\.)/gm)].map((m) => m.index);
  if (!starts.length) return src;
  let chunks = starts.map((at, i) => src.slice(at, starts[i + 1] ?? src.length));
  // A decorator belongs to the class under it.
  for (let i = chunks.length - 2; i >= 0; i--) if (/^@/.test(chunks[i])) chunks.splice(i, 2, chunks[i] + chunks[i + 1]);
  const names = (c) => [...c.matchAll(/^(?:export\s+)?(?:default\s+)?(?:declare\s+|abstract\s+|async\s+)?(?:const|let|var|function|class|interface|type)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]).slice(0, 1)[0] ?? /^([A-Z]\w*\.[A-Z]\w*)\s*=/.exec(c)?.[1] ?? /^([A-Z]\w*)\./.exec(c)?.[1] ?? null;
  const all = chunks.map((c) => ({ c, n: names(c) })), mine = new Set(all.filter((x) => x.n === local)), theirs = new Set(others.filter((o) => o && o !== local));
  // What this one names, and what that names in turn, never through another part.
  const said = (c) => new Set(c.match(/[A-Za-z_$][\w$]*/g) ?? []);
  for (let grew = true; grew;) { grew = false; const words = said([...mine].map((x) => x.c).join('\n')); for (const x of all) if (!mine.has(x) && x.n && !theirs.has(x.n) && words.has(x.n)) { mine.add(x); grew = true; } }
  const typeOf = (n) => [...theirs].some((o) => n === `${o}Props` || n === `I${o}Props`);
  const reached = new Set([...theirs].length ? [...mine].map((x) => x.n) : []);
  const drop = (x) => theirs.has(x.n) || /\./.test(x.n ?? '') || /^customElements\b/.test(x.c) && [...theirs].some((o) => new RegExp(`\\b${esc(o)}\\b`).test(x.c)) || (x.n && !reached.has(x.n) && (typeOf(x.n) || [...all].some((o) => theirs.has(o.n) && said(o.c).has(x.n))));
  return src.slice(0, starts[0]) + all.map((x) => (drop(x) ? x.c.replace(/[^\n]/g, ' ') : x.c)).join('');
}

// What the component's own code is beside its parts, where one file holds both: { local, others } for ownPartOf, or null.
export function besidesOf(g, file) {
  if (!g?.draws || !file || SFC.test(file)) return null;
  const others = g.parts.filter((p) => p.name !== 'Root' && p.local && p.file === file).map((p) => p.local);
  return others.length || g.form === 'static' ? { local: g.head?.local ?? g.parts.find((p) => p.name === 'Root')?.local, others: others.length ? others : [' '] } : null;   // with none named, its parts are written where they are hung
}

// Every group with what each part takes. api(file, text, part) → { props, propList?, slots, events, description? }.
/** @param {string} ROOT @param {object} [cfg] @param {{ read?: Function, files?: string[] | null, api?: Function | null }} [opts] */
export function partGroups(ROOT, cfg = {}, { read = textReader(), files = null, api = null } = {}) {
  if (cfg.frameworkComponents === false) return [];
  const root = resolve(ROOT), product = ofAProduct(ROOT, cfg), rel = (f) => slashed(relative(root, f));
  const own = (files ?? componentSourceFiles(ROOT, cfg, { own: true })).filter((f) => !product(f));
  const groups = declaredGroups(ROOT, cfg, { read, files: own }), elements = elementsIn(own, read);
  for (const g of groups) if (g.elements) for (const p of g.parts) { const e = elements.find((x) => rel(x.file) === p.file && x.local === p.local); if (e) { p.id = e.id; p.selectors = selectorsIn(bare(read(e.file)), e.local); if (e.tag) p.tag = e.tag; } }
  // An element whose name carries another's is its part only where the team's examples put it inside.
  const maybe = [];
  for (const e of elements) {
    const named = elements.filter((x) => x !== e && added(e.id, x.id)); if (!named.length || !e.local) continue;
    const name = e.angular ? basename(e.file).replace(/\.[^.]+$/, '').replace(/\.component$/, '') : basename(e.file).replace(/\.[^.]+$/, '');
    if (groups.some((g) => g.name === name)) continue;
    const part = (x, n) => ({ name: n, component: x.component, file: rel(x.file), local: x.local, call: x.call, id: x.id, element: true, ...(x.tag ? { tag: x.tag } : {}), ...(x.angular ? { selectors: selectorsIn(bare(read(x.file)), x.local) } : {}) });
    maybe.push({ name, file: rel(e.file), form: 'elements', draws: true, elements: true, parts: [part(e, 'Root'), ...named.map((x) => part(x, added(e.id, x.id)))] });
  }
  const all = [...groups, ...maybe];
  if (!all.length) return [];
  const seen = placed(ROOT, examplesIn(ROOT, cfg, read), read, all), out = [];
  for (const g of all) {
    const s = seen.get(g);
    if (g.form === 'elements') { g.parts = g.parts.filter((p) => p.name === 'Root' || [...s.in.keys()].some((k) => k.startsWith(`${p.name}\0`))); if (g.parts.length < 2) continue; }
    for (const p of g.parts) {
      const file = p.file && resolve(root, p.file), beside = [...g.parts.filter((x) => x !== p && x.file === p.file).map((x) => x.local), ...(g.head && g.head.file === p.file && g.head.local !== p.local ? [g.head.local] : [])].filter(Boolean);
      // A directive declares its inputs as a component does, and is read as one.
      const text = p.inline ? `const ${p.name} = ${p.inline}` : (file && !SFC.test(file) ? onlyPart(read(file), p.local, beside) : file ? read(file) : '').replace(/@Directive(?=\s*\()/g, '@Component');
      let a = null; if (api && (file || p.inline)) { try { a = api(file ?? resolve(root, g.file), text, p); } catch { /* said as not read */ } }
      if (a) Object.assign(p, { props: a.props ?? {}, ...(a.propList ? { propList: a.propList } : {}), slots: a.slots ?? { named: [], default: false }, events: (a.events ?? []).map((e) => (typeof e === 'string' ? e : e.name)), ...(a.description ? { description: a.description } : {}) });
      else if (api) p.unread = p.package ? `it comes from ${p.package}, whose code is not read` : 'its code could not be read';
      p.inside = [...s.in].filter(([k]) => k.startsWith(`${p.name}\0`)).map(([k, at]) => ({ part: k.split('\0')[1], at: [...new Set(at)].slice(0, 3) }));
      p.shown = s.shown.has(p.name);
      Object.defineProperty(p, 'text', { value: text, enumerable: false });   // its own code alone, for whoever reads more of it
      delete p.inline; delete p.selectors; delete p.id;
    }
    if (s.best) g.example = { code: s.best.code, file: s.best.file, line: s.best.line };
    out.push(g);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export const groupOf = (groups, name) => (groups ?? []).find((g) => g.name === name) ?? (groups ?? []).find((g) => flat(g.name) === flat(name)) ?? null;
// The part a file's own component is, where a group holds it.
export function partAt(groups, file, local = null) {
  for (const group of groups ?? []) { const same = group.parts.filter((p) => p.file && p.file === file), part = same.find((p) => local && p.local === local) ?? (same.length === 1 && !local ? same[0] : null); if (part) return { group, part }; }
  return null;
}

// The names a part is found by: its call (Foldout.Item), without the attributes one written on another element has.
export const partNamed = (groups, called) => { for (const g of groups ?? []) { const p = g.parts.find((x) => !x.element && x.call === called); if (p) return { group: g, part: p }; } return null; };
