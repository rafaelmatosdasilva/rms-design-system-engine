// A token on its way out (token-leaving.mjs, not-for-new.mjs): the places that used it on the day the team said so pass,
// and one added later is flagged with the token to write. An invented system (Acme) and its products, nothing of anyone's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync, readFileSync, existsSync, renameSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { makeFixture } from './helpers.mjs';
import { isLeaving, insteadIn, leavingNames } from '../lib/not-for-new.mjs';
import { leavingTokens, usesIn, writeInstead, tokenLeaving, leavingLines, newInEdit, inProduct, keptWhat, KEPT_CHECK, LEAVING_FILE } from '../lib/token-leaving.mjs';
import { tokenSet } from '../lib/token-removals.mjs';
import { editCheck, editTruth } from '../lib/edit-check.mjs';
import { figmaMatches } from '../lib/token-match.mjs';
import { nearestPassing } from '../lib/contrast-fix.mjs';
import { keptKey } from '../lib/kept.mjs';

const AUDIT = join(process.cwd(), 'lib', 'audit.mjs'), QUERY = join(process.cwd(), 'lib', 'query.mjs');
const colour = (hex, more = {}) => ({ $type: 'color', $value: hex, ...more });
const NOTE = 'Not for new work, use {acme.text} instead.';
const tokenFile = (ink = { $description: NOTE }, more = {}) => ({ 'tokens/acme.tokens.json': { acme: { ink: colour('#112233', ink), text: colour('#223344'), ...more } } });
const themeCSS = ':root {\n  --acme-ink: #112233;\n  --acme-text: #223344;\n}\n';
const cfg = { products: { shop: { dir: 'apps/shop' } } };
const DAY = { record: 'first', today: '2026-05-01' }, LATER = { record: 'first', today: '2026-06-01' };
const put = (dir, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t, null, 2)); } };
const drop = (dir, f) => rmSync(join(dir, f));
// A system with the token on its way out and a product, its record written on the day.
const recorded = async (shop, more = {}) => {
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile(), ...Object.fromEntries(Object.entries(shop).map(([f, t]) => [`apps/shop/${f}`, t])), ...more });
  const first = await tokenLeaving(dir, cfg, DAY);
  assert.equal(first.wrote, true);
  assert.deepEqual(first.fresh, []);
  return dir;
};
const fresh = async (dir, c = cfg, o = LATER) => (await tokenLeaving(dir, c, o)).fresh.map((f) => `${f.product} ${f.file}:${f.line} ${f.wrote} → ${f.use}`);

test('the words: not for new work, and the token they name', () => {
  for (const s of ['Not for new work', '@not-for-new-work', 'not for new use: use X', '@not-for-new-use']) assert.equal(isLeaving(s), true, s);
  for (const s of ['', null, 'Deprecated, use X', 'For new work', 'do-not-for-new-workers']) assert.equal(isLeaving(s), false, String(s));
  const known = [['acme/text', 'T'], ['acme/text strong', 'S'], ['--acme-text', 'T']];
  for (const s of ['use {acme.text} instead', '@use-instead acme/text', 'use var(--acme-text).', 'replaced by acme.text', 'in favour of `acme/text`']) assert.deepEqual(insteadIn(s, known), { name: 'T' }, s);
  assert.deepEqual(insteadIn('use acme/text strong', known), { name: 'S' });
  assert.deepEqual(insteadIn('use acme.text-strongest', known), { said: 'acme.text-strongest' });
  assert.equal(insteadIn('Not for new work', known), null);
});

