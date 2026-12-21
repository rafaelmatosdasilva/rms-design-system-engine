// variant-axes.mjs - what each variant axis asks, and how many variants a component's axes make.
//
// An axis is one question a person answers when they place a component: which size, which state, how loud, which tone.
// One whose options answer two (Type: Primary, Secondary, Small, Disabled) cannot be set to both a size and a state,
// so a missing combination is drawn again as a new option, and the code reads one prop for two ideas. And every axis
// multiplies the variants by its options: three sizes, four states, four kinds and two tones are 96 variants to draw
// and keep alike, where an axis that only shows a part could be a boolean and one that only changes colour a mode.
// Each is held against what the system's own components do, as every grammar rule is: never a count imposed.
// An axis that asks two questions is said with the options each question takes and the variants a split would make,
// every combination among them drawable. A component with many variants is said with where the count comes from and
// what would carry each choice instead: a boolean for a part shown or hidden, a variable mode for tones, an instance
// swap property for an axis whose variants differ only in which component one layer is, and the nested component's own
// property for one whose variants differ only in what a nested component is set to. Those last two are read from the
// variants' layer trees, so they are said only where every pair of variants the axis tells apart shows it.
//
//   variantAxisRules({ props, skeleton }) → [{ id, area, says, detail, items: [{ component, value, fits, prop? }] }]
//     props: figma-component-props.snapshot.json (each VARIANT property's variantOptions)
//     skeleton: figma-skeleton.snapshot.json (each component's variants, counted where it was captured)
//   questionsOf(options) → { size: [...], state: [...], ... }, the options each question's words name
//   carrierOf(skeleton entry, axis) → { by: 'swap' | 'nested', layer } | null, what the axis changes, when it is only that
//
// Pure: nothing is read or written here.

const clean = (k) => String(k).replace(/#[^#]*$/, '');
const TIMES = 3;     // a typical component's count, three times over, is many
const FLOOR = 24;    // a few axes of a few options each are never many: below this no component is held to the rest

// The questions an option's words answer. A word two questions share (default, error, success, neutral, text, link, filled) is
// left out: it answers neither for certain, so an axis is never said to ask two questions on its account.
const QUESTIONS = {
  size: /^(xxs|2xs|xs|s|sm|small|m|md|medium|l|lg|large|xl|xxl|2xl|3xl|mini|tiny|compact|dense|comfortable|spacious|huge)$/,
  state: /^(rest|idle|enabled|hover|hovered|press|pressed|active|focus|focused|focusvisible|disabled|selected|checked|unchecked|indeterminate|loading|dragged|dragging|visited|readonly)$/,
  style: /^(primary|secondary|tertiary|ghost|outline|outlined|solid|subtle|soft|tonal|elevated|plain|quiet|loud|minimal)$/,
  tone: /^(danger|destructive|critical|positive|negative|caution|info|informative|brand|accent)$/,
  // How many a person can pick, what the item shows, and which way it runs: a list row's Type of Single, Multiple and
  // Avatar asks the first two at once, so a multiple-choice row with an avatar cannot be placed.
  selection: /^(single|multiple|multi|singleselect|multiselect|singlechoice|multichoice|multiplechoice)$/,
  content: /^(icon|icononly|avatar|image|thumbnail|illustration|picture|logo|emoji|flag)$/,
  orientation: /^(horizontal|vertical)$/,
};
const LABEL = { size: 'sizes', state: 'states', style: 'styles', tone: 'tones', selection: 'selections', content: 'contents', orientation: 'orientations' };
const norm = (o) => String(o).toLowerCase().replace(/[\s_-]+/g, '');

export function questionsOf(options = []) {
  const out = {};
  for (const o of options) for (const [q, re] of Object.entries(QUESTIONS)) if (re.test(norm(o))) (out[q] ??= []).push(o);
  return out;
}

const axesOfVariant = (vn) => Object.fromEntries(String(vn).split(/,\s*/).map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]));
// An axis's name as a count of its options: three sizes, two media.
const plural = (a) => { const w = String(a).toLowerCase(); return /(s|ia|ta)$/.test(w) ? w : w + 's'; };
const ofName = (l) => (typeof l?.of === 'string' ? l.of : l?.of?.name) ?? null;

