// depth-scene.mjs - how the Visuals page lays out its Depth drawing: where the system's own products usually put the surfaces
// it stacks. The drawing is an example, never a page of the system, so it takes only the usual arrangement: the bar at the top
// (or down the side) with its usual size, and the cards in as many columns, with the margins and the height, they usually have.
//
// depthScene(products, layers) → { bar: { at: 'top'|'side', size }, cards: { columns, left, right, gap, top, height }, pages } or null
//   products: { [key]: { w, h, boxes: { [component]: [[x, y, w, h]] } } }, each product's page as it opens (product-shots.mjs)
//   layers: depthLayers().layers, each { role, name }
// Lengths are shares of the page, 0 to 1. A part no page shows is left out, and the drawing keeps its own place for it.

const words = (n) => String(n).replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_\s]+/g, ' ').trim().toLowerCase();
const median = (list) => { const a = [...list].sort((x, y) => x - y); return a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2; };
const share = (n) => Math.round(n * 1000) / 1000;
const within = (n, low, high) => Math.min(high, Math.max(low, n));
// The most common value, the larger of two as common.
const usual = (list) => [...new Set(list)].sort((a, b) => list.filter((x) => x === b).length - list.filter((x) => x === a).length || b - a)[0];

export function depthScene(products = {}, layers = []) {
  const pages = Object.values(products ?? {}).filter((p) => p?.w > 0 && p?.h > 0 && p.boxes);
  const boxesOf = (page, role) => {
    const name = layers.find((l) => l.role === role)?.name; if (!name) return [];
    const own = Object.keys(page.boxes).find((c) => words(c) === name) ?? Object.keys(page.boxes).find((c) => words(c).endsWith(` ${name}`));
    return own ? page.boxes[own].map(([x, y, w, h]) => ({ x: x / page.w, y: y / page.h, w: w / page.w, h: h / page.h })) : [];
  };
  const seen = new Set(), bars = [], grids = [];
  for (const page of pages) {
    const bar = boxesOf(page, 'header')[0];
    // Along the top, or down the side; one that is neither (a header inside something else, or one that fills the page) says nothing.
    const at = !bar ? null : bar.w >= 0.8 && bar.h <= 0.3 && bar.y < 0.1 ? 'top' : bar.h >= 0.8 && bar.w <= 0.4 && bar.x < 0.05 ? 'side' : null;
    if (at) { bars.push({ at, size: at === 'top' ? bar.h : bar.w }); seen.add(page); }
    // Its first row of cards: those that start level with the topmost, side by side.
    const cards = boxesOf(page, 'card').sort((a, b) => a.y - b.y || a.x - b.x), row = cards.filter((c) => Math.abs(c.y - cards[0].y) < 0.01).sort((a, b) => a.x - b.x);
    if (row.length > 4 || !row.length || row.some((c, i) => i && c.x < row[i - 1].x + row[i - 1].w - 0.01)) continue;
    grids.push({ columns: row.length, left: row[0].x, right: 1 - row.at(-1).x - row.at(-1).w, gap: row.length > 1 ? row[1].x - row[0].x - row[0].w : null, top: row[0].y, height: median(row.map((c) => c.h)) }); seen.add(page);
  }
  if (!seen.size) return null;
  const out = { bar: null, cards: null, pages: seen.size };
  if (bars.length) { const at = bars.filter((b) => b.at === 'side').length > bars.length / 2 ? 'side' : 'top'; out.bar = { at, size: share(within(median(bars.filter((b) => b.at === at).map((b) => b.size)), 0.05, 0.3)) }; }
  if (grids.length) {
    const columns = usual(grids.map((g) => g.columns)), same = grids.filter((g) => g.columns === columns), gaps = same.map((g) => g.gap).filter((g) => g != null);
    out.cards = { columns, left: share(within(median(same.map((g) => g.left)), 0, 0.4)), right: share(within(median(same.map((g) => g.right)), 0, 0.4)), gap: share(within(gaps.length ? median(gaps) : 0.02, 0, 0.1)), top: share(within(median(grids.map((g) => g.top)), 0, 0.5)), height: share(within(median(same.map((g) => g.height)), 0.12, 0.8)) };
  }
  return out;
}
