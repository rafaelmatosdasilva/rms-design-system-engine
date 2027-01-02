// component-source.mjs - read a DS component's code: which file it lives in, its props, slots and
// the other DS components it uses.
//
// These readers used to live inside the gates (props in component-prop-check.mjs, nesting in
// component-composition-check.mjs), each with its own copy of the file walk and the file finder.
// The gates and the code capture now share them, so both read code the same way.
//
// Readings, best source first (component-api.mjs merges them):
//   • the project's own TypeScript compiler, when it is installed (never added as a dependency)
//   • text patterns (this file), the reading every gate has always used
//   • files generated from the code - Custom Elements Manifest, react-docgen or vue-docgen JSON: what
//     the code does not say, and the whole of a component whose code is not here. Figma Code Connect
//     files give the pairing only
//
// Pure except for the file reads; no network, no browser.

import { namedValues as wordsBehind } from './named-values.mjs';
import { publicFiles } from './library-entry.mjs';
import { shadcnConfig, componentName, cvaProps, radixStateProps, slotOf, slotsOf } from './shadcn.mjs';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { codeRoots, ofAProduct } from './code-roots.mjs';
import { join, extname, basename, dirname, resolve, relative } from 'node:path';
import { ENGINE_DIRS } from './names.mjs';
import { madeIn } from './made-pages.mjs';
import { createPairing } from './component-pairing.mjs';
import { codeHolds } from './prop-holds.mjs';
import { memberKinds, noteOpen, openOf } from './open-lists.mjs';
import { markValues, retirementIn, withoutValueMarks } from './retired-props.mjs';
import { ancestors, classKind, classComponentApi, classRootClass, classPropComments, pastDecorators, registeredTag } from './class-components.mjs';
import { asWritten, typesBeside } from './published-class.mjs';
import { isTestFile, isTestFolder, isStoryFile } from './test-files.mjs';
import { besidesOf, declaredGroups, onlyPart } from './part-groups.mjs';

export const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Files ─────────────────────────────────────────────────────────────────────
export const SKIP_DIR = new Set(['node_modules', 'dist', 'build', '.git', '.next', 'coverage', ...ENGINE_DIRS]);
export const CODE_EXT = new Set(['.vue', '.tsx', '.jsx', '.ts', '.js', '.svelte']);

// A script past 1 MB is made by a tool (a bundle, an archive of rules), never written as a component: a product with
// 287 of them filled the memory of a run that kept each file it read.
const LONGEST = 1024 * 1024;
const tooLong = (f) => { if (!/\.[jt]s$/.test(f)) return false; try { return statSync(f).size > LONGEST; } catch { return false; } };
function walk(dir, out, own = new Set()) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  const made = madeIn(dir, entries);
  for (const e of entries) {
    if ((e.name.startsWith('.') && e.name !== '.') || made.has(e.name)) continue;
    const p = join(dir, e.name);
    if (own.has(p)) continue;
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name) && !isTestFolder(e.name)) walk(p, out, own); }
    else if (CODE_EXT.has(extname(e.name)) && !tooLong(p) && !isTestFile(p) && !isStoryFile(p) && !/\.figma\.[jt]sx?$/.test(e.name)) out.push(p);
  }
}

// What the engine writes beside the code, never read back as the team's code: the contracts' folder (contracts.out) and
// the Figma props' TypeScript (contracts.propTypesOut). Read as code, a system built from Figma alone took its own
// figma-props.d.ts for its components on the next run, and its contracts changed with nothing changed (test/same-run-twice).
function engineWritten(ROOT, cfg = {}) {
  const cc = cfg.contracts ?? {};
  return new Set([resolve(ROOT, cc.out ?? 'contracts'), ...(cc.propTypesOut ? [resolve(ROOT, cc.propTypesOut)] : [])]);
}

// A published package often holds a component twice: the script its types stand beside (tile/tile.js, tile/tile.d.ts),
// and a bundle for a page with no build (cdn/tile/tile.js). The one with types is the component, the other a copy of it.
function withoutCopies(files) {
  const js = files.filter((f) => /\.m?js$/.test(f));
  const key = (f) => f.split(/[\\/]/).slice(-2).join('/'), typed = new Set(js.filter((f) => typesBeside(f)));
  if (!typed.size) return files;
  const kept = new Set([...typed].map(key));
  return files.filter((f) => !/\.m?js$/.test(f) || typed.has(f) || !kept.has(key(f)));
}

// Component source files: ds-config.json → componentSrcDirs (default src, components, app, lib,
// packages), else the whole repo. Tests, stories and Code Connect files are not components.
// own: only the system's own folder, never the products and prototypes beside it or fetched (they are code roots too, and
// a product's copy of a component would stand in for the system's own of the same name).
export function componentSourceFiles(ROOT, cfg = {}, { own: ownOnly = false } = {}) {
  const out = [], own = engineWritten(ROOT, cfg);
  for (const d of (cfg.componentSrcDirs ?? ['src', 'components', 'app', 'lib', 'packages']).map((x) => join(ROOT, x))) if (existsSync(d)) walk(d, out, own);
  // A folder of the list that holds only a product's (packages/gallery) says nothing of where the system's own are.
  const product = ofAProduct(ROOT, cfg);
  if (out.every(product)) { const all = []; walk(ROOT, all, own); const had = new Set(out); out.push(...all.filter((f) => !had.has(f))); }
  if (ownOnly) return withoutCopies(out.filter((f) => !product(f)));
  for (const root of codeRoots(ROOT, cfg).slice(1)) walk(root, out, own);   // sibling folders the config names
  return withoutCopies(out);
}

