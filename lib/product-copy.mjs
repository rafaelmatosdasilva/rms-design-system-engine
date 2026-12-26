// product-copy.mjs - a product that carries a COPY of the system's component files instead of installing the system.
//
// Some teams copy the system's component folder into each product on purpose, to freeze it at a release. Such a
// product depends on no package of the system, so nothing said it used a component, and its release was not known.
// The match is by file, so it reads the same for Vue, React, Angular and Web Components alike: the system's component
// files (component-source.mjs) are looked for in the product by their path inside the component folder, and by their
// content.
//
//   - A file with the same path and the same content is the component at the system's version: the product uses it.
//   - A file with the same path and other content is a modified copy: drift, said as the product "draws its own
//     instead" (the Used in and Products wording of Gate 10), never an error, and never changed (a patch is handed back).
//   - Which release the copy is from: the version the product records itself (a `designSystem` field in its
//     package.json) first, else the system's tagged releases (git tags) compared with the copy, the closest one named
//     with how many files differ from it. A system checkout with no tags says so, and only the product's own record is read.
//
//   systemComponentFiles(ROOT, cfg)         → { dir, files: [{ rel, file, sha, name? }] } the system's component files
//   copyOf(system, productDir, { tags })    → the copy the product carries, or null when it carries none
//   recordedVersion(productDir)             → the release the product's package.json says it copied, else null
//   systemTags(ROOT)                        → [{ tag, time }] the system's tagged releases, newest first ([] when none)
//   closestRelease(ROOT, system, copy, tags) → { tag, differ, time } the tag the copy is closest to, else null
//   detectCopies(ROOT, cfg, products, opts) → { <product name>: copy | undefined }
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, relative, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { codeComponents, componentSourceFiles } from './component-source.mjs';
import { OUT_DIR } from './names.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
import { noteFired } from './check-fires.mjs';

// A version as people say it: the last x.y.z in a text (the same reading as product-list.mjs versionOf).
const versionOf = (v) => { const m = String(v ?? '').match(/\d+\.\d+\.\d+(?:-[\w.]+)?/g); return m ? m[m.length - 1] : null; };
const slash = (p) => String(p).replace(/\\/g, '/');
const CODE = /\.(vue|svelte|jsx?|tsx?|mjs|html|css|scss|sass|less)$/i;
const NOT_COMPONENT = /\.d\.[mc]?[jt]sx?$|(^|\/)(node_modules|dist|build|coverage)\//i;
const SKIP_DIR = /^(node_modules|dist|build|out|coverage|\.git|\.next|\.nuxt|\.output|\.svelte-kit|\.angular|\.cache|\.design-system-engine-out|storybook-static|platforms|www)$/;
const MAX_FILES = 30000, MAX_TAGS = 60;

const lf = (s) => String(s).replace(/\r\n?/g, '\n');
const sha = (s) => createHash('sha1').update(s).digest('hex');
// Git's own id for a file's bytes, so a file in a tag is compared without reading it out.
const blobSha = (s) => { const b = Buffer.from(s, 'utf8'); return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };
const readText = (f) => { try { return readFileSync(f, 'utf8'); } catch { return null; } };
const isCode = (rel) => CODE.test(rel) && !NOT_COMPONENT.test(rel) && !isTestFile(rel, { folders: false }) && !isStoryFile(rel);

// The deepest folder that holds most (three fifths) of a list of files: where a system keeps its components, however
// many other folders hold a few (its templates, its helpers). '' when none holds that many.
const homeDir = (paths) => {
  const count = new Map();
  for (const p of paths) { const parts = slash(dirname(p)).split('/').filter((x) => x && x !== '.'); for (let i = 1; i <= parts.length; i++) { const d = parts.slice(0, i).join('/'); count.set(d, (count.get(d) ?? 0) + 1); } }
  let best = '';
  for (const [d, n] of count) if (n >= paths.length * 0.6 && d.split('/').length > (best ? best.split('/').length : 0)) best = d;
  return best;
};

