// word-list.mjs - a team's vocabulary kept as a table in its writing guide, each row read as a rule with its condition.
//
// A writing guide says which words to use in sentences (content-guidance.mjs reads those), and most keep the exact part
// as a table: the word, whether to prefer it, avoid it or take care with it, what to say instead, and a note on when.
// Tables differ. The columns come in any order, under any of the names people give them, in English or in Portuguese,
// and plenty of tables on the same page are about something else. So a table is read only when its head, and what
// stands under it, say it is a list of words. Any other is never a rule.
//
// A row's condition stays with its rule, as data, since a word is rarely wrong everywhere: one fit for documentation
// and not for a screen, one for an action and not for a thing, one only for serious errors. What a check can read of it
// is held there and nowhere else. What no check can read leaves the row a note for a person, never an error.
//
//   isWordList(table, { about })   → whether a table ({ title, columns, rows }, doc-tables.mjs) lists words
//   readWordList(table, { page, url, about }) → { rules, unread, columns }
//   conditionOf(text, { stance })  → the condition a note says (the shape below), null when it says none
//   heldOn(rule, text, word)       → whether the rule holds for a word in a text: true, false, or null when no check can tell
//   wordsIn(text, rule)            → the words of the rule a text says
//   wordWays(texts, rules)         → [{ ways: [{ text, n, products, example }] }]: the words said in two ways that no row holds
//   offerRow(list, offer)          → that word as a row of the team's own table, its columns in their order
//
// A rule: { kind: 'term', row: true, stance, words, avoid, use, or, note, meaning, when, text, page, section, url }
//   stance   prefer, avoid or care, as the row says
//   words    the row's words. avoid: those of them a check looks for, none for a word only to prefer or to take care with
//   use, or  what to say instead, and the other ways to say it
//   of       the component whose page it is on, when it is on one: it holds there alone
//   when     null (the rule holds everywhere), or { said, read, in, except }:
//              said    the condition in the team's words
//              read    whether a check can read all of it. When it cannot, the rule is a note, and in and except are null
//              in      the targets it holds in, or null for everywhere
//              except  the targets it does not hold in, or null for none
//   A target is { on, is } (on: 'place', is: 'documentation'), one entry of TARGETS. Another kind of condition is one
//   more entry there, and nothing else changes.
// Pure: nothing is read or written here.

// A page, or a section of one, that is about the product's words.
export const ABOUT_WORDS = /(?<![\p{L}\p{N}_])(content|voice|tone|writing|words?|wording|copy|terminology|glossary|microcopy|vocabulary|language|conte[úu]dos?|voz|tom|escrita|palavras?|terminologia|linguagem|gloss[áa]rio|vocabul[áa]rio)(?![\p{L}\p{N}_])/iu;

