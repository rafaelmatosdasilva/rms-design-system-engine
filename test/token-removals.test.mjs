// A token taken out, or its deprecation changed, held against the system's last release (token-removals.mjs): each case
// in a small repository with its releases tagged, the harmless ones included.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { system, systemWithRelease, file, BLUE } from './token-removals-helpers.mjs';
import { tokenRemovals, removalLines, releaseTags, keptFor, keptUntil, tooEarly, tokenSet, keptWhat, KEPT_CHECK } from '../lib/token-removals.mjs';
import { recordKept } from '../lib/kept.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const OLD = { $deprecated: 'use {acme.blue}' }, TODAY = { today: '2026-06-01' };
const pkg = (version, name = '@acme/system') => ({ 'package.json': JSON.stringify({ name, version }) });
const says = (r) => r.findings.map((f) => `${f.kind} ${f.token}`);
const run = (before, after, cfg = {}) => tokenRemovals(systemWithRelease(before, after), cfg, TODAY);

test('a token gone with no warning is held, with each product that still uses it and where', async () => {
  const dir = systemWithRelease(file({ brandOld: {}, gone: {} }), { ...file({}),
    'apps/shop/src/card.css': '.card {\n  color: var(--acme-brand-old);\n}\n', 'apps/shop/src/theme.ts': "export const c = tokens.acme.brandOld;\n",
    'apps/shop/README.md': 'Nothing about it.\n', 'apps/admin/src/a.css': '.a { color: var(--acme-blue); }\n' });
  const cfg = { products: { shop: { dir: 'apps/shop' }, admin: { dir: 'apps/admin' } } };
  const r = await tokenRemovals(dir, cfg, TODAY);
  assert.deepEqual(says(r), ['token-removed acme.brandOld', 'token-removed acme.gone']);
  assert.deepEqual(r.held[0].products.map((p) => [p.product, p.places]), [['shop', 'src/card.css:2 · src/theme.ts:1']]);
  assert.deepEqual(r.held[1].products, []);
  assert.equal(r.held[0].file, 'tokens/acme.tokens.json');
  const lines = removalLines(r).join('\n');
  assert.match(lines, /acme\.brandOld is gone, and 1\.0\.0 never said it was deprecated \(tokens\/acme\.tokens\.json:\d+ in 1\.0\.0\)/);
  assert.match(lines, /shop still uses it in 2 places: src\/card\.css:2 · src\/theme\.ts:1/);
  assert.match(lines, /None of the 2 products read uses it/);
});

test('a product that could not be read is said, never counted as not using the token', async () => {
  const dir = systemWithRelease(file({ gone: {} }), file({}));
  const lines = removalLines(await tokenRemovals(dir, { products: { shop: { dir: '../not-here' } } }, TODAY)).join('\n');
  assert.match(lines, /Could not tell for shop: its code is not on this computer/);
  assert.doesNotMatch(lines, /does not use it|None of the/);
  assert.match(removalLines(await tokenRemovals(dir, {}, TODAY)).join('\n'), /No product is set up, so who uses it is not known/);
});

test('announced and then removed, renamed with the old name kept, and a plain new token give nothing', async () => {
  assert.deepEqual(says(await run(file({ old: OLD }), file({}))), []);
  assert.deepEqual(says(await run(file({ old: {} }), file({ old: { $value: '{acme.fresh}', ...OLD }, fresh: {} }))), []);
  assert.deepEqual(says(await run(file({}), file({ fresh: {} }))), []);
  const r = await run(file({}), file({ blue: { $value: { ...BLUE.$value, components: [0, 0, 1] } } }));
  assert.equal(r.state, 'compared');
  assert.match(removalLines(r)[0], /^✅ No token was removed/);
});

test('a warning on the group counts for its tokens, and false on a token takes it off', async () => {
  const group = (extra = {}) => ({ 'tokens/a.tokens.json': JSON.stringify({ acme: { blue: BLUE, old: { $deprecated: true, a: BLUE, b: { ...BLUE, ...extra } } } }) });
  assert.deepEqual(says(await run(group(), file({}))), []);
  assert.deepEqual(says(await run(group({ $deprecated: false }), file({}))), ['token-removed acme.old.b']);
});

test('a token a group now inherits is still there, and one that only moved to another file too', async () => {
  const before = { 'tokens/a.tokens.json': JSON.stringify({ base: { a: BLUE }, card: { a: BLUE } }) };
  assert.deepEqual(says(await run(before, { 'tokens/a.tokens.json': JSON.stringify({ base: { a: BLUE }, card: { $extends: '{base}' } }) })), []);
  assert.deepEqual(says(await run(before, { 'src/tokens/base.tokens.json': JSON.stringify({ base: { a: BLUE } }), 'src/tokens/card.tokens.json': JSON.stringify({ card: { a: BLUE } }) })), []);
});

