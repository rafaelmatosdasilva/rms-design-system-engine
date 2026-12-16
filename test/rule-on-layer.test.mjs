// rule-on-layer.mjs - an approved rule is drafted on the intent layer and sent with the person's own access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruleOnLayer } from '../lib/rule-on-layer.mjs';
import { tempDir } from './helpers.mjs';

// A layer whose access answers as asked: 'commit' (may write the branch), 'merge-request' (the branch is protected),
// or null (may only read it).
function layer(access) {
  const sent = [];
  const il = { syncSources: async () => [], readIntentLayer: () => ({ _source: { sha: 'abc', ref: 'main' } }), codeFilesOf: () => ({}) };
  const ch = {
    SYSTEM_PAGE: 'the System page',
    layerAccess: () => ({}),
    layerFiles: async () => new Map(),
    draftLinesPlan: (snap, subject, section, lines) => subject === 'acmeTile'
      ? { files: new Map([['specs/acme-tile.md', '…']]), page: 'acmeTile', file: 'specs/acme-tile.md', lines: lines.map((l) => `**Draft:** ${l}`) }
      : subject === 'the System page' ? { files: new Map([['system.md', '…']]), page: 'the System page', file: 'system.md', lines } : { error: 'no page' },
    writeLocal: (ROOT) => `${ROOT}/.design-system-engine-out/intent-changes`,
    mayWrite: async (ROOT, cfg, want) => access === 'commit' ? { ok: true } : access === 'merge-request' ? (want === 'commit' ? { ok: false, mergeRequest: true, why: 'main is protected' } : { ok: true }) : { ok: false, why: 'this person may only read the layer' },
    commitToBranch: async (a, x) => { sent.push(['commit', x]); return { sha: 'c0ffee' }; },
    openMergeRequest: async (a, x) => { sent.push(['merge-request', x]); return { url: 'https://gitlab.acme.test/mr/1', branch: x.branch }; },
  };
  return { sent, deps: { il, ch, writeAccess: async () => ({ mode: access }) } };
}
const cfg = { intentLayer: { gitlab: 'https://gitlab.acme.test/design/intent' } };
const said = () => { const lines = []; return { lines, log: (l) => lines.push(l) }; };

test('an approved rule is committed on the layer where the person may write its branch', async () => {
  const l = layer('commit'), o = said();
  const r = await ruleOnLayer(tempDir('rule-'), cfg, { text: 'Every component has a description.', component: 'acmeTile', what: 'construction rule description', slug: 'construction', argv: [], log: o.log, deps: l.deps });
  assert.equal(r.sent, 'commit');
  assert.equal(l.sent[0][0], 'commit');
  assert.match(l.sent[0][1].message, /a rule from construction rule description on acmeTile/);
});

test('a protected branch: a merge request instead; no access: the draft stays here and says why', async () => {
  const mr = layer('merge-request');
  const r = await ruleOnLayer(tempDir('rule-'), cfg, { text: 'A slot property is named in camelCase.', what: 'construction rule slot-property-case', slug: 'construction', argv: [], log: () => {}, deps: mr.deps });
  assert.equal(r.sent, 'merge-request');
  assert.equal(r.plan.page, 'the System page', 'a rule of no one component goes on the System page');
  assert.match(mr.sent[0][1].branch, /^design-system-engine\/construction-/);
  const none = layer(null), o = said();
  const r2 = await ruleOnLayer(tempDir('rule-'), cfg, { text: 'x', what: 'construction rule x', slug: 'construction', argv: [], log: o.log, deps: none.deps });
  assert.equal(r2.sent, undefined);
  assert.equal(none.sent.length, 0);
  assert.ok(o.lines.some((x) => /may only read the layer/.test(x)));
});

test('a lesson sends only the way the person named, and a run that sends nothing sends nothing', async () => {
  const l = layer('commit');
  assert.equal((await ruleOnLayer(tempDir('rule-'), cfg, { text: 'x', what: 'lesson L1', slug: 'lesson', only: [], argv: [], log: () => {}, deps: l.deps })).sent, undefined);
  assert.equal((await ruleOnLayer(tempDir('rule-'), cfg, { text: 'x', what: 'construction rule x', slug: 'construction', argv: ['--no-publish'], log: () => {}, deps: l.deps })).sent, undefined);
  assert.equal(l.sent.length, 0);
  assert.deepEqual(await ruleOnLayer(tempDir('rule-'), {}, { text: 'x', what: 'lesson L1', slug: 'lesson', argv: [], log: () => {}, deps: l.deps }), { none: true }, 'no intent layer here');
});
