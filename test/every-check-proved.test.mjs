// Every check of every feature beyond the four counted ones is proved (lib/feature-checks.mjs): a fault planted on
// purpose that it must find, and a clean case it must pass, from test/check-proofs/*.mjs. A check with no proof, a
// proof that misses, a module that gives a kind of finding nobody registered, and a feature that says nothing about
// its checks each fail here, so "every check is tested with a mistake planted on purpose" holds for the whole engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FEATURE_CHECKS, USES, NO_CHECKS, NOT_FAULTS, checkId } from '../lib/feature-checks.mjs';
import { PARTS } from '../lib/check-counts.mjs';
import { JUDGED, firedThisRun } from '../lib/check-fires.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const PROOFS = join(ENGINE, 'test', 'check-proofs');
const slug = (h) => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/\s+/g, '-');
const kindsIn = (module) => new Set([...readFileSync(join(ENGINE, 'lib', module), 'utf8').matchAll(/kind: '([a-zA-Z0-9 -]+)'/g)].map((m) => m[1]));

const checks = Object.entries(FEATURE_CHECKS).flatMap(([feature, list]) => list.map(([module, kind, says]) => ({ feature, module, kind, says, id: checkId(module, kind) })));
const proofs = {};
for (const f of existsSync(PROOFS) ? readdirSync(PROOFS).filter((f) => f.endsWith('.mjs')).sort() : []) {
  const mod = await import(pathToFileURL(join(PROOFS, f)).href);
  for (const [id, p] of Object.entries(mod.proofs ?? {})) {
    assert.ok(!proofs[id], `${id} is proved twice (${proofs[id]?.file} and ${f})`);
    proofs[id] = { ...p, file: f };
  }
}
// What a proof's run gave, as the kinds it found: an array of findings, of kinds, or { findings }.
const kindsOf = (r) => (Array.isArray(r) ? r : r?.findings ?? []).map((x) => (typeof x === 'string' ? x : x?.kind));