// The class a component file gives its first element: a Vue or Svelte file's first element in its template (its static
// class, else the first string of a bound :class), a React file's first className. null when it carries none.
export function rootClassOf(file, text) {
  const ext = extname(file).toLowerCase();
  const t = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '');
  let attrs = null;
  if (ext === '.vue' || ext === '.svelte') {
    const tpl = ext === '.vue' ? (/<template[^>]*>([\s\S]*)<\/template>/.exec(t)?.[1] ?? '') : t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
    attrs = /<[a-z][\w-]*\b([^>]*)>/.exec(tpl)?.[1] ?? null;
    if (attrs == null) return null;
    const value = (re) => { const m = re.exec(attrs); return m ? m[1] ?? m[2] : null; };
    const own = value(/(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)')/);
    const bound = value(/(?:^|\s)(?::|v-bind:)class\s*=\s*(?:"([^"]*)"|'([^']*)')/);
    const first = (own ?? '').split(/\s+/).find(Boolean) ?? (bound ? /['"`]([A-Za-z_-][\w-]*)/.exec(bound.replace(/\{[^}]*\}/g, ' '))?.[1] : null);
    return first && /^-?[A-Za-z_][\w-]*$/.test(first) ? first : null;
  }
  // A component written as a class (Lit, Angular): its host class or its template's first element's.
  if (classKind(file, text)) return classRootClass(file, text);
  if (ext === '.jsx' || ext === '.tsx' || (ext === '.js' && reactFile(file, t))) {   // React's own, in .js files too
    // A shadcn/ui component says what it is in data-slot (<ButtonPrimitive data-slot="button">) and styles itself with
    // Tailwind's utilities, so its first class is a utility (inline-flex) and never its name. Its slot is its class.
    // A file holds a family (autocomplete.tsx: its input, popup, list…), each slot the family's name with the part's:
    // the family's own name is the root, whether or not one element carries it alone, so its first slot
    // (autocomplete-input) is never taken for it and every other slot read as misnamed.
    const slot = slotOf(t);
    if (slot) {
      const stem = basename(file).replace(/\.[^.]+$/, '');
      const slots = slotsOf(t);
      return slots.includes(stem) || slots.some((s) => s.startsWith(`${stem}-`)) ? stem : slot;
    }
    const OLD = /\bclassName\s*=\s*(?:["']([^"']+)["']|\{\s*["'`]([^"'`$]+)["'`]\s*\})/;
    // A template string, up to its first interpolation, is the component's class where it names the component or
    // carries its own modifier (className={`aw-tile aw-tile--${tone}`}): else it is a utility (Tailwind's
    // inline-flex), and the class is read as before, from the first className written whole.
    const tpl = /\bclassName\s*=\s*\{\s*`([^`$]+)\$\{/.exec(t)?.[1];
    const own = tpl?.split(/\s+/).find(Boolean), sq = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const named = own && (sq(own) === sq(basename(file).replace(/\.[^.]+$/, '')) || tpl.split(/\s+/).some((x) => x.startsWith(own + '--') || x.startsWith(own + '__')));
    const before = named ? t.indexOf(tpl) : -1, whole = OLD.exec(t);
    let first = named && (!whole || before < whole.index + whole[0].length) ? own : String(whole?.slice(1).find(Boolean) ?? '').split(/\s+/).find(Boolean);
    return first && /^-?[A-Za-z_][\w-]*$/.test(first) ? first : null;
  }
  return null;
}

// Whether a Figma capture here names any component: what the code is being paired with (codeComponents).
function figmaNamesComponents(ROOT, cfg = {}) {
  try {
    const snap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8'));
    return Object.keys(snap).some((n) => !n.startsWith('_'));
  } catch { return false; }
}

// The components the code has: each component file (a Vue or Svelte file, or a React file named in PascalCase) whose
// first element carries a class of its own, named by its file. In a project that keeps them in a components folder,
// only those; else every one but the app's own pages, views, layouts and routes. → [{ name, file, cls }]
//
// Both of those are how a file is paired with a Figma component: the class is what finds its CSS, and a library that
// keeps its components in one folder keeps them all there. Where Figma has named nothing, there is nothing to pair,
// and both read as a system with no components: a React library that styles itself with CSS modules, styled
// components or clsx carries no class on any file (4 of 160 files on a published one), and a components folder deep
// inside it holds an inner corner rather than the library (21 of 160, 1 of them with a class, so the page listed one
// internal slot and nothing else). With no capture the list is the code's own: a file counts when it carries a class
// or declares the component its own name (declaredNames), and the whole library is read, not one folder of it.
// What a product makes for itself is not the system's, whether its code sits beside it or was fetched: the list of a
// system with eight products came out as 194 components of its own and some 800 of theirs.
export function codeComponents(ROOT, cfg = {}, read = textReader(), { own = false } = {}) {
  const rel = (f) => f.slice(ROOT.length + 1).replace(/\\/g, '/');
  const paired = figmaNamesComponents(ROOT, cfg);
  // A shadcn/ui system names its files in kebab case (dropdown-menu.tsx) in the folder components.json calls ui, each
  // exporting the component its name says (DropdownMenu): read by that name (shadcn.mjs).
  const ui = shadcnConfig(ROOT)?.uiDir;
  const inUi = (f) => !!ui && rel(f).startsWith(ui.replace(/^\.\//, '').replace(/\/$/, '') + '/') && /\.(jsx|tsx)$/i.test(f);
  // A Lit or an Angular component is a class in a script file of any name (button.component.ts, acme-button.ts).
  const isClass = (f) => /\.(ts|js|mts|mjs)$/i.test(f) && !/\.d\.[mc]?[jt]s$/i.test(f) && !!classKind(f, read(f));
  // What the library's own entry exports (library-entry.mjs): a component of it whose class is put together while it
  // runs counts by the name it declares, Figma or none, and an example that wears a class is still an example.
  const published = publicFiles(ROOT, read), example = (f) => published.size > 0 && !published.has(f) && rel(f).split('/').slice(0, -1).some((d) => /^(examples?|demos?)$/i.test(d));
  // One kept in its folder's index file (components/Tile/index.tsx) is named by the folder.
  const ownFolder = (f) => (published.has(f) && /^index\.(jsx|tsx)$/.test(basename(f)) ? basename(dirname(f)) : null);
  const exported = (f, name) => new RegExp(`\\bexport\\s+(?:default\\s+)?(?:const|function|class)\\s+${name}\\b|\\bexport\\s+default\\s+${name}\\b|\\bexport\\s*\\{[^}]*\\b${name}\\b`).test(read(f));
  const product = ofAProduct(ROOT, cfg);
  // One made without markup, in a plain script (React.createElement in Content.ts): a component where the entry exports it.
  const made = (f) => /\.[mc]?[jt]s$/i.test(f) && published.has(f) && /^[A-Z]\w*\.[a-z]+$/.test(basename(f)) && /\bcreateElement\s*\(/.test(read(f)) && exported(f, basename(f).replace(/\.[^.]+$/, ''));
  const all = componentSourceFiles(ROOT, cfg, { own }).filter((f) => !product(f)).filter((f) => made(f) || (/^[A-Z]\w*$/.test(ownFolder(f) ?? '') && exported(f, ownFolder(f))) || /\.(vue|svelte)$/i.test(f) || (/^[A-Z]/.test(basename(f)) && reactFile(f, /\.js$/i.test(f) ? read(f) : '')) || inUi(f) || isClass(f));
  const inFolder = all.filter((f) => rel(f).split('/').slice(0, -1).some((d) => /^components?$/i.test(d)));
  // A component of that very name in a folder of its own (layout/layout.ts, page/page.ts) is one, never a page of an app.
  const named = (f) => norm(basename(dirname(f))) === norm(basename(f).replace(/\.[^.]+$/, '').replace(/\.component$/, '')) && !!classKind(f, read(f));
  const library = all.filter((f) => (named(f) || !rel(f).split('/').slice(0, -1).some((d) => /^(views?|pages?|layouts?|screens?|routes?|router)$/i.test(d))) && !/^App\.|^app(?:\.component)?\.m?ts$/.test(basename(f)));
  const files = paired && inFolder.length ? inFolder : library;
  const out = [], seen = new Set();
  // An old version kept beside the one that took its place (a folder named for it: TileDeprecated/Tile.tsx) is not the
  // component of that name, whichever of the two the reading below can name.
  const old = (f) => /(?:^|\/)[^/]*deprecated[^/]*\//i.test(rel(f)), live = new Set(files.filter((f) => !old(f)).map((f) => basename(f)));
  // A class others stand on, defined as no element itself (AcmeElement, which every component extends), is no component,
  // nor is an abstract one.
  const extended = new Set(files.filter(isClass).flatMap((f) => [...asWritten(f, read(f)).matchAll(/\bclass\s+[A-Z][\w$]*[^{]*?\bextends\s+([A-Z][\w$]*)/g)].map((m) => m[1])));
  const tagsRead = new Map();   // each file's element, read once: a compiled file holds its styles too, and is slow to read
  const tagIn = (f) => { if (!tagsRead.has(f)) tagsRead.set(f, classComponentApi(f, read(f))?.tag ?? registeredTag(resolve(ROOT, f), basename(f).replace(/\.[^.]+$/, ''))); return tagsRead.get(f); };
  const isBase = (f) => classKind(f, read(f)) !== 'angular' && !tagIn(f) && !/@\w*[eE]lement\s*\(|\.define\s*\(/.test(read(f)) && (/\babstract\s+class\b/.test(read(f)) || [...asWritten(f, read(f)).matchAll(/\bclass\s+([A-Z][\w$]*)/g)].some((m) => extended.has(m[1])));
  // A Vue or a Svelte file is a component whatever it draws first: a field that hands its look to another one
  // (<component :is="base">) has no class of its own, and a system lost its text field, its password and its dialog.
  const single = (f) => (/\.vue$/i.test(f) ? /<template[\s>]|\brender\s*\(/i.test(read(f)) : /\.svelte$/i.test(f));
  const tags = new Map();
  for (const f of files.sort()) {
    if (old(f) && live.has(basename(f))) continue;
    // An index that only hands its folder's component on: the component is the file it comes from, whatever that is called.
    const made = ownFolder(f) && onlyHandsOn(read(f)) ? componentImported(ownFolder(f), read(f), f)?.file ?? f : f;
    if (made !== f && files.includes(made)) continue;
    const cls = rootClassOf(made, read(made));
    const kind = isClass(f) ? classKind(f, read(f)) : null;
    let name = inUi(f) && /^[a-z]/.test(basename(f)) ? componentName(f) : (ownFolder(f) ?? basename(f).replace(/\.[^.]+$/, '')).replace(/\.component$/, (m) => (kind ? '' : m));
    if (example(f) || (!cls && !kind && !(published.has(f) && /^\w+$/.test(name) && exported(f, name)) && (paired || (!single(f) && !declaredNames(read(f)).includes(name))))) continue;
    if (kind && isBase(f)) continue;
    // Two web components whose files have one name (tile/tile.js in two packages) are two, told apart by their elements:
    // the second goes by its own.
    if (kind && kind !== 'angular' && seen.has(name)) { const tag = tagIn(f); if (tag && tag !== tags.get(name) && !seen.has(tag)) name = tag; }
    if (name === 'index' || seen.has(name)) { const first = out.find((k) => k.name === name); if (first) { Object.defineProperty(first, 'twins', { value: [...(first.twins ?? []), rel(f)], configurable: true }); Object.defineProperty(first, 'twin', { value: rel(f), configurable: true }); } continue; }   // two files of one name: neither says which
    if (kind && kind !== 'angular') tags.set(name, tagIn(f));
    if (reactFile(made, read(made)) && rendersNothingOfItsOwn(read(made))) continue;
    seen.add(name);
    out.push({ name, file: rel(made), cls });
  }
  return withGroups(out, declaredGroups(ROOT, cfg, { read }));
}

// The list with every component made of named parts on it once, by its outer name (part-groups.mjs): group says the
// name draws nothing alone. A part whose file is named for the part alone (foldout/Item.tsx) is told by its group,
// since "Item" says of what to nobody.
function withGroups(list, groups) {
  const bare = new Set(groups.filter((g) => !g.elements).flatMap((g) => g.parts.filter((p) => p.file && norm(basename(p.file).replace(/\.[^.]+$/, '')) === norm(p.name) && norm(p.name) !== norm(g.name)).map((p) => p.file)));
  const out = list.filter((k) => !bare.has(k.file) || groups.some((g) => g.name === k.name));
  for (const g of groups) {
    const had = out.find((k) => k.name === g.name || k.file === g.file && norm(k.name) === norm(g.name));
    // One that draws shares its file with its parts: which text is its own goes with it, kept out of every copy and count.
    if (g.draws) { const own = had && besidesOf(g, had.file); if (own) Object.defineProperty(had, 'besides', { value: own }); continue; }
    if (had) had.group = true; else out.push({ name: g.name, file: g.file, cls: null, group: true });
  }
  return out;
}

// Files of one name in different folders (buttons/Primary, tabs/Primary) are each a component, and a page can use every
// one: each is told apart by as many of its folders as that takes (ButtonsPrimary, TabsPrimary), the first one too, since
// "Primary" alone says neither. For an agent, who chooses by name; a list paired with Figma keeps its own names.
// → [{ name, file, cls, shared? }]
export function apartByFolder(found) {
  const words = (x) => x.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  const taken = new Set(found.filter((k) => !k.twins).map((k) => k.name.toLowerCase())), out = [];
  for (const k of found) {
    // A folder's index file hands on the component beside it (Tile/index.tsx, Tile/Tile.tsx): one, never two.
    const files = [k.file, ...(k.twins ?? [])].filter((f, i, all) => !all.some((o, j) => j !== i && dirname(o) === dirname(f) && (/^index\./.test(basename(f)) || (j < i && !/^index\./.test(basename(o))))));
    if (files.length < 2) { out.push(k); taken.add(k.name.toLowerCase()); continue; }
    const dirs = (f) => f.split('/').slice(0, -1).filter((d) => !/^(src|lib|components?|library)$/i.test(d));
    const named = (f, n) => { const d = dirs(f); if (words(d.at(-1) ?? '').toLowerCase() === k.name.toLowerCase()) d.pop(); return words(d.slice(-n).join('/')) + k.name; };
    const names = new Map();
    const free = (name) => !taken.has(name.toLowerCase()) && ![...names.values()].some((x) => x.toLowerCase() === name.toLowerCase());
    // The one with the fewest folders first: where a longer path ends in the same folder, the longer one says more.
    for (const f of [...files].sort((a, b) => dirs(a).length - dirs(b).length)) for (let n = 1; ; n++) {
      const name = named(f, n), last = n >= dirs(f).length;
      if (free(name) && (last || files.every((o) => o === f || named(o, n).toLowerCase() !== name.toLowerCase()))) { names.set(f, name); break; }
      if (last) { for (let i = 2; ; i++) if (free(name + i)) { names.set(f, name + i); break; } break; }
    }
    for (const f of files) { const name = names.get(f); taken.add(name.toLowerCase()); out.push({ name, file: f, cls: f === k.file ? k.cls : null, shared: true }); }
  }
  return out;
}

// The components only the code has, beside Figma's: those whose file no Figma component is read from, named as the
// project declares it (componentFiles), else by its file when that name is not ambiguous (two Primary.vue in two folders
// are named by nobody: declare them). found: codeComponents' list · fileOf(figmaName) → its file. → [{ name, file }]
export function codeOnlyComponents(ROOT, cfg = {}, { found = [], figmaNames = [], fileOf = () => null } = {}) {
  const figmaFiles = new Set(figmaNames.map((n) => fileOf(n)).filter(Boolean)), taken = new Set(figmaNames.map((n) => n.toLowerCase()));
  const out = [], files = new Set();
  for (const [name, f] of Object.entries(cfg.componentFiles ?? {})) {
    const file = String(f).replace(/\\/g, '/');
    if (taken.has(name.toLowerCase()) || figmaFiles.has(file) || files.has(file) || !existsSync(resolve(ROOT, file))) continue;
    out.push({ name, file }); files.add(file);
  }
  const base = new Map();
  for (const k of found) base.set(k.name.toLowerCase(), (base.get(k.name.toLowerCase()) ?? 0) + 1);
  for (const k of found) if (base.get(k.name.toLowerCase()) === 1 && !figmaFiles.has(k.file) && !files.has(k.file) && !taken.has(k.name.toLowerCase())) { out.push({ name: k.name, file: k.file }); files.add(k.file); }
  return out;
}

// A React file that draws nothing of its own is not a component: a context, a provider, a feature-flag holder, a
// media-query helper. What it renders is only a context's Provider, a Fragment, its children or nothing at all: no
// element of the page (a lowercase tag) and no other component. Found on a public system, where five such files had
// a page each and a picture of nothing. A file with no JSX that creates a context is one too.
export function rendersNothingOfItsOwn(text = '') {
  const src = String(text).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  // A type written on a name (FC<BannerProps>, forwardRef<HTMLDivElement>) is no tag.
  const tags = [...src.matchAll(/(?<![\w$])<([A-Za-z][\w.]*)[\s/>]/g)].map((m) => m[1]).filter((t) => !/^(string|number|boolean|any|unknown|never|void|T|P|K|V|Props)$/.test(t));
  const own = tags.filter((t) => !/\.Provider$|\.Consumer$|^(React\.)?Fragment$/.test(t));
  if (own.length || /\b(?:children|render)\s*\(/.test(src)) return false;   // one that calls what it is given draws with it
  if (tags.length) return true;
  if (/<>/.test(src)) return !/<>\s*(?!\{\s*children\s*\}\s*<\/>)[^\s]/.test(src);
  return /\bcreateContext\s*\(/.test(src) || /\buse[A-Z]\w*\s*\(/.test(src) && !/\bcreateElement\s*\(/.test(src);
}

// A cached text reader (one read per file per run).
// Whether a file is a React component's: a .jsx or .tsx file, or a .js file that returns JSX and is no class
// component (Lit's or Angular's). A system that writes its React in .js files was read as having none, so nothing of
// it was drawn, measured or documented: the file's own text says what it is, never its extension alone.
const JSX_IN_JS = /(?:\breturn|=>)\s*\(?\s*<(?:[A-Za-z][\w.]*|>)[\s>/]/;
export const reactFile = (f, text = '') => /\.(jsx|tsx)$/i.test(f) || (/\.js$/i.test(f) && !/\.(config|d)\.js$/i.test(f) && !isTestFile(f, { text }) && !isStoryFile(f, { text }) && JSX_IN_JS.test(String(text)) && !classKind(f, String(text)));

export function textReader() {
  const cache = new Map();
  return (f) => { if (!cache.has(f)) { try { cache.set(f, readFileSync(f, 'utf8')); } catch { cache.set(f, ''); } } return cache.get(f); };
}

// Whether a file only hands on what others make (an index: export { default as Panel } from './Panel.vue'): imports and
// exports and nothing of its own. It names every component of its folder and is never one's own file.
export function onlyHandsOn(text) {
  const t = String(text ?? '').replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
  if (!/\b(?:from|import)\s*['"]/.test(t)) return false;
  return !t.replace(/\b(?:import|export)\b(?:\s+type\b)?[\w$\s{},*]*?\bfrom\s*(['"])[^'"\n]*\1(?:\s*(?:with|assert)\s*\{[^}]*\})?|\bimport\s*(['"])[^'"\n]*\2|\bexport\s+(?:type\s+)?\{[^}]*\}|\bexport\s+default\s+[A-Za-z_$][\w$]*\s*(?=;|\n|$)|^\s*(['"])use \w+\3/gm, '').replace(/[\s;]+/g, '');
}

// ── Which file is component X ─────────────────────────────────────────────────
export function declaredNames(text) {
  const out = [];
  for (const m of text.matchAll(/\bname\s*:\s*['"`]([A-Za-z0-9_-]+)['"`]/g)) out.push(m[1]);          // Vue options / defineOptions
  for (const m of text.matchAll(/(?:function|class)\s+([A-Z][\w$]*)/g)) out.push(m[1]);                // React fn/class
  for (const m of text.matchAll(/(?:const|let|var)\s+([A-Z][\w$]*)(?:\s*:\s*[^=;(){}]+)?\s*=\s*(?:styled|React|forwardRef|memo|\()/g)) out.push(m[1]);
  return out;
}

// 1) explicit componentFiles map  2) declared by a standard file (Storybook, docgen, Custom Elements Manifest, Code
// Connect - `declared`)  3) the shared pairing (component-pairing.mjs: the file's name, the name it declares, its root
// class, its folder and file, the only file with its selector, or two weaker signs that agree). Returns { file, how }:
// file null when nothing pairs, or only a proposal does (how says which file, to confirm or pin), or it is ambiguous.
// `pairing` is the caller's pairing; without one, one is read for the caller's file list, once.
const PAIRINGS = new WeakMap();   // the caller's file list → { pairing, inFiles }
export function resolveComponentFile(name, { ROOT, cfg = {}, files, read, classFor, declared = {}, pairing = null }) {
  const map = cfg.componentFiles ?? {};
  const pinned = [map[name] ?? []].flat().find((p) => typeof p === 'string' && p);
  if (pinned) {
    const p = join(ROOT, pinned);
    return existsSync(p) ? { file: p, how: 'componentFiles' } : { file: null, how: 'componentFiles(missing)' };
  }
  const d = declared[name];
  if (d?.file && existsSync(d.file)) return { file: d.file, how: d.how };
  let entry = files ? PAIRINGS.get(files) : null;
  if (!entry || (pairing && entry.pairing !== pairing)) {
    const pr = pairing ?? createPairing({ ROOT, cfg, files: [...componentSourceFiles(ROOT, cfg), ...(files ?? [])], read: read ?? textReader() });
    entry = { pairing: pr, inFiles: files ? new Set(files.map((f) => resolve(f))) : null };
    if (files) PAIRINGS.set(files, entry);
  }
  const p = entry.pairing.pairOf(name, classFor ? classFor(name) : undefined);
  if (!p.file) return { file: null, how: p.how };
  // A caller that reads only some of the files (the Vue ones) gets the pair only when it is one of them.
  if (entry.inFiles && !entry.inFiles.has(resolve(p.file))) return { file: null, how: `paired with ${relative(ROOT, p.file).replace(/\\/g, '/')}, not among the files read here` };
  return { file: p.file, how: p.how };
}

// ── Props (text patterns) ─────────────────────────────────────────────────────
// Union of everything found; over-collecting a few names is fine (only unmatched Figma
// properties fail, and extra code props are advisory).
// The text with its comments blanked and the brackets and commas inside its strings blanked, every character kept in
// place: a comment before a key (/* why */ name: String) or a '}' in a default no longer hides a key or ends an object.
export function maskCode(text) {
  const t = String(text), out = t.split('');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i], nx = t[i + 1];
    if (ch === '/' && nx === '*') { const end = t.indexOf('*/', i + 2); const stop = end < 0 ? t.length : end + 2; for (let j = i; j < stop; j++) if (t[j] !== '\n') out[j] = ' '; i = stop - 1; }
    else if (ch === '/' && nx === '/' && t[i - 1] !== ':') { let j = i; for (; j < t.length && t[j] !== '\n'; j++) out[j] = ' '; i = j - 1; }
    else if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      for (; j < t.length && t[j] !== ch; j++) { if (t[j] === '\\') { j++; continue; } if (ch !== '`' && t[j] === '\n') break; if ('{}[](),'.includes(t[j])) out[j] = ' '; }
      i = j;
    }
  }
  return out.join('');
}

// The keys of the object literal whose { is at `open`, at its own level only (nested objects skipped).
export function topKeys(text, open) {
  text = maskCode(text);
  const keys = [];
  let depth = 0, start = open + 1;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') { depth--; if (depth === 0) { const k = /^\s*['"`]?([A-Za-z_$][\w$]*)['"`]?\s*:/.exec(text.slice(start, i)); if (k) keys.push(k[1]); break; } }
    else if (ch === ',' && depth === 1) { const k = /^\s*['"`]?([A-Za-z_$][\w$]*)['"`]?\s*:/.exec(text.slice(start, i)); if (k) keys.push(k[1]); start = i + 1; }
  }
  return keys;
}
function idsFromDestructure(block) {
  const out = [];
  // The terminator is looked at, not consumed: `{ a, b }` must leave the comma before b for b's own match.
  for (const m of block.matchAll(/(?:^|[,{])\s*([A-Za-z_$][\w$]*)\s*(?=:|=|,|\}|$)/g)) {
    if (m[1] && m[1] !== 'props') out.push(m[1]);
  }
  return out;
}
// The members of a TypeScript type's body, each as it starts a line or follows a separator: never a word of its comments
// ("Size of the chip: s or m") nor a parameter of a function type (onPick?: (id: string) => void).
// A member of a type nested in another (onPick?: (item: { id: string; label: string }) => void) is never one of its own:
// everything inside a bracket of the body is blanked before the members are read.
function typeMembers(body) {
  let depth = 0;
  const own = [...String(body).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ')].map((c) => {
    if ('{[('.includes(c)) return depth++ ? ' ' : c;
    if ('}])'.includes(c)) return --depth ? ' ' : c;
    return depth && c !== '\n' ? ' ' : c;
  }).join('');
  return [...own.matchAll(/(?:^|[;,\n])\s*(?:readonly\s+)?['"]?([A-Za-z_$][\w$]*)['"]?\s*\??\s*[:(]/g)].map((m) => m[1]);
}
// What lies between the { at `open` and the } that closes it, read on the masked text so a brace in a string or a
// comment neither opens nor closes it. The original text is returned, every offset the same.
function bracedBody(text, masked, open) {
  let depth = 0;
  for (let i = open; i < masked.length; i++) {
    if (masked[i] === '{') depth++;
    else if (masked[i] === '}' && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}
export function extractVue(text) {
  const names = new Set();
  // Every call is found in the masked text, so code written inside a string ("use it as defineProps({ … })") or a
  // comment is never read as the component's own.
  const masked = maskCode(text);
  // defineProps<{ ... }>()
  for (const m of masked.matchAll(/defineProps\s*<\s*\{/g)) for (const p of typeMembers(bracedBody(text, masked, m.index + m[0].length - 1))) names.add(p);
  // defineProps<Props>(), its type written in the same file
  for (const m of masked.matchAll(/defineProps\s*<\s*([A-Za-z_$][\w$]*)\s*>/g)) {
    const d = new RegExp(`(?:interface|type)\\s+${esc(m[1])}\\b[^{;]*\\{`).exec(masked);
    if (d) for (const p of typeMembers(bracedBody(text, masked, d.index + d[0].length - 1))) names.add(p);
  }
  // defineProps({ ... })  and options  props: { ... }: the object's own keys, not the keys inside a prop's options
  // ({ value: { type: String, required: true } } is the prop value alone)
  for (const m of masked.matchAll(/(?:defineProps\s*\(|[^.\w]props\s*:)\s*\{/g)) for (const k of topKeys(text, m.index + m[0].length - 1)) names.add(k);
  // defineProps([ 'a', 'b' ])  and options  props: [ 'a', 'b' ]
  for (const m of masked.matchAll(/(?:defineProps\s*\(|[^.\w]props\s*:)\s*\[([\s\S]*?)\]/g))
    for (const p of m[1].matchAll(/['"`]([A-Za-z_$][\w$]*)['"`]/g)) names.add(p[1]);
  return names;
}
// React's propTypes, each prop with what is written for it: its own alone, never the fields of an object one of them takes
// (action: PropTypes.shape({ text, kind })), which read as props of the component. → Map(name -> the text of its type)
export function propTypesOf(text) {
  const out = new Map(), masked = maskCode(text);
  for (const m of masked.matchAll(/\.propTypes\s*=\s*\{/g)) {
    let depth = 1, from = m.index + m[0].length;
    const put = (to) => { const at = /^\s*(['"]?)([A-Za-z_$][\w$-]*)\1\s*:/.exec(text.slice(from, to).replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g, ' ')); if (at) out.set(at[2], text.slice(from, to)); from = to + 1; };
    for (let i = from; i < masked.length && depth; i++) {
      if (/[{([]/.test(masked[i])) depth++;
      else if (/[})\]]/.test(masked[i])) { if (!--depth) put(i); }
      else if (masked[i] === ',' && depth === 1) put(i);
    }
  }
  return out;
}
export function extractReact(text) {
  const names = new Set();
  // interface XProps { ... }  /  type XProps = { ... }: up to the brace that closes it, not the first one inside it
  const masked = maskCode(text);
  for (const m of masked.matchAll(/(?:interface|type)\s+\w*Props\b[^{;]*\{/g)) for (const p of typeMembers(bracedBody(text, masked, m.index + m[0].length - 1))) names.add(p);
  // destructured function params: function C({ a, b }  /  const C = ({ a, b }
  for (const m of text.matchAll(/(?:function\s+[A-Z][\w$]*|(?:const|let|var)\s+[A-Z][\w$]*\s*=)\s*(?:function\s*)?\(\s*\{([\s\S]*?)\}/g))
    for (const id of idsFromDestructure(m[1])) names.add(id);
  // C.propTypes = { a: ..., b: ... }
  for (const p of propTypesOf(text).keys()) if (!p.includes('-')) names.add(p);
  return names;
}
export function extractSvelte(text) {
  const names = new Set();
  // Svelte 3 and 4: each prop is an exported let.
  for (const m of text.matchAll(/export\s+let\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  // Svelte 5: the props are what $props() is taken apart into (let { size = 'm', disabled } = $props()), each name a
  // prop but the content it renders (children, a snippet) and the rest it passes on (...rest).
  for (const m of text.matchAll(/let\s*\{([\s\S]*?)\}\s*(?::[^=]*)?=\s*\$props\s*\(/g)) {
    for (const part of m[1].replace(/\{[^{}]*\}|\[[^[\]]*\]|\([^()]*\)/g, '').split(',')) {
      const n = /^\s*([A-Za-z_$][\w$]*)/.exec(part)?.[1];
      if (n && !/^\s*\.\.\./.test(part) && n !== 'children') names.add(n);
    }
  }
  return names;
}
const PROP_EXTRACTORS = {
  '.vue': extractVue,
  '.svelte': extractSvelte,
  '.tsx': extractReact, '.jsx': extractReact, '.ts': extractReact, '.js': extractReact,
};
export function extractProps(file, text) {
  if (classKind(file, text)) return new Set(Object.keys(classComponentApi(file, text).props));
  const fn = PROP_EXTRACTORS[extname(file)];
  const found = fn ? fn(text) : new Set();
  for (const word of ['if', 'for', 'while', 'switch', 'return', 'catch', 'function']) found.delete(word);   // code, read where a list of props was
  return found;
}

const _LIT = `(['"\`][^'"\`]*['"\`]|true|false|-?\\d+(?:\\.\\d+)?)`;
const _unq = (s) => String(s).replace(/^['"`]|['"`]$/g, '').trim();
// Best-effort: code prop -> default value (normalised prop name -> literal string).
// Covers React default params & defaultProps, Vue withDefaults / defineProps({default}).
export function extractDefaults(text) {
  const out = new Map();
  // A number or true/false written without quotes is that value, whatever else the prop may take (3000, not "3000").
  const put = (name, val) => { if (!name) return; const v = String(val).trim(); out.set(norm(name), /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : _unq(val)); };
  // A JSX attribute (className="…" on a part it renders) is not a default: the tags are left out first.
  const outsideTags = text.replace(/<[A-Za-z][\w.]*(?:\s[^<>]*?)?\/?>/g, '<>');
  for (const m of outsideTags.matchAll(new RegExp(`(?<![\\w$]|(?<!\\bthis)\\.)([A-Za-z_$][\\w$]*)\\s*=\\s*${_LIT}`, 'g'))) put(m[1], m[2]);   // ({ a = 'x' }), and this.a = 'x'; never what another thing's own field is set to (failed.value = false)
  // ({ a: own = 'x' }), and one that is on unless another is ({ mark: own = !quiet }), that other being off as it opens.
  for (const m of outsideTags.matchAll(new RegExp(`[{,]\\s*([A-Za-z_$][\\w$]*)\\s*:\\s*[A-Za-z_$][\\w$]*\\s*=\\s*(?:${_LIT}|!([A-Za-z_$][\\w$]*)(?=\\s*[,}]))`, 'g'))) put(m[1], m[2] ?? String(out.get(norm(m.at(-1))) !== true));
  // Read as given or else a value where it is used (allowed ?? true).
  for (const m of outsideTags.matchAll(new RegExp(`(?<![.\\w$])([A-Za-z_$][\\w$]*)\\s*\\?\\?\\s*${_LIT}`, 'g'))) if (!out.has(norm(m[1]))) put(m[1], m[2]);
  for (const m of text.matchAll(/withDefaults\s*\([\s\S]*?,\s*\{([\s\S]*?)\}\s*\)/g))
    for (const p of m[1].matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*${_LIT}`, 'g'))) put(p[1], p[2]);
  for (const m of text.matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*\\{[^{}]*\\bdefault\\s*:\\s*${_LIT}`, 'g'))) put(m[1], m[2]);
  for (const m of text.matchAll(/defaultProps\s*=\s*\{([\s\S]*?)\}/g))
    for (const p of m[1].matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*${_LIT}`, 'g'))) put(p[1], p[2]);
  return out;
}
// A Vue prop's type as its definition writes it (label: String, size: { type: String }, value: [String, Number]):
// code prop -> 'string' | 'boolean' | 'number' | 'object' | 'array' | 'function', joined with | when it takes several.
const VUE_TYPES = { String: 'string', Boolean: 'boolean', Number: 'number', Object: 'object', Array: 'array', Function: 'function', Date: 'date' };
export function extractTypes(text) {
  const out = new Map(), names = Object.keys(VUE_TYPES).join('|');
  const say = (list) => [...new Set(list.map((t) => VUE_TYPES[t]))].join(' | ');
  for (const m of String(text).matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*(?:\\{[^{}]*?\\btype\\s*:\\s*)?(\\[\\s*(?:${names})(?:\\s*,\\s*(?:${names}))*\\s*\\]|(?:${names}))(?![\\w$])`, 'g'))) {
    if (!out.has(norm(m[1]))) out.set(norm(m[1]), say(m[2].match(new RegExp(names, 'g'))));
  }
  // A prop that is a function (label?: (total: number) => string) keeps being one where a member of another type in the
  // same file, what a render prop is handed, has its name and is a plain word.
  const called = new Set([...String(text).matchAll(/([A-Za-z_$][\w$]*)\s*\?\s*:\s*\([^()]*\)\s*=>/g)].map((m) => m[1]));
  // A TypeScript prop (label?: string, size: 'm' | 'l'): its type as written, the plain ones only.
  // Its name may be quoted ('aria-label'), and left unset said beside it (boolean | undefined).
  for (const m of String(text).matchAll(/(?<![\w$-])(['"]?)([A-Za-z_$][\w$-]*)\1\s*\??\s*:\s*(string|boolean|number)\b(?:\s*\|\s*(?:undefined|null)\b)*\s*[;,\n}]/g)) if (!out.has(norm(m[2])) && !called.has(m[2])) out.set(norm(m[2]), m[3]);
  // React's propTypes, where no type is written.
  for (const m of String(text).matchAll(/(?<![\w$-])(['"]?)([A-Za-z_$][\w$-]*)\1\s*:\s*PropTypes\s*\.\s*(string|bool|number)\b(?!\s*\.\s*(?!isRequired)\w)/g)) if (!out.has(norm(m[2]))) out.set(norm(m[2]), m[3] === 'bool' ? 'boolean' : m[3]);
  return out;
}
// What each prop may hold where its type says it takes content (label?: ReactNode, icon: typeof Icon | typeof Spinner,
// a Vue slot's VNode): code prop -> { kind, of? } (prop-holds.mjs). A plain string is read with the types above; a value
// written after a colon (an object's default, label: 'Save') is never a type, so only a type of content is read here.
const CONTENT_TYPE = /([A-Za-z_$][\w$]*)\s*\??\s*:\s*((?:React\.)?(?:ReactNode|ReactElement|ReactChild|ComponentType|ElementType)\b[^;\n=]*|JSX\.Element\b[^;\n=]*|(?:VNode|VNodeChild|Snippet|TemplateResult)\b[^;\n=]*|typeof\s+[A-Z][^;\n=]*)\s*[;,\n}]/g;
export function extractHolds(text) {
  const out = new Map();
  for (const m of String(text).matchAll(CONTENT_TYPE)) { const h = codeHolds(m[2].trim().replace(/[,}]+$/, '')); if (h && !out.has(norm(m[1]))) out.set(norm(m[1]), h); }
  // The same said in React's propTypes: a component to draw, alone or beside another kind (an image's address).
  for (const [name, type] of propTypesOf(String(text))) if (/PropTypes\s*\.\s*(?:elementType\b|oneOfType\s*\(\s*\[[^\]{(]*\belementType\b)/.test(type) && !out.has(norm(name))) out.set(norm(name), codeHolds('ElementType'));
  return out;
}
// What the component's own comment says of each prop (@size {String} the button's size, can be [s, m(default), l]):
// its type, the values it lists and the one marked default. code prop -> { type?, options?, default? }.
export function extractDocumented(text) {
  const out = new Map();
  // @size {String} what it does, can be [s, m (default), l]   ·   @value {String, Number} …   ·   [a, b or c]
  for (const m of String(text).matchAll(/@([A-Za-z_$][\w$]*)\s*\{([A-Za-z|,\s]+)\}([^\n]*)/g)) {
    const e = {}, t = m[2].trim().toLowerCase().split(/\s*[|,]\s*/).filter((x) => /^(string|boolean|number|object|array|function|date)$/.test(x));
    if (t.length) e.type = t.join(' | ');
    // What it is for, as written: the line without its list of values and the words that introduce it.
    const shape = /object|array|function/.test(e.type ?? '');   // its brackets describe a shape: kept in its words
    let said = m[3].replace(/\*\/.*$/, '');
    if (!shape) said = said.replace(/\[[^\]]*\]/g, '');   // a list of values is not what it is for
    if (!shape && /string/.test(e.type ?? '')) said = said.replace(/\s*\([\w.-]+(?:\s*,\s*[\w.-]+)+\)/g, '');   // nor one in parentheses
    const desc = said.replace(/[,;:]?\s*(?:it\s+)?(?:can|could|may)\s+be\s*:?\s*$/i, '').replace(/^\s*[-–—:]\s*/, '').replace(/\s+/g, ' ').trim();
    if (desc) e.description = desc;
    // A list of values belongs to a value a prop takes (a string, a number), never to the shape an object or a list
    // is described with ({ type: [min, max] }).
    // A list in parentheses counts too, for a prop that takes words ("Toast type (info, success, negative, alert)"): only
    // when it holds two or more single words, so an aside ("(optional)", "(in px)") never reads as its values.
    const paren = !shape && /string/.test(e.type ?? '') ? /\(([\w.-]+(?:\s*,\s*[\w.-]+)+)\)/.exec(m[3])?.[1] : null;
    const list = shape ? null : /\[([^\]]+)\]/.exec(m[3])?.[1] ?? paren;
    if (list) {
      const items = list.split(/,|\s+(?:or|and)\s+/).map((x) => x.trim()).filter(Boolean);
      const opts = items.map((x) => x.replace(/\s*\(default\)\s*$/i, '').replace(/^['"`]|['"`]$/g, ''));
      if (opts.length >= 2 && opts.every((o) => /^[\w.-]+$/.test(o))) e.options = opts;
      const def = items.findIndex((x) => /\(default\)\s*$/i.test(x));
      if (def >= 0 && e.options) e.default = e.options[def];
    }
    if (Object.keys(e).length && !out.has(norm(m[1]))) out.set(norm(m[1]), e);
  }
  return out;
}
// A default the code builds (an object, a list, a function returning one) as its own words: code prop -> the expression
// ({ neutral: [0, 40] }), from a Vue props object. A plain literal is extractDefaults' (those are values, these are code).
export function extractDefaultExpressions(text) {
  const out = new Map(), t = String(text), masked = maskCode(t);
  const closeOf = (open) => { let d = 0; for (let i = open; i < masked.length; i++) { const ch = masked[i]; if ('{[('.includes(ch)) d++; else if ('}])'.includes(ch) && --d === 0) return i; } return -1; };
  for (const m of masked.matchAll(/(?:defineProps\s*\(|[^.\w]props\s*:)\s*\{/g)) {
    const open = m.index + m[0].length - 1, end = closeOf(open);
    if (end < 0) continue;
    let depth = 0;
    for (let i = open + 1; i < end; i++) {
      const ch = masked[i];
      if ('{[('.includes(ch)) depth++; else if ('}])'.includes(ch)) depth--;
      if (depth !== 0) continue;
      const k = /^\s*,?\s*([A-Za-z_$][\w$]*)\s*:\s*\{/.exec(masked.slice(i, i + 200));
      if (!k || (i > open + 1 && !/[,{\s]/.test(masked[i]))) continue;
      const objOpen = i + k[0].length - 1, objEnd = closeOf(objOpen);
      if (objEnd < 0) continue;
      const body = masked.slice(objOpen, objEnd);
      const d = /[{,]\s*default\s*:\s*/.exec(body);
      if (d) {
        const from = objOpen + d.index + d[0].length;
        let j = from, dd = 0;
        for (; j < objEnd; j++) { const ch = masked[j]; if ('{[('.includes(ch)) dd++; else if ('}])'.includes(ch)) dd--; else if (ch === ',' && dd === 0) break; }
        const expr = t.slice(from, j).replace(/\s+/g, ' ').trim();
        if (expr && !/^(['"`][^'"`]*['"`]|true|false|null|-?\d+(\.\d+)?)$/.test(expr)) out.set(norm(k[1]), expr.length > 200 ? expr.slice(0, 199) + '…' : expr);
      }
      i = objEnd;
    }
  }
  return out;
}
// Best-effort: code prop -> the set of string-literal options it accepts, from a TS
// union type (`size?: 'small' | 'medium' | 'large'`). Used to check variant coverage.
// The values a name written in a type or in propTypes stands for: a list (const TileKinds = ['plain', 'raised']), the keys
// of an object, a union, or another such name, here or in the project's file it is imported from. → [value] or null
// file: where the text is, to follow its own imports ('./x', '../x'); without it, only this text is read.
function namedValues(name, text, file, depth = 0) {
  if (depth > 12 || !/^[A-Za-z_$][\w$]*$/.test(name)) return null;
  const n = esc(name);
  const list = new RegExp(`(?:const|let|var)\\s+${n}\\b[^=\\n]*=\\s*(?:Object\\.freeze\\(\\s*)?\\[([^\\]]*)\\]`).exec(text)?.[1]
    ?? new RegExp(`(?:const|let|var)\\s+${n}\\s*:\\s*readonly\\s*\\[([^\\]]*)\\]`).exec(text)?.[1];   // as a declaration file keeps it
  if (list != null) { const v = [...list.matchAll(/['"`]([^'"`]*)['"`]/g)].map((m) => m[1]); return v.length && !/[A-Za-z_$][\w$]*\s*(?:,|$)/.test(list.replace(/(['"`])[^'"`]*\1/g, '').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')) ? v : null; }
  const type = new RegExp(`\\btype\\s+${n}\\s*=\\s*([^;]+?)(?:;|\\n\\s*\\n|\\n(?=(?:export|const|type|interface|function)\\b)|$)`).exec(text)?.[1];
  if (type) return listOf(type, text, file, depth + 1);
  const at = importedFrom(name, text, file);
  if (at) return namedValues(name, at.text, at.file, depth + 1);
  // A folder's index that hands on all another file says (export * from './sizes').
  for (const m of file ? text.matchAll(/export\s*\*\s*from\s*['"](\.[^'"]*)['"]/g) : []) {
    const next = fileAt(m[1], file), got = next && namedValues(name, next.text, next.file, depth + 1);
    if (got) return got;
  }
  return null;
}
// The project's own file a name is imported from ('./x', '../x'), or null. → { file, text }
export function importedFrom(name, text, file) {
  const from = file && new RegExp(`(?:import|export)\\s*(?:type\\s*)?(?:[\\w$]+\\s*,\\s*)?\\{[^}]*\\b${esc(name)}\\b[^}]*\\}\\s*from\\s*['"](\\.[^'"]*)['"]`).exec(text)?.[1];
  return from ? fileAt(from, file) : null;
}
export function fileAt(from, file) {
  const base = join(dirname(file), from.replace(/\.[cm]?js$/, ''));
  for (const f of [base, ...['.tsx', '.ts', '.d.ts', '.jsx', '.js'].map((x) => base + x), ...['.tsx', '.ts', '.d.ts', '.jsx', '.js'].map((x) => join(base, `index${x}`))]) {
    try { return { file: f, text: withoutValueMarks(readFileSync(f, 'utf8')) }; } catch { /* not this one */ }
  }
  return null;
}
// What a props type takes from the ones it builds on (interface TileProps extends Omit<PanelProps, 'open'>, type TileProps
// = PanelProps & { … }), here or in the project's file they come from: normalised prop name -> { type?, options?, holds? },
// the nearest said first. A name left out of it (Omit) stays out.
export function inheritedTypes(text, file = null, { of = null, depth = 0, seen = new Set() } = {}) {
  const out = new Map(), t = String(text), masked = maskCode(t);
  if (depth > 6) return out;
  const heads = [
    ...masked.matchAll(/\binterface\s+([\w$]+)\s*(?:<[^{]*?>)?\s*extends\s+([^{]+)\{/g),
    ...masked.matchAll(/\btype\s+([\w$]+)\s*(?:<[^=]*>)?\s*=\s*((?:[^;{]|\{[^{}]*\})+)/g),
  ].filter((m) => (of ? m[1] === of : /Props$/.test(m[1])));
  for (const m of heads) {
    const at = m.index + m[0].length - m[2].length - (m[0].endsWith('{') ? 1 : 0), clause = t.slice(at, at + m[2].length);
    const left = new Set([...clause.matchAll(/\bOmit\s*<[^,>]+,([^>]*)>/g)].flatMap((o) => [...o[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => norm(x[1]))));
    for (const [name] of clause.replace(/(['"`]).*?\1/g, '').replace(/\{[^{}]*\}/g, '').matchAll(/\b[A-Z][\w$]*\b/g)) {
      if (/^(Omit|Pick|Partial|Required|Readonly|React)$/.test(name) || name === m[1]) continue;
      const own = new RegExp(`\\b(?:interface|type)\\s+${esc(name)}\\s*(?:[<={]|extends\\b)`).test(masked), home = own ? { file, text: t } : importedFrom(name, t, file);
      const key = home && `${home.file}#${name}`;
      if (!home || seen.has(key)) continue;
      seen.add(key);
      const mk = maskCode(home.text), d = new RegExp(`\\b(?:interface|type)\\s+${esc(name)}\\b[^{;]*\\{`).exec(mk);
      const got = new Map();
      if (d) {
        const body = bracedBody(home.text, mk, d.index + d[0].length - 1).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
        const types = extractTypes(`${body}\n}`), holds = extractHolds(`${body}\n}`);
        for (const p of body.matchAll(/(?:^|[;\n])\s*(?:readonly\s+)?['"]?([A-Za-z_$][\w$-]*)['"]?\s*\??\s*:\s*([^;{}]+)(?=;|\n|$)/g)) {
          const k = norm(p[1]), options = listOf(p[2], home.text, home.file);
          const e = options?.length > 1 ? { options, ...(openOf(options) ? { open: openOf(options) } : {}) } : types.has(k) ? { type: types.get(k) } : holds.has(k) ? { holds: holds.get(k) } : null;
          if (e && !got.has(k)) got.set(k, e);
        }
      }
      for (const [k, e] of inheritedTypes(home.text, home.file, { of: name, depth: depth + 1, seen })) if (!got.has(k)) got.set(k, e);
      for (const [k, e] of got) if (!left.has(k) && !out.has(k)) out.set(k, e);
    }
  }
  return out;
}
// The values a type allows, when every part of it is known: 'a' | 'b', (typeof List)[number], keyof typeof Map, a name of
// one of these, and a choice between two (A extends B ? X : Y), which allows what either does. → [value] or null
// The values one member of a named shape takes (TileSpec['kind']), read where the shape is said.
function memberValues(name, key, text, file, depth) {
  const masked = maskCode(text), d = new RegExp(`\\b(?:interface|type)\\s+${esc(name)}\\b[^{;]*\\{`).exec(masked);
  if (!d) { const at = depth > 12 ? null : importedFrom(name, text, file); return at ? memberValues(name, key, at.text, at.file, depth + 1) : null; }
  const body = bracedBody(text, masked, d.index + d[0].length - 1).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const said = new RegExp(`(?:^|[;\\n{])\\s*(?:readonly\\s+)?['"]?${esc(key)}['"]?\\s*\\??\\s*:\\s*([^;{}]+)`).exec(body)?.[1];
  return said ? listOf(said, text, file, depth + 1) : null;
}
export function typeValues(type, text, file, depth = 0) {
  const list = listOf(type, text, file, depth);
  return openOf(list) ? null : list;
}
// The same, for a type that takes more than the values it lists ('a' | 'b' | (string & {}), 'a' | 'b' | Extra): its values,
// with what else it takes noted beside them (open-lists.mjs openOf). null when it lists none.
export function listOf(type, text, file, depth = 0) {
  const t = String(type).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').trim().replace(/^\|\s*/, '');
  // The helper several libraries give for the same thing: LiteralUnion<'a' | 'b', string>.
  const helper = /^(?:LiteralUnion|LiteralStringUnion|StringWithAutocomplete|Autocomplete|LooseAutocomplete)\s*<([\s\S]+?)(?:,\s*(string|number))?\s*>$/.exec(t);
  if (helper) { const l = listOf(helper[1], text, file, depth + 1); return l && noteOpen([...l], [...(openOf(l) ?? []), helper[2] === 'number' ? 'number' : 'text']); }
  const either = /^[^?]*\bextends\b[^?]*\?([^:]+):([\s\S]+)$/.exec(t);
  if (either) { const a = listOf(either[1], text, file, depth), b = listOf(either[2], text, file, depth); return a && b ? noteOpen([...new Set([...a, ...b])], [...(openOf(a) ?? []), ...(openOf(b) ?? [])]) : null; }
  const out = [], also = new Set();
  for (const part of unionParts(t).filter((x) => !/^(?:undefined|null)$/.test(x))) {
    const word = /^(['"`])([^'"`]*)\1$/.exec(part);
    if (word) { out.push(word[2]); continue; }
    const listed = /^\(?\s*typeof\s+([A-Za-z_$][\w$]*)\s*\)?\s*\[\s*number\s*\]$/.exec(part)?.[1];
    const keys = /^keyof\s+typeof\s+([A-Za-z_$][\w$]*)$/.exec(part)?.[1];
    const member = /^([A-Za-z_$][\w$]*)\s*\[\s*(['"])([\w$-]+)\2\s*\]$/.exec(part);
    let got = member ? memberValues(member[1], member[3], text, file, depth + 1) : listed ? namedValues(listed, text, file, depth + 1) : /^[A-Za-z_$][\w$]*$/.test(part) ? namedValues(part, text, file, depth + 1) : null;
    // A map kept in another file (keyof typeof SIZES, imported): its keys, read there.
    if (keys && file && !new RegExp(`(?:const|let|var)\\s+${esc(keys)}\\b`).test(text)) got = Object.keys(wordsBehind(file, text, keys)?.values ?? {});
    else if (keys) {
      const body = new RegExp(`(?:const|let|var)\\s+${esc(keys)}\\b[^=\\n]*=\\s*\\{([^{}]*)\\}`).exec(text)?.[1];
      got = body == null || /\.\.\./.test(body) ? null : [...body.matchAll(/(?:^|,|\n)\s*(?:(['"])([^'"]+)\1|([A-Za-z_$][\w$]*))\s*:/g)].map((m) => m[2] ?? m[3]);
    }
    for (const k of got?.length ? openOf(got) ?? [] : memberKinds(part) ?? []) also.add(k);
    out.push(...(got ?? []));
  }
  return out.length ? noteOpen([...new Set(out)], also) : null;
}
// The members of a union, split at its own level only: a brace or a generic of one member never ends it.
export function unionParts(type) {
  const out = []; let depth = 0, cur = '';
  const t = String(type);
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === "'" || c === '"' || c === '`') { const end = t.indexOf(c, i + 1); cur += t.slice(i, end < 0 ? undefined : end + 1); if (end < 0) break; i = end; continue; }
    if ('<({['.includes(c)) depth++; else if (')}]'.includes(c) || (c === '>' && t[i - 1] !== '=')) depth--;
    if (c === '|' && !depth) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}
// A member's type from where it starts to the end of the member: the ; , ) or } that closes it, or the end of its line
// when the next one does not go on with it.
export function typeAt(text, at) {
  let depth = 0, i = at;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === "'" || c === '"' || c === '`') { const end = text.indexOf(c, i + 1); if (end < 0) break; i = end; continue; }
    if ('<({['.includes(c)) depth++;
    else if (c === '>' && text[i - 1] === '=') continue;
    else if ('>)}]'.includes(c)) { if (!depth) break; depth--; }
    else if (!depth && (c === ';' || c === ',' || c === '=')) break;
    else if (c === '\n' && !depth && text.slice(at, i).trim() && !/[|&:]\s*$/.test(text.slice(at, i)) && !/^\s*[|&]/.test(text.slice(i + 1))) break;
  }
  return text.slice(at, i).trim();
}

export function extractOptions(text, file = null) {
  const out = new Map();
  // A union may open with a | of its own, as a formatter writes one too long for its line (size?:\n | 's'\n | 'l').
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*\??\s*:\s*(?:\|\s*)?((?:['"`][^'"`]*['"`]\s*\|\s*)+['"`][^'"`]*['"`])/g)) {
    const opts = [...m[2].matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1]);   // as written: parity on a value is its exact name
    // It may go on with more than words listed ('s' | 'l' | (string & {}), 's' | 'l' | Extra): read whole, what else it takes noted.
    const from = m.index + m[0].length - m[2].length, whole = /^\s*\|/.test(text.slice(from + m[2].length)) ? listOf(typeAt(text, from), text, file) : null;
    if (opts.length >= 2) out.set(norm(m[1]), noteOpen(new Set(whole ?? opts), openOf(whole)));
  }
  // The same, opening with what else it takes (tone?: (string & {}) | 'quiet' | 'loud').
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*\??\s*:\s*(?=\|?\s*(?:\(\s*string\s*&[^)]*\)|string|number|boolean|\w*(?:LiteralUnion|Autocomplete)\s*<[^;]*?>)\s*(?:\||[;,\n]))/g)) {
    const list = out.has(norm(m[1])) ? null : listOf(typeAt(text, m.index + m[0].length), text, file);
    if (list?.length >= 2) out.set(norm(m[1]), noteOpen(new Set(list), openOf(list)));
  }
  // React's propTypes (tone: PropTypes.oneOf(['quiet', 'loud']), or a list by its name), and a prop typed by a name.
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*(?:PropTypes|propTypes|T)\s*\.\s*oneOf\s*\(\s*(?:\[([^\]]*)\]|([A-Za-z_$][\w$]*))\s*,?\s*\)/g)) {
    const opts = m[3] ? namedValues(m[3], text, file) : /^(?:\s*(['"`])[^'"`]*\1\s*,?)+\s*$/.test(m[2]) ? [...m[2].matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1]) : null;
    if (opts?.length >= 2 && !out.has(norm(m[1]))) out.set(norm(m[1]), new Set(opts));
  }
  if (!/\.(vue|svelte)$/i.test(String(file ?? ''))) for (const m of text.matchAll(/(?:interface\s+\w*Props\b[^{]*|type\s+\w*Props\b[^{;]*)\{([\s\S]*?)\n\}/g)) {
    for (const d of m[1].matchAll(/(?:^|\n) {0,4}([A-Za-z_$][\w$]*)\??:([^;{}]+);/g)) {
      if (out.has(norm(d[1])) || !/\b[A-Z][\w$]*\b|typeof/.test(d[2])) continue;
      const opts = listOf(d[2], text, file);
      if (opts?.length >= 2) out.set(norm(d[1]), noteOpen(new Set(opts), openOf(opts)));
    }
  }
  // A Vue prop whose validator takes one of a list (validator: (v) => ['s', 'm'].includes(v), or indexOf(v) !== -1).
  for (const [k, opts] of validatorOptions(text)) if (!out.has(k)) out.set(k, new Set(opts));
  // A props type that is a union of object types ({ tone?: 'quiet'; size?: 's' | 'l' } | { tone: 'loud'; size?: 's' }):
  // each prop takes every value any member gives it, so tone takes quiet and loud though no member says both.
  for (const members of unionMembers(text)) {
    const all = new Map();
    for (const body of members) for (const m of body.matchAll(/([A-Za-z_$][\w$]*)\s*\??\s*:\s*((?:['"`][^'"`]*['"`]\s*\|\s*)*['"`][^'"`]*['"`])/g)) {
      const set = all.get(norm(m[1])) ?? new Set(); for (const x of m[2].matchAll(/['"`]([^'"`]*)['"`]/g)) set.add(x[1]); all.set(norm(m[1]), set);
    }
    for (const [k, set] of all) if (set.size >= 2) out.set(k, noteOpen(new Set([...(out.get(k) ?? []), ...set]), openOf(out.get(k)) ?? []));
  }
  return out;
}
// The values a Vue prop's validator allows, when it checks the value itself against one list: normalised prop name ->
// [value, …]. A validator that checks something else (the keys of an object: Object.keys(v).every((k) => [...]
// .includes(k))) allows no list of values, so the list must be tested against the validator's own parameter.
function validatorOptions(text) {
  const out = new Map(), t = String(text), masked = maskCode(t);
  for (const v of masked.matchAll(/\bvalidator\s*(?::\s*(?:function\b\s*[\w$]*\s*)?)?\(?\s*([A-Za-z_$][\w$]*)/g)) {
    // The prop's own options object: the { that holds the validator, and the key it is the value of.
    let depth = 0, open = -1;
    for (let i = v.index - 1; i >= 0; i--) {
      if ('}])'.includes(masked[i])) depth++;
      else if ('{[('.includes(masked[i])) { if (!depth) { open = masked[i] === '{' ? i : -1; break; } depth--; }
    }
    if (open < 0) continue;
    const key = /['"`]?([A-Za-z_$][\w$]*)['"`]?\s*:\s*$/.exec(masked.slice(0, open))?.[1];
    if (!key) continue;
    const body = bracedBody(t, masked, open).slice(v.index - open - 1);
    const param = v[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const list = new RegExp(`\\[([^\\]]*)\\]\\s*\\.\\s*(?:includes|indexOf)\\s*\\(\\s*${param}\\s*\\)`).exec(body);
    if (!list) continue;
    const items = list[1].split(',').map((s) => s.trim()).filter(Boolean);
    if (items.length >= 2 && items.every((s) => /^(['"`])[^'"`]*\1$/.test(s))) out.set(norm(key), items.map(_unq));
  }
  return out;
}
// The members of each props type written as a union of object types: a named one (type XProps = { … } | { … }) and
// one written in Vue's defineProps<{ … } | { … }>(). → [[memberBody, …], …]
function unionMembers(text) {
  const out = [];
  const split = (src) => { const members = [], s = String(src); let depth = 0, at = -1; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '{') { if (!depth) at = i + 1; depth++; } else if (c === '}') { depth--; if (!depth && at >= 0) { members.push(s.slice(at, i)); at = -1; } } } return members; };
  for (const m of String(text).matchAll(/\btype\s+\w*Props\b[^=]*=\s*(\{[^{}]*\}(?:\s*\|\s*\{[^{}]*\})+)/g)) out.push(split(m[1]));
  for (const m of String(text).matchAll(/defineProps\s*<\s*(\{[\s\S]*?\}\s*\|\s*\{[\s\S]*?\})\s*>\s*\(/g)) out.push(split(m[1]));
  return out.filter((x) => x.length >= 2);
}
// A Figma INSTANCE_SWAP property is a SLOT, not a value prop - it maps to a code slot (Vue
// <slot>, React children/ReactNode). Best-effort detection of the code's slots.
// Slot names are kept as written (a name's parity is its exact spelling), one per normalised name.
export function extractSlots(text) {
  const byKey = new Map();
  const named = { add: (n) => { if (!byKey.has(norm(n))) byKey.set(norm(n), n); } };
  let hasDefault = false;
  // Vue: each <slot> tag is named (name="x"), named by an expression (:name="`row-${id}`", kept as written), or the
  // default one; a file can have both.
  for (const m of text.matchAll(/<slot\b([^>]*)>/g)) {
    const attrs = m[1];
    const fixed = /(?:^|\s)name\s*=\s*(['"])([^'"]+)\1/.exec(attrs);
    const bound = /(?:^|\s)(?::|v-bind:)name\s*=\s*"([^"]+)"/.exec(attrs);
    if (fixed) named.add(fixed[2]);
    else if (bound) named.add(bound[1].trim().replace(/^[`']|[`']$/g, ''));
    else hasDefault = true;
  }
  // Svelte 5: content is a snippet it renders ({@render children()} the default, {@render icon()} a named one).
  for (const m of text.matchAll(/\{@render\s+([A-Za-z_$][\w$]*)\s*\??\.?\(/g)) { if (m[1] === 'children') hasDefault = true; else named.add(m[1]); }
  // Angular: <ng-content>, named by what its select picks ([icon], .icon, [slot=icon]).
  for (const m of text.matchAll(/<ng-content\b([^>]*)>/g)) {
    const sel = /\bselect\s*=\s*(['"])([^'"]+)\1/.exec(m[1])?.[2];
    if (!sel) { hasDefault = true; continue; }
    named.add(/\[\s*slot\s*=\s*['"]?([\w-]+)['"]?\s*\]/.exec(sel)?.[1] ?? /^\s*\[\s*([\w-]+)\s*\]\s*$/.exec(sel)?.[1] ?? /^\s*\.([\w-]+)\s*$/.exec(sel)?.[1] ?? sel.trim());
  }
  for (const m of text.matchAll(/defineSlots\s*<\s*\{([\s\S]*?)\}/g))
    for (const p of m[1].matchAll(/([A-Za-z_$][\w$]*)\s*[?:]/g)) named.add(p[1]);                        // Vue defineSlots
  // React children: children read on its own or as props.children, never the word in a Vue file or as a member of
  // data (item.children).
  if (!/<template[\s>]/.test(text) && /(?<![.\w$])children\b|\bprops\.children\b/.test(text)) hasDefault = true;
  // Made by a helper of the project that is told which element to draw (const ShelfHead = wrap({ type: 'thead' })): it
  // writes no markup of its own, and an element that holds things holds what is put inside it.
  if (/^(?:export\s+)?const\s+[A-Z]\w*\s*(?::[^=]+)?=\s*[a-z]\w*(?:<[^>]*>)?\(\s*\{[^{}]*\b(?:type|as|tag|element)\s*:\s*['"](?!input|img|br|hr|col|area|embed|source|track|wbr|svg|textarea|iframe)[a-z][\w-]*['"]/m.test(text) && !/<[A-Za-z][^<>]*\/>|<\/[A-Za-z]/.test(text)) hasDefault = true;
  // An element given all the component is given (<thead {...rest} />) holds what is put inside the component.
  if (/<(?!input\b|img\b|br\b|hr\b|area\b|col\b|embed\b|source\b|track\b|wbr\b|link\b|meta\b|svg\b|path\b|circle\b|rect\b|textarea\b|iframe\b)[a-z][\w-]*\b(?:[^<>{}]|\{[^{}]*\})*\{\s*\.\.\.\s*(?:rest|props|others?|other\w*|rest\w*)\s*\}(?:[^<>{}]|\{[^{}]*\})*\/>/.test(text)) hasDefault = true;
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*\??\s*:\s*React\.?ReactNode/g)) named.add(m[1]);     // React ReactNode props as slots
  return { named: new Set(byKey.values()), hasDefault };
}

// Best-effort: which props the code says must be given (normalised name -> true, or false when it says optional).
// A TS member without "?" (interface XProps, type XProps, defineProps<{…}>), a Vue prop with required: true, a
// PropTypes entry ending in .isRequired. Unstated props are left out: the page never guesses that one is required.
// of: the component's own name. When the file writes that component's own props (ShelfProps), what another type there
// asks for (a row's, a part's own, what a render function is handed: ShelfRenderProps) is not asked of it.
export function extractRequired(text, { of = null } = {}) {
  const out = new Map();
  const stem = String(of ?? '').replace(/[^\w$]/g, ''), own = `${stem}Props`;
  const types = [...String(text).matchAll(/(?:interface|type)\s+(\w*Props)\b/g)].map((m) => ({ name: m[1], from: m.index, rest: text.slice(m.index + m[0].length), end: m.index + m[0].length }));
  if (stem && types.some((t) => t.name === own)) {
    // Its own type, and those it is made of (extends ShelfBaseProps, ShelfOwn & ShelfBaseProps).
    const mine = new Set([own]);
    for (const n of mine) {
      const head = new Set(/^[^{;]*/.exec(types.find((t) => t.name === n).rest)[0].match(/\w+/g) ?? []);
      for (const t of types) if (head.has(t.name)) mine.add(t.name);
    }
    let kept = '', at = 0;
    for (const t of types) {
      const body = mine.has(t.name) || t.from < at ? null : /^[^{;]*\{[\s\S]*?\}/.exec(t.rest);
      if (body) { kept += text.slice(at, t.from); at = t.end + body[0].length; }
    }
    text = kept + text.slice(at);
  }
  const blocks = [...text.matchAll(/(?:interface|type)\s+\w*Props\b[^{;]*\{([\s\S]*?)\}/g), ...text.matchAll(/defineProps\s*<\s*\{([\s\S]*?)\}\s*>\s*\(/g)];
  for (const m of blocks) for (const p of m[1].matchAll(/(?:^|[;,{\n])\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*(\?)?\s*:/g)) out.set(norm(p[1]), !p[2]);
  // A union of object types: a prop is required only where every member requires it.
  for (const members of unionMembers(text)) {
    const req = members.map((b) => new Map([...b.matchAll(/(?:^|[;,{\n])\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*(\?)?\s*:/g)].map((p) => [norm(p[1]), !p[2]])));
    for (const k of new Set(req.flatMap((r) => [...r.keys()]))) out.set(k, req.every((r) => r.get(k) === true));
  }
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*\{[^{}]*\brequired\s*:\s*(true|false)/g)) out.set(norm(m[1]), m[2] === 'true');
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*PropTypes\.[\w.()'"`[\], ]*?\.isRequired\b(?!\s*\))/g)) out.set(norm(m[1]), true);
  return out;
}
// What each event carries, as the code passes it: emit('changed', option.id) → { changed: ['option.id'] }. An event sent
// with nothing is left out; one sent with different arguments in different places keeps each, once.
export function extractEventPayloads(text) {
  const out = {};
  const src = String(text);
  for (const m of src.matchAll(/(?:^|[^\w$.])\$?emit\s*\(\s*['"`]([\w:-]+)['"`]\s*,\s*/g)) {
    let i = m.index + m[0].length, depth = 0, arg = '';
    for (; i < src.length; i++) {
      const c = src[i];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (!depth) break; depth--; }
      else if (c === ',' && !depth) break;
      arg += c;
    }
    const a = arg.trim().replace(/\s+/g, ' ');
    if (a && !(out[m[1]] ??= []).includes(a)) out[m[1]].push(a);
  }
  for (const k of Object.keys(out)) if (!out[k].length) delete out[k];
  return out;
}
// What a scoped slot hands its content: <slot name="row" :item="row" :index="i"> → { row: ['item', 'index'] }
// (the default slot as `default`).
export function extractSlotProps(text) {
  const out = {};
  for (const m of String(text).matchAll(/<slot\b([^>]*)>/g)) {
    const attrs = m[1];
    const name = /(?:^|\s)name\s*=\s*['"]([\w-]+)['"]/.exec(attrs)?.[1] ?? (/(?::|v-bind:)name\s*=/.test(attrs) ? null : 'default');
    if (!name) continue;
    const props = [...attrs.matchAll(/(?:^|\s)(?::|v-bind:)([\w-]+)\s*=/g)].map((x) => x[1]).filter((x) => x !== 'name');
    if (props.length) out[name] = [...new Set([...(out[name] ?? []), ...props])];
  }
  return out;
}
// Best-effort: the events a component sends, in the order the code first names them. Vue: defineEmits([…]),
// defineEmits<{ (e: 'x', …): void }>() or <{ x: […] }>(), options emits: […], emit('x') and $emit('x'); Svelte:
// dispatch('x'); React and the rest: a prop named on + a capital (onChange), the callback a parent passes in.
export function extractEvents(file, text, propNames = []) {
  if (classKind(file, text)) return classComponentApi(file, text).events;
  const out = new Map();
  const add = (n) => { if (n && !out.has(norm(n))) out.set(norm(n), n); };
  for (const m of text.matchAll(/(?:defineEmits\s*\(|[^.\w]emits\s*:)\s*\[([\s\S]*?)\]/g)) for (const q of m[1].matchAll(/['"`]([\w:-]+)['"`]/g)) add(q[1]);
  for (const m of text.matchAll(/defineEmits\s*<\s*\{([\s\S]*?)\}\s*>\s*\(/g)) {
    for (const q of m[1].matchAll(/\(\s*\w+\s*:\s*['"`]([\w:-]+)['"`]/g)) add(q[1]);
    for (const q of m[1].matchAll(/(?:^|[;,{\n])\s*['"`]?([\w:-]+)['"`]?\s*:\s*\[/g)) add(q[1]);
  }
  for (const m of text.matchAll(/(?:^|[^\w$.])\$?emit\s*\(\s*['"`]([\w:-]+)['"`]/g)) add(m[1]);
  if (/\.svelte$/.test(file)) for (const m of text.matchAll(/\bdispatch\s*\(\s*['"`]([\w:-]+)['"`]/g)) add(m[1]);
  if (!/\.(vue|svelte)$/.test(file)) for (const p of propNames) if (/^on[A-Z]\w*$/.test(p)) add(p);
  return [...out.values()];
}

// A comment's words: the comment marks and a doc comment's stars taken off, up to its first tag line (@param …) or the
// end of its first paragraph, on one line. '' for a comment that only switches a tool off or names a licence.
export function commentWords(raw) {
  const body = String(raw ?? '').replace(/^\s*(?:\/\*\*?|<!--)/, '').replace(/(?:\*\/|--!?>)\s*$/, '').replace(/^\s*@component\b/, '');
  const lines = [];
  // A list written with stars of its own (* * quiet) keeps its marks as dashes, so no star is left among the words.
  for (const line of body.split('\n').map((l) => l.replace(/^\s*(?:\*|\/\/\/?)\s?/, '').trim().replace(/^\*\s+/, '- '))) {
    if (/^@\w/.test(line)) break;
    if (!line && lines.length) break;
    if (line) lines.push(line);
  }
  let words = lines.join(' ').replace(/\s+/g, ' ').replace(/ \*(?= - )/g, '').trim();   // a list's first mark left on the line before it
  // One that only says it is retired says so in its tag: that is what it is for now.
  if (!words) { const gone = /@deprecated\b\s*([\s\S]*?)(?:\n\s*\*?\s*\n|\n\s*\*?\s*@\w|$)/.exec(body)?.[1].split('\n').map((l) => l.replace(/^\s*\*\s?/, '').trim()).filter(Boolean).join(' '); if (gone) words = `Deprecated: ${gone}`; }
  // A tool's switch (/* global x */, never a doc comment that opens with "Global header") or a licence's own words, never
  // a component that speaks of one (a footer for the copyright line).
  const doc = /^\s*\/\*\*/.test(String(raw ?? ''));
  if (/^(eslint|prettier|@ts-|tslint|istanbul|c8 |jshint|#region|#endregion)/i.test(words) || (!doc && /^global /i.test(words))) return '';
  return /^\W*(copyright|licen[cs]e)|\bcopyright\s*(\(c\)|©|\d{4})|(\(c\)|©)\s*\d{4}|\blicen[cs]ed? (under|agreement)\b|\b(MIT|BSD|ISC|Apache|GPL|MPL)\b[^.]{0,20}licen[cs]e|see (the )?licen[cs]e|spdx-/i.test(words) ? '' : words;
}

// What the component's own source says it is for: Svelte's <!-- @component … -->, the comment a Vue file opens with
// (before its first block) or the doc comment before its export default, and in a React, TypeScript or JavaScript file
// the doc comment right before the component's declaration (a decorator between the two is fine). '' when it says none.
const DOC = String.raw`(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)`;
export function componentComment(file, text) {
  const t = asWritten(file, text);
  const ext = extname(String(file)).toLowerCase();
  const first = (...res) => { for (const re of res) { const m = re.exec(t); const w = m ? commentWords(m[1]) : ''; if (w) return w; } return ''; };
  if (ext === '.svelte') return first(/<!--\s*(@component[\s\S]*?)--!?>/);
  if (ext === '.vue') return first(/^\s*(<!--[\s\S]*?--!?>)\s*</, new RegExp(DOC + String.raw`\s*(?:export\s+default\b|(?:defineOptions|defineComponent)\s*\()`));
  return first(new RegExp(DOC + String.raw`\s*(?:@[\w.]+(?:\([^)]*\))?\s*)*(?:export\s+default\s+(?:function|class)\b|(?:export\s+)?(?:function\s+[A-Z]|(?:const|let|var)\s+[A-Z][\w$]*\s*[:=]|class\s+[A-Z]))`));
}

// The comments that stand on the component itself, as written: the one right before its declaration (a decorator or a
// tool's own comment between the two is fine) and the one its file opens with, when what comes next is the file's (an
// import, its script, its template). One on a prop, a method, a type or another export is about that alone: a component
// is never retired because one of its props is. names: what its declaration may be called (its own name, its tag, its
// export, its class), so of a file that declares several only its own is read. With none of them in the file, the one it
// exports by default, else the first component it declares. → [comment]
const BLOCK = String.raw`(?<![\w'"\`./@-])\/\*[\s\S]*?\*\/`, LINES = String.raw`(?:^[ \t]*\/\/[^\n]*(?:\n|$))+`;
const HTML_COMMENT = /<!--[\s\S]*?--!?>/g;
const DECLARED = String.raw`(?:export\s+)?(?:default\s+)?(?:(?:declare|abstract|async)\s+)*(?:function\b\s*\*?|class\b|(?:const|let|var)\b)\s*`;
export function ownComments(file, text, names = []) {
  const t = asWritten(file, text), ext = extname(String(file)).toLowerCase(), mine = new Set(names.filter(Boolean).map(norm));
  if (ext === '.vue') {
    // What stands outside its blocks, then what each script says of the component it exports or defines.
    // Where each block stands, by position: a comment inside one is the block's own, never the component's.
    const blocks = [...t.matchAll(/<(script|style)\b[\s\S]*?<\/\1\b[^>]*>/gi), ...t.matchAll(/<template\b[\s\S]*<\/template\b[^>]*>/gi)].map((m) => [m.index, m.index + m[0].length]);
    const outside = (at) => !blocks.some(([from, to]) => at >= from && at < to);
    return [...t.matchAll(HTML_COMMENT)].filter((m) => outside(m.index)).map((m) => m[0]).concat(scriptsOf(t).flatMap((s) => scriptComments(s, mine, true)));
  }
  if (ext === '.svelte') return [...(/^\s*(?:<!--[\s\S]*?--!?>\s*)+/.exec(t)?.[0] ?? '').matchAll(HTML_COMMENT), ...t.matchAll(/<!--\s*@component[\s\S]*?--!?>/g)].map((m) => m[0]).filter((c, i, all) => all.indexOf(c) === i).concat(scriptsOf(t).flatMap((s) => scriptComments(s, mine, true)));
  if (/^\.(css|scss|sass|less|pcss|styl)$/.test(ext)) {
    // A component that is a class: the comment right above its own rule, or the one its own stylesheet opens with.
    const itsFile = mine.has(norm(basename(String(file), ext)));
    return [...t.matchAll(new RegExp(`${BLOCK}|${LINES}`, 'gm'))].filter((m) => (itsFile && !t.slice(0, m.index).trim())
      || (/^\s*([^{};]*)\{/.exec(t.slice(m.index + m[0].length))?.[1] ?? '').split(',').some((x) => /^[.#][\w-]+$/.test(x.trim()) && mine.has(norm(x)))).map((m) => m[0]);
  }
  if (/^\.(html?|hbs|njk|twig|astro)$/.test(ext)) return [...(/^\s*(?:<!--[\s\S]*?--!?>\s*)+/.exec(t)?.[0] ?? '').matchAll(HTML_COMMENT)].map((m) => m[0]);
  return scriptComments(t, mine, false);
}

// What a team writes of how to use a component in tags of its own comment (@useWhen, @dontUse, @a11y…), one line each,
// however many lines it was wrapped over. No standard names them, so each word a tag may be is listed here; a @usage tag
// is left out, since it holds an example.
const USAGE_TAGS = [['whenToUse', /^(use|usewhen|when|whentouse)$/i], ['whenNotToUse', /^(dontuse|donotuse|notwhen|avoid|avoidwhen|whennottouse)$/i],
  ['mistakes', /^(mistakes?|pitfalls?)$/i], ['limitations', /^(limitations?)$/i], ['accessibility', /^(a11y|accessibility)$/i]];
export function usageTags(file, text, names = []) {
  const out = {};
  for (const raw of ownComments(file, text, names)) {
    const lines = String(raw).replace(/^\s*(?:\/\*\*?|<!--)|(?:\*\/|--!?>)\s*$/g, '').split('\n').map((l) => l.replace(/^\s*(?:\*|\/\/\/?)\s?/, '').trim());
    let cur = null;
    for (const line of lines) {
      const tag = /^@([A-Za-z][\w-]*)\s*:?\s*(.*)$/.exec(line);
      if (tag) { const key = USAGE_TAGS.find(([, re]) => re.test(tag[1]))?.[0]; cur = null; if (key && tag[2]) { (out[key] ??= []).push(tag[2]); cur = out[key]; } continue; }
      if (!line) { cur = null; continue; }
      if (cur) cur[cur.length - 1] += ` ${line}`;
    }
  }
  for (const k of Object.keys(out)) out[k] = [...new Set(out[k].map((x) => x.replace(/\s+/g, ' ').trim()))];
  return out;
}
const scriptsOf = (t) => [...t.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]);
// sfc: the script of a Vue or Svelte file, whose component is what it exports by default or defines, never a name in it.
function scriptComments(t, mine, sfc) {
  const comments = [...t.matchAll(new RegExp(`${BLOCK}|${LINES}`, 'gm'))].map((m) => ({ raw: m[0], at: m.index, end: m.index + m[0].length }));
  if (!comments.length) return [];
  const declared = [...t.matchAll(new RegExp(String.raw`^[ \t]*${DECLARED}([A-Za-z_$][\w$]*)[^\n]*`, 'gm'))].map((m) => ({ name: m[1], line: m[0] }));
  const isNamed = (n) => mine.has(norm(n)) || mine.has(norm(String(n).replace(/(?:Component|Directive|Element)$/, '')));
  const byName = declared.some((d) => isNamed(d.name));
  // No name of its own in the file: the one it exports by default, else the first that is a component and not a value.
  const exported = /^[ \t]*export\s+default\s+(?:[\w$.]+\s*\(\s*)*([A-Z][\w$]*)\s*[,;)\n]/m.exec(t)?.[1];
  const first = exported ?? declared.find((d) => /^[A-Z]/.test(d.name) && !/^[A-Z][A-Z\d_]+$/.test(d.name) && !/=\s*(?:['"`[{\d]|new\b|true\b|false\b)/.test(d.line))?.name;
  const isMine = (n) => (byName ? isNamed(n) : n === first);
  const onIt = (rest) => {
    if (sfc) return /^export\s+default\b|^(?:(?:const|let|var)\s+[^=;]+=\s*)?(?:withDefaults\s*\(\s*)?define(?:Options|Component|Props)\b/.test(rest);
    const d = new RegExp(`^${DECLARED}([A-Za-z_$][\\w$]*)`).exec(rest)?.[1];
    // A name in lower case is a component only where the file exports it: inside one it is a value it works with.
    if (d && !(/^export\s+default\b/.test(rest) && d === 'extends')) return isMine(d) && (/^[A-Z]/.test(d) || /^export\b/.test(rest));
    if (/^export\s+default\b/.test(rest)) { const said = (/^[^\n]*/.exec(rest)[0].match(/[A-Z][\w$]*/g) ?? []); return said.some(isMine) || !byName || !said.some((n) => declared.some((x) => x.name === n)); }
    const one = /^export\s*\{\s*([\w$]+)(?:\s+as\s+[\w$]+)?\s*,?\s*\}(?!\s*from)/.exec(rest)?.[1]; if (one) return isMine(one);
    const tag = /^[\w$.]*\bdefine\s*\(\s*['"]([\w-]+)['"]/.exec(rest)?.[1];
    return !!tag && (mine.has(norm(tag)) || !byName);
  };
  return comments.filter((c, i) => {
    // What it stands on: past the comments that are only a tool's or a note's, to the next doc comment or the code.
    let at = c.end;
    for (const n of comments.slice(i + 1)) { if (t.slice(at, n.at).trim() || n.raw.startsWith('/**')) break; at = n.end; }
    const rest = t.slice(at).trimStart(), code = t.slice(pastDecorators(t, at)).trimStart();
    if (!rest.startsWith('/**') && onIt(code)) return true;
    const opens = !t.slice(0, c.at).replace(new RegExp(`${BLOCK}|${LINES}`, 'gm'), '').replace(/^\uFEFF?(?:#![^\n]*)?/, '').replace(/(['"])use [\w ]+\1;?/g, '').trim();
    return opens && (!rest || rest.startsWith('/**') || /^(?:import\b|export\s+(?:type\s+)?(?:\*|\{[^}]*\}\s*from\b)|(['"])use [\w ]+\1|(?:const|let|var)\s+[^=]+=\s*require\s*\()/.test(rest));
  }).map((c) => c.raw);
}

// What each prop's own comment says it is for: the doc comment (or the // lines) right above it, in a Vue props object,
// a defineProps type, a TypeScript interface or type. code prop (normalised) -> its words.
export function extractPropComments(text, wordsOf = commentWords) {
  const out = new Map();
  const re = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/|(?:^[ \t]*\/\/[^\n]*\n)+)\s*(?:readonly\s+)?['"]?([A-Za-z_$][\w$]*)['"]?\s*\??\s*:/gm;
  for (const m of String(text ?? '').matchAll(re)) {
    const words = wordsOf(m[1]);
    if (words && !out.has(norm(m[2]))) out.set(norm(m[2]), words);
  }
  return out;
}

// Whether a component takes its field's autocomplete from the page that uses it, in any framework: a prop or an input of
// that name, one bound in its markup, what it was given spread onto its field (React's rest props, Vue's $attrs), or a
// field the page itself writes inside it (a slot). Then which purpose a field has is that page's to say, never its.
export function takesAutocomplete(text, props = []) {
  const s = String(text ?? '');
  return props.some((p) => /^auto-?complete$/i.test(p))
    || /[\s:[.]auto-?complete\]?\s*=\s*(\{|["'`]?\$\{)|(?:[:]|v-bind:|\[(?:attr\.)?)auto-?complete\b/i.test(s)
    || /<[A-Za-z][^<]*\{\s*\.\.\.\s*[\w$.]+\s*[}(]/.test(s) || /v-bind\s*=\s*["'][^"']*\$attrs/.test(s);
}

// The text reading of one component file, in the shape component-api.mjs merges.
//   { props: { name: { default?, options?, required? } }, slots: { named: [...], default: bool }, events: [names], description? }
// A file that declares several components, each with a props type of its own (Tile and SelectableTile): only what is one
// component's, the others' types, bodies and propTypes blanked, so none is given another's props or defaults. Whole when
// the name is none of them, or its own type takes in another's. name: as the design or the code writes it.
// besides: the other parts the file declares, where the component is made of named ones.
export function ownPartOf(text, name, besides = null) {
  if (besides?.others?.length) return onlyPart(text, besides.local, besides.others);
  const src = String(text ?? ''), sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const typed = [...src.matchAll(/^(?:export\s+)?(?:interface|type)\s+([A-Z]\w*)Props\b/gm)].map((m) => m[1]);
  // A helper the file keeps to itself (a slider's thumb) is one of them too.
  const all = [...new Set(typed)].filter((n) => new RegExp(`^(?:export\\s+(?:default\\s+)?)?(?:const|function|class)\\s+${n}\\b`, 'm').test(src));
  const me = all.find((n) => sq(n) === sq(name));
  if (!me || all.length < 2) return src;
  const starts = [...src.matchAll(/^(?:export\b|const\b|let\b|var\b|function\b|class\b|interface\b|type\b|import\b|[A-Z]\w*\.)/gm)].map((m) => m.index);
  const parts = starts.map((at, i) => src.slice(at, starts[i + 1] ?? src.length));
  const of = (part, n) => new RegExp(`^(?:export\\s+)?(?:default\\s+)?(?:(?:interface|type)\\s+${n}Props\\b|(?:const|let|var|function|class)\\s+${n}\\b|${n}\\.)`).test(part);
  // What its own part names (a type it extends), or hands all it was given (<Base {...props} />), stays with it.
  // A type it only asks of its children (isValidElement<StepProps>(child)) is theirs.
  const mine = parts.filter((x) => of(x, me)).join('\n').replace(/\b(?:isValidElement|cloneElement|ReactElement)\s*<[^<>()]*>/g, ''), others = all.filter((n) => n !== me && !new RegExp(`\\b${n}Props\\b|<${n}\\b[^>]*\\{\\s*\\.\\.\\.(?:props|rest|others?)\\b`).test(mine));
  return src.slice(0, starts[0]) + parts.map((x) => (others.some((n) => of(x, n)) ? x.replace(/[^\n]/g, ' ') : x)).join('');
}

// The component a React one hands all it is given to, drawing nothing else (const DangerTile = (props) => <Tile {...props}
// kind="danger" />): it takes what that one takes, but for what is written after the spread, which no one can change, and
// starts on what is written before it. Only a component of the project's own. → { api, fixed, starts } or null
function handsOnTo(file, code, seen, whole = code) {
  if (!file || seen.has(file) || seen.size > 4) return null;
  // Vue: its one root, a component given all of it by name (<Tile v-bind="$attrs" kind="danger">). Its slots are its own.
  if (/\.vue$/i.test(String(file))) {
    const root = /<template>\s*<([A-Z][\w$]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*?)\sv-bind="\$attrs"((?:"[^"]*"|'[^']*'|[^>"'])*)>/.exec(whole); if (!root) return null;
    const rest = whole.slice(root.index + root[0].length), closed = /\/\s*$/.test(root[3]) ? rest : rest.slice(rest.lastIndexOf(`</${root[1]}>`) + root[1].length + 3);
    if (!/^\s*<\/template>/.test(closed)) return null;
    const said = (t) => new Map([...t.matchAll(/(?:^|\s)(:|v-bind:|@|v-on:|#|v-)?([A-Za-z][\w-]*)(?:\s*=\s*"([^"]*)")?/g)].filter((m) => !m[1] || /^(:|v-bind:)$/.test(m[1])).map((m) => [m[2].replace(/-(\w)/g, (_, x) => x.toUpperCase()), m[1] ? null : m[3] ?? null]));
    const home = componentImported(root[1], code, file); if (!home || home.file === file) return null;
    const api = textComponentApi(home.file, home.text, new Set([...seen, file]));
    return { api: { ...api, slots: { named: [], default: false } }, fixed: said(root[3]), starts: said(root[2]) };
  }
  if (!/\.[jt]sx?$/i.test(String(file))) return null;
  const masked = maskCode(code);
  const drawn = [...masked.matchAll(/(?:=>|\breturn\b)\s*\(?\s*<([A-Za-z][\w$.]*)/g)];
  if (drawn.length !== 1 || !/^[A-Z][\w$]*$/.test(drawn[0][1])) return null;
  const at = drawn[0].index + drawn[0][0].length, tag = /^([^<>]*?)\{\s*\.\.\.([\w$]+)\s*\}([^<>]*?)\/>/.exec(masked.slice(at));
  // The whole of what it is given, or the rest of it: never an object made here.
  if (!tag || !new RegExp(`\\(\\s*${esc(tag[2])}\\b|\\.\\.\\.${esc(tag[2])}\\s*,?\\s*\\}\\s*(?::[^)]*)?[,)]`).test(masked.slice(0, at))) return null;
  const said = (from, len) => new Map([...code.slice(from, from + len).matchAll(/(?:^|\s)([A-Za-z_$][\w$-]*)(?:\s*=\s*(?:(["'])([^"']*)\2|\{\s*(["'])([^"']*)\4\s*\}|(\{[^{}]*\})))?/g)].map((m) => [m[1], m[3] ?? m[5] ?? null]));
  const fixed = said(at + tag[0].length - 2 - tag[3].length, tag[3].length), starts = said(at, tag[1].length);
  const home = componentImported(drawn[0][1], code, file);
  if (!home || home.file === file) return null;
  return { api: textComponentApi(home.file, ownPartOf(home.text, home.name), new Set([...seen, file])), fixed, starts };
}
// The project's own file a component is written in, from the name it is imported by, through each index that hands it on.
// → { file, text, name } or null
export function componentImported(name, text, file, depth = 0) {
  if (depth > 6) return null;
  const n = esc(name), written = (t) => new RegExp(`\\b(?:function|class|const|let|var)\\s+${n}\\b`).test(maskCode(t));
  const named = new RegExp(`(?:import|export)\\s*(?:[\\w$]+\\s*,\\s*)?\\{([^}]*\\b${n}\\b[^}]*)\\}\\s*from\\s*['"](\\.[^'"]*)['"]`).exec(text);
  const whole = new RegExp(`import\\s+${n}\\s*(?:,\\s*\\{[^}]*\\})?\\s*from\\s*['"](\\.[^'"]*)['"]`).exec(text);
  const was = named && new RegExp(`([\\w$]+)\\s+as\\s+${n}\\b`).exec(named[1])?.[1], from = whole?.[1] ?? named?.[2];
  const next = from && fileAt(from, file);
  if (next) {
    if (/\.vue$/i.test(next.file)) return { ...next, name };
    const as = !whole && was && was !== 'default' ? was : name;
    const own = whole || was === 'default' ? /export\s+default\s+(?:(?:React\.)?(?:memo|forwardRef)\s*\(\s*)?(?:function\s+|class\s+)?([A-Z][\w$]*)/.exec(next.text)?.[1] ?? as : as;
    return new RegExp(`\\b(?:function|class|const|let|var)\\s+${esc(own)}\\b`).test(maskCode(next.text)) ? { ...next, name: own } : componentImported(own, next.text, next.file, depth + 1);
  }
  for (const m of depth ? text.matchAll(/export\s*\*\s*from\s*['"](\.[^'"]*)['"]/g) : []) {
    const on = fileAt(m[1], file), got = on && (written(on.text) ? { ...on, name } : componentImported(name, on.text, on.file, depth + 1));
    if (got) return got;
  }
  return null;
}

export function textComponentApi(file, text, seen = new Set()) {
  // A comment that retires one value of a list stands in the middle of it: taken out to read the list, read after.
  const written = text; text = withoutValueMarks(text);
  // A component written as a class (Lit, Angular) says it all in its own fields and template.
  const cls = classComponentApi(file, text);
  if (cls) {
    text = asWritten(file, text);
    const commented = classPropComments(text, commentWords), gone = classPropComments(text, retirementIn);
    // A prop the class takes from one it extends is explained there.
    for (const up of ancestors(file, text, null).list) for (const [p, said] of classPropComments(up.text, commentWords)) if (!commented.has(p)) commented.set(p, said);
    for (const up of ancestors(file, text, null).list) for (const [p, said] of classPropComments(up.text, retirementIn)) if (!gone.has(p) && !classPropComments(text, commentWords).has(p)) gone.set(p, said);
    for (const [p, e] of Object.entries(cls.props)) { const said = commented.get(norm(p)); if (said) e.description = said; if (gone.has(norm(p))) e.retired = gone.get(norm(p)); }
    markValues(cls.props, { text: asWritten(file, written), file });
    const description = componentComment(file, text);
    return { props: cls.props, slots: cls.slots, events: cls.events, syntax: cls.kind, ...(cls.tag ? { tag: cls.tag } : {}), ...(description ? { description } : {}) };
  }
  // A Vue or Svelte file's props are read from its scripts only: its template's bindings (:icon="icon") are never a
  // default, nor its styles' selectors ([aria-pressed='true'] read as pressed = 'true').
  const code = /\.(vue|svelte)$/i.test(String(file)) ? [...String(text).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]).join('\n') || text : text;
  const defaults = extractDefaults(code), options = extractOptions(code, file), required = extractRequired(code, { of: String(file).split(/[\\/]/).pop().replace(/\.[^.]+$/, '') }), types = extractTypes(code), holds = extractHolds(code), documented = extractDocumented(code), built = extractDefaultExpressions(code), commented = extractPropComments(code), gone = extractPropComments(code, retirementIn);
  const props = {}, above = /\.(vue|svelte)$/i.test(String(file)) ? new Map() : inheritedTypes(code, file);
  for (const p of extractProps(file, text)) {
    const e = {}, doc = documented.get(norm(p)), up = above.get(norm(p));
    if (defaults.has(norm(p))) e.default = defaults.get(norm(p));
    else if (doc?.default != null) e.default = doc.default;
    if (options.has(norm(p))) { e.options = [...options.get(norm(p))]; const open = openOf(options.get(norm(p))); if (open) e.open = open; }
    else if (doc?.options) e.options = doc.options;
    else if (up?.options && !types.has(norm(p))) { e.options = up.options; if (up.open) e.open = up.open; }
    const type = types.get(norm(p)) ?? doc?.type ?? up?.type;
    if (type) e.type = type;
    const h = holds.get(norm(p)) ?? (type ? codeHolds(type) : up?.holds ?? null);
    if (h && !e.options) e.holds = h;   // a choice among values is an option, not content it holds
    if (required.has(norm(p))) e.required = required.get(norm(p));
    // Its own comment, right above it, else what the component's comment says of it (@size {String} …).
    const said = commented.get(norm(p)) ?? doc?.description;
    if (said) e.description = said;
    if (gone.has(norm(p))) e.retired = gone.get(norm(p));
    if (e.default === undefined && built.has(norm(p))) e.defaultExpression = built.get(norm(p));
    props[p] = e;
  }
  // A prop its cva call gives it (VariantProps<typeof buttonVariants>): each axis with its options and cva's default,
  // and asChild, which a shadcn/ui component takes from Radix's Slot (shadcn.mjs). What the code says itself stays.
  if (/\b(cva|tv)\s*\(|VariantProps\s*</.test(code)) {
    // An axis is cva's: its options are the variants' keys and its default cva's (a key named `default` in the
    // variants would otherwise read as the prop's default, its classes and all). asChild keeps what the code says.
    for (const [p, e] of Object.entries(cvaProps(code))) props[p] = p === 'asChild' ? { ...e, ...props[p] } : { ...props[p], ...e };
  }
  // A state Radix sets from a prop the component passes on ({...props}) and its classes style (data-[state=checked]):
  // that prop, so the state is drawn and paired with Figma's (shadcn.mjs). What the code declares itself stays.
  for (const [p, e] of Object.entries(radixStateProps(code))) props[p] ??= e;
  const s = extractSlots(text);
  // What the one it hands everything to takes, it takes too: its own words of a prop stay.
  const on = handsOnTo(file, code, seen, text), shut = new Set([...(on?.fixed.keys() ?? [])].map(norm));
  if (on) {
    for (const [p, e] of Object.entries(on.api.props)) if (!shut.has(norm(p))) props[p] = { ...e, ...(on.starts.get(p) != null ? { default: on.starts.get(p) } : {}), ...props[p] };
    for (const n of on.api.slots.named) if (!shut.has(norm(n)) && ![...s.named].some((x) => norm(x) === norm(n))) s.named.add(n);
    if (on.api.slots.default && !shut.has('children')) s.hasDefault = true;
  }
  markValues(props, { text: written, file });
  const events = extractEvents(file, text, Object.keys(props));
  for (const e of on?.api.events ?? []) if (!shut.has(norm(e)) && !events.some((x) => norm(x) === norm(e))) events.push(e);
  const description = componentComment(file, text);
  return { props, slots: { named: [...s.named], default: s.hasDefault }, events, ...(description ? { description } : {}) };
}

// ── How far a reading reaches ─────────────────────────────────────────────────
// What the reading of one component file can prove, for whoever holds something else against it (a generated
// description, a page that fills a slot): a prop or a slot it did not find is only missing where nothing could have hidden
// it, and a value it found is only the component's where the file gives that prop one.
//   { unread: { props, slots }, may: { prop(name), slot(name) }, unsure(name, fact), selects? }
//   unread  why the component may take or hold more than was read (null when it cannot): a type or an object from another
//           file, a mixin, a base class from a package, a slot named when it runs
//   may     whether the code speaks of that name in another way than the reading takes (a plain field, slots.header)
//   unsure  whether the value read for that fact ('default' | 'options' | 'type' | 'required') may be another's
//   selects an Angular component's <ng-content> selects, as written
export function apiReach(file, text) {
  const ext = extname(String(file)).toLowerCase(), t = String(text ?? '');
  if (classKind(file, t)) {
    const c = classComponentApi(file, t), members = new Set([...c.members].map(norm));
    return { unread: c.unread, may: { prop: (n) => members.has(norm(n)), slot: () => false }, unsure: (n, fact) => c.unsure === true || (fact === 'default' && c.unsure.has(n)), ...(c.selects ? { selects: c.selects } : {}) };
  }
  if (ext === '.svelte' || !CODE_EXT.has(ext)) return { unread: { props: 'it is not a file read this far', slots: null }, may: { prop: () => true, slot: () => true }, unsure: () => true };
  const vue = ext === '.vue';
  const code = vue ? [...t.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]).join('\n') : t;
  const masked = maskCode(code), unsure = unsureFacts(code, masked, vue);
  const words = new Set((masked.match(/[A-Za-z_$][\w$]*/g) ?? []).map(norm));
  const slotWords = new Set([...t.matchAll(/\bslots\??\.([A-Za-z_$][\w$]*)/g)].map((m) => norm(m[1])));
  let props = null, slots = null;
  // The type or the object the props are written in: read whole when it is written here, and nothing else joins it.
  const typeWhy = (name) => {
    const d = new RegExp(`(?:interface|type)\\s+${esc(name)}\\b([^{;]*)\\{`).exec(masked);
    if (!d) return `its props type ${name} is not written in its file`;
    if (/\bextends\b|&|\b[A-Z]\w*\s*</.test(d[1])) return `its props type ${name} takes in others`;
    const end = d.index + d[0].length + bracedBody(code, masked, d.index + d[0].length - 1).length + 1;
    return /^\s*[&|]/.test(masked.slice(end)) ? `its props type ${name} takes in others` : null;
  };
  if (vue) {
    const models = [...masked.matchAll(/\bdefineModel\b[^(]*\(\s*(?:['"`]([\w-]+)['"`])?/g)].map((m) => norm(m[1] ?? 'modelValue'));
    const typed = /defineProps\s*<\s*([^\s{])/.exec(masked), named = /defineProps\s*<\s*([A-Za-z_$][\w$]*)\s*>/.exec(masked)?.[1];
    const object = [...masked.matchAll(/(?:defineProps\s*\(|[^.\w]props\s*:)\s*\{/g)].map((m) => bracedBody(code, masked, m.index + m[0].length - 1));
    if (/<script\b[^>]*\ssrc\s*=/i.test(t)) props = 'its script is in another file';
    else if (named) props = typeWhy(named);
    else if (typed) props = 'its props type takes in others';
    else if (/defineProps\s*<\s*\{/.test(masked) && /^\s*[&|]/.test((() => { const m = /defineProps\s*<\s*\{/.exec(masked), at = m.index + m[0].length; return masked.slice(at + bracedBody(code, masked, at - 1).length + 1); })())) props = 'its props type takes in others';
    else if (/defineProps\s*\(\s*[A-Za-z_$]|(?:^|[{,\n])\s*props\s*:\s*[A-Za-z_$]/.test(masked)) props = 'its props are written in another place';
    else if (object.some((b) => /\.\.\./.test(b))) props = 'its props take in others by name';
    else if (/(?:^|[{,\n])\s*(?:mixins|extends)\s*:/.test(masked)) props = 'it takes in a mixin or another component';
    const tpl = /<template\b([^>]*)>/i.exec(t);
    if (!tpl) slots = 'it has no template to read'; else if (/\ssrc\s*=/.test(tpl[1])) slots = 'its template is in another file';
    else if (/<slot\b[^>]*(?:\s:|\sv-bind:)name\s*=/.test(t) || /\bslots\s*\[/.test(t)) slots = 'a slot\'s name is only known when it runs';
    else if (/<slot\b[^>]*\sv-bind\s*=/.test(t)) slots = 'a slot takes its attributes when it runs';
    return { unread: { props, slots }, may: { prop: (n) => models.includes(norm(n)), slot: (n) => slotWords.has(norm(n)) }, unsure: (n, fact) => unsure.has(`${norm(n)}:${fact}`) };
  }
  const types = [...masked.matchAll(/(?:interface|type)\s+(\w*Props)\b/g)].map((m) => m[1]);
  if (!extractReact(code).size) props = 'no props could be read in it';
  else if (/\b(?:ComponentProps\w*|\w*HTMLAttributes|\w*HTMLProps|SVGProps|VariantProps)\b/.test(masked) || /\b\w*Props(?:<[^<>]*>)?\s*&|&\s*\w*Props\b/.test(masked)) props = 'its props type takes in others';
  else if (types.length) props = types.map(typeWhy).find(Boolean) ?? null;
  else if (/\}\s*:\s*[A-Z][\w$.]*/.test(masked)) props = `its props type ${/\}\s*:\s*([A-Z][\w$.]*)/.exec(masked)[1]} is not written in its file`;
  else if (/\.\.\.\s*[\w$]/.test(masked)) props = 'it passes on what it is given';
  // With a props type, what the type says is all of it; with none, any use of the name in the file may be the prop.
  return { unread: { props, slots: 'its content is given as props' }, may: { prop: (n) => n === 'children' || (!types.length && words.has(norm(n))), slot: () => true }, unsure: (n, fact) => unsure.has(`${norm(n)}:${fact}`) };
}

// The facts the text patterns may have taken from elsewhere in the file: a prop two places give different values, a value
// a variable of the same name holds, a list that goes on with a name from somewhere else ('s' | 'm' | Extra).
// → Set('name:fact')
function unsureFacts(code, masked, vue) {
  const out = new Set(), seen = new Map();
  const say = (name, fact, value) => { const k = `${norm(name)}:${fact}`; if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(String(value)); if (seen.get(k).size > 1) out.add(k); };
  // Defaults written where only a prop's can be: withDefaults, a props object's default, defaultProps.
  const own = new Set();
  for (const m of code.matchAll(/withDefaults\s*\([\s\S]*?,\s*\{([\s\S]*?)\}\s*\)/g)) for (const p of m[1].matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*${_LIT}`, 'g'))) { own.add(norm(p[1])); say(p[1], 'default', _unq(p[2])); }
  for (const m of code.matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*\\{[^{}]*\\bdefault\\s*:\\s*${_LIT}`, 'g'))) { own.add(norm(m[1])); say(m[1], 'default', _unq(m[2])); }
  for (const m of code.matchAll(/defaultProps\s*=\s*\{([\s\S]*?)\}/g)) for (const p of m[1].matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*:\\s*${_LIT}`, 'g'))) { own.add(norm(p[1])); say(p[1], 'default', _unq(p[2])); }
  // Else where the props are taken apart (function C({ size = 'm' }), const { size = 'm' } = defineProps()): one place
  // alone, and no variable of that name given another value beside it.
  const places = new Map();
  for (const m of masked.matchAll(vue ? /(?:const|let)\s*(\{)/g : /\(\s*(\{)/g)) {
    const open = m.index + m[0].length - 1, body = bracedBody(code, masked, open), after = masked.slice(open + body.length + 2);
    if (vue ? !/^\s*=\s*(?:withDefaults\s*\(\s*)?defineProps\b/.test(after) : !/^\s*[:,)]/.test(after)) continue;
    for (const n of new Set(idsFromDestructure(maskCode(body)).map(norm))) places.set(n, (places.get(n) ?? 0) + 1);
  }
  const outsideTags = code.replace(/<[A-Za-z][\w.]*(?:\s[^<>]*?)?\/?>/g, '<>');
  for (const m of outsideTags.matchAll(new RegExp(`([A-Za-z_$][\\w$]*)\\s*=\\s*${_LIT}`, 'g'))) {
    if (own.has(norm(m[1]))) continue;
    say(m[1], 'default', _unq(m[2]));
    if (places.get(norm(m[1])) !== 1) out.add(`${norm(m[1])}:default`);
  }
  for (const m of code.matchAll(/([A-Za-z_$][\w$]*)\s*\??\s*:\s*(?:\|\s*)?((?:['"`][^'"`]*['"`]\s*\|\s*)+['"`][^'"`]*['"`])(\s*\|\s*(?!undefined\b|null\b)[A-Za-z_$('"`])?/g)) {
    say(m[1], 'options', [...m[2].matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1]).sort().join('|'));
    if (m[3]) out.add(`${norm(m[1])}:options`);
  }
  for (const m of code.matchAll(/([A-Za-z_$][\w$]*)\s*\??\s*:\s*(string|boolean|number)\b\s*[;,\n}]/g)) say(m[1], 'type', m[2]);
  for (const m of code.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*\{[^{}]*\brequired\s*:\s*(true|false)/g)) say(m[1], 'required', m[2]);
  for (const m of masked.matchAll(/(?:interface|type)\s+\w*Props\b[^{;]*\{([\s\S]*?)\}/g)) for (const p of m[1].matchAll(/(?:^|[;,{\n])\s*(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*(\?)?\s*:/g)) say(p[1], 'required', !p[2]);
  return out;
}
