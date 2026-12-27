// construction-grammar.mjs - how this system builds a component in Figma: its construction grammar, mined from what the
// Figma capture already holds.
//
// The engine knows what each component holds (its values, bindings, properties, states). An agent asked to build or
// change one also needs how the system builds: how it names a component, each kind of property and each option, whether
// its layers carry names, whether every component lays out with auto layout, which variables a component binds (its own
// or the shared ones), whether it carries a description. No system says this in one place, and every system says it
// differently, so nothing here is imposed: each rule is what most of the system's own components already do, with how
// many follow it and which do not. It is a rule only once every component follows it: there are no exceptions, a
// component follows it or is to fix.
//
//   grammarOf({ props, structure, values }, { answers }) → { figma: { components, rules, vocabulary }, questions }
//     props:     figma-component-props.snapshot.json   (properties, their kinds, options and the description)
//     structure: figma-structure.snapshot.json → components (layout, the variables bound, child frames, toggles)
//     values:    component-values.snapshot.json        (hygiene: the layers each variable is bound on, variants with no
//                                                       auto layout); optional
//     skeleton:  figma-skeleton.snapshot.json (skeletonOf: every variant's layer tree, wiring, styles, modes, nesting,
//                swaps, placement, reactions, dev links), for how each component is built inside; optional
//     varNames:  figma-vars.snapshot.json → variableScopes (each variable id with its name), for the variables bound on
//                the layers inside a component; optional
//     answers:   { <rule id>: true | false }: the team's decision, kept in the authored contract (construction); true
//                makes it one to fix, false drops it; for the variables a component binds, 'own' or 'shared' says
//                which way the system goes (each such rule carries both ways: ways, way)
//   grammarLines(grammar) → the grammar in a few lines, for llms.txt and --query
//   fixOf(rule, toFix) → what to do in Figma for one component that breaks a rule: a rename the engine can write
//     ({ what: 'component' | 'property' | 'option' | 'layer', from, to, prop?, say }), or what only a person can do
//     ({ what: null, say }: a layer's new name needs its content read, layout and bindings a design decision)
//
// Each one, seen on at least MIN_SEEN components, has a status:
//   rule    every component follows it: nothing to do;
//   fix     FIX_SHARE of them or more follow it, or the team decided it is the rule: the others are to fix;
//   decide  fewer follow it and the team has not decided: whether it is the rule, then the others are to fix.
// The team's no drops it.
//
// Pure: no file is read or written here (contract-gen.mjs writes contracts/construction.json). Each rule judged is only
// counted, in memory, and the run writes its counts as it ends (check-fires.mjs).
import { knownTokens, tokenRules, tokenLayers } from './token-layers.mjs';
import { familyRules } from './family-rules.mjs';
import { nameRule, valueRule } from './prop-concepts.mjs';
import { libraryRules } from './library-rules.mjs';
import { partRules } from './part-rules.mjs';
import { captureWaits, waitLine } from './capture-waits.mjs';
import { buildRules } from './build-rules.mjs';
import { useRules } from './use-rules.mjs';
import { variantAxisRules } from './variant-axes.mjs';
import { shapeRules } from './shape-rules.mjs';
import { needRules } from './need-rules.mjs';
import { layoutRules } from './layout-faults.mjs';
import { contentRules, givenProps, labelLengths } from './content-rules.mjs';
import { layoutNameRules } from './layout-names.mjs';
import { saysNothing, commonWords } from './says-nothing.mjs';
import { noteRule } from './check-fires.mjs';
import { usualStates, perComponent, usualSays, usualDetail } from './usual-states.mjs';
import { figmaHas } from './owed-states.mjs';
import { primitive } from './token-match.mjs';
import { NO_PRIMITIVE } from './primitive-rule.mjs';

export const FIX_SHARE = 0.8;
// The construction rule a team may turn off, and what its answer says for a colour proposal (primitive-rule.mjs).
export { NO_PRIMITIVE, primitivesAllowed } from './primitive-rule.mjs';
export const MIN_SEEN = 3;
// A word a kind of property begins or ends with is a candidate when half its names have it.
const AFFIX_SHARE = 0.5;

// Figma's own names for a layer nobody named, with a number or without one ("Frame 235", "Frame", "Vector", "Union").
// A text layer Figma names after its words, so "Text" alone is a name somebody chose; "Text 3" is Figma's.
const AUTO_NAMED = /^((Frame|Group|Rectangle|Ellipse|Vector|Line|Arrow|Polygon|Star|Image|Component|Instance|Section|Slice|Union|Subtract|Intersect|Exclude)( \d+)*|Text( \d+)+)$/;
export const isAutoNamed = (name) => AUTO_NAMED.test(String(name ?? '').trim());

// The way a name is written. Single lower-case words are camelCase as much as anything (a system that writes camelCase
// writes "state" too), so they count for camelCase and for lower case alike: see caseFits.
export function caseOf(name) {
  const s = String(name ?? '').trim();
  if (!s) return 'empty';
  if (/^[a-z][a-z0-9]*$/.test(s)) return 'lower';
  if (/^[a-z][a-z0-9]*([A-Z][a-z0-9]*)+$/.test(s)) return 'camelCase';
  if (/^[A-Z][a-z0-9]*([A-Z][a-z0-9]*)+$/.test(s)) return 'PascalCase';
  if (/^[A-Z][a-z0-9]*$/.test(s)) return 'Capitalized';
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(s)) return 'kebab-case';
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(s)) return 'snake_case';
  if (/^[A-Z][a-z0-9]*( [A-Z][a-z0-9]*)+$/.test(s)) return 'Title Case';
  if (/^[A-Za-z0-9]+( [a-z0-9]+)+$/.test(s)) return 'Sentence case';
  return 'mixed';
}
// Whether a name fits a case: a single lower-case word fits camelCase, kebab-case, snake_case and lower; a single
// capitalized word fits PascalCase, Title Case and Capitalized.
export function caseFits(name, rule) {
  const c = caseOf(name);
  if (c === rule) return true;
  if (c === 'lower') return ['camelCase', 'kebab-case', 'snake_case'].includes(rule);
  if (c === 'Capitalized') return ['PascalCase', 'Title Case', 'Sentence case'].includes(rule);
  return false;
}

// A name's words: camelCase, PascalCase, kebab, snake and spaces alike (showBadgeDot → show, badge, dot).
export const wordsOf = (name) => String(name ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_-]+/).filter(Boolean).map((w) => w.toLowerCase());

// The one component of a family a request names by its own word ("a danger button like the secondary one" is
// buttonSecondary): its name holds that word, and every other word of its name is in the request. None, or several, is null.
export const memberOf = (word, text, names = []) => {
  const w = String(word ?? '').toLowerCase();
  const stem = (x) => (x.length > 3 ? x.replace(/s$/, '') : x);
  const said = new Set(wordsOf(String(text ?? '').replace(/[^\w\s-]/g, ' ')).map(stem));
  const hits = w ? names.filter((n) => { const ws = wordsOf(n); return ws.length > 1 && ws.includes(w) && ws.every((x) => x === w || said.has(stem(x))); }) : [];
  return hits.length === 1 ? hits[0] : null;
};

// A property's own name, without the id Figma adds to every kind but a variant (showIcon#79399:1 → showIcon).
const propName = (key) => String(key).replace(/#[^#]*$/, '');

const KINDS = { BOOLEAN: 'boolean', TEXT: 'text', INSTANCE_SWAP: 'instance swap', SLOT: 'slot', VARIANT: 'variant' };

// One rule from a list of items, each { component, value, fits }: its status, by who follows it and what the team said.
// area: the kind of rule it is, as the Rules page groups them: naming (how components, their properties, their
// variants' options and their layers are named), layout, variables, documentation.
// Each rule judged is counted with how many components it has to fix (check-fires.mjs); check names the registered rule
// when the id carries a name of the system's own (family-button is the family-shape rule).
export function judge(id, area, says, items, { answers = {}, min = MIN_SEEN, detail = null, check = null } = {}) {
  const of = items.length;
  if (of < min) return null;
  const follows = items.filter((i) => i.fits).length;
  const share = follows / of;
  const toFix = items.filter((i) => !i.fits).map(({ component, where, value, prop, to }) => ({ ...(component ? { component } : {}), ...(where ? { where } : {}), value, ...(prop ? { prop } : {}), ...(to ? { to } : {}) }));
  const base = { id, area, says, ...(detail ? { detail } : {}), follows, of, share: Math.round(share * 100) / 100, toFix };
  if (answers[id] === false) return null;
  noteRule(id, toFix.length, check);
  const by = answers[id] === true ? 'team' : 'majority';
  if (!toFix.length) return { ...base, status: 'rule', by };
  if (by === 'team' || share >= FIX_SHARE) return { ...base, status: 'fix', by };
  return { ...base, status: 'decide', by };
}

// A rule the engine only asks about: something to fix once the team has said yes, and a question until then.
export const asked = (r) => (r && r.by !== 'team' && r.status === 'fix' ? { ...r, status: 'decide' } : r);

// The most common of a list of values, with its count.
export function top(values) {
  const n = new Map();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0] ?? [null, 0];
}

// The case most of these names are written in. A single lower-case word says nothing between camelCase and kebab-case,
// so it counts for whichever of those the longer names choose (camelCase when there are none).
export function dominantCase(names) {
  const cases = names.map(caseOf).filter((c) => c !== 'empty');
  const told = cases.filter((c) => c !== 'lower' && c !== 'Capitalized' && c !== 'mixed');
  if (told.length) return top(told)[0];
  return top(cases)[0] === 'Capitalized' ? 'PascalCase' : 'camelCase';
}

// A word most names of one kind begin or end with (show for a boolean, Content for a text), when there is one.
export function affix(names, where) {
  const words = names.map((n) => wordsOf(n)).filter((w) => w.length > 1).map((w) => (where === 'start' ? w[0] : w[w.length - 1]));
  if (!words.length) return null;
  const [word, count] = top(words);
  return count / names.length >= AFFIX_SHARE ? word : null;
}

