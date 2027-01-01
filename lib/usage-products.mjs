// usage-products.mjs - the products read from their own files, on the Usage page.
//
// The Usage page reads view.usageNow (each product today) and view.usageOverTime (the same day by day), made by the build
// for a product whose page is one file of the project (control-center-gen.mjs). A product known by its repository, or by
// its folder beside the system, is counted for the Products page (products-page.mjs countProducts) and is given here the
// same shape, its numbers the very ones of that list: one count, never two.
//
// The tokens it types are read from its own files too (usage-tokens.mjs), and so is what it makes without the system
// (usage-makes.mjs): its hardcoded values, the pieces it draws itself, its own versions of components and the options it
// sets. What could not be counted (a system with no tokens in its code) is left out, never written as none, and the page
// says Not counted. byFiles marks the entry, so the next refresh replaces it. uncounted: the components it carries a
// copy of, used with no number of times.
//
//   nowOf(entry, { places, where, code, gap, late, types, makes }) → that product's entry in usageNow.products, from its entry in productList
//   placesOf(entry, counted) → { component: times }, or null for a product nobody counted
//   daysFor(days, { work, weekly }) → the days to count, each of them or one a week
//   withProducts(now, products, { latest }) → usageNow with those products in place of the last ones read from their files
//   overWith(over, now, { days, uses, types, makes, names, cut }) → usageOverTime with them, on days every product was counted; null when no
//        product has more than today. uses: { key: [{ component: times } | null, one a day] } (usage-days.mjs) · types: the
//        same with the tokens each typed and changed (usage-tokens.mjs) · makes: with what each made (usage-makes.mjs) ·
//        cut: the keys whose history was fetched from a day on, so the days before its first are not known rather than unused
const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
const DAY = 864e5, at = (d) => Date.parse(`${d}T00:00:00Z`);

export function nowOf(e, { places = null, where = null, code = null, gap = null, late = [], types = null, makes = null } = {}) {
  const uncounted = (e.components ?? []).filter((c) => c.copied && !c.places).map((c) => c.name);
  return { key: e.key, name: e.name, ...(e.href ? { href: e.href } : {}), ...(code ? { code } : {}), byFiles: true, uses: e.uses ?? null, ...(e.installs ? { installs: e.installs } : {}), gap, late,
    ...(places ? { places } : {}), ...(uncounted.length ? { uncounted } : {}), ...(where && Object.keys(where).length ? { where } : {}), ...(types ?? {}), ...(makes ?? {}) };
}

// The times each component is used, as the Products page lists them. null when nobody counted this product.
export const placesOf = (e, counted) => {
  const l = (e.components ?? []).filter((c) => c.places);
  return l.length || counted ? Object.fromEntries(l.map((c) => [c.name, c.places])) : null;
};

export function withProducts(now, products, { latest = null, tokens = [] } = {}) {
  const kept = (now?.products ?? []).filter((p) => !p.byFiles);
  if (!kept.length && !products.length) return null;
  // The tokens a page's own reading listed stay first and in their order: its days count them by their place.
  const had = kept.length ? now?.tokens ?? [] : [], known = new Set(had), all = [...had, ...tokens.filter((t) => !known.has(t))];
  return { latest, ...(now ?? {}), tokens: all, products: [...kept, ...products.filter((p) => !kept.some((k) => k.key === p.key))].sort((a, b) => (kept.length ? 0 : String(a.name).localeCompare(String(b.name)))) };
}

// The days counted: every one of them, or the last of each week and today when that would read more files than a build
// should wait for. work: how many files a day by day count reads. Whole weeks end on the same day whenever it is built,
// so a day counted once is not counted again.
export const MOST_READ = 200_000;
export const daysFor = (days, { work = 0, weekly = false } = {}) => (work <= MOST_READ && !weekly ? days : days.filter((d, i) => i === days.length - 1 || new Date(at(d)).getUTCDay() === 0));
// Whether a chart already skips days.
export const skipsDays = (days) => days.some((d, i) => i && at(d) - at(days[i - 1]) > DAY);

