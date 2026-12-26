// The control center's own pages keep one structure on every system (page-structure.mjs): a part gone, empty or out of its
// order is named, one the system has nothing for is not, and the token map never says a token leads nowhere while its
// value is known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { MAP_READS, PAGE_PARTS, STRUCTURE_KINDS, structureExpression, structureLine } from '../lib/page-structure.mjs';
import { aliasRules, knownTokens } from '../lib/token-layers.mjs';
import { tokensFromItems } from '../lib/figma-capture.mjs';
import { allVariables } from '../lib/control-center-data.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const skip = CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available';

test('an alias to a token of a library is there while Figma gives its value, and gone when it gives none', () => {
  const tok = (name, target, value) => ({ name, collection: 'Theme', kind: 'COLOR', values: { Light: value }, aliases: { Light: target } });
  const gone = aliasRules({ tokens: [tok('text/main', 'Raw/Ink/90', '#111111'), tok('text/lost', 'Raw/Ink/80', null), tok('text/named', 'Raw/Ink/70', 'Raw/Ink/70')] }).find((r) => r.id === 'token-alias-gone');
  assert.deepEqual(gone.items.map((i) => [i.where, i.fits]), [['text/main', true], ['text/lost', false], ['text/named', false]]);
});

test('a token of a library is read with the value it holds, though this file lists none of its modes', () => {
  const alias = (id) => ({ type: 'VARIABLE_ALIAS', id });
  const items = [{ k: 'collection', id: 'c1', v: { id: 'c1', name: 'Screen', modes: [{ modeId: 's', name: 'Small' }, { modeId: 'l', name: 'Large' }] } },
    { k: 'var', id: 'v1', v: { id: 'v1', name: 'title/size', resolvedType: 'FLOAT', variableCollectionId: 'c1', valuesByMode: { s: alias('r1'), l: alias('r2') }, scopes: ['ALL_SCOPES'] } },
    { k: 'var', id: 'r1', v: { id: 'r1', name: 'Raw/Small/size', resolvedType: 'FLOAT', variableCollectionId: 'away', valuesByMode: { x: 42 }, remote: true } },
    { k: 'var', id: 'r2', v: { id: 'r2', name: 'Raw/Large/size', resolvedType: 'FLOAT', variableCollectionId: 'away', valuesByMode: { x: alias('r1') }, remote: true } }];
  const { tokens } = tokensFromItems(items);
  assert.deepEqual(tokens, [{ name: 'title/size', collection: 'Screen', kind: 'FLOAT', values: { Small: '42px', Large: '42px' }, aliases: { Small: 'Raw/Small/size', Large: 'Raw/Large/size' } }]);
});

test('a value an earlier read left beside its token is found where that read kept it, and only one with none leads nowhere', () => {
  const tok = (name, collection, kind, target, modes) => ({ name, collection, kind, values: Object.fromEntries(modes.map((m) => [m, null])), aliases: Object.fromEntries(modes.map((m) => [m, target])) });
  const vars = {
    figmaTokens: { collections: [{ name: 'Theme', modes: ['Light', 'Dark'] }, { name: 'Screen', modes: ['Small', 'Large'] }, { name: 'Glow', modes: ['Mode'] }],
      tokens: [tok('text/main', 'Theme', 'COLOR', 'Raw/Ink', ['Light', 'Dark']), tok('title/size', 'Screen', 'FLOAT', 'Raw/size', ['Small', 'Large']), tok('glow/start', 'Glow', 'COLOR', 'Raw/Glow', ['Mode']), tok('glow/torn', 'Glow', 'COLOR', 'Raw/Torn', ['Mode']), tok('text/lost', 'Glow', 'COLOR', 'Raw/Lost', ['Mode'])] },
    color: { light: { 'text/main': '#111111', 'badge/glow': '#aabbcc', 'badge/torn': '#000001' }, dark: { 'text/main': '#eeeeee', 'badge/glow': '#aabbcc', 'badge/torn': '#000002' } },
    aliases: { light: { 'badge/glow': ['glow/start', 'Raw/Glow'], 'badge/torn': ['glow/torn', 'Raw/Torn'] }, dark: { 'badge/glow': ['glow/start', 'Raw/Glow'], 'badge/torn': ['glow/torn', 'Raw/Torn'] } },
    modeVariants: { Screen: { modes: [{ name: 'Small', snapshotKey: 'small' }, { name: 'Large', snapshotKey: 'large' }], vars: { 'title/size': { kind: 'scalar', values: { small: '42px', large: '76px' } } } } },
  };
  const known = knownTokens(vars);
  assert.deepEqual(known.tokens.map((t) => Object.values(t.values)), [['#111111', '#eeeeee'], ['42px', '76px'], ['#aabbcc'], [null], [null]], 'and never guessed between two');
  assert.deepEqual(allVariables(vars).map((t) => t.values), known.tokens.map((t) => Object.values(t.values)), 'the page shows the same');
  assert.deepEqual(aliasRules(known).find((r) => r.id === 'token-alias-gone').items.filter((i) => !i.fits).map((i) => i.where), ['glow/torn', 'text/lost']);
  assert.equal(knownTokens({}), null);
});

