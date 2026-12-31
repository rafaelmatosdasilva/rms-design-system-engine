// product-repos.mjs - a product named by its repository, its code fetched by the engine.
//
// A product shows on the Products page only when its code is on the computer that builds the page. A team whose
// products live in repositories of their own had to clone each one beside the system by hand, and the page built
// anywhere else (a colleague's computer, a cloud session) saw none of them. The system lists them in products.json
// ({ "products": [{ "repo": "acme/gallery-app" }] }, the list the publishing job already clones beside the system),
// and the engine now fetches each one it cannot find beside the system itself: a read-only copy with a year of its
// history (what the Usage page counts day by day) in its own output folder, brought up to date on every build, with the access the person's git already has. A product checked
// out beside the system is read there as before, and never fetched again.
//
//   repoOf(text, host?)           → { repo, host, url, key } from "acme/app" (on host, else GitHub), a GitHub or GitLab
//                                   address, or null. repo is the path on its host, as the publishing job reads it
//   listedProducts(ROOT)          → [{ repo, url, key, name?, pageUrl?, links?, theme? }] (url: the repository to clone, pageUrl: the hosted page, picture: the one the team chose as its thumbnail, product-hosted.mjs, links: the other places the team named, product-links.mjs, theme: the system's theme it uses, product-brand.mjs) products.json's products, each read with repoOf
//   tokenFor(ROOT, host)          → the token to fetch a product from host with (.env or the environment), '' when none
//   fetchedDir(ROOT, key)         → where the engine keeps its copy of a product
//   fetchedProductDirs(ROOT)      → { <key>: <absolute path> } the copies the engine holds of listed products
//   fetchProducts(ROOT, { git, offline }) → { fetched: [key], failed: [{ key, repo, why }] }; written to fetch.json
//   fetchFailures(ROOT)           → the last fetch's failures, for the Products page
//   hostedUrl(text)               → the product's hosted page as an http(s) address, or null (the hosted link of a product)
//   addProduct(ROOT, text, { name, url }) → { added | already | error, entry? }: the product added to products.json. text is
//                                   always the repository, a link to a hosted page alone is never taken as the product
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { OUT_DIR } from './names.mjs';
import { tokenFrom, envFrom, hostEnvFrom } from './gitlab-source.mjs';
import { writtenLinks } from './product-links.mjs';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const LIST = 'products.json';
export const FETCHED_HOME = 'products';   // under the engine's output folder

