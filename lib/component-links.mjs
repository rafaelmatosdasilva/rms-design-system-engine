// component-links.mjs - how the components hang together: what each is built from, what uses it, how far a change
// to it reaches, and what goes round in a loop. Worked out from links already read, never from a name or a guess.
//
// A link says where it was read (in), and a pair may be linked in more than one place:
//   code    its own code places it (built-from.mjs); times: how many tags its own file writes, where that is the whole
//           of it: a component handed on as a value, or placed by a piece of its own, has no count
//   drawn   its drawn markup holds it (a component of CSS classes, with no file)
//   figma   Figma nests it
//   slot    Figma puts it in a slot by default (an instance swap's own value)
// only: 'figma' | 'code' says the other side was read and does not have it, neither directly nor through what it holds.
//
//   componentLinks(names, { builtFrom, composition, slots, inFigma, places }) → { <name>: {
//     builtFrom: [{ name, in, times?, only? }], usedBy: [the same, from the other end],
//     reach: { components, steps: [[names one step away], [two], …], products, productsThrough, prototypes, templates,
//              notRead? },
//     loop?: { in: 'code' | 'figma', path: [name, …, name] }, unused?: true | 'not known' } }
//   linksView(links, more)       → the same as a page keeps it: each link once, from the one that holds, and what it says
//                                  it is used in; the page walks them, so the way up and the reach are not written twice
//   productsIn(usage)           → the products whose code uses a component, of its usage on the page
//   productsAgain(view, components)   the page's links with the products as they were just counted again
//   slotDefaults(props, names)   → { <name>: [the components its slots hold by default] }
//   templatesOf(templates)       → { <name>: [the templates that place it] }
//   slimReach(reach)             → the same without the names of its steps, or null when nothing is reached
//   reachWords(reach)            → "3 components (2 directly), Shop"
//
// notRead: how many components outside the reach could not be read whole, so the reach may be longer.
// unused: nothing read uses it. 'not known' when something that could use it was not read, or a use was not followed.
//
// Pure: no file is read here, no dependency.

const isIcon = (n) => /^icon[-/ ]/i.test(n);
const sorted = (l) => [...l].sort((a, b) => a.localeCompare(b));

// Everything a start leads to, by how many steps away: [[one step], [two], …]. What it leads back to is never itself.
function stepsFrom(start, next) {
  const seen = new Set([start]), steps = [];
  for (let at = [start]; at.length;) {
    const then = [];
    for (const n of at) for (const m of next(n)) if (!seen.has(m)) { seen.add(m); then.push(m); }
    if (then.length) steps.push(sorted(then));
    at = then;
  }
  return steps;
}
// The shortest way round from a component back to itself, or null.
function wayRound(start, next) {
  const from = new Map();
  for (let at = [start]; at.length;) {
    const then = [];
    for (const n of at) for (const m of next(n)) {
      if (m === start) { const path = [start]; for (let p = n; p !== start; p = from.get(p)) path.unshift(p); return [start, ...path]; }
      if (!from.has(m)) { from.set(m, n); then.push(m); }
    }
    at = then;
  }
  return null;
}

