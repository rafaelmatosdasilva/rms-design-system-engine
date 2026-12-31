// Publish a living control center: its own pages drawn and read for what only a drawn page shows (control-center-render.mjs).
// A small page built like the control center (a menu of addresses, a section a page) with one of each fault planted on
// the page its menu opens, and the same page with each mended. The page is opened, its menu followed, and each page read
// at each width, light and dark, as a built control center's are.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPages } from '../../lib/control-center-render.mjs';
import { tempDir } from '../helpers.mjs';

const STYLE = `body{margin:0;font:16px sans-serif}nav{padding:8px}section{padding:20px}
.clip{overflow:hidden;width:200px;height:60px;margin:20px}.shadowed{box-shadow:0 8px 24px rgba(0,0,0,.4);margin:0}
.ringed{outline:3px solid #06c;outline-offset:2px;margin:0}
.rounded{border-radius:16px;overflow:visible;width:200px;height:80px;background:#eee;margin:20px}.square{width:200px;height:40px;background:#c00}
.over{position:relative;height:40px;margin:20px}.over span{position:absolute;left:0;top:0;font-size:20px}
.missing{font-family:"Nowhere Sans Planted";font-size:18px}
.thin{height:14px;overflow:auto;line-height:20px}.thin div{height:200px}
.list{height:100vh;overflow:auto;overscroll-behavior:contain}.list div{height:2400px}
.stuck{position:sticky;top:0}.lost{color:var(--cc-planted-nowhere)}
.pale{color:#fcfcfc}.pg-preview{background:#fff;margin:20px}
.tall{height:1200px}.bar{position:fixed;left:0;right:0;bottom:0;height:120px;background:#fff}`;

const PLANTED = `<div class="clip"><div class="shadowed">Shadowed</div></div>
<div class="clip" style="height:56px"><button class="ringed">Ringed</button></div>
<div class="rounded"><div class="square">Square</div></div>
<div class="over"><span class="first">First words</span><span class="second">Second words</span></div>
<p class="missing">Planted words</p>
<div style="position:relative;height:40px"><button style="position:absolute;left:0;top:0;width:120px;height:32px">Save</button><button style="position:absolute;left:60px;top:0;width:120px;height:32px">Send</button></div>
<div class="thin"><div>Squeezed</div></div>
<div class="list"><div>Long list</div></div>
<div class="stuck">Stuck words</div>${'<div>Row words</div>'.repeat(200)}
<p class="lost">Lost</p>
<p class="pale">Pale words</p>
<div class="pg-preview" style="height:900px"><b>Shelf</b></div>
<div class="tall">Tall</div>
<p class="last">The last words</p>
<div class="bar">Bar</div>
<script>addEventListener('hashchange', () => { setTimeout(() => { throw new Error('the page broke as it opened'); }, 0); });</script>`;

const CLEAN = `<div style="margin:20px"><div class="shadowed">Shadowed</div></div>
<div style="margin:20px"><button class="ringed">Ringed</button></div>
<div class="rounded" style="overflow:hidden"><div class="square">Square</div></div>
<p>First words</p><p>Second words</p>
<p>Planted words</p>
<div class="stuck" style="background:#fff">Stuck words</div>${'<div>Row words</div>'.repeat(200)}
<p class="lost" style="--cc-planted-nowhere:#000">Lost</p>
<p class="pale" style="background:#222">Pale words</p>
<div class="pg-preview" style="height:900px;display:flex;align-items:center"><b style="height:420px">Shelf</b></div>
<p class="last">The last words</p>`;

const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Control center</title><style>${STYLE}</style></head>
<body><nav><a href="#overview">Overview</a></nav><section id="overview">${body}</section></body></html>`;

const runs = {};
const kinds = (which) => (runs[which] ??= (async () => {
  const file = join(tempDir('proof-cc-pages-'), 'index.html');
  writeFileSync(file, page(which === 'planted' ? PLANTED : CLEAN));
  const r = await checkPages(file, { widths: [{ name: 'Desktop', px: 1024 }], schemes: ['light'] });
  if (r.why) throw new Error(r.why);
  return r.pages.flatMap((p) => p.findings.map((f) => f.kind));
})());

export const proofs = Object.fromEntries(['clippedshadow', 'clippedring', 'cornerspill', 'textovertext', 'controlcover', 'fallbackfont', 'scrollsqueezed', 'scrolltrap', 'endhidden', 'pageerror', 'seenthrough', 'novalue', 'unread', 'emptystage']
  .map((k) => [`control-center-render.mjs:${k}`, { planted: () => kinds('planted'), clean: () => kinds('clean') }]));
