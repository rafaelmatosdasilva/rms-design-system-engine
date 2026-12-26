// Track adoption across your products: how a product stands beside the system (product-departures.mjs), the copy of it a
// product carries (product-copy.mjs) and that product's own theme (product-theme.mjs). Each is planted in a product of
// an invented system, beside one that uses the system as it is.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { departures, departureKinds, parallelComponents } from '../../lib/product-departures.mjs';
import { detectCopies } from '../../lib/product-copy.mjs';
import { themeOf } from '../../lib/product-theme.mjs';
import { productCopies } from '../../lib/system-advice.mjs';
import { tempDir } from '../helpers.mjs';

const put = (dir, rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };
const said = ({ uses = '2.0.0', copies = [], file = null }) => departureKinds(departures({
  products: [{ name: 'shop', uses }], latest: '2.0.0', copies,
  parallels: { shop: file ? parallelComponents([file], ['button', 'dialog'], { product: 'shop' }) : [] },
}));

const BUTTON = '.acme-button { display: inline-flex; padding: 4px 12px; border-radius: 6px; background: var(--acme-fill); color: var(--acme-ink); font: inherit; }';
const copied = (text) => productCopies({ shop: [{ file: 'shop/cart.css', text }] }, BUTTON, { button: '.acme-button' });

const NAMES = ['button', 'card', 'badge', 'tabs'];
const vars = (names) => `:root {\n${names.map((n) => `  ${n}: 1px;`).join('\n')}\n}\n`;
const comp = (n, more = '') => `<template><div class="acme-${n}">${more}</div></template>\n<script>export default { name: '${n}' };</script>\n`;
// A system and a product that carries its component files: one of them changed when asked, with a theme of its own.
function carried({ changed = false, theme = null } = {}) {
  const sys = tempDir('adoption-sys-'), dir = tempDir('adoption-product-');
  put(sys, 'package.json', JSON.stringify({ name: '@acme/system', version: '1.0.0' }));
  put(sys, 'src/theme.css', vars(['--acme-ink', '--acme-gap']));
  put(dir, 'package.json', JSON.stringify({ name: 'shop' }));
  for (const n of NAMES) {
    put(sys, `src/components/${n}/${n}.vue`, comp(n));
    put(dir, `app/system/${n}/${n}.vue`, comp(n, changed && n === 'card' ? 'ours' : ''));
  }
  if (theme) put(dir, 'app/theme.css', vars(theme));
  const cfg = { paths: { themeCSS: 'src/theme.css' } };
  return { sys, dir, cfg, copy: detectCopies(sys, cfg, [{ name: 'shop', dir }], { tags: [] }).shop };
}
const copyKinds = (o) => Array.from({ length: carried(o).copy.changed }, () => 'changed-copy');
const themeKinds = (theme) => {
  const { sys, dir, cfg, copy } = carried({ theme });
  const t = themeOf(sys, cfg, dir, copy);
  return [...t.behind.names.map(() => 'theme-behind'), ...t.renamed.pairs.map(() => 'theme-other-name')];
};

export const proofs = {
  'product-departures.mjs:version-behind': { planted: () => said({ uses: '1.4.0' }), clean: () => said({}) },
  'product-departures.mjs:copied-component': {
    planted: () => said({ copies: copied('.cart-go { display: inline-flex; padding: 4px 12px; border-radius: 6px; background: var(--acme-fill); color: red; font: inherit; }') }),
    clean: () => said({ copies: copied('.cart-row { display: grid; gap: 8px; }') }),
  },
  'product-departures.mjs:own-component': {
    planted: () => said({ file: { file: 'shop/ShopModal.vue', text: '<template><div class="box"/></template>' } }),
    clean: () => said({ file: { file: 'shop/Receipt.vue', text: '<template><div class="box"/></template>' } }),
  },
  'product-copy.mjs:changed-copy': { planted: () => copyKinds({ changed: true }), clean: () => copyKinds({}) },
  'product-theme.mjs:theme-behind': { planted: () => themeKinds(['--acme-ink']), clean: () => themeKinds(['--acme-ink', '--acme-gap']) },
  'product-theme.mjs:theme-other-name': { planted: () => themeKinds(['--acme-ink', '--acme_Gap']), clean: () => themeKinds(['--acme-ink', '--acme-gap']) },
};
