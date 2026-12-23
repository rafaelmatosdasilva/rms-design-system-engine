// Each component's stage worked out: the Tasks page suggests Stable, Beta or Deprecated from what it measures (the
// Status row's Parity, Accessibility and Documentation, and the tests' coverage when the project reports it), and a
// component being retired names what replaces it. No stage shows in a component's header: the one the page measures is
// a task, to set when the team gave none and to look at again when the team's differs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deprecationOf, statusView } from '../lib/control-center-data.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('what replaces a component being retired: what the team recorded, else a tag or a line of Figma or the code naming one the system has', () => {
  const names = ['button', 'iconButton', 'listRow'];
  // A release only says what the contracts say: what it retired that is still in use, never who retired it.
  assert.deepEqual(deprecationOf({ migration: { toName: 'listRow' } }), { from: null, instead: 'listRow' });
  const fromCode = statusView({ text: '<!-- @deprecated Use button instead. -->', names });
  assert.deepEqual(deprecationOf({ status: fromCode }), { from: 'the code', instead: 'button' });
  assert.equal(deprecationOf({ status: statusView({ description: 'Status: deprecated. Replaced by tiles.', names }) }).instead, null, 'a name the system does not have as written is not guessed');
  assert.deepEqual(deprecationOf({ status: statusView({ description: 'Status: deprecated. Replaced by listRow.', names }) }), { from: 'Figma', instead: 'listRow' });
  assert.deepEqual(deprecationOf({ status: statusView({ description: 'Status: deprecated.', names }) }), { from: 'Figma', instead: null });
  assert.equal(deprecationOf({ status: statusView({ description: 'Status: beta. Use button instead of a link.', names }) }), null, 'only a component being retired');
  // What the team recorded, and Figma's own tags, are read as the contracts read them.
  assert.deepEqual(deprecationOf({ status: statusView({ authored: { status: 'deprecated', supersededBy: 'listRow' }, names }) }), { from: 'contract.authored.json', instead: 'listRow' });
  assert.deepEqual(deprecationOf({ status: statusView({ description: 'The first tile. @deprecated two tiles confused people @use-instead listRow', names }) }), { from: 'Figma', instead: 'listRow' });
  // A prop the code retires leaves the component as it is: only the comment on the component itself is read.
  assert.equal(statusView({ code: [], description: 'A field.', names }), null);
});

test('in the browser: no stage in a component\'s header, and the stage the page measures a task on the Tasks page', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-stage-');
  cpSync(HARBOR, dir, { recursive: true });
  // The icon button retired in its own code, naming the button; the button given a stage by the team.
  const ib = join(dir, 'components', 'HbIconButton.vue');
  const ibText = readFileSync(ib, 'utf8');
  assert.ok(ibText.startsWith('<!--'), 'the fixture opens with its comment');
  writeFileSync(ib, '<!-- Harbor icon button (fictional). @deprecated Use button instead. -->' + ibText.slice(ibText.indexOf('-->') + 3));
  const authored = JSON.parse(readFileSync(join(dir, 'contract.authored.json'), 'utf8'));
  authored.components.button.status = 'stable';
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify(authored, null, 1));
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#c-badge`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    const headerOf = async (id) => {
      await run(`location.hash = '#${id}'`);
      // Its head (the line under its title moved into its Info panel, the owner's, 1 December 2026).
      await waitForTrue(send, sessionId, `!!document.querySelector('#${id} .pg-head')`, { attempts: 200 });
      return run(`document.querySelector('#${id} .pg-head').innerText.replace(/\\s+/g, ' ').trim()`);
    };
    // No stage in any component's header: not the team's, not the one the page measures.
    for (const id of ['c-badge', 'c-button', 'c-iconButton']) assert.doesNotMatch(await headerOf(id), /\b(Stable|Beta|Deprecated|Suggested)\b/, id);
    // The stage the page measures is a task in its Documentation area: one to set when the team gave none.
    await run(`location.hash = '#c-badge/docs'`);
    // It is in the Documentation page's own row for badge, which its Documentation area shows: its panel says it.
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#c-badge .pg-area[data-area="docs"] tbody tr[data-il-row]')`, { attempts: 300 }), true, 'the area has its row');
    await run(`document.querySelector('#c-badge .pg-area[data-area="docs"] tbody tr[data-il-row]').cells[0].click()`);
    // Asked as a question for who decides, its reason what the page measures, in words: no file to write it in.
    assert.equal(await waitForTrue(send, sessionId, `/Mark this component as (Beta|Stable)\\?/.test(document.querySelector('#cc-il-panel .cc-row-detail')?.textContent || '')`, { attempts: 100 }), true, 'the stage is a task');
    const opened = `document.body.innerText.replace(/\\s+/g, ' ')`;
    assert.match(await run(opened), /Mark this component as (Beta|Stable)\? [A-Z][^?]*\./, 'what to do first, then why');
    assert.doesNotMatch(await run(`[...document.querySelectorAll('#cc-il-panel .cc-wtd')].map((c) => c.textContent).join(' ')`), /contract\.authored\.json/, 'never the file it is written to');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
