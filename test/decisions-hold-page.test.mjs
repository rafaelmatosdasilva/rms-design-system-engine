// The Decisions page says which decisions no longer hold as they were made: a quiet line under each, and a card that
// opens on what to do, with one set of buttons, and what was found as plain sections (07-second-in-the-list.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const RECORDS = [
  ['chip: Use the L size', '2026-10-02', 'Design lead', 'Use the L size.', 'People missed the small one.'],
  ['chip: Never use the L size', '2026-10-09', 'QA', 'Never use the L size.', 'It pushes the list down.'],
  ['field: The default State is Error', '2026-09-20', 'Design lead', 'The default State is Error.', 'Nobody sees an empty field.'],
  ['tag: Keep it short', '2026-09-12', 'QA', 'Keep it short.', 'Its height is 28px, so it clears a line of text.'],
  ['button: Stay calm', '2026-08-01', 'QA', 'Stay calm.', 'People said the page was loud.'],
];

test('each decision that no longer holds says so under it, and its card opens on what to do', { timeout: budget(600000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'decisions-hold-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference', 'src');
  for (const d of ['styles', 'components']) cpSync(join(ref, d), join(dir, 'src', d), { recursive: true });
  mkdirSync(join(dir, 'docs', 'decisions'), { recursive: true });
  RECORDS.forEach(([title, at, by, decision, context], i) => writeFileSync(join(dir, 'docs', 'decisions', `000${i + 1}-record.md`), `# ${title}\n\nStatus: Accepted\nDate: ${at}\nDecided by: ${by}\n\n## Context\n\n${context}\n\n## Decision\n\n${decision}\n`));
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: chromePath } });
  const built = run('--control-center');
  assert.doesNotMatch(built.stdout + built.stderr, /script stopped|The page threw/, built.stdout.slice(-1500));

  const b = await launchChrome(chromePath, { tmpPrefix: 'decisions-hold-' });
  const cdp = await connectCDP(b.wsUrl);
  try {
    const { sessionId } = await openPage(cdp.send, pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href);
    await waitForTrue(cdp.send, sessionId, '!!document.querySelector("#decisions tr[data-dec-row]")', { attempts: 300, intervalMs: 100 });
    const ev = async (x) => (await cdp.send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
    const quiet = await ev(`Object.fromEntries([...document.querySelectorAll('#decisions tr[data-dec-row]')].map((r) => [r.querySelector('strong').textContent, [...r.querySelectorAll('td:first-child .pg-par-val')].map((x) => x.textContent)]))`);
    const of = (re) => Object.entries(quiet).find(([k]) => re.test(k))?.[1];
    assert.match(of(/^(Chip: )?Use the L size/)[0], /^Contradicts “.*Never use the L size”$/i);
    assert.match(of(/Never use the L size/i)[0], /^Contradicts “(Chip: )?Use the L size”$/i);
    assert.match(of(/default State is Error/i)[0], /^Not followed: Figma starts at Default/);
    assert.match(of(/Keep it short/i)[0], /^Its reason no longer holds: the size was 28px and is 20px now$/);
    assert.deepEqual(of(/Stay calm/i), []);
    const card = async (re) => {
      await ev(`(() => { const r = [...document.querySelectorAll('#decisions tr[data-dec-row]')].find((x) => ${re}.test(x.querySelector('strong').textContent)); r.click(); })()`);
      await waitForTrue(cdp.send, sessionId, `${re}.test(document.querySelector('#cc-dec-panel .cc-panel-head')?.textContent)`, { attempts: 100, intervalMs: 50 });
      return ev(`(() => { const p = document.getElementById('cc-dec-panel'); return { heads: [...p.querySelectorAll('.pg-inspect-head')].map((h) => h.textContent), sets: p.querySelectorAll('.cc-il-group-actions').length, buttons: [...p.querySelectorAll('[data-copy]')].map((x) => x.textContent.trim()), asks: [...p.querySelectorAll('[data-copy]')].map((x) => x.dataset.copy) }; })()`);
    };
    const clash = await card('/Never use the L size/i');
    assert.deepEqual(clash.heads.slice(0, 2), ['What to do', 'Contradiction']);
    assert.deepEqual([clash.sets, clash.buttons], [1, ['Keep this one', 'Keep the other', 'Both hold']]);
    assert.match(clash.asks[2], /--keep --match D-[0-9a-f]{6} --reason/);
    const off = await card('/default State is Error/i');
    assert.deepEqual(off.heads.slice(0, 2), ['What to do', 'Not followed']);
    assert.ok(off.buttons.includes('Fix in Figma') && off.buttons.includes('Keep as it is'), off.buttons.join(' · '));
    const lapsed = await card('/Keep it short/i');
    assert.deepEqual([lapsed.heads.slice(0, 2), lapsed.buttons], [['What to do', 'Its reason today'], ['Decide again', 'It still holds']]);
    const none = await card('/Stay calm/i');
    assert.deepEqual([none.sets, none.heads.includes('Followed')], [0, true], 'nothing to check is said, and asks nothing');
    // The button's own command: looked at and kept, it is said no more, here or to agents.
    const id = /D-[0-9a-f]{6}/.exec(lapsed.asks[1])[0];
    const kept = run('--keep', '--match', id, '--reason', 'the tag sits on its own line, so the height never mattered', '--by', 'QA');
    assert.equal(kept.status, 0, kept.stdout + kept.stderr);
    const after = run('--decisions', '--offline').stdout;
    assert.doesNotMatch(after, new RegExp(id));
    assert.match(after, /1 kept as it is, on purpose/);
  } finally { try { cdp.close(); } catch { /* closed */ } try { b.kill(); } catch { /* gone */ } }
});
