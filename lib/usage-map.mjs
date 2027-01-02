// usage-map.mjs - where each component lives: the next larger context to know before changing one.
//
// For each component: the products whose code uses it (how many files, how many times), the system's own pages that
// show it, the components it sits inside and the ones it holds (Figma's nesting, and what the code was seen to nest),
// and the Figma screens that draw it. The audit builds it once, from the files the catalog already walks, and writes it
// into each contract (livesIn) and the catalog; --query prints it and the differences list names it beside a component.
import { controlCenterOf } from './old-names.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { classUseCounts } from './class-use.mjs';
import { componentLinks, reachWords } from './component-links.mjs';
import { importLinker, isUseOf, squash } from './import-uses.mjs';
import { codeRoots } from './code-roots.mjs';
import { leftOutOfGit } from './made-pages.mjs';
import { slashed } from './shown-path.mjs';
import { strangeScript, strangePage, PAGE_LANGUAGES } from './files-read.mjs';
import { productDirsBeside, prototypeDirsBeside } from './system-beside.mjs';
import { appsInside } from './apps-inside.mjs';
import { isTestFile, isTestFolder, isStoryFile } from './test-files.mjs';

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const words = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// The product a file belongs to, by its full name: ds-config.json pluginDirs (a product in its own folder or repository),
// a products entry with a dir, or apps/<app> listed in paths.plugins, named as controlCenter.plugins names it, else the
// app's name in words; else the folder it sits in under apps/, plugins/, products/ or packages/ (a package that holds the
// system's own component files, systemFiles, or its theme is the system's). null for the system's own files and for the
// control center generated from them.
const PRODUCT_DIRS = /^(apps|plugins|products|packages)$/;
export function productResolver(ROOT, cfg = {}, { systemFiles = [] } = {}) {
  const named = controlCenterOf(cfg)?.plugins ?? [];
  const apps = cfg.paths?.plugins ?? [];
  const dirs = Object.entries(cfg.pluginDirs ?? {}).map(([app, d]) => [app, resolve(ROOT, d)]);
  // A product checked out beside the system counts as one whether or not anybody listed it (system-beside.mjs): a team
  // with a repository per piece of work clones each next to the system, and never edits the system's setup for it.
  for (const [app, d] of Object.entries(productDirsBeside(ROOT))) if (!dirs.some(([, x]) => x === d)) dirs.push([app, d]);
  const listed = Object.entries(cfg.products && typeof cfg.products === 'object' ? cfg.products : {})
    .map(([key, p]) => [p?.name ?? (Array.isArray(cfg.products) ? null : key), typeof p?.dir === 'string' && p.dir ? resolve(ROOT, p.dir) : null])
    .filter(([n, d]) => n && d);
  const nameOf = (app) => { const g = named.find((p) => p.match === app || p.key === app || (p.match && app.includes(p.match))); return g?.name ?? words(app); };
  // The theme is the system's too: a package that holds it is the system's, whether or not its components were found.
  const own = new Set([...systemFiles, ...[cfg.paths?.themeCSS ?? []].flat()].filter((f) => typeof f === 'string' && f).map((f) => resolve(ROOT, f)));
  // The control center is a page about the system, generated from it: its folder is never a product.
  const pages = (controlCenterOf(cfg)?.out ? [controlCenterOf(cfg).out] : ['apps/control-center/index.html', 'apps/styleguide/index.html']).map((p) => dirname(resolve(ROOT, p))).filter((d) => d !== resolve(ROOT));
  const holdsSystem = (d) => [...own].some((f) => f.startsWith(d + sep));
  const under = (abs, d) => abs === d || abs.startsWith(d + sep);
  let inside;
  return (abs) => {
    const dir = dirs.find(([, d]) => under(abs, d));
    if (dir) return nameOf(dir[0]);
    const product = listed.filter(([, d]) => under(abs, d)).sort((a, b) => b[1].length - a[1].length)[0];
    if (product) return product[0];
    const rel = relative(resolve(ROOT), abs).split(sep);
    const app = apps.find((a) => rel.some((part, i) => part === a && i > 0 && /^(apps|plugins|packages)$/.test(rel[i - 1])));
    if (app) return nameOf(app);
    if (pages.some((d) => under(abs, d))) return null;
    // An app or a package of its own nobody listed: named by its folder.
    const at = rel.findIndex((part, i) => PRODUCT_DIRS.test(part) && i + 2 < rel.length);
    // One kept in any other folder is known by what it installs (apps-inside.mjs).
    if (at < 0) { const d = Object.values(inside ??= appsInside(ROOT)).find((x) => under(abs, x)); return d && !holdsSystem(d) ? nameOf(basename(d)) : null; }
    if (rel.slice(0, at).includes('..')) return null;
    const folder = rel[at + 1];
    if (rel[at] === 'packages' && holdsSystem(resolve(ROOT, ...rel.slice(0, at + 2)))) return null;
    return nameOf(folder);
  };
}

