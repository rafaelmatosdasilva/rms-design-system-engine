// The control center as a page and the files beside it (control-center-files.mjs): its styles, code, fonts and data each in a
// file named by what it holds; read back as one text; copied for publishing without the rest of its folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, readdirSync, existsSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { splitPage, writeControlCenter, readPage, pageData, copyPage, dataScript, dataOfScript, partOfScript, isOwnFile } from '../lib/control-center-files.mjs';
import { pageFiles } from '../lib/stores.mjs';
import { tempDir } from './helpers.mjs';

// Text a data file must carry exactly: a backtick, ${, a < the inline tag escaped, a backslash before each, a line separator.
const DATA = { title: 'Acme', components: [{ name: 'cardTile', markup: '<div class="cardTile">`${x}` \\` \\u003c </div> ', source: { text: 'a\\\\b' } }] };
const json = JSON.stringify(DATA).replace(/</g, '\\u003c');
const page = (data = json) => `<!doctype html><html><head>
<style data-font-from="https://fonts.example/css?family=Mono">@font-face { font-family: Mono; src: url(data:font/woff2;base64,AAAA); }</style>
<style data-system>.cardTile { color: var(--text); }</style>
<!--cc-file:control-center-->
<style>.cc-page { margin: 0; }</style>
</head><body>
<script type="application/json" id="cc-data">${data}</script>
<script>/* wcag-page.js */</script>
<!--cc-file:control-center-->
<script>
(function () { var DATA = JSON.parse(self.CC_DATA_JSON || document.getElementById('cc-data').textContent || '{}'); self.shown = DATA; })();
</script>
</body></html>`;

test('a page splits into its files, each named by what it holds; the system\'s CSS and the checks stay in the page', () => {
  const { html, files } = splitPage(page(), 'index');
  const names = [...files.keys()];
  assert.equal(names.length, 5);
  for (const re of [/^assets\/fonts\.[0-9a-f]{10}\.css$/, /^assets\/control-center\.[0-9a-f]{10}\.css$/, /^assets\/control-center\.[0-9a-f]{10}\.js$/, /^assets\/index\.data\.[0-9a-f]{10}\.js$/, /^assets\/index\.part\.[0-9a-f]{10}\.js$/]) assert.ok(names.some((n) => re.test(n)), String(re));
  // The page links its files; the data names the component's part (its code), loaded when its page opens.
  for (const n of names) assert.ok(/\.part\./.test(n) ? files.get(names.find((x) => /\.data\./.test(x))).includes(`"${n}"`) : html.includes(`"${n}"`), `${n} linked`);
  assert.ok(names.every(isOwnFile));
  assert.match(html, /<style data-system>/);
  assert.match(html, /<script>\/\* wcag-page\.js \*\/<\/script>/);
  assert.doesNotMatch(html, /cc-file|application\/json/);
  // The same text, the same names: a rebuild that changes nothing keeps every file (and a browser's copy of it).
  assert.deepEqual([...splitPage(page(), 'index').files.keys()], names);
  // A page with no mark (a project's own template) stays whole.
  assert.equal(splitPage('<script type="application/json" id="cc-data">{}</script>').html, '<script type="application/json" id="cc-data">{}</script>');
});

test('a page read to be written again keeps its files: a refresh of its products never makes it one large file', () => {
  const d = tempDir('cc-again-'), at = join(d, 'index.html'), first = writeControlCenter(at, page()), was = readFileSync(at, 'utf8');
  const again = writeControlCenter(at, readPage(at, { marks: true }));
  assert.deepEqual([...again.files].sort(), [...first.files].sort());
  assert.equal(readFileSync(at, 'utf8').replace(/\s+/g, ' '), was.replace(/\s+/g, ' '));
  assert.doesNotMatch(readPage(at), /cc-file/, 'read for its text alone, it says nothing of files');
});

test('the data file sets the same JSON the page tag held, every character kept', () => {
  const js = dataScript(json);
  const ctx = { self: {} };
  runInNewContext(js, ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_DATA)), DATA);
  assert.deepEqual(JSON.parse(dataOfScript(js)), DATA);
  // Its function makes a new copy each time, as the data was: what the page's code changes in its own is not in it.
  ctx.self.CC_DATA.components[0].markup = 'changed by the page';
  assert.notEqual(ctx.self.CC_DATA_OF(), ctx.self.CC_DATA);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_DATA_OF())), DATA);
  // An earlier build's data file is still read back.
  assert.deepEqual(JSON.parse(dataOfScript(`self.CC_DATA=${JSON.stringify(DATA)};\n`)), DATA);
  // A key __proto__ stays a key: such data is kept as text the page parses.
  const odd = JSON.stringify({ components: [{ name: 'cardTile', props: { ['__proto__']: 1 } }] });
  const oddJs = dataScript(odd), oddCtx = { self: {} };
  runInNewContext(oddJs, oddCtx);
  assert.deepEqual(Object.keys(JSON.parse(oddCtx.self.CC_DATA_JSON).components[0].props), ['__proto__']);
  assert.equal(dataOfScript(oddJs).length > 0, true);
});

