// A product's hosted page (product-hosted.mjs, products.json → url): the link written beside the repository and never alone,
// whether the page answers, and the thumbnail kept from it and from nothing else. A local test server, invented names only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reachable, takeHosted, hostedOf } from '../lib/product-hosted.mjs';
import { productShots } from '../lib/product-shots.mjs';
import { addProduct, listedProducts, hostedUrl } from '../lib/product-repos.mjs';
import { productList } from '../lib/product-list.mjs';
import { tempDir } from './helpers.mjs';

const AUDIT = fileURLToPath(new URL('../lib/audit.mjs', import.meta.url));
const put = (dir, rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
// A one-pixel JPEG, as the data address a shot comes back as.
const PX = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const shot = (tag) => async (items) => Object.fromEntries(items.map((i) => [i.key, { shot: `data:image/jpeg;base64,${PX}`, from: 'page', tag }]));

// A server that answers what a path says: / is a page, /gone a 404, and a stopped one answers nothing.
async function host() {
  const s = createServer((req, res) => {
    if (req.url === '/gone') { res.statusCode = 404; res.end('no'); return; }
    if (req.url === '/hop') { res.statusCode = 302; res.setHeader('location', '/'); res.end(); return; }
    res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>Acme prototype</title><body style="background:#123456"><h1>Acme</h1></body>');
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${s.address().port}`, stop: () => new Promise((r) => s.close(r)), server: s };
}

test('a hosted link is an http or https address and nothing else', () => {
  assert.equal(hostedUrl('https://proto.example.com/acme/'), 'https://proto.example.com/acme/');
  assert.equal(hostedUrl('http://127.0.0.1:8080/p/x'), 'http://127.0.0.1:8080/p/x');
  for (const bad of ['file:///etc/hosts', 'javascript:alert(1)', 'ftp://example.com/x', 'proto.example.com', '', null, 'https://user:pw@example.com/']) assert.equal(hostedUrl(bad), null, String(bad));
});

test('the link is written beside the repository, and a link alone is never the product', () => {
  const dir = tempDir('hosted-add-');
  put(dir, 'ds-config.json', '{}');
  const bare = addProduct(dir, 'https://proto.example.com/acme/', { url: 'https://proto.example.com/acme/' });
  assert.match(bare.error, /not a repository address/, 'a hosted page is not a repository');
  assert.match(bare.error, /--url/, 'and it says where the link goes');
  assert.equal(existsSync(join(dir, 'products.json')), false, 'nothing written');
  const bad = addProduct(dir, 'acme/app', { url: 'file:///etc/hosts' });
  assert.match(bad.error, /http or https/);
  assert.equal(existsSync(join(dir, 'products.json')), false);
  const ok = addProduct(dir, 'acme/app', { url: 'https://proto.example.com/acme/' });
  assert.equal(ok.added, true);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'products.json'), 'utf8')).products, [{ repo: 'acme/app', url: 'https://proto.example.com/acme/' }]);
  assert.equal(listedProducts(dir)[0].pageUrl, 'https://proto.example.com/acme/');
  // Listed already: a link given later is added, a name already there kept, and the same link again changes nothing.
  addProduct(dir, 'acme/app', { name: 'Acme App' });
  const again = addProduct(dir, 'acme/app', { url: 'https://proto.example.com/acme/v2/' });
  assert.equal(again.linked, true);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'products.json'), 'utf8')).products, [{ repo: 'acme/app', url: 'https://proto.example.com/acme/v2/', name: 'Acme App' }]);
  assert.equal(addProduct(dir, 'acme/app', { url: 'https://proto.example.com/acme/v2/' }).already, true);
  // A link written by hand that is no http address is not read.
  put(dir, 'products.json', JSON.stringify({ products: [{ repo: 'acme/app', url: 'file:///x' }] }));
  assert.equal('pageUrl' in listedProducts(dir)[0], false);
});

test('--url on the command line: beside --add-product, never without a repository', () => {
  const dir = tempDir('hosted-cli-');
  put(dir, 'ds-config.json', '{}');
  const run = (...a) => spawnSync(process.execPath, [AUDIT, ...a, '--offline'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  const alone = run('--add-product', '--url', 'https://proto.example.com/acme/');
  assert.equal(alone.status, 2, alone.stdout);
  assert.match(alone.stdout, /Which product/);
  const asProduct = run('--add-product', 'https://proto.example.com/acme/');
  assert.equal(asProduct.status, 2); assert.match(asProduct.stdout, /not a repository address/);
  const noLink = run('--add-product', 'acme/app', '--url');
  assert.equal(noLink.status, 2); assert.match(noLink.stdout, /--url needs the link/);
  const ok = run('--add-product', 'acme/app', '--url', 'https://proto.example.com/acme/');
  assert.match(ok.stdout, /added to products\.json/, ok.stdout);
  assert.match(ok.stdout, /hosted page is its thumbnail/);
  assert.equal(JSON.parse(readFileSync(join(dir, 'products.json'), 'utf8')).products[0].url, 'https://proto.example.com/acme/');
});

test('whether a page answers: a page, a page behind a redirect, a missing one and a host that is down', async () => {
  const h = await host();
  try {
    assert.equal((await reachable(h.base + '/')).ok, true);
    assert.equal((await reachable(h.base + '/hop')).ok, true, 'a redirect is followed');
    const gone = await reachable(h.base + '/gone');
    assert.deepEqual([gone.ok, gone.status], [false, 404]);
  } finally { await h.stop(); }
  const down = await reachable(h.base + '/', { timeout: 3000 });
  assert.equal(down.ok, false); assert.match(down.why, /could not be reached|did not answer/);
});

test('an answer from another site is never kept as the product\'s picture, and neither is an old one of it', async () => {
  const signIn = await host(), shop = createServer((req, res) => { res.statusCode = 302; res.setHeader('location', `${signIn.base}/start?state=secret`); res.end(); });
  await new Promise((r) => shop.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${shop.address().port}/`, root = tempDir('hosted-away-');
  try {
    // By a redirect, which the address's own answer shows: nothing is pictured.
    const out = await takeHosted(root, [{ key: 'a', url }], { shots: async () => assert.fail('nothing is opened') });
    assert.equal(out.a.ok, false);
    const h = hostedOf(root, 'a', url, { pictures: true });
    assert.equal(h.state, 'unanswered'); assert.equal(h.light, undefined);
    assert.match(h.why, /^it sent the browser to 127\.0\.0\.1:\d+\/start, which is not the product's page$/);
  } finally { await signIn.stop(); await new Promise((r) => shop.close(r)); }
  // By the page itself, which only the browser sees.
  const at = 'https://proto.example.com/acme/', up = async () => ({ ok: true }), from = (landed) => async (items) => { const got = await shot(1)(items); for (const k of Object.keys(got)) got[k].landed = landed; return got; };
  await takeHosted(root, [{ key: 'b', url: at }], { shots: from('https://login.example.com/'), check: up });
  assert.deepEqual([hostedOf(root, 'b', at).state, hostedOf(root, 'b', at).kept], ['unanswered', undefined]);
  // A picture taken on the product's own page stays when the address later sends the browser away.
  await takeHosted(root, [{ key: 'b', url: at }], { shots: from(at), check: up });
  assert.equal(hostedOf(root, 'b', at).state, 'pictured');
  await takeHosted(root, [{ key: 'b', url: at }], { shots: from('https://login.example.com/'), check: up });
  assert.deepEqual([hostedOf(root, 'b', at).state, hostedOf(root, 'b', at).kept], ['unanswered', true]);
  // One kept with nobody knowing where it was taken may be of the other page: it goes.
  await takeHosted(root, [{ key: 'c', url: at }], { shots: shot(1), check: up });
  assert.equal(hostedOf(root, 'c', at).state, 'pictured');
  await takeHosted(root, [{ key: 'c', url: at }], { shots: from('https://login.example.com/'), check: up });
  assert.deepEqual([hostedOf(root, 'c', at).kept, hostedOf(root, 'c', at).at], [undefined, undefined]);
});

test('the thumbnail is kept, and kept when the page stops answering, for the same address only', async () => {
  const root = tempDir('hosted-keep-');
  const url = 'http://127.0.0.1:9/p/';
  const up = async () => ({ ok: true }), down = async () => ({ ok: false, why: 'it answered 503' });
  assert.deepEqual(hostedOf(root, 'a', null), { state: 'none' }, 'no link: no thumbnail');
  assert.equal(hostedOf(root, 'a', url).state, 'waiting', 'a link never tried');
  const t1 = await takeHosted(root, [{ key: 'a', url }], { shots: shot(1), check: up, now: () => '2026-12-01T10:00:00Z' });
  assert.equal(t1.a.ok, true);
  const first = hostedOf(root, 'a', url, { pictures: true });
  assert.equal(first.state, 'pictured'); assert.equal(first.at, '2026-12-01T10:00:00Z');
  assert.match(first.light, /^data:image\/jpeg;base64,/); assert.match(first.dark, /^data:image\/jpeg;base64,/);
  assert.equal('light' in hostedOf(root, 'a', url), false, 'the large pictures only when asked for');
  // The page stops answering: said as that, the last picture kept, and when it was taken.
  await takeHosted(root, [{ key: 'a', url }], { shots: shot(2), check: down, now: () => '2026-12-05T10:00:00Z' });
  const kept = hostedOf(root, 'a', url, { pictures: true });
  assert.deepEqual([kept.state, kept.why, kept.at, kept.tried, kept.kept], ['unanswered', 'it answered 503', '2026-12-01T10:00:00Z', '2026-12-05T10:00:00Z', true]);
  assert.match(kept.light, /^data:image/, 'the last picture is still there');
  // It answers but cannot be pictured (no browser): said apart, the old picture kept.
  await takeHosted(root, [{ key: 'a', url }], { shots: async () => ({}), check: up, now: () => '2026-12-06T10:00:00Z' });
  assert.equal(hostedOf(root, 'a', url).state, 'unpictured');
  // Another address is another page: the old picture is not its picture.
  const other = 'http://127.0.0.1:9/p2/';
  assert.equal(hostedOf(root, 'a', other).state, 'waiting');
  await takeHosted(root, [{ key: 'a', url: other }], { shots: shot(3), check: down });
  const none = hostedOf(root, 'a', other, { pictures: true });
  assert.equal(none.state, 'unanswered'); assert.equal(none.kept, undefined); assert.equal(none.light, undefined, 'no picture of the old page is shown for the new one');
});

test('the Products data carries the link and what is kept of the page, and a product with no link carries neither', async () => {
  const top = tempDir('hosted-list-');
  const sys = join(top, 'system'), app = join(top, 'acme-app'), other = join(top, 'acme-other');
  put(sys, 'ds-config.json', JSON.stringify({ name: 'Acme', pluginDirs: { 'acme-app': '../acme-app', 'acme-other': '../acme-other' } }));
  put(sys, 'products.json', JSON.stringify({ products: [{ repo: 'acme/acme-app', url: 'https://proto.example.com/acme/' }, { repo: 'acme/acme-other' }] }));
  put(app, 'package.json', '{"name":"acme-app"}'); put(other, 'package.json', '{"name":"acme-other"}');
  const cfg = JSON.parse(readFileSync(join(sys, 'ds-config.json'), 'utf8'));
  let list = productList(sys, cfg, {});
  const a = list.find((x) => x.key === 'acme-app'), o = list.find((x) => x.key === 'acme-other');
  assert.equal(a.url, 'https://proto.example.com/acme/'); assert.equal(a.hosted.state, 'waiting');
  assert.equal('url' in o, false); assert.equal('hosted' in o, false);
  await takeHosted(sys, [{ key: 'acme-app', url: a.url }], { shots: shot(1), check: async () => ({ ok: true }) });
  list = productList(sys, cfg, {});
  assert.equal(list.find((x) => x.key === 'acme-app').hosted.state, 'pictured');
  assert.equal(JSON.stringify(list).includes('base64'), false, 'the pictures are not in the list');
});

test('a hosted page is pictured in Chrome from its address, as it is served, never from a file', { timeout: 120000 }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const h = await host();
  const root = tempDir('hosted-chrome-');
  try {
    const out = await takeHosted(root, [{ key: 'acme', url: h.base + '/' }], { chromePath });
    assert.equal(out.acme.ok, true, JSON.stringify(out));
    const got = hostedOf(root, 'acme', h.base + '/', { pictures: true });
    assert.equal(got.state, 'pictured');
    const png = Buffer.from(got.light.split(',')[1], 'base64');
    assert.equal(png[0], 0xff, 'a JPEG');
    assert.ok(png.length > 1000, 'a picture of a page, not an empty one');
    // The page answers a missing path with 404: it did not answer, and nothing is pictured for it.
    const miss = await takeHosted(root, [{ key: 'miss', url: h.base + '/gone' }], { chromePath });
    assert.equal(miss.miss.ok, false); assert.equal(hostedOf(root, 'miss', h.base + '/gone').state, 'unanswered');
    // productShots on its own, for an address.
    const shots = await productShots(root, [{ key: 'x', url: h.base + '/', size: { w: 400, h: 300 } }], [], { chromePath, settleMs: 100 });
    assert.equal(shots.x.from, 'page');
    assert.equal(shots.x.landed, h.base + '/', 'and where it was taken');
    // A page that sends the browser on by itself: only the browser sees it, and it is not pictured.
    const away = createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end(`<!doctype html><script>location.replace(${JSON.stringify(h.base + '/')})</script>`); });
    await new Promise((r) => away.listen(0, '127.0.0.1', r));
    const awayAt = `http://127.0.0.1:${away.address().port}/`;
    try { await takeHosted(root, [{ key: 'away', url: awayAt }], { chromePath }); } finally { away.closeAllConnections?.(); await new Promise((r) => away.close(r)); }
    assert.deepEqual([hostedOf(root, 'away', awayAt).state, hostedOf(root, 'away', awayAt).kept], ['unanswered', undefined]);
  } finally { await h.stop(); }
});

