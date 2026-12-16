// The Figma file's own history (figma-versions.mjs), against a fake of Figma's REST API: who saved the versions since
// the last read, what changed in a component between two versions, and the version that brought in a property.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionsSince, editorsOf, editorsLine, componentDiff, versionDiff, introducedIn, historyCommand, blameCommand, componentAuthors, nodeSignature } from '../lib/figma-versions.mjs';
import { figmaAuthorsOf } from '../lib/component-changelog.mjs';

// Acme's file: eight versions, newest first, two pages of four. A chip gains a Size property at v5 and a Badge layer at
// v7; v3 is named.
const V = Array.from({ length: 8 }, (_, i) => ({ id: `v${8 - i}`, created_at: `2026-11-0${8 - i}T10:00:00Z`, user: { handle: ['Ada', 'Ben', 'Ada', 'Cy', 'Ben', 'Ada', 'Ben', 'Cy'][i] }, label: 8 - i === 3 ? 'Spring cleanup' : '', description: '' }));
const chipAt = (n) => ({ type: 'COMPONENT_SET', name: 'chipTag', description: n >= 6 ? 'A tag.' : '',
  componentPropertyDefinitions: { State: { type: 'VARIANT', variantOptions: ['Default', 'Selected'], defaultValue: 'Default' }, ...(n >= 5 ? { 'Size#12:3': { type: 'VARIANT', variantOptions: ['s', 'm'], defaultValue: 's' } } : {}) },
  children: ['State=Default', 'State=Selected'].map((v) => ({ type: 'COMPONENT', name: v, children: [{ type: 'TEXT', name: 'Label' }, ...(n >= 7 ? [{ type: 'FRAME', name: 'Badge', children: [] }] : [])] })) });
function fakeFigma() {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url);
    let body;
    if (u.pathname.endsWith('/versions')) {
      const page = u.searchParams.get('before') ? 1 : 0;
      body = { versions: V.slice(page * 4, page * 4 + 4), pagination: page ? {} : { next_page: `${u.origin}${u.pathname}?page_size=4&before=v5` } };
    } else if (!u.searchParams.get('ids')) {
      const v = u.searchParams.get('version'), n = v ? Number(v.slice(1)) : 8;
      body = { document: { children: [{ id: '0:1', name: n >= 6 ? 'Components' : 'components' }, ...(n >= 5 ? [{ id: '0:2', name: 'Patterns' }] : [])] } };
    } else {
      const v = u.searchParams.get('version'), n = v ? Number(v.slice(1)) : 8;
      body = { nodes: { '1:2': { document: chipAt(n) } } };
    }
    return { ok: true, status: 200, json: async () => body };
  };
  return { fetchImpl, calls };
}

test('the versions saved since the last read, followed across pages, and who saved them', async () => {
  const { fetchImpl } = fakeFigma();
  const since = await versionsSince('KEY', 'tok', '2026-11-03T10:00:00Z', { fetchImpl, pageSize: 4 });
  assert.deepEqual(since.map((v) => v.id), ['v8', 'v7', 'v6', 'v5', 'v4']);
  assert.equal(since.base.id, 'v3', 'the version they are compared with');
  const eds = editorsOf(since);
  assert.deepEqual(eds.map((e) => [e.by, e.versions]), [['Ada', 2], ['Ben', 2], ['Cy', 1]]);
  assert.match(editorsLine(eds, { since: '2026-11-03T10:00:00Z' }), /^Figma: changed since the last read \(2026-11-03\) by Ada \(2 versions, last 2026-11-08\), Ben/);
  assert.equal(await versionsSince('KEY', null), null, 'no token, nobody named');
});

test('what changed in a component between two versions: its properties, variants, layers and description', () => {
  assert.deepEqual(componentDiff(chipAt(4), chipAt(8)), ['description added', 'property Size added', 'layer State=Default/Badge added', 'layer State=Selected/Badge added']);
  assert.deepEqual(componentDiff(chipAt(8), chipAt(8)), []);
  assert.deepEqual(componentDiff(null, chipAt(8)), ['added to the file']);
});

test('the version that brought in a property or a layer, read at about log2 of the versions', async () => {
  const { fetchImpl } = fakeFigma();
  const vs = await versionsSince('KEY', 'tok', '1970-01-01T00:00:00Z', { fetchImpl, pageSize: 4 });
  const size = await introducedIn('KEY', 'tok', '1:2', { property: 'Size' }, vs, { fetchImpl });
  assert.equal(size.id, 'v5');
  assert.equal(size.by, 'Cy');
  assert.ok(size.read <= 5, `${size.read} versions read of 8`);
  assert.equal((await introducedIn('KEY', 'tok', '1:2', { layer: 'Badge' }, vs, { fetchImpl })).id, 'v7');
  assert.equal((await introducedIn('KEY', 'tok', '1:2', { property: 'State' }, vs, { fetchImpl })).before, true, 'older than every version read');
  assert.equal((await introducedIn('KEY', 'tok', '1:2', { property: 'Tone' }, vs, { fetchImpl })).never, true);
});

