// new-component.mjs - a new component held against the ones the system has, before anyone signs it off.
//
// The sign-off holds what an edit or a spec adds to the system until a named person says yes (sign-off.mjs). For a new
// component, a yes given on the new file alone misses the two things that make it costly later: the system may have a
// component for the same thing already, and the new one may lack a state its kind always needs. Both are cheap to see
// before the yes and costly once products place it. So the sign-off shows, beside what was added:
//   - the system's components that overlap it, each with what it shares: the same parts (the system's components it
//     holds), the same purpose (what the markup says it is for, read as scratch-built.mjs reads it, or the words of its
//     page's purpose), most of the same options (a prop's values, by name);
//   - the states it does not have that its kind owes: the ones every component of that kind needs (a field's error, a
//     switch's on state), and the ones most of the system's own components of that kind have. Each looked for the way
//     owed-states.mjs looks for an owed state: a prop, a value, a rule or attribute its code reacts to, a Figma property.
// A component that reads as a part of another (component-parts.mjs: its name carries the root's and the root holds it)
// is said to be one, not a duplicate of it.
//
// The new component comes from the code (Vue, React, Angular, Lit and plain custom elements: componentOfCode) or from a
// Figma spec (componentOfModel); the system's from its contracts (systemOfContracts), else from the Figma capture
// (systemOfFigma). Pure but for those readers' inputs: nothing here reads or writes a file.
//
//   componentOfCode(file, text, { names }) → candidate | null: a file that defines a component with an input or a look of
//     its own (one that only places the system's components is a page built from it)
//   componentOfModel(model, { asked, names }) → candidate: a spec's component as it will be built
//   systemOfContracts(contracts) / systemOfFigma(models) → [candidate]
//   overlapsOf(candidate, system) → [{ component, by: ['parts'|'purpose'|'options'], parts, purpose, options, like?, partOf? }]
//   owedOf(candidate, system, { cfg }) → [{ state, why }]: the states its kind owes that it lacks
//   newComponentCheck(candidate, system, { cfg, like }) → { name, overlaps, owed, kind }
//   newComponentLines(check) → the lines the hold, the spec and the listing print
//
//   a candidate: { name, from: 'code'|'figma'|'contract', purpose: string, says: [purpose id], holds: [component],
//                  options: { prop: [value] }, props: { prop: { options } }, states: [name], text?, figma? }
import { PURPOSES } from './scratch-built.mjs';
import { partsOf } from './component-parts.mjs';
import { codeHas, figmaHas } from './owed-states.mjs';
import { conceptOfName } from './state-concepts.mjs';
import { textComponentApi, componentComment } from './component-source.mjs';
import { namesPlaced } from './built-from.mjs';
import { classKind } from './class-components.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';

const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pascal = (s) => String(s ?? '').replace(/(^|[-_\s.]+)([a-z0-9])/gi, (_, __, c) => c.toUpperCase());
const listed = (l) => l.join(' · ');

