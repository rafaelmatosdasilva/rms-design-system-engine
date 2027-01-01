// What an agent is told while it writes a page in a React system: every rule here came from a page made only from the
// engine's words, where a word was wrong. Invented system, one folder per component.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tempDir } from './helpers.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { pageSystem, pageContext, checkPage, pageCache, fromCache, pageConventions } from '../lib/page-check.mjs';
import { requestFocus, aboutBuilding } from '../lib/prototype-context.mjs';
import { contentGuidance, ruleOf, copyFindings } from '../lib/content-guidance.mjs';
import { extractRequired, textComponentApi } from '../lib/component-source.mjs';
import { nestingFindings } from '../lib/edit-check.mjs';
import { INTERACT_EXPRESSION } from '../lib/prototype-render.mjs';
import { STRESS_EXPRESSION } from '../lib/page-render.mjs';

function system() {
  const root = tempDir('acme-written-');
  const put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  put('package.json', JSON.stringify({ name: '@acme/ds', version: '1.0.0', dependencies: { react: '19' } }));
  put('src/components/Shelf/Shelf.tsx', `import React from 'react';
import { ShelfHead } from './ShelfHead';
export interface ShelfItemProps { rank: number }
export interface ShelfProps { label: string; open?: boolean; children: React.ReactNode }
export function Shelf({ label, open, children }: ShelfProps) { return <section aria-label={label}>{children}</section>; }
Shelf.Head = ShelfHead;
`);
  put('src/components/Shelf/ShelfHead.tsx', `import React from 'react';
export interface ShelfHeadProps { title?: string }
export function ShelfHead({ title }: ShelfHeadProps) { return <h2>{title}</h2>; }
`);
  put('src/components/Shelf/index.ts', `export { Shelf } from './Shelf';\nexport { ShelfHead } from './ShelfHead';\n`);
  put('src/components/Note/Note.tsx', `import React from 'react';
export interface InlineNoteProps { title: string; kind?: 'info' | 'error' }
export function InlineNote({ title, kind = 'info' }: InlineNoteProps) { return <p className={kind}>{title}</p>; }
export interface ToastNoteProps { title: string; seconds?: number }
export function ToastNote({ title, seconds }: ToastNoteProps) { return <p>{title}{seconds}</p>; }
export interface NoteIconProps { size?: number }
export function NoteIcon({ size }: NoteIconProps) { return <i>{size}</i>; }
`);
  put('src/components/Note/index.ts', `export { InlineNote, ToastNote } from './Note';\n`);
  put('src/views/Home.tsx', `import React from 'react';
import { Shelf as ShelfV2 } from '../components/Shelf';
export default function Home() { return <ShelfV2 label="A">x</ShelfV2>; }
`);
  return root;
}
const find = (page, tag) => Object.values(page.components).find((c) => c.tag === tag || c.name === tag);
const errors = (page, imports, jsx) => checkPage('prototypes/T.jsx', `${imports}\nexport default function T() { return (<main>${jsx}</main>) }`, page, {}).findings.filter((f) => f.level === 'error').map((f) => f.message);

test('what a group hands each of its options is not asked of them again, and is when the group was not given it', async () => {
  const root = system(), put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  put('src/components/Pick/Pick.tsx', `import React, { Children, cloneElement } from 'react';
export interface PickProps { name?: string; children: React.ReactNode }
export function Pick({ name, children }: PickProps) { return <fieldset>{Children.map(children, (c) => cloneElement(c, { name: name }))}</fieldset>; }
`);
  put('src/components/PickOne/PickOne.tsx', `import React from 'react';
export interface PickOneProps { name: string; label: string }
export function PickOne({ name, label }: PickOneProps) { return <label><input type="radio" name={name} />{label}</label>; }
`);
  const page = await pageSystem(root, {}), imp = "import { Pick } from '../src/components/Pick/Pick';\nimport { PickOne } from '../src/components/PickOne/PickOne'";
  assert.deepEqual(errors(page, imp, '<Pick name="how"><PickOne label="By post" /></Pick>'), []);
  assert.match(errors(page, imp, '<Pick><PickOne label="By post" /></Pick>').join(), /PickOne needs "name"/);
  assert.match(errors(page, imp, '<PickOne label="By post" />').join(), /PickOne needs "name"/);
});

