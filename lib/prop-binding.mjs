// prop-binding.mjs - which code prop (or slot) a Figma component property is, decided one way for every reader: the
// prop check (Gate 14) and the contract both ask here, so they never give two answers.
//
//   bindingSources({ codeConnect, aliases, authored }) → the names recorded for each Figma property, by who recorded them
//   bindFigmaProp(fp, def, ctx) → { code, as: 'prop'|'slot'|'defaultSlot'|'slotShown', source, exactName, key? } or null (key:
//                                 the key of an object prop it fills, as Code Connect writes :opts="{ caption: … }";
//                                 slotShown: a Figma on/off that shows a slot, which the code shows when it is filled)
//   valuesOf(fp, codeConnectProps) → every attribute or key the Code Connect file fills with the property's value
//   invertsValue(fp, code, ctx) → true when a true/false binding writes the opposite value (show ↔ hide)
//   readingsOf(fp, codeConnectProps) → what the project's Code Connect file does with the property beyond its value:
//                                      [{ code, role: 'condition', slot?, negated?, equals? }] (slot: it decides whether
//                                      that slot is filled)
//   suggestionFor(fp, unusedCodeProps, { def, codeProps, component }) → the one code prop it may be under another name
//   otherEnd(fp, code, figmaDefault, codeDefault, { component }) → true when the two defaults are opposite sides of two
//                                 different things (Position left, labelPosition right): one drawing, said from each end
//   besideFor(fp, def, parts, { component }) → { component, prop }: the part beside it whose code has it
//   connectSlotsOf(codeConnectProps) → { figmaProp: slot }: the slots the Code Connect file writes a value into
//
// The order, strongest first: a binding the project wrote for the component (contract.authored.json bindings), a
// documented alias (ds-config.json componentPropAliases), the project's own Code Connect file, then the same name (letter
// case and separators aside). A name that only contains the other is never a binding: it is a suggestion, and the
// property stays unmapped until someone records it.
import { counterpart } from './prop-vocabulary.mjs';

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

// { figmaProp: { name, source } }: later sources win, as the prop check always read them.
export function bindingSources({ codeConnect = null, aliases = null, authored = null } = {}) {
  const out = {};
  for (const [source, map] of [['codeConnect', codeConnect], ['alias', aliases], ['authored', authored]]) {
    for (const [fp, name] of Object.entries(map ?? {})) if (typeof name === 'string' && name) out[fp] = { name, source };
  }
  return out;
}

