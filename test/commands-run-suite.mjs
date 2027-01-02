// Every command the engine has, run on a real project: none of them ever answers with a stack trace.
//
// This exists because of one word. Reading what a project lets the engine change used a name that was not in that
// scope, and `--figma-edits` exited with "cfg is not defined" before it listed anything. Every test around it read
// the pure functions and none ran the command, so 1739 tests passed with the command broken on every project in the
// world, and the skill evaluation paid for it: the agent ran the engine, got an error, could not say what the engine
// failed to say, and was marked down for it.
//
// So the guard is not about any one command. A command may fail: a check that finds a difference exits 1, one that
// needs a Figma token says so and exits 2, and both are the engine working. What a command may never do is fall over
// - a Node stack, a name that is not defined, a property read off nothing. That line is the whole test.
//
// Left out, and why: --auto and --auto --once (a round builds the whole guide; auto-build.test.mjs runs them),
// --install-hooks and --remove-hooks (they change a
// project's git config), --commit and --publish-control-center (they write somewhere real), --init and --reconfigure
// (covered by the setup tests, which check what they scaffold), and --refresh-figma and the captures (they want a
// token and a browser; their offline refusal is covered by their own tests).
//
// The tests are commands-run.test.mjs and commands-run-rest.test.mjs, half the commands each, so that no file takes longer
// than CI gives one: whole, the list took 656 of its 720 seconds on a Windows runner (25 December 2026).
import assert from 'node:assert/strict';
import { cpSync, existsSync, lstatSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { availableParallelism, homedir } from 'node:os';
import { budget, tempDir, NO_NETWORK_GIT } from './helpers.mjs';
import { axeCachePath } from '../lib/a11y-check.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const DEMO = join(ENGINE, 'test', 'fixtures', 'demo-ds');

// What a fall is, in the words a reader would see: a stack line, a name that is not there, a read off nothing.
// A stack line is the loud way to fall. The quiet way is a name that is not in scope inside a try, printed as a
// note while the work it guarded never happens - the same defect, and the one that reached an evaluation twice.
export const FELL_OVER = /\n\s+at .+\.mjs:\d+|is not defined|is not a function|Cannot read properties of (undefined|null)/;

// Every command that should answer on any project, offline, without a token.
export const COMMANDS = [
  // The command with no flag at all: the whole audit, which is what most people run and what every other command
  // hangs off. It was not here when a name that is not in scope printed itself as a note instead of a list.
  '',
  '--version', '--census', '--token-files', '--token-removals', '--token-leaving', '--variations', '--doctor', '--harness', '--generations', '--figma-changed', '--status', '--summary', '--trend', '--writes', '--findings', '--hygiene',
  '--duplication', '--agent-rules', '--annotation-categories', '--check-intent', '--code-drift',
  '--contract-completeness', '--exemption-debt', '--guidance-rating', '--guide-status', '--readmes', '--route',
  '--stores', '--control-center-check', '--tailwind', '--unchecked', '--prune', '--figma-edits', '--figma-edits spec-pages', '--figma-undo', '--query chip',
  // A command whose argument is a file, not only a flag. This project has no components in code, so --prototype on
  // a page returns before it checks anything: what it guards here is that saying so is all it does. The page check
  // itself needs a project whose system is built, and has its own test (page-report-cli.test.mjs) - this sweep
  // reached every flag of --prototype and never the page, which is how it crashed on every project for a week.
  '--check-ui apps/demo/src/App.vue', '--prototype apps/demo/src/App.vue --no-browser',
  '--prototype --catalog', '--prototype --rules', '--prototype --coverage', '--prototype --loop',
  '--prototype --consistency', '--prototype --flow', '--baseline', '--checked', '--ci-changed', '--a11y-no-worse', '--pictures', '--contract-changes', '--figma-branch', '--library-losses', '--code-connect-draft', '--code-connect',
  '--contracts-out', '--docs', '--extract', '--intent', '--profile-export', '--rename-sweep', '--review-drafts',
  '--showroom-compare', '--update', '--check-update', '--from-figma-cli', '--figma-screens', '--figma-effects',
  '--figma-motion', '--figma-examples', '--figma-brands', '--brands-css', '--refresh-snapshots', '--lessons',
  '--outputs', '--wordpress', '--figma-guidelines', '--replacement-gaps',
];

// A home of their own: --update links the /rms-design-system-engine command in ~/.claude/commands, and run with the
// person's home it pointed their command at whichever checkout ran the tests. The pinned axe-core is copied in, so
// --update does not fetch it again.
const HOME = tempDir('cmd-home-');
if (existsSync(axeCachePath(homedir()))) { mkdirSync(dirname(axeCachePath(HOME)), { recursive: true }); cpSync(axeCachePath(homedir()), axeCachePath(HOME)); }

// Each in a project of its own, so one that writes something cannot make the next one read it.
const runOne = (command) => new Promise((done) => {
  const dir = tempDir('cmd-run-');
  cpSync(DEMO, dir, { recursive: true });
  execFile(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...command.split(' ').filter(Boolean)], { cwd: dir, encoding: 'utf8', timeout: budget(90000), maxBuffer: 1 << 26, env: { ...process.env, HOME, DESIGN_SYSTEM_ENGINE_FIGMA_CLI: 'none', ...NO_NETWORK_GIT } },
    (err, stdout, stderr) => done({ command, out: `${stdout ?? ''}${stderr ?? ''}`, timedOut: err?.killed === true }));
});

// Every other command, so that slow neighbours in the list are shared out: half 0 or half 1.
export const HALVES = 2;
export const half = (n) => COMMANDS.filter((_, i) => i % HALVES === n);

export const commandsRun = (n) => async () => {
  const mine = half(n), left = [...mine];
  const results = [];
  // A few at a time, by what the machine has: the whole list one after another is minutes of gate for a guard that is
  // only about reaching each command's own code, and five at a time starved the browser test in the same run until it
  // read an empty page. The runner already has every test file going at once; this is on top of that, so it takes a
  // quarter of the machine and no more.
  const atOnce = Math.max(2, Math.round(availableParallelism() / 4));
  await Promise.all(Array.from({ length: atOnce }, async () => { while (left.length) results.push(await runOne(left.shift())); }));
  const fell = results.filter((r) => FELL_OVER.test(r.out));
  assert.deepEqual(fell.map((r) => `${r.command}: ${(r.out.match(FELL_OVER) ?? [''])[0].trim().slice(0, 80)}`), [], 'a command fell over');
  const stuck = results.filter((r) => r.timedOut);
  assert.deepEqual(stuck.map((r) => r.command), [], 'a command never came back');
  assert.equal(results.length, mine.length);
  if (mine.includes('--update')) assert.ok(lstatSync(join(HOME, '.claude', 'commands', 'rms-design-system-engine.md')).isSymbolicLink(), '--update linked the command in the test\'s own home, not the person\'s');
};
