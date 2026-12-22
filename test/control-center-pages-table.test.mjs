// The control center's pages in one table (00-start.js): each page's address, its name in the menu, its area and its
// order there, and when it is built. The parts that build a page name it by its address alone, the menu lays its areas
// out from the table, and nothing else lists the pages: a page added, moved or renamed is a change to the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const JS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'templates', 'control-center', 'js');
const read = (f) => readFileSync(join(JS, f), 'utf8');
const start = read('00-start.js');

// The table as the page reads it, run on its own.
const table = () => {
  const src = /\n  var MENU_AREAS = \[[\s\S]*?\n  var MENU_PAGE = \{\};[^\n]*\n/.exec(start)?.[0];
  assert.ok(src, 'the table is in 00-start.js');
  const box = {};
  vm.runInNewContext(src + 'out.AREAS = MENU_AREAS; out.PAGES = MENU_PAGES; out.PAGE = MENU_PAGE;', { out: box });
  return JSON.parse(JSON.stringify(box));   // out of the sandbox's realm, so its arrays compare as arrays
};

test('every page is in the table once, in an area the menu has, with its name and when it is built', () => {
  const { AREAS, PAGES } = table();
  const areas = AREAS.map((a) => a[0]);
  assert.equal(new Set(PAGES.map((p) => p.id)).size, PAGES.length, 'no page twice');
  for (const p of PAGES) {
    assert.ok(areas.includes(p.area), `${p.id}: its area is one the menu has`);
    assert.ok(p.label && p.when, `${p.id}: a name and when it is built`);
  }
  // In each area the pages come in the table's order, the areas in the menu's.
  const firstOf = (a) => PAGES.findIndex((p) => p.area === a);
  assert.deepEqual([...areas].filter((a) => firstOf(a) >= 0).sort((x, y) => firstOf(x) - firstOf(y)), areas.filter((a) => firstOf(a) >= 0));
});

test('each page the parts build is one the table names, and each page the table names is built', () => {
  const { PAGE } = table();
  const named = new Set();
  for (const f of readdirSync(JS).filter((x) => x.endsWith('.js'))) {
    const text = read(f);
    for (const m of text.matchAll(/\b(?:navLink|foundationLink|emptyPage)\('([\w-]+)'(\s*,\s*('[^']*'|null))?/g)) {
      named.add(m[1]);
      assert.ok(PAGE[m[1]], `${f}: ${m[1]} is in the table`);
      assert.ok(!m[3] || m[3] === 'null', `${f}: ${m[1]} takes its name from the table, not a name of its own (${m[3]})`);
    }
  }
  // Themes is built (its Coming soon page) and opened from the Theme choice, with no link of its own.
  for (const id of Object.keys(PAGE).filter((id) => id !== 'themes')) assert.ok(named.has(id), `${id} is built somewhere`);
  assert.match(read('11-brand-kit.js'), /section\('themes'/);
});

