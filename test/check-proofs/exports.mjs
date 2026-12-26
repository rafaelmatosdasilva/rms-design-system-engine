// Write component specs: each token export held to its format's rules and read back into the tokens (export-check.mjs).
// The clean case is every file one small system's export writes; each planted case is one of those files spoiled.
import { fromVariables } from '../../lib/token-exports.mjs';
import { filesFor, ALL } from '../../lib/token-export-run.mjs';
import { exportFindings } from '../../lib/export-check.mjs';

const VARS = [
  { figma: 'blue/500', var: '--blue-500', type: 'colour', collection: 'Primitives', modes: ['Value'], values: ['#2b5cff'] },
  { figma: 'brand/fill', var: '--brand-fill', type: 'colour', collection: 'Theme', modes: ['Light', 'Dark'], values: ['#2b5cff', '#88a9ff'], aliases: ['blue/500', null] },
  { figma: 'spacing/gap/s', var: '--spacing-gap-s', type: 'spacing', collection: 'Size', modes: ['Value'], values: ['4px'] },
];
const tokens = fromVariables(VARS, { name: 'Acme DS' }).tokens;
const files = () => filesFor(ALL, tokens, { name: 'Acme DS' }).files;
const spoil = (file, how) => { const all = files(); const f = all.find((x) => x.file === file); f.text = how(f.text); return exportFindings(tokens, all); };
const clean = () => exportFindings(tokens, files());

export const proofs = {
  'export-check.mjs:export-format': {
    planted: () => spoil('style-dictionary.json', (t) => { const d = JSON.parse(t); d.spacing.gap.s = '4px'; return JSON.stringify(d); }),
    clean,
  },
  'export-check.mjs:export-broken-ref': {
    planted: () => spoil('tokens.css', (t) => t.replace(':root {\n', ':root {\n  --acme-edge: var(--acme-nowhere);\n')),
    clean,
  },
  'export-check.mjs:export-lost': {
    planted: () => spoil('tokens-studio.json', (t) => { const d = JSON.parse(t); delete d.Size.spacing; return JSON.stringify(d); }),
    clean,
  },
  'export-check.mjs:export-changed': {
    planted: () => spoil('style-dictionary.json', (t) => { const d = JSON.parse(t); d.spacing.gap.s.value = '6px'; return JSON.stringify(d); }),
    clean,
  },
  'export-check.mjs:export-mode-lost': {
    planted: () => spoil('tokens.css', (t) => t.replace(/\n\[data-theme="dark"\] \{[^}]*\}\n/, '\n')),
    clean,
  },
  'export-check.mjs:export-unread': {
    planted: () => spoil('_tokens.scss', (t) => t.replace('$blue-500: #2b5cff;', '$blue-500: #NaNNaNNaN;')),
    clean,
  },
};