test('a deprecation in one mode and not in the others is held, now and when the token goes', async () => {
  const half = { ...file({ old: OLD }, 'light'), ...file({ old: {} }, 'dark') };
  const r = await run({ ...file({ old: {} }, 'light'), ...file({ old: {} }, 'dark') }, half);
  assert.deepEqual(says(r), ['token-deprecated-one-mode acme.old']);
  assert.match(r.held[0].says, /deprecated in tokens\/light\.tokens\.json and not in tokens\/dark\.tokens\.json/);
  const gone = await run(half, { ...file({}, 'light'), ...file({}, 'dark') });
  assert.deepEqual(says(gone), ['token-removed acme.old']);
  assert.match(gone.held[0].says, /marked it deprecated in tokens\/light\.tokens\.json but not in tokens\/dark\.tokens\.json/);
});

test('a token back from deprecated is held until something says so', async () => {
  assert.deepEqual(says(await run(file({ old: OLD }), file({ old: {} }))), ['token-restored-silently acme.old']);
  assert.deepEqual(says(await run(file({ old: OLD }), file({ old: { $deprecated: false } }))), []);
  assert.deepEqual(says(await run({ ...file({ old: OLD }), 'CHANGELOG.md': '# 1.0.0\n' }, { ...file({ old: {} }), 'CHANGELOG.md': '# Next\n\n`acme.old` is back.\n\n# 1.0.0\n' })), []);
  assert.deepEqual(says(await run(file({ old: OLD }), { ...file({ old: {} }), '.changeset/a.md': 'Keeps --acme-old.\n' })), []);
  // A line that was there in the release, or one about another token, is no word of it.
  const then = { 'CHANGELOG.md': 'acme.old is deprecated.\n' };
  assert.deepEqual(says(await run({ ...file({ old: OLD }), ...then }, { ...file({ old: {} }), 'CHANGELOG.md': 'acme.old.text is new.\nacme.old is deprecated.\n' })), ['token-restored-silently acme.old']);
});

test('a token born deprecated is held, and one an older release had is not born', async () => {
  assert.deepEqual(says(await run(file({}), file({ fresh: OLD }))), ['token-born-deprecated acme.fresh']);
  const dir = system([{ tag: 'v1.0.0', files: file({ old: {} }) }, { tag: 'v1.1.0', files: file({}) }], file({ old: OLD }));
  assert.deepEqual(says(await tokenRemovals(dir, {}, TODAY)), []);
});

test('the time a team states is held, in days, in releases and in versions, and none is made up', async () => {
  const chain = (version) => system([{ tag: 'v1.0.0', day: '2026-01-10', files: { ...pkg('1.0.0'), ...file({ old: {} }) } }, { tag: 'v1.1.0', day: '2026-04-10', files: { ...pkg('1.1.0'), ...file({ old: OLD }) } },
    { tag: 'v1.2.0', day: '2026-05-10', files: { ...pkg('1.2.0'), ...file({ old: OLD }) } }], { ...pkg(version), ...file({}) });
  const dir = chain('1.3.0'), kinds = async (d, deprecatedFor) => says(await tokenRemovals(d, { deprecatedFor }, TODAY)), HELD = ['token-removed-early acme.old'];
  assert.deepEqual(await kinds(dir, undefined), []);
  assert.deepEqual(await kinds(dir, '90 days'), HELD);
  assert.deepEqual(await kinds(dir, '7 weeks'), []);
  assert.deepEqual(await kinds(dir, '2 releases'), []);
  assert.deepEqual(await kinds(dir, '3 releases'), HELD);
  assert.deepEqual(await kinds(dir, '2 minor versions'), []);
  assert.deepEqual(await kinds(dir, '1 major'), HELD);
  assert.deepEqual(await kinds(chain('2.0.0'), '1 major'), []);
  assert.match((await tokenRemovals(dir, { deprecatedFor: '90 days' }, TODAY)).held[0].says, /deprecated in 1\.1\.0, on 2026-04-10: it can go from 2026-07-09/);
  const wrong = await tokenRemovals(dir, { deprecatedFor: 'a while' }, TODAY);
  assert.equal(wrong.state, 'partial', 'a time that says none is never a pass');
  assert.match(removalLines(wrong).join('\n'), /deprecatedFor is "a while", which says no time/);
});

