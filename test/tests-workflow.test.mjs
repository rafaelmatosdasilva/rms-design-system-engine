// tests.yml - the suite runs once for a change, and the badge says what that run counted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { shardOf, testFiles, readWeights, mergeWeights, shares, uneven, DRIFT } from './shard.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SHARD = fileURLToPath(new URL('./shard.mjs', import.meta.url));

const wf = readFileSync(new URL('../.github/workflows/tests.yml', import.meta.url), 'utf8');

// Twenty jobs run at a time for the whole account, and a pull request starts about twenty-two. After every merge main
// ran the whole suite on both systems, a third of all machine time (13 to 15 December 2026), also for a merge another
// followed within minutes. Main's runs are one group: the one running is never cancelled, so main always gets a
// result, and of the merges that arrive meanwhile only the newest waits.
test('of the merges that arrive while main is being tested, only the newest runs next', () => {
  for (const f of ['tests.yml', 'windows.yml']) {
    const y = readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8');
    assert.match(y, /\n {2}group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.event_name == 'pull_request' && github\.event\.pull_request\.number \|\| github\.event_name == 'push' && github\.ref_name \|\| github\.sha \}\}\n/, `${f}: a pull request by its number, main's merges together, a run by hand on its own`);
    assert.match(y, /\n {2}push:\n {4}branches: \[main\]\n/, `${f}: the only pushes that start it are main's`);
  }
});

test('a change runs the suite once, and main runs it for itself', () => {
  // `push:` on every branch beside `pull_request:` ran the whole suite twice for the same commit, and the merge
  // waited for both: two runs of about fifteen minutes each. Every other workflow here already limits its push.
  assert.match(wf, /on:\n {2}push:\n {4}branches: \[main\]\n {2}pull_request:/);
  assert.doesNotMatch(wf, /on:\n {2}push:\n {2}pull_request:/, 'a pull request is not a reason to run it twice');
});

test('the badge is written from main only, after the suite, and says what the run counted', () => {
  assert.match(wf, /count=\$\(grep -m1 '\^# tests ' test\.log \| awk '\{print \$3\}'\)/, 'the number comes from the run, not from a person');
  assert.match(wf, /needs: test/);
  assert.match(wf, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/, 'no branch and no pull request writes the badge');
  assert.match(wf, /if: always\(\)/, 'a failed run still reports what it managed to count');
  // The badge job writes; the job that runs the tests does not.
  const badge = wf.slice(wf.indexOf('  badge:'));
  assert.match(badge, /permissions:\n {6}contents: write/);
  assert.equal(wf.slice(0, wf.indexOf('  badge:')).includes('contents: write'), false, 'the test job stays read-only');
});

