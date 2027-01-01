// library-read.mjs - what library-losses.mjs compares, read from Figma: a library's components as they are built, and
// what the designs in a product file set on them.
//
// Two walks, written once and run in two places: here over Figma's REST answer (with FIGMA_TOKEN), and inside Figma as
// a read-only script (the same functions, by their own text) when there is no token. Neither creates or changes anything.
//
// What Figma says and does not say of an instance, seen on real files:
//   - `overrides` lists the layers a design typed over and the nested instances it set (componentProperties), only its
//     own changes. It never lists the instance's own property values: those are set when they differ from the default.
//   - a layer hidden in an instance is not found by a script until skipInvisibleInstanceChildren is off, though the
//     words typed in it are still there.
//   - what fills a slot is the design's own, drawn inside the instance: its content is told by what the slot holds.
// A component is joined with the library's by its key, a layer by its own id where Figma carried it over, else by its path.
//
//   walkLibrary(node, A)            → one component: { id, key, name, props, variants, layers }
//   walkProduct(root, A)            → { uses, unread } of one screen
//   libraryScript / productScript   the same walks as scripts, in answers that fit
//   takeAnswer(state, text)         → { state, next } | { error }, the answers put together
//   restLibrary / restProduct       the same, over REST
import { parseAnswer } from './figma-capture.mjs';
import { makeFigmaFetch } from './figma-fetch.mjs';

export const ANSWER_LIMIT = 18000;   // use_figma cuts an answer at about 20,000 characters

// The names of a node's children as path parts: a name two siblings share is numbered from the second one on.
export function childNames(n) {
  const seen = {};
  return (n.children || []).map((c) => { const name = String(c.name).split('/').join('∕'); seen[name] = (seen[name] || 0) + 1; return [c, seen[name] > 1 ? name + '[' + seen[name] + ']' : name]; });
}

// What a slot holds, as one line: each thing in it by its component, or by its name when it is none.
export async function slotHolds(slot, A) {
  const out = [];
  for (const c of slot.children || []) { const m = c.type === 'INSTANCE' ? await A.main(c) : null; out.push([c.type + ':' + (m ? m.key : c.name), m ? m.name : c.name]); }
  return out;
}

export async function walkLibrary(node, A) {
  const props = {};
  for (const [raw, d] of Object.entries(node.componentPropertyDefinitions || {})) {
    const p = { type: d.type };
    if (d.type === 'INSTANCE_SWAP') { const s = await A.component(d.defaultValue); p.default = s ? s.key : null; if (s) p.shows = s.name; } else if (d.type !== 'SLOT') p.default = d.defaultValue;
    if (d.variantOptions) p.options = d.variantOptions;
    props[raw] = p;
  }
  const set = node.type === 'COMPONENT_SET', variants = [], layers = new Map();
  const list = set ? (node.children || []).filter((c) => c.type === 'COMPONENT') : [node];
  for (let i = 0; i < list.length; i++) {
    const own = await A.self(list[i]);
    variants.push([list[i].id, own ? own.key : null, set ? list[i].name : '']);
    const walk = async (n, path) => {
      for (const [c, name] of childNames(n)) {
        const at = path ? path + '/' + name : name, l = { path: at, type: c.type };
        const refs = c.componentPropertyReferences;
        if (refs && Object.keys(refs).length) l.wired = Object.assign({}, refs);
        if (c.type === 'TEXT') l.text = String(c.characters || '');
        if (c.type === 'INSTANCE') {
          const m = await A.main(c);
          if (m) { l.of = [m.key, m.name]; const v = await A.values(c); if (Object.keys(v).length) l.values = v; }
        }
        if (c.type === 'SLOT') l.holds = (await slotHolds(c, A)).map((x) => x[0]).join(' ');
        const k = JSON.stringify(l);
        if (!layers.has(k)) layers.set(k, Object.assign(l, { ids: {} }));
        layers.get(k).ids[i] = c.id;
        if (c.type !== 'INSTANCE') await walk(c, at);
      }
    };
    await walk(list[i], '');
  }
  const me = await A.self(node);
  return { id: node.id, key: me ? me.key : null, name: node.name, props, variants, layers: [...layers.values()] };
}

