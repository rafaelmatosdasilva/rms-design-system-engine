// What breaks in a component the day its words are translated (longer-text.mjs): longer words, one long word, a script
// with taller letters and, where the system supports it, the page reversed. Each fault is drawn in a real browser
// beside the same part built right, and beside what is cut on purpose or there already.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { join, dirname } from 'node:path';
import { writeFileSync, rmSync, cpSync, mkdirSync, symlinkSync, readFileSync, existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { translatable, longerText, unbrokenText, tallerText, WORDS_JS, wordFindings } from '../lib/longer-text.mjs';
import { severityOf, a11yFindingRecord, A11Y_GUIDE, SETTLE_TRANSITIONS } from '../lib/a11y-check.mjs';
import { BEYOND_KIND } from '../lib/wcag21.mjs';
import { affected } from '../lib/control-center-data.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from '../lib/cdp.mjs';
import { budget, tempDir, jsonFrom } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const HAS = CHROME && typeof WebSocket !== 'undefined';
const skip = HAS ? false : 'no Chrome available';

test('a short label grows by much more than a paragraph, and stays one word when it is one', () => {
  const grows = (t) => longerText(t).length / t.length;
  assert.equal(longerText('Save'), 'Savesave');
  const long = 'Your changes are kept on this device until you send them to the rest of the team. '.repeat(3).trim();
  assert.ok(grows('Save changes') > 1.5 && grows(long) < 1.4 && grows(long) > 1.25, `${grows('Save changes')} ${grows(long)}`);
  assert.match(longerText('Email address:'), /^Email address Email.*:$/);
  assert.equal(longerText('  Next  ').trimStart().length, longerText('Next  ').length, 'the space around it is kept');
});

test('one long word has nowhere to break, unless the page breaks its words itself', () => {
  assert.ok(Math.max(...unbrokenText('Save changes').split(' ').map((w) => w.length)) === 24);
  assert.ok(unbrokenText('Save changes').startsWith('Save '));
  assert.match(unbrokenText('Save changes', { soft: true }), /\u00ad/);
  assert.match(tallerText('Save 3 files'), /^[\u0900-\u097f]+ 3 [\u0900-\u097f]+$/);
});

test('a number, a code, an address, a file and initials are never translated', () => {
  for (const t of ['42%', '12:30', '3 kg', 'EUR', 'AB', 'a@b.example', 'https://a.example/x', 'report.pdf', '#1a2b3c', 'user_name', '—', 'X']) assert.equal(translatable(t), false, t);
  for (const t of ['Save', 'Add 3 files', 'OK, go on', 'Größe', 'Terms of use']) assert.equal(translatable(t), true, t);
  for (const t of ['item-12', 'user_1-x', 'h1']) assert.equal(translatable(t), false, t);
  // Texts that reach every part of it: two letters together, then a run that almost fits.
  for (const t of ['ab ' + '0_'.repeat(20000) + 'né!', '0-' + '0_'.repeat(20000) + 'né!', '1'.repeat(40000) + ' words', 'ab@' + '.a'.repeat(20000) + ' x', 'ab' + '@.a'.repeat(15000), 'ab' + '.a'.repeat(20000) + '!']) { const began = performance.now(); translatable(t); assert.ok(performance.now() - began < budget(300), `a long odd text is read at once: ${t.slice(0, 12)} took ${Math.round(performance.now() - began)} ms`); }
});

async function drawIt(body, css, roots, opts = {}) {
  const dir = tempDir('longer-text-'), page = join(dir, 'p.html');
  writeFileSync(page, `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>body{margin:20px;font:16px/1.5 sans-serif;width:900px}${css}</style></head><body>${body}</body></html>`);
  const chrome = await launchChrome(CHROME);
  const { send, close } = await connectCDP(chrome.wsUrl);
  try {
    const { sessionId } = await openPage(send, pathToFileURL(page).href);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 200 });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId).catch(() => {});
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId);
    const before = await ev('document.documentElement.outerHTML');
    const got = await ev(WORDS_JS(roots, { settle: SETTLE_TRANSITIONS, ...opts }));
    assert.equal(await ev('document.documentElement.outerHTML'), before, 'the page is left as it was');
    return { ...got, found: wordFindings(got.faults) };
  } finally { close(); chrome.kill(); rmSync(dir, { recursive: true, force: true }); }
}
const of = (got, sel) => got.found.filter((f) => f.desc.endsWith(` in ${sel}`));
const say = (got) => JSON.stringify(got.found.map((f) => [f.fault, f.desc, f.fix]), null, 1);

