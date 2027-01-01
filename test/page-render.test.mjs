// page-render.mjs: a prototype page in the project's own code drawn at each screen width, its words as written and
// 40% longer. A React page here (the engine's stand-in draws it); a Vue page goes through the project's own build.
import { test } from 'node:test';
import { besideExample, choicesExample, followExample, groupsExample, styleFindings } from '../lib/page-layout.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../lib/cdp.mjs';
import { loadTypeScript } from '../lib/component-harness.mjs';
import { sameAsBase } from '../lib/prototype-visual.mjs';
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

test('a page in code with no title, and a field with no room before the next, are said; one with both is not', { skip, timeout: 120000 }, async () => {
  const fields = '<div><label htmlFor="e">Email</label><input id="e" /></div><div><label htmlFor="p">Password</label><input id="p" type="password" /></div><button className="go">Go in</button>';
  const css = 'label,input{display:block}input{height:40px;box-sizing:border-box}input,.go{border:1px solid #888;border-radius:0;background:#fff;font:16px/1.2 serif}.stack{display:grid}.room{gap:24px}.fluid>div{position:relative}.fluid label{position:absolute;top:13px}.fluid input{height:64px;padding-top:30px}';
  const page = (inner) => project(`import './orders.css';\nexport default function Orders() { return (<main style={{ padding: 16 }}>${inner}</main>); }`, css);
  const kinds = async (inner) => (await stressPage(page(inner), {}, 'prototypes/Orders.jsx')).visual.map((f) => f.kind);
  const bad = (await stressPage(page(`<div className="stack">${fields}</div>`), {}, 'prototypes/Orders.jsx')).visual;
  assert.deepEqual(bad.map((f) => f.kind), ['untitled', 'touching']);
  assert.match(bad[1].message, /"Email" and "Password"/);
  assert.deepEqual(await kinds(`<h1>Go in</h1><div className="stack room">${fields}</div>`), []);
  // Fields drawn edge to edge on purpose hold their label inside their own box, with its own room.
  assert.deepEqual(await kinds(`<div style={{ width: 400, margin: '0 auto' }}><h1>Go in</h1><div className="fluid">${fields.replace(/<button.*/, '')}</div></div>`), []);
});

