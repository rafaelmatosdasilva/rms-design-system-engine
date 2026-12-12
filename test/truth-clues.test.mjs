// The clues to which side came first (truth-clues.mjs): facts shown while the team has not said which source is right,
// never a suggestion, and each part not read said as not read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundedPairs, propsFromDrift, offPatternNames, modeBorrowed, copiedByHand, undeclaredCount, inventedCount, cluesOf, clueLines } from '../lib/truth-clues.mjs';
import { lookReport } from '../lib/first-look.mjs';

test('a value rounded to a whole pixel reads as the copy; two whole values or a real change tell nothing', () => {
  const r = roundedPairs([
    { token: 'space/md', figma: '14px', css: '13.5px' },
    { token: 'radius/s', figma: '3.75px', css: '4px' },
    { token: 'space/lg', figma: '16px', css: '24px' },
    { token: 'space/xl', figma: '16px', css: '17px' },
    { token: 'color/bg', figma: '#ffffff', css: '#fafafa' },
    { token: 'space/xs', figma: '4px' },
  ]);
  assert.deepEqual(r.map((x) => [x.token, x.copy]), [['space/md', 'figma'], ['radius/s', 'code']]);
});

test('props the code has and Figma does not are summed from the drift records, one component each', () => {
  const recs = [
    { check: 'Code → design drift', component: 'chip', evidence: 'chip: 4 (a, b, c, d)' },
    { check: 'Code → design drift', component: null, evidence: 'card: 2 (x, y)' },
    { check: 'Token values', component: 'chip', evidence: 'chip: 9 things' },
  ];
  assert.deepEqual(propsFromDrift(recs), { props: 6, components: 2 });
});

test('the lines are facts only: no side is suggested, and what was not read is said as not read', () => {
  const c = cluesOf({ onlyFigma: 3, onlyCode: 1, codeProps: { props: 6, components: 2 }, codeFirst: null,
    rounded: [{ token: 'space/md', figma: '14px', css: '13.5px', copy: 'figma' }] });
  const t = clueLines(c).join('\n');
  assert.match(t, /^🔎 What the audit shows about each side:$/m);
  assert.match(t, /3 components only in Figma, 1 only in the code/);
  assert.match(t, /The code has 6 props Figma does not, in 2 components/);
  assert.match(t, /1 token value in Figma reads as the code's, rounded \(space\/md: Figma 14px, the code 13\.5px\)/);
  assert.match(t, /Not read: which token values the code changed/);
  assert.match(t, /Not read: which side had each component first/);
  assert.doesNotMatch(t, /is right|we suggest|probably/i);
  assert.match(clueLines(cluesOf({ onlyFigma: 0, onlyCode: 0, codeFirst: { changed: 0 } })).join('\n'), /Nothing yet that shows which side leads/);
});

test('the first look shows the clues only while the team has not chosen', () => {
  const records = [{ check: 'Token values', component: 'chip', evidence: 'chip: Figma 14px, the code writes 13.5px', difference: true, verdict: 'fails' }];
  const clues = cluesOf({ onlyFigma: 2, onlyCode: 0, codeFirst: { changed: 5, since: '2026-12-01' } });
  const open = lookReport(records, { project: 'acme', sources: { figma: true, code: true }, clues });
  assert.match(open.lines.join('\n'), /5 token values changed in the code since Figma was last read \(2026-12-01\)/);
  assert.match(open.markdown, /## What the audit shows about each side/);
  const chosen = lookReport(records, { project: 'acme', sources: { figma: true, code: true }, truth: { truth: 'code', decided: true }, clues });
  assert.doesNotMatch(chosen.lines.join('\n') + chosen.markdown, /What the audit shows about each side/);
});

test("names off the system's pattern are counted on the side the check says to rename them", () => {
  const recs = [
    { check: 'Component props match Figma', evidence: 'chip property "Content" is named differently from the rest of the system: rename it "content" in Figma (9 of 10 are camelCase)' },
    { check: 'Component props match Figma', evidence: 'card property "is_open" is named differently from the rest of the system: rename it "isOpen" in the code (9 of 10 are camelCase)' },
    { check: 'Component props match Figma', evidence: 'chip: Figma has "size", the code does not' },
  ];
  assert.deepEqual(offPatternNames(recs), { figma: 1, code: 1 });
});

test('a mode the code fills with another mode\'s value is found only where Figma holds the mode\'s own', () => {
  const result = {
    passVars: [{ token: 'border', mode: 'light', value: '#0037fa' }, { token: 'bg', mode: 'light', value: '#ffffff' }],
    fail: [
      { token: 'border', mode: 'Dark', figma: '#7594ff', css: '#0037FA' },
      { token: 'bg', mode: 'Dark', figma: '#111111', css: '#222222' },
      { token: 'gap', mode: '-', figma: '8px', css: '6px' },
      { token: 'x', mode: 'Dark', issue: 'CSS var not declared in token CSS' },
    ],
  };
  assert.deepEqual(modeBorrowed(result), { values: 1, modes: ['Dark'] });
  assert.equal(undeclaredCount(result), 1);
  assert.equal(inventedCount([{ check: 'No invented CSS variables', evidence: '--x' }, { check: 'Clean CSS' }]), 1);
});

test('raw values copied by hand count only in the library\'s own folder', () => {
  const text = ['/a/proj/src/components/library/Chip.vue:12:  gap: 16px;', '/a/proj/src/views/Demo.vue:3:  color: #000;', 'a header line'].join('\n');
  assert.equal(copiedByHand(text, 'src/components/library'), 1);
  assert.equal(copiedByHand(text, null), 2);
});

test('the facts are laid out by kind, activity shows counts and never a name, and each part not read says so', () => {
  const c = cluesOf({ onlyFigma: 46, onlyCode: 5, offPattern: { figma: 67, code: 0 }, undeclared: 955, invented: 20,
    modeBorrowed: { values: 17, modes: ['Dark'] }, copiedByHand: 598,
    figmaActivity: { since: '2026-11-13T09:51:17Z', versions: 67, last: '2026-11-20T09:48:38Z' }, codeActivity: { since: '2026-11-13T09:51:17Z', commits: 4, last: '2026-11-19T10:00:00Z' },
    productUse: { files: 40, using: 31 }, codeConnect: true });
  const t = clueLines(c).join('\n');
  assert.match(t, /Names and structure\n {3}• 46 components only in Figma, 5 only in the code\.\n {3}• Names off the system's own pattern: 67 in Figma, 0 in the code\./);
  assert.match(t, /Values and behaviour\n {3}• 955 Figma variables the code does not declare; 20 variables the code declares with no Figma token\./);
  assert.match(t, /17 values in the code's Dark mode are another mode's, where Figma has its own/);
  assert.match(t, /598 raw values in the code's components equal a Figma variable's value, written by hand/);
  assert.match(t, /Since 2026-11-13: Figma saved 67 times, last on 2026-11-20; the code's components changed in 4 commits, last on 2026-11-19\./);
  assert.match(t, /31 product files of 40 use the system's components/);
  assert.match(t, /linked to their code \(Code Connect\)/);
  assert.match(t, /Not read: which token values the code changed/);
  assert.doesNotMatch(t, /how often the code changed|whether the products use/);
  assert.doesNotMatch(t, /is right|we suggest|probably/i);
});
