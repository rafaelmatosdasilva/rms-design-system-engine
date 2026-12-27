// prop-token-words.mjs - one idea under one word in a component's props and another in the tokens behind it.
//
// Token names are held to each other, and so are prop names, but never one to the other: a system where every component
// says "inset" for a tile on a dark surface and every token behind it says "sunken" passes both, since each side agrees
// with itself. The two are paired by use and never by a list of synonyms: the tokens a yes-or-no prop turns on and the
// component reads nowhere else, and the word most of them carry, which its other rules hardly ever read. A pair counts
// once the same two words meet in several components, most of those the prop turns something on in, and in more than one
// token: of a single token's words, which one is the idea cannot be told. A prop kept as the old name of a new one is left out, and said as an alias.
//
//   propTokenWords(components, tokens) → { pairs: [{ prop, word, components, tokens }], items, aliases } | null
//     components: [{ name, props: { name: { type, options } }, styles: [css text] }] · tokens: ['--acme-…']
//     items: [{ component, value, fits }] for every component read that has such a prop or its counterpart
//
// Pure.
const words = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const bare = (p) => words(p).filter((w, i, l) => !(i === 0 && l.length > 1 && /^(is|has|show)$/.test(w))).join('-');
const uniq = (l) => [...new Set(l)];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Most of what only a prop turns on, next to none of the rest, and met in several components.
const MOSTLY = 0.6, SELDOM = 0.1, MEETS = 3;

const rulesOf = (css) => [...String(css).replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ on: m[1], reads: [...m[2].matchAll(/var\(\s*(--[\w-]+)/g)].map((v) => v[1]) })).filter((r) => r.reads.length);
// A prop whose type could not be read counts too: a rule of its own name turned on is what says it is a yes or no.
const flag = (p) => /bool/i.test(String(p?.type ?? '')) || (!p?.type && !p?.options?.length) || (Array.isArray(p?.options) && p.options.length > 0 && p.options.every((o) => /^(true|false)$/i.test(String(o))));

export function propTokenWords(components = [], tokens = []) {
  const known = new Map();
  for (const t of uniq(tokens)) for (const w of new Set(words(t))) known.set(w, (known.get(w) ?? 0) + 1);
  if (!known.size) return null;
  const met = new Map(), through = new Map(), turnedOn = new Map();
  for (const c of components) {
    const rules = (c.styles ?? []).flatMap(rulesOf);
    for (const [name, p] of Object.entries(c.props ?? {})) {
      if (!flag(p)) continue;
      const own = bare(name), marks = new RegExp(`(?:--|\\[|\\.is-|\\.)${esc(own)}(?![\\w-])`, 'i');
      const off = rules.filter((r) => !marks.test(r.on)).flatMap((r) => r.reads), on = rules.filter((r) => marks.test(r.on)).flatMap((r) => r.reads).filter((v) => !off.includes(v));
      // The tokens already say the prop's word: nothing to pair.
      if (!on.length || words(own).some((w) => known.has(w))) continue;
      (turnedOn.get(own) ?? turnedOn.set(own, new Set()).get(own)).add(c.name);
      for (const w of new Set(on.flatMap(words))) {
        const share = (l) => (l.length ? l.filter((t) => words(t).includes(w)).length / l.length : 0);
        if (share(on) < MOSTLY || share(off) > SELDOM) continue;
        const key = `${own}|${w}`;
        (met.get(key) ?? met.set(key, new Set()).get(key)).add(c.name);
        for (const v of on) if (words(v).includes(w)) (through.get(key) ?? through.set(key, new Set()).get(key)).add(v);
      }
    }
  }
  const pairs = [], aliases = [];
  for (const own of turnedOn.keys()) {
    const best = [...met].filter(([k, s]) => k.startsWith(`${own}|`) && s.size >= MEETS && through.get(k).size > 1 && s.size / turnedOn.get(own).size > 0.5).sort((a, b) => b[1].size - a[1].size)[0];
    if (!best) continue;
    const word = best[0].split('|')[1], has = (c, w) => Object.keys(c.props ?? {}).some((n) => bare(n) === w);
    const old = components.filter((c) => has(c, own) && has(c, word)).map((c) => c.name);
    pairs.push({ prop: own, word, components: components.filter((c) => has(c, own) && !old.includes(c.name)).map((c) => c.name), tokens: known.get(word) });
    if (old.length) aliases.push({ prop: own, word, components: old });
  }
  if (!pairs.length) return null;
  const items = components.map((c) => {
    const names = Object.keys(c.props ?? {}).map(bare);
    const off = pairs.filter((p) => p.components.includes(c.name));
    if (!off.length && !pairs.some((p) => names.includes(p.word))) return null;
    // With one pair the words are the same on every component: said once, above them.
    return { component: c.name, value: pairs.length === 1 ? '' : off.map((p) => `${p.prop}, where the tokens say ${p.word}`).join(' · '), fits: !off.length };
  }).filter(Boolean);
  return { pairs, items, aliases };
}
