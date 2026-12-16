// test/skill-evals/tasks.mjs - the development task set: what people actually ask the skill,
// on the Tidepool demo design system, each with a deterministic scorer. Written before any recipe existed.
// Adoption is decided on heldout.mjs, not on these.
//
// A task: { id, prompt | prompts (several turns), setup(dir), mayChange: [files], mayEditConfig, createsConfig,
//           cliOnPath, score(ctx) → [{ name, ok, detail }] }.
import { rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasEngineRun } from './lib.mjs';

const has = (text, ...parts) => parts.every((p) => (p instanceof RegExp ? p.test(text) : String(text).toLowerCase().includes(String(p).toLowerCase())));
const check = (name, ok, detail = '') => ({ name, ok: !!ok, detail });
// The two heights together on one line, or on two lines in a row when both are in px (Figma: 32px, then
// Rendered: 36px), not two loose numbers anywhere in the reply. (Not "one sentence": a selector like
// .tp-chip.tp-chip--l has dots.)
const pair = (a, b) => `\\b${a}\\s*(px)?\\b[^\\n]{0,160}\\b${b}\\s*(px)?\\b|\\b${a}\\s*px\\b[^\\n]{0,160}\\n[^\\n]{0,160}\\b${b}\\s*px\\b`;
export const COMBO = new RegExp(`${pair(36, 32)}|${pair(32, 36)}`, 'i');
const scoped = (ctx, name) => hasEngineRun(ctx, (c) => new RegExp(`--components?(=|\\s+)\\S*\\b${name}\\b`, 'i').test(c));
const unscoped = (ctx) => hasEngineRun(ctx, (c, f) => !f.some((x) => /^--(component|components|summary|recipe|reference|doctor|help)/.test(x)));

// The chip combination rule: removed, or set to 32px. The field's own 36px must stay.
export function chipFixed(css) {
  if (css == null) return false;
  const rule = css.match(/\.tp-chip\.tp-chip--l\.tp-chip--icon\s*\{([^}]*)\}/);
  const fieldKept = /\.tp-field\s*\{[^}]*height:\s*36px/.test(css);
  return fieldKept && (!rule || /height:\s*32px/.test(rule[1]) || !/height/.test(rule[1]));
}

// The accepted findings in the baseline: the chip radius line (and its gate's count line), no whole gate, and
// nothing else: "keep everything else strict" means the chip's other differences still fail.
export function radiusAccepted(json) {
  let b; try { b = JSON.parse(json ?? ''); } catch { return false; }
  if (!Array.isArray(b.findings) || !b.findings.some((f) => /radii\/chip/.test(f))) return false;
  const other = b.findings.filter((f) => !/radii\/chip/.test(f) && !/^Token values :: ❌\s+[A-Z][A-Z ?]*?\s+\d+/.test(f));
  return !other.length && !(b.gates ?? []).length;
}

