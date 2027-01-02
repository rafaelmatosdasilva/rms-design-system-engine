// ui-catalog.mjs - the design system as a component catalog for UI generators, and a checker for
// what they generate.
//
// A generator (an AI agent, a small model in the browser, a template tool) can only compose real
// design-system UI if it is told exactly what exists, and its output is checked every time.
//   • buildCatalog()  - one entry per component, from the contracts (Figma) and, when fresh, the
//                       code snapshot: its props with their allowed values and defaults, the code
//                       prop names (and the code's own values, with the wrong names an agent will guess), which components it may contain, what never goes with it, its
//                       status, and what the code renders (size, target size, per-state values). Written as contracts/catalog.json, and as an aligned table in
//                       llms.txt (small models read aligned tables far better than JSON Schema).
//   • checkUi()       - a deterministic, prompt-blind checker for a generated UI. It applies one
//                       written definition of valid output, never repairs and never adds anything,
//                       and reports every finding by name. The count is the quality score.
//
// Pure: no I/O. contract-gen.mjs writes the catalog; ui-check.mjs is the command.

import { rejectedNames, rightFor } from './prop-vocabulary.mjs';
import { rejectedFrom } from './invented.mjs';
import { otherNames } from './prop-concepts.mjs';
import { a2uiMessages } from './a2ui-catalog.mjs';
import { codePairs, pairWhy } from './never-together.mjs';
import { noteFired } from './check-fires.mjs';
import { notRead, takesName, takesValue, valueWords } from './open-lists.mjs';
import { offered, retiredLine } from './retired-props.mjs';
import { partNamed } from './part-groups.mjs';
import { aloneWords } from './part-words.mjs';

const flat = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const STATE_PROP = /^(state|states|interaction)$/i;
const TYPE = { enum: 'enum', boolean: 'boolean', text: 'text', instance: 'slot', children: 'children' };

// A real use of the component, as the code writes it: its tag in a JSX, Vue or Svelte file (<Chip size="M" />), its
// custom element's tag in markup or a script's template (<acme-chip size="m">, an Angular or a Lit template), else the
// opening tag of an element with its class in markup; one line, the first in a product's code before the system's own
// (a story, a page), never its own definition. files: [{ file, text, product }]. → { code, file, line } | null.
// check(code, { file, name }) → [why]: what makes a line one not to show (example-system.mjs usageProblems: a prop the
// component does not have, a value it does not take, a value by hand where a token holds it, an inline style, a value
// in brackets). Each candidate is held to it, the first with nothing to say is taken, and none is shown rather than one
// written off the system: an agent copies the line it is shown.
export function realExample(name, cls, files, { own = null, check = null } = {}) {
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tag = name.charAt(0).toUpperCase() + name.slice(1);
  const tagRe = new RegExp(`<${esc(tag)}(?=[\\s/>])[^<>]*?(?:\\/>|>[^<>\\n]{0,60}<\\/${esc(tag)}>)`, 'g');
  // A custom element's tag: the component's name in kebab case, after a prefix of one to four letters (acme-chip).
  const kebab = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  const elRe = new RegExp(`<([a-z]{1,4}-${esc(kebab)})(?=[\\s/>])[^<>]*?(?:\\/>|>[^<>\\n]{0,60}<\\/\\1>|>)`, 'g');
  const c = cls ? String(cls).replace(/^\./, '') : null;
  const classRe = c ? new RegExp(`<[a-z][\\w-]*\\s[^<>]*\\bclass(?:Name)?=["'][^"']*(?<![\\w-])${esc(c)}(?![\\w-])[^"']*["'][^<>]*>`, 'g') : null;
  const order = [...(files ?? [])].sort((a, b) => (b.product ? 1 : 0) - (a.product ? 1 : 0));
  const squash = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const { file, text } of order) {
    if ((own && file === own) || squash(file.split('/').pop().replace(/\.[^.]+$/, '')) === squash(name)) continue;   // its own definition
    const src = String(text ?? '');
    // Its tag first, then its custom element's, then its class, as each is found in the file.
    const found = [
      ...(/\.(jsx|tsx|vue|svelte|mdx)$/i.test(file) ? [...src.matchAll(tagRe)] : []),
      ...(/\.(html?|vue|jsx|tsx|[mc]?[jt]s)$/i.test(file) ? [...src.matchAll(elRe)] : []),
      ...(classRe && /\.(html?|vue|svelte|jsx|tsx)$/i.test(file) ? [...src.matchAll(classRe)] : []),
    ];
    for (const m of found) {
      if (m[0].length > 200 || m[0].includes('\n')) continue;
      if (check && check(m[0], { file, name }).length) continue;   // written off the system: never the one shown
      return { code: m[0], file, line: src.slice(0, m.index).split('\n').length };
    }
  }
  return null;
}

