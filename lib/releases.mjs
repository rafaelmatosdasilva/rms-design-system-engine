// releases.mjs - which system version each product uses, and what a newer one changes for it.
//
// Each time the contracts are published with a breaking change (a prop, an option or a state removed, a default
// changed, a token removed: contract-gen.mjs), the release is recorded with the system's version, the day and what
// broke, in design-system-engine-releases.json (committed), and the day by which the products move to it (the release's
// day and ds-config.json migrationDays, 90 by default). Each product says the version it uses: ds-config.json products
// { "<name>": { "dir": "<folder>", "uses": "<version>" } }, or, for a product in its own folder (products or pluginDirs),
// its package.json's dependency on the system's package. One that names no version there (a folder, a package of the same
// repository, whatever is newest) says what it is instead (system-install.mjs). A product behind is then told, release by release, which of
// its own uses the changes since its version touch, each with its file and line (a component's by what each use is
// given, release-uses.mjs; a token by its CSS name), the ones it could not tell, and the combinations in use the
// migration has no answer for, its docs as well as its code (its README and every Markdown or MDX page in its folder,
// and the folders its products entry names in docs), and by when: a report that blocks nothing. A product past that day still on an older version is named
// as late, and the control center's Tasks list names it, for its own team to act on (lateTodos).
import { productDirsBeside } from './system-beside.mjs';
import { fetchedProductDirs } from './product-repos.mjs';
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { slashed } from './shown-path.mjs';
import { installOf, installSays } from './system-install.mjs';
import { usesOfComponent, changedUses, unansweredOf, detailOf, replacementsOf, givenText } from './release-uses.mjs';

export const RELEASES_FILE = 'design-system-engine-releases.json';
const SKIP = /^(node_modules|dist|build|coverage|\.git|\.design-system-engine-out)$/;

const nums = (v) => String(v ?? '').replace(/^[^\d]*/, '').split(/[.+-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
// -1, 0 or 1: a before b, the same, a after b.
export const compareVersions = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };

// The system's version: ds-config.json systemVersion, else its package.json's.
export function systemVersion(ROOT, cfg = {}) {
  if (cfg.systemVersion) return String(cfg.systemVersion);
  try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version ?? null; } catch { return null; }
}
const systemPackage = (ROOT) => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name ?? null; } catch { return null; } };

export function readReleases(ROOT) {
  try { const j = JSON.parse(readFileSync(join(ROOT, RELEASES_FILE), 'utf8')); return Array.isArray(j.releases) ? j.releases : []; } catch { return []; }
}

// The breaking changes of a publish as the record keeps them: [{ kind: 'component' | 'token', name, says, detail? }],
// detail what the change is in the code's own words, so each use can be held against it.
export function changesOf(breaking = []) {
  return breaking.filter((c) => c?.level === 'breaking' && !/bump the major/.test(c.msg ?? '')).map((c) => {
    const token = /^token "([^"]+)"/.exec(c.msg ?? '');
    return token ? { kind: 'token', name: c.ref ?? token[1], says: c.msg } : { kind: 'component', name: c.component ?? String(c.msg ?? '').split(':')[0].trim(), says: c.msg, ...(c.detail ? { detail: c.detail } : {}) };
  });
}

// Record a release: one entry per version (a publish of the same version again replaces its changes).
export function recordRelease(ROOT, { version, changes, at = new Date().toISOString(), days = 90 }) {
  if (!version || !changes?.length) return null;
  const all = readReleases(ROOT).filter((r) => r.version !== version);
  const moveBy = new Date(Date.parse(at) + days * 864e5).toISOString().slice(0, 10);
  const entry = { version, at, moveBy, changes };
  all.push(entry);
  all.sort((a, b) => compareVersions(a.version, b.version));
  // The files each version's agents read are recorded beside them (agent-files.mjs), and stay.
  let files = null; try { files = JSON.parse(readFileSync(join(ROOT, RELEASES_FILE), 'utf8')).agentFiles ?? null; } catch { /* no record yet */ }
  writeFileSync(join(ROOT, RELEASES_FILE), JSON.stringify({ version: 1, $description: 'The system\'s releases with a breaking change: what broke and the day by which the products move. Written by rms-design-system-engine --contracts-out; commit it.', releases: all, ...(files ? { agentFiles: files } : {}) }, null, 1) + '\n');
  return entry;
}