export async function walkProduct(root, A) {
  const uses = [], unread = [], mains = new Set();
  const changed = (n) => new Map((n.overrides || []).map((o) => [o.id, o.overriddenFields || []]));
  // A use of a library component, made the moment something is found to belong to it.
  const useOf = (n, m, at, within) => {
    let u = null;
    return () => { if (!u) { u = { id: n.id, component: m.key, name: m.name, variant: m.variant, at: at.join(' / '), props: {} }; if (within) u.within = within; uses.push(u); } return u; };
  };
  const tail = (n) => String(n.id).split(';').pop();   // the layer's own id, the library's where Figma carried it over
  const add = (u, k, v) => { (u[k] || (u[k] = [])).push(v); };
  // The layers of a node. owner: the library component they belong to and where in it they are (null: the design's
  // own area). listed: what the design changed, by id. mine: an instance here is the design's own (it stands in the
  // design's own area, or fills a slot). An instance a library component holds is the design's only where it is listed.
  // again: the inside of a component of the product read once already, so only what is listed counts.
  const inside = async (n, owner, at, listed, mine, again) => {
    for (const [c, name] of childNames(n)) {
      const path = owner ? (owner.path ? owner.path + '/' + name : name) : null, here = at.concat(name), fields = listed.get(c.id) || [];
      if (c.type === 'TEXT') {
        if (owner && fields.includes('characters') && !(c.componentPropertyReferences || {}).characters) { const t = String(c.characters || ''); add(owner.use(), 'words', [path, tail(c), t.length > 200 ? t.slice(0, 200) + '…' : t]); }
      } else if (c.type === 'INSTANCE') {
        const m = await A.main(c), own = mine && !again ? new Map([...listed, ...changed(c)]) : listed;
        if (!m) { unread.push(here.join(' / ')); continue; }
        if (!m.remote) {
          // The product's own component: what was set on this one, then what the component holds, once.
          await inside(c, null, here, own, false, true);
          if (mains.has(m.id)) continue;
          mains.add(m.id);
          const main = await A.node(m.id);
          if (main) await inside(main, null, [String(m.name)], new Map(), true, false); else unread.push(here.join(' / '));
          continue;
        }
        if (owner && !mine && fields.length) add(owner.use(), 'nested', [path, tail(c), m.key, m.name]);
        const use = useOf(c, m, here, owner ? [owner.key, path, tail(c), owner.variant] : null);
        if ((mine && !again) || fields.includes('componentProperties')) use().props = await A.values(c);
        await inside(c, { key: m.key, variant: m.variant, path: '', use }, here, own, false, again);
      } else if (c.type === 'SLOT' && owner && !again) {
        const holds = await slotHolds(c, A);
        if (holds.length) add(owner.use(), 'slots', [path, tail(c), holds.map((x) => x[0]).join(' '), holds.map((x) => x[1])]);
        await inside(c, Object.assign({}, owner, { path }), here, listed, true, again);
      } else await inside(c, owner ? Object.assign({}, owner, { path }) : null, here, listed, mine, again);
    }
  };
  await inside(root.type === 'INSTANCE' ? { children: [root] } : root, null, root.type === 'INSTANCE' ? [] : [root.name], new Map(), true, false);
  return { uses, unread: [...new Set(unread)] };
}

// ── Inside Figma ──
// The adapter over the Plugin API. A property's value is kept when the design set it: it differs from the default of the
// component as this file holds it. A variant's option is always kept, since the instance stands on it.
const PLUGIN = `
try { figma.skipInvisibleInstanceChildren = false; } catch (e) {}
const setOf = (m) => (m.parent && m.parent.type === 'COMPONENT_SET' ? m.parent : m);
const mains = new Map(), defs = new Map(), comps = new Map();
const A = {
  self: async (n) => ({ key: n.key || null }),
  node: (id) => figma.getNodeByIdAsync(id),
  async main(n) { if (mains.has(n.id)) return mains.get(n.id); let r = null; try { const m = await n.getMainComponentAsync(); if (m) { const s = setOf(m); defs.has(s.id) || defs.set(s.id, s.componentPropertyDefinitions || {}); r = { id: m.id, key: s.key, name: s.name, variant: s === m ? '' : m.name, remote: !!m.remote, set: s.id }; } } catch (e) {} mains.set(n.id, r); return r; },
  async component(id) { if (typeof id !== 'string') return null; if (!comps.has(id)) { let r = null; try { const m = await figma.getNodeByIdAsync(id); if (m && m.key) { const s = setOf(m); r = { key: s.key, name: s.name }; } } catch (e) {} comps.set(id, r); } return comps.get(id); },
  async values(n) {
    const m = await A.main(n), d = m ? defs.get(m.set) || {} : {}, out = {};
    for (const [k, v] of Object.entries(n.componentProperties || {})) {
      if (v.type === 'SLOT' || (v.type !== 'VARIANT' && d[k] && d[k].defaultValue === v.value)) continue;
      if (v.type === 'INSTANCE_SWAP') { const c = await A.component(v.value); out[k] = [v.type, c ? c.key : null, c ? c.name : null]; } else out[k] = [v.type, v.value];
    }
    return out;
  },
};
`;
const SHARED = () => [childNames, slotHolds, walkLibrary, walkProduct].map((f) => f.toString()).join('\n');
const size = 'const size = (o) => JSON.stringify(o).length;';

