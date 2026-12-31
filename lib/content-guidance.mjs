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
//   textsOfTree(tree)              → [{ text, component, role }]: a composition's words, each with what shows it
//
// The kinds a line becomes:
//   term    a word or phrase to avoid, with the one to say instead when the line gives it ("Use sign in, not log in")
//   verb    a button starts with a verb
//   blame   an error never blames the person
//   case    words in sentence case (or title case)
// A line written in Portuguese (European or Brazilian) gives the same rules. There, a word to avoid is taken only when
// it is quoted: "evite frases longas" describes a kind of writing, and no check can hold it.
// Pure: nothing is read or written here.
import { noteFired } from './check-fires.mjs';

// A page, or a section of one, that is about the product's words.
const ABOUT_WORDS = /(?<![\p{L}\p{N}_])(content|voice|tone|writing|wording|copy|terminology|glossary|microcopy|vocabulary|language|conte[úu]dos?|voz|tom|escrita|terminologia|linguagem|gloss[áa]rio|vocabul[áa]rio)(?![\p{L}\p{N}_])/iu;
const Q = /["“”'‘’«»]([^"“”'‘’«»]{1,60})["“”'‘’«»]/g;   // a quoted term
const quoted = (s) => [...String(s).matchAll(Q)].map((m) => m[1].trim()).filter(Boolean);
const bare = (s) => String(s).replace(/^[\s"“”'‘’«»]+|[\s"“”'‘’«».,;:!]+$/g, '').trim();

// Every line a page about words holds: its rules, its mistakes, and its sections' lines.
function linesOf(e) {
  const out = [];
  const pageAbout = ABOUT_WORDS.test(`${e.name ?? ''} ${e.kind ?? ''}`);
  if (pageAbout) for (const r of e.rules ?? []) out.push(r.text ?? r);
  if (pageAbout) for (const m of e.mistakes ?? []) out.push(m);
  for (const s of e.sections ?? []) if (pageAbout || ABOUT_WORDS.test(s.title ?? '')) for (const l of String(s.text ?? '').split(/\n+|(?<=\.)\s+(?=\p{Lu})/u)) out.push(l);
  return out.map((l) => String(l).replace(/^\s*[-*•]\s*/, '').trim()).filter((l) => l.length > 3);
}

// One line → a rule, or null when no check can hold it.
export function ruleOf(line) {
  const t = String(line).normalize('NFC');
  let m;
  // "Use sign in, not log in" · "Say X instead of Y" · "Write X rather than Y"
  if ((m = /^(?:use|say|write|prefer)\s+(.+?),?\s+(?:not|instead of|rather than|over)\s+(.+?)\.?$/i.exec(t))) {
    const use = quoted(m[1])[0] ?? bare(m[1]), avoid = quoted(m[2]).length ? quoted(m[2]) : [bare(m[2])];
    return avoid.filter(Boolean).length ? { kind: 'term', avoid: avoid.filter(Boolean), use } : null;
  }
  // "Avoid 'click here' and 'please'" · "Don't say 'oops'" · "Never write 'simply'"
  if ((m = /^(?:avoid|don'?t\s+(?:use|say|write)|do not\s+(?:use|say|write)|never\s+(?:use|say|write))\s+(.+?)\.?$/i.exec(t))) {
    const avoid = quoted(m[1]).length ? quoted(m[1]) : (/^[\w\s-]{1,30}$/.test(bare(m[1])) ? [bare(m[1])] : []);
    return avoid.length ? { kind: 'term', avoid, use: null } : null;
  }
  if (/\bbuttons?\b[^.]*\b(start|starts|begin|begins|open|opens)\s+with\s+a\s+verb\b|\bbutton labels?\s+(are|is)\s+(a\s+)?verbs?\b|\bbuttons?\s+(are|is)\s+(a\s+)?verbs?\b/i.test(t)) return { kind: 'verb' };
  if (/\berrors?\b[^.]*\b(never|don'?t|do not)\s+blame\b/i.test(t) || /\bnever\s+blame\b[^.]*\b(person|user|reader)\b/i.test(t)) return { kind: 'blame' };
  // Written as the case to use, never merely spoken of ("title case is hard to keep").
  const asks = (c) => new RegExp(`\\b(?:uses?|using|should|must|write|written|set|in|prefer|apply|follow(?:s|ing)?)\\b[^.]*\\b${c}[\\s-]case\\b`, 'i').test(t);
  const ruledOut = /\bnot\b|\bnever\b|\bavoid\b|\bdon'?t\b/i;
  if (asks('sentence') && !new RegExp(`(?:${ruledOut.source})[^.,;]*\\bsentence[\\s-]case\\b`, 'i').test(t)) return { kind: 'case', case: 'sentence' };
  if (asks('title') && !ruledOut.test(t)) return { kind: 'case', case: 'title' };
  return portugueseRuleOf(t);
}

// The same kinds, from a line written in Portuguese. \b knows no accented letter, so words are bounded by \p{L}.
const pt = (source) => new RegExp(source.replaceAll('<<', '(?<![\\p{L}])').replaceAll('>>', '(?![\\p{L}])'), 'iu');
const QUOTE = '["“”\'‘’«»]';
const TERM = `${QUOTE}[^"“”'‘’«»]{1,60}${QUOTE}`;
const WHAT = '(?:(?:a|as|o|os)\\s+)?(?:(?:palavras?|termos?|express(?:ão|ões)|frases?)\\s+)?';
const TERMS = `${WHAT}${TERM}(?:(?:\\s*,\\s*|\\s+(?:e|ou|nem)\\s+)${WHAT}${TERM})*`;
const SAY = '(?:use|usa|usar|usem|utilize|utiliza|utilizar|utilizem|diga|diz|dizer|digam|escreva|escreve|escrever|escrevam|prefira|prefere|preferir|prefiram)';
const AVOID = `(?:evite|evita|evitar|evitem|(?:não|nunca|jamais)\\s+(?:se\\s+(?:deve\\s+)?)?${SAY})(?:\\s+(?:usar|dizer|escrever|utilizar))?`;
const INSTEAD = '(?:em vez de|em lugar de|no lugar de|ao invés de)';
const AVOIDED = new RegExp(`^${AVOID}\\s+(${TERMS})(?:\\s+(?!em vez)(?:em|no|na|nos|nas)\\s+[^"“”'‘’«»,;:.]+)?(?:\\s*[,;.]\\s*(?:e\\s+)?${SAY}\\s+(${TERM}))?\\s*\\.?$`, 'iu');
const PREFERRED = new RegExp(`^${SAY}\\s+(.+?)(?:\\s*,\\s*(?:e\\s+)?(?:não|nunca)|\\s+e\\s+(?:não|nunca)|\\s*,?\\s+${INSTEAD})\\s+(${TERMS})\\s*\\.?$`, 'iu');
const SWAPPED = new RegExp(`^${INSTEAD}\\s+(${TERMS})\\s*,\\s*${SAY}\\s+(${TERM})\\s*\\.?$`, 'iu');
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
  let m;
  const term = (avoid, use) => ({ kind: 'term', avoid: quoted(avoid), use });
  if ((m = PREFERRED.exec(t))) return term(m[2], quoted(m[1])[0] ?? bare(m[1]));
  if ((m = SWAPPED.exec(t))) return term(m[1], quoted(m[2])[0]);
  if ((m = AVOIDED.exec(t))) return term(m[1], m[2] ? quoted(m[2])[0] : null);
  if (VERB.some((r) => r.test(t)) && !NOT_VERB.test(t)) return { kind: 'verb' };
  if (NO_BLAME.some((r) => r.test(t))) return { kind: 'blame' };
  if (NEGATED.test(t)) return null;
  if (SENTENCE_CASE.some((r) => r.test(t))) return { kind: 'case', case: 'sentence' };
  if (TITLE_CASE.some((r) => r.test(t))) return { kind: 'case', case: 'title' };
  return null;
}

export function contentGuidance(intent) {
  const rules = [], unread = [];
  for (const e of intent?.entities ?? []) {
    for (const line of linesOf(e)) {
      const r = ruleOf(line);
      if (r) rules.push({ ...r, text: line, page: e.name ?? e.file ?? null, url: e.url ?? null });
      else unread.push({ text: line, page: e.name ?? e.file ?? null });
    }
  }
  // Pages that ask for both cases: the one most of them ask for is held, and neither when they are even.
  const of = (c) => rules.filter((r) => r.kind === 'case' && r.case === c).length, s = of('sentence'), t = of('title');
  return { rules: s && t ? rules.filter((r) => r.kind !== 'case' || (s !== t && r.case === (s > t ? 'sentence' : 'title'))) : rules, unread };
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

export function copyFindings(texts = [], rules = []) {
  const out = [];
  for (const t of texts) {
    for (const r of rules) {
      const said = (message) => { if (!out.some((o) => o.message === message)) out.push({ kind: r.kind, text: t.text, component: t.component, message, rule: r.text, page: r.page }); };
      if (r.kind === 'term') for (const a of r.avoid) {
        if (new RegExp(`(^|[^\\p{L}])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(t.text)) said(`"${t.text}" says "${a}", which ${r.page ?? 'the content guidance'} says to avoid${r.use ? `: say "${r.use}"` : ''}`);
      }
      if (r.kind === 'verb' && t.role === 'button' && NOT_A_VERB.test(t.text.normalize('NFC'))) said(`the button "${t.text}" does not start with a verb, as ${r.page ?? 'the content guidance'} asks`);
      if (r.kind === 'blame' && t.role === 'error' && BLAMES.test(t.text.normalize('NFC'))) said(`the error "${t.text}" blames the person, which ${r.page ?? 'the content guidance'} rules out: say what happened and what to do`);
      if (r.kind === 'case' && t.text.split(/\s+/).length >= 2 && !NAMES_IT.test(t.component ?? '')) {
        if (r.case === 'sentence' && TITLE(t.text)) said(`"${t.text}" is in title case, where ${r.page ?? 'the content guidance'} asks for sentence case`);
        if (r.case === 'title' && !TITLE(t.text) && SENTENCE(t.text)) said(`"${t.text}" is in sentence case, where ${r.page ?? 'the content guidance'} asks for title case`);
      }
    }
  }
  return noteFired('content-guidance.mjs', out, { kinds: [...new Set(rules.map((r) => r.kind))] });
}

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
    for (const a of m[2].matchAll(/\b(label|text|title|placeholder)\s*=\s*"([^"{}]+)"/g)) out.push({ text: a[2].trim(), component: m[1], role: roleOf(m[1]) });
  }
  for (const m of s.matchAll(/<([A-Za-z][\w.-]*(?:button|Button|link|Link)[\w.-]*|button|a)\b[^>]*>([^<{]+)<\/\1>/g)) if (m[2].trim() && !inCode(m.index)) out.push({ text: m[2].trim(), component: m[1], role: 'button' });
  return out;
}

// The check of one prototype's copy, from its project: the guidance read, the copy held to it, and what was not read.
// → { rules, unread, findings, lines } (lines: what the check prints; none when the intent layer has no content guidance)
export function copyCheck(intent, texts) {
  const { rules, unread } = contentGuidance(intent);
  if (!rules.length) return { rules, unread, findings: [], lines: [] };
  const findings = copyFindings(texts, rules);
  const pages = [...new Set(rules.map((r) => r.page).filter(Boolean))];
  const lines = [`✍️  COPY  held to ${rules.length} rule${rules.length === 1 ? '' : 's'} of the content guidance (${pages.join(', ')})${findings.length ? `: ${findings.length}` : ': it follows them'}`,
    ...findings.map((f) => `   ❌ ${f.message}`),
    ...(unread.length ? [`   ℹ️  ${unread.length} line${unread.length === 1 ? '' : 's'} of it no check reads (a voice, a tone): for whoever reviews the copy`] : []),
    ...(findings.length ? ['NEXT: change each ❌ line under ✍️ COPY in the prototype\'s own words, as its rule says, and check it again; a rule that does not fit this screen is the team\'s to change in its content guidance, never the prototype\'s to ignore: tell the person.'] : [])];
  return { rules, unread, findings, lines };
}
