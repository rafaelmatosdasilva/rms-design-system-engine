// A web component's tag held to its own component (tag-use.mjs): a tag, an option or a value the system does not have is
// said, whatever framework writes the markup, and what only the running code knows is left alone. Invented names only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { factsOf, optionWords, tagFacts, tagFindings, tagsIn } from '../lib/tag-use.mjs';
import { contractsByFile } from '../lib/sign-off.mjs';
import { evalConformance, usesComponent } from '../lib/eval-check.mjs';
import { editTruth, editFindings } from '../lib/edit-check.mjs';
import { errorOrGap } from '../lib/error-or-gap.mjs';
import { tempDir } from './helpers.mjs';

const TILE = "class Tile { render() { return this.shape + el.getAttribute('data-x') } } // tone, label or caption\n";
const FACTS = tagFacts([
  { name: 'tile', tag: 'x-tile', props: { tone: { type: 'enum', values: ['calm', 'loud'] }, 'is open': { codeName: 'isOpen', type: 'boolean' }, label: { type: 'string' } }, source: () => TILE },
  { name: 'row', tag: 'x-row', props: { tone: { type: 'enum', values: ['wide'] } } },
  { name: 'plain', tag: 'x-plain', props: {} },
  { name: 'Card', tag: 'Card', props: {} },
]);
const said = (text, o) => tagFindings(text, FACTS, o).map((f) => [f.line, f.kind, f.found, f.want]);

test('each option is held to the component its tag names, never to any component with an option of that name', () => {
  assert.equal(FACTS.has('card'), false, 'a framework component is not a tag of the system');
  assert.deepEqual(said('<x-tile tone="calm"></x-tile>\n<x-row tone="calm"></x-row>'), [[2, 'prop value', 'tone="calm"', null]], 'a value another component takes is not one of this one');
  assert.deepEqual(said('<x-tile\n  tone="Loud"\n  labell="Hi">'), [[2, 'prop value', 'tone="Loud"', 'tone="loud"'], [3, 'prop name', 'labell', 'label']]);
  assert.deepEqual(said('<x-tyle></x-tyle><x-calendar></x-calendar><other-thing></other-thing>'), [[1, 'component', '<x-tyle>', '<x-tile>'], [1, 'component', '<x-calendar>', null]], 'only the system\'s own prefix is judged');
  assert.deepEqual(said('<x-calendar></x-calendar>', { unknownTags: false }), [], 'in a product, a tag near none of them may be its own');
  assert.deepEqual(said("customElements.define('x-calendar', C)\n<x-calendar></x-calendar>"), [], 'one the file itself makes');
});

test('what the markup cannot say is left alone, in every framework', () => {
  for (const [name, text] of Object.entries({
    React: '<x-tile tone={kind} isOpen={open} onClick={go} className="a" key="b" />',
    Vue: '<x-tile :tone="kind" v-if="on" @click="go" :is-open.prop="open"></x-tile>',
    Angular: '<x-tile [tone]="kind" [attr.aria-label]="t" (click)="go()" #tile *ngIf="on" is-open></x-tile>',
    'Web Components': '<x-tile tone=${kind} ?isopen=${open} .label=${t} @click=${go} slot="a" data-x="1" aria-label="t" shape="round"></x-tile>',
  })) assert.deepEqual(said(text), [], name);
  for (const [name, text] of Object.entries({ React: '<x-tile caption={t} />', Vue: '<x-tile :caption="t" />', Angular: '<x-tile [caption]="t"></x-tile>', 'Web Components': '<x-tile .caption=${t}></x-tile>' })) assert.deepEqual(said(text), [[1, 'prop name', 'caption', null]], `${name}: named only in a comment of its code`);
  assert.deepEqual(said('<x-plain anything="1"></x-plain><!-- <x-tile tone="no"> -->'), [], 'no option read, and a comment');
});

