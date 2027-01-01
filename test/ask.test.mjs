// Ask: the control center's search answers questions in plain words, in the page, with no model and nothing sent.
//
// What it knows about the engine is read from the engine's own docs on every build (lib/ask-data.mjs), and what it knows
// about the system is the page's own data. So the docs it reads, the questions written for them and the answers written
// by hand are held to the docs as they are; nothing in its parts reaches out of the page; and a built control center
// answers the questions people asked of it. The engine's questions (fixtures/ask/engine-questions.mjs) and the ones made
// from any system's data (fixtures/ask/data-questions.mjs) are asked of the harbor-ds fixture's real build; the questions
// a larger system's data needs (fixtures/ask/fjord-questions.mjs) of the invented Fjord system (fixtures/ask/fjord.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { askData, askScript, askQuestions, sectionKey, MAINTAINER_DOCS, REACH_WORDS, REACH_HEADING } from '../lib/ask-data.mjs';
import { askPages } from '../lib/ask-pages.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { callTool } from '../lib/mcp.mjs';
import { machineFiles, componentPage } from '../lib/control-center-machine.mjs';
import { engineQuestions } from './fixtures/ask/engine-questions.mjs';
import { dataQuestions } from './fixtures/ask/data-questions.mjs';
import { newQuestions, NONE } from './fixtures/ask/new-questions.mjs';
import { fjordQuestions, retiredQuestions, withRetired } from './fixtures/ask/fjord-questions.mjs';
import { FJORD } from './fixtures/ask/fjord.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const JS = join(ENGINE, 'templates', 'control-center', 'js');
const PARTS = ['40-ask-answers.js', '41-ask-portuguese.js', '42-ask.js'];
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');
const A = askData();

// The fixture written into the page as code: JSON, with every character that could end a script or a line escaped.
const asCode = (v) => JSON.stringify(v).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// A system whose guidance is in the contract alone, whose props only Figma has, and whose changes keep their words in the
// release log, as a page built in parts has them.
const tile = (name, guidance, more = {}) => ({ name, cls: name, description: '', tokens: [], usage: [], api: { props: [] }, controls: [], changelog: [], links: [], differences: [], a11yFindings: [], guidance, ...more });
const CONTRACTED = { ...FJORD, intentLayer: undefined, askPages: [],
  releaseLog: [{ release: null, releasedAt: null, commits: [] }, { release: 'v4.2.0', releasedAt: '2026-11-02T09:00:00Z', commits: [{ sha: 'c0ffee1', subject: 'Quieter border', date: '2026-11-01T09:00:00Z' }] }],
  components: [
    tile('pebbleTile', { sections: [{ key: 'whenToUse', text: ['Use it to group the moorings of one harbour.'] }, { key: 'whenNotToUse', text: ['Do not use it for a whole page: use reedTile.'] }] },
      { controls: [{ label: 'Show Caption', prop: 'Show Caption', type: 'BOOLEAN', default: true }, { label: 'Show Close Button', prop: 'Show Close Button', type: 'BOOLEAN', default: true }, { label: 'Caption Content', prop: 'Caption Content', type: 'TEXT', default: 'Caption' }], changelog: [{ sha: 'c0ffee1', date: '2026-11-01T09:00:00Z', release: 'v4.2.0' }] }),
    tile('reedTile', { sections: [{ key: 'whenToUse', text: ['An unreviewed line.'], draft: true }] }),
  ] };

