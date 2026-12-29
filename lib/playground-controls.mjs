// playground-controls.mjs - what a component's Playground offers beside its option, on/off and text controls.
//
// A person trusts a Playground to show everything the component takes. Two kinds of prop had no control at all and
// nothing said so: a component swap (which icon sits in a button) and a slot (what a card holds). Each has one here,
// and every prop left without a control, from Figma or from the code, says why in words a person reads.
//
//   playgroundFills(c, { defs, icons, drawn, given }) → { fills, noControl }
//     defs: Figma's props of the component ({ name: { type, … } }) · icons: the ids of the system's icons
//     drawn: the markup its build drew with a mark in each slot (component-harness.mjs), or null
//     given: what its build was given in its first case ({ props, left }), or null
//   fills:     [{ label, kind: 'icon' | 'slot', at, … }], each a control of its own on the page:
//                part    the selector of the part an icon sits in         show    the switch that shows that part
//                slot    the code's slot it fills (its build's own place)  prop    the code's prop that names the icon
//                prefix  what an icon's id has before the name the code writes (was: the id drawn first)
//   noControl: [{ label, side: 'Figma' | 'Code', short, why }]
//
// c.fills is kept apart from c.controls on purpose: a control there is a value Figma and the code compare, and what a
// person puts in a slot is not one.
import { BEHAVIOUR_PROP, figmaPropFor, TELEPORT_PROP, withoutMadeIds } from './component-harness.mjs';
import { sizeGroup } from './prop-vocabulary.mjs';
import { stripStyles } from './markup-source.mjs';