// builtFrom: built-from.mjs builtFromAll · composition: Figma's nesting ({ parent: [child] }; a component it does not
// list was not read, or nests nothing) · slots: slotDefaults · inFigma: the components Figma has (a set or a list)
// places: { <name>: { products: [name], prototypes: [name], templates: [name], elsewhere, notFollowed } }: the direct
// uses outside the components; elsewhere: something else uses it (a screen in Figma, a page of the project's own)
// accepted: the differences the team accepted, as 'Parent/Child' (ds-config.json knownCompositionExceptions).
// filesNotRead: whether a file that could use a component was left unread.
export function componentLinks(names, { builtFrom = {}, composition = {}, slots = {}, inFigma = [], places = {}, filesNotRead = false, accepted = [] } = {}) {
  const known = new Set(names), figma = new Set(inFigma), links = new Map(names.map((n) => [n, new Map()]));
  const kids = (o, n) => (Array.isArray(o?.[n]) ? [...new Set(o[n])].filter((c) => c !== n && known.has(c) && !isIcon(c)) : []);
  const put = (parent, child, where, times) => {
    const l = links.get(parent).get(child) ?? { in: [] };
    if (!l.in.includes(where)) l.in.push(where);
    if (times) l.times = times;
    links.get(parent).set(child, l);
  };
  const code = new Map(names.map((n) => [n, builtFrom?.[n]?.from === 'figma' ? [] : (builtFrom?.[n]?.uses ?? []).filter((c) => c !== n && known.has(c))]));
  // Figma lists everything inside a component, what its parts hold too. One that another of its parts holds is that
  // part's: it is a link of this one only where its code says so as well.
  const inFigmaOf = new Map(names.map((n) => [n, kids(composition, n)]));
  const figmaSteps = (n) => new Set(stepsFrom(n, (x) => [...inFigmaOf.get(x), ...kids(slots, x)]).flat());
  const figmaHolds = (n, c) => inFigmaOf.get(n).includes(c) || kids(slots, n).includes(c);
  const within = (n, c) => inFigmaOf.get(n).some((k) => k !== c && figmaHolds(k, c) && !figmaHolds(c, k));
  for (const n of names) {
    for (const c of code.get(n)) put(n, c, builtFrom[n].from === 'drawn' ? 'drawn' : 'code', builtFrom[n].times?.[c]);
    for (const c of inFigmaOf.get(n)) if (code.get(n).includes(c) || !within(n, c)) put(n, c, 'figma');
    for (const c of kids(slots, n)) put(n, c, 'slot');
  }
  // What one side has and the other, read whole, does not: neither itself nor through what it holds.
  const codeSteps = (n) => new Set(stepsFrom(n, (x) => code.get(x)).flat());
  const codeRead = (n) => !!builtFrom?.[n] && builtFrom[n].from === 'code' && !builtFrom[n].unread;
  for (const n of names) {
    const held = codeRead(n) ? codeSteps(n) : null, nested = Array.isArray(composition?.[n]) ? figmaSteps(n) : null;
    const wholeBelow = held && [...held].every(codeRead);
    for (const [c, l] of links.get(n)) {
      if (accepted.includes(`${n}/${c}`)) continue;
      const said = l.in.includes('figma'), written = l.in.includes('code');
      if (said && !written && wholeBelow && !held.has(c) && builtFrom?.[c] && builtFrom[c].from !== 'figma') l.only = 'figma';
      else if (written && !said && !l.in.includes('slot') && nested && figma.has(n) && figma.has(c) && !nested.has(c)) l.only = 'code';
    }
  }

  const up = new Map(names.map((n) => [n, []]));
  for (const [n, l] of links) for (const c of l.keys()) up.get(c).push(n);
  const inside = (kinds) => (n) => [...links.get(n)].filter(([, l]) => l.in.some((k) => kinds.includes(k))).map(([c]) => c);
  // Not read whole: its code says so, nothing read it, or only Figma has it and no nesting was read there.
  const noNesting = !Object.keys(composition ?? {}).some((k) => !k.startsWith('_'));
  const halfRead = names.filter((n) => !builtFrom?.[n] || builtFrom[n].unread || (builtFrom[n].from === 'figma' && noNesting)), out = {};
  const at = (n, what) => places?.[n]?.[what] ?? [];
  for (const n of names) {
    const say = (c, l) => ({ name: c, in: l.in, ...(l.times ? { times: l.times } : {}), ...(l.only ? { only: l.only } : {}) });
    const steps = stepsFrom(n, (x) => up.get(x)), through = steps.flat();
    const all = (what) => sorted(new Set([n, ...through].flatMap((x) => at(x, what))));
    const products = sorted(new Set(at(n, 'products'))), notRead = halfRead.filter((x) => x !== n && !through.includes(x)).length;
    const one = out[n] = {
      builtFrom: sorted(links.get(n).keys()).map((c) => say(c, links.get(n).get(c))),
      usedBy: sorted(up.get(n)).map((p) => say(p, links.get(p).get(n))),
      reach: { components: through.length, steps, products, productsThrough: all('products').filter((p) => !products.includes(p)), prototypes: all('prototypes'), templates: all('templates'), ...(notRead ? { notRead } : {}) },
    };
    const round = [['code', ['code', 'drawn']], ['figma', ['figma', 'slot']]].map(([where, kinds]) => [where, wayRound(n, inside(kinds))]).find(([, p]) => p);
    if (round) one.loop = { in: round[0], path: round[1] };
    if (!through.length && !['products', 'prototypes', 'templates'].some((w) => at(n, w).length) && !places?.[n]?.elsewhere)
      one.unused = notRead || filesNotRead || places?.[n]?.notFollowed ? 'not known' : true;
  }
  return out;
}

