// path-aliases.mjs - where a project's path aliases lead, read wherever its settings keep them.
//
// A product imports the system through names of its own (@/ui, @ui/button, ui/button), and says where each leads in its
// settings. Those settings are rarely one file: a product's tsconfig.json extends the one its team shares, or only
// points at the projects it is made of. Read from the product's own file alone, a product was told to add aliases it
// already had, and its uses were missing from every count. This is the one reader of them, for every count and check.
//
//   parseSettings(text) → a settings file's object, its comments, trailing commas and web addresses read as written, or null
//   aliasesOf(ROOT, io, { from }) → the aliases a file in the folder `from` (ROOT by default) can write, longest name first
//       each: { from, to, … } from: the name ('' for what is written from baseUrl) · to: the folder or file it leads to ·
//       assumed: @ and ~ taken for src/, which no setting says. An alias with several places has an entry for each
//       .keptIn: the settings file that holds them, where one more is added · .gone: [{ name, by, pkg? }] a settings
//       file one extends that is not here, so what it says is not known
//   aliasReader(ROOT, io) → (file) => the aliases that file can write, its own project's · .projectOf(file) → that folder
//   aliasOf(aliases, spec) → the entries of the alias an import is written through, [] for none
//   leadingTo(aliases, spec) → the same entries, each with the path that import leads to (at), a file there or not
//   resolveImport(spec, file, { aliases, io }) → { file } | { file: null, wanted } | { external: true }
//       aliases: a list, or a reader
//   systemPackageOf(ROOT, cfg) → the package name a product imports the system by, or null
//   packageEntry(ROOT, io) → the file that bare name leads to, or null
//
// Read as TypeScript reads them: a file's own paths replace the ones it extends, a path is read from the folder of the
// file that writes it, and a later file of a list wins. Of the projects a file references, those that take in the
// importing folder. Read-only, no dependency.
import { readFileSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { foldersIn, workspaceDirs } from './workspace-dirs.mjs';
import { slashed } from './shown-path.mjs';

// Where files are read from: the disk, or a product's folder as one of its commits held it (usage-days.mjs).
export const DISK = { read: (p) => readFileSync(p, 'utf8'), isFile: (p) => { try { return statSync(p).isFile(); } catch { return false; } }, folders: foldersIn };

const TS = ['tsconfig.json', 'jsconfig.json', 'tsconfig.app.json', 'tsconfig.lib.json'];
const BUNDLER = ['vite.config.js', 'vite.config.ts', 'vite.config.mjs', 'vite.config.mts', 'vue.config.js', 'svelte.config.js', 'nuxt.config.ts'];
// What makes a folder a project of its own, for the files under it.
export const CONFIGS = ['tsconfig.json', 'jsconfig.json', 'vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs', 'nuxt.config.ts', 'vue.config.js', 'package.json'];
const FAR = 14;   // folders up

// Text inside quotes is never a comment nor a comma to drop: "https://…" and "@/*" are values.
const STRING = '"(?:[^"\\\\\\n]|\\\\.)*"';
const without = (re) => (t) => t.replace(re, (m) => (m[0] === '"' ? m : ' '));
const noComments = without(new RegExp(`${STRING}|//[^\\n]*|/\\*[\\s\\S]*?\\*/`, 'g'));
const noLastCommas = without(new RegExp(`${STRING}|,(?=\\s*[}\\]])`, 'g'));
export function parseSettings(text) {
  try { const j = JSON.parse(noLastCommas(noComments(String(text ?? '').replace(/^\uFEFF/, '')))); return j && typeof j === 'object' ? j : null; } catch { return null; }
}

const listOf = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]).filter((v) => typeof v === 'string' && v);
// Each folder from one up to the top, stopping after the one that holds the repository.
function* upFrom(dir, io) {
  for (let d = dir, k = 0; k < FAR; k++, d = dirname(d)) {
    yield d;
    if (d === dirname(d) || io.isFile(join(d, '.git', 'HEAD')) || io.isFile(join(d, '.git'))) return;
  }
}
const within = (dir, p) => p === dir || p.startsWith(dir.endsWith(sep) ? dir : dir + sep);

