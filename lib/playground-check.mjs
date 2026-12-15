// playground-check.mjs - the Playground held to what its controls offer.
//
// A component's Playground has a control for each of its props (Figma's, and what only its code's API takes) and draws
// it from the cases its own build drew (c.renders: each case's props and markup). A reviewer trusts what a control
// shows, so three things are checked when the page is built, read from the controls and the cases alone, the same
// answer every time:
//
//   option-not-drawn   an option of a control its build drew other options of, never this one: choosing it shows
//                      the drawing it was on before, as if it did nothing (the build could not draw it)
//   default-not-option a control that opens on a value that is none of its own options
//   same-drawing       two options of one control whose cases, each with every other prop as in the first case, are
//                      the same markup: the code does nothing with what Figma says changes it
//
// A text field is no option list, and a control drawn only beside another prop (onlyWith) is left alone: its cases
// are drawn with that prop on, so they are not each other's to compare.
//
//   playgroundFindings(components) → [{ kind, component, control, why }]
//   playgroundLines(findings)      → the lines the build prints
import { noteFired } from './check-fires.mjs';

const valuesOf = (k) => (k.type === 'BOOLEAN' ? ['false', 'true'] : k.type === 'VARIANT' ? (k.options ?? []).map((o) => String(o?.label ?? o)) : []);
const defaultOf = (k) => String(k.type === 'BOOLEAN' ? !!k.default : k.default ?? '');
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

export function playgroundFindings(components = []) {
  const out = [];
  for (const c of components) {
    const renders = c?.renders ?? [], controls = c?.controls ?? [];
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
      for (const v of values) { const r = own(v); if (r?.markup) byMarkup.set(r.markup, [...(byMarkup.get(r.markup) ?? []), v]); }
      for (const same of byMarkup.values()) if (same.length > 1) say('same-drawing', `${same.join(' and ')} draw the same markup: the code does nothing with this choice`);
    }
  }
  return noteFired('playground-check.mjs', out);
}

export function playgroundLines(findings = []) {
  if (!findings.length) return [];
  return [`⚠️  The Playground offers ${findings.length} choice${findings.length === 1 ? '' : 's'} it cannot show as it says:`,
    ...findings.map((f) => `   ${f.component} · ${f.control}: ${f.why}.`)];
}
