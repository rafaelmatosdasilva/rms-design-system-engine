// contract-code.mjs - the code half of a component contract and what joins it to Figma: for each Figma property the code
// prop (or slot) it is, decided by prop-binding.mjs, with the code's own type, options, default and how sure the reading
// is; what the project's Code Connect file says it decides beyond its value; where Figma and the code differ; the props
// only the code has; its events and slots as the code declares them; its states, the tokens each state paints with,
// and what the code says about its accessibility. Every fact names where it came from; nothing is guessed.
import { jsxRoot } from './contract-a11y.mjs';
import { bindingSources, bindFigmaProp, readingsOf, valuesOf, suggestionFor, invertsValue, flipBoolean, conventionFor, connectSlotsOf, otherEnd } from './prop-binding.mjs';
import { figmaHolds, holdsWords, holdsDiffer } from './prop-holds.mjs';

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const goneOf = (c) => ({ ...(c.retired ? { retired: c.retired } : {}), ...(c.retiredValues ? { retiredValues: c.retiredValues } : {}) });   // what the code marks as on its way out (retired-props.mjs)
const strip = (k) => String(k).split('#')[0].trim();
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
// A pair a person agreed (an authored binding) with no Code Connect file: each Figma value that the code writes with the
// same letters (Large and large, Extra Small and extra-small) is mapped; values written otherwise stay unmapped, said as
// a difference. → { figma: code } | null
function sameLetters(figma, code) {
  if (!Array.isArray(figma) || !Array.isArray(code) || figma.every((o) => /^(true|false)$/i.test(String(o)))) return null;
  const out = {};
  for (const f of figma) { const c = code.filter((x) => norm(x) === norm(f)); if (c.length === 1) out[f] = c[0]; }
  return Object.keys(out).length ? out : null;
}
// A Figma state axis (its name is a state's, or every value is one) and a plain variant axis.
const STATE_AXES = new Set(['state', 'states', 'status', 'disabled', 'hover', 'focus', 'focused', 'active', 'selected', 'pressed', 'loading', 'checked', 'filled', 'error', 'open', 'expanded']);
const STATE_VALUES = new Set(['default', 'rest', 'hover', 'hovered', 'focus', 'focused', 'active', 'pressed', 'disabled', 'selected', 'loading', 'error', 'checked', 'open', 'closed', 'expanded', 'collapsed']);
export const isStateAxis = (name, options = []) => STATE_AXES.has(String(name).toLowerCase()) || (options.length > 1 && options.every((o) => STATE_VALUES.has(String(o).toLowerCase())));

// A Figma value as the code would write it: "true"/"false" of a VARIANT are booleans, an instance swap's node id is not a
// value anyone writes (its component's name is, when the snapshot names it), a slot's placeholder is nothing.
// The team's answer ('words', 'anything', 'one component', 'one of') said of the same kind as one side's.
const sameKind = (said, h) => !!h && String(said).trim().toLowerCase().replace(/^one of.*/, 'one of').replace(/^(a |one )?component$/, 'component') === h.kind;
export function figmaValue(def) {
  const v = def?.defaultValue;
  if (def?.type === 'SLOT') return null;
  if (def?.type === 'INSTANCE_SWAP') return def.defaultName ?? null;
  if (def?.type === 'VARIANT' && Array.isArray(def.variantOptions) && def.variantOptions.every((o) => o === 'true' || o === 'false')) return v === 'true' ? true : v === 'false' ? false : v;
  return v ?? null;
}