// .tight is well under its letters' height: each system draws the taller script in a font of its own, and Windows' is the
// least tall, within the slack of a line as high as its letters.
test('in a real browser: a calendar, words this engine filled in, a count on a bell and a bar the page scrolls under are no faults', { skip, timeout: budget(120000) }, async () => {
  const icon = '<svg class="bell" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/></svg>';
  const got = await drawIt(`
    <div class="week"><span>Mon</span><span>Tue</span><span>Qua</span></div><div class="week"><span>Load</span><span>Save</span></div>
    <div class="day"><p>16 Jan 2024</p></div><div class="day"><p>Sign out now</p></div>
    <div class="cell"><p>OwnerShort 1</p></div><div class="cell"><p>Ownership file</p></div>
    <div class="bell-box">${icon}<b>new</b></div><div class="bell-off">${icon}<b>new</b></div>
    <div class="sheet"><p>Choose the picture to show beside your name on every page of the app</p><div class="foot">${icon}<span>Send</span></div></div>
    <div class="snug">Status now</div><div class="tight">Status now</div>`, `
    .week{display:flex;width:120px}.week span{width:32px;flex:none;overflow:hidden;white-space:nowrap;font-size:12px}
    .day,.cell{width:90px}.day p{margin:0;overflow:hidden;white-space:nowrap}.cell{width:70px}.cell p{margin:0;overflow:hidden;white-space:nowrap}
    .bell-box,.bell-off{position:relative;width:200px;height:30px}.bell-box b{position:absolute;left:16px;top:0;font-size:10px;line-height:12px}.bell-off b{position:absolute;right:140px;top:0;font-size:12px}
    .sheet{height:70px;width:420px;overflow:auto}.foot{position:sticky;bottom:0;display:flex;background:#fff}.foot svg{flex-shrink:0}
    .snug,.tight{overflow:hidden;font-size:20px;width:300px}.snug{line-height:30px}.tight{line-height:16px}`, ['.week', '.day', '.cell', '.bell-box', '.bell-off', '.sheet', '.snug', '.tight']);
  assert.deepEqual(got.faults.filter((f) => /^(?:Mon|Tue|Qua|16 Jan 2024)$/.test(f.text) && f.cond !== 'script'), [], 'short in every language: ' + say(got));
  assert.ok(of(got, '.week').some((f) => /"(?:Load|Save)"/.test(f.desc)), 'a short word that is no day is: ' + say(got));
  assert.ok(of(got, '.day').some((f) => /"Sign out now"/.test(f.desc)), say(got));
  assert.deepEqual(got.faults.filter((f) => f.text === 'OwnerShort 1' && f.cond !== 'script'), [], 'nobody wrote it: ' + say(got));
  assert.ok(of(got, '.cell').some((f) => /"Ownership file"/.test(f.desc)), say(got));
  assert.deepEqual(of(got, '.bell-box'), [], 'a count placed on a bell: ' + say(got));
  assert.ok(of(got, '.bell-off').some((f) => f.fault === 'overlap'), 'one placed beside it and grown over it: ' + say(got));
  assert.deepEqual(of(got, '.sheet'), [], 'the rest is a scroll away: ' + say(got));
  assert.deepEqual(of(got, '.snug'), [], 'room for the taller letters: ' + say(got));
  if (got.tried.includes('script')) assert.equal(of(got, '.tight').length, 1, say(got));
  else assert.match(got.not.script, /no font/);
});

