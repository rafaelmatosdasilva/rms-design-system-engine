// products-page.mjs - the Products page's data: each product the engine knows, what it uses and which release.
//
// One implementation for the full control center build (control-center-gen.mjs) and for the quick refresh of this page
// alone (--control-center --only products): the same fetch, the same copy detection (product-copy.mjs), the same
// productList (product-list.mjs). The refresh reads the last built page, replaces what the Products page shows in its data
// and writes the page again, and does not run the audit, the accessibility step or any other page.
//
//   fillProducts(ROOT, cfg, view, { plugs, appPages, pairing, draw, offline })  → view.productList, view.productFetch set; a component
//        a product copied is in that component's Used in. draw({ first, pageOf }) is where a full build pictures them.
//   countProducts(ROOT, cfg, view, { plugs, pairing })  → each component's Used in given what every product known by its
//        repository or its folder uses, its imports followed (usage-map.mjs) → how it counted, for usageOfProducts
//   usageOfProducts(ROOT, cfg, view, counted, { today })  → those products on the Usage page too, today and day by day
//   refreshProductsPage(ROOT, cfg, { fetch, offline, say }) → { ok, out, products, ... } | { ok: false, why }
import { existsSync, readFileSync } from 'node:fs';
import { resolve, relative, join, sep } from 'node:path';
import { readPage, dataIn, withData, writeControlCenter, writeMachine } from './control-center-files.mjs';
import { controlCenterOf } from './old-names.mjs';
import { OUT_DIR, defaultPage } from './names.mjs';
import { isUseOf } from './import-uses.mjs';
import { slashed } from './shown-path.mjs';
import { productList, systemLatest, builtPage } from './product-list.mjs';
import { hostedOf } from './product-hosted.mjs';

// A product of paths.plugins is counted by the build (control-center-gen.mjs). One known by its repository
// (products.json) or by its folder beside the system was listed and never counted, so its page said it used nothing.
export async function countProducts(ROOT, cfg, view, { plugs = [], pairing = null } = {}) {
  const root = resolve(ROOT);
  for (const c of view.components) if (Array.isArray(c.usage) && c.usage.some((u) => u?.imported)) c.usage = c.usage.filter((u) => !u?.imported);
  const { productsOf } = await import('./releases.mjs');
  const known = new Set(plugs.flatMap((g) => [g.key, g.match]).filter(Boolean));
  const mine = productsOf(root, cfg).filter((p) => p.dir && existsSync(p.dir) && !known.has(p.name) && !plugs.some((g) => g.match && p.dir.split(sep).pop().includes(g.match)));
  if (!mine.length) return null;
  const { productFiles, usageMap } = await import('./usage-map.mjs');
  // Two components in files of one name (a form in the core package, another in the recipes) leave the pairing undecided:
  // the file the page read its props from says which is this one's, so its uses are its own and never dropped.
  const read = new Map(view.components.map((c) => [c.name, c.api?.file ?? null]));
  const fileOf = (n) => { try { const f = pairing?.pairOf?.(n)?.file ?? read.get(n); return f ? slashed(relative(root, resolve(root, f))) : null; } catch { return null; } };
  const names = view.components.map((c) => c.name), definedIn = Object.fromEntries(names.map((n) => [n, fileOf(n)]).filter(([, f]) => f));
  const at = (f) => { const p = resolve(root, f.file); return mine.find((x) => p.startsWith(x.dir + sep)); };
  // Each file under its product's own key: two products can read the same once their folders are put in words.
  const files = productFiles(root, cfg, { systemFiles: Object.values(definedIn), definedIn }).map((f) => { const p = f.product && at(f); return p ? Object.create(f, { productName: { value: p.name, enumerable: true } }) : null; }).filter(Boolean);
  const cls = Object.fromEntries(view.components.map((c) => [c.name, c.cls ?? null]));
  // The options each sets on the components it uses, read from every use an import or a selector led to.
  const set = {};
  // The files each uses it in, with the line of its first use where an import led to it: the most used ten, for the page.
  const where = {}, dirOf = Object.fromEntries(mine.map((p) => [p.name, p.dir]));
  const onUse = (n, f, uses) => {
    if (!dirOf[f.productName]) return;
    const found = f.links?.uses.filter((u) => isUseOf(u, n, definedIn[n], shared.get(definedIn[n]))) ?? [], line = found[0]?.line;
    for (const u of found) (set[f.productName] ??= []).push({ name: n, open: u.open, file: f.file });
    ((where[f.productName] ??= {})[n] ??= []).push({ file: slashed(relative(dirOf[f.productName], resolve(root, f.file))), ...(line ? { line } : {}), n: uses });
  };
  const shared = new Map(); for (const [n, f] of Object.entries(definedIn)) shared.set(f, [...(shared.get(f) ?? []), n]);
  const lives = usageMap(names, { files, classFor: (n) => cls[n], definedIn, byImport: true, onUse, groups: view.components.map((c) => c.api?.group).filter(Boolean) });
  const { listedProducts } = await import('./product-repos.mjs');
  const listed = Object.fromEntries(listedProducts(root).map((x) => [x.key, x]));
  const words = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  for (const c of view.components) for (const p of lives[c.name]?.products ?? []) {
    const l = listed[p.name];
    if (!p.own && !(c.usage ?? []).some((u) => (u?.key ?? u) === p.name)) (c.usage ??= []).push({ key: p.name, name: l?.name ?? words(p.name), ...(l ? { href: `https://${l.host}/${l.repo}` } : {}), places: p.uses, imported: true });
  }
  const { optionsSet } = await import('./usage-makes.mjs'), options = Object.fromEntries(Object.entries(set).map(([k, l]) => [k, optionsSet(l, view.components)]));
  return { products: mine, names, cls, definedIn, where, options };
}

