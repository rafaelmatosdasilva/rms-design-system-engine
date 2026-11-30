#!/usr/bin/env node
// test/skill-evals/record.mjs - keep the runs of an evaluation in the repository, next to what RESULTS.md says of them.
//
//   node test/skill-evals/record.mjs <name> <results folder or file>… [--entry] [--title "…"] [--what "…"]
//
// With --entry it also writes what RESULTS.md says of the runs, so recording an evaluation is one step: the entry
// (the guide set and project measured, what changed since the entry before, from the commits and the guide files
// they touched, and per model the pass count, cost, input and rule violations against the runs recorded for the
// entry before) and the row in records/README.md. Every failed check is printed and the command exits 1, so a
// problem the runs show goes back to the engine before the change ships.
//
// Copies each result file into test/skill-evals/records/<name>/ (a build/ or prototype/ file keeps its folder), every
// row as it was scored, without what is not the run's own work or must stay out of the repository: private tasks
// (private-*), packages a run installed (node_modules, lockfiles, build output), and anything past 40 KB in one file.
// Transcripts are never copied (they stay in results/, gitignored). Rescore and summarize read the copies as they read
// results/.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { readingLine, leftOut, passed, faultNote } from './reading.mjs';
import { homedir } from 'node:os';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = dirname(dirname(HERE));   // the engine's own folder: test/skill-evals is two levels in
const SKIP = /(^|\/)(node_modules|\.cache|dist|build\/static|coverage)(\/|$)|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/;
const MAX = 40 * 1024;

// The last entry recorded for this agent: an entry for another agent (a Codex run, whose rows say agent: 'codex') is
// never the one a Claude run is compared with, nor the other way round, since their models and runners share nothing.
// rowsOf(name) → that record's rows. → the record's name, or null.
export function lastRecordFor(results, agent = 'claude', rowsOf = () => []) {
  for (const m of String(results).matchAll(/Records: `records\/([^`]+)`/g)) {
    const rows = rowsOf(m[1]);
    if (!rows.length) continue;
    if ((rows[0].agent ?? 'claude') === agent) return m[1];
  }
  return null;
}
export function recordRows(name, base = join(HERE, 'records')) {
  const dir = join(base, name);
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.jsonl')) out.push(...readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean)); } };
  walk(dir);
  return out;
}

export function pruneRow(row) {
  if (/^private/.test(row.task)) return null;
  const files = {};
  for (const [p, t] of Object.entries(row.files ?? {})) {
    if (SKIP.test(p)) continue;
    const text = String(t ?? '');
    files[p] = text.length > MAX ? `${text.slice(0, MAX)}${leftOut(text.length - MAX)}` : t;
  }
  // A path dropped here is one the record no longer holds, so the row stops vouching for it too: `readPaths` says
  // "what is not in `files` was not there", and a file taken out to keep the repository clean was there.
  const readPaths = row.readPaths ? { readPaths: row.readPaths.filter((p) => !SKIP.test(p)) } : {};
  return { ...row, changed: (row.changed ?? []).filter((p) => !SKIP.test(p)), files, ...readPaths };
}

function sources(p) {
  if (statSync(p).isFile()) return [{ path: p, sub: /\/(build|prototype)\/[^/]+$/.exec(p)?.[1] ?? '' }];
  const out = [];
  for (const f of readdirSync(p)) {
    const q = join(p, f);
    if (f.endsWith('.jsonl')) out.push({ path: q, sub: ['build', 'prototype'].includes(basename(p)) ? basename(p) : '' });
    else if (['build', 'prototype'].includes(f) && statSync(q).isDirectory()) for (const g of readdirSync(q)) if (g.endsWith('.jsonl')) out.push({ path: join(q, g), sub: f });
  }
  return out;
}

const MODEL_NAME = (m) => (/opus/.test(m) ? 'Opus' : /sonnet/.test(m) ? 'Sonnet' : /haiku/.test(m) ? 'Haiku' : m);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
// What a set of runs of one model says: tasks, runs, passes, cost and input a run, rule violations, failed checks.
export function runStats(rows = []) {
  const byTask = new Map();
  for (const r of rows) byTask.set(r.task, (byTask.get(r.task) ?? 0) + 1);
  const usual = Math.min(...byTask.values());
  return {
    tasks: byTask.size, runs: rows.length, pass: rows.filter(passed).length,
    more: [...byTask].filter(([, n]) => n > usual).map(([t, n]) => `\`${t}\` at ${n} runs`),
    cost: mean(rows.map((r) => r.usage?.cost ?? 0)), input: mean(rows.map((r) => r.usage?.input ?? 0)),
    // Turns too: input counts the whole conversation again on every turn, so a run that takes one more step reads more
    // without anything it reads having grown. Every task still passing says nothing about a task that now needs two
    // steps where it needed one; this does.
    turns: mean(rows.map((r) => r.usage?.turns ?? 0)),
    violations: rows.reduce((n, r) => n + (r.rules ?? []).filter((c) => !c.ok).length, 0),
    // Runs the harness stopped at its own ceiling (turns, budget). Counted apart: a run never allowed to finish says
    // nothing about the guide, and reading it as a failure is how a task came to read 69/70 on a branch that had not
    // touched it. A number here means the ceiling wants raising, not that the skill got worse.
    limits: rows.filter((r) => r.limit).length,
    limited: rows.filter((r) => r.limit).map((r) => `${r.task} #${r.run}: ${r.limit}`),
    // Runs that reached an engine which fell over. The same reasoning as the ceiling above, from the other side: the
    // agent did everything right, got a stack back, and was marked down for what the engine failed to say. A number
    // here means the measurement is about the engine, and reading it as the guide is how 66/70 was believed once.
    fell: rows.filter((r) => r.fell).length,
    fellOver: rows.filter((r) => r.fell).map((r) => `${r.task} #${r.run}: ${r.fell.said} (${r.fell.command})`),
    rows,
    // The agent's misses only: a run the engine fell over in is listed above, under fellOver, never here.
    failed: rows.filter((r) => !r.fell).flatMap((r) => [...(r.checks ?? []), ...(r.rules ?? [])].filter((c) => !c.ok).map((c) => `${r.task} #${r.run}: ${c.name}${c.detail ? ` (${c.detail})` : ''}`)),
    engine: [...new Set(rows.map((r) => r.engineHash))].join(', '), project: rows[0]?.project ?? '',
  };
}

