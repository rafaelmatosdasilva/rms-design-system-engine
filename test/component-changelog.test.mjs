// component-changelog.mjs: each component's code history followed through its own rules, and each read of Figma that
// changed what Figma says of it, from a project's git history.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ruleChanges, changelogs, figmaChangelogs, releaseLog } from '../lib/component-changelog.mjs';
import { tempDir } from './helpers.mjs';

test('ruleChanges: each declaration changed, added or removed, in a few words', () => {
  const patch = ['   .chip {', '-    padding: var(--padding-s); /* old */', '+    padding: var(--padding-m);', '+    gap: 4px;', '-    color: red;', '   }'];
  assert.deepEqual(ruleChanges(patch), ['padding --padding-s → --padding-m', 'gap 4px added', 'color red removed']);
  assert.deepEqual(ruleChanges(['+ a: 1;', '+ b: 2;', '+ c: 3;', '+ d: 4;', '+ e: 5;']), ['a 1 added', 'b 2 added', 'c 3 added', 'd 4 added', 'and 1 more']);
});

const run = (dir, ...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
test('a change inside a rule counts, not only one to the line that names the class; Figma reads say what changed', () => {
  const dir = tempDir('changelog-');
  run(dir, 'init', '-q', '-b', 'main');
  const css = (pad) => `.other { color: red; }\n.chip {\n  padding: ${pad};\n  gap: 4px;\n}\n`;
  const snap = (opts) => JSON.stringify({ chip: { properties: { 'Size#1:0': { type: 'VARIANT', variantOptions: opts, defaultValue: opts[0] } } } }, null, 2);
  const vars = (c) => JSON.stringify({ light: { 'chip/background': c } }, null, 2);
  writeFileSync(join(dir, 'theme.css'), css('8px')); writeFileSync(join(dir, 'props.json'), snap(['S'])); writeFileSync(join(dir, 'vars.json'), vars('#fff'));
  run(dir, 'add', '-A'); run(dir, 'commit', '-qm', 'first');
  // An annotated tag made later than its commit: the release is dated by the tag.
  spawnSync('git', ['tag', '-a', 'v1.0.0', '-m', 'v1.0.0'], { cwd: dir, env: { ...process.env, GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_COMMITTER_DATE: '2030-01-02T10:00:00Z' } });
  writeFileSync(join(dir, 'theme.css'), css('12px')); run(dir, 'commit', '-qam', 'chip padding follows Figma');
  writeFileSync(join(dir, 'props.json'), snap(['S', 'M'])); writeFileSync(join(dir, 'vars.json'), vars('#f7f7f7')); run(dir, 'commit', '-qam', 'Figma read again');
  const code = changelogs(dir, [{ name: 'chip', files: ['theme.css'], ranges: [['theme.css', 2, 5]] }]).chip;
  assert.deepEqual(code.map((r) => [r.subject, r.release, r.changed]), [['chip padding follows Figma', null, ['padding 8px → 12px']], ['first', 'v1.0.0', ['padding 8px added', 'gap 4px added']]]);
  assert.deepEqual(code.map((r) => (r.releasedAt ? new Date(r.releasedAt).toISOString() : null)), [null, '2030-01-02T10:00:00.000Z'], 'the day it was tagged, not its last commit');
  // The release log: every commit, whatever it changed, by release; what is not released yet first.
  assert.deepEqual(releaseLog(dir).map((g) => [g.release, g.commits.map((c) => c.subject)]), [[null, ['Figma read again', 'chip padding follows Figma']], ['v1.0.0', ['first']]]);
  const fig = figmaChangelogs(dir, { props: 'props.json', vars: 'vars.json' }, ['chip']).chip;
  assert.deepEqual(fig.map((r) => r.changed), [['property Size VARIANT · S · S → VARIANT · S, M · S', 'chip/background light #fff → #f7f7f7'], ['read from Figma for the first time']]);
});

test('ticketOf: the ticket a commit was made for, its address, and what the commit says without it', async () => {
  const { ticketOf, ticketLinks } = await import('../lib/component-changelog.mjs');
  assert.deepEqual(ticketOf('#4521 - fixed the chip padding', { changelog: { ticketUrl: 'https://issues.example/t/{id}' } }), { ticket: '#4521', ticketUrl: 'https://issues.example/t/4521', says: 'fixed the chip padding' });
  assert.deepEqual(ticketOf('KIT-88: tile caption wraps', { changelog: { ticket: '[A-Z]+-\\d+' } }), { ticket: 'KIT-88', ticketUrl: null, says: 'tile caption wraps' });
  // Every ticket it names at its start: one commit for several issues, and the review that groups them.
  const many = ticketOf('[#4521 #4522 - REV-0811] Code review', { changelog: { ticket: '#\\d+|REV-\\d+', ticketUrl: 'https://issues.example/t/{id}' } });
  assert.deepEqual([many.ticket, many.says, many.tickets.map((t) => [t.ticket, t.ticketUrl])], ['#4521', 'Code review', [['#4521', 'https://issues.example/t/4521'], ['#4522', 'https://issues.example/t/4522'], ['REV-0811', 'https://issues.example/t/REV-0811']]]);
  assert.equal(ticketOf('#4521 - one issue').tickets, undefined, 'one ticket: no list');
  assert.equal(ticketOf('Tile caption wraps (#12)'), null, 'a pull request at its end is not a ticket');
  assert.equal(ticketOf('Fixed the menu position'), null);
  // No address set: the project's own changelog says how it links a ticket.
  const dir = tempDir('tickets-');
  spawnSync('mkdir', ['-p', join(dir, 'docs')]);
  writeFileSync(join(dir, 'docs', 'CHANGELOG.md'), '## 1.0.0\n* [#77](https://tracker.example/issues/77) - first\n');
  assert.equal(ticketLinks(dir), 'https://tracker.example/issues/{id}');
  assert.equal(ticketOf('#4521 - x', {}, dir).ticketUrl, 'https://tracker.example/issues/4521');
});

test('Figma reads in git are walked once: each commit read is kept, and a later run reads only the new commits', async () => {
  const { FIGMA_GIT_HISTORY } = await import('../lib/component-changelog.mjs');
  const { readFileSync: read } = await import('node:fs');
  const dir = tempDir('figma-walk-');
  run(dir, 'init', '-q', '-b', 'main');
  const snap = (opts) => JSON.stringify({ cardTile: { properties: { 'Size#1:0': { type: 'VARIANT', variantOptions: opts, defaultValue: opts[0] } } } }, null, 2);
  writeFileSync(join(dir, 'props.json'), snap(['S'])); run(dir, 'add', '-A'); run(dir, 'commit', '-qm', 'first read');
  writeFileSync(join(dir, 'props.json'), snap(['S', 'M'])); run(dir, 'commit', '-qam', 'second read');
  const files = { props: 'props.json' };
  const first = figmaChangelogs(dir, files, ['cardTile']).cardTile;
  assert.deepEqual(first.map((r) => r.subject), ['second read', 'first read']);
  const kept = JSON.parse(read(join(dir, FIGMA_GIT_HISTORY), 'utf8'));
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
  assert.ok(kept.at[head] && kept.at[`${head}^`], 'each commit and the one before it kept');
  // What is kept is what the next run uses: no commit read again (a planted digest shows through).
  kept.at[head].cardTile.props.Size = 'VARIANT · S, M, L · S';
  writeFileSync(join(dir, FIGMA_GIT_HISTORY), JSON.stringify(kept));
  assert.match(figmaChangelogs(dir, files, ['cardTile']).cardTile[0].changed[0], /S, M, L/);
  // A new commit: read, the older ones still from what was kept.
  writeFileSync(join(dir, 'props.json'), snap(['S', 'M', 'XL'])); run(dir, 'commit', '-qam', 'third read');
  const third = figmaChangelogs(dir, files, ['cardTile']).cardTile;
  assert.deepEqual(third.map((r) => r.subject), ['third read', 'second read', 'first read']);
  assert.match(third[1].changed[0], /S, M, L/, 'the commit read before is not read again');
  // cache: false reads every commit as it is.
  assert.deepEqual(figmaChangelogs(dir, files, ['cardTile'], { cache: false }).cardTile[1].changed, ['property Size VARIANT · S · S → VARIANT · S, M · S']);
});

test('a link to a file goes through the folder of the repository the project is', async () => {
  const { fileUrlFrom } = await import('../lib/component-changelog.mjs');
  const { mkdirSync } = await import('node:fs');
  const REPO = 'https://github.com/acme/ui', link = (dir) => fileUrlFrom(dir)(REPO, 'main', 'src/Tile.tsx', 3);
  const dir = tempDir('one-folder-');
  run(dir, 'init', '-q', '-b', 'main');
  assert.equal(link(dir), `${REPO}/blob/main/src/Tile.tsx#L3`);
  mkdirSync(join(dir, 'packages', 'tiles'), { recursive: true });
  assert.equal(link(join(dir, 'packages', 'tiles')), `${REPO}/blob/main/packages/tiles/src/Tile.tsx#L3`);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ repository: { url: REPO, directory: 'packages/tiles' } }));
  assert.equal(link(dir), `${REPO}/blob/main/packages/tiles/src/Tile.tsx#L3`);
});

