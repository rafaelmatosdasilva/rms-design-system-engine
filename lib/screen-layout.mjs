// screen-layout.mjs - what designed screens say about layout, for a system that has no layout components or templates.
//
// Most design systems have screens before they have templates. Each screen already shows how the system arranges its
// components: the page padding, the spacing between sections, rows and columns, which components sit where. This reads
// the screens (a read-only Plugin API capture, SCREEN_CAPTURE_JS) and turns each one into a prototype starting point:
// the same arrangement in the engine's neutral pieces, the system's own components in their places, with their options.
// Nothing is copied that the system does not own: a frame's own fill or border, a detached look-alike, a typed number,
// a local component, all become lines on the gaps list instead. Across screens it also says what repeats: the spacing
// habits, and structures worth making into templates.
//
// Pure except SCREEN_CAPTURE_JS (run in Figma, never writes).

// Run with use_figma or figma-cli (`figma-cli eval`) on the file, with SCREEN_IDS replaced by the screens' node ids.
// It only reads: no node, variable or style is created or changed.
export const SCREEN_CAPTURE_JS = `
const SCREEN_IDS = __SCREEN_IDS__;
const names = new Map();
async function varName(id) { if (!id) return null; if (names.has(id)) return names.get(id); let n = null; try { const v = await figma.variables.getVariableByIdAsync(id); n = v ? v.name : null; } catch (e) {} names.set(id, n); return n; }
async function bound(node, key) { const b = node.boundVariables && node.boundVariables[key]; const id = Array.isArray(b) ? (b[0] && b[0].id) : (b && b.id); return varName(id); }
async function styleName(id) { if (!id || typeof id !== 'string') return null; try { const s = await figma.getStyleByIdAsync(id); return s ? s.name : null; } catch (e) { return null; } }
async function paintVar(node, key) { const p = Array.isArray(node[key]) ? node[key].find((x) => x.visible !== false) : null; if (!p) return null; const id = p.boundVariables && p.boundVariables.color && p.boundVariables.color.id; return { var: await varName(id), type: p.type }; }
async function frameFacts(n) {
  const out = { layout: n.layoutMode || 'NONE', wrap: n.layoutWrap === 'WRAP', fillW: n.layoutSizingHorizontal === 'FILL', fillH: n.layoutSizingVertical === 'FILL' };
  if (out.layout !== 'NONE') {
    out.gap = n.itemSpacing; out.gapVar = await bound(n, 'itemSpacing');
    out.pad = [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft];
    out.padVars = [await bound(n, 'paddingTop'), await bound(n, 'paddingRight'), await bound(n, 'paddingBottom'), await bound(n, 'paddingLeft')];
    out.align = n.counterAxisAlignItems; out.justify = n.primaryAxisAlignItems;
    if (n.layoutMode === 'GRID') out.columns = n.gridColumnCount;
  }
  out.clips = !!n.clipsContent; out.hugW = n.layoutSizingHorizontal === 'HUG'; out.hugH = n.layoutSizingVertical === 'HUG';
  out.fill = await paintVar(n, 'fills'); out.stroke = await paintVar(n, 'strokes');
  out.radius = typeof n.cornerRadius === 'number' ? n.cornerRadius : null; out.radiusVar = await bound(n, 'topLeftRadius');
  return out;
}
// A list (more than three of one component in a row) keeps its first three: how many it shows is its data, and a long
// one would not fit in one answer. The ones left out are counted (more).
async function kids(n, depth) {
  const out = []; let more = 0, run = null, count = 0;
  if ('children' in n && depth < 14) for (const k of n.children) {
    const c = await walk(k, depth + 1); if (!c) continue;
    if (c.kind === 'instance' && run === c.component) { count++; if (count > 3) { more++; continue; } } else { run = c.kind === 'instance' ? c.component : null; count = 1; }
    out.push(c);
  }
  return { children: out, ...(more ? { more } : {}) };
}
// Where each node sits on its screen (x, y from the screen's top left corner), and whether it fills its parent.
let origin = null;
function placeOf(n) {
  const b = n.absoluteBoundingBox;
  if (!b || !origin) return {};
  return { x: Math.round(b.x - origin.x), y: Math.round(b.y - origin.y) };
}
async function walk(n, depth) {
  if (!n || n.visible === false) return null;
  const base = { name: n.name, w: Math.round(n.width), h: Math.round(n.height), ...placeOf(n), fillW: n.layoutSizingHorizontal === 'FILL', fillH: n.layoutSizingVertical === 'FILL', absolute: n.layoutPositioning === 'ABSOLUTE' };
  if (n.type === 'INSTANCE') {
    const main = await n.getMainComponentAsync();
    const set = main && main.parent && main.parent.type === 'COMPONENT_SET' ? main.parent : null;
    const props = {};
    for (const [k, v] of Object.entries(n.componentProperties || {})) {
      let value = v.value;
      if (v.type === 'INSTANCE_SWAP' && typeof value === 'string') { try { const sw = await figma.getNodeByIdAsync(value); value = sw ? (sw.parent && sw.parent.type === 'COMPONENT_SET' ? sw.parent.name : sw.name) : value; } catch (e) {} }
      props[k.replace(/#[\\d:]+$/, '')] = value;
    }
    // Its inside too: a screen is often itself a component, and what is not a system component is read as layout.
    // Only a large one that holds other components (a screen, a panel): a button with an icon is just a button.
    const holds = depth === 0 || (n.width * n.height > 20000 && !!(n.findOne && n.findOne((x) => x.type === 'INSTANCE')));
    // The words a small instance shows (its overrides included), for the drawing to write where no option does.
    const texts = holds || !n.findAll ? [] : n.findAll((x) => x.type === 'TEXT' && x.visible !== false).slice(0, 8).map((x) => String(x.characters || '').trim()).filter(Boolean);
    return { kind: 'instance', ...base, component: set ? set.name : (main ? main.name : n.name), remote: main ? !!main.remote : null, props, ...(texts.length ? { texts } : holds ? {} : { textless: true }), ...(holds ? { ...(await frameFacts(n)), ...(await kids(n, depth)) } : {}) };
  }
  if (n.type === 'TEXT') {
    return { kind: 'text', ...base, text: String(n.characters || '').slice(0, 160), style: await styleName(n.textStyleId), size: typeof n.fontSize === 'number' ? n.fontSize : null, weight: typeof n.fontWeight === 'number' ? n.fontWeight : null, fill: await paintVar(n, 'fills') };
  }
  // A frame detached from a component instance: the component it was (by its own name when the file holds it, else
  // the layer's name, which detaching keeps), so a detach repeated across products reads as the system asked to change.
  let detached = null;
  try { const di = n.detachedInfo; if (di) { const main = di.type === 'local' && di.componentId ? await figma.getNodeByIdAsync(di.componentId) : null; detached = main ? (main.parent && main.parent.type === 'COMPONENT_SET' ? main.parent.name : main.name) : n.name; } } catch (e) {}
  if ('children' in n) return { kind: 'frame', ...base, type: n.type, ...(detached ? { detached } : {}), ...(await frameFacts(n)), ...(await kids(n, depth)) };
  return { kind: 'shape', ...base, type: n.type };
}
// Every layer on the screen detached from its component, inside the components it holds too: the tree above stops at a
// small component, and a detached layer inside one is as detached. at: where it sits, its nearest three holders.
async function detachesOf(root) {
  const out = [], seen = new Set();
  async function look(n, path) {
    if (!n || seen.has(n.id) || out.length >= 60) return;
    seen.add(n.id);
    let di = null; try { di = n.detachedInfo; } catch (e) {}
    if (di) {
      let main = null; try { main = di.type === 'local' && di.componentId ? await figma.getNodeByIdAsync(di.componentId) : null; } catch (e) {}
      out.push({ id: n.id, name: main ? (main.parent && main.parent.type === 'COMPONENT_SET' ? main.parent.name : main.name) : n.name, at: path.slice(-3).join(' / '), ...(di.type === 'library' ? { library: true } : {}) });
    }
    if (n.type === 'INSTANCE') { let m = null; try { m = await n.getMainComponentAsync(); } catch (e) {} if (m && !m.remote) await look(m, [m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent.name : m.name]); return; }
    if ('children' in n) for (const k of n.children) await look(k, path.concat(n.name));
  }
  await look(root, []);
  return out;
}
// Defaults left out, so a whole window fits in one answer: no fill, no padding, no variable, square corners.
function prune(o) {
  if (Array.isArray(o)) return o.map(prune);
  if (!o || typeof o !== 'object') return o;
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v == null || v === false || (k === 'radius' && v === 0) || (k === 'gap' && v === 0) || (k === 'layout' && v === 'NONE')) continue;
    if (Array.isArray(v) && (!v.length || v.every((x) => x == null || x === 0)) && k !== 'children') continue;
    if ((k === 'align' || k === 'justify') && v === 'MIN') continue;
    out[k] = prune(v);
  }
  return out;
}
const screens = [];
// The mode each variable collection resolves to on the screen (a screen made in Dark is drawn in Dark).
async function modesOf(node) {
  const out = {};
  for (const [cid, mid] of Object.entries(node.resolvedVariableModes || {})) {
    try { const c = await figma.variables.getVariableCollectionByIdAsync(cid); const m = c && c.modes.find((x) => x.modeId === mid); if (c && m) out[c.name] = m.name; } catch (e) {}
  }
  return out;
}
// One answer holds at most BUDGET characters (use_figma returns at most 20 KB): the screens that do not fit are left
// for the next run (left). A screen too large on its own is cut: its words first, then its deepest layers (cut), then
// its last layers (more).
const BUDGET = 19000;
const size = (o) => JSON.stringify(o).length;
function wordless(o) { if (Array.isArray(o)) return o.map(wordless); if (!o || typeof o !== 'object') return o; const out = {}; for (const [k, v] of Object.entries(o)) { if (k === 'texts') continue; out[k] = k === 'text' && typeof v === 'string' ? v.slice(0, 24) : wordless(v); } return out; }
function cutAt(o, depth, d) { if (!o || typeof o !== 'object' || !o.children) return o; const out = { ...o }; if (d >= depth) { delete out.children; delete out.more; out.cut = true; } else out.children = o.children.map((k) => cutAt(k, depth, d + 1)); return out; }
const left = [];
let used = 300;
for (const id of SCREEN_IDS) {
  if (left.length) { left.push(id); continue; }
  const node = await figma.getNodeByIdAsync(id); if (!node) continue;
  origin = node.absoluteBoundingBox;
  const s = { id, name: node.name, modes: await modesOf(node), detaches: await detachesOf(node), tree: prune(await walk(node, 0)) };
  if (size(s) > BUDGET - 300) { s.tree = wordless(s.tree); s.cut = true; }
  for (let d = 12; d >= 1 && size(s) > BUDGET - 300; d--) s.tree = cutAt(s.tree, d, 0);
  // Still too large (a screen of very many layers side by side): its first layers, as many as fit; the rest counted.
  while (size(s) > BUDGET - 300 && s.tree.children && s.tree.children.length > 1) { const k = s.tree.children.length, keep = Math.floor(k / 2); s.tree = { ...s.tree, children: s.tree.children.slice(0, keep), more: (s.tree.more || 0) + k - keep }; }
  if (screens.length && used + size(s) > BUDGET) { left.push(id); continue; }
  screens.push(s); used += size(s) + 1;
}
return { _captured: new Date().toISOString(), _note: 'Read-only capture of designed screens (screen-layout.mjs).', screens, ...(left.length ? { left } : {}) };
`;

