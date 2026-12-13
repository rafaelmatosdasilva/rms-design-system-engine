import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tempDir } from './helpers.mjs';
import { codeOverrides, figmaDetaches, proposals, proposalLines, proposalsMarkdown, recordDecision, readDecided } from '../lib/proposals.mjs';

const classes = { button: '.btn', card: '.card' };
const files = [
  { file: '../shop/src/shop.css', product: true, productName: 'shop', text: '.btn {\n  color: red;\n}\n.page .btn--primary { padding: 4px 8px; --x: 1 }\n.title { padding: 2px }\n' },
  { file: '../admin/src/Panel.vue', product: true, productName: 'admin', text: '<template>\n  <Button style="padding: 6px">Go</Button>\n</template>\n<style>\n.card { border-radius: 0 }\n</style>\n' },
  { file: '../docs/src/App.jsx', product: true, productName: 'docs', text: '<Card style={{ borderRadius: 0, padding: 12 }} />' },
  { file: 'src/button.css', product: false, productName: null, text: '.btn { padding: 8px }' },
];

test('a product rule that styles a system component, and an inline style on its tag, are overrides; the system\'s own rules and custom properties are not', () => {
  const o = codeOverrides(files, classes);
  assert.deepEqual(o.map((x) => [x.product, x.component, x.property, x.value, x.line]), [
    ['shop', 'button', 'color', 'red', 1],
    ['shop', 'button', 'padding', '4px 8px', 4],
    ['admin', 'card', 'border-radius', '0', 5],
    ['admin', 'button', 'padding', '6px', 2],
    ['docs', 'card', 'border-radius', '0', 1],
    ['docs', 'card', 'padding', '12', 1],
  ]);
});

test('a frame detached from a system component in a product\'s screen is a detach of that component', () => {
  const screens = [{ id: '1:1', name: 'Shop home', tree: { children: [{ kind: 'frame', detached: 'Card', children: [{ kind: 'frame', detached: 'Unknown thing' }] }] } }, { id: '2:2', name: 'Admin list', tree: { kind: 'frame', detached: 'card' } }];
  const d = figmaDetaches(screens, { names: ['card', 'button'], productOf: (s) => s.name.split(' ')[0].toLowerCase() });
  assert.deepEqual(d, [{ component: 'card', product: 'shop', screen: 'Shop home' }, { component: 'card', product: 'admin', screen: 'Admin list' }]);
});

test('the same override in two products becomes a proposal with its evidence and reach, and one product alone does not', () => {
  const list = proposals({ overrides: codeOverrides(files, classes), detaches: [{ component: 'card', product: 'shop', screen: 'A' }, { component: 'card', product: 'admin', screen: 'B' }], reach: { button: ['admin', 'docs', 'shop'] } });
  assert.deepEqual(list.map((p) => p.id), ['detach:card', 'override:button:padding', 'override:card:border-radius']);
  const pad = list.find((p) => p.id === 'override:button:padding');
  assert.deepEqual(pad.products, ['shop', 'admin']);
  assert.deepEqual(pad.reach, ['admin', 'docs', 'shop']);
  assert.match(pad.what, /2 products set it themselves \(4px 8px · 6px\)/);
  assert.ok(!list.some((p) => p.id === 'override:button:color'));
  const lines = proposalLines(list);
  assert.match(lines[0], /3 proposals drafted/);
  assert.doesNotMatch(proposalsMarkdown(list), /;/);
});

test('a decision is kept with who made it, a rejection must say why, and a decided proposal is said in one line', () => {
  const dir = tempDir('proposals-');
  {
    assert.throws(() => recordDecision(dir, 'detach:card', { verdict: 'rejected', by: 'QA' }), /says why/);
    assert.throws(() => recordDecision(dir, 'detach:card', { verdict: 'accepted' }), /who made it/);
    recordDecision(dir, 'detach:card', { verdict: 'rejected', reason: 'each product needs its own layout', by: 'QA', at: '2026-11-15T10:00:00Z' });
    const list = proposals({ detaches: [{ component: 'card', product: 'shop', screen: 'A' }, { component: 'card', product: 'admin', screen: 'B' }], decided: readDecided(dir) });
    assert.deepEqual(proposalLines(list), ['   detach:card: rejected by QA on 2026-11-15: each product needs its own layout']);
  }
});

