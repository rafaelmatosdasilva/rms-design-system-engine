// Each component's code held to its own last build, in every mode and state (code-pictures.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodePng, encodePng, diffPixels, writePictures, recordPictures, comparePictures, verdict, drawerChanges, acceptedBy, readPictures, PICTURES, RECORD, DIFF, DEFAULT_STATE } from '../lib/code-pictures.mjs';

// A picture of w×h in one colour, with an optional square of another at (x, y).
function picture(w, h, rgb, square = null) {
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, inSq = square && x >= square.x && y >= square.y && x < square.x + square.size && y < square.y + square.size;
    const c = inSq ? square.rgb : rgb;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  return encodePng(w, h, px).toString('base64');
}
const DREW = { browser: { product: 'Chrome/131.0.6778.85' }, fonts: ['Inter 400 normal'], pixelRatio: 2, platform: 'darwin' };
const shot = (data, w = 40, h = 20) => ({ data, width: w / 2, height: h / 2 });

test('a PNG written is read back pixel for pixel, and one that is not a PNG is refused', () => {
  const b = Buffer.from(picture(7, 3, [10, 20, 30], { x: 2, y: 1, size: 2, rgb: [200, 100, 50] }), 'base64');
  const p = decodePng(b);
  assert.deepEqual([p.width, p.height], [7, 3]);
  assert.deepEqual([...p.rgba.subarray(0, 4)], [10, 20, 30, 255]);
  assert.deepEqual([...p.rgba.subarray((1 * 7 + 2) * 4, (1 * 7 + 2) * 4 + 4)], [200, 100, 50, 255]);
  assert.throws(() => decodePng(Buffer.from('not a picture at all, just words here')), /not a PNG/);
});

test('the pixels that changed are counted past a small tolerance, and marked', () => {
  const a = decodePng(Buffer.from(picture(10, 10, [255, 255, 255]), 'base64'));
  const b = decodePng(Buffer.from(picture(10, 10, [255, 255, 255], { x: 0, y: 0, size: 2, rgb: [0, 0, 0] }), 'base64'));
  const d = diffPixels(a, b);
  assert.deepEqual([d.diff, d.total], [4, 100]);
  assert.equal(d.share, 0.04);
  assert.deepEqual([...d.marked.subarray(0, 4)], [255, 0, 200, 255], 'a changed pixel is marked');
  const near = decodePng(Buffer.from(picture(10, 10, [250, 250, 250]), 'base64'));
  assert.equal(diffPixels(a, near).diff, 0, 'smoothing a few steps apart is not a change');
});

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'code-pictures-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const comps = (button, menu) => ({
  button: { selector: '.btn', pictures: { [DEFAULT_STATE]: { light: shot(button.light), dark: shot(button.dark) }, hover: { light: shot(button.hover) } } },
  ...(menu ? { menu: { selector: '.menu', pictures: { [DEFAULT_STATE]: { light: shot(menu) } } } } : {}),
});

test('the capture\'s pictures are written beside the snapshot, each with what drew them, and taken out of it', () => {
  const p = project();
  try {
    const white = picture(40, 20, [255, 255, 255]);
    const c = comps({ light: white, dark: picture(40, 20, [0, 0, 0]), hover: white });
    const m = writePictures(p.dir, p.dir, c, DREW);
    assert.equal(c.button.pictures, undefined, 'never kept in the snapshot');
    assert.deepEqual(Object.keys(m.pictures.button).sort(), ['(default)', 'hover']);
    assert.deepEqual(Object.keys(m.pictures.button['(default)']).sort(), ['dark', 'light']);
    assert.ok(existsSync(join(p.dir, PICTURES, m.pictures.button.hover.light.file)));
    assert.deepEqual(readPictures(p.dir).drew, DREW);
    assert.equal(writePictures(p.dir, p.dir, { a: { selector: '.a' } }, DREW), null, 'nothing pictured: nothing written');
  } finally { p.done(); }
});

test('a pull request says which pictures changed since the last build and by how much, binding only when the team says', () => {
  const p = project();
  try {
    const white = picture(40, 20, [255, 255, 255]), black = picture(40, 20, [0, 0, 0]);
    writePictures(p.dir, p.dir, comps({ light: white, dark: black, hover: white }, white), DREW);
    assert.equal(verdict(comparePictures(p.dir)).code, 0, 'no record yet: nothing to hold against');
    assert.match(verdict(comparePictures(p.dir)).lines[0], /--pictures --record/);
    recordPictures(p.dir, { commit: 'abc', branch: 'main' });
    assert.ok(existsSync(join(p.dir, RECORD)));
    // The same build again: nothing changed.
    const same = comparePictures(p.dir);
    assert.deepEqual([same.changed.length, same.same], [0, 4]);
    assert.match(verdict(same).lines[0], /draws as it did/);
    // A token moved the dark mode only, and the menu is gone, a link is new.
    const darkMoved = picture(40, 20, [0, 0, 0], { x: 0, y: 0, size: 10, rgb: [90, 90, 90] });
    writePictures(p.dir, p.dir, { ...comps({ light: white, dark: darkMoved, hover: white }), link: { pictures: { [DEFAULT_STATE]: { light: shot(white) } } } }, DREW);
    const cmp = comparePictures(p.dir);
    assert.deepEqual(cmp.changed.map((c) => [c.component, c.state, c.mode]), [['button', DEFAULT_STATE, 'dark']]);
    assert.equal(cmp.changed[0].share, 100 / 800);
    assert.ok(existsSync(join(p.dir, DIFF, cmp.changed[0].diff)), 'where it changed is marked');
    assert.deepEqual(cmp.gone.map((g) => g.component), ['menu']);
    assert.deepEqual(cmp.fresh.map((g) => g.component), ['link']);
    const advice = verdict(cmp);
    assert.equal(advice.code, 0, 'not binding: said, never failed');
    assert.match(advice.lines.join('\n'), /button: dark 13%/);
    assert.match(advice.lines.join('\n'), /codePicturesStrict/);
    const bound = verdict(cmp, { binding: true });
    assert.equal(bound.code, 1, 'binding: a change nobody signed off fails');
    assert.deepEqual(bound.held, ['button']);
    assert.equal(verdict(cmp, { binding: true, accepted: (n) => n === 'button' }).code, 0, 'signed off: passes');
    // Below the team's threshold: not a change.
    assert.equal(comparePictures(p.dir, { threshold: 0.2 }).changed.length, 0);
  } finally { p.done(); }
});

