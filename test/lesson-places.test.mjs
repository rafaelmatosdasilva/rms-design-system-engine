// A kept correction says where it holds (holds-where.mjs, lessons.mjs), and two that ask the opposite for one place are
// caught before either is written (lesson-clash.mjs, decision-claims.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { placeOf, holdsFrom, holdsSaid, overlap, appliesAt } from '../lib/holds-where.mjs';
import { recordLesson, answerProposal, readLessonsFile, lessonsView, lessonsLines, guardFindings, guardsOf, retiredGuards, retireLesson, keepLesson, placeLesson, tryGuard, agentSteps, noteAgentEdit, lessonDecisions } from '../lib/lessons.mjs';
import { decisionsFrom } from '../lib/decisions.mjs';
import { authoredShape } from '../lib/authored-shape.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const C = ['Chip', 'Card', 'Toolbar', 'Button'];
const T = (n, m = 10) => `2026-${String(m).padStart(2, '0')}-${String(n).padStart(2, '0')}T09:00:00.000Z`;
const dir = () => tempDir('lesson-places-');
const json = (d, f) => JSON.parse(readFileSync(join(d, f), 'utf8'));
const all = (t) => new Set(t.split('\n').map((_, i) => i + 1));

test('a place is read from the person\'s words, and one the engine cannot see stays their words', () => {
  const k = (t) => { const { said, ...p } = placeOf(t, C); return p; };
  assert.deepEqual(k('Chip'), { kind: 'component', component: 'Chip' });
  assert.deepEqual(k('inside a Toolbar'), { kind: 'inside', component: 'Toolbar' });
  assert.deepEqual(k('below 600px'), { kind: 'width', max: 600 });
  assert.deepEqual(k('the dark theme'), { kind: 'theme', name: 'dark' });
  assert.deepEqual(k('src/checkout/'), { kind: 'file', path: 'src/checkout' });
  assert.deepEqual(k('on the receipt screen'), { kind: 'screen', name: 'receipt' });
  assert.deepEqual(k('everywhere'), { kind: 'everywhere' });
  assert.deepEqual(k('when a person is in a hurry'), { kind: 'words' });
  assert.equal(holdsSaid(holdsFrom({ where: ['Chip', 'below 600px'], except: ['the receipt screen'] }, C)), 'in Chip, below 600px, but not on the receipt screen');
});

test('two places meet unless they are apart, or one sits in the case the other leaves', () => {
  const h = (where, except) => holdsFrom({ where, except }, C);
  assert.equal(overlap(h([], []), h(['the receipt screen'], [])), true);
  assert.equal(overlap(h([], ['the receipt screen']), h(['the receipt screen'], [])), false);
  assert.equal(overlap(h(['below 600px'], []), h(['above 900px'], [])), false);
  assert.equal(overlap(h(['src/checkout'], []), h(['src/checkout/pay'], [])), true);
  assert.equal(overlap(h(['src/checkout'], []), h(['src/account'], [])), false);
});

test('a guard holds in its place and leaves its exceptions, and says the place where it cannot see it', () => {
  const holds = holdsFrom({ where: ['src/checkout'], except: ['the receipt screen'] }, C);
  const g = [{ lesson: 'L1', kind: 'props', component: 'Chip', props: { size: 'large' }, holds }];
  const at = (file) => guardFindings('<Chip size="large" />', new Set([1]), g, { file }).length;
  assert.deepEqual([at('src/checkout/Pay.vue'), at('src/account/Me.vue'), at('src/checkout/ReceiptScreen.vue')], [1, 0, 0]);
  // A width is read from the media query a value sits in.
  const css = '@media (max-width: 500px) {\n  .chip { color: #abc; }\n}\n@media (min-width: 900px) {\n  .chip { color: #abc; }\n}\n';
  const v = guardFindings(css, all(css), [{ lesson: 'L2', kind: 'value', value: '#abc', component: 'Chip', holds: holdsFrom({ where: ['below 600px'], except: [] }, C) }]);
  assert.deepEqual(v.map((f) => f.line), [2]);
  // Inside another component is read from the tags around it.
  const inside = [{ lesson: 'L3', kind: 'props', component: 'Chip', props: { size: 'large' }, holds: holdsFrom({ except: ['inside Toolbar'] }, C) }];
  assert.deepEqual(guardFindings('<Toolbar>\n  <Chip size="large" />\n</Toolbar>\n<Chip size="large" />', new Set([1, 2, 3, 4]), inside).map((f) => f.line), [4]);
  // Words nobody can see from the code are said, never guessed.
  const words = guardFindings('<Chip size="large" />', new Set([1]), [{ ...g[0], holds: holdsFrom({ except: ['when a person is in a hurry'] }, C) }]);
  assert.match(words[0].text, /Check the place first: it does not hold when a person is in a hurry/);
  assert.deepEqual(appliesAt(null, {}), { yes: true, unsure: [] });
});