test('in a real browser: words cut, spilt, overlapping and an icon squeezed are each said once, with their condition, variant and patch', { skip, timeout: budget(120000) }, async () => {
  const icon = '<svg class="dot" width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9"/></svg>';
  const got = await drawIt(`
    <div data-dse-case="tone=info"><div class="tag">Ready to go</div></div><div data-dse-case="tone=error"><div class="tag">Not so ready</div></div>
    <div class="btn">Save changes</div>
    <div class="box">Settings</div>
    <div class="row">${icon}<span>Some words beside it that take what they need</span></div>
    <div class="rowok">${icon}<span>Some words beside it that take what they need</span></div>
    <div class="over"><span>Plan name</span><b>Best</b></div>
    <div class="tall">Status now</div>
    <div class="grows">Save changes</div>`, `
    .tag{width:96px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .btn{height:24px;width:110px;overflow:hidden;font-size:14px;line-height:24px}
    .box{width:120px;background:#eee}
    .row,.rowok{display:flex;gap:8px;width:360px}.rowok svg{flex-shrink:0}
    .row span,.rowok span{white-space:normal}.row svg{min-width:0;height:20px;preserveAspectRatio:none}
    .over{position:relative;width:160px;height:24px}.over b{position:absolute;left:100px;top:0}.over span{white-space:nowrap}
    .tall{height:16px;line-height:16px;overflow:hidden;font-size:16px;width:300px}
    .grows{display:inline-block;padding:4px 12px;background:#eee}`, ['.tag', '.btn', '.box', '.row', '.rowok', '.over', '.tall', '.grows']);
  assert.deepEqual(got.tried.slice(0, 2), ['longer', 'word'], JSON.stringify(got.not));
  const tag = of(got, '.tag');
  assert.equal(tag.length, 1, say(got));
  assert.equal(tag[0].fault, 'cut');
  assert.ok(tag[0].conditions.includes('longer words') && tag[0].variants.length === 2, JSON.stringify(tag));
  assert.match(tag[0].fix, /In \.tag, let the words wrap/);
  assert.match(of(got, '.btn').find((f) => f.fault === 'cut')?.fix ?? '', /height|overflow-wrap/, say(got));
  const box = of(got, '.box'); assert.equal(box.length, 1, say(got)); assert.equal(box[0].fault, 'spill'); assert.deepEqual(box[0].conditions.slice(0, 1), ['one long word']);
  assert.match(box[0].fix, /In \.box, write min-width: 120px in place of width: 120px/);
  assert.ok(of(got, '.over').some((f) => f.fault === 'overlap' && /"Best"/.test(f.desc)), say(got));
  assert.equal(of(got, '.rowok').length, 0, say(got));
  assert.equal(of(got, '.grows').length, 0, say(got));
  if (got.tried.includes('script')) assert.ok(of(got, '.tall').some((f) => f.conditions.includes('a taller script') && /min-height: 16px/.test(f.fix)), say(got));
  else assert.match(got.not.script, /no font/);
});

test('in a real browser: what is cut on purpose, scrolls, is not words, or has a direction of its own is left alone, and a fault already there is said once', { skip, timeout: budget(120000) }, async () => {
  const got = await drawIt(`
    <div class="titled" title="Ready to go today">Ready to go today</div>
    <div class="scrolls">Words that run on and on in one line for a while</div>
    <div class="more"><p id="m">Some words that are cut after one line and shown whole by the button under them</p><button aria-expanded="false" aria-controls="m">Show more</button></div>
    <div class="count">1,204</div>
    <div class="sr"><span class="hide">Opens in a new window</span>Go</div>
    <div class="glyph"><i class="material-icons">home</i></div>
    <div class="code"><code>npm install</code></div>
    <div class="already">These words are cut already, whatever they say</div>
    <div class="breaks">Settings</div>`, `
    .titled,.already{width:140px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .scrolls{width:120px;overflow-x:auto;white-space:nowrap}
    .more p{height:24px;overflow:hidden;width:200px;margin:0}
    .count,.glyph,.code{width:50px;overflow:hidden;background:#eee}.material-icons{font-family:"Material Icons"}
    .hide{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}
    .breaks{width:90px;background:#eee;overflow-wrap:anywhere}`, ['.titled', '.scrolls', '.more', '.count', '.sr', '.glyph', '.code', '.already', '.breaks']);
  assert.deepEqual([...new Set(got.found.map((f) => f.desc.match(/ in (\S+)$/)[1]))], ['.already'], say(got));
  assert.equal(got.found.length, 1, say(got));
  assert.deepEqual(got.found[0].conditions, ['its own words']);
});

