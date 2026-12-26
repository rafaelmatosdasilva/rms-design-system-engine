// contract-silence.mjs - the decisions a contract leaves to whoever builds from it.
//
// A contract is finished when two people who build from it, each on their own, end with the same component. Wherever it
// says nothing, each of them chooses, and an agent chooses too: two builds of one component then differ, and nobody
// decided which is right. This reads a contract for those places. It never asks anyone anything: each is a fact about
// what the contract says, shown where the contract is read, so the team sees where its builders are left alone.
//
//   silences(contract, { api, written }) → [{ kind, at, said }]
//     contract: the contract as built (props, states, variants, slots, intent, openQuestions)
//     api:      the code's own props ({ [name]: { options, type, default, required, holds } }), else only the contract's
//     written:  the team's own words about it (open-questions.mjs writtenOf), else read from the contract
//
//   no-default       a prop that takes one of several options and says none is the default
//   open-value       a prop the code types as any text or number, with no set of values, that is not content
//   state-unlisted   a state a component of its role is built with, which the contract does not list
//   behaviour        what its role raises that nothing written answers (open-questions.mjs), counted here once each
//   no-limit         a slot or a text it holds with no limit said (a length, a number of lines, what happens past it)
//   option-unsaid    an option that nothing written explains: why it exists, or when to pick it
//   rule-unsaid      a rule of its written page that gives no reason and points at no decision
//
//   silenceLines(name, list) → the lines --query and llms.txt give an agent
//   silenceTotals(byComponent) → { components, silences, byKind } for the run's summary
//
// Pure: nothing is read or written here.
import { roleKey } from './behaviour-contract.mjs';

const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const yesNo = (opts) => Array.isArray(opts) && opts.length === 2 && opts.every((o) => /^(true|false)$/i.test(String(o)));
// A prop whose value is what the component shows or says, or what it calls, or where it goes: open by nature.
const CONTENT = /^(label|text|title|heading|caption|description|placeholder|children|content|value|default ?value|name|id|href|to|src|alt|aria.*|role|tab ?index|for|form|key|ref|slot|icon|image|avatar|tooltip|hint|helper ?text|error ?(message|text)?|message|subtitle|prefix|suffix|count|max|min|step|rows|cols|pattern|autocomplete|type|on[A-Z].*|data.*|test ?id)$/i;
// A free styling input is restyle-openness.mjs's concern, never a silence counted twice.
const STYLING = /^(class(name)?|classes|style|styles|sx|css|.*(class(name)?|style)s?)$/i;

// What a component of each kind of role is built with: a builder adds them whether or not the contract lists them.
const STATES = [
  { roles: /^(button|link|menuitem|tab|togglebutton|option|checkbox|radio|switch)$/, states: ['focus', 'disabled'] },
  { roles: /^(textbox|searchbox|combobox|spinbutton|slider|listbox)$/, states: ['focus', 'disabled', 'invalid'] },
  { roles: /^(checkbox|radio|switch|togglebutton|tab|option)$/, states: ['checked'] },
];
const STATE_WORDS = {
  focus: /\bfocus(ed|-visible|ed-visible)?\b/i,
  disabled: /\b(disabled?|inactive)\b/i,
  invalid: /\b(invalid|error|danger|negative)\b/i,
  checked: /\b(checked|selected|pressed|on|active|current|enable[d]?)\b/i,
};
const LIMIT = /\b(max(imum)?|at most|up to|no more than|limit\w*|truncat\w*|ellipsis|line.?clamp|clamp\w*|wrap\w*|\d+\s*(characters?|chars?|lines?|words?|items?))\b/i;
const REASON = /\b(because|so that|so the|so it|so a|to keep|to avoid|to make|since|otherwise|which|why|decided|decision|see\b|\[[^\]]+\]\([^)]+\)|https?:\/\/|#\w+)/i;

// The team's own words: what the contract says that is not a name or an option list (the description, its page, its
// notes, each prop's description).
function ownWords(c = {}) {
  const out = [];
  const add = (x) => { if (x == null) return; if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach(add); else if (typeof x === 'object') Object.values(x).forEach(add); };
  add(c.description); add(c.intent); add(c.codeGuidance); add(c.notes); add(c.usage?.notes);
  for (const p of c.props ?? []) add(p?.description);
  for (const p of c.storybook?.props ?? []) add(p?.description);
  return out.join('\n');
}

function propsOf(contract, api) {
  const out = new Map();
  for (const p of contract.props ?? []) {
    const code = p.bindings?.code ?? {};
    const name = code.prop ?? p.name;
    out.set(key(name), { name, options: p.options ?? p.bindings?.figma?.options ?? null, default: p.default ?? p.bindings?.figma?.default, type: p.type, figma: true });
  }
  for (const [name, e] of Object.entries(api ?? {})) {
    const had = out.get(key(name)) ?? {};
    out.set(key(name), { ...had, name: had.name ?? name, options: e.options ?? had.options ?? null, default: e.default !== undefined ? e.default : had.default, type: e.type ?? had.type, required: !!e.required, holds: e.holds ?? null, code: true, defaultExpression: e.defaultExpression });
  }
  return [...out.values()];
}