test('it is read wherever a deprecation is: a token file, a group of it, a CSS comment beside or above, and Figma', () => {
  const only = (files, c = {}) => leavingTokens(makeFixture(files), c).map((t) => [t.id, t.use?.id ?? null]);
  const ink = [['--acme-ink', '--acme-text']];
  assert.deepEqual(only({ 'src/theme.css': themeCSS, ...tokenFile() }), ink);
  assert.deepEqual(only({ 'src/theme.css': themeCSS, 'tokens/a.tokens.json': { acme: { text: colour('#223344'), old: { $description: NOTE, ink: colour('#112233') } } } }), [['--acme-old-ink', '--acme-text']]);
  assert.deepEqual(only({ 'src/theme.css': themeCSS.replace('#112233;', '#112233; /* @not-for-new-work @use-instead --acme-text */') }), ink);
  assert.deepEqual(only({ 'src/theme.css': themeCSS.replace('  --acme-ink', '  /* Not for new work, use --acme-text */\n  --acme-ink') }), ink);
  const vars = { color: { light: { 'acme/ink': '#112233', 'acme/text': '#223344' } }, tokenMeta: { 'acme/ink': { description: 'Not for new work. Use acme/text' } } };
  assert.deepEqual(only({ 'src/theme.css': themeCSS, 'src/figma-vars.snapshot.json': vars }), ink);
  assert.deepEqual([...leavingNames(vars)], ['acme/ink']);
  assert.deepEqual(only({ 'src/theme.css': themeCSS, ...tokenFile({}) }), []);
});

test('it is no deprecation, and a token that is deprecated anywhere is past this step', () => {
  const at = (d, more) => tokenSet([{ file: 'a.tokens.json', text: JSON.stringify({ acme: { ink: colour('#112233', { $description: d, ...more }) } }) }]).tokens.get('acme.ink')[0];
  assert.ok(!at(NOTE).deprecated);
  assert.ok(!at(`${NOTE} It will be deprecated later.`).deprecated);
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile({ $description: NOTE, $deprecated: 'use {acme.text}' }) });
  assert.deepEqual(leavingTokens(dir, {}), []);
});

// Each framework and each kind of file: what was there passes, the same thing added in a new file is flagged.
const FORMS = {
  'CSS': ['a.css', '.a { color: var(--acme-ink); }', 'var(--acme-text)'],
  'Sass': ['a.scss', '.a { color: $acme-ink; }', '$acme-text'],
  'Sass, indented': ['a.sass', '.a\n  color: $acme-ink\n', '$acme-text'],
  'Less': ['a.less', '.a { color: @acme-ink; }', '@acme-text'],
  'Vue': ['A.vue', '<template><p class="a">Hi</p></template>\n<style scoped>\n.a { color: var(--acme-ink); }\n</style>', 'var(--acme-text)'],
  'Vue, bound': ['A.vue', '<template><p :style="{ color: \'var(--acme-ink)\' }">Hi</p></template>', 'var(--acme-text)'],
  'React': ['A.jsx', "export const A = () => <p style={{ color: 'var(--acme-ink)' }}>Hi</p>;", 'var(--acme-text)'],
  'React, from the tokens': ['A.tsx', 'export const A = () => <p style={{ color: tokens.acme.ink }}>Hi</p>;', 'acme.text'],
  'Angular, its styles': ['a.component.ts', "@Component({ selector: 'a-a', template: '<p>Hi</p>', styles: [`p { color: var(--acme-ink); }`] })\nexport class A {}", 'var(--acme-text)'],
  'Angular, its template': ['a.component.html', '<p style="color: var(--acme-ink)">Hi</p>', 'var(--acme-text)'],
  'Web Components': ['a-a.js', "class A extends LitElement { static styles = css`p { color: var(--acme-ink); }`; }\ncustomElements.define('a-a', A);", 'var(--acme-text)'],
};
for (const [name, [file, text, use]] of Object.entries(FORMS)) test(`${name}: the use already there passes, a new one is flagged with what to write`, async () => {
  const dir = await recorded({ [`src/old/${file}`]: text });
  assert.deepEqual(await fresh(dir), []);
  put(dir, { [`apps/shop/src/new/${file}`]: `${text}\n${text}` });
  const got = await tokenLeaving(dir, cfg, LATER);
  assert.equal(got.fresh.length, 2, JSON.stringify(got.fresh));
  assert.deepEqual([...new Set(got.fresh.map((f) => `${f.file} ${f.use}`))], [`src/new/${file} ${use}`]);
});