test('written: the page and its files; read back as one page, the same data; an older build\'s files removed, nothing else', () => {
  const d = tempDir('cc-files-');
  writeFileSync(join(d, 'my.theme.json'), '{}');
  writeFileSync(join(d, 'app.0123456789.js'), 'mine');
  const first = writeControlCenter(join(d, 'index.html'), page(json.replace('Acme', 'Northwind')));
  writeControlCenter(join(d, 'button.html'), page());   // a page of one component beside the whole system's
  const second = writeControlCenter(join(d, 'index.html'), page());
  const firstData = join(d, first.files.find((f) => /\.data\./.test(f)));
  assert.ok(existsSync(firstData), 'the build before keeps its data one build longer, for a tab still open on it');
  writeControlCenter(join(d, 'index.html'), page());
  assert.ok(!existsSync(firstData), 'the first build\'s data is gone once two builds came after it');
  for (const f of [...second.files, 'my.theme.json', 'app.0123456789.js', 'button.html']) assert.ok(existsSync(join(d, f)), f);
  assert.ok(readdirSync(join(d, 'assets')).some((f) => /^button\.data\.[0-9a-f]{10}\.js$/.test(f)), 'the other page keeps its own data');
  assert.deepEqual(readdirSync(d).filter((f) => /\.(css|js)$/.test(f)), ['app.0123456789.js'], 'the page\'s files are in assets/, none loose beside it');
  // An earlier build's files beside the page (before they went in assets/) are removed once no page links them.
  writeFileSync(join(d, 'index.data.0123456789.js'), 'x'); writeFileSync(join(d, 'control-center.0123456789.css'), 'x');
  writeControlCenter(join(d, 'index.html'), page());
  assert.ok(!existsSync(join(d, 'index.data.0123456789.js')) && !existsSync(join(d, 'control-center.0123456789.css')));
  assert.deepEqual(pageData(join(d, 'index.html')), DATA);
  const one = readPage(join(d, 'index.html'));
  assert.match(one, /<style data-font-from="https:\/\/fonts\.example\/css\?family=Mono">@font-face/);
  assert.match(one, /<style>\.cc-page \{ margin: 0; \}<\/style>/);
  assert.match(one, /var DATA = JSON\.parse/);
  assert.ok(second.bytes > readFileSync(join(d, 'index.html')).length);
  // Written whole when asked (a private copy read through a <base> elsewhere).
  writeControlCenter(join(d, 'whole.html'), page(), { split: false });
  assert.equal(readFileSync(join(d, 'whole.html'), 'utf8'), page());
});

test('published: the page and what it links, never the rest of its folder', () => {
  const d = tempDir('cc-files-');
  const { files } = writeControlCenter(join(d, 'guide.html'), page());
  writeFileSync(join(d, 'notes.txt'), 'mine');
  // The control center store follows its links.
  assert.deepEqual([...pageFiles(join(d, 'guide.html')).keys()].sort(), ['guide.html', ...files].sort());
  // The Pages job copies it into public/, the page as index.html.
  const pub = join(d, 'public');
  assert.deepEqual(copyPage(join(d, 'guide.html'), pub).sort(), ['index.html', ...files].sort());
  assert.ok(!existsSync(join(pub, 'notes.txt')));
  assert.deepEqual(pageData(join(pub, 'index.html')), DATA);
});

// The checks' counts go beside the published page, for every team: a job on a fresh checkout fetches them back before
// it builds. A project that has none publishes none.
test('published: the checks\' counts beside the page, when the project has them', async () => {
  const { COUNTS, PAGE_DATA } = await import('../lib/control-center-files.mjs');
  const { FIRES } = await import('../lib/check-fires.mjs');
  const { OUT_DIR } = await import('../lib/names.mjs');
  assert.equal(COUNTS, FIRES, 'the same file the counts are written to');
  const d = tempDir('cc-files-');
  const { files } = writeControlCenter(join(d, 'index.html'), page());
  const none = join(d, 'public-none');
  assert.deepEqual(copyPage(join(d, 'index.html'), none, { root: d }).sort(), ['index.html', ...files].sort());
  assert.ok(!existsSync(join(none, PAGE_DATA)), 'no counts, no folder');
  const text = '{\n  "checks": {\n    "a.mjs:kind": {"feature":"f","says":"s","n":2,"at":"2026-01-01T00:00:00.000Z","runs":1,"total":2,"history":[]}\n  }\n}\n';
  mkdirSync(join(d, OUT_DIR), { recursive: true });
  writeFileSync(join(d, OUT_DIR, FIRES), text);
  const pub = join(d, 'public');
  assert.ok(copyPage(join(d, 'index.html'), pub, { root: d }).includes(`${PAGE_DATA}/${FIRES}`));
  assert.equal(readFileSync(join(pub, PAGE_DATA, FIRES), 'utf8'), text, 'as written, nothing added');
});

