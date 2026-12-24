// component-harness.mjs, the small server that draws React components from their own code: an import that names a folder
// leads to its index file, and a file that cannot be read costs what imports it and never the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { serveProject, harnessPage, loadTypeScript, moduleFile } from '../lib/component-harness.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { tempDir, budget, typescriptRoot } from './helpers.mjs';

const project = (files) => {
  const dir = tempDir('folder-imports-');
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
};
const LIBRARY = {
  'src/Text/Text.tsx': "import { SIZE } from '.';\nexport function Text({ children }: any) { return <span className={'text ' + String(SIZE)}>{children}</span>; }",
  'src/Text/index.ts': "import './setup';\nexport const SIZE = 'm';\nexport { Text } from './Text';",
  'src/Text/setup.ts': 'globalThis.textIsSetUp = true;',
  'src/Icon.tsx': 'export const Icon = () => <i className="icon">x</i>;',
  'src/Icon/readme.txt': 'a folder beside the file of its name',
  'src/Card/Card.tsx': "import { Text } from '../Text';\nimport { Icon } from '../Icon';\nexport function Card() { return <div className=\"card\"><Icon /><Text>Hello</Text></div>; }",
};
const TS = loadTypeScript(typescriptRoot());

test('an import leads to the file, the file of that name, or the index of the folder', () => {
  const dir = project(LIBRARY);
  assert.equal(moduleFile(join(dir, 'src/Text')), join(dir, 'src/Text/index.ts'));
  assert.equal(moduleFile(join(dir, 'src/Icon')), join(dir, 'src/Icon.tsx'), 'the file before the folder of its name');
  assert.equal(moduleFile(join(dir, 'src/Card/Card')), join(dir, 'src/Card/Card.tsx'));
  assert.equal(moduleFile(join(dir, 'src/Card')), null, 'a folder with no index leads nowhere');
});

test('the server answers a folder with its index, each import by the file it leads to', async () => {
  const dir = project(LIBRARY), srv = await serveProject(dir, {}, TS);
  const get = async (p) => { const r = await fetch(`http://127.0.0.1:${srv.port}${p}`); return { status: r.status, text: await r.text() }; };
  try {
    const card = await get('/src/Card/Card.tsx');
    assert.match(card.text, /from '\/src\/Text\/index\.ts'/); assert.match(card.text, /from '\/src\/Icon\.tsx'/);
    const folder = await get('/src/Text');
    assert.equal(folder.status, 200); assert.match(folder.text, /import '\/src\/Text\/setup\.ts'/); assert.match(folder.text, /from '\/src\/Text\/Text\.tsx'/);
    assert.match((await get('/src/Text/Text.tsx')).text, /from '\/src\/Text\/index\.ts'/, 'its own folder, written as a dot');
    assert.equal(srv.unread.size, 0);
  } finally { srv.close(); }
});

test('what cannot be read is named, and the server goes on answering', async () => {
  const dir = project({ ...LIBRARY, 'src/Shut.tsx': 'export const Shut = 1;' }), srv = await serveProject(dir, {}, TS);
  const status = async (p) => (await fetch(`http://127.0.0.1:${srv.port}${p}`)).status;
  try {
    assert.equal(await status('/src/Card'), 404, 'a folder with no index');
    assert.equal(await status('/src/%E0%A4%A'), 500, 'an address that is none');
    const shut = process.platform !== 'win32' && process.getuid?.() !== 0;   // Windows and root open a file whatever its mode
    if (shut) { chmodSync(join(dir, 'src/Shut.tsx'), 0); assert.equal(await status('/src/Shut.tsx'), 404); assert.match(srv.unread.get('src/Shut.tsx'), /^EACCES/); assert.ok(!srv.unread.get('src/Shut.tsx').includes(dir), 'no path of this computer'); }
    assert.equal(srv.unread.get('src/Card'), 'no file there');
    assert.equal(await status('/src/Card/Card.tsx'), 200);
  } finally { srv.close(); }
});

const CHROME = findChrome({ playwright: true });
test('in the browser: the component that imports a folder is drawn, and one whose import is missing costs only itself', { skip: CHROME ? false : 'no Chrome', timeout: budget(120000) }, async () => {
  const dir = project({ ...LIBRARY, 'src/Lost/Lost.tsx': "import { Gone } from '../Gone';\nexport function Lost() { return <Gone />; }", 'src/Gone/readme.txt': 'no index here' });
  const groups = ['Lost', 'Card'].map((name) => ({ name, file: `/src/${name}/${name}.tsx`, exportName: name, cases: [{ label: 'default', props: {} }] }));
  const srv = await serveProject(dir, { '/__page.html': () => harnessPage(dir, groups) }, TS);
  let browser;
  try {
    browser = await launchChrome(CHROME, { tmpPrefix: 'dse-folder-' });
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, `http://127.0.0.1:${srv.port}/__page.html`);
    await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, tolerateErrors: true });
    const inPage = async (expression) => JSON.parse((await send('Runtime.evaluate', { expression: `JSON.stringify(${expression})`, returnByValue: true }, sessionId)).result?.value);
    assert.equal(await inPage(`document.querySelector('[data-dse-component="Card"]').textContent`), 'xHello');
    assert.deepEqual(await inPage('window.__dseHarnessFailed.map((f) => f.name)'), ['Lost']);
    assert.deepEqual([...srv.unread.keys()], ['src/Gone']);
  } finally { browser?.kill(); srv.close(); }
});