test('what a page keeps out of sight is neither cut nor past the edge, and the tab already chosen owes nothing when clicked', { skip, timeout: 120000 }, async () => {
  const dir = project(`import { useState } from 'react';
import './orders.css';
export default function Orders() {
  const [tab, setTab] = useState(0);
  return (<main><h1>Orders</h1>
    <nav className="shut"><span>Menu words</span></nav><input aria-label="Find an order" /><div className="away"><button>Clear the selection</button></div>
    <div role="tablist">{['All of them', 'Only late'].map((t, i) => <button key={t} role="tab" aria-selected={tab === i} onClick={() => setTab(i)}>{t}</button>)}</div>
    <div className="cuts">Truly cut words here</div></main>);
}`, 'body{margin:0}.shut{width:0;overflow:hidden;white-space:nowrap}.away{width:900px;clip-path:polygon(0 0,100% 0,100% 0,0 0)}.cuts{width:40px;overflow:hidden;white-space:nowrap}');
  const r = await stressPage(dir, {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.deepEqual([...new Set(r.findings.filter((f) => f.asWritten && f.kind !== 'target').map((f) => `${f.kind} ${f.text}`))], ['cut Truly cut words here']);
  assert.deepEqual(r.interactions.filter((i) => i.kind === 'acts' && !i.changed), []);
  assert.deepEqual(r.visual.filter((f) => f.kind === 'touching').map((f) => f.message), [], 'the bar clipped away is not what the field touches');
});

test('a page drawn loaded and loading, its bar fixed to the top in both, is not said to be written over itself', { skip, timeout: 120000 }, async () => {
  const dir = project(`import './orders.css';
export default function Orders({ loading = false }) { return (<main><header className="bar">Acme orders</header><h1>Orders</h1><p>{loading ? 'Wait a moment' : 'Three orders'}</p></main>); }`, '.bar{position:fixed;top:0;left:0;height:40px}main{padding-top:60px}');
  const r = await stressPage(dir, {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.faults.lines.filter((l) => /drawn over/.test(l)), []);
  // Measured in both, pictured as one page: no taller than the page drawn alone.
  const height = (f) => readFileSync(f).readUInt32BE(20), alone = await stressPage(project('export default function Orders() { return (<main style={{ height: 1500 }}><h1>Orders</h1></main>); }'), {}, 'prototypes/Orders.jsx');
  const both = await stressPage(project('export default function Orders({ loading = false }) { return (<main style={{ height: 1500 }}><h1>{loading ? "Wait" : "Orders"}</h1></main>); }'), {}, 'prototypes/Orders.jsx');
  assert.equal(height(both.pictures[0]), height(alone.pictures[0]));
  // Radio buttons of one name are one group in a document: a copy drawn beside it took the choice off the page pictured.
  const chosen = (given) => stressPage(project(`export default function Orders(${given}) { return (<main><h1>Orders</h1><label><input type="radio" name="how" defaultChecked /> By post</label><label><input type="radio" name="how" /> By hand</label></main>); }`), {}, 'prototypes/Orders.jsx');
  const [one, two] = await Promise.all([chosen(''), chosen('{ loading = false }')]);
  assert.ok(readFileSync(two.pictures[0]).equals(readFileSync(one.pictures[0])), 'the choice is pictured made');
});

test('a part that keeps a width of its own is the one said to run past a phone, with the width it keeps', { skip, timeout: 120000 }, async () => {
  const dir = project(`import './orders.css';
export default function Orders() { return (<main className="room"><h1>Orders</h1><div className="stack"><p>Late</p><div className="note">Two orders are late</div></div></main>); }`, '.room{padding:0 60px}.stack{display:grid}.note{min-width:330px}');
  const r = await stressPage(dir, {}, 'prototypes/Orders.jsx');
  const wide = r.findings.filter((f) => f.kind === 'wide');
  assert.deepEqual(wide.map((f) => [f.component, f.keeps]), [['.note', 330]]);
  assert.match(r.lines.join('\n'), /keeps it at least 330px wide/);
});

test('a form nothing handles is said to load the page again, and the rest of the page is still tried', { skip, timeout: 120000 }, async () => {
  const dir = project(`import { useState } from 'react';
export default function Entry() { const [open, setOpen] = useState(false); return (<main><h1>Log in</h1>
  <form><label>Email <input name="email" /></label><button type="submit">Send</button></form>
  <button type="button" onClick={() => setOpen(!open)}>Help</button>{open ? <p>Call us</p> : null}</main>); }`, '');
  const r = await stressPage(dir, {}, 'prototypes/Orders.jsx');
  assert.deepEqual(r.interactions.filter((i) => i.kind === 'acts').map((i) => [i.by, i.changed, !!i.reloads]), [['Send', false, true], ['Help', true, false]]);
  // Drawn with its error already shown, a second try that says the same is its answer; with no error shown it is not.
  const again = (wrong) => project(`export default function Entry() { return (<main><h1>Log in</h1><form onSubmit={(e) => e.preventDefault()}><label>Email <input aria-invalid={${wrong}} /></label><button type="submit">Send</button></form></main>); }`);
  const acts = async (w) => (await stressPage(again(w), {}, 'prototypes/Orders.jsx')).interactions.filter((i) => i.kind === 'acts').map((i) => i.changed);
  assert.deepEqual([await acts(true), await acts(false)], [[], [false]]);
  const pressed = project('export default function Entry() { return (<main><h1>Log in</h1><form><label>Email <input aria-invalid={true} /></label><button type="button" onClick={() => {}}>Send</button></form></main>); }');
  assert.deepEqual((await stressPage(pressed, {}, 'prototypes/Orders.jsx')).interactions.filter((i) => i.kind === 'acts'), []);
  const file = project(`export default function Entry() { return (<main><h1>Files</h1><input id="f" type="file" hidden /><button type="button" onClick={() => document.getElementById('f').click()}>Choose file</button></main>); }`);
  assert.deepEqual((await stressPage(file, {}, 'prototypes/Orders.jsx')).interactions.filter((i) => i.kind === 'acts').map((i) => [i.by, i.changed]), [['Choose file', true]]);
});

test('a page with no margin, a field across the whole window and a table with columns out of sight are said; one laid out is not', { skip, timeout: 120000 }, async () => {
  const table = '<div className="scroll"><table><thead><tr><th>Number</th><th>Client</th><th>Amount</th></tr></thead><tbody><tr><td>12</td><td>Shelf and sons</td><td>40</td></tr></tbody></table></div>';
  const page = (main) => project(`import './orders.css';\nexport default function Orders() { return (<main ${main}><h1>Orders</h1><label htmlFor="e">Email</label><input id="e" />${table}</main>); }`, 'label,input{display:block}input{width:100%;height:40px;box-sizing:border-box}.scroll{overflow-x:auto}th{min-width:240px}.narrow th{min-width:0}');
  const bad = (await stressPage(page(''), {}, 'prototypes/Orders.jsx')).visual;
  const side = (await stressPage(page('className="narrow" style={{ maxWidth: 480, padding: 16 }}'), {}, 'prototypes/Orders.jsx')).visual;
  assert.ok(side.some((f) => f.kind === 'aslant'), JSON.stringify(side));
  assert.deepEqual(['edge', 'stretched', 'aside'].filter((k) => !bad.some((f) => f.kind === k)), [], JSON.stringify(bad));
  const good = (await stressPage(page('className="narrow" style={{ maxWidth: 640, margin: "0 auto", padding: 16 }}'), {}, 'prototypes/Orders.jsx')).visual;
  assert.deepEqual(good.filter((f) => ['edge', 'stretched', 'aslant', 'aside'].includes(f.kind)), []);
});

test('cards of different heights, amounts that do not line up and names like their explanations are said; put right, none is', { skip, timeout: 120000 }, async () => {
  const css = '.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:var(--a)}.card{background:#eee;padding:16px}main{padding:32px}table{width:600px}.end{text-align:right}.name{font-weight:700}.top{margin-top:32px}';
  const page = (align, end, name) => `import './orders.css';
const docs = ['Acme one', 'Acme two', 'Acme three', 'Acme four'];
export default function Orders() { return (<main><h1>Orders</h1>
  <div className="grid" style={{ '--a': '${align}' }}><section className="card"><h2>Next order</h2><p>Tomorrow</p></section><section className="card"><h2>This month</h2><p>Twelve</p><p style={{ marginTop: 90 }}>Two more than last month</p></section></div>
  <table><thead><tr><th>Order</th><th>Address</th><th${end}>Total</th></tr></thead><tbody>{['9,50 €', '1 240,00 €', '86,00 €'].map((v, i) => <tr key={i}><td>{'A' + i}</td><td>{['192.0.2.1', '198.51.100.24', '203.0.113.107'][i]}</td><td${end}>{v}</td></tr>)}</tbody></table>
  {docs.map((d) => <div key={d} className="top"><div${name}>{d}</div><div>What it is for</div></div>)}</main>); }`;
  const kinds = async (...a) => { const r = await stressPage(project(page(...a), css), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => ['uneven', 'figures', 'flat'].includes(k)).sort(); };
  assert.deepEqual(await kinds('start', '', ''), ['figures', 'flat', 'uneven']);
  assert.deepEqual(await kinds('stretch', ' className="end"', ' className="name"'), []);
  const under = page('stretch', ' className="end"', ' className="name"').replace('<th className="end">Total', '<th>Total'), r = await stressPage(project(under, css + 'th{text-align:left}'), {}, 'prototypes/Orders.jsx');
  assert.deepEqual(r.visual.map((f) => f.kind).filter((k) => k === 'figures'), ['figures'], 'a title at the other side of its column');
});

test('headings inside a page as large as its title are said; smaller ones are not', { skip, timeout: 120000 }, async () => {
  const page = (px) => project(`import './orders.css';\nexport default function Orders() { return (<main><h1>Orders</h1>{['One', 'Two', 'Three'].map((n) => <div key={n}><h2>{n}</h2><p>What it holds and why it is here for you</p></div>)}</main>); }`, `main{padding:32px}h1{font-size:40px}h2{font-size:${px}px}`);
  const kinds = async (px) => (await stressPage(page(px), {}, 'prototypes/Orders.jsx')).visual.map((f) => f.kind);
  assert.ok((await kinds(40)).includes('shout')); assert.ok(!(await kinds(20)).includes('shout'));
});

test('a message short of the cards under it, and on a phone a list under the first screen, are said; put right, neither is', { skip, timeout: 120000 }, async () => {
  const page = (wide, before) => project(`import './orders.css';
export default function Orders() { return (<main><h1>Orders</h1><div role="status" className="say"${wide}>Order 12 is late</div>
  <section className="card">Next order, tomorrow</section>${before}<table><tbody>{[1, 2, 3, 4].map((n) => <tr key={n}><td>Order {n}</td></tr>)}</tbody></table></main>); }`, 'main{padding:16px}.say{background:#fe9;max-width:200px;padding:8px}.card{background:#eee;height:60px;margin-top:16px}.tall{height:600px}');
  const kinds = async (...a) => { const r = await stressPage(page(...a), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:short|late)$/.test(k)).sort(); };
  assert.deepEqual(await kinds('', '<div className="tall">Totals</div>'), ['late', 'short']);
  assert.deepEqual(await kinds(" style={{ maxInlineSize: '100%' }}", ''), []);
});

test('a bar coloured by a token with no value outside a theme is said to be unseen; inside it, it is not', { skip, timeout: 120000 }, async () => {
  const page = (cls) => project(`import './orders.css';\nexport default function Orders() { return (<main className="${cls}"><h1>Orders</h1><div aria-hidden="true" style={{ height: 16, background: 'var(--acme-interactive)' }} /></main>); }`, 'main{padding:32px}.acme-light{--acme-interactive:#06f}');
  const kinds = async (c) => { const r = await stressPage(page(c), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => k === 'unset'); };
  assert.deepEqual([await kinds(''), await kinds('acme-light')], [['unset'], []]);
});

test('a tag against the words beside it, and lines drawn into one another, are said; with room, neither is', { skip, timeout: 120000 }, async () => {
  const page = (cls) => project(`import './orders.css';\nexport default function Orders() { return (<main className="${cls}"><h1>Orders</h1><div className="row"><span>Order one</span><span className="tag">Done</span></div><p className="note">What the order holds and when it comes to you, said at some length</p></main>); }`, 'main{padding:32px;line-height:1;font-size:16px}.row{display:flex}.tag{background:#9e9}.note{width:200px}.roomy{line-height:1.5}.roomy .row{gap:8px}');
  const kinds = async (c) => { const r = await stressPage(page(c), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:joined|tight)$/.test(k)).sort(); };
  assert.deepEqual([await kinds(''), await kinds('roomy')], [['joined', 'tight'], []]);
});

test('a tag stretched across its column is said; one as wide as its words is not', { skip, timeout: 120000 }, async () => {
  const page = (cls) => project(`import './orders.css';\nexport default function Orders() { return (<main><h1>Orders</h1><div className="${cls}"><span>Order one</span><span className="tag"><span>Done</span></span></div></main>); }`, 'main{padding:32px;max-width:400px}.stack{display:grid;gap:8px}.row{display:flex;gap:8px}.tag{background:#9e9;border-radius:99px;padding:4px 8px;text-align:center}');
  const kinds = async (c) => { const r = await stressPage(page(c), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => k === 'pulled'); };
  assert.deepEqual([await kinds('stack'), await kinds('row')], [['pulled'], []]);
});

test('several heavy buttons, a table left half empty, a bar against its words and loud sections in a panel are said; put right, none is', { skip, timeout: 120000 }, async () => {
  const page = (cls) => project(`import './orders.css';\nexport default function Orders() { return (<main className="${cls}"><h1>Orders</h1><div className="item"><button className="dark" onClick={() => { document.title = 'a'; }}>Choose file</button></div><div className="item"><button className="dark" onClick={() => { document.title = 'b'; }}>Replace file</button></div><div className="use"><span>This month</span><div className="bar" /></div><table><thead><tr><th>Order</th><th>Amount</th></tr></thead><tbody><tr><td>One</td><td>12,00 €</td></tr><tr><td>Two</td><td>14,00 €</td></tr><tr><td>Three</td><td>18,00 €</td></tr></tbody></table><aside><h2>Order one</h2><h3>Details</h3><p>Sent</p><h3>Lines</h3><p>Two shelves</p></aside></main>); }`, 'main{padding:32px;line-height:1}h1{font-size:40px}h2{font-size:20px}h3{font-size:20px;font-weight:400}.dark{background:#333;color:#fff}.bar{background:#06c;height:16px;width:200px}table{width:100%}td,th{text-align:left}.right .item+.item .dark{background:none;color:#06c}.right .use{display:grid;gap:8px}.right th:last-child,.right td:last-child{text-align:right}.right h3{font-size:14px}');
  const kinds = async (c) => { const r = await stressPage(page(c), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:heavy|hollow|against|shout)$/.test(k)).sort(); };
  assert.deepEqual([await kinds(''), await kinds('right')], [['against', 'heavy', 'hollow', 'shout'], []]);
});