test('utility classes: Tailwind 4 and 3, in Vue, React, Angular and Web Components', async () => {
  const markup = { 'A.vue': '<template><p class="text-ink">Hi</p></template>', 'A.jsx': '<p className="hover:text-ink">Hi</p>', 'a.component.html': '<p [class]="\'text-ink/50\'">Hi</p>', 'a-a.js': 'html`<p class="text-ink">Hi</p>`', 'a.css': '.a { @apply text-ink; }' };
  const v4 = { 'src/theme.css': '@import "tailwindcss";\n@theme {\n  --color-ink: #112233; /* Not for new work, use --color-body */\n  --color-body: #223344;\n}\n' };
  const v3 = { 'src/theme.css': `${themeCSS.replace('#112233;', '#112233; /* Not for new work, use --acme-text */')}@tailwind utilities;\n`, 'tailwind.config.js': "module.exports = { theme: { extend: { colors: { ink: 'var(--acme-ink)', body: 'var(--acme-text)' } } } };" };
  for (const [v, system] of Object.entries({ v4, v3 })) for (const [f, text] of Object.entries(markup)) {
    const dir = makeFixture({ ...system, [`apps/shop/src/old/${f}`]: text });
    await tokenLeaving(dir, cfg, DAY);
    assert.deepEqual(await fresh(dir), [], `${v} ${f}`);
    put(dir, { [`apps/shop/src/new/${f}`]: text });
    const got = (await tokenLeaving(dir, cfg, LATER)).fresh;
    assert.deepEqual(got.map((x) => [x.file, x.use]), [[`src/new/${f}`, 'text-body']], `${v} ${f}`);
  }
});

test('a product that names the token in a Tailwind theme of its own', () => {
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile(), 'apps/shop/app.css': '@import "tailwindcss";\n@theme {\n  --color-brand: var(--acme-ink);\n  --color-copy: var(--acme-text);\n}\n' });
  const [t] = inProduct(leavingTokens(dir, {}), join(dir, 'apps/shop'), [readFileSync(join(dir, 'apps/shop/app.css'), 'utf8')]);
  const [u] = usesIn('<p class="bg-brand">', 'a.html', t);
  assert.equal(writeInstead(t, u), 'bg-copy');
});

test('what is no use: the declaration, a comment, a longer name, another token under it, a test', async () => {
  const [t] = leavingTokens(makeFixture({ 'src/theme.css': themeCSS, ...tokenFile() }), {});
  const none = (text, f = 'a.css') => assert.deepEqual(usesIn(text, f, t), [], text);
  none(':root { --acme-ink: red; }'); none('/* var(--acme-ink) */'); none('.a { color: var(--acme-ink-soft); }'); none('.a { color: $acme-inky; }'); none("el.style.setProperty('--acme-ink', x)", 'a.js');
  const dir = await recorded({ 'src/a.css': '.a {}' });
  put(dir, { 'apps/shop/src/__tests__/a.js': "const c = 'var(--acme-ink)';" });
  assert.deepEqual(await fresh(dir), []);
});

const CARD = '.card {\n  color: var(--acme-ink);\n  border-radius: 4px;\n}\n.card .title { font-weight: 700; margin-block: 8px; }\n.card .price { text-align: end; }\n';
test('an old use stays old: its line moved, the file laid out again, renamed, or put in another folder', async () => {
  const dir = await recorded({ 'src/card.css': CARD });
  const at = join(dir, 'apps/shop/src/card.css');
  writeFileSync(at, `/* Cards */\n\n.top { margin: 0; }\n\n${CARD}`);
  assert.deepEqual(await fresh(dir), []);
  writeFileSync(at, CARD.replace(/\s*\n\s*/g, ' ').replace('color: var(--acme-ink)', 'color:var( --acme-ink )'));
  assert.deepEqual(await fresh(dir), []);
  writeFileSync(at, CARD);
  renameSync(at, join(dir, 'apps/shop/src/product-card.css'));
  assert.deepEqual(await fresh(dir), []);
  put(dir, { 'apps/shop/features/cards/tile.css': `${CARD}.more { gap: 4px; }\n` });
  drop(dir, 'apps/shop/src/product-card.css');
  assert.deepEqual(await fresh(dir), []);
  // The record was not rewritten by any of it.
  assert.deepEqual(JSON.parse(readFileSync(join(dir, LEAVING_FILE), 'utf8')).tokens['--acme-ink'].products.shop, { at: '2026-05-01', files: { 'src/card.css': ['color'] } });
});