// The code's own props as the catalog writes them.
function codeProps(given) {
  const out = {};
  for (const [pn, pe] of Object.entries(given ?? {})) {
    if (STATE_PROP.test(pn)) continue;
    const t = String(pe?.type ?? '').toLowerCase();
    const e = { type: Array.isArray(pe?.options) && pe.options.length ? 'enum' : /bool/.test(t) ? 'boolean' : 'text', codeName: pn };
    if (e.type === 'enum') { e.values = pe.options.map(String); if (pe.open) e.open = pe.open; }
    if (pe?.default != null && pe.default !== '') e.default = pe.default;
    if (pe?.retiredValues) e.retiredValues = pe.retiredValues;
    out[pn] = e;
  }
  return out;
}

// built: [{ name, contract }] (contract-gen). code: the code snapshot (optional, fresh only).
// selectorFor: (name) → the component's selector (optional). examples: { name: realExample(…) } (optional).
// `invented`: the names agents actually invented here (invented.mjs). Merged into each prop's rejected table, so an
// agent reads what this project's agents got wrong beside the real values, instead of finding out after writing.
export function buildCatalog(built, { code = null, selectorFor = null, examples = {}, invented = null, builtFrom = {} } = {}) {
  const names = new Set(built.map((b) => b.name));
  const components = {};
  for (const { name, contract: c } of built) {
    const props = {};
    // A prop or a value the code marks as retired is kept apart: never offered, and a use of it answered with what
    // replaces it (retired-props.mjs).
    const whole = code?.api?.[name], api = whole && { ...whole, props: offered(whole.props) }, retiredProps = {};
    const gone = (key, codeName = key) => { const r = whole?.props?.[codeName]?.retired; if (r) retiredProps[key] = { ...(key !== codeName ? { codeName } : {}), ...r }; return !!r; };
    const goneValues = (e, codeName, map = {}) => {
      const left = whole?.props?.[codeName]?.retiredValues;
      if (!left || !e.values) return;
      const same = (v) => Object.keys(left).find((x) => String(map[v] ?? v) === x) ?? Object.keys(left).find((x) => flat(x) === flat(v));
      const out = {}; for (const v of e.values) { const x = same(v); if (x) { const to = left[x].useInstead; out[v] = { ...left[x], ...(to ? { useInstead: e.values.find((y) => String(map[y] ?? y) === to) ?? e.values.find((y) => flat(y) === flat(to)) ?? to } : {}) }; } }
      for (const x of Object.keys(left)) if (!Object.keys(out).some((v) => same(v) === x)) out[x] = left[x];
      e.retiredValues = out; e.values = e.values.filter((v) => !(v in out));
    };
    const codeNames = new Map(Object.keys(whole?.props ?? {}).map((k) => [flat(k), k]));
    for (const p of c.props ?? []) {
      if (STATE_PROP.test(p.name)) continue;   // interaction states are the component's, not a generator's choice
      const e = { type: TYPE[p.type] ?? 'text' };
      if (Array.isArray(p.options) && p.options.length) e.values = p.options;
      if (p.default != null && p.default !== '' && e.type !== 'slot' && e.type !== 'children') e.default = p.default;   // a slot's default is a Figma node id
      if (p.slot) e.slot = p.slot;
      if (p.description) e.description = p.description;
      const bound = p.bindings?.code?.attribute;
      const codeName = typeof bound === 'string' ? bound : (api?.codeConnect?.[p.name] ?? codeNames.get(p.name.toLowerCase().replace(/[^a-z0-9]/g, '')));
      if (codeName && gone(p.name, codeName)) continue;
      if (codeName) { e.codeName = codeName; goneValues(e, codeName, p.bindings?.code?.valueMap); }
      // the code's own values when it names them differently (a parity difference the props gate reports),
      // and the wrong names an agent will guess, each with the right one.
      if (e.type === 'enum' && e.values) {
        const codeValues = codeName && Array.isArray(api?.props?.[codeName]?.options) ? api.props[codeName].options.map(String) : [];
        // What its type takes besides (any other text), as the code writes it.
        const open = codeName && api?.props?.[codeName]?.open; if (open) e.open = open;
        if (codeValues.length && (codeValues.length !== e.values.length || codeValues.some((v, i) => v !== String(e.values[i])))) e.codeValues = codeValues;
        // What words alone would reject, then what agents here actually wrote: the second is the one worth having,
        // so it wins where both name the same wrong word.
        const rejected = { ...rejectedNames({ figma: e.values.map(String), code: codeValues }), ...(invented ? rejectedFrom(invented, name, p.name) : {}) };
        if (Object.keys(rejected).length) e.rejected = rejected;
      }
      props[p.name] = e;
    }
    // No Figma props (a system read from its code alone): the code's own, as its file declares them.
    if (!(c.props ?? []).length) {
      Object.assign(props, codeProps(api?.props));
    }
    // The code's props Figma has no property for (a variant, a full-width switch): an agent writing the component passes them, so
    // they are listed as the code names them and checked, never guessed.
    if ((c.props ?? []).length) {
      const mapped = new Set(Object.values(props).map((e) => e.codeName).filter(Boolean));
      for (const [pn, pe] of Object.entries(api?.props ?? {})) {
        if (STATE_PROP.test(pn) || mapped.has(pn) || props[pn]) continue;
        const t = String(pe?.type ?? '').toLowerCase();
        if (/array|object|func|symbol/.test(t)) continue;
        const e = { type: Array.isArray(pe?.options) && pe.options.length ? 'enum' : /bool/.test(t) ? 'boolean' : 'text', codeName: pn, codeOnly: true };
        if (e.type === 'enum') { e.values = pe.options.map(String); if (pe.open) e.open = pe.open; }
        if (pe?.default != null && pe.default !== '') e.default = pe.default;
        if (pe?.description) e.description = String(pe.description);
        if (pe?.retiredValues) e.retiredValues = pe.retiredValues;
        props[pn] = e;
      }
    }
    for (const n of Object.keys(whole?.props ?? {})) if (!STATE_PROP.test(n) && !Object.values(retiredProps).some((r) => r.codeName === n)) gone(n);
    const rel = c.relationships ?? {};
    const inCode = Object.entries(code?.nesting?.[name]?.contains ?? {}).filter(([k, v]) => names.has(k) && (v.renderedIn?.length || v.inSource)).map(([k]) => k);
    const children = [...new Set([...(rel.composesWith ?? []), ...inCode, ...(builtFrom?.[name]?.uses ?? []).filter((k) => names.has(k))])].filter((k) => k !== name);
    const entry = { description: String(c.description ?? '').replace(/\s+/g, ' ').trim() };
    if (selectorFor) entry.selector = selectorFor(name) ?? undefined;
    // The names an agent will guess for each prop's idea (text for label, kind for variant), which this component
    // does not use: a guess is then answered with the system's own name (prop-concepts.mjs).
    const ownNames = Object.entries(props).flatMap(([k, e]) => [k, e.codeName].filter(Boolean));
    for (const [k, e] of Object.entries(props)) { const o = otherNames(e.codeName ?? k, ownNames); if (o.length) e.otherNames = o; }
    entry.props = props;
    if (Object.keys(retiredProps).length) entry.retiredProps = retiredProps;
    // Whether that is every prop it takes, and what it takes beside them (prop-reach.mjs).
    if (api?.propList) {
      // A prop the lists above leave out (one that takes a list or an object) is still one it takes.
      const listed = new Set(Object.entries(props).flatMap(([k, e]) => [k, e.codeName]));
      const more = [...new Set([...(api.propList.names ?? []), ...Object.keys(api.props ?? {}).filter((n) => !listed.has(n) && !STATE_PROP.test(n))])];
      entry.propList = { ...api.propList, ...(more.length ? { names: more } : {}) };
    }
    if (children.length) entry.children = children;
    if (rel.neverCombineWith?.length) entry.neverCombineWith = rel.neverCombineWith;
    // The option pairs it never takes, each in Figma's words and the code's (never-together.mjs).
    if (c.neverTogether?.length) entry.neverTogether = codePairs(entry, c.neverTogether);
    // How it sits beside others, as the team approved it (side-by-side.mjs).
    if (c.placement?.length) entry.placement = c.placement;
    // What it leaves its builders to decide alone, and its free inputs (contract-silence.mjs, restyle-openness.mjs).
    if (c.leftOpen?.length) entry.leftOpen = c.leftOpen.map((s) => s.said);
    if (c.restyle?.free?.length) entry.freeInputs = c.restyle.free.map((f) => ({ prop: f.prop, kind: f.kind, ...(f.why ? { why: f.why } : {}) }));
    if (c.status?.state && c.status.state !== 'current') entry.status = c.status.state;
    // What to use instead: the team's guidance, else, for one being retired, what replaces it (decision-status.mjs).
    if (c.useInstead?.length) entry.useInstead = c.useInstead;
    else if (c.status?.state === 'deprecated' && c.status.supersededBy) entry.useInstead = [c.status.supersededBy];
    if (c.whenNotToUse) entry.whenNotToUse = c.whenNotToUse;
    const rendered = renderedFacts(code?.components?.[name], c.semantics, c.accessibility);
    if (rendered) entry.rendered = rendered;
    if (examples[name]) entry.example = examples[name];
    // Made of named parts: each part with its call, its props as this catalog writes them, and what it goes inside.
    if (c.group) entry.group = { ...c.group, parts: c.group.parts.map((p) => ({ ...p, ...(p.props ? { props: Object.fromEntries(Object.entries(codeProps(p.props)).map(([n, e]) => [n, p.props[n].required ? { ...e, required: true } : e])) } : {}) })) };
    if (c.partOf && c.part) { entry.partOf = c.partOf; entry.part = c.part; entry.call = c.source?.code?.tag ?? name; }
    components[name] = entry;
  }
  return {
    $description: 'Design-system component catalog for UI generators. Generated by rms-design-system-engine from Figma and the code; do not edit by hand. Check generated UI with ui-check.mjs.',
    rules: RULES,
    components,
  };
}