// A variant's layer tree with what one choice of a nested component sets taken out: which component an instance is
// (and the name it takes from it), and what its own properties are set to. Two variants alike but for those draw the
// same frame around another nested choice.
const bare = (t, drop) => {
  if (!t || typeof t !== 'object') return t;
  const { c, ...rest } = t;
  if (t.t === 'INSTANCE') { if (drop.has('of')) { delete rest.of; delete rest.n; } if (drop.has('with')) delete rest.with; }
  return { ...rest, ...(c ? { c: c.map((x) => bare(x, drop)) } : {}) };
};
// Where two trees differ: the path of each instance layer that differs in what key reads of it, or nothing when the
// trees match. A layer that takes its component's name (Check, then Star) is the same layer, found by its place.
const instanceDiff = (A, B, key) => {
  const out = [];
  const walk = (a, b, at) => {
    if (a?.t === 'INSTANCE' && b?.t === 'INSTANCE' && JSON.stringify(key(a)) !== JSON.stringify(key(b))) out.push([at, a, b]);
    (a?.c ?? []).forEach((x, i) => walk(x, b?.c?.[i], `${at}.${i}`));
  };
  walk(A, B, '');
  return out;
};
// What a person calls that layer: its name when every variant gives it one, else the folder its components share
// (icon/check and icon/star are the icon), else a nested component.
const layerName = (found) => {
  const ns = new Set(found.flatMap(([, a, b]) => [a.n, b.n]));
  if (ns.size === 1 && [...ns][0]) return [...ns][0];
  const folders = new Set(found.flatMap(([, a, b]) => [a, b].map((l) => (ofName(l) ?? '').split('/').slice(0, -1).join('/'))));
  return folders.size === 1 && [...folders][0] ? `the ${[...folders][0]}` : 'a nested component';
};

export function carrierOf(entry, axis) {
  const vs = (entry?.variants ?? []).map(([vn, i]) => [vn, axesOfVariant(vn), entry.trees?.[i]]);
  // What each variant binds and how it looks (opacity, border) sit beside the trees: a pair that differs there changes
  // more than a nested choice.
  const beside = (vn) => JSON.stringify([entry.binds?.[vn] ?? {}, entry.looks?.[vn] ?? {}]);
  const pairs = [];
  for (const [av, aa, A] of vs) for (const [bv, ba, B] of vs) {
    if (av === bv || aa[axis] === undefined || aa[axis] === ba[axis] || !Object.keys(aa).every((k) => k === axis || aa[k] === ba[k])) continue;
    if (!A || !B || beside(av) !== beside(bv)) return null;
    pairs.push([A, B]);
  }
  if (!pairs.length) return null;
  for (const [by, field] of [['swap', 'of'], ['nested', 'with']]) {
    const drop = new Set([field]);
    if (!pairs.every(([A, B]) => JSON.stringify(bare(A, drop)) === JSON.stringify(bare(B, drop)))) continue;
    const key = field === 'of' ? ofName : (l) => l.with ?? {};
    const found = pairs.map(([A, B]) => instanceDiff(A, B, key));
    // Every pair differs, and in one layer: a choice spread over several layers is no single property's to carry.
    if (!found.every((f) => f.length === 1) || new Set(found.map((f) => f[0][0])).size !== 1) continue;
    return { by, layer: layerName(found.flat()) };
  }
  return null;
}

