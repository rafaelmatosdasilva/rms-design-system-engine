// prototype-context.mjs - everything the engine knows about the system and the product, put in front of whoever
// makes a prototype, with what the person asked for in view.
//
// Figma alone gives a component and its options. The engine gathers much more, and a prototype uses all of it:
//   • Figma: each component's description, annotations (a `Role:` annotation is its role), each option's description,
//     the text styles and spacing tokens, the screen widths (breakpoints), the templates it composes
//     (figma-templates.snapshot.json) and the screens designers made (the screen capture);
//   • the code: what is built, which components hold which, the notes beside a component and above its CSS rule;
//   • what the team authored: contract.authored.json (whenNotToUse, useInstead, status, notes) and the layers of the
//     design intent (system, foundations, patterns, templates, pages, flows);
//   • the team's guidelines, committed or fetched from the Notion and GitLab links in ds-config.json: a section
//     named after a component goes with it, every other section is a rule for the product;
//   • each component's usage, as the control center shows it: When to use, When not to use, Common mistakes and
//     Limitations (from Figma's description and annotations, the code's note, or contract.authored.json guidance),
//     and its Do and Don't (the captions of the pictures in the references, or contract.authored.json examples).
// From the guidelines it also reads the rules a check can hold a prototype to ("one button per screen").
//
// loadContext reads files (and refreshes a guidelines link whose file is missing or old); the rest is pure.
import { byTier, ladderLine } from './rule-tiers.mjs';
import { sharedWith, matchNote, needsNothingMeets, THIN } from './request-phrases.mjs';
import { pointsNowhere, nowhereQuestions } from './template-body.mjs';
import { ruledOutLines } from './decisions.mjs';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { guidanceView } from './control-center-data.mjs';
import { isOpen } from './doc-source-dsds.mjs';
import { projectPath } from './names.mjs';
import { resolve, dirname, join } from 'node:path';
import { underRoot } from './shown-path.mjs';

const clean = (s) => String(s ?? '').replace(/@(deprecated|experimental|status|use-?instead|superseded-?by|replaced-?by|since|why|rationale)\b[ \t]*:?[^\n@]*/gi, ' ').replace(/\s+/g, ' ').trim();
// What a description or a note says a component is for, without what is there for whoever builds it: the engine's own
// placeholder ("captured from Figma"), Figma node ids, the class it maps to, a build stamp, a banner, a CSS sentence, a
// bare list of tokens. → the words left, or '' when nothing is left.
// What of a component's notes (Figma's annotations, the code's notes, what the team authored in design-intent.json)
// the agent composing a prototype is shown, and what it is not, with why, what to do and whether to remove it. Only
// the first NOTES_SHOWN are printed in its catalog block; a note that repeats its description or another note is
// dropped. i: the component in design-intent.json; purpose: what it is for, as the catalog says it.
export const NOTES_SHOWN = 3, RULES_SHOWN = 12;
export const NOTE_LEFT = {
  repeatsDescription: {
    why: 'It says what the component\'s description already says, so the agent is not given it twice.',
    fix: 'Nothing, or write what the description does not say (when not to use it, a limit) instead.',
    remove: 'Yes: the description already carries it.',
  },
  repeatsNote: {
    why: 'Another note on it says the same, so only that one is given.',
    fix: 'Keep it in one place, where the team keeps it up to date.',
    remove: 'Yes, this copy.',
  },
  notShown: {
    why: `Only the first ${NOTES_SHOWN} notes of a component are printed for the agent that composes a prototype; this one still helps match a request and rule a use out, but the agent does not read it.`,
    fix: 'Write it as a When to use or When not to use line of its Figma description, or on its intent-layer page: those are given in full.',
    remove: 'No, unless it says nothing that matters for using the component.',
  },
  linkOnly: {
    why: 'It is only a link (to a Figma frame, a page), and the agent cannot open a link, so nothing of it is given.',
    fix: 'Write in words what the agent should take from what it links to (when to use it, what not to do), and keep the link for people.',
    remove: 'No: keep the link and add the words.',
  },
  buildOnly: {
    why: 'It only says how the component is built (sizes, node ids, the class it maps to, CSS), which the agent reads from Figma and the code themselves, so nothing of it is given.',
    fix: 'If it should guide its use, say what it is for or when not to use it, in words.',
    remove: 'Yes, unless a developer needs it next to the code.',
  },
};
const noteFrom = (a) => (a?.layer ? `Figma annotation on its "${a.layer}" layer` : 'Figma annotation');
export function notesOf(i = {}, purpose = null) {
  const same = (a, b) => { const k = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return !!k(a) && !!k(b) && (k(a).includes(k(b)) || k(b).includes(k(a))); };
  const raw = [
    ...(i.design?.annotations ?? []).map((a) => ({ text: clean(a?.label ?? a), from: noteFrom(a), who: 'figma' })).filter((n) => n.text && !/^role\s*:/i.test(n.text)),
    { text: i.code?.note, from: 'the code (its note in the structure contract)', who: 'code' },
    { text: i.code?.cssComment, from: 'the code (the comment above its CSS rule)', who: 'code' },
    { text: i.authored, from: 'design-intent.json (authored)', who: 'person' },
  ].filter((n) => String(n.text ?? '').trim());
  const notes = [], left = [];
  for (const n of raw) {
    const t = intentText(n.text);
    // A note in the code that only says how it is built, is only a link or repeats another is the developers' own, kept
    // next to the code for them: never given to an agent, and never a note to remove either. Figma's notes, which
    // people and agents read, are.
    const say = (reason) => { if (n.who !== 'code') left.push({ text: String(n.text).replace(/\s+/g, ' ').trim(), from: n.from, who: n.who, reason, ...NOTE_LEFT[reason] }); };
    // Nothing left once what is there for whoever builds it is taken out: a link (the agent cannot open it), else build notes.
    if (!t || /^\S*https?:\/\/\S+$/.test(t)) { say(/https?:\/\//.test(n.text) ? 'linkOnly' : 'buildOnly'); continue; }
    if (same(t, purpose)) { say('repeatsDescription'); continue; }
    if (notes.some((o) => same(o.text, t))) { say('repeatsNote'); continue; }
    notes.push({ ...n, text: t });
  }
  for (const n of notes.slice(NOTES_SHOWN)) left.push({ text: n.text, from: n.from, who: n.who, reason: 'notShown', ...NOTE_LEFT.notShown });
  return { notes: notes.map((n) => n.text), left };
}

export function intentText(s) {
  let t = clean(s)
    .replace(/(^|\s)[\w/-]+ — captured from Figma by rms-design-system-engine\.?/gi, ' ')
    .replace(/─+\s*[^─]*?\s*─+|─+/g, ' ')
    .replace(/\(\s*(?:DS\s+)?(?:node\s+)?\d+[:-](?:\d+|…)(?:[^)]*)\)/gi, ' ')
    .replace(/\b(?:DS\s+)?node\s+\d+[:-]\d+\b|\bDS\s+\d+[:-]\d+\b/gi, ' ')
    .replace(/\s*→\s*\.[\w-]+/g, ' ')
    .replace(/\bBuilt base \.[\w-]+(?:\s*\([^)]*\))?\.?/gi, ' ')
    .replace(/\bbuilt base \.[\w-]+(?:\s*\([^)]*\))?/gi, ' ');
  const sentences = t.split(/(?<=[.;?])\s+/).map((x) => x.trim()).filter(Boolean).filter((x) => !isOpen(x))
    .filter((x) => !/::|var\(--|\b[a-z][a-zA-Z-]*=[\w.%-]+|\bCSS:|strokeSides/.test(x) && (x.match(/\d+(?:\.\d+)?px\b/g) ?? []).length < 2)
    .map((x) => x.replace(/:?\s*(?:[\w-]+\/[\w-]+(?:\/[\w-]+)*\s*,\s*){1,}[\w-]+\/[\w-]+(?:\/[\w-]+)*\s*\.?$/, '.'));
  const out = sentences.join(' ').replace(/\(\s*\)/g, ' ').replace(/\s+([.,;:])(?=\s|$)/g, '$1').replace(/([.;:,])\1+/g, '$1').replace(/^[\s.,;:]+|[\s,;:]+$/g, '').replace(/\s+/g, ' ').trim();
  return out.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length > 1 ? out : '';   // a bare name ("Input") says nothing
}
export const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);
const LAYERS = ['system', 'foundations', 'patterns', 'templates', 'pages', 'flows'];
// The words a request is never searched on, written as a person writes them. They are read in that same state: each
// entry is looked up by its own stem too, because wordsOf stems a request's words before it looks them up, so an
// entry whose stem differs from itself stopped nothing at all. Measured on a real system: "wireframe", the prototype
// recipe's own trigger word, reached the search as "wirefram" and scored components on it, and "this", "there" and
// "before" went in as "thi", "ther" and "befor". Four entries carried their own stem beside them, written in by
// hand, which is this defect met once and worked around rather than read - they are gone, the stemming covers them.
export const STOP_WRITTEN = ['the', 'and', 'for', 'with', 'that', 'this', 'from', 'each', 'some', 'like', 'one', 'our', 'your', 'their', 'use', 'using', 'used', 'make', 'made', 'page', 'screen', 'prototype', 'mock', 'wireframe', 'design', 'system', 'component', 'into', 'onto', 'when', 'what', 'which', 'where', 'who', 'how', 'you', 'there', 'them', 'they', 'then', 'than', 'have', 'has', 'are', 'was', 'were', 'will', 'can', 'not', 'all', 'any', 'only', 'also', 'it', 'a', 'an', 'to', 'of', 'on', 'in', 'or', 'is', 'be', 'by', 'as', 'at', 'up', 'new', 'show', 'once', 'after', 'before', 'more', 'other', 'too', 'see', 'its', 'lets', 'want', 'need', 'please', 'someone', 'something',
  // The same small words in Portuguese and Spanish: "ver" and "fica" matched a component's note that had them in brackets.
  'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas', 'aos', 'com', 'sem', 'por', 'para', 'pelo', 'pela', 'que', 'quem', 'qual', 'quais', 'quando', 'onde', 'como', 'mais', 'menos', 'muito', 'também', 'tambem', 'não', 'nao', 'sim', 'ser', 'estar', 'está', 'esta', 'este', 'isto', 'esse', 'essa', 'isso', 'ele', 'ela', 'eles', 'elas', 'seu', 'sua', 'seus', 'suas', 'meu', 'minha', 'nosso', 'nossa', 'são', 'foi', 'tem', 'têm', 'ter', 'pode', 'podem', 'fica', 'ficar', 'ver', 'mostra', 'mostrar', 'mostre', 'preciso', 'precisamos', 'quero', 'queremos', 'faz', 'fazer', 'ecrã', 'ecra', 'ecrãs', 'tela', 'página', 'pagina', 'protótipo', 'prototipo', 'maqueta', 'del', 'los', 'las', 'una', 'con', 'sin', 'muestra', 'quiero', 'necesito', 'pantalla'];
