// The products that use the system, one entry each, for the control center's Products page.
//
// A product is what the engine already knows as one (releases.mjs productsOf): listed in ds-config.json (pluginDirs,
// products) or checked out beside the system (system-beside.mjs). A prototype is never one: it has its own page.
// Each says what is known of it and nothing guessed:
//   key, name, href?   its label in the control center (controlCenter.plugins, else made from paths.plugins)
//   product            the name the engine reads it by (releases.mjs productsOf), taken out before the page is written
//   folder             its folder, said from the system's
//   uses, latest       the system's release it builds with, and the system's newest (null when either is not known)
//   installs           what it installs when it names no release: { kind, short, says, live? } (system-install.mjs), left out
//                      when it names one. live: it is this very system, in the same repository
//   behind             true when it builds with an older release than the newest, null when it names none
//   components         [{ name, places?, figmaOnly?, ownInstead?, copied? }] the system's components it uses, most used first.
//                      A product that carries a copy of the system's component files instead of installing it (product-copy.mjs)
//                      uses those it copied unchanged (copied), and draws its own of those it changed (copied, ownInstead)
//   copy               what it carries of the system: { folder, files, same, changed, missing, extra, release, noTags? }, left out
//                      when it carries none. Its release (uses, latest, behind) is then what the package.json records, else the
//                      closest tagged release of the system
//   theme              whether its own theme file is behind the system's (product-theme.mjs), left out when it carries no copy,
//                      declares no custom property of its own or the system declares none
//   reading            how many of its files the usage counts read, and why the rest were not: { read, unread, causes }
//                      (files-read.mjs), left out when no file of it can use a component
//   findings           how many edit-check findings stand in its files (edit-findings.mjs)
//   updated            when its own code last changed: its last commit's date (ISO), null when its folder is no checkout
//   about              what it is in its own words: { line, text }, its README's tagline and opening paragraph (else its
//                      package.json description); left out when it says nothing
//   url                its hosted page (products.json → url, or its entry in ds-config.json → products), when the team gave one: where Open goes, and the only
//                      source of its thumbnail (product-hosted.mjs)
//   links              where else it lives: [{ name, url, found? }], its repository first, then what products.json names and
//                      what its own files say (product-links.mjs)
//   themeSaid          the theme products.json says it uses, taken out once the answer is known: usesTheme { names, from }
//                      (product-brand.mjs)
//   hosted             what is kept of that page: { state, at?, tried?, why?, kept? }, state none (no link) · waiting (never tried) ·
//                      pictured · unanswered (the page did not answer, the last picture kept when there is one) · unpictured
//   picture            true when its page is pictured (the control center's products pictures, by key)
//   page               its own built page, as it opens (pages[key]): where Open goes when it has no url, alone at the control
//                      center's ?product=<key>. The page leaves the data for a file loaded only when someone opens it
//                      (control-center-files.mjs, LATERS).
//
// productList(ROOT, cfg, { plugs, components, pictured, latest }) → [entry]
//   plugs: [{ key, match, name, href? }] the products the control center labels · components: the page's components,
//   each with its usage ([{ key, places?, figmaOnly?, ownInstead? }]) · pictured: the keys pictured · latest: the
//   system's newest release (systemLatest) · reading: the project's files as read (files-read.mjs projectReading).

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { basename, relative, resolve, sep } from 'node:path';
import { productsOf, systemVersion, compareVersions } from './releases.mjs';
import { editFindingsNow } from './edit-findings.mjs';
import { slashed } from './shown-path.mjs';
import { hostedUrl, listedProducts } from './product-repos.mjs';
import { detectCopies } from './product-copy.mjs';
import { themeOf, systemThemeNames } from './product-theme.mjs';
import { hostedOf } from './product-hosted.mjs';
import { productLinks } from './product-links.mjs';
import { readingIn } from './files-read.mjs';
import { inFetchedCopy } from './code-roots.mjs';
import { installSays, installShort } from './system-install.mjs';

// A version as people say it: the last x.y.z in what a product's package names ("github:acme/ds#v2.0.3" → 2.0.3).
export const versionOf = (v) => { const m = String(v ?? '').match(/\d+\.\d+\.\d+(?:-[\w.]+)?/g); return m ? m[m.length - 1] : null; };

