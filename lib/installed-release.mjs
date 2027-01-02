// installed-release.mjs - the release of the system a product has installed, and the files its agents read, out of the
// product's own node_modules.
//
// A release may carry the files an agent and the checks read (agent-files.mjs puts them in the package). So a product is
// held to the release it has: its props, its tokens, its rules. What is read is always said. A release that carries none
// is never answered with today's rules in silence: the system's own repository at that version is read where its tag is
// there, else the system as it is today, and the line says which.
//
// Found as Node finds a package: from the file's folder up, through a workspace's top, a link of pnpm's followed. A
// product whose package is a link to the system's own folder installs no release, so the system as it is is the right one.
//
//   installedReleases(from, { names, root })  → [{ package, version, dir, files, manifest } | { package, linked } |
//                                                { package, missing, asked }] the system's packages a product asks for
//   filesFor(releases)                        → { dir, read, done() } one folder to read, several packages joined
//   releaseFor(ROOT, cfg, from)               → { dir, read, done() } for a question asked from a folder (dir null: today's)
//   todayLine(ROOT, cfg, from)                → the line an answer about today's system adds when a product asked for it
//   truthInstalled(ROOT, cfg, abs, makeTruth) → { truth, read } for an edit to a product's file, or null when the file
//                                                is no product's (read: what pinned-release.mjs readLine says)
import { existsSync, readFileSync, readdirSync, realpathSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, relative, dirname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { packageFolders } from './package-check.mjs';
import { lockedVersion, specVersion, systemVersion } from './releases.mjs';
import { systemRules } from './system-advice.mjs';
import { installedLibraries } from './own-behaviour.mjs';
import { slashed } from './shown-path.mjs';

export const AGENT_FILES = 'agent-files', MANIFEST = 'release.json', CHECKS = 'checks.json', THEME = 'tokens.css', FORMAT = 1;

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const text = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
const inside = (dir, f) => f === dir || f.startsWith(dir + sep);

// The folders up from here, each with a package.json: the product's own, then its workspace's top.
function foldersUp(from) {
  const out = [];
  for (let at = resolve(from); ; at = dirname(at)) {
    if (existsSync(join(at, 'package.json'))) out.push(at);
    if (existsSync(join(at, '.git')) || dirname(at) === at) return out;
  }
}
function placeOf(from, name) {
  for (let at = resolve(from); ; at = dirname(at)) {
    const p = join(at, 'node_modules', ...name.split('/'));
    if (existsSync(join(p, 'package.json'))) return p;
    if (dirname(at) === at) return null;
  }
}

// names: the system's packages. Without them (no system on this computer), only a package that carries the files says it
// is one. root: the system's folder, whose own files are never a product's.
export function installedReleases(from, { names = null, root = null } = {}) {
  for (const dir of foldersUp(from)) {
    const pkg = json(join(dir, 'package.json')) ?? {};
    if (names?.includes(pkg.name) || (root && resolve(dir) === resolve(root))) return [];
    const asked = { ...pkg.peerDependencies, ...pkg.devDependencies, ...pkg.dependencies }, out = [];
    for (const name of Object.keys(asked).sort()) {
      if (names && !names.includes(name)) continue;
      const at = placeOf(from, name);
      const manifest = at ? json(join(at, AGENT_FILES, MANIFEST)) : null;
      if (!names && !manifest) continue;
      if (!at) { out.push({ package: name, missing: true, asked: lockedVersion(dir, name) ?? specVersion(asked[name]), pnp: existsSync(join(dir, '.pnp.cjs')) }); continue; }
      let real = at; try { real = realpathSync(at); } catch { /* as it is */ }
      if (!slashed(real).includes('/node_modules/')) { out.push({ package: name, linked: true, dir: real }); continue; }
      const mine = manifest?.format === FORMAT;
      out.push({ package: name, version: json(join(at, 'package.json'))?.version ?? null, dir: at, files: mine ? join(at, AGENT_FILES) : null, manifest: mine ? manifest : null, ...(manifest && !mine ? { newer: true } : {}) });
    }
    if (out.length) return out;
  }
  return [];
}

// The folder the checks read. Two packages of the system in one product are read as one: each brings its own components,
// and a token both have is the same token.
export function filesFor(releases = []) {
  const carried = releases.filter((r) => r.files);
  if (!carried.length) return null;
  const read = { installed: carried.map((r) => ({ package: r.package, version: r.version, ...(r.manifest.version && r.manifest.version !== r.version ? { writtenFor: r.manifest.version } : {}) })) };
  if (carried.length === 1) return { dir: carried[0].files, read, done() {} };
  const dir = mkdtempSync(join(tmpdir(), 'rms-installed-'));
  const all = (f) => carried.map((r) => json(join(r.files, f)) ?? {});
  const deep = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b ?? {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !('$value' in v) ? deep(o[k], v) : v; return o; };
  carried.forEach((r, i) => { mkdirSync(join(dir, String(i))); for (const f of readdirSync(r.files)) if (f.endsWith('.contract.json')) writeFileSync(join(dir, String(i), f), text(join(r.files, f))); });
  const checks = all(CHECKS);
  for (const [f, doc] of [['catalog.json', all('catalog.json').reduce(deep, {})], ['tokens.json', all('tokens.json').reduce(deep, {})], [CHECKS, { ...checks.reduce(deep, {}), guards: checks.flatMap((c) => c.guards ?? []), formats: checks.flatMap((c) => c.formats ?? []) }]]) writeFileSync(join(dir, f), JSON.stringify(doc));
  writeFileSync(join(dir, THEME), carried.map((r) => text(join(r.files, THEME))).join('\n'));
  return { dir, read, done: () => rmSync(dir, { recursive: true, force: true }) };
}

// The settings the checks run with on a release's folder: the system's own choices of what to check, everything read from
// the folder.
export function configFor(dir, cfg = {}) {
  const c = json(join(dir, CHECKS))?.config ?? {};
  const { stores: _s, openOptions: _o, build: _b, ...own } = cfg;
  return { ...own, primitives: c.primitives ?? [], componentSelectors: c.componentSelectors ?? {}, ...(c.tailwind !== undefined ? { tailwind: c.tailwind } : {}), figma: c.figma ?? {}, imports: { ...(own.imports ?? {}), replaced: c.imports?.replaced ?? {} },
    paths: { themeCSS: THEME, pluginCSS: [], snapshotVars: 'none.json', snapshotStructure: 'none.json', compPropsSnapshot: 'none.json' }, contracts: { out: '.', authored: CHECKS }, codeReading: { out: CHECKS } };
}

// What the read says when the installed release has no files to read.
function insteadOf(releases, { today = null, tag = null, absent = [] } = {}) {
  const r = releases.find((x) => x.missing) ?? releases[0];
  return { package: r.package, version: r.version ?? r.asked ?? null, ...(r.missing ? { missing: true, ...(r.pnp ? { pnp: true } : {}) } : { none: true, ...(r.newer ? { newer: true } : {}) }), instead: tag ? { tag, ...(absent.length ? { absent } : {}) } : { today } };
}
export function readOf(releases, opts = {}) {
  if (!releases.length) return null;
  if (releases.some((r) => r.files)) { const f = filesFor(releases); f.done(); return f.read; }
  if (releases.every((r) => r.linked)) return { linked: releases.map((r) => r.package) };
  return insteadOf(releases.filter((r) => !r.linked), opts);
}

export const systemPackages = (ROOT) => [...new Set(packageFolders(ROOT).map((p) => p.pkg.name).filter(Boolean))];

// A question asked from a product's folder (--query, --check-ui). ROOT: the system's folder, or the product's own where no
// system is on this computer. null: nobody's product, the system itself.
export function releaseFor(ROOT, cfg = {}, from = ROOT) {
  const root = resolve(ROOT), alone = !existsSync(join(root, 'ds-config.json'));
  if (!alone && inside(root, resolve(from)) && !foldersUp(from).some((d) => d !== root && inside(root, d))) return null;
  const releases = installedReleases(from, alone ? {} : { names: systemPackages(root), root });
  if (!releases.length) return null;
  return filesFor(releases) ?? { dir: null, read: readOf(releases, { today: systemVersion(root, cfg) }), done() {} };
}

// An answer read from the system as it is (--ask, the catalog of a page), asked from a product's folder: the version it
// is about, and where the installed one's own files are. null where the two are the same, or nobody's product asked.
export function todayLine(ROOT, cfg = {}, from = process.env.DESIGN_SYSTEM_ENGINE_PRODUCT_DIR) {
  if (!from) return null;
  let releases = []; try { releases = installedReleases(from, { names: systemPackages(ROOT), root: resolve(ROOT) }).filter((r) => !r.linked && !r.missing); } catch { /* nothing to say */ }
  const today = systemVersion(ROOT, cfg), off = releases.filter((r) => r.version && r.version !== today);
  if (!off.length) return null;
  const files = off.filter((r) => r.files).map((r) => `node_modules/${r.package}/${AGENT_FILES}/`);
  return `This answer is the system as it is today${today ? ` (${today})` : ''}; this product has ${off.map((r) => `${r.package} ${r.version}`).join(' and ')} installed. ${files.length ? `What that release has: ${files.join(' and ')}, or --query <name>.` : 'That release carries no files for agents, so check each name before writing it.'}`;
}

const cssIn = (dir) => {
  const out = [];
  const walk = (d, depth) => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (e.name === 'node_modules' || e.name === AGENT_FILES) continue; const p = join(d, e.name); if (e.isDirectory()) { if (depth < 5) walk(p, depth + 1); } else if (/\.css$/.test(e.name) && !/\.min\.css$/.test(e.name)) out.push(text(p)); } };
  walk(dir, 0);
  return out.join('\n');
};

