// A design system's React components drawn with the project's own React, not a stand-in for it.
//
// The React tests use the build a React project has installed, laid in a gitignored folder as CI does:
//   npm ci --prefix test/.react-tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readFileSync, symlinkSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startReactHarness, renderedReact, reactBuild, harnessModule, styleSpecifier, partOf, storyArgs } from '../lib/react-harness.mjs';
import { SLOT_CASE } from '../lib/component-harness.mjs';
import { storyOf, storyImports, storiesUsing, storyGivesId, missingShapes, storyWrites } from '../lib/react-stories.mjs';
import { codeComponents, rendersNothingOfItsOwn } from '../lib/component-source.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const FIXTURE = join(ENGINE, 'test', 'fixtures', 'beacon-react');
const TOOLS = join(ENGINE, 'test', '.react-tools', 'node_modules');
const CHROME = findChrome({ playwright: true });
const READY = CHROME && typeof WebSocket !== 'undefined' && existsSync(join(TOOLS, 'vite')) && existsSync(join(TOOLS, 'react'))
  ? false : 'no Chrome, or no React build tools (npm ci --prefix test/.react-tools)';

// Beacon, an invented React system whose components need real React, with its packages installed.
const beacon = (prefix) => {
  const dir = tempDir(prefix);
  cpSync(FIXTURE, dir, { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  return dir;
};
const NAMES = ['Disclosure', 'FieldSize', 'MenuSheet', 'CardTile'];
const locate = (dir) => (n) => join(dir, 'src', 'components', `${n}.jsx`);

test('a project with no React of its own is said so, and keeps the stand-in', async () => {
  const bare = tempDir('react-none-');
  const r = await reactBuild(bare);
  assert.match(r.why, /no React installed|packages are not installed/);
  assert.equal(r.vite, undefined, 'nothing of the engine\'s own is used to draw');
});

test('the page carries the markers every check already reads, so nothing downstream changes', () => {
  const mod = harnessModule([{ name: 'Chip', file: '/src/Chip.jsx', exportName: 'Chip', cases: [{ label: 'default', props: {} }] }], ['/src/styles/tokens.css']);
  assert.match(mod, /data-dse-component/);
  // The page's script is written as text: one stray quote in it and nothing at all draws, with no error to read.
  assert.doesNotThrow(() => new Function(mod.replace(/^import .*$/gm, '').replace(/\bawait\b/g, '')), 'the page module parses');
  assert.match(mod, /data-dse-case/);
  assert.match(mod, /window\.__dseHarnessReady = true/);
  assert.match(mod, /window\.__dseHarnessFailed/);
  assert.match(mod, /from 'react-dom\/client'/, 'drawn by the project\'s React, never by a stand-in');
  assert.match(mod, /import "\/src\/styles\/tokens\.css"/, 'with the project\'s own stylesheets');
});

// The three things the stand-in cannot do, and the reason a React system was only partly checked until now.
test('state, context and a portal all run: the component behaves as it does in the product', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-real-');
  const h = await startReactHarness(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, NAMES, { locate: locate(dir) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-react-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true });
    const inPage = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;

    assert.deepEqual(JSON.parse(await inPage(`JSON.stringify([...document.querySelectorAll('[data-dse-component]')].map((s) => s.getAttribute('data-dse-component')))`)), NAMES);
    assert.deepEqual(JSON.parse(await inPage('JSON.stringify(window.__dseHarnessFailed)')), [], 'every component drew');
    // forwardRef gives an object, not a function: a reader that takes only functions calls this "no component
    // exported", which is most of a real system (found on one).
    assert.equal(await inPage(`Boolean(document.querySelector('[data-dse-component="CardTile"] .bc-card'))`), true, 'a component behind forwardRef draws like any other');

    // The project's own token, resolved by the browser: what parity reads.
    assert.equal(await inPage(`getComputedStyle(document.querySelector('.bc-disclosure__summary')).height`), '36px');

    // useState: the stand-in renders once and never sees it open.
    assert.equal(await inPage(`(async () => { const b = document.querySelector('.bc-disclosure__summary'); b.click(); await new Promise((r) => setTimeout(r, 200)); return b.getAttribute('aria-expanded') + ' ' + Boolean(document.querySelector('.bc-disclosure__panel')); })()`),
      'true true', 'it opens, and its panel is there');

    // createPortal: the sheet is drawn into the page's own body, outside the component's box.
    assert.equal(await inPage(`(async () => { const b = document.querySelector('.bc-menu__button'); b.click(); await new Promise((r) => setTimeout(r, 200)); const s = document.querySelector('.bc-menu__sheet'); return s ? s.parentElement.tagName + ':' + s.children.length : 'no sheet'; })()`),
      'BODY:3', 'the portal ran');

    // useContext: a field reads its default where no form says otherwise, and draws at that size.
    assert.equal(await inPage(`getComputedStyle(document.querySelector('.bc-field__input')).height`), '36px');
  } finally { browser.kill(); await h.close?.(); }
});

// Drawing with real React is only half of it: the checks have to be the ones reading it. This runs the accessibility
// check itself against the React fixture and asserts it drew with the project's own React, not the stand-in - the
// wiring, not the harness.
test('the accessibility check reads the components React drew, and says which drew them', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-a11y-');
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'a11y-check.mjs'), '--json'], {
    cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME }, timeout: budget(280000),
  });
  const said = `${r.stdout}\n${r.stderr}`;
  assert.match(said, /drawn with the project's own React/, said.slice(0, 600));
  assert.doesNotMatch(said, /drawn by the stand-in/, 'the stand-in is for a project with no React, and this one has React');
});

// Everything below was found by running this against a real public design system, and none of it could have been
// found on a fixture written by the same hand as the harness.
test("a stylesheet inside a package is asked for by the package's name, which is how a published system ships tokens", () => {
  assert.equal(styleSpecifier('/node_modules/@acme/primitives/dist/tokens.css'), '@acme/primitives/dist/tokens.css');
  assert.equal(styleSpecifier('node_modules/@acme/primitives/dist/tokens.css'), '@acme/primitives/dist/tokens.css');
  assert.equal(styleSpecifier('/src/styles/tokens.css'), '/src/styles/tokens.css', "the project's own keeps its path");
  assert.equal(styleSpecifier('/src/node_modules_notes.css'), '/src/node_modules_notes.css', 'and a path that merely reads like one is left alone');
});

