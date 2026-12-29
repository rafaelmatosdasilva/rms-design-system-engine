// What the control center's own pages list, held to what the system has: every theme on the Themes page, every product and
// every component in the theme editor, something in each panel the editor opens, and where Activity's history begins. A list
// that leaves one out, with nothing said, reads as if the system did not have it.
//
//   LIST_KINDS             the kinds of fault
//   listsExpression(page)  → an expression for that page's own window, giving [{ kind, where, ... }], null for a page with none
//   listLine(finding)      → the finding in words
//   noteLists(findings)    what the pages read were found with, counted (check-fires.mjs)
import { noteFired } from './check-fires.mjs';

export const LIST_KINDS = ['themeleftout', 'productleftout', 'componentleftout', 'editorempty', 'historyunsaid'];

const D = `const D = self.CC_DATA || (self.CC_DATA_JSON ? JSON.parse(self.CC_DATA_JSON) : document.getElementById('cc-data') ? JSON.parse(document.getElementById('cc-data').textContent) : {}), CC = self.CC || {}, out = [];
  const flat = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, n = 60) => { for (let i = 0; i < n; i++) { const v = f(); if (v) return v; await wait(50); } return null; };`;
const OPENED = 12, OPEN_MS = 8000;   // how many of the editor's components are opened, spread over its list, and for how long at most

const THEMES = `(async () => {
  ${D}
  // A colour choice that is a set of themes, with no brand beside it: the page has each one, by the name the menu gives it.
  const ax = !((D.brands || {}).list || []).length && (D.modes || []).filter((a) => a.colour && a.kind === 'themes')[0];
  const cards = [...document.querySelectorAll('#themes [data-th-card] .cc-cgrid-name a')].map((e) => flat(e.textContent));
  if (ax && ax.values.length > 1) for (const v of ax.values) if (!v.notInCode && !cards.includes(flat(v.label))) out.push({ kind: 'themeleftout', where: v.label });
  if (!CC.themes || !CC.themes.make) return out;
  CC.themes.make('scratch');
  const panel = await until(() => { const p = document.getElementById('cc-theme-panel'); return p && p.querySelector('#cc-te-show') && p.querySelector('[data-te-view="comp"]') && p; });
  if (!panel) return out;
  try {
    const shown = [...panel.querySelectorAll('#cc-te-show option')].map((o) => flat(o.textContent));
    for (const p of D.productList || []) if (!shown.includes(flat(p.name))) out.push({ kind: 'productleftout', where: p.name });
    const list = async () => { const b = panel.querySelector('[data-te-view="comp"]'); if (b) b.click(); return (await until(() => { const l = [...panel.querySelectorAll('.cc-te-comp')]; return l.length && l; }, 40)) || []; };
    await wait(600);
    let rows = await list();
    const names = rows.map((b) => flat(b.textContent)), drawn = (CC.components || D.components || []).filter((c) => c.markup || (c.renders || []).some((r) => r && r.markup));
    for (const c of drawn) if (!names.includes(flat(c.name))) out.push({ kind: 'componentleftout', where: c.name });
    const blank = () => { const c = [...panel.querySelectorAll('.pg-controls')].filter((e) => e.getClientRects().length).pop(); return !!c && !c.textContent.trim() && !c.querySelector('input,select,button'); };
    const step = Math.max(1, Math.floor(rows.length / ${OPENED}));
    for (let i = 0, end = Date.now() + ${OPEN_MS}; i < rows.length && Date.now() < end; i += step) {
      const b = rows[i], name = b.textContent.trim(); b.click(); await wait(60);
      if (blank()) out.push({ kind: 'editorempty', where: name });
      const back = panel.querySelector('[data-tok-done]'); if (back) back.click(); await wait(30);
      rows = await list(); if (!rows.length) break;
    }
    // A text of the preview's own, clicked: what opens has something in it.
    const frame = panel.querySelector('iframe'), doc = (() => { try { return frame && frame.contentDocument; } catch { return null; } })(), text = doc && doc.querySelector('.cc-te-s-type p');
    if (text) { text.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: doc.defaultView })); await wait(60); if (blank()) out.push({ kind: 'editorempty', where: 'the preview\\u2019s text' }); }
  } finally { const x = panel.querySelector('[data-ts="cancel"]'); if (x) x.click(); await wait(100); location.hash = '#themes'; }
  return out;
})()`;

const HISTORY = `(async () => {
  ${D}
  const h = D.historyStart, note = document.querySelector('#history [data-history-start]');
  if (h && h.why && !(note && note.getClientRects().length)) out.push({ kind: 'historyunsaid', where: String(h.at || '').slice(0, 10) });
  return out;
})()`;

export const listsExpression = (page) => (page === 'themes' ? THEMES : page === 'history' ? HISTORY : null);

export function listLine(f) {
  if (f.kind === 'themeleftout') return `the theme menu has ${f.where} and the Themes page does not list it`;
  if (f.kind === 'productleftout') return `the theme editor's Preview menu leaves out ${f.where}, with no reason given`;
  if (f.kind === 'componentleftout') return `the theme editor's Components list leaves out ${f.where}, which its preview draws`;
  if (f.kind === 'editorempty') return `the theme editor opens an empty panel for ${f.where}`;
  return `Activity starts on ${f.where}, where this copy of the repository begins, and does not say so`;
}

export const noteLists = (found) => noteFired('page-lists.mjs', found, { kinds: LIST_KINDS });