// When what a run reads moved by a tenth or more while what it reads a turn held within a twentieth, the turns moved,
// not the sizes: the agent took more steps (or fewer), and nothing it reads grew. Names the tasks whose turns moved
// most. → the sentence, or '' when there is nothing of the kind to say.
export function moreSteps(b, s) {
  if (!b?.turns || !s?.turns || !b.input || !s.input) return '';
  const per = (x) => x.input / x.turns, k = (x) => `${Math.round(x / 1000)}k`;
  const inputMoved = Math.abs(s.input - b.input) / b.input >= 0.1;
  const perHeld = Math.abs(per(s) - per(b)) / per(b) < 0.05;
  if (!inputMoved || !perHeld) return '';
  const byTask = (rows) => { const m = new Map(); for (const r of rows ?? []) { const t = m.get(r.task) ?? []; t.push(r.usage?.turns ?? 0); m.set(r.task, t); } return m; };
  const mean = (x) => x.reduce((a, c) => a + c, 0) / x.length;
  const B = byTask(b.rows), S = byTask(s.rows);
  const moved = [...S].filter(([t]) => B.has(t)).map(([t, v]) => [t, mean(B.get(t)), mean(v)]).filter(([, x, y]) => Math.abs(y - x) >= 0.5)
    .sort((x, y) => Math.abs(y[2] - y[1]) - Math.abs(x[2] - x[1])).slice(0, 3).map(([t, x, y]) => `\`${t}\` ${x.toFixed(1)} to ${y.toFixed(1)}`);
  return `Input moved but input a turn held (${k(per(b))} to ${k(per(s))}): the turns moved, ${b.turns.toFixed(1)} to ${s.turns.toFixed(1)}, and nothing a run reads grew${moved.length ? ` - most in ${moved.join(', ')}` : ''}.`;
}

// A path on this computer, written from a name of its own: a record never carries a person's folder. The home
// folder is one root; the engine's own is the other, and it is not always under it - a worktree lives in a
// temporary folder whose path still spells the person's name, flattened into one segment that `homedir()` never
// matches. The engine is written out first, being the longer of the two where one holds the other.
export function scrubPaths(text, { engine = ENGINE, home = homedir() } = {}) {
  const roots = [[engine, '<engine>'], [home, '~']].filter(([r]) => r && r !== '/');
  let out = String(text);
  for (const [r, as] of roots) {
    out = out.split(r).join(as);
    // A path cut short still carries the name. What a run says about itself is kept to 80 characters (a stack
    // trace's first line, a command), and a root longer than that never appears whole, so the whole root never
    // matched and the folder's name went into a public record. Each shorter beginning of the root is written out
    // too, longest first, down to a length no ordinary sentence would hold by accident.
    for (let n = r.length - 1; n >= PART_ROOT; n--) {
      const part = r.slice(0, n);
      if (out.includes(part)) out = out.split(part).join(`${as}…`);
    }
  }
  return out;
}
// How much of a root has to be there before a cut-short path is written out. Long enough that no sentence holds
// one by chance: a folder this deep is already past "/Users/<name>".
export const PART_ROOT = 24;