// → { props: [...contract props with bindings.code, conditions, differences, suggestion], codeOnly, events, slots, source }
// figmaProps: the props snapshot entry's `properties`; api: the code's API (structure-capture.mjs apiEntry); authored: the
// component's contract.authored.json entry; aliases: ds-config.json componentPropAliases for it.
// preferred: the structure snapshot's slots, each swap's preferred components by name. authored.holds: the team's answer
// to what a property may hold ({ label: 'words' }), which makes the side that differs from it the one to fix.
export function codeHalf(contractProps, figmaProps = {}, api = null, { authored = {}, aliases = null, preferred = {}, component = '' } = {}) {
  const defs = new Map(Object.entries(figmaProps ?? {}).map(([k, d]) => [strip(k), d]));
  // A Vue Boolean prop given no default is false: Vue says so, so the contract does (other frameworks leave it unset).
  // A default read as text is the value it is: true, false or a number where the prop is a boolean or a number.
  const typed = (d) => {
    if (d?.default == null) return d;
    const v = String(d.default).trim(), t = String(d.type ?? '');
    if (/boolean/.test(t) && /^(true|false)$/.test(v)) return { ...d, default: v === 'true' };
    if (/^number/.test(t) && /^-?\d+(\.\d+)?$/.test(v)) return { ...d, default: Number(v) };
    return d;
  };
  const codeProps = Object.fromEntries(Object.entries(api?.props ?? {}).map(([n, d]) => [n, api?.syntax === 'vue' && d?.type === 'boolean' && d.default == null && !d.defaultExpression ? { ...d, default: false } : typed(d)]));
  const authoredAttr = Object.fromEntries(Object.entries(authored?.bindings ?? {}).filter(([, b]) => typeof b?.attribute === 'string').map(([k, b]) => [k, b.attribute]));
  const authoredSlots = Object.fromEntries(Object.entries(authored?.bindings ?? {}).filter(([, b]) => b?.slot != null).map(([k, b]) => [k, b.slot]));
  const recorded = bindingSources({ codeConnect: api?.codeConnect, aliases, authored: authoredAttr });
  const ccValues = new Map((api?.codeConnectProps ?? []).filter((p) => p.role === 'value' && p.values).map((p) => [p.figma, p.values]));
  const used = new Set();
  const props = contractProps.map((p) => {
    const def = defs.get(p.name) ?? {};
    const out = { ...p, bindings: { ...p.bindings, figma: { ...p.bindings.figma, ...(def.type ? { kind: def.type } : {}), default: figmaValue(def), ...(def.type === 'INSTANCE_SWAP' && def.defaultValue ? { defaultNodeId: def.defaultValue } : {}), ...(Array.isArray(def.variantOptions) ? { options: def.variantOptions } : {}) } } };
    // A binding written by hand in contract.authored.json is the project's decision: it stays as written, never replaced
    // by another reading, and gets the code's facts only when the code has that prop.
    const handWritten = p.bindings?.code && typeof p.bindings.code === 'object' && Object.keys(p.bindings.code).length;
    const authoredName = handWritten && typeof p.bindings.code.attribute === 'string' ? p.bindings.code.attribute : null;
    const found = handWritten
      ? (authoredName && codeProps[authoredName] ? { code: authoredName, as: 'prop', source: 'authored', exactName: true } : null)
      : api ? bindFigmaProp(p.name, def, { codeProps, slots: api.slots ?? {}, recorded, authoredSlots, figmaSlots: [...defs].filter(([, d]) => d?.type === 'SLOT').map(([n]) => n), connectSlots: connectSlotsOf(api.codeConnectProps) }) : null;
    // Nothing recorded and no same name: the design system's naming conventions, where the types agree (labelContent is
    // label; showLabel decides whether label is written). Never over what its Code Connect file says.
    const conv = !found && !handWritten && api && !readingsOf(p.name, api.codeConnectProps).length ? conventionFor(p.name, def, codeProps, { codeConnectProps: api.codeConnectProps }) : null;
    const b = found ?? (conv?.role === 'value' ? { code: conv.code, as: 'prop', source: 'convention', exactName: false } : null);
    if (b) {
      // A key of an object prop has no facts of its own in the code: the object's type and default are not the key's.
      const c = b.key ? {} : codeProps[b.code] ?? {};
      const inverted = b.as === 'prop' && def.type === 'BOOLEAN' && invertsValue(p.name, b.code, { codeConnectProps: api?.codeConnectProps, authored: authored?.bindings?.[p.name] });
      // An object prop a key is filled in stays among the code's own props, with its facts, set by the keys' properties.
      if (b.as === 'prop' && !b.key) used.add(norm(b.code));
      out.bindings.code = {
        ...(out.bindings.code && typeof out.bindings.code === 'object' ? out.bindings.code : {}),
        [b.as === 'prop' ? 'prop' : 'slot']: b.code, ...(b.key ? { key: b.key } : {}), as: b.as, source: b.source,
        ...(c.type ? { type: c.type } : {}), ...(c.options ? { options: c.options } : {}), ...(c.open ? { open: c.open } : {}), ...(c.default != null ? { default: c.default } : {}), ...(c.defaultExpression ? { defaultExpression: c.defaultExpression } : {}),
        ...(typeof c.required === 'boolean' ? { required: c.required } : {}), ...(c.description ? { description: c.description } : {}), ...goneOf(c),
        ...(c.confidence ? { confidence: c.confidence } : {}), ...(ccValues.get(p.name) ? { valueMap: ccValues.get(p.name) } : b.source === 'authored' && sameLetters(def.variantOptions, c.options) ? { valueMap: sameLetters(def.variantOptions, c.options) } : {}),
        ...(inverted ? { inverted: true } : {}),
        ...((api?.codeConnectProps ?? []).some((x) => x.figma === p.name && x.role === 'value' && x.derived && x.code === (b.key ? `${b.code}.${b.key}` : b.code)) ? { derived: true } : {}),
      };
      // What it is for: the team's words (contract.authored.json propDescriptions) first, then the code's own comment on the
      // prop, then Figma's.
      if (c.description && !(typeof authored?.propDescriptions?.[p.name] === 'string' && authored.propDescriptions[p.name].trim())) out.description = String(c.description).trim();
      // Where Figma and the code differ on it: its default, and the values each has that the other does not (through
      // the Code Connect value map when there is one: Figma "Large" written "lg").
      const differences = [];
      const fd = out.bindings.figma.default, cd = c.default;
      const map = ccValues.get(p.name) ?? {};
      const asCode = (v) => (inverted ? flipBoolean(v) : map[v] != null ? map[v] : v);
      const comparable = def.type !== 'BOOLEAN' || /^(true|false)$/i.test(String(cd));   // a Figma true/false against tone="calm": not compared
      // Each side places another thing (Position left, labelPosition right): opposite sides are no different default.
      const apart = def.type === 'VARIANT' && map[fd] == null && otherEnd(p.name, b.code, fd, cd, { component });
      if (comparable && !apart && fd != null && fd !== '' && cd != null && !same(asCode(fd), cd)) differences.push({ kind: 'default', figma: fd, code: cd });
      if (Array.isArray(def.variantOptions) && Array.isArray(c.options) && !def.variantOptions.every((o) => o === 'true' || o === 'false')) {
        const f = def.variantOptions.map(asCode), co = c.options;
        const onlyInFigma = f.filter((o) => !co.some((x) => same(x, o))), onlyInCode = co.filter((o) => !f.some((x) => same(x, o)));
        if (onlyInFigma.length || onlyInCode.length) differences.push({ kind: 'options', onlyInFigma, onlyInCode });
      }
      if ((b.source === 'name' || b.source === 'convention') && !b.exactName) differences.push({ kind: 'name', figma: p.name, code: b.code });
      // What it may hold, as each side declares it (prop-holds.mjs): Figma's text takes words, the code's ReactNode
      // anything. A code slot takes any content. Where the team said which is right, the other side is the one to fix.
      const fh = figmaHolds(def, preferred?.[p.name]), ch = b.key ? null : b.as === 'prop' ? c.holds ?? null : { kind: 'anything' };
      if (fh) out.bindings.figma.holds = holdsWords(fh);
      if (ch) out.bindings.code.holds = holdsWords(ch);
      const hd = holdsDiffer(fh, ch);
      if (hd) {
        const said = authored?.holds?.[p.name], right = said == null ? null : sameKind(said, fh) ? 'figma' : sameKind(said, ch) ? 'code' : null;
        differences.push({ kind: 'holds', ...hd, ...(right ? { right } : {}) });
      }
      if (differences.length) out.differences = differences;
    }
    // What the Code Connect file says it decides beyond a value: the attributes written only when it is on (or off).
    const conditions = readingsOf(p.name, api?.codeConnectProps);
    if (conv?.role === 'condition') conditions.push({ code: conv.code, role: 'condition', source: 'convention' });
    if (conditions.length) out.conditions = conditions;
    // The other attributes it fills with the same value (helper words written as warning in one state and
    // note in another).
    const bound = b ? (b.key ? `${b.code}.${b.key}` : b.code) : null;
    const also = valuesOf(p.name, api?.codeConnectProps).filter((x) => x !== bound);
    if (also.length) out.alsoWrites = also;
    return out;
  });
  // A Figma property no code prop is: a near name is suggested, never taken.
  const unusedNames = Object.keys(codeProps).filter((n) => !used.has(norm(n)));
  // One a person said no to (contract.authored.json declinedPairs, prop-pairs.mjs) is not suggested again.
  for (const p of props) if (!p.bindings.code && !p.conditions && api) { const s = suggestionFor(p.name, unusedNames, { def: defs.get(p.name), codeProps, component }); if (s && authored?.declinedPairs?.[p.name] !== s) p.suggestion = s; }
  // A code prop no Figma property fills, with the Figma properties that only decide whether it is written (showIcon
  // decides icon). Every declared prop is listed: id and the like are part of what the component accepts.
  const decided = new Map();
  for (const p of props) for (const code of [...(p.conditions ?? []).map((x) => x.code), ...(p.alsoWrites ?? []), ...(p.bindings.code?.key ? [p.bindings.code.prop] : [])]) { const k = norm(code.split('.')[0]); decided.set(k, [...new Set([...(decided.get(k) ?? []), p.name])]); }
  const codeOnly = Object.entries(codeProps).filter(([n]) => !used.has(norm(n))).map(([n, c]) => ({
    name: n, ...(c.attr === false || (c.attr && c.attr !== n.toLowerCase()) ? { attribute: c.attr } : {}), ...(c.type ? { type: c.type } : {}), ...(c.options ? { options: c.options } : {}), ...(c.open ? { open: c.open } : {}), ...(c.default != null ? { default: c.default } : {}), ...(c.defaultExpression ? { defaultExpression: c.defaultExpression } : {}),
    ...(typeof c.required === 'boolean' ? { required: c.required } : {}), ...(c.description ? { description: c.description } : {}), ...goneOf(c), ...(c.confidence ? { confidence: c.confidence } : {}),
    ...(decided.get(norm(n)) ? { setBy: decided.get(norm(n)) } : {}),
  }));
  const events = (api?.events ?? []).map((e) => (typeof e === 'string' ? { name: e } : e)).map((e) => ({ ...e, ...(api?.says?.events?.[e.name] ? { description: api.says.events[e.name] } : {}) }));
  return { props, codeOnly, events };
}

