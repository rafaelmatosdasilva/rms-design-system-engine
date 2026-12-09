// option-parts.mjs - for each part of a component, which option changes which of its values, read from Figma.
//
// A developer read which option moves which part from the list of variants, one variant at a time, and a binding lost
// in a variant nobody opened stayed hidden. Here every option of every variant axis is held against the resting variant
// (the one the component starts on): the variant that differs from it on that axis alone, layer by layer, each value the
// layer has in Figma (each variable it binds, its opacity, its border's weight, its text size and style, its padding and
// gap, whether it shows, what it sets on an instance it holds). A value bound to a variable at rest and to none in the
// option is said as a binding lost. An option no variant draws beside the resting ones is said as not drawn.
//
//   optionParts(skeleton entry, properties) → { rest, parts, options, cells } | null
//     skeleton entry: figma-skeleton.snapshot.json[name] ({ variants: [[name, tree index]], trees, binds, looks })
//     properties: figma-component-props.snapshot.json[name].properties (the VARIANT axes, their options and default)
//     rest: { axis: option }; parts: [{ place, name }] (place '' is the component itself, '1.0' the first layer of the
//     second); options: [{ axis, option, variant | null }]; cells: [{ place, axis, option, changes: [{ field, from, to,
//     lost? }] }], only the cells where something changes.
//   FIELD_WORDS                             each value's name in words, as a person says it
//   CSS_OF                                  the CSS property the code paints each value with, for the browser to compare
//
// Pure: nothing is read or written here.

const strip = (k) => String(k).replace(/#[^#]*$/, '').trim();
const low = (x) => String(x).trim().toLowerCase();
export const axesOfName = (vn) => Object.fromEntries(String(vn).split(/,\s*/).map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]));

export const FIELD_WORDS = {
  fills: 'fill', strokes: 'border colour', effects: 'shadow', opacity: 'opacity', strokeWeight: 'border width',
  topLeftRadius: 'corner', topRightRadius: 'corner', bottomRightRadius: 'corner', bottomLeftRadius: 'corner', cornerRadius: 'corner',
  paddingTop: 'padding top', paddingRight: 'padding right', paddingBottom: 'padding bottom', paddingLeft: 'padding left', itemSpacing: 'gap',
  fontSize: 'text size', fontWeight: 'text weight', lineHeight: 'line height', letterSpacing: 'letter spacing', fontFamily: 'font',
  width: 'width', height: 'height', minWidth: 'minimum width', minHeight: 'minimum height', visible: 'shown',
  'look:opacity': 'opacity', 'look:border': 'border width', 'look:size': 'text size', 'tree:hidden': 'shown', 'tree:pad': 'padding', 'tree:gap': 'gap', 'style:text': 'text style',
};
// The CSS property each value paints with: a fill on a text layer is its colour, on any other its background.
export const CSS_OF = {
  fills: 'background-color', 'fills:text': 'color', strokes: 'border-color', opacity: 'opacity', 'look:opacity': 'opacity', strokeWeight: 'border-width', 'look:border': 'border-width',
  topLeftRadius: 'border-top-left-radius', topRightRadius: 'border-top-right-radius', bottomRightRadius: 'border-bottom-right-radius', bottomLeftRadius: 'border-bottom-left-radius',
  paddingTop: 'padding-top', paddingRight: 'padding-right', paddingBottom: 'padding-bottom', paddingLeft: 'padding-left', 'tree:pad': 'padding', itemSpacing: 'gap', 'tree:gap': 'gap',
  fontSize: 'font-size', 'look:size': 'font-size', fontWeight: 'font-weight', lineHeight: 'line-height', letterSpacing: 'letter-spacing', 'tree:hidden': 'display', effects: 'box-shadow',
};

// The layer at a place in a tree ('' the root, '1.0' the first child of the second).
const nodeAt = (tree, place) => { let n = tree; for (const i of place ? place.split('.') : []) n = n?.c?.[Number(i)]; return n ?? null; };
// Every place of a tree, depth first; an instance's own layers are its component's, never walked.
function placesOf(tree) {
  const out = [['', tree]];
  const walk = (t, at) => (t?.c ?? []).forEach((c, i) => { const p = at ? `${at}.${i}` : String(i); out.push([p, c]); if (c.t !== 'INSTANCE') walk(c, p); });
  walk(tree, '');
  return out;
}
const said = (v) => (Array.isArray(v) ? v.map(said).join(' + ') : v && typeof v === 'object' ? JSON.stringify(v) : v == null ? '' : String(v));