// The badge is this repository's own SVG now, drawn by lib/badge-svg.mjs and written by lib/badges.mjs, because
// GitHub proxies every README image it serves and that proxy was breaking the two live badges. What the badge says
// and what colour it says it in is held to in test/badge-svg.test.mjs; what this workflow owes is the count, the
// outcome, and a checkout to draw from.
test('the run that counts the tests is the run that draws its badge', () => {
  const badge = wf.slice(wf.indexOf('  badge:'));
  assert.match(badge, /node lib\/badges\.mjs tests "\$pretty"/, 'a passing run shows what it counted');
  assert.match(badge, /node lib\/badges\.mjs tests --failing/, 'a failing run never shows a count as failures');
  assert.match(badge, /uses: actions\/checkout@[0-9a-f]{40} #/, 'drawing the badge needs the repository, pinned by digest');
  assert.match(badge, /uses: actions\/setup-node@[0-9a-f]{40} #/);
  assert.doesNotMatch(badge, /img\.shields\.io/, 'nothing outside draws it any more');
});

// The suite runs in sixths on six machines at once, as on Windows, and `test` (the check main's ruleset requires) is
// their sum: it passes only when every sixth passed, so a sixth that failed, or never ran, can never pass a change
// quietly. Four machines ran 25 minutes each on 12 December 2026, against a table measured on another computer.
test('the suite runs in six sixths that cover every file, and the required check passes only if all six did', () => {
  const shards = wf.match(/shard: \[([\d, ]+)\]/)?.[1].split(',').map(Number);
  assert.deepEqual(shards, [1, 2, 3, 4, 5, 6], 'one machine per sixth');
  const runs = wf.match(/node test\/shard\.mjs run \$\{\{ matrix\.shard \}\} (\d+) /);
  assert.ok(runs, 'each sixth runs its share of the test files');
  const total = Number(runs[1]);
  assert.equal(total, shards.length, 'as many sixths as machines, so no file is left out');
  // Every file runs on exactly one machine, with the table as it is, with no table, and with one that names a file
  // that is gone and misses a new one.
  for (const weights of [readWeights(), {}, { 'gone.test.mjs': 500, [testFiles()[0]]: 1 }]) {
    const all = shards.flatMap((i) => shardOf(testFiles(), weights, i, total));
    assert.deepEqual([...all].sort(), testFiles(), 'each file in exactly one sixth');
  }
  assert.match(wf, /fail-fast: false/, 'a failing sixth does not hide the others\' failures');
  const sum = wf.slice(wf.indexOf('\n  test:'), wf.indexOf('\n  badge:'));
  assert.match(sum, /needs: \[suite, playwright\]\n {4}if: always\(\)/, 'the check runs even when a sixth failed, and says so');
  assert.match(sum, /RESULT: \$\{\{ needs\.suite\.result \}\}/);
  assert.match(sum, /PLAYWRIGHT: \$\{\{ needs\.playwright\.result \}\}/);
  assert.match(sum, /\[ "\$RESULT" = success \] && \[ "\$PLAYWRIGHT" = success \]\n/, 'it fails unless every sixth and every Playwright run passed');
  assert.match(sum, /awk '\{s\+=\$1\} END\{print s\+0\}'/, 'the badge counts every sixth\'s tests');
  // A rerun of only the failed jobs a day later finds no count kept: that is a count of nothing, not a failure (#879).
  assert.match(sum, /count=\$\(\{ cat count-\*\.txt 2>\/dev\/null \|\| true; \} \|/, 'no count file never fails the step');
  assert.match(wf, /count-\$\{\{ matrix\.shard \}\}\.txt/);
  // Each machine measures its files' seconds too, kept beside the count for shard-weights.yml to read back.
  assert.match(wf, /node test\/shard\.mjs run \$\{\{ matrix\.shard \}\} 6 --weights weights-\$\{\{ matrix\.shard \}\}\.json --concurrency 4 2>&1 \| tee test\.log/, 'the TAP the steps read, and each file\'s seconds on this machine');
  assert.doesNotMatch(wf, /node --test [^\n]*\$\(node test\/shard\.mjs/, 'never node --test over the split: it sorts the files by name');
  assert.match(wf, /weights-\$\{\{ matrix\.shard \}\}\.json\n {10}retention-days: 7/, 'kept, to refresh the table from');
});

// The split is even by the time each file last took, so no machine waits on the others for long. Node's own split
// (every sixth file) gave one machine half as much again as the rest.
// The runner starts a machine's files in the order given, three at a time on four cores: a long file started last is
// the whole tail (14.5 to 20.1 minutes for 39 to 43 minutes of seconds each, 13 December 2026).
test("a machine's files come longest first, so the last to finish is a short one", () => {
  const w = readWeights();
  for (const i of [1, 2, 3, 4, 5, 6]) {
    // A file the table has not measured weighs the typical file (shardOf), so only measured neighbours are compared.
    const files = shardOf(testFiles(), w, i, 6).filter((f) => typeof w[f] === 'number'), secs = files.map((f) => w[f]);
    assert.ok(files.length > 10, `machine ${i}`);
    for (let k = 1; k < secs.length; k++) assert.ok(secs[k] <= secs[k - 1], `machine ${i}: ${files[k - 1]} (${secs[k - 1]} s) before ${files[k]} (${secs[k]} s)`);
  }
});

// node --test sorts the files it is given by name, so for a day the order above changed nothing (14 December 2026): the
// script starts them itself. Three files that each write their name as they load, given out of alphabetical order.
test('the files are started in the order given, their TAP and their seconds kept, a failure said', () => {
  const dir = tempDir('shard-run-'), log = join(dir, 'order.txt'), weights = join(dir, 'weights.json');
  const file = (n, body) => { const p = join(dir, `${n}.test.mjs`); writeFileSync(p, `import { test } from 'node:test'; import { appendFileSync } from 'node:fs'; appendFileSync(${JSON.stringify(log)}, '${n} '); test('${n}', () => { ${body} });\n`); return p; };
  // In a process of its own, started from a file: a test runner started inside a test runs nothing (Node's guard
  // against a suite running itself), and one started with -e hands that script to every file's process in its place.
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const starter = join(dir, 'start.mjs');
  writeFileSync(starter, `import { runFiles } from ${JSON.stringify(pathToFileURL(SHARD).href)}; const [files, opts] = JSON.parse(process.argv[2]); process.exit(await runFiles(files, opts) ? 0 : 1);\n`);
  const go = (files, opts) => spawnSync(process.execPath, [starter, JSON.stringify([files, opts])], { encoding: 'utf8', env });
  const r = go([file('c', ''), file('a', ''), file('b', '')], { weights, concurrency: 1 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(log, 'utf8'), 'c a b ', 'as given, never by name');
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(weights, 'utf8'))), ['a.test.mjs', 'b.test.mjs', 'c.test.mjs']);
  assert.match(r.stdout, /^ok 1 - c\n[\s\S]*^ok 3 - b\n[\s\S]*^# pass 3$/m, 'the TAP the workflow reads');
  const bad = go([file('d', 'throw new Error("no")')], { concurrency: 1 });
  assert.equal(bad.status, 1, 'a failing test fails the run');
  assert.match(bad.stdout, /^not ok 1 - d$/m);
});

test('each sixth gets about a sixth of the time, and the table names the files that exist', () => {
  const w = readWeights(), files = testFiles(), total = files.reduce((s, f) => s + (w[f] ?? 0), 0);
  const unknown = files.filter((f) => !(f in w));
  assert.ok(unknown.length <= files.length / 10, `refresh test/shard-weights.json (test/shard.mjs says how): ${unknown.length} files are not in it`);
  for (const i of [1, 2, 3, 4, 5, 6]) {
    const secs = shardOf(files, w, i, 6).reduce((s, f) => s + (w[f] ?? 0), 0);
    assert.ok(secs <= total / 6 * 1.1, `sixth ${i}: ${Math.round(secs)}s of ${Math.round(total)}s`);
  }
});

// What a run measured goes back into the table without a person: the new seconds, files the run never reached as they
// were, files gone dropped. And a table is refreshed only once the split it gives has drifted, judged by those seconds.
test('a table is rewritten from what a run measured, and only when its split had drifted', () => {
  const files = ['a.test.mjs', 'b.test.mjs', 'c.test.mjs', 'd.test.mjs'];
  const merged = mergeWeights({ 'a.test.mjs': 10, 'b.test.mjs': 20, 'gone.test.mjs': 99 }, [{ 'a.test.mjs': 12 }, { 'c.test.mjs': 5, 'not-a-file.test.mjs': 1 }], files);
  assert.deepEqual(merged, { 'a.test.mjs': 12, 'b.test.mjs': 20, 'c.test.mjs': 5 }, 'new seconds win, unmeasured kept, gone and unknown dropped');
  // Two machines, a table that reads two files as equal, a run that found one of them four times the other.
  const two = ['a.test.mjs', 'b.test.mjs'];
  const even = shares({ 'a.test.mjs': 10, 'b.test.mjs': 10 }, { 'a.test.mjs': 10, 'b.test.mjs': 10 }, 2, two);
  assert.equal(uneven(even), false, 'equal shares are even');
  const drifted = shares({ 'a.test.mjs': 10, 'b.test.mjs': 10 }, { 'a.test.mjs': 40, 'b.test.mjs': 10 }, 2, two);
  assert.equal(uneven(drifted), true, `one machine past ${DRIFT} of the mean: ${drifted.join(', ')}`);
  assert.equal(uneven(shares(readWeights(), readWeights(), 6)), false, 'the committed table, by its own seconds, is even');
});

// Once a week the latest green run of main on each system is read back into its table, and a pull request carries
// the change only when a table had drifted, with its checks started and auto-merge on (a workflow's pull request
// starts none of its own).
test('shard-weights.yml refreshes both tables from main\'s own runs, and opens a pull request only when one moved', () => {
  const sw = readFileSync(new URL('../.github/workflows/shard-weights.yml', import.meta.url), 'utf8');
  assert.match(sw, /on:\n {2}schedule:\n {4}- cron: '[^']+ \* \* 1'\n {2}workflow_dispatch:/, 'weekly, and by hand');
  assert.match(sw, /for wf in tests windows; do/, 'both systems');
  assert.match(sw, /--workflow "\$wf\.yml" --branch main --status success --limit 1/, 'the latest green run of main on each');
  assert.match(sw, /gh run download "\$id" --repo "\$GITHUB_REPOSITORY" --dir "\$RUNNER_TEMP\/\$wf" --pattern '\*count-\*'/, 'the artifacts that hold each machine\'s seconds');
  assert.match(sw, /node test\/shard\.mjs merge test\/shard-weights\.json "\$RUNNER_TEMP"\/tests\/\*\/weights-\*\.json --if-uneven/, 'Ubuntu\'s table, only when drifted');
  assert.match(sw, /node test\/shard\.mjs merge test\/shard-weights-windows\.json "\$RUNNER_TEMP"\/windows\/\*\/weights-\*\.json --if-uneven/, 'Windows\' table, only when drifted');
  assert.match(sw, /if git diff --quiet; then echo "[^"]+"; exit 0; fi/, 'nothing opens when no table moved');
  assert.match(sw, /gh pr create --repo "\$GITHUB_REPOSITORY" --head "\$branch" --base main \\\n\s+--title "[^"$]+" --body-file/, 'a literal title, the body from a file');
  assert.match(sw, /gh pr merge --repo "\$GITHUB_REPOSITORY" --auto --squash "\$branch"/, 'measurement merges itself once green');
  // The owner's token's push starts the checks itself and may not dispatch a workflow (403 on 13 December 2026); only the
  // default token's push starts nothing, and only then are they started here.
  assert.match(sw, /if \[ "\$OWN_TOKEN" != true \]; then\n\s+for w in tests\.yml windows\.yml privacy\.yml codeql\.yml; do gh workflow run "\$w"/, 'a workflow\'s pull request starts its own checks only when its push could not');
  assert.match(sw, /GH_TOKEN: \$\{\{ secrets\.UPDATE_BEHIND_TOKEN \|\| github\.token \}\}/, 'the owner\'s token when there is one, so the checks need no approval');
});

// Windows runs the suite on six machines, split by its own seconds: in four, by Ubuntu's, a machine ran up to 17
// minutes with dozens of files at once, and tests that pass every time alone failed now and then there.
test('Windows runs in six that cover every file, split by its own table, and measures it on every run', () => {
  const win = readFileSync(new URL('../.github/workflows/windows.yml', import.meta.url), 'utf8');
  const shards = win.match(/shard: \[([\d, ]+)\]/)?.[1].split(',').map(Number);
  assert.deepEqual(shards, [1, 2, 3, 4, 5, 6]);
  const run = /node test\/shard\.mjs run \$\{\{ matrix\.shard \}\} (\d+) ([\w.-]+\.json) /.exec(win);
  assert.ok(run, 'each machine runs its sixth, by the table it names');
  assert.equal(Number(run[1]), shards.length, 'as many sixths as machines, so no file is left out');
  const all = shards.flatMap((i) => shardOf(testFiles(), readWeights(run[2]), i, shards.length));
  assert.deepEqual([...all].sort(), testFiles(), 'each file on exactly one machine');
  assert.match(win, /node test\/shard\.mjs run \$\{\{ matrix\.shard \}\} 6 shard-weights-windows\.json --weights weights-\$\{\{ matrix\.shard \}\}\.json --timeout 1500000 2>&1 \| tee test\.log/, 'the TAP the steps read, and each file\'s seconds on Windows');
  // Four files at a time made Windows' slowest machine slower twice (20.1 and 19.7 minutes for 15.9, 14 December 2026).
  assert.doesNotMatch(win, /shard\.mjs run [^\n]*--concurrency/, 'three at a time on Windows, as node --test runs them');
  assert.match(win, /weights-\$\{\{ matrix\.shard \}\}\.json\n {10}retention-days: 7/, 'kept, to refresh the table from');
});

// A file the table reads as 0 s still starts a process and loads its imports: weighed at nothing, every such file went
// to one machine (308 files to the others' 84).
test('every file weighs at least its start, so no machine is dealt every quick file', () => {
  const files = testFiles(), w = readWeights();
  for (const total of [4, 6]) {
    const counts = Array.from({ length: total }, (_, i) => shardOf(files, w, i + 1, total).length);
    assert.ok(Math.max(...counts) <= Math.min(...counts) * 1.5, `${total}: ${counts.join(', ')} files`);
  }
  assert.deepEqual(readWeights('no-such-table.json'), w, 'a table not written yet is the shared one');
});