test('a rule cut from one file and put in another moved; one more beside it is new', async () => {
  const dir = await recorded({ 'src/a.css': `${CARD}.x { top: 0; }\n`, 'src/b.css': '.b { left: 0; }\n' });
  put(dir, { 'apps/shop/src/a.css': '.x { top: 0; }\n', 'apps/shop/src/b.css': '.b { left: 0; }\n.card { color: var(--acme-ink); }\n' });
  assert.deepEqual(await fresh(dir), []);
  put(dir, { 'apps/shop/src/b.css': '.b { left: 0; }\n.card { color: var(--acme-ink); }\n.new { background: var(--acme-ink); }\n' });
  assert.deepEqual(await fresh(dir), ['shop src/b.css:3 var(--acme-ink → var(--acme-text)'.replace('var(--acme-ink →', '--acme-ink →')]);
});

test('a file that already had one is told apart from the one added to it, and the system\'s own code is read too', async () => {
  const dir = await recorded({ 'src/card.css': CARD }, { 'src/tile.css': '.tile { color: var(--acme-ink); }' });
  put(dir, { 'apps/shop/src/card.css': `${CARD}.late { background: var(--acme-ink); }\n`, 'src/chip.css': '.chip { color: var(--acme-ink); }' });
  const r = await tokenLeaving(dir, cfg, LATER);
  assert.deepEqual(r.fresh.map((f) => [f.product, f.file, f.line, f.had]), [['the system', 'src/chip.css', 1, 0], ['shop', 'src/card.css', 7, 1]]);
  const lines = leavingLines(r).join('\n');
  assert.match(lines, /2 new uses, added after the step was set/);
  assert.match(lines, /shop: src\/card\.css:7 uses --acme-ink \(the file had 1 already\)\. Write var\(--acme-text\)\./);
  assert.match(lines, /replaced by acme\.text: used in 4 places, since 2026-05-01/);
});

test('a token of the system that starts pointing at it is a new use', async () => {
  const dir = await recorded({ 'src/a.css': '.a {}' });
  put(dir, tokenFile(undefined, { link: { $type: 'color', $value: '{acme.ink}' } }));
  const r = await tokenLeaving(dir, cfg, LATER);
  assert.deepEqual(r.fresh.map((f) => [f.product, f.file, f.use]), [['the system', 'tokens/acme.tokens.json', 'acme.text']]);
});

test('a product that could not be read is said, never passed, and a new one is not taken for old', async () => {
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile() });
  const first = await tokenLeaving(dir, cfg, DAY);
  assert.equal(first.state, 'partial');
  assert.match(leavingLines(first).join('\n'), /Could not tell for shop: its code is not on this computer/);
  assert.doesNotMatch(leavingLines(first).join('\n'), /✅/);
  put(dir, { 'apps/shop/src/card.css': CARD });
  const then = await tokenLeaving(dir, cfg, LATER);
  assert.equal(then.state, 'partial');
  assert.deepEqual([then.fresh, then.unrecorded.map((u) => [u.product, u.uses])], [[], [['shop', 1]]]);
  assert.match(leavingLines(then).join('\n'), /shop uses acme\.ink in 1 place, and was not read on the day of the record/);
  // A person takes it up as it is now, and it is held from then on.
  assert.equal((await tokenLeaving(dir, cfg, { record: 'again', today: '2026-06-02' })).wrote, true);
  put(dir, { 'apps/shop/src/late.css': '.l { fill: var(--acme-ink); }' });
  assert.deepEqual(await fresh(dir), ['shop src/late.css:1 --acme-ink → var(--acme-text)']);
});