const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = (k) => String(k).replace(/#[\d:]+$/, '').trim();
const ICONISH = /icon|glyph|symbol/i;
// A name with what it holds after it left out: Icon Content, icon-slot and Icon are one place.
const place = (s) => squash(s).replace(/(content|slot|swap|instance)$/, '');

// The code's slot a Figma slot or component swap stands for: the one of the same name, else the only one there is.
export function slotFor(label, slots = []) {
  const same = slots.find((s) => place(s) === place(label));
  if (same) return same;
  if (/^(slot|content|children|body|main)$/.test(squash(label)) || place(label) === '') return slots.includes('default') ? 'default' : slots.length === 1 ? slots[0] : null;
  return slots.length === 1 ? slots[0] : null;
}

// The icon a build drew for a prop that names one (icon="spark" drawing <use href="#icon-spark">): what its id has before
// that name, so another icon is written as the code writes this one. → { was, prefix } | null
export function iconNamed(markup, value, icons = []) {
  for (const m of String(markup ?? '').matchAll(/<use\b[^>]*?(?:xlink:)?href="[^"#]*#([^"]+)"/g)) {
    if (!icons.includes(m[1])) continue;
    if (value && m[1].endsWith(String(value))) return { was: m[1], prefix: m[1].slice(0, m[1].length - String(value).length) };
  }
  return null;
}

// Why a code prop the page sets nothing for has no control, from what its code says it takes.
function codeReason(p, { drawnHere, left, tried }) {
  const t = String(p.type ?? '').toLowerCase();
  if (TELEPORT_PROP.test(p.name)) return ['Behaviour', 'It says where on the page the component is placed, not how it looks'];
  if (BEHAVIOUR_PROP.test(p.name) || /^(function|func)$/.test(t) || /=>/.test(t)) return ['Behaviour', 'It changes how the component behaves, not how it looks'];
  if (p.pageMarkup) return ['Page markup', 'It dresses elements a page writes itself, and the preview has none to dress'];
  if (!drawnHere) return ['Not drawn', 'Its own build did not draw the component here, so a value set for it would show nothing'];
  if (/array|\[\]|^list/.test(t)) return ['A list', 'It takes a list. The preview is drawn with a sample one, written in the code beside it'];
  if (/^(object|record|shape)|^\{/.test(t)) return ['An object', 'It takes an object. The preview is drawn with a sample one, written in the code beside it'];
  if (tried && /^number$/.test(t)) return ['No change', 'Its own build drew the component the same way with every number it was given'];
  if (/number|date/.test(t)) return [/date/.test(t) ? 'A date' : 'A number', `It takes any ${/date/.test(t) ? 'date' : 'number'}, and the code names no values to choose from`];
  if (/^string$/.test(t)) return ['Any text', 'It takes any text and the code names no values to choose from, so no choice here would be the system\'s'];
  if (/^(true|false)$/.test(String(p.default ?? '')) || t === 'boolean' || (p.values ?? []).length > 1) return ['No change', 'Its own build drew the component the same way whatever this is set to'];
  if (left) return ['Set in code', 'It takes something only code can give, such as an element or a function'];
  return ['No values', 'The code does not say which values it takes, so there is nothing to choose from'];
}

// The one prop of the code whose whole name starts the property's first word (align for Alignment, warn for Warning
// message), a switch for a switch and a choice for a choice, with a control here under its own name. A likeness and no
// more: it is said, never paired. Null where none fits, or more than one, and for one already paired with another property.
function nearProp(label, d, { controls, props, connect }) {
  const words = String(label).trim().split(/[\s_-]+|(?<=[a-z0-9])(?=[A-Z])/).filter(Boolean), word = squash(/^(show|has|with)$/i.test(words[0] ?? '') ? words[1] : words[0]);
  if (!word || !/^(BOOLEAN|VARIANT)$/.test(d.type)) return null;
  const opts = (d.variantOptions ?? []).map(squash), type = d.type === 'VARIANT' && opts.length === 2 && opts.every((o) => /^(true|false|yes|no|on|off)$/.test(o)) ? 'BOOLEAN' : d.type;
  const fits = props.filter((p) => squash(p.name).length >= 4 && word.startsWith(squash(p.name)) && !connect.some((x) => x.code && squash(x.code) === squash(p.name))
    && controls.some((k) => k.type === type && !k.number && !k.inFigma && squash(k.label) === squash(p.name) && squash(k.prop ?? k.label) === squash(p.name)));
  return fits.length === 1 ? fits[0].name : null;
}

// Why a Figma prop has no control of its own: another control already sets it (what Code Connect says it writes, else the
// code's own prop of each of its options: Disabled as disabled), using the component shows it (pressed, focused), or the
// code has nothing for it.
const USED = /^(hover(ed)?|press(ed)?|active|focus(ed|visible|within)?)$/;
function figmaReason(label, d, { controls, props, connect }) {
  const set = (n) => controls.find((k) => squash(k.prop ?? k.label) === squash(n));
  const said = [...new Set(connect.filter((x) => squash(x.figma) === squash(label) && x.code).map((x) => set(x.code)).filter(Boolean).map((k) => k.label))];
  const opts = (d.variantOptions ?? []).filter((o) => !/^(default|rest|idle|enabled|normal|none|true|false)$/i.test(o));
  const named = [...new Set(opts.map((o) => props.find((p) => [squash(o), `is${squash(o)}`].includes(squash(p.name)))).filter(Boolean).map((p) => set(p.name)?.label).filter(Boolean))];
  const by = said.length ? said : named, list = by.length > 1 ? `${by.slice(0, -1).join(', ')} and ${by.at(-1)}` : by[0];
  if (by.length) return ['Set elsewhere', `The code says this with ${list}, so it is set there`];
  if (opts.length && opts.every((o) => USED.test(squash(o)))) return ['By using it', 'Point at it, press it or move the focus to it in the preview to see it'];
  if (connect.some((x) => squash(x.figma) === squash(label) && x.code) || figmaPropFor([label], label) && props.some((p) => squash(p.name) === squash(label))) return ['Differs', 'Figma and the code do not agree on this prop yet. Parity says how they differ'];
  const near = nearProp(label, d, { controls, props, connect });
  if (near) return ['Not paired', `The code has ${near}, and nothing says it is this property. ${near} is set under its own name here. Pair the two in the component's Code Connect file if they are one`];
  return ['Only in Figma', 'The code has no prop for this, so its build cannot draw it. Parity says what to do'];
}

const ONCE_GIVEN = ['Set in code', 'The component draws the part that holds this only once it is given something, so there is no place to put content in here'];
// Where an element stands in a drawing as its build wrote it: the tags from the root down, each with its place among the
// elements beside it. stop(tag, attributes): the element asked for. → ['0:tr', '2:td'] | null
function pathTo(html, stop) {
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i, stack = [], next = [0];
  for (const m of String(html ?? '').matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g)) {
    if (m[1]) { if (stack.length) { stack.pop(); next.pop(); } continue; }
    const at = `${next[next.length - 1]++}:${m[2].toLowerCase()}`;
    if (stop([...stack, at], m[2], m[3])) return [...stack, at];
    if (!m[4] && !VOID.test(m[2])) { stack.push(at); next.push(0); }
  }
  return null;
}
// Whether the resting drawing has the part a slot sits in. One the component draws only once the slot is given something
// (a branch's list, drawn when it has branches) is nowhere to put words in.
function hasPlace(drawn, markup, slot) {
  if (!drawn || !markup || /<template\b/i.test(drawn + markup)) return true;
  const box = pathTo(drawn, (_, tag, attrs) => attrs.includes(`data-dse-slot="${String(slot).replace(/[^\w-]/g, '')}"`))?.slice(0, -1);
  return !box?.length || !!pathTo(markup, (at) => at.length === box.length && at.every((x, i) => x === box[i]));
}

export function playgroundFills(c, { defs = {}, icons = [], drawn = null, given = null, connect = [] } = {}) {
  const fills = [], noControl = [];
  const controls = c.controls ?? [], unbuilt = c.unbuilt ?? [];
  const has = (label) => [...controls, ...unbuilt, ...fills].some((k) => squash(k.label) === squash(label));
  // What goes between its tags, written in its notes as a slot called children, is its default slot, said twice.
  const named = [...new Set(c.api?.slots ?? [])], slots = named.includes('default') ? named.filter((s) => s !== 'children') : named, props = c.api?.props ?? [];
  const html = !c.api;   // a system of markup and CSS: the markup holds whatever is put in it
  const marked = (s) => String(drawn ?? '').includes(`data-dse-slot="${String(s).replace(/[^\w-]/g, '')}"`);
  // Inside a table's own parts only rows and cells can stand: words put there are thrown out by the browser.
  const rowsOnly = (s) => new RegExp(`(?:<(?:table|thead|tbody|tfoot|tr|colgroup)\\b[^>]*>|</(?:td|th|tr|thead|tbody|tfoot|colgroup|caption)>)\\s*<span data-dse-slot="${String(s).replace(/[^\w-]/g, '')}"`).test(String(drawn ?? ''));
  // One that draws nothing but what is put in it (a provider round a page) has no look of its own to show it in.
  const bare = (s) => new RegExp(`^\\s*<(\\w+) data-dse-slot="${String(s).replace(/[^\w-]/g, '')}"></\\1>\\s*$`).test(String(drawn ?? ''));
  const usedSlots = new Set(), usedProps = new Set();
  const names = Object.keys(defs), order = [...names.filter((k) => defs[k]?.type === 'VARIANT'), ...names.filter((k) => defs[k]?.type !== 'VARIANT')];
  const leave = (label, side, [short, why], at) => noControl.push({ label, side, short, why, ...(at != null ? { at } : {}) });
  // The switch that shows a part (Show Icon Left for Icon Left Content): its part is where the icon sits.
  const showing = (label) => controls.find((k) => k.type === 'BOOLEAN' && /^(show|has|with)/i.test(k.label) && squash(k.label).replace(/^(show|has|with)/, '') === place(label));

  for (const [key, d] of Object.entries(defs)) {
    const label = clean(key), at = order.indexOf(key);
    if (!d || has(label)) continue;
    const swap = d.type === 'INSTANCE_SWAP', icon = swap && (ICONISH.test(label) || !!showing(label)?.part && ICONISH.test(showing(label).label));
    if (!swap && d.type !== 'SLOT') { leave(label, 'Figma', c.api ? figmaReason(label, d, { controls, props, connect }) : ['Differs', 'Figma and the code do not agree on this prop yet. Parity says how they differ'], at); continue; }
    const show = showing(label);
    // Markup and CSS: the icon in the part its switch shows, else the component's own icon, and the slot where the
    // page marks it.
    if (html) {
      if (icon) {
        if (!icons.length) leave(label, 'Figma', ['No icons read', 'The system\'s icons are not in a sheet the page can read, so there is none to choose'], at);
        else if (show?.part || /<svg\b/i.test(c.markup ?? '')) fills.push({ label, kind: 'icon', at, ...(show?.part ? { part: show.part } : {}), ...(show ? { show: show.label } : {}) });
        else leave(label, 'Figma', ['No icon in code', 'The code\'s markup has no icon in it, so there is no place to put another'], at);
      } else if (swap && !show?.part) leave(label, 'Figma', ['No place in code', 'It swaps one component for another, and the code names no part that holds it'], at);
      else if (!c.markup) leave(label, 'Figma', ['No markup', 'The code\'s markup for this component was not found, so there is nothing to put content in'], at);
      else fills.push({ label, kind: 'slot', at, ...(swap ? { part: show.part, show: show.label } : {}), ...slotRules(c, label) });
      continue;
    }
    const slot = slotFor(label, slots);
    if (slot && marked(slot)) {
      usedSlots.add(slot);
      if (!hasPlace(drawn, c.markup, slot)) { leave(label, 'Figma', ONCE_GIVEN, at); continue; }
      fills.push({ label, kind: icon && icons.length ? 'icon' : 'slot', at, slot, ...(show ? { show: show.label } : {}), ...slotRules(c, label) });
      continue;
    }
    // A prop of the code that names the icon by a word (icon="plus").
    const named = props.find((p) => place(p.name) === place(label) && !usedProps.has(p.name));
    if (named && icon) {
      const got = iconNamed(c.markup, given?.props?.[named.name], icons);
      usedProps.add(named.name);
      if (got) fills.push({ label, kind: 'icon', at, prop: named.name, ...got, ...(show ? { show: show.label } : {}) });
      else leave(label, 'Figma', c.renders ? ['Drawn from files', 'Its build draws this icon from the code\'s own files, not from the icons this page has'] : ['Not drawn', 'Its own build did not draw the component here, so another icon would show nothing'], at);
      continue;
    }
    if (slot) { usedSlots.add(slot); leave(label, 'Figma', drawn ? ['Not shown', 'Its build left this slot out of the drawing with the props it was given'] : ['Not drawn', 'Its own build did not draw the component here, so there is no place to put content in'], at); continue; }
    leave(label, 'Figma', [swap ? 'No place in code' : 'Not in code', swap ? 'It swaps one component for another, and the code has no slot or prop that takes one' : 'Figma has this slot, but the code has none for it yet'], at);
  }

  // The code's own slots Figma has no prop for, and each of its props nothing above stands for.
  for (const s of slots) {
    if (usedSlots.has(s) || (s !== 'default' && controls.some((k) => squash(k.prop ?? k.label) === squash(s)))) continue;   // its words have a field
    const label = s === 'default' ? 'Content' : s, icon = s !== 'default' && ICONISH.test(s) && icons.length > 0;
    // A default slot whose words a text control already writes is that control's.
    if (s === 'default' && controls.some((k) => k.type === 'TEXT' && /^(label|text|content|children)/i.test(k.label) && !props.some((p) => p.name !== 'children' && squash(p.name) === squash(k.prop ?? k.label)))) continue;
    if (bare(s)) leave(label, 'Code', ['Only its content', 'It draws only what is put in it, so there is nothing of its own to show it in']);
    else if (rowsOnly(s)) leave(label, 'Code', ['Rows or cells', 'It holds the rows or cells of a table, so words cannot be put in it by themselves']);
    else if (marked(s) && !hasPlace(drawn, c.markup, s)) leave(label, 'Code', ONCE_GIVEN);
    else if (marked(s)) fills.push({ label, kind: icon ? 'icon' : 'slot', at: 2000 + fills.length, slot: s, fromCode: true });
    else leave(label, 'Code', drawn ? ['Not shown', 'Its build left this slot out of the drawing with the props it was given'] : ['Not drawn', 'Its own build did not draw the component here, so there is no place to put content in']);
  }
  const said = [...controls, ...fills, ...unbuilt, ...noControl].flatMap((k) => [k.label, k.prop].filter(Boolean));
  for (const p of props) {
    if (usedProps.has(p.name) || slots.some((s) => squash(s) === squash(p.name)) || (p.name === 'children' && slots.includes('default')) || figmaPropFor(said, p.name, props.map((x) => x.name))) continue;
    const icon = ICONISH.test(p.name) && icons.length ? iconNamed(c.markup, given?.props?.[p.name], icons) : null;
    if (icon) { fills.push({ label: p.name, kind: 'icon', at: 2000 + fills.length, prop: p.name, ...icon, fromCode: true }); continue; }
    leave(p.name, 'Code', codeReason(p, { drawnHere: !!(c.renders || given), left: (given?.left ?? []).includes(p.name), tried: (c.renders ?? []).some((r) => String(r.label).startsWith(`${p.name}=`)) }));
  }
  // Its words, when a text of Figma's already says them (Tag text): one control for one text.
  const inside = typeof given?.props?.children === 'string' ? given.props.children : given?.text;
  const said1 = inside && controls.some((k) => k.type === 'TEXT' && !k.fromCode && String(k.default ?? '') === inside);
  return { fills: said1 ? fills.filter((f) => !(f.fromCode && /^(default|children)$/.test(f.slot ?? ''))) : fills, noControl };
}

// A choice Figma has that its own build drew the same way every time is no control: setting it would show nothing. Another
// control may be what sets it (Icon, only whether Swap icon is written): then that one is named. One that works only
// beside another (onlyWith) stays. connect: what its Code Connect file says of each prop.
// → { controls: those that show something, still: [{ label, side, short, why }] }
// inner: what that file writes on one it holds (innerOptions), for a switch the component itself only passes on.
export function stillControls(c, { connect = [], fills = [], inner = null } = {}) {
  const base = c.renders?.[0], keep = [], still = [];
  for (const k of c.controls ?? []) {
    const values = k.type === 'BOOLEAN' ? ['false', 'true'] : k.type === 'VARIANT' ? (k.options ?? []).map((o) => String(o?.label ?? o)) : [];
    const at = (r) => squash(k.label in (r.props ?? {}) ? r.props[k.label] : k.type === 'BOOLEAN' ? !!k.default : k.default ?? '');
    const own = (v) => (c.renders ?? []).find((r) => at(r) === squash(v) && Object.keys({ ...base.props, ...r.props }).every((x) => squash(x) === squash(k.label) || String(r.props?.[x]) === String(base.props?.[x])));
    // The code's own choice, by a name the code declares: one only Figma has (Show label) is Figma's, wherever it was read.
    const ofCode = k.fromCode && !k.inFigma && !(c.api?.props?.length && !c.api.props.some((p) => squash(p.name) === squash(k.prop ?? k.label)));
    const drew = base && values.length > 1 && !k.onlyWith?.length && !ofCode ? values.map((v) => { const m = own(v)?.markup; return m && withoutMadeIds(m); }) : [];
    if (!drew.length || drew.some((m) => !m || m !== drew[0])) { keep.push(withoutRepeats(c, k, own, connect)); continue; }
    // Alike alone, and not beside another option (full width, of contained tabs only): it applies with that one.
    const beside = besideAnother(c, k);
    if (beside) { keep.push({ ...k, onlyWith: [beside] }); continue; }
    const codes = connect.filter((x) => x.code && squash(x.figma) === squash(k.label)).map((x) => squash(x.code));
    // Or the code says it the other way round, with a control of its own (Show label, as hideLabel).
    const other = /^show/.test(squash(k.label)) ? squash(k.label).replace(/^show/, 'hide') : /^hide/.test(squash(k.label)) ? squash(k.label).replace(/^hide/, 'show') : null;
    const by = fills.find((f) => codes.includes(squash(f.slot ?? f.prop ?? f.label))) ?? (c.controls ?? []).find((x) => x !== k && other && squash(x.prop ?? x.label) === other);
    // Where a menu opens, or that it is open, of one that opens on a press alone.
    const opens = /^(?:is)?open(?:ed)?$|position|align|placement|direction/.test(squash(k.label)) && /aria-(?:expanded|haspopup)=/.test(String(drew[0]));
    // A switch that takes away what the one inside then says by itself (a prefix it has a default for).
    const into = k.within ?? inner?.choices?.find((x) => squash(x.label) === squash(k.label)), own1 = k.type === 'BOOLEAN' ? keptWords(into, drew[0]) : null;
    still.push({ label: k.label, side: k.fromCode ? 'Code' : 'Figma', ...(k.prop && k.prop !== k.label ? { prop: k.prop } : {}), short: by ? 'Set elsewhere' : opens ? 'Once open' : 'No change', why: own1 && !by ? own1 : by ? `The code says this with ${by.label}, so it is set there` : opens ? 'It is about what opens from the component, so it shows once a person opens it and changes nothing before' : 'Its own build drew the component the same way whatever this is set to', ...(k.at != null ? { at: k.at } : {}) });
  }
  return { controls: keep, still };
}

// A switch that takes words away from one inside, which then shows the same ones by itself: why it changes nothing.
function keptWords(x, markup) {
  const sets = Object.values(x?.sets ?? {}); if (!sets.some((s) => Object.values(s).every((v) => v == null))) return null;
  const v = sets.flatMap((s) => Object.values(s)).find((t) => typeof t === 'string' && t.trim() && shows(markup, t));
  return v ? `Without it, ${x.tag} still shows “${v}”, its own words for when none are given` : null;
}

// The option another one shows its own change beside, read from the pairs its build drew: both together differ from that
// one alone. → { label, on } for a switch, { label, value } for a choice, or null
function besideAnother(c, k) {
  const alone = (l) => (c.renders ?? []).find((r) => r.label === l), its = (l) => [k.label, k.prop].some((n) => n && String(l).startsWith(`${n}=`));
  for (const p of c.pairs ?? []) {
    const halves = p.pair ?? String(p.label).split(' + '), mine = halves.find(its), other = halves.find((l) => l !== mine);
    const o = mine && other && alone(other); if (!o || withoutMadeIds(o.markup) === withoutMadeIds(p.markup)) continue;
    const by = (c.controls ?? []).find((x) => x !== k && [x.label, x.prop].some((n) => n && other.startsWith(`${n}=`))); if (!by) continue;
    const value = other.slice(other.indexOf('=') + 1);
    if (by.type === 'BOOLEAN') return { label: by.label, on: value === 'true' };
    if (by.type === 'VARIANT') return { label: by.label, value };
  }
  return null;
}

// The options of a choice, less those that only repeat another: a second spelling of a size that draws as the first (small,
// beside sm), and one its Code Connect file gives no value that is another property's own (Success, in Progress and in
// Status), each drawn as its like.
function withoutRepeats(c, k, own, connect) {
  if (k.type !== 'VARIANT' || !c.renders?.length) return k;
  const word = (o) => String(o?.label ?? o), drew = (v) => { const m = own(v)?.markup; return m ? withoutMadeIds(m) : null; }, first = squash(k.default ?? '');
  const map = connect.find((x) => x.role === 'value' && x.values && squash(x.figma) === squash(k.label)), out = new Set();
  const all = (k.options ?? []).map(word), unsaid = map ? all.filter((v) => map.values[v] == null) : [];
  for (const [i, v] of all.entries()) {
    const m = squash(v) !== first && drew(v); if (!m) continue;
    const twin = all.find((w, j) => j !== i && !out.has(w) && sizeGroup(w) && sizeGroup(w) === sizeGroup(v) && drew(w) === m && (j < i || squash(w) === first));
    const theirs = unsaid.includes(v) && unsaid.some((w) => w !== v && drew(w) === m) && (c.controls ?? []).some((x) => x !== k && (x.options ?? []).some((o) => squash(word(o)) === squash(v)));
    if (twin || theirs) out.add(v);
  }
  return out.size ? { ...k, options: k.options.filter((o) => !out.has(word(o))) } : k;
}

// Whether a drawing shows these words, as its own text or in an attribute a person reads.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), re = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const shows = (markup, words) => new RegExp(`>\\s*${re(esc(words))}\\s*<|\\s(?:aria-label|placeholder|title|alt)="${re(esc(words).replace(/"/g, '&quot;'))}"`).test(stripStyles(markup));

// A control that waits for one the page does not have (a text for Figma's State, which the code says as invalid and warn)
// waited for ever: it was disabled and nothing could turn it on. A switch its build drew off another way is put back, so
// the text waits for that. Else it waits for the one option whose drawing brings its words, and with none, for nothing.
// → { controls, noControl }
// beside: the page's other rows (its slots and icons), which can be waited for too.
// connect: what its Code Connect file says (a text it writes at State=Error, where it writes invalid too, waits for invalid).
export function metWaits(c, { noControl = [], beside = [], connect = [] } = {}) {
  const controls = [...(c.controls ?? [])], base = c.renders?.[0], has = (l) => controls.some((k) => k.label === l) || beside.some((k) => k.label === l), look = (r) => withoutMadeIds(r?.markup ?? '');
  const back = new Set();
  for (const w of controls.flatMap((k) => k.onlyWith ?? [])) {
    const on = base?.props?.[w.label]; if (has(w.label) || typeof on !== 'boolean') continue;
    const other = c.renders.find((r) => r.label === `${w.label}=${!on}`), no = noControl.find((n) => n.label === w.label);
    if (!other || look(other) === look(base)) continue;
    controls.push({ label: w.label, type: 'BOOLEAN', default: on, ...(no?.at != null ? { at: no.at } : {}) }); back.add(w.label);
  }
  const still = [];
  const out = controls.map((k) => {
    if (!k.onlyWith?.some((w) => !has(w.label))) return k;
    const { onlyWith, ...rest } = k, kept = onlyWith.filter((w) => has(w.label)); if (kept.length) return { ...rest, onlyWith: kept };
    const when = onlyWith.flatMap((w) => connect.filter((x) => x.role === 'condition' && x.values && squash(x.figma) === squash(w.label) && squash(x.code) === squash(k.prop ?? k.label)));
    const same = when.flatMap((w) => connect.filter((x) => x.role === 'value' && x.values && x.code !== w.code && squash(x.figma) === squash(w.figma) && Object.keys(w.values).some((v) => String(x.values[v]) === 'true')));
    const turns = [...new Set(same.map((x) => controls.find((y) => y !== k && y.type === 'BOOLEAN' && squash(y.prop ?? y.label) === squash(x.code))).filter(Boolean))];
    if (turns.length === 1) return { ...rest, onlyWith: [{ label: turns[0].label, on: true }] };
    // A choice, not words, that its drawings show the same whatever it is set to: no control, as any other such one.
    const drew = k.type === 'TEXT' || !base ? [] : c.renders.filter((r) => [k.label, k.prop].some((n) => n && squash(r.label).startsWith(squash(`${n}=`))));
    if (drew.length && drew.every((r) => look(r) === look(base))) { still.push({ label: k.label, side: k.fromCode && !k.inFigma ? 'Code' : 'Figma', ...(k.prop && k.prop !== k.label ? { prop: k.prop } : {}), short: 'No change', why: 'Its own build drew the component the same way whatever this is set to', ...(k.at != null ? { at: k.at } : {}) }); return null; }
    const words = k.type === 'TEXT' && String(k.default ?? '').trim() ? String(k.default) : null; if (!words || !base || shows(base.markup, words)) return rest;
    const by = (x, v) => c.renders.some((r) => [x.label, x.prop].some((n) => n && squash(r.label) === squash(`${n}=${v}`)) && shows(r.markup, words));
    const on = controls.filter((x) => x !== k).flatMap((x) => (x.type === 'BOOLEAN' ? (!x.default && by(x, true) ? [{ label: x.label, on: true }] : []) : x.type === 'VARIANT' ? (x.options ?? []).map((o) => String(o?.label ?? o)).filter((o) => o !== String(x.default) && by(x, o)).map((value) => ({ label: x.label, value })) : []));
    return on.length === 1 ? { ...rest, onlyWith: on } : rest;
  });
  return { controls: out.filter(Boolean), noControl: [...noControl.filter((n) => !back.has(n.label)), ...still] };
}

// The options the component's Code Connect file writes on another one it holds (the size of a date field, in a date picker):
// a control each, drawn from the cases its build made of them, and what each drawing says of them put right (Figma's own
// value is none of what the example was drawn with). One that is not drawn says why.
//   inner: what the file writes there (innerOptions), given: what the component was drawn with as it opens ({ inner }).
//   → { controls, renders, pairs, noControl, codeInner }. A control's within: { tag, prop, sets }, what each of its options
//   gives the one inside. codeInner: what that one was given as it opens, and how the file spells each attribute.
export function innerControls(c, inner, { given = null, noControl = [] } = {}) {
  const same = { controls: c.controls ?? [], renders: c.renders, pairs: c.pairs, noControl, codeInner: null };
  const asked = [...(inner?.choices ?? []), ...(inner?.texts ?? [])].map((x) => ({ x, no: noControl.find((n) => (/^(Only in Figma|Not paired)$/.test(n.short) || (n.short === 'Set elsewhere' && x.sets)) && squash(n.label) === squash(x.label)) })).filter((a) => a.no);
  if (!asked.length || !given) return same;
  const none = (v) => v == null || v === false || v === '', like = (a, b) => (none(a) && none(b)) || String(a) === String(b);
  // One a control of its own says for some of its options only (State, whose Read-only is a switch): the rest, each drawn
  // another way, are set here, and with none of those left the reason stands.
  const base = c.renders?.[0] ?? { label: 'default', props: {}, markup: c.markup ?? '' }, look = (r) => withoutMadeIds(r?.markup ?? '');
  const caseOf = (x, o) => c.renders?.find((r) => r.label === `${x.label}=${o}`), mine = [], why = new Map();
  for (const { x, no } of asked.filter((a) => a.x.sets)) {
    const at = no.at != null ? { at: no.at } : {}, got = given.inner?.[x.tag], drawn = Object.keys(x.sets).filter((o) => caseOf(x, o));
    const partly = no.short === 'Set elsewhere';
    if (!got && !drawn.length) { if (!partly) why.set(no, ['Not shown', `The code writes this on ${x.tag}, and what the component was drawn with holds none`]); continue; }
    const opens = Object.keys(x.sets).find((o) => Object.entries(x.sets[o]).every(([k, v]) => like(got?.[k], v)))
      ?? (x.type === 'BOOLEAN' ? Object.keys(x.sets).find((o) => Object.values(x.sets[o]).some((v) => !none(v))) : null)
      ?? drawn.find((o) => look(caseOf(x, o)) === look(base)) ?? '';
    const still = [look(base), look(caseOf(x, opens) ?? base)];
    const options = Object.keys(x.sets).filter((o) => o === opens || (caseOf(x, o) && !(partly && still.includes(look(caseOf(x, o)))))), sets = Object.fromEntries(options.map((o) => [o, x.sets[o]]));
    if (options.length < 2 || (partly && opens === '')) { if (!partly) why.set(no, !c.renders ? ['No change', (x.type === 'BOOLEAN' && keptWords(x, base.markup)) || 'Its own build drew the component the same way whatever this is set to'] : ['Not drawn', `Its own build did not draw ${x.tag} with this set another way`]); continue; }
    mine.push(x.type === 'BOOLEAN' ? { label: x.label, type: 'BOOLEAN', default: opens === 'true', ...at, within: { tag: x.tag, sets } }
      : { label: x.label, type: 'VARIANT', default: opens, options: [...(opens === '' ? [{ label: '' }] : []), ...options.map((label) => ({ label }))], ...at, within: { tag: x.tag, sets } });
  }
  // A text opens on the words really shown: the example's, else those a choice of it brings with it (a note, shown).
  // Only what a person can reach on the page: as it opens, one choice of a control, or two together.
  const all = [...(c.controls ?? []), ...mine], halves = (r) => r.pair ?? String(r.label).split(' + ');
  const word = (l) => all.some((k) => [k.label, k.prop].some((n) => n && String(l).toLowerCase().startsWith(`${n}=`.toLowerCase())) && (!k.within?.sets || Object.keys(k.within.sets).some((o) => l === `${k.label}=${o}`)));
  const drawings = [base, ...(c.renders ?? []).slice(1).filter((r) => word(r.label)), ...(c.pairs ?? []).filter((r) => halves(r).every(word))];
  for (const { x, no } of asked.filter((a) => a.x.prop)) {
    const got = given.inner?.[x.tag], own = typeof got?.[x.prop] === 'string' && got[x.prop].trim() ? got[x.prop] : null;
    if (!got) { why.set(no, ['Not shown', `The code writes this on ${x.tag}, and what the component was drawn with holds none`]); continue; }
    const words = own ?? x.words, seen = words.trim() ? drawings.filter((r) => shows(r.markup, words)) : [];
    // Words the component takes itself and hands on (invalidText, to its field): the control of its own already sets them.
    const its = own && (c.controls ?? []).find((k) => k.type === 'TEXT' && (k.prop ?? k.label) === x.prop && !k.within && given.props?.[x.prop] === own);
    if (!seen.length && its) { why.set(no, ['Set elsewhere', `The code says this with ${its.label}, so it is set there`]); continue; }
    if (!seen.length) { why.set(no, ['Not shown', `The code writes this on ${x.tag}, and no drawing of it shows these words`]); continue; }
    // Shown only once a switch is on (the words of a warning, with warn), or a choice is at one value: it waits for that.
    const waits = (x.onlyWith ?? []).filter((w) => all.some((k) => k.label === w.label && k.type === 'BOOLEAN'));
    const by = (k, v) => seen.some((r) => [k.label, k.prop].some((n) => n && squash(r.label) === squash(`${n}=${v}`)));
    const on = waits.length || shows(base.markup, words) ? [] : all.flatMap((k) => (k.type === 'BOOLEAN' ? (!k.default && by(k, true) ? [{ label: k.label, on: true }] : []) : k.type === 'VARIANT' ? (k.options ?? []).map((o) => String(o?.label ?? o)).filter((o) => o !== String(k.default) && by(k, o)).map((value) => ({ label: k.label, value })) : []));
    const onlyWith = waits.length ? waits : on.length === 1 ? on : [];
    mine.push({ label: x.label, type: 'TEXT', default: words, ...(no.at != null ? { at: no.at } : {}), ...(onlyWith.length ? { onlyWith } : {}), within: { tag: x.tag, prop: x.prop } });
  }
  const left = noControl.filter((n) => !mine.some((k) => k.label === n.label)).map((n) => (why.has(n) ? { ...n, short: why.get(n)[0], why: why.get(n)[1] } : n));
  if (!mine.length) return { ...same, noControl: left };
  // What each drawing holds of them: the option it was made for, else what the example opens on.
  const said = (r, ls) => ({ ...r, props: { ...r.props, ...Object.fromEntries(mine.map((k) => {
    const o = k.within.sets && Object.keys(k.within.sets).find((v) => ls.includes(`${k.label}=${v}`));
    return [k.label, o == null ? k.default : k.type === 'BOOLEAN' ? o === 'true' : o];
  })) } });
  const codeInner = {};
  for (const k of mine) {
    const at = (codeInner[k.within.tag] ??= { given: {} }), codes = k.within.prop ? [k.within.prop] : [...new Set(Object.values(k.within.sets).flatMap((s) => Object.keys(s)))];
    for (const code of codes) { const v = given.inner?.[k.within.tag]?.[code], attr = inner.attrs?.[k.within.tag]?.[code]; if (v != null) at.given[code] = v; if (attr) (at.attrs ??= {})[code] = attr; }
  }
  // Two together, one of them what it opens on already, is the other alone: no mix.
  const rest = mine.map((k) => `${k.label}=${k.default}`);
  const pairs = c.pairs?.filter((r) => !halves(r).some((l) => rest.includes(l))).map((r) => said(r, halves(r)));
  return { controls: [...(c.controls ?? []), ...mine], renders: c.renders?.map((r) => said(r, [r.label])), pairs, noControl: left, codeInner };
}

// What Figma says may go in a slot: the components it prefers, first in the list, and only those when it says so.
function slotRules(c, label) {
  const s = (c.slots ?? []).find((x) => squash(x.name) === squash(label));
  if (!s) return {};
  const names = (s.preferred ?? []).filter(Boolean);
  return { ...(names.length ? { preferred: names } : {}), ...(s.preferredOnly && names.length ? { only: true } : {}) };
}

// The names a component is given its props by. A prop spelt ariaLabel with no attribute of its own (React) is never the
// aria-label every element takes: one given that was not given this.
export const declaredNames = (api) => (api?.props ?? []).flatMap((x) => (/^aria[A-Z]/.test(x.name) && !x.attr ? [x.name, x.name.replace(/[A-Z]/g, (l) => '-' + l.toLowerCase())] : [x.name]));
// What a web component was given, by the names its code declares. A page holds an attribute in lower case (imgsrc), and a
// code that sets that as a property sets nothing: imgSrc is the one it reads. A name of its own, or with a dash, stays.
export function asDeclared(given, api) {
  if (!given?.props || !String(api?.tag ?? '').includes('-')) return given;
  const names = (api.props ?? []).map((x) => x.name), own = (k) => (names.includes(k) || k.includes('-') ? k : names.find((n) => n.toLowerCase() === k.toLowerCase()) ?? k), props = {};
  for (const [k, v] of Object.entries(given.props)) if (own(k) === k || !Object.hasOwn(given.props, own(k))) props[own(k)] = v;
  return { ...given, props };
}
// A control opens on what the first drawing was given: a dialog's page draws it open, so its Open switch opens on, and a
// tile's kind on the one it was drawn in, whatever the code's own default. Only a control the case does not name itself.
// names: the props the code declares, so one given under a name that is a prop of its own (aria-label, beside the ariaLabel
// it replaced) is never taken for the other. A choice that stood on Not set, for want of a default in the code, loses that
// choice once the drawing says what it stands on: no drawing was ever made for it.
export function openAsDrawn(controls = [], renders = [], given = {}, names = []) {
  const said = (o) => String(o?.label ?? o);
  return opened(controls, renders, given, names).map((k, i) => (k.type === 'VARIANT' && !k.number && controls[i].default === '' && k.default !== '' && (k.options ?? []).some((o) => said(o) === '')
    ? { ...k, options: k.options.filter((o) => said(o) !== '') } : k));
}
function opened(controls, renders, given, names) {
  const base = renders?.[0], sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  return controls.map((k) => {
    if (!base && k.type !== 'TEXT') return k;
    const name = Object.keys(given ?? {}).find((p) => sq(p) === sq(k.prop ?? k.label) && (p === k.prop || !names.includes(k.prop) || !names.includes(p))), v = given?.[name];
    // A text the component was given in other words than Figma's, or its own name: the words it was drawn with.
    if (k.type === 'TEXT') return k.prop && typeof v === 'string' && v !== k.default ? { ...k, default: v } : k;
    if (!/^(BOOLEAN|VARIANT)$/.test(k.type)) return k;
    // The code's own switch, given the other way by its example (a dialog its story opens).
    if (k.type === 'BOOLEAN' && k.fromCode && k.prop === name && typeof v === 'boolean' && v !== !!k.default) return { ...k, default: v };
    // A number opens on the one it was drawn with, beside those its build drew.
    const num = k.number ? base.props?.[k.label] ?? (/^-?\d+(\.\d+)?$/.test(String(v ?? '')) ? v : null) : null;
    if (k.number && (num != null || k.label in (base.props ?? {}))) {
      const has = renders.map((r) => r.props?.[k.label]).filter((x) => x != null).map(String), at = String(num ?? '');
      return { ...k, default: at, options: [...new Set([at, ...has])].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a - b)).map((label) => ({ label })) };
    }
    if (k.label in (base.props ?? {})) {
      // Drawn at a choice of its own: opened there, never at the code's default (a bar drawn Success, its code starting active).
      const at = k.type === 'VARIANT' && !k.onlyWith?.length ? (k.options ?? []).map((x) => x?.label ?? x).find((x) => sq(x) === sq(base.props[k.label])) : undefined;
      // Drawn at a word its file writes and the code lists nowhere (md, where the code lists sm alone): that is one of its options.
      if (at === undefined && k.type === 'VARIANT' && k.fromCode && !k.onlyWith?.length && (k.options ?? []).length && typeof v === 'string' && v && sq(v) === sq(base.props[k.label])) return { ...k, default: v, options: [{ label: v }, ...k.options] };
      return at !== undefined && sq(at) !== sq(k.default ?? '') ? { ...k, default: at } : k;
    }
    if (name === undefined || v == null) return k;
    if (k.type === 'BOOLEAN') return typeof v === 'boolean' && v !== !!k.default ? { ...k, default: v } : k;
    const o = (k.options ?? []).map((x) => x?.label ?? x).find((x) => sq(x) === sq(v));
    return o !== undefined && String(o) !== String(k.default) ? { ...k, default: o } : k;
  });
}

