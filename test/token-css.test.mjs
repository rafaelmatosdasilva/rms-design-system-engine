// token-css.mjs - the stylesheets that declare the tokens are there, or the run says so. A hosted file the engine
// wrote itself is taken again from the addresses the setup kept; one a person named stops the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { missingThemeCss, hostedSources, modeNames, checkHosted, retakeHosted, themeCssOnRun, HOSTED_FILE } from '../lib/token-css.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname } from 'node:path';
import { tempDir } from './helpers.mjs';

// The build runs in a process of its own, its paths passed as arguments and never written into the code it runs.
const RUN_BUILD = 'const [u, d, c, o] = process.argv.slice(1); import(u).then((m) => m.generateControlCenter(d, JSON.parse(c), JSON.parse(o)))';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

const HOSTED = 'https://files.acme.test/kit/light_desktop.css';
const css = (name, value) => `:root { --acme-accent-color: ${value}; --acme-gap-m: 8px; } /* ${name} */`;
// A host that answers for the modes it has; anything else is a 404.
const fakeHost = (has = { light_desktop: '#0037fa', dark_desktop: '#99b0ff', light_phone: '#0037fa' }) => {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    const m = /\/([\w-]+)\.css$/.exec(String(url));
    const body = m && has[m[1]];
    return body
      ? { ok: true, status: 200, text: async () => css(m[1], body) }
      : { ok: false, status: 404, text: async () => 'not found' };
  };
  return { asked, fetchImpl };
};
const project = (cfg, files = {}) => {
  const d = tempDir('tokencss-');
  writeFileSync(join(d, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  for (const [p, body] of Object.entries(files)) { mkdirSync(join(d, p, '..'), { recursive: true }); writeFileSync(join(d, p), body); }
  return d;
};

test('a token stylesheet the setup named and is not on disk is the one reported; a URL there is never missing', () => {
  const d = project({}, { 'src/styles/main.scss': '@use "x";' });
  const cfg = { paths: { themeCSS: ['src/styles/main.scss', HOSTED_FILE, 'https://files.acme.test/tokens.css'] } };
  assert.deepEqual(missingThemeCss(d, cfg), [HOSTED_FILE]);
  writeFileSync(join(d, 'ds-config.json'), '{}');
  assert.deepEqual(missingThemeCss(d, { paths: {} }), [], 'a setup that names none asks for none');
});

test('where the hosted file came from: what the setup kept, else what the code loads; an address built as it runs is not one', () => {
  const d = project({});
  assert.deepEqual(hostedSources(d, { paths: { themeCSSFrom: [HOSTED] } }), [HOSTED], 'what the setup kept');
  assert.deepEqual(hostedSources(d, {}, { hints: [HOSTED, 'https://files.acme.test/kit/${theme}_desktop.css'] }), [HOSTED], 'a template is not an address the engine can ask for');
  assert.deepEqual(hostedSources(d, {}), [], 'nothing kept and nothing in the code: nothing to ask');
});

test('taken again: the addresses kept, plus the same address in every mode the system has', async () => {
  const d = project({}, { 'src/styles/figma-vars.snapshot.json': JSON.stringify({ modeVariants: { Theme: { modes: [{ snapshotKey: 'light' }, { snapshotKey: 'dark' }] }, Breakpoint: { modes: [{ snapshotKey: 'desktop' }, { snapshotKey: 'phone' }] } } }) });
  const cfg = { paths: { themeCSSFrom: [HOSTED], snapshotVars: 'src/styles/figma-vars.snapshot.json' } };
  assert.deepEqual(modeNames(d, cfg), ['light', 'dark', 'desktop', 'phone']);
  const h = fakeHost();
  const r = await retakeHosted(d, cfg, { fetchImpl: h.fetchImpl });
  assert.equal(r.ok, true, r.line);
  assert.equal(r.took, 3, 'the one named and the two other modes that answer');
  assert.match(r.line, /taken again from https:\/\/files\.acme\.test/);
  const written = readFileSync(join(d, HOSTED_FILE), 'utf8');
  assert.match(written, /--acme-accent-color/, 'the tokens are in the file');
  assert.ok(h.asked.some((u) => u.endsWith('dark_desktop.css')) && h.asked.some((u) => u.endsWith('light_phone.css')), 'every mode asked for');
});

test('nothing says where it came from: nothing is written, and the line asks for the address once', async () => {
  const d = project({});
  const r = await retakeHosted(d, {}, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(r.ok, false);
  assert.match(r.line, /Nothing says where .* was taken from/);
  assert.match(r.line, /--refresh-token-css/);
  assert.equal(existsSync(join(d, HOSTED_FILE)), false);
});

test('a hosted file gone is taken again and the run carries on', async () => {
  const d = project({}, { 'src/styles/figma-vars.snapshot.json': '{}' });
  const cfg = { paths: { themeCSS: [HOSTED_FILE], themeCSSFrom: [HOSTED], snapshotVars: 'src/styles/figma-vars.snapshot.json' } };
  const t = await themeCssOnRun(d, cfg, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(t.stop, false, t.lines.join('\n'));
  assert.match(t.lines.join('\n'), /taken again/);
  assert.equal(missingThemeCss(d, cfg).length, 0, 'the file is back');
});

test('a hosted file gone that cannot be taken again stops the run, and so does a file a person named', async () => {
  const d = project({});
  const cannot = await themeCssOnRun(d, { paths: { themeCSS: [HOSTED_FILE] } }, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(cannot.stop, true);
  assert.match(cannot.lines.join('\n'), /❌ The design tokens are read from/);
  assert.match(cannot.lines.join('\n'), /NEXT: tell the person which file is missing/);

  const theirs = await themeCssOnRun(d, { paths: { themeCSS: ['src/tokens.css'] } }, { fetchImpl: fakeHost().fetchImpl });
  assert.equal(theirs.stop, true);
  assert.match(theirs.lines.join('\n'), /src\/tokens\.css/);
  assert.ok(!theirs.lines.join('\n').includes('taken again'), 'a file the engine did not write is never fetched');
});

test('a run that reads nothing over the network says what is missing and stops, never takes it', async () => {
  const d = project({});
  let asked = 0;
  const t = await themeCssOnRun(d, { paths: { themeCSS: [HOSTED_FILE], themeCSSFrom: [HOSTED] } }, { offline: true, fetchImpl: async () => { asked++; return { ok: false, status: 404, text: async () => '' }; } });
  assert.equal(t.stop, true);
  assert.equal(asked, 0, 'offline asks the network for nothing');
  assert.match(t.lines.join('\n'), /reads nothing over the network/);
});

test('every stylesheet the file is built from is there, with nothing on disk to start from', async () => {
  const d = project({});
  const h = fakeHost({ light_desktop: '#0037fa' });
  const r = await retakeHosted(d, { paths: { themeCSSFrom: [HOSTED] } }, { fetchImpl: h.fetchImpl });
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /1 stylesheet\(s\)/);
  assert.match(readFileSync(join(d, HOSTED_FILE), 'utf8'), /--acme-gap-m/);
});

test('a system that builds its tokens from Figma is never stopped for the file they go into', async () => {
  const d = project({});
  const cfg = { build: true, paths: { themeCSS: ['src/styles/tokens.css'] } };
  assert.deepEqual(missingThemeCss(d, cfg), ['src/styles/tokens.css'], 'the file is not there yet');
  const t = await themeCssOnRun(d, cfg, { fetchImpl: fakeHost().fetchImpl });
  assert.deepEqual(t, { lines: [], stop: false }, 'the gate for that file lists the tokens to write into it');
});

test('the control center is never built without the tokens it bakes into the page', async () => {
  // What happened to a real team: the stylesheet that declares the tokens was gone, and the build read it as an empty
  // string. The page came out with no font, no spacing and no colour of the system - broken-looking, and silent.
  const d = project({});
  const cfg = { paths: { themeCSS: [HOSTED_FILE] } };
  const cc = await import('../lib/control-center-gen.mjs');
  const engine = join(ENGINE, 'lib', 'control-center-gen.mjs');
  // Run it in a process of its own, since a build with nothing to measure against stops the run.
  const r = spawnSync(process.execPath, ['-e', RUN_BUILD, pathToFileURL(engine).href, d, JSON.stringify(cfg), JSON.stringify({ partsOnly: true })], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /❌ The design tokens are read from/);
  assert.match(r.stderr, /NEXT: tell the person which file is missing/);
  assert.ok(typeof cc.generateControlCenter === 'function');
});

// Every scan asks for the published stylesheets again: what a system changes after setup is never read from an old copy.
const KIT = { paths: { themeCSS: [HOSTED_FILE], themeCSSFrom: [HOSTED] } }, read = (d, f = HOSTED_FILE) => readFileSync(join(d, f), 'utf8'), KEPT = HOSTED_FILE.replace('.css', '.snapshot.json');
const THREE = { light_desktop: '#0037fa', dark_desktop: '#99b0ff', light_phone: '#0037fa' };
const taken = async () => { const d = project(KIT); await retakeHosted(d, KIT, { fetchImpl: fakeHost(THREE).fetchImpl }); return d; };

test('a scan finds nothing new: nothing is said and nothing is written', async () => {
  const d = await taken(), was = [read(d), read(d, KEPT)];
  assert.deepEqual((await themeCssOnRun(d, KIT, { fetchImpl: fakeHost(THREE).fetchImpl })).lines, []); assert.deepEqual([read(d), read(d, KEPT)], was);
  assert.equal(await checkHosted(d, KIT, { fetchImpl: async () => { throw new Error('no network'); } }), null);
  assert.equal(await checkHosted(d, KIT, { fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<html style="--a: 1">Sign in</html>' }) }), null, 'a login page is no stylesheet'); assert.deepEqual([read(d), read(d, KEPT)], was);
});
test('a token changed where it is published is taken at the next scan, and named; so is a mode added', async () => {
  const d = await taken(), t = await themeCssOnRun(d, KIT, { fetchImpl: fakeHost({ ...THREE, dark_desktop: '#112233' }).fetchImpl });
  assert.match(t.lines[0], /changed, and .* has them now: 1 token \(--acme-accent-color\)\.$/); assert.match(read(d), /#112233/); assert.match(read(d, KEPT), /#112233/);
  const m = await checkHosted(d, KIT, { fetchImpl: fakeHost({ ...THREE, dark_desktop: '#112233', dark_phone: '#445566' }).fetchImpl });
  assert.match(m.line, /1 token .* and a new stylesheet \(dark_phone\.css\)/); assert.match(read(d), /#445566/);
});
test('fewer files than before, or other names: nothing is taken, the ones gone and the ones that answer are named', async () => {
  const d = await taken(), was = read(d), r = await checkHosted(d, KIT, { fetchImpl: fakeHost({ light_desktop: '#0037fa', dark_desktop: '#99b0ff' }).fetchImpl });
  assert.match(r.line, /1 of 3 is gone \(light_phone\.css\), and light_desktop\.css, dark_desktop\.css answer/); assert.equal(read(d), was); assert.ok(JSON.parse(read(d, KEPT)).gone);
  const o = await checkHosted(d, KIT, { fetchImpl: fakeHost({ light: '#0037fa', dark: '#99b0ff' }).fetchImpl });
  assert.match(o.line, /3 of 3 are gone .* light\.css, dark\.css answer/); assert.deepEqual(o.found.map((u) => u.split('/').pop()), ['light.css', 'dark.css']);
  // The person says it is meant: the two are taken, and the next scan has nothing to say.
  const two = fakeHost({ light: '#0037fa', dark: '#99b0ff' }), n = await retakeHosted(d, KIT, { urls: o.found, fetchImpl: two.fetchImpl }); assert.equal(n.took, 2);
  assert.equal(await checkHosted(d, { paths: { ...KIT.paths, themeCSSFrom: n.from } }, { fetchImpl: two.fetchImpl }), null);
  // It was a publish halfway through: once they are all back, the copy is handed back again.
  const e = await taken(); await checkHosted(e, KIT, { fetchImpl: fakeHost({ light_desktop: '#0037fa' }).fetchImpl }); await checkHosted(e, KIT, { fetchImpl: fakeHost(THREE).fetchImpl }); assert.equal(JSON.parse(read(e, KEPT)).gone, undefined);
});
test('a copy from before the stylesheets were kept gets them at the next scan, and a mode inside a file is said', async () => {
  const d = await taken(); const { rmSync } = await import('node:fs'); rmSync(join(d, KEPT));
  assert.equal(await checkHosted(d, KIT, { fetchImpl: fakeHost(THREE).fetchImpl }), null); assert.equal(JSON.parse(read(d, KEPT)).files.length, 3);
  const r = await retakeHosted(d, KIT, { fetchImpl: async (u) => (/light_desktop|dark_desktop/.test(u) ? { ok: true, status: 200, text: async () => ':root { --a: 1px; }\n@media (max-width: 600px) { :root { --a: 2px; } }' } : { ok: false, status: 404 }) });
  assert.match(r.line, /2 of them give a token more than one value/);
});