// The products read from their own files on the Usage page too (usage-products.mjs), each with the numbers of the list
// above, and their past from their own history by the same count (usage-days.mjs). counted: what countProducts gave.
const WHERE = 10;   // the files a component's panel names, a product
export async function usageOfProducts(ROOT, cfg, view, counted, { today = new Date(), list = view.productList ?? [] } = {}) {
  const root = resolve(ROOT), u = await import('./usage-products.mjs');
  const inside = new Set((view.usageNow?.products ?? []).filter((p) => !p.byFiles).map((p) => p.key));
  const { fileOnHost } = await import('./component-changelog.mjs'), { versionsOf, versionGap } = await import('./product-departures.mjs');
  const rel = await import('./releases.mjs'), releases = rel.readReleases(root), versions = versionsOf(root, releases), day = today.toISOString().slice(0, 10);
  const tk = await import('./usage-tokens.mjs'), css = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().map((f) => { try { return readFileSync(resolve(root, f), 'utf8'); } catch { return ''; } }).join('\n');
  let reader = null; try { reader = tk.tokenReader(root, { css }); } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* said as not counted */ }
  const typesOf = (dir) => { try { return reader && tk.tokensToday(dir, reader); } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); return null; } };
  // What each makes without the system (usage-makes.mjs), by the rules a page of the project is counted by.
  const mk = await import('./usage-makes.mjs'), comps = view.components.map((c) => ({ name: c.name, cls: c.cls ?? null }));
  let makes = null; try { makes = counted && mk.makesReader(root, cfg, { css, components: comps, definedIn: counted.definedIn }); } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* said as not counted */ }
  const makesOf = (dir, places, product) => { try { return makes && mk.makesToday(dir, makes, { places: places ?? {}, product }); } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); return null; } };
  const mine = list.filter((e) => e.folder && !inside.has(e.key)).map((e) => {
    const known = counted?.products.find((p) => p.dir === resolve(root, e.folder)), at = known ? counted.where[known.name] ?? {} : {};
    // Where its files are on its host: one address, each file added to it by the page.
    const some = Object.values(at)[0]?.[0]?.file, host = some ? fileOnHost(resolve(root, e.folder, some)) : null;
    const code = host?.url.endsWith(some) ? { base: host.url.slice(0, -some.length), exact: host.exact } : null;
    const where = Object.fromEntries(Object.entries(at).map(([n, l]) => [n, l.sort((a, b) => b.n - a.n || a.file.localeCompare(b.file)).slice(0, WHERE).concat(l.length > WHERE ? [{ more: l.length - WHERE }] : [])]));
    const late = releases.filter((r) => e.uses && rel.compareVersions(r.version, e.uses) > 0 && r.moveBy && r.moveBy < day).map((r) => ({ version: r.version, moveBy: r.moveBy }));
    const places = u.placesOf(e, !!known);
    return u.nowOf(e, { places, where, code, gap: versionGap(e.uses, e.latest, versions, { today: day }), late, types: known ? typesOf(known.dir) : null, makes: known ? { ...makesOf(known.dir, places, e.name), options: counted.options[known.name] ?? {} } : null });
  });
  const now = u.withProducts(view.usageNow, mine, { latest: systemLatest(ROOT, cfg), tokens: reader ? [...new Set([...reader.names, ...mine.flatMap((p) => Object.keys(p.tokens ?? {}))])] : [] });
  if (now) view.usageNow = { ...now, counted: day }; else delete view.usageNow;
  const over = view.usageOverTime ?? null, places = (now?.products ?? []).filter((p) => p.byFiles && p.places);
  if (!places.length) {
    const own = over?.products.filter((p) => !p.byFiles) ?? [];
    if (own.length) view.usageOverTime = { ...over, products: own }; else delete view.usageOverTime;
    return;
  }
  const { dayEnds } = await import('./usage-history.mjs'), { usesByDay, workOf, cutShort, commitsAt } = await import('./usage-days.mjs');
  const ends = dayEnds(today, 365), all = ends.map((d) => d.toISOString().slice(0, 10)), names = counted?.names ?? view.components.map((c) => c.name);
  const read = counted ? counted.products.map((p) => ({ dir: p.dir, ...(({ key, name } = {}) => ({ key, name }))(list.find((e) => e.folder && resolve(root, e.folder) === p.dir)) })).filter((p) => places.some((x) => x.key === p.key)) : [];
  // A product whose files are in no history: each day it was counted is kept, and is what is known of its past (usage-readings.mjs).
  const { keepReadings, readingOn } = await import('./usage-readings.mjs');
  const bare = read.filter((p) => !commitsAt(p.dir, [today])[0]).map((p) => places.find((x) => x.key === p.key));
  const kept = keepReadings(join(root, OUT_DIR, 'usage-readings.json'), day, Object.fromEntries(bare.map((p) => [p.key, { places: p.places, types: p.tokens ? { used: p.tokens, changed: Object.keys(p.tokensChanged ?? {}).sort() } : null, makes: u.madeNow(p) }])));
  const alone = !over?.products.some((p) => !p.byFiles) && bare.length === places.length;   // nothing else has a past: the days counted are the days there are
  let days = u.daysFor(all, { weekly: !!over && u.skipsDays(over.days) }), uses = {}, types = {}, made = {};
  try {
    if (alone) days = Object.keys(kept);
    else if (days.length === all.length) days = u.daysFor(all, { work: workOf(read, ends) });
    uses = usesByDay(root, cfg, read, { names, cls: counted?.cls, definedIn: counted?.definedIn, ends: days.map((d) => new Date(`${d}T23:59:59Z`)), keep: join(root, OUT_DIR, 'usage-days') });
    if (reader) types = tk.tokensByDay(read, reader, { ends: days.map((d) => new Date(`${d}T23:59:59Z`)), keep: join(root, OUT_DIR, 'usage-days') });
    if (makes) made = mk.makesByDay(read, makes, { ends: days.map((d) => new Date(`${d}T23:59:59Z`)), keep: join(root, OUT_DIR, 'usage-days'), uses });
  } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* today alone */ }
  for (const p of bare) {
    const by = days.map((d) => readingOn(kept, p.key, d));
    uses[p.key] = by.map((r) => r?.places ?? null); types[p.key] = by.map((r) => r?.types ?? null); made[p.key] = by.map((r) => r?.makes ?? null);
  }
  const next = u.overWith(over, now, { days, uses, types, makes: made, names, cut: [...read.filter((p) => cutShort(p.dir)).map((p) => p.key), ...bare.map((p) => p.key)] });
  if (next) view.usageOverTime = next; else delete view.usageOverTime;
}