test('every page of a system keeps its parts and their order, and a part taken out, emptied or moved is named', { skip, timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-structure-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { wsUrl, kill } = await launchChrome(CHROME, { tmpPrefix: 'cc-structure-' }), { send, close } = await connectCDP(wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url: pathToFileURL(file).href }, sessionId);
    await waitForTrue(send, sessionId, 'document.readyState === "complete" && !!document.querySelector("#rules")', { attempts: 400, intervalMs: 50, tolerateErrors: true });
    const ask = async (expression) => { const a = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!a.exceptionDetails, JSON.stringify(a.exceptionDetails)); return a.result.value; };
    const on = async (page) => { await ask(`location.hash = ${JSON.stringify(page)}`); await waitForTrue(send, sessionId, `(() => { const s = document.getElementById(${JSON.stringify(page)}); return !!s && s.getClientRects().length > 0 && s.getAnimations({ subtree: true }).every((a) => a.playState !== 'running' || !isFinite(a.effect.getComputedTiming().endTime)); })()`, { attempts: 200, intervalMs: 50, tolerateErrors: true }); };
    for (const page of Object.keys(PAGE_PARTS)) {
      await on(page);
      assert.deepEqual((await ask(structureExpression(page))).map(structureLine), [], page);
    }
    await on('tokens');
    assert.deepEqual((await ask(MAP_READS)).map(structureLine), [], 'the token map');
    // Planted: a part gone, one with nothing in it, two the other way round, and a token said to lead nowhere with a value.
    const kinds = new Set(), found = (l) => { l.forEach((f) => { kinds.add(f.kind); assert.doesNotMatch(structureLine(f), /undefined|;/); }); return l.map((f) => [f.kind, f.part ?? f.says]); };
    await on('rules');
    await ask(`(() => { const t = document.querySelector('#rules .cc-health-box'); t.parentNode.append(t); })()`);
    assert.deepEqual(found(await ask(structureExpression('rules'))), [['partorder', 'filters']]);
    await ask(`document.querySelector('#rules .cc-health-box').remove()`);
    assert.deepEqual(found(await ask(structureExpression('rules'))), [['partmissing', 'scores']]);
    await on('documentation');
    await ask(`(() => { const t = document.querySelector('#documentation .cc-health-box'); t.innerHTML = ''; t.style.minHeight = '40px'; })()`);
    assert.deepEqual(found(await ask(structureExpression('documentation'))), [['partempty', 'scores']]);
    await on('tokens');
    const said = MAP_READS.replace("const by = new Map", "{ const g = document.querySelector('#tokens .cc-dep-col--all .cc-dep-node:not(.is-unused) .cc-dep-go'); if (g) g.insertAdjacentHTML('beforeend', '<span class=\"cc-dep-tag is-bad\" title=\"Points at x\">Leads nowhere</span>'); }\n  const by = new Map");
    assert.notEqual(said, MAP_READS);
    assert.deepEqual(found(await ask(said)), [['tokenclaim', 'nowhere']]);
    assert.deepEqual([...kinds].sort(), [...STRUCTURE_KINDS].sort(), 'every kind has its planted fault');
  } finally { close(); kill(); }
});

test('the map draws a token of another Figma file as one, never as a way to nowhere', () => {
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '12-dependencies.js'), 'utf8');
  const from = src.indexOf('    // A token points at another in each of its modes.'), to = src.indexOf('    // A component, with a page or only named by Figma', from);
  const BY = {}, BY_VAR = {}, node = (n) => (BY['t:' + n] = { id: 't:' + n, name: n, reads: {}, readBy: {} });
  const TKS = [{ figma: 'text/main', modes: ['Light', 'Dark'], values: ['#111', '#eee'], aliases: ['Raw/Ink/90', 'Raw/Ink/10'] }, { figma: 'text/quiet', modes: ['Light'], values: ['#111'], aliases: ['Raw/Ink/90'] }, { figma: 'text/lost', modes: ['Light'], values: [null], aliases: ['Raw/Ink/80'] }];
  TKS.forEach((t) => node(t.figma));
  new Function('TKS', 'BY', 'BY_VAR', src.slice(from, to))(TKS, BY, BY_VAR);
  assert.deepEqual([BY['t:text/main'].broken, BY['t:text/quiet'].broken, BY['t:text/lost'].broken], [undefined, undefined, 'Raw/Ink/80']);
  assert.deepEqual(Object.keys(BY['t:Raw/Ink/90'].readBy), ['t:text/main', 't:text/quiet'], 'and what else reads it is seen');
  assert.ok(BY['t:Raw/Ink/90'].outside);
});