test('an app in the system\'s own repository that nobody listed is read as the product it is', async () => {
  const app = { 'package.json': { name: 'acme', workspaces: ['apps/*'] }, 'apps/kiosk/package.json': { name: 'kiosk', private: true, dependencies: { acme: '*' } }, 'apps/kiosk/index.html': '<div id="root"></div>', 'apps/kiosk/src/a.css': CARD };
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile(), ...app });
  const first = await tokenLeaving(dir, {}, DAY);
  assert.deepEqual([first.products, first.tokens[0].uses, first.fresh], [1, 1, []]);
  put(dir, { 'apps/kiosk/src/late.css': '.l { fill: var(--acme-ink); }' });
  assert.deepEqual(await fresh(dir, {}), ['kiosk src/late.css:1 --acme-ink → var(--acme-text)']);
  // Listed since, under its own name: it is read once.
  assert.equal((await tokenLeaving(dir, { products: { kiosk: { dir: 'apps/kiosk' } } }, LATER)).products, 1);
});

test('a folder the setup names as more code is read too, and said when it is not there', async () => {
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile(), 'labs/trial/src/a.css': CARD });
  const named = { codeRoots: ['labs/trial', '../not-here'] }, first = await tokenLeaving(dir, named, DAY);
  assert.deepEqual([first.tokens[0].uses, first.unread.map((u) => u.product)], [1, ['not-here']]);
  put(dir, { 'labs/trial/src/late.css': '.l { fill: var(--acme-ink); }' });
  assert.deepEqual(await fresh(dir, named), ['trial src/late.css:1 --acme-ink → var(--acme-text)']);
});

test('--record never lets a new use in, and forgets what has gone', async () => {
  const dir = await recorded({ 'src/card.css': CARD, 'src/b.css': '.b { fill: var(--acme-ink); }' });
  drop(dir, 'apps/shop/src/b.css');
  put(dir, { 'apps/shop/src/late.css': '.l { background: var(--acme-ink); }' });
  const again = await tokenLeaving(dir, cfg, { record: 'again', today: '2026-06-01' });
  assert.equal(again.fresh.length, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, LEAVING_FILE), 'utf8')).tokens['--acme-ink'].products.shop.files, { 'src/card.css': ['color'] });
  assert.equal((await fresh(dir)).length, 1);
});

test('with nothing kept yet and nowhere to keep it, it says so and passes nothing', async () => {
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile(), 'apps/shop/src/card.css': CARD });
  const r = await tokenLeaving(dir, cfg, { record: false });
  assert.deepEqual([r.state, r.wrote, existsSync(join(dir, LEAVING_FILE))], ['partial', false, false]);
  assert.match(leavingLines(r).join('\n'), /is not kept yet, so a new use cannot be told/);
});

test('the token to use instead: none named, unknown, itself, one on its way out, one deprecated', () => {
  const why = (text, more = {}) => { const t = leavingTokens(makeFixture({ 'src/theme.css': themeCSS, ...tokenFile({ $description: text }, more) }), {}).find((x) => x.name === 'acme.ink'); return [t.use?.name ?? null, t.without ?? null]; };
  assert.deepEqual(why('Not for new work'), [null, 'names no token to use instead']);
  assert.deepEqual(why('Not for new work, use {acme.nope}'), [null, 'says to use acme.nope, which is no token of the system']);
  assert.deepEqual(why('Not for new work, use {acme.ink}'), [null, 'names itself as the token to use instead']);
  assert.deepEqual(why('Not for new work, use {acme.mid}', { mid: colour('#333333', { $description: NOTE }) }), ['acme.text', null]);
  assert.deepEqual(why('Not for new work, use {acme.mid}', { mid: colour('#333333', { $description: 'Not for new work' }) }), [null, 'is replaced by acme.mid, which is on its way out too']);
  assert.deepEqual(why('Not for new work, use {acme.mid}', { mid: colour('#333333', { $description: 'Not for new work, use {acme.ink}' }) }), [null, 'is replaced by a token that leads back to it']);
  assert.deepEqual(why('Not for new work, use {acme.mid}', { mid: colour('#333333', { $deprecated: true }) }), [null, 'is replaced by acme.mid, which is deprecated']);
});

