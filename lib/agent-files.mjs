// agent-files.mjs - what an agent needs to build with the system, carried inside each release of it.
//
// The contracts, llms.txt, the token reference and the rules are written in the system's repository, where a product
// reaches only their latest state: a product on an older release was told of props and tokens it does not have. So they
// go into the package the system publishes, in one folder (agent-files/), and a product reads the ones it installed
// (installed-release.mjs).
//
// The engine publishes nothing and writes nothing in the system: it makes the folder and the change to the package's own
// settings as one patch, which the team applies and commits with the release. How a package says what it publishes:
//
//   "files" in package.json       the folder is added to the list
//   no "files"                    everything goes, but what .npmignore or .gitignore leaves out
//   "exports"                     the folder is added beside the other paths, where the map lists paths
//   an Angular library            ng-packagr publishes the folder it builds: the folder is one of its "assets"
//   a folder another build fills  (publishConfig.directory, a publish script naming a folder): the engine cannot see what
//                                 fills it, so nothing is proposed, and what to add by hand is said
//
// In a repository of several packages each one carries the components its own folder holds, so a product that installs
// two at two versions reads each at its own.
//
// What is never shipped: whatever the team marked internal (internalMarks), and everything that is the team's own
// business: its notes, decisions, open questions, people, products, Figma's addresses and the repository's history. Each
// field that goes is named here (CONTRACT_KEEPS, ENTRY_KEEPS), so a field added to a contract later stays home until
// somebody decides it goes.
//
//   agentPackages(ROOT, files)            → [{ dir, pkg, framework, route, components }] the packages that get the folder,
//                                           with { refused: why, byHand } where one cannot be given it
//   internalMarks({ cfg, authored, … })   → { components, tokens, pages } the names that stay home, each with why
//   folderOf({ contracts, catalog, … })   → { files: { name: text }, left, read } one package's folder, pure
//   settingsChange(route, pkg text)       → the package's settings with the folder in them, in its own layout
//   agentFilesPatch(ROOT, cfg)            → { packages: [{ … , diff, files, left }], diff } the whole proposal
//   provePacked(ROOT, p)                  → { tried, missing } the folder packed by npm in a scratch copy
//   changedBetween(before, after)         → { added, removed, changed } of two lists of the folder's files
//   productBlock({ … }) / blockPatch(dir) → the short block a product's own instruction file gets, and its patch
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve, relative, basename, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { packageFolders, packList } from './package-check.mjs';
import { unifiedDiff } from './text-diff.mjs';
import { slashed } from './shown-path.mjs';
import { buildLlms } from './contract-gen.mjs';
import { flattenTokens } from './query.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { useForRules } from './use-for.mjs';
import { guardsOf } from './lessons.mjs';
import { formatCollections } from './format-tokens.mjs';
import { primitiveGuideLines } from './primitives.mjs';
import { ruleTargets } from './agent-rules.mjs';
import { AGENT_FILES, MANIFEST, CHECKS, THEME, FORMAT } from './installed-release.mjs';
import { RELEASES_FILE, compareVersions } from './releases.mjs';

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const text = (f) => { try { return readFileSync(f, 'utf8'); } catch { return null; } };
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pretty = (o) => `${JSON.stringify(o, null, 2)}\n`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const few = (list, n = 6) => `${list.slice(0, n).join(', ')}${list.length > n ? ` and ${list.length - n} more` : ''}`;

// ── Which packages, and how each says what it publishes ───────────────────────────────────────────────────
const FRAMEWORKS = [['Angular', /^@angular\/core$/], ['Vue', /^vue$/], ['React', /^react$/], ['Web Components', /^(lit|lit-element|@lit\/reactive-element)$/]];
export function frameworkOf(pkg = {}) {
  const names = Object.keys({ ...pkg.peerDependencies, ...pkg.dependencies });
  return FRAMEWORKS.find(([, re]) => names.some((n) => re.test(n)))?.[0] ?? (pkg.customElements ? 'Web Components' : null);
}

