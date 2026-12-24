// ask.mjs - a question about the design system, answered in the terminal as its control center answers it.
//
//   rms-design-system-engine --ask "when should I use the modal?" [--json]
//
// The control center's Ask is the one place answers are worked out: this opens the page already built, with nothing on
// screen, asks it, and prints the answer as text. No model and no AI token, and nothing leaves the computer. An answer
// is as fresh as the page, so its own line of when it was last checked is printed with it.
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

// → { answer, none, offers } or { why } when nothing could be asked.
export async function askPage(root, question, { chrome = findChrome({ playwright: true }) } = {}) {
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
    const r = await send('Runtime.evaluate', { expression: `(${IN_PAGE})(${JSON.stringify(question)})`, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) return { why: 'the control center could not read this question.' };
    const a = r.result?.value;
    return a ? { answer: a.text, none: a.none, offers: a.offers } : { why: `this control center was built before it could be asked: build it again with ${BUILD}.` };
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
  const q = args.filter((a) => a !== '--json').join(' ').trim();
  if (!q) { console.log('Usage: rms-design-system-engine --ask "<question>" [--json]'); process.exit(2); }
  const r = await askPage(process.cwd(), q);
  console.log(json ? JSON.stringify(r, null, 2) : format(r));
  process.exit(r.why ? 2 : r.none ? 1 : 0);
}