export function variantAxisRules({ props = {}, skeleton = {} } = {}) {
  const names = Object.keys(props ?? {}).filter((n) => !n.startsWith('_') && props[n]?.properties).sort();
  const axesOf = (n) => Object.entries(props[n].properties).filter(([, d]) => d?.type === 'VARIANT' && (d.variantOptions ?? []).length).map(([k, d]) => [clean(k), d.variantOptions]);
  const rules = [];

  // What a component with too many variants has, and the way down: an axis of two options that only shows or hides a
  // part becomes a yes/no property, and an axis of tones a variable mode; neither multiplies the variants then.
  const ONOFF = /^(yes|no|true|false|on|off|with|without|show|hide|shown|hidden|none)$/i;
  const fewerOf = (n, axes, count) => {
    const has = `currently has ${count} variants (${axes.map(([a, o]) => `${o.length} ${plural(a)}`).join(' × ')})`;
    const out = axes.map(([a, o]) => {
      if (o.length === 2 && (o.some((x) => ONOFF.test(x)) || /^(has|show|with)/i.test(a))) return [a, 'a boolean property'];
      if (Object.keys(questionsOf(o)).join() === 'tone') return [a, 'a variable mode'];
      const c = carrierOf(skeleton?.[n], a);
      return c ? [a, c.by === 'swap' ? `an instance swap property on ${c.layer}` : `${c.layer}'s own property, shown in the panel`] : null;
    }).filter(Boolean);
    if (!out.length) return `The ${n} component ${has}. Removing the options it does not need, or splitting it into smaller components, reduces them.`;
    const left = axes.filter(([a]) => !out.some(([b]) => b === a)).reduce((k, [, o]) => k * o.length, 1);
    return `The ${n} component ${has}. By turning ${out.map(([a, as]) => `${a} into ${as}`).join(' and ')}, we can reduce these to ${left} variants.`;
  };

  // One question an axis: every option it holds that a question's words name is named by the same question. Split, each
  // question is an axis of its own, and one that held a single option (Disabled) is a choice of two, with it or without.
  const items = names.flatMap((n) => { const axes = axesOf(n); return axes.map(([axis, options]) => {
    const asked = questionsOf(options);
    if (!Object.keys(asked).length) return null;   // no option names a question: nothing to say either way
    const two = Object.keys(asked).length > 1;
    if (!two) return { component: n, prop: axis, value: '', fits: true };
    const cap = (q) => q.charAt(0).toUpperCase() + q.slice(1);
    const split = [...Object.entries(asked).map(([q, o]) => [Math.max(o.length, 2), LABEL[q]]), ...axes.filter(([a]) => a !== axis).map(([a, o]) => [o.length, plural(a)])];
    const total = split.reduce((k, [c]) => k * c, 1);
    const now = (skeleton?.[n]?.variants ?? []).length || axes.reduce((k, [, o]) => k * o.length, 1);
    return { component: n, prop: axis, value: `${axis} (${options.join(', ')}) becomes ${Object.entries(asked).map(([q, o]) => `${cap(q)} (${o.join(', ')})`).join(' and ')}. Split, it would have ${total} variants (${split.map(([c, w]) => `${c} ${w}`).join(' × ')}), every combination among them, where it has ${now} now`, fits: false };
  }).filter(Boolean); });
  rules.push({ id: 'axis-one-question', area: 'architecture', says: 'One kind of option per variant property', items,
    detail: 'A property that mixes a style with a state (Primary, Secondary, Disabled) cannot make a disabled Secondary, and the code gets one prop for two ideas.' });

  // Few variants: no more than three times what a typical component here has (the median), and never held below
  // FLOOR. The count is what Figma holds where it was captured, else what the axes multiply to.
  const counted = names.map((n) => {
    const axes = axesOf(n);
    if (!axes.length) return null;
    const drawn = (skeleton?.[n]?.variants ?? []).length;
    return { n, axes, count: drawn || axes.reduce((k, [, o]) => k * o.length, 1) };
  }).filter(Boolean);
  if (counted.length) {
    const sorted = counted.map((c) => c.count).sort((a, b) => a - b);
    const typical = sorted[Math.floor((sorted.length - 1) / 2)];
    const limit = Math.max(typical * TIMES, FLOOR);
    rules.push({ id: 'variants-few', area: 'architecture', says: `At most ${limit} variants per component`, items: counted.map(({ n, axes, count }) => ({ component: n,
      value: count > limit ? fewerOf(n, axes, count) : '', fits: count <= limit })),
      detail: `Most components here have ${typical} variants. Properties should control optional elements, variable modes colour changes, and an instance swap property which component a nested layer is.` });
  }
  return rules;
}
