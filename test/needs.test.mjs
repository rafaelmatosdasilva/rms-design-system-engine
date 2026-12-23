// Everything the products ask of the system in one list: one entry a need, joined only on the same component, option,
// token or value, the need most products share first, and a decision on it answering the requests, the proposals and
// the adoption plans. Read alike from Vue, React, Angular and Web Components.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir, budget } from './helpers.mjs';
import { valueNeed, requestNeed, requestIds, requestEntries, proposalEntries, planEntries, needsFrom, answerProposals, needLines, needsMarkdown, needsAsRequests, projectNeeds, decideNeed, decidedNeeds } from '../lib/needs.mjs';
import { requestKey, requestsFrom, DECISIONS, decideRequest, gapsNow } from '../lib/requests.mjs';
import { proposals, codeOverrides, recordDecision, readDecided, projectProposals } from '../lib/proposals.mjs';
import { adoptionPlan, planLines, planMarkdown, readPlanInputs } from '../lib/adoption-plan.mjs';
import { gatherDecisions } from '../lib/decisions.mjs';
import { scriptStyles } from '../lib/a11y-static.mjs';
import { mergeGaps } from '../lib/prototype-pieces.mjs';
import { route } from '../lib/route.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const over = (product, value, file = `../${product}/a.css`, property = 'color', component = 'button') => ({ component, property, value, product, file, line: 2, selector: '.btn' });
const typed = (product, value, n, kind = 'colour') => ({ product, items: adoptionPlan({ product, census: { files: [{ file: `../${product}/a.css`, findings: Array.from({ length: n }, (_, i) => ({ line: i + 1, kind, value, token: null })) }] } }).items });
const all = ({ gaps = {}, askerOf, overrides = [], detaches = [], plans = [], decided = {}, answers = {}, parts = {}, components = ['button', 'card'] }) => {
  const ids = requestIds(gaps, { components, answers, keyOf: requestKey });
  const first = [...requestEntries(requestsFrom({ merged: mergeGaps(gaps), answers }), { ids, askerOf }), ...planEntries(plans)];
  const list = proposals({ overrides, detaches });
  return needsFrom({ entries: [...first, ...proposalEntries(list, { overrides, detaches, asked: new Set(first.filter((e) => e.starts).map((e) => e.id)) })], decided, parts, today: '2026-12-23' });
};
const page = (product) => (name) => ({ product, seen: 'code', file: name });

