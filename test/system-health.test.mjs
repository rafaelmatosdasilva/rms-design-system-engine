import { test } from 'node:test';
import assert from 'node:assert/strict';
import { health, healthLines, healthMarkdown, healthSince, healthRecord, QUESTIONS, LAYERS } from '../lib/system-health.mjs';
import { compareVersions } from '../lib/releases.mjs';
import { route } from '../lib/route.mjs';

const at = (rows, id) => rows.find((r) => r.id === id);

test('sixteen questions, each under one of the engine\'s four layers, with the command that answers it and what only the team can tell', () => {
  assert.equal(QUESTIONS.length, 16);
  assert.deepEqual(LAYERS.map((l) => l.name), ['Facts', 'Contracts', 'Intent', 'Evaluation']);
  for (const q of QUESTIONS) {
    assert.ok(LAYERS.some((l) => l.id === q.layer), q.id);
    assert.match(q.run, /rms-design-system-engine|eval-run/, q.id);
    assert.ok(q.team, q.id);
    assert.match(q.question, /\?$/, q.id);
  }
});

test('with nothing read, every question is unanswered and says what it could not see, never a guess', () => {
  const rows = health({});
  assert.equal(rows.length, 16);
  for (const r of rows) { assert.equal(r.rating, null, r.id); assert.ok(r.unseen.length, r.id); }
});

test('each question is answered from its own evidence', () => {
  const rows = health({
    ages: { 'src/figma-vars.snapshot.json': 48, 'src/figma-structure.snapshot.json': 20, lastRun: 2 },
    common: { sides: ['figma', 'code'], rows: [{ id: 'button', figma: ['button'], code: ['Button'] }, { id: 'link', figma: [], code: [] }, { id: 'tabs', figma: [], code: [], kept: 'no product has tabs' }] },
    gates: [{ check: 'A', verdict: 'passes' }, { check: 'B', verdict: 'passes' }, { check: 'C', verdict: 'not checked' }],
    a11y: { blockers: 0, warnings: 1, target: 'WCAG 2.2 AA', browsers: { chrome: true, firefox: false } },
    names: { figma: ['Button', 'Chip'], code: ['button', 'chip'], documented: ['Button'] },
    census: { errors: 9, warnings: 2, files: 3, byKind: { colour: 7, spacing: 2 } },
    tests: { components: 4, tested: 1, shown: 4 },
    differences: { total: 0, kept: 2, notChecked: [] }, components: 4,
    explained: { components: 4, purpose: 4, use: 1, missing: [] },
    governance: { rules: { major: { file: 'CONTRIBUTING.md' } }, gaps: { checked: { releases: 5 }, breaking: [{ tag: 'v3.0.0' }], unconventional: null } },
    products: [{ name: 'shop', uses: '2.1.0' }, { name: 'admin', uses: '3.0.0' }, { name: 'docs', uses: null }], latest: '3.0.0', compare: compareVersions, departures: ['shop'],
    machine: { llms: true, contracts: 4, intentLayer: true, guidance: 'partial' },
    agents: { servers: [{ file: '.mcp.json', name: 'ds', state: 'there', path: 'mcp.mjs' }], rules: ['AGENTS.md'], silent: [], codeConnect: 0 },
    evals: { rate: 60, violations: 3, at: '2026-11-19' }, invented: { components: { Card2: { right: 'Card', times: 2 } }, props: {}, values: {}, events: {} },
  });
  assert.equal(at(rows, 'current').rating, 'good');
  assert.match(at(rows, 'current').evidence[0], /oldest \(src\/figma-vars\.snapshot\.json\) taken 2 days ago/);
  assert.equal(at(rows, 'agree').rating, 'good');
  assert.equal(at(rows, 'names').rating, 'good');
  assert.match(at(rows, 'names').evidence.join(' '), /1 of those also go by that name in the docs/);
  assert.equal(at(rows, 'values').rating, 'poor');
  assert.equal(at(rows, 'rules').rating, 'good');
  assert.deepEqual(at(rows, 'rules').unseen, ['1 check not run']);
  assert.equal(at(rows, 'access').rating, 'mixed');
  assert.deepEqual(at(rows, 'access').unseen, ['firefox, not installed here']);
  assert.equal(at(rows, 'proof').rating, 'poor');
  assert.equal(at(rows, 'whole').rating, 'mixed');
  assert.match(at(rows, 'whole').evidence.join(' '), /1 of 2 parts nearly every product builds with .*left out on purpose/);
  assert.equal(at(rows, 'explained').rating, 'poor');
  assert.equal(at(rows, 'releases').rating, 'mixed');
  assert.equal(at(rows, 'products').rating, 'mixed');
  assert.match(at(rows, 'products').evidence.join(' '), /1 on the latest \(3\.0\.0\), 1 behind, 1 by a major.*1 product builds its own copy/);
  assert.equal(at(rows, 'learn').rating, 'good');
  assert.equal(at(rows, 'built').rating, 'mixed');
  assert.match(at(rows, 'built').evidence.join(' '), /60% .*1 name agents invented/);
});

