// The page opens the newest build published at its address, and an open one moves to it on its own: it asks the host
// when its newest copy was published (a HEAD, past any cache) when it opens, every ten minutes and each time its window
// comes back into view, opening a newer one at once when it opens, and later only when nobody is in the middle of
// something. The script is the template's own, run here in a page of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const TEMPLATE = readFileSync(new URL('../templates/control-center.template.html', import.meta.url), 'utf8');
const SCRIPT = /<script>\n(\/\/ The page opens the newest build published at its address[\s\S]*?)<\/script>/.exec(TEMPLATE)[1];
const SHOWN = 'Sun, 29 Nov 2026 12:00:00 GMT', LATER = 'Sun, 29 Nov 2026 13:00:00 GMT';

function run({ published = SHOWN, hidden = false, protocol = 'https:', framed = false, typing = false, panel = false, offline = false, href = 'https://acme.example.com/cc/#c-chip' } = {}) {
  const on = {}, timers = [], asked = [], state = { now: 1_000_000, hidden, published, opened: null, shown: href };
  const win = {
    location: { protocol, href, pathname: new URL(href).pathname, replace: (u) => { state.opened = u; } },
    history: { state: null, replaceState: (_, __, u) => { state.shown = win.location.href = new URL(u, href).href; } },
    URL, Date: { now: () => state.now, parse: Date.parse },
    fetch: (url, opts) => { asked.push([url, { ...opts }]); return offline ? Promise.reject(new Error('offline')) : Promise.resolve({ headers: { get: (h) => (h === 'last-modified' ? state.published : null) } }); },
    addEventListener: (e, f) => { (on[e] ||= []).push(f); },
    setInterval: (f, ms) => timers.push([f, ms]),
    document: {
      lastModified: '11/29/2026 12:00:00', get hidden() { return state.hidden; },
      addEventListener: (e, f) => { (on[e] ||= []).push(f); },
      documentElement: { classList: { contains: (c) => c === 'cc-panel-open' && panel } },
      activeElement: typing ? { tagName: 'TEXTAREA' } : { tagName: 'BODY' },
    },
  };
  win.window = win; win.top = framed ? {} : win;
  // document.lastModified is the page's own Last-Modified, in the browser's local time.
  win.document.lastModified = new Date(Date.parse(SHOWN)).toLocaleString('en-US', { hour12: false }).replace(',', '');
  runInNewContext(SCRIPT, win);
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const fire = async (e) => { (on[e] || []).forEach((f) => f()); await settle(); };
  const every = async (ms) => { timers.filter((t) => t[1] === ms).forEach((t) => t[0]()); await settle(); };
  return { state, asked, fire, every, settle };
}
const v = (u) => u && new URL(u).searchParams.get('v');

test('opening, a newer build published opens at once, and the address keeps the page shown', async () => {
  const p = run({ published: LATER });
  await p.settle();
  assert.equal(v(p.state.opened), String(Date.parse(LATER)));
  assert.match(p.state.opened, /#c-chip$/);
  assert.match(p.asked[0][0], /^\/cc\/\?fresh=\d+$/, 'asked past any cache');
  assert.deepEqual([p.asked[0][1].method, p.asked[0][1].cache], ['HEAD', 'no-store']);
  const q = run({ published: LATER, href: `https://acme.example.com/cc/?v=${Date.parse(LATER)}#c-chip` });
  await q.settle();
  assert.equal(q.state.opened, null, 'that copy was asked for already');
  assert.equal(q.state.shown, 'https://acme.example.com/cc/#c-chip', 'and its number is not left in the address');
  const other = run({ href: 'https://acme.example.com/cc/?theme=ocean&v=1#tokens?view=map&token=a/b%20c' });
  await other.settle();
  assert.equal(other.state.shown, 'https://acme.example.com/cc/?theme=ocean#tokens?view=map&token=a/b%20c', 'one a person\'s link carries goes too, and the rest stays');
});

test('open: the same build published, nothing moves', async () => {
  const p = run({ hidden: true });
  await p.settle(); await p.every(600000);
  assert.equal(p.state.opened, null);
});

test('open: a newer build moves once the window is hidden, or left alone five minutes', async () => {
  const p = run();
  await p.settle();
  p.state.published = LATER; await p.every(600000);
  assert.equal(p.state.opened, null, 'touched a moment ago');
  await p.fire('keydown'); p.state.now += 4 * 60 * 1000; await p.every(60000);
  assert.equal(p.state.opened, null, 'four minutes is not long enough');
  p.state.now += 2 * 60 * 1000; await p.every(60000);
  assert.equal(v(p.state.opened), String(Date.parse(LATER)), 'six minutes untouched');
  const q = run();
  await q.settle(); q.state.published = LATER; await q.every(600000);
  q.state.hidden = true; await q.fire('visibilitychange');
  assert.ok(q.state.opened, 'the moment it is hidden');
});

test('open: never while a field is typed in or a side panel is open, however long it was left', async () => {
  for (const busy of [{ typing: true }, { panel: true }]) {
    const p = run(busy);
    await p.settle(); p.state.published = LATER;
    p.state.now += 60 * 60 * 1000; await p.every(600000); await p.every(60000);
    assert.equal(p.state.opened, null, JSON.stringify(busy));
  }
});

test('coming back into view asks at once', async () => {
  const p = run();
  await p.settle(); p.state.published = LATER; p.state.now += 60 * 60 * 1000;
  await p.fire('visibilitychange');
  assert.equal(p.asked.length, 2);
  assert.ok(p.state.opened, 'nothing touched since it was left: opened before anything is started');
});

test('a file from disk never asks, the panel in its frame asks only as it opens, and an offline answer changes nothing', async () => {
  const f = run({ protocol: 'file:', href: 'file:///tmp/cc/index.html', published: LATER });
  await f.settle();
  assert.deepEqual([f.asked.length, f.state.opened], [0, null]);
  const panel = run({ framed: true, hidden: true });
  await panel.settle(); panel.state.published = LATER; await panel.every(600000);
  assert.deepEqual([panel.asked.length, panel.state.opened], [1, null]);
  const off = run({ hidden: true, offline: true });
  await off.settle(); await off.every(600000);
  assert.equal(off.state.opened, null);
});
