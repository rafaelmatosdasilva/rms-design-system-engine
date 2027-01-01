// screen-ready.mjs - one screen in Figma, read before an agent builds from it: can it be built from, and what does its
// picture leave out.
//
// An agent handed a link to a screen starts writing at once. Where a layer has the name Figma gave it, a colour has no
// variable or a part was dropped in place by hand, it guesses; where the frame is too large, its data is cut and it goes
// on from a picture. Nothing said so first. Given the link, this answers two things:
//
//   1. Whether the screen can be built from: layers Figma named itself, copies detached from their component, values
//      with no variable or style (the hygiene the library is held to, figma-hygiene.mjs, on the screen itself), parts
//      placed by hand, and about how much of the agent's context the frame takes, with the smaller frames to read
//      instead when it is too much.
//   2. What the picture cannot say and the contracts expect: states not drawn, the keys, the empty, loading and failed
//      cases of a list, longer text. Each is a line taken from the contract, or a question for the designer. Never a
//      guess, and what could not be read is listed as not read.
//
//   readyTarget(link)                    → { fileKey, nodeId } | { error }
//   screenReadyScript(nodeId, { fit })   the read-only script, run in Figma
//   readySnapshot(saved)                 what it answered
//   answerLimit(env) · fitOf(limit)      the tokens one tool answer may hold, and the layers that come to
//   readyFindings(screen, { limit })     what to settle in Figma first: [{ kind, text, where }]
//   leftOut(screen, { contracts, cfg })  → { lines: [contract lines], asks: [questions], unread: [what was not read] }
//   readyVerdict(screen, findings)       → { level: 'yes' | 'first' | 'no', text }
//   readyLines(screen, { … })            what the command prints
//   projectContracts(root, cfg)          the project's contracts, by file
//
// Pure except the script, which only reads, and projectContracts.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hygieneOf, reliability } from './figma-hygiene.mjs';
import { withoutProse } from './figma-capture.mjs';
import { figmaFileKeyOf, figmaLink, isCommunityLink, COPY_IT } from './figma-link.mjs';
import { normalizeNodeId } from './codeconnect-check.mjs';
import { conceptOf, conceptOfName } from './state-concepts.mjs';
import { owedStates } from './owed-states.mjs';
import { behaviourSheetLines } from './behaviour-contract.mjs';
import { noteFired } from './check-fires.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const few = (list, n = 5) => `${list.slice(0, n).join(', ')}${list.length > n ? ` and ${list.length - n} more` : ''}`;

// ── How much of the agent's context a frame takes ─────────────────────────────────────────────────────────────────
// Measured on what Figma's own design read answered for real frames (1 January 2027), artwork folded into one layer:
// 19 layers gave 5,312 characters, 186 gave 68,673 and arrived whole, 251 gave 74,228 and were cut. So about 350
// characters a layer at the most, and 3 characters a token for code this dense. An estimate, and always said as one.
export const CHARS_A_LAYER = 350;
export const CHARS_A_TOKEN = 3;
// What Claude Code keeps of one tool answer unless MAX_MCP_OUTPUT_TOKENS says otherwise; the rest is cut.
export const ANSWER_TOKENS = 25000;
export const answerLimit = (env = process.env) => { const n = Number(env?.MAX_MCP_OUTPUT_TOKENS); return Number.isFinite(n) && n > 0 ? Math.floor(n) : ANSWER_TOKENS; };
export const tokensOf = (layers) => Math.round((layers * CHARS_A_LAYER) / CHARS_A_TOKEN);
export const fitOf = (limit = ANSWER_TOKENS) => Math.max(1, Math.floor((limit * CHARS_A_TOKEN) / CHARS_A_LAYER));
const about = (layers) => { const t = tokensOf(layers); return (t < 1000 ? Math.max(100, Math.round(t / 100) * 100) : Math.round(t / 1000) * 1000).toLocaleString('en-US'); };