test('components that share a file each have a card, and only those their folder hands on', async () => {
  const page = await pageSystem(system(), {});
  assert.deepEqual(Object.keys(find(page, 'InlineNote').props).sort(), ['kind', 'title']);
  assert.deepEqual(Object.keys(find(page, 'ToastNote').props).sort(), ['seconds', 'title'], 'none is given the props of the other');
  assert.equal(find(page, 'NoteIcon'), undefined);
  const imp = "import { InlineNote } from '../src/components/Note'";
  assert.deepEqual(errors(page, imp, '<InlineNote title="A" kind="error" />'), []);
  assert.match(errors(page, imp, '<InlineNote title="A" seconds={2} />').join(), /InlineNote has no prop "seconds"/);
  // The edit hook reads what the last run kept.
  const kept = fromCache(JSON.parse(JSON.stringify(pageCache(page, {})))).page;
  assert.match(errors(kept, imp, '<InlineNote title="A" seconds={2} />').join(), /has no prop "seconds"/);
});

test('a part written on its component is the part, and one its file does not hang there is not', async () => {
  const page = await pageSystem(system(), {}), imp = "import { Shelf } from '../src/components/Shelf'";
  assert.deepEqual(errors(page, imp, '<Shelf label="A"><Shelf.Head title="B" /></Shelf>'), []);
  assert.match(errors(page, imp, '<Shelf label="A"><Shelf.Foot /></Shelf>').join(), /<Shelf\.Foot> is not a component/);
});

test('what is written inside a component is its children, asked for only when nothing is', async () => {
  const page = await pageSystem(system(), {}), imp = "import { Shelf } from '../src/components/Shelf'";
  assert.match(errors(page, imp, '<Shelf label="A" />').join(), /needs "children"/);
  assert.deepEqual(errors(page, imp, '<Shelf label="A">text</Shelf>'), []);
});

test('a card\'s import leads there from the prototypes, by the component\'s own name, and no short path is promised that nothing declares', async () => {
  const page = await pageSystem(system(), {});
  assert.match(page.importSeen[find(page, 'Shelf').name], /^import \{ Shelf \} from '\.\.\/src\/components\/Shelf'/);
  const said = pageConventions(page, { cmd: 'x' }).join('\n');
  assert.doesNotMatch(said, /imports go through @/);
  assert.match(said, /written from the page itself/);
});

test('a prop is required by the component\'s own type, never by what another type in its file or a list\'s item asks', () => {
  const text = `export interface ShelfRowProps { rank: number }
export interface ShelfBaseProps { size: string }
export interface ShelfProps extends ShelfBaseProps { label: string; kinds?: string[] }
Shelf.propTypes = { kinds: PropTypes.arrayOf(PropTypes.string.isRequired), label: PropTypes.string.isRequired };`;
  const r = extractRequired(text, { of: 'Shelf' });
  assert.equal(r.get('label'), true); assert.equal(r.get('size'), true);
  assert.equal(r.get('kinds'), false); assert.equal(r.has('rank'), false);
  assert.equal(extractRequired(text).get('rank'), true, 'with no name to go by, the file is read whole');
});

test('a component a helper draws from an element holds what is put inside it, and one drawn as a field does not', () => {
  const made = (type) => textComponentApi('ShelfRow.tsx', `import wrap from '../wrap';\nexport type ShelfRowProps = HTMLAttributes<HTMLElement>;\nconst ShelfRow = wrap({\n  name: 'ShelfRow',\n  type: '${type}',\n});\nexport default ShelfRow;`).slots.default;
  assert.equal(made('thead'), true);
  assert.equal(made('input'), false);
  assert.equal(textComponentApi('Row.tsx', 'export const Row = ({ a, ...rest }) => <div className={a} {...rest} />;').slots.default, true);
});

test('a component that draws what is put inside it may hold more than the parts it is made of', () => {
  const components = { Shelf: { props: {}, children: ['Tile'] }, Tile: { props: {} }, Chip: { props: {} } };
  const at = '<Shelf><Chip /></Shelf>';
  assert.equal(nestingFindings(at, components).length, 1);
  assert.equal(nestingFindings(at, components, null, () => ({ slots: { default: false } })).length, 1);
  assert.equal(nestingFindings(at, components, null, (n) => (n === 'Shelf' ? { slots: { default: true } } : null)).length, 0);
  assert.equal(nestingFindings(at, { ...components, Shelf: { ...components.Shelf, neverCombineWith: ['Chip'] } }, null, () => ({ slots: { default: true } })).length, 1, 'what the team rules out stays ruled out');
});

test('a case is a rule only where it is asked for, and where pages ask for both the one most ask for is held', () => {
  assert.deepEqual(ruleOf('Use sentence-case capitalization for all text.'), { kind: 'case', case: 'sentence' });
  assert.deepEqual(ruleOf('Headings are written in title case.'), { kind: 'case', case: 'title' });
  for (const l of ['Title case is hard to keep across a large team', 'Do not use title case.', 'Never use sentence case.']) assert.notEqual(ruleOf(l)?.kind, 'case', l);
  const page = (name, ...rules) => ({ name, kind: 'writing', rules: rules.map((text) => ({ text })) });
  const both = contentGuidance({ entities: [page('Writing style', 'Use sentence case for labels.', 'Use sentence case in tables.', 'Use title case for product names.')] });
  assert.deepEqual([...new Set(both.rules.map((r) => r.case))], ['sentence']);
  assert.equal(copyFindings([{ text: 'Cloud shelves', component: 'Heading', role: 'text' }], both.rules).length, 0);
  assert.equal(contentGuidance({ entities: [page('Writing style', 'Use sentence case for labels.', 'Use title case for names.')] }).rules.length, 0, 'even: neither is held');
});