test('the build is given what a real React system needs: its dependencies converted, and the flag they are written against', () => {
  const mod = harnessModule([], []);
  assert.ok(mod.includes("from 'react-dom/client'"));
  // __DEV__ and the dependency conversion live in the server options, not the module: asserted where they are set.
  const src = readFileSync(join(ENGINE, 'lib', 'react-harness.mjs'), 'utf8');
  assert.match(src, /define: \{ __DEV__/, 'a component that mentions __DEV__ throws before it draws without it');
  assert.match(src, /optimizeDeps: \{ include/, 'and a CommonJS dependency has no named exports until it is converted');
  assert.doesNotMatch(src, /noDiscovery: true/, 'a package a dependency imports is in no project source, so Vite finds those itself');
});

// A published React library names its components nowhere the engine used to read: no Figma capture, no structure
// contract, no selectors. Run against one, every browser check said "no render targets" about a system with hundreds
// of components. Its own code names them, and that is the layout React systems use.
test('a system that names its components nowhere else still names them in its code', () => {
  const dir = tempDir('react-list-');
  const put = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); };
  put('src/components/Button/Button.tsx', 'export function Button() { return <button className="ac-button" />; }');
  put('src/components/Button/Button.stories.tsx', 'export default { title: "Button" };');
  put('src/components/Banner/Banner.tsx', 'export const Banner = () => <div role="status" />;');
  put('src/components/Avatar/Avatar.jsx', 'export function Avatar() { return <img alt="" />; }');
  // Things that render nothing of their own: a context, a provider, a flag holder. Not components.
  put('src/components/Theme/ThemeProvider.tsx', 'const C = createContext(null);\nexport function ThemeProvider({ children }) { return <C.Provider value={1}>{children}</C.Provider>; }');
  put('src/components/Flags/FeatureFlags.tsx', 'export function FeatureFlags({ children }) { const f = useFlags(); return <>{children}</>; }');
  const names = codeComponents(dir, {}).map((k) => k.name);
  assert.deepEqual(names.sort(), ['Avatar', 'Banner', 'Button'],
    'its own components, never a story, a provider or a flag holder; one list for the pages and the browser checks alike, with no cap');
});

test('a file that draws nothing of its own is not a component, and one that draws anything is', () => {
  assert.equal(rendersNothingOfItsOwn('export const Ctx = createContext(null);'), true);
  assert.equal(rendersNothingOfItsOwn('export function P({ children }) { return <Ctx.Provider value={v}>{children}</Ctx.Provider>; }'), true);
  assert.equal(rendersNothingOfItsOwn('export function M({ children }) { return useMedia("(min-width: 1px)") ? children : null; }'), true);
  assert.equal(rendersNothingOfItsOwn('export function B() { return <button />; }'), false);
  assert.equal(rendersNothingOfItsOwn('export function Card() { return <Box><Heading /></Box>; }'), false, 'one made of other components is one');
  assert.equal(rendersNothingOfItsOwn('const P: FC<PProps> = ({ children }) => <Ctx.Provider value={v}>{children}</Ctx.Provider>;'), true, 'a type is no tag');
  assert.equal(rendersNothingOfItsOwn('export function List({ children, rows }) { return children({ rows, cell }); }'), false, 'one that calls what it is given draws with it');
  assert.equal(rendersNothingOfItsOwn('export const Link = styled.a`color: red`;'), false);
});

test('a part is drawn inside the component it belongs to, by the way compound parts are named', () => {
  assert.equal(partOf('ActionListItem', ['ActionList', 'Action', 'Item']), 'ActionList', 'the longest name it begins with');
  assert.equal(partOf('AutocompleteOption', ['Autocomplete']), 'Autocomplete');
  assert.equal(partOf('Buttonish', ['Button']), null, 'only at a word\'s start');
  assert.equal(partOf('Button', ['Button']), null);
});

// Found on a public system: a component that throws as React draws it, after render() has returned, left an empty
// box and no reason, and a part written for its parent's context threw outside it.
test('what React threw while drawing is said, a part is drawn inside its parent, and one that drew nothing says so', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-why-');
  const put = (n, t) => writeFileSync(join(dir, 'src', 'components', `${n}.jsx`), t);
  put('ChoiceList', `import { createContext } from 'react';\nexport const ChoiceCtx = createContext(null);\nexport function ChoiceList({ children }) { return <ul className="bc-choices"><ChoiceCtx.Provider value="x">{children}</ChoiceCtx.Provider></ul>; }`);
  put('ChoiceListItem', `import { useContext } from 'react';\nimport { ChoiceCtx } from './ChoiceList.jsx';\nexport function ChoiceListItem() { if (!useContext(ChoiceCtx)) throw new Error('ChoiceListItem must be inside a ChoiceList'); return <li className="bc-choice">One</li>; }`);
  put('Broken', `export function Broken() { throw new Error('needs a value it was not given'); }`);
  put('Closed', `export function Closed({ open = false }) { return open ? <div role="dialog" /> : null; }`);
  put('Silent', `export function Silent({ at }) { return at instanceof Date ? <time>{at.toISOString()}</time> : null; }`);
  // Draws nothing without the keys it shows; its story gives them.
  put('KeyHint', `export function KeyHint({ keys = [] }) { return keys.length ? <kbd className="bc-keys">{keys.join(' + ')}</kbd> : null; }`);
  writeFileSync(join(dir, 'src', 'components', 'KeyHint.stories.jsx'), "export default { title: 'KeyHint' };\nexport const Default = { args: { keys: ['Mod', 'K'] } };\n");
  const names = ['ChoiceList', 'ChoiceListItem', 'Broken', 'Closed', 'Silent', 'KeyHint'];
  const h = await startReactHarness(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, names, { locate: locate(dir) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-react-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true });
    const inPage = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.value;
    const failed = JSON.parse(await inPage('JSON.stringify(window.__dseHarnessFailed)'));
    const of = (n) => failed.filter((f) => f.component === n);
    assert.equal(of('ChoiceListItem').length, 0, 'the part drew, inside its parent: ' + JSON.stringify(failed));
    assert.equal(await inPage(`document.querySelector('[data-dse-component="ChoiceListItem"] [data-dse-case]').getAttribute('data-dse-inside') + ':' + Boolean(document.querySelector('[data-dse-component="ChoiceListItem"] .bc-choices .bc-choice'))`), 'ChoiceList:true');
    assert.match(of('Broken')[0]?.why ?? '', /needs a value it was not given/, 'what it threw while React drew it is said');
    assert.match(of('Silent')[0]?.why ?? '', /drew nothing/, 'and one that drew nothing says so, not a blank box');
    assert.equal(of('Silent')[0]?.nothing, true);
    assert.equal(of('Closed').length, 0, 'a layer nobody opened is opened');
    assert.equal(of('KeyHint').length, 0, 'one that needs content draws with its stories\' props');
    assert.equal(await inPage(`document.querySelector('[data-dse-component="KeyHint"] [data-dse-case]').getAttribute('data-dse-example') + ':' + document.querySelector('[data-dse-component="KeyHint"] .bc-keys')?.textContent`), 'Default:Mod + K');
  } finally { browser.kill(); await h.close?.(); }
  // A page of some of them (a large library is drawn a group a page) still finds a part's whole among all of them.
  const some = await startReactHarness(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['ChoiceListItem'], { locate: locate(dir), among: names });
  assert.equal(some.groups?.[0]?.parent?.name, 'ChoiceList', some.why); await some.close();
});