// Activity reads the commits of every framework alike: a component's own file is the same file to git whatever wrote it.
test('a commit that changes a component is its own row in every framework, with who, when and its release', () => {
  const FILES = {
    vue: ['src/AcmeChip.vue', (v) => `<template><span class="acme-chip">${v}</span></template>\n`],
    react: ['src/AcmeChip.jsx', (v) => `export const AcmeChip = () => <span className="acme-chip">${v}</span>;\n`],
    angular: ['src/chip.component.ts', (v) => `@Component({ selector: 'acme-chip', template: '<span>${v}</span>' })\nexport class ChipComponent {}\n`],
    lit: ['src/acme-chip.ts', (v) => `export class AcmeChip extends LitElement { render() { return html\`<span>${v}</span>\`; } }\n`],
    'custom element': ['src/acme-chip.js', (v) => `class AcmeChip extends HTMLElement { connectedCallback() { this.textContent = '${v}'; } }\ncustomElements.define('acme-chip', AcmeChip);\n`],
    sass: ['src/_chip.scss', (v) => `.acme-chip { &__label { content: '${v}'; } }\n`],
  };
  for (const [kind, [file, text]] of Object.entries(FILES)) {
    const dir = tempDir('changelog-kind-');
    run(dir, 'init', '-q', '-b', 'main');
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, file), text('one')); writeFileSync(join(dir, 'src', 'other.txt'), 'x');
    run(dir, 'add', '-A'); run(dir, 'commit', '-qm', 'the chip');
    run(dir, 'tag', 'v1.0.0');
    writeFileSync(join(dir, 'src', 'other.txt'), 'y'); run(dir, 'commit', '-qam', 'something else');
    writeFileSync(join(dir, file), text('two')); run(dir, 'commit', '-qam', 'the chip says two');
    const rows = changelogs(dir, [{ name: 'chip', files: [file] }]).chip;
    assert.deepEqual(rows.map((r) => r.subject), ['the chip says two', 'the chip'], `${kind}: its own commits, and no other`);
    assert.ok(rows.every((r) => r.by && r.date), `${kind}: who and when`);
    assert.equal(rows[1].release, 'v1.0.0', `${kind}: the release it is in`);
    assert.ok(!rows[0].release, `${kind}: a change no release holds yet has none`);
  }
});