test('an old capture is poor past the team\'s own ceiling, and current within a week', () => {
  assert.equal(at(health({ ages: { a: 24 * 40 } }), 'current').rating, 'poor');
  assert.equal(at(health({ ages: { a: 24 * 10, limitDays: 14 } }), 'current').rating, 'mixed');
  assert.equal(at(health({ ages: { a: 24 * 10, limitDays: 5 } }), 'current').rating, 'poor');
});

test('releases on paper with no release to hold them to is evidence, not an answer', () => {
  const r = at(health({ governance: { rules: { changelog: { file: 'CHANGELOG.md' } }, gaps: null } }), 'releases');
  assert.equal(r.rating, null);
  assert.deepEqual(r.unseen, ['no release tagged to hold them to']);
});

test('the next report says what got better and worse, and an unanswered side is not a change', () => {
  const readFrom = { components: ['acmeCard'], has: {} };
  const first = health({ a11y: { blockers: 1, warnings: 0, readFrom }, gates: [{ check: 'A', verdict: 'passes' }] });
  const rec = healthRecord(first, '2026-11-01T00:00:00Z');
  const next = health({ a11y: { blockers: 0, warnings: 0, readFrom }, gates: [{ check: 'A', verdict: 'fails' }] });
  const since = healthSince(next, rec);
  assert.deepEqual(since, { better: ['access'], worse: ['rules'], unsure: [], at: '2026-11-01T00:00:00Z' });
  assert.equal(healthSince(next, null), null);
  assert.match(healthLines(next, since)[1], /Since the last report \(2026-11-01\): 1 better, 1 worse/);
});

