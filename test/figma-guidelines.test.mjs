// figma-guidelines.test.mjs - a Figma library's own guideline files read as one more source of the intent layer
// (doc-source-figma.mjs): the answers an agent saves from Figma's MCP server, each file matched to what it covers in
// every framework alike, the changes not yet published, the pages beside another source's and where the two disagree,
// the commands, the route, and a terminal with no agent. An invented system (Northwind).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixture } from './helpers.mjs';
import { figmaGuidelinesConfig, answerOf, readAnswers, placeOf, figmaGuidelinesSnapshot, importAnswers, importLines, agentSteps, CAPTURE_DIR } from '../lib/doc-source-figma.mjs';
import { configuredSources, syncSources, readIntentLayer, matchComponents, systemNames, codeFilesOf } from '../lib/intent-layer.mjs';
import { checkedLayer, sourceDisagreements } from '../lib/intent-truth.mjs';
import { nextStep, runSession, FIGMA_AGENT_HOW, FIGMA_HOW } from '../lib/terminal-session.mjs';
import { route } from '../lib/route.mjs';

const ENGINE = fileURLToPath(new URL('..', import.meta.url));
const KEY = 'NwLib0123456789abcdefGH';
const LINK = `https://www.figma.com/design/${KEY}/Northwind-Library`;

const BUTTON = '# Button\n\nStarts an action.\n\n## When to use\n\n- For the main action of a form.\n\n## When not to use\n\n- To go to another page: use a link.\n';
const published = (files) => ({ version: 'published', files: files.map(([name, content]) => ({ name, content })), notReturned: [] });
const latest = (files, more = {}) => ({ version: 'latest', versionToken: 'v7', hasUnpublishedChanges: true, files: files.map(([name, content]) => ({ name, content })), notReturned: [], ...more });

test('config: true reads the system\'s own Figma file, a link or a key another library\'s, a branch its main file', () => {
  assert.deepEqual(figmaGuidelinesConfig({ figmaGuidelines: true, figmaFileKey: KEY }), { fileKey: KEY, url: `https://www.figma.com/design/${KEY}`, out: 'figma-guidelines.snapshot.json' });
  assert.equal(figmaGuidelinesConfig({ figmaGuidelines: LINK }).fileKey, KEY);
  assert.equal(figmaGuidelinesConfig({ figmaGuidelines: `https://www.figma.com/design/${KEY}/branch/Br0123456789abcdefghij/x` }).fileKey, KEY, 'the guidelines are the library\'s, not a branch\'s');
  assert.equal(figmaGuidelinesConfig({ figmaGuidelines: { file: KEY, out: 'docs/figma.json' } }).out, 'docs/figma.json');
  assert.equal(figmaGuidelinesConfig({ figmaGuidelines: true }), null, 'no Figma file to read');
  assert.equal(figmaGuidelinesConfig({ figmaGuidelines: 'not a key' }), null);
  assert.equal(figmaGuidelinesConfig({}), null);
});

test('the answers: as the tool gave them or wrapped in an MCP result, published as the guidance, what is not published named', () => {
  assert.equal(answerOf('not json'), null);
  assert.equal(answerOf({ content: [{ type: 'text', text: JSON.stringify(published([['a.md', 'A']])) }] }).files.length, 1);
  const list = { version: 'published', files: [{ name: 'button.md', sizeBytes: 10 }, { name: 'chip.md', sizeBytes: 9 }, { name: 'gone.md', sizeBytes: 3 }] };
  const r = readAnswers([
    JSON.stringify(list),
    published([['button.md', BUTTON], ['gone.md', '# Gone\n']]),
    { content: [{ type: 'text', text: JSON.stringify(latest([['button.md', BUTTON + '\nChanged.\n'], ['field.md', '# Field\n']])) }] },
    latest([], { files: [], notReturned: [{ name: 'secret.md', reason: 'too large' }] }),
  ]);
  assert.equal(r.version, 'published');
  assert.equal(r.pages.get('button.md'), BUTTON, 'the published text is the guidance');
  assert.deepEqual(r.unpublished, { changed: ['button.md'], added: ['field.md'], removed: ['gone.md'] });
  assert.deepEqual(r.missing, ['chip.md'], 'listed, never read');
  assert.ok(r.unread.some((x) => x.startsWith('secret.md (too large)')));
  assert.equal(r.hasUnpublishedChanges, true);
  assert.equal(r.versionToken, 'v7');
  // Only the latest read: it is the text, and which files differ is not known.
  const only = readAnswers([latest([['button.md', BUTTON]])]);
  assert.equal(only.version, 'latest');
  assert.equal(only.unpublished, null);
});