export function screenCaptureScript(ids) {
  return SCREEN_CAPTURE_JS.replace('__SCREEN_IDS__', JSON.stringify(ids.map((i) => String(i).replace('-', ':'))));
}

const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
// The system's colour token a Figma variable names ("semantic/surface/elevationLow/color" → its short name), or null.
const colourToken = (v, scales) => { if (!v) return null; const short = String(v).replace(/\/colou?r$/, ''); return (scales.colors ?? []).some((t) => t.name === short) ? short : null; };

// The spacing token for a gap or a padding: the variable it is bound to, else the token with the same value.
function spacingFor(value, varName, scales, notes, where) {
  if (varName) {
    const t = scales.spacing.find((s) => key(s.name) === key(varName));
    if (t) return t.name;
  }
  if (!value) return 'none';
  const t = scales.spacing.find((s) => parseFloat(s.value) === value);
  if (t) { if (!varName) notes.push({ kind: 'token', need: `${where}: ${value}px typed, not bound to ${t.name}` }); return t.name; }
  notes.push({ kind: 'token', need: `a spacing token for ${value}px (${where} uses it, the system has none)` });
  return 'none';
}

// The text style a text layer uses: its style by name, else the style with its size and weight.
function textStyleFor(node, scales) {
  if (node.style) { const t = scales.text.find((s) => key(s.name) === key(node.style) || key(node.style).endsWith(key(s.name))); if (t) return t.name; }
  const t = scales.text.find((s) => parseFloat(s.size) === node.size && (!node.weight || String(s.weight) === String(node.weight)));
  return t ? t.name : null;
}

