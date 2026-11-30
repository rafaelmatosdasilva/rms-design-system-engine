#!/usr/bin/env node
// test/skill-evals/prune.mjs - what each recipe of the guide is worth, measured by what taking it out costs.
//
//   node test/skill-evals/prune.mjs --against <record> [--model claude-haiku-5-5] [--runs 3] [--recipe <name>] [--jobs 2]
//
// Every guide task passing says the guide works; it says nothing about which of its parts does the work. A recipe can
// carry steps the agent would take anyway, and each one is read on every request routed to it. So each recipe is
// taken out in turn - on a throwaway copy of the engine at HEAD, the recipe cut to its title, nothing else touched -
// and the tasks the router sends to it are run again, then read beside the record of the whole guide on the same
// model. A recipe whose tasks fail without it is earning its place; one whose tasks pass the same without it, reading
// no more, adds nothing those tasks measure: a candidate to cut down, never cut on this alone, since a task measures
// one path through a recipe and a recipe serves more requests than the tasks name. Runs the engine fell over in count
// on neither side (reading.mjs, `passed`).
//
// The copy is a git worktree of HEAD, removed when its runs are done; its runs are written in it and read back from
// it, so nothing here mixes with the checkout's own results.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { passed, faults } from './reading.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = dirname(dirname(HERE));

// A recipe cut to its title: the router still finds it and hands it over, and nothing of its steps is in it.
export const cutRecipe = (text) => `${String(text).split('\n').find((l) => l.startsWith('# ')) ?? '# (recipe)'}\n`;

// Per recipe, its tasks with and without it. → [{ recipe, tasks, with: { pass, runs, input }, without: { pass, runs, input, fell }, verdict }]
// verdict: 'earns' (a task fails without it), 'adds nothing measured' (the same passes, no more read), 'costs reading'
// (the same passes, more read without it: the recipe saves the agent a search), or 'not measured'.
export function pruneVerdicts(byRecipe, recordRows) {
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const side = (rows) => { const ok = rows.filter((r) => !r.fell); return { pass: ok.filter(passed).length, runs: ok.length, input: mean(ok.map((r) => r.usage?.input ?? 0)), fell: faults(rows) }; };
  return Object.entries(byRecipe).map(([recipe, { tasks, rows }]) => {
    const w = side(recordRows.filter((r) => tasks.includes(r.task))), wo = side(rows);
    const rate = (s) => (s.runs ? s.pass / s.runs : null);
    const verdict = !wo.runs || !w.runs ? 'not measured' : rate(wo) < rate(w) ? 'earns' : wo.input > w.input * 1.1 ? 'costs reading' : 'adds nothing measured';
    return { recipe, tasks, with: w, without: wo, verdict };
  }).sort((a, b) => a.verdict.localeCompare(b.verdict) || a.recipe.localeCompare(b.recipe));
}

const k = (n) => `${Math.round(n / 1000)}k`;
export function pruneLines(verdicts) {
  const lines = ['| Recipe | Tasks | With it | Without it | Input with → without | Reading |', '|---|---|---|---|---|---|'];
  for (const v of verdicts) lines.push(`| \`${v.recipe}\` | ${v.tasks.map((t) => `\`${t}\``).join(', ')} | ${v.with.pass}/${v.with.runs} | ${v.without.pass}/${v.without.runs}${v.without.fell ? ` · ${v.without.fell} engine fault${v.without.fell === 1 ? '' : 's'}` : ''} | ${k(v.with.input)} → ${k(v.without.input)} | ${v.verdict} |`);
  return lines;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const opt = (name, d = null) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const MODEL = opt('model', 'claude-haiku-5-5'), RUNS = opt('runs', '3'), JOBS = opt('jobs', '2'), AGAINST = opt('against'), ONLY = opt('recipe');
  if (!AGAINST) { console.error('usage: node test/skill-evals/prune.mjs --against <record of the whole guide on the same model> [--model …] [--runs 3] [--recipe <name>]'); process.exit(2); }
  const recDir = existsSync(AGAINST) ? AGAINST : join(HERE, 'records', AGAINST);
  const recFile = join(recDir, `cookbook.${MODEL}.jsonl`);
  if (!existsSync(recFile)) { console.error(`no record of ${MODEL} at ${recFile}`); process.exit(2); }
  const recordRows = readFileSync(recFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  if (execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: ENGINE, encoding: 'utf8' }).trim()) { console.error('✗ commit first: each copy is taken from HEAD'); process.exit(2); }
  const { DEV } = await import('./tasks.mjs'), { HELDOUT } = await import('./heldout.mjs');
  const { recipesOf } = await import('./model-change.mjs');
  const routed = await recipesOf([...DEV, ...HELDOUT]);
  const byRecipe = {};
  for (const [task, recipe] of Object.entries(routed)) if (recipe && (!ONLY || recipe === ONLY) && recordRows.some((r) => r.task === task)) (byRecipe[recipe] ??= { tasks: [], rows: [] }).tasks.push(task);
  for (const [recipe, entry] of Object.entries(byRecipe)) {
    const file = join('cookbook', `${recipe}.md`);
    if (!existsSync(join(ENGINE, file))) { console.log(`  ⏭ ${recipe}: no ${file}`); continue; }
    const copy = join(mkdtempSync(join(tmpdir(), 'prune-')), 'engine');
    execFileSync('git', ['worktree', 'add', '--detach', '-q', copy, 'HEAD'], { cwd: ENGINE });
    try {
      writeFileSync(join(copy, file), cutRecipe(readFileSync(join(copy, file), 'utf8')));
      console.log(`\n${recipe}: without it, ${entry.tasks.join(', ')}`);
      for (const task of entry.tasks) {
        const r = spawnSync(process.execPath, [join(copy, 'test', 'skill-evals', 'run.mjs'), '--variant', 'cookbook', '--set', 'all', '--model', MODEL, '--runs', RUNS, '--jobs', JOBS, '--only', task, '--resume'], { cwd: copy, stdio: 'inherit' });
        if (r.status === 2 || r.status === 3) { console.log(`✗ stopped at ${recipe} (${task}): run.mjs exited ${r.status}`); process.exit(r.status); }
      }
      const res = join(copy, 'test', 'skill-evals', 'results', `cookbook.${MODEL}.jsonl`);
      entry.rows = existsSync(res) ? readFileSync(res, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    } finally {
      execFileSync('git', ['worktree', 'remove', '--force', copy], { cwd: ENGINE });
      rmSync(dirname(copy), { recursive: true, force: true });
    }
  }
  const verdicts = pruneVerdicts(byRecipe, recordRows);
  mkdirSync(join(HERE, 'results', 'prune'), { recursive: true });
  writeFileSync(join(HERE, 'results', 'prune', `${MODEL}.json`), JSON.stringify({ model: MODEL, against: AGAINST, at: new Date().toISOString(), verdicts, rows: Object.fromEntries(Object.entries(byRecipe).map(([r, e]) => [r, e.rows])) }, null, 1));
  console.log(`\n${pruneLines(verdicts).join('\n')}`);
}
