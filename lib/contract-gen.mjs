// ── Standard contract emitter ────────────────────────────────────────────────
// Emits the design-system contract in the STANDARD format the project follows, into ONE
// local (gitignored) contracts/ folder:
//   • tokens  → one W3C DTCG dictionary (tokens.json) in DTCG's official version (dtcg.mjs): $type/$value, nested by dot-path,
//               per-mode values under $extensions. From the figma-vars snapshot.
//   • components → one standard <name>.contract.json each: id / version /
//               description / props[] (bindings.figma + bindings.code) / anatomy /
//               states / variants / semantics. Tokens are referenced by {family.token},
//               never copied in.
//   • schema  → contract.schema.json validates every emitted contract.
//
// It is an AUDITOR output, not a generator: nothing here produces CSS or Figma.
//
// CAPTURED vs AUTHORED are split by file so decisions can be committed while values stay
// local. CAPTURED fields (id, figmaNodeId, props types/defaults/options + bindings.figma,
// anatomy, states, variants, tokens) are refreshed from the snapshots every run into the
// local views. AUTHORED fields (version, description, notes, semantics, props[].bindings.code)
// live in a SINGLE committed file, contract.authored.json (project root), which the generator
// reads (and scaffolds once if missing) and Gate 14 also reads — so bindings apply in CI.
//
// Generic: no project names, tokens, or components are hardcoded.

import { colorValue, dimensionValue, typographyValue } from './dtcg.mjs';
import { mistakeLine } from './mistakes.mjs';
import { destructiveKinds, destructiveLines } from './destructive.mjs';
import { readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, rmdirSync, rmSync } from 'node:fs';
import { dirname, resolve, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pruneCandidates } from './prune-check.mjs';
import { withTextScaleKeys } from './naming-convention.mjs';
import { buildStamp, mayWrite } from './stamp.mjs';
import { shortStyleNames, componentStyleKey, textStyleKey } from './text-styles.mjs';
import { readStatus, parseStatusTags, lintStatusFields, statusFindings, statusLine } from './decision-status.mjs';
import { buildCatalog, catalogTable } from './ui-catalog.mjs';
import { readInvented, inventedFor } from './invented.mjs';
import { loadLocator } from './component-locator.mjs';
import { codeComponents, codeOnlyComponents, ownComments, usageTags } from './component-source.mjs';
import { readableOn, pairsOf, pairLines } from './token-pairs.mjs';
import { primitiveGuideLines } from './primitives.mjs';
import { authorityLines } from './authority.mjs';
import { readIntentLayer, matchComponents, codeFilesOf, componentIntent, layerPages, short } from './intent-layer.mjs';
import { checkedLayer } from './intent-truth.mjs';
import { codeHalf, codeSlots, figmaStatesVariants, stateTokens, accessibilityOf } from './contract-code.mjs';
import { roleWord } from './role-markup.mjs';
import { withA11yFacts, markupFacts, readA11yFacts, ACCESSIBILITY_SCHEMA } from './contract-a11y.mjs';
import { execFileSync } from 'node:child_process';
import { mirrorState, ensureHistory, commitsOf } from './gitlab-history.mjs';
import { markedRules, readRuleContext, placementOf } from './rule-checks.mjs';
import { guardsOf } from './lessons.mjs';
import { placementsOf, placementSaid, samePlacement } from './side-by-side.mjs';
import { openQuestions, writtenOf } from './open-questions.mjs';
import { silences, silenceLines } from './contract-silence.mjs';
import { openness, opennessSeries } from './restyle-openness.mjs';
import { projectPath, OUT_DIR } from './names.mjs';
// The intent layer's decisions file, where an answer to an open question is kept (intent-proposals.mjs keeps it too).
const readQuestionDecisions = (ROOT) => { try { return JSON.parse(readFileSync(resolve(ROOT, projectPath(ROOT, 'intentDecisions')), 'utf8')); } catch { return {}; } };
import { pairedHow, layerNames, partFacts } from './part-pairing.mjs';
import { storybookDocs, docsFor, storybookPart } from './storybook-docs.mjs';
import { slashed } from './shown-path.mjs';
import { figmaPairs, authoredPairs, mergePairs, codePairs, typePairs, guardPairs, storyPairs, guidelinePairs } from './never-together.mjs';
import { changeDetail, codeBreaks, renamedBreaks, replacementsOf } from './release-uses.mjs';
import { optionParts } from './option-parts.mjs';
import { authoredShape, authoredLine } from './authored-shape.mjs';
import { PURPOSE_WORDS } from './use-for.mjs';
import { BEHAVIOUR_IDS } from './behaviour-contract.mjs';
import { optionWords } from './tag-use.mjs';
import { groupLines } from './part-words.mjs';
import { listNote } from './open-lists.mjs';
import { handedOn, allowedText, DOCUMENTATION_ONLY } from './planted-text.mjs';

// The last commit that changed a file: from git where the project is a checkout, else from the GitLab mirror's history
// (gitlab-history.mjs). Per file, so a component whose file did not change keeps the same contract. null: not known.
export function lastCommitOf(ROOT, file) {
  if (!file) return null;
  try {
    const sha = execFileSync('git', ['log', '-1', '--format=%H', '--', file], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (/^[0-9a-f]{40}$/.test(sha)) return sha;
  } catch { /* not a checkout */ }
  try { return commitsOf(ROOT, [file], { max: 1 })?.[0]?.sha ?? null; } catch { return null; }
}

// The contract format's version, written in every contract and in its schema: raised when a field changes meaning.
export const CONTRACT_VERSION = 1;

function readJSON(p) { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } }
function ensureDir(p) { try { mkdirSync(p, { recursive: true }); } catch { /* best-effort */ } }

// A DS token name like "buttonPrimary/background/color" → path ["buttonPrimary","background","color"].
const tokenPath = (name) => String(name).split('/').map(s => s.trim()).filter(Boolean);
// → a reference string "{buttonPrimary.background.color}" (the standard {family.token} syntax).
const tokenRef  = (name) => '{' + tokenPath(name).join('.') + '}';

// Set a leaf at a nested path, creating groups as needed. Skips (returns false) if the
// path would overwrite an existing leaf or descend through one (name collision).
// A path through __proto__ (a Figma variable named that way) would write onto an object's prototype: it is a collision
// like any other, never written.
function setDeep(root, path, leaf) {
  if (path.some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) return false;
  let o = root;
  for (let i = 0; i < path.length - 1; i++) {
    if (!Object.hasOwn(o, path[i])) o[path[i]] = {};
    else if (!o[path[i]] || typeof o[path[i]] !== 'object' || o[path[i]].$value !== undefined) return false;
    o = o[path[i]];
  }
  const last = path[path.length - 1];
  if (Object.hasOwn(o, last) && o[last] && o[last].$value === undefined && typeof o[last] === 'object') return false;
  o[last] = leaf;
  return true;
}

function countLeaves(node) {
  if (node == null || typeof node !== 'object') return 0;
  if (node.$value !== undefined) return 1;
  let n = 0;
  for (const k of Object.keys(node)) if (!k.startsWith('$')) n += countLeaves(node[k]);
  return n;
}

const stripFigmaId = (key) => String(key).split('#')[0].trim();

// Figma property types considered STATES (vs plain VARIANTS) for anatomy grouping.
const STATE_NAMES = new Set(['state', 'disabled', 'hover', 'focus', 'active', 'selected', 'pressed', 'loading', 'checked', 'filled']);

// ── DTCG token dictionary ────────────────────────────────────────────────────
// Where a text style's composite token lives: typography.<style>, or textStyle.<style> when Figma also has variables
// named under it (typography/m/font-size makes typography.m a group, which a token cannot also be).
export function textStylePath(style, vars = {}) {
  const grouped = Object.keys(vars?.sizing ?? {}).some((k) => k.startsWith(`typography/${style}/`));
  return grouped ? ['textStyle', style] : ['typography', style];
}
// "In Figma, `xs` (collection Spacing) is a variable and `xs/…` (collection Shadows) is a group of them: …"
export function clashLine({ leaf, group }) {
  const where = (x) => (x.collection ? ` (collection ${x.collection})` : '');
  return `In Figma, \`${leaf.name}\`${where(leaf)} is a ${leaf.kind} and \`${group.name}/…\`${where(group)} is a group of ${group.kind === 'text style' ? 'text styles' : 'variables'}: one tokens.json cannot hold both. Rename one in Figma.`;
}
function buildTokens(vars, modes) {
  const out = {
    $description: 'Design-system tokens (W3C DTCG). Auto-generated from the Figma snapshot by rms-design-system-engine — do not edit by hand. Project-specific DS data: keep LOCAL, never commit to the public skill.',
  };
  const lightKey = modes?.[0]?.snapshotKey || 'light';
  const darkKey  = modes?.[1]?.snapshotKey || null;
  // Optional per-token metadata sidecar { "<name>": { description?, deprecated? } }, captured from
  // each Figma variable's own description (deprecated via a "@deprecated" marker). Additive: absent
  // leaves the DTCG defaults ($deprecated:false, no $description).
  // when the description also says what won or why (@use-instead / @why, or text after
  // @deprecated), $deprecated carries that explanation as a string - the DTCG spec allows
  // $deprecated to be a string explaining the deprecation - so an agent reads the replacement
  // instead of finding two tokens that both look valid.
  const meta = vars.tokenMeta || {};
  // Figma's id for the token (a variable's, or a text style's), which a rename keeps: the DSDS view makes the token's
  // uuid from it (contract-dsds.mjs). Captured from Figma (tokenIds, textStyleIds); none on a route that does not give it.
  const withId = (leaf, id) => { if (id) (leaf.$extensions ??= { 'com.rms.design-system-engine': {} })['com.rms.design-system-engine'].figmaId = id; return leaf; };
  const applyMeta = (leaf, name, id = vars.tokenIds?.[name]) => {
    const m = meta[name];
    if (m && typeof m === 'object') {
      if (typeof m.description === 'string' && m.description.trim()) leaf.$description = m.description.trim();
      const tags = parseStatusTags(m.description);
      if (m.deprecated === true || tags.state === 'deprecated') {
        const why = [tags.supersededBy ? `Use ${tags.supersededBy} instead.` : '', tags.rationale || ''].filter(Boolean).join(' ');
        leaf.$deprecated = why || true;
      }
    }
    return withId(leaf, id);
  };

  // setDeep returns false on a name collision (a token path that would overwrite a leaf or descend
  // through one, e.g. a color "spacing" and a sizing "spacing/xs"). Record the drop so it is surfaced
  // loudly instead of a token silently vanishing from the dictionary ("silence is never a pass").
  // Each clash is said with both sides and the collection each sits in (clashes), so the person knows which two Figma
  // names to look at: one tokens.json cannot hold a token and a group of the same name.
  const dropped = [], clashes = [];
  const collectionOf = new Map((vars.figmaTokens?.tokens ?? []).map((t) => [t.name, t.collection ?? null]));
  const leafAt = new Map(), firstUnder = new Map(), key = (p) => p.join('\u0000');
  const side = (name, kind) => ({ name, kind, collection: collectionOf.get(name) ?? null });
  const place = (name, path, leaf, kind = 'variable') => {
    if (setDeep(out, path, leaf)) {
      leafAt.set(key(path), side(name, kind));
      for (let i = 1; i < path.length; i++) if (!firstUnder.has(key(path.slice(0, i)))) firstUnder.set(key(path.slice(0, i)), side(name, kind));
      return;
    }
    dropped.push(name);
    const me = side(name, kind);
    let other = null;
    for (let i = 1; i < path.length && !other; i++) { const l = leafAt.get(key(path.slice(0, i))); if (l) other = { leaf: l, group: { ...me, name: path.slice(0, i).join('/') } }; }
    if (!other) { const g = firstUnder.get(key(path)); if (g) other = { leaf: me, group: { ...g, name: path.join('/') } }; }
    if (other) clashes.push({ name, ...other, line: clashLine(other) });
  };

  // color — resolved per mode; base $value is the first mode, other modes under $extensions.
  const cLight = vars.color?.[lightKey] || {};
  const cDark  = darkKey ? (vars.color?.[darkKey] || {}) : null;
  const readable = readableOn(vars.color);   // the surfaces each text colour meets 4.5:1 on, in every mode
  // And the one surface each was made for, read from the names and confirmed against the values: an agent given the
  // shortlist picks a different grey on every card, so it is given the answer as well.
  const goesWith = new Map(pairsOf(vars.color).map((x) => [x.text, x]));
  for (const name of Object.keys(cLight)) {
    const leaf = { $type: 'color', $value: colorValue(cLight[name]), $deprecated: false };
    if (cDark && cDark[name] !== undefined && cDark[name] !== cLight[name]) {
      leaf.$extensions = { 'com.rms.design-system-engine': { modes: { [lightKey]: colorValue(cLight[name]), [darkKey]: colorValue(cDark[name]) } } };
    }
    if (readable[name]) (leaf.$extensions ??= { 'com.rms.design-system-engine': {} })['com.rms.design-system-engine'].readableOn = readable[name];
    const pair = goesWith.get(name);
    if (pair) (leaf.$extensions ??= { 'com.rms.design-system-engine': {} })['com.rms.design-system-engine'].goesWith = { surface: pair.surface, ratio: pair.ratio, by: pair.by, ok: pair.ok };
    place(name, tokenPath(name), applyMeta(leaf, name));
  }
  // sizing — mode-agnostic dimensions (px).
  for (const [name, val] of Object.entries(vars.sizing || {})) {
    place(name, tokenPath(name), applyMeta({ $type: 'dimension', $value: dimensionValue(String(val)), $deprecated: false }, name));
  }
  // typography — DTCG composite type.
  // Each style under its short name (its last segment when no other style shares it), as components refer to it.
  for (const [key, name] of shortStyleNames(vars.typography || {})) {
    const val = vars.typography[key];
    if (val && typeof val === 'object') {
      place(name, textStylePath(name, vars), applyMeta({
        $type: 'typography',
        $value: typographyValue(val),
        $deprecated: false,
      }, name, vars.textStyleIds?.[key] ?? null), 'text style');
    }
  }
  // breakpoints — dimensions, when present.
  for (const [name, val] of Object.entries(vars.breakpoints || {})) {
    place(name, ['breakpoint', name], applyMeta({ $type: 'dimension', $value: dimensionValue(String(val)), $deprecated: false }, name));
  }
  return { tokens: out, dropped, clashes, pairs: pairsOf(vars.color) };
}

// ── Component contract pieces ─────────────────────────────────────────────────
// A SLOT is a place in the component for other components (its children), not words.
const FIGMA_KIND_TO_TYPE = { VARIANT: 'enum', BOOLEAN: 'boolean', TEXT: 'text', INSTANCE_SWAP: 'instance', SLOT: 'children' };

function buildProps(props, propDescriptions = {}) {
  const properties = props?.properties || {};
  const out = [];
  for (const [key, def] of Object.entries(properties)) {
    const name = stripFigmaId(key);
    const p = {
      name,
      type: FIGMA_KIND_TO_TYPE[def.type] || 'unknown',
      default: def.defaultValue,
      bindings: {
        figma: { kind: def.type, property: name },   // CAPTURED — from Figma
        code: null,                                   // AUTHORED — filled by hand, preserved
      },
    };
    // A slot that takes only the components Figma lists for it (none listed: it takes any).
    if (def.type === 'SLOT' && def.slotSettings?.allowPreferredValuesOnly && (def.preferredValues ?? []).length) p.slot = { preferredOnly: true, preferred: def.preferredValues.length };
    // Figma component-property definitions carry no per-prop description, so this is authored
    // (contract.authored.json → components[name].propDescriptions), with a forward-compat capture path. The team's words
    // win; the code's comment on the prop it is paired with comes before Figma's (contract-code.mjs codeHalf).
    const desc = (typeof propDescriptions[name] === 'string' && propDescriptions[name].trim()) ? propDescriptions[name] : def.description;
    if (typeof desc === 'string' && desc.trim()) p.description = desc.trim();
    if (Array.isArray(def.variantOptions)) p.options = def.variantOptions;
    out.push(p);
  }
  return out;
}

function insetOf(paddingVar) {
  if (!paddingVar) return null;
  const inset = {};
  if (paddingVar.tb) inset.blockToken = tokenRef(paddingVar.tb);
  if (paddingVar.lr) inset.inlineToken = tokenRef(paddingVar.lr);
  return Object.keys(inset).length ? inset : null;
}

