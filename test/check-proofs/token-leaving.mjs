// Lint your codebase rules: a token the team keeps out of new work (token-leaving.mjs). Each is planted in a small system
// with one product, beside a clean one that differs only there.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { makeFixture } from '../helpers.mjs';
import { tokenLeaving } from '../../lib/token-leaving.mjs';

const colour = (hex, more = {}) => ({ $type: 'color', $value: hex, ...more });
const system = (says) => makeFixture({ 'tokens/acme.tokens.json': { acme: { ink: colour('#112233', { $description: says }), text: colour('#223344') } }, 'apps/shop/card.css': '.card { color: var(--acme-ink); }' });
const cfg = { products: { shop: { dir: 'apps/shop' } } };
// The record is written with the card in it, then the product writes one more rule.
const then = async (rule) => {
  const dir = system('Not for new work, use {acme.text}');
  await tokenLeaving(dir, cfg, { record: 'first', today: '2026-05-01' });
  mkdirSync(dirname(join(dir, 'apps/shop/late.css')), { recursive: true });
  writeFileSync(join(dir, 'apps/shop/late.css'), rule);
  return tokenLeaving(dir, cfg);
};

export const proofs = {
  'token-leaving.mjs:token-leaving-new-use': { planted: () => then('.late { background: var(--acme-ink); }'), clean: () => then('.late { background: var(--acme-text); }') },
  'token-leaving.mjs:token-leaving-no-replacement': { planted: () => tokenLeaving(system('Not for new work'), cfg), clean: () => tokenLeaving(system('Not for new work, use {acme.text}'), cfg) },
};
