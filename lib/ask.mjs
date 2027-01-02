// ask.mjs - a question about the design system, answered in the terminal as its control center answers it.
//
//   rms-design-system-engine --ask "when should I use the modal?" [--json]
//
// The control center's Ask is the one place answers are worked out: this opens the page already built, with nothing on
// screen, asks it, and prints the answer as text. No model and no AI token, and nothing leaves the computer. An answer
// is as fresh as the page, so its own line of when it was last checked is printed with it.
//   rms-design-system-engine --ask --check [--json]
//
// asks it questions made from the page's own data (each component's props, their values and defaults, what it is for, its
// tokens, the counts, and a few with nothing to do with it), and says which it does not answer. Nothing is written: a
// question goes back to the data it came from, so the count means the same on every system.
//
// Exit 0: answered. 1: the page holds no answer. 2: there is no page, or no browser to read it with.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defaultPage } from './names.mjs';
import { controlCenterOf } from './old-names.mjs';
import { slashed } from './shown-path.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from './cdp.mjs';

const BUILD = 'rms-design-system-engine --control-center';

// Runs in the page: one question → its answer as lines of text, and the questions offered beside it.
const IN_PAGE = async (q) => {
  const A = window.CC_ASK;
  if (!A || !A._answer) return null;
  await A._ready();
  if (A._partsFor) await A._partsFor(q);
  A._reset();
  const box = document.createElement('div');
  box.innerHTML = A._answer(q);
  const none = !!box.querySelector('.cc-ask-none');
  const offers = [...box.querySelectorAll('[data-ask]')].map((b) => b.getAttribute('data-ask'));
  box.querySelectorAll('.cc-ask-mean, [data-ask], [data-ask-pic], [data-copy], .cc-ask-handoff, svg, style, script').forEach((x) => x.remove());
  const BLOCK = /^(P|DIV|UL|OL|DL|LI|DT|DD|H[1-6]|TABLE|TR|PRE|BLOCKQUOTE|FIGURE)$/;
  let out = '';
  const line = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const walk = (n) => {
    if (n.nodeType === 3) { out += n.parentElement.closest('pre') ? n.data : n.data.replace(/\s+/g, ' '); return; }
    if (n.nodeType !== 1) return;
    const block = BLOCK.test(n.tagName);
    if (block && !(n.tagName === 'DD' && out.endsWith(': '))) line();
    if (n.tagName === 'LI') out += '- ';
    if (n.tagName === 'BR') line();
    n.childNodes.forEach(walk);
    if (n.tagName === 'DT') { out = out.trimEnd() + ': '; return; }
    if (/^(TD|TH|BUTTON)$/.test(n.tagName) || (/^(A|CODE|SPAN)$/.test(n.tagName) && n.nextSibling?.nodeType === 1)) out += ' ';
    if (block) line();
  };
  box.childNodes.forEach(walk);
  return { none, offers, text: out.split('\n').map((l) => l.replace(/ {2,}/g, ' ').replace(/ +([.,:;?!])/g, '$1').trimEnd()).filter((l) => l.trim()).join('\n') };
};

