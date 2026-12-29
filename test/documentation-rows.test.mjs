// The Documentation page's rows a system with no intent layer can clear: its Do and don't written in Figma, the code or
// the contract; its properties in the engine's own contract; a text style's description.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { guidanceView, tokenDescriptions, staticRole } from '../lib/control-center-data.mjs';
import { contextFrom } from '../lib/prototype-context.mjs';
import { varsFromItems } from '../lib/figma-capture.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { bareEnv, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('Do and don\'t lines are read from Figma, the code and the contract, each under its source', () => {
  const g = guidanceView({
    description: 'A filter.\nDo: keep its label short.\nDo not: put two choices in one.\nWhen not to use: for links.',
    note: 'Do and don\'t\n- Do: one per row\n- Don\'t: nest them',
    authored: { doDont: ['Do: say what it filters', 'Don\'t: hide it'] },
  });
  assert.deepEqual(g.doDont.text, ['Do: keep its label short.', 'Don\'t: put two choices in one.'], 'Do not: reads as Don\'t:');
  assert.equal(g.doDont.from, 'Figma');
  assert.deepEqual(g.doDont.also.map((a) => [a.from, a.text]), [['the code', ['Do: one per row', 'Don\'t: nest them']], ['contract.authored.json', ['Do: say what it filters', 'Don\'t: hide it']]]);
  // A Do: line never runs into the section before it, and the four sections read as before.
  assert.deepEqual(g.sections.find((s) => s.key === 'whenNotToUse').text, ['for links.']);
  assert.deepEqual(guidanceView({ description: 'Limitations: one line only.\nDo: keep it short.' }).sections.find((s) => s.key === 'limitations').text, ['one line only.']);
  // "Do not use it when" and "Don't use it for" stay When not to use; nothing written, no Do and don't.
  assert.equal(guidanceView({ description: 'Do not use it when: a list.' }).doDont, undefined);
  assert.deepEqual(guidanceView({ description: 'Do not use it when: a list.' }).sections[1].text, ['a list.']);
  assert.deepEqual(guidanceView({ authored: { doDont: '- Do: one\n- do not: two' } }).doDont.text, ['Do: one', 'Don\'t: two'], 'a string, one line each');
});

test('a plain element at a component\'s root, with nothing to press, type in or go to, has no role: read from its code', () => {
  assert.deepEqual(staticRole('<span class="badge high"><span class="badge-label">High</span></span>'), { tag: 'span' });
  assert.deepEqual(staticRole('<!-- a card -->\n<div class="card"><button>Go</button></div>'), { tag: 'div' }, 'a container is plain, whatever it holds');
  assert.equal(staticRole('<button class="chip">x</button>'), null, 'a control');
  assert.equal(staticRole('<div class="node" tabindex="0">x</div>'), null, 'a Tab stop');
  assert.equal(staticRole('<div role="status">x</div>'), null, 'a role said');
  assert.equal(staticRole('<span onclick="go()">x</span>'), null, 'a click handler');
  assert.equal(staticRole('<nav class="tabs"></nav>'), null, 'a landmark');
  assert.equal(staticRole(''), null);
});

test('an agent composing a prototype reads the Do: and Don\'t: lines beside the pictures\' captions', () => {
  const cat = { components: { chip: { description: 'A filter.\nDo: one filter per chip.', props: {} } } };
  const intent = { components: { chip: { design: { annotations: [] }, code: {} } } };
  const authored = { components: { chip: { guidance: { doDont: ['Don\'t: a sentence in a chip'] } } } };
  const ctx = contextFrom(cat, intent, null, { authored, examples: { chip: [{ kind: 'do', caption: 'Chips above the list' }] } });
  assert.deepEqual(ctx.components.chip.dos, ['Chips above the list', 'one filter per chip.']);
  assert.deepEqual(ctx.components.chip.donts, ['a sentence in a chip']);
  assert.ok(ctx.components.chip.never.some((n) => n.sentence === 'Don\'t: a sentence in a chip'), 'a Don\'t rules a use out');
});

