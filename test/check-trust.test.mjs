// check-trust.mjs: how often each check is muted and by whom, ranked least trusted first, and a check new to the
// project that starts as advice and binds each place once it is converted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mutes, trustRanking, trustLines, advisoryFirst, gateName } from '../lib/check-trust.mjs';

const CLEAN = 'Clean CSS  (no unused variables · no values that contradict Figma · safe containment)';
const STRUCT = 'Structure  (height · spacing · base-rule variable bindings)';

test('every way a check is muted is counted against it, with who did it and when', () => {
  const events = mutes({
    baseline: {
      gates: [STRUCT],
      findings: [`${CLEAN} :: ❌ chip.css:12 #ff0000`, `${CLEAN} :: ❌ card.css:4 13px`],
      accepted: { [STRUCT]: { by: 'Lead', at: '2026-10-01T10:00:00Z' }, [`${CLEAN} :: ❌ chip.css:12 #ff0000`]: { by: 'Dev', at: '2026-11-02T10:00:00Z' } },
    },
    kept: [{ key: `${CLEAN} :: ❌ badge.css:3 2px`, by: 'Designer', at: '2026-11-05T09:00:00Z' }],
    cfg: { knownHardcodedExceptions: ['100%', { pattern: 'calc(', owner: 'Dev', since: '2026-09-01' }], workarounds: false, census: true },
    git: (k) => ({ by: 'Lead', at: k === 'workarounds' ? '2026-08-01T00:00:00Z' : null }),
  });
  const of = (check, kind) => events.filter((e) => e.check === check && e.kind === kind);
  assert.equal(of('Structure', 'advisory').length, 1);
  assert.equal(of('Structure', 'advisory')[0].by, 'Lead');
  assert.equal(of('Clean CSS', 'suppressed').length, 2);
  assert.equal(of('Clean CSS', 'suppressed')[0].what, 'chip.css:12 #ff0000');
  assert.equal(of('Clean CSS', 'kept')[0].by, 'Designer');
  assert.equal(of('Clean CSS', 'excused').length, 2);
  assert.equal(of('Clean CSS', 'excused')[1].by, 'Dev');
  assert.deepEqual(of('Workarounds', 'off').map((e) => [e.by, e.at]), [['Lead', '2026-08-01T00:00:00Z']]);
  assert.equal(events.filter((e) => e.check === 'Values written by hand').length, 0, 'a switch left on is no mute');
});

test('the checks rank least trusted first: one that says nothing any more, then by how often it is muted', () => {
  const r = trustRanking([
    ...Array.from({ length: 5 }, (_, i) => ({ check: 'Clean CSS', kind: 'suppressed', by: i < 3 ? 'Dev' : 'Lead', at: `2026-11-0${i + 1}` })),
    { check: 'Workarounds', kind: 'off', by: null, at: null },
    { check: 'Structure', kind: 'kept', by: 'Designer', at: '2026-10-01' },
  ]);
  assert.deepEqual(r.map((x) => x.check), ['Workarounds', 'Clean CSS', 'Structure']);
  const css = r[1];
  assert.equal(css.n, 5);
  assert.deepEqual(css.by, [{ name: 'Dev', n: 3 }, { name: 'Lead', n: 2 }]);
  assert.equal(css.since, '2026-11-01');
  assert.equal(css.last, '2026-11-05');
  assert.equal(css.whole, false);
  const lines = trustLines(r);
  assert.match(lines[0], /3 checks are muted rather than trusted, least trusted first/);
  assert.match(lines[1], /Workarounds: switched off, by nobody recorded/);
  assert.match(lines[2], /Clean CSS: 5 findings accepted as debt, since 2026-11-01, by Dev \(3\), Lead \(2\)/);
  assert.deepEqual(trustLines([]), [], 'nothing muted, nothing said');
});

