// The structure of the control center's own pages, held on every system it is built for: each page's parts, all of them,
// in one order, a part left out only where the system has nothing for it, and a token never said to be two things at
// once. A system whose data the template did not expect used to lose a part, or gain a wrong word, with nobody told.
//
//   PAGE_PARTS                       page → [{ part, at, needs }], in the order they stand: at is its selector, needs the
//                                    data (an expression over D) that makes it due, none when it always is
//   STRUCTURE_KINDS                  the kinds of fault
//   structureExpression(page)        → an expression for that page's own window, giving [{ kind, where, ... }]
//   MAP_READS                        the same for the token map, opened first
//   structureLine(finding)           → the finding in words
//   noteStructure(findings)          what the pages read were found with, counted (check-fires.mjs)
import { noteFired } from './check-fires.mjs';

export const STRUCTURE_KINDS = ['partmissing', 'partorder', 'partempty', 'tokenclaim'];

const LIST = [{ part: 'scores', at: '.cc-health-box' }, { part: 'filters', at: '.cc-todo-head' }, { part: 'table', at: '.pg-par-card' }];
const HAS = (type) => `D.allVars && D.allVars.some((t) => t.type === '${type}')`;
// The system's text styles that have a size, Figma's or else its code's; how many sizes its variables give; and how many
// components with a round corner differ, each corner on each size of part once.
const STYLES = '((((D.tokens || {}).typography || []).filter((t) => t.size).length ? D.tokens.typography.filter((t) => t.size) : (D.typeFromCode || {}).styles) || [])';
const SIZES = `new Set(((l) => l.length ? l : (D.typeFromCode || {}).styles || [])(((D.tokens || {}).typography || []).filter((t) => t.size && t.size.var)).filter((t) => t.size && parseFloat(t.size.value) > 0).map((t) => parseFloat(t.size.value))).size`;
const ROUNDED = 'new Set(Object.entries(D.figmaShapes || {}).filter(([, s]) => s.rVar || s.rPx > 0).map(([n, s]) => { const h = (D.figmaHeights || {})[n] || s.h || 0; return (s.rPx ?? s.rVar) + ":" + (!h ? 0 : h <= 32 ? 1 : h <= 64 ? 2 : h <= 160 ? 3 : 4); })).size';
export const PAGE_PARTS = {
  status: [{ part: 'scores', at: '.cc-health-box' }, { part: 'list', at: '.cc-todo' }],
  rules: LIST, documentation: LIST,
  accessibility: [{ ...LIST[0], needs: 'false' }, ...LIST.slice(1)],   // its scores count criteria tested, and before any test has run there are none to count
  history: [{ part: 'filters', at: '.cc-todo-head' }, { part: 'list', at: '.pg-cards' }],
  identity: [
    { part: 'colours', at: '[data-bk-block="colours"]', needs: HAS('colour') }, { part: 'greys', at: '[data-bk-block="greys"]', needs: 'false' }, { part: 'status colours', at: '[data-bk-block="status"]', needs: 'false' },
    { part: 'values', at: '[data-bk-block="values"]', needs: HAS('colour') },
    // Corners compares shapes, so it takes three that differ (a corner, or the same one on a part of another size), and
    // type sets one size beside another, so it takes two.
    { part: 'corners', at: '[data-bk-block="corners"]', needs: `((${HAS('radius')}) || (D.radiiFromPackage || []).length) && ${ROUNDED} >= 3` },
    { part: 'type', at: '[data-bk-block="type"]', needs: `${SIZES} >= 2` },
    { part: 'motion', at: '[data-bk-block="motion"]', needs: 'D.motion && ((D.motion.durations || []).length || (D.motion.easings || []).length || D.motion.fromPackage)' },
    { part: 'layers', at: '[data-bk-block="depth"]', needs: 'D.depthLayers && (D.depthLayers.layers || []).length > 1' },
    { part: 'icon', at: '[data-bk-block="icon"]', needs: '(D.icons || []).length' },
  ],
  tokens: [{ part: 'tokens', at: '.cc-tk', needs: '(D.allVars || []).length' }],
  components: [{ part: 'filters', at: '.cc-todo-head', needs: '(D.components || []).length' }, { part: 'components', at: '.cc-overview-group', needs: '(D.components || []).length' }],
  typography: [{ part: 'family', at: '.cc-ty-family', needs: `${STYLES}.length && ((D.tokens.typeFamily || {}).value || (${STYLES}[0].family || {}).value || (D.typeFromCode || {}).family)` }, { part: 'styles', at: '.cc-ty-table', needs: `${STYLES}.length` }],
  iconography: [{ part: 'icons', at: '.cc-token-cards', needs: '(D.icons || []).length' }],
};
const COMPONENT = [{ part: 'title', at: 'h2' }, { part: 'areas', at: '.pg-areas' }, { part: 'area', at: '.pg-area' }];