test('each file goes to what it covers, in every framework alike: a component by its name or title, a foundation, the system', () => {
  for (const [framework, names, button] of [
    ['Vue', ['button', 'badge'], 'button'],
    ['React', ['Button', 'NoticeBar'], 'Button'],
    ['Angular', ['acme-button', 'acme-chip'], 'acme-button'],
    ['Lit', ['acme-button', 'acme-chip'], 'acme-button'],
    ['plain custom elements', ['nw-button', 'nw-chip'], 'nw-button'],
    ['a prefixed Vue system', ['HbButton', 'HbBadge'], 'HbButton'],
  ]) {
    assert.deepEqual(placeOf('Button guidelines.md', 'Words.', names), { path: `components/${button}.md`, component: button }, `${framework}: by its file's name`);
    assert.equal(placeOf('primary-action.md', '---\ntitle: Button\n---\nWords.', names).component, button, `${framework}: by its title`);
  }
  assert.equal(placeOf('Bar.md', '# Bar', ['NoticeBar']).component, null, 'a component\'s second word is not a prefix');
  assert.equal(placeOf('Colour.md', '# Colour', ['button']).path, 'foundations/Colour.md');
  assert.equal(placeOf('dont-do.md', '# Things not to do', ['button']).path, 'dont-do.md');
});

test('the snapshot: the Markdown reader\'s pages, each known by its name in Figma, linked to the library, with what is not published', () => {
  const read = readAnswers([published([['Button guidelines.md', BUTTON], ['button usage.md', '# More\n\n## Do\n\n- Put one on each form.\n'], ['Colour.md', '# Colour\n\nUse the semantic tokens.\n']]), latest([['Button guidelines.md', BUTTON + 'New.\n'], ['button usage.md', '# More\n\n## Do\n\n- Put one on each form.\n'], ['Colour.md', '# Colour\n\nUse the semantic tokens.\n']])]);
  const s = figmaGuidelinesSnapshot(read, { components: ['button'], fileKey: KEY, url: LINK, now: '2026-12-16T10:00:00Z' });
  const b = s.entities.find((e) => e.layer === 'components');
  assert.equal(b.name, 'Button');
  assert.equal(b.file, 'Button guidelines.md');
  assert.deepEqual(b.files, ['Button guidelines.md', 'button usage.md'], 'two files for one component make one page');
  assert.ok(b.whenToUse.includes('Put one on each form.'), 'the second file\'s sections on the same page');
  assert.deepEqual(b.whenToUse.slice(0, 1), ['For the main action of a form.']);
  assert.ok(b.whenNotToUse.includes('To go to another page: use a link.'));
  assert.deepEqual(b.unpublished, { 'Button guidelines.md': 'changed' });
  assert.equal(b.url, LINK);
  assert.equal(s.entities.find((e) => e.name === 'Colour').layer, 'foundations');
  assert.equal(s._source.hasUnpublishedChanges, true);
  assert.equal(s._source.fetchedAt, '2026-12-16T10:00:00Z');
  assert.equal(s._source.label, 'the intent layer in Figma');
});

