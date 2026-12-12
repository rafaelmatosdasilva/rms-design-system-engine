// truth-clues.mjs - what the audit already shows about each side, laid out under the report while the engine has not
// worked out which source is right, and what it works that out from.
//
// The engine asks no one which source is right. It works it out from the few facts that say which side was copied from
// which (workOutTruth, truth.mjs fromEvidence). The rest of what it reads says which side is ahead, kept up, moving or
// used, never which one is right, so it is listed as facts with their counts, laid out by what they are about, names
// and structure apart from values and behaviour, because the commonest answer differs by kind (split: Figma for names
// and structure, the code for values and behaviour) and one total would hide it.
//
// Names and structure
//   onlyFigma / onlyCode  components on one side only                          (component-pairing.mjs)
//   codeProps             props the code has and Figma does not                (the Code → design drift records)
//   offPattern            names that break the system's own naming, per side   (the Component props match Figma records)
// Values and behaviour
//   undeclared            Figma variables the code does not declare            (the token check's record)
//   invented              variables the code declares and Figma has no token for  (the No invented CSS variables records)
//   modeBorrowed          a mode's value the code took from another mode, where Figma has its own  (the token check)
//   copiedByHand          raw values in the code's components equal to a Figma variable's  (hardcoded-matches-figma.txt)
//   codeFirst             token values the code changed since Figma was last read  (code-led-tokens.mjs, from git)
//   rounded               token values one side holds rounded from the other  (the token check's record of both)
// Activity and use
//   figmaActivity         versions saved in Figma since the read before, and the last  (figma-versions.mjs, kept on the props snapshot)
//   codeActivity          commits to the code's components over the same span, and the last  (git)
//   productUse            product files that use the system's components      (usage-map.mjs)
//   codeConnect           Figma's components linked to their code (figma.config.json)
//   firstSeen             which side had each component first: the team's record of Figma reads and git, sharper
//                         with a Figma token (first-seen.mjs)
//
//   roundedPairs(fails) · propsFromDrift(records) · offPatternNames(records) · modeBorrowed(result) · copiedByHand(text, home)
//   cluesOf(parts)                   → { …parts, unread }
//   clueLines(clues)                 → lines                              said under the question, facts only
//   gatherClues(ROOT, cfg, records)  → clues                              read from the project, each part on its own

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { OUT_DIR, PROJECT } from './names.mjs';
import { lengthPx } from './css-values.mjs';

const num = (v) => {
  const t = String(v ?? '').trim();
  if (!/^-?\d*\.?\d+(px|rem|em)?$/.test(t)) return null;
  const n = lengthPx(t, { unitless: true });
  return Number.isFinite(n) ? n : null;
};
const whole = (n) => Math.abs(n - Math.round(n)) < 1e-6;
const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

// One value is the other rounded to a whole pixel, and the other is not whole: the whole one reads as the copy. Two
// whole values, or two that are further apart than rounding moves one, tell nothing.
export function roundedPairs(fails = []) {
  const out = [];
  for (const f of fails ?? []) {
    if (f?.figma == null || f?.css == null) continue;
    const a = num(f.figma), b = num(f.css);
    if (a == null || b == null || a === b) continue;
    if (whole(a) && !whole(b) && Math.round(b) === a) out.push({ token: f.token, figma: f.figma, css: f.css, copy: 'figma' });
    else if (whole(b) && !whole(a) && Math.round(a) === b) out.push({ token: f.token, figma: f.figma, css: f.css, copy: 'code' });
  }
  return out;
}

// The Code → design drift records say "<component>: <n> (<prop>, <prop>, …)".
export function propsFromDrift(records = []) {
  let props = 0;
  const components = new Set();
  for (const r of records ?? []) {
    if (!/Code → design drift/.test(r?.check ?? '')) continue;
    const m = /:\s*(\d+)\b/.exec(String(r.evidence ?? ''));
    if (!m) continue;
    props += Number(m[1]);
    const c = r.component ?? String(r.evidence).split(':')[0].trim();
    if (c) components.add(c);
  }
  return { props, components: components.size };
}

