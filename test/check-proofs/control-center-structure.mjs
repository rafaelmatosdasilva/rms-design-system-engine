// Publish a living control center: the structure its own pages keep (page-structure.mjs) and every picture of its
// Components page (grid-pictures.mjs), and the icons and the type samples as drawn (foundation-pictures.mjs). A small page
// built like the control center, with a list page, the token map, the grid of components, the icons and the text styles, one of each fault planted, and the same page with each mended.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FOUNDATION_KINDS } from '../../lib/foundation-pictures.mjs';
import { GRID_KINDS } from '../../lib/grid-pictures.mjs';
import { LIST_KINDS } from '../../lib/page-lists.mjs';
import { STRUCTURE_KINDS } from '../../lib/page-structure.mjs';
import { checkPages } from '../../lib/control-center-render.mjs';
import { tempDir } from '../helpers.mjs';

const SHELF = 'flex:none;width:120px;height:40px;background:#246';
const tile = (name, style, inside = '') => `<div class="cc-cgrid-item"><div class="cc-cgrid-stage"><div class="cc-thumb-live" style="${style}">${inside}</div></div><span class="cc-cgrid-name">${name}</span></div>`;
const GOOD = tile('Tile', SHELF);
const BAD = [tile('Empty', 'flex:none;width:80px;height:20px'), tile('Cut', 'flex:none;width:120px;height:300px;background:#246'), tile('Tight', 'flex:none;width:120px;height:236px;background:#246'),
  tile('Off', SHELF + ';transform:translateX(40px)'), tile('Bare', 'flex:none', '<i style="display:block;width:60px;height:40px;background:#246"></i><button style="all:unset;display:block;width:40px;height:40px"></button>'),
  tile('Lost', SHELF, '<img src="" alt="A cover">'), tile('Covered', SHELF + ';position:relative', '<b style="position:absolute;left:20px;top:8px">Kenning</b><i style="position:absolute;left:0;top:0;width:40px;height:40px;background:#a30"></i>')].join('');
const SCORES = '<div class="cc-health-box">Scores</div>', FILTERS = '<div class="cc-todo-head">Filters</div>', TABLE = '<div class="pg-par-card">Table</div>';
const chip = (id, px, fill) => `<div class="icon-chip"><svg width="${px}" height="${px}" style="color:#111;fill:${fill}"><use href="#${id}"/></svg><span class="color-chip-value">${id}</span></div>`;
const SHEET = '<svg style="display:none"><symbol id="buoy" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></symbol><symbol id="rope" viewBox="0 0 24 24"><path fill="#b00" d="M2 2h20v20H2z"/></symbol></svg>';
const styles = (px, cols) => `<div class="cc-ty-table"><table style="width:100%"><thead><tr><th>Style</th><th>Preview</th><th>Size</th>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody><tr><td>display</td><td class="cc-ty-sample"><div><span style="display:block;width:300px;overflow:hidden;white-space:nowrap;font-size:${px}px">The quick brown fox</span></div></td><td>${px}px</td>${cols.map(() => '<td>1</td>').join('')}</tr></tbody></table></div>`;
const DATA = { components: [{ name: 'Tile', markup: '<i>Tile</i>' }], productList: [{ key: 'harbour', name: 'Harbour shop' }], historyStart: { at: '2026-03-02T09:00:00Z', why: 'shallow' }, modes: [{ label: 'Theme', colour: true, kind: 'themes', values: [{ label: 'Paper' }, { label: 'Slate' }] }], allVars: [{ figma: 'text/main', modes: ['Light'], values: ['#111111'], aliases: ['Raw/Ink'] }] };

// A theme editor in small: a menu of products, a list of components, and what opens for one.
const EDITOR = (bad) => `window.CC = { themes: { make() {
  const p = document.createElement('div'); p.id = 'cc-theme-panel'; document.body.append(p);
  const comps = ${JSON.stringify(bad ? ['Shelf'] : ['Shelf', 'Tile'])};
  const draw = (open) => { p.innerHTML = '<select id="cc-te-show" aria-label="Preview"><option>Components</option>${bad ? '' : '<option disabled>Harbour shop</option>'}</select><button data-te-view="comp">Components</button><button data-ts="cancel">Cancel</button><div class="pg-controls" style="min-height:20px">' + (open ? (${bad} ? '' : 'Its colour') : comps.map((c) => '<button class="cc-te-comp">' + c + '</button>').join('')) + '</div>' + (open ? '<button data-tok-done>Back</button>' : ''); };
  draw();
  p.addEventListener('click', (e) => { if (e.target.matches('.cc-te-comp')) draw(true); else if (e.target.matches('[data-tok-done], [data-te-view]')) draw(); else if (e.target.matches('[data-ts]')) p.remove(); });
} } };`;
const cards = (names) => names.map((n) => `<div data-th-card><span class="cc-cgrid-name"><a href="#visuals">${n}</a></span></div>`).join('');