test('the build reads every section of the docs, the features page\'s parts and the setup page\'s facts', () => {
  const docs = A.docs;
  assert.ok(docs.length > 200, `the docs are read (${docs.length} sections)`);
  assert.equal(new Set(docs.map((s) => s.url)).size, docs.length, 'each section once, under its own address');
  for (const s of docs) assert.match(s.url, /^https:\/\/github\.com\/[^/]+\/rms-design-system-engine\/blob\/main\/(README\.md|docs\/[\w/.-]+\.md)#[a-z0-9-]+$/, s.url);
  // Every docs page is there, by its file.
  const files = new Set(docs.map((s) => sectionKey(s.url).split('#')[0]));
  // Every docs page but the ones written for whoever changes the engine itself: those answer nothing a design system
  // team asks, and a team was being handed the engine's own workflows and badges instead of an answer.
  for (const f of readdirSync(join(ENGINE, 'docs')).filter((x) => x.endsWith('.md') && !MAINTAINER_DOCS.has(`docs/${x}`))) assert.ok(files.has(`docs/${f}`), `docs/${f} is read`);
  for (const f of MAINTAINER_DOCS) assert.ok(!files.has(f), `${f} is left out: it is the engine's own upkeep, not a system's`);
  // The features page's parts, by the names its table gives them, each with its stage and its checks as the page counts them.
  const page = read('docs/features.md');
  const rows = [...page.matchAll(/^\| \[(.+?)\]\(#.+?\) \|.*\| ([^|]+?) \|$/gm)].map((m) => [m[1], m[2]]);
  const parts = A.help.parts.filter((p) => p.stage);
  assert.deepEqual(parts.map((p) => [p.name, p.stage]), rows);
  for (const p of parts.filter((x) => x.checks)) assert.ok(p.checks.n > 0 && existsSync(join(ENGINE, 'docs', p.checks.link.split('#')[0])), `${p.name}: its checks and where they are listed`);
  // The facts: what the engine needs, and the gates as the audit page numbers them.
  assert.ok(A.facts.required.some((x) => /^Node\.js \d+/.test(x)), 'what the engine needs');
  assert.equal(String(A.facts.node), A.facts.required.find((x) => /^Node\.js/.test(x)).match(/\d+/)[0]);
  const gates = read('docs/audit.md').match(/^\| \d+ \|/gm);
  assert.equal(A.facts.gates.length, gates.length, 'every gate the audit page lists');
  // The page reads them as one script, which no text in the docs can end early.
  const script = askScript();
  assert.match(script, /^window\.CC_ENGINE_DOCS=.*;\nwindow\.CC_ENGINE_HELP=.*;\nwindow\.CC_ENGINE_FACTS=.*;\nwindow\.CC_ENGINE_REACH=.*;\n$/s);
  assert.doesNotMatch(script, /<\/script|<!--/i);
});

// What is measured, and where it stops: every row of the audit page's table is read, says yes, partly or no, and has
// the words people ask about it in; and every entry of those words names a row that is there, so a row renamed on the
// page never leaves its words answering nothing.
test('the measured-or-not table is read whole, and each row has the words it is asked in', () => {
  const page = read('docs/audit.md'), at = page.indexOf(`\n## ${REACH_HEADING}\n`);
  assert.ok(at > 0, `docs/audit.md has ${REACH_HEADING}`);
  const rows = page.slice(at + 1).split(/\n## /)[0].split('\n').filter((l) => /^\| [^|-]/.test(l) && !/^\| Check \|/.test(l));
  assert.equal(A.reach.rows.length, rows.length, 'every row of the table');
  for (const r of A.reach.rows) {
    assert.ok(['yes', 'partly', 'no'].includes(r.measured), `${r.check}: measured is yes, partly or no (${r.measured})`);
    assert.ok(r.reads && r.stops, `${r.check}: what it reads and where it stops`);
    assert.ok(r.words.length, `${r.check}: the words it is asked in (${REACH_WORDS})`);
    if (r.measured === 'no') assert.match(r.stops, /^Not measured/, `${r.check}: a check not measured says so first`);
  }
  const names = new Set(A.reach.rows.map((r) => r.check));
  assert.deepEqual(Object.keys(JSON.parse(read(REACH_WORDS))).filter((k) => !names.has(k)), [], 'words for a row no longer there');
  assert.ok(A.reach.url.endsWith('docs/audit.md#what-is-measured-and-where-it-stops'));
});

// The questions written for each section are keyed by its file and heading: a heading renamed or removed leaves its
// questions pointing at nothing, which this says rather than letting them go quietly unused.
test('every section\'s written questions name a section that is there, and most sections have theirs', () => {
  const keys = new Set(A.docs.map((s) => sectionKey(s.url)));
  const stale = Object.keys(askQuestions()).filter((k) => !keys.has(k));
  assert.deepEqual(stale, [], 'questions for sections no longer there: move them to the heading\'s new name, or remove them (node lib/ask-data.mjs lists them)');
  const covered = A.docs.filter((s) => s.sq).length;
  assert.ok(covered / A.docs.length > 0.8, `${covered} of ${A.docs.length} sections have their questions`);
});

// The answers written by hand link to where the docs say the same: a link to a heading that is gone sends a reader
// nowhere.
test('every link the written answers give lands on a heading of the docs', () => {
  const window = {};
  new Function('window', readFileSync(join(JS, '40-ask-answers.js'), 'utf8'))(window);
  const urls = new Set(A.docs.map((s) => s.url));
  const text = JSON.stringify([window.CC_ASK_ANSWERS, window.CC_ASK_COUNTED]);
  const links = [...new Set([...text.matchAll(/https:\/\/github\.com\/[^/]+\/rms-design-system-engine\/blob\/main\/([\w/.-]*)(#[a-z0-9-]+)?/g)].map((m) => m[0]))];
  assert.ok(links.length > 20, `the answers link to the docs (${links.length})`);
  // A link to a heading lands on one the docs have; a link to a page or a folder, on one that is there.
  assert.deepEqual(links.filter((u) => (u.includes('#') ? !urls.has(u) : !existsSync(join(ENGINE, u.replace(/^.*\/blob\/main\//, ''))))), []);
});

// The Portuguese answers are the English ones in the same order, one each, so an answer is never given in the wrong
// language or for the wrong question.
test('the Portuguese answers line up with the English ones', () => {
  const window = {};
  for (const f of ['40-ask-answers.js', '41-ask-portuguese.js']) new Function('window', readFileSync(join(JS, f), 'utf8'))(window);
  assert.ok(window.CC_ASK_ANSWERS.length > 50, 'the written answers');
  assert.equal(window.CC_ASK_PT.answers.length, window.CC_ASK_ANSWERS.length);
  const measured = Object.keys(window.CC_ASK_PT.reach);
  assert.deepEqual(measured.sort(), A.reach.rows.map((r) => r.check).sort(), 'every row of what is measured, in Portuguese');
  for (const [i, pt] of window.CC_ASK_PT.answers.entries()) assert.ok(pt && pt.a, `answer ${i} (${window.CC_ASK_ANSWERS[i].q[0]}) has its Portuguese`);
});

// The kinds of question and the needs are said in both languages, and a kind's ways carry the names its plain form needs.
test('every kind of question and every need is said in English and in Portuguese', () => {
  assert.ok(A.ways.kinds.length > 30 && A.needs.needs.length > 50, 'both lists are read');
  const names = (x) => ['X', 'Y', 'P'].filter((n) => new RegExp(`\\b${n}\\b`).test(x)).join('');
  for (const k of A.ways.kinds) {
    assert.ok(k.to && k.ask.length && (k.pt ?? []).length, `${k.id}: its plain form and its ways in both languages`);
    assert.deepEqual([...k.ask, ...k.pt].filter((x) => names(x) !== names(k.to)), [], `${k.id}: names the same things in every way`);
  }
  for (const k of A.needs.needs) assert.ok(k.names.length && k.ask.length && (k.pt ?? []).length, `${k.names[0]}: names, and how it is asked in both languages`);
});

// Nothing leaves the page: no model, no server, no microphone. The one thing Ask reads is the page's own text twin
// beside it (c/<component>.md, control-center-machine.mjs).
test('nothing Ask does reaches out of the page', () => {
  const text = PARTS.map((f) => readFileSync(join(JS, f), 'utf8')).join('\n');
  assert.deepEqual([...text.matchAll(/\bfetch\(([^)]*)\)/g)].map((m) => m[1]).filter((x) => !/^'c\/' \+/.test(x)), [], 'only the page\'s own files');
  assert.doesNotMatch(text, /XMLHttpRequest|sendBeacon|WebSocket|EventSource|getUserMedia|SpeechRecognition|navigator\.mediaDevices|import\(/);
});

// ---------- in a built control center ----------

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.json': 'application/json' };
function serve(dir) {
  const srv = createServer((req, res) => {
    const p = join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const f = existsSync(p) && statSync(p).isDirectory() ? join(p, 'index.html') : p;
    if (!f.startsWith(dir) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  return new Promise((done) => srv.listen(0, '127.0.0.1', () => done(srv)));
}

// What an answer must say, matched in the page: its first line, all of it, and the component it names first.
const asJSON = (bank) => bank.map(([q, e]) => [q, Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v instanceof RegExp ? { re: v.source, fl: v.flags } : v]))]);
const RUN = `(async (bank) => {
  await CC_ASK._ready();
  const R = (x) => new RegExp(x.re, x.fl), out = [];
  for (const [q, e] of bank) {
    CC_ASK._reset();
    const d = document.createElement('div');
    try { d.innerHTML = CC_ASK._answer(q); } catch (err) { out.push({ q, ok: false, got: 'threw ' + err.message }); continue; }
    const lead = (d.querySelector('.cc-ask-lead') || {}).textContent || '';
    const first = d.querySelector('.cc-ask-lead [data-ask-go]') || d.querySelector('.cc-ask-from [data-ask-go]');
    const comp = first ? first.getAttribute('data-ask-go') : (d.querySelector('.cc-ask-from[data-comp]') || { getAttribute: () => '' }).getAttribute('data-comp');
    const ok = (!e.comp || e.comp.includes(comp)) && (!e.lead || R(e.lead).test(lead)) && (!e.has || R(e.has).test(d.textContent)) && (!e.not || !R(e.not).test(d.textContent));
    out.push({ q, ok, got: (comp ? '[' + comp + '] ' : '') + lead.slice(0, 160), words: lead.trim().split(/\\s+/).length });
  }
  return out;
})`;

test('in a built control center: Ask is in the search, and answers what people ask', { timeout: budget(400000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-ask-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const config = join(dir, 'ds-config.json'), conf = JSON.parse(readFileSync(config, 'utf8'));
  writeFileSync(config, JSON.stringify({ ...conf, controlCenter: { ...conf.controlCenter, ask: { words: { button: ['pushy thing'], NoSuchPart: ['ghost'] } } } }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /NoSuchPart/, 'a word for a component the system does not have is told');
  const site = join(dir, '.design-system-engine-out', 'control-center');
  // Fjord's text twin beside harbor's, for the answers that read a component's own file.
  // One of them as an older engine wrote it, what it is built from under the heading it had then: answered the same.
  const older = (rel, text) => (rel === 'c/summaryCard.md' ? text.replace('## What it is built from', '## What it is used in') : text);
  for (const [rel, text] of machineFiles(FJORD)) if (rel !== 'llms.txt') writeFileSync(join(site, rel), older(rel, text));
  // Ask reads c/<name>.md, which a page opened from disk cannot fetch: served, as a team's published page is.
  const srv = await serve(site);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const url = `http://127.0.0.1:${srv.address().port}/`;
    let sessionId;
    const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const load = async () => {
      ({ sessionId } = await openPage(send, url));
      assert.ok(await waitForTrue(send, sessionId, 'document.documentElement.classList.contains("cc-ready") && !!window.CC_ASK', { attempts: 600, tolerateErrors: true }), 'the page and Ask are ready');
    };
    const ask = async (bank) => {
      const res = await ev(`${RUN}(${JSON.stringify(asJSON(bank))})`);
      assert.ok(Array.isArray(res), 'the questions were asked');
      return res;
    };
    const held = (res) => res.filter((x) => !x.ok).map((x) => `${x.q} → ${x.got}`);
    await load();

    assert.deepEqual(await ev('Object.values(window.CC_DATA.askWords)'), [['pushy thing']], 'the team\'s words reach the page, with the component they are for');
    // A page opened from disk cannot fetch c/<name>.md: every component then read as having no guidance, though its
    // purpose, props and rules are all in the page's data. Written again from that data, each reads the same as its file.
    await t.test('a component\'s file written again from the page data reads the same as the file', async () => {
      const diff = await ev(`(async () => { await CC_ASK._ready(); const out = [];
        for (const c of (window.CC_DATA || CC_DATA_OF()).components) {
          const a = CC_ASK._doc(c.name), b = CC_ASK._fromData(c.name); if (!a || !a.text) continue;
          const pick = (d) => JSON.stringify([d.forWhat, d.props.map((p) => [p.name, p.def, p.values]), d.bullets('When to use it'), d.bullets('When not to use it'), d.tag, d.bullets('What each prop is for'), d.bullets('Events'), d.bullets('Slots'), d.bullets('CSS properties a page may set on it')]);
          if (pick(a) !== pick(b)) out.push(c.name + ': ' + pick(a) + ' vs ' + pick(b));
        } return out; })()`);
      assert.deepEqual(diff, []);
      // Everything the code can say of a component, in both writers: a prop's words and its name in HTML, a slot's, an
      // event's, and the CSS properties a page may set.
      const said = { name: 'tidePill', description: 'A small label.', controls: [], api: { tag: 'tide-pill', file: 'tide-pill.js',
        props: [{ name: 'mood', type: 'string', default: 'calm', values: ['calm', 'loud'], description: 'How it feels.' }, { name: 'isOn', type: 'boolean', attr: 'aria-pressed' }, { name: 'rows', type: 'array', attr: false }],
        events: ['pick'], slots: ['default', 'icon'], says: { events: { pick: 'Somebody chose it.' }, slots: { icon: 'A picture before the words.' } },
        cssProps: [{ name: '--tide-gap', default: '8px', description: 'The room inside.' }, { name: '--tide-ink' }] } };
      const HEADS = ['What it takes', 'What each prop is for', 'Events', 'Slots', 'CSS properties a page may set on it'];
      const under = (text) => HEADS.map((h) => (text.split(`\n## ${h}\n`)[1] ?? '').split('\n## ')[0].trim());
      const byPage = await ev(`(() => { const list = (window.CC_DATA || CC_DATA_OF()).components; list.push(${asCode(said)}); try { return CC_ASK._fromData('tidePill').text; } finally { list.pop(); } })()`);
      assert.ok(under(byPage).every(Boolean), 'the page writes each of them');
      assert.deepEqual(under(byPage), under(componentPage(said, {})), 'and as the build does');
      const n = await ev(`(window.CC_DATA || CC_DATA_OF()).components.length`);
      assert.ok(n > 0, 'components to compare');
    });
    await t.test('"when should I not use X?" asks for X\'s guidance, never which components nothing uses', async () => {
      const name = await ev(`(window.CC_DATA || CC_DATA_OF()).components[0].name`);
      const res = await ask([[`when should I not use ${name}?`, { not: /aren’t used by any product/ }]]);
      assert.deepEqual(held(res), []);
    });

    await t.test('a question typed in the search: its button or Enter asks it, answered in the same panel', async () => {
      const typed = await ev(`(async () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
        const q = document.querySelector('#cc-search input'); q.value = 'How many components do we have?'; q.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 120));
        const send = document.querySelector('.cc-fd-send');
        return { open: document.documentElement.classList.contains('cc-findering'), title: document.querySelector('.cc-finder h2').textContent, send: send.getAttribute('aria-label'), shown: getComputedStyle(send).display !== 'none' };
      })()`);
      assert.deepEqual(typed, { open: true, title: 'Search or ask', send: 'Ask Design system', shown: true }, 'the button says whom it asks');
      await ev(`document.querySelector('#cc-search input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
      assert.ok(await waitForTrue(send, sessionId, `!!document.querySelector('.cc-finder .cc-ask-a .cc-ask-lead')`, { attempts: 100 }), 'answered in the panel');
      const panel = await ev(`(() => { const p = document.querySelector('.cc-finder'); return { asked: document.querySelector('#cc-search input').value, lead: p.querySelector('.cc-ask-a .cc-ask-lead').textContent, when: (p.querySelector('.cc-ask-a .cc-ask-when') || {}).textContent || '', send: getComputedStyle(p.querySelector('.cc-fd-send')).display, side: !!document.querySelector('.cc-ask.is-open'), all: p.textContent }; })()`);
      assert.equal(panel.asked, 'How many components do we have?', 'the field goes on saying what is answered');
      assert.equal(panel.send, 'none', 'and is not sent twice');
      assert.equal(panel.side, false, 'no second panel');
      assert.match(panel.lead, /\b3 components\b/, 'the answer, from the page\'s own data');
      assert.match(panel.when, /^Latest check: /, 'a data answer says when the data was read');
      assert.match(panel.all, /Nothing you ask leaves your computer/);
      assert.equal(await ev(`!!document.querySelector('.cc-finder [class*="mic"], .cc-finder [aria-label*="icrophone"]')`), false, 'no microphone');
    });

    // The dim line under a data answer is still read: 4.5:1 against the panel, in both of the page's schemes.

    await t.test('the engine\'s own questions, answered the same for any system', async () => {
      const res = await ask(engineQuestions(A));
      assert.deepEqual(held(res), []);
      // Every answer's title stays short: 25 words at most.
      assert.deepEqual(res.filter((x) => x.words > 25).map((x) => `${x.q} (${x.words} words)`), []);
    });

    await t.test('questions made from the system\'s own data', async () => {
      assert.deepEqual(held(await ask(dataQuestions(await ev('window.CC_DATA')))), []);
    });

    // A larger system: the same page, Ask reading the Fjord fixture's data instead (it reads the data when first asked).
    await load();
    await ev(`(() => { window.CC_DATA = ${asCode(FJORD)}; })()`);
    await t.test('a larger system\'s data: which component for a job, its props, its tokens, its products and its history', async () => {
      const res = await ask([...fjordQuestions(FJORD), ...dataQuestions(FJORD)]);
      assert.deepEqual(held(res), []);
      assert.deepEqual(res.filter((x) => x.words > 25).map((x) => `${x.q} (${x.words} words)`), []);
    });

    // Rules every answer keeps, whatever the question. The questions are ones nobody prepared Ask for (new-questions.mjs).
    const answers = async (qs) => ev(`(async (qs) => { await CC_ASK._ready(); return qs.map((q) => { CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q);
      const offered = [...d.querySelectorAll('.cc-ask-mean [data-ask]')].map((x) => x.dataset.ask); d.querySelectorAll('.cc-ask-mean').forEach((x) => x.remove());   // what it offers is not its answer
      const lead = d.querySelector('.cc-ask-lead'), own = lead && lead.cloneNode(true); if (own) own.querySelectorAll('code, .cc-ask-fact, .cc-ask-pill, [data-ask-go]').forEach((x) => x.replaceWith('·'));
      return { q, offered, text: d.textContent, lead: lead ? lead.textContent.trim() : '', own: own ? own.textContent.trim() : '', none: !!d.querySelector('.cc-ask-none, .cc-ask-near'),
        names: [...d.querySelectorAll('[data-ask-go]')].map((x) => x.getAttribute('data-ask-go')) }; }); })(${asCode(qs)})`);
    const banks = Object.entries(newQuestions(FJORD)), told = [];
    await t.test('questions nobody prepared it for: right, or an honest "I don\'t know", never a wrong answer', async () => {
      const wrong = [], unknown = [];
      for (const [, bank] of banks) {
        const res = await answers(bank.map(([q]) => q)); told.push(...res);
        for (const [i, a] of res.entries()) {
          const right = bank[i][1];
          if (right === NONE ? !a.none : !a.none && !right.test(a.text)) wrong.push(`${a.q} → ${a.text.slice(0, 160)}`);
          else if (right !== NONE && a.none) unknown.push(a.q);
        }
      }
      assert.deepEqual(wrong, []);
      assert.ok(unknown.length / told.length <= 0.05, `${unknown.length} of ${told.length} it could have known: ${unknown.join(' | ')}`);
    });

    // In doubt it offers up to three questions, each a click away: every one of them has an answer, in the language asked.
    await t.test('"Did you mean": at most three questions, and each one it offers is answered', async () => {
      const offers = told.filter((a) => a.offered.length); assert.ok(offers.length > 0, 'some question is in doubt');
      assert.deepEqual(offers.filter((a) => a.offered.length > 3 || new Set(a.offered).size !== a.offered.length).map((a) => a.q), []);
      const list = [...new Set(offers.flatMap((a) => a.offered))];
      assert.deepEqual((await answers(list)).filter((a) => a.none).map((a) => `${a.q} → ${a.text.slice(0, 120)}`), []);
      const [pt] = await answers(['Quais são as novidades do botão de ação lá do sistema?']);
      assert.ok(pt.offered.every((x) => !/^(What|Which|When|Who|How|Does|Is|Where)\b/.test(x)), 'offered in Portuguese: ' + pt.offered.join(' | '));
    });

    // "Which one do I use?" and "may I?" read more than one way: the answer stands, and other readings are one click away beside it.
    // What is asked of the engine, or is off the subject, gets no component put forward.
    await t.test('beside an answer that chooses, the next nearest are offered, and never the one already told', async () => {
      const res = await answers(['which component do I use to confirm deleting something?', 'Que componente uso para confirmar antes de eliminar?', 'how do I update the engine?', 'what is the best pizza in town']);
      assert.ok(res.slice(0, 2).some((a) => a.offered.length > 0), 'a choice offers others: ' + res.map((a) => a.offered.join(' | ')).join(' / '));
      for (const a of res.slice(0, 2)) assert.ok(!a.none && !a.offered.some((x) => new RegExp('^(When should I use|Quando devo usar o) ' + a.names[0] + '\\?$').test(x)), a.names[0] + ' again: ' + a.offered.join(' | '));
      assert.deepEqual(res.slice(2).flatMap((a) => a.offered).filter((x) => FJORD.components.some((c) => x.includes(c.name))), []);
    });

    // In Portuguese the title is Portuguese: a line the team wrote in English stands under it, marked as English
    await t.test('a Portuguese answer never opens with an English sentence', async () => {
      const leads = await ev(`(async (qs) => { await CC_ASK._ready(); return qs.map((q) => { CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q); const l = d.querySelector('.cc-ask-lead'), r = d.querySelector('.cc-ask-rule'); return { lead: l ? l.textContent : '', langs: r ? [...r.querySelectorAll('.cc-ask-fact')].map((x) => x.closest('[lang]')?.lang || '') : null }; }); })(['para que serve o dialogBox?', 'devo usar o snackbar para confirmar?', 'quando não devo usar o dialogBox?', 'Que componente uso para confirmar antes de eliminar?'])`);
      for (const [i, a] of leads.entries()) assert.ok(a.lead && !/\b(the|with|when|use it|do not|from)\b/i.test(a.lead), 'question ' + (i + 1) + ' => ' + a.lead);
      assert.ok(leads.some((a) => a.langs), 'a rule is shown apart: ' + JSON.stringify(leads));
      assert.equal(leads[2].langs, null, 'what Ask says itself is never shown as the team\'s words');
      for (const a of leads) if (a.langs) assert.ok(a.langs.every((x) => x === 'en'), JSON.stringify(a));
    });

    await t.test('in Portuguese, an answer that quotes English guidance says so, and the props table is Portuguese', async () => {
      const [pick, props] = await ev(`(async (qs) => { await CC_ASK._ready(); return qs.map((q) => { CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q); return { when: d.querySelector('.cc-ask-when')?.textContent || '', dd: [...d.querySelectorAll('dd')].map((x) => x.textContent).join(' | ') }; }); })(['o que é o spinner?', 'que props tem o dataGrid?'])`);
      assert.match(pick.when, /inglês/);
      assert.ok(props.dd && !/\b(default|one of)\b/.test(props.dd), props.dd);
    });

    // An answer of the wrong sort is refused, whatever picked it: "when" is told a day, and "which" is never told yes or no.
    await t.test('the answer is of the sort the question asks for, or it says it does not know', () => {
      const known = told.filter((a) => !a.none), day = /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|20\d\d-\d\d|no (recorded|change)|not recorded/i;
      assert.deepEqual(known.filter((a) => /^when (did|was|were)\b|since when/i.test(a.q) && !day.test(a.text)).map((a) => `${a.q} → ${a.lead}`), []);
      assert.deepEqual(known.filter((a) => /^(which|who|when|where)\b/i.test(a.q) && /^(yes|no)[.,](\s|$)/i.test(a.lead) && !/here is what/i.test(a.lead)).map((a) => `${a.q} → ${a.lead}`), []);
    });

    await t.test('every component, token and value an answer names is one the system has', () => {
      const comps = new Set(FJORD.components.map((c) => c.name)), vars = new Set(FJORD.allVars.map((v) => v.var));
      const held = JSON.stringify(FJORD).toLowerCase(), made = [];
      for (const a of told) {
        for (const x of a.names) if (!comps.has(x) && !vars.has(x)) made.push(`${a.q}: component ${x}`);
        for (const [x] of a.text.matchAll(/--fj-[a-z-]*[a-z]/g)) if (![...vars].some((v) => x.startsWith(v))) made.push(`${a.q}: token ${x}`);
        for (const [x] of a.text.toLowerCase().matchAll(/#[0-9a-f]{6}/g)) if (!held.includes(x)) made.push(`${a.q}: colour ${x}`);
      }
      assert.ok(told.length > 300, 'the answers of the test before this one are what is read');
      assert.deepEqual(made, []);
    });

    await t.test('asked in Portuguese, answered in Portuguese', async () => {
      const written = JSON.stringify([FJORD.components, FJORD.decisions, FJORD.allVars]);
      const res = (await answers(banks.filter(([k]) => k.startsWith('pt')).flatMap(([, b]) => b.map(([q]) => q))));
      const english = res.filter((a) => !written.includes(a.lead) && /\b(the|is|are|has|with|your|does|not|this|and|of|about|don.t)\b/i.test(a.own));
      assert.deepEqual(english.map((a) => `${a.q} → ${a.lead}`), []);
    });

    // Every plain question a component's own data can answer is asked of every component, and answered about it.
    await t.test('every question made from a component\'s own data has an answer about that component', async () => {
      const made = await ev(`(async () => { await CC_ASK._ready(); return CC_DATA.components.flatMap((c) => CC_ASK._questionsOf(c.name).map((x) => ({ name: c.name, id: x.id, en: x.q, pt: x.pt }))); })()`);
      assert.ok(made.length > FJORD.components.length * 4, `several questions a component (${made.length})`);
      for (const lang of ['en', 'pt']) {
        const res = await answers(made.map((x) => x[lang]));
        const bad = res.filter((a, i) => a.none || (!/^(purpose|when)$/.test(made[i].id) && !a.text.toLowerCase().includes(made[i].name.toLowerCase())));
        assert.deepEqual(bad.map((a) => `${a.q} → ${a.text.slice(0, 140)}`), []);
      }
    });

    // What is offered while a person types: plain questions about the component they name, each asked as it is written.
    await t.test('typing offers up to four questions, each with an answer, asked with one click', async () => {
      const typed = async (text) => ev(`(async () => { await CC_ASK._ready(); if (!document.documentElement.classList.contains('cc-findering')) document.querySelector('.cc-fd-rail').click(); const q = document.querySelector('#cc-search input'); q.value = ${asCode(text)}; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 60));
        const rows = [...document.querySelectorAll('#cc-results .cc-ask-sugg')]; return { offered: rows.map((x) => x.dataset.askText) }; })()`);
      const en = await typed('when should i use actionB'), pt = await typed('quando devo usar o actionB'), none = await typed('zzqx');
      assert.ok(en.offered.length > 0 && en.offered.length <= 4 && en.offered[0].includes('actionButton'), en.offered.join(' | '));
      assert.ok(pt.offered.length > 0 && /^Quando/.test(pt.offered[0]), 'in Portuguese: ' + pt.offered.join(' | '));
      assert.deepEqual(none.offered, [], 'nothing is offered for a name the system does not have');
      assert.deepEqual((await answers([...en.offered, ...pt.offered])).filter((a) => a.none).map((a) => a.q), []);
      const asked = await ev(`(async () => { const q = document.querySelector('#cc-search input'); q.value = 'when should i use actionB'; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 60));
        const b = document.querySelector('#cc-results .cc-ask-sugg'), t = b.dataset.askText; b.click(); for (let i = 0; i < 60 && !document.querySelector('.cc-finder .cc-ask-a .cc-ask-lead'); i++) await new Promise((r) => setTimeout(r, 50));
        const said = document.querySelector('#cc-search input').value; document.querySelector('.cc-finder-x').click(); return { t, said }; })()`);
      assert.equal(asked.said, asked.t, 'the question it wrote is the one asked, and the field says it');
    });

    // The guidance of no one component (writing, loading, colours), told with the page it stands on.
    await t.test('a rule written on no component\'s page is told, with where it stands', async () => {
      const [a, b] = await answers(['how should an invoice number be separated in tables', 'which rule covers lighthouse opening hours']);
      assert.ok(!a.none && /thin space/.test(a.text) && /Writing/.test(a.text), a.text.slice(0, 240));
      assert.ok(b.none, 'a rule nobody wrote is not made up: ' + b.text.slice(0, 200));
    });

    // One question said in other words, in another order, with a slip or in Portuguese has one answer.
    await t.test('the same question said another way names the same facts', async () => {
      const SAME = [
        ['which components use actionButton', 'What components contain actionButton?', 'which components are built with the action button', 'which componets use actionButton', 'Que componentes usam o actionButton?'],
        ['which products use toggleSwitch', 'Which apps have the toggle switch?', 'which product uses toggleSwitch', 'Que produtos usam o toggleSwitch?'],
        ['what tones does snackbar have', 'snackbar: which tone options are there?', 'which tones can a snackbar have', 'Que tons tem o snackbar?'],
        ['which token is 24px', 'what token has the value 24px?', 'is there a token for 24px', 'Que token tem 24px?'],
        ['which components fail focus', 'what components have no focus state', 'Que componentes falham no foco?'],
        ['what do I use to upload a file', 'which component lets people attach a document', 'I need to let people upload files', 'Que componente uso para carregar um ficheiro?'],
      ];
      // The components (the first one alone where a job is asked: the others are alternatives), products and values it names.
      const facts = (a, first) => JSON.stringify([first ? a.names.slice(0, 1) : [...new Set(a.names)].sort(), [...FJORD.productList.map((p) => p.name), 'info', 'success', 'error', '24px'].filter((x) => a.text.includes(x))]);
      const apart = [];
      for (const [i, group] of SAME.entries()) {
        const res = await answers(group), want = facts(res[0], i === 5);
        for (const a of res) if (a.none || facts(a, i === 5) !== want) apart.push(`${a.q} → ${a.text.slice(0, 140)} (${facts(a, i === 5)}, not ${want})`);
      }
      assert.deepEqual(apart, []);
    });

    await t.test('what is not about the system or the engine gets "I don\'t know", in both languages', async () => {
      const res = await answers(['what time is it in Tokyo', 'recommend me a film', 'who wrote Hamlet', 'how do I fix my car', 'what is the best pizza in town', 'how much is a bitcoin worth', 'which constructor do I call for a holiday',
        'Que horas são em Tóquio?', 'Recomenda-me um filme', 'Quem escreveu Os Lusíadas?', 'Como arranjo o meu carro?', 'Quanto vale uma bitcoin?']);
      assert.deepEqual(res.filter((a) => !a.none).map((a) => `${a.q} → ${a.text.slice(0, 160)}`), []);
    });

    // A component being retired was called safe to use, and "which are deprecated" said none (23 December 2026).
    await t.test('a component being retired: said so, with what replaces it when that is known, and never called safe', async () => {
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(withRetired(FJORD))}; })()`);
      assert.deepEqual(held(await ask(retiredQuestions())), []);
      // As the panel shows them: it keeps only what is marked as part of the answer, and the names went without their
      // heading, or were left out.
      for (const q of ['Is spinner deprecated?', 'Where is spinner used?', 'Which components are built from actionButton?']) {
        const shown = await ev(`(async () => { CC_ASK._reset(); CC_ASK.ask(${asCode(q)});
          for (let i = 0; i < 100 && !document.querySelector('.cc-finder .cc-ask-a:last-child .cc-ask-lead'); i++) await new Promise((r) => setTimeout(r, 50));
          const a = [...document.querySelectorAll('.cc-finder .cc-ask-a')].pop();
          return { heads: [...a.querySelectorAll('h4')].map((h) => h.textContent), text: a.textContent }; })()`);
        assert.deepEqual(shown.heads, ['Components built from it'], q);
        assert.match(shown.text, /dataGrid/, q);
      }
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(FJORD)}; })()`);
    });

    // The panel keeps only what is marked as part of the answer: the count stood alone, its names left out.
    await t.test('"what is X built from" in the box names each one, and says why when the list may be short', async () => {
      const grid = FJORD.components.find((x) => x.name === 'dataGrid');
      const shown = async (more) => ev(`(async () => { Object.assign(CC_DATA.components.find((x) => x.name === 'dataGrid'), ${asCode(more)});
        await CC_ASK._ready(); CC_ASK._reset(); CC_ASK.ask('What is dataGrid built from?');
        for (let i = 0; i < 100 && !document.querySelector('.cc-finder .cc-ask-a:last-child .cc-ask-lead'); i++) await new Promise((r) => setTimeout(r, 50));
        const a = [...document.querySelectorAll('.cc-finder .cc-ask-a')].pop();
        return { names: [...a.querySelectorAll('.cc-ask-pills > *')].map((x) => x.textContent), text: a.textContent }; })()`);
      const whole = await shown({}), part = await shown({ usesUnread: 'its template was not found' }), none = await shown({ uses: [], usesUnread: 'its template was not found' });
      assert.deepEqual(whole.names, grid.uses.map((u) => u.name ?? u));
      assert.ok(!/There may be more/.test(whole.text));
      assert.deepEqual(part.names, whole.names); assert.match(part.text, /There may be more: its template was not found\./);
      assert.match(none.text, /what it is built from is not known\.Why: its template was not found\./);
      // Asked as a yes or no: never a no where its code could not be read whole.
      const said = async (q, more) => ev(`(async () => { Object.assign(CC_DATA.components.find((x) => x.name === 'dataGrid'), ${asCode(more)});
        await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(${asCode(q)}); return d.textContent; })()`);
      const other = FJORD.components.find((x) => x.name !== 'dataGrid' && !grid.uses.includes(x.name) && /^[a-z]+[A-Z]/.test(x.name)).name;
      for (const q of ['Does dataGrid use any other components?', `Does dataGrid contain ${other}?`]) {
        const unread = await said(q, { uses: [], usesUnread: 'its template was not found' }), read = await said(q, { uses: [], usesUnread: null });
        assert.match(unread, /not known.*its template was not found/, q); assert.ok(!/^\s*No\b/.test(unread), `${q} → ${unread}`);
        assert.match(read, /^\s*No\. /, `${q} → ${read}`);
      }
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(FJORD)}; })()`);
    });

    // "How do I use X?" asked in the box: where to use it and where not stay under the title, as the box shows them, never
    // the title alone (16 December 2026: the display kept only the title).
    await t.test('"how do I use X" in the box says where to use it and where not, not the title alone', async () => {
      const c = FJORD.components.find((x) => (x.intentLayer?.whenToUse ?? []).length && (x.intentLayer?.whenNotToUse ?? []).length);
      assert.ok(c, 'a component with both written');
      const shown = await ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); CC_ASK.ask(${asCode('how to use ' + c.name)});
        for (let i = 0; i < 100 && !document.querySelector('.cc-finder .cc-ask-a:last-child .cc-ask-lead'); i++) await new Promise((r) => setTimeout(r, 50));
        const a = [...document.querySelectorAll('.cc-finder .cc-ask-a')].pop();
        const r = { heads: [...a.querySelectorAll('h4')].map((h) => h.textContent), items: a.querySelectorAll('li').length, text: a.innerText };
        document.querySelector('.cc-finder-x').click(); return r; })()`);
      assert.ok(shown.heads.includes('Use it for') && shown.heads.includes('Not for'), 'its headings: ' + shown.heads.join(', '));
      assert.ok(shown.text.includes(c.intentLayer.whenToUse[0].slice(0, 30)), 'its first use, as written: ' + shown.text.slice(0, 300));
      assert.ok(shown.items >= 2, 'its lines kept');
    });

    // A component whose page is only drafts: nothing approved is said, and no draft is shown as guidance; nor an import line as its use.
    await t.test('a component whose guidance is all drafts: no approved guidance, its drafts not shown, no import as an example', async () => {
      const c = { name: 'draftedButton' };
      const drafts = [{ where: 'Purpose', text: 'The one main action of a view.' }, { where: 'When to use', text: 'Use it for the main action of a dialog.' }, { where: 'When not to use', text: 'Do not use it for a second action.' }];
      await load();
      await ev(`(() => { const d = ${asCode(FJORD)}; const k = JSON.parse(JSON.stringify(d.components.find((x) => x.name === 'dangerButton'))); k.name = ${asCode(c.name)}; k.intentLayer = { source: 'the intent layer', purpose: '', whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [] }; delete k.description; d.components.push(k); d.intentLayer = { ...(d.intentLayer || {}), pages: [{ name: ${asCode(c.name)}, component: ${asCode(c.name)}, drafts: ${asCode(drafts)} }] }; window.CC_DATA = d; })()`);
      const html = await ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); return CC_ASK._answer(${asCode('how to use ' + c.name)}); })()`);
      assert.ok(/no approved guidance/.test(html) && /3 drafted lines waiting/.test(html), 'said as not approved: ' + html.slice(0, 300));
      assert.ok(!html.includes('The one main action of a view.') && !html.includes('Use it for the main action of a dialog.'), 'no draft shown: ' + html.slice(0, 300));
      const code = await ev(`(async () => { const k = JSON.parse(JSON.stringify(CC_DATA.components.find((x) => x.name === ${asCode(c.name)}))); k.name = 'importedButton'; k.intentLayer = { source: 'the intent layer', purpose: 'Approved purpose.', whenToUse: ['Use it for this.'], whenNotToUse: [], mistakes: [], limitations: [], rules: [] }; k.code = "@import '@x/theme.css';"; CC_DATA.components.push(k); CC_ASK._reset(); return CC_ASK._answer('how to use importedButton'); })()`);
      assert.ok(!/Write it like this|@import/.test(code), 'an import line is not shown as how to use it: ' + code.slice(0, 300));
      await load();
      await ev(`(() => { window.CC_DATA = ${asCode(FJORD)}; })()`);
    });

    // "The most used button", even typed "mos": ranked among the buttons (16 December 2026: it was "I don't know this one").
    await t.test('"what is the mos used button" ranks the buttons, a slip of one letter forgiven', async () => {
      const html = await ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); return CC_ASK._answer('what is the mos used button'); })()`);
      assert.ok(/actionButton/.test(html) && /most used button/.test(html), 'actionButton, as the most used button: ' + html.slice(0, 300));
      assert.ok(!/won.t guess/.test(html), 'answered');
    });

    // The back button says where it goes in a few words, never the heading's menus or tabs run together.

    // With the checks' counts in the data, every feature that fired is ranked; without them, the four it can count itself.
    await t.test('the checks that fire most: every feature from the counts the data gives, else the four Ask counts itself', async () => {
      const chart = async () => ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer('Which checks fire the most?'); return { heads: [...d.querySelectorAll('.cc-ask-chart > li strong')].map((h) => h.textContent), bars: d.querySelectorAll('.cc-health-bar').length, counts: d.querySelectorAll('.cc-count').length }; })()`);
      const ranked = await chart();
      const features = new Set(FJORD.checkFires.map((x) => x.feature));
      assert.equal(ranked.heads.length, features.size, `a row for each feature that fired, its check that fired most: ${ranked.heads.join(', ')}`);
      assert.ok(ranked.bars === features.size && ranked.counts === features.size, 'drawn with the page\'s own bars and counts');
      await load();
      await ev(`(() => { const d = ${asCode(FJORD)}; delete d.checkFires; window.CC_DATA = d; })()`);
      const fallback = await chart();
      assert.ok(fallback.heads.length > 0 && fallback.heads.length <= 4, `the four features it counts, those that fired: ${fallback.heads.join(', ')}`);
    });

    // The answers the owner checked by hand on 15 December 2026, held: the most complex component counted from what it
    // has (never "0 props"), a number asked for given exactly ("three" never read as "there"), the components counted as
    // the menu counts them (a part is its component's), and a follow-up that keeps the subject of the question before it.
    await t.test('the most complex, a number asked for, the menu\'s count and a follow-up', async () => {
      await load();   // this system's page again: a test before may have put another system's data in it
      const got = await ev(`(async () => {
        await CC_ASK._ready(); CC_ASK._reset();
        const a = (q) => { const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q); return d; };
        const cx = a('What is the most complex component in the system?');
        const three = a('Three most used tokens');
        const many = a('How many components does the system have?');
        a('How many deterministic checks does the engine have?'); const follow = a('Which ones are used the most?');
        return {
          cx: (cx.querySelector('.cc-ask-lead') || {}).textContent || '',
          threeRows: three.querySelectorAll('.cc-ask-chart > li').length, threeRead: (three.querySelector('.cc-ask-read') || {}).textContent || '',
          many: (many.querySelector('.cc-ask-lead') || {}).textContent || '', shown: (window.CC_SHOWN_COMPONENTS || []).length,
          follow: follow.textContent,
        };
      })()`);
      assert.match(got.cx, /is the most complex component: |^None stands out/, `the most complex component is named, from what the data holds: ${got.cx}`);
      assert.doesNotMatch(got.cx, /\b0 (props|components|tokens)\b/, 'only what it has is counted out');
      assert.ok(got.threeRows === 3 || got.threeRows === 0, `three rows when three are asked for (${got.threeRows})`);
      assert.doesNotMatch(got.threeRead, /there/, '"three" is a number, never a typo');
      assert.ok(got.shown > 0 && got.many.includes(' ' + got.shown + ' components'), `the menu's count: ${got.many} (${got.shown})`);
      assert.match(got.follow, /from your last question/, 'the follow-up keeps the checks as its subject');
      assert.doesNotMatch(got.follow, /most used component/, 'never the components instead');
    });

    // Guidance a team writes in the component's own contract, with no page in the intent layer, and options only Figma has.
    await load();
    await ev(`(() => { window.CC_DATA = ${asCode(CONTRACTED)}; })()`);
    await t.test('what the kinds of question miss, the search over every fact finds, and says it is not certain', async () => {
      const got = JSON.parse(await ev(`(async () => { await CC_ASK._ready();
        const strip = (h) => { const d = document.createElement('div'); d.innerHTML = h; return { text: d.textContent.replace(/\\s+/g, ' '), list: !!d.querySelector('.cc-ask-short'), items: d.querySelectorAll('.cc-ask-short ~ ul li, .cc-ask-short ~ dl dt').length, agent: !!d.querySelector('[data-ask-agent], .cc-ask-handoff, .cc-ask-agent, button') }; };
        const ask = (q) => { CC_ASK._reset(); return strip(CC_ASK._answer(q)); };
        return JSON.stringify({ near: CC_ASK._find('moorings of a harbour', []).slice(0, 1).map((h) => h.f.comp), own: CC_ASK._find('whole page', ['pebbleTile']).slice(0, 1).map((h) => h.f.comp),
          drafts: CC_ASK._facts().list.filter((f) => /unreviewed/i.test(f.text)).length, release: ask('what came in version 4.2.0?'), off: ask('who won the football last night?') }); })()`));
      assert.deepEqual(got.near, ['pebbleTile'], 'found by its words, no component named');
      assert.deepEqual(got.own, ['pebbleTile'], 'the facts of the component named come first');
      assert.equal(got.drafts, 0, 'a draft is never among the facts');
      assert.match(got.release.text, /4\.2\.0/); assert.match(got.release.text, /Quieter border/);
      assert.ok(!got.off.list && !/pebbleTile|reedTile/.test(got.off.text), 'nothing near enough is offered for what is not about the system');
    });
    await t.test('a list of the nearest facts holds two to four, each once', async () => {
      const got = JSON.parse(await ev(`(async () => { await CC_ASK._ready(); const out = [];
        for (const q of ['can pebbleTile hold a lighthouse keeper?', 'is pebbleTile fine for a whole page?', 'posso usar o pebbleTile numa página inteira?', 'may I moor two boats in pebbleTile?']) { CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q); if (d.querySelector('.cc-ask-short')) out.push([q, [...d.querySelectorAll('.cc-ask-short ~ ul li')].map((x) => x.textContent.trim())]); }
        return JSON.stringify(out); })()`));
      for (const [q, rows] of got) if (rows.length) { assert.ok(rows.length <= 4, `${q}: ${rows.length}`); assert.equal(new Set(rows).size, rows.length, q); }
    });
    await t.test('guidance written in the contract is told as the intent layer\'s is, and a draft in it never is', async () => {
      const [use, not, draft, last, choose, off, hide, version, cross] = await answers(['when should I use pebbleTile?', 'can I use pebbleTile for a whole page?', 'when should I use reedTile?', 'last change to pebbleTile',
        'which component do I use to group one harbour\'s moorings?', 'how do I reset the password of my work email?', 'how do I hide the caption on pebbleTile?', 'what is the latest version of the system?', 'how do i get rid of the X in the corner of pebbleTile']);
      assert.match(use.text, /group the moorings of one harbour/); assert.equal(use.none, false);
      assert.match(not.text, /whole page/);
      assert.ok(!/unreviewed/.test(draft.text), 'a draft is never told: ' + draft.text);
      assert.match(last.text, /Quieter border/); assert.ok(![use, not, draft, last, choose, hide, version].some((a) => /undefined|\[object/.test(a.text)));
      assert.match(choose.text, /pebbleTile/);
      assert.ok(!/pebbleTile/.test(off.text) && (off.none || !off.names.length), 'off the subject: ' + off.text);
      assert.match(hide.text, /Show Caption/); assert.match(cross.text, /Show Close Button/); assert.match(version.text, /4\.2\.0/);
    });
    await t.test('what changed last is counted from every source Activity counts, and the source of the newest is named', async () => {
      // One tile per newest source, each with an older commit in the code.
      const old = (more = {}) => ({ changelog: [{ sha: 'aa1', subject: 'Older commit', date: '2026-10-01T09:00:00Z', by: 'developer.two', release: 'v4.0.0' }], ...more });
      const EVERY = { ...CONTRACTED, releaseLog: undefined, components: [tile('inkTile', undefined, old({ figmaLog: [{ sha: 'bb2', date: '2026-11-05T09:00:00Z', changed: ['fill #111 → #222'], editors: ['designer.two'] }] })), tile('pactTile', undefined, old()), tile('pageTile', undefined, old()), tile('choiceTile', undefined, old()), tile('codeTile', undefined, old())],
        contractChanges: [{ at: '2026-11-06T09:00:00Z', by: 'QA Lead', changes: [{ name: 'pactTile', kind: 'component', change: 'changed', items: [{ what: 'prop size', change: 'removed' }] }] }],
        intentChanges: [{ at: '2026-11-07T09:00:00Z', says: 'Clearer words', by: 'writer.two', components: ['pageTile'], pages: ['Page Tile'] }],
        decisions: [{ component: 'choiceTile', at: '2026-11-08T09:00:00Z', what: 'No large size', by: 'mira.holt' }],
        valueChanges: [{ at: '2026-11-10T09:00:00Z', source: 'figma', kind: 'tokens', total: 1, items: [{ name: 'text/color', change: 'changed', from: '#111', to: '#000' }] }] };
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(EVERY)}; })()`);
      const [ink, pact, page, choice, code, whole, recent, count, pt] = await answers(['when did inkTile last change?', 'when did pactTile last change?', 'when did pageTile last change?', 'when did choiceTile last change?', 'when did codeTile last change?',
        'who made the last change to the system?', 'what changed recently?', 'how many changes does codeTile have?', 'quem fez a última alteração ao pactTile?']);
      assert.match(ink.text, /in Figma/); assert.match(ink.text, /designer\.two|#111 → #222/);
      assert.match(pact.text, /in the contract/); assert.match(pact.text, /prop size removed/);
      assert.match(page.text, /in the intent layer/); assert.match(choice.text, /as a decision/);
      assert.match(code.text, /in the code/); assert.match(code.text, /Older commit/);
      assert.match(whole.text, /in Figma/); assert.match(whole.text, /text\/color #111 → #000/, 'a token\'s value, before and after');
      assert.match(recent.text, /In Figma: text\/color/); assert.match(recent.text, /No large size/); assert.match(recent.text, /Clearer words/);
      assert.match(count.text, /\b1 recorded change\b(?!s)/, 'one is said in the singular: ' + count.text);
      assert.match(pt.text, /no contrato/, pt.text); assert.ok(![ink, pact, page, choice, code, whole, recent, count, pt].some((a) => /undefined|\[object|NaN/.test(a.text)));
      // The pages a commit wrote and a theme are changes to the system. What a product took is told
      // when asked for by name, and never as the system's last change.
      const MORE = { ...EVERY, releaseLog: [{ commits: [{ sha: 'aa1', date: '2026-10-01T09:00:00Z', subject: 'Older commit', wroteOnly: true, docs: { pages: ['codeTile'], components: ['codeTile'] } }, { sha: 'dd4', date: '2026-11-11T09:00:00Z', subject: 'How to start', by: 'writer.two', wroteOnly: true, docs: { pages: ['setup'], components: [] } }] }],
        valueChanges: [{ at: '2026-11-10T09:00:00Z', source: 'themes', kind: 'theme', name: 'REEF', change: 'added' }, { at: '2026-11-13T09:00:00Z', source: 'products', kind: 'adopted', names: ['Harbour', 'Pier'], from: 'v1.0.0', to: 'v1.1.0' }] };
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(MORE)}; })()`);
      const [paged, last, lately, taken] = await answers(['when did codeTile last change?', 'who made the last change to the system?', 'what changed recently?', 'which products updated last?']);
      assert.match(paged.text, /in the documentation/, paged.text); assert.match(last.text, /in the documentation/, last.text); assert.match(last.text, /How to start/);
      assert.match(lately.text, /In a theme: The REEF theme added/, lately.text); assert.ok(!/Harbour/.test(last.text + lately.text));
      assert.match(taken.text, /Harbour and Pier moved to v1\.1\.0, from v1\.0\.0/, taken.text);
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(CONTRACTED)}; })()`);
    });
    await t.test('a rule that says no is told as a no, and a question that leans on the one before keeps its component', async () => {
      const got = JSON.parse(await ev(`(async () => { await CC_ASK._ready();
        const ask = (q) => { const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q); return { lead: (d.querySelector('.cc-ask-lead') || {}).textContent || '', text: d.textContent.replace(/\\s+/g, ' ') }; };
        CC_ASK._reset(); const no = ask('can pebbleTile be used for a whole page?');
        CC_ASK._reset(); const sibling = ask('can reedTile be used for a whole page?');
        CC_ASK._reset(); ask('when should I use pebbleTile?'); const last = ask('what was its last change?'), other = ask('and reedTile?');
        CC_ASK._reset(); const alone = ask('what was its last change?');
        return JSON.stringify({ no, sibling, last, other, alone }); })()`));
      assert.match(got.no.lead, /^No\b/); assert.match(got.no.text, /whole page/);
      assert.doesNotMatch(got.sibling.lead, /^No\b/, 'another component\'s rule never answers for this one: ' + got.sibling.text);
      assert.match(got.last.text, /Quieter border/, 'the component of the question before');
      assert.ok(!/Quieter border/.test(got.other.text) && /reedTile/.test(got.other.text), 'the same question about the other one: ' + got.other.text);
      assert.match(got.last.text, /from your last question/); assert.doesNotMatch(got.alone.text, /from your last question/, 'with nothing asked before, no component is assumed');
    });
    await t.test('what the documentation lacks is told from the page\'s own data, and a component offered is drawn or left as its name', async () => {
      const got = JSON.parse(await ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset();
        const d = document.createElement('div'); d.innerHTML = CC_ASK._answer('what documentation is missing?');
        const at = document.createElement('span');
        return JSON.stringify({ gaps: d.textContent.replace(/\\s+/g, ' '), unknown: window.CC_PICTURE(at, 'noSuchTile'), empty: at.childNodes.length }); })()`));
      assert.match(got.gaps, /reedTile/, 'one with only a draft still has its lines to write');
      assert.equal(got.unknown, false); assert.equal(got.empty, 0);
    });
    await t.test('nothing approved is written and what was found speaks of something else: it is never told as the answer', async () => {
      const buoy = tile('buoyMark', undefined, { description: 'A marker that floats on the water.', api: { file: 'buoyMark.js', tag: 'buoyMark', props: [{ name: 'tint', type: 'string', required: false, description: 'Paints the marker.' }], events: [], slots: [] } });
      const ruledBuoy = tile('ruledBuoy', { sections: [{ key: 'whenToUse', text: ['Use it to mark a safe channel.'] }] });
      await load(); await ev(`(() => { window.CC_DATA = ${asCode({ ...FJORD, components: [...FJORD.components, buoy, ruledBuoy] })}; })()`);
      const got = JSON.parse(await ev(`(async () => { await CC_ASK._ready(); return JSON.stringify(['how do I anchor a rope to the buoyMark on a windy evening?', 'what is buoyMark for?', 'what does tint do on buoyMark?', 'what is ruledBuoy for?'].map((q) => { CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(q); return { sure: !d.querySelector('.cc-ask-short, .cc-ask-none'), text: d.textContent.replace(/\\s+/g, ' ') }; })); })()`));
      assert.equal(got[0].sure, false, 'not told as the answer: ' + got[0].text);
      const parts = await ev(`(() => { CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer('which components is buoyMark built from?'); return d.textContent; })()`); assert.match(parts, /built from/, parts);
      assert.ok(got[1].sure && /floats on the water/.test(got[1].text), 'what it is for is its description: ' + got[1].text);
      assert.ok(got[2].sure && /Paints the marker/.test(got[2].text), got[2].text);
      assert.ok(got[3].sure && /safe channel/.test(got[3].text), got[3].text);
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(CONTRACTED)}; })()`);
    });
    await t.test('translated words and a page reversed: what the last accessibility check found, tried and did not try', async () => {
      const ask = async (data, q) => { await load(); await ev(`(() => { window.CC_DATA = ${asCode(data)}; })()`); return ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(${asCode(q)}); return d.textContent.replace(/\\s+/g, ' '); })()`); };
      const with_ = (ran, kinds) => ({ ...CONTRACTED, components: CONTRACTED.components.map((c) => ({ ...c, a11y: { ...c.a11y, audited: { at: null, ran }, checked: { issues: c.name === 'pebbleTile' ? kinds.map((kind) => ({ kind, title: 'x', fix: 'x', details: [] })) : [] } } })) });
      const words = await ask(with_(['longtext'], ['longtext']), 'do our components hold up when translated?');
      assert.match(words, /1 component breaks with longer or other words/); assert.match(words, /pebbleTile/); assert.doesNotMatch(words, /reedTile/);
      assert.match(await ask(with_(['longtext'], []), 'do our components hold up when translated?'), /No fault was found with longer words/);
      assert.match(await ask(with_(['longtext', 'reversed'], ['reversed']), 'does it work right-to-left?'), /1 component breaks when the page is reversed/);
      assert.match(await ask(with_(['longtext'], []), 'does it work right-to-left?'), /No component was tried with the page reversed.*rtl: true/, 'not tried is never told as passing');
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(CONTRACTED)}; })()`);
    });
    await t.test('what changed since the check before: new, gone and changed, for all or for one component, or that there is none yet', async () => {
      const row = (component, plain) => ({ component, check: 'Token values', plain });
      const sinceLast = { from: '2026-12-01T09:00:00Z', at: '2026-12-20T09:00:00Z', n: { added: 2, gone: 1, changed: 0 }, added: [row('pebbleTile', 'The border is 2px in the code.'), row('reedTile', 'The gap is 9px in the code.')], gone: [row('pebbleTile', 'The height was 31px in the code.')], changed: [] };
      const ask = async (data, q) => { await load(); await ev(`(() => { window.CC_DATA = ${asCode(data)}; })()`); return ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(${asCode(q)}); return d.textContent.replace(/\\s+/g, ' '); })()`); };
      const all = await ask({ ...CONTRACTED, sinceLast }, 'what changed since the last check?');
      for (const said of ['border is 2px', 'gap is 9px', 'height was 31px']) assert.ok(all.includes(said), `${said}: ${all}`);
      const one = await ask({ ...CONTRACTED, sinceLast }, 'what is new on reedTile since the last audit?'); assert.match(one, /gap is 9px/); assert.doesNotMatch(one, /border is 2px|31px/);
      assert.match(await ask({ ...CONTRACTED, sinceLast }, 'o que mudou desde a última verificação?'), /gap is 9px/);
      assert.doesNotMatch(await ask(CONTRACTED, 'what changed since the last check?'), /undefined|\d+ new/);
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(CONTRACTED)}; })()`);
    });
    await t.test('the team\'s own words, a slot\'s and an event\'s own words, and what an example shows', async () => {
      const box = tile('driftBox', undefined, { description: 'A box that floats over the page.', api: { file: 'driftBox.js', tag: 'driftBox', props: [{ name: 'afloat', type: 'boolean', required: false }], events: ['drifted'], slots: ['keel'], says: { slots: { keel: 'The buttons along the lower edge.' }, events: { drifted: 'Sent once it has stopped moving.' } } },
        storybookDocs: { examples: [{ name: 'WithPaintedHull', args: { afloat: true } }], differs: [] } });
      const SAID = { ...FJORD, components: [...FJORD.components, box], askWords: { driftBox: ['wobbler', 'float pane'] } };
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(SAID)}; })()`);
      const say = async (q) => ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(${asCode(q)}); return d.textContent.replace(/\\s+/g, ' '); })()`);
      assert.match(await say('what props does the wobbler take?'), /afloat/, 'a word the team says is the component');
      assert.match(await say('what props does the float pane take?'), /afloat/, 'and so are two');
      assert.doesNotMatch(await say('what props does the wobblerette take?'), /afloat/, 'never inside a longer word');
      assert.match(await say('where do the buttons along the lower edge of driftBox go?'), /keel/);
      assert.match(await say('what does driftBox send once it has stopped moving?'), /drifted/);
      assert.match(await say('does driftBox have a painted hull?'), /painted hull/i);
    });
    await t.test('a suggestion somebody picked answers the same question next time, in this browser only, and can be undone', async () => {
      await load();
      const got = JSON.parse(await ev(`(async () => {
        await CC_ASK._ready(); const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), key = 'cc-ask-meant:' + location.pathname, typed = 'what do I use to show a list of records', to = 'How many components does the system have?';
        const last = async () => { for (let i = 0; i < 100; i++) { const a = [...document.querySelectorAll('.cc-ask-a')].pop(); if (a && !a.querySelector('.cc-ask-dots')) return a; await wait(50); } };
        localStorage.removeItem(key); CC_ASK.ask(typed); await wait(100); const first = await last();
        first.insertAdjacentHTML('beforeend', '<p class="cc-ask-mean"><button type="button" data-ask="' + to + '">' + to + '</button></p>');
        first.querySelector('.cc-ask-mean:last-child [data-ask]').click(); await wait(100); await last(); const kept = localStorage.getItem(key);
        CC_ASK.ask(typed); await wait(100); const again = await last(), text = again.textContent, undo = again.querySelector('[data-ask-unmean]');
        undo && undo.click(); await wait(100); const undone = await last();
        const out = { first: first.textContent, kept, text, undone: undone.textContent, left: localStorage.getItem(key) }; localStorage.removeItem(key); return JSON.stringify(out); })()`));
      assert.match(got.kept, /show a list of records/);
      assert.match(got.text, /Last time you picked/); assert.match(got.text, /How many components/);
      assert.doesNotMatch(got.undone, /Last time you picked/); assert.equal(got.left, '[]');
    });
    await t.test('a system with no guidance: its props\' own words, its stages and its kinds answer, and none of it is called guidance', async () => {
      const prop = (name, description, more = {}) => ({ name, type: 'boolean', description, required: false, ...more });
      const comp = (name, description, status, props) => tile(name, undefined, { description, status: { status, kind: status === 'Stable' ? 'stable' : 'beta', from: 'the code' }, api: { file: name + '.js', tag: name, props, events: [], slots: [] } });
      const BARE = { ...FJORD, title: 'Skerry', decisions: [], askPages: [], productList: [], releaseLog: [], components: [
        comp('mooringLamp', 'A lamp that marks one mooring.', 'Stable', [prop('dimmed', 'Lowers the light while nobody is near.'), prop('linger', 'Milliseconds the light stays on after the boat has left.', { type: 'number', default: '400' }), prop('bearing', 'The side it hangs on.', { type: 'string', values: ['port', 'starboard'] })]),
        comp('tideLamp', 'A lamp that follows the tide.', 'Experimental', [prop('bearing', 'The side it hangs on.', { type: 'string', values: ['port', 'starboard'] })]),
      ], allVars: [{ figma: 'color/slate-50', var: '--sk-slate-50', collection: 'Theme', type: 'color', values: ['#f1f2f3', '#101112'], modes: ['Light', 'Dark'] }, ...FJORD.allVars] };
      await load(); await ev(`(() => { window.CC_DATA = ${asCode(BARE)}; })()`);
      const say = async (q) => ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(${asCode(q)}); return d.textContent.replace(/\\s+/g, ' '); })()`);
      assert.match(await say('how long does the mooringLamp light stay on after the boat has left?'), /linger[\s\S]*400/);
      const bare = await say('when should I use mooringLamp?'); assert.match(bare, /marks one mooring/); assert.match(bare, /no approved guidance/i);
      const early = await say('which components are experimental?'); assert.match(early, /tideLamp/); assert.doesNotMatch(early, /mooringLamp/);
      const sides = await say('which components can be port or starboard?'); assert.match(sides, /mooringLamp/); assert.match(sides, /tideLamp/);
      const kinds = await say('what kinds of lamp are there?'); assert.match(kinds, /mooringLamp/); assert.match(kinds, /tideLamp/);
      assert.match(await say('what is slate 50 in dark mode?'), /#101112/);
    });
    await load();
    await t.test('the terminal and the MCP server give the page\'s own answer', async () => {
      const q = 'How many components does the system have?';
      const page = await ev(`(async () => { await CC_ASK._ready(); CC_ASK._reset(); const d = document.createElement('div'); d.innerHTML = CC_ASK._answer(${asCode(q)}); return d.querySelector('.cc-ask-lead').textContent.trim(); })()`);
      const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--ask', ...args], { cwd: dir, encoding: 'utf8', timeout: budget(120000), env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
      const said = run(q); assert.equal(said.status, 0, said.stdout + said.stderr);
      assert.ok(said.stdout.replace(/\s+/g, ' ').includes(page), `${said.stdout} holds: ${page}`);
      const off = run('who won the football last night?', '--json'); assert.equal(off.status, 1, off.stdout); assert.equal(JSON.parse(off.stdout).none, true);
      const check = run('--check', '--json'); assert.equal(check.status, 0, check.stdout + check.stderr);
      const own = JSON.parse(check.stdout); assert.ok(own.asked >= 5, check.stdout); assert.equal(own.right + own.missed.length, own.asked);
      assert.deepEqual(own.missed, [], 'the page answers every question made from its own data');
      const mcp = callTool('ask', { question: q }, { dir }); assert.equal(mcp.isError, false); assert.ok(mcp.content[0].text.replace(/\s+/g, ' ').includes(page), mcp.content[0].text);
    });
    assert.deepEqual(errors, [], 'no error on the page');
    close();
  } finally {
    c.kill();
    srv.close();
  }
});

