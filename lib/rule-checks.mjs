// rule-checks.mjs - every rule on an intent-layer page, said as what holds it.
//
// Most component pages carry rules, written as prose. A rule an agent only reads is one it may forget, so each rule is
// read for what can hold it:
//   checked    a check the engine already runs enforces it, and the check is named: the edit check's colours, sizes,
//              CSS variables, prop values and imports, the static accessibility check, the catalog's nesting rules, or a
//              guard a yes wrote before (lessons.mjs → the authored contract's guards and neverCombineWith).
//   checkable  it can be written as a guard the edit check enforces: a component that must never contain another, a prop
//              value or combination that is not allowed, a token never to write, a prop or slot a component always has,
//              an import replaced, at most so many of a component on one screen, how two components sit together
//              (side-by-side.mjs: which comes first, what goes between, which are never neighbours). The guard is proposed for a person to
//              say yes or no to, as the Documentation page's other proposals are (intent-proposals.mjs, guard:<page>:<id>);
//              a yes writes it with the lessons' own writer (lessons.mjs → withGuard) into contract.authored.json, or
//              ds-config.json for an import, and the rule is checked from then on, linked to its guard. A no is kept: the
//              rule stays one agents read.
//   judgment   only a person can say whether a screen follows it, or a model judging the page (--judge-pages).
// A rule that names nothing a reviewer could look for (no component, prop, value, token or count: "use it
// appropriately") is vague: a rewrite is drafted as one sentence a reviewer can check, from what the page itself says
// (its When to use, its props), and proposed the same way (rewrite:<page>:<id>); a yes drafts it on the page, under
// Rules, through the layer's own draft review.
// Read in English and Portuguese alike: the words are compared without accents, each list in both languages.
// Pure, but for readRuleContext, which reads what the last run wrote.
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { codeSnapshotPath, OUT_DIR } from './names.mjs';
import { guardsOf } from './lessons.mjs';
import { VAR_NAME } from './css-source.mjs';
import { pageOwners } from './page-owners.mjs';
import { plainCheck } from './check-words.mjs';
import { takesValue } from './open-lists.mjs';
import { noteFired } from './check-fires.mjs';
import { readPlacement, placementSaid, samePlacement } from './side-by-side.mjs';

export const STATUS = { checked: 'Checked', checkable: 'Checkable', judgment: 'Judgment' };

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Lower case and no accents: "não contém" and "nao contem" are the same words.
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const hash = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 8);

