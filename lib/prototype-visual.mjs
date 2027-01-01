// prototype-visual.mjs - a design review of the drawn page, before anyone sees it.
//
// The browser reads what the page shows (VISUAL_EXPRESSION); visualFindings judges it, the same way every time:
//   • alignment: the parts of a column start on one line (a component's own margin pushes one in);
//   • spacing rhythm: the space between the parts of one arrangement is the same, and the page uses few spacings;
//   • one main action: one part styled as the primary action in view (the system's primary component or option);
//   • hierarchy: the main heading is the largest text, each heading level smaller than the one above, every heading
//     larger or heavier than the text it heads;
//   • reading: a line of text no longer than about 90 characters;
//   • breathing room: two parts of an arrangement never touch.
// Each finding takes points off 10: the score says how far the page is from a reviewed one, and each line what to fix.
import { readFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { noteFired } from './check-fires.mjs';

// Part of what a page keeps out of sight (a closed menu, a bar clipped away until it is needed): see its readers.
export const OUT_OF_SIGHT_JS = `(e, root) => {
  for (let a = e; a && a !== root; a = a.parentElement) {
    const cs = getComputedStyle(a), r = a.getBoundingClientRect();
    if (cs.visibility === 'hidden' || cs.opacity === '0' || a.inert) return true;
    if (cs.display !== 'inline' && /hidden|clip/.test(cs.overflowX + cs.overflowY) && (r.width <= 2 || r.height <= 2)) return true;
    const poly = /^polygon\\((.*)\\)$/.exec(cs.clipPath); if (poly) { const at = poly[1].split(',').map((p) => p.trim().split(/\\s+/)); if ([0, 1].some((i) => at.every((p) => p[i] === at[0][i]))) return true; }
    if (/^inset\\((?:50|100)%/.test(cs.clipPath) || cs.clip === 'rect(0px, 0px, 0px, 0px)') return true;
  }
  return false;
}`;

// What the page shows, read in the browser: arrangements, headings, body text, primaries, long lines.
export const VISUAL_EXPRESSION = `(() => {
  const canvas = document.getElementById('pt-canvas');
  if (!canvas) return null;
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const nameOf = (e) => e.getAttribute('data-pt-component') || e.getAttribute('data-engine') || e.tagName.toLowerCase();
  const containers = [];
  for (const e of canvas.querySelectorAll('[data-pt-path]')) {
    const kids = [...e.children].filter((k) => k.hasAttribute('data-pt-path') && visible(k));
    if (kids.length < 2) continue;
    const cs = getComputedStyle(e);
    const row = cs.display.includes('flex') && cs.flexDirection.startsWith('row');
    const grid = cs.display.includes('grid');
    // A system component with a surface of its own (a background, a border): two of them meet edge to edge by design (a
    // panel on a status bar), never parts left without room.
    const surface = (k) => { if (!k.hasAttribute('data-pt-component')) return false; const s = getComputedStyle(k); const bg = !/^(transparent|rgba(0, 0, 0, 0))$/.test(s.backgroundColor); const edge = ['Top', 'Right', 'Bottom', 'Left'].some((x) => parseFloat(s['border' + x + 'Width']) > 0 && s['border' + x + 'Style'] !== 'none'); return bg || edge; };
    const boxes = kids.map((k) => { const r = k.getBoundingClientRect(); return { path: k.getAttribute('data-pt-path'), name: nameOf(k), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), surface: surface(k) }; });
    const gaps = [];
    if (!grid) for (let i = 1; i < boxes.length; i++) { const a = boxes[i - 1], b = boxes[i]; const same = row ? Math.abs(a.top - b.top) < (b.bottom - b.top) : true; if (same && !(a.surface && b.surface)) gaps.push(row ? b.left - a.right : b.top - a.bottom); }
    containers.push({ path: e.getAttribute('data-pt-path'), name: nameOf(e), engine: e.hasAttribute('data-engine'), row, grid, align: cs.alignItems, kids: boxes, gaps });
  }
  const texts = [];
  const w = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) {
    const el = n.parentElement; if (!el || !n.textContent.trim() || el.closest('svg, script, style') || !visible(el)) continue;
    const cs = getComputedStyle(el), h = el.closest('h1, h2, h3, h4, h5, h6');
    const r = document.createRange(); r.selectNodeContents(n);
    const lines = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size || 1;
    texts.push({ text: n.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60), chars: n.textContent.trim().length, size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400, level: h ? +h.tagName[1] : 0, lines, path: (el.closest('[data-pt-path]') || el).getAttribute('data-pt-path'), top: Math.round(r.getBoundingClientRect().top) });
  }
  const primaries = [...canvas.querySelectorAll('[data-pt-component]')].filter((e) => visible(e) && !e.closest('[data-pt-overlay]') && (/primary|cta/i.test(e.getAttribute('data-pt-component')) || [...e.classList].some((c) => /(^|[-_])(primary|cta)($|[-_])/i.test(c))))
    .map((e) => ({ path: e.getAttribute('data-pt-path'), name: e.getAttribute('data-pt-component'), text: (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40) }));
  return { width: canvas.getBoundingClientRect().width, containers, texts, primaries };
})()`;

// A state's page made from another (Orders shown with nothing found) that draws the very same picture at every width:
// the prop it gives changes nothing, and the state was never seen. → the page it is the same as, or null.
export function sameAsBase(file, pictures = []) {
  const own = basename(file).replace(/\.[^.]+$/, ''); let text; try { text = readFileSync(file, 'utf8'); } catch { return null; }
  const base = [...text.matchAll(/from\s+['"]\.\/([\w-]+)(?:\.\w+)?['"]/g)].map((m) => m[1]).find((n) => own.startsWith(n) && own !== n); if (!base) return null;
  const shot = pictures.filter((p) => basename(p).startsWith(`${own}@`)); if (!shot.length) return null;
  try { return shot.every((p) => readFileSync(p).equals(readFileSync(join(dirname(p), basename(p).replace(`${own}@`, `${base}@`))))) ? base : null; } catch { return null; }
}

export const sameStateFindings = (same) => noteFired('prototype-visual.mjs', same ? [{ kind: 'samestate', message: `this page draws exactly what ${same} does, so the state it is for is not on it: what it gives ${same} changes nothing. Look at the picture, and follow the prop to where it is lost (a field that answers with its own empty value when it first appears is a common one)` }] : []);

// A page written in code carries none of the canvas's marks, so what it shows is read from what is on screen: whether
// anything on it is a heading, how close each field stands to what follows it, and its long lines of text.
// What a page of several groups does with the room of a wide screen.
const SIDE_BY_SIDE = 'Give each group two columns there: its title, how it stands and its help on one side, its boxes on the other in a column as wide as they are, so nothing stops short and the page fills half the screen or more; one column on a phone';
export const PAGE_VISUAL_EXPRESSION = (selector) => `(() => {
  const box = document.querySelector(${JSON.stringify(selector)}); if (!box) return null;
  // Every element, inside the open shadow roots a custom element draws into too, and what a page draws outside its box.
  const TEXTS = 4;   // the walker's own number for text alone
  // Each once: on a Lit page the search already reaches into shadow roots, and one title was read as three.
  const deep = (root) => [...new Set([...root.querySelectorAll('*')].flatMap((e) => (e.shadowRoot ? [e, ...deep(e.shadowRoot)] : [e])))];
  // What is tapped may be faded out over the box drawn for it (a checkbox): only what holds it is asked.
  const away = ${OUT_OF_SIGHT_JS};
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' && !(e.parentElement && away(e.parentElement)); };
  // What an element says: its own words, those a page puts in its slot, or those its shadow root draws. A custom
  // element's button holds only a slot, and read as silent it was held to nothing.
  const wordsIn = (e) => (e.textContent || '').trim() || [...e.querySelectorAll('slot')].flatMap((x) => x.assignedNodes({ flatten: true })).map((n) => n.textContent || '').join(' ').trim() || [...((e.shadowRoot && e.shadowRoot.children) || [])].filter((x) => !x.matches('style, script')).map((x) => x.textContent || '').join(' ').trim();
  const words = (e) => wordsIn(e).replace(/\\s+/g, ' ');
  const titled = deep(document.body).some((e) => e.matches('h1, h2, h3, h4, h5, h6, [role=heading]') && !e.parentElement?.matches('#dse-harness') && seen(e) && (words(e) || e.querySelector('slot, img, svg')));
  // The part of the page an element belongs to. A page that is a custom element itself (a Lit page) holds its parts in
  // its own shadow root: climbing past it made every field and button of it one and the same, and nothing was held to another.
  const own = (box.querySelector('[data-dse-case]') || box).firstElementChild;
  const host = (e) => { let a = e; while (a.getRootNode() instanceof ShadowRoot && a.getRootNode().host !== own) a = a.getRootNode().host; return a; };
  const all = deep(box);
  const FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea, [role=combobox]';
  const fields = [...new Set(all.filter((e) => e.matches(FIELD) && seen(e)).map(host))];
  const CONTROL = 'input:not([type=hidden]), select, textarea, button, a[href], [role=combobox], [role=button]';
  const controls = [...new Set(all.filter((e) => e.matches(CONTROL) && seen(e)).map(host))];
  // Where what is seen of a part starts and ends: its words and its controls, never the empty room its box keeps.
  // A field that keeps its label inside its own box has its room there: it starts at its words (words alone).
  const ink = (part, alone = false) => {
    const at = alone ? [] : controls.filter((c) => part === c || part.contains(c)).map((c) => c.getBoundingClientRect());
    const w = document.createTreeWalker(part, TEXTS); let n;
    while ((n = w.nextNode())) { if (!n.textContent.trim() || !seen(n.parentElement)) continue; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width > 2) at.push(b); }
    return at.length ? { top: Math.min(...at.map((b) => b.top)), bottom: Math.max(...at.map((b) => b.bottom)) } : null;
  };
  const near = [];
  for (const f of fields) {
    if (f.closest('table, [role=grid], [role=listbox], [role=menu], [role=toolbar]')) continue;
    let item = f; while (item.parentElement && item !== box && item.parentElement !== box && fields.filter((x) => item.parentElement.contains(x)).length === 1) item = item.parentElement;
    let next = item.nextElementSibling; while (next && !seen(next)) next = next.nextElementSibling;
    if (!next || next.matches('table') || next.querySelector('table') || !controls.some((c) => next === c || next.contains(c))) continue;
    const a = item.getBoundingClientRect(), b = next.getBoundingClientRect();
    if (b.top < a.bottom - 2 || b.left >= a.right || b.right <= a.left) continue;   // beside it, or laid over it
    const from = ink(item), to = (fields.some((x) => next.contains(x)) && ink(next, true)) || ink(next); if (!from || !to) continue;
    const first = (e) => { const w = document.createTreeWalker(e, TEXTS); let n; while ((n = w.nextNode())) if (n.textContent.trim() && seen(n.parentElement)) return n.textContent.trim().replace(/\\s+/g, ' '); return ''; };
    const say = (e) => (first(e) || e.querySelector('[aria-label]')?.getAttribute('aria-label') || words(e) || e.tagName.toLowerCase()).slice(0, 30);
    near.push({ above: say(item), below: say(next), gap: Math.round(to.top - from.bottom), room: Math.round(b.top - a.bottom) });
  }
  const texts = [];
  for (const e of all) {
    if (e.closest('svg, script, style, table') || !seen(e)) continue;
    for (const n of e.childNodes) { if (n.nodeType !== 3 || n.textContent.trim().length <= 90) continue; const r = document.createRange(); r.selectNodeContents(n); const lines = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size || 1; texts.push({ text: n.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60), chars: n.textContent.trim().length, lines, level: e.closest('h1, h2, h3, h4, h5, h6') ? 1 : 0 }); }
  }
  // Words and fields against the window's edge: a bar that spans the page gives its own words room, so only what is
  // seen of a part is measured, and never what a part scrolls or clips inside itself.
  const wide = document.documentElement.clientWidth, edge = [], stretched = [], aside = [];
  const inside = (e, r) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll|hidden|clip/.test(s.overflowX)) { const b = a.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) return true; } } return false; };
  // What a panel over the page hides is not met there, so where it stands is not the page's margin.
  const under = (e, r) => { const x = Math.min(wide - 1, Math.max(0, r.left + r.width / 2)), y = r.top + r.height / 2; if (y < 0 || y >= innerHeight) return false; const top = document.elementFromPoint(x, y); if (!top || top === e || e.contains(top) || top.contains(e)) return false; for (let a = top; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return !a.contains(e); return false; };
  const atEdge = (e, r, said) => { if (r.width > 2 && !under(e, r) && r.right > 0 && r.left < wide && (r.left < 8 || r.right > wide - 8 || (r.bottom + scrollY > 0 && r.top + scrollY < 8 && !e.closest('header, nav, [role=banner], [role=navigation]'))) && !inside(e, r) && !e.closest('[data-missing]')) edge.push({ text: said.slice(0, 40), left: Math.round(r.left), right: Math.round(wide - r.right), room: Math.max(0, Math.round(Math.min(r.left, wide - r.right, r.top + scrollY))) }); };
  for (const e of all) {
    if (e.closest('svg, script, style') || !seen(e)) continue;
    for (const n of e.childNodes) { if (n.nodeType !== 3 || !n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); atEdge(e, r.getBoundingClientRect(), words(e)); }
  }
  for (const f of all.filter((e) => e.matches(FIELD) && seen(e))) {
    const r = f.getBoundingClientRect(), said = (f.labels?.[0]?.textContent || f.getAttribute('aria-label') || f.getAttribute('placeholder') || 'a field').trim().slice(0, 40);
    atEdge(f, r, said);
    if ((r.width > 800 || (r.width > 560 && f.matches('[type=password], [type=email], [type=tel], [type=date]'))) && !f.matches('textarea, [type=search], [role=searchbox]') && !f.closest('[role=search], [role=toolbar], table')) stretched.push({ text: said, width: Math.round(r.width) });
  }
  // A table's columns past the edge of what holds them: on a phone the amount and the status are the ones nobody sees.
  for (const t of all.filter((e) => e.matches('table, [role=table], [role=grid]') && seen(e))) {
    const heads = [...t.querySelectorAll('th, [role=columnheader]')].filter((h) => words(h) && seen(h)); let a = t.parentElement;
    while (a && a !== document.body && !/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflowX)) a = a.parentElement;
    const end = Math.min(wide, a ? a.getBoundingClientRect().right : wide), gone = heads.filter((h) => h.getBoundingClientRect().left + 8 > end);
    // Details open over the list cover it: nothing of the table was meant to be read there.
    if (gone.length && !all.some((e) => e !== t && !e.contains(t) && /fixed|absolute/.test(getComputedStyle(e).position) && seen(e) && e.getBoundingClientRect().width > wide * 0.7 && e.getBoundingClientRect().height > innerHeight * 0.5)) aside.push({ gone: gone.map((h) => words(h).slice(0, 24)), of: heads.length });
  }
  // Cards side by side that end at different heights, amounts in a column that do not line up, and a page whose words all
  // look alike: what makes parts that are right one by one read as unfinished together.
  const clear = (c) => /^(?:transparent|rgba\\(\\d+, \\d+, \\d+, 0\\))$/.test(c);
  const cards = wide >= 600 ? all.filter((e) => { if (!seen(e) || e.closest('table, nav, header, svg, [role=dialog], button, a') || e.matches(CONTROL)) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return /static|relative/.test(s.position) && r.width > 160 && r.height > 80 && r.width < wide * 0.75 && (!clear(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0) && words(e); }) : [];
  const uneven = [];
  // A card whose title is as large as the figure it is there to show.
  const FIGURE = /^[-+\\u2212]?\\s*(?:[€$£¥]\\s*)?\\d[\\d\\s.,]*\\s*(?:[€$£¥%]|[A-Za-z]{1,4})?$/;
  const muted = [];
  for (const c of cards) { const h = deep(c).find((e) => e.matches('h2, h3, h4, h5, h6, [role=heading]') && seen(e) && words(e) && !FIGURE.test(words(e))); if (!h) continue; const px = (e) => parseFloat(getComputedStyle(e).fontSize), f = deep(c).filter((e) => seen(e) && !e.contains(h) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && FIGURE.test(words(e))).sort((a, b) => px(b) - px(a))[0]; if (f && px(f) >= 18 && px(h) >= px(f) * 0.9 && !muted.some((m) => m.title === words(h).slice(0, 30))) muted.push({ title: words(h).slice(0, 30), figure: words(f).slice(0, 20) }); }
  // A product's shell with nothing of the person's in its top bar, or a list of plain words for its navigation.
  const bar = all.find((e) => e.matches('header, [role=banner]') && seen(e) && e.getBoundingClientRect().width > wide * 0.9 && e.getBoundingClientRect().top < 8), side = wide >= 900 ? all.find((e) => e.matches('nav, [role=navigation]') && seen(e) && e.getBoundingClientRect().width < 400 && e.getBoundingClientRect().height > 200 && [...e.querySelectorAll('a, button')].filter((a) => seen(a) && words(a)).length > 2) : null;
  const shell = side ? { bar: Boolean(bar) && !deep(bar).some((e) => e.matches('button, a[href], input') && seen(e) && !side.contains(e) && e.getBoundingClientRect().left > wide / 2), icons: ![...side.querySelectorAll('a, button')].some((a) => a.querySelector('svg, img, i')) } : null;
  for (const a of cards) for (const b of cards) {
    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
    if (a.contains(b) || b.contains(a) || x.right > y.left + 1 || Math.abs(x.top - y.top) > 2 || y.left - x.right > 80 || uneven.length > 2) continue;
    if (Math.abs(x.height - y.height) > Math.max(12, Math.max(x.height, y.height) * 0.06)) uneven.push({ a: words(a).slice(0, 24), b: words(b).slice(0, 24), off: Math.round(Math.abs(x.height - y.height)) });
  }
  // An address (192.0.2.10), a version and a date are written with figures and points, and nobody adds them up.
  const AMOUNT = /^(?!\\d{1,3}(?:\\.\\d{1,3}){3}$)(?!\\d+\\.\\d{1,2}\\.\\d+$)[-+\\u2212\\u2013]?\\s*(?:[€$£¥]\\s*)?\\d[\\d\\s.,\\u00a0\\u202f]*(?:\\s*(?:[€$£¥%]|[A-Z]{3}))?$/, figures = [];
  for (const t of all.filter((e) => e.matches('table') && seen(e))) {
    const rows = [...t.querySelectorAll('tbody tr')].filter(seen), of = Math.max(0, ...rows.map((r) => r.cells.length));
    for (let i = 0; i < of; i++) {
      const cells = rows.map((r) => r.cells[i]).filter((c) => c && words(c));
      if (cells.length < 3 || !cells.every((c) => AMOUNT.test(words(c))) || !cells.some((c) => /[€$£¥%]|[.,]\\d{2}(?!\\d)/.test(words(c)))) continue;
      const text = cells.map((c) => { const k = document.createTreeWalker(c, TEXTS); let n; while ((n = k.nextNode())) if (n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); } return null; }).filter(Boolean);
      const spread = (k) => Math.max(...text.map((r) => r[k])) - Math.min(...text.map((r) => r[k]));
      // Lined up under a title that starts at the other side of the column: the two read as different columns.
      const top = t.querySelectorAll('thead th, thead td')[i], tw = top && document.createTreeWalker(top, TEXTS); let tn, tr = null; while (tw && !tr && (tn = tw.nextNode())) if (tn.textContent.trim() && seen(tn.parentElement)) { const r = document.createRange(); r.selectNodeContents(tn); const b = r.getBoundingClientRect(); if (b.width > 2) tr = b; }
      if (text.length > 2 && spread('right') <= 6 && spread('left') > 6 && tr && Math.max(...text.map((r) => r.right)) - tr.right > 32 && Math.min(...text.map((r) => r.left)) - tr.left > 16) { figures.push(words(top).slice(0, 24)); continue; }
      if (text.length > 2 && spread('right') > 6 && spread('left') < 2) { const h = t.querySelectorAll('thead th, thead td')[i] ?? cells[0], k = document.createTreeWalker(h, TEXTS); let n, name = ''; while (!name && (n = k.nextNode())) { const r = document.createRange(); r.selectNodeContents(n); if (n.textContent.trim() && r.getBoundingClientRect().width > 2 && n.parentElement.getBoundingClientRect().width > 2) name = n.textContent.trim(); } figures.push((name || words(h)).slice(0, 24)); }
    }
  }
  const said = all.filter((e) => seen(e) && !e.closest('svg, table, nav, header, button, a, label, input, select, textarea, [role=button], [role=alert], [role=status], [role=dialog]') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1) && !e.matches('h1, [role=heading][aria-level="1"]'));
  const looks = (e) => { const s = getComputedStyle(e); return [s.fontSize, s.fontWeight, s.color].join('|'); };
  let pairs = 0;
  for (let i = 1; i < said.length; i++) { const x = said[i - 1].getBoundingClientRect(), y = said[i].getBoundingClientRect(); if (looks(said[i - 1]) === looks(said[i]) && words(said[i - 1]).length < 40 && !(said[i].closest('li') && said[i - 1].closest('li') && said[i].closest('ul, ol') === said[i - 1].closest('ul, ol')) && Math.abs(x.left - y.left) < 2 && y.top >= x.bottom - 2 && y.top - x.bottom < 12) pairs++; }
  const flat = pairs >= 3 ? { pairs, like: words(said.find((e, i) => i && looks(e) === looks(said[i - 1])) ?? said[0]).slice(0, 30) } : null;
  // A message narrower than the parts under it: a component's own widest width stops it short of the column.
  const short = [], over = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; };
  const panels = all.filter((e) => seen(e) && !e.closest('[role=dialog], nav, header') && (!clear(getComputedStyle(e).backgroundColor) || e.matches('table')) && e.getBoundingClientRect().height > 40).map((e) => ({ e, ...over(e) }));
  for (const m of all.filter((e) => e.matches('[role=status], [role=alert], [role=alertdialog], [role=region]') && seen(e) && !e.closest('[role=dialog][aria-modal=true]') && getComputedStyle(e).maxWidth !== 'none' && !clear(getComputedStyle(e).backgroundColor))) {
    const a = over(m), under = panels.filter((p) => p.t >= a.b - 1 && p.t - a.b < 160 && !m.contains(p.e) && !p.e.contains(m) && p.w > 120);
    if (!under.length || Math.abs(Math.min(...under.map((p) => p.l)) - a.l) > 40) continue;
    const end = Math.max(...under.map((p) => p.r)); if (end - a.r > 12 && parseFloat(getComputedStyle(m).maxWidth) - a.w < 2) short.push({ of: (deep(m).filter((e) => !e.children.length && e.getBoundingClientRect().width > 12 && seen(e)).map(words).find(Boolean) ?? words(m)).slice(0, 30), off: Math.round(end - a.r) });
  }
  // On a phone, the list a person came for starts under the first screen: what stands before it takes the place.
  const list = wide <= 480 ? all.find((e) => e.matches('table') && seen(e) && e.querySelectorAll('tbody tr').length > 2) : null, row = list?.querySelector('tbody tr')?.getBoundingClientRect(), late = row && row.top + scrollY > 620 ? { at: Math.round(row.top + scrollY) } : null;
  // Words with a tag drawn right against them (a bar's own buttons are the component's to place), and lines of a wrapped text drawn into one another.
  const joined = [], tight = [];
  for (const e of all) {
    if (joined.length > 5 || !seen(e) || e.closest('svg, table, nav, header, button, a') || e.matches(CONTROL) || !words(e) || words(e).length > 60) continue;
    let next = e.nextElementSibling; while (next && !seen(next)) next = next.nextElementSibling;
    if (!next || !words(next) || next.matches(CONTROL) || next.querySelector(CONTROL) || clear(getComputedStyle(next).backgroundColor) || !clear(getComputedStyle(e).backgroundColor)) continue;
    const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), b = next.getBoundingClientRect();
    if (b.left - a.right < 4 && b.left - a.right > -2 && b.top < a.bottom && b.bottom > a.top && b.height < 80) joined.push({ a: words(e).slice(0, 24), b: words(next).slice(0, 24) });
  }
  for (const e of all) {
    if (tight.length || !seen(e) || e.closest('svg, table') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 20)) continue;
    const s = getComputedStyle(e), lh = parseFloat(s.lineHeight), r = document.createRange(); r.selectNodeContents(e);
    if (lh && parseFloat(s.fontSize) < 24 && lh / parseFloat(s.fontSize) < 1.15 && new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size > 1) tight.push({ text: words(e).slice(0, 40) });
  }
  // A tag as wide as its column: what stacks parts stretches it, and it reads as a bar.
  const pulled = all.filter((e) => { if (!seen(e) || e.closest('svg, table, nav, header, button, a, [role=progressbar], [role=status], [role=alert]') || e.matches(CONTROL) || e.querySelector(CONTROL) || !words(e) || words(e).length > 30) return false; const s = getComputedStyle(e), b = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e); const t = [...e.querySelectorAll('*'), e].flatMap((x) => [...x.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim())).map((n) => { r.selectNodeContents(n); return r.getBoundingClientRect().width; }); return b.height <= 34 && !clear(s.backgroundColor) && parseFloat(s.borderTopLeftRadius) >= b.height / 2 - 2 && b.width > 100 && b.width > Math.max(0, ...t) * 2.2; }).map((e) => words(e).slice(0, 24));
  // A colour asked of a token that has no value where it stands: the part is drawn with nothing.
  const unset = all.filter((e) => /background[^;]*var\\(/.test(e.getAttribute('style') || '') && seen(e) && clear(getComputedStyle(e).backgroundColor) && getComputedStyle(e).backgroundImage === 'none').map((e) => (/background[^;]*?var\\(\\s*(--[\\w-]+)/.exec(e.getAttribute('style')) || [])[1]).filter(Boolean);
  // Headings inside the page as large as its title: every item shouts, and nothing leads.
  const named = all.filter((e) => e.matches('h1, h2, h3, h4, h5, h6, [role=heading]') && seen(e) && words(e) && !e.closest('[role=dialog], nav, header, aside')), size = (e) => parseFloat(getComputedStyle(e).fontSize);
  const loud = named.slice(1).filter((e) => size(e) >= size(named[0]) * 0.95 && (size(e) >= 24 || size(named[0]) <= 20)), shout = loud.length >= 2 ? { of: loud.length, like: words(loud[0]).slice(0, 30), title: words(named[0]).slice(0, 30), small: size(named[0]) <= 20 ? size(named[0]) : 0 } : null;
  // The same in what opens beside or over the page: its sections louder than the name of what is open.
  const over2 = shout ? null : all.filter((e) => e.matches('[role=dialog], aside, [role=complementary]') && seen(e)).map((p) => { const h = deep(p).filter((e) => e.matches('h1, h2, h3, h4, h5, h6, [role=heading]') && seen(e) && words(e)), l = h.slice(1).filter((e) => size(e) >= size(h[0]) * 0.95 && size(e) >= 18); return l.length >= 2 ? { of: l.length, like: words(l[0]).slice(0, 30), title: words(h[0]).slice(0, 30), panel: true } : null; }).find(Boolean) ?? null;
  // Several heavy buttons, each in a place of its own: what each item repeats takes the eye from what finishes the page.
  const dark = (e) => { const m = (getComputedStyle(e).backgroundColor.match(/[\\d.]+/g) || []).map(Number); return m.length >= 3 && (m[3] ?? 1) > 0.9 && (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) < 140; };
  const heavies = all.filter((e) => e.matches('button, a[href], [role=button]') && seen(e) && words(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && !e.closest('table, nav, header, [role=toolbar], [role=dialog], [role=status], [role=alert], [role=tablist]') && !e.matches('[aria-pressed], [aria-selected]') && dark(e)).map(host);
  const heavy = [...new Set(heavies)].filter((e, i, l) => !l.slice(0, i).some((x) => x.parentElement === e.parentElement)).map((e) => words(e).slice(0, 30) || e.getAttribute('aria-label') || '');
  // A message drawn dark on a light page is the loudest thing on it.
  const paper = (() => { let e = box; while (e && clear(getComputedStyle(e).backgroundColor)) e = e.parentElement; return e; })(), light = (c) => { const m = (c.match(/[\\d.]+/g) || []).map(Number); return m.length < 3 || (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) > 200; };
  const blunt = (!paper || light(getComputedStyle(paper).backgroundColor)) ? all.filter((e) => e.matches('[role=status], [role=alert], [role=region], [role=alertdialog], [role=log]') && seen(e) && words(e) && !e.closest('[role=dialog]') && !/fixed|sticky/.test(getComputedStyle(e).position) && e.getBoundingClientRect().width > 240 && dark(e)).map((e) => (deep(e).filter((x) => !x.children.length && seen(x)).map(words).find(Boolean) ?? words(e)).slice(0, 30)) : [];
  // The same words said again close under themselves: a title and the label under it, one error in two messages.
  const lone = all.filter((e) => seen(e) && !e.closest('svg, table, nav, header, button, a, select, option, [role=listbox], [role=tablist]') && !e.matches(CONTROL) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 7) && words(e).length < 60 && !/^[\\d\\s.,:/%€$£-]+$/.test(words(e)) && getComputedStyle(e).clip === 'auto' && e.getBoundingClientRect().width > 12);
  const twice = [];
  // What each of the things compared has (the same line in two plans, in two rows) is said once for each, on purpose.
  const each = (a, b) => { let p = a; while (p.parentElement && !p.parentElement.contains(b)) p = p.parentElement; let q = b; while (q.parentElement && q.parentElement !== p.parentElement) q = q.parentElement; return p !== a && p.tagName === q.tagName && p.children.length > 1 && [...p.children].map((e) => e.tagName).join() === [...q.children].map((e) => e.tagName).join(); };
  for (let i = 0; i < lone.length; i++) { const a = lone[i], r = a.getBoundingClientRect(), b = lone.slice(i + 1).find((x) => !a.contains(x) && !x.contains(a) && words(x).toLowerCase() === words(a).toLowerCase()); if (!b || each(a, b)) continue; const q = b.getBoundingClientRect(); if (q.top - r.top >= 12 && q.top - r.top < 160 && Math.abs(q.left - r.left) < 80 && !twice.includes(words(a))) twice.push(words(a)); }
  // A table with an empty strip after its last column: columns were taken out of a room that still has place for them.
  // Several buttons that all say one bare word (Add, Add, Add): which one adds what is left to guess.
  const BARE = /^(?:add|new|open|view|edit|upload|browse|select|choose|more|submit|ok|go|adicionar|novo|abrir|ver|editar|carregar|escolher|enviar)$/i;
  const bare = {}; for (const b of all.filter((e) => e.matches('button, [role=button]') && seen(e))) if (BARE.test(words(b)) && !b.getAttribute('aria-label') && !b.closest('table, [role=grid]')) (bare[words(b)] ??= []).push(b);
  const vague = Object.entries(bare).filter(([, l]) => l.length > 1).map(([w, l]) => ({ word: w, times: l.length }));
  // A control in the browser's own look (a raised grey box, a sunken field): no style of the system reaches it, most
  // often because the part it belongs to is used outside the component that styles it.
  const raw = [...new Set(all.filter((e) => e.matches('button, input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea') && seen(e) && getComputedStyle(e).opacity !== '0' && /^(?:outset|inset)$/.test(getComputedStyle(e).borderTopStyle) && parseFloat(getComputedStyle(e).borderTopWidth) > 0).map((e) => (words(e) || e.getAttribute('aria-label') || e.getAttribute('placeholder') || 'a ' + e.tagName.toLowerCase()).slice(0, 40)))];
  // The same bordered button on item after item (Replace the first, Replace the second): it outweighs what it repeats beside.
  const first = {}; for (const b of all.filter((e) => e.matches('button, [role=button]') && seen(e) && !e.closest('table, [role=grid], [role=radiogroup], [role=tablist], [role=group], nav, header') && / /.test(words(e)))) { const s = getComputedStyle(b); if (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle === 'solid' && !/^rgba\\(.*, 0\\)$|^transparent$/.test(s.borderTopColor)) (first[words(b).split(' ')[0].toLowerCase()] ??= []).push(words(b).slice(0, 30)); }
  const echo = Object.values(first).filter((l) => l.length > 2)[0] ?? [];
  // What a row holds touching the row's own lines: letters on the rule above, a tag over the one below.
  const boxedIn = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.height > 28 && r.width > 120 && (!/^rgba\\(.*, 0\\)$|^transparent$/.test(s.backgroundColor) || parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderRightWidth) > 0); };
  const packed = [];
  for (const t of all.filter((e) => e.matches('table') && seen(e))) { const close = [...t.querySelectorAll('tbody tr')].filter(seen).filter((r) => { const b = r.getBoundingClientRect(), k = ink(r); const tags = [...r.querySelectorAll('td *')].filter((e) => seen(e) && !/^rgba\\(.*, 0\\)$|^transparent$/.test(getComputedStyle(e).backgroundColor) && words(e) && e.getBoundingClientRect().height < b.height).map((e) => e.getBoundingClientRect().bottom); return k && b.height > 30 && [...r.cells].some((c) => c.children.length) && b.bottom - Math.max(k.bottom, ...tags) < 3; }); if (close.length > 2) packed.push(words([...close[0].cells].find((c) => c.children.length && words(c) && !c.querySelector('input')) || close[0]).slice(0, 30)); }
  // A panel along the window's side that starts below its top with nothing above it: it was made to stand under a bar.
  const adrift = [];
  for (const e of all.filter((x) => getComputedStyle(x).position === 'fixed' && seen(x))) { const r = e.getBoundingClientRect(); if (r.width > 200 && r.height > innerHeight * 0.6 && (Math.abs(r.right - wide) < 4 || Math.abs(r.left) < 4) && r.top > 12 && r.top < 120 && !all.some((x) => x !== e && !e.contains(x) && seen(x) && x.getBoundingClientRect().width > wide * 0.9 && x.getBoundingClientRect().height < 121 && Math.abs(x.getBoundingClientRect().bottom - r.top) < 4)) adrift.push(Math.round(r.top)); }
  // An item's name as near the box before it as its own: which of the two it names has to be worked out.
  const between = [], boxes = all.filter((e) => seen(e) && boxedIn(e) && !e.closest('table, nav, header, [role=toolbar], [role=dialog]')).map((e) => ({ e, b: e.getBoundingClientRect() }));
  for (const h of boxes.length > 2 ? all.filter((e) => seen(e) && words(e) && words(e).length < 60 && !e.closest('table, nav, header, [role=toolbar], [role=dialog], button, a, label') && !e.querySelector(CONTROL) && !e.matches(CONTROL)) : []) {
    const b = h.getBoundingClientRect(); if (b.height > 40 || b.width < 120 || boxes.some((x) => x.e === h || x.e.contains(h) || h.contains(x.e))) continue;
    if (between.some((x) => Math.abs(x.top - b.top) < 12)) continue;
    const by = boxes.filter((x) => Math.abs(x.b.left - b.left) < 3), above = b.top - Math.max(...by.filter((x) => x.b.bottom <= b.top + 1).map((x) => x.b.bottom)), below = Math.min(...by.filter((x) => x.b.top >= b.bottom - 1).map((x) => x.b.top)) - b.bottom;
    if (above < 24 && below < 24 && above <= below + 2) between.push({ text: words(h.firstElementChild && words(h.firstElementChild) ? h.firstElementChild : h).slice(0, 40), top: b.top, above: Math.round(above), below: Math.round(below) });
  }
  // Groups with no room between them, and a page's title that starts a step to the left of everything under it.
  const crammed = [], ownWords = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), sizeOf = (e) => parseFloat(getComputedStyle(e).fontSize), strong = (e) => e.matches('h2, h3, h4, h5, h6') || parseInt(getComputedStyle(e).fontWeight, 10) >= 600;
  const openPage = (e) => { if (e.closest('table, nav, header, footer, button, a, label, li, [role=dialog], [role=toolbar], [role=alert], [role=status], [role=tablist]')) return false; for (let a = e.parentElement; a && a !== box && a !== document.body; a = a.parentElement) if (boxedIn(a) && a.getBoundingClientRect().width < wide * 0.95) return false; return true; };
  const lefts = [], h1 = all.find((e) => e.matches('h1') && seen(e) && openPage(e)), laid = all.filter((e) => seen(e) && (ownWords(e) || e.matches(CONTROL) || boxedIn(e))).map((e) => ({ e, r: e.getBoundingClientRect() }));
  for (const g of all.filter((e) => seen(e) && ownWords(e) && strong(e) && !e.matches('h1') && words(e).length < 60 && openPage(e))) {
    const r = g.getBoundingClientRect(); if (r.height > 60) continue;
    lefts.push(Math.round(r.left));
    const up = laid.filter((x) => x.e !== g && !x.e.contains(g) && x.r.bottom <= r.top + 1 && x.r.left < r.right && x.r.right > r.left).sort((a, b) => b.r.bottom - a.r.bottom)[0];
    if (up && r.top - up.r.bottom < 16 && !(ownWords(up.e) && (strong(up.e) || sizeOf(up.e) > sizeOf(g) * 1.2 || words(up.e).length < 30 && !boxedIn(up.e)))) crammed.push({ text: words(g).slice(0, 30), room: Math.round(r.top - up.r.bottom) });
  }
  const step = h1 && lefts.length > 1 && lefts.every((l) => l === lefts[0]) ? lefts[0] - Math.round(h1.getBoundingClientRect().left) : 0, stepped = step > 3 && step < 48 && !laid.some((x) => boxedIn(x.e) && Math.abs(x.r.left - h1.getBoundingClientRect().left) < 2) ? { step } : null;
  // A message or a button that starts to the left of the title and of every group.
  const from0 = h1 && lefts.length && lefts.every((l) => Math.abs(l - h1.getBoundingClientRect().left) < 2) ? h1.getBoundingClientRect().left : null, outside = from0 === null ? null : laid.find((x) => boxedIn(x.e) && !x.e.closest('table, nav, header, footer, [role=dialog], [role=toolbar], [role=tablist]') && getComputedStyle(x.e).position !== 'fixed' && x.r.width < wide * 0.95 && x.r.top > h1.getBoundingClientRect().bottom && from0 - x.r.left > 3 && from0 - x.r.left < 48);
  const jutting = outside ? { text: words(outside.e).slice(0, 30), by: Math.round(from0 - outside.r.left) } : null;
  // A long page squeezed into a phone's width in the middle of a wide screen.
  const parts = wide >= 900 ? all.filter((e) => seen(e) && (e.matches(CONTROL + ', img, svg') || (!e.children.length && words(e) && words(e).length <= 60 && !e.matches('h1')))).map((e) => { if (e.matches(CONTROL + ', img, svg')) return e.getBoundingClientRect(); const at = document.createRange(); at.selectNodeContents(e); return at.getBoundingClientRect(); }) : [];
  const from = Math.min(...parts.map((r) => r.left)), to = Math.max(...parts.map((r) => r.right)), long = Math.max(...parts.map((r) => r.bottom)) - Math.min(...parts.map((r) => r.top));
  // The title and the lines of text run wider than the page's own parts, and hid how narrow those were.
  const slim = parts.length > 7 && to - from < 420 && long > 680 ? { width: Math.round(to - from), long: Math.round(long) } : null;
  // Boxes that stop halfway under a line that runs to the far edge (a name, its status at the right, then a file's box
  // half as wide): two right edges in one column, item after item.
  const halfway = [];
  const boxed = (e) => { const s = getComputedStyle(e); return !/^rgba\\(.*, 0\\)$|^transparent$/.test(s.backgroundColor) || parseFloat(s.borderRightWidth) > 0; };
  for (const h of all.filter((e) => seen(e) && getComputedStyle(e).display === 'flex' && getComputedStyle(e).justifyContent === 'space-between' && e.children.length > 1 && !e.closest('table, nav, header, [role=toolbar]') && e.getBoundingClientRect().height < 80)) {
    const r = h.getBoundingClientRect(), last = h.lastElementChild.getBoundingClientRect(); if (r.width < 480 || r.right - last.right > 4) continue;
    const box = h.parentElement && [...h.parentElement.querySelectorAll('*')].filter((e) => !h.contains(e) && seen(e) && boxed(e)).map((e) => ({ e, b: e.getBoundingClientRect() })).filter((x) => x.b.top >= r.bottom - 1 && x.b.top - r.bottom < 48 && Math.abs(x.b.left - r.left) < 3 && x.b.width > 200 && x.b.height > 30 && !x.e.matches('button, input, select')).sort((a, b) => b.b.width - a.b.width)[0];
    if (box && r.right - box.b.right > r.width * 0.25) halfway.push({ text: words(h).slice(0, 40), short: Math.round(r.right - box.b.right), part: [...box.e.classList][0] || '', width: Math.round(box.b.width) });
  }
  // A message that starts with the cards under it and stops short of where they end.
  const ragged = [];
  for (const m of all.filter((e) => (e.matches('[role=alert], [role=status], [role=log], aside') || /(?:^|[\\s_-])(?:notification|callout|banner|alert|message)(?:$|\\s)/i.test(e.getAttribute('class') || '')) && seen(e) && getComputedStyle(e).position !== 'fixed')) {
    const r = m.getBoundingClientRect(); if (r.width < 200 || r.height > 260) continue;
    let a = m, next = null; for (let i = 0; i < 5 && a && a !== box && !next; i++, a = a.parentElement) { let n = a.nextElementSibling; while (n && !seen(n)) n = n.nextElementSibling; next = n; }
    if (!next) continue;
    const parts = [next, ...deep(next)].filter((e) => seen(e) && !/^rgba\\(.*, 0\\)$|^transparent$/.test(getComputedStyle(e).backgroundColor) && e.getBoundingClientRect().height > 60 && e.getBoundingClientRect().width > 150).map((e) => e.getBoundingClientRect());
    if (!parts.length) continue;
    const left = Math.min(...parts.map((q) => q.left)), right = Math.max(...parts.map((q) => q.right));
    if (Math.abs(left - r.left) < 6 && right - r.right > 24) ragged.push({ text: words(m).slice(0, 30), short: Math.round(right - r.right) });
  }
  // A place that is loading holds only the shapes of what comes: words and links among them read as half a page.
  const bone = all.filter((e) => /skeleton/i.test(e.getAttribute('class') || '') && seen(e)), half = [];
  if (bone.length > 2) for (const b of [...all.filter((e) => e.matches('a[href], button') && seen(e) && words(e) && !e.closest('header, nav, [role=banner], [role=navigation]') && !/skeleton/i.test(e.getAttribute('class') || ''))]) { let a = b.parentElement; for (let i = 0; i < 4 && a && a !== box && !a.matches('main, [role=main]') && !a.querySelector('h1'); i++, a = a.parentElement) if (bone.some((s) => a.contains(s)) && a.getBoundingClientRect().width < wide * 0.95) { half.push(words(b).slice(0, 30)); break; } }
  // The column titles of a table that has no row left: a table of nothing over the words that say so.
  const headless = [];
  for (const t of all.filter((e) => e.matches('table') && seen(e))) { const h = [...t.querySelectorAll('thead th')].filter((x) => seen(x) && words(x)), rows = [...t.querySelectorAll('tbody tr')].filter((r) => seen(r) && [...r.cells].filter((c) => words(c)).length > 1); if (h.length > 1 && !rows.length && !bone.length) headless.push(h.map((x) => { const w = document.createTreeWalker(x, TEXTS); let n, said = ''; while ((n = w.nextNode())) { const r = n.parentElement.getBoundingClientRect(); if (n.textContent.trim() && r.width > 2 && r.height > 2) said += ' ' + n.textContent.trim(); } return said.trim(); }).filter(Boolean).slice(0, 4)); }
  // On a phone, rows so tall that three or four fill the screen.
  const tall = [];
  if (wide <= 480) for (const t of all.filter((e) => e.matches('table') && seen(e))) { const hs = [...t.querySelectorAll('tbody tr')].filter(seen).map((r) => r.getBoundingClientRect().height); if (hs.length > 4 && hs.reduce((a, b) => a + b, 0) / hs.length > 84) tall.push(Math.round(hs.reduce((a, b) => a + b, 0) / hs.length)); }
  const hollow = [];
  if (wide >= 1000) for (const t of all.filter((e) => e.matches('table') && seen(e) && e.querySelectorAll('tbody tr').length > 2)) {
    const b = t.getBoundingClientRect(); let end = 0;
    for (const c of t.querySelectorAll('tbody th, tbody td')) { if (!seen(c)) continue; if (c.querySelector(CONTROL + ', img, svg')) end = Math.max(end, ...[...c.querySelectorAll(CONTROL + ', img, svg')].map((x) => x.getBoundingClientRect().right)); const k = document.createTreeWalker(c, TEXTS); let n; while ((n = k.nextNode())) if (n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); end = Math.max(end, r.getBoundingClientRect().right); } }
    if (end && b.right - end > Math.max(200, b.width * 0.22) && Math.max(...[...t.rows].map((r) => r.cells.length)) <= 4) hollow.push({ room: Math.round(b.right - end), columns: [...t.querySelectorAll('thead th')].filter((h) => words(h)).length });
  }
  // A bar the page draws right against the words that name it.
  const against = [];
  for (const e of all) {
    if (against.length > 5 || !seen(e) || words(e) || e.closest('svg, table, nav, header, button, a') || e.matches(CONTROL + ', img, hr') || clear(getComputedStyle(e).backgroundColor)) continue;
    const b = e.getBoundingClientRect(); if (b.height < 6 || b.height > 64 || b.width < b.height * 1.5) continue;
    let p = e, prev = p.previousElementSibling; while (!prev && p.parentElement && p.parentElement !== box && !words(p.parentElement)) { p = p.parentElement; prev = p.previousElementSibling; }
    if (!prev || !words(prev) || !seen(prev)) continue;
    const at = ink(prev); if (at && b.top - at.bottom < 4 && b.top - at.bottom > -4) against.push({ text: words(prev).slice(0, 30), gap: Math.max(0, Math.round(b.top - at.bottom)) });
  }
  // Everything on one side of a wide screen: a page's column is centred, or its room is used.
  let left = Infinity, right = 0;
  for (const e of all) { if (e.closest('svg, script, style') || !seen(e)) continue; const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.matches(CONTROL + ', img, table, progress, [role=progressbar]'); if (!own) continue; let r = e.getBoundingClientRect(); if (!e.matches(CONTROL + ', img, table, progress, [role=progressbar]')) { const at = document.createRange(); at.selectNodeContents(e); r = at.getBoundingClientRect(); } if (r.width < 3 || r.right < 0 || r.left > wide) continue; left = Math.min(left, r.left); right = Math.max(right, r.right); }
  const aslant = wide >= 1000 && right > left && wide - right > wide * 0.4 && wide - right > left * 3 ? { left: Math.round(left), right: Math.round(wide - right) } : null;
  return { crammed, jutting, stepped, slim, between, halfway, packed, adrift, ragged, raw, echo, vague, half, headless, tall, muted, shell, titled, near, texts, aslant, wide, edge, stretched, aside, uneven, figures, flat, shout: shout ?? over2, heavy: heavy.length > 1 ? heavy : [], hollow, against, blunt, twice, short, late, unset, joined, tight, pulled };
})()`;

// → [{ kind: 'untitled' | 'touching' | 'reading' | 'edge' | 'stretched' | 'aslant' | 'uneven' | 'figures' | 'flat' | 'shout' | 'short' | 'late' | 'unset' | 'joined' | 'tight' | 'pulled' | 'heavy' | 'hollow' | 'against' | 'blunt' | 'twice' | 'muted' | 'shell' | 'vague' | 'crammed' | 'stepped' | 'slim' | 'between' | 'halfway' | 'packed' | 'adrift' | 'ragged' | 'raw' | 'echo' | 'half' | 'headless' | 'tall' | 'aside', message }]. Two parts under 8px apart with no room given between them
// read as one: a field's label is taken for the words under the field above it.
export function pageVisualFindings(facts) {
  if (!facts) return [];
  const out = [];
  if (!facts.titled) out.push({ kind: 'untitled', message: 'the page has no title: nothing on it is a heading, so nobody is told where they are. Give it one with the system\'s heading (or its page header)' });
  const near = (facts.near ?? []).filter((n) => n.gap < 8 && n.room < 8);
  if (near.length) out.push({ kind: 'touching', message: `${near.length === 1 ? 'a field stands' : `${near.length} fields stand`} with no room before what follows (${near.slice(0, 3).map((n) => `${n.gap}px between "${n.above}" and "${n.below}"`).join(', ')}): give what holds them a gap from the system's spacing` });
  const at = facts.wide ? ` at ${facts.wide}px` : '';
  // Room on the left and none on the right is not a page without margins: something in it is wider than the room it has.
  const over = (facts.edge ?? []).filter((e) => e.left >= 12 && e.right < 8), names = (l) => `("${[...new Set(l.map((e) => e.text))].slice(0, 3).join('", "')}")`;
  if (over.length && over.length === facts.edge.length) out.push({ kind: 'edge', message: `the page is wider than its room${at}: ${over[0].left}px free on the left and ${Math.max(0, over[0].right)}px on the right ${names(over)}. Something in it asks for more width than there is, a table most often: drop a column, or let its longest cell wrap` });
  else if (facts.edge?.length) out.push({ kind: 'edge', message: `${facts.edge.length} part${facts.edge.length === 1 ? '' : 's'} of the page against the window's edge${at} ("${[...new Set(facts.edge.map((e) => e.text))].slice(0, 3).join('", "')}"): the page has no margin of its own. Put it in the system's grid or container, or give what holds it a padding from the system's spaces` });
  if (facts.stretched?.length) out.push({ kind: 'stretched', message: `"${facts.stretched[0].text}"${facts.stretched.length > 1 ? ` and ${facts.stretched.length - 1} more` : ''} runs ${facts.stretched[0].width}px wide${at}: nobody types that much in one line. Hold the form in a column (the system's grid, or a max-width of one of its screen widths)` });
  if (facts.aslant) out.push({ kind: 'aslant', message: `the whole page stands on one side of the screen${at}: ${facts.aslant.left}px of room on its left and ${facts.aslant.right}px on its right. Centre its column (margin auto, or the grid's offset), or use the room for what goes beside it` });
  if (facts.uneven?.length) out.push({ kind: 'uneven', message: `cards side by side end at different heights${at} ("${facts.uneven[0].a}" and "${facts.uneven[0].b}", ${facts.uneven[0].off}px apart): make them direct children of one grid (display: grid with columns), which stretches them to the same height` });
  if (facts.figures?.length) out.push({ kind: 'figures', message: `the amounts under "${facts.figures.slice(0, 3).join('", "')}" do not line up${at}: end them, and the column's title, on the right (text-align: end on what the cell holds), so they can be compared at a glance` });
  if (facts.flat) out.push({ kind: 'flat', message: `names and the words under them look the same in ${facts.flat.pairs} places (from "${facts.flat.like}"): give the name one of the system's label or heading styles and what explains it a quieter one, so the eye finds each item` });
  for (const m of facts.short ?? []) out.push({ kind: 'short', message: `the message "${m.of}" stops ${m.off}px short of the parts under it${at}: give it the width of the column (style={{ maxInlineSize: '100%' }} on it), so their edges line up` });
  if (facts.joined?.length) out.push({ kind: 'joined', message: `"${facts.joined[0].a}" and "${facts.joined[0].b}" touch side by side${at}${facts.joined.length > 1 ? `, and ${facts.joined.length - 1} more like them` : ''}: hold them in a div with display: flex, a gap from the system's spaces and alignItems: 'center'` });
  if (facts.pulled?.length) out.push({ kind: 'pulled', message: `the tag "${facts.pulled[0]}"${facts.pulled.length > 1 ? ` and ${facts.pulled.length - 1} more` : ''} ${facts.pulled.length > 1 ? 'are' : 'is'} stretched across the column${at}: put it beside its title, both in one <div style={{ display: 'flex', alignItems: 'center', gap: … }}> with a gap from the system's spaces, so it keeps the width of its words` });
  if (facts.tight?.length) out.push({ kind: 'tight', message: `the lines of "${facts.tight[0].text}…" are drawn into one another${at}: give the text one of the system's text styles, which brings its line height` });
  if (facts.unset?.length) out.push({ kind: 'unset', message: `${facts.unset.length} part${facts.unset.length === 1 ? ' is' : 's are'} not seen: var(${facts.unset[0]}) has no value where the page stands. Put the whole page in the system's theme (its theme component, or its theme's class)` });
  if (facts.late) out.push({ kind: 'late', message: `the list starts ${facts.late.at}px down${at}, under the first screen: put the search and the list first, and say a summary in one line or after it` });
  if (facts.heavy?.length) out.push({ kind: 'heavy', message: `${facts.heavy.length} heavy buttons on one page${at} ("${facts.heavy.slice(0, 3).join('", "')}"): keep that look for the one that finishes the page, and give the others the system's quiet kind (tertiary, ghost, a link)` });
  if (facts.crammed?.length > 1) out.push({ kind: 'crammed', message: `${facts.crammed.length} groups start right under the one before (${facts.crammed.slice(0, 3).map((c) => `"${c.text}" ${c.room}px`).join(', ')})${at}, so the page reads as one block: give each group clear room above it, several times the room inside it, with one of the system's larger spaces (a gap on what holds them)` });
  if (facts.jutting) out.push({ kind: 'stepped', message: `"${facts.jutting.text}" starts ${facts.jutting.by}px left of the title and of every group${at}: one left edge for all of them, so hold it in the same column as they are` });
  if (facts.stepped) out.push({ kind: 'stepped', message: `everything under the page's title starts ${facts.stepped.step}px to its right${at}: one left edge for the title and the groups. A column inside a column adds its own margin twice: put the title and the groups in the same one` });
  if (facts.slim) out.push({ kind: 'slim', message: `the whole page is ${facts.slim.width}px wide and ${facts.slim.long}px long${at}: a phone's page on a wide screen. ${SIDE_BY_SIDE}` });
  if (facts.between?.length > 1) out.push({ kind: 'between', message: `${facts.between.length} names stand as near the item before them as their own ("${facts.between[0].text}": ${facts.between[0].above}px above, ${facts.between[0].below}px below)${at}: hold each name and its box together, with a smaller space inside than between one item and the next` });
  if (facts.halfway?.length > 1) out.push({ kind: 'halfway', message: `${facts.halfway.length} boxes stop short of the line above them (under "${facts.halfway[0].text}", by ${facts.halfway[0].short}px)${at}: one column, one right edge. ${facts.halfway[0].part ? `The system draws .${facts.halfway[0].part} ${facts.halfway[0].width}px wide at most, so ` : ''}${facts.wide >= 900 ? SIDE_BY_SIDE : `make the whole column ${facts.halfway[0].width ? `${facts.halfway[0].width}px (its title, its lines and its button too)` : 'as wide as it'}`}, or put what stands at the far right (a status) inside or right beside the box` });
  if (facts.packed?.length) out.push({ kind: 'packed', message: `what the rows hold touches their lines ("${facts.packed[0]}")${at}: give the cell's content the system's own space above and below, or the table its larger row size` });
  if (facts.adrift?.length) out.push({ kind: 'adrift', message: `the panel at the side starts ${facts.adrift[0]}px down with nothing above it${at}: it is made to stand under the product's top bar. Add the system's bar above the page` });
  if (facts.ragged?.length) out.push({ kind: 'ragged', message: `the message "${facts.ragged[0].text}" ends ${facts.ragged[0].short}px before the cards under it${at}: let it fill the same width (maxInlineSize: 'none' where the component keeps a width of its own)` });
  if (facts.raw?.length) out.push({ kind: 'raw', message: `"${facts.raw.slice(0, 3).join('", "')}" ${facts.raw.length > 1 ? 'are' : 'is'} drawn in the browser's own look, not the system's${at}: ${facts.raw.length > 1 ? 'their' : 'its'} component is a part of a larger one that styles it. Use that one, or another way to do the same` });
  if (facts.echo?.length) out.push({ kind: 'echo', message: `${facts.echo.length} bordered buttons repeat the same action (${facts.echo.slice(0, 3).join(', ')})${at}: what each item repeats is the system's quietest button or an icon with a name, at the end of the item's own line` });
  if (facts.vague?.length) out.push({ kind: 'vague', message: `${facts.vague[0].times} buttons say only "${facts.vague[0].word}"${at}: each names what it is for (Add a payslip), and one whose part is complete leaves` });
  if (facts.half?.length) out.push({ kind: 'half', message: `"${facts.half.slice(0, 3).join('", "')}" ${facts.half.length > 1 ? 'stand' : 'stands'} among the shapes of what is still loading${at}: while a part loads it shows only shapes, as tall as what comes` });
  if (facts.headless?.length) out.push({ kind: 'headless', message: `the column titles (${facts.headless[0].join(', ')}) stand over no rows${at}: when nothing is left, the empty state takes the place of the titles too` });
  if (facts.tall?.length) out.push({ kind: 'tall', message: `the rows are ${facts.tall[0]}px tall each${at}, so few are seen at once: put two things a line (who and how much, then number and state), two lines a row` });
  if (facts.muted?.length) out.push({ kind: 'muted', message: `the title "${facts.muted[0].title}" is as large as the figure under it (${facts.muted[0].figure})${at}: the figure is what the card is for. Give the title the system's smallest heading style and the figure a large one` });
  if (facts.shell?.bar || facts.shell?.icons) out.push({ kind: 'shell', message: `the product's shell looks unfinished${at}: ${[facts.shell.bar ? 'its top bar has nothing at its end (the person\'s account, help, notifications, with the system\'s own bar actions)' : null, facts.shell.icons ? 'its navigation is words alone (an icon on each item, where the system\'s takes one)' : null].filter(Boolean).join(', and ')}` });
  if (facts.blunt?.length) out.push({ kind: 'blunt', message: `the message "${facts.blunt[0]}" is drawn dark on a light page${at}, the loudest thing on it: use the system's light kind (its low contrast option), or say it only where it can be put right` });
  if (facts.twice?.length) out.push({ kind: 'twice', message: `"${facts.twice.slice(0, 3).join('", "')}" ${facts.twice.length > 1 ? 'are each' : 'is'} said twice, one close under the other${at}: say it once, and let the second place say what the first does not` });
  for (const h of facts.hollow ?? []) out.push({ kind: 'hollow', message: `the table leaves ${h.room}px empty after its last column${at}, with ${h.columns} columns: put back the ones it dropped, or let the amounts end at its edge` });
  if (facts.against?.length) out.push({ kind: 'against', message: `a bar is drawn against the words that name it${at} ("${facts.against[0].text}", ${facts.against[0].gap}px): give what holds them a gap from the system's spaces` });
  if (facts.shout?.panel) out.push({ kind: 'shout', message: `${facts.shout.of} section titles in what is open are as large as its name ("${facts.shout.like}" beside "${facts.shout.title}"): give them the system's smallest heading style` });
  else if (facts.shout?.small) out.push({ kind: 'shout', message: `the page's title ("${facts.shout.title}", ${facts.shout.small}px) is no larger than the names of its groups${at}: give the title one of the system's page heading styles, and each group one a step under it` });
  else if (facts.shout) out.push({ kind: 'shout', message: `${facts.shout.of} headings inside the page are as large as its title ("${facts.shout.like}" beside "${facts.shout.title}"): only the title is that large. Give the others a smaller one of the system's heading styles` });
  for (const t of facts.aside ?? []) out.push({ kind: 'aside', message: `${t.gone.length} of a table's ${t.of} columns are out of sight${at} (${t.gone.slice(0, 4).join(', ')}): keep what matters in sight, by putting two columns in one or leaving the rest to the details` });
  for (const x of facts.texts ?? []) if (!x.level && x.chars / x.lines > 90) out.push({ kind: 'reading', message: `"${x.text.slice(0, 40)}…" runs about ${Math.round(x.chars / x.lines)} characters a line: keep lines under 90 (a narrower column)` });
  return noteFired('prototype-visual.mjs', out);
}

const WEIGHT = { align: 1, rhythm: 1, spacings: 1, primary: 2, hierarchy: 2, reading: 1, touching: 1 };
const label = (b) => `${b.name}${b.path ? ` (${b.path})` : ''}`;

// textStyles: the system's text styles ([{ name, size, weight }]). A heading already in the largest of them cannot be
// made larger: that is the system's limit, said as a gap, never taken off the score.
// → { score, findings: [{ kind, message, path }], limits: [{ kind, message, need }] }
export function visualFindings(facts, { textStyles = [] } = {}) {
  if (!facts) return { score: null, findings: [], limits: [] };
  const out = [], limits = [];
  const sizes = textStyles.map((t) => Number(t.size)).filter((n) => n > 0);
  const top = sizes.length ? Math.max(...sizes) : null;
  const topStyle = top != null ? textStyles.filter((t) => Number(t.size) === top).sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0))[0] : null;
  const atTop = (h) => topStyle && h.size >= top - 0.5 && h.weight >= (Number(topStyle.weight) || 0) - 1;
  const add = (kind, message, path = null) => out.push({ kind, message, path });
  // Alignment: a column whose parts start where it says they start, by more than 2px.
  for (const c of facts.containers ?? []) {
    if (c.row || c.grid || /center|end/.test(c.align ?? '')) continue;
    const lefts = c.kids.map((k) => k.left), min = Math.min(...lefts);
    const off = c.kids.filter((k) => k.left - min > 2);
    if (off.length) add('align', `the parts of ${label(c)} do not start on one line: ${off.map((k) => `${label(k)} sits ${k.left - min}px in`).join(', ')}`, c.path);
  }
  // Rhythm: one arrangement, several spaces between its parts.
  for (const c of facts.containers ?? []) {
    const g = (c.gaps ?? []).filter((x) => x >= 0);
    if (g.length < 2) continue;
    const distinct = [...new Set(g.map((x) => Math.round(x)))];
    if (Math.max(...g) - Math.min(...g) > 2) add('rhythm', `the space between the parts of ${label(c)} changes (${distinct.join(', ')}px): one spacing for one arrangement`, c.path);
  }
  // Touching: two parts of one of the engine's arrangements with no space between them.
  for (const c of facts.containers ?? []) if (c.engine && (c.gaps ?? []).some((x) => x < 1) && (c.gaps ?? []).some((x) => x >= 1) === false) add('touching', `the parts of ${label(c)} touch: give it a gap from the system's spacing`, c.path);
  // Few spacings on one page.
  const all = [...new Set((facts.containers ?? []).flatMap((c) => c.gaps ?? []).filter((x) => x >= 1).map((x) => Math.round(x)))].sort((a, b) => a - b);
  if (all.length > 4) add('spacings', `the page uses ${all.length} different spaces between parts (${all.join(', ')}px): keep to a few of the system's spacings`);
  // One main action in view.
  const p = facts.primaries ?? [];
  if (p.length > 1) add('primary', `${p.length} primary actions in view (${p.map((x) => `${x.name}${x.text ? ` "${x.text}"` : ''}`).join(', ')}): keep one, the rest secondary`);
  // Hierarchy.
  const t = facts.texts ?? [];
  const body = t.filter((x) => !x.level);
  const bodySize = body.length ? body.map((x) => x.size).sort((a, b) => a - b)[Math.floor(body.length / 2)] : null;
  const heads = t.filter((x) => x.level);
  const h1 = heads.filter((x) => x.level === 1);
  const largest = Math.max(0, ...t.map((x) => x.size));
  if (h1.length && h1[0].size < largest - 0.5) add('hierarchy', `the main heading "${h1[0].text}" (${h1[0].size}px) is not the largest text on the page (${largest}px): it reads as less important`, h1[0].path);
  for (const lv of [2, 3, 4]) {
    const here = heads.filter((x) => x.level === lv), above = heads.filter((x) => x.level < lv);
    for (const h of here) if (above.length && h.size > Math.min(...above.map((x) => x.size)) + 0.5) add('hierarchy', `the heading "${h.text}" (h${lv}, ${h.size}px) is larger than a heading above it in rank`, h.path);
  }
  const ranked = new Set(out.filter((f) => f.kind === 'hierarchy').map((f) => f.path));
  if (bodySize) for (const h of heads) {
    if (ranked.has(h.path) || h.size > bodySize || h.weight > Math.max(...body.map((x) => x.weight))) continue;
    if (atTop(h)) { if (!limits.some((l) => l.need === 'a heading text style')) limits.push({ kind: 'system', need: 'a heading text style', message: `the heading "${h.text}" is in the system's largest text style (${topStyle.name ?? `${top}px`}, ${top}px), the same as its body text: the system has no heading style; say so as a gap` }); continue; }
    add('hierarchy', `the heading "${h.text}" looks like body text (${h.size}px, weight ${h.weight}): use a larger or heavier text style`, h.path);
  }
  // Reading: a long line of text.
  for (const x of t) if (!x.level && x.lines >= 1 && x.chars / x.lines > 90 && x.chars > 90) add('reading', `"${x.text.slice(0, 40)}…" runs about ${Math.round(x.chars / x.lines)} characters a line: keep lines under 90 (a narrower column)`, x.path);
  const seen = new Set();
  const findings = out.filter((f) => !seen.has(f.message) && seen.add(f.message));
  const lost = findings.reduce((s, f) => s + (WEIGHT[f.kind] ?? 1), 0);
  noteFired('prototype-visual.mjs', findings);
  return { score: Math.max(0, 10 - lost), findings, limits };
}

export const visualLines = (v) => [...(v?.findings ?? []).map((f) => `⚠️  ${f.message}`), ...(v?.limits ?? []).map((l) => `ℹ️  ${l.message}`)];
