// Which test files each of CI's machines runs (tests.yml, windows.yml): `node test/shard.mjs 2 6` prints the second sixth's.
//
// node --test --test-shard deals the files out by position, every sixth file to the same machine, so one machine got
// the slowest files by chance and ran for half as long again as the others. Here each file goes to the machine with the
// least time so far, slowest first, by the seconds the file last took (shard-weights.json). A file not in that table
// counts as a typical one. A stale table only makes the shares less even: every file still runs, on exactly one
// machine (test/tests-workflow.test.mjs).
//
// The same module is the reporter that measures those seconds: every run of the suite on GitHub keeps each machine's as
// weights-<n>.json, and shard-weights.yml merges them back into the table (`node test/shard.mjs merge`, below). On one
// computer, the whole of it in one go:
//   node --test --test-reporter=./test/shard.mjs test/*.test.mjs > test/shard-weights.json
//
// And it runs a machine's files itself (`node test/shard.mjs run 2 6 --weights weights-2.json`), because `node --test`
// sorts the files it is given by name: the order a machine starts its files in is this module's only when this module
// starts them (run(), below).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = new URL('./', import.meta.url);

// Every test file, in the order the shell lists test/*.test.mjs.
export const testFiles = () => readdirSync(HERE).filter((f) => f.endsWith('.test.mjs')).sort();

// A system can keep a table of its own (Windows runs some files several times slower than Ubuntu, and others not at
// all, so Ubuntu's seconds split Windows' work 8, 12, 13 and 17 minutes): `name` is read when it is there, the shared
// table while it is not yet.
export const readWeights = (name = 'shard-weights.json') => {
  for (const n of [name, 'shard-weights.json']) {
    try { return JSON.parse(readFileSync(new URL(n, HERE), 'utf8')); } catch { /* the next */ }
  }
  return {};
};

// The files of quarter `index` (1-based) of `total`, each file in exactly one quarter.
export const START = 1;
export function shardOf(files, weights, index, total) {
  const known = files.map((f) => weights[f]).filter((s) => typeof s === 'number').sort((a, b) => a - b);
  const typical = known.length ? known[known.length >> 1] : 1;
  // Every file also costs its start (a process of its own, its imports), which the table's seconds leave out: 225
  // files read 0 s there, and with nothing to weigh them one machine was dealt all of them, 308 files to the others' 84.
  const secs = (f) => START + (typeof weights[f] === 'number' ? weights[f] : typical);
  // Slowest first, ties by name, so every machine works the same split out without talking to the others.
  const order = [...files].sort((a, b) => secs(b) - secs(a) || (a < b ? -1 : 1));
  const load = Array(total).fill(0), mine = [];
  for (const f of order) {
    let k = 0;
    for (let i = 1; i < total; i++) if (load[i] < load[k]) k = i;
    load[k] += secs(f);
    if (k === index - 1) mine.push(f);
  }
  // Longest first: three files run at a time on a four-core machine, so a long file started last is the whole tail. In
  // alphabetical order the six machines of 13 December 2026 took 14.5 to 20.1 minutes for 39 to 43 minutes of seconds
  // each; longest first, the same seconds pack into 13.5 to 14.8. runFiles() below starts them in this order.
  return mine.sort((a, b) => secs(b) - secs(a) || (a < b ? -1 : 1));
}

// A machine's files run in the order given, as many at a time as `node --test` runs (one core left free), the TAP to
// `out` and each file's seconds to `weights`. `node --test` itself cannot: it sorts the files it is given by name, so
// from 13 to 14 December 2026 the longest-first order above changed nothing, and the machine whose longest file came
// late in the alphabet (storybook-real-11, 8 minutes, started 11 minutes in) took 18 to 21 minutes in seven runs of
// main for 40 minutes of seconds, where three at a time need 13. Resolves to whether every test passed.
export async function runFiles(files, { weights = null, timeout = undefined, concurrency = Math.max(1, availableParallelism() - 1), out = process.stdout } = {}) {
  const { run } = await import('node:test');
  const { tap } = await import('node:test/reporters');
  const { finished } = await import('node:stream/promises');
  let passed = true;
  const per = {};
  const events = run({ files, concurrency, timeout });
  events.on('test:fail', (data) => { passed = false; credit(per, 'test:fail', data); });
  events.on('test:pass', (data) => credit(per, 'test:pass', data));
  const text = events.compose(tap);
  text.pipe(out, { end: false });
  await finished(text);
  if (weights) writeFileSync(weights, written(per));
  return passed;
}

// As a reporter: each file's seconds, the sum of its top-level tests, as the table above reads it. A top-level test is
// the file's where it is called: a test file whose tests are a shared module's calls describe itself, with the module's
// body (test/storybook-real.test.mjs), or its seconds would be the module's, which is no test file and is dropped.
const credit = (per, type, data) => {
  if ((type === 'test:pass' || type === 'test:fail') && data.nesting === 0 && data.file) {
    const f = basename(data.file);
    per[f] = (per[f] ?? 0) + data.details.duration_ms / 1000;
  }
};
const written = (per) => `${JSON.stringify(Object.fromEntries(Object.keys(per).sort().map((f) => [f, Math.round(per[f] * 10) / 10])), null, 2)}\n`;
export default async function* measure(source) {
  const per = {};
  for await (const e of source) credit(per, e.type, e.data);
  yield written(per);
}