// Every guide file an entry measured, as "<file> <hash>" (its Guide files measured line).
export function measuredFiles(results) {
  return new Set([...String(results).matchAll(/^Guide files measured: (.+)$/gm)].flatMap((m) => [...m[1].matchAll(/`([^`]+) ([0-9a-f]{8})`/g)].map((x) => `${x[1]} ${x[2]}`)));
}

// The RESULTS.md entry for one recorded evaluation. `now` and `before` are { model: runStats } (before may be empty).
export function resultsEntry({ title, what, guideFiles = [], prevEngine = '', guideSet, fileHashes = null, now, before = {}, name, cli = '', date = new Date().toISOString().slice(0, 7) }) {
  const k = (x) => `${Math.round(x / 1000)}k`, usd = (x) => `${x.toFixed(3)}`, t = (x) => (x ? x.toFixed(1) : '-');   // turns: an entry recorded before turns were kept has none
  const out = [`## ${date}: ${title} (continuous evaluation)`, ''];
  out.push(`What changed since the entry below${prevEngine ? ` (engine ${prevEngine})` : ''}: ${what}${/[.!?]$/.test(what) ? '' : '.'}${guideFiles.length ? ` The guide changed in ${guideFiles.map((f) => `\`${f}\``).join(', ')}.` : ''}`, '');
  const project = Object.values(now)[0]?.project ?? '';
  // A run of some recipes' tasks measured those recipes, never the whole set: it names no set, only its files.
  out.push(`${guideSet ? `Guide set measured: \`${guideSet}\`` : `Guide set measured: only ${Object.keys(fileHashes ?? {}).map((f) => `\`${f}\``).join(', ')}`} · Project measured: \`${project}\``, '');
  // Each file's own hash too: a later set whose every file one entry or another measured is measured (two branches
  // that changed different guide files, merged, need no evaluation of their crossing).
  if (fileHashes) out.push(`Guide files measured: ${Object.entries(fileHashes).map(([f, h]) => `\`${f} ${h}\``).join(' ')}`, '');
  // "The agent", not "its command line": with an API key the runs go through the Agent SDK and there is no command
  // line to have changed, which is the same mistake as recording the CLI's version for a run that never spawned it.
  if (cli) out.push(`**The agent changed.** ${cli.charAt(0).toUpperCase()}${cli.slice(1)}`, '');
  const reading = [];
  for (const [model, s] of Object.entries(now)) {
    const b = before[model];
    out.push(`| ${MODEL_NAME(model)}, engine ${s.engine} | Entry below | This version |`, '|---|---|---|');
    out.push(`| The ${s.tasks} guide tasks${s.more.length ? ` (${s.more.join(', ')})` : ''} | ${b ? `${b.pass}/${b.runs}${faultNote(b.fell)}` : '-'} | ${s.pass}/${s.runs}${faultNote(s.fell)} |`);
    out.push(`| Mean cost a run | ${b ? usd(b.cost) : '-'} | ${usd(s.cost)} |`);
    out.push(`| Input a run | ${b ? k(b.input) : '-'} | ${k(s.input)} |`);
    if (s.turns) out.push(`| Turns a run | ${t(b?.turns)} | ${t(s.turns)} |`);
    out.push(`| Rule violations | ${b ? b.violations : '-'} | ${s.violations} |`);
    if (s.limits || b?.limits) out.push(`| Runs stopped at a limit | ${b ? b.limits ?? 0 : '-'} | ${s.limits} |`);
    if (s.fell || b?.fell) out.push(`| Runs that reached an engine that fell over | ${b ? b.fell ?? 0 : '-'} | ${s.fell} |`);
    out.push('');
    const lower = b && s.pass / s.runs < b.pass / b.runs;
    reading.push(s.pass === s.runs && !s.violations
      ? `${MODEL_NAME(model)}: every task passes and no rule is broken${b ? `; runs read ${k(s.input)} a run against ${k(b.input)}${s.turns && b.turns ? `, in ${t(s.turns)} turns against ${t(b.turns)}` : ''}` : ''}.`
      : s.runs - s.pass - (s.fell ?? 0) === 0 && !s.violations
      ? `${MODEL_NAME(model)}: no run failed the agent, and ${s.fell} of ${s.runs} are not passes: the engine fell over in them.`
      : `${MODEL_NAME(model)}: ${s.runs - s.pass - (s.fell ?? 0)} of ${s.runs} runs failed${s.fell ? ` (and ${s.fell} more the engine fell over in)` : ''}${lower ? ', fewer passes than the entry below' : ''}${s.violations ? `, ${s.violations} rule violation${s.violations === 1 ? '' : 's'}` : ''}${s.limits ? `, and ${s.limits} of them never finished: ${s.limited.slice(0, 3).join('; ')} — read those as the ceiling, not the guide` : ''}. Failed: ${s.failed.slice(0, 6).join('; ')}.`);
    // What actually changed, task by task: a count that moved by one is a task that passes sometimes, not a
    // difference. Said after the failures, because it is what a person should act on.
    if (b?.rows?.length && s.rows?.length) reading.push(readingLine(b.rows, s.rows));
    // Input that moved while input a turn held is turns, never something grown: said so, with the tasks that took the
    // most steps more, so nobody goes looking in the guide or the engine for a size that did not change.
    const steps = moreSteps(b, s);
    if (steps) reading.push(steps);
    // And loudest of all, because it says the measurement is not about the guide at all.
    if (s.fell) reading.push(`${s.fell} run${s.fell === 1 ? '' : 's'} reached an engine that fell over (${s.fellOver.slice(0, 3).join('; ')}): this measures the engine, not the guide. Fix it and measure again.`);
  }
  out.push(`**Reading.** ${reading.join(' ')} Records: \`records/${name}\`.`, '');
  return out.join('\n');
}

