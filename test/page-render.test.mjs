// page-render.mjs: a prototype page in the project's own code drawn at each screen width, its words as written and
// 40% longer. A React page here (the engine's stand-in draws it); a Vue page goes through the project's own build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../lib/cdp.mjs';
import { loadTypeScript } from '../lib/component-harness.mjs';
import { stressPage } from '../lib/page-render.mjs';
import { OUT_DIR } from '../lib/names.mjs';
import { decodePng } from '../lib/code-pictures.mjs';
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

test('a page that throws as it draws is not a page that was measured, and leaves no picture of an older one', { skip, timeout: 120000 }, async () => {
  const dir = project('export default function Orders() { const orders = null; return (<main><h1>Orders</h1><p>{orders.length} open</p></main>); }');
  const old = join(dir, OUT_DIR, 'prototypes', 'Orders@phone.png');
  mkdirSync(join(dir, OUT_DIR, 'prototypes'), { recursive: true });
  writeFileSync(old, 'an older page');
  const r = await stressPage(dir, {}, 'prototypes/Orders.jsx');
  assert.match(r.why ?? '', /threw as it drew/);
  assert.equal(r.thrown?.length, 1, 'said as what stops the page from being ready');
  assert.equal(existsSync(old), false);
});

test('a page that scrolls inside a box of its own is pictured to its end, and a field a panel fills is no field that takes no typing', { skip, timeout: 120000 }, async () => {
  const r = await stressPage(project(`import './orders.css';
export default function Orders() { return (<div className="acme-frame"><h1>Orders</h1><label>Day <input readOnly defaultValue="" onClick={(e) => { document.getElementById('days').hidden = false; }} /></label>
  <div id="days" hidden><b>Mon</b><b>Tue</b><b>Wed</b></div><p className="acme-long">Open orders</p></div>); }`, '.acme-frame{height:100vh;overflow:auto}.acme-long{height:2400px;margin:0}'), {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.ok(r.pictures.length);
  for (const file of r.pictures) assert.ok(decodePng(readFileSync(file)).height > 2400, file);
  assert.deepEqual((r.interactions ?? []).filter((i) => i.kind === 'field' && !i.takes), []);
});