// ctx: { codeProps: { name: {…} } (the code's API props), slots: { named: [], default: bool }, recorded (bindingSources),
//        authoredSlots: { figmaProp: true | 'slotName' }, figmaSlots: [the component's Figma SLOT properties],
//        connectSlots: { figmaProp: 'slotName' | 'default' } (connectSlotsOf: the slots its Code Connect file fills) }
// The word a slot is named for, without "slot" and without a family before it: slotBody and sheet-body are body.
const slotWord = (n) => norm(String(n).replace(/slot/ig, ' ').split(/[-_\s]+|(?=[A-Z])/).filter(Boolean).pop() ?? '');
export function bindFigmaProp(fp, def, { codeProps = {}, slots = { named: [], default: false }, recorded = {}, authoredSlots = {}, figmaSlots = [], connectSlots = {} } = {}) {
  const names = Object.keys(codeProps);
  const byNorm = new Map(names.map((p) => [norm(p), p]));
  const rec = recorded[fp];
  const slotByNorm = new Map((slots.named ?? []).map((n) => [norm(n), n]));
  // The project's Code Connect file writes its value between the component's tags, into a slot the code has: that slot,
  // unless a binding written by hand or a documented alias says otherwise.
  const cs = connectSlots[fp];
  if (cs && authoredSlots[fp] == null && !(rec && rec.source !== 'codeConnect') && ['TEXT', 'INSTANCE_SWAP', 'SLOT'].includes(def?.type)) {
    if (cs === 'default' && slots.default) return { code: 'default', as: 'defaultSlot', source: 'codeConnect', exactName: true };
    if (cs !== 'default' && slotByNorm.has(norm(cs))) return { code: slotByNorm.get(norm(cs)), as: 'slot', source: 'codeConnect', exactName: true };
  }
  // A recorded key of an object prop (Code Connect writing :opts="{ caption: … }"): that prop, at that key.
  const keyed = rec && rec.name.includes('.') && names.includes(rec.name.split('.')[0]) ? { code: rec.name.split('.')[0], as: 'prop', source: rec.source, exactName: true, key: rec.name.split('.').slice(1).join('.') } : null;
  // An instance swap may be a prop or a slot: its own name first, then a recorded one, then a slot.
  if (def?.type === 'INSTANCE_SWAP') {
    if (byNorm.has(norm(fp))) { const p = byNorm.get(norm(fp)); return { code: p, as: 'prop', source: 'name', exactName: p === fp }; }
    if (rec && byNorm.has(norm(rec.name))) return { code: byNorm.get(norm(rec.name)), as: 'prop', source: rec.source, exactName: true };
    if (keyed) return keyed;
    if (slotByNorm.has(norm(fp))) { const s = slotByNorm.get(norm(fp)); return { code: s, as: 'slot', source: 'name', exactName: s === fp }; }
    if (slots.default) return { code: 'default', as: 'defaultSlot', source: 'name', exactName: true };
    const sb = authoredSlots[fp];
    if (typeof sb === 'string' && slotByNorm.has(norm(sb))) return { code: slotByNorm.get(norm(sb)), as: 'slot', source: 'authored', exactName: true };
    return null;
  }
  // A Figma slot (a place for other components): the code's slot of its name, of the same word (slotBody is
  // sheet-body), recorded for it, or the only one each side has.
  const named = slots.named ?? [];
  const slotFor = (p) => {
    // A slot is written in the markup's case (tail-slot for tailSlot): the same letters are the same name.
    if (slotByNorm.has(norm(p))) return { code: slotByNorm.get(norm(p)), as: 'slot', source: 'name', exactName: true };
    const sb = authoredSlots[p];
    if (typeof sb === 'string' && slotByNorm.has(norm(sb))) return { code: slotByNorm.get(norm(sb)), as: 'slot', source: 'authored', exactName: true };
    const same = named.filter((n) => slotWord(n) && slotWord(n) === slotWord(p));
    if (same.length === 1) return { code: same[0], as: 'slot', source: 'word', exactName: true };
    // The only slot on each side, named otherwise: paired, and said as a name the two sides write differently.
    if (figmaSlots.length === 1 && named.length === 1) return { code: named[0], as: 'slot', source: 'only', exactName: false };
    if (figmaSlots.length === 1 && !named.length && slots.default) return { code: 'default', as: 'defaultSlot', source: 'only', exactName: true };
    return null;
  };
  // A slot the code fills through a prop (bars, items) is that prop: read below, as any other property.
  if (def?.type === 'SLOT') { const sb = slotFor(fp); if (sb) return sb; }
  // An on/off that shows the slot (showBody beside slotBody): the code shows it when it is filled.
  const shows = def?.type === 'BOOLEAN' && !byNorm.has(norm(fp)) && !rec && /^show(.+)$/i.exec(fp);
  if (shows && figmaSlots.length) {
    const target = figmaSlots.find((f) => norm(shows[1]) === 'slot' || slotWord(f) === slotWord(shows[1]) || norm(f) === norm(shows[1]));
    const b = target ? slotFor(target) : null;
    if (b) return { ...b, as: 'slotShown', source: 'slot' };
  }
  // A recorded name, as written, is the agreed one: read before the letter-case comparison.
  if (rec && names.includes(rec.name)) return { code: rec.name, as: 'prop', source: rec.source, exactName: true };
  if (keyed) return keyed;
  if (byNorm.has(norm(fp))) { const p = byNorm.get(norm(fp)); return { code: p, as: 'prop', source: 'name', exactName: p === fp }; }
  if (rec && byNorm.has(norm(rec.name))) return { code: byNorm.get(norm(rec.name)), as: 'prop', source: rec.source, exactName: true };
  return null;
}

