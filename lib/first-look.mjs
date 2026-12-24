// first-look.mjs - a first run that only reads: where Figma, the code and the docs already disagree, with nothing
// written into the project.
//
// A team deciding whether to use the engine has a system as it is, untidy, and no wish to let a tool write into it to
// find out. --read-only skips the engine's own writes one by one, and a run writes in many places (its setup, its
// snapshots, its reports), so a look that has to promise "nothing" cannot rest on remembering every one. Instead the
// project is copied outside itself (a copy-on-write clone where the disk has them, so the copy is quick and takes no
// room), the engine runs on the copy exactly as it would on the project (set up with no questions, then a full audit),
// and the report is read from there. The project is fingerprinted before and after, and the run says it is unchanged
// only when every file is still as it was. The copy is kept, outside the project, so the next look (or giving the
// Figma file) reuses what it read.
//
//   lookDir(root)                 → folder      where this project's copy and report live (outside it)
//   fingerprint(root)             → Map         every file's path → size and time
//   changedFiles(before, after)   → [path]      what moved between two fingerprints
//   setupPlan({ given, last, … }) → { args, why }  whether the copy is set up (again) before the audit
//   lookReport(records, opts)     → { lines, markdown }   the disagreements, grouped, ranked, with who changes
//   firstLook({ root, … })        → exit code   the whole run

import { cpSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, lstatSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OUT_DIR } from './names.mjs';
import { truthOf, truthSaid, truthLine } from './truth.mjs';
import { clueLines, gatherClues } from './truth-clues.mjs';
import { plainAction } from './run-diff.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

export function lookDir(root, env = process.env) {
  const abs = resolve(root);
  const id = `${basename(abs).replace(/[^\w.-]+/g, '-')}-${createHash('sha256').update(abs).digest('hex').slice(0, 8)}`;
  return join(env.DESIGN_SYSTEM_ENGINE_LOOK_DIR || join(homedir(), '.cache', 'rms-design-system-engine', 'look'), id);
}

// Every file under root (symbolic links as themselves, never followed): its size and modification time, which is what
// changes when anything writes it. A folder that only the look's own copy would be is never inside root.
export function fingerprint(root) {
  const out = new Map();
  const walk = (dir) => {
    let names; try { names = readdirSync(dir); } catch { return; }
    for (const n of names) {
      const p = join(dir, n);
      let st; try { st = lstatSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p);
      else out.set(relative(root, p).split(sep).join('/'), `${st.size}:${Math.round(st.mtimeMs)}`);
    }
  };
  walk(root);
  return out;
}

export function changedFiles(before, after) {
  const changed = [];
  for (const [p, v] of after) if (before.get(p) !== v) changed.push(p);
  for (const p of before.keys()) if (!after.has(p)) changed.push(p);
  return [...new Set(changed)].sort();
}

// The project into its copy: a clone of each file where the disk can (instant, no room taken), a copy where it cannot.
// A file already in the copy at the same size and time is left, so a second look copies only what changed; a file the
// project no longer has goes from the copy too, but the engine's own (what it read of Figma, its reports) stays.
function copyProject(root, copy, lastList) {
  mkdirSync(copy, { recursive: true });
  cpSync(root, copy, {
    recursive: true, force: true, preserveTimestamps: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE,
    filter: (src) => {
      let s; try { s = lstatSync(src); } catch { return false; }
      if (s.isDirectory() || s.isSymbolicLink()) return true;
      try { const d = statSync(join(copy, relative(root, src))); return !(d.size === s.size && Math.round(d.mtimeMs) === Math.round(s.mtimeMs)); } catch { return true; }
    },
  });
  for (const p of lastList) if (!existsSync(join(root, p))) rmSync(join(copy, p), { force: true });
}