// The system's newest release: its newest version tag, else the version its package.json or ds-config.json says.
export function systemLatest(ROOT, cfg = {}) {
  try {
    const tag = execFileSync('git', ['tag', '--list', 'v[0-9]*', '--sort=-v:refname'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n')[0].trim();
    if (versionOf(tag)) return versionOf(tag);
  } catch { /* not a repository */ }
  return versionOf(systemVersion(ROOT, cfg));
}

// A product's own built page, found from its own files with nothing listed: what a Figma plugin's manifest names as
// its interface (ui), else the page a web app's build writes (dist, build, out, an Angular build's browser folder).
// Never its source: a page that is only a template its build fills is not what people see. → absolute path | null
export function builtPage(dir) {
  if (!dir) return null;
  const html = (f) => (f && /\.html?$/i.test(f) && existsSync(join(dir, f)) ? join(dir, f) : null);
  // A web build of its own comes first: a plugin built to run on the web answers what it asks of its host, so it opens
  // whole, where its plugin interface alone waits on a host that is not there.
  if (html('web/index.html')) return html('web/index.html');
  try {
    const ui = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).ui;
    const found = [ui].flat().concat(ui && typeof ui === 'object' && !Array.isArray(ui) ? Object.values(ui) : []).map((f) => (typeof f === 'string' ? html(f) : null)).find(Boolean);
    if (found) return found;
  } catch { /* not a Figma plugin */ }
  for (const f of ['dist/index.html', 'build/index.html', 'out/index.html']) if (html(f)) return html(f);
  // An Angular build: dist/<app>/browser/index.html, or dist/<app>/index.html before its browser folder.
  try {
    for (const app of readdirSync(join(dir, 'dist'), { withFileTypes: true }).filter((e) => e.isDirectory())) {
      const f = html(`dist/${app.name}/browser/index.html`) ?? html(`dist/${app.name}/index.html`);
      if (f) return f;
    }
  } catch { /* no dist */ }
  return null;
}


export function productList(ROOT, cfg = {}, { plugs = [], components = [], pictured = [], latest = null, pages = {}, copies = null, reading = null } = {}) {
  const root = resolve(ROOT);
  const products = productsOf(root, cfg).filter((p) => p.dir);
  const findings = editFindingsNow(root).byFile;
  const shown = new Set(pictured);
  // A product the control center labels is matched by its folder: the label's match is part of its path.
  const plugOf = (p) => plugs.find((g) => g.match && (p.name === g.match || basename(p.dir).includes(g.match))) ?? plugs.find((g) => g.key === p.name) ?? null;
  const words = (n) => String(n).replace(/^rms[-_]|^@[^/]+\//, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const copyOf = copies ?? detectCopies(root, cfg, products);
  const listed = Object.fromEntries(listedProducts(root).map((x) => [x.key, x]));   // named by their repository (products.json)
  const out = [], seen = new Set(), fetchedCopy = inFetchedCopy(root);
  let systemNames = null;   // the custom properties the system's theme declares, read once and only for a product that carries a copy
  for (const p of products) {
    const g = plugOf(p);
    const key = g?.key ?? p.name;
    if (seen.has(key)) continue;
    seen.add(key);
    // Its entry in products.json, by its name here or by its folder's, which is its repository's.
    const mine = listed[p.name] ?? listed[basename(p.dir)] ?? null;
    const href = g?.href && /^https?:\/\//.test(g.href) ? g.href : mine ? `https://${mine.host}/${mine.repo}` : null;
    const links = productLinks(p.dir, mine?.links, href);
    const copy = copyOf[p.name] ?? null;
    let uses = versionOf(p.uses), newest = latest, tagBehind = null;
    // The release a copy is from: the version it records, else the system's closest tagged release (product-copy.mjs).
    if (!uses && copy?.release) {
      const r = copy.release;
      if (r.from === 'package.json') uses = r.version;
      else if (r.from === 'system') { uses = latest; tagBehind = false; }
      else if (r.from === 'tags') { uses = versionOf(r.tag) ?? r.tag; if (!versionOf(r.tag) || !versionOf(r.newest)) { newest = r.newest; tagBehind = r.behind; } else newest = versionOf(r.newest); }
    }
    const used = components.flatMap((c) => (c.usage ?? []).filter((u) => (u?.key ?? u) === key).map((u) => ({
      name: c.name, ...(u.places ? { places: u.places } : {}), ...(u.figmaOnly ? { figmaOnly: true } : {}), ...(u.ownInstead ? { ownInstead: u.ownInstead } : {}),
    })));
    // What it copied of the system's components, beside what its code is found to use.
    for (const c of copy?.components ?? []) {
      if (used.some((u) => u.name === c.name)) continue;
      used.push({ name: c.name, copied: true, ...(c.changed ? { ownInstead: `a changed copy: ${c.changed} of ${c.files} ${c.files === 1 ? 'file differs' : 'files differ'} from the system's` } : {}) });
    }
    used.sort((a, b) => !!a.figmaOnly - !!b.figmaOnly || (b.places ?? 0) - (a.places ?? 0) || a.name.localeCompare(b.name));
    const at = slashed(relative(root, p.dir));
    let updated = null;
    try { updated = execFileSync('git', ['log', '-1', '--format=%cI'], { cwd: p.dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null; } catch { /* no checkout: not known */ }
    const about = aboutOf(p.dir);
    const filesRead = readingIn(reading, at);
    // A product listed by its folder (ds-config.json → products) names its page and its picture there.
    const own = !Array.isArray(cfg.products) && typeof cfg.products?.[p.name] === 'object' ? cfg.products[p.name] ?? {} : {}, text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const url = mine?.pageUrl ?? hostedUrl(text(own.url)), chosen = mine?.picture ?? text(own.picture);
    const theme = copy ? themeOf(root, cfg, p.dir, copy, { system: (systemNames ??= systemThemeNames(root, cfg)) }) : null;
    const n = Object.entries(findings).filter(([rel]) => { const abs = resolve(root, rel); return abs === p.dir || abs.startsWith(p.dir + sep); }).reduce((t, [, e]) => t + e.findings.length, 0);
    out.push({
      // Its name: the one the team gave it (the control center's label, else products.json's), else its README's title,
      // else its repository's or folder's name made readable (the owner's, 10 December 2026).
      key, product: p.name, name: g?.name ?? mine?.name ?? titleOf(p.dir) ?? words(p.name),
      ...(href ? { href } : {}), ...(links.length ? { links } : {}), ...(mine?.theme ? { themeSaid: mine.theme } : {}), folder: at, ...(fetchedCopy(join(p.dir, 'package.json')) ? { fetched: true } : {}),
      // Read from an earlier copy of the system's releases (they could not be read again): the newest it names may
      // not be the newest now, so the page says it is not known whether the product is behind, never that it is current.
      uses, latest: newest, ...(p.installs && !uses ? { installs: { kind: p.installs.kind, short: installShort(p.installs), says: `The system is installed ${installSays(p.installs)}.`, ...(p.installs.live ? { live: true } : {}) } } : {}),
      behind: copy?.release?.stale || (p.installs && !p.installs.live && !uses) ? null : tagBehind ?? !!(uses && newest && versionOf(uses) && versionOf(newest) && compareVersions(uses, newest) < 0),
      ...(copy?.release?.stale ? { latestStale: true } : {}),
      ...(copy ? { copy: { folder: copy.folder, files: copy.files, same: copy.same, changed: copy.changed, missing: copy.missing, extra: copy.extra, release: copy.release, ...(copy.noTags ? { noTags: true, ...(copy.remoteWhy ? { remoteWhy: copy.remoteWhy } : {}) } : {}), changedFiles: copy.changedFiles } } : {}),
      ...(url ? { url } : {}), ...(chosen ? { chosen } : {}), ...(url || chosen ? { hosted: hostedOf(root, key, chosen ?? url) } : {}),
      ...(theme ? { theme } : {}),
      components: used, ...(filesRead ? { reading: filesRead } : {}), findings: n, updated, ...(about ? { about } : {}), ...(shown.has(key) ? { picture: true } : {}),
      ...(typeof pages[key] === 'string' && pages[key] ? { page: pages[key] } : {}),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// A product's name as its README gives it: its first heading, when it is the first thing the README says and a name
// (not a word every README could open with). Links, pictures and marks taken out. null when there is none.
const NOT_A_NAME = /^(readme|introduction|intro|overview|about|getting started|docs?|documentation|home|welcome|index|untitled)$/i;
export function titleOf(dir) {
  let md;
  try { md = readFileSync(join(dir, 'README.md'), 'utf8'); } catch { return null; }
  let prev; do { prev = md; md = md.replace(/<!--[\s\S]*?-->/g, ''); } while (md !== prev);
  for (const l of md.split(/\r?\n/)) {
    const t = l.trim();
    if (!t) continue;
    const h = /^#\s+(.+?)\s*#*$/.exec(t) ?? null;
    if (!h) { if (/^(!?\[|<)/.test(t)) continue; return null; }   // a badge or a picture before it is passed over; any prose ends the search
    let name = h[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1'), was;
    do { was = name; name = name.replace(/<[^<>]*>/g, ''); } while (name !== was);   // tags inside tags too, then any bracket left
    name = name.replace(/[<>]/g, '').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
    return name && name.length <= 60 && !NOT_A_NAME.test(name) ? name : null;
  }
  return null;
}

// What a product is, in its own words: its README's tagline (its first line set in bold, alone) and the paragraph that
// opens it (its first lines of plain prose, before any heading, list, table, picture or code), else its package.json's
// description. Plain text, markdown's marks taken out; null when it says nothing.
export function aboutOf(dir) {
  const plain = (t) => String(t).replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim();
  let line = null, text = null;
  try {
    // Its comments taken out until none is left, and one left open taken out to the end.
    let raw = readFileSync(join(dir, 'README.md'), 'utf8'), prev;
    do { prev = raw; raw = raw.replace(/<!--[\s\S]*?-->/g, ''); } while (raw !== prev);
    const md = raw.replace(/<!--[\s\S]*$/, '').split(/\r?\n/);
    const para = [];
    for (const l of md) {
      const t = l.trim();
      if (!line && !para.length && /^\*\*[^*]+\*\*$/.test(t)) { line = plain(t); continue; }
      if (!t) { if (para.length) break; continue; }
      if (/^(#|>|[-*+] |\d+\. |\||!?\[|<|```)/.test(t)) { if (para.length) break; continue; }
      para.push(t);
    }
    text = para.length ? plain(para.join(' ')) : null;
  } catch { /* no README */ }
  if (!text) { try { const d = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).description; if (d) text = plain(d); } catch { /* none */ } }
  return line || text ? { ...(line ? { line } : {}), ...(text ? { text } : {}) } : null;
}
