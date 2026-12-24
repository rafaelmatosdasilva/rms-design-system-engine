// unrecorded.mjs - a component outside the system that matches one of the system's, and that nothing has recorded.
//
// A difference from the system is either explained and findable (a decision, a difference kept on purpose, a request)
// or it is not. The second kind has no finding to raise it: a product's own card works, passes its checks and is
// copied again the next time somebody needs one. This lists those, apart from the findings, each with how old it is
// and how many copies there are, so the first question is to record it or to remove it. It asks nobody anything and
// never fails a run.
//
// Saying it wrongly costs more than missing one, so a copy is listed only when all of these hold:
//   it matches   by its name (likeOf) and by how it is built, or, under another name, by most of its lines or of its
//                styles. A name alone is never enough: two teams both have a Card that has nothing to do with the other.
//   it is apart  it does not draw the system's component: one that does is a wrapper, read elsewhere (gone-around.mjs).
//   it is old    LEAST_RELEASES releases of the system came out since it was added, by git's own dates. A system with
//                fewer dated releases than that is counted in days (LEAST_DAYS). With no history to read, its age is
//                said to be not known, never guessed.
//   no record    no standing decision, kept difference or request is about it (recordOf).
// Nobody is named from the history: only its dates are read.
//
//   shapeOf(file, text, { read })               → { props, element, cls } how a component is built, in any framework
//   sameBuild(own, system)                      → [why] what the two share, empty when it is too little to say
//   linesOf(text, names)                        → Set of the lines that say something, its own names taken out
//   recordOf(copy, { decisions, requests })     → what recorded it, or null
//   addedAt(dir, file, { only })                → { at } | { fresh: true } | { why } from git
//   groupCopies(copies, { versions, today })    → [row] one a system component, the oldest first
//   projectUnrecorded(ROOT, cfg)                → { rows, recorded, recent, nameOnly, ... }
//   keepable(result)                            → the copies as --keep picks them
//   unrecordedLines(result)                     → the lines of the full check
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { slashed } from './shown-path.mjs';
import { ALIASES, likeOf, ownComponents, versionsOf } from './product-departures.mjs';
import { isUseOf } from './import-uses.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
import { textComponentApi, rootClassOf } from './component-source.mjs';
import { templateOf } from './class-components.mjs';
import { keptKey } from './kept.mjs';