test("a component's example props are its stories' args, read as text: the meta's under the first story's", () => {
  const dir = tempDir('story-args-');
  writeFileSync(join(dir, 'Hint.tsx'), '');
  writeFileSync(join(dir, 'Hint.stories.tsx'), "export default { component: Hint, args: { size: 'small' } };\nexport const Default = { args: { keys: ['Mod', 'K'], onPress: () => {} } };\nexport const Other = { args: { keys: ['X'] } };\n");
  assert.deepEqual(storyArgs(join(dir, 'Hint.tsx'), 'Hint'), { args: { size: 'small', keys: ['Mod', 'K'] }, story: 'Default' }, 'a handler is code, and left out');
  writeFileSync(join(dir, 'Hint.stories.tsx'), "export default { component: Hint };\nexport const Basic = Template.bind({});\nBasic.args = { keys: ['A'] };\n");
  assert.deepEqual(storyArgs(join(dir, 'Hint.tsx'), 'Hint'), { args: { keys: ['A'] }, story: 'Basic' }, 'and the older form, args given after');
  writeFileSync(join(dir, 'Hint.stories.tsx'), "import preview from '#.storybook/preview';\nimport { Hint } from './Hint';\n\nconst meta = preview.meta({ component: Hint, args: { size: 'small' } });\n\nexport const Default = meta.story({ args: { keys: ['Mod', 'K'], onPress: () => {} } });\n\nexport const Other = Default.extend({ args: { keys: ['X'] } });\n");
  assert.deepEqual(storyArgs(join(dir, 'Hint.tsx'), 'Hint'), { args: { size: 'small', keys: ['Mod', 'K'] }, story: 'Default' }, "and Storybook's factory form, the meta given to preview.meta() and the story to meta.story()");
  assert.equal(storyArgs(join(dir, 'None.tsx'), 'None'), null);
});

test('each example is drawn as a page would use it: named, with an id of its own, and a dialog that closes when it asks', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = tempDir('react-as-used-');
  symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
  mkdirSync(join(dir, 'src', 'components'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-ui', dependencies: { react: '*' } }));
  writeFileSync(join(dir, 'tokens.css'), ':root { --acme-ink: #111 }');
  const put = (n, text) => writeFileSync(join(dir, 'src', 'components', `${n}.tsx`), text);
  put('AcmeField', `import React from 'react';
interface Props { id: string; nameLabel: React.ReactNode; hideLabel?: boolean; invalid?: boolean }
export function AcmeField({ id, nameLabel, hideLabel = false, invalid = false }: Props) {
  return <div><label htmlFor={id} className={hideLabel ? 'hidden' : ''}>{nameLabel}</label><input id={id} aria-invalid={invalid} /></div>;
}`);
  put('AcmeButton', `import React from 'react';
export function AcmeButton({ children, quiet = false }: { children?: React.ReactNode; quiet?: boolean }) { return <button type="button" data-quiet={quiet}>{children}</button>; }`);
  put('AcmeSilent', `import React from 'react';
export function AcmeSilent({ quiet = false }: { quiet?: boolean }) { return <button type="button" data-quiet={quiet} />; }`);
  put('AcmeDialog', `import React from 'react';
export function AcmeDialog({ open = false, onRequestClose, children }: { open?: boolean; onRequestClose?: () => void; children?: React.ReactNode }) {
  return open ? <div role="dialog" aria-label="Acme"><button type="button" onClick={() => onRequestClose?.()}>Close</button>{children}</div> : <span>closed</span>;
}`);
  put('AcmeRange', `import React from 'react';
interface Props { min: number; max: number; acmeLabel: string; formatLabel?: (v: number) => string }
export function AcmeRange({ min, max, acmeLabel, formatLabel = String }: Props) { return <div><b>{formatLabel(min)}</b><i>{formatLabel(max)}</i><em>{acmeLabel}</em></div>; }`);
  writeFileSync(join(dir, 'src', 'components', 'AcmeRange.stories.tsx'), `import { AcmeRange } from './AcmeRange';
export default { component: AcmeRange, args: { min: 0, max: 100 } };
export const Default = {};`);
  const names = ['AcmeField', 'AcmeButton', 'AcmeSilent', 'AcmeDialog', 'AcmeRange'];
  const h = await startReactHarness(dir, { name: 'Acme', paths: { themeCSS: 'tokens.css' } }, names, { locate: (n) => join(dir, 'src', 'components', `${n}.tsx`) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-react-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true });
    const inPage = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
    const fields = JSON.parse(await inPage(`JSON.stringify([...document.querySelectorAll('[data-dse-component="AcmeField"] input')].map((i) => [i.id, i.labels[0] && i.labels[0].textContent]))`));
    assert.ok(fields.length > 1);
    assert.equal(new Set(fields.map(([id]) => id)).size, fields.length, 'no id is on two examples');
    assert.ok(fields.every(([, name]) => name), 'each field carries the label its code takes');
    const words = (n) => inPage(`JSON.stringify([...document.querySelectorAll('[data-dse-component="${n}"] button')].map((b) => b.textContent))`).then(JSON.parse);
    assert.match(await inPage(`document.querySelector('[data-dse-component="AcmeRange"]').textContent`), /^0100\S/, 'what the code cannot do without is given as its stories give it, and a function that writes a label is left its own');
    assert.ok((await words('AcmeButton')).every(Boolean), 'a button that takes words is given some');
    assert.ok((await words('AcmeSilent')).every((w) => w === ''), 'one that takes none stays silent, and is still found');
    assert.equal(await inPage(`(async () => { const d = () => document.querySelector('[data-dse-component="AcmeDialog"] [role=dialog]'); const was = !!d(); d().querySelector('button').click(); await new Promise((r) => { const m = new MutationObserver(() => r()); m.observe(document.body, { subtree: true, childList: true }); if (!d()) r(); setTimeout(r, 5000); }); return was + ' ' + !!d(); })()`), 'true false', 'the page closes the dialog that asks to be closed');
  } finally { browser.kill(); await h.close?.(); }
});