test('a dark message on a light page and words said twice are said; the light kind, said once, is not', { skip, timeout: 120000 }, async () => {
  const page = (cls, label) => project(`import './orders.css';\nexport default function Orders() { return (<main className="${cls}"><h1>Orders</h1><div role="alert" className="note"><p>The file is too big</p></div><h2>Bank statement</h2><p>${label}</p></main>); }`, 'main{padding:32px;background:#fff}h2{font-size:20px}.note{background:#333;color:#fff;padding:16px;width:400px}.right .note{background:#fee;color:#000}');
  const kinds = async (c, l) => { const r = await stressPage(page(c, l), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:blunt|twice)$/.test(k)).sort(); };
  assert.deepEqual([await kinds('', 'Bank statement'), await kinds('right', 'PDF, up to 10 MB')], [['blunt', 'twice'], []]);
});

test('a card title as large as its figure and a bare product shell are said; put right, neither is', { skip, timeout: 120000 }, async () => {
  const page = (cls, icon, end) => project(`import './orders.css';\nexport default function Orders() { return (<div className="${cls}"><header><span>Acme</span>${end}</header><nav>{['Home', 'Orders', 'Shelves'].map((n) => <a href="#x" key={n}>${icon}{n}</a>)}</nav><main><h1>Orders</h1><div className="cards"><div className="card"><h2>This month</h2><p className="big">312 kg</p></div></div></main></div>); }`, 'body{margin:0}header{position:absolute;top:0;left:0;right:0;height:48px;display:flex;justify-content:space-between}nav{position:absolute;top:48px;left:0;width:200px;height:400px;display:grid}main{padding:80px 32px 32px 232px}h1{font-size:40px}h2{font-size:28px}.card{background:#eee;padding:16px;width:400px;height:200px}.big{font-size:28px}.right h2{font-size:14px}');
  const kinds = async (...a) => { const r = await stressPage(page(...a), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:muted|shell)$/.test(k)).sort(); };
  assert.deepEqual([await kinds('', '', ''), await kinds('right', '<svg width="16" height="16" />', '<button onClick={() => { document.title = "a"; }}>Account</button>')], [['muted', 'shell'], []]);
});

