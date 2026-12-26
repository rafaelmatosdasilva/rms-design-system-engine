// The check counts under each part, on the README and the features page, are the ones the code gives
// (check-counts.mjs): counted, never written by hand, shown only for a part people can use today, linked to where its
// checks are listed, and drawn in greys that pass WCAG AA on every background GitHub puts behind them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCounts, countLine, countSvg, GREY, BACKGROUNDS, PARTS, LISTS, A11Y_CHECKS, a11yKinds } from '../lib/check-counts.mjs';
import { contrastRatio } from '../lib/a11y-check.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');
const counts = checkCounts(ENGINE);
const rgb = (h) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });

test('every part counted has checks, and the line says them', () => {
  assert.ok(Object.keys(counts).length >= 4);
  for (const [part, c] of Object.entries(counts)) {
    assert.ok(c.n > 0, part);
    assert.equal(c.line, countLine(c.n));
  }
});

test('the README shows each count under its part, linked to its checks, drawn on the badges branch, saying the count', () => {
  const readme = read('README.md');
  for (const [part, c] of Object.entries(counts)) {
    // The part's own row of the feature tables, never a line elsewhere that links to the part (the control center's, under Features).
    const cell = readme.split('\n').find((l) => l.startsWith('<tr><td><dl>') && l.includes(`features.md#${part}"`));
    assert.ok(cell, part);
    assert.ok(cell.includes(`<a href="${c.docs}"><picture>`), `${part} links to ${c.docs}`);
    // Drawn by the push that changes the count (badges.mjs counts), never copied by hand, so never missing.
    const at = `/rms-design-system-engine/badges/${c.svg}`;
    assert.ok(cell.includes(`${at}-dark.svg"`) && cell.includes(`${at}.svg"`), `${part} draws ${c.svg} from the badges branch`);
    assert.ok(cell.includes(`alt="${c.line}"`), `${part} says ${c.line}`);
  }
  assert.doesNotMatch(readme + read('docs/features.md'), /AI-assisted/, 'a check that leans on a model is said in its part\'s docs, never on the line (the owner\'s, 26 December 2026)');
  const shown = (readme.match(/counts-[a-z-]+\.svg"/g) ?? []).length;
  assert.equal(shown, Object.keys(counts).length * 2, 'no count line for a part this does not count');
});

test('the features page says each count, linked to the same place, and only for a part in use', () => {
  const page = read('docs/features.md');
  for (const [part, c] of Object.entries(counts)) {
    const at = page.split('\n## ').find((s) => s.split('\n')[0].toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-') === part);
    assert.ok(at, part);
    assert.doesNotMatch(at.split('\n')[2], /\*\*Coming soon\*\*/, `${part} is in use`);
    assert.ok(at.includes(`\n[${c.line}](${c.docs.split('/docs/')[1]})\n`), `${part} says ${c.line}`);
  }
  assert.equal((page.match(/^\[\d+ deterministic checks/gm) ?? []).length, Object.keys(counts).length);
});

test('each place a count links to is a heading of its page', () => {
  for (const c of Object.values(counts)) {
    const [file, anchor] = c.docs.split('/docs/')[1].split('#');
    const slugs = read(`docs/${file}`).split('\n').filter((l) => /^#{1,4} /.test(l))
      .map((l) => l.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-'));
    assert.ok(slugs.includes(anchor), `${file}#${anchor}`);
  }
});

test('the greys pass WCAG AA on every background GitHub draws in their theme, and the SVG uses them', () => {
  for (const theme of ['light', 'dark']) {
    for (const bg of BACKGROUNDS[theme]) assert.ok(contrastRatio(rgb(GREY[theme]), rgb(bg)) >= 4.5, `${theme} on ${bg}`);
    const svg = countSvg('1 deterministic checks', GREY[theme]);
    assert.ok(svg.includes(`fill:${GREY[theme]}`) && svg.includes(`stroke="${GREY[theme]}"`));
    // Its title says the line, which is what a screen reader reads of the file alone and what badges.mjs checks.
    assert.ok(svg.includes('<title>1 deterministic checks</title>'));
  }
});

// The owner's rule (30 November 2026): every feature people can use (Ready to use or Early development, Stable or Beta
// on the README) that runs deterministic checks of its own shows how many, counted from the code. One with none of its
// own (it only runs another feature's, or has none) shows no line.
test('every feature people can use that runs checks of its own has its count line', async () => {
  const { FEATURE_CHECKS } = await import('../lib/feature-checks.mjs');
  const page = read('docs/features.md');
  const slug = (h) => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/\s+/g, '-');
  for (const block of page.split('\n## ').slice(1)) {
    const [head, , stage = ''] = block.split('\n');
    const part = slug(head);
    if (!/\*\*(Ready to use|Early development)\*\*/.test(stage)) continue;
    if (!(FEATURE_CHECKS[part]?.length)) continue;
    assert.ok(counts[part], `${head} runs ${FEATURE_CHECKS[part].length} checks of its own and is ${stage.match(/\*\*([^*]+)\*\*/)[1]}: it needs its count line (check-counts.mjs PARTS)`);
  }
});

// The bullets of one docs section (a ### heading, up to the next heading of level 1 to 3), each in its own words: a bold
// title before them, as **A record edited in place.**, is the reader's handle and left out.
function listedAt(where) {
  const [file, anchor] = where.split('#');
  const lines = read(`docs/${file}`).split('\n');
  const at = lines.findIndex((l) => /^### /.test(l) && l.replace(/^### /, '').toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-') === anchor);
  assert.ok(at >= 0, `docs/${file} has a section #${anchor}`);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => /^#{1,3} /.test(l));
  return rest.slice(0, end < 0 ? rest.length : end).filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).replace(/^\*\*[^*]+\*\* /, '').replace(/\.$/, ''));
}

test('every count stands on a list, and the docs its line links to list each check on it, in order', () => {
  for (const [part, p] of Object.entries(PARTS)) {
    if (!p.says) continue;   // Measure Figma-code parity: its gates are a table sync-docs.mjs keeps from audit.mjs
    assert.deepEqual(listedAt(counts[part].docs.split('/docs/')[1]), p.says(ENGINE), `${p.docs} lists ${part}'s checks`);
  }
});

test('every feature with registered checks lists each of them in its docs, Coming soon ones too', async () => {
  const { FEATURE_CHECKS } = await import('../lib/feature-checks.mjs');
  for (const [feature, list] of Object.entries(FEATURE_CHECKS)) {
    const where = LISTS[feature] ?? PARTS[feature]?.docs;
    assert.ok(where, `${feature}: where its checks are listed (check-counts.mjs LISTS)`);
    assert.deepEqual(listedAt(where), list.map(([, , says]) => says), `${where} lists ${feature}'s checks`);
  }
});

test('each kind of accessibility finding is said once in A11Y_CHECKS', () => {
  assert.deepEqual(Object.keys(A11Y_CHECKS).sort(), a11yKinds(ENGINE).sort());
});
