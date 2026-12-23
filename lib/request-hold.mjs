// request-hold.mjs - a request held against the team's rules before anything is built.
//
// The engine reads the person's request when it arrives and checks what an agent writes after each edit. A request
// that asks for what a rule rules out (a second main action on a screen, a dialog on a small screen) was therefore
// built first and refused after: the build wasted, and the person's choice turned into a correction. Here the request
// itself is read against the rules when it arrives, and where one is broken the agent stops before building and puts
// three answers to the person: keep to the rule (with the way that does), make an exception for this screen (recorded
// with their reason, as every decision is), or propose changing the rule to whoever decides for it.
//
//   requestHolds(text, { catalog, authored, layer, owners }) → [{ rule, source, page, what, way, decider }]
//     The rules the request breaks, each once. Read from what the engine already holds: the guards of the authored
//     contract (lessons.mjs), the option pairs a component never takes (never-together.mjs) and what it never contains
//     (the catalog's neverCombineWith), the rules on the intent layer's pages, read for what holds them
//     (rule-checks.mjs), and what a page or the catalog says a component is not for on a small screen. Only a rule
//     whose component the request names, and only what the request's own words ask for: precise before complete.
//   holdText(holds) → the lines the agent reads with the request
//   readHoldContext(root, cfg) → what requestHolds reads, from the files the last run wrote
//   noteHold / heldFor        the hold kept for the request, so an edit made before the person answers is held too
//
// Read in English and Portuguese alike, as rule-checks.mjs reads rules.
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { guardsOf } from './lessons.mjs';
import { holdsSaid } from './holds-where.mjs';
import { classifyRule, ruleContext, fold } from './rule-checks.mjs';
import { pairWhy } from './never-together.mjs';
import { ownerOf } from './decided-by.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const words = (n) => String(n ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// A component's name as a request writes it: OrbitCard, orbit card, orbit-card, orbitCards, <acme-orbit-card>.
export function nameRe(name) {
  const w = words(name);
  if (!w.length || w.join('').length < 3) return null;
  return new RegExp(`(?<![a-z0-9])${w.map(esc).join('[\\s_-]?')}(e?s)?(?![a-z0-9])`, 'i');
}
export const namesIn = (text, names) => names.filter((n) => nameRe(n)?.test(fold(text)));