// A Northwind project: its components from Figma, its intent layer in a folder of Markdown pages, and the library's
// guideline files in Figma that say the opposite of one line and give the button another status.
const project = () => {
  const dir = makeFixture({
    'ds-config.json': { figmaFileKey: KEY, figmaGuidelines: true, intentLayer: { folder: 'docs', format: 'markdown' } },
    'figma-structure.snapshot.json': { components: { button: { nodeId: '1:2' }, chip: { nodeId: '1:3' } } },
    'docs/components/button.md': '---\nstatus: stable\n---\n# Button\n\nStarts an action.\n\n## When to use\n\n- For the main action of a form.\n\n## When not to use\n\n- Inside a link.\n',
  });
  const cap = join(dir, CAPTURE_DIR);
  mkdirSync(cap, { recursive: true });
  writeFileSync(join(cap, 'figma-guidelines-published-1.json'), JSON.stringify(published([
    ['button.md', '---\nstatus: beta\n---\n# Button\n\n## When to use\n\n- To go to another page.\n\n## When not to use\n\n- Never for the main action of a form.\n'],
    ['chip.md', '# Chip\n\nA filter that can be turned on and off.\n\n## When to use\n\n- To narrow a list.\n'],
  ])));
  return { dir, cfg: JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), cap };
};

