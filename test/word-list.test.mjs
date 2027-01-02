// A team's words kept as a table: each row a rule with its condition, held where a check can read it and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readMarkdown } from '../lib/doc-source-markdown.mjs';
import { readDsds } from '../lib/doc-source-dsds.mjs';
import { contentGuidance, copyCheck, copyFindings, copyNotes } from '../lib/content-guidance.mjs';
import { conditionOf, heldOn, isWordList, offerRow, wordWays } from '../lib/word-list.mjs';
import { tablesIn } from '../lib/doc-tables.mjs';
import { wordsView } from '../lib/words-page.mjs';

const layer = (table, { page = 'foundations/voice.md', title = 'Voice and tone', head = 'Vocabulary' } = {}) => ({ entities: readMarkdown(new Map([[page, `# ${title}\n\n## ${head}\n\nThe words Fjord uses.\n\n${table}\n`]]), { paths: [], root: '' }).entities });
const on = (text, more = {}) => ({ text, component: 'Text', role: 'text', ...more });
const button = (text) => on(text, { component: 'Button', role: 'button' });
const link = (text) => on(text, { component: 'Link', role: 'button' });
const error = (text) => on(text, { component: 'Alert', role: 'error' });
const held = (rules, t) => copyFindings([t], rules).length, noted = (rules, t) => copyNotes([t], rules).length;

const EN = `| Word | Use | Instead | Notes |
|---|---|---|---|
| log in | Avoid | sign in | |
| sign in | Prefer | | |
| utilise | Avoid | use | On screens. Fine in documentation |
| setup | Avoid | set up | As a verb |
| fatal | Avoid | | Only for serious errors |
| simply | Take care | | It can sound dismissive |
| whitelist | Avoid | allowlist | When talking to partners |`;

test('a row of a word list is a rule, with what to say instead and its condition', () => {
  const { rules, unread } = contentGuidance(layer(EN));
  assert.deepEqual(rules.map((r) => [r.stance, r.words.join(), r.use, r.when && (r.when.read ? { in: r.when.in, except: r.when.except } : 'unread')]), [
    ['avoid', 'log in', 'sign in', null], ['prefer', 'sign in', null, null],
    ['avoid', 'utilise', 'use', { in: [{ on: 'place', is: 'interface' }], except: [{ on: 'place', is: 'documentation' }] }],
    ['avoid', 'setup', 'set up', { in: [{ on: 'as', is: 'verb' }], except: null }],
    ['avoid', 'fatal', null, { in: null, except: [{ on: 'error', is: 'serious' }] }],
    ['care', 'simply', null, null], ['avoid', 'whitelist', 'allowlist', 'unread']]);
  assert.equal(rules[2].when.said, 'On screens. Fine in documentation', 'the condition stays in the team\'s words');
  assert.deepEqual(unread.map((u) => u.text), ['The words Fjord uses.'], 'a row read as a rule is not said to be unread');
});

test('a word kept for some places is shown as one to take care with, and is held everywhere else', () => {
  const { rows } = wordsView(layer(EN)), of = (w) => rows.find((r) => r.words.includes(w))?.stance;
  assert.deepEqual(['fatal', 'utilise', 'setup', 'log in'].map(of), ['care', 'avoid', 'avoid', 'avoid']);
  assert.equal(held(contentGuidance(layer(EN)).rules, on('A fatal mistake in chess')), 1);
});

test('a word is held where its condition says, and nowhere else', () => {
  const { rules } = contentGuidance(layer(EN));
  assert.equal(held(rules, button('Log in')), 1);
  assert.equal(held(rules, button('Sign in')), 0);
  assert.equal(held(rules, on('Utilise the filters')), 1, 'on a screen');
  assert.equal(held(rules, on('Utilise the filters', { place: 'documentation' })), 0, 'in documentation');
  assert.equal(held(rules, button('Setup')), 1, 'an action');
  assert.equal(held(rules, on('To setup your account, add a card')), 1);
  assert.equal(held(rules, on('Your setup is ready')), 0, 'a thing');
  assert.equal(noted(rules, on('Your setup is ready')), 0);
  assert.equal(noted(rules, on('Fjord setup guide')), 1, 'its words alone do not say which, so a person decides');
  assert.equal(held(rules, on('A fatal mistake in chess')), 1);
  assert.equal(held(rules, error('Fatal: the disk is gone')), 0, 'an error may be a serious one');
  assert.equal(noted(rules, error('Fatal: the disk is gone')), 1);
});

test('a condition no check can read, and a word to take care with, are notes and never errors', () => {
  const r = copyCheck(layer(EN), [on('Add them to the whitelist'), on('Simply press Enter')]);
  assert.deepEqual(r.findings, []);
  assert.equal(r.notes.length, 2);
  const said = r.lines.join('\n');
  assert.match(said, /held to 4 rules/, 'only the rows a check holds are counted');
  assert.match(said, /ℹ️ {2}"Add them to the whitelist" says "whitelist".*When talking to partners/);
  assert.match(said, /take care with.*It can sound dismissive/);
  assert.doesNotMatch(said, /❌|NEXT/);
});

