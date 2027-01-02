// pinned-release.mjs - an edit to pinned work is checked against the release of the system it pinned.
//
// A prototype names the release of the system it is built on (fixed-point.mjs, --prototype --pin). The edit check read
// the system as it is in front of it, so a release made in the middle of the work brought findings that do not apply
// to the page yet: a token renamed in the new release, a component it added, a prop it took away. Now an edit to a file
// whose repository holds a pin is checked against the system at that release, read out of git into a folder of the
// engine's own (once per release, kept for the next edit), and every check says which release it read.
//
//   pinOf(ROOT, abs)                        → { repo, ref, commit } the release a file's work pinned, or null
//   releaseFolder(ROOT, commit)             → the system's folder at that commit, written out once, or null
//   truthAtPin(ROOT, cfg, abs, makeTruth)   → { truth, read } at the pinned release, or null when nothing is pinned
//                                             or the pin is the system in front of the check (read then says so)
//   truthAtCommit(ROOT, cfg, commit, makeTruth) → { truth, today, absent } the system at a commit, whoever asks for it
//   readLine(read)                          → the line a check prints about the release it read, pinned or installed in
//                                             the product (installed-release.mjs)
//
// What the engine writes for itself (the code snapshot, the tokens still to build) is in no release: the release's own
// is read when it has one, else today's, and the line says so. Never writes into the system's or the prototype's folder.
import { existsSync, mkdirSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve, relative, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { repoOf, readPin, refInfo } from './fixed-point.mjs';
import { OUT_DIR, codeSnapshotPath } from './names.mjs';
import { slashed } from './shown-path.mjs';

export const RELEASES_DIR = `${OUT_DIR}/releases`;
const DONE = '.release-complete';
const git = (cwd, args, opts = {}) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'ignore'], ...opts });

// Per process: a hook checks one edit, the pre-push hook and a full run check many, and each asks the same questions.
const repoCache = new Map(), truthCache = new Map();
const repoAt = (dir) => { if (!repoCache.has(dir)) repoCache.set(dir, repoOf(dir)); return repoCache.get(dir); };

export function pinOf(ROOT, abs) {
  const repo = repoAt(dirname(resolve(ROOT, abs)));
  const pin = repo ? readPin(repo) : null;
  const sys = pin?.system;
  if (!sys || !(sys.commit || sys.ref)) return null;
  const sysRepo = repoAt(resolve(ROOT));
  const commit = sys.commit ?? refInfo(sysRepo, sys.ref)?.commit ?? null;
  return commit ? { repo, ref: sys.ref ?? commit.slice(0, 8), commit } : null;
}

// The system at a commit, written out by git alone through an index of its own (as release-impact.mjs does), into the
// engine's folder, once: a folder already complete is used as it is.
export function releaseFolder(ROOT, commit) {
  const repo = repoAt(resolve(ROOT));
  if (!repo || !commit) return null;
  const sub = slashed(relative(repo, resolve(ROOT)));
  const dir = join(resolve(ROOT), RELEASES_DIR, commit.slice(0, 12));
  const at = sub ? join(dir, sub) : dir;
  if (existsSync(join(dir, DONE))) return at;
  const tmp = `${dir}.part-${process.pid}`;
  try {
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    const env = { ...process.env, GIT_INDEX_FILE: join(tmp, '.release-index') };
    git(repo, ['read-tree', commit], { env });
    git(repo, ['checkout-index', '-a', '-f', `--prefix=${slashed(tmp)}/`], { env });
    rmSync(join(tmp, '.release-index'), { force: true });
    writeFileSync(join(tmp, DONE), `${commit}\n`);
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
    return at;
  } catch {
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* the engine's own folder */ }
    return null;
  }
}