// paired: { partName: { selector, by, textStyle? } }, the parts pairedHow found in the component's own file
// (part-pairing.mjs): a part the structure contract gives no selector takes it, said as paired by its name, its layer's
// node id or the component it is (pairedBy), and a named layer no frame list holds is added. A part Figma sets in one
// text style carries it, as the root does (typographyToken).
function buildAnatomy(contract, structure, vars = {}, paired = {}) {
  const c = contract || {};
  const s = structure || {};
  const root = {};

  // Padding bound to a border's width (base/border/top) is the room Figma leaves for the stroke, which the code's border
  // takes: recorded as that, never as the component's padding.
  const pad = c.paddingVar || s.paddingVar;
  const inset = insetOf(pad);
  const borderRoom = !c.paddingVar && pad && [pad.tb, pad.lr].filter(Boolean).every((v) => /(^|[/.])(border|stroke)s?([/.]|$)/i.test(String(v)));
  if (inset) root[borderRoom ? 'borderInset' : 'inset'] = inset;

  // A gap spaces two items or more: on a frame that lays out one (a button's single content frame) it does nothing, so
  // whatever variable Figma bound there is not the component's spacing.
  const gap = c.gapVar ?? s.gapVar;
  const items = c.inFlow ?? s.inFlow;
  if (gap && (c.gapVar || items == null || items >= 2)) root.gapToken = tokenRef(gap);
  else if (c.gapPx === 0) root.gap = 0;

  const radius = c.innerRadiusVar || s.innerRadiusVar;
  if (radius) root.radiusToken = tokenRef(radius);

  if (c.strokeSides) root.stroke = c.strokeSides;

  const h = c.h ?? s.h;
  if (h != null) root.height = h;

  // A size bound to a scale's variable records the scale ('s'): the token is that scale's style the weight names, else
  // its regular one (text-styles.mjs componentStyleKey).
  const fontSize = c.fontSizeVar || s.fontSizeVar;
  const styleShort = new Map(shortStyleNames(vars.typography || {}));
  if (fontSize) root.typographyToken = '{' + textStylePath(styleShort.get(componentStyleKey(vars.typography, fontSize, c.fontWeightVar || s.fontWeightVar)) ?? fontSize, vars).join('.') + '}';
  const partType = (style) => '{' + textStylePath(styleShort.get(textStyleKey(vars.typography, style)) ?? style, vars).join('.') + '}';

  const anatomy = { root };

  // children → named parts: the hand-authored contract's, then the frames inside it Figma binds a padding or a gap on
  // (the structure snapshot's childFramePadding / childFrameGaps), where the component's real spacing often sits.
  const captured = new Map();
  for (const k of s.childFramePadding ?? []) if (k?.name) captured.set(k.name, { ...(captured.get(k.name) ?? { name: k.name }), paddingVar: k.paddingVar });
  for (const k of s.childFrameGaps ?? []) if (k?.name) captured.set(k.name, { ...(captured.get(k.name) ?? { name: k.name }), gapVar: k.gapVar, gapPx: k.gapPx });
  const authoredNames = new Set((c.children || []).map((ch) => ch?.name).filter(Boolean));
  for (const ch of [...(c.children || []), ...[...captured.values()].filter((k) => !authoredNames.has(k.name))]) {
    if (!ch || !ch.name) continue;
    const part = {};
    if (ch.cssSelector) part.selector = ch.cssSelector;
    else if (ch.cssSelector !== null && paired[ch.name]?.selector) { part.selector = paired[ch.name].selector; part.pairedBy = paired[ch.name].by; }
    if (paired[ch.name]?.textStyle) part.typographyToken = partType(paired[ch.name].textStyle);
    if (ch.gapVar) part.gapToken = tokenRef(ch.gapVar);
    else if (ch.gapPx === 0) part.gap = 0;
    const ci = insetOf(ch.paddingVar);
    if (ci) part.inset = ci;
    anatomy[ch.name] = part;
  }
  for (const [n, x] of Object.entries(paired)) if (!(n in anatomy) && x?.selector) anatomy[n] = { selector: x.selector, pairedBy: x.by, ...(x.textStyle ? { typographyToken: partType(x.textStyle) } : {}) };
  return anatomy;
}

function buildStatesVariants(contract, props) {
  const pm = contract?.propertyMap || {};
  
  const states = [];
  const variants = [];
  for (const [figProp, mapping] of Object.entries(pm)) {
    if (mapping == null || typeof mapping !== 'object') continue;   // TEXT/INSTANCE_SWAP or single-selector: skip
    const isState = STATE_NAMES.has(figProp.toLowerCase());
    for (const [opt, selector] of Object.entries(mapping)) {
      if (typeof selector !== 'string') continue;
      const entry = { when: { [figProp]: opt }, selector };
      if (isState) { entry.name = `${figProp}=${opt}`; states.push(entry); }
      else variants.push(entry);
    }
  }
  return { states, variants };
}

// What a component is for, from the best source that says it: the team's own words (contract.authored.json), its intent
// layer page's purpose (the first paragraph), the comment its code file writes on it, Figma's description, then a note
// in the structure contract. → { text, from } (from: authored, intent, code, figma), or null when none says (the contract
// then carries the placeholder below and no descriptionFrom). full: the whole Figma description, never cut at 300.
export const placeholderDescription = (name) => `${name} — captured from Figma by rms-design-system-engine.`;
export const isPlaceholderDescription = (text) => /— captured from Figma by rms-design-system-engine\.$/.test(String(text ?? ''));
export function descriptionOf({ authored = null, intent = null, code = null, figma = null, note = null, full = false } = {}) {
  const said = (t) => typeof t === 'string' && t.trim() !== '';
  const para = (t) => { const first = String(t).trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim(); return first.length > 300 ? short(first, 300) : first; };
  if (said(authored)) return { text: authored, from: 'authored' };
  if (said(intent)) return { text: para(intent), from: 'intent' };
  if (said(code)) return { text: para(code), from: 'code' };
  if (said(figma)) return { text: full ? String(figma).trim() : String(figma).slice(0, 300), from: 'figma' };
  if (said(note)) return { text: String(note).slice(0, 300), from: 'authored' };
  return null;
}

// code (optional): { api (structure-capture.mjs apiEntry), text (its source), aliases, stateBindings, publish, idPrefix,
// schemaRef, figmaFile } - the code half of the contract (contract-code.mjs). publish: the contract is written for others to
// read (an intent layer): it links the intent page instead of copying it, and leaves out where it is used locally.
function buildContract(name, { contract, structure, props, authored, composition, componentNames, vars = {}, intentPage = null, code = null, paired = {}, knownNames = [] }) {
  const c = contract?.[name];
  const s = structure?.[name];
  const p = props?.[name];
  const a = authored || {};
  const { states, variants } = buildStatesVariants(c, p);
  // Published into the intent layer, the contract never copies the page back as its description.
  const described = descriptionOf({ authored: a.description, intent: code?.publish ? null : intentPage?.purpose, code: code?.api?.description || code?.storybook?.description, figma: p?.description, note: c?._note, full: !!code?.publish });

  const out = {
    $schema: code?.schemaRef ?? './contract.schema.json',
    schemaVersion: CONTRACT_VERSION,
    id: (code?.idPrefix ?? 'rms.') + String(name).trim().replace(/[^A-Za-z0-9_.:/-]+(?:-*[^A-Za-z0-9_.:/-]+)*/g, '-'),   // a name with spaces is no id as it is
    name,
    version: a.version || '0.1.0',                                                  // AUTHORED (from contract.authored.json)
    description: described?.text ?? placeholderDescription(name),                  // AUTHORED, intent layer, code or Figma (descriptionOf)
    ...(described ? { descriptionFrom: described.from } : {}),
    figmaNodeId: p?.nodeId || s?.nodeId || null,                                    // CAPTURED
    props: buildProps(p, a.propDescriptions),                                        // CAPTURED (+ bindings.code + authored descriptions)
    anatomy: buildAnatomy(c, s, vars, paired),                                               // CAPTURED
    states,                                                                          // CAPTURED
    variants,                                                                        // CAPTURED
    semantics: a.semantics || { element: null, aria: {} },                          // AUTHORED
    notes: a.notes || '',                                                            // AUTHORED
    // No time of writing here (it is in built.json): a component that did not change gives the same file.
    'x-design-system-engine': {
      note: code?.publish
        ? 'Generated by rms-design-system-engine from Figma, the code and its Code Connect files. Never edit by hand: change Figma, the code or contract.authored.json, run the engine again and publish the result.'
        : code?.noFigma ? 'Generated LOCAL view (rms-design-system-engine), read from the code each run. AUTHORED fields (version, description, notes, semantics) come from the committed contract.authored.json: edit them there, not here. This file is gitignored.'
        : 'Generated LOCAL view (rms-design-system-engine). CAPTURED fields refresh from the Figma snapshots and the code each run; AUTHORED fields (version, description, notes, semantics, props[].bindings.code) come from the committed contract.authored.json — edit them THERE, not here. This file is gitignored; do not hand-edit.',
      sources: code?.noFigma ? 'the code + contract.authored.json' : 'figma-vars / figma-structure / figma-component-props snapshots + the code + Code Connect + structure-contract.mjs + contract.authored.json',
    },
  };

  // Decision status + the *why*: current / deprecated / experimental, what superseded it and why, read as the control
  // center reads it (decision-status.mjs readStatus): what the team authored, then Figma's description and annotations,
  // then the comment on the component itself in its code (never one on a prop or a method), then its Storybook tags.
  // Emitted only when the DS actually says something, so a DS with no convention is unchanged.
  {
    const own = code?.text && code?.api?.file ? ownComments(code.api.file, code.text, [name, code.api.tag, code.api.exportName]) : [];
    const read = readStatus({ authored: a, figma: [p?.description, ...(p?.annotations ?? [])], code: [...own, c?._note, s?._note], storybook: code?.storybook?.tags, names: knownNames });
    if (read) { const { said: _said, word: _word, ...status } = read; out.status = status; }
  }

  // AUTHORED agent guidance: when NOT to use this component, and what to use instead.
  // Optional and additive — absent leaves the contract unchanged.
  if (typeof a.whenNotToUse === 'string' && a.whenNotToUse.trim()) out.whenNotToUse = a.whenNotToUse.trim();
  {
    const ui = Array.isArray(a.useInstead)
      ? a.useInstead.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim())
      : (typeof a.useInstead === 'string' && a.useInstead.trim() ? [a.useInstead.trim()] : []);
    if (ui.length) out.useInstead = ui;
  }

  // What the comment on the component says of how to use it, in tags of its own (@useWhen, @dontUse, @a11y).
  if (code?.text && code.fileAbs) {
    const says = usageTags(code.fileAbs, code.text, [name, code.api?.tag]);
    if (Object.keys(says).length) out.codeGuidance = says;
  }

  // The team's intent layer (intent-layer.mjs): why it exists and how to use it, as its page says, with the page's
  // link. Kept apart from the authored guidance above so each line keeps where it came from.
  // Published into the intent layer itself, the contract links the page instead of copying it, so the layer never reads
  // its own words back.
  if (intentPage && code?.publish) out.intentPage = intentPage.url ?? intentPage.file;
  else if (intentPage) {
    const it = { source: intentPage.url ?? intentPage.file };
    for (const k of ['purpose', 'whenToUse', 'whenNotToUse', 'mistakes', 'limitations', 'rules', 'owedStates']) if (intentPage[k]) it[k] = intentPage[k];
    // Its component changed after the page was written: said beside it, never in its place.
    if (intentPage.review?.note) it.review = intentPage.review.note;
    if (Object.keys(it).length > 1) out.intent = it;
  }

  // Relationships: composesWith is DERIVED from the composition snapshot (the real DS
  // components this one nests — icons and raw selectors are excluded); neverCombineWith is
  // AUTHORED (only the genuinely invalid pairings). Emitted only when non-empty.
  {
    const kids = Array.isArray(composition?.[name]) ? composition[name] : [];
    const known = componentNames instanceof Set ? componentNames : new Set(componentNames || []);
    const composesWith = [...new Set(kids.map(stripFigmaId).filter((k) => known.has(k) && k !== name))];
    const neverCombineWith = Array.isArray(a.neverCombineWith)
      ? [...new Set(a.neverCombineWith.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))]
      : [];
    if (composesWith.length || neverCombineWith.length) {
      out.relationships = {};
      if (composesWith.length) out.relationships.composesWith = composesWith;
      if (neverCombineWith.length) out.relationships.neverCombineWith = neverCombineWith;
    }
  }

  // AUTHORED bindings come from the committed contract.authored.json, keyed by Figma prop name.
  const bindings = a.bindings || {};
  for (const pp of out.props) {
    const b = bindings[pp.name];
    if (b && typeof b === 'object') pp.bindings.code = b;   // { attribute } | { slot } | { attribute: true } ...
  }

  // The code half (contract-code.mjs): each Figma property's code prop or slot with the code's own facts, what its Code
  // Connect file says it decides, where the two differ; the props only the code has; events, slots, states, the tokens
  // each state paints with, and accessibility, each saying where it came from.
  if (code) {
    out.source = {
      ...(p || s ? { figma: { ...(code.figmaFile ? { file: code.figmaFile } : {}), nodeId: p?.nodeId || s?.nodeId || null, ...(p?.pageId ? { pageId: p.pageId } : {}), name } } : {}),
      ...(code.api?.file ? { code: { file: code.api.file, ...((code.api.codeConnectTag ?? code.api.tag) ? { tag: code.api.codeConnectTag ?? code.api.tag } : {}), ...(code.api.syntax ? { syntax: code.api.syntax } : {}), ...(code.commit ? { commit: code.commit } : {}) } } : {}),
      ...(code.api?.codeConnectFile ? { codeConnect: code.api.codeConnectFile } : {}),
    };
    const half = codeHalf(out.props, p?.properties, code.api, { authored: a, aliases: code.aliases, preferred: s?.slots ?? {}, component: out.name });
    out.props = half.props;
    if (half.codeOnly.length) out.codeOnly = half.codeOnly;
    if (code.api?.propList) out.propList = code.api.propList;
    if (half.events.length) out.events = half.events;
    const cs = codeSlots(code.api, out.props);
    if (cs.length) out.codeSlots = cs;
    if (code.api?.cssProps?.length) out.cssProps = code.api.cssProps;
    if (!out.states.length && !out.variants.length) Object.assign(out, figmaStatesVariants(p?.properties, code.text));
    const tk = stateTokens(code.stateBindings, p?.properties, code.componentTokens);
    if (tk) out.tokens = tk;
    const acc = accessibilityOf(code.text, { figmaRole: roleWord(p?.annotations), authored: a.semantics, file: code.fileAbs ?? code.api?.file ?? null });
    if (acc) out.accessibility = acc;
    // One element, said once: semantics.element is accessibility.element's value (the authored one, else the code's), so
    // the two never disagree; where it was read is said in accessibility.
    if (out.semantics && acc?.element && out.semantics.element !== acc.element.value) out.semantics = { ...out.semantics, element: acc.element.value };
    // What the team wrote into Storybook by hand (storybook-docs.mjs): each prop's description, its options and default,
    // the stories as worked examples, its tags, and where the stories and the code or Figma disagree. A prop no one else
    // describes takes the story file's words, said with descriptionFrom.
    if (code.storybook) {
      out.storybook = code.storybook;
      const said = new Map(code.storybook.props.filter((x) => x.description).map((x) => [String(x.name).toLowerCase(), x.description]));
      for (const pr of [...out.props, ...(out.codeOnly ?? [])]) {
        const d = said.get(String(pr.bindings?.code?.prop ?? pr.name).toLowerCase()) ?? said.get(String(pr.name).toLowerCase());
        if (d && !pr.description) { pr.description = d; pr.descriptionFrom = 'storybook'; }
      }
    }
    // Published, a contract says what is known: the whole description, and no empty placeholder for what nobody wrote.
    if (code.publish) {
      if (!a.semantics) delete out.semantics;
      if (!a.notes) delete out.notes;
    }
  }

  // Usage scaffold: a grounded, ready-to-fill example derived from THIS contract - the authored
  // semantic element (when known) plus each prop with a concrete example value (its default, else its
  // first variant option). Nothing is invented: every value comes from the captured props / authored
  // semantics, so an agent instantiates the component with real names instead of guessing. Framework
  // syntax is intentionally left to the agent (we give the element + prop values, not JSX vs class).
  // Emitted only when there is something concrete to show.
  {
    const exampleProps = {};
    for (const pr of out.props) {
      const val = (pr.default != null && pr.default !== '') ? pr.default
        : (Array.isArray(pr.options) && pr.options.length ? pr.options[0] : undefined);
      if (val !== undefined) exampleProps[pr.name] = val;
    }
    const usage = {};
    if (out.semantics && out.semantics.element) usage.element = out.semantics.element;
    if (Object.keys(exampleProps).length) usage.props = exampleProps;
    if (Object.keys(usage).length) out.usage = usage;
  }

  // Slot constraints: surface the component's slots for the agent - each Figma INSTANCE_SWAP
  // property (or a prop the contract binds to a code slot) is a place another component goes. `accepts`
  // is the component's own composesWith universe (what it actually nests), so the agent has the valid
  // set without guessing. Derived from the contract's own props + relationships; emitted only when there
  // are slots.
  // A boolean property names the layers it shows or hides (captured as toggles), so a generator and
  // the code know which part it controls.
  for (const pr of out.props) if (pr.type === 'boolean' && Array.isArray(s?.toggles?.[pr.name])) pr.toggles = s.toggles[pr.name];

  {
    const structureEntry = s;
    const accepts = out.relationships?.composesWith || [];
    const slots = out.props
      .filter((p) => p.bindings?.figma?.kind === 'INSTANCE_SWAP'
        || (p.bindings?.code && (p.bindings.code.slot === true || typeof p.bindings.code.slot === 'string')))
      .map((p) => {
        const s = { name: p.name, default: p.default ?? null };
        if (typeof p.bindings?.code?.slot === 'string') s.code = p.bindings.code.slot;
        // Figma's preferred values for the slot (captured as names in the structure snapshot's
        // slots) are the design's own list; the nesting universe is the fallback.
        const preferred = structureEntry?.slots?.[p.name];
        if (Array.isArray(preferred) && preferred.length) { s.accepts = preferred; s.acceptsFrom = 'figma preferred values'; }
        else if (accepts.length) s.accepts = accepts;
        return s;
      });
    if (slots.length) out.slots = slots;
  }
  return out;
}