test('the way back: a system component one product alone uses, and one carrying a product\'s words, each offered back with the four questions', async () => {
  const { wayBack, proposalLines, proposalsMarkdown, PROMOTION_QUESTIONS } = await import('../lib/proposals.mjs');
  const reach = { promoTile: ['Shop'], badge: ['Shop', 'Admin'], chip: ['Shop'] };
  const own = { badge: { file: 'src/badge.vue', text: '<span class="badge">{{ label }}</span>\n<script>const from = "shop-api";</script>' }, promoTile: { file: 'src/promoTile.vue', text: '<div class="promoTile" />' } };
  const list = wayBack({ reach, products: ['Shop', 'Admin'], own, held: { chip: ['promoTile'] }, since: (c) => (c === 'promoTile' ? '2026-10-02' : null) });
  // chip sits inside promoTile, so it serves the system through it.
  assert.deepEqual(list.map((p) => p.id), ['one-product:promoTile', 'product-words:badge']);
  assert.equal(list[0].what, 'promoTile is the system\'s, and only Shop uses it (since 2026-10-02). Promote it for a second product, send it back to Shop, or keep it.');
  assert.deepEqual(list[1].seen, [{ product: 'Shop', at: 'src/badge.vue', value: 'shop' }]);
  assert.match(list[1].what, /carries Shop's words in its own code \(shop\)\. Take them out and pass them in, or send it back to Shop\./);
  for (const p of list) assert.equal(p.questions, PROMOTION_QUESTIONS);
  assert.equal(PROMOTION_QUESTIONS.length, 4);
  // One product in the whole project: nothing to ask a second product.
  assert.deepEqual(wayBack({ reach, products: ['Shop'], own }), []);
  const lines = proposalLines(list).join('\n');
  assert.match(lines, /2 proposals drafted from how the products use the system: 0 the same workaround in two or more products, 2 a component one product holds the system to/);
  assert.match(lines, /answers the same four: Can what it knows of one product come out of it/);
  assert.match(lines, /accept sends it back to its product, and a rejection keeps it in the system/);
  assert.ok(!lines.includes(';'));
  assert.equal(proposalsMarkdown(list).split('Before it is decided:').length, 3);
});

test('the way back, read from a project: the component\'s own file, what holds it, and since when its product uses it', async () => {
  const { projectProposals } = await import('../lib/proposals.mjs');
  const { spawnSync } = await import('node:child_process');
  const { writeFileSync: w, mkdirSync: md } = await import('node:fs');
  const { join: j } = await import('node:path');
  const dir = tempDir('way-back-');
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
  for (const d of ['src', 'apps/shop/src', 'apps/admin/src']) md(j(dir, d), { recursive: true });
  w(j(dir, 'figma-structure.snapshot.json'), JSON.stringify({ components: { promoTile: {}, badge: {}, chip: {} } }));
  w(j(dir, 'ds-config.json'), JSON.stringify({ paths: { plugins: ['shop', 'admin'] } }));
  w(j(dir, 'src/promoTile.vue'), '<template><div class="promoTile"><Chip /></div></template>');
  w(j(dir, 'src/chip.vue'), '<template><span class="chip" /></template>');
  w(j(dir, 'src/badge.vue'), '<template><span class="badge">Admin only</span></template>');
  w(j(dir, 'apps/shop/src/Home.vue'), '<template><main><PromoTile /><Badge /></main></template>');
  w(j(dir, 'apps/admin/src/Home.vue'), '<template><main><Badge /></main></template>');
  git('init', '-q'); git('config', 'user.email', 'a@example.com'); git('config', 'user.name', 'QA');
  git('add', '.'); git('commit', '-qm', 'start');
  const { list } = await projectProposals(dir, JSON.parse('{"paths":{"plugins":["shop","admin"]}}'));
  const ids = list.map((p) => p.id);
  assert.ok(ids.includes('one-product:promoTile'), ids.join(', '));
  assert.ok(!ids.includes('one-product:chip'), 'chip is held by promoTile, and no product uses it on its own');
  assert.ok(ids.includes('product-words:badge'), ids.join(', '));
  assert.match(list.find((p) => p.id === 'one-product:promoTile').what, /only Shop uses it \(since \d{4}-\d{2}-\d{2}\)/);
});
