// variant-axes.mjs - what each variant axis asks, and how many variants a component's axes make.
//
// An axis is one question a person answers when they place a component: which size, which state, how loud, which tone.
// One whose options answer two (Type: Primary, Secondary, Small, Disabled) cannot be set to both a size and a state,
// so a missing combination is drawn again as a new option, and the code reads one prop for two ideas. And every axis
// multiplies the variants by its options: three sizes, four states, four kinds and two tones are 96 variants to draw
// and keep alike, where an axis that only shows a part could be a boolean and one that only changes colour a mode.
// Each is held against what the system's own components do, as every grammar rule is: never a count imposed.
//
//   variantAxisRules({ props, skeleton }) → [{ id, area, says, detail, items: [{ component, value, fits, prop? }] }]
//     props: figma-component-props.snapshot.json (each VARIANT property's variantOptions)
//     skeleton: figma-skeleton.snapshot.json (each component's variants, counted where it was captured)
//   questionsOf(options) → { size: [...], state: [...], ... }, the options each question's words name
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
};
const norm = (o) => String(o).toLowerCase().replace(/[\s_-]+/g, '');

export function questionsOf(options = []) {
  const out = {};
  for (const o of options) for (const [q, re] of Object.entries(QUESTIONS)) if (re.test(norm(o))) (out[q] ??= []).push(o);
  return out;
}

export function variantAxisRules({ props = {}, skeleton = {} } = {}) {
  const names = Object.keys(props ?? {}).filter((n) => !n.startsWith('_') && props[n]?.properties).sort();
  const axesOf = (n) => Object.entries(props[n].properties).filter(([, d]) => d?.type === 'VARIANT' && (d.variantOptions ?? []).length).map(([k, d]) => [clean(k), d.variantOptions]);
  const rules = [];

  // What a component with too many variants has, and the way down: an axis of two options that only shows or hides a
  // part becomes a yes/no property, and an axis of tones a variable mode; neither multiplies the variants then.
  const ONOFF = /^(yes|no|true|false|on|off|with|without|show|hide|shown|hidden|none)$/i;
  const fewerOf = (n, axes, count) => {
    const plural = (a) => { const w = a.toLowerCase(); return /s$/.test(w) ? w : w + 's'; };
    const has = `currently has ${count} variants (${axes.map(([a, o]) => `${o.length} ${plural(a)}`).join(' × ')})`;
    const out = axes.map(([a, o]) => o.length === 2 && (o.some((x) => ONOFF.test(x)) || /^(has|show|with)/i.test(a)) ? [a, 'a boolean property']
      : Object.keys(questionsOf(o)).join() === 'tone' ? [a, 'a variable mode'] : null).filter(Boolean);
    if (!out.length) return `The ${n} component ${has}. Removing the options it does not need, or splitting it into smaller components, reduces them.`;
    const left = axes.filter(([a]) => !out.some(([b]) => b === a)).reduce((k, [, o]) => k * o.length, 1);
    return `The ${n} component ${has}. By turning ${out.map(([a, as]) => `${a} into ${as}`).join(' and ')}, we can reduce these to ${left} variants.`;
  };

  // One question an axis: every option it holds that a question's words name is named by the same question.
  const items = names.flatMap((n) => axesOf(n).map(([axis, options]) => {
    const asked = questionsOf(options);
    if (!Object.keys(asked).length) return null;   // no option names a question: nothing to say either way
    const two = Object.keys(asked).length > 1;
    const cap = (q) => q.charAt(0).toUpperCase() + q.slice(1);
    return { component: n, prop: axis, value: two ? `${axis} (${options.join(', ')}) becomes ${Object.entries(asked).map(([q, o]) => `${cap(q)} (${o.join(', ')})`).join(' and ')}` : '', fits: !two };
  }).filter(Boolean));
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
      detail: `Most components here have ${typical} variants. Properties should control optional elements, while variable modes should handle colour changes.` });
  }
  return rules;
}
