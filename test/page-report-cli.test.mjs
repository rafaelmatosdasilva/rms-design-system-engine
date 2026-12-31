// `--prototype <a page in the system's own code>`, run end to end. The middle of the prototype loop: an agent
// writes the page, runs this, and fixes what it says until the page is ready.
//
// It crashed on every project for a week - a name that was not in scope, reached for before anything was checked -
// and nothing caught it. Every test of this path read the pure functions; the command sweep had every flag of
// --prototype and not the page; and the one project the sweep runs on has no components in code, so the command
// returns before it ever reaches the line. The skill evaluation paid for it: agents ran the command, got a Node
// stack back, could not act on it, and ran it again, nineteen times in one run, until the turns ran out.
//
// So this test is the command, on a project whose components are in code, with the three flags it takes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REF = join(ENGINE, 'test', 'skill-evals', 'build-reference');
const PAGE = `import { Field } from '@/components/Field';
import { Button } from '@/components/Button';

export function SignIn() {
  return (
    <main>
      <Field label="Email" />
      <Button label="Sign in" />
    </main>
  );
}
`;

// Tidepool with its system built in code, which is the shape every real project has and the demo project does not.
function project() {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'page-cli-');
  for (const p of ['src/styles/tokens.css', 'src/components/button.css', 'src/components/Button.jsx',
    'src/components/field.css', 'src/components/Field.jsx', 'src/components/chip.css', 'src/components/Chip.jsx']) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), readFileSync(join(REF, p), 'utf8'));
  }
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'SignIn.jsx'), PAGE);
  return dir;
}
const run = (dir, ...args) => spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), ...args],
  { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, timeout: budget(240000) });

test('--prototype <page>: the page checked against the system, and never a stack trace', { timeout: budget(300000) }, () => {
  const dir = project();
  const r = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser');
  const out = `${r.stdout}${r.stderr}`;
  // The one rule the whole command has to keep: it may say the page is wrong, it may never fall over.
  assert.doesNotMatch(out, /\n\s+at .+\.mjs:\d+|is not defined|is not a function|Cannot read properties of (undefined|null)/, out.slice(0, 600));
  // And it reached the page: it names what the page is made of, from the system.
  assert.match(out, /Field|Button/, out.slice(0, 600));
  assert.match(out, /^(✅|✓|❌)/m, 'it says where the page stands');
});

