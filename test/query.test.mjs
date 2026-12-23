// ask the design system for one component or token, with the names exactly as written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { flattenTokens, answer, answerLines } from '../lib/query.mjs';
import { makeFixture, budget } from './helpers.mjs';

const catalog = { components: {
  badge: { selector: '.hb-badge', props: {
    Tone: { type: 'enum', values: ['Neutral', 'Danger'], default: 'Neutral', codeName: 'tone', codeValues: ['neutral', 'danger'], rejected: { error: 'danger' } },
    label: { type: 'text', default: 'Draft', codeName: 'label' },
  }, whenNotToUse: 'for an action', useInstead: ['button'] },
  button: { selector: '.hb-button', props: { size: { type: 'enum', values: ['Small', 'Large'], default: 'Small', codeName: 'size' } }, neverCombineWith: ['button'] },
} };
const tokens = flattenTokens({ radius: { control: { $type: 'dimension', $value: '6px' } }, surface: { base: { color: { $type: 'color', $value: '#fff', $extensions: { 'com.rms.design-system-engine': { modes: { light: '#fff', dark: '#000' } } } } } } });
const varOf = (p) => '--hb-' + p.replace(/\/color$/, '').replace(/\//g, '-');

test('a component: the names as the code writes them, Figma\'s where they differ, and what not to write', () => {
  const lines = answerLines(answer('Badge', { catalog, tokens, varOf }));
  assert.deepEqual(lines, [
    'badge  (.hb-badge)',
    '  props, written exactly like this:',
    '    tone: neutral | danger   Figma: Tone = Neutral | Danger, default Neutral (not in parity with the code)',
    '      not: error (use danger)',
    '    label: text   default Draft',
    '  when not to use: for an action',
    '  use instead: button',
  ]);
  assert.match(answerLines(answer('.hb-button', { catalog, tokens, varOf })).join('\n'), /size: Small \| Large   default Small\n  never contains: button/);
});

test('an option typed as any text says the values its code answers to, so none is guessed', () => {
  const chip = { selector: '.hb-chip', props: { density: { type: 'text', codeName: 'density', default: 'cosy', answersTo: ['cosy', 'tight'] } } };
  assert.match(answerLines(answer('chip', { catalog: { components: { chip } }, tokens: [], varOf })).join('\n'), /density: cosy \| tight {3}\(typed as text, but the code answers only to these\)/);
});

test('a token by its path or its CSS variable; anything else names the closest', () => {
  assert.deepEqual(answerLines(answer('radius/control', { catalog, tokens, varOf })), ['radius/control  →  var(--hb-radius-control)  6px']);
  assert.deepEqual(answerLines(answer('--hb-surface-base', { catalog, tokens, varOf })), ['surface/base/color  →  var(--hb-surface-base)  light #fff · dark #000']);
  assert.deepEqual(answerLines(answer('radius', { catalog, tokens, varOf })), ['radius: no component or token of that name. Closest: radius/control']);
  // What a token is for, from its Figma description, under its value.
  const described = flattenTokens({ text: { subtle: { color: { $type: 'color', $value: '#666', $description: 'Secondary text: captions, hints, metadata.' } } } });
  assert.deepEqual(answerLines(answer('text/subtle', { catalog, tokens: described, varOf })).slice(1), ['  for: Secondary text: captions, hints, metadata.']);
});

test('a term that matches nothing finds by spelling, by its words and by what the names are for, and says what to ask next', async () => {
  const { nearest, nextFor } = await import('../lib/query.mjs');
  const comps = Object.entries({
    badge: { selector: '.hb-badge', description: 'A short status label beside an item.' },
    buttonMain: { selector: '.hb-button-main', description: 'The single most important action on a screen.' },
    loaderRing: { selector: '.hb-loader-ring', description: 'Shown while content loads.' },
    tileGrid: { selector: '.hb-tile-grid', description: '' },
  });
  const toks = flattenTokens({ border: { divider: { color: { $type: 'color', $value: '#ddd', $description: 'Lines between sections' } } }, surface: { base: { color: { $type: 'color', $value: '#fff' } } } });
  assert.equal(nearest('bdage', comps, toks)[0], 'badge', 'two letters swapped');
  assert.equal(nearest('buton', comps, toks)[0], 'buttonMain', 'a letter missing');
  assert.equal(nearest('most important action', comps, toks)[0], 'buttonMain', 'what it is for, from its description');
  assert.equal(nearest('loading spinner', comps, toks)[0], 'loaderRing', 'the same stem');
  assert.equal(nearest('divider colour', comps, toks)[0], 'border/divider/color', 'a token by the words of its path');
  assert.deepEqual(nearest('zebra', comps, toks), []);
  assert.equal(nextFor({ kind: 'none', near: ['badge'] }), 'rms-design-system-engine --query badge');
  assert.equal(nextFor({ kind: 'none', near: [] }), null);
  assert.equal(nextFor({ kind: 'component', name: 'tileGrid' }, { sheet: true }), 'rms-design-system-engine --component tileGrid');
  assert.equal(nextFor({ kind: 'token' }), 'rms-design-system-engine --check-ui <file>');
});

test('the command: several terms in one call, exit 1 when one is not found, 2 before the first audit', () => {
  const dir = makeFixture({ 'ds-config.json': { figma: { namingConvention: { prefix: '--hb-' } } }, 'contracts/catalog.json': catalog, 'contracts/tokens.json': { radius: { control: { $type: 'dimension', $value: '6px' } } } });
  const run = (...args) => spawnSync(process.execPath, [join(process.cwd(), 'lib', 'query.mjs'), ...args], { cwd: dir, encoding: 'utf8' });
  const ok = run('badge', '--hb-radius-control');
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /tone: neutral \| danger/);
  assert.match(ok.stdout, /radius\/control  →  var\(--hb-radius-control\)  6px/);
  assert.match(ok.stdout, /NEXT: write the UI with these components and names, building nothing by hand that one of them covers, then check it with rms-design-system-engine --check-ui <file>/);
  assert.equal(run('badge', 'nothing').status, 1);
  assert.equal(JSON.parse(run('badge', '--json').stdout)[0].kind, 'component');
  const empty = spawnSync(process.execPath, [join(process.cwd(), 'lib', 'query.mjs'), 'badge'], { cwd: makeFixture({ 'ds-config.json': {} }), encoding: 'utf8' });
  assert.equal(empty.status, 2);
  assert.match(empty.stdout, /no contracts\/catalog\.json yet/);
});