// The same product on other days: each day has what the last day counted by then had, null before the first.
const RUNS = ['usedComponents', 'usedTokens', 'ownNames', 'hardcodedValues', 'outsideNames', 'changedComponents', 'changedTokens', 'detachedNames'], TIMES = ['componentTimes', 'tokenTimes'];
function onDays(p, was, days) {
  const from = days.map((d) => { let k = -1; for (let i = 0; i < was.length && was[i] <= d; i++) k = i; return k; });
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    if (RUNS.includes(k)) {
      let last; out[k] = [];
      from.forEach((f, i) => { let r = null; for (const x of v) if (x[0] <= f) r = x; if (r && r !== last) { out[k].push([i, r[1]]); last = r; } });
    } else if (TIMES.includes(k)) {
      let done = 0; out[k] = [];
      from.forEach((f, i) => { const d = {}; let any = false; while (done < v.length && v[done][0] <= f) { Object.assign(d, v[done++][1]); any = true; } if (any) out[k].push([i, d]); });
    } else out[k] = Array.isArray(v) ? from.map((f) => (f < 0 ? null : v[f] ?? null)) : v;
  }
  return out;
}

// What it made without the system, day by day: how many, and which. A large product types thousands of values, so each
// one is written once (hardcodedList, outsideList) and a day says only how many times where that changed:
// [[day, { place in the list: times now, 0 when gone }], ...]. A measure nobody counted is not there.
function madeOn(makes = []) {
  const out = {}, has = (f) => makes.some((m) => m?.[f]);
  for (const [f, id] of [['hardcoded', (x) => x.slice(0, 2)], ['outside', (x) => x[0]]]) {
    if (!has(f)) continue;
    const at = new Map(), list = [], runs = []; let was = {};
    out[f] = makes.map((m, d) => {
      if (!m?.[f]) return null;
      const now = {}, diff = {};
      for (const x of m[f]) { const v = id(x), k = JSON.stringify(v); if (!at.has(k)) { at.set(k, list.length); list.push(v); } now[at.get(k)] = x[x.length - 1]; }
      for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) if ((was[k] ?? 0) !== (now[k] ?? 0)) diff[k] = now[k] ?? 0;
      if (Object.keys(diff).length || !runs.length) runs.push([d, diff]);
      was = now; return sum(now);
    });
    out[`${f}List`] = list; out[`${f}Times`] = runs;
  }
  if (has('own')) {
    let last; out.ownNames = [];
    out.own = makes.map((m, d) => { if (!m?.own) return null; const said = m.own.join(); if (said !== last) { out.ownNames.push([d, m.own]); last = said; } return m.own.length; });
  }
  return out;
}
// Today's, as a day before it is written.
export const madeNow = (p) => {
  const times = (l) => { const m = new Map(); for (const x of l) { const k = JSON.stringify(x); m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([k, n]) => [...JSON.parse(k), n]); };
  return { ...(p.hardcoded ? { hardcoded: times(p.hardcoded.map((h) => [h.value, h.token])) } : {}), ...(p.own ? { own: p.own.map((o) => o.comp) } : {}), ...(p.outside ? { outside: times(p.outside.map((o) => [o.name])) } : {}) };
};