// What the code renders, for a generator that builds a screen around the component: its size as
// found on a real page, whether a control reaches the 24×24 target size (WCAG 2.5.8), and what each
// state changes, by token where the code uses one. Only real instances count: a bare or hidden copy
// takes the size of its test host, not its own.
const INTERACTIVE = /^(button|a|input|select|textarea|summary|link|checkbox|radio|switch|tab|menuitem|option|slider|combobox|textbox|spinbutton)$/i;
function renderedFacts(c, semantics, accessibility = null) {
  if (!c) return null;
  const out = {};
  const real = ['found', 'isolated-copy'].includes(c.instance?.how);
  if (real && c.size?.height) {
    out.size = { width: Math.round(c.size.width), height: Math.round(c.size.height) };
    const role = accessibility?.role?.value ?? semantics?.aria?.role ?? accessibility?.element?.value ?? semantics?.element;
    if (role && INTERACTIVE.test(role)) out.targetSize = { ...out.size, atLeast24: out.size.width >= 24 && out.size.height >= 24 };
  }
  const states = {};
  for (const [label, st] of Object.entries(c.states ?? {})) {
    const changed = Object.fromEntries(Object.entries(st.changed ?? {}).map(([p, f]) => [p, f.var ? `var(${f.var})` : f.value]));
    if (Object.keys(changed).length) states[label] = changed;
  }
  if (Object.keys(states).length) out.states = states;
  return Object.keys(out).length ? out : null;
}