// A Figma value the code has no word for (64px, where its sizes are xs to xl) set nothing: the component drew the value
// it was given instead, else its own default. Each case standing at such a value says the one it drew. A case drawn for
// that very value stays as it is named. by: what each case was given ({ label: { props } }), and own: the code's own defaults
// ({ prop: value }): with those, a value both sides have but the file never hands over (Figma's Left, where it writes only
// Right) says what was drawn too. → renders
export function drawnValues(controls = [], renders = [], given = {}, by = null, own = {}) {
  const base = renders?.[0], sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!base) return renders;
  const to = {};
  for (const k of controls) {
    const was = base.props?.[k.label], options = (k.options ?? []).map((o) => String(o?.label ?? o));
    if (k.type !== 'VARIANT' || !k.fromCode || was === undefined || options.some((o) => sq(o) === sq(was))) continue;
    const name = Object.keys(given ?? {}).find((p) => sq(p) === sq(k.prop ?? k.label)), got = given?.[name] ?? k.default;
    const o = options.find((x) => sq(x) === sq(got ?? ''));
    if (o !== undefined) to[k.label] = { was, o };
  }
  const drew = (r) => {
    if (!by?.[r.label]?.props) return {};
    const out = {};
    // Named as the code names it, beside a control of Figma's name (toggled, beside Toggled): what the case gave that very
    // prop, never what Figma's says.
    for (const k of controls) if (k.ownName) out[k.label] = by[r.label].props[k.prop] ?? k.default;
    for (const k of controls) {
      if (k.type !== 'VARIANT' || !k.fromCode || r.props?.[k.label] === undefined || (by[r.label].left ?? []).includes(k.prop)) continue;
      // A case that asks for the code's own prop, which its story hands to a part of it (a tab list's activation), drew it.
      if (!Object.hasOwn(by[r.label].props, k.prop) && r.label === `${k.prop}=${r.props[k.label]}`) continue;
      const got = by[r.label].props[k.prop] ?? own[k.prop], o = (k.options ?? []).map((x) => String(x?.label ?? x)).find((x) => sq(x) === sq(got ?? ''));
      if (o !== undefined && sq(o) !== sq(r.props[k.label])) out[k.label] = o;
    }
    return out;
  };
  if (!Object.keys(to).length && !by) return renders;
  return renders.map((r) => ({ ...r, props: { ...r.props, ...Object.fromEntries(Object.entries(to).filter(([l, x]) => r.props?.[l] === x.was).map(([l, x]) => [l, x.o])), ...drew(r) } }));
}