// Words that say how a value is held, or that it is a text: never what it is about.
const HOW = new Set(['text', 'message', 'msg', 'is', 'has', 'show', 'render', 'default', 'initial', 'item', 'value', 'the']);
// One idea said in several words, by teams that name things apart: each word stands for the idea beside it.
const IDEA = Object.fromEntries(Object.entries({
  wrong: 'error invalid', caution: 'warning warn caution', help: 'helper help hint supporting', named: 'label title heading legend',
  place: 'position placement align alignment', how: 'style kind variant appearance look', open: 'open expanded visible opened',
  picked: 'selected checked toggled picked', off: 'disabled inactive', many: 'count counter', words: 'content body children',
}).flatMap(([idea, words]) => words.split(' ').map((w) => [w, idea])));
const wordsOf = (s) => String(s).split('#')[0].replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
// What a name is about: its words, those of the component itself and those that only say how it is held left out.
const about = (s, own) => {
  const w = wordsOf(s), left = w.filter((x) => !HOW.has(x) && !own.has(x));
  return [...new Set((left.length ? left : w).map((x) => IDEA[x] ?? x))].sort().join(' ');
};
// Whether one code prop could hold what a Figma property gives: an on or off is no text, a text is no on or off, and a
// list of options shares at least half of its options with the code's own list. What the code does not say is let by.
// A function (an event, one that draws or gives props) and what React keeps on a component hold no design property.
const TEXTUAL = /(text|label|title|heading|description|message)$/i, NOT_DESIGN = /^(on|get|render|set)[A-Z]|^(aria|data)-|^(propTypes|displayName|defaultProps)$/;
function couldHold(def, d, code = '') {
  if (NOT_DESIGN.test(code)) return false;
  if (!def || !d) return true;
  const type = typeOf(d), bool = /^bool/.test(type) || /^(true|false)$/.test(String(d.default ?? ''));
  if (def.type === 'TEXT') return !bool;
  if (onOff(def)) return bool || (!type && !TEXTUAL.test(code) && !/items?$/i.test(code));
  if (def.type === 'VARIANT' && Array.isArray(d.options) && d.options.length && Array.isArray(def.variantOptions)) {
    const has = (o) => d.options.some((c) => norm(c) === norm(o)) || counterpart(o, d.options.map(String)) != null;
    return def.variantOptions.filter(has).length * 2 >= def.variantOptions.length;
  }
  return !(def.type === 'VARIANT' && bool);
}

// The side a word names: along the line, or across it. What each side is the opposite of is the same word's other sign.
const SIDE = { left: ['x', -1], start: ['x', -1], leading: ['x', -1], right: ['x', 1], end: ['x', 1], trailing: ['x', 1], top: ['y', -1], above: ['y', -1], bottom: ['y', 1], below: ['y', 1] };
// Two properties that each say where something stands, of two different things: Figma's Position puts the control on the
// left, and the code's labelPosition puts its label on the right. Opposite defaults then draw the same, so they are no
// difference, only something to look at. The same thing on both sides (Label position, labelPosition) is never let by.
export function otherEnd(fp, code, figmaDefault, codeDefault, { component = '' } = {}) {
  const own = new Set(wordsOf(component)), a = about(fp, own).split(' '), b = about(code, own).split(' ');
  if (!a.includes('place') || !b.includes('place') || a.join(' ') === b.join(' ')) return false;
  const side = (v) => SIDE[norm(v ?? '')] ?? null, f = side(figmaDefault), c = side(codeDefault);
  return !!f && !!c && f[0] === c[0] && f[1] !== c[1];
}