test('what a deprecation itself says about time is held', async () => {
  const until = (text, after = {}) => run({ ...pkg('1.0.0'), ...file({ old: { $deprecated: text } }) }, { ...pkg('1.1.0'), ...file({}), ...after });
  assert.deepEqual(says(await until('Use {acme.blue}, removed in 2.0.0')), ['token-removed-early acme.old']);
  assert.deepEqual(says(await until('Use {acme.blue}, removed in 2.0.0', pkg('2.0.0'))), []);
  assert.deepEqual(says(await until('Kept until 2026-09-01')), ['token-removed-early acme.old']);
  assert.deepEqual(says(await until('Kept until 2026-05-01')), []);
  for (const [text, want] of [['remove in 3.0.0, once every product has moved', { version: '3.0.0' }], ['will be removed in v4', { version: '4' }], ['removed in version 5', { version: '5' }], ['until 2027-03-01', { date: '2027-03-01' }],
    ['use {space.4} instead', null], ['deprecated since 2.1.0', null], ['removed 3 uses of it', null], [true, null]]) assert.deepEqual(keptUntil(text), want, String(text));
  assert.deepEqual([keptFor('6 months').unit, keptFor(null), !!keptFor('0 days').error], ['month', null, true]);
  assert.match(tooEarly({ since: [{ version: '1.0.0', at: '2026-01-31' }], stated: keptFor('1 month'), today: '2026-02-01' }), /can go from 2026-02-28/);
});

test('with no release to compare with it says so and never passes', async () => {
  const none = await tokenRemovals(system([{ files: file({ old: {} }) }], file({})), {}, TODAY);
  assert.deepEqual([none.state, none.held.length], ['no-release', 0]);
  assert.match(removalLines(none).join('\n'), /not compared, since it has no version tag/);
  const plain = tempDir('token-removals-plain-');
  mkdirSync(join(plain, 'tokens'));
  for (const [f, t] of Object.entries(file({}))) writeFileSync(join(plain, f), t);
  const first = system([{ tag: 'v1.0.0', files: file({}) }], file({}));
  assert.match((await tokenRemovals(first, {}, TODAY)).why, /1\.0\.0 is its first release/);
  for (const [dir, code] of [[first, 2], [system([{ tag: 'v1.0.0', files: file({}) }, { tag: 'v1.1.0', files: file({ fresh: {} }) }], file({ fresh: {} })), 0], [systemWithRelease(file({ gone: {} }), file({})), 1], [system([], {}), 2]]) {
    const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--token-removals'], { cwd: dir, encoding: 'utf8', env: { ...process.env, DESIGN_SYSTEM_ENGINE_NO_FIRES: '1' } });
    assert.equal(r.status, code, r.stdout + r.stderr);
  }
  assert.notEqual((await tokenRemovals(plain, {}, TODAY)).state, 'compared');
});

test('a file that cannot be read is said, and its tokens are not taken for gone', async () => {
  const r = await run(file({ old: {} }), { 'tokens/acme.tokens.json': '{ "acme": ' });
  assert.deepEqual([r.state, says(r)], ['partial', []]);
  assert.match(removalLines(r).join('\n'), /tokens\/acme\.tokens\.json:1 could not be read/);
  const none = await run(file({ old: {} }), { 'README.md': 'x' });
  assert.equal(none.state, 'no-tokens');
  assert.match(none.why, /1\.0\.0 held 1 token file .* and none is found now/);
});

test('on the release\'s own commit it is held against the release before', async () => {
  const dir = system([{ tag: 'v1.0.0', files: file({ gone: {} }) }, { tag: 'v1.1.0', files: file({}) }], file({}));
  const r = await tokenRemovals(dir, {}, TODAY);
  assert.deepEqual([r.release.version, says(r)], ['1.0.0', ['token-removed acme.gone']]);
  // One change later, 1.1.0 is what products have.
  assert.equal((await tokenRemovals(system([{ tag: 'v1.0.0', files: file({ gone: {} }) }, { tag: 'v1.1.0', files: file({}) }], file({ fresh: {} })), {}, TODAY)).release.version, '1.1.0');
});

