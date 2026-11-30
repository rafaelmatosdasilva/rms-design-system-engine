// The two kinds of skip said apart (test/skips.mjs): a check waiting on a tool anybody can install, and a check this
// machine can never run. One count for both is why a gate that could not be met where it ran was read by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { why, sort, said, fromLog, WHY } from './skips.mjs';

test('a reason that names its own command carries it, so a new tool folder needs no entry', () => {
  assert.deepEqual(why('no Chrome, or no build tools (npm ci --prefix test/.vue-tools)'), { kind: 'install', how: 'npm ci --prefix test/.vue-tools' });
  assert.deepEqual(why('ESLint is not installed (npm ci --prefix test/.lint-tools)'), { kind: 'install', how: 'npm ci --prefix test/.lint-tools' });
  assert.equal(why('DSDS 0.23.1 is not fetched (node lib/dsds-release.mjs fetch)').how, 'node lib/dsds-release.mjs fetch');
});

test('a machine that cannot run it is never counted as something to install', () => {
  assert.equal(why("Playwright's Firefox not here").kind, 'machine');
  assert.equal(why("Playwright's WebKit not here").kind, 'machine');
  assert.match(why("Playwright's WebKit not here").how, /machine Playwright builds its WebKit for/);
  assert.equal(why("Safari's remote automation is off: run \"safaridriver --enable\" once").kind, 'machine');
});

test('what can be installed here says what to run', () => {
  assert.deepEqual(why('no Chrome available'), { kind: 'install', how: 'install Google Chrome, or point CHROME_PATH at it' });
  assert.equal(why('Firefox not installed').kind, 'install');
  assert.equal(why('TypeScript is not installed globally').kind, 'install');
});

// Guessed at, either reason would be wrong: counted as an install it hides a machine that cannot run it, and counted
// as a machine it hides a tool nobody installed. So it is its own list, and asks to be written down.
test('a reason nobody has written down is its own list, never guessed into one of the two', () => {
  const u = why('the moon is in the wrong phase');
  assert.deepEqual(u, { kind: 'unknown', how: null });
  const out = said(sort([{ reason: 'the moon is in the wrong phase', test: 'x' }]));
  assert.match(out.join('\n'), /Not written down yet/);
  assert.match(out.join('\n'), /add it to WHY in test\/skips\.mjs/);
});

test('each reason once, with how many checks it held back, and the gate said only of the first list', () => {
  const s = sort([
    { reason: 'no Chrome available', test: 'a' },
    { reason: 'no Chrome available', test: 'b' },
    { reason: "Playwright's WebKit not here", test: 'c' },
  ]);
  assert.equal(s.install.length, 1);
  assert.deepEqual(s.install[0].tests, ['a', 'b']);
  assert.equal(s.machine.length, 1);
  const out = said(s).join('\n');
  assert.match(out, /3 checks did not run/);
  assert.match(out, /Waiting on something to install.*\(2\)/s);
  assert.match(out, /This machine cannot run them \(1\)/);
  assert.match(out, /The gate is met when the first list is empty/);
});

test('a run that skipped nothing says so, and claims no gate', () => {
  const out = said(sort([])).join('\n');
  assert.match(out, /Nothing was skipped/);
  assert.doesNotMatch(out, /gate is met/);
});

test('the skips of a run already saved are read back from its output', () => {
  const log = [
    'ok 1 - something that ran',
    "ok 2 - Firefox through Playwright and the engine's own driver # SKIP Playwright's Firefox not here",
    'ok 3 - the lint # SKIP ESLint is not installed (npm ci --prefix test/.lint-tools)',
    'not ok 4 - something that failed',
  ].join('\n');
  const got = fromLog(log);
  assert.equal(got.length, 2);
  assert.deepEqual(got.map((s) => s.reason), ["Playwright's Firefox not here", 'ESLint is not installed (npm ci --prefix test/.lint-tools)']);
  const s = sort(got);
  assert.equal(s.machine.length, 1);
  assert.equal(s.install.length, 1);
});

test('every reason written down says what to do about it', () => {
  for (const w of WHY) {
    assert.ok(['install', 'machine'].includes(w.kind), `${w.is} is one kind or the other`);
    assert.ok(w.how, `${w.is} says what to do`);
  }
});
