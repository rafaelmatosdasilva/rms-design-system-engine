// playground-check.mjs - the Playground held to what its controls offer.
//
// A component's Playground has a control for each of its props (Figma's, and what only its code's API takes) and draws
// it from the cases its own build drew (c.renders: each case's props and markup). A reviewer trusts what a control
// shows, so four things are checked when the page is built, read from the controls and the cases alone, the same
// answer every time:
//
//   prop-no-control    a prop Figma or the code gives the component that has no control here and no reason why not
//                      (playground-controls.mjs gives each one or the other)
//   option-not-drawn   an option of a control its build drew other options of, never this one: choosing it shows
//                      the drawing it was on before, as if it did nothing (the build could not draw it)
//   default-not-option a control that opens on a value that is none of its own options
//   same-drawing       two options of one control whose cases, each with every other prop as in the first case, are
//                      the same markup: the code does nothing with what Figma says changes it
//
// A choice only the code offers (closeOnSelect, an old spelling kept beside the new) promises no look of its own, so
// one that draws the same at rest is no fault: it is counted, with its names, and never listed as one (atRest).
//
// A text field is no option list, and a control drawn only beside another prop (onlyWith) is left alone: its cases
// are drawn with that prop on, so they are not each other's to compare.
//
// The two that compare drawings need a build that drew the cases. A component drawn from its own markup and CSS has
// none, so it is read on the page itself, each option set in Chrome (playground-drawn.mjs), and the build says how many
// components each check read, never leaving one out in silence.
//
//   playgroundFindings(components, { defsOf }) → [{ kind, component, control, why }]
//   playgroundRead(components, { defsOf })     → { findings, read: { … how many components each check read } }
//   playgroundLines(findings or what was read) → the lines the build prints
import { noteFired } from './check-fires.mjs';
import { propsAnswered } from './playground-controls.mjs';
import { withoutMadeIds } from './component-harness.mjs';

const valuesOf = (k) => (k.type === 'BOOLEAN' ? ['false', 'true'] : k.type === 'VARIANT' ? (k.options ?? []).map((o) => String(o?.label ?? o)) : []);
const defaultOf = (k) => String(k.type === 'BOOLEAN' ? !!k.default : k.default ?? '');
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