export const FILE = 'unrecorded.json';
export const LEAST_RELEASES = 3, LEAST_DAYS = 90;
export const KEPT_CHECK = 'unrecorded-copy';
const CMD = 'rms-design-system-engine';
const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const uniq = (l) => [...new Set(l)];
const readOr = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
const andList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
const wordsOf = (t) => ` ${String(t ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
const says = (text, name) => { const w = wordsOf(name); return w.trim().length > 1 && text.includes(w); };

// ── how a component is built ──
// What every component takes, whatever it is for: sharing one of these says nothing.
const ANY_PROP = new Set(['class', 'classname', 'style', 'id', 'key', 'ref', 'children', 'slot', 'testid', 'datatestid', 'aschild', 'as']);
// An element any component may be built on: sharing one of these says nothing either.
const ANY_ELEMENT = new Set(['div', 'span', 'section', 'article', 'header', 'footer', 'main', 'p', 'ul', 'li', 'svg', 'path']);
const NOT_ELEMENT = new Set(['template', 'slot', 'component', 'ng-content', 'ng-container', 'ng-template', 'style', 'script', 'transition', 'teleport']);

// The markup a component draws, in any framework.
function markupOf(file, text, read) {
  const t = String(text ?? '');
  if (/\.vue$/i.test(file)) return /<template[^>]*>([\s\S]*)<\/template>/.exec(t)?.[1] ?? '';
  const cls = templateOf(file, t, read);
  if (cls) return cls;
  if (/\.(jsx|tsx|js)$/i.test(file)) return t.slice(Math.max(0, t.search(/\breturn\b|=>\s*\(?\s*</)));   // past its types: Array<string> is no element
  return '';
}

export function shapeOf(file, text, { read = null } = {}) {
  let props = {};
  try { props = textComponentApi(file, text).props ?? {}; } catch { /* its props are not readable: built from the rest */ }
  let element = null;
  for (const m of markupOf(file, text, read).matchAll(/<([a-z][a-z0-9]*)(?=[\s/>])([^>]*)/g)) {
    if (NOT_ELEMENT.has(m[1])) continue;
    element = /\srole\s*=\s*["']([a-z]+)["']/.exec(m[2])?.[1] ?? m[1];
    break;
  }
  let cls = null;
  try { cls = rootClassOf(file, text); } catch { /* none read */ }
  return { props: uniq(Object.keys(props).map(squash)).filter((p) => p && !ANY_PROP.has(p)), said: Object.fromEntries(Object.keys(props).map((p) => [squash(p), p])), element, cls };
}

// Two components of the same name: are they the same thing? Two props or more alike, at least half of the shorter
// list, or the same telling element (a button, a table, a dialog) with a prop in common, or with none on either side.
export function sameBuild(own, system) {
  if (!own || !system) return [];
  const both = own.props.filter((p) => system.props.includes(p));
  const few = Math.min(own.props.length, system.props.length);
  const element = own.element && own.element === system.element && !ANY_ELEMENT.has(own.element);
  const props = both.length >= 2 && both.length / few >= 0.5;
  if (!props && !(element && (both.length || (!own.props.length && !system.props.length)))) return [];
  return [...(both.length ? [`takes the same ${andList(both.slice(0, 4).map((p) => system.said?.[p] ?? p))}`] : []), ...(element ? [`is built on the same ${system.element}`] : [])];
}

// A file's lines that say something, its own names and quotes taken out, so ShopCard and AcmeCard compare as one.
// What a framework makes every file say (a class's head, its registration, an empty render) is no line of its own.
const FRAME = /^(import\b|<\/|export default \{$|<(template|style|script)[^>]*>$|(export )?(default )?(abstract )?class\b|@Component\(|@customElement\(|customElements\.define\(|constructor\(|super\(|(connectedCallback|disconnectedCallback|render|setup|ngOnInit)\(.*\{$|return \($)/;
export function linesOf(text, names = []) {
  // A comment leaves a space, so what stood on either side of it never joins into another one.
  let t = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/(^|\s)\/\/[^\n]*/g, '$1');
  for (const n of uniq(names.filter(Boolean)).sort((a, b) => b.length - a.length)) {
    const parts = String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (parts.length) t = t.replace(new RegExp(`(?<![A-Za-z0-9])(?:[a-z][a-z0-9]*-)?${parts.map(esc).join('[-_ ]?')}(?![a-z0-9])`, 'gi'), '¤');
  }
  const out = new Set();
  for (const l of t.split('\n')) {
    const s = l.trim().replace(/\s+/g, ' ').replace(/["'`]/g, '"').replace(/[;,]$/, '');
    if (s.length >= 8 && /[a-z]/i.test(s) && !FRAME.test(s)) out.add(s);
  }
  return out;
}
const LEAST_LINES = 6;
export const NAMED_LINES = 0.6, OTHER_LINES = 0.7;   // of the longer of the two: under the same name, and under another
const alike = (a, b) => { if (Math.min(a.size, b.size) < LEAST_LINES) return 0; let n = 0; for (const l of a) if (b.has(l)) n++; return n / Math.max(a.size, b.size); };

