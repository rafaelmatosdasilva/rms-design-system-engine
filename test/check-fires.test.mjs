// How many times each check found something, run by run (check-fires.mjs): every kind a module registers is counted
// when it runs, 0 included; a kind it does not register is dropped; the history keeps the last runs only; the file is
// written once, as a run ends, in the project's own output folder and nowhere else; and counting never throws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tempDir } from './helpers.mjs';
import { FEATURE_CHECKS, NOT_FAULTS, checkId } from '../lib/feature-checks.mjs';
import { A11Y_CHECKS } from '../lib/check-counts.mjs';
import { OUT_DIR } from '../lib/names.mjs';
import { noteFired, noteRule, noteGate, noteA11y, uncounted, firedThisRun, resetFires, writeFires, readFires, firesView,
  FIRES, HISTORY, PARITY, A11Y, JUDGED } from '../lib/check-fires.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
// A module that registers two kinds or more and counts them itself, as the registry has it today.
const byModule = new Map();
for (const [feature, list] of Object.entries(FEATURE_CHECKS)) for (const [m, k] of list) if (!JUDGED.has(m)) byModule.set(m, [...(byModule.get(m) ?? []), [k, feature]]);
const [MOD, KINDS] = [...byModule].find(([, ks]) => ks.length >= 2);
const [A, B] = KINDS.map(([k]) => k);
const project = () => { const d = tempDir('fires-'); mkdirSync(join(d, OUT_DIR), { recursive: true }); return d; };

test('a module that ran counts each kind it registers, 0 for the ones it did not find', () => {
  resetFires();
  const found = [{ kind: A }, { kind: A }, { kind: 'not-a-registered-kind' }];
  assert.equal(noteFired(MOD, found), found, 'the result comes back untouched');
  const now = firedThisRun();
  assert.equal(now[checkId(MOD, A)], 2);
  assert.equal(now[checkId(MOD, B)], 0, 'ran and found nothing: counted as 0');
  assert.ok(!Object.keys(now).some((id) => id.endsWith(':not-a-registered-kind')), 'a kind the module does not register is dropped');
  // { findings } and plain kinds read alike, and a second call in the same run adds to the first.
  noteFired(MOD, { findings: [A, B] });
  assert.equal(firedThisRun()[checkId(MOD, A)], 3);
  assert.equal(firedThisRun()[checkId(MOD, B)], 1);
});

test('only the kinds a finder checks, never the ones another counts, and a module the registry does not hold is not counted', () => {
  resetFires();
  noteFired(MOD, [], { kinds: [A] });
  assert.deepEqual(Object.keys(firedThisRun()), [checkId(MOD, A)]);
  resetFires();
  noteFired(MOD, [{ kind: A }], { except: [A] });
  assert.ok(!(checkId(MOD, A) in firedThisRun()));
  resetFires();
  noteFired('no-such-module.mjs', [{ kind: A }]);
  assert.deepEqual(firedThisRun(), {});
  // A sentence with no kind is counted by what kindOf reads in it.
  noteFired(MOD, ['first said', 'second said'], { kinds: [A], kindOf: (s) => (s.startsWith('first') ? A : null) });
  assert.equal(firedThisRun()[checkId(MOD, A)], 1);
});

test('what a check finds on a scratch copy is not counted', () => {
  resetFires();
  const r = uncounted(() => noteFired(MOD, [{ kind: A }]));
  assert.deepEqual(r, [{ kind: A }]);
  assert.deepEqual(firedThisRun(), {});
  assert.throws(() => uncounted(() => { throw new Error('the check broke'); }));
  noteFired(MOD, [{ kind: A }], { kinds: [A] });
  assert.equal(firedThisRun()[checkId(MOD, A)], 1, 'counting resumes once it returns, even when it threw');
});

test('nothing breaks a run: bad input is not counted and never throws', () => {
  resetFires();
  for (const bad of [null, undefined, 42, 'text', { findings: 'no' }, [null, undefined, 7]]) assert.doesNotThrow(() => noteFired(MOD, bad));
  assert.doesNotThrow(() => noteFired(MOD, [{ kind: A }], { kindOf: () => { throw new Error('bad label'); } }));
  assert.doesNotThrow(() => noteRule(undefined, 'x'));
  assert.doesNotThrow(() => noteGate(null, NaN));
  assert.doesNotThrow(() => noteA11y(null, null));
  assert.equal(writeFires(join(tempDir('fires-none-'), 'not-there')), false, 'no output folder: nothing written');
  const d = project();
  writeFileSync(join(d, OUT_DIR, FIRES), '{ not json');
  assert.deepEqual(readFires(d), { checks: {} }, 'a broken file reads as none');
});