// A script that publishes a folder other than the package's own (npm publish ./dist).
function publishedFolder(pkg) {
  for (const s of Object.values(pkg.scripts ?? {})) {
    const m = /\b(?:npm|pnpm|yarn(?:\s+npm)?)\s+publish\s+(?!-)["']?([\w./@-]+)/.exec(String(s));
    if (m && !/^\.?\/?$/.test(m[1])) return m[1].replace(/^\.\//, '');
  }
  return null;
}

const covers = (entry) => /^(\.\/|\/)?(agent-files(\/(\*\*?(\/\*)?)?)?|\*\*?(\/\*)?|\.\/?)$/.test(String(entry));

export function routeOf(dir, pkg) {
  const ngFile = ['ng-package.json', 'ng-package.js'].find((f) => existsSync(join(dir, f)));
  if (ngFile === 'ng-package.js') return { kind: 'angular', refused: 'its ng-package.js is a script, which the engine never rewrites', byHand: `add "${AGENT_FILES}/**/*" to its "assets"` };
  if (ngFile || (pkg.ngPackage && typeof pkg.ngPackage === 'object')) {
    if (ngFile && !json(join(dir, ngFile))) return { kind: 'angular', refused: `its ${ngFile} is not plain JSON`, byHand: `add "${AGENT_FILES}/**/*" to its "assets"` };
    // What it builds keeps the package.json's own "files", so that list has to take the folder too.
    return { kind: 'angular', file: ngFile ?? 'package.json', ...(Array.isArray(pkg.files) ? { also: { kind: 'files', file: 'package.json', listOnly: true } } : {}) };
  }
  const folder = typeof pkg.publishConfig?.directory === 'string' ? pkg.publishConfig.directory : publishedFolder(pkg);
  if (folder) return { kind: 'built-folder', refused: `it is published from ${folder}, a folder its own build fills`, byHand: `have that build copy ${AGENT_FILES}/ into ${folder}` };
  return { kind: Array.isArray(pkg.files) ? 'files' : 'everything', file: 'package.json' };
}

// codeFiles: each component's file, said from ROOT. A package is given the folder when it holds a component.
export function agentPackages(ROOT, codeFiles = {}) {
  const out = [], all = packageFolders(ROOT), root = resolve(ROOT);
  const mine = (file) => all.map((p) => p.dir).filter((d) => resolve(root, file) === d || resolve(root, file).startsWith(d + sep)).sort((a, b) => b.length - a.length)[0];
  for (const { dir, pkg } of all) {
    if (pkg.private === true || !pkg.name) continue;
    // A library nothing else holds the components of: the repository's only package, whatever folder they are in.
    const components = Object.entries(codeFiles).filter(([, f]) => f && mine(f) === dir).map(([n]) => n).sort(byName);
    const framework = frameworkOf(pkg);
    if (!components.length) { if (framework) out.push({ dir, pkg, framework, components, refused: 'none of the components read here is in its folder' }); continue; }
    const route = routeOf(dir, pkg);
    out.push({ dir, pkg, framework, route, components, ...(route.refused ? { refused: route.refused, byHand: route.byHand } : {}) });
  }
  return out;
}

// ── The package's own settings, changed where they are ────────────────────────────────────────────────────
// Where a value of the file's top object starts and ends, so an entry is added without laying the file out again.
function rangeOf(src, key) {
  let i = src.indexOf('{') + 1, depth = 0, name = null, start = -1;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"') {
      const from = i; i++; while (src[i] !== '"') i += src[i] === '\\' ? 2 : 1;
      if (!depth && start < 0) { name = JSON.parse(src.slice(from, i + 1)); }
    } else if (c === ':' && !depth && start < 0) { start = i + 1; while (/\s/.test(src[start])) start++; i = start - 1; }
    else if (c === '{' || c === '[') depth++;
    else if ((c === ',' || c === '}') && !depth) { if (name === key && start >= 0) return [start, i]; name = null; start = -1; if (c === '}') return null; }
    else if (c === '}' || c === ']') depth--;
  }
  return null;
}
const eolOf = (src) => (src.includes('\r\n') ? '\r\n' : '\n');
// One more entry at the end of a list or a map, on a line of its own only where the others are.
function addLast(src, [from, to], entry, inner) {
  const value = src.slice(from, to).replace(/\s+$/, ''), close = from + value.length - 1, body = value.slice(1, -1);
  if (!body.trim()) return src.slice(0, from + 1) + entry + src.slice(close);
  const last = from + 1 + body.replace(/\s+$/, '').length, lines = /\n/.test(body);
  const indent = lines ? /\n([ \t]*)\S/.exec(body)[1] : '';
  return `${src.slice(0, last)},${lines ? `${eolOf(src)}${indent}` : inner}${entry}${src.slice(last)}`;
}
function addKey(src, key, value) {
  const indent = /\n([ \t]+)"/.exec(src)?.[1] ?? '  ', end = src.lastIndexOf('}'), before = src.slice(0, end).replace(/\s+$/, ''), nl = eolOf(src);
  return `${before}${before.endsWith('{') ? '' : ','}${nl}${indent}${JSON.stringify(key)}: ${value}${nl}}${src.slice(end + 1)}`;
}
const ASSET = `${AGENT_FILES}/**/*`, SUB = `./${AGENT_FILES}/*`;
export function settingsChange(route, src) {
  const before = JSON.parse(src);
  let now = src;
  if (route.kind === 'angular') {
    if (route.file === 'package.json') return { refused: 'its ng-packagr settings are inside package.json', byHand: `add "${ASSET}" to "assets" in its "ngPackage"` };
    const assets = before.assets ?? null;
    if (Array.isArray(assets) && assets.some((a) => String(a?.glob ? `${a.input ?? ''}/${a.glob}` : a).includes(AGENT_FILES))) return { text: src };
    now = Array.isArray(assets) ? addLast(src, rangeOf(src, 'assets'), JSON.stringify(ASSET), ' ') : addKey(src, 'assets', `[${JSON.stringify(ASSET)}]`);
  } else {
    if (Array.isArray(before.files) && !before.files.some(covers)) now = addLast(now, rangeOf(now, 'files'), JSON.stringify(AGENT_FILES), ' ');
    // A map of paths hides every path it does not list. One written another way (a file, or conditions alone) lists
    // none, and a tool that opens the folder by its place in node_modules needs none.
    const ex = route.listOnly ? null : before.exports;
    if (ex && typeof ex === 'object' && !Array.isArray(ex) && Object.keys(ex).some((k) => k.startsWith('.')) && !(SUB in ex) && !('./*' in ex)) now = addLast(now, rangeOf(now, 'exports'), `${JSON.stringify(SUB)}: ${JSON.stringify(SUB)}`, ' ');
  }
  JSON.parse(now);   // never a settings file that no longer reads
  return { text: now };
}