const TURNS = `
    <div class="field"><svg class="lens" width="16" height="16" viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/></svg><span>Find a plan</span></div>
    <div class="fieldok"><svg class="lens" width="16" height="16" viewBox="0 0 16 16"><circle cx="7" cy="7" r="5"/></svg><span>Find a plan</span></div>
    <div class="next">Next page <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></div>
    <div class="nextok">Next page <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div>
    <div class="css">More <b class="tip"></b></div>
    <div class="letter">More <b>→</b></div>
    <div class="done"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000"><path d="M20 6L9 17l-5-5"/></svg> Done here</div>
    <div class="late"><svg class="icon-clock" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg> Later today</div>
    <div class="film"><button aria-label="Play"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M6 4l14 8-14 8z"/></svg></button> The film</div>
    <div class="down">Open <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000"><path d="M6 9l6 6 6-6"/></svg></div>
    <div class="menu"><svg width="16" height="16" viewBox="0 0 24 24" stroke="#000"><path d="M4 6h16M4 12h16M4 18h16"/></svg> Menu</div>
    <div class="phone" dir="ltr">Call us <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000"><path d="M9 18l6-6-6-6"/></svg></div>
    <div class="words">Whole words</div>`;
const TURNS_CSS = `
    .field,.fieldok{position:relative;width:200px}.field svg{position:absolute;left:8px;top:4px}.field span{padding-inline-start:32px}
    .fieldok svg{position:absolute;inset-inline-start:8px;top:4px}.fieldok span{padding-inline-start:32px}
    [dir=rtl] .nextok svg,[dir=rtl] .done svg,[dir=rtl] .late svg,[dir=rtl] .words{transform:scaleX(-1)}
    .tip{display:inline-block;width:8px;height:8px;border-top:2px solid;border-right:2px solid;transform:rotate(45deg)}`;
const TURN_ROOTS = ['.field', '.fieldok', '.next', '.nextok', '.css', '.letter', '.done', '.late', '.film', '.down', '.menu', '.phone', '.words'];

test('in a real browser: reversed, what stays, what does not turn and what turns and should not are said, and what is right is not', { skip, timeout: budget(120000) }, async () => {
  const got = await drawIt(TURNS, TURNS_CSS, TURN_ROOTS, { rtl: true });
  assert.ok(got.tried.includes('reversed'), JSON.stringify(got.not));
  const turned = got.found.filter((f) => f.kind === 'reversed');
  const by = Object.fromEntries(TURN_ROOTS.map((r) => [r, turned.filter((f) => f.desc.endsWith(` in ${r}`)).map((f) => f.fault)]).filter(([, v]) => v.length));
  assert.deepEqual(by, { '.field': ['stayed'], '.next': ['arrow'], '.css': ['arrow'], '.letter': ['arrow'], '.done': ['turned'], '.late': ['turned'], '.words': ['backwards'] }, say(got));
  assert.match(of(got, '.field')[0].fix, /in \.field svg, write inset-inline-start: 8px in place of left: 8px/i);
  assert.match(of(got, '.late')[0].desc, /a clock drawn mirrored/);
});

