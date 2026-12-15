// A check the engine is sure of is turned on by itself, never asked (the owner's, 15 December 2026): a rule the team's
// page marks must, read as one exact check. Recorded as the engine's own yes, shown as done with Turn off, and a no
// takes its guard back out (intent-proposals.mjs → autoOnChecks, lessons.mjs → withoutGuard).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { autoOnChecks, autoOnList, sureCheck, readDecisions, decide, SURE_BY } from '../lib/intent-proposals.mjs';
import { withGuard, withoutGuard } from '../lib/lessons.mjs';
import { templateText } from '../lib/control-center-template.mjs';
import { tempDir } from './helpers.mjs';

// A build on a person's computer: on CI the engine never writes its own files (writes.mjs), so nothing turns on there.
delete process.env.CI;

const must = { kind: 'guard', level: 'must', page: 'Tile', rule: 'Do not put a `Card` inside a `Tile`.', guard: { kind: 'pairing', parent: 'Tile', child: 'Card' }, proposal: 'Hold the rule as a check: Tile never contains Card.', inWords: 'a card is never put inside a tile', effect: 'guard' };
const should = { ...must, level: 'should', rule: 'A Tile rarely holds a Badge.', guard: { kind: 'pairing', parent: 'Tile', child: 'Badge' } };

test('sure means a must rule that itself forbids placing or using exactly what the check holds, never answered', () => {
  // What a real project's pages made the engine misread: none of these is sure.
  assert.equal(sureCheck({ ...must, rule: 'Closing a tour shows a closing `TourCard` (no stepper, no illustration) anchored to the header.', guard: { kind: 'pairing', parent: 'Header', child: 'tourCard' } }, null), false, 'it forbids nothing: the only "no" is an aside');
  assert.equal(sureCheck({ ...must, rule: 'Do not emit a navigation click when the item is already selected.', guard: { kind: 'props', component: 'nav/Tab', props: { state: 'selected' } } }, null), false, 'it forbids the click, never the selected state');
  assert.equal(sureCheck({ ...must, rule: 'Do not wrap a page fail note in `tileMain`.', guard: { kind: 'pairing', parent: 'tileMain', child: 'failNote' } }, null), true);
  assert.equal(sureCheck({ ...must, rule: 'A Tile never holds a Card.' }, null), false, 'no placing verb: asked');
  assert.equal(sureCheck(must, null), true);
  assert.equal(sureCheck(should, null), false, 'a should is asked');
  assert.equal(sureCheck({ ...must, guard: null }, null), false, 'no exact check: asked');
  assert.equal(sureCheck(must, { answer: 'no' }), false, 'a rule already answered is never answered again');
  assert.equal(sureCheck({ ...must, kind: 'rewrite' }, null), false, 'a rewrite is always asked');
});

test('a run turns the sure checks on by itself, writes each guard, and keeps the engine\'s yes with what it turned on', async () => {
  const ROOT = tempDir('auto-on-');
  writeFileSync(join(ROOT, 'ds-config.json'), '{}');
  const found = new Map([['guard:Tile:1', must], ['guard:Tile:2', should]]);
  const on = await autoOnChecks(ROOT, {}, found, {});
  assert.deepEqual(on, ['guard:Tile:1'], 'only the must one');
  const authored = JSON.parse(readFileSync(join(ROOT, 'contract.authored.json'), 'utf8'));
  assert.deepEqual(authored.components.Tile.neverCombineWith, ['Card']);
  const d = readDecisions(ROOT)['guard:Tile:1'];
  assert.equal(d.answer, 'yes'); assert.equal(d.by, SURE_BY); assert.equal(d.auto, true);
  assert.deepEqual(d.guard, must.guard, 'what it turned on, so Turn off can take it back out');
  assert.equal(readDecisions(ROOT)['guard:Tile:2'], undefined, 'the should is still asked');
  assert.deepEqual(autoOnList(readDecisions(ROOT)).map((x) => [x.key, x.page, x.inWords]), [['guard:Tile:1', 'Tile', 'a card is never put inside a tile']]);
  // Run again: nothing new.
  assert.deepEqual(await autoOnChecks(ROOT, {}, found, readDecisions(ROOT)), []);
  // Turned off: a person's no. It leaves the list and is never turned on again.
  decide(ROOT, ['guard:Tile:1'], 'no', {}, { by: 'a designer' });
  assert.deepEqual(autoOnList(readDecisions(ROOT)), []);
  assert.deepEqual(await autoOnChecks(ROOT, {}, found, readDecisions(ROOT)), []);
});

test('a project that does not let the engine write its files gets nothing turned on: it is asked as before', async () => {
  const ROOT = tempDir('auto-on-no-');
  const cfg = { writes: { engine: 'no' } };
  writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(cfg));
  assert.deepEqual(await autoOnChecks(ROOT, cfg, new Map([['guard:Tile:1', must]]), {}), []);
  assert.deepEqual(readDecisions(ROOT), {});
});

test('Turn off takes the guard back out, whatever kind it is', () => {
  const pair = withGuard(must.guard, { authored: {}, id: 'guard:Tile:1', rule: must.rule }).authored;
  assert.deepEqual(withoutGuard(must.guard, { authored: pair, id: 'guard:Tile:1' }).authored.components, {}, 'nothing left behind');
  const props = { kind: 'props', component: 'Tile', props: { tone: ['loud'] } };
  const withProps = withGuard(props, { authored: {}, id: 'guard:Tile:3', rule: 'Never loud.' }).authored;
  assert.equal(withProps.guards.length, 1);
  assert.deepEqual(withoutGuard(props, { authored: withProps, id: 'guard:Tile:3' }).authored.guards, []);
  const imp = { kind: 'import', from: 'old-ui', to: 'new-ui' };
  const cfg = withGuard(imp, { config: {}, id: 'guard:x:1' }).config;
  assert.deepEqual(withoutGuard(imp, { config: cfg }).config.imports.replaced, {});
});

test('the page says each check turned on by itself as done, with Turn off, on its page\'s panel', () => {
  const tpl = templateText();
  assert.match(tpl, /card\('Done by itself', /);
  // In words, as every decision copied is: a no to the check as it was proposed.
  assert.match(tpl, /copyAction\('Turn off', ilOn\(p\) \+ 'No to "' \+ \(a\.proposal \|\| a\.rule\) \+ '"\.', 'off',/);
  assert.match(readFileSync(new URL('../lib/audit.mjs', import.meta.url), 'utf8'), /Object\.entries\(keptBefore\)\.find\(\(\[, v\]\) => v\?\.guard && v\.proposal && flatWords\(v\.proposal\) === flatWords\(k\)\)/, 'the engine finds it by those words');
  assert.match(tpl, /var autoOn = \(IL\.autoOn \|\| \[\]\)\.filter\(function \(a\) \{ return a\.page === p\.name; \}\)/);
  assert.match(readFileSync(new URL('../lib/control-center-gen.mjs', import.meta.url), 'utf8'), /decidedLayer\(ROOT, cfg, \{ autoOn: true \}\)/, 'a build turns them on');
});
