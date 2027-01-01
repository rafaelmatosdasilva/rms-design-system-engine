// built-from.mjs - the components a component is built from, read from its own code. The one reading of it: the control
// center, the text it publishes, the contracts, the catalog, --query, the capture's nesting and the composition check
// all ask here, so none of them can answer differently from another.
//
// A component is built from another when its own template places it, or its own code hands it on to be drawn:
//   • a tag the file's imports lead to the other's file, renamed or not (Vue, React, Svelte as it was), a tag registered
//     for the whole app under the other's own name (Vue), a selector the other declares (Angular), a tag the other
//     registers (Web Components). Followed by import-uses.mjs, the same reading a product's files get.
//   • a component given as a value: createElement(Badge), as={Badge}, :is="Badge", an icon handed over in an object;
//     document.createElement('x-badge') and new XBadge() in a Web Component.
//   • a component brought in when it is needed (import('./Badge.vue')). A path with a gap in it (import(`./${kind}.vue`),
//     import.meta.glob('./badges/*.vue')) says only which it may place (picks): the one of them it is drawn with counts,
//     and the answer says that the rest is known only when it runs.
//   • what a piece of its own places: a file it places that is not one of the system's components (./bases/Field.vue).
//   • the class the other's own root has, written on an element of the template, unless the file styles that class itself.
// Never from a comment, a string, a type, an import nothing uses, or a browser's element that happens to share its name
// (<button> is not the Button component). Text that places nothing is blanked before anything is looked for in it.
//
// A component whose file or template cannot be read whole says so (unread, in plain words), beside what was read: a
// short list never reads as a complete one.
//
//   builtFromReader(ROOT, cfg, { components: [{ name, file, cls }], read }) → { of(name) }
//   of(name) → { uses: [names], picks: [names it may place], unread: string | null } | null for one with no file of its own
//   builtFromAll(ROOT, cfg, { components: [{ name, file, cls, markup, kept }], figma, stories }) → { name: { uses, times?, unread?, from, drawn?, beside? } }
//     every component of a system, each from the first of these it has: its own file (code); the markup it is drawn with
//     (drawn), as a component of CSS classes has no file; Figma's nesting (figma), for one the code does not have.
//     kept: what the control center's last build read from its drawn markup (drawn), for a caller that draws nothing.
//   namesPlaced(file, text, names) → the names a text places, where no project is at hand to follow its imports in
//   classesDrawn(markup, cls, components, name) → the names whose class a component's drawn markup holds (a component of
//     CSS classes, which has no file)
//   codeOf(text, { jsx, strings }) → the text with its comments blanked (and its strings, and a JSX element's words)
//
// Read-only, no dependency.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, basename, extname, relative, join } from 'node:path';
import { splitSource, importsOf, importedName, resolveImport, aliasesOf } from './page-check.mjs';
import { importLinker, angularSelectors, registeredTags } from './import-uses.mjs';
import { classKind, registeredTag } from './class-components.mjs';
import { rootClassOf, reactFile } from './component-source.mjs';
import { slashed } from './shown-path.mjs';
import { OUT_DIR } from './names.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
import { storiesOf } from './react-stories.mjs';

const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const spaces = (s) => s.replace(/[^\n]/g, ' ');
const readOr = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
const stemOf = (file) => { const b = basename(String(file)).replace(/\.[^.]+$/, '').replace(/\.component$/i, ''); return /^index$/i.test(b) ? basename(dirname(String(file))) : b; };
const PASCAL = /^[A-Z][\w$]*$/;

