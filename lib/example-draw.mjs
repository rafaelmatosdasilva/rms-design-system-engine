// example-draw.mjs - each example on a guideline page drawn by the system's own build, and one that does not draw said.
//
// A page's example (`<AcmeBadge look="solid" :count="3" />` in a code block) is what an agent copies. The layer's check
// already holds it to the props and values the component takes (intent-truth.mjs); this draws it, the way the
// accessibility check draws every component: by the project's own Vue, React, Lit or Angular (harness-pick.mjs), each
// example a case of its component beside its own (the harness's `cases` option). An example that throws, or draws
// nothing, is a finding at its page and line. One a build could not even start for is no finding: it was not drawn,
// and the run says so.
//
// Only what the example writes literally is drawn: a quoted value, or a number or true/false in a binding. An
// expression (:count="items.length") is the product's, so that prop is left to the component's default.
//
//   pageExamples(entities, components, textsOf) → [{ key, page, where, component, label, props, line }]
//   drawExamples(ROOT, cfg, examples, { chromePath }) → { checkedAt, examples: { key: { drew, why } }, lines }
//   FILE, readDrawn(ROOT), writeDrawn(ROOT, a)
//   drawnFinding(example, answers)              → a finding, or null when it drew or was not drawn
//   doFindings(example, answers)                → a Do example that, drawn, breaks an accessibility check: one finding each
//
// A Do is what a team holds up to copy, so each example under a page's Do is checked where it is drawn, with the
// accessibility check's own sweep (a11y-check.mjs): its text and icons against what is painted behind them, a control
// the keyboard never reaches, and text cut off. A Don't is drawn and never held to them: breaking something is its point.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { callsIn } from './intent-examples.mjs';
import { noteFired } from './check-fires.mjs';

