// decision-status.mjs - per-component decision status + the *why*.
//
// The problem it kills: an agent composing from the DS finds TWO right answers and no note saying
// which one won (an old component kept beside its replacement). Status is the easy half; the *why*
// is the field an agent actually needs. So each component contract may carry:
//
//   status: { state: 'current' | 'deprecated' | 'experimental', supersededBy?, since?, rationale?, source }
//
// Where the data comes from (agnostic, never invented, zero-config = nothing emitted), first to last:
//   1. AUTHORED  - contract.authored.json → components[name]: { status, supersededBy, since, rationale }
//   2. FIGMA     - the component's description and annotations, ONLY where the DS already says it: a tag
//                  (@deprecated [why…] · @experimental · @status <state> · @use-instead <Name>, aliases
//                  @superseded-by / @supersededBy / @replaced-by · @since <x> · @why / @rationale <text>) or a line
//                  that names a stage (Status: beta, Maturity: stable)
//   3. CODE      - the comment on the component itself (component-source.mjs ownComments), never one on a prop, a
//                  method or another export: the same tags, and @beta or @alpha
//   4. STORYBOOK - its tags (deprecated, experimental, beta, alpha)
// Each field comes from the first source that says it. A retirement names what replaces it from a tag, or from a line
// that names a component the system has ("use X instead", "replaced by X", "in favour of X", "migrate to X", a linked
// {@link X} or a tag <X> among them). Nothing is imposed: a DS that writes none of it gets no status field at all.
// Every reader of a component's status reads it here, the contracts and the control center alike, so the page, its
// published text, Ask, the catalog, --query and the MCP server never tell two stories.
//
// statusFindings() then checks the decisions against each other (advisory, never fails): a pointer
// at a component that does not exist, a replacement that is itself deprecated, a deprecation with
// neither a replacement nor a reason, and - the "two right answers" case - guidance or composition
// that still sends an agent to a deprecated component.
import { isLeaving } from './not-for-new.mjs';
import { noteFired } from './check-fires.mjs';

export const STATES = ['current', 'deprecated', 'experimental'];

const TAG_RE = /@(deprecated|experimental|status|use-instead|useinstead|superseded-by|supersededby|replaced-by|since|why|rationale)\b[ \t]*:?[ \t]*([^\n@]*)/gi;

// Parse the tag convention out of a free-text description. Returns {} when no tag is present.
export function parseStatusTags(description) {
  const out = {};
  if (typeof description !== 'string' || !description.includes('@')) return out;
  for (const m of description.matchAll(TAG_RE)) {
    const tag = m[1].toLowerCase().replace(/-/g, '');
    const val = m[2].trim().replace(/[.;,]\s*$/, '');
    if (tag === 'deprecated') { out.state = 'deprecated'; if (val && !out.rationale) out.rationale = val; }
    else if (tag === 'experimental') out.state = 'experimental';
    else if (tag === 'status') { const s = val.toLowerCase().split(/\s+/)[0]; if (STATES.includes(s)) out.state = s; }
    else if (tag === 'useinstead' || tag === 'supersededby' || tag === 'replacedby') { const t = val.split(/[\s,]+/)[0]; if (t) out.supersededBy = t; }
    else if (tag === 'since') { if (val) out.since = val.split(/\s+/)[0]; }
    else if (tag === 'why' || tag === 'rationale') { if (val) out.rationale = val; }
  }
  // A replacement implies the old one is deprecated, unless the DS said otherwise ("not for new work" is the step before).
  if (out.supersededBy && !out.state && !isLeaving(description)) out.state = 'deprecated';
  return out;
}

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

// The words a team writes a stage in, and the state each is (a stage word said, never one only mentioned).
const STAGE = [['deprecated', /^(deprecated|obsolete|retired|legacy)$/i], ['experimental', /^(beta|alpha|experimental|preview|draft|wip|new)$/i], ['current', /^(current|stable|ready|released|production|done)$/i]];
const stageOf = (word) => STAGE.find(([, re]) => re.test(String(word ?? '').trim()))?.[0];
const capital = (w) => String(w).trim().toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase());
const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
// A comment's text as written, its marks taken off, a linked name ({@link Chip}) as the name.
const plainText = (t) => String(t ?? '').replace(/\{@link(?:code|plain)?\s+([^}\s|]+)[^}]*\}/g, '$1')
  .replace(/^\s*(?:\/\*\*?|<!--)|(?:\*\/|--!?>)\s*$/g, '').replace(/^[ \t]*(?:\*(?!\/)|\/\/\/?)[ \t]?/gm, '');

