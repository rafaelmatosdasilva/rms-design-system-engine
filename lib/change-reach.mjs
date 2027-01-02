// change-reach.mjs - how far a change to the tokens reaches, before it merges.
//
// The same edit is cheap in one place and costly in another. A value set again in one mode moves one combination; the
// same value moved where every mode and brand inherits it moves all of them; a name added, renamed or taken away is
// one every variation has to answer. So a change to the theme is read twice, as it was and as it is, and each
// combination of the variations it declares (each brand by each mode, each breakpoint layer) is resolved on its own,
// every var() followed to its value. What differs is counted in those resolved sets, and the change is said as one of
// three kinds, each with what it asks for:
//   names     - a name added, renamed or removed where every variation reads it: announce it and give it a version;
//   inherited - a value moved where every variation inherits it: test every combination it reaches;
//   local     - only the values a variation sets for itself: it goes through as usual.
// Each change read is kept with its kind, so the trend shows: when most keep being of the first kind, the alias layer
// is unfinished, and the variations reach past it to names that should not have to move.
//
//   variations(css)                → [{ conds: [atom], decls: [{ name, value }] }] each block that writes custom
//                                    properties for the whole page, with what must hold for it to apply (none: the base)
//   conditionsOf(selector, media, { isMode }) → [atom] what must hold for one selector to reach the whole page, or null
//   resolveSets(css)               → { sets: [{ label, atoms }], values: { label: { name: value } }, base: { name: raw } }
//   changeReach(before, after)     → { kind, moved, of, sets: [label], added, removed, renamed: [[from, to]],
//                                      inherited: [name], local: [{ name, sets }], newSets, goneSets }
//   reachOf(ROOT, cfg, { from })   → the change between the theme at `from` (a git ref) and as it is now, or null
//   reachKey(reach)                → the key a change is kept under, so reading it again never counts it twice
//   recordReach(ROOT, reach, key)  → { changes, names, unfinished }: the kinds read so far, newest last
//   reachLines(reach, trend) / reachMarkdown(reach, trend)
//
// Pure but for reachOf (reads git and the theme) and recordReach (keeps the trend in the engine's folder).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { OUT_DIR } from './names.mjs';

export const TREND_FILE = `${OUT_DIR}/change-reach.json`;
const KEEP = 50;          // the changes the trend remembers
const MOST_SETS = 128;    // past this many combinations, each variation is read alone over the base
const ROOTISH = /(?::root|\bhtml\b|\bbody\b|:host)/g;
const MODE_CLASS = /^(dark|light|dim|night|day|hc|high-contrast|theme-[\w-]+|brand-[\w-]+|mode-[\w-]+)$/;

// Each block, with the @media rules around it.
function blocks(css) {
  const src = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ');
  const out = [], stack = [];
  let buf = '';
  for (const ch of src) {
    if (ch === '{') { stack.push(buf.trim()); buf = ''; }
    else if (ch === '}') {
      const prelude = stack.pop();
      if (prelude != null && !prelude.startsWith('@')) {
        const decls = [...buf.matchAll(/(--[\w-]+)\s*:\s*([^;]*)/g)].map((m) => ({ name: m[1], value: m[2].trim() }));
        if (decls.length) out.push({ selector: prelude.replace(/\s+/g, ' '), media: stack.filter((p) => /^@media\b/i.test(p)), decls });
      }
      buf = '';
    } else buf += ch;
  }
  return out;
}

