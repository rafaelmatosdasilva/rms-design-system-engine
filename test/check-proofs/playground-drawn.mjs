// Try components in a playground (playground-drawn.mjs): a small page built like a component's page in the control
// center, its Playground answering as the real one does (sec._play): the drawing and its code for the options asked.
// Planted, two options set together lose one of them, and the code left out of the page's drawing draws less than the
// preview; Inspect's copy of it has lost its word, and a count it was given as words says NaN. Clean, the same chip drawn, written and copied whole.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPages } from '../../lib/control-center-render.mjs';
import { tempDir } from '../helpers.mjs';

const page = (planted) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Control center</title>
<style>body{margin:0;font:16px sans-serif}nav,section{padding:20px}.chip{display:inline-block;padding:8px;background:#0a6c74;color:#fff}.chip.l{padding:16px}.chip.on{background:#3a3a8c}</style></head>
<body><nav><a href="#c-chip">Chip</a></nav><section id="c-chip"><div class="pg-preview"></div></section><script>
const pv = document.querySelector('.pg-preview'), planted = ${planted};
const mark = (s, on) => '<span class="chip' + (s === 'l' ? ' l' : '') + (on ? ' on' : '') + '">Chip' + (planted ? ' 1–NaN' : '') + '</span>';
const props = [{ label: 'size', type: 'VARIANT', default: 's', options: [{ label: 's' }, { label: 'l' }] }, { label: 'on', type: 'BOOLEAN', default: false }];
const c = { name: 'chip', cls: 'chip', markup: mark('s'), controls: props, renders: [{ label: 'default', props: { size: 's', on: false }, markup: mark('s') }], pairs: [{ label: 'size l + on', props: { size: 'l', on: true }, markup: mark('l', true) }] };
const at = (set) => { const s = set.size || 's', on = !!set.on; pv.innerHTML = mark(s, planted && s === 'l' ? false : on); return { el: pv.firstElementChild, tag: false, syntax: 'html', code: planted && on ? mark(s, false) : pv.innerHTML }; };
document.getElementById('c-chip')._play = { c, props, fills: [], choices: () => [], start: (p) => p.default, off: () => [], at, inspected: () => { const live = pv.firstElementChild, el = live.cloneNode(true); if (planted) el.textContent = ''; return { live, el, layers: 1 }; }, back: () => at({}) };
at({});
</script></body></html>`;

const runs = {};
const kinds = (which) => (runs[which] ??= (async () => {
  const file = join(tempDir('proof-pg-drawn-'), 'index.html');
  writeFileSync(file, page(which === 'planted'));
  const r = await checkPages(file, { widths: [{ name: 'Desktop', px: 1024 }], schemes: ['light'] });
  if (r.why) throw new Error(r.why);
  return r.pages.flatMap((p) => p.findings.map((f) => f.kind)).filter((k) => /-as-drawn$|^words-no-value$/.test(k));
})());

export const proofs = Object.fromEntries(['pair-not-as-drawn', 'code-not-as-drawn', 'inspect-not-as-drawn', 'words-no-value']
  .map((k) => [`playground-drawn.mjs:${k}`, { planted: () => kinds('planted'), clean: () => kinds('clean') }]));