// ── Schema + minimal validator (no external deps) ─────────────────────────────
// Every field a contract can carry is declared, so a reader knows the whole shape and an unknown field is an error.
const str = { type: 'string' }, strs = { type: 'array', items: { type: 'string' } };
// A link between two components (component-links.mjs).
const links = { type: 'array', items: { type: 'object', required: ['name', 'in'], properties: {
  name: str, in: { type: 'array', items: { enum: ['code', 'drawn', 'figma', 'slot'] }, description: 'Where it was read: placed in its code, in its drawn markup, nested in Figma, or what a Figma slot holds by default.' },
  times: { type: 'integer', description: 'How many times its own file places it, where tags alone say so.' }, only: { enum: ['figma', 'code'], description: 'The other side was read and does not have the link.' },
} } };
// What the code marks as on its way out (retired-props.mjs): the prop itself, or one of its values.
const RETIRED = { type: 'object', additionalProperties: false, description: 'The code marks it as on its way out (@deprecated): it still works, and is never offered to an agent.', properties: { since: str, useInstead: { type: 'string', description: 'What replaces it, as the code writes it.' }, why: str } };
const RETIRED_VALUES = { type: 'object', additionalProperties: RETIRED, description: 'The values of it that are on their way out, each with the same facts.' };
const OPEN_LIST = { type: 'array', items: { enum: ['text', 'number', 'boolean', 'object', 'unread'] }, description: 'What else its type takes beside the options, which are then suggestions (unread: a type that could not be followed). Not there: the options are all it takes.' };
const CODE_SIDE = {
  type: ['object', 'null'],
  description: 'The code prop or slot this Figma property is, with the code\'s own facts (null: none found).',
  properties: {
    prop: str, slot: str, attribute: { type: ['string', 'boolean'] },
    holds: { type: 'string', description: 'What it may hold, as the code declares it (its type, or a slot, which takes anything): words, one component, one of a set of them, or anything.' },
    derived: { const: true, description: 'The code value is computed from the Figma value (a part of its words, an icon resolved from it), not the value itself.' },
    key: { type: 'string', description: 'The key of the object prop it fills (Code Connect writes :opts="{ caption: … }").' },
    as: { enum: ['prop', 'slot', 'defaultSlot'] },
    source: { enum: ['authored', 'alias', 'codeConnect', 'name', 'convention'], description: 'Who decided the pairing: a binding written by hand, a documented alias, Code Connect, the same name, or the naming convention (labelContent and label).' },
    type: str, options: { type: 'array' }, open: OPEN_LIST, default: {}, defaultExpression: { type: 'string', description: 'A default the code builds (an object, a list), as the code writes it.' }, required: { type: 'boolean' }, description: str, retired: RETIRED, retiredValues: RETIRED_VALUES,
    confidence: { enum: ['verified', 'single-source', 'uncertain'] },
    valueMap: { type: 'object', description: 'Figma value → code value, from Code Connect, or, for a pair a person agreed, the values both sides write with the same letters.' },
    inverted: { const: true, description: 'The code prop holds the opposite of the Figma value (Figma showClose on = code hideClose false).' },
  },
};
// Whether the props listed are every one it takes (prop-reach.mjs), and what it takes beside them.
const PROP_LIST = {
  type: 'object', required: ['whole'], additionalProperties: false,
  description: 'Whether the props above are every one the component takes. Not there: its code was not read, so nobody can say.',
  properties: {
    whole: { type: 'boolean', description: 'false: a part of what it takes could not be read, so a prop that is not listed may still be right.' },
    why: { type: 'string', description: 'What could not be read.' },
    elements: { ...strs, description: 'The HTML elements whose attributes it takes too, not listed one by one (every: those any element has; any: an element of the caller\'s choice).' },
    without: { ...strs, description: 'Attributes of those elements it does not take.' },
    names: { ...strs, description: 'Other names it takes.' },
    readBy: { const: 'compiler', description: 'Read with the project\'s own TypeScript, where a type leaves its files.' },
  },
};
const CONTRACT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://rms-design-system-engine/contract.schema.json',
  title: 'rms-design-system-engine component contract',
  description: 'One component: its Figma properties and the code prop each one is, where the two differ, what only the code has, its events, slots, states, tokens and accessibility. Generated; never edited by hand.',
  type: 'object',
  required: ['schemaVersion', 'id', 'name', 'version', 'props', 'anatomy'],
  additionalProperties: false,
  properties: {
    $schema: str,
    schemaVersion: { const: CONTRACT_VERSION },
    id: { type: 'string', pattern: '^[A-Za-z0-9_.:/-]+$' },
    name: str,
    version: str,
    description: str,
    descriptionFrom: { enum: ['authored', 'intent', 'code', 'figma'], description: 'Where the description was read: contract.authored.json, the intent layer page\'s purpose, the code\'s own comment on the component, or Figma\'s description. Absent: nothing says what it is for, and the description is a placeholder.' },
    figmaNodeId: { type: ['string', 'null'] },
    source: {
      type: 'object', additionalProperties: false,
      properties: {
        figma: { type: 'object', properties: { file: str, nodeId: { type: ['string', 'null'] }, pageId: { type: 'string', description: 'The Figma page the component is on.' }, name: str, alsoDrawnAs: { type: 'array', description: 'Other Figma components drawn of the same code file.', items: { type: 'object', required: ['name'], properties: { name: str, nodeId: { type: ['string', 'null'] } } } } }, additionalProperties: false },
        code: { type: 'object', properties: { file: str, tag: str, syntax: str, commit: { type: 'string', description: 'The last commit that changed its code file.' } }, additionalProperties: false },
        codeConnect: str,
      },
    },
    props: {
      type: 'array',
      description: 'One per Figma property.',
      items: {
        type: 'object',
        required: ['name', 'bindings'],
        properties: {
          name: str, type: str, default: {}, options: { type: 'array' }, description: str, descriptionFrom: { const: 'storybook', description: 'The description is the one the team wrote for this prop in its Storybook story file (argTypes), the code\'s own words where nothing else describes it.' }, toggles: strs,
          slot: { type: 'object' },
          bindings: {
            type: 'object',
            required: ['figma', 'code'],
            properties: {
              figma: { type: 'object', required: ['kind', 'property'], properties: { kind: str, property: str, default: {}, defaultNodeId: str, options: { type: 'array' }, holds: { type: 'string', description: 'What it may hold, as Figma declares it: words, one component, one of a set of them, or anything.' } } },
              code: CODE_SIDE,
            },
          },
          conditions: {
            type: 'array', description: 'Code attributes this property decides are written (from Code Connect): only when it is on, or off when negated, or equal to a value.',
            items: { type: 'object', required: ['code', 'role'], properties: { code: str, role: { const: 'condition' }, negated: { type: 'boolean' }, equals: {}, unclear: { const: true, description: 'It decides the attribute in a way the reader does not follow (inside a computed value): which way is not said.' }, source: { enum: ['convention'], description: 'Read from the naming convention (showLabel and label), not from Code Connect.' } } },
          },
          differences: {
            type: 'array', description: 'Where Figma and the code disagree on this property.',
            items: { type: 'object', required: ['kind'], properties: { kind: { enum: ['default', 'options', 'name', 'holds'] }, figma: {}, code: {}, right: { enum: ['figma', 'code'] }, onlyInFigma: { type: 'array' }, onlyInCode: { type: 'array' } } },
          },
          suggestion: { type: 'string', description: 'A code prop with a near name, never taken as the binding: record it to make it one.' },
          alsoWrites: { ...strs, description: 'Other code attributes (or keys of one, opts.caption) its Code Connect file fills with the same value.' },
        },
      },
    },
    codeOnly: {
      type: 'array', description: 'Code props no Figma property is paired with. setBy: the Figma properties that still reach it (deciding whether it is written, or filling it beside another prop).',
      items: { type: 'object', required: ['name'], properties: { name: str, attribute: { description: 'The HTML attribute a page writes it as, where that is not its own name, or false when only a script can set it.' }, type: str, options: { type: 'array' }, open: OPEN_LIST, default: {}, defaultExpression: str, required: { type: 'boolean' }, description: str, descriptionFrom: { const: 'storybook', description: 'The description is the one the team wrote for this prop in its Storybook story file (argTypes), the code\'s own words where nothing else describes it.' }, retired: RETIRED, retiredValues: RETIRED_VALUES, confidence: str, setBy: strs } },
    },
    propList: PROP_LIST,
    events: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: str, description: str, payload: strs }, additionalProperties: false } },
    cssProps: { type: 'array', description: 'The custom properties a page may set on it to restyle it, as its own comment names them (@cssprop).', items: { type: 'object', required: ['name'], properties: { name: str, description: str, default: str }, additionalProperties: false } },
    codeSlots: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: str, description: str, props: strs, figmaProperty: str }, additionalProperties: false } },
    anatomy: { type: 'object', required: ['root'] },
    states: { type: 'array', items: { type: 'object', properties: { name: str, when: { type: 'object' }, selector: str, from: { enum: ['figma', 'code'] } } } },
    variants: { type: 'array', items: { type: 'object', properties: { when: { type: 'object' }, selector: str, from: { enum: ['figma', 'code'] } } } },
    tokens: {
      type: 'object', additionalProperties: false,
      properties: {
        used: strs, byState: { type: 'object', additionalProperties: strs },
        byVariant: {
          type: 'array', description: 'What each Figma variant paints with: its frame\'s fill and stroke, and its text\'s fill.',
          items: { type: 'object', required: ['when', 'paints'], properties: { when: { type: 'object' }, paints: { type: 'array', items: { type: 'object', required: ['token', 'field'], properties: { token: str, field: { enum: ['fills', 'strokes'] }, text: { const: true } } } } } },
        },
      },
    },
    accessibility: ACCESSIBILITY_SCHEMA,
    semantics: { type: 'object', description: 'The authored semantics (contract.authored.json). Its element is always accessibility.element\'s value, null when neither says one.', properties: { element: { type: ['string', 'null'] }, aria: { type: 'object' } } },
    notes: str,
    whenNotToUse: str,
    status: {
      type: 'object',
      required: ['state'],
      properties: {
        state: { enum: ['current', 'deprecated', 'experimental'] },
        supersededBy: str, since: str, rationale: str, source: str,
      },
    },
    useInstead: strs,
    optionParts: {
      type: 'object', required: ['rest', 'parts', 'cells'], additionalProperties: false,
      description: 'For each part, which option changes which of its values in Figma: each option held against the resting variant, layer by layer. A value bound to a variable at rest and to none in the option is a binding lost.',
      properties: {
        rest: { type: 'object', description: 'The variant the component starts on: each axis and its option.' },
        parts: { type: 'array', items: { type: 'object', required: ['place', 'name'], properties: { place: str, name: str, selector: str }, additionalProperties: false } },
        cells: { type: 'array', items: { type: 'object', required: ['place', 'axis', 'option', 'changes'], additionalProperties: false, properties: { place: str, axis: str, option: str,
          changes: { type: 'array', items: { type: 'object', required: ['field'], additionalProperties: false, properties: { field: str, from: { type: ['string', 'null'] }, to: { type: ['string', 'null'] }, lost: { const: true } } } } } } },
        notDrawn: { type: 'array', description: 'Options no variant draws beside the resting ones.', items: { type: 'object', required: ['axis', 'option'], properties: { axis: str, option: str }, additionalProperties: false } },
      },
    },
    storybook: {
      type: 'object', required: ['from', 'props', 'examples', 'differs'], additionalProperties: false,
      description: 'What the team wrote into its Storybook by hand, read from its story file as written (never the props table Storybook generates from the code): its description, tags, each prop it describes, each story as a worked example, and where the stories and the code or Figma disagree.',
      properties: {
        from: { type: 'string', description: 'The story file it was read from (else the stories\' title).' },
        title: str, description: str, tags: strs,
        props: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: str, description: str, options: { type: 'array' }, default: {} } } },
        examples: { type: 'array', description: 'Each story: the component in one state, with the args it needs.', items: { type: 'object', required: ['name', 'args'], properties: { name: str, args: { type: 'object' }, description: str, tags: strs } } },
        differs: { type: 'array', description: 'Where the stories and the code or Figma disagree: a prop described that the code does not have, an option one side lists and the other does not, a default that differs.', items: { type: 'object', required: ['prop', 'what', 'storybook'], properties: { prop: str, what: str, storybook: {}, code: {}, figma: {} } } },
      },
    },
    intent: {
      type: 'object',
      required: ['source'],
      properties: { source: str, purpose: str, whenToUse: strs, whenNotToUse: strs, mistakes: strs, limitations: strs, owedStates: strs,
        rules: { type: 'array', description: 'The page\'s rules, each with what holds it (rule-checks.mjs): checked (a check enforces it, named), checkable (a guard could; its guard is said) or judgment (a person judges it). Follow checked and checkable rules as hard constraints. checkedBy and checks say it in DSDS\'s words: automated (checks points at the check), assisted (a model flags, a person decides) or manual.', items: { type: 'object', required: ['text', 'status'], properties: { text: str, status: { enum: ['checked', 'checkable', 'judgment'] }, check: str, guard: str, checkedBy: { enum: ['automated', 'assisted', 'manual'] }, checks: { type: 'array', items: { type: 'object', properties: { href: str, role: str, note: str } } } } } },
        review: { type: 'string', description: 'Its component changed after the page was written: what changed and since when. Check the page against this contract.' } },
    },
    codeGuidance: { type: 'object', description: 'How to use it, as the comment on the component says in its own tags (@useWhen, @dontUse, @a11y).', properties: { whenToUse: strs, whenNotToUse: strs, mistakes: strs, limitations: strs, accessibility: strs } },
    intentPage: { type: 'string', description: 'Its page in the intent layer, linked (a published contract never copies it).' },
    group: { type: 'object', required: ['name', 'draws', 'parts'], description: 'Made of named parts (Foldout.Root, Foldout.Item), or of elements of their own: write the parts as each call says. draws false: the outer name draws nothing alone, never write it by itself.', properties: {
      name: str, file: str, from: { type: 'string', description: 'The file that gives the outer name, where its parts are in another.' }, form: { enum: ['object', 'namespace', 'static', 'list', 'elements'] }, draws: { type: 'boolean' }, import: { type: 'object', properties: { name: str, file: str } },
      parts: { type: 'array', items: { type: 'object', required: ['name', 'call'], properties: { name: str, call: { type: 'string', description: 'What goes after the <: Foldout.Item, acme-foldout-item, button acmeFoldoutTrigger.' }, component: { type: ['string', 'null'] }, file: { type: ['string', 'null'] }, package: str, props: { type: 'object' }, propList: { type: 'object' }, slots: { type: 'object' }, events: strs, description: str, unread: { type: 'string', description: 'Why its props are not listed.' },
        inside: { type: 'array', description: 'The parts the team\'s own examples put it in, each with where. Empty: no example shows it, never guess.', items: { type: 'object', required: ['part', 'at'], properties: { part: str, at: strs } } }, shown: { type: 'boolean', description: 'Whether any example of the team\'s own shows it.' } } } },
      example: { type: 'object', description: 'The parts put together, as the team wrote them.', properties: { code: str, file: str, line: { type: 'integer' } } },
    } },
    part: { type: 'string', description: 'Which part of partOf it is, by the name the code gives it there (Item).' },
    partOf: { type: 'string', description: 'The component this one is a part of: placed only inside it, never on its own.' },
    parts: { type: 'array', description: 'Its parts: components placed only inside it, each with what its documentation says.', items: { type: 'object', properties: { name: { type: 'string' }, docs: { type: 'array', items: { type: 'string' } } } } },
    decidedAgainst: { type: 'array', description: 'What the team looked at for it and turned down, and why: never propose it again.', items: { type: 'string' } },
    openQuestions: { type: 'array', description: 'What its role raises that nothing written about it answers (open-questions.mjs): ask the person each one before building or reviewing what it touches, never guess an answer. A person records the answer with --intent-answer <key> "<answer>".', items: { type: 'object', required: ['key', 'ask'], properties: { key: { type: 'string' }, ask: { type: 'string' } } } },
    decided: { type: 'array', description: 'The questions a person answered, each with their answer and who gave it: follow the answer as written.', items: { type: 'object', required: ['key', 'ask', 'answer'], properties: { key: { type: 'string' }, ask: { type: 'string' }, answer: { type: 'string' }, by: { type: 'string' }, at: { type: 'string' } } } },
    invented: { type: 'array', description: 'Names agents in this project wrote for it that it does not have, each with the right one: never write the wrong one.', items: { type: 'object', required: ['kind', 'wrong', 'right'], properties: { kind: { enum: ['prop', 'value', 'event'] }, wrong: { type: 'string' }, right: { type: 'string' }, times: { type: 'integer' } } } },
    kept: { type: 'array', description: 'Differences between Figma and the code the team kept on purpose: follow the side it says is right.', items: { type: 'object', required: ['what', 'reason'], properties: { check: str, what: str, truth: { enum: ['figma', 'code'] }, reason: str, at: str } } },
    relationships: { type: 'object', properties: { composesWith: strs, neverCombineWith: strs } },
    leftOpen: {
      type: 'array', description: 'What the contract leaves for whoever builds from it to decide alone (contract-silence.mjs): a prop with no default or no set of values, a state its role is built with that is not listed, a behaviour not said, a text with no limit, an option nothing explains, a rule with no reason. Never decide one silently: say which you chose.',
      items: { type: 'object', required: ['kind', 'said'], additionalProperties: false, properties: { kind: { enum: ['no-default', 'open-value', 'state-unlisted', 'behaviour', 'no-limit', 'option-unsaid', 'rule-unsaid'] }, at: { type: ['string', 'null'] }, said: str } },
    },
    restyle: {
      type: 'object', required: ['free', 'closed', 'score', 'wide'], additionalProperties: false,
      description: 'How far a caller can restyle it (restyle-openness.mjs): its free inputs (a class, a style, a value as text, every other prop passed on), each kept with why where the team needs it, against its closed ones (named options, on or off). Prefer a closed input: never pass a free one a value the system has a token or an option for.',
      properties: {
        free: { type: 'array', items: { type: 'object', required: ['prop', 'kind'], additionalProperties: false, properties: { prop: str, kind: { enum: ['class', 'style', 'value', 'rest'] }, why: str } } },
        closed: strs, score: { type: 'number' }, wide: { type: 'boolean' },
      },
    },
    neverTogether: {
      type: 'array', description: 'Option pairs it never takes (never-together.mjs): never write both on one instance. From Figma (no variant draws both, though each is drawn), the code (a props type or a run-time guard that keeps them apart), its stories (a control shown only without the other), its written page, or the team.',
      items: { type: 'object', required: ['props', 'from'], additionalProperties: false, properties: { props: { type: 'object', description: 'Each property (Figma\'s name) with the option it never takes beside the other.' }, from: { enum: ['figma', 'code', 'storybook', 'guideline', 'authored'] }, why: str } },
    },
    placement: {
      type: 'array', description: 'How it sits beside other components (side-by-side.mjs), as the team approved it: what comes first, what goes between, which are never neighbours. The order is the one the page is read in. The edit check and the page review hold each one.',
      items: { type: 'object', required: ['says', 'place'], additionalProperties: false, properties: { says: { type: 'string', description: 'The rule as one sentence.' }, place: { enum: ['last', 'first', 'before', 'between', 'apart'] }, with: { ...strs, description: 'The other components it names.' }, rule: { type: 'string', description: 'The team\'s own words.' }, from: { type: 'string', description: 'Where they were read.' } } },
    },
    replacements: {
      type: 'array', description: 'What the team says to write in place of options a release took away (contract.authored.json, replacements): each combination it starts from, with what to write now. * is any value.',
      items: { type: 'object', required: ['from', 'to'], additionalProperties: false, properties: { from: { type: 'object' }, to: { type: 'object' }, why: str } },
    },
    usage: { type: 'object', properties: { element: str, props: { type: 'object' } } },
    slots: { type: 'array', items: { type: 'object', required: ['name'] } },
    livesIn: {
      type: 'object', description: 'Where it is used: the products whose code uses it, the files, what it sits inside and holds, the Figma screens that draw it.',
      properties: {
        holds: { ...strs, description: 'The components it is built from: what its own code places, by tag and import. One with no file of its own: what its drawn markup holds. One the code does not have: what Figma nests in it.' },
        holdsUnread: { type: 'string', description: 'Why holds may be short: what of its code could not be read. Never take the list for complete.' },
        insideInFigma: { ...strs, description: 'The components only Figma nests it in, their code does not.' },
        builtFrom: { ...links, description: 'The components it is built from, each with where the link was read.' },
        usedBy: { ...links, description: 'The components built from it, each with where the link was read.' },
        reach: { type: 'object', description: 'How far a change to it goes, through every link in between. Stories are never counted.', properties: {
          components: { type: 'integer' }, steps: { type: 'array', items: strs, description: 'The components reached, by how many steps away: the first list uses it directly.' },
          products: { ...strs, description: 'The products that use it directly.' }, productsThrough: { ...strs, description: 'The products reached only through another component.' },
          prototypes: strs, templates: strs, notRead: { type: 'integer', description: 'How many other components could not be read whole: the reach may be longer.' } } },
        loop: { type: 'object', description: 'The shortest way round from it back to itself.', properties: { in: { enum: ['code', 'figma'] }, path: strs } },
        unused: { enum: [true, 'not known'], description: 'Nothing read uses it; not known when something that could was not read.' },
        beside: { ...strs, description: 'What its own stories show with it. Not a link, never in the reach.' },
        products: { type: 'array', items: { type: 'object', required: ['name'], properties: { name: { type: 'string', description: 'The product, as ds-config.json names it, else its folder; this project for the files outside every product.' }, files: { type: 'integer' }, uses: { type: 'integer' }, own: { const: true, description: 'The files outside every product (this project), not another product.' } } } },
      },
    },
    'x-design-system-engine': { type: 'object' },
  },
};