// A picture's bytes as the data carries them: one large enough to go in a file of its own, one small enough to stay.
const bigPicture = (seed) => `data:image/png;base64,${Buffer.alloc(3000, seed).toString('base64')}`;
const smallPicture = `data:image/png;base64,${Buffer.alloc(40, 7).toString('base64')}`;
const withPictures = (seed = 1) => ({ ...DATA, components: [{ ...DATA.components[0], figmaShots: [{ src: bigPicture(seed), w: 10, h: 10 }, { src: bigPicture(seed), w: 10, h: 10 }], icon: smallPicture }] });
const pageWith = (data) => page(JSON.stringify(data).replace(/</g, '\\u003c'));

test('a picture in the data goes into a file of its own, named by its bytes; a small one stays; read back, the data is the same', () => {
  const { files } = splitPage(pageWith(withPictures()), 'index');
  const pictures = [...files.keys()].filter((f) => f.startsWith('assets/img/'));
  assert.equal(pictures.length, 1, 'the same picture twice is one file');
  assert.match(pictures[0], /^assets\/img\/[0-9a-f]{10}\.png$/);
  assert.deepEqual(files.get(pictures[0]), Buffer.alloc(3000, 1));
  const data = [...files.entries()].find(([f]) => /\.data\./.test(f))[1], part = [...files.entries()].find(([f]) => /\.part\./.test(f))[1];
  assert.ok(!data.includes('data:image/png;base64,AQEB') && !part.includes('data:image/png;base64,AQEB'), 'the large picture left the data');
  assert.ok(data.includes(smallPicture), 'the small one stayed');
  assert.equal(part.split(`"${pictures[0]}"`).length - 1, 2, 'the component\'s part (its Figma images) names it where it was');
  const d = tempDir('cc-files-');
  writeControlCenter(join(d, 'index.html'), pageWith(withPictures()));
  assert.ok(existsSync(join(d, pictures[0])));
  assert.deepEqual(pageData(join(d, 'index.html')), withPictures(), 'whatever reads the page back gets the pictures written in');
});

test('pictures: published and copied with the page that names them; an older build\'s removed, never one a page may still name', () => {
  const d = tempDir('cc-files-');
  const first = writeControlCenter(join(d, 'index.html'), pageWith(withPictures(1)));
  const old = first.files.find((f) => f.startsWith('assets/img/'));
  writeControlCenter(join(d, 'button.html'), pageWith(withPictures(2)));   // a page of one component, with its own picture
  const second = writeControlCenter(join(d, 'index.html'), pageWith(withPictures(3)));
  const now = second.files.find((f) => f.startsWith('assets/img/'));
  assert.ok(existsSync(join(d, old)), 'the build before keeps its picture one build longer');
  writeControlCenter(join(d, 'index.html'), pageWith(withPictures(3)));
  assert.ok(!existsSync(join(d, old)), 'the first build\'s picture is gone');
  assert.ok(existsSync(join(d, now)));
  assert.equal(readdirSync(join(d, 'assets/img')).length, 2, 'the other page keeps its own picture');
  assert.ok([...pageFiles(join(d, 'index.html')).keys()].includes(now), 'the store is sent the picture');
  const pub = join(d, 'public');
  assert.ok(copyPage(join(d, 'index.html'), pub).includes(now), 'the Pages job copies it');
  assert.deepEqual(pageData(join(pub, 'index.html')), withPictures(3));
  // A page whose data cannot be read may still name a picture: none is removed then.
  const buttonData = readdirSync(join(d, 'assets')).find((f) => /^button\.data\./.test(f));
  writeFileSync(join(d, 'assets', buttonData + '.keep'), readFileSync(join(d, 'assets', buttonData)));
  writeFileSync(join(d, 'button.html'), readFileSync(join(d, 'button.html'), 'utf8').replace(buttonData, 'button.data.0123456789.js'));
  writeControlCenter(join(d, 'index.html'), pageWith(withPictures(4)));
  assert.equal(readdirSync(join(d, 'assets/img')).length, 3, 'nothing removed while a page\'s data is missing');
});

