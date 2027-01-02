// vue-harness.mjs - the design system's own Vue components, rendered with the project's own build tools in a real
// browser: each single-file component in each of its variants on one page, so the accessibility check tries what a
// person would (a click, a key, a name read out) on the code that ships, and the control center draws what it renders.
//
// The project's own build does the work, once its packages are installed, whichever it is: Vite (its config, plugins,
// aliases, the SCSS its components share), Nuxt (its whole app: its modules, auto-imports and components, the page
// replaced by the components), Vue CLI (its webpack config as vue.config.js shapes it) or webpack with vue-loader (its
// webpack.config). A project with no Vite config but Vite and @vitejs/plugin-vue installed gets that plugin, as a new
// Vue project has it. What it lacks is said, never worked around with a build of the engine's.
// The variants are Figma's when it has the component, else the code's own props (component-harness.mjs variantsFromCode).
import { inCode } from './markup-blocks.mjs';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve, sep, basename } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { OUT_DIR } from './names.mjs';
import { findIconFolder, svgFiles } from './icon-folder.mjs';
import { bestExample } from './figma-examples.mjs';
import { isTailwindEntry, tailwindForPage } from './tailwind-page.mjs';
import { slashed } from './shown-path.mjs';
import { aliasReader, leadingTo, resolveImport } from './path-aliases.mjs';
import { SLOT_NODES, DRAWN_WHOLE, LOADED, PLACED_HERE, NOTHING_SAID, STUCK, IN_VIEW, QUIET, AT_THE_TOP, OPEN_POPOVERS, POPOVERS_TOGETHER, renderedInGroups } from './component-harness.mjs';
import { SIZES } from './prop-vocabulary.mjs';
import { storiesUsing, storyOf, storyPlugin } from './react-stories.mjs';
import { isTestFile, isTestFolder, isStoryFile } from './test-files.mjs';
import { buildSaid } from './build-said.mjs';
import { productPlugin } from './product-modules.mjs';

// A value written into the page's own script, its signs written so that none ends the script.
const inPage = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// A package of the project, as an ES module it exports for import (its "exports" import entry, else "module" or "main").
// Exported for react-harness.mjs, which asks the same question of the same project: nothing here changed with it.
export function projectModule(ROOT, name) {
  // Its folder in the node_modules the project resolves from (a package need not export its package.json).
  const dirs = createRequire(join(ROOT, 'package.json')).resolve.paths(name) ?? [];
  const pkgFile = dirs.map((d) => join(d, name, 'package.json')).find((f) => existsSync(f));
  if (!pkgFile) return null;
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  const pick = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? pick(x.import ?? x.default ?? x.node) : null);
  const entry = pick(pkg.exports?.['.'] ?? pkg.exports) ?? pkg.module ?? pkg.main ?? 'index.js';
  return pathToFileURL(join(dirname(pkgFile), entry)).href;
}

// The project's Vite and what it renders Vue with: { vite, plugins, config } or { why }.
async function projectVite(ROOT, config) {
  const viteUrl = projectModule(ROOT, 'vite');
  if (!viteUrl) return { why: 'the project has no Vite to build its Vue components with (its own build tools are used, never the engine\'s)' };
  let plugins = [];
  if (!config) {
    const vueUrl = projectModule(ROOT, '@vitejs/plugin-vue');
    if (!vueUrl) return { why: 'the project has no Vite config and no @vitejs/plugin-vue to read its .vue files with' };
    plugins = [(await import(vueUrl)).default()];
  }
  return { kind: 'vite', label: 'Vite', vite: await import(viteUrl), plugins, config };
}

// The project's own build for its Vue components, from its config files and its package.json, in this order: Nuxt
// (nuxt.config), Vite (vite.config), Vue CLI (vue.config.js, or @vue/cli-service), webpack (webpack.config), else Vite
// with @vitejs/plugin-vue installed. → { kind, label, … } or { why }.
export async function projectBuild(ROOT) {
  if (!projectModule(ROOT, 'vue')) return { why: existsSync(join(ROOT, 'package.json')) && !existsSync(join(ROOT, 'node_modules')) ? 'the project\'s packages are not installed (no node_modules): install them (npm install, or the project\'s package manager), then run again' : 'the project has no vue package installed' };
  let deps = {};
  try { const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); deps = { ...pkg.dependencies, ...pkg.devDependencies }; } catch { /* no package.json */ }
  const configOf = (base) => ['.ts', '.mts', '.js', '.mjs', '.cjs'].map((e) => base + e).find((f) => existsSync(join(ROOT, f))) ?? null;
  const req = createRequire(join(ROOT, 'package.json'));
  const where = (spec) => { try { return req.resolve(spec); } catch { return null; } };
  const nuxt = configOf('nuxt.config');
  if (nuxt || deps.nuxt) {
    const kit = where('nuxt/kit');
    return kit ? { kind: 'nuxt', label: 'Nuxt', kit: pathToFileURL(kit).href } : { why: `the project is a Nuxt app${nuxt ? ` (${nuxt})` : ''} with no nuxt package installed to build it with` };
  }
  const vite = configOf('vite.config');
  if (vite) return projectVite(ROOT, vite);
  if (configOf('vue.config') || deps['@vue/cli-service']) {
    const cli = where('@vue/cli-service/package.json');
    return cli ? { kind: 'webpack', label: 'Vue CLI', cli: dirname(cli) } : { why: 'the project is a Vue CLI app with no @vue/cli-service installed to build it with' };
  }
  const webpack = configOf('webpack.config');
  if (webpack) return where('webpack') ? { kind: 'webpack', label: 'webpack', config: webpack } : { why: `the project has a ${webpack} but no webpack installed to build it with` };
  if (projectModule(ROOT, 'vite')) return projectVite(ROOT, null);
  return { why: 'the project has no build tool to render its Vue components with (Vite, Nuxt, Vue CLI or webpack: its own are used, never the engine\'s)' };
}