test('a picture whose size changed is a change, and says both sizes', () => {
  const p = project();
  try {
    const white = picture(40, 20, [255, 255, 255]);
    writePictures(p.dir, p.dir, comps({ light: white, dark: white, hover: white }), DREW);
    recordPictures(p.dir);
    writePictures(p.dir, p.dir, { button: { pictures: { [DEFAULT_STATE]: { light: shot(picture(44, 20, [255, 255, 255]), 44, 20), dark: shot(white) }, hover: { light: shot(white) } } } }, DREW);
    const cmp = comparePictures(p.dir);
    assert.deepEqual(cmp.changed.map((c) => [c.mode, c.share]), [['light', 1]]);
    assert.match(verdict(cmp).lines.join('\n'), /its size 20×10 → 22×10/);
  } finally { p.done(); }
});

test('pictures another browser drew are never held against the change: the references are offered again', () => {
  const p = project();
  try {
    const white = picture(40, 20, [255, 255, 255]), grey = picture(40, 20, [200, 200, 200]);
    writePictures(p.dir, p.dir, comps({ light: white, dark: white, hover: white }), DREW);
    recordPictures(p.dir);
    writePictures(p.dir, p.dir, comps({ light: grey, dark: grey, hover: grey }), { ...DREW, browser: { product: 'Chrome/132.0.6834.57' } });
    const cmp = comparePictures(p.dir);
    assert.equal(cmp.changed.length, 3);
    const v = verdict(cmp, { binding: true });
    assert.equal(v.code, 0);
    assert.match(v.lines[0], /the browser \(Chrome\/131\.0\.6778\.85 → Chrome\/132\.0\.6834\.57\)/);
    assert.match(v.lines.join('\n'), /--pictures --record/);
  } finally { p.done(); }
});

test('what drew two sets is told apart by the browser, the system, the pixel ratio and the fonts', () => {
  assert.deepEqual(drawerChanges(DREW, DREW), []);
  assert.deepEqual(drawerChanges(DREW, { ...DREW, pixelRatio: 1 }), ['the pixel ratio (2 → 1)']);
  assert.deepEqual(drawerChanges(DREW, { ...DREW, platform: 'linux' }), ['the system (darwin → linux)']);
  assert.deepEqual(drawerChanges(DREW, { ...DREW, fonts: ['Inter 400 normal', 'Inter 700 normal'] }), ['the fonts (Inter 700 normal new)']);
  assert.deepEqual(drawerChanges(null, DREW), [], 'nothing known of the references: nothing said');
});

test('a sign-off accepts a component\'s new pictures only when given after the references were kept', () => {
  const offs = [{ what: 'new pictures of button', by: 'a reviewer', at: '2026-12-15T10:00:00.000Z' }, { what: 'new pictures of menu', by: 'a reviewer', at: '2026-12-01T10:00:00.000Z' }];
  const ok = acceptedBy(offs, '2026-12-10T00:00:00.000Z');
  assert.equal(ok('button'), true);
  assert.equal(ok('menu'), false, 'signed before the references: for an older change');
  assert.equal(ok('link'), false);
});

test('no pictures of the code to compare: said, with the setting that makes them', () => {
  const p = project();
  try {
    const v = verdict(comparePictures(p.dir));
    assert.equal(v.code, 2);
    assert.match(v.lines[0], /codeReading\.pictures/);
    assert.equal(readFileSync(new URL('../lib/code-pictures.mjs', import.meta.url), 'utf8').includes('from \'node:zlib\''), true, 'no dependency: Node reads the pictures');
  } finally { p.done(); }
});

test('a component pictured from another page, or found another way, than in the last build is said and never compared', () => {
  const p = project();
  try {
    const white = picture(40, 20, [255, 255, 255]), black = picture(40, 20, [0, 0, 0]);
    const at = (page, how, data) => ({ instance: { page, how }, pictures: { [DEFAULT_STATE]: { light: shot(data) } } });
    writePictures(p.dir, p.dir, { radio: at('(theme)', 'bare', white), chip: at('app', 'found', white) }, DREW);
    recordPictures(p.dir);
    writePictures(p.dir, p.dir, { radio: at('app', 'hidden-copy', black), chip: at('app', 'found', white) }, DREW);
    const cmp = comparePictures(p.dir);
    assert.deepEqual(cmp.changed, []);
    assert.deepEqual(cmp.moved, [{ component: 'radio', was: '(theme), a bare element', now: 'app, hidden copy' }]);
    assert.equal(cmp.same, 1);
    assert.match(verdict(cmp, { binding: true }).lines.join('\n'), /not compared: radio \(\(theme\), a bare element → app, hidden copy\)/);
    assert.equal(verdict(cmp, { binding: true }).code, 0);
  } finally { p.done(); }
});
