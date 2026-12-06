// Maintain usage guidelines: a page's example drawn by the system's own build (example-draw.mjs). The Vue fixture
// system with a component that throws for one value of a prop: the planted page's example writes that value.
import { cpSync, writeFileSync, symlinkSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageExamples, drawExamples, drawnFinding, doFindings } from '../../lib/example-draw.mjs';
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

// A Do drawn with the real component and checked where it is drawn: a tone of the component paints its words too faint
// to read. The planted page's Do writes it, the clean page's Do does not, and its Don't does, which is never held to it.
const FAINT = `<script setup lang="ts">\ndefineProps<{ tone?: 'plain' | 'faint' }>();\n</script>\n<template><span :style="{ color: tone === 'faint' ? '#d8d8d8' : '#1a1a1a', background: '#ffffff', fontSize: '16px' }">Saved to your list</span></template>\n`;
const checkDo = async (doTone) => {
  const dir = tempDir('proof-do-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  writeFileSync(join(dir, 'components', 'HbFaint.vue'), FAINT);
  symlinkSync(join(ENGINE, 'test', '.vue-tools', 'node_modules'), join(dir, 'node_modules'), 'dir');
  const page = { name: 'hbFaint', file: 'components/hb-faint.md', sections: [
    { title: 'Do', text: `\`\`\`vue\n<HbFaint tone="${doTone}" />\n\`\`\`` },
    { title: "Don't", text: '```vue\n<HbFaint tone="faint" />\n```' },
  ] };
  const ex = pageExamples([page], ['hbFaint']);
  const answers = await drawExamples(dir, JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), ex);
  return ex.flatMap((x) => doFindings(x, answers));
};

export const proofs = {
  'example-draw.mjs:drawn': { planted: () => check('broken'), clean: () => check('fine') },
  'example-draw.mjs:do-breaks': { planted: () => checkDo('faint'), clean: () => checkDo('plain') },
};
