// A page's blocks and comments taken out whole, and a tag's attributes read without going back over them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocksOf, inCode, withoutComments } from '../lib/markup-blocks.mjs';
import { tagsIn } from '../lib/tag-use.mjs';

test('a block goes with any closing tag a browser takes, and none is left by the halves of another', () => {
  const r = blocksOf('<p>a</p><SCRIPT type="module">one()</script\n x><p>b</p><scr<script>two()</script>ipt>three()</script>', 'script');
  assert.equal(r.rest, '<p>a</p><p>b</p>');
  assert.deepEqual(r.blocks.map((b) => b.text), ['one()', 'two()', 'three()']);
  assert.equal(blocksOf('<style-guide>x</style-guide>', 'style').rest, '<style-guide>x</style-guide>', 'a component of a like name stays');
  assert.equal(withoutComments('a<!-- b -->c<!<!-- d -->-- e -->f'), 'acf');
  assert.equal(withoutComments('a<!-- never closed'), 'a<!-- never closed');
});

test('a value written into code cannot end the script it is in, and reads back the same', () => {
  const v = { a: '</script><!-- \u2028' };
  assert.doesNotMatch(inCode(v), /[<>\u2028]/);
  assert.deepEqual(JSON.parse(inCode(v)), v);
});

test('a tag\u2019s attributes are read in every way they are written, and a long broken one takes no time', () => {
  const [t] = tagsIn(`<acme-row one two="2" three='3' four=4 .five=\${{ a: { b: { c: 1 } } }} @six={() => go({ x: 1 })} {...rest} />`);
  assert.deepEqual(t.attrs.map((a) => [a.name, a.value]), [['one', ''], ['two', '2'], ['three', '3'], ['four', '4'], ['.five', null], ['@six', null], ['{...rest}', '']]);
  assert.deepEqual(tagsIn('<acme-row four=4/>')[0].attrs.map((a) => a.value), ['4']);
  assert.deepEqual(tagsIn('if (a <acme-b && c) x'), []);
  const began = Date.now();
  tagsIn(`<a-\t!=${'{{}}\t!='.repeat(20000)}`);
  assert.ok(Date.now() - began < 2000);
});