// One product day by day from its uses on each: the times in all, which components, and how many times each.
function daysOf(p, uses, names, cut, types, tokens, makes) {
  const at = new Map(names.map((n, i) => [n, i])), out = { key: p.key, name: p.name, byFiles: true, ...(cut ? { cut: true } : {}), places: uses.map((u) => (u ? sum(u) : null)), usedComponents: [], componentTimes: [], ...madeOn(makes) };
  let list = null, last = {};
  uses.forEach((u, d) => {
    if (!u) return;
    const now = Object.fromEntries(Object.entries(u).filter(([n, v]) => v && at.has(n)).map(([n, v]) => [at.get(n), v])), used = Object.keys(now).map(Number).sort((a, b) => a - b), diff = {};
    if (used.join() !== list) { list = used.join(); out.usedComponents.push([d, used]); }
    for (const k of new Set([...Object.keys(last), ...Object.keys(now)])) if ((last[k] ?? 0) !== (now[k] ?? 0)) diff[k] = now[k] ?? 0;
    if (Object.keys(diff).length || !out.componentTimes.length) out.componentTimes.push([d, diff]);
    last = now;
  });
  if (!p.tokens) return out;
  // The tokens it typed, the same way: every one on the day the list changed, and how many times each where that did.
  const spot = new Map(tokens.map((n, i) => [n, i])); Object.assign(out, { tokens: types.map((t) => (t ? sum(t.used) : null)), usedTokens: [], tokenTimes: [], changedTokens: [] });
  let typed = null, moved = null, was = {};
  types.forEach((t, d) => {
    if (!t) return;
    const now = Object.fromEntries(Object.entries(t.used).filter(([n, v]) => v && spot.has(n)).map(([n, v]) => [spot.get(n), v])), used = Object.keys(now).map(Number).sort((a, b) => a - b), diff = {};
    if (used.join() !== typed) { typed = used.join(); out.usedTokens.push([d, used]); }
    if (t.changed.join() !== moved) { moved = t.changed.join(); out.changedTokens.push([d, t.changed]); }
    for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) if ((was[k] ?? 0) !== (now[k] ?? 0)) diff[k] = now[k] ?? 0;
    if (Object.keys(diff).length || !out.tokenTimes.length) out.tokenTimes.push([d, diff]);
    was = now;
  });
  return out;
}

// A product the build reads from its one page, with today alone: its page is in no history.
function todayOf(p, days, names, tokens) {
  const d = days.length - 1, one = (v) => days.map((x, i) => (i === d ? v : null)), idx = (l, all) => l.map((n) => all.indexOf(n)).filter((i) => i >= 0).sort((a, b) => a - b);
  return { key: p.key, name: p.name, cut: true, places: one(sum(p.places)), tokens: one(sum(p.tokens)), hardcoded: one((p.hardcoded ?? []).length), own: one((p.own ?? []).length),
    usedComponents: [[d, idx(Object.keys(p.places ?? {}), names)]], usedTokens: [[d, idx(Object.keys(p.tokens ?? {}), tokens)]],
    ownNames: [[d, (p.own ?? []).map((o) => o.comp)]], hardcodedValues: [[d, (p.hardcoded ?? []).map((h) => [h.value, h.token])]], outsideNames: [[d, (p.outside ?? []).map((o) => o.name)]], changedTokens: [[d, Object.keys(p.tokensChanged ?? {}).sort()]] };
}

export function overWith(over, now, { days, uses = {}, types = {}, makes = {}, names, cut = [] }) {
  const mine = now.products.filter((p) => p.byFiles && p.places), had = over ? over.products.filter((p) => !p.byFiles) : [], all = over?.names?.components ?? names;
  // Today is the table's own number, so the last day always says what the table does.
  const read = mine.map((p) => daysOf(p, days.map((d, i) => (i === days.length - 1 ? p.places : uses[p.key]?.[i] ?? null)), all, !uses[p.key] || cut.includes(p.key),
    days.map((d, i) => (i === days.length - 1 ? p.tokens && { used: p.tokens, changed: Object.keys(p.tokensChanged ?? {}).sort() } : types[p.key]?.[i] ?? null)), now.tokens ?? [],
    days.map((d, i) => (i === days.length - 1 ? madeNow(p) : makes[p.key]?.[i] ?? null))));
  if (!had.length && !read.some((p) => p.places.filter((v) => v != null).length > 1)) return null;
  const others = now.products.filter((p) => !p.byFiles).map((p) => { const h = had.find((x) => x.key === p.key); return h ? onDays(h, over.days, days) : todayOf(p, days, all, now.tokens ?? []); });
  return { days, products: [...others, ...read], names: { ...(over?.names ?? {}), components: all } };
}