// A name the props check finds off the system's own pattern says where to rename it: `rename it "x" in Figma` or `in the code`.
export function offPatternNames(records = []) {
  const out = { figma: 0, code: 0 };
  for (const r of records ?? []) {
    const m = /named differently from the rest of the system: rename it "[^"]*" in (Figma|the code)/.exec(String(r?.evidence ?? ''));
    if (m) out[m[1] === 'Figma' ? 'figma' : 'code']++;
  }
  return out;
}

export const undeclaredCount = (result) => (result?.fail ?? []).filter((f) => /not declared/i.test(f?.issue ?? '')).length;
export const inventedCount = (records = []) => (records ?? []).filter((r) => /^No invented CSS variables/.test(r?.check ?? '')).length;

// A token whose value in one mode the code writes as Figma's value for another mode of the same token: the code filled
// that mode with what it had, where Figma holds the mode's own value. → { values, modes: [mode] }
export function modeBorrowed(result) {
  const byToken = new Map();
  const put = (token, mode, value) => { if (token == null || mode == null || value == null) return; const k = String(token); if (!byToken.has(k)) byToken.set(k, new Map()); byToken.get(k).set(String(mode).toLowerCase(), value); };
  for (const p of result?.passVars ?? []) put(p.token, p.mode, p.value);
  for (const f of result?.fail ?? []) if (f.figma != null) put(f.token, f.mode, f.figma);
  let values = 0; const modes = new Set();
  for (const f of result?.fail ?? []) {
    if (f?.figma == null || f?.css == null || !f.mode || f.mode === '-') continue;
    const own = String(f.mode).toLowerCase();
    const others = byToken.get(String(f.token)) ?? new Map();
    if ([...others].some(([m, v]) => m !== own && same(v, f.css) && !same(v, f.figma))) { values++; modes.add(f.mode); }
  }
  return { values, modes: [...modes] };
}

// hardcoded-matches-figma.txt: "<file>:<line>: <declaration>", one raw value a Figma variable holds per line. Only the
// lines in the library's own folder count: a page or a mock of the system's showroom is not the system.
export function copiedByHand(text = '', home = null) {
  const lines = String(text ?? '').split('\n').filter((l) => /:\d+:/.test(l));
  if (!home) return lines.length;
  const h = `/${String(home).replace(/\\/g, '/').replace(/^\.?\/+|\/+$/g, '')}/`;
  return lines.filter((l) => l.replace(/\\/g, '/').includes(h)).length;
}

export function cluesOf(parts = {}) {
  const p = { onlyFigma: null, onlyCode: null, codeProps: null, offPattern: null, undeclared: null, invented: null, modeBorrowed: null,
    copiedByHand: null, codeFirst: null, rounded: null, figmaActivity: null, codeActivity: null, productUse: null, codeConnect: null, firstSeen: null, firstSeenWhy: null, ...parts };
  const unread = [];
  if (p.onlyFigma == null || p.onlyCode == null) unread.push('which components are only on one side (the components are not paired yet)');
  if (p.undeclared == null) unread.push('the token values (the token check has not run)');
  if (p.codeFirst == null) unread.push('which token values the code changed since Figma was read (no git history of the theme, or Figma not read)');
  if (p.figmaActivity == null) unread.push('how often each side changed since Figma was read before (known from the second Figma read on)');
  else if (p.codeActivity == null) unread.push('how often the code changed (no git history)');
  if (p.productUse == null) unread.push('whether the products use the code\'s components (no product files found)');
  if (p.firstSeen == null) unread.push(`which side had each component first (${p.firstSeenWhy ?? 'no record of Figma reads, or no git history'})`);
  return { ...p, unread };
}