const D = `const D = self.CC_DATA || (self.CC_DATA_JSON ? JSON.parse(self.CC_DATA_JSON) : document.getElementById('cc-data') ? JSON.parse(document.getElementById('cc-data').textContent) : {});`;

export function structureExpression(page) {
  const own = !page.startsWith('c-'), parts = own ? PAGE_PARTS[page] : COMPONENT;
  if (!parts) return '[]';
  const all = own ? [{ part: 'title', at: 'h2' }, ...parts] : parts;
  return `(() => {
    ${D}
    const page = ${JSON.stringify(page)}, root = document.getElementById(page), out = []; if (!root) return out;
    const seen = (e) => e.getClientRects().length > 0, title = [...root.querySelectorAll('h2')].filter(seen)[0], words = title && [...title.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim())[0], where = words ? words.nodeValue.trim() : title ? title.textContent.trim().slice(0, 40) : page;
    const parts = [${all.map((p) => `{ part: ${JSON.stringify(p.part)}, at: ${JSON.stringify(p.at)}, due: !!(${p.needs ?? 'true'}) }`).join(', ')}];
    // A page with nothing to show says so in its one empty state, in place of the parts that would stand on their own.
    const none = [...root.querySelectorAll('.cc-empty, .cc-page-none')].some((e) => seen(e) && !e.closest('.pg-par-card, .cc-tk, .cc-overview-group'));
    let last = null;
    for (const p of parts) {
      const e = [...root.querySelectorAll(p.at)].filter(seen)[0];
      if (!e) { if (p.due && !(none && p.part !== 'title')) out.push({ kind: 'partmissing', where, part: p.part }); continue; }
      const b = e.getBoundingClientRect();
      if (b.height < 1 || !(e.textContent.trim() || e.querySelector('svg, img, canvas, input') || /^(svg|img|canvas)$/i.test(e.tagName))) out.push({ kind: 'partempty', where, part: p.part });
      if (last && !last.e.contains(e) && (last.e.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING)) out.push({ kind: 'partorder', where, part: p.part, after: last.part });
      last = { e, part: p.part };
    }
    return out;
  })()`;
}

// The map of the tokens, each node held to what the page knows of its token: one said to lead nowhere has a mode with no
// value, and sorted by the most used, none that nothing reads stands before one something does.
export const MAP_READS = `(async () => {
  ${D}
  const go = document.querySelector('#tokens [data-tk-view="map"]'); if (!go) return [];
  go.click(); await new Promise((r) => setTimeout(r, 400));
  const by = new Map((D.allVars || []).map((t) => [t.figma || t.var, t])), out = [], names = new Set(by.keys());
  const nodes = [...document.querySelectorAll('#tokens .cc-dep-col--all .cc-dep-node')], id = (n) => { const b = n.querySelector('[data-dep], [data-dep-off]'); return b ? (b.getAttribute('data-dep') || b.getAttribute('data-dep-off')).slice(2) : ''; };
  for (const n of nodes) {
    if (!n.querySelector('.cc-dep-tag.is-bad')) continue;
    const t = by.get(id(n)), a = (t && t.aliases) || [], held = (i) => t.values && t.values[i] != null && t.values[i] !== '' && String(t.values[i]) !== String(a[i]);
    const loops = a.some((x, i) => x && names.has(x) && !held(i));
    if (t && !loops && a.every((x, i) => !x || held(i)) && !/Comes back/.test(n.querySelector('.cc-dep-tag.is-bad').title)) out.push({ kind: 'tokenclaim', where: id(n), says: 'nowhere' });
  }
  const used = nodes.map((n) => !n.classList.contains('is-unused')), lastUsed = used.lastIndexOf(true), first = used.indexOf(false);
  const sort = document.querySelector('#tokens [data-tk-chip="sort"], #tokens .cc-tk-filter');
  if (/Most used/.test((sort && sort.textContent) || 'Most used') && first >= 0 && first < lastUsed) out.push({ kind: 'tokenclaim', where: id(nodes[first]), says: 'order' });
  const back = document.querySelector('#tokens [data-tk-view=""]'); if (back) back.click();
  return out;
})()`;

export function structureLine(f) {
  if (f.kind === 'partmissing') return `${f.where} has no ${f.part}, though the system has something to show there`;
  if (f.kind === 'partempty') return `${f.where} has a place for its ${f.part} with nothing in it`;
  if (f.kind === 'partorder') return `${f.where} shows its ${f.part} before its ${f.after}, and every system shows them after`;
  return f.says === 'nowhere' ? `the token map says ${f.where} leads nowhere, and Figma gives its value in every mode` : `the token map sorts ${f.where}, which nothing reads, before tokens in use`;
}

export const noteStructure = (found) => noteFired('page-structure.mjs', found, { kinds: STRUCTURE_KINDS });
