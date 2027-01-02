// import-uses.mjs - a product's use of a component, followed through what its file imports to the system's own one.
//
// A tag's name says little on its own: `<Btn>` may be the system's Button imported under another name, a product's
// own `<Button>` is not the system's at all, and an Angular component chosen by an attribute (`<button acme-button>`)
// has no tag of its own. So each use is followed to where it comes from, in every framework:
//   • Vue, React (and Svelte, kept as it is): the file's imports, a namespace's members (`<DS.Button>`), and Vue's
//     auto-imported components (components.d.ts), each followed through the product's path aliases, its own
//     re-exports (an index that hands the system's Button on) and its workspace packages, to one of the system's
//     component files or to the system's package and the name it exports.
//   • Angular: the selector each system component declares (an element, an attribute or both), found in a product's
//     templates, and counted only where the component's own standalone imports bring it in (or a module of the
//     system's does); a component with no imports list is declared in a module, and its selectors are counted as found.
//   • Web Components (Lit, plain custom elements): the tag the system's own file registers, the same in every file that
//     writes markup, since a registry holds one element per tag.
// A tag no import names (a component registered once for the whole app, an element of the page) is left to the tag
// counting usage-map.mjs has always done. A use whose import cannot be followed (a package not installed, an import
// that leads to no file, a component passed in as a prop) is listed with why, so a gap never reads as no use.
//
//   importLinker(ROOT, cfg, { systemFiles, definedIn, productOf }) → linker
//   linker.linksOf(file, text) → { uses: [{ name, file, local, line, at, via, tag?, pkg? }], own: [{ local, line, from }],
//                                   unfollowed: [{ local, name, line, why }], covered: Set(tag as written), placed: [tags],
//                                   reading: { followed, lost, elsewhere?, draws } }
//     a use of a component's named part (<Foldout.Item>, part-groups.mjs) says the component as its name, and beside it
//     part (Item), component (the part's own name in the code) and within: true where it sits inside another part of the
//     same component in that file, so one foldout is one use and each of its parts is still there to count
//     reading: the file as a whole (files-read.mjs): how many of the imports it draws with were followed, and each that
//     was not ({ cause, name, folder, config? }, the cause a word of files-read.mjs CAUSES). elsewhere: its template is a
//     file of its own, read there. draws: whether any element was found in it. quoted: the system's tags a script keeps in quotes
//   linksFor(ROOT, cfg, opts) → (f) => f's links, each file read once
//   isUseOf(use, name, defined) → whether a followed use is that system component
//   linker.installedOf(file) → { package, version } the system's package as that file's project has it, or null
//
// Read-only. No dependency: the import reading is page-check.mjs's own.
import { realpathSync } from 'node:fs';
import { resolve, dirname, join, sep, basename, relative } from 'node:path';
import { importsOf, importedName, splitSource } from './page-markup.mjs';
import { aliasOf, aliasReader, CONFIGS, DISK, packageEntry, resolveImport, systemPackageOf } from './path-aliases.mjs';
import { definedComponents } from './product-departures.mjs';
import { classKind, registeredTag } from './class-components.mjs';
import { fetchedProductDirs } from './product-repos.mjs';
import { installOf, installShort } from './system-install.mjs';
import { declaredGroups, partAt, selectorsIn } from './part-groups.mjs';

// The same few names are asked for in every file of every product, so each is worked out once.
const squashed = new Map();
export const squash = (s) => {
  const t = String(s ?? ''); let x = squashed.get(t);
  if (x === undefined) { if (squashed.size > 20000) squashed.clear(); squashed.set(t, x = t.toLowerCase().replace(/[^a-z0-9]/g, '')); }
  return x;
};
const pascal = (s) => String(s).replace(/(^|[-_\s.]+)(\w)/g, (m, x, c) => c.toUpperCase());
const real = (p) => { try { return realpathSync(p); } catch { return p; } };
const COMPONENT_FILE = /\.(vue|svelte|jsx|tsx)$/i;
// The packages a framework and its router are made of: never a design system's component, installed here or not.
const FRAMEWORK = /^(?:react|react-dom|react-router|react-router-dom|next|vue|vue-router|nuxt|@vue\/.+|@angular\/(?:core|common|router|forms|platform-browser|animations)|lit|lit-html|lit-element|@lit\/.+)$/;
const pkgNameOf = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

