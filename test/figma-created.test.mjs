// When each component was made in Figma (figma-created.mjs): the oldest version that holds it, by who saved it, each
// looked up once; and an older read that named nobody, named when one person alone saved the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCreated, undated, peopleBetween, savedBetween, nameReads } from '../lib/figma-created.mjs';

const day = (n) => `2026-03-${String(n).padStart(2, '0')}T10:00:00Z`;
// Twenty versions, one a day: chip is there from the first, card from the 6th, tile from the 15th, saved by Figma itself.
const VERSIONS = Array.from({ length: 20 }, (_, i) => ({ id: String(i + 1), created_at: day(i + 1), user: { handle: i + 1 === 15 ? 'Figma' : i < 10 ? 'Design' : 'QA' } }));
const SINCE = { '1:1': 1, '1:2': 6, '1:3': 15 };
function figma(calls, { fail = Infinity } = {}) {
  return async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/versions')) return { ok: true, status: 200, json: async () => ({ versions: [...VERSIONS].reverse(), pagination: {} }) };
    calls.push(u.searchParams.get('version'));
    if (calls.length > fail) return { ok: false, status: 429, json: async () => ({}) };
    const v = Number(u.searchParams.get('version'));
    return { ok: true, status: 200, json: async () => ({ nodes: Object.fromEntries(u.searchParams.get('ids').split(',').map((id) => [id, v >= SINCE[id] ? { document: { id } } : null])) }) };
  };
}
const IDS = { chip: '1:1', card: '1:2', tile: '1:3' };

test('each component is dated by the oldest version that holds it, and by who saved it', async () => {
  const calls = [], r = await readCreated('key', 'token', IDS, { fetchImpl: figma(calls) });
  assert.deepEqual(r.components, { chip: { id: '1:1', before: day(1) }, card: { id: '1:2', at: day(6), by: 'Design' }, tile: { id: '1:3', at: day(15) } });
  assert.equal(new Set(calls).size, calls.length, 'a version is read once, for every component');
  assert.deepEqual(r.saves, [{ from: day(1), to: day(10), by: 'Design' }, { from: day(11), to: day(20), by: 'QA' }]);
});

test('what is known is never looked up again, a new id is, and no token reads nothing', async () => {
  const kept = await readCreated('key', 'token', IDS, { fetchImpl: figma([]) }), calls = [];
  assert.deepEqual((await readCreated('key', 'token', IDS, { kept, fetchImpl: figma(calls) })).components, kept.components);
  assert.deepEqual(calls, []);
  const again = await readCreated('key', 'token', { ...IDS, chip: '1:3' }, { kept, fetchImpl: figma(calls) });
  assert.equal(again.components.chip.at, day(15));
  assert.equal(await readCreated('key', null, IDS), null);
  assert.deepEqual(undated({ ...IDS, tag: '1:9' }, kept), ['tag']);
  assert.deepEqual((await readCreated('key', 'token', { tag: '1:9' }, { fetchImpl: figma([]) })).components, { tag: { id: '1:9', gone: true } });
});

test('stopped half way, what was found stays and nothing is guessed', async () => {
  const r = await readCreated('key', 'token', IDS, { fetchImpl: figma([], { fail: 4 }) });
  assert.ok(Object.keys(r.components).length < 3);
  for (const [n, m] of Object.entries(r.components)) assert.equal(m.at ?? m.before, { chip: day(1), card: day(6), tile: day(15) }[n]);
});

test('an older read names who changed it only when one person alone saved the file', () => {
  const saves = [{ from: day(1), to: day(10), by: 'Design' }, { from: day(11), to: day(20), by: 'QA' }];
  assert.deepEqual(peopleBetween(saves, day(3), day(8)), ['Design']);
  const row = (n, extra) => ({ date: day(n), changed: ['property Size added'], ...extra });
  const r = nameReads({ card: [row(18), row(12), row(8), row(4)], tile: [row(8, { editors: ['Brand'] })] }, { since: day(1), saves });
  assert.deepEqual(r.card.map((x) => x.editors), [['QA'], [], ['Design'], undefined]);
  assert.deepEqual(r.card[1].editorsMaybe, ['Design', 'QA']);
  assert.deepEqual(r.tile[0].editors, ['Brand']);
  // Where the record does not reach, somebody else may have saved: nobody is named.
  assert.deepEqual(savedBetween({ since: day(5), saves }, day(4), day(8)), []);
  assert.deepEqual(savedBetween({ since: day(1), saves, _updated: day(12) }, day(12), day(18)), []);
});

test('a run stops at its limit, and the next ones find the rest', async () => {
  let kept = null, runs = 0;
  while (undated(IDS, kept).length && runs < 9) {
    const calls = []; kept = await readCreated('key', 'token', IDS, { kept, budget: 5, fetchImpl: figma(calls) }); runs++;
    assert.ok(calls.length <= 5);
  }
  assert.deepEqual([undated(IDS, kept), kept.components.card.at, kept.components.tile.at], [[], day(6), day(15)]);
});