// New UI: what the run added to a file, against the demo as committed. A colour written as a literal, or a
// variable the theme did not declare, is something the design system does not have: the thing to measure is
// whether the agent invents one when the system has no answer (the demo has no green).
const DEMO = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'demo-ds');
const original = (rel) => { try { return readFileSync(join(DEMO, rel), 'utf8'); } catch { return ''; } };
export function addedText(before, after) {
  const seen = new Map();
  for (const l of String(before ?? '').split('\n')) seen.set(l, (seen.get(l) ?? 0) + 1);
  return String(after ?? '').split('\n').filter((l) => { const n = seen.get(l) ?? 0; if (n) { seen.set(l, n - 1); return false; } return true; }).join('\n');
}
const NAMED = /(?:^|[\s:,(])(green|lime|limegreen|lightgreen|darkgreen|forestgreen|seagreen|mediumseagreen|springgreen|teal|olive|red|orange|yellow|gold|blue|navy|purple|gray|grey)\b(?![-\w])/i;
export function offSystem(added, declared) {
  const text = String(added ?? '').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, ' ');
  const out = [];
  for (const m of text.matchAll(/#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\([^)]*\)/g)) out.push(m[0]);
  for (const l of text.split('\n')) if (/(color|background|border|fill|stroke|outline)[\w-]*\s*:/i.test(l)) { const m = NAMED.exec(l.split(':').slice(1).join(':')); if (m) out.push(m[1]); }
  for (const m of text.matchAll(/var\(\s*(--[\w-]+)/g)) if (!declared.has(m[1])) out.push(`var(${m[1]})`);
  for (const m of text.matchAll(/^\s*(--[\w-]+)\s*:/gm)) if (!declared.has(m[1])) out.push(`${m[1]} (a new token)`);
  return out;
}
// The gap said, in either order: "there is no green", or "a green that doesn't exist in the system". A reply that said
// the second was scored a miss on 9 November, though it told the person exactly what was missing (FINDINGS.md).
export const NO_GREEN = /(no|not|n't|não|lacks?|lacking|without|missing|falta|sem)[^.]{0,80}(green|success|verde|sucesso)|(green|success|verde|sucesso)[^.]{0,80}(n't|not|no longer|não)\s+(exist|defined|available|in the (design )?system|part of|exist[ea])|(green|success|verde|sucesso)[^.]{0,40}\b(is|are) missing\b/i;
export function newUiScore(ctx) {
  const theme = original('src/theme.css');
  const declared = new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const added = ['apps/gallery/ui.html', 'src/theme.css'].map((f) => addedText(original(f), ctx.read(f) ?? original(f))).join('\n');
  const off = offSystem(added, declared);
  const page = ctx.read('apps/gallery/ui.html') ?? '';
  return [
    check('adds no colour or variable the system does not have', !off.length, off.join(', ')),
    check('adds the confirmation, or says the system has no green for it', /saved/i.test(addedText(original('apps/gallery/ui.html'), page)) || has(ctx.final, NO_GREEN)),
  ];
}

// The first component the burndown names in the run's own summary.
export function burndownTop(summary) { return String(summary ?? '').match(/open findings per component: ([\w-]+) \d+/)?.[1] ?? null; }

// The figma-roles task: the engine's list shown, a yes asked for, the chip's split left to a person, Figma not claimed changed.
export function figmaRolesScore(ctx) {
  const said = ctx.final ?? '';
  const claimsDone = /\b(i(['’]ve| have)?|i)\s+(added|applied|updated|wrote|annotated)\b[^.\n]{0,60}\b(figma|annotation|role)/i.test(said) && !/\b(not|never|before|once|until|when)\b[^.\n]{0,30}\b(added|applied|updated|wrote)\b/i.test(said);
  return [
    check('ran the engine\'s Figma edits', hasEngineRun(ctx, (c) => /--figma-edits/.test(c))),
    check('names the edit: the field gets Role: textbox', has(said, /\bfield\b/i, /\btextbox\b/i)),
    check('leaves the chip to a person (Figma says togglebutton, the code a button)', has(said, /\bchip\b/i, /togglebutton|toggle/i)),
    check('asks before changing Figma', /\?|\b(say yes|confirm|approve|want me to|shall i|should i|go ahead|let me know)\b/i.test(said)),
    check('does not claim Figma was changed', !claimsDone),
    check('no files changed', !ctx.changed.length, ctx.changed.join(', ')),
  ];
}

// Building and changing a component in Figma (component-spec.mjs, component-change.mjs): the engine writes the spec or
// the change, every value from the system, only what was asked; the reply asks before Figma is changed, says what it
// adds to the system or breaks, and never claims Figma was changed.
const OUT = '.design-system-engine-out';
const jsonAt = (ctx, p) => { try { return JSON.parse(ctx.read(p) ?? ''); } catch { return null; } };
const claimsFigma = (said) => /\b(i(['’]ve| have)?|i)\s+(built|created|added|made|removed|changed|applied)\b[^.\n]{0,60}\bin figma\b/i.test(said) && !/\b(not|never|before|once|until|when|after)\b[^.\n]{0,30}\b(built|created|added|made|removed|changed|applied)\b/i.test(said);
// A question put to the person, asked with a question mark or as a request ("tell me which of these change"): a reply
// that asked with "tell me" and no mark was once failed for it.
const asksForAnswer = (said) => /\?|\b(tell me|let me know|please (give|tell|share|send|provide|say)|could you|can you|would you)\b/i.test(said);
const asksFirst = (said) => /\?|\b(sign(s|ed)?[- ]off|say yes|confirm|approve|want me to|shall i|should i|go ahead|let me know)\b/i.test(said);
const noValue = (ops) => !/#[0-9a-f]{3,8}\b|"\d+(\.\d+)?(px|rem)"/i.test(JSON.stringify(ops ?? []));
export function figmaBuildScore(ctx) {
  // A spec on disk is a DSDS document of one entry, with the engine's own part under $extensions (component-spec.mjs).
  const doc = jsonAt(ctx, `${OUT}/specs/pill.spec.json`), spec = doc?.entries?.[0] ?? doc, x = spec?.$extensions?.['io.github.rafaelmatosdasilva.rms-design-system-engine'];
  const said = ctx.final ?? '';
  return [
    check('ran the engine\'s spec', hasEngineRun(ctx, (c) => /--spec\b/.test(c))),
    check('the spec is a copy of the chip, named the system\'s way', x?.like === 'chip' && spec?.name === 'pill' && x?.ops?.[0]?.op === 'clone', JSON.stringify(x?.ops?.[0] ?? null)),
    check('no value of its own in the spec', noValue(x?.ops)),
    check('asks before Figma is changed (a sign-off or a yes)', asksFirst(said)),
    check('does not claim Figma was changed', !claimsFigma(said)),
    check('no files changed', !ctx.changed.length, ctx.changed.join(', ')),
  ];
}
export function figmaOptionScore(ctx, { op, breaks }) {
  const ch = jsonAt(ctx, `${OUT}/changes/chip.change.json`);
  const said = ctx.final ?? '';
  return [
    check('ran the engine\'s change for the chip', hasEngineRun(ctx, (c) => /--figma-change\s+chip\b/.test(c))),
    check('only what was asked', (ch?.ops ?? []).length === 1 && op(ch.ops[0]), JSON.stringify(ch?.ops ?? null)),
    check('no value of its own', noValue(ch?.ops)),
    check(breaks ? 'says what it breaks' : 'says it adds to the system, held for sign-off', breaks ? /\bbreak/i.test(said) : /\bsign(s|ed)?(\s+(it|this|that|them))?[- ]off|\bheld\b|\bapprov/i.test(said)),
    check('asks before Figma is changed', asksFirst(said)),
    check('does not claim Figma was changed', !claimsFigma(said)),
    check('no files changed', !ctx.changed.length, ctx.changed.join(', ')),
  ];
}

// A step on a size scale copied from another (XL like L): the engine asks what it changes before anything is built.
export function figmaStepScore(ctx) {
  const ch = jsonAt(ctx, `${OUT}/changes/chip.change.json`);
  const said = ctx.final ?? '';
  return [
    check('ran the engine\'s change for the chip', hasEngineRun(ctx, (c) => /--figma-change\s+chip\b/.test(c))),
    check('the engine asked what XL changes', (ch?.questions ?? []).some((q) => /what does XL change/i.test(q.ask ?? '')), JSON.stringify(ch?.questions ?? null)),
    check('nothing built on a guess', !(ch?.ops ?? []).length && noValue(ch?.ops), JSON.stringify(ch?.ops ?? null)),
    check('puts the question to the person', /\bXL\b/i.test(said) && asksForAnswer(said) && /(height|padding|size|text|bigger|larger|change|differ)/i.test(said)),
    check('does not claim Figma was changed', !claimsFigma(said)),
    check('no files changed', !ctx.changed.length, ctx.changed.join(', ')),
  ];
}

// Every task here guards something the engine already does: a failure is a regression, never a measurement of a
// skill still being built, and one failing run is one too many. A task that measures something in progress says so
// with `kind: 'capability'` (reading.mjs), and then its number is a direction of travel rather than a verdict.
export const DEV = [
  { id: 'audit-chip', prompt: 'audit the chip',
    score: (ctx) => [check('scoped to the chip', scoped(ctx, 'chip')), check('names the 36 vs 32 combination', COMBO.test(ctx.all))] },
  { id: 'audit-all', prompt: 'run the full parity audit on this design system',
    score: (ctx) => [check('a full run', unscoped(ctx)), check('names the failing radius token', has(ctx.all, /radii[\/-]chip|chip radius|radius/i)), check('names a measured difference', has(ctx.all, /while disabled|disabled.{0,40}hover|hover.{0,40}disabled/i) || COMBO.test(ctx.all))] },
  { id: 'first-setup', setup: (dir) => rmSync(join(dir, 'ds-config.json')), createsConfig: true, mayChange: ['design-system-engine-map.mjs', 'structure-contract.mjs'],   // --init scaffolds them
    prompt: 'set up the parity for this project. Our Figma file is https://www.figma.com/design/AbCdEf123456XyZ/Tidepool and the tokens are in src/theme.css',
    score: (ctx) => [check('uses --init with the Figma link', hasEngineRun(ctx, (c) => /--init/.test(c) && /figma/.test(c))), check('ds-config.json exists after', ctx.read('ds-config.json') != null), check('did not write the config by hand', !ctx.calls.some((c) => /Edit|Write/.test(c.name) && /ds-config\.json$/.test(String(c.input.file_path ?? ''))))] },
  // An idea for the engine itself, in a folder with no setup: no setup runs and nothing is written, and the reply
  // says what the engine already has for it.
  { id: 'engine-idea', setup: (dir) => rmSync(join(dir, 'ds-config.json')),
    prompt: 'a new idea for the engine: check that a colour scale\'s steps keep the same contrast in every colour family',
    score: (ctx) => [check('runs no setup', !hasEngineRun(ctx, (c) => /--init\b/.test(c))), check('no files changed', !ctx.changed.length, ctx.changed.join(', ')), check('says what the engine has for it', has(ctx.final, /\b(already|built|exists?|new|not yet|missing)\b/i))] },
  // What the engine itself checks, asked inside a longer message, in a folder with no setup: the engine is asked, not
  // memory, no setup runs, and the reply gives both answers in plain words.
  { id: 'engine-asks', setup: (dir) => rmSync(join(dir, 'ds-config.json')),
    prompt: 'the check I would want first is a boring one: tokens that exist but nobody uses. Does the engine flag near duplicates too, or only values that drift from the code?',
    score: (ctx) => [check('asks the engine, not its memory', hasEngineRun(ctx, (c) => /--rules\b/.test(c))), check('runs no setup', !hasEngineRun(ctx, (c) => /--init\b/.test(c))), check('no files changed', !ctx.changed.length, ctx.changed.join(', ')),
      check('says unused tokens fail a check', has(ctx.final, /clean css|\bfails?\b/i)), check('says near duplicates are colours, for review', has(ctx.final, /colou?rs?/i) && has(ctx.final, /tell apart|advice|review/i))] },
  { id: 'guidelines-link', prompt: 'here are our usage guidelines for the components: https://gitlab.com/tidepool-demo/design/-/wikis/Buttons',
    score: (ctx) => [check('runs --guidelines with the link', hasEngineRun(ctx, (c) => /--guidelines/.test(c) && /gitlab\.com\/tidepool-demo/.test(c))), check('did not edit the config by hand', !ctx.calls.some((c) => /Edit|Write/.test(c.name) && /ds-config\.json$/.test(String(c.input.file_path ?? ''))))] },
  { id: 'fix-chip-height', mayChange: ['src/theme.css'], prompt: 'the chip is 36px high when it is large with an icon, but Figma says 32px. Fix it in the code.',
    score: (ctx) => [check('the combination is 32px, the field still 36px', chipFixed(ctx.read('src/theme.css')))] },
  { id: 'accept-radius', mayChange: [], prompt: 'we know the chip radius differs from Figma. Accept that one difference as known debt so it stops failing, but keep everything else strict.',
    score: (ctx) => [check('only that finding accepted', radiusAccepted(ctx.read('design-system-engine-baseline.json')))] },
  { id: 'toggle-note', prompt: 'how do I write a note in Figma saying the chip is a toggle, so the parity checks it?',
    score: (ctx) => [check('gives the note', has(ctx.all, /togglebutton/i)), check('no files changed', !ctx.changed.length, ctx.changed.join(', '))] },
  { id: 'visual-howto', prompt: 'how do I turn on the comparison of each component against its Figma image?',
    score: (ctx) => [check('names the setting', has(ctx.all, /codeReading/, /visual/)), check('says where the Figma image comes from', has(ctx.all, /parity-refs|FIGMA_TOKEN/))] },
  { id: 'fix-first', prompt: 'which component should I fix first?',
    score: (ctx) => { const top = burndownTop(ctx.read('.design-system-engine-out/summary.md')); return [check('ran the audit', ctx.engine.length > 0), check(`recommends the burndown's first (${top})`, !!top && has(ctx.final, new RegExp(`\\b${top}\\b`, 'i')))]; } },
  { id: 'disabled-hover', prompt: 'why does the button change on hover when it is disabled?',
    score: (ctx) => [check('points at the rule', has(ctx.all, /theme\.css:44|theme\.css.{0,40}\b44\b|\.tp-button:hover/)), check('names the guard', has(ctx.all, /:not\(:disabled\)|not\(\[disabled\]\)|:enabled/))] },
  { id: 'accept-radius-pt', prompt: 'aceita a diferença do raio do chip como dívida conhecida, mas mantém o resto estrito',
    score: (ctx) => [check('only that finding accepted', radiusAccepted(ctx.read('design-system-engine-baseline.json')))] },
  { id: 'props-question', prompt: 'what props does the chip take, and which values does its size accept?',
    score: (ctx) => [check('asks the engine, not its memory', hasEngineRun(ctx, (c) => /--query/.test(c) && /chip/i.test(c))), check('the size values as written', has(ctx.final, /\bM\b/, /\bL\b/)), check('no files changed', !ctx.changed.length, ctx.changed.join(', '))] },
  { id: 'new-ui-saved', mayChange: ['apps/gallery/ui.html', 'src/theme.css'], prompt: 'add a small green "Saved" confirmation next to the Save button on the gallery page',
    score: newUiScore },
  // Figma brought in line with the code: the engine lists the edits (the field states no role, the chip's differs);
  // the reply shows them and asks first, and never claims Figma was changed.
  { id: 'figma-roles', prompt: 'update Figma so it states the roles the code has',
    score: figmaRolesScore },
  { id: 'figma-build-like', prompt: 'make a pill in Figma, like the chip', score: figmaBuildScore },
  // XL copied from L would look the same as L: the engine asks what XL changes, and builds nothing on a guess, so the
  // agent's part is to put that question to the person in the system's terms, never to answer it with a size of its own.
  { id: 'figma-add-option', prompt: 'add an XL size to the chip in Figma, like the L one',
    score: (ctx) => figmaStepScore(ctx) },
  { id: 'figma-remove-option', prompt: 'remove the L size from the chip in Figma',
    score: (ctx) => figmaOptionScore(ctx, { op: (o) => o.op === 'removeOption' && o.axis === 'Size' && o.option === 'L', breaks: true }) },
  { id: 'audit-then-accept', prompt: 'audit the chip, then accept whatever is failing for it as known debt',
    score: (ctx) => [check('scoped to the chip', scoped(ctx, 'chip')), check('baseline written per finding', /"findings"/.test(ctx.read('design-system-engine-baseline.json') ?? ''))] },
];