test('taken back, its record goes; a new use kept on purpose is left out, with the reason', async () => {
  const dir = await recorded({ 'src/card.css': CARD });
  put(dir, { 'apps/shop/src/late.css': '.l { fill: var(--acme-ink); }' });
  const [f] = (await tokenLeaving(dir, cfg, LATER)).fresh;
  assert.equal(keptWhat(f), 'acme.ink in shop, src/late.css');
  const run = (...args) => spawnSync(process.execPath, [AUDIT, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '' } });
  put(dir, { 'ds-config.json': cfg });
  const before = run('--token-leaving');
  assert.equal(before.status, 1, before.stdout + before.stderr);
  assert.match(before.stdout, /--keep --match <the token>/);
  const keep = run('--keep', '--match', 'acme.ink', '--reason', 'acme.ink stays on the campaign page that ends in June', '--by', 'QA');
  assert.equal(keep.status, 0, keep.stdout + keep.stderr);
  const after = run('--token-leaving');
  assert.equal(after.status, 0, after.stdout + after.stderr);
  assert.match(after.stdout, /kept on purpose: acme\.ink \(acme\.ink stays on the campaign page that ends in June\)/);
  assert.ok(keptKey(`${KEPT_CHECK} :: ${keptWhat(f)}`));
  put(dir, tokenFile({}));
  const gone = run('--token-leaving');
  assert.equal(gone.status, 0);
  assert.match(gone.stdout, /No token is on its way out/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, LEAVING_FILE), 'utf8')).tokens, {});
});

test('the command on CI writes nothing and ends with 2 when it cannot tell', () => {
  const dir = makeFixture({ 'ds-config.json': cfg, 'src/theme.css': themeCSS, ...tokenFile(), 'apps/shop/src/card.css': CARD });
  const r = spawnSync(process.execPath, [AUDIT, '--token-leaving'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: 'true' } });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.equal(existsSync(join(dir, LEAVING_FILE)), false);
});

