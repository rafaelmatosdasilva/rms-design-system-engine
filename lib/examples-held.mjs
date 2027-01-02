// examples-held.mjs - the system's own examples held to the system's own rules.
//
// Guidance can say one thing and show another: a writing rule rules a word out and the next page's good example uses
// it, a sample of code does what a rule on another page forbids, two pages give two limits for one thing. An agent
// copies the example, so the wrong one is repeated on every screen built from it. Each reader here is one the engine
// already has. What is new is what they are turned on: the good examples of the whole layer, and the story and example
// files beside each component, whatever page the rule is on.
//   wording  a good example's words against the team's content guidance (content-guidance.mjs): the words in a code
//            block's markup or a story's args, and the ones quoted under a Do
//   rule     a code sample against a rule a check can hold (rule-checks.mjs reads it, lessons.mjs looks for it): a
//            component inside another, a prop value, something always there, an import, a token
//   limit    two limits for one thing, on one page or two: the same component, the same part, the same unit
//
// Neither side is called wrong. Both are quoted with where each stands, for a person to settle: the rule may be the old
// one. So none of this is an error, counts against a page or changes an exit code.
//
// Precise before complete. Left alone: an example shown as what not to do, a rule with a condition or an exception, a
// draft, a rule whose guard the team turned down, a count on one screen (a sample is not a screen), and a limit said as
// a hint ("about", "ideally") or about something only one of the two lines names.
//
//   goodExamples(e, component)                 → { code: [{ where, lang, code }], words: [{ where, line, text, component, role }] }
//   limitsIn(text, { names, component })       → [{ text, about, unit, most, n }] the limits a line gives
//   layerClashes(snap, matched, ctx, opts)     → [clash]; opts: { decisions, stories: [{ file, text, component }] }
//   storyFiles(ROOT, components)               → the story and example files beside the components, for stories
//   clashLines(clashes)                        → the lines --check-intent prints
// A clash: { kind, rule: { text, page, file, where }, example: { text, page, file, where }, says, fix }
// Pure, but for storyFiles.
import { readFileSync } from 'node:fs';
import { contentGuidance, copyFindings, textsOfMarkup, isHeld } from './content-guidance.mjs';
import { classifyRule, layerRules, fold, DRAFTED } from './rule-checks.mjs';
import { guardFindings } from './lessons.mjs';
import { blocksOf, NOT_UI, DONT_TITLE, WRONG_NOTE } from './example-system.mjs';
import { linesOf } from './intent-truth.mjs';
import { pageOwners } from './intent-layer.mjs';
import { isRow, cellsOf } from './doc-tables.mjs';
import { noteFired, uncounted } from './check-fires.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const short = (s, n = 160) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const DONT_PT = /^\s*(não|nunca|evite|evitar|incorreto|errado|mau)(?!\p{L})/iu;
const isDont = (t) => DONT_TITLE.test(t) || DONT_PT.test(t);