test('a picture the team chose is the thumbnail, before the page\'s own, and one that cannot be read is said', { timeout: 120000 }, async (t) => {
  const top = tempDir('hosted-chosen-'), sys = join(top, 'system'), app = join(top, 'acme-app');
  put(sys, 'ds-config.json', JSON.stringify({ name: 'Acme', pluginDirs: { 'acme-app': '../acme-app' } }));
  put(app, 'package.json', '{"name":"acme-app"}');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  put(app, 'shots/home.png', png); put(top, 'secret.png', png);
  const cfg = JSON.parse(readFileSync(join(sys, 'ds-config.json'), 'utf8')), list = (p) => { put(sys, 'products.json', JSON.stringify({ products: [{ repo: 'acme/acme-app', ...p }] })); return productList(sys, cfg, {})[0]; };
  const one = list({ url: 'https://proto.example.com/acme/', picture: 'shots/home.png' });
  assert.deepEqual([one.url, one.chosen, one.hosted.state], ['https://proto.example.com/acme/', 'shots/home.png', 'waiting'], 'it still opens at its page');
  // Listed by its folder alone, it names both in ds-config.json. An address that is no page is not one.
  const byFolder = (p) => productList(join(top, 'other'), { name: 'Acme', products: { 'acme-app': { dir: '../acme-app', ...p } } }, {})[0];
  const two = byFolder({ url: 'https://proto.example.com/acme/', picture: 'shots/home.png' });
  assert.deepEqual([two.url, two.chosen, two.hosted.state], ['https://proto.example.com/acme/', 'shots/home.png', 'waiting']);
  assert.deepEqual([byFolder({ url: 'not a page', picture: ' ' }).url, byFolder({}).chosen], [undefined, undefined]);
  const seen = [], shots = async (items) => { seen.push(readFileSync(items[0].page, 'utf8')); return shot(1)(items); };
  const take = (picture, more = {}) => takeHosted(sys, [{ key: 'acme-app', url: null, picture, dir: app }], { shots, check: async () => assert.fail('no page is asked'), ...more });
  await take('shots/home.png');
  assert.match(seen[0], /src="data:image\/png;base64,.*object-position:left top/);
  const kept = hostedOf(sys, 'acme-app', 'shots/home.png', { pictures: true });
  assert.equal(kept.state, 'pictured'); assert.ok(kept.light); assert.equal(kept.dark, null, 'one picture, in light and in dark');
  assert.equal(list({ picture: 'shots/home.png' }).hosted.state, 'pictured');
  for (const [picture, why] of [['shots/gone.png', /no such file/], ['../secret.png', /no such file/], ['notes.txt', /not a PNG/]]) { await take(picture); const h = hostedOf(sys, 'acme-app', picture); assert.equal(h.state, 'unread'); assert.match(h.why, why); }
  const answer = (type, status = 200) => ({ fetch: async () => new Response(png, { status, headers: { 'content-type': type } }) }), at = 'https://example.com/home';
  await take(at, answer('image/png')); assert.equal(hostedOf(sys, 'acme-app', at).state, 'pictured');
  await take(at + '2', answer('text/html')); assert.match(hostedOf(sys, 'acme-app', at + '2').why, /not a picture/);
  await take(at + '3', answer('image/png', 404)); assert.match(hostedOf(sys, 'acme-app', at + '3').why, /404/);
  // Drawn for real: one size for every product.
  const { findChrome } = await import('../lib/cdp.mjs'); if (!findChrome({ playwright: true })) { t.diagnostic('no Chrome: not drawn here'); return; }
  await takeHosted(sys, [{ key: 'acme-app', picture: 'shots/home.png', dir: app }]);
  assert.equal(hostedOf(sys, 'acme-app', 'shots/home.png').state, 'pictured');
});