test('the columns come in any order, in Portuguese too', () => {
  const { rules } = contentGuidance(layer(`| Notas | Em vez disso | Estado | Palavra |
| --- | --- | --- | --- |
| | iniciar sessão | Evitar | fazer login |
| Como verbo | configurar | Evitar | setup |
| Só para erros graves | | Evitar | fatal |
| Pode soar brusco | | Usar com cuidado | simplesmente |
| Quando o cliente é novo | conta | Evitar | dossier |
| | | Preferir | guardar |`, { title: 'Voz e tom', head: 'Palavras' }));
  assert.deepEqual(rules.map((r) => [r.stance, r.words[0], r.use, r.when?.read ?? null]), [
    ['avoid', 'fazer login', 'iniciar sessão', null], ['avoid', 'setup', 'configurar', true], ['avoid', 'fatal', null, true],
    ['care', 'simplesmente', null, null], ['avoid', 'dossier', 'conta', false], ['prefer', 'guardar', null, null]]);
  assert.equal(held(rules, button('Fazer login')), 1);
  assert.equal(held(rules, error('Erro fatal')), 0);
  assert.equal(held(rules, on('Abrir dossier')), 0);
  assert.equal(noted(rules, on('Abrir dossier')), 1);
});

test('a list of two columns, and one whose word to say comes first', () => {
  const two = contentGuidance(layer('| Avoid | Say instead |\n|---|---|\n| log in, login | sign in |\n| e-mail | email |')).rules;
  assert.deepEqual(two.map((r) => [r.avoid, r.use]), [[['log in', 'login'], 'sign in'], [['e-mail'], 'email']]);
  const first = contentGuidance(layer('| Use | Not | Why |\n|---|---|---|\n| sign in | log in | We open a session |')).rules;
  assert.deepEqual(first.map((r) => [r.avoid, r.use, r.when, r.note]), [[['log in'], 'sign in', null, 'We open a session']], 'a reason is no condition');
  const open = contentGuidance(layer('Word | Status | Instead\n--- | --- | ---\nlog in | ❌ | sign in\nabort | ❌ Avoid on buttons | cancel')).rules;
  assert.equal(open.length, 2, 'a table with no marks at its ends');
  assert.equal(held(open, button('Abort')), 1);
  assert.equal(held(open, link('Abort')), 0);
});

test('a table about something else is never a list of words', () => {
  for (const [t, title = 'Voice and tone'] of [
    ['| Token | Use | Instead |\n|---|---|---|\n| color-red | Avoid | color-danger |'],
    ['| Component | Status | Notes |\n|---|---|---|\n| Button | Avoid | On screens |'],
    ['| Token | Word | Use |\n|---|---|---|\n| surface | background | Avoid |'],
    ['| Property | Use | Default |\n|---|---|---|\n| size | Avoid | medium |'],
    ['| Do | Don\'t |\n|---|---|\n| Be clear | Be clever |'],
    ['| Term | Meaning |\n|---|---|\n| Ledger | The list of every payment |'],
    ['| Channel | Tone | Example |\n|---|---|---|\n| Email | Warm | Hello |'],
    ['| Use | Avoid |\n|---|---|\n| Short sentences that say one thing each and stop. | Long sentences that go on and on, with many parts. |'],
    ['| Use | Avoid |\n|---|---|\n| 8px | 7px |\n| 16px | 15px |', 'Spacing'],
    ['| Term | Use |\n|---|---|\n| Ledger | The payments page |\n| Quay | The home page |'],
    ['| Avoid | Use |\n|---|---|\n| Jargon | Everyday words |\n| Passive voice | Active voice |'],
    ['| Avoid | Instead |\n|---|---|\n| Two primary buttons | One primary button |', 'Layout'],
  ]) {
    const { rules, lists } = contentGuidance(layer(t, { title, head: 'Guidance' }));
    assert.deepEqual([rules, lists], [[], undefined], t);
  }
});

test('a component\'s own list holds for that component alone', () => {
  const { rules } = contentGuidance(layer('| Word | Use | Instead |\n|---|---|---|\n| OK | Avoid | save |', { page: 'components/dialog.md', title: 'Dialog' }));
  assert.equal(rules[0].of, 'Dialog');
  assert.equal(held(rules, on('OK', { component: 'AcmeDialog' })), 1);
  assert.equal(held(rules, button('OK')), 0);
});