// A system whose components carry what only their own page reads: their code, their changes, their Code Connect.
const sfc = '<template>\n  <button class="cardTile">\n    <slot />\n  </button>\n</template>\n<script setup>\nconst a = 1 < 2;\n</script>\n';
const log = [{ sha: 'a1b2c3', short: 'a1b2c3', date: '2026-10-01T10:00:00Z', subject: 'Tile radius', release: 'v1.2.0', url: 'https://example.com/c/a1b2c3', says: 'Rounder' }, { sha: '', subject: 'Draft', date: '2026-09-01T10:00:00Z', release: '' }];
const SYSTEM = {
  title: 'Acme', releaseLog: [{ release: 'v1.2.0', commits: [{ sha: 'a1b2c3', subject: 'Tile radius' }] }],
  components: [
    { name: 'cardTile', markup: '<div class="cardTile"></div>', source: { file: 'src/CardTile.vue', text: sfc }, changelog: log, codeConnect: { url: 'https://example.com/cc' }, controls: [{ label: 'Size' }] },
    { name: 'headerQuokka', markup: '<header></header>', controls: [] },
  ],
};

test('what only a component\'s page reads goes into its part; the data keeps what the first screen reads; read back, the same data in the same order', () => {
  const { html, files } = splitPage(pageWith(SYSTEM), 'index');
  const [dataName, data] = [...files.entries()].find(([f]) => /\.data\./.test(f));
  const parts = [...files.entries()].filter(([f]) => /\.part\./.test(f));
  assert.equal(parts.length, 1, 'one part: the component with nothing only its page reads has none');
  const ctx = { self: {} };
  runInNewContext(data, ctx);
  const slim = JSON.parse(JSON.stringify(ctx.self.CC_DATA)), tile = slim.components[0];
  assert.deepEqual(slim.ccParts, { cardTile: parts[0][0] });
  assert.equal(tile.source.text, '<template>\n  <button', 'its code: only its template\'s root element, the role the first screen reads');
  assert.equal(tile.source.file, 'src/CardTile.vue');
  assert.deepEqual(tile.changelog, [{ sha: 'a1b2c3', date: '2026-10-01T10:00:00Z', release: 'v1.2.0' }, { sha: '', subject: 'Draft', date: '2026-09-01T10:00:00Z', release: '' }], 'each change\'s release and date, and how History finds it');
  assert.ok(!('codeConnect' in tile));
  assert.deepEqual(Object.keys(tile), ['name', 'markup', 'source', 'changelog', 'controls']);
  assert.deepEqual(slim.components[1], SYSTEM.components[1]);
  // The part: a function by the component's name that makes what was taken out, and the component's keys in order.
  runInNewContext(parts[0][1], ctx);
  const made = JSON.parse(JSON.stringify(ctx.self.CC_PARTS.cardTile()));
  assert.deepEqual(made.keys, Object.keys(SYSTEM.components[0]));
  assert.deepEqual(made.fields, { source: SYSTEM.components[0].source, changelog: log, codeConnect: SYSTEM.components[0].codeConnect });
  assert.deepEqual(partOfScript(parts[0][1]).name, 'cardTile');
  assert.ok(html.includes(`data-src="${dataName}"`));
  // Read back: the whole data, every key where it was, the page tag as before the split.
  const d = tempDir('cc-files-');
  writeControlCenter(join(d, 'index.html'), pageWith(SYSTEM));
  assert.equal(JSON.stringify(pageData(join(d, 'index.html'))), JSON.stringify(SYSTEM));
  assert.equal(readPage(join(d, 'index.html')), pageWith(SYSTEM).replace(/<!--cc-file:control-center-->\n/g, ''), 'the page read back is the page as written, less its marks');
});

test('a component\'s changes stay whole without a release log (History lists them), and two components of one name keep theirs', () => {
  const noLog = { ...SYSTEM, releaseLog: undefined };
  const one = splitPage(pageWith(noLog), 'index');
  const ctx = { self: {} };
  runInNewContext([...one.files.entries()].find(([f]) => /\.data\./.test(f))[1], ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_DATA.components[0].changelog)), log);
  const twice = { ...SYSTEM, components: [SYSTEM.components[0], { ...SYSTEM.components[0], markup: '<div></div>' }] };
  assert.equal([...splitPage(pageWith(twice), 'index').files.keys()].filter((f) => /\.part\./.test(f)).length, 0);
  // A part that cannot be read leaves its component as the data has it, still named.
  const d = tempDir('cc-files-');
  const { files } = writeControlCenter(join(d, 'index.html'), pageWith(SYSTEM));
  unlinkSync(join(d, files.find((f) => /\.part\./.test(f))));
  const back = pageData(join(d, 'index.html'));
  assert.equal(back.components[0].source.text, '<template>\n  <button');
  assert.ok(back.ccParts.cardTile);
});

