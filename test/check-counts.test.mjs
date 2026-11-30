// The check counts under each part, on the README and the features page, are the ones the code gives
// (check-counts.mjs): counted, never written by hand, shown only for a part people can use today, linked to where its
// checks are listed, and drawn in greys that pass WCAG AA on every background GitHub puts behind them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCounts, countLine, countSvg, GREY, BACKGROUNDS, PARTS } from '../lib/check-counts.mjs';
import { contrastRatio } from '../lib/a11y-check.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');
const counts = checkCounts(ENGINE);
const rgb = (h) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });

test('every part counted has checks, and the line says them', () => {
  assert.ok(Object.keys(counts).length >= 4);
  for (const [part, c] of Object.entries(counts)) {
    assert.ok(c.n > 0, part);
    assert.equal(c.line, countLine(c.n, c.ai));
  }
});

test('the README shows each count under its part, linked to its checks, from a file named with the count', () => {
  const readme = read('README.md');
  for (const [part, c] of Object.entries(counts)) {
    // The part's own row of the feature tables, never a line elsewhere that links to the part (the control center's, under Features).
    const cell = readme.split('\n').find((l) => l.startsWith('| <dl>') && l.includes(`features.md#${part}"`));
    assert.ok(cell, part);
    assert.ok(cell.includes(`<a href="${c.docs}"><picture>`), `${part} links to ${c.docs}`);
    assert.ok(cell.includes(`/${c.svg}-dark.svg"`) && cell.includes(`/${c.svg}.svg"`), `${part} draws ${c.svg}`);
    assert.ok(cell.includes(`alt="${c.line}"`), `${part} says ${c.line}`);
  }
  const shown = (readme.match(/counts-[a-z-]+-\d+(?:-dark)?\.svg"/g) ?? []).length;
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
    const svg = countSvg('1 deterministic checks · 1 AI-assisted, on request', GREY[theme]);
    assert.ok(svg.includes(`fill:${GREY[theme]}`) && svg.includes(`stroke="${GREY[theme]}"`));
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

test('a feature counted from its proved checks lists each of them where its count links, in their own words', async () => {
  const { FEATURE_CHECKS } = await import('../lib/feature-checks.mjs');
  for (const [part, c] of Object.entries(counts)) {
    if (!PARTS[part].listed) continue;
    const [file, anchor] = c.docs.split('/docs/')[1].split('#');
    const text = read(`docs/${file}`);
    const at = text.split('\n').findIndex((l) => /^### /.test(l) && l.replace(/^### /, '').toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-') === anchor);
    assert.ok(at >= 0, `${file}#${anchor}`);
    const rest = text.split('\n').slice(at + 1);
    const end = rest.findIndex((l) => /^#{1,3} /.test(l));
    const listed = rest.slice(0, end < 0 ? rest.length : end).filter((l) => l.startsWith('- ')).map((l) => l.slice(2).replace(/\.$/, ''));
    assert.deepEqual(listed, FEATURE_CHECKS[part].map(([, , says]) => says), `${file}#${anchor} lists ${part}'s checks`);
  }
});
