// A state a component's kind usually has and this one has nowhere: asked, never failed, until the team says yes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usualStates, usualSays, stateRuleId, oneKey } from '../lib/usual-states.mjs';
import { codeGrammarOf } from '../lib/code-grammar.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';

const AUDIT = fileURLToPath(new URL('../audit.mjs', import.meta.url));

const of = (name, ...states) => ({ name, has: (s) => states.includes(s) });
const seen = (list) => usualStates(list).map((u) => [u.kind, u.state, u.from, u.items.filter((i) => !i.fits).map((i) => i.component)]);

test('what its kind usually needs is asked of the one that lacks it, and nothing of one that has it', () => {
  assert.deepEqual(seen([of('Button', 'disabled')]), [['button', 'loading', 'usual', ['Button']]]);
  assert.deepEqual(seen([of('Button', 'disabled', 'loading')]), []);
  assert.deepEqual(seen([of('Breadcrumb'), of('Halo')]), [], 'a kind with no usual state is left alone');
});

test('a state most of the same kind have in this system is said to come from the system', () => {
  assert.deepEqual(seen([of('Button', 'disabled', 'loading'), of('IconButton', 'disabled', 'loading'), of('SplitButton', 'disabled')]), [['button', 'loading', 'system', ['SplitButton']]]);
});

test('in the code it is a question, a rule once the team says yes, and gone once it says no', () => {
  const component = { name: 'Button', file: 'src/Button.tsx', text: 'export function Button({ disabled }) { return <button disabled={disabled} className="btn" />; }', api: { props: { disabled: { type: 'boolean' } } } };
  const id = stateRuleId('code', 'button', 'loading');
  const read = (answers = {}) => { const g = codeGrammarOf({ components: [component] }, { answers }); return { rule: g.code.rules.find((r) => r.id === id), asks: g.questions.filter((q) => q.id === id).length }; };
  const open = read();
  assert.deepEqual([open.rule.status, open.rule.says, open.asks], ['decide', 'A button has a loading state', 1]);
  assert.deepEqual(open.rule.toFix.map((x) => x.component), ['Button']);
  assert.equal(read({ [id]: true }).rule.status, 'fix');
  assert.equal(read({ [id]: false }).rule, undefined);
  assert.equal(usualSays({ kind: 'upload', state: 'error' }), 'An upload has an error state');
});

test('in Figma the same question is asked of its properties', async () => {
  const { grammarOf } = await import('../lib/construction-grammar.mjs');
  const bool = { type: 'BOOLEAN' }, id = stateRuleId('figma', 'text input', 'error');
  const read = (properties, answers = {}) => grammarOf({ props: { TextField: { properties } } }, { answers }).figma.rules.find((r) => r.id === id);
  assert.deepEqual([read({ Disabled: bool }).status, read({ Disabled: bool }).says], ['decide', 'A text input has an error state']);
  assert.equal(read({ State: { type: 'VARIANT', variantOptions: ['Default', 'Disabled', 'Error'] } }), undefined);
  assert.equal(read({ Disabled: bool }, { [id]: false }), undefined);
});

test('one component that needs none is left out alone, and a yes takes that back', () => {
  const button = (name) => ({ name, file: `src/${name}.tsx`, text: 'export const X = ({ disabled }) => <button disabled={disabled} className="btn" />;', api: { props: { disabled: { type: 'boolean' } } } });
  const id = stateRuleId('code', 'button', 'loading');
  const rule = (answers) => codeGrammarOf({ components: [button('Button'), button('PlayButton')] }, { answers }).code.rules.find((r) => r.id === id);
  const asks = (answers) => rule(answers)?.toFix.map((t) => t.component);
  assert.deepEqual(asks({}), ['Button', 'PlayButton']);
  assert.deepEqual(asks({ [oneKey(id, 'PlayButton')]: false }), ['Button']);
  assert.equal(rule({ [id]: true, [oneKey(id, 'PlayButton')]: false }).status, 'fix', 'the rule still holds for the rest');
  assert.deepEqual(asks({ [oneKey(id, 'PlayButton')]: true }), ['Button', 'PlayButton']);
  assert.equal(rule({ [oneKey(id, 'PlayButton')]: false, [oneKey(id, 'Button')]: false }), undefined);
  assert.deepEqual([rule({}).perComponent, rule({}).state], [true, 'loading']);
});

test('the command keeps the answer of one component, and names those it can answer for', () => {
  const dir = tempDir('one-state-');
  mkdirSync(join(dir, 'src'), { recursive: true });
  for (const n of ['Button', 'PlayButton']) writeFileSync(join(dir, 'src', `${n}.tsx`), `export interface ${n}Props { disabled?: boolean }\nexport function ${n}({ disabled }: ${n}Props) { return <button disabled={disabled} className="btn" />; }\n`);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ framework: 'react', paths: { components: 'src' } }));
  const id = stateRuleId('code', 'button', 'loading');
  const run = (...a) => spawnSync(process.execPath, [AUDIT, '--construction', id, ...a, '--offline', '--no-publish'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '' } });   // a person's own computer: a pipeline never writes the answer
  const kept = () => JSON.parse(readFileSync(join(dir, 'contract.authored.json'), 'utf8')).construction;
  const no = run('no', '--component', 'play-button');
  assert.equal(no.status, 0, no.stdout + no.stderr);
  assert.match(no.stdout, /PlayButton needs no such state[\s\S]*ask about the others: Button\./);
  assert.deepEqual(kept(), { [oneKey(id, 'PlayButton')]: false });
  const wrong = run('no', '--component', 'Card');
  assert.equal(wrong.status, 2);
  assert.match(wrong.stdout, /Here: Button\./);
  assert.equal(run('yes', '--component', 'PlayButton').status, 0);
  assert.deepEqual(kept(), { [oneKey(id, 'PlayButton')]: true });
});

test('the Rules panel says the state to give, and takes the answer of one component alone', () => {
  const js = readFileSync(new URL('../templates/control-center/js/07-second-in-the-list.js', import.meta.url), 'utf8');
  const src = js.slice(js.indexOf('var noneOf = function (r) {'), js.indexOf('var applyAll = function (r) {'));
  const noneOf = new Function('comps', 'cmd', `${src}; return noneOf;`)((r) => r.toFix.map((t) => t.component), 'engine');
  const r = (status, ...names) => ({ id: 'x', says: 'A button has a loading state', status, toFix: names.map((component) => ({ component })) });
  assert.match(noneOf(r('decide', 'PlayButton')), /^PlayButton needs none[\s\S]*Run engine --construction x no --component PlayButton\.$/);
  assert.match(noneOf(r('decide', 'Button', 'PlayButton')), /Ask me which ones[\s\S]*Then ask me if the rest should have it/);
  assert.doesNotMatch(noneOf(r('fix', 'Button', 'PlayButton')), /the rest/, 'already answered for the rest');
  assert.match(js, /r\.perComponent \? 'Give ' \+/);
});