const page = (bad) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Control center</title>
<style>body{margin:0;font:16px sans-serif}section{padding:20px}section:not(:target){display:none}.cc-cgrid{display:grid;grid-template-columns:repeat(3,300px)}.cc-cgrid-stage{height:240px;overflow:hidden;display:flex;align-items:center;justify-content:center}</style></head>
<body><nav><a href="#rules">Rules</a> <a href="#tokens">Tokens</a> <a href="#components">Components</a> <a href="#iconography">Iconography</a> <a href="#typography">Typography</a> <a href="#visuals">Visuals</a> <a href="#themes">Themes</a> <a href="#history">Activity</a></nav>${SHEET}
<section id="rules"><h2>Rules</h2>${bad ? `<div class="pg-par-card" style="height:20px"></div>${FILTERS}` : SCORES + FILTERS + TABLE}</section>
<section id="tokens"><h2>Tokens</h2><button data-tk-view="map">Map</button><div class="cc-tk"><div class="cc-dep-col--all"><div class="cc-dep-node"><button data-dep="t:text/main">text/main</button>${bad ? '<span class="cc-dep-tag is-bad" title="Points at Raw/Ink">Leads nowhere</span>' : ''}</div></div></div></section>
<section id="components"><h2>Components</h2>${FILTERS}<button data-v="grid">Grid</button><div class="cc-overview-group"><div class="cc-cgrid">${GOOD}${bad ? BAD : ''}</div></div></section>
<section id="iconography"><h2>Iconography</h2><div class="cc-token-cards">${chip('buoy', 24, bad ? '#000' : 'currentColor')}${chip('rope', bad ? 192 : 24, '#000')}</div></section>
<section id="typography"><h2>Typography</h2>${styles(120, bad ? ['Weight'] : [])}</section>
<section id="visuals"><h2>Visuals</h2><svg viewBox="0 0 600 600" width="300" height="300"><svg class="cc-bk-lens-icon" width="583" height="583" viewBox="0 0 24 24"><mask id="thin" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path d="M4 12h16" stroke="#fff" stroke-width="2"/>${bad ? '<path d="M3 12h18" stroke="#000" stroke-width="3"/>' : ''}</mask><g mask="url(#thin)"><path d="M4 12h16" stroke="#111" stroke-width="2"/></g></svg></svg></section>
<section id="themes"><h2>Themes</h2>${cards(bad ? ['Paper'] : ['Paper', 'Slate'])}</section>
<section id="history"><h2>Activity</h2>${FILTERS}<div class="pg-cards">A change</div>${bad ? '' : '<p data-history-start>Activity starts on 2 March 2026, where this copy of the repository begins.</p>'}</section>
<script>${EDITOR(bad)} window.CC_DATA = ${JSON.stringify(DATA)}; document.querySelectorAll('.cc-cgrid-stage').forEach((s) => { s.__cgridK = s.querySelector('.cc-thumb-live'); s.__cgridSize = 'set'; });</script></body></html>`;

const runs = {};
const kinds = (which) => (runs[which] ??= (async () => {
  const file = join(tempDir('proof-cc-structure-'), 'index.html');
  writeFileSync(file, page(which === 'planted'));
  const r = await checkPages(file, { widths: [{ name: 'Desktop', px: 1024 }], schemes: ['light'] });
  if (r.why) throw new Error(r.why);
  return r.pages.flatMap((p) => p.findings.map((f) => f.kind));
})());

const own = { planted: () => kinds('planted'), clean: () => kinds('clean') };
export const proofs = Object.fromEntries([...STRUCTURE_KINDS.map((k) => `page-structure.mjs:${k}`), ...LIST_KINDS.map((k) => `page-lists.mjs:${k}`), ...GRID_KINDS.map((k) => `grid-pictures.mjs:${k}`), ...FOUNDATION_KINDS.map((k) => `foundation-pictures.mjs:${k}`)].map((id) => [id, own]));