export async function fillProducts(ROOT, cfg, view, { plugs = [], appPages = [], pairing = null, draw = null, offline = false } = {}) {
  // What an earlier build said of copies is taken out first (before the list is worked out from the usage), so a copy given
  // up leaves and a copy is never counted as its own usage.
  for (const c of view.components) if (Array.isArray(c.usage) && c.usage.some((u) => u?.copied)) c.usage = c.usage.filter((u) => !u?.copied);
  // A product that carries a copy of the system's component files instead of installing it (product-copy.mjs): found once,
  // by file, its components named as the control center names them (the pairing's own answer for each file).
  let copies = {};
  try {
    const { detectCopies } = await import('./product-copy.mjs');
    const { productsOf } = await import('./releases.mjs');
    const { remoteTags } = await import('./system-releases.mjs');
    copies = detectCopies(ROOT, cfg, productsOf(ROOT, cfg), { remote: () => remoteTags(ROOT, { offline: !!offline }), names: (f) => pairing?.ownersOf?.(resolve(ROOT, f))?.[0] ?? null });
  } catch { /* none found: the products read as before */ }
  let counted = null;
  try { counted = await countProducts(ROOT, cfg, view, { plugs, pairing }); } catch { /* listed without its uses */ }
  // Each product's own built page, found from its own files (product-list.mjs builtPage: a Figma plugin's manifest,
  // a web app's build), else its paths.plugins page. It is pictured live as it opens, and tried on the page.
  const first = productList(ROOT, cfg, { plugs, components: view.components, copies });
  const pageOf = Object.fromEntries(first.map((e) => [e.key, builtPage(resolve(ROOT, e.folder)) ?? (() => { const g = plugs.find((x) => x.key === e.key); const p = g && appPages.find((q) => q.includes(g.match ?? g.key) && !/\.src\.html$/.test(q) && existsSync(resolve(ROOT, q))); return p ? resolve(ROOT, p) : null; })()]).filter(([, p]) => p));
  if (draw) await draw({ first, pageOf });
  const pages = Object.fromEntries(Object.entries(pageOf).map(([k, p]) => { try { return [k, readFileSync(p, 'utf8')]; } catch { return [k, '']; } }).filter(([, t]) => t));
  // How many of each product's files the counts were read from, and why the rest were not (files-read.mjs).
  let reading = null;
  try { reading = await (await import('./files-read.mjs')).projectReading(ROOT, cfg); } catch { /* nothing said of the files */ }
  const list = productList(ROOT, cfg, { plugs, components: view.components, pictured: Object.keys(view.products ?? {}), latest: systemLatest(ROOT, cfg), pages, copies, reading });
  // A component a product copied is in that component's Used in too, as one it draws its own of is (Gate 10).
  for (const e of list) for (const k of e.components) {
    if (!k.copied) continue;
    const c = view.components.find((x) => x.name === k.name);
    if (c && !(c.usage ?? []).some((u) => (u.key ?? u) === e.key)) (c.usage ??= []).push({ key: e.key, name: e.name, ...(e.href ? { href: e.href } : {}), copied: true, ...(k.ownInstead ? { ownInstead: k.ownInstead } : {}) });
  }
  // Which of its uses the releases since its version change, one by one, for a product behind one (releases.mjs).
  try {
    const rel = await import('./releases.mjs');
    // On the version this list says: the one a copy of the system's files was made from, where nothing else says it.
    const products = rel.productsOf(ROOT, cfg).map((p) => ({ ...p, uses: p.uses ?? list.find((x) => x.product === p.name)?.uses ?? null }));
    if (rel.readReleases(ROOT).length) for (const i of (await rel.projectImpacts(ROOT, cfg, { products, reading })).impacts) {
      const e = list.find((x) => x.product === i.product), up = rel.upgradeView(i);
      if (e && up) e.upgrade = up;
    }
  } catch { /* the product is listed without it */ }
  // Which of the system's themes each uses (product-brand.mjs), for a system with more than its standard one.
  const { productThemes } = await import('./product-brand.mjs');
  for (const e of list) {
    let t = null; try { t = productThemes(resolve(ROOT), cfg, resolve(ROOT, e.folder), { brands: view.brands?.list ?? [], css: view.brands?.css ?? '', said: e.themeSaid }); } catch { /* not known */ }
    delete e.themeSaid; if (t) e.usesTheme = t;
  }
  // The people going around a component are named by the product's name on this page, never by its folder's.
  const words = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const called = Object.fromEntries(list.flatMap((e) => [[e.product, e.name], [words(e.product), e.name]]));
  for (const e of list) delete e.product;
  if (list.length) view.productList = list; else delete view.productList;
  // The components people go around, as the last full run ranked them (gone-around.mjs), for the Usage page, slimmed to
  // what it says. Ranks components, never teams. Before any full run, the styles the products change are read here, so
  // nobody is told a component is unchanged because no audit ran: the page's own days said otherwise under it.
  delete view.goneAround;
  try {
    const { readGoneAround, goneAround, goneAroundView } = await import('./gone-around.mjs');
    let ga = readGoneAround(ROOT);
    if (!ga && cfg.goneAround !== false && list.length) {
      const { systemReading, changesIn } = await import('./proposals.mjs'), read = await systemReading(ROOT, cfg);
      ga = { at: null, ranking: goneAround({ overrides: changesIn([...read.files, ...read.sheets], read) }) };
    }
    if (ga?.ranking?.length) view.goneAround = { at: ga.at, ranking: goneAroundView(ga.ranking).map((r) => ({ ...r, by: Object.fromEntries(Object.entries(r.by).map(([n, l]) => [called[n] ?? n, l])) })) };
  } catch { /* none ranked yet */ }
  try { await usageOfProducts(ROOT, cfg, view, counted, { list }); } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* the Usage page as the build made it */ }
  // The thumbnails: the picture the team chose or the ones kept of each product's hosted page (product-hosted.mjs), and for a product with no hosted link the
  // picture of its own web page as it opens (view.productPreviews, taken by the full build's draw). A product given a link since,
  // or no longer listed, lets its local picture go.
  if (view.productPreviews) {
    const local = Object.fromEntries(Object.entries(view.productPreviews).filter(([k]) => list.some((e) => e.key === k && !e.url)));
    if (Object.keys(local).length) view.productPreviews = local; else delete view.productPreviews;
  }
  const hosted = Object.fromEntries(list.filter((e) => e.url || e.chosen).map((e) => [e.key, hostedOf(resolve(ROOT), e.key, e.chosen ?? e.url, { pictures: true })]).filter(([, h]) => h.light || h.dark).map(([k, h]) => [k, { light: h.light ?? null, dark: h.dark ?? null }]));
  if (Object.keys(hosted).length) view.productHosted = hosted; else delete view.productHosted;
  // A product products.json names by its repository whose code could not be fetched: said on the page, with why.
  delete view.productFetch;
  try { const failed = (await import('./product-repos.mjs')).fetchFailures(ROOT); if (failed.length) view.productFetch = failed; } catch { /* none said */ }
  return { first, pageOf, copies };
}

