// Two tokens that hold one value and are two decisions: marked apart once, in Figma or with --apart, and never offered
// as a merge again. A value tokens of two families hold alike is chance, said as such, never a merge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { apartFromDescriptions, apartFromKept, apartPairs, pairKey, familyOf, chanceAlike, chanceLines, apartLines, recordApart, APART_CHECK, APART_QUESTION } from '../lib/kept-apart.mjs';
import { colourTokens, colourMerges, heldApart, mergeLines } from '../lib/colour-merges.mjs';
import { sameInEveryMode, pruneCandidates } from '../lib/prune-check.mjs';
import { tokenTodos } from '../lib/system-advice.mjs';
import { readKept } from '../lib/kept.mjs';
import { route } from '../lib/route.mjs';
import { judge } from '../lib/guard.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a description that names the other token keeps the pair apart, however either name is written', () => {
  const vars = { tokenMeta: {
    'gap/s': { description: 'The small gap. Kept apart from typography/s/size: a spacing step, not a type size.' },
    'text/primary/color': { description: 'Body text, separate from `icon/main`' },
    'surface/card/color': { description: 'Separado de --surface-page: o cartão muda sozinho.' },
    'border/strong': { description: 'A border. Nothing about another token.' },
  } };
  const pairs = apartFromDescriptions(vars);
  assert.deepEqual(pairs.map((p) => [p.a, p.b, p.said]), [['gap/s', 'typography/s/size', 'figma'], ['icon/main', 'text/primary/color', 'figma'], ['--surface-page', 'surface/card/color', 'figma']]);
  const { has } = apartPairs({ vars });
  assert.ok(has('--text-primary', '--icon-main') && has('icon/main', 'text/primary') && has('surface/page/color', 'surface/card'), 'a CSS variable, a Figma path and a dotted name are one token');
  assert.ok(!has('border/strong', 'text/primary'));
  assert.equal(pairKey('--a-b', 'c/d'), pairKey('c.d', 'a/b'), 'the key is the same whichever is said first');
});

test('a kept note made with --apart is a pair; the pairs are listed once each, with their reason', () => {
  const decisions = [{ check: APART_CHECK, what: '--gap-s and --font-size-s', reason: 'a spacing step and a root font size agree by chance', by: 'QA', at: '2026-12-12T10:00:00Z' }, { check: 'Structure', what: 'chip height', reason: 'x' }];
  assert.deepEqual(apartFromKept(decisions).map((p) => [p.a, p.b, p.said, p.by]), [['--gap-s', '--font-size-s', 'kept', 'QA']]);
  const { pairs } = apartPairs({ decisions, vars: { tokenMeta: { 'gap/s': { description: 'kept apart from font/size/s' } } } });
  assert.equal(pairs.length, 1, 'the note and the description say the same pair: once');
  const lines = apartLines(pairs);
  assert.equal(lines[0], '1 pair of tokens kept apart on purpose, never offered as one:');
  assert.match(lines[1], /^ {3}· --gap-s and --font-size-s \(kept by QA on 2026-12-12: a spacing step and a root font size agree by chance\)$/);
  assert.ok(!lines.join('\n').includes(';'), 'no semicolons in its words');
  assert.deepEqual(apartLines([]), []);
});

test('a value held by tokens of two families is chance, said as such and never offered', () => {
  assert.deepEqual(['padding/m', 'gap-s', 'typography/m/size', 'font/size/m', 'radii/button', 'border/width', 'duration/fast', 'button/height', 'text/primary'].map(familyOf), ['space', 'space', 'type', 'type', 'radius', 'stroke', 'motion', 'size', 'type']);
  const vars = { sizing: { 'gap/m': '16px', 'padding/s': '8px', 'padding/m': '16px', 'radii/card': '8px', 'icon/s': '16px' }, typography: { m: { size: '16px' }, s: { size: '12px' } } };
  const groups = chanceAlike(vars);
  assert.deepEqual(groups.map((g) => [g.value, g.tokens.map((t) => `${t.name} (${t.family})`)]), [
    ['16px', ['icon/s (size)', 'gap/m (space)', 'padding/m (space)', 'typography/m/size (type)']],
    ['8px', ['radii/card (radius)', 'padding/s (space)']],
  ], 'two space tokens alike is a scale, not chance: only across families');
  const lines = chanceLines(groups);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^2 values are held by tokens of different families \(.*radii\/card \(radius\) and padding\/s \(space\) are both 8px\): two decisions that agree today, probably by chance, so nothing to merge\. If one changed, would the other have to\?$/);
  assert.deepEqual(chanceAlike({ sizing: { 'gap/s': '4px', 'gap/m': '8px' } }), [], 'one family: nothing to say');
  assert.deepEqual(chanceLines([]), []);
});