test('the guidance of no one component: approved lines only, with no drafts and no code', () => {
  const page = (over) => ({ kind: 'entry', layer: 'patterns', name: 'Writing', file: 'writing.json', url: 'https://example.com/writing', purpose: ['Keep the product\u2019s words clear and short.'], whenToUse: [], whenNotToUse: [], mistakes: ['Do not use title case for labels.'], limitations: [], rules: [{ text: 'End every sentence with a full stop.', level: 'should' }], sections: [{ title: 'Numbers', text: '- Separate thousands with a thin space.\n- **Draft:** Never write numbers as words.\n```html\n<b>1 000 000</b>\n```' }], facts: [], ...over });
  const own = page({ layer: 'components', name: 'actionButton', kind: 'component' });
  const got = askPages({ entities: [page(), own, page({ kind: 'token', name: '--fj-gap' })], _source: {} }, { taken: new Set([own]) });
  assert.deepEqual(got.map((p) => p.name), ['Writing'], 'neither a component\u2019s page nor a token');
  const lines = got[0].lines.map((l) => l[2]).join('\n');
  for (const said of ['clear and short', 'title case', 'full stop', 'thin space']) assert.ok(lines.includes(said), said);
  assert.doesNotMatch(lines, /Draft|numbers as words|<b>/);
  assert.deepEqual(askPages(null), []);
});

test('the words that mean the same: plain, lower case, and never twice in one group', () => {
  const { groups } = JSON.parse(read('templates/control-center/ask/same-words.json'));
  assert.ok(groups.length > 40);
  for (const g of groups) {
    assert.ok(g.length > 1, g.join());
    assert.equal(new Set(g).size, g.length, `said twice: ${g.join(', ')}`);
    for (const w of g) assert.match(w, /^[a-z0-9][a-z0-9 -]*$/, w);
  }
});

test('asked in a terminal with no control center built: it says so, and how to build it', async () => {
  const { askPage, format } = await import('../lib/ask.mjs');
  const r = await askPage(tempDir('ask-none-'), 'which button?');
  assert.match(r.why, /--control-center/); assert.match(format(r), /^Not answered/);
});