// A word reduced to its plainest form, so "tables" and "table" are one word. `es` comes off only where English
// puts it on - after s, x, z, ch, sh - because stripping it everywhere turned "files" into "fil" while "file"
// stayed "file", and the two never matched: a request naming a thing in the plural did not find the component
// whose own text names it in the singular. Found on a real design system, and it had been quietly weakening
// every match the engine makes.
// A word is also the thing it was made from. "Approve" and "Approval" are one idea to a person and were two here,
// so a request to approve an order never found the team's page named Operation Approval Flow - the documentation
// had the answer and the matching could not see it. The same held for confirm and confirmation, select and
// selection, and worst, approve and approving: the one stripped to "approv" and the other kept its silent e, so a
// word did not match itself.
//
// Each ending is taken off in an order that leaves the two families agreeing: -ation before -ion, so confirmation
// reaches confirm while operation and operate both reach oper; -ate before a trailing e, so operate does not stop
// at operat. A stem under four letters is not taken: "modal" is not "mod", "create" is not "cre", and a short word
// cut shorter matches everything. One stem a word, never several, so nothing is counted twice when a match is
// scored.
const ENDINGS = [
  [/(ies)$/, 'y'], [/(?<=[sxz]|ch|sh)es$/, ''], [/(?<!s)s$/, ''],
  [/(?<=[a-z]{4})(ed|ing)$/, ''],
  [/(?<=[a-z]{4})ation$/, ''], [/(?<=[a-z]{4})ate$/, ''], [/(?<=[a-z]{4})ion$/, ''],
  [/(?<=[a-z]{4})(al|ment|ance|ence)$/, ''],
  [/(?<=[a-z]{4})e$/, ''],
];
export const stemOf = (word) => ENDINGS.reduce((w, [re, to]) => w.replace(re, to), String(word));
// Every written entry and the stem it reduces to, so the list stops the word it names however the request writes it.
export const STOP = new Set(STOP_WRITTEN.flatMap((w) => [w, stemOf(w)]));
// The word a person wrote, by the stem it reduces to. What is said back to them is their own words: a stem is how
// the engine reads a word, not how anybody writes one, and "ruled out for messag" is not a sentence.
// A word is letters of any script, so a request in Greek, Russian or Japanese is read as words too: with only Latin
// letters such a request read as no words at all, and the catalog said nothing about it, not even that it found nothing.
export function asWritten(text) {
  const out = new Map();
  for (const raw of (String(text).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/\p{L}[\p{L}\p{N}]{2,}/gu) ?? [])) {
    const k = stemOf(raw);
    if (!out.has(k)) out.set(k, raw);
  }
  return out;
}
export const wordsOf = (s) => [...new Set((String(s).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/\p{L}[\p{L}\p{N}]{2,}/gu) ?? []).map(stemOf).filter((w) => w.length > 2 && !STOP.has(w)))];

// Markdown into sections: the text before the first heading, then one per heading (any level).
export function sectionsOf(text) {
  const parts = String(text).split(/^#{1,6}\s+(.+)$/m);
  const general = (parts.shift() || '').trim();
  const out = general ? [{ heading: null, body: general }] : [];
  for (let i = 0; i < parts.length; i += 2) if ((parts[i + 1] || '').trim()) out.push({ heading: parts[i].trim(), body: parts[i + 1].trim() });
  return out;
}

// Where each guidelines file comes from: a Notion or GitLab link (fetched into it), or committed as it is.
function originOf(file, cfg, targets) {
  const t = targets.find((x) => x.file === file);
  return t ? `${t.provider} (${t.url})` : 'committed';
}

// A guidelines link whose file is missing, or older than guidelines.maxAgeHours (24 by default), is fetched again,
// as the audit does: written to its committed file. No token, no network: the file stays as it is, and says so.
async function refreshLinks(ROOT, cfg, targets, { fetchLinks = true } = {}) {
  const notes = [];
  const maxAge = (cfg.guidelines?.maxAgeHours ?? 24) * 3600 * 1000;
  for (const t of targets) {
    const abs = resolve(ROOT, t.file);
    const fresh = existsSync(abs) && Date.now() - statSync(abs).mtimeMs < maxAge;
    if (fresh || !fetchLinks) { if (!existsSync(abs)) notes.push({ file: t.file, provider: t.provider, url: t.url, status: 'not fetched yet' }); continue; }
    try {
      const md = t.provider === 'Notion' ? await (await import('./notion-fetch.mjs')).fetchNotionMarkdown(t.url, {}) : await (await import('./gitlab-fetch.mjs')).fetchGitlabMarkdown(t.url, {});
      if (md && md.trim()) {
        const prev = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
        if (md !== prev) { mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, md); }
        notes.push({ file: t.file, provider: t.provider, url: t.url, status: 'fetched now' });
      } else notes.push({ file: t.file, provider: t.provider, url: t.url, status: existsSync(abs) ? 'kept (the link gave nothing)' : 'not fetched yet' });
    } catch { notes.push({ file: t.file, provider: t.provider, url: t.url, status: existsSync(abs) ? 'kept (could not fetch)' : 'not fetched yet' }); }
  }
  return notes;
}

