// @ts-check
// structure-capture.mjs - the code capture's structural facts: component APIs (props, defaults,
// allowed values, slots), icons, markup and nesting.
//
// Each reading is the one the matching gate uses (component-api.mjs, icon-source.mjs,
// markup-source.mjs, component-source.mjs), so the snapshot and the gates never disagree about
// what the code says. Nesting is read twice where possible: from the rendered page (markup built
// by JavaScript counts) and from the component's source file.

import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { createApiReader } from './component-api.mjs';
import { readSymbols, iconRefs, pathHash, symbolsIn } from './icon-source.mjs';
import { iconFolder, folderSymbols, svgFiles } from './icon-folder.mjs';
import { fingerprint, markupClassSet } from './markup-source.mjs';
import { extractEventPayloads, extractSlotProps } from './component-source.mjs';
import { builtFromReader } from './built-from.mjs';
import { slashed } from './shown-path.mjs';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

export function markupSnapshotPath(cfg = {}) {
  const themeCSS = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat()[0];
  return themeCSS.replace(/[^/\\]+$/, 'html-structure.snapshot.json');
}

// Every input file the structural readings depend on (for the capture's content hash). The markup
// baseline is not one of them: the audit writes it on a project's first run, after the capture, and
// only its class list is read (markupInputKey), so the capture is not thrown away for that.
export function structureInputFiles(ROOT, cfg = {}, apiReader) {
  const list = [
    ...(cfg.paths?.pluginCSS ?? []), ...(cfg.paths?.sharedIconSources ?? []), ...(cfg.iconCheck?.usageSources ?? []),
    'component-composition.snapshot.json', 'custom-elements.json', 'package.json',
    ...[cfg.codeReading?.docgen ?? []].flat(), cfg.codeReading?.storybookIndex ?? 'storybook-static/index.json',
  ].map((p) => resolve(ROOT, p));
  if (apiReader) list.push(...apiReader.files);
  const folder = iconFolder(ROOT, cfg);
  if (folder) list.push(...svgFiles(join(ROOT, folder)).map((rel) => resolve(ROOT, folder, rel)));
  return [...new Set(list)];
}

// ── Component APIs ────────────────────────────────────────────────────────────
// The API reader walks the component files once; create it with apiReaderFor() before hashing the
// inputs, then read every component with captureApis().
/** @param {string} ROOT @param {any} cfg @param {{ classFor?: Function, nodeIds?: Record<string, string> }} [opts] */
export function apiReaderFor(ROOT, cfg, { classFor, nodeIds } = {}) {
  return cfg.frameworkComponents === false ? null : createApiReader(ROOT, cfg, { classFor, nodeIds, whole: true });
}
export function captureApis(ROOT, specs, reader) {
  if (!reader) return { api: {}, note: 'frameworkComponents is false: components are markup and CSS, so there are no props to read' };
  const api = {};
  for (const s of specs) if (!s.unbuilt) api[s.name] = apiEntry(ROOT, reader, s.name);
  return { api, sources: reader.sources };
}
// One component's API as the snapshot and the contract keep it: its props, its events with what each carries, what its
// scoped slots hand their content, the tag it is written with, and every reading its Code Connect file gives.
export function apiEntry(ROOT, reader, name) {
  const a = reader.apiFor(name);
  if (!a.file && !Object.keys(a.props).length) return { file: null, how: a.how };
  const text = a.file ? reader.read(a.file) : '';
  const payloads = extractEventPayloads(text), slotProps = extractSlotProps(text);
  return {
    file: a.file ? slashed(relative(ROOT, a.file)) : null, how: a.how, readBy: a.readBy,
    props: a.props, ...(a.propList ? { propList: a.propList } : {}), slots: { ...a.slots, ...(Object.keys(slotProps).length ? { props: slotProps } : {}) },
    events: (a.events ?? []).map((e) => (payloads[e] ? { name: e, payload: payloads[e] } : { name: e })),
    ...(a.tag ? { tag: a.tag, syntax: a.syntax } : {}), ...(a.description ? { description: a.description } : {}),
    ...(a.differs ? { generatedDiffers: a.differs } : {}),   // where a generated description of it says otherwise than its code
    ...(a.group ? { group: a.group } : {}), ...(a.partOf ? { partOf: a.partOf, part: a.part } : {}), ...(a.heldIn ? { heldIn: a.heldIn } : {}),   // made of named parts, or one of them (part-groups.mjs)
    ...(a.codeConnect ? { codeConnect: a.codeConnect } : {}), ...(a.codeConnectProps ? { codeConnectProps: a.codeConnectProps } : {}),
    ...(a.codeConnectFile ? { codeConnectFile: slashed(relative(ROOT, a.codeConnectFile)) } : {}), ...(a.codeConnectTag ? { codeConnectTag: a.codeConnectTag } : {}),
  };
}