// ── what recorded it ──
// A decision that is about the copy: it names its file, or its own name where that is not a word the system uses too,
// or it is about the system's component and names the product, or says that somebody has their own. One replaced or
// withdrawn since records nothing, and neither does what the engine only proposed.
const STANDS = (d) => d && !d.replaced && !d.withdraws && !['rule', 'proposed', 'overruled', 'checked'].includes(d.kind);
const ownWords = (likes) => new RegExp(`\\b(forks?|forked|copied|duplicates?|cop(y|ies) of|own (version|component|copy|${likes.map((n) => esc(wordsOf(n).trim())).join('|')}))\\b`);
export function recordOf(copy, { decisions = [], requests = [], commonNames = [], likes = [copy.like] } = {}) {
  const base = copy.file.split('/').slice(-2).join('/');
  const plain = new Set([copy.like, ...commonNames, ...ALIASES.flat()].map(squash));
  const names = (copy.names ?? [copy.name]).filter((n) => !plain.has(squash(n)));
  for (const d of decisions) {
    if (!STANDS(d)) continue;
    const raw = [d.title, d.what, d.why, d.said, d.context, ...(d.ruledOut ?? [])].filter(Boolean).join(' · ');
    if (raw.includes(copy.file) || (raw.includes(base) && says(wordsOf(raw), copy.product))) return { by: 'decision', what: d.title ?? d.what };
    // A copy kept through this list is kept by its file, so another copy is still said, in
    // that product or in the next, also where the decision page written for it is what is read.
    if (raw.includes(KEPT_CHECK)) continue;
    const text = wordsOf(raw);
    if (names.some((n) => says(text, n))) return { by: 'decision', what: d.title ?? d.what };
    if (likes.some((n) => squash(d.component) === squash(n) || says(text, n)) && (says(text, copy.product) || ownWords(likes).test(text))) return { by: 'decision', what: d.title ?? d.what };
  }
  for (const r of requests) {
    const text = wordsOf(r.need);
    if (names.some((n) => says(text, n))) return { by: 'request', what: r.need };
    if (likes.some((n) => says(text, n)) && ((r.kind ?? 'component') === 'component' || (r.asked ?? []).some((a) => squash(a) === squash(copy.product) || a === copy.file))) return { by: 'request', what: r.need };
  }
  return null;
}

// ── how old it is ──
// Git's own variables point a command run inside a hook at another repository: never passed on.
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX|COMMON_DIR|OBJECT_DIRECTORY)$/.test(k)));
const gitIn = (dir) => (args) => { const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8', timeout: 20000, maxBuffer: 32 * 1024 * 1024, env: GIT_ENV }); return r.status === 0 ? String(r.stdout) : null; };

// When a file (or, with only, the words that name one component in it) came into the product, followed through its
// renames. fresh: written and not committed yet. why: its age cannot be told, with the reason.
export function addedAt(dir, file, { only = null, git = gitIn(dir) } = {}) {
  if (git(['rev-parse', '--is-inside-work-tree'])?.trim() !== 'true') return { why: 'no git history' };
  // Git's own --follow takes a file made by copying another for the same file, and would give a new copy the age of the
  // one it was copied from. So only a rename is followed: the commit that added this path took the old one away.
  let path = file, first = null;
  for (let hop = 0; hop < 20; hop++) {
    const log = git(['log', ...(only ? [`-S${only}`] : ['--diff-filter=A']), '--format=%H %aI %P', '--', path])?.trim();
    if (!log) break;
    first = log.split('\n').at(-1);
    const was = (git(['-c', 'core.quotepath=off', 'show', '-M', '--relative', '--diff-filter=R', '--name-status', '--format=', first.split(' ')[0]]) ?? '').split('\n').map((l) => l.split('\t')).find((l) => l[2] === path)?.[1];
    if (!was) break;
    path = was;
  }
  if (!first) return git(['ls-files', '--', '.'])?.trim() ? { fresh: true } : { why: 'its files are not in git' };
  const [, at, ...parents] = first.split(' ').filter(Boolean);
  // The oldest commit of a shallow copy seems to add every file: what came before it was never fetched.
  if (!parents.length && git(['rev-parse', '--is-shallow-repository'])?.trim() === 'true') return { why: 'only the latest history was fetched' };
  return { at: new Date(at).toISOString().slice(0, 10) };
}

export function ageSaid(days) {
  if (days == null) return null;
  if (days < 60) return plural(days, 'day');
  const months = Math.floor(days / 30.44);
  return months < 24 ? plural(months, 'month') : plural(Math.floor(months / 12), 'year');
}

// One row a system component. versions: versionsOf's list, each with its day where one is known. A row is listed when
// its oldest copy is old enough, or when no copy's age can be told, and it counts every copy, the new ones too.
export function groupCopies(copies = [], { versions = [], least = LEAST_RELEASES, today = new Date().toISOString().slice(0, 10) } = {}) {
  const dated = versions.filter((v) => v.at).map((v) => String(v.at).slice(0, 10));
  const counted = dated.length >= least;
  const aged = copies.map((c) => {
    if (!c.at) return { ...c, days: null, releases: null, old: !c.fresh };
    const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(c.at)) / 864e5));
    const releases = counted ? dated.filter((d) => d > c.at).length : null;
    return { ...c, days, releases, old: counted ? releases >= least : days >= LEAST_DAYS };
  });
  const by = new Map();
  for (const c of aged) by.set(c.like, [...(by.get(c.like) ?? []), c]);
  const rows = [];
  for (const [component, list] of by) {
    if (!list.some((c) => c.old)) continue;
    const sorted = list.sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || a.product.localeCompare(b.product) || a.file.localeCompare(b.file));
    // A row that is listed only for a copy whose age nobody can tell says so, never the age of a younger one beside it.
    const oldest = sorted[0].days != null && sorted[0].old ? sorted[0] : null;
    rows.push({ component, products: uniq(sorted.map((c) => c.product)).sort(), since: oldest?.at ?? null, days: oldest?.days ?? null, releases: oldest?.releases ?? null,
      copies: sorted.map((c) => ({ product: c.product, name: c.name, file: c.file, line: c.line, why: c.why, since: c.at ?? null, days: c.days, releases: c.releases, ...(c.fresh ? { fresh: true } : {}), ...(c.unknown ? { unknown: c.unknown } : {}) })) });
  }
  rows.sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || b.copies.length - a.copies.length || a.component.localeCompare(b.component));
  return { rows, recent: aged.length - rows.reduce((n, r) => n + r.copies.length, 0), counted, least };
}