test('colour merges: a pair kept apart is never one group, and the lines say what was held back and the question', () => {
  const tokens = colourTokens([{ text: ':root{--a:#1a1a1a;--b:#1b1b1b;--c:#191a1a;--d:#fff}' }]);
  assert.deepEqual(colourMerges(tokens).map((g) => [g.keep, g.merge]), [['--a', ['--b', '--c']]]);
  const apart = apartPairs({ decisions: [{ check: APART_CHECK, what: '--a and --b', reason: 'two jobs' }] });
  const groups = colourMerges(tokens, { apart });
  assert.ok(groups.every((g) => !([g.keep, ...g.merge].includes('--a') && [g.keep, ...g.merge].includes('--b'))), 'a and b are never one group');
  assert.deepEqual(heldApart(tokens, { apart }), [{ a: '--a', b: '--b', apart: 0.4 }]);
  assert.deepEqual(heldApart(tokens, {}), [], 'nothing kept apart, nothing held');
  const lines = mergeLines(groups, { held: heldApart(tokens, { apart }) });
  assert.equal(lines.at(-2), `   · ${APART_QUESTION}`);
  assert.equal(lines.at(-1), '   · one pair that looks the same is kept apart on purpose and not offered (--a and --b).');
  assert.ok(!lines.join('\n').includes(';'));
});

test('the token budget: a group splits around a pair kept apart, and the To do row is not asked again', () => {
  const vars = { color: { light: { 'text/primary': '#111', 'icon/main': '#111', 'border/strong': '#111' }, dark: { 'text/primary': '#eee', 'icon/main': '#eee', 'border/strong': '#eee' } } };
  assert.deepEqual(sameInEveryMode(vars), [['border/strong', 'icon/main', 'text/primary']]);
  const apart = apartPairs({ decisions: [{ check: APART_CHECK, what: 'icon/main and text/primary', reason: 'icons tint on their own' }] });
  assert.deepEqual(sameInEveryMode(vars, { apart }), [['border/strong', 'text/primary']], 'the two kept apart are in two groups, the third joins the first');
  assert.deepEqual(pruneCandidates({ vars, apart }).sameTokens, [['border/strong', 'text/primary']]);
  const two = { color: { light: { 'text/primary': '#111', 'icon/main': '#111' } }, tokenMeta: { 'text/primary': { description: 'Body text' }, 'icon/main': { description: 'Icons, kept apart from text/primary' } } };
  assert.deepEqual(tokenTodos({ vars: two }).map((r) => r.kind), ['Same value']);
  assert.deepEqual(tokenTodos({ vars: two, apart: apartPairs({ vars: two }) }), [], 'decided once in Figma: no row');
  const row = tokenTodos({ vars: { color: { light: { 'a/color': '#111', 'b/color': '#111' } }, tokenMeta: { 'a/color': { description: 'x' }, 'b/color': { description: 'y' } } } })[0];
  assert.match(row.todo, /if one changed, would the other have to\?/);
});