// Minimal structural validator covering the schema above (required keys, no unknown field, prop shape).
// Returns a list of human-readable error strings (empty = valid).
function validateContract(c) {
  const errs = [];
  for (const k of CONTRACT_SCHEMA.required) if (c[k] === undefined) errs.push(`missing "${k}"`);
  for (const k of Object.keys(c)) if (!(k in CONTRACT_SCHEMA.properties)) errs.push(`unknown field "${k}"`);
  if (c.schemaVersion !== undefined && c.schemaVersion !== CONTRACT_VERSION) errs.push(`"schemaVersion" must be ${CONTRACT_VERSION}`);
  if (c.id !== undefined && !/^[A-Za-z0-9_.:/-]+$/.test(String(c.id))) errs.push('"id" has characters an id cannot have');
  if (c.anatomy !== undefined && (typeof c.anatomy !== 'object' || c.anatomy.root === undefined)) errs.push('"anatomy.root" is required');
  if (c.props !== undefined) {
    if (!Array.isArray(c.props)) errs.push('"props" must be an array');
    else c.props.forEach((p, i) => {
      if (!p || typeof p !== 'object') { errs.push(`props[${i}] not an object`); return; }
      if (!p.name) errs.push(`props[${i}] missing "name"`);
      if (!p.bindings || typeof p.bindings !== 'object') { errs.push(`props[${i}] missing "bindings"`); return; }
      const f = p.bindings.figma;
      if (!f || f.kind === undefined || f.property === undefined) errs.push(`props[${i}].bindings.figma needs {kind, property}`);
      if (!('code' in p.bindings)) errs.push(`props[${i}].bindings missing "code"`);
    });
  }
  for (const k of ['codeOnly', 'events', 'codeSlots', 'cssProps']) if (c[k] !== undefined && (!Array.isArray(c[k]) || c[k].some((x) => !x?.name))) errs.push(`"${k}" must be a list of entries with a name`);
  return errs;
}

// Hold the hand-edited contract.authored.json to its closed shape (authored-shape.mjs), so a key with a slip in it, a
// value of the wrong kind or a name that points at nothing is said, every one in one run with the place it is at,
// instead of being read as nothing. Non-failing: returns a list of human-readable lines. known: the names this run
// read (components, each one's Figma properties and options, the purposes and behaviours a rule may name).
export function lintAuthored(doc, known = {}) {
  const issues = authoredShape(doc, known).map(authoredLine);
  for (const [name, entry] of Object.entries(doc?.components && typeof doc.components === 'object' ? doc.components : {}))
    issues.push(...lintStatusFields(`components.${name}`, entry));
  return issues;
}

// ── Change detection + reference integrity (the auditor's "time axis") ─────────
// Flatten a DTCG dictionary to a Map of dot-path -> { deprecated }.
function flattenTokens(node, prefix = [], out = new Map()) {
  if (!node || typeof node !== 'object') return out;
  // $deprecated is true or (DTCG) a string explaining it; both mean deprecated.
  if (node.$value !== undefined) { out.set(prefix.join('.'), { deprecated: node.$deprecated === true || (typeof node.$deprecated === 'string' && node.$deprecated !== ''), type: node.$type }); return out; }
  for (const k of Object.keys(node)) { if (!k.startsWith('$')) flattenTokens(node[k], [...prefix, k], out); }
  return out;
}
// The DTCG $type each anatomy slot expects, so a token of the wrong type (a color used where a
// dimension belongs) is caught. Unlisted slots skip the type check (existence only).
const REF_KEY_TYPE = { radiusToken: 'dimension', gapToken: 'dimension', inlineToken: 'dimension', blockToken: 'dimension', typographyToken: 'typography' };
// Every {family.token} reference inside a contract's anatomy, with the slot key it sits under.
function collectRefSlots(contract, out = []) {
  const walk = (v, key) => {
    if (typeof v === 'string') { const m = v.match(/^\{(.+)\}$/); if (m) out.push({ ref: m[1], key }); }
    else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], k);
  };
  walk(contract.anatomy, 'anatomy');
  return out;
}

// Which components reference each token (dot path → [component, …]): the control center's To do names the one component a
// single-use token belongs to.
export function tokenUsers(built) {
  const out = new Map();
  for (const { name, contract } of built) {
    for (const ref of new Set(collectRefSlots(contract).map((r) => r.ref))) { if (!out.has(ref)) out.set(ref, []); out.get(ref).push(name); }
  }
  return out;
}

// Blast radius: how many components depend on each token / component, so a change to a shared
// contract reads as authorship rather than a quiet local tweak. Counts only - the
// engine SURFACES the reach, it never enforces authority. Pure and testable.
export function usageCounts(built) {
  const tokens = new Map();       // token dot-path -> Set(component that references it)
  const components = new Map();   // component -> Set(component that composes it)
  for (const { name, contract } of built) {
    for (const ref of new Set(collectRefSlots(contract).map((r) => r.ref))) {
      if (!tokens.has(ref)) tokens.set(ref, new Set());
      tokens.get(ref).add(name);
    }
    for (const child of (contract.relationships?.composesWith || [])) {
      if (!components.has(child)) components.set(child, new Set());
      components.get(child).add(name);
    }
  }
  const sizes = (m) => new Map([...m].map(([k, v]) => [k, v.size]));
  return { tokens: sizes(tokens), components: sizes(components) };
}

const semverMajor = (v) => { const n = parseInt(String(v ?? '0').split('.')[0], 10); return Number.isFinite(n) ? n : 0; };

// Classify the change between a component's previous emitted contract and the new one.
// Each prop and each value its contract keeps as retired, by the name the code writes. → [{ what, prop, value?, since?, useInstead?, why? }]
export function retiredIn(contract) {
  const out = [];
  for (const [prop, c] of [...(contract.props ?? []).map((p) => [p.bindings?.code?.prop, p.bindings?.code]), ...(contract.codeOnly ?? []).map((p) => [p.name, p])]) {
    if (!prop || !c) continue;
    if (c.retired) out.push({ what: prop, prop, ...c.retired });
    else for (const [value, r] of Object.entries(c.retiredValues ?? {})) out.push({ what: `${prop}="${value}"`, prop, value, ...r });
  }
  return out;
}

// breaking = a consumer relying on the old shape breaks (prop/option/state removed, default
// changed); additive = new prop/option/state. Advisory only — never fails the audit (contract-changes.mjs reads it
// for a merge request).
export function diffContract(prev, next, name) {
  const out = [];
  if (!prev) return out;   // first emit — nothing to compare
  const pmap = new Map((prev.props || []).map((p) => [p.name, p]));
  const nmap = new Map((next.props || []).map((p) => [p.name, p]));
  for (const [pn, pp] of pmap) {
    const np = nmap.get(pn);
    if (!np) { out.push({ level: 'breaking', msg: `${name}: prop "${pn}" removed`, detail: { what: 'prop', prop: pn } }); continue; }
    if (JSON.stringify(pp.default) !== JSON.stringify(np.default))
      out.push({ level: 'breaking', msg: `${name}: prop "${pn}" default changed (${JSON.stringify(pp.default)} -> ${JSON.stringify(np.default)})`, detail: { what: 'default', prop: pn, from: pp.default ?? null, to: np.default ?? null } });
    const po = new Set(pp.options || []); const no = new Set(np.options || []);
    const removed = [...po].filter((o) => !no.has(o));
    const added   = [...no].filter((o) => !po.has(o));
    if (removed.length) out.push({ level: 'breaking', msg: `${name}: prop "${pn}" removed option(s) ${removed.join(', ')}`, detail: { what: 'options', prop: pn, options: removed.map(String) } });
    if (added.length)   out.push({ level: 'additive', msg: `${name}: prop "${pn}" added option(s) ${added.join(', ')}` });
  }
  for (const pn of nmap.keys()) if (!pmap.has(pn)) out.push({ level: 'additive', msg: `${name}: prop "${pn}" added` });
  const ps = new Set((prev.states || []).map((s) => s.name).filter(Boolean));
  const ns = new Set((next.states || []).map((s) => s.name).filter(Boolean));
  for (const s of ps) if (!ns.has(s)) out.push({ level: 'breaking', msg: `${name}: state "${s}" removed`, detail: { what: 'state', state: s } });
  for (const s of ns) if (!ps.has(s)) out.push({ level: 'additive', msg: `${name}: state "${s}" added` });
  // A component newly marked deprecated is a heads-up for everything that composes it.
  if (next.status?.state === 'deprecated' && prev.status?.state !== 'deprecated')
    out.push({ level: 'deprecation', msg: `component "${name}" deprecated${next.status.supersededBy ? ` (use ${next.status.supersededBy})` : ''}` });
  // Nor is one of its props or values, newly retired, a break: it still works, and what replaces it is said.
  const had = new Set(retiredIn(prev).map((x) => x.what));
  for (const x of retiredIn(next)) if (!had.has(x.what)) out.push({ level: 'deprecation', msg: `${name}: ${x.value == null ? `prop "${x.prop}"` : `prop "${x.prop}" value "${x.value}"`} retired${x.useInstead ? ` (use ${x.useInstead})` : ''}` });
  // Semver guard: a breaking change should carry a major-version bump.
  if (out.some((c) => c.level === 'breaking') && semverMajor(next.version) <= semverMajor(prev.version))
    out.push({ level: 'breaking', msg: `${name}: breaking change but version still ${next.version} — bump the major in contract.authored.json` });
  return out.map((c) => ({ ...c, component: name }));   // tag with the component for blast-radius
}
// Structural token diff (removals break consumers silently; additions are safe; a token newly
// flagged $deprecated is a heads-up). Value changes are NOT here — the parity gates already
// report value drift against Figma.
function diffTokens(prevFlat, nextFlat) {
  const out = [];
  for (const name of prevFlat.keys()) if (!nextFlat.has(name)) out.push({ level: 'breaking', msg: `token "${name}" removed`, ref: name });
  for (const [name, meta] of nextFlat) {
    if (!prevFlat.has(name)) out.push({ level: 'additive', msg: `token "${name}" added`, ref: name });
    else if (meta.deprecated && !prevFlat.get(name).deprecated) out.push({ level: 'deprecation', msg: `token "${name}" deprecated`, ref: name });
  }
  return out;
}

// A machine-readable index for AI agents (the llms.txt convention): components, where their
// contracts live, and the token dictionary. Generated, local (lives beside the contracts).
// An index an agent can read whole (2 to 4 MB llms files no agent can load). Past this size the catalog
// table stays in catalog.json and the index says to ask for one component with --query.
export const LLMS_MAX_BYTES = 64 * 1024;
// Each token's Figma description worth an agent's reading, the brand's first and the rest in the dictionary's order:
// never one that only names what it sets (font-weight) or says only that it is deprecated. → [{ path, description }]
export function tokenGuidance(tree) {
  const out = [];
  const walk = (node, path) => {
    for (const [k, v] of Object.entries(node ?? {})) {
      if (k.startsWith('$') || !v || typeof v !== 'object') continue;
      const p = [...path, k];
      if ('$value' in v) {
        const d = String(v.$description ?? '').replace(/@deprecated\b/gi, '').trim();
        if (d.length >= 8 && /\s/.test(d)) out.push({ path: p.join('/'), description: d });
      } else walk(v, p);
    }
  };
  walk(tree, []);
  const brand = (x) => /\bbrand/i.test(x.description);
  return [...out.filter(brand), ...out.filter((x) => !brand(x))];
}