test('read beside the other sources: its pages reach the layer, the first source owns a component both document, and where they disagree is said', async () => {
  const { dir, cfg, cap } = project();
  assert.deepEqual(configuredSources(cfg).map((s) => s.id), ['dsds-gitlab', 'figma-guidelines']);
  const before = await syncSources(dir, cfg, { offline: true });
  assert.match(before.find((x) => x.source.id === 'figma-guidelines').line, /not read yet: .*agent with Figma's MCP server/);
  const r = importAnswers(dir, cfg, [join(CAPTURE_DIR, 'figma-guidelines-published-1.json')], { components: systemNames(dir, cfg) });
  assert.ok(r.ok, r.error);
  assert.ok(existsSync(join(dir, 'figma-guidelines.snapshot.json')));
  assert.match(importLines(r)[0], /Read 2 guideline files .* 2 pages, 2 of them a component's/);
  const after = await syncSources(dir, cfg, { offline: true });
  assert.match(after.find((x) => x.source.id === 'figma-guidelines').line, /2 pages, read \d{4}-\d\d-\d\d/);
  const snap = readIntentLayer(dir, cfg);
  assert.equal(snap._sources.length, 2);
  const m = matchComponents(systemNames(dir, cfg), snap.entities, codeFilesOf(dir, cfg));
  assert.equal(m.get('chip').source.label, 'the intent layer in Figma', 'a component only Figma documents');
  assert.equal(m.get('button').source.label, 'the intent layer', 'the first source wins where both do');
  const wrong = checkedLayer(dir, cfg, snap)(m.get('button')).filter((f) => f.kind === 'differ');
  assert.deepEqual(wrong.map((f) => f.where).sort(), ['Status', 'When to use']);
  const use = wrong.find((f) => f.where === 'When to use');
  assert.equal(use.line, 'For the main action of a form.');
  assert.match(use.truth, /the intent layer in Figma \(button\.md\) says the opposite under When not to use: "Never for the main action of a form"/);
  assert.equal(wrong.find((f) => f.where === 'Status').says, '`stable`');
  void cap;
});

test('two sources that say the same, or each a different thing, do not disagree', () => {
  const page = (id, extra) => ({ kind: 'component', layer: 'components', name: 'Button', file: `${id}.md`, source: { id, label: id }, whenToUse: [], whenNotToUse: [], mistakes: [], rules: [], ...extra });
  const a = page('repo', { whenToUse: ['For the main action of a form.'], whenNotToUse: ['To go to another page.'], rules: [{ text: 'Never put two on one form.' }] });
  const b = page('figma', { whenToUse: ['For the main action of a form.', 'To submit a dialog.'], rules: [{ text: 'Do not put two on one form.' }] });
  assert.equal(sourceDisagreements([new Map([['button', a]]), new Map([['button', b]])]).size, 0);
  // A rule that forbids, against one that tells to do the same: said whatever section each is in.
  const c = page('figma', { rules: [{ text: 'Put two on one form when they do different things.' }] });
  assert.equal(sourceDisagreements([new Map([['button', a]]), new Map([['button', c]])]).get(a)?.[0]?.where, 'Rules');
});

test('the commands: a Figma link is set with --guidelines, the agent is told what to read, the answers are read with --figma-guidelines', () => {
  const dir = makeFixture({ 'ds-config.json': { figmaFileKey: KEY }, 'figma-structure.snapshot.json': { components: { button: {} } } });
  const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
  const none = run('--figma-guidelines');
  assert.match(none.stdout, /No Figma library is set/);
  const set = run('--guidelines', LINK);
  assert.equal(set.status, 0, set.stderr);
  assert.match(set.stdout, /system's own file/);
  assert.equal(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).figmaGuidelines, true, 'the system\'s own file is said as true');
  assert.ok(set.stdout.includes(`NEXT: ${agentSteps(KEY)}`));
  assert.match(run('--guidelines').stdout, new RegExp(`Figma   https://www.figma.com/design/${KEY}`));
  const cap = join(dir, CAPTURE_DIR);
  mkdirSync(cap, { recursive: true });
  writeFileSync(join(cap, 'figma-guidelines-published-1.json'), JSON.stringify(published([['button.md', BUTTON]])));
  writeFileSync(join(cap, 'figma-guidelines-latest-1.json'), JSON.stringify(latest([['button.md', BUTTON + 'Changed.\n']])));
  const read = run('--figma-guidelines', join(CAPTURE_DIR, 'figma-guidelines-published-1.json'), join(CAPTURE_DIR, 'figma-guidelines-latest-1.json'));
  assert.equal(read.status, 0, read.stdout + read.stderr);
  assert.match(read.stdout, /Read 1 guideline file .*1 of them a component's/);
  assert.match(read.stdout, /Not published yet in Figma \(changed: button\.md\)/);
  writeFileSync(join(cap, 'list.json'), JSON.stringify({ version: 'published', files: [{ name: 'button.md', sizeBytes: 9 }] }));
  const bad = run('--figma-guidelines', join(CAPTURE_DIR, 'list.json'));
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /get_library_guidelines gives it, not list_library_guidelines/);
});

test('a request for the guidelines in Figma routes to them, and a terminal with no agent is told it needs one', async () => {
  const state = { named: [], components: ['button'] };
  assert.deepEqual(route('read the guidelines in our Figma library', state).run, ['rms-design-system-engine --figma-guidelines']);
  assert.deepEqual(route(`use the Figma library guidelines ${LINK}`, state).run, [`rms-design-system-engine --guidelines ${LINK}`]);
  const next = `NEXT: ${agentSteps(KEY)}`;
  assert.equal(nextStep(next).kind, 'figma-agent');
  const said = [];
  const steps = await runSession({ text: 'read the guidelines in our Figma library', state: {}, route: () => ({ recipe: 'guidelines-links', run: ['rms-design-system-engine --figma-guidelines'], notes: [] }),
    ask: async () => '', run: async () => ({ code: 0, out: next }), print: (l) => said.push(l) });
  assert.ok(said.some((l) => l.includes(FIGMA_AGENT_HOW)), said.join('\n'));
  assert.ok(!said.some((l) => l.includes(FIGMA_HOW)), 'no token or figma-cli reaches these files');
  assert.equal(steps.at(-1).kind, 'figma-agent');
  // With the agent set up with the engine, the request is handed to it.
  const handed = [];
  await runSession({ text: 'read the guidelines in our Figma library', state: {}, route: () => ({ recipe: 'guidelines-links', run: ['rms-design-system-engine --figma-guidelines'], notes: [] }),
    ask: async () => 'yes', run: async () => ({ code: 0, out: next }), print: () => {}, agent: { name: 'Claude Code', hand: async (t) => { handed.push(t); return { code: 0 }; } } });
  assert.deepEqual(handed, ['read the guidelines in our Figma library']);
});
