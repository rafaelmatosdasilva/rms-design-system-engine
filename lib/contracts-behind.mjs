// contracts-behind.mjs - whether the contracts on disk were written before the latest Figma scan, or before a change to
// the code they are written from: what the control center's Contract card says (scan-status.mjs).
//
// The code they are written from is the components' own files, what sits in the same folders, and the token files. A
// change anywhere else (a page of docs, a product, a test) leaves them as current as they were, whatever the commit.
// What they were built from is contracts/built.json, on the computer that wrote them. Contracts a team commits arrive
// without it, so there the commit that last changed them is what the code is compared with.
//
//   contractsBehind(ROOT, cfg, built) → { written, older: 'figma' | 'code' | null }, or null when nothing says when
//                                       they were written. built: this build's own stamp (stamp.mjs)
//   codeOfContracts(ROOT, cfg)        → (path) => is it code the contracts are written from
import { readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { isAbsolute, join, posix, relative, resolve } from 'node:path';
import { stampOf, compareStamps } from './stamp.mjs';
import { codeFilesOf } from './intent-layer.mjs';
import { tokenFilesOf } from './token-file-check.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
import { slashed } from './shown-path.mjs';

const CODE = /\.(html?|[cm]?[jt]sx?|vue|svelte|css|scss|sass|less)$/i;
const git = (cwd, args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout : null; };
const listOf = (out) => String(out ?? '').split('\0').filter(Boolean);

export function codeOfContracts(ROOT, cfg = {}) {
  const rel = (f) => posix.normalize(slashed(isAbsolute(f) ? relative(ROOT, f) : f));
  const files = new Set(), dirs = new Set();
  for (const f of Object.values(codeFilesOf(ROOT, cfg))) { const p = rel(f); files.add(p); dirs.add(posix.dirname(p)); }
  for (const f of [cfg.paths?.themeCSS, cfg.paths?.componentCSS, cfg.paths?.structureContract].flat().filter((x) => typeof x === 'string' && x)) files.add(rel(f));
  for (const f of tokenFilesOf(ROOT, cfg)) files.add(rel(f.file));
  return (path) => files.has(path) || (CODE.test(path) && dirs.has(posix.dirname(path)) && !isTestFile(path, { root: ROOT }) && !isStoryFile(path, { root: ROOT }));
}

export function contractsBehind(ROOT, cfg = {}, built = {}) {
  const dir = cfg.contracts?.out ?? 'contracts', abs = resolve(ROOT, dir);
  let any; try { any = readdirSync(abs).some((n) => n.endsWith('.contract.json')); } catch { return null; }
  if (!any) return null;
  const stamp = stampOf(join(abs, 'built.json'));
  let since = stamp?.code ?? null, written = stamp?.at ?? null;
  if (!written) {
    [since, written] = String(git(ROOT, ['log', '-1', '--format=%H%x09%cI', '--', dir]) ?? '').trim().split('\t');
    if (!since || !written) return null;
  }
  if (stamp && compareStamps(stamp, built).inputs.figma === 'newer') return { written, older: 'figma' };
  if (!since) return { written, older: null };
  const isCode = codeOfContracts(ROOT, cfg);
  const diff = (filter) => listOf(git(ROOT, ['diff', '--name-only', '--no-renames', '--relative', '-z', `--diff-filter=${filter}`, since, '--', '.'])).filter(isCode);
  // Changed since that commit and, with the stamp, touched after they were written: an edit not yet committed when they
  // were written was read by them already, and committing it afterwards changes nothing.
  const after = (f) => { if (!stamp) return true; try { return statSync(join(ROOT, f)).mtimeMs > Date.parse(written); } catch { return true; } };
  const fresh = listOf(git(ROOT, ['ls-files', '--others', '--exclude-standard', '-z'])).filter(isCode);
  const moved = [...diff('ACMT'), ...fresh].some(after) || (!stamp?.dirty && diff('D').length > 0);
  return { written, older: moved ? 'code' : null };
}
