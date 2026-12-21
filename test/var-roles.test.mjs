// A component's custom property set from one made for another job (var-roles.mjs), read in the theme, a mode and the
// component's own styles, with the token of its own job that holds the same value in every block, and only then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { varRoles, varRoleOf } from '../lib/var-roles.mjs';

const THEME = { file: 'src/theme.css', text: [
  ':root {',
  '  --color-surface-warning: #ffcc00;',
  '  --color-text-warning: #fc0;',
  '  --color-text-primary: #111111;',
  '  --color-border-strong: #333333;',
  '  --color-surface-inverse: #111111;',
  '  --panel-quokka-label: var(--color-surface-warning);',
  '  --panel-quokka-bg: var(--color-surface-warning);',
  '}',
  '[data-theme="dark"] {',
  '  --color-surface-warning: #aa8800;',
  '  --color-text-warning: #aa8800;',
  '  --color-text-primary: #eeeeee;',
  '}',
].join('\n') };
const run = (files, opts = {}) => varRoles(files, { themeFiles: ['src/theme.css'], ...opts });

test('a job is read from the name, "on" before a word a text colour, and at the end or before a state a when', () => {
  assert.equal(varRoleOf('--color-on-primary'), 'text');
  assert.equal(varRoleOf('--on-surface'), 'text');
  assert.equal(varRoleOf('--chip-filter-locked-on'), null);
  assert.equal(varRoleOf('--tab-on-hover-bg'), 'surface');
  assert.equal(varRoleOf('--color-surface-elevation-top'), 'surface');
  assert.equal(varRoleOf('--elevation-2'), 'shadow');
  assert.equal(varRoleOf('--blue-500'), null);
});

test('a component token borrowed from another job is listed at its line, with the same-value token of its own job', () => {
  const r = run([THEME, { file: 'src/panel-quokka.css', text: '.panelQuokka {\n  color: var(--panel-quokka-label);\n}\n' }]);
  assert.equal(r.length, 1, 'the background token set from a background colour is not listed');
  assert.equal(r[0].name, '--panel-quokka-label');
  assert.equal(r[0].line, 7);
  assert.equal(r[0].to, '--color-text-warning', 'holds the same value in :root (#fc0 is #ffcc00) and in dark');
  assert.equal(r[0].value, 'var(--color-surface-warning)');
  assert.equal(r[0].text, '--panel-quokka-label points at --color-surface-warning, a background colour, where a text colour belongs, and --color-text-warning holds the same value');
});

test('no same-value token is named when one mode differs, when it is another group\'s, or when what it borrows is a component\'s', () => {
  const dark = { ...THEME, text: THEME.text.replace('--color-text-warning: #aa8800;', '--color-text-warning: #000000;') };
  assert.equal(run([dark, { file: 'src/panel-quokka.css', text: '' }])[0].to, null, 'differs in dark');
  const other = { file: 'src/theme.css', text: ':root {\n  --color-surface-base: #fff;\n  --ink-text-base: #fff;\n  --panel-quokka-label: var(--color-surface-base);\n}' };
  assert.equal(run([other, { file: 'src/panel-quokka.css', text: '' }])[0].to, null, 'another first word');
  const own = { file: 'src/theme.css', text: ':root {\n  --color-text-base: #fff;\n  --panel-quokka-bg: #fff;\n}' };
  const r = run([own, { file: 'src/panel-quokka.css', text: '.panelQuokka { --panel-quokka-hint-text: var(--panel-quokka-bg); }' }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].to, null, 'a component\'s own token is not a shared one to replace');
});

test('a component\'s own styles and a mode\'s block are places of their own, and an icon at a text colour is no borrowing', () => {
  const r = run([THEME, { file: 'src/chip-filter.css', text: '.chipFilter {\n  --chip-filter-icon: var(--color-text-primary);\n  --chip-filter-edge: var(--color-text-primary);\n  --chip-filter-border: var(--color-surface-inverse);\n}' }]);
  assert.deepEqual(r.map((x) => [x.file, x.line, x.name]), [['src/chip-filter.css', 4, '--chip-filter-border']]);
  const mode = { ...THEME, text: THEME.text.replace('[data-theme="dark"] {', '[data-theme="dark"] {\n  --panel-quokka-bg: var(--color-text-primary);') };
  assert.ok(run([mode, { file: 'src/panel-quokka.css', text: '' }]).some((x) => x.name === '--panel-quokka-bg' && x.line === 11));
});

test('with no component to read, nothing is listed', () => {
  assert.deepEqual(run([THEME]), []);
  assert.equal(run([THEME], { components: ['panelQuokka'] }).length, 1, 'a component named without a file of its own');
});

test('a component named in camelCase owns its custom properties written either way', () => {
  const theme = { file: 'src/theme.css', text: ':root {\n  --color-surface-base: #fff;\n  --buttonSecondary-icon: var(--color-surface-base);\n  --button-secondary-label: var(--color-surface-base);\n}' };
  assert.deepEqual(run([theme], { components: ['buttonSecondary'] }).map((x) => x.name), ['--buttonSecondary-icon', '--button-secondary-label']);
});

test('a place kept on purpose drops out of the census, with its reason, and opens again once it points elsewhere', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { censusOf } = await import('../lib/raw-census.mjs');
  const { keptKey } = await import('../lib/kept.mjs');
  const { KEPT_CHECK, keptWhat } = await import('../lib/var-roles.mjs');
  const root = mkdtempSync(join(tmpdir(), 'var-roles-kept-'));
  try {
    mkdirSync(join(root, 'src'));
    const theme = (to) => `:root {\n  --color-surface-warning: #fc0;\n  --color-text-warning: #fc0;\n  --tile-label: var(${to});\n}\n`;
    writeFileSync(join(root, 'src/theme.css'), theme('--color-surface-warning'));
    writeFileSync(join(root, 'src/tile.css'), '.tile { color: var(--tile-label); }\n');
    const roles = () => censusOf(root, {}).files.flatMap((f) => f.findings).filter((x) => x.kind === 'role');
    assert.equal(roles().length, 1, 'open before anything is kept');
    const what = keptWhat({ name: '--tile-label', uses: '--color-surface-warning' });
    writeFileSync(join(root, 'design-system-engine-kept.json'), JSON.stringify({ decisions: [{ check: KEPT_CHECK, key: keptKey(`${KEPT_CHECK} :: ${what}`), reason: 'The label sits on the tile, drawn in its colour' }] }));
    assert.equal(roles().length, 0, 'kept on purpose');
    assert.deepEqual(censusOf(root, {}).kept.map((k) => [k.name, k.reason]), [['--tile-label', 'The label sits on the tile, drawn in its colour']]);
    writeFileSync(join(root, 'src/theme.css'), theme('--color-surface-warning').replace('--tile-label: var(--color-surface-warning)', '--tile-label: var(--color-surface-base)').replace(':root {', ':root {\n  --color-surface-base: #fff;'));
    assert.equal(roles().length, 1, 'open again once it points elsewhere');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
