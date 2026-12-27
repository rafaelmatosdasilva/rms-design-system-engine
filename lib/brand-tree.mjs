// brand-tree.mjs - which brand each theme belongs to, so a system with several brands lists each one with its own themes.
//
//   brandTree(list, { declared, sources }) → { brands: [{ key, name, from, pick, themes: [{ key, name }] }], alone: [key] }
//   treeLines(tree)                        → what a build says of it: the groups that are only a guess
//   parentsApart(figma, code)              → [{ key, name, figma, code }]: a theme each side puts under another brand
//
// `list` is figma-brands.mjs brandList. What extends the system is a brand, and what extends a brand is a theme of it. The
// evidence is taken in this order, the first that says something winning for each theme:
//   declared   the team's own list in ds-config.json (brands.tree: { "Acme": ["Summer", "Winter"] })
//   linked     an extended collection in Figma, or a stylesheet that extends or imports another
//   suggested  two or more stylesheets in one folder, or names that open with the same word: a guess, said as one
// With none of them a theme stands alone, under no brand. A mode (light, dark, a size) is never read as a brand here:
// only what the brands snapshot holds is.
//
// `pick`: whether the brand can be shown by itself (it is in the list), before any of its themes.
const plain = (s) => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titled = (s) => String(s).replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
// A folder that says what it holds, or where, and never a brand's name.
const PLACE = /^(themes?|brands?|css|styles?|stylesheets?|tokens?|src|lib|dist|public|assets|packages|main|master|\.+|)$/i;

export function brandTree(list = [], { declared = null, sources = {} } = {}) {
  const of = new Map(list.map((b) => [b.key, b])), at = new Map(), names = new Map();   // theme's key → { brand, from }
  const byName = (n) => list.find((b) => plain(b.name) === plain(n) || b.key === plain(n)) ?? null;
  const put = (theme, brand, name, from) => { if (at.has(theme) || theme === brand) return; at.set(theme, { brand, from }); if (!names.has(brand)) names.set(brand, name); };

  // What the team wrote. A brand it names stays a brand, whatever extends what.
  const top = new Set(), said = declared && typeof declared === 'object' && !Array.isArray(declared) ? Object.entries(declared) : [];
  for (const [brand] of said) top.add(byName(brand)?.key ?? plain(brand));
  for (const [brand, themes] of said) for (const t of [].concat(themes ?? [])) {
    const b = byName(brand), x = byName(t); if (x && !top.has(x.key)) put(x.key, b?.key ?? plain(brand), b?.name ?? brand, 'declared');
  }
  // What extends what: a theme belongs to the brand at the top of its chain.
  for (const b of list) {
    if (top.has(b.key)) continue;
    let up = b, seen = new Set([b.key]);
    while (up.parent && of.has(up.parent) && !seen.has(up.parent) && !(up !== b && top.has(up.key))) { up = of.get(up.parent); seen.add(up.key); }
    if (up !== b) put(b.key, up.key, up.name, 'linked');
  }
  // What is left: folders, then names. Only two or more together say anything.
  const holds = new Set([...at.values()].map((x) => x.brand)), rest = () => list.filter((b) => !at.has(b.key) && !top.has(b.key) && !holds.has(b.key));
  const guess = (wordOf) => {
    const groups = new Map();
    for (const b of rest()) { const w = wordOf(b); if (w) groups.set(plain(w), [...(groups.get(plain(w)) ?? []), [b, w]]); }
    for (const [key, members] of groups) {
      const themes = members.filter(([b]) => b.key !== key), brand = of.get(key);
      if (themes.length + (brand ? 1 : 0) < 2 || !themes.length) continue;
      for (const [b, w] of themes) put(b.key, key, brand?.name ?? titled(w), 'suggested');
    }
  };
  guess((b) => { const parts = String(sources[b.key] ?? '').split('?')[0].split(/[\\/]/).slice(0, -1), last = parts.pop() ?? ''; return PLACE.test(last) || /^[\w-]+(\.[\w-]+)+$/.test(last) ? null : last; });
  guess((b) => { const w = String(b.name).split(/[\s\-_/]+/).filter(Boolean); return w.length > 1 || of.has(plain(w[0])) ? w[0] : null; });

  const brands = [], done = new Map();
  const brandAt = (key, name) => { if (!done.has(key)) { const b = { key, name, from: null, pick: of.has(key), themes: [] }; done.set(key, b); brands.push(b); } return done.get(key); };
  const RANK = { declared: 0, linked: 1, suggested: 2 }, alone = [];
  for (const b of list) {
    const x = at.get(b.key);
    if (x) {
      const g = brandAt(x.brand, names.get(x.brand)), short = b.name.length > g.name.length && plain(b.name).startsWith(`${plain(g.name)}-`) ? b.name.slice(g.name.length).replace(/^[\s\-_/]+/, '') : b.name;
      g.themes.push({ key: b.key, name: short });
      // A group is as sure as its least sure theme.
      if (g.from == null || RANK[x.from] > RANK[g.from]) g.from = x.from;
    } else if (top.has(b.key) || [...at.values()].some((y) => y.brand === b.key)) brandAt(b.key, b.name).from ??= top.has(b.key) ? 'declared' : null;
    else alone.push(b.key);
  }
  return { brands, alone };
}

export function treeLines(tree) {
  const guessed = (tree?.brands ?? []).filter((b) => b.from === 'suggested');
  if (!guessed.length) return [];
  return [`  ℹ️  ${guessed.length === 1 ? '1 brand is a guess' : `${guessed.length} brands are a guess`}, from folders and names: ${guessed.map((b) => `${b.name} (${b.themes.map((t) => t.name).join(', ')})`).join(' · ')}. Say which theme belongs to which brand in ds-config.json, under brands.tree.`];
}

export function parentsApart(figma = [], code = []) {
  const nameIn = (list, key) => (key == null ? null : list.find((b) => b.key === key)?.name ?? key), out = [];
  for (const f of figma) {
    const c = code.find((x) => x.key === f.key);
    if (c && (c.parent ?? null) !== (f.parent ?? null)) out.push({ key: f.key, name: f.name, figma: nameIn(figma, f.parent), code: nameIn(code, c.parent) });
  }
  return out;
}