// The variables a component binds, on its frame and on every layer inside it (an instance's are its own component's):
// its frame's from the structure capture, every layer's from the values capture (hygiene.binds: each variable id with
// the properties and layers it is bound on), named by the vars snapshot (variableScopes). A variable from another
// library, which the snapshot does not name, is left out. → { colour: [...], spacing: [...] }
const COLOUR_FIELDS = new Set(['FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'FILL', 'STROKE', 'COLOR']);
const SPACING_FIELDS = new Set(['GAP', 'CORNER_RADIUS', 'PADDING', 'PADDING_LEFT', 'PADDING_RIGHT', 'PADDING_TOP', 'PADDING_BOTTOM', 'ITEM_SPACING', 'COUNTER_AXIS_SPACING', 'TOP_LEFT_RADIUS', 'TOP_RIGHT_RADIUS', 'BOTTOM_LEFT_RADIUS', 'BOTTOM_RIGHT_RADIUS']);
function boundTokens(s = {}, v = {}, varNames = {}) {
  const colour = new Set(['fill', 'text', 'stroke'].map((k) => s.colors?.[k]?.token).filter(Boolean));
  const spacing = new Set([s.paddingVar?.tb, s.paddingVar?.lr, s.gapVar, s.innerRadiusVar, ...(s.childFrameGaps ?? []).map((g) => g.gapVar)].filter(Boolean));
  for (const [id, where] of Object.entries(v.hygiene?.binds ?? {})) {
    const name = varNames[id]?.name ?? (typeof varNames[id] === 'string' ? varNames[id] : null);
    if (!name) continue;
    for (const field of Object.keys(where ?? {})) {
      if (COLOUR_FIELDS.has(field) || /_FILL$|_COLOR$/.test(field)) colour.add(name);
      else if (SPACING_FIELDS.has(field) || /PADDING|SPACING|RADIUS/.test(field)) spacing.add(name);
    }
  }
  return { colour: [...colour], spacing: [...spacing] };
}

// Whether a variable is the component's own (its name is one of the path's segments: advanced/buttonPrimary/text/color),
// and the segments before it (advanced), which make the template.
function ownToken(token, component) {
  const segs = String(token).split('/');
  const at = segs.findIndex((s) => s.toLowerCase() === String(component).toLowerCase());
  return at < 0 ? null : segs.slice(0, at).join('/');
}

// The names of the layers a capture saw inside a component: every layer of every variant the skeleton holds, and those
// a variable is bound on (values' hygiene), the child frames with their own gap (structure) and those a boolean property
// shows (structure's toggles), for a capture with no skeleton. The component's own name, at the head of each path, is
// left out, and so are the names of instances of the system's components (an instance keeps its component's name,
// which is that component's to choose) and what lies inside an instance, which is its own component's.
// The rows of content inside a component placed by hand: a frame or a group below a variant's own frame, with no auto
// layout, whose two or more visible layers are all text, instances or frames, lined up in one row or one column and
// none on another. Its words grow and its row does not. A shape or artwork among them is something drawn freely on
// purpose (a chart's slices, a map's pins, an image's overlays), so that frame is left out; so is what an instance
// holds, its own component's to lay out. Read from the skeleton: each layer's place (looks[<variant>][<place>].at) is
// recorded where it is placed by hand. Each row once, by its path, whichever variants have it.
// sk: one component's skeleton entry. → ['Content/breadcrumb/level2', …]
export function rowsByHand(sk) {
  const out = [];
  const lined = (boxes) => {
    const apart = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) <= 1;
    const row = [...boxes].sort((a, b) => a[0] - b[0]), column = [...boxes].sort((a, b) => a[1] - b[1]);
    const inRow = row.slice(1).every((b, i) => { const a = row[i]; return apart(a[0], a[0] + a[2], b[0], b[0] + b[2]) && Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]) > Math.min(a[3], b[3]) / 2; });
    const inColumn = column.slice(1).every((b, i) => { const a = column[i]; return apart(a[1], a[1] + a[3], b[1], b[1] + b[3]) && Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]) > Math.min(a[2], b[2]) / 2; });
    return boxes.length > 1 && (inRow || inColumn);
  };
  for (const [vn, ti] of sk?.variants ?? []) {
    const looks = sk.looks?.[vn] ?? {};
    const walk = (t, place, path, depth) => {
      if (!t || t.hidden || t.t === 'INSTANCE') return;
      const kids = (t.c ?? []).map((k, i) => ({ k, place: place ? `${place}.${i}` : String(i) })).filter(({ k }) => !k.hidden);
      if (depth > 0 && /^(FRAME|GROUP)$/.test(t.t) && !t.layout && kids.length > 1 && kids.every(({ k, place: p }) => /^(TEXT|INSTANCE|FRAME|GROUP)$/.test(k.t) && looks[p]?.at)
        && lined(kids.map(({ place: p }) => looks[p].at)) && !out.includes(path)) out.push(path);
      for (const { k, place: p } of kids) walk(k, p, path ? `${path}/${k.n}` : k.n, depth + 1);
    };
    walk(sk.trees?.[ti], '', '', 0);
  }
  return out;
}

// The text layers Figma names after their words (the skeleton's auto, from autoRename): nobody named them either.
function autoTexts(sk = {}) {
  const out = new Set();
  const walk = (t, root) => { if (!t || typeof t !== 'object') return; if (!root && t.t === 'TEXT' && t.auto && t.n) out.add(t.n); if (t.t !== 'INSTANCE') for (const c of t.c ?? []) walk(c, false); };
  for (const tree of sk?.trees ?? []) walk(tree, true);
  return out;
}

function layerNames(name, s = {}, v = {}, components = new Set(), sk = {}) {
  const out = new Set();
  const walk = (t, root) => { if (!t || typeof t !== 'object') return; if (!root && t.n) out.add(t.n); if (t.t !== 'INSTANCE') for (const c of t.c ?? []) walk(c, false); };
  for (const tree of sk?.trees ?? []) walk(tree, true);
  for (const where of Object.values(v.hygiene?.binds ?? {})) for (const path of Object.values(where)) for (const seg of String(path).split('/').slice(1)) out.add(seg);
  for (const g of s.childFrameGaps ?? []) if (g.name) out.add(g.name);
  for (const layers of Object.values(s.toggles ?? {})) for (const l of layers ?? []) out.add(l);
  return [...out].filter((l) => l && l !== name && !components.has(l));
}

// A name for each layer Figma named itself, from what it is and what it holds: a text is its label, an instance takes
// its component's name, an image its image, a line its divider, a shape that covers its parent its background, a frame
// in auto layout its row or stack (a list when it repeats one component), any other frame its content. Written in the
// case the system's layers already use, and made unique beside its siblings (label, label2). The first reading of a
// name wins: the same "Frame 3" in every variant is one layer. → Map(<Figma's name> → <the name to take>)
const KIND_WORD = { TEXT: 'label', LINE: 'divider', ELLIPSE: 'dot', VECTOR: 'shape', BOOLEAN_OPERATION: 'shape', STAR: 'shape', POLYGON: 'shape', RECTANGLE: 'shape' };
export function layerNamesFor(sk = {}, auto = new Set(), layerCase = 'camelCase') {
  const out = new Map();
  const cased = (w) => { const c = casedAs(w, layerCase === 'lower' ? 'camelCase' : layerCase); return /\s/.test(c) ? (/Capitalized/.test(layerCase) ? wordsOf(w).map((x) => x[0].toUpperCase() + x.slice(1)).join(' ') : camelOf(w)) : c; };
  const ofName = (t) => (typeof t.of === 'string' ? t.of : t.of?.name) ?? null;
  const wordFor = (t, i, parent) => {
    if (t.t === 'INSTANCE' && ofName(t)) return wordsOf(String(ofName(t)).split('/').pop()).join(' ');
    if (t.img) return 'image';
    if (/^(RECTANGLE|VECTOR)$/.test(t.t) && i === 0 && (parent?.c?.length ?? 0) > 1) return 'background';
    if (KIND_WORD[t.t]) return KIND_WORD[t.t];
    const kids = (t.c ?? []).filter((k) => !k.hidden);
    const ofs = new Set(kids.map((k) => (k.t === 'INSTANCE' ? ofName(k) : null)));
    if (kids.length > 1 && ofs.size === 1 && !ofs.has(null)) return `${wordsOf(String([...ofs][0]).split('/').pop()).join(' ')} list`;
    if (kids.length === 1 && kids[0].t === 'TEXT') return 'label box';
    const dir = t.layout?.dir;
    return dir === 'HORIZONTAL' ? 'row' : dir === 'VERTICAL' ? 'stack' : 'content';
  };
  const walk = (t) => {
    if (!t || typeof t !== 'object' || t.t === 'INSTANCE') return;
    const kids = t.c ?? [];
    const taken = new Set(kids.filter((k) => !auto.has(k.n)).map((k) => String(k.n)));
    kids.forEach((k, i) => {
      if (auto.has(k.n) && !out.has(k.n)) {
        const base = cased(wordFor(k, i, t)) || 'layer';
        let name = base, n = 2;
        while (taken.has(name)) name = `${base}${n++}`;
        taken.add(name);
        out.set(k.n, name);
      }
      walk(k);
    });
  };
  for (const tree of sk?.trees ?? []) walk(tree);
  return out;
}