// A suggestion for an unmapped property: the unused code prop whose name contains its name or is contained in it, else the
// one that is about the same thing in other words (Figma's "Error text", the code's invalidText), when only one is.
// def and codeProps: what each side declares, so a text is never offered an on or off. component: its own name, whose
// words say nothing in a prop's (a dialog's dialogTitle is its title).
export function suggestionFor(fp, unusedCodeProps = [], { def = null, codeProps = {}, component = '' } = {}) {
  const fn = norm(fp);
  if (fn.length < 3) return null;
  // An on or off that shows a message is not the state that calls for it (Error message, invalid).
  if (onOff(def) && /\b(text|message)\b/i.test(String(fp))) return null;
  const fits = unusedCodeProps.filter((p) => couldHold(def, codeProps[p], p));
  // One name held in the other, and most of it: page in "Total pages" says nothing.
  const near = fits.find((p) => { const cn = norm(p); return Math.min(cn.length, fn.length) >= 3 && Math.min(cn.length, fn.length) * 2 >= Math.max(cn.length, fn.length) && (cn.includes(fn) || fn.includes(cn)); });
  if (near) return near;
  return sameIdea(fp, fits, component);
}

// The one prop about the same thing in other words. Of a pair that differs only in how it starts (selectedItem,
// initialSelectedItem), the one it is set by.
function sameIdea(fp, fits, component = '') {
  const own = new Set(wordsOf(component)), want = about(fp, own);
  const same = fits.filter((p) => about(p, own) === want), set = same.filter((p) => !/^(initial|default)[A-Z]/.test(p));
  return same.length === 1 ? same[0] : set.length === 1 ? set[0] : null;
}

// A property the component's own code lacks and a part it is used with has: { component, prop }, or null. parts: the
// components beside it ([{ name, props, named }], component-api.mjs partsOf). Told to the person, never taken as the pairing.
export function besideFor(fp, def, parts = [], { component = '' } = {}) {
  for (const exact of [true, false]) for (const part of parts) {
    if (!exact && !part.named) continue;   // one that only shares its folder: the same name, never a guess
    const fits = Object.keys(part.props ?? {}).filter((p) => couldHold(def, part.props[p], p) && (part.named || def?.type !== 'VARIANT' || onOff(def) || part.props[p].options?.length));
    const prop = exact ? fits.find((p) => norm(p) === norm(fp)) : onOff(def) && /\b(text|message)\b/i.test(String(fp)) ? null : sameIdea(fp, fits, `${component} ${part.name}`);
    if (prop) return { component: part.name, prop };
  }
  return null;
}

// Every attribute (or key of one) the Code Connect file fills with a property's value, in the order it writes them.
export function valuesOf(fp, codeConnectProps = []) {
  return [...new Set((codeConnectProps ?? []).filter((p) => p.figma === fp && p.role === 'value' && p.code && !p.event && !p.slot).map((p) => p.code))];
}

// What the Code Connect file does with a property besides filling its value: the attributes it decides are written.
export function readingsOf(fp, codeConnectProps = []) {
  return (codeConnectProps ?? []).filter((p) => p.figma === fp && p.role === 'condition' && p.code && !p.event)
    .map((p) => ({ code: p.code, role: 'condition', ...(p.slot ? { slot: true } : {}), ...(p.negated ? { negated: true } : {}), ...(p.equals != null ? { equals: p.equals } : {}), ...(p.unclear ? { unclear: true } : {}) }));
}

// The slots the Code Connect file writes a property's value into, as content between the component's tags:
// { figmaProp: slot name ('default' for its default slot) }, the first one each property fills.
export function connectSlotsOf(codeConnectProps = []) {
  const out = {};
  for (const p of codeConnectProps ?? []) if (p.role === 'value' && p.slot && p.code && !(p.figma in out)) out[p.figma] = p.code;
  return out;
}