test('parts: published and copied with the page that names them; an older build\'s removed, never one a page may still name', () => {
  const d = tempDir('cc-files-');
  const sys = (n) => ({ ...SYSTEM, components: [{ ...SYSTEM.components[0], codeConnect: { url: `https://example.com/cc/${n}` } }] });
  const first = writeControlCenter(join(d, 'index.html'), pageWith(sys(1)));
  const old = first.files.find((f) => /\.part\./.test(f));
  const chip = writeControlCenter(join(d, 'chip.html'), pageWith(sys(2))).files.find((f) => /\.part\./.test(f));
  const second = writeControlCenter(join(d, 'index.html'), pageWith(sys(3)));
  const now = second.files.find((f) => /\.part\./.test(f));
  assert.ok(existsSync(join(d, old)), 'the build before keeps its part one build longer: a tab still open on it opens its components');
  writeControlCenter(join(d, 'index.html'), pageWith(sys(3)));
  assert.ok(!existsSync(join(d, old)), 'the first build\'s part is gone');
  assert.ok(existsSync(join(d, now)) && existsSync(join(d, chip)), 'the other page keeps its own part');
  assert.ok([...pageFiles(join(d, 'index.html')).keys()].includes(now), 'the store is sent the part');
  const pub = join(d, 'public');
  assert.ok(copyPage(join(d, 'index.html'), pub).includes(now), 'the Pages job copies it');
  assert.deepEqual(pageData(join(pub, 'index.html')), sys(3));
  // A page whose data cannot be read may still name a part: none is removed then.
  const chipData = readdirSync(join(d, 'assets')).find((f) => /^chip\.data\./.test(f));
  writeFileSync(join(d, 'chip.html'), readFileSync(join(d, 'chip.html'), 'utf8').replace(chipData, 'chip.data.0123456789.js'));
  writeControlCenter(join(d, 'index.html'), pageWith(sys(4)));
  assert.ok(existsSync(join(d, chip)) && existsSync(join(d, now)), 'nothing removed while a page\'s data is missing');
});

// The page's loader (splitPage's two inline scripts), run as a browser runs them: in the page, or in the component
// panel's frame, whose parent is the page (window.parent).
function boot(html, { search = '', hash = '#status', parent = null, file = null, from = null, kept = null } = {}) {
  const tags = [...html.matchAll(/<script (id="cc-data" data-src="([^"]+)"|data-cc-parts)>([\s\S]*?)<\/script>/g)];
  const written = [];
  const ctx = { location: { search, hash }, document: { write: (t) => written.push(t), currentScript: null }, ...(kept ? { localStorage: { getItem: (k) => kept[k] ?? null } } : {}) };
  ctx.self = ctx; ctx.window = ctx;
  ctx.window.parent = parent ?? ctx;
  runInNewContext('0', ctx);
  for (const t of tags) {
    ctx.document.currentScript = { getAttribute: () => file ?? t[2] };
    runInNewContext(t[3], ctx);
    // The data file a top page writes in runs right after the loader, before the next script.
    for (const w of written.splice(0)) { const src = /src="([^"]+)"/.exec(w)?.[1]; ctx.loaded = [...(ctx.loaded ?? []), ...w.match(/src="[^"]+"/g).map((m) => m.slice(5, -1))]; if (src && /\.data\./.test(src)) runInNewContext((from ?? splitPage(pageWith(SYSTEM), 'index').files).get(src), ctx); }
  }
  return ctx;
}

test('the page loads its data and the part its address opens on before its code runs; the panel takes the page\'s own copies', () => {
  const { html, files } = splitPage(pageWith(SYSTEM), 'index');
  const dataName = [...files.keys()].find((f) => /\.data\./.test(f)), partName = [...files.keys()].find((f) => /\.part\./.test(f));
  // The page itself: its data written in, no part for Status.
  const top = boot(html);
  assert.deepEqual(top.loaded, [dataName]);
  assert.equal(top.CC_DATA.title, 'Acme');
  // A component's address: its part written in too; ?all every part (?all&only= those).
  assert.deepEqual(boot(html, { hash: '#c-cardTile/accessibility' }).loaded, [dataName, partName]);
  assert.deepEqual(boot(html, { search: '?all' }).loaded, [dataName, partName]);
  assert.deepEqual(boot(html, { search: '?all&only=headerQuokka' }).loaded, [dataName]);
  // The panel, the same page in a frame: its data made from the page's own function, as it was before the page's code
  // changed it, with nothing downloaded; a part the page holds taken the same way.
  top.CC_DATA.components[0].markup = 'changed by the page';
  runInNewContext(files.get(partName), top);
  top.CC_PART_FILES = { cardTile: partName };
  const panel = boot(html, { hash: '#c-cardTile', parent: top });
  assert.equal(panel.loaded, undefined, 'nothing downloaded');
  assert.notEqual(panel.CC_DATA, top.CC_DATA);
  assert.equal(panel.CC_DATA.components[0].markup, '<div class="cardTile"></div>');
  assert.equal(Object.getPrototypeOf(panel.CC_DATA), runInNewContext('Object.prototype', panel), 'its own copy, made in its frame');
  assert.notEqual(panel.CC_PARTS.cardTile, top.CC_PARTS.cardTile);
  assert.deepEqual(JSON.parse(JSON.stringify(panel.CC_PARTS.cardTile())), JSON.parse(JSON.stringify(top.CC_PARTS.cardTile())));
  // Loaded as any page when the page around it has other data, is of another origin, or holds no data of its own.
  assert.deepEqual(boot(html, { parent: { CC_DATA_FILE: 'assets/index.data.0123456789.js', CC_DATA_OF: () => ({}) } }).loaded, [dataName]);
  assert.deepEqual(boot(html, { parent: new Proxy({}, { get() { throw new Error('another origin'); } }) }).loaded, [dataName]);
  // A part the page does not hold, or holds from another file: the panel loads its own.
  assert.deepEqual(boot(html, { hash: '#c-cardTile', parent: { ...top, CC_PART_FILES: { cardTile: 'assets/index.part.0123456789.js' } } }).loaded, [partName]);
});