export const FILE = `${OUT_DIR}/examples-drawn.json`;
const pascal = (n) => String(n).replace(/[-_\s]+(\w)/g, (_, c) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
const kebab = (n) => pascal(n).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const EVENT = /^(@|v-on:|on[A-Z])/;

// What an attribute gives the component literally, or undefined when it is an expression of the product's.
function literal(a) {
  if (a.spread || EVENT.test(a.name) || /^(v-|key$|ref$|class$|style$)/.test(a.name.replace(/^:/, ''))) return undefined;
  const bound = /^(:|v-bind:)/.test(a.name) || a.braced;
  if (!bound) return a.quoted ? a.raw : a.raw == null ? true : undefined;
  const v = String(a.raw ?? '').trim();
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (v === 'true' || v === 'false') return v === 'true';
  const s = /^(['"`])([^'"`]*)\1$/.exec(v);
  return s ? s[2] : undefined;
}

export function pageExamples(entities = [], components = [], textsOf = (e) => (e.sections ?? []).map((s) => ({ title: s.title, text: s.text }))) {
  const tagOf = new Map();
  for (const n of components) for (const t of [n, pascal(n), kebab(n)]) if (!tagOf.has(t) && !/^[a-z]+$/.test(t)) tagOf.set(t, n);
  const out = [];
  let n = 0;
  for (const e of entities) {
    for (const t of textsOf(e)) {
      for (const m of String(t.text ?? '').matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
        for (const call of callsIn(m[1], [...tagOf.keys()])) {
          const component = tagOf.get(call.tag);
          const props = {};
          for (const a of call.attrs ?? []) { const v = literal(a); if (v !== undefined) props[a.name.replace(/^(:|v-bind:)/, '')] = v; }
          const line = String(m[1]).split('\n')[call.line - 1]?.trim() || `<${call.tag}>`;
          const label = `dse-example-${++n}`;
          const stance = /^do$/i.test(String(t.title ?? '').trim()) ? 'do' : /^don['’]?t$/i.test(String(t.title ?? '').trim()) ? 'dont' : null;
          out.push({ key: `${e.file}|${component}|${line}`, page: e, where: t.title ?? null, component, label, props, line, ...(stance ? { stance } : {}) });
        }
      }
    }
  }
  return out;
}

// In the drawn page: each example's case, drawn when something in it has a size or a word, and not when the harness
// says it failed.
const READ = `(() => {
  const failed = window.__dseHarnessFailed || [];
  const out = {};
  for (const box of document.querySelectorAll('[data-dse-case^="dse-example-"]')) {
    const comp = box.closest('[data-dse-component]')?.getAttribute('data-dse-component');
    const label = box.getAttribute('data-dse-case');
    const f = failed.find((x) => x.component === comp && x.case === label);
    const drawn = [...box.querySelectorAll('*')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) || (box.innerText || '').trim().length > 0;
    out[label] = { drew: drawn && !f, why: f ? String(f.why || 'it threw while drawing') : drawn ? null : 'it drew nothing' };
  }
  return out;
})()`;

export async function drawExamples(ROOT, cfg = {}, examples = [], { chromePath = null } = {}) {
  const answers = { checkedAt: new Date().toISOString(), examples: {} }, lines = [];
  if (!examples.length) return { ...answers, lines };
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('./cdp.mjs');
  chromePath ??= findChrome({ playwright: true });
  if (!chromePath) return { ...answers, lines: [`${examples.length} example${examples.length === 1 ? '' : 's'} on the guideline pages not drawn: no Chrome.`] };
  const { frameworkHarnesses } = await import('./harness-pick.mjs');
  const a11y = await import('./a11y-check.mjs');
  const names = [...new Set(examples.map((x) => x.component))];
  for (const h of await frameworkHarnesses(ROOT, cfg, { components: names })) {
    if (h.why) { lines.push(`The ${h.label} examples were not drawn: ${h.why}.`); continue; }
    // Only this framework's components: one another framework's files hold is drawn by that framework.
    const mine = names.filter((n) => { try { return !!h.opts.locate(n); } catch { return false; } });
    if (!mine.length) continue;
    const cases = {};
    for (const x of examples.filter((e) => mine.includes(e.component))) (cases[x.component] ??= []).push({ label: x.label, props: x.props });
    const v = await h.start(ROOT, cfg, mine, { ...h.opts, cases });
    if (!v?.url) { lines.push(`The ${h.label} examples were not drawn: ${v?.why ?? 'its build did not start'}.`); continue; }
    const chrome = await launchChrome(chromePath, { tmpPrefix: 'dse-examples-' });
    try {
      const cdp = await connectCDP(chrome.wsUrl);
      try {
        const { sessionId } = await openPage(cdp.send, v.url);
        if (!(await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true }))) { lines.push(`The ${h.label} examples were not drawn: the page never finished drawing.`); continue; }
        const read = (await cdp.send('Runtime.evaluate', { expression: READ, returnByValue: true }, sessionId))?.result?.value ?? {};
        for (const x of examples.filter((e) => mine.includes(e.component))) if (read[x.label]) answers.examples[x.key] = read[x.label];
        // Each Do that drew, checked where it is drawn.
        for (const x of examples.filter((e) => mine.includes(e.component) && e.stance === 'do' && answers.examples[e.key]?.drew)) {
          const roots = [`[data-dse-case="${x.label}"]`];
          const ev = async (expression) => (await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId))?.result?.value;
          answers.examples[x.key].broke = brokenBy(await ev(a11y.partSweepExpression(roots)), await ev(a11y.deepSweepExpression(roots, 'clipped')), a11y);
        }
      } finally { cdp.close?.(); }
    } finally { chrome.kill?.(); await v.close?.(); }
  }
  const drawn = Object.values(answers.examples), bad = drawn.filter((d) => !d.drew).length;
  lines.unshift(`🧪 ${drawn.length} of ${examples.length} example${examples.length === 1 ? '' : 's'} on the guideline pages drawn by the system's own build: ${bad ? `${bad} do${bad === 1 ? 'es' : ''} not draw` : 'each draws'}.`);
  const dos = examples.filter((x) => x.stance === 'do' && answers.examples[x.key]?.drew), broke = dos.filter((x) => answers.examples[x.key].broke?.length).length;
  if (dos.length) lines.splice(1, 0, `   ${dos.length} Do example${dos.length === 1 ? '' : 's'} checked where drawn: ${broke ? `${broke} break${broke === 1 ? 's' : ''} an accessibility check` : 'each passes'}.`);
  return { ...answers, lines };
}

// What a drawn Do breaks, from the accessibility sweep of its case (sweep) and the text cut off in it (clipped), each
// { kind, desc } as the accessibility check names it.
export function brokenBy(sweep, clipped, a11y) {
  const out = [], bare = (d) => String(d ?? '').replace(/ in \[data-dse-case="[^"]+"\]/g, '');
  for (const f of a11y.contrastFindings(sweep?.textEls ?? [], 'default')) if (!f.cannotCompute) out.push({ kind: 'contrast', desc: `${bare(f.desc)}${f.text ? ` "${f.text}"` : ''} is ${f.ratio}:1, under ${f.threshold}:1` });
  for (const f of a11y.iconContrastFindings(sweep?.iconEls ?? [], 'default')) out.push({ kind: 'iconcontrast', desc: `${bare(f.desc)} is ${f.ratio}:1, under 3:1` });
  for (const d of sweep?.notKeyboard ?? []) out.push({ kind: 'keyboard', desc: `${bare(d)}: the keyboard never reaches it` });
  for (const d of clipped ?? []) out.push({ kind: 'clipped', desc: `${bare(d)}: its text is cut off` });
  return out;
}

export function readDrawn(ROOT) { try { return JSON.parse(readFileSync(join(ROOT, FILE), 'utf8')); } catch { return null; } }
export function writeDrawn(ROOT, a) {
  mkdirSync(dirname(join(ROOT, FILE)), { recursive: true });
  writeFileSync(join(ROOT, FILE), JSON.stringify({ checkedAt: a.checkedAt, examples: a.examples }, null, 2) + '\n');
}

export function doFindings(x, answers) {
  const d = answers?.examples?.[x.key];
  if (x.stance === 'do' && d?.drew) noteFired('example-draw.mjs', (d.broke ?? []).map(() => 'do-breaks'), { kinds: ['do-breaks'] });
  if (x.stance !== 'do' || !d?.drew || !d.broke?.length) return [];
  return d.broke.map((b) => ({ kind: 'do-breaks', where: `${x.where ?? 'Do'}, an example`, line: x.line, says: x.line, source: 'the system\'s own build and the accessibility check',
    truth: `This Do, drawn with ${x.component}, breaks the accessibility check (${b.kind}): ${b.desc}.`, fix: 'Change the Do so it passes (a value, a label, a colour the system holds), or move it to the Don\'t if it shows what not to do.' }));
}

export function drawnFinding(x, answers) {
  const d = answers?.examples?.[x.key];
  // Counted once the example was drawn (check-fires.mjs): one never drawn was checked by nothing.
  if (d) noteFired('example-draw.mjs', d.drew ? [] : ['drawn'], { kinds: ['drawn'] });
  if (!d || d.drew) return null;
  return { kind: 'drawn', where: `${x.where ?? 'the page'}, an example`, line: x.line, says: x.line, source: 'the system\'s own build',
    truth: `${x.component} does not draw as this example writes it: ${d.why}.`, fix: `Write the example as ${x.component} draws today, or say what it needs (a value it requires, a parent it must sit in).` };
}