test('a check new to the project is advice on what it first found, binds each finding once fixed, and fails on anything new', () => {
  const gate = (label, pass, lines = []) => ({ label, pass, lines });
  // The first full run records every check it has as binding: no wall of advice on an old project.
  const first = advisoryFirst([gate(CLEAN, false, ['❌ a.css:1 #f00'])], null, { now: '2026-12-01T00:00:00Z' });
  assert.deepEqual(first.advisory, []);
  assert.deepEqual(first.record.checks, { 'Clean CSS': { since: '2026-12-01' } });
  // A check the record does not have yet arrives with two findings: both are advice.
  const NEW = 'Page details  (six details a browser can measure)';
  const two = advisoryFirst([gate(CLEAN, true), gate(NEW, false, ['❌ x.html corner', '❌ y.html hover'])], first.record, { now: '2026-12-02T00:00:00Z' });
  assert.equal(two.changed, true);
  assert.deepEqual(two.advisory.map((a) => [gateName(a.label), a.open.length]), [['Page details', 2]]);
  assert.equal(two.record.checks['Page details'].since, '2026-12-02');
  // One is fixed: the other is still advice, and the fixed one is no longer open.
  const one = advisoryFirst([gate(NEW, false, ['❌ y.html hover'])], two.record);
  assert.deepEqual(one.advisory[0].open, ['Page details :: ❌ y.html hover']);
  assert.deepEqual(one.record.checks['Page details'].open.length, 1);
  // The fixed one comes back: it binds now, so the check fails.
  const back = advisoryFirst([gate(NEW, false, ['❌ x.html corner', '❌ y.html hover'])], one.record);
  assert.deepEqual(back.advisory, []);
  // A finding it had not found before fails at once.
  const fresh = advisoryFirst([gate(NEW, false, ['❌ z.html margin'])], one.record);
  assert.deepEqual(fresh.advisory, []);
  // Once it passes, everything binds and the record says nothing open.
  const done = advisoryFirst([gate(NEW, true)], one.record);
  assert.deepEqual(done.record.checks['Page details'], { since: '2026-12-02' });
  assert.equal(done.changed, true);
});

test('a new check that fails without lines to name is advice until it passes once', () => {
  const rec = { checks: {} };
  const a = advisoryFirst([{ label: 'Snapshots fresh', pass: false, lines: [] }], rec, { now: '2026-12-03T00:00:00Z' });
  assert.equal(a.advisory[0].whole, true);
  assert.equal(a.record.checks['Snapshots fresh'].whole, true);
  const b = advisoryFirst([{ label: 'Snapshots fresh', pass: true, lines: [] }], a.record);
  assert.deepEqual(b.record.checks['Snapshots fresh'], { since: '2026-12-03' });
  const c = advisoryFirst([{ label: 'Snapshots fresh', pass: false, lines: [] }], b.record);
  assert.deepEqual(c.advisory, [], 'once it has passed it binds');
});

test('a full run leaves no new file in the project: --baseline creates the record, the runs after it keep it up to date', async () => {
  const { auditFixture, bareEnv } = await import('./helpers.mjs');
  const { existsSync, readFileSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const SCRIPTS_DIR = join(import.meta.dirname, '..', 'lib');
  const { spawnSync } = await import('node:child_process');
  const FILE = 'design-system-engine-checks.json';
  const r = auditFixture(join(import.meta.dirname, 'fixtures', 'demo-ds'), bareEnv(), 'trust-');
  assert.equal(existsSync(join(r.dir, FILE)), false, 'a plain full run writes no record');
  const run = (...a) => spawnSync(process.execPath, [join(SCRIPTS_DIR, 'audit.mjs'), ...a], { cwd: r.dir, encoding: 'utf8', env: { ...bareEnv(), NO_COLOR: '1', CI: '1' } });
  run('--baseline');
  const rec = JSON.parse(readFileSync(join(r.dir, FILE), 'utf8'));
  assert.ok(Object.keys(rec.checks).length > 5, 'every check the project has, recorded as binding');
  assert.ok(Object.values(rec.checks).every((c) => !c.open && !c.whole));
  // A check the record does not have is new: what it finds is advice, said in the summary row.
  const failing = Object.keys(rec.checks).find((k) => k === 'Token values') ?? Object.keys(rec.checks)[0];
  delete rec.checks[failing];
  writeFileSync(join(r.dir, FILE), JSON.stringify(rec));
  const again = run('--no-baseline');
  assert.ok(JSON.parse(readFileSync(join(r.dir, FILE), 'utf8')).checks[failing], 'the run after it records the new check');
  assert.match(again.stdout, /changed: the checks this project runs/);
});