// Every value a layer has in one variant: { field: value }, a variable's name in braces, a number as it is.
function valuesAt(sk, vn, tree, place) {
  const out = {};
  for (const [f, v] of Object.entries(sk.binds?.[vn]?.[place] ?? {})) out[f] = `{${said(v)}}`;
  const l = sk.looks?.[vn]?.[place] ?? {};
  if (l.opacity != null && out.opacity == null) out['look:opacity'] = String(l.opacity);
  if (l.border && out.strokeWeight == null) out['look:border'] = [].concat(l.border.w).join(' ');
  if (l.size != null && out.fontSize == null) out['look:size'] = String(l.size);
  const n = nodeAt(tree, place);
  if (n) {
    out['tree:hidden'] = n.hidden ? 'hidden' : 'shown';
    if (n.layout && !['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].some((k) => out[k])) out['tree:pad'] = [].concat(n.layout.pad).join(' ');
    if (n.layout && out.itemSpacing == null) out['tree:gap'] = String(n.layout.gap ?? 0);
    if (n.styles?.text) out['style:text'] = n.styles.text;
    for (const [k, v] of Object.entries(n.with ?? {})) out[`with:${k}`] = said(v);
  }
  return out;
}

export function optionParts(sk, properties = {}) {
  if (!sk?.variants?.length || !sk.trees?.length) return null;
  const axes = Object.entries(properties ?? {}).filter(([, d]) => d?.type === 'VARIANT' && Array.isArray(d.variantOptions) && d.variantOptions.length > 1)
    .map(([k, d]) => ({ name: strip(k), options: d.variantOptions.map(String), def: d.defaultValue != null ? String(d.defaultValue) : null }));
  if (!axes.length) return null;
  const variants = sk.variants.map(([vn, i]) => ({ vn, tree: sk.trees[i], on: Object.fromEntries(Object.entries(axesOfName(vn)).map(([k, v]) => [low(k), low(v)])) }));
  const find = (want) => variants.find((v) => axes.every((a) => v.on[low(a.name)] === low(want[a.name])));
  // The resting variant: every axis on its default; else the first variant drawn.
  const byDefault = Object.fromEntries(axes.map((a) => [a.name, a.def ?? a.options[0]]));
  const restV = find(byDefault) ?? variants[0];
  const rest = Object.fromEntries(axes.map((a) => [a.name, a.options.find((o) => low(o) === restV.on[low(a.name)]) ?? byDefault[a.name]]));
  const restPlaces = placesOf(restV.tree);
  const parts = restPlaces.map(([place, n]) => ({ place, name: place === '' ? 'the component' : String(n?.n ?? place) }));
  const options = [], cells = [];
  for (const a of axes) for (const o of a.options) {
    if (low(o) === low(rest[a.name])) continue;
    const v = find({ ...rest, [a.name]: o });
    options.push({ axis: a.name, option: o, variant: v?.vn ?? null });
    if (!v) continue;
    // A layer is the same layer in the option when it sits at the same place under the same name.
    for (const [place, n] of restPlaces) {
      const m = nodeAt(v.tree, place);
      if (place !== '' && (!m || m.n !== n.n)) continue;
      const was = valuesAt(sk, restV.vn, restV.tree, place), is = valuesAt(sk, v.vn, v.tree, place);
      const changes = [];
      for (const f of new Set([...Object.keys(was), ...Object.keys(is)])) {
        if ((was[f] ?? '') === (is[f] ?? '')) continue;
        // A variable at rest and none in the option, where nothing else binds the same value: a binding lost.
        const lost = /^\{/.test(was[f] ?? '') && is[f] == null;
        changes.push({ field: f, from: was[f] ?? null, to: is[f] ?? null, ...(lost ? { lost: true } : {}) });
      }
      if (changes.length) cells.push({ place, axis: a.name, option: o, changes });
    }
  }
  const touched = new Set(cells.map((c) => c.place));
  return { rest, parts: parts.filter((p) => touched.has(p.place)), options, cells };
}

// One value's change in words: "fill {surface/raised} → {surface/hover}", "shown → hidden", "binding lost".
export function changeWords(c) {
  const name = FIELD_WORDS[c.field] ?? (c.field.startsWith('with:') ? c.field.slice(5) : c.field);
  return `${name} ${c.from ?? 'none'} → ${c.to ?? 'none'}${c.lost ? ' (binding lost)' : ''}`;
}