// The library's components, `from` the first one not read yet, as many as fit in one answer. `only`: component keys.
export function libraryScript({ from = 0, only = null, limit = ANSWER_LIMIT } = {}) {
  return `// Read only: how each component of this file is built. It creates and changes nothing.
const FROM = ${JSON.stringify(from)}, ONLY = ${JSON.stringify(only)}, LIMIT = ${limit};${PLUGIN}${SHARED()}
${size}
const all = [];
for (const page of figma.root.children) { await page.loadAsync(); for (const n of page.findAllWithCriteria({ types: ['COMPONENT_SET', 'COMPONENT'] })) if (!(n.type === 'COMPONENT' && n.parent && n.parent.type === 'COMPONENT_SET') && (!ONLY || ONLY.includes(n.key))) all.push(n); }
const components = [], tooLarge = []; let used = 200, i = FROM;
for (; i < all.length; i++) {
  const c = await walkLibrary(all[i], A), s = size(c);
  if (s > LIMIT - 400) { tooLarge.push(all[i].name); used += all[i].name.length + 4; continue; }
  if (used + s > LIMIT) break;
  components.push(c); used += s + 1;
}
return { capture: 'library', file: figma.root.name, from: FROM, of: all.length, next: i < all.length ? i : null, components, tooLarge };
`;
}

// What the designs of a product file set: the screens named (by id), else every top frame of every page.
export function productScript({ name, screens = null, from = [0, 0], limit = ANSWER_LIMIT } = {}) {
  return `// Read only: what this file's designs set on the library's components. It creates and changes nothing.
const NAME = ${JSON.stringify(name)}, SCREENS = ${JSON.stringify(screens)}, FROM = ${JSON.stringify(from)}, LIMIT = ${limit};${PLUGIN}${SHARED()}
${size}
const roots = [], gone = [];
if (SCREENS) for (const id of SCREENS) { const n = await figma.getNodeByIdAsync(id); if (n) roots.push(n); else gone.push(id); }
else for (const page of figma.root.children) { await page.loadAsync(); const top = (l) => { for (const n of l) { if (n.type === 'SECTION') top(n.children); else if (['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'].includes(n.type)) roots.push(n); } }; top(page.children); }
const screens = []; let used = 300, next = null;
for (let i = FROM[0]; i < roots.length && !next; i++) {
  const r = await walkProduct(roots[i], A), start = i === FROM[0] ? FROM[1] : 0;
  const s = { id: roots[i].id, name: roots[i].name, uses: [], unread: start ? [] : r.unread.length > 40 ? [...r.unread.slice(0, 40), 'and ' + (r.unread.length - 40) + ' more'] : r.unread };
  used += size(s);
  if (used > LIMIT && screens.length) { next = [i, start]; break; }
  let j = start;
  for (; j < r.uses.length; j++) { const k = size(r.uses[j]) + 1; if (used + k > LIMIT && (s.uses.length || screens.length)) { next = [i, j]; break; } s.uses.push(r.uses[j]); used += k; }
  screens.push(s);
}
return { capture: 'product', name: NAME, file: figma.root.name, from: FROM, of: roots.length, next, screens, gone: FROM[0] || FROM[1] ? [] : gone };
`;
}

// One answer added to those before it. state: null before the first. → { state, next } (next: where to read on from,
// null when all is read) | { error }
export function takeAnswer(state, text) {
  let a; try { a = typeof text === 'string' ? parseAnswer(text) : text; } catch { return { error: 'the answer does not read (cut or changed while it was saved)' }; }
  if (a?.result && typeof a.result === 'object') a = a.result;
  if (!a || !['library', 'product'].includes(a.capture)) return { error: 'not an answer of these scripts' };
  const first = a.capture === 'library' ? 0 : [0, 0], list = a.capture === 'library' ? 'components' : 'screens';
  if (!Array.isArray(a[list])) return { error: `the answer holds no ${list} (cut or changed while it was saved)` };
  const fresh = JSON.stringify(a.from) === JSON.stringify(first);
  if (!fresh && (!state || state.capture !== a.capture || state.name !== a.name || JSON.stringify(state.next) !== JSON.stringify(a.from))) return { error: 'this answer does not follow the last one: run the script the last step wrote, unchanged' };
  const s = fresh ? { capture: a.capture, ...(a.name ? { name: a.name } : {}), file: a.file ?? null, [list]: [], ...(a.capture === 'library' ? { tooLarge: [] } : { gone: a.gone ?? [] }) } : state;
  for (const x of a[list]) {
    const last = s[list].at(-1);
    if (a.capture === 'product' && last?.id === x.id) { last.uses.push(...x.uses); last.unread.push(...x.unread); } else s[list].push(x);
  }
  if (a.tooLarge?.length) s.tooLarge.push(...a.tooLarge);
  s.next = a.next ?? null;
  return { state: s, next: s.next };
}