// Where the files outside every product are counted: the project itself (the system's own pages, or the one app the
// project is). Never null, so a reader always has a name; own says it is not another product.
export const THIS_PROJECT = 'this project';

// The markup files a component can be used in: the products' code and the system's own pages ({ file, text, product,
// productName }), the same walk the catalog's real examples read. product: true for a file in a product's own root.
// A custom element's tag written as markup: <acme-switch …>, and an Angular component, whose template may choose the
// system's components by an attribute alone (<button acme-button>).
const CUSTOM_TAG = /<[a-z][a-z0-9]*-[a-z0-9-]*[\s/>]|@Component\s*\(/;
// Each file also carries, read only when asked, what its tags lead to through its imports (import-uses.mjs): links,
// the system's components it uses, its own components of the same names and the uses it could not follow, and
// installed, the system's package and version its project has. definedIn: { name: the component's own file }.
// The list also carries `missed`: the files that can use a component and did not get in, each with why (files-read.mjs):
// one that cannot be opened, one past the walk's own limits (ds-config.json usage.depth and usage.files), one in a
// language or a style of writing the reader does not know.
const MARKUP_FILE = /\.(jsx|tsx|vue|svelte|mdx|html?)$/i;
const BEYOND = 24;   // how deep the files past the limit are still counted, never read
// then: one product's folder as one of its commits held it (usage-days.mjs): { dir, list(folder), io, productOf, shared,
// tags }. Only that folder is walked, by the same rules, and only what can use a component is kept: nothing is said of
// the files that could not be read, which is today's to say.
export function productFiles(ROOT, cfg = {}, { limit = null, systemFiles = [], definedIn = {}, read = (p) => readFileSync(p, 'utf8'), then = null } = {}) {
  const whole = (v, or) => (Number.isInteger(v) && v > 0 ? v : or);
  const most = limit ?? whole(cfg.usage?.files, 4000), deepest = whole(cfg.usage?.depth, 8);
  const roots = then ? [null, then.dir] : codeRoots(ROOT, cfg);
  const productOf = then?.productOf ?? productResolver(ROOT, cfg, { systemFiles: [...systemFiles, ...Object.values(definedIn ?? {}).filter(Boolean)] });
  let linker = null;
  const linkerOf = () => (linker ??= importLinker(ROOT, cfg, { systemFiles, definedIn, productOf, ...(then ? { io: then.io, shared: then.shared } : {}) }));
  // A prototype's files are its own kind of use, never a product's (system-beside.mjs): the ones beside the system, by
  // their folder, and the ones in the system's own prototype folder, by their file.
  const protoDirs = then ? [] : Object.entries(prototypeDirsBeside(ROOT));
  const protoHere = resolve(ROOT, cfg.prototype?.dir ?? 'prototypes');
  const prototypeOf = (p) => { const b = protoDirs.find(([, d]) => p === d || p.startsWith(d + sep)); if (b) return b[0]; return p.startsWith(protoHere + sep) ? p.slice(protoHere.length + 1).split(sep)[0].replace(/\.[^.]+$/, '') : null; };
  const writesTags = (p, text) => { if (!then) return CUSTOM_TAG.test(text); const had = then.tags.get(p); if (had?.text === text) return had.is; const is = CUSTOM_TAG.test(text); then.tags.set(p, { text, is }); return is; };
  const files = [], missed = [];
  const entry = (p) => { const proto = prototypeOf(p); return { file: slashed(relative(ROOT, p)), productName: proto ? null : productOf(p), ...(proto ? { prototype: proto } : {}) }; };
  const miss = (p, at) => missed.push({ ...entry(p), at });
  // Each root has the whole limit: one large product never leaves the next one unread.
  let before = 0;
  const walk = (dir, product, built, depth = 0) => {
    // Past a limit nothing is read, only counted, so what was left out is said with the setting that takes it in.
    const past = depth > deepest ? { cause: 'limit', setting: 'depth', need: depth } : files.length - before > most ? { cause: 'limit', setting: 'files', need: null } : null;
    if (depth > Math.max(BEYOND, deepest)) return;
    let list;
    try { list = then ? then.list(dir) : readdirSync(dir, { withFileTypes: true }); } catch (e) { if (/^(EACCES|EPERM)$/.test(e?.code)) miss(dir, { cause: 'unopened' }); return; }
    for (const e of list) {
      if (e.name.startsWith('.') || /^(node_modules|dist|build|coverage|out|style-?guide)$/.test(e.name) || (e.isDirectory() && isTestFolder(e.name))) continue;
      const p = join(dir, e.name);
      if (built.has(p)) continue;   // what the product builds and leaves out of its repository
      if (e.isDirectory()) walk(p, product, built, depth + 1);
      else if (MARKUP_FILE.test(e.name) && !isTestFile(p) && !/\.min\./.test(e.name)) {
        if (past) { if (!isStoryFile(p)) miss(p, past); continue; }
        try { files.push({ ...entry(p), text: read(p), product }); } catch { miss(p, { cause: 'unopened' }); }
      } else if (/\.[mc]?[jt]s$/i.test(e.name) && !isTestFile(p) && !isStoryFile(p) && !/\.(config|d)\.[mc]?[jt]s$/i.test(e.name) && !/\.min\./.test(e.name)) {
        // A script writes components too where it holds markup: a Lit html`…` template, an Angular component's own
        // template, what a page writes into innerHTML. Only one that writes a custom element's tag is read.
        let text; try { text = read(p); } catch { miss(p, { cause: 'unopened' }); continue; }
        if (writesTags(p, text)) { if (past) miss(p, past); else files.push({ ...entry(p), text, product }); }
        else if (!then) { const s = strangeScript(e.name, text); if (s) miss(p, { cause: 'syntax', ...s }); }
      } else if (!then && PAGE_LANGUAGES.test(e.name)) {
        let text; try { text = read(p); } catch { miss(p, { cause: 'unopened' }); continue; }
        const s = strangePage(e.name, text); if (s) miss(p, { cause: 'syntax', ...s });
      }
    }
  };
  // The files setting that takes in every one the walk left out of a root, rounded up so the next few files do not pass it.
  roots.forEach((r, i) => {
    if (r == null) return;
    const was = missed.length; before = files.length;
    walk(r, i > 0, i && !then ? leftOutOfGit(r) : new Set());
    const out = missed.slice(was).filter((m) => m.at.setting === 'files'), need = Math.ceil((files.length - before + out.length + 1) / 1000) * 1000;
    for (const m of out) m.at = { ...m.at, need };
  });
  // A page built from a source beside it (ui.html from ui.src.html) is the same use: only the source is counted.
  const have = new Set(files.map((f) => f.file));
  const out = files.filter((f) => !have.has(f.file.replace(/\.(\w+)$/, '.src.$1')));
  Object.defineProperty(out, 'missed', { enumerable: false, value: missed });
  Object.defineProperty(out, 'drawsTag', { enumerable: false, value: (tag) => { try { return linkerOf().drawsTag(tag); } catch { return false; } } });
  for (const f of out) {
    let links, installed;
    Object.defineProperty(f, 'links', { enumerable: false, get() { if (links === undefined) { try { links = linkerOf().linksOf(f.file, f.text); } catch { links = null; } } return links; } });
    Object.defineProperty(f, 'installed', { enumerable: false, get() { if (installed === undefined) { try { installed = f.productName ? linkerOf().installedOf(f.file) : null; } catch { installed = null; } } return installed; } });
  }
  return out;
}

// How many times a file uses a component: its tag (<Chip …>, <chip-x> in a template), and its class put on an element.
// A custom element's tag (acme-switch: a Lit or a plain Web Component, an Angular selector) is the same in every file
// that writes markup, a page, an Angular template or a Lit html`…` alike, so it is counted in all of them.
// links: the file's own reading of its imports (import-uses.mjs). Where it has one, a tag the file imports is counted
// only when its import leads to this component (`<Btn>` for the system's Button, never the product's own <Button>),
// an Angular selector or a registered tag counts where the system's own file declares it, and the tag's name is
// counted as before only for a tag no import names or one whose import could not be followed. defined: the
// component's own file, so a file named apart from it (HbButton.vue for button) still matches.
// byImport: a product read on its own, from its repository. In a React file a component arrives by its import and nothing
// else: a tag no import there names is the file's own or its site's (a help page's <Row>), and a class spelled like the
// component is the product's own word, so neither is a use. A tag it makes itself from a load (lazy, require) still is.
// A file's uses, those of the same thing together with how many times: each component in turn is asked of these.
const alike = new WeakMap();
function likeUses(links) {
  if (!alike.has(links)) {
    const by = new Map();
    for (const u of links.uses) { const k = JSON.stringify([u.name, u.tag, u.file, u.exported, u.part, u.within]), had = by.get(k); if (had) had.times++; else by.set(k, { u, times: 1 }); }
    alike.set(links, [...by.values()]);
  }
  return alike.get(links);
}
// Every tag a text opens, with how many times: asked for each component in turn, so the last text's are kept.
let tagged = { text: null, counts: null };
function tagCounts(text) {
  if (tagged.text === text) return tagged.counts;
  const counts = new Map();
  for (const m of text.matchAll(/<([^\s/<>]+)(?=[\s/>])/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  tagged = { text, counts };
  return counts;
}
export function usesIn(name, cls, file, text, counts = null, links = null, defined = null, beside = null, byImport = false) {
  let n = 0;
  const imported = byImport && !!links && /\.(jsx|tsx|mdx|js)$/i.test(file) && /\.(jsx|tsx|[mc]?js)$/i.test(String(defined ?? ''));
  const loads = (tag) => (links.unfollowed ?? []).some((u) => u.local === tag) || new RegExp(`\\b${esc(tag)}\\b[^=;\\n]{0,80}=[^;\\n]{0,80}\\b(?:require|import|lazy|dynamic|loadable)\\b`).test(text);
  const kebab = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  const element = /^[a-z][a-z0-9]*-[a-z0-9-]*$/.test(name);
  const covered = links?.covered ?? null;
  const count = (form) => (covered?.has(form) ? 0 : /[\s/<>]/.test(form) ? (text.match(new RegExp(`<${esc(form)}(?=[\\s/>])`, 'g')) ?? []).length : tagCounts(text).get(form) ?? 0);
  if (links) for (const { u, times } of likeUses(links)) if (isUseOf(u, name, defined, beside) && !(u.within && squash(u.name) === squash(name))) n += times;   // one foldout is one use, however many of its parts it has
  if (/\.(jsx|tsx|vue|svelte|mdx)$/i.test(file)) {
    const tag = name.charAt(0).toUpperCase() + name.slice(1);
    const tags = element ? 0 : count(tag);
    if (tags && (!imported || loads(tag))) n += tags;
    if ((/\.(vue|svelte)$/i.test(file) || element) && kebab.includes('-')) n += count(kebab);
  } else if (element && /\.(html?|[mc]?[jt]s)$/i.test(file)) n += count(name);
  const c = cls ? String(cls).match(/^[.#]?([A-Za-z][\w-]*)/)?.[1] : null;
  if (c && !imported) n += (counts ?? classUseCounts(text)).get(c) ?? 0;
  return n;
}

// names: the system's components · files: productFiles(…) · classFor: name → its class · composition: Figma's nesting
// ({ parent: [child] }) · codeNesting: the code snapshot's nesting ({ parent: { contains: { child } } }) · screens: the
// screen components snapshot ({ screens: { id: { name, components: { name: count } } } }) · builtFrom: what each
// component is built from (built-from.mjs builtFromAll). It is the answer for every component it names: Figma's nesting
// and the page's are read only for one it does not. What Figma alone nests is kept apart (insideInFigma), since a change
// in Figma still reaches it; holdsUnread says why a list may be short.
// → { <name>: { products: [{ name, files, uses, own? }], prototypes: [{ name, files, uses }], files: [{ file, uses, product?, prototype? }],
//   inside: [], holds: [], holdsUnread?, insideInFigma?: [], screens: [{ screen, count }], unfollowed?: [{ file, line, why, product? }] } }
//   A product's entry also says package and version (or wants, the range it asks for) when its imports lead to the
//   system's package. unfollowed: the uses of it whose import could not be followed, each with why.
//   With builtFrom it also carries builtFrom, usedBy, reach, loop and unused (component-links.mjs), and beside: what its
//   own stories show with it, never counted as a link. slots, templates, inFigma: slotDefaults, templatesOf and the
//   components Figma has.
//   own: the files outside every product and prototype, named this project. A prototype's use is never a product's.
// definedIn: { <name>: its own code file }, so a file named with a prefix (HbButton.vue for button) is still its definition.
const plain = (f) => String(f).replaceAll('\\', '/').replace(/^\.\//, '');
const sameFile = (a, b) => !!b && plain(a).endsWith(plain(b));
const ownFile = (a, b) => !!b && sameFile(String(a).replace(/\.[^./]+$/, ''), String(b).replace(/\.[^./]+$/, ''));
// How many times one file uses each of the components, a component's own files never a use of it: the one count behind
// every number of uses, today's and any earlier day's (usage-days.mjs). say(name, uses) is called for each it uses.
export function fileUses(names, f, { cls = {}, definedIn = {}, sharing = sharingOf(definedIn), byImport = false } = {}, say) {
  const base = squash(f.file.split('/').pop().replace(/\.[^.]+$/, '')), links = f.links ?? null;
  // Its own definition, and the files beside it that are its own (an Angular component's .html template, written with its
  // own class on its element, was counted as a product using it).
  const at = plain(f.file), bare = at.replace(/\.[^./]+$/, ''), own = new Set();
  for (const [file, l] of sharing) if (at.endsWith(plain(file)) || bare.endsWith(plain(file).replace(/\.[^./]+$/, ''))) for (const n of l) own.add(n);
  let counts = null;
  for (const name of names) {
    if (own.has(name) || base === squash(name)) continue;
    const uses = usesIn(name, cls[name] ?? null, f.file, f.text, counts ??= classUseCounts(f.text), links, definedIn[name], sharing.get(definedIn[name]), byImport);
    if (uses) say(name, uses);
  }
}
// The components one file holds, for each file that holds several.
const sharingOf = (definedIn) => { const out = new Map(); for (const [n, f] of Object.entries(definedIn ?? {})) if (f) out.set(f, [...(out.get(f) ?? []), n]); return out; };

// onUse(name, file, uses): called for each file that uses each, all of them, where files keeps the twelve that use it most.
export function usageMap(names, { files = [], classFor = null, composition = {}, codeNesting = {}, screens = {}, definedIn = {}, builtFrom = null, byImport = false, onUse = null, slots = {}, templates = {}, inFigma = [], accepted = [], groups = [] } = {}) {
  const known = new Set(names);
  const out = Object.fromEntries(names.map((n) => [n, { products: [], prototypes: [], files: [], inside: [], holds: [], screens: [], unfollowed: [] }]));
  const cls = Object.fromEntries(names.map((n) => [n, classFor ? classFor(n) : null])), sharing = sharingOf(definedIn);
  const byProduct = Object.fromEntries(names.map((n) => [n, new Map()])), byPrototype = Object.fromEntries(names.map((n) => [n, new Map()]));
  const elsewhere = new Set();
  const spelled = new Map(); for (const n of names) spelled.set(squash(n), [...(spelled.get(squash(n)) ?? []), n]);
  for (const f of files) {
    const links = f.links ?? null, base = squash(f.file.split('/').pop().replace(/\.[^.]+$/, ''));
    // A use of a component whose import could not be followed is listed with why, never left to read as no use.
    for (const u of links?.unfollowed ?? []) for (const name of spelled.get(squash(u.name)) ?? []) {
      if (base === squash(name) || sameFile(f.file, definedIn[name]) || ownFile(f.file, definedIn[name])) continue;
      out[name].unfollowed.push({ file: f.file, line: u.line, why: u.why, ...(f.productName ? { product: f.productName } : {}) });
    }
    fileUses(names, f, { cls, definedIn, sharing, byImport }, (name, uses) => {
      onUse?.(name, f, uses);
      if (!f.productName && !f.prototype && !isStoryFile(f.file, { text: f.text })) elsewhere.add(name);
      out[name].files.push({ file: f.file, uses, ...(f.productName ? { product: f.productName } : {}), ...(f.prototype ? { prototype: f.prototype } : {}) });
      if (f.prototype) { const q = byPrototype[name].get(f.prototype) ?? { name: f.prototype, files: 0, uses: 0 }; q.files++; q.uses += uses; byPrototype[name].set(f.prototype, q); return; }
      const key = f.productName ?? '';
      const p = byProduct[name].get(key) ?? { name: f.productName ?? THIS_PROJECT, files: 0, uses: 0, ...(f.productName ? {} : { own: true }) };
      p.files++; p.uses += uses; byProduct[name].set(key, p);
      // Which of its named parts, and how many of each (part-groups.mjs).
      const placed = (part, n = 1) => { p.parts ??= {}; p.parts[part] = (p.parts[part] ?? 0) + n; }, held = (links?.uses ?? []).filter((u) => u.part && squash(u.name) === squash(name));
      for (const u of held) placed(u.part);
      // Parts that are elements of their own (Lit, a plain custom element) are written with no import to follow: by their tags.
      if (!held.length) for (const part of groups.find((g) => squash(g.name) === squash(name))?.parts ?? []) { const n = /^[a-z][a-z0-9]*-[a-z0-9-]*$/.test(part.call) ? tagCounts(f.text).get(part.call) : 0; if (n) placed(part.name, n); }
      // The package it comes from and the version that product has installed (or asks for), where its imports say.
      const from = links?.uses.find((u) => u.pkg)?.pkg, inst = f.productName && from ? f.installed : null;
      if (inst && !p.package) { p.package = inst.package; if (inst.version) p.version = inst.version; else if (inst.wants) p.wants = inst.wants; if (inst.is) p.is = inst.is; }
    });
  }
  for (const name of names) {
    out[name].products = [...byProduct[name].values()].sort((a, b) => !!a.own - !!b.own || b.uses - a.uses);
    out[name].prototypes = [...byPrototype[name].values()].sort((a, b) => b.uses - a.uses);
    out[name].files.sort((a, b) => b.uses - a.uses || a.file.localeCompare(b.file));
    out[name].files = out[name].files.slice(0, 12);
    out[name].unfollowed = out[name].unfollowed.slice(0, 12);
    if (!out[name].unfollowed.length) delete out[name].unfollowed;
  }
  // The next larger context: the components it sits inside, and the ones it holds. An icon is not a component here.
  const isComp = (n) => known.has(n) && !/^icon[-/ ]/i.test(n);
  const add = (parent, child) => {
    if (!out[parent].holds.includes(child)) out[parent].holds.push(child);
    if (!out[child].inside.includes(parent)) out[child].inside.push(parent);
  };
  const nest = (parent, child) => {
    if (parent === child || !isComp(parent) || !isComp(child)) return;
    if (!builtFrom?.[parent]) return add(parent, child);
    if (!builtFrom[parent].uses.includes(child) && !out[child].insideInFigma?.includes(parent)) (out[child].insideInFigma ??= []).push(parent);
  };
  for (const [parent, b] of Object.entries(builtFrom ?? {})) if (out[parent]) {
    for (const child of b.uses) if (child !== parent && known.has(child)) add(parent, child);
    if (b.unread) out[parent].holdsUnread = b.unread;
  }
  for (const [parent, list] of Object.entries(composition ?? {})) if (!parent.startsWith('_') && Array.isArray(list)) for (const child of list) nest(parent, child);
  for (const [parent, seen] of Object.entries(codeNesting ?? {})) if (!builtFrom?.[parent]) for (const child of Object.keys(seen?.contains ?? {})) nest(parent, child);
  for (const s of Object.values(screens?.screens ?? {})) {
    for (const [name, count] of Object.entries(s?.components ?? {})) if (out[name]) out[name].screens.push({ screen: s.name ?? s.plugin ?? '?', count });
  }
  // What each is built from and what uses it, every link with where it was read, and how far a change reaches.
  if (builtFrom) {
    const places = Object.fromEntries(names.map((n) => [n, {
      products: out[n].products.filter((p) => !p.own).map((p) => p.name), prototypes: out[n].prototypes.map((p) => p.name), templates: templates[n] ?? [],
      elsewhere: elsewhere.has(n) || out[n].screens.length > 0, notFollowed: !!out[n].unfollowed,
    }]));
    for (const [n, l] of Object.entries(componentLinks(names, { builtFrom, composition, slots, inFigma, accepted, places, filesNotRead: !!files.missed?.length }))) Object.assign(out[n], l);
    for (const n of names) { const b = (builtFrom[n]?.beside ?? []).filter((c) => known.has(c)); if (b.length) out[n].beside = b; }
  }
  for (const u of Object.values(out)) { u.inside.sort(); u.holds.sort(); u.insideInFigma?.sort(); u.screens.sort((a, b) => b.count - a.count); }
  return out;
}

// The usage as lines to read: where it lives, what it sits inside and holds, and the Figma screens that draw it.
// reading: how much of the products' code was read (files-read.mjs), said under the count it is the count of.
export function usageLines(u, { indent = '  ', reading = null } = {}) {
  if (!u) return [];
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const where = (u.products ?? []).map((p) => `${p.name ?? THIS_PROJECT} (${n(p.files, 'file', 'files')}, ${n(p.uses, 'use', 'uses')}${p.package ? `, ${p.package}${p.version ? ` ${p.version}` : p.wants ? ` ${p.wants}` : ''}${p.is ? `, ${p.is}` : ''}` : ''})`);
  const lines = [`${indent}lives in: ${where.length ? where.join(' · ') : 'no product code uses it yet'}`];
  const parts = {}; for (const p of u.products ?? []) for (const [k, n] of Object.entries(p.parts ?? {})) parts[k] = (parts[k] ?? 0) + n;
  if (Object.keys(parts).length) lines.push(`${indent}its parts used: ${Object.entries(parts).map(([k, n]) => `${k} ${n}`).join(' · ')}`);
  if (reading) lines.push(`${indent}files read: ${reading.unread ? `${reading.products.map((p) => `${p.name} ${p.unread ? `${p.read} of ${p.read + p.unread}` : `all ${p.read}`}`).join(' · ')}. ${reading.unread} not read, so this may miss a use: the last audit says why` : `all ${reading.read}`}`);
  if (u.prototypes?.length) lines.push(`${indent}in prototypes: ${u.prototypes.map((p) => `${p.name} (${n(p.files, 'file', 'files')}, ${n(p.uses, 'use', 'uses')})`).join(' · ')}`);
  if (u.unfollowed?.length) lines.push(`${indent}not followed: ${u.unfollowed.slice(0, 3).map((x) => `${x.file}:${x.line} (${x.why})`).join(' · ')}${u.unfollowed.length > 3 ? ` · ${u.unfollowed.length - 3} more` : ''}`);
  if (u.inside?.length) lines.push(`${indent}inside: ${u.inside.join(', ')}`);
  if (u.insideInFigma?.length) lines.push(`${indent}inside, in Figma only: ${u.insideInFigma.join(', ')}`);
  if (u.holds?.length || u.holdsUnread) lines.push(`${indent}holds: ${u.holds?.length ? u.holds.join(', ') : 'not known'}${u.holdsUnread ? ` (may be short: ${u.holdsUnread})` : ''}`);
  const reach = reachWords(u.reach), loop = u.loop ? ` · in a loop: ${u.loop.path.join(' > ')}${u.loop.in === 'figma' ? ' (in Figma)' : ''}` : '';
  const short = u.reach?.notRead ? ` (may be more: ${n(u.reach.notRead, 'component', 'components')} could not be read whole)` : '';
  if (u.reach) lines.push(`${indent}a change reaches: ${reach ? `${reach}${short}` : u.unused ? `nothing read uses it${u.unused === 'not known' ? ', and not everything could be read' : ''}` : 'no other component'}${loop}`);
  const only = (side) => [...(u.builtFrom ?? []), ...(u.usedBy ?? [])].filter((l) => l.only === side).map((l) => l.name);
  if (only('figma').length) lines.push(`${indent}linked in Figma, not in code: ${only('figma').join(', ')}`);
  if (only('code').length) lines.push(`${indent}linked in code, not in Figma: ${only('code').join(', ')}`);
  if (u.screens?.length) lines.push(`${indent}on Figma screens: ${u.screens.map((s) => `${s.screen} (${s.count})`).join(' · ')}`);
  return lines;
}