// One instance's props, in the catalog's names and values; what the catalog does not list is left out.
function propsFor(node, def) {
  const out = {};
  for (const [k, v] of Object.entries(node.props ?? {})) {
    const name = Object.keys(def.props ?? {}).find((p) => key(p) === key(k));
    // The state the screen shows it in (State=Disabled), which the catalog leaves out of the options a person picks:
    // kept as a note, so the drawing turns on the class the code has for it.
    if (!name && /^state$/i.test(k) && typeof v === 'string' && !/^(default|rest|idle|enabled)$/i.test(v)) { out.figmaState = v; continue; }
    if (!name) continue;
    const p = def.props[name];
    if (p.type === 'enum') { const val = (p.values ?? []).find((x) => key(x) === key(v)); if (val != null) out[name] = val; }
    else if (p.type === 'boolean') out[name] = v === true || /^true$/i.test(String(v));
    else if (p.type === 'text' && typeof v === 'string') out[name] = v;
    // A swapped-in icon (iconContent: Icon-fill-color): its name, which the drawing looks up in the system's icons.
    else if (p.type === 'slot' && typeof v === 'string' && /icon|glyph/i.test(v)) out[name] = v;
  }
  return out;
}

// The slots inside a component instance (Figma's SLOT frames), outermost first; its own parts are not slots.
function slotsOf(node) {
  const out = [];
  const walk = (n) => { for (const k of n.children ?? []) { if (k.type === 'SLOT') out.push(k); else if (k.kind === 'frame') walk(k); } };
  walk(node);
  return out;
}

