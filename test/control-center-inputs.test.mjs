// control-center-inputs.mjs - a control center is built from the capture, the logo and the fonts, or it is not built.
//
// The line this draws, and the reason it is not one rule: a project with no Figma at all has an honest page built
// from its code alone. A project whose setup *names a store* for its capture and has no capture has lost it on the
// way, and its page would call every component one only the code has. The first carries on; the second stops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { figmaSnapshots, missingFigma, missingBrandFiles, takeBrandFiles, inputsOnRun, SETUP_PATH, STORE_LOGO, logoOf, installIconOf, INSTALL_ICON_SVG } from '../lib/control-center-inputs.mjs';
import { tempDir } from './helpers.mjs';

// The build runs in a process of its own, its paths passed as arguments and never written into the code it runs.
const RUN_BUILD = 'const [u, d, c, o] = process.argv.slice(1); import(u).then((m) => m.generateControlCenter(d, JSON.parse(c), JSON.parse(o)))';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const STORE = 'https://gitlab.test/acme/kit';

const project = (files = {}) => {
  const d = tempDir('sginputs-');
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(join(d, dirname(p)), { recursive: true });
    writeFileSync(join(d, p), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return d;
};
// A setup that reads its capture from a store, which is what makes a missing capture a loss and not an absence.
const named = (extra = {}) => ({ stores: { snapshots: { gitlab: STORE } }, ...extra });
const captured = {
  'src/figma-vars.snapshot.json': { variables: { 'color/accent': '#0037fa' } },
  'src/figma-structure.snapshot.json': { components: { Button: { box: { width: 120 } } } },
};
// A store whose setup/ folder holds what the files map says, answering as GitLab's API does.
const fakeStore = (files = {}) => {
  const asked = [];
  const api = {
    get: async (path) => {
      asked.push(path);
      if (path.startsWith('/repository/tree')) {
        return { ok: true, status: 200, json: async () => Object.keys(files).map((p) => ({ type: 'blob', path: p })) };
      }
      const m = /^\/repository\/files\/([^/]+)\/raw$/.exec(path);
      const body = m && files[decodeURIComponent(m[1])];
      return body
        ? { ok: true, status: 200, arrayBuffer: async () => Buffer.from(body) }
        : { ok: false, status: 404, arrayBuffer: async () => Buffer.alloc(0) };
    },
  };
  return { asked, stores: { storesOf: (cfg) => ({ controlCenter: { read: { gitlab: STORE } }, snapshots: { read: cfg?.stores?.snapshots ? { gitlab: STORE } : null } }), gitlabApi: () => api } };
};

test('the capture a page is built from is the one it reads: its variables and its structure', () => {
  assert.deepEqual(figmaSnapshots({}), ['src/figma-vars.snapshot.json', 'src/figma-structure.snapshot.json']);
  assert.deepEqual(figmaSnapshots({ paths: { snapshotVars: 'a.json', snapshotStructure: 'b.json' } }), ['a.json', 'b.json']);
});

test('a capture of nothing counts as no capture: that is what a read that failed leaves behind', () => {
  assert.equal(missingFigma(project(), {}).length, 2, 'neither file is there');
  const empty = project({ 'src/figma-vars.snapshot.json': '{}', 'src/figma-structure.snapshot.json': '{ "_takenAt": "2026-11-04" }' });
  assert.deepEqual(missingFigma(empty, {}), ['src/figma-vars.snapshot.json', 'src/figma-structure.snapshot.json'], 'a file with nothing in it but a note of when it was taken has no capture in it');
  assert.deepEqual(missingFigma(project({ 'src/figma-structure.snapshot.json': 'not json' }), {}).length, 2, 'a file that cannot be read is not a capture');
  assert.deepEqual(missingFigma(project(captured), {}), [], 'both there, with something in them');
});

test('a setup that names a store for its capture and has no capture stops the build, and says it is an access answer', async () => {
  const i = await inputsOnRun(project(), named(), { offline: true });
  assert.equal(i.stop, true);
  const said = i.lines.join('\n');
  assert.match(said, /❌ The Figma capture is not here/);
  assert.match(said, /every component reads as one only the code has/, 'why a page without it is worse than no page');
  assert.match(said, /NEXT: tell the person the page was not built and why/);
  assert.match(said, /--store says what GitLab allows/, 'where the person looks next');
});

test('a system with no Figma at all is built from its code alone, and the page says so', async () => {
  const i = await inputsOnRun(project(), {}, { offline: true });
  assert.equal(i.stop, false, 'a project the engine supports is never stopped for a capture it never had');
  assert.match(i.lines.join('\n'), /ℹ️ {2}No Figma capture here .* no store named for one: the page is built from the code alone/);
});

test('the logo and the fonts the setup names, and whether they are on disk', () => {
  const d = project({ 'assets/logo.svg': '<svg/>', 'fonts/Acme-Regular.woff2': 'x' });
  assert.deepEqual(missingBrandFiles(d, { controlCenter: { logo: 'assets/logo.svg' }, paths: { fonts: 'fonts' } }), { logo: null, fonts: null });
  const bare = project({});
  assert.deepEqual(missingBrandFiles(bare, { controlCenter: { logo: 'assets/logo.svg' } }), { logo: 'assets/logo.svg', fonts: 'fonts' });
  assert.deepEqual(missingBrandFiles(bare, {}), { logo: null, fonts: 'fonts' }, 'a setup that names no logo asks for none');
  const noFiles = project({ 'fonts/README.md': 'put them here' });
  assert.equal(missingBrandFiles(noFiles, {}).fonts, 'fonts', 'a folder with no font file in it is an empty folder');
});

test('the logo and the fonts come from the store that keeps them, into where the setup names them', async () => {
  const d = project({});
  const s = fakeStore({ [`${SETUP_PATH}/brand/logo.svg`]: '<svg id="acme"/>', [`${SETUP_PATH}/fonts/Acme-Regular.woff2`]: 'woff-bytes', [`${SETUP_PATH}/README.md`]: 'not a font' });
  const r = await takeBrandFiles(d, {}, { logo: 'assets/logo.svg', fonts: 'src/fonts' }, { stores: s.stores });
  assert.deepEqual(r.took.sort(), ['assets/logo.svg', join('src/fonts', 'Acme-Regular.woff2')].sort(), r.why ?? '');
  assert.equal(readFileSync(join(d, 'assets/logo.svg'), 'utf8'), '<svg id="acme"/>');
  assert.deepEqual(readdirSync(join(d, 'src/fonts')), ['Acme-Regular.woff2'], 'the fonts, and nothing else the folder holds');
  assert.ok(s.asked.some((p) => p.includes(`path=${SETUP_PATH}`)), `the store's ${SETUP_PATH}/ folder is where they live`);
});

test('a store with nothing to give, and no store at all, each say which it was', async () => {
  const bare = await takeBrandFiles(project(), {}, { logo: 'logo.svg' }, { stores: fakeStore({}).stores });
  assert.deepEqual(bare.took, []);
  assert.match(bare.why, new RegExp(`${SETUP_PATH}/ holds no logo or fonts`));
  const nowhere = await takeBrandFiles(project(), {}, { logo: 'logo.svg' }, { stores: { storesOf: () => ({ controlCenter: {}, snapshots: {} }), gitlabApi: () => null } });
  assert.deepEqual(nowhere, { took: [], why: 'no store holds them' });
});

test('a page is never stopped for its logo and fonts: they are taken, and only the logo is named as missing', async () => {
  const d = project({ ...captured, 'src/styles/tokens.css': ':root { --base-typography-fontFamily: inter; }' });
  const cfg = named({ controlCenter: { logo: 'assets/logo.svg' }, paths: { fonts: 'src/fonts', themeCSS: ['src/styles/tokens.css'] } });
  const s = fakeStore({ [`${SETUP_PATH}/logo.svg`]: '<svg/>' });
  const i = await inputsOnRun(d, cfg, { take: (R, c, w) => takeBrandFiles(R, c, w, { stores: s.stores }) });
  assert.equal(i.stop, false, 'a plain page is not an untrue one');
  const said = i.lines.join('\n');
  assert.match(said, /🎨 Taken from the store for this page: assets\/logo\.svg/);
  assert.ok(!/built without a logo/.test(said), 'the logo arrived, so nothing is said about it');
  // The store had no font files, and nothing here says a word about fonts or tokens. Counting files in a folder is
  // not a judgement, and was checked against a real system to be sure: its tokens name one family, the files it keeps
  // are of another, and its page draws the named one perfectly - the build fetched it from a font service. A warning
  // here would have been wrong about a page that was right. The build says which family was found nowhere, after it
  // has looked in the system's own files and on the services (font-embed.mjs).
  assert.ok(!/font/i.test(said), `fonts are the build's judgement, not this one: ${said}`);
});

test('a run that reads nothing over the network says what the page is built without, and asks the store for nothing', async () => {
  let asked = 0;
  const i = await inputsOnRun(project(captured), { controlCenter: { logo: 'logo.svg' } }, { offline: true, take: async () => { asked++; return { took: [], why: '' }; } });
  assert.equal(i.stop, false);
  assert.equal(asked, 0, 'offline asks the store for nothing');
  assert.match(i.lines.join('\n'), /logo\.svg and fonts not here, and this run reads nothing over the network/);
});

test('the control center is never built from a capture that is not there', async () => {
  // What a person on the team had today: a page whose every component read as code-only and whose parity figures
  // were of nothing, because the capture never arrived. --control-center does not pass through the code capture, so the
  // build asks for itself.
  const d = project({});
  writeFileSync(join(d, 'ds-config.json'), JSON.stringify(named()));
  const engine = join(ENGINE, 'lib', 'control-center-gen.mjs');
  const r = spawnSync(process.execPath, ['-e', RUN_BUILD, pathToFileURL(engine).href, d, JSON.stringify(named()), JSON.stringify({ partsOnly: true, offline: true })], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /❌ The Figma capture is not here/);
  assert.equal(existsSync(join(d, 'control-center', 'index.html')), false, 'nothing was written');
});

// A setup that names no logo of its own takes the team's from its store, kept in the engine's own folder, so a quick
// build (which reads nothing over the network) shows it too. Never another system's mark (the owner's, 16 November 2026).
test('no logo named: the store\'s is taken and kept here, and the page reads it', async () => {
  assert.equal(logoOf({}), STORE_LOGO, 'with none named, the kept copy');
  assert.equal(logoOf({ controlCenter: { logo: 'assets/logo.svg' } }), 'assets/logo.svg', 'a logo the setup names comes first');
  assert.deepEqual(missingBrandFiles(project({}), {}, { stored: true }).logo, STORE_LOGO, 'a store named, so its logo is asked for');
  const d = project({});
  const s = fakeStore({ [`${SETUP_PATH}/logo.svg`]: '<svg id="team"/>' });
  const r = await takeBrandFiles(d, {}, { logo: STORE_LOGO }, { stores: s.stores });
  assert.deepEqual(r.took, [STORE_LOGO]);
  assert.equal(readFileSync(join(d, STORE_LOGO), 'utf8'), '<svg id="team"/>');
  assert.equal(missingBrandFiles(d, {}, { stored: true }).logo, null, 'kept: a quick build has it');
});

// Chrome offers to install a page as an app only when its manifest names a square icon of 144 pixels or more: the
// control center's own, kept with the engine, or the system's PNG controlCenter.installIcon names, read for its size, and
// one that would not do is said with why, the control center's own used instead.
const png = (w, h) => { const b = Buffer.alloc(33); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
test('the installed app\'s icon: the control center\'s own, or a square PNG the system names, an unfit one said', () => {
  const at = (files, cfg = {}) => { const d = project(); for (const [f, b] of Object.entries(files)) { mkdirSync(join(d, dirname(f)), { recursive: true }); writeFileSync(join(d, f), b); } return installIconOf(d, cfg); };
  const own = at({});
  assert.deepEqual([own.icon.sizes, own.icon.type, own.why], ['any', 'image/svg+xml', undefined], 'the control center\'s own, drawn in the engine');
  assert.equal(Buffer.from(own.icon.src.replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString(), INSTALL_ICON_SVG);
  assert.match(INSTALL_ICON_SVG, /^<svg [^>]*viewBox="0 0 512 512"/, 'square');
  assert.equal(at({ 'brand/icon.png': png(192, 192) }, { controlCenter: { installIcon: 'brand/icon.png' } }).icon.sizes, '192x192', 'the one controlCenter.installIcon names');
  const unfit = (b, why) => { const r = at(b ? { 'brand/icon.png': b } : {}, { controlCenter: { installIcon: 'brand/icon.png' } }); assert.match(r.why, why); assert.equal(r.named, 'brand/icon.png'); assert.equal(r.icon.type, 'image/svg+xml', 'the control center\'s own instead'); };
  unfit(null, /not found/);
  unfit(png(512, 256), /not square/);
  unfit(png(96, 96), /smaller than 144/);
  unfit('<svg/>', /not a PNG/);
});