test("a component's own story is found beside its file, and what the story needs of Storybook stands empty", () => {
  const dir = tempDir('story-of-'), at = (f, text = '') => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); return join(dir, f); };
  const shelf = at('Shelf/Shelf.jsx');
  at('Shelf/Shelf.featureflag.stories.js', 'export default { component: Shelf };\nexport const Default = () => null;');
  assert.equal(storyOf(shelf, 'Shelf'), null, 'an experiment is not how it is shown');
  at('Shelf/Shelf.stories.js', 'export default { component: Shelf };\nexport const Skeleton = () => null;\nexport const WithBooks = (a) => <Shelf {...a} />;');
  assert.equal(storyOf(shelf, 'Shelf').story, 'WithBooks', 'nor is its loading look');
  at('Shelf/Room.stories.js', 'export const Default = () => <Shelf tall={false} />;');
  assert.deepEqual(['tall', 'wide'].map(storyWrites(shelf, 'Shelf')), [true, false], 'what a story writes on it, in its own file or in another');
  const grid = at('Grid/Grid.jsx');
  at('Grid/stories/Grid-sorting.stories.js', 'export default { component: Grid };\nexport const Default = () => null;');
  at('Grid/stories/Grid-basic.stories.js', 'export default { component: Grid };\nexport const Default = () => null;');
  assert.match(storyOf(grid, 'Grid').file, /Grid-basic/, 'the plainest of several');

  const out = storyImports("import React from 'react';\nimport type { Props } from './Shelf';\nimport './story.scss';\nimport docs, { A as B, C } from './Shelf.mdx';\nimport * as all from 'storybook/x';\nexport const Default = () => null;", (s) => s === 'react');
  assert.match(out, /import React from 'react'/);
  assert.doesNotMatch(out, /import type|scss|\.mdx|storybook\/x/);
  assert.match(out, /const docs = __dseEmpty; const \{ A: B, C \} = __dseEmpty;/);
  assert.match(out, /const all = __dseEmpty;/);
  const hooks = new Function(storyImports("import { useState, useArgs as args, useNone } from 'storybook/preview-api';\nconst [a] = useState(2), [b] = useState(() => 3), [c, set] = args();\nset(); useNone();\nreturn [a, b, c];", () => false));
  assert.deepEqual(hooks(), [2, 3, {}], 'a hook of Storybook starts on what it is given');
});

test('a component that shows nothing alone is drawn as its own story shows it, with the case\'s props', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-story-');
  const put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Shelf.jsx', 'export function Shelf({ size, children }) { return <ul className={"bc-shelf bc-shelf--" + size}>{children}</ul>; }');
  // JSX in a .js, a docs page and an addon that are not there, and a frame round the component that is not it.
  put('Shelf.stories.js', "import React from 'react';\nimport { action } from 'storybook/actions';\nimport docs from './Shelf.mdx';\nimport { Shelf } from './Shelf.jsx';\nexport default { component: Shelf, parameters: { docs: { page: docs } } };\nexport const Default = (args) => <div className=\"frame\"><Shelf {...args} onPick={action('pick')}><li>Atlas</li></Shelf></div>;\n");
  put('Tray.jsx', 'export function Tray({ children }) { return <div className="bc-tray">{children}</div>; }');
  put('Tray.stories.js', "import { Tray } from './Tray.jsx';\nexport default { component: Tray };\nexport const Default = () => { throw new Error('needs a server'); };\n");
  // A story whose sample data is in a file of its own that asks something of Storybook too, and that keeps a state.
  put('Crate.jsx', 'export function Crate({ children }) { return <ul className="bc-crate">{children}</ul>; }');
  put('crate-data.js', "import { action } from 'storybook/actions';\nexport const goods = [{ id: 'pears', pick: action('pick') }, { id: 'plums', pick: action('pick') }];\n");
  put('Crate.stories.js', "import { useState } from 'storybook/preview-api';\nimport { Crate } from './Crate.jsx';\nimport { goods } from './crate-data';\nexport default { component: Crate };\nexport const Default = (args) => { const [list] = useState(goods); return <Crate {...args}>{list.map((g) => <li key={g.id}>{g.id}</li>)}</Crate>; };\n");
  // A story whose knobs are its own: it looks the icon up by name, and the component is given the icon itself.
  put('Bell.jsx', 'export function Bell({ icon: Icon, tone }) { return Icon ? <div className="bc-bell"><b>{tone}</b><Icon /></div> : <div className="bc-bell"><button type="button"><svg /></button></div>; }');
  put('Bell.stories.js', "import { Bell } from './Bell.jsx';\nconst icons = { Star: () => <i>star</i> };\nexport default { component: Bell, args: { icon: 'Star', loud: true } };\nexport const Default = ({ icon, loud }) => <Bell icon={icons[icon]} tone={loud ? 'loud' : 'soft'} />;\n");
  // A set its name makes a part of the one it holds, its story's count standing for a list.
  put('Knob.jsx', 'export function Knob({ children }) { return <button type="button" className="bc-knob">{children || "Knob"}</button>; }');
  put('KnobSet.jsx', 'export function KnobSet({ children }) { return <div className="bc-knob-set">{children}</div>; }');
  put('KnobSet.stories.js', "import { KnobSet } from './KnobSet.jsx';\nimport { Knob } from './Knob.jsx';\nexport default { component: KnobSet, args: { knobs: 2 }, argTypes: { knobs: { mapping: { 2: ['One', 'Two'] } } } };\nexport const Default = ({ knobs }) => <KnobSet>{knobs.map((k) => <Knob key={k}>{k}</Knob>)}</KnobSet>;\n");
  // One whose story shows a label and a second one beside it: the first of its own is what is kept.
  put('Crest.jsx', 'export function CrestLabel({ children }) { return <span className="bc-crest-label">{children}</span>; }\nexport function Crest({ children }) { return children ? <h2>{children}</h2> : <CrestLabel />; }');
  put('Crest.stories.js', "import { Crest, CrestLabel } from './Crest.jsx';\nexport default { component: Crest };\nexport const Default = () => <><CrestLabel>Beside</CrestLabel><Crest>North</Crest><section><Crest>South</Crest></section></>;\n");
  put('KnobTray.jsx', 'export function KnobTray({ children }) { return <div className="bc-knob-tray">{children}</div>; }');
  const h = await startReactHarness(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Shelf', 'Tray', 'Bell', 'Knob', 'KnobSet', 'KnobTray', 'Crest', 'Crate'], { locate: locate(dir) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-react-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true });
    const box = async (n) => (await send('Runtime.evaluate', { expression: `document.querySelector('[data-dse-component="${n}"] [data-dse-case]').innerHTML`, returnByValue: true }, sessionId)).result?.value;
    assert.match(await box('Shelf'), /^<ul class="bc-shelf[^>]*><li>Atlas<\/li><\/ul>$/, 'with what its story puts in it, and without the frame round it');
    assert.equal(await box('Crate'), '<ul class="bc-crate"><li>pears</li><li>plums</li></ul>', 'with what a file of its story\'s own holds, whatever that file asks of Storybook');
    assert.equal(await box('Tray'), '<div class="bc-tray"></div>', 'a story that breaks leaves what the component draws alone');
    assert.equal((await box('KnobSet')).replace(/ type="button"/g, ''), '<div class="bc-knob-set"><button class="bc-knob">One</button><button class="bc-knob">Two</button></div>', 'what the count stands for');
    assert.equal(await box('KnobTray'), '<div class="bc-knob-tray"></div>', 'never drawn as its so-called parent, which would show the parent alone');
    assert.equal(await box('Crest'), '<h2>North</h2>', 'its own element, never the label or the second one its story puts beside it');
    assert.match(await box('Bell'), /loud<\/b><i>star/, 'drawn by its story');
    const given = (await send('Runtime.evaluate', { expression: 'JSON.stringify(Object.values(window.__dseGiven.Bell)[0])', returnByValue: true }, sessionId)).result?.value;
    assert.deepEqual(JSON.parse(given), { props: { tone: 'loud' }, left: ['icon'] }, "what the component got, never the story's own knobs");
  } finally { browser.kill(); await h.close?.(); }
});