// ── the project ──
const NOT_OWN = /(^|\/)(fixtures|mocks|vendor|third[-_]party|generated|\.storybook)\//i;
const notOwn = (dir, abs, text) => { const f = slashed(relative(dir, abs)); return NOT_OWN.test(f) || isTestFile(f, { text }) || isStoryFile(f, { text }); };

// Each product's folder: the ones the project names or keeps beside it, and an app inside the system's own repository.
async function productFolders(ROOT, cfg, systemFiles) {
  const { productsOf } = await import('./releases.mjs'), { walkProduct } = await import('./product-copy.mjs');
  const out = productsOf(ROOT, cfg).filter((p) => p.dir && existsSync(p.dir) && resolve(p.dir) !== resolve(ROOT)).map((p) => ({ name: p.name, dir: resolve(p.dir), files: walkProduct(p.dir).map((f) => join(p.dir, f)) }));
  const taken = new Set(out.flatMap((p) => p.files));
  const productOf = (await import('./usage-map.mjs')).productResolver(ROOT, cfg, { systemFiles });
  const system = new Set(systemFiles.map((f) => resolve(ROOT, f))), more = new Map();
  for (const f of walkProduct(ROOT)) {
    const abs = resolve(ROOT, f), name = taken.has(abs) || system.has(abs) ? null : productOf(abs);
    if (name) more.set(name, [...(more.get(name) ?? []), abs]);
  }
  for (const [name, files] of more) { const had = out.find((p) => p.name === name); if (had) had.files.push(...files); else out.push({ name, dir: resolve(ROOT), files }); }
  return out;
}

// The system's components with their own file's text: the ones Figma has, paired with the code, and the code's own.
async function ownList(ROOT, cfg) {
  const { codeComponents } = await import('./component-source.mjs');
  let snap = {}; try { snap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {}; } catch { /* built from the code alone */ }
  const figma = Object.keys(snap).filter((n) => !/^[_.]/.test(n) && !n.includes('/'));
  const code = codeComponents(ROOT, cfg, undefined, { own: true }).filter((c) => !c.file.startsWith('../') && !c.file.startsWith(OUT_DIR));
  let pairing = null;
  if (figma.length) try { pairing = (await import('./component-pairing.mjs')).loadPairing(ROOT, cfg); } catch { /* by their names alone */ }
  const out = [], used = new Set();
  const add = (name, file) => { const text = readOr(resolve(ROOT, file)); if (text != null) { out.push({ name, file: slashed(relative(ROOT, resolve(ROOT, file))), text }); used.add(resolve(ROOT, file)); } };
  for (const n of figma) {
    const p = pairing?.pairOf?.(n), file = p?.file && ['paired', 'pinned'].includes(p.status) ? p.file : code.find((c) => squash(c.name) === squash(n))?.file;
    if (file) add(n, file);
  }
  for (const c of code) if (!used.has(resolve(ROOT, c.file)) && !out.some((x) => squash(x.name) === squash(c.name))) add(c.name, c.file);
  return { list: out, files: uniq([...code.map((c) => c.file), ...out.map((c) => c.file)]) };
}