const s = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const day = (iso) => (iso ? String(iso).slice(0, 10) : null);

export function clueLines(c) {
  if (!c) return [];
  const names = [], values = [], use = [];
  if (c.onlyFigma != null && c.onlyCode != null && (c.onlyFigma || c.onlyCode)) names.push(`${s(c.onlyFigma, 'component')} only in Figma, ${c.onlyCode} only in the code.`);
  if (c.codeProps?.props) names.push(`The code has ${s(c.codeProps.props, 'prop')} Figma does not, in ${s(c.codeProps.components, 'component')}.`);
  if (c.offPattern && (c.offPattern.figma || c.offPattern.code)) names.push(`Names off the system's own pattern: ${c.offPattern.figma} in Figma, ${c.offPattern.code} in the code.`);
  if (c.undeclared || c.invented) values.push(`${s(c.undeclared ?? 0, 'Figma variable')} the code does not declare; ${s(c.invented ?? 0, 'variable')} the code declares with no Figma token.`);
  if (c.modeBorrowed?.values) values.push(`${s(c.modeBorrowed.values, 'value')} in the code's ${c.modeBorrowed.modes.join(', ')} mode${c.modeBorrowed.modes.length === 1 ? '' : 's'} ${c.modeBorrowed.values === 1 ? 'is' : 'are'} another mode's, where Figma has its own.`);
  if (c.copiedByHand) values.push(`${s(c.copiedByHand, 'raw value')} in the code's components ${c.copiedByHand === 1 ? 'equals' : 'equal'} a Figma variable's value, written by hand.`);
  if (c.codeFirst?.changed) values.push(`${s(c.codeFirst.changed, 'token value')} changed in the code since Figma was last read${c.codeFirst.since ? ` (${c.codeFirst.since})` : ''}.`);
  if (c.rounded?.length) {
    const eg = (r) => `${r.token}: Figma ${r.figma}, the code ${r.css}`;
    const fig = c.rounded.filter((r) => r.copy === 'figma'), code = c.rounded.filter((r) => r.copy === 'code');
    if (fig.length) values.push(`${s(fig.length, 'token value')} in Figma read${fig.length === 1 ? 's' : ''} as the code's, rounded (${eg(fig[0])}).`);
    if (code.length) values.push(`${s(code.length, 'token value')} in the code read${code.length === 1 ? 's' : ''} as Figma's, rounded (${eg(code[0])}).`);
  }
  if (c.figmaActivity || c.codeActivity) {
    const f = c.figmaActivity, k = c.codeActivity;
    const since = day(f?.since ?? k?.since);
    use.push(`Since ${since ?? 'the read before'}: Figma ${f ? `saved ${s(f.versions, 'time')}${f.last ? `, last on ${day(f.last)}` : ''}` : 'not read'}; the code's components ${k ? `changed in ${s(k.commits, 'commit')}${k.last ? `, last on ${day(k.last)}` : ''}` : 'not read'}.`);
  }
  if (c.firstSeen) {
    const n = c.firstSeen.counts, total = n.code + n.figma + n.unknown + n.older;
    if (total) use.push(`Which side had it first, of ${s(total, 'paired component')}: the code ${n.code}, Figma ${n.figma}, cannot tell ${n.unknown} (both arrived between two Figma reads), older than the record${c.firstSeen.since ? ` (${day(c.firstSeen.since)})` : ''} ${n.older}.${n.exact ? ` ${s(n.exact, 'date')} from Figma's own history.` : ''}${n.pending ? ` ${n.pending} more to look up in Figma's history on the next run.` : ''}`);
  }
  if (c.productUse) use.push(`${s(c.productUse.using, 'product file')} of ${c.productUse.files.toLocaleString('en')} use${c.productUse.using === 1 ? 's' : ''} the system's components.`);
  if (c.codeConnect) use.push('Figma\'s components are linked to their code (Code Connect).');
  const lines = ['🔎 What the audit shows about each side:'];
  const group = (title, list) => { if (list.length) { lines.push(`   ${title}`); for (const f of list) lines.push(`   • ${f}`); } };
  group('Names and structure', names);
  group('Values and behaviour', values);
  group('Activity and use', use);
  if (!names.length && !values.length && !use.length) lines.push('   • Nothing yet that shows which side leads.');
  for (const u of c.unread) lines.push(`   Not read: ${u}.`);
  return lines;
}