test('the evaluation counts a component by its tag, made in markup or by a script, and never an element of HTML', () => {
  assert.deepEqual(tagsIn("document.createElement('x-tile')").map((u) => [u.tag, u.script]), [['x-tile', true]]);
  assert.ok(usesComponent("el = document.createElement('x-tile')", 'tile', null, 'x-tile'));
  assert.ok(!usesComponent('<tile>', 'tile', null, 'x-tile'));
  assert.ok(!usesComponent('<button>Go</button><table></table>', 'button') && !usesComponent('<table></table>', 'table'), 'the browser\'s own');
  for (const own of ['<Button>', '<ds-button>', '<DsButton />']) assert.ok(usesComponent(own, 'button'), own);
  const r = evalConformance('<x-tile tone="big"></x-tile><x-row></x-row><x-made></x-made>', { cssVars: [], tags: FACTS }, { component: 'tile' });
  assert.deepEqual(r.violations.map((v) => v.type).sort(), ['unknown-component', 'wrong-value']);
  assert.deepEqual([r.metrics.dsTagsUsed, r.metrics.wrongUses], [2, 2]);
  assert.ok(evalConformance('<div>', { tags: FACTS }, { component: 'tile' }).violations.some((v) => v.type === 'avoided-component'));
});

test('a variable the candidate declares for itself is not one it invented, and its value is still judged', () => {
  const types = (css) => evalConformance(css, { cssVars: ['--x-gap'] }).violations.map((v) => v.type);
  assert.deepEqual(types('.a { --dot: calc(var(--x-gap) * 2); width: var(--dot) }'), []);
  assert.deepEqual(types('.a { --dot: 48px; width: var(--dot) }'), ['raw-dimension']);
  assert.deepEqual(types('.a { width: var(--dot) }'), ['invented-var']);
});

test('an edit to a product is told, with the options the component takes', () => {
  const root = tempDir('tag-use-'), put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), typeof t === 'string' ? t : JSON.stringify(t)); };
  put('lib/tile.js', TILE);
  put('contracts/tile.contract.json', { name: 'tile', source: { code: { tag: 'x-tile', file: 'lib/tile.js' } } });
  put('contracts/row.contract.json', { name: 'row', source: { code: { tag: 'x-row', file: 'lib/row.js' } } });
  put('contracts/catalog.json', { components: { tile: { props: { tone: { type: 'enum', values: ['calm', 'loud'] } } }, row: { props: { tone: { type: 'enum', values: ['wide'] } } } } });
  put('ds-config.json', {});
  assert.deepEqual([...factsOf(root, {}, contractsByFile(root, {})).keys()].sort(), ['x-row', 'x-tile']);
  const truth = editTruth(root, {}), text = '<x-tyle></x-tyle>\n<x-row tone="calm"></x-row>\n<x-tile caption="a"></x-tile>\n<x-own></x-own>';
  const got = editFindings(text.split('\n'), text, { truth: truth.truth ?? truth, ...truth, file: 'page.html' }).filter((f) => /tag|prop/.test(f.kind ?? ''));
  assert.deepEqual(got.map((f) => [f.line, f.kind]), [[1, 'unknown-tag'], [2, 'prop-value'], [3, 'prop-name']]);
  assert.deepEqual(got.map((f) => errorOrGap(f.text, f.kind)), [{ ds: 'error', use: 'x-tile' }, { ds: 'unsure', use: 'one of wide' }, { ds: 'unsure', use: 'one of tone' }]);
});

test('an index names an option with the values it takes, and leaves a long list to the component\'s file', () => {
  assert.deepEqual([optionWords('size', ['s', 'm']), optionWords('open', ['true', 'false']), optionWords('label', null), optionWords('n', Array.from({ length: 31 }, (_, i) => i))], ['size (s, m)', 'open', 'label', 'n (one of 31 values, in its file)']);
});

test('for a system read from its code alone, the index an agent in the repository reads names every token', async () => {
  const { buildLlms } = await import('../lib/contract-gen.mjs'), { codeTokensOf } = await import('../lib/control-center-data.mjs'), { tokensPage } = await import('../lib/control-center-machine.mjs');
  const vars = await codeTokensOf({}, ['theme.css', 'https://example.com/a.css'], () => ':root { --x-ink: #111111; --x-text: var(--x-ink); --x-gap: 8px }');
  const page = tokensPage({ allVars: vars }, { from: "the system's own code" });
  for (const n of ['--x-ink', '--x-text', '--x-gap']) assert.ok(page.includes(`| ${n} |`), n);
  assert.match(page, /from the system's own code/);
  assert.match(buildLlms([], {}, 0, null, { codeTokens: 3 }), /\[tokens\.md\]\(\.\/tokens\.md\) - the 3 tokens the code declares/);
  assert.match(buildLlms([], {}, 5, null, { codeTokens: 0 }), /\[tokens\.json\]/);
});