// The table written anew from what a run measured (`node test/shard.mjs merge <table.json> <weights.json...>`): each
// file's seconds as that run's machines measured them, a file the run did not reach kept as it was, and a file gone
// dropped, so the table names only files that exist.
export function mergeWeights(table, parts, files = testFiles()) {
  const have = new Set(files), out = {};
  for (const [f, v] of Object.entries(table)) if (have.has(f) && typeof v === 'number') out[f] = v;
  for (const p of parts) for (const [f, v] of Object.entries(p)) if (have.has(f) && typeof v === 'number') out[f] = v;
  return Object.fromEntries(Object.keys(out).sort().map((f) => [f, out[f]]));
}

// Each machine's seconds when the files are split by `table` but take what `measured` says they take: the split a
// stale table gives, judged by the run that just measured. It is uneven once one machine carries more than DRIFT of
// the mean, which is when the table is worth refreshing; below that the machines finish within a minute or two of
// each other and a new table would only move files about.
export const DRIFT = 1.1;
export function shares(table, measured, total, files = testFiles()) {
  const secs = (f) => START + (typeof measured[f] === 'number' ? measured[f] : 0);
  return Array.from({ length: total }, (_, i) => shardOf(files, table, i + 1, total).reduce((s, f) => s + secs(f), 0));
}
export const uneven = (secs) => Math.max(...secs) > (secs.reduce((a, b) => a + b, 0) / secs.length) * DRIFT;

if (process.argv[1] && basename(process.argv[1]) === 'shard.mjs') {
  if (process.argv[2] === 'merge') {
    // merge <table.json> <weights.json...> [--total 6] [--if-uneven]: the table rewritten from the parts, and a line on
    // how the old table split the measured seconds. With --if-uneven it is rewritten only when that split had drifted.
    const args = process.argv.slice(3);
    const total = args.includes('--total') ? Number(args[args.indexOf('--total') + 1]) : 6;
    const onlyIfUneven = args.includes('--if-uneven');
    const [tablePath, ...partPaths] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--total');
    if (!tablePath || !partPaths.length) { console.error('Usage: node test/shard.mjs merge <table.json> <weights.json...> [--total 6] [--if-uneven]'); process.exit(2); }
    const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
    const table = read(tablePath), parts = partPaths.map(read);
    const measured = mergeWeights(table, parts);
    const before = shares(table, measured, total), mean = before.reduce((a, b) => a + b, 0) / total;
    const say = (secs) => secs.map((x) => Math.round(x / 60) + 'm').join(' ');
    const drifted = uneven(before);
    console.error(`${tablePath}: by what the run measured, the table as it is gives the ${total} machines ${say(before)} (mean ${Math.round(mean / 60)}m): ${drifted ? 'uneven, past ' + DRIFT + ' of the mean' : 'even enough'}`);
    if (onlyIfUneven && !drifted) { console.error('left as it is'); process.exit(0); }
    writeFileSync(tablePath, `${JSON.stringify(measured, null, 2)}\n`);
    console.error(`written: now ${say(shares(measured, measured, total))}`);
    process.exit(0);
  }
  // run <index> <total> [table.json] [--weights <file>] [--timeout <ms>]: that machine's files, run here in their order.
  const running = process.argv[2] === 'run', rest = process.argv.slice(running ? 3 : 2);
  const flag = (name) => { const i = rest.indexOf(name); return i < 0 ? null : rest.splice(i, 2)[1]; };
  const weightsOut = flag('--weights'), timeout = flag('--timeout'), atOnce = flag('--concurrency');
  const [index, total] = rest.slice(0, 2).map(Number);
  const table = rest[2];
  if (!(total >= 1 && index >= 1 && index <= total) || (table && !/^[\w.-]+\.json$/.test(table)) || (timeout && !(+timeout > 0)) || (atOnce && !(Number.isInteger(+atOnce) && +atOnce > 0))) {
    console.error('Usage: node test/shard.mjs [run] <index> <total> [table.json]   (e.g. 2 6 for the second of six; the table in test/, shard-weights.json when none is named; run starts them, with --weights <file> for their seconds, --timeout <ms> a test and --concurrency <n> files at a time)');
    process.exit(2);
  }
  if (running) {
    const here = fileURLToPath(HERE);
    const ok = await runFiles(shardOf(testFiles(), readWeights(table), index, total).map((f) => `${here}${f}`), { weights: weightsOut, timeout: timeout ? +timeout : undefined, ...(atOnce ? { concurrency: +atOnce } : {}) });
    process.exit(ok ? 0 : 1);
  }
  console.log(shardOf(testFiles(), readWeights(table), index, total).map((f) => `test/${f}`).join('\n'));
}