// git's own stderr stays out of the console: a range this clone cannot resolve printed `fatal: bad revision` in
// the middle of a recording that then carried on, which reads as the recording having failed when it had not.
const sh = (args, cwd) => { try { return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return ''; } };
// A commit this clone actually has. Without this a range silently resolved to nothing and the entry lost the
// commits and the guide files it should have named, saying less and saying it quietly.
const known = (cwd, h) => !!h && sh(['rev-parse', '--verify', '-q', `${h}^{commit}`], cwd) !== '';
const GUIDE_PATHS = ['rms-design-system-engine.md', 'cookbook', 'reference'];

if (process.argv[1] && process.argv[1].endsWith('record.mjs')) {
  const argv = process.argv.slice(2);
  const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
  const ENTRY = argv.includes('--entry');
  const [name, ...from] = argv.filter((a, i) => !a.startsWith('--') && !['--title', '--what', '--files'].includes(argv[i - 1]));
  if (!name || !from.length || !from.every(existsSync)) { console.log('Usage: node test/skill-evals/record.mjs <name> <results folder or file>…'); process.exit(2); }
  for (const src of from.flatMap(sources)) {
    const rows = readFileSync(src.path, 'utf8').split('\n').filter(Boolean).map((l) => pruneRow(JSON.parse(l))).filter(Boolean);
    const dir = join(HERE, 'records', name, src.sub);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, basename(src.path)), rows.map((r) => scrubPaths(JSON.stringify(r))).join('\n') + '\n');
    console.log(`${join('records', name, src.sub, basename(src.path))}: ${rows.length} rows`);
  }
  if (ENTRY) {
    const { readFolder } = await import('./summarize.mjs');
    const { guideSetHash, guideFileHashes } = await import('../../lib/skill-files.mjs');
    // --files a,b: the run measured those recipes' tasks only (continuous.mjs --changed). The entry names those files
    // alone, and the entry before is read for the same tasks, so the two columns count the same thing.
    const only = opt('files') ? opt('files').split(',') : null;
    const sidesOf = (dir, keep = null) => Object.fromEntries(readFolder(dir).filter((x) => x.set === 'guide').map((x) => [x.model, runStats(keep ? x.rows.filter((r) => keep.has(r.task)) : x.rows)]).filter(([, s]) => s.runs));
    const now = sidesOf(join(HERE, 'records', name));
    const tasksNow = only ? new Set(readFolder(join(HERE, 'records', name)).flatMap((x) => x.rows.map((r) => r.task))) : null;
    const engines = [...new Set(Object.values(now).flatMap((x) => x.engine.split(', ')))];
    if (engines.length !== 1 || /dirty/.test(engines[0])) { console.log(`✗ the runs come from ${engines.join(', ')}: one committed engine only`); process.exit(2); }
    // The guide measured must be the guide here: no guide file changed between the measured engine and this checkout.
    const moved = sh(['diff', '--name-only', engines[0], 'HEAD', '--', ...GUIDE_PATHS], ENGINE);
    if (moved) { console.log(`✗ the guide changed after the measured engine ${engines[0]}: ${moved.split('\n').join(', ')}; measure again`); process.exit(2); }
    const results = readFileSync(join(HERE, 'RESULTS.md'), 'utf8');
    const agentNow = recordRows(name)[0]?.agent ?? 'claude';
    const prevName = lastRecordFor(results, agentNow, (n) => recordRows(n));
    const before = prevName && existsSync(join(HERE, 'records', prevName)) ? sidesOf(join(HERE, 'records', prevName), tasksNow) : {};
    const prevEngine = [...new Set(Object.values(before).map((x) => x.engine))][0] ?? '';
    // The entry before may name a commit that is not here (a squashed or rebased branch, a fresh clone). Say so and
    // read from the measured commit's own parent, rather than letting an invalid range answer nothing.
    const reach = known(ENGINE, prevEngine) ? prevEngine : '';
    if (prevEngine && !reach) console.log(`⚠ the entry before was measured on engine ${prevEngine}, which this clone does not have: what changed is read from ${engines[0]}'s own parent instead, so it may name less than it should. Pass --what to say it.`);
    const range = reach ? `${reach}..${engines[0]}` : `${engines[0]}~1..${engines[0]}`;
    // What changed: the commits in between, without the ones that only recorded an evaluation (RESULTS.md, records/).
    const recordOnly = (h) => sh(['show', '--name-only', '--format=', h], ENGINE).split('\n').filter(Boolean).every((f) => /^test\/skill-evals\/(RESULTS\.md|records\/)/.test(f));
    const subjects = sh(['log', '--no-merges', '--format=%h %s', range], ENGINE).split('\n').filter(Boolean).reverse()
      .filter((l) => !recordOnly(l.split(' ')[0])).map((l) => l.slice(l.indexOf(' ') + 1));
    const guideFiles = sh(['diff', '--name-only', ...range.split('..'), '--', ...GUIDE_PATHS], ENGINE).split('\n').filter(Boolean);
    const title = opt('title') ?? sh(['log', '-1', '--format=%s', engines[0]], ENGINE);
    const what = opt('what') ?? subjects.join('; ');
    // The agent's bundled skills against the entry before's: a new command line is said in the entry, apart from the guide.
    const { cliChange, cliLine } = await import('./lib.mjs');
    const rowsOf = (dir) => (dir && existsSync(dir) ? readFolder(dir).filter((x) => x.set === 'guide').flatMap((x) => x.rows) : []);
    const cli = cliLine(cliChange(rowsOf(join(HERE, 'records', name)), rowsOf(prevName && join(HERE, 'records', prevName))));
    const entry = resultsEntry({ title, what, guideFiles, prevEngine, guideSet: only ? null : guideSetHash(ENGINE), fileHashes: only ? Object.fromEntries(Object.entries(guideFileHashes(ENGINE)).filter(([f]) => only.includes(f))) : guideFileHashes(ENGINE), now, before, name, cli });
    const at = results.indexOf('\n## ');
    writeFileSync(join(HERE, 'RESULTS.md'), at < 0 ? `${results.trimEnd()}\n\n${entry}` : `${results.slice(0, at + 1)}${entry}\n${results.slice(at + 1)}`);
    const readmePath = join(HERE, 'records', 'README.md');
    const readme = readFileSync(readmePath, 'utf8');
    if (!readme.includes(`\`${name}\``)) {
      const row = `| \`${name}\` | The ${Object.entries(now).map(([m, x]) => `${x.tasks} guide tasks on ${MODEL_NAME(m)}`).join(', ')} (engine ${engines[0]}) | "${title}" |`;
      const tail = readme.indexOf('\nSummarize a folder');
      writeFileSync(readmePath, tail < 0 ? `${readme.trimEnd()}\n${row}\n` : `${readme.slice(0, tail).trimEnd()}\n${row}\n${readme.slice(tail)}`);
    }
    console.log(`RESULTS.md: entry "${title}", guide set ${guideSetHash(ENGINE)}`);
    const failed = Object.entries(now).flatMap(([m, x]) => x.failed.map((f) => `${MODEL_NAME(m)} ${f}`));
    if (failed.length) { console.log(`✗ ${failed.length} failed check(s), for the engine to fix before this ships:`); for (const f of failed) console.log(`  ${f}`); process.exit(1); }
  }
}