test('a part is found in the stories that write it, an id by the story that gives one, and what its code reads into', () => {
  const dir = tempDir('stories-using-'), at = (f, text = '') => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); return join(dir, f); };
  const slat = at('Shelf/ShelfSlat.jsx');
  at('Shelf/Shelf-sorting.stories.js', 'export const Default = () => <Shelf><ShelfSlat /></Shelf>;');
  at('Shelf/Shelf-basic.stories.js', 'export const Skeleton = () => <ShelfSlat />;\nexport const Default = () => <Shelf><Shelf.ShelfSlat /></Shelf>;');
  at('Shelf/Lamp.stories.js', 'export const Default = () => <ShelfSlatted />;');
  const { using, near } = storiesUsing(slat, ['ShelfSlat']);
  assert.match(using[0].file, /Shelf-basic/, 'the plainest file first');
  assert.deepEqual(using.map((s) => s.story), ['Default', 'Default'], 'a loading look is not how it is shown, nor a tag that only starts the same');
  assert.equal(near.length, 2);
  const part = at('Rack/RackPeg/index.jsx'); at('Rack/Rack.stories.js', 'export const Default = () => <Rack><RackPeg /></Rack>;');
  assert.match((storiesUsing(part, ['RackPeg']).using[0]?.file ?? '').replace(/\\/g, '/'), /Rack\/Rack\.stories/, 'a part in a folder of its own, by the stories of the folder it is in');
  const away = at('Knob/Knob.jsx'); at('Drawer/Drawer.stories.js', 'export const Default = () => <Drawer><Knob /></Drawer>;');
  assert.match(storiesUsing(away, ['Knob']).using[0].file, /Drawer\.stories/, 'then the folders beside its own');
  assert.deepEqual(storiesUsing(slat, ['li']).using, [], 'never an element of the page');

  at('Knob/Knob.stories.js', 'export const Default = () => <Knob onTurn={() => go()} id="k1" />;');
  assert.equal(storyGivesId(away, 'Knob'), true);
  assert.equal(storyGivesId(slat, 'ShelfSlat'), false);

  const shapes = missingShapes('const a = items.filter(Boolean); const { x } = props.range.low; // extra.map()\n const n = rows?.length;', { props: { items: {}, range: {}, rows: { default: [] }, extra: {}, label: { required: true }, onPick: { required: true } } });
  assert.deepEqual(shapes, [['items', 'list'], ['range', 'object'], ['label', null]], 'not one with a default, an event, or one only a comment reads');
});

test('a part is drawn with what the story of its whole gives it, a list its code needs is given, and one that cannot load says why', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-part-');
  const put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Shelf.jsx', "import { createContext } from 'react';\nexport const ShelfTone = createContext('none');\nexport function Shelf({ children }) { return <ShelfTone.Provider value=\"warm\"><ul className=\"bc-shelf\">{children}</ul></ShelfTone.Provider>; }");
  put('ShelfSlat.jsx', "import { useContext } from 'react';\nimport { ShelfTone } from './Shelf.jsx';\nexport function ShelfSlat({ children }) { return <li className={'bc-slat bc-slat--' + useContext(ShelfTone)}>{children}</li>; }");
  put('Shelf.stories.jsx', "import { Shelf } from './Shelf.jsx';\nimport { ShelfSlat } from './ShelfSlat.jsx';\nexport default { component: Shelf };\nexport const Default = () => <Shelf><ShelfSlat>Atlas</ShelfSlat></Shelf>;\n");
  put('TilePicker.jsx', "export function TilePicker({ items }) { return <div className=\"bc-picker\"><b>{items.filter(Boolean).length} tiles</b></div>; }");
  put('TileFar.jsx', "import { far } from 'acme-not-installed';\nexport function TileFar() { return <b>{far}</b>; }");
  const h = await startReactHarness(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['ShelfSlat', 'TilePicker', 'TileFar'], { locate: locate(dir) });
  assert.ok(h.url, h.why);
  const browser = await launchChrome(CHROME, { tmpPrefix: 'dse-react-' });
  try {
    const { send } = await connectCDP(browser.wsUrl);
    const { sessionId } = await openPage(send, h.url);
    await waitForTrue(send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true });
    const inPage = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.value;
    const box = (n) => inPage(`document.querySelector('[data-dse-component="${n}"] [data-dse-case]').innerHTML`);
    assert.equal(await box('ShelfSlat'), '<li class="bc-slat bc-slat--warm">Atlas</li>', 'its words and the context round it, without its whole');
    assert.match(await box('TilePicker'), /0 tiles/, 'the list it reads into, given empty');
    const failed = JSON.parse(await inPage('JSON.stringify(window.__dseHarnessFailed)'));
    assert.deepEqual(failed.map((f) => f.component), ['TileFar']);
    assert.match(failed[0].why, /the package "acme-not-installed" that src\/components\/TileFar\.jsx imports is not installed/);
  } finally { browser.kill(); await h.close?.(); }
});

