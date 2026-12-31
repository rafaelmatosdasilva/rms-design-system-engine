// page-render.mjs: a prototype page in the project's own code drawn at each screen width, its words as written and
// 40% longer. A React page here (the engine's stand-in draws it); a Vue page goes through the project's own build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../lib/cdp.mjs';
import { loadTypeScript } from '../lib/component-harness.mjs';
import { stressPage } from '../lib/page-render.mjs';
import { tempDir } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });
const project = (jsx, css = '') => {
  const dir = tempDir('page-render-');
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'Orders.jsx'), jsx);
  writeFileSync(join(dir, 'prototypes', 'orders.css'), css);
  return dir;
};
const skip = !CHROME ? 'no Chrome available' : !loadTypeScript(process.cwd()) ? 'TypeScript is not installed globally (npm install -g typescript)' : false;

test('a part wider than a phone, and a label cut short, are found with their words', { skip, timeout: 120000 }, async () => {
  const dir = project(`import './orders.css';
export default function Orders() { return (<main><h1>Orders</h1><div className="acme-strip">Open orders this month</div>
  <button className="acme-tab">Recently closed orders</button></main>); }`, '.acme-strip{width:600px}.acme-tab{width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}');
  const r = await stressPage(dir, {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.widths, ['Phone (375px)', 'Tablet (768px)', 'Desktop (1280px)']);
  assert.ok(r.findings.some((f) => f.kind === 'wide' && f.component === '.acme-strip' && f.widths.includes('Phone (375px)')), JSON.stringify(r.findings));
  assert.ok(r.findings.some((f) => f.kind === 'cut' && /Recently closed/.test(f.text)), JSON.stringify(r.findings));
});

test('a page that fits says nothing; one it cannot draw says why', { skip, timeout: 120000 }, async () => {
  const ok = await stressPage(project('export default function Orders() { return (<main><h1>Orders</h1><p>None yet.</p></main>); }'), {}, 'prototypes/Orders.jsx');
  assert.deepEqual(ok.findings, []);
  assert.match((await stressPage(project(''), {}, 'prototypes/Orders.svelte')).why, /not built yet/);
});

test('a page that throws as it draws is said to be the page\'s to fix, and its words for a screen reader alone are never cut', { skip, timeout: 120000 }, async () => {
  const thrown = await stressPage(project('export default function Orders() { const o = undefined; return (<main>{o.length}</main>); }'), {}, 'prototypes/Orders.jsx');
  assert.equal(thrown.threw, true); assert.match(thrown.why, /threw as it drew/);
  const r = await stressPage(project(`import './orders.css';
export default function Orders() { return (<main><h1>Orders</h1><label className="acme-hidden" htmlFor="q">Search every order</label><input id="q" /></main>); }`, '.acme-hidden{position:absolute;width:1px;height:1px;overflow:hidden;white-space:nowrap}#q{height:40px}'), {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why); assert.ok(!r.findings.some((f) => /Search every order/.test(f.text ?? '')), JSON.stringify(r.findings));
});

test('two pages of a project checked at once are each answered about itself, and a tick box that fills when clicked does something', { skip, timeout: 120000 }, async () => {
  const dir = project('export default function Orders() { return (<main><h1>Orders</h1><button className="orders-only">Inert order</button></main>); }');
  writeFileSync(join(dir, 'prototypes', 'Tiles.jsx'), 'export default function Tiles() { return (<main><h1>Tiles</h1><label><input type="checkbox" /> Pick a tile</label><label><input type="radio" name="r" /> Only one</label></main>); }');
  const [a, b] = await Promise.all(['Orders', 'Tiles'].map((n) => stressPage(dir, {}, `prototypes/${n}.jsx`)));
  assert.ok(!a.why && !b.why, `${a.why} ${b.why}`);
  assert.deepEqual(a.interactions.filter((i) => i.kind === 'acts').map((i) => [i.by, i.changed]), [['Inert order', false]]);
  assert.deepEqual(b.interactions.filter((i) => i.kind === 'acts').map((i) => [i.by, i.changed]), [['Pick a tile', true], ['Only one', true]]);
});