// The engine's own files the release has none of are read from today's system, and said. → { truth, today, absent } | null
export function truthAtCommit(ROOT, cfg, commit, makeTruth) {
  const key = `${resolve(ROOT)}@${commit}`;
  if (truthCache.has(key)) return truthCache.get(key);
  const at = releaseFolder(ROOT, commit);
  let out = null;
  if (at) {
    const today = [];
    const snap = codeSnapshotPath(cfg);
    const relCfg = { ...cfg };
    if (!existsSync(resolve(at, snap)) && existsSync(resolve(ROOT, snap))) { relCfg.codeReading = { ...(cfg.codeReading ?? {}), out: resolve(ROOT, snap) }; today.push("the components' props"); }
    const truth = makeTruth(at, relCfg);
    // The release's theme files stand for the ones in front of the check, so an edit to the theme is still the theme's.
    truth.themeFiles = new Set([...truth.themeFiles].map((p) => resolve(ROOT, relative(at, p))));
    // Contracts built here and kept out of git are in no release: the values they list are then not checked, and said.
    const cat = join(cfg.contracts?.out ?? 'contracts', 'catalog.json');
    out = { truth, today, absent: !existsSync(resolve(at, cat)) && existsSync(resolve(ROOT, cat)) ? ['the props and values its contracts list, which that version does not keep in git'] : [] };
  }
  truthCache.set(key, out);
  return out;
}

export function truthAtPin(ROOT, cfg, abs, makeTruth) {
  const pin = pinOf(ROOT, abs);
  if (!pin) return null;
  const here = refInfo(repoAt(resolve(ROOT)));
  // The pin is the system in front of the check: read it where it is.
  if (here?.commit === pin.commit) return { truth: null, read: { ref: pin.ref, commit: pin.commit, pinned: true, here: true, today: [] } };
  const got = truthAtCommit(ROOT, cfg, pin.commit, makeTruth), base = { ref: pin.ref, commit: pin.commit, pinned: true };
  return got ? { truth: got.truth, read: { ...base, today: got.today, ...(got.absent.length ? { absent: got.absent } : {}) } } : { truth: null, read: { ...base, unread: true, today: [] } };
}

// What a product's installed release gave the check, or what was read where it gives none.
function installedLine(r) {
  if (r.linked) return `Read against the system as it is here: this product links to its folder (${r.linked.join(', ')}), so it has no release of its own.`;
  if (r.installed) return `Read against ${r.installed.map((x) => `${x.package} ${x.version}`).join(' and ')}, the release this product has installed${r.installed.some((x) => x.writtenFor) ? ` (${r.installed.filter((x) => x.writtenFor).map((x) => `the files in ${x.package} were written for ${x.writtenFor}`).join(', ')})` : ''}.`;
  const v = r.version ? ` ${r.version}` : '';
  const why = r.pnp ? `${r.package}${v} is installed without a node_modules folder here, so what it carries cannot be opened`
    : r.missing ? `${r.package}${v} is not installed in this product yet`
      : r.newer ? `The files ${r.package}${v} carries for agents were written by a newer engine than this one` : `${r.package}${v}, the release this product has installed, carries no files for agents`;
  const not = r.instead?.absent?.length ? `. Not checked: ${r.instead.absent.join(' and ')}` : '';
  return `${why}. Read instead: ${r.instead?.tag ? `the system's own repository at ${r.instead.tag}` : `the system as it is today${r.instead?.today ? ` (${r.instead.today})` : ''}, which may have names this product does not`}${not}.`;
}

export function readLine(read) {
  if (read && !read.pinned && (read.linked || read.installed || read.none || read.missing)) return installedLine(read);
  if (!read?.pinned) return null;
  if (read.unread) return `Read against today's system: the pinned release ${read.ref} could not be read out of git.`;
  if (read.here) return `Read against ${read.ref}, the release this work pinned, which is the system here.`;
  return `Read against ${read.ref}, the release this work pinned, not the system as it is today${read.today.length ? ` (${read.today.join(' and ')} from today's, which the release does not keep)` : ''}.${read.absent?.length ? ` Not checked: ${read.absent.join(' and ')}.` : ''}`;
}