// What a case was given that the first drawing was not (a bar at 25% is value={25}, a tag with an icon is given one), so
// the code beside the preview gives it too: { props: { name: value, or null for one taken away }, left: [a prop given
// something that is no data] } | null for nothing. Only props the code declares, never a handler.
// A state every form element of HTML takes, which the code hands through and may list nowhere (checked).
const HTML_STATE = /^(checked|disabled|readOnly|required|selected|open)$/;
export function caseCode(c, first, given) {
  if (!first?.props || !given?.props || !c?.api?.props?.length) return null;
  const has = (n) => (c.api.props.some((p) => p.name === n) && !/^on[A-Z]/.test(n)) || /^aria-[a-z]+$/.test(n), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), props = {};
  for (const [k, v] of Object.entries(given.props)) if ((has(k) || (HTML_STATE.test(k) && typeof v === 'boolean')) && !same(v, first.props[k])) props[k] = v;
  for (const k of [...Object.keys(first.props), ...(first.left ?? [])]) if ((has(k) || k === 'children') && !Object.hasOwn(given.props, k) && !(given.left ?? []).includes(k)) props[k] = null;
  const left = (given.left ?? []).filter((k) => (has(k) || k === 'children') && !(first.left ?? []).includes(k));
  return Object.keys(props).length || left.length ? { ...(Object.keys(props).length ? { props } : {}), ...(left.length ? { left } : {}) } : null;
}