// What the first screen never shows (LATERS): the brands' embedded fonts, the Showroom screens' drawings, the intent
// layer's text as the agents read it. An invented system (Acme).
const LATE = {
  title: 'Acme', components: [],
  brands: { list: [{ key: 'night', name: 'Night', fonts: ['Acme Sans'] }], embedded: ['Acme Sans'], faces: '@font-face { font-family: "Acme Sans"; src: url(data:font/woff2;base64,AAAA); }', css: '[data-brand="night"] { --x: 1; }' },
  showroom: [{ key: 'home', title: 'Home', markup: '<main class="home">Hi</main>' }, { key: 'broken', markup: null, why: 'not drawn' }],
  intentLayer: { pages: [{ name: 'Card Tile', reads: { purpose: ['Groups a card.', 'One per row.'], rules: [] }, others: [{ source: 'Code', lines: ['A note.'] }] }, { name: 'Empty' }], noPageOthers: { chip: [{ source: 'Figma description', lines: ['A chip.'] }] } },
};
test('what the first screen never shows goes into later files; the data keeps each value\'s place, empty; read back, the same data', () => {
  const { html, files } = splitPage(pageWith(LATE), 'index');
  const later = [...files.keys()].filter((f) => /\.later\./.test(f));
  assert.deepEqual(later.map((f) => /index-(\w+)\.later/.exec(f)[1]), ['fonts', 'showroom', 'intentLayer']);
  assert.ok(later.every(isOwnFile));
  const ctx = { self: {} };
  runInNewContext(files.get([...files.keys()].find((f) => /\.data\./.test(f))), ctx);
  const slim = JSON.parse(JSON.stringify(ctx.self.CC_DATA));
  assert.equal(slim.brands.faces, '', 'the fonts: their place kept, empty');
  assert.deepEqual(slim.showroom.map((x) => x.markup), ['', null], 'a drawing taken out; a screen not drawn stays as it was');
  assert.deepEqual(slim.intentLayer.pages[0].reads, { purpose: ['', ''], rules: [] }, 'each section\'s lines, empty: the row says what it comes from');
  assert.deepEqual(slim.intentLayer.pages[0].others, [{ source: 'Code', lines: [] }]);
  assert.deepEqual(slim.intentLayer.noPageOthers, { chip: [{ source: 'Figma description', lines: [] }] });
  assert.deepEqual(Object.keys(slim.ccLater), ['fonts', 'showroom', 'intentLayer']);
  runInNewContext(files.get(slim.ccLater.showroom), ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_LATER.showroom())), { home: '<main class="home">Hi</main>' });
  const d = tempDir('cc-later-');
  writeControlCenter(join(d, 'index.html'), pageWith(LATE));
  assert.equal(JSON.stringify(pageData(join(d, 'index.html'))), JSON.stringify(LATE), 'read back: every value where it was');
  assert.deepEqual(pageFiles(join(d, 'index.html')).size, files.size + 1, 'published with the page: the page and every file, the later ones too');
});

test('the pictograms are a later file too: the list keeps each name, its drawing loaded with the Iconography page', () => {
  const data = { pictograms: [{ id: 'anchor', svg: '<svg viewBox="0 0 1 1"></svg>' }, { id: 'harbor', svg: '<svg></svg>' }] };
  const { files } = splitPage(pageWith(data), 'index'), ctx = { self: {} };
  runInNewContext(files.get([...files.keys()].find((f) => /\.data\./.test(f))), ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_DATA.pictograms)), [{ id: 'anchor', svg: '' }, { id: 'harbor', svg: '' }]);
  const d = tempDir('cc-later-pictos-'); writeControlCenter(join(d, 'index.html'), pageWith(data));
  assert.deepEqual(pageData(join(d, 'index.html')).pictograms, data.pictograms);
});

