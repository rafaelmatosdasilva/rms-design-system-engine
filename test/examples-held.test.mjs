// The system's own examples held to its own rules (lib/examples-held.mjs): an invented Acme layer whose pages say one
// thing and show another, in each framework's markup, and every case that must be left alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { layerClashes, limitsIn, goodExamples, clashLines, storyFiles } from '../lib/examples-held.mjs';
import { ruleContext, ruleKey } from '../lib/rule-checks.mjs';

const COMPONENTS = { tileOne: { file: 'src/TileOne.vue', props: { tone: { options: ['calm', 'loud'], from: 'the code' }, title: {} } }, cardTile: { file: 'src/CardTile.vue', props: {} }, actionButton: { file: 'src/ActionButton.vue', props: { label: {} } } };
const ctx = (authored = {}) => ruleContext({ components: COMPONENTS, tokens: ['--acme-old', '--acme-new'], authored, imports: {} });
const page = (name, more = {}) => ({ kind: 'component', layer: 'components', name, id: name, file: `components/${name}.md`, purpose: [], whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections: [], ...more, ...(more.rules ? { rules: more.rules.map((text) => (typeof text === 'string' ? { text } : text)) } : {}) });
const content = (...rules) => page('Content', { kind: 'foundation', layer: 'foundations', file: 'foundations/content.md', rules });
const code = (c, title = 'Usage', lang = 'html') => ({ title, text: `\`\`\`${lang}\n${c}\n\`\`\`` });
const run = (pages, opts = {}, c = ctx()) => layerClashes({ entities: pages }, new Map(pages.filter((p) => COMPONENTS[p.name]).map((p) => [p.name, p])), c, opts);
const kinds = (x) => x.map((c) => c.kind);

test('a good example that uses a word another page rules out is shown beside that rule', () => {
  const found = run([content('Use "sign in", not "log in".'), page('actionButton', { sections: [code('<action-button label="Log in"></action-button>')] })]);
  assert.deepEqual(kinds(found), ['example-wording']);
  assert.deepEqual(found[0].rule, { text: 'Use "sign in", not "log in".', page: 'Content', file: 'foundations/content.md', where: null });
  assert.deepEqual(found[0].example, { text: '<action-button label="Log in"></action-button>', page: 'actionButton', file: 'components/actionButton.md', where: 'Usage' });
});

test('an example that several pages speak against is shown once, and a name keeps its capitals', () => {
  const guide = (name) => page(name, { kind: 'foundation', layer: 'foundations', file: `foundations/${name}.md`, rules: ['Use sentence case.'], purpose: ['How to write the details of an account.'] });
  const shown = (title) => run([guide('Content'), guide('Writing'), page('tileOne', { sections: [code(`<tile-one title="${title}"></tile-one>`)] })]).map((c) => `${c.kind} ${c.rule.page}`);
  assert.deepEqual(shown('Account Details'), ['example-wording Content']);
  assert.deepEqual(shown('Acme Bank'), []);
});

test('the words quoted under a Do are an example, and those under a Don\'t or in a line that says both are not', () => {
  const words = (text, title = 'Labels') => goodExamples(page('actionButton', { sections: [{ title, text }] }), 'actionButton').words.map((w) => w.text);
  assert.deepEqual(words('Do:\n- "Log in"\n\nDon\'t:\n- "Click here"'), ['Log in']);
  assert.deepEqual(words('- "Save order"', 'Do'), ['Save order']);
  assert.deepEqual(words('| Do | Don\'t |\n|---|---|\n| "Save order" | "Click here" |'), ['Save order']);
  assert.deepEqual(words('- Do: write "Sign in" instead of "Log in"'), []);
  assert.deepEqual(words('- "Log in"', 'Don\'t'), []);
  assert.deepEqual(words('Faça:\n- "Guardar"\n\nNão:\n- "Clique aqui"'), ['Guardar']);
});

test('a sample that puts one component inside another is found in every framework, whatever page it is on', () => {
  const rule = page('cardTile', { rules: ['Never put a tileOne inside a cardTile.'] });
  const samples = {
    vue: '<CardTile>\n  <TileOne :title="name" />\n</CardTile>',
    jsx: '<CardTile>\n  <TileOne title={name} />\n</CardTile>',
    angular: '<acme-card-tile>\n  <acme-tile-one [title]="name"></acme-tile-one>\n</acme-card-tile>',
    lit: 'html`<card-tile>\n  <tile-one .title=${name}></tile-one>\n</card-tile>`',
  };
  for (const [lang, c] of Object.entries(samples)) {
    const found = run([rule, page('tileOne', { sections: [code(c, 'Usage', lang)] })]);
    assert.deepEqual(kinds(found), ['example-rule'], lang);
    assert.equal(found[0].says, 'The example puts tileOne inside cardTile.');
  }
});

test('a prop, a value, a token and an import a rule forbids are found, on the rule\'s own page too', () => {
  const on = (rule, c, lang) => run([page('tileOne', { rules: [rule], sections: [code(c, 'Usage', lang)] })]).map((x) => x.says);
  assert.deepEqual(on('tileOne always has a `title`.', '<tile-one tone="calm"></tile-one>'), ['The example leaves out tileOne\'s `title`.']);
  assert.deepEqual(on('Never use `tone="loud"`.', '<TileOne tone="loud" title="x" />'), ['The example sets `tone="loud"` on tileOne.']);
  assert.deepEqual(on('Never write `--acme-old`, use `--acme-new`.', '.tileOne { color: var(--acme-old); }', 'css'), ['The example writes `--acme-old`.']);
  assert.deepEqual(on('Import from `@acme/ui` instead of `@acme/old`.', "import { TileOne } from '@acme/old';", 'js'), ['The example imports from `@acme/old`.']);
});