// Of the controls the component was given nothing for (neverGiven), each choice opens on "Not set": standing on its first
// option, it showed one the drawing never had, and choosing that very option changed nothing.
export function unsetChoices(controls = [], unset = []) {
  return controls.map((k) => (k.type === 'VARIANT' && unset.includes(k.label) && (k.options ?? []).length && !k.options.some((o) => String(o?.label ?? o) === '')
    ? { ...k, default: '', options: [{ label: '' }, ...k.options] } : k));
}

// Two options drawn together say of the code's own switches what the component was really given (a dialog its story opens,
// whatever the case says), so the code beside them says it too. The two chosen keep what was chosen. by: what each was
// given ({ label: { props } }) → pairs
export function pairsAsGiven(pairs = [], controls = [], by = {}) {
  return pairs.map((r) => {
    const got = by?.[r.label]?.props, props = { ...r.props }; if (!got) return r;
    for (const k of controls) if (k.type === 'BOOLEAN' && k.fromCode && typeof got[k.prop] === 'boolean' && typeof props[k.label] === 'boolean' && !(r.pair ?? []).some((x) => String(x).startsWith(`${k.prop}=`) || String(x).startsWith(`${k.label}=`))) props[k.label] = got[k.prop];
    return { ...r, props };
  });
}

// The pairs a person can reach on the page: one that sets a property no control sets (Figma's own Style, which the code
// has under no name) can be neither chosen nor held to anything, so it is not kept. base: the first case's props.
export function reachablePairs(pairs = [], controls = [], base = {}) {
  const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, ''), has = new Set(controls.flatMap((k) => [k.label, k.prop].filter(Boolean)).map(sq));
  // A yes or a no is never set by a text of the same name (Title, for the words of title).
  const by = (k) => controls.filter((c) => [c.label, c.prop].filter(Boolean).some((n) => sq(n) === sq(k)));
  const words = (k, v) => typeof v === 'boolean' && by(k).length > 0 && by(k).every((c) => c.type === 'TEXT' || (!c.type && c.kind));
  // A choice as its control spells it (Extra small is xs): one the control does not offer cannot be chosen.
  const spelt = (k, v) => {
    const c = by(k).find((x) => x.type === 'VARIANT' && (x.options ?? []).length); if (!c || String(v) === String(base[k])) return v;
    const all = c.options.map((o) => String(o?.label ?? o)), g = sizeGroup(v);
    return all.find((o) => sq(o) === sq(v)) ?? (g ? all.find((o) => sizeGroup(o) === g) : undefined) ?? (typeof v === 'string' ? null : v);
  };
  return pairs.filter((r) => Object.entries(r.props ?? {}).every(([k, v]) => String(v) === String(base[k]) || (has.has(sq(k)) && !words(k, v))))
    .map((r) => ({ ...r, props: Object.fromEntries(Object.entries(r.props ?? {}).map(([k, v]) => [k, spelt(k, v)])) })).filter((r) => Object.values(r.props).every((v) => v !== null));
}