test('every feature on the features page says what checks it has', () => {
  const page = readFileSync(join(ENGINE, 'docs', 'features.md'), 'utf8');
  const features = [...page.matchAll(/^## (.+)$/gm)].map((m) => slug(m[1]))
    // A part counted on its own line (PARTS) is still a feature here when its checks are also registered with their proofs
    // (Follow your team's activity: its count line and its checks landed in two pull requests, #807 and #806).
    .filter((f) => (!PARTS[f] || FEATURE_CHECKS[f]) && !['set-up', 'works-with-your-tools', 'what-you-can-count-on'].includes(f));
  assert.ok(features.length >= 10, `features read: ${features.join(', ')}`);
  for (const f of features) {
    assert.ok(FEATURE_CHECKS[f] || USES[f] || NO_CHECKS[f], `${f}: its own checks in FEATURE_CHECKS, the checks it runs in USES, or why it has none in NO_CHECKS`);
    assert.ok(!(NO_CHECKS[f] && (FEATURE_CHECKS[f] || USES[f])), `${f}: has no checks, or has some, never both`);
  }
  for (const f of [...Object.keys(FEATURE_CHECKS), ...Object.keys(USES), ...Object.keys(NO_CHECKS)]) {
    assert.ok(features.includes(f), `${f} is a feature on the features page`);
  }
  for (const [f, uses] of Object.entries(USES)) for (const u of uses) assert.ok(PARTS[u] || FEATURE_CHECKS[u], `${f} uses ${u}, which has checks`);
});

test('each check is named once, says what it finds, and is a kind its module gives', () => {
  const seen = new Set();
  for (const c of checks) {
    assert.ok(!seen.has(c.id), `${c.id} is registered once`); seen.add(c.id);
    assert.ok(existsSync(join(ENGINE, 'lib', c.module)), `${c.module} is in lib/`);
    // A check is a kind its module gives, or, where the module says a finding as a sentence with no kind, a label of
    // its own that its proof gives those sentences. Every kind a module gives is held below to be registered.
    assert.ok(c.says && c.says.length > 20 && !c.says.includes(';'), `${c.id} says what it finds, in a sentence`);
  }
});

test('a module with a check gives no kind of finding that is neither a check nor said not to be a fault', () => {
  const modules = new Set(checks.map((c) => c.module));
  for (const m of Object.keys(NOT_FAULTS)) assert.ok(modules.has(m), `${m} in NOT_FAULTS has a check registered`);
  for (const m of modules) {
    const registered = new Set([...checks.filter((c) => c.module === m).map((c) => c.kind), ...Object.keys(NOT_FAULTS[m] ?? {})]);
    for (const k of kindsIn(m)) assert.ok(registered.has(k), `${m} gives '${k}': register it as a check with its proof, or in NOT_FAULTS with why it is not a fault`);
    for (const [k, why] of Object.entries(NOT_FAULTS[m] ?? {})) assert.ok(kindsIn(m).has(k) && why.length > 10, `${m}: '${k}' is given, and why it is not a fault is said`);
  }
});

test('every proof is for a check that is registered', () => {
  const ids = new Set(checks.map((c) => c.id));
  for (const [id, p] of Object.entries(proofs)) assert.ok(ids.has(id), `${p.file} proves ${id}, which is not in FEATURE_CHECKS`);
});

// Every check counts itself where it runs (lib/check-fires.mjs), so a team can see which fire most on its own system. A
// module counts its findings with noteFired; the rules the construction grammar judges are counted by its judge, so
// such a module is one the grammar reads its rules from. A module that does neither fails here, so no check can be
// registered without being counted.
const source = (m) => readFileSync(join(ENGINE, 'lib', m), 'utf8');
const judgedBy = ['construction-grammar.mjs', 'token-layers.mjs'].map(source).join('\n');
test('every module with a check counts what it finds', () => {
  for (const m of new Set(checks.map((c) => c.module))) {
    if (JUDGED.has(m)) {
      assert.ok(m === 'construction-grammar.mjs' || judgedBy.includes(`from './${m}'`), `${m} is judged by the construction grammar, which reads its rules`);
      assert.ok(!source(m).includes('noteFired('), `${m}: its rules are counted by judge, never twice`);
    } else {
      assert.match(source(m), /noteFired\(/, `${m}: count what it finds with noteFired (lib/check-fires.mjs), or have the construction grammar judge its rules`);
    }
  }
  assert.match(source('construction-grammar.mjs'), /noteRule\(/, 'judge counts each rule it judges');
});

for (const c of checks) {
  test(`${c.feature}: ${c.says} (${c.id}) finds its planted fault and passes a clean case`, async () => {
    const p = proofs[c.id];
    assert.ok(p, `${c.id} has a proof in test/check-proofs/`);
    assert.equal(typeof p.planted, 'function', `${c.id}: planted is a function`);
    assert.equal(typeof p.clean, 'function', `${c.id}: clean is a function`);
    const planted = kindsOf(await p.planted());
    assert.ok(planted.includes(c.kind), `${c.id} finds its planted fault (found: ${planted.join(', ') || 'nothing'})`);
    // The planted fault is counted under its own id by the module that found it (a judged module's proof reads its
    // rules before the grammar judges them, so only the grammar's own are counted here). Counted over the whole file: a
    // proof that runs its module once for several checks (a drawn page) counts them all on that one run.
    if (!JUDGED.has(c.module) || c.module === 'construction-grammar.mjs') {
      assert.ok(firedThisRun()[c.id] >= 1, `${c.id} counts its planted fault where it is found (lib/check-fires.mjs noteFired)`);
    }
    const clean = kindsOf(await p.clean());
    assert.ok(!clean.includes(c.kind), `${c.id} passes the clean case (found: ${clean.join(', ')})`);
  });
}
