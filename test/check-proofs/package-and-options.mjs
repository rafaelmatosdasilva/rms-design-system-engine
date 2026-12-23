// The published package as a product receives it (package-check.mjs), and an option typed wider than the code answers to
// (open-options.mjs). Each is planted in a small package or component, beside one that is right.
import { packageFindings } from '../../lib/package-check.mjs';
import { openOptions } from '../../lib/open-options.mjs';
import { textComponentApi } from '../../lib/component-source.mjs';

const pack = (files, pkg = {}, more = {}) => packageFindings({ name: '@acme/ds', pkg: { exports: { '.': './dist/index.js' }, ...pkg }, files: Object.keys(files), read: (f) => files[f], ...more });
const chip = (type) => { const file = 'src/Chip.tsx', text = `interface ChipProps { size?: ${type} }\nconst SIZES = { s: 'a', m: 'b' };\nexport function Chip({ size = 'm' }: ChipProps) { return <b className={SIZES[size]} />; }`; return openOptions([{ name: 'chip', file, text, api: textComponentApi(file, text) }]); };

export const proofs = {
  'package-check.mjs:pack-no-file': {
    planted: () => pack({ 'dist/main.js': '' }),
    clean: () => pack({ 'dist/index.js': '' }),
  },
  'package-check.mjs:pack-no-types': {
    planted: () => pack({ 'dist/index.js': 'export const a = 1;' }, {}, { typed: true }),
    clean: () => pack({ 'dist/index.js': 'export const a = 1;', 'dist/index.d.ts': '' }, {}, { typed: true }),
  },
  'package-check.mjs:pack-dropped': {
    planted: () => pack({ 'dist/index.js': "import './chip.css';", 'dist/chip.css': '' }, { sideEffects: false }),
    clean: () => pack({ 'dist/index.js': "import './chip.css';", 'dist/chip.css': '' }, { sideEffects: ['*.css'] }),
  },
  'package-check.mjs:pack-own-copy': {
    planted: () => pack({ 'dist/index.js': "import { h } from 'vue';" }, { dependencies: { vue: '^3.5.0' } }),
    clean: () => pack({ 'dist/index.js': "import { h } from 'vue';" }, { peerDependencies: { vue: '^3.5.0' } }),
  },
  'package-check.mjs:pack-repo-only': {
    planted: () => pack({ 'dist/index.js': "import { cx } from '@/utils/cx';" }),
    clean: () => pack({ 'dist/index.js': "import { cx } from './cx.js';", 'dist/cx.js': '' }),
  },
  'open-options.mjs:open-option': { planted: () => chip('string'), clean: () => chip("'s' | 'm'") },
};