test('a construction grammar rule, a parity gate and an accessibility kind are counted under their part', () => {
  resetFires();
  const judged = Object.values(FEATURE_CHECKS).flat().find(([m]) => JUDGED.has(m));
  noteRule(judged[1], 3);
  noteRule('a-rule-nobody-registers', 5);
  assert.deepEqual(firedThisRun(), { [checkId(judged[0], judged[1])]: 3 });
  resetFires();
  noteGate('Token values  (color · sizing · typography)', 4);
  noteGate('Markup  (ids · component classes)', 0);
  assert.deepEqual(firedThisRun(), { 'audit.mjs:Token values': 4, 'audit.mjs:Markup': 0 });
  resetFires();
  const [k1, k2] = Object.keys(A11Y_CHECKS);
  noteA11y({ [k1]: 2, 'not-an-a11y-kind': 9 }, [k1, k2]);
  assert.deepEqual(firedThisRun(), { [checkId('a11y-check.mjs', k1)]: 2, [checkId('a11y-check.mjs', k2)]: 0 });
  const d = project();
  writeFires(d, { now: () => '2026-01-01T00:00:00.000Z' });
  const view = firesView(d);
  assert.equal(view[0].feature, A11Y);
  assert.equal(view[0].n, 2, 'the most found first');
  resetFires();
  noteGate('Token values  (color)', 1);
  writeFires(d);
  assert.equal(readFires(d).checks['audit.mjs:Token values'].feature, PARITY);
});

test('the file keeps each check\'s last run, every run in its total, and only the last HISTORY runs', () => {
  resetFires();
  const d = project(), id = checkId(MOD, A);
  for (let i = 0; i < HISTORY + 5; i++) {
    noteFired(MOD, Array.from({ length: i % 3 }, () => ({ kind: A })), { kinds: [A] });
    assert.equal(writeFires(d, { now: () => `2026-01-01T00:00:${String(i).padStart(2, '0')}.000Z` }), true);
  }
  const c = readFires(d).checks[id];
  const feature = KINDS.find(([k]) => k === A)[1];
  assert.equal(c.feature, feature);
  assert.equal(c.says, FEATURE_CHECKS[feature].find(([m, k]) => m === MOD && k === A)[2]);
  assert.equal(c.n, (HISTORY + 4) % 3);
  assert.equal(c.runs, HISTORY + 5);
  assert.equal(c.total, Array.from({ length: HISTORY + 5 }, (_, i) => i % 3).reduce((a, b) => a + b, 0));
  assert.equal(c.history.length, HISTORY);
  assert.equal(c.history[0].at, '2026-01-01T00:00:05.000Z', 'the oldest runs fall off');
  assert.deepEqual(Object.keys(firedThisRun()), [], 'written counts are not written twice');
  // A check another run counted stays as it was.
  resetFires();
  noteFired(MOD, [], { kinds: [B] });
  writeFires(d);
  assert.equal(readFires(d).checks[id].runs, HISTORY + 5);
  assert.equal(readFires(d).checks[checkId(MOD, B)].n, 0);
  // One check a line: a person can read the file.
  assert.ok(readFileSync(join(d, OUT_DIR, FIRES), 'utf8').split('\n').some((l) => l.trim().startsWith(JSON.stringify(id))));
});

test('a run writes its counts as it ends, only where the engine made its output folder, and never under a test', () => {
  const script = `import { noteFired } from ${JSON.stringify(pathToFileURL(join(ENGINE, 'lib', 'check-fires.mjs')).href)};
noteFired(${JSON.stringify(MOD)}, [{ kind: ${JSON.stringify(A)} }]);`;
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; delete env.DESIGN_SYSTEM_ENGINE_NO_FIRES;
  const run = (cwd, extra = {}) => spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd, env: { ...env, ...extra }, encoding: 'utf8' });
  const d = project();
  assert.equal(run(d).status, 0);
  assert.equal(readFires(d).checks[checkId(MOD, A)].n, 1);
  const bare = tempDir('fires-bare-');
  assert.equal(run(bare).status, 0);
  assert.equal(existsSync(join(bare, OUT_DIR)), false, 'a folder the engine never ran in is left as it was');
  const off = project();
  run(off, { DESIGN_SYSTEM_ENGINE_NO_FIRES: '1' });
  run(off, { NODE_TEST_CONTEXT: 'child-v8' });
  assert.equal(existsSync(join(off, OUT_DIR, FIRES)), false);
});

test('NOT_FAULTS are never counted', () => {
  resetFires();
  for (const [m, kinds] of Object.entries(NOT_FAULTS)) for (const k of Object.keys(kinds)) {
    noteFired(m, [{ kind: k }]);
    assert.ok(!(checkId(m, k) in firedThisRun()), checkId(m, k));
  }
});