// ── What stays home ───────────────────────────────────────────────────────────────────────────────────────
const TAGGED = /(^|[\s*([])@(internal|private)\b/i;
const HIDDEN = /^[._]/;   // Figma's own mark for what a library does not publish
const wild = (p) => new RegExp(`^${String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*')}$`, 'i');
export function internalMarks({ cfg = {}, authored = {}, contracts = [], tokens = [], pages = [], comments = {} } = {}) {
  const said = [cfg.agentFiles?.internal ?? []].flat().filter((x) => typeof x === 'string' && x).map(wild);
  const listed = (n) => said.some((re) => re.test(n));
  const components = new Map(), toks = new Map(), pgs = new Map();
  const entry = (n) => Object.entries(authored.components ?? {}).find(([k]) => norm(k) === norm(n))?.[1];
  for (const c of contracts) {
    const why = listed(c.name) ? 'agentFiles.internal in ds-config.json' : entry(c.name)?.internal === true ? '"internal" in the authored contract'
      : HIDDEN.test(c.name) ? 'its name in Figma starts with "." or "_"' : TAGGED.test(c.description ?? '') ? '@internal in its description' : (comments[c.name] ?? []).some((x) => TAGGED.test(x)) ? '@internal in its code' : null;
    if (why) components.set(c.name, why);
  }
  for (const t of tokens) {
    const why = listed(t.path) ? 'agentFiles.internal in ds-config.json' : t.path.split('/').some((s) => HIDDEN.test(s)) ? 'its name in Figma starts with "." or "_"' : TAGGED.test(t.description ?? '') ? '@internal in its description' : null;
    if (why) toks.set(t.path, why);
  }
  for (const p of pages) { const why = listed(p.name) ? 'agentFiles.internal in ds-config.json' : TAGGED.test(p.purpose ?? '') ? '@internal on its page' : null; if (why) pgs.set(p.name, why); }
  return { components, tokens: toks, pages: pgs };
}

// An address of Figma, a person's email and a folder of somebody's computer are never an agent's to read.
const PRIVATE = [['a Figma link', /https?:\/\/(?:www\.)?figma\.com\/[^\s"'`)<>\]]*/gi], ['an email address', /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi], ['a folder on a computer', /(?:\/(?:Users|home)\/|\b[A-Z]:\\+Users\\+)[^\s"'`)<>\]]+/g]];

// The fields of a contract that go. Everything else stays: Figma's own half, the differences still open, the team's
// notes, decisions, questions, products, and what agents wrote wrong.
const CONTRACT_KEEPS = ['schemaVersion', 'id', 'name', 'description', 'anatomy', 'states', 'variants', 'semantics', 'codeOnly', 'propList', 'events', 'slots', 'accessibility', 'usage', 'neverTogether', 'relationships', 'whenNotToUse', 'useInstead', 'codeGuidance', 'partOf', 'tokens'];
const ENTRY_KEEPS = ['description', 'selector', 'props', 'retiredProps', 'propList', 'children', 'neverCombineWith', 'neverTogether', 'freeInputs', 'status', 'useInstead', 'whenNotToUse', 'rendered'];
const INTENT_KEEPS = ['purpose', 'whenToUse', 'whenNotToUse', 'mistakes', 'limitations', 'rules'];
export const STAYS = ["the team's notes, decisions and open questions", 'who decided and when', 'the products and the files that use each component', "Figma's links and node ids", "the differences between Figma and the code", "the repository's history"];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined && o[k] !== null && o[k] !== '').map((k) => [k, o[k]]));
const NODE_KEYS = new Set(['figmaNodeId', 'nodeId', 'defaultNodeId', 'pageId', 'commit', 'url', 'by', 'at', 'figma', 'differences', 'confidence', 'source']);
const scrub = (v) => (Array.isArray(v) ? v.map(scrub) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !NODE_KEYS.has(k)).map(([k, x]) => [k, scrub(x)])) : v);

function shipContract(c, internal) {
  const gone = (n) => internal.has(n);
  const out = scrub(pick(c, CONTRACT_KEEPS));
  out.props = (c.props ?? []).map((p) => { const { bindings, differences, ...rest } = p; const code = bindings?.code; return { ...scrub(rest), ...(code ? { code: scrub(code) } : {}) }; });
  if (c.status) out.status = pick(c.status, ['state', 'supersededBy', 'since']);
  if (c.intent) { const it = pick(c.intent, INTENT_KEEPS); if (Object.keys(it).length) out.intent = it; }
  if (c.restyle?.free?.length) out.freeInputs = c.restyle.free.map((f) => f.prop);
  if (c.parts) out.parts = c.parts.filter((p) => !gone(p.name));
  if (c.replacements) out.replacements = scrub(c.replacements);
  if (c.source?.code) out.source = { code: pick(c.source.code, ['file', 'tag', 'syntax']) };
  const rel = out.relationships;
  if (rel) for (const k of Object.keys(rel)) if (Array.isArray(rel[k])) { rel[k] = rel[k].filter((n) => !gone(n)); if (!rel[k].length) delete rel[k]; }
  if (rel && !Object.keys(rel).length) delete out.relationships;
  if (Array.isArray(out.useInstead)) out.useInstead = out.useInstead.filter((n) => !gone(n));
  return out;
}

// The stylesheets that declare the tokens, as they are written, with their comments (the team's own words) and the
// tokens that stay home taken out.
function shipTheme(css, hidden) {
  let out = String(css).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/(?!\/)[^\n]*/g, '$1');
  for (const v of hidden) out = out.replace(new RegExp(`(^|[\\s;{])${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:[^;}]*;?`, 'g'), '$1');
  return `${out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
function dropTokens(tree, gone, prefix = []) {
  const out = {};
  for (const [k, v] of Object.entries(tree ?? {})) {
    if (k.startsWith('$')) { if (!prefix.length || k !== '$extensions') out[k] = v; continue; }
    if (!v || typeof v !== 'object') { out[k] = v; continue; }
    const path = [...prefix, k];
    if ('$value' in v) {
      if (gone.has(path.join('/'))) continue;
      const own = v.$extensions?.['com.rms.design-system-engine'], keep = own ? pick(own, ['modes', 'readableOn', 'goesWith']) : {};
      const near = (l) => (Array.isArray(l) ? l.filter((n) => !gone.has(n)) : l);
      if (keep.readableOn) keep.readableOn = near(keep.readableOn);
      if (keep.goesWith) keep.goesWith = near(keep.goesWith);
      const { $extensions, ...rest } = v;
      out[k] = { ...rest, ...(Object.keys(keep).length ? { $extensions: { 'com.rms.design-system-engine': keep } } : {}) };
    } else { const sub = dropTokens(v, gone, path); if (Object.keys(sub).some((x) => !x.startsWith('$'))) out[k] = sub; }
  }
  return out;
}

const cell = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[\\|]/g, '\\$&').trim();
// The token reference: each token by the name the code writes, its value in each mode and what it is for.
function tokensPage(title, tokens, css, varOf) {
  const lines = [`# ${title}: tokens`, '', 'Write the variable, never its value. A colour, a size, a font or a shadow that is not here is not in this release.', ''];
  if (tokens.length) {
    lines.push('| Write | Token | Value | For |', '| --- | --- | --- | --- |');
    for (const t of tokens) {
      const v = varOf(t.path), modes = t.modes ? Object.entries(t.modes).map(([m, x]) => `${m}: ${x}`).join(' · ') : t.value;
      lines.push(`| ${v ? `\`var(${v})\`` : ''} | ${cell(t.path)} | ${cell(modes)} | ${cell(t.description)} |`);
    }
  } else {
    lines.push('| Write | Value |', '| --- | --- |');
    const seen = new Map();
    for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) seen.set(m[1], [...(seen.get(m[1]) ?? []), m[2]]);
    for (const [v, values] of seen) lines.push(`| \`var(${v})\` | ${cell([...new Set(values.map((x) => x.trim()))].join(' · '))} |`);
  }
  return `${lines.join('\n')}\n`;
}