// The lines that say what replaces it. NAME is a component's name as a person writes it: plain, quoted, a tag (<Chip />).
const NAME = String.raw`(?:the\s+|an?\s+)?[\x60'"<]?([A-Za-z][\w-]*)(?:\s*\/?>)?[\x60'"]?`;
const REPLACED_BY = [
  String.raw`\buse\s+${NAME}(?:\s+(?:component|element))?\s+instead\b`,
  String.raw`\b(?:replaced|superseded)\s+by\s+${NAME}`,
  String.raw`\bin\s+fav(?:ou|o)r\s+of\s+${NAME}`,
  String.raw`\bin\s+fav(?:ou|o)r\s+of\s+(?:[A-Za-z][\w-]*\s+){1,3}(?=[\x60'"<])${NAME}`,   // in favour of the generic `tile`
  String.raw`\b(?:migrate|move|switch)\s+to\s+${NAME}`,
  String.raw`@deprecated\s+(?:use\s+)?${NAME}(?![\w-])(?!\s+(?:is|was|has)\b)`,   // never the one it says is retired
].map((x) => new RegExp(x, 'i'));

// The system's own name for one a line writes: its name, or its tag, class or export (Toolbar, acme-toolbar,
// AcmeToolbarComponent). known: [name] or [[alias, name]]. → name | null
function knownAs(word, known) {
  const w = squash(word), bare = w.replace(/(component|element)$/, '');
  for (const k of known) { const [alias, name] = Array.isArray(k) ? k : [k, k]; if (squash(alias) === w || squash(alias) === bare) return name; }
  return null;
}
function replacementIn(text, known) {
  if (!known.length) return null;
  for (const re of REPLACED_BY) for (const m of plainText(text).matchAll(new RegExp(re.source, 'gi'))) { const n = knownAs(m[1], known); if (n) return { name: n, said: m[0] }; }
  return null;
}

// What one source says: { state, word, supersededBy, since, rationale } (the fields it says).
function said(texts, known, { lines = false, codeTags = false } = {}) {
  const out = {};
  for (const raw of texts) {
    const text = plainText(raw);
    if (!text.trim()) continue;
    const tags = parseStatusTags(text);
    const line = lines ? /(?:^|\n)\s*(?:status|maturity|stage)\s*[:=\u2013\u2014-]\s*([A-Za-z]+)/i.exec(text)?.[1] : null;
    const extra = codeTags ? /@(beta|alpha)\b/i.exec(text)?.[1] ?? /@status\s+([A-Za-z]+)/i.exec(text)?.[1] : null;
    const word = (line && stageOf(line) ? line : null) ?? (tags.state ? /@(deprecated|experimental)\b/i.exec(text)?.[1] ?? /@status\s*[:=]?\s*([A-Za-z]+)/i.exec(text)?.[1] ?? tags.state : null) ?? (extra && stageOf(extra) ? extra : null);
    if (word && !out.state) { out.state = stageOf(word) ?? tags.state; out.word = capital(word); }
    if (tags.supersededBy && !out.supersededBy) out.supersededBy = knownAs(tags.supersededBy, known) ?? tags.supersededBy;
    if (tags.since && !out.since) out.since = tags.since;
    // A reason in the code runs on to the end of its paragraph, over as many lines as it was wrapped in.
    if (codeTags && tags.rationale) { const at = text.indexOf(tags.rationale), rest = at < 0 ? '' : text.slice(at).split(/\n[ \t]*(?:\n|@\w)/)[0].replace(/\s+/g, ' ').trim(); if (rest.length > tags.rationale.length) tags.rationale = rest; }
    if (tags.rationale && !out.rationale) out.rationale = tags.rationale;
  }
  // What replaces it, from its own words, once it says it is retired.
  if (out.state === 'deprecated' && !out.supersededBy) for (const raw of texts) { const r = replacementIn(raw, known); if (r) { out.supersededBy = r.name; break; } }
  if (out.supersededBy && !out.state) { out.state = 'deprecated'; out.word = 'Deprecated'; }
  // A why that only says what replaces it is not a why.
  if (out.rationale) { const left = out.rationale.replace(/\{@link(?:code|plain)?\s+([^}\s|]+)[^}]*\}/g, '$1'); const r = replacementIn(left, known); const rest = (r ? left.replace(r.said, '') : left).replace(/^[\s.,;:-]+|[\s.,;:-]+$/g, ''); if (rest) out.rationale = rest; else delete out.rationale; }
  return out;
}