test('the commands: the history between two days, with who saved it, and who brought in a property', async () => {
  const { fetchImpl } = fakeFigma();
  const props = { chipTag: { nodeId: '1:2' } };
  const h = await historyCommand({ fileKey: 'KEY', token: 'tok', props, names: ['chipTag'], from: '2026-11-04', fetchImpl });
  assert.deepEqual(h.lines, ['Figma versions since 2026-11-04: 4, saved by Ada (2), Ben (1), Cy (1).', 'Pages: page components renamed Components; page Patterns added', 'chipTag: description added; property Size added; layer State=Default/Badge added; layer State=Selected/Badge added']);
  const b = await blameCommand({ fileKey: 'KEY', token: 'tok', props, name: 'chipTag', property: 'Size', fetchImpl });
  assert.match(b.lines[0], /^chipTag: property Size came in with the version of 2026-11-05 by Cy/);
  assert.match((await historyCommand({ fileKey: 'KEY', token: null, props, names: ['chipTag'] })).error, /needs a token/);
  assert.match((await historyCommand({ fileKey: 'KEY', token: 'tok', props, names: ['nope'] })).error, /Not in the props snapshot/);
});

test('a read that kept who changed the file carries them to its rows on History; one that did not names nobody', async () => {
  const { figmaDigestOf } = await import('../lib/component-changelog.mjs');
  const props = { chipTag: { properties: {} }, _editors: { since: '2026-11-03T10:00:00Z', editors: [{ by: 'Ada', versions: 2, last: '2026-11-08' }] } };
  assert.deepEqual(figmaDigestOf(props, {}, ['chipTag'])._editors.map((e) => e.by), ['Ada']);
  assert.ok(!('_editors' in figmaDigestOf({ chipTag: { properties: {} } }, {}, ['chipTag'])));
});

// ── Who changed one component, not who saved the file (componentAuthors) ──
test('a component is credited to who saved the versions that changed it, never to the file\'s other savers', async () => {
  const { fetchImpl } = fakeFigma();
  // Since v6: Ada saved v8 and Ben v7, but only Ben's v7 changed the chip (its Badge layer).
  const since = await versionsSince('KEY', 'tok', '2026-11-06T10:00:00Z', { fetchImpl, pageSize: 4 });
  assert.deepEqual(editorsOf(since).map((e) => e.by), ['Ada', 'Ben'], 'two people saved the file');
  const r = await componentAuthors('KEY', 'tok', '1:2', since, { fetchImpl });
  assert.deepEqual(r.authors.map((a) => a.by), ['Ben'], 'one of them changed the chip');
  assert.equal(r.exact, true);
});

test('every person whose version changed the component, newest first; a version that changed nothing is nobody\'s', async () => {
  const { fetchImpl } = fakeFigma();
  // Since v3: v7 Ben (Badge), v6 Ada (description), v5 Cy (Size) changed it; v8 Ada and v4 Ben did not.
  const since = await versionsSince('KEY', 'tok', '2026-11-03T10:00:00Z', { fetchImpl, pageSize: 4 });
  const r = await componentAuthors('KEY', 'tok', '1:2', since, { fetchImpl });
  assert.deepEqual(r.authors.map((a) => [a.by, a.at.slice(0, 10)]), [['Ben', '2026-11-07'], ['Ada', '2026-11-06'], ['Cy', '2026-11-05']]);
  assert.equal(r.exact, true);
});

test('versions all saved by one person need no more than the two ends read', async () => {
  const one = [{ id: 'b', at: '2026-11-02', by: 'Ada' }, { id: 'a', at: '2026-11-01', by: 'Ada' }];
  one.base = { id: 'o', at: '2026-10-30', by: 'Ben' };
  let calls = 0;
  const fetchImpl = async (url) => { calls++; const v = new URL(url).searchParams.get('version'); return { ok: true, status: 200, json: async () => ({ nodes: { '1:2': { document: { name: 'chip', description: v === 'o' ? '' : 'new' } } } }) }; };
  const r = await componentAuthors('KEY', 'tok', '1:2', one, { fetchImpl });
  assert.deepEqual([r.authors.map((a) => a.by), r.exact, calls], [['Ada'], true, 2]);
});