// ── The edit an agent makes ───────────────────────────────────────────────────────────────────────────────────────
const edited = (dir, file, old_string, new_string, headOf = () => null) => {
  const abs = join(dir, file), was = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
  put(dir, { [file]: old_string ? was.replace(old_string, () => new_string) : new_string });
  return editCheck(old_string ? { tool_name: 'Edit', tool_input: { file_path: abs, old_string, new_string } } : { tool_name: 'Write', tool_input: { file_path: abs, content: new_string } }, { root: dir, cfg, headOf }) ?? '';
};
const SAYS = /on its way out and not for new work; use (\S+?)\.?(?:[\s"\\]|$)/;
test('the edit check: a new use is answered with the token to write, in each framework', () => {
  for (const [name, [file, text, use]] of Object.entries(FORMS)) {
    if (file.endsWith('.sass')) continue;   // the edit check reads what the engine's hook reads: no indented Sass
    const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile() });
    assert.equal(SAYS.exec(edited(dir, `src/pages/${file}`, null, text))?.[1], use, name);
  }
});
test('the edit check: a use that was there stays silent when its line is edited, moved or cut from a file beside it', () => {
  const dir = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile(), 'src/a.css': CARD, 'src/b.css': '.b { left: 0; }\n' });
  assert.doesNotMatch(edited(dir, 'src/a.css', 'color: var(--acme-ink);', 'color: var(--acme-ink); /* kept */'), SAYS);
  const git = (...a) => execFileSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...a], { cwd: dir, stdio: 'pipe' });
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'x');
  put(dir, { 'src/a.css': '.x { top: 0; }\n' });
  const head = () => '.b { left: 0; }\n';
  assert.doesNotMatch(edited(dir, 'src/b.css', '.b { left: 0; }', '.b { left: 0; }\n.card { color: var(--acme-ink); }', head), SAYS);
  assert.match(edited(dir, 'src/b.css', '.card {', '.late { background: var(--acme-ink); }\n.card {', head), SAYS);
});
test('the edit check never offers it: a value it shares goes to the other token, one only it holds to its replacement', () => {
  const dir = makeFixture({ 'src/theme.css': `${themeCSS}:root { --acme-deep: #112233; }\n`, ...tokenFile() });
  assert.match(edited(dir, 'src/a.css', null, '.a { color: #112233; }'), /use var\(--acme-deep\)/);
  const alone = makeFixture({ 'src/theme.css': themeCSS, ...tokenFile() });
  assert.match(edited(alone, 'src/a.css', null, '.a { color: #112233; }'), /value of --acme-ink, which is on its way out and not for new work; use var\(--acme-text\)/);
  assert.doesNotMatch(edited(alone, 'src/a.css', null, '.a { color: var(--acme-inc); }'), /use var\(--acme-ink\)|--acme-ink\b/);
  assert.equal(editTruth(alone, {}).leaving.length, 1);
});
test('one edit alone: as many as the file had pass, and only a line the edit added is named', () => {
  const tokens = leavingTokens(makeFixture({ 'src/theme.css': themeCSS, ...tokenFile() }), {}), use = '.a { color: var(--acme-ink); }';
  assert.deepEqual(newInEdit({ before: [use], after: use, added: [use], file: 'a.css' }, tokens), []);
  assert.deepEqual(newInEdit({ before: [''], after: use, added: [], file: 'a.css' }, tokens), []);
  assert.deepEqual(newInEdit({ before: [use], after: `${use}\n.b { fill: var(--acme-ink); }`, added: ['.b { fill: var(--acme-ink); }'], file: 'a.css' }, tokens).map((f) => [f.line, f.use]), [[2, 'var(--acme-text)']]);
});

test('asked by an agent: the answer says what to use instead, and a colour never leads to it', () => {
  const dir = makeFixture({ 'ds-config.json': {}, 'src/theme.css': themeCSS, 'contracts/catalog.json': { components: {} }, 'contracts/tokens.json': tokenFile()['tokens/acme.tokens.json'], ...tokenFile() });
  const ask = (q) => spawnSync(process.execPath, [QUERY, q], { cwd: dir, encoding: 'utf8' }).stdout;
  assert.match(ask('acme/ink'), /on its way out, not for new work: use acme\.text/);
  assert.doesNotMatch(ask('#112233'), /acme\/ink/);
});

test('no suggestion names it: a Figma value matched to a token, a colour that passes the contrast', () => {
  const vars = { color: { light: { 'acme/ink': '#112233', 'acme/text': '#112233' } }, tokenMeta: { 'acme/ink': { description: 'Not for new work, use acme/text' } } };
  const args = { failing: 'acme/pale', colours: { light: '#cccccc' }, grounds: [{ mode: 'light', colour: '#ffffff' }], palette: { light: { 'acme/pale': '#cccccc', 'acme/ink': '#767676', 'acme/text': '#112233' } }, primitives: true };
  assert.match(JSON.stringify(nearestPassing(args)), /acme\/ink/);
  assert.doesNotMatch(JSON.stringify(nearestPassing({ ...args, leaving: leavingNames(vars) })), /acme\/ink/);
  assert.doesNotMatch(JSON.stringify(figmaMatches({ chip: { root: { background: '#112233' } } }, vars)), /acme\/ink/);
});