// The code's slots, each with what it hands its content and the Figma property it is, when one is.
export function codeSlots(api, props = []) {
  const s = api?.slots ?? {}, says = (n) => (api?.says?.slots?.[n] ? { description: api.says.slots[n] } : {});
  const figmaOf = (slot) => props.find((p) => p.bindings?.code?.slot === slot || (slot === 'default' && p.bindings?.code?.as === 'defaultSlot'))?.name ?? null;
  const out = (s.named ?? []).map((name) => ({ name, ...says(name), ...(s.props?.[name] ? { props: s.props[name] } : {}), ...(figmaOf(name) ? { figmaProperty: figmaOf(name) } : {}) }));
  if (s.default) out.unshift({ name: 'default', ...says('default'), ...(s.props?.default ? { props: s.props.default } : {}), ...(figmaOf('default') ? { figmaProperty: figmaOf('default') } : {}) });
  return out;
}

// States and variants from Figma's VARIANT properties, when nothing authored maps them to selectors: a state axis gives one
// state per value (disabled=true), any other axis one variant per value. The states the code's own markup reacts to (its
// pseudo-classes and state props) are added, marked as the code's.
export function figmaStatesVariants(figmaProps = {}, codeText = '') {
  const states = [], variants = [];
  for (const [k, def] of Object.entries(figmaProps ?? {})) {
    if (def?.type !== 'VARIANT' || !Array.isArray(def.variantOptions)) continue;
    const name = strip(k);
    const state = isStateAxis(name, def.variantOptions);
    for (const opt of def.variantOptions) (state ? states : variants).push({ ...(state ? { name: `${name}=${opt}` } : {}), when: { [name]: opt }, from: 'figma' });
  }
  const css = [...new Set([...String(codeText).matchAll(/:(hover|focus-visible|focus|active|disabled|checked)\b/g)].map((m) => m[1]))];
  for (const c of css) if (!states.some((s) => s.name.toLowerCase().includes(c.replace('-visible', '')))) states.push({ name: c, from: 'code' });
  return { states, variants };
}

