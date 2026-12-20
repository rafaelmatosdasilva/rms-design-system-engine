// The accessibility check run on its own on a large library stays inside Node's default memory: a page cut in many
// parts is read and inlined once, not once per part. A run that still comes close says so in plain words, with the size
// to give it, instead of ending on Node's native stack; so does a copy that crashed on memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { heapLimit, heapShort, crashedOnMemory, moreMemoryMb, memoryWords, watchMemory, copyEndSay } from '../lib/a11y-check.mjs';

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib');
const GB = 1024 ** 3;

test('memory: short at 90% of the limit, never with no limit known', () => {
  assert.equal(heapShort({ used: 3.7 * GB, limit: 4 * GB }), true);
  assert.equal(heapShort({ used: 2 * GB, limit: 4 * GB }), false);
  assert.equal(heapShort({ used: 2 * GB, limit: 0 }), false);
});

test('memory: the limit is the size given to old objects, else Node\'s total', () => {
  assert.equal(heapLimit({ args: ['--max-old-space-size=96'], total: 192 * 1024 ** 2 }), 96 * 1024 ** 2);
  assert.equal(heapLimit({ args: ['--max_old_space_size=12288', ''], total: 12384 * 1024 ** 2 }), 12288 * 1024 ** 2);
  assert.equal(heapLimit({ args: [], total: 4192 * 1024 ** 2 }), 4192 * 1024 ** 2);
});

test('memory: the size to give is twice the limit, at least 8 GB, in MB', () => {
  assert.equal(moreMemoryMb(4 * GB), 8192);
  assert.equal(moreMemoryMb(8 * GB), 16384);
  assert.equal(moreMemoryMb(1 * GB), 8192);
});

test('memory: the words say what was used and how to run it again', () => {
  const w = memoryWords({ used: 3.7 * GB, limit: 4 * GB });
  assert.match(w, /Node ran short of memory \(3\.7 of the 4\.0 GB it may use\)/);
  assert.match(w, /node --max-old-space-size=8192/);
  assert.match(w, /NODE_OPTIONS=--max-old-space-size=8192/);
});

test('memory: two readings over the line end the run, one does not', async () => {
  const said = [];
  let reads = [3.8, 1, 3.8, 3.8].map((g) => g * GB);
  // The watcher's timer does not hold a run open (unref): this test holds its own until the watcher speaks.
  const hold = setInterval(() => {}, 1000);
  await new Promise((done) => {
    watchMemory({ every: 5, limit: 4 * GB, read: () => reads.shift() ?? 0, short: (w) => { said.push(w); done(); } });
  });
  clearInterval(hold);
  assert.equal(said.length, 1);
  assert.equal(reads.length, 0, 'the single reading over the line did not end it');
  assert.match(said[0], /ran short of memory \(3\.8 of the 4\.0 GB/);
});

// The watcher's line (128 MB) is set far under Node's own (1 GB): close to Node's limit its collector runs without end
// and the watcher could wait a minute for its turn (it did on GitHub's Windows runners).
test('memory: a run that fills its memory says so plainly instead of a native stack', () => {
  const code = `import { watchMemory } from ${JSON.stringify(pathToFileURL(join(LIB, 'a11y-check.mjs')).href)};
watchMemory({ every: 10, limit: 128 * 1024 ** 2 });
const keep = []; const grow = () => { keep.push(Array.from({ length: 100000 }, (_, i) => ({ i }))); setTimeout(grow, 1); }; grow();`;
  const r = spawnSync(process.execPath, ['--max-old-space-size=1024', '--input-type=module', '-e', code], { encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr.slice(-500));
  assert.match(r.stdout, /⏭ {2}\[a11y\] skipped - Node ran short of memory .*--max-old-space-size=8192/);
  assert.doesNotMatch(r.stderr, /FATAL ERROR/);
});

test('memory: a copy that crashed on memory is told in the same words', () => {
  const log = 'ℹ️  [a11y] checking part 3 of 46\n<--- Last few GCs --->\nFATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory\n 1: 0x1001 node::Abort()\n';
  assert.equal(crashedOnMemory(log), true);
  assert.equal(crashedOnMemory('checking part 3'), false);
  const line = copyEndSay('page 2 of 3', { code: null, signal: 'SIGABRT', said: log });
  assert.match(line, /^page 2 of 3 ended with nothing kept: Node ran short of memory in it/);
  assert.match(line, /--max-old-space-size=/);
  assert.doesNotMatch(line, /node::Abort/);
});

test('memory: a page cut in parts is inlined once, and copies get the run\'s own Node flags', () => {
  const src = readFileSync(join(LIB, 'a11y-check.mjs'), 'utf8');
  assert.match(src, /if \(!inlined\.has\(file\)\) inlined\.set\(file, inlinePage\(/);
  assert.equal((src.match(/inlinePage\(readFileSync\(file, 'utf8'\), dirname\(file\)\)/g) ?? []).length, 1);
  assert.match(src, /spawn\(process\.execPath, \[\.\.\.process\.execArgv, fileURLToPath\(import\.meta\.url\)/);
  assert.match(src, /\(watchMemory\(\), main\(\)\)/);
});
