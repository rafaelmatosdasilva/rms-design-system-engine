// figma-ops.mjs - a component built or changed in Figma the system's way: a few operations, checked against the system
// before anything is written, and the plugin script that makes exactly them.
//
// The engine never draws a component from memory. A new one starts as a copy of the component it is like (clone), or
// from nothing but auto layout (create); a change is only what it changes. Each step is one operation:
//   clone {from, name}                     a copy of an existing component, named anew (a new component starts here)
//   create {name, axes?, layout?, kind?}   a component (a set, when it has axes) with nothing inside but auto layout;
//                                          kind 'frame': a plain frame (a template, a pattern, a page or a flow), as:
//                                          which of them it is
//   rename {what: component|axis|option|property|layer, from, to, axis?}
//   addOption {axis, option, like}         a variant option, its variants copied from the option it is like
//   removeOption {axis, option}
//   addAxis {axis, options, default?}      a variant axis: every variant once per option
//   addProperty {name, kind: boolean|text|swap, default, layer}   a property and the layer it drives
//   removeProperty {name}
//   setDefault {property, value}
//   addLayer {parent, index?, layer: {type: instance|text|frame, name, of?, variant?, style?, text?, layout?, hidden?}}
//   removeLayer {layer}
//   bind {layer, field, variable, where?, node?}  a variable on a layer ('' is the component's own frame), in every
//                                          variant or those where says ({ size: 'l' }), or on the one node named
//                                          (its id, when two layers share a name); field: fill, stroke, gap, padding,
//                                          paddingX, paddingY, paddingTop…, radius, fontSize, strokeWeight, width, height
//   rebind {from, to}                      every binding of one variable moved to another
//   describe {text}                        its description in Figma
//   place {page?, section?}                where it sits
//   addVariable {name, like, alias? | value? | byMode?}   a foundation: a new variable in the collection of the one it
//                                          is like, of its type and scopes, pointing at one of the system's variables
//                                          (alias, or byMode: { mode → variable }), or holding a value only where the
//                                          one it is like holds one itself (a primitive)
// Layers are named by their path inside the component (Content/Label).
//
//   modelOf(name, captures) → the component as the capture read it: axes, options, variants, properties, layers (by key:
//     the node id when the capture has it, else the path), the variables bound on each layer and field (every variant's,
//     so a list), description, page, section
//   predict(model, ops, captures) → the model as it will be once the operations are made (null before a clone or create)
//   ground(ops, { captures, grammar, target }) → { ops, questions, named, held, breaking }: every variable, component
//     and layer an operation names is one the system has, or a question; a raw value (#ff0000, 16px) is a question,
//     never written; every new name is written the system's way (the construction grammar's rules); what adds to the
//     system (a new component, option, axis or property) is held for sign-off; what a product may lean on (a removal,
//     a rename) is breaking
//   opsScript(ops, { target, nodes, keys }) → the Figma plugin script that makes exactly them and returns what it changed;
//     keys ({ variable name → key }, from the Figma MCP's search_design_system) are a library's variables, imported by key.
//     Each write records what it replaces first, returned as `undo`, and the way back is written from it beside the
//     change (figma-undo.mjs). What Figma keeps no copy of once it is gone (a variant, a layer or a property removed)
//     is recorded as having no way back, never guessed at
//
// Pure: no file is read or written here.
import { fixOf, wordsOf } from './construction-grammar.mjs';
import { UNDO_PRELUDE } from './figma-undo.mjs';

export const OPS = ['addVariable', 'clone', 'create', 'rename', 'addOption', 'removeOption', 'addAxis', 'addProperty', 'removeProperty', 'setDefault', 'addLayer', 'removeLayer', 'bind', 'rebind', 'describe', 'place'];
const KIND = { boolean: 'BOOLEAN', text: 'TEXT', swap: 'INSTANCE_SWAP', 'instance swap': 'INSTANCE_SWAP', BOOLEAN: 'BOOLEAN', TEXT: 'TEXT', INSTANCE_SWAP: 'INSTANCE_SWAP' };
const KIND_ID = { BOOLEAN: 'boolean', TEXT: 'text', INSTANCE_SWAP: 'instance-swap', VARIANT: 'variant' };
// The capture's field for each binding (component-values.snapshot.json → hygiene.binds), in the words an operation uses.
const FIELD = { FRAME_FILL: 'fill', SHAPE_FILL: 'fill', TEXT_FILL: 'fill', FILL: 'fill', STROKE_COLOR: 'stroke', STROKE: 'stroke', GAP: 'gap', ITEM_SPACING: 'gap',
  PADDING: 'padding', PADDING_LEFT: 'paddingLeft', PADDING_RIGHT: 'paddingRight', PADDING_TOP: 'paddingTop', PADDING_BOTTOM: 'paddingBottom',
  CORNER_RADIUS: 'radius', TOP_LEFT_RADIUS: 'radius', TOP_RIGHT_RADIUS: 'radius', BOTTOM_LEFT_RADIUS: 'radius', BOTTOM_RIGHT_RADIUS: 'radius',
  FONT_SIZE: 'fontSize', STROKE_WEIGHT: 'strokeWeight', WIDTH: 'width', HEIGHT: 'height', OPACITY: 'opacity', COUNTER_AXIS_SPACING: 'counterAxisSpacing' };
