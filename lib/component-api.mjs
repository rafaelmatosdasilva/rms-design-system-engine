// component-api.mjs - a DS component's code API (props, defaults, allowed values, slots), read from
// the best source the project has, with a confidence per prop.
//
// Sources. Each is optional and detected, never imposed. The component's own code first:
//   • TypeScript                  the project's own compiler, when installed (never added as a
//                                 dependency). Reads the Props type by syntax, no type checking.
//   • text patterns               component-source.mjs, the reading the props gate has always used
// Then what a tool generated from that code, for what the code does not say (a description, an event, a component whose
// source is not here):
//   • Custom Elements Manifest   custom-elements.json (or package.json "customElements", or
//                                 codeReading.customElements)
//   • docgen JSON                 react-docgen or vue-docgen-api output (codeReading.docgen: path or list)
// A generated file is only as true as the day it was generated, so where the two disagree the code is believed and the
// disagreement is kept (`differs`), naming the file to generate again. A prop or a slot only the generated file has goes
// too, when nothing in the code could have hidden it (component-source.mjs apiReach); else it stays, and is said.
// Pairing only (which file is component X, which code prop a Figma property maps to):
//   • Storybook index             storybook-static/index.json or stories.json (codeReading.storybookIndex)
//   • Figma Code Connect          committed *.figma.{tsx,ts,jsx,js} files, joined to the Figma component
//                                 by node id. Pairing evidence only, never a source of values.
//
// Confidence per prop: `verified` (two sources agree), `single-source`, `uncertain` (sources disagree on the default or
// the allowed values and the code could not settle it - a reading problem, never a design difference).

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { codeRoots } from './code-roots.mjs';
import { join, resolve, dirname, basename, extname, relative, sep } from 'node:path';
import { createRequire } from 'node:module';
import { norm, SKIP_DIR, componentSourceFiles, textReader, resolveComponentFile, textComponentApi, ownPartOf, apiReach, commentWords, codeComponents, listOf, onlyHandsOn, componentImported } from './component-source.mjs';
import { parseCodeConnect, normalizeNodeId } from './codeconnect-check.mjs';
import { parseConnectFile } from './code-connect-map.mjs';
import { projectTypeScriptOnly, withinProject, usableTypeScript } from './project-typescript.mjs';
import { asWritten } from './published-class.mjs';
import { codeHolds, noteTypeText, typeTextOf, typeKinds } from './prop-holds.mjs';
import { openOf } from './open-lists.mjs';
import { retirementIn, retirementOf, settleRetired } from './retired-props.mjs';
import { classKind, registeredTag } from './class-components.mjs';
import { slashed } from './shown-path.mjs';
import { aliasReader, resolveImport } from './path-aliases.mjs';
import { wholeApi } from './prop-reach.mjs';
import { besidesOf, groupOf, namesGiven, partAt, partGroups } from './part-groups.mjs';
import { packageEntry } from './path-aliases.mjs';
import { propAsker } from './compiler-props.mjs';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const unq = (s) => String(s ?? '').trim().replace(/^['"`]|['"`]$/g, '');
// What each slot and event is for, in the code's words: { slots: { name: text }, events: { name: text } }
const saysOf = (slots, events) => {
  const by = (list) => Object.fromEntries((Array.isArray(list) ? list : []).filter((x) => typeof x?.description === 'string' && x.description.trim()).map((x) => [x.name || 'default', x.description.replace(/\s+/g, ' ').trim()]));
  return { slots: by(slots), events: by(events) };
};
// The same, written in the component's own file: @slot name - text, @event or @fires name - text, and the
// <!-- @slot text --> a Vue template carries above its slot.
export function saysInText(text) {
  const out = { slots: {}, events: {} }, src = String(text ?? '');
  for (const m of src.matchAll(/^[ \t]*(?:\/\*\*|\*|\/\/)?[ \t]*@(slot|event|fires)[ \t]+(?:\{[^}]*\}[ \t]*)?(?:([\w:.][\w:.-]*)[ \t]+)?(?:-|–|—)[ \t]*((?:(?!\*\/)[^\n]){4,}(?:\n[ \t]*\*(?!\/)[ \t]*(?!@)[^\s*](?:(?!\*\/)[^\n])*)*)/gm)) {
    const at = m[1] === 'slot' ? out.slots : out.events, name = m[2] || 'default';
    if (!at[name]) at[name] = m[3].replace(/\n[ \t]*\*/g, ' ').replace(/\s+/g, ' ').trim();
  }
  for (const m of src.matchAll(/<!--\s*@slot\s+([^>]*?)\s*-->\s*<slot\b([^>]*)>/g)) {
    const name = /(?:^|\s)name\s*=\s*["']([^"']+)["']/.exec(m[2])?.[1] ?? 'default';
    if (!out.slots[name]) out.slots[name] = m[1].replace(/\s+/g, ' ').trim();
  }
  return out;
}
// The custom properties a page may set on it to restyle it, as its own comment names them (@cssprop --tile-gap - text,
// or @cssproperty, with a default in brackets: [--tile-gap=8px]). → [{ name, description?, default? }]
export function cssPropsInText(text) {
  const out = new Map();
  for (const m of String(text ?? '').matchAll(/^[ \t]*(?:\/\*\*|\*)[ \t]*@cssprop(?:erty)?[ \t]+(?:\{[^}]*\}[ \t]*)?(?:\[[ \t]*(--[\w-]+)[ \t]*(?:=[ \t]*([^\]]*))?\]|(--[\w-]+))[ \t]*(?:(?:-|–|—)[ \t]*)?((?:(?!\*\/)[^\n])*(?:\n[ \t]*\*(?!\/)[ \t]*(?!@)[^\s*](?:(?!\*\/)[^\n])*)*)/gm)) {
    const name = m[1] ?? m[3], words = m[4].replace(/\n[ \t]*\*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!out.has(name)) out.set(name, { name, ...(words ? { description: words } : {}), ...(m[2]?.trim() ? { default: m[2].trim() } : {}) });
  }
  return [...out.values()];
}
const literalOptions = (text) => {
  // "'s' | 'm' | 'l'" → ['s','m','l'] (only when every member is a string literal)
  const parts = String(text ?? '').split('|').map((x) => x.trim()).filter((x) => x && x !== 'undefined' && x !== 'null');
  return parts.length >= 2 && parts.every((p) => /^(['"`]).*\1$/.test(p)) ? parts.map(unq) : null;
};

// A generated file's default as it wrote it, quotes and all: whether it is a word, a number or a yes-or-no is only said
// there. fact → that text.
const RAW_DEFAULT = new WeakMap();

// ── Custom Elements Manifest ──────────────────────────────────────────────────
export function cemComponents(manifest, ROOT = '') {
  const out = [];
  for (const mod of manifest?.modules ?? []) {
    for (const d of mod.declarations ?? []) {
      if (!(d.customElement || d.tagName)) continue;
      const props = {};
      const add = (name, type, def, words, gone) => {
        if (!name) return;
        const e = props[name] ?? (props[name] = {});
        const opts = literalOptions(type);
        if (opts) e.options = opts;
        else if (type && /^boolean$/i.test(type.trim())) e.type = 'boolean';
        const holds = opts ? null : codeHolds(type); if (holds) e.holds = holds;
        if (def != null && def !== '' && def !== 'undefined') { e.default = unq(def); RAW_DEFAULT.set(e, String(def)); }
        if (type || typeTextOf(e) == null) noteTypeText(e, type);
        if (typeof words === 'string' && words.trim()) e.description = words.replace(/\s+/g, ' ').trim();
        if (gone) e.retired = retirementOf(gone);   // true, or the words it was retired with
      };
      for (const a of d.attributes ?? []) add(a.fieldName ?? a.name, a.type?.text, a.default, a.description, a.deprecated);
      for (const m of d.members ?? []) if (m.kind === 'field' && !m.static && m.privacy !== 'private' && m.privacy !== 'protected') add(m.name, m.type?.text, m.default, m.description, m.deprecated);
      out.push({
        names: [d.name, d.tagName].filter(Boolean),
        file: mod.path ? resolve(ROOT, mod.path) : null,
        props,
        slots: { named: (d.slots ?? []).map((s) => s.name).filter(Boolean), default: (d.slots ?? []).some((s) => !s.name) },
        events: (d.events ?? []).map((e) => e.name).filter(Boolean),
        says: saysOf(d.slots, d.events),
        ...((d.cssProperties ?? []).some((x) => x?.name) ? { cssProps: d.cssProperties.filter((x) => x?.name).map((x) => ({ name: x.name, ...(typeof x.description === 'string' && x.description.trim() ? { description: x.description.replace(/\s+/g, ' ').trim() } : {}), ...(x.default != null && x.default !== '' ? { default: String(x.default) } : {}) })) } : {}),
        ...(typeof d.description === 'string' && d.description.trim() ? { description: d.description.trim() } : {}),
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
      if (def != null && def !== 'undefined') { e.default = unq(def); RAW_DEFAULT.set(e, String(def)); }
      noteTypeText(e, p.tsType?.raw ?? p.tsType?.name ?? p.flowType?.raw ?? p.flowType?.name ?? p.type?.raw ?? p.type?.name);
      if (typeof p.required === 'boolean') e.required = p.required;
      if (typeof p.description === 'string' && p.description.trim()) e.description = p.description.trim();
      // react-docgen keeps the tag in the words, vue-docgen-api among its tags.
      const tag = p.tags?.deprecated?.[0], gone = tag ? retirementOf(tag.description ?? tag.content ?? true) : retirementIn(p.description); if (gone) e.retired = gone;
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
      says: saysOf(slotList, d.events),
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
function importedFile(spec, fileAbs) {
  const at = fileAbs.lastIndexOf(`${sep}src${sep}`);
  return resolveImport(spec, fileAbs, { aliases: aliasReader(at > 0 ? fileAbs.slice(0, at) : dirname(fileAbs)) }).file ?? null;
}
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
        file = importedFile(imp, fileAbs);
      }
      const propMap = propMapOf(m.props.filter((p) => !p.event && !p.slot));
      out.push({ component: m.tag ?? m.id ?? '', nodeId: m.nodeId, file, propMap, connections: m.props, connectFile: fileAbs });
    }
    return out;
  }
  for (const c of parseCodeConnect(text)) {
    let file = null;
    const id = c.component.split('.')[0];
    const imp = text.match(new RegExp(`import\\s+(?:\\{[^}]*\\b${id}\\b[^}]*\\}|${id})[^;]*?from\\s+['"\`]([^'"\`]+)['"\`]`));
    if (imp) file = importedFile(imp[1], fileAbs);
    // Its props as code-connect-map.mjs reads them: a call inside another's values (caption: figma.boolean('Show
    // caption', { true: figma.string('Caption') })) fills the prop, the outer one only decides whether it is written.
    const end = (() => { const nxt = text.indexOf('figma.connect(', c.index + 1); return nxt === -1 ? text.length : nxt; })();
    const [own] = parseConnectFile(text.slice(c.index, end), fileAbs);
    const propMap = propMapOf(own?.props);
    out.push({ component: c.component, nodeId: c.nodeId, file, propMap, ...(own?.props?.length ? { connections: own.props, connectFile: fileAbs } : {}) });
  }
  return out;
}
// Which prop each of Figma's properties is. One only read on the way to another prop's value (Kind, read to find the
// words of a tag) is that prop's last, after one handed over as it is and one of its own name written for some options.
export function propMapOf(props = []) {
  const out = {}, same = (p) => String(p.figma).toLowerCase().replace(/[^a-z0-9]/g, '') === String(p.code).toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const fits of [(p) => p.role === 'value' && !p.derived, (p) => p.role === 'condition' && p.fixed != null && !p.unclear && same(p), (p) => p.role === 'value']) for (const p of props) if (p.code && fits(p) && !(p.figma in out)) out[p.figma] = p.code;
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
      const list = m.type && ts.isUnionTypeNode(m.type) ? listOf(m.type.getText(sf), src, file) : null;
      const opts = literals(m.type) ?? (list?.length >= 2 && openOf(list) ? list : null);
      if (opts) { e.options = opts; if (openOf(opts)) e.open = openOf(opts); }
      else if (m.type?.kind === ts.SyntaxKind.BooleanKeyword) e.type = 'boolean';
      // What it may hold (words, a component, one of a set, anything), from its type as written (prop-holds.mjs).
      const holds = m.type && !opts ? codeHolds(m.type.getText(sf)) : null; if (holds) e.holds = holds;
      e.required = !m.questionToken;
      // Its doc comment, right above it (/** what it is for */).
      noteTypeText(e, m.type?.getText(sf));
      const above = (ts.getLeadingCommentRanges?.(sf.text, m.getFullStart()) ?? []).map((r) => sf.text.slice(r.pos, r.end)).filter((c) => c.startsWith('/**') || c.startsWith('//')), said = above.map(commentWords).filter(Boolean).pop();
      if (said) e.description = said;
      const gone = above.map(retirementIn).filter(Boolean).pop(); if (gone) e.retired = gone;
      props[name] = e;
    }
    return props;
  };
  const candidates = [];   // [name, typeNode]
  let vueProps = null, vueNamed = null;
  const defaults = {}, typedBy = {};   // prop → its default, and the type of the parameter it was read in
  const literalText = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text
    : n && ts.isNumericLiteral(n) ? n.text
    : n && n.kind === ts.SyntaxKind.TrueKeyword ? 'true' : n && n.kind === ts.SyntaxKind.FalseKeyword ? 'false' : null);
  const visit = (node) => {
    if (ts.isInterfaceDeclaration(node) && /Props$/.test(node.name.text)) candidates.push([node.name.text, node]);
    else if (ts.isTypeAliasDeclaration(node) && /Props$/.test(node.name.text) && ts.isTypeLiteralNode(node.type)) candidates.push([node.name.text, node.type]);
    else if (ts.isCallExpression(node) && node.expression.getText?.(sf) === 'defineProps' && node.typeArguments?.[0] && ts.isTypeLiteralNode(node.typeArguments[0])) vueProps = node.typeArguments[0];
    else if (ts.isCallExpression(node) && node.expression.getText?.(sf) === 'defineProps' && node.typeArguments?.[0] && ts.isTypeReferenceNode(node.typeArguments[0])) vueNamed = node.typeArguments[0].getText(sf);
    else if (ts.isCallExpression(node) && node.expression.getText?.(sf) === 'withDefaults' && node.arguments[1] && ts.isObjectLiteralExpression(node.arguments[1])) {
      for (const p of node.arguments[1].properties) if (ts.isPropertyAssignment(p) && p.name) { const v = literalText(p.initializer); if (v != null) defaults[p.name.text] = v; }
    } else if (ts.isObjectBindingPattern(node) && (ts.isParameter(node.parent))) {
      for (const el of node.elements) if (el.initializer && ts.isIdentifier(el.name)) { const v = literalText(el.initializer); if (v != null) { defaults[el.name.text] = v; typedBy[el.name.text] = node.parent.type?.getText(sf) ?? null; } }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  const want = componentName ? norm(componentName) + 'props' : null;
  const named = candidates.find(([n]) => (vueNamed ? n === vueNamed : want && norm(n) === want)) ?? (candidates.length === 1 ? candidates[0] : null);
  const chosen = vueProps ?? named?.[1];
  if (!chosen) return null;
  const props = membersOf(chosen);
  // A default is the component's when its own parameter gives it, never one another component's in the file does.
  for (const [k, v] of Object.entries(defaults)) if (props[k] && !(typedBy[k] && named && typedBy[k] !== named[0] && candidates.some(([n]) => n === typedBy[k]))) props[k].default = v;
  return { props };
}

// ── Merge ─────────────────────────────────────────────────────────────────────
const sameList = (a, b) => a.length === b.length && a.map(norm).sort().join('|') === b.map(norm).sort().join('|');
const sameValues = (a, b) => { const list = (x) => [...new Set(x.map(String))].sort().join('\n'); return list(a) === list(b); };
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const GENERATED = new Set(['custom-elements', 'docgen']);
const quoted = (v) => `"${v}"`;
const listed = (o) => o.map((x) => `'${x}'`).join(' | ');

// The plain kinds a code reading gives a prop, and whether they are all it takes: a type written beside it is whole, one
// a decorator converts to (@property({ type: String })) or an attribute's own text is only what it is at least.
function codeKinds(e) {
  const text = typeTextOf(e);
  if (text) { const kinds = typeKinds(text); return kinds ? { kinds, whole: true } : null; }
  if (e.open) return null;
  if (e.options) return { kinds: new Set(['string']), whole: true };
  if (e.type) { const kinds = text === '' && e.attribute && e.type === 'string' ? null : typeKinds(e.type); return kinds ? { kinds, whole: text === null } : null; }
  if (text === '' && e.default != null) return { kinds: new Set([typeof e.default]), whole: false };
  return null;
}
const saidType = (e) => typeTextOf(e) || (e.options ? listed(e.options) : e.type ?? null);
const generatedKinds = (e) => typeKinds(typeTextOf(e)) ?? (e.options && !e.options.some((o) => /^-?\d/.test(o)) ? new Set(['string']) : null);

// A generated default its own generated type cannot hold ("button" for a Boolean, "xl" where the list stops at "l").
// Only a value plainly written as one is judged: a name (DEFAULT_SIZE) may stand for anything.
function cannotHold(e) {
  const raw = RAW_DEFAULT.get(e)?.trim();
  if (!raw) return false;
  const word = /^(['"`])([^'"`]*)\1$/.exec(raw)?.[2] ?? (/^[a-z][a-z0-9-]*$/.test(raw) && !/^(true|false|null|undefined|this|new)$/.test(raw) ? raw : null);
  const kind = word != null ? 'string' : /^-?\d+(\.\d+)?$/.test(raw) ? 'number' : /^(true|false)$/.test(raw) ? 'boolean' : null;
  if (!kind) return false;
  if (e.options && kind === 'string' && generatedKinds(e)?.size === 1) return !e.options.includes(word);
  const kinds = generatedKinds(e);
  return !!kinds && !kinds.has(kind) && !(word != null && (/^(true|false)$/.test(word) ? kinds.has('boolean') : /^-?\d+(\.\d+)?$/.test(word) && kinds.has('number')));
}

// Whether the code gives a prop no default at all, where only the generated file states one: 'none' when nothing in the
// file could be it, 'said' when the file writes that value somewhere, null when it may come from elsewhere.
function noDefault(text, name, value) {
  const word = String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), n = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(text)) return 'said';
  return new RegExp(`\\b${n}\\b\\s*(?::\\s*[\\w$]+\\s*)?(?:=(?!=|>)|\\?\\?|\\|\\|)|defaultProps|withDefaults\\s*\\([^{]*?,\\s*[A-Za-z_$]|\\bdefault\\s*:\\s*[A-Za-z_$(]`).test(text) ? null : 'none';
}

// readings: [{ source, props, slots?, from? }], in any order: the code's are believed first, and `from` is the file a
// generated one was read from. reach: how far the code was read (component-source.mjs apiReach) and text its source;
// with neither, a value the code gives is taken as its own and nothing is ever called missing.
// → { props, slots, events, readBy, differs? } · differs: [{ fact, name, code, said, file, sure, why? }], each place a
// generated file and the code (or that file and itself) do not say the same; sure: false where the code could not settle
// it and the generated file's word stands.
export function mergeApiReadings(readings, { reach = null, text = '' } = {}) {
  const code = readings.filter((r) => !GENERATED.has(r.source)), generated = readings.filter((r) => GENERATED.has(r.source));
  const ordered = [...code, ...generated];
  const props = {}, differs = [], kept = new Map();
  const keep = (what, name, r) => { const k = `${what}\0${r.from ?? r.source}`; if (!kept.has(k)) kept.set(k, { fact: 'kept', what, names: [], file: r.from ?? r.source, sure: false, why: reach?.unread[what === 'prop' ? 'props' : 'slots'] ?? null }); kept.get(k).names.push(name); };
  const byKey = new Map();   // norm(name) → name as the best source spells it
  for (const r of ordered) for (const name of Object.keys(r.props ?? {})) if (!byKey.has(norm(name))) byKey.set(norm(name), name);
  for (const [key, name] of byKey) {
    const seen = ordered.filter((r) => Object.keys(r.props ?? {}).some((n) => norm(n) === key))
      .map((r) => ({ source: r.source, from: r.from ?? r.source, r, e: Object.entries(r.props).find(([n]) => norm(n) === key)[1] }));
    const own = seen.filter((s) => !GENERATED.has(s.source)), told = seen.filter((s) => GENERATED.has(s.source));
    if (!own.length && code.length && reach) {
      if (!reach.unread.props && !reach.may.prop(name)) { for (const s of told) differs.push({ fact: 'prop', name, code: null, said: null, file: s.from, sure: true }); continue; }
      if (reach.unread.props) for (const s of told) keep('prop', name, s.r);
    }
    const sure = (fact) => !reach?.unsure(name, fact);
    const fact = { readBy: seen.map((s) => s.source) };
    // The attribute a page writes it as (hide-label for hideLabel), or false: only a script can set it.
    const written = own.find((s) => s.e.attr !== undefined || s.e.attribute); if (written) fact.attr = written.e.attr ?? written.e.attribute;
    const apart = new Set();   // the generated readings the code says otherwise than
    let unsettled = false;
    const differ = (what, s, codeSays, said, ok) => { differs.push({ fact: what, name, code: codeSays, said, file: s.from, sure: ok }); if (ok) apart.add(s); else unsettled = true; return ok; };

    // Its type first: what a generated file lists for a prop it takes for another kind says nothing of this one.
    const typed = own.find((s) => codeKinds(s.e)), kinds = typed && codeKinds(typed.e);
    const wrongKind = new Set();
    for (const s of told) {
      const g = kinds && generatedKinds(s.e);
      if (!g || (kinds.whole ? sameSet(kinds.kinds, g) : [...kinds.kinds].some((k) => g.has(k)))) continue;
      if (differ('type', s, saidType(typed.e) ?? [...kinds.kinds].join(' | '), saidType(s.e), sure('type') && (!typed.e.options || sure('options')))) wrongKind.add(s);
    }
    const agree = [...own, ...told.filter((s) => !wrongKind.has(s))];

    const defs = seen.filter((s) => s.e.default != null), ownDef = own.find((s) => s.e.default != null);
    const built = agree.find((s) => s.e.defaultExpression)?.e.defaultExpression;
    if (ownDef) {
      let word = ownDef;
      for (const s of told) if (s.e.default != null && String(s.e.default) !== String(ownDef.e.default) && !differ('default', s, String(ownDef.e.default), String(s.e.default), sure('default'))) word = s;
      fact.default = word.e.default;
    } else {
      for (const s of defs) {
        if (wrongKind.has(s) && own.length) continue;   // the default of a prop it takes for another kind: said above
        const plain = /^(false|null|)$/.test(String(s.e.default));
        const where = own.length && reach && !built && !plain ? noDefault(text, name, s.e.default) : 'said';
        if (built && String(s.e.default).replace(/\s+/g, '') === String(built).replace(/\s+/g, '')) continue;   // the code's own expression, copied
        if (where === 'none' && !reach.unread.props && sure('default')) { differ('default', s, null, String(s.e.default), true); continue; }
        if (where !== 'said') differ('default', s, null, String(s.e.default), false);
        if (fact.default == null) fact.default = s.e.default;
      }
    }
    const ownOpts = own.find((s) => Array.isArray(s.e.options));
    if (ownOpts) {
      let word = ownOpts;
      for (const s of told) if (!wrongKind.has(s) && Array.isArray(s.e.options) && !sameValues(s.e.options, ownOpts.e.options) && !differ('options', s, listed(ownOpts.e.options), listed(s.e.options), sure('options'))) word = s;
      fact.options = word.e.options;
      // What else its type takes, as the reading that followed it furthest has it.
      const open = word.e.open && (own.find((s) => s.e.open && !s.e.open.includes('unread'))?.e.open ?? word.e.open);
      if (open && (GENERATED.has(word.source) || own.every((s) => !s.e.options || s.e.open))) fact.open = open;
    } else for (const s of told) {
      if (wrongKind.has(s) || !Array.isArray(s.e.options)) continue;
      // The code takes any words, and the list is nowhere in it: an old one, or one written only where it was generated.
      const anyWords = own.some((o) => /^(string)(\s*\|\s*(undefined|null))*$/.test(typeTextOf(o.e) ?? ''));
      if (anyWords && reach && !s.e.options.every((o) => noDefault(text, name, o) === 'said')) { differ('options', s, 'string', listed(s.e.options), true); continue; }
      fact.options ??= s.e.options;
    }
    const type = own.find((s) => s.e.type)?.e.type ?? (ownOpts ? null : agree.find((s) => s.e.type)?.e.type);
    if (type) fact.type = type;
    const holds = own.find((s) => s.e.holds)?.e.holds ?? (fact.options ? null : agree.find((s) => s.e.holds)?.e.holds);   // what it may hold, as the code writes it, else as a generated file does
    if (holds) fact.holds = holds;
    const description = seen.find((s) => s.e.description)?.e.description;   // what it is for, as its source writes it
    if (description) fact.description = description;
    // On its way out, or one of its values, as the code marks it, else as a generated file does (retired-props.mjs).
    const gone = seen.find((s) => s.e.retired)?.e.retired; if (gone) fact.retired = gone;
    const left = Object.entries(Object.assign({}, ...seen.map((s) => s.e.retiredValues ?? {}))).filter(([v]) => fact.options?.some((o) => String(o) === v)); if (left.length) fact.retiredValues = Object.fromEntries(left);
    // A default the code builds (an object, a list): its expression, when no source gives a plain value.
    if (built && fact.default == null) fact.defaultExpression = built;
    // Must be given: the best source that says, and never when the code gives it a default (it is filled for you).
    const says = (s) => typeof s.e.required === 'boolean', ownReq = own.find(says);
    let req = ownReq ?? told.find(says);
    if (ownReq && !ownDef && !built) for (const s of told) if (says(s) && s.e.required !== ownReq.e.required && !(s.e.default != null && ownReq.e.required) && !differ('required', s, ownReq.e.required, s.e.required, sure('required'))) req = s;
    if (req) fact.required = req.e.required && fact.default == null;
    // A generated default its own type cannot hold, said once: where the code already told the two apart, that is the news.
    for (const s of told) if (!apart.has(s) && cannotHold(s.e)) {
      differs.push({ fact: 'held', name, code: null, said: `${saidType(s.e)} with the default ${quoted(s.e.default)}`, file: s.from, sure: own.length > 0 });
      if (!own.length) unsettled = true;
    }
    const codeApart = own.some((s) => (s.e.default != null && norm(s.e.default) !== norm(ownDef.e.default)) || (Array.isArray(s.e.options) && !sameList(s.e.options, ownOpts.e.options)));
    const toldApart = !own.length && (told.some((s) => s.e.default != null && norm(s.e.default) !== norm(defs[0].e.default)) || told.filter((s) => s.e.options).some((s, _, all) => !sameList(s.e.options, all[0].e.options)));
    if (unsettled || codeApart || toldApart) {
      fact.confidence = 'uncertain';
      fact.readings = Object.fromEntries(seen.map((s) => [s.source, s.e]));
    } else fact.confidence = seen.length - apart.size >= 2 ? 'verified' : 'single-source';
    props[name] = fact;
  }
  settleRetired(props);
  const named = new Map(), sources = [];   // norm(name) → the name as the best source writes it
  let hasDefault = false;
  for (const r of code) {
    if (!r.slots) continue;
    for (const n of r.slots.named ?? []) if (!named.has(norm(n))) named.set(norm(n), n);
    if (r.slots.default) hasDefault = true;
  }
  const codeSlots = code.some((r) => r.slots), codeNamed = new Set(named.keys()), codeDefault = hasDefault;
  for (const r of generated) {
    if (!r.slots) continue;
    const only = (r.slots.named ?? []).filter((n) => !codeNamed.has(norm(n)) && !(norm(n) === 'default' && codeDefault));
    for (const n of [...only, ...(r.slots.default && !codeDefault ? [null] : [])]) {
      if (codeSlots && reach && !reach.unread.slots && !reach.may.slot(n ?? 'default')) { differs.push({ fact: 'slot', name: n ?? 'default', code: null, said: null, file: r.from ?? r.source, sure: true }); continue; }
      if (codeSlots && reach?.unread.slots && !reach.may.slot(n ?? 'default')) keep('slot', n ?? 'default', r);
      if (n == null) hasDefault = true; else if (!named.has(norm(n))) named.set(norm(n), n);
    }
  }
  for (const r of ordered) sources.push(r.source);
  const events = new Map();
  for (const r of ordered) for (const e of r.events ?? []) if (!events.has(norm(e))) events.set(norm(e), e);
  // What the component is for, as the best source that says writes it (its file's own comment, docgen's description).
  const description = ordered.find((r) => typeof r.description === 'string' && r.description.trim())?.description.trim();
  const all = [...differs, ...kept.values()];
  return { props, slots: { named: [...named.values()], default: hasDefault }, events: [...events.values()], readBy: sources, ...(description ? { description } : {}), ...(all.length ? { differs: all } : {}) };
}

// What a run says of each place a generated file and the code disagree. rows: [{ component, differs }] → { sure, unsure },
// one line each: what the code says and the file does not, then what the code could not settle.
export function generatedLines(rows = []) {
  const sure = [], unsure = [];
  const few = (names) => `${names.slice(0, 6).map(quoted).join(', ')}${names.length > 6 ? ` and ${names.length - 6} more` : ''}`;
  for (const { component, differs } of rows) for (const d of differs ?? []) {
    const head = `${component}${d.fact === 'kept' ? '' : `/${d.name}`}: `;
    const say = (x) => (x == null ? 'none' : quoted(x));
    const what = d.fact === 'prop' ? `a prop only ${d.file} has, and the code does not`
      : d.fact === 'slot' ? `a slot only ${d.file} has, and the code does not`
      : d.fact === 'held' ? `${d.file} says ${d.said}, which that type cannot hold`
      : d.fact === 'required' ? `${d.code ? 'required' : 'not required'} in the code, ${d.said ? 'required' : 'not required'} in ${d.file}`
      : d.fact === 'type' || d.fact === 'options' ? `its ${d.fact === 'type' ? 'type' : 'values'} in the code: ${d.code}, in ${d.file}: ${d.said}`
      : d.fact === 'tag' ? `written <${d.code}> in the code and <${d.said}> in ${d.file}`
      : d.fact === 'kept' ? `${d.what}${d.names.length === 1 ? '' : 's'} ${few(d.names)} read only in ${d.file}, kept because the code could not be read whole${d.why ? ` (${d.why})` : ''}`
      : `its default is ${say(d.code)} in the code and ${say(d.said)} in ${d.file}`;
    (d.sure ? sure : unsure).push(head + what + (d.sure ? `. Generate ${d.file} again` : ''));
  }
  return { sure, unsure };
}

// How a product writes the component: its tag (a custom element's, else the name the file exports) and the syntax
// around it (vue, svelte, jsx, angular or html). A Lit component or a plain custom element is written by the tag it
// defines, as HTML (framework says which), and an Angular one by its selector, brought in by its class (exportName).
// → { tag, syntax, framework?, exportName? } | {} when the code names none.
export function callName(name, file, text = '', cem = null, docgen = null) {
  const kind = file ? classKind(file, text) : null;
  const tagName = cem?.names?.find((n) => /-/.test(n));
  // The tag the class's own file declares, where it declares one alone: a manifest generated before a rename has the old one.
  const declared = kind && kind !== 'angular' && !apiReach(file, text).unsure('', 'tag') ? textComponentApi(file, text).tag : null;
  if (tagName) return { tag: declared ?? tagName, syntax: 'html', ...(kind === 'lit' ? { framework: 'lit' } : {}) };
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
  // Declared where it is exported (never a plain value: a list of its kinds), or named in a list at the file's end.
  const exported = [...[...String(text).matchAll(/export\s+(?:default\s+)?(?:function|const|let|class)\s+([A-Z][\w$]*)(?!\s*(?::[^=\n]+)?=\s*(?:['"`[{\d]|new\b|true\b|false\b))(?![\w$])/g)].map((m) => m[1]),
    ...[...String(text).matchAll(/export\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',')).filter((x) => !/^\s*type\s/.test(x)).map((x) => x.trim().split(/\s+as\s+/).pop()).filter((x) => /^[A-Z][\w$]*$/.test(x))];
  // What the file gives by default (export default Tile, export { Tile as default }) comes before another thing it
  // exports beside it (export const TileKinds = [...]).
  const given = /export\s+default\s+([A-Z][\w$]*)\s*(?:as\s[^;\n]*)?(?:;|\n|$)/.exec(text)?.[1] ?? /export\s*\{[^}]*?\b([A-Z][\w$]*)\s+as\s+default\b/.exec(text)?.[1];
  const tag = docgen?.names?.find((n) => /^[A-Z]/.test(n)) ?? exported.find((n) => norm(n) === norm(name)) ?? exported.find((n) => norm(n) === norm(baseOf(file))) ?? given ?? exported[0] ?? (/^[A-Z]/.test(base) ? base : null);
  return tag ? { tag, syntax } : {};
}

const SYNTAX = { '.vue': 'vue', '.svelte': 'svelte' };
// How one part of a component is read: what its own code takes, and what its type adds from another file.
export const partReader = (ask) => (file, text, part) => { const a = textComponentApi(file, text); return wholeApi(file, text, a, { name: part.local ?? part.name, ask: ask() }); };

// A component file's own name: an index file's is its folder's.
const baseOf = (f) => { const b = basename(f).replace(/\.(component\.)?[a-z]+$/i, ''); return /^index$/i.test(b) ? basename(dirname(f)) : b; };

// ── The whole reading, for a list of component names ──────────────────────────
// createApiReader(ROOT, cfg, { classFor, nodeIds, pairing }) → { fileFor(name), apiFor(name), sources }
//   nodeIds: { componentName: figmaNodeId } (from the Figma structure snapshot), to join Code Connect.
//   pairing: the shared pairing (component-pairing.mjs; the component finder's, locator.pairing()), else one is read.
/** @param {string} ROOT @param {object} [cfg] @param {{ classFor?: Function, nodeIds?: Record<string, string>, pairing?: object | null, known?: object, whole?: boolean, union?: boolean }} [opts] */
export function createApiReader(ROOT, cfg = {}, { classFor, nodeIds = {}, pairing = null, known = {}, whole = false, union = !whole } = {}) {
  const read = textReader();
  const files = componentSourceFiles(ROOT, cfg);
  const cr = cfg.codeReading ?? {};
  const sources = [];

  // Standard files
  const cemPath = cr.customElements ?? readJson(join(ROOT, 'package.json'))?.customElements ?? 'custom-elements.json';
  const cem = existsSync(resolve(ROOT, cemPath)) ? cemComponents(readJson(resolve(ROOT, cemPath)), ROOT) : [];
  const cemFrom = slashed(relative(ROOT, resolve(ROOT, cemPath)));
  if (cem.length) sources.push(`custom elements manifest (${cemFrom})`);
  const docgen = [];
  for (const p of [cr.docgen ?? []].flat()) {
    const abs = resolve(ROOT, p);
    if (existsSync(abs)) { docgen.push(...docgenComponents(readJson(abs), ROOT).map((x) => ({ ...x, from: slashed(relative(ROOT, abs)) }))); sources.push(`docgen (${p})`); }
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

  // known: name → the file a component only the code has was found in, so a second file of its name never hides it.
  const declared = Object.fromEntries(Object.entries(known).filter(([, f]) => f && existsSync(resolve(ROOT, f))).map(([n, f]) => [n, { file: resolve(ROOT, f), how: 'its own file' }]));
  const fileCache = new Map();
  let ask = null;   // the project's compiler, asked only where a component's type leaves its files
  const asker = () => (ask ??= propAsker(ROOT, ts, { files: () => files }) ?? (() => null));
  // The components made of named parts, each part read on its own (part-groups.mjs). Read once, when first asked.
  let grouped = null;
  const groups = () => (grouped ??= partGroups(ROOT, cfg, { read, api: partReader(asker) }));
  const shown = (f) => (f ? slashed(relative(ROOT, f)) : null);
  // The group this name is, and the one its file is a part of.
  const groupFor = (name) => groupOf(groups(), name);
  // Two components in files of one name (a core one and a recipe): the name the system's own list gives each says which.
  let listed = null;
  const ownFile = (name) => { listed ??= new Map(codeComponents(ROOT, cfg, read).filter((k) => !k.twin).map((k) => [k.name, k.file])); const f = listed.get(name); return f ? resolve(ROOT, f) : null; };
  function fileFor(name) {
    if (fileCache.has(name)) return fileCache.get(name);
    { const g = (cfg.componentFiles ?? {})[name] || ccFor(name) ? null : groupFor(name); if (g && !g.draws) { const r = { file: resolve(ROOT, g.file), how: 'where its parts are put together' }; fileCache.set(name, r); return r; } }
    if (!declared[name]) {
      const c = ccFor(name);
      const e = cem.find((x) => matches(x.names, name)) ?? docgen.find((x) => matches(x.names, name));
      if (c?.file) declared[name] = { file: c.file, how: 'code connect' };
      else if (e?.file && existsSync(e.file)) declared[name] = { file: e.file, how: cem.includes(e) ? 'custom elements manifest' : 'docgen' };
      else if (sb[name]) declared[name] = { file: sb[name], how: 'storybook' };
      // A file that only hands on others is never a component's own: the one it comes from is, else the signs say.
      const d = declared[name];
      if (d && /\.[jt]sx?$/i.test(d.file) && onlyHandsOn(read(d.file))) {
        const on = [c?.component, name].filter(Boolean).map((n) => componentImported(n, read(d.file), d.file, 1)).find(Boolean);
        if (on) declared[name] = { ...d, file: on.file }; else delete declared[name];
      }
    }
    let r = resolveComponentFile(name, { ROOT, cfg, files, read, classFor, declared, pairing });
    if ((!r.file && /^ambiguous/.test(r.how ?? '')) || /\.d\.[mc]?ts$/.test(r.file ?? '')) { const own = ownFile(name); if (own) r = { file: own, how: 'the only component of that name' }; }
    fileCache.set(name, r);
    return r;
  }

  function apiFor(name) {
    const { file, how } = fileFor(name);
    const group = groupFor(name);
    if (group && !group.draws) return groupApi(name, file, how, group);
    const readings = [], besides = besidesOf(group, shown(file));
    const e = cem.find((x) => matches(x.names, name));
    if (e) readings.push({ source: 'custom-elements', from: cemFrom, props: e.props, slots: e.slots, events: e.events, description: e.description });
    const d = docgen.find((x) => matches(x.names, name) || (file && x.file === file));
    if (d) readings.push({ source: 'docgen', from: d.from, props: d.props, slots: d.slots, events: d.events, description: d.description });
    if (file) {
      const text = ownPartOf(read(file), ccFor(name)?.component ?? name, besides);
      const t = typescriptComponentApi(ts, file, text, name);
      if (t) readings.push({ source: 'typescript', props: t.props });
      readings.push({ source: 'text', ...textComponentApi(file, text) });
    }
    if (!readings.length) return { file: null, how, props: {}, slots: { named: [], default: false }, events: [], readBy: [], codeConnect: ccFor(name)?.propMap ?? null, ...(ccFor(name)?.connections ? { codeConnectProps: ccFor(name).connections, codeConnectFile: ccFor(name).connectFile, ...(ccFor(name).component ? { codeConnectTag: ccFor(name).component } : {}) } : {}) };
    // How far the code was read only matters where a generated file says something beside it.
    const merged = mergeApiReadings(readings, file && (e || d) ? { reach: apiReach(file, read(file)), text: read(file) } : {});
    // What its slots and events are for: the code's own words first, then a generated file's, of those it really has
    const written = file ? asWritten(file, read(file)) : '';
    const told = [file ? saysInText(written) : null, d?.says, e?.says].filter(Boolean), says = {};
    for (const [k, have] of [['slots', [...merged.slots.named, ...(merged.slots.default ? ['default'] : [])]], ['events', merged.events.map((x) => (typeof x === 'string' ? x : x?.name))]]) for (const n of have) {
      const t = told.map((x) => Object.entries(x[k]).find(([m]) => norm(m) === norm(n))?.[1]).find(Boolean); if (t) (says[k] ??= {})[n] = t;
    }
    if (Object.keys(says).length) merged.says = says;
    // Whether that is all it takes, and what its type or what it draws adds from another file (prop-reach.mjs). Only for
    // what holds code to the list: beside Figma, a library's own props are no difference between the two.
    if (whole && file) Object.assign(merged, wholeApi(file, ownPartOf(read(file), ccFor(name)?.component ?? name, besides), merged, { name: ccFor(name)?.component ?? name, ask: asker() }));
    const css = new Map([...cssPropsInText(written), ...(e?.cssProps ?? [])].reverse().map((x) => [x.name, x]));
    if (css.size) merged.cssProps = [...css.values()].reverse();
    const call = callName(name, file, file ? read(file) : '', e, d);
    // A file of several components, or one named index: the one its Code Connect file writes, when the file declares it.
    const mapped = ccFor(name)?.component;
    if (call.syntax !== 'html' && !d && /^[A-Z][\w$]*$/.test(mapped ?? '') && file && /\.[jt]sx?$/.test(file) && new RegExp(`(?:function|const|let|class)\\s+${mapped}\\b`).test(read(file))) { call.tag = mapped; call.syntax ??= 'jsx'; }
    // A part with a file of its own is written as its group holds it, unless the package hands it on by its own name too.
    const held = file && !group ? partAt(groups(), shown(file)) : null, part = held && !held.part.element && (norm(held.part.component) === norm(name) || norm(baseOf(file)) === norm(name)) ? held : null;
    const through = part && !handedByName(part.part) ? heldIn(part.group) : null;
    if (through) call.tag = part.part.call;
    const tagSaid = e?.names.find((n) => /-/.test(n));
    if (tagSaid && call.tag && call.tag !== tagSaid) merged.differs = [...(merged.differs ?? []), { fact: 'tag', name: 'tag', code: call.tag, said: tagSaid, file: cemFrom, sure: true }];
    return { file, how, ...merged, ...call, ...(group ? { group } : {}), ...(held && (part || held.part.element) ? { partOf: held.group.name, part: held.part.name, ...(through ? { heldIn: through } : {}) } : {}), codeConnect: ccFor(name)?.propMap ?? null, ...(ccFor(name)?.connections ? { codeConnectProps: ccFor(name).connections, codeConnectFile: ccFor(name).connectFile, ...(ccFor(name).component ? { codeConnectTag: ccFor(name).component } : {}) } : {}) };
  }

  // A name that only holds its parts takes nothing itself. Beside Figma, whose component of that name carries the parts'
  // properties, what the parts take is kept under it, each with the part it is written on.
  function groupApi(name, file, how, group) {
    const props = {};
    if (nodeIds[name] || union) for (const p of group.parts) for (const [n, d] of Object.entries(p.props ?? {})) props[n] ??= { ...d, part: p.name };
    const syntax = SYNTAX[extname(group.parts.find((p) => p.file)?.file ?? file)] ?? 'jsx';
    return { file: file ?? resolve(ROOT, group.file), how, readBy: ['text'], props, slots: { named: [], default: false }, events: [], tag: group.name, syntax, group, heldIn: heldIn(group), codeConnect: ccFor(name)?.propMap ?? null, ...(ccFor(name)?.connections ? { codeConnectProps: ccFor(name).connections, codeConnectFile: ccFor(name).connectFile, ...(ccFor(name).component ? { codeConnectTag: ccFor(name).component } : {}) } : {}) };
  }
  // What a product imports to write a part: the outer name, from the file that gives it.
  const heldIn = (g) => ({ name: g.name, file: g.from ?? g.file });
  // Whether the package's own entry hands a part on by its own name too, beside its group.
  let entryGives = null;
  const handedByName = (p) => { entryGives ??= namesGiven(ROOT, packageEntry(ROOT), read); return !!p.component && entryGives.includes(p.component); };

  // The components beside this one, that it is used with: in its folder, or named as it is with more said (DatePicker
  // and DatePickerInput). → [{ name, props, named }], those named after it first
  const partCache = new Map();
  const partApi = (file) => {
    if (!partCache.has(file)) { const text = read(file), t = typescriptComponentApi(ts, file, text, baseOf(file)); partCache.set(file, mergeApiReadings([...(t ? [{ source: 'typescript', props: t.props }] : []), { source: 'text', ...textComponentApi(file, text) }], {}).props ?? {}); }
    return partCache.get(file);
  };
  function partsOf(name) {
    const { file } = fileFor(name);
    if (!file) return [];
    const me = norm(baseOf(file)), words = (f) => baseOf(f).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), mine = words(file);
    const named = (f) => { const o = words(f), n = Math.min(o.length, mine.length); return o.length !== mine.length && o.slice(0, n).join() === mine.slice(0, n).join(); };
    const beside = files.filter((f) => f !== file && norm(baseOf(f)) !== me && !/skeleton/i.test(basename(f)) && (named(f) || (dirname(f) === dirname(file) && !/^(src|components|lib|app|packages|elements)$/i.test(basename(dirname(file))))));
    return beside.sort((a, b) => named(b) - named(a) || baseOf(a).length - baseOf(b).length).slice(0, 16).map((f) => ({ name: baseOf(f), props: partApi(f), named: named(f) })).filter((x) => Object.keys(x.props).length);
  }

  return { fileFor, apiFor, partsOf, sources, read, files };
}
