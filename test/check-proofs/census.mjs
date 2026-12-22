// Lint your codebase rules: the census of values written by hand (raw-census.mjs), media query widths among them, and a
// CSS variable that comes back to itself (var-loops.mjs) or is set from one of another job (var-roles.mjs), and a var() fallback held to its token (var-fallbacks.mjs). Each is planted in a style written against one small theme.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { censusTokens, censusText, censusOf } from '../../lib/raw-census.mjs';
import { varLoops } from '../../lib/var-loops.mjs';
import { fallbackUses, fallbackFindings, tokenValues, themeModes } from '../../lib/var-fallbacks.mjs';
import { varRoles } from '../../lib/var-roles.mjs';
import { tempDir } from '../helpers.mjs';

const THEME = ':root {\n  --acme-ink: #222222;\n  --acme-space-s: 8px;\n  --acme-radius-m: 6px;\n  --acme-text-m: 16px;\n  --acme-fast: 150ms;\n  --acme-layer-modal: 40;\n  --acme-shadow-card: 0 1px 2px #0003;\n  --acme-breakpoint-md: 960px;\n}\n';
const tokens = () => censusTokens(THEME);
const fallback = (decl) => fallbackFindings(fallbackUses(`.acmeTile {\n  ${decl}\n}\n`), tokenValues([{ file: 'theme.css', text: THEME }], themeModes(THEME)));
const style = (decl) => censusText(`.acmeTile {\n  ${decl}\n}\n`, tokens());
const media = (width) => censusText(`@media (min-width: ${width}) {\n  .acmeTile { display: grid; }\n}\n`, tokens());

// A whole project, for what the census reads across files: the theme and a component's styles.
const project = (componentCss) => {
  const dir = tempDir('proof-census-');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src/theme.css'), THEME);
  writeFileSync(join(dir, 'src/tile.css'), componentCss);
  return censusOf(dir, { paths: { themeCSS: 'src/theme.css' } }).files.flatMap((f) => f.findings);
};

export const proofs = {
  'raw-census.mjs:colour': { planted: () => style('color: #222222;'), clean: () => style('color: var(--acme-ink);') },
  'raw-census.mjs:spacing': { planted: () => style('padding: 8px;'), clean: () => style('padding: var(--acme-space-s);') },
  'raw-census.mjs:radius': { planted: () => style('border-radius: 6px;'), clean: () => style('border-radius: var(--acme-radius-m);') },
  'raw-census.mjs:font size': { planted: () => style('font-size: 16px;'), clean: () => style('font-size: var(--acme-text-m);') },
  'raw-census.mjs:duration': { planted: () => style('transition: opacity 150ms;'), clean: () => style('transition: opacity var(--acme-fast);') },
  'raw-census.mjs:z-index': { planted: () => style('z-index: 40;'), clean: () => style('z-index: var(--acme-layer-modal);') },
  'raw-census.mjs:shadow': { planted: () => style('box-shadow: 0 1px 2px #0003;'), clean: () => style('box-shadow: var(--acme-shadow-card);') },
  'raw-census.mjs:breakpoint': { planted: () => media('900px'), clean: () => media('960px') },
  'raw-census.mjs:var loop': {
    planted: () => project(':root {\n  --acme-tile-bg: var(--acme-tile-edge);\n  --acme-tile-edge: var(--acme-tile-bg);\n}\n'),
    clean: () => project(':root {\n  --acme-tile-bg: var(--acme-tile-edge);\n  --acme-tile-edge: var(--acme-ink);\n}\n'),
  },
  'var-fallbacks.mjs:fallback': { planted: () => fallback('color: var(--acme-ink, #333333);'), clean: () => fallback('color: var(--acme-ink, #222222);') },
  'raw-census.mjs:role': {
    planted: () => project('.acmeTile {\n  --acme-tile-label: var(--acme-shadow-card);\n}\n'),
    clean: () => project('.acmeTile {\n  --acme-tile-label: var(--acme-ink);\n}\n'),
  },
  'var-roles.mjs:var-role': {
    planted: () => varRoles([{ file: 'src/theme.css', text: ':root { --color-surface-base: #fff; }' }, { file: 'src/tile.css', text: '.tile { --tile-label: var(--color-surface-base); }' }], { themeFiles: ['src/theme.css'] }),
    clean: () => varRoles([{ file: 'src/theme.css', text: ':root { --color-text-base: #111; }' }, { file: 'src/tile.css', text: '.tile { --tile-label: var(--color-text-base); }' }], { themeFiles: ['src/theme.css'] }),
  },
  'var-loops.mjs:var-loop': {
    planted: () => varLoops([{ file: 'src/theme.css', text: ':root { --a: var(--b); }\n[data-theme="dark"] { --b: var(--a); }' }]),
    clean: () => varLoops([{ file: 'src/theme.css', text: ':root { --a: var(--b); }\n[data-theme="dark"] { --b: #000; }' }]),
  },
};