// The base stylesheet a token package ships beside its themes, where it gives the tokens another value for what a person
// asked their system for (@media (prefers-reduced-motion: reduce) { * { --acme-motion: 0.01ms } }): every page the system
// is used on loads it, and without it a component is read as never answering that request. Only one that sets a token
// the themes hold, in the package they are in. → ['/packages/tokens/core/css/base.css']
export function preferenceStyles(ROOT, themes = []) {
  const held = new Set(), homes = new Set(), out = [];
  for (const f of themes) {
    const at = join(ROOT, String(f).replace(/^\//, ''));
    let text; try { text = readFileSync(at, 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/(--[\w-]+)\s*:/g)) held.add(m[1]);
    for (let d = dirname(at); d.startsWith(join(ROOT, '.')) && d !== ROOT.replace(/[\\/]+$/, ''); d = dirname(d)) if (existsSync(join(d, 'package.json'))) { homes.add(d); break; }
  }
  const seen = new Set(themes.map((f) => join(ROOT, String(f).replace(/^\//, ''))));
  const walk = (d, deep) => {
    let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (deep < 5 && e.name !== 'node_modules' && !e.name.startsWith('.')) walk(p, deep + 1); continue; }
      if (!e.name.endsWith('.css') || seen.has(p)) continue;
      const text = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of text.matchAll(/@media[^{]*\(\s*prefers-[^{]*\{((?:[^{}]*\{[^{}]*\})*)/g)) if ([...m[1].matchAll(/(--[\w-]+)\s*:/g)].some((x) => held.has(x[1]))) { out.push('/' + relative(ROOT, p).split('\\').join('/')); break; }
    }
  };
  for (const d of homes) walk(d, 0);
  return out;
}

// The global stylesheets the project's own entry loads (src/main.ts importing './styles/main.scss'), and its token CSS.
export function globalStyles(ROOT, cfg = {}) {
  const out = new Set([cfg.paths?.themeCSS].flat().filter((f) => f && !/^https?:/.test(f)).map((f) => '/' + String(f).replace(/^\.?\//, '')));
  for (const entry of ['src/main.ts', 'src/main.js', 'src/main.mts', 'main.ts', 'main.js']) {
    let text; try { text = readFileSync(join(ROOT, entry), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/^\s*import\s+['"]([^'"]+\.(?:css|scss|sass|less))['"]/gm)) {
      const spec = m[1];
      if (spec.startsWith('.')) out.add('/' + relative(ROOT, join(ROOT, dirname(entry), spec)).split('\\').join('/'));
      else out.add(spec);   // a package's stylesheet, or an alias the project's Vite resolves
    }
    break;
  }
  // What the library's own entry sets up for every component as it loads (import './feature-flags'), as a product that
  // imports it has: a file that gives nothing and defines no component.
  for (const entry of ['src/index.ts', 'src/index.tsx', 'src/index.js', 'src/index.mjs']) {
    let text; try { text = readFileSync(join(ROOT, entry), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/^\s*import\s+['"](\.[^'"]+)['"]/gm)) {
      if (/\.(css|scss|sass|less)$/.test(m[1])) continue;
      const at = join(ROOT, dirname(entry), m[1]), file = [at, ...['.ts', '.tsx', '.js', '.mjs'].map((e) => at + e)].find((f) => { try { return statSync(f).isFile(); } catch { return false; } });
      const code = file ? readFileSync(file, 'utf8') : '';
      if (file && !/^\s*export\b|customElement|\bextends\b/im.test(code)) out.add('/' + relative(ROOT, file).split('\\').join('/'));
    }
    break;
  }
  for (const f of preferenceStyles(ROOT, [...out])) out.add(f);
  return [...out];
}

// What the project's app gives its components that a component may need to render at all: a Pinia store and a router,
// each when the project's package.json lists it and it is installed (its own copy, never the engine's).
// → { pinia, router } (booleans).
export function appPlugins(ROOT) {
  let deps = {};
  try { const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }; } catch { /* no package.json */ }
  const has = (name) => Boolean(deps[name]) && Boolean(projectModule(ROOT, name));
  return { pinia: has('pinia'), router: has('vue-router'), setup: appSetup(ROOT) };
}

// The packages the project's own code imports (every script under src/ but its tests and its Figma Code Connect files),
// as it imports them ('prismjs', 'prismjs/plugins/line-numbers/prism-line-numbers.js'): only those the project has
// installed, never a stylesheet, never Vue's own (the list above has them). A tool the project only runs from its
// scripts (a CLI in its dependencies) is never bundled into the page.
export function runtimeDeps(ROOT) {
  const out = new Set();
  const walk = (d) => {
    let names; try { names = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.name.startsWith('.') || /^(node_modules|figma)$/.test(e.name) || isTestFolder(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      // A React component's own file too (.jsx, .tsx): a library only a component imports (Radix, found on a
      // shadcn/ui system) is otherwise found late, bundled apart, and reaches for a second copy of React.
      if (!/\.(vue|m?js|ts|jsx|tsx)$/.test(e.name) || /\.figma\.\w+$/.test(e.name) || isTestFile(p) || isStoryFile(p)) continue;
      let src; try { src = readFileSync(p, 'utf8'); } catch { continue; }
      for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]((?:@[\w.-]+\/)?[\w-][^'"]*)['"]/g)) out.add(m[1]);
    }
  };
  walk(join(ROOT, 'src'));
  return [...out].filter((spec) => {
    if (/\.(css|scss|sass|less|json|svg|png|jpe?g|gif|webp)(\?.*)?$/i.test(spec)) return false;
    const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    return !/^(vue|pinia|vue-router)$/.test(name) && !!projectModule(ROOT, name);
  }).sort();
}

// A literal from its first bracket to its match, strings and comments skipped. Shared with React's page samples
// (react-app-context.mjs): one reading of a literal for both.
export function literalAt(src, i) {
  const open = src[i], close = open === '[' ? ']' : '}'; let depth = 0, q = null;
  for (let k = i; k < src.length; k++) {
    const ch = src[k];
    if (q) { if (ch === '\\') { k++; continue; } if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { q = ch; continue; }
    if (ch === '/' && src[k + 1] === '/') { k = src.indexOf('\n', k); if (k < 0) return null; continue; }
    if (ch === open) depth++; else if (ch === close && --depth === 0) return src.slice(i, k + 1);
  }
  return null;
}
// Only plain data: no call, no arrow, no template expression, no name it would have to look up. → the value, or undefined.
export function plainValue(lit) {
  if (/=>|\bfunction\b|\$\{|\bnew\s|\bimport\b|\brequire\b/.test(lit)) return undefined;
  const bare = lit.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '""');
  if (/[A-Za-z_$][\w$]*\s*\(/.test(bare) || /:\s*[A-Za-z_$][\w$.]*\s*[,}\]]/.test(bare.replace(/:\s*(true|false|null|undefined)\s*(?=[,}\]])/g, ': 0'))) return undefined;
  // Only a literal reaches here (the lines above refuse calls, arrows, templates and names), and it is read as data.
  // eslint-disable-next-line no-new-func
  try { return JSON.parse(JSON.stringify(Function(`"use strict"; return (${lit});`)())); } catch { return undefined; }
}

// The data the project's own pages give each component's list and object props (<chart-donut :slices="chartData"> with
// const chartData = [...] in the page's script): read from the literal, never run as the page's code, so a component
// that needs data to draw (a chart's slices) draws with the data its own documentation shows. → { file: { prop: value } }
export function pageSamples(ROOT) {
  const out = {};
  const files = [];
  const walk = (d) => {
    let names; try { names = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.name.startsWith('.') || /^(node_modules|figma)$/.test(e.name) || isTestFolder(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p); else if (/\.vue$/.test(e.name)) files.push(p);
    }
  };
  walk(join(ROOT, 'src'));
  const valueOf = plainValue, aliases = aliasReader(ROOT);
  for (const f of files) {
    let src; try { src = readFileSync(f, 'utf8'); } catch { continue; }
    const tpl = /<template\b[\s\S]*<\/template>/.exec(src)?.[0] ?? '';
    for (const m of src.matchAll(/import\s+([A-Z][\w$]*)\s+from\s+['"]([^'"]+)['"]/g)) {
      const [, local, spec] = m;
      const target = resolveImport(spec, f, { aliases }).file;
      if (!/\.vue$/.test(target ?? '')) continue;
      const kebab = local.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
      for (const t of tpl.matchAll(new RegExp(`<(?:${local}|${kebab})\\b([^>]*)>`, 'g'))) {
        for (const a of t[1].matchAll(/(?:^|\s)(?::|v-bind:)([A-Za-z][\w-]*)\s*=\s*"([A-Za-z_$][\w$]*)"/g)) {
          const prop = a[1].replace(/-(\w)/g, (_, c) => c.toUpperCase()), ident = a[2];
          if ((out[target] ??= {})[prop] !== undefined) continue;
          const d = new RegExp(`\\b(?:const|let|var)\\s+${ident}\\s*=\\s*(?:(?:ref|reactive|shallowRef)\\s*\\(\\s*)?([\\[{])`).exec(src);
          if (!d) continue;
          const lit = literalAt(src, d.index + d[0].length - 1);
          const v = lit && valueOf(lit);
          if (v !== undefined && (Array.isArray(v) ? v.length : Object.keys(v).length)) out[target][prop] = v;
        }
      }
    }
  }
  return out;
}

// The value the project's own templates pass most to each attribute written as plain text (icon="m/home-m",
// label="Save"), so a component whose text or icon has no default draws with one the product really uses. Only names
// a component's props can take; a bound one (:label="x") or one with a template in it is never taken.
export function propSamples(ROOT) {
  const count = {};
  const walk = (d) => {
    let names; try { names = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.name.startsWith('.') || /^(node_modules|figma)$/.test(e.name) || isTestFolder(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.vue$/.test(e.name)) continue;
      let src; try { src = readFileSync(p, 'utf8'); } catch { continue; }
      const tpl = /<template\b[\s\S]*<\/template>/.exec(src)?.[0] ?? '';
      for (const m of tpl.matchAll(/\s([a-z][\w-]*)="([^"{}<>]{1,60})"/g)) {
        if (/^(class|style|id|key|ref|type|role|href|src|alt|for|name|slot|v-[\w-]+|aria-[\w-]+|data-[\w-]+|xmlns.*|viewBox|fill|stroke.*|d|width|height|target|rel|tabindex)$/.test(m[1])) continue;
        // A page that writes the text null or undefined gives the prop no value (one that shows what a missing value draws).
        if (/^(null|undefined)$/.test(m[2])) continue;
        const k = m[1].replace(/-(\w)/g, (_, c) => c.toUpperCase());
        ((count[k] ??= {})[m[2]] = (count[k][m[2]] ?? 0) + 1);
      }
    }
  };
  walk(join(ROOT, 'src'));
  return Object.fromEntries(Object.entries(count).map(([k, vs]) => [k, Object.entries(vs).sort((a, b) => b[1] - a[1])[0][0]]));
}

// For each list prop the template loops over (v-for="tab in tabs"), three items with the fields the template reads from
// each (tab.label, tab.icon): each field the value the project's pages pass it most, else its own name and number, an
// on/off one off but the first item's selected or active. So a list draws as a list. → { propName: [items] }
// With an example from Figma whose instances are the list's items (a bar's tabs): one item a tab, each field from the
// tab's own property (label from LabelContent, icon from mainIcon, its icon as the code names its file), else its words.
// A field no page writes as text: what the components that take a prop of that name declare it as (kinds), an on/off
// off (the first of a list selected), one with options its default or first option, a number (or a field named as an
// amount is) counted, a picture's address left out, before its own name and number. i: the item's place in
// its list.
// An on/off named as one (allowClear, enableSort) is off too; a field named as an id (id, slotId) takes its
// own name and number with no space, as an id that names an element (#target-slotId-1) is written.
export function sampleValue(f, i, samples = {}, kinds = {}) {
  const k = kinds[f];
  if (/^(is|has|show|with)[A-Z]|^(disabled|selected|active|checked|open|expanded|current)$/i.test(f) || /^(apply|allow|enable|can|should|use)[A-Z]/.test(f) || k?.type === 'boolean') return i === 0 && /selected|active|current/i.test(f);
  if (/^(id|key|identifier)$|[a-z](Id|Key|Identifier)$/.test(f) && !k?.options?.length) return typeof samples[f] === 'string' && !/\s/.test(samples[f]) ? `${samples[f]}-${i + 1}` : `${f}-${i + 1}`;
  if (typeof samples[f] === 'string') return /icon|image|img|src|href|url|link|path|type|variant|size|color/i.test(f) || k?.options?.length ? samples[f] : `${samples[f]} ${i + 1}`;
  if (k?.options?.length) return k.options.includes(k.default) ? k.default : k.options[0];
  // A number, declared as one or named as an amount is (initialValue, total, rate), is counted.
  if (k?.type === 'number' || (!k && /(amount|total|price|balance|rate|quantity|count)$|^(min|max|step|initial(value)?)$/i.test(f))) return i + 1;
  // A picture's address (imageURL, src) no page gives: left out, as a page that gives none. Its own name would be an
  // address the browser asks the host for as the page draws, and never finds. A link or a route is only followed when
  // clicked, so it keeps its name.
  if (/(image|img|src|url|uri)$/i.test(f)) return undefined;
  return `${f.charAt(0).toUpperCase() + f.slice(1)} ${i + 1}`;
}

// For each object prop the code reads fields of (cell.type, props.baseAmount.label) with none given by default, an
// object with those fields, each as sampleValue gives it, so a part drawn alone, outside the parent that always passes
// it one, draws. What the code does with a field says what it is:
// - looped over (months.map), or measured or cut (rows.length, rows.slice) when its name is plural and no word method
//   is called on it: a list of three. A text has length, slice and includes too: tintColor.includes('-') beside
//   tintColor.startsWith('--') is a text;
// - read into further (amount.params.label): an object with those fields;
// - looked up in a table of the component's own (parts[cell.partKind], with const parts =
//   { Plain: …, Money: … }): the table's name the project's code writes most for that field (onward.keyed,
//   keyedNames), else its first, as the table decides what it draws;
// - else compared with a word (button.kind === 'solid'): that word;
// - passed on to a child that takes it as a number (onward.numeric: ['amount.figure'], childFacing): a number;
//   as its icon (onward.icons: ['pin.value']): the icon the project's pages use most;
// - a date (disabledDates.from, range.startDate): left out, as a page that gives none.
// Each of these holds for a field first kept in a name of its own (const labels = props.translation.monthsAbbr;
// labels.map(...)). → { propName: object }
const LIST_ONLY = /^(map|forEach|filter|find|findIndex|flatMap|some|every|reduce|join)$/;
const LIST_OR_TEXT = /^(slice|length|indexOf|includes|at|concat)$/;
const TEXT_ONLY = /^(startsWith|endsWith|charAt|charCodeAt|toLowerCase|toUpperCase|toLocaleLowerCase|toLocaleUpperCase|trim|trimStart|trimEnd|split|replace|replaceAll|padStart|padEnd|substring|substr|match|localeCompare|normalize)$/;
const DATE_FIELD = /^(from|to|start|end|min|max)$|(date|day|month|year|time)$/i;
// The names a table of the code's own lists at its top level (const parts = { Plain: …, Money: … }).
function tableNames(src, t) {
  const at = new RegExp(`\\b(?:const|let|var)\\s+${t}\\s*=\\s*\\{`).exec(src);
  if (!at) return [];
  const names = [];
  let depth = 1, i = at.index + at[0].length, start = i;
  for (; i < src.length && depth; i++) {
    const ch = src[i];
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    else if (ch === '}' || ch === ')' || ch === ']') depth--;
    if ((depth === 1 && ch === ',') || depth === 0) {
      const key = /^\s*['"]?([A-Za-z_$][\w$-]*)['"]?\s*:/.exec(src.slice(start, i))?.[1];
      if (key) names.push(key);
      start = i + 1;
    }
  }
  return names;
}
const ID = '[A-Za-z_$][\\w$]*';
// What the code does with each field of a name (props.cell, or an item of a list: row): looped over, measured, a word
// method called on it, read into further, compared with a word, looked up in a table. → { field: use }
function fieldUses(src, p, flat = false) {
  const uses = {};
  const use = (f) => (uses[f] ??= { list: false, maybe: false, text: false, sub: new Set(), word: null, table: null });
  // What is done with a field: a method or a field after it (p.f.map(, p.f.label), or an index (p.f[0]).
  const after = (u, next, call, index) => {
    if (index) u.maybe = true;
    else if (!next) return;
    else if (LIST_ONLY.test(next)) u.list = true;
    else if (LIST_OR_TEXT.test(next)) u.maybe = true;
    else if (TEXT_ONLY.test(next)) u.text = true;
    else if (!call) u.sub.add(next);
  };
  const field = `(?:\\bprops\\.|[^.\\w$])${p}\\??\\.(${ID})`;
  for (const m of src.matchAll(new RegExp(`${field}(?:\\??\\.(${ID})(\\s*\\()?|(\\[))?`, 'g'))) after(use(m[1]), m[2], m[3], m[4]);
  for (const m of src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(${ID})\\s*=\\s*(?:props\\.)?${p}\\??\\.(${ID})\\s*(?:;|\\n)`, 'g'))) {
    const [, local, f] = m, u = use(f);
    for (const n of src.matchAll(new RegExp(`\\b${local}(?:\\??\\.(${ID})(\\s*\\()?|(\\[))`, 'g'))) after(u, n[1], n[2], n[3]);
  }
  for (const m of src.matchAll(new RegExp(`${field}\\s*===?\\s*(['"])([^'"\\n]{1,40})\\2|(['"])([^'"\\n]{1,40})\\5\\s*===?\\s*(?:props\\.)?${p}\\??\\.(${ID})`, 'g'))) {
    const u = use(m[1] ?? m[6]);
    u.word ??= m[3] ?? m[5];
  }
  for (const m of src.matchAll(new RegExp(`\\b(${ID})\\[\\s*(?:props\\.)?${p}\\??\\.(${ID})\\s*\\]`, 'g'))) {
    const u = use(m[2]);
    if (!u.table) { const names = tableNames(src, m[1]); if (names.length) u.table = names; }
  }
  // Looped over in the template (v-for="row in props.docs.rows"): a list.
  if (!flat) for (const m of src.matchAll(new RegExp(`v-for\\s*=\\s*["'][^"']*?\\s(?:in|of)\\s+(?:props\\.)?${p}\\??\\.(${ID})\\s*["']`, 'g'))) use(m[1]).list = true;
  return uses;
}
// The names the code gives the items of a list (props.p.f): the item of a loop over it (p.f.map((row) => …), the
// second name of a reduce, v-for="row in p.f"), also through a name it is first kept in (const rows = props.p.f) or a
// list made from it (const shown = computed(() => props.p.f.filter(…)), v-for="row in shown"). → Set of names
function itemNames(src, p, f) {
  const lists = [`(?:props\\.)?${p}\\??\\.${f}`];
  for (const m of src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(${ID})\\s*=\\s*(?:props\\.)?${p}\\??\\.${f}\\s*(?:;|\\n)`, 'g'))) lists.push(m[1]);
  // A list made from it: a name declared with it in its own statement, up to the next one.
  for (const m of src.matchAll(new RegExp(`(?:^|\\n)[ \\t]*(?:export\\s+)?(?:const|let|var)\\s+(${ID})\\s*=([\\s\\S]*?)(?=\\n[ \\t]*(?:const|let|var|function|export|watch|watchEffect|onMounted|onBeforeMount|defineExpose|defineEmits|<\\/script>)\\b|$)`, 'g'))) {
    if (new RegExp(`(?<![\\w$.])(?:props\\.)?${p}\\??\\.${f}(?![\\w$])`).test(m[2]) && !lists.includes(m[1])) lists.push(`${m[1]}(?:\\.value)?`);
  }
  const names = new Set();
  for (const l of lists) {
    const at = `(?<![\\w$.])${l}(?![\\w$])`;
    for (const m of src.matchAll(new RegExp(`${at}\\??\\.(?:map|forEach|filter|find|findIndex|flatMap|some|every)\\s*\\(\\s*(?:async\\s*)?\\(?\\s*(${ID})|${at}\\??\\.reduce\\s*\\(\\s*\\(\\s*${ID}\\s*,\\s*(${ID})`, 'g'))) names.add(m[1] ?? m[2]);
    for (const m of src.matchAll(new RegExp(`v-for\\s*=\\s*["']\\s*\\(?\\s*(${ID})(?:\\s*,\\s*${ID})*\\s*\\)?\\s+(?:in|of)\\s+${l}\\s*["']`, 'g'))) names.add(m[1]);
  }
  for (const n of ['acc', 'index', 'i', 'idx']) names.delete(n);
  return names;
}
// A field the code only tests and never shows or reads into (v-if="row.badge", row.badge ? …, !row.badge,
// row.badge && …): an on/off, never words, which would turn on what it guards for every item.
function onlyTested(src, p, f) {
  const all = [...src.matchAll(new RegExp(`(?<![\\w$.])(?:props\\.)?${p}\\??\\.${f}(?![\\w$])`, 'g'))];
  return all.length > 0 && all.every((m) => {
    const before = src.slice(Math.max(0, m.index - 16), m.index), after = src.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (/^\s*(?:\?\.|\.|\[|\()/.test(after)) return false;
    return /!\s*$/.test(before) || /^\s*(?:\?(?![.?])|&&)/.test(after)
      || (/(?:v-(?:if|show|else-if)\s*=\s*["']\s*|&&\s*|\|\|\s*|\bif\s*\(\s*)$/.test(before) && /^\s*(?:\)|["']|&&|\|\|)/.test(after));
  });
}
// The fields a name is given (an object prop, or the i-th item of one of its lists), from what the code does with each.
// depth: 0 for a prop, 1 for an item, 2 for an item of a list inside an item; a list deeper than DEEPEST is given
// empty, so a tree that holds itself (node.children) ends.
const DEEPEST = 3;
function shapeOf(src, p, { samples, kinds, onward, i = 0, depth = 0, path = p }) {
  const numeric = onward.numeric ?? [], icons = onward.icons ?? [];
  const fields = {};
  for (const [f, u] of Object.entries(fieldUses(src, p, onward.flat))) {
    const list = u.list || (u.maybe && !u.text && /[^s]s$/.test(f));
    if (!list && DATE_FIELD.test(f)) continue;
    if (list && depth >= DEEPEST) fields[f] = [];
    else if (list) {
      // Inside an item, a list whose items it reads nothing of is left empty: they may be handed on whole, where its
      // words would not do.
      const items = [0, 1, 2].map((n) => (onward.flat ? null : itemOf(src, p, f, n, { samples, kinds, onward, depth })));
      fields[f] = depth > 0 && items.some((x) => !x) ? [] : items.map((x, n) => x ?? sampleValue(f.replace(/s$/, ''), n, samples, kinds));
    }
    else if (u.sub.size && !u.text && !u.word) fields[f] = Object.fromEntries([...u.sub].filter((g) => !DATE_FIELD.test(g)).map((g) => [g, sampleValue(g, i, samples, kinds)]));
    else if (u.table) { const used = onward.keyed?.[f] ?? {}; fields[f] = [...u.table].sort((a, b) => (used[b] ?? 0) - (used[a] ?? 0))[0]; }
    else if (u.word != null) fields[f] = u.word;
    else if (onlyTested(src, p, f)) fields[f] = sampleValue(f, i, samples, { ...kinds, [f]: { type: 'boolean' } });
    else if (numeric.includes(`${path}.${f}`)) fields[f] = 1;
    else if (icons.includes(`${path}.${f}`) && typeof samples.icon === 'string') fields[f] = samples.icon;
    else fields[f] = sampleValue(f, i, samples, kinds);
  }
  return fields;
}
// The n-th item of a list field (props.p.f), with the fields the code reads of its items, and those of a child it
// passes each item to as an object (onward.items: { row: [{ text, prop }] }, childFacing): null when it reads none.
// depth: that of the name the list is a field of.
function itemOf(src, p, f, n, { samples, kinds, onward, depth = 0 }) {
  const item = {};
  for (const x of itemNames(src, p, f)) {
    for (const c of onward.items?.[x] ?? []) Object.assign(item, shapeOf(String(c.text), c.prop, { samples, kinds, onward: {}, i: n, depth: depth + 1 }));
    Object.assign(item, shapeOf(src, x, { samples, kinds, onward: {}, i: n, depth: depth + 1 }));
  }
  return Object.keys(item).length ? item : null;
}
// The items of a list inside it (props.docs.rows, looped over with row.label read, or each row passed to a child that
// reads its fields) are objects with those fields, and so are those of a list inside an item (row.subRows), down to
// DEEPEST. onward.flat: neither (a page drawn as a whole, page-render.mjs, is drawn as it always was).
export function objectSamples(text, objectProps = [], samples = {}, kinds = {}, onward = {}) {
  const src = String(text), out = {};
  for (const p of objectProps) {
    const fields = shapeOf(src, p, { samples, kinds, onward });
    if (Object.keys(fields).length) out[p] = fields;
  }
  return out;
}

// The values a component passes on, as they are, to a child component it draws (<amount-field :value="figure">,
// <date-grid :language="language">, :value="item.amount"), and what that child declares them as (its own file, found
// through the component's imports, the components the app's entry registers (globals: { AcIcon: '@/…/AcIcon.vue' }),
// or the package of that name for a tag it never imports): a value its child takes
// as a number (String or Number), a number, so a child that does arithmetic on it draws; one its child takes as its icon
// (<ac-icon :icon="value">), an icon; a prop its child falls back
// from when it is not given (props.language || its own), left unset, so the child's own fallback draws rather than an
// empty one. A text (label, title, content) keeps its words. A name of its own it passes whole to a child that takes an
// object (<row-line :info="row"> in a loop over a list), with that child's text, so the list's items get the fields the
// child reads (items, objectSamples). apiOf(file) → textComponentApi; readText(file) → its text.
// → { numeric: ['figure', 'item.amount'], icons: ['value'], fallback: ['language'], items: { row: [{ text, prop: 'info' }] } }
const TEXT_PROP = /(label|title|text|description|caption|heading|subtitle|message|hint|placeholder|content|name)$/i;
export function childFacing(ROOT, file, text, apiOf, readText = (f) => readFileSync(f, 'utf8'), globals = {}) {
  const src = String(text);
  const tpl = /<template\b[\s\S]*<\/template>/.exec(src)?.[0] ?? '';
  const script = src.replace(tpl, '');
  const out = { numeric: [], icons: [], fallback: [], items: {} };
  if (!tpl) return out;
  const imports = new Map();
  for (const m of script.matchAll(/\bimport\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]/g)) imports.set(m[1], m[2]);
  const pascal = (t) => t.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
  const squash = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
  const withExt = (base) => ['', '.vue', '.js', '.ts', '.mjs', '/index.vue', '/index.js', '/index.ts'].map((x) => base + x).find((f) => { try { return statSync(f).isFile(); } catch { return false; } }) ?? null;
  const aliases = aliasReader(ROOT);
  const fileOf = (tag) => {
    const spec = imports.get(tag) ?? imports.get(pascal(tag)) ?? globals[tag] ?? globals[pascal(tag)];
    if (spec) {
      const short = leadingTo(aliases(file), spec).map((a) => withExt(a.at)).find(Boolean);
      if (short) return short;
      if (spec.startsWith('.')) return withExt(resolve(dirname(file), spec));
      if (spec.startsWith('/')) return withExt(join(ROOT, spec));
      try { const u = projectModule(ROOT, spec); return u ? fileURLToPath(u) : null; } catch { return null; }
    }
    // A tag it never imports that names a package (<vue-amount-input>, installed by the app's entry).
    if (!tag.includes('-')) return null;
    try { const u = projectModule(ROOT, tag); return u ? fileURLToPath(u) : null; } catch { return null; }
  };
  const seen = new Set();
  for (const t of tpl.matchAll(/<([A-Za-z][\w.-]*)((?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g)) {
    const [, tag, attrs] = t;
    if (/^(template|component|slot|transition|transition-group|keep-alive|teleport|suspense)$/i.test(tag)) continue;
    const binds = [...attrs.matchAll(/(?:^|\s)(?::|v-bind:)([\w-]+)\s*=\s*"\s*([^"]*?)\s*"/g)].map(([, a, e]) => [a, /^(?:props\.)?([A-Za-z_$][\w$]*)(?:\??\.([A-Za-z_$][\w$]*))?$/.exec(e)]).filter(([, e]) => e);
    if (!binds.length) continue;
    const child = fileOf(tag);
    // A package's bundle of megabytes (a PDF viewer with its engine inside) is not read for its props: it says too
    // little for the time it takes.
    if (!child || resolve(child) === resolve(file) || (() => { try { return statSync(child).size > 1e6; } catch { return true; } })()) continue;
    let api, childText;
    // A child that is a script (a package's build) is read as a Vue component's options (props: { value: [String, Number] }).
    try { childText = readText(child); api = apiOf(/\.vue$/.test(child) ? child : `${child}.vue`, childText); } catch { continue; }
    const props = api?.props ?? {};
    for (const [attr, e] of binds) {
      const name = Object.keys(props).find((k) => squash(k) === squash(attr));
      if (!name) continue;
      const path = e[2] ? `${e[1]}.${e[2]}` : e[1];
      const key = `${path}|${child}|${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (/\bnumber\b/.test(props[name].type ?? '') && !TEXT_PROP.test(name) && !TEXT_PROP.test(e[2] ?? e[1]) && !out.numeric.includes(path)) out.numeric.push(path);
      if (/icon$/i.test(name) && /\bstring\b/.test(props[name].type ?? '') && !/icon$/i.test(e[2] ?? e[1]) && !out.icons.includes(path)) out.icons.push(path);
      if (!e[2] && props[name].default == null && fallbackProps(childText, [name]).length && !out.fallback.includes(e[1])) out.fallback.push(e[1]);
      if (!e[2] && /^object$/i.test(props[name].type ?? '')) (out.items[e[1]] ??= []).push({ text: childText, prop: name });
    }
  }
  return out;
}

// The lists a component's template loops over, and the name each item goes by, in each framework's own words: Vue's
// v-for, Angular's @for and *ngFor, and a Lit or plain Web Component's list.map((item) => …) in its html. → [{ item, list }]
const ID_ = '[A-Za-z_$][\\w$]*';
export function listLoops(tpl) {
  const t = String(tpl), out = [];
  const add = (item, list) => { if (item && list && !out.some((x) => x.list === list)) out.push({ item, list }); };
  for (const m of t.matchAll(new RegExp(`v-for\\s*=\\s*["']\\s*\\(?\\s*(${ID_})(?:\\s*,\\s*${ID_})*\\s*\\)?\\s+(?:in|of)\\s+(?:props\\.)?(${ID_})\\s*["']`, 'g'))) add(m[1], m[2]);
  for (const m of t.matchAll(new RegExp(`@for\\s*\\(\\s*(${ID_})\\s+of\\s+(?:this\\.)?(${ID_})(?:\\(\\))?\\s*[;)]`, 'g'))) add(m[1], m[2]);
  for (const m of t.matchAll(new RegExp(`\\*ngFor\\s*=\\s*["']\\s*let\\s+(${ID_})\\s+of\\s+(?:this\\.)?(${ID_})(?:\\(\\))?\\s*[;"']`, 'g'))) add(m[1], m[2]);
  for (const m of t.matchAll(new RegExp(`\\$\\{\\s*(?:this\\.)?(${ID_})\\??\\.map\\(\\s*\\(?\\s*(${ID_})`, 'g'))) add(m[2], m[1]);
  // Read before it is drawn: (this.items ?? []).filter((x) => …), its result the one the template goes through.
  for (const m of t.matchAll(new RegExp(`\\(\\s*this\\.(${ID_})\\s*(?:\\?\\?|\\|\\|)\\s*\\[\\s*\\]\\s*\\)\\.(?:map|filter|forEach|flatMap)\\(\\s*\\(?\\s*(${ID_})`, 'g'))) add(m[2], m[1]);
  return out;
}

// Where an item is handed on to a method of the component's own (items.map((x) => this.renderRow(group, x))): what it is
// called there and the method's body, with the bodies of the methods it hands it on to in turn. calls: the text the
// handing on is in, never the whole of it, where another list's item may have the same short name. → [{ item, body }]
export function handedOn(tpl, item, calls, depth = 0) {
  const t = String(tpl), out = [], esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (depth > 3) return out;
  for (const m of String(calls).matchAll(new RegExp(`this\\.(${ID_})\\(([^()]*)\\)`, 'g'))) {
    const at = m[2].split(',').findIndex((a) => a.trim() === item);
    if (at < 0) continue;
    const def = new RegExp(`(?:^|[\\s;}])${esc(m[1])}\\(([^()]*)\\)\\s*(?::[^{;]*)?\\{`).exec(t), name = def?.[1].split(',')[at]?.trim().match(new RegExp(`^${ID_}`))?.[0];
    if (!name) continue;
    let level = 1, i = def.index + def[0].length; const start = i;
    for (; i < t.length && level; i++) { if (t[i] === '{') level++; else if (t[i] === '}') level--; }
    const body = t.slice(start, i - 1);
    if (out.some((x) => x.body === body)) continue;
    out.push({ item: name, body });
    for (const next of handedOn(t, name, body, depth + 1).filter((x) => x.body !== body)) if (!out.some((x) => x.body === next.body)) out.push(next);
  }
  return out;
}
// The call that starts there, to its closing bracket: list.map((x) => …).
const callOf = (t, at) => { let i = t.indexOf('(', at), level = 0; for (; i >= 0 && i < t.length; i++) { if (t[i] === '(') level++; else if (t[i] === ')' && !--level) return t.slice(at, i + 1); } return t.slice(at, at + 1200); };
// The fields read of an item in the text given, and the words its code tells one of them apart by (switch (item.type)).
const fieldsRead = (scopes) => [...new Set(scopes.flatMap(({ item, body }) => [...body.matchAll(new RegExp(`(?:^|[^.\\w$])${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.([A-Za-z_$][\\w$]*)`, 'g'))].map((x) => x[1])))];
function toldApart(scopes, f) {
  const out = [];
  for (const { item, body } of scopes) {
    const at = `(?:^|[^.\\w$])${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
    for (const m of body.matchAll(new RegExp(`${at}\\s*===?\\s*(['"])([\\w-]{1,40})\\1`, 'g'))) out.push(m[2]);
    const s = new RegExp(`switch\\s*\\(\\s*${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\)`).exec(body);
    if (s) for (const c of body.slice(s.index).matchAll(/\bcase\s*(['"])([\w-]{1,40})\1\s*:/g)) out.push(c[2]);
  }
  return [...new Set(out)];
}

// The lists a component of any framework is given to draw (a bar's tabs), from Figma's example of it where there is one,
// else from the samples the project's own code writes. Its template is its own text, and an Angular component's
// templateUrl file with it. → { prop: [items] }
export function codeListFill(ROOT, cfg, name, file, text, propNames = [], propsSnapEntry = null) {
  if (!propNames.length) return {};
  let tpl = String(text);
  const url = /templateUrl\s*:\s*['"`]([^'"`]+\.html)['"`]/.exec(tpl)?.[1];
  if (url) { try { tpl += '\n' + readFileSync(resolve(dirname(file), url), 'utf8'); } catch { /* no template file: its inline text only */ } }
  if (!listLoops(tpl).some((l) => propNames.includes(l.list))) return {};
  let examples = null; try { examples = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotExamples ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))), 'utf8')); } catch { /* not read yet */ }
  return listSamples(tpl, propNames, propSamples(ROOT), bestExample(examples, name, propsSnapEntry), iconPaths(ROOT));
}

// One item, from the methods that read it: each field a sample, a list inside it a list of samples, a field its code
// tells apart by its words one of those words, a different one for each item.
function sampleOf(tpl, scopes, i, samples, kinds, depth = 0) {
  const item = {};
  for (const f of fieldsRead(scopes)) {
    let inner = null;
    for (const s of scopes) {
      const m = new RegExp(`(?:^|[^.\\w$])${s.item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\??\\.(?:map|forEach|filter|flatMap)\\(\\s*\\(?\\s*(${ID_})`).exec(s.body);
      if (!m) continue;
      const called = handedOn(tpl, m[1], callOf(s.body, m.index));
      inner = called.length ? called : [{ item: m[1], body: callOf(s.body, m.index) }];
      break;
    }
    const words = inner ? [] : toldApart(scopes, f);
    item[f] = inner && depth < 3 ? [0, 1, 2].map((j) => sampleOf(tpl, inner, j, samples, kinds, depth + 1)) : words.length ? words[i % words.length] : sampleValue(f, i, samples, kinds);
  }
  return Object.keys(item).length ? item : `Item ${i + 1}`;
}

export function listSamples(text, propNames = [], samples = {}, example = null, icons = {}, kinds = {}) {
  // A Vue file's template, or the whole of another's (an Angular template, a Lit component's html).
  const tpl = /<template\b[\s\S]*<\/template>/.exec(String(text))?.[0] ?? (/\.vue\b|<script\b/.test(String(text).slice(0, 2000)) ? '' : String(text));
  const out = {};
  const sq = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
  const figmaItems = (() => {
    const list = (example?.items ?? []).filter((x) => x && x.component && !/^[._]/.test(String(x.component).replace(/^[^A-Za-z0-9_.]+/, '')));
    const count = {}; for (const x of list) count[x.component] = (count[x.component] ?? 0) + 1;
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] >= 2 ? list.filter((x) => x.component === top[0]) : null;
  })();
  const fromFigma = (item, f, i) => {
    const keys = Object.keys(item.props ?? {});
    const k = keys.find((x) => sq(x) === sq(f)) ?? keys.find((x) => sq(x).replace(/(content|text|value|swap)$/, '') === sq(f)) ?? keys.find((x) => sq(f).length > 2 && sq(x).endsWith(sq(f)));
    let v = k !== undefined ? item.props[k] : undefined;
    if (/^(selected|active|current|checked|on|pressed)$/i.test(f) && v === undefined) v = /^(selected|active|current|checked|on|pressed)$/i.test(String(item.props?.state ?? ''));
    if (v === undefined && /^(id|key|value)$/i.test(f)) v = i + 1;
    if (v === undefined && /(label|title|text|name|content)$/i.test(f)) v = (item.texts ?? [])[0];
    if (typeof v === 'string' && icons[v] && /icon/i.test(f + (k ?? ''))) v = icons[v];
    if (v === 'true' || v === 'false') v = v === 'true';
    return v;
  };
  for (const { item, list } of listLoops(tpl)) {
    if (!propNames.includes(list) || out[list]) continue;
    // Handed on to a method of its own, an item is what that method reads of it, under the name it has there.
    const loop = new RegExp(`\\b${list}\\b[^\\n]{0,20}\\.map\\(\\s*\\(?\\s*${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).exec(tpl);
    const passed = loop ? handedOn(tpl, item, callOf(tpl, loop.index)) : [];
    if (passed.length && !figmaItems) { out[list] = [0, 1, 2].map((i) => sampleOf(tpl, passed, i, samples, kinds)); continue; }
    const fields = [...new Set([...tpl.matchAll(new RegExp(`\\b${item}\\.([A-Za-z_$][\\w$]*)`, 'g'))].map((x) => x[1]))];
    if (figmaItems && fields.length) {
      out[list] = figmaItems.map((it, i) => Object.fromEntries(fields.map((f) => [f, fromFigma(it, f, i)]).filter(([, v]) => v !== undefined)));
      continue;
    }
    // A list inside each item (item.options.map((o) => …)): a list of its own, never a text the code cannot loop over.
    const inner = (f, i) => {
      const m = new RegExp(`\\b${item}\\.${f}\\??\\.(?:map|forEach|filter|flatMap)\\(\\s*(?:async\\s*)?\\(?\\s*([A-Za-z_$][\\w$]*)`).exec(tpl);
      if (!m) return null;
      const own = [...new Set([...tpl.slice(m.index, m.index + 1200).matchAll(new RegExp(`(?:^|[^.\\w$])${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.([A-Za-z_$][\\w$]*)`, 'g'))].map((x) => x[1]))].filter((k) => k !== f);
      return [0, 1].map((j) => (own.length ? Object.fromEntries(own.map((k) => [k, sampleValue(k, i * 2 + j, samples, kinds)])) : `Item ${i * 2 + j + 1}`));
    };
    const value = (f, i) => inner(f, i) ?? sampleValue(f, i, samples, onlyTested(tpl, item, f) ? { ...kinds, [f]: { type: 'boolean' } } : kinds);
    out[list] = [0, 1, 2].map((i) => (fields.length ? Object.fromEntries(fields.map((f) => [f, value(f, i)])) : `Item ${i + 1}`));
  }
  return out;
}

// What the project's components declare each prop name as, across all of them (buttonSize: a string with options s, m
// and l, default m; fullWidth: an on/off): the type most of them give it, and the options and default of the one that
// lists the most. So a value passed through a list's items, or a prop one component leaves bare, takes one the others
// take. → { name: { type, options, default } }
export function propKinds(files, apiOf) {
  const seen = {};
  for (const f of files) {
    if (!/\.vue$/.test(f)) continue;
    let api; try { api = apiOf(f); } catch { continue; }
    for (const [k, d] of Object.entries(api?.props ?? {})) {
      const s = (seen[k] ??= { types: {}, best: null });
      if (d.type) s.types[d.type] = (s.types[d.type] ?? 0) + 1;
      if ((d.options?.length ?? 0) > (s.best?.options?.length ?? 0)) s.best = d;
    }
  }
  return Object.fromEntries(Object.entries(seen).map(([k, s]) => {
    const type = Object.entries(s.types).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return [k, { type, options: s.best?.options ?? null, default: s.best?.default ?? null }];
  }));
}

// How often the project's code writes each name for a key (kind: 'Solid', tileKind: 'Outline'), in its scripts and
// data under src, and for an attribute its templates write as text (tile-kind="Outline"). → { key: { name: count } }
export function keyedNames(ROOT) {
  const count = {};
  const walk = (d) => {
    let names; try { names = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.name.startsWith('.') || /^(node_modules|figma)$/.test(e.name) || isTestFolder(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.(vue|m?js|ts)$/.test(e.name)) continue;
      let src; try { src = readFileSync(p, 'utf8'); } catch { continue; }
      const add = (k, v) => ((count[k] ??= {})[v] = (count[k][v] ?? 0) + 1);
      for (const m of src.matchAll(/\b([A-Za-z_$][\w$]*)\s*:\s*['"]([A-Za-z][\w-]{0,40})['"]/g)) add(m[1], m[2]);
      const tpl = /<template\b[\s\S]*<\/template>/.exec(src)?.[0] ?? '';
      for (const m of tpl.matchAll(/\s([a-z][\w-]*)="([A-Z][\w-]{0,40})"/g)) add(m[1].replace(/-(\w)/g, (_, c) => c.toUpperCase()), m[2]);
    }
  };
  walk(join(ROOT, 'src'));
  return count;
}

// The parts a component loads by a name it is given (defineAsyncComponent(() => import(`../tiles/${kind}.vue`))), and
// where that name comes from: a field of the items of a list it loops over (partFor(tile.kind) in a v-for over
// tiles), a field of an object prop (props.item.tileKind), or a prop of its own (props.tileKind, field null). A name
// passed through a table first (`${fileFor(kind)}` with fileFor's { Solid: 'Solid', … }) is one of the table's names
// whose file is there. A name that is no file of that folder loads nothing, and the component fails before it draws.
// propNames: the props its API declares. → [{ prop, field, list, names }], the ones the project's code writes most for
// it first (keyedNames).
export function asyncChoices(ROOT, file, text, keyed = {}, propNames = [], { globs = true } = {}) {
  const src = String(text);
  const tpl = /<template\b[\s\S]*<\/template>/.exec(src)?.[0] ?? '';
  const script = src.replace(tpl, '');
  const out = [];
  const declared = (p) => propNames.includes(p);   // the props its API declares (textComponentApi)
  const pathOf = (e) => {
    const own = e.startsWith('props.'), p = e.replace(/^props\./, '').split('.');
    if (p.length === 2) return { prop: p[0], field: p[1], list: false };
    return p.length === 1 && (own || declared(p[0])) ? { prop: p[0], field: null, list: false } : null;
  };
  const where = (prefix) => (prefix.startsWith('@/') ? leadingTo(aliasReader(ROOT)(file), prefix)[0]?.at ?? null : prefix.startsWith('.') ? resolve(dirname(file), prefix) : prefix.startsWith('/') ? join(ROOT, prefix) : null);
  // Each file under a folder, by its path from that folder (icons/arrow.svg as icons/arrow.svg).
  const under = (dir) => { const out = []; const walk = (d, rel) => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (e.name.startsWith('.')) continue; if (e.isDirectory()) walk(join(d, e.name), rel + e.name + '/'); else out.push(rel + e.name); } }; walk(dir, ''); return out; };
  const sources = [];
  for (const m of script.matchAll(/\bimport\s*\(\s*`([^`$]*)\$\{\s*(?:([A-Za-z_$][\w$]*)\s*\(\s*)?([A-Za-z_$][\w$.]*)\s*\)?\s*\}([^`$]*)`\s*\)/g)) sources.push({ m, prefix: m[1], table: m[2], expr: m[3], suffix: m[4], deep: false });
  // A folder its build lists to load from (const icons = import.meta.glob('../assets/icons/**/*.svg')) and a name it
  // looks up there (icons[`../assets/icons/${props.icon}.svg`]): a name of a file that glob lists, in the folders
  // under it too when it reaches into them (**), so an icon of its own folder draws, never another folder's.
  if (globs) for (const g of script.matchAll(/\bimport\.meta\.glob\s*\(\s*['"]([^'"]+)['"]/g)) {
    const base = g[1].slice(0, g[1].search(/[*{[]/) < 0 ? g[1].length : g[1].search(/[*{[]/)), ext = /\*(\.[\w.]+)$/.exec(g[1])?.[1] ?? '';
    if (!base.endsWith('/')) continue;
    for (const m of script.matchAll(/`([^`$]*)\$\{\s*([A-Za-z_$][\w$.]*)\s*\}([^`$]*)`/g)) {
      if (m[1].startsWith(base) && (!ext || m[3].endsWith(ext))) sources.push({ m, prefix: m[1], table: null, expr: m[2], suffix: m[3], deep: g[1].slice(base.length).includes('**') });
    }
  }
  for (const { m, prefix, table, expr, suffix, deep } of sources) {
    const at = where(prefix);
    if (!at) continue;
    const dir = prefix.endsWith('/') ? at : dirname(at), start = prefix.endsWith('/') ? '' : basename(at);
    // Never the component's own file (a group that loads its items from its own folder): a build lists a folder's files
    // to load by name without the one that asks (import.meta.glob), so its own name loads nothing.
    let names = []; try { names = (deep ? under(dir) : readdirSync(dir)).filter((f) => f.startsWith(start) && f.endsWith(suffix) && f.length > start.length + suffix.length && resolve(dir, f) !== resolve(file)).map((f) => f.slice(start.length, f.length - suffix.length)).sort(); } catch { continue; }
    if (!names.length) continue;
    // A table between the name and the file (fileFor(kind)): the table's names whose file is in the folder.
    if (table) {
      const at = new RegExp(`\\b(?:const|let|var|function)\\s+${table}\\b`).exec(script);
      const body = at ? script.slice(at.index, at.index + 3000).split(/\n\}/)[0] : '';
      const entries = [...body.matchAll(/['"]?([A-Za-z_$][\w$-]*)['"]?\s*:\s*['"]([\w-]+)['"]/g)].filter((e) => names.includes(e[2])).map((e) => e[1]);
      if (!entries.length) continue;
      names = [...new Set(entries)].sort();
    }
    const targets = [];
    if (expr.includes('.')) { const t = pathOf(expr); if (t) targets.push(t); }
    else {
      // A const set from a prop's field (const tileKind = props.item.tileKind).
      const set = new RegExp(`\\b(?:const|let|var)\\s+${expr}\\s*=\\s*((?:props\\.)?[A-Za-z_$][\\w$]*\\.[A-Za-z_$][\\w$]*|props\\.[A-Za-z_$][\\w$]*)\\s*(?:;|\\n)`).exec(script);
      if (set) { const t = pathOf(set[1]); if (t) targets.push(t); }
      else if (declared(expr)) targets.push({ prop: expr, field: null, list: false });   // the prop itself (<script setup> reads it bare in a template literal)
      // The parameter of the function around the import, called in the template with a field of a v-for's item.
      const fns = [...script.slice(0, m.index).matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>|\bfunction\s+([A-Za-z_$][\w$]*)\s*\(\s*([A-Za-z_$][\w$]*)\s*\)/g)];
      const fn = fns.reverse().find((f) => (f[2] ?? f[4]) === expr);
      const call = fn && (fn[1] ?? fn[3]);
      for (const v of call ? tpl.matchAll(/v-for\s*=\s*["']\s*\(?\s*([A-Za-z_$][\w$]*)(?:\s*,\s*[A-Za-z_$][\w$]*)*\s*\)?\s+(?:in|of)\s+(?:props\.)?([A-Za-z_$][\w$]*)\s*["']/g) : []) {
        const c = new RegExp(`\\b${call}\\s*\\(\\s*${v[1]}\\.([A-Za-z_$][\\w$]*)\\s*\\)`).exec(tpl);
        if (c) targets.push({ prop: v[2], field: c[1], list: true });
      }
    }
    for (const t of targets) {
      const used = keyed[t.field ?? t.prop] ?? {};
      out.push({ ...t, names: [...names].sort((a, b) => (used[b] ?? 0) - (used[a] ?? 0)) });
    }
  }
  return out;
}

// The data a component is given (fill), each name it loads a part by (asyncChoices) one that part's folder has: the
// name already given when the folder has it (in any case), else the next most used, so a list's items differ.
export function withChoices(fill, choices) {
  const out = { ...fill };
  const pick = (names, v, i) => names.find((n) => n.toLowerCase() === String(v ?? '').toLowerCase()) ?? names[i % names.length];
  for (const { prop, field, list, names } of choices) {
    if (field == null) continue;                                  // a prop of its own: its cases say it (withCaseChoices)
    if (list) {
      const items = Array.isArray(out[prop]) && out[prop].length ? out[prop] : [{}, {}, {}];
      out[prop] = items.map((it, i) => (it && typeof it === 'object' ? { ...it, [field]: pick(names, it[field], i) } : it));
    } else {
      const was = out[prop] && typeof out[prop] === 'object' && !Array.isArray(out[prop]) ? out[prop] : {};
      out[prop] = { ...was, [field]: pick(names, was[field], 0) };
    }
  }
  return out;
}

// The cases a component is drawn in, each prop that names the part it loads (asyncChoices, field null) given a name the
// folder has: the case's own value when there is one (in any case), else the most used; a case made only to show that
// prop (tileKind="tileKind") is named for the value it now draws, and dropped when that is the default's.
export function withCaseChoices(cases, choices) {
  const own = choices.filter((c) => c.field == null);
  if (!own.length) return cases;
  const pick = (names, v) => names.find((n) => n.toLowerCase() === String(v ?? '').toLowerCase()) ?? names[0];
  const out = [];
  for (const c of cases) {
    const props = { ...c.props };
    let label = c.label;
    for (const { prop, names } of own) {
      const v = pick(names, props[prop]);
      if (label.startsWith(`${prop}=`) && String(props[prop]).toLowerCase() !== v.toLowerCase()) label = `${prop}=${v}`;
      props[prop] = v;
    }
    if (out.length && label !== c.label && JSON.stringify(props) === JSON.stringify(out[0].props)) continue;
    out.push({ ...c, label, props });
  }
  return out;
}

// The props a component's code falls back from when it is not given one (props.language || its own, x ?? y): left
// unset by the harness, as a page that does not pass it, so the code's own fallback draws rather than an empty one.
export function fallbackProps(text, propNames = []) {
  const src = String(text);
  return propNames.filter((p) => new RegExp(`(?:\\bprops\\.|[^.\\w$])${p}\\??\\s*(?:\\|\\||\\?\\?)`).test(src));
}

// Every icon of the project's icon folder by its file's name (home-m), as the code names it (m/home-m).
export function iconPaths(ROOT) {
  const folder = findIconFolder(ROOT);
  if (!folder) return {};
  const out = {};
  for (const rel of svgFiles(join(ROOT, folder))) { const name = rel.replace(/\.svg$/i, ''); const base = name.split('/').pop(); if (!(base in out)) out[base] = name; }
  return out;
}

// The route a component that reads the current one (useRoute(), $route) is drawn at: a path whose part it reads is one
// it expects. A part it cuts from the path (const base = path.split('/')[1]) and looks up in a table of its own
// (menus[base], with const menus = { guides: …, parts: … }) is one of the table's names: the one its code also writes
// as a word of its own (ref('parts')), else the first; one it compares with a word (base === 'parts') that word; a path
// it compares the whole path, or its start, with ('/parts', startsWith('/parts')) that path. None of these: drawn at
// '/', and why is kept, so a case that fails says the route it was given may not be one it expects. The params, query
// and name it reads are given too, on a route of that pattern and name, and a router of the project's own it imports
// (via) is moved there as well, as a component may read its route from either.
// → null (it reads no route) | { path: '/parts' } | { path: '/parts/slug-1', pattern: '/parts/:slug', name?, query?,
// via?: { spec, named? } } | { path: '/', why }
export function routeFor(text) {
  const src = String(text);
  if (!/\buseRoute\s*\(|\$route\b|\bcurrentRoute\b/.test(src)) return null;
  const base = routePath(src);
  // The route itself, as the code names it: $route, router.currentRoute.value, or a name it keeps it in
  // (const route = useRoute()), never another object's params or name.
  const kept = [...src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(${ID})\\s*=\\s*(?:useRoute\\s*\\(\\s*\\)|[\\w$.]*currentRoute(?:\\.value)?|this\\.\\$route)`, 'g'))].map((m) => m[1]);
  const R = `(?:(?<![\\w$.])(?:${['\\$route', ...kept].join('|')})|currentRoute(?:\\.value)?|useRoute\\s*\\(\\s*\\))\\??`;
  // What else it reads of the route: each param (route.params.slug, $route.params['id']) and query field, at a value
  // its code compares it with, a number where it makes one of it, else its own name and 1; and its name, compared with
  // a word or looked up in a table of its own.
  const read = (key) => [...new Set([...src.matchAll(new RegExp(`${R}\\.${key}\\??\\.(${ID})|${R}\\.${key}\\s*\\[\\s*['"]([\\w-]+)['"]\\s*\\]`, 'g'))].map((m) => m[1] ?? m[2]))];
  const valueOf = (key, k) => {
    const at = `${R}\\.${key}(?:\\??\\.${k}\\b|\\s*\\[\\s*['"]${k}['"]\\s*\\])`;
    const word = new RegExp(`${at}\\s*[!=]==?\\s*['"]([\\w-]+)['"]|['"]([\\w-]+)['"]\\s*[!=]==?\\s*[\\w$.?]*${at}`).exec(src);
    if (word) return word[1] ?? word[2];
    return new RegExp(`(?:Number|parseInt|parseFloat)\\s*\\(\\s*[\\w$.?]*${at}|\\+\\s*[\\w$.?]*${at}`).test(src) || /^(id|page|step|index)$|Id$/.test(k) ? '1' : `${k}-1`;
  };
  const params = read('params').filter((k) => k !== 'value');
  const query = Object.fromEntries(read('query').map((k) => [k, valueOf('query', k)]));
  const nameWord = new RegExp(`${R}\\.name\\s*[!=]==?\\s*['"]([\\w-]+)['"]|['"]([\\w-]+)['"]\\s*[!=]==?\\s*[\\w$.?]*${R}\\.name\\b`).exec(src);
  const nameTable = new RegExp(`\\b(${ID})\\s*\\[\\s*[\\w$.?]*${R}\\.name\\s*\\]`).exec(src);
  const name = (nameWord && (nameWord[1] ?? nameWord[2])) ?? (nameTable ? tableNames(src, nameTable[1])[0] : undefined);
  // A router of the project's own it imports and reads its route from (import router from '@/router';
  // router.currentRoute.value), not the page's: moved to the path too.
  const via = (() => {
    for (const m of src.matchAll(/\bimport\s+(?:([A-Za-z_$][\w$]*)|\{\s*([^}]*)\})\s+from\s+['"]([^'"]+)['"]/g)) {
      const [, def, names, spec] = m;
      if (spec === 'vue-router' || !/(^|[/@.-])router(s)?([/.-]|$)/i.test(spec)) continue;
      const named = (names ?? '').split(',').map((x) => x.trim().split(/\s+as\s+/)).find(([a, b]) => new RegExp(`\\b${b ?? a}\\s*\\.\\s*(currentRoute|push|replace)\\b`).test(src));
      if (def && new RegExp(`\\b${def}\\s*\\.\\s*(currentRoute|push|replace)\\b`).test(src)) return { spec };
      if (named) return { spec, named: named[0] };
    }
    return null;
  })();
  if (!base.path && !params.length && !name && !Object.keys(query).length) {
    return { path: '/', why: 'it reads the current route, and no path it expects could be read from its code, so it was drawn at "/"', ...(via ? { via } : {}) };
  }
  const start = base.path && base.path !== '/' ? base.path : name && !params.length ? `/${name}` : '';
  const out = { path: (start + params.map((k) => `/${valueOf('params', k)}`).join('')) || '/' };
  if (params.length || name) out.pattern = (start + params.map((k) => `/:${k}`).join('')) || '/';
  if (name) out.name = name;
  if (Object.keys(query).length) out.query = query;
  if (via) out.via = via;
  return out;
}
// The path a component's code expects from the route's path: a part it cuts from it and looks up in a table or compares
// with a word, or a whole path it compares. → { path } | {}
function routePath(src) {
  const at = (n, key) => '/' + [...Array(Math.max(0, n - 1)).fill('page'), key].join('/');
  const own = (names) => names.find((k) => new RegExp(`(?:\\(|=|:)\\s*['"]${k}['"]`).test(src)) ?? names[0];
  // A part cut from a path and kept in a name (const base = path.split('/')[1]), or looked up as it is cut.
  for (const m of src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(${ID})\\s*=\\s*[^;\\n]*?\\.split\\(\\s*['"]\\/['"]\\s*\\)\\s*\\[\\s*(\\d+)\\s*\\]`, 'g'))) {
    const [, part, n] = m;
    if (Number(n) < 1) continue;
    for (const t of src.matchAll(new RegExp(`\\b(${ID})\\s*\\[\\s*${part}\\s*\\]`, 'g'))) {
      const names = tableNames(src, t[1]);
      if (names.length) return { path: at(Number(n), own(names)) };
    }
    const word = new RegExp(`\\b${part}\\s*===?\\s*['"]([\\w-]+)['"]|['"]([\\w-]+)['"]\\s*===?\\s*${part}\\b`).exec(src);
    if (word) return { path: at(Number(n), word[1] ?? word[2]) };
  }
  for (const t of src.matchAll(new RegExp(`\\b(${ID})\\s*\\[[^\\]\\n]*?\\.split\\(\\s*['"]\\/['"]\\s*\\)\\s*\\[\\s*(\\d+)\\s*\\]\\s*\\]`, 'g'))) {
    const names = tableNames(src, t[1]);
    if (names.length && Number(t[2]) >= 1) return { path: at(Number(t[2]), own(names)) };
  }
  const whole = /\.path\s*(?:===?\s*|\.startsWith\(\s*)['"](\/[\w/-]*)['"]/.exec(src) ?? /['"](\/[\w/-]*)['"]\s*===?\s*[\w$.]*\.path\b/.exec(src);
  return whole ? { path: whole[1] } : {};
}

// routeFor, with a router it imports by a relative path (../router) named by its file, as the page loads it.
function routeOf(text, file) {
  const r = routeFor(text);
  return r?.via?.spec?.startsWith('.') ? { ...r, via: { ...r.via, spec: resolve(dirname(file), r.via.spec) } } : r;
}

// The ids the project's components teleport to (<teleport to="#modals-overlay">), its App making them on its page.
export function teleportTargets(ROOT) {
  const out = new Set();
  const walk = (d) => {
    let names; try { names = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.name.startsWith('.') || /^(node_modules|figma)$/.test(e.name) || isTestFolder(e.name)) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!/\.vue$/.test(e.name)) continue;
      let src; try { src = readFileSync(p, 'utf8'); } catch { continue; }
      for (const m of src.matchAll(/<teleport\b[^>]*?\bto\s*=\s*["']#([\w-]+)["']/gi)) out.add(m[1]);
      // One chosen as it draws (:to="target"): every id the component's own code could choose.
      if (/<teleport\b[^>]*?\s(?::|v-bind:)to\s*=/i.test(src)) for (const m of src.matchAll(/(['"`])#([\w-]+)\1/g)) out.add(m[2]);
    }
  };
  walk(join(ROOT, 'src'));
  return [...out].sort();
}

// A store that keeps the screen's size for the components to read is told of it by the product's app, as the window
// changes size (addEventListener('resize', handler), the handler calling store.updateBreakpoint()). A page drawn without
// that app is told the same way, or a phone is drawn with what only a wide screen shows.
// → [{ spec, named, action }]
export function screenStores(ROOT) {
  for (const f of ['src/App.vue', 'App.vue', 'app.vue', 'src/main.js', 'src/main.ts']) {
    let src; try { src = readFileSync(join(ROOT, f), 'utf8'); } catch { continue; }
    const out = [];
    for (const [, handler] of src.matchAll(/addEventListener\(\s*['"]resize['"]\s*,\s*([\w$]+)/g)) {
      const at = src.search(new RegExp(`(?:const|let|function)\\s+${handler.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}\\b`));
      const from = at < 0 ? -1 : src.indexOf('{', at), body = from < 0 ? null : literalAt(src, from);
      for (const [, store, action] of (body ?? '').matchAll(/\b([\w$]+)\.([\w$]+)\(\s*\)/g)) {
        const named = src.match(new RegExp(`(?:const|let)\\s+${store.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}\\s*=\\s*(use[\\w$]+)\\(\\s*\\)`))?.[1];
        const spec = named && src.match(new RegExp(`import\\s*\\{[^}]*\\b${named}\\b[^}]*\\}\\s*from\\s*['"]([^'"]+)['"]`))?.[1];
        if (spec && !out.some((x) => x.named === named && x.action === action)) out.push({ spec: spec.startsWith('.') ? '/' + relative(ROOT, resolve(ROOT, dirname(f), spec)).split('\\').join('/') : spec, named, action });
      }
    }
    if (out.length) return out;
  }
  return [];
}

// What the project's own entry installs on its app (src/main.js: app.use(i18n), app.component('BaseIcon', BaseIcon),
// app.directive('mask', mask)), each read from the import that names it, so each instance on the page gets the same:
// a component that calls $t, renders <BaseIcon> or uses v-mask draws as it does in the product. A translation function
// or any other the entry installs another way is given the same way too:
// - set on every component (app.config.globalProperties.$t = i18n.global.t): 'global', its name and where it is read
//   (path: ['global', 't']);
// - provided (app.provide('translate', translate), app.provide(I18N_KEY, i18n)): 'provide', its key (a word, or an
//   import: keySpec);
// - mixed into every component (app.mixin(translations)): 'mixin';
// - installed by a function of the project's own that is handed the app (setupI18n(app), registerPlugins(app)): 'call'.
// Each in the entry's order. The store and the router are left to the page's own (appPlugins), and an option passed
// with a plugin is not, as it may name what the entry builds around it.
// → [{ kind: 'import' | 'use' | 'component' | 'directive' | 'global' | 'provide' | 'mixin' | 'call', name?, spec, named?,
// path?, key?, keySpec?, keyNamed? }]
export function appSetup(ROOT) {
  for (const entry of ['src/main.ts', 'src/main.js', 'src/main.mts', 'main.ts', 'main.js']) {
    let text; try { text = readFileSync(join(ROOT, entry), 'utf8'); } catch { continue; }
    text = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const app = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*createApp\s*\(/.exec(text)?.[1];
    if (!app) return [];
    const imports = new Map(), own = [];
    for (const m of text.matchAll(/^\s*import\s+([^'"]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
      const [, what, from] = m;
      const spec = from.startsWith('.') ? '/' + relative(ROOT, join(ROOT, dirname(entry), from)).split(sep).join('/') : from;
      if (/^(\/|@\/|~\/)/.test(spec) && !own.includes(spec)) own.push(spec);
      const def = /^([A-Za-z_$][\w$]*)/.exec(what.trim())?.[1];
      if (def && !what.trim().startsWith('{') && !what.trim().startsWith('*')) imports.set(def, { spec });
      for (const n of (/\{([^}]*)\}/.exec(what)?.[1] ?? '').split(',')) {
        const [a, b] = n.trim().split(/\s+as\s+/);
        if (a) imports.set((b ?? a).trim(), { spec, named: a.trim() });
      }
    }
    // The project's own modules the entry imports, first and in its order (its App, router, stores): loaded before any
    // component, so modules that import each other start in the order the product starts them, never halfway.
    const out = own.map((spec) => ({ kind: 'import', spec }));
    const skip = (id, src) => /^(createPinia|router)$/i.test(id) || /(^|\/)router(\/|$)|^vue-router$|^pinia$/i.test(src.spec);
    // A value read from an import, as it is or through its fields (i18n.global.t): the import and the fields.
    const valueOf = (expr) => { const [id, ...path] = String(expr).trim().split(/\s*\??\.\s*/); const src = /^[A-Za-z_$][\w$]*$/.test(id) && path.every((k) => /^[A-Za-z_$][\w$]*$/.test(k)) ? imports.get(id) : null; return src ? { ...src, ...(path.length ? { path } : {}) } : null; };
    const found = [];
    const call = new RegExp(`\\b${app}\\s*\\.\\s*(use|component|directive|provide|mixin)\\s*\\(([^)]*)\\)`, 'g');
    for (const m of text.matchAll(call)) {
      const args = m[2].split(',').map((x) => x.trim());
      if (m[1] === 'use') {
        const id = /^[A-Za-z_$][\w$]*$/.test(args[0]) ? args[0] : null, src = id && imports.get(id);
        if (src && !skip(id, src)) found.push([m.index, { kind: 'use', ...src }]);
      } else if (m[1] === 'mixin') {
        const src = valueOf(args[0]);
        if (src) found.push([m.index, { kind: 'mixin', ...src }]);
      } else if (m[1] === 'provide') {
        const word = /^['"]([^'"]+)['"]$/.exec(args[0] ?? '')?.[1], keySrc = word ? null : valueOf(args[0] ?? ''), src = valueOf(args[1] ?? '');
        if (src && (word || (keySrc && !keySrc.path))) found.push([m.index, { kind: 'provide', ...src, ...(word ? { key: word } : { keySpec: keySrc.spec, ...(keySrc.named ? { keyNamed: keySrc.named } : {}) }) }]);
      } else {
        const name = /^['"]([^'"]+)['"]$/.exec(args[0] ?? '')?.[1], src = imports.get(args[1] ?? '');
        if (name && src) found.push([m.index, { kind: m[1], name, ...src }]);
      }
    }
    for (const m of text.matchAll(new RegExp(`\\b${app}\\s*\\.\\s*config\\s*\\.\\s*globalProperties\\s*(?:\\.\\s*([A-Za-z_$][\\w$]*)|\\[\\s*['"]([^'"]+)['"]\\s*\\])\\s*=\\s*([A-Za-z_$][\\w$.?\\s]*?)\\s*(?:;|\\n|$)`, 'gm'))) {
      const src = valueOf(m[3]);
      if (src) found.push([m.index, { kind: 'global', name: m[1] ?? m[2], ...src }]);
    }
    // A function of the project's own handed the app and nothing else, named for what it installs (setupI18n(app),
// registerPlugins(app)), never one that mounts it: it installs what it installs.
    for (const m of text.matchAll(new RegExp(`(?:^|[;\\n{}])\\s*(?:await\\s+)?([A-Za-z_$][\\w$]*)\\s*\\(\\s*${app}\\s*\\)`, 'gm'))) {
      const src = imports.get(m[1]);
      if (src && /^(\/|@\/|~\/|\.)/.test(src.spec) && /setup|install|regist|plugin|i18n|translat|locale|provide/i.test(m[1]) && !/mount/i.test(m[1]) && !skip(m[1], src)) found.push([m.index, { kind: 'call', ...src }]);
    }
    return [...out, ...found.sort((a, b) => a[0] - b[0]).map(([, x]) => x)];
  }
  return [];
}

// The page's module: each component imported by its own path, mounted once per variant in a box that names it
// (data-dse-component, data-dse-case), and given back what it reports, as the page that uses it would: an
// update:<prop> event sets that prop, a toggle's click flips the state it was told. plugins (appPlugins): each instance
// gets a Pinia of its own and a router on a page of its own, from the project's packages, unless the project's app
// (Nuxt's) already gives them.
export function harnessModule(groups, styles = [], plugins = {}) {
  return `${styles.map((s) => `import ${JSON.stringify(s)};`).join('\n')}
import { createApp, h, nextTick, reactive } from 'vue';
${plugins.pinia ? "import { createPinia } from 'pinia';\n" : ''}${plugins.router ? "import { createRouter, createMemoryHistory } from 'vue-router';\n" : ''}const GROUPS = ${JSON.stringify(groups.map(({ name, stories, role, cases, options, fill, connect, frame, fallback, numeric, icons, refs, route, alone, file, inner, places }) => ({ name, ...(stories ? { stories } : {}), ...(inner ? { inner } : {}), ...(places ? { places } : {}), role, cases, options: options ?? {}, fill: fill ?? {}, connect: connect ?? [], frame: frame ?? null, fallback: fallback ?? [], numeric: numeric ?? [], icons: icons ?? [], refs: refs ?? [], route: route ?? null, alone: !!alone, ...(alone ? { file } : {}) }))).replace(/</g, '\\u003c')};
const LOAD = {
${groups.map((g) => `  ${JSON.stringify(g.name)}: () => import(${JSON.stringify(g.file)}),`).join('\n')}
};
// A router of the project's own a component drawn alone reads its route from (routeFor's via), loaded to be moved.
const ROUTERS = {
${groups.filter((g) => g.alone && g.route?.via?.spec).map((g) => `  ${JSON.stringify(g.name)}: () => import(${JSON.stringify(g.route.via.spec)}),`).join('\n')}
};
const routed = new Set();
// What the project's entry installs on its app (appSetup), each loaded once; one that does not load is said, the rest kept.
const SETUP = [
${(plugins.setup ?? []).map((x) => `  { kind: ${JSON.stringify(x.kind)}, name: ${JSON.stringify(x.name ?? null)}, named: ${JSON.stringify(x.named ?? null)}, path: ${JSON.stringify(x.path ?? [])}, key: ${JSON.stringify(x.key ?? null)}, keyNamed: ${JSON.stringify(x.keyNamed ?? null)}, load: () => import(${JSON.stringify(x.spec)})${x.keySpec ? `, keyLoad: () => import(${JSON.stringify(x.keySpec)})` : ''} },`).join('\n')}
];
const squash = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
// The stores that keep the screen's size (screenStores), told of it now and each time it changes.
const SCREENS = [
${(plugins.screens ?? []).map((x) => `  { named: ${inCode(x.named)}, action: ${inCode(x.action)}, load: () => import(${inCode(x.spec)}) },`).join('\n')}
];
const tellScreens = async (app) => { for (const s of SCREENS) { try {
  const store = (await s.load())[s.named](app.config.globalProperties.$pinia), go = () => { try { store[s.action](); } catch (_) { /* drawn as it starts */ } };
  go(); addEventListener('resize', go);
} catch (_) { /* drawn as it starts */ } } };
const SAMPLES = ${JSON.stringify(plugins.samples ?? {})};
// The date a component is given when it reads one and none is passed: the same on every build, never the moment it is
// drawn, so a date picker draws the same and its saved results still hold (it looked changed on every build before).
const SAMPLE_DATE = '2026-01-15T10:30:00';
// Each icon by the name Figma gives it (home-m), as the code names its file (m/home-m).
const ICONS = ${JSON.stringify(plugins.icons ?? {})};
const TEXTY = /(label|title|text|description|caption|heading|subtitle|message|hint|placeholder|content)$/i;
const HUMAN = (d) => { const w = String(d).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(); return w.charAt(0).toUpperCase() + w.slice(1); };
// Where the product's components teleport to (#modals-overlay, made by its App): made on the page, and what each case
// sends there is put back in its own box, so a modal is read as it draws.
const TELEPORTS = ${JSON.stringify(plugins.teleports ?? [])};
for (const id of TELEPORTS) if (!document.getElementById(id)) { const t = document.createElement('div'); t.id = id; t.setAttribute('data-dse-teleport', ''); document.body.append(t); }
const HERE = new Set(document.body.childNodes), TELEPORT = /disabl\\w*teleport|teleport\\w*(disabled|off)/i;
// The case a teleported node is of: a part that loads on its own sends it there late, when another case is being drawn.
const homeOf = (n) => { const i = n.__vueParentComponent, at = i && i.appContext.app && i.appContext.app._container; return at && at.closest ? at.closest('.dse-case') : null; };
const gather = (box) => { for (const id of TELEPORTS) { const t = document.getElementById(id); let to = box; for (const n of [...(t ? t.childNodes : [])]) { to = homeOf(n) || to; if (to) to.append(n); } }
  if (!box) return;
  // One teleported to the page's body itself, its own box left with nothing. What the project's own tools put there (a
  // devtools bar, an error overlay, a script) is nobody's drawing.
  if (!box.querySelector('*')) box.append(...[...document.body.childNodes].filter((n) => !HERE.has(n) && !(n.nodeType === 1 && (/^(script|style|link|vite-error-overlay|nuxt-devtools-frame)$/i.test(n.localName) || /devtools/i.test(n.id + ' ' + (n.getAttribute('class') || '')))))); };
const STATE = ['pressed', 'selected', 'checked', 'expanded', 'open', 'on', 'modelvalue', 'value'];
const BY_ROLE = { togglebutton: ['pressed'], toggle: ['pressed'], checkbox: ['checked'], switch: ['checked'], disclosure: ['expanded'], accordion: ['expanded'], tab: ['selected'] };
// The props the component declares, each given the variant's value (Figma's names matched to the code's, a value
// written as the code's own option writes it, Success as success; True and False as booleans for a Boolean prop); an
// aria- attribute the page adds falls through to its root.
// asked: the case's own label (open=true): what it sets by the code's own name is that, whatever Figma's state says of it.
function fit(C, props, role, options, fill = {}, connect = [], fallback = [], numeric = [], icons = [], asked = '') {
  const set = new Set(String(asked).split(/ \\+ |, /).map((x) => x.split('=')[0]));
  const decl = Array.isArray(C.props) ? Object.fromEntries(C.props.map((k) => [k, {}])) : (C.props || {});
  const out = {};
  for (const [d, spec] of Object.entries(decl)) {
    // Figma's name for it, or the name with what it holds after it (labelContent, iconContent for label, icon).
    // A code name that ends with Figma's (buttonSize for size) when no other prop does.
    const tail = Object.keys(props).filter((k) => squash(k).length > 2 && squash(d).endsWith(squash(k)) && !connect.some((x) => x.role === 'value' && x.code && x.code !== d && x.code in decl && squash(x.figma) === squash(k)) && !Object.keys(decl).some((o) => squash(o) === squash(k)));
    const types = [].concat(spec && spec.type || spec || []);
    // A switch that keeps it where it is drawn is on, unless a case asks for it off.
    if (TELEPORT.test(d) && types.length === 1 && types[0] === Boolean && !set.has(d) && asked !== 'opened') { out[d] = true; continue; }
    if (set.has(d) && Object.hasOwn(props, d) && connect.some((x) => x.code === d) && !connect.some((x) => squash(x.figma) === squash(d))) { out[d] = props[d]; continue; }
    // The project's own Code Connect says which Figma property this prop is (size for buttonSize), first. One it writes
    // only while a property has a value (:figure only with showAmount on) is not that property's value: an on/off
    // takes whether it holds (invalid while status is error), any other is left to what follows.
    const cc = types.some((t) => t === Array || t === Object) ? null : connect.find((x) => x.code === d && x.kind !== 'instance' && !x.event && !x.unclear && !x.bound && (x.kind !== 'boolean' || types.includes(Boolean)) && (x.role !== 'condition' || types.includes(Boolean)));
    // Words its file writes itself while a property is on, or off (layout="row" for Wide).
    const worded = connect.find((x) => x.code === d && x.role === 'condition' && x.fixed != null && !x.unclear && !x.slot), wordedAt = worded && Object.keys(props).find((k) => squash(k) === squash(worded.figma));
    if (wordedAt !== undefined && worded && (worded.equals != null ? squash(props[wordedAt]) === squash(worded.equals) : props[wordedAt] === true || /^(true|yes|on)$/i.test(String(props[wordedAt]))) !== !!worded.negated) { out[d] = worded.fixed; continue; }
    // Its file writes a word of its own for one of Figma's alone (state="positive", for Success): any other is given only
    // where the code has that very word, never one it does not know.
    if (worded && worded.equals != null && wordedAt !== undefined && connect.filter((x) => x.code === d).every((x) => x.role === 'condition')) { const o = (options[d] || []).find((x) => squash(x) === squash(props[wordedAt])); if (o !== undefined) out[d] = o; continue; }
    const ccHit = cc ? Object.keys(props).find((k) => squash(k) === squash(cc.figma)) : undefined;
    let hit = ccHit ?? Object.keys(props).find((k) => squash(k) === squash(d)) ?? Object.keys(props).find((k) => squash(k).replace(/(content|text|value|swap)$/, '') === squash(d)) ?? (tail.length === 1 ? tail[0] : undefined);
    // Where a slot goes, and words or a yes for a prop that takes a list or an object, are no value of its own.
    if (hit !== undefined && ((props[hit] && typeof props[hit] === 'object' && 'guid' in props[hit]) || (props[hit] !== false && typeof props[hit] !== 'object' && types.length > 0 && types.every((t) => t === Array || t === Object)))) hit = undefined;
    if (hit !== undefined) {
      let v = props[hit];
      if (cc && cc.role === 'condition' && hit === ccHit) v = (cc.equals != null ? squash(v) === squash(cc.equals) : v === true || /^(true|yes|on)$/i.test(String(v))) !== !!cc.negated;
      if (cc && cc.values && cc.values[v] != null) v = cc.values[v];
      if (typeof v === 'string' && ICONS[v] && /icon/i.test(hit + d)) v = ICONS[v];
      if (types.includes(Boolean) && typeof v === 'string') v = /^(true|yes|on)$/i.test(v);
      // A number it does arithmetic on (initialValue.toFixed()), given words: the number they say, else 0.
      if (types.length === 1 && types[0] === Number && typeof v === 'string') v = v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : 0;
      // By the same word, else by the code's own word for that size (Extra small as xs).
      const sized = typeof v === 'string' ? ${JSON.stringify(SIZES)}.find((g) => g.includes(squash(v))) : null;
      const own = (options[d] || []).find((o) => squash(o) === squash(v)) ?? (typeof v === 'string' ? (options[d] || []).find((o) => squash(o) === squash(hit) + squash(v)) : undefined) ?? (sized ? (options[d] || []).find((o) => sized.includes(squash(o))) : undefined);
      out[d] = own !== undefined ? own : v;
    }
    else if ((BY_ROLE[role] || []).includes(squash(d))) out[d] = false;
    // A switch that keeps it where it is drawn instead of teleporting it away (disabledTeleport): on, so it draws in place.
    else if (types.length === 1 && types[0] === Boolean && TELEPORT.test(d)) out[d] = true;
    // A text it passes on to a child as that child's icon (<ac-icon :icon="value">), none given: the icon the pages use most.
    else if (types.length === 1 && types[0] === String && !(spec && typeof spec === 'object' && 'default' in spec) && icons.includes(d) && SAMPLES.icon != null) out[d] = SAMPLES.icon;
    // A text the code takes with no default (an icon's name, a label): the one the project's own pages pass it most.
    else if (types.length === 1 && types[0] === String && !(spec && typeof spec === 'object' && 'default' in spec) && SAMPLES[d] != null) out[d] = SAMPLES[d];
    // A text or an icon with no default and none the pages pass (buttonLabel, buttonIcon): its own name as its words, the
    // icon the pages use most, so the part it draws is there to see, show and hide.
    else if (types.length === 1 && types[0] === String && !(spec && typeof spec === 'object' && 'default' in spec) && /icon$/i.test(d) && SAMPLES.icon != null) out[d] = SAMPLES.icon;
    else if (types.length === 1 && types[0] === String && !(spec && typeof spec === 'object' && 'default' in spec) && TEXTY.test(d)) out[d] = HUMAN(d);
    // A value it shows as it is or as an object's (value: [String, Number, Object]) with no default: words, its own name
    // (a number when it passes it on to a child that takes one, below), so a cell that shows nothing without one draws.
    else if (types.length > 1 && types.includes(String) && !(spec && typeof spec === 'object' && 'default' in spec) && (TEXTY.test(d) || /^value$/i.test(d))) out[d] = SAMPLES[d] != null ? SAMPLES[d] : HUMAN(d);
    // A function it calls as it draws (allowedToShowView, a formatter) and none given: one that allows, so it draws.
    else if (types.length === 1 && types[0] === Function && !(spec && typeof spec === 'object' && 'default' in spec)) out[d] = () => true;
    // A date it reads (pageDate.getFullYear()) and none given: the sample date, the same on every build.
    else if (types.includes(Date) && !(spec && typeof spec === 'object' && 'default' in spec)) out[d] = new Date(SAMPLE_DATE);
    // An object or a list it reads into with no default: an empty one, as a page always passes one, so it draws.
    // (params: Object, or { type: Object } with no default)
    // A list it loops over: the items its template reads (listSamples), else an empty one.
    // One the code falls back from when it is not given (props.language || its own): not given, so the fallback draws.
    else if (!(spec && typeof spec === 'object' && 'default' in spec) && types.length === 1 && (types[0] === Object || types[0] === Array) && (fill[d] || !fallback.includes(d))) out[d] = fill[d] ? JSON.parse(JSON.stringify(fill[d])) : types[0] === Array ? [] : {};
  }
  // A value it passes on to a child that takes a number (childFacing), given words: a number, so the child draws.
  for (const d of numeric) if (typeof out[d] === 'string' && out[d].trim() !== '' && isNaN(Number(out[d]))) out[d] = 1;
  for (const [k, v] of Object.entries(props)) if (/^aria-/.test(k)) out[k] = v;
  // Code Connect's own switches for a part (showIcon gives icon): off, the part is not given. Only a plain one: a part
  // its file writes under a further condition, or reads unclearly, may be one the component always reads.
  for (const x of connect) {
    if (x.kind !== 'boolean' || !x.code || !(x.code in out) || x.unclear || x.equals != null) continue;
    if (set.has(x.code)) continue;   // asked for by its own name
    const at = Object.keys(props).find((k) => squash(k) === squash(x.figma));
    const t = [].concat(decl[x.code] && decl[x.code].type || decl[x.code] || []);
    if (at !== undefined && !t.includes(Boolean) && (x.negated ? props[at] === true || props[at] === 'true' : props[at] === false || props[at] === 'false')) delete out[x.code];
  }
  // Figma's showLabel or hasIcon off, where the code shows the part whenever it is given: the part is not given.
  for (const [k, v] of Object.entries(props)) {
    const part = /^(show|has|with)(.+)$/i.exec(k)?.[2];
    if (!part || (v !== false && v !== 'false') || Object.keys(decl).some((d) => squash(d) === squash(k))) continue;
    // The part's own prop (label for showLabel), or every prop of that part (buttonLabel, buttonIcon for showButton).
    for (const d of Object.keys(decl).filter((x) => squash(x) === squash(part) || squash(x).startsWith(squash(part)))) delete out[d];
  }
  return out;
}
function listeners(C, state) {
  const emits = Array.isArray(C.emits) ? C.emits : Object.keys(C.emits || {});
  const told = Object.keys(state).filter((k) => STATE.includes(squash(k)));
  const apply = (a) => {
    const v = a && typeof a === 'object' && 'target' in a ? (a.type === 'click' ? undefined : a.target.value) : a;
    for (const k of told) {
      if (typeof v === 'boolean') state[k] = v;
      else if (v == null && typeof state[k] === 'boolean') state[k] = !state[k];
      else if (v != null && typeof v !== 'boolean' && !(typeof state[k] === 'boolean')) state[k] = typeof state[k] === 'number' ? Number(v) : v;
    }
  };
  const on = {};
  for (const e of emits) {
    if (e.startsWith('update:')) { const k = Object.keys(state).find((x) => squash(x) === squash(e.slice(7))); if (k) on['onUpdate:' + e.slice(7)] = (v) => { state[k] = v; }; }
    else if (/^(change|toggle|click|input|select)$/.test(e) && !emits.some((x) => x.startsWith('update:'))) on['on' + e[0].toUpperCase() + e.slice(1)] = apply;
  }
  if (!emits.length && told.length) on.onClick = apply;   // a click that reaches its root: the page flips what it told it
  return on;
}
// Inside an app of the project's (Nuxt's), each instance gets what that app gives its own (its plugins, router,
// global components), as it would on one of its pages.
const PARENT = window.__dseParentApp || null;
const inherit = (app) => {
  if (!PARENT) return;
  for (const k of ['provides', 'components', 'directives']) Object.assign(app._context[k], PARENT._context[k]);
  Object.assign(app.config.globalProperties, PARENT.config.globalProperties);
  if (PARENT.$nuxt) app.$nuxt = PARENT.$nuxt;
};
const main = document.getElementById('dse-harness');
const failed = [];
${IN_VIEW}${QUIET}${LOADED}${STUCK}// Why a case could not draw, said in the component's own terms where its message lets it be: a method called on an
// element its template names (ref="field") that is not there in that case, a function its template calls that nothing
// gives it (t(), when no translation is installed by that name), and the other errors a component throws as it draws
// with what it was given (a list method on what is not a list, a value read from nothing, a name nothing defines, a date
// that is not one, a part that draws itself without end, a file that did not load). The message stays after it.
const explain = (g, e) => {
  const m = String(e && e.message || e).split('\\n')[0];
  const r = /^(\\w+)\\.value\\.(\\w+) is not a function|^Cannot read properties of (?:null|undefined) \\(reading '(\\w+)'\\)/.exec(m);
  const called = r ? (r[1] ? g.refs.filter((x) => x.name === r[1]) : g.refs.filter((x) => x.methods.includes(r[3]))) : [];
  if (called.length === 1) return 'it calls ' + called[0].name + '.' + (r[2] || r[3]) + '() as it draws, on the element ref="' + called[0].name + '" names, which its template does not draw in this case (' + m + ')';
  const fn = /^(?:_ctx|\\$setup|_vm)\\.(\\w+) is not a function/.exec(m);
  if (fn) return 'its template calls ' + fn[1] + '(), which nothing gives it: neither its own script nor anything the app\\'s entry installs (' + m + ')';
  return plain(m) || m;
};
const plain = (m) => {
  const said = (s) => s + ' (' + m + ')';
  let r = /^([\\w$.?]+)\\.(map|forEach|filter|find|findIndex|some|every|reduce|flatMap|join|slice|includes|indexOf) is not a function/.exec(m);
  if (r) return said('it calls ' + r[2] + '() on ' + r[1].replace(/^(_ctx|\\$props|__props|props|\\$setup|_vm)\\./, '') + ' as on a list, and what it was given there is not one');
  r = /^([\\w$.?]+) is not (?:iterable|a function or its return value is not iterable)/.exec(m) || /^(.+?) is not iterable/.exec(m);
  if (r) return said('it loops over ' + r[1].replace(/^(_ctx|\\$props|__props|props|\\$setup|_vm)\\./, '') + ', and what it was given there is not a list');
  r = /^([\\w$.?]+) is not a function/.exec(m);
  if (r) return said('it calls ' + r[1].replace(/^(_ctx|\\$props|__props|props|\\$setup|_vm)\\./, '') + '() as it draws, and nothing it was given or installed is that function');
  r = /^Cannot (?:read|set) properties of (undefined|null) \\(reading '([^']+)'\\)/.exec(m);
  if (r) return said('it reads ' + r[2] + ' of a value that was ' + r[1] + ': an input it needs, or a field of one, was not given');
  r = /^Cannot destructure property '([^']+)' of '?([^']+?)'? as it is (undefined|null)/.exec(m);
  if (r) return said('it takes ' + r[1] + ' out of ' + (/^(undefined|null)$/.test(r[2]) ? 'a value' : r[2]) + ' that was ' + r[3] + ': an input it needs was not given');
  r = /^([A-Za-z_$][\\w$]*) is not defined$/.exec(m);
  if (r) return said('its code uses ' + r[1] + ', which nothing on the page defines: a global the product\\'s own page sets, or a name its build replaces');
  if (/^(Invalid time value|Invalid Date)/.test(m)) return said('a date it formats was not a valid date: the date it was given, or one it made from it');
  if (/^Maximum call stack size exceeded/.test(m)) return said('it draws or calls itself without end with what it was given');
  if (/^(Failed to fetch dynamically imported module|Failed to resolve module specifier|error loading dynamically imported module)/.test(m)) return said('a file it loads as it draws did not load on the page');
  r = /^(?:\\[\\w\\s]+\\]\\s*)?(?:injection |inject\\(\\) )?"?([^"]+?)"? (?:not found|is not provided)/i.exec(m);
  if (r) return said('it asks its app for ' + r[1] + ', which the page does not provide');
  return null;
};
// A raw error that names no input (Cannot read properties of undefined (reading 'split')), for a component drawn alone:
// the value that was undefined, read from where the error was thrown in the code the build serves (its stack's first
// frame of the project's own), said as the input that was missing: a prop of its own not given, or given without that
// field, or a value of a part it draws. Unnamed when the stack or the code does not say.
const RAW = /^Cannot read properties of (?:undefined|null) \\(reading '([^']+)'\\)/;
const named = async (g, e, given) => {
  const m = String(e && e.message || e).split('\\n')[0], r = RAW.exec(m);
  if (!r) return null;
  const at = String(e && e.stack || '').split('\\n').map((l) => /(https?:\\/\\/[^\\s()]+?):(\\d+):(\\d+)\\)?\\s*$/.exec(l)).find((x) => x && !/\\/node_modules\\/|\\/@vite\\/|\\/@id\\/|\\/vue-harness\\//.test(x[1]));
  if (!at) return null;
  let code = ''; try { code = await (await fetch(at[1])).text(); } catch (_) { return null; }
  const line = code.split('\\n')[Number(at[2]) - 1] || '', col = Number(at[3]) - 1;
  const key = r[1].replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
  let best = null;
  for (const x of line.matchAll(new RegExp('((?:[A-Za-z_$][\\\\w$]*\\\\??\\\\.)*[A-Za-z_$][\\\\w$]*)\\\\??\\\\.' + key + '(?![\\\\w$])', 'g'))) {
    if (!best || Math.abs(x.index + x[0].length - col) < Math.abs(best.index + best[0].length - col)) best = x;
  }
  if (!best) return null;
  const parts = best[1].replace(/\\?/g, '').split('.').filter((p, i, a) => !(i < a.length - 1 && /^(_ctx|\\$props|__props|props|\\$setup|_vm|this)$/.test(p)));
  if (!parts.length) return null;
  const file = decodeURIComponent(at[1].split('?')[0].split('/').pop());
  const own = at[1].split('?')[0].endsWith(g.file.split('/').pop());
  const decl = Array.isArray(g.C.props) ? g.C.props : Object.keys(g.C.props || {});
  const read = parts.join('.') + '.' + r[1];
  if (own && decl.includes(parts[0])) {
    if (!given.includes(parts[0]) || parts.length === 1) return 'the input ' + parts[0] + ' was missing: it was not given, and ' + file + ' reads ' + read + ' as it draws (' + m + ')';
    return 'the input ' + parts[0] + ' was given without ' + parts.slice(1).join('.') + ': ' + file + ' reads ' + read + ' as it draws (' + m + ')';
  }
  if (own) return parts.join('.') + ' was undefined where ' + file + ' reads ' + read + ': a value of its own, made from something other than its props (a route, a store, what its app gives)' + (g.route && g.route.why ? '; ' + g.route.why : '') + ' (' + m + ')';
  return 'the input ' + parts.join('.') + ' was missing in ' + file + ', a part it draws with what it hands it, which reads ' + read + ' (' + m + ')';
};
const errors = new Map();
(async () => {
const setup = [];
// Every route the project's own router knows, read from it as its module loads (appSetup leaves the router itself to
// the page's own). The router is never installed: only what it knows is, so a control that leads to a route by name
// resolves instead of throwing, and a check that clicks it can tell it apart from one that does nothing.
let known = [];
for (const x of SETUP) {
  try {
    const m = await x.load();
    let v = x.named ? m[x.named] : (m.default ?? m);
    for (const k of x.path || []) v = v == null ? v : v[k];
    let key = x.key;
    if (x.keyLoad) { const km = await x.keyLoad(); key = x.keyNamed ? km[x.keyNamed] : km.default; }
    if (!known.length) { const r = [v, m && m.router, m && m.default].find((c) => c && typeof c.getRoutes === 'function'); if (r) { try { known = r.getRoutes(); } catch (_) { /* a router that cannot say */ } } }
    if (v && x.kind !== 'import') setup.push({ ...x, v, key });
  }
  catch (e) { if (x.kind !== 'import') failed.push({ name: 'the app\\'s ' + (x.name || x.kind), why: String(e && e.message || e).split('\\n')[0] }); }
}
${SLOT_NODES}
const drawn = [], given = {}, apps = new Map();   // the app each box was drawn by
const install = (app) => {
  for (const x of setup) {
    try {
      if (x.kind === 'use') app.use(x.v);
      else if (x.kind === 'component' && !app._context.components[x.name]) app.component(x.name, x.v);
      else if (x.kind === 'directive' && !app._context.directives[x.name]) app.directive(x.name, x.v);
      else if (x.kind === 'global' && !(x.name in app.config.globalProperties)) app.config.globalProperties[x.name] = x.v;
      else if (x.kind === 'provide' && x.key != null && !(x.key in app._context.provides)) app.provide(x.key, x.v);
      else if (x.kind === 'mixin') app.mixin(x.v);
      else if (x.kind === 'call' && typeof x.v === 'function') x.v(app);
    } catch (e) { /* one the app already has, or that cannot be installed twice: the rest still installed */ }
  }
};
for (const g of GROUPS) {
  const sec = document.createElement('section'); sec.setAttribute('data-dse-component', g.name); sec.setAttribute('aria-label', g.name); main.append(sec);
  let C = null;
  try { C = (await dseLoad(LOAD[g.name])).default; } catch (e) { const m = String(e && e.message || e).split('\\n')[0]; failed.push({ name: g.name, component: g.name, why: plain(m) || m }); continue; }
  if (!C) { failed.push({ name: g.name, component: g.name, why: 'no component exported' }); continue; }
  sec.__dseOf = C;   // what its examples are of, for telling its own parts from what is put in it (putIn)
  drawn.push({ g, sec, C });
  g.C = C;
  for (const c of window.__dseFirstCase ? g.cases.slice(0, 1) : g.cases) {
    if (await dseStuck(g, c)) continue;
    const box = document.createElement('div'); box.className = 'dse-case'; box.setAttribute('data-dse-case', c.label); sec.append(box);
    // A page fills the window at whatever size it is, so it is drawn again as the window changes; a screen has Figma's size.
    if (g.frame === 'window') { box.style.width = '100%'; box.style.height = '100vh'; }
    else if (g.frame) { box.style.width = g.frame[0] + 'px'; box.style.height = g.frame[1] + 'px'; }
    // A case asked for as its code is written (bare) is given that and nothing else.
    // What it leaves for the product to give (holes) is what the component as it opens is given there.
    const lent = c.holes ? fit(C, c.like || {}, g.role, g.options, g.fill, g.connect, g.fallback, g.numeric, g.icons) : {};
    const state = reactive(c.bare ? { ...Object.fromEntries((c.holes || []).filter((n) => lent[n] != null).map((n) => [n, lent[n]])), ...(c.attrs || {}), ...(c.props || {}) } : fit(C, c.props, g.role, g.options, g.fill, g.connect, g.fallback, g.numeric, g.icons, c.label));
    // One that teleports itself away is held in place in every drawing: its code is drawn so too, though it never says it.
    if (c.bare) for (const [d, spec] of Object.entries(Array.isArray(C.props) ? {} : C.props || {})) if (!(d in state) && TELEPORT.test(d) && [].concat(spec && spec.type || spec || [])[0] === Boolean) state[d] = true;
    dseKeep(g.name, c.label, { ...state });
    const slots = c.slots ? Object.fromEntries(Object.entries(c.slots).map(([n, html]) => [n, () => dseNodes(html, (tag, attrs, kids) => h(tag, attrs, kids))])) : undefined;
    if (!given[g.name]) given[g.name] = Object.keys(state);
    const app = createApp({ render: () => h(C, { ...state, ...listeners(C, state) }, slots) });
    app.config.errorHandler = (e) => { const f = { name: g.name + ' (' + c.label + ')', component: g.name, case: c.label, of: g.cases.length, why: explain(g, e) }; failed.push(f); if (g.alone) errors.set(f, [e, Object.keys(state)]); };
    app.config.warnHandler = () => {};
    inherit(app);
    install(app);
${plugins.pinia ? "    if (!app.config.globalProperties.$pinia) app.use(createPinia());\n    await tellScreens(app);\n" : ''}${plugins.router ? "    if (!app.config.globalProperties.$router) {\n      // A component drawn alone that reads the route: at the path its code expects, on a route of the pattern and name\n      // it reads, with its query (routeFor).\n      const own = g.alone && g.route && g.route.pattern ? [{ path: g.route.pattern, ...(g.route.name ? { name: g.route.name } : {}), component: { render: () => null } }] : [];\n      // The project's own routes beside it, by the name and the path its code pushes, each drawing nothing: the page is\n      // drawn by the showroom, not by a route, so what they add is that a push resolves and the history moves.\n      const theirs = known.filter((r) => r.path && !r.path.includes(':pathMatch') && !own.some((o) => o.path === r.path || (r.name && o.name === r.name))).map((r) => ({ path: r.path, ...(r.name ? { name: r.name } : {}), component: { render: () => null } }));\n      const router = createRouter({ history: createMemoryHistory(), routes: [...own, ...theirs, { path: '/:any(.*)*', component: { render: () => null } }] });\n      app.use(router);\n      if (g.alone && g.route && g.route.path && (g.route.path !== '/' || g.route.query)) { try { await router.push({ path: g.route.path, query: g.route.query || {} }); await router.isReady(); } catch (_) { /* drawn at '/' */ } }\n    }\n" : ''}    // The project's own router it reads its route from, moved to that path once.
    if (ROUTERS[g.name] && !routed.has(g.name)) {
      routed.add(g.name);
      try {
        const m = await ROUTERS[g.name](), r = g.route.via.named ? m[g.route.via.named] : (m.default || m.router);
        if (r && typeof r.push === 'function') { await r.push(g.route.path + (g.route.query ? '?' + new URLSearchParams(g.route.query) : '')); if (typeof r.isReady === 'function') await r.isReady(); }
      } catch (_) { /* drawn where that router is */ }
    }
    // Whichever router this app ended up with - the project's own, where it has one, else the one above. A check\n    // that clicks a control reads it to tell a control that leads somewhere from one that does nothing: a memory\n    // history never moves location.href, so a routed page looked inert (prototype-render.mjs).\n    try { window.__dseRouter = app.config.globalProperties.$router || window.__dseRouter || null; } catch (_) { /* no router here */ }\n    apps.set(box, app);\n    try { app.mount(box); } catch (e) { const f = { name: g.name + ' (' + c.label + ')', component: g.name, case: c.label, of: g.cases.length, why: explain(g, e) }; failed.push(f); if (g.alone) errors.set(f, [e, Object.keys(state)]); }
    gather(box);
  }
}
// Whether a part in what a box drew is still being loaded (defineAsyncComponent). One whose loading failed never comes.
const coming = (box) => {
  const go = (v) => {
    if (!v || typeof v !== 'object') return false;
    if (v.component) return (!!v.type.__asyncLoader && !v.type.__asyncResolved) || go(v.component.subTree);
    if (v.suspense) return go(v.suspense.pendingBranch) || go(v.suspense.activeBranch);
    return Array.isArray(v.children) && v.children.some(go);
  };
  return go(box._vnode);
};
const awaited = () => [...apps.keys()].some((box) => {
  const name = box.closest('[data-dse-component]').getAttribute('data-dse-component'), label = box.getAttribute('data-dse-case');
  return !failed.some((f) => f.component === name && f.case === label) && coming(box);
});
// What the components load on their own (an async part, an icon fetched) arrives after they mount: the page is read
// once nothing has changed in it for a moment and no part is still loading (at most eight seconds). By the moment alone,
// a part that took longer on a busy computer was left out of its own drawing.
await new Promise((done) => {
  let t = null;
  const fin = () => { mo.disconnect(); clearTimeout(t); done(); };
  const still = () => { if (awaited()) t = setTimeout(still, 400); else fin(); };
  const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(still, 400); });
  mo.observe(main, { subtree: true, childList: true, attributes: true, characterData: true });
  t = setTimeout(still, 400); setTimeout(fin, 8000);
});
// One that drew nothing, or stopped, by itself (a shelf with no books, a tab outside its tabs): drawn as its own team's
// story shows it, as React's is. What the case itself chooses (a size, a switch) is set over the story's.
gather(null);   // what came late, each to its own case
const STORY = {${[...new Set(groups.flatMap((g) => (g.stories ?? []).map((s) => s.file)))].map((f) => `${inPage(f)}: () => import(${inPage(f)})`).join(', ')}};
const quiet = () => new Promise((r) => setTimeout(r, 60));
const ownIn = (v, C) => {
  if (!v || typeof v !== 'object') return null;
  if (v.component) return v.component.type === C ? v.el : ownIn(v.component.subTree, C);
  for (const k of Array.isArray(v.children) ? v.children : []) { const e = ownIn(k, C); if (e) return e; }
  return null;
};
// The components it holds that its options are set on (the field of a date picker, in its size), each found by its tag in
// what this one drew. → { tag: [instance] }
const heldIn = (app, C, tags) => {
  const met = {}, flatName = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''), named = Object.fromEntries(tags.map((t) => [flatName(t), t]));
  const go = (v, on) => {
    if (!v || typeof v !== 'object') return;
    if (v.component) { const k = v.component.type, t = on && k !== C && named[flatName(k.name || k.__name)]; if (t) (met[t] ||= []).push(v.component); go(v.component.subTree, on || k === C); return; }
    for (const k of Array.isArray(v.children) ? v.children : []) go(k, on);
  };
  if (app && app._instance) go(app._instance.vnode && app._instance.vnode.component ? app._instance.vnode : { component: app._instance }, false);
  return met;
};
// Each given its option, wherever it stands in there. The texts its story leaves out are Figma's words, as the component's
// Code Connect file writes them. → what the first of each stands at, or null when one asked for is not there
const giveInner = async (app, C, g, set) => {
  const { reads = {}, words = {} } = g.inner || {}, tags = [...new Set([...Object.keys(reads), ...Object.keys(set || {})])], met = heldIn(app, C, tags);
  if (Object.keys(set || {}).some((t) => !met[t])) return null;
  const put = (i, k, v) => {
    if (!(k in i.props)) return;
    const d = i.type.props && !Array.isArray(i.type.props) ? i.type.props[k] : null, types = [].concat((d && d.type) || (typeof d === 'function' || Array.isArray(d) ? d : []));
    i.props[k] = v !== null ? v : d && d.default !== undefined ? (typeof d.default === 'function' && !types.includes(Function) ? d.default(i.props) : d.default) : types.includes(Boolean) ? false : undefined;
  };
  for (const [t, all] of Object.entries(met)) for (const i of all) {
    for (const [k, v] of Object.entries(words[t] || {})) if (i.props[k] == null || i.props[k] === '') put(i, k, v);
    for (const [k, v] of Object.entries((set || {})[t] || {})) put(i, k, v);
  }
  await nextTick(); await quiet();
  return Object.fromEntries(Object.entries(met).map(([t, all]) => [t, dseInner([...new Set([...(reads[t] || []), ...Object.keys((set || {})[t] || {})])], all[0].props)]));
};
const undrawn = (box, g, c, no) => { box.replaceChildren(); failed.push({ name: g.name + ' (' + c.label + ')', component: g.name, case: c.label, of: g.cases.length, why: no }); };
for (const { g, sec, C } of drawn) {
  if (!(g.stories || []).length) continue;
  for (const [i, c] of g.cases.entries()) {
    const box = sec.querySelectorAll('.dse-case')[i], bad = failed.find((f) => f.component === g.name && f.case === c.label);
    // What goes inside it, left for the product: drawn in its story, its own values set over the story's.
    const inner = (c.holes || []).includes('children');
    // Drawn, and without the component its Code Connect file writes in it: its story puts that one there.
    const lacks = !!g.inner && !c.bare && !c.slots && !bad && !!box && !!box.firstElementChild && !Object.keys(heldIn(apps.get(box), C, Object.keys(g.inner.reads))).length;
    // Drawn with none of its named places filled, and so with no word: its story says what goes in each.
    const wants = !!g.places && !c.bare && !c.slots && !bad && !!box && !!box.firstElementChild && !box.textContent.trim();
    if (!box || (inner ? false : c.bare || (box.firstElementChild && !bad && !lacks && !wants))) continue;
    let filled = false;
    for (const s of g.stories) {
      let err = null, app = null;
      const at = document.createElement('div');
      try {
        const m = await STORY[s.file](), st = m[s.story], meta = m.default || {}, types = { ...(meta.argTypes || {}), ...((st && st.argTypes) || {}) };
        const args = { ...(meta.args || {}), ...((st && st.args) || {}) };
        for (const k of Object.keys(args)) { const map = types[k] && types[k].mapping; if (map && Object.hasOwn(map, args[k])) args[k] = map[args[k]]; }
        for (const k of c.off || []) delete args[k];
        if (inner) Object.assign(args, c.attrs || {}, c.props || {}); else for (const [k, v] of Object.entries(fit(C, c.props, g.role, g.options, {}, g.connect, g.fallback, g.numeric, []))) if (!(k in args) ? !(Array.isArray(v) || (v && typeof v === 'object')) : typeof v === 'boolean' || (g.options || {})[k]) args[k] = v;
        const draw = typeof st === 'function' ? st : (st && st.render) || meta.render, live = reactive(args), made = draw ? draw(live, { args: live, argTypes: types, globals: {}, parameters: {} }) : null;
        const Shown = made && made.__v_isVNode ? { render: () => made } : made || { render: () => h(C, live) }, takes = Object.keys(Shown.props || {});
        app = createApp({ render: () => h(Shown, Array.isArray(Shown.props) ? Object.fromEntries(Shown.props.filter((k) => k in live).map((k) => [k, live[k]])) : Object.fromEntries(takes.filter((k) => k in live).map((k) => [k, live[k]]))) });
        app.config.errorHandler = (e) => { err = err || e; }; app.config.warnHandler = () => {};
        inherit(app); install(app);
${plugins.pinia ? "        if (!app.config.globalProperties.$pinia) app.use(createPinia());\n" : ''}${plugins.router ? "        if (!app.config.globalProperties.$router) app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }));\n" : ''}        app.mount(at); await nextTick(); await quiet();
        const own = app._instance && ownIn(app._instance.subTree, C);
        if (err || !at.firstElementChild || !own || (wants && !at.textContent.trim()) || (lacks && !Object.keys(heldIn(app, C, Object.keys(g.inner.reads))).length)) { app.unmount(); continue; }
        if (own.nodeType === 1) box.replaceChildren(own); else box.replaceChildren(...at.childNodes);
        dseKeep(g.name, c.label, made ? { ...args, children: made } : args);
        if (bad) failed.splice(failed.indexOf(bad), 1);
        apps.set(box, app); filled = true;
        break;
      } catch (_) { try { app && app.unmount(); } catch (e) { /* never mounted */ } }
    }
    // The component it holds, written by the code with a prop of its own: that one, among what the story puts there.
    if (inner && c.inner && !filled) undrawn(box, g, c, 'its example gives no ' + c.holes.join(', '));
  }
}
// An option set on a component it holds is drawn on that one. Nowhere in this drawing, it would draw nothing of its own, so
// it is no drawing of that option.
for (const { g, sec, C } of drawn) if (g.inner || g.cases.some((c) => c.inner)) for (const [c, box] of g.cases.map((c, i) => [c, sec.querySelectorAll('.dse-case')[i]])) {
  if (!box || !box.firstElementChild || c.slots || (c.bare && !(c.holes || []).includes('children')) || failed.some((f) => f.component === g.name && f.case === c.label)) continue;
  let met = null; try { met = await giveInner(apps.get(box), C, g, c.inner); } catch (_) { /* it draws no more so */ }
  if (met) { if (Object.keys(met).length) window.__dseGiven[g.name][c.label].inner = met; }
  else if (c.bare) undrawn(box, g, c, 'its example holds no ' + Object.keys(c.inner || {}).join(', ')); else if (c.inner) box.setAttribute('data-dse-gone', '');
}
for (const b of main.querySelectorAll('[data-dse-gone]')) b.remove();
// A component that drew nothing in any case, with nothing thrown (its template shows nothing for what it was given):
// said, with the props it was given none for, so the page says why of every component it does not draw.
await dseQuiet();
for (const { g, sec, C } of drawn) {
  if (g.cases.length === 0 || failed.some((f) => f.component === g.name)) continue;
  if ([...sec.querySelectorAll('.dse-case')].some((b) => b.firstElementChild)) continue;
  const decl = Array.isArray(C.props) ? C.props : Object.keys(C.props || {});
  const none = decl.filter((d) => !(given[g.name] || []).includes(d));
  failed.push({ name: g.name, component: g.name, why: 'it drew nothing in any of its ' + g.cases.filter((c) => !c.aside).length + ' case' + (g.cases.filter((c) => !c.aside).length === 1 ? '' : 's') + ': its template shows nothing for the props it was given' + (none.length ? ' (none given for ' + none.join(', ') + ')' : '') });
}
// An error of a component drawn alone said in no terms of its own: the input that was missing (named), else the route
// it reads that may not be one it expects (routeFor's why).
for (const [f, [e, given]] of errors) {
  const raw = String(e && e.message || e).split('\\n')[0];
  if (f.why !== raw && f.why !== plain(raw)) continue;   // already said in its own terms
  const g = GROUPS.find((x) => x.name === f.component);
  let why = null; try { why = g && await named(g, e, given); } catch (_) { /* said as it was */ }
  if (why) f.why = why; else if (g && g.route && g.route.why) f.why = g.route.why + ' (' + raw + ')';
}
window.__dseHarnessFailed = failed;
window.__dseHarnessReady = true;
})();
`;
}

// What the page of components drawn from their code says it could not draw (window.__dseHarnessFailed), per component:
// each component its own code stopped from drawing (an error it threw as it drew, a file that did not load, nothing
// drawn) once, with why and in how many of its cases. That is the component's own and the same on every run of the same
// files, so it is said (notDrawn) and the page is still whole and kept; what the page itself could not set up (the app's
// i18n did not load) is not drawn for every component, and is tried again (unrendered).
// → { notDrawn: ['planner (no month names, in 12 of its 14 cases)'], unrendered: ["the app's i18n (…)"] }
export function harnessNotDrawn(failed = []) {
  const notDrawn = [], unrendered = [], by = new Map();
  for (const f of failed ?? []) {
    if (f?.closed) continue;   // a dialog that leaves the page once closed: as it is meant to be
    if (!f?.component) { unrendered.push(`${f?.name} (${f?.why})`); continue; }
    const g = by.get(f.component) ?? { whys: [], cases: new Set(), of: f.of ?? null, whole: false };
    if (!g.whys.includes(f.why)) g.whys.push(f.why);
    if (f.case != null) g.cases.add(f.case); else g.whole = true;
    by.set(f.component, g);
  }
  for (const [name, g] of by) {
    const where = g.whole || !g.of ? '' : g.cases.size >= g.of ? ', in every case' : `, in ${g.cases.size} of its ${g.of} cases`;
    notDrawn.push(`${name} (${g.whys.slice(0, 2).join('; ')}${g.whys.length > 2 ? `; and ${g.whys.length - 2} more` : ''}${where})`);
  }
  return { notDrawn, unrendered };
}

// The page around the module: the system's own surface and text colour (pageColours), no motion.
const PAGE_STYLE = (surface, ink) => `body{margin:0;padding:16px;font-family:Inter,system-ui,sans-serif;${surface ? `background:var(${surface});` : ''}${ink ? `color:var(${ink});` : ''}}.dse-case{display:block;margin:0 0 12px}*,*::before,*::after{transition:none!important;animation:none!important}`;
const PAGE = (surface, ink, { head = '', script = `<script type="module" src="/${OUT_DIR}/vue-harness/entry.js"></script>`, lang = 'en' } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Components</title>
<style data-dse-page>${PAGE_STYLE(surface, ink)}
/* the build's own tools for a developer, never part of what is drawn */
#__vue-devtools-container__, #__vue-inspector-container__, nuxt-devtools-frame { display: none !important }</style>${head}</head>
<body><main id="dse-harness"><h1>Components</h1></main>
${script}</body></html>`;

// The message of an error, its first line.
const why1 = (e) => String(e?.message ?? e).split('\n')[0];

// The harness for a project: its Vue components (a .vue file each) in their variants, served by its own build.
// names: the components to render; locate(name) → its file; read(file) → its text. alone: each is a component drawn on
// its own, given what its code reads besides its props: the items of a list inside an object (objectSamples), a name
// from the folder it globs (asyncChoices), the route it expects (routeFor), and an error it throws named by the input
// that was missing. A page drawn as a whole (page-render.mjs) leaves it off and is drawn as it always was.
// → { url, close (a promise once it has stopped), groups, missing: [why], build: 'Vite' | 'Nuxt' | 'Vue CLI' |
// 'webpack' }, or { url: null, why } when nothing can be rendered.
export async function startVueHarness(ROOT, cfg, names, { propsSnap = {}, locate, read = (f) => readFileSync(f, 'utf8'), max = cfg.a11y?.maxVariants ?? 16, alone = false, cases: extra = {}, playground = null, onlyCases = false, page = false } = {}) {
  const groups = [], missing = [], samples = propSamples(ROOT), icons = iconPaths(ROOT), pageData = pageSamples(ROOT);
  let keyed = null;   // keyedNames, read once, with the first component
  let kinds = null;   // propKinds, read once, with the first component
  // The examples the design team placed in Figma (--figma-examples), each component opened as one of them.
  let examples = null; try { examples = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotExamples ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))), 'utf8')); } catch { /* not read yet */ }
  // The project's own Code Connect files, pairing each Figma property with the code's prop (code-connect-map.mjs).
  const { codeConnectMaps, codeConnectFor, fitConnect } = await import('./code-connect-map.mjs');
  let ccInclude = null; try { ccInclude = JSON.parse(readFileSync(join(ROOT, 'figma.config.json'), 'utf8'))?.codeConnect?.include ?? null; } catch { /* none */ }
  const ccMaps = codeConnectMaps(ROOT, { include: ccInclude });
  const { harnessCases, variantsFromCode, pageColours, codeCases, decidedCases, numberCases, withPictures, playgroundCases, PAGE_CASES, asCode, leftOut, innerOptions, innerCases } = await import('./component-harness.mjs');
  const { textComponentApi, componentSourceFiles } = await import('./component-source.mjs');
  const kindsOf = () => (kinds ??= propKinds(componentSourceFiles(ROOT, cfg), (f) => { try { return textComponentApi(f, read(f)); } catch { return null; } }));
  // A child's declared props, read once per file (a package's too).
  const childApis = new Map();
  const globals = Object.fromEntries(appSetup(ROOT).filter((x) => x.kind === 'component' && !x.named).map((x) => [x.name, x.spec]));
  const childApi = (f, t) => { if (!childApis.has(f)) { let a = null; try { a = textComponentApi(f, t); } catch { /* unreadable */ } childApis.set(f, a); } return childApis.get(f); };
  for (const name of names) {
    const file = locate(name);
    if (!file) { missing.push(`${name} (no component file found)`); continue; }
    if (!/\.vue$/.test(file)) continue;
    // A Showroom screen (showroom/<Screen>.vue): a whole page made of the system's components, drawn once as it is.
    // It is drawn in a frame of Figma's size (its <Screen>.json size): a screen fills the window it is given, and a
    // component in it (a table's fixed columns, a tab group's overflow) settles to the room it finds as it renders.
    if (name.startsWith('showroom:')) {
      let frame = [1280, 800]; try { const m = JSON.parse(readFileSync(resolve(ROOT, file).replace(/\.vue$/, '.json'), 'utf8')); if (Array.isArray(m.size)) frame = m.size; } catch { /* Figma's Laptop */ }
      groups.push({ name, file: resolve(ROOT, file), role: '', cases: [{ label: 'Screen', props: {} }], options: {}, fill: {}, connect: [], from: 'showroom', frame: page ? 'window' : frame }); continue;
    }
    const role = String((propsSnap[name]?.annotations ?? []).map((a) => a?.label ?? '').join(' ').match(/\brole\s*[:=]\s*["']?([a-z][\w-]*)/i)?.[1] ?? '').toLowerCase();
    const named = /^(textbox|textfield|textinput|input|field|searchbox|spinbutton|stepper|numberinput|slider|combobox|listbox|select)$/.test(role);
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    let text = ''; try { text = read(file); } catch { /* unreadable: Figma's variants only */ }
    const fromFigma = Object.keys(propsSnap[name]?.properties ?? {}).length > 0, most = playground ? Math.max(max, PAGE_CASES) : max;
    const api = textComponentApi(file, text);
    // Figma's variants, then a case for each prop only the code has (selected, an alignment it documents), so the
    // Playground can show what its API takes.
    const example = bestExample(examples, name, propsSnap[name]);
    const figmaCases = fromFigma ? harnessCases(propsSnap[name], most, example) : null;
    const cc = codeConnectFor(ccMaps, name, propsSnap[name]?.nodeId); fitConnect(cc, name, api, text);
    const connect = cc?.props ?? [];
    const choices = asyncChoices(ROOT, resolve(ROOT, file), text, keyed ??= keyedNames(ROOT), Object.keys(api.props ?? {}), { globs: alone });
    // Its options its Code Connect file writes on a component it holds: drawn on that one.
    const inner = figmaCases && (playground || onlyCases) ? innerOptions(propsSnap[name], cc?.parts, connect, api, figmaCases[0]?.props) : null;
    const cases = withCaseChoices((figmaCases ? [...innerCases(figmaCases, inner, most), ...decidedCases(propsSnap[name], figmaCases[0]?.props ?? {}, connect), ...codeCases(figmaCases[0]?.props ?? {}, api, playground ? PAGE_CASES : 8, propsSnap[name], connect)] : variantsFromCode(api, text, most, kindsOf())).map((c) => (named ? { ...c, props: { 'aria-label': label, ...c.props } } : c)), choices);
    // Cases asked for beside the component's own (example-draw.mjs: a guideline page's examples), in its code's prop names.
    const opens = cases[0]?.props ?? {}, holed = onlyCases && (extra[name] ?? []).some((c) => c.holes?.length);
    if (onlyCases) cases.length = 0;   // only what was asked for (playground-drawn.mjs: the code a page shows)
    cases.push(...(extra[name] ?? []).map((c) => (c.holes ? { ...c, like: opens } : c)));
    const asked = playground ? playgroundCases(cases, api, playground) : null;
    if (asked) cases.push(...asked.cases);
    if (playground && !onlyCases && cases[0]) cases.push(...numberCases(cases[0], api).slice(0, Math.max(0, PAGE_CASES - cases.length)));
    if (!playground && !onlyCases) cases.splice(0, cases.length, ...withPictures(cases, api, text));   // for a check to look at
    for (const c of cases) if (!c.bare) c.off = leftOut(c.props, api, connect, asCode(c.props, api, connect));
    const options = Object.fromEntries(Object.entries(api.props ?? {}).filter(([, d]) => d.options?.length).map(([k, d]) => [k, d.options]));
    const objects = Object.entries(api.props ?? {}).filter(([, d]) => /^object$/i.test(d.type ?? '') && d.default == null).map(([k]) => k);
    // What it passes on to the children it draws, as they take it (childFacing).
    const declared = Object.keys(api.props ?? {});
    const onward = childFacing(ROOT, resolve(ROOT, file), text, childApi, read, globals);
    const fill = withChoices({ ...objectSamples(text, objects, samples, kindsOf(), { ...onward, keyed, flat: !alone }), ...listSamples(text, declared, samples, example, icons, kindsOf()), ...(pageData[resolve(ROOT, file)] ?? {}) }, choices);
    const fallback = [...new Set([...fallbackProps(text, declared), ...onward.fallback.filter((p) => declared.includes(p) && api.props[p]?.default == null)])];
    // The elements its template names (ref="field") and the methods its code calls on them (field.value.focus()).
    const refs = [...new Set([...String(/<template\b[\s\S]*<\/template>/.exec(text)?.[0] ?? '').matchAll(/\sref\s*=\s*["']([A-Za-z_$][\w$]*)["']/g)].map((m) => m[1]))]
      .map((r) => ({ name: r, methods: [...new Set([...text.matchAll(new RegExp(`\\b${r}\\.value\\??\\.([A-Za-z_$][\\w$]*)\\s*\\(`, 'g'))].map((m) => m[1]))] }));
    // The stories that show it, for one that draws nothing by itself: its own first, then those that use it.
    const abs = resolve(ROOT, file), own = onlyCases && !holed ? null : storyOf(abs, label);
    const stories = onlyCases && !holed ? [] : [own, ...storiesUsing(abs, [label, basename(abs).replace(/\.vue$/, '')]).using].filter(Boolean).filter((s, i, l) => l.findIndex((x) => x.file === s.file && x.story === s.story) === i);
    // One whose slots all have names of their own takes no words between its tags (places); a slot in a comment is none.
    const holes = [...text.matchAll(/<!--[\s\S]*?(?:-->|$)|<slot\b([^>]*)>/g)].filter((m) => m[1] !== undefined).map((m) => /(?:^|\s):?(?:v-bind:)?name\s*=/.test(m[1])), places = holes.length > 0 && holes.every(Boolean);
    groups.push({ name, ...(stories.length ? { stories } : {}), ...(stories.length && places ? { places } : {}), ...(inner ? { inner: { words: inner.words, reads: inner.reads } } : {}), file: resolve(ROOT, file), role, cases, ...(asked ? { pairsOf: asked.pairsOf } : {}), options, fill, connect, fallback, numeric: onward.numeric.filter((p) => declared.includes(p)), icons: onward.icons.filter((p) => declared.includes(p)), refs, ...(alone ? { route: routeOf(text, resolve(ROOT, file)), alone: true } : {}), from: fromFigma ? 'figma' : 'code' });
  }
  if (!groups.length) return { url: null, none: true, why: 'no Vue component file (.vue) for the design system\'s components' };
  const pb = await projectBuild(ROOT);
  if (!pb.kind) return { url: null, why: pb.why };
  if (pb.kind !== 'vite') for (const g of groups) delete g.stories;   // read by Vite's own plugins (storyPlugin): another build reads no story
  // The page's module beside the engine's other output, where the project's build serves it from.
  const dir = join(ROOT, OUT_DIR, 'vue-harness');
  mkdirSync(dir, { recursive: true });
  const themes = [cfg.paths?.themeCSS].flat().filter((f) => f && !/^https?:/.test(f));
  const css = themes.map((f) => { try { return readFileSync(join(ROOT, f), 'utf8'); } catch { return ''; } }).join('\n');
  const colours = pageColours(css);
  const plugins = { ...appPlugins(ROOT), samples, icons, teleports: teleportTargets(ROOT), screens: page ? screenStores(ROOT) : [] };
  const started = pb.kind === 'nuxt' ? await startNuxt(ROOT, pb, dir, groups, cfg, colours, plugins)
    : pb.kind === 'webpack' ? await startWebpack(ROOT, pb, dir, groups, cfg, colours, themes, plugins)
      : await startVite(ROOT, pb, dir, groups, cfg, colours, plugins);
  return started.url ? { ...started, groups, missing, build: pb.label } : { url: null, why: started.why };
}

// Vite: its dev server in middleware mode, the page's module imported by its path from the project's root.
async function startVite(ROOT, pv, dir, groups, cfg, { surface, ink }, plugins = {}) {
  const fromRoot = (f) => '/' + relative(ROOT, f).split(sep).join('/');
  writeFileSync(join(dir, 'entry.js'), harnessModule(groups.map((g) => ({ ...g, file: fromRoot(g.file), ...(g.stories ? { stories: g.stories.map((s) => ({ ...s, file: fromRoot(s.file) })) } : {}) })), globalStyles(ROOT, cfg), plugins));
  const told = buildSaid(ROOT);
  // A story writes its template as text, which only the Vue that carries its compiler reads.
  const stories = [...new Set(groups.flatMap((g) => (g.stories ?? []).map((s) => s.file)))], whole = 'vue/dist/vue.esm-bundler.js';
  const reads = stories.some((f) => { try { return /\btemplate\s*:/.test(readFileSync(f, 'utf8')); } catch { return false; } });
  let vite;
  try {
    vite = await pv.vite.createServer({
      root: ROOT, configFile: pv.config ? join(ROOT, pv.config) : false, plugins: [productPlugin(ROOT, cfg.out), ...pv.plugins, ...(stories.length ? [storyPlugin(stories, pv.vite)] : [])], logLevel: 'silent', customLogger: told.logger, ...(reads ? { resolve: { alias: [{ find: /^vue$/, replacement: whole }] } } : {}), clearScreen: false, appType: 'custom',
      cacheDir: join(ROOT, OUT_DIR, 'vite-cache'),
      server: { middlewareMode: true, hmr: false, watch: null, fs: { strict: false } },
      // Vue, and every package the project's own code imports, is bundled before the page loads: a CommonJS one
      // (moment-timezone) is converted so its default import works, the page never reloads halfway for one found late,
      // and they all share the one Vue.
      optimizeDeps: { noDiscovery: true, include: [reads ? whole : 'vue', ...(plugins.pinia ? ['pinia'] : []), ...(plugins.router ? ['vue-router'] : []), ...runtimeDeps(ROOT)] },
    });
  } catch (e) { return { why: `the project's Vite did not start (${why1(e)})` }; }
  const page = PAGE(surface, ink);
  const http = createServer(async (req, res) => {
    if (req.url.split('?')[0] === '/__dse-vue-harness.html') {
      try { const html = await vite.transformIndexHtml(req.url, page); res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html); }
      catch (e) { res.writeHead(500); return res.end(String(e)); }
    }
    vite.middlewares(req, res, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  const close = () => { try { http.close(); } catch { /* closed */ } return vite.close().catch(() => {}); };
  return { url: `http://127.0.0.1:${http.address().port}/__dse-vue-harness.html`, close, explain: (failed) => told.explain(vite, failed), unserved: told.all };
}

// Nuxt: the project's whole app in its dev server (its modules, plugins, auto-imports and components, the CSS its
// config names), with the page every route shows replaced by the components' own; client-side only, its build files
// beside the engine's other output.
async function startNuxt(ROOT, pb, dir, groups, cfg, { surface, ink }, plugins = {}) {
  const abs = (s) => (s.startsWith('/') ? join(ROOT, s) : s);
  writeFileSync(join(dir, 'entry.js'), harnessModule(groups, globalStyles(ROOT, cfg).map(abs), plugins));
  const main = join(dir, 'Harness.vue');
  writeFileSync(main, `<script setup>
import { onMounted, getCurrentInstance } from 'vue';
const app = getCurrentInstance().appContext.app;
onMounted(() => { window.__dseParentApp = app; import(${JSON.stringify(join(dir, 'entry.js'))}); });
</script>
<template><main id="dse-harness"><h1>Components</h1></main></template>
<style>${PAGE_STYLE(surface, ink)}</style>
`);
  let nuxt = null, listener = null, kit = null, level;
  // Its build says what it does on the console Nuxt's tools share: quiet for as long as it serves the page.
  const quiet = (on) => { if (!kit?.logger) return; if (on) { level = kit.logger.level; kit.logger.level = -Infinity; } else if (level !== undefined) kit.logger.level = level; };
  try {
    kit = await import(pb.kit);
    quiet(true);
    nuxt = await kit.loadNuxt({ cwd: ROOT, dev: true, ready: false, overrides: {
      // Its types too (Nuxt 4.6 writes them apart from the build, in the project's own .nuxt unless told where).
      ssr: false, logLevel: 'silent', telemetry: false, devtools: { enabled: false }, buildDir: join(ROOT, OUT_DIR, 'nuxt-build'), typesDir: join(ROOT, OUT_DIR, 'nuxt-build'),
      vite: { clearScreen: false, logLevel: 'silent', cacheDir: join(ROOT, OUT_DIR, 'vite-cache'), server: { hmr: false } },
      hooks: { 'app:resolve': (app) => { app.mainComponent = main; } },
    } });
    await nuxt.ready();
    await kit.buildNuxt(nuxt);
    const s = nuxt.server;
    if (typeof s?.listen === 'function') listener = await s.listen(0, { hostname: '127.0.0.1', showURL: false, open: false, qr: false, public: false });
    else if (typeof s?.handler === 'function' || typeof s?.fetch === 'function') {
      const handle = typeof s.handler === 'function' ? s.handler : fetchHandler(s.fetch);
      const http = createServer((req, res) => handle(req, res));
      await new Promise((r) => http.listen(0, '127.0.0.1', r));
      listener = { url: `http://127.0.0.1:${http.address().port}/`, close: () => new Promise((r) => http.close(r)) };
    } else throw new Error('its dev server has no way to listen the engine knows');
  } catch (e) { try { await nuxt?.close(); } catch { /* not started */ } quiet(false); return { why: `the project's Nuxt did not start (${why1(e)})` }; }
  const close = () => Promise.allSettled([listener.close?.(), nuxt.close()]).then(() => quiet(false));
  return { url: String(listener.url).replace(/\/?$/, '/'), close };
}

// A server that answers with fetch (a Request in, a Response out), as a Node request handler.
function fetchHandler(fetch) {
  return async (req, res) => {
    try {
      const r = await fetch(new Request(`http://${req.headers.host ?? '127.0.0.1'}${req.url}`, { method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string') }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  };
}

// Webpack, as Vue CLI resolves it (vue.config.js applied) or as the project's webpack.config says: the components
// built once with it, its loaders and plugins (vue-loader, its SCSS), into a folder of the engine's output, then served
// with the page. The token CSS is the page's own stylesheet, so what the build adds can be told from it.
const NOT_FOR_A_PAGE = /^(HtmlWebpackPlugin|HtmlPlugin|CopyPlugin|CopyWebpackPlugin|FriendlyErrorsWebpackPlugin|ESLintWebpackPlugin|ESLintPlugin|ForkTsCheckerWebpackPlugin|ProgressPlugin|PreloadPlugin|PreloadWebpackPlugin|BundleAnalyzerPlugin|HotModuleReplacementPlugin|ReactRefreshPlugin|ReactRefreshWebpackPlugin|InterpolateHtmlPlugin|WebpackManifestPlugin|ManifestPlugin|WorkboxPlugin|GenerateSW|InjectManifest)$/;
// The loaders a config's rules name, as text (a RegExp written out, a function left out), to ask what it reads.
const rulesText = (config) => JSON.stringify(config?.module?.rules ?? [], (k, v) => (v instanceof RegExp ? String(v) : typeof v === 'function' ? undefined : v));
const usesVueLoader = (config) => rulesText(config).includes('vue-loader');
// A rule that reads JSX: one whose test takes a .jsx or a .tsx file and whose loader compiles it (Babel's,
// TypeScript's, SWC's or esbuild's), looked for in its nested rules too (oneOf, rules), as webpack applies them.
const JSX_LOADER = /babel-loader|ts-loader|swc-loader|esbuild-loader/;
export const readsJsx = (config) => {
  const takes = (t) => (t instanceof RegExp ? ['a.jsx', 'a.tsx'].some((f) => t.test(f)) : typeof t === 'string' ? /\.[jt]sx$/.test(t) : Array.isArray(t) ? t.some(takes) : typeof t === 'function' ? ['a.jsx', 'a.tsx'].some((f) => { try { return t(f); } catch { return false; } }) : false);
  const walk = (rules = []) => rules.some((r) => r && typeof r === 'object' && ((takes(r.test) && JSX_LOADER.test(JSON.stringify([r.loader, r.use], (k, v) => (typeof v === 'function' ? undefined : v)) ?? '')) || walk(r.oneOf) || walk(r.rules)));
  return walk(config?.module?.rules);
};
// Run as the project's own build is run, from its folder: Babel, PostCSS, Browserslist and TypeScript all look for
// their config from there, and a config written with paths relative to it resolves them from there.
export async function inProject(ROOT, fn) {
  const was = process.cwd();
  let moved = false;
  try { process.chdir(ROOT); moved = true; } catch { /* a worker cannot move: run from where it is */ }
  try { return await fn(); } finally { if (moved) try { process.chdir(was); } catch { /* gone */ } }
}

// The project's webpack.config, as webpack itself reads it: CommonJS or an ES module, an object, a function of the
// environment (called as a development build) or several configs (the one fits picks, else the first that is not
// for Node). → { config } or { why }.
export async function readWebpackConfig(ROOT, file, { fits = () => true, label = 'webpack' } = {}) {
  const abs = join(ROOT, file);
  try {
    let c;
    // Read fresh every time: a config read once is kept by require, and one changed since would be the old one.
    const req = createRequire(abs);
    try { delete req.cache[req.resolve(abs)]; } catch { /* never read */ }
    try { c = await inProject(ROOT, () => req(abs)); } catch (e) { if (!/ERR_REQUIRE_ESM|Cannot use import statement|import\.meta|ERR_REQUIRE_ASYNC_MODULE/.test(String(e?.code ?? '') + why1(e))) throw e; c = await import(pathToFileURL(abs).href); }
    c = c?.default ?? c;
    if (typeof c === 'function') { const f = c; c = await inProject(ROOT, () => f({}, { mode: 'development' })); }
    if (Array.isArray(c)) c = c.find((x) => fits(x) && x.target !== 'node') ?? c.find((x) => x.target !== 'node') ?? c[0];
    return { config: c };
  } catch (e) { return { why: `the project's ${label} config could not be read (${why1(e)})` }; }
}

// One harness entry built with the project's own webpack and its config (its loaders and plugins, never the page
// ones), into dir/dist, and served with the page around it. page({ head, script }) → the page's HTML, given the build's
// stylesheets and scripts; pageName: the path it is served at. Vue's and React's harnesses both build this way.
// → { url, close } or { why }.
// keep: which of the config's plugins a page built once can use (by default, all but the ones for an app's own page,
// its dev server and its checks); an app framework's config needs fewer (react-apps.mjs).
// env: what the build's own command sets in the environment while it compiles (an app framework's Babel reads it then),
// put back after.
export async function serveWebpackBuild(ROOT, { webpack, config, dir, entry, label, page, pageName, plainTheme = [], restore = () => {}, keep = (name) => !NOT_FOR_A_PAGE.test(name), env = {} }) {
  const out = join(dir, 'dist');
  const output = { ...(config.output ?? {}), path: out, publicPath: '/dist/', filename: '[name].js', chunkFilename: 'chunk-[id].js', clean: true };
  for (const k of ['library', 'libraryTarget', 'libraryExport', 'module']) delete output[k];
  let stats;
  const was = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  try {
    stats = await inProject(ROOT, async () => {
      const compiler = webpack({
        ...config, mode: 'development', context: ROOT, entry: { 'dse-harness': entry }, output, devtool: false, watch: false, cache: false,
        devServer: undefined, stats: 'errors-only', infrastructureLogging: { level: 'none' }, performance: { hints: false },
        // The harness waits for each component's module at its top level, as the Vite build serves it.
        experiments: { ...(config.experiments ?? {}), topLevelAwait: true },
        optimization: { ...(config.optimization ?? {}), splitChunks: false, runtimeChunk: false, minimize: false },
        plugins: (config.plugins ?? []).filter((p) => p && keep(p?.constructor?.name ?? '')),
      });
      return new Promise((done, fail) => compiler.run((err, st) => (err ? fail(err) : compiler.close(() => done(st)))));
    });
  } catch (e) { return { why: `the project's ${label} build did not run (${why1(e)})` }; }
  finally { for (const [k, v] of Object.entries(was)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } restore(); }
  const info = stats.toJson({ all: false, entrypoints: true, errors: true });
  const assets = (info.entrypoints?.['dse-harness']?.assets ?? []).map((a) => (typeof a === 'string' ? a : a.name));
  if (!assets.some((a) => /\.js$/.test(a))) return { why: `the project's ${label} build failed (${String(info.errors?.[0]?.message ?? info.errors?.[0] ?? 'no script written').split('\n')[0]})` };
  const html = page({
    head: [...plainTheme].map((f) => `<link rel="stylesheet" href="${f}" data-dse-theme>`).join('') + assets.filter((a) => /\.css$/.test(a)).map((a) => `<link rel="stylesheet" href="/dist/${a}">`).join(''),
    script: assets.filter((a) => /\.js$/.test(a)).map((a) => `<script src="/dist/${a}"></script>`).join(''),
  });
  // The page, the build's files and the project's own (the token CSS and what it links to), nothing outside it.
  const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.json': 'application/json' };
  const http = createServer((req, res) => {
    const path = decodeURIComponent(req.url.split('?')[0]);
    if (path === pageName) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html); }
    const file = path.startsWith('/dist/') ? resolve(out, '.' + path.slice(5)) : resolve(ROOT, '.' + path);
    if (!(file.startsWith(out + sep) || file.startsWith(resolve(ROOT) + sep)) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    try { const body = readFileSync(file); res.writeHead(200, { 'content-type': TYPES[(file.match(/\.\w+$/) ?? [''])[0].toLowerCase()] ?? 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${http.address().port}${pageName}`, close: () => { try { http.close(); } catch { /* closed */ } } };
}

async function startWebpack(ROOT, pb, dir, groups, cfg, { surface, ink }, themes, plugins = {}) {
  const plainTheme = new Set(themes.filter((f) => /\.css$/i.test(f)).map((f) => '/' + String(f).replace(/^\.?\//, '')));
  const styles = globalStyles(ROOT, cfg).filter((s) => !plainTheme.has(s)).map((s) => (s.startsWith('/') ? join(ROOT, s) : s));
  writeFileSync(join(dir, 'entry.js'), harnessModule(groups, styles, plugins));
  const env = { ...process.env };
  const restore = () => { for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k]; Object.assign(process.env, env); delete process.VUE_CLI_SERVICE; };
  let config, webpack;
  try {
    if (pb.cli) {
      const r = createRequire(join(pb.cli, 'package.json'));
      const Service = r('./lib/Service');
      const service = new Service(ROOT);
      await service.init('development');
      config = service.resolveWebpackConfig();
      webpack = r('webpack');
    } else {
      const read = await readWebpackConfig(ROOT, pb.config, { fits: usesVueLoader, label: pb.label });
      if (read.why) { restore(); return read; }
      config = read.config;
      webpack = createRequire(join(ROOT, 'package.json'))('webpack');
    }
  } catch (e) { restore(); return { why: `the project's ${pb.label} config could not be read (${why1(e)})` }; }
  if (!usesVueLoader(config)) { restore(); return { why: `the project's ${pb.label} config has no vue-loader rule for its .vue files` }; }
  return serveWebpackBuild(ROOT, { webpack, config, dir, entry: join(dir, 'entry.js'), label: pb.label, plainTheme, restore,
    page: ({ head, script }) => PAGE(surface, ink, { head, script }), pageName: '/__dse-vue-harness.html' });
}

// What each Vue component renders, by default and in each of its variants (max: how many, the default first), and the
// CSS the project's build gives it (its <style> blocks, SCSS compiled, scoped ones with their data-v attribute), read
// from the harness page in Chrome, so the control center draws the component as it ships. The project's token CSS
// (themeCSS) is left out: the page has it already.
// → { markup: { name: html }, cases: { name: [{ label, props, markup }] }, css, failed: [{ name, why }], build }, or
// { markup: {}, cases: {}, css: '', why } when it cannot render.
export const renderedVue = (ROOT, cfg, names, opts = {}) => renderedInGroups(names, (some) => onePage(ROOT, cfg, some, opts));
async function onePage(ROOT, cfg, names, { propsSnap = {}, locate, read, chromePath = null, max = 1, playground = null, cases: extra = {}, onlyCases = false } = {}) {
  const none = (why, more = {}) => ({ markup: {}, cases: {}, css: '', failed: [], why, ...more });
  if (typeof WebSocket === 'undefined') return none('Node 22 or later is needed to drive Chrome');
  const { findChrome, launchChrome, connectCDP, openPage, LAPTOP, waitForDrawn, drawnOrReloaded, evaluateLarge } = await import('./cdp.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true });
  if (!chrome) return none('Chrome not found (set CHROME_PATH)');
  const h = await startVueHarness(ROOT, cfg, names, { propsSnap, locate, read, max, alone: true, playground, cases: extra, onlyCases });
  if (!h.url) return none(h.why, h.none ? { none: true } : {});
  const theme = [cfg.paths?.themeCSS].flat().filter(Boolean).map((f) => String(f).replace(/^\.?\//, ''));
  // A theme that is Tailwind's entry is compiled by the build: that compiled sheet comes back too (tw), since the page
  // carries the file as written, which draws none of its utilities (tailwind-page.mjs).
  const twTheme = theme.filter((f) => { try { return isTailwindEntry(readFileSync(join(ROOT, f), 'utf8')); } catch { return false; } });
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-vue-' });
    cdp = await connectCDP(browser.wsUrl);
    // What the page throws while it loads, so a page that never finishes says why.
    const thrown = [];
    cdp.on('Runtime.exceptionThrown', (p) => thrown.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? ''));
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') thrown.push(p.args.map((a) => a.value ?? a.description ?? '').join(' ')); });
    const { sessionId } = await openPage(cdp.send, h.url, { before: POPOVERS_TOGETHER, size: LAPTOP });
    if (!(await (h.build === 'Nuxt' ? drawnOrReloaded : waitForDrawn)(cdp.send, sessionId))) {
      const first = thrown.map((t) => String(t).split('\n')[0]).filter(Boolean)[0];
      return none(`the page of its components did not finish within a minute${first ? ` (it threw: ${first.slice(0, 200)})` : ''}`, { late: true });
    }
    await cdp.send('Runtime.evaluate', { expression: AT_THE_TOP, awaitPromise: true }, sessionId);
    // The build's own stylesheets: Vite's and Nuxt's carry the file they come from; webpack's are every one the page
    // did not bring itself.
    const expr = `(() => {
      const THEME = ${JSON.stringify(theme)}, VITE = ${JSON.stringify(h.build !== 'Vue CLI' && h.build !== 'webpack')};
      ${OPEN_POPOVERS}
      openShown([document]);
      ${PLACED_HERE}
      placedHere([document]);
      ${NOTHING_SAID}
      nothingSaid([document]);
      const whole = ${DRAWN_WHOLE};
      const html = (b) => openWritten(whole(b));
      // A state the browser keeps on the element and not in its markup (a checkbox's indeterminate, set from script):
      // written as an attribute, so the page that shows the markup gives it back.
      for (const i of document.querySelectorAll('input')) { if (i.indeterminate) i.setAttribute('data-dse-indeterminate', ''); }
      const cases = Object.fromEntries([...document.querySelectorAll('[data-dse-component]')].map((s) => [s.getAttribute('data-dse-component'), [...s.querySelectorAll('[data-dse-case]')].map((b) => ({ label: b.getAttribute('data-dse-case'), markup: html(b) })).filter((c) => /^<[a-z]/.test(c.markup))]));
      const own = (s) => {
        if (s.hasAttribute('data-dse-page') || s.hasAttribute('data-dse-theme')) return false;
        const id = s.getAttribute('data-vite-dev-id');
        if (!VITE) return true;
        return !!id && !/\\/vue-harness\\//.test(id) && !THEME.some((t) => id.endsWith('/' + t));
      };
      const css = [...document.querySelectorAll('style, link[rel="stylesheet"]')].filter(own).map((s) => (s.tagName === 'STYLE' ? s.textContent : [...((s.sheet && s.sheet.cssRules) || [])].map((r) => r.cssText).join('\\n')));
      const TW = ${JSON.stringify(twTheme)};
      const tw = [...document.querySelectorAll('style')].filter((s) => { const id = s.getAttribute('data-vite-dev-id'); return !!id && TW.some((t) => id.endsWith('/' + t)); }).map((s) => s.textContent).join('\\n');
      return JSON.stringify({ cases, styles: css.map((x) => openStyles(x)), tw, failed: window.__dseHarnessFailed || [], given: window.__dseGiven || {} });
    })()`;
    const r = JSON.parse((await evaluateLarge(cdp.send, sessionId, expr)) ?? '{}');
    const props = Object.fromEntries(h.groups.map((g) => [g.name, Object.fromEntries(g.cases.map((c) => [c.label, c.props]))]));
    const every = Object.fromEntries(Object.entries(r.cases ?? {}).filter(([, l]) => l.length).map(([n, l]) => [n, l.map((c) => ({ ...c, props: props[n]?.[c.label] ?? {} }))]));
    const styles = [...(r.styles ?? []), r.tw ? tailwindForPage(r.tw) : ''].filter(Boolean).map((x) => x.replace(/\/\*# sourceMappingURL=[^*]*\*\/\s*/g, ''));
    const { asideOut } = await import('./component-harness.mjs');
    const { cases, aside, failed, notAside } = asideOut({ cases: every, failed: (await h.explain?.(r.failed ?? [])) ?? r.failed ?? [] }, h.groups);
    // The first case is the default: what the component renders with nothing set.
    const markup = Object.fromEntries(Object.entries(cases).filter(([n, l]) => l[0].label === h.groups.find((g) => g.name === n)?.cases[0]?.label).map(([n, l]) => [n, l[0].markup]));
    // The lists each one was given (a bar's tabs, from Figma's example), so its code says them as its drawing has them.
    const lists = Object.fromEntries((h.groups ?? []).filter((g) => g.fill && Object.keys(g.fill).length).map((g) => [g.name, g.fill]));
    return { markup, cases, lists, aside, notAside, given: r.given ?? {}, pairsOf: Object.fromEntries(h.groups.map((g) => [g.name, g.pairsOf ?? 0])), styles, css: styles.join('\n'), failed, build: h.build };
  // A harness that started and then broke (the browser connection lost, a page that stopped) is not a project with
  // nothing to draw it with: said as broke, so the build fails instead of drawing every component from its template.
  } catch (e) { return { ...none(why1(e)), broke: true }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } await h.close(); }
}