// layouts: the code's layout parts (layout-names.mjs layoutPartsOf, the code grammar's vocabulary.layouts), so each
// auto-layout frame is checked against what the code calls the way it is laid out.
export function grammarOf({ props = {}, structure = {}, values = {}, varNames = {}, skeleton = {}, tokens = null, brokenAliases = null, tiers = null, textStyles = null, examples = null, usage = null, layouts = null } = {}, { answers = {} } = {}) {
  if (tokens && textStyles) tokens = knownTokens({ ...textStyles, figmaTokens: tokens });   // textStyles is the variables' snapshot whole
  const names = [...new Set([...Object.keys(props), ...Object.keys(structure)])]
    .filter((n) => !n.startsWith('_') && (props[n]?.properties || structure[n]) && n.trim() && !/\s{2,}|^\s|\s$/.test(n) && !/usage context/i.test(n))
    .sort();
  const components = new Set(names);
  const rules = [];
  const add = (r) => { if (r) rules.push(r); };
  const opts = { answers };
  // A family's components built alike: the variant grid, its axes, defaults, order, sizing, states and text (family-rules.mjs).
  for (const r of familyRules({ skeleton, props }, { familyOf })) add(judge(r.id, 'architecture', r.says, r.items, opts));
  // Across families too: one idea under one property name, and one property taking one set of options (prop-concepts.mjs).
  {
    const comps = Object.entries(props ?? {}).filter(([n, c]) => !n.startsWith('_') && c?.properties).map(([name, c]) => ({ name, props: Object.entries(c.properties).map(([k, p]) => ({ name: k.replace(/#.*$/, ''), values: p?.type === 'VARIANT' ? p.variantOptions ?? [] : [] })) }));
    const nr = nameRule(comps), vr = valueRule(comps);
    if (nr) add(judge('one-prop-name', 'naming', nr.says, nr.items, { ...opts, detail: nr.detail }));
    if (vr) add(judge('one-prop-values', 'naming', vr.says, vr.items, { ...opts, detail: vr.detail }));
  }
  // A state its kind usually has and it has nowhere (usual-states.mjs): asked, never failed, until the team says yes.
  for (const u of usualStates(names.filter((n) => props[n]?.properties).map((name) => ({ name, has: (s) => figmaHas(s, props[name].properties).has })), { side: 'figma', answers })) {
    add(perComponent(asked(judge(u.id, 'architecture', usualSays(u), u.items, { ...opts, min: 1, detail: usualDetail(u), check: 'figma-usual-state' })), u));
  }
  // What an agent reads of a component, two that do one job, and the team's declared tiers (library-rules.mjs).
  for (const r of libraryRules({ skeleton, props, tokens, tiers, values }, { familyOf, shapeOf })) add(judge(r.id, r.area, r.says, r.items, opts));
  // What each variant axis asks, and how many variants a component's axes make (variant-axes.mjs).
  for (const r of variantAxisRules({ props, skeleton })) add(judge(r.id, r.area, r.says, r.items, { ...opts, detail: r.detail ?? null }));
  // How a component's parts go together: one name for a part, the order parts sit in, what a family holds (part-rules.mjs).
  for (const r of partRules({ skeleton }, { familyOf })) add(judge(r.id, 'architecture', r.says, r.items, opts));
  // Corners, opacity and borders from what each layer binds and how it looks, and the text styles (build-rules.mjs).
  for (const r of buildRules({ skeleton, vars: textStyles ?? {} })) add(judge(r.id, r.area, r.says, r.items, opts));
  // The file's own evidence: preferred components on a swap or slot, and the examples drawn with each (use-rules.mjs).
  for (const r of useRules({ props, skeleton, examples })) add(judge(r.id, r.area, r.says, r.items, opts));
  // Each auto-layout frame named after the code's layout part it is laid out as, its gap bound (layout-names.mjs).
  if (layouts?.length) for (const r of layoutNameRules({ skeleton, layouts })) add(judge(r.id, r.area, r.says, r.items, opts));
  // How a shadow changes, a slot or a swap for one kind of content, the gap between two parts (shape-rules.mjs).
  for (const r of shapeRules({ skeleton })) add(judge(r.id, r.area, r.says, r.items, opts));
  // Whether the library needed a component: one nothing uses, one that is another with an option (need-rules.mjs).
  for (const r of needRules({ props, skeleton, examples, usage })) add(judge(r.id, r.area, r.says, r.items, opts));
  // What the boxes say: text over text or an icon, a part cut off or outside its parent (layout-faults.mjs). A fault is
  // never a way of building, so it is never put to the team as a question: what has one is to fix.
  for (const r of layoutRules({ skeleton })) { const j = judge(r.id, r.area, r.says, r.items, opts); if (j && j.status === 'decide') j.status = 'fix'; add(j); }
  // What a component's words need: the text properties a use must set, room for its longest words, and the name an
  // icon-only use keeps (content-rules.mjs).
  for (const r of contentRules({ props, skeleton, examples })) add(judge(r.id, r.area, r.says, r.items, opts));

  // Component names.
  // A part's name is its root's and its own (table/Row): each is written in the system's case.
  const segs = (n) => String(n).split('/').map((x) => x.trim()).filter(Boolean);
  const nameCase = dominantCase(names.flatMap(segs));
  add(judge('component-name-case', 'naming', `A component is named in ${nameCase}`, names.map((n) => ({ component: n, value: n, fits: segs(n).every((x) => caseFits(x, nameCase)) })), opts));

  // Each kind of property: how it is written, and the word it begins or ends with.
  // A yes/no is named as one whether Figma makes it a boolean property or a variant of true and false: in code both are
  // the same boolean prop, so they are held to the same rules (byName). The variant's options are still a variant's.
  const byKind = {}, byName = {};
  const yesNoVariant = (d) => d.type === 'VARIANT' && (d.variantOptions ?? []).length === 2 && (d.variantOptions ?? []).every((o) => /^(true|false)$/i.test(o));
  for (const n of names) for (const [key, d] of Object.entries(props[n]?.properties ?? {})) {
    const item = { component: n, value: propName(key), def: d };
    (byKind[d.type] ??= []).push(item);
    (byName[yesNoVariant(d) ? 'BOOLEAN' : d.type] ??= []).push(item);
  }
  for (const [type, list] of Object.entries(byName)) {
    const both = type === 'BOOLEAN' && list.some((i) => i.def.type === 'VARIANT');
    const kind = both ? 'yes/no' : KINDS[type] ?? type.toLowerCase();
    const a = /^[aeiou]/.test(kind) ? 'An' : 'A';
    const id = (KINDS[type] ?? type.toLowerCase()).replace(/ /g, '-');   // the same id whatever it is called, so an answer stays
    const c = dominantCase(list.map((i) => i.value));
    // The word a name begins or ends with is a boolean property's own (showIcon shows a layer): a variant of true and
    // false names a state (disabled, active), and is never told to begin with "show".
    const own = both ? list.filter((i) => i.def.type === 'BOOLEAN') : list, values_ = own.map((i) => i.value), whatOwn = both ? 'A boolean property' : null;
    const what = `${a} ${kind} property`;   // a yes/no property, a boolean or a variant of true and false, said shortly (the owner's, 1 December 2026)
    add(judge(`${id}-property-case`, 'naming', `${what} is named in ${c}`, list.map((i) => ({ ...i, fits: caseFits(i.value, c) })), opts));
    const pre = own.length ? affix(values_, 'start') : null, post = own.length ? affix(values_, 'end') : null;
    const cap = (w) => w.replace(/^\w/, (x) => x.toUpperCase());
    if (pre) add(judge(`${id}-property-prefix`, 'naming', `${whatOwn ?? what} begins with "${pre}" (${pre}${cap('thing')})`, own.map((i) => ({ ...i, fits: wordsOf(i.value)[0] === pre && wordsOf(i.value).length > 1 })), opts));
    if (post) add(judge(`${id}-property-suffix`, 'naming', `${whatOwn ?? what} ends with "${cap(post)}" (thing${cap(post)})`, own.map((i) => ({ ...i, fits: wordsOf(i.value).at(-1) === post && wordsOf(i.value).length > 1 })), opts));
  }

  // Variant options: how each is written, and a yes/no axis's two options.
  // A number (style=1) or a placeholder ((Select a preset)) is not written in any case, and is left out.
  const options = (byKind.VARIANT ?? []).flatMap((i) => (i.def.variantOptions ?? []).filter((o) => /[A-Za-z]/.test(o) && !/^\(.*\)$/.test(o)).map((o) => ({ component: i.component, value: `${i.value}=${o}`, option: o, prop: i.value })));
  const optCase = dominantCase(options.map((o) => o.option).filter((o) => !/^(true|false)$/i.test(o)));
  add(judge('variant-option-case', 'naming', `A variant option is written in ${optCase} (${optCase === 'camelCase' ? 'default, inProgress' : 'as most are'})`, options.filter((o) => !/^(true|false)$/i.test(o.option)).map((o) => ({ ...o, fits: caseFits(o.option, optCase) })), opts));
  const yesNo = options.filter((o) => /^(true|false)$/i.test(o.option));
  if (yesNo.length) {
    const lower = yesNo.filter((o) => /^(true|false)$/.test(o.option)).length >= yesNo.length / 2;
    add(judge('variant-boolean-options', 'naming', `A yes/no variant's options are ${lower ? 'true and false' : 'True and False'}`, yesNo.map((o) => ({ ...o, fits: lower ? /^(true|false)$/.test(o.option) : /^(True|False)$/.test(o.option) })), opts));
  }

  // Layers: named by the team, not left with Figma's own names; and written in one case.
  const layers = names.map((n) => ({ n, l: layerNames(n, structure[n], values[n], components, skeleton[n]), auto: autoTexts(skeleton[n]) })).filter((x) => x.l.length);
  // The building blocks (.tableRow), kept apart in the skeleton: no component of the system, but their layers are named too.
  const blockLayers = Object.entries(skeleton?._blocks ?? {}).map(([n, b]) => ({ n, l: layerNames(n, {}, {}, components, b), auto: autoTexts(b) })).filter((x) => x.l.length);
  const named = layers.flatMap(({ n, l }) => l.filter((x) => !isAutoNamed(x)).map((x) => ({ component: n, value: x })));
  const layerCase = dominantCase(named.map((x) => x.value));
  // Each layer Figma named comes with a name to take, from what it is and holds, in the case the layers already use.
  const skOf = (n) => skeleton?.[n] ?? skeleton?._blocks?.[n];
  add(judge('layers-named', 'naming', 'Every layer has a name of its own (never Figma\'s "Frame 235")', [...layers, ...blockLayers].map(({ n, l, auto }) => {
    const figmas = l.filter((x) => isAutoNamed(x) || auto?.has(x));
    const names = figmas.length ? layerNamesFor(skOf(n), new Set(figmas), layerCase) : new Map();
    return { component: n, value: figmas.join(', '), ...(figmas.length && figmas.every((x) => names.has(x)) ? { to: figmas.map((x) => names.get(x)).join(', ') } : {}), fits: !figmas.length };
  }), opts));
  add(judge('layer-name-case', 'naming', `A layer is named in ${layerCase}`, named.map((x) => ({ ...x, fits: caseFits(x.value, layerCase) })), opts));

  // Auto layout: on the component's frame, on every variant of two layers or more, and on each row of content inside a
  // variant that is placed by hand (rowsByHand).
  const laid = names.filter((n) => structure[n]).map((n) => {
    const s = structure[n], v = values[n]?.hygiene;
    const frame = s.layout ?? s.box?.layout;
    const without = v?.noAutoLayout ?? [], rows = rowsByHand(skeleton?.[n]);
    return { component: n, value: [frame && frame !== 'NONE' ? null : 'its frame', without.length ? `${without.length} variant${without.length === 1 ? '' : 's'}` : null, rows.length ? rows.join(', ') : null].filter(Boolean).join(', '),
      fits: !!frame && frame !== 'NONE' && !without.length && !rows.length };
  });
  add(judge('auto-layout', 'layout', 'Every component and variant uses auto layout', laid, opts));

  // Variables: whether a component binds its own (advanced/<component>/…) or the shared ones, colour and spacing apart.
  for (const [kind, label] of [['colour', 'colours'], ['spacing', 'spacing, gaps and radii']]) {
    const seen = names.map((n) => ({ n, t: boundTokens(structure[n], values[n], varNames)[kind] })).filter((x) => x.t.length);
    if (!seen.length) continue;
    // Two ways a system goes: its components bind the shared variables directly, or variables made for each of them
    // (<prefix>/<component>/…). Which one is the team's to say (answers: 'own' or 'shared'); until then, the way more
    // components go is put to them, with the other beside it.
    const id = `${kind}-variables`;
    const prefixes = seen.flatMap(({ n, t }) => t.map((tok) => ownToken(tok, n)).filter((p) => p !== null));
    const prefix = top(prefixes)[0];
    const template = `${prefix ? prefix + '/' : ''}<component>/…`;
    const shared = seen.flatMap(({ n, t }) => t.filter((tok) => ownToken(tok, n) === null));
    const example = top(shared)[0];
    const isOwn = (n, tok) => ownToken(tok, n) !== null;
    const byWay = (way) => seen.map(({ n, t }) => { const off = t.filter((tok) => (way === 'own' ? !isOwn(n, tok) : isOwn(n, tok))); return { component: n, value: off.join(', '), fits: !off.length }; });
    const SAYS = {
      own: `A component's ${label} use its own variables (${template})`,
      shared: `A component's ${label} use the shared variables${example ? ` (${example})` : ''}`,
    };
    const said = answers[id] === 'own' || answers[id] === 'shared' ? answers[id] : null;
    const way = said ?? (byWay('own').filter((x) => x.fits).length > byWay('shared').filter((x) => x.fits).length ? 'own' : 'shared');
    const other = way === 'own' ? 'shared' : 'own';
    const r = judge(id, 'variables', SAYS[way], byWay(way), { ...opts, answers: { ...answers, [id]: said ? true : answers[id] } });
    // Which way is the system's architecture, never the engine's guess: until the team says, it is to decide.
    if (r && !said && r.status === 'fix') r.status = 'decide';
    if (r) { r.way = way; r.template = template; r.ways = [way, other].map((w) => ({ way: w, says: SAYS[w], follows: byWay(w).filter((x) => x.fits).length })); add(r); }
  }

  // A component's colours never bind a raw colour (a primitive) straight: a semantic or the component's own variable
  // stands between them, so a change of palette moves through one place. On unless the team turned it off (answered
  // false), unlike the rules most components only happen to follow (the owner's, 22 December 2026). The colour a
  // failing contrast is offered follows the same answer (contrast-fix.mjs, primitivesAllowed).
  {
    const items = names.map((n) => ({ n, t: boundTokens(structure[n], values[n], varNames).colour })).filter((x) => x.t.length)
      .map(({ n, t }) => { const raw = t.filter(primitive); return { component: n, value: raw.join(', '), fits: !raw.length }; });
    const r = judge(NO_PRIMITIVE, 'variables', 'A component\'s colours use no raw colour (primitive) directly', items, { ...opts, min: 1, answers: { ...answers, [NO_PRIMITIVE]: answers[NO_PRIMITIVE] === false ? false : true } });
    if (r && answers[NO_PRIMITIVE] !== true) r.by = 'default';
    add(r);
  }

  // Where a component's padding sits: on its own frame, or on a layer inside it (a Content frame), as most do.
  const padded = (p) => Array.isArray(p) && p.some((x) => x > 0);
  const padWhere = names.map((n) => {
    const st = structure[n] ?? {};
    const own = !!(st.paddingVar?.tb || st.paddingVar?.lr) || padded(st.paddingPx), inside = (st.childFramePadding ?? []).length > 0;
    return own || inside ? { component: n, where: own ? 'frame' : 'inside', inner: (st.childFramePadding ?? []).map((x) => x.name).filter(Boolean) } : null;
  }).filter(Boolean);
  const padWay = top(padWhere.map((x) => x.where))[0];
  add(judge('padding-where', 'layout', padWay === 'inside' ? 'A component\'s padding sits on a layer inside it (a Content frame), not on its own frame' : 'Padding sits on the component\'s own frame',
    padWhere.map((x) => ({ component: x.component, value: x.where === 'frame' ? 'its own frame' : x.inner.join(', ') || 'a layer inside it', fits: x.where === padWay })), opts));

  // A yes/no variant changes how the component looks. One whose two variants differ only in layers shown or hidden
  // (the same fill, stroke, text, padding, gap and corners, one holding the other's layers and more) is a boolean
  // property in all but name: a boolean on that layer does it, with half the variants. A layer swapped for another (a
  // value in place of a placeholder) or a style that changes with it keeps it a variant.
  const axesOf = (v) => Object.fromEntries(String(v).split(',').map((x) => x.trim().split('=')).filter((x) => x.length === 2).map(([k, v2]) => [k.trim(), v2.trim()]));
  const sameStyle = (a, b) => ['paddingPx', 'gapPx', 'radiusPx', 'fontSize', 'colors'].every((k) => JSON.stringify(a?.[k] ?? null) === JSON.stringify(b?.[k] ?? null));
  const shows = (byKind.VARIANT ?? []).filter((i) => yesNoVariant(i.def)).map((i) => {
    const vs = Object.entries(structure[i.component]?.variants ?? {});
    const pairs = [];
    for (const [tn, t] of vs) {
      const ta = axesOf(tn);
      if (String(ta[i.value] ?? '').toLowerCase() !== 'true') continue;
      const f = vs.find(([fn]) => { const fa = axesOf(fn); return String(fa[i.value] ?? '').toLowerCase() === 'false' && Object.entries(ta).every(([k, v]) => k === i.value || fa[k] === v); });
      if (f) pairs.push([t, f[1]]);
    }
    if (!pairs.length) return null;
    const layersShown = new Set();
    const only = pairs.every(([t, f]) => {
      const lt = new Set(t.layers ?? []), lf = new Set(f.layers ?? []);
      const sub = (a, b) => [...a].every((x) => b.has(x));
      const grows = (lt.size !== lf.size && (sub(lt, lf) || sub(lf, lt))) || (lt.size === lf.size && sub(lt, lf) && t.inFlow !== f.inFlow);
      for (const x of lt) if (!lf.has(x)) layersShown.add(x);
      for (const x of lf) if (!lt.has(x)) layersShown.add(x);
      return grows && sameStyle(t, f);
    });
    const shown = [...layersShown].slice(0, 3);
    return { component: i.component, prop: i.value, value: `${i.value}: ${only ? (shown.length ? shown.join(', ') : 'a layer') + (layersShown.size > 3 ? '…' : '') : 'restyles it'}`, fits: !only };
  }).filter(Boolean);
  add(judge('yes-no-variant-restyles', 'wiring', 'Showing or hiding a layer is a boolean, not a variant', shows, opts));

  // Description.
  // One that says nothing past the component's name and the words every description here shares counts as none
  // (says-nothing.mjs, the same reading the catalog makes).
  const common = commonWords(names.map((n) => props[n]?.description ?? ''));
  const described = names.filter((n) => props[n]).map((n) => {
    const text = String(props[n].description ?? '').trim();
    const has = !!text || values[n]?.hygiene?.description === true;
    const empty = !!text && saysNothing(text, n, { common });
    return { component: n, value: empty ? `"${text.slice(0, 60)}" says nothing past its name` : '', fits: has && !empty };
  });
  add(judge('description', 'documentation', 'Every component has a description in Figma', described, opts));

  // The variant axes the system uses, with their options: a vocabulary to reuse rather than a rule.
  const axes = new Map();
  for (const i of byKind.VARIANT ?? []) {
    const a = axes.get(i.value) ?? { name: i.value, components: [], options: {} };
    a.components.push(i.component);
    for (const o of i.def.variantOptions ?? []) a.options[o] = (a.options[o] ?? 0) + 1;
    axes.set(i.value, a);
  }
  const variantAxes = [...axes.values()].filter((a) => a.components.length >= 2)
    .sort((a, b) => b.components.length - a.components.length || a.name.localeCompare(b.name))
    .map((a) => ({ name: a.name, components: a.components.length, options: Object.entries(a.options).sort((x, y) => y[1] - x[1]).map(([o]) => o) }));

  // How each component is built inside: its layers, wiring, nesting, styles, placement, and each family's shape.
  const arch = architecture(skeleton, props, add, opts);
  // Which token each layer of each variant binds, and whether it is the right one.
  bindingRules(skeleton, varNames, add, opts, tokens);
  // How the tokens themselves are layered, read from their aliases (token-layers.mjs): a token is a place, not a component.
  // An order rule's detail (where each part goes, with a name that does) rides with it to its panel.
  for (const r of tokenRules(tokens, { components: names, broken: brokenAliases })) { const j = judge(r.id, 'tokens', r.says, r.items, r.detail ? { ...opts, detail: r.detail } : opts); if (j && r.places) j.places = r.places; add(j); }

  const questions = rules.filter((r) => r.status === 'decide').map((r) => ({ id: r.id, ask: `${r.says}? ${r.follows} of ${r.of} do. Is it the rule? If it is, ${r.toFix.length} ${r.toFix.length === 1 ? 'is' : 'are'} to fix.` }));
  // The checks that wait on a fresh read of Figma: what they need, the last capture does not keep (capture-waits.mjs).
  const waiting = captureWaits(skeleton);
  // For an agent filling a component in: the text properties a use must set, and how many words its uses give each.
  const given = examples?.components ? givenProps({ props, examples }) : {}, lengths = examples?.components ? labelLengths({ props, skeleton, examples }) : {};
  const content = Object.keys(given).length || Object.keys(lengths).length ? { content: { given, lengths } } : {};
  return { figma: { components: names.length, rules, vocabulary: { variantAxes }, families: arch.families, ...content, ...(waiting.length ? { waiting } : {}) }, questions };
}

// The rules the team decided (answered yes, or chose the way for the variables a component binds) and what breaks each:
// what a run fails on, beside the gates (a gate compares Figma with the code; this is Figma beside its own rules).
// → { decided: [rule], broken: [rule] }
// The code's rules (code-grammar.mjs, g.code) are decided the same way and count the same.
export function decidedRules(g) {
  const decided = [...(g?.figma?.rules ?? []), ...(g?.code?.rules ?? [])].filter((r) => r.by === 'team' || r.held);
  return { decided, broken: decided.filter((r) => r.toFix.length) };
}
// What a pipeline is told, in two severities (--construction-check): an error is a rule the team decided that a
// component breaks, and fails the run; a warning is a rule nobody has decided yet that components already break, said
// and never failing, so a pipeline shows the work ahead without blocking on it. Both sides' rules count, Figma's and
// the code's. → { errors: [rule], warnings: [rule] }
export function checkSeverities(g) {
  const { broken } = decidedRules(g);
  const all = [...(g?.figma?.rules ?? []), ...(g?.code?.rules ?? [])];
  return { errors: broken, warnings: all.filter((r) => r.by !== 'team' && !r.held && r.status !== 'rule' && r.toFix.length) };
}

// A rule every component followed is held from then on, without anyone deciding it: a warning that reached zero
// becomes a failure the next time something breaks it, so the work that got it there is never undone quietly. before:
// the grammar the last build wrote (contracts/construction.json), whose rules carry the date each was first followed by
// every component (held.since). A rule the team turned off (answered no) is never held. Mutates g's rules. → g
export function holdRules(g, before, { at = new Date().toISOString() } = {}) {
  const prev = new Map([...(before?.figma?.rules ?? []), ...(before?.code?.rules ?? [])].map((r) => [r.id, r]));
  for (const r of [...(g?.figma?.rules ?? []), ...(g?.code?.rules ?? [])]) {
    if (r.by === 'team') continue;   // decided already: held by the team's own word
    const p = prev.get(r.id);
    const built = before?._built?.at ?? (typeof before?._built === 'string' ? before._built : null);
    const since = p?.held?.since ?? (p?.status === 'rule' ? (built ?? at) : null) ?? (r.status === 'rule' ? at : null);
    if (!since) continue;
    r.held = { since: String(since).slice(0, 10) };
    if (r.toFix.length) r.status = 'fix';
  }
  // A held rule is no longer the team's to decide: it is not asked again.
  const held = new Set([...(g?.figma?.rules ?? []), ...(g?.code?.rules ?? [])].filter((r) => r.held).map((r) => r.id));
  if (Array.isArray(g?.questions)) g.questions = g.questions.filter((q) => !held.has(q.id));
  return g;
}
// One rule as a pipeline reads it, whichever side it is: what it says, how many follow it, where the team decided it
// (a lint config, when that is what decided it), and each place that breaks it.
export function checkEntry(r, severity) {
  return { severity, rule: r.id, says: r.says, side: r.side ?? (String(r.id).startsWith('code-') ? 'code' : 'figma'), follows: r.follows, of: r.of,
    ...(r.decidedIn ? { decidedIn: r.decidedIn } : {}),
    breaks: (r.toFix ?? []).map((t) => ({ ...(t.component ? { component: t.component } : {}), ...(t.where ? { where: t.where } : {}), value: t.value })) };
}
// Each place that breaks a rule, as a GitHub Actions annotation (::error / ::warning) a pull request shows, from the
// entries checkEntry writes; a Figma rule's carries the fix the Rules page gives. → [line]
export function annotationsOf(entries = []) {
  const esc = (x) => String(x ?? '').replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  return entries.flatMap((e) => e.breaks.map((b) => {
    const fix = e.side === 'figma' ? fixOf({ id: e.rule, says: e.says }, b)?.say : null;
    const title = `${e.side === 'code' ? 'Code' : 'Figma'} rule: ${e.says}`.replace(/[,:]/g, (c) => (c === ',' ? '%2C' : '%3A'));
    return `::${e.severity} title=${title}::${esc(`${b.component ?? b.where ?? 'The system'}${b.value ? `: ${b.value}` : ''}${fix && fix !== b.value ? ` → ${fix}` : ''}`)}`;
  }));
}

// The run's summary lines for it: none until the team decided a rule. → [line]
export function constructionLines(g, { max = 6 } = {}) {
  const { decided, broken } = decidedRules(g);
  // A held rule is one every component once followed, not one the team decided: said apart, and only once it is broken.
  const team = decided.filter((r) => r.by === 'team');
  if (!broken.length) return team.length ? [`**Construction.** The ${team.length === 1 ? 'rule' : `${team.length} rules`} the team decided ${team.length === 1 ? 'is' : 'are'} followed by every component.`] : [];
  const n = new Set(broken.flatMap((r) => r.toFix.map((x) => x.component))).size;
  const held = decided.length - team.length;
  const of = held ? `${team.length ? `the ${team.length} the team decided and ` : ''}the ${held} every component once followed` : `the ${decided.length} rules the team decided`;
  return [`**Construction.** ${broken.length} of ${of} ${broken.length === 1 ? 'is' : 'are'} broken, by ${n} component${n === 1 ? '' : 's'}:`,
    ...broken.slice(0, max).map((r) => { const c = [...new Set(r.toFix.map((x) => x.component))]; return `- ${r.says}: ${c.slice(0, 4).join(', ')}${c.length > 4 ? ` and ${c.length - 4} more` : ''}`; }),
    ...(broken.length > max ? [`- and ${broken.length - max} more`] : []),
    'Each one\'s fix is on the control center\'s Rules page (rms-design-system-engine --figma-fix <component> writes the renames).'];
}

// The grammar in a few lines: each rule with how many follow it, then the axes most used.
export function grammarLines(g, { axes = 8, options = 6 } = {}) {
  const f = g?.figma;
  if (!f?.rules?.length) return [];
  const lines = [`How this system builds a component in Figma (from its ${f.components} components). A new or changed component follows each line; one still to decide, as the component it is like does:`];
  const fix = (r) => `${r.toFix.length} to fix`;
  for (const r of f.rules) lines.push(`- ${r.says}: ${r.status === 'rule' ? `the rule, every component follows it` : r.status === 'fix' ? `${r.follows} of ${r.of} follow it, ${fix(r)}${r.by === 'team' ? ' (the team\'s rule)' : r.held ? ` (held: every component followed it on ${r.held.since})` : ''}` : `${r.follows} of ${r.of} follow it; the team decides whether it is the rule (then ${fix(r)})`}.`);
  const va = f.vocabulary?.variantAxes ?? [];
  if (va.length) lines.push(`- Variant axes it already uses: ${va.slice(0, axes).map((a) => `${a.name} (${a.options.slice(0, options).join(' | ')}${a.options.length > options ? ' …' : ''})`).join(' · ')}.`);
  const given = Object.entries(f.content?.given ?? {});
  if (given.length) lines.push(`- Text properties a use must set (their default is a placeholder, or every use sets them), wherever their layer shows: ${given.slice(0, axes).map(([c, p]) => `${c} (${p.join(', ')})`).join(' · ')}${given.length > axes ? `; and ${given.length - axes} more components` : ''}.`);
  const wait = waitLine(f.waiting);
  if (wait) lines.push(wait);
  return lines;
}

// camelCase of a name: Show Hint Text, ShowHintText, ↳ expanded → showHintText, expanded.
export const camelOf = (s) => String(s ?? '').replace(/^\u21b3\s*/, '').split(/[\s_-]+/).filter(Boolean).map((w, i) => (i ? w[0].toUpperCase() : w[0].toLowerCase()) + w.slice(1)).join('');
const casedAs = (s, rule) => (/camel/i.test(rule) ? camelOf(s) : /pascal/i.test(rule) ? camelOf(s).replace(/^\w/, (c) => c.toUpperCase()) : /kebab/i.test(rule) ? wordsOf(s).join('-') : /snake/i.test(rule) ? wordsOf(s).join('_') : /title/i.test(rule) ? wordsOf(s).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') : s);
const caseIn = (says) => (says.match(/in (camelCase|PascalCase|kebab-case|snake_case|Title Case)/) ?? [])[1] ?? 'camelCase';

export function fixOf(rule, e) {
  const v = String(e?.value ?? ''), id = rule?.id ?? '', says = rule?.says ?? '';
  const word = (says.match(/"(\w+)"/) ?? [])[1] ?? '';
  const cap = (w) => w.replace(/^\w/, (c) => c.toUpperCase());
  const FAMILY = { 'variant-grid': `Add the variants its options leave out (${v}), or remove the option that makes them`, 'family-axis-options': `Give the axis the options its family takes: ${v}`, 'family-defaults': `Start it on its family's option: ${v}`, 'family-property-order': `Order its properties as its family does: ${v}`, 'family-sizing': `Size its frame as its family does: it ${v}`, 'family-states': `Add the states its family answers: ${v}`, 'family-text-fit': `Fit its text as its family does: ${v}`, 'family-align': `Align its content as its family does: ${v}`, 'family-stretch': `Let the part its family lets fill the frame: ${v}`, 'family-padding': `Bind the padding its family binds: ${v}`, 'family-limits': `Set the minimum and maximum its family sets: ${v}`, 'family-fill': `Bind its fill as its family does: ${v}`, 'family-annotated': `Annotate it in Figma as its family is: ${v}`, 'family-size-steps': `Pad and space it at each size as its family does: ${v}`, 'family-parts-shown': `Show its parts as its family does: ${v}`, 'family-property-changes': `Make the property change what it changes across its family: ${v}`, 'property-names-say-layer': `Rename the property after the layer it drives, or the layer after what it is: ${v}`, 'no-twins': `Look at it beside its twin: keep both, or make one component with an option (${v})`, 'nested-exposed': `Expose the nested component in the parent's properties panel: ${v}`, 'declared-tiers': `Point it at a token its tier may reference: ${v}`, 'part-one-name': `Rename the part as the library names it: ${v}`, 'part-order': `Put its parts in the library's order: ${v}`, 'icon-with-label': `Use the icon size the library puts beside this text style: ${v}`, 'component-used': 'Look at whether the library needs it: use it on a page or in another component, or remove it', 'no-option-twins': `Look at it beside the component it repeats: use that one with its option (${v})`, 'component-in-products': 'Look at whether a product needs it: use it in one, or retire it', 'family-holds': `Look at what it holds beside its family: it ${v}`, 'corners-one-variable': `Bind one radius variable to all four corners: ${v}`, 'opacity-bound': `Bind its opacity to a variable: ${v}`, 'border-bound': `Bind its border's weight to a variable: ${v}`, 'border-align': `Move its border to where most sit: ${v}`, 'text-style-described': 'Write what the text style is for in its description', 'text-style-used': 'Use the text style in a component, or delete it', 'text-style-as-described': `Set the component it names in the text style, or take it out of the description: ${v}`, 'props-given': `Start the property on placeholder words, so a use that leaves it shows it is unset: ${v}`, 'text-room': `Let the text end in an ellipsis, or give it a maximum width: ${v}`, 'icon-only-named': `Set the hidden label on each icon-only use, as what a screen reader calls it: ${v}`, 'swap-preferred': `List the components it prefers: ${v}`, 'default-in-use': `Start it on what its uses take: ${v}`, 'words-case': `Write its words as most components do: ${v}`, 'shadow-one-way': `Change its shadow between variants as most components do: ${v}`, 'state-one-way': `Show its hover and press as most components do: ${v}`, 'size-scale-height': `Give it the library's height at that size: ${v}`, 'size-scale-icon': `Give it the library's icon size at that size: ${v}`, 'slot-or-swap': `Make the property the kind most of its name are: ${v}`, 'part-gap': `Bind the gap most frames use between these parts: ${v}`, 'layout-faults': `Move or resize the layers so each fits its frame and none overlaps text: ${v}`, 'layouts-named': `Name each frame after the code's layout part it is laid out as: ${v}`, 'layout-gap-bound': `Bind each frame's gap to a spacing variable: ${v}` };
  const ACROSS = { 'one-prop-name': `Rename the property with the system's name for it: ${v}`, 'one-prop-values': `Give the property the options most components take, or say why it differs: ${v}` };
  if (ACROSS[id]) return { what: null, say: ACROSS[id] };
  if (FAMILY[id]) return { what: null, say: FAMILY[id] };
  // A property to add, wired to its layer, as figma-ops' addProperty takes it: named after the layer (Label → label,
  // a hidden Badge → showBadge), for the person's yes before it is written.
  const PROP_KIND = { 'texts-are-properties': 'text', 'icons-swappable': 'swap', 'hidden-layers-wired': 'boolean' };
  if (PROP_KIND[id] && v) {
    const of = e?.to ? String(e.to).split(', ') : [];
    // Its default: a boolean shows the layer, a text starts empty, a swap starts on the icon it holds now.
    const adds = v.split(', ').map((at, i) => { const leaf = camelOf(String(at).split('/').pop()) || 'layer', kind = PROP_KIND[id];
      return { op: 'addProperty', kind, name: kind === 'boolean' ? `show${cap(leaf)}` : leaf, layer: at, default: kind === 'boolean' ? true : kind === 'text' ? '' : of[i] ?? null }; }).filter((o) => o.default !== null);
    const words = { text: 'a text property', swap: 'an instance swap property', boolean: 'a boolean property' }[PROP_KIND[id]];
    return { what: null, say: `Add ${words} for ${v} and wire it to the layer${id === 'hidden-layers-wired' ? ', or delete the layer' : ''}`, adds };
  }
  if (id === 'component-name-case') { const to = v.split('/').map((x) => casedAs(x, caseIn(says))).join('/'); return { what: 'component', from: v, to, say: `Rename the component to ${to}` }; }
  if (/-property-case$/.test(id)) { const to = casedAs(v, caseIn(says)); return { what: 'property', from: v, to, say: `Rename the property ${v} to ${to}` }; }
  if (/-property-prefix$/.test(id)) { const to = word + cap(camelOf(v)); return { what: 'property', from: v, to, say: `Rename the property ${v} to ${to}, if it shows or hides a layer. Otherwise make it a variant` }; }
  if (/-property-suffix$/.test(id)) { const to = camelOf(v).replace(new RegExp(`${word}$`, 'i'), '') + cap(word); return { what: 'property', from: v, to, say: `Rename the property ${v} to ${to}` }; }
  if (id === 'variant-option-case' || id === 'variant-boolean-options') {
    const [prop, opt] = [v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)];
    const to = id === 'variant-option-case' ? casedAs(opt, caseIn(says)) : /true and false/.test(says) ? opt.toLowerCase() : cap(opt.toLowerCase());
    return { what: 'option', prop, from: opt, to, say: `Rename the option ${opt} of ${prop} to ${to}` };
  }
  if (id === 'layer-name-case') { const to = casedAs(v, caseIn(says)); return { what: 'layer', from: v, to, say: `Rename the layer ${v} to ${to}` }; }
  // A token's name, as the other renames are: the whole name it takes, each part out of the system's case recased, so
  // the person reads the name to give it rather than which parts to work out (the owner's, 16 November 2026).
  // A token named with another word for the system's idea (pressed where the system says press): the whole name it
  // takes, as the other renames say it, never the two words left for the person to put together (the owner's,
  // 16 November 2026).
  if (id === 'token-one-name' && e?.where && v) {
    const words = new Map(v.split(/;\s*|\s+·\s+/).map((p) => /^(.+), where the system says (.+)$/.exec(p)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2]]));
    const to = String(e.where).split('/').map((s) => words.get(s.toLowerCase()) ?? s).join('/');
    if (words.size && to !== e.where) return { what: null, from: e.where, to, say: `Rename it to ${to}` };
  }
  // A token's parts out of the system's order (its state, its size, its category word, what a colour is for beside its
  // state or variant): the whole name it takes, worked out where the rule was read (token-grammar.mjs, its item's to).
  if (/^token-(segment|category|property|variant)-order$/.test(id) && e?.where && e?.to && e.to !== e.where) return { what: null, from: e.where, to: e.to, say: `Rename it to ${e.to}` };
  if (id === 'token-name-case' && e?.where && v) {
    const off = new Set(v.split(', ')), to = String(e.where).split('/').map((s) => (off.has(s) ? casedAs(s, caseIn(says)) : s)).join('/');
    if (to !== e.where) return { what: null, from: e.where, to, say: `Rename it to ${to}` };
  }
  if (id === 'layers-named') {
    const layers = v.split(', '), to = e?.to ? String(e.to).split(', ') : null;
    // With a name for each, a rename to take: Frame 3 → content.
    if (to && to.length === layers.length) return { what: null, say: `Rename ${layers.map((l, i) => `${l} to ${to[i]}`).join(', ')}`, layers, renames: layers.map((l, i) => ({ from: l, to: to[i] })) };
    return { what: null, say: `Name ${v} after what ${v.includes(',') ? 'each holds' : 'it holds'}`, layers };
  }
  if (id === 'auto-layout') return { what: null, say: `Lay out ${v} with auto layout` };
  if (/-variables$/.test(id)) return { what: null, say: rule.way === 'own' ? `It binds ${v} directly: bind a variable made for it (${rule.template ?? '<component>/…'}) that points at it instead` : `It binds ${v}, a variable made for it: bind the shared variable it points at instead` };
  if (id === 'description') return { what: null, say: /says nothing past its name/.test(v) ? 'Rewrite its description in Figma to say what it is for and when to use it' : 'Write its description in Figma' };
  if (id === 'padding-where') return { what: null, say: `Its padding is on ${v}: ${/inside it \(/.test(says) ? 'move it to a layer inside it' : 'move it to its own frame'}` };
  if (id === 'layer-order') return { what: null, say: `Its layers are in this order: ${v}. Put them in the system's order` };
  if (id === 'family-page') return { what: null, say: `It is ${v}: move it to its family's page` };
  if (id === 'yes-no-variant-restyles') { const at = v.indexOf(': '), prop = e?.prop ?? v.slice(0, at), shown = v.slice(at + 2); return { what: null, say: `${prop} only shows or hides ${shown}: make that a boolean property on the layer, and remove the ${prop} variant` }; }
  const ARCH = {
    'token-name-case': `Rename its parts in the system's case: ${v}`,
    'token-one-name': `Rename it with the system's word: ${v}`,
    'token-one-scale': `Name its size on the system's scale: ${v}`,
    'token-scale-order': `Give its steps values that grow: ${v}`,
    'token-states': `Add the state tokens it lacks: ${v}`,
    'token-states-modes': `Give each state a value in every mode its rest has: ${v}`,
    'token-segment-order': `Rename it with its parts in the system's order: ${v}`,
    'token-on-scale': `Give it a value on the system's scale: ${v}`,
    'token-category-order': `Rename it with its parts in the system's order: ${v}`,
    'token-property-order': `Rename it with its parts in the system's order: ${v}`,
    'token-variant-order': `Rename it with its parts in the system's order: ${v}`,
    'token-on-colour': `Add the colour for what sits on it: ${v}`,
    'text-styles': `Give ${v} a text style`,
    'effect-styles': `Give the shadow on ${v} an effect style`,
    'hidden-layers-wired': `Wire ${v} to a boolean property that shows it, or delete it`,
    'texts-are-properties': `Add a text property for ${v} and wire it to the layer`,
    'icons-swappable': `Add an instance swap property for ${v} and wire it to the layer`,
    'properties-wired': `Wire the property ${v} to the layer it should drive, or delete it`,
    'icons-are-instances': `Replace ${v} with an instance of the icon component`,
    'no-absolute-layers': `Put ${v} back in the auto layout flow`,
    'no-copies': `Replace ${v} with an instance of the component it copies`,
    'nested-from-this-file': `Swap ${v} for this file's own component`,
    'variables-from-this-file': `Bind this file's variables instead of ${v}`,
    'no-pinned-modes': `Remove the pinned mode (${v})`,
    'variants-one-structure': `Give every variant the same layers (${v} now), and show or hide what differs with a property`,
    'states-interactive': 'Add the prototype reactions: on hover change to the hover variant, on press to the pressed one',
    'swaps-preferred': `List the components ${v} takes (its preferred values)`,
    'in-a-section': 'Move it into a section of its page',
    'links-to-code': 'Add a dev resource that links to its code',
    'state-tokens': `Bind each state's own token: ${v}`,
    'own-tokens': `Bind its own token or a shared one instead of ${v}`,
    'text-colour-tokens': `Bind a text colour, not a surface one: ${v}`,
    'no-base-tokens': `Bind the semantic or component token that points at it instead: ${v}`,
    'family-radius': `Bind the family's radius token: it ${v}`,
    'shared-tokens-shared': `Move it to its component's own tokens, or bind it where it is meant to be shared: ${v}`,
    'own-tokens-used': 'Bind it where its component needs it, or delete it',
    'token-alias-chains': `Point it nearer its value, at the token its chain ends on: ${v}`,
    'token-role': v,
    'axis-one-question': `Split it into one property per kind: ${v}`,
    'variants-few': v,
    'variant-more-than-one': `Remove the property and keep what its one option draws: ${v}`,
    'variant-option-draws-alike': `Remove the option, or make it draw differently from the one it is like: ${v}`,
    'token-name-collection': `Rename it as its collection names its tokens, or move it to the collection its name belongs to (${v})`,
  };
  if (id.startsWith('token-base-')) return { what: null, say: `Give it its value here, and point the layer above at it, instead of ${v}` };
  if (id.startsWith('token-layer-')) return { what: null, say: `Point it at a ${says.replace(/^A .* token points at a (.*) token$/, '$1')} token instead of ${v}` };
  if (ARCH[id]) return { what: null, say: ARCH[id] };
  if (id.startsWith('family-')) return { what: null, say: `Rebuild it as the family is built (${says.replace(/^A \w+ is built as /, '')}), where now ${v}` };
  return { what: null, say: v };
}

// ── Architecture: how each component is built inside, from the skeleton (figma-skeleton.snapshot.json, skeletonOf) ──
// Every layer of every variant tree, walked; an instance's own layers are its component's, never walked.
function layersOf(tree, out = [], path = '') {
  for (const c of tree?.c ?? []) { const at = path ? `${path}/${c.n}` : c.n; out.push({ ...c, at }); if (c.t !== 'INSTANCE') layersOf(c, out, at); }
  return out;
}
// A component's family: the first word of its name (button for buttonPrimary, card for card/Row).
export const familyOf = (name) => wordsOf(String(name).split('/')[0])[0] ?? String(name);
// A tree's shape in a few words: its root's layout and what it holds, in order (an instance by its component).
// generic: each nested component as "a component" (so a family compares how it is built, not which pieces it holds), and
// no sizing (a full-width variant is the same construction).
export function shapeOf(tree, { generic = false } = {}) {
  const l = tree?.layout;
  const dir = l ? `${l.dir === 'VERTICAL' ? 'vertical' : l.dir === 'HORIZONTAL' ? 'horizontal' : String(l.dir).toLowerCase()} auto layout` : 'no auto layout';
  const root = l && !generic ? `${dir}, ${String(l.w ?? 'fixed').toLowerCase()} × ${String(l.h ?? 'fixed').toLowerCase()}` : dir;
  const kids = (tree?.c ?? []).filter((c) => !c.hidden || c.wired?.visible).map((c) => (c.t === 'INSTANCE' ? (generic ? 'a component' : c.of?.name ? `${c.of.name}` : 'instance') : c.t === 'TEXT' ? 'text' : c.t === 'SLOT' ? 'slot' : /^(RECTANGLE|ELLIPSE|VECTOR|LINE|POLYGON|STAR|BOOLEAN_OPERATION)$/.test(c.t) && generic ? 'shape' : c.t.toLowerCase()) + (c.wired?.visible ? '?' : '') + (c.absolute ? ' (absolute)' : ''));
  return `${root}: ${kids.length ? kids.join(' → ') : 'nothing inside'}`;
}

function architecture(skeleton, props, add, opts) {
  const names = Object.keys(skeleton).filter((n) => !n.startsWith('_') && skeleton[n]?.trees?.length).sort();
  if (!names.length) return { families: [] };
  // A component's resting variant: the one its axes name default or rest (state=default), else its first.
  const REST = /=(default|rest|enabled|idle|off|false)\b/i;
  const sk = (n) => skeleton[n];
  const resting = (n) => { const v = sk(n).variants ?? []; const at = v.find(([vn]) => String(vn).split(/,\s*/).every((p) => !p.includes('=') || REST.test(p) || !/state/i.test(p)) && REST.test(vn)) ?? v[0]; return sk(n).trees[at?.[1] ?? 0]; };
  // A tree's structure alone: each layer's type and name, and what it holds; no value, size or visibility.
  const structure = (t) => JSON.stringify([t.t, t.n, (t.c ?? []).map(structure)]);
  const all = (n) => sk(n).trees.flatMap((t) => layersOf(t));
  const item = (component, off) => ({ component, value: [...new Set(off)].join(', '), fits: !off.length });
  const judgeAll = (id, area, says, items, check = null) => add(judge(id, area, says, items, { ...opts, check }));

  // Text: every text layer uses a text style.
  judgeAll('text-styles', 'styles', 'Every text layer uses a text style', names.filter((n) => all(n).some((l) => l.t === 'TEXT')).map((n) => item(n, all(n).filter((l) => l.t === 'TEXT' && !l.styles?.text).map((l) => l.at))));
  // Shadows: every layer with a shadow or blur uses an effect style.
  judgeAll('effect-styles', 'styles', 'Every shadow or blur uses an effect style', names.filter((n) => all(n).some((l) => l.effects) || sk(n).trees.some((t) => t.effects)).map((n) => item(n, all(n).filter((l) => l.effects && !l.styles?.effect).map((l) => l.at))));
  // Hidden layers: one hidden is shown by a property, never left hidden for nothing.
  judgeAll('hidden-layers-wired', 'wiring', 'A hidden layer is shown by a property, never left hidden for nothing', names.map((n) => item(n, all(n).filter((l) => l.hidden && !l.wired?.visible).map((l) => l.at))));
  // Properties: each boolean, text and swap property drives a layer.
  const WIRE = { BOOLEAN: 'visible', TEXT: 'characters', INSTANCE_SWAP: 'mainComponent' };
  judgeAll('properties-wired', 'wiring', 'Every boolean, text and swap property drives a layer', names.filter((n) => props[n]?.properties).map((n) => {
    const used = new Set(all(n).flatMap((l) => Object.entries(l.wired ?? {}).map(([k, v]) => `${k}:${v}`)));
    const off = Object.entries(props[n].properties).filter(([, d]) => WIRE[d.type]).map(([k, d]) => [k.replace(/#[^#]*$/, ''), WIRE[d.type]]).filter(([k, w]) => !used.has(`${w}:${k}`)).map(([k]) => k);
    return item(n, off);
  }));
  // Properties a component lacks: a text a person writes anew each time it is used, with no text property driving it, and
  // an icon a person picks for each use, with no swap property driving it. How many components already do it decides
  // whether it is the rule here, as for every rule.
  const ofName = (l) => (typeof l.of === 'string' ? l.of : l.of?.name) ?? null;
  const isIcon = (l) => l.t === 'INSTANCE' && /icon/i.test(ofName(l) ?? l.n ?? '');
  judgeAll('texts-are-properties', 'wiring', 'Every text a person writes anew in each use is a text property, never edited on the layer', names.filter((n) => all(n).some((l) => l.t === 'TEXT' && !l.hidden)).map((n) => item(n, all(n).filter((l) => l.t === 'TEXT' && !l.hidden && !l.wired?.characters).map((l) => l.at))));
  // Each icon's component goes with it (to), the swap property's default.
  judgeAll('icons-swappable', 'wiring', 'An icon inside a component is picked with a swap property, never swapped by hand', names.filter((n) => !/^icon/i.test(n) && all(n).some(isIcon)).map((n) => {
    const off = [...new Map(all(n).filter((l) => isIcon(l) && !l.wired?.mainComponent).map((l) => [l.at, ofName(l) ?? ''])).entries()];
    return { ...item(n, off.map(([at]) => at)), ...(off.length && off.every(([, c]) => c) ? { to: off.map(([, c]) => c).join(', ') } : {}) };
  }));
  // Icons: instances of the system's icon components, never vectors drawn inside a component.
  judgeAll('icons-are-instances', 'nesting', 'An icon inside a component is an instance of an icon component, never a vector drawn in it', names.filter((n) => !/^icon/i.test(n)).map((n) => item(n, all(n).filter((l) => /^(VECTOR|BOOLEAN_OPERATION|STAR|POLYGON)$/.test(l.t)).map((l) => l.at))));
  // Absolute layers: the flow of auto layout, or not.
  judgeAll('no-absolute-layers', 'layout', 'Layers stay in the auto layout flow, never placed absolutely', names.map((n) => item(n, all(n).filter((l) => l.absolute).map((l) => l.at))));
  // Copies: a frame inside a component that is one of the library's components drawn again, not an instance of it. Named
  // after it (cardTile, Card Tile), or built like it: the same three or more layers, in the same order, as its resting
  // variant. It looks right and takes none of the component's changes, and Figma marks it detached only when it was one.
  const keyOf = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const byKey = new Map(names.map((n) => [keyOf(n), n]));
  const kidsOf = (t) => (t?.c ?? []).filter((k) => !k.hidden).map((k) => `${k.t}:${k.n}`).join('|');
  const shapes = new Map(names.map((n) => { const r = resting(n); return [(r?.c ?? []).filter((k) => !k.hidden).length >= 3 ? kidsOf(r) : null, n]; }).filter(([k]) => k));
  const copyOf = (n, l) => { if (!/^(FRAME|GROUP)$/.test(l.t)) return null; const by = byKey.get(keyOf(l.n)); if (by && by !== n) return by; const like = shapes.get(kidsOf(l)); return like && like !== n ? like : null; };
  judgeAll('no-copies', 'nesting', 'A component nested inside another is an instance of it, never a copy drawn again', names.map((n) => item(n, all(n).map((l) => { const c = copyOf(n, l); return c ? `${l.at} (a copy of ${c})` : null; }).filter(Boolean))));
  // Libraries: nested components and variables from this file, or from another library.
  judgeAll('nested-from-this-file', 'nesting', 'The components nested inside come from this file, never another library', names.filter((n) => all(n).some((l) => l.t === 'INSTANCE')).map((n) => item(n, all(n).filter((l) => l.of?.library).map((l) => l.of.name))));
  judgeAll('variables-from-this-file', 'variables', 'The variables a component binds come from this file, never another library', names.map((n) => item(n, (sk(n).library ?? []).map((v) => v.name))));
  // Modes: a component follows the mode it is placed in, never pins one.
  judgeAll('no-pinned-modes', 'variables', 'A component follows the variable mode it is placed in, never pins one of its own', names.map((n) => item(n, all(n).concat(sk(n).trees).filter((l) => l.modes).flatMap((l) => Object.entries(l.modes).map(([c, m]) => `${c}: ${m}`)))));
  // Variants: one structure, only values change.
  judgeAll('variants-one-structure', 'layers', 'A component\'s variants share one layer structure, and only values and visibility change between them', names.filter((n) => (sk(n).variants ?? []).length > 1).map((n) => {
    const kinds = new Set(sk(n).variants.map(([, i]) => structure({ ...sk(n).trees[i], n: '' })));
    return item(n, kinds.size > 1 ? [`${kinds.size} structures across ${sk(n).variants.length} variants`] : []);
  }));
  // Interactions: a hover or pressed state is reached on hover or press.
  const STATE = /\b(hover|pressed|press)\b/i;
  judgeAll('states-interactive', 'interactions', 'A component with a hover or pressed state changes to it on hover or press (an interactive component)', names.filter((n) => (sk(n).variants ?? []).some(([vn]) => STATE.test(vn))).map((n) => item(n, Object.keys(sk(n).reactions ?? {}).length ? [] : ['no reaction'])));
  // Swaps: each swap property says which components it takes.
  judgeAll('swaps-preferred', 'nesting', 'Every swap property lists the components it takes (preferred values)', names.filter((n) => Object.values(sk(n).swaps ?? {}).some((s) => s.type === 'INSTANCE_SWAP')).map((n) => item(n, Object.entries(sk(n).swaps).filter(([, s]) => s.type === 'INSTANCE_SWAP' && !(s.preferred ?? []).length).map(([k]) => k))));
  // Placement: in a section of its page.
  judgeAll('in-a-section', 'placement', 'A component sits in a section of its page', names.map((n) => item(n, sk(n).section ? [] : [sk(n).page ? `on ${sk(n).page}` : 'no section'])));
  // Code: a link to its code (a dev resource).
  judgeAll('links-to-code', 'code', 'A component links to its code (a dev resource)', names.map((n) => item(n, (sk(n).dev ?? []).length ? [] : ['no link'])));

  // Its layers' order: the layers its resting variant's frame holds, in the order most components hold them
  // (Background, then Content). Only the few names most components have (six at most, each on three or more), each put
  // where it sits on average (0 first, 1 last), so the order holds together; a nested component's own name is its
  // component's, and is left out.
  const own = new Set(Object.keys(props));
  const rootsOf = (n) => (resting(n)?.c ?? []).filter((c) => c.t !== 'INSTANCE' && !own.has(c.n)).map((c) => c.n);
  const seenAt = new Map();
  for (const n of names) { const r = [...new Set(rootsOf(n))]; r.forEach((l, k) => { const e = seenAt.get(l) ?? { n: 0, at: 0 }; e.n++; e.at += r.length > 1 ? k / (r.length - 1) : 0.5; seenAt.set(l, e); }); }
  const order = [...seenAt].filter(([, e]) => e.n >= MIN_SEEN).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, 6)
    .sort((a, b) => a[1].at / a[1].n - b[1].at / b[1].n || a[0].localeCompare(b[0])).map(([l]) => l);
  if (order.length >= 2) judgeAll('layer-order', 'layers', `A component's layers come in one order: ${order.join(', ')}`, names.map((n) => { const r = rootsOf(n).filter((l) => order.includes(l)); return r.length >= 2 ? { component: n, value: r.join(', '), fits: r.every((l, k) => !k || order.indexOf(r[k - 1]) < order.indexOf(l)) } : null; }).filter(Boolean));
  // Its page: the one its family is on, as most of the family are (a family of one is beside nothing).
  const famOf = {};
  for (const n of names) if (sk(n).page) (famOf[familyOf(n)] ??= []).push(n);
  judgeAll('family-page', 'placement', 'A component sits on the page its family is on', Object.entries(famOf).filter(([, l]) => l.length >= 2).flatMap(([f, l]) => {
    const page = top(l.map((n) => sk(n).page))[0];
    return l.map((n) => ({ component: n, value: `on ${sk(n).page}, where its family (${f}…) is on ${page}`, fits: sk(n).page === page }));
  }));

  // Each family of three or more: the shape most of its components are built in.
  const fam = {};
  for (const n of names) (fam[familyOf(n)] ??= []).push(n);
  const families = [];
  for (const [f, list] of Object.entries(fam).filter(([, l]) => l.length >= MIN_SEEN).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))) {
    const shapes = list.map((n) => [n, shapeOf(resting(n), { generic: true })]);
    const [shape, count] = top(shapes.map((s) => s[1]));
    const depth = (t, d = 0) => Math.max(d, ...(t?.c ?? []).filter((c) => c.t !== 'INSTANCE').map((c) => depth(c, d + 1)));
    const a = /^[aeiou]/i.test(f) ? 'An' : 'A';
    families.push({ family: f, components: list.length, shape, follow: count, depths: list.map((n) => depth(resting(n))), shapes: Object.entries(shapes.reduce((m, [, s]) => ({ ...m, [s]: (m[s] ?? 0) + 1 }), {})).sort((x, y) => y[1] - x[1]).slice(0, 4) });
    judgeAll(`family-${f}`, 'architecture', `${a} ${f} is built as ${shape}`, shapes.map(([n, s]) => ({ component: n, value: s, fits: s === shape })), 'family-shape');
  }
  return { families };
}

// ── Bindings: which token each layer of each variant binds (skeletonOf's binds) ──
// The capture keeps, for every variant, each layer's place in its tree and the token each of its fields binds. So the
// grammar can ask whether a component binds the right token, not only that it binds one. Mined as every rule here is:
// what most components already do is the rule, a system that does none of it has none.
// Words a token's name uses for a role rather than for a component: a component named after one ("text", "icon") cannot
// be told from the role in a token, so its name is never taken for another component's.
const ROLE_WORDS = new Set(['color', 'colour', 'text', 'icon', 'border', 'background', 'bg', 'surface', 'fill', 'stroke', 'label', 'content', 'size', 'space', 'spacing', 'gap', 'padding', 'radius', 'corner', 'shadow', 'elevation', 'font', 'line', 'opacity', 'primary', 'secondary', 'tertiary', 'neutral', 'default', 'on']);
const REST_STATE = /^(default|rest|enabled|idle|normal)$/i;
const SURFACE = /^(background|surface|bg|backdrop|canvas)$/;
const TEXTY = /^(text|foreground|fg|label|content|on|ink)$/;
const axesOf = (vn) => Object.fromEntries(String(vn).split(/,\s*/).map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]).map(([k, v]) => [k.toLowerCase(), v]));
const wordsIn = (token) => String(token).split(/[/.]/).filter(Boolean).flatMap(wordsOf);
// A layer by its place in a tree ('' the variant itself, '1.0' the first layer of the second), with its name as a path.
function layerAt(tree, path) {
  let at = tree; const names = [];
  for (const i of path ? String(path).split('.') : []) { at = at?.c?.[Number(i)]; if (!at) return null; names.push(at.n); }
  return { layer: at, name: names.join('/') || 'the component' };
}
// The token a state would bind: the resting state's word in the name swapped for the state's (…/text/default →
// …/text/disabled), else the state's word added to it (…/text → …/text/disabled, …/text-disabled).
function stateTwin(token, rest, state) {
  const parts = String(token).split('/'), i = parts.findIndex((p) => p.toLowerCase() === rest);
  if (i >= 0) { parts[i] = state; return [parts.join('/')]; }
  return [`${token}/${state}`, `${token}-${state}`];
}

function bindingRules(skeleton, varNames, add, opts, figmaTokens = null) {
  const names = Object.keys(skeleton).filter((n) => !n.startsWith('_') && skeleton[n]?.trees?.length && skeleton[n]?.binds).sort();
  if (!names.length) return;
  const judgeAll = (id, says, items) => add(judge(id, 'variables', says, items, opts));
  // Every token the system has: the vars snapshot's, and every one a component binds.
  const lower = new Map();
  const have = (t) => { if (t) lower.set(String(t).toLowerCase(), t); };
  for (const v of Object.values(varNames ?? {})) have(v?.name);
  const each = (n, fn) => { for (const [vn, paths] of Object.entries(skeleton[n].binds)) for (const [path, fields] of Object.entries(paths)) for (const [field, t] of Object.entries(fields)) for (const token of [].concat(t)) fn(vn, path, field, token); };
  for (const n of names) each(n, (vn, path, field, token) => have(token));
  const treeOf = (n, vn) => { const e = (skeleton[n].variants ?? []).find(([x]) => x === vn); return e ? skeleton[n].trees[e[1]] : null; };
  const where = (n, vn, path) => layerAt(treeOf(n, vn), path)?.name ?? path;

  // A variant for a state binds that state's own token, where the system has one: a disabled button that keeps the
  // default's text colour when …/text/disabled exists, or a hover that picks blue/700 by hand when …/bg/hover does. Held against its resting twin (the same variant in every other
  // axis, at rest), so a size or a type is never taken for a state. A component the system has no state token for is
  // left out: it cannot follow the rule or break it.
  judgeAll('state-tokens', 'A variant for a state binds that state\'s own token, where the system has one', names.map((n) => {
    const binds = skeleton[n].binds, variants = Object.keys(binds), off = [];
    let seen = false;
    for (const vn of variants) {
      const ax = axesOf(vn), k = Object.keys(ax).find((x) => /state/.test(x));
      if (!k || REST_STATE.test(ax[k])) continue;
      const twin = variants.find((x) => { const a = axesOf(x); return REST_STATE.test(a[k] ?? '') && Object.keys(ax).every((q) => q === k || a[q] === ax[q]); });
      if (!twin) continue;
      const state = ax[k].toLowerCase(), rest = axesOf(twin)[k].toLowerCase();
      for (const [path, fields] of Object.entries(binds[vn])) for (const [field, t] of Object.entries(fields)) {
        const restTok = [].concat(binds[twin]?.[path]?.[field] ?? [])[0];
        if (!restTok) continue;
        const want = stateTwin(restTok, rest, state).map((c) => lower.get(c.toLowerCase())).find(Boolean);
        if (!want) continue;   // the system has no token of its own for this state here
        seen = true;
        // Its rest token kept, or a step picked by hand (a primitive, another role's state): anything but its own state token.
        const bound = [].concat(t);
        if (!bound.some((x) => String(x).toLowerCase() === want.toLowerCase())) off.push(`${where(n, vn, path)} ${field} in ${vn} binds ${bound.includes(restTok) ? restTok : bound.join(', ')}, where ${want} exists`);
      }
    }
    return seen ? { component: n, value: off.join(' · '), fits: !off.length } : null;
  }).filter(Boolean));

  // A component binds its own tokens and the shared ones, never another component's: a chip on button/…. A token is
  // another component's when its name carries that component's family and not this one's.
  const families = new Set(names.map((n) => familyOf(n)));
  judgeAll('own-tokens', 'A component binds its own tokens and the shared ones, never another component\'s', names.map((n) => {
    const own = familyOf(n), off = new Set();
    each(n, (vn, path, field, token) => {
      const w = wordsIn(token);
      if (!w.includes(own) && w.some((x) => x !== own && families.has(x) && !ROLE_WORDS.has(x))) off.add(token);
    });
    return { component: n, value: [...off].join(', '), fits: !off.size };
  }));

  // A text layer's colour is a text colour, never a surface or background one (on-surface is a text colour).
  judgeAll('text-colour-tokens', 'A text layer\'s colour is a text colour, never a surface or background one', names.map((n) => {
    const off = new Set(); let seen = false;
    each(n, (vn, path, field, token) => {
      if (field !== 'fills' || layerAt(treeOf(n, vn), path)?.layer?.t !== 'TEXT') return;
      seen = true;
      const w = wordsIn(token);
      if (w.some((x) => SURFACE.test(x)) && !w.some((x) => TEXTY.test(x))) off.add(`${where(n, vn, path)} binds ${token}`);
    });
    return seen ? { component: n, value: [...off].join(' · '), fits: !off.size } : null;
  }).filter(Boolean));

  // From here the tokens themselves are read too: their layers (token-layers.mjs) and who points at them.
  if (!figmaTokens?.tokens?.length) return;
  const { collections, tokens: all } = tokenLayers(figmaTokens);
  const unitOf = new Map(all.map((t) => [t.name.toLowerCase(), t.unit]));
  // A base: the layer other layers go through. A token there is a value to point at, never one to bind.
  const bases = new Set(collections.map((c) => c.through).filter(Boolean).filter((u) => (collections.find((c) => c.name === u)?.layer ?? 0) === 1));
  const label = (u) => collections.find((c) => c.name === u)?.label ?? u;
  // Who uses each token: the components that bind it, and the tokens that point at it.
  const usedBy = new Map(), pointedAt = new Set();
  for (const n of names) each(n, (vn, path, field, token) => { const k = token.toLowerCase(); if (!usedBy.has(k)) usedBy.set(k, new Set()); usedBy.get(k).add(n); });
  for (const t of all) for (const to of Object.values(t.aliases ?? {})) pointedAt.add(String(to).toLowerCase());

  // A component binds a token above the base, never a base one: what it binds is a decision (a semantic or a component
  // token) and the base holds the values decisions point at. Only where the system has a base others go through.
  if (bases.size) judgeAll('no-base-tokens', `A component binds a token above the ${[...bases].map(label).join(' and ')} layer, never one of its own`, names.map((n) => {
    const off = new Set();
    each(n, (vn, path, field, token) => { if (bases.has(unitOf.get(token.toLowerCase()))) off.add(`${where(n, vn, path)} ${field} binds ${token}`); });
    return { component: n, value: [...off].join(' · '), fits: !off.size };
  }));

  // A family rounds its corners alike: the components of one family (the buttons) bind one radius token on their frame,
  // as most of them do. A size is not a corner: a family whose sizes round differently still binds one token a size.
  const RADIUS = /radius/i;
  const fams = {};
  for (const n of names) {
    const binds = skeleton[n].binds, rest = Object.keys(binds).find((vn) => Object.entries(axesOf(vn)).every(([k, v]) => !/state/.test(k) || REST_STATE.test(v))) ?? Object.keys(binds)[0];
    const r = Object.entries(binds[rest]?.[''] ?? {}).filter(([f]) => RADIUS.test(f)).flatMap(([, t]) => [].concat(t))[0];
    if (r) (fams[familyOf(n)] ??= []).push([n, r, axesOf(rest).size ?? null]);
  }
  judgeAll('family-radius', 'A family\'s components bind one radius token on their frame, as most of the family does', Object.values(fams).filter((l) => l.length >= 2).flatMap((l) => {
    const bySize = {};
    for (const [n, r, size] of l) (bySize[size ?? ''] ??= []).push([n, r]);
    return Object.values(bySize).filter((g) => g.length >= 2).flatMap((g) => {
      const [most] = top(g.map(([, r]) => r));
      return g.map(([n, r]) => ({ component: n, value: r === most ? '' : `binds ${r}, where its family binds ${most}`, fits: r === most }));
    });
  }));

  // A shared token is shared: one in a layer most components draw on, bound by only one component, belongs to that
  // component. Shared layers are the ones whose bound tokens most components share; a token pointed at by another is in use.
  const unitUse = {};
  for (const [k, by] of usedBy) { const u = unitOf.get(k); if (!u) continue; (unitUse[u] ??= []).push(by.size); }
  const shared = new Set(Object.entries(unitUse).filter(([, l]) => l.length >= 3 && l.filter((x) => x >= 2).length >= l.length / 2).map(([u]) => u));
  if (shared.size) judgeAll('shared-tokens-shared', 'A token in a shared layer is bound by more than one component', [...usedBy].filter(([k]) => shared.has(unitOf.get(k))).map(([k, by]) => {
    const t = all.find((x) => x.name.toLowerCase() === k)?.name ?? k;
    const only = by.size === 1 && !pointedAt.has(k);
    return { where: t, value: only ? `only ${[...by][0]} binds it, in ${label(unitOf.get(k))}` : '', fits: !only };
  }));

  // A component's own token is used: one whose name carries a component's family, which no component binds and no
  // token points at, is left over.
  judgeAll('own-tokens-used', 'A component\'s own token is bound by a component or pointed at by a token', all.filter((t) => {
    const w = wordsIn(t.name);
    return w.some((x) => families.has(x) && !ROLE_WORDS.has(x));
  }).map((t) => {
    const k = t.name.toLowerCase(), used = usedBy.has(k) || pointedAt.has(k);
    return { where: t.name, value: used ? '' : 'nothing binds it or points at it', fits: used };
  }));
}