const kept = new Map();
// atVersion(version) → { truth, tag, absent } of the system's own repository at that version, or null (pinned-release.mjs).
export function truthInstalled(ROOT, cfg, abs, makeTruth, { atVersion = () => null, names = null } = {}) {
  const at = dirname(resolve(ROOT, abs)), root = resolve(ROOT), alone = !existsSync(join(root, 'ds-config.json'));
  const releases = installedReleases(at, alone ? {} : { names: names ?? systemPackages(ROOT), root });
  if (!releases.length) return null;
  const carried = releases.filter((r) => r.files);
  if (!carried.length) {
    if (releases.every((r) => r.linked)) return { truth: null, read: readOf(releases) };
    const first = insteadOf(releases.filter((r) => !r.linked)), then = first.version ? atVersion(first.version) : null;
    return { truth: then?.truth ?? null, read: readOf(releases, then ? { tag: then.tag, absent: then.absent } : { today: systemVersion(ROOT, cfg) }) };
  }
  const key = carried.map((r) => `${r.dir}@${JSON.stringify(r.manifest.files)}`).join('|');
  if (kept.has(key)) return kept.get(key);
  const f = filesFor(releases);
  let out;
  try {
    const own = configFor(f.dir, cfg), truth = makeTruth(f.dir, own), checks = json(join(f.dir, CHECKS)) ?? {}, pkg = carried[0];
    const project = resolve(releases.length ? dirname(pkg.dir.slice(0, slashed(pkg.dir).lastIndexOf('/node_modules/') + 1)) : root);
    truth.themeFiles = new Set();
    // What the folder cannot hold is read from the package beside it or from the product, never from today's system.
    truth.truth.renamedToken = () => null;
    truth.libraries = () => { try { return installedLibraries(project); } catch { return []; } };
    truth.formats = checks.formats ?? [];
    let targets = null;
    const names_ = Object.entries(json(join(f.dir, 'catalog.json'))?.components ?? {}).filter(([, e]) => e.selector);
    truth.copies = names_.length && cfg.systemHealth !== false ? { targets: () => (targets ??= systemRules(`${truth.themeText}\n${carried.map((r) => cssIn(r.dir)).join('\n')}`, Object.fromEntries(names_.map(([n, e]) => [n, e.selector])))) } : null;
    const system = carried.map((r) => r.package).find((n) => n === cfg.imports?.system) ?? pkg.package, replaced = own.imports.replaced;
    truth.imports = { replaced, system, exports: json(join(carried.find((r) => r.package === system).dir, 'package.json'))?.exports ?? null };
    if (truth.a11y) truth.a11y = { styles: () => `${carried.map((r) => cssIn(r.dir)).join('\n')}\n${cssIn(project)}` };
    out = { truth, read: f.read };
  } finally { f.done(); }
  kept.set(key, out);
  return out;
}

// Where a product's folder is said from, for a line of the output.
export const saidFrom = (dir, p) => (inside(resolve(dir), resolve(p)) ? slashed(relative(dir, p)) : slashed(p));
