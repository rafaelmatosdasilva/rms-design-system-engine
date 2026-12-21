// Lint your codebase rules: a team's own token files held to the W3C token format, DTCG 2025.10 (token-file-check.mjs), and
// the files a build writes from them held to what their source gives (built-token-check.mjs).
// Each rule is planted in one small file beside a clean one that differs only where the rule bites.
import { tokenFileFindings } from '../../lib/token-file-check.mjs';
import { builtTokenFindings } from '../../lib/built-token-check.mjs';

const BLUE = { colorSpace: 'srgb', components: [0, 0.4, 1] };
const SOURCE = [{ file: 'tokens/acme.tokens.json', text: JSON.stringify({ acme: { $type: 'color', blue: { $value: { ...BLUE, hex: '#0066ff' } } } }, null, 2) }];
const built = (value) => builtTokenFindings([{ file: 'dist/tokens.css', text: `/* Do not edit directly */\n:root {\n  --acme-blue: ${value};\n}\n` }], SOURCE);
const one = (tokens) => tokenFileFindings([{ file: 'acme.tokens.json', text: JSON.stringify(tokens, null, 2) }]);

export const proofs = {
  'token-file-check.mjs:token-file-name': {
    planted: () => one({ 'acme.blue': { $type: 'color', $value: BLUE } }),
    clean: () => one({ acmeBlue: { $type: 'color', $value: BLUE } }),
  },
  'token-file-check.mjs:token-file-property': {
    planted: () => one({ acme: { $kind: 'colours', blue: { $type: 'color', $value: BLUE } } }),
    clean: () => one({ acme: { $description: 'colours', blue: { $type: 'color', $value: BLUE } } }),
  },
  'token-file-check.mjs:token-file-clash': {
    planted: () => one({ acme: { blue: { $type: 'color', $value: BLUE, light: { $type: 'color', $value: BLUE } } } }),
    clean: () => one({ acme: { blue: { $type: 'color', $value: BLUE }, light: { $type: 'color', $value: BLUE } } }),
  },
  'token-file-check.mjs:token-file-ref': {
    planted: () => one({ acme: { $type: 'color', blue: { $value: BLUE }, fill: { $value: '{acme.bleu}' } } }),
    clean: () => one({ acme: { $type: 'color', blue: { $value: BLUE }, fill: { $value: '{acme.blue}' } } }),
  },
  'token-file-check.mjs:token-file-type': {
    planted: () => one({ acme: { blue: { $type: 'color', $value: BLUE }, gap: { $type: 'dimension', $value: '{acme.blue}' } } }),
    clean: () => one({ acme: { blue: { $type: 'color', $value: BLUE }, fill: { $type: 'color', $value: '{acme.blue}' } } }),
  },
  'token-file-check.mjs:token-file-shape': {
    planted: () => one({ acme: { blue: { $type: 'color', $value: '#0066ff' } } }),
    clean: () => one({ acme: { blue: { $type: 'color', $value: BLUE } } }),
  },
  'token-file-check.mjs:token-file-retired': {
    planted: () => one({ acme: { $type: 'color', blue: { $value: BLUE }, old: { $value: '{acme.blue}', $deprecated: true } } }),
    clean: () => one({ acme: { $type: 'color', blue: { $value: BLUE }, old: { $value: '{acme.blue}', $deprecated: 'use {acme.blue}' } } }),
  },
  'built-token-check.mjs:built-token-edited': {
    planted: () => built('#ff0000'),
    clean: () => built('#0066FF'),
  },
};