// The file a package's settings are in: the one it names, else its tsconfig.json.
function packageSettings(spec, from, io) {
  const parts = spec.split('/'), name = parts.splice(0, spec[0] === '@' ? 2 : 1).join('/'), sub = parts.join('/');
  const inside = (dir) => {
    const pkg = parseSettings(read(join(dir, 'package.json'), io)), given = pkg?.exports?.[sub ? `./${sub}` : '.'] ?? (sub ? null : pkg?.exports);
    const named = typeof given === 'string' ? given : given?.default ?? given?.import ?? given?.require ?? null;
    return [...(typeof named === 'string' && /\.json$/.test(named) ? [named] : []), ...(sub ? [sub, `${sub}.json`, `${sub}/tsconfig.json`] : [pkg?.tsconfig, 'tsconfig.json'])].filter((x) => typeof x === 'string').map((x) => join(dir, x)).find((f) => /\.json$/.test(f) && io.isFile(f)) ?? null;
  };
  for (const d of upFrom(from, io)) { const f = inside(join(d, 'node_modules', name)); if (f) return f; }
  // A package of the same workspace is here before anything is installed.
  for (const d of upFrom(from, io)) {
    const pkg = parseSettings(read(join(d, 'package.json'), io));
    for (const w of workspaceDirs(d, pkg, { read: io.read, folders: io.folders ?? (() => []) })) if (parseSettings(read(join(w, 'package.json'), io))?.name === name) { const f = inside(w); if (f) return f; }
  }
  return null;
}
const read = (p, io) => { try { return io.read(p); } catch { return ''; } };
const oneOf = (base, io) => [base, `${base}.json`, join(base, 'tsconfig.json')].find((f) => io.isFile(f)) ?? null;

// A settings file with what it extends put together: { baseUrl, paths, include, files }, each { value, at: the folder of
// the file that says it, by: that file }. done: the files already read, each once, so two that extend each other end.
function settingsOf(file, io, gone, done) {
  if (done.has(file)) return done.get(file);
  const own = parseSettings(read(file, io)), at = dirname(file), out = {};
  done.set(file, out);
  if (!own) return out;
  for (const spec of listOf(own.extends)) {
    const pkg = !spec.startsWith('.') && !isAbsolute(spec);
    const f = pkg ? packageSettings(spec, at, io) : oneOf(resolve(at, spec), io);
    if (!f) { gone.push({ name: pkg ? spec.split('/').slice(0, spec[0] === '@' ? 2 : 1).join('/') : spec, by: file, ...(pkg ? { pkg } : {}) }); continue; }
    Object.assign(out, settingsOf(f, io, gone, done));
  }
  const say = (k, value) => { if (value != null) out[k] = { value, at, by: file }; };
  say('baseUrl', typeof own.compilerOptions?.baseUrl === 'string' ? own.compilerOptions.baseUrl : null);
  say('paths', own.compilerOptions?.paths && typeof own.compilerOptions.paths === 'object' ? own.compilerOptions.paths : null);
  say('include', Array.isArray(own.include) ? listOf(own.include) : null);
  say('files', Array.isArray(own.files) ? listOf(own.files) : null);
  return out;
}

// Whether a settings file takes in what is in a folder, or in one under it. One that says nothing takes in its own
// folder whole, but for hidden folders and installed packages.
function takesIn(file, set, dir) {
  const home = dirname(file), hidden = (from) => relative(from, dir).split(sep).some((d) => /^\.[^.]|^node_modules$/.test(d));
  if (!set.include && set.files) return set.files.value.some((f) => within(dir, resolve(set.files.at, f)));
  return (set.include?.value ?? ['**/*']).some((g) => {
    const path = slashed(g).replace('${configDir}', slashed(home)), many = path.includes('*');
    const at = resolve(set.include?.at ?? home, many ? path.split('*')[0].replace(/[^/]*$/, '') || '.' : path);
    return within(dir, at) || ((many || !/\.\w+$/.test(path)) && within(at, dir) && !hidden(at));
  });
}

// The entries one settings file gives.
function entriesOf(file, set) {
  const home = dirname(file), place = (v, at) => (v.startsWith('${configDir}') ? join(home, v.slice(12)) : resolve(at, v));
  const base = set.baseUrl ? place(set.baseUrl.value, set.baseUrl.at) : null, out = [];
  for (const [name, places] of Object.entries(set.paths?.value ?? {})) for (const place of listOf(places)) { const e = pathEntry(name, place, base ?? set.paths.at, home); if (e) out.push(e); }
  if (base) out.push({ from: '', to: base, glued: true });
  return out;
}
// One line of paths: a name and a place, either with one * for what the import adds.
function pathEntry(name, place, at, home = at) {
  const star = name.indexOf('*'), full = (v) => (v.startsWith('${configDir}') ? join(home, v.slice(12)) : resolve(at, v));
  if (star < 0) return { from: name, to: full(place), exact: true };
  if (star !== name.length - 1) return null;
  const from = name.slice(0, -1), glued = !!from && !from.endsWith('/') || !from, [before, after] = place.split('*');
  const to = full(before.replace(/\/$/, '') || '.');
  return { from: from.replace(/\/$/, ''), to, ...(glued ? { glued } : {}), ...(after == null ? { whole: true } : { ...(after ? { after } : {}), ...(before && !before.endsWith('/') ? { joined: true } : {}) }) };
}

