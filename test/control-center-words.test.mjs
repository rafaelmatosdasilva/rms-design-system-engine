// The Voice page: the words a team keeps in its writing guide, each with its condition, and the words its products say
// in two ways, each suggested as a row to add. With no list it is the Coming soon page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pageData } from '../lib/control-center-files.mjs';
import { route } from '../lib/route.mjs';
import { productTexts, wordsView } from '../lib/words-page.mjs';
import { readMarkdown } from '../lib/doc-source-markdown.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const VOICE = `# Voice and tone

## Words

| Word | Use | Instead | Notes |
|---|---|---|---|
| log in | Avoid | sign in | |
| setup | Avoid | set up | As a verb |
| whitelist | Avoid | allowlist | When talking to partners |
| simply | Take care | | It can sound dismissive |
`;
const put = (dir, file, text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); };
// One product in each framework, each saying the same thing.
const PRODUCTS = {
  'fjord-vue': ['Home.vue', '<template><HButton label="Work email"/><button>Email us</button></template>'],
  'quay-react': ['Page.jsx', 'export const P = () => <div><input placeholder="Your e-mail" /><button>Email now</button></div>;'],
  'reef-angular': ['page.component.html', '<h-button label="Send e-mail"></h-button><button>Email</button>'],
  'moor-lit': ['page.js', "class Page extends LitElement { render() { return html`<h-button label=\"Email list\"></h-button>`; } }\ncustomElements.define('moor-page', Page);"],
};
const system = (voice) => {
  const dir = tempDir('cc-words-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  cfg.intentLayer = 'docs'; cfg.paths.plugins = Object.keys(PRODUCTS);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  put(dir, 'docs/components/button.md', '# button\n\n## When to use\n\n- To submit a form.\n');
  put(dir, 'docs/foundations/voice.md', voice);
  for (const [p, [f, t]] of Object.entries(PRODUCTS)) { put(dir, `apps/${p}/package.json`, JSON.stringify({ name: p })); put(dir, `apps/${p}/${f}`, t); }
  return { dir, cfg };
};

test('the products\' words are read in every framework, and a word said in two ways is offered until the team turns it down', async () => {
  const { dir, cfg } = system(VOICE), texts = await productTexts(dir, cfg);
  assert.equal(new Set(texts.map((t) => t.product)).size, 4, JSON.stringify(texts));
  const { entities } = readMarkdown(new Map([['foundations/voice.md', VOICE]]), { paths: [], root: '' });
  const view = wordsView({ entities }, texts);
  assert.deepEqual(view.rows.map((r) => [r.words[0], r.check]), [['log in', 'held'], ['setup', 'where'], ['whitelist', 'note'], ['simply', 'note']]);
  assert.deepEqual(view.offers.map((o) => [o.row, o.ways.map((w) => w.n)]), [['| e-mail | Avoid | email |  |', [5, 2]]]);
  assert.deepEqual(wordsView({ entities }, texts, [{ what: '"email" and "e-mail" are both fine' }]).offers, [], 'turned down, it is not offered again');
  assert.equal(wordsView({ entities: [] }, texts), null, 'no list, nothing to offer a row to');
});

test('the Voice page lists the words, and each row opens what its list says', { timeout: budget(300000) }, async (t) => {
  const { dir } = system(VOICE);
  const build = () => { const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); assert.equal(r.status, 0, r.stdout + r.stderr); };
  build();
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.equal(pageData(page).words.rows.length, 4);
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const open = async () => {
      const { sessionId } = await openPage(send, `file://${page}#voice`);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#voice .cc-words-table, #voice .cc-empty, #voice [class*="soon"]')`, { attempts: 200 }), true);
      return async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    };
    let run = await open();
    assert.deepEqual(await run(`[...document.querySelectorAll('#voice thead th')].map((x) => x.textContent)`), ['Word', 'Use', 'Say instead', 'Note', 'Open']);
    assert.deepEqual(await run(`[...document.querySelectorAll('#voice tr[data-word-row]')].map((r) => [...r.cells].slice(0, 4).map((x) => x.textContent))`), [
      ['e-mail', 'Suggested', 'email', 'Your products say both'], ['log in', 'Avoid', 'sign in', 'Everywhere'], ['setup', 'Avoid', 'set up', 'As a verb'],
      ['whitelist', 'Avoid', 'allowlist', 'When talking to partners'], ['simply', 'Take care', '—', 'It can sound dismissive']]);
    const panel = async (i) => { await run(`document.querySelector('#voice tr[data-word-row="${i}"]').click()`); return run(`document.querySelector('#cc-words-panel .cc-row-detail').textContent`); };
    assert.match(await panel(3), /No check can tell/);
    assert.match(await panel(0), /Choose one word.*5 times in/s);
    const asks = await run(`[...document.querySelectorAll('#cc-words-panel [data-copy]')].map((b) => [b.textContent.trim(), b.getAttribute('data-copy')])`);
    assert.deepEqual(asks.map(([l]) => l), ['Add this row', 'Not needed']);
    const routed = asks.map(([, a]) => route(a.replace(/^rms-design-system-engine\s+/, ''), { hasConfig: true, cmd: 'rms-design-system-engine' }).notes.join('\n'));
    assert.match(routed[0], /table of words on Voice and tone.*\| e-mail \| Avoid \| email \| {2}\| Show the person the change first/);
    assert.match(routed[1], /--decision 'Voice and tone' '"email" and "e-mail" are both fine' --why '<their words>'/, 'kept as a decision on the list\'s page');
    // With no list, the page is coming soon.
    put(dir, 'docs/foundations/voice.md', '# Voice and tone\n\nSound calm.\n');
    build();
    assert.equal(pageData(page).words, undefined);
    run = await open();
    assert.equal(await run(`document.querySelectorAll('#voice table').length`), 0);
    assert.match(await run(`document.getElementById('voice').textContent`), /How your brand speaks/);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
