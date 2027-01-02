// content-guidance.mjs - a team's words about its words, read from its intent layer, and the copy held to them.
//
// The engine checked copy only against the system's own writing rules (writing-formats.mjs, case-check.mjs). A team
// also writes how its product speaks: the voice, the terms to use and the ones to avoid, how an error, an empty state or
// a button is worded. That guidance lives in its intent layer, on a page of its own (Content, Voice and tone, Writing,
// Terminology) or a section of one, and nothing held the copy to it but a person reading every screen.
//
// Here each line of that guidance a check can hold becomes a rule, in the team's own words and with the page it came
// from, the same way for any team. What a check cannot hold is listed as such, never guessed into a rule.
//
//   contentGuidance(intent)        → { rules: [{ kind, text, page, … }], unread: [{ text, page }] }
//   copyFindings(texts, rules)     → [{ kind, text, component, message, rule, page }]
//   copyNotes(texts, rules)        → the same shape, for what a person decides: never a finding
//   textsOfTree(tree)              → [{ text, component, role }]: a composition's words, each with what shows it
//
// The kinds a line becomes:
//   term    a word or phrase to avoid, with the one to say instead when the line gives it ("Use sign in, not log in")
//   mark    a mark to leave out (an exclamation mark, an emoji, an ampersand, a full stop at the end of a button), found
//           in the copy as the mark itself, never by its name
//   verb    a button starts with a verb
//   blame   an error never blames the person
//   case    words in sentence case (or title case)
// A line written in Portuguese (European or Brazilian) gives the same rules, read by the same grammar (LANGS). In both, a
// word to avoid is taken only when it is quoted: "avoid jargon" and "evite frases longas" describe a kind of writing, and
// no check can hold it. A line is read whole or not at all: one with a part the grammar does not know (a condition, an
// exception) is unread, so nothing is held that the line does not say.
// A table of words (the word, whether to use it, what to say instead, when) gives a term a row, each with its condition,
// wherever it stands in the intent layer: word-list.mjs reads it and says where a row holds.
// Pure: nothing is read or written here.
import { noteFired } from './check-fires.mjs';
import { isRow, cellsOf, plainWords, rowLine, RULE } from './doc-tables.mjs';
import { ABOUT_WORDS, PARTS, heldOn, partOf, plain, readWordList, says } from './word-list.mjs';

// Every line a page about words holds: its rules, its mistakes, and its sections' lines.
// rows: the table rows read elsewhere, each as its line, left out whole.
function linesOf(e, rows = new Set()) {
  const out = [], own = (l) => { const t = isRow(l) ? rowLine(cellsOf(l)) : String(l).replace(/^\s*[-*•]\s*/, '').trim(); return !(l.includes('|') && RULE.test(l)) && !(rows.size && (rows.has(plainWords(t)) || rows.has(rowLine(cellsOf(l))))) ? [t] : []; };
  const pageAbout = ABOUT_WORDS.test(`${e.name ?? ''} ${e.kind ?? ''}`);
  if (pageAbout) for (const r of e.rules ?? []) out.push(...own(String(r.text ?? r)));
  if (pageAbout) for (const m of e.mistakes ?? []) out.push(m);
  for (const s of e.sections ?? []) if (pageAbout || ABOUT_WORDS.test(s.title ?? '')) for (const l of String(s.text ?? '').split(/\n+/).flatMap(own)) out.push(...l.split(/(?<=\.)\s+(?=\p{Lu})/u));
  return out.map((l) => String(l).replace(/^\s*[-*•]\s*/, '').trim()).filter((l) => l.length > 3);
}
// The page's tables of words as rules. A component's own list holds for that component alone (of).
function listsOf(e) {
  const page = e.name ?? e.file ?? null, about = ABOUT_WORDS.test(`${e.name ?? ''} ${e.kind ?? ''}`);
  const read = (e.wordLists ?? []).map((table) => ({ table, page, url: e.url ?? null, ...readWordList(table, { page, url: e.url ?? null, about, lineOf: rowLine }) })).filter((l) => l.columns);
  if (e.layer === 'components' && e.name) for (const l of read) for (const r of l.rules) r.of = e.name;
  return read;
}