test('a text style\'s description is kept from the capture and read as its token\'s', async () => {
  const items = [
    { k: 'collection', id: 'c1', v: { id: 'c1', name: 'Sizing', modes: [{ modeId: 'm1', name: 'Default' }], variableIds: ['v1'] } },
    { k: 'var', id: 'v1', v: { id: 'v1', name: 'gap/m', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { m1: 8 }, scopes: ['GAP'], description: 'Space between items.', remote: false } },
    { k: 'text', id: 's1', v: { id: 's1', name: 'body/m', fontSize: 14, fontName: { family: 'Inter', style: 'Regular' }, lineHeight: { unit: 'PIXELS', value: 20 }, letterSpacing: { unit: 'PIXELS', value: 0 }, paragraphSpacing: 0, textCase: 'ORIGINAL', boundVariables: {}, description: 'Body text.' } },
    { k: 'text', id: 's2', v: { id: 's2', name: 'label', fontSize: 11, fontName: { family: 'Inter', style: 'Medium' }, lineHeight: { unit: 'AUTO' }, letterSpacing: { unit: 'PIXELS', value: 0 }, paragraphSpacing: 0, textCase: 'ORIGINAL', boundVariables: {}, description: '' } },
  ];
  const snap = await varsFromItems(items, {});
  assert.deepEqual(snap.textStyleMeta, { 'body/m': { description: 'Body text.', deprecated: false } }, 'a style with no description is left out');
  const said = tokenDescriptions(snap);
  assert.equal(said('text style body/m'), 'Body text.');
  assert.equal(said('text style m'), 'Body text.', 'by its short name too');
  assert.equal(said('text style label'), '');
  assert.equal(said('gap/m'), 'Space between items.');
  assert.equal(tokenDescriptions({ tokenMeta: { 'brand/color': { description: 'Brand.' } } })('brand'), 'Brand.', 'a colour by its name without /color');
  // A team that names its text styles with capitals: the typography snapshot keys them in lower case and the
  // descriptions keep Figma's own, so both sides are matched lower-cased, full name and short name alike.
  const caps = tokenDescriptions({ textStyleMeta: { 'XL/Regular': { description: 'Page titles.' } } });
  assert.equal(caps('text style XL/Regular'), 'Page titles.', 'the name as Figma writes it');
  assert.equal(caps('text style xl/regular'), 'Page titles.', 'the same style as the typography snapshot keys it');
  assert.equal(caps('text style regular'), 'Page titles.', 'by its short name, whatever the case');
});

test('with no intent layer, a component\'s Do and don\'t and its properties in the engine\'s contract are written, never to do', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('doc-rows-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const authored = JSON.parse(readFileSync(join(dir, 'contract.authored.json'), 'utf8'));
  authored.components.button.guidance = { doDont: ['Do: one per form', 'Don\'t: two side by side'] };
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify(authored, null, 2));
  mkdirSync(join(dir, 'contracts'), { recursive: true });
  writeFileSync(join(dir, 'contracts', 'button.contract.json'), JSON.stringify({ id: 'button', props: [{ name: 'variant' }, { name: 'size' }] }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...bareEnv(), NO_COLOR: '1', CI: '1' }, timeout: budget(250000) });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const data = JSON.parse(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/.exec(readPage(file))[1]);
  assert.equal(data.components.find((c) => c.name === 'button').guidance.doDont.from, 'contract.authored.json');
  const c = await launchChrome(chromePath);
  const { send, close } = await connectCDP(c.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'file://' + file + '#c-button');
    assert.ok(await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 400 }));
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    // A component's Documentation area is the Documentation page's own row for it: what is written, by source, and
    // what is still to write are in that row's panel, the page's own.
    const read = (id) => run(`(async () => {
      const tr = document.querySelector('#${id} .pg-knowledge tbody tr[data-il-row]'); if (!tr) return null;
      tr.cells[0].click(); await new Promise((r) => setTimeout(r, 400));
      const m = document.querySelector('#cc-il-panel'), card = (h) => [...m.querySelectorAll('.pg-inspect')].find((x) => x.querySelector('.pg-inspect-head').textContent === h);
      const done = {}, reads = card('What the agents read');
      let src = '';
      if (reads) for (const n of reads.querySelector('.cc-row-detail-body').children) { if (n.matches('p.cc-il-line')) src = n.querySelector('strong').textContent; else if (n.matches('.cc-il-group')) done[n.querySelector('.cc-il-head').textContent] = src; }
      // One decision a card (the owner's, 14 December 2026): every What to do card, together.
      const todo = [...m.querySelectorAll('.pg-inspect')].filter((x) => x.querySelector('.pg-inspect-head').textContent === 'What to do').map((x) => x.textContent).join(' ');
      m.querySelector('[data-panel-close]').click();
      return JSON.stringify({ done, todo });
    })()`);
    assert.ok(await waitForTrue(send, sessionId, '!!document.querySelector("#c-button .pg-knowledge tbody tr")', { attempts: 400, tolerateErrors: true }));
    const button = JSON.parse(await read('c-button'));
    assert.equal(button.done['Do and don\'t'], 'Contract', 'written in the contract: done, its source named');
    assert.ok('Properties' in button.done, 'the engine\'s own contract is the one every agent reads');
    // A component with nothing written: still to write.
    await run(`location.hash = '#c-badge'`);
    assert.ok(await waitForTrue(send, sessionId, '!!document.querySelector("#c-badge .pg-knowledge tbody tr")', { attempts: 400, tolerateErrors: true }));
    const badge = JSON.parse(await read('c-badge'));
    assert.ok(!('Do and don\'t' in badge.done) && /do's and don'ts/.test(badge.todo), 'nothing written for badge: still to write');
    assert.equal(badge.done.Role, 'Code', 'its root a plain span: no role, read from the code');
  } finally { close(); c.kill(); }
  const tpl = templateText();
  assert.match(tpl, /'Do and don\\'t': 'Write it in any one place the engine reads, each line starting with Do: or Don\\'t:[^']*' \+ \(DATA\.intentLayer \? [^)]*\) \+ \(DATA\.noFigma \? 'the comment above it in the code, or contract\.authored\.json under guidance\.doDont\. Agents read it there\.' : 'its description in Figma, the comment above its rule in the code, or contract\.authored\.json under guidance\.doDont\./);
});