test('no catalog yet: --query runs the audit once to write it, then answers (never hands that step to the agent)', { timeout: budget(300000) }, async () => {
  const { fixtureProject } = await import('./helpers.mjs');
  const { spawnSync } = await import('node:child_process');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { rmSync, existsSync } = await import('node:fs');
  const here = dirname(fileURLToPath(import.meta.url));
  const dir = fixtureProject(join(here, 'fixtures', 'demo-ds'), 'query-first-');
  rmSync(join(dir, 'contracts'), { recursive: true, force: true });
  const r = spawnSync(process.execPath, [join(here, '..', 'lib', 'query.mjs'), '--query', 'chip'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /No catalog yet: ran the audit once to write it/);
  assert.match(r.stdout, /size: M \| L/);
  assert.ok(existsSync(join(dir, 'contracts', 'catalog.json')));
  // Only once: the next question answers from the catalog.
  const again = spawnSync(process.execPath, [join(here, '..', 'lib', 'query.mjs'), '--query', 'chip'], { cwd: dir, encoding: 'utf8' });
  assert.doesNotMatch(again.stdout, /No catalog yet/);
  assert.doesNotMatch(again.stdout, /not in the code yet/, 'a component the code has');
  // One Figma has and the code does not: its class styles nothing, so the agent is told not to place it or write its CSS.
  const tag = spawnSync(process.execPath, [join(here, '..', 'lib', 'query.mjs'), '--query', 'tag'], { cwd: dir, encoding: 'utf8' });
  assert.match(tag.stdout, /not in the code yet: \.tag has no styles, so placing it draws nothing\. Do not write its CSS/);
  assert.match(tag.stdout, /NEXT: tag is not in the code: do not stop to ask which way\. Write the UI now with components and variables the code has/);
  assert.doesNotMatch(tag.stdout, /NEXT: write the UI with these components/);
});

test('--check-ui on a page checks it as an edit (what changed since the last commit), never fails it as JSON', async () => {
  const { fixtureProject } = await import('./helpers.mjs');
  const { readFileSync, writeFileSync } = await import('node:fs');
  const dir = fixtureProject(join(import.meta.dirname, 'fixtures', 'demo-ds'), 'check-ui-page-');   // committed as it is
  const run = () => spawnSync(process.execPath, [join(import.meta.dirname, '..', 'audit.mjs'), '--check-ui', 'apps/gallery/ui.html'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let r = run();
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /✅ apps\/gallery\/ui\.html: what changed since the last commit uses only the system/);
  const page = join(dir, 'apps', 'gallery', 'ui.html');
  writeFileSync(page, readFileSync(page, 'utf8').replace('</body>', '<span style="color:#2e7d32">Saved</span></body>'));
  r = run();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /#2e7d32 is not a design-system colour/);
  assert.doesNotMatch(r.stdout, /not valid JSON/);
});

test('a name asked in the singular finds the system\'s irregular plural, and the other way round', async () => {
  const { nearest } = await import('../lib/query.mjs');
  assert.deepEqual(nearest('radius', [], [{ path: 'radii/chip' }, { path: 'spacing/s' }]), ['radii/chip']);
  assert.deepEqual(nearest('radii', [], [{ path: 'radius/card' }]), ['radius/card']);
  assert.deepEqual(nearest('index', [], [{ path: 'z/indices/overlay' }]), ['z/indices/overlay']);
  assert.deepEqual(nearest('radius', [], [{ path: 'spacing/s' }]), [], 'nothing alike, nothing said');
});

test('a colour asked for by its look or its meaning is read from the tokens\' values, and none is an answer too', () => {
  const tokens = [
    { path: 'field/border/error/color', value: '#c4231b', modes: { light: '#c4231b', dark: '#ff7a70' } },
    { path: 'button/background/color', value: '#1f5fd6', modes: null },
    { path: 'text/color', value: '#1b2433', modes: null },
    { path: 'space/m', value: '8px', modes: null },
  ];
  const varOf = (p) => `--${p.replace(/\/color$/, '').replace(/\//g, '-')}`;
  const red = answer('red', { tokens, varOf });
  assert.equal(red.kind, 'colour');
  assert.deepEqual(red.matches.map((m) => m.path), ['field/border/error/color']);
  assert.equal(red.colours, 3, 'only colours are counted, never a size');
  assert.deepEqual(answer('error', { tokens, varOf }).matches.map((m) => m.path), ['field/border/error/color']);
  assert.deepEqual(answer('blue', { tokens, varOf }).matches.map((m) => m.path), ['button/background/color'], 'a near-black text colour is not blue');
  const green = answerLines(answer('success', { tokens, varOf }));
  assert.match(green[0], /^success: the system has no green colour\. None of its 3 colour tokens is green/);
  assert.equal(answer('cardTile', { tokens, varOf }).kind, 'none', 'any other word is still a name');
});
