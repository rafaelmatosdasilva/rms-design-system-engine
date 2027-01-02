// prototype-needs.mjs - what a prototype uses that the product it is for cannot install yet.
//
// A prototype is drawn with the system as it is today and handed to a product that may be several releases behind: the
// developer then finds out while building that a component, one of its options, a token or an icon is not there. So each
// one the page uses is looked for in the release that product has installed, and where it is not there, in the releases
// after it, and the handoff says which release to move to.
//
// The product is the one the prototype already names: the folder it is kept in (prototypes/<Product>/), else the
// product whose folder holds it. A prototype that names none is handed over as before.
//
// What the product has installed is read from the files its release carries (installed-release.mjs) and from the system's
// own repository at that version's tag (pinned-release.mjs). Where neither can be read nothing is answered, and never
// with the system as it is today. Nothing is written in the product.
//
//   productFor(ROOT, cfg, file, products)   → the product a prototype is for, or null
//   needsOf(result, page, text)             → [{ kind, name, component?, option?, value?, … }] what the page uses
//   sortNeeds(needs, { installed, newer, today }) → each need with where: installed | newer | none | unsure
//   prototypeNeeds({ ROOT, cfg, file, result, page, text }) → { product, read, needs, moveTo, … } | null
//   needsLines(n)                           → the handoff page's own section
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { productsOf, compareVersions, systemVersion } from './releases.mjs';
import { installedReleases, filesFor, systemPackages, CHECKS, THEME } from './installed-release.mjs';
import { releaseFolder } from './pinned-release.mjs';
import { repoOf, refInfo } from './fixed-point.mjs';
import { tagFor, newerReleases } from './release-track.mjs';
import { pageSystem, walk, importsOf, importedName, ICON_PROP, bareIcon } from './page-check.mjs';
import { readLiteral } from './prop-shapes.mjs';
import { takesValue } from './open-lists.mjs';
import { norm } from './component-source.mjs';
import { loadPairing } from './component-pairing.mjs';
import { slashed } from './shown-path.mjs';

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
const inside = (dir, f) => f === dir || f.startsWith(dir + sep);
const declared = (css) => new Set([...String(css).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

// ── Which product ───────────────────────────────────────────────────────────────────────────────────────
export function productFor(ROOT, cfg = {}, file, products = productsOf(ROOT, cfg)) {
  const root = resolve(ROOT), abs = resolve(root, file);
  const folder = slashed(relative(resolve(root, cfg.prototype?.dir ?? 'prototypes'), abs)).split('/');
  const named = folder.length > 1 && folder[0] !== '..' ? products.find((p) => p.name === folder[0]) ?? products.find((p) => norm(p.name) === norm(folder[0])) : null;
  // A product whose folder also holds the system is the repository they share, and says nothing of who a page is for.
  const holds = products.filter((p) => p.dir && inside(resolve(p.dir), abs) && !inside(resolve(p.dir), root));
  return named ?? holds.sort((a, b) => b.dir.length - a.dir.length)[0] ?? null;
}

// ── What the page uses ──────────────────────────────────────────────────────────────────────────────────
// A value as written, or undefined where only the running page knows it.
function literal(a) {
  if (!a.bound) return a.value;
  const v = readLiteral(String(a.value).replace(/^\{([\s\S]*)\}$/, '$1'));
  return ['string', 'number', 'boolean'].includes(typeof v) ? v : undefined;
}
const propOf = (c, name) => Object.keys(c?.props ?? {}).find((p) => norm(p) === norm(name)) ?? null;

export function needsOf(result, page, text = '') {
  const out = new Map(), imports = importsOf(result.script ?? '');
  const add = (key, need) => { const k = [need.kind, ...key].join('\u0000'); if (out.has(k)) out.get(k).times++; else out.set(k, { ...need, times: 1 }); };
  // An option nobody knows is one only where the check says so: an element's own attribute, handed on, is none.
  const wrong = (c, name, line) => (result.findings ?? []).some((f) => f.level === 'error' && f.component === c && f.line === line && f.message.includes(`"${name}"`));
  walk(result.tree ?? { children: [] }, (n) => {
    const c = n.system ? page.components?.[n.system] : null;
    if (!c) {
      // Imported from the system's own package and not in the system today: an older release may still have it.
      const local = [...imports.keys()].find((x) => x === n.tag || norm(x) === norm(n.tag)), from = local && imports.get(local);
      if (page.pkg && (from === page.pkg || from?.startsWith(`${page.pkg}/`))) { const as = importedName(imports, local) ?? local, name = as === 'default' ? local : as; add([name], { kind: 'component', name, line: n.line, names: [name] }); }
      return;
    }
    const names = [c.name, c.tag, ...(c.aliases ?? [])].filter(Boolean);
    add([c.name], { kind: 'component', name: c.name, line: n.line, names, file: c.file ?? null });
    for (const a of n.attrs ?? []) {
      if (!['prop', 'model'].includes(a.kind)) continue;
      const value = a.kind === 'prop' ? literal(a) : undefined, line = a.line ?? n.line, p = propOf(c, a.name);
      const icon = typeof value === 'string' && value.trim() && (ICON_PROP.test(a.name) || (c.icons?.length && /^(?:name|icon|symbol|glyph)$/i.test(a.name)));
      if (icon) add([bareIcon(value)], { kind: 'icon', name: value.trim(), line });
      if (!p && !wrong(c.name, a.name, line)) continue;
      const listed = !icon && !!c.props[p]?.options?.length && ['string', 'number'].includes(typeof value);
      add([c.name, norm(a.name), listed ? String(value) : ''], { kind: 'option', name: `${c.name} ${p ?? a.name}${listed ? `="${value}"` : ''}`, component: c.name, names, file: c.file ?? null, option: p ?? a.name, ...(listed ? { value } : {}), line });
    }
  });
  const code = String(text).replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, ''), own = declared(code);
  for (const m of code.matchAll(/var\(\s*(--[\w-]+)/g)) if (!own.has(m[1])) add([m[1]], { kind: 'token', name: m[1] });
  const order = ['component', 'option', 'token', 'icon'];
  return [...out.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
}

// ── What a release has ──────────────────────────────────────────────────────────────────────────────────
// facts: { components: [{ names, file, props }], tokens: Set, icons: Set | null }. → true | false | null (it cannot say)
export function has(facts, need) {
  if (need.kind === 'token') return facts.tokens.size ? facts.tokens.has(need.name) : null;
  if (need.kind === 'icon') return facts.icons?.size ? facts.icons.has(bareIcon(need.name)) : null;
  const c = facts.components.find((x) => x.names.some((n) => need.names.some((m) => norm(m) === norm(n)))) ?? facts.components.find((x) => x.file && x.file === need.file);
  if (!facts.components.length) return null;
  if (!c) return false;
  if (need.kind === 'component') return true;
  const p = propOf(c, need.option);
  if (!p) return false;
  if (!('value' in need) || !c.props[p]?.options?.length) return true;
  const takes = takesValue(c.props[p], need.value);
  return takes === 'yes' ? true : takes === 'no' ? false : null;
}

const fromPage = (page, css) => {
  const all = Object.values(page?.components ?? {});
  return { components: all.map((c) => ({ names: [c.name, c.tag, ...(c.aliases ?? [])].filter(Boolean), file: c.file ?? null, props: c.props ?? {} })), tokens: declared(css), icons: new Set([...(page?.icons ?? []), ...all.flatMap((c) => c.icons ?? [])].map(bareIcon)) };
};
const fromCatalog = (catalog, css, api = {}) => ({
  components: Object.entries(catalog?.components ?? {}).map(([n, e]) => ({
    names: [n, e.code, e.tag].filter((x) => typeof x === 'string'), file: null,
    props: { ...Object.fromEntries(Object.values(e.props ?? {}).filter((p) => p?.codeName).map((p) => [p.codeName, { options: p.codeValues ?? p.values ?? [] }])), ...(api[n]?.props ?? {}) },
  })), tokens: declared(css), icons: null,
});
const themeOf = (dir, cfg) => [cfg.paths?.themeCSS ?? 'src/theme.css', cfg.paths?.pluginCSS ?? []].flat().map((p) => read(resolve(dir, p))).join('\n');

// The system at one of its tags, read as the page check reads it. Its own settings say where its files were then.
async function factsAt(ROOT, cfg, tag) {
  const commit = refInfo(repoOf(ROOT), tag)?.commit, dir = commit ? releaseFolder(ROOT, commit) : null;
  if (!dir) return null;
  const { pluginDirs: _d, products: _p, copies: _c, ...own } = { ...cfg, ...(json(join(dir, 'ds-config.json')) ?? {}) };
  const page = await pageSystem(dir, own, null, { productFiles: [] });
  return Object.keys(page.components).length ? fromPage(page, `${themeOf(dir, own)}\n${themeOf(dir, cfg)}`) : null;
}

// ── Where each thing is ─────────────────────────────────────────────────────────────────────────────────
// installed: [facts] every reading of the installed release. newer: [{ name, facts() }] the releases after it, oldest
// first. today: the system in front of the check. carried: what the files a release carries would say of today, when they
// are the only reading, so a thing those files never list is not called missing.
export async function sortNeeds(needs, { installed = [], newer = [], today = null, carried = null } = {}) {
  const at = async (i, need) => { const f = await newer[i].facts(); return f ? has(f, need) : null; };
  const out = [];
  for (const need of needs) {
    const seen = installed.map((f) => has(f, need));
    if (seen.includes(true)) { out.push({ ...need, where: 'installed' }); continue; }
    if (!seen.includes(false) || (carried && has(carried, need) !== true && today && has(today, need) === true)) { out.push({ ...need, where: 'unsure' }); continue; }
    // In the newest one, it came in at some release before it: found by halves, each release read once.
    let from = null;
    if (newer.length && await at(newer.length - 1, need) === true) {
      let lo = 0, hi = newer.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (await at(mid, need) === true) hi = mid; else lo = mid + 1; }
      from = newer[hi].name;
    }
    out.push(from ? { ...need, where: 'newer', from } : { ...need, where: 'none', ...(today && has(today, need) === true ? { unreleased: true } : {}) });
  }
  // The release to move to: the first that has everything a release can give this page, what it has today with it.
  const wanted = out.filter((n) => n.where === 'newer');
  let moveTo = null;
  if (wanted.length) {
    const first = Math.max(...wanted.map((n) => newer.findIndex((r) => r.name === n.from)));
    const lostAt = async (i) => { const lost = []; for (const n of out) if (['installed', 'newer'].includes(n.where) && await at(i, n) === false) lost.push(n.name); return lost; };
    let best = null;
    for (let i = first; i < newer.length; i++) { const lost = await lostAt(i); if (!best || lost.length < best.lost.length) best = { release: newer[i].name, lost }; if (!lost.length) break; }
    moveTo = { release: best.release, ...(best.lost.length ? { lost: best.lost } : {}) };
  }
  return { needs: out, moveTo };
}

const realRoot = (dir) => { try { return realpathSync(dir); } catch { return dir; } };
// Its package.json asks for the system's own folder, installed or not yet.
const linksHere = ({ dir, installs }, root) => !!installs && (!!installs.live || (!!dir && installs.kind === 'path' && !/^~/.test(installs.spec) && inside(root, resolve(dir, installs.spec.replace(/^(?:file|link|portal):/i, '')))));

export async function prototypeNeeds({ ROOT, cfg = {}, file, result, page, text = '', product = productFor(ROOT, cfg, file) }) {
  if (!product || !page) return null;
  const root = resolve(ROOT), base = { product: product.name }, needs = needsOf(result, page, text);
  const today = fromPage(page, themeOf(root, cfg));
  const releases = product.dir && existsSync(product.dir) ? installedReleases(product.dir, { names: systemPackages(root), root }) : [];
  const real = releases.find((r) => !r.linked && r.version) ?? releases.find((r) => !r.linked);
  // A link to the system's own folder is no release: the product has whatever that folder has.
  if (!real?.version && (releases.some((r) => r.linked && inside(realRoot(root), r.dir)) || linksHere(product, root))) return { ...base, read: { linked: true }, ...await sortNeeds(needs, { installed: [today] }) };
  const version = real?.version ?? real?.asked ?? product.uses ?? null, name = real?.package ?? systemPackages(root)[0] ?? 'the system';
  if (!version) return { ...base, read: { unknown: true }, needs: [], moveTo: null };
  const repo = repoOf(root), tag = repo ? tagFor(repo, version) : null;
  const atTag = tag ? await factsAt(root, cfg, tag) : null;
  const files = filesFor(releases), carried = files ? fromCatalog(json(join(files.dir, 'catalog.json')), read(join(files.dir, THEME)), json(join(files.dir, CHECKS))?.api) : null;
  files?.done();
  const said = { package: name, version, ...(real?.version ? {} : { asked: true }), ...(carried ? { files: true } : {}), ...(atTag ? { tag } : {}) };
  if (!carried && !atTag) return { ...base, read: { ...said, unread: tag ? 'tag' : 'none' }, needs: [], moveTo: null };
  // A release's files call a component as the system does (button), and the page as its code does (AcmeButton).
  if (carried) { let pairing = null; try { pairing = loadPairing(root, cfg); } catch { /* by its own names */ } for (const x of needs) if (x.file) x.names = [...x.names, ...(pairing?.ownersOf(resolve(root, x.file)) ?? [])]; }
  const kept = new Map(), here = systemVersion(root, cfg);
  const newer = (repo ? newerReleases(repo, tag ?? `${version}`.replace(/^v/, '')) : []).map((t) => ({ name: t, facts: async () => { if (!kept.has(t)) kept.set(t, await factsAt(root, cfg, t)); return kept.get(t); } }));
  // With no newer tag to read, a system whose own version is past the installed one is the one release left to ask.
  const only = !newer.length && here && compareVersions(here, version) > 0;
  if (only) newer.push({ name: here, facts: async () => today });
  const catalog = !atTag ? fromCatalog(json(resolve(root, cfg.contracts?.out ?? 'contracts', 'catalog.json')), themeOf(root, cfg)) : null;
  return { ...base, read: { ...said, ...(only ? { onlyHere: here } : {}) }, ...await sortNeeds(needs, { installed: [carried, atTag].filter(Boolean), newer, today, carried: catalog }) };
}

// ── Said ────────────────────────────────────────────────────────────────────────────────────────────────
const KIND = { component: 'component', option: 'option', token: 'token', icon: 'icon' };
const thing = (n) => `\`${n.name}\` (${KIND[n.kind]})`;

export function needsRead(n) {
  const r = n.read;
  if (r.linked) return `${n.product} links to the system's own folder, so it has whatever that folder has and no release of its own.`;
  if (r.unknown) return `${n.product} does not say which release of the system it uses, so nothing on this page was looked for there. Its package.json, or \`products\` in ds-config.json, can name it.`;
  const has = `${n.product} ${r.asked ? 'asks for' : 'has'} ${r.package} ${r.version}${r.asked ? '' : ' installed'}`;
  if (r.unread) return `${has}. That release carries no files to read, and ${r.unread === 'tag' ? 'its tag could not be read out of git' : 'the system\'s repository here has no tag for it'}, so nothing on this page was looked for there.`;
  const from = [r.files ? 'the files that release carries' : null, r.tag ? `the system's own repository at ${r.tag}` : null].filter(Boolean).join(' and ');
  return `${has}. Read from ${from}.${r.onlyHere ? ` No tag after it was found here, so what is newer is read from the system as it is, ${r.onlyHere}.` : ''}`;
}

export function needsLines(n) {
  if (!n) return [];
  const of = (w) => n.needs.filter((x) => x.where === w), out = [`## What ${n.product} can install`, '', needsRead(n), ''];
  const there = of('installed'), newer = of('newer'), none = of('none'), unsure = of('unsure');
  if (!n.needs.length) return out;
  if (n.moveTo) out.push(`**Release to move to: ${n.moveTo.release}.** It has everything on this page that a release has${n.moveTo.lost ? `, but no longer has ${n.moveTo.lost.map((x) => `\`${x}\``).join(', ')}` : ''}.`, '');
  else if (!none.length && !unsure.length) out.push('Everything this page uses is there.', '');
  const list = (title, l, say = thing) => { if (l.length) out.push(`**${title}**`, '', ...l.map((x) => `- ${say(x)}`), ''); };
  list(n.read.linked ? 'In the system\'s folder' : `In ${n.read.version}, ready to build with`, there);
  list('Only in a newer release', newer, (x) => `${thing(x)}: from ${x.from}`);
  list('In no release', none, (x) => `${thing(x)}: ${x.unreleased ? 'in the system here, and not released yet' : 'the system does not have it'}`);
  list('Could not be told', unsure, (x) => `${thing(x)}: what was read of the installed release does not say`);
  return out;
}

// The one line the check prints when it writes the handoff.
export function needsSummary(n) {
  if (!n) return null;
  if (!n.needs.length) return needsRead(n);
  const c = (w) => n.needs.filter((x) => x.where === w).length, unsure = c('unsure');
  return `${n.product}${n.read.linked ? '' : ` (${n.read.package} ${n.read.version})`}: ${c('installed')} of the ${n.needs.length} things this page uses are there, ${c('newer')} only in a newer release, ${c('none')} in none${unsure ? `, ${unsure} could not be told` : ''}.${n.moveTo ? ` Release to move to: ${n.moveTo.release}.` : ''}`;
}
