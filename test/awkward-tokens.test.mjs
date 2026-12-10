// A large system's tokens and brands (awkwardTokens in test/awkward.mjs): about fifteen hundred tokens, a primitive ramp
// in twelve hues, four brands over the system in each of its modes, a few untidy names. The test projects had at most
// eighteen tokens and two themes, and a large library with five brands met what none of them had.
//
// The token check on every framework's system (no browser), then one whole build of the Vue library with its bake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readPage } from '../lib/control-center-files.mjs';
import { budget, tempDir } from './helpers.mjs';
import { awkwardVue, awkwardTokens } from './awkward.mjs';
import { ENGINE, CHROME, ready, copy } from './awkward-run.mjs';

const tokenCheck = (dir) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'parity-check.mjs')], { cwd: dir, encoding: 'utf8', timeout: budget(300000), env: { ...process.env, NO_COLOR: '1' } }).stdout;
// The tokens the check says differ from Figma, by the name it gives them.
const differing = (out) => [...out.matchAll(/❌ \[[^\]]+\] (.+?) → /g)].map((m) => m[1]);

// A system per framework and per way of writing a mode: a class (Vue), Tailwind's names, a data attribute, Lit and
// Angular with one mode.
for (const fixture of ['harbor-ds', 'lagoon-tw', 'demo-ds', 'acme-lit-parity', 'acme-angular-parity']) {
  test(`${fixture}: every one of a large system's tokens is found in the code as Figma has it, the ramp of twelve hues read hue by hue`, { timeout: budget(300000) }, () => {
    const dir = tempDir(`aw-tokens-${fixture}-`);
    cpSync(join(ENGINE, 'test', 'fixtures', fixture), dir, { recursive: true });
    const { names } = awkwardTokens(dir);
    const out = tokenCheck(dir);
    const ours = new Set(names);
    assert.deepEqual(differing(out).filter((t) => ours.has(t)), [], out.split('\n').filter((l) => /❌|Figma:/.test(l)).slice(0, 12).join('\n'));
    const compared = Number(/PASS\s+(\d+)/.exec(out)?.[1] ?? 0);
    assert.ok(compared >= names.length, `each token compared, in each mode (${compared} of at least ${names.length})`);
  });
}

const VUE = ready('vue', 'vite');
test('Vue: a large system with four brands is built whole, its bake in every theme, and says nothing false of it', { skip: VUE, timeout: budget(1500000) }, () => {
  const dir = copy('harbor-ds', 'vue', 'aw-vue-tokens-');
  const { names: comps } = awkwardVue(dir, 20);
  const { names, primitives, themes } = awkwardTokens(dir);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-publish'], {
    cwd: dir, encoding: 'utf8', timeout: budget(1200000), maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME, DESIGN_SYSTEM_ENGINE_PAGES_MS: '60000' } });
  const said = `${r.stdout}\n${r.stderr}`;
  assert.equal(r.status, 0, said.slice(-3000));
  // The bake: every component in every theme, the system's and each brand's.
  const bake = /♿ Accessibility in the page: (\d+) of (\d+) components, every variant, in each of (\d+) themes \(([^)]+)\)/.exec(said);
  assert.ok(bake, `the bake said what it measured\n${said.slice(-3000)}`);
  assert.equal(bake[1], bake[2], 'every component measured');
  assert.ok(Number(bake[2]) >= comps.length, `the awkward components among them (${bake[2]})`);
  assert.deepEqual(bake[4].split(', ').sort(), [...themes].sort(), 'the system and its four brands');
  // Nothing false: a choice Figma names Quiet and the code quiet is drawn, and twelve ramps are read hue by hue.
  assert.doesNotMatch(said, /awTile\d+ · Tone: its build drew no option/, 'a choice is drawn whatever its case');
  const data = JSON.parse(readPage(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).match(/id="cc-data">([\s\S]*?)<\/script>/)[1]);
  assert.ok(data.tokens.differences < 5, `the system's own few differences, not the ramp's hues mixed up (${data.tokens.differences})`);
  assert.deepEqual((data.brands?.list ?? []).map((b) => b.key).sort(), themes.slice(1).sort(), 'each brand listed');
  assert.ok(data.allVars.length >= names.length, `every token on the token pages (${data.allVars.length} of ${names.length}, the ${primitives} of the ramp apart)`);
});
