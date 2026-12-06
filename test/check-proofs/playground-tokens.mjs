// Try components in a playground (playground-tokens.mjs): the tokens a Playground lists behind its drawing, held to
// the tokens the drawing reads. A small page built like a component's page in the control center (a menu link, the
// component's section with its drawing and its tokens list): planted, the list names a token the drawing never reads
// and shows a value a token sets as bare; clean, the same list naming the tokens the rule uses.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPages } from '../../lib/control-center-render.mjs';
import { tempDir } from '../helpers.mjs';

const STYLE = `:root{--chip-bg:#0a6c74;--chip-pad:9px;--chip-quiet:#3a3a8c}body{margin:0;font:16px sans-serif}nav,section{padding:20px}
.chip{display:inline-block;background:var(--chip-bg);padding:var(--chip-pad);color:#fff}`;
const row = (label, value) => `<tr><td>${label}</td><td>${value}</td></tr>`;
const chip = (v, val) => `<span class="cc-pg-tok"><button type="button" data-tk-var="${v}">${v}</button><span>${val}</span></span>`;

const PLANTED = row('background', chip('--chip-quiet', '#0a6c74')) + row('padding', '9px');
const CLEAN = row('background', chip('--chip-bg', '#0a6c74')) + row('padding', chip('--chip-pad', '9px'));

const page = (rows) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Control center</title><style>${STYLE}</style></head>
<body><nav><a href="#c-chip">Chip</a></nav><section id="c-chip"><div class="pg-preview"><span class="chip">Chip</span></div>
<table class="pg-tokens"><thead><tr><th scope="col">Property</th><th scope="col">Value</th></tr></thead><tbody>${rows}</tbody></table></section></body></html>`;

const runs = {};
const kinds = (which) => (runs[which] ??= (async () => {
  const file = join(tempDir('proof-pg-tokens-'), 'index.html');
  writeFileSync(file, page(which === 'planted' ? PLANTED : CLEAN));
  const r = await checkPages(file, { widths: [{ name: 'Desktop', px: 1024 }], schemes: ['light'] });
  if (r.why) throw new Error(r.why);
  return r.pages.flatMap((p) => p.findings.map((f) => f.kind)).filter((k) => k.startsWith('token-'));
})());

export const proofs = Object.fromEntries(['token-moves-nothing', 'token-not-named']
  .map((k) => [`playground-tokens.mjs:${k}`, { planted: () => kinds('planted'), clean: () => kinds('clean') }]));
