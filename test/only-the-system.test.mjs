// A page holds nothing that is not the system's: not in its markup, not in its script, not in a style sheet it links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ownInScript, ownStyleSheets, outsideLines } from '../lib/only-the-system.mjs';
import { pageSystem, checkPage } from '../lib/page-check.mjs';
import { tempDir } from './helpers.mjs';

const says = (t, o) => ownInScript(t, o).map((x) => `${x.line} ${x.message}`);

test('a style a script sets is the page\'s own, however it is written', () => {
  for (const s of ["el.style.color = 'red'", "el.style['color'] = 'red'", "el.style = 'color:red'", "el.style.cssText = 'color:red'", "el.style.setProperty('color', 'red')", "Object.assign(el.style, { color: 'red' })", "el.setAttribute('style', 'color:red')", 'document.adoptedStyleSheets = [s]', 'sheet.insertRule(r)'])
    assert.equal(says(s).length, 1, s);
});

test('reading a style, a prop called style and a comment are not', () => {
  for (const s of ["if (el.style.color === 'red') go()", 'const a = { style: 1 }', "// el.style.color = 'red'", "/* el.style.color = 'red' */", 'card.heading = "Hi"', "const u = 'https://a.example/x'"]) assert.deepEqual(says(s, { html: true }), [], s);
});

test('markup a script makes in a plain page is said, a component of the system is not', () => {
  const o = { html: true, tags: new Set(['ac-card']) };
  assert.match(says("a()\nconst d = document.createElement('div')", o)[0], /^2 .*makes a <div>/);
  assert.match(says("el.innerHTML = '<b>x</b>'", o)[0], /writes markup of its own/);
  assert.match(says("el.insertAdjacentHTML('beforeend', x)", o)[0], /writes markup of its own/);
  assert.deepEqual(says("document.createElement('ac-card')", o), []);
  assert.deepEqual(says("if (el.innerHTML === '') go()", o), []);
});

test('a linked style sheet is said unless it is the system\'s', () => {
  const t = '<head>\n<link rel="stylesheet" href="mine.css">\n<link href="../tokens.css" rel="stylesheet">\n<link rel="icon" href="a.png">\n<!-- <link rel="stylesheet" href="old.css"> -->';
  assert.deepEqual(ownStyleSheets(t, (h) => h === '../tokens.css').map((x) => x.line), [2]);
});

test('every element that is not a component is listed for the person', () => {
  const out = outsideLines([{ tag: 'div', line: 3 }, { tag: 'div', line: 9 }, { tag: 'p', line: 5, given: true }]);
  assert.match(out[0], /<div> ×2 \(lines 3, 9\)/);
  assert.match(out[1], /plain text .*<p> \(line 5\)/);
  assert.deepEqual(outsideLines([]), []);
});

for (const [name, page] of [
  ['page.html', '<body><script>x.style.color = "red"</script><div>Hi</div></body>'],
  ['Page.vue', '<template><div>Hi</div></template>\n<script setup>\nx.value.style.color = "red"\n</script>'],
  ['Page.jsx', 'export default function Page() { ref.current.style.color = "red"; return <div>Hi</div> }'],
  ['page.component.ts', "import { Component } from '@angular/core';\\n@Component({ selector: 'a-page', template: `<div>Hi</div>` })\nexport class Page { go() { this.el.nativeElement.style.color = 'red'; } }"],
]) test(`the page check says both in ${name}`, async () => {
  const root = tempDir('only-system-');
  writeFileSync(join(root, 'ds-config.json'), '{}');
  writeFileSync(join(root, name), page);
  const r = checkPage(name, page, await pageSystem(root, {}, { components: {} }));
  assert.equal(r.findings.filter((f) => f.kind === 'style' && /script sets a style/.test(f.message)).length, 1, JSON.stringify(r.findings));
  assert.deepEqual(r.outside.map((x) => x.tag), ['div']);
});