// The tokens a component paints with: every one it uses, and per state the ones only that state uses (from the state
// bindings the Figma capture keeps per variant).
// componentTokens: every token the component binds anywhere (component-state-tokens.json _components[name].tokens).
export function stateTokens(variantBindings = {}, figmaProps = {}, componentTokens = {}) {
  const variants = Object.values(variantBindings ?? {}).filter((v) => v && Array.isArray(v.bindings));
  const tokensOf = (v) => new Set(v.bindings.map((b) => b.token).filter(Boolean));
  const all = new Set([...variants.flatMap((v) => [...tokensOf(v)]), ...Object.keys(componentTokens ?? {})]);
  if (!all.size) return null;
  const axes = Object.entries(figmaProps ?? {}).filter(([k, d]) => d?.type === 'VARIANT' && isStateAxis(strip(k), d.variantOptions ?? [])).map(([k]) => strip(k));
  const byState = {};
  for (const axis of axes) {
    const key = axis.toLowerCase();
    const values = [...new Set(variants.map((v) => v.props?.[key]).filter((x) => x != null))];
    for (const val of values) {
      const inIt = variants.filter((v) => v.props?.[key] === val), outOf = variants.filter((v) => v.props?.[key] !== val);
      if (!outOf.length) continue;   // a value every variant has tells no state apart
      const only = [...new Set(inIt.flatMap((v) => [...tokensOf(v)]))].filter((t) => !outOf.some((v) => tokensOf(v).has(t)));
      if (only.length) byState[`${axis}=${val}`] = only.sort();
    }
  }
  const byVariant = paintsOf(variants, figmaProps);
  return { used: [...all].sort(), ...(Object.keys(byState).length ? { byState } : {}), ...(byVariant.length ? { byVariant } : {}) };
}