test('out of reads, the versions not told apart name everyone who saved them, and say so', async () => {
  const { fetchImpl } = fakeFigma();
  const since = await versionsSince('KEY', 'tok', '2026-11-03T10:00:00Z', { fetchImpl, pageSize: 4 });
  const r = await componentAuthors('KEY', 'tok', '1:2', since, { fetchImpl, budget: 2 });
  assert.deepEqual(r.authors.map((a) => a.by).sort(), ['Ada', 'Ben', 'Cy']);
  assert.equal(r.exact, false);
});

test('a component only moved on the canvas was not changed, and no versions to compare with is no answer', async () => {
  const at = (x) => ({ name: 'chip', absoluteBoundingBox: { x, y: 0, width: 10, height: 10 }, children: [{ name: 'Label', absoluteBoundingBox: { x: x + 1, y: 0 } }] });
  assert.equal(nodeSignature(at(0)), nodeSignature(at(300)));
  const vs = [{ id: 'b', at: '2026-11-02', by: 'Ada' }, { id: 'a', at: '2026-11-01', by: 'Ben' }];
  vs.base = { id: 'o', at: '2026-10-30', by: 'Cy' };
  const fetchImpl = async (url) => { const v = new URL(url).searchParams.get('version'); return { ok: true, status: 200, json: async () => ({ nodes: { '1:2': { document: at(v === 'o' ? 0 : 300) } } }) }; };
  assert.deepEqual((await componentAuthors('KEY', 'tok', '1:2', vs, { fetchImpl })).authors, []);
  assert.equal(await componentAuthors('KEY', 'tok', '1:2', [{ id: 'b', by: 'Ada' }], { fetchImpl }), null, 'no base');
});

test('History names a component\'s own authors only when they are known, and never Figma or the reader', () => {
  const digest = { _editors: [{ by: 'Ada' }, { by: 'Ben' }, { by: 'Figma' }], _authors: { chipTag: { by: ['Ben'], exact: true }, badge: { by: ['Ada', 'Ben'], exact: false } } };
  assert.deepEqual(figmaAuthorsOf(digest, 'chipTag'), { editors: ['Ben'], editorsExact: true });
  assert.deepEqual(figmaAuthorsOf(digest, 'zebraStrip'), { editors: [], editorsExact: false, editorsMaybe: ['Ada', 'Ben'] }, 'not known: nobody named, Figma\'s own saves left out');
  assert.deepEqual(figmaAuthorsOf(digest, 'badge'), { editors: [], editorsExact: false, editorsMaybe: ['Ada', 'Ben'] }, 'versions that could not be told apart name nobody');
  assert.deepEqual(figmaAuthorsOf({ _editors: [{ by: 'Ada' }, { by: 'Figma' }] }, 'zebraStrip'), { editors: ['Ada'], editorsExact: true }, 'one person saved every version');
  assert.deepEqual(figmaAuthorsOf({ _editors: [{ by: 'Figma' }] }, 'zebraStrip'), {}, 'Figma alone is nobody');
  assert.deepEqual(figmaAuthorsOf({}, 'zebraStrip'), {}, 'a read with no token names nobody');
  assert.deepEqual(editorsOf([{ by: 'Ada', at: '1' }, { by: 'Figma', at: '2' }]).map((e) => e.by), ['Ada']);
});

test('a read run by somebody else gives each component on History the people who changed it in Figma', async () => {
  const { tempDir } = await import('./helpers.mjs');
  const { figmaChangelogs } = await import('../lib/component-changelog.mjs');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const dir = tempDir('figma-authors-');
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  const save = (props, message) => { writeFileSync(join(dir, 'props.json'), JSON.stringify(props)); git('add', '-A'); git('-c', 'user.name=Reader', '-c', 'user.email=reader@example.com', 'commit', '-qm', message); };
  const prop = (o) => Object.fromEntries(o.map((k) => [k, { type: 'BOOLEAN', defaultValue: false }]));
  git('init', '-q');
  save({ chipTag: { properties: prop(['Icon']) }, zebraStrip: { properties: prop(['Media']) } }, 'first read');
  save({ chipTag: { properties: prop(['Icon', 'Badge']) }, zebraStrip: { properties: prop(['Media', 'Footer']) },
    _editors: { since: '2026-11-03T10:00:00Z', editors: [{ by: 'Ada' }, { by: 'Ben' }], components: { chipTag: { by: ['Ben'], exact: true }, zebraStrip: { by: ['Ada'], exact: true } } } }, 'second read');
  const logs = figmaChangelogs(dir, { props: 'props.json' }, ['chipTag', 'zebraStrip'], { cache: false });
  assert.deepEqual(logs.chipTag[0].editors, ['Ben']);
  assert.deepEqual(logs.zebraStrip[0].editors, ['Ada']);
  assert.ok(![...logs.chipTag[0].editors, ...logs.zebraStrip[0].editors].includes('Reader'), 'whoever ran the read owns none of it');
});