// What must hold for one selector of a block to reach the whole page: its attributes ([data-theme="dark"]), its mode
// or brand classes (.dark, .brand-acme), and its media. null for a selector that scopes a part of the page (a
// component's .button), which is the component's and no variation. A web component's :host([data-theme="dark"]), a
// language's :lang(ar) and a :where() or :is() around one selector say the same thing another way, and what a selector
// leaves out (:not([data-theme="light"])) is no variation of its own. isMode: whether a class with no :root before it is
// a mode's (the words everybody uses, unless the caller knows the system's own).
export function conditionsOf(selector, media = [], { isMode = (c) => MODE_CLASS.test(c) } = {}) {
  selector = String(selector).replace(/:not\([^()]*\)/g, '').replace(/:(?:where|is)\(([^(),]*)\)/g, '$1').replace(/:host\(([^()]*)\)/g, ':host$1').replace(/:lang\(\s*["']?([\w-]+)["']?\s*\)/g, '[lang="$1"]');
  const had = ROOTISH.test(selector);
  ROOTISH.lastIndex = 0;
  const rest = selector.replace(ROOTISH, '').trim();
  if (rest && !/^(\[[^\]]+\]|\.[\w-]+)+$/.test(rest)) return null;
  const atoms = [];
  for (const m of rest.matchAll(/\[\s*([\w-]+)\s*(?:[~|^$*]?=\s*["']?([^\]"']*)["']?)?\s*\]|\.([\w-]+)/g)) {
    if (m[3] != null) { if (!had && !isMode(m[3])) return null; atoms.push(`class:${m[3]}=on`); }
    else atoms.push(`${m[1]}=${m[2] ?? 'set'}`);
  }
  for (const q of media) {
    const feature = /\(\s*([\w-]+)\s*:/.exec(q)?.[1] ?? 'media';
    atoms.push(`media:${feature}=${q.replace(/^@media\s*/i, '').replace(/\s+/g, ' ')}`);
  }
  return atoms;
}

export function variations(css) {
  const out = [];
  for (const b of blocks(css)) for (const sel of b.selector.split(',').map((s) => s.trim()).filter(Boolean)) {
    const conds = conditionsOf(sel, b.media);
    if (conds) out.push({ conds, decls: b.decls });
  }
  return out;
}

const axisOf = (atom) => atom.slice(0, atom.indexOf('='));
const label = (atoms) => (atoms.length ? atoms.map((a) => a.replace(/^class:/, '.').replace(/=on$/, '').replace(/^media:[\w-]+=/, '@media ')).join(' ') : 'base');

export function resolveSets(css) {
  const vs = variations(css);
  const axes = new Map();
  for (const v of vs) for (const a of v.conds) (axes.get(axisOf(a)) ?? axes.set(axisOf(a), new Set()).get(axisOf(a))).add(a);
  // Every combination of one option (or none) per axis; too many, and each variation alone over the base.
  let sets = [[]];
  const width = [...axes.values()].reduce((n, s) => n * (s.size + 1), 1);
  if (width <= MOST_SETS) for (const opts of axes.values()) sets = sets.flatMap((s) => [s, ...[...opts].map((o) => [...s, o])]);
  else sets = [[], ...[...new Set(vs.map((v) => v.conds.join('\u0000')))].filter(Boolean).map((k) => k.split('\u0000'))];
  const order = vs.map((v, i) => ({ v, i })).sort((a, b) => a.v.conds.length - b.v.conds.length || a.i - b.i).map((x) => x.v);
  const base = {};
  for (const v of vs) if (!v.conds.length) for (const d of v.decls) base[d.name] = d.value;
  const values = {};
  for (const atoms of sets) {
    const env = {};
    for (const v of order) if (v.conds.every((c) => atoms.includes(c))) for (const d of v.decls) env[d.name] = d.value;
    const done = {};
    const valueOf = (name, seen = []) => {
      if (name in done) return done[name];
      if (seen.includes(name) || !(name in env)) return null;
      const out = env[name].replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, (all, n, fb) => valueOf(n, [...seen, name]) ?? (fb != null ? fb.trim() : 'unset'));
      return (done[name] = out);
    };
    values[label(atoms)] = Object.fromEntries(Object.keys(env).map((n) => [n, valueOf(n)]));
  }
  return { sets: sets.map((atoms) => ({ label: label(atoms), atoms })), values, base };
}

export function changeReach(before, after) {
  const B = resolveSets(before), A = resolveSets(after);
  const bl = new Set(B.sets.map((s) => s.label)), al = new Set(A.sets.map((s) => s.label));
  const newSets = [...al].filter((l) => !bl.has(l)), goneSets = [...bl].filter((l) => !al.has(l));
  let added = Object.keys(A.base).filter((n) => !(n in B.base)), removed = Object.keys(B.base).filter((n) => !(n in A.base));
  // A name gone and a name come with the same value is a rename.
  const renamed = [];
  for (const r of [...removed]) {
    const a = added.find((n) => A.values.base?.[n] != null && A.values.base[n] === B.values.base?.[r]);
    if (a) { renamed.push([r, a]); added = added.filter((n) => n !== a); removed = removed.filter((n) => n !== r); }
  }
  const moved = new Map();   // name → [set]
  for (const l of [...al].filter((x) => bl.has(x))) {
    const b = B.values[l] ?? {}, a = A.values[l] ?? {};
    for (const n of new Set([...Object.keys(b), ...Object.keys(a)])) if (b[n] !== a[n]) (moved.get(n) ?? moved.set(n, []).get(n)).push(l);
  }
  const sets = [...new Set([...moved.values()].flat())];
  const inherited = [...moved.keys()].filter((n) => n in B.base && n in A.base && B.base[n] !== A.base[n]);
  const local = [...moved].filter(([n]) => !inherited.includes(n) && !added.includes(n) && !removed.includes(n) && !renamed.flat().includes(n)).map(([name, s]) => ({ name, sets: s }));
  const kind = added.length || removed.length || renamed.length || newSets.length || goneSets.length ? 'names' : inherited.length ? 'inherited' : sets.length ? 'local' : null;
  return { kind, moved: sets.length, of: al.size, sets, added, removed, renamed, inherited, local, newSets, goneSets };
}

const git = (ROOT, args) => { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return r.status === 0 ? r.stdout : null; };

export function reachOf(ROOT, cfg = {}, { from = null } = {}) {
  const paths = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().filter((p) => p && !/^https?:\/\//.test(p));
  const ref = from && from !== 'what is not committed' ? from : 'HEAD';
  const top = String(git(ROOT, ['rev-parse', '--show-prefix']) ?? '').trim();
  const before = paths.map((p) => git(ROOT, ['show', `${ref}:${top}${p.replace(/^\.\//, '')}`]) ?? '').join('\n');
  const after = paths.map((p) => { const f = resolve(ROOT, p); return existsSync(f) ? readFileSync(f, 'utf8') : ''; }).join('\n');
  if (!before.trim() && !after.trim()) return null;
  if (before === after) return { ...changeReach(before, after), from: ref, same: true };
  return { ...changeReach(before, after), from: ref };
}

export const reachKey = (r) => createHash('sha256').update(JSON.stringify([r?.from, r?.added, r?.removed, r?.renamed, r?.inherited, r?.local, r?.newSets, r?.goneSets])).digest('hex').slice(0, 16);

export function recordReach(ROOT, reach, key, { now = new Date().toISOString() } = {}) {
  const at = resolve(ROOT, TREND_FILE);
  let kept = { changes: [] };
  try { kept = JSON.parse(readFileSync(at, 'utf8')); } catch { /* the first change read */ }
  const changes = (kept.changes ?? []).filter((c) => c.key !== key);
  if (reach?.kind) changes.push({ key, at: now, kind: reach.kind, moved: reach.moved, of: reach.of });
  const last = changes.slice(-KEEP);
  try { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, JSON.stringify({ changes: last }, null, 2) + '\n'); } catch { /* the lines still say it */ }
  const names = last.filter((c) => c.kind === 'names').length;
  return { changes: last, names, unfinished: last.length >= 5 && names > last.length / 2 };
}

const list = (xs, n = 5) => xs.slice(0, n).join(', ') + (xs.length > n ? `, and ${xs.length - n} more` : '');
function says(r) {
  const out = [];
  if (r.kind === 'names') {
    const what = [r.added.length ? `adds ${list(r.added)}` : null, r.removed.length ? `removes ${list(r.removed)}` : null,
      r.renamed.length ? `renames ${list(r.renamed.map(([a, b]) => `${a} to ${b}`))}` : null,
      r.newSets.length ? `adds the variation ${list(r.newSets)}` : null, r.goneSets.length ? `takes away the variation ${list(r.goneSets)}` : null].filter(Boolean);
    out.push(`It ${what.join(' and ')}, a name every variation has to answer. Announce it, and give it a version.`);
  }
  if (r.inherited.length) out.push(`It moves ${r.inherited.length === 1 ? 'a value' : 'values'} every variation inherits (${list(r.inherited)}). Test each combination it reaches, ${r.moved} of ${r.of}.`);
  if (r.kind === 'local') out.push(`It touches only the values a variation sets for itself (${list(r.local.map((x) => `${x.name} in ${list(x.sets, 2)}`), 3)}). It goes through as usual.`);
  return out;
}

export function reachLines(r, trend = null) {
  if (!r) return [];
  if (!r.kind) return [`📏 HOW FAR THE CHANGE REACHES  against ${r.from}: no token moves in any of the ${r.of} resolved set${r.of === 1 ? '' : 's'}.`];
  const out = [`📏 HOW FAR THE CHANGE REACHES  against ${r.from}: values move in ${r.moved} of ${r.of} resolved set${r.of === 1 ? '' : 's'} (each brand by each mode).`];
  for (const l of says(r)) out.push(`   ${l}`);
  if (trend?.unfinished) out.push(`   ${trend.names} of the last ${trend.changes.length} token changes added, renamed or removed a name. The alias layer is unfinished, so changes keep reaching every variation.`);
  return out;
}

export function reachMarkdown(r, trend = null) {
  if (!r?.kind) return '';
  return [`**How far the change reaches:** values move in ${r.moved} of ${r.of} resolved sets (each brand by each mode).`, '', ...says(r).map((l) => `- ${l}`),
    ...(trend?.unfinished ? [`- ${trend.names} of the last ${trend.changes.length} token changes added, renamed or removed a name. The alias layer is unfinished.`] : [])].join('\n');
}
