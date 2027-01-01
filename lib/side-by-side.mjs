// side-by-side.mjs - how two components sit together: their order, what goes between them, and which are never neighbours.
//
// A team writes these in its guidance ("in a row of actions the main one comes last", "a Divider goes between a
// SearchField and a FilterButton", "never put a Toast beside a Banner") and an agent forgets them, since each
// component is right on its own. Here the sentence is read into a rule a check can hold:
//
//   { kind: 'placement', place, component, props?, other?, otherProps?, between?, oneWay?, inside? }
//     last | first   the component (with these props) ends or opens its row of actions, or its place in `inside`
//     before         the component comes before other, where both are in one row
//     between        between goes between the component and other, whichever comes first (oneWay: only in this order)
//     apart          the component and other are never next to each other (oneWay: other never right after it)
//
//   readPlacement(text, { find, component, propsOf, entryOf, names }) → { guard } | { unknown: [name] } | null
//     Read in English and Portuguese. The whole sentence has to be the rule: one with a condition, an exception or a word
//     it cannot place stays prose for a person, so a rule is never half read, and never made up.
//   placementSaid(guard) → the rule as one sentence
//   placementsOf(component, guards) → what the component's contract says of it, for agents
//   heldPlacements(ROOT, cfg) → { placements, entryOf }, the approved ones and the catalog they are read with
//   pageNodes(source) → the page as the order is read from it (Vue, React, Angular, Web Components, Svelte)
//   placementFindings(root, guards, { entryOf, touched }) → [{ message, guard, line | path, lines }]
//   placementsInFile(file, text, guards, …) → the same, from a file as written (the edit check)
//
// The order judged is the one the page is read in: the source's. A screen reader and the Tab key follow it, and it does
// not change when a row turns around in a right-to-left page, is drawn reversed, or stacks on a phone. What is not known
// (a prop set by a variable, a part that shows only sometimes, two sides of one condition) is never called broken.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseMarkup, splitSource, importsOf, importedName } from './page-markup.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const PLACEMENTS = ['last', 'first', 'before', 'between', 'apart'];
const ACTION = /button|btn|cta|action$/i;