test('bare buttons, a half-loaded part, titles over no rows and tall phone rows are said; put right, none is', { skip, timeout: 120000 }, async () => {
  const page = (body) => project(`import './orders.css';\nexport default function Orders() { return (<main><h1>Orders</h1>${body}</main>); }`, 'main{padding:32px}.card{background:#eee;padding:16px;width:260px;margin-bottom:24px}.skeleton{background:#ccc;height:16px;width:120px;margin:8px 0}td{height:var(--h);padding:4px}');
  const kinds = async (body) => { const r = await stressPage(page(body), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:vague|half|headless|tall)$/.test(k)).sort(); };
  const rows = (h) => `<table style={{ '--h': '${h}' }}><thead><tr><th>Order</th><th>Total</th></tr></thead><tbody>{[1, 2, 3, 4, 5, 6].map((n) => <tr key={n}><td>{'A' + n}</td><td>9 kg</td></tr>)}</tbody></table>`;
  const bones = '<div className="skeleton" /><div className="skeleton" /><div className="skeleton" />';
  assert.deepEqual(await kinds(`<button>Add</button><p>One</p><button>Add</button><div className="card">${bones}<a href="#x">See orders</a></div>${rows('100px')}`), ['half', 'tall', 'vague']);
  assert.deepEqual(await kinds('<table><thead><tr><th>Order</th><th>Total</th></tr></thead><tbody></tbody></table><p>Nothing found</p>'), ['headless']);
  assert.deepEqual(await kinds(`<button>Add an order</button><p>One</p><button>Add a shelf</button><div className="card">${bones}</div>${rows('40px')}`), []);
});