// The kinds the engine knows what states they owe, beside scratch-built's purposes: how a name or the markup says it,
// and what every component of the kind needs. A state of a kind is one a person would miss the day it is not there.
export const KINDS = [
  { id: 'button', kind: 'a button', names: /button$|^btn$|^button/i, says: [/<button\b/i, /\brole\s*=\s*["']button["']/i], owes: ['disabled'] },
  { id: 'field', kind: 'a field', names: /input$|field$|textarea$|text[-_ ]?area|^input/i, says: [/<input\b(?![^>]*\btype\s*=\s*["'](?:checkbox|radio|search|hidden|submit|button)["'])/i, /<textarea\b/i, /\brole\s*=\s*["']textbox["']/i], owes: ['disabled', 'error'] },
  { id: 'check', kind: 'a checkbox or a radio', names: /checkbox|radio(?!.*group)/i, says: [/<input\b[^>]*\btype\s*=\s*["'](?:checkbox|radio)["']/i, /\brole\s*=\s*["'](?:checkbox|radio)["']/i], owes: ['disabled', 'selected'] },
  { id: 'search field', owes: ['disabled'] },
  { id: 'choice from a list', owes: ['disabled', 'error'] },
  { id: 'switch', owes: ['disabled', 'selected'] },
  { id: 'tabs', owes: ['selected'] },
  { id: 'group of options', owes: ['disabled', 'selected'] },
  { id: 'menu', owes: ['disabled'] },
  { id: 'table', owes: ['empty', 'loading'] },
];
const PURPOSE_OF = new Map(PURPOSES.map((p) => [p.id, p]));
const kindWords = (id) => KINDS.find((k) => k.id === id)?.kind ?? PURPOSE_OF.get(id)?.purpose ?? id;

// What a name says a component is for: each purpose whose component names match it (a part's name, TableCell, says
// nothing: it is a piece of a table, not one).
const PIECE = /cell|row|head|header|footer|item|panel|trigger|content|option|label|icon$/i;
function saysByName(name) {
  const n = String(name ?? '');
  const out = [];
  for (const p of [...KINDS.filter((k) => k.names), ...PURPOSES]) if (p.names.test(n) && !PIECE.test(n.replace(p.names, ''))) out.push(p.id);
  return [...new Set(out)];
}
// What markup says an element is for: the roles and native elements a browser reads (scratch-built.mjs's own reading).
function saysByMarkup(text) {
  const t = String(text ?? '');
  if (!t) return [];
  const out = [];
  for (const p of [...KINDS.filter((k) => k.says), ...PURPOSES]) if (p.says.some((re) => re.test(t))) out.push(p.id);
  return [...new Set(out)];
}

// ── The new component ──

// Its own root: the first raw HTML element its template draws (in a Vue template, an Angular or Lit template, the markup
// a React component returns). A component it holds (<Button>, <acme-icon>) is never its root, and neither is what it
// holds further in: a banner with a close button is not a button.
const NOT_ROOT = /^(template|script|style|slot|svelte|ng-container|ng-template)$/;
export function rootTagOf(text) {
  const t = String(text ?? '').replace(/<!--[\s\S]*?-->/g, ' ');
  const from = Math.max(0, [/<template\b[^>]*>/, /\bhtml`/, /\btemplate\s*:\s*[`'"]/, /\breturn\s*\(?\s*</].map((re) => re.exec(t)).filter(Boolean).map((m) => m.index + m[0].length - (m[0].endsWith('<') ? 1 : 0)).sort((a, b) => a - b)[0] ?? 0);
  for (const m of t.slice(from).matchAll(/<([a-z][a-z0-9]*)\b(?![-:.\w])[^>]*>/g)) if (!NOT_ROOT.test(m[1])) return m[0];
  return '';
}

// Whether a file defines a component, in one of the four frameworks: a Vue single-file component (its template), an
// Angular @Component, a Lit element or a plain custom element (a class with a template), a React function or class that
// returns markup and is exported under a capitalised name.
export function definesComponent(file, text) {
  const f = String(file ?? ''), t = String(text ?? '');
  if (/\.d\.[jt]sx?$|\.config\.[cm]?[jt]s$/i.test(f) || isTestFile(f, { text: t }) || isStoryFile(f, { text: t })) return false;
  if (/\.vue$/i.test(f)) return /<template\b/i.test(t);
  if (/\.svelte$/i.test(f)) return false;   // Svelte is parked: nothing new is built for it
  if (classKind(f, t)) return true;
  if (/\.(jsx|tsx|js|ts)$/i.test(f)) return /export\s+(?:default\s+)?(?:function\s+[A-Z]\w*|const\s+[A-Z]\w*\s*[:=])|export\s+default\s+function\b/.test(t) && /<[A-Za-z][\w.-]*[\s/>]/.test(t);
  return false;
}
// Its name: the class or function it exports, else its file's, as the system writes component names.
function nameOfCode(file, text) {
  const t = String(text ?? '');
  const m = /export\s+(?:default\s+)?(?:class|function)\s+([A-Z]\w*)/.exec(t) ?? /export\s+const\s+([A-Z]\w*)\s*[:=]/.exec(t) ?? /\bclass\s+([A-Z]\w*)\s+extends\s+(?:LitElement|HTMLElement)/.exec(t);
  const base = String(file ?? '').split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/\.component$/i, '');
  const name = (m?.[1] ?? pascal(base)).replace(/Component$/, '');
  return name || pascal(base);
}

// A component file read as a candidate. names: the system's component names, for the parts it holds.
// A file that only places the system's components, with no input and no look of its own, is a page or a screen built
// from the system, not a component added to it.
const OWN_STYLE = /<style\b|\bstyles\s*[:=]|\bstyleUrls?\s*:|static\s+(?:get\s+)?styles\b|\bcss`|import\s+[^;]*\.(?:css|scss|sass|less)['"]|\bclassName\s*=/;
export function componentOfCode(file, text, { names = [] } = {}) {
  if (!definesComponent(file, text)) return null;
  let api;
  try { api = textComponentApi(String(file), String(text)); } catch { api = null; }
  const props = {};
  for (const [p, d] of Object.entries(api?.props ?? {})) props[p] = { options: Array.isArray(d?.options) ? d.options.map(String) : [] };
  if (!Object.keys(props).length && !OWN_STYLE.test(String(text))) return null;
  const name = nameOfCode(file, text);
  const holds = namesPlaced(String(file), String(text), names.filter((n) => squash(n) !== squash(name)));
  let purpose = '';
  try { purpose = componentComment(String(file), String(text)) || api?.description || ''; } catch { /* none said */ }
  return { name, from: 'code', file: String(file), purpose, says: [...new Set([...saysByName(name), ...saysByMarkup(rootTagOf(text))])], holds, props,
    options: optionsOf(props), states: [], text: String(text) };
}

// A spec's component, as the model will be once built (figma-ops.mjs modelOf / predict). asked: what the person asked.
export function componentOfModel(model, { asked = '', names = [] } = {}) {
  const props = {}, figma = {};
  for (const a of model?.axes ?? []) { const opts = (a.options ?? []).map((o) => String(o.name ?? o)); props[a.name] = { options: opts }; figma[a.name] = { type: 'VARIANT', variantOptions: opts }; }
  for (const p of model?.properties ?? []) { props[p.name] ??= { options: [] }; figma[p.name] = { type: p.kind }; }
  const known = new Set(names);
  const holds = [...new Set(Object.values(model?.layers ?? {}).map((l) => l.of).filter((n) => n && n !== model?.name && (!known.size || known.has(n))))];
  const purpose = [asked, model?.description].filter(Boolean).join(' ');
  return { name: model?.name ?? null, from: 'figma', purpose, says: [...new Set([...saysByName(model?.name), ...saysByName(purpose)])], holds, props, options: optionsOf(props), states: [], figma };
}

const optionsOf = (props) => Object.fromEntries(Object.entries(props).filter(([, d]) => (d.options ?? []).length > 1).map(([p, d]) => [p, d.options.map(String)]));

// ── The system's components ──

// From its contracts: name, page purpose (the intent layer's, else its description), the components it holds, its
// props and their options (Figma's and the code's), its states.
export function systemOfContracts(contracts = []) {
  return contracts.filter((c) => c?.name).map((c) => {
    const props = {};
    for (const p of [...(c.props ?? []), ...(c.codeOnly ?? [])]) {
      const n = p?.bindings?.code?.attribute && typeof p.bindings.code.attribute === 'string' ? p.bindings.code.attribute : p?.name;
      if (!n) continue;
      const opts = [p.options, p.code?.options, p.values].find((x) => Array.isArray(x) && x.length) ?? [];
      props[n] = { options: opts.map((o) => String(o?.name ?? o?.value ?? o)) };
    }
    const purpose = [c.intent?.purpose, c.intent?.whenToUse].flat().filter((x) => typeof x === 'string').join(' ') || (c.descriptionFrom && c.descriptionFrom !== 'placeholder' ? String(c.description ?? '') : '');
    const role = c.accessibility?.role?.value ?? c.semantics?.aria?.role ?? null;
    return { name: c.name, from: 'contract', purpose, says: [...new Set([...saysByName(c.name), ...(role ? saysByMarkup(`<x role="${role}">`) : [])])],
      holds: [...new Set([...(c.livesIn?.holds ?? []), ...(c.relationships?.composesWith ?? [])])], props, options: optionsOf(props), states: (c.states ?? []).map((s) => s?.name ?? s).filter(Boolean),
      owedStates: c.intent?.owedStates ?? null };
  });
}
// From the Figma capture alone (a system with no contracts yet): each component as modelOf reads it.
export const systemOfFigma = (models = []) => models.filter(Boolean).map((m) => ({ ...componentOfModel(m, { asked: '' }), from: 'figma' }));

// ── What overlaps ──

const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'when', 'what', 'which', 'used', 'uses', 'show', 'shows', 'shown', 'component', 'components', 'system', 'element', 'elements', 'user', 'users', 'page', 'pages', 'other', 'than', 'them', 'they', 'their', 'there', 'where', 'some', 'each', 'more', 'most', 'only', 'also', 'like', 'such', 'about', 'should', 'must', 'will', 'can', 'not', 'are', 'its', 'has', 'have', 'one']);
const contentWords = (s) => new Set((String(s ?? '').toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []).map((w) => w.replace(/(ies)$/, 'y').replace(/(?<!s)s$/, '')).filter((w) => w.length > 3 && !STOP.has(w)));

// The same parts: two or more of the system's components held by both, or the one it holds held by the other as well.
function sameParts(a, b) {
  const shared = a.holds.filter((h) => b.holds.includes(h));
  if (!shared.length) return null;
  const whole = new Set([...a.holds, ...b.holds]).size;
  return shared.length >= 2 || shared.length === whole ? shared : null;
}
// The same purpose: what both are for (a dialog, a switch), else the words their pages give it.
function samePurpose(a, b) {
  const id = a.says.find((x) => b.says.includes(x));
  if (id) return { said: kindWords(id), id };
  const wa = contentWords(a.purpose), wb = contentWords(b.purpose);
  if (wa.size < 2 || wb.size < 2) return null;
  const shared = [...wa].filter((w) => wb.has(w));
  return shared.length >= 3 || (shared.length >= 2 && shared.length / Math.min(wa.size, wb.size) >= 0.5) ? { said: `its page's words: ${listed(shared.slice(0, 4))}`, words: shared } : null;
}
// Most of the same options: more than half of the new one's options (prop=value) are the other's too, by the prop's
// name, at least two of them.
function sameOptions(a, b) {
  const mine = Object.entries(a.options).flatMap(([p, vs]) => vs.map((v) => [p, v]));
  if (mine.length < 2) return null;
  const theirs = new Map(Object.entries(b.options).map(([p, vs]) => [squash(p), new Set(vs.map(squash))]));
  const shared = mine.filter(([p, v]) => theirs.get(squash(p))?.has(squash(v)));
  return shared.length >= 2 && shared.length * 2 > mine.length ? { shared: shared.map(([p, v]) => `${p}=${v}`), of: mine.length } : null;
}

export function overlapsOf(candidate, system = [], { like = null } = {}) {
  if (!candidate?.name) return [];
  const others = system.filter((s) => s?.name && squash(s.name) !== squash(candidate.name));
  // A part of a root the system has (component-parts.mjs) is that root's piece, not a second copy of it.
  const uses = Object.fromEntries([...others.map((s) => [s.name, s.holds]), [candidate.name, candidate.holds]]);
  const parts = partsOf({ names: [...others.map((s) => s.name), candidate.name], uses }).partOf;
  const root = parts[candidate.name]?.root ?? null;
  const out = [];
  for (const s of others) {
    if (s.name === root) continue;
    const p = sameParts(candidate, s), why = samePurpose(candidate, s), o = sameOptions(candidate, s);
    const by = [p && 'parts', why && 'purpose', o && 'options'].filter(Boolean);
    if (!by.length) continue;
    out.push({ component: s.name, by, ...(p ? { parts: p } : {}), ...(why ? { purpose: why.said } : {}), ...(o ? { options: o } : {}), ...(like && s.name === like ? { like: true } : {}) });
  }
  return out.sort((x, y) => y.by.length - x.by.length || (y.parts?.length ?? 0) - (x.parts?.length ?? 0) || (y.options?.shared.length ?? 0) - (x.options?.shared.length ?? 0) || x.component.localeCompare(y.component)).slice(0, 6)
    .concat(root ? [{ component: root, by: [], partOf: true }] : []);
}

// ── What its kind owes ──

// The kind of a component: the first purpose its name or markup says that the engine knows the states of.
const kindOf = (c) => c.says.find((id) => KINDS.some((k) => k.id === id)) ?? null;
// Whether a component has a state: the way owed-states.mjs reads each side.
function hasState(c, state, cfg) {
  if (c.from === 'figma' && c.figma) return figmaHas(state, c.figma, cfg).has;
  return codeHas(state, { props: c.props, text: c.text ?? '', states: (c.states ?? []).map((n) => ({ name: n, from: 'code' })) }).has;
}

export function owedOf(candidate, system = [], { cfg = {} } = {}) {
  const kind = kindOf(candidate);
  if (!kind) return [];
  const owes = new Map((KINDS.find((k) => k.id === kind)?.owes ?? []).map((s) => [s, `every ${kindWords(kind).replace(/^an? /, '')} needs one`]));
  // What most of the system's own components of the same kind have, two of them at least.
  const same = system.filter((s) => s?.name && squash(s.name) !== squash(candidate.name) && s.says.includes(kind));
  if (same.length >= 2) {
    const named = new Map();
    for (const s of same) for (const n of new Set([...(s.states ?? []), ...Object.keys(s.props ?? {}), ...Object.values(s.options ?? {}).flat()].map((x) => conceptOfName(x)).filter(Boolean))) named.set(n, (named.get(n) ?? 0) + 1);
    for (const [state, n] of named) if (n * 2 > same.length && !owes.has(state) && !['hover', 'active', 'focus'].includes(state)) owes.set(state, `${n} of the system's ${same.length} ${kindWords(kind).replace(/^an? /, '')} components have one`);
  }
  const out = [];
  for (const [state, why] of owes) if (!hasState(candidate, state, cfg)) out.push({ state, why });
  return out;
}

export function newComponentCheck(candidate, system = [], { cfg = {}, like = null } = {}) {
  if (!candidate?.name) return null;
  return { name: candidate.name, kind: kindOf(candidate), overlaps: overlapsOf(candidate, system, { like }), owed: owedOf(candidate, system, { cfg }) };
}

const a = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
// What the person reads before they say yes: what overlaps it, and what its kind owes that it lacks. [] when neither.
export function newComponentLines(check) {
  if (!check) return [];
  const out = [];
  const over = check.overlaps.filter((o) => !o.partOf), part = check.overlaps.find((o) => o.partOf);
  if (part) out.push(`${check.name} reads as a part of ${part.component} (its name carries ${part.component}'s, and ${part.component} holds it): place it only inside ${part.component}, or say it is a component of its own.`);
  if (over.length) {
    out.push(`Before the yes, the system's components that overlap ${check.name} (${over.length}): is it one of these, or one of these with a new option?`);
    for (const o of over) {
      const what = [o.parts && `the same parts (${listed(o.parts)})`, o.purpose && `the same purpose (${o.purpose})`, o.options && `most of the same options (${o.options.shared.length} of its ${o.options.of}: ${listed(o.options.shared.slice(0, 4))}${o.options.shared.length > 4 ? ` · ${o.options.shared.length - 4} more` : ''})`].filter(Boolean);
      out.push(`   • ${o.component}${o.like ? ', the one it is built like' : ''}: ${what.join(', ')}`);
    }
  }
  if (check.owed.length) {
    out.push(`States ${check.name} does not have that ${kindWords(check.kind)} owes (${check.owed.length}):`);
    for (const o of check.owed) out.push(`   • ${a(o.state)} ${o.state} state: ${o.why}`);
  }
  return out;
}
// The same in one sentence, for the guard's reason, which an agent reads before it tells the person.
export function newComponentSentence(check) {
  if (!check) return '';
  const over = check.overlaps.filter((o) => !o.partOf), part = check.overlaps.find((o) => o.partOf);
  const said = [];
  if (part) said.push(`${check.name} reads as a part of ${part.component}, which holds it`);
  if (over.length) said.push(`the system already has ${over.map((o) => `${o.component} (${o.by.map((b) => ({ parts: 'the same parts', purpose: 'the same purpose', options: 'most of the same options' }[b])).join(', ')})`).join(' · ')}`);
  if (check.owed.length) said.push(`it has no ${check.owed.map((o) => o.state).join(' · ')} state, which ${kindWords(check.kind)} owes`);
  return said.length ? `Show the person, beside it, before they say yes: ${said.join(', and ')}.` : '';
}