// ── The words a request uses ────────────────────────────────────────────────────────────────────────────────────
// More than one of something: "two", "a second", "another", "an extra", "both", in English and Portuguese.
const MORE = '(two|2|three|3|second|another|extra|additional|both|multiple|several|more|dois|duas|tres|segund[oa]|outr[oa]|mais|ambos|ambas|varios|varias)';
// The main action of a screen, as people say it.
const MAIN_ACTION = '(main|primary|principa(l|is)|primari[oa]s?)\\s+(actions?|buttons?|ctas?|acc?(ao|oes)|botao|botoes)|(acc?(ao|oes)|botao|botoes)\\s+(principa(l|is)|primari[oa]s?)|calls?\\s+to\\s+action|ctas?';
// The words that may stand between: a size, a colour ("two large primary buttons"), never "to the" or "for a".
const BETWEEN = '(\\s+(?!(?:to|the|for|of|on|in|at|with|from|an?|and|or|by|ao|aos|do|da|de|no|na|para|com|o|os|um|uma)\\b)[a-z]+){0,2}?';
const MORE_MAIN = new RegExp(`\\b${MORE}\\b${BETWEEN}\\s+(${MAIN_ACTION})\\b`);
// A small screen: a phone, mobile, a narrow viewport.
const SMALL = /\b(small|narrow|compact)\s+(screens?|viewports?|widths?|devices?|breakpoints?)\b|\bmobile\b|\b(phones?|smartphones?|handsets?)\b|\b(telemove(l|is)|celular(es)?|ecras?\s+pequen[oa]s?|telas?\s+pequen[oa]s?)\b/;
const NEG = /\b(never|not|no|don'?t|do not|avoid\w*|nunca|nao|jamais|evit\w*)\b|n't\b/;
const INSTEAD_USE = /\b(?:use|prefer|usa|use-se|usar|prefir\w*)\s+(?:an?\s+|the\s+|um\s+|uma\s+|o\s+|a\s+)?`?<?([A-Za-z][\w-]*)`?(?:[^.;]{0,30}\binstead\b|[^.;]{0,30}\bem vez\b)?|\binstead,?\s+(?:use|prefer)\s+(?:an?\s+|the\s+)?`?<?([A-Za-z][\w-]*)/i;

// What a request asks for that a guard rules out: a sentence, or null.
function breaks(g, text) {
  const t = fold(text);
  const named = (n) => nameRe(n)?.test(t);
  const valueSaid = (p, v) => {
    const s = String(v);
    if (/^true$/i.test(s)) return nameRe(p)?.test(t) ?? false;   // a boolean prop is asked for by its name ("with an icon")
    if (/^false$/i.test(s)) return false;
    return norm(s).length > 1 ? new RegExp(`(?<![a-z0-9])${esc(fold(s))}(?![a-z0-9])`).test(t) : new RegExp(`${esc(fold(p))}\\s*(=|:)?\\s*["'\`]?${esc(fold(s))}(?![a-z0-9])`).test(t);
  };
  if (g.kind === 'max' && g.component && named(g.component)) {
    const vals = Object.entries(g.props ?? {});
    if (!vals.every(([p, v]) => valueSaid(p, v))) return null;
    const what = [...vals.map(([, v]) => String(v)), ...words(g.component)].map(esc).join('[\\s_-]+');
    const more = new RegExp(`\\b${MORE}\\b${BETWEEN}\\s+${what}`).test(t) || (vals.some(([, v]) => /primary|main/i.test(v)) && MORE_MAIN.test(t));
    return more ? `more than ${g.max} ${g.component}${vals.length ? ` with ${vals.map(([p, v]) => `${p}="${v}"`).join(' and ')}` : ''} on one screen` : null;
  }
  if (g.kind === 'props' && g.component && named(g.component)) {
    const vals = Object.entries(g.props ?? {});
    return vals.length > 1 && vals.every(([p, v]) => valueSaid(p, v)) ? `${g.component} with ${vals.map(([p, v]) => `${p}="${v}"`).join(' and ')}` : null;
  }
  if (g.kind === 'pairing' && g.parent && g.child && named(g.parent) && named(g.child)) {
    const P = nameRe(g.parent).source.replace(/^\(\?<!\[a-z0-9\]\)/, ''), C = nameRe(g.child).source.replace(/^\(\?<!\[a-z0-9\]\)/, '');
    const inside = new RegExp(`${C}[^.;]{0,40}?\\b(inside|within|into|in|nested in|dentro d[eoa]s?|dentro|em|no|na|num|numa)\\s+(an?\\s+|the\\s+|another\\s+|its\\s+|um\\s+|uma\\s+|o\\s+|a\\s+|outr[oa]\\s+)?${P}`);
    const holds = new RegExp(`${P}[^.;]{0,40}?\\b(containing|that (holds|contains|has)|holding|wrapping|with|com|que (tem|contem))\\s+(an?\\s+|the\\s+|another\\s+|its\\s+|um\\s+|uma\\s+|outr[oa]\\s+)?${C}`);
    return inside.test(t) || holds.test(t) ? `${g.child} inside ${g.parent}` : null;
  }
  if (g.kind === 'requires' && g.component && named(g.component) && (g.prop || g.slot)) {
    return new RegExp(`\\b(without|no|sem)\\s+(an?\\s+|the\\s+|its\\s+|um\\s+|uma\\s+)?${esc(fold(g.prop ?? g.slot))}\\b`).test(t) ? `${g.component} without ${g.prop ?? `its ${g.slot} slot`}` : null;
  }
  if (g.kind === 'small' && g.component && named(g.component)) return SMALL.test(t) ? `${g.component} on a small screen` : null;
  if (g.kind === 'main') return MORE_MAIN.test(t) ? 'more than one main action on a screen' : null;
  return null;
}

