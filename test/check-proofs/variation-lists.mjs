// Lint your codebase rules: what each variation may change (variation-lists.mjs). Each fault is planted in a small theme
// beside a clean one that differs only there.
import { cssSide, readVariations } from '../../lib/variation-lists.mjs';

const BASE = `:root { --acme-ink: #14161a; --acme-paper: #ffffff; --acme-space: 8px; --acme-text-body: var(--acme-ink); --acme-text-quiet: var(--acme-ink);
  --acme-surface-page: var(--acme-paper); --acme-gap: var(--acme-space); }`;
const run = (css, stated = null) => readVariations([cssSide([{ file: 'theme.css', text: `${BASE}\n${css}` }])], { stated });
const dark = (body) => run(`.dark { --acme-text-body: var(--acme-paper); --acme-surface-page: var(--acme-ink); ${body} }`);
const both = (order) => run('.dark { --acme-text-body: var(--acme-paper); } [data-brand="harbor"] { --acme-text-body: var(--acme-space-ink); }', { order });

export const proofs = {
  'variation-lists.mjs:variation-outside': { planted: () => run('[data-density="compact"] { --acme-gap: 4px; --acme-text-body: #333333; }'), clean: () => run('[data-density="compact"] { --acme-gap: 4px; }') },
  'variation-lists.mjs:variation-raw': { planted: () => dark('--acme-text-quiet: #88aaff;'), clean: () => dark('--acme-text-quiet: var(--acme-paper);') },
  'variation-lists.mjs:variation-repoints': { planted: () => dark('--acme-text-quiet: var(--acme-surface-page);'), clean: () => dark('--acme-text-quiet: var(--acme-text-body);') },
  'variation-lists.mjs:variation-renames': { planted: () => run('[data-brand="harbor"] { --acme-surfcae-page: #eeeeee; }'), clean: () => run('[data-brand="harbor"] { --acme-surface-page: #eeeeee; }') },
  'variation-lists.mjs:variation-order': { planted: () => both(['brand', 'mode']), clean: () => both(['mode', 'brand']) },
};