// The system's component files: every code file in the folder most of its components are in, so a component's own
// styles and helpers beside it are part of its copy. A system whose components are spread over its whole source (no
// folder below its first holds most of them) is read by its component files alone.
export function systemComponentFiles(ROOT, cfg = {}, { names = null } = {}) {
  const root = resolve(ROOT);
  // Only the system's own files: the products beside it and the copies the engine fetched are code roots too, and a
  // product's files are never the system's.
  const own = (f) => !/^\.\.?\//.test(f) && !slash(f).startsWith(OUT_DIR + '/') && existsSync(join(root, f));
  let comps = [];
  try { comps = codeComponents(root, cfg, undefined, { own: true }).filter((c) => own(c.file)); } catch { /* none read */ }
  if (!comps.length) return { dir: '', files: [] };
  const dir = homeDir(comps.map((c) => c.file));
  const wide = dir.split('/').filter(Boolean).length < 2;
  const chosen = wide ? comps.map((c) => c.file) : componentSourceFiles(root, cfg, { own: true }).map((f) => slash(relative(root, f))).filter((f) => f.startsWith(dir + '/') && isCode(f) && own(f));
  const nameOf = new Map(comps.map((c) => [c.file, c.name]));
  const files = [];
  for (const file of [...new Set(chosen)].sort()) {
    const text = readText(join(root, file));
    if (text == null) continue;
    files.push({ rel: dir && file.startsWith(dir + '/') ? file.slice(dir.length + 1) : file, file, sha: sha(lf(text)), name: names?.(file) ?? nameOf.get(file) ?? null });
  }
  return { dir: wide ? '' : dir, wide, files };
}

export function walkProduct(dir) {
  const out = [];
  const walk = (d) => {
    if (out.length >= MAX_FILES) return;
    let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) walk(join(d, e.name)); continue; }
      const p = join(d, e.name), rel = slash(relative(dir, p));
      if (isCode(rel)) out.push(rel);
    }
  };
  walk(dir);
  return out;
}

// The copy a product carries: the folder of the product that holds the system's files at the same paths (the one most of
// them are found in), and how each of them compares. null when fewer than three (or a fifth) are found anywhere.
export function copyOf(system, productDir, { read = readText } = {}) {
  const files = system?.files ?? [];
  if (!files.length || !productDir || !existsSync(productDir)) return null;
  const mine = walkProduct(productDir);
  const byBase = new Map();
  for (const f of files) { const b = basename(f.rel); (byBase.get(b) ?? byBase.set(b, []).get(b)).push(f); }
  const votes = new Map();
  for (const p of mine) for (const s of byBase.get(basename(p)) ?? []) {
    if (p === s.rel) { votes.set('', (votes.get('') ?? 0) + 1); continue; }
    if (p.endsWith('/' + s.rel)) { const at = p.slice(0, p.length - s.rel.length - 1); votes.set(at, (votes.get(at) ?? 0) + 1); }
  }
  const [at, n] = [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0] ?? [null, 0];
  if (at == null || n < Math.min(3, files.length) || n / files.length < 0.2) return null;
  const home = at ? at + '/' : '';
  const mineSet = new Set(mine);
  const same = [], changed = [], missing = [];
  for (const s of files) {
    if (!mineSet.has(home + s.rel)) { missing.push(s); continue; }
    const t = read(join(productDir, home + s.rel));
    (t != null && sha(lf(t)) === s.sha ? same : changed).push(s);
  }
  const theirs = mine.filter((p) => p.startsWith(home) && isCode(p.slice(home.length)));
  const sysRels = new Set(files.map((f) => f.rel));
  const extra = theirs.filter((p) => !sysRels.has(p.slice(home.length)) && !(system.wide));
  return { folder: at || '.', files: files.length, same, changed, missing, extra: extra.length, _home: home, _mine: theirs };
}

// The release the product says it copied, in its package.json: `designSystem` (a version, or { version }) or
// `designSystemVersion`. The same x.y.z reading as a version it installs (versionOf). null when it says none.
export function recordedVersion(productDir) {
  let j; try { j = JSON.parse(readFileSync(join(productDir, 'package.json'), 'utf8')); } catch { return null; }
  const v = j?.designSystem;
  return versionOf(typeof v === 'string' ? v : v?.version) ?? versionOf(j?.designSystemVersion);
}

const git = (ROOT, args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 });

// The system's tagged releases, newest first by the commit each names, at most the newest sixty. [] when its checkout has
// no tags (a shallow clone, or a project that never tagged) or is no checkout.
export function systemTags(ROOT) {   // ROOT: any folder that is a git repository, the system's checkout or a cache of its tags
  try {
    // The commit each tag names (an annotated tag's own date is when it was tagged, not when the release was made).
    const out = git(ROOT, ['for-each-ref', '--format=%(refname:short)\t%(*committerdate:unix)%(committerdate:unix)', 'refs/tags']);
    return out.split('\n').map((l) => l.split('\t')).filter((x) => x[0]).map(([tag, t]) => ({ tag, time: Number(String(t).slice(-10)) || 0 }))
      .sort((a, b) => b.time - a.time).slice(0, MAX_TAGS);
  } catch { return []; }
}

