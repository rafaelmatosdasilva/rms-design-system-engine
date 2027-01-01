// figma-branch.mjs - what merging a Figma branch would change in each contract, said before it merges.
//
// The branch is read into a folder of its own, OUT_DIR/figma-branch/<branch key>/figma: the main file's snapshots copied
// first, so a part the read leaves alone stays as main has it, and a ds-config.json there that names the branch and no
// store, so nothing read from the branch reaches the team's snapshots. The contracts are then built twice from the
// project's own code, once on main's snapshots and once on the branch's, each into a folder of its own, and compared
// with the code side's own comparison (contract-changes.mjs): per component, the options, states, tokens and defaults
// that move, what breaks in the code and which products use it. The project's own contracts are never touched.
//
//   branchOf(link)                       → { key, main } | null: a Figma branch link's branch key and its main file's
//   SNAPSHOT_PATHS                       the ds-config.json paths a contract is built from, with their defaults
//   placeOf(ROOT, key)                   → { dir, figma, main, branch }: the branch's folders under OUT_DIR
//   prepareBranch(ROOT, cfg, link)       → { dir, cfg }: the branch's folder, seeded with main's snapshots once
//   branchConfig(cfg, figmaDir)          → the project's ds-config, its snapshots read from the branch's folder
//   builtConfig(cfg)                     → a ds-config whose contract build writes only where it is told
//   withUsage(now, base)                 → the branch's record, each component's products as main's code says them
//   branchReport(base, now, { link, name, at, ... }) → { code, lines, markdown, record }
//
// The engine reads Figma and never writes to it: the report is written for the person to paste into the branch's
// review in Figma, and into the merge request where the code side's report already goes.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compare, verdict } from './contract-changes.mjs';
import { OUT_DIR } from './names.mjs';

export const BRANCH_DIR = 'figma-branch';
export const BRANCH_REPORT = 'figma-branch-changes.md';
export const BRANCH_FILE = 'figma-branch-changes.json';

const BRANCH_RE = /figma\.com\/(?:design|file)\/([A-Za-z0-9]+)\/branch\/([A-Za-z0-9]+)/;
export function branchOf(link) {
  const m = String(link ?? '').match(BRANCH_RE);
  return m ? { key: m[2], main: m[1] } : null;
}

// Each Figma snapshot a contract is built from (contract-gen.mjs), with the default it is read at when ds-config.json
// names none. The skeleton's default sits beside the structure snapshot (figma-capture.mjs componentFiles).
export const SNAPSHOT_PATHS = [
  ['snapshotVars', 'figma-vars.snapshot.json'],
  ['snapshotStructure', 'figma-structure.snapshot.json'],
  ['compPropsSnapshot', 'figma-component-props.snapshot.json'],
  ['compositionSnapshot', 'component-composition.snapshot.json'],
  ['snapshotScreenComponents', 'figma-screen-components.snapshot.json'],
  ['stateBindings', 'component-state-bindings.json'],
  ['stateTokens', 'component-state-tokens.json'],
  ['snapshotSkeleton', null],
  ['snapshotExamples', null],
];
const pathOf = (paths, k, d) => paths[k] ?? (k === 'snapshotSkeleton' ? String(paths.snapshotStructure ?? 'figma-structure.snapshot.json').replace(/[^/\\]+$/, 'figma-skeleton.snapshot.json')
  : k === 'snapshotExamples' ? join(dirname(paths.snapshotVars ?? 'figma-vars.snapshot.json'), 'figma-examples.snapshot.json') : d);
// → [[key, path as the project reads it]]
export const snapshotPaths = (cfg = {}) => SNAPSHOT_PATHS.map(([k, d]) => [k, pathOf(cfg.paths ?? {}, k, d)]);

export function placeOf(ROOT, key) {
  const dir = join(ROOT, OUT_DIR, BRANCH_DIR, key);
  return { dir, figma: join(dir, 'figma'), main: join(dir, 'contracts-main'), branch: join(dir, 'contracts-branch') };
}

// The project's ds-config as the branch's folder holds it: the branch named as the Figma file, each snapshot at the
// path the project reads it at (so a read there writes where the build below reads), no store to send a read to.
export function folderConfig(cfg, link) {
  const { stores, ...rest } = cfg;
  return { ...rest, figmaFileKey: link, paths: { ...(cfg.paths ?? {}), ...Object.fromEntries(snapshotPaths(cfg)) } };
}