// What keeps to the rule, said for the guard: one sentence.
function wayFor(g, rule, catalog) {
  const instead = INSTEAD_USE.exec(String(rule ?? ''));
  const use = instead ? (instead[1] ?? instead[2]) : null;
  const useInstead = g.component ? catalog?.components?.[Object.keys(catalog?.components ?? {}).find((n) => norm(n) === norm(g.component))]?.useInstead : null;
  // Another of the system's components the rule names ("a Sheet fits better"), else the one the contract says to use.
  const named = namesIn(String(rule ?? ''), Object.keys(catalog?.components ?? {})).find((n) => norm(n) !== norm(g.component) && norm(n) !== norm(g.parent));
  const other = (use && norm(use) !== norm(g.component) && Object.keys(catalog?.components ?? {}).some((n) => norm(n) === norm(use)) ? use : null) ?? (g.kind === 'small' ? named : null) ?? useInstead?.[0] ?? null;
  if (g.kind === 'max') {
    const [p, v] = Object.entries(g.props ?? {})[0] ?? [];
    const opts = p ? (Object.entries(catalog?.components?.[g.component]?.props ?? {}).find(([k, e]) => norm(e.codeName ?? k) === norm(p))?.[1]?.values ?? []) : [];
    const second = opts.find((o) => /secondary|tertiary|outline|ghost|subtle|link/i.test(o) && norm(o) !== norm(v));
    return `keep ${g.max} ${g.component}${v ? ` with ${p}="${v}"` : ''} on the screen${second ? `, and make the others ${p}="${second}"` : ', and make the others another kind'}`;
  }
  if (g.kind === 'main') return 'keep one main action on the screen, and make every other action secondary';
  if (g.kind === 'props') return `give ${g.component} one of ${Object.entries(g.props).map(([p, v]) => `${p}="${v}"`).join(' or ')}, not both`;
  if (g.kind === 'pairing') return `put ${g.child} beside ${g.parent}, not inside it`;
  if (g.kind === 'requires') return `give ${g.component} its ${g.prop ?? `${g.slot} slot`}`;
  if (g.kind === 'small') return other ? `use ${other} on a small screen instead of ${g.component}` : `leave ${g.component} out of the small screen, and ask the person what to use there`;
  return 'build it as the rule says';
}