// What each variant paints with, and where: the frame's own fill and stroke, and its text's fill (a text layer at most
// one level down), with the variant's Figma values as Figma writes them. Layers deeper down are a nested component's,
// never this one's. The capture keeps the variant's values in lower case: they are read back to Figma's.
function paintsOf(variants, figmaProps = {}) {
  const axes = Object.entries(figmaProps ?? {}).filter(([, d]) => d?.type === 'VARIANT' && Array.isArray(d.variantOptions)).map(([k, d]) => [strip(k), d.variantOptions]);
  const out = [];
  for (const v of variants) {
    const when = {};
    for (const [k, val] of Object.entries(v.props ?? {})) {
      const axis = axes.find(([a]) => same(a, k));
      const opt = axis?.[1].find((o) => same(o, val));
      if (axis && opt != null) when[axis[0]] = opt;
    }
    if (!Object.keys(when).length) continue;
    const paints = [];
    for (const b of v.bindings) {
      if (!b?.token || !['fills', 'strokes'].includes(b.bindingField)) continue;
      const text = !!b.isText;
      if (text ? (b.depth ?? 0) > 1 || b.bindingField !== 'fills' : (b.depth ?? 0) !== 0) continue;
      if (!paints.some((p) => p.token === b.token && p.field === b.bindingField && !!p.text === text)) paints.push({ token: b.token, field: b.bindingField, ...(text ? { text: true } : {}) });
    }
    if (paints.length) out.push({ when, paints });
  }
  return out;
}

// What the code says about its accessibility: the element its markup starts with, an explicit role, the aria attributes
// it sets and the keys it listens to; a role Figma's annotation states and authored semantics come first.
export function accessibilityOf(codeText = '', { figmaRole = null, authored = null, file = null } = {}) {
  // A Vue template, else the element a JSX or TSX component returns (its root another component: no element of its own),
  // else the first element of a class component's own template (Lit's html``, Angular's template, what a plain custom
  // element writes into itself), which only its file says it is.
  const vue = /<template>([\s\S]*)<\/template>/.exec(String(codeText))?.[1];
  const jsx = vue == null ? jsxRoot(codeText, file) : null;
  const tpl = vue ?? jsx?.markup ?? '';
  const root = vue != null ? /<\s*([a-z][\w-]*)/.exec(tpl)?.[1] ?? null : jsx && /^[a-z][\w-]*$/.test(jsx.tag) ? jsx.tag : null;
  const role = /\srole\s*=\s*["']([\w-]+)["']/.exec(tpl)?.[1] ?? null;
  // An aria attribute as each framework sets it: aria-x, Vue's :aria-x, Angular's [attr.aria-x] and Lit's ?aria-x.
  const aria = [...new Set([...tpl.matchAll(/\s(?::|\?|\[attr\.)?(aria-[\w-]+)\]?\s*=/g)].map((m) => m[1]))];
  const keys = [...new Set([...String(codeText).matchAll(/@key(?:down|up|press)\.([\w.]+)/g)].map((m) => m[1]))];
  const out = {};
  const el = authored?.element ?? root;
  if (el) out.element = { value: el, from: authored?.element ? 'authored' : 'code' };
  // The authored role is written as semantics.aria.role (or semantics.role).
  const authoredRole = authored?.role ?? authored?.aria?.role ?? null;
  const r = authoredRole ?? figmaRole ?? role;
  if (r) out.role = { value: r, from: authoredRole ? 'authored' : figmaRole ? 'figma' : 'code' };
  if (aria.length) out.aria = { value: aria, from: 'code' };
  if (keys.length) out.keyboard = { value: keys, from: 'code' };
  return Object.keys(out).length ? out : null;
}