export function prepareBranch(ROOT, cfg, link, { fresh = false } = {}) {
  const b = branchOf(link);
  if (!b) throw new Error('not a Figma branch link: a branch\'s link reads figma.com/design/<file>/branch/<branch>/…');
  const p = placeOf(ROOT, b.key), conf = join(p.figma, 'ds-config.json');
  const seeded = existsSync(conf) && !fresh;
  mkdirSync(p.figma, { recursive: true });
  if (!seeded) for (const [, rel] of snapshotPaths(cfg)) {
    const from = resolve(ROOT, rel), to = resolve(p.figma, rel);
    if (!existsSync(from)) continue;
    mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to);
  }
  // The Figma tool's server, for a read through Figma Console MCP, as the project names it.
  if (!seeded && existsSync(join(ROOT, '.mcp.json'))) copyFileSync(join(ROOT, '.mcp.json'), join(p.figma, '.mcp.json'));
  writeFileSync(conf, JSON.stringify(folderConfig(cfg, link), null, 2) + '\n');
  return { ...p, key: b.key, mainKey: b.main, seeded, cfg: folderConfig(cfg, link) };
}

// A ds-config whose contract build writes only into the folder it is given (contract-gen.mjs publishTo): no output
// the project names elsewhere (llms.txt, the prop types, the tokens), no store.
export function builtConfig(cfg) {
  const { stores, ...rest } = cfg;
  const cc = Object.fromEntries(Object.entries(cfg.contracts ?? {}).filter(([k]) => !/out$/i.test(k)));
  return { ...rest, contracts: cc };
}

// The project's ds-config with each snapshot read from the branch's folder; the code is the project's own.
export function branchConfig(cfg, figmaDir) {
  const b = builtConfig(cfg);
  return { ...b, paths: { ...(cfg.paths ?? {}), ...Object.fromEntries(snapshotPaths(cfg).map(([k, rel]) => [k, resolve(figmaDir, rel)])) } };
}

// Which products use a component is the code's to say, and the code is the same on both sides: main's words for both.
export function withUsage(now, base) {
  const contracts = Object.fromEntries(Object.entries(now?.contracts ?? {}).map(([n, c]) => {
    const { usedBy: u, reach: r } = base?.contracts?.[n] ?? {};
    const { usedBy, reach, ...own } = c;
    return [n, { ...own, ...(u ? { usedBy: u } : {}), ...(r ? { reach: r } : {}) }];
  }));
  return { ...now, contracts };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The report: the code side's comparison, said of a Figma branch. failOn 'never': it says, the person decides.
export function branchReport(base, now, { link, name = null, at = new Date().toISOString(), products = [], account = () => null } = {}) {
  const b = branchOf(link);
  const called = name ? `the Figma branch ${name}` : 'the Figma branch';
  const v = verdict(base, now, { failOn: 'never', products, account });
  const changed = base && now ? compare(base, now) : [];
  const breaking = changed.filter((c) => c.breaking.length);
  const head = changed.length
    ? `${called} would change ${plural(changed.length, 'contract', 'contracts')}${breaking.length ? `, ${plural(breaking.length, 'with a breaking change', 'with breaking changes')} (${breaking.map((c) => c.name).join(', ')})` : ', none of them breaking'}`
    : `${called} would change no contract`;
  const lines = [`${breaking.length ? '⚠️' : changed.length ? 'ℹ️' : '✅'} Merged, ${head}.`,
    // Each component's lines as the code side says them; its closing verdict is the line above, said of the branch.
    ...v.lines.filter((l) => /^(•|⚠️|❌) |^ {3}/.test(l) && !/^❌ \d/.test(l) && !/^ {3}(Compared|failOn|Account for)/.test(l))];
  const md = [`### What merging ${called} would change in the contracts`, '', `Compared with the main file, from this project's own code. ${capital(head)}.`, '',
    ...(changed.length ? v.markdown.split('\n').filter((l) => /^ *- /.test(l)) : []), '',
    breaking.length ? 'A breaking change here breaks the code that uses the component once the branch merges and the contracts are built again: change the code with it, or keep the option in Figma.' : '',
    `Branch: ${link}`].filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0)).join('\n') + '\n';
  const record = { version: 1, at, link, ...(b ? { key: b.key, main: b.main } : {}), ...(name ? { name } : {}),
    changes: changed.map((c) => ({ name: c.name, kind: 'component', change: c.change, items: c.items, breaking: c.breaking, usedBy: c.usedBy })) };
  return { code: 0, lines, markdown: md, record };
}
const capital = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

export function writeReport(ROOT, r) {
  const out = join(ROOT, OUT_DIR);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, BRANCH_REPORT), r.markdown);
  writeFileSync(join(out, BRANCH_FILE), JSON.stringify(r.record, null, 1) + '\n');
  return { md: join(OUT_DIR, BRANCH_REPORT), json: join(OUT_DIR, BRANCH_FILE) };
}

export function readReport(ROOT) {
  try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, BRANCH_FILE), 'utf8')); } catch { return null; }
}