test('in a real browser: the page is reversed only where the system says it supports it', { skip, timeout: budget(120000) }, async () => {
  const body = '<div class="next">Next <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000"><path d="M9 18l6-6-6-6"/></svg></div>';
  const no = await drawIt(body, '.next{color:#111}[dir=rtl] .other{color:red}', ['.next']);
  assert.match(no.not.reversed, /does not say it supports it/); assert.ok(!no.found.some((f) => f.kind === 'reversed'));
  const css = await drawIt(body, '[dir="rtl"] .next{padding-right:8px}', ['.next']);
  assert.match(css.rtlBy, /dir="rtl"/); assert.equal(css.found.filter((f) => f.kind === 'reversed').length, 1, say(css));
  const off = await drawIt(body, '[dir="rtl"] .next{padding-right:8px}', ['.next'], { rtl: false });
  assert.match(off.not.reversed, /ds-config\.json/);
});

test('in a real browser: a focus ring the longer words push under a box that hides it is said', { skip, timeout: budget(120000) }, async () => {
  const one = (c) => `<div class="${c}"><button>Keep it</button></div>`;
  const got = await drawIt(one('bar') + one('wide'), '.bar{width:88px;height:60px;overflow:hidden;padding:10px 0 0 10px}.wide{padding:10px;overflow:hidden}button{font:14px sans-serif;max-width:88px;padding:4px;border:1px solid}button:focus{outline:3px solid #00f;outline-offset:2px}', ['.bar', '.wide']);
  assert.ok(of(got, '.bar').some((f) => f.fault === 'ring'), say(got));
  assert.ok(!of(got, '.wide').some((f) => f.fault === 'ring'), say(got));
});

test('in a real browser: a component no selector reaches is read from the box its examples are in, never passed over', { skip, timeout: budget(120000) }, async () => {
  const got = await drawIt(`<section data-dse-component="Plan card"><div class="dse-case" data-dse-case="default"><div class="x-plan">Monthly plan</div></div></section>
    <section data-dse-component="Fee"><div class="dse-case" data-dse-case="default"><div class="fee">Monthly fee</div></div></section>
    <section data-dse-component="DocsPage"><div class="dse-case" data-dse-case="default"><div class="x-plan x-docs">Monthly docs</div></div></section>`,
  '.x-plan,.fee{width:100px;overflow:hidden;white-space:nowrap}', ['.plancard', '.fee'], { names: ['Plan card', 'Fee'] });
  assert.equal(got.found.length, 2, 'a part of the project\'s own pages, no component of the system: ' + say(got));
  assert.equal(of(got, '[data-dse-component="Plan card"] > .dse-case > *').length, 1, say(got));
  assert.equal(of(got, '.fee').length, 1, 'one its selector reaches is said by it: ' + say(got));
});

test('in a real browser: a label inside the box of its own field is not on it, a tip that points is no icon left behind, and variants of one part are one finding', { skip, timeout: budget(120000) }, async () => {
  const got = await drawIt(`
    <div class="field"><label>Name</label><input value="Blue"></div>
    <div class="tipbox"><span class="tip-caret"></span><span>Kept here</span></div>
    <div data-dse-case="size=small"><div class="ab--note ab--note--small ab--size--sm">Time left</div></div><div data-dse-case="size=large"><div class="ab--note ab--note--large ab--size--lg">Time left</div></div>`, `
    .field{position:relative;width:240px;height:56px}.field input{position:absolute;inset:0;box-sizing:border-box;width:100%;height:100%;padding:28px 12px 4px 40px;border:0;background:transparent}.field label{position:absolute;left:12px;top:4px;font-size:12px;line-height:16px;z-index:1}
    .tipbox{position:relative;width:200px;padding-inline-start:20px}.tip-caret{position:absolute;left:0;top:4px;width:8px;height:8px;background:#333}
    .ab--note{width:80px;overflow:hidden;white-space:nowrap}`, ['.field', '.tipbox', '.ab--note'], { rtl: true });
  assert.deepEqual(of(got, '.field').filter((f) => f.kind === 'longtext'), [], 'the value is written under it: ' + say(got));
  assert.deepEqual(of(got, '.tipbox').filter((f) => f.fault === 'stayed'), [], say(got));
  const note = of(got, '.ab--note'); assert.equal(note.length, 1, say(got)); assert.deepEqual(note[0].variants, ['size=small', 'size=large']);
});

