// A small system with releases, made for one test: its files at each release, committed and tagged, then as they are now.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tempDir } from './helpers.mjs';

export const BLUE = { $type: 'color', $value: { colorSpace: 'srgb', components: [0, 0.4, 1] } };
// One token file of the acme group: each token is the blue one with what is given laid over it.
export const file = (tokens, mode = 'acme') => ({ [`tokens/${mode}.tokens.json`]: JSON.stringify({ acme: { blue: BLUE, ...Object.fromEntries(Object.entries(tokens).map(([n, t]) => [n, { ...BLUE, ...t }])) } }, null, 2) });

const git = (dir, args, day) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=', '-c', 'core.autocrlf=false', ...args], { cwd: dir, stdio: 'pipe', encoding: 'utf8', env: { ...process.env, ...(day ? { GIT_AUTHOR_DATE: `${day}T12:00:00Z`, GIT_COMMITTER_DATE: `${day}T12:00:00Z` } : {}) } });
const put = (dir, files) => {
  for (const n of readdirSync(dir)) if (n !== '.git') rmSync(join(dir, n), { recursive: true, force: true });
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
};
// releases: [{ tag, day, files }] in order. now: the files as they are, left uncommitted (commit: true commits them).
export function system(releases, now, { commit = false } = {}) {
  const dir = tempDir('token-removals-');
  git(dir, ['init', '-q', '-b', 'main']);
  for (const { tag, day = '2026-01-10', files } of releases) {
    put(dir, files);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '--allow-empty', '-m', tag ?? 'work'], day);
    if (tag) git(dir, ['tag', tag], day);
  }
  put(dir, now);
  if (commit) { git(dir, ['add', '-A']); git(dir, ['commit', '-q', '--allow-empty', '-m', 'now'], '2026-05-01'); }
  return dir;
}
export const systemWithRelease = (before, after, { day = '2026-01-10' } = {}) => system([{ tag: 'v1.0.0', day, files: before }], after);