test('a control in the browser\'s own look and one bordered action repeated item after item are said; a file name is not lengthened as words are', { skip, timeout: 120000 }, async () => {
  const page = (cls, extra) => project(`import './orders.css';\nexport default function Orders() { return (<main><h1>Orders</h1>{['one', 'two', 'three'].map((n) => <p key={n}><button className="${cls}">Replace {n}</button></p>)}${extra}</main>); }`, 'main{padding:32px}.line{border:1px solid #06c;background:#fff;color:#06c;height:32px}.quiet{border:0;background:none;color:#06c;height:32px}.file{display:flex;width:150px;white-space:nowrap}');
  const run = async (...a) => { const r = await stressPage(page(...a), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r; };
  const kinds = (r) => r.visual.map((f) => f.kind).filter((k) => /^(?:raw|echo)$/.test(k)).sort();
  assert.deepEqual(kinds(await run('line', '<button>x</button>')), ['echo', 'raw']);
  const good = await run('quiet', '<p className="file">order-list-of-may.pdf</p>');
  assert.deepEqual(kinds(good), []);
  assert.ok(!(good.findings ?? []).some((f) => /order-list/.test(JSON.stringify(f))), 'a file name keeps its length');
});

test('a message that stops short of the cards under it is said; one as wide as they are is not', { skip, timeout: 120000 }, async () => {
  const page = (w) => project(`import './orders.css';\nexport default function Orders() { return (<main><h1>Orders</h1><div className="note" role="status" style={{ width: '${w}' }}>A shelf is late today, and we will write to you</div><div className="cards"><section><h2>One</h2><p>9 kg</p></section><section><h2>Two</h2><p>8 kg</p></section></div></main>); }`, 'main{padding:32px;max-width:900px}.note{background:#ffd;padding:16px;margin:16px 0}.cards{display:grid;grid-template-columns:1fr 1fr;gap:16px}section{background:#eee;padding:16px;min-height:80px}');
  const kinds = async (w) => { const r = await stressPage(page(w), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => k === 'ragged'); };
  assert.deepEqual([await kinds('420px'), await kinds('auto')], [['ragged'], []]);
});

test('rows whose content touches their lines and a side panel adrift of the top are said; put right, neither is', { skip, timeout: 120000 }, async () => {
  const page = (pad, top) => project(`import './orders.css';\nexport default function Orders() { return (<main><h1>Orders</h1><table><tbody>{[1, 2, 3, 4].map((n) => <tr key={n}><td><div>{'A' + n}</div><b>Late</b></td><td>9 kg</td></tr>)}</tbody></table><section className="panel" style={{ top: ${top} }}><h2>Order 1</h2></section></main>); }`, `main{padding:32px}table{border-collapse:collapse}td{padding:${pad}px 8px;border-bottom:1px solid #999}b{display:block;background:#fdd}.panel{position:fixed;right:0;bottom:0;width:300px;background:#eee}`);
  const kinds = async (...a) => { const r = await stressPage(page(...a), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /^(?:packed|adrift)$/.test(k)).sort(); };
  assert.deepEqual([await kinds(0, 48), await kinds(8, 0)], [['adrift', 'packed'], []]);
});

test('a state that draws the same pictures as the page it is made from is the same page', () => {
  const dir = tempDir('acme-state-'), file = join(dir, 'OrdersEmpty.jsx'), pic = (n, t) => { writeFileSync(join(dir, n), t); return join(dir, n); };
  writeFileSync(file, "import Orders from './Orders';\nexport default () => <Orders empty />;\n"); pic('Orders@sm.png', 'one');
  assert.equal(sameAsBase(file, [pic('OrdersEmpty@sm.png', 'one')]), 'Orders');
  assert.equal(sameAsBase(file, [pic('OrdersEmpty@sm.png', 'two')]), null);
});

test('boxes that stop halfway under a line running to the far edge are said; as wide as the line, they are not', { skip, timeout: 120000 }, async () => {
  const page = (w) => project(`import './docs.css';\nexport default function Docs() { return (<main><h1>Papers</h1>{['Lease', 'Deed', 'Map'].map((n) => <section key={n}><div className="line"><h2>{n}</h2><b>In</b></div><div className="file">{n}.pdf</div></section>)}</main>); }`, `main{padding:32px;max-width:640px}section{margin-top:32px}.line{display:flex;justify-content:space-between}.file{background:#eee;padding:16px;box-sizing:border-box;max-width:${w}}`);
  const said = async (w) => { const r = await stressPage(page(w), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.filter((f) => f.kind === 'halfway').length; };
  assert.deepEqual([await said('320px'), await said('100%')], [1, 0]);
});

test('a title no larger than its groups is said; a larger one is not', { skip, timeout: 120000 }, async () => {
  const page = (px) => project(`import './docs.css';\nexport default function Docs() { return (<main><h1>Papers</h1>{['Lease', 'Deed', 'Map'].map((n) => <section key={n}><h2>{n}</h2><p>One page</p></section>)}</main>); }`, `main{padding:32px}h1{font-size:${px}px}h2{font-size:14px}`);
  const said = async (px) => { const r = await stressPage(page(px), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.filter((f) => f.kind === 'shout').length; };
  assert.deepEqual([await said(14), await said(32)], [1, 0]);
});

test('a page with room on the left and none on the right is said to be too wide, not to lack a margin', { skip, timeout: 120000 }, async () => {
  const r = await stressPage(project(`import './docs.css';\nexport default function Docs() { return (<main><h1>Papers</h1><p className="wide">Lease, deed and map</p></main>); }`, 'main{padding:32px}.wide{width:310px;text-align:right}'), {}, 'prototypes/Orders.jsx');
  assert.match(r.visual.find((f) => f.kind === 'edge')?.message ?? '', /wider than its room/);
});

test('names as near the item before them as their own are said; nearer their own, they are not', { skip, timeout: 120000 }, async () => {
  const page = (gap) => project(`import './docs.css';\nexport default function Docs() { return (<main><h1>Papers</h1><div className="list">{['Lease', 'Deed', 'Map'].flatMap((n) => [<p key={n}>{n}</p>, <div key={n + 1} className="file">{n}.pdf</div>])}</div></main>); }`, `main{padding:32px;max-width:640px}.list{display:grid;gap:8px}p{margin:${gap}px 0 0}.file{background:#eee;padding:16px}`);
  const said = async (g) => { const r = await stressPage(page(g), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.filter((f) => f.kind === 'between').length; };
  assert.deepEqual([await said(0), await said(16)], [1, 0]);
});

test('a long page a phone wide on a wide screen is said; the same page in two columns, and a short form, are not', { skip, timeout: 120000 }, async () => {
  const said = async (names, css) => { const r = await stressPage(project(`import './docs.css';\nexport default function Docs() { return (<main><h1>Papers</h1>{${JSON.stringify(names)}.map((n) => <section key={n} className="group"><p>{n}</p><div className="file">{n}.pdf</div></section>)}</main>); }`, `main{padding:32px;margin:0 auto}.group{margin-top:48px}.file{background:#eee;padding:16px}${css}`), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.filter((f) => f.kind === 'slim').length; };
  const many = ['Lease', 'Deed', 'Map', 'Plan', 'Letter', 'Permit', 'Survey'], one = 'main{max-width:300px}';
  assert.deepEqual([await said(many, one), await said(many, 'main{max-width:800px}.group{display:grid;grid-template-columns:1fr 1fr}'), await said(['Lease'], one)], [1, 0, 0]);
});

test('groups with no room between them, and a title left of all of them, are said; with room and one left edge, neither is', { skip, timeout: 120000 }, async () => {
  const said = async (room, step, more = '') => { const r = await stressPage(project(`import './docs.css';\nexport default function Docs() { return (<main><h1>Papers</h1><div className="all">{['Lease', 'Deed', 'Map'].map((n) => <section key={n}><h2>{n} papers</h2><div className="file">{n}.pdf</div></section>)}</div></main>); }`, `main{padding:32px;max-width:640px;margin:0 auto}h1,h2{margin:0}.all{display:grid;margin-top:32px;gap:${room}px;padding-left:${step}px}.file{background:#eee;padding:16px}${more}`), {}, 'prototypes/Orders.jsx'); assert.ok(!r.why, r.why); return r.visual.map((f) => f.kind).filter((k) => /crammed|stepped/.test(k)); };
  assert.deepEqual([await said(0, 16), await said(32, 0), await said(32, 0, '.file:last-child{margin-left:-16px}')], [['crammed', 'stepped'], [], ['stepped']]);
});

test('the frame the catalog gives for a page of groups passes the design review once filled, at every size', { skip, timeout: 120000 }, async () => {
  const layout = { sizes: new Map([[8, ['var(--space-s)']], [16, ['var(--space-m)']], [32, ['var(--space-l)']], [48, ['var(--space-xl)']]]), vars: new Map([['--border-subtle', '#ccc']]), exports: new Map(), screens: [{ name: 'sm', px: 320 }, { name: 'md', px: 672 }] };
  const [, ...frame] = groupsExample(layout, 'jsx');
  const fills = ['<h1>Papers</h1><p>Add each one, up to 10 MB.</p>', '', '<h2>{n} papers</h2><p>Done</p>', '<div><p className="name">{n}</p><div className="file">{n}.pdf</div></div>', '<p>Add the map to send.</p><button type="button">Send</button>'];
  let i = 0; const code = frame.join('\n').replace(/\{\/\*[\s\S]*?\*\/\}/g, () => fills[i++]).replace('<section', "{['Lease', 'Deed', 'Map'].map((n) => <section key={n}").replace('</section>', '</section>)}');
  assert.equal(i, 5);
  const r = await stressPage(project(`import './docs.css';\nexport default function Docs() { return (${code}); }`, ':root{--space-s:8px;--space-m:16px;--space-l:32px;--space-xl:48px;--border-subtle:#ccc}*{box-sizing:border-box}h1,h2,p{margin:0}h1{font-size:32px}h2{font-size:16px}.name{font-weight:600}.file{background:#eee;padding:16px}button{padding:12px;background:#024;color:#fff;border:0;font:inherit}'), {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.deepEqual([r.visual.map((f) => f.message), r.findings.filter((f) => f.kind === 'wide')], [[], []]);
});

test('the frames for things to choose between and for one thing with its facts beside it pass the review once filled', { skip, timeout: 240000 }, async () => {
  const layout = { sizes: new Map([[8, ['var(--space-s)']], [16, ['var(--space-m)']], [32, ['var(--space-l)']], [48, ['var(--space-xl)']]]), vars: new Map(['--border-subtle', '--space-s', '--space-m', '--space-l', '--space-xl'].map((n) => [n, '1px'])), exports: new Map(), screens: [{ name: 'sm', px: 320 }, { name: 'md', px: 672 }, { name: 'lg', px: 1056 }] };
  const css = ':root{--space-s:8px;--space-m:16px;--space-l:32px;--space-xl:48px;--border-subtle:#ccc}*{box-sizing:border-box}h1,h2,p{margin:0}h1{font-size:32px}h2{font-size:20px}.price{font-size:28px}.quiet{color:#555;font-size:12px}.card{background:#eee;padding:16px;display:grid;gap:8px}button{padding:12px;background:#024;color:#fff;border:0;font:inherit}label{display:block;font-size:12px;margin-bottom:8px}textarea{width:100%;height:96px}';
  const card = "{[['Lite', '10'], ['Even', '18'], ['Full', '28']].map(([n, c]) => <div key={n} className=\"card\"><h2>{n}</h2><p className=\"price\">{c} a month</p><p className=\"quiet\">Calls in {n}</p><p>Unlimited calls</p></div>)}";
  const talk = "{[['Ada, Monday', 'I was charged twice for the same crate.'], ['Support, Tuesday', 'Both charges are here. One goes back today.']].map(([w, t]) => <div key={w}><p className=\"quiet\">{w}</p><p>{t}</p></div>)}<div><label htmlFor=\"r\">Answer to Ada</label><textarea id=\"r\" /></div><div><button type=\"button\">Send the answer</button></div>";
  const cases = [[choicesExample, ['<h1>Change your plan</h1><p>You have Even, 18 a month.</p>', '<p>Prices by the month</p>', card, '<p>Full starts on 1 May.</p><button type="button">Change to Full</button>', '']],
    [besideExample, ['<h1>Charged twice</h1><p>Request 41, open since Monday</p>', talk, '<h2>Customer</h2><div><p className="quiet">Name</p><p>First customer</p></div><div><p className="quiet">Plan</p><p>Even, since March</p></div>', '']]];
  cases.push([followExample, ['<p className="quiet">Crate 41 from Acme</p><h1>On its way</h1><p>On the van, 6 stops before yours.</p>', '<div className="card"><p className="quiet">Arrives today</p><p className="price">14:00 to 16:00</p><p className="quiet">Going to</p><p>14 Alder Road</p></div><div><h2>Change the delivery</h2><p>Until 12:00 today</p></div><div><button type="button">Choose another day</button></div>', '<h2>Steps so far</h2><p>Left the depot, today at 08:12</p><p>Packed, Monday at 16:03</p>']]);
  for (const [frame, fills] of cases) {
    const [, ...lines] = frame(layout, 'jsx'), said = lines.join('\n');
    for (const m of said.matchAll(/style=\{(\{[^}]*\})\}/g)) assert.deepEqual(styleFindings({ raw: 'style', value: m[1] }, layout, { own: true }), [], m[1]);
    let i = 0; const code = said.replace(/\{\/\*[\s\S]*?\*\/\}/g, () => fills[i++]); assert.equal(i, fills.length);
    const r = await stressPage(project(`import './docs.css';\nexport default function Docs() { return (${code}); }`, css), {}, 'prototypes/Orders.jsx');
    assert.ok(!r.why, r.why);
    assert.deepEqual([r.visual.map((f) => f.message), r.findings.filter((f) => f.kind === 'wide')], [[], []], frame.name);
  }
});

test('a line two compared things both have, the items of one list and a column title that does not sort are no faults', { skip, timeout: 120000 }, async () => {
  const r = await stressPage(project(`import './docs.css';
export default function Docs() { return (<main><h1>Plans</h1><div role="table"><div role="row"><span role="columnheader">Plan title</span></div></div>
  {['Lite', 'Full'].map((n) => <section key={n}><h2>{n}</h2><ul><li>Unlimited calls and texts</li><li>{n} roaming</li><li>{n} support</li></ul></section>)}</main>); }`, 'main{padding:32px;max-width:640px;margin:0 auto}ul{margin:0}'), {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.deepEqual([r.visual.map((f) => f.kind).filter((k) => /twice|flat/.test(k)), r.interactions.filter((i) => i.kind === 'acts' && !i.changed)], [[], []]);
});

test('a sentence made longer is longer by words, never by one no screen could hold, and what a card to choose says is no label', { skip, timeout: 120000 }, async () => {
  const r = await stressPage(project(`import './docs.css';
export default function Docs() { return (<main><h1>Plans</h1><p>Choose another plan, or yearly prices to change how you pay from the first of the month on.</p><label className="tile"><input type="radio" name="p" /><b>Lite plan</b><span>Pay by the year and save thirty a year</span><span>Calls and texts</span><span>Unlimited wherever you happen to be</span></label></main>); }`, 'main{padding:16px}.tile{display:grid;width:200px;padding:16px;background:#eee}'), {}, 'prototypes/Orders.jsx');
  assert.ok(!r.why, r.why);
  assert.deepEqual(r.findings.filter((f) => /wide|wraps/.test(f.kind)), []);
  // The words beside a box to tick run on like any text; a field's own label still keeps to one line.
  const form = await stressPage(project(`import './docs.css';
export default function Docs() { return (<main><h1>Plans</h1><div className="narrow"><input type="checkbox" id="a" /><label htmlFor="a">Send me the news of the week by post</label><label htmlFor="b">How should we call you when we write</label><input id="b" /><table><thead><tr><th><button type="button">Day we were paid on</button></th><td><button type="button" style={{ width: 60 }}><span aria-live="polite">Saving it now</span></button></td></tr></thead><tbody><tr><td>Monday</td></tr></tbody></table></div></main>); }`, 'main{padding:16px}.narrow{width:160px}label{display:inline-block}'), {}, 'prototypes/Orders.jsx');
  assert.ok(!form.why, form.why);
  assert.deepEqual([...new Set(form.findings.filter((f) => f.kind === 'wraps').map((f) => f.text.slice(0, 10)))], ['How should']);
});