test('a component\'s page is found by its title however the code writes the name, and a shared folder\'s page is each one\'s', async () => {
  const page = await pageSystem(system(), {});
  const e = (name) => ({ name, layer: 'components', kind: 'component', aliases: [], purpose: [`${name} is for this.`], whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections: [], files: [] });
  page.intentLayer = { entities: [e('Shelf head'), e('Note')], _source: {} };
  const ctx = await pageContext(page.ROOT, {}, page);
  for (const t of ['ShelfHead', 'InlineNote', 'ToastNote']) assert.ok(ctx.components[find(page, t).name].intentLayer, t);
  assert.ok(!ctx.components[find(page, 'Shelf').name].intentLayer);
});

test('a request is answered with what a screen shows, never with how the system is built, and an empty list is an empty state', () => {
  const rule = (title, text, file = null) => ({ title, text, file });
  const ctx = { components: {}, productScreens: [], rules: [
    rule('Step 5 · Put it on the cloud (system)', 'Deploy the servers list to the cloud.', 'https://docs.acme.test/developing/tutorial/step-5.md'),
    rule('Cloud setup (system)', 'List the servers:\n```bash\nacme cloud servers\n```'),
    rule('Empty states (patterns)', 'Say what the page will hold and offer the first action.'),
    ...['One', 'Two', 'Three'].map((n) => rule(`Search · ${n} (patterns)`, 'Search a list of servers.')),
  ] };
  assert.deepEqual(ctx.rules.map(aboutBuilding), [true, true, false, false, false, false]);
  const titles = requestFocus(ctx, 'a page that lists our cloud servers with a search, and what people see when there are no servers yet').sections.map((s) => s.title);
  assert.ok(titles.some((t) => t.startsWith('Empty states')), titles.join());
  assert.equal(titles.filter((t) => t.startsWith('Search')).length, 2);
  assert.ok(!titles.some((t) => /cloud/i.test(t)));
  assert.ok(!requestFocus(ctx, 'a page with a search').sections.some((s) => s.title.startsWith('Empty')));
});

test('words kept for a screen reader are never cut, and a column sorted by its own button is clicked there', () => {
  assert.match(STRESS_EXPRESSION('prototype', false, true), /unseen\(el\)/);
  assert.match(INTERACT_EXPRESSION('#x'), /th, \[role=columnheader\]/);
});

test('the quick check of a prototype reads its code, and sends whoever wrote it on to the drawn one', () => {
  const root = system(), CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'audit.mjs');
  writeFileSync(join(root, 'ds-config.json'), '{}'); mkdirSync(join(root, 'prototypes'), { recursive: true });
  writeFileSync(join(root, 'prototypes', 'T.jsx'), "import { Shelf } from '../src/components/Shelf';\nexport default function T() { return (<main><Shelf label=\"A\">b</Shelf></main>); }\n");
  const said = execFileSync(process.execPath, [CLI, '--check-ui', 'prototypes/T.jsx'], { cwd: root, encoding: 'utf8' });
  assert.match(said, /Nothing was drawn\./); assert.match(said, /--prototype prototypes\/T\.jsx/);
  assert.doesNotMatch(said, /Run nothing more/);
});

test('a part the page makes for itself is told how to be read, not to be imported; called as a function it is read', async () => {
  const root = system(), sys = await pageSystem(root, {});
  const said = (page) => checkPage('prototypes/Orders.jsx', page, sys, {}).findings.filter((f) => f.level === 'error').map((f) => f.message).join('\n');
  const page = (def, use) => `import { Shelf } from '../src/components/Shelf';\n${def}\nexport default function Orders() { return (<main><h1>Orders</h1>${use}</main>); }`;
  const made = said(page('const Group = ({ title, children }) => (<div><h2>{title}</h2>{children}</div>);', '<Group title="Late"><Shelf label="Late">A</Shelf></Group>'));
  assert.match(made, /<Group> is a part this page makes for itself/); assert.doesNotMatch(made, /import the system's component/);
  assert.match(said(page('', '<Group title="Late">A</Group>')), /import the system's component/);
  assert.doesNotMatch(said(page('const group = (title, inside) => (<div><h2>{title}</h2>{inside}</div>);', '{group("Late", <Shelf label="Late">A</Shelf>)}')), /Group|group/);
});