// The page as the last full build left it, for the quick refresh: where it is, and whether it can be refreshed.
export function lastPage(ROOT, cfg = {}) {
  const sh = controlCenterOf(cfg) || {};
  const own = ['apps/control-center/control-center.template.html', 'apps/styleguide/styleguide.template.html'].some((f) => existsSync(resolve(ROOT, f)));
  return resolve(ROOT, sh.out || defaultPage(ROOT, { own }));
}

// The Products page alone, again: each listed product fetched or brought up to date (unless offline), its list worked out
// again, and the last built page's data given the new list. The component list, and the usage counts of the
// products the build itself draws, are the last full build's: every other product is counted again. Nothing else on the page changes and nothing else runs: no audit, no accessibility step, no
// pictures (a product new since the last build has none until the next full build), no other page.
// → { ok: true, out, products, withCopy, unread, fetched, failed } | { ok: false, why }
export async function refreshProductsPage(ROOT, cfg = {}, { out = null, fetch = true, offline = false, appLabels = null } = {}) {
  const page = out ? resolve(ROOT, out) : lastPage(ROOT, cfg);
  if (!existsSync(page)) return { ok: false, why: `There is no control center built yet (${slashed(relative(ROOT, page))}), so there is nothing to refresh.` };
  let html, data;
  try { html = readPage(page, { marks: true }); data = dataIn(html); } catch { data = null; }
  if (!data || !Array.isArray(data.components)) return { ok: false, why: `The control center at ${slashed(relative(ROOT, page))} could not be read as a page this engine built.` };
  let fetched = [], failed = [];
  if (fetch && !offline) {
    try { const f = (await import('./product-repos.mjs')).fetchProducts(ROOT); fetched = f.fetched; failed = f.failed; } catch { /* the page is made with what is here */ }
  }
  const plugs = (controlCenterOf(cfg)?.plugins ?? (appLabels ?? (() => []))(cfg.paths?.plugins ?? []).map(([n, key]) => ({ key, match: n })))
    .map((g) => ({ ...g, name: g.name ?? String(g.match ?? g.key).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) }));
  let pairing = null;
  try { pairing = (await import('./component-pairing.mjs')).loadPairing(ROOT, cfg); } catch { /* components are named by their files */ }
  const before = JSON.stringify(data.productList ?? null);
  const { copies } = await fillProducts(ROOT, cfg, data, { plugs, pairing, offline });
  (await import('./component-links.mjs')).productsAgain(data.componentLinks, data.components);
  const changed = before !== JSON.stringify(data.productList ?? null);
  const next = withData(html, data);
  writeControlCenter(page, next);
  try { writeMachine(page, next, { allow: (await import('./planted-text.mjs')).allowedText(ROOT) }); } catch { /* its twin in text stays as it was */ }
  return { ok: true, out: page, products: (data.productList ?? []).length, withCopy: Object.keys(copies).length, unread: (data.productList ?? []).filter((e) => e.reading?.unread).map((e) => ({ name: e.name, ...e.reading })), fetched, failed, changed };
}
