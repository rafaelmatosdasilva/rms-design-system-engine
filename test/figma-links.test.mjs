// A guideline page's links to Figma, followed to the node they name (figma-links.mjs): each node asked of Figma, one
// call per file, and the answer kept for the layer's check (intent-truth.mjs). Figma's answers are stood in for here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figmaLinksIn, pageFigmaLinks, askFigma, figmaLinkFinding, readAnswers, writeAnswers } from '../lib/figma-links.mjs';
import { figmaLinkFindings, pageTexts } from '../lib/intent-truth.mjs';
import { tempDir } from './helpers.mjs';

// Figma as it answers /v1/files/:key/nodes: the nodes it has, null for one it has not, 404 for a file it has not.
const figma = ({ have = {}, gone = [], denied = [], down = [] } = {}) => {
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push({ url, token: init?.headers?.['X-Figma-Token'] });
    const key = /files\/([^/]+)\/nodes/.exec(url)[1];
    if (down.includes(key)) throw new Error('unreachable');
    if (gone.includes(key)) return { ok: false, status: 404, json: async () => ({}) };
    if (denied.includes(key)) return { ok: false, status: 403, json: async () => ({}) };
    const ids = decodeURIComponent(new URL(url).searchParams.get('ids')).split(',');
    return { ok: true, status: 200, headers: new Map(), json: async () => ({ nodes: Object.fromEntries(ids.map((i) => [i, (have[key] ?? []).includes(i) ? { document: {} } : null])) }) };
  };
  return { fetchImpl, asked };
};

test('a Figma link is read as the node it names, by either way of writing it, and a branch link by its branch', () => {
  assert.deepEqual(figmaLinksIn('[a](https://www.figma.com/design/AcmeKit1/Acme?node-id=12-34&t=x) https://figma.com/file/AcmeKit1/x?node-id=5%3A6, https://www.figma.com/design/AcmeKit1/branch/Branch7/x?node-id=7-8').map((l) => [l.key, l.nodeId]),
    [['AcmeKit1', '12:34'], ['AcmeKit1', '5:6'], ['Branch7', '7:8']]);
  assert.deepEqual(figmaLinksIn('the whole file https://www.figma.com/design/AcmeKit1/Acme'), [], 'a link to a whole file names no node to follow');
});

test('each file is asked once, for only the nodes linked, and gone is only what Figma says is gone', async () => {
  const links = [{ key: 'AcmeKit1', nodeId: '12:34' }, { key: 'AcmeKit1', nodeId: '5:6' }, { key: 'OldKit2', nodeId: '1:2' }, { key: 'TheirKit3', nodeId: '3:4' }, { key: 'FarKit4', nodeId: '9:9' }];
  const f = figma({ have: { AcmeKit1: ['12:34'] }, gone: ['OldKit2'], denied: ['TheirKit3'], down: ['FarKit4'] });
  const a = await askFigma(links, { token: 'figd_test', fetchImpl: f.fetchImpl, now: '2026-12-01T00:00:00Z' });
  assert.equal(f.asked.filter((x) => x.url.includes('/AcmeKit1/')).length, 1, 'one call for a file, both nodes in it');
  assert.ok(f.asked.every((x) => x.token === 'figd_test'));
  assert.deepEqual(a.files.AcmeKit1, { status: 'read', nodes: { '12:34': true, '5:6': false } });
  assert.equal(a.files.OldKit2.status, 'gone');
  assert.equal(a.files.TheirKit3.status, 'no access');
  assert.equal(a.files.FarKit4.status, 'unreachable');
  const said = (l) => figmaLinkFinding({ ...l, url: 'u' }, a);
  assert.match(said(links[1]).truth, /The node 5:6 is no longer in the Figma file/);
  assert.equal(said(links[0]), null);
  assert.match(said(links[2]).truth, /Figma has no file OldKit2 any more/);
  assert.equal(said(links[3]), null, 'no access is not knowing, never a finding');
  assert.equal(said(links[4]), null, 'unreachable is not knowing either');
  const calls = f.asked.length;
  assert.deepEqual(await askFigma(links, { fetchImpl: f.fetchImpl, now: 'x' }), { checkedAt: 'x', files: {} }, 'no token: nothing answered');
  assert.equal(f.asked.length, calls, 'and nothing asked');
});

test('the answers are kept, and the layer\'s check says a link to a node gone, on any page, with where it is', async () => {
  const ROOT = tempDir('figma-links-');
  const f = figma({ have: { AcmeKit1: ['12:34'] } });
  const page = { kind: 'component', name: 'tileOne', file: 'components/tile-one.dsds.json',
    whenToUse: ['As in [the design](https://www.figma.com/design/AcmeKit1/Acme?node-id=12-34).'],
    sections: [{ title: 'Looks', text: 'The [old look](https://www.figma.com/design/AcmeKit1/Acme?node-id=5-6).' }] };
  const links = pageFigmaLinks([page], pageTexts);
  assert.equal(links.length, 2);
  writeAnswers(ROOT, await askFigma(links, { token: 't', fetchImpl: f.fetchImpl, now: 'x' }));
  const found = figmaLinkFindings(page, readAnswers(ROOT));
  assert.deepEqual(found.map((x) => [x.kind, x.where]), [['link', 'Looks']]);
  assert.deepEqual(figmaLinkFindings(page, null), [], 'never asked: nothing said');
});