// The sections the browser measures used to leave the report altogether when the browser did not run, and a report
// with no 📱 section reads as a page that fits at every width. Measured once already, where a copy with no
// `node_modules` skipped every width check silently and the run read as clean.
test('--prototype <page> --no-browser: every section the browser measures says it did not run, and why', { timeout: budget(300000) }, () => {
  const dir = project();
  const out = (() => { const r = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser'); return `${r.stdout}${r.stderr}`; })();
  assert.match(out, /⏭ {2}📱 EVERY SIZE {2}Not run: the browser was not asked for \(--no-browser\)/, out.slice(-1500));
  assert.match(out, /⏭ {2}🖱 {2}HOW IT WORKS {2}Not run: the browser was not asked for \(--no-browser\)/, out.slice(-1500));
  // The mistake this stops: the reassuring line of a check that never ran.
  assert.doesNotMatch(out, /nothing runs past the screen/, 'a width check that did not run never says the page fits');
});

test('--prototype <page> --comment: what a person said is kept with the page, and read back on the next run', { timeout: budget(300000) }, () => {
  const dir = project();
  // The flag whose command line was the one not in scope: it took the whole command down before anything was read.
  const said = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--comment', 'the Sign in button reads as secondary');
  const out = `${said.stdout}${said.stderr}`;
  assert.doesNotMatch(out, /is not defined|\n\s+at .+\.mjs:\d+/, out.slice(0, 600));
  assert.equal(existsSync(join(dir, 'prototypes', 'SignIn.comments.json')), true, out.slice(0, 400));
  assert.match(out, /reads as secondary/);
  // Every later run of that page shows it, above what the check found: a person's words outrank a rule.
  const again = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser');
  assert.match(`${again.stdout}`, /reads as secondary/, 'an open comment is shown to whoever works on the page next');
});

test('--prototype <page> --handoff: the page a developer gets, written whatever the check said', { timeout: budget(300000) }, () => {
  const dir = project();
  const r = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--handoff', '--no-browser');
  const out = `${r.stdout}${r.stderr}`;
  assert.doesNotMatch(out, /is not defined|\n\s+at .+\.mjs:\d+/, out.slice(0, 600));
  assert.equal(existsSync(join(dir, 'prototypes', 'SignIn.handoff.md')), true, out.slice(0, 400));
  const md = readFileSync(join(dir, 'prototypes', 'SignIn.handoff.md'), 'utf8');
  assert.match(md, /Field|Button/, 'it opens with what the page is made of');
});

// A state the page owes is not a note. The page is drawn all the same - the one somebody still has to finish is
// exactly the one worth looking at - and the run comes back unfinished, with the state named. Measured against the
// documentation alone, the empty list and the form with a mistake in it were the lines agents skipped most after
// inventing, with those very lines in the page's own instructions. As advice they were skipped.
test('a state the page owes: made of the system, and not ready; said why, it is ready', { timeout: budget(300000) }, () => {
  const dir = project();
  const r = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser');
  const out = `${r.stdout}${r.stderr}`;
  assert.equal(r.status, 1, out.slice(0, 500));
  assert.match(out, /❌ Not ready: 1 state the page owes\./);
  assert.match(out, /^✓ Made of the system:/m, 'never Ready and Not ready at once: the two read as finished and unfinished together');
  assert.doesNotMatch(out, /^✅ Ready/m);
  assert.match(out, /data-no-error="<why>"/, 'it says how to say the page needs none');

  // The way out, which has to work or the check gets turned off, and which costs a reason.
  const page = join(dir, 'prototypes', 'SignIn.jsx');
  writeFileSync(page, readFileSync(page, 'utf8').replace('<Field label="Email" />', '<Field label="Email" data-no-error="the form only opens a link, it never submits" />'));
  const said = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser');
  assert.equal(said.status, 0, `${said.stdout}`.slice(0, 500));
  assert.match(`${said.stdout}`, /^✅ Ready:/m);

  // A reason too thin to be one is not a reason.
  writeFileSync(page, readFileSync(page, 'utf8').replace('data-no-error="the form only opens a link, it never submits"', 'data-no-error="no"'));
  const thin = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser');
  assert.equal(thin.status, 1);
  assert.match(`${thin.stdout}`, /data-no-error says this page needs no error state: say why in it/);
});

// A prototype carries what the last check of it found, so somebody opening it from the team's store can judge it
// without running anything.
test("--prototype <page>: the check is kept beside the page, and carries what it found", { timeout: budget(300000) }, () => {
  const dir = project();
  run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser');
  const at = join(dir, 'prototypes', 'SignIn.check.json');
  assert.equal(existsSync(at), true);
  const rec = JSON.parse(readFileSync(at, 'utf8'));
  assert.equal(rec.name, 'SignIn');
  assert.deepEqual(Object.keys(rec.used).sort(), ['Button', 'Field']);
  assert.deepEqual(rec.owes, ['error'], 'the states it owes travel with it too');
  assert.equal(rec.ok, false);
  assert.match(rec.$description, /carried with it wherever the prototype goes/);
});

// The catalog of such a project offers the page nothing of its own: no wrapper, no variable for one.
//
// Measured runs once found every invented value in the page's own wrapper, so the catalog handed the wrapper the
// theme's variables. A real run then set the menu beside the page with flex and a width read from the design, and
// was called made of the system. The page has no wrapper to style: the check refuses one, and the catalog says so.
test('--prototype --catalog: the page has nothing of its own, and a need the code does not meet is a gap', { timeout: budget(300000) }, () => {
  const dir = project();
  const out = `${run(dir, '--prototype', '--catalog').stdout}`;
  assert.match(out, /How to lay the page out [^\n]*:\n  spaces: var\(--gap-s\) \(4px\)/);
  assert.match(out, /Nothing else of the page's own: no <style>, no colour or size the system does not have, no HTML element that draws/);
  assert.doesNotMatch(out, /wrapper may use|var\(--surface-page\)|var\(--stroke-default\)/);
  assert.match(out, /a need the system has nothing for is <div data-missing=[^\n]*never a component, a colour or a size of its own/);
});

test('a button nothing on the page can ever turn on is not finished, and nobody is asked yet where to keep the page', { timeout: budget(300000) }, () => {
  const dir = project(), page = join(dir, 'prototypes', 'SignIn.jsx');
  writeFileSync(page, readFileSync(page, 'utf8').replace('<Field label="Email" />', '<Field label="Email" data-no-error="the form only opens a link, it never submits" />').replace(/<Button(?=[ >])/, '<Button disabled'));
  const out = run(dir, '--prototype', 'prototypes/SignIn.jsx', '--no-browser').stdout;
  assert.match(out, /🟠 Not finished: 1 thing[\s\S]*is off for good/, out.slice(-900));
  assert.doesNotMatch(out, /^✅ Ready|repository their team keeps prototypes in/m);
});