test('in a real browser: words scrolled out of sight by a box around their component are on nothing', { skip, timeout: budget(120000) }, async () => {
  const got = await drawIt(`
    <div data-dse-case="default"><div class="dialog"><div class="dialog-body"><div class="photo"><div class="pic"></div><div class="photo-note">You can choose a picture from your own files</div></div></div><div class="dialog-foot"><button class="go" aria-label="Send"><svg width="40" height="40" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle></svg></button></div></div></div>`, `
    .dialog{display:flex;flex-direction:column;width:160px;height:150px;overflow:hidden}.dialog-body{flex:1;min-height:0;overflow:auto}.dialog-foot{flex-shrink:0;padding:10px;background:#fff}.go{border:0;padding:0}.pic{height:50px}.photo-note{font-size:14px;line-height:20px}`, ['.photo', '.go']);
  assert.deepEqual(got.found.filter((f) => f.fault === 'overlap'), [], say(got));
});

test('in a real browser: a box that hides what overflows does not hide a layer placed out of it', { skip, timeout: budget(120000) }, async () => {
  const got = await drawIt(`
    <div data-dse-case="default"><div class="stage"><div class="tour"><div class="tour-row"><span class="back">Skip</span><span class="next">Next</span></div></div></div></div>`, `
    .stage{height:0;overflow:hidden}.tour{position:fixed;left:20px;top:20px;width:400px;height:60px;background:#fff}.tour-row{position:relative;height:20px}.tour-row span{position:absolute;top:0;white-space:nowrap}.back{left:0}.next{left:60px}`, ['.tour']);
  assert.ok(got.found.some((f) => f.fault === 'overlap'), say(got));
  const low = await drawIt(`
    <div style="height:2000px"></div><div data-dse-case="default"><div class="steps"><span class="back">Skip</span><span class="next">Next</span></div></div>`, `
    html,body{height:100%}body{overflow:hidden auto}.steps{position:relative;height:20px}.steps span{position:absolute;top:0;white-space:nowrap}.back{left:0}.next{left:60px}`, ['.steps']);
  assert.ok(low.found.some((f) => f.fault === 'overlap'), 'further down a page as tall as its window: ' + say(low));
});

test('the control center says what it did to the part, to which words, and with which', () => {
  const [f] = wordFindings([{ cond: 'longer', kind: 'cut', how: 'line', part: 'span.tag', text: 'Ready to go', box: 'span.tag', owner: '.tag', variant: 'tone=info', css: [] }, { cond: 'word', kind: 'cut', how: 'line', part: 'span.tag', text: 'Ready to go', box: 'span.tag', owner: '.tag', variant: 'tone=error', css: [] }]);
  const r = a11yFindingRecord(f.kind, f), a = affected({ ...r, fault: f.fault, conditions: f.conditions, variants: f.variants, issue: f.kind, selector: f.desc });
  assert.equal(a.what, 'Words cut off'); assert.equal(a.text, 'Ready to go'); assert.equal(a.element, 'span.tag');
  assert.equal(a.state, 'With longer words and one long word, drawn as tone=info and 1 more');
});

test('each is advice on a row of its own, and its record says what the words were', () => {
  for (const k of ['longtext', 'reversed']) { assert.equal(severityOf(k), 'advisory'); assert.ok(BEYOND_KIND[k]); assert.ok(A11Y_GUIDE[k].fix); }
  const f = wordFindings([{ cond: 'word', kind: 'spill', how: 'width', part: 'span.label', text: 'Log in to go on', box: 'div.card', owner: '.card', variant: 'size=small', css: [] }, { cond: 'own', kind: 'spill', how: 'width', part: 'span.label', text: 'Log in to go on', box: 'div.card', owner: '.card', variant: 'size=small', css: [] }]);
  assert.equal(f.length, 1); assert.match(f[0].desc, / in \.card$/); assert.equal(f[0].desc.split(' in ').length, 2, 'the component is the one thing after " in "');
  const rec = a11yFindingRecord('longtext', f[0]);
  assert.deepEqual([rec.fault, rec.conditions, rec.variants, rec.wcag], ['spill', ['its own words'], ['size=small'], undefined]);
  assert.match(rec.fix, /overflow-wrap/);
});

