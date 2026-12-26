// setup-facts.mjs - what a project's own files already say, read by first-time setup so its first run checks what is
// there instead of reporting setup's guesses: the naming its token CSS follows, where the Figma snapshots live (beside
// the token CSS, every one of them), the system's own scripts, the products checked out beside it, and the frames and
// screens a captured screen snapshot already names. Pure reads; setup (audit.mjs --init) writes the config.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { detectModes, baseModeKey } from './mode-resolver.mjs';
import { collectionSwitches } from './mode-combos.mjs';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };

// The Figma token names a variables snapshot holds: colour tokens per mode, sizing tokens (flat or per mode).
export function figmaTokenNames(figmaVars) {
  const names = new Set();
  const take = (group) => {
    if (!group || typeof group !== 'object') return;
    for (const [k, v] of Object.entries(group)) {
      if (k.startsWith('_')) continue;
      if (k.includes('/')) names.add(k);
      else if (v && typeof v === 'object') for (const t of Object.keys(v)) if (t.includes('/')) names.add(t);   // a mode's tokens
    }
  };
  take(figmaVars?.color);
  take(figmaVars?.sizing);
  return [...names];
}

// The naming the token CSS follows. The engine's default turns a Figma `iconText` segment into `text` (one system's
// early habit) and drops a last `/color` and `/default`; a CSS that keeps `iconText`, splits camelCase, or keeps
// `/color` or `/default` (`--x-background-default-color`) is read as it is written: each way is tried on the Figma
// tokens the snapshot has, and the one that finds the most of them declared wins, the default on a tie.
// base: the namingConvention setup already chose (the Tailwind preset). Returns { naming, found, of } where naming is
// what to add to figma.namingConvention ({} when the default fits best).
const KEEPS = [{}, { dropSegments: [] }, { dropSegments: ['color'] }, { dropSegments: ['default'] }];
const WAYS = KEEPS.flatMap((keep) => [{}, { iconTextAlias: false }, { case: 'kebab' }, { iconTextAlias: false, case: 'kebab' }].map((w) => ({ ...w, ...keep })));
export const NAMING_KEYS = ['iconTextAlias', 'case', 'dropSegments', 'dropRestatedFolders'];
// The word most of the CSS's variables start with (--acme-…), a prefix Figma's names never carry. → '--acme-' | null
function sharedPrefix(declared) {
  const first = new Map();
  for (const n of declared) { const m = /^--([A-Za-z0-9]+)-/.exec(n); if (m) first.set(m[1], (first.get(m[1]) ?? 0) + 1); }
  const [word, n] = [...first].sort((a, b) => b[1] - a[1])[0] ?? [];
  return n > declared.size / 2 ? `--${word}-` : null;
}
export function namingFromCode(themeText, figmaVars, base = {}) {
  const declared = new Set([...String(themeText).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const tokens = figmaTokenNames(figmaVars);
  if (!tokens.length || !declared.size) return { naming: {}, found: 0, of: tokens.length };
  // The plain ways first, so a tie keeps the simplest; then with the CSS's own prefix, and with folders that only group.
  const prefix = base.prefix ? null : sharedPrefix(declared);
  const more = [prefix ? { prefix } : null, { dropRestatedFolders: true }, prefix ? { prefix, dropRestatedFolders: true } : null].filter(Boolean);
  let best = null;
  for (const way of [...WAYS, ...more.flatMap((m) => WAYS.map((w) => ({ ...w, ...m })))]) {
    const spec = resolveNamingSpec({ figma: { namingConvention: { ...base, ...way } } });
    const found = tokens.filter((t) => declared.has(tokenToVar(t, spec))).length;
    if (!best || found > best.found) best = { naming: way, found };
  }
  return { ...best, of: tokens.length };
}

// What a naming does, in words: "keeps Figma's iconText and keeps /color and /default".
export function namingWords(naming = {}) {
  const drop = naming.dropSegments;
  const kept = drop ? ['color', 'default'].filter((s) => !drop.includes(s)) : [];
  return [naming.iconTextAlias === false ? 'keeps Figma\'s iconText' : null, naming.case === 'kebab' ? 'splits camelCase with hyphens' : null,
    naming.prefix ? `starts each name with ${naming.prefix}` : null, naming.dropRestatedFolders ? 'leaves out a folder the name says again' : null,
    kept.length ? `keeps ${kept.map((k) => `/${k}`).join(' and ')}` : null].filter(Boolean).join(' and ');
}

// What setup could not read before Figma was captured, filled from the first capture that read it: the
// colour collection's name, the sizing collection's, the colour modes (each with where the theme CSS sets it) and the
// naming the token CSS follows. Setup lists them in figma.fromCapture; once a capture has colours, each is set from what
// it read and the list goes. The other collections' modes are left to each run, which reads them from the capture and
// the theme CSS (a breakpoint's block moved in the CSS is followed, never frozen here); they are said, not written.
// Pure: → null while there is nothing to fill, else { figma, lines, unsure } with figma the new figma block.
export const FROM_CAPTURE = ['colorCollection', 'sizingCollection', 'modes', 'namingConvention'];
const slug = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-');
export function settleFromCapture(cfg = {}, vars = null, themeText = '') {
  const owed = cfg.figma?.fromCapture;
  if (!Array.isArray(owed)) return null;
  const colourKeys = Object.keys(vars?.color ?? {}).filter((k) => !k.startsWith('_') && vars.color[k] && typeof vars.color[k] === 'object' && Object.keys(vars.color[k]).length);
  if (!colourKeys.length) return null;
  const was = cfg.figma ?? {};
  const figma = { ...was };
  delete figma.fromCapture;
  const read = vars._collections ?? {};
  const lines = [];
  let unsure = [];
  if (owed.includes('colorCollection') && read.color) {
    figma.colorCollection = read.color;
    lines.push(`the colour collection is ${read.color}`);
  }
  const sizing = [read.sizing ?? []].flat().filter(Boolean);
  if (owed.includes('sizingCollection') && sizing.length === 1) {
    figma.sizingCollection = sizing[0];
    lines.push(`the sizing collection is ${sizing[0]}`);
  }
  if (owed.includes('modes')) {
    const order = (vars._modeOrder?.color ?? []).filter((k) => colourKeys.includes(k));
    const inFigma = [...order, ...colourKeys.filter((k) => !order.includes(k))];
    const base = baseModeKey(themeText, inFigma);
    const keys = [base, ...inFigma.filter((k) => k !== base)];
    const d = detectModes(themeText, keys);
    const nameOf = (k) => (was.modes ?? []).find((m) => m.snapshotKey === k)?.name ?? (read.colorModes ?? []).find((n) => slug(n) === k) ?? null;
    figma.modes = d.modes.map((m, i) => ({ ...m, name: nameOf(keys[i]) ?? m.name }));
    unsure = figma.modes.filter((m) => d.unsure.includes(m.snapshotKey)).map((m) => m.name);
    lines.push(`the colour modes are ${figma.modes.map((m) => `${m.name} (${m.cssSelector === 'root' ? 'the base' : m.cssSelector})`).join(', ')}`);
  }
  if (owed.includes('namingConvention')) {
    const base = Object.fromEntries(Object.entries(was.namingConvention ?? {}).filter(([k]) => !NAMING_KEYS.includes(k)));
    const n = namingFromCode(themeText, vars, base);
    const naming = { ...base, ...n.naming };
    if (Object.keys(naming).length) figma.namingConvention = naming; else delete figma.namingConvention;
    if (n.of) lines.push(`the token CSS ${namingWords(n.naming) || 'follows the engine\'s default naming'} (${n.found} of ${n.of} Figma tokens found that way)`);
  }
  const others = Object.entries(vars.modeVariants ?? {}).filter(([name, sec]) => name !== figma.colorCollection && Array.isArray(sec?.modes) && sec.modes.length > 1);
  if (others.length) {
    const spec = resolveNamingSpec({ figma });
    for (const [name, sec] of others) {
      const cssVars = Object.keys(sec.vars ?? {}).map((t) => tokenToVar(t, spec, { raw: true }));
      const modes = collectionSwitches(sec, themeText, cssVars);
      lines.push(`${name} has the modes ${modes.map((m) => `${m.name ?? m.snapshotKey} (${m.cssSelector === 'root' ? 'the base' : m.cssSelector ?? 'nothing in the CSS sets it yet'})`).join(', ')}`);
    }
  }
  return { figma, lines, unsure };
}

// Every Figma snapshot the engine reads, beside the token CSS: captures write there and every check reads there, so a
// snapshot is never written to one place and looked for in another.
export const SNAPSHOT_FILES = {
  snapshotVars: 'figma-vars.snapshot.json',
  snapshotStructure: 'figma-structure.snapshot.json',
  compPropsSnapshot: 'figma-component-props.snapshot.json',
  snapshotFrameGeometry: 'figma-frame-geometry.snapshot.json',
  snapshotIcons: 'figma-icons.snapshot.json',
  snapshotScreenComponents: 'figma-screen-components.snapshot.json',
};
export function snapshotPaths(cssDir) {
  return Object.fromEntries(Object.entries(SNAPSHOT_FILES).map(([k, f]) => [k, join(cssDir, f).replace(/\\/g, '/')]));
}

// The system's own scripts: a plain script beside the token CSS that wires its components in the page (it reaches the
// document), never a test, a config or a framework's component. The ones that hold an icon sheet (<symbol>) are where
// its icons are defined too.
export function systemScripts(root, cssDir) {
  const dir = join(root, cssDir);
  let files;
  try { files = readdirSync(dir); } catch { return { scripts: [], iconSources: [] }; }
  const scripts = [], iconSources = [];
  for (const f of files.sort()) {
    if (!/\.m?js$/.test(f) || /\.config\.m?js$/.test(f) || isTestFile(join(dir, f)) || isStoryFile(join(dir, f))) continue;
    const rel = join(cssDir, f).replace(/\\/g, '/');
    const text = readText(join(dir, f));
    if (!/\bdocument\.|\baddEventListener\(/.test(text) || /from\s+['"]react['"]|require\(['"]react['"]\)/.test(text)) continue;
    scripts.push(rel);
    if (/<symbol\b/.test(text)) iconSources.push(rel);
  }
  return { scripts, iconSources };
}

// The products checked out beside the system (products-beside.mjs, apart so code-roots.mjs can read them with no import
// of the setup's own modules).
import { productsBeside, MAX_SIBLINGS } from './products-beside.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';
export { productsBeside, MAX_SIBLINGS };

// The frames and screens a captured screen snapshot already names, as the config writes them ({ name, nodeId, plugin }):
// each product's whole screen (the shortest name of the ones it has) is a frame, its finer views (a dialog, a step)
// are screens. A snapshot captured before setup ran is the only way setup knows them without Figma.
export function framesFromSnapshot(snapshot) {
  const list = Object.entries(snapshot?.screens ?? {}).map(([id, s]) => ({ name: s?.name ?? id, nodeId: String(id).replace(/:/g, '-'), ...(s?.plugin ? { plugin: s.plugin } : {}) }));
  const frames = [], screens = [];
  const byPlugin = new Map();
  for (const s of list) { if (!s.plugin) { screens.push(s); continue; } (byPlugin.get(s.plugin) ?? byPlugin.set(s.plugin, []).get(s.plugin)).push(s); }
  for (const group of byPlugin.values()) {
    const whole = group.reduce((a, b) => (b.name.length < a.name.length ? b : a));
    frames.push(whole);
    for (const s of group) if (s !== whole) screens.push(s);
  }
  return { frames, screens };
}

// Everything above for one project, from its token CSS: what setup adds to the config, and what it says.
export function repoFacts(root, { themeCSS, figmaVars = null, naming = {} } = {}) {
  const firstTheme = [themeCSS].flat()[0];
  const cssDir = dirname(firstTheme);
  const themeText = [themeCSS].flat().map((f) => readText(join(root, f))).join('\n');
  const snaps = snapshotPaths(cssDir);
  const vars = figmaVars ?? readJson(join(root, snaps.snapshotVars));
  const screenSnap = readJson(join(root, snaps.snapshotScreenComponents));
  const { frames, screens } = framesFromSnapshot(screenSnap);
  const screenKeys = [...new Set([...frames, ...screens].map((s) => s.plugin).filter(Boolean))];
  return {
    snapshots: snaps,
    naming: namingFromCode(themeText, vars, naming),
    ...systemScripts(root, cssDir),
    ...productsBeside(root, { screenKeys }),
    frames,
    screens,
  };
}


// The token stylesheets a published package's build wrote, for a system that is only its packages: read only when
// nothing outside a build folder holds the tokens. A token stylesheet is one that is mostly custom properties. Each
// theme often ships twice, once as :root for a product that uses that theme alone and once under its own class or
// attribute: the ones under their own name are taken, since they can all be on at once, and one :root beside them.
// Several that each set the whole of :root, with no such twin, cannot be told apart, so they are asked about.
// → { take: [paths], asks: [paths] }
const BUILT = new Set(['build', 'dist', 'lib', 'css']);
export function builtTokenFiles(root, { skip = [], depth = 7, max = 4000 } = {}) {
  const off = new Set(['node_modules', '.git', 'coverage', 'storybook-static', '.next', '.nuxt', 'contracts', ...skip]);
  const own = [], base = [];
  let seen = 0;
  (function walk(rel, d) {
    let list; try { list = readdirSync(join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (++seen > max) return;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (d < depth && !off.has(e.name) && !e.name.startsWith('.')) walk(p, d + 1); continue; }
      if (!/\.css$/.test(e.name) || !p.split('/').slice(0, -1).some((s) => BUILT.has(s))) continue;
      const text = readText(join(root, p)).replace(/\/\*[\s\S]*?\*\//g, '');
      const vars = (text.match(/[{;]\s*--[\w-]+\s*:/g) ?? []).length, plain = (text.match(/[{;]\s*[a-z][a-z-]*\s*:/g) ?? []).length;
      if (vars < 10 || plain > vars) continue;
      const heads = [...text.matchAll(/(?:^|[{}])\s*([^{}@;]+)\{/g)].flatMap((m) => m[1].split(',').map((s) => s.trim())).filter(Boolean);
      if (heads.some((h) => /^(?::root|html)?(?:\.[\w-]+|\[data-[^\]]+\])$/.test(h))) own.push(p);
      else if (heads.includes(':root')) base.push({ p, text });
    }
  })('', 0);
  const distinct = base.filter((b, i) => base.findIndex((o) => o.text === b.text) === i);
  if (distinct.length <= 1) return { take: [...distinct.map((b) => b.p), ...own], asks: [] };
  return own.length > 1 ? { take: own, asks: [] } : { take: [], asks: distinct.map((b) => b.p) };
}
