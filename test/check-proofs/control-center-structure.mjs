// Publish a living control center: the structure its own pages keep (page-structure.mjs) and every picture of its
// Components page (grid-pictures.mjs). A small page built like the control center, with a list page, the token map and
// the grid of components, one of each fault planted, and the same page with each mended.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GRID_KINDS } from '../../lib/grid-pictures.mjs';
import { STRUCTURE_KINDS } from '../../lib/page-structure.mjs';
import { checkPages } from '../../lib/control-center-render.mjs';
import { tempDir } from '../helpers.mjs';

const SHELF = 'flex:none;width:120px;height:40px;background:#246';
const tile = (name, style, inside = '') => `<div class="cc-cgrid-item"><div class="cc-cgrid-stage"><div class="cc-thumb-live" style="${style}">${inside}</div></div><span class="cc-cgrid-name">${name}</span></div>`;
const GOOD = tile('Tile', SHELF);
const BAD = [tile('Empty', 'flex:none;width:80px;height:20px'), tile('Cut', 'flex:none;width:120px;height:300px;background:#246'), tile('Tight', 'flex:none;width:120px;height:236px;background:#246'),
  tile('Off', SHELF + ';transform:translateX(40px)'), tile('Bare', 'flex:none', '<i style="display:block;width:60px;height:40px;background:#246"></i><button style="all:unset;display:block;width:40px;height:40px"></button>')].join('');
const SCORES = '<div class="cc-health-box">Scores</div>', FILTERS = '<div class="cc-todo-head">Filters</div>', TABLE = '<div class="pg-par-card">Table</div>';
const DATA = { components: [{ name: 'Tile' }], allVars: [{ figma: 'text/main', modes: ['Light'], values: ['#111111'], aliases: ['Raw/Ink'] }] };

const page = (bad) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Control center</title>
<style>body{margin:0;font:16px sans-serif}section{padding:20px}section:not(:target){display:none}.cc-cgrid{display:grid;grid-template-columns:repeat(3,300px)}.cc-cgrid-stage{height:240px;overflow:hidden;display:flex;align-items:center;justify-content:center}</style></head>
<body><nav><a href="#rules">Rules</a> <a href="#tokens">Tokens</a> <a href="#components">Components</a></nav>
<section id="rules"><h2>Rules</h2>${bad ? `<div class="pg-par-card" style="height:20px"></div>${FILTERS}` : SCORES + FILTERS + TABLE}</section>
<section id="tokens"><h2>Tokens</h2><button data-tk-view="map">Map</button><div class="cc-tk"><div class="cc-dep-col--all"><div class="cc-dep-node"><button data-dep="t:text/main">text/main</button>${bad ? '<span class="cc-dep-tag is-bad" title="Points at Raw/Ink">Leads nowhere</span>' : ''}</div></div></div></section>
<section id="components"><h2>Components</h2>${FILTERS}<button data-v="grid">Grid</button><div class="cc-overview-group"><div class="cc-cgrid">${GOOD}${bad ? BAD : ''}</div></div></section>
<script>window.CC_DATA = ${JSON.stringify(DATA)}; document.querySelectorAll('.cc-cgrid-stage').forEach((s) => { s.__cgridK = s.querySelector('.cc-thumb-live'); s.__cgridSize = 'set'; });</script></body></html>`;

const runs = {};
const kinds = (which) => (runs[which] ??= (async () => {
  const file = join(tempDir('proof-cc-structure-'), 'index.html');
  writeFileSync(file, page(which === 'planted'));
  const r = await checkPages(file, { widths: [{ name: 'Desktop', px: 1024 }], schemes: ['light'] });
  if (r.why) throw new Error(r.why);
  return r.pages.flatMap((p) => p.findings.map((f) => f.kind));
})());

const own = { planted: () => kinds('planted'), clean: () => kinds('clean') };
export const proofs = Object.fromEntries([...STRUCTURE_KINDS.map((k) => `page-structure.mjs:${k}`), ...GRID_KINDS.map((k) => `grid-pictures.mjs:${k}`)].map((id) => [id, own]));