// What the control center keeps of them. more: { <name>: { products: [{ name, key, places? }], prototypes: [name],
// templates: [name], beside: [name], unread: 'why' } }.
export function linksView(links, more = {}) {
  return Object.fromEntries(Object.entries(links).map(([n, l]) => {
    const m = more[n] ?? {}, known = (m.beside ?? []).filter((c) => links[c] && !l.builtFrom.some((x) => x.name === c)), named = (v) => (v?.length ? v.map((x) => (typeof x === 'string' ? { name: x } : x)) : null);
    return [n, Object.fromEntries(Object.entries({
      from: l.builtFrom.length ? l.builtFrom : null, products: named(m.products), prototypes: named(m.prototypes), templates: named(m.templates),
      beside: known.length ? known : null, loop: l.loop, unused: l.unused, notRead: l.reach.notRead, unread: m.unread,
    }).filter(([, v]) => v != null))];
  }));
}

// The products whose code uses it: never one that only draws it in Figma, built its own, copied it or could not be read.
export const productsIn = (usage) => (usage ?? []).filter((u) => u?.name && !u.figmaOnly && !u.codeUnread && !u.ownInstead && !u.copied)
  .map((u) => ({ name: u.name, key: u.key, ...(u.places ? { places: u.places } : {}) }));
// The Products page alone made again (products-page.mjs): the links stand, the products are the new count's.
export function productsAgain(view, components = []) {
  for (const c of components) {
    const l = view?.[c.name], products = productsIn(c.usage); if (!l) continue;
    if (products.length) { l.products = products; delete l.unused; } else if (l.products) { delete l.products; l.unused ??= 'not known'; }
  }
  return view;
}

// The components each one's slots hold by default: an instance swap's own value in Figma. A variant is its component's.
export function slotDefaults(props = {}, names = []) {
  const known = new Set(names), out = {};
  for (const n of names) {
    const held = Object.values(props?.[n]?.properties ?? {}).filter((d) => d?.type === 'INSTANCE_SWAP' && d.defaultName).map((d) => d.defaultName).filter((c) => c !== n && known.has(c));
    if (held.length) out[n] = [...new Set(held)];
  }
  return out;
}

// templates: template-composition.mjs templatesSnapshot(…).templates.
export function templatesOf(templates = {}) {
  const out = {};
  for (const [key, t] of Object.entries(templates ?? {})) for (const c of new Set(t?.components ?? [])) (out[c] ??= []).push(t.name ?? key);
  return out;
}

// The reach without the names of its steps: what a record or a change keeps. null when nothing read is reached.
export function slimReach(r) {
  if (!r || !(r.components || r.products?.length || r.productsThrough?.length || r.prototypes?.length || r.templates?.length)) return null;
  const { steps, ...own } = r;
  return { ...Object.fromEntries(Object.entries(own).filter(([, v]) => !Array.isArray(v) || v.length)), direct: steps?.[0]?.length ?? 0 };
}

// The reach in a few words, the same wherever it is said. '' when nothing read is reached.
export function reachWords(r) {
  if (!r) return '';
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`, direct = r.direct ?? r.steps?.[0]?.length ?? 0;
  const products = (r.products?.length ?? 0) + (r.productsThrough?.length ?? 0);
  return [
    r.components ? `${n(r.components, 'component', 'components')}${direct < r.components ? ` (${direct} directly)` : ''}` : null,
    products ? n(products, 'product', 'products') : null,
    r.prototypes?.length ? n(r.prototypes.length, 'prototype', 'prototypes') : null,
    r.templates?.length ? n(r.templates.length, 'template', 'templates') : null,
  ].filter(Boolean).join(', ');
}
