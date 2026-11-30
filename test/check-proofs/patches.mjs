// Lint your codebase rules: a patch the engine hands back, tried before it is offered (patch-proof.mjs). Its findings
// are the line a run says, so each check is named here by a label, and a refused patch is mapped to it.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { offered } from '../../lib/patch-proof.mjs';
import { tempDir } from '../helpers.mjs';

const DIFF = '--- a/src/tile.css\n+++ b/src/tile.css\n@@ -1,3 +1,3 @@\n .tile {\n-  color: #333333;\n+  color: var(--acme-text);\n   padding: 8px;\n';
const project = (colour) => {
  const dir = tempDir('proof-patch-');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src/tile.css'), `.tile {\n  color: ${colour};\n  padding: 8px;\n}\n`);
  return dir;
};
const label = (o, kind) => (o.offer ? [] : [kind]);
const fixedWhen = (holds) => (read) => (read('src/tile.css').includes(holds) ? [] : [`src/tile.css does not hold ${holds}`]);

export const proofs = {
  'patch-proof.mjs:patch-does-not-apply': {
    planted: () => label(offered(project('#444444'), DIFF), 'patch-does-not-apply'),
    clean: () => label(offered(project('#333333'), DIFF), 'patch-does-not-apply'),
  },
  'patch-proof.mjs:patch-leaves-finding': {
    planted: () => label(offered(project('#333333'), DIFF, { recheck: fixedWhen('var(--acme-surface)') }), 'patch-leaves-finding'),
    clean: () => label(offered(project('#333333'), DIFF, { recheck: fixedWhen('var(--acme-text)') }), 'patch-leaves-finding'),
  },
};