// Whether a followed use is the system component of that name: by the name it was followed to, the tag its own file
// registers, or its own file (defined, the component's file as the audit pairs it).
// beside: the other components of the same file. Where the name it was imported by says which of them it is
// (InlineNotice for Notice - Inline), it is that one's use alone. Where it does not, it stays every one's.
const wordsOf = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
function whichOf(exported, names) {
  const w = wordsOf(exported); if (!w.length) return null;
  const all = names.map((n) => [n, wordsOf(n)]), has = all.filter(([, x]) => w.every((y) => x.includes(y)));
  const same = has.filter(([, x]) => x.length === w.length);
  return same.length === 1 ? same[0][0] : has.length === 1 ? has[0][0] : null;
}
export function isUseOf(u, name, defined = null, beside = null) {
  if (beside?.length > 1 && u?.exported && u?.file) { const one = whichOf(u.exported, beside); if (one) return one === name; }
  const said = squash(name);
  return squash(u?.name) === said || (!!u?.component && squash(u.component) === said) || (!!u?.tag && squash(u.tag) === said) || (!!u?.file && !!defined && String(u.file).replaceAll('\\', '/').endsWith(String(defined).replaceAll('\\', '/').replace(/^\.\//, '')));
}

// The elements a browser has of its own: in a Vue template <button> is never an imported Button, <datepicker> is an
// imported Datepicker.
const BROWSERS_OWN = new Set(`a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col
  colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header
  hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output
  p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup table tbody td
  template textarea tfoot th thead time title tr track u ul var video wbr circle defs desc ellipse filter g image line marker mask metadata
  path pattern polygon polyline rect stop svg switch symbol text textpath tspan use view component transition teleport suspense`.split(/\s+/));

// The selectors an Angular component declares (`acme-button`, `button[acme-button]`, `[acmeButton]`, a list of them),
// each as the element and the attributes an element must have to be it.
export function angularSelectors(text) {
  const m = /@(?:Component|Directive)\s*\(\s*\{[\s\S]*?\bselector\s*:\s*(['"`])([^'"`]+)\1/.exec(String(text ?? ''));
  if (!m) return [];
  // What a :not(…) rules out is never an attribute the element must have.
  return m[2].replace(/:not\([^)]*\)/g, '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const tag = /^([a-zA-Z][\w-]*)/.exec(s)?.[1]?.toLowerCase() ?? null;
    const attrs = [...s.matchAll(/\[([\w-]+)(?:[~|^$*]?=[^\]]*)?\]/g)].map((a) => a[1].toLowerCase());
    return { tag, attrs };
  }).filter((s) => s.tag || s.attrs.length);
}

// The tag a Web Component's own file registers: customElements.define('acme-switch', …) or @customElement('acme-switch').
export function registeredTags(text) {
  const t = String(text ?? '');
  return [...new Set([...t.matchAll(/customElements\.define\(\s*['"]([a-z][\w]*-[\w-]*)['"]/g), ...t.matchAll(/@customElement\(\s*['"]([a-z][\w]*-[\w-]*)['"]/g)].map((m) => m[1]))];
}

// Every element of a piece of markup with its line, its tag as written and its attributes' names (lower case). The
// attributes run to the first > outside a quoted value and a {…} expression, so `onClick={() => go()}` is one. A tag
// inside an attribute's value is words, except where the value is code that draws (JSX, Svelte).
function elementsOf(markup, line = 1, syntax = 'jsx') {
  const t = String(markup ?? ''), out = [], words = !/^(?:jsx|svelte)$/.test(syntax);
  let past = 0;
  for (const m of t.matchAll(/<([A-Za-z][\w$]*(?:[.:-][\w$]+)*)(?=[\s/>])/g)) {
    if (words && m.index < past) continue;
    let i = m.index + m[0].length, q = null, depth = 0;
    for (; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') q = c;
      else if (c === '{') depth++;
      else if (c === '}') depth = Math.max(0, depth - 1);
      else if (c === '>' && !depth) break;
    }
    past = i;
    const raw = t.slice(m.index + m[0].length, i).replace(/(["'`])[\s\S]*?\1|\{[\s\S]*?\}/g, ' ');
    const attrs = new Set([...raw.matchAll(/(?:^|\s)[[(:@*#]?\[?\(?([\w-]+)\)?\]?(?=[\s=/]|$)/g)].map((a) => a[1].toLowerCase()));
    out.push({ tag: m[1], attrs, open: t.slice(m.index, i), at: m.index, line: line + (t.slice(0, m.index).match(/\n/g) ?? []).length });
  }
  return out;
}

// io: where the files are read from, the disk or a product's folder as a commit held it (usage-days.mjs). shared: what
// one linker read that the next may use as it is: the system's own side and, with parsed (a Map), each file's markup.
export function importLinker(ROOT, cfg = {}, { systemFiles = [], definedIn = {}, productOf = null, io = DISK, shared = {} } = {}) {
  const root = resolve(ROOT);
  const isFile = (p) => io.isFile(p), readOr = (p) => { try { return io.read(p); } catch { return null; } };
  const jsons = new Map(), readJson = (p) => { if (!jsons.has(p)) { let j = null; try { j = JSON.parse(io.read(p)); } catch { /* none */ } jsons.set(p, j); } return jsons.get(p); };
  const parsed = shared.parsed ?? null;
  // A file's text taken apart, once for as long as its text stays the same.
  const partsOf = (file, text) => { const had = parsed?.get(file); if (had?.text === text) return had; const got = { text }; parsed?.set(file, got); return got; };
  // The system's component files, each with its name: the one the audit pairs it with, else the file's own name.
  const byFile = new Map();
  // A folder's index file is the folder's component, never one called Index.
  const INDEX = /^index\.[^.]+$/i;
  // The components made of named parts. The file that only puts one together hands on others too, so a name that comes
  // through it is followed, never taken for the component.
  let groups = shared.groups ?? null;
  if (!groups) { try { groups = declaredGroups(root, cfg); } catch { groups = []; } shared.groups = groups; }
  const joins = new Set(groups.filter((g) => !g.draws && (INDEX.test(basename(g.file)) || !COMPONENT_FILE.test(g.file))).map((g) => resolve(root, g.file)));
  for (const f of systemFiles) if (!joins.has(resolve(root, f))) byFile.set(resolve(root, f), null);
  for (const [n, f] of Object.entries(definedIn ?? {})) if (f && !joins.has(resolve(root, f))) byFile.set(resolve(root, f), n);
  const groupIn = (file, name) => groups.find((g) => g.name === name && resolve(root, g.file) === file) ?? null;
  const asGroup = (g, name) => ({ name: g.name, file: resolve(root, g.file), ...exported(name) });
  const nameOfFile = (f) => byFile.get(f) ?? pascal((INDEX.test(basename(f)) ? basename(dirname(f)) : basename(f)).replace(/\.(component)?\.?[^.]*$/, '').replace(/\.[^.]+$/, ''));
  // The system's packages, each with its folder: its own name (ds-config.json imports.system, else package.json), and
  // the workspace package that holds its component files where the system is one package of several.
  const pkgs = shared.pkgs ?? new Map();
  const own = shared.pkgs ? null : systemPackageOf(root, cfg);
  if (own) pkgs.set(own, root);
  if (!shared.pkgs) for (const f of byFile.keys()) {
    for (let d = dirname(f); d.startsWith(root) && d !== dirname(d); d = dirname(d)) {
      const j = readJson(join(d, 'package.json'));
      if (j?.name) { if (!pkgs.has(j.name)) pkgs.set(j.name, d); break; }
      if (d === root) break;
    }
  }
  shared.pkgs = pkgs;
  const systemPkg = (spec) => [...pkgs.keys()].find((p) => spec === p || spec.startsWith(p + '/')) ?? null;
  const inSystem = (f) => byFile.has(f) || (!!f && /[\\/]node_modules[\\/]/.test(f) && !!systemPkg(f.split(/[\\/]node_modules[\\/]/).pop().split(sep).join('/')));
  // A file is the system's own (not a product's) when no product claims it.
  const systemOwnFile = (f) => byFile.has(f) || (productOf ? productOf(f) == null && f.startsWith(root + sep) && !/[\\/]node_modules[\\/]/.test(f) : false);

  // The selectors and tags each system component is written with in markup: an Angular selector, a registered tag.
  const markupOf = shared.markupOf ?? new Map();
  if (!shared.markupOf) for (const f of byFile.keys()) {
    const t = readOr(f); if (!t) continue;
    // A class whose own file registers no tag has the one the file beside it gives it (acme-button.ts, Button.define(…)).
    const sel = angularSelectors(t), own = registeredTags(t), beside = own.length || !/^(?:lit|web component)$/.test(classKind(f, t) ?? '') ? null : registeredTag(f, basename(f).replace(/\.[^.]+$/, ''));
    const tags = beside ? [beside] : own;
    if (sel.length || tags.length) markupOf.set(f, { name: nameOfFile(f), selectors: [...sel, ...tags.map((tag) => ({ tag, attrs: [], element: true }))], angular: sel.length > 0, cls: /export\s+(?:default\s+)?class\s+([A-Z][\w$]*)/.exec(t)?.[1] ?? null });
  }
  // The other parts an Angular file declares beside its component, and its directives: each by its own selector.
  for (const g of shared.markupOf ? [] : groups) if (g.elements) for (const p of g.parts) {
    const f = resolve(root, p.file), sel = markupOf.get(f)?.cls === p.local ? [] : selectorsIn(readOr(f) ?? '', p.local);
    if (sel.length) markupOf.set(`${f}\0${p.local}`, { name: g.name, file: f, selectors: sel, angular: true, cls: p.local });
  }
  shared.markupOf = markupOf;

  // The aliases a file reads, its own project's: the nearest folder above it with a tsconfig, a jsconfig, a Vite or Nuxt
  // config or a package.json, so a product beside the system reads its own.
  const aliasesFor = aliasReader(root, io), projectOf = aliasesFor.projectOf;
  // Where a bare package is installed for a file: its folder under the nearest node_modules that has it.
  const installedDir = (file, name) => {
    for (let d = dirname(file), k = 0; k < 14 && d !== dirname(d); k++, d = dirname(d)) { const p = join(d, 'node_modules', name); if (isFile(join(p, 'package.json'))) return p; }
    return null;
  };

  const shown = (p) => relative(root, p).split(sep).join('/') || '.';
  // Where a file's aliases are set: the settings file that holds them, its own or one it extends, else the one its
  // project's folder has. Settings that extend a file that is not here lack what that one says, and that is the fix.
  const settingsOf = (file) => {
    const { keptIn, gone } = aliasesFor(file), d = keptIn ? dirname(keptIn) : projectOf(file);
    return { folder: shown(d), config: keptIn ? basename(keptIn) : CONFIGS.slice(0, -1).find((c) => isFile(join(d, c))) ?? 'tsconfig.json', ...(gone.length ? { extends: { name: gone[0].name, by: shown(gone[0].by), ...(gone[0].pkg ? { pkg: true } : {}) } } : {}) };
  };
  // The folder whose package.json lists a package a file imports, the nearest first. With no package.json above it
  // nothing says which names are packages, so one written as a package is taken as one. null: listed nowhere.
  const listedBy = (file, name) => {
    let any = false;
    for (let d = dirname(file), k = 0; k < 14 && d !== dirname(d); k++, d = dirname(d)) {
      const j = readJson(join(d, 'package.json')); if (!j) continue;
      any = true;
      if (['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].some((g) => j[g]?.[name] != null)) return shown(d);
    }
    return any || !/^(?:@[a-z\d][\w.-]*\/)?[a-z\d][\w.-]*$/.test(name) ? null : shown(projectOf(file));
  };

  // A specifier from a file → { file } | { system: pkg, file?, sub } | { other: pkg, framework? } | { lost: why, at }.
  const systemAt = (shared.systemAt ??= new Map());
  // Everything here depends on the folder the import is written in, never on the file, so a folder's files share it.
  const led = new Map();
  const resolveSpec = (spec, from) => { const key = `${dirname(from)}\0${spec}`; if (!led.has(key)) led.set(key, resolveUncached(spec, from)); return led.get(key); };
  const resolveUncached = (spec, from) => {
    const sys = systemPkg(spec);
    // Where the system's own package leads is the same from every file, and at every commit of a product.
    if (sys && systemAt.has(spec)) return systemAt.get(spec);
    if (sys) {
      const dir = pkgs.get(sys), sub = spec.slice(sys.length).replace(/^\//, '');
      // A subpath is a path in the package's folder, or in its src/ where the package hands on its source.
      const file = sub ? ['./' + sub, './src/' + sub].map((x) => resolveImport(x, join(dir, 'x'), { ROOT: dir, aliases: [], io }).file).find(Boolean) ?? null : packageEntry(dir, io);
      systemAt.set(spec, { system: sys, file, sub });
      return systemAt.get(spec);
    }
    const r = resolveImport(spec, from, { aliases: aliasesFor, io });
    if (r.file) return { file: r.file };
    const lost = { lost: `${spec} leads to no file`, at: { cause: 'missing', name: spec, folder: shown(dirname(from)) } };
    if (spec.startsWith('.')) return lost;
    // A bare package: a workspace package of the product's is followed into its own entry, one installed from a
    // registry is somebody else's, and one not installed cannot be followed.
    const name = pkgNameOf(spec), dir = installedDir(from, name), through = aliasOf(aliasesFor(from), spec);
    if (FRAMEWORK.test(name)) return { other: name, framework: true };
    // An alias nobody wrote down (@ taken for src/) that leads nowhere is one the settings lack. An alias they do have,
    // or a path written from baseUrl, is a file that is not there.
    if (!dir && through.length) return through.every((a) => a.assumed) ? { ...lost, at: { cause: 'alias', name: through[0].from, ...settingsOf(from) } } : lost;
    if (!dir) {
      const by = listedBy(from, name), set = settingsOf(from);
      if (!by && !set.extends && /^[A-Za-z]/.test(spec) && aliasesFor(from).some((a) => !a.from)) return lost;
      return { lost: `${name} is not installed here`, at: by ? { cause: 'package', name, folder: by } : { cause: 'alias', name: /^[~#$]/.test(spec) || !spec.startsWith('@') ? spec.split('/')[0] : name, ...set } };
    }
    const at = real(dir), j = readJson(join(at, 'package.json'));
    if (j?.name && systemPkg(j.name)) return { system: systemPkg(j.name), file: null, sub: spec.slice(name.length).replace(/^\//, '') };
    if (/[\\/]node_modules[\\/]/.test(at)) return { other: name };
    const sub = spec.slice(name.length).replace(/^\//, '');
    const file = sub ? resolveImport('./' + sub, join(at, 'x'), { ROOT: at, aliases: [], io }).file ?? null : packageEntry(at, io);
    return file ? { file } : { lost: `${name}'s entry leads to no file`, at: { cause: 'missing', name: spec, folder: shown(dirname(from)) } };
  };

  // What a module hands on under a name, followed to the system's component, the product's own, or nowhere.
  // exported: the name the file gives it, which tells apart the components one file holds.
  const exported = (name) => (name && name !== 'default' ? { exported: name } : {});
  const here = new Map(), outside = (shared.followed ??= new Map());   // outside: a file no commit of the product holds
  const follow = (file, name, depth = 0, whole = false) => {
    const memo = io.holds?.(file) === false ? outside : here;
    const key = `${file}\0${name}\0${whole}`;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, { lost: 'an import that leads back to itself' });
    const out = followUncached(file, name, depth, whole);
    memo.set(key, out);
    return out;
  };
  // whole: reached through `export * from`, which hands on only what the file itself exports by that name. Taken for
  // the answer unread, the first file an entry hands on whole was every component of the package.
  const followSpec = (spec, name, from, depth, whole = false) => {
    const r = resolveSpec(spec, from);
    if (r.lost || r.other) return r;
    if (r.system) {
      if (r.file && !whole && byFile.has(r.file)) return { name: nameOfFile(r.file), file: r.file, pkg: r.system, ...exported(name) };
      if (r.file && depth < 6) { const via = follow(r.file, name, depth + 1, whole); if (via.name) return { ...via, pkg: r.system }; }
      // A package whose entry is a build not made yet still names its components: by the name it exports, or by the
      // file a default import names (`import Button from '@acme/ds/button'`).
      const as = name === 'default' ? (r.sub ? pascal(r.sub.split('/').pop().replace(/\.[^.]+$/, '')) : null) : name;
      return as ? { name: as, file: null, pkg: r.system } : { lost: `${spec} hands on no component by that name` };
    }
    if (!whole && (byFile.has(r.file) || inSystem(r.file))) return isType(textOf(r.file), name) ? { type: true } : { name: nameOfFile(r.file), file: r.file, ...exported(name) };
    return depth < 6 ? follow(r.file, name, depth + 1, whole) : { lost: 'too many re-exports to follow' };
  };
  const texts = new Map();
  const textOf = (file) => { if (!texts.has(file)) texts.set(file, readOr(file)); return texts.get(file); };
  const declares = (file, text, name) => { const p = partsOf(file, text); return (p.defined ??= new Set(definedComponents(file, text).map((c) => c.name))).has(name) || new RegExp(`export\\s+(?:default\\s+)?(?:abstract\\s+)?(?:async\\s+)?(?:function|class|const|let|var)\\s+${String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`).test(text); };
  // A type is no component: `forwardRef<Ref, CardProps>` writes it as a tag is written. Said so, never "not known".
  const lit = (name) => String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isType = (text, name) => name !== 'default' && !!text && new RegExp(`^\\s*(?:export\\s+)?(?:declare\\s+)?(?:type|interface)\\s+${lit(name)}(?![\\w$])`, 'm').test(text) && !new RegExp(`(?:function|class|const|let|var)\\s+${lit(name)}(?![\\w$])`).test(text);
  // A name the file keeps for itself and hands on by a list or as its default: another name for one it imports
  // (`const Tile = Base as TileComponent`) leads there, and what it declares is its own.
  const keptHere = (file, text, name, imps, depth, seen = new Set()) => {
    if (imps.has(name)) return followSpec(imps.get(name), importedName(imps, name) ?? 'default', file, depth);
    if (isType(text, name)) return { type: true };
    const other = new RegExp(`(?:const|let|var)\\s+${lit(name)}\\s*(?::[^=;]+)?=\\s*([A-Za-z_$][\\w$]*)\\s*(?:as\\s[^;]+)?(?:;|$)`, 'm').exec(text)?.[1];
    if (other && !seen.has(other)) { const via = keptHere(file, text, other, imps, depth, seen.add(other)); if (via) return via; }
    return new RegExp(`(?:function|class|const|let|var)\\s+${lit(name)}(?![\\w$])`).test(text) ? { own: file } : null;
  };
  const followUncached = (file, name, depth, whole = false) => {
    // The system's own component file, paired by the audit or not. An index file, and one reached whole, first say
    // where the name comes from: they hand on their folder's others too.
    const mine = byFile.has(file) || (COMPONENT_FILE.test(file) && systemOwnFile(file)), asked = whole || INDEX.test(basename(file));
    const itself = { name: nameOfFile(file), file, ...exported(name) };
    if (mine && !asked) return itself;
    const text = textOf(file), group = groupIn(file, name);
    if (group && !mine) return asGroup(group, name);
    if (mine) {
      if (text == null) return whole ? { lost: `${shown(file)} hands on no ${name}` } : itself;
      if (whole && !text.includes(name) && !/export\s*\*\s*from/.test(text)) return { at: { cause: 'syntax', kind: 'export', name: shown(file) }, lost: `${shown(file)} hands on no ${name}` };
      if (name !== 'default' && declares(file, text, name)) return itself;
      const via = handedOn(file, text, name, depth);
      if (via.name || via.type) return via;
      // Named in a list of its own (`export { Tile }`), or asked for by the file's own address.
      if (!whole || [...text.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)].some((m) => m[1].split(',').some((x) => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop().trim() === name))) return itself;
      return via;
    }
    if (text == null) return { lost: 'a file that cannot be read', at: { cause: 'unopened', name: shown(file) } };
    if (COMPONENT_FILE.test(file) && name === 'default') return { own: file };
    return handedOn(file, text, name, depth);
  };
  // The name through what the file's text hands on: a list from another file, a list of what it imports, its default,
  // its own, then each file it hands on whole.
  const handedOn = (file, text, name, depth) => {
    for (const m of text.matchAll(/export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
      for (const item of m[1].split(',')) { const [a, b] = item.trim().replace(/^type\s+/, '').split(/\s+as\s+/).map((s) => s.trim()); if (a && (b ?? a) === name) return followSpec(m[2], a, file, depth); }
    }
    const imps = importsOf(text);
    // A whole module under one name (export * as Foldout from './foldout'): the component made of what it gives.
    for (const m of text.matchAll(/(?:export|import)\s*\*\s*as\s+([A-Za-z_$][\w$]*)\s+from\s*['"]([^'"]+)['"]/g)) {
      const as = /^export/.test(m[0]) ? m[1] : [...text.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)].flatMap((x) => x[1].split(',')).map((x) => x.trim().split(/\s+as\s+/)).find(([a]) => a === m[1])?.pop();
      const to = as === name ? resolveSpec(m[2], file).file : null, g = to && groupIn(to, name); if (g) return asGroup(g, name);
    }
    for (const m of text.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)) {
      for (const item of m[1].split(',')) { const [a, b] = item.trim().replace(/^type\s+/, '').split(/\s+as\s+/).map((s) => s.trim()); const via = a && (b ?? a) === name ? keptHere(file, text, a, imps, depth) : null; if (via) return via; }
    }
    if (name === 'default') { const d = /export\s+default\s+([A-Za-z_$][\w$]*)\s*;?\s*$/m.exec(text)?.[1]; const via = d ? keptHere(file, text, d, imps, depth) : null; if (via) return via; }
    if (declares(file, text, name)) return { own: file };
    if (isType(text, name)) return { type: true };
    // Handed on whole from somewhere that cannot be followed: that is why the name is not found, so that is what is said.
    let gap = null;
    for (const m of text.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) { const via = followSpec(m[1], name, file, depth, true); if ((via.name && (via.file || !via.pkg)) || via.own || via.type) return via; if (via.at && via.at.cause !== 'syntax') gap ??= via; }
    return gap ?? { at: { cause: 'syntax', kind: 'export', name: shown(file) }, lost: `${relative(root, file).split(sep).join('/')} hands on no ${name === 'default' ? 'component' : name}` };
  };

  // The local names a file can write as tags: its imports, its namespaces, and Vue's auto-imported components.
  const autoCache = new Map();
  const autoImports = (file) => {
    const d = projectOf(file);
    if (autoCache.has(d)) return autoCache.get(d);
    const out = new Map();
    for (const f of ['components.d.ts', 'src/components.d.ts', '.nuxt/components.d.ts']) {
      const t = readOr(join(d, f)); if (!t) continue;
      for (const m of t.matchAll(/^\s*['"]?([A-Z][\w$]*)['"]?\s*:\s*typeof\s+import\(\s*['"]([^'"]+)['"]\s*\)\s*\[\s*['"]([\w$]+)['"]\s*\]/gm)) out.set(m[1], { spec: m[2], as: m[3], from: join(d, f) });
    }
    autoCache.set(d, out);
    return out;
  };
  const importsIn = (file, script) => { const p = parsed?.get(file); return p?.src?.script === script ? (p.imports ??= importsOf(script)) : importsOf(script); };
  const localsOf = (file, script) => {
    const imps = importsIn(file, script), out = new Map(autoImports(file));
    for (const [local, spec] of imps) out.set(local, { spec, as: importedName(imps, local) ?? 'default', from: file });
    for (const m of String(script ?? '').matchAll(/import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]/g)) out.set(m[1], { spec: m[2], as: '*', from: file });
    return out;
  };

  // Angular: the component file whose template this is (itself, or the .ts beside an .html), and what its own
  // standalone imports bring in: the system components, all of them for a module of the system's, null for none listed.
  const angularImports = (file, text) => {
    const ts = /\.html?$/i.test(file) ? [file.replace(/\.html?$/i, '.ts')].find(isFile) : file;
    const t = ts === file ? text : ts ? readOr(ts) : null;
    const lost = [];
    let followed = 0;
    if (!t || !/@Component\s*\(/.test(t)) return { listed: null, lost, followed };
    const meta = /@Component\s*\(\s*\{([\s\S]*?)\}\s*\)\s*(?:export\s+)?class/.exec(t)?.[1] ?? '';
    const list = /\bimports\s*:\s*\[([\s\S]*?)\]/.exec(meta)?.[1];
    if (list == null) return { listed: null, lost, followed };
    const imps = importsOf(t), got = new Set();
    let all = false;
    const items = list.split(',').map((s) => s.trim()).filter(Boolean);
    // A list that takes in another (...SHARED, SHARED_IMPORTS) brings in what this file does not say: nothing is ruled out.
    if (items.some((s) => !/^[A-Z][\w$]*$/.test(s) || !imps.has(s))) all = true;
    for (const id of items.filter((s) => /^[A-Z][\w$]*$/.test(s))) {
      if (!imps.has(id)) continue;
      const via = followSpec(imps.get(id), importedName(imps, id) ?? 'default', ts, 0);
      // An import that cannot be followed rules nothing out, unless it is a package that is not here at all.
      if (via.lost) { lost.push({ why: via.lost, at: via.at }); if (!/ is not installed here$/.test(via.lost)) all = true; continue; }
      if (!via.framework) followed++;
      // A list of the component's parts brings in every one of them.
      const whole = groups.find((g) => g.import && g.import.name === (importedName(imps, id) ?? id) && (via.own || via.file) && resolve(root, g.import.file) === (via.own ?? via.file));
      if (whole) for (const p of whole.parts) got.add(markupOf.has(`${resolve(root, p.file)}\0${p.local}`) ? `${resolve(root, p.file)}\0${p.local}` : resolve(root, p.file));
      else if (via.file && markupOf.has(`${via.file}\0${via.exported}`)) got.add(`${via.file}\0${via.exported}`);
      else if (via.file && markupOf.has(via.file)) got.add(via.file);
      else if (via.name && /Module$/.test(via.name) && via.pkg) all = true;
      else if (via.own && /Module$|^[A-Z0-9_]+$/.test(id)) all = true;   // a module of the project's own, or a list it keeps
      else if (via.name) for (const [f, m] of markupOf) if (m.cls === (importedName(imps, id) ?? id) || squash(m.name) === squash(via.name)) got.add(f);
    }
    return { listed: all ? 'all' : got, lost, followed };
  };

  // What a use of one part says beside the component's name.
  const partOf = (held) => (held ? { part: held.part.name, ...(held.part.component ? { component: held.part.component } : {}) } : {});
  // The component a group is, by the name the caller gives its file.
  const nameOfGroup = (g) => Object.keys(definedIn ?? {}).find((n) => squash(n) === squash(g.name)) ?? g.name;
  // Each part that sits inside another part of the same component, in the same file.
  const withinParts = (markup, uses) => {
    const parts = uses.filter((u) => u.part || groups.some((g) => g.draws && squash(g.name) === squash(u.name)));
    if (parts.length < 2 || !parts.some((u) => u.part)) return;
    for (const u of parts) {
      const from = u.at + (u.open?.length ?? 0);
      if (/\/\s*$/.test(u.open ?? '')) continue;
      let deep = 1, end = markup.length;
      for (const m of markup.slice(from).matchAll(new RegExp(`<(/?)${u.local.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s/>])`, 'g'))) {
        if (m[1]) { if (!--deep) { end = from + m.index; break; } } else if (!/^<[^<]*?\/>/.test(markup.slice(from + m.index))) deep++;
      }
      if (deep) continue;   // never closed: nothing is said to be inside it
      for (const v of parts) if (v.part && v.at > u.at && v.at < end && squash(v.name) === squash(u.name)) v.within = true;
    }
  };

  // The tag as written, attributes and all, kept beside a use without being part of what it says (usage-makes.mjs).
  const written = (use, el) => Object.defineProperty(use, 'open', { value: el.open ?? null });

  // given: the file already read apart (built-from.mjs): { src: { syntax, markup, line, script }, also: [names its code
  // hands on or makes, which no tag of its markup writes] }. Then an Angular template in a file of its own is in src.
  function linksOf(file, text, given = null) {
    const abs = resolve(root, file), t = String(text ?? '');
    const parts = given ? {} : partsOf(abs, t);
    const src = given?.src ?? (parts.src ??= splitSource(abs, t, { read: io.read }));
    const uses = [], ownUses = [], unfollowed = [], covered = new Set();
    const reading = { followed: 0, lost: [], draws: false };
    const out = { uses, own: ownUses, unfollowed, covered, placed: [], reading };
    if (!src.syntax) return out;
    const locals = src.syntax === 'html' && !/\.[mc]?[jt]s$/i.test(abs) ? new Map() : localsOf(abs, src.script);
    // Nothing to follow: no import in the file and no selector or tag the system declares (a page of classes).
    if (!locals.size && !markupOf.size && !given && !/\bimport\b/.test(src.script)) return out;
    // An Angular component whose template is a file of its own: that file is read as itself, never twice.
    const ownTemplate = !given && src.syntax === 'angular' && /\.[mc]?[jt]s$/i.test(abs) && !/@Component\s*\(\s*\{[\s\S]*?\btemplate\s*:/.test(t);
    if (ownTemplate) reading.elsewhere = true;
    const els = [...(ownTemplate ? [] : (parts.els ??= elementsOf(src.markup, src.line, src.syntax))), ...(given?.also ?? []).map((tag) => ({ tag, attrs: new Set(), line: 1, value: true }))];
    reading.draws = els.length > 0;
    const ng = src.syntax === 'angular' || /\.html?$/i.test(abs) ? angularImports(abs, t) : { listed: null, lost: [], followed: 0 };
    const strange = new Set();   // custom tags of this file nothing followed so far leads to
    for (const el of els) {
      const tag = el.tag;
      // The system's markup: an Angular selector or a registered tag, matched by the element and its attributes.
      let hit = null, unlisted = null;
      for (const [f, m] of markupOf) {
        if (!m.selectors.some((s) => (!s.tag || s.tag === tag.toLowerCase()) && s.attrs.every((a) => el.attrs.has(a)))) continue;
        if (m.angular && ng.listed && ng.listed !== 'all' && !ng.listed.has(f)) { unlisted ??= m; continue; }
        hit = { f: m.file ?? f, m }; break;
      }
      // The system's selector in an Angular component one of whose imports could not be followed: that import may be the
      // one that brings it in, so the use is listed as not followed, never left out in silence.
      if (!hit && unlisted && ng.lost.length) { unfollowed.push({ local: tag, name: unlisted.name, line: el.line, at: el.at, why: ng.lost[0].why }); strange.add(tag); continue; }
      if (hit) { uses.push(written({ name: hit.m.name, file: hit.f, local: tag, line: el.line, at: el.at, via: hit.m.angular ? 'selector' : 'tag', ...(hit.m.angular ? {} : { tag: tag.toLowerCase() }), ...partOf(partAt(groups, shown(hit.f), hit.m.cls)) }, el)); covered.add(tag); continue; }
      // A name the file imports (as written, a namespace's member, or Vue's kebab-case of it).
      const [head, ...rest] = tag.split('.');
      let local = locals.has(head) ? head : null;
      if (!local && src.syntax === 'vue' && (tag.includes('-') || (/^[a-z]+$/.test(tag) && !BROWSERS_OWN.has(tag)))) local = [...locals.keys()].find((n) => squash(n) === squash(tag)) ?? null;
      if (!local) {
        // A component handed in from outside (`<props.icon>`, `<item.Icon>`): nothing to follow it to.
        if (rest.length && /^[a-z]/.test(head)) unfollowed.push({ local: tag, name: rest.at(-1), line: el.line, at: el.at, why: 'a component passed in from outside, never imported here' });
        if (tag.includes('-')) strange.add(tag);
        continue;
      }
      const l = locals.get(local);
      const as = l.as === '*' ? (rest[0] ?? 'default') : l.as;
      const via = followSpec(l.spec, as, l.from, 0);
      // A part written on its component (<Foldout.Item>), or by its own name, is a use of the component.
      const member = l.as === '*' ? rest[1] : rest[0], whole = via.name && via.file && groups.find((g) => !g.elements && (resolve(root, g.file) === via.file || (g.head && resolve(root, g.head.file) === via.file)) && (g.name === (via.exported ?? g.name) || squash(g.name) === squash(via.name)));
      const part = whole && member ? whole.parts.find((p) => p.name === member) : null, held = part ? { group: whole, part } : via.file ? partAt(groups, shown(via.file), via.exported ?? null) : null;
      // A part's use is the whole's, in the file the part is written in.
      const use = held && !held.part.element ? { ...via, name: nameOfGroup(held.group), file: held.part.file ? resolve(root, held.part.file) : via.file, exported: held.part.local ?? via.exported } : via;
      covered.add(tag);
      if (via.type) { reading.followed++; continue; }
      if (via.lost) reading.lost.push(via.at); else if (!via.framework) reading.followed++;
      if (via.name) uses.push(written({ name: use.name, file: use.file ?? null, local: tag, line: el.line, at: el.at, via: 'import', ...(via.pkg ? { pkg: via.pkg } : {}), ...(use.exported ? { exported: use.exported } : {}), ...(held?.part.element ? {} : partOf(held)), ...(given ? { as, value: !!el.value } : {}) }, el));
      else if (via.own || via.other) ownUses.push({ local: tag, line: el.line, at: el.at, from: via.other ?? relative(root, via.own).split(sep).join('/'), ...(given && via.own ? { file: via.own, as, value: !!el.value } : {}) });
      // From a package that is not here: whose component it is stays unsaid, but its name is no reason to call it the
      // system's. Another library's Button was counted as one, on every product with that library not installed.
      else { if (via.at?.cause !== 'package') covered.delete(tag); unfollowed.push({ local: tag, name: as === 'default' || as === '*' ? local : as, line: el.line, at: el.at, why: via.lost, ...(given ? { spec: l.spec } : {}) }); }
    }
    // Markup a script keeps in quotes ('<acme-switch>') is no element found above: its tags are noted, so the file is
    // never taken as read for want of them.
    if (src.syntax === 'html' && !els.length && /\.[mc]?[jt]s$/i.test(abs)) {
      const quoted = [...t.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g)].flatMap((m) => [...m[0].matchAll(/<([a-z][a-z0-9]*-[a-z0-9-]*)(?=[\s/>])/g)].map((x) => x[1]));
      const own = [...new Set(quoted)].filter((x) => drawsTag(x));
      if (own.length) reading.quoted = own;
      for (const x of quoted) if (!own.includes(x)) strange.add(x);
    }
    // Angular's imports list and a Web Component's imports bring in tags that name nothing they import, so they are
    // read where the file draws a tag nothing else explains.
    if (strange.size && ng.listed) { reading.lost.push(...ng.lost.map((l) => l.at)); reading.followed += ng.followed; }
    // In a page of React or Vue only an import that names nothing can: the others are followed by the name they import.
    if (strange.size && src.syntax !== 'angular') {
      const script = /\.[mc]?[jt]s$/i.test(abs) || src.syntax === 'html';
      const from = new Set([...src.script.matchAll(/\bimport\s+['"]([^'"]+)['"]/g), ...(script ? src.script.matchAll(/\bimport\s+[^'"()]+?\s+from\s+['"]([^'"]+)['"]/g) : [])].map((m) => m[1]).filter((s) => !/\.(?:css|scss|less|json|svg|png)(?:\?.*)?$/i.test(s)));
      for (const spec of from) { const r = resolveSpec(spec, abs); if (r.lost) reading.lost.push(r.at); else if (!r.framework) reading.followed++; }
    }
    withinParts(src.markup, uses);
    reading.followed += uses.filter((u) => u.via !== 'import').length;
    out.placed = els.filter((e) => !e.value).map((e) => e.tag);
    return out;
  }

  // The system's package as the project a file belongs to has it: the version installed, else the range it asks for.
  const instCache = new Map();
  const copies = Object.values(fetchedProductDirs(root)).map((d) => resolve(d));
  function installedOf(file) {
    const abs = resolve(root, file), d = projectOf(abs);
    if (instCache.has(d)) return instCache.get(d);
    let out = null;
    for (const p of pkgs.keys()) {
      // The engine's copy of a product sits inside the system's folder, whose own packages are not the product's.
      const found = installedDir(join(d, 'x'), p), home = copies.find((c) => d === c || d.startsWith(c + sep));
      const dir = found && (!home || found.startsWith(home + sep)) ? found : null;
      const want = readJson(join(d, 'package.json'));
      const range = want?.dependencies?.[p] ?? want?.devDependencies?.[p] ?? want?.peerDependencies?.[p];
      // What it asks for when that is no version: said beside the version a linked folder holds, which is not one it is held to.
      const i = range ? installOf(range, { dir: d, system: root }) : null, is = i && (!dir || ['path', 'workspace'].includes(i.kind)) ? { is: installShort(i).replace(/^./, (x) => x.toLowerCase()) } : {};
      if (dir) { const j = readJson(join(real(dir), 'package.json')); out = { package: p, version: j?.version ?? null, ...(!/[\\/]node_modules[\\/]/.test(real(dir)) ? { workspace: true } : {}), ...is }; break; }
      if (range) { out = { package: p, version: null, wants: range, ...is }; break; }
    }
    instCache.set(d, out);
    return out;
  }

  // Whether the system's own files declare this tag (a registered tag, an Angular element selector).
  function drawsTag(tag) { return [...markupOf.values()].some((m) => m.selectors.some((s) => s.tag === String(tag).toLowerCase() && !s.attrs.length)); }
  return { linksOf, installedOf, drawsTag, packages: [...pkgs.keys()] };
}

// One reading of a set of files' imports, each file read once when first asked: linksFor(…)(f) → f's links. For a
// caller whose files did not come from usage-map.mjs productFiles (which carries the same reading on each file).
export function linksFor(ROOT, cfg = {}, opts = {}) {
  let linker = null;
  const seen = new Map();
  return (f) => {
    if (!f?.file) return null;
    if (f.links !== undefined) return f.links;
    if (!seen.has(f.file)) { try { seen.set(f.file, (linker ??= importLinker(ROOT, cfg, opts)).linksOf(f.file, f.text)); } catch { seen.set(f.file, null); } }
    return seen.get(f.file);
  };
}