export function buildLlms(built, tokens, tokenCount, catalog = null, { maxBytes = LLMS_MAX_BYTES, primitives = [], authority = [], intentLayer = null, pairs = [], from = 'Figma + code', decidedAgainst = [], partOf = {}, guidance = [], destructive = [], codeTokens = 0, release = null, fileOf = (n) => `${n}.contract.json` } = {}) {
  const families = Object.keys(tokens).filter((k) => !k.startsWith('$'));
  const listsSaid = built.some(({ contract }) => contract.propList);
  // release: written for the package of one release (agent-files.mjs), read in a product that may not have the engine.
  const ask = release ? 'Not sure of a name? Look it up here instead of guessing.' : 'Not sure of a name? Ask `rms-design-system-engine --query <name>` instead of guessing.';
  const lines = ['# Design system — machine-readable index', '',
    release ? `> ${release.package}${release.version ? ` ${release.version}` : ''}, as this release has it: ${built.length} component${built.length === 1 ? '' : 's'}, ${tokenCount || codeTokens} tokens. Each component links to its contract, and the rules are in [rules.md](./rules.md).`
      : `> Generated by rms-design-system-engine from ${from}. ${built.length} components, ${tokenCount} W3C DTCG tokens. Each component links to its contract.`, '',
    // A mandate, not only a list: an index that says what exists but not that it must be used left agents
    // building their own; one sentence saying the system is installed moved most of them onto it.
    '**Use these components.** This design system is part of this project: build nothing by hand that a component below already covers, and write every component, prop, value and token name exactly as it is written here. ' + ask, '', DOCUMENTATION_ONLY, '',
    // The order of authority: which source decides when two disagree, with this system's own sources named.
    ...authority,
    '## Components', '',
    ...(listsSaid ? ['The props listed for a component are every prop it takes, unless a `props:` line under it says otherwise.', ''] : [])];
  for (const { name, contract } of built) {
    // A part is never placed on its own: it is listed under its root, not as a component to choose.
    if (partOf[name]) continue;
    const desc = String(contract.description || '').replace(/\s+/g, ' ').trim();
    // Its props: the name the code takes wherever one is mapped, since this index tells an agent to write every name
    // exactly as it is here and what it writes is code - a Figma name printed here is a name the code refuses. Else
    // Figma's, else (a system read from its code alone) the code's own, as the catalog has them.
    // Each with the values it takes (tag-use.mjs optionWords): read alone, a name leaves its values to be guessed.
    const given = catalog?.components?.[name]?.props ?? {}, entryOf = (n) => given[n] ?? Object.values(given).find((x) => x?.codeName === n);
    const wordsOf = (n, also = n) => { const e = [entryOf(n), entryOf(also)].find((x) => x?.type === 'enum'); return optionWords(n, e?.values, { open: e?.open }); };
    const props = ((contract.props || []).length ? [...contract.props.filter((p) => !p.bindings?.code?.retired).map((p) => wordsOf(p.bindings?.code?.prop || p.name, p.name)), ...(contract.codeOnly ?? []).filter((p) => !p.retired).map((p) => wordsOf(p.name))] : Object.keys(given).map((n) => wordsOf(n))).join(', ');
    // The tag the code writes, where it is not the component's name (a web component's, a prefixed one).
    const written = contract.source?.code?.tag && contract.source.code.tag !== name ? contract.source.code.tag : null;
    const tag = contract.status && contract.status.state !== 'current' ? `[${contract.status.state}] ` : '';
    lines.push(`- ${tag}[${name}](./${fileOf(name)}):${desc ? ` ${desc}` : ''}${written ? `${desc ? '  ' : ' '}· written \`<${written}>\`` : ''}${props ? `${desc || written ? ' ' : ''}${desc && !written ? ' ' : ''}${desc || written ? '' : ' '}· props: ${props}` : ''}`);
    if (contract.status && contract.status.state !== 'current') lines.push(`    - status: ${statusLine(contract.status)}`);
    // Agent guidance + relationships, one sub-line each when present.
    const rel = contract.relationships || {};
    // From the intent layer: what it is for, when its description says nothing, and its first "when not to use".
    // The whole page is in the contract (intent); one line each keeps the index readable whole.
    const it = contract.intent;
    if (it?.purpose && !desc) lines.push(`    - for: ${short(it.purpose)}`);
    if (contract.whenNotToUse) lines.push(`    - avoid: ${String(contract.whenNotToUse).replace(/\s+/g, ' ').trim()}`);
    else if (it?.whenNotToUse?.length) lines.push(`    - avoid: ${short(it.whenNotToUse[0])}`);
    else if (contract.codeGuidance?.whenNotToUse?.length) lines.push(`    - avoid: ${short(contract.codeGuidance.whenNotToUse[0])}`);
    // Whether that is every prop it takes, or what else it does (prop-reach.mjs).
    const more = contract.group && !contract.group.draws ? null : contract.propList ? listNote(contract.propList) : listsSaid ? 'this list may not be complete: its code was not read' : null;
    if (more) lines.push(`    - props: ${more}`);
    // What the code still takes and a new page never writes, with what replaces it (retired-props.mjs).
    const gone = retiredIn(contract);
    if (gone.length) lines.push(`    - retired (never write it): ${gone.map((x) => `${x.what}${x.since ? ` since ${x.since}` : ''}${x.useInstead ? ` → ${x.useInstead}` : x.why ? ` (${short(x.why)})` : ''}`).join(', ')}`);
    // The mistakes that look right, as its page writes them: the wrong use, why it fails, what instead (mistakes.mjs).
    for (const m of (it?.mistakes ?? []).slice(0, 2)) lines.push(`    - looks right, is wrong: ${mistakeLine(m?.text ?? m)}`);
    if (Array.isArray(contract.useInstead) && contract.useInstead.length) lines.push(`    - use instead: ${contract.useInstead.join(', ')}`);
    // What agents here wrote instead of its names: the next one reads the right name before it guesses.
    if (contract.invented?.length) lines.push(`    - agents here wrote (never write it): ${contract.invented.slice(0, 6).map((x) => `${x.kind} ${x.wrong} → ${x.right}`).join(', ')}`);
    if (Array.isArray(rel.composesWith) && rel.composesWith.length) lines.push(`    - composes: ${rel.composesWith.join(', ')}`);
    if (contract.group) lines.push(...groupLines(contract.group, { indent: '    - ' }).map((l, i) => (i ? l.replace('    - ', '      ') : l)));
    const parts = Object.keys(partOf).filter((p) => partOf[p].root === name && !contract.group?.parts.some((x) => [x.component, x.call].includes(p))).sort();
    if (parts.length) lines.push(`    - parts (placed only inside it, never on their own): ${parts.join(', ')}`, ...parts.flatMap((p) => (partOf[p].docs ?? []).slice(0, 2).map((d) => `        - ${p}: ${short(d)}`)));
    if (Array.isArray(rel.neverCombineWith) && rel.neverCombineWith.length) lines.push(`    - never with: ${rel.neverCombineWith.join(', ')}`);
    // The option pairs it never takes, as the code writes them (never-together.mjs).
    for (const l of silenceLines(contract.leftOpen ?? [])) lines.push(`    - ${l}`);
    if (contract.restyle?.free?.length) lines.push(`    - free inputs: ${contract.restyle.free.map((f) => f.prop + (f.why ? ` (kept: ${f.why})` : '')).join(', ')}. Prefer its named options${contract.restyle.closed.length ? ` (${contract.restyle.closed.slice(0, 6).join(', ')})` : ''}, and never pass a free one a value the system has a token for`);
    if (contract.neverTogether?.length) lines.push(`    - never together: ${codePairs(catalog?.components?.[name], contract.neverTogether).slice(0, 8).map((p) => Object.entries(p.code).map(([k, v]) => `${k}="${v}"`).join(' with ')).join('; ')}${contract.neverTogether.length > 8 ? `; ${contract.neverTogether.length - 8} more: ${release ? 'in its contract' : `rms-design-system-engine --query ${name}`}` : ''}`);
    // How it sits beside others, as the team approved it (side-by-side.mjs).
    if (contract.placement?.length) lines.push(`    - beside others: ${contract.placement.map((p) => p.says).join(' ')}`);
  }
  lines.push(...destructiveLines(destructive));
  // The intent layer's other pages (patterns, templates, pages, flows, foundations): each one's name and what it is for.
  if (intentLayer?.pages?.length) {
    lines.push('', '## Patterns, templates and pages', '', `From the team's intent layer (${intentLayer.source}). Compose screens the way these say.`);
    for (const pg of intentLayer.pages) lines.push(`- ${pg.name} (${pg.kind})${pg.purpose ? `: ${short(pg.purpose)}` : ''}`);
  }
  // The team's own guidance in its design file: the notes on its foundations, brand and pattern pages, outside any
  // component (annotation-categories.mjs fileGuidance), by page, so an agent reads the brand's rules where they are.
  if (guidance.length) {
    lines.push('', '## The design file\'s own guidance', '', 'Notes the team wrote in Figma outside any component (its foundations, brand and pattern pages). Follow them:');
    const byPage = new Map();
    for (const g of guidance) byPage.set(g.page, [...(byPage.get(g.page) ?? []), g]);
    for (const [page, list] of byPage) { lines.push(`- ${page}:`); for (const g of list.slice(0, 12)) lines.push(`    - ${g.node}${g.kind ? ` (${g.kind})` : ''}: ${short(g.text)}`); if (list.length > 12) lines.push(`    - … and ${list.length - 12} more on that page`); }
  }
  // The owner's primitives table: composition is written with these, never with a styled plain element.
  if (primitives.length) lines.push('', '## Primitives', '', 'Write the component, never a plain element (div, span, p) styled like it:', ...primitives);
  // A system read from its code alone has no dictionary of its own: its tokens by name, as the code writes them.
  if (!tokenCount && codeTokens) lines.push('', '## Tokens', '', `- [tokens.md](./tokens.md) - the ${codeTokens} tokens the code declares, by kind, each with its value. Write \`var(<name>)\`, never a colour, size, font or time of your own.`, '');
  else lines.push('', '## Tokens', '', ...(release ? ['- [tokens.md](./tokens.md): each token by the name the code writes, with its value in each mode and what it is for.'] : []), `- [tokens.json](./tokens.json) — W3C DTCG dictionary (${tokenCount} tokens; families: ${families.join(', ')}).`, '');
  // The colour pairs, so a text or icon colour is never put on a surface it was not made for. Written here because
  // this is the file an agent reads whole: a pair looked up one token at a time is a pair nobody looks up.
  if (pairs.length) lines.push(...pairLines(pairs).map((l, i) => (i ? l : `**${l}**`)), '');
  // What each token is for, in the team's own words (its Figma description), the brand's first: guidance an agent
  // otherwise only gets one token at a time, and so picks a colour by its name alone.
  const said = tokenGuidance(tokens);
  if (said.length) {
    // Tokens that say the same are one line: the words once, the tokens after them.
    const by = new Map();
    for (const x of said) by.set(x.description, [...(by.get(x.description) ?? []), x.path]);
    lines.push(`**What the tokens are for, in the team's words (their Figma descriptions, ${said.length} tokens):**`,
      ...[...by].map(([d, ps]) => `  ${short(d)}: ${ps.slice(0, 6).join(', ')}${ps.length > 6 ? ` and ${ps.length - 6} more` : ''}`), '');
  }
  // What the team already ruled out, and why (decisions.mjs): an agent that does not know an option was looked at and
  // turned down proposes it again. Before the catalog, so a long catalog never pushes it out.
  if (decidedAgainst.length) lines.push('## Decided against', '', 'The team looked at these and turned them down. Do not propose them again:', ...decidedAgainst, '');
  if (catalog && Object.keys(catalog.components).length) {
    lines.push('## Catalog (for UI generators)', '',
      '- [catalog.json](./catalog.json) — every component with its props, allowed values and allowed children.' + (release ? '' : ' Check generated UI with `rms-design-system-engine --check-ui <file>`.'), '',
      ...catalog.rules.map((r, i) => `${i + 1}. ${r}`), '');
    const withTable = [...lines, catalogTable(catalog), ''].join('\n');
    if (Buffer.byteLength(withTable) <= maxBytes) return withTable;
    lines.push(`The full table (${Object.keys(catalog.components).length} components) is too long to read at once: ${release ? "read one component's contract" : 'ask for one component with `rms-design-system-engine --query <name>`'}, or read catalog.json.`, '');
  }
  return lines.join('\n');
}

// Where a contract is written, relative to the contracts folder: by its name (layout "name": name.contract.json, a slash
// in the name a folder), or by its code file (layout "code"), each part of the path in kebab-case, a prefix of it swapped
// as contracts.paths says ({ "src/components/": "components/" }: src/components/cards/MediaTile.vue →
// components/cards/media-tile.contract.json). Laid out by the code, a component with no code file, or one outside every
// prefix contracts.paths names, has no place (null).
export function contractFileFor(name, codeFile, { layout = 'name', paths = null } = {}) {
  if (layout !== 'code') return name + '.contract.json';
  if (!codeFile) return null;
  const rel = String(codeFile).replace(/\\/g, '/');
  const entry = Object.entries(paths ?? {}).sort((x, y) => y[0].length - x[0].length).find(([from]) => rel.startsWith(from));
  if (paths && !entry) return null;
  const rest = entry ? entry[1] + rel.slice(entry[0].length) : rel;
  const kebab = (seg) => seg.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2').toLowerCase();
  return rest.replace(/\.[^./]+$/, '').split('/').filter(Boolean).map(kebab).join('/') + '.contract.json';
}

// Every *.contract.json under a published folder (absolute paths).
function contractFilesIn(dir) {
  const out = [];
  const walk = (d) => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.contract.json')) out.push(p); } };
  walk(dir);
  return out.sort();
}

// The README of a published folder: what a contract holds, where each part comes from, how complete they are, and the
// components not written. The same inputs give the same text (no date), so an unchanged system gives no diff.
export function publishedReadme(built, skipped = [], { schema = 'contract.schema.json', figmaFile = null, undefinedRefs = [], specs = false } = {}) {
  const cs = built.map((b) => b.contract);
  const n = (f) => cs.filter(f).length;
  const figmaProps = cs.flatMap((c) => (c.props ?? []).filter((p) => p.bindings?.figma));
  const paired = figmaProps.filter((p) => p.bindings?.code || p.conditions?.length).length;
  const differ = figmaProps.filter((p) => p.differences?.length).length;
  const lines = [
    '# Component contracts', '',
    'One contract per component, generated by rms-design-system-engine from the Figma library and the code. **Do not edit these files by hand**: change the code, the Figma library or the project\'s authored decisions (contract.authored.json), then regenerate and open a merge request:', '',
    '```bash', 'rms-design-system-engine --contracts-out <this folder>', '```', '',
    `Each file is valid against [${schema}](${schema}) (JSON Schema 2020-12).`, '',
    ...(specs ? ['The same contracts are in the open component specs format in [specs/](specs/index.json): one spec a component, and an index linking each to its contract, its code file and its Figma component.', ''] : []),
    '## What a contract holds', '',
    '| Field | What it says | From |', '|---|---|---|',
    '| `id`, `name`, `description`, `source` | Which component, the Figma node and code file it was read from, and the last commit that changed that file | Figma, code |',
    '| `props[]` | Each Figma property with the code prop or slot it is (`bindings.code`), who decided the pairing (`source`), the attributes it only decides (`conditions`), and where Figma and the code differ (`differences`) | Figma, code, Code Connect, authored |',
    '| `codeOnly[]` | Code props Figma has no property for, each with the HTML attribute it is written as where that is another name (`attribute`) | code |',
    '| `propList` | Whether those props are every one it takes (`whole`), why not (`why`), and the HTML elements whose attributes it takes too (`elements`). A list of values with `open` beside it takes other values too | code |',
    '| `events[]`, `codeSlots[]` | What the component emits (with its payload), and the slots it takes content in (with what each hands its content) | code |',
    '| `cssProps[]` | The CSS custom properties a page may set on it, each with what its comment says | code |',
    '| `slots[]` | Each Figma instance swap: a place another component goes, and which ones it accepts | Figma |',
    '| `states[]`, `variants` | Its states (Figma\'s state axis and the code\'s pseudo-classes) and other variants | Figma, code |',
    '| `anatomy`, `tokens` | Its root and inner frames (padding, gap, radius, height, text style; `borderInset` where Figma\'s padding is the room for a border) and the tokens each state uses | Figma |',
    '| `accessibility` | What a screen reader is given: its element, role, how its name is given, the states it announces, whether Tab reaches it and the keys it answers, and each state where these differ (`byState`); each value with where it was read | measured in a browser, code, Figma annotations, authored |',
    '| `codeGuidance` | When to use it, when not, and what it asks for accessibility, from the tags of the comment on the component | code |',
    '| `intentPage` | The component\'s page in the intent layer (what it is for, when to use it) | intent layer |',
    '| `kept[]` | Differences between Figma and the code the team kept on purpose: what differs, which side is right (`truth`) and why. Follow that side; never change it back | the team\'s decisions |', '',
    '## Coverage', '',
    '| | |', '|---|---|',
    `| Contracts | ${cs.length} |`,
    `| With a Figma component | ${n((c) => c.source?.figma)} |`,
    `| With a code file | ${n((c) => c.source?.code?.file)} |`,
    `| Figma properties paired with the code | ${paired} of ${figmaProps.length} |`,
    `| Figma properties where Figma and the code differ | ${differ} |`,
    `| With states | ${n((c) => c.states?.length)} |`,
    `| With events | ${n((c) => c.events?.length)} |`,
    `| With accessibility | ${n((c) => c.accessibility && Object.keys(c.accessibility).length)} |`,
    `| With an intent layer page | ${n((c) => c.intentPage)} |`,
    `| With differences kept on purpose | ${n((c) => c.kept?.length)} |`,
    ...(figmaFile ? ['', `Figma file: \`${figmaFile}\`.`] : []),
  ];
  // A token Figma binds that the captured variables do not have (a variable of another library, a renamed one): kept as
  // Figma binds it, listed here so it is fixed in Figma.
  if (undefinedRefs.length) {
    lines.push('', '## Tokens Figma binds that the variables do not have', '', 'Fix these in Figma (bind a variable of the system), then publish again:', '');
    for (const u of [...new Set(undefinedRefs)].sort()) lines.push(`- ${u.replace(/: references undefined token /, ': ')}`);
  }
  if (skipped.length) {
    lines.push('', '## Not written', '', 'Figma components with no contract file of their own:', '', '| Component | Why |', '|---|---|');
    const cell = (t) => (String(t).trim() ? String(t).trim().replace(/\|/g, '\\|') : '(a component with no name)');
    for (const s of [...skipped].sort((a, b) => a.name.localeCompare(b.name))) lines.push(`| ${cell(s.name)} | ${cell(s.why)} |`);
  }
  return lines.join('\n') + '\n';
}

// The contracts in the open component specs format (contract-spec.mjs), under <outDir>/specs: one spec a component and
// an index linking each to its contract, code file and Figma component. Rewritten whole, so none outlives its component.
// → the folder, or null when it could not be written.
async function writeSpecs(built, outDir, placeOf, cfg) {
  try {
    const { specDocuments } = await import('./contract-spec.mjs');
    const dir = join(outDir, 'specs');
    const docs = specDocuments(built.map((b) => ({ ...b, file: placeOf.get(b.name) })), { system: cfg.name || 'Design system', figmaFile: cfg.figmaFileKey || null });
    // What the specs on disk say, read before they are replaced: a team that committed them, or built from them since
    // the last run, has been reading a component that may have changed shape under them (spec-check.mjs). Rewriting
    // them whole makes them true again, so this is the one moment the drift can be seen at all.
    const drift = await specsBehind(dir, built);
    try { rmSync(join(dir, 'components'), { recursive: true, force: true }); } catch { /* none yet */ }
    for (const { rel, doc } of docs) { ensureDir(dirname(join(dir, rel))); writeFileSync(join(dir, rel), JSON.stringify(doc, null, 2) + '\n'); }
    return { dir, drift };
  } catch { return null; }
}

// Every spec already written under <dir>, held to the component it is for as the system has it now.
// → [{ file, ...finding }], empty when none is there or none has moved.
async function specsBehind(dir, built) {
  const at = join(dir, 'components');
  if (!existsSync(at)) return [];
  const { specDrift } = await import('./spec-check.mjs');
  const byName = new Map(built.map((b) => [String(b.name ?? '').toLowerCase(), b]));
  const tokens = new Set(built.flatMap((b) => Object.keys(b?.tokens?.byName ?? {})));
  const out = [];
  for (const f of readdirSync(at).filter((n) => n.endsWith('.json')).sort()) {
    let doc, text;
    try { text = readFileSync(join(at, f), 'utf8'); doc = JSON.parse(text); } catch { continue; }
    const contract = byName.get(String(doc?.name ?? '').toLowerCase()) ?? null;
    for (const d of specDrift(doc, { contract, tokens: tokens.size ? tokens : null, text })) out.push({ file: slashed(join('specs', 'components', f)), ...d });
  }
  return out;
}

