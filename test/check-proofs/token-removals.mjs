// Lint your codebase rules: a token taken out, or its deprecation changed, since the last release (token-removals.mjs).
// Each is planted in a small repository of its own with one release tagged, beside a clean one that differs only there.
import { systemWithRelease, file } from '../token-removals-helpers.mjs';
import { tokenRemovals } from '../../lib/token-removals.mjs';

const run = async (before, after, more = {}) => tokenRemovals(systemWithRelease(before, after, more), more.cfg ?? {}, { today: '2026-06-01' });
const OLD = { old: { $value: '{acme.blue}', $deprecated: 'use {acme.blue}' } };
const contract = (state) => ({ 'contracts/chip.contract.json': JSON.stringify({ ...(state ? { status: { state } } : {}), anatomy: { root: { radiusToken: '{acme.chipRadius}' } } }) });

export const proofs = {
  'token-removals.mjs:token-removed': { planted: () => run(file({ gone: {} }), file({})), clean: () => run(file(OLD), file({})) },
  'token-removals.mjs:token-removed-early': {
    planted: () => run(file(OLD), file({}), { cfg: { deprecatedFor: '1 year' } }),
    clean: () => run(file(OLD), file({}), { cfg: { deprecatedFor: '1 month' } }),
  },
  'token-removals.mjs:token-deprecated-one-mode': {
    planted: () => run(file({}), { ...file(OLD, 'light'), ...file({ old: {} }, 'dark') }),
    clean: () => run(file({ old: {} }), { ...file(OLD, 'light'), ...file(OLD, 'dark') }),
  },
  'token-removals.mjs:token-restored-silently': { planted: () => run(file(OLD), file({ old: {} })), clean: () => run(file(OLD), file({ old: { $deprecated: false } })) },
  'token-removals.mjs:token-born-deprecated': { planted: () => run(file({}), file(OLD)), clean: () => run(file({}), file({ fresh: {} })) },
  'token-removals.mjs:token-of-deprecated': {
    planted: () => run(file({ chipRadius: {} }), { ...file({ chipRadius: {} }), ...contract('deprecated') }),
    clean: () => run(file({ chipRadius: {} }), { ...file({ chipRadius: {} }), ...contract(null) }),
  },
};