// Quotes and apostrophes as a keyboard writes them: a document exports them curly, and both are the same line.
export const plain = (s) => String(s).normalize('NFC').replace(/[‘’‚‛ʼ′]/g, "'").replace(/[“”„‟«»″`]/g, '"');
export const literal = (w, flags) => new RegExp(`(?<!\\p{L})${plain(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?!\\p{L})`, flags);
// The text a word is looked for in. Where the word to say holds it ("email address", not "email"), the word to say is
// taken out first, so what the team recommends is never flagged.
const without = (text, avoid, use) => use && plain(use).toLowerCase().includes(plain(avoid).toLowerCase()) ? plain(text).replace(literal(use, 'giu'), '\uFFFC') : plain(text);
// Whether a text says a word to avoid. Two that differ in capitals alone are told by them.
export function says(text, avoid, use) {
  if (use && plain(avoid).toLowerCase() === plain(use).toLowerCase()) return literal(avoid, 'u').test(plain(text));
  return literal(avoid, 'iu').test(without(text, avoid, use));
}

// ── Where a condition can hold ──────────────────────────────────────────────────────────────────────────────────────
// The parts of a screen a rule names, in each language, and the part a text is on.
export const PARTS = {
  en: { button: '(?:buttons?|ctas?)(?: (?:labels?|text|copy|names?))?', link: 'links?(?: (?:labels?|text|copy))?', error: '(?:errors?|error (?:messages?|text|copy)|alerts?|toasts?)' },
  pt: { button: '(?:(?:rótulos?|textos?|etiquetas?) d[oe]s? )?bot(?:ão|ões)', link: '(?:(?:rótulos?|textos?) d[oe]s? )?(?:links?|(?:hiper)?ligaç(?:ão|ões))', error: '(?:(?:mensagens|mensagem|textos?) de )?erros?|alertas?' },
};
export const partOf = (t) => t.role === 'button' ? (/link|^a$/i.test(t.component ?? '') && !/button/i.test(t.component) ? 'link' : 'button') : t.role;
// A text that speaks of something that went wrong, whatever component shows it: an error page's heading is one.
const WENT_WRONG = /(?<!\p{L})(?:errors?|fail(?:s|ed|ure)?|could ?n[o']t|could not|can ?not|can't|unable|went wrong|erros?|falh\p{L}*|não foi possível|correu mal|deu errado)(?!\p{L})/iu;

const DET = "the|an?|your|my|our|their|his|her|its|this|that|these|those|each|every|any|some|new|os?|as?|uma?|uns|umas|[mts]eus?|minhas?|[ts]uas?|noss[oa]s?|este|esta|esse|essa|cada|nov[oa]|d[oa]s?|n[oa]s?|ao|à";
const BEFORE_VERB = /(?<!\p{L})(?:can|could|will|would|must|should|might|please|cannot|can't|don't|do not|let's|you|we|they|pode[ms]?|deve[ms]?|vai|vamos|quer(?:es)?)\s+$/iu;
const BEFORE_TO = /(?<!\p{L})to\s+$/iu, GOES_TO = /(?<!\p{L})(?:go|goes|going|back|return\w*|continue|proceed|next|access|links?|skip|taken?|switch|navigate|welcome|related|similar|redirect\w*|sent|send)(?:\s+\p{L}+)?\s+to\s+$/iu;
const BEFORE_NOUN = new RegExp(`(?<!\\p{L})(?:${DET})\\s+$`, 'iu');
const AFTER_VERB = new RegExp(`^\\s+(?:${DET}|it|them|to|now)(?!\\p{L})`, 'iu');
// How a text uses a word: 'verb', 'noun', or null where its words alone do not say ("Setup guide").
function usedAs(t, word, use) {
  const text = without(t.text, word, use), at = [...text.matchAll(literal(word, 'giu'))].map((m) => {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length), starts = /(?:^|[.!?:]\s+)\W*$/.test(before);
    if (BEFORE_NOUN.test(before)) return 'noun';
    if (BEFORE_VERB.test(before) || (BEFORE_TO.test(before) && !GOES_TO.test(before))) return 'verb';
    if (starts && (AFTER_VERB.test(after) || (partOf(t) === 'button' && !/[\p{L}\p{N}]/u.test(before + after)))) return 'verb';
    return null;
  });
  return at.includes('verb') ? 'verb' : at.length && at.every((x) => x === 'noun') ? 'noun' : null;
}
const as = (is) => (t, word, rule) => { const u = usedAs(t, word, rule.use); return u ? u === is : null; };
const onPart = (is) => (t) => partOf(t) === is;
const inError = (t) => (t.role === 'error' ? true : t.role !== 'button' && WENT_WRONG.test(t.text) ? null : false);

// What a condition can name and a check can read: how each is said, in either language, and how a text is told to be
// there (true, false, or null when its words alone do not say). Copy is read on a screen, so a text is the interface's
// unless whoever reads it says it is documentation (place: 'documentation').
export const TARGETS = [
  { on: 'place', is: 'interface', said: '(?:(?:the )?(?:user interfaces?|interfaces?|ui|screens?|products?|apps?)|(?:ui|interface|product) (?:copy|text)|ecrãs?|telas?|interface do produto|produtos?|aplicaç(?:ão|ões)|aplicativos?)', tell: (t) => (t.place ?? 'interface') === 'interface' },
  { on: 'place', is: 'documentation', said: '(?:(?:the )?(?:technical |developer |product )?(?:docs?|documentation|documents)|help (?:pages?|articles?|cent(?:er|re)|content)|guides?|manuals?|documentação(?: técnica)?|documentos|artigos de ajuda|páginas de ajuda|manual|manuais|guias?)', tell: (t) => t.place === 'documentation' },
  { on: 'error', is: 'serious', said: '(?:serious|severe|critical|fatal|major|unrecoverable) (?:errors?|failures?|problems?)(?: messages?)?|(?:erros?|falhas?|problemas?) (?:graves?|sérios?|sérias?|críticos?|críticas?|fata(?:l|is))', tell: (t) => (inError(t) === false ? false : null) },
  { on: 'part', is: 'button', said: `${PARTS.en.button}|${PARTS.pt.button}`, tell: onPart('button') },
  { on: 'part', is: 'link', said: `${PARTS.en.link}|${PARTS.pt.link}`, tell: onPart('link') },
  { on: 'part', is: 'error', said: `${PARTS.en.error}|${PARTS.pt.error}`, tell: inError },
  { on: 'as', is: 'verb', said: 'verbs?|(?:the )?actions?|verbos?|aç(?:ão|ões)', tell: as('verb') },
  { on: 'as', is: 'noun', said: 'nouns?|things?|substantivos?|nomes?|coisas?', tell: as('noun') },
];
const WHOLE = TARGETS.map((x) => new RegExp(`^(?:${x.said})$`, 'iu'));
const targetOf = (words) => { const i = WHOLE.findIndex((r) => r.test(words)); return i < 0 ? null : { on: TARGETS[i].on, is: TARGETS[i].is }; };
const tellOf = (x) => TARGETS.find((y) => y.on === x.on && y.is === x.is)?.tell ?? (() => null);

// ── A condition, from its words ─────────────────────────────────────────────────────────────────────────────────────
// How a part of a note bears on the row: what it allows alone (only), allows too (fine), rules out (not) or leaves out.
const say = (s) => new RegExp(`^(?:${s})(?!\\p{L})\\s*`, 'iu');
const BEARS = [
  ['only', say("(?:use|used|say|keep|fine|ok|okay|allowed|acceptable|reserved?|reserve) (?:it |this )?only|only (?:use|say|used|fine|ok|okay|allowed|acceptable)(?: it| this)?|(?:keep|reserve)(?: it| this)?(?= for)|reserved|usar? (?:só|apenas|somente)|(?:só|apenas|somente) (?:usar?|se usa|permitido|aceitável)|reservad[oa]|reservar")],
  ['alone', say('only|just|solely|só|apenas|somente')],
  ['not', say("(?:but |mas )?(?:(?:do not|don't|never) (?:use|say)(?: it| this)?|not|never|avoid(?: it| this)?|não(?: usar?| dizer)?|nunca|evitar|evite)")],
  ['except', say('(?:but |mas )?(?:except|unless|other than|apart from|exce[p]?to|salvo|a não ser|menos)')],
  ['fine', say("(?:but |mas )?(?:(?:it is|it's|is|é) )?(?:fine|ok|okay|good|fit|allowed|acceptable|correct|right|use(?: it| this)?|permitid[oa]|aceitável|adequad[oa]|correto|correta|usar?|pode(?: ser)? usar(?:-se)?|serve)")],
];
const PREP = /^(?:when (?:it is |it's |used )?(?:as |in |on )?|in|on|within|inside|for|as|with|quando (?:é |for )?|em|n[oa]s?|n?uma?|para|como|com)(?!\p{L})\s*/iu;
const ARTICLE = /^(?:an?|the|any|all|our|your|um|uma|[oa]s?|qualquer|todos os|todas as)(?!\p{L})\s+/iu;
// Words that make a note a condition. A note with none of them is a reason ("Sounds formal"), and holds nothing back.
const CONDITION = /(?<!\p{L})(?:when|if|unless|except|exceptions?|only|until|where|while|for|in|on|at|within|as an?|as the|depend\w*|sometimes|usually|mostly|often|context|sense|meaning|refer\w*|sparingly|between|never|but|fine|ok|okay|allowed|acceptable|quando|se|exce[p]?to|salvo|só|apenas|somente|onde|enquanto|para|em|n[oa]s?|como|depende\w*|às vezes|contexto|sentido|referir|entre|nunca|mas|menos|permitid[oa]|aceitável)(?!\p{L})/iu;

// The targets a part names, every word of it read, or null.
function targetsOf(words) {
  const out = [];
  for (let w of words.split(/\s*(?:,|\/|(?<!\p{L})(?:and|or|nor|e|ou|nem)(?!\p{L}))\s*/iu).filter(Boolean)) {
    let t = targetOf(w);
    if (!t) { w = w.replace(PREP, ''); t = targetOf(w) ?? targetOf(w.replace(ARTICLE, '')); }
    if (!t) return null;
    out.push(t);
  }
  return out.length ? out : null;
}

// stance: the row's. always: the note stands under a head that asks when (When, Where, Context), so a part that is no
// target is a condition no check can read, never a reason.
export function conditionOf(text, { stance = 'avoid', always = false } = {}) {
  const said = String(text ?? '').trim();
  if (!said) return null;
  const inn = [], except = [];
  let known = true, any = false, kept = false;
  const none = { said, read: false, in: null, except: null };
  for (const sentence of plain(said).split(/[.;:()\n]+|\s[–—-]\s/).map((x) => x.trim()).filter(Boolean)) {
    let was = '', plainly = false;
    // A comma, a "but" or a "not" starts another part. One with no word of its own bears as the part before it does.
    const parts = sentence.split(/\s*,\s*(?:and |e )?|\s+(?=(?:but|mas|and not|and never|e não|e nunca|never|except|unless|exce[p]?to|salvo)(?!\p{L}))|(?<=\p{L})(?<!(?:^|\s)(?:do|does|is|are|should|must|can))\s+(?=(?:not|não)\s)/iu).map((x) => x.replace(/^(?:and|e) (?=not|never|não|nunca)/i, '')).filter(Boolean);
    for (let p of parts) {
      let bears = was;
      const tail = /^(.*\p{L})\s+(?:only|alone|apenas|somente)$/iu.exec(p);
      if (tail) { p = tail[1]; bears = 'alone'; }
      for (const [k, r] of BEARS) if (r.test(p)) { p = p.replace(r, ''); bears = k; break; }
      const t = targetsOf(p);
      if (!t) { if (always || bears !== was || CONDITION.test(sentence)) known = false; continue; }
      any = true;
      // "Avoid, only on screens" holds on screens, or everywhere else: nobody can tell, but for a word kept for what is serious.
      if (bears === 'alone' && stance === 'avoid') { if (t.every((x) => x.is === 'serious')) { except.push(...t); kept = true; } else known = false; }
      else if (bears === 'only' || bears === 'alone') { except.push(...t); kept = true; }
      // "As a verb, not as a noun" under avoid: the second is where it is fine.
      else if (bears === 'not') (stance === 'avoid' && plainly ? except : inn).push(...t);
      else if (bears === 'except') (stance === 'avoid' ? except : inn).push(...t);
      else if (bears === 'fine') { if (stance === 'avoid') except.push(...t); }
      else { plainly = true; if (stance === 'avoid') inn.push(...t); }
      was = bears;
    }
  }
  if (!known) return none;
  return any ? { said, read: true, in: inn.length ? inn : null, except: except.length ? except : null, ...(kept && !inn.length ? { kept } : {}) } : null;
}

// Each kind of target apart: one of a kind is enough, and every kind has to hold ("as a verb, on a button or a link").
function inAll(targets, tell) {
  const kinds = [...new Set(targets.map((t) => t.on))].map((on) => targets.filter((t) => t.on === on).map(tell));
  const each = kinds.map((l) => (l.includes(true) ? true : l.includes(null) ? null : false));
  return each.includes(false) ? false : each.includes(null) ? null : true;
}
const key = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export function heldOn(rule, t, word) {
  // A component's own list holds for that component, whatever prefix its tag has.
  if (rule.of && !key(t.component).endsWith(key(rule.of))) return false;
  if (rule.stance === 'care') return null;
  if (!rule.when) return rule.avoid?.length ? true : false;
  if (!rule.when.read) return null;
  if (!rule.avoid?.length) return false;
  const tell = (x) => tellOf(x)(t, word, rule);
  const within = rule.when.in ? inAll(rule.when.in, tell) : true;
  if (within === false) return false;
  const left = (rule.when.except ?? []).map(tell);
  return left.includes(true) ? false : left.includes(null) ? null : within;
}
export const wordsIn = (text, rule) => (rule.avoid?.length ? rule.avoid : rule.words ?? []).filter((w) => says(text, w, rule.use));

// ── A table, from its head ──────────────────────────────────────────────────────────────────────────────────────────
const head = (s) => new RegExp(`^(?:${s})$`, 'iu');
const HEADS = {
  word: head('(?:the )?(?:words?|terms?|phrases?|expressions?|wording|vocabulary|(?:words?|terms?) (?:and|or) (?:words?|terms?|phrases?|expressions?)|palavras?|termos?|expressão|expressões|vocábulos?|(?:palavras?|termos?) (?:e|ou) (?:frases?|expressão|expressões))'),
  avoid: head("(?:(?:words?|terms?|phrases?) )?(?:to avoid|we avoid|not to use|we don't (?:use|say)|avoid(?:ed)?|(?:do not|don't|never) (?:use|say|write)|not|not this|instead of|rather than)|what not to say|(?:(?:palavras?|termos?|expressões) )?(?:a evitar|para evitar|evitar|evite|evitad[oa]s?|não (?:usar|use|dizer|diga|escrever|usamos|dizemos)|nunca (?:usar|dizer)|em vez de)|o que não dizer"),
  say: head('(?:(?:words?|terms?) )?(?:to use|we use|we say|to prefer|to say|use(?: this)?(?: instead)?|say(?: this)?(?: instead)?|write(?: this)?(?: instead)?|instead|preferred|prefer|approved|better)|alternatives?|replacements?|replace with|(?:preferred|approved|better) (?:word|term)|what to say(?: instead)?|(?:(?:palavras?|termos?|expressões) )?(?:a usar|usar|use|dizer|diga|escrever|escreva|preferir|prefira|preferid[oa]s?|recomendad[oa]s?)(?: em vez disso)?|em vez disso|em alternativa|alternativas?|substituir por|o que dizer(?: em vez disso)?'),
  stance: head("status|stance|use|usage|guidance|recommendation|verdict|preference|prefer or avoid|rule|type|do we (?:use|say) (?:it|this)|should (?:i|we) use (?:it|this)|estado|uso|usar|utilização|recomendação|orientação|preferência|regra|tipo|usamos|situação"),
  where: head('when|where|when and where|contexts?|conditions?|scope|applies to|when to use(?: it)?|where to use(?: it)?|used (?:in|for|when)|quando|onde|contextos?|condiç(?:ão|ões)|âmbito|quando usar|onde usar'),
  note: head('notes?|comments?|details?|remarks?|explanation|guidance|usage|usage notes?|notas?|observaç(?:ão|ões)|comentários?|detalhes?|explicação'),
  reason: head('why|why not|reasons?|rationale|porquê|por quê|motivos?|razão|razões|justificação|justificativa'),
  meaning: head('meanings?|definitions?|what it (?:means|is)|description|significados?|definiç(?:ão|ões)|descrição'),
};
const INSTEAD = /(?<!\p{L})(?:instead|prefer\p{L}*|better|approved|replace\p{L}*|alternativ\p{L}*|em vez|preferi\p{L}*|recomendad\p{L}*|substitu\p{L}*)(?!\p{L})/iu;
// A head that says the table is about the parts of a system, whatever page it is on: never a list of words.
const OTHER = head('(?:design |css )?tokens?|components?|componentes?|props?|propert(?:y|ies)|propriedades?|variants?|variantes?|colou?rs?|cor(?:es)?|hex|sizes?|tamanhos?|icons?|ícones?|class(?:es)?|values?|valor(?:es)?|keys?|teclas?|shortcuts?|atalhos?|breakpoints?|default|required|files?|ficheiros?|arquivos?|packages?|versions?|vers(?:ão|ões)|apis?|events?|eventos?|slots?|names?|nomes?|functions?|parameters?');
// Words in a head that say it is about what people read or write, on any page.
const WORDY = /(?<!\p{L})(?:words?|terms?|phrases?|expressions?|say|write|palavras?|termos?|express(?:ão|ões)|dizer|diga|escrever|escreva)(?!\p{L})/iu;

// What a row says to do with its word, and what more its cell says: "Avoid on screens" → avoid, "on screens".
const mark = (s) => new RegExp(`^(?:${s})(?![\\p{L}\\p{N}])[\\s:,–—-]*`, 'iu');
const STANCES = [
  ['care', mark("(?:use |usar? |take )?(?:with |com )?(?:care|caution|cuidado|cautela)|be careful|careful|sparingly|use sparingly|sometimes|(?:it )?depends|limit(?:ed)?(?: use)?|⚠️?|caution|às vezes|depende|com moderação|usar? com moderação|uso limitado|limitad[oa]|atenção")],
  ['avoid', mark("avoid(?:ed)?|(?:do not|don't|never) (?:use|say|write)|never|no|not|banned|forbidden|not allowed|❌|✗|✘|🚫|⛔️?|evitar|evite|evitad[oa]|não (?:usar|use|dizer|diga|escrever)|não|nunca(?: (?:usar|dizer))?|proibid[oa]")],
  ['prefer', mark("prefer(?:red)?|use(?: it| this)?|say|yes|ok|okay|approved|allowed|recommended|always|✅|✓|✔️?|👍|preferir|prefira|preferid[oa]|usar|use|dizer|sim|aprovad[oa]|permitid[oa]|recomendad[oa]|sempre")],
];
function stanceOf(cell) {
  const t = plain(cell).replace(/"/g, '').trim();
  if (!t) return null;
  if (/^(?:only|just|só|apenas|somente)(?!\p{L})/iu.test(t)) return { stance: 'prefer', more: t };
  for (const [stance, r] of STANCES) if (r.test(t)) {
    const more = t.replace(r, '').replace(/^(?:❌|✗|✅|✓|⚠️?)\s*/u, '').trim();
    if (/^(?:❌|✗|✘|🚫|⛔️?|✅|✓|✔️?|👍|⚠️?)/u.test(t)) return more ? stanceOf(more) ?? { stance, more } : { stance, more: '' };   // the sign, then its word
    // "Use only for", "OK only in": the word it goes with says how the rest bears.
    return { stance, more };
  }
  return null;
}

// The role each column plays, or null when the table is not a list of words.
function rolesOf({ columns = [], rows = [], title = '' }, about) {
  const names = columns.map((c) => plain(c).replace(/["?*]/g, '').replace(/\s+/g, ' ').trim());
  if (names.some((n) => OTHER.test(n))) return null;
  const is = (kind) => names.findIndex((n) => HEADS[kind].test(n));
  const r = { word: is('word'), avoid: is('avoid'), say: -1, stance: -1, where: is('where'), reason: is('reason'), meaning: is('meaning'), note: -1 };
  // Whether it holds a word or what to do with one is told by its cells: "Use" heads both.
  const marked = (i) => { const c = rows.map((x) => x[i]).filter(Boolean); return c.length > 0 && c.filter((x) => stanceOf(x)).length >= c.length * 0.6; };
  if (r.word >= 0) r.stance = names.findIndex((n, i) => i !== r.word && (HEADS.stance.test(n) || HEADS.avoid.test(n) || HEADS.say.test(n)) && marked(i));
  if (r.stance === r.avoid) r.avoid = -1;
  r.say = names.findIndex((n, i) => i !== r.stance && HEADS.say.test(n));
  r.note = names.findIndex((n, i) => i !== r.stance && i !== r.say && HEADS.note.test(n));
  if (r.where === r.stance) r.where = -1;
  const lists = r.word >= 0 ? r.stance >= 0 || r.avoid >= 0 || r.say >= 0 : r.avoid >= 0 && r.say >= 0;
  if (!lists) return null;
  // A word beside "Use" alone is a word and what it is for, never one to replace.
  if (r.stance < 0 && r.avoid < 0 && !INSTEAD.test(names[r.say])) return null;
  if (!(about || ABOUT_WORDS.test(title) || (r.word >= 0 && r.stance >= 0) || names.some((n) => WORDY.test(n)))) return null;
  // Cells that are code, values or whole sentences: a table of something else under words that fit.
  const at = r.stance >= 0 ? r.word : r.avoid >= 0 ? r.avoid : r.word, cells = rows.map((x) => x[at]).filter(Boolean);
  return cells.length && cells.filter((c) => termsOf(c).terms.length).length >= cells.length / 2 ? r : null;
}
export const isWordList = (table, { about = false } = {}) => !!rolesOf(table, about);

// A kind of writing, said as what to avoid ("jargon", "passive voice"): no word to look for.
const WRITING = /^(?:jargon|slang|idioms?|clich[ée]s?|metaphors?|acronyms?|abbreviations?|buzzwords?|humou?r|all caps|jargão|jargões|gírias?|siglas?|abreviaturas?|metáforas?|estrangeirismos)$|(?<!\p{L})(?:voice|sentences?|paragraphs?|language|words|terms|tone|frases|voz|linguagem|palavras|termos|tom)(?!\p{L})/iu;
// A cell's words: each of several apart, and what it says of them in brackets ("setup (noun)").
const isTerm = (w) => !WRITING.test(w) && (/\p{L}/u.test(w) ? w.length <= 48 && w.split(' ').length <= 5 && !/[<>{}=#\\]|--|\(\)|:\s|\d(?:px|rem|em|%)|[.!?]$|^\p{Ll}{2,}\p{Lu}|\p{L}_\p{L}/u.test(w) : /^[^\p{L}\p{N}\s]{1,3}$/u.test(w));
const NOTHING = /^(?:[-–—/]|n\/?a|none|nothing|nenhum[a]?|nada|não aplicável)$/i;
function termsOf(cell) {
  const notes = [];
  let t = plain(cell).replace(/\(([^()]+)\)/g, (_, x) => { notes.push(x.trim()); return ' '; }).replace(/\s+/g, ' ').trim();
  const quoted = [...t.matchAll(/"([^"]{1,60})"/g)].map((m) => m[1]);
  t = t.replace(/"/g, '');
  const list = (quoted.length ? quoted : NOTHING.test(t) ? [] : t.split(/\s*[,;\n]\s*|\s+\/\s+|\s+(?:or|ou)\s+/i)).map((x) => x.trim().replace(/(?<=\p{L})[,;:]+$/u, '')).filter(Boolean);
  return { terms: list.every(isTerm) ? [...new Set(list)] : [], notes, said: t };
}
// A word's own kind in brackets, short as a dictionary writes it.
const KIND = [[/^(?:v\.?|verb|verbo)$/i, 'as a verb'], [/^(?:n\.?|s\.?|noun|substantivo|nome)$/i, 'as a noun']];
const bracket = (x) => KIND.find(([r]) => r.test(x))?.[1] ?? x;
// What to say instead, when the cell gives the words: "Use sign in" says the same as "sign in".
const DESCRIBES = /^(?:an?|the|your|our|their|to|uma?|[oa]s?|para) |^(?:rephrase|reword|rewrite|remove|leave|omit|delete|describe|explain|name|be|reformul\w*|omiti\w*|remov\w*|descrev\w*|expli\w*) /i;
function insteadOf(cell) {
  const { terms, said, notes } = termsOf(plain(cell).replace(/^(?:use|say|write|try|prefer|usar?|dizer|diga|escrever|escreva|prefira)\s+(?=["\p{L}])/iu, ''));
  const ok = terms.length && !DESCRIBES.test(said);
  return { use: ok ? terms[0] : null, or: ok ? terms.slice(1) : [], advice: ok || !said || NOTHING.test(said) ? null : plain(cell), notes };
}
const LIMITS = /(?<!\p{L})(?:only|just|except|unless|reserved?|só|apenas|somente|exce[p]?to|salvo|reservad[oa])(?!\p{L})/iu;
const sentence = (l) => l.filter(Boolean).map((x) => x.trim().replace(/\.$/, '')).join('. ');

export function readWordList(table, { page = null, url = null, about = false, lineOf = (r) => r.filter(Boolean).join(' · ') } = {}) {
  const r = rolesOf(table, about), rules = [], unread = [];
  if (!r) return { rules, unread, columns: null };
  const cell = (row, k) => (r[k] >= 0 ? row[r[k]] ?? '' : '');
  const flips = r.stance >= 0 && HEADS.avoid.test(plain(table.columns[r.stance]).trim());
  for (const row of table.rows) {
    const line = lineOf(row);
    if (row.filter(Boolean).length < 2) continue;   // a heading across the table, or a row with nothing beside its word
    const own = termsOf(r.stance >= 0 || r.avoid < 0 ? cell(row, 'word') : cell(row, 'avoid'));
    const st = r.stance >= 0 ? stanceOf(cell(row, 'stance')) : { stance: 'avoid', more: '' };
    const to = insteadOf(r.stance < 0 && r.avoid >= 0 && r.say < 0 ? cell(row, 'word') : cell(row, 'say'));
    if (!own.terms.length || !st) { unread.push(line); continue; }
    const stance = flips && st.stance === 'prefer' ? 'avoid' : st.stance;
    // What bears on the row: what its mark goes on to say, its words' own brackets, then its When and its notes.
    const bears = sentence([st.more, ...own.notes.map(bracket), cell(row, 'where'), cell(row, 'note')]);
    // Under When or Where, every word is a condition. Under Notes, one with no word of a condition is a reason.
    const where = conditionOf(cell(row, 'where'), { stance, always: true });
    const all = conditionOf(bears, { stance });
    const read = where && !where.read ? { said: bears, read: false, in: null, except: null } : all;
    // A word to use is a note only when what is said of it keeps it to some places.
    const when = stance === 'prefer' && read && (read.read ? !read.in && !read.except : !LIMITS.test(bears)) ? null : read;
    const held = stance === 'avoid' || (stance === 'prefer' && when?.read && (when.in || when.except));
    const words = own.terms.filter((w) => w !== to.use);
    if (!words.length) { unread.push(line); continue; }
    rules.push({ kind: 'term', row: true, stance, words, avoid: held ? words : [], use: to.use, ...(to.or.length ? { or: to.or } : {}), when,
      note: sentence([bears, ...to.notes, to.advice, cell(row, 'reason')]) || null, ...(cell(row, 'meaning') ? { meaning: cell(row, 'meaning') } : {}),
      text: line, page, section: table.title || null, url });
  }
  return { rules, unread, columns: r };
}

// ── A word said in two ways ─────────────────────────────────────────────────────────────────────────────────────────
// Different words people use for one thing in an interface. A short list on purpose: two words that can mean two things
// (delete and remove) are never one.
const SAME = [
  ['sign in', 'log in'], ['sign out', 'log out', 'log off'], ['organisation', 'organization'], ['cancelled', 'canceled'], ['favourite', 'favorite'], ['colour', 'color'],
  ['iniciar sessão', 'fazer login', 'fazer log in'], ['utilizador', 'usuário'], ['palavra-passe', 'senha'], ['guardar', 'salvar'], ['ecrã', 'tela'], ['telemóvel', 'celular'],
];
// A first word that, before another, makes two words and not one written apart ("a part", "every day", "no one").
const LOOSE = /^(?:an?|the|in|on|no|may|some|any|every|all|to|so|as|for|with|out|over|under|up|e|o|a|as|os|de|do|da|em|no|na|com|por|sem|se)$/i;
// The second half of a verb in two words, written together as a thing: set up, and a setup.
const PARTICLE = /^(?:in|up|out|off|on|down|over|back)$/i;
const WORD = /[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu;

// texts: [{ text, product, … }], what the products show. rules: the list's rows, whose words are never offered again.
export function wordWays(texts, rules, { least = 3, most = 10 } = {}) {
  const held = new Set(rules.flatMap((r) => [...(r.words ?? r.avoid ?? []), r.use, ...(r.or ?? [])]).filter(Boolean).map((w) => plain(w).toLowerCase()));
  const groups = new Map();
  const add = (key, form, t) => {
    const g = groups.get(key) ?? groups.set(key, new Map()).get(key);
    const f = g.get(form) ?? g.set(form, { text: form, n: 0, products: new Set(), example: t.text, verbs: 0, nouns: 0 }).get(form);
    f.n++; if (t.product) f.products.add(t.product);
    const u = usedAs(t, form, null); if (u) f[`${u}s`]++;
  };
  for (const t of texts) {
    const low = plain(t.text).toLowerCase(), words = [...low.matchAll(WORD)];
    words.forEach((m, i) => {
      const next = words[i + 1], joined = m[0].replace(/-/g, '');
      if (joined.length >= 5) add(joined, m[0], t);
      if (next && low.slice(m.index + m[0].length, next.index) === ' ' && !/[-']/.test(m[0] + next[0]) && !LOOSE.test(m[0]) && (m[0] + next[0]).length >= 5) add(m[0] + next[0], `${m[0]} ${next[0]}`, t);
    });
    for (const g of SAME) for (const w of g) if (literal(w, 'u').test(low)) add(`=${g[0]}`, w, t);
  }
  const out = [];
  for (const [key, g] of groups) {
    const ways = [...g.values()];
    if (ways.length < 2 || ways.some((w) => held.has(w.text)) || ways.reduce((a, w) => a + w.n, 0) < least) continue;
    // "Set up your account" and "Your setup" are both right: one written together is offered only where it does a verb's
    // work, and the row says so.
    const apart = ways.find((w) => PARTICLE.test(w.text.split(' ')[1] ?? '')), as = key[0] !== '=' && apart;
    if (as) { const wrong = ways.filter((w) => w !== apart && w.verbs); if (!wrong.length) continue; out.push({ ways: [apart, ...wrong], as: 'verb' }); continue; }
    out.push({ ways: ways.sort((a, b) => b.n - a.n || b.products.size - a.products.size || /-/.test(a.text) - /-/.test(b.text) || a.text.localeCompare(b.text)) });
  }
  return out.map((o) => ({ ...o, ways: o.ways.map(({ text, n, products, example }) => ({ text, n, products: [...products].sort(), example })) }))
    .sort((a, b) => b.ways.reduce((x, w) => x + w.n, 0) - a.ways.reduce((x, w) => x + w.n, 0) || a.ways[0].text.localeCompare(b.ways[0].text)).slice(0, most);
}

// The word as a row of the team's table: its columns in its order, its own word for avoid, and the way used most as the
// one to say. → { cells, row }
export function offerRow(table, roles, { ways, as = null }) {
  const [use, ...others] = ways.map((w) => w.text), avoid = others.join(', ');
  const pt = table.columns.some((c) => /^(?:palavras?|termos?|express\S+|evitar|usar|dizer|estado|uso|notas?|quando)$/iu.test(c.trim()));
  const written = table.rows.map((r) => r[roles.stance]).filter((c) => c && stanceOf(c)?.stance === 'avoid' && !stanceOf(c).more);
  const common = [...new Set(written)].sort((a, b) => written.filter((x) => x === b).length - written.filter((x) => x === a).length)[0] ?? (pt ? 'Evitar' : 'Avoid');
  const when = as === 'verb' ? (pt ? 'Como verbo' : 'As a verb') : '';
  const cells = table.columns.map((_, i) => (i === roles.stance ? common
    : i === roles.avoid ? avoid : i === roles.word ? (roles.stance < 0 && roles.avoid >= 0 ? use : avoid) : i === roles.say ? use
      : i === (roles.where >= 0 ? roles.where : roles.note) ? when : ''));
  return { cells, row: `| ${cells.join(' | ')} |` };
}