// A component's markup is whatever its file holds, so markup written to be slow must not be. Before a comment's body
// was written as "no dash, or a dash that does not end it", 30 repetitions took 14 seconds, each one after doubling.
test('staticRole: markup of many half-closed comments is refused at once, never by backtracking', () => {
  const t0 = Date.now();
  assert.equal(staticRole('<!--' + '--><!--'.repeat(30)), null);
  assert.ok(Date.now() - t0 < budget(2000), `took ${Date.now() - t0}ms`);
  assert.deepEqual(staticRole('<!-- a note --><span class="badge">High</span>'), { tag: 'span' }, 'a comment before the tag is still stepped over');
});

test('an example still to write is the intent layer\'s, never held against a Figma description read beside it', () => {
  const tpl = templateText(), src = tpl.slice(tpl.indexOf('var agentRows = function (c)'), tpl.indexOf('// Its properties, in its contract. The one everybody'));
  const rowsOf = (intentLayer) => new Function('DATA', 'WHO', 'esc', 'WHERE_TO_WRITE', 'notesHTML', 'docNotes', src + 'return rows; }; return agentRows;')({ intentLayer }, {}, String, () => '', () => '', () => [])({ name: 'Tile', agentRating: { from: ['Figma', 'the intent layer'], pieces: {} } });
  assert.deepEqual(rowsOf({}).map((r) => [r.kind, r.st, r.src]), [['Example', 'todo', ['the intent layer']]]);
  assert.deepEqual(rowsOf(null)[0].src, ['Figma', 'the intent layer'], 'with no intent layer, wherever it was read');
});

test('a web component is read by what it draws: its own tag only holds it, a tag inside it too', async () => {
  const { drawnInside } = await import('../lib/control-center-data.mjs');
  const shadow = (tag, inside) => `<${tag} text="a"><template shadowrootmode="open">${inside}</template></${tag}>`;
  assert.deepEqual(staticRole(shadow('hb-badge', '\n <style>.a > b{}</style>' + shadow('hb-tag', '<div class="t">x</div>'))), { tag: 'div' });
  assert.equal(staticRole(shadow('hb-note', '<div role="alert">x</div>')), null, 'it says a role');
  assert.match(drawnInside(shadow('hb-button', '<button>x</button>')), /^<button>/);
  assert.equal(drawnInside('<button>x</button>'), '<button>x</button>', 'any other markup is as given');
});