// The file and the frame a link names. A link with no node names a whole file, which no agent builds from at once.
export function readyTarget(link) {
  const raw = String(link ?? '').trim();
  if (isCommunityLink(raw)) return { error: `That is a page of Figma's community, not a file: ${COPY_IT}.` };
  if (!/figma\.com\/(?:design|file)\//i.test(raw)) return { error: 'Give the link to one screen in Figma: select the frame, then Copy link to selection.' };
  const nodeId = normalizeNodeId(/[?&]node-id=([^&#\s]+)/i.exec(raw)?.[1] ?? null);
  if (!nodeId) return { error: 'That link names the whole file, not a screen: select the frame in Figma, then Copy link to selection.' };
  return { fileKey: figmaFileKeyOf(raw), nodeId };
}

// The read-only script. hygieneOf is the library check's own function, carried whole, so a screen and a component are
// held to one reading. An instance's insides are its component's, never the screen's. One the project has a contract for
// (KNOWN, by node or by name) is not opened; one it has none for is, for the components inside it that do have one.
const SCREEN_READY_JS = `
const ID = __ID__, FIT = __FIT__, KNOWN = new Set(__KNOWN__), BUDGET = 18500;
__HYGIENE__
const ART = /^(VECTOR|BOOLEAN_OPERATION|STAR|LINE|POLYGON|ELLIPSE)$/;
const SELF = /^(Frame|Group|Rectangle|Ellipse|Line|Arrow|Polygon|Star|Vector|Union|Subtract|Intersect|Exclude|Image|Component|Section|Slice) \\d+$/;
const kids = (n) => ('children' in n ? n.children.filter((c) => c.visible !== false) : []);
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Artwork however deep: a drawing is placed by hand because that is what a drawing is.
const art = (n) => ART.test(n.type) || (n.type !== 'INSTANCE' && kids(n).length > 0 && kids(n).every(art));
const sizes = new Map();
const size = (n) => {
  if (n.visible === false) return 0;
  if (sizes.has(n.id)) return sizes.get(n.id);
  const k = kids(n);
  const s = !k.length || k.every((c) => ART.test(c.type)) ? 1 : 1 + k.reduce((a, c) => a + size(c), 0);
  sizes.set(n.id, s);
  return s;
};
const node = await figma.getNodeByIdAsync(ID);
if (!node) return { missing: ID, file: figma.root.name };
if (node.type === 'PAGE' && node.loadAsync) await node.loadAsync();
const head = { id: node.id, name: node.name, type: node.type, file: figma.root.name, ...(figma.fileKey ? { key: figma.fileKey } : {}) };
const FRAMES = /^(FRAME|COMPONENT|COMPONENT_SET|INSTANCE|SECTION|GROUP)$/;
if (node.type === 'PAGE' || node.type === 'SECTION') return { ...head, inside: kids(node).filter((c) => FRAMES.test(c.type)).slice(0, 60).map((c) => ({ id: c.id, name: String(c.name).slice(0, 60), layers: size(c) })) };
if (!FRAMES.test(node.type)) return { ...head, layers: 1, notAFrame: true };
const layers = size(node);
// The largest frames inside that each fit one answer, from the outside in.
const parts = [];
let between = 0;
const split = (n) => {
  if (size(n) <= FIT || n.type === 'INSTANCE' || !kids(n).length) { parts.push({ id: n.id, name: String(n.name).slice(0, 60), layers: size(n) }); return; }
  for (const c of kids(n)) { if (FRAMES.test(c.type)) split(c); else between++; }
};
if (layers > FIT) split(node);
const own = [], hand = [], over = [], texts = [], pressed = [], lists = [];
const count = { own: 0, hand: 0, over: 0, texts: 0, pressed: 0 };
const note = (list, key, n, more) => { count[key]++; if (list.length < 8) list.push({ id: n.id, name: String(n.name).slice(0, 60), ...more }); };
const uses = new Map();
const mains = new Map();
const main = async (n) => {
  try { const m = await n.getMainComponentAsync(); if (!m) return null; const set = m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent : m; return { id: set.id, name: set.name }; } catch (e) { return null; }
};
let unnamed = 0;
const walk = async (n, top, inside) => {
  if (n.visible === false || (!top && n.type !== 'INSTANCE' && /^[._]/.test(n.name || ''))) return;
  if (n.type === 'INSTANCE' && !top) {
    const m = await main(n);
    if (!m) { unnamed++; return; }
    mains.set(n.id, m);
    const u = uses.get(m.id) || { id: m.id, name: m.name, n: 0, at: n.id, props: [] };
    u.n++;
    const p = Object.entries(n.componentProperties || {}).filter(([, v]) => v && (v.type === 'VARIANT' || v.type === 'BOOLEAN')).map(([k, v]) => k.split('#')[0] + '=' + v.value).join(', ');
    if (p && u.props.length < 8 && !u.props.includes(p)) u.props.push(p);
    if (inside) u.inside = true;
    uses.set(m.id, u);
    if (KNOWN.has(m.id) || KNOWN.has(key(m.name))) return;
    for (const c of kids(n)) await walk(c, false, true);
    return;
  }
  if (art(n)) return;
  if (inside) { for (const c of kids(n)) await walk(c, false, true); return; }
  if (!top && n.type !== 'TEXT' && SELF.test(n.name || '')) note(own, 'own', n);
  if (!top && Array.isArray(n.reactions) && n.reactions.length) note(pressed, 'pressed', n);
  if (n.type === 'TEXT') {
    const cut = n.textTruncation === 'ENDING' || n.textAutoResize === 'TRUNCATE';
    if (!cut && n.textAutoResize !== 'HEIGHT') note(texts, 'texts', n, { says: String(n.characters || '').slice(0, 40) });
    return;
  }
  const within = kids(n);
  const auto = n.layoutMode && n.layoutMode !== 'NONE';
  if (/^(FRAME|COMPONENT|GROUP)$/.test(n.type) && !auto && within.length > 1 && !(n.type === 'GROUP' && within.some((c) => c.isMask))) note(hand, 'hand', n, { parts: within.length });
  if (auto) for (const c of within) if (c.layoutPositioning === 'ABSOLUTE' && !art(c)) note(over, 'over', c);
  for (const c of within) await walk(c, false);
  // The same component, or a frame of the same name, three times or more side by side.
  const by = new Map();
  for (const c of within) { const m = mains.get(c.id); const k = m ? 'c ' + m.id : c.type === 'FRAME' && kids(c).length > 1 ? 'f ' + c.name : null; if (k) by.set(k, { n: (by.get(k) ? by.get(k).n : 0) + 1, of: m ? m.name : c.name, comp: !!m }); }
  for (const v of by.values()) if (v.n > 2 && lists.length < 12) lists.push({ in: String(n.name).slice(0, 60), id: n.id, ...v });
};
await walk(node, true);
// The frames beside it: another one may draw the case this one does not (empty, loading, failed).
let beside = [];
try { const p = node.parent; if (p) { if (p.type === 'PAGE' && p.loadAsync) await p.loadAsync(); beside = p.children.filter((c) => c.id !== node.id && FRAMES.test(c.type)).map((c) => ({ id: c.id, name: String(c.name).slice(0, 60) })); } } catch (e) {}
const CASE = /empty|blank|no[ -]?(result|data|item)|zero|vazi|sem |loading|skeleton|carreg|error|fail|offline|erro|falh/i;
beside = beside.filter((c) => CASE.test(c.name)).slice(0, 20);
const budget = { n: 8000 };
const h = hygieneOf(node, 'a screen', budget);
const out = { ...head, layers, width: Math.round(node.width), height: Math.round(node.height), ...(parts.length ? { parts: parts.slice(0, 40), moreParts: Math.max(0, parts.length - 40), between } : {}),
  count, own, hand, over, texts, pressed, lists, uses: [...uses.values()], ...(unnamed ? { unnamed } : {}), beside,
  hygiene: { raw: h.raw, rawCount: h.rawCount, values: h.values, variants: h.variants, noAutoLayout: h.noAutoLayout, detached: h.detached || [], ...(budget.n <= 0 ? { stopped: true } : {}) } };
// Too much for one answer: the examples go first, never a count.
const long = () => JSON.stringify(out).length > BUDGET;
if (long()) for (const u of out.uses) u.props = u.props.slice(0, 3);
if (long()) for (const k of ['own', 'hand', 'over', 'texts', 'pressed']) out[k] = out[k].slice(0, 4);
if (long()) { out.hygiene.raw = out.hygiene.raw.slice(0, 5); out.hygiene.detached = out.hygiene.detached.slice(0, 20); }
if (long()) { out.usesLeft = 0; while (long() && out.uses.length > 1) { out.uses.pop(); out.usesLeft++; } }
return out;
`;
export function screenReadyScript(nodeId, { fit = fitOf(), contracts = {} } = {}) {
  const known = Object.entries(contracts).flatMap(([n, c]) => [norm(n), normalizeNodeId(c?.figmaNodeId)]).filter(Boolean);
  return SCREEN_READY_JS.replace('__ID__', () => JSON.stringify(String(nodeId).replace('-', ':'))).replace('__FIT__', String(fit)).replace('__KNOWN__', () => JSON.stringify(known)).replace('__HYGIENE__', () => withoutProse(hygieneOf.toString()));
}

// What the script answered, as saved (the object, its text, or { result }) → the screen.
export function readySnapshot(saved) {
  let o = typeof saved === 'string' ? JSON.parse(saved) : saved;
  if (o && !o.id && !o.missing && o.result) o = typeof o.result === 'string' ? JSON.parse(o.result) : o.result;
  if (!o || (!o.missing && !(o.id && (o.inside || o.notAFrame || o.hygiene)))) throw new Error('not the answer of the screen check\'s script');
  return o;
}

// ── What to settle in Figma first ─────────────────────────────────────────────────────────────────────────────────
const named = (list, total) => few(list.map((x) => `"${x.name}"`).concat(Array(Math.max(0, total - list.length)).fill('')), 4);
export function readyFindings(s, { limit = ANSWER_TOKENS } = {}) {
  const out = [];
  if (s.missing) return out;
  const c = s.count ?? {}, h = s.hygiene ?? {};
  if (s.inside) out.push({ kind: 'too-large', text: `"${s.name}" is a ${s.type.toLowerCase()} that holds ${plural(s.inside.length, 'frame')}: Figma answers a read of it with an outline, not with its data.`, where: s.inside });
  else if (s.layers > fitOf(limit)) out.push({ kind: 'too-large', text: `The whole frame has ${s.layers} layers, about ${about(s.layers)} tokens of an agent's context, and one tool answer holds ${limit.toLocaleString('en-US')}: its data arrives cut.`, where: s.parts ?? [] });
  const detached = h.detached ?? [];
  if (detached.length) out.push({ kind: 'detached-copy', text: `${plural(detached.length, 'copy is', 'copies are')} detached from ${detached.length === 1 ? 'its component' : 'their components'} (${few(detached.map((d) => `"${String(d).split('/').pop()}"`), 4)}): an agent builds ${detached.length === 1 ? 'it' : 'each'} by hand. Put the component back.` });
  if (c.own) out.push({ kind: 'self-named-layer', text: `${plural(c.own, 'layer has', 'layers have')} the name Figma gave ${c.own === 1 ? 'it' : 'them'} (${named(s.own ?? [], c.own)}): nothing says what ${c.own === 1 ? 'it is' : 'they are'}. Name ${c.own === 1 ? 'it' : 'them'} for what ${c.own === 1 ? 'it holds' : 'they hold'}.`, where: s.own });
  if (h.rawCount) {
    const eg = (h.raw ?? []).slice(0, 4).map((r) => `${r.field} ${r.value} on "${String(r.at).split('/').pop()}"`);
    out.push({ kind: 'loose-value', text: `${h.rawCount} of ${h.values} values have no variable or style (${few(eg.concat(Array(Math.max(0, h.rawCount - eg.length)).fill('')), 4)}): an agent copies the number. Bind each to the system's.` });
  }
  if (c.hand || c.over) {
    const bits = [c.hand && `${plural(c.hand, 'frame has', 'frames have')} no auto layout (${named(s.hand ?? [], c.hand)})`, c.over && `${plural(c.over, 'layer is', 'layers are')} placed over ${c.over === 1 ? 'its' : 'their'} auto layout (${named(s.over ?? [], c.over)})`].filter(Boolean);
    out.push({ kind: 'placed-by-hand', text: `${bits.join(', and ')}: how the parts sit, stretch and wrap is not said.`, where: [...(s.hand ?? []), ...(s.over ?? [])] });
  }
  return noteFired('screen-ready.mjs', out);
}

// ── What the picture leaves out ───────────────────────────────────────────────────────────────────────────────────
export function projectContracts(root, cfg = {}) {
  const dir = resolve(root, cfg.contracts?.out ?? 'contracts'), out = {};
  let files = []; try { files = readdirSync(dir).filter((f) => f.endsWith('.contract.json')).sort(); } catch { return out; }
  for (const f of files) { try { out[f.slice(0, -'.contract.json'.length)] = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { /* listed as not read where the screen uses it */ } }
  return out;
}
// The contract of a component on the screen: by its node in Figma, else by its name (a library's copy has an id of its own).
export function contractOf(use, contracts) {
  const all = Object.entries(contracts ?? {});
  return all.find(([, c]) => c.figmaNodeId && normalizeNodeId(c.figmaNodeId) === normalizeNodeId(use.id)) ?? all.find(([n]) => norm(n) === norm(use.name)) ?? null;
}
const DOES = { hover: 'hover', active: 'pressed', focus: 'focus', disabled: 'disabled', error: 'error', selected: 'selected', readonly: 'read-only', loading: 'loading', success: 'success' };
// A control or an ornament repeats as part of the design, never as a list of somebody's data.
const NOT_A_LIST = /button|tab|icon|radio|check|chip|divider|separator|nav|menu|step|star|dot|avatar|option|toggle|switch|segment|link|breadcrumb/i;
const CASES = [
  ['empty', /empty|blank|no[ -]?(result|data|item)|zero|vazi|sem /i, 'there is nothing in it yet'],
  ['loading', /loading|skeleton|carreg/i, 'it is loading'],
  ['failed', /error|fail|offline|erro|falh/i, 'it could not load'],
];
export function leftOut(s, { contracts = {}, cfg = {} } = {}) {
  const lines = [], asks = [], unread = [];
  if (!s.hygiene) return { lines, asks, unread };
  const without = [], silent = [], repeated = new Set();
  for (const u of s.uses ?? []) {
    const hit = contractOf(u, contracts);
    if (!hit) { without.push(u.name); continue; }
    const [name, c] = hit;
    // States: those the contract has and the screen does not draw, then those its page owes and neither side has.
    const drawn = new Set(u.props.map((p) => conceptOf(p, cfg)).filter(Boolean));
    const has = new Map();
    for (const st of c.states ?? []) { const k = conceptOf(st.name, cfg) ?? (/=/.test(String(st.name)) ? null : conceptOfName(st.name)); if (k && !has.has(k)) has.set(k, st.selector ?? null); }
    const not = [...has.keys()].filter((k) => !drawn.has(k));
    if (not.length) lines.push({ component: name, text: `${name}: also build ${not.map((k) => `${DOES[k] ?? k}${has.get(k) ? ` (${has.get(k)})` : ''}`).join(', ')}, which this screen does not draw.` });
    const props = Object.fromEntries((c.props ?? []).map((p) => [p.name, { options: p.options }]));
    const owed = owedStates(c.intent?.owedStates ?? [], { code: { props, states: (c.states ?? []).map((x) => ({ name: x.name })) }, cfg }).filter((r) => !r.code.has && !(r.concept && has.has(r.concept)));
    for (const r of owed) asks.push({ about: name, text: `${name}: its page names a state, "${r.state}", that its contract does not have. What does it look like?` });
    // Keys: what its contract states, else what its role owes, else a question when it can be pressed.
    const a = c.accessibility ?? {}, role = a.role?.value ?? null, keys = [a.keyboard?.value ?? []].flat();
    const sheet = keys.length ? [] : behaviourSheetLines(role);
    if (keys.length) lines.push({ component: name, text: `${name}: from the keyboard, ${keys.join(', ')}.` });
    else if (sheet.length) lines.push({ component: name, text: `${name}: as a ${role}, ${sheet.join(', ')}.` });
    else if ([...has.keys()].some((k) => /^(hover|active|focus|disabled)$/.test(k))) asks.push({ about: name, text: `${name}: which keys work it, and where does the focus go after? Its contract does not say.` });
    else if (!role) silent.push(name);
  }
  if (without.length) unread.push(`${few(without, 8)}: no contract in this project, so nothing here says ${without.length === 1 ? 'its' : 'their'} states, keys or values.`);
  if (silent.length) unread.push(`${few(silent, 8)}: ${silent.length === 1 ? 'its contract says' : 'their contracts say'} neither a role nor keys, so whether ${silent.length === 1 ? 'it' : 'each'} can be pressed is not known.`);
  if (s.usesLeft) unread.push(`${plural(s.usesLeft, 'component')} more on the screen did not fit in the answer.`);
  if (s.unnamed) unread.push(`${plural(s.unnamed, 'instance')} whose component Figma could not open.`);
  if (s.hygiene.stopped) unread.push('The deepest layers of this screen: it has too many to read at once, so there may be more loose values than said.');
  for (const l of s.lists ?? []) {
    if (NOT_A_LIST.test(l.of) || repeated.has(`${l.in} ${l.of}`)) continue;
    repeated.add(`${l.in} ${l.of}`);
    const cases = CASES.map(([w, re, when]) => ({ w, when, at: (s.beside ?? []).find((b) => re.test(b.name)) }));
    const missing = cases.filter((x) => !x.at), found = cases.filter((x) => x.at);
    for (const x of found) lines.push({ component: null, text: `"${l.in}" when ${x.when}: see the frame "${x.at.name}" (${x.at.id}).` });
    if (missing.length) asks.push({ about: l.in, text: `"${l.in}" repeats ${l.of} ${l.n} times. If that is a list of data, what shows when ${missing.map((x) => x.when).join(', when ').replace(/, when ([^,]*)$/, ' and when $1')}?` });
  }
  const c = s.count ?? {};
  if (c.texts) asks.push({ about: 'text', text: `${plural(c.texts, 'text does', 'texts do')} not say what happens to longer words (${few((s.texts ?? []).map((t) => `"${t.says || t.name}"`).concat(Array(Math.max(0, c.texts - (s.texts ?? []).length)).fill('')), 4)}). ${c.texts === 1 ? 'Does it' : 'Do they'} wrap, get cut, or push what is beside ${c.texts === 1 ? 'it' : 'them'}?` });
  for (const p of (s.pressed ?? [])) asks.push({ about: p.name, text: `"${p.name}" does something when pressed in the prototype and is no component. Which component is it, and how does the keyboard reach it?` });
  if (c.pressed > (s.pressed ?? []).length) asks.push({ about: 'pressed', text: `The same for ${c.pressed - s.pressed.length} more layers pressed in the prototype.` });
  return { lines, asks, unread };
}

// Whether an agent can start: no when the frame cannot be read whole or most of it says nothing (the library's own
// measure of a file to rely on), first when something is to settle, yes when nothing is.
export function readyVerdict(s, findings = []) {
  if (s.inside) return { level: 'no', text: 'No: that is not one screen. Give the agent one of its frames.' };
  if (findings.some((f) => f.kind === 'too-large')) return { level: 'no', text: 'Not as one frame: it is too large to read whole. Give the agent the smaller frames below, one at a time.' };
  const r = reliability({ screen: { hygiene: s.hygiene } });
  if (r?.level === 'unreliable' && r.bound < 0.6) return { level: 'no', text: `Not yet: only ${Math.round(r.bound * 100)}% of its values have a variable or style, so most of what an agent writes would be copied numbers.` };
  if (findings.length) return { level: 'first', text: `Yes, once ${findings.length === 1 ? 'this is' : 'these are'} settled: what an agent would have to guess today.` };
  return { level: 'yes', text: 'Yes: every layer, value and part says what it is.' };
}

export function readyLines(s, { fileKey = null, contracts = {}, cfg = {}, limit = ANSWER_TOKENS } = {}) {
  if (s.missing) return [`❌ ${s.missing} is not in the Figma file that answered${s.file && s.file !== 'Document' ? ` ("${s.file}")` : ''}. Open the file the link is from, then run this again.`];
  if (s.notAFrame) return [`❌ "${s.name}" is one layer (${s.type.toLowerCase()}), not a screen: select the frame around it in Figma, then Copy link to selection.`];
  const findings = readyFindings(s, { limit }), v = readyVerdict(s, findings), out = [];
  const size = s.layers ? `, ${s.width} by ${s.height}, ${plural(s.layers, 'layer')}, about ${about(s.layers)} tokens to read` : '';
  out.push(`🖼  Can "${s.name}" be built from? ${v.text}`);
  out.push(`   Read in Figma${s.file && s.file !== 'Document' ? `, file "${s.file}"` : ''}${size}${size ? ' (an estimate)' : ''}.`);
  for (const f of findings) out.push(`   • ${f.text}`);
  const give = s.inside ?? (findings.some((f) => f.kind === 'too-large') ? s.parts ?? [] : []);
  if (give.length) {
    const big = (p) => p.layers > fitOf(limit);
    out.push('', 'Frames to give the agent instead, one at a time:');
    for (const p of give.slice(0, 20)) out.push(`   • "${p.name}", about ${about(p.layers)} tokens${big(p) ? (s.inside ? ' (too large too: run this on it)' : ' (one component, larger than one answer: read its contract instead)') : ''}: ${figmaLink(fileKey, p.id) ?? p.id}`);
    const more = give.length - 20 + (s.moreParts ?? 0);
    if (more > 0) out.push(`   • and ${more} more`);
    if (s.between) out.push(`   ${plural(s.between, 'loose layer sits', 'loose layers sit')} between them: the picture of the whole frame shows where.`);
  }
  if (s.inside) return out;
  const { lines, asks, unread } = leftOut(s, { contracts, cfg });
  if (lines.length) { out.push('', 'The picture does not show these, and the contracts say them:'); for (const l of lines) out.push(`   • ${l.text}`); }
  if (asks.length) { out.push('', 'Nothing says these. Ask the designer, never guess:'); for (const a of asks) out.push(`   • ${a.text}`); }
  if (unread.length) { out.push('', 'Not read:'); for (const u of unread) out.push(`   • ${u}`); }
  return out;
}
