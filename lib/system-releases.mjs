// system-releases.mjs - the system's tagged releases, read from its own remote when the folder it is built from is no checkout.
//
// A project is often built from a plain folder (a copy of the system's files, with no .git), so it has no tags to compare a
// product's copy with. The system's remote is then asked: `git ls-remote --tags` for the names, and one shallow, blob-less
// fetch of those tags into a cache of its own under .design-system-engine-out (trees only: enough to say which file is
// which at each tag, nothing of the files themselves). Read-only: nothing is pushed, nothing is written to the system's
// folder. The token for the host is sent the way a product is fetched (product-repos.mjs authEnv: an environment setting
// for the one command, never an argument, never in a file or in the address).
//
//   systemRemote(ROOT)                     → { url, host, path } where the system lives, else null
//   remoteTags(ROOT, { offline, git, url }) → { dir, tags, why?, stale? } the cache folder to read tags from, the tags in it
//                                             (as product-copy.mjs systemTags), and why none could be read
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { OUT_DIR } from './names.mjs';
import { tokenFor, authEnv, whyOf } from './product-repos.mjs';
import { projectFromState } from './gitlab-source.mjs';
import { systemTags } from './product-copy.mjs';

const MAX_REMOTE_TAGS = 120;

// Where the system lives: its git remote when the folder is a checkout, else the project its mirror state names (the folder
// was fetched from GitLab by the engine). Never the address with a user name or token in it.
export function systemRemote(ROOT) {
  let cfg = ''; try { cfg = readFileSync(join(resolve(ROOT), '.git', 'config'), 'utf8'); } catch { /* not a checkout */ }
  const url = /\[remote "origin"\][^[]*?url\s*=\s*(\S+)/.exec(cfg)?.[1];
  if (url) {
    const m = /^https?:\/\/(?:[^@/]+@)?([\w.-]+)\/(.+?)(?:\.git)?\/?$/.exec(url) ?? /^git@([\w.-]+):(.+?)(?:\.git)?$/.exec(url);
    if (m) return { url: `https://${m[1]}/${m[2]}.git`, host: m[1].toLowerCase(), path: m[2] };
  }
  const st = projectFromState(resolve(ROOT));
  if (st) { const host = String(st.host).toLowerCase(); return { url: `${String(st.origin).replace(/\/+$/, '')}/${st.path}.git`, host, path: st.path }; }
  return null;
}

export const releasesDir = (ROOT) => join(resolve(ROOT), OUT_DIR, 'system-releases');

export function remoteTags(ROOT, { offline = false, git = 'git', timeout = 120_000, url = null } = {}) {
  const dir = releasesDir(ROOT);
  const cached = () => (existsSync(join(dir, 'HEAD')) ? systemTags(dir) : []);
  const remote = url ? { url, host: '', path: '' } : systemRemote(ROOT);
  if (offline) { const tags = cached(); return { dir, tags, ...(tags.length ? { stale: true } : { why: 'offline, and no earlier read of the system\'s releases' }) }; }
  if (!remote) return { dir, tags: [], why: 'the system\'s own address is not known (it is no git checkout, and no GitLab project is named for it)' };
  const [bin, ...pre] = [].concat(git);
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo', ...authEnv(remote.url, tokenFor(ROOT, remote.host), remote.host === 'github.com' ? 'x-access-token' : 'oauth2') };
  const run = (args, cwd) => spawnSync(bin, [...pre, ...args], { cwd, env, encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] });
  const fail = (r) => {
    const why = r.error?.code === 'ETIMEDOUT' ? 'not reachable: it took longer than two minutes' : whyOf(r.stderr || r.error?.message, !!env.GIT_CONFIG_COUNT);
    const tags = cached();
    return { dir, tags, why, ...(tags.length ? { stale: true } : {}) };
  };
  const ls = run(['ls-remote', '--tags', '--refs', '--sort=-v:refname', remote.url], resolve(ROOT));
  if (ls.status !== 0) return fail(ls);
  const names = ls.stdout.split('\n').map((l) => /\trefs\/tags\/(.+)$/.exec(l)?.[1]).filter(Boolean).slice(0, MAX_REMOTE_TAGS);
  if (!names.length) return { dir, tags: [], why: 'the system has no tagged releases' };
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, 'HEAD'))) { const i = run(['init', '--bare', '--quiet', dir], resolve(ROOT)); if (i.status !== 0) return fail(i); }
  // Trees only: a shallow history of one commit per tag, no file contents (the blob ids are all the comparison needs).
  const refs = names.map((n) => `+refs/tags/${n}:refs/tags/${n}`);
  let f = run(['fetch', '--quiet', '--depth', '1', '--filter=blob:none', '--no-tags', remote.url, ...refs], dir);
  if (f.status !== 0 && /filter|unsupported|not support/i.test(f.stderr)) f = run(['fetch', '--quiet', '--depth', '1', '--no-tags', remote.url, ...refs], dir);
  if (f.status !== 0) return fail(f);
  return { dir, tags: systemTags(dir) };
}