// ── The sentence, read ──────────────────────────────────────────────────────────────────────────────────────────────
const EXCEPTION = /\b(unless|except\w*|only|but|however|mostly|usually|normally|often|sometimes|may|might|could|prefer\w*|try|consider|ideally|instead|exceto|salvo|a menos|a nao ser|mas|apenas|somente|normalmente|geralmente|pode|podem|prefir\w*|idealmente)\b/;
const CONDITION = /\b(when|whenever|if|while|where|quando|enquanto|onde|caso)\b|(?<!-)\bse\b/;
const REASON = /(?:,\s*|\s+)(?:so(?:\s+that)?|because|since|which|para que|porque|pois|j[aá] que)\s.*$/i;
const ARTICLE = /^(?:(?:the|a|an|any|every|each|all|another|its|o|a|os|as|um|uma|uns|umas|ao|aos|do|da|dos|das|de|cada|outr[oa])\s+)+/;
// A sentence with none of these places nothing: most of what a page says is passed over by this alone.
export const PLACING = /\b(?:last|first|end|start|beginning|before|after|between|separat\w*|precedes?|follow\w*|next|beside|alongside|side|adjacent|ultim[oa]|primeir[oa]|fim|final|inicio|comeco|antes|depois|seguir|entre|separa\w*|seguid[oa]s?|lado)\b/;
// A line that shows the mistake itself ("Wrong: the main one comes first").
export const SHOWN_WRONG = /^(?:[❌✗✘🚫⛔]|(?:wrong|bad|incorrect|avoid|mistakes?|anti-?pattern|not this|errado|incorret[oa]|mau|evitar|erros?)\b[^:]{0,20}:)/u;
const FORBIDS = /\b(?:never|not|don'?t|avoid\w*|cannot|nunca|nao|jamais|evit\w*)\b|n't\b/;
// A plain word for where things sit: never a component of that name unless the sentence writes it as one.
const ROW_WORDS = new Set(['row', 'rows', 'group', 'line', 'set', 'bar', 'pair', 'list', 'page', 'screen', 'section', 'action', 'actions', 'end', 'side', 'linha', 'grupo', 'fila', 'conjunto', 'barra', 'pagina', 'ecra']);
const ROW = /^(?:same )?(?:row|group|line|set|bar|pair|linha|grupo|fila|conjunto|barra|action bar|button group|button row|barra de acoes|grupo de botoes)(?: (?:of|de) (?:the )?(?:actions?|buttons?|controls?|acoes|botoes|controlos|§\d+))?$/;
const MOD = '(?:always|must|should|shall|will|has to|have to|needs? to|sempre|deve|devem|tem de|tem que)';
const VERB = '(?:be|is|are|comes?|goes|go|sits?|stands?|appears?|placed|put|positioned|shown|kept|stays?|vir|vem|ir|vai|vao|ficar|fica|ficam|estar|esta|estao|aparecer|aparece|aparecem|ser|sao|e|colocad[oa]s?|post[oa]s?)';
const V = `(?:${MOD}|${VERB})(?: (?:${MOD}|${VERB}))*`;
const NO = '(?:never|must not|should not|cannot|can not|do not|does not|is not|are not|nunca|nao|jamais)';
const NEGV = `(?:(?:must|should|is|are|deve|devem) )?${NO}(?: (?:${MOD}|${VERB}))*`;
const IMP = '(?:(?:always|sempre) )?(?:put|place|keep|use|add|position|coloca|coloque|colocar|poe|ponha|usa|usar|mantem|mantenha|insere|insira)';
const NEGIMP = `(?:(?:never|do not|nunca|nao|jamais) (?:put|place|use|add|position|have|coloca|coloque|coloques|colocar|colocas|poe|por|ponha|ponhas|usa|usar|uses)|avoid (?:putting|placing|using|having)|evit(?:a|e|ar) (?:colocar|por|usar|ter))`;
const NEXT = '(?:(?:right |directly )?next to|beside|alongside|side by side with|adjacent to|ao lado d(?:e|o|a|os|as)|lado a lado com)';
const SBS = '(?:side by side|next to each other|beside each other|lado a lado|ao lado um do outro|ao lado uma da outra)';
const LAST = '(?:last|at the end|em ultimo(?: lugar)?|por ultimo|no fim|no final|o ultimo|a ultima)';
const FIRST = '(?:first|at the start|at the beginning|em primeiro(?: lugar)?|no inicio|no comeco|o primeiro|a primeira)';
const BEFORE = '(?:before|antes d(?:e|o|a|os|as))';
const AFTER = '(?:after|depois d(?:e|o|a|os|as)|a seguir a(?:o|s|os)?)';
const REST = '(?:(?:every|all|any|each|tod[oa]s) )?(?:(?:the|os|as) )?(?:others?|rest|remaining|outr[oa]s|restantes|demais)(?: (?:ones?|actions?|buttons?|acoes|botoes|§\\d+))?';
const AND = '(?:and|e|from|d[eoa]s?)';
const THEM = '(?: (?:between|entre) (?:them|the two|it and .+|eles|elas|os dois|as duas))?';
const S = '(.+?)';
const P = (re) => new RegExp(`^${re}$`);
// Each way the rule is written, and what its sides are. a, b: the two; c: what goes between.
const FORMS = [
  [P(`${S} ${V} ${LAST}`), (a) => ({ place: 'last', a })], [P(`${IMP} ${S} ${LAST}`), (a) => ({ place: 'last', a })], [P(`${S} ${V} ${AFTER} ${REST}`), (a) => ({ place: 'last', a })],
  [P(`${S} ${V} ${FIRST}`), (a) => ({ place: 'first', a })], [P(`${IMP} ${S} ${FIRST}`), (a) => ({ place: 'first', a })], [P(`${S} ${V} ${BEFORE} ${REST}`), (a) => ({ place: 'first', a })],
  [P(`${S} ${NEGV} (?:followed by|seguid[oa]s? (?:de|por)) ${S} (?:without|sem) ${S}${THEM}`), (a, b, c) => ({ place: 'between', a, b, c, oneWay: true })],
  [P(`${S} ${NEGV} ${NEXT} ${S} (?:without|sem) ${S}${THEM}`), (a, b, c) => ({ place: 'between', a, b, c })],
  [P(`${NEGIMP} ${S} ${NEXT} ${S} (?:without|sem) ${S}${THEM}`), (a, b, c) => ({ place: 'between', a, b, c })],
  [P(`(?:(?:there|ha) (?:${V} )?(?:${MOD} )?|${IMP} )?${S}(?: ${V})? (?:between|entre) ${S} (?:and|e) ${S}`), (c, a, b) => ({ place: 'between', a, b, c })],
  [P(`${S} (?:${MOD} )?(?:separates?|separa) ${S} ${AND} ${S}`), (c, a, b) => ({ place: 'between', a, b, c })],
  [P(`${S} (?:and|e) ${S} ${V} (?:separated|separad[oa]s) (?:by|with|por) ${S}`), (a, b, c) => ({ place: 'between', a, b, c })],
  [P(`${S} ${V} separated from ${S} (?:by|with) ${S}`), (a, b, c) => ({ place: 'between', a, b, c })],
  [P(`(?:always |sempre )?(?:separate|separa|separe) ${S} ${AND} ${S} (?:with|by|com) ${S}`), (a, b, c) => ({ place: 'between', a, b, c })],
  [P(`${S} ${NEGV} (?:followed by|seguid[oa]s? (?:de|por)) ${S}`), (a, b) => ({ place: 'apart', a, b, oneWay: true })],
  [P(`${S} ${NEGV} ${NEXT} ${S}`), (a, b) => ({ place: 'apart', a, b })], [P(`${NEGIMP} ${S} ${NEXT} ${S}`), (a, b) => ({ place: 'apart', a, b })],
  [P(`(?:two|dois|duas) ${S} ${NEGV} ${SBS}`), (a) => ({ place: 'apart', a, b: a })], [P(`${NEGIMP} (?:two|dois|duas) ${S} ${SBS}`), (a) => ({ place: 'apart', a, b: a })],
  [P(`${S} (?:and|e) ${S} ${NEGV} ${SBS}`), (a, b) => ({ place: 'apart', a, b })], [P(`${NEGIMP} ${S} (?:and|e) ${S} ${SBS}`), (a, b) => ({ place: 'apart', a, b })],
  // "A never comes before B" is B before A, where both are there.
  [P(`${S} ${NEGV} ${BEFORE} ${S}`), (a, b) => ({ place: 'before', a: b, b: a })], [P(`${NEGIMP} ${S} ${BEFORE} ${S}`), (a, b) => ({ place: 'before', a: b, b: a })],
  [P(`${S} ${NEGV} ${AFTER} ${S}`), (a, b) => ({ place: 'before', a, b })], [P(`${NEGIMP} ${S} ${AFTER} ${S}`), (a, b) => ({ place: 'before', a, b })],
  [P(`${S} ${V} ${BEFORE} ${S}`), (a, b) => ({ place: 'before', a, b })], [P(`${IMP} ${S} ${BEFORE} ${S}`), (a, b) => ({ place: 'before', a, b })], [P(`${S} (?:always )?(?:precedes?|precede) ${S}`), (a, b) => ({ place: 'before', a, b })],
  [P(`${S} ${V} ${AFTER} ${S}`), (a, b) => ({ place: 'before', a: b, b: a })], [P(`${IMP} ${S} ${AFTER} ${S}`), (a, b) => ({ place: 'before', a: b, b: a })], [P(`${S} (?:always )?follows? ${S}`), (a, b) => ({ place: 'before', a: b, b: a })],
  [P(`${S} ${V} (?:followed by|seguid[oa]s? (?:de|por)) ${S}`), (a, b) => ({ place: 'before', a, b })],
];

// A prop and its value as the code writes them, where the catalog knows a property by Figma's name.
function asCode(entry, prop, value) {
  const props = entry?.props ?? {};
  const hit = Object.entries(props).find(([k, e]) => norm(k) === norm(prop) || norm(e?.codeName) === norm(prop));
  if (!hit) return [prop, value];
  const [, e] = hit, name = e.codeName ?? hit[0];
  const codes = e.codeValues ?? [], i = (e.values ?? []).findIndex((v) => norm(v) === norm(value));
  return [name, codes.find((c) => norm(c) === norm(value)) ?? (i >= 0 && codes.length === (e.values ?? []).length ? codes[i] : value)];
}

// find(text) → [{ name, at, end }], the components the text names, its own for "it". propsOf(name) → { prop: { options, type } }.
// wrong: the text is from a list of what not to do, where "the main one comes first" is the mistake, never the rule: only a
// sentence that forbids in its own words is read there.
export function readPlacement(text, { find, component = null, propsOf = () => ({}), entryOf = () => null, names = [], wrong = false } = {}) {
  let raw = flat(text).replace(/[’‘]/g, "'");
  if (!PLACING.test(fold(raw)) || raw.includes('?') || SHOWN_WRONG.test(fold(raw)) || (wrong && !FORBIDS.test(fold(raw)))) return null;
  const lead = /^(do|don'?t|do not)\s*:\s*/i.exec(raw);
  if (lead) raw = `${/n/i.test(lead[1]) && !/\b(never|nunca)\b/i.test(raw) ? 'Never ' : ''}${raw.slice(lead[0].length)}`;
  else { const t = /^([^:.`]{1,40}):\s+/.exec(raw); if (t && !find(t[1]).length) raw = raw.slice(t[0].length); }
  const sentences = raw.split(/(?<=[.!?;])\s+/).filter(Boolean);
  if (sentences.some((s) => EXCEPTION.test(fold(s)) || /(?<![\p{L}])só(?![\p{L}])/iu.test(s))) return null;
  const read = sentences.map((s) => oneSentence(s, { find, component, propsOf, entryOf, names })).filter(Boolean);
  return read.length === 1 ? read[0] : null;
}

function oneSentence(sentence, { find, component, propsOf, entryOf, names }) {
  let s = sentence.replace(/[.!?;]+$/, '').replace(/\b(ca|wo|do|does|is|are|must|should)n'?t\b/gi, (m, w) => `${{ ca: 'can', wo: 'will' }[w.toLowerCase()] ?? w} not`);
  // What the sentence names, kept apart as marks: §n a component, ¤n a prop set to a value.
  const marks = [], comps = [], sets = [];
  for (const m of s.matchAll(/`?:?\b([A-Za-z][\w-]*)\s*=\s*\{?\s*(?:"([\w -]+)"|'([\w -]+)'|([\w-]+))\s*\}?`?/g)) { sets.push([m[1], m[2] ?? m[3] ?? m[4]]); marks.push({ at: m.index, end: m.index + m[0].length, as: `¤${sets.length - 1}` }); }
  const free = (a, b) => !marks.some((m) => a < m.end && b > m.at);
  for (const x of find(s.replace(/`/g, ' '))) {
    const w = s.slice(x.at, x.end);
    if (!free(x.at, x.end) || (ROW_WORDS.has(w.toLowerCase()) && w === w.toLowerCase() && s[x.at - 1] !== '`' && s[x.at - 1] !== '<')) continue;
    comps.push({ name: x.name }); marks.push({ at: x.at, end: x.end, as: `§${comps.length - 1}` });
  }
  // A name written as one the system would have, and does not: the sentence is still read, and says so.
  for (const m of s.matchAll(/`<?([A-Z][A-Za-z0-9]+)\s*\/?>?`|<([a-z][a-z0-9]*(?:-[a-z0-9]+)+)\s*\/?>|\b([A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+)\b|(?<=\b(?:an?|the|um|uma|o)\s)([A-Z][a-z]{2,})\b/g)) {
    const name = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (!free(m.index, m.index + m[0].length) || Object.values(Object.assign({}, ...comps.map((c) => propsOf(c.name) ?? {}))).some((d) => (d?.options ?? []).some((o) => norm(o) === norm(name)))) continue;
    comps.push({ name, unknown: true, plain: !m[2] && !m[0].includes('<') && /^[A-Z][a-z]+$/.test(name) }); marks.push({ at: m.index, end: m.index + m[0].length, as: `§${comps.length - 1}` });
  }
  for (const m of marks.sort((a, b) => b.at - a.at)) s = `${s.slice(0, m.at)} ${m.as} ${s.slice(m.end)}`;
  s = flat(fold(s.replace(/[`<>]/g, ' ').replace(/\/(?=\s|$)/g, ' ')));
  s = s.replace(REASON, '').replace(/\s+,/g, ',').trim();
  if (!s || CONDITION.test(s) || /[()]/.test(s)) return null;

  const placeOf = (t) => {
    const p = t.trim().replace(ARTICLE, '').replace(/^(?:same|mesm[oa]) /, '');
    const c = /^§(\d+)$/.exec(p); if (c) return { inside: comps[+c[1]] };
    return ROW.test(p) ? {} : null;
  };
  const IN = /(?:^|\s)(?:in|inside|within|on|of|at|em|no|na|nos|nas|num|numa|dentro d(?:e|o|a|os|as)|d[eoa]) /g;
  // The sentence without where it holds ("in a row of actions", "inside the Toolbar"), wherever that is said.
  const bodies = [[s, {}]];
  for (const m of s.matchAll(IN)) {
    const from = m.index + m[0].length;
    if (m.index > 0) { const p = placeOf(s.slice(from)); if (p) bodies.push([s.slice(0, m.index).trim(), p]); continue; }
    for (let i = s.indexOf(' ', from); i > 0; i = s.indexOf(' ', i + 1)) { const p = placeOf(s.slice(from, i).replace(/,$/, '')); if (p) bodies.push([s.slice(i).trim(), p]); }
  }

  const sideOf = (t) => {
    const p = t.trim().replace(ARTICLE, '').trim();
    const MAIN = /^(?:main|primary|principal)$/i;
    if (!p.includes('§')) {
      if (!/^(?:(?:main|primary|principal)(?: (?:one|action|button|call to action|acao|botao))?|(?:acao|opcao|botao) principal)$/.test(p)) return null;
      // "The main one": the page's own component, the one the sentence names, or the system's one button.
      const has = (n) => { const e = Object.entries(propsOf(n) ?? {}).map(([k, d]) => [k, (d?.options ?? []).find((o) => MAIN.test(o))]).find(([, o]) => o); return e ? { component: n, props: Object.fromEntries([asCode(entryOf(n), ...e)]) } : null; };
      if (component && ACTION.test(component) && has(component)) return has(component);
      const all = names.filter((n) => ACTION.test(n) && has(n));
      const one = all.find((n) => norm(n) === 'button') ?? (all.length === 1 ? all[0] : null);
      return one ? has(one) : null;
    }
    const m = /^([^§]*)§(\d+)([^§]*)$/.exec(p); if (!m) return null;
    const c = comps[+m[2]];
    if (c.unknown) return { component: c.name, unknown: c.name };
    const known = propsOf(c.name) ?? {}, props = {};
    const put = (k, v) => { const [ck, cv] = asCode(entryOf(c.name), k, v); if (props[ck] !== undefined && props[ck] !== String(cv)) return false; props[ck] = String(cv); return true; };
    for (const w of flat(`${m[1]} ${m[3]}`).split(' ').filter(Boolean)) {
      if (/^(?:with|com|whose|the|o|a|set|to|component|components|componente|componentes)$/.test(w)) continue;
      if (/^¤\d+$/.test(w)) {
        const [k, v] = sets[+w.slice(1)], d = Object.entries(known).find(([n]) => norm(n) === norm(k));
        if (Object.keys(known).length && !d) return null;
        if (d?.[1]?.options?.length && !d[1].options.some((o) => norm(o) === norm(v))) return null;
        if (!put(d?.[0] ?? k, v)) return null;
        continue;
      }
      const taken = new Map();
      for (const [k, d] of Object.entries(known)) {
        const o = (d?.options ?? []).find((x) => norm(fold(x)) === norm(w)) ?? (MAIN.test(w) ? (d?.options ?? []).find((x) => MAIN.test(x)) : null);
        if (o !== null && o !== undefined) { const [ck, cv] = asCode(entryOf(c.name), k, o); taken.set(norm(ck), [ck, cv]); }
      }
      if (taken.size === 1) { if (!put(...[...taken.values()][0])) return null; continue; }
      if (taken.size > 1) return null;
      const d = Object.entries(known).find(([k]) => norm(k) === norm(w));
      if (d && /bool/i.test(String(d[1]?.type ?? ''))) { if (!put(d[0], 'true')) return null; continue; }
      if (d && d[1]?.options?.length) continue;   // the prop's own name beside its value ("the primary variant")
      return null;
    }
    return { component: c.name, ...(Object.keys(props).length ? { props } : {}) };
  };

  for (const [body, place] of bodies) for (const [re, form] of FORMS) {
    const m = re.exec(body); if (!m) continue;
    const f = form(...m.slice(1)), a = sideOf(f.a), b = f.b ? sideOf(f.b) : null, c = f.c ? sideOf(f.c) : null;
    if (!a || (f.b && !b) || (f.c && !c) || (c?.props)) continue;
    const unknown = [a, b, c, place.inside?.unknown ? { unknown: place.inside.name } : null].map((x) => x?.unknown).filter(Boolean);
    // A plain word with a capital may be a button's label (the Cancel, `Save`): a name only beside a component the system has.
    if (unknown.length && comps.every((x) => !x.unknown || x.plain) && ![a, b, c].some((x) => x && !x.unknown)) return null;
    if (unknown.length) return { unknown: [...new Set(unknown)] };
    const inside = place.inside?.name ?? null, same = b && a.component === b.component && JSON.stringify(a.props ?? {}) === JSON.stringify(b.props ?? {});
    if (f.place === 'before' && same) continue;
    if (c && [a, b].some((x) => x.component === c.component)) continue;
    // What ends a row is said of actions, or of a place that is named: "its row" alone is not something a page shows.
    if (/last|first/.test(f.place) && !inside && !ACTION.test(a.component)) continue;
    return { guard: { kind: 'placement', place: f.place, component: a.component, ...(a.props ? { props: a.props } : {}), ...(b ? { other: b.component, ...(b.props ? { otherProps: b.props } : {}) } : {}), ...(c ? { between: c.component } : {}), ...(f.oneWay ? { oneWay: true } : {}), ...(inside ? { inside } : {}) } };
  }
  return null;
}

// ── The rule, said ──────────────────────────────────────────────────────────────────────────────────────────────────
const who = (c, props) => `${c}${Object.keys(props ?? {}).length ? ` with ${Object.entries(props).map(([k, v]) => `${k}="${v}"`).join(' and ')}` : ''}`;
export function placementSaid(g) {
  const a = who(g.component, g.props), b = g.other ? who(g.other, g.otherProps) : null, at = g.inside ? ` inside ${g.inside}` : '';
  if (g.place === 'last' || g.place === 'first') return `${a} comes ${g.place}${at || ' in its row'}.`;
  if (g.place === 'before') return `${a} comes before ${b}${at}.`;
  if (g.place === 'between') return g.oneWay ? `${a} is never followed by ${b}${at} without ${g.between} between them.` : `${g.between} always goes between ${a} and ${b}${at}.`;
  return g.oneWay ? `${a} is never followed by ${b}${at}.` : `${a} never sits beside ${b}${at}.`;
}
// A guard whole enough to hold. An unfinished one written by hand holds nothing.
export const isPlacement = (g) => g?.kind === 'placement' && PLACEMENTS.includes(g.place) && !!g.component && (/last|first/.test(g.place) || !!g.other) && (g.place !== 'between' || !!g.between);
const same = (a, b) => JSON.stringify(Object.entries(a ?? {}).map(([k, v]) => [norm(k), norm(v)]).sort()) === JSON.stringify(Object.entries(b ?? {}).map(([k, v]) => [norm(k), norm(v)]).sort());
export function samePlacement(x, y) {
  if (!isPlacement(x) || !isPlacement(y) || x.place !== y.place || !!x.oneWay !== !!y.oneWay || norm(x.between) !== norm(y.between) || norm(x.inside) !== norm(y.inside)) return false;
  const is = (c1, p1, c2, p2) => norm(c1) === norm(c2) && same(p1, p2);
  return (is(x.component, x.props, y.component, y.props) && is(x.other, x.otherProps, y.other, y.otherProps))
    || (/between|apart/.test(x.place) && !x.oneWay && is(x.component, x.props, y.other, y.otherProps) && is(x.other, x.otherProps, y.component, y.props));
}
// The placements a project holds, and its catalog's entries: what a review of one of its pages is given.
export function heldPlacements(ROOT, cfg = {}, { catalog = null } = {}) {
  const json = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return {}; } };
  const list = json(cfg.contracts?.authored ?? 'contract.authored.json').guards, placements = (Array.isArray(list) ? list : []).filter((g) => isPlacement(g) && !g.retired);
  if (!placements.length) return { placements };
  const comps = (catalog ?? json(join(cfg.contracts?.out ?? 'contracts', 'catalog.json'))).components ?? {};
  return { placements, entryOf: (n) => comps[n] ?? null };
}
// Every component a placement names, and the ones a component's contract says it with.
export const placementNames = (g) => [...new Set([g?.component, g?.other, g?.between, g?.inside].filter((n) => typeof n === 'string' && n))];
// → [{ says, place, with?: [name], rule?, from? }]: rule, the team's own words; from, where they were read.
export function placementsOf(component, guards = []) {
  return guards.filter((g) => isPlacement(g) && !g.retired && placementNames(g).some((n) => norm(n) === norm(component)))
    .map((g) => { const others = placementNames(g).filter((n) => norm(n) !== norm(component)); return { says: placementSaid(g), place: g.place, ...(others.length ? { with: others } : {}), ...(g.rule ? { rule: g.rule } : {}), ...(g.readFrom ? { from: g.readFrom } : {}) }; });
}

// ── The page, as its order is read ──────────────────────────────────────────────────────────────────────────────────
// A node: { name, tag, props: { prop: value }, unsure: Set(prop) | open, line, to, when, alts, slot, lists: [[node]] }.
// lists are its own places for content: its children, and each slot or prop that is given some.
const literal = (v) => {
  const t = String(v ?? '').trim().replace(/^\$?\{([\s\S]*)\}$/, '$1').trim();
  const q = /^(['"`])([^'"`$]*)\1$/.exec(t); if (q) return q[2];
  return /^(?:true|false|-?\d+(?:\.\d+)?)$/.test(t) ? t : null;
};
const SWITCH = /^(?:v-(?:if|else-if|else|show)|\*ngIf)$/;

// source: { tree, markup, script, syntax } (page-check.mjs). nameOf(node) → the system's component it is, or null.
export function pageNodes({ tree, markup = '', script = '', syntax = 'vue' } = {}, { nameOf = (n) => n.system ?? null } = {}) {
  let chains = 0;
  // A class file's markup has its expressions blanked: what stands between two parts is read from the code itself.
  const code = syntax === 'html' && script.length === markup.length ? script : markup;
  const classFile = code === script && code !== markup;
  const endOf = (n) => { if (n.at == null) { const c = (n.children ?? []).at(-1); return c ? endOf(c) : null; } if (n.close == null) return n.end ?? n.at; const e = markup.indexOf('>', n.close); return e < 0 ? n.end : e + 1; };
  const startOf = (n) => n.at ?? (n.children?.length ? startOf(n.children[0]) : null);
  const one = (n) => {
    const props = {}, unsure = new Set();
    let open = false, slot = null;
    for (const a of n.attrs ?? []) {
      if (a.kind === 'slotTarget') { slot = String(a.name ?? 'default'); continue; }
      if (/^\{\s*\.\.\.|^v-bind$/.test(a.raw)) { open = true; continue; }
      if (a.kind !== 'prop' || !a.name) { if (a.kind === 'model' && a.name) unsure.add(norm(a.name)); continue; }
      const k = norm(a.name);
      if (a.value === true || a.value == null) { props[k] = 'true'; continue; }
      const blank = classFile && /^_+$/.test(String(a.value)) && a.valueAt != null;
      const v = blank ? literal(code.slice(a.valueAt, a.end)) : a.bound || /^[[:.?]/.test(a.raw) ? literal(a.value) : String(a.value);
      if (v === null) unsure.add(k); else props[k] = v;
    }
    const cond = (n.attrs ?? []).find((a) => SWITCH.test(a.raw));
    const given = new Map();
    for (const g of n.given ?? []) { const i = (n.attrs ?? []).findIndex((a) => a.valueAt != null && g.at >= a.valueAt && g.at < a.end); if (!given.has(i)) given.set(i, []); given.get(i).push(g); }
    const name = nameOf(n), lines = n.at != null && n.end != null ? markup.slice(n.at, n.end).split('\n').length - 1 : 0;
    return { name, tag: name ? null : n.tag, props, unsure, open, slot, line: n.line, to: n.line + lines, when: [], alts: [], cond: cond ? { raw: cond.raw, value: cond.valueAt != null ? flat(markup.slice(cond.valueAt, cond.end).replace(/^["']|["']$/g, '')) : '' } : null, sometimes: !!n.sometimes,
      text: n.attrs?.find((a) => /^(label|text|title)$/i.test(a.name ?? '') && typeof a.value === 'string' && !a.bound)?.value ?? null,
      lists: [...placed(n), ...[...given].map(([i, list]) => listed(list, n.attrs?.[i]?.valueAt ?? null)).filter((l) => l.length)] };
  };
  // A parent's children by the place each is given to: the default one, and each named slot.
  const placed = (n) => {
    const all = listed(n.children ?? [], n.end ?? null), by = new Map();
    for (const c of all) { const k = c.slot ?? ''; if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
    return [...by.values()];
  };
  const listed = (nodes, from) => {
    const out = [];
    let prev = from, chain = null, branch = 0, vchain = null, vbranch = 0, last = null;
    for (const n of nodes) {
      const at = startOf(n), gap = prev != null && at != null && at >= prev ? code.slice(prev, at) : '';
      const clean = gap.replace(/<!--[\s\S]*?-->|\{\s*\/\*[\s\S]*?\*\/\s*\}|<\/?>/g, ' ');
      const r = one(n);
      // Two sides of one condition, as each framework writes it: a ternary, {:else}, @else, v-else.
      const tail = clean.slice(clean.lastIndexOf('}') + 1);
      if (syntax !== 'vue') {
        const other = (/^[\s)`]*:(?!:)/.test(clean) && !openAt(clean).from) || /\{:(?:else|then|catch)|@(?:else|case|default|empty)\b/.test(clean);
        const opens = /(?:[{`(]|^)[^{}]*(?:\?|&&|\|\|)/.test(tail) || /\{(?:[^{}]*)(?:\?|&&|\|\|)[^{}]*$/.test(clean) || /@(?:if|for|switch|defer)\b/.test(tail) || /\{#(?:if|each|await)\b[^}]*\}\s*$/.test(clean);
        if (other) { if (chain === null) { chain = ++chains; if (last) last.alts.push({ chain, branch: 0 }); branch = 0; } branch++; }
        else if (opens) { chain = ++chains; branch = 0; }
        else if (clean.includes('}')) chain = null;
        if (chain !== null) r.alts.push({ chain, branch });
        const and = /(!?[\w.()]+)\s*&&\s*\(?\s*(?:html\s*`)?\s*$/.exec(clean); if (and) r.cond ??= { raw: '&&', value: and[1] };
      }
      if (r.cond && /^v-else/.test(r.cond.raw)) { vbranch++; r.alts.push({ chain: vchain, branch: vbranch }); }
      else if (r.cond?.raw === 'v-if') { vchain = ++chains; vbranch = 0; r.alts.push({ chain: vchain, branch: 0 }); }
      if (r.cond?.value && !/^v-else/.test(r.cond.raw)) r.when.push(r.cond.value);
      else for (const a of r.alts) r.when.push(`#${a.chain}:${a.branch}`);
      if (r.sometimes && !r.when.length) r.when.push(`?${++chains}`);
      // Words, or a value shown, between two parts keep them from being neighbours.
      const said = clean.replace(/\{[#:/@][^}]*\}/g, ' ').replace(/@\w+\s*(?:\([^)]*\))?/g, ' ');
      const held = said.slice(openAt(said).from, openAt(said).to);
      r.after = /[^\s`;,)(:\]\[]/.test(held);
      // Two templates of one file are two places, not one row.
      r.fresh = (classFile && /;|\breturn\b/.test(gap));
      prev = endOf(n) ?? prev; last = r;
      out.push(...opened(n, r));
    }
    return out;
  };
  // A fragment, or a template that only holds a condition, is no part of its own: what it holds stands in its place.
  const opened = (n, r) => {
    const through = n.tag === '#fragment' || n.tag === 'ng-container' || (n.tag === 'template' && !(n.attrs ?? []).some((a) => a.kind === 'slot' || a.kind === 'slotTarget' || /^(?:#|id$)/.test(a.raw)));
    const plain = !r.name && /^(?:div|span|li|p|dd|dt)$/i.test(n.tag ?? '') && r.lists.length === 1 && r.lists[0].length === 1 && !r.lists[0][0].after && !/[^\s]/.test(strip(n));
    if (!through && !plain) return [r];
    return r.lists.flat().map((c, i) => Object.assign(c, { when: [...r.when, ...c.when], alts: [...r.alts, ...c.alts], slot: r.slot ?? null, ...(i === 0 ? { after: r.after, fresh: r.fresh } : {}) }));
  };
  // The words a plain wrapper holds beside its one part.
  const strip = (n) => { const c = n.children?.[0]; if (!c || n.close == null) return ''; return `${code.slice(n.end, startOf(c))}${code.slice(endOf(c), n.close)}`.replace(/<!--[\s\S]*?-->|<\/?>|\{[#:/@][^}]*\}/g, ' ').replace(/[{}()`;]|=>|&&|\?|:|html|[!\w.]+\s*(?=&&|\?|=>)/g, ' ').replace(/\{\{|\}\}/g, 'x'); };
  const roots = listed(tree?.children ?? [], null);
  // A React file's own top level holds the roots of its components, which are never beside each other.
  const lists = syntax === 'jsx' ? roots.map((r) => [r]) : roots.reduce((ls, r) => { if (r.fresh || !ls.length) ls.push([r]); else ls.at(-1).push(r); return ls; }, []);
  return { lists };
}
// What of a gap is between two parts, past the brace that closes the one before and before the one that opens the next.
function openAt(s) {
  let depth = 0, from = 0, to = s.length; const open = [];
  for (let i = 0; i < s.length; i++) { if (s[i] === '{') { open.push(i); depth++; } else if (s[i] === '}') { if (depth) { depth--; open.pop(); } else from = i + 1; } }
  if (open.length) to = open[0];
  return { from, to: Math.max(from, to) };
}
// A composition, or any tree of { name, tag, attrs, children }: the engine's own format, with nothing conditional.
export function plainNodes(root) {
  const one = (n) => ({ name: n.name ?? null, tag: n.tag ?? null, props: Object.fromEntries(Object.entries(n.attrs ?? {}).filter(([, v]) => v != null).map(([k, v]) => [norm(k), String(v)])), unsure: new Set(Object.entries(n.attrs ?? {}).filter(([, v]) => typeof v === 'string' && /^\{[\s\S]*\}$/.test(v)).map(([k]) => norm(k))), open: false, line: n.line, to: n.line, path: n.path, text: n.text ?? null,
    when: n.sometimes ? [`?${n.line ?? n.path}`] : [], alts: [], lists: [(n.children ?? []).flatMap(part)].filter((l) => l.length) });
  const part = (n) => { const r = one(n); return !r.name && (!r.tag || /^(?:div|span|li|p)$/i.test(r.tag)) && !r.text && r.lists[0]?.length === 1 ? [{ ...r.lists[0][0], when: [...r.when, ...r.lists[0][0].when] }] : [r]; };
  return { lists: [(root.children ?? []).flatMap(part)] };
}

// ── The rule, held ──────────────────────────────────────────────────────────────────────────────────────────────────
const never = (a, b) => a.alts.some((x) => b.alts.some((y) => x.chain === y.chain && x.branch !== y.branch)) || a.when.some((x) => b.when.some((y) => x === `!${y}` || y === `!${x}`));
// Whether the two are there together, as far as the page says: a part shown on its own condition beside another shown on
// a different one may never meet it, so that is not known.
const together = (a, b) => !never(a, b) && (!a.when.length || !b.when.length || [...a.when].sort().join() === [...b.when].sort().join());

export function placementFindings(root, guards = [], { entryOf = () => null, touched = null } = {}) {
  const out = [];
  const held = guards.filter((g) => isPlacement(g) && !g.retired);
  if (!held.length) return out;
  // Whether a part is the one a rule names: true, false, or null where a prop it turns on is not known.
  const is = (n, component, props) => {
    if (!n.name || norm(n.name) !== norm(component)) return false;
    let sure = true;
    for (const [p, v] of Object.entries(props ?? {})) {
      const entry = entryOf(component), [cp, cv] = asCode(entry, p, v);
      const keys = [...new Set([norm(cp), norm(p), ...Object.entries(entry?.props ?? {}).filter(([, e]) => norm(e?.codeName) === norm(cp)).map(([k]) => norm(k))])];
      const key = keys.find((k) => k in n.props);
      if (key) { if (norm(asCode(entry, p, n.props[key])[1]) !== norm(cv)) return false; if (n.unsure.has(key)) sure = false; continue; }
      if (n.open || keys.some((k) => n.unsure.has(k))) { sure = false; continue; }
      const e = Object.entries(entry?.props ?? {}).find(([k, x]) => norm(k) === norm(p) || norm(x?.codeName) === norm(cp))?.[1];
      if (e?.default === undefined || e.default === null) { if (norm(cv) !== 'false') return false; continue; }
      if (norm(asCode(entry, p, e.default)[1]) !== norm(cv)) return false;
    }
    return sure ? true : null;
  };
  const label = (n) => `${n.name ?? `<${n.tag}>`}${n.text && !/[{}`$]/.test(n.text) ? ` "${flat(n.text).slice(0, 40)}"` : ''}`;
  const why = (g) => (g.rule ? ` (the team's rule: "${flat(g.rule).replace(/[.]$/, '')}")` : '');
  const say = (g, x, y, message) => {
    // Said where the later of the two stands; on an edit, where the edit touched one of them.
    const edited = (n) => { for (let i = n.line; i <= n.to; i++) if (touched.has(i)) return true; return false; };
    const at = [y, x].sort((p, q) => (q.line ?? 0) - (p.line ?? 0)).find((n) => !touched || edited(n));
    if (!at) return;
    out.push({ guard: g, message: `${message}${why(g)}`, ...(at.line != null ? { line: at.line } : at.path != null ? { path: at.path } : {}) });
  };
  const isAction = (n) => ACTION.test(n.name ?? n.tag ?? '') || norm(n.props.role) === 'button';
  const divides = (n) => /divider|separator|spacer/i.test(n.name ?? n.tag ?? '') || /^hr$/i.test(n.tag ?? '');
  // The rows of actions in one place: each run of actions with nothing else among them.
  const runs = (list) => { const r = []; let now = null; for (const n of list) { if (isAction(n)) { if (!now) r.push(now = []); now.push(n); } else if (!divides(n)) now = null; } return r; };
  // What stands right after a part, in reading order, past any that are the other side of a condition.
  const neighbours = (list) => { const p = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { if (list.slice(i + 1, j + 1).some((n) => n.after)) break; if (together(list[i], list[j]) && list.slice(i + 1, j).every((m) => never(m, list[i]) || never(m, list[j]))) p.push([list[i], list[j]]); } return p; };

  const judge = (list, inside) => {
    for (const g of held) {
      if (g.inside && !inside.some((n) => norm(n) === norm(g.inside))) continue;
      const A = (n) => is(n, g.component, g.props), B = (n) => is(n, g.other, g.otherProps), a = who(g.component, g.props), b = g.other ? who(g.other, g.otherProps) : '';
      if (g.place === 'last' || g.place === 'first') {
        if (!g.inside && !ACTION.test(g.component)) continue;
        for (const row0 of ACTION.test(g.component) ? runs(list) : [list.filter((n) => !divides(n))]) {
          const row = g.place === 'last' ? row0 : [...row0].reverse();
          for (let i = 0; i < row.length; i++) {
            if (A(row[i]) !== true) continue;
            const off = row.slice(i + 1).find((n) => A(n) === false && together(row[i], n));
            if (off) { say(g, row[i], off, `${a} is not ${g.place} in its row: ${label(off)} is read ${g.place === 'last' ? 'after' : 'before'} it. Put it ${g.place} in the code, the order the page is read in`); break; }
          }
        }
      } else if (g.place === 'before') {
        for (const row of norm(g.component) === norm(g.other) && ACTION.test(g.component) ? runs(list) : [list]) {
          row.forEach((y, j) => {
            if (B(y) !== true || row.slice(0, j).some((n) => A(n) !== false)) return;
            const x = row.slice(j + 1).find((n) => A(n) === true && together(y, n));
            if (x) say(g, x, y, `${a} is read after ${b}. Put it before, in the code: that is the order the page is read in`);
          });
        }
      } else {
        for (const [x, y] of neighbours(list)) {
          const straight = A(x) === true && B(y) === true, turned = !g.oneWay && B(x) === true && A(y) === true;
          if (!straight && !turned) continue;
          if (g.place === 'between') say(g, x, y, `${label(x)} and ${label(y)} have no ${g.between} between them. Put a ${g.between} there`);
          else say(g, x, y, g.oneWay ? `${label(y)} comes right after ${label(x)}, which a rule of the team rules out. Put something else between them, or move one` : `${label(x)} and ${label(y)} sit side by side, which a rule of the team rules out. Put something else between them, or move one`);
        }
      }
    }
    for (const n of list) for (const l of n.lists ?? []) judge(l, n.name ? [...inside, n.name] : inside);
  };
  for (const l of root?.lists ?? []) judge(l, []);
  return out;
}

// A file as it is written, for the edit check: its components found by the names the rules use, whatever it imports them as.
export function placementsInFile(file, text, guards = [], { entryOf, touched = null } = {}) {
  const held = guards.filter((g) => isPlacement(g) && !g.retired);
  if (!held.length || !text) return [];
  let src; try { src = splitSource(file, text, { read: () => '' }); } catch { return []; }
  if (!src?.syntax || !src.markup) return [];
  // An Angular template in a file of its own writes Angular's attributes.
  const syntax = src.syntax === 'html' && /\.html?$/i.test(String(file)) && /\*ng[A-Z]|\[[\w.-]+\]\s*=|\([\w.-]+\)\s*=|@(?:if|for|switch)\s*\(/.test(src.markup) ? 'angular' : src.syntax;
  const tree = parseMarkup(src.markup, { syntax, line: src.line });
  const names = [...new Set(held.flatMap(placementNames))], imports = importsOf(src.script);
  const nameOf = (n) => {
    const named = (t) => { const k = norm(t); return names.find((x) => norm(x) === k || (String(t).includes('-') && k.endsWith(norm(x)) && /^[a-z]{1,4}$/.test(k.slice(0, -norm(x).length)))) ?? null; };
    const from = importedName(imports, n.tag);
    const hit = named(n.tag) ?? (from && from !== 'default' ? named(from) : null) ?? (n.attrs ?? []).filter((a) => a.kind === 'prop' && a.value === true && String(a.raw).includes('-')).map((a) => named(a.raw)).find(Boolean) ?? null;
    // A component the rules do not name is still a part of its own, never a plain element.
    return hit ?? (/^[A-Z]/.test(n.tag) || n.tag.includes('-') && n.tag !== 'ng-container' ? n.tag : null);
  };
  return placementFindings(pageNodes({ tree, markup: src.markup, script: src.script, syntax }, { nameOf }), held, { entryOf, touched });
}