// A screen's capture → { prototype: composition, gaps: [...] } in the engine's pieces and the system's components.
// drawable: the components the code has (one Figma has and the code lacks keeps what the screen put inside it).
export function screenToPrototype(screen, { catalog = { components: {} }, scales = { spacing: [], text: [] }, drawable = null } = {}) {
  const gaps = [];
  const notes = [];
  const comps = catalog.components ?? {};
  const byKey = new Map(Object.keys(comps).map((n) => [key(n), n]));
  const where = screen.name;
  const convert = (node, depth, parentLayout = null) => {
    if (!node) return null;
    // A layer placed over the layout (Figma's absolute position: connector lines, a background) is out of its flow.
    if (depth > 0 && node.absolute) {
      if (node.kind !== 'shape' || node.w * node.h < (screen.tree?.w ?? 0) * (screen.tree?.h ?? 0) * 0.5) notes.push({ kind: 'layout', need: `"${node.name}" in ${where} is placed over the layout in Figma: left out of the drawing` });
      return null;
    }
    if (node.kind === 'instance') {
      const name = byKey.get(key(node.component)) ?? byKey.get(key(String(node.component).split('/').pop()));
      // The words the instance shows and its size on the screen: notes the drawing uses, never options.
      // The size is kept for a component the code lacks (it has no CSS); for one it has, only how it fills its parent.
      const notesOf = (unbuilt) => ({ ...(node.texts?.length ? { content: node.texts } : {}), ...(node.textless ? { textless: true } : {}),
        ...(unbuilt || node.fillW || node.fillH ? { box: { ...(unbuilt ? { w: node.w, h: node.h } : {}), ...(node.fillW ? { fillW: true } : {}), ...(node.fillH ? { fillH: true } : {}) } } : {}) });
      // A system component with slots keeps what the screen put in them, each slot as its own arrangement. One the
      // code has not built yet keeps its whole inside, so the page still shows what the screen holds there.
      if (name) {
        const unbuilt = drawable && !drawable.has(name) && (node.children ?? []).length;
        let inside;
        if (unbuilt) {
          // Its own arrangement (padding, spacing, direction) holds what is inside, slots included, filling the box.
          const own = convert({ ...node, kind: 'frame', ownLook: true, stroke: null, radius: null, fillW: false, fillH: false }, depth + 1, null);
          if (own && ['Stack', 'Row', 'Columns'].includes(own.component)) own.props = { ...own.props, grow: true };
          inside = own ? [own] : [];
        } else inside = slotsOf(node).map((sl) => convert({ ...sl, kind: 'frame' }, depth + 1, node.layout ?? 'NONE')).filter(Boolean);
        // One the code has not built keeps the surface the screen gives it, when it is one of the system's colours.
        const look = unbuilt && colourToken(node.fill?.var, scales) ? { surface: colourToken(node.fill.var, scales) } : {};
        return { component: name, props: { ...propsFor(node, comps[name]), ...notesOf(!!unbuilt), ...look }, ...(inside.length ? { children: inside } : {}) };
      }
      // A local component that holds others (a whole screen, a panel) is not a system part: read its inside as layout,
      // and say it is a structure the system could own (a template, or a component).
      if ((node.children ?? []).length) {
        gaps.push({ kind: depth === 0 || node.w * node.h > 200000 ? 'pattern' : 'component', need: `${String(node.component).replace(/^[._]+/, '')} as a system ${depth === 0 || node.w * node.h > 200000 ? 'template' : 'component'} (a local component in Figma, read here as layout)` });
        return convert({ ...node, kind: 'frame' }, depth, parentLayout);
      }
      const icon = /icon|glyph|symbol/i.test(node.component);
      return { component: 'Missing', props: { need: String(node.component), kind: icon ? 'icon' : 'component', box: { w: node.w, h: node.h } } };
    }
    if (node.kind === 'text') {
      const style = textStyleFor(node, scales);
      if (!style && scales.text.length) notes.push({ kind: 'token', need: `text "${node.text.slice(0, 30)}" in ${where} uses no text style (${node.size ?? '?'}px)` });
      const ink = colourToken(node.fill?.var, scales);
      return { component: 'Text', props: { text: node.text, ...(style ? { style } : {}), ...(ink ? { color: ink } : {}), as: depth <= 1 && node.size && scales.text.length && node.size >= Math.max(...scales.text.map((t) => parseFloat(t.size))) ? 'h1' : 'p' } };
    }
    if (node.kind === 'shape') { gaps.push({ kind: 'component', need: `a divider or decoration (${node.type.toLowerCase()} layers in ${where})` }); return null; }
    if (node.kind !== 'frame') return null;
    // A frame with a look of its own (a surface, a border, a corner) is a container the system has no component for.
    if (depth > 0 && !node.ownLook && (node.fill || node.stroke)) {
      const look = [node.fill && `fill ${node.fill.var ?? 'with no variable'}`, node.stroke && `border ${node.stroke.var ?? 'with no variable'}`, node.radius && `corner ${node.radiusVar ?? node.radius + 'px'}`].filter(Boolean).join(', ');
      gaps.push({ kind: 'pattern', need: `a container component like "${node.name}" (${look})` });
    }
    const kids = (node.children ?? []).map((k) => convert(k, depth + 1, node.layout ?? 'NONE')).filter(Boolean);
    const layout = node.layout ?? 'NONE';
    const piece = depth === 0 ? 'Page' : layout === 'HORIZONTAL' ? 'Row' : layout === 'GRID' ? 'Columns' : 'Stack';
    if (layout === 'NONE' && kids.length > 1) notes.push({ kind: 'layout', need: `"${node.name}" in ${where} has no auto layout: read as a stack` });
    const props = {};
    if (layout !== 'NONE') {
      const gap = spacingFor(node.gap, node.gapVar, scales, notes, `"${node.name}" gap`);
      if (gap !== 'none') props.gap = gap;
      const pads = node.pad ?? [0, 0, 0, 0];
      if (pads.every((v) => v === pads[0])) {
        const pad = spacingFor(pads[0], (node.padVars ?? []).find(Boolean), scales, notes, `"${node.name}" padding`);
        if (pad !== 'none') props.padding = pad;
      } else {
        // Sides that differ (16 left and right, none above) keep each side's token.
        ['Top', 'Right', 'Bottom', 'Left'].forEach((side, i) => { const t = spacingFor(pads[i], node.padVars?.[i], scales, notes, `"${node.name}" padding ${side.toLowerCase()}`); if (t !== 'none') props[`padding${side}`] = t; });
      }
      if (piece !== 'Columns' && node.align && node.align !== 'MIN') props.align = { CENTER: 'center', MAX: 'end', BASELINE: piece === 'Row' ? 'baseline' : 'start' }[node.align] ?? 'start';
      if (piece === 'Row' && node.justify === 'SPACE_BETWEEN') props.justify = 'between';
      if (piece === 'Row' && node.wrap) props.wrap = true;
      if (piece === 'Columns' && node.columns) props.count = String(Math.min(4, Math.max(2, node.columns)));
    }
    // A wrapper with one child and no spacing of its own adds nothing to the arrangement.
    // Figma's Fill container: along its parent's direction the piece takes the room left (grow); across it, children
    // that all fill make the parent stretch them. The screen's own width sets the page.
    if (depth > 0 && ((parentLayout === 'HORIZONTAL' && node.fillW) || (parentLayout !== 'HORIZONTAL' && node.fillH))) props.grow = true;
    // Fill across its parent (a column's full width), whatever the parent's alignment: Figma's Fill wins over it.
    if (depth > 0 && parentLayout && ((parentLayout === 'HORIZONTAL' && node.fillH) || (parentLayout !== 'HORIZONTAL' && node.fillW))) props.stretch = true;
    const across = (node.children ?? []).filter((k) => k.kind !== 'text' && k.kind !== 'shape');
    if (piece !== 'Columns' && !props.align && across.length && across.every((k) => (layout === 'HORIZONTAL' ? k.fillH : k.fillW))) props.align = 'stretch';
    // A surface bound to one of the system's colour tokens is drawn with it (still a container the system could own).
    if (depth > 0 && piece !== 'Page' && colourToken(node.fill?.var, scales)) props.surface = colourToken(node.fill.var, scales);
    if (depth === 0 && node.w) props.width = String(node.w);
    // A fixed height (a window) is kept, and what overflows a frame that clips is cut, as in Figma.
    if (depth === 0 && node.h && node.clips && !node.hugH) props.height = String(node.h);
    if (node.clips && (depth === 0 || !node.hugH)) props.clip = true;
    if (depth === 0 && screen.modes && Object.keys(screen.modes).length) props.mode = Object.values(screen.modes).join(', ');
    if (depth > 0 && kids.length === 1 && !Object.keys(props).length) return kids[0];
    return { component: piece, props, children: kids };
  };
  const prototype = convert(screen.tree, 0) ?? { component: 'Page', props: {}, children: [] };
  return { prototype, gaps: [...gaps, ...notes].map((g) => ({ ...g, from: where })) };
}