// Runs in the page: the questions its own data can be asked, each with what a right answer holds.
const MADE_IN_PAGE = async (most) => {
  const A = window.CC_ASK, D = window.CC_DATA;
  if (!A || !A._answer || !D) return null;
  await A._ready();
  const out = [], every = (list, n) => list.filter((_, i) => i % Math.max(1, Math.ceil(list.length / n)) === 0);
  const add = (kind, q, holds, none = false) => out.push({ kind, q, holds: holds.map(String), none });
  const shown = window.CC_SHOWN_COMPONENTS ? D.components.filter((c) => window.CC_SHOWN_COMPONENTS.includes(c.name)) : D.components;
  for (const c of every(shown ?? [], most)) {
    const props = c.api?.props ?? [], pick = props.find((p) => (p.values ?? []).length > 1), set = props.find((p) => p.default != null && p.default !== '' && String(p.default).length < 30);
    if (props.length) add('props', `What props does ${c.name} take?`, props.slice(0, 6).map((p) => p.name));
    if (pick) add('values', `What values does ${pick.name} take in ${c.name}?`, pick.values.slice(0, 6));
    if (set) add('defaults', `What is the default of ${set.name} in ${c.name}?`, [set.default]);
    const use = c.intentLayer?.purpose || (c.intentLayer?.whenToUse ?? [])[0]; if (typeof use === 'string' && use.trim()) add('guidance', `When should I use ${c.name}?`, [c.name]);
  }
  for (const v of every((D.allVars ?? []).filter((x) => x.var && x.values?.[0]), Math.ceil(most / 2))) add('tokens', `What is the value of ${v.var}?`, [v.values[0]]);
  for (const q of ['who won the match last night?', 'what is the weather tomorrow?', 'recommend me a film']) add('off the subject', q, [], true);
  return out;
};
// → { asked, right, missed: [{ kind, q, answer }], kinds: { kind: [right, asked] }, bare } or { why }
export async function checkPage(root, { most = 40, ...opts } = {}) {
  return withPage(root, async (run) => {
    const made = await run(MADE_IN_PAGE, most);
    if (!made) return { why: `this control center was built before it could be asked: build it again with ${BUILD}.` };
    const missed = [], kinds = {}, flat = (t) => String(t).toLowerCase().replace(/[\s'"`]+/g, '');
    for (const m of made) {
      const a = await run(IN_PAGE, m.q), text = flat(a?.answer ?? a?.text ?? ''), k = (kinds[m.kind] ??= [0, 0]); k[1]++;
      if (a && (m.none ? a.none : !a.none && m.holds.every((h) => text.includes(flat(h))))) k[0]++;
      else missed.push({ kind: m.kind, q: m.q, answer: String(a?.text ?? '').split('\n')[0] });
    }
    const bare = await run(() => (window.CC_DATA.components ?? []).filter((c) => !c.intentLayer?.purpose && !(c.intentLayer?.whenToUse ?? []).length && !(c.guidance?.sections ?? []).some((x) => !x.draft && (x.text ?? []).length)).length);
    return { asked: made.length, right: made.length - missed.length, missed, kinds, bare };
  }, opts);
}
export function formatCheck(r) {
  if (r.why) return `Not checked: ${r.why}`;
  const lines = [`Ask answers ${r.right} of ${r.asked} questions made from this system's own data.`, ...Object.entries(r.kinds).map(([k, [a, b]]) => `- ${k}: ${a} of ${b}`)];
  if (r.missed.length) lines.push('', 'Not answered as the data has it:', ...r.missed.slice(0, 15).map((m) => `- ${m.q} It said: ${m.answer.slice(0, 120)}`), ...(r.missed.length > 15 ? [`- and ${r.missed.length - 15} more (--json lists them all)`] : []));
  if (r.bare) lines.push('', `${r.bare} component${r.bare === 1 ? ' has' : 's have'} no approved guidance, so nothing answers when to use ${r.bare === 1 ? 'it' : 'them'} but ${r.bare === 1 ? 'its' : 'their'} own description.`);
  return [...lines, '', r.bare ? 'NEXT: ask Ask "what documentation is missing?" for the lines to write first.' : 'NEXT: nothing to do.'].join('\n');
}

// → { answer, none, offers } or { why } when nothing could be asked.
export async function askPage(root, question, opts = {}) {
  return withPage(root, async (run) => {
    const a = await run(IN_PAGE, question);
    return a ? { answer: a.text, none: a.none, offers: a.offers } : { why: `this control center was built before it could be asked: build it again with ${BUILD}.` };
  }, opts);
}
// Opens the built page with nothing on screen and hands `run(fn, argument)`, which calls a function inside it.
async function withPage(root, work, { chrome = findChrome({ playwright: true }) } = {}) {
  let cfg = {};
  try { cfg = JSON.parse(readFileSync(join(root, 'ds-config.json'), 'utf8')); } catch { /* the default page */ }
  const page = resolve(root, controlCenterOf(cfg)?.out ?? defaultPage(root));
  if (!existsSync(page)) return { why: `no control center at ${slashed(relative(root, page))} yet: build it with ${BUILD}, then ask again.` };
  if (!chrome || typeof WebSocket === 'undefined') return { why: 'the answers are read from the control center in a browser, and Chrome was not found (set CHROME_PATH).' };
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-ask-' });
    cdp = await connectCDP(browser.wsUrl);
    const { send } = cdp, { sessionId } = await openPage(send, pathToFileURL(page).href);
    if (!await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 900, tolerateErrors: true })) return { why: 'the control center did not open.' };
    return await work(async (fn, arg) => {
      const r = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg) ?? ''})`, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error('it could not read this question');
      return r.result?.value;
    });
  } catch (e) {
    return { why: `the control center could not be opened (${e.message}).` };
  } finally {
    try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ }
  }
}

export function format(r) {
  if (r.why) return `Not answered: ${r.why}`;
  const also = r.offers.length ? ['', 'It may be one of these instead:', ...r.offers.map((q) => `- ${q}`)] : [];
  return [r.answer, ...also, '', r.none
    ? 'NEXT: say the system has no answer to this written down. Never answer it from memory: look up the names it holds with rms-design-system-engine --query <component or token>, and say where what you add comes from.'
    : 'NEXT: give the person this answer in plain words. Add nothing these lines do not say.'].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2).filter((a) => a !== '--ask'), json = args.includes('--json');
  if (args.includes('--check')) { const c = await checkPage(process.cwd()); console.log(json ? JSON.stringify(c, null, 2) : formatCheck(c)); process.exit(c.why ? 2 : 0); }
  const q = args.filter((a) => a !== '--json').join(' ').trim();
  if (!q) { console.log('Usage: rms-design-system-engine --ask "<question>" [--json], or --ask --check'); process.exit(2); }
  const { handedOn, allowedText } = await import('./planted-text.mjs');
  const r = handedOn(await askPage(process.cwd(), q), { allow: allowedText(process.cwd()) });
  const today = (await import('./installed-release.mjs')).todayLine(process.cwd());
  if (today && !r.why) (json ? console.error : console.log)(`ℹ️  ${today}`);
  console.log(json ? JSON.stringify(r, null, 2) : format(r));
  process.exit(r.why ? 2 : r.none ? 1 : 0);
}