test('a value written as itself is read in Vue, React, Angular and Web Components alike', () => {
  const g = [{ lesson: 'L1', kind: 'props', component: 'Chip', props: { size: 'large' } }];
  const n = (t) => guardFindings(t, new Set([1]), g).length;
  for (const t of ['<Chip size="large" />', '<Chip :size="\'large\'" />', '<Chip size={\'large\'} />', '<acme-chip [size]="\'large\'"></acme-chip>', '<button acme-chip size="large"></button>', '<acme-chip size="large"></acme-chip>', 'html`<acme-chip .size=${\'large\'}></acme-chip>`']) assert.equal(n(t), 1, t);
  for (const t of ['<Chip :size="large" />', '<acme-chip [size]="large"></acme-chip>', '<acme-chip .size=${size}></acme-chip>', '<button size="large"></button>']) assert.equal(n(t), 0, t);
});

test('a yes needs a place and its nearest exception, starts where it was said, and is written with both', () => {
  const d = dir();
  recordLesson(d, { what: 'Used <Chip size="large"> in a filter bar', why: 'it pushes the list down' }, { by: 'QA', at: T(1) });
  assert.throws(() => answerProposal(d, 'L1', 'yes', { components: C }), (e) => e.missing.length === 1 && /nearest case where it must not/.test(e.missing[0]));
  const r = answerProposal(d, 'L1', 'yes', { components: C, except: 'the receipt screen', by: 'QA', at: T(2) });
  assert.equal(holdsSaid(r.holds), 'in Chip, but not on the receipt screen', 'the component it was said of, never everywhere');
  const authored = json(d, 'contract.authored.json');
  assert.equal(authored.guards[0].holds.except[0].name, 'receipt');
  assert.deepEqual(authoredShape(authored), [], 'the authored contract knows the shape');
  // A pairing with an exception the check can see is kept as a guard with it.
  recordLesson(d, { what: 'Put a Button inside a Card', why: 'a card is one target' });
  answerProposal(d, 'L2', 'yes', { components: C, except: 'src/settings' });
  const g = guardsOf(json(d, 'contract.authored.json')).filter((x) => x.kind === 'pairing');
  const t = '<Card>\n  <Button />\n</Card>';
  assert.deepEqual([guardFindings(t, all(t), g, { file: 'src/home/A.vue' }).length, guardFindings(t, all(t), g, { file: 'src/settings/A.vue' }).length], [1, 0]);
});