const readJSON = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const age = (p) => { try { const h = (Date.now() - statSync(p).mtimeMs) / 3600000; return h < 1 ? 'under an hour ago' : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`; } catch { return null; } };

// Everything, read once for a prototype.
export async function loadContext(ROOT, cfg = {}, catalog = { components: {} }, { fetchLinks = true } = {}) {
  const sources = [];
  const { gitlabTargets, notionTargets, guidelineFiles, generateIntent } = await import('./intent-gen.mjs');
  const targets = [...notionTargets(cfg).map((t) => ({ ...t, provider: 'Notion' })), ...gitlabTargets(cfg).map((t) => ({ ...t, provider: 'GitLab' }))];
  const linkNotes = targets.length ? await refreshLinks(ROOT, cfg, targets, { fetchLinks }) : [];

  // The design intent: the sources read without writing; the file the audit keeps when there is one (it holds what
  // the team authored, which generateIntent carries over).
  let intent = null;
  const themeCss = Array.isArray(cfg.paths?.themeCSS) ? cfg.paths.themeCSS[0] : cfg.paths?.themeCSS;
  const intentFile = cfg.docs?.out ? resolve(ROOT, cfg.docs.out) : join(themeCss ? dirname(resolve(ROOT, themeCss)) : ROOT, 'design-intent.json');
  const structFile = resolve(ROOT, cfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json');
  try { if (existsSync(structFile) || cfg.figmaFileKey === '') intent = (await generateIntent(ROOT, cfg, { write: false })).intent; } catch { /* the catalog alone still says what each component is for */ }
  if (!intent) intent = readJSON(intentFile);

  const figmaDir = dirname(structFile);
  const propsFile = resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json');
  const varsFile = resolve(ROOT, cfg.paths?.snapshotVars ?? 'figma-vars.snapshot.json');
  if (existsSync(propsFile)) sources.push({ what: 'Figma', detail: `component descriptions, annotations and options (${cfg.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json'}, captured ${age(propsFile)})` });
  const vars = readJSON(varsFile) ?? {};
  if (existsSync(varsFile)) sources.push({ what: 'Figma', detail: `tokens, text styles and screen widths (${cfg.paths?.snapshotVars ?? 'figma-vars.snapshot.json'}, captured ${age(varsFile)})` });
  const templatesFile = [cfg.paths?.snapshotTemplates, 'figma-templates.snapshot.json', join(figmaDir, 'figma-templates.snapshot.json')].filter(Boolean).map((p) => resolve(ROOT, p)).find(existsSync);
  const tsnap = templatesFile ? readJSON(templatesFile) : null;
  const templates = Object.values(tsnap?.templates ?? {}).filter((t) => t?.name && Array.isArray(t.components));
  if (templates.length) sources.push({ what: 'Figma', detail: `${templates.length} template${templates.length === 1 ? '' : 's'} and the components each composes (${underRoot(ROOT, templatesFile)})` });
  const screensFile = [cfg.paths?.screenLayout, join(figmaDir, 'figma-screen-layout.snapshot.json'), 'figma-screen-layout.snapshot.json'].filter(Boolean).map((p) => resolve(ROOT, p)).find(existsSync) ?? null;
  const screens = screensFile ? (readJSON(screensFile)?.screens ?? []) : [];
  if (screens.length) sources.push({ what: 'Figma', detail: `${screens.length} designed screen${screens.length === 1 ? '' : 's'} (${underRoot(ROOT, screensFile)})` });
  // The product's screens designed in Figma, and the system's components each one uses (how many times): a new page for
  // a product is made of what its screens are made of.
  const screenCompsFile = [cfg.paths?.snapshotScreenComponents, join(figmaDir, 'figma-screen-components.snapshot.json'), 'figma-screen-components.snapshot.json'].filter(Boolean).map((p) => resolve(ROOT, p)).find(existsSync) ?? null;
  const productScreens = productScreensOf(screenCompsFile ? readJSON(screenCompsFile) : null, catalog);
  if (productScreens.length) sources.push({ what: 'Figma', detail: `${productScreens.length} designed product screen${productScreens.length === 1 ? '' : 's'} and the components each uses (${underRoot(ROOT, screenCompsFile)})` });
  if (Object.keys(catalog.components ?? {}).length) sources.push({ what: 'the code', detail: `${Object.keys(catalog.components).length} components, what each holds, notes beside them` });
  const authoredFile = cfg.contracts?.authored ? resolve(ROOT, cfg.contracts.authored) : join(ROOT, 'contract.authored.json');
  const authoredJson = existsSync(authoredFile) ? readJSON(authoredFile) : null;
  if (existsSync(authoredFile)) sources.push({ what: 'the team', detail: `${underRoot(ROOT, authoredFile)} (when not to use, what instead, status, notes, usage, do and don't)` });
  // Each component's Do and Don't: the captions of its pictures in the references (do/, dont/), then the examples
  // contract.authored.json names. The words are what a prototype needs; the pictures stay in the control center.
  const refsDir = resolve(ROOT, cfg.visualRefs ?? projectPath(ROOT, 'refs'), 'components');
  const examples = {};
  for (const name of Object.keys(catalog.components ?? {})) {
    const list = [];
    for (const kind of ['do', 'dont']) {
      const dir = join(refsDir, name.replace(/[^\w.-]+/g, '_'), kind);
      try { for (const f of readdirSync(dir).filter((x) => /\.png$/i.test(x)).sort()) list.push({ kind, caption: f.replace(/\.png$/i, '').replace(/^\d+[\s._-]+/, '') }); } catch { /* none */ }
    }
    for (const e of authoredJson?.components?.[name]?.examples ?? []) if (e?.caption && /^(do|dont|don't)$/i.test(e.kind ?? '')) list.push({ kind: /^do$/i.test(e.kind) ? 'do' : 'dont', caption: String(e.caption) });
    if (list.length) examples[name] = list;
  }
  if (Object.keys(examples).length) sources.push({ what: 'the team', detail: `Do and Don't of ${Object.keys(examples).length} component${Object.keys(examples).length === 1 ? '' : 's'}` });
  // The intent layer the design intent read (intent-layer.mjs): its pages, at the commit read, its drafts left out.
  const IL = intent?.intentLayer;
  if (IL?.pages) { const s = IL._source ?? {}; sources.push({ what: 'the intent layer', detail: `${IL.pages} page${IL.pages === 1 ? '' : 's'} from ${String(s.url ?? s.label ?? 'the intent layer').replace(/^https?:\/\//, '')}${s.ref ? ` @ ${s.ref}` : ''}${s.sha ? ` ${String(s.sha).slice(0, 8)}` : ''} (a line marked Draft, or one the system contradicts, is left out)` }); }
  if (intent && LAYERS.some((L) => intent[L]?.authored)) sources.push({ what: 'the team', detail: `the design intent's ${LAYERS.filter((L) => intent[L]?.authored).join(', ')}` });

  // The guidelines, section by section, each with where it comes from.
  const sections = [];
  for (const rel of guidelineFiles(cfg)) {
    const abs = resolve(ROOT, rel);
    if (!existsSync(abs)) continue;
    let text;
    try { text = readFileSync(abs, 'utf8'); } catch { continue; }
    const origin = originOf(rel, cfg, targets);
    sources.push({ what: 'guidelines', detail: `${rel} (${origin === 'committed' ? 'committed' : `from ${origin}, ${age(abs)}`})` });
    if (rel.toLowerCase().endsWith('.json')) {
      for (const [k, v] of Object.entries(readJSON(abs) ?? {})) if (typeof v === 'string' && v.trim()) sections.push({ heading: /^_?general$/i.test(k) ? null : k, body: v.trim(), file: rel });
    } else for (const s of sectionsOf(text)) sections.push({ ...s, file: rel });
  }
  for (const n of linkNotes.filter((x) => x.status === 'not fetched yet')) sources.push({ what: 'guidelines', detail: `${n.provider} link ${n.url}: not fetched yet (its token goes in .env; the engine names it when it runs)`, missing: true });

  const kept = (await import('./kept.mjs')).readKept(ROOT);
  if (kept.length) sources.push({ what: 'kept differences', detail: `${kept.length} kept on purpose (design-system-engine-kept.json)` });
  const ctx = contextFrom(catalog, intent, sections, { authored: authoredJson, examples, kept });
  // Without the passages written to steer an agent (planted-text.mjs): everything here is what somebody else wrote.
  const { handedOn, allowedText } = await import('./planted-text.mjs');
  return handedOn({ ...ctx, sources, templates, screens, screensFile, productScreens, breakpoints: await screensOf(ROOT, cfg, vars), linkNotes }, { allow: allowedText(ROOT) });
}

// The screens a product's designers made, from the components snapshot (figma-screen-components.snapshot.json): each
// screen's name, its product, and the system's components it uses, the most used first (icons and frames left out).
export function productScreensOf(snap, catalog = { components: {} }) {
  const known = new Set(Object.keys(catalog.components ?? {}));
  return Object.values(snap?.screens ?? {}).filter((s) => s?.name).map((s) => ({
    name: s.name, product: s.plugin ?? null,
    components: Object.entries(s.components ?? {}).filter(([n]) => known.has(n)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  })).filter((s) => s.components.length);
}
export const screenUses = (s) => s.components.map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ');

// The system's screen widths: { name, px } from the Figma breakpoints.
export function breakpointsOf(vars = {}) {
  return Object.entries(vars.breakpoints ?? {}).map(([name, v]) => ({ name, px: parseFloat(typeof v === 'object' ? v?.value ?? v?.$value : v) })).filter((b) => Number.isFinite(b.px));
}

// The same from the code, for a system whose Figma names none, or that has no Figma.
export async function screensOf(ROOT, cfg = {}, vars = {}) {
  const named = breakpointsOf(vars); if (named.length) return named;
  return (await import('./system-packages.mjs')).systemBreakpoints(ROOT, cfg).map((b) => ({ name: b.label, px: b.px }));
}

// { components: { name: { purpose, role, notes, notFor, useInstead, status, guidelines, options } }, rules, limits }
// extra: { authored: contract.authored.json, examples: { name: [{ kind: 'do' | 'dont', caption }] } }
export function contextFrom(catalog = { components: {} }, intent = null, sections = null, { authored = null, examples = {}, kept = [], aliases = {} } = {}) {
  const components = {};
  const open = [];   // what the documentation leaves open, for whoever asks: [{ name, where, text, from }]
  const openIn = (text, name, where, from) => { for (const x of clean(text).split(/(?<=[.;?])\s+/)) if (x && isOpen(x)) open.push({ name, where, text: x.trim(), from }); };
  const names = Object.keys(catalog.components ?? {});
  const byKey = new Map(names.map((n) => [n.toLowerCase().replace(/[^a-z0-9]/g, ''), n]));
  // Guideline sections named after a component go with it; the rest are the product's rules.
  const own = new Map();
  const rest = [];
  if (sections) {
    for (const s of sections) {
      const n = s.heading && byKey.get(s.heading.toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (n) { if (!own.has(n)) own.set(n, []); own.get(n).push(s.body); } else rest.push(s);
    }
  }
  for (const name of names) {
    const c = catalog.components[name];
    const i = intent?.components?.[name] ?? {};
    const annotations = (i.design?.annotations ?? []).map((a) => clean(a?.label ?? a)).filter(Boolean);
    const role = annotations.map((a) => a.match(/^role\s*:\s*(.+)$/i)?.[1]).find(Boolean) ?? null;
    const purpose = intentText(c.description) || intentText(i.design?.description) || null;
    // Notes say what the component is for; one that only repeats its description, or says how it is built, is left out.
    
    const { notes } = notesOf(i, purpose);
    const options = Object.entries(c.props ?? {}).filter(([, e]) => e.description).map(([p, e]) => `${p}: ${clean(e.description)}`);
    const guidelines = clean(own.has(name) ? own.get(name).join(' ') : i.guidelines) || null;
    // Its usage, as the control center shows it (When to use, When not to use, Common mistakes, Limitations).
    const usage = guidanceView({ description: c.description ?? i.design?.description ?? '', annotations: i.design?.annotations ?? [], note: i.code?.note ?? '', authored: { ...(i.guidance ?? {}), ...(authored?.components?.[name]?.guidance ?? {}) } });
    const said = (key) => (usage.sections.find((x) => x.key === key)?.text ?? []).map(clean).filter(Boolean);
    const whenToUse = said('whenToUse'), mistakes = said('mistakes'), limitations = said('limitations');
    // An example of it in use, as written per component (contract.authored.json guidance.examples): a draft says so.
    const exv = authored?.components?.[name]?.guidance?.examples ?? i.guidance?.examples;
    const usageExamples = (Array.isArray(exv) ? exv : exv ? [exv] : []).map(String).filter((t) => t.trim());
    // Its Do and don't: the pictures' captions, then the Do: and Don't: lines written in Figma, the code or the contract.
    const written = [...new Set([...(usage.doDont?.text ?? []), ...(usage.doDont?.also ?? []).flatMap((a) => a.text)])].map((t) => /^(Do|Don't):\s*(.+)$/.exec(t)).filter(Boolean);
    const dos = [...(examples[name] ?? []).filter((e) => e.kind === 'do').map((e) => clean(e.caption)), ...written.filter((m) => m[1] === 'Do').map((m) => clean(m[2]))].filter(Boolean);
    const donts = [...(examples[name] ?? []).filter((e) => e.kind === 'dont').map((e) => clean(e.caption)), ...written.filter((m) => m[1] === "Don't").map((m) => clean(m[2]))].filter(Boolean);
    // Written as a list, each line describes one whole use: matched line by line further down, never as one long text a
    // single word of the request would meet.
    const authoredNot = c.whenNotToUse ?? i.guidance?.whenNotToUse ?? null, notUses = Array.isArray(authoredNot) ? authoredNot.map(clean).filter(Boolean) : [];
    const notFor = clean([authoredNot ?? ''].flat().map((x) => String(x).replace(/^for\s+/i, '')).join('; ')) || said('whenNotToUse').join(' ') || null;
    // The team's intent layer, kept apart from Figma's and the code's words: what the agent composing a screen without a
    // Figma layout reads to know what each component is for and what not to do with it.
    const il = i.intentLayer ?? null;
    const intentLayer = il ? intentLayerOf(il) : null;
    for (const q of intentLayer?.open ?? []) open.push({ name, where: q.where ?? null, text: q.text, from: intentLayer.file ?? 'the intent layer' });
    openIn(c.description, name, 'its Figma description', 'Figma'); if (i.design?.description !== c.description) openIn(i.design?.description, name, 'its Figma description', 'Figma');
    for (const a of i.design?.annotations ?? []) openIn(a?.label ?? a, name, noteFrom(a), 'Figma');
    // The role its intent layer page writes (Role: button), where Figma's annotations name none.
    const ilRole = intentLayer?.role ?? null;
    components[name] = {
      // What rules a use out: the documentation's "never" sentences, when not to use it, every common mistake and
      // every Don't (each a use the team has seen go wrong).
      never: [...neverOf([guidelines, ...notes].filter(Boolean).join(' '), notUses.length ? null : notFor),
        ...notUses.map((x) => ({ sentence: `Not for ${x.replace(/^for\s+/i, '')}`, clause: x, min: 2 })),
        ...mistakes.map((m) => ({ sentence: `Common mistake: ${m}`, clause: m, min: 2 })), ...donts.map((d) => ({ sentence: `Don't: ${d}`, clause: d, min: 2 })),
        ...(intentLayer?.whenNotToUse ?? []).map((x) => ({ sentence: `Intent layer: ${x}`, clause: x, min: 2 }))],
      intentLayer,
      whenToUse, mistakes, limitations, dos, donts, usageExamples,
      purpose: purpose ?? intentLayer?.purpose ?? null,
      role: role ?? ilRole,
      notes: [...new Set(notes)],
      options,
      notFor,
      useInstead: c.useInstead ?? i.guidance?.useInstead ?? null,
      status: c.status ?? (i.status?.state && i.status.state !== 'current' ? i.status.state : null),
      guidelines,
      // The differences the team kept on purpose (kept.mjs): the side it chose, which an agent follows, never "fixes".
      kept: kept.filter((d) => d.component === name),
    };
  }
  // Without the sections themselves (an older caller), the intent's general block stands for them.
  if (!sections && intent?.guidelines?.general) rest.push(...sectionsOf(intent.guidelines.general).map((s) => ({ ...s, file: (intent.guidelines._sources ?? [])[0] ?? null })));
  const rules = rest.map((s) => ({ title: s.heading ?? 'guidelines', text: s.body.trim(), file: s.file ?? null }));
  for (const L of LAYERS) {
    const a = intent?.[L]?.authored;
    const text = typeof a === 'string' ? a.trim() : a && typeof a === 'object' ? JSON.stringify(a) : '';
    if (text) rules.push({ title: `${L} (design intent)`, text, file: null, layer: L });
    // The intent layer's pages of this layer (a pattern, a template, a page): what each is for, when and when not.
    for (const pg of intent?.[L]?.intentLayer ?? []) {
      const body = [pg.purpose, ...(pg.whenToUse ?? []).map((x) => `Use when: ${x}`), ...(pg.whenNotToUse ?? []).map((x) => `Not when: ${x}`),
        ...(pg.mistakes ?? []).map((x) => `Common mistake: ${x}`), ...(pg.limitations ?? []).map((x) => `Limitation: ${x}`), ...(pg.rules ?? [])].filter(Boolean).join('\n');
      if (body) rules.push({ title: `${pg.name} (${L}, intent layer)`, text: body, file: pg.url ?? pg.file ?? null, layer: L, ...(pg.kind ? { kind: pg.kind } : {}) });
      for (const q of pg.open ?? []) open.push({ name: pg.name, layer: L, where: q.where ?? null, text: q.text, from: pg.url ?? pg.file ?? 'the intent layer' });
      for (const sec of pg.sections ?? []) rules.push({ title: `${pg.name} · ${sec.title} (${L}, intent layer)`, text: sec.text, file: pg.url ?? pg.file ?? null, layer: L, ...(pg.kind ? { kind: pg.kind } : {}) });
    }
  }
  // A page whose whole documentation is a pointer to a spec that is not there is documented in name only: the
  // pointer reads as documentation, nobody can follow it, and what it leaves open is asked like any other question.
  open.push(...nowhereQuestions(pointsNowhere({ rules, components })));
  return { components, rules, open, limits: limitsFrom(components, rules, names), inside: insideFrom(components, rules, names, aliases) };
}

// A component's intent layer page as the catalog shows it: each line once (a family's shared rule often says what the
// component's own page says), its role and its examples apart from its rules (Role: button, Example: <TabStrip …>).
const sameLine = (x) => String(x).toLowerCase().replace(/\s*\((?:must|should|may)(?:-not)?\)\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function intentLayerOf(il) {
  const seen = new Set();
  const once = (list) => (list ?? []).map(clean).filter(Boolean).filter((x) => { const k = sameLine(x); return !seen.has(k) && seen.add(k); });
  const purpose = intentText(il.purpose) || null;
  const lists = { whenToUse: once(il.whenToUse), whenNotToUse: once(il.whenNotToUse), mistakes: once(il.mistakes), limitations: once(il.limitations) };
  let role = null;
  const examples = [], rules = [];
  for (const r of once(il.rules)) {
    const m = /^role\s*:\s*(.+)$/i.exec(r), ex = /^example\s*:\s*(.+)$/i.exec(r);
    if (m) role = role ?? m[1].trim();
    else if (ex) examples.push(ex[1].trim());
    else rules.push(r);
  }
  // A section of its page that is code (an example written as a block) is an example too.
  for (const x of il.sections ?? []) if (/```|<[A-Za-z][\w-]*[\s/>]/.test(x?.text ?? '')) examples.push(String(x.text).trim());
  return { purpose, role, ...lists, rules, examples, file: il.url ?? il.file ?? null, defined: il.defined ?? null, open: il.open ?? [], review: il.review?.note ?? null };
}

// Where a component may go, read from the documentation as written: "`searchField` only inside the toolbar", "Do not
// place `TabItem` without `TabStrip` unless another component lays it out". Only a
// sentence that names the component and its container as the system names them counts; anything vaguer stays words.
// → [{ component, within: [names], sentence, from, owned }]: owned, when another component may hold it instead ("unless a
// component lays it out").
export function insideFrom(components, rules, names, aliases = {}) {
  const byKey = new Map([...Object.entries(aliases).map(([a, n]) => [a.toLowerCase().replace(/[^a-z0-9]/g, ''), n]), ...names.map((n) => [n.toLowerCase().replace(/[^a-z0-9]/g, ''), n])]);
  const nameOf = (w) => byKey.get(String(w).toLowerCase().replace(/[^a-z0-9]/g, '')) ?? null;
  const ticked = (t) => [...String(t).matchAll(/`([A-Za-z][\w/-]*)`/g)].map((m) => nameOf(m[1])).filter(Boolean);
  const texts = [];
  for (const [n, k] of Object.entries(components)) {
    const il = k.intentLayer;
    for (const t of [k.guidelines, ...(k.mistakes ?? []), ...(il ? [...il.rules, ...il.mistakes, ...il.whenNotToUse] : [])]) if (t) texts.push({ text: t, about: n, from: `${n}'s documentation` });
  }
  for (const r of rules) if (r.kind !== 'token') texts.push({ text: r.text, about: null, from: r.title });
  const out = [], seen = new Set();
  const add = (subjects, container, sentence, from, owned) => {
    for (const c of subjects) {
      if (!container || c === container) continue;
      const key = `${c}>${container}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ component: c, within: [container], sentence: sentence.trim().replace(/^[-*]\s*/, ''), from, owned });
    }
  };
  for (const t of texts) {
    for (const sentence of String(t.text).split(/(?<=[.!?])\s+|\n+/)) {
      const owned = /\bunless\b/i.test(sentence);
      // `X` (…) only inside / only in (the) Y
      const only = /^(.*?)(?<![\w-])only\s+(?:inside|within|in)\s+(?:the\s+|a\s+|an\s+)?`?([A-Za-z][\w/-]*)`?/i.exec(sentence);
      if (only && !/\b(?:not|never)\b/i.test(only[1])) add(ticked(only[1]), nameOf(only[2]), sentence, t.from, owned);
      // Do not place `A` or `B` … without `C`
      const without = /\b(?:do not|don't|never)\s+(?:place|put|use|render)\s+(.+?)\s+without\s+`([A-Za-z][\w/-]*)`/i.exec(sentence);
      if (without) add(ticked(without[1]), nameOf(without[2]), sentence, t.from, owned);
    }
  }
  return out;
}

// A part placed where its documentation says it never goes: one with none of the containers it names among the parts
// that hold it. One another component may own is only a mistake when nothing of the system holds it (the engine's
// layout pieces are not the system's). nodes: nodesOf(ui).nodes; pieces: the engine's piece names.
export function insideFindings(inside = [], nodes = [], pieces = []) {
  if (!inside.length) return [];
  const parent = new Map();
  for (const n of nodes) for (const k of n.children ?? []) parent.set(typeof k === 'object' ? k?.id : k, n.id);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const holders = (id) => { const out = []; for (let p = parent.get(id); p != null; p = parent.get(p)) { const n = byId.get(p); if (n) out.push(n.component); } return out; };
  const out = [];
  for (const n of nodes) {
    for (const r of inside.filter((x) => x.component === n.component)) {
      const up = holders(n.id);
      if (up.some((c) => r.within.includes(c))) continue;
      if (r.owned && up.some((c) => !pieces.includes(c))) continue;
      out.push({ rule: null, source: 'the team\'s documentation', level: 'error', id: n.id, message: `${n.component} is not inside ${r.within.join(' or ')}: "${cut(r.sentence, 200)}" (${r.from}). Put it in ${r.within.join(' or ')}` });
    }
  }
  return out;
}

// The sentences that rule a use out ("Never an on/off control", "not for navigation"), and the authored whenNotToUse.
const NEVER = /\b(never|not for|not to be|don['’]t|do not|avoid|must not|no longer)\b/i;
// Each keeps its sentence (shown) and the clause after the negation (matched): "People turn it on and off; it never
// submits anything" rules out submitting, not turning on and off.
export function neverOf(text, notFor = null) {
  const out = [];
  for (const sentence of String(text ?? '').split(/(?<=[.!?])\s+/).map((x) => x.trim())) {
    const m = NEVER.exec(sentence);
    if (m) out.push({ sentence, clause: sentence.slice(m.index).split(/[;:.!?]/)[0] });
  }
  if (notFor) { const t = `Not for ${notFor.replace(/^not for\s*/i, '')}`; out.push({ sentence: t, clause: t }); }
  return out;
}

// A use the documentation rules out: the words of a stand-in or a label that one of the component's "never" sentences
// names. Returns [{ sentence, words }]. The component's own name is never one of the words (Filters is not ruled out
// from a request for filters). A common mistake, a Don't or a "when not to use" describes a whole use (min 2): each of
// its sentences is read on its own, up to its "; use X instead", and rules the component out only when the request says
// most of that use, not a word or two it shares with it ("detail", "panel" are not "generic detail panels with custom
// action sets").
const usesOf = (clause) => String(clause ?? '').split(/(?<=[.!?])\s+/).map((s) => s.split(';')[0].trim()).filter(Boolean);
// A behaviour a page wires, and the words a rule would use to describe it. An agent asked for nested rows that select
// with their parent built exactly that: no rule covered it, the system's own helper did otherwise, and the prototype
// taught the team a pattern nobody had decided. A review request is a question about the documentation, not an
// instruction - so a behaviour with no rule behind it is reported, never silently built as asked.
export const BEHAVIOURS = {
  selection: { attrs: /^(select|selected|selection|modelValue|checked|update:(selected|selection|modelValue|checked))$/i, words: /\bselect(s|ed|ion|able)?\b|\bchecked\b|\btick(ed)?\b/i },
  sorting: { attrs: /^(sort|sorted|sortBy|order|update:(sort|sorted|sortBy|order))$/i, words: /\bsort(s|ed|ing|able)?\b|\border(ing|ed)?\b/i },
  // "Opens" is not expansion: a panel opens, a dialog opens, a page opens. Read as expansion it made nearly every
  // component on a real system look documented for expanding, which is how a check stops meaning anything. The
  // attribute still counts - a part given `open` as state is disclosing something - but the word does not.
  expansion: { attrs: /^(expand|expanded|open|opened|toggle|collapse|update:(expanded|open|collapsed))$/i, words: /\bexpand(s|ed|ing|able)?\b|\bcollaps(e|ed|ing|ible)\b|\bdisclos(e|ure)\b|\baccordion\b/i },
  filters: { attrs: /^(filter|filters|filtered|update:(filter|filters))$/i, words: /\bfilter(s|ed|ing)?\b|\bfacet(s|ed)?\b|\brefine(s|ment)?\b/i },
};

// The text the documentation holds about one component, and the product's own rules beside it.
// The sentences of a text that name this component: what a rule says *about it*, rather than everything the rule
// happens to contain. Bullet lines count as sentences, since that is how a team writes a rule.
export function sentencesNaming(text, name) {
  const bare = String(name).replace(/[^A-Za-z0-9]/g, '');
  if (!bare) return '';
  const re = new RegExp(`\\b${bare}\\b`, 'i');
  return String(text ?? '').split(/(?<=[.!?])\s+|\n+/)
    .filter((line) => re.test(line.replace(/[^A-Za-z0-9\s]/g, '')))
    .join('\n');
}

const saidAbout = (context, name) => {
  const k = context?.components?.[name] ?? {};
  const own = [k.purpose, k.role, ...(k.notes ?? []), ...(k.guidelines ? [k.guidelines] : []), ...(k.whenToUse ?? []),
    ...(k.dos ?? []), ...(k.donts ?? []), ...(k.mistakes ?? []), ...(k.limitations ?? []),
    ...(k.never ?? []).map((n) => n.sentence)].filter(Boolean).join('\n');
  // A product rule counts only where it names the component, and only the sentences that do. Naming it somewhere
  // in a long rule is not the same as describing it: on a real system one pattern rule ran to fifteen hundred
  // characters, named one component once, and mentioned sorting, selection and expansion about other things entirely -
  // so that component came back documented for all four, as did every other component that rule happened to name. A
  // component that is documented for everything is indistinguishable from one that is documented for nothing.
  const shared = (context?.rules ?? []).filter((r) => new RegExp(`\\b${String(name).replace(/[^A-Za-z0-9]/g, '')}\\b`, 'i').test(`${r.title} ${r.text}`.replace(/[^A-Za-z0-9\s]/g, ''))).map((r) => sentencesNaming(r.text, name)).join('\n');
  return `${own}\n${shared}`;
};

// Which of the behaviours a component wires the documentation actually describes. → Set of behaviour names
export function ruledBehaviours(context, name) {
  const said = saidAbout(context, name);
  const out = new Set();
  if (!said.trim()) return out;
  for (const [b, { words }] of Object.entries(BEHAVIOURS)) if (words.test(said)) out.add(b);
  return out;
}

// The behaviours a page wires that no rule describes. nodes: the markup nodes, each with .system and .attrs.
// → [{ component, behaviour, attr, line }], one per component and behaviour, never one per use.
export function unruledBehaviours(nodes = [], context = null, { documented = null } = {}) {
  if (!context) return [];                       // no documentation read: nothing to hold a behaviour to
  const seen = new Set(), out = [];
  for (const n of nodes) {
    const name = n.system;
    if (!name) continue;
    if (documented && !documented.has(name)) continue;
    for (const a of n.attrs ?? []) {
      if (a.kind !== 'event' && a.kind !== 'model') continue;
      for (const [b, { attrs }] of Object.entries(BEHAVIOURS)) {
        if (!attrs.test(a.name)) continue;
        const key = `${name}|${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!ruledBehaviours(context, name).has(b)) out.push({ component: name, behaviour: b, attr: a.name, line: a.line ?? n.line ?? 1 });
      }
    }
  }
  return out;
}

const PLACED = /\b(?:do not|don.t|never|avoid)\s+(?:stack|plac|put|position|align|plac(?:e|ing)|putting|stacking)\w*\b[^.]*\b(?:above|below|beneath|under|over|on top of|next to|beside|before|after|left|right)\b/i;
export function ruledOut(k, text, name = '') {
  const own = new Set(wordsOf(name));
  const kept = (t) => wordsOf(t).filter((x) => x !== name.toLowerCase() && !own.has(x));
  const w = kept(text);
  if (!k?.never?.length || !w.length) return [];
  // Words that only share a request are not a use: "against last month" and, five commas on, "a form" never say what
  // "a month with no form" says. Several words count when one part of the request says them all.
  const parts = String(text ?? '').split(/[,;:()]|\.\s/).map(kept).filter((p) => p.length);
  const out = [];
  for (const n of k.never) {
    // Where it may not stand (never stack it above the table) says nothing against using it.
    if (PLACED.test(n.sentence)) continue;
    const min = n.min ?? 1, hit = min < 2 ? null : parts.map((p) => ruledUse(n, p, own, min)).find(Boolean);
    if (hit) { out.push(hit); continue; }
    if (min < 2) { const words = w.filter((x) => wordsOf(n.clause).includes(x)); if (words.length >= min) out.push({ sentence: n.sentence, words }); }
  }
  return out;
}
function ruledUse(n, w, own, min) {
    for (const use of usesOf(n.clause)) {
      const said = wordsOf(use).filter((x) => !own.has(x)), words = w.filter((x) => said.includes(x));
      // A list of uses ("for entity details, previews, or read-only side content"): one of them said whole is enough.
      const items = use.replace(/^.*?\bfor\b/i, '').split(/,|\bor\b/i).map((p) => wordsOf(p).filter((x) => !own.has(x))).filter((p) => p.length >= min);
      const whole = items.find((p) => p.every((x) => w.includes(x)));
      if (whole || (words.length >= min && words.length * 2 >= said.length)) return { sentence: usesOf(n.sentence).length > 1 ? `${n.sentence.split(':')[0]}: ${use}` : n.sentence, words: whole ?? words };
    }
  return null;
}

// The rules a check can hold a prototype to, read from the guidelines as written: "one <component> per screen",
// "only one <component> on a page", "at most <n> <components> per page". Each keeps the sentence it came from.
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, single: 1 };
export function limitsFrom(components, rules, names) {
  const out = [];
  const texts = [...Object.entries(components).filter(([, k]) => k.guidelines).map(([n, k]) => ({ text: k.guidelines, about: n, from: `guidelines, ${n}` })),
    ...rules.map((r) => ({ text: r.text, about: null, from: `guidelines, ${r.title}` }))];
  // Each name's own pattern is written once, and only a sentence that names a screen, a page, a view or a dialog is held to
  // them: every rule read here ends in one, and a system's guidelines are thousands of sentences by hundreds of names.
  const limits = names.map((name) => [name, new RegExp(`\\b(?:only\\s+|at most\\s+|no more than\\s+)?(one|two|three|four|five|single|\\d+)\\s+${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\s+(?:per|on each|in each|for each|on a|on the|in a)\\s+(screen|page|view|dialog)`, 'i')]);
  for (const t of texts) {
    for (const sentence of t.text.split(/(?<=[.!?])\s+/)) {
      if (!/\s(?:screen|page|view|dialog)/i.test(sentence)) continue;
      for (const [name, limit] of limits) {
        const m = limit.exec(sentence)
          ?? (t.about === name ? new RegExp(`^\\s*(one|two|three|single|\\d+)\\s+per\\s+(screen|page|view|dialog)`, 'i').exec(sentence) : null);
        if (m) out.push({ component: name, max: NUM[m[1].toLowerCase()] ?? Number(m[1]), per: m[2].toLowerCase(), sentence: sentence.trim(), from: t.from });
      }
    }
  }
  const seen = new Set();
  return out.filter((l) => !seen.has(l.component) && seen.add(l.component));
}

const said = (k) => k && (k.kept?.length || k.purpose || k.role || k.notes.length || k.notFor || k.guidelines || k.useInstead?.length || k.status || k.options?.length || k.whenToUse?.length || k.mistakes?.length || k.limitations?.length || k.dos?.length || k.donts?.length || k.usageExamples?.length || k.intentLayer);

// One block per component for the catalog: what it is for, its role, its options' meaning, when not to use it, the
// team's notes and its guidelines. full: the names shown in full (a Set; null: every one); each other one is its
// first line only, so a catalog of hundreds of components stays short enough to be read whole.
// decided: the decisions view (decisions.mjs), so each component carries what was already ruled out and why. An
// agent that does not know a thing was considered and rejected proposes it again, confidently, every time it is asked.
// Every component the system has is listed, one with nothing written about it too: a component left out of this list is
// one an agent is told does not exist ("nothing else exists"), and then invents.
export function purposeLines(ctx, names, { width = 400, full = null, decided = null } = {}) {
  const list = names.filter((n) => said(ctx.components[n])), long = names.length > 60;
  const silent = names.filter((n) => !said(ctx.components[n]));
  if (!list.length && !silent.length) return [];
  const pad = Math.min(28, Math.max(...names.map((n) => n.length)));
  const out = [], first = new Map();   // the line → the component it was first said under
  // In a large system the ones nothing is written about are names on a line, not a line each: a catalog too long is skimmed.
  if (full && silent.length > 12) { out.push(`  nothing written about these yet, each exists (its card with --detail <name>):`); const less = silent.filter((n) => !full.has(n)); for (let i = 0; i < less.length; i += 14) out.push(`    ${less.slice(i, i + 14).join(', ')}`); }
  for (const n of full && silent.length > 12 ? silent.filter((n) => full.has(n)) : silent) out.push(`  ${n.padEnd(pad)}  (nothing written about it yet: it exists; its card gives its props, --detail ${n})`);
  for (const n of list) {
    const k = ctx.components[n];
    const head = [k.purpose, k.role ? `Role ${k.role}.` : null, k.status ? `[${k.status}${k.useInstead?.length ? `: use ${k.useInstead.join(' or ')}` : ''}]` : null].filter(Boolean).join(' ');
    if (full && !full.has(n)) { out.push(`  ${n.padEnd(pad)}  ${cut(head || '(no description yet)', 110)}`); continue; }
    out.push(`  ${n.padEnd(pad)}  ${cut(head || '(no description yet)', width)}`);
    // Components of one family are often written up with the same words. A line already said is counted under the
    // component it was said for, so the catalog holds each rule once and still says whose rules these are too.
    const same = new Map();
    const more = (label, text) => {
      const line = `${label} ${cut(text, width)}`, at = first.get(line);
      if (at && at !== n) return void same.set(at, (same.get(at) ?? 0) + 1);
      first.set(line, n);
      out.push(`      ${line}`);
    };
    for (const o of k.options) more('option', o);
    for (const u of k.whenToUse ?? []) more(/^for\s/i.test(u) ? 'use' : 'use when', u.replace(/^(?:when|for)\s+/i, (m) => (/^for/i.test(m) ? 'for ' : '')));
    if (k.notFor) more('not for', `${k.notFor}${k.useInstead?.length && !k.status ? `; use ${k.useInstead.join(' or ')}` : ''}`);
    for (const m of k.mistakes ?? []) more('mistake', m);
    for (const l of k.limitations ?? []) more('limit', l);
    for (const x of k.usageExamples ?? []) more(/^\s*(?:\*\*|__)?draft/i.test(x) ? 'example (draft)' : 'example', x.replace(/^\s*(?:\*\*|__)?draft(?::(?:\*\*|__)|(?:\*\*|__):|:)\s*/i, ''));
    for (const d of k.dos ?? []) more('do', d);
    for (const d of k.donts ?? []) more('don\'t', d);
    for (const note of k.notes.slice(0, NOTES_SHOWN)) more('note', note);
    if (k.guidelines) more('guidelines', k.guidelines);
    for (const d of k.kept ?? []) more('kept on purpose', `${d.what}${d.truth ? ` (${d.truth === 'code' ? 'the code' : 'Figma'} is right)` : ''}: ${d.reason}`);
    for (const line of decided ? ruledOutLines(decided, n).filter((l) => !ctx.codeAlone || !/figma/i.test(l)) : []) more('decided', line.replace(/^decided against: /, 'against: '));
    // The intent layer, under its own name.
    const il = k.intentLayer;
    if (il) {
      if (il.purpose && il.purpose !== k.purpose) more('intent', il.purpose);
      for (const u of il.whenToUse) more('intent: use when', u);
      for (const u of il.whenNotToUse) more('intent: not for', u);
      for (const m of il.mistakes) more('intent: mistake', m);
      for (const l of il.limitations) more('intent: limit', l);
      // A large system's component can carry forty rules: the first of each part it is written in, the rest a --detail away.
      const parts = new Map(), few = full && long && il.rules.length > RULES_SHOWN ? il.rules.filter((r) => { const p = String(r).split(':')[0], k = parts.get(p) ?? 0; parts.set(p, k + 1); return k < 1; }).slice(0, RULES_SHOWN) : il.rules;
      for (const r of few) more('intent: rule', r);
      if (few.length < il.rules.length) out.push(`      and ${il.rules.length - few.length} more rules, all of them with --detail ${n}`);
      for (const x of il.examples ?? []) more('intent: example', x);
      if (il.review) more('intent: review again', il.review);
    }
    for (const [at, count] of same) out.push(`      and ${count} line${count === 1 ? '' : 's'} said under ${at} hold${count === 1 ? 's' : ''} here too`);
  }
  return out;
}

// The team's rules for the product, each section on its own line (the full text stays in its file). full: the titles
// shown with their text (a Set; null: every one); the others are named only, a few to a line.
// In tiers, from the most general to the most specific (rule-tiers.mjs), so an agent that meets two rules it cannot
// both follow knows which one holds: the one written closer to what it is building. A system whose rules are all of
// one tier reads as it always did - the heading is only shown where there is more than one tier to tell apart.
export function ruleLines(ctx, { width = 500, full = null, above = null } = {}) {
  const shown = ctx.rules.filter((r) => (!full || full.has(r.title)) && !above?.has(r.title));
  const line = (r) => `  ${r.title}${r.file ? ` (${r.file})` : ''}: ${cut(r.text.replace(/\s+/g, ' '), width)}`;
  const tiers = byTier(shown);
  const out = tiers.length > 1 ? [`  ${ladderLine(tiers.map((t) => t.tier))}`, ...tiers.flatMap((t) => [`  ${t.said}:`, ...t.rules.map((r) => `  ${line(r)}`)])] : shown.map(line);
  // The others by the page they come from (Orders · Rules → Orders), each once; a token's page is in the scales.
  const rest = full ? ctx.rules.filter((r) => !full.has(r.title) && !above?.has(r.title)) : [];
  const tokenPages = rest.filter((r) => r.kind === 'token').length;
  const named = [...new Set(rest.filter((r) => r.kind !== 'token').map((r) => r.title.split(' · ')[0].replace(/\s*\([^)]*\)\s*$/, '').trim()))];
  for (let i = 0; i < named.length; i += 10) out.push(`  ${i ? '' : 'also: '}${named.slice(i, i + 10).join('; ')}`);
  if (tokenPages) out.push(`  and ${tokenPages} token page${tokenPages === 1 ? '' : 's'}, left out: the components already carry the values they need`);
  return out;
}

// What a request needs in full: the components it points to, the ones the guidelines it touches name, the ones its
// designed screen and its starting pages are made of, and the ones each of those names in its own documentation (a tab's
// page names its group): one step out, never the whole system. detail: names or rule titles asked for by name.
// → { components: Set, rules: Set }
const MOST_IN_FULL = 16;
export function detailFor(ctx, focus, detail = [], { pages = [], first = [] } = {}) {
  const names = Object.keys(ctx.components ?? {});
  const byKey = new Map(names.map((n) => [n.toLowerCase().replace(/[^a-z0-9]/g, ''), n]));
  // A name as code writes it (`Drawer`, TabStrip, buttonPrimary): in backticks, or with a capital inside it. A plain
  // word ("a component", "the menu item") names no component.
  const named = (text) => {
    const t = String(text ?? ''), out = new Set();
    const add = (w) => { const n = byKey.get(w.toLowerCase().replace(/[^a-z0-9]/g, '')); if (n) out.add(n); };
    for (const m of t.matchAll(/`([A-Za-z][\w/-]*)/g)) add(m[1]);
    for (const m of t.matchAll(/\b[A-Za-z][a-z0-9]*[A-Z][\w-]*/g)) add(m[0]);
    for (const m of t.matchAll(/(?:<|\bimport\s+)([A-Z][\w]*)/g)) add(m[1]);   // a tag or an import in an example
    return [...out];
  };
  const comps = new Set(), rules = new Set(), second = new Map(), shownAbove = new Set();
  const asked = detail.map((d) => String(d).trim()).filter(Boolean);
  for (const d of asked) {
    const n = byKey.get(d.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (n) comps.add(n);
    for (const r of ctx.rules ?? []) if (r.title.toLowerCase().includes(d.toLowerCase())) rules.add(r.title);
  }
  // What the guidelines' own code examples import comes first: the template and the components it is built with.
  for (const n of first) if (ctx.components?.[n] && comps.size < MOST_IN_FULL) comps.add(n);
  if (focus) {
    for (const c of focus.components ?? []) if (c.score >= 3) comps.add(c.name);   // one shared word is not enough
    for (const s of focus.screens ?? []) for (const [n] of s.components ?? []) comps.add(n);
    for (const p of focus.pages ?? []) for (const n of named(pages.find((x) => x.name === p.name)?.text ?? '')) comps.add(n);
    for (const r of focus.ruledOut ?? []) comps.add(r.name);
    // The components the guidelines it touches name, the most named first: they come after its own.
    for (const s of focus.sections ?? []) { shownAbove.add(s.title); for (const n of named(`${s.title} ${s.text}`)) second.set(n, (second.get(n) ?? 0) + 3); }
  }
  // What the request's own components need to be used right: what their rules and mistakes name (a tab's group).
  for (const n of [...comps]) {
    const k = ctx.components[n], il = k?.intentLayer;
    for (const m of named([k?.guidelines, ...(k?.mistakes ?? []), ...(il ? [...il.mistakes, ...il.rules] : [])].join(' '))) if (!comps.has(m)) second.set(m, (second.get(m) ?? 0) + 1);
  }
  for (const [n] of [...second].filter(([n]) => !comps.has(n)).sort((a, b) => b[1] - a[1])) { if (comps.size >= MOST_IN_FULL) break; comps.add(n); }
  return { components: comps, rules, shownAbove };
}

// Which of the request's words the system's own text holds anywhere: a component's name or what is written about it,
// a section of the guidelines, a designed screen. A request whose words meet none of it, in a system that writes
// about its components at length, is written in another language than its documentation, whichever two they are:
// a vague request in the documentation's language still meets it somewhere, on its common words if nothing else.
// Nothing here knows a language, so nothing here ties the engine to one. Too little written to tell (a handful of
// components, a line each) and nothing is said: there, meeting nothing is what an ordinary request does too.
const RICH = { components: 5, words: 300 };
export function placed(ctx, words = [], positive = (k) => [k.purpose, k.role].filter(Boolean).join(' ')) {
  const known = new Set();
  let documented = 0;
  for (const [name, k] of Object.entries(ctx.components ?? {})) {
    const said = wordsOf(positive(k));
    if (said.length >= 3) documented++;
    for (const w of [...wordsOf(name), ...said]) known.add(w);
  }
  for (const r of ctx.rules ?? []) for (const w of wordsOf(`${r.title} ${r.text}`)) known.add(w);
  for (const sc of ctx.productScreens ?? []) for (const w of wordsOf(`${sc.name} ${sc.product ?? ''}`)) known.add(w);
  const met = words.filter((w) => known.has(w)), unplaced = words.filter((w) => !known.has(w));
  const rich = documented >= RICH.components && known.size >= RICH.words;
  // One word in five may meet by chance (a product's name, a loan word, "com" from an address).
  return { met, unplaced, foreign: rich && words.length > 0 && met.length <= Math.floor(words.length / 5) };
}

// The system's own vocabulary, for a request to be put again in: its components' names, and the words its
// documentation describes them with most, each as the documentation writes it.
const MOST_WORDS = 40, MOST_NAMES = 60;
export function vocabularyOf(ctx, positive = (k) => [k.purpose, k.role].filter(Boolean).join(' ')) {
  const count = new Map(), written = new Map();
  for (const k of Object.values(ctx.components ?? {})) {
    const text = positive(k);
    for (const [stem, raw] of asWritten(text)) if (!written.has(stem)) written.set(stem, raw);
    for (const w of wordsOf(text)) count.set(w, (count.get(w) ?? 0) + 1);
  }
  const names = Object.keys(ctx.components ?? {});
  const words = [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MOST_WORDS).map(([w]) => written.get(w) ?? w);
  return { names: names.slice(0, MOST_NAMES), more: Math.max(0, names.length - MOST_NAMES), words };
}

// What the person asked for, against everything known: the guidelines' opening text (it is for every page) and the
// sections the request touches, in full; the components
// its words point to (by name, description, options or guidelines), and the pages closest to it.
// pages: [{ name, label, text, designed, file }] (prototypes already made and designed screens).
// A page about building, installing or running the system or an app with it (a tutorial's steps, a release's notes), which
// says nothing of what a screen shows: known by where it is kept, or by the commands it gives to run.
const ABOUT_BUILDING = /(?:^|[/_-])(?:tutorials?|developing|contributing|contribute|migrations?|migrating|releases?|changelog|install(?:ation|ing)?|getting-started|deploy(?:ing|ment)?)(?:[/_.-]|$)/i;
export const aboutBuilding = (r) => ABOUT_BUILDING.test(String(r.file ?? '').replace(/^https?:\/\/[^/]+/, '')) || /```\s*(?:bash|sh|shell|zsh|console|ya?ml|diff)\b/i.test(r.text ?? '');
// What a request says of a list that holds nothing, without the word: "when there are no servers yet".
const SAYS_EMPTY = /\b(?:there (?:is|are) (?:no|not any|nothing)|(?:has|have|with) (?:no|nothing)\b[^.,;]*\byet|no [\w ]{2,30} yet|nothing (?:yet|to show|there))\b|(?<!\p{L})(?:não há|sem [\p{L} ]{2,30} ainda|ainda não (?:há|tem|existem))(?!\p{L})/iu;

// What people ask for in one word and systems name with another: [as asked, the names it goes by, the likeliest first].
const CALLED = [
  [/\b(?:top|app|title|header) ?bar\b|\bheader\b/i, [/^(?:ui|app|top|page|site|global)?(?:shell)?(?:header|app-?bar|top-?bar|nav-?bar)$/i]],
  [/\bside ?(?:bar|nav(?:igation)?|menu)\b|\bnavigation\b/i, [/^side-?(?:nav|bar|navigation|menu)$|^nav(?:igation)?-?(?:rail|drawer|menu)$/i]],
  [/\bwarning\b|\balert\b|\bnotice\b|\bbanner\b/i, [/^inline-?(?:notification|alert|message)$/i, /^(?:alert|notification|banner|callout|message)$/i]],
  [/\bbeside the (?:list|table)\b|\bside ?panel\b|\bdetails\b/i, [/^(?:side-?panel|side-?sheet|drawer|panel|sheet)$/i]],
  [/\b(?:home ?page|dashboard|overview|summary)\b/i, [/^(?:tile|card)$/i]],
  [/\bwhile\b[^.]*\bload|\bloading\b|\bloads\b/i, [/^skeleton-?text$|^skeleton$/i, /^skeleton-?placeholder$/i]],
  [/\bpassword\b/i, [/^password-?(?:input|field)?$/i]],
  [/\bemail\b|\btype in\b/i, [/^(?:text-?(?:input|field)|input)$/i]],
  [/\bremember me\b|\btick\b/i, [/^check-?box$/i]],
  [/\buploads?\b/i, [/^file-?upload\w*$|^file-?input$|^drop-?(?:zone|area)$/i, /^file-?upload\w*-?item$/i]],
  [/\b(?:list|table) of\b|\bsee (?:the )?\w+s\b[^.]*\bsearch|\brows\b/i, [/^data-?(?:table|grid)$|^table$/i]],
  [/\bfilter/i, [/^(?:dropdown|select)$/i]],
  [/\bfinds nothing\b|\bno results\b|\bempty\b/i, [/^empty-?state$/i]],
];
export function requestFocus(ctx, request, pages = [], { answered = false, reworded = false } = {}) {
  const asked = wordsOf(request), words = asked.length && SAYS_EMPTY.test(request) ? [...new Set([...asked, ...wordsOf('empty')])] : asked;
  if (!words.length) return null;
  const hit = (text) => { const w = wordsOf(text); return words.filter((x) => w.includes(x)); };
  // A page gives two of its sections at most, so one long page never takes the room of the others.
  const given = new Map(), few = (r) => { const p = r.title.split(' · ')[0].replace(/ \([^)]*\)$/, ''), n = given.get(p) ?? 0; given.set(p, n + 1); return n < 2; };
  const sections = ctx.rules.filter((r) => !aboutBuilding(r)).map((r) => {
    const inHead = hit(r.title), inBody = hit(r.text);
    return { ...r, score: inHead.length * 3 + inBody.length, matched: [...new Set([...inHead, ...inBody])] };
  }).filter((r) => r.score >= 2 || r.matched.length >= 2 || r.title === 'guidelines').sort((a, b) => (b.title === 'guidelines') - (a.title === 'guidelines') || b.score - a.score).filter(few).slice(0, 5);
  const positive = (k) => [k.purpose, k.role, ...k.options, ...(k.whenToUse ?? []), ...(k.intentLayer?.whenToUse ?? []), ...(k.dos ?? []), ...(k.guidelines ?? '').split(/(?<=[.!?])\s+/), ...k.notes].filter((x) => x && !NEVER.test(x)).join(' ');
  // A word many components' notes share (the product's name) points to none of them.
  const docs = Object.entries(ctx.components).map(([name, k]) => [name, hit(positive(k))]);
  // (on a large system, a word in more than one component's documentation in ten: "side", "row" say little there).
  const common = new Set(words.filter((w) => docs.filter(([, m]) => m.includes(w)).length > Math.max(2, docs.length / (docs.length > 40 ? 10 : 4))));
  // A product's or a screen's name points to its designed screen, never to a component whose note mentions the product.
  for (const s of ctx.productScreens ?? []) for (const w of wordsOf(`${s.name} ${s.product ?? ''}`)) if (words.includes(w)) common.add(w);
  // Ranked: a component the request names by its own name first (a table is the table, before the fourteen of its
  // cells), then one whose name holds a word of it, then one whose documentation shares two of its words or more.
  const ranked = docs.map(([name, m]) => {
    const exact = words.filter((w) => wordsOf(name).length === 1 && wordsOf(name)[0] === w);
    const byName = words.filter((w) => name.toLowerCase().includes(w) || (name.length >= 3 && w.includes(name.toLowerCase())));
    const byDocs = m.filter((w) => !common.has(w) && !byName.includes(w));
    const inPurpose = byDocs.filter((w) => wordsOf(ctx.components[name].purpose ?? '').includes(w));
    // How sure the match is, read on the words themselves (request-phrases.mjs): two words of the request is a
    // sense, one is the kind of coincidence that offered a signature image for "sign in". A pair the component's
    // own words hold whole outranks everything but its own name.
    // The pair bonus respects the same exclusion the words do: a product's own name is not a reason to offer a
    // component whose note mentions that product. Without this, a pair made of the product's name scored six and
    // put such a component above the screen the name actually points to.
    const shared = sharedWith(positive(ctx.components[name]), request);
    shared.pairs = shared.pairs.filter((pair) => !pair.split(' ').some((w) => common.has(w)));
    return { name, matched: [...new Set([...byName, ...byDocs])], sure: byName.length ? 'sense' : shared.sure, note: byName.length ? '' : matchNote(shared), score: exact.length * 10 + byName.length * 4 + inPurpose.length + byDocs.length + shared.pairs.length * 6, purpose: ctx.components[name].purpose };
  }).filter((c) => c.score >= 2).sort((a, b) => b.score - a.score || a.name.length - b.name.length);
  // What the request calls by another name than the system (a top bar is its Header): found by what systems call it.
  for (const [asks, called] of CALLED) {
    const word = asks.exec(request)?.[0]; if (!word) continue;
    const names = Object.keys(ctx.components), hits = called.flatMap((re) => names.filter((n) => re.test(n)).sort((a, b) => a.length - b.length).slice(0, 1));
    for (const name of [...new Set(hits)].slice(0, 2)) { const had = ranked.find((c) => c.name === name); if (had) { had.score = Math.max(had.score, 9); had.sure = 'sense'; had.called = word; } else ranked.push({ name, matched: wordsOf(word), sure: 'sense', note: '', called: word, score: 9, purpose: ctx.components[name].purpose }); }
  }
  ranked.sort((a, b) => b.score - a.score || a.name.length - b.name.length);
  // A family whose names all hold the word (navRailItem, navRailHeader, …) shows its first, so it never fills the
  // list on its own; the rest of the family are a --detail away.
  const families = new Set();
  const components = ranked.filter((c) => { const f = c.matched.filter((w) => c.name.toLowerCase().includes(w)).join(); if (!f || c.score >= 10 || c.called) return true; const key = `${f}:${c.name.toLowerCase().split(f.split(',')[0])[0]}`; if (families.has(key)) return false; families.add(key); return true; }).slice(0, 8);
  const out = Object.entries(ctx.components).flatMap(([name, k]) => ruledOut(k, request, name).map((r) => ({ name, ...r })));
  const scored = pages.map((p) => ({ ...p, matched: [...new Set([...hit(p.name), ...hit(p.text ?? '')])] })).filter((p) => p.matched.length).sort((a, b) => b.matched.length - a.matched.length || b.designed - a.designed);
  // The designed screens the request names (the product, or the screen itself): what a new page for it is made of.
  const screens = (ctx.productScreens ?? []).map((s) => ({ ...s, matched: hit(s.name) })).filter((s) => s.matched.length && s.matched.length >= Math.min(2, wordsOf(s.name).length)).sort((a, b) => b.matched.length - a.matched.length).slice(0, 2);
  // What the request names that nothing answers with a sense: the one thing a wrong match hides, and the whole
  // reason the engine reads a system rather than guessing (request-phrases.mjs).
  const needs = needsNothingMeets(request, Object.entries(ctx.components).map(([name, k]) => ({ name, said: positive(k) })));
  const focus = { request: String(request).trim(), words, sections, components, ruledOut: out, pages: scored.slice(0, 3), lacking: kindsLacking(ctx, request), implied: impliedParts(ctx, request), screens, needs };
  // A request in another language than the documentation (placed()): said as that, with the system's own words to
  // put it again in, never taken for a vague one. And once it was put again, every word still placed nowhere.
  const place = placed(ctx, words, positive);
  focus.unplaced = place.unplaced;
  if (!reworded && place.foreign && !components.length && !screens.length && !focus.pages.length) focus.foreign = vocabularyOf(ctx, positive);
  if (reworded) focus.reworded = true;
  focus.ask = answered ? [] : askFirst(ctx, focus);
  return focus;
}

// ── What the request leaves the system unable to decide: asked before anything is written ─────────────────────────────
// Claude alone picks something and goes on; the engine knows when the system has no answer. The page shells it chooses
// between (the code's templates, else the intent layer's template pages), each with what it is for.
export function templateChoices(ctx) {
  const said = (n) => ctx.components?.[n]?.purpose ?? ctx.components?.[n]?.intentLayer?.purpose ?? null;
  const fromCode = (ctx.templates ?? []).map((t) => (typeof t === 'string' ? t : t?.name)).filter(Boolean);
  if (fromCode.length) return [...new Set(fromCode)].map((name) => ({ name, purpose: said(name) }));
  return (ctx.rules ?? []).filter((r) => /\(templates, intent layer\)$/.test(r.title) && !r.title.includes(' · '))
    .map((r) => ({ name: r.title.replace(/\s*\(templates, intent layer\)$/, ''), purpose: r.text.split('\n')[0] || null }));
}
const MOST_ASKED = 3;
// → [{ kind: 'template' | 'purpose' | 'open', text, options? }], most decisive first: which page shell, when the request
// fits none or several alike; what the page is for, when nothing in it matches what any component is for; and each
// question the documentation leaves open on what the request touches.
export function askFirst(ctx, focus) {
  if (!focus) return [];
  const out = [];
  // Only the kinds of page: a template that lays a panel, a drawer or a dialog over a page lives inside one.
  const OVER = /\b(side[- ]?layers?|side[- ]?panels?|drawers?|overlays?|modals?|dialogs?|sheets?|popovers?)\b/i;
  const shells = templateChoices(ctx).filter((t) => !OVER.test(`${t.name.replace(/([a-z])([A-Z])/g, '$1 $2')} ${t.purpose ?? ''}`));
  const score = new Map(focus.components.map((c) => [c.name, c.score]));
  const named = (t) => score.has(t.name) || (focus.sections ?? []).some((x) => x.title.startsWith(`${t.name} (`) || x.title.startsWith(`${t.name} · `));
  const fit = shells.filter(named).sort((a, b) => (score.get(b.name) ?? 0) - (score.get(a.name) ?? 0));
  // A product page or a designed screen to start from decides the shell already.
  const started = (focus.pages ?? []).length || (focus.screens ?? []).length;
  const shellLine = (t) => `${t.name}${t.purpose ? ` (${cut(String(t.purpose).replace(/\s+/g, ' '), 70)})` : ''}`;
  // A template the request names outright decides it (others it names are what that page holds: a filters panel).
  const byName = shells.filter((t) => { const w = nameWords(t.name); return w.length && w.every((x) => focus.words.includes(x) || focus.words.includes(`${x}s`) || focus.words.includes(x.replace(/s$/, ''))); });
  if (shells.length > 1 && !started && !byName.length) {
    const top = fit.length > 1 ? fit.filter((t) => (score.get(fit[0].name) ?? 0) - (score.get(t.name) ?? 0) <= 1) : [];
    if (!fit.length) out.push({ kind: 'template', options: shells.slice(0, 6).map((t) => t.name), text: `Which kind of page is it: ${shells.slice(0, 6).map(shellLine).join('; ')}${shells.length > 6 ? '; or another of the system\'s templates' : ''}?` });
    else if (top.length > 1) out.push({ kind: 'template', options: top.map((t) => t.name), text: `The request fits more than one template: ${top.map(shellLine).join('; ')}. Which one is it?` });
  }
  const matched = focus.components.filter((c) => !shells.some((t) => t.name === c.name));
  if (!matched.length && !started && !focus.foreign && !(focus.lacking ?? []).length && !(focus.ruledOut ?? []).length)
    out.push({ kind: 'purpose', text: fit.length || byName.length
      ? `What should the ${(byName[0] ?? fit[0]).name} page show, and what should people be able to do on it (what they see, change or confirm)? The request names the page but nothing on it, so its content would be guessed.`
      : 'What should people be able to do on this page (what they see, change or confirm)? Nothing in the request matches what the system\'s components are for, so without it the page would be guessed.' });
  const touched = new Set([...focus.components.map((c) => c.name), ...fit.map((t) => t.name)]);
  for (const q of ctx.open ?? []) {
    if (!touched.has(q.name) && !(q.layer && (focus.sections ?? []).some((x) => x.title.startsWith(`${q.name} (`)))) continue;
    if (out.some((o) => o.kind === 'open' && o.text.includes(q.text))) continue;
    out.push({ kind: 'open', name: q.name, text: `The documentation leaves this open for ${q.name}${q.where ? ` (${q.where})` : ''}: "${cut(q.text, 200)}". How should it be on this page?` });
  }
  return out;
}

// The lines the catalog prints for a request.
export function focusLines(f) {
  if (!f) return [];
  const out = ['', `FOR THIS REQUEST  "${cut(f.request.replace(/\s+/g, ' '), 160)}"`];
  if (f.foreign) {
    out.push('  IN THE SYSTEM\'S WORDS: none of the request\'s words is in the system\'s documentation, which describes its components at length. It is most likely written in another language than the documentation, not a vague request.');
    out.push(`    its components: ${f.foreign.names.join(', ')}${f.foreign.more ? ` (and ${f.foreign.more} more)` : ''}`);
    if (f.foreign.words.length) out.push(`    the words its documentation describes them with: ${f.foreign.words.join(', ')}`);
    out.push('    Put the request again in these terms, keeping what the person meant, and run the catalog with it and --reworded. What is said back to the person stays in their own words.');
  }
  if (f.reworded && f.unplaced?.length) {
    const wrote = asWritten(f.request ?? '');
    out.push(`  not placed in the system's words: ${f.unplaced.map((w) => wrote.get(w) ?? w).join(', ')}. Each is put again in the documentation's terms, or is a need the system may lack: never matched by a guess.`);
  }
  if (f.ask?.length) {
    out.push('  ASK FIRST: the system cannot decide these from the request. Ask the person, all in one message, before writing anything:');
    f.ask.slice(0, MOST_ASKED).forEach((q, i) => out.push(`    ${i + 1}. ${q.text}`));
    if (f.ask.length > MOST_ASKED) out.push(`    (and ${f.ask.length - MOST_ASKED} more the documentation leaves open; ask them once these are answered)`);
    out.push('  With the answers, run the catalog again with them added to --for, and --answered. With no one to answer (a run nobody watches), take the first option of each, and say in the reply what you took and that it was not asked.');
  }
  if (f.pages.length) out.push(`  start from: ${f.pages.map((p) => `${p.label}${p.file ? ` (${p.file})` : ''}`).join('; ')}`);
  for (const s of f.screens ?? []) out.push(`  the designed screen for it: ${s.name} (Figma), made of ${screenUses(s)}: a new page for it is made of the same, in the same frame`);
  if (f.components.length) out.push(`  components its words point to: ${f.components.map((c) => `${c.name}${c.sure === THIN ? ' ⚠' : ''} (${c.called ? `what "${c.called}" is here` : c.matched.join(', ')}${c.purpose ? `: ${cut(c.purpose, 80)}` : ''})`).join('; ')}`);
  // A one-word match is marked where it is shown, not explained in a footnote nobody reads.
  if (f.components.some((c) => c.sure === THIN)) out.push('    ⚠ matched on one word only: check it is the sense you meant, and say so if it is not.');
  if (f.needs?.length) {
    out.push(`  asked for, and no component says it in these words: ${f.needs.map((n) => `${n.need} (nearest ${n.nearest.join(', ')}, on one word only)`).join('; ')}`);
    out.push('    Look for each under another name in the list of components first (a top bar is often a Header). Only what none of them is goes in a data-missing box, with what it needs. The nearest is not the thing.');
    out.push('    One that names what the page is about (a price, a reading, a list of orders) is content: put it in the component for that kind of content, and it is Missing only when none can hold it.');
  }
  for (const x of f.implied ?? []) out.push(`  ${x.why}: ${x.names.join(', ')}`);
  for (const k of f.lacking ?? []) out.push(`  the system has no ${k}: a Missing box, or the closest component with "standInFor": "${k}"; the reply says the system has no ${k}`);
  const wrote = asWritten(f.request ?? '');
  for (const r of f.ruledOut ?? []) out.push(`  ruled out by the documentation for "${r.words.map((w) => wrote.get(w) ?? w).join(', ')}": ${r.name}, "${cut(r.sentence, 200)}"; ${/\buse\s+`?[\w<]/i.test(r.sentence) ? 'it says what to use there instead' : 'what the request needs there is a Missing box unless another component is for it'}`);
  if (f.sections.length) {
    out.push('  the team\'s guidelines that apply (follow them; say so when the request asks for something they rule out):');
    // A section with code keeps its lines (an example is read as code, not as one long sentence).
    for (const s of f.sections) out.push(/```/.test(s.text) ? `    ${s.title}${s.file ? ` (${s.file})` : ''}:\n${cut(s.text, 3000).split('\n').map((l) => `      ${l}`).join('\n')}` : `    ${s.title}${s.file ? ` (${s.file})` : ''}: ${cut(s.text.replace(/\s+/g, ' '), 1200)}`);
  }
  out.push('  Every word of the request that no component is for is a Missing box, or a component with "standInFor".');
  return out;
}

// After a prototype is drawn: what the documentation says about each system component it uses, beside what the
// prototype uses it for (its labels and texts), so a use the component is not for stands out.
export function usesAgainstPurpose(ctx, nodes) {
  const byComponent = new Map();
  for (const n of nodes) {
    const k = ctx.components[n.component];
    if (!k) continue;
    const p = n.props ?? {};
    const what = p.standInFor ? `stand-in for ${p.standInFor}` : [p.Label, p.label, p.text, p.Text, p.placeholder, p.Placeholder, p['aria-label']].find((v) => typeof v === 'string' && v.trim()) ?? null;
    if (!byComponent.has(n.component)) byComponent.set(n.component, []);
    if (what) byComponent.get(n.component).push(what);
  }
  return [...byComponent].filter(([name]) => said(ctx.components[name])).map(([name, uses]) => {
    const k = ctx.components[name];
    const rule = [k.purpose, k.role ? `Role ${k.role}.` : null, k.whenToUse?.length ? `Use when ${k.whenToUse.join('; ')}.` : null, k.notFor ? `Not for ${k.notFor.replace(/^not for\s*/i, '')}` : null,
      k.mistakes?.length ? `Common mistakes: ${k.mistakes.join('; ')}.` : null, k.donts?.length ? `Don't: ${k.donts.join('; ')}.` : null, k.guidelines ? `Guidelines: ${cut(k.guidelines, 240)}` : null,
      k.intentLayer ? [k.intentLayer.purpose && !k.purpose ? `Intent layer: ${k.intentLayer.purpose}` : null, k.intentLayer.whenNotToUse.length ? `Intent layer, not for: ${k.intentLayer.whenNotToUse.join('; ')}.` : null].filter(Boolean).join(' ') || null : null].filter(Boolean).join(' ');
    return { component: name, uses: [...new Set(uses)], rule };
  });
}

// What the request asks for, held against the composition:
//   • a component the request names (all the words of its name are in it: "an empty state" → emptyState, "a switch"
//     → switch) that the composition does not use: a warning the reply owes;
//   • a component the documentation rules out for the request's words ("a message confirming…" and a tag that is
//     "never a message that comes and goes"), used anyway: an error, unless the node says in "purpose" what else it
//     is for, and that purpose is not ruled out too.
const nameWords = (n) => wordsOf(String(n).replace(/^[._]+/, ''));

// The kinds of component a request can name. One the request names and no component of the system is named for (a
// switch, when the system has a chip that people "switch on and off") is a gap: a Missing box, or a component used
// with "standInFor", never a component passed off as it.
const KINDS = ['switch', 'toggle', 'toast', 'snackbar', 'dialog', 'modal', 'tabs', 'checkbox', 'radio', 'slider', 'progress bar', 'spinner', 'tooltip', 'avatar',
  'badge', 'table', 'menu', 'dropdown', 'select', 'stepper', 'accordion', 'banner', 'alert', 'breadcrumb', 'pagination', 'date picker', 'search field', 'empty state', 'divider'];
// The same part under another name: a "range" is the slider, a "separator" the divider. The whole name has to be the
// other word, alone or with what kind of part it is, so a "date range" picker is never taken for a slider.
const SAME_PART = { switch: ['toggle'], toggle: ['switch'], slider: ['range'], dropdown: ['select', 'combobox'], dialog: ['modal'], modal: ['dialog'], toast: ['snackbar'], snackbar: ['toast'], divider: ['separator', 'horizontal rule'], spinner: ['loader', 'loading indicator'], 'progress bar': ['progress'] };
const PART_WORD = new Set(['field', 'input', 'control', 'bar', 'menu', 'box']);
const namedAsSame = (kind, names) => (SAME_PART[kind] ?? []).some((o) => names.some((n) => { const w = [...n]; while (w.length > 1 && PART_WORD.has(w.at(-1))) w.pop(); return w.join(' ') === wordsOf(o).join(' '); }));
// Needs a request says in a phrase rather than by a component's name: "a message confirming the changes were saved"
// is a toast or a banner. Each holds when the system has a component named for one of its kinds.
const PHRASES = [
  { kind: 'confirmation message', re: /\b(messages?|notices?|notifications?)\b[^.;]{0,50}\b(confirm\w*|saved|success\w*|done|sent)\b|\bconfirm\w*\b[^.;]{0,30}\b(messages?|notices?)\b|\b(success|saved) (messages?|notices?)\b/i, by: ['toast', 'snackbar', 'banner', 'alert', 'notification', 'message'] },
  { kind: 'map', re: /\b(on|a|the|live|interactive|street) maps?\b/i, by: ['map'] },
];
// What a request needs without naming it, and the components that are for it. Said beside the matches, since words
// alone never lead from "leave a phone number" to a field, or from "a monthly goal" to a bar that fills.
const IMPLIED = [
  { why: 'someone types in it', re: /\b(leaves?|enters?|fills?|types?|gives?|writes?|adds?|asks? for)\b[^.;]{0,40}\b(names?|phones?|numbers?|e-?mails?|address(es)?|notes?|messages?|comments?|details?)\b|\bforms?\b/i, by: ['text field', 'text input', 'input', 'textarea', 'text area', 'form field'] },
  { why: 'one of a few is chosen', re: /\b(choos\w*|chose|picks?|selects?)\b/i, by: ['radio', 'select', 'segmented', 'choice'] },
  { why: 'a day is chosen', re: /\b(choos\w*|picks?|selects?|chang\w*|books?)\b[^.;]{0,60}\b(day|date)s?\b/i, by: ['calendar', 'date picker', 'datepicker'] },
  { why: 'an amount against a goal', re: /\b(goals?|targets?|quotas?|budgets?|limits?)\b/i, by: ['progress', 'meter', 'gauge'] },
  { why: 'a list is narrowed', re: /\bfilter\w*\b/i, by: ['filter', 'select', 'search'] },
  { why: 'something must be noticed', re: /\b(alarms?|alerts?|warnings?|warns?|warned)\b/i, by: ['alert', 'banner', 'notification', 'callout'] },
  { why: 'it asks before it goes on', re: /\b(asks? to confirm|confirms? (first|before)|are you sure|confirmation)\b/i, by: ['modal', 'dialog', 'alert dialog'] },
  { why: 'something is on or off', re: /\b(switch(es)?|toggles?|turn\w* (on|off))\b/i, by: ['toggle', 'switch'] },
  { why: 'one number that matters', re: /\b(live numbers?|totals?|readings?|metrics?|kpis?|dashboard)\b/i, by: ['stat', 'stat card', 'metric', 'kpi'] },
  { why: 'rows with the same facts', re: /\b(tables?|logs?|ledgers?|movements|transactions|sort\w*|compar\w*)\b/i, by: ['table', 'data table', 'data grid'] },
  { why: 'numbers drawn', re: /\b(charts?|graphs?|over the (year|month|week|day)|by hour)\b/i, by: ['chart', 'graph'] },
  { why: 'steps in order', re: /\b(steps?|stages?|timeline|history)\b/i, by: ['timeline', 'stepper', 'steps', 'progress'] },
];
export function impliedParts(ctx, request) {
  const names = Object.keys(ctx.components ?? {}).map((name) => ({ name, w: nameWords(name).join(' '), said: ` ${String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} ` }));
  // By the word as the name writes it: cut to its stem, "state" is "stat", and an empty state answered for a number.
  return IMPLIED.filter((x) => x.re.test(String(request ?? ''))).map(({ why, by }) => {
    const found = names.filter((n) => by.some((b) => n.said.includes(` ${b} `) || n.said.includes(` ${b}s `) || n.w.replace(/ /g, '') === b.replace(/ /g, '')));
    return { why, names: found.sort((a, b) => a.w.length - b.w.length).slice(0, 4).map((n) => n.name) };
  }).filter((x) => x.names.length);
}
export function kindsLacking(ctx, request) {
  const asked = wordsOf(request);
  const names = Object.keys(ctx.components ?? {}).map(nameWords);
  const kinds = KINDS.filter((kind) => { const w = wordsOf(kind); return w.length && w.every((x) => asked.includes(x)) && !names.some((n) => w.every((x) => n.includes(x))) && !namedAsSame(kind, names); })
    .filter((kind, i, all) => !all.some((o) => o !== kind && o.includes(kind) && all.includes(o)));   // a toggle switch is one need
  for (const p of PHRASES) if (p.re.test(String(request ?? '')) && !kinds.some((k) => p.by.includes(k)) && !names.some((n) => p.by.some((b) => n.includes(b)))) kinds.push(p.kind);
  return kinds;
}
export function requestFindings(ctx, request, nodes) {
  const out = [];
  if (!request) return out;
  const asked = wordsOf(request);
  const used = new Set(nodes.map((n) => n.component));
  for (const name of Object.keys(ctx.components)) {
    const w = nameWords(name);
    if (!w.length || used.has(name) || !w.every((x) => asked.includes(x))) continue;
    out.push({ rule: null, source: 'the request', level: 'warning', id: null, said: `asked:${name}`, kind: 'request', message: `the request asks for ${w.map((x) => asWritten(request).get(x) ?? x).join(' ')} and the system has ${name}, which is not in the prototype: add it, or say why it is left out` });
  }
  // A kind the request names and the system has none of: the composition says so (a Missing box, a stand-in), or the
  // reply owes it.
  for (const kind of kindsLacking(ctx, request)) {
    const w = wordsOf(kind);
    // Said by a stand-in, a Missing box, or a part whose purpose names it (judged by its own rules).
    const named = nodes.some((n) => { const t = wordsOf(`${n.props?.standInFor ?? ''} ${n.props?.purpose ?? ''} ${n.component === 'Missing' ? n.props?.need ?? '' : ''}`); return w.every((x) => t.includes(x)); });
    if (!named) out.push({ rule: null, source: 'the request', level: 'warning', id: null, said: `kind:${kind}`, kind: 'request', message: `the request asks for a ${kind} and the system has none: show it as a Missing box, or a component with "standInFor": "${kind}", and say the system has no ${kind}` });
  }
  // A request that has a part open another (a confirmation, a menu): something must carry "opens", not a state.
  if (/\b(opens?|pops? up|brings? up|shows?)( (a|an|the|its|their))? ([a-z]+ )?(confirmation|dialog|modal|menu|popover|panel|sheet|drawer|overlay)s?\b/i.test(request) && !nodes.some((n) => n.props?.opens))
    out.push({ rule: null, source: 'the request', level: 'warning', id: null, said: 'opens', kind: 'request', message: 'the request has a part open another, and nothing here opens anything: give the part that is clicked "opens" with the "id" of the part it opens (drawn closed until the click), not a state' });
  for (const n of nodes) {
    const k = ctx.components[n.component];
    if (!k || n.props?.standInFor) continue;   // a stand-in is judged by its own need
    const hits = ruledOut(k, request, n.component);
    if (!hits.length) continue;
    const purpose = n.props?.purpose;
    if (purpose && !ruledOut(k, purpose, n.component).length) continue;
    out.push({ rule: null, source: 'the team\'s documentation', level: 'error', id: n.id, message: `${n.component} is ruled out for "${hits[0].words.map((w) => asWritten(request).get(w) ?? w).join(', ')}" in this request: "${hits[0].sentence}". Show that need as a Missing box; if this ${n.component} is for something else, write it in "purpose"` });
  }
  const seen = new Set();
  return out.filter((f) => { const key = f.said ?? f.message; return !seen.has(key) && seen.add(key); });
}

// The guidelines' limits a composition breaks: [{ component, max, count, sentence, from }].
export function limitFindings(limits, nodes) {
  const count = new Map();
  for (const n of nodes) count.set(n.component, (count.get(n.component) ?? 0) + 1);
  return limits.filter((l) => (count.get(l.component) ?? 0) > l.max).map((l) => ({ ...l, count: count.get(l.component) }));
}