// The same component in each framework's own system, drawn by the run with the project's own build: a label in a box of
// one width, and an arrow that never turns.
const tools = (name, ...need) => join(ENGINE, 'test', `.${name}-tools`, 'node_modules', ...need);
const ARROW = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000"><path d="M9 18l6-6-6-6"></path></svg>';
const BOX = 'display:block;width:120px;background:#eee;color:#111';
// A small React system written here, with two components, one of them in a class that is not its name.
const REACT = {
  'package.json': JSON.stringify({ name: 'acme-ds', private: true, type: 'module', dependencies: { react: '19', 'react-dom': '19' }, devDependencies: { vite: '8', '@vitejs/plugin-react': '5' } }),
  'vite.config.js': `import react from '@vitejs/plugin-react';\nexport default { plugins: [react()] };\n`,
  'ds-config.json': JSON.stringify({ figma: { modes: [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }], namingConvention: { prefix: '--acme-' } }, paths: { themeCSS: 'src/styles/tokens.css', compPropsSnapshot: 'src/props.json' } }),
  'src/props.json': JSON.stringify(Object.fromEntries(['AcmeNote', 'AcmePlan'].map((n, i) => [n, { nodeId: `1:${i + 1}`, properties: { 'label#1:0': { type: 'TEXT', defaultValue: 'Details' } } }]))),
  'src/styles/tokens.css': ':root{--acme-space-s:8px;--acme-ink:#11181c}\n',
  'src/components/AcmeNote.jsx': `export function AcmeNote({ label = 'Details' }) {\n  return <p className="acme-note">{label}</p>;\n}\nexport default AcmeNote;\n`,
};
const systemOf = (fw, dir) => { if (!fw.system) return cpSync(join(ENGINE, 'test', 'fixtures', fw.fixture), dir, { recursive: true }); for (const [f, text] of Object.entries(fw.system)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); } };
const FRAMEWORKS = [
  { name: 'vue', pkg: 'vite', fixture: 'harbor-ds', file: 'components/HbPlan.vue', component: 'hbPlan', sel: '.hb-plan',
    code: `<script setup lang="ts">\ndefineProps<{ tone?: 'calm' | 'loud' }>();\n</script>\n<template><div class="hb-plan" :data-tone="tone"><span>Settings</span>${ARROW}</div></template>\n<style>.hb-plan{${BOX}}</style>\n` },
  { name: 'react', pkg: 'react', system: REACT, file: 'src/components/AcmePlan.jsx', component: 'AcmePlan', sel: '.acme-plan',
    code: `export function AcmePlan({ tone = 'calm' }) {\n  return <div className="acme-plan" data-tone={tone}><style>{'.acme-plan{${BOX}}'}</style><span>Settings</span>${ARROW}</div>;\n}\nexport default AcmePlan;\n` },
  { name: 'lit', pkg: 'lit', fixture: 'acme-lit', file: 'src/components/acme-plan.js', component: 'acmePlan', sel: '.acmePlan',
    code: `import { LitElement, html, css } from 'lit';\nexport class AcmePlan extends LitElement {\n  static properties = { tone: { type: String } };\n  static styles = css\`.acmePlan{${BOX}}\`;\n  render() { return html\`<div class="acmePlan" data-tone=\${this.tone}><span>Settings</span>${ARROW}</div>\`; }\n}\ncustomElements.define('acme-plan', AcmePlan);\n` },
  { name: 'angular', pkg: '@angular/core', fixture: 'acme-angular', file: 'src/components/acme-plan.component.ts', component: 'acmePlan', sel: '.acmePlan',
    code: `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-plan', standalone: true, styles: ['.acmePlan{${BOX}}'], template: \`<div class="acmePlan" [attr.data-tone]="tone"><span>Settings</span>${ARROW}</div>\` })\nexport class AcmePlanComponent { @Input() tone: 'calm' | 'loud' = 'calm'; }\n` },
];
for (const fw of FRAMEWORKS) {
  test(`${fw.name}: a component drawn by the project's own build is read with longer words and reversed`, { skip: HAS && existsSync(tools(fw.name, fw.pkg)) ? false : `no Chrome, or no ${fw.name} build tools (node test/tools.mjs ${fw.name})`, timeout: budget(400000) }, async () => {
    const dir = tempDir(`longer-${fw.name}-`);
    systemOf(fw, dir);
    writeFileSync(join(dir, fw.file), fw.code);
    symlinkSync(tools(fw.name), join(dir, 'node_modules'), 'dir');
    let cfg = {}; try { cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')); } catch { /* a fixture with no settings */ }
    writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, rtl: true, componentSelectors: { ...cfg.componentSelectors, [fw.component]: fw.sel } }));
    const out = await new Promise((done) => execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--component', fw.component, '--json', '--no-axe', '--no-states'], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26, timeout: budget(380000), env: { ...process.env, CHROME_PATH: CHROME } }, (e, so) => done(String(so))));
    const d = jsonFrom(out, 'the check'), mine = (d.issues ?? []).filter((i) => /^(?:longtext|reversed)$/.test(i.issue));
    assert.ok(d.ran?.includes('longtext') && d.ran.includes('reversed'), `${out.slice(0, 1200)}`);
    assert.deepEqual(mine.map((i) => i.fault).sort(), ['arrow', 'spill'], JSON.stringify(mine, null, 1));
    assert.ok(mine.every((i) => i.component === fw.component && i.beyond && i.fix), JSON.stringify(mine, null, 1));
    assert.match(mine.find((i) => i.fault === 'spill').fix, /min-width: 120px/);
  });
}
// On a run of the whole system each component is looked for by the class its name gives. One that has another class is
// still on the page, in the box its examples are in, and is read there and named.
test('react: on a run of every component, one whose class is not its name is read and named too', { skip: HAS && existsSync(tools('react', 'react')) ? false : 'no Chrome, or no react build tools (node test/tools.mjs react)', timeout: budget(400000) }, async () => {
  const fw = FRAMEWORKS[1], dir = tempDir('longer-whole-');
  systemOf(fw, dir);
  writeFileSync(join(dir, fw.file), fw.code.replaceAll('acme-plan', 'zq-sheet'));
  symlinkSync(tools('react'), join(dir, 'node_modules'), 'dir');
  let cfg = {}; try { cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')); } catch { /* a fixture with no settings */ }
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, rtl: true, componentSelectors: { AcmeNote: '.acme-note' }, paths: { ...cfg.paths, snapshotStructure: 'structure.json' } }));
  writeFileSync(join(dir, 'structure.json'), JSON.stringify({ components: { AcmeNote: {}, AcmePlan: {} } }));
  const out = await new Promise((done) => execFile(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json', '--no-axe', '--no-states'], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 26, timeout: budget(380000), env: { ...process.env, CHROME_PATH: CHROME } }, (e, so) => done(String(so))));
  const d = jsonFrom(out, 'the check'), mine = (d.issues ?? []).filter((i) => /^(?:longtext|reversed)$/.test(i.issue) && /zq-sheet|Settings|svg/.test(i.selector));
  assert.deepEqual([...new Set(mine.map((i) => i.fault))].sort(), ['arrow', 'spill'], `${out.slice(0, 1500)}`);
  assert.ok(mine.every((i) => i.component === 'AcmePlan'), JSON.stringify(mine, null, 1));
});
