#!/usr/bin/env node
// test/skill-evals/model-change.mjs - when the agent's model changes, the guidance that stopped working, by name.
//
//   node test/skill-evals/model-change.mjs <record before> <record after>
//
// A guide is written against the model that reads it. A new model can follow a recipe the old one needed spelled out
// and miss a step the old one took for granted, and a pass count for the whole set says neither: 80/82 against 82/82
// is two runs, and nothing in it names the recipe. So the same guide tasks are run on the new model and read beside
// the last record of the old one, task by task, and what moved is said by the guidance each task follows - the recipe
// the router hands it - with the checks it now fails and what following the guide cost each model before it did
// anything.
//
// A task stopped working when every run passed on the old model and one or more fails on the new one; it started
// working the other way round. A task that passed some runs on both is noise, counted, never listed. A run the
// engine fell over in is neither (reading.mjs, `passed`): it is counted apart, and while there is one the comparison
// is about the engine.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passed, faults } from './reading.mjs';
import { procedureSummary, procedureLines } from './procedure.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// The recipe a task's first request is routed to: the guidance that task follows. Asked of the router itself, so
// the name is the one a run is handed, not one written down beside the task.
export async function recipesOf(tasks) {
  const { route } = await import('../../lib/route.mjs');
  const out = {};
  for (const t of tasks) {
    try { out[t.id] = route((t.prompts ?? [t.prompt])[0] ?? '', { components: ['chip', 'button', 'toggle', 'card'] }).recipe ?? null; } catch { out[t.id] = null; }
  }
  return out;
}

const tally = (rows) => {
  const by = new Map();
  for (const r of rows) {
    const t = by.get(r.task) ?? { runs: 0, pass: 0, fell: 0, failed: {} };
    t.runs++;
    if (r.fell) t.fell++;
    else if (passed(r)) t.pass++;
    else for (const c of [...(r.checks ?? []), ...(r.rules ?? [])]) if (!c.ok) t.failed[c.name] = (t.failed[c.name] ?? 0) + 1;
    by.set(r.task, t);
  }
  return by;
};

// → { before, after, stopped: [{ task, recipe, from, to, failed }], started: [...], noise, faults: { before, after }, onlyBefore, onlyAfter }
export function modelChange(beforeRows = [], afterRows = [], recipes = {}) {
  const a = tally(beforeRows), b = tally(afterRows);
  const models = (rows) => [...new Set(rows.map((r) => r.model).filter(Boolean))].join(', ');
  const stopped = [], started = [];
  let noise = 0;
  for (const [task, now] of b) {
    const was = a.get(task);
    if (!was) continue;
    const wasRuns = was.runs - was.fell, nowRuns = now.runs - now.fell;
    if (!wasRuns || !nowRuns) continue;
    const item = { task, recipe: recipes[task] ?? null, from: `${was.pass}/${wasRuns}`, to: `${now.pass}/${nowRuns}` };
    if (was.pass === wasRuns && now.pass < nowRuns) stopped.push({ ...item, failed: Object.entries(now.failed).sort((x, y) => y[1] - x[1]) });
    else if (was.pass < wasRuns && now.pass === nowRuns) started.push(item);
    else if (was.pass / wasRuns !== now.pass / nowRuns) noise++;
  }
  return {
    before: models(beforeRows), after: models(afterRows), stopped, started, noise,
    faults: { before: faults(beforeRows), after: faults(afterRows) },
    onlyBefore: [...a.keys()].filter((t) => !b.has(t)), onlyAfter: [...b.keys()].filter((t) => !a.has(t)),
  };
}

// The guidance that stopped working, gathered by recipe: one recipe several tasks follow is one thing to fix.
export function byRecipe(list) {
  const out = new Map();
  for (const s of list) { const k = s.recipe ?? '(no recipe)'; out.set(k, [...(out.get(k) ?? []), s]); }
  return [...out];
}

export function modelChangeLines(c, { beforeRows = [], afterRows = [] } = {}) {
  const lines = [`When the agent's model changed: ${c.before || '?'} to ${c.after || '?'}`, ''];
  if (c.faults.before || c.faults.after) lines.push(`⚠️  ${c.faults.after || c.faults.before} run${(c.faults.after || c.faults.before) === 1 ? '' : 's'} reached an engine that fell over (${c.faults.before} before, ${c.faults.after} after): counted on neither side, and the engine is fixed before this is read as the guide.`, '');
  if (!c.stopped.length) lines.push('No guidance stopped working: every task that passed every run before still does.');
  else {
    lines.push(`Guidance that stopped working (${c.stopped.length} task${c.stopped.length === 1 ? '' : 's'}):`);
    for (const [recipe, tasks] of byRecipe(c.stopped)) {
      lines.push(`  ${recipe}`);
      for (const s of tasks) lines.push(`    ${s.task}: ${s.from} → ${s.to}${s.failed.length ? ` · fails ${s.failed.slice(0, 3).map(([n, k]) => `${n} (${k})`).join('; ')}` : ''}`);
    }
  }
  if (c.started.length) lines.push('', `Started working on the new model: ${c.started.map((s) => `${s.task} (${s.recipe ?? '-'}, ${s.from} → ${s.to})`).join(', ')}.`);
  if (c.noise) lines.push('', `${c.noise} task${c.noise === 1 ? '' : 's'} moved inside passing sometimes: noise, not a change.`);
  if (c.onlyBefore.length || c.onlyAfter.length) lines.push('', `Not compared (run on one side only): ${[...c.onlyBefore, ...c.onlyAfter].join(', ')}.`);
  const proc = procedureLines({ ...procedureSummary(beforeRows), ...procedureSummary(afterRows) });
  if (proc.length) lines.push('', 'What following the guide cost each model before it did anything:', ...proc.map((l) => `  ${l}`));
  return lines;
}

const rowsOf = (p) => (p.endsWith('.jsonl') ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : null);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from, to] = process.argv.slice(2);
  if (!from || !to) { console.error('usage: node test/skill-evals/model-change.mjs <record before> <record after>   (a records/ folder name, a folder, or a .jsonl)'); process.exit(2); }
  const { readFolder } = await import('./summarize.mjs');
  const load = (p) => {
    const path = existsSync(p) ? p : join(HERE, 'records', p);
    if (!existsSync(path)) { console.error(`no record at ${p}`); process.exit(2); }
    return rowsOf(path) ?? readFolder(path).filter((s) => s.set === 'guide' && s.variant === 'cookbook').flatMap((s) => s.rows);
  };
  const beforeRows = load(from), afterRows = load(to);
  const { DEV } = await import('./tasks.mjs'), { HELDOUT } = await import('./heldout.mjs');
  const c = modelChange(beforeRows, afterRows, await recipesOf([...DEV, ...HELDOUT]));
  console.log(modelChangeLines(c, { beforeRows, afterRows }).join('\n'));
  process.exit(c.stopped.length ? 1 : 0);
}