test('one need seen in all three lists is one entry, each product once, its places never counted twice', () => {
  const needs = all({
    gaps: { '../shop/Cart.vue': [{ kind: 'token', need: '#F60' }], Orders: [{ kind: 'token', need: 'rgb(255, 102, 0)' }] },
    askerOf: (n) => (n === 'Orders' ? { product: 'admin', seen: 'design' } : page('shop')(n)),
    overrides: [over('shop', '#ff6600'), over('admin', '#f60')],
    plans: [typed('shop', '#ff6600', 5), typed('admin', '#FF6600', 3)],
  });
  assert.equal(needs.length, 1);
  const [n] = needs;
  assert.equal(n.id, 'value:colour:#ff6600');
  assert.deepEqual(n.products.map((p) => [p.name, p.seen]), [['shop', { code: 6 }], ['admin', { code: 3, design: 1 }]], 'the override is one of the places the plan counted in that file');
  assert.deepEqual(n.lists.proposals, ['override:button:color']);
  assert.deepEqual(n.lists.plans, ['shop', 'admin']);
  assert.equal(n.lists.requests.length, 2);
  const said = needLines(needs, { DECISIONS }).join('\n');
  assert.match(said, /1\. A token for the colour #ff6600 \(2 products, 10 places\)/);
  assert.match(said, /admin: 3 places in its code, 1 place in its design/);
  assert.match(said, /one need because each is about the colour #ff6600/);
  assert.doesNotMatch(said + needsMarkdown(needs, { DECISIONS }), /;/);
});

test('the need most products share comes first, then the most places, and a decided one last', () => {
  const input = {
    detaches: ['shop', 'admin', 'docs'].map((product) => ({ component: 'card', product, screen: `${product} home` })),
    overrides: [over('shop', '1px', 'a.css', 'padding'), over('admin', '2px', 'b.css', 'padding')],
    plans: [typed('shop', '#ff6600', 40)],
  };
  assert.deepEqual(all(input).map((n) => n.id), ['detach:card', 'override:button:padding', 'value:colour:#ff6600'], 'forty places in one product never outrank two products');
  const later = all({ ...input, decided: { 'detach:card': { decision: 'out', why: 'on purpose', by: 'QA', at: '2026-12-20' } } });
  assert.deepEqual(later.map((n) => [n.id, n.status]), [['override:button:padding', 'open'], ['value:colour:#ff6600', 'open'], ['detach:card', 'decided']]);
  const due = all({ ...input, decided: { 'detach:card': { decision: 'for-now', lookAgain: '2026-12-23', by: 'QA' } } });
  assert.deepEqual([due[0].id, due[0].status], ['detach:card', 'look again']);
});

test('needs stay apart where the engine cannot name what they share', () => {
  // The same number for another job, or with no job said, is not the same need.
  assert.notEqual(valueNeed('spacing', '13px'), valueNeed('radius', '13px'));
  assert.equal(valueNeed('spacing', '1rem'), valueNeed('spacing', '16px'));
  assert.equal(requestNeed({ kind: 'token', need: '13px' }), null);
  assert.equal(requestNeed({ kind: 'token', need: '13px', note: 'padding: 13px is not a spacing value of the design system' }), 'value:spacing:13px');
  assert.equal(requestNeed({ kind: 'token', need: '13px', note: 'rounded-[13px] is outside the theme; 13px is not a design-system value' }), 'value:radius:13px');
  assert.equal(requestNeed({ kind: 'token', need: 'an orange like the brand' }), null);
  // The same words from two askers who mean two things name neither.
  const gaps = { A: [{ kind: 'token', need: '13px', note: 'p-[13px] is outside' }], B: [{ kind: 'token', need: '13px', note: 'rounded-[13px] is outside' }] };
  assert.equal(requestIds(gaps, { keyOf: requestKey })['token|13px'], 'request:token|13px');
  // A component's name in a request is not enough: only its property and nothing else.
  assert.equal(requestNeed({ kind: 'option', need: 'padding on the Button' }, ['button']), 'override:button:padding');
  assert.equal(requestNeed({ kind: 'option', need: 'a compact button padding' }, ['button']), null);
  assert.equal(requestNeed({ kind: 'component', need: 'a button' }, ['button']), null);
  // Two products that override one property with different colours ask for an option, not for either colour.
  const needs = all({ overrides: [over('shop', '#ff6600'), over('admin', '#00f')], plans: [typed('shop', '#ff6600', 4)], detaches: ['shop', 'admin'].map((product) => ({ component: 'button', product, screen: 'x' })) });
  assert.deepEqual(needs.map((n) => n.id).sort(), ['detach:button', 'override:button:color', 'value:colour:#ff6600']);
  assert.equal(needs.find((n) => n.id === 'override:button:color').joined, null);
});

test('a product with fewer places adds to a need another one asks, and never makes one', () => {
  assert.deepEqual(all({ plans: [typed('shop', '#ff6600', 2), typed('admin', '#ff6600', 2)] }), []);
  const [n] = all({ plans: [typed('shop', '#ff6600', 3), typed('admin', '#ff6600', 1)] });
  assert.deepEqual(n.products.map((p) => p.name), ['shop', 'admin']);
  const [o] = all({ gaps: { Orders: [{ kind: 'option', need: 'button padding' }] }, overrides: [over('shop', '2px', 'a.css', 'padding')] });
  assert.deepEqual([o.id, o.products.map((p) => p.name), o.others.map((p) => p.name)], ['override:button:padding', ['shop'], ['Orders']]);
});

test('a request the tracker calls a duplicate joins the one it repeats', () => {
  const gaps = { Orders: [{ kind: 'component', need: 'a date picker' }], Signup: [{ kind: 'component', need: 'a calendar field' }] };
  assert.equal(all({ gaps }).length, 2);
  const joined = all({ gaps, answers: { 'component|a calendar field': { state: 'duplicate', of: 'component|a date picker' } } });
  assert.deepEqual(joined.map((n) => [n.id, n.others.length]), [['request:component|a date picker', 2]]);
});

test('a script\'s own styles are read, with their lines, and nothing else of it', () => {
  const lit = 'const a = "#111";\nstatic styles = css`\n  a { color: #f60; }\n  b { color: ${x}; }\n`;';
  assert.equal(scriptStyles(lit).split('\n')[2].trim(), 'a { color: #f60; }');
  assert.doesNotMatch(scriptStyles(lit), /#111|\$\{/);
  assert.match(scriptStyles("@Component({ selector: 'x-a', styles: [`:host { color: #f60 }`, 'b { gap: 3px }'], template: `<i title=\"#222\"></i>` })\nexport class A {}"), /color: #f60[\s\S]*gap: 3px/);
  assert.doesNotMatch(scriptStyles("@Component({ selector: 'x-a', styles: [`a{}`], template: `<i title=\"#222\"></i>` })\nexport class A {}"), /#222/);
  assert.match(scriptStyles('const B = styled.button`color: #f60;`;'), /color: #f60/);
});

// One system and two products in each framework. Each product colours the system's button with a colour of its own.
const SYSTEM = {
  vue: { 'src/components/Button.vue': '<template><button class="btn"><slot /></button></template>\n' },
  react: { 'src/components/Button.jsx': 'export function Button({ children }) { return <button className="btn">{children}</button>; }\n' },
  angular: { 'src/components/button.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-button', standalone: true, template: '<ng-content />' })\nexport class ButtonComponent {}\n" },
  lit: { 'src/components/button.ts': "import { LitElement, html } from 'lit';\nexport class AcmeButton extends LitElement { render() { return html`<slot></slot>`; } }\ncustomElements.define('acme-button', AcmeButton);\n" },
};
const PRODUCT = {
  vue: { 'Home.vue': '<template>\n  <Button :style="{ color: \'#ff6600\' }">Go</Button>\n</template>\n<style>\n.a { color: #ff6600 }\n.b { color: #ff6600 }\n.c { color: #ff6600 }\n</style>\n' },
  react: { 'Home.jsx': "import { Button } from '../../../src/components/Button.jsx';\nconst Box = styled.div`\n  color: #ff6600;\n  border-color: #ff6600;\n  background: #ff6600;\n`;\nexport const Home = () => <Button style={{ color: '#ff6600' }}>Go</Button>;\n" },
  angular: { 'home.component.ts': "@Component({ selector: 'app-home', template: `<acme-button [style.color]=\"'#ff6600'\">Go</acme-button>`, styles: [`\n.a { color: #ff6600 }\n.b { color: #ff6600 }\n.c { color: #ff6600 }\n`] })\nexport class HomeComponent {}\n" },
  lit: { 'home.ts': "class AppHome extends LitElement {\n  static styles = css`\n    acme-button { color: #ff6600; }\n    .a { color: #ff6600; }\n    .b { color: #ff6600; }\n  `;\n  render() { return html`<acme-button>Go</acme-button>`; }\n}\n" },
};
function project(framework) {
  const dir = tempDir(`needs-${framework}-`);
  const put = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); };
  put('package.json', '{"name":"@acme/ds","version":"1.0.0"}');
  put('ds-config.json', JSON.stringify({ pluginDirs: { shop: 'apps/shop', admin: 'apps/admin' }, paths: { themeCSS: 'src/theme.css', plugins: ['shop', 'admin'] } }));
  put('src/theme.css', ':root { --color-text: #111111; --space-1: 4px; }\n');
  put('figma-structure.snapshot.json', JSON.stringify({ components: { button: {} } }));
  for (const [f, t] of Object.entries(SYSTEM[framework])) put(f, t);
  for (const p of ['shop', 'admin']) for (const [f, t] of Object.entries(PRODUCT[framework])) put(`apps/${p}/src/${f}`, t);
  put('.design-system-engine-out/prototypes/gaps.json', JSON.stringify({ byPrototype: { Orders: [{ kind: 'token', need: '#F60' }, { kind: 'component', need: 'a date picker' }] } }));
  return { dir, cfg: JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')) };
}

for (const framework of Object.keys(SYSTEM)) test(`${framework}: the three lists of a real project become one need, and a decision on it answers all three`, async () => {
  const { dir, cfg } = project(framework);
  const { needs, rows } = await projectNeeds(dir, cfg);
  const n = needs[0];
  assert.equal(n.id, 'value:colour:#ff6600', JSON.stringify(needs.map((x) => x.id)));
  assert.deepEqual(n.products.map((p) => p.name), ['Admin', 'Shop']);
  assert.ok(n.products.every((p) => p.seen.code >= 3), JSON.stringify(n.products));
  assert.deepEqual([n.lists.requests, n.lists.proposals, n.lists.plans.length], [['token|#f60'], ['override:button:color'], 2]);
  assert.ok(needs.some((x) => x.id === 'request:component|a date picker'), 'what shares nothing stays on its own');

  await assert.rejects(decideNeed(dir, n, 'out', { by: 'QA', rows }), /needs its reason/);
  await decideNeed(dir, n, 'out', { why: 'orange is a campaign colour', by: 'Design lead', rows });
  const answers = await decidedNeeds(dir, cfg);
  // The requests, the proposals, the plan of each product, and the list itself.
  assert.equal(JSON.parse(readFileSync(join(dir, 'design-system-engine-requests.json'), 'utf8')).requests['token|#f60'].decision, 'out');
  assert.equal((await projectProposals(dir, cfg)).list.find((p) => p.id === 'override:button:color').decision.verdict, 'rejected');
  const inputs = await readPlanInputs(dir, cfg);
  for (const p of inputs.products) {
    const plan = adoptionPlan({ product: p.name, census: p.census, answers });
    assert.ok(!plan.steps.some((s) => s.items.some((i) => i.need === n.id)), 'no longer asked');
    assert.match(planLines(plan).join('\n'), /Answered by the system's team[\s\S]*#ff6600[\s\S]*said Design lead, because orange is a campaign colour/);
    assert.match(planMarkdown(plan), /## Answered by the system's team/);
  }
  const after = (await projectNeeds(dir, cfg)).needs;
  assert.deepEqual([after.at(-1).id, after.at(-1).status], [n.id, 'decided']);
  // Agents are told once.
  assert.equal(gatherDecisions(dir).all.filter((d) => /orange is a campaign/.test(d.why ?? '')).length, 1);
});

test('a decision answers what joins the need later, and one taken on its request counts for the need', async () => {
  const { dir, cfg } = project('vue');
  const gaps = join(dir, '.design-system-engine-out', 'prototypes', 'gaps.json');
  writeFileSync(gaps, '{"byPrototype":{}}');
  const { needs } = await projectNeeds(dir, cfg);
  await decideNeed(dir, needs[0], 'system', { by: 'Design lead' });
  assert.equal(gatherDecisions(dir).all.filter((d) => /the colour #ff6600/.test(d.what)).length, 1, 'a need with no request reaches the decisions once');
  writeFileSync(gaps, JSON.stringify({ byPrototype: { Orders: [{ kind: 'token', need: '#F60' }] } }));
  const { rows, needs: now } = await projectNeeds(dir, cfg);
  assert.deepEqual([rows[0].status, rows[0].decision, now[0].status], ['decided', 'system', 'decided']);
  // Decided again on the request itself: the later word, for the need too.
  decideRequest(dir, 'token|#f60', 'product', { by: 'QA', need: '#F60', kind: 'token' });
  assert.equal((await decidedNeeds(dir, cfg))['value:colour:#ff6600'].decision, 'product');
  assert.ok(Object.keys(await gapsNow(dir, cfg)).length);
});

test('a decision on a proposal that only shares the value answers that proposal alone', async () => {
  const { dir, cfg } = project('react');
  recordDecision(dir, 'override:button:color', { verdict: 'rejected', reason: 'the button keeps its colour', by: 'QA' });
  const [n] = (await projectNeeds(dir, cfg)).needs;
  assert.deepEqual([n.id, n.status, n.parts.map((p) => p.ref)], ['value:colour:#ff6600', 'open', ['override:button:color']]);
  assert.match(needLines([n], { DECISIONS }).join('\n'), /override:button:color on its own: rejected by QA: the button keeps its colour/);
  await decideNeed(dir, n, 'system', { by: 'Design lead' });
  assert.equal(readDecided(dir)['override:button:color'].verdict, 'rejected', 'what a person answered by itself keeps its answer');
});

test('accepted for now is open again on its day, in the proposals as in the need', () => {
  const list = proposals({ overrides: [over('shop', '1px', 'a.css', 'padding'), over('admin', '2px', 'b.css', 'padding')] });
  const d = { decision: 'for-now', by: 'QA', at: '2026-12-01', lookAgain: '2026-12-20' };
  assert.equal(answerProposals(list, { 'override:button:padding': d }, { today: '2026-12-10' })[0].decision.verdict, 'for-now');
  assert.equal(answerProposals(list, { 'override:button:padding': { ...d, due: true } }, { today: '2026-12-23' })[0].decision, null);
  assert.deepEqual(Object.keys(needsAsRequests({ requests: { a: { asks: 'x', through: 'need' } }, needs: { x: {}, y: {} } })), ['y']);
});

test('the command lists the needs, writes them, and records a decision by the need\'s id', () => {
  const { dir } = project('vue');
  const run = (...a) => spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1', NO_COLOR: '1' }, timeout: budget(120000) });
  let r = run('--needs');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /NEEDS {2}2 open · 0 decided/);
  assert.match(r.stdout, /NEXT: the system's team decides each open need/);
  assert.match(readFileSync(join(dir, '.design-system-engine-out/handback/needs.md'), 'utf8'), /## A token for the colour #ff6600/);
  r = run('--need', 'value:colour:#ff6600', '--decide', 'system', '--by', 'Design lead');
  assert.match(r.stdout, /✅ the colour #ff6600: brought into the system by Design lead\. Answered in the requests and the proposals and the adoption plans/, r.stdout + r.stderr);
  assert.match(run('--requests').stdout, /Decided {2}token "#F60".* · brought into the system/);
  assert.match(run('--proposals').stdout, /override:button:color: accepted by Design lead/);
  assert.match(run('--adoption-plan', 'shop').stdout, /the system will have it: use it once it does, said Design lead/);
  assert.match(run('--need', 'value:colour:#000000', '--decide', 'system', '--by', 'x').stdout, /❌ No need value:colour:#000000/);
  assert.equal(readDecided(dir)['override:button:color'].need, 'value:colour:#ff6600');
});

test('asked for in a person\'s words, in English and Portuguese, and never taken from a request beside it', () => {
  for (const t of ['what do our products need from the design system?', 'what should the system build next?', 'list everything the products ask of the system', 'which needs do most products share?', 'o que é que os produtos pedem ao sistema?'])
    assert.deepEqual(route(t).run, ['rms-design-system-engine --needs'], t);
  assert.deepEqual(route('what do our products keep working around?').run, ['rms-design-system-engine --proposals']);
  assert.deepEqual(route('make an adoption plan for shop').run, ['rms-design-system-engine --adoption-plan shop']);
});

test('an override is read from each framework\'s own way of writing it', () => {
  const file = (name, text) => ({ file: `../shop/${name}`, text, product: true, productName: 'shop' });
  const tags = { button: [{ tag: 'acme-button', attrs: [] }], link: [{ tag: 'a', attrs: ['acmelink'] }] };
  const read = (name, text) => codeOverrides([file(name, text)], {}, tags).map((o) => [o.component, o.property, o.value]);
  assert.deepEqual(read('a.html', '<acme-button [style.padding.px]="4">x</acme-button>'), [['button', 'padding', '4px']]);
  assert.deepEqual(read('a.ts', "html`<acme-button style=${styleMap({ padding: '4px' })}></acme-button>`"), [['button', 'padding', '4px']]);
  assert.deepEqual(read('a.css', 'acme-button { gap: 3px }\nacme-button-group { gap: 9px }\n[acmelink] { color: red }'), [['button', 'gap', '3px'], ['link', 'color', 'red']]);
  assert.deepEqual(read('a.html', '<a acmelink style="color: red">x</a><a style="color: blue">y</a>'), [['link', 'color', 'red']]);
});