// Whether a true/false binding writes the opposite of the Figma value (Figma "Show close" on is the code's hideClose
// false). The project's own word decides first (negated on its contract.authored.json binding), then its Code Connect file
// (hideClose={!showClose}), then the two names when they say opposite things (show/has/with ↔ hide/no/without).
const ON = /^(show|has|with|enable|enabled|display|visible)(?=[^a-z]|$)/, OFF = /^(hide|hidden|no|without|disable|disabled|not)(?=[^a-z]|$)/;
const head = (s) => String(s).split('#')[0].trim().replace(/^./, (c) => c.toLowerCase());
export function invertsValue(fp, code, { codeConnectProps = [], authored = null } = {}) {
  if (typeof authored?.negated === 'boolean') return authored.negated;
  if ((codeConnectProps ?? []).some((p) => p.figma === fp && p.code === code && p.role === 'value' && p.negated)) return true;
  const f = head(fp), c = head(code);
  return (ON.test(f) && OFF.test(c)) || (OFF.test(f) && ON.test(c));
}
export const flipBoolean = (v) => (/^true$/i.test(String(v)) ? 'false' : /^false$/i.test(String(v)) ? 'true' : v);

// The naming conventions a design system keeps between its Figma file and its code, taken only where the types agree, so
// a near name is never guessed (tileCaptionContent is never caption):
//   value      Figma xContent (text or swap)  ↔ code x (a string)            labelContent → label
//   condition  Figma showX (on/off)           ↔ code x (not on/off)         showLabel decides whether label is written
//   value      Figma x (on/off)               ↔ code isX or xs (on/off)     interactive → isInteractive, showLabel → showLabels
//   value      Figma x (variant)              ↔ the one code prop ending in X with exactly x's options   size → buttonSize
// codeProps: { name: { type, options } }. codeConnectProps: the component's Code Connect readings, when it has a file: a
// showX is never said to decide an x that file writes whatever showX is. → { code, role, source: 'convention' } or null.
const typeOf = (d) => String(d?.type ?? '').toLowerCase();
const onOff = (def) => def?.type === 'BOOLEAN' || (def?.type === 'VARIANT' && (def.variantOptions ?? []).length === 2 && def.variantOptions.every((o) => /^(true|false)$/i.test(String(o))));
export function conventionFor(fp, def, codeProps = {}, { codeConnectProps = [] } = {}) {
  const name = String(fp).split('#')[0].trim();
  const byNorm = new Map(Object.keys(codeProps).map((p) => [norm(p), p]));
  const stringy = (p) => /string/.test(typeOf(codeProps[p])) || !typeOf(codeProps[p]);
  if (def?.type === 'TEXT' || def?.type === 'INSTANCE_SWAP') {
    const base = name.replace(/\s*content$/i, '');
    const p = base !== name && base ? byNorm.get(norm(base)) : null;
    if (p && stringy(p)) return { code: p, role: 'value', source: 'convention' };
    return null;
  }
  if (onOff(def)) {
    const shown = /^show\s*(.+)$/i.exec(name)?.[1];
    const p = shown ? byNorm.get(norm(shown)) : null;
    const writtenAlways = (c) => (codeConnectProps ?? []).some((x) => x.role === 'value' && x.code === c) && !(codeConnectProps ?? []).some((x) => x.role === 'condition' && x.code === c);
    if (p && !/boolean/.test(typeOf(codeProps[p])) && !writtenAlways(p)) return { code: p, role: 'condition', source: 'convention' };
    for (const alt of [`is${name}`, `${name}s`]) {
      const q = byNorm.get(norm(alt));
      if (q && /boolean/.test(typeOf(codeProps[q]))) return { code: q, role: 'value', source: 'convention' };
    }
    return null;
  }
  if (def?.type === 'VARIANT' && (def.variantOptions ?? []).length > 1) {
    const want = [...def.variantOptions].map(String).sort().join('|');
    const fits = Object.keys(codeProps).filter((p) => norm(p) !== norm(name) && norm(p).endsWith(norm(name)) && Array.isArray(codeProps[p]?.options) && [...codeProps[p].options].map(String).sort().join('|') === want);
    if (fits.length === 1) return { code: fits[0], role: 'value', source: 'convention' };
  }
  return null;
}