test('an old version in a folder named deprecated gives way to the component of the same name beside it', () => {
  const dir = tempDir('deprecated-'), at = (f) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), `export function ${f.match(/(\w+)\.jsx/)[1]}() { return <div className="a-${f.match(/(\w+)\.jsx/)[1].toLowerCase()}" />; }`); };
  at('src/components/Tile/Tile.jsx'); at('src/components/TileDeprecated/Tile.jsx'); at('src/components/LampDeprecated/Lamp.jsx');
  const files = codeComponents(dir, {}).map((k) => k.file.replace(/\\/g, '/')).sort();
  assert.deepEqual(files, ['src/components/LampDeprecated/Lamp.jsx', 'src/components/Tile/Tile.jsx'], 'one with nothing in its place is still a component');
});

test('a page too busy to draw for a while is waited for: each drawing is read once React has made it', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-busy-'), of = 12;
  // Together they take longer than any fixed wait, as thousands of drawings on a full computer do.
  writeFileSync(join(dir, 'src', 'components', 'Busy.jsx'), 'export function Busy({ shelf }) { for (const t = performance.now(); performance.now() - t < 500;); window.asked = (window.asked ?? 0) + 1; return <p className="bc-busy" title={String(window.asked)}>{shelf}</p>; }');
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Busy'], { locate: locate(dir), chromePath: CHROME, onlyCases: true, cases: { Busy: Array.from({ length: of }, (_, i) => ({ label: `shelf=${i}`, props: { shelf: `Shelf ${i}` } })) } });
  assert.deepEqual(r.failed, []);
  // Drawn once each (React's strict mode asks twice): one read too early is taken for empty and drawn again.
  const asked = Object.values(r.cases).flat().map((c) => Number(/title="(\d+)"/.exec(c.markup)?.[1]));
  assert.equal(asked.length, of);
  assert.ok(Math.max(...asked) <= of * 2, asked.join(' '));
});

test('a component that draws several elements side by side is kept whole, and one that draws one as it is', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-whole-');
  writeFileSync(join(dir, 'src', 'components', 'Pair.jsx'), 'export function Pair() { return <><label className="bc-pair-name">Shelf</label><ul className="bc-pair-list"><li>Atlas</li></ul></>; }');
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Pair', 'Disclosure'], { locate: locate(dir), chromePath: CHROME });
  assert.equal(r.markup?.Pair, '<div data-dse-whole=""><label class="bc-pair-name">Shelf</label><ul class="bc-pair-list"><li>Atlas</li></ul></div>', JSON.stringify(r.failed ?? r.why));
  assert.ok(r.markup.Disclosure);
  assert.doesNotMatch(r.markup.Disclosure, /data-dse-whole/);
});

test('a group given nothing to hold is drawn with what its story puts in it, and one its case fills keeps its own', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-holds-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Picks.jsx', 'export function Picks({ title = "Pick one", wide = false, children }) { return <fieldset className={"bc-picks" + (wide ? " bc-picks--wide" : "")}><legend>{title}</legend>{children}</fieldset>; }');
  put('Picks.stories.jsx', "import { Picks } from './Picks.jsx';\nexport default { component: Picks };\nexport const Default = (args) => <main><Picks {...args}><label><input type=\"radio\" />Atlas</label></Picks></main>;\n");
  put('Plain.jsx', 'export function Plain({ title = "Plain", children }) { return <section className="bc-plain"><h3>{title}</h3>{children}</section>; }');
  put('Plain.stories.jsx', "import { Plain } from './Plain.jsx';\nexport default { component: Plain };\nexport const Default = () => <Plain title=\"Elsewhere\" />;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Picks', 'Plain'], { locate: locate(dir), chromePath: CHROME, max: 6 });
  assert.equal(r.markup?.Picks, '<fieldset class="bc-picks"><legend>Pick one</legend><label><input type="radio">Atlas</label></fieldset>', JSON.stringify(r.failed ?? r.why));
  assert.match(r.cases.Picks.find((c) => c.props.wide)?.markup ?? '', /bc-picks--wide.*Atlas/, 'in each of its cases, with the case\'s own props');
  assert.match(r.markup.Plain, /<h3>Plain<\/h3><\/section>/, 'a story that puts nothing in it changes nothing');
});

test('what a component got in a story that uses the published copy of it, and a knob the story spreads on it by mistake', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-copy-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Sheet.jsx', 'export function Sheet({ tone, children, ...rest }) { return <form className="bc-sheet" {...rest}>{children}</form>; }');
  put('published.jsx', 'export function Sheet({ tone, children, ...rest }) { return <form className="bc-sheet" {...rest}>{children}</form>; }');
  put('Sheet.stories.jsx', "import { Sheet as Own } from './Sheet.jsx';\nimport { Sheet } from './published.jsx';\nexport default { component: Own, args: { rows: 3 } };\nexport const Default = (args) => <Sheet aria-label=\"New shelf\" {...args}><b>Atlas</b></Sheet>;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Sheet'], { locate: locate(dir), chromePath: CHROME });
  assert.equal(r.markup?.Sheet, '<form class="bc-sheet" aria-label="New shelf"><b>Atlas</b></form>', JSON.stringify(r.failed ?? r.why));
  assert.equal(r.given.Sheet.default.props['aria-label'], 'New shelf');
  assert.ok(!('rows' in r.given.Sheet.default.props), 'the slip is not said to be given');
  assert.deepEqual(r.given.Sheet.default.left, ['children']);
});

test('the places a component\'s content goes are marked with what its story gives it, and nothing round it in a story changes it', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-places-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Dense.jsx', "import { createContext } from 'react';\nexport const Dense = createContext('');\n");
  put('Rack.jsx', "import { useContext } from 'react';\nimport { Dense } from './Dense.jsx';\nexport function Rack({ name, children }) { return children ? <section className={'bc-rack' + useContext(Dense)}>{name && <b>{name}</b>}{children}</section> : null; }\n");
  put('Rack.stories.jsx', "import { Rack } from './Rack.jsx';\nimport { Dense } from './Dense.jsx';\nexport default { component: Rack };\nexport const Default = () => <Dense.Provider value=\" bc-rack--dense\"><Rack name=\"Novels\"><i>Atlas</i></Rack></Dense.Provider>;\n");
  put('Choice.jsx', 'export function Choice({ text, children }) { const say = text || children; return say ? <button className="bc-choice">{say}</button> : null; }');
  put('Choice.stories.jsx', "import { Choice } from './Choice.jsx';\nexport default { component: Choice };\nexport const Default = () => <Choice text=\"First\" />;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Rack', 'Choice'], { locate: locate(dir), chromePath: CHROME, max: 4, playground: { max: 0 } });
  const places = (n) => r.aside?.[n]?.find((c) => c.label === SLOT_CASE)?.markup;
  assert.equal(r.markup?.Rack, '<section class="bc-rack"><b>Novels</b><i>Atlas</i></section>', JSON.stringify(r.failed ?? r.why));
  assert.equal(places('Rack'), '<section class="bc-rack"><b>Novels</b><span data-dse-slot="default"></span></section>');
  assert.equal(places('Choice'), '<button class="bc-choice">First</button>', 'one whose text wins over what is put in it has no place for it');
});

