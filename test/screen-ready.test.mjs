// One screen in Figma, read before an agent builds from it (lib/screen-ready.mjs): whether it can be built from, the
// smaller frames to read instead when it is too large, and what its picture leaves out. An invented system (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { readyTarget, screenReadyScript, readySnapshot, readyFindings, readyVerdict, readyLines, leftOut, projectContracts, contractOf, answerLimit, fitOf, tokensOf } from '../lib/screen-ready.mjs';
import { hygieneOf } from '../lib/figma-hygiene.mjs';
import { withoutProse } from '../lib/figma-capture.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const LINK = 'https://www.figma.com/design/AcmeKit1/Shop?node-id=1-1&t=x';
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
let next = 100;
const node = (type, name, extra = {}, children = []) => {
  const n = { type, name, id: extra.id ?? `9:${next++}`, visible: true, width: 360, height: 640, boundVariables: {}, detachedInfo: null, ...extra };
  if (type !== 'TEXT') n.children = children;
  for (const k of children) k.parent = n;
  return n;
};
const AUTO = { layoutMode: 'VERTICAL' };
const styled = { textStyleId: 'S:1', textAutoResize: 'HEIGHT' };
const use = (main, id, extra = {}, children = []) => node('INSTANCE', main, { getMainComponentAsync: async () => ({ id: `${id}0`, name: 'Size=M', parent: { type: 'COMPONENT_SET', id, name: main } }), ...extra }, children);
const run = (root, { fit, contracts, beside = [] } = {}) => {
  const page = node('PAGE', 'Page', { id: '0:1', loadAsync: async () => {} }, [root, ...beside]);
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  const figma = { root: { name: 'Shop' }, getNodeByIdAsync: async (id) => all(page).find((x) => x.id === id) ?? null };
  return new AsyncFunction('figma', screenReadyScript(root.id, { fit, contracts }))(figma);
};
const solid = (v) => ({ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, ...(v ? { boundVariables: { color: { type: 'VARIABLE_ALIAS', id: v } } } : {}) });
const kinds = (s, o) => readyFindings(s, o).map((f) => f.kind);

const messy = () => node('FRAME', 'Orders', { id: '1:1', ...AUTO, fills: [solid('v1')] }, [
  node('FRAME', 'Frame 12', AUTO, [node('TEXT', 'Title', { characters: 'Your orders', ...styled })]),
  node('FRAME', 'Header', { layoutMode: 'NONE' }, [node('TEXT', 'A', { characters: 'A', ...styled }), node('TEXT', 'B', { characters: 'B', ...styled })]),
  node('FRAME', 'Card', { ...AUTO, detachedInfo: { type: 'local', componentId: '5:5' }, fills: [solid()] }, [node('FRAME', 'New', { ...AUTO, layoutPositioning: 'ABSOLUTE' }, [node('TEXT', 'New', { characters: 'New', ...styled })])]),
  node('FRAME', 'Logo', { layoutMode: 'NONE' }, [node('VECTOR', 'Vector 1'), node('VECTOR', 'Vector 2')]),
]);
const clean = () => node('FRAME', 'Orders', { id: '1:1', ...AUTO, fills: [solid('v1')] }, [node('TEXT', 'Title', { characters: 'Your orders', ...styled })]);

test('a link to one frame is read, and every other link says what to give instead', () => {
  assert.deepEqual(readyTarget(LINK), { fileKey: 'AcmeKit1', nodeId: '1:1' });
  assert.equal(readyTarget('https://www.figma.com/design/Main/branch/Side/Shop?node-id=4%3A5').fileKey, 'Side');
  assert.match(readyTarget('https://www.figma.com/design/AcmeFile/Shop').error, /whole file/);
  assert.match(readyTarget('https://www.figma.com/community/file/123/x').error, /community/);
  assert.match(readyTarget('the orders screen').error, /Give the link/);
  assert.match(readyTarget(undefined).error, /Give the link/);
});

