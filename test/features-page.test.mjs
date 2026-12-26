// docs/features.md gives each part one stage: Ready to use, Actively improving, Early development or Coming soon. The
// "On this page" tables and the line under each section's heading say the same, and headings carry no stage, so a
// link to a section survives its stage changing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const PAGE = readFileSync(join(ENGINE, 'docs', 'features.md'), 'utf8');
const STAGE = /^(Ready to use|Actively improving|Early development|Coming soon)$/;

const rows = new Map([...PAGE.matchAll(/^\| \[(.+?)\]\(#.+?\) \|.*\| ([^|]+?) \|$/gm)].map((m) => [m[1], m[2]]));
const sections = new Map([...PAGE.matchAll(/^## (.+)\n\n\*\*(.+?)\*\* · \*\*Why it matters:\*\*/gm)].map((m) => [m[1], m[2]]));

test('every part has one stage, the same in the table and in its section', () => {
  assert.ok(rows.size > 0 && sections.size === rows.size, 'each row has its section');
  for (const [name, stage] of rows) {
    assert.match(stage, STAGE, name);
    assert.equal(sections.get(name), stage, name);
  }
});

// The parts are one list, with no groups (the owner's, 26 December 2026): Ready to use, then Actively improving, Early
// development and Coming soon, so the list reads as the status it is. The order of the parts inside one stage is the
// owner's: the order in which they build on each other.
const ORDER = ['Ready to use', 'Actively improving', 'Early development', 'Coming soon'];
const inOrder = (stages) => stages.every((s, i) => i === 0 || ORDER.indexOf(stages[i - 1]) <= ORDER.indexOf(s));
const OVERVIEW = PAGE.slice(PAGE.indexOf('**On this page**'), PAGE.search(/^## /m));

test('parts are one list, by stage, and headings carry no stage', () => {
  assert.doesNotMatch(OVERVIEW, /^#/m, 'no group');
  assert.ok(inOrder([...rows.values()]), [...rows.values()].join(', '));
  assert.deepEqual([...sections.keys()], [...rows.keys()], 'sections follow the table');
  assert.deepEqual([...PAGE.matchAll(/^## .+ · \w+$/gm)].map((m) => m[0]), []);
});

test('no other stage names are left on the page', () => {
  assert.deepEqual(PAGE.match(/\b(Stable|Beta|Experimental|Planned)\b|[●○]/g), null);
});

const read = (f) => readFileSync(join(ENGINE, f), 'utf8');
const parts = [...rows].map(([n]) => n);
const usable = [...rows].filter(([, s]) => s !== 'Coming soon').map(([n]) => n);

// A stage is what the owner promises people, set by hand on the page, not a statement about whether anything is
// written yet: a part may be held at Coming soon while its requests and its technical section already exist, and a
// part may be Ready to use before either is written. So the pages are held to the parts, never to the stages: every
// group and every section names a part of the page, and nothing a reader can use goes undocumented.
test('every What to ask table sits under a part of the page, or under Set up', () => {
  const under = [];
  let part = null;
  for (const line of PAGE.split('\n')) {
    const h = line.match(/^## (.+)$/)?.[1];
    if (h) part = h;
    if (/^### What to ask$/.test(line)) under.push(part);
  }
  assert.ok(under.length > 5, 'the parts carry their requests');
  assert.deepEqual(under.filter((g) => !parts.includes(g)), []);
  assert.ok(/^## Set up$/m.test(PAGE), 'the requests that set the engine up have their section');
});

// Every part links to its technical section, under its own name, on the page it belongs to (the owner's, 26 December
// 2026), so a reader goes from what a part promises to how it works in one step. A page also carries sections that are
// not parts (Install and update, Security and data), so only that direction can be held.
test('every part links to its own technical section', () => {
  const slug = (h) => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
  for (const name of parts) {
    const at = PAGE.indexOf(`\n## ${name}\n`), end = PAGE.indexOf('\n## ', at + 5);
    const link = PAGE.slice(at, end).match(/^\[How it works\]\(([a-z-]+\.md)#([a-z0-9-]+)\)$/m);
    assert.ok(link, `${name}: How it works`);
    const headings = [...read(`docs/${link[1]}`).matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    assert.ok(headings.includes(name), `${name} on docs/${link[1]}`);
    assert.equal(link[2], slug(name), name);
  }
});

// The addresses this page and its technical page had for the parts that became one are linked from outside: published
// control centers, issues. They still land on it.
test('the old addresses of the decisions still land on the part they are in now', () => {
  for (const f of ['features', 'documentation']) assert.match(read(`docs/${f}.md`), /<a id="record-design-decisions"><\/a>.*\n\n## Follow your team's activity\n/, f);
});

// The README's feature list is this page's overview, word for word: the same names, descriptions and stages, in the same
// order, each name linking here. It is the short index of this page, never a second description that drifts from it.
// The README draws it its own way, the owner's: one table with no header and one cell a part, each name a heading with
// its stage above it, a small badge that says the stage in one word (README_STAGE below), above its description. Under
// each description come the line of its check counts (check-counts.mjs) and its badges, none of them part of the
// description (the owner's, 17 November 2026).
const README_STAGE = { Stable: 'Ready to use', Beta: 'Early development', Soon: 'Coming soon' };
const PART = /^<tr><td><dl><dd><h3><img [^>]*alt="([^"]+)" \/><br><a href="[^"]*\/docs\/features\.md#([^"]+)">(.+?)<\/a><\/h3>(.*?)(?=<br>|<p>).*<\/dd><\/dl><\/td><\/tr>$/;

test('the README lists the features exactly as this page does', () => {
  const readme = read('README.md');
  const at = readme.search(/^#{1,2} Features$/m), end = readme.indexOf("\n# ", at + 1), own = readme.slice(at, end < 0 ? undefined : end);
  const page = [...OVERVIEW.matchAll(/^\| \[(.+?)\]\(#(.+?)\) \| (.+?) \| ([^|]+?) \|$/gm)].map((m) => m.slice(1));
  const mine = own.split('\n').filter((l) => l.startsWith('<tr>')).map((l) => {
    const m = l.match(PART);
    assert.ok(m, `a part's row: ${l.slice(0, 80)}`);
    return [m[3], m[2], m[4], README_STAGE[m[1]] ?? m[1]];
  });
  assert.ok(page.length > 0, 'the page has its overview');
  for (const [, , , stage] of page) assert.ok(Object.values(README_STAGE).includes(stage), `the README has a word for ${stage}`);
  assert.deepEqual(mine, page);
  assert.doesNotMatch(own, /^#{2,} |^\| /m, 'one list, with no groups');
});
