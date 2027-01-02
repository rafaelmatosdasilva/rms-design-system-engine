// usage-days.mjs - how many times a product used each component on the days before today, read from the history of its
// own repository with the very count today's number is made with (usage-map.mjs), so the last day is the table's own.
//
// The Usage page's past was read for a product whose page is one file of the project (usage-history.mjs). A product known
// by its repository is a folder of files whose imports lead to one another, so a day is its whole folder as the commit of
// that day held it: the same walk, the same limits, each import followed in that day's files and never in today's.
// Nothing is checked out: each commit's list of files is read once, and every text the days need by one git, by blob. A
// file that says the same, with its imports leading to the same places, is counted once however many days hold it.
//
//   usesByDay(ROOT, cfg, products, { names, cls, definedIn, ends, keep }) → { <key>: [{ name: uses } | null, ...] }
//        products: [{ key, dir }] · ends: the ends of the days asked for (usage-history.mjs dayEnds) · keep: the folder
//        each day's count is kept in, by its commit, so a build counts only the days since the last one. null: the
//        product had no commit yet. A product that is no checkout, or whose history cannot be read, is left out
//   cutShort(dir) → whether its history was fetched only from a day on
//   workOf(products, ends) → how many files that would read
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DISK } from './path-aliases.mjs';
import { fileUses, productFiles, productResolver } from './usage-map.mjs';
import { isTestFile, isTestFolder } from './test-files.mjs';

const git = (cwd, args, more = {}) => { const r = spawnSync('git', args, { cwd, maxBuffer: 1024 * 1024 * 1024, stdio: ['pipe', 'pipe', 'ignore'], ...more }); return r.status === 0 ? r.stdout : null; };
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const sha = (t) => createHash('sha1').update(t).digest('hex');

// What an import can lead to and be read in. Any other file (a picture, a style) is only known to be there.
const CODE = /\.(?:jsx|tsx|vue|svelte|mdx|html?|[mc]?[jt]s)$|(?:^|\/)(?:package|tsconfig|jsconfig)\.json$/i;
const passed = (rel) => { const at = rel.split('/'); return /\.min\.\w+$/.test(rel) || isTestFile(rel) || at.slice(0, -1).some((d) => d === 'node_modules' || isTestFolder(d)); };

// The commit each day ended on, on the branch itself: a merge is the day it was merged, never the day its work was done.
export function commitsAt(dir, ends) {
  const log = (git(dir, ['log', '--first-parent', '--format=%H %cI', '--', '.'], { encoding: 'utf8' }) ?? '').trim().split('\n').filter(Boolean).map((l) => { const [h, at] = l.split(' '); return { h, at: new Date(at) }; });
  return ends.map((end) => log.find((x) => x.at <= end)?.h ?? null);
}

// A commit's files under a folder: Map(path from the folder → blob).
export function treeOf(dir, commit) {
  const out = new Map();
  for (const l of (git(dir, ['ls-tree', '-r', '-z', commit], { encoding: 'utf8' }) ?? '').split('\0')) { const m = /^100\d+ blob (\w+)\t([\s\S]+)$/.exec(l); if (m) out.set(m[2], m[1]); }
  return out;
}

// Many blobs, read by one git a few thousand at a time. → adds each to texts
export function readBlobs(dir, blobs, texts, { each = 2000 } = {}) {
  const want = blobs.filter((b) => !texts.has(b));
  for (let n = 0; n < want.length; n += each) {
    const out = git(dir, ['cat-file', '--batch'], { input: want.slice(n, n + each).join('\n') + '\n' });
    for (let i = 0; out && i < out.length;) {
      const end = out.indexOf(10, i), m = /^(\w+) blob (\d+)$/.exec(out.toString('latin1', i, end));
      i = end + 1;
      if (!m) { if (end < 0) break; continue; }
      texts.set(m[1], out.toString('utf8', i, i + Number(m[2])));
      i += Number(m[2]) + 1;
    }
  }
}

// A product's folder as one commit held it, for the readers that walk it and follow its imports.
function folderAt(dir, tree, textOf, disk) {
  const at = new Map(), folders = new Map([[dir, []]]), over = (p) => p.slice(0, p.lastIndexOf(sep));
  const put = (p, isDir) => { const d = over(p); let l = folders.get(d); if (!l) { folders.set(d, l = []); put(d, true); } l.push({ name: p.slice(d.length + 1), isDirectory: () => isDir }); };
  for (const [rel, blob] of tree) { const p = dir + sep + (sep === '/' ? rel : rel.split('/').join(sep)); at.set(p, blob); put(p, false); }
  for (const l of folders.values()) l.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));   // as a folder is listed
  // What is installed is in no commit, and the system itself is as it is today: both are read where they are.
  const past = (p) => p.startsWith(dir + sep) && !p.includes(`${sep}node_modules${sep}`) && p !== join(dir, '.git') && !p.startsWith(join(dir, '.git') + sep);
  const io = {
    holds: past,
    folders: (p) => (p === dir || past(p + sep) ? (folders.get(p) ?? []).filter((e) => e.isDirectory()).map((e) => e.name) : DISK.folders(p)),
    isFile: (p) => { if (past(p)) return at.has(p); if (!disk.files.has(p)) disk.files.set(p, DISK.isFile(p)); return disk.files.get(p); },
    read: (p) => {
      if (past(p)) { if (!at.has(p)) throw new Error('not in this commit'); return textOf(at.get(p), p); }
      if (!disk.texts.has(p)) { let t = null; try { t = DISK.read(p); } catch { /* not there */ } disk.texts.set(p, t); }
      if (disk.texts.get(p) == null) throw new Error('not here');
      return disk.texts.get(p);
    },
  };
  return { at, io, list: (d) => folders.get(d) ?? [] };
}

