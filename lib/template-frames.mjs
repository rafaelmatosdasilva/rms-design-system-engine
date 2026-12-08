// template-frames.mjs - the page frames a Figma link points at, kept as the system's templates.
//
// A template is a page frame composed of the system's components (ds-config.json templates[]: { name, nodeId }). A
// person rarely knows a frame's node id, but can copy a link to it, to the section that holds a set of them, or to the
// page they sit on. This reads what the link points at and keeps each frame that places at least one component:
//
//   nodeIdOf(link)               → '12:34' | null   (the node a Figma link names, as the API writes it)
//   templateFrames(doc)          → [{ name, nodeId }]   (doc: the node the link names, as the Figma API returns it)
//     a frame that places a component is itself the template. A section, a group or a page gives each frame inside it
//     that places one, sections within sections included. A frame that places none (a note, a cover) is left out, and
//     so is a component the system defines there, unless the link names it.
//   mergeTemplates(kept, found)  → { templates, added, already }
//     the templates the config keeps, with the frames found added after them. A frame already kept (by its node) stays
//     as it is, under the name the team gave it; a new frame whose name is taken gets the frame's name and its number.
//
// Reads only: nothing here writes in Figma.

const CONTAINERS = new Set(['CANVAS', 'SECTION', 'GROUP', 'DOCUMENT']);
const FRAMES = new Set(['FRAME']);

export function nodeIdOf(link) {
  let raw = String(link ?? ''); try { raw = decodeURIComponent(raw); } catch { /* kept as written */ }
  const m = /[?&]node-id=([0-9]+)[-:]([0-9]+)/.exec(raw);
  return m ? `${m[1]}:${m[2]}` : null;
}

// Whether a frame places one of the system's components anywhere inside it (an instance), counting only what is shown.
function placesComponent(n) {
  if (!n || (n.visible === false && !(n.boundVariables && n.boundVariables.visible))) return false;
  if (n.type === 'INSTANCE') return true;
  return (n.children ?? []).some(placesComponent);
}

export function templateFrames(doc) {
  const out = [];
  (function walk(n, top) {
    if (!n || n.visible === false) return;
    // A component the system defines on the page is the system's own, never a template; one the link names itself is.
    if (FRAMES.has(n.type) || (top && n.type === 'COMPONENT')) { if (placesComponent(n)) out.push({ name: String(n.name ?? '').trim() || n.id, nodeId: n.id }); return; }
    if (CONTAINERS.has(n.type) || top) for (const c of n.children ?? []) walk(c, false);
  })(doc, true);
  return out;
}

export function mergeTemplates(kept = [], found = []) {
  const templates = kept.map((t) => ({ ...t }));
  const norm = (id) => String(id ?? '').replace('-', ':');
  const byNode = new Set(templates.map((t) => norm(t.nodeId)));
  const names = new Set(templates.map((t) => t.name));
  const added = [], already = [];
  for (const f of found) {
    if (byNode.has(norm(f.nodeId))) { already.push(templates.find((t) => norm(t.nodeId) === norm(f.nodeId)).name); continue; }
    let name = f.name, n = 2;
    while (names.has(name)) name = `${f.name} ${n++}`;
    const t = { name, nodeId: norm(f.nodeId) };
    templates.push(t); added.push(t); names.add(name); byNode.add(t.nodeId);
  }
  return { templates, added, already };
}
