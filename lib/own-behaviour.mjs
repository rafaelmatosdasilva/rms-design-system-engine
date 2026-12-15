// own-behaviour.mjs - behaviour a component writes by hand that a library the project already installs gives.
//
// Keyboard and focus code written by hand is where accessibility faults come from, and the tested version of it is
// often already in the project: a focus trap, a dismissal on a click outside, a panel placed beside the control that
// opens it, arrow keys moving through a list. Components doing the same job inside the system are compared elsewhere
// (same-jobs.mjs); this looks one step out, at the libraries the project's own package.json lists and node_modules
// holds. Each library is taken only when the installed copy exports what gives the behaviour (its type declarations or
// its entry are read for the name), and only for a component of a framework it serves. The engine never proposes
// adding a library: one the project does not have is never named.
//
// It is advice, never a failure: a component may have a reason to write its own. What it says is which library gives
// the behaviour, the name to use, and the lines the component would drop.
//
// What a finding says, by kind:
//   own-focus-trap        Tab and Shift+Tab kept inside a panel by hand
//   own-outside-click     a listener on the document that closes the component when a click lands outside it
//   own-anchor-position   a panel placed by hand from the box of the control it belongs to
//   own-arrow-keys        arrow keys moving the focus through a list by hand
//
//   BEHAVIOUR_KINDS, LIBRARIES
//   frameworkOfFile(file, text)          → 'vue' | 'react' | 'angular' | 'lit' | 'web-components' | null
//   handWritten(text)                    → [{ kind, line, lines: [from, to] }] the behaviour the script writes itself
//   installedLibraries(ROOT)             → [{ pkg, version, entry, name, kind, frameworks }] each one the project's
//                                          package.json lists and its installed copy exports
//   behaviourFindings(components, libs)  → [{ kind, component, file, line, lines, library, name, says }] for
//                                          [{ name, file, text }]
//   ownBehaviourOf(ROOT, cfg)            → the same for the project's components
//   behaviourLines(findings, { top })    → the lines a run prints
import { readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { noteFired } from './check-fires.mjs';

export const BEHAVIOUR_KINDS = ['own-focus-trap', 'own-outside-click', 'own-anchor-position', 'own-arrow-keys'];
const WHAT = {
  'own-focus-trap': 'keeps the focus inside itself on Tab',
  'own-outside-click': 'closes itself on a click outside',
  'own-anchor-position': 'places its panel beside the control by hand',
  'own-arrow-keys': 'moves the focus with the arrow keys',
};

// The libraries that give each behaviour, with the name that gives it and the frameworks it serves (null: any). The
// entry is the path inside the package where that name is exported.
const ANY = null, VUE = ['vue'], REACT = ['react'], ANGULAR = ['angular'];
export const LIBRARIES = [
  { pkg: 'focus-trap', name: 'createFocusTrap', kind: 'own-focus-trap', frameworks: ANY },
  { pkg: '@zag-js/focus-trap', name: 'trapFocus', kind: 'own-focus-trap', frameworks: ANY },
  { pkg: 'focus-trap-react', name: 'FocusTrap', kind: 'own-focus-trap', frameworks: REACT },
  { pkg: '@vueuse/integrations', entry: 'useFocusTrap', name: 'useFocusTrap', kind: 'own-focus-trap', frameworks: VUE },
  { pkg: '@angular/cdk', entry: 'a11y', name: 'FocusTrapFactory', kind: 'own-focus-trap', frameworks: ANGULAR },
  { pkg: 'react-aria', name: 'FocusScope', kind: 'own-focus-trap', frameworks: REACT },
  { pkg: '@react-aria/focus', name: 'FocusScope', kind: 'own-focus-trap', frameworks: REACT },
  { pkg: '@radix-ui/react-focus-scope', name: 'FocusScope', kind: 'own-focus-trap', frameworks: REACT },
  { pkg: '@vueuse/core', name: 'onClickOutside', kind: 'own-outside-click', frameworks: VUE },
  { pkg: '@zag-js/dismissable', name: 'trackDismissableElement', kind: 'own-outside-click', frameworks: ANY },
  { pkg: '@floating-ui/react', name: 'useDismiss', kind: 'own-outside-click', frameworks: REACT },
  { pkg: 'react-aria', name: 'useInteractOutside', kind: 'own-outside-click', frameworks: REACT },
  { pkg: '@react-aria/interactions', name: 'useInteractOutside', kind: 'own-outside-click', frameworks: REACT },
  { pkg: '@radix-ui/react-dismissable-layer', name: 'DismissableLayer', kind: 'own-outside-click', frameworks: REACT },
  { pkg: 'usehooks-ts', name: 'useOnClickOutside', kind: 'own-outside-click', frameworks: REACT },
  { pkg: '@mantine/hooks', name: 'useClickOutside', kind: 'own-outside-click', frameworks: REACT },
  { pkg: '@angular/cdk', entry: 'overlay', name: 'OverlayOutsideClickDispatcher', kind: 'own-outside-click', frameworks: ANGULAR },
  { pkg: '@floating-ui/dom', name: 'computePosition', kind: 'own-anchor-position', frameworks: ANY },
  { pkg: '@popperjs/core', name: 'createPopper', kind: 'own-anchor-position', frameworks: ANY },
  { pkg: '@floating-ui/vue', name: 'useFloating', kind: 'own-anchor-position', frameworks: VUE },
  { pkg: '@floating-ui/react', name: 'useFloating', kind: 'own-anchor-position', frameworks: REACT },
  { pkg: '@floating-ui/react-dom', name: 'useFloating', kind: 'own-anchor-position', frameworks: REACT },
  { pkg: 'react-aria', name: 'useOverlayPosition', kind: 'own-anchor-position', frameworks: REACT },
  { pkg: '@react-aria/overlays', name: 'useOverlayPosition', kind: 'own-anchor-position', frameworks: REACT },
  { pkg: '@angular/cdk', entry: 'overlay', name: 'FlexibleConnectedPositionStrategy', kind: 'own-anchor-position', frameworks: ANGULAR },
  { pkg: '@angular/cdk', entry: 'a11y', name: 'FocusKeyManager', kind: 'own-arrow-keys', frameworks: ANGULAR },
  { pkg: 'react-aria', name: 'useListBox', kind: 'own-arrow-keys', frameworks: REACT },
  { pkg: '@react-aria/selection', name: 'useSelectableList', kind: 'own-arrow-keys', frameworks: REACT },
  { pkg: '@radix-ui/react-roving-focus', name: 'RovingFocusGroup', kind: 'own-arrow-keys', frameworks: REACT },
];

// The framework a component file is written for, from its extension and what it declares.
export function frameworkOfFile(file, text = '') {
  const f = String(file).toLowerCase(), t = String(text);
  if (f.endsWith('.vue')) return 'vue';
  if (/\.(jsx|tsx)$/.test(f)) return 'react';
  if (!/\.(m?[jt]s)$/.test(f)) return null;
  if (/@Component\s*\(\s*\{/.test(t)) return 'angular';
  if (/\bextends\s+(LitElement|[\w.]*ReactiveElement)\b/.test(t)) return 'lit';
  if (/\bextends\s+HTMLElement\b/.test(t) || /customElements\.define\s*\(/.test(t)) return 'web-components';
  return null;
}

// Comments blanked, line breaks kept, so every line keeps its number.
const blank = (t) => String(t).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
const linesOf = (text, re) => { const out = []; String(text).split('\n').forEach((l, i) => { if (re.test(l)) out.push(i + 1); }); return out; };

// What the script writes for itself, each with the line that shows it and the span of lines that make it.
export function handWritten(text) {
  const t = blank(text), out = [];
  const add = (kind, at, also) => { const all = [...at, ...also].sort((a, b) => a - b); out.push({ kind, line: at[0], lines: [all[0], all.at(-1)] }); };
  const focus = linesOf(t, /\.focus\s*\(/);
  // Tab kept inside: the Tab key read, the focus moved, and the first and last of the focusable parts (or Shift).
  const tab = linesOf(t, /(\.key\s*={2,3}\s*['"`]Tab['"`]|['"`]Tab['"`]\s*={2,3}\s*[\w.]*key\b|keyCode\s*={2,3}\s*9\b|case\s+['"`]Tab['"`]\s*:)/);
  const ends = linesOf(t, /shiftKey|querySelectorAll\s*\([^)]*(button|tabindex|a\[href|input|select|textarea)|focusable/i);
  if (tab.length && focus.length && ends.length) add('own-focus-trap', tab, [...focus, ...ends]);
  // Dismissal on a click outside: a pointer listener on the document (or Angular's document: host listener) and a
  // test of whether the click landed inside.
  const docClick = linesOf(t, /(document|window|globalThis\.document|ownerDocument)\s*\.addEventListener\s*\(\s*['"`](click|mousedown|mouseup|pointerdown|pointerup|touchstart)['"`]|@HostListener\s*\(\s*['"`]document:(click|mousedown|pointerdown|touchstart)/);
  const inside = linesOf(t, /\.contains\s*\(|composedPath\s*\(\s*\)\s*\.includes\s*\(/);
  if (docClick.length && inside.length) add('own-outside-click', docClick, inside);
  // A panel placed from the control's box: its rectangle read, and a top, left or transform set from it.
  const rect = linesOf(t, /getBoundingClientRect\s*\(/);
  const placed = linesOf(t, /\.style\.(top|left|right|bottom|inset|transform|translate)\s*=|style\.setProperty\s*\(\s*['"`](top|left|right|bottom|transform)|\b(top|left|right|bottom)\s*:\s*`\$\{|\b(top|left|right|bottom)\s*:\s*[\w.]*(rect|box|anchor)\w*\.(top|left|right|bottom|height|width|x|y)\b/i);
  if (rect.length && placed.length) add('own-anchor-position', rect, placed);
  // Arrow keys moving the focus: two of the arrows read, and the focus moved or an index stepped.
  const arrows = linesOf(t, /['"`]Arrow(Down|Up|Left|Right)['"`]/);
  const which = new Set([...t.matchAll(/['"`]Arrow(Down|Up|Left|Right)['"`]/g)].map((m) => m[1]));
  const step = linesOf(t, /\.focus\s*\(|\b\w*(index|Index|active|Active|current|Current)\w*\s*(\+\+|--|[+-]=\s*1|=\s*[^;\n]*[+-]\s*1\b)/);
  if (which.size >= 2 && step.length) add('own-arrow-keys', arrows, step);
  return out;
}

// ── What the project installs ──────────────────────────────────────────────────────────────────────────────────────
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };

// The files an installed package says its names are in, for an entry inside it ('' for the package's own).
function entryFiles(dir, pj, entry = '') {
  const files = [];
  const add = (p) => { if (typeof p === 'string') files.push(resolve(dir, p)); };
  const walkExports = (x) => { if (typeof x === 'string') add(x); else if (x && typeof x === 'object') Object.values(x).forEach(walkExports); };
  const key = entry ? `./${entry}` : '.';
  const ex = pj?.exports;
  if (ex && typeof ex === 'object' && !Array.isArray(ex)) walkExports(key in ex ? ex[key] : (entry ? null : ex));
  else if (typeof ex === 'string' && !entry) add(ex);
  if (!entry) for (const k of ['types', 'typings', 'module', 'main']) add(pj?.[k]);
  if (entry) {
    const sub = join(dir, entry);
    const spj = readJson(join(sub, 'package.json'));
    for (const k of ['types', 'typings', 'module', 'main']) if (spj?.[k]) files.push(resolve(sub, spj[k]));
    for (const n of ['index.d.ts', 'index.d.mts', 'index.mjs', 'index.js', `${entry}.d.ts`]) files.push(join(sub, n));
    files.push(join(dir, `${entry}.d.ts`), join(dir, 'dist', `${entry}.d.ts`), join(dir, 'types', `${entry}.d.ts`));
  } else files.push(join(dir, 'index.d.ts'), join(dir, 'index.js'));
  return [...new Set(files)].filter((f) => existsSync(f) && statSync(f).isFile());
}
// Whether the installed copy exports a name: in the files its entry names, following what they re-export from files
// inside the package, a few steps deep.
function exportsName(dir, pj, entry, name) {
  const re = new RegExp(`\\b${name}\\b`);
  const seen = new Set(), queue = entryFiles(dir, pj, entry).map((f) => [f, 0]);
  while (queue.length) {
    const [f, depth] = queue.shift();
    if (seen.has(f) || seen.size > 60) continue;
    seen.add(f);
    const text = readText(f);
    if (re.test(text) && new RegExp(`export[^;]*\\b${name}\\b|exports\\.${name}\\b|\\b${name}\\s*[:=]`).test(text)) return true;
    if (depth >= 4) continue;
    for (const m of text.matchAll(/(?:export\s+(?:\*|\{[^}]*\})\s+from|import\s*\(|require\s*\()\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const base = resolve(dirname(f), m[1]);
      for (const c of [base, `${base}.d.ts`, `${base}.d.mts`, `${base}.js`, `${base}.mjs`, `${base}.cjs`, join(base, 'index.d.ts'), join(base, 'index.js'), base.replace(/\.(m?js)$/, '.d.ts')]) {
        if (existsSync(c) && statSync(c).isFile()) { queue.push([c, depth + 1]); break; }
      }
    }
  }
  return false;
}
export function installedLibraries(ROOT) {
  const pj = readJson(join(ROOT, 'package.json')) ?? {};
  const listed = { ...pj.devDependencies, ...pj.optionalDependencies, ...pj.peerDependencies, ...pj.dependencies };
  const out = [];
  for (const lib of LIBRARIES) {
    if (!(lib.pkg in listed)) continue;
    const dir = join(ROOT, 'node_modules', ...lib.pkg.split('/'));
    const ipj = readJson(join(dir, 'package.json'));
    if (!ipj) continue;
    if (exportsName(dir, ipj, lib.entry ?? '', lib.name)) out.push({ ...lib, entry: lib.entry ?? '', version: ipj.version ?? null });
  }
  return out;
}

// ── The components read against them ──────────────────────────────────────────────────────────────────────────────
const importsPkg = (text, pkg) => new RegExp(`(from\\s*|import\\s*\\(?\\s*|require\\s*\\(\\s*)['"]${pkg.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(\\/[^'"]*)?['"]`).test(text);
const spec = (lib) => `${lib.pkg}${lib.entry ? `/${lib.entry}` : ''}`;
const span = ([a, b]) => (a === b ? `line ${a}` : `lines ${a} to ${b}`);
export function sayFinding(f) {
  return `${f.component} ${WHAT[f.kind]} (${span(f.lines)}), and the project installs ${f.library}, whose ${f.name} does it: use it and drop those lines, or keep its own and say why`;
}

// A component the team keeps its own behaviour for, on purpose and with its reason (kept.mjs, --keep): the advice is
// kept as a difference is, under this check, by words that stay the same when its lines move.
export const KEPT_CHECK = 'own-behaviour';
export const keptWhat = (f) => `${WHAT[f.kind]} by hand, where ${f.library}'s ${f.name} does it`;
export const keepMatch = (f) => WHAT[f.kind];

export function behaviourFindings(components = [], libs = []) {
  const out = [];
  if (!libs.length) return noteFired('own-behaviour.mjs', out, { kinds: BEHAVIOUR_KINDS });
  for (const c of components) {
    const fw = frameworkOfFile(c.file, c.text);
    if (!fw) continue;
    for (const h of handWritten(c.text)) {
      const fits = libs.filter((l) => l.kind === h.kind && (!l.frameworks || l.frameworks.includes(fw)));
      // A component that already imports a library that gives it is using it: nothing to say.
      if (!fits.length || fits.some((l) => importsPkg(c.text, l.pkg))) continue;
      // The framework's own first, then any.
      const lib = fits.find((l) => l.frameworks) ?? fits[0];
      const f = { kind: h.kind, component: c.name, file: c.file, line: h.line, lines: h.lines, library: spec(lib), name: lib.name };
      out.push({ ...f, says: sayFinding(f), keepMatch: WHAT[h.kind] });
    }
  }
  return noteFired('own-behaviour.mjs', out, { kinds: BEHAVIOUR_KINDS });
}

export async function ownBehaviourOf(ROOT, cfg = {}) {
  const libs = installedLibraries(ROOT);
  if (!libs.length) return { libraries: [], findings: [] };
  const { codeInputs } = await import('./code-grammar.mjs');
  const components = await codeInputs(ROOT, cfg);
  const all = behaviourFindings(components, libs);
  // What the team keeps on purpose drops out of the advice, and is said apart with its reason.
  const { readKept, keptKey } = await import('./kept.mjs');
  const byKey = new Map(readKept(ROOT).filter((d) => d.check === KEPT_CHECK).map((d) => [d.key, d]));
  const findings = [], kept = [];
  for (const f of all) {
    const d = byKey.get(keptKey(`${KEPT_CHECK} :: ${keptWhat(f)}`));
    if (d && (!d.component || d.component === f.component)) kept.push({ ...f, reason: d.reason, by: d.by ?? null }); else findings.push(f);
  }
  return { libraries: libs, findings, kept };
}

export function behaviourLines(findings = [], { top = 10, kept = [] } = {}) {
  const keptLine = kept.length ? [`  ✋ ${kept.length} kept on purpose: ${kept.slice(0, 3).map((k) => `${k.component} (${k.reason})`).join(', ')}${kept.length > 3 ? ` and ${kept.length - 3} more` : ''}`] : [];
  if (!findings.length) return kept.length ? [`Behaviour written by hand that a library the project installs gives: none open (advice)`, ...keptLine] : [];
  const out = [`Behaviour written by hand that a library the project installs gives: ${findings.length} in ${new Set(findings.map((f) => f.component)).size} component${new Set(findings.map((f) => f.component)).size === 1 ? '' : 's'} (advice)`];
  for (const f of findings.slice(0, top)) out.push(`  ${f.file}:${f.line}  ${f.says}`);
  if (findings.length > top) out.push(`  and ${findings.length - top} more`);
  return [...out, ...keptLine];
}