test('--apart keeps a pair with the reason, refuses a slip, lists the pairs, and --unkeep takes it back', () => {
  const root = tempDir('apart-');
  writeFileSync(join(root, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: 'theme.css' } }));
  writeFileSync(join(root, 'theme.css'), ':root{--gap-s:4px;--font-size-s:12px}');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'figma-vars.snapshot.json'), JSON.stringify({ sizing: { 'gap/s': '4px' }, typography: { s: { size: '12px' } }, tokenMeta: { 'gap/s': { description: 'Kept apart from padding/xs' } } }));
  const cli = (...a) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  let r = cli('--apart', '--gap-s', '--reason', 'x');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /--apart takes two token names/);
  r = cli('--apart', '--gap-s,--font-size-s');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /needs its reason: add --reason/);
  r = cli('--apart', '--gap-s,--font-size-xl', '--reason', 'a spacing step and a root font size agree by chance');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /--font-size-xl is no token of this system/);
  r = cli('--apart', '--gap-s,--font-size-s', '--reason', 'intentional');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /Not kept apart:/);
  r = cli('--apart', '--font-size-s,--gap-s', '--reason', 'a spacing step and a root font size agree by chance', '--by', 'QA');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^✓ Kept apart on purpose: --font-size-s and --gap-s, in design-system-engine-kept\.json\./);
  assert.match(r.stdout, /NEXT: commit design-system-engine-kept\.json when the person asks/);
  const [d] = readKept(root);
  assert.deepEqual([d.key, d.check, d.what, d.by, d.component], ['Kept apart :: --font-size-s and --gap-s', 'Kept apart', '--font-size-s and --gap-s', 'QA', null]);
  r = cli('--apart');
  assert.match(r.stdout, /^Kept apart on purpose \(design-system-engine-kept\.json, and the descriptions in Figma\): 2 pairs of tokens, never offered as one\.\n {3}· --font-size-s and --gap-s \(kept by QA on \d{4}-\d{2}-\d{2}: a spacing step and a root font size agree by chance\)\n {3}· gap\/s and padding\/xs \(said in Figma: Kept apart from padding\/xs\)$/m);
  r = cli('--unkeep', '--match', 'font-size-s');
  assert.equal(r.status, 0);
  assert.deepEqual(readKept(root), []);
  r = cli('--apart');
  assert.match(r.stdout, /1 pair of tokens, never offered as one/);
  // Without a snapshot or a theme to check against, the names are taken as given.
  const bare = tempDir('apart-bare-');
  writeFileSync(join(bare, 'ds-config.json'), '{}');
  r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--apart', 'a/b,c/d', '--reason', 'the two values agree only by chance today'], { cwd: bare, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout);
  assert.equal(JSON.parse(readFileSync(join(bare, 'design-system-engine-kept.json'), 'utf8')).decisions.length, 1);
  assert.equal(recordApart(bare, 'c/d', 'a/b', { reason: 'the two values agree only by chance today' }).length, 1, 'the same pair said the other way round is the same note');
  assert.equal(readKept(bare).length, 1);
});

test('only the person keeps two tokens apart: the router asks for the names and the reason, the hooks ask unless they said so', () => {
  let r = route('keep --gap-s and --font-size-s apart, they agree by chance because a spacing step is not a root font size', { components: ['chip'] });
  assert.equal(r.recipe, 'accept-debt');
  assert.deepEqual(r.run, ['rms-design-system-engine --apart --gap-s,--font-size-s --reason "a spacing step is not a root font size"']);
  assert.ok(!r.ask);
  r = route('gap/s and typography/s/size are not the same decision', {});
  assert.match(r.run[0], /--apart gap\/s,typography\/s\/size --reason "<their reason>"$/);
  assert.match(r.ask, /why they are two decisions/);
  r = route('keep those two tokens apart', {});
  assert.match(r.run[0], /--apart <a>,<b> --reason "<their reason>"$/);
  assert.match(r.ask, /which two tokens stay apart, and why/);
  assert.match(route('the chip height is on purpose, keep it', { components: ['chip'] }).run[0], /--keep --match height/, 'a difference kept on purpose is still --keep');
  const bash = (cmd, userText) => judge({ tool_name: 'Bash', tool_input: { command: cmd } }, { userText });
  assert.equal(bash('rms-design-system-engine --apart --a,--b --reason "x"', 'fix the chip')?.decision, 'ask');
  assert.equal(bash('rms-design-system-engine --apart --a,--b --reason "x"', 'keep --a and --b apart, they agree by chance'), null);
  assert.equal(bash('rms-design-system-engine --apart --a,--b --reason "x"', 'the team decided in the review to keep them apart')?.decision, 'ask', 'who decided is the person\'s to say: --by');
});
