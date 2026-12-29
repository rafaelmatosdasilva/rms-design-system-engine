// Publish a living control center: its own pages as a phone shows them (phone-page.mjs). A small page built like the
// control center with one of each fault planted, and the same page with each mended.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHONE_KINDS } from '../../lib/phone-page.mjs';
import { checkPages } from '../../lib/control-center-render.mjs';
import { tempDir } from '../helpers.mjs';

const ARROW = '<span class="cc-cell-acts"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 8h10"/></svg></span>';
const row = (bad, n) => `<tr class="cc-row-open"><td><span class="cut">${bad ? 'Contrast of the text on its own ground, in every state' : `Rule ${n}`}</span></td><td class="crit" ${bad ? 'hidden' : ''}>Criterion ${n}</td><td>${bad ? '' : ARROW}</td></tr>`;
const page = (bad) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Control center</title>
<style>body{margin:0;font:16px sans-serif}section{padding:60px 12px 900px}section:not(:target){display:none}#cc-menu{position:fixed;left:12px;top:8px;width:40px;height:40px;padding:0}
h2{position:absolute;margin:0;font-size:20px;line-height:24px;left:${bad ? 20 : 64}px;top:16px}.cut{display:block;width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.list{position:absolute;left:12px;width:200px;background:#eee}.list[hidden]{display:none}.cc-dd-find{height:30px;margin-bottom:${bad ? -20 : 0}px;position:relative}.strip{display:flex;width:200px;overflow:hidden;white-space:nowrap${bad ? '' : ';mask-image:linear-gradient(to right,#000 80%,transparent)'}}.strip b{flex:none;padding:0 12px}.cc-thumb-live{width:${bad ? 200 : 320}px;overflow:hidden}.cc-thumb-live i{display:block;width:320px}.cc-chips{padding-left:${bad ? 12 : 0}px}.tiles{height:40px}.cc-swipe-dots{height:8px;margin:${bad ? '32px 0 60px' : '16px 0 24px'}}.next{border-top:1px solid}</style></head>
<body><nav><a href="#rules">Rules</a></nav><button id="cc-menu">Menu</button>
<section id="rules"><h2>Rules</h2><div class="cc-health-box">Scores</div><div class="cc-todo-head"><button class="cc-chip--menu" aria-controls="l" aria-expanded="false">Area</button><div class="list" id="l" hidden><div class="cc-dd-find"><input aria-label="Find"></div><div role="option">All</div></div></div>
<div><div class="cc-chips"><button style="border:0;padding:0">Source</button></div></div><div><div class="tiles"><div class="cc-health-tile" style="height:40px">One</div></div><div class="cc-swipe-dots"></div><div class="next">Next</div></div>
<div class="pg-par-card"><table><tbody>${[1, 2, 3, 4].map((n) => row(bad, n)).join('')}</tbody></table></div>${bad ? '<p style="width:500px">Longer than the screen</p>' : '<p>Whole</p>'}
<div class="strip"><b>One value</b><b>Another value</b><b>A third value</b><b>A fourth value</b></div><div class="cc-cgrid-item"><div class="cc-cgrid-stage"><div class="cc-thumb-live"><i>Search</i></div></div>Bar</div></section>
<script>document.querySelector('.cc-chip--menu').onclick = (e) => { const l = document.getElementById('l'); l.hidden = !l.hidden; e.target.setAttribute('aria-expanded', String(!l.hidden)); ${bad ? "if (!l.hidden) l.querySelector('input').focus();" : ''} };</script></body></html>`;

const runs = {};
const kinds = (which) => (runs[which] ??= (async () => {
  const file = join(tempDir('proof-cc-phone-'), 'index.html');
  writeFileSync(file, page(which === 'planted'));
  const r = await checkPages(file, { widths: [{ name: 'Phone', px: 390 }], schemes: ['light'] });
  if (r.why) throw new Error(r.why);
  return r.pages.flatMap((p) => p.findings.map((f) => f.kind));
})());

const own = { planted: () => kinds('planted'), clean: () => kinds('clean') };
export const proofs = Object.fromEntries(PHONE_KINDS.map((k) => [`phone-page.mjs:${k}`, own]));