// The candidate rules for a request: [{ guard, rule, source, page }]. Only those about a component the request names,
// and the rules about the main action of a screen, which name none.
function candidates(text, { catalog = null, authored = {}, layer = null } = {}) {
  const comps = Object.keys(catalog?.components ?? {});
  const pages = (layer?.entities ?? []).filter((e) => e && e.kind !== 'token');
  const named = new Set(namesIn(text, [...new Set([...comps, ...pages.filter((e) => e.kind === 'component').map((e) => e.name)])]).map(norm));
  const out = [];
  const about = (n) => named.has(norm(n));
  // The authored contract's guards (a lesson's, or a rule's held as a check), and what a component never contains there.
  for (const g of guardsOf(authored)) {
    if (g.kind === 'import' || (g.component && !about(g.component)) || (g.kind === 'pairing' && !(about(g.parent) && about(g.child)))) continue;
    out.push({ guard: g, rule: (g.rule ?? g.say) ? `${flat(g.rule ?? g.say)}${g.holds ? ` (it holds ${holdsSaid(g.holds)})` : ''}` : null, source: g.rule ? 'a rule of the team, held as a guard in contract.authored.json' : 'a lesson, held as a guard in contract.authored.json', page: g.component ?? g.parent ?? null });
  }
  for (const [n, e] of Object.entries(authored?.components ?? {})) for (const c of e?.neverCombineWith ?? []) if (about(n) && about(c)) out.push({ guard: { kind: 'pairing', parent: n, child: c }, rule: `${n} never contains ${c}.`, source: 'the authored contract (contract.authored.json)', page: n });
  // The catalog: the pairs each component never takes, what it never contains, and what it is not for.
  for (const [n, e] of Object.entries(catalog?.components ?? {})) {
    if (!about(n)) continue;
    for (const p of e?.neverTogether ?? []) out.push({ guard: { kind: 'props', component: n, props: p.code ?? p.props }, rule: `${n} never takes ${Object.entries(p.code ?? p.props).map(([k, v]) => `${k}="${v}"`).join(' with ')}: ${pairWhy(p)}.`, source: p.from === 'figma' ? 'Figma\'s variants (the contract)' : p.from === 'code' ? 'the component\'s code (the contract)' : p.from === 'storybook' ? 'its stories (the contract)' : 'the team\'s contract', page: n });
    for (const c of e?.neverCombineWith ?? []) if (about(c)) out.push({ guard: { kind: 'pairing', parent: n, child: c }, rule: `${n} never contains ${c}.`, source: 'the contract', page: n });
    if (e?.whenNotToUse && SMALL.test(fold(e.whenNotToUse))) out.push({ guard: { kind: 'small', component: n }, rule: flat(e.whenNotToUse), source: 'the contract\'s when not to use', page: n });
  }
  // The intent layer's pages: every rule, and what a page says not to do.
  const ctx = ruleContext({ catalog: catalog ?? {}, authored: authored ?? {} });
  for (const e of pages) {
    const own = e.kind === 'component' ? (comps.find((n) => norm(n) === norm(e.name)) ?? e.name) : null;
    const lines = [
      ...(e.rules ?? []).map((r) => ({ text: flat(r?.text ?? r), forbids: false })),
      ...['whenNotToUse', 'mistakes'].flatMap((k) => (e[k] ?? []).map((x) => ({ text: flat(x), forbids: true }))),
    ].filter((l) => l.text);
    const where = `the ${e.name} page of the intent layer${e.file ? ` (${e.file})` : ''}`;
    for (const l of lines) {
      const t = fold(l.text);
      // One main action a screen: said on any page, with no component named.
      if (new RegExp(`\\b(one|a single|single|only one|1|um|uma|apenas um|apenas uma|unic[oa])\\s+(${MAIN_ACTION})\\b`).test(t) || (NEG.test(t) && new RegExp(`\\b(two|2|second|more than one|multiple|several|dois|duas|segund[oa]|mais de um)\\b(\\s+[a-z]+){0,2}?\\s+(${MAIN_ACTION})\\b`).test(t))) {
        out.push({ guard: { kind: 'main' }, rule: l.text, source: where, page: e.name });
        continue;
      }
      // On a component's page a line is about that component (another it names is what to use instead), and on any
      // other page it is about the first component it names.
      const subject = own ?? namesIn(l.text, [...named].map((k) => comps.find((n) => norm(n) === k) ?? k))[0] ?? null;
      if (!subject || !about(subject)) continue;
      if (SMALL.test(t) && (l.forbids || NEG.test(t))) { out.push({ guard: { kind: 'small', component: subject }, rule: l.text, source: where, page: e.name }); continue; }
      let c = null;
      try { c = classifyRule(l.forbids && !NEG.test(t) ? `Never ${l.text.charAt(0).toLowerCase()}${l.text.slice(1)}` : l.text, { component: own, entity: e }, ctx); } catch { /* a rule it cannot read stays one to read */ }
      if (c?.guard && c.status !== 'judgment') out.push({ guard: c.guard, rule: l.text, source: where, page: e.name });
    }
  }
  return out;
}

// One hold for each thing the request asks for that a rule rules out, with every rule that says so: the first rule's
// page is where an exception or a change is made, and the way that names what to use instead is the one given.
export function requestHolds(text, { catalog = null, authored = {}, layer = null, owners = null } = {}) {
  if (!String(text ?? '').trim()) return [];
  const byWhat = new Map();
  for (const c of candidates(text, { catalog, authored, layer })) {
    const what = breaks(c.guard, text);
    if (!what) continue;
    const rule = flat(c.rule ?? what);
    const way = wayFor(c.guard, c.rule, catalog);
    const had = byWhat.get(what);
    if (had) {
      if (!had.rules.some((r) => norm(r.rule) === norm(rule))) had.rules.push({ rule, source: c.source });
      if (/^use /.test(way) && !/^use /.test(had.way)) had.way = way;
      continue;
    }
    const d = ownerOf(owners, c.page, c.guard.component, c.guard.parent);
    byWhat.set(what, { rule, source: c.source, rules: [{ rule, source: c.source }], page: c.page, what, way, decider: d?.name ?? null });
  }
  return [...byWhat.values()];
}