// A line with each quoted term set aside, so nothing inside the quotes is read as part of the sentence: "⟦0⟧" stands for
// the first. An apostrophe inside a word closes nothing ("can't").
const TERM = '⟦\\d+⟧';
function setAside(line) {
  const terms = [];
  const keep = (_, d, q) => `⟦${terms.push((d ?? q).trim().replace(/(?<=[\p{L}\p{N}])[,;:.]+$/u, '')) - 1}⟧`;
  // A mark shown after its name, "ampersand (&)", says it twice.
  const text = line.replace(/[⟦⟧]/g, '').replace(/ \((["']?)(?:[&!?;…]|\.{3})\1\)/g, '').replace(/"([^"]{1,60})"|(?<![\p{L}\p{N}])'((?:[^'"]|(?<=\p{L})'(?=\p{L})){1,60})'(?!\p{L})/gu, keep);
  return { text: text.replace(/\s+/g, ' ').trim(), terms };
}

// The marks a rule can be about: what each language calls it, and how it is found in the copy.
const MARKS = {
  exclamation: { said: 'an exclamation mark', en: 'exclamation (?:marks?|points?)', pt: 'pontos? de exclamação', sign: /^!$/, find: /[!！¡]/ },
  question: { said: 'a question mark', en: 'question marks?', pt: 'pontos? de interrogação', sign: /^\?$/, find: /[?？¿]/ },
  emoji: { said: 'an emoji', en: 'emojis?', pt: 'emojis?', find: /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|[0-9#*]\uFE0F?\u20E3|[❤☺]/u },
  ampersand: { said: 'an ampersand', en: 'ampersands?|&(?: (?:signs?|symbols?))?', pt: 'e comercial|(?:(?:sina(?:l|is)|símbolos?) )?&', sign: /^&$/, find: /&/ },
  semicolon: { said: 'a semicolon', en: 'semicolons?', pt: 'ponto e vírgula|pontos e vírgulas?', sign: /^;$/, find: /;/ },
  ellipsis: { said: 'an ellipsis', en: 'ellips[ie]s', pt: 'reticências', sign: /^(?:…|\.{3})$/, find: /…|\.{3}/ },
  'full stop': { said: 'a full stop at its end', en: 'full stops?|periods?', pt: 'ponto final|pontos finais', sign: /^\.$/, find: /(?<![.…])\.\s*$/ },
};
const signOf = (term) => Object.keys(MARKS).find((k) => MARKS[k].sign?.test(term)) ?? null;

// The words each language writes a rule in. The grammar below is one, so a line gives the same rule in both.
const LANGS = [{
  id: 'en',
  avoid: "(?:avoid|(?:do not|don'?t|never) (?:use|say|write|add|include|put|insert))(?: (?:using|saying|writing|adding|the use of))?",
  omit: 'no|omit|leave out|leave off|remove|drop', end: "(?:(?:do not|don'?t|never) end|avoid ending)", endWith: '(?:with|in|on)',
  say: '(?:use|say|write|prefer|choose|try)', not: "(?:(?:,|,? (?:and|but)) (?:not|never|(?:do not|don'?t|never) (?:use|say|write))|,? (?:not|over|instead of|rather than)| \\((?:not|never|instead of|rather than))", instead: 'instead of', favour: 'in favou?r of', atEnd: 'instead',
  what: '(?:the )?(?:(?:words?|terms?|phrases?|expressions?) )?', lead: '(?:like|such as|for example|including)', and: '(?:and|or|nor)', art: '(?:(?:an?|any|the|all) )?',
  has: "(?:(?:(?:should|must|do|does|can) not|shouldn't|mustn't|don't|doesn't|can't|cannot|(?:(?:should|must) )?never) (?:have|use|take|include|contain|carry|need|get|end)s?(?: (?:with|in|on))?|(?:have|has|uses?|takes?|needs?|ends? (?:with|in|on)) no)",
  banned: "(?:are|is)(?: not|n't| never) (?:used|allowed|needed)", ends: /\bends?\b/, stop: 'at the end', of: 'of', at: '(?:in|on|within|inside)', to: '(?:to|from)',
  because: '(?:because|since)', it: '(?:as|it|they|these|this|that|which)',
  condition: /\b(?:when|if|unless|except|exceptions?|until|where|only (?:in|on|for)|sense|meaning|sparingly)\b/i,
  descr: /^(?:an?|the|your|our|their|to|in|for)\s/i,
  det: '(?:(?:an?|the|any|all|your|our) )?', ...PARTS.en,
  all: '(?:(?:ui|interface|product|app|site|website)(?: (?:copy|text|writing|content))?|copy|text|writing|content)',
}, {
  id: 'pt',
  avoid: '(?:evit(?:e|a|ar|em)|(?:não|nunca|jamais) (?:se (?:deve )?)?(?:us(?:e|a|ar|em)|utiliz(?:e|a|ar|em)|dig(?:a|am)|diz(?:er)?|escrev(?:a|e|er|am)|prefir(?:a|am)|prefer(?:e|ir)|coloque|ponha|inclua|adicione|acrescente))(?: (?:usar|dizer|escrever|utilizar|o uso de))?',
  omit: 'sem|nada de|nenhum|omita|retire|remova|dispense', end: '(?:não|nunca|jamais) (?:termin(?:e|a|ar|em)|acab(?:e|a|ar|em))', endWith: '(?:com|em|por)',
  say: '(?:us(?:e|a|ar|em)|utiliz(?:e|a|ar|em)|dig(?:a|am)|diz(?:er)?|escrev(?:a|e|er|am)|prefir(?:a|am)|prefer(?:e|ir))', not: '(?:(?:,(?: e)?| e| mas) (?:não|nunca)(?: (?:use|utilize|diga|escreva))?|,? (?:em vez de|em lugar de|no lugar de|ao invés de)| \\((?:não|nunca|em vez de))', instead: '(?:em vez de|em lugar de|no lugar de|ao invés de)', favour: 'a favor de', atEnd: '(?:em vez disso|em seu lugar|antes)',
  what: '(?:(?:a|as|o|os) )?(?:(?:palavras?|termos?|express(?:ão|ões)|frases?) )?', lead: '(?:como|tais como|por exemplo|incluindo)', and: '(?:e|ou|nem)', art: '(?:(?:uma?|o|os|a|as|qualquer|quaisquer) )?',
  has: '(?:não|nunca|jamais) (?:(?:devem?|podem?) )?(?:tem|têm|ter|levam?|levar|usam?|usar|incluem?|incluir|contêm|contém|conter|terminam?|terminar|acabam?|acabar)(?: (?:com|em|por))?',
  banned: '(?:não|nunca) (?:se (?:usam?|utilizam?)|(?:são|é) (?:usad|utilizad|permitid)[oa]s?)', ends: /(?:termin|acab)/, stop: '(?:no fim|no final|ao fim)', of: 'd[eoa]s?', at: '(?:em|no|na|nos|nas)', to: '(?:aos?|às?|dos?|das?)',
  because: '(?:porque|pois|já que)', it: '(?:pois|que|isso|isto)',
  condition: /(?<!\p{L})(?:quando|se|exceto|excepto|exceção|salvo|a não ser|a menos|até|onde|só (?:em|n[oa]s?)|sentido|em vez)(?!\p{L})/iu,
  descr: /^(?:uma?|o|a|os|as|em|para|n[oa]s?)\s/i,
  det: '(?:(?:uma?|o|a|os|as|todos os|qualquer) )?', ...PARTS.pt,
  all: '(?:(?:textos? d[ao] )?(?:interface|produto|aplicação|aplicativo|app|site)|textos?|conteúdos?|escrita)',
}].map((l) => {
  const mark = `${l.art}(?:${Object.values(MARKS).map((m) => m[l.id]).join('|')})`;
  const list = (item) => `${item}(?:(?:, ?(?:${l.and} )?| ?/ ?| ${l.and} )${item})*`;
  const term = `${l.what}${TERM}`, items = list(`(?:${term}|${mark})`), terms = list(term);
  const place = list(`(?:${l.det}(?:${l.button}|${l.link}|${l.error}))`);
  const re = (source) => new RegExp(source, 'iu');
  return { ...l, re: {
    mark: Object.entries(MARKS).map(([k, m]) => [k, new RegExp(`(?<!\\p{L})(?:${m[l.id]})(?!\\p{L})`, 'iu')]),
    // What to leave out: words and marks after "avoid", marks (and quoted words) after "no".
    avoided: re(`^(?:${l.avoid}|${l.omit}) (?:[^⟦".;:]{0,60}? ?${l.lead},? |[^⟦".;:]{1,40}: )?(${items})(?![\\p{L}⟦])(.*)$`),
    preferred: re(`^${l.say} (.+?)${l.not} (${items})(?![\\p{L}⟦])(.*)$`),
    swapped: re(`^${l.instead} (${items}), ${l.say} (.+)$`),
    subject: re(`^(${place}) (${l.has}) (${list(mark)})(?!\\p{L})(.*)$`),
    ended: re(`^${l.end} (${place}) ${l.endWith} (${list(mark)})(?!\\p{L})(.*)$`),
    banned: re(`^(${list(mark)}) ${l.banned}(?!\\p{L})(.*)$`),
    // What may follow it.
    stop: re(`^ ${l.stop}(?: ${l.of} (${place}))?(?!\\p{L})`),
    at: re(`^ (?:${l.at}) ([^⟦,;:.()–—]+?)(?=$|[,;:.(–—]| - | ${l.because}(?!\\p{L})| ${l.and} ${l.say}(?!\\p{L}))`),
    to: re(`^ (?:${l.to}) (${place})(?!\\p{L})`),
    use: re(`^(?:[,;:.–—( -])*(?:${l.and} )?(?:${l.atEnd},? )?(?:${l.say}|${l.favour}) (.+)$`),
    why: re(`^(?: ?\\((?=[^()]*\\)$)|[:.;–—]| [–—-]| ${l.because} |, ?(?:${l.because}|${l.it}) )[^⟦"]*$`),
    only: re(`^${terms}$`), atEnd: re(` ${l.atEnd}$`),
    parts: ['button', 'link', 'error'].map((k) => [k, re(`(?<!\\p{L})(?:${l[k]})(?!\\p{L})`)]),
    place: re(`^${place}$`), all: re(`^${l.det}${l.all}$`),
  } };
});

// The word to say: the one quoted, or a few words that are not a description of one ("a clearer word"). undefined when
// more is said about it than the word, which no check can hold.
function toSay(text, l, terms) {
  const t = text.trim().replace(/[.)\s]+$/, '').replace(l.re.atEnd, '').trim();
  if (t.includes('⟦')) return l.re.only.test(t) ? terms[Number(/⟦(\d+)⟧/.exec(t)[1])] : undefined;
  if (l.condition.test(t)) return undefined;
  return t && t.split(' ').length <= 4 && !/[,;:."]/.test(t) && !l.descr.test(t) ? t : null;
}

// Where a rule about a mark holds: the parts it names, null for everywhere, undefined for a place no check can tell.
const partsIn = (text, l) => l.re.parts.filter(([, r]) => r.test(text)).map(([k]) => k);
const placeOf = (text, l) => l.re.place.test(text) ? partsIn(text, l) : l.re.all.test(text) ? null : undefined;

// What follows the words to leave out: { use, on, end }, or null when any of it is more than the grammar knows.
function restOf(text, l, terms, marks) {
  const out = { use: null, on: null, end: false };
  let s = text.replace(/[.!\s]+$/, '').replace(/^,? etc$/i, ''), m;
  if (marks && (m = l.re.stop.exec(s))) { out.end = true; if (m[1]) out.on = partsIn(m[1], l); s = s.slice(m[0].length); }
  if (marks && (m = l.re.to.exec(s))) { out.on = partsIn(m[1], l); s = s.slice(m[0].length); }
  else if ((m = l.re.at.exec(s)) && !l.condition.test(m[1])) {
    if (marks) { out.on = placeOf(m[1], l); if (out.on === undefined) return null; }
    s = s.slice(m[0].length);
  }
  if (!s) return out;
  if ((m = l.re.use.exec(s))) { out.use = toSay(m[1], l, terms); return out.use === undefined ? null : out; }
  return l.re.why.test(s) && !l.condition.test(s) ? out : null;
}

// The words or the marks a line leaves out → its rule. One that names both is not one rule, and is left unread.
function leftOut(items, rest, l, terms, given = {}) {
  const said = [...items.matchAll(/⟦(\d+)⟧/g)].map((m) => terms[Number(m[1])]).filter(Boolean);
  const named = l.re.mark.map(([k, r]) => [k, r.exec(items)?.index ?? -1]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  const marks = [...named, ...said.map(signOf).filter(Boolean)], words = said.filter((w) => !signOf(w));
  if (!marks.length === !words.length) return null;
  const r = restOf(rest, l, terms, marks.length > 0);
  if (!r) return null;
  const use = given.use ?? r.use, on = given.on ?? r.on;
  if (marks.length) return { kind: 'mark', marks: [...new Set(marks)], on, use, end: r.end || !!given.end };
  const avoid = words.filter((w) => w !== use);
  return avoid.length ? { kind: 'term', avoid, use } : null;
}

function wordsOrMarks(text, terms, l) {
  let m;
  if ((m = l.re.preferred.exec(text))) {
    const use = toSay(m[1], l, terms);
    return use === undefined ? null : leftOut(m[2], m[3].replace(/^\)/, ''), l, terms, { use });
  }
  if ((m = l.re.swapped.exec(text))) {
    const use = toSay(m[2], l, terms);
    return use === undefined ? null : leftOut(m[1], '', l, terms, { use });
  }
  if ((m = l.re.ended.exec(text))) return leftOut(m[2], m[3], l, terms, { on: partsIn(m[1], l), end: true });
  if ((m = l.re.avoided.exec(text))) return leftOut(m[1], m[2], l, terms);
  if ((m = l.re.subject.exec(text))) return leftOut(m[3], m[4], l, terms, { on: partsIn(m[1], l), end: l.ends.test(m[2]) });
  if ((m = l.re.banned.exec(text))) return leftOut(m[1], m[2], l, terms);
  return null;
}

// One line → a rule, or null when no check can hold it.
export function ruleOf(line) {
  const t = plain(line).trim(), { text, terms } = setAside(t);
  for (const l of LANGS) { const r = wordsOrMarks(text, terms, l); if (r) return r; }
  if (/\bbuttons?\b[^.]*\b(start|starts|begin|begins|open|opens)\s+with\s+a\s+verb\b|\bbutton labels?\s+(are|is)\s+(a\s+)?verbs?\b|\bbuttons?\s+(are|is)\s+(a\s+)?verbs?\b/i.test(t) && !/\b(?:not|never|don'?t|shouldn'?t)\s+(?:start|begin|open)\b/i.test(t)) return { kind: 'verb' };
  if (/\berrors?\b[^.]*\b(never|don'?t|do not)\s+blame\b/i.test(t) || /\bnever\s+blame\b[^.]*\b(person|user|reader)\b/i.test(t)) return { kind: 'blame' };
  // Written as the case to use, never merely spoken of ("title case is hard to keep").
  const asks = (c) => new RegExp(`\\b(?:uses?|using|should|must|write|written|set|in|prefer|apply|follow(?:s|ing)?)\\b[^.]*\\b${c}[\\s-]case\\b`, 'i').test(t);
  const ruledOut = /\bnot\b|\bnever\b|\bavoid\b|\bdon'?t\b/i;
  if (asks('sentence') && !new RegExp(`(?:${ruledOut.source})[^.,;]*\\bsentence[\\s-]case\\b`, 'i').test(t)) return { kind: 'case', case: 'sentence' };
  if (asks('title') && !ruledOut.test(t)) return { kind: 'case', case: 'title' };
  return portugueseRuleOf(t);
}

// The verb, the blame and the case, from a line written in Portuguese. \b knows no accented letter, so words are
// bounded by \p{L}.
const pt = (source) => new RegExp(source.replaceAll('<<', '(?<![\\p{L}])').replaceAll('>>', '(?![\\p{L}])'), 'iu');
const VERB = [
  pt('<<bot(?:ão|ões)>>[^.]*?<<(?:come[cç]|inici|abr)\\p{L}*\\s+(?:sempre\\s+)?(?:com|por)\\s+(?:um\\s+)?verbos?>>'),
  pt('<<(?:rótulos?|textos?|etiquetas?)\\s+d[oe]s?\\s+bot(?:ão|ões)\\s+(?:é|são)\\s+(?:um\\s+)?verbos?>>'),
];
const NOT_VERB = pt('<<(?:não|nunca)\\s+(?:devem?\\s+)?(?:come[cç]|inici|abr|é>>|são>>)');
const NO_BLAME = [
  pt('<<erros?>>[^.]*?<<(?:não|nunca|jamais)\\s+(?:devem?\\s+)?culp\\p{L}+'),
  pt('<<(?:não|nunca|jamais)\\s+culp\\p{L}+[^.]*?<<(?:pessoas?|utilizador(?:es)?|usuári[oa]s?|leitor(?:es)?|quem)>>'),
];
const SENTENCE_CASE = [
  pt('<<maiúsculas?>>[^.]*?<<(?:apenas|só|somente)>>[^.]*?<<(?:primeira\\s+(?:palavra|letra)|in[ií]cio\\s+d[ae]\\s+frase)>>'),
  pt('<<(?:apenas|só|somente)\\s+(?:n?a\\s+)?primeira\\s+(?:palavra|letra)>>[^.]*?<<maiúsculas?>>'),
  pt('<<capitalização\\s+de\\s+frase>>'),
];
const TITLE_CASE = [
  pt('<<maiúsculas?>>[^.]*?<<em\\s+(?:todas\\s+as\\s+palavras|cada\\s+palavra)>>'),
  pt('<<(?:todas\\s+as\\s+palavras|cada\\s+palavra)>>[^.]*?<<maiúsculas?>>'),
];
const NEGATED = pt('<<(?:não|nunca|jamais|evite|evitar)>>');

function portugueseRuleOf(t) {
  if (VERB.some((r) => r.test(t)) && !NOT_VERB.test(t)) return { kind: 'verb' };
  if (NO_BLAME.some((r) => r.test(t))) return { kind: 'blame' };
  if (NEGATED.test(t)) return null;
  if (SENTENCE_CASE.some((r) => r.test(t))) return { kind: 'case', case: 'sentence' };
  if (TITLE_CASE.some((r) => r.test(t))) return { kind: 'case', case: 'title' };
  return null;
}
export function contentGuidance(intent) {
  const rules = [], unread = [], lists = [];
  for (const e of intent?.entities ?? []) {
    // A row read as a rule, or said to be unread by the list it is in, is not read again as a sentence.
    const read = listsOf(e), rows = new Set(read.flatMap((l) => [l.table.columns, ...l.table.rows].map(rowLine)));
    for (const l of read) { lists.push(l); rules.push(...l.rules); unread.push(...l.unread.map((text) => ({ text, page: l.page }))); }
    for (const line of linesOf(e, rows)) {
      const r = ruleOf(line);
      if (r) rules.push({ ...r, text: line, page: e.name ?? e.file ?? null, url: e.url ?? null });
      else unread.push({ text: line, page: e.name ?? e.file ?? null });
    }
  }
  // Pages that ask for both cases: the one most of them ask for is held, and neither when they are even.
  // The lines not held are said to be unread, as any other.
  const of = (c) => rules.filter((r) => r.kind === 'case' && r.case === c).length, s = of('sentence'), t = of('title');
  const held = (r) => r.kind !== 'case' || !s || !t || (s !== t && r.case === (s > t ? 'sentence' : 'title'));
  return { rules: rules.filter(held), ...(lists.length ? { lists } : {}), unread: [...unread, ...rules.filter((r) => !held(r)).map(({ text, page }) => ({ text, page }))] };
}

// A composition's words, each with the component that shows it and what the words are for.
export function textsOfTree(tree) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    const p = n.props ?? {}, c = String(n.component ?? '');
    for (const k of ['text', 'label', 'Label', 'title', 'Title', 'placeholder']) if (typeof p[k] === 'string' && p[k].trim()) out.push({ text: p[k].trim(), component: c || null, role: roleOf(c, p) });
    (Array.isArray(n.children) ? n.children : Object.values(n.children ?? {})).forEach(walk);
  };
  walk(tree);
  return out;
}
const roleOf = (c, p = {}) => /button|link|cta/i.test(c) ? 'button' : (/error|alert|toast|notice|message|feedback/i.test(c) || p.error || /^(error|danger|negative)$/i.test(p.variant ?? p.Variant ?? '')) ? 'error' : 'text';

// Words a button never starts with, when it starts with a verb: an article, a possessive, a yes or a no, in English or
// Portuguese. Copy is read in both, whichever language the rule was written in.
const NOT_A_VERB = /^(the|a|an|your|my|our|their|this|that|ok|okay|yes|no|o|os|as|um|uma|uns|umas|meus?|minhas?|teus?|tuas?|seus?|suas?|noss[oa]s?|este|esta|esse|essa|isto|isso|sim|não)(?![\p{L}\p{N}_])/iu;
// Portuguese leaves "you" out, so the past of what the person did stands alone ("Introduziu", "Esqueceu-se").
const BLAMES = /\byou\s+(entered|typed|chose|selected|forgot|failed|made|did|have not|haven'?t)\b|\binvalid\b|\billegal\b|\bwrong\b|(?<!\p{L})(introduziu|introduziste|inseriu|inseriste|digitou|digitaste|esqueceu|esqueceste|errou|erraste|enganou-se|enganaste-te|não\s+(preencheu|preencheste|selecionou|seleccionou|selecionaste|escolheu|escolheste|indicou|indicaste)|inválid[oa]s?|errad[oa]s?|ilegal|ilegais)(?!\p{L})/iu;
const words = (s) => s.split(/\s+/);
const TITLE = (s) => words(s).filter((w) => /^\p{L}{4,}$/u.test(w)).length >= 2 && words(s).filter((w) => /^\p{Ll}{4,}$/u.test(w)).length === 0;
const SENTENCE = (s) => words(s).slice(1).some((w) => /^\p{Ll}/u.test(w)) || words(s).length < 2;

// Where a product's own name stands, which keeps its capitals: the shell's bar, its name, a brand.
const NAMES_IT = /(?:Brand|Logo|HeaderName)$|^(?:App|Site|Global|Top)?(?:Header|Bar|Shell)$/i;

const hasMark = (text, mark, end) => MARKS[mark].find.test(end && mark !== 'full stop' ? String(text).trim().slice(-3) : text);

export function copyFindings(texts = [], rules = []) {
  const out = [];
  for (const t of texts) {
    for (const r of rules) {
      const said = (message) => { if (!out.some((o) => o.message === message)) out.push({ kind: r.kind, text: t.text, component: t.component, message, rule: r.text, page: r.page }); };
      if (r.kind === 'term') for (const a of r.avoid) {
        if (says(t.text, a, r.use) && heldOn(r, t, a)) said(`"${t.text}" says "${a}", which ${r.page ?? 'the content guidance'} says to ${r.stance === 'prefer' ? 'keep for some places' : 'avoid'}${r.when ? ` (${r.when.said})` : ''}${r.use ? `: say "${r.use}"` : ''}`);
      }
      if (r.kind === 'mark' && (!r.on || r.on.includes(partOf(t)))) for (const k of r.marks) {
        if (hasMark(t.text, k, r.end)) said(`"${t.text}" has ${MARKS[k].said}, which ${r.page ?? 'the content guidance'} rules out${r.on ? ` in ${r.on.map((p) => (p === 'error' ? 'an error' : `a ${p}`)).join(' or ')}` : ''}${r.use ? `: use "${r.use}"` : ''}`);
      }
      if (r.kind === 'verb' && t.role === 'button' && NOT_A_VERB.test(t.text.normalize('NFC'))) said(`the button "${t.text}" does not start with a verb, as ${r.page ?? 'the content guidance'} asks`);
      if (r.kind === 'blame' && t.role === 'error' && BLAMES.test(plain(t.text))) said(`the error "${t.text}" blames the person, which ${r.page ?? 'the content guidance'} rules out: say what happened and what to do`);
      if (r.kind === 'case' && t.text.split(/\s+/).length >= 2 && !NAMES_IT.test(t.component ?? '')) {
        if (r.case === 'sentence' && TITLE(t.text)) said(`"${t.text}" is in title case, where ${r.page ?? 'the content guidance'} asks for sentence case`);
        if (r.case === 'title' && !TITLE(t.text) && SENTENCE(t.text)) said(`"${t.text}" is in sentence case, where ${r.page ?? 'the content guidance'} asks for title case`);
      }
    }
  }
  return noteFired('content-guidance.mjs', out, { kinds: [...new Set(rules.map((r) => r.kind))] });
}

// The words in a text a list has something to say about that no check can decide: one to take care with, or one whose
// condition its words alone do not tell. For a person, never an error.
export function copyNotes(texts = [], rules = []) {
  const out = [];
  for (const t of texts) for (const r of rules) if (r.row) for (const w of r.words) {
    if (!says(t.text, w, r.use) || heldOn(r, t, w) !== null) continue;
    const message = `"${t.text}" says "${w}", ${r.stance === 'care' ? 'a word to take care with' : r.stance === 'prefer' ? 'a word with a condition' : 'a word to avoid with a condition'} in ${r.page ?? 'the content guidance'}${r.note ? `: ${r.note}` : ''}${r.use ? ` (say "${r.use}" instead)` : ''}`;
    if (!out.some((o) => o.message === message)) out.push({ kind: r.kind, text: t.text, component: t.component, message, rule: r.text, page: r.page });
  }
  return out;
}
// Whether a check holds a rule anywhere: not one a person decides.
export const isHeld = (r) => r.kind !== 'term' || (r.avoid.length > 0 && (!r.when || r.when.read));

const ENTITIES = { __proto__: null, amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', excl: '!', copy: '©', reg: '®', trade: '™' };
const point = (n) => (n > 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : null);
// The text a person sees, each entity its markup writes read once ("&amp;" is an ampersand, "&nbsp;" is none).
const shown = (s) => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) => (hex ? point(parseInt(hex, 16)) : dec ? point(Number(dec)) : ENTITIES[name]) ?? all);

// A page of the system's own code (Vue, JSX, HTML): the words it writes in a component's attributes (label, text,
// title, placeholder) and inside a button, each with the tag that shows it.
export function textsOfMarkup(src = '') {
  const out = [];
  const s = String(src);
  // What a script or a style holds is code, not words a person reads: a tag inside one is passed over. Read, never
  // stripped: nothing here is drawn, so the page is left as it is.
  const code = [...s.matchAll(/<(script|style)\b[^>]*>[\s\S]*?(<\/\1\s*>|$)/gi)].map((m) => [m.index, m.index + m[0].length]);
  const inCode = (i) => code.some(([a, b]) => i >= a && i < b);
  for (const m of s.matchAll(/<([A-Za-z][\w.-]*)\b([^>]*)>/g)) {
    if (inCode(m.index) && !/^(script|style)$/i.test(m[1])) continue;
    for (const a of m[2].matchAll(/\b(label|text|title|placeholder)\s*=\s*"([^"{}]+)"/g)) out.push({ text: shown(a[2].trim()), component: m[1], role: roleOf(m[1]) });
  }
  for (const m of s.matchAll(/<([A-Za-z][\w.-]*(?:button|Button|link|Link)[\w.-]*|button|a)\b[^>]*>([^<{]+)<\/\1>/g)) if (m[2].trim() && !inCode(m.index)) out.push({ text: shown(m[2].trim()), component: m[1], role: 'button' });
  return out;
}

// The first lines no check holds, in the team's words, so a rule read as unread is never thought held.
const SHOWN = 3;
const unheld = (unread) => `${unread.slice(0, SHOWN).map((u) => `"${u.text.length > 80 ? `${u.text.slice(0, 79)}…` : u.text}"`).join(' · ')}${unread.length > SHOWN ? ` · ${unread.length - SHOWN} more` : ''}`;

// The check of one prototype's copy, from its project: the guidance read, the copy held to it, and what was not read.
// → { rules, unread, findings, notes, lines } (lines: what the check prints; none when the intent layer has no content
// guidance; notes: what a person decides, never counted as a finding)
export function copyCheck(intent, texts) {
  const { rules, unread } = contentGuidance(intent), held = rules.filter(isHeld), notes = copyNotes(texts, rules);
  const from = (l) => [...new Set(l.map((r) => r.page).filter(Boolean))].join(', ');
  const said = notes.map((n) => `   ℹ️  ${n.message}: for a person to decide`);
  if (!held.length) return { rules, unread, findings: [], notes, lines: [
    ...(unread.length ? [`✍️  COPY  not checked: none of the ${unread.length} line${unread.length === 1 ? '' : 's'} of the content guidance (${from(unread)}) is one a check can hold, for whoever reviews the copy: ${unheld(unread)}`] : notes.length ? [`✍️  COPY  not checked: no word in the content guidance (${from(rules)}) is one a check can hold`] : []), ...said] };
  const findings = copyFindings(texts, rules);
  const lines = [`✍️  COPY  held to ${held.length} rule${held.length === 1 ? '' : 's'} of the content guidance (${from(held)})${findings.length ? `: ${findings.length}` : ': it follows them'}`,
    ...findings.map((f) => `   ❌ ${f.message}`), ...said,
    ...(unread.length ? [`   ℹ️  ${unread.length} line${unread.length === 1 ? '' : 's'} of it ${unread.length === 1 ? 'is' : 'are'} not checked, since no check can hold ${unread.length === 1 ? 'it' : 'them'}, for whoever reviews the copy: ${unheld(unread)}`] : []),
    ...(findings.length ? ['NEXT: change each ❌ line under ✍️ COPY in the prototype\'s own words, as its rule says, and check it again; a rule that does not fit this screen is the team\'s to change in its content guidance, never the prototype\'s to ignore: tell the person.'] : [])];
  return { rules, unread, findings, notes, lines };
}
