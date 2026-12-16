// Every date and time the control center shows is in the reader's own time zone (the owner's report, 16 December 2026:
// the page read some times in UTC, which looks right only to a reader on UTC). The page is opened in Chrome with its time
// zone set east and west of Greenwich, and what it says of one moment is read back: a time with its zone, an older time
// the engine wrote with none (which was UTC), a bare day, and the day Ask gives for the last read of Figma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');
// Half past eleven at night in UTC: the next day in Tokyo, still the same evening in New York.
const MOMENT = '2026-10-20T23:30:00.000Z';

test('in the browser: every time the page shows is in the reader\'s own time zone', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-local-time-');
  cpSync(HARBOR, dir, { recursive: true });
  // Figma read at that moment: the build carries it to the page as the time of the last read.
  const varsFile = join(dir, 'figma', 'vars.snapshot.json');
  writeFileSync(varsFile, JSON.stringify({ ...JSON.parse(readFileSync(varsFile, 'utf8')), _updated: MOMENT }, null, 2));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#status`;
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const readIn = async (timezoneId) => {
      const { sessionId } = await openPage(send, 'about:blank');
      await send('Emulation.setTimezoneOverride', { timezoneId }, sessionId);
      await send('Page.navigate', { url: page }, sessionId);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      await waitForTrue(send, sessionId, '!!(window.CC && window.CC_ASK)');
      const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
      return run(`(async () => {
        await window.CC_ASK._ready();
        const text = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').trim();
        return {
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          withZone: CC.whenShort(${JSON.stringify(MOMENT)}),
          withOffset: CC.whenShort('2026-10-21T01:30:00+02:00'),
          noZone: CC.whenShort('2026-10-20 23:30'),
          day: CC.dayShort('2026-10-20'),
          dayOfMoment: CC.dayShort(${JSON.stringify(MOMENT)}),
          dayKey: CC.dayKey ? CC.dayKey(${JSON.stringify(MOMENT)}) : null,
          ask: text(CC_ASK._answer('When was Figma last read?')),
        };
      })()`);
    };
    // Tokyo is UTC+9 all year: the moment is the next morning there.
    const east = await readIn('Asia/Tokyo');
    assert.equal(east.zone, 'Asia/Tokyo', 'the page runs in the zone it was given');
    assert.match(east.withZone, /^21 Oct( 2026)?, 08:30$/, 'a time with its zone, in the reader\'s clock');
    assert.match(east.withOffset, /^21 Oct( 2026)?, 08:30$/, 'a time with an offset, in the reader\'s clock');
    assert.match(east.noZone, /^21 Oct( 2026)?, 08:30$/, 'a time the engine wrote with no zone is UTC, never the reader\'s own clock');
    assert.match(east.day, /^20 Oct( 2026)?$/, 'a bare day stays that day');
    assert.match(east.dayOfMoment, /^21 Oct( 2026)?$/, 'the day of a moment is the reader\'s day');
    assert.equal(east.dayKey, '2026-10-21', 'rows are grouped by the reader\'s day');
    assert.match(east.ask, /Figma was last read on 21 October 2026\./, 'Ask says the reader\'s day, never the day in UTC');
    // New York is UTC-4 in October: the same evening there, and a bare day is not the evening before it.
    const west = await readIn('America/New_York');
    assert.equal(west.zone, 'America/New_York');
    assert.match(west.withZone, /^20 Oct( 2026)?, 19:30$/);
    assert.match(west.withOffset, /^20 Oct( 2026)?, 19:30$/);
    assert.match(west.noZone, /^20 Oct( 2026)?, 19:30$/);
    assert.match(west.day, /^20 Oct( 2026)?$/, 'a bare day is that day west of Greenwich too, never the evening before it');
    assert.match(west.dayOfMoment, /^20 Oct( 2026)?$/);
    assert.equal(west.dayKey, '2026-10-20');
    assert.match(west.ask, /Figma was last read on 20 October 2026\./);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