test('a lesson asking the opposite of one kept for the same place is shown beside it, and nothing is written', () => {
  const d = dir();
  recordLesson(d, { what: 'Wrote #abc instead of var(--brand-600)', why: 'the brand moved', component: 'Chip' }, { by: 'QA', at: T(1) });
  answerProposal(d, 'L1', 'yes', { components: C, except: 'the logo', by: 'QA', at: T(1) });
  recordLesson(d, { what: 'Wrote var(--brand-600) instead of #abc', why: 'the old colour is right here', component: 'Chip' }, { by: 'Design lead', at: T(5) });
  const before = readFileSync(join(d, 'contract.authored.json'), 'utf8');
  assert.throws(() => answerProposal(d, 'L2', 'yes', { components: C, except: 'print', by: 'Design lead', at: T(5) }), (e) => {
    assert.equal(e.clash.length, 1);
    assert.match(e.message, /New: var\(--brand-600\) is never written on Chip/);
    assert.match(e.message, /Kept, a lesson \(L1\): #abc is never written on Chip.*QA, 2026-10-01/);
    assert.match(e.message, /--instead-of L1/);
    return true;
  });
  assert.equal(readFileSync(join(d, 'contract.authored.json'), 'utf8'), before);
  assert.equal(readLessonsFile(d).answers.L2, undefined);
  // Narrowed to the case the kept one leaves, both stand.
  placeLesson(d, 'L1', { except: 'the receipt screen', components: C, by: 'QA' });
  assert.equal(readLessonsFile(d).answers.L1.holds.except.length, 2, 'one more exception, never instead of the first');
  answerProposal(d, 'L2', 'yes', { components: C, where: 'the receipt screen', except: 'print', at: T(6) });
  // Or the new one takes its place, and the old one is retired, never lost.
  const e = dir();
  recordLesson(e, { what: 'Used <Chip size="large">', why: 'x is wide' });
  answerProposal(e, 'L1', 'yes', { components: C, except: 'print' });
  recordLesson(e, { what: 'Chip should use the Large size', why: 'people miss the small one', component: 'Chip', rule: 'Always use the `large` size' });
  const facts = { components: { Chip: { props: { size: { options: ['small', 'large'] } } } } };
  assert.throws(() => answerProposal(e, 'L2', 'yes', { components: C, facts, except: 'print' }), /asks the opposite/);
  const r = answerProposal(e, 'L2', 'yes', { components: C, facts, except: 'print', insteadOf: 'L1' });
  assert.deepEqual(r.retired, ['L1']);
  assert.equal(readLessonsFile(e).answers.L1.retired.why, 'replaced by L2');
  assert.equal(guardsOf(json(e, 'contract.authored.json')).length, 0);
});

test('two lessons joined become the one rule the person gave, and the kept one is retired', () => {
  const d = dir();
  recordLesson(d, { what: 'Used <Chip size="large">', why: 'x is wide' });
  answerProposal(d, 'L1', 'yes', { components: C, except: 'print' });
  recordLesson(d, { what: 'A small Chip was missed on a phone', why: 'touch needs room', component: 'Chip' });
  assert.throws(() => answerProposal(d, 'L2', 'yes', { components: C, except: 'print', join: 'L1' }), /one rule that says both/);
  answerProposal(d, 'L2', 'yes', { components: C, except: 'print', join: 'L1', rule: 'Chip is large on a phone and small elsewhere' });
  const a = readLessonsFile(d).answers;
  assert.equal(a.L2.text, 'Chip is large on a phone and small elsewhere.');
  assert.equal(a.L1.retired.why, 'joined into L2');
});

test('a decision that chose what a new lesson forbids is a contradiction too', () => {
  const d = dir();
  recordLesson(d, { what: 'Used <Chip size="large">', why: 'x is wide' });
  const facts = { components: { Chip: { props: { size: { options: ['small', 'large'] } } } } };
  const decisions = decisionsFrom({ layer: [{ component: 'Chip', what: 'Use the Large size', ruledOut: [], why: 'touch', by: 'Design lead', at: '2026-09-01' }] });
  assert.throws(() => answerProposal(d, 'L1', 'yes', { components: C, facts, decisions, except: 'print' }), /Kept, a decision: Use the Large size/);
});

test('a step for one place reaches every agent only once its case comes back or a person widens it', () => {
  const d = dir();
  recordLesson(d, { what: 'Changed a Chip without asking the person first', why: 'it is shared', component: 'Chip' }, { at: T(1) });
  const r = answerProposal(d, 'L1', 'yes', { components: C, except: 'a typo', at: T(2) });
  assert.equal(r.next, 'narrow');
  assert.deepEqual(agentSteps(d), []);
  assert.match(lessonsLines(lessonsView(d, { components: C, now: T(3) })).join('\n'), /not given it until its case comes back/);
  recordLesson(d, { what: 'Changed a Chip without asking the person first', why: 'again' }, { at: T(4) });
  const e = readLessonsFile(d);
  assert.equal(e.lessons.length, 2, 'said of another place, it is another lesson');
  recordLesson(d, { what: 'Changed a Chip without asking the person first', why: 'again', component: 'Chip' }, { at: T(5) });
  assert.match(agentSteps(d)[0], /It holds in Chip, but not in a typo\./);
  // Widened by a person.
  const w = dir();
  recordLesson(w, { what: 'Changed a Chip without asking the person first', why: 'it is shared', component: 'Chip' });
  answerProposal(w, 'L1', 'yes', { components: C, except: 'a typo' });
  placeLesson(w, 'L1', { where: 'everywhere', components: C });
  assert.equal(agentSteps(w).length, 1);
});

test('a one-off guards nothing; a lesson nothing matched for half a year is offered for retirement; a retired one comes back', () => {
  const d = dir();
  recordLesson(d, { what: 'Used <Chip size="large">', why: 'x is wide' }, { at: T(1, 1) });
  answerProposal(d, 'L1', 'no', { components: C, oneOff: true, at: T(1, 1) });
  let v = lessonsView(d, { components: C, now: T(1, 2) });
  assert.equal(v.lessons[0].oneOff, true);
  assert.match(lessonsLines(v).join('\n'), /a one-off/);
  answerProposal(d, 'L1', 'yes', { components: C, except: 'print', at: T(2, 1) });
  assert.equal(lessonsView(d, { components: C, now: T(1, 3) }).counts.retire, 0);
  assert.equal(lessonsView(d, { components: C, now: T(1, 9) }).lessons[0].retireOffer.since, T(2, 1));
  keepLesson(d, 'L1', { at: T(1, 9) });
  assert.equal(lessonsView(d, { components: C, now: T(2, 9) }).counts.retire, 0, 'kept on, the wait starts again');
  retireLesson(d, 'L1', { by: 'QA', at: T(3, 9), why: 'the filter bar is gone' });
  assert.equal(guardsOf(json(d, 'contract.authored.json')).length, 0);
  assert.equal(retiredGuards(json(d, 'contract.authored.json')).length, 1, 'kept, and off');
  assert.equal(readLessonsFile(d).lessons.length, 1);
  assert.equal(decisionsFrom({ lessons: lessonDecisions(lessonsView(d, { components: C, now: T(3, 9) })) })[0].reads, null);
  // Its case written again: a second look, said to nobody mid-edit.
  mkdirSync(join(d, 'src'));
  writeFileSync(join(d, 'src', 'A.vue'), '<Chip size="large" />\n');
  noteAgentEdit(d, { tool_name: 'Write', tool_input: { file_path: join(d, 'src', 'A.vue') } }, ['<Chip size="large" />'], { now: T(9, 9) });
  v = lessonsView(d, { components: C, now: T(9, 9) });
  assert.equal(v.counts.again, 1);
  assert.match(lessonsLines(v).join('\n'), /its case came back on 2026-09-09/);
});

test('a guard is tried on what is already built, before anyone says yes', () => {
  const files = [{ file: 'a.vue', text: '<Chip size="large" />' }, { file: 'proto/b.html', text: '<p>\n<Chip size="large" />', prototype: 'b' }, { file: 'c.vue', text: '<Chip size="small" />' }];
  const t = tryGuard({ kind: 'props', component: 'Chip', props: { size: 'large' } }, files, { holds: holdsFrom({ except: ['proto'] }, C) });
  assert.equal(t.files, 3);
  assert.deepEqual(t.hits.map((h) => `${h.file}:${h.line}`), ['a.vue:1', 'proto/b.html:2']);
});

test('from the terminal: tried, refused on a clash with both shown, settled, narrowed and retired', () => {
  const d = dir();
  writeFileSync(join(d, 'ds-config.json'), JSON.stringify({ writes: { engine: 'ask' } }));
  mkdirSync(join(d, 'contracts')); mkdirSync(join(d, 'src'));
  writeFileSync(join(d, 'contracts', 'catalog.json'), JSON.stringify({ components: { Chip: {}, Card: {} } }));
  writeFileSync(join(d, 'src', 'Home.vue'), '<template>\n  <Chip size="large" />\n</template>\n');
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a, '--by', 'QA'], { cwd: d, encoding: 'utf8', env: { ...process.env, CI: '', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
  const kept = run('--lesson', 'Used <Chip size="large">', '--why', 'it is too wide');
  assert.match(kept.stdout, /it would have flagged 1 place[\s\S]*src\/Home\.vue:2/);
  const yes = run('--lesson-answer', 'L1', 'yes', '--except', 'print');
  assert.equal(yes.status, 0, yes.stdout + yes.stderr);
  assert.match(yes.stdout, /It holds in Chip, but not in print\./);
  run('--lesson', 'A Chip was missed', '--why', 'touch needs room', '--component', 'Chip', '--rule', 'Always write size="large" on Chip');
  const no = run('--lesson-answer', 'L2', 'yes', '--except', 'print');
  assert.equal(no.status, 2, no.stdout);
  assert.match(no.stdout, /asks the opposite of one already kept[\s\S]*NEXT: show the person both/);
  assert.match(run('--lesson-place', 'L1', '--except', 'the receipt screen').stdout, /L1 now holds in Chip, but not in print or on the receipt screen/);
  assert.match(run('--retire', 'L1', '--why', 'the design changed').stdout, /L1 retired/);
  assert.equal(run('--lesson-answer', 'L2', 'yes', '--except', 'print').status, 0);
});
