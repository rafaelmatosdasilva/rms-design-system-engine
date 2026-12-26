// product-links.mjs - the other places a product lives, beside its repository: a store, a package registry, its site.
//
// Most of them are already written in the product's own files, so they are read there and nothing is asked. A link is
// taken only when the product's own files prove it is this product's page, since a README also links other people's:
//   Figma Community      a link to a plugin's or a widget's page whose number is the id in its manifest.json. The id alone
//                        is no proof, since a plugin nobody published has one too, and Figma answers no program that asks
//   npm                  a link to the package its package.json names
//   VS Code Marketplace  a link to the extension its package.json names (publisher.name)
//   Chrome Web Store     the one store page its README links, when its manifest.json is a browser extension's
//   Website              its package.json's homepage, unless that is its repository again
// What the files do not say, the team writes once in products.json, beside the product's repository:
//   "links": { "Documentation": "https://docs.example.com/lab", "npm": false }   any name, and false takes a found one out
//   "community": "https://www.figma.com/community/plugin/…"                      the same as links → Figma Community
// What the team writes always wins over what was found.
//
//   foundLinks(dir)                 → [{ name, url, found }] found: the file that says it
//   writtenLinks(entry)             → { <name>: url | false } what a product's entry in products.json says
//   productLinks(dir, written, repo) → [{ name, url, found? }] the repository first, then the rest
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// An address as a link may carry it: http or https, never a login in it. null when it is none.
export function webUrl(text) {
  let u; try { u = new URL(String(text ?? '').trim()); } catch { return null; }
  return /^https?:$/.test(u.protocol) && u.hostname && !u.username && !u.password ? u.href : null;
}

const read = (dir, f) => { try { return readFileSync(join(dir, f), 'utf8'); } catch { return ''; } };
const json = (dir, f) => { try { const j = JSON.parse(read(dir, f)); return j && typeof j === 'object' ? j : {}; } catch { return {}; } };
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
// The same page however it is written: no protocol, no www, no trailing slash, no .git, no query or fragment.
const plain = (url) => String(url ?? '').toLowerCase().replace(/^git\+/, '').replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\.git$/, '');

export function foundLinks(dir) {
  if (!dir) return [];
  const pkg = json(dir, 'package.json'), manifest = json(dir, 'manifest.json'), out = [];
  const add = (name, url, found) => { if (url && !out.some((x) => x.name === name)) out.push({ name, url, found }); };
  const links = [...new Set((read(dir, 'README.md').match(/https?:\/\/[^\s)"'<>\]]+/g) ?? []).map((l) => webUrl(l.replace(/[.,:!*_`]+$/, ''))).filter(Boolean))].map((href) => ({ href, u: new URL(href), host: hostOf(href) }));
  const id = String(manifest.id ?? '');
  for (const { href, u, host } of links) {
    if (host === 'figma.com' && id && /^\/community\/(plugin|widget)\/(\d+)/.exec(u.pathname)?.[2] === id) add('Figma Community', href, 'README.md');
    if (host === 'npmjs.com' && pkg.name && decodeURIComponent(u.pathname).replace(/\/+$/, '') === `/package/${pkg.name}`) add('npm', href, 'README.md');
    if (host === 'marketplace.visualstudio.com' && pkg.publisher && pkg.name && (u.searchParams.get('itemName') ?? '').toLowerCase() === `${pkg.publisher}.${pkg.name}`.toLowerCase()) add('VS Code Marketplace', href, 'README.md');
  }
  if (manifest.manifest_version) {
    const store = [...new Map(links.filter(({ u, host }) => host === 'chromewebstore.google.com' || (host === 'chrome.google.com' && u.pathname.startsWith('/webstore/'))).reverse().map(({ href }) => [plain(href), href])).values()];   // the first way it is written, of each page
    if (store.length === 1) add('Chrome Web Store', store[0], 'README.md');
  }
  const home = webUrl(pkg.homepage), repo = plain(typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url);
  if (home && plain(home) !== repo && !/^(github\.com|gitlab\.[\w.-]+)$/.test(hostOf(home)) && !out.some((x) => plain(x.url) === plain(home))) add('Website', home, 'package.json');
  return out;
}

export function writtenLinks(entry) {
  const out = {};
  const community = webUrl(entry?.community); if (community) out['Figma Community'] = community;
  const l = entry?.links;
  if (l && typeof l === 'object' && !Array.isArray(l)) for (const [k, v] of Object.entries(l)) {
    const name = k.replace(/\s+/g, ' ').trim(), url = v === false ? false : webUrl(v);
    if (name && url !== null) out[name] = url;
  }
  return out;
}

// A repository's link says the host it is on.
const REPO_NAME = (url) => { const h = hostOf(url); return h === 'github.com' ? 'GitHub' : /^gitlab\./.test(h) ? 'GitLab' : 'Repository'; };

export function productLinks(dir, written = {}, repo = null) {
  const said = Object.entries(written), low = (s) => s.toLowerCase(), named = new Set(said.map(([n]) => low(n)));
  const all = [...(webUrl(repo) ? [{ name: REPO_NAME(repo), url: webUrl(repo) }] : []).filter((x) => !named.has(low(x.name))),
    ...said.filter(([, u]) => u).map(([name, url]) => ({ name, url })), ...foundLinks(dir).filter((x) => !named.has(low(x.name)))];
  return all.filter((x, i) => all.findIndex((y) => plain(y.url) === plain(x.url)) === i);
}