// A component's status, read once from every source (see above). authored: its contract.authored.json entry (or its
// status as a word). figma: its description and annotations. code: the comments on the component itself, and its note.
// storybook: its tags. names: the system's components ([name] or [[alias, name]]), to tell a replacement a line names.
// → { state, supersededBy?, since?, rationale?, source, said, word? } | null: said is the source that gave its state
// (authored, figma, code or storybook), word the stage as written, only when one was said.
export function readStatus({ authored = null, figma = [], code = [], storybook = [], names = [] } = {}) {
  const a = typeof authored === 'string' ? { status: authored } : (authored || {});
  const aStatus = a.status && typeof a.status === 'object' ? a.status : null;   // tolerate { status: { state, … } }
  const aWord = str(aStatus ? aStatus.state : a.status);
  const fromA = { state: stageOf(aWord), word: stageOf(aWord) ? capital(aWord) : undefined, supersededBy: str(aStatus?.supersededBy ?? a.supersededBy), since: str(aStatus?.since ?? a.since), rationale: str(aStatus?.rationale ?? a.rationale) };
  const sb = new Set((storybook ?? []).map((t) => String(t).toLowerCase()));
  const sbWord = sb.has('deprecated') ? 'deprecated' : ['experimental', 'beta', 'alpha'].find((t) => sb.has(t));
  const sources = [
    ['authored', fromA],
    ['figma', said([].concat(figma ?? []).map((x) => (x && typeof x === 'object' ? x.label ?? x.labelMarkdown ?? '' : x)), names, { lines: true })],
    ['code', said([].concat(code ?? []), names, { lines: true, codeTags: true })],
    ['storybook', sbWord ? { state: stageOf(sbWord), word: capital(sbWord) } : {}],
  ];
  const out = {}, by = {};
  for (const [src, x] of sources) for (const k of ['state', 'supersededBy', 'since', 'rationale']) if (x[k] !== undefined && out[k] === undefined) { out[k] = x[k]; by[k] = src; if (k === 'state') out.word = x.word; }
  if (!Object.keys(by).length) return null;
  if (!out.state) { out.state = out.supersededBy ? 'deprecated' : 'current'; by.state = by.supersededBy ?? Object.values(by)[0]; }
  const word = out.word; delete out.word;
  const used = new Set(Object.values(by));
  return { ...out, source: sources.map(([src]) => src).filter((src) => used.has(src)).join('+'), said: by.state, ...(word ? { word } : {}) };
}

// The status as a contract carries it, from what the team authored and what Figma says (readStatus with those two
// alone): what reads no code still reads it as the contracts do. null = nothing said.
export function resolveStatus(authored, description) {
  const st = readStatus({ authored, figma: [description] });
  if (!st) return null;
  const { said: _said, word: _word, ...out } = st;
  return out;
}

// One human line for llms.txt / reports: "deprecated · use Foo instead · since 2.0 · why: …".
export function statusLine(status) {
  if (!status) return '';
  const bits = [status.state];
  if (status.supersededBy) bits.push(`use ${status.supersededBy} instead`);
  if (status.since) bits.push(`since ${status.since}`);
  if (status.rationale) bits.push(`why: ${String(status.rationale).replace(/\s+/g, ' ').trim()}`);
  return bits.join(' · ');
}

// Shape checks for the authored fields (surfaced beside the other contract.authored.json issues).
export function lintStatusFields(name, entry) {
  const issues = [];
  if (!entry || typeof entry !== 'object') return issues;
  if ('status' in entry) {
    const s = entry.status && typeof entry.status === 'object' ? entry.status.state : entry.status;
    if (typeof s !== 'string' || !STATES.includes(s.trim().toLowerCase()))
      issues.push(`${name}.status must be one of ${STATES.join(' | ')}`);
  }
  for (const k of ['supersededBy', 'since', 'rationale'])
    if (k in entry && typeof entry[k] !== 'string') issues.push(`${name}.${k} must be a string`);
  return issues;
}

// Cross-check every component's decision against the others. built = [{ name, contract }].
export function statusFindings(built) {
  const byName = new Map(built.map((b) => [b.name, b.contract]));
  const stateOf = (n) => byName.get(n)?.status?.state;
  const out = [];
  for (const { name, contract } of built) {
    const st = contract?.status;
    if (st) {
      const to = st.supersededBy;
      if (to === name) out.push({ kind: 'self', component: name, msg: `${name} is superseded by itself` });
      else if (to && !byName.has(to)) out.push({ kind: 'unknown-target', component: name, msg: `${name} points at "${to}", which is not a DS component` });
      else if (to && stateOf(to) === 'deprecated') {
        // Follow the chain to the component that actually won, so the fix names it.
        const seen = new Set([name]); let cur = to;
        while (stateOf(cur) === 'deprecated' && byName.get(cur)?.status?.supersededBy && !seen.has(cur)) { seen.add(cur); cur = byName.get(cur).status.supersededBy; }
        out.push({ kind: 'chain', component: name, msg: `${name} is superseded by ${to}, which is itself deprecated${cur !== to && byName.has(cur) && stateOf(cur) !== 'deprecated' ? ` (point it at ${cur})` : ''}` });
      }
      if (st.state === 'deprecated' && !st.supersededBy && !st.rationale)
        out.push({ kind: 'not-legible', component: name, msg: `${name} is deprecated with no replacement and no reason, so an agent cannot tell what won or why` });
    }
    // The "two right answers" case: live guidance that still sends an agent to a deprecated component.
    if (stateOf(name) === 'deprecated') continue;   // a deprecated parent nesting another is expected
    for (const target of (contract?.useInstead || []))
      if (stateOf(target) === 'deprecated') out.push({ kind: 'guidance-to-deprecated', component: name, msg: `${name} says use ${target} instead, but ${target} is deprecated${byName.get(target).status.supersededBy ? ` (use ${byName.get(target).status.supersededBy})` : ''}` });
    for (const child of (contract?.relationships?.composesWith || []))
      if (stateOf(child) === 'deprecated') out.push({ kind: 'composes-deprecated', component: name, msg: `${name} still composes deprecated ${child}${byName.get(child).status.supersededBy ? ` (replace with ${byName.get(child).status.supersededBy})` : ''}` });
  }
  return noteFired('decision-status.mjs', out);
}