// How many files counting these products on these days would read, so a build can count a large one by the week.
export function workOf(products, ends) {
  let n = 0;
  for (const { dir } of products) { const own = new Set(commitsAt(dir, ends).filter(Boolean)); if (own.size > 1) n += own.size * [...treeOf(dir, 'HEAD').keys()].filter((rel) => CODE.test(rel) && !passed(rel)).length; }
  return n;
}

// Whether a product's history was fetched only from a day on (product-repos.mjs), so what came before is not known.
export const cutShort = (dir) => git(dir, ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' })?.trim() === 'true';

export function usesByDay(ROOT, cfg = {}, products = [], { names = [], cls = {}, definedIn = {}, ends = [], keep = null } = {}) {
  const root = resolve(ROOT), systemFiles = Object.values(definedIn), out = {}, system = {}, disk = { files: new Map(), texts: new Map() };
  // What a kept count depends on beside its commit: the components, their own files, and the code that counts.
  const reader = ['usage-days', 'usage-map', 'import-uses', 'page-check', 'path-aliases', 'workspace-dirs', 'class-use', 'test-files', 'class-components', 'product-departures', 'part-groups'].map((f) => { try { return readFileSync(join(dirname(fileURLToPath(import.meta.url)), `${f}.mjs`), 'utf8'); } catch { return ''; } });
  const sign = sha(JSON.stringify([names, cls, definedIn, cfg.usage ?? null, cfg.imports ?? null, systemFiles.map((f) => { try { return sha(DISK.read(resolve(root, f))); } catch { return null; } }), sha(reader.join('\0'))]));
  let productOf = null;
  for (const { key, dir } of products) {
    try {
      const commits = commitsAt(dir, ends);
      if (!commits.some(Boolean)) continue;
      const file = keep && join(keep, `${String(key).replace(/[^\w.-]+/g, '-')}.json`), kept = file ? readJson(file) : null;
      const known = kept?.sign === sign ? kept.commits ?? {} : {}, got = {};
      const missing = [...new Set(commits.filter((c) => c && !known[c]))];
      if (missing.length) {
        const trees = new Map(missing.map((c) => [c, treeOf(dir, c)])), texts = new Map();
        readBlobs(dir, [...new Set([...trees.values()].flatMap((t) => [...t].filter(([rel]) => CODE.test(rel) && !passed(rel)).map(([, b]) => b)))], texts);
        // One an import leads to that was not among them is read when it is asked for.
        const textOf = (blob, p) => { if (!texts.has(blob)) { if (CODE.test(p.split(sep).join('/')) || /\.json$/i.test(p)) readBlobs(dir, [blob], texts); if (!texts.has(blob)) texts.set(blob, ''); } return texts.get(blob); };
        productOf ??= productResolver(root, cfg, { systemFiles });
        const owner = new Map(), ownerOf = (p) => { if (!owner.has(p)) owner.set(p, productOf(p)); return owner.get(p); };
        const shared = { ...system, parsed: new Map() }, tags = new Map(), counted = new Map();
        for (const [commit, tree] of trees) {
          if (!tree.size) { got[commit] = {}; continue; }
          const { at, io, list } = folderAt(dir, tree, textOf, disk), total = {};
          for (const f of productFiles(root, cfg, { systemFiles, definedIn, read: io.read, then: { dir, list, io, productOf: ownerOf, shared, tags } })) {
            const l = f.links, id = `${f.file}\0${at.get(resolve(root, f.file))}\0${l ? JSON.stringify([l.uses.map((u) => [u.name, u.file, u.exported, u.tag, u.part, u.within]), [...l.covered], l.unfollowed.map((u) => u.local)]) : ''}`;
            if (!counted.has(id)) { const n = []; fileUses(names, f, { cls, definedIn, byImport: true }, (name, uses) => n.push([name, uses])); counted.set(id, n); }
            for (const [name, uses] of counted.get(id)) total[name] = (total[name] ?? 0) + uses;
          }
          got[commit] = total;
        }
        for (const k of ['pkgs', 'markupOf', 'systemAt', 'followed', 'groups']) system[k] = shared[k];
      }
      const all = Object.fromEntries([...new Set(commits.filter(Boolean))].map((c) => [c, known[c] ?? got[c]]));
      if (file && missing.length) try { mkdirSync(keep, { recursive: true }); writeFileSync(file, JSON.stringify({ sign, commits: all })); } catch { /* counted again next time */ }
      out[key] = commits.map((c) => (c ? all[c] : null));
    } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* today's number alone */ }
  }
  return out;
}