// ── Icons ─────────────────────────────────────────────────────────────────────
export function captureIcons(ROOT, cfg) {
  const html = (cfg.paths?.pluginCSS ?? []).filter((f) => f.endsWith('.html'));
  const defFiles = [...html, ...(cfg.paths?.sharedIconSources ?? [])];
  const symbols = readSymbols(ROOT, defFiles);
  const refFiles = [...defFiles, ...(cfg.iconCheck?.usageSources ?? [])];
  const refs = iconRefs(ROOT, refFiles, symbols.map((s) => s.id));
  const icons = {};
  for (const s of symbols) {
    const e = icons[s.id] ??= {
      viewBox: s.viewBox,
      paths: s.paths.length,
      pathHash: pathHash(s.paths),
      fillNone: s.fillNone, strokeNone: s.strokeNone,
      ...(s.transforms.length ? { transforms: s.transforms } : {}),
      definedAt: [],
      usedAt: refs[s.id] ?? [],
    };
    e.definedAt.push(`${s.file}:${s.line}`);
  }
  // Icons kept as one SVG file each (icon-folder.mjs), read the same way, by their path in the folder. They are loaded
  // by path, so where each is used is not known (usedAt left out, never counted as unused).
  const folder = iconFolder(ROOT, cfg);
  for (const f of folder ? folderSymbols(ROOT, folder) : []) {
    const s = symbolsIn(f.symbol)[0];
    if (!s || icons[s.id]) continue;
    icons[s.id] = {
      viewBox: s.viewBox, paths: s.paths.length, pathHash: pathHash(s.paths),
      fillNone: s.fillNone, strokeNone: s.strokeNone,
      ...(s.transforms.length ? { transforms: s.transforms } : {}),
      definedAt: [f.file],
    };
  }
  return icons;
}

// ── Markup ────────────────────────────────────────────────────────────────────
// What the markup reading takes from the stored baseline: its DS class list, for the capture's hash.
export function markupInputKey(ROOT, cfg = {}) {
  const { classes, from } = markupClassSet(cfg, readJson(join(ROOT, markupSnapshotPath(cfg))) ?? {});
  return `${from}:${[...classes].sort().join(',')}`;
}

export function captureMarkup(ROOT, cfg) {
  const stored = readJson(join(ROOT, markupSnapshotPath(cfg))) ?? {};
  const { classes, from } = markupClassSet(cfg, stored);
  const apps = cfg.paths?.plugins ?? [], src = cfg.paths?.pluginCSS ?? [];
  const out = { _classes: { from, count: classes.size } };
  apps.forEach((app, i) => {
    const p = src[i];
    if (!p || !existsSync(join(ROOT, p))) return;
    out[app] = { file: p, ...fingerprint(readFileSync(join(ROOT, p), 'utf8'), classes) };
  });
  return out;
}

// ── Nesting ───────────────────────────────────────────────────────────────────
// In the page: for every instance of every component, which other DS components sit inside it.
export function nestingExpression(specs) {
  return `(() => {
    const specs = ${JSON.stringify(specs.map((s) => ({ name: s.name, selector: s.selector })))};
    const out = {};
    const all = (sel, root) => { try { return root.querySelectorAll(sel); } catch { return []; } };
    for (const s of specs) {
      const els = all(s.selector, document);
      if (!els.length) continue;
      const e = out[s.name] = { instances: els.length, contains: {} };
      for (const el of els) for (const o of specs) {
        if (o.name === s.name) continue;
        const hit = [...all(o.selector, el)].some((x) => x !== el);
        if (hit) e.contains[o.name] = (e.contains[o.name] || 0) + 1;
      }
    }
    return out;
  })()`;
}

// Merge the per-page rendered readings with the source reading into nesting facts.
//   rendered: { pageLabel: { comp: { instances, contains: { child: n } } } }
//   source:   { comp: Set(child) }  (only for components whose source file was found)
export function mergeNesting(rendered = {}, source = {}) {
  const out = {};
  const names = new Set([...Object.values(rendered).flatMap((p) => Object.keys(p)), ...Object.keys(source)]);
  for (const name of [...names].sort()) {
    const contains = {};
    for (const [page, per] of Object.entries(rendered)) {
      for (const [child, n] of Object.entries(per[name]?.contains ?? {})) {
        const c = contains[child] ??= { renderedIn: [], instances: 0 };
        c.renderedIn.push(page);
        c.instances += n;
      }
    }
    for (const child of source[name] ?? []) (contains[child] ??= {}).inSource = true;
    for (const c of Object.values(contains)) {
      const r = !!c.renderedIn?.length;
      c.confidence = r && c.inSource ? 'verified' : 'single-source';
      c.readBy = r && c.inSource ? 'rendered + source' : r ? 'rendered' : 'source';
    }
    const seen = Object.values(rendered).reduce((n, p) => n + (p[name]?.instances ?? 0), 0);
    if (seen || Object.keys(contains).length) out[name] = { instancesSeen: seen, contains };
  }
  return out;
}

// Source nesting: for each component with a source file, which DS components it is built from (built-from.mjs).
export function sourceNesting(specs, apiReader, classFor, { ROOT = process.cwd(), cfg = {} } = {}) {
  if (!apiReader) return {};
  const reader = builtFromReader(ROOT, cfg, { components: specs.map((s) => ({ name: s.name, file: apiReader.fileFor(s.name).file, cls: classFor(s.name) })) });
  const out = {};
  for (const s of specs) { const r = reader.of(s.name); if (r) out[s.name] = new Set(r.uses); }
  return out;
}

export async function renderedNesting({ send, pages, specs, openLoaded }) {
  const out = {}, notRead = [];
  const expr = nestingExpression(specs.filter((s) => !s.unbuilt));
  for (const pg of pages) {
    const { targetId, sessionId } = await openLoaded(send, pg.url, pg.ready);
    if (!sessionId) { notRead.push(`${pg.label}: page did not load (nesting)`); continue; }
    try {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
      out[pg.label] = r.result?.value ?? {};
    } catch (e) { notRead.push(`${pg.label}: nesting not read (${e.message.split('\n')[0]})`); }
    await send('Target.closeTarget', { targetId }).catch(() => {});
  }
  return { rendered: out, notRead };
}