// ── Entry point ───────────────────────────────────────────────────────────────
// Why there is nothing to write the contracts from, in words a person can act on, or null when there is. A project with
// no Figma file says so with an empty figmaFileKey and is built from its code alone; one that says nothing of Figma, or
// whose file was never read, is asked which it is rather than read as either.
export function whyNoContracts(ROOT, cfg) {
  const file = cfg.paths?.snapshotVars || 'figma-vars.snapshot.json';
  if (existsSync(resolve(ROOT, file))) return readJSON(resolve(ROOT, file)) ? null : `${file}, the last read of Figma, does not open as JSON. Read Figma again: rms-design-system-engine --recipe refresh-figma.`;
  if (cfg.figmaFileKey === '') return null;
  if (cfg.figmaFileKey == null) return 'ds-config.json does not say whether this system has a Figma file. If it has none, write "figmaFileKey": "" there, and the contracts come from the code alone. If it has one, put its key there and read it: rms-design-system-engine --recipe refresh-figma.';
  return `Figma has not been read here yet (no ${file}). Read it first: rms-design-system-engine --recipe refresh-figma.`;
}
// The contracts for a command that cannot go on without them: what is missing is said and the run ends, never a stack.
export async function contractsOrSay(ROOT, cfg, opts = {}) {
  const why = whyNoContracts(ROOT, cfg);
  if (why) { console.log(`❌ No contracts to write. ${why}`); process.exit(2); }
  return generateContracts(ROOT, cfg, opts);
}
export async function generateContracts(ROOT, cfg, opts = {}) {
  const paths = cfg.paths || {};
  // A project set up without a Figma file (figmaFileKey "") and no Figma data: the contracts are built from the code
  // alone, the components the code has, with no Figma tokens or props, so what is written about each component (its
  // notes, the authored contract, the intent layer) still reaches llms.txt, the catalog and the prototypes.
  const codeOnly = cfg.figmaFileKey === '' && !existsSync(resolve(ROOT, paths.snapshotVars || 'figma-vars.snapshot.json'));
  const vars = codeOnly ? {} : readJSON(resolve(ROOT, paths.snapshotVars || 'figma-vars.snapshot.json'));
  if (!vars) throw new Error(whyNoContracts(ROOT, cfg) ?? `${paths.snapshotVars || 'figma-vars.snapshot.json'} does not open`);
  const structure = withTextScaleKeys(readJSON(resolve(ROOT, paths.snapshotStructure || 'figma-structure.snapshot.json'))?.components || {});
  const props = readJSON(resolve(ROOT, paths.compPropsSnapshot || 'figma-component-props.snapshot.json')) || {};
  // Optional composition snapshot ({ "<Component>": ["Child", ...] }) drives relationships.composesWith.
  // Absent → relationships are simply omitted (additive, never an error).
  const composition = readJSON(resolve(ROOT, paths.compositionSnapshot || 'component-composition.snapshot.json')) || {};
  // The differences the team kept on purpose (kept.mjs): each contract carries its own, so an agent follows the side the
  // team chose instead of "fixing" it to the other.
  const keptAll = (await import('./kept.mjs')).readKept(ROOT);

  let CONTRACT = {};
  const contractPath = resolve(ROOT, cfg.paths?.structureContract || 'structure-contract.mjs');
  if (existsSync(contractPath)) {
    try { CONTRACT = (await import(pathToFileURL(contractPath).href)).CONTRACT || {}; } catch { /* keep going */ }
  }

  // Output: ONE local directory holding the standard triple — per-component contracts, the
  // DTCG token dictionary, and the schema (the standard per-component shape, without extra folders). Kept
  // local by default (a single .gitignore below) since it carries the DS's real values.
  // Override any path via cfg.contracts.{out,tokensOut,schemaOut}.
  const cc = cfg.contracts || {};
  // Published for a shared repository (--contracts-out): only the contracts, the schema and a README go there.
  const publishTo = opts.publishTo ? resolve(ROOT, opts.publishTo) : null;
  const outDir    = publishTo ?? (cc.out ? resolve(ROOT, cc.out) : join(ROOT, 'contracts'));
  const tokensOut = cc.tokensOut && !publishTo ? resolve(ROOT, cc.tokensOut) : join(outDir, 'tokens.json');
  const schemaOut = cc.schemaOut && !publishTo ? resolve(ROOT, cc.schemaOut) : join(outDir, 'contract.schema.json');
  // The AUTHORED layer is a SINGLE committed file at the project root (decisions only, no captured
  // values), so it is safe to share and applies in CI — unlike the local, gitignored generated views.
  const authoredPath = cc.authored ? resolve(ROOT, cc.authored) : join(ROOT, 'contract.authored.json');

  // Which components to emit. Default: EVERY component the scan found — the union of the
  // structure snapshot, the hand-authored contract, and the props snapshot. Nothing is
  // hardcoded to a project or a component. Narrow to specific names with cfg.contracts.only:
  // [names] (or the legacy cfg.contracts.pilot) when you deliberately want a subset.
  // The code's API of each component (structure-capture.mjs apiEntry: props, events, slots, Code Connect), read now so
  // every contract carries its code half, and the components only the code has get a contract of their own.
  const publish = publishTo ? true : cc.publish ?? opts.publish ?? false;
  const layout = cc.layout ?? opts.layout ?? (publishTo ? 'code' : 'name');
  const nodeIds = Object.fromEntries(Object.entries(props).filter(([, e]) => e?.nodeId).map(([n, e]) => [n, e.nodeId]));
  let apiReader = null, apiEntryOf = () => null;
  try {
    const sc = await import('./structure-capture.mjs');
    let classFor0 = null; try { classFor0 = (await loadLocator(ROOT, cfg)).classFor; } catch { /* by name */ }
    apiReader = sc.apiReaderFor(ROOT, cfg, { classFor: classFor0, nodeIds });
    const cache = new Map();
    apiEntryOf = (n) => { if (!apiReader) return null; if (!cache.has(n)) { let e = null; try { e = sc.apiEntry(ROOT, apiReader, n); } catch { /* unreadable */ } cache.set(n, e); } return cache.get(n); };
  } catch { /* no code reading: contracts from Figma alone */ }
  const figmaNames = [...new Set([...Object.keys(structure), ...Object.keys(CONTRACT), ...Object.keys(props).filter((k) => !k.startsWith('_'))])];
  const codeNames = (() => {
    if (!codeOnly && cc.codeOnlyComponents === false) return [];
    let found; try { found = codeComponents(ROOT, cfg); } catch { return []; }
    if (codeOnly) return found.map((k) => k.name);
    return codeOnlyComponents(ROOT, cfg, { found, figmaNames, fileOf: (n) => apiEntryOf(n)?.file }).map((k) => k.name);
  })();
  const allNames = [...new Set([...figmaNames, ...codeNames])];
  let targets = cc.only ?? opts.only ?? cc.pilot ?? opts.pilot ?? 'all';
  // Every component of the system, not a subset: what this run does not write is no longer a component.
  const everyComponent = targets === 'all' || (Array.isArray(targets) && targets.includes('*'));
  if (everyComponent) targets = allNames;
  if (typeof targets === 'string') targets = [targets];
  targets = targets.filter((n) => structure[n] || CONTRACT[n] || props[n] || codeNames.includes(n));
  // A component Figma gives no name (only spaces) has none to write a contract by: it is listed apart, by its node, for
  // the design team to name, and never written as " .contract.json".
  const unnamed = targets.filter((n) => !String(n).trim()).map((n) => ({ name: '', why: `no name in Figma: name it there (node ${props[n]?.nodeId ?? structure[n]?.nodeId ?? 'unknown'})` }));
  targets = targets.filter((n) => String(n).trim());

  // What this run is built from: an older run never replaces contracts built from newer inputs.
  const builtFile = join(outDir, 'built.json');
  const stamp = buildStamp(ROOT, { vars });
  const may = publishTo ? { ok: true } : mayWrite(builtFile, stamp, { ROOT, force: opts.force ?? process.argv.includes('--force'), label: slashed(relative(ROOT, outDir)) || outDir });
  if (!may.ok) return { kept: may.line, outDir, tokensOut, schemaOut, authoredPath, components: [], invalid: [], tokenCount: 0, authoredIssues: [], droppedTokens: [], tokenClashes: [], breaking: [], undefinedRefs: [], typeMismatches: [], prune: null, statusIssues: [], statusCounts: {} };

  // Load the committed AUTHORED layer. Scaffold it once if missing (empty bindings per component);
  // never rewrite it afterwards, so it stays user-owned with clean git diffs.
  let authoredDoc = readJSON(authoredPath);
  if (!authoredDoc) {
    authoredDoc = {
      _note: 'Hand-authored contract layer (rms-design-system-engine): the team\'s decisions, shared. With a decisions store (ds-config.json → stores.decisions) it is sent there when a decision is recorded, and every run reads it back and joins it with this copy, so an answer given on one computer is never lost on another; without one, commit this file. It holds decisions only (Figma->code bindings, semantics, notes), never captured DS values, so it is safe to share and applies in CI. The generated contracts/ + tokens.json are local, gitignored views built from this + the Figma snapshots. Resolve a prop rename or slot by adding, under a component: "bindings": { "<figmaProp>": { "attribute": "codeName" } }  or  { "slot": "slotName" }. Optional agent guidance per component: "whenNotToUse" (string), "useInstead" (string or list), "neverCombineWith" (list of component names). Optional decision status: "status" (current | deprecated | experimental), "supersededBy" (the component that won), "since", "rationale" (the why). Optional, at the top: "construction": { "<rule id>": true | false }, the answer of the team to a question of the construction grammar (contracts/construction.json).',
      components: Object.fromEntries(allNames.map((n) => [n, { bindings: {} }])),
    };
    if (!publishTo) try { writeFileSync(authoredPath, JSON.stringify(authoredDoc, null, 2) + '\n'); } catch { /* best-effort */ }
  }
  // Every slip in the team's file is said, never read as nothing: a key it has no place for, a value of the wrong kind, a
  // name the system does not have (a component, a Figma property or option of it, a purpose, a behaviour).
  const figmaProps = Object.fromEntries(Object.entries(props).filter(([n, e]) => !n.startsWith('_') && e?.properties)
    .map(([n, e]) => [n, Object.fromEntries(Object.entries(e.properties).map(([k, d]) => [k, Array.isArray(d?.variantOptions) ? d.variantOptions : []]))]));
  const authoredIssues = lintAuthored(authoredDoc, { components: allNames, figmaProps, purposes: PURPOSE_WORDS, behaviours: BEHAVIOUR_IDS });

  // Keep the generated DS data LOCAL by default — the token file and contracts carry
  // real, project-specific token values (proprietary). Drop a .gitignore in each output
  // dir so they are never pushed by accident. Opt out with cfg.contracts.gitignore=false.
  if (cc.gitignore !== false && !publishTo) {
    for (const d of new Set([outDir, dirname(tokensOut)])) {
      ensureDir(d);
      try { writeFileSync(join(d, '.gitignore'), '# rms-design-system-engine generated DS data — kept local, do not commit.\n*\n'); } catch { /* best-effort */ }
    }
  }

  // 1) DTCG token dictionary (diff the structural shape vs the previous emit).
  const prevTokens = publishTo ? null : readJSON(tokensOut);
  const allowedToAgents = allowedText(ROOT);
  const { tokens: tokensRead, dropped: droppedTokens, clashes: tokenClashes, pairs: tokenPairList } = buildTokens(vars, cfg.figma?.modes);
  const tokens = handedOn(tokensRead, { allow: allowedToAgents });
  if (!publishTo) { ensureDir(dirname(tokensOut)); writeFileSync(tokensOut, JSON.stringify(tokens, null, 2) + '\n'); }
  // The same tokens where a team's own pipeline reads them, when it asks (contracts.styleDictionaryOut,
  // contracts.tokensStudioOut). Written from the dictionary above and nothing else, so there is one model and three
  // views of it, and a team on either pipeline drops the engine's output in rather than converting it by hand.
  const otherPipelines = [];
  let tokensWithOtherModes = 0;
  if (!publishTo) {
    const te = await import('./token-exports.mjs');
    tokensWithOtherModes = te.withOtherModes(tokens);
    for (const [key, name, make] of [['styleDictionaryOut', 'style-dictionary.tokens.json', te.styleDictionary], ['tokensStudioOut', 'tokens-studio.json', te.tokensStudio]]) {
      if (!cc[key]) continue;
      const file = resolve(ROOT, cc[key] === true ? join(dirname(tokensOut), name) : cc[key]);
      ensureDir(dirname(file));
      writeFileSync(file, JSON.stringify(make(tokens), null, 2) + '\n');
      otherPipelines.push([key === 'styleDictionaryOut' ? 'styleDictionaryFile' : 'tokensStudioFile', slashed(relative(ROOT, file))]);
    }
  }
  const tokenChanges = prevTokens ? diffTokens(flattenTokens(prevTokens), flattenTokens(tokens)) : [];   // first run has no baseline
  const tokenMap = flattenTokens(tokens);   // name -> { deprecated, type }

  // 2) Schema.
  ensureDir(dirname(schemaOut));
  writeFileSync(schemaOut, JSON.stringify(CONTRACT_SCHEMA, null, 2) + '\n');

  // Where each component lives: the products' files that use it, what it sits inside and holds, the Figma screens
  // that draw it. Read from the same files the catalog's real examples come from, and written into each contract.
  let code = null, selectorFor = null, classFor = null, files = [], lives = {}, builtFrom = {}, filesRead = null;
  try { code = await (await import('./code-capture.mjs')).readFreshSnapshot(ROOT, cfg); } catch { /* optional */ }
  try { const loc = await loadLocator(ROOT, cfg); selectorFor = loc.selectorFor; classFor = loc.classFor; } catch { /* optional */ }
  // From the code alone: each component's class and props as its own file declares them, where no capture says them.
  if (codeOnly) {
    try {
      const { textComponentApi } = await import('./component-source.mjs');
      const own = Object.fromEntries(codeComponents(ROOT, cfg).map((k) => [k.name, k]));
      code = { ...(code ?? {}), api: { ...(code?.api ?? {}) } };
      for (const [n, k] of Object.entries(own)) if (!code.api[n]) { try {
        // With what its type or what it draws adds from another file, as its contract has it.
        const text = textComponentApi(k.file, readFileSync(resolve(ROOT, k.file), 'utf8')), all = apiEntryOf(n);
        code.api[n] = all?.group || all?.partOf ? all : { file: k.file, ...text, ...(all?.propList ? { props: { ...all.props, ...text.props }, propList: all.propList } : {}) };
      } catch { /* unreadable */ } }
      const sel0 = selectorFor, cls0 = classFor;
      selectorFor = (n) => (own[n] ? (own[n].cls ? '.' + own[n].cls : null) : sel0 ? sel0(n) : null);
      classFor = (n) => (own[n] ? (own[n].cls ? '.' + own[n].cls : null) : cls0 ? cls0(n) : null);
    } catch { /* optional */ }
  }
  // Each component's code API read from its own file where no fresh capture holds it (the capture is older than the
  // code, or was never made): the props an agent may pass are the code's, so they are never left to a guess.
  if (cfg.frameworkComponents !== false) {
    try {
      const { apiReaderFor, apiEntry } = await import('./structure-capture.mjs');
      const reader = apiReaderFor(ROOT, cfg, { classFor: classFor ?? undefined });
      code = { ...(code ?? {}), api: { ...(code?.api ?? {}) } };
      for (const n of targets.filter((x) => structure[x] || props[x])) if (!code.api[n]?.file) { try { const a = apiEntry(ROOT, reader, n); if (a.file) code.api[n] = a; } catch { /* unreadable */ } }
    } catch { /* optional */ }
  }
  try {
    const { productFiles, usageMap } = await import('./usage-map.mjs');
    // A package that holds the system's own component files is the system's, never a product named by its folder.
    const definedIn = Object.fromEntries(targets.map((n) => [n, apiEntryOf(n)?.file]).filter(([, f]) => f));
    files = productFiles(ROOT, cfg, { systemFiles: targets.map((n) => apiEntryOf(n)?.file).filter(Boolean), definedIn });
    builtFrom = await (async () => {
      const { builtFromAll } = await import('./built-from.mjs');
      const kept = (await import('./component-parts.mjs')).readParts(ROOT, (await import('./names.mjs')).OUT_DIR, { readFileSync, join })?.uses ?? {};
      const found = cfg.frameworkComponents === false ? [] : codeComponents(ROOT, cfg);
      const own = new Map((codeOnly ? found : codeOnlyComponents(ROOT, cfg, { found, figmaNames, fileOf: (n) => apiEntryOf(n)?.file })).map((k) => [k.name, k.file]));
      return builtFromAll(ROOT, cfg, { figma: composition, stories: true, components: allNames.map((n) => ({ name: n, file: cfg.frameworkComponents === false ? null : (codeNames.includes(n) ? own.get(n) : null) ?? apiEntryOf(n)?.file ?? null, cls: classFor?.(n) ?? null, kept: kept[n] })) });
    })().catch((e) => Object.fromEntries(allNames.map((n) => [n, { uses: [], unread: `the reading stopped: ${e.message}` }])));
    const screens = readJSON(resolve(ROOT, paths.snapshotScreenComponents || 'figma-screen-components.snapshot.json')) || {};
    const { slotDefaults, templatesOf } = await import('./component-links.mjs');
    const templates = templatesOf((await import('./template-composition.mjs')).templatesSnapshot(ROOT, cfg)?.templates ?? {});
    lives = usageMap(targets, { files, classFor, composition, codeNesting: code?.nesting ?? {}, screens, definedIn, builtFrom, slots: slotDefaults(props, allNames), templates, inFigma: figmaNames, accepted: cfg.knownCompositionExceptions ?? [], groups: targets.map((n) => apiEntryOf(n)?.group).filter(Boolean) });
    const fr = await import('./files-read.mjs');
    filesRead = fr.readingData(fr.readingOf(files));
  } catch { /* best-effort */ }

  // 3) Per-component contracts + validate + change/reference detection.
  ensureDir(outDir);
  const emitted = [];
  const restyleAll = [];   // [[name, openness]], for the run's summary and the count kept over time
  const invalid = [];
  const built = [];
  const breaking = [...tokenChanges];
  const undefinedRefs = [];
  const typeMismatches = [];
  const componentNames = new Set(allNames);   // real DS components, to filter composesWith
  // Each component by its name and by its tag, so a line that names what replaces a retired one is read either way.
  const knownNames = [...componentNames].flatMap((n) => [[n, n], ...[apiEntryOf(n)?.tag].filter(Boolean).map((t) => [t, n])]);
  // The intent layer's page for each component, when ds-config.json names one (intent-layer.mjs).
  // Without the passages written to steer an agent (planted-text.mjs): no contract, index or catalog hands one on.
  const heldBack = [], handed = (v) => handedOn(v, { allow: allowedToAgents, held: heldBack });
  const IL = handed(readIntentLayer(ROOT, cfg));
  const intentPages = IL ? matchComponents(targets, IL.entities, codeFilesOf(ROOT, cfg)) : new Map();
  // What the system contradicts on each page (intent-truth.mjs): those lines are not written into a contract.
  const wrongOf = checkedLayer(ROOT, cfg, IL);
  const stateBindings = readJSON(resolve(ROOT, paths.stateBindings || 'component-state-bindings.json')) || {};
  const stateTokensFile = readJSON(resolve(ROOT, paths.stateTokens || 'component-state-tokens.json'))?._components || {};
  // Laid out by the code, one contract per code file: when several Figma components are drawn of one file (two states
  // drawn as two components), the contract is the one with Figma properties (else the first), and names the others.
  const placeOf = new Map(targets.map((n) => [n, contractFileFor(n, apiEntryOf(n)?.file ?? null, { layout, paths: cc.paths ?? null })]));
  const sharing = new Map();
  for (const n of targets) { const f = placeOf.get(n); if (f) sharing.set(f, [...(sharing.get(f) ?? []), n]); }
  const lead = new Map([...sharing].map(([f, ns]) => [f, ns.find((n) => Object.keys(props[n]?.properties ?? {}).length) ?? ns[0]]));
  const skipped = [...unnamed];
  // Every decision the team made, wherever it was made (decisions.mjs): what each component was decided against.
  let decided = null, ruledOutLines = () => [];
  // The parts the last control center build found (component-parts.mjs), when it ran.
  const partsFound = (await import('./component-parts.mjs')).readParts(ROOT, (await import('./names.mjs')).OUT_DIR, { readFileSync, join });
  try { const dm = await import('./decisions.mjs'); decided = dm.gatherDecisions(ROOT); ruledOutLines = dm.ruledOutLines; } catch { /* none */ }
  // A reason that stopped being true is said beside the decision it held up (decision-check.mjs).
  if (decided) try { const dk = await import('./decision-check.mjs'); dk.markDecisions(dk.checkDecisions(ROOT, cfg, { view: decided })); } catch { /* the system's facts are not readable yet */ }
  // Published, each contract names the last commit that changed its file: a mirror's history is fetched once for all.
  if (publish && mirrorState(ROOT)) { try { ensureHistory(ROOT, { paths: [...new Set(targets.map((n) => apiEntryOf(n)?.file).filter(Boolean))].map((path) => ({ path })) }); } catch { /* the commits stay unknown */ } }
  let invented = null;   // readInvented, once, with the first component
  let ruleCtx = null;    // readRuleContext, once, with the first page that has rules
  let decisionsNow = null;   // the answers people gave to open questions, read once
  const a11yFacts = readA11yFacts(ROOT);   // what the control center's last build measured in a browser, per component
  // What the team wrote into its Storybook by hand, read from the Storybook it built (storybook-docs.mjs), kept on that build.
  const sbDocs = await storybookDocs(ROOT, cfg, { offline: !!opts.offline }).catch(() => null);
  const storybookDiffers = [], storybookRead = [];
  // The Figma capture's layers, each component's named parts read from them (part-pairing.mjs).
  let skeletonAll = null; try { skeletonAll = readJSON(resolve(ROOT, (await import('./figma-capture.mjs')).componentFiles(cfg).skeleton)); } catch { /* no capture of the layers */ }
  for (const name of targets) {
    const api = apiEntryOf(name);
    const relFile = placeOf.get(name);
    // Laid out by the code, a component with no code file has no place: it is listed, never written somewhere invented.
    if (!relFile) { skipped.push({ name, why: 'no code file' }); continue; }
    if (lead.get(relFile) !== name) { skipped.push({ name, why: `drawn of the same code file as ${lead.get(relFile)}` }); continue; }
    const file = join(outDir, relFile);
    const prev = readJSON(file);                                              // previous emit (for the diff)
    let text = ''; try { if (api?.file) text = readFileSync(resolve(ROOT, api.file), 'utf8'); } catch { /* unreadable */ }
    const codePart = apiReader ? { noFigma: codeOnly, api, text, fileAbs: api?.file ? resolve(ROOT, api.file) : null, aliases: cfg.componentPropAliases?.[name] ?? null, stateBindings: stateBindings[name] ?? null, componentTokens: stateTokensFile[name]?.tokens ?? null, publish, idPrefix: cc.idPrefix, schemaRef: relative(dirname(file), schemaOut).split(/[\\/]+/).join('/').replace(/^(?!\.)/, './'), figmaFile: cfg.figmaFileKey || undefined, commit: publish ? lastCommitOf(ROOT, api?.file) : null, storybook: storybookPart(docsFor(name, sbDocs, api?.file ?? null), { codeProps: api?.props ?? null, figmaProps: props[name]?.properties ?? null }) } : null;
    if (codePart?.storybook) storybookRead.push(name);
    if (codePart?.storybook?.differs?.length) storybookDiffers.push({ component: name, differs: codePart.storybook.differs });
    // Each named part paired with what its own file puts on it: the class its name is, its layer's node id, or the
    // component it is (part-pairing.mjs), with the text style Figma sets it in.
    const facts = skeletonAll?.[name] ? partFacts(skeletonAll[name]) : { styles: {} };
    const paired = text ? Object.fromEntries(Object.entries(pairedHow(layerNames(skeletonAll?.[name]), text, { ...facts, classFor })).map(([n, x]) => [n, { ...x, ...(facts.styles[n] ? { textStyle: facts.styles[n] } : {}) }])) : {};
    let contract = buildContract(name, { contract: CONTRACT, structure, props, authored: authoredDoc.components?.[name], composition, componentNames, vars, paired, intentPage: intentPages.has(name) ? componentIntent(intentPages.get(name), IL._source, wrongOf(intentPages.get(name))) : null, code: codePart, knownNames });
    // With no code to read (a system built from Figma), what each variant paints with is still Figma's own, captured
    // beside it (component-state-bindings.json): read the same way the code half reads it, so a contract made from Figma
    // alone carries its colours too (and the views made from it, WordPress's among them).
    if (!codePart && !contract.tokens) { const tk = stateTokens(stateBindings[name] ?? null, props[name]?.properties, stateTokensFile[name]?.tokens ?? null); if (tk) contract.tokens = tk; }
    // Each of its page's rules with what holds it: a check, a guard that could, or a person (rule-checks.mjs).
    if (contract.intent?.rules?.length) contract.intent.rules = markedRules(contract.intent.rules, name, ruleCtx ??= readRuleContext(ROOT, cfg), { entity: intentPages.get(name) });
    // What agents here wrote for it instead of its own names, each with the right one (invented.mjs).
    // The option pairs it never takes: a hole in its variant grid a whole pair explains, and the pairs the team wrote.
    {
      const axes = Object.entries(props[name]?.properties ?? {}).filter(([, d]) => d?.type === 'VARIANT').map(([k, d]) => [stripFigmaId(k), d.variantOptions ?? []]);
      const drawn = skeletonAll?.[name]?.variants?.length ? skeletonAll[name].variants.map(([vn]) => vn) : Object.keys(structure[name]?.variants ?? {});
      // What the code, its stories and its written page say too: a props type or a guard that keeps two apart, a control
      // its stories show only without the other, a line of its page that rules the pair out.
      const codeNames = Object.keys(api?.props ?? {});
      const fromCode = text && codeNames.length ? mergePairs(typePairs(text, codeNames), guardPairs(text, codeNames)) : [];
      const fromStories = storyPairs(docsFor(name, sbDocs, api?.file ?? null), api?.props ?? null);
      const pageLines = contract.intent ? [contract.intent.whenNotToUse, contract.intent.mistakes, contract.intent.rules].flat().filter(Boolean) : [];
      const fromPage = pageLines.length ? guidelinePairs(pageLines, { ...Object.fromEntries(axes.map(([k, o]) => [k, { options: o }])), ...(api?.props ?? {}) }) : [];
      const pairs = mergePairs(authoredPairs(authoredDoc.components?.[name]), fromPage, fromCode, fromStories, figmaPairs(axes, drawn));
      if (pairs.length) contract.neverTogether = pairs; else delete contract.neverTogether;
      // How it sits beside other components, each rule a person approved (side-by-side.mjs).
      const sits = placementsOf(name, guardsOf(authoredDoc));
      if (sits.length) contract.placement = sits; else delete contract.placement;
      // What the team says to write in place of options a release took away (release-uses.mjs).
      const answers = replacementsOf(authoredDoc.components?.[name]);
      if (answers.length) contract.replacements = answers; else delete contract.replacements;
    }
    const wrote = inventedFor(invented ??= readInvented(ROOT), name);
    if (wrote.length) contract.invented = wrote;
    const keptHere = keptAll.filter((d) => d.component === name);
    if (keptHere.length) contract.kept = keptHere.map((d) => ({ check: d.check, what: d.what, ...(d.truth ? { truth: d.truth } : {}), reason: d.reason, ...(d.at ? { at: String(d.at).slice(0, 10) } : {}) }));
    // For each part, which option changes which of its values in Figma (option-parts.mjs), each part with the class the
    // code draws it with where the two are paired, so the browser can hold the code's against it.
    const grid = optionParts(skeletonAll?.[name], props[name]?.properties);
    if (grid?.cells.length) {
      const notDrawn = grid.options.filter((o) => !o.variant).map(({ axis, option }) => ({ axis, option }));
      contract.optionParts = { rest: grid.rest, parts: grid.parts.map((p) => ({ ...p, ...(paired[p.name]?.selector ? { selector: paired[p.name].selector } : {}) })), cells: grid.cells, ...(notDrawn.length ? { notDrawn } : {}) };
    } else delete contract.optionParts;
    // What a screen reader is given (contract-a11y.mjs): measured by the control center's last build, else read from its markup.
    const acc = withA11yFacts(contract.accessibility, { code: text ? markupFacts(text, { props: Object.keys(api?.props ?? {}), file: api?.file ?? null }) : null, measured: a11yFacts?.components?.[name] ?? null, at: a11yFacts?.at, figmaRole: roleWord(props[name]?.annotations) });
    if (acc) contract.accessibility = acc; else delete contract.accessibility;
    // What its role raises that nothing written about it answers, given to agents as questions to ask, never to guess;
    // and what a person answered, as their decision (open-questions.mjs).
    {
      const role = contract.accessibility?.role?.value ?? null;
      const q = role ? openQuestions(name, role, writtenOf(contract), decisionsNow ??= readQuestionDecisions(ROOT)) : null;
      if (q?.open.length) contract.openQuestions = q.open.map(({ key, ask }) => ({ key, ask })); else delete contract.openQuestions;
      if (q?.decided.length) contract.decided = q.decided.map(({ key, ask, answer, by, at }) => ({ key, ask, answer, ...(by ? { by } : {}), ...(at ? { at: String(at).slice(0, 10) } : {}) })); else delete contract.decided;
    }
    // What it leaves its builders to decide alone (contract-silence.mjs), and how far a caller can restyle it
    // (restyle-openness.mjs): both read from what the contract and its code say, never asked of anyone.
    {
      const left = silences(contract, { api: api?.props ?? null });
      if (left.length) contract.leftOpen = left; else delete contract.leftOpen;
      const open = api?.props ? openness(api.props, { text, kept: authoredDoc.components?.[name]?.freeInputs }) : null;
      if (open && (open.free.length || open.closed.length)) { contract.restyle = open; restyleAll.push([name, open]); } else delete contract.restyle;
    }
    // From the code alone, no description is a placeholder saying it came from Figma.
    if ((codeOnly || !(props[name] || structure[name])) && isPlaceholderDescription(contract.description)) contract.description = '';
    if (lives[name] && !publish) contract.livesIn = lives[name];
    // What the team decided against for it, and why (decisions.mjs). Local only: published into the intent layer, the
    // layer already holds these words.
    if (!publish && decided) { const against = ruledOutLines(decided, name); if (against.length) contract.decidedAgainst = against; }
    // A part: placed only inside its root; a root: its parts, each with what its page says of it (component-parts.mjs).
    if (partsFound?.partOf?.[name]) contract.partOf = partsFound.partOf[name].root;
    const myParts = Object.entries(partsFound?.partOf ?? {}).filter(([, p]) => p.root === name);
    if (myParts.length) contract.parts = myParts.map(([p, x]) => ({ name: p, docs: x.docs ?? [] }));
    // Made of named parts, or one of them: read from the code itself, with no build needed (part-groups.mjs).
    if (api?.group) { const { head, elements, ...g } = api.group; contract.group = { ...g, parts: g.parts.map(({ local, element, ...p }) => p) }; }
    if (api?.partOf) { contract.partOf ??= api.partOf; contract.part = api.part; }
    const also = (sharing.get(relFile) ?? []).filter((n) => n !== name);
    if (also.length && contract.source) contract.source.figma = { ...(contract.source.figma ?? {}), alsoDrawnAs: also.map((n) => ({ name: n, nodeId: props[n]?.nodeId ?? structure[n]?.nodeId ?? null })) };
    contract = handed(contract);
    const errs = validateContract(contract);
    mkdirSync(dirname(file), { recursive: true });   // a component named with a slash (table/row) gets its folder
    writeFileSync(file, JSON.stringify(contract, null, 2) + '\n');
    emitted.push(name);
    built.push({ name, contract });
    if (errs.length) invalid.push({ name, errs });
    // Each break in the code's own words, and the ones only the code's half shows (release-uses.mjs): what a product's
    // uses are held against, one by one.
    {
      const found = [...diffContract(prev, contract, name).map((c) => (c.detail ? { ...c, detail: changeDetail(c.detail, prev, contract) } : c)), ...codeBreaks(prev, contract, name)];
      if (found.some((c) => c.detail)) {
        const { propRenames } = await import('./renames.mjs'), { slimOf } = await import('./contract-changes.mjs');
        breaking.push(...renamedBreaks(found, propRenames({ contracts: { [name]: slimOf(prev) } }, { contracts: { [name]: slimOf(contract) } }), prev, contract));
      } else breaking.push(...found);
    }
    for (const { ref, key } of collectRefSlots(contract)) {
      const t = tokenMap.get(ref);
      if (!t) { undefinedRefs.push(`${name}: references undefined token {${ref}}`); continue; }
      const expected = REF_KEY_TYPE[key];
      if (expected && t.type && t.type !== expected) typeMismatches.push(`${name}: {${ref}} is a ${t.type} but a ${expected} is expected (${key})`);
    }
  }

  // Each pattern and flow of the intent layer, as a contract of its own beside the components' (pattern-contract.mjs):
  // the components it uses, its rules at their level, when to use it and not. Written whenever the layer is read; a
  // pattern file an earlier run wrote for a page the layer no longer has is taken out (only the engine's own).
  const patternsWritten = [];
  let patternMade = [];   // [{ rel, contract }], read again by the DSDS view
  if (IL) {
    const { patternContracts, PATTERN_SUFFIX } = await import('./pattern-contract.mjs');
    // A rule of the page the team holds as a placement says so, in the words the checks hold.
    const held = guardsOf(authoredDoc).filter((g) => g.kind === 'placement'), patternCtx = held.length ? (ruleCtx ?? readRuleContext(ROOT, cfg)) : null;
    const heldAs = patternCtx ? (text) => { const g = placementOf(text, null, patternCtx)?.guard, had = g && held.find((x) => samePlacement(x, g)); return had ? placementSaid(had) : null; } : undefined;
    const pc = patternContracts(IL.entities, [...new Set([...allNames, ...emitted])], { heldAs });
    patternMade = pc;
    for (const { rel, contract } of pc) { const f = join(outDir, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(contract, null, 2) + '\n'); patternsWritten.push(rel); }
    for (const sub of ['patterns', 'flows']) {
      let names; try { names = readdirSync(join(outDir, sub)); } catch { continue; }
      for (const n of names) { const rel = `${sub}/${n}`; if (!n.endsWith(PATTERN_SUFFIX) || patternsWritten.includes(rel)) continue; const old = readJSON(join(outDir, rel)); if (old?.['x-design-system-engine']) try { unlinkSync(join(outDir, rel)); } catch { /* already gone */ } }
    }
  }

  // Blast radius: attach how many components depend on each changed token/component.
  const usage = usageCounts(built);
  for (const c of breaking) {
    const n = c.ref != null ? usage.tokens.get(c.ref) : (c.component != null ? usage.components.get(c.component) : undefined);
    if (n) c.consumers = n;
  }

  // Published: the contracts the code no longer has are removed, a README says what is there, and nothing local is written.
  if (publishTo) {
    const written = new Set(emitted.map((n) => resolve(outDir, placeOf.get(n))));
    const removed = contractFilesIn(outDir).filter((f) => !written.has(f));
    for (const f of removed) { try { unlinkSync(f); } catch { /* already gone */ } }
    // The folders those leave empty go too (never the published folder itself).
    for (const f of removed) for (let d = dirname(f); d.startsWith(outDir + sep) && d !== outDir; d = dirname(d)) { try { if (readdirSync(d).length) break; rmdirSync(d); } catch { break; } }
    // The specs view goes with them (specs/), so a team that reads its components in that format reads the shared ones.
    const specs = await writeSpecs(built, outDir, placeOf, cfg);
    const specsOut = specs?.dir ?? null, specsBehindNow = specs?.drift ?? [];
    writeFileSync(join(outDir, 'README.md'), publishedReadme(built, skipped, { schema: slashed(relative(outDir, schemaOut)), figmaFile: cfg.figmaFileKey || null, undefinedRefs, specs: !!specsOut }));
    return { outDir, schemaOut, specsOut, specsBehind: specsBehindNow, components: emitted, patterns: patternsWritten, skipped, removed: removed.map((f) => slashed(relative(outDir, f))), invalid, breaking, undefinedRefs, typeMismatches, authoredIssues, droppedTokens, tokenClashes, tokenCount: 0 };
  }

  // A contract an older run wrote for a component with no name (" .contract.json") is taken out: it names nothing.
  for (const f of contractFilesIn(outDir)) if (!f.slice(f.lastIndexOf(sep) + 1).replace(/\.contract\.json$/, '').trim()) { try { unlinkSync(f); } catch { /* already gone */ } }
  // So is every contract the engine wrote on an earlier run for a component this run did not write (gone from Figma and
  // the code, renamed, or now laid out elsewhere): left there, it is read as a component the system still has, and one
  // written before the format had a name (format 1) is read as a contract with none. Only on a run of every component,
  // and only the engine's own files (they carry x-design-system-engine): a contract written by hand stays.
  const removed = [];
  if (everyComponent) {
    const written = new Set(emitted.map((n) => resolve(outDir, placeOf.get(n))));
    for (const f of contractFilesIn(outDir)) {
      if (written.has(f)) continue;
      const old = readJSON(f);
      if (!old || typeof old !== 'object' || !old['x-design-system-engine']) continue;
      try { unlinkSync(f); removed.push(slashed(relative(outDir, f))); } catch { /* already gone */ }
    }
  }

  // 4) AI index (llms.txt) — a machine-readable summary for agents, local beside the contracts.
  // The component catalog for UI generators (ui-catalog.mjs): from the contracts, plus the code
  // snapshot's prop names and nesting when it still matches the code.
  let catalog = null;
  try {
    // A real use of each component from the code: the products' code first, then the system's own pages.
    const examples = {};
    try {
      const { realExample } = await import('./ui-catalog.mjs');
      // Each candidate line held to the system, as a page's example is (example-system.mjs): none is shown rather than
      // one written off it. Unread, a line is taken as before.
      let check = null;
      try {
        const es = await import('./example-system.mjs');
        const { truth, facts } = es.usageTruth(es.exampleTruth(ROOT, cfg), code?.api ?? {});
        check = (line) => es.usageProblems(line, truth, facts);
      } catch { /* taken unchecked */ }
      for (const { name } of built) {
        const held = apiEntryOf(name)?.partOf ? apiEntryOf(name).tag : null;
        // One made of parts is shown put together, as the team's own example has it.
        const ex = apiEntryOf(name)?.group?.example ?? realExample(held?.includes('.') ? held : name, classFor ? classFor(name) : null, files, { check });
        if (ex) examples[name] = ex;
      }
    } catch { /* optional */ }
    // The names agents invented here, so the catalog rejects them by name rather than only by meaning.
    catalog = buildCatalog(built, { code, selectorFor, examples, invented: readInvented(ROOT), builtFrom });
    for (const [name, e] of Object.entries(catalog.components ?? {})) if (lives[name]) e.livesIn = lives[name];
    // How many of each product's files those counts were read from, and why the rest were not (files-read.mjs).
    if (filesRead) catalog.filesRead = filesRead;
    // An option typed as any text gives the values its code answers to, so an agent never guesses one (open-options.mjs).
    if (cfg.openOptions !== false) try {
      for (const f of await (await import('./open-options.mjs')).openOptionsOf(ROOT, cfg, { counted: false })) {
        const p = Object.entries(catalog.components?.[f.component]?.props ?? {}).find(([n, x]) => (x.codeName ?? n) === f.prop)?.[1];
        if (p?.type === 'text') p.answersTo = f.values;
      }
    } catch { /* the code could not be read */ }
    catalog = handed(catalog);
    writeFileSync(join(outDir, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
  } catch { /* best-effort */ }
  // The same catalog as A2UI's, for the version the team declared (a2ui-catalog.mjs). Nothing declared, none written.
  let a2uiOut = null, a2uiSaid = null;
  if (catalog) {
    try {
      const ac = await import('./a2ui-catalog.mjs');
      const v = ac.a2uiVersion(cfg, cfg.name || 'design-system');
      if (v?.error) a2uiSaid = v.error;
      else if (v) {
        a2uiOut = join(outDir, 'a2ui-catalog.json');
        writeFileSync(a2uiOut, JSON.stringify(ac.a2uiCatalog(catalog, { version: v.version, catalogId: v.catalogId, title: cfg.name || 'Design system' }), null, 2) + '\n');
        const unfit = ac.unfitNames(catalog);
        a2uiSaid = `A2UI ${ac.A2UI_VERSIONS[v.version]}, catalogId ${v.catalogId}${v.declaredId ? '' : ' (ds-config.json "a2ui.catalogId" names your own)'}${unfit.length ? ` · left out, since A2UI names are identifiers: ${unfit.slice(0, 5).join(', ')}${unfit.length > 5 ? ` and ${unfit.length - 5} more` : ''}` : ''}`;
      }
    } catch { /* best-effort */ }
  }
  const llmsOut = cc.llmsOut ? resolve(ROOT, cc.llmsOut) : join(outDir, 'llms.txt');
  let guidance = []; try { const ac = await import('./annotation-categories.mjs'); guidance = handed(ac.fileGuidance(ac.loadCategories(ROOT, cfg), cfg)); } catch { /* no categories captured */ }
  let codeTokens = 0;
  try {
    const at = join(dirname(llmsOut), 'tokens.md');
    const vars = countLeaves(tokens) ? [] : await (await import('./control-center-data.mjs')).codeTokensOf(cfg, [cfg.paths?.themeCSS ?? 'src/theme.css'].flat(), (f) => { try { return readFileSync(resolve(ROOT, f), 'utf8'); } catch { return ''; } });
    codeTokens = vars.length;
    if (vars.length) writeFileSync(at, (await import('./control-center-machine.mjs')).tokensPage({ title: cfg.title ?? cfg.name, allVars: vars }, { from: "the system's own code" }));
    else if (existsSync(at) && /Written by rms-design-system-engine/.test(readFileSync(at, 'utf8').slice(0, 400))) unlinkSync(at);
  } catch { /* the index says what it has */ }
  try { writeFileSync(llmsOut, buildLlms(built, tokens, countLeaves(tokens), catalog, { codeTokens, guidance, primitives: primitiveGuideLines(cfg), authority: authorityLines(cfg, ROOT), intentLayer: IL ? { source: IL._source?.url ?? 'intent layer', pages: layerPages(IL) } : null, destructive: IL ? destructiveKinds(IL.entities ?? []) : [], pairs: tokenPairList, from: codeOnly ? 'the code alone (no Figma file)' : 'Figma + code', partOf: { ...Object.fromEntries(built.filter((b) => b.contract.part && built.some((o) => o.name === b.contract.partOf)).map((b) => [b.name, { root: b.contract.partOf, docs: [] }])), ...(partsFound?.partOf ?? {}) }, decidedAgainst: decided ? decided.all.filter((d) => d.ruledOut.length && d.kind !== 'debt' && d.kind !== 'checked').map((d) => `- ${d.page ?? d.component ?? 'The system'}: ${d.ruledOut.join(', ')}${d.why ? `, because ${d.why.replace(/^\w/, (c) => c.toLowerCase()).replace(/\.$/, '')}` : ''}.`) : [] }) + '\n'); } catch { /* best-effort */ }

  let dsdsOut = null, dsdsCounts = null;

  // And in the open component specs format (contract-spec.mjs): one spec a component, under specs/, with an index that
  // links each one to its contract, its code file and its Figma component. Rewritten whole each build, like dsds/.
  const specsWritten = await writeSpecs(built, outDir, placeOf, cfg);
  const specsOut = specsWritten?.dir ?? null, specsBehindNow = specsWritten?.drift ?? [];

  // And as a WordPress theme's files (wordpress-theme.mjs, contract-wordpress.mjs): the tokens as theme.json's presets, the
  // components styled with them where WordPress keeps each (its elements and its blocks), every other mode and look a style
  // variation, only what theme.json can say. Rewritten whole each build, like dsds/ and specs/; with the theme's folder
  // (wordpress.theme), the patch for it.
  let wordpress;
  try { wordpress = await (await import('./wordpress-theme.mjs')).writeWordpress(ROOT, cfg, { theme: opts.wordpressTheme ?? null, apply: opts.wordpressApply === true, dir: join(outDir, 'wordpress'), built, contractTokens: tokens }); }
  catch (e) { wordpress = { error: e.message }; }

  // How the system builds a component in Figma (construction-grammar.mjs): each rule most of its components follow,
  // with who does not, and the questions the team answers in the authored contract (construction). Rewritten each build.
  let constructionOut = null;
  try {
    const { grammarOf } = await import('./construction-grammar.mjs');
    const values = readJSON(join(ROOT, 'component-values.snapshot.json')) || {};
    const varsSnap = readJSON(resolve(ROOT, paths.snapshotVars || 'figma-vars.snapshot.json')), varNames = varsSnap?.variableScopes ?? {}, figmaTokens = varsSnap?.figmaTokens ?? null;
    const skeleton = readJSON(resolve(ROOT, (await import('./figma-capture.mjs')).componentFiles(cfg).skeleton)) || {};
    const g = grammarOf({ props, structure, values, varNames, skeleton, tokens: figmaTokens, brokenAliases: varsSnap?.brokenAliases ?? null, textStyles: varsSnap, examples: readJSON(resolve(ROOT, paths.snapshotExamples || join(dirname(paths.snapshotVars || 'figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))), tiers: cfg.tiers ?? null }, { answers: authoredDoc.construction ?? {} });
    // And in the code (code-grammar.mjs): the same reading of the system's own component files, beside it.
    let code = null;
    try { code = await (await import('./code-grammar.mjs')).codeGrammarFor(ROOT, cfg, { figmaProps: props, textStyles: varsSnap?.typography ?? null, answers: authoredDoc.construction ?? {} }); } catch { /* no component files to read */ }
    if (g.figma.rules.length || code?.code.rules.length) {
      constructionOut = join(outDir, 'construction.json');
      const both = { ...g, ...(code?.code.rules.length ? { code: code.code } : {}), questions: [...g.questions, ...(code?.questions ?? [])] };
      // A rule every component followed in the last build stays held: breaking it now fails, as a decided rule does.
      // Read where it is: the file on disk, else the version the repository last committed (held-rules.mjs).
      (await import('./construction-grammar.mjs')).holdRules(both, (await import('./held-rules.mjs')).readHeld(ROOT, constructionOut).doc, { at: stamp.at });
      writeFileSync(constructionOut, JSON.stringify({ _built: stamp, _note: 'How this system builds a component in Figma and in the code, mined from its own components (rms-design-system-engine). Each line is a rule (every component follows it), to fix (most do, or the team decided it) or to decide (rms-design-system-engine --construction <rule id> yes|no).', ...both }, null, 2) + '\n');
    }
  } catch { /* best-effort */ }

  // The whole system in DSDS (contract-dsds.mjs), for a team that documents its system in that format: an index, a file
  // a component, its tokens and themes (pointing at tokens.json, never copying a value), the intent layer's patterns,
  // flows and foundations, and the construction rules as shared rules, under dsds/. Written in the DSDS version the
  // intent layer declares when the engine has been tried against it, else in the pinned one, said. Rewritten whole each
  // build, so nothing outlives what it describes, and each entry keeps the uuid the last build gave it.
  try {
    const { dsdsDocuments, dsdsVersionFor, uuidsFrom } = await import('./contract-dsds.mjs');
    const dir = join(outDir, 'dsds');
    const readAll = (d) => { const got = []; let names; try { names = readdirSync(d, { withFileTypes: true }); } catch { return got; } for (const n of names) { const f = join(d, n.name); if (n.isDirectory()) got.push(...readAll(f)); else if (n.name.endsWith('.dsds.json')) { const doc = readJSON(f); if (doc) got.push(doc); } } return got; };
    const previous = uuidsFrom(readAll(dir));
    const { version } = dsdsVersionFor(IL?.system?.dsds);
    const relFromDsds = (f) => slashed(relative(dir, f)) || '.';
    const byFile = new Map(patternMade.map((p) => [p.contract.from, p]));
    const pages = (IL?.entities ?? []).filter((e) => ['patterns', 'flows', 'foundations'].includes(e.layer)).map((e) => { const p = byFile.get(e.file); return { entity: e, components: p?.contract.components ?? [], contract: p && patternsWritten.includes(p.rel) ? p.rel : null }; });
    const construction = constructionOut ? readJSON(constructionOut) : null;
    const docs = dsdsDocuments(built.map((b) => ({ ...b, file: placeOf.get(b.name) })), { system: cfg.name || 'Design system', framework: cfg.framework || null, version, tokens, tokensHref: relFromDsds(tokensOut), modes: cfg.figma?.modes ?? [], pages, construction, sourceRoot: relFromDsds(ROOT), previous });
    for (const sub of ['components', 'patterns', 'flows', 'foundations']) try { rmSync(join(dir, sub), { recursive: true, force: true }); } catch { /* none yet */ }
    try { rmSync(join(dir, 'tokens.dsds.json'), { force: true }); } catch { /* none yet */ }
    for (const { rel, doc } of docs) { ensureDir(dirname(join(dir, rel))); writeFileSync(join(dir, rel), JSON.stringify(doc, null, 2) + '\n'); }
    dsdsOut = dir;
    const kinds = docs.flatMap((d) => d.doc.entries ?? []).reduce((acc, e) => { acc[e.kind] = (acc[e.kind] || 0) + 1; return acc; }, {});
    dsdsCounts = { version, tokens: kinds.token ?? 0, themes: kinds.theme ?? 0, pages: kinds.entry ?? 0, shared: (docs[0]?.doc.shared ?? []).reduce((n, x) => n + (x.sections?.[0]?.items?.length ?? 0), 0) };
  } catch { /* best-effort */ }

  // Figma prop types: the component properties as TypeScript, for a compile-time prop check.
  let propTypesOut = null;
  try {
    const { propTypesDts } = await import('./figma-props.mjs');
    const dts = propTypesDts(props, { cfg, authored: authoredDoc.components ?? {} });
    if (/export interface/.test(dts)) {
      propTypesOut = cc.propTypesOut ? resolve(ROOT, cc.propTypesOut) : join(outDir, 'figma-props.d.ts');
      ensureDir(dirname(propTypesOut));
      writeFileSync(propTypesOut, dts);
    }
  } catch { /* best-effort */ }

  // Prune candidates: a lean-library advisory over what we just built. Surfaced, never enforced.
  // A pair the team keeps apart on purpose (kept-apart.mjs) is never offered as one: the token budget leaves it out.
  const apart = await (async () => { try { const [{ apartPairs }, { readKept }] = await Promise.all([import('./kept-apart.mjs'), import('./kept.mjs')]); return apartPairs({ vars: vars ?? {}, decisions: readKept(ROOT) }); } catch { return null; } })();
  const prune = pruneCandidates({ built, usage, tokensDict: tokens, vars, apart });

  // Decision status cross-checks: guidance that still points at a deprecated component, a
  // replacement that does not exist or is itself deprecated, a deprecation with no what/why.
  const statusIssues = statusFindings(built);
  const statusCounts = built.reduce((acc, b) => { const st = b.contract.status?.state; if (st) acc[st] = (acc[st] || 0) + 1; return acc; }, {});

  try { ensureDir(outDir); writeFileSync(builtFile, JSON.stringify({ _built: stamp }, null, 2) + '\n'); } catch { /* best-effort */ }
  // How open the library is to restyling, kept one point a day so the count is seen moving (restyle-openness.mjs).
  if (restyleAll.length && !publish) {
    const seriesFile = resolve(ROOT, OUT_DIR, 'restyle-openness.json');
    const restyleSeries = opennessSeries(readJSON(seriesFile), restyleAll);
    try { ensureDir(dirname(seriesFile)); writeFileSync(seriesFile, JSON.stringify({ $description: 'How open each component is to restyling, one point a day: free inputs (a class, a style, a value as text, every other prop passed on) and closed ones (named options, on or off).', ...restyleSeries }, null, 2) + '\n'); } catch { /* best-effort */ }
  }
  // Where a file generated from the code and the code itself disagree, over the components written now.
  const { generatedLines } = await import('./component-api.mjs');
  const generated = generatedLines(emitted.map((n) => ({ component: n, differs: apiEntryOf(n)?.generatedDiffers })));
  return { stamp, tokensOut, schemaOut, outDir, otherPipelines, tokensWithOtherModes, patterns: patternsWritten, authoredPath, llmsOut, dsdsOut, dsdsCounts, specsOut, specsBehind: specsBehindNow, wordpress, constructionOut, propTypesOut, catalogOut: catalog ? join(outDir, 'catalog.json') : null, a2uiOut, a2uiSaid, tokenCount: countLeaves(tokens), components: emitted, skipped, removed, invalid, authoredIssues, breaking, undefinedRefs, typeMismatches, droppedTokens, tokenClashes, prune, statusIssues, statusCounts, storybookDiffers, generated, storybookRead, storybookFrom: sbDocs ? 'Storybook' : null, restyle: restyleAll, leftOpen: built.filter((b) => b.contract.leftOpen?.length).map((b) => [b.name, b.contract.leftOpen]) };
}
