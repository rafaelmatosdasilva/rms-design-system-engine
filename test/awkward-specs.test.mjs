// The awkward library's contracts (test/awkward.mjs), in each framework the engine reads: a tile whose two options the
// code keeps apart, its own way in each (a props type in Vue, a guard in React, Lit and Angular), says that pair in its
// contract; a tile that takes a class, a style or a colour as text is counted open to restyling; and what each
// contract leaves open is said. Read from the code alone, with no build tools and no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { awkwardVue, awkwardReact, awkwardLit, awkwardAngular, PAIRED, FREE } from './awkward.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
// The React test system: the one fixture whose components are .jsx files.
const reactFixture = readdirSync(FIX).find((d) => existsSync(join(FIX, d, 'src', 'components')) && readdirSync(join(FIX, d, 'src', 'components')).some((f) => f.endsWith('.jsx')));
const LIBS = [['Vue', 'harbor-ds', awkwardVue], ['React', reactFixture, awkwardReact], ['Lit', 'acme-lit', awkwardLit], ['Angular', 'acme-angular', awkwardAngular]];
const low = (x) => String(x).toLowerCase();

for (const [fw, fixture, write] of LIBS) {
  test(`${fw}: the awkward library's contracts say the pair its code keeps apart, its free inputs, and what each leaves open`, async () => {
    const dir = mkdtempSync(join(tmpdir(), `aw-specs-${fw.toLowerCase()}-`));
    try {
      cpSync(join(FIX, fixture), dir, { recursive: true });
      write(dir, 8);
      // Vue's copy has Figma's files; the others are code alone, a project set up with no Figma file.
      const own = existsSync(join(dir, 'ds-config.json')) ? JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')) : { name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } };
      const cfg = fw === 'Vue' ? own : { ...own, figmaFileKey: '' };
      await generateContracts(dir, cfg, { force: true });
      const contracts = Object.fromEntries(readdirSync(join(dir, 'contracts')).filter((f) => f.endsWith('.contract.json')).map((f) => [f.replace('.contract.json', ''), JSON.parse(readFileSync(join(dir, 'contracts', f), 'utf8'))]));
      const tile = (i) => Object.entries(contracts).find(([k]) => low(k).replace(/[^a-z0-9]/g, '').endsWith(`awtile${i}`))?.[1];
      for (const i of PAIRED) {
        const c = tile(i); assert.ok(c, `tile ${i} has a contract`);
        const pair = (c.neverTogether ?? []).find((p) => Object.entries(p.props).every(([k, v]) => ({ tone: 'loud', size: 'large' })[low(k)] === low(v)));
        assert.ok(pair, `tile ${i}: loud with large is never together: ${JSON.stringify(c.neverTogether)}`);
        assert.equal(pair.from, 'code', 'the code keeps them apart, not Figma, which draws all four');
      }
      for (const i of FREE) {
        const c = tile(i); assert.ok(c, `tile ${i} has a contract`);
        assert.ok((c.restyle?.free ?? []).length >= 1, `tile ${i} is open to restyling: ${JSON.stringify(c.restyle)}`);
      }
      const plain = tile(0); assert.ok(plain, 'tile 0 has a contract');
      assert.ok(!(plain.restyle?.free ?? []).length, 'a tile with named options only takes no free styling');
      assert.ok(Object.values(contracts).some((c) => (c.leftOpen ?? []).length), 'what a contract leaves open is said on some tile');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