// Each product's own built page is a later file too, loaded the first time someone opens one: the list keeps each
// product's place, its page empty, and reading the page back puts every page where it was. An invented product (Acme).
test('a product\'s built page goes into a later file of its own; the list keeps its place, empty; read back, the same', () => {
  const data = { title: 'Acme', components: [], productList: [{ key: 'acme-lab', name: 'Acme Lab', page: '<!doctype html><title>Acme Lab</title>' }, { key: 'acme-ink', name: 'Acme Ink' }] };
  const { files } = splitPage(pageWith(data), 'index');
  assert.deepEqual([...files.keys()].filter((f) => /\.later\./.test(f)).map((f) => /index-(\w+)\.later/.exec(f)[1]), ['productPages']);
  const ctx = { self: {} };
  runInNewContext(files.get([...files.keys()].find((f) => /\.data\./.test(f))), ctx);
  const slim = JSON.parse(JSON.stringify(ctx.self.CC_DATA));
  assert.deepEqual(slim.productList.map((x) => x.page), ['', undefined], 'its page taken out; a product with none stays as it was');
  const d = tempDir('cc-later-prod-');
  writeControlCenter(join(d, 'index.html'), pageWith(data));
  assert.equal(JSON.stringify(pageData(join(d, 'index.html'))), JSON.stringify(data), 'read back: every page where it was');
});

// What makes a chosen theme's token files is a later file, read only when one is exported.
test('the code that makes a theme\'s token files goes into a later file of its own; read back, the same', () => {
  const data = { title: 'Acme', components: [], tokenMaker: { opts: { name: 'Acme' }, code: 'return function () { return 1; };' } };
  const { files } = splitPage(pageWith(data), 'index');
  assert.deepEqual([...files.keys()].filter((f) => /\.later\./.test(f)).map((f) => /index-(\w+)\.later/.exec(f)[1]), ['tokenMaker']);
  const d = tempDir('cc-later-maker-');
  writeControlCenter(join(d, 'index.html'), pageWith(data));
  assert.equal(JSON.stringify(pageData(join(d, 'index.html'))), JSON.stringify(data));
});

test('a later file loads with the page when its address shows it at once: a brand chosen, the Showroom, the Documentation page, ?all', () => {
  const { html, files } = splitPage(pageWith(LATE), 'index');
  const name = (k) => [...files.keys()].find((f) => f.includes(`-${k}.later`)), data = [...files.keys()].find((f) => /\.data\./.test(f));
  const at = (o) => boot(html, { from: files, ...o }).loaded;
  assert.deepEqual(at({}), [data], 'Status: none');
  assert.deepEqual(at({ hash: '#showroom/home' }), [data, name('fonts'), name('showroom')]);
  assert.deepEqual(at({ hash: '#documentation' }), [data, name('intentLayer')]);
  assert.deepEqual(at({ search: '?brand=night' }), [data, name('fonts')]);
  assert.deepEqual(at({ search: '?brand=default' }), [data]);
  assert.deepEqual(at({ kept: { 'cc-brand': 'night' } }), [data, name('fonts')], 'a brand kept from the last visit');
  assert.deepEqual(at({ search: '?all' }), [data, name('fonts'), name('showroom'), name('intentLayer')]);
});

// Installed as an app, the page is named as the system's control center, never "style guide" nor the tab's passing
// title: its manifest is a file of its own, opens the page it came from, and goes wherever the page is published.
test('an installed control center has its system\'s name: the manifest beside the page, published with it', () => {
  const html = '<html><head><title>Acme · Living control center</title><!--cc-manifest:{"name":"Acme · Living control center","short_name":"Acme","display":"standalone"}--><!--cc-file:control-center--><style>a{}</style></head><body></body></html>';
  const { html: out, files } = splitPage(html, 'index');
  const link = /<link rel="manifest" href="(assets\/index\.app\.[0-9a-f]{10}\.webmanifest)">/.exec(out);
  assert.ok(link, 'the page links its manifest');
  assert.ok(isOwnFile(link[1]), 'the manifest is one of the page\'s own files');
  const m = JSON.parse(files.get(link[1]));
  assert.deepEqual([m.name, m.short_name, m.start_url, m.scope], ['Acme · Living control center', 'Acme', '../', '../']);
  assert.doesNotMatch(out, /cc-manifest|style guide/i);
  const dir = tempDir('cc-app-'), pub = tempDir('cc-app-pub-');
  writeControlCenter(join(dir, 'index.html'), html);
  assert.ok(copyPage(join(dir, 'index.html'), pub).includes(link[1]), 'published with the page');
  assert.ok(existsSync(join(pub, link[1])));
});

