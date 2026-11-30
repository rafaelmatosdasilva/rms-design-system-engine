// A prototype that lacks what a decision already ruled out, and the request it leads to, each show that decision first
// in their side panel, right after What to do: people see what agents are told, before anyone asks for it again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a ruled-out decision comes first on the prototype that lacks it and on the request it leads to', { timeout: budget(600000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'ruled-out-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference', 'src');
  for (const d of ['styles', 'components']) cpSync(join(ref, d), join(dir, 'src', d), { recursive: true });
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'alerts.json'), JSON.stringify({ component: 'Page', props: { padding: 'padding/m' }, children: [{ component: 'Text', props: { text: 'Alerts' } }, { component: 'Missing', props: { need: 'a success colour' } }, { component: 'button', props: { Label: 'Save' } }] }));
  // A proposal the team answered no, and one it answered yes that shares a word only: only the first rules it out.
  writeFileSync(join(dir, 'design-system-engine-intent-decisions.json'), JSON.stringify({
    'add-success-colour': { answer: 'no', proposal: 'Add a success colour to the system', by: 'Design lead', at: '2026-11-20T10:00:00Z' },
    'add-brand-colour': { answer: 'no', proposal: 'Add a second brand colour', by: 'Design lead', at: '2026-11-21T10:00:00Z' },
  }));
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: chromePath } });
  run('--prototype', 'prototypes/alerts.json');
  const built = run('--control-center');
  assert.doesNotMatch(built.stdout + built.stderr, /script stopped|The page threw/, built.stdout.slice(-1500));

  const b = await launchChrome(chromePath, { tmpPrefix: 'ruled-out-' });
  const cdp = await connectCDP(b.wsUrl);
  try {
    const { sessionId } = await openPage(cdp.send, pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href);
    await waitForTrue(cdp.send, sessionId, '!!document.querySelector("#requests .sg-row-open")', { attempts: 300, intervalMs: 100 });
    const ev = async (x) => (await cdp.send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
    const panel = (page, words) => ev(`(async () => {
      location.hash = '${page}'; await new Promise((r) => setTimeout(r, 400));
      const row = [...document.querySelectorAll('#${page} .sg-row-open')].find((x) => ${String(words)}.test(x.textContent));
      if (!row) return null;
      row.click(); await new Promise((r) => setTimeout(r, 400));
      const d = [...document.querySelectorAll('.sg-row-detail')].filter((x) => x.offsetParent).pop();
      const heads = [...d.querySelectorAll('.pg-inspect-head')].map((h) => h.textContent);
      const card = [...d.querySelectorAll('.pg-inspect-head')].find((h) => h.textContent === 'Ruled out before');
      return { heads: heads.slice(0, 2), marks: card ? [...card.parentElement.querySelectorAll('[data-dec-open]')].map((m) => m.textContent.trim()) : [] };
    })()`);
    const proto = await panel('prototypes', /alerts/);
    assert.deepEqual(proto, { heads: ['What to do', 'Ruled out before'], marks: ["Don't add a success colour to the system"] }, 'the prototype that lacks it');
    const req = await panel('requests', /success colour/);
    assert.deepEqual(req, { heads: ['What to do', 'Ruled out before'], marks: ["Don't add a success colour to the system"] }, 'the request it leads to, never the decision sharing one word');
    const other = await panel('requests', /layout/);
    assert.equal(other.heads[1] === 'Ruled out before', false, 'a request no decision ruled out has no such card');
  } finally { try { cdp.close(); } catch { /* closed */ } try { b.kill(); } catch { /* gone */ } }
});