// Each part read on its own: one that cannot be read is said as not read, never as nothing found.
export async function gatherClues(ROOT, cfg = {}, records = [], { outDir = OUT_DIR, token = process.env.FIGMA_TOKEN ?? null,
  git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } = {}) {
  const readJ = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const readT = (p) => { try { return readFileSync(resolve(ROOT, p), 'utf8'); } catch { return null; } };
  const parts = { codeProps: propsFromDrift(records), offPattern: offPatternNames(records), invented: inventedCount(records) };
  let home = null, pairing = null;
  try {
    const { loadPairing } = await import('./component-pairing.mjs');
    pairing = loadPairing(ROOT, cfg);
    home = pairing.home ? relative(ROOT, resolve(ROOT, pairing.home)) : null;
    if (pairing.names?.length) { parts.onlyFigma = pairing.summary().none.length; parts.onlyCode = pairing.codeOnly().length; }
  } catch { /* not paired */ }
  const result = readJ(PROJECT.checkResult.now);
  if (result) { parts.rounded = roundedPairs(result.fail); parts.undeclared = undeclaredCount(result); parts.modeBorrowed = modeBorrowed(result); }
  const hand = readT(`${outDir}/hardcoded-matches-figma.txt`);
  if (hand != null) parts.copiedByHand = copiedByHand(hand, home);
  try {
    const L = await import('./code-led-tokens.mjs');
    const { loadCssSources } = await import('./css-source.mjs');
    const { allModes } = await import('./mode-resolver.mjs');
    const { resolveNamingSpec, tokenToVar, varToToken } = await import('./naming-convention.mjs');
    const vsnap = readJ(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
    const read = vsnap?._updated ?? null;
    if (vsnap && read) {
      const modes = allModes(cfg);
      const theme = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();
      const now = L.codeValues(loadCssSources(ROOT, theme).files, modes);
      let then = null;
      const at = L.themeAt(ROOT, theme, read);
      if (at) then = L.codeValues(loadCssSources(ROOT, theme, { exists: () => true, read: (f) => at.files.find((x) => resolve(ROOT, x.file) === resolve(f))?.text ?? '' }).files, modes);
      else then = L.codeAtRead(ROOT, outDir, read);
      if (then) {
        const spec = resolveNamingSpec(cfg);
        const plan = L.codeLedPlan({ figma: L.figmaValues(vsnap, modes), codeNow: now, codeThen: then, aliases: vsnap.aliases ?? {},
          toVar: (n) => tokenToVar(n, spec), toToken: (c) => { try { return varToToken(c, spec); } catch { return null; } } });
        parts.codeFirst = { changed: (plan.counts.changes ?? 0) + (plan.counts.created ?? 0), since: day(read) };
      }
    }
  } catch { /* the code at Figma's read cannot be read */ }
  // Who saved Figma since the read before is kept on the props snapshot (audit.mjs); only the counts are shown, never a name.
  const ed = readJ(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json')?._editors;
  const since = ed?.since ?? null;
  if (ed?.editors?.length) parts.figmaActivity = { since, versions: ed.editors.reduce((n, e) => n + (e.versions ?? 0), 0), last: ed.editors.map((e) => e.last).filter(Boolean).sort().at(-1) ?? null };
  if (home && since) {
    try {
      const log = git(['log', `--since=${since}`, '--format=%cI', '--', home]).trim();
      const dates = log ? log.split('\n') : [];
      parts.codeActivity = { since, commits: dates.length, last: dates[0] ?? null };
    } catch { /* no git history */ }
  }
  try {
    const { productFiles } = await import('./usage-map.mjs');
    const files = productFiles(ROOT, cfg).filter((f) => f.product);
    if (files.length && pairing?.names?.length) {
      const tags = pairing.names.map((n) => String(n).replace(/[^A-Za-z0-9]/g, '')).filter((n) => n.length > 2);
      const pascal = tags.map((n) => n[0].toUpperCase() + n.slice(1));
      const re = new RegExp(`<(${[...new Set(pascal)].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})[\\s/>]`);
      parts.productUse = { files: files.length, using: files.filter((f) => re.test(f.text)).length };
    }
  } catch { /* no products */ }
  parts.codeConnect = existsSync(resolve(ROOT, 'figma.config.json'));
  Object.assign(parts, await readFirstSeen(ROOT, cfg, { pairing, home, token, git, readJ }));
  return cluesOf(parts);
}

// Which side had each component first: the team's record of its Figma reads and git, with no token; Figma's own
// history narrows the close calls when a token is there (first-seen.mjs). { firstSeen } or { firstSeenWhy }.
async function readFirstSeen(ROOT, cfg, { pairing, home, token, git, readJ }) {
  try {
    const fs = await import('./first-seen.mjs');
    const reads = fs.figmaReads(ROOT, cfg, { git });
    const snapFS = readJ(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
    const pairs = fs.pairsOf(ROOT, pairing, snapFS);
    const added = fs.codeAdded(ROOT, home ?? pairs.map((x) => x.file), { git });
    if (!reads) return { firstSeenWhy: 'no record of Figma reads: send them to the snapshot store, or commit the snapshots' };
    if (!added) return { firstSeenWhy: 'no git history of the code' };
    let r = fs.firstSeen({ reads, added, pairs });
    if (token && cfg.figmaFileKey) {
      const fv = await import('./figma-versions.mjs');
      r = await fs.sharpen(r, { ROOT, fileKey: cfg.figmaFileKey, token, versionsSince: fv.versionsSince, componentAt: fv.componentAt });
    }
    return { firstSeen: r };
  } catch { return {}; }
}

// Which source is right, worked out from what says who copied whom (truth.mjs fromEvidence), and kept in
// TRUTH_FROM_EVIDENCE for every part of the run that reads truthOf: the differences, the measured values, the control
// center. Read before the run's checks start, so the token values are the last run's. A team's own `truth` comes first
// and nothing is worked out. Returns truthOf's answer.
export async function workOutTruth(ROOT, cfg = {}, { token = process.env.FIGMA_TOKEN ?? null,
  git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } = {}) {
  const tr = await import('./truth.mjs');
  const own = tr.truthOf(cfg, { root: ROOT });
  if (own.decided && !own.evidence) return own;
  const readJ = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  let pairing = null, home = null;
  try {
    const { loadPairing } = await import('./component-pairing.mjs');
    pairing = loadPairing(ROOT, cfg);
    home = pairing.home ? relative(ROOT, resolve(ROOT, pairing.home)) : null;
  } catch { /* not paired */ }
  const result = readJ(PROJECT.checkResult.now);
  const { firstSeen = null } = await readFirstSeen(ROOT, cfg, { pairing, home, token, git, readJ });
  const worked = tr.fromEvidence({ firstSeen, rounded: result ? roundedPairs(result.fail) : null });
  try {
    mkdirSync(resolve(ROOT, OUT_DIR), { recursive: true });
    writeFileSync(resolve(ROOT, tr.TRUTH_FROM_EVIDENCE), JSON.stringify({ at: new Date().toISOString(), ...worked }, null, 1) + '\n');
  } catch { /* not kept: the run works with Figma's default */ }
  return tr.truthOf(cfg, { root: ROOT });
}