test('what is no clash: a Don\'t, a condition, a cut sample, a draft, a guard turned down, a count on a screen', () => {
  const nested = '<card-tile><tile-one title="x"></tile-one></card-tile>', never = 'Never put a tileOne inside a cardTile.';
  const on = (rule, section, opts) => kinds(run([page('cardTile', { rules: [rule], sections: [section] })], opts));
  assert.deepEqual(on(never, code(nested)), ['example-rule'], 'found when nothing excuses it');
  assert.deepEqual(on(never, code(nested, 'Don\'t')), []);
  assert.deepEqual(on(never, { title: 'Usage', text: `Incorrect:\n\`\`\`html\n${nested}\n\`\`\`` }), []);
  assert.deepEqual(on(never, code(`<!-- Don't -->\n${nested}\n\n<card-tile></card-tile>`)), []);
  assert.deepEqual(on('Never put a tileOne inside a cardTile when the list is long.', code(nested)), []);
  assert.deepEqual(on('Never put a tileOne inside a cardTile, except in a dialog.', code(nested)), []);
  assert.deepEqual(on({ text: never, draftOf: 'x' }, code(nested)), []);
  assert.deepEqual(on(never, code(nested), { decisions: { [ruleKey('guard', 'cardTile', never)]: { answer: 'no' } } }), []);
  assert.deepEqual(on('cardTile always has a `title`.', code('<card-tile …></card-tile>')), []);
  assert.deepEqual(kinds(run([page('actionButton', { rules: ['At most one actionButton per screen.'], sections: [code('<action-button label="A"/>\n<action-button label="B"/>')] })])), []);
});

test('two limits for the same thing clash, across pages, languages and ways of saying them', () => {
  const two = (a, b) => kinds(run([content(a), page('actionButton', { rules: [b] })]));
  assert.deepEqual(two('Action button labels have at most 3 words.', 'Keep the label under 6 words.'), ['two-limits']);
  assert.deepEqual(two('Action button labels have at most three words.', 'O rótulo tem no máximo 5 palavras.'), ['two-limits']);
  assert.deepEqual(two('Action button labels have at most 3 words.', 'The label has at least 4 words.'), ['two-limits']);
  const one = kinds(run([page('actionButton', { rules: ['The label has up to 20 characters.'], sections: [{ title: 'Content', text: 'The label has no more than 30 characters.' }] })]));
  assert.deepEqual(one, ['two-limits'], 'one page that gives both');
});

test('limits that agree, or are about something else, are left alone', () => {
  const two = (a, b) => kinds(run([content(a), page('actionButton', { rules: [b] })]));
  const first = 'Action button labels have at most 3 words.';
  for (const b of ['Keep the label under 4 words.', 'The label has at least 1 word.', 'The label has at most 20 characters.', 'The title has at most 6 words.', 'On mobile the label has at most 2 words.',
    'The label ideally has at most 2 words.', 'The label has at most 2 words, or 4 in German.', 'The label of a primary one has at most 2 words.']) assert.deepEqual(two(first, b), [], b);
  assert.deepEqual(two('Labels have at most 5 words.', 'The label has at most 3 words.'), [], 'a component narrower than the general line');
  assert.deepEqual(limitsIn('Use it at most 3 times.', { component: 'tileOne' }), []);
});

test('a story file is read too, without the stories named as wrong', async () => {
  const root = tempDir('examples-held-');
  try {
    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src/ActionButton.vue'), '<template><button/></template>');
    writeFileSync(join(root, 'src/ActionButton.stories.ts'), "export default { title: 'Log in/Button' };\nexport const Main = { args: { label: 'Log in' } };\nexport const DontSayThis = { args: { label: 'Log in now' } };\n");
    const stories = await storyFiles(root, COMPONENTS);
    const found = run([content('Use "sign in", not "log in".')], { stories });
    assert.deepEqual(found.map((f) => [f.kind, f.example.file, f.example.text]), [['example-wording', 'src/ActionButton.stories.ts', "label: 'Log in'"]]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('both sides are printed, each with its page, and a long list is cut with what is left', () => {
  const found = run([page('cardTile', { rules: ['Never put a tileOne inside a cardTile.'] }), page('tileOne', { sections: [code('<card-tile><tile-one title="x"/></card-tile>')] })]);
  const text = clashLines(found).join('\n');
  assert.match(text, /The rule {3}"Never put a tileOne inside a cardTile\."  cardTile \(components\/cardTile\.md\) · Rules/);
  assert.match(text, /The example "<card-tile>.*"  tileOne \(components\/tileOne\.md\) · Usage/);
  assert.match(clashLines(Array(25).fill(found[0])).at(-1), /… and 5 more/);
  assert.deepEqual(clashLines([]), []);
});

test('--check-intent shows the clashes and still passes', () => {
  const root = tempDir('examples-held-cli-');
  try {
    writeFileSync(join(root, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: 'theme.css' }, intentLayer: { gitlab: 'https://gitlab.acme.test/ux/layer' } }));
    writeFileSync(join(root, 'theme.css'), ':root { --acme-ink: #111111; }');
    const forms = page('Forms', { kind: 'foundation', layer: 'foundations', file: 'foundations/forms.md', sections: [{ title: 'Do', text: '- "Log in to Acme"' }] });
    writeFileSync(join(root, 'intent-layer.snapshot.json'), JSON.stringify({ entities: [content('Use "sign in", not "log in".'), forms] }));
    const audit = join(dirname(fileURLToPath(import.meta.url)), '..', 'audit.mjs');
    const r = spawnSync(process.execPath, [audit, '--check-intent'], { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '1' } });
    assert.match(r.stdout, /1 place where the guidance says one thing and shows another/, r.stdout + r.stderr);
    assert.equal(r.status, 0, r.stdout);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