// A bundler's settings: its resolve.alias, as an object or a list, and those of a file of the project's own it brings in.
const CALL = String.raw`(?:fileURLToPath\(\s*new URL\(\s*['"]([^'"]+)['"]|(?:path\.)?(?:resolve|join)\(\s*(?:__dirname|import\.meta\.dirname|process\.cwd\(\))\s*,\s*((?:['"][^'"]+['"]\s*,?\s*)+)|['"](\.{0,2}\/[^'"]+)['"])`;
const KEYED = new RegExp(String.raw`['"]?([@~$#][\w/-]*|[A-Za-z][\w-]*)['"]?\s*:\s*${CALL}`, 'g');
const LISTED = new RegExp(String.raw`find\s*:\s*['"]([^'"]+)['"]\s*,\s*replacement\s*:\s*${CALL}`, 'g');
function bundlerEntries(file, io, seen = new Set()) {
  if (seen.has(file) || seen.size > 10) return [];
  seen.add(file);
  const t = read(file, io), at = dirname(file), out = [];
  const blocks = [...t.matchAll(/\balias\s*:\s*\{/g)].map((m) => { let d = 0, i = m.index + m[0].length - 1; for (; i < t.length; i++) { if (t[i] === '{') d++; else if (t[i] === '}' && !--d) break; } return [m.index + m[0].length, i]; });
  const add = (name, m) => { const dir = m[2] ?? (m[3] ? join(...[...m[3].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1])) : m[4]); if (dir) out.push({ from: name.replace(/\/$/, ''), to: m[4]?.[0] === '/' ? join(at, dir) : resolve(at, dir) }); };
  for (const m of t.matchAll(KEYED)) if (/^[@~$#]/.test(m[1]) || blocks.some(([a, b]) => m.index >= a && m.index < b)) add(m[1], m);
  for (const m of t.matchAll(LISTED)) add(m[1], m);
  for (const m of t.matchAll(/\b(?:from\s*|import\s*\(?\s*|require\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const f = ['', '.ts', '.js', '.mjs', '.mts'].map((e) => resolve(at, m[1]) + e).find((p) => io.isFile(p) && /\.[mc]?[jt]s$/.test(p));
    if (f) out.push(...bundlerEntries(f, io, seen));
  }
  return out;
}

export function aliasesOf(ROOT, io = DISK, { from = ROOT } = {}) {
  const root = resolve(ROOT), start = resolve(from), gone = [];
  const out = BUNDLER.flatMap((f) => bundlerEntries(join(root, f), io));
  // The nearest TypeScript settings at the importing folder or above it. One above the project holds for it only where
  // it takes the folder in.
  let kept = null, above = [], own = [];
  for (const d of upFrom(start, io)) {
    const names = TS.filter((f) => io.isFile(join(d, f)));
    if (!names.length) continue;
    const outside = d !== root && within(d, root), queue = names.map((f) => join(d, f)), seen = new Set(), done = new Map(), got = [];
    for (const f of queue) {
      if (seen.has(f)) continue;
      seen.add(f);
      const mine = names.includes(basename(f)) && dirname(f) === d, set = settingsOf(f, io, gone, done);
      if ((mine && !outside) || takesIn(f, set, start)) {
        got.push(...entriesOf(f, set));
        if (set.paths && !/[\\/]node_modules[\\/]/.test(set.paths.by)) kept ??= set.paths.by;
      }
      const j = parseSettings(read(f, io));
      for (const r of Array.isArray(j?.references) ? j.references : []) { const p = typeof r?.path === 'string' ? oneOf(resolve(dirname(f), r.path), io) : null; if (p) queue.push(p); }
    }
    if (outside) above = got; else own = got;
    break;
  }
  out.push(...own);
  // A package's own short names (imports in its package.json).
  for (const d of upFrom(start, io)) {
    const t = read(join(d, 'package.json'), io); if (!t) continue;
    for (const [name, v] of Object.entries(parseSettings(t)?.imports ?? {})) { const to = typeof v === 'string' ? v : v?.source ?? v?.import ?? v?.default; const e = typeof to === 'string' && to.startsWith('.') ? pathEntry(name, to, d) : null; if (e) out.push(e); }
    break;
  }
  // @ and ~ for src/ when the project's own settings give neither: assumed, so what cannot be followed through one is
  // told apart from an alias the settings do have.
  for (const name of ['@', '~']) if (!out.some((a) => a.from === name && !a.exact)) out.push({ from: name, to: join(root, 'src'), assumed: true });
  out.push(...above);
  const said = new Set(out.map((a) => JSON.stringify(a)));   // the same line read from two files is one
  out.splice(0, out.length, ...[...said].map((a) => JSON.parse(a)));
  out.sort((a, b) => b.from.length - a.from.length || !!b.exact - !!a.exact);
  return Object.assign(out, { keptIn: kept, gone });
}

// What an import adds to an alias's name, or null when it is not written through it.
function addedTo(a, spec) {
  if (spec === a.from) return a.glued ? null : '';
  if (a.exact) return null;
  return a.glued ? (spec.startsWith(a.from) ? spec.slice(a.from.length) : null) : spec.startsWith(a.from + '/') ? spec.slice(a.from.length + 1) : null;
}
const leadsTo = (a, spec) => { const rest = addedTo(a, spec); return a.whole || a.exact ? a.to : a.joined ? a.to + rest + (a.after ?? '') : join(a.to, rest + (a.after ?? '')); };
export function aliasOf(aliases, spec) {
  const first = aliases.find((a) => a.from && addedTo(a, spec) != null);
  return first ? aliases.filter((a) => a.from === first.from && addedTo(a, spec) != null) : [];
}
export const leadingTo = (aliases, spec) => aliasOf(aliases, spec).map((a) => ({ ...a, at: leadsTo(a, spec) }));

// Each file read once, for as long as one reader lives.
function remembered(io) {
  const of = (fn) => { const had = new Map(); return (p) => { if (!had.has(p)) { let v; try { v = { is: fn(p) }; } catch (error) { v = { error }; } had.set(p, v); } const v = had.get(p); if (v.error) throw v.error; return v.is; }; };
  return { read: of(io.read), isFile: of(io.isFile), folders: of(io.folders ?? (() => [])) };
}

export function aliasReader(ROOT, disk = DISK) {
  const io = remembered(disk), root = resolve(ROOT), projects = new Map(), byFolder = new Map();
  const projectOf = (file) => {
    const start = dirname(file);
    if (projects.has(start)) return projects.get(start);
    let d = start, found = root;
    for (let k = 0; k < 12 && d !== dirname(d); k++, d = dirname(d)) if (CONFIGS.some((c) => io.isFile(join(d, c)))) { found = d; break; }
    projects.set(start, found);
    return found;
  };
  const of = (file) => { const d = dirname(file); if (!byFolder.has(d)) byFolder.set(d, aliasesOf(projectOf(file), io, { from: d })); return byFolder.get(d); };
  return Object.assign(of, { projectOf });
}

// An import's path to a file, from the folder of the file that writes it (../src/tile/Tile).
export const pathFrom = (dir, to) => { const r = slashed(relative(dir, to)); return r.startsWith('.') ? r : `./${r}`; };

export const EXTS = ['', '.vue', '.svelte', '.tsx', '.jsx', '.ts', '.js', '/index.vue', '/index.tsx', '/index.jsx', '/index.ts', '/index.js'];
function fileAt(base, io) {
  // One path however it was put together: on Windows a folder's own index file would else carry both slashes, and equal nothing.
  for (const e of EXTS) { const p = resolve(base + e); if (io.isFile(p)) return p; }
  // TypeScript writes the name its file is built to (./x-card.js for x-card.ts).
  if (/\.[mc]?jsx?$/.test(base)) for (const p of [base.replace(/js(x?)$/, 'ts$1'), base.replace(/\.js$/, '.tsx')]) if (io.isFile(p)) return p;
  return null;
}
export function resolveImport(from, file, { aliases, io = DISK }) {
  const list = from.startsWith('.') ? [] : typeof aliases === 'function' ? aliases(file) : aliases ?? [];
  const through = aliasOf(list, from), bases = from.startsWith('.') ? [resolve(dirname(file), from)] : through.map((a) => leadsTo(a, from));
  for (const b of bases) { const f = fileAt(b, io); if (f) return { file: f }; }
  // Written from baseUrl, with no alias: a file there, else a package.
  if (!from.startsWith('.') && !from.startsWith('/')) for (const a of list.filter((x) => !x.from)) { const f = fileAt(leadsTo(a, from), io); if (f) return { file: f }; }
  return bases.length ? { file: null, wanted: bases[0] } : { external: true };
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