// The rules, as an agent follows them: the same ones the edit check holds (checks.json), in words.
function rulesPage(title, name, checks, primitives) {
  const lines = [`# ${title}: rules`, '', `They hold for \`${name}\` as this folder's release has it.`, '',
    `- Import its components from \`${name}\`, never from a file inside it.`,
    '- Use a component of this system wherever one covers the need. Build nothing by hand that one already does.',
    '- Give a component only the props and the values its contract lists, written as they are there.',
    '- Write a token for every colour, size, font, shadow and time (`tokens.md`), never a value of your own.',
    '- When nothing here fits, say so and ask the person. Never invent a component, a prop, a value or a token.'];
  const own = [];
  for (const [n, e] of Object.entries(checks.components ?? {})) {
    if (e.neverCombineWith?.length) own.push(`- Never put ${e.neverCombineWith.join(', ')} inside ${n}.`);
    if (e.onlyInside?.length) own.push(`- Put ${n} only inside ${e.onlyInside.join(' or ')}.`);
  }
  for (const r of useForRules(checks)) own.push(`- Use ${r.component} for ${r.purpose}${r.on ? ` on ${r.on} pages` : ''}${r.instead.length ? `, never ${r.instead.join(' or ')}` : ''}.`);
  for (const g of checks.guards ?? []) {
    const props = Object.entries(g.props ?? {}).map(([k, v]) => `${k}="${v}"`).join(' and ');
    const words = g.rule ?? g.say ?? (g.kind === 'props' ? `Never write ${g.component} with ${props}` : g.kind === 'requires' ? `${g.component} always has ${g.prop ? `\`${g.prop}\`` : `its ${g.slot} slot`}` : g.kind === 'max' ? `At most ${g.max} ${g.component}${props ? ` with ${props}` : ''} on one screen` : g.kind === 'pairing' ? `Never put ${g.child} inside ${g.parent}` : g.kind === 'import' ? `Never import from ${g.from}${g.to ? `: use ${g.to}` : ''}` : `Never write ${g.value}${g.component ? ` on ${g.component}` : ''}${g.use ? `: use ${g.use}` : ''}`);
    own.push(`- ${String(words).replace(/\s+/g, ' ').replace(/\.?\s*$/, '.')}`);
  }
  if (own.length) lines.push('', "## The team's own", '', ...new Set(own));
  if (primitives.length) lines.push('', '## Primitives', '', 'Write the component, never a plain element styled like it:', '', ...primitives);
  return `${lines.join('\n')}\n`;
}

const hash = (t) => createHash('sha256').update(t).digest('hex').slice(0, 16);
const safeName = (n) => `${String(n).replace(/[\\/:*?"<>|\s]+/g, '-')}.contract.json`;

// One package's folder, from what the engine built for the whole system. components: the ones this package holds.
// → { files: { name: text }, left: { components, tokens, pages, private, mentions }, components, tokens }
export function folderOf({ cfg = {}, pkg = {}, framework = null, components = [], contracts = [], catalog = {}, tokens = {}, theme = '', authored = {}, formats = [], pages = [], marks }) {
  const mine = new Set(components.filter((n) => !marks.components.has(n)));
  const title = cfg.name ?? cfg.title ?? pkg.name, spec = resolveNamingSpec(cfg);
  const varOf = (p) => { try { return tokenToVar(p, spec); } catch { return null; } };
  const files = {}, tree = dropTokens(tokens, marks.tokens), flat = flattenTokens(tree);
  const descriptions = new Map(); (function walk(o, path) { for (const [k, v] of Object.entries(o)) if (!k.startsWith('$') && v && typeof v === 'object') { if ('$value' in v) descriptions.set([...path, k].join('/'), v.$description ?? ''); else walk(v, [...path, k]); } })(tree, []);
  for (const t of flat) t.description = descriptions.get(t.path);
  const hiddenVars = [...marks.tokens.keys()].map(varOf).filter((v) => v && !flat.some((t) => varOf(t.path) === v));
  const css = shipTheme(theme, hiddenVars);
  const built = contracts.filter((c) => mine.has(c.name)).sort((a, b) => byName(a.name, b.name)).map((c) => ({ name: c.name, contract: shipContract(c, marks.components) }));
  for (const b of built) files[safeName(b.name)] = pretty(b.contract);

  const known = (l) => (l ?? []).filter((n) => !marks.components.has(n));
  const entries = Object.fromEntries(Object.entries(catalog.components ?? {}).filter(([n]) => mine.has(n)).sort(([a], [b]) => byName(a, b)).map(([n, e]) => {
    const out = scrub(pick(e, ENTRY_KEEPS));
    for (const k of ['children', 'neverCombineWith', 'useInstead']) if (Array.isArray(out[k])) { out[k] = known(out[k]); if (!out[k].length) delete out[k]; }
    return [n, out];
  }));
  files['catalog.json'] = pretty({ $description: `The components of ${pkg.name} as this release has them, for an agent and for the checks a product runs.`, rules: catalog.rules ?? [], components: entries });

  if (flat.length) files['tokens.json'] = pretty({ ...tree, $description: `The tokens of ${pkg.name} as this release has them (W3C design tokens format).` });
  files[THEME] = css;
  files['tokens.md'] = tokensPage(title, flat, css, varOf);

  // What the checks of a product read beside the catalog: each component's props as its code takes them, and the rules.
  const api = Object.fromEntries(Object.entries(entries).map(([n, e]) => [n, { props: Object.fromEntries(Object.entries(e.props ?? {}).filter(([, p]) => p.codeName).map(([, p]) => [p.codeName, { type: p.type, ...(p.codeValues ?? p.values ? { options: p.codeValues ?? p.values } : {}) }])) }]));
  const held = (n) => mine.has(Object.keys(entries).find((x) => norm(x) === norm(n)) ?? n);
  const rules = Object.fromEntries(Object.entries(authored.components ?? {}).filter(([n]) => held(n)).map(([n, e]) => {
    const one = pick(e, ['neverCombineWith', 'onlyInside', 'useFor']);
    for (const k of ['neverCombineWith', 'onlyInside']) if (one[k]) { one[k] = known(one[k]); if (!one[k].length) delete one[k]; }
    return [n, one];
  }).filter(([, e]) => Object.keys(e).length));
  // A rule goes with its words and its place. Where it came from (whose correction, which decision) stays.
  const guards = guardsOf(authored).filter((g) => [g.component, g.parent].filter(Boolean).every(held) && !marks.components.has(g.child)).map((g) => pick(g, ['kind', 'component', 'props', 'value', 'use', 'prop', 'slot', 'max', 'parent', 'child', 'from', 'to', 'rule', 'say', 'holds']));
  const config = { ...pick(cfg, ['primitives', 'tailwind']), ...(cfg.figma?.namingConvention ? { figma: { namingConvention: cfg.figma.namingConvention } } : {}), ...(cfg.componentSelectors ? { componentSelectors: Object.fromEntries(Object.entries(cfg.componentSelectors).filter(([n]) => mine.has(n))) } : {}), ...(cfg.imports?.replaced ? { imports: { replaced: cfg.imports.replaced } } : {}) };
  const checks = { $description: 'What the checks run in a product read beside the catalog. Made by rms-design-system-engine: never edit it.', config, api, components: rules, guards, ...(formats.length ? { formats } : {}) };
  files[CHECKS] = pretty(checks);
  files['rules.md'] = rulesPage(title, pkg.name, checks, primitiveGuideLines(cfg));

  const release = { package: pkg.name, version: pkg.version ?? null };
  files['llms.txt'] = `${buildLlms(built.map(({ name, contract }) => ({ name, contract: { ...contract, props: (contract.props ?? []).map((p) => ({ ...p, bindings: { code: p.code ?? null } })) } })), tree, flat.length, { ...catalog, components: entries }, { release, fileOf: safeName, primitives: primitiveGuideLines(cfg), intentLayer: pages.length ? { source: 'the team', pages: pages.filter((p) => !marks.pages.has(p.name)) } : null, codeTokens: flat.length ? 0 : new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])).size }).trimEnd()}\n`;

  const found = new Map();
  for (const [f, t] of Object.entries(files)) files[f] = PRIVATE.reduce((s, [what, re]) => s.replace(re, () => { found.set(what, (found.get(what) ?? new Set()).add(f)); return '(left out)'; }), t);
  // A name that stays home and is still written in somebody's words is for a person to read before it goes.
  const mentions = [];
  for (const n of [...marks.components.keys(), ...marks.tokens.keys()]) if (norm(n).length > 3) {
    const re = new RegExp(`(^|[^\\w-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
    const at = Object.keys(files).filter((f) => re.test(files[f]));
    if (at.length) mentions.push({ name: n, files: at });
  }
  const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => byName(a, b)));
  sorted[MANIFEST] = pretty({ format: FORMAT, system: title, package: pkg.name, version: pkg.version ?? null, ...(framework ? { framework } : {}), components: built.length, tokens: flat.length || new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])).size, files: Object.fromEntries(Object.entries(sorted).map(([f, t]) => [f, hash(t)])) });
  return { files: sorted, left: { components: [...marks.components].filter(([n]) => components.includes(n)), tokens: [...marks.tokens], pages: [...marks.pages], private: [...found].map(([what, at]) => ({ what, files: [...at] })), mentions }, components: built.length };
}

// ── Which files changed between two versions ──────────────────────────────────────────────────────────────
export function changedBetween(before = {}, after = {}) {
  const names = (o) => Object.keys(o ?? {}).sort(byName);
  return { added: names(after).filter((f) => !(f in before)), removed: names(before).filter((f) => !(f in after)), changed: names(after).filter((f) => f in before && before[f] !== after[f]) };
}
const SAID = { 'llms.txt': 'the index (llms.txt)', 'tokens.md': 'the token reference (tokens.md)', 'rules.md': 'the rules (rules.md)' };
// The machine's own copies of the same facts are not said beside them.
const QUIET = new Set(['tokens.json', THEME, 'catalog.json', CHECKS]);
export function changedLine(c) {
  const word = (f) => SAID[f] ?? (/\.contract\.json$/.test(f) ? `${f.replace(/\.contract\.json$/, '')}'s contract` : f);
  const part = (l, verb) => { const x = l.filter((f) => !QUIET.has(f)); return x.length ? `${verb} ${few(x.map(word))}` : null; };
  const said = [part(c.changed, 'changed:'), part(c.added, 'new:'), part(c.removed, 'gone:')].filter(Boolean);
  return said.length ? said.join(' · ') : c.changed.length + c.added.length + c.removed.length ? 'changed: only what the checks read' : 'nothing changed';
}

// The record of every version's files, in the releases' own file, apart from its breaking changes: a version that broke
// nothing is never one a product is late for.
export const recordedFiles = (ROOT, name = null) => { const l = json(join(ROOT, RELEASES_FILE))?.agentFiles; return (Array.isArray(l) ? l : []).filter((r) => r && r.version && r.files && (!name || r.package === name)); };
function recordWith(src, entries) {
  const doc = src ? JSON.parse(src) : { version: 1, $description: "The system's releases: what broke in each and the day by which the products move, and which of the files its agents read each one carries. Written by rms-design-system-engine; commit it.", releases: [] };
  const rest = (doc.agentFiles ?? []).filter((r) => !entries.some((e) => e.package === r.package && e.version === r.version));
  return `${JSON.stringify({ ...doc, agentFiles: [...rest, ...entries].sort((a, b) => byName(a.package, b.package) || compareVersions(a.version, b.version) || byName(a.version, b.version)) }, null, 1)}\n`;
}

// ── The proposal ──────────────────────────────────────────────────────────────────────────────────────────
const removedPatch = (file, t) => { const l = t.replace(/\n$/, '').split('\n'); return `diff --git a/${file} b/${file}\ndeleted file mode 100644\n--- a/${file}\n+++ /dev/null\n@@ -1,${l.length} +0,0 @@\n${l.map((x) => `-${x}`).join('\n')}\n${t.endsWith('\n') ? '' : '\\ No newline at end of file\n'}`; };

// What the engine reads of the whole system, built in a folder of its own, so nothing in the project moves.
export async function systemFacts(ROOT, cfg = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'rms-agent-files-'));
  try {
    const authoredAt = resolve(ROOT, cfg.contracts?.authored ?? 'contract.authored.json'), authoredCopy = join(tmp, 'authored.json'), out = join(tmp, 'contracts');
    if (existsSync(authoredAt)) copyFileSync(authoredAt, authoredCopy);
    const { builtConfig } = await import('./figma-branch.mjs'), { generateContracts } = await import('./contract-gen.mjs');
    const own = builtConfig(cfg);
    const r = await generateContracts(ROOT, { ...own, contracts: { ...own.contracts, out, authored: authoredCopy, layout: 'name', publish: false } }, { force: true });
    const contracts = readdirSync(out, { recursive: true }).map(String).filter((f) => f.endsWith('.contract.json')).map((f) => json(join(out, f))).filter((c) => c?.name);
    const comments = {};
    const { ownComments } = await import('./component-source.mjs');
    for (const c of contracts) { const f = c.source?.code?.file, t = f && text(resolve(ROOT, f)); if (t) try { comments[c.name] = ownComments(f, t, [c.name, c.source.code.tag]); } catch { /* none read */ } }
    let pages = []; try { const il = await import('./intent-layer.mjs'); pages = il.layerPages(await il.readIntentLayer(ROOT, cfg)) ?? []; } catch { /* no intent layer */ }
    const vars = json(resolve(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')) ?? {};
    const theme = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().map((f) => text(resolve(ROOT, f)) ?? '').join('\n');
    return { contracts, invalid: r.invalid ?? [], catalog: json(join(out, 'catalog.json')) ?? {}, tokens: json(join(out, 'tokens.json')) ?? {}, theme, authored: json(authoredAt) ?? {}, formats: formatCollections(vars), pages, comments };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

export async function agentFilesPatch(ROOT, cfg = {}, { facts = null } = {}) {
  const f = facts ?? await systemFacts(ROOT, cfg);
  const flat = [];
  (function walk(o, path) { for (const [k, v] of Object.entries(o ?? {})) if (!k.startsWith('$') && v && typeof v === 'object') { if ('$value' in v) flat.push({ path: [...path, k].join('/'), description: v.$description }); else walk(v, [...path, k]); } })(f.tokens, []);
  const marks = internalMarks({ cfg, authored: f.authored, contracts: f.contracts, tokens: flat, pages: f.pages, comments: f.comments });
  const found = agentPackages(ROOT, Object.fromEntries(f.contracts.map((c) => [c.name, c.source?.code?.file ?? null])));
  const packages = [], records = [], parts = [];
  for (const p of found) {
    const rel = slashed(relative(resolve(ROOT), p.dir)), at = (x) => (rel ? `${rel}/${x}` : x), base = { name: p.pkg.name, version: p.pkg.version ?? null, dir: rel || '.', abs: p.dir, framework: p.framework, route: p.route ?? null };
    if (p.refused && !p.byHand) { packages.push({ ...base, refused: p.refused }); continue; }
    const made = folderOf({ cfg, pkg: p.pkg, framework: p.framework, components: p.components, contracts: f.contracts, catalog: f.catalog, tokens: f.tokens, theme: f.theme, authored: f.authored, formats: f.formats, pages: f.pages, marks });
    let refused = p.refused ?? null, byHand = p.byHand ?? null, settings = [];
    for (const route of refused ? [] : [p.route, p.route.also].filter(Boolean)) {
      const src = text(join(p.dir, route.file)), next = settingsChange(route, src);
      if (next.refused) { ({ refused, byHand } = next); settings = []; break; }
      if (next.text !== src) settings.push({ file: route.file, diff: unifiedDiff(at(route.file), src, next.text), text: next.text });
    }
    const here = join(p.dir, AGENT_FILES), old = Object.fromEntries((existsSync(here) ? readdirSync(here) : []).map((n) => [n, text(join(here, n))]).filter(([, t]) => t !== null));
    const diffs = [...settings.map((x) => x.diff), ...Object.entries(made.files).map(([n, t]) => unifiedDiff(at(`${AGENT_FILES}/${n}`), old[n] ?? null, t)), ...Object.keys(old).filter((n) => !(n in made.files)).map((n) => removedPatch(at(`${AGENT_FILES}/${n}`), old[n]))].filter(Boolean);
    const manifest = JSON.parse(made.files[MANIFEST]);
    const before = base.version ? recordedFiles(ROOT, base.name).filter((r) => compareVersions(r.version, base.version) < 0).at(-1) ?? null : null;
    if (base.version) records.push({ package: base.name, version: base.version, files: manifest.files });
    packages.push({ ...base, ...(refused ? { refused, byHand } : {}), files: made.files, left: made.left, components: made.components, tokens: manifest.tokens, settings, changes: diffs.length, since: before ? { version: before.version, ...changedBetween(before.files, manifest.files) } : null });
    parts.push(...diffs);
  }
  if (records.length) { const src = text(join(ROOT, RELEASES_FILE)), next = recordWith(src, records); const d = unifiedDiff(RELEASES_FILE, src, next); if (d) parts.push(d); }
  return { packages, diff: parts.join(''), marks };
}

// The folder as npm packs it, in a scratch copy of the package's own settings: a list with an exception in it, or an
// ignore file, can leave some of it out, and that is found here rather than in a product.
export function provePacked(p, { list = packList } = {}) {
  if (!p.files || p.refused) return { tried: false, missing: [] };
  const dir = mkdtempSync(join(tmpdir(), 'rms-agent-pack-'));
  try {
    // ng-packagr writes the ignore file of the folder it builds: this package's own are not in it.
    for (const f of p.route.kind === 'angular' ? [] : ['.npmignore', '.gitignore']) if (existsSync(join(p.abs, f))) copyFileSync(join(p.abs, f), join(dir, f));
    writeFileSync(join(dir, 'package.json'), p.settings.find((x) => x.file === 'package.json')?.text ?? readFileSync(join(p.abs, 'package.json'), 'utf8'));
    mkdirSync(join(dir, AGENT_FILES));
    for (const [n, t] of Object.entries(p.files)) writeFileSync(join(dir, AGENT_FILES, n), t);
    const packed = list(dir);
    if (!packed) return { tried: false, missing: [] };
    return { tried: true, missing: Object.keys(p.files).filter((n) => !packed.includes(`${AGENT_FILES}/${n}`)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// Whether git would leave the folder out of the commit the patch is for.
export const gitIgnores = (p) => spawnSync('git', ['check-ignore', '-q', `${AGENT_FILES}/${MANIFEST}`], { cwd: p.abs }).status === 0;

// ── The block in a product's own instruction file ─────────────────────────────────────────────────────────
export const BLOCK_START = '<!-- design-system-release:start -->', BLOCK_END = '<!-- design-system-release:end -->';
// It names the work that calls for each file: told only that the files exist, an agent mostly never opens them.
export function productBlock(releases = []) {
  const at = (r) => `node_modules/${r.package}/${AGENT_FILES}`;
  return [BLOCK_START, '## Design system', '',
    `This product is built with ${releases.map((r) => `\`${r.package}\``).join(' and ')}. What it can use is what the installed release has, and that release carries its own files. Open them from ${releases.map((r) => `\`${at(r)}/\``).join(' and ')} at each of these moments:`, '',
    '- **Building or changing a screen**: read `llms.txt` first, for the components there are and when to use each.',
    "- **Choosing a component, or a prop or a value for one**: read that component's `<name>.contract.json`.",
    '- **Writing a colour, a size, a font, a shadow or a duration**: read `tokens.md`, and write the variable it names.',
    '- **Before saying the work is done**: read `rules.md`, and hold what you wrote to it.', '',
    "Never take a name from memory, from the design system's repository or from its website: they show another version. When the folder is missing, say so and ask, never guess.",
    BLOCK_END].join('\n');
}

// The product's instruction files with the block in them. A product with none gets AGENTS.md, which Codex and Cursor
// read, and a CLAUDE.md that only points at it, for Claude Code. A file that only points at another is left as it is.
// → { files, diff }
export function blockPatch(dir, releases = []) {
  const block = productBlock(releases), out = [], files = [];
  const real = ['AGENTS.md', 'CLAUDE.md', '.cursorrules', '.github/copilot-instructions.md', '.windsurfrules'].some((f) => existsSync(join(dir, f)));
  const targets = ruleTargets(dir).filter((f) => existsSync(join(dir, f)) || !/\.mdc$/.test(f));
  const points = (f) => f === 'CLAUDE.md' && /^\s*@(\.\/)?AGENTS\.md\s*$/m.test(text(join(dir, f)) ?? '');
  const list = [...new Set([...targets.filter((f) => !points(f)), ...(targets.some((f) => !points(f)) ? [] : ['AGENTS.md'])])];
  for (const f of list) {
    const was = text(join(dir, f)), nl = was ? eolOf(was) : '\n', b = block.split('\n').join(nl);
    const a = was?.indexOf(BLOCK_START) ?? -1, z = was?.indexOf(BLOCK_END) ?? -1;
    const now = a >= 0 && z > a ? was.slice(0, a) + b + was.slice(z + BLOCK_END.length) : was ? `${was}${was.endsWith('\n') ? '' : nl}${nl}${b}${nl}` : `${b}\n`;
    const d = unifiedDiff(f, was, now);
    if (d) { out.push(d); files.push(f); }
  }
  if (!real && list.includes('AGENTS.md') && !existsSync(join(dir, 'CLAUDE.md'))) { out.push(unifiedDiff('CLAUDE.md', null, '@AGENTS.md\n')); files.push('CLAUDE.md'); }
  return { files, diff: out.join('') };
}

// ── What a run says ───────────────────────────────────────────────────────────────────────────────────────
export function packageSays(p, { proof = null, ignored = false, all = false } = {}) {
  const head = `${p.name}${p.version ? ` ${p.version}` : ''}${p.framework ? ` (${p.framework})` : ''}`;
  if (!p.files) return [`⏭  ${head}: nothing proposed, ${p.refused}.`];
  const names = Object.keys(p.files), contracts = names.filter((n) => n.endsWith('.contract.json')), others = names.filter((n) => !n.endsWith('.contract.json'));
  const out = [`${p.refused ? '⚠️ ' : '📦'} ${head}: ${plural(names.length, 'file')} in ${p.dir === '.' ? '' : `${p.dir}/`}${AGENT_FILES}/`,
    `   would ship: ${others.join(', ')} and ${plural(contracts.length, 'contract')}: ${all ? contracts.map((n) => n.replace('.contract.json', '')).join(', ') : few(contracts.map((n) => n.replace('.contract.json', '')), 20)}`];
  const l = p.left;
  for (const [what, list] of [['component', l.components], ['token', l.tokens], ['page', l.pages]]) if (list.length) out.push(`   left out, marked internal: ${plural(list.length, what)}: ${few(list.map(([n, why]) => `${n} (${why})`), all ? Infinity : 8)}`);
  for (const x of l.private) out.push(`   left out of the words: ${x.what}, in ${few(x.files)}`);
  for (const m of l.mentions) out.push(`   ⚠️  ${m.name} stays home, and somebody's words still name it in ${few(m.files)}: read them before this goes out`);
  if (p.refused) out.push(`   The set-up does not allow it by itself: ${p.refused}. The patch holds the folder only. By hand: ${p.byHand}.`);
  else if (p.route.kind === 'angular') {
    const assets = p.settings.find((x) => x.file === p.route.file), list = p.settings.find((x) => x.file !== p.route.file);
    out.push(assets ? `   ${assets.file}: the folder is added to "assets", so ng-packagr copies it into what it builds` : '   its ng-packagr settings already take the folder');
    if (list) out.push('   package.json: the folder is added to "files", which the built package keeps');
  } else if (p.settings.length) out.push('   package.json: the folder is added to what the package publishes');
  else out.push(`   package.json: nothing to change, ${p.route.kind === 'files' ? 'its "files" already take the folder' : 'it has no "files", so every folder is published'}`);
  if (proof?.missing?.length) out.push(`   ❌ npm would still leave out ${few(proof.missing)}: an ignore file or an exception in "files" names them`);
  else if (proof?.tried) out.push('   npm packs every one of them (tried in a scratch copy)');
  if (ignored) out.push(`   ⚠️  git ignores ${AGENT_FILES}/ here: take it out of .gitignore, or the folder is never committed`);
  if (p.since) out.push(`   since ${p.since.version}: ${changedLine(p.since)}`);
  return out;
}
export const handbackFile = (name) => `agent-files${name ? `-${basename(String(name)).replace(/[^\w.-]+/g, '-')}` : ''}.diff`;