export const FIELDS = ['fill', 'stroke', 'gap', 'counterAxisSpacing', 'padding', 'paddingX', 'paddingY', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'radius', 'fontSize', 'strokeWeight', 'width', 'height', 'opacity'];
const RAW = /^#[0-9a-f]{3,8}$|^rgba?\(|^-?\d+(\.\d+)?(px|rem|em|%)?$/i;
const clean = (k) => String(k).replace(/#[^#]*$/, '');
const copy = (x) => JSON.parse(JSON.stringify(x));
export const axesOfName = (v) => Object.fromEntries(String(v).split(',').map((x) => x.trim().split('=')).filter((x) => x.length === 2).map(([k, x]) => [k.trim(), x.trim()]));
const nameOfAxes = (a) => Object.entries(a).map(([k, v]) => `${k}=${v}`).join(', ');

// ── The component as the capture read it ──
export function modelOf(name, { props = {}, skeleton = {}, values = {}, varNames = {} } = {}) {
  const p = props[name], s = skeleton[name];
  if (!p && !s) return null;
  const axes = [], properties = [];
  for (const [key, d] of Object.entries(p?.properties ?? {})) {
    const n = clean(key);
    if (d.type === 'VARIANT') axes.push({ k: n, name: n, options: (d.variantOptions ?? []).map((o) => ({ k: o, name: o })), default: d.defaultValue ?? d.variantOptions?.[0] ?? null });
    else properties.push({ k: n, name: n, kind: d.type, default: typeof d.defaultValue === 'object' ? null : d.defaultValue ?? null, ...(d.preferredValues?.length ? { preferred: d.preferredValues.length } : {}) });
  }
  // Every layer any variant holds, by its path; an instance's own layers are its component's, never walked.
  const layers = {};
  const walk = (t, path) => {
    for (const c of t?.c ?? []) {
      const at = path ? `${path}/${c.n}` : c.n, k = c.id ?? at;
      layers[k] ??= { path: at, type: c.t, ...(c.of?.name ? { of: c.of.name } : {}), ...(c.wired ? { wired: { ...c.wired } } : {}), ...(c.styles?.text ? { style: c.styles.text } : {}), ...(c.hidden ? { hidden: true } : {}) };
      if (c.t !== 'INSTANCE') walk(c, at);
    }
  };
  for (const t of s?.trees ?? []) walk(t, '');
  const byPath = Object.fromEntries(Object.entries(layers).map(([k, l]) => [l.path, k]));
  // The variables bound on each layer: the values capture keeps, for each variable, the field and the layer's path,
  // headed by the component's name.
  const binds = {};
  for (const [id, where] of Object.entries(values[name]?.hygiene?.binds ?? {})) {
    const v = varNames[id]?.name ?? (typeof varNames[id] === 'string' ? varNames[id] : null);
    if (!v) continue;
    for (const [field, at] of Object.entries(where ?? {})) {
      const path = String(at).split('/').slice(1).join('/');
      const k = path ? byPath[path] ?? path : '';
      const b = (binds[`${k}|${FIELD[field] ?? field.toLowerCase()}`] ??= []);
      if (!b.includes(v)) { b.push(v); b.sort(); }
    }
  }
  const variants = (s?.variants ?? []).map(([vn]) => vn);
  return { name, nodeId: p?.nodeId ?? null, description: String(p?.description ?? ''), page: s?.page ?? null, section: s?.section ?? null,
    axes, properties, variants: variants.length ? variants : axes.length ? [] : [name], layers, binds, ...(s?.layout ? { layout: s.layout } : (s?.trees?.[0]?.layout ? { layout: s.trees[0].layout } : {})) };
}

// The key of a layer by its path, now.
const keyAt = (m, path) => (path === '' ? '' : Object.entries(m.layers).find(([, l]) => l.path === path)?.[0] ?? null);
const under = (path, p) => path === p || path.startsWith(p + '/');
const optionsOf = (m, axis) => m.axes.find((a) => a.name === axis)?.options ?? [];
// The axis and option a person means, as the component names them: "Size" is size, and "L", "large" or "lg" is l.
const SIZES = [['xxs', 'extra extra small', '2xs'], ['xs', 'extra small', 'x-small', 'xsmall'], ['s', 'small', 'sm'], ['m', 'medium', 'md', 'regular'], ['l', 'large', 'lg'], ['xl', 'extra large', 'x-large', 'xlarge'], ['xxl', 'extra extra large', '2xl']];
const sizeOf = (w) => SIZES.find((g) => g.includes(String(w).toLowerCase().replace(/[_]/g, ' ').trim()));
export const axisNamed = (m, w) => (m?.axes ?? []).find((a) => a.name === w)?.name ?? (m?.axes ?? []).find((a) => a.name.toLowerCase() === String(w ?? '').toLowerCase())?.name ?? null;
export function optionNamed(m, axis, w) {
  const opts = optionsOf(m, axis).map((o) => o.name), low = String(w ?? '').toLowerCase();
  return opts.find((o) => o === w) ?? opts.find((o) => o.toLowerCase() === low) ?? (sizeOf(w) ? opts.find((o) => sizeOf(o) === sizeOf(w)) : null) ?? null;
}

// ── The model once the operations are made ──
export function predict(model, ops = [], captures = {}) {
  let m = model ? copy(model) : null;
  for (const o of ops) {
    if (o.op === 'clone') { const from = modelOf(o.from, captures); m = from ? { ...copy(from), name: o.name, nodeId: null, from: o.from, description: '' } : null; continue; }
    if (o.op === 'create') {
      const axes = (o.axes ?? []).map((a) => ({ k: `new:${a.name}`, name: a.name, options: a.options.map((x) => ({ k: `new:${x}`, name: x })), default: a.default ?? a.options[0] }));
      const combos = axes.reduce((all, a) => all.flatMap((c) => a.options.map((x) => ({ ...c, [a.name]: x.name }))), [{}]);
      m = { name: o.name, nodeId: null, description: '', page: null, section: null, axes, properties: [], variants: axes.length ? combos.map(nameOfAxes) : [o.name], layers: {}, binds: {}, ...(o.kind === 'frame' ? { kind: 'frame' } : {}), ...(o.layout ? { layout: o.layout } : {}) };
      continue;
    }
    if (!m) continue;
    if (o.op === 'rename') {
      if (o.what === 'component') m.name = o.to;
      if (o.what === 'axis') { const a = m.axes.find((x) => x.name === o.from); if (a) a.name = o.to; m.variants = m.variants.map((v) => nameOfAxes(Object.fromEntries(Object.entries(axesOfName(v)).map(([k, x]) => [k === o.from ? o.to : k, x])))); }
      if (o.what === 'option') { const x = optionsOf(m, o.axis).find((y) => y.name === o.from); if (x) x.name = o.to; const a = m.axes.find((y) => y.name === o.axis); if (a?.default === o.from) a.default = o.to; m.variants = m.variants.map((v) => { const a2 = axesOfName(v); if (a2[o.axis] === o.from) a2[o.axis] = o.to; return nameOfAxes(a2); }); }
      if (o.what === 'property') { const p = m.properties.find((x) => x.name === o.from); if (p) p.name = o.to; for (const l of Object.values(m.layers)) for (const [f, v] of Object.entries(l.wired ?? {})) if (v === o.from) l.wired[f] = o.to; }
      if (o.what === 'layer') { const base = o.from.includes('/') ? o.from.slice(0, o.from.lastIndexOf('/') + 1) : ''; for (const l of Object.values(m.layers)) if (under(l.path, o.from)) l.path = base + o.to + l.path.slice(o.from.length); }
    }
    if (o.op === 'addOption') {
      const a = m.axes.find((x) => x.name === o.axis);
      if (a && !a.options.some((x) => x.name === o.option)) a.options.push({ k: `new:${o.option}`, name: o.option });
      m.variants.push(...m.variants.filter((v) => axesOfName(v)[o.axis] === o.like).map((v) => nameOfAxes({ ...axesOfName(v), [o.axis]: o.option })));
    }
    if (o.op === 'removeOption') { const a = m.axes.find((x) => x.name === o.axis); if (a) a.options = a.options.filter((x) => x.name !== o.option); m.variants = m.variants.filter((v) => axesOfName(v)[o.axis] !== o.option); }
    if (o.op === 'addAxis') {
      m.axes.push({ k: `new:${o.axis}`, name: o.axis, options: o.options.map((x) => ({ k: `new:${x}`, name: x })), default: o.default ?? o.options[0] });
      const first = o.default ?? o.options[0];
      m.variants = m.variants.flatMap((v) => [first, ...o.options.filter((x) => x !== first)].map((x) => nameOfAxes({ ...axesOfName(v), [o.axis]: x })));
    }
    if (o.op === 'addProperty') {
      const kind = KIND[o.kind] ?? o.kind;
      m.properties.push({ k: `new:${o.name}`, name: o.name, kind, default: o.default ?? null });
      const k = keyAt(m, o.layer ?? '');
      if (k != null && k !== '') { const l = m.layers[k]; l.wired = { ...(l.wired ?? {}), [{ BOOLEAN: 'visible', TEXT: 'characters', INSTANCE_SWAP: 'mainComponent' }[kind]]: o.name }; }
    }
    if (o.op === 'removeProperty') { m.properties = m.properties.filter((p) => p.name !== o.name); for (const l of Object.values(m.layers)) for (const [f, v] of Object.entries(l.wired ?? {})) if (v === o.name) delete l.wired[f]; }
    if (o.op === 'setDefault') { const p = m.properties.find((x) => x.name === o.property); if (p) p.default = o.value; }
    if (o.op === 'addLayer') {
      const L = o.layer ?? {}, path = o.parent ? `${o.parent}/${L.name}` : L.name;
      m.layers[`new:${path}`] = { path, type: { instance: 'INSTANCE', text: 'TEXT', frame: 'FRAME' }[L.type] ?? String(L.type ?? 'FRAME').toUpperCase(), ...(L.of ? { of: L.of } : {}), ...(L.style ? { style: L.style } : {}), ...(L.text != null ? { text: L.text } : {}), ...(L.layout ? { layout: L.layout } : {}), ...(L.hidden ? { hidden: true } : {}) };
    }
    if (o.op === 'removeLayer') {
      const gone = Object.entries(m.layers).filter(([, l]) => under(l.path, o.layer)).map(([k]) => k);
      for (const k of gone) delete m.layers[k];
      for (const b of Object.keys(m.binds)) if (gone.includes(b.split('|')[0])) delete m.binds[b];
    }
    if (o.op === 'bind') { const k = keyAt(m, o.layer ?? ''); if (k != null) { const key = `${k}|${o.field}`; m.binds[key] = o.where ? [...new Set([...(m.binds[key] ?? []), o.variable])].sort() : [o.variable]; } }
    if (o.op === 'rebind') for (const [b, v] of Object.entries(m.binds)) m.binds[b] = [...new Set(v.map((x) => (x === o.from ? o.to : x)))].sort();
    if (o.op === 'describe') m.description = o.text;
    if (o.op === 'place') { if (o.page) m.page = o.page; if (o.section) m.section = o.section; }
  }
  return m;
}

// ── A new name written the system's way ──
// The grammar's rules that hold (every component follows them, or the team or most do: rule or fix) for this kind of
// name; a rule still to decide is not imposed.
function systemName(kind, name, g, { axis = null, propKind = null } = {}) {
  const rules = (g?.figma?.rules ?? []).filter((r) => r.status === 'rule' || r.status === 'fix');
  const ids = kind === 'component' ? ['component-name-case'] : kind === 'layer' ? ['layer-name-case']
    : kind === 'option' ? [/^(true|false)$/i.test(name) ? 'variant-boolean-options' : 'variant-option-case']
      : kind === 'axis' ? ['variant-property-case'] : [`${KIND_ID[propKind] ?? 'boolean'}-property-case`, `${KIND_ID[propKind] ?? 'boolean'}-property-prefix`, `${KIND_ID[propKind] ?? 'boolean'}-property-suffix`];
  // A word in capitals (XL, CTA) is one word: written in lower case before a case is applied.
  const lowerCase = rules.some((r) => ids.includes(r.id) && /-case$/.test(r.id) && /in (camelCase|kebab-case|snake_case)/.test(r.says));
  let to = kind !== 'component' && lowerCase && /^[A-Z]{2,}\d*$/.test(name) ? name.toLowerCase() : name;
  for (const id of ids) {
    const r = rules.find((x) => x.id === id);
    if (!r) continue;
    const word = (r.says.match(/"(\w+)"/) ?? [])[1]?.toLowerCase();
    if (/-prefix$/.test(id) && wordsOf(to)[0] === word && wordsOf(to).length > 1) continue;
    if (/-suffix$/.test(id) && wordsOf(to).at(-1) === word && wordsOf(to).length > 1) continue;
    const f = fixOf(r, { value: kind === 'option' ? `${axis}=${to}` : to });
    if (f?.to && f.to !== to) to = f.to;
  }
  return to;
}

// ── Every operation checked against the system ──
// captures: { props, skeleton, values, varNames }; grammar: grammarOf(...); target: the component changed (null when one
// is built). → { ops, questions: [{ at, ask }], named: [{ from, to, why }], held: [{ what }], breaking: [{ what }] }
// A size scale's steps, smallest first: the rank of an option on one (xl is above l), or null when it names none.
const SCALE = ['xxxs', 'xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl'];
const SCALE_ALIAS = { sm: 's', small: 's', md: 'm', medium: 'm', lg: 'l', large: 'l', 'x-large': 'xl', 'extra-large': 'xl', 'x-small': 'xs', 'extra-small': 'xs', '2xl': 'xxl', '3xl': 'xxxl', '2xs': 'xxs', '3xs': 'xxxs' };
export const rankOf = (v) => { const k = String(v ?? '').toLowerCase().replace(/\s+/g, '-'); const i = SCALE.indexOf(SCALE_ALIAS[k] ?? k); return i < 0 ? null : i; };
// The part a boolean is named for: showBadge, hasIcon, withCount → badge, icon, count. A state (isActive) names none.
const stemW = (w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w);
export const partNamed = (name) => { const m = /^(show|has|with|hide|display)(?=[A-Z_-]|\s)/i.exec(String(name ?? '').trim()); return m ? wordsOf(String(name).slice(m[0].length)).filter((w) => w.length > 2).map(stemW) : []; };
const layerIs = (path, part) => { const w = wordsOf(String(path ?? '').split('/').pop()).map(stemW); return part.every((p) => w.includes(p)); };

export function ground(input = [], { captures = {}, grammar = null, target = null } = {}) {
  const { props = {}, varNames = {} } = captures;
  const variables = new Set(Object.values(varNames).map((v) => (typeof v === 'string' ? v : v?.name)).filter(Boolean));
  const components = new Set(Object.keys(props).filter((n) => !n.startsWith('_')));
  const questions = [], named = [], held = [], breaking = [], ops = [];
  let m = target ? modelOf(target, captures) : null;
  const ask = (at, text) => questions.push({ at, ask: text });
  const nameIt = (kind, name, opts) => { const to = systemName(kind, name, grammar, opts); if (to !== name) named.push({ from: name, to, why: `${kind === 'property' ? 'a property' : `a${/^[aeiou]/.test(kind) ? 'n' : ''} ${kind}`} is named the way the system names one` }); return to; };
  const near = (v) => { const w = wordsOf(String(v).replace(/\//g, ' ')); return [...variables].filter((x) => w.some((y) => y.length > 2 && x.toLowerCase().includes(y))).slice(0, 5); };
  const varOk = (at, v) => {
    if (RAW.test(String(v ?? '').trim())) { ask(at, `${v} is a value, not one of the system's variables: which variable is it?${near(v).length ? ` (${near(v).join(', ')}…)` : ''}`); return false; }
    if (!variables.has(v)) { ask(at, `The system has no variable ${v}: which one is it?${near(v).length ? ` Its nearest: ${near(v).join(', ')}.` : ''}`); return false; }
    return true;
  };
  const layerOk = (at, path, what = 'layer') => { if (path === '' || path == null) return true; if (m && keyAt(m, path) != null) return true; ask(at, `${m?.name ?? 'It'} has no ${what} ${path}${m ? `: its layers are ${Object.values(m.layers).map((l) => l.path).slice(0, 8).join(', ')}` : ''}.`); return false; };
  const existing = !!target;
  input.forEach((raw, at) => {
    const o = { ...raw };
    if (!OPS.includes(o.op)) { ask(at, `${o.op} is not an operation the engine makes (${OPS.join(', ')}).`); return; }
    if (o.op === 'addVariable') {
      // A foundation is the system's own variables: a new one sits beside the one it is like, and its value is one of
      // the system's, never one made up.
      if (!variables.has(o.like)) { ask(at, `The system has no variable ${o.like} to make ${o.name ?? 'it'} like.${near(o.like).length ? ` Its nearest: ${near(o.like).join(', ')}.` : ''}`); return; }
      if (!o.name) { ask(at, `What is the new variable called? It sits beside ${o.like}.`); return; }
      const dir = (v) => String(v).split('/').slice(0, -1).join('/');
      if (!o.name.includes('/') && dir(o.like)) o.name = `${dir(o.like)}/${o.name}`;
      if (variables.has(o.name)) { ask(at, `The system already has ${o.name}.`); return; }
      if (dir(o.name) !== dir(o.like)) named.push({ from: o.name, to: `${dir(o.like)}/${o.name.split('/').pop()}`, why: `a new variable sits in the group of the one it is like (${dir(o.like)})` }), o.name = `${dir(o.like)}/${o.name.split('/').pop()}`;
      const chain = captures.aliases?.[o.like] ?? [];
      const byMode = Object.entries(captures.aliasesByMode ?? {}).map(([mode, a]) => [mode, a?.[o.like]?.[0] ?? null]).filter(([, x]) => x);
      const differs = new Set(byMode.map(([, x]) => x)).size > 1;
      for (const v of [o.alias, ...Object.values(o.byMode ?? {})].filter(Boolean)) if (!variables.has(v)) { ask(at, `The system has no variable ${v} for ${o.name} to point at.${near(v).length ? ` Its nearest: ${near(v).join(', ')}.` : ''}`); return; }
      if (o.value != null && chain.length) { ask(at, `${o.name} would hold ${o.value}, a value, where ${o.like} points at ${chain[0]}: which of the system's variables does it point at?`); return; }
      if (o.alias && differs && !o.byMode) { ask(at, `${o.like} points at a different variable in each mode (${byMode.map(([m, x]) => `${m}: ${x}`).join(', ')}): which does ${o.name} point at in each?`); return; }
      if (o.alias == null && o.value == null && !o.byMode) { ask(at, chain.length ? `Which of the system's variables does ${o.name} point at? ${o.like} points at ${chain[0]}.` : `What value does ${o.name} hold? ${o.like} is a primitive that holds its own.`); return; }
      held.push({ what: `a new variable, ${o.name}, beside ${o.like}` });
    }
    if (o.op === 'clone') {
      if (!components.has(o.from)) { ask(at, `The system has no component ${o.from} to build it like.`); return; }
      if (!o.name) { ask(at, 'What is the new component called?'); return; }
      o.name = nameIt('component', o.name);
      if (components.has(o.name)) { ask(at, `The system already has ${o.name}: change that one (--figma-change), or give the new one another name.`); return; }
      held.push({ what: `a new component, ${o.name}, built like ${o.from}` });
    }
    if (o.op === 'create') {
      if (!o.name) { ask(at, 'What is the new component called?'); return; }
      o.name = nameIt('component', o.name);
      if (components.has(o.name)) { ask(at, `The system already has ${o.name}.`); return; }
      o.axes = (o.axes ?? []).map((a) => ({ ...a, name: nameIt('axis', a.name), options: (a.options ?? []).map((x) => nameIt('option', x, { axis: a.name })) }));
      if (o.kind === 'frame' && (o.axes ?? []).length) { ask(at, `${o.name} is a frame, which takes no variant axes: a component does.`); return; }
      held.push({ what: o.kind === 'frame' ? (o.as ? `a new ${o.as}, ${o.name}, made of the system's own components` : `a new frame, ${o.name}, drawn from the code with the system's own components`) : `a new component, ${o.name}, built from nothing (no component in the system is like it)` });
    }
    if (o.op === 'rename') {
      if (!['component', 'axis', 'option', 'property', 'layer'].includes(o.what)) { ask(at, `rename takes what: component, axis, option, property or layer (not ${o.what}).`); return; }
      if (m && o.what === 'axis') o.from = axisNamed(m, o.from) ?? o.from;
      if (m && o.what === 'option') { o.axis = axisNamed(m, o.axis) ?? o.axis; o.from = optionNamed(m, o.axis, o.from) ?? o.from; }
      if (o.what === 'axis' && m && !m.axes.some((a) => a.name === o.from)) { ask(at, `${m.name} has no variant axis ${o.from}.`); return; }
      if (o.what === 'option' && m && !optionsOf(m, o.axis).some((x) => x.name === o.from)) { ask(at, `${m.name}'s ${o.axis} has no option ${o.from}.`); return; }
      if (o.what === 'property' && m && !m.properties.some((p) => p.name === o.from)) { ask(at, `${m.name} has no property ${o.from}.`); return; }
      if (o.what === 'layer' && !layerOk(at, o.from)) return;
      const kind = m?.properties.find((p) => p.name === o.from)?.kind;
      const was = named.length;
      o.to = nameIt(o.what, o.what === 'layer' ? o.to.split('/').at(-1) : o.to, { axis: o.axis, propKind: kind });
      if (o.to === (o.what === 'layer' ? o.from.split('/').at(-1) : o.from)) { named.length = was; ask(at, `${raw.to} is not how this system names ${o.what === 'axis' ? 'a variant axis' : `a${/^[aeiou]/.test(o.what) ? 'n' : ''} ${o.what}`}: written its way it is ${o.to}, the name it already has. Nothing to rename; ask whether the system's rule should change instead (--query construction).`); return; }
      if (existing && o.what !== 'layer') breaking.push({ what: `the ${o.what} ${o.what === 'option' ? `${o.axis}=${o.from}` : o.from} renamed ${o.to}: an instance keeps working, but the code and every product that names it must follow` });
    }
    if (o.op === 'addOption') {
      if (m) { o.axis = axisNamed(m, o.axis) ?? o.axis; o.like = optionNamed(m, o.axis, o.like) ?? o.like; }
      if (m && optionNamed(m, o.axis, o.option)) { ask(at, `${m.name}'s ${o.axis} already has ${optionNamed(m, o.axis, o.option)}.`); return; }
      if (m && !m.axes.some((a) => a.name === o.axis)) { ask(at, `${m.name} has no variant axis ${o.axis}${m.axes.length ? ` (it has ${m.axes.map((a) => a.name).join(', ')})` : ''}.`); return; }
      if (m && !optionsOf(m, o.axis).some((x) => x.name === o.like)) { ask(at, `Which of ${m.name}'s ${o.axis} options is the new ${o.option} like (${optionsOf(m, o.axis).map((x) => x.name).join(', ')})? Its variants start as copies of that one's.`); return; }
      // A step on a scale (xl after l) copied from another step looks the same as it: what it changes is asked, unless
      // the operations that follow say it (a bind where it is that option).
      const ro = rankOf(o.option), rl = rankOf(o.like);
      if (ro != null && rl != null && ro !== rl && !input.slice(at + 1).some((x) => x && /^(bind|rebind)$/.test(x.op) && Object.entries(x.where ?? {}).some(([k, w]) => k.toLowerCase() === String(o.axis).toLowerCase() && String(w).toLowerCase() === String(o.option).toLowerCase()))) {
        ask(at, `${o.option} would be a copy of ${o.like} and look the same as it: what does ${o.option} change? Bind its sizes to the system's variables where ${o.axis}=${o.option} (its height, padding, text size), each a bind operation with where.`); return;
      }
      o.option = nameIt('option', o.option, { axis: o.axis });
      if (existing) held.push({ what: `a new option, ${o.axis}=${o.option}, on ${m?.name}` });
    }
    if (o.op === 'removeOption') {
      if (m) { o.axis = axisNamed(m, o.axis) ?? o.axis; o.option = optionNamed(m, o.axis, o.option) ?? o.option; }
      if (m && !optionsOf(m, o.axis).some((x) => x.name === o.option)) { ask(at, `${m.name}'s ${o.axis} has no option ${o.option}.`); return; }
      if (existing) breaking.push({ what: `the option ${o.axis}=${o.option} removed: every instance set to it, and every product that uses it, breaks` });
    }
    if (o.op === 'addAxis') {
      if (!(o.options ?? []).length) { ask(at, `Which options does ${o.axis} take?`); return; }
      o.axis = nameIt('axis', o.axis); o.options = o.options.map((x) => nameIt('option', x, { axis: o.axis }));
      if (existing) held.push({ what: `a new variant axis, ${o.axis} (${o.options.join(', ')}), on ${m?.name}` });
    }
    if (o.op === 'addProperty') {
      if (m?.kind === 'frame') { ask(at, `${m.name} is a frame, which takes no properties: ${o.name} is the component's it holds.`); return; }
      const kind = KIND[o.kind];
      if (!kind) { ask(at, `A property is a boolean, a text or a swap (not ${o.kind}).`); return; }
      if (!layerOk(at, o.layer ?? '')) return;
      if (!o.layer) { ask(at, `Which layer does ${o.name} drive? A property that drives no layer is a fault the system flags.`); return; }
      const field = { BOOLEAN: 'visible', TEXT: 'characters', INSTANCE_SWAP: 'mainComponent' }[kind], took = m && m.layers[keyAt(m, o.layer)]?.wired?.[field];
      if (took) { ask(at, `${o.layer} is already ${{ visible: 'shown or hidden', characters: 'written', mainComponent: 'swapped' }[field]} by ${took}: rename ${took} (a rename operation), or give ${o.name} another layer.`); return; }
      // A boolean named for a part (showBadge, hasIcon) shows or hides that part: put on a layer that is not it, it hides
      // something else. The part it names is proposed when the component has it, and asked for when it does not.
      const part = kind === 'BOOLEAN' ? partNamed(o.name) : [];
      if (part.length && !layerIs(o.layer, part)) {
        const hit = Object.values(m?.layers ?? {}).map((l) => l.path).find((p) => layerIs(p, part));
        ask(at, hit ? `${o.name} would show or hide ${o.layer}, which is not the ${part.join(' ')}: ${hit} is. Put ${o.name} on ${hit}, or say why it hides ${o.layer}.`
          : `${o.name} would show or hide ${o.layer}, and ${m?.name ?? 'the component'} has no ${part.join(' ')} for it to show: add one first (an addLayer, an instance of one of the system's components) and put ${o.name} on it, or say what it shows.`);
        return;
      }
      if (kind === 'INSTANCE_SWAP' && !components.has(o.default)) { ask(at, `Which of the system's components does ${o.name} show unless swapped? (the system has no ${o.default})`); return; }
      o.name = nameIt('property', o.name, { propKind: kind });
      if (existing) held.push({ what: `a new ${o.kind} property, ${o.name}, on ${m?.name}` });
    }
    if (o.op === 'removeProperty') {
      if (m && !m.properties.some((p) => p.name === o.name)) { ask(at, `${m.name} has no property ${o.name}.`); return; }
      if (existing) breaking.push({ what: `the property ${o.name} removed: every instance that sets it, and every product that uses it, breaks` });
    }
    if (o.op === 'setDefault' && m && !m.properties.some((p) => p.name === o.property)) { ask(at, `${m.name} has no property ${o.property}.`); return; }
    if (o.op === 'addLayer') {
      const L = o.layer ?? {};
      if (!layerOk(at, o.parent ?? '', 'parent layer')) return;
      if (!['instance', 'text', 'frame'].includes(L.type)) { ask(at, `A new layer is an instance of one of the system's components, a text or a frame (not ${L.type}): an icon or a shape is an instance of a component the system has.`); return; }
      if (L.type === 'instance' && !components.has(L.of)) { ask(at, `The system has no component ${L.of}: which of its components goes there?`); return; }
      if (L.type === 'text' && !L.style) { ask(at, `Which of the system's text styles does ${L.name ?? 'the text'} use? (every text layer uses one)`); return; }
      if (!L.name) { ask(at, 'What is the new layer called?'); return; }
      o.layer = { ...L, name: L.type === 'instance' && L.name === L.of ? L.name : nameIt('layer', L.name) };
      for (const k of ['fill', 'stroke', 'color', 'padding', 'gap', 'radius']) if (L[k] != null) { ask(at, `${L.name} sets ${k} to ${L[k]}: bind one of the system's variables instead (a bind operation).`); return; }
    }
    if (o.op === 'removeLayer') {
      if (!layerOk(at, o.layer)) return;
      if (existing) breaking.push({ what: `the layer ${o.layer} removed: a product that overrides it loses that` });
      // A property that drove only the layers removed would drive nothing, a fault the system flags: it goes too.
      const gone = Object.values(m?.layers ?? {}).filter((l) => under(l.path, o.layer)), kept = Object.values(m?.layers ?? {}).filter((l) => !under(l.path, o.layer));
      const drove = [...new Set(gone.flatMap((l) => Object.values(l.wired ?? {})))].filter((p) => !kept.some((l) => Object.values(l.wired ?? {}).includes(p)) && m.properties.some((x) => x.name === p));
      ops.push(o); m = predict(m, [o], captures);
      for (const name of drove) {
        const r = { op: 'removeProperty', name };
        if (existing) breaking.push({ what: `the property ${name} removed with the layer it drove: every instance that sets it, and every product that uses it, breaks` });
        ops.push(r); m = predict(m, [r], captures);
      }
      return;
    }
    if (o.op === 'bind') {
      if (!FIELDS.includes(o.field)) { ask(at, `bind takes a field: ${FIELDS.join(', ')} (not ${o.field}).`); return; }
      if (!layerOk(at, o.layer ?? '') || !varOk(at, o.variable)) return;
      if (o.where && m) o.where = Object.fromEntries(Object.entries(o.where).map(([k, x]) => { const a = axisNamed(m, k) ?? k; return [a, optionNamed(m, a, x) ?? x]; }));
      if (o.where && m) for (const [k, x] of Object.entries(o.where)) if (!optionsOf(m, k).some((y) => y.name === x)) { ask(at, `${m.name} has no variant ${k}=${x} to bind on.`); return; }
    }
    if (o.op === 'rebind') { if (!varOk(at, o.from) || !varOk(at, o.to)) return; }
    if (o.op === 'describe' && !String(o.text ?? '').trim()) { ask(at, 'What does its description say?'); return; }
    ops.push(o);
    m = predict(m, [o], captures);
  });
  return { ops, questions, named, held, breaking };
}

// ── The Figma plugin script ──
// target: the node id of the component changed (null when it is built); nodes: { component name → node id }, for the
// components it copies or nests.
// groups ([{ component, target, ops }]): several components changed in one run, each found by its node and its own
// operations made on it, for one yes (only bind and rebind: a clone or a create is one component's).
export function opsScript(ops = [], { target = null, nodes = {}, what = 'figma-build', keys = {}, groups = null } = {}) {
  if (groups) ops = groups.flatMap((g) => g.ops);
  return `// Written by rms-design-system-engine --${what}. Run it with the Figma MCP's use_figma only after the person said yes.
const ops = ${JSON.stringify(ops, null, 2)};
const nodes = ${JSON.stringify(nodes, null, 2)};
const changed = [], skipped = [], missing = [], faults = [];
${UNDO_PRELUDE}
const pageOf = async (n) => { let p = n; while (p && p.type !== 'PAGE') p = p.parent; if (p && p.loadAsync) await p.loadAsync(); return p; };
const nodeOf = async (name) => (nodes[name] ? await figma.getNodeByIdAsync(nodes[name]) : null);
const vars = await figma.variables.getLocalVariablesAsync();
// A library's variables by name, each with its key (the Figma MCP's search_design_system, --keys). A run through the
// MCP cannot list a library's variables (figma.teamLibrary answers with none there), so a key is how one is imported.
const keys = ${JSON.stringify(keys ?? {}, null, 2)};
// The file's own variables first, then a library's by its key, then the libraries this run can list (imported once).
let library = null;
const varOf = async (name) => {
  const own = vars.find((v) => v.name === name);
  if (own) return own;
  if (keys[name]) { try { return await figma.variables.importVariableByKeyAsync(keys[name]); } catch (e) { return undefined; } }
  if (!figma.teamLibrary) return undefined;
  try {
    if (!library) { library = []; for (const c of await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync()) library.push(...await figma.teamLibrary.getVariablesInLibraryCollectionAsync(c.key)); }
    const hit = library.find((v) => v.name === name);
    return hit ? await figma.variables.importVariableByKeyAsync(hit.key) : undefined;
  } catch (e) { return undefined; }
};
const textStyles = await figma.getLocalTextStylesAsync();
const variantsOf = (s) => (s.type === 'COMPONENT_SET' ? s.children.filter((c) => c.type === 'COMPONENT') : [s]);
const axesOf = (v) => Object.fromEntries(String(v.name).split(/,\\s*/).map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2));
const named = (a) => Object.entries(a).map(([k, v]) => k + '=' + v).join(', ');
const layerIn = (v, path) => { if (!path) return v; let n = v; for (const seg of path.split('/')) { n = (n.children || []).find((c) => c.name === seg); if (!n) return null; } return n; };
const keyOf = (s, name) => Object.keys(s.componentPropertyDefinitions || {}).find((k) => k.replace(/#[^#]*$/, '') === name);
const fonts = async (n) => { if (n.type !== 'TEXT') return; const f = n.fontName === figma.mixed ? n.getRangeAllFontNames(0, n.characters.length) : [n.fontName]; for (const x of f) await figma.loadFontAsync(x); };
const inside = (s) => [s, ...(s.findAll ? s.findAll((n) => { for (let p = n.parent; p && p !== s; p = p.parent) if (p.type === 'INSTANCE') return false; return true; }) : [])];
// New variants go in a row under the others, and the set grows to hold them. A set with auto layout places them
// itself; one of a fixed size on an axis grows on that axis to its padding, keeping how each axis is sized, so no
// variant is clipped.
const fit = (s) => {
  if (s.type !== 'COMPONENT_SET') return;
  const auto = s.layoutMode && s.layoutMode !== 'NONE';
  let w = 0, h = 0; for (const c of s.children) { w = Math.max(w, c.x + c.width); h = Math.max(h, c.y + c.height); }
  const W = Math.max(s.width, w + (auto ? s.paddingRight : 20)), H = Math.max(s.height, h + (auto ? s.paddingBottom : 20));
  if (W === s.width && H === s.height) return;
  U.resize(s);
  if (!auto) { s.resizeWithoutConstraints(W, H); return; }
  const modes = [s.primaryAxisSizingMode, s.counterAxisSizingMode];
  s.resize(W, H); s.primaryAxisSizingMode = modes[0]; s.counterAxisSizingMode = modes[1];
};
// A variant copied inside its set loses what its layers were wired to (Figma drops the property references on clone):
// each layer gets its source's back, by position.
const rewire = async (from, to) => { if (from.componentPropertyReferences && Object.keys(from.componentPropertyReferences).length && 'componentPropertyReferences' in to) { await fonts(to); try { to.componentPropertyReferences = { ...from.componentPropertyReferences }; } catch (e) { /* a reference Figma will not take here */ } } const a = from.children || [], b = to.children || []; if (from.type !== 'INSTANCE') for (let i = 0; i < Math.min(a.length, b.length); i++) await rewire(a[i], b[i]); };
const below = (s) => (s.type === 'COMPONENT_SET' ? Math.max(0, ...s.children.map((c) => c.y + c.height)) + 40 : 0);
const FIELDS = { gap: ['itemSpacing'], counterAxisSpacing: ['counterAxisSpacing'], padding: ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'], paddingX: ['paddingLeft', 'paddingRight'], paddingY: ['paddingTop', 'paddingBottom'], radius: ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'] };
const bindOne = async (l, field, v) => {
  if (field === 'fill' || field === 'stroke') {
    const k = field === 'fill' ? 'fills' : 'strokes';
    const ps = Array.isArray(l[k]) && l[k].length ? l[k] : [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
    U.paints(l, k);
    l[k] = ps.map((p, i) => (i === 0 && p.type === 'SOLID' ? figma.variables.setBoundVariableForPaint(p, 'color', v) : p));
    return;
  }
  await fonts(l);
  for (const f of FIELDS[field] || [field]) { U.boundVariable(l, f); l.setBoundVariable(f, v); }
};
let set = ${!groups && target ? `await figma.getNodeByIdAsync(${JSON.stringify(target)})` : 'null'};
if (set) await pageOf(set);
${!groups && target ? "if (!set) return { changed, skipped, faults, undo, missing: ['the component (node ' + " + JSON.stringify(target) + " + ') is not in this file'] };\n" : ''}${groups ? `const groups = ${JSON.stringify(groups.map((g) => ({ component: g.component, target: g.target, ops: g.ops })), null, 2)};
for (const g of groups) {
set = await figma.getNodeByIdAsync(g.target);
if (!set) { missing.push(g.component + ' (node ' + g.target + ') is not in this file'); continue; }
await pageOf(set);
for (const o of g.ops) {` : 'for (const o of ops) {'}
  try {
    if (o.op === 'clone') {
      const src = await nodeOf(o.from);
      if (!src) { missing.push(o.from); return { changed, skipped, missing, undo }; }
      await pageOf(src);
      set = src.clone();
      const parent = src.parent;
      parent.insertChild(parent.children.indexOf(src) + 1, set);
      set.name = o.name; set.description = ''; set.x = src.x; set.y = src.y + src.height + 80;
      U.made(set, o.name + ' (the copy of ' + o.from + ')');
      changed.push(o.name + ': built as a copy of ' + o.from);
    } else if (o.op === 'create') {
      const combos = (o.axes || []).reduce((all, a) => all.flatMap((c) => a.options.map((x) => ({ ...c, [a.name]: x }))), [{}]);
      const made = (o.axes || []).length ? combos : [null];
      const comps = made.map((a, i) => {
        const c = o.kind === 'frame' ? figma.createFrame() : figma.createComponent();
        c.name = a ? named(a) : o.name;
        const l = o.layout || { dir: 'HORIZONTAL' };
        c.layoutMode = l.dir || 'HORIZONTAL'; c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'AUTO';
        if (l.main) c.primaryAxisAlignItems = l.main; if (l.cross) c.counterAxisAlignItems = l.cross;
        c.fills = []; c.x = 0; c.y = i * 80;
        return c;
      });
      set = o.kind !== 'frame' && (comps.length > 1 || (o.axes || []).length) ? figma.combineAsVariants(comps, figma.currentPage) : comps[0];
      set.name = o.name;
      U.made(set, o.name);
      if (set.type === 'COMPONENT_SET') { set.x = 0; set.y = 0; fit(set); }
      changed.push(o.name + ': built with ' + comps.length + ' variant' + (comps.length === 1 ? '' : 's'));
    } else if (o.op === 'addVariable') {
      const like = vars.find((v) => v.name === o.like);
      if (!like) { missing.push('variable ' + o.like); continue; }
      if (vars.some((v) => v.name === o.name)) { skipped.push(o.name); continue; }
      const col = await figma.variables.getVariableCollectionByIdAsync(like.variableCollectionId);
      const toOf = async (name) => { const t = await varOf(name); if (!t) missing.push(name); return t; };
      const v = figma.variables.createVariable(o.name, col, like.resolvedType);
      U.madeVariable(v, o.name);
      if (like.scopes) v.scopes = like.scopes;
      for (const m of col.modes) {
        const name = o.byMode ? o.byMode[m.name] : o.alias;
        if (name) { const t = await toOf(name); if (t) v.setValueForMode(m.modeId, figma.variables.createVariableAlias(t)); }
        else if (o.value != null) v.setValueForMode(m.modeId, like.resolvedType === 'FLOAT' ? Number(o.value) : o.value);
      }
      vars.push(v);
      changed.push(o.name + ': a new variable in ' + col.name + (o.alias ? ', pointing at ' + o.alias : o.byMode ? ', a variable for each mode' : ', ' + o.value));
    } else if (!set) {
      missing.push(o.op + ': no component to change');
    } else if (o.op === 'rename') {
      if (o.what === 'component') { if (set.name === o.to) skipped.push(o.to); else { U.name(set); set.name = o.to; changed.push(o.from + ' → ' + o.to); } }
      if (o.what === 'axis' || o.what === 'property') { const k = keyOf(set, o.from); if (!k) { (keyOf(set, o.to) ? skipped : missing).push(o.from); } else { U.propertyName(set, o.to, o.from); set.editComponentProperty(k, { name: o.to }); changed.push(o.what + ' ' + o.from + ' → ' + o.to); } }
      if (o.what === 'option') { let n = 0; for (const v of variantsOf(set)) { const a = axesOf(v); if (a[o.axis] === o.from) { a[o.axis] = o.to; U.name(v); v.name = named(a); n++; } } (n ? changed : skipped).push(o.axis + '=' + o.from + (n ? ' → ' + o.to : '')); }
      if (o.what === 'layer') { let n = 0; for (const v of variantsOf(set)) { const l = layerIn(v, o.from); if (l) { U.name(l); l.name = o.to; n++; } } (n ? changed : missing).push('layer ' + o.from + (n ? ' → ' + o.to : '')); }
    } else if (o.op === 'addOption') {
      const from = variantsOf(set).filter((v) => axesOf(v)[o.axis] === o.like);
      if (!from.length) { missing.push(o.axis + '=' + o.like); continue; }
      if (variantsOf(set).some((v) => axesOf(v)[o.axis] === o.option)) { skipped.push(o.axis + '=' + o.option); continue; }
      let x = 0; const y = below(set);
      for (const v of from) { const c = v.clone(); set.appendChild(c); await rewire(v, c); c.name = named({ ...axesOf(v), [o.axis]: o.option }); c.x = x; c.y = y; x += c.width + 20; U.made(c, c.name); }
      fit(set); changed.push(o.axis + '=' + o.option + ': ' + from.length + ' variant' + (from.length === 1 ? '' : 's') + ', copied from ' + o.like);
    } else if (o.op === 'removeOption') {
      const gone = variantsOf(set).filter((v) => axesOf(v)[o.axis] === o.option);
      // Figma keeps no copy of a variant that is removed: its layers, what they were wired to and everything designed
      // inside it go with it. Nothing the engine could record would put that back, so it says so instead of pretending.
      if (gone.length) U.cannot(o.axis + '=' + o.option + ' (' + gone.length + ' variant' + (gone.length === 1 ? '' : 's') + ' removed)', 'a variant Figma removes is gone with everything designed inside it, and no record can put it back');
      for (const v of gone) v.remove();
      (gone.length ? changed : skipped).push(o.axis + '=' + o.option + (gone.length ? ' removed (' + gone.length + ' variants)' : ''));
    } else if (o.op === 'addAxis') {
      const first = o.default || o.options[0], rest = o.options.filter((x) => x !== first), was = variantsOf(set);
      let x = 0; const y = below(set);
      for (const v of was) { const a = axesOf(v); for (const opt of rest) { const c = v.clone(); set.appendChild(c); await rewire(v, c); c.name = named({ ...a, [o.axis]: opt }); c.x = x; c.y = y; x += c.width + 20; U.made(c, c.name); } U.name(v); v.name = named({ ...a, [o.axis]: first }); }
      fit(set); changed.push('axis ' + o.axis + ' (' + o.options.join(', ') + ')');
    } else if (o.op === 'addProperty') {
      const type = { boolean: 'BOOLEAN', text: 'TEXT', swap: 'INSTANCE_SWAP', 'instance swap': 'INSTANCE_SWAP' }[o.kind];
      if (keyOf(set, o.name)) { skipped.push('property ' + o.name); continue; }
      // No property is made that would drive nothing.
      if (!variantsOf(set).some((v) => layerIn(v, o.layer))) { missing.push('property ' + o.name + ' (no layer ' + o.layer + ')'); continue; }
      let def = o.default;
      if (type === 'INSTANCE_SWAP') { const c = await nodeOf(o.default); if (!c) { missing.push(o.default); continue; } def = c.type === 'COMPONENT_SET' ? c.defaultVariant.id : c.id; }
      if (type === 'BOOLEAN') def = def !== false && def !== 'false';
      if (type === 'TEXT') def = String(def == null ? '' : def);
      const key = set.addComponentProperty(o.name, type, def);
      U.madeProperty(set, o.name);
      const field = { BOOLEAN: 'visible', TEXT: 'characters', INSTANCE_SWAP: 'mainComponent' }[type];
      let n = 0;
      for (const v of variantsOf(set)) { const l = layerIn(v, o.layer); if (!l) continue; await fonts(l); U.propertyRefs(l); l.componentPropertyReferences = { ...(l.componentPropertyReferences || {}), [field]: key }; n++; }
      (n ? changed : missing).push('property ' + o.name + (n ? ' → ' + o.layer : ' (no layer ' + o.layer + ')'));
    } else if (o.op === 'removeProperty') {
      const k = keyOf(set, o.name);
      if (!k) { skipped.push('property ' + o.name); continue; }
      U.cannot('property ' + o.name + ' removed', 'a component property Figma removes takes its definition and every layer wired to it, and no record can put that back');
      set.deleteComponentProperty(k); changed.push('property ' + o.name + ' removed');
    } else if (o.op === 'setDefault') {
      const k = keyOf(set, o.property);
      if (!k) { missing.push('property ' + o.property); continue; }
      U.propertyDefault(set, o.property, (set.componentPropertyDefinitions[k] || {}).defaultValue);
      set.editComponentProperty(k, { defaultValue: o.value }); changed.push(o.property + ' unless set: ' + o.value);
    } else if (o.op === 'addLayer') {
      const L = o.layer; let n = 0;
      for (const v of variantsOf(set)) {
        const p = layerIn(v, o.parent || '');
        if (!p || !('appendChild' in p)) continue;
        if ((p.children || []).some((c) => c.name === L.name)) { skipped.push(L.name); continue; }
        let node;
        if (L.type === 'instance') { const c = await nodeOf(L.of); if (!c) { missing.push(L.of); break; } const comp = c.type === 'COMPONENT_SET' ? (L.variant && c.children.find((x) => x.name === L.variant)) || c.defaultVariant : c; node = comp.createInstance(); }
        else if (L.type === 'text') {
          node = figma.createText();
          const st = textStyles.find((s) => s.name === L.style);
          await figma.loadFontAsync(st ? st.fontName : node.fontName);
          if (st) await node.setTextStyleIdAsync(st.id);
          node.characters = String(L.text || L.name);
        } else { node = figma.createFrame(); node.fills = []; const l = L.layout || {}; if (l.dir) { node.layoutMode = l.dir; node.primaryAxisSizingMode = 'AUTO'; node.counterAxisSizingMode = 'AUTO'; } }
        node.name = L.name;
        if (o.index != null) p.insertChild(Math.min(o.index, p.children.length), node); else p.appendChild(node);
        U.made(node, 'layer ' + (o.parent ? o.parent + '/' : '') + L.name);
        if (L.hidden) node.visible = false;
        if (L.fill && 'layoutSizingHorizontal' in node && p.layoutMode && p.layoutMode !== 'NONE') node.layoutSizingHorizontal = 'FILL';
        n++;
        // A layer that runs beyond a box of a fixed size: said, never fixed by a size of the script's own.
        const over = Math.round(Math.max(node.x + node.width - p.width, node.y + node.height - p.height));
        if (p.type !== 'GROUP' && over > 0) faults.push((o.parent ? o.parent + '/' : '') + L.name + ' runs ' + over + 'px beyond ' + (p === v ? v.name : p.name) + ', a box of a fixed size: grow the box, or make the layer shorter');
      }
      fit(set); (n ? changed : missing).push('layer ' + (o.parent ? o.parent + '/' : '') + L.name + (n ? ' in ' + n + ' variant' + (n === 1 ? '' : 's') : ''));
    } else if (o.op === 'removeLayer') {
      let n = 0; for (const v of variantsOf(set)) { const l = layerIn(v, o.layer); if (l) { if (!n) U.cannot('layer ' + o.layer + ' removed', 'a layer Figma removes is gone with everything inside it, and no record can put it back'); l.remove(); n++; } }
      (n ? changed : skipped).push('layer ' + o.layer + (n ? ' removed' : ''));
    } else if (o.op === 'bind') {
      const v = await varOf(o.variable);
      if (!v) { missing.push('variable ' + o.variable); continue; }
      let n = 0;
      // A node named by its id is that layer and no other of its name; it must still be inside this component.
      const byId = o.node ? await figma.getNodeByIdAsync(o.node) : null;
      const within = (l) => { for (let p = l; p; p = p.parent) if (p === set) return true; return false; };
      if (o.node && byId && within(byId)) { await bindOne(byId, o.field, v); n++; }
      else if (!o.node) for (const x of variantsOf(set).filter((x) => !o.where || Object.entries(o.where).every(([k, y]) => axesOf(x)[k] === y))) { const l = layerIn(x, o.layer || ''); if (!l) continue; await bindOne(l, o.field, v); n++; }
      fit(set); (n ? changed : missing).push((o.layer || 'its frame') + ' ' + o.field + ' → ' + o.variable + (n ? '' : o.node ? ' (its node ' + o.node + ' is not in this component any more)' : ' (no such layer)'));
    } else if (o.op === 'rebind') {
      const a = await varOf(o.from), b = await varOf(o.to);
      if (!a || !b) { missing.push('variable ' + (a ? o.to : o.from)); continue; }
      let n = 0;
      for (const node of inside(set)) {
        for (const k of ['fills', 'strokes']) { const ps = node[k]; if (!Array.isArray(ps)) continue; if (ps.some((p) => p.boundVariables && p.boundVariables.color && p.boundVariables.color.id === a.id)) { U.paints(node, k); node[k] = ps.map((p) => (p.boundVariables && p.boundVariables.color && p.boundVariables.color.id === a.id ? figma.variables.setBoundVariableForPaint(p, 'color', b) : p)); n++; } }
        for (const [f, al] of Object.entries(node.boundVariables || {})) { if (f === 'fills' || f === 'strokes' || f === 'effects' || Array.isArray(al)) continue; if (al && al.id === a.id) { await fonts(node); U.boundVariable(node, f); node.setBoundVariable(f, b); n++; } }
      }
      (n ? changed : skipped).push(o.from + ' → ' + o.to + (n ? ' (' + n + ' bindings)' : ': not bound'));
    } else if (o.op === 'describe') {
      U.description(set); set.description = o.text; changed.push('description written');
    } else if (o.op === 'place') {
      const page = o.page ? figma.root.children.find((p) => p.name === o.page) : await pageOf(set);
      if (!page) { missing.push('page ' + o.page); continue; }
      await page.loadAsync();
      const sec = o.section ? page.findOne((n) => (n.type === 'SECTION' || n.type === 'FRAME') && n.name === o.section) : null;
      if (o.section && !sec) { missing.push('section ' + o.section); continue; }
      const into = sec || page;
      if (set.parent === into) { skipped.push('already on ' + (o.section || o.page)); continue; }
      const y = Math.max(0, ...(into.children || []).filter((c) => c !== set).map((c) => c.y + c.height)) + 80;
      U.parent(set);
      into.appendChild(set); set.x = sec ? 40 : 0; set.y = y;
      if (sec && sec.type === 'SECTION') { U.resize(sec); sec.resizeWithoutConstraints(Math.max(sec.width, set.x + set.width + 40), Math.max(sec.height, set.y + set.height + 40)); }
      changed.push('placed on ' + [o.page, o.section].filter(Boolean).join(' › '));
    }
  } catch (e) { missing.push(o.op + ': ' + String((e && e.message) || e)); }
}
${groups ? '}\n' : ''}return { changed, skipped, missing, faults, node: set ? set.id : null, undo };
`;
}

// ── What the operations do, in words ──
export function opWords(o) {
  const at = (l) => (l ? l : 'its own frame');
  switch (o.op) {
    case 'addVariable': return `a new variable ${o.name} beside ${o.like}${o.alias ? `, pointing at ${o.alias}` : o.byMode ? `, pointing at ${Object.entries(o.byMode).map(([m, x]) => `${x} in ${m}`).join(', ')}` : o.value != null ? `, holding ${o.value}` : ''}`;
    case 'clone': return `a copy of ${o.from}, named ${o.name}`;
    case 'create': if (o.as) return `${o.name}, a new ${o.as}: a frame laid out ${o.layout?.dir === 'HORIZONTAL' ? 'side by side' : 'top to bottom'}`; return `${o.name}, from nothing but auto layout${(o.axes ?? []).length ? `, with ${o.axes.map((a) => `${a.name} (${a.options.join(', ')})`).join(' and ')}` : ''}`;
    case 'rename': return `the ${o.what} ${o.what === 'option' ? `${o.axis}=${o.from}` : o.from} renamed ${o.to}`;
    case 'addOption': return `a new option ${o.axis}=${o.option}, its variants copied from ${o.like}`;
    case 'removeOption': return `the option ${o.axis}=${o.option} removed`;
    case 'addAxis': return `a new variant axis ${o.axis} (${o.options.join(', ')})`;
    case 'addProperty': return `a ${o.kind} property ${o.name}${o.default != null ? ` (${o.default} unless set)` : ''}, on ${o.layer}`;
    case 'removeProperty': return `the property ${o.name} removed`;
    case 'setDefault': return `${o.property} is ${o.value} unless set`;
    case 'addLayer': { const w = o.layer.type === 'instance' ? `${o.layer.of} instance` : o.layer.type; return `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w} ${o.layer.name} in ${at(o.parent)}${o.layer.style ? `, text style ${o.layer.style}` : ''}`; }
    case 'removeLayer': return `the layer ${o.layer} removed`;
    case 'bind': return `${at(o.layer)}: ${o.field} bound to ${o.variable}${o.where ? ` where ${nameOfAxes(o.where)}` : ''}`;
    case 'rebind': return `every binding of ${o.from} moved to ${o.to}`;
    case 'describe': return `its description: "${o.text}"`;
    case 'place': return `placed on ${[o.page, o.section].filter(Boolean).join(' › ')}`;
    default: return o.op;
  }
}