test('a dialog sent to the page is read as it draws, never as the button that opens it, and an icon it takes is given', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-layers-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Letter.jsx', "import { createPortal } from 'react-dom';\nexport function Letter({ open, children }) { return open ? createPortal(<aside className=\"bc-letter\"><p>Dear reader</p>{children}</aside>, document.body) : null; }\n");
  put('Parcel.jsx', "import { createPortal } from 'react-dom';\nimport { useState } from 'react';\nexport function Parcel({ open, children }) { return open ? createPortal(<aside className=\"bc-parcel\">{children}</aside>, document.body) : null; }\n");
  put('Parcel.stories.jsx', "import { useState } from 'react';\nimport { Parcel } from './Parcel.jsx';\nexport default { component: Parcel };\nexport const Default = () => { const [open] = useState(true); return <><button>Open</button><Parcel open={open}><i>Atlas</i></Parcel></>; };\n");
  put('Stamp.jsx', 'export function Stamp({ renderIcon: Icon }) { return <span className="bc-stamp"><Icon /></span>; }');
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Letter', 'Parcel', 'Stamp'], { locate: locate(dir), chromePath: CHROME, max: 4, playground: { max: 0 } });
  assert.deepEqual(r.failed, [], r.why);
  assert.match(r.markup.Letter, /^<aside class="bc-letter"><p>Dear reader<\/p>/, 'opened, with no story');
  assert.equal(r.markup.Parcel, '<aside class="bc-parcel"><i>Atlas</i></aside>');
  assert.match(r.markup.Stamp, /^<span class="bc-stamp"><svg/);
  assert.deepEqual(r.given.Stamp.default.left, ['renderIcon'], 'and said to be given');
});