// The version of a package a product's lockfile pinned: package-lock.json (or npm-shrinkwrap.json), yarn.lock or
// pnpm-lock.yaml, in its folder. → '1.4.2' | null.
export function lockedVersion(dir, pkg) {
  if (!dir || !pkg) return null;
  const read = (f) => { try { return readFileSync(join(dir, f), 'utf8'); } catch { return null; } };
  const esc = String(pkg).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  for (const f of ['package-lock.json', 'npm-shrinkwrap.json']) {
    const t = read(f); if (!t) continue;
    try { const j = JSON.parse(t); const v = j.packages?.[`node_modules/${pkg}`]?.version ?? j.dependencies?.[pkg]?.version; if (v) return String(v); } catch { /* not JSON */ }
  }
  const yarn = read('yarn.lock');
  const y = yarn && new RegExp(`^"?${esc}@[^\\n]*:\\n(?:[ \\t]+[^\\n]*\\n)*?[ \\t]+version:?\\s+"?([^"\\s]+)`, 'm').exec(yarn);
  if (y) return y[1];
  const pnpm = read('pnpm-lock.yaml');
  const p = pnpm && (new RegExp(`^\\s+'?${esc}'?:\\n\\s+specifier:[^\\n]*\\n\\s+version:\\s+'?(\\d[^\\s'(]*)`, 'm').exec(pnpm) ?? new RegExp(`^\\s+'?/?${esc}[@/](\\d[^\\s:'(]*)'?:`, 'm').exec(pnpm));
  return p ? p[1] : null;
}