// how the products' screens size each system component, from every instance on them: how many there are, how many
// fill their parent's width and how many its height. A status bar fixed in its Figma master that fills the window on
// every screen is drawn filling it in a prototype. → { component: { n, fillW, fillH } }
export function screenSizing(screens = [], catalog = { components: {} }) {
  const byKey = new Map(Object.keys(catalog.components ?? {}).map((n) => [key(n), n]));
  const out = {};
  const visit = (node, depth) => {
    if (!node) return;
    if (node.kind === 'instance' && depth > 0 && !node.absolute) {
      const name = byKey.get(key(node.component)) ?? byKey.get(key(String(node.component).split('/').pop()));
      if (name) { const e = out[name] ??= { n: 0, fillW: 0, fillH: 0 }; e.n++; if (node.fillW) e.fillW++; if (node.fillH) e.fillH++; }
    }
    for (const k of node.children ?? []) visit(k, depth + 1);
  };
  for (const sc of screens ?? []) visit(sc.tree, 0);
  return out;
}
// Fills along an axis when most of its instances on the screens do; null when no screen shows it.
export const screenFills = (s, axis) => (s?.n ? s[axis] * 2 > s.n : null);

// The arrangement of a composition as a short signature: what a template made from it would hold.
function signature(node, depth = 0) {
  if (!node) return '';
  if (node.component === 'Text') return 'Text';
  if (!['Page', 'Stack', 'Row', 'Columns'].includes(node.component)) return node.component;
  if (depth >= 2) return node.component;
  return `${node.component}(${(node.children ?? []).map((k) => signature(k, depth + 1)).join(',')})`;
}