// The tag the copy is closest to: for each, the files of the system's component folder at that tag against the copy's,
// counting a file that differs, one only the tag has and one only the copy has. The fewest differences wins, the newest
// tag on a tie. { tag, differ, time } | null.
export function closestRelease(ROOT, system, copy, tags = systemTags(ROOT), { read = readText } = {}) {
  if (!copy || !tags.length) return null;
  const dir = system.dir ?? '';
  const mine = new Map();
  for (const p of copy._mine) {
    const t = read(join(copy._productDir, p)); if (t == null) continue;
    mine.set(p.slice(copy._home.length), new Set([blobSha(t), blobSha(lf(t))]));
  }
  const ours = (system.wide ? new Set(system.files.map((f) => f.rel)) : null);
  let best = null;
  for (const t of tags) {
    let list; try { list = git(ROOT, ['ls-tree', '-r', t.tag, '--', ...(dir ? [dir] : [])]); } catch { continue; }
    const there = new Map();
    for (const l of list.split('\n')) {
      const m = /^\d+ blob ([0-9a-f]{40})\t(.+)$/.exec(l); if (!m) continue;
      const rel = dir ? m[2].slice(dir.length + 1) : m[2];
      if (isCode(rel) && (!ours || ours.has(rel))) there.set(rel, m[1]);
    }
    if (!there.size) continue;
    let differ = 0;
    for (const [rel, id] of there) { const h = mine.get(rel); if (!h || !h.has(id)) differ++; }
    for (const rel of mine.keys()) if (!there.has(rel) && (!ours || ours.has(rel))) differ++;
    if (!best || differ < best.differ || (differ === best.differ && t.time > best.time)) best = { tag: t.tag, differ, time: t.time };
    if (differ === 0) break;
  }
  return best;
}

// The copy of every product that carries one, ready for the Products page.
//   components  [{ name, files, changed? }] by component, in the product (a component changed when any of its files is)
//   release     { from: 'package.json', version } | { from: 'tags', tag, differ } | { from: 'system', current: true } | null
//   noTags      true when the release is not known because the system's checkout has no tags
export function detectCopies(ROOT, cfg = {}, products = [], { names = null, read = readText, tags = null, remote = null } = {}) {
  const out = {};
  const list = products.filter((p) => p?.dir && existsSync(p.dir));
  if (!list.length) return out;
  const system = systemComponentFiles(ROOT, cfg, { names });
  if (!system.files.length) return out;
  let allTags = tags, asked = null, viaRemote = false;
  for (const p of list) {
    const c = copyOf(system, p.dir, { read });
    if (!c) continue;
    c._productDir = p.dir;
    noteFired('product-copy.mjs', c.changed.map(() => 'changed-copy'));
    const byName = new Map();
    const add = (f, changed) => {
      const name = f.name ?? f.rel.replace(/\.[^./]+$/, '');   // a file no component is named for: its path in the folder (buttons/Primary)
      const e = byName.get(name) ?? { name, files: 0, changed: 0 };
      e.files++; if (changed) e.changed++;
      byName.set(name, e);
    };
    for (const f of c.same) add(f, false);
    for (const f of c.changed) add(f, true);
    const components = [...byName.values()].map((e) => ({ name: e.name, files: e.files, ...(e.changed ? { changed: e.changed } : {}) }));
    const recorded = recordedVersion(p.dir);
    const whole = !c.changed.length && !c.missing.length && !c.extra;
    let release = null, noTags = false, why = null;
    if (recorded) release = { from: 'package.json', version: recorded };
    else if (whole) release = { from: 'system', current: true };
    else {
      // The system's own checkout first; with none (a plain folder), its remote: asked once, for every product.
      let where = ROOT;
      allTags ??= systemTags(ROOT);
      if (!allTags.length && remote) { asked ??= remote() ?? {}; if (asked.tags?.length) { allTags = asked.tags; where = asked.dir; viaRemote = true; } else why = asked.why ?? null; }
      else if (viaRemote) where = asked.dir;
      if (!allTags.length) noTags = true;
      else { const r = closestRelease(where, system, c, allTags, { read }); if (r) release = { from: 'tags', tag: r.tag, differ: r.differ, behind: r.time < allTags[0].time, newest: allTags[0].tag, ...(viaRemote ? { remote: true, ...(asked.stale ? { stale: true } : {}) } : {}) }; }
    }
    out[p.name] = { _paths: [...c.same, ...c.changed].map((f) => c._home + f.rel), folder: c.folder, files: c.files, same: c.same.length, changed: c.changed.length, missing: c.missing.length, extra: c.extra, changedFiles: c.changed.slice(0, 50).map((f) => f.file), components, release, ...(noTags ? { noTags: true, ...(why ? { remoteWhy: why } : {}) } : {}) };
  }
  return out;
}

export const _test = { homeDir, blobSha, lf, sha };
