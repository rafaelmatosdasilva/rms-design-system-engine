// component-props-refresh.mjs - the component props snapshot, refreshed through Figma's REST API.
//
//   refreshComponentProps(fileKey, token, outPath, { figmaFetch, C })  → true when the snapshot was written
//   descriptionOf(nodeId, data, listed, kept)                          → a component's description, or ''
import { readFileSync, writeFileSync } from 'node:fs';
import { byNodeId } from './figma-fetch.mjs';

// ── Refresh component-property definitions from Figma REST API ───────────────
// Writes figma-component-props.snapshot.json. Called on every audit run when
// FIGMA_TOKEN is set. Queries /component_sets (names + nodeIds) then
// /nodes?ids=... (componentPropertyDefinitions). Safe to skip: gate [3g]
// falls back to reading an existing snapshot and warns if it's missing.
// Notes on a component's inner layers ("this layer is the label"), from its default variant (the first
// one; a component outside a set is its own). [{ layer, nodeId, annotations }], at most 50.
function layerAnnotationsOf(doc) {
  const root = doc?.type === 'COMPONENT_SET' ? doc.children?.[0] : doc;
  const out = [];
  const walk = (n, depth) => {
    for (const c of n?.children ?? []) {
      if (out.length >= 50) return;
      if (c.annotations?.length) out.push({ layer: c.name, nodeId: c.id, annotations: c.annotations });
      if (depth < 8) walk(c, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}
// A component's description as Figma holds it: beside its node in the same answer, else in the listing. One emptied in
// Figma is gone; where neither says anything of it, what the snapshot held stays.
export function descriptionOf(nodeId, data, listed, kept) {
  const said = [data?.componentSets?.[nodeId]?.description, data?.components?.[nodeId]?.description, listed?.description].find((d) => typeof d === 'string');
  return String(said ?? kept?.description ?? '').trim();
}
export async function refreshComponentProps(fileKey, token, outPath, { figmaFetch, C }) {
  try {
    const h = { 'X-Figma-Token': token };

    // ① Component SETS (variant groups) - the primary source
    const csRes = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/component_sets`, { headers: h });
    if (!csRes.ok) {
      console.log(C.yellow(`  ⚠️  Figma ${csRes.status} - component props refresh skipped`));
      return false;
    }
    const { meta: csMeta } = await csRes.json();
    const sets  = Object.entries(byNodeId(csMeta?.component_sets));
    let ids     = sets.map(([id]) => id);
    const names = Object.fromEntries(sets.map(([id, s]) => [id, s.name]));
    // The page each is on, as the listing names it (containing_frame.pageId).
    const pageOf = Object.fromEntries(sets.filter(([, s]) => s.containing_frame?.pageId).map(([id, s]) => [id, s.containing_frame.pageId]));

    // ② COMPONENTS outside any variant set
    const compRes = await figmaFetch(`https://api.figma.com/v1/files/${fileKey}/components`, { headers: h });
    const { meta: compMeta } = compRes.ok ? await compRes.json() : { meta: {} };
    const singleEntries = Object.entries(byNodeId(compMeta?.components))
      .filter(([, c]) => !c.containing_frame?.containingStateGroup);
    for (const [nodeId, c] of singleEntries) {
      if (!names[nodeId]) { ids.push(nodeId); names[nodeId] = c.name; if (c.containing_frame?.pageId) pageOf[nodeId] = c.containing_frame.pageId; }
    }

    // ③ Fallback: for unpublished files (API returns nothing), refresh known nodeIds
    //    from the existing snapshot so annotations always stay current.
    let existingSnap = {};
    try { existingSnap = JSON.parse(readFileSync(outPath, 'utf8')); } catch {}
    for (const [name, entry] of Object.entries(existingSnap)) {
      if (name === '_updated' || !entry?.nodeId) continue;
      if (!names[entry.nodeId]) { ids.push(entry.nodeId); names[entry.nodeId] = name; if (entry.pageId) pageOf[entry.nodeId] = entry.pageId; }
    }

    // A component Figma does not publish to its library - a name that starts with a dot or an underscore, after any
    // status mark in front of it (🟡 .tableCell) - is a building block of other components, never a component of the
    // system: the code is not asked for it and the control center gives it no page. The Plugin API capture already leaves
    // it out (figma-capture.mjs → unpublished); these REST listings did not, so one reached the snapshot and was
    // counted as missing from the code. Taken out here, which also drops the ones a snapshot written before holds,
    // since ③ above reads that snapshot back.
    const { publishedByNode } = await import('./figma-capture.mjs');
    const only = publishedByNode(names);
    for (const id of only.hidden.length ? ids.filter((id) => !only.names[id]) : []) { delete names[id]; delete pageOf[id]; }
    ids = ids.filter((id) => only.names[id]);
    if (only.hidden.length) console.log(C.dim(`  Left out, not published in Figma's library (a name that starts with . or _): ${only.hidden.join(', ')}.`));

    if (!ids.length) return false;
    const result = {};
    // What the listings say each component is for, and what the snapshot held, by node id.
    const listed = { ...byNodeId(compMeta?.components), ...byNodeId(csMeta?.component_sets) };
    const before = new Map(Object.entries(existingSnap).filter(([, e]) => e?.nodeId).map(([name, e]) => [e.nodeId, { name, e }]));

    const BATCH = 50;
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH);
      const nRes  = await figmaFetch(
        `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${batch.join(',')}`,
        { headers: h }
      );
      // Not read: what the snapshot held of these stays, never dropped for one answer that failed.
      if (!nRes.ok) { for (const id of batch) { const b = before.get(id); if (b) result[names[id] ?? b.name] = b.e; } continue; }
      const { nodes } = await nRes.json();
      for (const [nodeId, data] of Object.entries(nodes ?? {})) {
        const doc   = data?.document;
        const props = doc?.componentPropertyDefinitions ?? {};
        const anns  = doc?.annotations ?? [];
        const layerAnns = layerAnnotationsOf(doc);
        const description = descriptionOf(nodeId, data, listed[nodeId], before.get(nodeId)?.e);
        if (Object.keys(props).length || anns.length || layerAnns.length || description) {
          result[names[nodeId] ?? doc?.name ?? nodeId] = { nodeId, ...(pageOf[nodeId] ? { pageId: pageOf[nodeId] } : {}), properties: props, annotations: anns, ...(layerAnns.length ? { layerAnnotations: layerAnns } : {}), ...(description ? { description } : {}) };
        }
      }
    }

    result._updated = new Date().toISOString();
    writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
    console.log(C.dim(`  ✅ Component props: ${Object.keys(result).length - 1} component(s)`));
    return true;
  } catch (e) {
    console.log(C.yellow(`  ⚠️  Component props refresh failed: ${e.message}`));
    return false;
  }
}