// An answer to a hold the person already gave: the request says it is an exception, keeps to the rule, or changes it.
// A request that asks for something to be built or shown: what the guard calls asking for a change, and the words a
// request for a screen uses besides ("show a dialog", "use a sheet", "quero um botão").
export const ASKS_TO_BUILD = /\b(show|put|place|display|use|open|need|want|mostr\w*|exib\w*|us[ae]\w*|abr\w*|quero|preciso)\b/i;
export const ANSWERS_HOLD = /\b(exception|exempt\w*|anyway|even so|on purpose|keep to the rule|follow the rule|as the rule says|change the rule|propose\w*)\b|\b(exce[cç][aã]o|mesmo assim|de prop[oó]sito|segu\w* a regra|mud\w* a regra|propo\w*)\b/i;

export function holdText(holds) {
  if (!holds.length) return null;
  const one = holds.length === 1;
  const quoted = (r) => `"${String(r.rule).replace(/"/g, '\'')}" (${r.source})`;
  const lines = holds.map((h) => `- The request asks for ${h.what}: ${(h.rules ?? [h]).map(quoted).join(' · ')}.`);
  const h = holds[0];
  const page = h.page ?? 'the system';
  const decider = h.decider ? `${h.decider}, who decides for ${page} in ds-config.json owners` : 'whoever owns the system (ds-config.json owners names nobody for it)';
  return [
    `rms-design-system-engine: this request asks for what ${one ? 'a rule' : 'rules'} of the team rule${one ? 's' : ''} out. Stop before building: make no edit, and tell the person which rule, where it is written, and ask which way they want to go on.`,
    ...lines,
    'The three ways, in the person\'s choice:',
    `1. Keep to the rule: ${holds.map((x) => x.way).join(', and ')}.`,
    `2. Make an exception for this screen: build it as asked, and keep the exception with their reason, in their words: rms-design-system-engine --decision "${page}" "An exception for <the screen>: ${h.what}" --why "<their reason>". The edit check still names it on the edit: say it is the exception they chose.`,
    `3. Propose changing the rule: ${decider}. Draft it for them to review: rms-design-system-engine --draft "${page}" "Rules" "<the rule as the person would have it>" --task "<a title>", and build to the rule as it stands until they decide.`,
    'An edit to the code is held until the person answers.',
  ].join('\n');
}

// ── What it reads ───────────────────────────────────────────────────────────────────────────────────────────────
export async function readHoldContext(root, cfg = {}) {
  const json = (p) => { try { return JSON.parse(readFileSync(resolve(root, p), 'utf8')); } catch { return null; } };
  const catalog = json(join(cfg.contracts?.out ?? 'contracts', 'catalog.json'));
  const authored = json(cfg.contracts?.authored ?? 'contract.authored.json') ?? {};
  let layer = null;
  if (cfg.intentLayer) { try { layer = (await import('./intent-layer.mjs')).readIntentLayer(root, cfg); } catch { /* no layer read yet */ } }
  return { catalog, authored, layer, owners: cfg.owners ?? null };
}

// The hold kept for the request it was found in, so an edit made before the person answers is held too.
const holdFile = (root) => join(root, OUT_DIR, 'request-hold.json');
// prompt: the person's words (a command's words after it, as the transcript keeps them); raw: the request as typed.
export function noteHold(root, { session = null, prompt = '', raw = null, holds = [] } = {}) {
  try {
    if (holds.length) { mkdirSync(dirname(holdFile(root)), { recursive: true }); writeFileSync(holdFile(root), JSON.stringify({ at: new Date().toISOString(), session, prompt, ...(raw && raw !== prompt ? { raw } : {}), holds }, null, 2) + '\n'); }
    else if (existsSync(holdFile(root))) unlinkSync(holdFile(root));
  } catch { /* a help, never a blocker */ }
}
// The hold on the person's latest message, while it is still the latest: → { holds, ... } | null
export function heldFor(root, { session = null, latest = null } = {}) {
  let h; try { h = JSON.parse(readFileSync(holdFile(root), 'utf8')); } catch { return null; }
  if (!h?.holds?.length) return null;
  if (h.session && session && h.session !== session) return null;
  if (latest != null && ![h.prompt, h.raw].filter((x) => x != null).some((x) => flat(x) === flat(latest))) return null;   // the person has spoken since: their answer is read when it arrives
  return h;
}