// The version a package.json's specifier names: a range's own version (^1.4.0 → 1.4.0), or a git dependency's tag
// (github:owner/repo#v1.4.0 → 1.4.0). A git dependency on a branch or a commit names none, and neither does a folder, a
// workspace link or a moving tag (system-install.mjs). → '1.4.0' | null.
export function specVersion(spec) {
  const s = String(spec ?? '').trim().replace(/^npm:@?[^@]+@/, '');
  if (installOf(s)) return null;
  if (/^(github:|git\+|git:|https?:|[\w.-]+\/[\w.-]+(#|$))/.test(s)) { const t = /#(?:semver:)?[\^~v]*(\d+(?:\.\d+){0,2}(?:-[\w.]+)?)$/.exec(s); return t ? t[1] : null; }
  return s.replace(/^[\^~>=<\s]+/, '') || null;
}

// The products and the version each uses, or what it installs where it names none.
// → [{ name, dir, uses, from, installs? }]
export function productsOf(ROOT, cfg = {}) {
  const pkg = systemPackage(ROOT), out = new Map();
  // What a package.json gives a product: the version its lockfile pinned when it has one (a range says what it accepts,
  // the lock what it got), else the one it names, else what it installs instead. A lock written beside a folder or a
  // workspace link holds the version that folder had that day, never one the product is held to. top: the product's own
  // folder, whose lockfile pins for the packages inside it.
  const asked = (spec, d, top = d) => {
    const installs = installOf(spec, { dir: d, system: ROOT }), linked = installs && ['path', 'workspace'].includes(installs.kind);
    const uses = linked ? null : lockedVersion(d, pkg) ?? (installs && top !== d ? lockedVersion(top, pkg) : null) ?? specVersion(spec);
    return uses ? { uses } : { uses: null, ...(installs ? { installs } : {}) };
  };
  // A product of several packages asks for the system in one of them, not at its top. Where they ask for more than one
  // version it is the oldest, the one furthest from the newest. A range with no version of its own (1.x) says none. One
  // that takes it from a folder on one computer comes before any version: the product cannot be built anywhere else.
  const within = (dir) => {
    if (!pkg || !dir) return { uses: null };
    const found = [], others = [];
    const walk = (d, depth) => {
      let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; }
      if (depth && es.some((e) => e.name === 'package.json')) {
        try { const j = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')), v = j.dependencies?.[pkg] ?? j.devDependencies?.[pkg] ?? j.peerDependencies?.[pkg], at = v != null && asked(v, d, dir); if (at?.installs) others.push(at); else if (at && /^\d+\.\d+\.\d+/.test(at.uses ?? '')) found.push(at); } catch { /* not JSON */ }
      }
      if (depth < 4) for (const e of es) if (e.isDirectory() && !SKIP.test(e.name) && !e.name.startsWith('.')) walk(join(d, e.name), depth + 1);
    };
    walk(dir, 0);
    return others.find((o) => o.installs.kind === 'path') ?? found.sort((a, b) => compareVersions(a.uses, b.uses))[0] ?? others[0] ?? { uses: null };
  };
  const fromPackage = (dir) => { try { const j = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')); const v = pkg ? ({ ...j.dependencies, ...j.devDependencies, ...j.peerDependencies })[pkg] : null; return v != null ? asked(v, dir) : within(dir); } catch { return within(dir); } };
  for (const [name, d] of Object.entries(cfg.pluginDirs ?? {})) { const dir = resolve(ROOT, d); out.set(name, { name, dir, ...fromPackage(dir), from: 'package.json' }); }
  // A product checked out beside the system is one whether or not anybody listed it (system-beside.mjs).
  const listedDirs = new Set([...out.values()].map((x) => x.dir));
  for (const [name, dir] of Object.entries(productDirsBeside(ROOT))) if (!listedDirs.has(dir) && !out.has(name)) out.set(name, { name, dir, ...fromPackage(dir), from: 'package.json' });
  // A product products.json names by its repository, fetched by the engine into its own folder (product-repos.mjs).
  for (const [name, dir] of Object.entries(fetchedProductDirs(ROOT))) if (!listedDirs.has(dir) && !out.has(name)) out.set(name, { name, dir, ...fromPackage(dir), from: 'package.json' });
  for (const [name, p] of Object.entries(cfg.products ?? {})) {
    const dir = p?.dir ? resolve(ROOT, p.dir) : out.get(name)?.dir ?? null;
    const docs = [p?.docs ?? []].flat().filter((x) => typeof x === 'string' && x).map((x) => resolve(ROOT, x));
    // What the setup says it uses can be a folder or a tag as well, and is then said the same way.
    const given = p?.uses ? installOf(p.uses, { dir: dir ?? ROOT, system: ROOT }) : null;
    const read = p?.uses ? (given ? { uses: null, installs: given } : { uses: String(p.uses) }) : dir ? fromPackage(dir) : null;
    const { uses = null, installs = null } = read?.uses || read?.installs ? read : out.get(name) ?? {};
    out.set(name, { name, dir, uses, ...(installs ? { installs } : {}), from: p?.uses ? 'ds-config.json' : 'package.json', ...(docs.length ? { docs, root: ROOT } : {}), ...(p?.team ? { team: String(p.team) } : {}) });
  }
  return [...out.values()];
}

// A product's own files, read once: its code, and its docs (its README and every Markdown or MDX page, in its folder or
// in the folders it names in docs, said from the system's folder), a doc marked as one. A changelog is its history,
// never read, and a page built from a source beside it (ui.html from ui.src.html) is the same page twice.
// → [{ file, path, text, doc? }], with unread: [{ file, why }] the ones it could not read, and how many it left at limit.
const CODE = /\.(vue|svelte|[mc]?[jt]sx?|html?|css|scss|sass|less)$/, DOC = /\.(md|mdx|markdown)$/i;
export function filesOf(product, limit = 4000) {
  const out = [], seen = new Set(), base = product?.dir ?? null, unread = [];
  let left = 0;
  const walk = (d, docsOnly) => {
    // In the order of the names' characters, so a list reads the same on every computer (Windows lists a folder in another).
    let es; try { es = readdirSync(d, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0)); } catch { return; }
    const here = new Set(es.map((e) => e.name));
    for (const e of es) {
      if (SKIP.test(e.name) || e.name.startsWith('.')) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p, docsOnly); continue; }
      const doc = DOC.test(e.name) && !/^CHANGELOG\./i.test(e.name);
      if (seen.has(p) || !(doc || (!docsOnly && CODE.test(e.name)))) continue;
      if (/\.min\.\w+$/.test(e.name) || here.has(e.name.replace(/\.(\w+)$/, '.src.$1'))) continue;
      seen.add(p);
      if (out.length >= limit) { left++; continue; }
      const at = base && !slashed(relative(base, p)).startsWith('..') ? slashed(relative(base, p)) : slashed(relative(product.root ?? process.cwd(), p));
      try { out.push({ file: at, path: p, text: readFileSync(p, 'utf8'), ...(doc ? { doc: true } : {}) }); } catch (err) { unread.push({ file: at, why: err?.code === 'EACCES' ? 'no permission to read it' : 'it could not be read' }); }
    }
  };
  if (base && existsSync(base)) walk(base, false);
  for (const d of product?.docs ?? []) if (existsSync(d)) walk(d, true);
  Object.defineProperty(out, 'unread', { value: unread, enumerable: false });
  Object.defineProperty(out, 'left', { value: left, enumerable: false });
  return out;
}

const lineAt = (t, i) => { let n = 1; for (let k = t.indexOf('\n'); k >= 0 && k < i; k = t.indexOf('\n', k + 1)) n++; return n; };
// Every line that writes a token, by its custom property or its own name; in a doc in its own case, never a word of prose.
function tokenUses(words, files) {
  const out = [];
  for (const f of files) {
    const at = new Set();
    for (const w of words) for (const m of f.text.matchAll(new RegExp(`(^|[^\\w-])${w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\w-])`, f.doc ? 'g' : 'gi'))) at.add(lineAt(f.text, m.index + m[1].length));
    out.push(...[...at].sort((a, b) => a - b).map((line) => ({ file: f.file, line, ...(f.doc ? { doc: true } : {}) })));
  }
  return out;
}

// What the releases after a product's version change for it: each change with the uses it touches, the uses it could
// not tell, and per release the combinations in use nothing answers.
// cssOf(token) → the token's custom property. linksOf(file) → where its tags lead (import-uses.mjs). classOf(name) → the
// class a component is drawn by. definedIn: { name: its own file }. answersOf(name) → the team's replacements.
// → { product, uses, installs?, latest, behind: [{ version, moveBy, late, touched: [{ change, uses, files, docs }], unsure: [{ change,
//   uses: [{ file, line, why }] }], unanswered: [{ component, given, places }] }], unread?: { files, why }, }
export function productImpact(product, releases = [], { cssOf = (t) => `--${String(t).split('/').join('-')}`, today = new Date().toISOString().slice(0, 10), files = null, linksOf, classOf = () => null, definedIn = {}, answersOf = () => [], unreadIn = () => null } = {}) {
  const latest = releases.length ? releases[releases.length - 1].version : null, installs = product.installs ? { installs: product.installs } : {};
  const after = releases.filter((r) => !product.uses || compareVersions(r.version, product.uses) > 0);
  if (!after.length) return { product: product.name, uses: product.uses, ...installs, latest, behind: [] };
  const read = files ?? filesOf(product), found = new Map();
  const usesOf = (n) => { if (!found.has(n)) found.set(n, usesOfComponent(n, read, { ...(linksOf ? { linksOf } : {}), cls: classOf(n), defined: definedIn[n] ?? null })); return found.get(n); };
  const behind = after.map((r) => {
    const touched = [], unsure = [];
    for (const c of r.changes) {
      const hit = c.kind === 'token' ? { touched: tokenUses([cssOf(c.name), c.name], read), unsure: [] } : changedUses(c, usesOf(c.name), answersOf(c.name));
      if (hit.touched.length) touched.push({ change: c, uses: hit.touched, files: [...new Set(hit.touched.map((u) => u.file))], docs: new Set(hit.touched.filter((u) => u.doc).map((u) => u.file)).size });
      if (hit.unsure.length) unsure.push({ change: c, uses: hit.unsure });
    }
    const unanswered = [...new Set(r.changes.filter((c) => c.kind !== 'token').map((c) => c.name))].flatMap((n) => unansweredOf(r.changes.filter((c) => c.kind !== 'token' && c.name === n), usesOf(n), answersOf(n)));
    // A use that can come to a combination nothing answers has no answer of its own, whatever another of its values has.
    for (const u of unanswered) for (const p of u.places) for (const t of touched) if (t.change.name === u.component) for (const x of t.uses) if (x.file === p.file && x.line === p.line && x.wrote && Object.keys(u.given).some((k) => new RegExp(`(^| )${k}(=| |$)`).test(x.wrote))) delete x.answers;
    return { version: r.version, moveBy: r.moveBy, late: !!(r.moveBy && r.moveBy < today && product.uses), touched, unsure, unanswered };
  });
  // What was not read is said, so nothing found is never taken for nothing there.
  const missed = files?.unread ?? read.unread ?? [], left = read.left ?? 0;
  // The files its usage counts could not read (files-read.mjs): a use may be in any of them.
  const uncounted = unreadIn(product);
  const unread = !files && (!product.dir || !existsSync(product.dir)) ? { files: null, why: 'its code is not on this computer' }
    : uncounted && uncounted.files >= missed.length + left ? uncounted
    : missed.length || left ? { files: missed.length + left, why: left ? `more files than one reading takes` : missed[0].why, ...(missed.length ? { first: missed.slice(0, 3).map((f) => f.file) } : {}) } : null;
  return { product: product.name, uses: product.uses, ...installs, latest, behind, ...(unread ? { unread } : {}) };
}

// Every product against every release, each file's tags followed through its imports. → { impacts, products, releases }
export async function projectImpacts(ROOT, cfg = {}, { products = productsOf(ROOT, cfg), today, reading } = {}) {
  const releases = readReleases(ROOT);
  const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
  const spec = resolveNamingSpec(cfg);
  const opts = { cssOf: (t) => tokenToVar(t, spec), ...(today ? { today } : {}) };
  if (releases.length && products.some((p) => releases.some((r) => !p.uses || compareVersions(r.version, p.uses) > 0))) {
    try {
      const own = (await import('./component-source.mjs')).codeComponents(ROOT, cfg).map((k) => [k.name, slashed(relative(ROOT, resolve(ROOT, k.file)))]);
      const { importLinker } = await import('./import-uses.mjs'), { productResolver } = await import('./usage-map.mjs');
      opts.definedIn = Object.fromEntries(own);
      const systemFiles = own.map(([, f]) => f), linker = importLinker(ROOT, cfg, { systemFiles, definedIn: opts.definedIn, productOf: productResolver(ROOT, cfg, { systemFiles }) });
      const seen = new Map();
      opts.linksOf = (f) => { if (!seen.has(f.path)) { try { seen.set(f.path, linker.linksOf(f.path, f.text)); } catch { seen.set(f.path, null); } } return seen.get(f.path); };
    } catch { /* the tags' names alone */ }
    try {
      const fr = await import('./files-read.mjs'), all = reading !== undefined ? reading : await fr.projectReading(ROOT, cfg);
      opts.unreadIn = (p) => {
        const r = p.dir ? fr.readingIn(all, slashed(relative(ROOT, p.dir))) : null;
        return r?.unread ? { files: r.unread, why: r.causes.map((c) => c.says.replace(/^./, (x) => x.toLowerCase())).join(', '), first: r.causes.flatMap((c) => c.fixes.flatMap((f) => f.where)).slice(0, 3) } : null;
      };
    } catch { /* nothing said of them */ }
    try { const loc = await (await import('./component-locator.mjs')).loadLocator(ROOT, cfg); opts.classOf = (n) => { try { return loc.classFor(n); } catch { return null; } }; } catch { /* no classes known */ }
    try { const a = JSON.parse(readFileSync(resolve(ROOT, cfg.contracts?.authored ?? 'contract.authored.json'), 'utf8')).components ?? {}; opts.answersOf = (n) => replacementsOf(a[n]); } catch { /* none written */ }
  }
  return { impacts: products.map((p) => productImpact(p, releases, opts)), products, releases };
}

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// The uses as file:line, a file's lines together, the first few said.
export function placesText(uses, most = 6) {
  const by = new Map();
  for (const u of uses.slice(0, most)) by.set(u.file, [...(by.get(u.file) ?? []), u.line]);
  return [...by].map(([f, l]) => `${f}:${[...new Set(l)].join(',')}`).join(' · ') + (uses.length > most ? ` · ${uses.length - most} more` : '');
}
const useKey = (component, u) => `${component}\0${u.file}:${u.line}`;
const totals = (i) => {
  const all = (k) => new Set(i.behind.flatMap((b) => b[k].flatMap((t) => t.uses.map((u) => useKey(t.change.name, u))))).size;
  return { touched: all('touched'), unsure: all('unsure') };
};
// What was not read, as a sentence's end. null when all of it was.
export const unreadText = (i) => (!i.unread ? null : i.unread.files == null ? i.unread.why : `${count(i.unread.files, 'file was', 'files were')} not read (${i.unread.why}${i.unread.first ? `: ${i.unread.first.join(', ')}` : ''})`);

// The lines for the person, one block a product: every use a release changes, with its file and line.
export function impactLines(impacts = []) {
  const lines = [];
  for (const i of impacts) {
    // With no version to count from, it is behind none: every release recorded is one that may change it.
    const is = i.installs ? `${i.product}: the system is installed ${installSays(i.installs)}.` : null;
    const on = i.uses ?? 'a version it does not say';
    if (!i.behind.length) { lines.push(is ?? `${i.product}: on ${on}${i.latest ? `, nothing since that breaks it (latest ${i.latest})` : ''}.`); continue; }
    const n = totals(i), unread = unreadText(i), head = is ? `${is} Against every release recorded (latest ${i.latest})` : `${i.product}: on ${on}, ${count(i.behind.length, 'release')} behind (latest ${i.latest})`;
    if (is && !n.touched && !n.unsure && !unread) { lines.push(`${is} No release recorded changes a use here.`); continue; }
    if (!n.touched && !n.unsure) { lines.push(unread ? `${head}. No use found that they change, but ${unread}, so it could not tell.` : `${head}. They change nothing here: move to ${i.latest} as it is.`); continue; }
    lines.push(`${head}. ${n.touched ? `${count(n.touched, 'use')} to change` : 'No use to change for certain'}${n.unsure ? `, ${count(n.unsure, 'use')} it could not tell` : ''}${unread ? `, and ${unread}` : ''}:`);
    for (const b of i.behind) {
      const by = `${b.version}${b.late ? ` (move by ${b.moveBy}: late)` : b.moveBy ? ` (move by ${b.moveBy})` : ''}`;
      if (!b.touched.length && !b.unsure.length) { lines.push(`  ${by}: changes nothing here`); continue; }
      for (const t of b.touched.slice(0, 8)) lines.push(`  ${by}: ${t.change.says} - ${placesText(t.uses)}`);
      if (b.touched.length > 8) lines.push(`  ${by}: ${b.touched.length - 8} more changes touch it`);
      for (const t of b.unsure.slice(0, 8)) {
        const why = new Map(); for (const u of t.uses) why.set(u.why, [...(why.get(u.why) ?? []), u]);
        for (const [w, us] of [...why].slice(0, 3)) lines.push(`  ${by}: could not tell for ${t.change.says} - ${placesText(us, 3)} (${w})`);
        if (why.size > 3) lines.push(`  ${by}: could not tell for ${t.change.says} - ${count([...why.values()].slice(3).flat().length, 'more use')}`);
      }
      if (b.unsure.length > 8) lines.push(`  ${by}: ${b.unsure.length - 8} more changes it could not tell`);
      for (const u of b.unanswered.slice(0, 8)) lines.push(`  ${by}: nothing says what to write instead of ${u.component} ${givenText(u.given)} - ${placesText(u.places, 3)}`);
      if (b.unanswered.length > 8) lines.push(`  ${by}: ${b.unanswered.length - 8} more combinations have no answer`);
    }
  }
  return lines;
}

// A change in plain words, without its component's name: what the page shows beside it.
export function plainChange(change) {
  const d = detailOf(change), v = (x) => (x == null || x === '' ? 'nothing' : String(x)), p = d.code ?? d.prop;
  if (d.what === 'prop') return d.becomes ? `${p} is now called ${Object.keys(d.becomes.to)[0]}` : `${p} was removed`;
  if (d.what === 'options') return `${p} no longer takes ${d.options.join(', ')}${d.becomes ? `, and ${Object.values(d.becomes.to)[0]} takes its place` : ''}`;
  if (d.what === 'default') return `${p} left out now means ${v(d.to)}, and meant ${v(d.from)}`;
  if (d.what === 'state') return `its ${d.state} state was removed`;
  if (d.what === 'pair') return `${givenText(d.together)} can no longer be written together`;
  return String(change.says ?? '').replace(new RegExp(`^${String(change.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\s*`), '');
}

// What to do at a use a change touches, or may touch, then why, as the page says them: names and values in backticks.
// u: the use, with what it wrote and its answers (changedUses), or why it could not be told.
export function useTask(change, u) {
  const d = detailOf(change), on = `\`${change.name}\``, p = d.code ?? d.prop, cap = (s) => String(s).replace(/^./, (x) => x.toUpperCase()), tick = (s) => `\`${s}\``;
  if (change.kind === 'token') return { do: `Replace ${on}`, why: 'The token was removed.' };
  const went = (l) => `${l.join(' and ')} ${l.length > 1 ? 'were' : 'was'} removed`;
  const said = `${d.what === 'options' ? `The ${p} ${went(d.options)}` : d.what === 'prop' ? `The option ${p} was removed` : cap(plainChange(change))}.`, written = (o) => Object.entries(o).map(([k, v]) => (v === '*' ? k : `${k}="${v}"`)).join(' ');
  if (u.why) {
    const ask = d.what === 'options' ? `Check that ${tick(p)} is not ${d.options.join(' or ')} on ${on}`
      : d.what === 'prop' ? `Check whether ${on} is given ${tick(p)}`
      : d.what === 'default' ? `Check whether ${on} is given ${tick(p)}`
      : d.what === 'pair' ? `Check whether ${on} is given ${tick(written(d.together))}` : `Check ${on} by hand`;
    return { do: ask, why: `${d.what === 'default' ? `Without ${p} it was ${d.from ?? 'nothing'}, and is now ${d.to ?? 'nothing'}.` : said} Here ${u.why}.` };
  }
  if (d.what === 'default') return d.from == null || d.from === '' ? { do: `Check how ${on} looks now`, why: said } : { do: `Write ${tick(`${p}="${d.from}"`)} on ${on} to keep it as it is`, why: `Without ${p} it was ${d.from}, and is now ${d.to == null || d.to === '' ? 'nothing' : d.to}.` };
  if (!['prop', 'options', 'pair'].includes(d.what)) return { do: `Check how ${on} looks now`, why: said };
  if (!u.answers?.length) return { do: `Replace ${tick(u.wrote ?? p)} on ${on}`, why: `${said} No replacement is decided yet.` };
  const each = u.answers.map((a) => (Object.keys(a.to).length ? `write ${tick(written(a.to))} instead of ${tick(written(a.from))}` : `remove ${tick(written(a.from))}`));
  return { do: `${cap([...new Set(each)].join(', and '))} on ${on}`, why: [said, ...new Set(u.answers.map((a) => a.why).filter(Boolean).map((w) => `${cap(w).replace(/\.$/, '')}.`))].join(' ') };
}

// A product's impact as the control center keeps it: per release, what to change and what to check by hand, each thing
// to do said once with every place it is for. null when the product is behind no release that broke anything, or does
// not say its version.
export function upgradeView(i, { most = 50 } = {}) {
  if (!i?.behind.length || !i.uses) return null;
  const n = totals(i);
  // A file's lines together: [[file, [line]]].
  const byFile = (l) => { const m = new Map(); for (const u of l.slice(0, most)) m.set(u.file, [...new Set([...(m.get(u.file) ?? []), u.line])]); return [...m]; };
  const rows = (list) => {
    const m = new Map();
    for (const t of list) for (const u of t.uses) {
      const task = useTask(t.change, u), g = m.get(task.do) ?? { do: task.do, whys: new Set(), uses: new Map() };
      g.whys.add(task.why); g.uses.set(`${u.file}:${u.line}`, u); m.set(task.do, g);
    }
    return [...m.values()].map((g) => { const uses = [...g.uses.values()]; return { do: g.do, why: [...g.whys].join(' '), count: uses.length, shown: Math.min(uses.length, most), places: byFile(uses) }; });
  };
  return {
    from: i.uses, to: i.latest, touched: n.touched, unsure: n.unsure, ...(unreadText(i) ? { unread: unreadText(i) } : {}),
    releases: i.behind.map((b) => ({ version: b.version, ...(b.moveBy ? { moveBy: b.moveBy } : {}), ...(b.late ? { late: true } : {}), change: rows(b.touched), check: rows(b.unsure) })),
  };
}

// A product still on an older version past a release's day, as a task on the control center's Tasks list (Products), for
// its own team: its products entry's team, else ds-config.json owners under its name, else its name's team.
// → [{ area, type, kind, who, team, product, say, todo }]
export function lateTodos(impacts = [], products = [], cfg = {}) {
  const out = [];
  for (const i of impacts) {
    const late = i.behind.filter((b) => b.late);
    if (!late.length) continue;
    const p = products.find((x) => x.name === i.product) ?? {};
    const own = cfg.owners?.[i.product];   // a name, or { team, decides } (decided-by.mjs)
    const team = p.team ?? (own && typeof own === 'object' ? own.team ?? own.decides : own) ?? `${i.product} team`;
    const hits = i.behind.flatMap((b) => b.touched), docs = hits.reduce((n, t) => n + (t.docs ?? 0), 0);
    const n = totals(i), files = new Set(hits.flatMap((t) => t.files)), unread = unreadText(i);
    const unsure = n.unsure ? ` It could not tell for ${count(n.unsure, 'use')}.` : '';
    const first = late[0];
    out.push({ area: 'Products', type: `${i.product}, version`, kind: 'Version', who: 'code', team, product: i.product,
      say: `${i.product} is still on ${i.uses}: ${late.length === 1 ? `${first.version} was to be taken by ${first.moveBy}` : `${late.length} releases were to be taken by now, the first, ${first.version}, by ${first.moveBy}`} (latest ${i.latest}). ${hits.length ? `${hits.length} breaking change${hits.length === 1 ? '' : 's'} since touch${hits.length === 1 ? 'es' : ''} ${count(n.touched, 'use')} in ${files.size} of its files${docs ? `, docs included` : ''}: ${hits.slice(0, 3).map((t) => t.change.says).join(' · ')}${hits.length > 3 ? ` · and ${hits.length - 3} more` : ''}.${unsure}` : n.unsure ? `None of its uses changes for certain.${unsure}` : unread ? `No use found that the changes since touch, but ${unread}, so it could not tell.` : 'The changes since change nothing in it.'}`,
      todo: `Move ${i.product} to ${i.latest}${hits.length || n.unsure ? ', changing what rms-design-system-engine --products lists for it' : ''}.` });
  }
  return out;
}