// A product that carries the system's component folder whole, or says which release it copied, made that choice once
// for all of them, and the Products page says so (product-copy.mjs): its files are that copy, never one each.
// Four files or fewer are never a folder copied whole, only components copied one by one.
const carriesWhole = (c) => c && (c.release?.from === 'package.json' || (c.files >= 5 && (c.same + c.changed) / c.files >= 0.6));

export async function projectUnrecorded(ROOT, cfg = {}, { today = new Date().toISOString().slice(0, 10), git = null } = {}) {
  const least = Number(cfg.unrecorded?.releases) > 0 ? Number(cfg.unrecorded.releases) : LEAST_RELEASES;
  const empty = { at: today, rows: [], recorded: [], recent: 0, nameOnly: 0, least, counted: false };
  if (cfg.unrecorded === false) return empty;
  const { list, files: systemFiles } = await ownList(ROOT, cfg);
  if (!list.length) return empty;
  const products = await productFolders(ROOT, cfg, systemFiles);
  if (!products.length) return empty;
  // A name of the system's paired with a product's own file has no code in the system to be a copy of: compared, that
  // file would be a copy of itself.
  const inside = (dir, f) => { const r = slashed(relative(dir, f)); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };
  const system = list.filter((s) => !products.some((p) => !inside(p.dir, resolve(ROOT, 'x')) && inside(p.dir, resolve(ROOT, s.file))));
  if (!system.length) return empty;

  const names = system.map((s) => s.name), byName = new Map(system.map((s) => [s.name, s]));
  for (const s of system) { s.names = uniq([s.name, ...ownComponents(s.file, s.text).flatMap((c) => c.names)]); s.lines = linesOf(s.text, s.names); }
  // Every name a system component goes by, its own first: acme-card, AcmeCard and card are one.
  const nameOf = new Map(names.map((n) => [n, n]));
  for (const s of system) for (const n of s.names) if (![...nameOf.keys()].some((x) => squash(x) === squash(n))) nameOf.set(n, s.name);
  // A line half the system's own files hold is how the team writes code, and says nothing of one component.
  const often = new Map(); for (const s of system) for (const l of s.lines) often.set(l, (often.get(l) ?? 0) + 1);
  const common = new Set(system.length >= 4 ? [...often].filter(([, n]) => n > system.length / 2).map(([l]) => l) : []);
  for (const s of system) s.lines = new Set([...s.lines].filter((l) => !common.has(l)));
  const shapes = new Map(), systemShape = (s) => { if (!shapes.has(s.name)) shapes.set(s.name, shapeOf(resolve(ROOT, s.file), s.text)); return shapes.get(s.name); };
  const pkg = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name ?? null; } catch { return null; } })();
  const imports = pkg ? new RegExp(`['"]${esc(pkg)}(?:/[^'"]*)?['"]`) : null;
  const linksOf = await (async () => {
    try {
      const definedIn = Object.fromEntries(system.map((s) => [s.name, s.file]));
      const productOf = (await import('./usage-map.mjs')).productResolver(ROOT, cfg, { systemFiles });
      return (await import('./import-uses.mjs')).linksFor(ROOT, cfg, { systemFiles, definedIn, productOf });
    } catch { return () => null; }
  })();
  let copied = {};
  try { copied = (await import('./product-copy.mjs')).detectCopies(ROOT, cfg, products.filter((p) => p.dir !== resolve(ROOT))); } catch { /* none found */ }

  // The near-copies of a component's styles (system-advice.mjs): what a copy in another file's styles is known by.
  let styled = [];
  try {
    const sa = await import('./system-advice.mjs');
    const classes = Object.fromEntries(system.map((s) => [s.name, cfg.componentSelectors?.[s.name] ?? `.${systemShape(s).cls ?? s.name}`]));
    const theme = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().map((f) => readOr(resolve(ROOT, f)) ?? '');
    const { walkProduct } = await import('./product-copy.mjs');
    const mine = new Set(products.flatMap((p) => p.files));
    const own = walkProduct(ROOT).filter((f) => /\.(css|scss|less)$/i.test(f) && !mine.has(resolve(ROOT, f))).map((f) => readOr(resolve(ROOT, f)) ?? '');
    const inFiles = system.map((s) => [...s.text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n'));
    const files = Object.fromEntries(products.map((p) => [p.name, p.files.filter((f) => /\.(vue|css|scss|less|html?)$/i.test(f)).map((f) => ({ file: slashed(relative(ROOT, f)), text: readOr(f) ?? '' }))]));
    styled = sa.productCopies(files, [...theme, ...own, ...inFiles].join('\n'), classes);
  } catch { /* the styles say nothing */ }

  const found = [];
  let nameOnly = 0;
  for (const p of products) {
    const called = likeOf([...nameOf.keys()], { product: p.name }), likeFor = (l) => nameOf.get(called(l)) ?? null;
    const c = copied[p.name], whole = carriesWhole(c) ? new Set((c._paths ?? []).map((f) => resolve(p.dir, f))) : new Set();
    const mine = [];
    for (const abs of p.files) {
      const rel = slashed(relative(ROOT, abs));
      if (whole.has(abs) || !/\.(vue|jsx?|tsx?|mjs)$/i.test(abs)) continue;
      const text = readOr(abs); if (!text || notOwn(p.dir, abs, text)) continue;
      const defined = ownComponents(rel, text); if (!defined.length) continue;
      for (const d of defined) {
        const like = likeFor(d.names);
        // Its lines against the system's: only a file that is one component, so what they share is that component's.
        let best = null;
        if (defined.length === 1) {
          const lines = new Set([...linesOf(text, d.names)].filter((l) => !common.has(l)));
          for (const s of like ? [byName.get(like)] : system) { const share = alike(lines, s.lines); if (share >= (like ? NAMED_LINES : OTHER_LINES) && (!best || share > best.share)) best = { s, share }; }
        }
        const target = like ?? best?.s.name;
        if (!target) continue;
        // One that draws the system's own component is a wrapper of it.
        const links = linksOf({ file: rel, text });
        if (links?.uses?.some((u) => isUseOf(u, target, byName.get(target).file))) continue;
        // One that draws a component by that name whose import leads nowhere may be a wrapper too: not said to be a copy.
        if (links?.unfollowed?.some((u) => likeFor([u.name]) === target)) continue;
        if (!links && imports?.test(text)) continue;
        const near = styled.find((x) => x.product === p.name && x.like === target && (like || x.file === rel));
        const why = [...(best ? [`has ${Math.round(best.share * 100)}% of its lines`] : []), ...(like ? sameBuild(shapeOf(abs, text), systemShape(byName.get(target))) : []), ...(near ? [`has ${near.same} of its ${near.of} styles`] : [])];
        if (!why.length) { nameOnly++; continue; }
        mine.push({ product: p.name, dir: p.dir, abs, file: rel, line: d.line, name: d.name, names: d.names.concat(d.name), like: target, why, only: defined.length > 1 ? d.name : null });
      }
    }
    // A class that nearly copies a component's styles, where no component of the product's was found to carry it.
    for (const x of styled) {
      if (x.product !== p.name || mine.some((m) => m.like === x.like) || whole.has(resolve(ROOT, x.file)) || notOwn(p.dir, resolve(ROOT, x.file), readOr(resolve(ROOT, x.file)) ?? '')) continue;
      mine.push({ product: p.name, dir: p.dir, abs: resolve(ROOT, x.file), file: x.file, line: x.line, name: `.${x.cls}`, names: [x.cls], like: x.like, why: [`has ${x.same} of its ${x.of} styles`], only: `.${x.cls}` });
    }
    found.push(...mine);
  }

  // What is recorded leaves the list, whatever its age.
  const recorded = [], open = [];
  if (found.length) {
    let decisions = [], requests = [], kept = new Set();
    try { decisions = (await import('./decisions.mjs')).gatherDecisions(ROOT).all; } catch { /* none kept */ }
    try { kept = new Set((await import('./kept.mjs')).readKept(ROOT).map((d) => d.key)); } catch { /* none kept */ }
    try {
      const rq = await import('./requests.mjs'), { mergeGaps } = await import('./prototype-pieces.mjs');
      requests = rq.requestsFrom({ merged: mergeGaps(await rq.gapsNow(ROOT, cfg)), decisions: rq.readDecisions(ROOT), answers: rq.readAnswers(ROOT, cfg), today });
    } catch { /* none asked */ }
    for (const f of found) {
      const by = kept.has(keptKey(`${KEPT_CHECK} :: ${keptWhat(f)}`)) ? { by: 'kept' } : recordOf(f, { decisions, requests, commonNames: [...nameOf.keys()], likes: byName.get(f.like).names });
      if (by) recorded.push({ component: f.like, product: f.product, file: f.file, by: by.by, ...(by.what ? { what: by.what } : {}) }); else open.push(f);
    }
  }
  for (const f of open) {
    // From the product's own folder, so a product that is a repository of its own is read in its own history.
    const a = addedAt(f.dir, slashed(relative(f.dir, f.abs)), { only: f.only, ...(git ? { git } : {}) });
    if (a.at) f.at = a.at; else if (a.fresh) f.fresh = true; else f.unknown = a.why;
  }
  const { readReleases } = await import('./releases.mjs');
  const g = groupCopies(open, { versions: versionsOf(ROOT, readReleases(ROOT)), least, today });
  return { at: today, rows: g.rows, recorded, recent: g.recent, nameOnly, least, counted: g.counted };
}

// What --keep records for one copy: its component, its product and its file, so a copy made elsewhere is still said.
export const keptWhat = (c) => `${c.like ?? c.component} in ${c.product}: ${c.file}`;
export const keepable = (result) => (result?.rows ?? []).flatMap((r) => r.copies.map((c) => ({ check: KEPT_CHECK, what: keptWhat({ ...c, like: r.component }), component: r.component })));

export function writeUnrecorded(ROOT, result) {
  try { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, FILE), JSON.stringify(result, null, 1) + '\n'); } catch { /* advisory */ }
}

