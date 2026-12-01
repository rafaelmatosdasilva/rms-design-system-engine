// Maintain usage guidelines: a page's example drawn by the system's own build (example-draw.mjs). The Vue fixture
// system with a component that throws for one value of a prop: the planted page's example writes that value.
import { cpSync, writeFileSync, symlinkSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageExamples, drawExamples, drawnFinding } from '../../lib/example-draw.mjs';
import { tempDir } from '../helpers.mjs';

const ENGINE = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const BOOM = `<script setup lang="ts">\nconst props = defineProps<{ mode?: 'fine' | 'broken' }>();\nif (props.mode === 'broken') throw new Error('it cannot draw broken');\n</script>\n<template><span class="hb-boom">Boom</span></template>\n`;
const check = async (mode) => {
  const dir = tempDir('proof-examples-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  writeFileSync(join(dir, 'components', 'HbBoom.vue'), BOOM);
  symlinkSync(join(ENGINE, 'test', '.vue-tools', 'node_modules'), join(dir, 'node_modules'), 'dir');
  const page = { name: 'hbBoom', file: 'components/hb-boom.md', sections: [{ title: 'Examples', text: `\`\`\`vue\n<HbBoom mode="${mode}" />\n\`\`\`` }] };
  const ex = pageExamples([page], ['hbBoom']);
  const answers = await drawExamples(dir, JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), ex);
  return ex.map((x) => drawnFinding(x, answers)).filter(Boolean);
};

export const proofs = {
  'example-draw.mjs:drawn': { planted: () => check('broken'), clean: () => check('fine') },
};