test('the report groups the questions by layer, names the command for each unanswered one, and writes no semicolon of its own', () => {
  const rows = health({ a11y: { blockers: 1, warnings: 0 } });
  const md = healthMarkdown(rows);
  for (const L of LAYERS) assert.ok(md.includes(`## ${L.name}: ${L.asks}`), L.id);
  for (const qn of QUESTIONS) assert.ok(md.includes(`### ${qn.question}`), qn.id);
  assert.equal((md.match(/Only the team can tell/g) ?? []).length, 16);
  assert.equal((md.match(/To answer it: `/g) ?? []).length, 15);
  assert.doesNotMatch(md, /;/);
  assert.match(healthLines(rows)[0], /1 of 16 questions answered .*1 poor/);
});

test('health requests, and the earlier inspection words, reach --health', () => {
  for (const req of ['how healthy is our design system?', 'run a health check on the system', 'inspect our design system', 'faz uma inspeção do design system', 'como está a saúde do design system?']) {
    assert.deepEqual(route(req).run, ['rms-design-system-engine --health'], req);
  }
});

test('can one colour stand in for another at the same step: from the steps that split and the swaps that would break', async () => {
  const { health } = await import('../lib/system-health.mjs');
  const row = (ev) => health(ev).find((r) => r.id === 'steps');
  assert.equal(row({}).rating, null);
  assert.equal(row({ steps: { steps: 9, split: [], swaps: 0, checked: 4 } }).rating, 'good');
  const bad = row({ steps: { steps: 9, split: [{ step: '600', short: ['yellow'] }, { step: '500', short: ['yellow', 'orange'] }, { step: '400', short: ['yellow'] }], swaps: 2, checked: 4 } });
  assert.equal(bad.rating, 'poor');
  assert.match(bad.evidence[1], /^3 steps split: 600, under 4\.5:1 in yellow · 500, under 4\.5:1 in yellow and orange/);
  assert.match(bad.evidence[2], /2 semantic colours would fall under its ratio/);
});

test('a published package is not marked down for the tests it does not carry, and its built Storybook is read', async () => {
  const { readEvidence } = await import('../lib/system-health.mjs');
  const { makeFixture } = await import('./helpers.mjs');
  const part = (n) => `export class ${n} extends HTMLElement { connectedCallback() { this.innerHTML = '<b>x</b>'; } }\ncustomElements.define('acme-${n.toLowerCase()}', ${n});\n`;
  const base = {
    'package.json': '{"name":"trial","private":true}', 'ds-config.json': '{}',
    'packages/ui/package.json': '{"name":"@acme/ui"}', 'packages/tokens/package.json': '{"name":"@acme/tokens"}',
    ...Object.fromEntries(['Tile', 'Note'].flatMap((n) => [[`packages/ui/${n.toLowerCase()}.js`, part(n)], [`packages/ui/${n.toLowerCase()}.d.ts`, `export declare class ${n} extends HTMLElement {}\n`]])),
    'packages/tokens/tile.test.js': "import { test } from 'node:test'; test('tile colours', () => read('acme-tile'));",
  };
  const read = async (files) => { const ev = await readEvidence(makeFixture(files), {}); return { ev, row: at(health(ev), 'proof') }; };
  const bare = await read(base);
  assert.deepEqual([bare.ev.tests.components, bare.ev.tests.published], [2, true]);
  assert.equal(bare.row.rating, null);
  assert.match(bare.row.unseen.join(' '), /the tests, which a published package does not carry.*the stories, which a published package does not carry/);
  assert.match(bare.row.needs, /own source/);
  const story = { type: 'story', id: 'tile--plain', name: 'Plain', title: 'Parts/Tile' };
  const shown = await read({ ...base, 'storybook-static/iframe.html': '<p></p>', 'storybook-static/index.json': JSON.stringify({ v: 5, entries: { [story.id]: story } }) });
  assert.deepEqual(shown.row.evidence, ['1 of 2 are drawn in a story']);
  // The system's own source, with no declarations beside it: no test there is a fact about the system.
  const source = await read(Object.fromEntries(Object.entries(base).filter(([f]) => !f.endsWith('.d.ts'))));
  assert.equal(source.row.rating, 'poor');
  assert.match(source.row.evidence[0], /^0 of 2 components have a test/);
});

test('a question that waits for something not given says what, and is not counted as one the engine could answer', () => {
  const given = { figma: false, repository: false, products: false, published: true };
  const rows = health({ given, a11y: { blockers: 0, warnings: 0 } });
  assert.match(at(rows, 'agree').needs, /Figma file/);
  assert.match(at(rows, 'rules').needs, /full check, which starts from .*Figma file/);
  assert.match(at(rows, 'releases').needs, /repository/);
  assert.equal(at(rows, 'built').needs, null, 'a command answers it');
  assert.equal(at(rows, 'access').needs, null, 'answered');
  const cannot = rows.filter((r) => r.needs).length;
  assert.match(healthLines(rows)[0], new RegExp(`1 of ${16 - cannot} questions answered .*${cannot} more need something it was not given\\.$`));
  assert.match(healthMarkdown(rows), /- It needs the design system's Figma file/);
  assert.equal(at(health({ given: { figma: true, repository: true, products: true } }), 'agree').needs, null);
});

test('what the accessibility check did not reach is named, never said as the check having stopped', () => {
  const unseen = (a) => at(health({ a11y: { blockers: 1, warnings: 0, partial: true, ...a } }), 'access').unseen;
  assert.deepEqual(unseen({ notRead: ['tile (drew nothing with the properties it was given, in 1 of its 8 cases) (not drawn from its code)'] }), ['1 part of it not checked: tile']);
  assert.deepEqual(unseen({ leftOut: ["axe-core's rules (--no-axe or a11y.axe: false)"] }), ["left out of the run: axe-core's rules"]);
  assert.deepEqual(unseen({}), ['part of it, which the check did not measure']);
});

test('an answer that went up because less was read, or since a report that never said what it read, is not called better', () => {
  const from = (components) => ({ components, has: { components: ['acmeCard', 'acmeMenu'] } });
  const first = health({ a11y: { blockers: 3, warnings: 0, readFrom: from(['acmeCard', 'acmeMenu']) } }), rec = healthRecord(first, '2026-12-28T00:00:00Z');
  const less = health({ a11y: { blockers: 0, warnings: 0, readFrom: from(['acmeCard']) } }), since = healthSince(less, rec);
  assert.deepEqual([since.better, since.unsure], [[], [{ id: 'access', why: 'less was read this time' }]]);
  assert.match(healthLines(less, since).join('\n'), /went up, and cannot be called better: less was read this time\./);
  assert.match(healthMarkdown(less, { since }), /cannot be called better/);
  assert.match(at(less, 'access').evidence.join(' '), /read from 1 component/);
  const same = health({ a11y: { blockers: 0, warnings: 0, readFrom: from(['acmeCard', 'acmeMenu']) } });
  assert.deepEqual(healthSince(same, rec).better, ['access']);
  assert.equal(healthSince(same, { at: rec.at, ratings: rec.ratings }).unsure[0].why, 'the last report did not keep what it was read from');
});
