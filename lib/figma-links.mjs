// figma-links.mjs - a guideline page's links to Figma, followed to the node they name.
//
// A page that links to a frame or a component in Figma (figma.com/design/<file>/…?node-id=12-34) leads nowhere once
// that node is deleted or its file is, and nothing the engine read said so: the Figma snapshot holds the library's
// components, while a page may link to any frame. So each node a page links to is asked of Figma itself, one call per
// file for only the nodes linked (GET /v1/files/:key/nodes?ids=…, through figma-fetch.mjs), when a FIGMA_TOKEN is
// there. What Figma answered is kept in the engine's own folder, and the layer's check reads it (intent-truth.mjs): a
// node Figma says is gone, or a file it says is gone, is a finding. A link nobody could ask about (no token, no access
// to the file, Figma unreachable) is no finding: it was not checked, and the run says how many were not.
//
//   figmaLinksIn(text)                       → [{ key, nodeId, url }] each Figma link in a text, a branch link by its branch
//   pageFigmaLinks(entities, textsOf)        → [{ page, where, key, nodeId, url }] over every page of a layer
//   askFigma(links, { token, fetchImpl, now }) → { checkedAt, files: { key: { status, nodes: { id: true|false } } } }
//   readAnswers(ROOT), writeAnswers(ROOT, a) → the answers kept in the engine's folder (FILE)
//   figmaLinkFinding(link, answers)          → a finding, or null when the node is there or was not checked
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { makeFigmaFetch } from './figma-fetch.mjs';
import { noteFired } from './check-fires.mjs';

export const FILE = `${OUT_DIR}/figma-links.json`;
const URL_RE = /https?:\/\/(?:www\.)?figma\.com\/(?:design|file|proto)\/([A-Za-z0-9]+)(?:\/branch\/([A-Za-z0-9]+))?[^\s)"'<>]*/g;

export function figmaLinksIn(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:]+$/, '');
    let id = null;
    try { id = new URL(url).searchParams.get('node-id'); } catch { /* not a URL after all */ }
    if (!id) continue;   // a link to the whole file names no node to follow
    out.push({ key: m[2] ?? m[1], nodeId: decodeURIComponent(id).replace('-', ':'), url });
  }
  return out;
}

export function pageFigmaLinks(entities = [], textsOf = (e) => (e.sections ?? []).map((s) => ({ title: s.title, text: s.text }))) {
  const out = [];
  for (const e of entities) for (const t of textsOf(e)) for (const l of figmaLinksIn(t.text)) out.push({ page: e, where: t.title ?? null, ...l });
  return out;
}

export async function askFigma(links = [], { token = null, fetchImpl = globalThis.fetch, now = new Date().toISOString() } = {}) {
  const answers = { checkedAt: now, files: {} };
  if (!token || !links.length) return answers;
  const fetchFigma = makeFigmaFetch(fetchImpl);
  const byKey = new Map();
  for (const l of links) byKey.set(l.key, new Set([...(byKey.get(l.key) ?? []), l.nodeId]));
  for (const [key, ids] of byKey) {
    const list = [...ids];
    const file = { status: 'unknown', nodes: {} };
    for (let i = 0; i < list.length; i += 50) {
      const part = list.slice(i, i + 50);
      let res;
      try { res = await fetchFigma(`https://api.figma.com/v1/files/${key}/nodes?ids=${encodeURIComponent(part.join(','))}&depth=1`, { headers: { 'X-Figma-Token': token } }); } catch { file.status = 'unreachable'; break; }
      // Gone is only what Figma says is gone: a file it cannot find (404). No access (403) is not knowing.
      if (res.status === 404) { file.status = 'gone'; break; }
      if (!res.ok) { file.status = res.status === 403 ? 'no access' : 'unreachable'; break; }
      const body = await res.json().catch(() => null);
      if (!body?.nodes) { file.status = 'unreachable'; break; }
      file.status = 'read';
      for (const id of part) file.nodes[id] = body.nodes[id] != null;
    }
    answers.files[key] = file;
  }
  return answers;
}

export function readAnswers(ROOT) { try { return JSON.parse(readFileSync(join(ROOT, FILE), 'utf8')); } catch { return null; } }
export function writeAnswers(ROOT, answers) {
  mkdirSync(dirname(join(ROOT, FILE)), { recursive: true });
  writeFileSync(join(ROOT, FILE), JSON.stringify(answers, null, 2) + '\n');
}

export function figmaLinkFinding(link, answers) {
  const f = answers?.files?.[link.key];
  const base = { kind: 'link', where: link.where ?? null, line: link.url, says: link.url, source: 'Figma' };
  const found = f?.status === 'gone' ? { ...base, truth: `Figma has no file ${link.key} any more, so the link leads nowhere.`, fix: 'Point the link at the file the design lives in now, or take the link out.' }
    : f?.status === 'read' && f.nodes[link.nodeId] === false ? { ...base, truth: `The node ${link.nodeId} is no longer in the Figma file: it was deleted, or moved to another file.`, fix: 'Point the link at the frame or component as it is now in Figma, or take the link out.' }
    : null;
  // Counted only once Figma has answered for its file: a link nobody could ask about was checked by nothing.
  if (f?.status === 'gone' || f?.status === 'read') noteFired('figma-links.mjs', found ? [found] : []);
  return found;
}