// A repository as people give it: "acme/gallery-app", https://github.com/acme/gallery-app(.git), git@github.com:acme/…,
// a GitLab address with its groups (https://gitlab.com/acme/web/gallery-app). Only GitHub and GitLab, by https, so the
// engine never runs a command it was handed: a URL is rebuilt from its parts, never passed on as written.
export function repoOf(text, bareHost = 'github.com') {
  const t = String(text ?? '').trim().replace(/[.,;:)]+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const seg = /^[\w.-]+$/;
  let host = null, path = null;
  let m = /^(?:https?:\/\/)?(?:www\.)?(github\.com|gitlab\.com|gitlab\.[\w.-]+)[/:]((?:[\w.-]+\/)+[\w.-]+)$/i.exec(t)
    ?? /^git@(github\.com|gitlab\.com|gitlab\.[\w.-]+):((?:[\w.-]+\/)+[\w.-]+)$/i.exec(t);
  if (m) { host = m[1].toLowerCase(); path = m[2]; }
  else if (/^(?:[\w.-]+\/)+[\w.-]+$/.test(t) && !/^[\w-]+\.[a-z]{2,}\//i.test(t)) { host = String(bareHost || 'github.com').toLowerCase(); path = t; }
  if (!host || !path) return null;
  const parts = path.split('/');
  if (parts.some((p) => !seg.test(p) || p === '.' || p === '..')) return null;
  // GitHub has an owner and a name and nothing more: /tree/main or /pull/3 after them is a page of it, not it.
  const own = host === 'github.com' ? parts.slice(0, 2) : parts.slice(0, parts.indexOf('-') === -1 ? parts.length : parts.indexOf('-'));
  if (own.length < 2) return null;
  return { repo: own.join('/'), host, url: `https://${host}/${own.join('/')}.git`, key: own[own.length - 1] };
}

// The host a bare owner/name is on: the system's own (its git remote), as the publishing job clones from its own host.
export function systemHost(ROOT) {
  let cfg = ''; try { cfg = readFileSync(join(resolve(ROOT), '.git', 'config'), 'utf8'); } catch { /* not a checkout */ }
  const url = /\[remote "origin"\][^[]*?url\s*=\s*(\S+)/.exec(cfg)?.[1] ?? '';
  return (/^(?:https?:\/\/(?:[^@/]+@)?|git@)([\w.-]+)[/:]/.exec(url)?.[1] ?? 'github.com').toLowerCase();
}

// A hosted page's address: http or https, nothing else (never a file, a script or a link with a login in it). The
// address is rebuilt from its parts, as written otherwise. null when it is none.
export function hostedUrl(text) {
  let u; try { u = new URL(String(text ?? '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname || u.username || u.password) return null;
  return u.href;
}

export function listedProducts(ROOT) {
  const j = readJson(join(resolve(ROOT), LIST)), host = systemHost(ROOT);
  const list = Array.isArray(j?.products) ? j.products : Array.isArray(j) ? j : [];
  const out = [], seen = new Set();
  for (const p of list) {
    const r = repoOf(p?.repo, typeof p?.host === 'string' && p.host ? p.host : host);
    if (!r || seen.has(r.key)) continue;
    seen.add(r.key);
    const url = hostedUrl(p.url), links = writtenLinks(p);
    out.push({ ...r, ...(typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim() } : {}), ...(url ? { pageUrl: url } : {}), ...(typeof p.picture === 'string' && p.picture.trim() ? { picture: p.picture.trim() } : {}), ...(Object.keys(links).length ? { links } : {}), ...(p.theme ? { theme: p.theme } : {}) });
  }
  return out;
}

export const fetchedDir = (ROOT, key) => join(resolve(ROOT), OUT_DIR, FETCHED_HOME, key);
const besideDir = (ROOT, key) => join(dirname(resolve(ROOT)), key);
const holds = (dir) => existsSync(join(dir, 'package.json')) || existsSync(join(dir, '.git'));

// The copies the engine holds, for a listed product not checked out beside the system.
export function fetchedProductDirs(ROOT) {
  const out = {};
  for (const p of listedProducts(ROOT)) {
    if (holds(besideDir(ROOT, p.key))) continue;
    const d = fetchedDir(ROOT, p.key);
    if (holds(d)) out[p.key] = d;
  }
  return out;
}

// Why a fetch failed, in words a person acts on, never git's own lines.
export const whyOf = (err, hadToken = false) => {
  const e = String(err ?? '');
  if (/could not read Username|Authentication failed|terminal prompts disabled|Permission denied|403|access denied/i.test(e)) return hadToken ? 'no access: the token in .env was not accepted for it (expired, or it cannot read this repository)' : 'no access: it is private, and neither this computer\'s git nor a GITLAB_TOKEN or GITHUB_TOKEN in .env is signed in to it';
  if (/not found|does not exist|404/i.test(e)) return 'not found: check the address';
  if (/Could not resolve host|unable to access|Connection|timed out|network/i.test(e)) return 'not reachable: no network, or the host did not answer';
  return 'git could not fetch it';
};

// The token git sends to a product's host, and only to that host: GITLAB_TOKEN to gitlab.com, the host GITLAB_HOST names
// and the system's own host; GITHUB_TOKEN (or GH_TOKEN) to github.com. From the environment or the project's .env (the
// system's folder, then the one above it), as every other read of a host here does. '' when there is none.
export function tokenFor(ROOT, host, env = process.env) {
  const folders = [resolve(ROOT), dirname(resolve(ROOT))], h = String(host ?? '').toLowerCase();
  if (h === 'github.com') return envFrom('GITHUB_TOKEN', env, folders) || envFrom('GH_TOKEN', env, folders) || '';
  const hosts = new Set(['gitlab.com', String(hostEnvFrom(env, folders) ?? '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase(), systemHost(ROOT)].filter(Boolean));
  return hosts.has(h) ? tokenFrom(env, folders) : '';
}

// Git's own settings for one command, said through the environment (GIT_CONFIG_COUNT, git 2.31 and later) so the token is
// never an argument another process can list, never written to .git/config and never part of the address it remembers.
// The header is scoped to the product's address and goes nowhere else, redirects included.
export function authEnv(url, token, user) {
  if (!token) return {};
  const origin = String(url).replace(/^(https:\/\/[^/]+\/).*$/i, '$1');
  return { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `http.${origin}.extraheader`, GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`${user}:${token}`).toString('base64')}` };
}

// Each listed product not beside the system, fetched or brought up to date. Never prompts (GIT_TERMINAL_PROMPT=0) and
// never waits longer than two minutes on one repository; a failure is said and the rest go on.
export function fetchProducts(ROOT, { git = 'git', offline = false, timeout = 120_000 } = {}) {
  const fetched = [], failed = [];
  const base = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo' };
  const [bin, ...pre] = [].concat(git);   // a command, or a command and its first arguments (a script run by node)
  let env = base;
  const run = (args, cwd, ms = timeout) => spawnSync(bin, [...pre, ...args], { cwd, env, encoding: 'utf8', timeout: ms, stdio: ['ignore', 'pipe', 'pipe'] });
  // With a year of history, for the Usage page's days. A product with no commit in the year, a host that cannot cut by date
  // or a history too long to fetch in half the time gives its newest commit alone, as the rest of the page needs.
  const since = `--shallow-since=${new Date(Date.now() - 366 * 86400000).toISOString().slice(0, 10)}`;
  const withYear = (args, cwd) => { const r = run(args([since]), cwd, timeout / 2); return r.status !== 0 && (r.error?.code === 'ETIMEDOUT' || /shallow/i.test(r.stderr ?? '')) ? run(args(['--depth', '1']), cwd, timeout / 2) : r; };
  for (const p of listedProducts(ROOT)) {
    // A private product is fetched with the person's token for its host (GitLab: any user name, GitHub: x-access-token).
    env = { ...base, ...authEnv(p.url, tokenFor(ROOT, p.host), p.host === 'github.com' ? 'x-access-token' : 'oauth2') };
    if (holds(besideDir(ROOT, p.key))) continue;
    const dir = fetchedDir(ROOT, p.key);
    if (offline) { if (holds(dir)) fetched.push(p.key); continue; }
    let r;
    if (existsSync(join(dir, '.git'))) {
      r = withYear((cut) => ['fetch', ...cut, 'origin', 'HEAD'], dir);
      if (r.status === 0) r = run(['reset', '--hard', '--quiet', 'FETCH_HEAD'], dir);
    } else {
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dirname(dir), { recursive: true });
      r = withYear((cut) => { rmSync(dir, { recursive: true, force: true }); return ['clone', ...cut, '--quiet', p.url, dir]; }, dirname(dir));
    }
    if (r.status === 0) fetched.push(p.key);
    else failed.push({ key: p.key, repo: p.repo, why: r.error?.code === 'ETIMEDOUT' ? 'not reachable: it took longer than two minutes' : whyOf(r.stderr || r.error?.message, !!env.GIT_CONFIG_COUNT) });
  }
  if (!offline) {
    try { mkdirSync(join(resolve(ROOT), OUT_DIR, FETCHED_HOME), { recursive: true }); writeFileSync(join(resolve(ROOT), OUT_DIR, FETCHED_HOME, 'fetch.json'), JSON.stringify({ fetched, failed }, null, 2) + '\n'); } catch { /* said in the run's own lines */ }
  }
  return { fetched, failed };
}

export function fetchFailures(ROOT) {
  const j = readJson(join(resolve(ROOT), OUT_DIR, FETCHED_HOME, 'fetch.json'));
  const listed = new Set(listedProducts(ROOT).map((p) => p.key));
  return (Array.isArray(j?.failed) ? j.failed : []).filter((f) => f && listed.has(f.key) && !holds(besideDir(ROOT, f.key)));
}

// The product added to products.json, made when there is none, its other entries and fields kept as they were.
export function addProduct(ROOT, text, { name, url } = {}) {
  const host = systemHost(ROOT), r = repoOf(text, host);
  if (!r) return { error: `"${String(text ?? '').trim()}" is not a repository address: give it as owner/name, or its GitHub or GitLab link. A link to a hosted page is given with --url, beside the repository.` };
  const hosted = url == null || url === '' ? null : hostedUrl(url);
  if (url != null && url !== '' && !hosted) return { error: `"${String(url).trim()}" is not a link to a hosted page: give it as an http or https address.` };
  const nm = String(name ?? '').replace(/\s+/g, ' ').trim();   // the name it shows under on the Products page; none, its README's title or its repository's name
  const file = join(resolve(ROOT), LIST);
  const j = existsSync(file) ? readJson(file) : { products: [] };
  if (!j || (typeof j !== 'object')) return { error: `${LIST} could not be read: fix it, then add the product again.` };
  const doc = Array.isArray(j) ? { products: j } : j;
  if (!Array.isArray(doc.products)) doc.products = [];
  const had = doc.products.find((p) => repoOf(p?.repo, p?.host || host)?.key === r.key);
  if (had) {   // listed already: a new name or link given changes it, else nothing changes
    const newName = nm && had.name !== nm, newUrl = hosted && had.url !== hosted;
    if (!newName && !newUrl) return { already: true, entry: r, name: had.name, ...(hostedUrl(had.url) ? { url: hostedUrl(had.url) } : {}) };
    if (newName) had.name = nm;
    if (newUrl) had.url = hosted;
    writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
    return { renamed: !!newName, linked: !!newUrl, entry: r, name: newName ? nm : had.name, ...(newUrl ? { url: hosted } : {}) };
  }
  doc.products.push({ repo: r.repo, ...(r.host !== host ? { host: r.host } : {}), ...(nm ? { name: nm } : {}), ...(hosted ? { url: hosted } : {}) });   // its host only when not the system's
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  return { added: true, entry: r, name: nm || undefined, ...(hosted ? { url: hosted } : {}) };
}