// The values Figma gives a choice, in its own words and in the code's (its Code Connect file says which is which), or
// null where Figma lists none.
function figmaValues(c, k, defs) {
  const clean = (n) => String(n).replace(/#[\d:]+$/, '').trim(), def = Object.entries(defs ?? {}).find(([n]) => clean(n) === k.label)?.[1];
  if (k.type !== 'VARIANT' || !k.fromCode || !def?.variantOptions?.length) return null;
  const cc = (c.codeConnect?.props ?? []).find((p) => p.figma === k.label && p.values && p.role === 'value');
  return new Set(def.variantOptions.flatMap((o) => [o, cc?.values[o]]).filter((o) => o != null).map(squash));
}

export function playgroundFindings(components = [], { defsOf = () => ({}), atRest = [] } = {}) {
  const out = [];
  for (const c of components) {
    const renders = c?.renders ?? [], controls = c?.controls ?? [];
    for (const p of propsAnswered(c, { defs: defsOf(c.name) })) if (!p.control && !p.why) out.push({ kind: 'prop-no-control', component: c.name, control: p.label, why: `${p.side === 'Figma' ? 'Figma has this prop' : 'the code takes this prop'}, and the Playground has no control for it and does not say why` });
    for (const k of controls) {
      const values = valuesOf(k);
      if (!values.length) continue;
      const say = (kind, why) => out.push({ kind, component: c.name, control: k.label, why });
      if (k.type === 'VARIANT' && k.default != null && !values.includes(defaultOf(k))) say('default-not-option', `opens on ${defaultOf(k)}, which is none of its options (${values.join(', ')})`);
      if (!renders.length || k.onlyWith?.length) continue;
      // The value a case has for this control: its own, else the control's default (the case drawn as it opens).
      const at = (r) => (k.label in (r.props ?? {}) ? String(r.props[k.label]) : defaultOf(k));
      // Only a control its build drew cases for: one it never drew is set on the drawing another way (its class).
      if (!renders.some((r) => k.label in (r.props ?? {}))) continue;
      // An option and a drawing's value are one when they differ only in case or marks: Figma's Quiet is the code's quiet.
      const drawn = new Set(renders.map((r) => squash(at(r))));
      const missing = values.filter((v) => !drawn.has(squash(v)));
      if (missing.length) say('option-not-drawn', `its build drew ${values.filter((v) => drawn.has(squash(v))).join(', ') || 'no option'} and never ${missing.join(', ')}: choosing ${missing.length === 1 ? 'it' : 'one'} shows the drawing before, as if it did nothing`);
      // Each value's own case: that value, every other prop as in the first case.
      const base = renders[0];
      const own = (v) => renders.find((r) => squash(at(r, k)) === squash(v) && Object.keys({ ...base.props, ...r.props }).every((x) => x === k.label || squash(x) === squash(k.label) || String(r.props?.[x]) === String(base.props?.[x])));
      const byMarkup = new Map();
      for (const v of values) { const r = own(v); if (r?.markup) { const m = withoutMadeIds(r.markup); byMarkup.set(m, [...(byMarkup.get(m) ?? []), v]); } }
      const theirs = figmaValues(c, k, defsOf(c.name)), codes = k.fromCode && !k.inFigma && !k.showsPart;
      for (const same of byMarkup.values()) {
        if (same.length < 2) continue;
        // Of a choice Figma has, only the values Figma has: top-start is the code's own second name for its top-left.
        const said = codes ? [] : theirs ? same.filter((v) => theirs.has(squash(v))) : same;
        if (said.length > 1) say('same-drawing', `${said.join(' and ')} draw the same markup at rest: the code does nothing with this choice, or only beside another one`);
        else atRest.push({ component: c.name, control: k.label, values: same });
      }
    }
  }
  return noteFired('playground-check.mjs', out);
}

// What was read, and how much of the library each check reached.
export function playgroundRead(components = [], { defsOf = () => ({}) } = {}) {
  const atRest = [], findings = playgroundFindings(components, { defsOf, atRest });
  let props = 0, controls = 0, reasons = 0;
  for (const c of components) for (const p of propsAnswered(c, { defs: defsOf(c.name) })) { props++; if (p.control) controls++; else if (p.why) reasons++; }
  const choice = components.filter((c) => (c.controls ?? []).some((k) => valuesOf(k).length));
  const drawn = choice.filter((c) => c.renders?.length), pairs = components.filter((c) => c.pairsOf);
  return { findings, read: { atRest, components: components.length, props, controls, reasons, withOptions: choice.length, drawn: drawn.length,
    pairs: pairs.reduce((n, c) => n + (c.pairs?.length ?? 0), 0), pairsOf: pairs.reduce((n, c) => n + c.pairsOf, 0), pairsIn: pairs.length } };
}

const s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function playgroundLines(what = []) {
  const findings = Array.isArray(what) ? what : what.findings, read = Array.isArray(what) ? null : what.read;
  const lines = [];
  if (read?.components) {
    lines.push(`   Playground: ${s1(read.props, 'prop')} of ${s1(read.components, 'component')} read, ${read.controls} with a control and ${read.reasons} saying why not.`);
    if (read.withOptions) lines.push(`   Playground: the options of ${read.drawn} of ${s1(read.withOptions, 'component')} held to what their own build drew.${read.drawn < read.withOptions ? ` The other ${read.withOptions - read.drawn} ${read.withOptions - read.drawn === 1 ? 'is' : 'are'} read on the page itself, each option set in Chrome.` : ''}`);
    if (read.pairsOf) lines.push(`   Playground: ${read.pairs} of ${s1(read.pairsOf, 'pair')} of options drawn together by the component itself, in ${s1(read.pairsIn, 'component')}.${read.pairs < read.pairsOf ? ` The other ${read.pairsOf - read.pairs} ${read.pairsOf - read.pairs === 1 ? 'is' : 'are'} put together from each option's own drawing, and the page says so there.` : ''}`);
  }
  if (read?.atRest?.length) lines.push(`   Playground: ${s1(new Set(read.atRest.map((x) => `${x.component} ${x.control}`)).size, 'choice')} of the code's own ${read.atRest.length === 1 ? 'draws' : 'draw'} the same at rest, no fault (what they change shows in use or beside another prop): ${[...new Set(read.atRest.map((x) => x.control))].slice(0, 12).join(' · ')}${new Set(read.atRest.map((x) => x.control)).size > 12 ? ' · …' : ''}.`);
  if (!findings.length) return lines;
  return [...lines, `⚠️  The Playground has ${s1(findings.length, 'fault')} of its own:`,
    ...findings.map((f) => `   ${f.component} · ${f.control}: ${f.why}.`)];
}