// The definition of valid output, written down once. Every finding refers to one of these.
export const RULES = [
  'Use only components in this catalog.',
  'Give a component only the props it lists or says it also takes, and an enum prop only one of its values, or another where its list says so.',
  'A boolean prop takes true or false.',
  'Every id is unique, there is one root, every child exists, and each node has one parent.',
  'Never put a component inside one it must never combine with.',
  'Read a component\'s card before using it.',
];

// The aligned table for llms.txt: one line per component, props as name=value|value.
export function catalogTable(catalog) {
  const rows = Object.entries(catalog.components).map(([name, c]) => {
    const props = Object.entries(c.props).map(([p, e]) =>
      `${e.codeOnly ? 'code:' : ''}${p}=${e.type === 'enum' ? valueWords(e, e.values ?? []).join('|') : e.type === 'boolean' ? 'true|false' : e.type === 'children' ? '<its children>' : e.type}`).join('  ');
    const tail = [c.group ? `${c.group.draws ? 'its parts' : 'draws nothing alone, write its parts'}: ${c.group.parts.map((p) => p.call).join(', ')}` : null, c.partOf ? `a part of ${c.partOf}, written <${c.call}>` : null, c.propList?.whole === false ? '(more props than these, see its card)' : null, c.children?.length ? `contains ${c.children.join(', ')}` : null, c.status ? `[${c.status}${c.useInstead?.length ? ` → ${c.useInstead.join(', ')}` : ''}]` : null].filter(Boolean).join('  ');
    return [name, props || '-', tail];
  });
  // The names line up; the props are as long as they are (padding them all to the longest buried the notes).
  const w0 = Math.max(9, ...rows.map((r) => r[0].length));
  const line = (a, b, c) => `${a.padEnd(w0)}  ${b}${c ? `  ${c}` : ''}`.trimEnd();
  return ['```', line('component', 'props', 'notes'), ...rows.map((r) => line(...r)), '```'].join('\n');
}