// Its icon, without which Chrome offers no Install: a picture file of its own beside the page's others, named from the
// manifest, and published with the page.
test('an installed control center\'s icon is a file beside its manifest, published with the page', () => {
  const icon = Buffer.alloc(4096, 7).toString('base64');
  const html = `<html><head><!--cc-manifest:{"name":"Acme · Living control center","short_name":"Acme","display":"standalone","icons":[{"src":"data:image/png;base64,${icon}","sizes":"512x512","type":"image/png"}]}--><!--cc-file:control-center--><style>a{}</style></head><body></body></html>`;
  const { html: out, files } = splitPage(html, 'index');
  const manifest = /<link rel="manifest" href="([^"]+)">/.exec(out)[1];
  const [i] = JSON.parse(files.get(manifest)).icons;
  assert.match(i.src, /^img\/[0-9a-f]{10}\.png$/, 'named from the manifest, in the assets folder');
  assert.deepEqual([i.sizes, i.type], ['512x512', 'image/png']);
  assert.ok(isOwnFile(`assets/${i.src}`));
  assert.deepEqual(files.get(`assets/${i.src}`), Buffer.from(icon, 'base64'));
  const dir = tempDir('cc-icon-'), pub = tempDir('cc-icon-pub-');
  writeControlCenter(join(dir, 'index.html'), html);
  assert.ok(existsSync(join(dir, 'assets', i.src)), 'kept by the build: the manifest names it');
  assert.ok(copyPage(join(dir, 'index.html'), pub).includes(`assets/${i.src}`), 'published with the page');
  assert.ok(existsSync(join(pub, 'assets', i.src)));
});

test('the control center\'s own icon, an SVG, is a file beside its manifest too', () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512"/></svg>').toString('base64');
  const { html: out, files } = splitPage(`<html><head><!--cc-manifest:{"name":"Acme","icons":[{"src":"data:image/svg+xml;base64,${svg}","sizes":"any","type":"image/svg+xml"}]}--><!--cc-file:control-center--><style>a{}</style></head><body></body></html>`, 'index');
  const [i] = JSON.parse(files.get(/<link rel="manifest" href="([^"]+)">/.exec(out)[1])).icons;
  assert.match(i.src, /^img\/[0-9a-f]{10}\.svg$/);
  assert.ok(isOwnFile(`assets/${i.src}`));
  assert.match(String(files.get(`assets/${i.src}`)), /^<svg /);
});

test('a picture inside a component\'s drawing goes into a file of its own too, and is read back', () => {
  const drawn = `<div><img alt="" src="${bigPicture(5)}"></div>`, data = { ...DATA, components: [{ ...DATA.components[0], markup: drawn, renders: [{ label: 'default', props: {}, markup: `<p>${drawn}</p>` }] }] };
  const { files } = splitPage(pageWith(data), 'index'), pictures = [...files.keys()].filter((f) => f.startsWith('assets/img/'));
  assert.equal(pictures.length, 1);
  assert.ok([...files].filter(([f]) => f.endsWith('.js')).every(([, b]) => !String(b).includes('base64,BQUF')), 'none left in the data');
  const d = tempDir('cc-files-');
  writeControlCenter(join(d, 'index.html'), pageWith(data));
  assert.deepEqual(pageData(join(d, 'index.html')), data);
});

test('data that repeats itself is written once: far smaller, the same data in the page, in a panel and read back', () => {
  const rules = Array.from({ length: 4000 }, (_, i) => `.acme-${i % 900} .tile-${i} { color: var(--tone-${i}); content: "\\\\\\u003c" }`).join('\n');
  const big = { title: 'Acme', sheets: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`s${i}`, `${rules}\n.own-${i} { top: ${i}px }`])), components: [{ name: 'tile', markup: '<p>`${x}`</p>'.repeat(90), n: null, on: false, list: [1, 'two'] }] };
  const text = JSON.stringify(big), js = dataScript(text.replace(/</g, '\\u003c')), plain = text.length;
  assert.ok(js.length < plain / 4, `${js.length} of ${plain}`);
  assert.deepEqual(JSON.parse(dataOfScript(js)), big);
  const ctx = { self: {} };
  runInNewContext(js, ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_DATA)), big);
  // The component panel makes its copy from the function's own text, where nothing else of the engine's is.
  assert.deepEqual(JSON.parse(JSON.stringify(runInNewContext(`(${ctx.self.CC_DATA_OF})()`))), big);
  ctx.self.CC_DATA.components[0].markup = 'changed by the page';
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.self.CC_DATA_OF())), big);
  // A shorter text said whole on many components is written once too, and one said once stays where it is.
  const advice = 'Add the variants its options leave out, or remove the option that makes them';
  const told = { rules: Array.from({ length: 60000 }, (_, i) => ({ component: `tile-${i}`, say: advice })), once: 'This one is said on a single component and nowhere else' }, toldText = JSON.stringify(told), toldJs = dataScript(toldText);
  assert.ok(toldJs.length < toldText.length * 0.6, `${toldJs.length} of ${toldText.length}`);
  assert.equal(toldJs.split(advice).length, 2); assert.match(toldJs, /"once":"This one is said/);
  assert.deepEqual(JSON.parse(dataOfScript(toldJs)), told);
  // Data that already uses the mark is written as it is.
  const marked = JSON.stringify({ ...big, $said: 1 });
  assert.deepEqual(JSON.parse(dataOfScript(dataScript(marked))), { ...big, $said: 1 });
});