// ── said ──
export const rowAge = (r) => (r.days == null ? 'age not known' : `${r.copies.length > 1 ? 'the oldest ' : ''}${ageSaid(r.days)} old${r.releases != null ? `, ${plural(r.releases, 'release')} since` : ''}`);
const copyAge = (c) => (c.fresh ? 'not committed yet' : c.since ? `since ${c.since}` : `age not known (${c.unknown ?? 'no git history'})`);

export function unrecordedLines(result, { most = 10, each = 4 } = {}) {
  const rows = result?.rows ?? [];
  if (!rows.length) return [];
  const out = [`${plural(rows.length, 'system component has', 'system components have')} a copy outside the system that nothing records: no decision, no kept difference, no request. For each, the first question is to record it or to remove it.`];
  for (const r of rows.slice(0, most)) {
    out.push(`   · ${r.component}: ${plural(r.copies.length, 'copy', 'copies')} in ${plural(r.products.length, 'product')}, ${rowAge(r)}`);
    for (const c of r.copies.slice(0, each)) out.push(`        ${c.file}:${c.line}  ${c.name}, ${copyAge(c)}, ${c.why.join(', ')}`);
    if (r.copies.length > each) out.push(`        and ${plural(r.copies.length - each, 'more copy', 'more copies')}, in ${OUT_DIR}/${FILE}`);
  }
  if (rows.length > most) out.push(`   · and ${rows.length - most} more, in ${OUT_DIR}/${FILE}`);
  out.push(`   Record one: ${CMD} --keep --component ${rows[0].component} --match "${rows[0].copies[0].file}" --reason "<why>"`);
  return out;
}
