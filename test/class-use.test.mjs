// class-use.mjs: which classes a page's code really puts on elements (Gate [10] and the control center's Used in).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usedClasses } from '../lib/class-use.mjs';

test('a class on an element, in a markup string or from script is a use; a CSS rule or a comment is not', () => {
  const page = `<style>.panel { padding: 4px; }</style><!-- the panel, drawn by hand -->
<div class="left-panel card" id="side"></div>
<script>
  // a highlight is pinned here
  const row = '<div class="listItem listItem--on">' + name + '</div>';
  el.className = 'toast ' + kind; el.classList.add('is-open', "loader"); el.setAttribute('class', 'badge');
  const t = \`<span class="chip \${size}">\`;
</script>`;
  const u = usedClasses(page);
  for (const k of ['left-panel', 'card', 'side', 'listItem', 'listItem--on', 'toast', 'is-open', 'loader', 'badge', 'chip']) assert.ok(u.has(k), k);
  for (const k of ['panel', 'highlight', 'pinned']) assert.ok(!u.has(k), k + ' is not used');
});

test('each use of a class has its place in the text: never a rule, a comment, or an id of the same name', async () => {
  const { classUsePlaces, classUseCounts } = await import('../lib/class-use.mjs');
  const text = '<style>.panel { top: 0 } /* Left panel */</style>\n<!-- class="panel" -->\n<div id="panel" class="row panel ${x} panel"></div>\n<script>// a panel\nel.className = "panel"; el.classList.add("on", "panel"); el.setAttribute("class", "panel");</script>';
  const at = classUsePlaces(text, ['panel', 'row']).get('panel');
  assert.equal(at.length, 4, 'the element, className, classList and setAttribute');
  assert.ok(at.every((i) => text.slice(i, i + 5) === 'panel'), 'each place is where the name is written');
  assert.equal(text.slice(0, at[0]).split('\n').length, 3, 'on the element\'s own line');
  assert.equal(classUsePlaces(text, ['#panel']).get('#panel').length, 1, 'a component found by its id');
  assert.equal(classUseCounts(text).get('row'), 1);
});

test('each place says what it is: its label, its words, its id, or the style it sets', async () => {
  const { componentsWhere, tokensWhere } = await import('../lib/usage-history.mjs');
  const text = ['<style>.top-bar { background: var(--bg); }</style>', '<button class="btn" id="clear-all"><svg><title>x</title></svg><span>Clear search</span></button>', '<button class="btn" aria-label="Close &amp; go"></button>', '<div class="btn" id="save-row">${x}</div>', '<div class="btn"></div>', '<div class="btn zoom-row"></div>', '<script>undoRow.className = "btn";</script>'].join('\n');
  assert.deepEqual(componentsWhere(text, [{ name: 'button', cls: 'btn' }]).button, [{ line: 2, says: 'Clear search' }, { line: 3, says: 'Close & go' }, { line: 4, says: 'Save row' }, { line: 5 }, { line: 6, says: 'Zoom row' }, { line: 7, says: 'Undo row' }]);
  assert.deepEqual(tokensWhere(text, ['--bg']), { '--bg': [{ line: 1, says: 'Top bar, background' }] });
});

test('a link to the code never carries a name or a key written in the address', async () => {
  const { normalizeRepo } = await import('../lib/component-changelog.mjs');
  assert.equal(normalizeRepo('https://me:secret@github.com/a/shop.git'), 'https://github.com/a/shop');
});