// ── What a script says, its comments and its words left out ────────────────────────────────────────────────────────
// A script read character by character, everything kept in its place: comments blanked always; strings: what a string
// holds blanked too (never an import's path); jsx: elements are read as elements, so an apostrophe in a label ends
// nothing, their words are blanked, and a "<" that opens none (a comparison, a type argument) is blanked with them.
export function codeOf(text, { jsx = false, strings = false } = {}) {
  const t = String(text ?? ''), out = t.split('');
  const blank = (a, b) => { for (let k = a; k < b && k < t.length; k++) if (t[k] !== '\n') out[k] = ' '; };
  const before = (i, n = 24) => out.slice(Math.max(0, i - n), i).join('').trimEnd();
  const string = (i, keep = false) => {   // from its quote to the character after its closing one
    const q = t[i];
    let j = i + 1;
    for (; j < t.length && t[j] !== q && t[j] !== '\n'; j++) if (t[j] === '\\') j++;
    if (strings && !keep && !/(?:\bfrom|\bimport|\b(?:import|require)\s*\()$/.test(before(i))) blank(i + 1, j);
    return j + 1;
  };
  const template = (i) => {
    let j = i + 1;
    for (; j < t.length && t[j] !== '`'; j++) {
      if (t[j] === '$' && t[j + 1] === '{') { j = code(j + 2, true) - 1; continue; }
      const two = t[j] === '\\';
      if (strings) blank(j, j + (two ? 2 : 1));
      if (two) j++;
    }
    return j + 1;
  };
  const comment = (i) => { const e = t[i + 1] === '/' ? t.indexOf('\n', i) : t.indexOf('*/', i + 2); const to = e < 0 ? t.length : t[i + 1] === '/' ? e : e + 2; blank(i, to); return to; };
  const opens = (i) => {   // whether a "<" here opens an element
    if (!/^<(?:[A-Za-z]|>)/.test(t.slice(i, i + 2)) || /^<\s*[A-Za-z]\w*\s*(?:,|\bextends\b)/.test(t.slice(i, i + 60))) return false;
    const was = before(i);
    return !was || /[([{},=?:&|;!>]$/.test(was) || /\b(?:return|default|case|yield|await)$/.test(was);
  };
  const element = (i) => {   // from its "<" to the character after its end
    let j = i + 1;
    const name = /^[A-Za-z][\w$.:-]*/.exec(t.slice(j, j + 120))?.[0] ?? '';
    j += name.length;
    if (t[j] === '<') { let d = 0, k = j; for (; k < t.length; k++) { if (t[k] === '<') d++; else if (t[k] === '>' && t[k - 1] !== '=' && --d === 0) break; } blank(j, k + 1); j = k + 1; }
    for (; j < t.length;) {
      const c = t[j];
      if (c === '{') j = code(j + 1, true);
      else if (c === '"' || c === "'") { const e = t.indexOf(c, j + 1), to = e < 0 ? t.length : e; if (strings) blank(j + 1, to); j = to + 1; }
      else if (c === '/' && (t[j + 1] === '*' || t[j + 1] === '/')) j = comment(j);
      else if (c === '/' && t[j + 1] === '>') return j + 2;
      else if (c === '>') { j++; break; }
      else j++;
    }
    // A name nothing closes is a type argument after all (<T>(x: T) => …): its words are not an element's.
    if (name && !t.includes(`</${name}`, j)) { blank(i, i + 1); return j; }
    for (; j < t.length;) {
      const c = t[j];
      if (c === '{') j = code(j + 1, true);
      else if (c === '<' && t[j + 1] === '/') { const e = t.indexOf('>', j); return e < 0 ? t.length : e + 1; }
      else if (c === '<' && /[A-Za-z>]/.test(t[j + 1] ?? '')) j = element(j);
      else { blank(j, j + 1); j++; }
    }
    return j;
  };
  function code(i, inner = false) {   // to the } that ends it, and past it
    let depth = 0;
    for (; i < t.length;) {
      const c = t[i];
      if (c === '/' && (t[i + 1] === '/' || t[i + 1] === '*')) { i = comment(i); continue; }
      if (c === '/' && /(?:^|[=(,:[!&|?{};\n]|=>|\breturn|\btypeof)$/.test(before(i))) {   // a regular expression
        let j = i + 1, cls = false;
        for (; j < t.length && t[j] !== '\n' && (cls || t[j] !== '/'); j++) { if (t[j] === '\\') j++; else if (t[j] === '[') cls = true; else if (t[j] === ']') cls = false; }
        if (t[j] === '/') { blank(i + 1, j); i = j + 1; continue; }
      }
      if (c === '"' || c === "'") { i = string(i); continue; }
      if (c === '`') { i = template(i); continue; }
      if (jsx && c === '<') { if (opens(i)) { i = element(i); continue; } out[i] = ' '; }
      if (c === '{') depth++;
      else if (c === '}') { if (inner && depth === 0) return i + 1; depth--; }
      i++;
    }
    return i;
  }
  code(0);
  return out.join('');
}

// The markup a class file's own template strings hold, one after another: html`…` and svg`…` wherever they stand (a
// list's, a condition's, one handed to a property), each ${…} left out. A plain custom element writes strings: what it
// gives innerHTML or insertAdjacentHTML, and any other string of its that opens with a tag (a template kept in a const).
function writtenMarkup(t, plain) {
  const out = [];
  const isMarkup = (at, body) => /(?:\b(?:html|svg|staticHtml))\s*$/.test(t.slice(Math.max(0, at - 20), at)) || (plain && /^\s*(?:<!--|<[a-z])/i.test(body));
  const read = (from, until) => {
    let i = from;
    for (; i < t.length && !(until && t[i] === until.end && until.depth === 0); i++) {
      const c = t[i];
      if (until && c === '{') until.depth++;
      else if (until && c === '}') until.depth--;
      else if (c === '"' || c === "'") {
        let j = i + 1;
        for (; j < t.length && t[j] !== c && t[j] !== '\n'; j++) if (t[j] === '\\') j++;
        if (plain && isMarkup(i, t.slice(i + 1, j))) out.push(t.slice(i + 1, j));
        i = j;
      } else if (c === '`') {
        let body = '', j = i + 1;
        for (; j < t.length && t[j] !== '`'; j++) {
          if (t[j] === '\\') { body += '  '; j++; continue; }
          if (t[j] === '$' && t[j + 1] === '{') { const e = read(j + 2, { end: '}', depth: 0 }); body += /=\s*$/.test(body) ? '"_"' : ' '; j = e; continue; }
          body += t[j];
        }
        if (isMarkup(i, body)) out.push(body);
        i = j;
      }
    }
    return i;
  };
  read(0, null);
  return out.join('\n');
}

const noHtmlComments = (t) => String(t ?? '').replace(/<!--[\s\S]*?(?:-->|$)/g, spaces);
// What {{ … }} works out is words on the page, never an element.
const noMustache = (t) => t.replace(/\{\{[\s\S]*?\}\}/g, spaces);

// ── A component file, ready to be asked what it places ─────────────────────────────────────────────────────────────
// → { syntax, script, code, markup, line, classes, refs, tags, lost: [why it could not be read whole] }
//   script: its script, comments blanked · code: strings blanked too · markup: what it places, and only that
//   classes: the classes on its elements · refs: the components its code hands on as values · tags: the elements it makes
// A compiled file brings Lit's html in under a short name (import { html as l } from "lit"): read as html again, so what
// a published component holds is read from its templates as from the source's.
function litSpelled(t) {
  let out = t;
  for (const m of t.matchAll(/\bimport\s*\{([^{}]*)\}\s*from\s*['"](?:lit(?:[-/][^'"]*)?|@lit\/[^'"]*|lit-element)['"]/g))
    for (const n of m[1].matchAll(/(?:^|,)\s*(html|svg)\s+as\s+([\w$]+)/g)) out = out.replace(new RegExp(`(?<![\\w$.])${esc(n[2])}(?=\`)`, 'g'), n[1]);
  return out;
}
function sourceOf(file, text, read) {
  const t = litSpelled(String(text ?? '')), dir = dirname(String(file)), lost = [];
  const ext = extname(String(file)).toLowerCase();
  // An element that extends another of the project's own names neither Lit nor the browser's class in its file.
  const kind = classKind(String(file), t) ?? (/^\.[mc]?[jt]s$/.test(ext) && /\bclass\s+[\w$]+\s+extends\s+[A-Z]/.test(t) && /\bcustomElements\.define\s*\(|@customElement\s*\(/.test(t) ? 'web component' : null);
  const beside = (rel, what) => { const s = read(resolve(dir, rel)); if (s == null) lost.push(`${what} (${rel}) cannot be read`); return s ?? ''; };
  let syntax, script, markup, refs = [], tags = [];
  if (ext === '.vue') {
    // Its script and its template may each be a file of its own (src="…").
    const src = (tag) => new RegExp(`<${tag}\\b[^>]*\\bsrc=["']([^"']+)["'][^>]*>`, 'i').exec(noHtmlComments(t))?.[1];
    const clean = t.split(/(<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>)/i).map((p, i) => (i % 2 ? p.replace(/^(<script\b[^>]*>)([\s\S]*?)(<\/script\b[^>]*>)$/i, (m, a, b, c) => a + codeOf(b, { jsx: /lang=["'][jt]sx/i.test(a) }) + c) : noHtmlComments(p))).join('');
    const s = splitSource(file, clean);
    syntax = 'vue'; script = s.script; markup = s.markup;
    if (src('script')) script += '\n' + codeOf(beside(src('script'), 'its script file'));
    if (src('template')) markup = noHtmlComments(beside(src('template'), 'its template file'));
    // What a bound attribute hands on: :is="Badge", :icon="open ? Up : Down". A component named in a string is one
    // registered for the whole app.
    const h = noMustache(markup);
    for (const m of h.matchAll(/(?:^|\s)(?::|v-bind:)([\w.-]+)\s*=\s*(["'])([\s\S]*?)\2/g)) {
      refs.push(...handedOn(codeOf(m[3], { strings: true }), true));
      if (m[1] === 'is') tags.push(...[...m[3].matchAll(/['"`]([\w-]+)['"`]/g)].map((x) => x[1]));
    }
    for (const m of h.matchAll(/<component\b[^>]*?\sis\s*=\s*(["'])([\w-]+)\1/gi)) tags.push(m[2]);
    for (const m of script.matchAll(/\bresolveComponent\s*\(\s*(['"])([\w-]+)\1/g)) tags.push(m[2]);
    if (/\bresolve(?:Dynamic)?Component\s*\(\s*[^'"\s)]/.test(script)) lost.push('it looks up a component by a name only known when it runs');
    markup = h;
    // What a tsx script draws is read as React's is.
    if (/<script\b[^>]*lang=["'][jt]sx/i.test(clean)) markup += '\n' + codeOf(script, { jsx: true, strings: true });
  } else if (ext === '.svelte') {
    const s = splitSource(file, noHtmlComments(t));
    syntax = 'svelte'; script = s.script; markup = s.markup;
  } else if (kind === 'angular') {
    script = codeOf(t);
    const meta = /@Component\s*\(\s*\{/.exec(script), rest = meta ? script.slice(meta.index) : script;
    const url = /\btemplateUrl\s*:\s*['"`]([^'"`]+)['"`]/.exec(rest)?.[1], inline = /\btemplate\s*:\s*(\S)/.exec(rest)?.[1];
    syntax = 'angular';
    if (url && !inline) markup = beside(url, 'its template file');
    else markup = splitSource(file, script).markup;
    if (!url && inline && !/['"`]/.test(inline)) lost.push('its template is written somewhere else and handed to it');
    markup = noMustache(noHtmlComments(markup));
    for (const m of script.matchAll(/\bcreateComponent\s*\(\s*([A-Z][\w$]*)/g)) refs.push(m[1]);
  } else if (kind === 'lit' || kind === 'web component') {
    script = codeOf(t);
    syntax = 'html';
    markup = noHtmlComments(writtenMarkup(script, kind === 'web component'));
    for (const m of script.matchAll(/\bcreateElement\s*\(\s*(['"`])([a-z][\w-]*-[\w-]*)\1/g)) tags.push(m[2]);
    for (const m of codeOf(t, { strings: true }).matchAll(/\bnew\s+([A-Z][\w$]*)\s*\(/g)) refs.push(m[1]);
    // A registry of its own ({ 'x-badge': XBadge }): a tag it places is the class it names there.
    for (const m of script.matchAll(/(['"])([a-z][\w]*-[\w-]*)\1\s*:\s*([A-Z][\w$]*)/g)) if (new RegExp(`<${esc(m[2])}(?=[\\s/>])`).test(markup)) refs.push(m[3]);
  } else {
    // React, and a plain script beside it. Only a file that can hold JSX is read for elements.
    const jsx = !/\.[mc]?ts$/.test(ext);
    script = codeOf(t, { jsx });
    syntax = 'jsx';
    markup = codeOf(t, { jsx, strings: true });
    if (!jsx) markup = markup.replace(/</g, ' ');
    refs.push(...handedOn(markup));
  }
  const code = codeOf(script, { strings: true, jsx: syntax === 'jsx' });
  if (syntax === 'vue') refs.push(...handedOn(code.replace(/\bcomponents\s*:\s*\{[^{}]*\}/g, spaces)));
  const { paths, open } = broughtIn(script);
  if (open) lost.push('it places a component by a path only known when it runs');
  // The classes on the elements inside it. What its own root carries says what it is, not what it holds.
  const lists = [...(syntax === 'jsx' ? script : markup).matchAll(syntax === 'jsx' ? /\bclassName\s*=\s*\{?\s*(["'`])([^"'`]*)\1/g : /(?<![:\w.-])class\s*=\s*(["'])([^"']*)\1/g)].map((m) => m[2].split(/\s+/).filter(Boolean));
  const classes = new Set(lists.slice(1).flat().filter((k) => !lists[0].includes(k)));
  return { syntax, kind, script, code, markup, classes, paths, refs: [...new Set(refs)], tags: [...new Set(tags)], lost };
}

// The files a script brings in when they are needed: the path of each import(…), and of each folder taken in whole
// (import.meta.glob). What is only known when it runs stands as * in the path; open: a path with nothing else to go by.
function broughtIn(script) {
  const paths = [];
  let open = false;
  const add = (p) => { const g = p.replace(/\$\{[^{}]*\}/g, '*'); if (/^[*]/.test(g) || g.includes('${')) open = true; else paths.push(g); };
  for (const m of script.matchAll(/(?<!\btypeof\s+)(?<![\w$.])import\s*\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*[),]/g)) add(m[2]);
  for (const m of script.matchAll(/\bimport\.meta\.glob\s*(?:<[^()]*>)?\(\s*(\[[^\]]*\]|(['"`])(?:(?!\2).)*\2)/g)) {
    const all = [...m[1].matchAll(/(['"`])((?:(?!\1).)*)\1/g)].map((x) => x[2]), not = all.filter((p) => p[0] === '!').map((p) => p.slice(1));
    for (const p of all) if (p[0] !== '!') paths.push(not.length ? { path: p, not } : p);
  }
  if (/\b(?:lazy|defineAsyncComponent)\s*\([^;]{0,80}?\bimport\s*\(\s*[A-Za-z_$]/.test(script)) open = true;
  if (/\brequire\.context\s*\(/.test(script)) open = true;
  return { paths, open };
}

// The names a script hands on as values: given to a call that draws or wraps (createElement(Badge), h(Badge),
// memo(Badge)), or set as a value (as={Badge}, { icon: Badge }, small ? Chip : Badge). Not one compared, asked its type,
// read a member of, exported again, or hung on another (Card.Badge = Badge). bare: the text is one expression.
const DRAWS = /(?:^|[.\s(=,:?&|{[])(?:createElement|cloneElement|jsxs?|jsxDEV|h|styled|memo|observer|markRaw|with[A-Z]\w*)$/;
function handedOn(code, bare = false) {
  const t = code.replace(/\bimport\b[^;'"]*?\bfrom\s*(['"])[^'"]*\1|\bexport\s*(?:type\s*)?\{[^}]*\}/g, spaces), out = [];
  for (const m of t.matchAll(/(?<![\w$.</])([A-Z][\w$]*(?:\.[A-Z][\w$]*)*)(?![\w$])/g)) {
    const was = t.slice(0, m.index).trimEnd(), next = t.slice(m.index + m[0].length).trimStart();
    if (/^(?:[.(<]|=(?!>)|!==?|instanceof\b)/.test(next)) continue;
    if (!was) { if (bare) out.push(m[1]); continue; }
    if (/(?:[=!]==?|\btypeof|\binstanceof|\bnew|\bextends\s*:?|\bcase|\bas|\bimplements|\bkeyof)$/.test(was)) continue;
    if (/[\w$]\.[\w$]+\s*=$/.test(was)) continue;
    if (!/[=:?|&,([{]$|=>$|\breturn$/.test(was)) continue;
    // Inside a call's own brackets, only one that draws; a type's annotation is told by the name it stands after.
    let d = 0, k = was.length - 1;
    for (; k >= 0; k--) { if (')]}'.includes(was[k])) d++; else if ('([{'.includes(was[k]) && d-- === 0) break; }
    const either = /:$/.test(was) && /\?(?![.?:])[^?]*:$/.test(was.slice(k + 1));   // the other half of open ? Up : Down
    if (k >= 0 && was[k] === '(' && !DRAWS.test(was.slice(0, k).trimEnd().replace(/\s*<[^<>]*>$/, '')) && !/[=?&|]$|=>$/.test(was) && !either) continue;
    if (/:$/.test(was) && /\b(?:const|let|var|interface|type)\b[^;{}=]*:$/.test(was.slice(-120))) continue;
    out.push(m[1]);
  }
  return out;
}

// ── Several components in one file ─────────────────────────────────────────────────────────────────────────────────
// What one of them is written in: its own definition, and the file's helpers it calls, never another component's.
function ownPart(text, name, others) {
  // A class starts at its decorators.
  const starts = [...text.matchAll(/^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:async\s+)?(function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)]
    .map((m) => ({ id: m[2], from: (m[1] === 'class' ? /(?:@\w+\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*)+$/.exec(text.slice(0, m.index))?.index : null) ?? m.index }));
  const parts = starts.map((p, i) => ({ ...p, to: starts[i + 1]?.from ?? text.length }));
  const want = (n) => parts.find((p) => PASCAL.test(p.id) && (squash(p.id) === squash(n) || squash(p.id).replace(/(?:component|element)$/, '') === squash(n)));
  const first = want(name);
  if (!first) return text;
  const theirs = new Set(others.map(want).filter(Boolean)), keep = new Set([first]);
  for (const p of keep) for (const q of parts) if (!keep.has(q) && !theirs.has(q) && new RegExp(`(?<![\\w$.])${esc(q.id)}(?![\\w$])`).test(text.slice(p.from, p.to))) keep.add(q);
  return parts.reduce((s, p) => (keep.has(p) ? s : s.slice(0, p.from) + spaces(s.slice(p.from, p.to)) + s.slice(p.to)), text);
}

// ── The reading ────────────────────────────────────────────────────────────────────────────────────────────────────
export function builtFromReader(ROOT, cfg = {}, { components = [], read = readOr } = {}) {
  const root = resolve(ROOT), abs = (f) => (f ? resolve(root, f) : null);
  const text = (f) => { try { return read(f) ?? null; } catch { return null; } };
  const all = components.filter((c) => c?.name).map((c) => ({ name: c.name, file: abs(c.file), cls: String(c.cls ?? '').replace(/^\./, '') || null }));
  const byName = new Map(all.map((c) => [c.name, c])), byFile = new Map();
  for (const c of all) if (c.file) { if (!byFile.has(c.file)) byFile.set(c.file, []); byFile.get(c.file).push(c); }
  // Products are fetched whole into the output folder, each file at its own path: a product's copy of a component's file
  // and the system's own are one component, whichever of the two it was listed from.
  const PRODUCT = new RegExp(`^${esc(slashed(OUT_DIR))}/products/[^/]+/`);
  const plain = (f) => { const r = slashed(relative(root, f)); return PRODUCT.test(r) ? resolve(root, r.replace(PRODUCT, '')) : null; };
  for (const c of all) { const p = c.file && plain(c.file); if (p && !byFile.has(p)) byFile.set(p, [c]); else if (p) byFile.set(c.file, byFile.get(p)); }   // the system's own name for it
  let linker = null;
  const follow = () => (linker ??= importLinker(ROOT, cfg, { systemFiles: [...byFile.keys()], definedIn: Object.fromEntries([...byFile].map(([f, l]) => [l[0].name, f])) }));
  // The components a followed use is: the one its file holds, by the name it was brought in under where it holds several.
  // A file that can hold one component only and is the code of two in Figma (a tooltip's Open and Closed) is both.
  const named = (u) => {
    const at = u.file ? byFile.get(resolve(root, u.file)) ?? [] : [];
    if (at.length === 1 || (at.length && /\.(?:vue|svelte)$/i.test(u.file))) return at.map((c) => c.name);
    const said = [u.as, u.name, u.local, u.file ? stemOf(u.file) : null].filter(Boolean).map(squash);
    for (const s of said) { const c = (at.length ? at : all).find((x) => squash(x.name) === s || (x.file && !at.length && squash(stemOf(x.file)) === s)); if (c) return [c.name]; }
    return at.map((c) => c.name);
  };
  // Whether what a value was brought in as is the component itself, never a type or a list its file also hands on
  // (ButtonProps, BUTTON_SIZES).
  const isComponent = (u) => {
    if (!u.file || !u.as || u.as === 'default') return true;
    const f = resolve(root, u.file), s = squash(u.as).replace(/(?:component|element)$/, '');
    if ((byFile.get(f) ?? []).some((c) => squash(c.name) === s) || squash(stemOf(f)) === s) return true;
    return new RegExp(`\\b(?:function|class)\\s+${esc(u.as)}\\b|\\bconst\\s+${esc(u.as)}\\s*(?::[^=]+)?=\\s*(?:\\(|(?:React\\.)?(?:forwardRef|memo)\\b|styled\\b|function\\b)`).test(text(f) ?? '');
  };
  // A component registered for the whole app, by the name its own file gives it.
  let globals = null;
  const byGlobal = (tag) => {
    if (!globals) {
      globals = new Map();
      for (const c of all) if (c.file && /\.vue$/i.test(c.file)) for (const n of [/\bdefineOptions\s*\(\s*\{[^}]*\bname\s*:\s*['"]([\w-]+)['"]|\bexport\s+default\s+(?:defineComponent\s*\(\s*)?\{\s*name\s*:\s*['"]([\w-]+)['"]/.exec(codeOf(text(c.file) ?? ''))?.slice(1).find(Boolean), stemOf(c.file), c.name]) if (n && !globals.has(squash(n))) globals.set(squash(n), c.name);
    }
    return globals.get(squash(tag)) ?? null;
  };
  // The class a component's own root has in its file, where it names the component (x-badge for Badge): a utility every
  // root may carry (flex) names nothing. A component with no file is told by the class it was given.
  const rootClass = new Map();
  const classOf = (c) => {
    if (!c.file) return c.cls;
    if (!rootClass.has(c)) { let k = null; try { k = rootClassOf(c.file, text(c.file) ?? ''); } catch { /* none read */ } k = String(k ?? '').replace(/^\./, ''); rootClass.set(c, k && [c.name, stemOf(c.file)].some((n) => squash(k).endsWith(squash(n))) ? k : null); }
    return rootClass.get(c);
  };

  // Whether a file draws a component: what a helper or a list of words hands on is nothing placed.
  const DRAWN = /\.(?:vue|svelte|jsx|tsx)$/i, SCRIPT = /\.[mc]?[jt]s$/i;
  const drawsOne = (f) => !/\.d\.\w+$/i.test(f) && !isTestFile(f, { root }) && !isStoryFile(f, { root }) && (DRAWN.test(f) || (SCRIPT.test(f) && (byFile.has(f) || !!classKind(f, text(f) ?? '') || reactFile(f, text(f) ?? ''))));
  // The files a path leads to, each * in it anything but a folder's end (** any folders, {a,b} either).
  const aliases = aliasesOf(root);
  const filesAt = (spec, from) => {
    const path = spec.path ?? spec;
    if (!/[*{]/.test(path)) { const f = path[0] === '/' ? resolveImport('.' + path, join(root, 'x'), { ROOT: root, aliases }).file : resolveImport(path, from, { ROOT: root, aliases }).file; return f ? [f] : []; }
    const full = (p) => { if (p[0] === '/') return join(root, p); if (p[0] === '.') return resolve(dirname(from), p); const a = aliases.find((x) => p.startsWith(x.from + '/')); return a ? join(a.to, p.slice(a.from.length)) : null; };
    const pattern = (p) => { const at = full(p); return at && new RegExp('^' + slashed(at).replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^{}]*)\}/g, (_, l) => `(?:${l.split(',').join('|')})`).replace(/\*\*\/|\*/g, (s) => (s === '*' ? '[^/]*' : '(?:.*/)?')) + '(?:\\.\\w+|/index\\.\\w+)?$'); };
    const at = full(path), is = pattern(path), not = (spec.not ?? []).map(pattern).filter(Boolean);
    if (!at) return [];
    const out = [], walk = (d, deep) => { let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of list) { const p = join(d, e.name); if (e.isDirectory()) { if (deep && e.name !== 'node_modules') walk(p, deep - 1); } else if (is.test(slashed(p)) && !not.some((x) => x.test(slashed(p)))) out.push(p); } };
    const fixed = slashed(at).split(/[*{]/)[0];
    walk(fixed.slice(0, fixed.lastIndexOf('/')), path.includes('**') ? 6 : slashed(at).slice(fixed.length).split('/').length);
    return out;
  };
  const copied = (f) => (byFile.get(plain(f)) ?? []).map((c) => c.name);
  // The files a class component's file brings in that declare a tag it places and are not the system's.
  const piecesByTag = (file, src, tags) => {
    const specs = new Set([...importsOf(src.script).values(), ...[...src.script.matchAll(/\bimport\s*(['"])([^'"\n]+)\1/g)].map((m) => m[2])]), out = [];
    for (const spec of specs) {
      const f = resolveImport(spec, file, { ROOT: root, aliases }).file;
      if (!f || f === file || byFile.has(f) || !SCRIPT.test(f)) continue;
      const t = text(f) ?? '';
      const declares = src.kind === 'angular' ? angularSelectors(t).map((s) => s.tag) : [...registeredTags(t), registeredTag(f, stemOf(f))];
      if (declares.some((d) => d && tags.includes(d))) out.push({ file: f });
    }
    return out;
  };

  const memo = new Map();
  function fileUses(file, own, depth = 0, seen = new Set([file]), part = null) {
    const raw = text(file);
    if (raw == null) return { uses: new Set(), picks: new Set(), times: new Map(), lost: ['its file cannot be read'] };
    const uses = new Set(), picks = new Set(), lost = [], times = new Map(), other = new Set();   // other: placed by more than a tag of its own
    const sharing = (byFile.get(file) ?? []).map((c) => c.name).filter((n) => n !== own);
    let whole = raw;
    if (sharing.length && !/\.(vue|svelte)$/i.test(file)) {
      const clean = codeOf(raw, { jsx: /\.[mc]?[jt]sx?$/i.test(file) && !/\.[mc]?ts$/i.test(file) && !classKind(file, raw) });
      const heads = [...clean.matchAll(/\bimport\b[^;'"]*(['"])[^'"\n]*\1;?/g)].map((m) => m[0]).join('\n');
      const part = ownPart(clean, own, sharing);
      whole = part === clean ? raw : `${heads}\n${part.replace(/\bimport\b[^;'"]*(['"])[^'"\n]*\1;?/g, spaces)}`;
    }
    // A piece in a file of several: that one alone, with what it calls.
    if (part && PASCAL.test(part) && !/\.(vue|svelte)$/i.test(file)) {
      const clean = codeOf(raw, { jsx: !/\.[mc]?ts$/i.test(file) && !classKind(file, raw) }), only = ownPart(clean, part, []);
      if (only !== clean) whole = `${[...clean.matchAll(/\bimport\b[^;'"]*(['"])[^'"\n]*\1;?/g)].map((m) => m[0]).join('\n')}\n${only.replace(/\bimport\b[^;'"]*(['"])[^'"\n]*\1;?/g, spaces)}`;
    }
    const src = sourceOf(file, whole, text);
    lost.push(...src.lost);
    const links = follow().linksOf(file, src.script, { src: { syntax: src.syntax, markup: src.markup, line: 1, script: src.script }, also: [...src.refs, ...src.tags] });
    const pieces = [];
    for (const u of links.uses) { if (u.value && !isComponent(u)) continue; const of = named(u); for (const n of of) { uses.add(n); if (u.value) other.add(n); else times.set(n, (times.get(n) ?? 0) + 1); } if (!of.length && u.file) pieces.push({ file: resolve(root, u.file), as: u.as }); }
    for (const o of links.own) if (o.file && !(o.value && !isComponent(o))) { const of = copied(o.file); for (const n of of) { uses.add(n); other.add(n); } if (!of.length) pieces.push(o); }
    if (src.kind) pieces.push(...piecesByTag(file, src, links.placed.concat(src.tags)));
    // Brought in when needed. One given a name the file then places is followed above, by that name.
    const byLocal = new Set(importsOf(src.script).values());
    for (const spec of src.paths) {
      if (byLocal.has(spec)) continue;
      const found = filesAt(spec, file);
      if (!found.length && (spec.path ?? spec)[0] === '.' && !/\.(?:svg|png|jpe?g|gif|webp|avif|css|scss|json|md)$/i.test(spec.path ?? spec)) lost.push(`${(spec.path ?? spec).replace(/\*/g, '…')} leads to no file`);
      const drawing = found.filter((f) => f !== file && drawsOne(f)), any = drawing.length > 1, into = any ? picks : uses;
      if (any) lost.push(`which of ${slashed(relative(root, dirname(drawing[0])))} it places is only known when it runs`);
      for (const f of drawing) { const at = byFile.get(f)?.map((c) => c.name) ?? copied(f); for (const n of at) { into.add(n); other.add(n); } if (!at.length) pieces.push({ file: f, any }); }
    }
    // A piece of its own: what that places, this one is built from.
    for (const p of pieces) {
      const key = p.as && p.as !== 'default' ? `${p.file}\0${p.as}` : p.file;
      if (seen.has(key) || p.file === file || byFile.has(p.file) || !drawsOne(p.file) || seen.size > 400) continue;
      seen.add(key);
      const r = fileUses(p.file, null, depth, seen, p.as && p.as !== 'default' ? p.as : null);
      for (const n of r.uses) { (p.any ? picks : uses).add(n); other.add(n); }
      for (const n of r.picks) picks.add(n);
      lost.push(...r.lost);
    }
    // A component of the same file, placed by its own name; and a tag registered for the whole app.
    const told = new Set([...links.covered, ...links.own.map((o) => o.local), ...links.unfollowed.map((o) => o.local)]);
    const placed = links.placed.concat(src.tags);
    for (const tag of [...placed, ...src.refs]) {
      if (told.has(tag)) continue;
      const mate = PASCAL.test(tag) && sharing.find((n) => squash(n) === squash(tag));
      const app = !mate && placed.includes(tag) && src.syntax === 'vue' && (PASCAL.test(tag) || tag.includes('-')) ? byGlobal(tag) : null;
      if (!mate && !app) continue;
      uses.add(mate || app);
      // A tag is written as often as it is placed; a value handed on is not.
      if (src.refs.includes(tag) || src.tags.includes(tag)) other.add(mate || app); else times.set(mate || app, (times.get(mate || app) ?? 0) + 1);
    }
    // An import of the project's own that leads nowhere: what it brings in is not known. A package's is not the system's,
    // and a picture is no component.
    for (const u of links.unfollowed) if (u.spec && !/ is not installed here$|'s entry leads to no file$/.test(u.why) && !/\.(?:svg|png|jpe?g|gif|webp|avif|css|scss|json)(?:\?|$)/i.test(u.spec)) lost.push(`where <${u.local}> comes from is not known (${u.why})`);
    // The classes on its elements, one its own file styles left out: that one is its own.
    for (const c of all) {
      const k = c.name !== own && classOf(c);
      if (k && src.classes.has(k) && k !== classOf(byName.get(own) ?? {}) && !new RegExp(`\\.${esc(k)}(?![\\w-])[^;{}\`'"]*\\{`).test(raw)) { if (!uses.has(c.name)) other.add(c.name); uses.add(c.name); }
    }
    // A Web Component (or a Vue component with no template) that draws nothing itself draws what the one it extends draws.
    if ((src.kind === 'lit' || src.kind === 'web component' || src.syntax === 'vue') && !src.markup.trim() && !src.tags.length && depth < 5) {
      const base = [...src.code.matchAll(src.syntax === 'vue' ? /\bextends\s*:\s*([A-Z][\w$]*)/g : /\bclass\b[^{]*?\bextends\s+([\w$.]+)/g)].map((m) => m[1]).find((b) => !/^(?:LitElement|ReactiveElement|HTML\w*Element)$/.test(b));
      if (base) {
        const imps = importsOf(src.script), spec = imps.get(base);
        const at = spec ? resolveImport(spec, file, { ROOT: root, aliases: aliasesOf(root) }).file : null;
        if (at && at !== file) { const up = (byFile.get(at) ?? []).find((c) => squash(c.name) === squash(importedName(imps, base) ?? base)) ?? byFile.get(at)?.[0]; const r = fileUses(at, up?.name ?? null, depth + 1, seen); for (const u of r.uses) { uses.add(u); other.add(u); } for (const u of r.picks) picks.add(u); lost.push(...r.lost); }
        else if (spec) lost.push(`its template comes from ${base}, which is not in this project`);
      }
    }
    // An Angular component always has a template: an empty reading of one that names none is not an answer.
    if (src.kind === 'angular' && !src.markup.trim() && !lost.length && !/\btemplate(?:Url)?\s*:/.test(src.script)) lost.push('its template was not found');
    for (const n of [own, ...(/\.(?:vue|svelte)$/i.test(file) ? sharing : [])]) { uses.delete(n); picks.delete(n); }   // itself, by either name
    for (const n of other) times.delete(n);
    return { uses, picks, lost, times };
  }
  const of = (name) => {
    const c = byName.get(name);
    if (!c?.file) return null;
    if (!memo.has(name)) {
      let r; try { r = fileUses(c.file, name); } catch (e) { r = { uses: new Set(), picks: new Set(), times: new Map(), lost: [`its file could not be followed (${String(e.message).split('\n')[0]})`] }; }
      memo.set(name, { uses: all.map((x) => x.name).filter((n) => r.uses.has(n)), picks: all.map((x) => x.name).filter((n) => r.picks.has(n) && !r.uses.has(n)), ...(r.times.size ? { times: Object.fromEntries(r.times) } : {}), unread: r.lost.length ? [...new Set(r.lost)].join(', and ') : null });
    }
    return memo.get(name);
  };
  // The components a component's own stories show beside it: what a page puts together, never what it is built from.
  // A .ts story holds its markup in strings (a Vue template, an Angular one, a Lit html`…`); a type's <Badge> is none.
  const beside = (name) => {
    const c = byName.get(name), out = new Set();
    if (!c?.file) return [];
    for (const f of storiesOf(c.file, name)) {
      const t = litSpelled(text(f) ?? ''), jsx = !/\.ts$/i.test(f), script = codeOf(t, { jsx }), written = noMustache(noHtmlComments(writtenMarkup(codeOf(t), true)));
      const drawn = jsx ? codeOf(t, { jsx, strings: true }) : '', syntax = /\.vue$/i.test(c.file) ? 'vue' : classKind(c.file, text(c.file) ?? '') === 'angular' ? 'angular' : 'html';
      for (const src of [{ syntax: 'jsx', markup: drawn }, { syntax, markup: written }]) {
        if (!src.markup.includes('<')) continue;
        const links = follow().linksOf(f, script, { src: { ...src, line: 1, script }, also: [] });
        for (const u of links.uses) for (const n of named(u)) out.add(n);
        if (src.syntax === 'vue') for (const tag of links.placed) if (!links.covered.has(tag) && (PASCAL.test(tag) || tag.includes('-'))) { const n = byGlobal(tag); if (n) out.add(n); }
      }
    }
    for (const n of (byFile.get(c.file) ?? []).map((x) => x.name)) out.delete(n);
    return all.map((x) => x.name).filter((n) => out.has(n));
  };
  return { of, beside, components: all.map((c) => c.name), fileOf: (n) => (byName.get(n)?.file ? slashed(relative(root, byName.get(n).file)) : null) };
}

// Every component of a system, each from the first source it has (see the top).
export function builtFromAll(ROOT, cfg = {}, { components = [], figma = {}, read = readOr, stories = false } = {}) {
  const reader = builtFromReader(ROOT, cfg, { components, read }), known = new Set(components.map((c) => c.name)), out = {};
  for (const c of components) {
    const code = reader.of(c.name);
    const drawn = code && !code.picks.length ? null : typeof c.markup === 'string' && c.markup.trim() ? classesDrawn(c.markup, c.cls, components, c.name) : Array.isArray(c.kept) ? c.kept.filter((n) => known.has(n)) : null;
    if (code) {
      const seen = new Set([...code.uses, ...(drawn ?? []).filter((n) => code.picks.includes(n))]);
      out[c.name] = { uses: components.map((x) => x.name).filter((n) => seen.has(n)), from: 'code', ...(code.times ? { times: code.times } : {}), ...(code.unread ? { unread: code.unread } : {}), ...(drawn && code.picks.length ? { drawn } : {}) };
      continue;
    }
    if (drawn) { out[c.name] = { uses: drawn, from: 'drawn' }; continue; }
    const kids = Array.isArray(figma?.[c.name]) ? figma[c.name] : [];
    out[c.name] = { uses: components.map((x) => x.name).filter((n) => n !== c.name && kids.includes(n) && !/^icon[-/ ]/i.test(n)), from: 'figma' };
  }
  if (stories) for (const c of components) { let l = []; try { l = reader.beside(c.name); } catch { /* no story read */ } if (l.length) out[c.name].beside = l; }
  return out;
}

// The names a text places, where there is no project to follow its imports in (a candidate not written yet, a snippet):
// by its tags and by the name each import has where it comes from. A tag of a name's own words after a prefix is that
// name's (<acme-icon-button> for iconButton); a browser's element never is.
export function namesPlaced(file, text, names = []) {
  const src = sourceOf(String(file ?? 'x.jsx'), text, () => null), imps = importsOf(src.script), out = new Set();
  const by = new Map(names.map((n) => [squash(n), n]));
  const written = [...src.markup.matchAll(/<([A-Za-z][\w$.:-]*)(?=[\s/>])/g)].map((m) => m[1]).concat(src.refs, src.tags);
  for (const tag of written) {
    const [head] = tag.split('.'), local = imps.has(head) ? head : [...imps.keys()].find((k) => tag.includes('-') && squash(k) === squash(tag));
    if (local) {
      const as = importedName(imps, local), spec = imps.get(local);
      const hit = by.get(squash(tag.includes('.') ? tag.split('.').pop() : as && as !== 'default' ? as : local)) ?? by.get(squash(stemOf(spec)));
      if (hit) out.add(hit);
      continue;
    }
    if (!PASCAL.test(tag) && !tag.includes('-')) continue;
    const hit = by.get(squash(tag)) ?? (tag.includes('-') ? by.get(squash(tag.split('-').slice(1).join('-'))) : null);
    if (hit) out.add(hit);
  }
  return names.filter((n) => out.has(n));
}

// A component of CSS classes has no file: the others whose class its drawn markup holds, its own parts (card-header in
// card) and itself left out. Markup a Vue build drew (scoped: data-v-…) names a nested component by the element that
// carries its own scope and the parent's; a class the parent's own elements have names nothing.
export function classesDrawn(markup, cls, components = [], name = null) {
  const m0 = String(markup ?? ''), mine = String(cls ?? '').replace(/^\./, '');
  const scope = /^\s*<[a-z][^>]*?\s(data-v-[\w]+)/i.exec(m0)?.[1], classes = new Set();
  for (const m of m0.matchAll(/<[a-z][^>]*>/gi)) {
    if (scope) { const s = [...m[0].matchAll(/\s(data-v-[\w]+)/g)].map((x) => x[1]); if (!s.includes(scope) || !s.some((x) => x !== scope)) continue; }
    for (const k of (/\sclass\s*=\s*["']([^"']*)["']/.exec(m[0])?.[1] ?? '').split(/\s+/)) if (k) classes.add(k);
  }
  return components.filter((o) => { const k = String(o.cls ?? '').replace(/^\./, ''); return k && o.name !== name && k !== mine && classes.has(k) && !(mine && (k.startsWith(mine + '-') || k.startsWith(mine + '__'))); }).map((o) => o.name);
}