const lowerFirst = (s) => { const t = flat(s).replace(/[.!?]+$/, ''); return t && !/^[A-Z]{2}/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; };
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── The words, in English and Portuguese, without accents ───────────────────────────────────────────────────────────
// "no" is a no in English and "in the" in Portuguese: a rule in Portuguese says no with não, nunca, jamais.
const NEG_EN = /\b(never|not|no|don'?t|do not|doesn'?t|does not|cannot|can'?t|must not|mustn'?t|shouldn'?t|should not|avoid\w*|forbid\w*|nunca|nao|jamais|evit\w*|proib\w*)\b|n't\b/;
const NEG_PT = /\b(never|not|don'?t|do not|nunca|nao|jamais|evit\w*|proib\w*)\b/;
const MUST = /\b(must|always|required|requires?|needs?|has to|have to|should|every|each|sempre|deve\w*|tem de|tem que|teem de|precisa\w*|obrigatori\w*|cada)\b/;
// What a component always has: said with a must, and a verb or a with before what it has.
const REQ = /\b(must|always|required|requires?|needs?|has to|have to|sempre|deve\w*|tem de|tem que|precisa\w*|obrigatori\w*)\b/;
const HAVE = /\b(have|has|set|give|include|carry|provide|pass|with|ter|tem|teem|definir|define|levar|leva|incluir|inclui|passar|com)\b/;
const PT_WORDS = /\b(nao|nunca|sempre|deve\w*|usar|usa|usa-o|usa-a|utiliz\w*|coloca\w*|escrev\w*|quando|ecra|tela|pagina|componente|dentro|com|para|um|uma|sem|seu|sua|tem|isto|este|esta|cada|outr[oa]s?|apenas|so|nem|ou|mais|ser|sao|os|das|dos|nas|nos|na|em|ao|pelo|pela|de|da|forma|tom|cor|cores|botao|botoes|cartao)\b/g;
// Portuguese: two of its own words, or one and the accents it writes (ã, õ, ç, ê…), before they are taken off.
const isPt = (t, raw = '') => { const n = new Set(t.match(PT_WORDS) ?? []).size; return n >= 2 || (n >= 1 && /[ãõçâêôàáéíóú]/i.test(raw)) || /\b(mant[eé]m|mantenha|coerentes?|adequad[oa]s?)\b/i.test(raw); };
const WITHOUT = /\b(without|sem)\b/;
const INSIDE = /\b(inside|within|into|in|nested in|under|dentro d[eoa]s?|dentro|em|no|na|num|numa|nos|nas)\b/;
const HOLDS = /\b(contains?|containing|holds?|holding|wraps?|wrapping|around|contem|conter|contenha|conte|inclui\w*|envolve\w*)\b/;
const PUT = /\b(put|place|nest|coloca\w*|poe|por|insere|inserir|aninha\w*)\b/;
const ANOTHER = /\b(another|other|outr[oa]s?)\b/;
const PRONOUN = /\b(it|this|this component|isto|este|esta|ele|ela|dele|dela|nele|nela)\b/;
const INSTEAD = /\b(instead of|rather than|in place of|em vez de|em lugar de|ao inves de)\b/;
const USE = /\b(use|uses|using|prefer|usa|use-se|usar|utiliza\w*|prefir\w*)\b/;
const IMPORT_W = /\b(import\w*|importa\w*|package|pacote|library|biblioteca)\b/;
const COUNT = { one: 1, a: 1, an: 1, single: 1, 1: 1, um: 1, uma: 1, unico: 1, unica: 1, two: 2, 2: 2, dois: 2, duas: 2, three: 3, 3: 3, tres: 3 };
const NUM = '(one|a single|single|1|two|2|three|3|um|uma|um unico|uma unica|dois|duas|tres)';
const PLACE = '(screen|page|view|form|dialog|modal|section|panel|ecra|tela|pagina|vista|formulario|dialogo|seccao|secao|painel)s?';
const MAX_HEAD = new RegExp(`\\b(?:only|just|at most|no more than|never more than|a maximum of|maximum of|max|apenas|so|somente|no maximo|nunca mais (?:de|do que)|um maximo de)\\s+${NUM}\\b`);
const MAX_PER = new RegExp(`\\b${NUM}\\b[^.;]{0,60}?\\b(?:per|each|every|on (?:a|one|each|the)|in (?:a|one|each)|por|em cada|de cada|num|numa)\\s+${PLACE}\\b`);
// What the edit check holds on every edit, whatever the component: said by the rule's own words.
const UNIVERSAL = [
  { test: (t) => /\b(colou?rs?|cor(es)?|hex)\b|#[0-9a-f]{3,8}\b/.test(t) && /\b(tokens?|variab\w*|hard.?cod\w*|by hand|raw|literal|a mao|fix[oa]s?|diretamente|hex)\b/.test(t), check: 'the edit check: a colour written by hand', by: 'edit' },
  { test: (t) => /\b(spacing|padding|margins?|gaps?|radius|radii|corners?|font.?sizes?|espacament\w*|margens?|raios?|cantos?|tamanhos? d[ea] (letra|fonte))\b/.test(t) && /\b(tokens?|variab\w*|hard.?cod\w*|by hand|px|rem|a mao|fix[oa]s?|diretamente)\b/.test(t), check: 'the edit check: a size written by hand', by: 'edit' },
  { test: (t) => /\b(css variables?|custom propert\w*|variaveis css)\b/.test(t), check: 'the edit check: a CSS variable declared nowhere', by: 'edit' },
  { test: (t) => /\b(alt text|alt|texto alternativo)\b/.test(t) && /\b(images?|imagens?|img)\b/.test(t), check: 'the static accessibility check: an image with no alt', by: 'a11y' },
  { test: (t) => /\b(icon.?only|only an icon|so (com )?(um )?icone|apenas (com )?(um )?icone)\b/.test(t) && /\b(label|name|aria-label|nome|rotulo)\b/.test(t), check: 'the static accessibility check: a button or link with only an icon and no name', by: 'a11y' },
  { test: (t) => /\b(outline|focus ring|anel de foco|contorno de foco)\b/.test(t) && /\b(remov\w*|none|hide|tira\w*|retira\w*|esconde\w*)\b/.test(t), check: 'the static accessibility check: a focus outline removed', by: 'a11y' },
  { test: (t) => /eslint-disable|stylelint-disable|ts-ignore|ts-expect-error|ts-nocheck|biome-ignore|\b(switch|turn) (a |the )?(lint|checks?) off\b|\bdesativ\w* (o |a )?(lint|verifica\w*)/.test(t), check: 'the edit check: a comment that switches a check off', by: 'edit' },
  { test: (t, ctx) => ctx.tailwind && /\b(arbitrary values?|valores? arbitrari\w*)\b|\w-\[[^\]]+\]/.test(t), check: 'the edit check: a Tailwind class with a value in brackets', by: 'edit' },
  { test: (t) => /\b(only the values|values (it|the prop|each prop) takes|as (its|the) contract names|valores que \w+ aceita)\b/.test(t), check: 'the edit check: a prop value the component does not take', by: 'edit' },
];
// What makes a rule vague: words that leave the case to whoever reads it. Said only of a rule that names nothing else.
const VAGUE = /\b(appropriate(ly)?|proper(ly)?|correct(ly)?|the right way|where (it )?(makes sense|needed|appropriate)|as (needed|appropriate)|when (needed|necessary|appropriate|it makes sense)|sparingly|overuse\w*|too (many|much)|consistent(ly)?|coheren\w*|clear(ly)?|concise(ly)?|short|good|well|nice(ly)?|careful(ly)?|wise(ly)?|best practices?|follow the guidelines|meaningful(ly)?|sensibl[ey]|reasonabl[ey]|accessib\w*|adequad\w*|apropriad\w*|corretamente|devidamente|quando (necessario|fizer sentido|apropriado)|com moderacao|moderad\w*|com cuidado|abus\w*|demasiad\w*|consisten\w*|coerente\w*|clar[oa]s?|concis[oa]s?|curt[oa]s?|bem|boas praticas|siga as (diretrizes|regras)|sensat\w*|razoav\w*|significativ\w*|acessiv\w*)\b/;

// ── What the system has, as the rules are read against it ───────────────────────────────────────────────────────────
// components: { name: { props: { prop: { options?, type? } }, slots?: [name] } }; tokens: [--x]; authored: the authored
// contract; catalog: contracts/catalog.json; imports: ds-config.json → imports. → the context classifyRule reads.
export function ruleContext({ components = {}, tokens = [], authored = {}, catalog = {}, imports = {}, editCheck = true, a11yStatic = true, tailwind = false, judged = false } = {}) {
  const names = Object.keys(components).filter((n) => !/^[_.]/.test(n));
  for (const n of Object.keys(catalog?.components ?? {})) if (!names.includes(n)) names.push(n);
  return {
    names, components, tokens: new Set(tokens), authored: authored ?? {}, catalog: catalog?.components ?? {},
    replaced: imports?.replaced && typeof imports.replaced === 'object' ? imports.replaced : {}, system: typeof imports?.system === 'string' ? imports.system : null,
    guards: guardsOf(authored ?? {}), editCheck, a11yStatic, tailwind, judged,
  };
}

// The context from what the last run wrote: the code capture's props and slots, Figma's properties, the catalog, the
// authored contract and the config. components: the components as another reader already has them (intent-truth.mjs's
// facts), to read nothing twice.
export function readRuleContext(ROOT, cfg = {}, { components = null } = {}) {
  const json = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const code = json(codeSnapshotPath(cfg)) ?? {};
  let comps = components;
  if (!comps) {
    comps = {};
    const add = (n) => (comps[n] ??= { props: {} });
    for (const [n, a] of Object.entries(code.api ?? {})) {
      const c = add(n);
      for (const [p, d] of Object.entries(a?.props ?? {})) c.props[p] = { type: d?.type ?? null, options: Array.isArray(d?.options) ? d.options.map(String) : null, ...(d?.open ? { open: d.open } : {}) };
      if (a?.slots?.named?.length) c.slots = [...a.slots.named];
    }
    for (const [n, x] of Object.entries(json(cfg.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json') ?? {})) {
      if (n.startsWith('_') || !x?.properties) continue;
      const c = add(n);
      for (const [k, d] of Object.entries(x.properties)) { const p = k.split('#')[0]; if (!c.props[p]) c.props[p] = { type: String(d?.type ?? '').toLowerCase() || null, options: Array.isArray(d?.variantOptions) ? d.variantOptions.map(String) : null }; }
    }
  }
  const tailwind = cfg.tailwind === true || (cfg.tailwind !== false && ['tailwind.config.js', 'tailwind.config.ts', 'tailwind.config.mjs', 'tailwind.config.cjs'].some((f) => existsSync(join(ROOT, f))));
  // Whether a model has judged the screens (--judge-pages): its judgments make a judgment rule assisted.
  const judged = existsSync(resolve(ROOT, OUT_DIR, 'page-judgment.json'));
  return ruleContext({ judged, components: comps, tokens: Object.keys(code.tokens ?? {}), authored: json(cfg.contracts?.authored ?? 'contract.authored.json') ?? {}, catalog: json(join(cfg.contracts?.out ?? 'contracts', 'catalog.json')) ?? {}, imports: cfg.imports ?? {}, editCheck: !(cfg.hooks === false || cfg.editCheck === false), a11yStatic: cfg.a11yStatic !== false, tailwind });
}

// ── Reading one rule ────────────────────────────────────────────────────────────────────────────────────────────────
// Every component the text names, in order, however it spells it (cardTile, CardTile, <card-tile>, card tile, Tiles),
// and the page's own component where the text says it, it or this. → [{ name, at, end, own? }]
// plain: a name that is one plain word counts wherever it stands, for a sentence that is read whole.
export function subjects(text, ctx, own, { plain = false } = {}) {
  const byKey = new Map(ctx.names.map((c) => [norm(c), c]).filter(([k]) => k.length > 2));
  const toks = [...String(text).matchAll(/<?\/?([\p{L}][\p{L}\d_-]*)/gu)].map((m) => ({ w: m[1], at: m.index }));
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    let hit = null;
    for (const span of [2, 1]) {
      const part = toks.slice(i, i + span);
      if (part.length < span) continue;
      const k = norm(part.map((t) => t.w).join(''));
      const name = byKey.get(k) ?? byKey.get(k.replace(/e?s$/, '')) ?? byKey.get(k.replace(/s$/, ''));
      // A name that is one plain word with a capital (a part as Figma names it: Value, Row, Page, Save) is that part
      // only when the rule writes it so, as a name mid-sentence or a tag: "a value", "the row" or "Save" opening a
      // sentence are the words, never a component put inside another.
      if (name && !plain && span === 1 && /^[A-Z][a-z]+$/.test(name)) {
        const before = String(text).slice(0, part[0].at), lead = !before.trim() || /[.:;!?]\s*$/.test(before);
        if (!(String(text)[part[0].at] === '<' || (/^[A-Z]/.test(part[0].w) && !lead))) continue;
      }
      if (name) { hit = { name, at: part[0].at, end: part[span - 1].at + part[span - 1].w.length }; i += span - 1; break; }
    }
    if (hit) { out.push(hit); continue; }
    if (own && PRONOUN.test(fold(toks[i].w)) && /^(it|this|isto|este|esta|ele|ela|dele|dela|nele|nela)$/i.test(fold(toks[i].w))) out.push({ name: own, at: toks[i].at, end: toks[i].at + toks[i].w.length, own: true });
  }
  return out;
}
const propsOf = (ctx, c) => ctx.components[c]?.props ?? Object.fromEntries(Object.entries(ctx.catalog[c]?.props ?? {}).map(([k, d]) => [d?.codeName ?? k, { type: d?.type ?? null, options: Array.isArray(d?.values) ? d.values.map(String) : null }]));
const slotsOf = (ctx, c) => [...new Set([...(ctx.components[c]?.slots ?? []), ...Object.entries(ctx.catalog[c]?.props ?? {}).filter(([, d]) => d?.type === 'children' || d?.slot).map(([k]) => k)])];
const word = (w) => new RegExp(`(?<![\\w-])${esc(fold(w))}(?![\\w-])`);

// The placement a sentence says, read against the system. → { guard } | { unknown } | null
// wrong: the text is from a list of what not to do.
export const placementOf = (text, component, ctx, { wrong = false } = {}) => readPlacement(text, { component, wrong, names: ctx.names, propsOf: (n) => propsOf(ctx, n), entryOf: (n) => ctx.catalog[n] ?? null,
  // "está" is a verb: without its accent it reads as "this one".
  find: (s) => subjects(s, ctx, component, { plain: true }).filter((x) => !x.own || !/[^\x00-\x7f]/.test(String(s).slice(x.at, x.end))) });

// The rule's own words, without the marks its page gives it: a level in brackets, a title it is led by.
const own = (r) => flat(String(r?.text ?? r ?? '').replace(/\s*\((must|should|may|required|recommended|optional)\)\s*$/i, ''));

// What a page itself says, but for one of its rules: its other lines and its examples' code. → text
const pageText = (entity, but) => [...['purpose', 'whenToUse', 'whenNotToUse', 'mistakes', 'limitations'].flatMap((k) => entity?.[k] ?? []), ...(entity?.rules ?? []).map((r) => r?.text ?? r).filter((r) => own(r) !== but), ...(entity?.sections ?? []).map((s) => s?.text ?? '')].map(String).join('\n');
// Whether a page's own text sets a prop to a value: prop="value" in an example, or the two named in one sentence.
const pageSets = (text, p, v) => new RegExp(`(?<![\\w-]):?${esc(p)}\\s*=\\s*\\{?\\s*["'\`]?${esc(v)}(?![\\w-])`, 'i').test(text)
  || text.split(/(?<=[.!?])\s+|\n/).some((s) => new RegExp(`\`:?${esc(p)}\``, 'i').test(s) && new RegExp(`\`${esc(v)}\``, 'i').test(s));

// A rewrite keeps the rule's meaning only when every word of what the rule is about is still in it: the words left
// once the vague ones, the component's own name and the words of any rule are taken off. "Button labels must clearly
// describe the action" is not about a label of three words, and two rules are never the same sentence.
const PLAIN = new Set(['must', 'should', 'always', 'never', 'every', 'each', 'with', 'that', 'this', 'these', 'those', 'have', 'their', 'them', 'they', 'there', 'when', 'where', 'which', 'from', 'into', 'only', 'also', 'more', 'most', 'than', 'then', 'been', 'being', 'make', 'made', 'keep', 'kept', 'used', 'uses', 'using', 'sure', 'ensure', 'need', 'needs', 'what', 'does', 'will', 'would', 'could', 'very', 'just', 'like', 'some', 'other', 'others', 'thing', 'things', 'component', 'components', 'deve', 'devem', 'sempre', 'nunca', 'para', 'quando', 'onde', 'forma', 'mantem', 'mantenha', 'cada', 'todos', 'todas', 'isto', 'este', 'esta', 'usar', 'como', 'mais', 'muito', 'pelo', 'pela', 'componente', 'componentes']);
const TEXTISH = /^(texts?|labels?|titles?|wording|copy|captions?|textos?|rotulos?|titulos?)$/;
const ruleWords = (s, component) => {
  const mine = words(component).filter((w) => w.length > 2);
  return (fold(s).replace(new RegExp(VAGUE.source, 'g'), ' ').match(/[a-z]{4,}/g) ?? []).filter((w) => !PLAIN.has(w) && !mine.some((m) => w.startsWith(m.slice(0, 4)) || m.startsWith(w.slice(0, 4))));
};
const words = (n) => String(n ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
export function keepsMeaning(rule, rewrite, component) {
  const said = fold(rewrite).match(/[a-z]{3,}/g) ?? [];
  return ruleWords(rule, component).every((w) => said.some((r) => r.slice(0, 4) === w.slice(0, 4)) || (TEXTISH.test(w) && said.some((r) => TEXTISH.test(r))));
}

// One rule. component: the page's own, or the one whose heading the rule is under on the page. under: that heading's
// component, when the rule is under one. → { text, status, check?, by?, guard?, proposal?: { text, place }, vague?,
// rewrite?, why }
export function classifyRule(text, { component = null, entity = null, under = null, from = null, level = null } = {}, ctx = ruleContext()) {
  const raw = own(text), t = fold(raw);
  const codes = [...raw.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim());
  const named = subjects(raw.replace(/`/g, ' '), ctx, component);
  const NEG = isPt(t, raw) ? NEG_PT : NEG_EN;
  const neg = NEG.test(t), must = MUST.test(t);
  // A rule that says what to do is never read as one that forbids: a "Do:" line, one that names its value as the one to
  // use instead, or one whose only "not" is a condition ("on rows that can't be chosen"). Read as forbidding, "Do: set
  // `disabled` on rows that can't be chosen" became a check that the component never takes `disabled`: the opposite.
  const says = /^(?:[^:]{1,60}:\s*)?do\s*:/i.test(raw) || /\binstead\b/.test(t) && !INSTEAD.test(t);
  // An aside in brackets ("a closing tour (no stepper, no illustration)") describes, never forbids.
  const forbids = neg && !says && NEG.test(t.replace(/\([^)]*\)/g, ' ').replace(/\b(?:can ?not|can'?t|won'?t|could ?n'?t|isn'?t|aren'?t|has no|have no)\b[^.;,]*/g, ' ').replace(/\bwithout (?:it|them|one)\b[^.;]*/g, ' '));
  const done = (x) => ({ text: raw, ...x, ...(x.status === 'checked' && x.by !== 'a11y' && x.by !== 'catalog' && !ctx.editCheck ? { status: 'checkable', off: true, check: `${x.check} (turned off: ds-config.json → editCheck)` } : {}) });
  const authored = ctx.authored?.components ?? {};
  const neverOf = (p) => [...ctx.guards.filter((g) => g.kind === 'pairing' && norm(g.parent) === norm(p) && !g.holds?.in?.some((x) => x.kind !== 'component')).map((g) => g.child), ...(Object.entries(authored).find(([n]) => norm(n) === norm(p))?.[1]?.neverCombineWith ?? []), ...(ctx.catalog[p]?.neverCombineWith ?? [])];
  const sameGuard = (g) => g.kind === 'placement' ? ctx.guards.find((x) => samePlacement(x, g)) : ctx.guards.find((x) => x.kind === g.kind && !x.holds?.in?.some((p) => p.kind !== 'component') && norm(x.component) === norm(g.component) && (g.kind !== 'props' && g.kind !== 'max' || JSON.stringify(Object.entries(x.props ?? {}).sort()) === JSON.stringify(Object.entries(g.props ?? {}).sort()))
    && (g.kind !== 'value' || String(x.value).toLowerCase() === String(g.value).toLowerCase()) && (g.kind !== 'requires' || norm(x.prop ?? x.slot) === norm(g.prop ?? g.slot)) && (g.kind !== 'max' || Number(x.max) === Number(g.max)));
  const guarded = (g, text, place) => {
    const had = sameGuard(g);
    return had ? done({ status: 'checked', by: 'edit', check: `the edit check, by the guard in contract.authored.json${had.key ? ` (${had.key})` : had.lesson ? ` (lesson ${had.lesson})` : ''}`, guard: g })
      : done({ status: 'checkable', guard: g, proposal: { text, place } });
  };

  // How two components sit together: read first, since "never beside", "between" and "last" say nothing of one inside
  // another. One that names a component the system does not have stays prose, and says which.
  const sits = placementOf(raw, component, ctx, { wrong: /not$/.test(String(level ?? '')) });
  if (sits?.guard) return guarded({ ...sits.guard, ...(from ? { readFrom: from } : {}) }, placementSaid(sits.guard), 'contract.authored.json → guards');
  if (sits?.unknown) return done({ status: 'judgment', unknown: sits.unknown, why: `it says where ${sits.unknown.join(' and ')} sits, and the system has no component of that name` });

  // A component put inside another: two of them named, or one inside another of its kind.
  if (forbids && named.length) {
    let pair = null;
    // A pronoun stands for the page's own component only in the rule's first sentence or clause: after a ";" or a full
    // stop, "it" is what that clause is about ("Don't put navigation in the bar; place it in the page content" moves
    // the navigation, not the component), so it never makes one half of a pair.
    // And the two must be in the clause that forbids: in "Don't put links in the bar; place them in the page content
    // as a tertiary button", the second clause says where they go instead, so a page and a button there are no pair.
    const clauses = [...raw.matchAll(/[^;.]+(?:[;.]|$)/g)].map((m) => ({ at: m.index, end: m.index + m[0].length, text: m[0] }));
    const forbidding = clauses.filter((c) => NEG.test(fold(c.text)));
    const inForbidding = (x) => !forbidding.length || forbidding.some((c) => x.at >= c.at && x.at < c.end);
    const pairable = named.filter((x) => !(x.own && /;|\.\s/.test(raw.slice(0, x.at))) && inForbidding(x));
    const [a, b] = pairable;
    // A rule only for some cases ("in a table that only displays data", "when the records have no date", "in place of
    // the form layout") is not one that holds always: never a check that one never contains the other.
    const some = (x) => /\b(when|whenever|if|unless)\b/.test(x) || INSTEAD.test(x);
    const qualified = (x) => /^\s*(that|which|who|where|whose|when|if|unless|with|without)\b/.test(fold(raw.slice(x.end)));
    if (!a) pair = null;
    else if (b && a.name !== b.name && (some(fold(raw.slice(a.end, b.at))) || qualified(b))) pair = null;
    else if (b && a.name !== b.name) {
      const between = fold(raw.slice(a.end, b.at)), before = fold(raw.slice(0, a.at));
      if (HOLDS.test(between)) pair = { parent: a.name, child: b.name };
      else if (INSIDE.test(between) || (PUT.test(before) && INSIDE.test(`${between} in`))) pair = { parent: b.name, child: a.name };
    } else if (pairable.every((x) => x.name === a.name) && ((INSIDE.test(fold(raw.slice(a.end))) || HOLDS.test(fold(raw.slice(a.end)))) && ANOTHER.test(fold(raw.slice(a.end))) || /\b(nest(ed|ing)?|aninha\w*)\b/.test(t))) pair = { parent: a.name, child: a.name };
    if (pair) {
      const g = { kind: 'pairing', ...pair };
      const p = Object.keys(ctx.catalog).find((n) => norm(n) === norm(pair.parent));
      const def = p ? ctx.catalog[p] : null;
      const open = Object.values(def?.props ?? {}).some((e) => e?.type === 'children' && !e.slot?.preferredOnly);
      if (neverOf(pair.parent).some((x) => norm(x) === norm(pair.child))) return done({ status: 'checked', by: 'edit', check: `the edit check's nesting rules (contract.authored.json or the catalog → ${pair.parent}.neverCombineWith)`, guard: g });
      if (def?.children?.length && !def.children.some((x) => norm(x) === norm(pair.child)) && !open && pair.parent !== pair.child) return done({ status: 'checked', by: 'edit', check: `the edit check's nesting rules (the catalog: ${pair.parent} holds only ${def.children.join(', ')})`, guard: g });
      return done({ status: 'checkable', guard: g, proposal: { text: `${pair.parent} never contains ${pair.child}.`, place: `contract.authored.json → ${pair.parent}.neverCombineWith` } });
    }
  }

  // An import, and the one that replaces it.
  if (IMPORT_W.test(t) || /\bfrom\b/.test(t)) {
    const mods = [...raw.matchAll(/[`'"]((?:@[\w.-]+\/)?[\w.-]+(?:\/[\w.@-]+)*)[`'"]/g)].filter((m) => /[@/]/.test(m[1]) || IMPORT_W.test(t)).map((m) => ({ v: m[1], at: m.index }))
      .filter((m) => !/^--/.test(m.v) && !ctx.names.some((n) => norm(n) === norm(m.v)));
    if (mods.length && (neg || INSTEAD.test(t))) {
      const io = INSTEAD.exec(t), n = NEG.exec(t);
      let wrong = null, right;
      if (io) { wrong = mods.find((m) => m.at > io.index) ?? null; right = mods.filter((m) => m.at < io.index).pop() ?? null; }
      else { wrong = mods.find((m) => m.at > n.index) ?? mods[0]; right = mods.find((m) => m !== wrong) ?? null; }
      const to = right?.v ?? (wrong && ctx.system && wrong.v !== ctx.system ? ctx.system : null);
      if (wrong && to) {
        if (ctx.replaced[wrong.v]) return done({ status: 'checked', by: 'edit', check: 'the edit check\'s imports (ds-config.json → imports.replaced)', guard: { kind: 'import', from: wrong.v, to: ctx.replaced[wrong.v] } });
        return done({ status: 'checkable', guard: { kind: 'import', from: wrong.v, to }, proposal: { text: `Never import from ${wrong.v}; import from ${to}.`, place: 'ds-config.json → imports.replaced' } });
      }
    }
  }

  // The component the rule is about, for what follows: the first it names, else the page's.
  const about = named.find((x) => !x.own)?.name ?? component ?? named[0]?.name ?? null;
  const props = about ? propsOf(ctx, about) : {};
  // Its props as the rule sets them: prop="value", `prop=value`, a value only one of its props takes (`loud`), or a prop
  // and one of its values named in words ("the loud tone").
  const setsOf = () => {
    const out = {};
    for (const m of raw.matchAll(/(?<![\w-]):?([a-zA-Z][\w-]*)\s*=\s*\{?\s*["'`]?([\w-]+)["'`]?/g)) if (!/^(class|style|id|key|href|src)$/i.test(m[1]) && (props[m[1]] || !Object.keys(props).length)) out[m[1]] = m[2];
    for (const [p, d] of Object.entries(props)) {
      if (out[p] || !d?.options?.length) continue;
      const opts = d.options.filter((o) => String(o).length > 1 && !/^(true|false)$/i.test(o));
      const coded = opts.find((o) => codes.some((c) => norm(c) === norm(o)));
      const others = Object.entries(props).filter(([q, e]) => q !== p && (e?.options ?? []).some((o) => norm(o) === norm(coded)));
      if (coded && !others.length) { out[p] = coded; continue; }
      const inWords = opts.find((o) => norm(o).length > 2 && word(o).test(t));
      if (inWords && (word(p).test(t) || !Object.entries(props).some(([q, e]) => q !== p && (e?.options ?? []).some((o) => norm(o) === norm(inWords))))) out[p] = inWords;
    }
    return out;
  };
  const sets = about ? setsOf() : {};

  // At most so many of a component on one screen.
  const maxM = MAX_HEAD.exec(t) ?? MAX_PER.exec(t);
  const most = /\b(at most|no more than|never more than|a maximum of|no maximo|nunca mais|um maximo de)\b/.test(t);
  const per = MAX_PER.test(t) && (/\b(per|por)\s/.test(t) || /\b(only|just|single|unic[oa]|apenas|so|somente)\b/.test(t));
  // What it counts is the component itself: the words after the number name it, or say nothing else ("at most one per
  // screen"). A rule that counts something else in it ("a maximum of 2 visible buttons", under an action bar's heading)
  // is not a count of the component on a screen; nor one about another component's count with no screen named.
  const countsIt = () => {
    const head = MAX_HEAD.exec(t) === maxM, from = maxM.index + (head ? maxM[0].length : maxM[1].length);
    const rest = /^[^.,;:]*?(?=\b(?:per|each|every|on|in|por|em|de cada|num|numa)\b|[.,;:]|$)/.exec(t.slice(from))?.[0] ?? '';
    const said = raw.slice(from, from + rest.length).trim();
    const counted = !said || /^(of (it|them)|instances?|times?)$/i.test(said) || subjects(said.replace(/`/g, ' '), ctx, component).some((x) => norm(x.name) === norm(about));
    const place = MAX_PER.test(t) || new RegExp(`\\b${PLACE}\\b`).test(t);
    return counted && (!under || norm(under) === norm(about) || place);
  };
  if (maxM && about && (most || per) && countsIt()) {
    const n = COUNT[maxM[1].split(/\s+/).pop()] ?? COUNT[maxM[1]] ?? 1;
    const g = { kind: 'max', component: about, ...(Object.keys(sets).length ? { props: sets } : {}), max: n };
    const withP = Object.entries(sets).map(([k, v]) => `${k}="${v}"`).join(' and ');
    return guarded(g, `At most ${n} ${about}${withP ? ` with ${withP}` : ''} on one screen.`, 'contract.authored.json → guards');
  }

  // A prop combination or value not allowed.
  // Never a guard that contradicts the component: one value forbidden outright that its code lists as one it takes
  // (`saving`, a state the code accepts, in "saving and saved states must be perceivable… not only by colour"), or a
  // setting the page's own lines use. Such a rule means something else, and stays one a person judges.
  const takesInCode = (p, v) => { const d = props[p]; return !!d?.options?.length && (d.from ?? 'the code') === 'the code' && d.optionsFrom !== 'Figma' && d.options.some((o) => norm(o) === norm(v)); };
  const elsewhere = entity ? pageText(entity, raw) : '';
  const contradicts = (s) => { const e = Object.entries(s); return (e.length === 1 && takesInCode(...e[0])) || (!!elsewhere && e.every(([p, v]) => pageSets(elsewhere, p, v))); };
  // The value forbidden is in the forbidding clause itself, never only in its condition ("do not emit a click when the
  // item is already selected" forbids the click, never the selected state).
  const nAt = NEG.exec(t), forbidClause = nAt ? t.slice(nAt.index).split(/[.;]/)[0].replace(/\b(?:when|if|once|while|unless|after|before)\b.*$/, '') : '';
  const valuesForbidden = (s) => Object.values(s).every((v) => fold(forbidClause).includes(fold(String(v))));
  if (forbids && about && Object.keys(sets).length && !WITHOUT.test(t) && valuesForbidden(sets)) {
    const bad = Object.entries(sets).filter(([p, v]) => props[p]?.options?.length && !props[p].options.some((o) => norm(o) === norm(v)) && !(props[p].open && takesValue(props[p], v) !== 'no'));
    if (bad.length) return done({ status: 'checked', by: 'edit', check: `the edit check's prop values: \`${bad[0][0]}\` takes ${props[bad[0][0]].options.map((o) => `\`${o}\``).join(', ')}, so \`${bad[0][1]}\` is flagged`, guard: { kind: 'props', component: about, props: sets } });
    const list = Object.entries(sets).map(([k, v]) => `${k}="${v}"`).join(' with ');
    if (!contradicts(sets)) return guarded({ kind: 'props', component: about, props: sets }, `${about} never takes ${list}.`, 'contract.authored.json → guards');
  }

  // A prop or a slot the component always has ("Tile always has a `title`", "never a Tile without a title").
  // "Without it, no tooltip is shown" says what happens, not that it must be there.
  const req = (REQ.test(t) && !neg && HAVE.test(t.slice(REQ.exec(t).index))) || (forbids && WITHOUT.test(t));
  if (about && req) {
    const from = Math.max(0, (neg ? WITHOUT.exec(t) : REQ.exec(t))?.index ?? 0);
    const slots = slotsOf(ctx, about);
    const pick = codes.map((c) => c.replace(/^[:#@]/, '')).find((c) => props[c] || slots.includes(c) || /^aria-[a-z]+$/.test(c))
      ?? [...Object.keys(props), ...slots].filter((p) => norm(p).length > 2 && word(p).test(t.slice(from))).sort((a, b) => t.slice(from).search(word(a)) - t.slice(from).search(word(b)))[0];
    if (pick) {
      const slot = !props[pick] && slots.includes(pick);
      const g = { kind: 'requires', component: about, ...(slot ? { slot: pick } : { prop: pick }) };
      return guarded(g, slot ? `${about} always has its ${pick} slot.` : `${about} always has \`${pick}\`.`, 'contract.authored.json → guards');
    }
  }

  // A token or a value never to write, and the one to write instead.
  const values = [...raw.matchAll(new RegExp(String.raw`var\(\s*(--[\w-]+)\s*\)|(${VAR_NAME})|(#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\([^)]*\)|(?<![\w.-])\d*\.?\d+(?:px|rem)\b)`, 'g'))].map((m) => ({ v: m[1] ?? m[2] ?? m[3], at: m.index, token: !!(m[1] ?? m[2]) }));
  if (neg && values.length) {
    const io = INSTEAD.exec(t), n = NEG.exec(t);
    let wrong, right;
    if (io) { wrong = values.find((x) => x.at > io.index) ?? values[0]; right = values.filter((x) => x.at < io.index).pop() ?? null; }
    else { wrong = values.find((x) => x.at > n.index) ?? values[0]; const u = USE.exec(t.slice(n.index)); right = values.find((x) => x !== wrong && (!u || x.at > n.index + u.index)) ?? values.find((x) => x !== wrong) ?? null; }
    if (right && right.v === wrong.v) right = null;
    if (!wrong.token) return done({ status: 'checked', by: 'edit', check: /px|rem/.test(wrong.v) ? 'the edit check: a size written by hand' : 'the edit check: a colour written by hand', guard: { kind: 'value', value: wrong.v } });
    if (ctx.tokens.size && !ctx.tokens.has(wrong.v)) return done({ status: 'checked', by: 'edit', check: 'the edit check: a CSS variable declared nowhere', guard: { kind: 'value', value: wrong.v } });
    const on = named.find((x) => !x.own)?.name ?? component ?? null;
    const g = { kind: 'value', value: wrong.v, ...(right ? { use: right.v } : {}), ...(on ? { component: on } : {}) };
    return guarded(g, `${wrong.v} is never written${on ? ` on ${on}` : ''}${right ? `; use ${right.v}` : ''}.`, 'contract.authored.json → guards');
  }

  // What the engine's checks hold on every edit, whatever the component.
  if (neg || must || USE.test(t)) for (const u of UNIVERSAL) if (u.test(t, ctx) && (u.by !== 'a11y' || ctx.a11yStatic)) return done({ status: 'checked', by: u.by, check: u.check });

  // Vague: it names nothing a reviewer could look for.
  const concrete = codes.some((c) => !component || norm(c) !== norm(component)) || named.some((x) => !x.own && x.name !== component) || values.length
    || /\d/.test(t) || new RegExp(`\\b${NUM}\\b`).test(t) && /\b(per|por|at most|no maximo)\b/.test(t)
    || Object.entries(props).some(([p, d]) => (norm(p).length > 3 && word(p).test(t)) || (d?.options ?? []).some((o) => norm(o).length > 3 && word(o).test(t)));
  // A word with a capital in the middle of a sentence is a name (a button's label: "Put Secondary, Cancel, Clear, or Back
  // before Primary"), never a vague word.
  const loose = fold(raw.replace(/(?<=[\s,(;:/])[A-Z][\w-]*/g, ' '));
  if (!concrete && VAGUE.test(loose)) {
    const said = rewriteOf(raw, { component: component ?? about, entity }, ctx);
    const rewrite = said && keepsMeaning(raw, said, component ?? about) ? said : null;
    return done({ status: 'judgment', vague: true, ...(rewrite ? { rewrite } : {}), why: 'It names no component, prop, value, token or count: a reviewer cannot tell whether a screen follows it.' });
  }
  return done({ status: 'judgment' });
}

// ── A vague rule, rewritten ─────────────────────────────────────────────────────────────────────────────────────────
// One sentence a reviewer can check, in the rule's own language, from what the page says and the component has: at most
// one on a screen for "sparingly", the same prop on every one for "consistently", a short label for "clear", an
// accessible name for "accessible", and else its own When to use. null when the page says nothing to write it from.
export function rewriteOf(text, { component = null, entity = null } = {}, ctx = ruleContext()) {
  const t = fold(text), C = component ?? null;
  if (!C) return null;
  const pt = isPt(t, text);
  const props = propsOf(ctx, C);
  const choice = Object.entries(props).find(([, d]) => (d?.options ?? []).length >= 2)?.[0] ?? null;
  const label = Object.keys(props).find((p) => /^(label|text|title|heading|caption|rotulo|texto|titulo)$/i.test(p)) ?? null;
  if (/\b(sparingly|overuse\w*|too (many|much)|com moderacao|moderad\w*|abus\w*|demasiad\w*)\b/.test(t)) return pt ? `Use no máximo um ${C} por ecrã.` : `Use at most one ${C} per screen.`;
  if (/\b(consistent(ly)?|coheren\w*|consisten\w*|coerente\w*)\b/.test(t)) return pt
    ? (choice ? `Todos os ${C} de um ecrã têm o mesmo \`${choice}\`.` : `Todos os ${C} de um ecrã têm as mesmas props.`)
    : (choice ? `Every ${C} on one screen takes the same \`${choice}\`.` : `Every ${C} on one screen is set with the same props.`);
  if (/\b(clear(ly)?|concise(ly)?|short|clar[oa]s?|concis[oa]s?|curt[oa]s?|meaningful|significativ\w*)\b/.test(t)) return pt
    ? `${label ? `O \`${label}\` de ${C}` : `O texto de ${C}`} diz o que faz em três palavras no máximo, a começar por um verbo.`
    : `${label ? `${C}'s \`${label}\`` : `${C}'s text`} says what it does in three words at most, starting with a verb.`;
  if (/\b(accessib\w*|acessiv\w*)\b/.test(t)) return pt
    ? `${C} tem sempre um nome acessível: o seu texto visível, ou \`aria-label\` quando não mostra texto.`
    : `${C} always has an accessible name: its visible text, or \`aria-label\` when it shows none.`;
  const when = (entity?.whenToUse ?? []).map(flat).find(Boolean);
  if (when) {
    const w = lowerFirst(when);
    if (pt) return /^(para|quando|em|no|na|onde|com)\b/i.test(fold(w)) ? `Use ${C} só ${w}.` : `Use ${C} só para isto: ${w}.`;
    return /^(to|for|when|where|in|on|with|inside)\b/i.test(w) ? `Use ${C} only ${w}.` : `Use ${C} only for this: ${w}.`;
  }
  const what = (entity?.purpose ?? []).map(flat).find(Boolean);
  if (what) return pt ? `Use ${C} só para o que a sua página diz que é: ${lowerFirst(what)}.` : `Use ${C} only for what its page says it is for: ${lowerFirst(what)}.`;
  return null;
}

// ── A page, and the layer ───────────────────────────────────────────────────────────────────────────────────────────
// A rule's key, as its proposal is answered: guard:<page>:<id> for its guard, rewrite:<page>:<id> for its rewrite.
export const ruleKey = (kind, page, text) => `${kind}:${page}:${hash(fold(own(text)))}`;
export const DRAFTED = /^\s*(\*\*|__)?draft\b/i;
// Every rule of a page, classified, with the answers the team gave its proposals. → { n, checked, checkable, judgment,
// vague, rules: [classifyRule + key?, answer?] } or null when the page has no rules.
// A page that documents several components writes each one's name as a heading among its rules ("PanelFooter", then its
// rules): that line is not a rule, and the rules under it are about that component, not the page's.
const headingOf = (text, ctx) => { const k = norm(text.replace(/[:#*_`]/g, '')); return k.length > 2 ? ctx.names.find((n) => norm(n) === k || `${norm(n)}s` === k) ?? null : null; };
// extra: sentences said elsewhere that place a component of this page (placement-sources.mjs), each with where it was read.
export function pageRules(entity, component, ctx, { decisions = {}, extra = [] } = {}) {
  const list = [];
  let under = null;
  for (const r of (entity?.rules ?? []).filter((x) => !x?.draftOf && !DRAFTED.test(String(x?.text ?? x)))) {
    const text = own(r); if (!text) continue;
    const h = headingOf(text, ctx);
    if (h) { under = component && norm(h) === norm(component) ? null : h; continue; }
    if (!list.some((x) => x.text === text)) list.push({ text, under, level: r?.level ?? null, ...(r?.example ? { example: r.example } : {}), ...(r?.decidedBy ? { decidedBy: r.decidedBy } : {}) });
  }
  for (const x of extra) if (!list.some((y) => fold(y.text).replace(/[.`]/g, '') === fold(own(x.text)).replace(/[.`]/g, ''))) list.push({ text: own(x.text), under: x.about && norm(x.about) !== norm(component) ? x.about : null, from: x.from });
  if (!list.length) return null;
  const classified = list.map(({ text, under: u, level, example, decidedBy, from }) => { const r = classifyRule(text, { component: u ?? component, entity, under: u, level, from: from ?? `the page ${entity?.name}, Rules` }, ctx); const kept = { level, example, decidedBy, text }; const missing = from ? [] : ruleMissing(kept); return { ...r, ...(from ? { from } : {}), ...(u ? { under: u } : {}), ...(level ? { level } : {}), ...(decidedBy ? { decidedBy } : {}), ...(missing.length ? { missing } : {}), ...verifiedBy(r, { judged: !!ctx?.judged }) }; });
  // One sentence proposed for two different rules keeps the meaning of neither: no rewrite for any of them.
  const twice = new Set(classified.map((r) => r.rewrite).filter((w, i, a) => w && a.indexOf(w) !== i));
  const rules = classified.map((r0) => {
    const r = r0.rewrite && twice.has(r0.rewrite) ? (({ rewrite, ...x }) => x)(r0) : r0;
    const kind = r.status === 'checkable' && r.proposal ? 'guard' : r.vague && r.rewrite ? 'rewrite' : null;
    if (!kind) return r;
    const key = ruleKey(kind, entity.name, r.text);
    return { ...r, key, ...(decisions[key]?.answer ? { answer: decisions[key].answer, answered: { by: decisions[key].by ?? null, at: decisions[key].at ?? null } } : {}) };
  });
  const count = (s) => rules.filter((r) => r.status === s).length;
  return { n: rules.length, checked: count('checked'), checkable: count('checkable'), judgment: count('judgment'), vague: rules.filter((r) => r.vague).length, rules };
}
function placementsByPage(snap, matched, ctx, placements, forEntity) {
  const out = new Map(), seen = [];
  const pageOf = (n) => { const hit = [...matched].find(([c]) => norm(c) === norm(n))?.[1]; return hit && (snap?.entities ?? []).includes(hit) ? hit : null; };
  for (const x of placements) {
    const home = x.page ? (snap?.entities ?? []).find((e) => e.name === x.page) ?? null : x.component ? pageOf(x.component) : null;
    const about = x.component ?? (home ? forEntity.get(home) ?? null : null);
    const r = placementOf(own(x.text), about, ctx, { wrong: !!x.wrong });
    if (!r) continue;
    const named = r.guard ? [r.guard.component, r.guard.other, r.guard.between] : subjects(x.text, ctx, null, { plain: true }).map((s) => s.name);
    const e = home ?? named.filter(Boolean).map(pageOf).find(Boolean);
    if (!e || (r.guard && seen.some((g) => samePlacement(g, r.guard)))) continue;
    // The page's own rule says it already.
    const says = (e.rules ?? []).some((y) => { const g = placementOf(own(y), forEntity.get(e) ?? null, ctx)?.guard; return g && r.guard && samePlacement(g, r.guard); });
    if (says) continue;
    if (r.guard) seen.push(r.guard);
    if (!out.has(e)) out.set(e, []);
    out.get(e).push({ text: x.text, from: x.from, about });
  }
  return out;
}
// Every page of the layer with rules. matched: Map(component → entity) (intent-layer.mjs → matchComponents).
// → Map(entity → pageRules)
// placements: what placement-sources.mjs read beside the rules. → each goes to its own page, or to the page of a
// component it names; a sentence already answered there is not asked twice.
export function layerRules(snap, matched, ctx, { decisions = {}, placements = [] } = {}) {
  const forEntity = pageOwners(matched);
  const out = new Map(), extra = placementsByPage(snap, matched, ctx, placements, forEntity);
  for (const e of snap?.entities ?? []) {
    if (e.kind === 'token') continue;
    const r = pageRules(e, forEntity.get(e) ?? null, ctx, { decisions, extra: extra.get(e) ?? [] });
    if (r) out.set(e, r);
  }
  return out;
}
// The totals over the pages. → { pages, n, checked, checkable, judgment, vague }
export function ruleTotals(byPage) {
  const t = { pages: 0, n: 0, checked: 0, checkable: 0, judgment: 0, vague: 0 };
  for (const r of byPage.values()) { t.pages++; for (const k of ['n', 'checked', 'checkable', 'judgment', 'vague']) t[k] += r[k]; }
  return t;
}

// The proposals the rules make, as intent-proposals.mjs keeps them: a guard for each checkable rule, a rewrite for each
// vague one. byPage: layerRules'. → Map(key → proposal)
export function ruleProposals(byPage) {
  const out = new Map();
  for (const [e, r] of byPage) {
    for (const x of r.rules) {
      if (!x.key) continue;
      const said = x.level ? { level: x.level } : {};
      if (x.key.startsWith('guard:')) out.set(x.key, { kind: 'guard', subject: x.guard.component ?? x.guard.parent ?? e.name, page: e.name, rule: x.text, guard: x.guard, place: x.proposal.place, effect: 'guard', ...said,
        proposal: `Hold the rule “${x.text.replace(/[.]$/, '')}” as a check: ${x.proposal.text}`,
        evidence: [`The edit check can hold it on every edit: ${x.proposal.text}`, ...(x.guard.readFrom ? [`Read from ${x.guard.readFrom}.`] : []), `A yes writes it into ${x.proposal.place}.`],
        inWords: plainCheck(x.proposal.text),   // the check said for a person: the page says this, never the file it is written to
        yes: `Written into ${x.proposal.place}: the edit check holds it on every edit from then on, and the rule says it is checked.`,
        no: 'It stays a rule agents read, and it is not proposed again.' });
      else out.set(x.key, { kind: 'rewrite', subject: x.under ?? e.name, page: e.name, rule: x.text, rewrite: x.rewrite, effect: 'draft', ...said,
        proposal: `Rewrite the rule “${x.text.replace(/[.]$/, '')}” as: ${x.rewrite}`,
        evidence: [x.why, 'The rewrite is one sentence a reviewer can check, from what the page and the component say.'],
        yes: 'The sentence is drafted on the page, under Rules, for the team to approve, and agents read the rule as it is until then.',
        no: 'The rule stays as it is.' });
    }
  }
  noteFired('rule-checks.mjs', [...out.values()]);
  return out;
}

// ── How each rule is verified, in DSDS's own words ─────────────────────────────────────────────────────────────────
// DSDS says, for a guideline, how it is held (checkedBy: automated, assisted or manual) and what verifies it (checks,
// each a target with its role). A checked rule is automated, pointing at the check that holds it; a judgment rule is
// assisted where a model judges the screens (--judge-pages has run), since a person still decides, and manual where
// it has not; a rule nothing holds yet (checkable, or vague) is manual. DSDS-03: an automated rule points at its check.
export const ENGINE_DOCS = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/';
export const CHECK_DOCS = {
  edit: { href: `${ENGINE_DOCS}docs/setup.md#every-ui-edit-is-checked-as-it-is-made`, role: 'lint' },
  a11y: { href: `${ENGINE_DOCS}docs/test-accessibility.md`, role: 'lint' },
  kept: { href: `${ENGINE_DOCS}docs/audit.md#differences-you-keep-on-purpose`, role: 'test' },
  judge: { href: `${ENGINE_DOCS}docs/creation.md#a-model-judges-each-screen-when-you-ask`, role: 'agent eval' },
  construction: { href: `${ENGINE_DOCS}docs/audit.md#a-rule-that-reached-zero-stays-at-zero`, role: 'lint' },
};
// → { checkedBy, checks? }
export function verifiedBy(r, { judged = false } = {}) {
  if (r?.status === 'checked') { const d = CHECK_DOCS[r.by] ?? CHECK_DOCS.edit; return { checkedBy: 'automated', checks: [{ ...d, ...(r.check ? { note: String(r.check) } : {}) }] }; }
  if (r?.status === 'judgment' && judged) return { checkedBy: 'assisted', checks: [{ ...CHECK_DOCS.judge, note: 'a model judges each screen against what the team wrote, and a person makes the call' }] };
  return { checkedBy: 'manual' };
}
// ── Each rule kept as a decision ────────────────────────────────────────────────────────────────────────────────
// A rule without the decision behind it is argued again by every agent. So each says three things: how strongly it
// binds (its level: must, should, may, should-not, must-not), the wrong move it exists to stop (its example, which for a
// must-not shows what not to do, or words that name it: instead of, rather than, never, avoid), and the decision that
// settled it (a link to a decision record, an ADR number, or a DSDS ref). Missing any is listed for the team, never a
// failure (the owner's choice, 22 November 2026): the exit code stays the findings'.
const NAMES_THE_MISTAKE = /\b(instead of|rather than|never|avoid|don.?t|do not|not to|no more than|at most|em vez de|nunca|evite|n[aã]o)\b/i;
const LINKS_A_DECISION = /\]\([^)]*(adrs?|decisions?)\/[^)]*\)|\bADR[-\s]?\d+\b|\b(decided in|see decision|decis[aã]o)\b/i;
export const RULE_PARTS = { level: 'how strongly it binds (must, should, never)', mistake: 'the wrong move it exists to stop', decision: 'the decision that settled it' };
// → ['level' | 'mistake' | 'decision'] what a rule lacks
export function ruleMissing({ level = null, example = null, decidedBy = null, text = '' } = {}) {
  const out = [];
  if (!level) out.push('level');
  if (!(example || /not$/.test(String(level ?? '')) || NAMES_THE_MISTAKE.test(text))) out.push('mistake');
  if (!(decidedBy || LINKS_A_DECISION.test(text))) out.push('decision');
  return out;
}
// The rules not yet kept as decisions, by page. → [{ page, text, missing }]
export function undecidedRules(byPage) {
  const out = [];
  for (const [e, r] of byPage ?? []) for (const x of r.rules ?? []) if (x.missing?.length) out.push({ page: e.name, text: x.text, missing: x.missing });
  return out;
}

// The promises with no check behind them: each must or must-not rule that nothing holds, by page. A rule nobody
// checks reads exactly like one a gate enforces, to a person and to an agent, so these are named. → [{ page, text, level, status }]
export function uncheckedPromises(byPage) {
  const out = [];
  for (const [e, r] of byPage ?? []) for (const x of r.rules ?? []) {
    if (!/^must(-not)?$/.test(String(x.level ?? '')) || x.status === 'checked') continue;
    out.push({ page: e.name, text: x.text, level: x.level, status: x.status });
  }
  return out;
}

// ── What people and agents read ─────────────────────────────────────────────────────────────────────────────────────
// The line each rule gets: its status and what holds it, what would, or its rewrite.
export function ruleSaid(r) {
  if (r.status === 'checked') return `checked by ${r.check}`;
  if (r.status === 'checkable') return r.off ? `checkable: ${r.check}` : `checkable as ${r.proposal.text}${r.answer === 'no' ? ' (declined)' : ''}`;
  if (r.unknown?.length) return `judgment: ${r.why}`;
  return r.vague ? `vague${r.rewrite ? `: rewrite as "${r.rewrite}"${r.answer === 'no' ? ' (declined)' : ''}` : ': write the case it means'}` : 'judgment: a person, or a model judging the page (--judge-pages)';
}
const MARK = { checked: '✓', checkable: '◇', judgment: '·' };
// For --check-intent: the totals, then each page's count and each rule with what holds it. → [lines]
export function ruleReport(byPage, { max = 40 } = {}) {
  const t = ruleTotals(byPage);
  if (!t.n) return [];
  const lines = [`📏 Rules: ${t.n} on ${t.pages} page${t.pages === 1 ? '' : 's'} · ${t.checked} checked · ${t.checkable} checkable · ${t.judgment} judgment${t.vague ? ` (${t.vague} vague)` : ''}`];
  let shown = 0;
  for (const [e, r] of byPage) {
    lines.push(`  ${e.name}${e.file ? ` (${e.file})` : ''}: ${r.n} rule${r.n === 1 ? '' : 's'} · ${r.checked} checked · ${r.checkable} checkable · ${r.judgment} judgment${r.vague ? ` (${r.vague} vague)` : ''}`);
    for (const x of r.rules) {
      if (shown++ >= max) continue;
      lines.push(`    ${MARK[x.status]} "${x.text.length > 120 ? x.text.slice(0, 119) + '…' : x.text}"`, `        ${ruleSaid(x)}${x.key && !x.answer ? `  [${x.key}]` : ''}`);
    }
  }
  if (shown > max) lines.push(`    … and ${shown - max} more rules.`);
  const undecided = undecidedRules(byPage);
  if (undecided.length) {
    lines.push(`📎 ${undecided.length} rule${undecided.length === 1 ? ' is' : 's are'} not yet kept as a decision: each rule says how strongly it binds, the wrong move it stops and the decision that settled it, or every agent argues it again.`);
    for (const x of undecided.slice(0, max)) lines.push(`    ${x.page}: "${x.text.length > 100 ? x.text.slice(0, 99) + '…' : x.text}" (no ${x.missing.map((m) => ({ level: 'level', mistake: 'mistake it stops', decision: 'decision behind it' })[m]).join(', no ')})`);
    if (undecided.length > max) lines.push(`    … and ${undecided.length - max} more.`);
  }
  const open = uncheckedPromises(byPage);
  if (open.length) {
    lines.push(`⚠️  ${open.length} must or must-not rule${open.length === 1 ? ' has' : 's have'} no check behind ${open.length === 1 ? 'it' : 'them'}: an agent that builds and one that reviews read the same words, and nothing tells them apart from a rule a check enforces.`);
    for (const x of open.slice(0, max)) lines.push(`    ${x.page}: "${x.text.length > 110 ? x.text.slice(0, 109) + '…' : x.text}" (${x.level}, ${x.status === 'checkable' ? 'a guard could hold it' : x.status === 'judgment' ? 'a person judges it' : 'nothing yet'})`);
  }
  return lines;
}
// What a contract gives agents for each rule: its words, its status and what holds it. Checked and checkable rules are
// hard constraints. Each says how it is verified, in DSDS's words (verifiedBy). → [{ text, status, check?, guard?, checkedBy, checks? }]
export function markedRules(rules, component, ctx, { entity = null, judged = !!ctx?.judged } = {}) {
  return (rules ?? []).map((text) => {
    const r = classifyRule(text, { component, entity }, ctx);
    return { text: String(text), status: r.status, ...(r.status === 'checked' ? { check: r.check } : r.status === 'checkable' ? { guard: r.proposal?.text ?? r.check } : {}), ...verifiedBy(r, { judged }) };
  });
}