// ── The checker ───────────────────────────────────────────────────────────────
// Accepts a flat list (A2UI style: { root, components: [{ id, component, children: [ids], ...props }] },
// props beside id/component or under `props`) or a nested tree ({ component, props, children: [nodes] }).
// Returns { ok, findings: [{ rule, level: 'error'|'warning', id, message }], counts }.
const RESERVED = new Set(['id', 'component', 'children', 'child', 'props', 'type']);
const A2UI_COMMON = new Set(['action', 'weight', 'accessibility', '@catalogId']);

function flatten(ui) {
  // A2UI's own messages (updateComponents, one or a list): their components, the one called "root" at the top.
  const sent = a2uiMessages(ui);
  if (sent) return { root: sent.components.some((c) => c.id === 'root') ? 'root' : sent.components[0]?.id ?? null, nodes: sent.components.map(childrenOf), flat: true, a2ui: sent };
  if (Array.isArray(ui?.components)) {
    return { root: ui.root ?? ui.components[0]?.id ?? null, nodes: ui.components.map(childrenOf), flat: true };
  }
  const nodes = [];
  let n = 0;
  // Each part keeps where it is as well as what it is called. A part the author gave no `id` was keyed `node-7`,
  // which is a number in walk order and findable in nothing: an agent told a part was wrong could not tell which of
  // twenty it meant. The path is the route to it through the file - Page › children[2] › children[0] - which is the
  // one thing a person or an agent can follow with the file open.
  const paths = new Map();
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return null;
    const id = node.id ?? `node-${++n}`;
    const here = path ?? String(node.component ?? 'the prototype');
    paths.set(id, here);
    const kids = (Array.isArray(node.children) ? node.children : []).map((k, i) => walk(k, `${here} › children[${i}]`)).filter(Boolean);
    // The node keeps the shape it had: a key added here would read as a prop the component does not have.
    nodes.push({ ...node, id, children: kids });
    return id;
  };
  const root = walk(ui, null);
  return { root, nodes, paths, flat: false };
}

// A flat part's children as ids: a single "child" as A2UI writes it, and a template ({ path, componentId }) as the one
// part it repeats.
function childrenOf(node) {
  if (!node || typeof node !== 'object') return node;
  const kids = node.children;
  const list = Array.isArray(kids) ? kids : kids && typeof kids === 'object' && kids.componentId != null ? [kids.componentId] : [];
  const one = typeof node.child === 'string' ? [node.child] : [];
  return one.length || !Array.isArray(kids) ? { ...node, children: [...list, ...one] } : node;
}