test('the script carries the library\'s own hygiene reading, switches no page and writes nothing', () => {
  const s = screenReadyScript('1-1', { contracts: { Chip: { figmaNodeId: '7:1' } } });
  assert.ok(s.includes(withoutProse(hygieneOf.toString())), 'one reading, never a second copy');
  assert.match(s, /const ID = "1:1"/);
  assert.match(s, /new Set\(\["chip","7:1"\]\)/);
  assert.doesNotMatch(s, /setCurrentPage|\.remove\(|appendChild|setBoundVariable|createFrame/);
  assert.ok(s.length < 50000);
});

test('what an agent would guess is named: a self-named layer, a detached copy, a loose value, parts placed by hand', async () => {
  const s = await run(messy());
  assert.deepEqual(kinds(s), ['detached-copy', 'self-named-layer', 'loose-value', 'placed-by-hand']);
  assert.deepEqual([s.count.own, s.count.hand, s.count.over], [1, 1, 1], 'a logo is a drawing, not parts placed by hand');
  const said = readyLines(s).join('\n');
  assert.match(said, /"Frame 12"/); assert.match(said, /"Card"/); assert.match(said, /fill #000000/); assert.match(said, /"Header"/);
  assert.equal(readyVerdict(s, readyFindings(s)).level, 'first');
});

test('a screen in order is a plain yes', async () => {
  const s = await run(clean());
  assert.deepEqual(kinds(s), []);
  assert.match(readyLines(s)[0], /Can "Orders" be built from\? Yes:/);
});

test('most values loose is a no, with the share said', async () => {
  const s = await run(node('FRAME', 'Orders', { id: '1:1', ...AUTO, fills: [solid()] }, [node('TEXT', 'T', { characters: 'x', fontSize: 14, textAutoResize: 'HEIGHT' })]));
  const v = readyVerdict(s, readyFindings(s));
  assert.equal(v.level, 'no'); assert.match(v.text, /only 0%/);
});

test('a frame larger than one answer gives the smaller frames that each fit, with their links', async () => {
  const col = (name, id, n) => node('FRAME', name, { id, ...AUTO }, Array.from({ length: n }, (_, i) => node('TEXT', `t${i}`, { characters: 'x', ...styled })));
  const s = await run(node('FRAME', 'Board', { id: '1:1', ...AUTO }, [col('Left', '2:1', 5), node('FRAME', 'Right', { id: '2:2', ...AUTO }, [col('Top', '2:3', 8), col('Bottom', '2:4', 8)]), node('TEXT', 'Loose', { characters: 'x', ...styled })]), { fit: 10 });
  const limit = Math.ceil((10 * 350) / 3);
  assert.deepEqual(s.parts.map((p) => [p.name, p.layers]), [['Left', 6], ['Top', 9], ['Bottom', 9]]);
  assert.equal(s.between, 1);
  assert.deepEqual(kinds(s, { limit }), ['too-large']);
  const said = readyLines(s, { fileKey: 'K', limit }).join('\n');
  assert.match(said, /Not as one frame/); assert.match(said, /design\/K\?node-id=2-3/); assert.match(said, /1 loose layer sits/);
  // The estimate agrees with what was measured: 186 layers arrived whole, 251 were cut.
  assert.ok(tokensOf(186) < 25000 && tokensOf(251) > 25000 && fitOf(25000) > 186 && fitOf(25000) < 251);
  assert.equal(answerLimit({ MAX_MCP_OUTPUT_TOKENS: '50000' }), 50000);
  assert.equal(answerLimit({}), 25000);
});

test('a section or a page is no screen: its frames are listed, and no question is made up', async () => {
  const s = await run(node('SECTION', 'Flows', { id: '1:1' }, [node('FRAME', 'Step one', { id: '3:1', ...AUTO }, [])]));
  const said = readyLines(s, { fileKey: 'K' }).join('\n');
  assert.match(said, /No: that is not one screen/); assert.match(said, /"Step one"/);
  assert.doesNotMatch(said, /designer/);
});

const CONTRACTS = {
  Chip: { figmaNodeId: '7:1', props: [], states: [{ name: 'State=Rest', selector: '.chip' }, { name: 'State=Hover', selector: '.chip:hover' }, { name: 'State=Disabled', selector: '.chip[disabled]' }], accessibility: { role: { value: 'button' }, keyboard: { value: ['Enter', 'Space'] } } },
  Stepper: { figmaNodeId: '7:2', props: [], states: [], accessibility: { role: { value: 'spinbutton' } } },
  Row: { props: [], states: [{ name: 'State=Hover', selector: '.row:hover' }], accessibility: {}, intent: { owedStates: ['Error', 'hover'] } },
  Panel: { props: [], states: [], accessibility: {} },
};
test('what the picture leaves out comes from the contract, or is a question, never a guess', async () => {
  const root = node('FRAME', 'Orders', { id: '1:1', ...AUTO }, [
    use('Chip', '7:1', { componentProperties: { State: { type: 'VARIANT', value: 'Disabled' } } }), use('Stepper', '7:2'), use('Panel', '7:9'),
    node('FRAME', 'Results', AUTO, [use('Row', '8:1'), use('Row', '8:1'), use('Row', '8:1')]),
    node('FRAME', 'Filters', AUTO, [use('Chip', '7:1'), use('Chip', '7:1'), use('Chip', '7:1')]),
    use('Ticker', '8:8', {}, [use('Stepper', '7:2')]),
    node('TEXT', 'Name', { characters: 'Acme', textStyleId: 'S:1', textAutoResize: 'NONE' }),
    node('FRAME', 'Open', { ...AUTO, reactions: [{}] }, [node('TEXT', 'Open', { characters: 'Open', ...styled })]),
  ]);
  const s = await run(root, { contracts: CONTRACTS, beside: [node('FRAME', 'Orders, empty', { id: '1:2' }), node('FRAME', 'Settings', { id: '1:3' })] });
  assert.equal(s.uses.find((u) => u.name === 'Stepper').n, 2, 'a component with no contract is opened for those inside it that have one');
  const { lines, asks, unread } = leftOut(s, { contracts: CONTRACTS });
  const l = lines.map((x) => x.text).join('\n'), a = asks.map((x) => x.text).join('\n'), u = unread.join('\n');
  assert.match(l, /Chip: also build hover \(\.chip:hover\), which/, 'disabled is drawn, so it is not said');
  assert.match(l, /Chip: from the keyboard, Enter, Space\./);
  assert.match(l, /Stepper: as a spinbutton, ArrowUp/);
  assert.match(l, /see the frame "Orders, empty" \(1:2\)/);
  assert.match(a, /Row: its page names a state, "Error", that its contract does not have/);
  assert.match(a, /Row: which keys work it/);
  assert.match(a, /"Results" repeats Row 3 times.*it is loading and when it could not load\?/);
  assert.doesNotMatch(a, /Filters/, 'chips side by side are controls, not data');
  assert.match(a, /1 text does not say what happens to longer words \("Acme"\)/);
  assert.match(a, /"Open" does something when pressed/);
  assert.match(u, /Ticker: no contract/); assert.match(u, /Panel: its contract says neither a role nor keys/);
  assert.doesNotMatch(readyLines(s, { contracts: CONTRACTS }).join('\n'), /;/);
  assert.equal(contractOf({ id: '99:1', name: 'chip' }, CONTRACTS)[0], 'Chip', 'a library\'s copy has an id of its own: by name');
});

test('the answer is read as saved, and something else is refused', async () => {
  const s = await run(clean());
  assert.equal(readySnapshot(JSON.stringify({ result: JSON.stringify(s) })).id, '1:1');
  assert.throws(() => readySnapshot('{"screens":[]}'), /not the answer/);
  assert.match(readyLines({ missing: '1:1', file: 'Other' })[0], /not in the Figma file that answered \("Other"\)/);
});

test('--screen-ready writes the script and the next step, then reads the answer, with or without a set up project', async () => {
  const dir = tempDir('screen-ready-');
  const go = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--screen-ready', ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, DESIGN_SYSTEM_ENGINE_FIGMA_ROUTE: 'mcp', MAX_MCP_OUTPUT_TOKENS: '' } });
  const first = go(LINK);
  assert.match(first.stdout, /NEXT: run it unchanged with the Figma MCP's use_figma on the file the link names \(fileKey AcmeKit1/);
  assert.ok(existsSync(join(dir, '.design-system-engine-out', 'figma-capture', 'screen-ready-capture.js')));
  writeFileSync(join(dir, 'a.json'), JSON.stringify(await run(messy())));
  const then = go(LINK, 'a.json');
  assert.equal(then.status, 0, then.stderr);
  assert.match(then.stdout, /Yes, once these are settled/);
  const other = go(LINK.replace('1-1', '4-4'), 'a.json');
  assert.equal(other.status, 2); assert.match(other.stdout, /another screen/);
  mkdirSync(join(dir, 'contracts'));
  writeFileSync(join(dir, 'contracts', 'Chip.contract.json'), JSON.stringify(CONTRACTS.Chip));
  assert.deepEqual(Object.keys(projectContracts(dir)), ['Chip']);
  go(LINK);
  assert.match(readFileSync(join(dir, '.design-system-engine-out', 'figma-capture', 'screen-ready-capture.js'), 'utf8'), /"chip","7:1"/);
});