test('a list that opens is drawn open though each takes the focus, and one whose options nobody gave has its story\'s', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-lists-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Picker.tsx', `import { useEffect, useRef, useState } from 'react';
interface PickerProps { items: string[]; open?: boolean }
export function Picker({ items, open = false }: PickerProps) {
  const [up, setUp] = useState(open), at = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (up) at.current?.focus(); }, []);
  return <div className="bc-picker"><button ref={at} aria-expanded={up} onBlur={() => setUp(false)}>Pick</button>{up && items && <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>}</div>;
}
`);
  put('Picker.stories.jsx', "import { Picker } from './Picker.tsx';\nexport default { component: Picker };\nexport const Default = (args) => <Picker items={['Atlas', 'Tide']} {...args} />;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Picker'], { locate: (n) => join(dir, 'src', 'components', `${n}.tsx`), chromePath: CHROME, max: 6, cases: { Picker: ['a', 'b'].map((label) => ({ label, props: { open: true } })) } });
  for (const label of ['a', 'b']) assert.match(r.cases.Picker.find((c) => c.label === label)?.markup ?? '', /<li>Atlas<\/li>/, JSON.stringify(r.failed ?? r.why));
});

test('a case that leaves its words out is drawn without them, never with the words of a story', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-silent-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Cell.jsx', 'export function Cell({ children }) { return <div className="bc-cell">{children}</div>; }');
  put('Cell.stories.jsx', "import { Cell } from './Cell.jsx';\nexport default { component: Cell };\nexport const Default = () => <Cell>Atlas</Cell>;\n");
  put('Cell.figma.ts', "// url=https://www.figma.com/design/AbC/Kit?node-id=1-2\n// component=Cell\nimport figma from 'figma';\nconst text = figma.selectedInstance.getBoolean('Show text', { true: figma.selectedInstance.getString('Cell text') });\nexport default { example: figma.code`<Cell>${figma.helpers.react.renderChildren(text)}</Cell>` };\n");
  const propsSnap = { Cell: { nodeId: '1:2', properties: { 'Show text': { type: 'BOOLEAN', defaultValue: true }, 'Cell text': { type: 'TEXT', defaultValue: 'Content' } } } };
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Cell'], { locate: locate(dir), chromePath: CHROME, propsSnap, max: 4 });
  assert.deepEqual(r.failed, [], r.why);
  assert.deepEqual(r.cases.Cell.map((c) => [c.label, c.markup]).slice(0, 2), [['default', '<div class="bc-cell">Content</div>'], ['Show text=false', '<div class="bc-cell"></div>']]);
});

test('a code that leaves its content to the product is drawn with what the example puts there for the very same choices', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-holed-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Span.jsx', 'export function Span({ kind = "one", children }) { return <fieldset className={"bc-span--" + kind}>{children}</fieldset>; }');
  put('Day.jsx', 'export function Day(props) { return <input {...props} />; }');
  put('Span.stories.jsx', "import { Span } from './Span.jsx';\nimport { Day } from './Day.jsx';\nexport default { component: Span, args: { dayformat: 'd/m' } };\nexport const Default = ({ dayformat, ...args }) => <Span {...args}><Day name=\"from\" dayformat={dayformat} />{args.kind === 'both' ? <Day name=\"to\" /> : null}</Span>;\n");
  const holed = (label, props) => ({ label, props, holes: ['children'], bare: true });
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Span'], { locate: locate(dir), chromePath: CHROME, cases: { Span: [holed('as it opens', {}), holed('kind both', { kind: 'both' })] }, onlyCases: true });
  const got = Object.fromEntries((r.cases?.Span ?? []).map((c) => [c.label, c.markup]));
  assert.deepEqual(got, { 'as it opens': '<fieldset class="bc-span--one"><input name="from"></fieldset>', 'kind both': '<fieldset class="bc-span--both"><input name="from"><input name="to"></fieldset>' }, JSON.stringify(r.failed ?? r.why));
});

test('a dialog its story opens by its own hand is drawn closed too, by the component itself', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-closes-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Sheet.jsx', '/** @param {{ open?: boolean, children?: any }} props */\nexport function Sheet({ open = false, children }) { return <div className="bc-sheet" aria-hidden={!open}>{children}</div>; }');
  put('Sheet.stories.jsx', "import { useState } from 'react';\nimport { Sheet } from './Sheet.jsx';\nexport default { component: Sheet };\nexport const Default = (args) => { const [open] = useState(true); return <Sheet {...args} open={open}><b>Atlas</b></Sheet>; };\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Sheet'], { locate: locate(dir), chromePath: CHROME, max: 6, playground: { max: 0 } });
  const of = (l) => r.cases.Sheet.find((c) => c.label === l)?.markup;
  assert.match(r.markup.Sheet, /aria-hidden="false"/, JSON.stringify(r.failed ?? r.why));
  assert.equal(of('open=false'), '<div class="bc-sheet" aria-hidden="true"><b>Atlas</b></div>');
});

test('a choice its story writes on the tag by its own hand still draws each of its options', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-wrote-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Tone.jsx', "/** @param {{ tone?: 'day' | 'night', children?: any }} props */\nexport function Tone({ tone, children }) { return <div className={'bc-tone--' + tone}>{children}</div>; }");
  put('Tone.stories.jsx', "import { Tone } from './Tone.jsx';\nexport default { component: Tone };\nexport const Default = () => <><Tone tone=\"night\"><p>Atlas</p></Tone><Tone tone=\"day\"><p>Other</p></Tone></>;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Tone'], { locate: locate(dir), chromePath: CHROME, max: 6, playground: { max: 0 } });
  const got = Object.fromEntries((r.cases?.Tone ?? []).map((c) => [c.label, c.markup]));
  assert.deepEqual(got, { default: '<div class="bc-tone--night"><p>Atlas</p></div>', 'tone=day': '<div class="bc-tone--day"><p>Atlas</p></div>', 'tone=night': '<div class="bc-tone--night"><p>Atlas</p></div>' }, JSON.stringify(r.failed ?? r.why));
  assert.equal(r.given.Tone['tone=day'].props.tone, 'day');
});

test('a component its own story shows by its parts alone is drawn from a story that uses it', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-absent-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  for (const n of ['Grid', 'Lone']) put(`${n}.jsx`, `export function ${n}({ rows, children }) { return <section className="bc-${n.toLowerCase()}">{children(rows.map((r) => r.name))}</section>; }`);
  put('Grid.stories.jsx', "import { Grid } from './Grid.jsx';\nexport default { component: Grid };\nexport const Default = () => <p>Parts</p>;\nexport const Sorted = () => <Grid rows={[{ name: 'Atlas' }]}>{(l) => <b>{l.join()}</b>}</Grid>;\n");
  put('Lone.stories.jsx', "import { Lone } from './Lone.jsx';\nexport default { component: Lone };\nexport const Default = () => <p>Parts</p>;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Grid', 'Lone'], { locate: locate(dir), chromePath: CHROME });
  assert.equal(r.markup?.Grid, '<section class="bc-grid"><b>Atlas</b></section>', JSON.stringify(r.failed ?? r.why));
  assert.equal(r.markup?.Lone, '<p>Parts</p>', 'where no story draws it, its own is kept');
});

test('a button that holds nothing is drawn with what its story puts in it, though a tooltip names it', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-blank-'), put = (n, t) => writeFileSync(join(dir, 'src', 'components', n), t);
  put('Knob.jsx', 'export function Knob({ size = "m", ...rest }) { return <span><button aria-labelledby="t" className={"bc-knob bc-" + size} {...rest} /><span id="t" role="tooltip" aria-hidden="true" style={{ visibility: "hidden" }}>Turn</span></span>; }'); put('Knob.stories.jsx', "import { Knob } from './Knob.jsx';\nexport default { component: Knob };\nexport const Default = () => <div><Knob><svg width=\"16\" height=\"16\" /></Knob></div>;\n");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Knob'], { locate: locate(dir), chromePath: CHROME, max: 4 });
  assert.match(r.markup?.Knob ?? '', /<button[^>]*bc-knob bc-m[^>]*><svg/, JSON.stringify(r.failed ?? r.why));
});

test('one that asks whether it is in view is told so wherever the page draws it', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-view-');
  writeFileSync(join(dir, 'src', 'components', 'Crown.jsx'), "import { useEffect, useRef, useState } from 'react';\nexport function Crown() { const at = useRef(null), [seen, set] = useState('unknown'); useEffect(() => { const o = new IntersectionObserver(([e]) => set(e.isIntersecting ? 'seen' : 'gone'), { rootMargin: '-20000px 0px 0px 0px' }); o.observe(at.current); return () => o.disconnect(); }, []); return <h2 ref={at}>{seen}</h2>; }");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Crown'], { locate: locate(dir), chromePath: CHROME });
  assert.equal(r.markup?.Crown, '<h2>seen</h2>', JSON.stringify(r.failed ?? r.why));
});

test('a component that measures its own place keeps none of the page it is drawn on', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-place-'), at = (f, t) => writeFileSync(join(dir, 'src', 'components', f), t);
  at('Mast.jsx', "import React from 'react';\nexport function Mast({ wide = false }) { const at = React.useRef(null); React.useLayoutEffect(() => { at.current.style.setProperty('--mast-top', at.current.getBoundingClientRect().top + 'px'); }); return <div ref={at} className={wide ? 'mast wide' : 'mast'} style={{ height: 1400, '--mast-own-top': '40px' }}>Mast</div>; }");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Mast'], { locate: locate(dir), chromePath: CHROME, onlyCases: true, cases: { Mast: [{ label: 'default', props: {} }, { label: 'wide', props: { wide: true } }] } });
  const wide = r.cases?.Mast?.find((c) => /mast wide/.test(c.markup))?.markup ?? JSON.stringify(r.failed ?? r.why);
  for (const c of r.cases['Mast'] ?? []) assert.ok(Math.abs(parseFloat(/--mast-top:\s*(-?[\d.]+)px/.exec(c.markup)?.[1])) < 60, c.markup.slice(0, 300));   // the first, near the top of the page, too
  assert.match(wide, /--mast-own-top:\s*40px/);
});

test('an object a component hands on to its element is never written in the drawing as [object Object]', { skip: READY, timeout: budget(300000) }, async () => {
  const dir = beacon('react-object-'), at = (f, t) => writeFileSync(join(dir, 'src', 'components', f), t);
  at('Shelf.jsx', "export function Shelf({ tone = 'calm', ...rest }) { return <div className={'shelf ' + tone} {...rest}><i baselook={{ gap: 1 }}>Shelf</i></div>; }");
  const r = await renderedReact(dir, { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } }, ['Shelf'], { locate: locate(dir), chromePath: CHROME, onlyCases: true, cases: { Shelf: [{ label: 'default', props: {} }, { label: 'handed on', props: { presets: { gap: 1 }, title: 'Kept' } }] } });
  assert.deepEqual(r.cases?.Shelf?.map((c) => c.markup), ['<div class="shelf calm"><i>Shelf</i></div>', '<div class="shelf calm" title="Kept"><i>Shelf</i></div>'], JSON.stringify(r.failed ?? r.why));
});