test('the last release is the newest version of the package that holds the tokens', () => {
  const tags = (names, ...list) => releaseTags(list.map((tag, i) => ({ tag, at: `2026-01-0${i + 1}`, commit: String(i) })), names);
  assert.deepEqual(tags([], 'v1.9.0', 'v1.10.0', 'v2.0.0-beta.1', 'nightly').tags.map((t) => t.version), ['1.10.0', '1.9.0']);
  assert.deepEqual(tags([], 'v2.0.0-beta.1').tags.map((t) => t.version), ['2.0.0-beta.1']);
  assert.equal(tags(['@acme/tokens', 'acme'], '@acme/react@9.0.0', '@acme/tokens@1.2.0', 'v3.0.0').tags[0].tag, '@acme/tokens@1.2.0');
  assert.equal(tags(['@acme/tokens'], 'tokens-v1.2.0', 'react-v9.0.0').tags[0].tag, 'tokens-v1.2.0');
  assert.match(tags(['acme'], 'icons-v1.2.0', 'react-v9.0.0').why, /are for icons, react/);
});

test('a system with no token file is read from its theme, its comments and Figma\'s descriptions', async () => {
  const cfg = { paths: { themeCSS: 'theme.css', snapshotVars: 'vars.json' } };
  const css = (body) => ({ 'theme.css': `:root {\n${body}\n}\n[data-theme="dark"] { --blue: #00f; }\n` });
  const before = { ...css('  --blue: #06f;\n  --a: #111; /* deprecated: use --blue */\n  /* Deprecated, use --blue */\n  --b: #222;\n  --c: #333;\n  --d: #444;\n  --_own: 1px;\n  /* --e: #555; */'),
    'vars.json': JSON.stringify({ tokenMeta: { c: { description: 'Old. @deprecated' } } }) };
  assert.deepEqual(says(await run(before, css('  --blue: #06f;'), cfg)), ['token-removed --d']);
  assert.deepEqual(says(await run(css('  --blue: #06f;\n  --old: #111;'), css('  --blue: #06f;\n  --new: #111;\n  --old: var(--new);   /* renamed to --new: remove in 2.0.0, once every product has moved */'), cfg)), []);
  assert.equal(tokenSet([{ file: 'a.css', text: ':root{--a:1px;--b:2px}' }]).tokens.size, 2);
});

test('every token only a deprecated component uses is offered, and one used anywhere else is not', async () => {
  const contract = (state, ...tokens) => JSON.stringify({ ...(state ? { status: { state } } : {}), anatomy: Object.fromEntries(tokens.map((t, i) => [`p${i}`, { token: `{${t}}` }])) });
  const tokens = file({ chipFill: {}, chipEdge: OLD, chipText: {}, chipGap: {}, shared: {}, base: {}, chipRing: { $value: '{acme.base}' }, cardFill: { $value: '{acme.chipGap}' } });
  const r = await run(tokens, { ...tokens, 'src/page.css': '.page { color: var(--acme-chipText); }\n', 'src/chip.css': '.chip { color: var(--acme-chipFill); }\n',
    'contracts/chip.contract.json': contract('deprecated', 'acme.chipFill', 'acme.chipEdge', 'acme.chipText', 'acme.chipGap', 'acme.shared', 'acme.base', 'acme.chipRing'), 'contracts/card.contract.json': contract(null, 'acme.shared', 'acme.cardFill') });
  assert.deepEqual(says(r), ['token-of-deprecated acme.base', 'token-of-deprecated acme.chipFill', 'token-of-deprecated acme.chipRing']);
  assert.equal(r.held.length, 0, 'an offer holds nothing');
  assert.match(removalLines(r).join('\n'), /acme\.chipFill is used by chip alone, which is deprecated/);
});

test('a product\'s own token files, and ones a build left out of git, are not the system\'s', async () => {
  const shop = { 'apps/shop/tokens/shop.tokens.json': JSON.stringify({ shop: { a: BLUE } }) };
  assert.deepEqual(says(await run({ ...file({}), ...shop }, file({}), { products: { shop: { dir: 'apps/shop' } } })), []);
  assert.deepEqual(says(await run({ ...file({}), '.gitignore': 'made/\n' }, { ...file({}), '.gitignore': 'made/\n', 'made/tokens/x.tokens.json': JSON.stringify({ x: { ...BLUE, ...OLD } }) })), []);
});

test('one kept on purpose is no longer held, and the same input gives the same answer', async () => {
  const dir = systemWithRelease(file({ gone: {}, lost: {} }), file({}));
  const [a, b] = [await tokenRemovals(dir, {}, TODAY), await tokenRemovals(dir, {}, TODAY)];
  assert.deepEqual(a, b);
  recordKept(dir, [{ check: KEPT_CHECK, what: keptWhat(a.held[0]), component: null }], { reason: 'Only our own docs page ever drew with it, and that page is gone.', by: 'QA' });
  const r = await tokenRemovals(dir, {}, TODAY);
  assert.deepEqual([says(r), r.kept.map((k) => k.token)], [['token-removed acme.lost'], ['acme.gone']]);
});