// What a look gives setup, as the person gave it to --look: the Figma file, the docs, the token CSS and an upstream
// Figma file. A look remembers them (setup.json beside the copy), so setting the copy up again keeps them.
export const LOOK_OPTIONS = ['--figma-url', '--documentation', '--theme-css', '--figma-source-url'];
// The project's stylesheets in a fingerprint (its own, never a package's): what setup reads the tokens from.
export const cssPrint = (print) => new Map([...print].filter(([p]) => /\.(css|scss|sass|less)$/i.test(p) && !/(^|\/)node_modules\//.test(p) && !p.startsWith(`${OUT_DIR}/`)));

// Whether the copy is set up (again) before the audit: → { args | null, options, why }. The first look sets it up. A
// later one sets it up again (--init --reconfigure) when --theme-css is given, when another option differs from the
// last look's, or when the project's stylesheets changed since then (lastCss and cssNow, cssPrint's). A project with a
// ds-config.json of its own is read with it, never set up over it.
export function setupPlan({ given = {}, last = null, copyHasConfig = false, projectHasConfig = false, cssNow = new Map() } = {}) {
  const options = { ...(last?.options ?? {}), ...Object.fromEntries(Object.entries(given).filter(([, v]) => v != null)) };
  const args = ['--init', '--project=.', '--no-hooks', ...LOOK_OPTIONS.filter((f) => options[f]).map((f) => `${f}=${options[f]}`)];
  if (!copyHasConfig) return { args, options, why: 'no setup yet' };
  if (projectHasConfig) return { args: null, options, why: null };
  const why = [];
  if (given['--theme-css']) why.push('--theme-css was given');
  const moved = LOOK_OPTIONS.filter((f) => f !== '--theme-css' && given[f] != null && given[f] !== last?.options?.[f]);
  if (moved.length) why.push(`${moved.join(' and ')} ${moved.length === 1 ? 'differs' : 'differ'} from the last look`);
  const css = last?.css ? changedFiles(new Map(last.css), cssNow) : [];
  if (css.length) why.push(`${css.length} stylesheet${css.length === 1 ? '' : 's'} changed since the last look (${css.slice(0, 3).join(', ')}${css.length > 3 ? ' …' : ''})`);
  return why.length ? { args: [...args, '--reconfigure'], options, why: why.join(', and ') } : { args: null, options, why: null };
}

const DOCS = /^(Docs tell the truth|Documentation|Intent layer|Usage guidelines)/i;
const NOT_A_SOURCE = /^(Data is up to date|What this audit actually checked|System health|Prune candidates|Exemption debt|Contract completeness|AI-readiness|Accessibility|Token contrast)/;

// Why no two sources were compared, in the words the report opens with.
const notComparedWhy = (sources) => (sources.figma ? 'because the audit stopped before it compared them (its own output says where)' : 'because no Figma file was given');

// What the audit found in the code alone, where no other source is needed: the accessibility read from the markup and the
// styles (a11y-static.json) and the pages or components it opened in a browser (a11y.json). Each is null when it did not
// run, so "nothing found" is only ever said of a check that ran. → { markup, styles, opened, findings: [{ file, line, desc, from }] } | null
export function codeAloneOf(fromCode, inBrowser) {
  const opened = Array.isArray(inBrowser?.issues) ? inBrowser.pages ?? 0 : null;
  if (!fromCode?.files && opened == null) return null;
  const findings = [
    ...(fromCode?.findings ?? []).map((f) => ({ file: f.file, line: f.line, desc: f.desc, from: 'code' })),
    ...(opened == null ? [] : inBrowser.issues).map((x) => ({ file: null, line: null, desc: [x.component, x.issue, x.selector].filter(Boolean).join(' · ') + (x.fix ? `. ${x.fix}` : ''), from: 'browser' })),
  ];
  return { markup: fromCode?.files?.markup ?? null, styles: fromCode?.files?.styles ?? null, opened, findings };
}
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function codeAloneLines(c) {
  const by = (from) => c.findings.filter((f) => f.from === from);
  const parts = [];
  if (c.styles != null) parts.push(`${many(by('code').length, 'accessibility finding')} in ${c.markup} markup and ${many(c.styles, 'style file')}`);
  parts.push(c.opened != null ? `${many(by('browser').length, 'accessibility finding')} in a browser` : 'no component was opened in a browser');
  return [`From the code alone: ${parts.join(', and ')}.`, ...by('code').concat(by('browser')).slice(0, 5).map((f) => `• ${f.file ? `${f.file}${f.line ? `:${f.line}` : ''}  ` : ''}${f.desc.replace(/\s+/g, ' ').slice(0, 160)}`),
    ...(c.findings.length > 5 ? [`… and ${c.findings.length - 5} more in the report.`] : [])];
}

// The records of a full audit (findings.json) as a first look: which sources disagree, how much, what first, and who
// changes each under the side the engine took (the team's own, else worked out from the evidence, else Figma's default). sources: { figma, code, docs } true when read.
// compared: false when the audit compared no two sources (no Figma file, or it stopped before it did). The report then
// says so first, with why, and gives what the code alone showed (codeAlone, codeAloneOf's), never "no disagreement".
export function lookReport(records = [], { project = '', sources = {}, truth = truthOf({}), notChecked = [], next = [], unchanged = null, clues = null, compared = true, codeAlone = null } = {}) {
  const between = records.filter((r) => r.difference && !NOT_A_SOURCE.test(r.check ?? ''));
  const pair = (r) => (DOCS.test(r.check ?? '') ? 'docs' : 'figma-code');
  const byCheck = new Map();
  for (const r of between) {
    const k = r.check || 'Other';
    if (!byCheck.has(k)) byCheck.set(k, { check: k, pair: pair(r), fails: 0, items: [], components: new Set() });
    const g = byCheck.get(k); g.items.push(r); if (r.verdict === 'fails') g.fails++; if (r.component) g.components.add(r.component);
  }
  const groups = [...byCheck.values()].sort((a, b) => (b.fails > 0) - (a.fails > 0) || b.components.size - a.components.size || b.items.length - a.items.length);
  const who = { code: 0, figma: 0, both: 0 };
  // Counted as the team's choice would send them: the one it made, or Figma, assumed until it makes one.
  const as = { ...truth, decided: true, assumed: !truth.decided };
  for (const r of between) who[plainAction(r.evidence, r.component ?? '', { truth: as, check: r.check }).who]++;
  const figmaCode = between.filter((r) => pair(r) === 'figma-code').length, docs = between.length - figmaCode;
  const read = ['figma', 'code', 'docs'].filter((s) => sources[s]);
  const unread = ['figma', 'code', 'docs'].filter((s) => !sources[s]);
  const NAME = { figma: 'Figma', code: 'the code', docs: 'the docs' };
  const lines = [`👀 First look at ${project || 'this project'}: ${between.length ? `${between.length} place${between.length === 1 ? '' : 's'} where the sources already disagree` : compared ? 'no disagreement found between the sources it compared' : `nothing was compared yet, ${notComparedWhy(sources)}`}.`];
  lines.push(`   Read: ${read.map((s) => NAME[s]).join(', ') || 'nothing'}${unread.length ? `. Not read: ${unread.map((s) => NAME[s]).join(', ')}${unread.includes('figma') ? ' (give its link with --figma-url=<link> to compare it too)' : ''}${unread.includes('docs') ? ' (give them with --documentation=<link or folder>)' : ''}` : ''}.`);
  if (codeAlone && !between.length) lines.push('', ...codeAloneLines(codeAlone).map((l) => `   ${l}`));
  if (between.length) {
    lines.push(`   Figma and the code: ${figmaCode} · the docs and the others: ${docs}.`);
    lines.push('', '   Fix first:');
    for (const g of groups.slice(0, 5)) lines.push(`   ${g.fails ? '❌' : '⚠️ '} ${g.check}: ${g.items.length}${g.components.size ? ` in ${g.components.size} component${g.components.size === 1 ? '' : 's'}` : ''}. ${String(g.items[0].evidence ?? '').replace(/\s+/g, ' ').trim().slice(0, 140)}`);
    if (groups.length > 5) lines.push(`   … and ${groups.length - 5} more kind${groups.length - 5 === 1 ? '' : 's'} of disagreement in the report.`);
    lines.push('', `   Who changes${truth.evidence ? ', from what the audit reads' : truth.decided ? '' : ', with Figma right by the engine\'s default'}: the code ${who.code} · Figma ${who.figma}${who.both ? ` · to decide ${who.both}` : ''}.`);
    const tl = truthLine(truth);
    if (tl) lines.push(`   ${tl}`);
    if (!truth.decided && clues) { lines.push(''); for (const l of clueLines(clues)) lines.push(`   ${l}`); }
  }
  if (notChecked.length) lines.push('', `   Not checked, so a disagreement there would not show: ${notChecked.map((n) => n.check).join(' · ')}.`);
  for (const n of next) lines.push('', `   ${n}`);
  if (unchanged) lines.push('', `   ${unchanged}`);
  const nothing = !between.length && !compared;
  const md = ['# First look', '', `${project}: ${nothing ? `nothing was compared yet, ${notComparedWhy(sources)}. What the code alone shows is below` : 'where Figma, the code and the docs already disagree'}. Nothing in the project was written; the engine ran on a copy of it.`, ''];
  if (!nothing) md.push(
    `Which one is right: ${truthSaid(truth)}${truth.why && !(truth.decided && !truth.evidence) ? ` (${truth.why})` : ''}.`, '');
  if (!truth.decided && clues && between.length) { const cl = clueLines(clues); md.push(`## ${cl[0].replace(/^🔎 /, '').replace(/:$/, '')}`, '', ...cl.slice(1).map((l) => l.trim()).map((l) => (l.startsWith('• ') ? `- ${l.slice(2)}` : /^(Not read|Not read yet):/.test(l) ? `_${l}_` : `**${l}**`)), ''); }
  for (const g of groups) {
    md.push(`## ${g.check} (${g.items.length})`, '');
    for (const r of g.items) { const a = plainAction(r.evidence, r.component ?? '', { truth: { ...truth, decided: true, assumed: !truth.decided }, check: r.check }); md.push(`- ${r.component ? `**${r.component}**: ` : ''}${String(r.evidence ?? '').replace(/\s+/g, ' ').trim()} — ${a.todo}`); }
    md.push('');
  }
  if (!groups.length && compared) md.push('No disagreement found between the sources it compared.', '');
  if (codeAlone && !between.length) {
    md.push('## What the code alone shows', '', codeAloneLines(codeAlone)[0], '');
    for (const f of codeAlone.findings) md.push(`- ${f.file ? `\`${f.file}${f.line ? `:${f.line}` : ''}\`: ` : ''}${f.desc}`);
    md.push('');
  }
  return { lines, markdown: md.join('\n') };
}

// The whole run. root: the project (the folder the person ran it in). Returns the exit code.
export async function firstLook({ root = process.cwd(), argv = process.argv, env = process.env, log = console.log,
  spawn = (args, opts) => spawnSync(process.execPath, args, opts) } = {}) {
  const project = resolve(root);
  const base = lookDir(project, env);
  if (!relative(project, base).startsWith('..')) { log(`❌ The look's folder (${base}) is inside the project: set DESIGN_SYSTEM_ENGINE_LOOK_DIR to a folder outside it.`); return 2; }
  const copy = join(base, 'project');
  const arg = (f) => { const a = argv.find((x) => x.startsWith(`${f}=`)); return a ? a.slice(f.length + 1) : null; };
  const before = fingerprint(project);
  const listFile = join(base, 'files.json');
  let last = []; try { last = JSON.parse(readFileSync(listFile, 'utf8')); } catch { /* first look */ }
  log(`👀 Looking at ${basename(project)} without changing it: the engine runs on a copy, outside the project (${copy}).`);
  copyProject(project, copy, last);
  mkdirSync(base, { recursive: true });
  writeFileSync(listFile, JSON.stringify([...before.keys()]));
  const audit = join(ENGINE, 'audit.mjs');
  const runEnv = { ...env, DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1', NO_COLOR: '1' };
  const logFile = join(base, 'look.log');
  let said = '';
  const run = (args) => { const r = spawn([audit, ...args], { cwd: copy, env: runEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }); said += `$ ${args.join(' ') || '(full audit)'}\n${r.stdout ?? ''}${r.stderr ?? ''}\n`; return r; };
  // No setup yet: set the copy up with no questions, from what the folder holds and what the person gave. Set up
  // again when the token CSS is given, an option moved or the project's stylesheets changed since the last look.
  const setupFile = join(base, 'setup.json');
  let lastSetup = null; try { lastSetup = JSON.parse(readFileSync(setupFile, 'utf8')); } catch { /* first look, or one from before it was kept */ }
  const cssNow = cssPrint(before);
  const plan = setupPlan({ given: Object.fromEntries(LOOK_OPTIONS.map((f) => [f, arg(f)])), last: lastSetup, copyHasConfig: existsSync(join(copy, 'ds-config.json')), projectHasConfig: existsSync(join(project, 'ds-config.json')), cssNow });
  if (plan.args) {
    log(plan.why === 'no setup yet' ? '   Setting the copy up from what the project holds (no questions)…' : `   Setting the copy up again, as ${plan.why} (no questions)…`);
    run(plan.args);
  }
  writeFileSync(setupFile, JSON.stringify({ options: plan.options, css: [...cssNow] }));
  log('   Comparing Figma, the code and the docs…');
  // Only what this run writes is read: the copy is kept, so an earlier look's results are still in it.
  for (const f of ['findings.json', 'a11y-static.json', 'a11y.json', 'a11y.run.json']) rmSync(join(copy, OUT_DIR, f), { force: true });
  run([]);
  writeFileSync(logFile, said);
  let cfg = {}; try { cfg = JSON.parse(readFileSync(join(copy, 'ds-config.json'), 'utf8')); } catch { /* setup could not run */ }
  const readJ = (p) => { try { return JSON.parse(readFileSync(join(copy, p), 'utf8')); } catch { return null; } };
  const found = readJ(join(OUT_DIR, 'findings.json'));
  const diffs = readJ(join(OUT_DIR, 'differences.json'));
  const snapVars = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
  const sources = {
    figma: existsSync(join(copy, snapVars)) || existsSync(join(copy, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')),
    code: true,
    docs: !!(cfg.docs?.surfaces?.length || cfg.intentLayer || cfg.documentation || cfg.guidelines?.sources?.length),
  };
  // Only what would let it read more (Figma, through the agent's Figma tool): the rest of the audit's next steps are
  // about changing the project, which a look never does.
  const next = [...new Set(said.split('\n').filter((l) => /^NEXT:/.test(l.trim()) && /Figma/.test(l) && /(capture|read|script)/i.test(l) && !/fails under/.test(l)).map((l) => l.trim()))].slice(0, 2)
    .map((l) => `${l} (in the copy: ${copy})`);
  const changed = changedFiles(before, fingerprint(project));
  const unchanged = changed.length
    ? `❌ ${changed.length} file${changed.length === 1 ? '' : 's'} in the project changed while it ran: ${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ' …' : ''}. Something else wrote there (an editor, a build), or this is a fault to report.`
    : `✅ Nothing in ${basename(project)} was written or changed: all ${before.size} files are as they were.`;
  let clues = null;
  // Which source is right: worked out by the audit that ran on the copy, and kept there (truth.mjs).
  const truth = truthOf(cfg, { root: copy });
  if (!truth.decided) try { clues = await gatherClues(copy, cfg, found?.findings ?? []); } catch { /* the clues are a convenience */ }
  const rep = lookReport(found?.findings ?? [], { project: basename(project), sources, truth, notChecked: found ? diffs?.notChecked ?? [] : [], next, unchanged, clues,
    compared: !!found, codeAlone: codeAloneOf(readJ(join(OUT_DIR, 'a11y-static.json')), readJ(join(OUT_DIR, 'a11y.json'))) });
  writeFileSync(join(base, 'first-look.md'), rep.markdown + '\n');
  for (const l of rep.lines) log(l);
  log('');
  log(`   The whole list, with what to do for each: ${join(base, 'first-look.md')} (the run's own output: ${logFile}).`);
  return changed.length ? 1 : 0;
}
