// What the Iconography, Typography and Visuals pages draw, held to what a person looking at them expects: an icon in the
// words' own colour and at an icon's size, inside its cell, a text style's sample that says something, its room not spent
// on numbers, and the icon drawn large with a line to see. Read from the page as drawn, by what it paints.
//
//   FOUNDATION_KINDS              the kinds of fault
//   ICON_MOST                     the largest an icon is drawn, in px: past it, its canvas was taken for its size
//   foundationExpression(page)    → an expression for that page's own window, giving [{ kind, where, ... }], or null for a
//                                   page this reads nothing of
//   foundationLine(finding)       → the finding in words
//   noteFoundations(findings)     what the pages read were found with, counted (check-fires.mjs)
import { noteFired } from './check-fires.mjs';

export const FOUNDATION_KINDS = ['iconcolour', 'iconsize', 'samplecrowded', 'iconunseen'];
export const ICON_MOST = 96;

// An icon with a part whose file names no colour takes its <svg>'s own: that has to be the words' colour, never the
// browser's black. A part that names one, on itself or on what holds it, is the system's to choose.
const ICONS = `(() => {
  const out = [], own = (e, stop) => { for (let x = e; x; x = x.parentElement) { if (x.hasAttribute('fill') || /(^|;)\\s*fill\\s*:/.test(x.getAttribute('style') || '')) return true; if (x === stop) return false; } return false; };
  for (const cell of document.querySelectorAll('#iconography .icon-chip')) {
    const svg = cell.querySelector('svg'), use = svg && svg.querySelector('use'); if (!svg || !svg.getClientRects().length) continue;
    const words = cell.querySelector('.color-chip-value'), where = (words || cell).textContent.trim(), s = getComputedStyle(svg), b = svg.getBoundingClientRect(), c = cell.getBoundingClientRect();
    const from = use ? document.getElementById((use.getAttribute('href') || '').slice(1)) : svg, plain = from ? getComputedStyle(from.parentElement).fill : '';
    const bare = from && [...from.querySelectorAll('path, circle, rect, ellipse, polygon, polyline, text')].some((e) => !e.closest('defs, clipPath, mask') && !own(e, from) && (!use || getComputedStyle(e).fill === plain));
    if (bare && s.fill !== s.color) out.push({ kind: 'iconcolour', where, drawn: s.fill, words: s.color });
    if (Math.max(b.width, b.height) > ${ICON_MOST} + 0.5 || b.left < c.left - 0.5 || b.right > c.right + 0.5) out.push({ kind: 'iconsize', where, width: Math.round(b.width), height: Math.round(b.height) });
  }
  return out;
})()`;

// A sample that cannot say its first four words beside its size alone is as large as its page lets it be: only the ones
// that still share their row with more numbers are a fault.
const SAMPLES = `(() => {
  const t = document.querySelector('#typography .cc-ty-table table'); if (!t || !t.getClientRects().length) return [];
  const beside = [...t.tHead.rows[0].cells].filter((c, i) => i > 2 && !c.classList.contains('cc-row-go') && c.textContent.trim() && c.getClientRects().length).map((c) => c.textContent.trim());
  if (!beside.length) return [];
  return [...t.tBodies[0].rows].flatMap((tr) => {
    const s = tr.querySelector('.cc-ty-sample span'), n = s && s.firstChild; if (!n || n.nodeType !== 3 || !s.clientWidth) return [];
    const r = document.createRange(); r.setStart(n, 0); r.setEnd(n, n.nodeValue.split(' ').slice(0, 4).join(' ').length);
    const need = Math.round(r.getBoundingClientRect().width);
    const room = Math.round(s.clientWidth - (s.scrollWidth > s.clientWidth ? parseFloat(getComputedStyle(s).fontSize) * 0.6 : 0));   // cut, it ends in three dots
    return need > room + 1 ? [{ kind: 'samplecrowded', where: tr.cells[0].textContent.trim(), need, room, beside: beside.length }] : [];
  });
})()`;

// The system's icon as Visuals draws it, large and in its lenses, painted again by itself with the page's own styles: one
// that leaves no mark is not there to see, whatever its shapes say. Under 0.2% of its box is no line of an icon's.
const LARGE = `(async () => {
  const out = [], KEEP = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'vector-effect', 'color', 'opacity', 'display', 'visibility', 'mask', 'fill-rule'];
  const seen = [...document.querySelectorAll('#identity .cc-bk-lens-icon, #visuals .cc-bk-lens-icon')].filter((s) => s.getClientRects().length && !(s.parentElement.closest('[clip-path]')));
  for (const svg of seen.slice(0, 1)) {
    const copy = svg.cloneNode(true), all = [svg, ...svg.querySelectorAll('*')], to = [copy, ...copy.querySelectorAll('*')];
    all.forEach((e, i) => { const cs = getComputedStyle(e); to[i].removeAttribute('class'); for (const k of KEEP) if (!(k === 'mask' && e === svg)) to[i].style.setProperty(k, cs.getPropertyValue(k)); });
    const size = 300; for (const k of ['x', 'y']) copy.removeAttribute(k); copy.setAttribute('width', size); copy.setAttribute('height', size); copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    try { await img.decode(); } catch (e) { continue; }
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, size, size);
    const px = cx.getImageData(0, 0, size, size).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 40) n++;
    const name = document.querySelector('.cc-bk-lens-name');
    if (n < size * size * 0.002) out.push({ kind: 'iconunseen', where: name ? name.textContent.trim() : 'the icon' });
  }
  return out;
})()`;

export const foundationExpression = (page) => ({ iconography: ICONS, typography: SAMPLES, identity: LARGE, visuals: LARGE })[page] ?? null;

export function foundationLine(f) {
  if (f.kind === 'iconcolour') return `the icon ${f.where} names no colour and is drawn ${f.drawn}, where the words beside it are ${f.words}`;
  if (f.kind === 'iconsize') return `the icon ${f.where} is drawn ${f.width} × ${f.height}px, past ${ICON_MOST}px or the edge of its cell`;
  if (f.kind === 'iconunseen') return `${f.where}, drawn large, leaves no line to see`;
  return `the sample of ${f.where} has ${f.room}px and its first words take ${f.need}px, with ${f.beside} more ${f.beside === 1 ? 'column' : 'columns'} of values beside it`;
}

export const noteFoundations = (found) => noteFired('foundation-pictures.mjs', found, { kinds: FOUNDATION_KINDS });