// Whether a value the component was given, in no list of its props, is one it takes from what it is built on (align, for a
// tip drawn as a popover): a value that turns something on or names a choice. Never one of Figma's own names, a mark for a
// test or a value that says nothing. defs: the props Figma gives it.
export const handedOn = (name, value, defs = {}) => /^[a-z][a-zA-Z]*$/.test(name) && !/^(class|className|style|id|children|key|ref|name)$/.test(name) && !/test/i.test(name)
  && (value === true || (typeof value === 'string' && /^[a-z][\w-]*$/.test(value))) && !Object.keys(defs).some((k) => squash(clean(k)) === squash(name));
// Whether a value the component was given is on the drawing as an attribute of that name (a link's href, handed through to
// its element and in no list of its props): the code beside the preview says it too, or it would draw something else.
export function onElement(markup, name, value) {
  // A bare one, by a name no prop has (rail-mode), said as it stands on the component's own element.
  if (markup && value === true && /^[a-z]+(-[a-z]+)+$/.test(name)) return new RegExp(`\\s${name}=""`).test(/^\s*<[^>]*>/.exec(String(markup))?.[0] ?? '');
  if (!markup || !/^[a-z][a-z-]*$/i.test(name) || /^(class|classname|style|id|children|key|ref)$/i.test(name) || !/^(string|number)$/.test(typeof value) || value === '') return false;
  return String(markup).includes(` ${name.toLowerCase()}="${String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
}

// The code's own props the first drawing was not given: a control shows something the component never got (its first option,
// its name as words, an "off" that is not the same as saying nothing), so the code beside the preview leaves it out until a
// person sets it. A choice or a switch with a default of its own is that default, said or not; a text's control may stand at
// other words than its default. One the code requires is left to the product by the code beside the preview. given: { props, left } as the harness kept them. → [the control's label]
export function neverGiven(controls = [], api = null, given = null) {
  if (!given?.props || !api?.props?.length) return [];
  const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, ''), got = new Set([...Object.keys(given.props).filter((k) => given.props[k] != null), ...(given.left ?? [])].map(sq));
  return controls.filter((k) => {
    // One with a starting value beside it (checked, defaultChecked), given at all, takes over, and the starting value
    // shows nothing, whatever its default.
    const starts = k.type === 'BOOLEAN' && api.props.some((x) => sq(x.name) === 'default' + sq(k.prop ?? ''));
    // A choice Figma has too, whose resting value the code has no word for (Neutral, for no class at all): nothing was given.
    if (k.inFigma && k.fromCode && k.type === 'VARIANT' && !k.number) { const at = Object.keys(given.props).find((n) => sq(n) === sq(k.prop)), v = given.props[at]; return (v == null || v === '') && !(given.left ?? []).some((n) => sq(n) === sq(k.prop)) && api.props.some((x) => x.name === k.prop && x.default == null && !x.required); }
    if (!k.fromCode || !k.prop || k.showsPart || k.inFigma || !/^(TEXT|VARIANT|BOOLEAN)$/.test(k.type)) return false;
    // Given under a name that is a prop of its own, it was the other that was given.
    if (got.has(sq(k.prop)) && !(![...Object.keys(given.props), ...(given.left ?? [])].includes(k.prop) && declaredNames(api).some((n) => n !== k.prop && sq(n) === sq(k.prop) && given.props[n] != null))) return false;
    const p = api.props.find((x) => x.name === k.prop);
    return !!p && (starts || k.type === 'TEXT' || p.default == null);
  }).map((k) => k.label);
}

// The words its Code Connect file writes between its tags, when it drew without them (a label of its own took their
// place): left out of the code as well, until a person writes some. said(words) → whether the first drawing says them.
export function unsaidWords(c, given, said) {
  if (c.api?.syntax === 'jsx' || given?.text || given?.left?.includes('children') || typeof given?.props?.children === 'string') return [];
  const at = (c.codeConnect?.props ?? []).filter((x) => x.role === 'value' && x.slot && x.code === 'default' && x.kind === 'string').map((x) => x.figma.toLowerCase());
  return (c.controls ?? []).filter((k) => k.type === 'TEXT' && !k.fromCode && k.default && at.includes(k.label.toLowerCase()) && !said(String(k.default))).map((k) => k.label);
}

// Each case drawn without one of those choices stands at "Not set" too, never at Figma's word for it, so the page finds it.
export function unsetCases(renders = [], controls = [], unset = [], by = {}) {
  const keys = controls.filter((k) => k.inFigma && unset.includes(k.label));
  return keys.length ? renders.map((r) => { const got = by?.[r.label]?.props; return got ? { ...r, props: { ...r.props, ...Object.fromEntries(keys.filter((k) => k.label in (r.props ?? {}) && (got[k.prop] == null || got[k.prop] === '')).map((k) => [k.label, ''])) } } : r; }) : renders;
}

// Every prop of a component, from Figma and from its code, and whether the page has a control for it or says why not.
// → [{ label, side, control: boolean, why: string | null }], the ones with neither left with why null
export function propsAnswered(c, { defs = {} } = {}) {
  const have = [...(c.controls ?? []), ...(c.fills ?? [])], names = have.flatMap((k) => [k.label, k.prop, k.slot].filter(Boolean));
  const why = (label) => (c.noControl ?? []).find((k) => squash(k.label) === squash(label))?.why ?? ((c.unbuilt ?? []).some((k) => squash(k.label) === squash(label)) ? 'Not in code' : null);
  const out = [];
  for (const [k, d] of Object.entries(defs)) if (d) { const label = clean(k), control = names.some((n) => squash(n) === squash(label)); out.push({ label, side: 'Figma', control, why: control ? null : why(label) }); }
  const props = c.api?.props ?? c.codeOnly?.props ?? [];
  for (const p of props) {
    const name = typeof p === 'string' ? p : p.name, control = !!figmaPropFor(names, name, props.map((x) => (typeof x === 'string' ? x : x.name)));
    // A name both sides have is one prop, already answered above.
    if (out.some((x) => squash(x.label) === squash(name))) continue;
    // What goes between its tags is its default slot, answered as that slot is.
    if (name === 'children' && (c.api?.slots ?? []).includes('default')) { const at = have.some((k) => k.slot === 'default'); out.push({ label: name, side: 'Code', control: at, why: at ? null : why('Content') ?? 'its words are a text control' }); continue; }
    out.push({ label: name, side: 'Code', control, why: control ? null : why(name) ?? ((c.noControl ?? []).some((x) => x.prop === name) || figmaPropFor((c.noControl ?? []).map((x) => x.label), name) ? 'said by its Figma name' : null) });
  }
  return out;
}
