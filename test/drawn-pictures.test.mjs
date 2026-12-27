// A picture a component's build drew by its dev server's address is in the page, in a file of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { withPictures } from '../lib/drawn-pictures.mjs';
import { tempDir } from './helpers.mjs';

const project = () => {
  const dir = tempDir('drawn-pictures-'), put = (p, b) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), b); };
  put('src/tile/shelf one.png', Buffer.alloc(3000, 7)); put('public/mark.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  return dir;
};

test('read from the project, in every case and never from outside it', () => {
  const dir = project(), img = (s) => `<div><img alt="" src="${s}"></div>`;
  const r = withPictures(dir, { markup: { tile: img('/src/tile/shelf%20one.png?t=1') }, cases: { tile: [{ markup: img('/mark.svg') }, { markup: img('/../../etc/hosts.png') }] }, aside: { tile: [{ markup: img('/src/tile/gone.png') }] } });
  assert.match(r.markup.tile, /src="data:image\/png;base64,BwcH/);
  assert.match(r.cases.tile[0].markup, /src="data:image\/svg\+xml;base64,/);
  assert.equal(r.cases.tile[1].markup, img('/../../etc/hosts.png'));
  assert.equal(r.aside.tile[0].markup, img('/src/tile/gone.png'), 'one the project does not have stays as it was');
  assert.deepEqual(withPictures(dir, { why: 'nothing drawn' }), { why: 'nothing drawn' });
});
