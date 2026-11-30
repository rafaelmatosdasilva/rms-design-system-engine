// component-api.mjs - a DS component's code API (props, defaults, allowed values, slots), read from
// the best source the project has, with a confidence per prop.
//
// Sources, best first. Each is optional and detected, never imposed:
//   • Custom Elements Manifest   custom-elements.json (or package.json "customElements", or
//                                 codeReading.customElements)
//   • docgen JSON                 react-docgen or vue-docgen-api output (codeReading.docgen: path or list)
//   • TypeScript                  the project's own compiler, when installed (never added as a
//                                 dependency). Reads the Props type by syntax, no type checking.
//   • text patterns               component-source.mjs, the reading the props gate has always used
// Pairing only (which file is component X, which code prop a Figma property maps to):
//   • Storybook index             storybook-static/index.json or stories.json (codeReading.storybookIndex)
//   • Figma Code Connect          committed *.figma.{tsx,ts,jsx,js} files, joined to the Figma component
//                                 by node id. Pairing evidence only, never a source of values.
//
// Confidence per prop: `verified` (two sources agree), `single-source`, `uncertain` (sources
// disagree on the default or the allowed values - a reading problem, never a design difference).

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { codeRoots } from './code-roots.mjs';
import { join, resolve, dirname, extname, relative, sep } from 'node:path';
import { createRequire } from 'node:module';
import { norm, SKIP_DIR, componentSourceFiles, textReader, resolveComponentFile, textComponentApi, commentWords } from './component-source.mjs';
import { parseCodeConnect, normalizeNodeId } from './codeconnect-check.mjs';
import { parseConnectFile } from './code-connect-map.mjs';
import { projectTypeScriptOnly, withinProject, usableTypeScript } from './project-typescript.mjs';
import { codeHolds } from './prop-holds.mjs';
import { classKind, registeredTag } from './class-components.mjs';
import { slashed } from './shown-path.mjs';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const unq = (s) => String(s ?? '').trim().replace(/^['"`]|['"`]$/g, '');
const literalOptions = (text) => {
  // "'s' | 'm' | 'l'" → ['s','m','l'] (only when every member is a string literal)
  const parts = String(text ?? '').split('|').map((x) => x.trim()).filter(Boolean);
  return parts.length >= 2 && parts.every((p) => /^(['"`]).*\1$/.test(p)) ? parts.map(unq) : null;
};

// ── Custom Elements Manifest ──────────────────────────────────────────────────
export function cemComponents(manifest, ROOT = '') {
  const out = [];
  for (const mod of manifest?.modules ?? []) {
    for (const d of mod.declarations ?? []) {
      if (!(d.customElement || d.tagName)) continue;
      const props = {};
      const add = (name, type, def) => {
        if (!name) return;
        const e = props[name] ?? (props[name] = {});
        const opts = literalOptions(type);
        if (opts) e.options = opts;
        else if (type && /^boolean$/i.test(type.trim())) e.type = 'boolean';
        const holds = opts ? null : codeHolds(type); if (holds) e.holds = holds;
        if (def != null && def !== '' && def !== 'undefined') e.default = unq(def);
      };
      for (const a of d.attributes ?? []) add(a.fieldName ?? a.name, a.type?.text, a.default);
      for (const m of d.members ?? []) if (m.kind === 'field' && !m.static && m.privacy !== 'private' && m.privacy !== 'protected') add(m.name, m.type?.text, m.default);
      out.push({
        names: [d.name, d.tagName].filter(Boolean),
        file: mod.path ? resolve(ROOT, mod.path) : null,
        props,
        slots: { named: (d.slots ?? []).map((s) => s.name).filter(Boolean), default: (d.slots ?? []).some((s) => !s.name) },
        events: (d.events ?? []).map((e) => e.name).filter(Boolean),
      });
    }
  }
  return out;
}

// ── docgen JSON (react-docgen, vue-docgen-api) ─────────────────────────────────
function docgenOptions(p) {
  const t = p.tsType ?? p.flowType;
  if (t?.name === 'union' && Array.isArray(t.elements) && t.elements.every((e) => e.name === 'literal')) return t.elements.map((e) => unq(e.value));
  if (p.type?.name === 'enum' && Array.isArray(p.type.value)) return p.type.value.map((v) => unq(v.value));
  if (Array.isArray(p.values) && p.values.length) return p.values.map(unq);   // vue-docgen-api
  if (p.type?.name && literalOptions(p.type.name)) return literalOptions(p.type.name);
  return null;
}
export function docgenComponents(doc, ROOT = '') {
  // Accepts an array of docs, { file: doc | [docs] } (react-docgen CLI), or a single doc.
  const docs = [];
  const push = (d, file) => { if (d && typeof d === 'object' && (d.displayName || d.props)) docs.push({ d, file }); };
  if (Array.isArray(doc)) doc.forEach((d) => push(d, d?.sourceFiles?.[0] ?? d?.filePath));
  else if (doc && typeof doc === 'object' && (doc.displayName || doc.props)) push(doc, doc.sourceFiles?.[0] ?? doc.filePath);
  else if (doc && typeof doc === 'object') for (const [file, v] of Object.entries(doc)) (Array.isArray(v) ? v : [v]).forEach((d) => push(d, file));
  return docs.map(({ d, file }) => {
    const props = {};
    const list = Array.isArray(d.props) ? d.props.map((p) => [p.name, p]) : Object.entries(d.props ?? {});
    for (const [name, p] of list) {
      if (!name) continue;
      const e = {};
      const opts = docgenOptions(p);
      if (opts) e.options = opts;
      else if (/^(bool|boolean)$/.test(p.tsType?.name ?? p.type?.name ?? '')) e.type = 'boolean';
      const holds = opts ? null : codeHolds(p.tsType?.raw ?? p.tsType?.name ?? p.type?.raw ?? p.type?.name); if (holds) e.holds = holds;
      const def = p.defaultValue?.value;
      if (def != null && def !== 'undefined') e.default = unq(def);
      if (typeof p.required === 'boolean') e.required = p.required;
      if (typeof p.description === 'string' && p.description.trim()) e.description = p.description.trim();
      props[name] = e;
    }
    const slotList = Array.isArray(d.slots) ? d.slots : [];
    return {
      names: [d.displayName, d.exportName].filter(Boolean),
      ...(typeof d.description === 'string' && d.description.trim() ? { description: d.description.trim() } : {}),
      file: file ? resolve(ROOT, file) : null,
      props,
      slots: { named: slotList.map((s) => s.name).filter((n) => n && n !== 'default'), default: slotList.some((s) => !s.name || s.name === 'default') },
      events: (Array.isArray(d.events) ? d.events : []).map((e) => e?.name).filter(Boolean),   // vue-docgen-api
    };
  });
}

// ── Storybook index (pairing) ─────────────────────────────────────────────────
// { componentName: file } from index.json (v7+) or stories.json (v6). The component is the last
// segment of the story title ("Components/Button" → Button); componentPath wins over importPath.
export function storybookFiles(index, ROOT = '') {
  const out = {};
  const entries = Object.values(index?.entries ?? index?.stories ?? {});
  for (const e of entries) {
    if (e.type && e.type !== 'story' && e.type !== 'docs') continue;
    const name = String(e.title ?? e.kind ?? '').split('/').pop().trim();
    const file = e.componentPath ?? null;
    if (name && file && !out[name]) out[name] = resolve(ROOT, file);
  }
  return out;
}

// ── Code Connect (pairing) ────────────────────────────────────────────────────
// Each connect: { component (code identifier), nodeId, file (the component's source, from its
// import), propMap: { figmaProp: codeProp } }.
export function codeConnectPairs(text, fileAbs) {
  const out = [];
  // The template form (figma.selectedInstance.get… into figma.html): its tag names the component, the import in its
  // imports list its file, and each property that fills an attribute its prop (one that only decides whether an
  // attribute is written pairs with none here; `connections` keeps every reading).
  if (!/figma\.connect\(/.test(String(text))) {
    for (const m of parseConnectFile(text, fileAbs)) {
      const imp = /import\s+[\w${}\s,]+\s+from\s+\\?['"]([^'"\\]+)\\?['"]/.exec(String(text).slice(Math.max(0, String(text).search(/imports\s*:/))))?.[1] ?? null;
      let file = null;
      if (imp) {
        const at = fileAbs.lastIndexOf(`${sep}src${sep}`);
        const base = imp.startsWith('@/') && at >= 0 ? join(fileAbs.slice(0, at + 5), imp.slice(2)) : imp.startsWith('.') ? resolve(dirname(fileAbs), imp) : null;
        if (base) file = [base, ...['.vue', '.tsx', '.ts', '.jsx', '.js', '.svelte'].map((x) => base + x)].find((p) => existsSync(p) && extname(p)) ?? null;
      }
      const propMap = {};
      for (const p of m.props) if (p.code && p.role === 'value' && !p.event && !p.slot && !(p.figma in propMap)) propMap[p.figma] = p.code;
      out.push({ component: m.tag ?? m.id ?? '', nodeId: m.nodeId, file, propMap, connections: m.props, connectFile: fileAbs });
    }
    return out;
  }
  for (const c of parseCodeConnect(text)) {
    let file = null;
    const id = c.component.split('.')[0];
    const imp = text.match(new RegExp(`import\\s+(?:\\{[^}]*\\b${id}\\b[^}]*\\}|${id})[^;]*?from\\s+['"\`]([^'"\`]+)['"\`]`));
    if (imp && imp[1].startsWith('.')) {
      const base = resolve(dirname(fileAbs), imp[1]);
      file = [base, ...['.tsx', '.ts', '.jsx', '.js', '.vue', '.svelte'].map((x) => base + x), ...['index.tsx', 'index.ts', 'index.jsx', 'index.js'].map((x) => join(base, x))].find((p) => existsSync(p) && extname(p)) ?? null;
    }
    // Its props as code-connect-map.mjs reads them: a call inside another's values (caption: figma.boolean('Show
    // caption', { true: figma.string('Caption') })) fills the prop, the outer one only decides whether it is written.
    const end = (() => { const nxt = text.indexOf('figma.connect(', c.index + 1); return nxt === -1 ? text.length : nxt; })();
    const [own] = parseConnectFile(text.slice(c.index, end), fileAbs);
    const propMap = {};
    for (const p of own?.props ?? []) if (p.code && p.role === 'value' && !(p.figma in propMap)) propMap[p.figma] = p.code;
    out.push({ component: c.component, nodeId: c.nodeId, file, propMap, ...(own?.props?.length ? { connections: own.props, connectFile: fileAbs } : {}) });
  }
  return out;
}
function codeConnectFiles(ROOT) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) walk(p); }
      else if (/\.figma\.[jt]sx?$/.test(e.name)) out.push(p);
    }
  };
  for (const root of codeRoots(ROOT)) walk(root);
  return out;
}

// ── TypeScript (optional, the project's own compiler) ─────────────────────────
export function loadTypeScript(ROOT) {
  try {
    const req = createRequire(join(ROOT, 'package.json'));
    const at = req.resolve('typescript');
    // Only the project's own when DESIGN_SYSTEM_ENGINE_TYPESCRIPT=project (never one NODE_PATH reaches).
    if (projectTypeScriptOnly() && !withinProject(ROOT, at)) return null;
    const ts = req(at);
    // One that cannot read a Props type by syntax (version 7) is no TypeScript here: the readings it would feed are
    // better absent than a crash halfway through reading the components.
    return usableTypeScript(ts) ? ts : null;
  } catch { return null; }
}
// Read the Props type of one component by syntax. Returns the api shape, or null when no Props
// type is found. Vue single-file components: the <script lang="ts"> block is read.
export function typescriptComponentApi(ts, file, text, componentName) {
  if (!ts) return null;
  let src = text, kind = ts.ScriptKind.TS;
  const ext = extname(file);
  if (ext === '.vue' || ext === '.svelte') {
    const m = text.match(/<script\b[^>]*\blang\s*=\s*["']ts["'][^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    src = m[1];
  } else if (ext === '.tsx') kind = ts.ScriptKind.TSX;
  else if (ext === '.jsx') kind = ts.ScriptKind.JSX;
  else if (ext === '.js') kind = ts.ScriptKind.JS;
  let sf;
  try { sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind); } catch { return null; }

  const literals = (node) => {
    if (!node) return null;
    if (ts.isUnionTypeNode(node)) {
      const out = [];
      for (const t of node.types) {
        if (ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal)) out.push(t.literal.text);
        else return null;
      }
      return out.length >= 2 ? out : null;
    }
    return null;
  };
  const membersOf = (typeNode) => {
    const props = {};
    const members = typeNode && (ts.isTypeLiteralNode(typeNode) ? typeNode.members : typeNode.members);
    for (const m of members ?? []) {
      if (!ts.isPropertySignature(m) || !m.name) continue;
      const name = m.name.text ?? m.name.escapedText;
      if (!name) continue;
      const e = {};
      const opts = literals(m.type);
      if (opts) e.options = opts;
      else if (m.type?.kind === ts.SyntaxKind.BooleanKeyword) e.type = 'boolean';
      // What it may hold (words, a component, one of a set, anything), from its type as written (prop-holds.mjs).
      const holds = m.type && !opts ? codeHolds(m.type.getText(sf)) : null; if (holds) e.holds = holds;
      e.required = !m.questionToken;
      // Its doc comment, right above it (/** what it is for */).
      const said = (ts.getLeadingCommentRanges?.(sf.text, m.getFullStart()) ?? []).map((r) => sf.text.slice(r.pos, r.end)).filter((c) => c.startsWith('/**') || c.startsWith('//')).map(commentWords).filter(Boolean).pop();
      if (said) e.description = said;
      props[name] = e;
    }
    return props;
  };
  const candidates = [];   // [name, typeNode]
  let vueProps = null;
  const defaults = {};
  const literalText = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text
    : n && ts.isNumericLiteral(n) ? n.text
    : n && n.kind === ts.SyntaxKind.TrueKeyword ? 'true' : n && n.kind === ts.SyntaxKind.FalseKeyword ? 'false' : null);
  const visit = (node) => {
    if (ts.isInterfaceDeclaration(node) && /Props$/.test(node.name.text)) candidates.push([node.name.text, node]);
    else if (ts.isTypeAliasDeclaration(node) && /Props$/.test(node.name.text) && ts.isTypeLiteralNode(node.type)) candidates.push([node.name.text, node.type]);
    else if (ts.isCallExpression(node) && node.expression.getText?.(sf) === 'defineProps' && node.typeArguments?.[0] && ts.isTypeLiteralNode(node.typeArguments[0])) vueProps = node.typeArguments[0];
    else if (ts.isCallExpression(node) && node.expression.getText?.(sf) === 'withDefaults' && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) {
      for (const p of node.arguments[1].properties) if (ts.isPropertyAssignment(p) && p.name) { const v = literalText(p.initializer); if (v != null) defaults[p.name.text] = v; }
    } else if (ts.isObjectBindingPattern(node) && (ts.isParameter(node.parent))) {
      for (const el of node.elements) if (el.initializer && ts.isIdentifier(el.name)) { const v = literalText(el.initializer); if (v != null) defaults[el.name.text] = v; }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  const want = componentName ? norm(componentName) + 'props' : null;
  const chosen = vueProps ?? (candidates.find(([n]) => want && norm(n) === want)?.[1]) ?? (candidates.length === 1 ? candidates[0][1] : null);
  if (!chosen) return null;
  const props = membersOf(chosen);
  for (const [k, v] of Object.entries(defaults)) if (props[k]) props[k].default = v;
  return { props };
}

// ── Merge ─────────────────────────────────────────────────────────────────────
const sameList = (a, b) => a.length === b.length && a.map(norm).sort().join('|') === b.map(norm).sort().join('|');

// readings: [{ source, props, slots? }] best first. Returns { props, slots, readBy }.
export function mergeApiReadings(readings) {
  const props = {};
  const byKey = new Map();   // norm(name) → name as the best source spells it
  for (const r of readings) for (const name of Object.keys(r.props ?? {})) if (!byKey.has(norm(name))) byKey.set(norm(name), name);
  for (const [key, name] of byKey) {
    const seen = readings.filter((r) => Object.keys(r.props ?? {}).some((n) => norm(n) === key))
      .map((r) => ({ source: r.source, e: Object.entries(r.props).find(([n]) => norm(n) === key)[1] }));
    const fact = { readBy: seen.map((s) => s.source) };
    const defs = seen.filter((s) => s.e.default != null);
    const opts = seen.filter((s) => Array.isArray(s.e.options));
    if (defs.length) fact.default = defs[0].e.default;
    if (opts.length) fact.options = opts[0].e.options;
    const type = seen.find((s) => s.e.type)?.e.type;
    if (type) fact.type = type;
    const holds = seen.find((s) => s.e.holds)?.e.holds;   // what it may hold, as the best source that says writes it
    if (holds) fact.holds = holds;
    const description = seen.find((s) => s.e.description)?.e.description;   // what it is for, as its source writes it
    if (description) fact.description = description;
    // A default the code builds (an object, a list): its expression, when no source gives a plain value.
    const built = seen.find((s) => s.e.defaultExpression)?.e.defaultExpression;
    if (built && fact.default == null) fact.defaultExpression = built;
    // Must be given: the best source that says, and never when the code gives it a default (it is filled for you).
    const req = seen.find((s) => typeof s.e.required === 'boolean');
    if (req) fact.required = req.e.required && fact.default == null;
    const defDisagree = defs.some((s) => norm(s.e.default) !== norm(defs[0].e.default));
    const optDisagree = opts.some((s) => !sameList(s.e.options, opts[0].e.options));
    if (defDisagree || optDisagree) {
      fact.confidence = 'uncertain';
      fact.readings = Object.fromEntries(seen.map((s) => [s.source, s.e]));
    } else fact.confidence = seen.length >= 2 ? 'verified' : 'single-source';
    props[name] = fact;
  }
  const named = new Map(), sources = [];   // norm(name) → the name as the best source writes it
  let hasDefault = false;
  for (const r of readings) {
    if (!r.slots) continue;
    for (const n of r.slots.named ?? []) if (!named.has(norm(n))) named.set(norm(n), n);
    if (r.slots.default) hasDefault = true;
  }
  for (const r of readings) sources.push(r.source);
  const events = new Map();
  for (const r of readings) for (const e of r.events ?? []) if (!events.has(norm(e))) events.set(norm(e), e);
  // What the component is for, as the best source that says writes it (docgen's description, its file's own comment).
  const description = readings.find((r) => typeof r.description === 'string' && r.description.trim())?.description.trim();
  return { props, slots: { named: [...named.values()], default: hasDefault }, events: [...events.values()], readBy: sources, ...(description ? { description } : {}) };
}

// How a product writes the component: its tag (a custom element's, else the name the file exports) and the syntax
// around it (vue, svelte, jsx, angular or html). A Lit component or a plain custom element is written by the tag it
// defines, as HTML (framework says which), and an Angular one by its selector, brought in by its class (exportName).
// → { tag, syntax, framework?, exportName? } | {} when the code names none.
export function callName(name, file, text = '', cem = null, docgen = null) {
  const kind = file ? classKind(file, text) : null;
  const tagName = cem?.names?.find((n) => /-/.test(n));
  if (tagName) return { tag: tagName, syntax: 'html', ...(kind === 'lit' ? { framework: 'lit' } : {}) };
  // A component written as a class is written by the tag or the selector its own code declares, never by its class
  // name: `<AcmeSwitch>` in a Lit system is React, and an agent handed that writes nothing that runs. So a class
  // component never falls through to the JSX reading below. Where its own file declares no tag, the file beside it that
  // registers it does (acme-switch.ts defining acme-switch.component.ts's class), as the harness draws it. With neither,
  // the syntax is still said and the tag is left unsaid, because a tag nobody declared is a guess and a wrong tag is
  // worse than none.
  if (kind) {
    const own = textComponentApi(file, text).tag ?? (kind === 'angular' ? null : registeredTag(file, file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '')));
    if (kind === 'angular') {
      const cls = /export\s+(?:default\s+)?class\s+([A-Z][\w$]*)/.exec(String(text))?.[1];
      return { ...(own && /^[a-z][\w-]*$/.test(own) ? { tag: own } : {}), syntax: 'angular', ...(cls ? { exportName: cls } : {}) };
    }
    return { ...(own ? { tag: own } : {}), syntax: 'html', ...(kind === 'lit' ? { framework: 'lit' } : {}) };
  }
  const ext = file ? extname(file) : '';
  const syntax = ext === '.vue' ? 'vue' : ext === '.svelte' ? 'svelte' : /^\.(jsx|tsx|js|ts)$/.test(ext) ? 'jsx' : null;
  if (!syntax) return {};
  const base = file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  const pascal = (x) => String(x).replace(/(^|[-_\s]+)(\w)/g, (m, s, ch) => ch.toUpperCase());
  if (syntax !== 'jsx') return { tag: /^[A-Z]/.test(base) ? base : pascal(base), syntax };
  const exported = [...String(text).matchAll(/export\s+(?:default\s+)?(?:function|const|let|class)\s+([A-Z][\w$]*)/g)].map((m) => m[1]);
  const tag = docgen?.names?.find((n) => /^[A-Z]/.test(n)) ?? exported.find((n) => norm(n) === norm(name)) ?? exported.find((n) => norm(n) === norm(base)) ?? exported[0] ?? (/^[A-Z]/.test(base) ? base : null);
  return tag ? { tag, syntax } : {};
}

// ── The whole reading, for a list of component names ──────────────────────────
// createApiReader(ROOT, cfg, { classFor, nodeIds, pairing }) → { fileFor(name), apiFor(name), sources }
//   nodeIds: { componentName: figmaNodeId } (from the Figma structure snapshot), to join Code Connect.
//   pairing: the shared pairing (component-pairing.mjs; the component finder's, locator.pairing()), else one is read.
/** @param {string} ROOT @param {object} [cfg] @param {{ classFor?: Function, nodeIds?: Record<string, string>, pairing?: object | null }} [opts] */
export function createApiReader(ROOT, cfg = {}, { classFor, nodeIds = {}, pairing = null } = {}) {
  const read = textReader();
  const files = componentSourceFiles(ROOT, cfg);
  const cr = cfg.codeReading ?? {};
  const sources = [];

  // Standard files
  const cemPath = cr.customElements ?? readJson(join(ROOT, 'package.json'))?.customElements ?? 'custom-elements.json';
  const cem = existsSync(resolve(ROOT, cemPath)) ? cemComponents(readJson(resolve(ROOT, cemPath)), ROOT) : [];
  if (cem.length) sources.push(`custom elements manifest (${slashed(relative(ROOT, resolve(ROOT, cemPath)))})`);
  const docgen = [];
  for (const p of [cr.docgen ?? []].flat()) {
    const abs = resolve(ROOT, p);
    if (existsSync(abs)) { docgen.push(...docgenComponents(readJson(abs), ROOT)); sources.push(`docgen (${p})`); }
  }
  const sbPath = cr.storybookIndex ?? ['storybook-static/index.json', 'storybook-static/stories.json'].find((p) => existsSync(join(ROOT, p)));
  const sb = sbPath && existsSync(resolve(ROOT, sbPath)) ? storybookFiles(readJson(resolve(ROOT, sbPath)), ROOT) : {};
  if (Object.keys(sb).length) sources.push(`storybook index (${sbPath})`);
  const cc = [];
  for (const f of codeConnectFiles(ROOT)) cc.push(...codeConnectPairs(read(f), f));
  if (cc.length) sources.push(`code connect (${cc.length} mapping${cc.length === 1 ? '' : 's'})`);
  const ts = loadTypeScript(ROOT);
  if (ts) sources.push('typescript (project compiler)');

  const byNode = new Map(Object.entries(nodeIds).map(([n, id]) => [normalizeNodeId(id), n]));
  const matches = (names, name) => names.some((x) => norm(x) === norm(name) || norm(String(x).replace(/^[a-z0-9]+-/i, '')) === norm(name));
  const ccFor = (name) => cc.find((c) => (c.nodeId && byNode.get(c.nodeId) === name)) ?? cc.find((c) => norm(c.component) === norm(name)) ?? null;

  const declared = {};
  const fileCache = new Map();
  function fileFor(name) {
    if (fileCache.has(name)) return fileCache.get(name);
    if (!declared[name]) {
      const c = ccFor(name);
      const e = cem.find((x) => matches(x.names, name)) ?? docgen.find((x) => matches(x.names, name));
      if (c?.file) declared[name] = { file: c.file, how: 'code connect' };
      else if (e?.file && existsSync(e.file)) declared[name] = { file: e.file, how: cem.includes(e) ? 'custom elements manifest' : 'docgen' };
      else if (sb[name]) declared[name] = { file: sb[name], how: 'storybook' };
    }
    const r = resolveComponentFile(name, { ROOT, cfg, files, read, classFor, declared, pairing });
    fileCache.set(name, r);
    return r;
  }

  function apiFor(name) {
    const { file, how } = fileFor(name);
    const readings = [];
    const e = cem.find((x) => matches(x.names, name));
    if (e) readings.push({ source: 'custom-elements', props: e.props, slots: e.slots, events: e.events });
    const d = docgen.find((x) => matches(x.names, name) || (file && x.file === file));
    if (d) readings.push({ source: 'docgen', props: d.props, slots: d.slots, events: d.events, description: d.description });
    if (file) {
      const text = read(file);
      const t = typescriptComponentApi(ts, file, text, name);
      if (t) readings.push({ source: 'typescript', props: t.props });
      readings.push({ source: 'text', ...textComponentApi(file, text) });
    }
    if (!readings.length) return { file: null, how, props: {}, slots: { named: [], default: false }, events: [], readBy: [], codeConnect: ccFor(name)?.propMap ?? null, ...(ccFor(name)?.connections ? { codeConnectProps: ccFor(name).connections, codeConnectFile: ccFor(name).connectFile, ...(ccFor(name).component ? { codeConnectTag: ccFor(name).component } : {}) } : {}) };
    const merged = mergeApiReadings(readings);
    return { file, how, ...merged, ...callName(name, file, file ? read(file) : '', e, d), codeConnect: ccFor(name)?.propMap ?? null, ...(ccFor(name)?.connections ? { codeConnectProps: ccFor(name).connections, codeConnectFile: ccFor(name).connectFile, ...(ccFor(name).component ? { codeConnectTag: ccFor(name).component } : {}) } : {}) };
  }

  return { fileFor, apiFor, sources, read, files };
}