// Across screens: the spacing habits and the structures that repeat.
export function layoutHabits(results) {
  const gaps = new Map(), pads = new Map(), parts = new Map(), used = new Map();
  const count = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  const visit = (node, screen) => {
    if (!node) return;
    if (['Page', 'Stack', 'Row', 'Columns'].includes(node.component)) {
      if (node.props?.gap) count(gaps, node.props.gap);
      if (node.props?.padding) count(pads, node.props.padding);
    } else if (!['Text', 'Missing'].includes(node.component)) { if (!used.has(node.component)) used.set(node.component, new Set()); used.get(node.component).add(screen); }
    (node.children ?? []).forEach((k) => visit(k, screen));
  };
  for (const r of results) {
    visit(r.prototype, r.name);
    for (const k of r.prototype?.children ?? []) { const s = signature(k, 1); if (/\(/.test(s) || k.children?.length) { if (!parts.has(s)) parts.set(s, new Set()); parts.get(s).add(r.name); } }
  }
  const sorted = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
  return {
    gaps: sorted(gaps), paddings: sorted(pads),
    pagePadding: [...new Set(results.map((r) => r.prototype?.props?.padding).filter(Boolean))],
    components: [...used].map(([name, s]) => ({ name, screens: [...s] })).sort((a, b) => b.screens.length - a.screens.length),
    repeated: [...parts].filter(([, s]) => s.size > 1).map(([structure, s]) => ({ structure, screens: [...s] })),
  };
}