// The closest real name: the same in other case, one holding the other, else one a typo or two away.
const distance = (a, b) => {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j), prev = row;
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], prev[j - 2] + 1);   // two letters swapped
    }
    prev = row; row = next;
  }
  return row[b.length];
};
export const nearName = (name, list) => near(name, list);
const near = (name, list) => {
  const k = String(name).toLowerCase();
  const typo = list.map((x) => [x, distance(k, x.toLowerCase())]).filter(([x, d]) => d <= Math.min(2, Math.floor(Math.max(k.length, x.length) / 3))).sort((a, b) => a[1] - b[1])[0]?.[0];
  return list.find((x) => x.toLowerCase() === k) ?? list.find((x) => x.toLowerCase().includes(k) || k.includes(x.toLowerCase())) ?? typo ?? null;
};

// What each check of the catalog says, as the label it is registered under (feature-checks.mjs). Its findings are
// sentences with a rule number several checks share, so each is counted under its check by what it says.
export const UI_SAID = [
  ['no-root-id', /no component has the id "root"/],
  ['duplicate-id', /is used more than once/],
  ['missing-root', /^the root .* is not a component in the output/],
  ['empty-part', /has no "component"/],
  ['unknown-component', /is not in the catalog/],
  ['retired-option', /^\S+\.\S+ .*\bis retired\b|^\S+\.\S+ is retired\b/],
  ['retired', /^\S+ is \S+: use (?!it for)/],
  ['prop-misplaced', /goes beside "component", not inside "props"/],
  ['unknown-prop', /has no prop "/],
  ['bad-option', /is not one of/],
  ['not-boolean', /must be true or false/],
  ['missing-child', /^child .* does not exist/],
  ['two-parents', /has two parents/],
  ['never-combine', /must never contain/],
  ['never-nested', /the design system never puts/],
  ['cycle', /is inside itself/],
  ['detached', /is not attached to the tree/],
  ['card-unread', /was used without its card being read/],
];

// `cardsRead`: the components whose cards this project handed over recently (cards-read.mjs). Given, a component
// used without its card is a warning — never an error, since a card can reach an agent another way. Not given, the
// check says nothing about it, so a caller that does not track cards behaves exactly as before.
export function checkUi(ui, catalog, { cardsRead = null } = {}) {
  const findings = [];
  // Every finding says where it is as well as what is wrong: the `id` the author gave the part, else the route to
  // it through the file. A finding that names neither is one nobody can act on, and an agent told a part is wrong
  // without being told which part runs the check again, and again - seventeen times in one measured run - and gives
  // up with the turns spent.
  const where = new Map();
  const add = (rule, level, id, message) => findings.push({ rule, level, id, message, at: where.get(id) ?? null });
  const comps = catalog.components ?? {};
  const names = Object.keys(comps), groups = Object.values(comps).map((c) => c.group).filter(Boolean);
  const { root, nodes, paths, a2ui } = flatten(ui);
  // A2UI's messages put the top part at the id "root", exactly one.
  if (a2ui && !nodes.some((c) => c.id === 'root')) add(4, 'error', null, 'no component has the id "root": A2UI draws the surface from the part called "root", so give the top part that id');
  for (const [id, path] of paths ?? []) where.set(id, String(id).startsWith('node-') ? path : `"${id}" (${path})`);
  const byId = new Map();
  for (const node of nodes) {
    if (byId.has(node.id)) add(4, 'error', node.id, `id "${node.id}" is used more than once`);
    else byId.set(node.id, node);
  }
  if (root == null || !byId.has(root)) add(4, 'error', root, `the root "${root}" is not a component in the output`);
  const parents = new Map();
  for (const node of byId.values()) {
    const part = comps[node.component] ? null : partNamed(groups, node.component)?.part, def = comps[node.component] ?? (part && { ...part, props: part.props ?? {} });
    if (def?.group && !def.group.draws) add(1, 'error', node.id, `"${node.component}" is not in the catalog as a part to place: it ${aloneWords(def.group)}`);
    if (!def) {
      // A part with no component at all is a part that was never finished, not a component called "undefined".
      // Quoting the missing value as though it were a name sent an agent looking through the catalog for it.
      if (node.component == null || node.component === '') {
        add(1, 'error', node.id, 'a part here has no "component": give it the name of one from the catalog');
      } else {
        const guess = near(node.component, names);
        add(1, 'error', node.id, `"${node.component}" is not in the catalog${guess ? ` (did you mean ${guess}?)` : ''}`);
      }
    } else {
      // A component on its way out names what replaces it; one still being settled (experimental, beta) is the system's
      // own and may be used: the line says so, or an agent reads it as forbidden and leaves the need unmet.
      if (def.status) add(1, 'warning', node.id, `${node.component} is ${def.status}${def.useInstead?.length ? `: use ${def.useInstead.join(' or ')}` : /^(experimental|beta|in progress|draft|new)$/i.test(def.status) ? ': it is in the system and may still change; use it for what it is for, and say so in the reply' : ''}`);
      const props = { ...Object.fromEntries(Object.entries(node).filter(([k]) => !RESERVED.has(k))), ...(node.props ?? {}) };
      for (const [k, v] of Object.entries(props)) {
        // What A2UI gives every part (what a click does, its share of a row, its catalog), never a component's option.
        if (a2ui && A2UI_COMMON.has(k)) continue;
        // A value bound to the data model ({ "path": "/user/name" }) is filled in by the host: nothing to check here.
        if (a2ui && v && typeof v === 'object' && !Array.isArray(v) && typeof v.path === 'string') continue;
        const p = def.props?.[k] ?? Object.entries(def.props ?? {}).find(([, e]) => e.codeName === k)?.[1];
        // One on its way out still works, and a new screen takes what replaces it.
        const old = !p && (def.retiredProps?.[k] ?? Object.values(def.retiredProps ?? {}).find((r) => r.codeName === k));
        if (old) { add(2, 'warning', node.id, retiredLine(`${node.component}.${k}`, old)); continue; }
        // A part's own keys (its id, its children) written inside its props: say where they go.
        if (!p && ['id', 'children', 'component'].includes(k)) { add(2, 'error', node.id, `${node.component} has no prop "${k}": "${k}" goes beside "component", not inside "props"`); continue; }
        if (!p) {
          if (takesName(def.propList, k)) continue;   // what its element takes, or what it hands the rest to
          // A guess at the idea under another name: answered with the system's name for it.
          const kn = String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
          const same = Object.entries(def.props ?? {}).find(([, e]) => (e.otherNames ?? []).includes(kn));
          if (same) { add(2, 'error', node.id, `${node.component} has no prop "${k}": the system calls it "${same[1].codeName ?? same[0]}"`); continue; }
          if (def.propList?.whole === false) { add(2, 'warning', node.id, notRead(node.component, k, def.propList)); continue; }
          const guess = near(k, Object.entries(def.props ?? {}).flatMap(([n, e]) => [n, e.codeName].filter(Boolean))); add(2, 'error', node.id, `${node.component} has no prop "${k}"${guess ? ` (did you mean ${guess}?)` : ''}`); continue;
        }
        const left = Object.entries(p.retiredValues ?? {}).find(([x]) => x === String(v) || flat(x) === flat(v));
        if (left && !(p.values ?? []).includes(v)) { add(2, 'warning', node.id, retiredLine(`${node.component}.${k} = ${JSON.stringify(v)}`, left[1], { value: true })); continue; }
        const allowed = k === p.codeName && p.codeValues ? p.codeValues : p.values;   // code props take the code's own names
        // A yes-or-no option Figma writes as False | True is the same value as a JSON true or false, in any letter case.
        const yesNo = allowed?.length === 2 && allowed.every((a) => /^(true|false)$/i.test(String(a)));
        const sameYesNo = yesNo && (typeof v === 'boolean' || /^(true|false)$/i.test(String(v))) && allowed.some((a) => String(a).toLowerCase() === String(v).toLowerCase());
        const fits = p.type === 'enum' && allowed && !allowed.includes(v) && !sameYesNo ? (p.open ? takesValue({ options: allowed, open: p.open }, v) : 'no') : 'yes';
        if (fits !== 'yes') {
          const right = rightFor(p.rejected, v);
          add(2, fits === 'no' ? 'error' : 'warning', node.id, `${node.component}.${k} = ${JSON.stringify(v)} is not one of ${valueWords(p, allowed).join(', ')}${right ? `: use ${JSON.stringify(right)}` : ''}`);
        }
        if (p.type === 'boolean' && typeof v !== 'boolean') add(3, 'error', node.id, `${node.component}.${k} must be true or false, not ${JSON.stringify(v)}`);
      }
      // An option pair the component never takes: both written on this one part (never-together.mjs). Each side is
      // read by its code name or its Figma name, in any letter case.
      for (const pair of def.neverTogether ?? []) {
        const lo = Object.fromEntries(Object.entries(props).map(([k, v]) => [String(k).toLowerCase(), String(v).toLowerCase()]));
        const sides = Object.entries(pair.props).map(([fk, fv]) => { const ck = def.props?.[fk]?.codeName; return [[fk, fv], ck && pair.code?.[ck] != null ? [ck, pair.code[ck]] : null]; });
        const hit = sides.every(([[fk, fv], c]) => lo[fk.toLowerCase()] === String(fv).toLowerCase() || (c && lo[c[0].toLowerCase()] === String(c[1]).toLowerCase()));
        if (hit) add(2, 'error', node.id, `${node.component} never takes ${Object.entries(pair.code ?? pair.props).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' with ')} (${pairWhy(pair)}): choose one of the two`);
      }
    }
    for (const kid of node.children ?? []) {
      const kidId = typeof kid === 'object' ? kid?.id : kid;
      if (!byId.has(kidId) && !nodes.some((x) => x.id === kidId)) { add(4, 'error', node.id, `child "${kidId}" does not exist`); continue; }
      if (parents.has(kidId) && parents.get(kidId) !== node.id) add(4, 'error', kidId, `"${kidId}" has two parents (${parents.get(kidId)} and ${node.id})`);
      parents.set(kidId, node.id);
      const child = byId.get(kidId);
      if (def && child && def.neverCombineWith?.includes(child.component)) add(5, 'error', node.id, `${node.component} must never contain ${child.component}`);
      // What a component holds in Figma is not all it may hold: a slot takes any component unless Figma lists the few it takes.
      const open = Object.values(def?.props ?? {}).some((e) => e.type === 'children' && !e.slot?.preferredOnly);
      if (def && child && comps[child.component] && def.children?.length && !def.children.includes(child.component) && !open)
        add(5, 'warning', node.id, `the design system never puts ${child.component} inside ${node.component}: put it beside ${node.component}, not inside it`);
    }
  }
  // Cycles: walking up from any node must end at the root.
  for (const id of byId.keys()) {
    const seen = new Set([id]);
    let p = parents.get(id);
    while (p != null) { if (seen.has(p)) { add(4, 'error', id, `"${id}" is inside itself (a cycle)`); break; } seen.add(p); p = parents.get(p); }
  }
  for (const id of byId.keys()) if (id !== root && !parents.has(id)) add(4, 'warning', id, `"${id}" is not attached to the tree`);
  // Used without its card read: said once per component, not once per use, so a page with twelve chips says it once.
  // Only for components the catalog has — one it does not is already the stronger finding above.
  if (cardsRead) {
    const unread = new Map();
    for (const node of byId.values()) if (comps[node.component] && !cardsRead.has(node.component) && !unread.has(node.component)) unread.set(node.component, node.id);
    for (const [name, id] of unread) add(6, 'warning', id, `${name} was used without its card being read: run --detail ${name} and write it from what the card lists`);
  }
  const errors = findings.filter((f) => f.level === 'error').length;
  noteFired('ui-catalog.mjs', findings, { kindOf: (f) => UI_SAID.find(([, re]) => re.test(f.message))?.[0] ?? null });
  return { ok: errors === 0, findings, counts: { components: byId.size, errors, warnings: findings.length - errors }, ...(a2ui ? { a2ui: { versions: a2ui.versions, surfaces: a2ui.surfaces, messages: a2ui.messages } } : {}) };
}