export function silences(contract = {}, { api = null, written = null } = {}) {
  const out = [];
  const words = written ?? ownWords(contract);
  const props = propsOf(contract, api);
  // A prop with options and no default: each builder picks the one it starts on.
  for (const p of props) {
    if (STYLING.test(p.name)) continue;
    const opts = Array.isArray(p.options) ? p.options : null;
    const noDefault = p.default === undefined || p.default === null || p.default === '';
    if (opts?.length > 1 && !yesNo(opts) && noDefault && !p.required && !p.defaultExpression) out.push({ kind: 'no-default', at: p.name, said: `${p.name} takes ${opts.slice(0, 4).join(', ')}${opts.length > 4 ? ', …' : ''} and says none is the default` });
    // Any text or number, no set, and not content: each builder picks the values it allows.
    if (p.code && !opts && (!p.holds || p.holds.kind === 'words') && /^(string|number)$/i.test(String(p.type ?? '').trim()) && !CONTENT.test(p.name)) out.push({ kind: 'open-value', at: p.name, said: `${p.name} takes any ${String(p.type).toLowerCase() === 'number' ? 'number' : 'text'}, with no set of values` });
  }
  // The states its role is built with, that it does not list.
  const role = roleKey(contract.semantics?.role ?? contract.accessibility?.role ?? contract.semantics?.element ?? contract.accessibility?.element ?? '');
  const listed = [
    ...(contract.states ?? []).map((s) => [s?.name, s?.selector, JSON.stringify(s?.when ?? {})].join(' ')),
    ...(contract.variants ?? []).map((v) => [v?.selector, JSON.stringify(v?.when ?? {})].join(' ')),
    ...props.map((p) => p.name),
  ].join('\n');
  if (role) {
    const want = [...new Set(STATES.filter((s) => s.roles.test(role)).flatMap((s) => s.states))];
    for (const s of want) if (!STATE_WORDS[s].test(listed) && !STATE_WORDS[s].test(words)) out.push({ kind: 'state-unlisted', at: s, said: `a ${role} has a ${s} state, and the contract lists none` });
  }
  // What its role raises that nothing written answers: already found, counted once.
  for (const q of contract.openQuestions ?? []) out.push({ kind: 'behaviour', at: String(q.key ?? '').split(':').pop() || null, said: String(q.ask ?? '') });
  // A slot, or a text it shows, with no limit said.
  const texts = [
    ...(contract.slots ?? []).map((s) => s?.name),
    ...(contract.codeSlots ?? []).map((s) => s?.name),
    ...props.filter((p) => /^(text|string)$/i.test(String(p.type ?? '')) && /^(label|text|title|heading|caption|description|message|helper ?text|hint)$/i.test(p.name)).map((p) => p.name),
  ].filter(Boolean);
  for (const t of [...new Set(texts)]) {
    const near = new RegExp(`\\b${String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^.\\n]{0,80}`, 'i');
    const around = near.exec(words)?.[0] ?? '';
    if (!LIMIT.test(around) && !(texts.length === 1 && LIMIT.test(words))) out.push({ kind: 'no-limit', at: t, said: `${t === 'default' ? 'its content' : t} has no limit said: how long it may be, or what happens past it` });
  }
  // An option nothing written explains.
  for (const p of props) {
    const opts = Array.isArray(p.options) ? p.options.map(String) : [];
    if (opts.length < 2 || yesNo(opts) || STYLING.test(p.name)) continue;
    const unsaid = opts.filter((o) => !new RegExp(`\\b${o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(words));
    if (unsaid.length) out.push({ kind: 'option-unsaid', at: p.name, said: `${p.name}: nothing written says when to pick ${unsaid.slice(0, 4).join(', ')}${unsaid.length > 4 ? `, and ${unsaid.length - 4} more` : ''}` });
  }
  // A rule with no reason and no decision behind it.
  for (const r of contract.intent?.rules ?? []) {
    const text = typeof r === 'string' ? r : r?.text;
    if (text && !REASON.test(text)) out.push({ kind: 'rule-unsaid', at: null, said: `"${String(text).replace(/\s+\((must|should|may)\)$/i, '')}" gives no reason and points at no decision` });
  }
  return out;
}

const KIND_WORDS = { 'no-default': 'no default', 'open-value': 'open value', 'state-unlisted': 'state not listed', behaviour: 'behaviour not said', 'no-limit': 'no limit', 'option-unsaid': 'option not explained', 'rule-unsaid': 'rule without a reason' };
export const silenceKind = (k) => KIND_WORDS[k] ?? k;

// For an agent: what it would otherwise decide alone, so it says so rather than choosing silently.
export function silenceLines(list = [], { max = 8 } = {}) {
  if (!list.length) return [];
  return [`left open (${list.length}, decide nothing silently: say which you chose): ${list.slice(0, max).map((s) => s.said).join(' · ')}${list.length > max ? ` · ${list.length - max} more` : ''}`];
}

export function silenceTotals(byComponent = []) {
  const byKind = {};
  let silencesN = 0, components = 0;
  for (const [, list] of byComponent) {
    if (!list?.length) continue;
    components++; silencesN += list.length;
    for (const s of list) byKind[s.kind] = (byKind[s.kind] ?? 0) + 1;
  }
  return { components, silences: silencesN, byKind };
}