// ── Over REST ──
const API = 'https://api.figma.com/v1';
const FIGMA = makeFigmaFetch();
async function ask(path, token, fetchImpl) {
  const r = await fetchImpl(`${API}${path}`, { headers: { 'X-Figma-Token': token } });
  if (r.status === 403) throw new Error('Figma refused the token for this file: it needs access to it, and the scope File content (read)');
  if (r.status === 404) throw new Error('Figma has no such file, or the token cannot open it');
  if (!r.ok) throw new Error(`Figma answered ${r.status}`);
  return r.json();
}
const chunks = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));

// The adapter over REST answers: each one's components and componentSets say which component an id is.
function restAdapter(fileKey, token, fetchImpl, version = null) {
  const comps = new Map(), sets = new Map(), docs = new Map();
  const take = (j) => {
    for (const x of Object.values(j?.nodes ?? {})) if (x) {
      for (const [id, c] of Object.entries(x.components ?? {})) comps.set(id, c);
      for (const [id, c] of Object.entries(x.componentSets ?? {})) sets.set(id, c);
    }
  };
  const nodes = async (ids) => {
    const out = {};
    for (const some of chunks(ids, 20)) { const j = await ask(`/files/${fileKey}/nodes?${new URLSearchParams({ ids: some.join(','), ...(version ? { version } : {}) })}`, token, fetchImpl); take(j); for (const id of some) { out[id] = j.nodes?.[id]?.document ?? null; docs.set(id, out[id]); } }
    return out;
  };
  const known = (id) => { const c = comps.get(id); if (!c) return null; const s = c.componentSetId ? sets.get(c.componentSetId) : null; return { id, key: s?.key ?? c.key, name: s?.name ?? c.name, variant: s ? c.name : '', remote: !!c.remote }; };
  const A = {
    self: async (n) => ({ key: (n.type === 'COMPONENT_SET' ? sets.get(n.id) : comps.get(n.id))?.key ?? null }),
    async node(id) { return docs.has(id) ? docs.get(id) : (await nodes([id]))[id]; },
    main: async (n) => known(n.componentId),
    component: async (id) => (typeof id === 'string' ? known(id) : null),
    async values(n) {
      const out = {};
      for (const [k, v] of Object.entries(n.componentProperties ?? {})) {
        if (v.type === 'SLOT') continue;
        if (v.type === 'INSTANCE_SWAP') { const c = known(v.value); out[k] = [v.type, c?.key ?? null, c?.name ?? null]; } else out[k] = [v.type, v.value];
      }
      return out;
    },
  };
  return { A, nodes };
}

// The library's published components, each read as it is in the file at `version` (null: as it is now). only: a Set of
// the component keys to read. A component the version does not hold is left out.
export async function restLibrary(fileKey, token, { version = null, only = null, fetchImpl = FIGMA } = {}) {
  const [s, c] = await Promise.all([ask(`/files/${fileKey}/component_sets`, token, fetchImpl), ask(`/files/${fileKey}/components`, token, fetchImpl)]);
  const list = [...(s?.meta?.component_sets ?? []), ...(c?.meta?.components ?? []).filter((x) => !x.containing_frame?.containingStateGroup)];
  const ids = [...new Set(list.filter((x) => !only || only.has(x.key)).map((x) => x.node_id))];
  const { A, nodes } = restAdapter(fileKey, token, fetchImpl, version);
  const docs = await nodes(ids), components = [];
  for (const id of ids) if (docs[id]) components.push(await walkLibrary(docs[id], A));
  return { capture: 'library', components, tooLarge: [] };
}

export async function restProduct(fileKey, token, { name, screens = null, fetchImpl = FIGMA } = {}) {
  const { A, nodes } = restAdapter(fileKey, token, fetchImpl);
  let ids = screens;
  if (!ids) {
    // Sections hold frames at any depth: each is opened until only frames are left.
    ids = [];
    const top = async (l) => { for (const n of l ?? []) { if (n.type === 'SECTION') await top((await nodes([n.id]))[n.id]?.children); else if (['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'].includes(n.type)) ids.push(n.id); } };
    for (const page of (await ask(`/files/${fileKey}?depth=2`, token, fetchImpl))?.document?.children ?? []) await top(page.children);
  }
  const out = { capture: 'product', name, screens: [], gone: [] };
  const docs = await nodes(ids);
  for (const id of ids) { if (!docs[id]) { out.gone.push(id); continue; } out.screens.push({ id, name: docs[id].name, ...(await walkProduct(docs[id], A)) }); }
  return out;
}