test('a DSDS page keeps its table, and a component\'s page reads it a line a row', async () => {
  const body = 'Words.\n\n| Word | Use | Instead |\n|---|---|---|\n| log in | Avoid | sign in |\n| abort | Avoid | cancel |';
  const doc = (kind, name) => ({ [kind === 'component' ? 'components' : 'foundations']: [{ kind, identifier: name.toLowerCase(), name, documentBlocks: [{ kind: 'sections', items: [{ title: 'Vocabulary', body }] }] }] });
  const { entityView } = await import('../lib/doc-source-dsds.mjs');
  const view = entityView(doc('foundation', 'Voice').foundations[0], 'voice.dsds.json', 'foundations');
  const { rules, unread } = contentGuidance({ entities: [view] });
  assert.deepEqual(rules.map((r) => r.words[0]), ['log in', 'abort']);
  assert.equal(rules[0].section, 'Vocabulary');
  assert.deepEqual(unread.map((u) => u.text), ['Words.']);
  const comp = entityView(doc('component', 'Dialog').components[0], 'dialog.dsds.json', 'components');
  assert.deepEqual(comp.rules.map((r) => r.text), ['Vocabulary: Words.', 'Vocabulary: log in: Avoid · sign in', 'Vocabulary: abort: Avoid · cancel']);
  assert.ok(readDsds);
});

test('a drafted row is not the team\'s word yet, and a row with no word to hold is said to be unread', () => {
  const { rules, unread } = contentGuidance(layer('| Word | Use | Instead |\n|---|---|---|\n| **Draft:** log in | Avoid | sign in |\n| abort | Avoid | cancel |\n| kill | Maybe one day | stop |\n| end | Avoid | finish |'));
  assert.deepEqual(rules.map((r) => r.words[0]), ['abort', 'end']);
  assert.ok(unread.some((u) => /^kill/.test(u.text)));
  assert.ok(!unread.some((u) => /log in/.test(u.text)), 'a draft is for the team to approve, not a row nothing could read');
});

test('a condition is read whole or not at all', () => {
  const c = (t, o) => { const r = conditionOf(t, o); return r && (r.read ? [r.in?.map((x) => x.is) ?? null, r.except?.map((x) => x.is) ?? null] : 'unread'); };
  assert.deepEqual(c('Use only in documentation'), [null, ['documentation']]);
  assert.deepEqual(c('On buttons and links'), [['button', 'link'], null]);
  assert.deepEqual(c('As a verb, not as a noun'), [['verb'], ['noun']]);
  assert.deepEqual(c('Do not use as a verb'), [['verb'], null]);
  assert.deepEqual(c('Not on screens'), [['interface'], null]);
  assert.equal(c('Only on buttons'), 'unread', 'avoided only there, or fine only there: nobody can tell');
  assert.equal(c('On buttons, when the plan is free'), 'unread');
  assert.equal(c('It sounds formal'), null, 'a reason');
  assert.deepEqual(c('Fine in documentation'), [null, ['documentation']]);
  assert.deepEqual(c('Only on buttons', { stance: 'prefer' }), [null, ['button']]);
  assert.equal(heldOn({ avoid: ['x'], words: ['x'], when: null }, on('x'), 'x'), true);
});

test('a word the products say in two ways, and the list does not hold, is offered as a row of the team\'s table', () => {
  const say = (text, n, product) => Array.from({ length: n }, () => ({ ...on(text), product }));
  const texts = [...say('Your e-mail', 2, 'Harbor'), ...say('Work email', 5, 'Fjord'), ...say('Log in', 3, 'Harbor'), ...say('Sign in', 4, 'Fjord'), ...say('Set up your account', 3, 'Fjord'), ...say('Your setup', 3, 'Harbor')];
  const ways = wordWays(texts, []);
  assert.deepEqual(ways.map((w) => w.ways.map((x) => x.text)), [['email', 'e-mail'], ['sign in', 'log in']], 'set up, and a setup, are both right');
  assert.deepEqual(wordWays(texts, contentGuidance(layer(EN)).rules).map((w) => w.ways[0].text), ['email'], 'what the list holds is not offered');
  const [list] = contentGuidance(layer(EN)).lists;
  assert.equal(offerRow(list.table, list.columns, ways[0]).row, '| e-mail | Avoid | email |  |');
  const verb = wordWays([...say('Set up your account', 3), ...say('Setup your account', 2)], []);
  assert.equal(offerRow(list.table, list.columns, verb[0]).row, '| setup | Avoid | set up | As a verb |');
});

test('tables are read with their head, an empty cell kept', () => {
  assert.deepEqual(tablesIn('## Words\n| a | b |\n|---|---|\n| x | |\n\n```\n| no | no |\n| a | b |\n```'), [{ title: 'Words', columns: ['a', 'b'], rows: [['x', '']] }]);
  assert.equal(isWordList({ columns: ['Word', 'Use'], rows: [['log in', 'Avoid']] }), true);
});