// ── The good examples ───────────────────────────────────────────────────────────────────────────────────────────────
// A sample without the lines it marks as wrong: a line with a wrong note on it, and what follows a comment that is one,
// up to an empty line or the next comment. Lines are emptied, never taken out, so each keeps its number.
const COMMENT = /^\s*(?:<!--|\/\/|\/\*|\{\/\*|\*)/;
function goodLines(code) {
  let wrong = false;
  return String(code ?? '').split('\n').map((l) => {
    const comment = COMMENT.test(l), said = l.replace(/^[\s<!\-/*{]+/, '');
    if (comment) wrong = WRONG_NOTE.test(l) || isDont(said);
    else if (!l.trim()) wrong = false;
    return wrong || WRONG_NOTE.test(l) ? '' : l;
  }).join('\n');
}

const DO = '(?:do|good|right|correct|faça|fazer|certo|correto|bom)';
const DO_TITLE = new RegExp(`^\\s*(?:✅|✓)?\\s*${DO}\\s*:?\\s*$`, 'iu');
const DO_LINE = new RegExp(`^\\s*(?:[-*]\\s*)?(?:(?:✅|✓)\\s*|(?:\\*\\*|__)?${DO}(?:\\*\\*|__)?\\s*:)`, 'iu');
// A line that also says what not to write: which of its quoted words is the good one is not told apart.
const BOTH = /(?<!\p{L})(?:not|never|don'?t|avoid|instead|rather|over|não|nunca|evit\p{L}*|em vez|em lugar)(?!\p{L})/iu;
const QUOTED = /"([^"\n]{2,120})"|“([^”\n]{2,120})”/g;
const quoted = (l) => (BOTH.test(l) ? [] : [...l.matchAll(QUOTED)].map((m) => m[1] ?? m[2]));
const roleFrom = (component, l) => (/button|bot(ão|ões)/i.test(`${component ?? ''} ${l}`) ? 'button' : /error|erro/i.test(l) ? 'error' : 'text');

export function goodExamples(e, component = null) {
  const code = blocksOf(e).filter((b) => !b.dont && !isDont(String(b.where ?? '')) && !NOT_UI.test(b.lang)).map((b) => ({ where: b.where, lang: b.lang, code: goodLines(b.code) }));
  const words = code.flatMap((b) => textsOfMarkup(b.code).map((t) => ({ ...t, where: b.where, line: lineWith(b.code, t.text) })));
  for (const s of e?.sections ?? []) {
    const title = String(s.title ?? '');
    if (isDont(title)) continue;
    let good = DO_TITLE.test(title), col = -1;
    for (const l of String(s.text ?? '').replace(/```[\s\S]*?```/g, '\n').split('\n')) {
      if (isRow(l)) {
        // A Do beside a Don't in a table: only the Do column is a good example.
        const cells = cellsOf(l).map((c) => String(c).trim());
        if (cells.some((c) => DO_TITLE.test(c)) && cells.some((c) => isDont(c))) { col = cells.findIndex((c) => DO_TITLE.test(c)); continue; }
        if (col >= 0) for (const text of quoted(cells[col] ?? '')) words.push({ text, component, role: roleFrom(component, cells[col]), where: title || null, line: cells[col] });
        continue;
      }
      col = -1;
      const label = l.replace(/[*_#]/g, '').trim();
      if (isDont(label.replace(/^[-✗❌\s]+/, ''))) { good = false; continue; }
      if (DO_TITLE.test(label)) { good = true; continue; }
      if (good || DO_LINE.test(l)) for (const text of quoted(l)) words.push({ text, component, role: roleFrom(component, l), where: title || null, line: l.trim() });
    }
  }
  return { code, words };
}
const lineWith = (code, text) => String(code).split('\n').find((l) => l.includes(text))?.trim() ?? text;

// A story or example file, without the stories its own name says are wrong (export const DontNest), and the words its
// stories pass as args.
const bodyFrom = (s, open) => { let d = 0; for (let i = open; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}' && !--d) return s.slice(open, i + 1); } return s.slice(open); };
const WRONG_STORY = /^(Dont|DoNot|Avoid|Incorrect|Wrong|Bad|Never|Nao|Errado|Incorreto)(?![a-z])/;
function goodStories(file, text) {
  if (/[.-](dont|bad|wrong|incorrect)\./i.test(file)) return '';
  const parts = goodLines(text).split(/^(?=export\s+(?:const|function|let)\s)/m);
  return parts.map((p) => (WRONG_STORY.test(/^export\s+(?:const|function|let)\s+(\w+)/.exec(p)?.[1] ?? '') ? p.replace(/[^\n]/g, '') : p)).join('');
}
function argWords(text, component) {
  const out = [];
  for (const m of text.matchAll(/\bargs\s*[:=]\s*\{/g)) {
    const body = bodyFrom(text, m.index + m[0].length - 1);
    for (const a of body.matchAll(/\b(label|text|title|heading|placeholder|children|description)\s*:\s*(?:'([^'\n$]+)'|"([^"\n$]+)")/g)) out.push({ text: (a[2] ?? a[3]).trim(), component, role: roleFrom(component, ''), where: null, line: a[0].trim() });
  }
  return out;
}

// Every story and example file beside the components, each with the component it shows.
export async function storyFiles(ROOT, components = {}) {
  const { storiesOf } = await import('./code-grammar.mjs');
  const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
  const out = new Map();
  for (const [component, c] of Object.entries(components)) if (c?.file) for (const s of storiesOf(ROOT, String(c.file).replace(/^\.\//, ''), read)) if (!out.has(s.file)) out.set(s.file, { file: s.file, text: s.text, component });
  return [...out.values()];
}

// ── The rules a sample of code can break ────────────────────────────────────────────────────────────────────────────
// A rule that holds only somewhere, or not always: nothing tells whether the sample is that case.
const SOMETIMES = /\b(when|whenever|if|unless|except|until|while|where|only|without|usually|generally|normally|prefer|ideally|should(?:n't| not)? usually|quando|se|salvo|exceto|excepto|a menos|enquanto|onde|so|apenas|somente|sem|normalmente|geralmente|de preferencia)\b/;
// One value ruled out in so many words, and nothing more: "Never use `tone="loud"`." rule-checks.mjs leaves it to a person
// when the code takes the value, since most such rules mean something narrower. This one cannot.
const PLAINLY = /^(?:never|do not|don'?t|avoid|nunca|nao|evite)\s+(?:(?:use|using|set|setting|usar?|defina|definir)\s+)?(?:<?[\w-]+>?\s+(?:with|com)\s+)?`?:?([\w-]+)\s*=\s*["']([\w-]+)["']`?(?:\s+(?:on|in|em|no|na)\s+(?:an?\s+|the\s+|um\s+|uma\s+)?`?<?[\w-]+>?`?)?\s*[.!]?$/i;
const HELD = new Set(['props', 'requires', 'pairing', 'import', 'value']);

function guardOf(r, component, ctx) {
  const t = fold(r.text), about = r.under ?? component;
  if (SOMETIMES.test(t.replace(/\bwithout an? \S+/g, (m) => (/\b(never|do not|don'?t)\b/.test(t) ? '' : m)))) return null;
  // Read again with no page: a page whose own example goes against its rule is what is looked for here, not a sign that
  // the rule means something else.
  let g = classifyRule(r.text, { component: about, under: r.under ?? null }, ctx).guard ?? null;
  const plain = PLAINLY.exec(t);
  const named = ctx.names.find((n) => norm(n).length > 2 && norm(t).includes(norm(n)));
  if (!g && plain && (named ?? about)) {
    const c = named ?? about, p = Object.keys(ctx.components[c]?.props ?? {}).find((k) => norm(k) === norm(plain[1]));
    if (p) g = { kind: 'props', component: c, props: { [p]: plain[2] } };
  }
  if (!g || !HELD.has(g.kind)) return null;
  // A colour or a size by hand, and a value the prop does not take, are the page's own checks' already.
  if (g.kind === 'value' && !String(g.value).startsWith('--')) return null;
  if (g.kind === 'props' && Object.entries(g.props).some(([p, v]) => { const o = ctx.components[g.component]?.props?.[p]?.options; return o?.length && !o.some((x) => norm(x) === norm(v)); })) return null;
  return g;
}

// What the sample does, in a few words, from the guard it meets.
const does = (g) => g.kind === 'pairing' ? `puts ${g.child} inside ${g.parent}`
  : g.kind === 'requires' ? `leaves out ${g.component}'s ${g.slot ? `${g.slot} slot` : `\`${g.prop}\``}`
  : g.kind === 'props' ? `sets ${Object.entries(g.props).map(([k, v]) => `\`${k}="${v}"\``).join(' and ')} on ${g.component}`
  : g.kind === 'import' ? `imports from \`${g.from}\`` : `writes \`${g.value}\``;

// ── Two limits for one thing ────────────────────────────────────────────────────────────────────────────────────────
// A line is read only when every word of it is known or can be held to be the same in the other line: what is left once
// the limit, the unit and the words of any sentence are taken off ("mobile", "primary") is part of what it is about.
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
const N = `(\\d+|${Object.keys(NUMBERS).join('|')})`;
const UNITS = { word: 'words?|palavras?', character: 'characters?|chars?|caracter(?:e|es)?', line: 'lines?|linhas?', item: 'items?|itens', option: 'options?|opc(?:ao|oes)', action: 'actions?|ac(?:ao|oes)', button: 'buttons?|bot(?:ao|oes)', step: 'steps?|passos?', column: 'columns?|colunas?', tab: 'tabs?|separadores?|abas?', sentence: 'sentences?|frases?' };
const UNIT = `(${Object.values(UNITS).join('|')})`;
const BOUNDS = [
  // over: the number itself is past the limit ("under 5 words" is 4 at most).
  { most: true, re: `(?:at most|no more than|never more than|not more than|up to|(?:a )?maximum(?: of)?|max(?: of)?|no maximo(?: de)?|ate|nao mais (?:de|do que)|um maximo de)` },
  { most: true, over: true, re: '(?:under|fewer than|less than|menos de)' },
  { most: false, re: '(?:at least|(?:a )?minimum(?: of)?|no fewer than|no less than|pelo menos|no minimo(?: de)?|um minimo de)' },
].map((b) => ({ ...b, re: new RegExp(`\\b${b.re} ${N} ${UNIT}\\b`, 'g') }));
const PARTS = { label: 'labels?|rotulos?|etiquetas?', title: 'titles?|headings?|titulos?', description: 'descriptions?|descric(?:ao|oes)', message: 'messages?|mensage(?:m|ns)', hint: 'hints?|helper texts?|textos? de ajuda', placeholder: 'placeholders?', text: 'texts?|copy|textos?' };
const SOFT = /\b(about|around|roughly|ideally|aim|usually|recommended|preferably|approximately|cerca|aproximadamente|idealmente|normalmente|recomendad\w*|de preferencia|example|exemplo)\b/;
const SMALL = new Set(('a an the its it this that is are be to of in on with and or has have having must should shall can may keep use write limit each every any all always never not do long short than '
  + 'o a os as um uma e ou de do da dos das em no na nos nas com ter tem deve devem cada todos todas sempre nunca use mantenha limite seu sua seus suas').split(' '));

export function limitsIn(text, { names = [], component = null } = {}) {
  const out = [];
  for (const s of String(text ?? '').replace(/\b(e\.g|i\.e|max|min)\./gi, '$1').split(/(?<=[.!?])\s+|\n/)) {
    const t = fold(s).replace(/[`*_"“”]/g, ' ').replace(/^\s*[-•]\s*/, '').replace(/\s+/g, ' ').trim();
    if (!t || SOFT.test(t)) continue;
    const hits = BOUNDS.flatMap((b) => [...t.matchAll(b.re)].map((m) => ({ ...b, m })));
    // One limit a sentence, and no other number in it: a range or a second case is not read.
    if (hits.length !== 1 || (t.match(/\d+/g) ?? []).length > (/\d/.test(hits[0].m[1]) ? 1 : 0)) continue;
    const { m, most, over } = hits[0], n = (NUMBERS[m[1]] ?? Number(m[1])) - (over ? 1 : 0);
    const unit = Object.keys(UNITS).find((k) => new RegExp(`^(?:${UNITS[k]})$`).test(m[2]));
    let rest = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`, part = null;
    // What it is about: the component it names, else its page's. Two components named is a line about both.
    const said = [...new Set(names.filter((c) => norm(c).length > 2))].filter((c) => {
      const spaced = fold(String(c).replace(/([a-z0-9])([A-Z])/g, '$1 $2')).replace(/[-_]/g, ' ');
      const re = new RegExp(`(?<![\\w-])(?:${spaced.split(' ').join('[ -]?')})s?(?![\\w-])`, 'g');
      if (!re.test(rest)) return false;
      rest = rest.replace(re, ' ');
      return true;
    });
    if (said.length > 1) continue;
    for (const [k, w] of Object.entries(PARTS)) { const re = new RegExp(`\\b(?:${w})\\b`, 'g'); if (re.test(rest)) { part = part ? `${part}+${k}` : k; rest = rest.replace(re, ' '); } }
    const left = [...new Set((rest.match(/[a-z0-9-]+/g) ?? []).filter((w) => !SMALL.has(w)))].sort();
    const about = said[0] ?? component;
    if (!about && !part) continue;
    out.push({ text: s.replace(/^\s*[-*•]\s*/, '').trim(), about: [norm(about), part ?? '', ...left].join('|'), unit, most, n });
  }
  return out;
}

// A person's or a product's name keeps its capitals in any case ("Acme Bank"). A word the pages never write in small
// letters is taken for one, so the case of such a text is not held. The pages are read only once a text asks.
function namesIn(pages) {
  let text = null;
  const small = new Map();
  const written = (w) => {
    text ??= JSON.stringify(pages);
    if (!small.has(w)) small.set(w, new RegExp(`(?<![\\p{L}\\p{N}@/._-])${w}(?![\\p{L}\\p{N}@/_-])`, 'u').test(text));
    return small.get(w);
  };
  return (said) => (String(said).match(/\p{Lu}\p{Ll}{2,}/gu) ?? []).some((w) => !written(w.toLowerCase()));
}

// ── The layer ───────────────────────────────────────────────────────────────────────────────────────────────────────
export function layerClashes(snap, matched, ctx, { decisions = {}, stories = [] } = {}) {
  const out = [], seen = new Set();
  const push = (x) => { const k = [x.kind, x.rule.text, x.rule.file, x.example.file, x.example.text].join('|'); if (!seen.has(k)) { seen.add(k); out.push(x); } };
  const owner = pageOwners(matched);
  const pages = (snap?.entities ?? []).filter((e) => e.kind !== 'token');
  const place = (e, where) => ({ page: e.name ?? null, file: e.file ?? null, where: where ?? null });

  // Every good example, with where it stands.
  const samples = [], words = [];
  for (const e of pages) {
    const g = goodExamples(e, owner.get(e) ?? null);
    for (const c of g.code) samples.push({ code: c.code, at: place(e, c.where) });
    for (const w of g.words) words.push({ ...w, at: place(e, w.where) });
  }
  for (const s of stories) {
    const code = goodStories(s.file, s.text), at = { page: null, file: s.file, where: null };
    samples.push({ code, at });
    for (const w of [...textsOfMarkup(code).map((t) => ({ ...t, line: lineWith(code, t.text) })), ...argWords(code, s.component)]) words.push({ ...w, at });
  }

  // 1. The words of each, against the team's own writing rules.
  const { rules } = contentGuidance({ entities: pages.map((e) => ({ ...e, rules: (e.rules ?? []).filter((r) => !drafted(r)) })) });
  const held = rules.filter(isHeld), fileOf = new Map(pages.map((e) => [e.name ?? e.file, e.file]));
  const isName = namesIn(pages), told = new Set();
  for (const w of words) for (const f of uncounted(() => copyFindings([w], held))) {
    if (f.kind === 'case' && isName(w.text)) continue;
    // Many pages ask for the same thing: one example is shown once, beside the first line that asks it.
    const k = [f.kind, f.message.replace(f.page ?? 'the content guidance', ''), w.at.file, w.at.where, w.line ?? w.text].join('|');
    if (told.has(k)) continue;
    told.add(k);
    push({ kind: 'example-wording', rule: { text: f.rule, page: f.page, file: fileOf.get(f.page) ?? null, where: null }, example: { text: w.line ?? w.text, ...w.at }, says: f.message, fix: 'Change the words of the example, or change the rule if the example is right.' });
  }

  // 2. Each sample of code, against the rules a check can hold, whatever page they are on.
  const guards = [];
  for (const [e, r] of layerRules(snap, matched, ctx, { decisions })) for (const x of r.rules) {
    if (x.answer === 'no') continue;
    const g = guardOf(x, owner.get(e) ?? null, ctx);
    if (g) guards.push({ g, rule: { text: x.text, ...place(e, 'Rules') } });
  }
  for (const s of samples) {
    const lines = s.code.split('\n'), all = new Set(lines.map((_, i) => i + 1));
    for (const { g, rule } of guards) for (const f of guardFindings(s.code, all, [{ ...g, rule: rule.text }])) {
      const text = lines[f.line - 1]?.trim() ?? '';
      // A sample cut short ("<TileOne …>") does not show all it sets.
      if (!text || (g.kind === 'requires' && /\.\.\.|…/.test(text))) continue;
      push({ kind: 'example-rule', rule, example: { text, ...s.at }, says: `The example ${does(g)}.`, fix: 'Change the example, or change the rule if the example is right.' });
    }
  }

  // 3. The limits the pages give, each held to the others about the same thing.
  const limits = pages.flatMap((e) => linesOf({ ...e, mistakes: [], whenNotToUse: [], rules: (e.rules ?? []).filter((r) => !drafted(r)), sections: (e.sections ?? []).filter((s) => !isDont(String(s.title ?? ''))) })
    .flatMap(({ where, text }) => limitsIn(text, { names: ctx.names, component: owner.get(e) ?? null }).map((l) => ({ ...l, at: place(e, where) }))));
  limits.forEach((b, i) => {
    const a = limits.slice(0, i).find((x) => x.about === b.about && x.unit === b.unit && (x.most === b.most ? x.n !== b.n : x.most ? x.n < b.n : x.n > b.n));
    if (!a) return;
    const said = (l) => `${l.n} ${l.most ? 'at most' : 'at least'}`;
    push({ kind: 'two-limits', rule: { text: a.text, ...a.at }, example: { text: b.text, ...b.at }, says: `One line gives ${said(a)}, the other ${said(b)}, for the same thing.`, fix: 'Settle which one holds, and write it in one place.' });
  });
  return noteFired('examples-held.mjs', out);
}
const drafted = (r) => !!r?.draftOf || DRAFTED.test(String(r?.text ?? r));

// ── What a person reads ─────────────────────────────────────────────────────────────────────────────────────────────
const TITLES = { 'example-wording': 'An example uses words a rule rules out', 'example-rule': 'An example does what a rule forbids', 'two-limits': 'Two limits for the same thing' };
const placeSaid = (p) => [p.page && p.file ? `${p.page} (${p.file})` : p.page ?? p.file, p.where].filter(Boolean).join(' · ');
export function clashLines(clashes = [], { max = 20 } = {}) {
  if (!clashes.length) return [];
  const out = [`⚖️  ${clashes.length} place${clashes.length === 1 ? '' : 's'} where the guidance says one thing and shows another, for a person to settle (advice, no page fails for it):`];
  for (const c of clashes.slice(0, max)) {
    const limit = c.kind === 'two-limits';
    out.push('', `  ${TITLES[c.kind]}`, `     ${limit ? 'One says ' : 'The rule  '} "${short(c.rule.text)}"  ${placeSaid(c.rule)}`, `     ${limit ? 'One says ' : 'The example'} "${short(c.example.text)}"  ${placeSaid(c.example)}`, `     ${c.says}`, `     → ${c.fix}`);
  }
  if (clashes.length > max) out.push('', `  … and ${clashes.length - max} more`);
  return out;
}
