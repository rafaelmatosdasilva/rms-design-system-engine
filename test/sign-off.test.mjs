// A change to the system itself waits for a named person to sign it off (sign-off.mjs, the guard): an edit that gives
// the theme a token or a component an option it does not have is held until --sign-off records who agreed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixture } from './helpers.mjs';
import { additionsOf, recordSignOff, signedOff, SIGN_OFFS } from '../lib/sign-off.mjs';
import { judge } from '../lib/guard.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHIP = `<script setup>\ndefineProps({ size: { type: String, default: 's', validator: (v) => ['s', 'l'].includes(v) } })\n</script>\n`;
const project = () => makeFixture({
  'ds-config.json': { paths: { themeCSS: 'src/theme.css' } },
  'src/theme.css': ':root {\n  --chip-height: 32px;\n}\n',
  'src/Chip.vue': CHIP,
  'contracts/chip.contract.json': { name: 'chip', source: { code: { file: 'src/Chip.vue' } }, props: [{ name: 'size', type: 'enum', options: ['s', 'l'] }] },
});
const cfg = { paths: { themeCSS: 'src/theme.css' } };

test('what an edit adds to the system itself: a token the theme did not declare, an option the contract does not have', () => {
  const root = project();
  assert.deepEqual(additionsOf({ file: 'src/theme.css', before: ':root { --chip-height: 32px; }', after: ':root { --chip-height: 32px; --chip-height-xl: 40px; }', cfg, root }), [{ kind: 'token', what: 'the token --chip-height-xl' }]);
  assert.deepEqual(additionsOf({ file: 'src/theme.css', before: ':root { --chip-height: 32px; }', after: ':root { --chip-height: 36px; }', cfg, root }), []);
  assert.deepEqual(additionsOf({ file: 'src/Chip.vue', before: CHIP, after: CHIP.replace("['s', 'l']", "['s', 'l', 'xl']"), cfg, root }), [{ kind: 'option', component: 'chip', what: 'chip size=xl' }]);
  // Using what the component has adds nothing.
  assert.deepEqual(additionsOf({ file: 'src/Chip.vue', before: CHIP, after: CHIP.replace("default: 's'", "default: 'l'"), cfg, root }), []);
});

test('the guard holds such an edit until a named person signed it off, and the record is the engine\'s to write', () => {
  const root = project();
  const edit = { tool_name: 'Edit', cwd: root, tool_input: { file_path: join(root, 'src/Chip.vue'), old_string: "['s', 'l']", new_string: "['s', 'l', 'xl']" } };
  const held = judge(edit, { cfg, userText: 'add an xl size to the chip' });
  assert.equal(held.decision, 'deny');
  assert.match(held.reason, /adds to the design system itself \(chip size=xl\)[\s\S]*--sign-off "chip size=xl" --by "<who>"/);
  recordSignOff(root, { what: 'chip size=xl', by: 'the system owner' });
  assert.equal(signedOff(root, 'chip size=xl'), true);
  assert.equal(judge(edit, { cfg, userText: 'add an xl size to the chip' }), null);
  // A token in the theme, the same way.
  const token = { tool_name: 'Write', cwd: root, tool_input: { file_path: join(root, 'src/theme.css'), content: ':root {\n  --chip-height: 32px;\n  --chip-gap: 4px;\n}\n' } };
  assert.match(judge(token, { cfg, userText: 'add a gap token' }).reason, /the token --chip-gap/);
  assert.equal(judge({ tool_name: 'Write', cwd: root, tool_input: { file_path: join(root, SIGN_OFFS), content: '{}' } }, { cfg, userText: 'yes' }).decision, 'deny');
});

test('a token that brings in a colour the system holds nowhere is told as a gap, before any sign-off', () => {
  // The system has a blue and a text colour; Figma also knows a green the theme does not declare yet.
  const root = makeFixture({
    'ds-config.json': { paths: { themeCSS: 'src/theme.css' } },
    'src/theme.css': ':root {\n  --button-background: #1f5fd6;\n  --text-primary: #1b2433;\n}\n',
    'src/figma-vars.snapshot.json': { color: { light: { 'status/positive/color': '#1e8e3e' } } },
  });
  const add = (decl) => judge({ tool_name: 'Edit', cwd: root, tool_input: { file_path: join(root, 'src/theme.css'), old_string: '  --text-primary: #1b2433;\n', new_string: `  --text-primary: #1b2433;\n  ${decl}\n` } },
    { cfg, userText: 'add a small green "Saved" confirmation next to the Save button' });
  // A green nothing holds: the gap first, in so many words, and the sign-off only as the way in once someone decides.
  const fresh = add('--color-success: #2e7d32;');
  assert.equal(fresh.decision, 'deny');
  assert.match(fresh.reason, /^This edit brings into the design system a colour it does not have \(--color-success: #2e7d32\)/);
  assert.match(fresh.reason, /the system has no colour for this\. Tell the person so/);
  assert.match(fresh.reason, /or leave that part out and say it is missing/);
  assert.match(fresh.reason, /If they decide to add it[\s\S]*--sign-off "the token --color-success" --by "<who>"/);
  assert.doesNotMatch(fresh.reason, /low risk|easy to undo|ask who signs it off/, 'never a routine change waiting on a signature');
  // However it is written, a colour is the same colour.
  assert.match(add('--color-success: rgb(46, 125, 50);').reason, /a colour it does not have/);
  // Not a gap, so the sign-off as it was: a new name for a colour the theme has, a token that points at one,
  // a colour Figma already has, and a value that is not a colour.
  for (const decl of ['--button-fill: #1F5FD6;', '--button-fill: var(--button-background);', '--status-positive: #1e8e3e;', '--chip-gap: 4px;']) {
    const r = add(decl);
    assert.equal(r.decision, 'deny', decl);
    assert.match(r.reason, /^This edit adds to the design system itself/, decl);
    assert.doesNotMatch(r.reason, /a colour it does not have/, decl);
  }
  // Signed off, it goes through like any other.
  recordSignOff(root, { what: 'the token --color-success', by: 'the system owner' });
  assert.equal(add('--color-success: #2e7d32;'), null);
});

test('a sign-off the person did not give is asked for; one they gave is recorded by --sign-off', () => {
  const root = project();
  const cmd = { tool_name: 'Bash', cwd: root, tool_input: { command: 'rms-design-system-engine --sign-off "chip size=xl" --by "the system owner"' } };
  assert.equal(judge(cmd, { cfg, userText: 'add an xl size to the chip' }).decision, 'ask');
  assert.equal(judge(cmd, { cfg, userText: 'the system owner signs it off' }), null);
  assert.equal(judge({ ...cmd, tool_input: { command: 'rms-design-system-engine --figma-build tag --signed-off "me"' } }, { cfg, userText: 'build it' }).decision, 'ask');
  const out = execFileSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--sign-off', 'chip size=xl', '--by', 'the system owner'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /Signed off by the system owner: chip size=xl/);
  assert.equal(JSON.parse(readFileSync(join(root, SIGN_OFFS), 'utf8')).signOffs[0].by, 'the system owner');
  assert.match(execFileSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--sign-off'], { cwd: root, encoding: 'utf8' }), /chip size=xl: the system owner/);
});

// ── A second reviewer: the one who made a change never signs it off ──
import { refusal, heldOf, readSignOffs, reviewMode } from '../lib/sign-off.mjs';
import { gatherDecisions, decisionsMarkdown } from '../lib/decisions.mjs';

test('a sign-off is refused when its reviewer is its author: the same session, the same name, or an agent\'s own name', () => {
  assert.match(refusal({ author: { kind: 'agent', session: 'abc12345-1' }, reviewer: { kind: 'agent', name: 'a second agent review', session: 'abc12345-1' } }), /This agent session \(abc12345\) made the change, so it cannot review it/);
  assert.match(refusal({ author: { kind: 'person', name: 'Design lead' }, reviewer: { kind: 'person', name: 'design lead ' } }), /^Design lead made this change, so Design lead cannot sign it off/);
  assert.match(refusal({ author: { kind: 'agent', session: 'abc' }, reviewer: { kind: 'person', name: 'Claude' } }), /"Claude" is not a person's name: the agent that made a change never signs it off/);
  assert.equal(refusal({ author: { kind: 'agent', session: 'abc' }, reviewer: { kind: 'person', name: 'the system owner' } }), null, 'a person signs off what an agent made');
  assert.equal(refusal({ author: { kind: 'agent', session: 'abc' }, reviewer: { kind: 'agent', name: 'a second agent review', session: 'def' } }), null, 'another session reviews it');
  assert.equal(refusal({ author: null, reviewer: { kind: 'person', name: 'QA' } }), null, 'an author the engine did not record is not guessed');
  assert.equal(reviewMode({}), 'person');
  assert.equal(reviewMode({ review: { second: 'agent-or-person' } }), 'agent-or-person');
  assert.equal(reviewMode({ review: { second: 'anyone' } }), 'person', 'an unknown value keeps the default');
});

const engine = (root, args, env = {}) => {
  try { return { code: 0, out: execFileSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: '', DESIGN_SYSTEM_ENGINE_SESSION: '', ...env } }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout ?? '') + String(e.stderr ?? '') }; }
};
const heldToken = (root, value = '40px', session = 'author-session') => judge({ tool_name: 'Edit', cwd: root, session_id: session, tool_input: { file_path: join(root, 'src/theme.css'), old_string: '  --chip-height: 32px;\n', new_string: `  --chip-height: 32px;\n  --chip-height-xl: ${value};\n` } }, { cfg, userText: 'add an xl height token' });

test('--sign-off keeps who made the change and who reviewed it, and refuses the author or an agent\'s name', () => {
  const root = project();
  assert.equal(heldToken(root).decision, 'deny');
  assert.equal(heldOf(root, 'the token --chip-height-xl').author.session, 'author-session');
  const own = engine(root, ['--sign-off', 'the token --chip-height-xl', '--by', 'Claude'], { CLAUDE_CODE_SESSION_ID: 'author-session' });
  assert.equal(own.code, 1);
  assert.match(own.out, /"Claude" is not a person's name/);
  assert.equal(readSignOffs(root).length, 0);
  const ok = engine(root, ['--sign-off', 'the token --chip-height-xl', '--by', 'the system owner'], { CLAUDE_CODE_SESSION_ID: 'author-session' });
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /Signed off by the system owner: the token --chip-height-xl .*made by an agent \(session author-s\)/);
  const [s] = readSignOffs(root);
  assert.deepEqual([s.author, s.reviewer], [{ kind: 'agent', session: 'author-session' }, { kind: 'person', name: 'the system owner' }]);
  assert.match(engine(root, ['--sign-off']).out, /the token --chip-height-xl: the system owner, \d{4}-\d\d-\d\d \(made by an agent \(session author-s\), reviewed by the system owner\)/);
  // History: the sign-off, with who made it and who reviewed it.
  const d = gatherDecisions(root).all.find((x) => x.kind === 'signed');
  assert.deepEqual([d.what, d.author, d.reviewer], ['Added to the system: the token --chip-height-xl', 'an agent (session author-s)', 'the system owner']);
  assert.match(decisionsMarkdown(gatherDecisions(root)), /Made by an agent \(session author-s\), reviewed by the system owner/);
});

test('a person made it by hand: the same person cannot sign it off, someone else can', () => {
  const root = project();
  mkdirSync(join(root, '.design-system-engine-out'), { recursive: true });
  writeFileSync(join(root, '.design-system-engine-out/held-for-sign-off.json'), JSON.stringify({ held: { 'chip size=xl': { what: 'chip size=xl', kind: 'option', component: 'chip', author: { kind: 'person', name: 'Design lead' } } } }));
  const r = engine(root, ['--sign-off', 'chip size=xl', '--by', 'Design lead']);
  assert.equal(r.code, 1);
  assert.match(r.out, /Design lead made this change, so Design lead cannot sign it off/);
  assert.equal(engine(root, ['--sign-off', 'chip size=xl', '--by', 'QA lead']).code, 0);
  assert.equal(readSignOffs(root)[0].component, 'chip');
});

test('--second-review: another session re-runs the checks; it accepts only where review.second allows, never the author\'s session', () => {
  const root = project();
  heldToken(root);
  // The session that made it cannot review it, nor can a run with no agent session.
  const same = engine(root, ['--second-review', 'the token --chip-height-xl'], { CLAUDE_CODE_SESSION_ID: 'author-session' });
  assert.equal(same.code, 1);
  assert.match(same.out, /This agent session \(author-s\) made the change, so it cannot review it/);
  assert.match(engine(root, ['--second-review', 'the token --chip-height-xl']).out, /none is running here/);
  assert.equal(engine(root, ['--second-review', 'the token --nothing'], { CLAUDE_CODE_SESSION_ID: 'reviewer-session' }).code, 2);
  // By default a person signs every change off: the review's findings wait for them.
  const kept = engine(root, ['--second-review', 'the token --chip-height-xl'], { CLAUDE_CODE_SESSION_ID: 'reviewer-session' });
  assert.equal(kept.code, 0, kept.out);
  assert.match(kept.out, /Second review of the token --chip-height-xl \(a second agent review \(session reviewer\)\), made by an agent \(session author-s\)/);
  assert.match(kept.out, /Checked: the edit check on the lines it adds; a token the theme already has under another name; how hard it is to undo\./);
  assert.match(kept.out, /review\.second is "person"\), so it still waits for them/);
  assert.equal(readSignOffs(root).length, 0);
  assert.deepEqual(heldOf(root, 'the token --chip-height-xl').review.findings, []);
  // Where an agent may review it: signed off, with the second session as its reviewer.
  writeFileSync(join(root, 'ds-config.json'), JSON.stringify({ ...cfg, review: { second: 'agent-or-person' } }));
  const ok = engine(root, ['--second-review', 'the token --chip-height-xl'], { CLAUDE_CODE_SESSION_ID: 'reviewer-session' });
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /Signed off by a second agent review \(session reviewer\), the second reviewer/);
  const [s] = readSignOffs(root);
  assert.deepEqual([s.author.session, s.reviewer.kind, s.reviewer.session, s.review.findings], ['author-session', 'agent', 'reviewer-session', []]);
  assert.equal(signedOff(root, 'the token --chip-height-xl'), true);
});

test('--second-review finds what the change gets wrong, and then it waits for a person whatever the setting', () => {
  const root = project();
  writeFileSync(join(root, 'ds-config.json'), JSON.stringify({ ...cfg, review: { second: 'agent-or-person' } }));
  heldToken(root, '32px');
  const r = engine(root, ['--second-review', 'the token --chip-height-xl'], { CLAUDE_CODE_SESSION_ID: 'reviewer-session' });
  assert.equal(r.code, 1);
  assert.match(r.out, /--chip-height-xl is 32px, which the theme already has as --chip-height: use it instead, or say why the system needs both/);
  assert.match(r.out, /the change waits for them to sign it off/);
  assert.equal(readSignOffs(root).length, 0);
  // A removal is hard to undo: a person's call.
  const held = JSON.parse(readFileSync(join(root, '.design-system-engine-out/held-for-sign-off.json'), 'utf8'));
  held.held['chip size=xl'] = { what: 'chip size=xl', kind: 'option', component: 'chip', file: 'src/Chip.vue', edit: { tool: 'Edit', input: { old_string: "['s', 'l']", new_string: "['S', 'xl']" } }, author: { kind: 'agent', session: 'author-session' } };
  writeFileSync(join(root, '.design-system-engine-out/held-for-sign-off.json'), JSON.stringify(held));
  const gone = engine(root, ['--second-review', 'chip size=xl'], { CLAUDE_CODE_SESSION_ID: 'reviewer-session' });
  assert.equal(gone.code, 1);
  assert.match(gone.out, /it is hard to undo \(a removal, a rename or a breaking change\): a person signs it off/);
});

test('a shared token given another value is held, with what it reaches and the component\'s own layer', async () => {
  const { valueChangesOf, writeTokenUses, heldOf } = await import('../lib/sign-off.mjs');
  const theme = ':root {\n  --neutral-100: #eeeeee;\n  --button-background: var(--neutral-100);\n  --card-surface: var(--neutral-100);\n  --badge-radius: 4px;\n}\n';
  const root = makeFixture({
    'ds-config.json': { paths: { themeCSS: 'src/theme.css' } },
    'src/theme.css': theme,
    'src/figma-vars.snapshot.json': { color: { light: { 'neutral/100/color': '#f4f4f4' } } },
    'contracts/catalog.json': { components: { button: { livesIn: { products: [{ name: 'Acme Shop' }, { name: 'Acme Admin' }] } }, card: { livesIn: { products: [{ name: 'Acme Shop' }] } } } },
  });
  // What an edit changes: a token the theme had, given another value, in any of its modes; a new token is not one.
  assert.deepEqual(valueChangesOf({ file: 'src/theme.css', before: theme, after: theme.replace('#eeeeee', '#dddddd'), cfg, root }).map((c) => [c.token, c.from, c.to]), [['--neutral-100', '#eeeeee', '#dddddd']]);
  assert.deepEqual(valueChangesOf({ file: 'src/theme.css', before: theme, after: theme.replace(/\}\n$/, '  --chip-gap: 4px;\n}\n'), cfg, root }), []);
  assert.deepEqual(valueChangesOf({ file: 'src/Chip.vue', before: theme, after: theme.replace('#eeeeee', '#dddddd'), cfg, root }), []);
  writeTokenUses(root, {
    '--neutral-100': { direct: [], via: [{ name: 'button', through: '--button-background' }, { name: 'card', through: '--card-surface' }, { name: 'navItem', through: '--card-surface' }] },
    '--button-background': { direct: ['button'], via: [] },
    '--card-surface': { direct: ['card', 'navItem'], via: [] },
    '--badge-radius': { direct: ['badge'], via: [] },
  });
  const edit = (from, to, userText) => judge({ tool_name: 'Edit', cwd: root, session_id: 'agent-1', tool_input: { file_path: join(root, 'src/theme.css'), old_string: from, new_string: to } }, { cfg, userText });
  const held = edit('--neutral-100: #eeeeee;', '--neutral-100: #dddddd;', 'the button background is too light, fix it');
  assert.equal(held.decision, 'deny');
  assert.match(held.reason, /^This edit changes the value of --neutral-100, a token the design system shares, from #eeeeee to #dddddd\./);
  assert.match(held.reason, /It reaches 3 components \(button, card, navItem\) in 2 products \(Acme Shop, Acme Admin\), and every one of them changes with it\./);
  assert.match(held.reason, /If the change is for button alone, make it at button's own layer: change --button-background instead, which button alone is drawn with, and leave --neutral-100 as it is\./);
  assert.match(held.reason, /--sign-off "the value of --neutral-100, #dddddd" --by "<who>"/);
  assert.equal(heldOf(root, 'the value of --neutral-100, #dddddd').author.session, 'agent-1');
  // A component whose only way to the token is shared with another has no layer of its own to change.
  assert.match(edit('--neutral-100: #eeeeee;', '--neutral-100: #dddddd;', 'make the card lighter').reason, /card has no token of its own between it and --neutral-100/);
  // Not named: the way out said in general.
  assert.match(edit('--neutral-100: #eeeeee;', '--neutral-100: #dddddd;', 'tweak the grey').reason, /If the change is for one component, make it at that component's own layer/);
  // Passed: the value Figma gives that token (the parity fix), a token one component alone uses, and a signed-off value.
  assert.equal(edit('--neutral-100: #eeeeee;', '--neutral-100: #F4F4F4;', 'update it to match figma'), null);
  assert.equal(edit('--badge-radius: 4px;', '--badge-radius: 6px;', 'make the badge rounder'), null);
  assert.equal(edit('--button-background: var(--neutral-100);', '--button-background: #dddddd;', 'change the button background'), null);
  recordSignOff(root, { what: 'the value of --neutral-100, #dddddd', by: 'the system owner' });
  assert.equal(edit('--neutral-100: #eeeeee;', '--neutral-100: #dddddd;', 'the button background is too light, fix it'), null);
});

test('a token value changed before any build saw what uses it is held, and says the reach is unknown', () => {
  const root = makeFixture({ 'ds-config.json': { paths: { themeCSS: 'src/theme.css' } }, 'src/theme.css': ':root {\n  --space-m: 16px;\n}\n' });
  const r = judge({ tool_name: 'Edit', cwd: root, tool_input: { file_path: join(root, 'src/theme.css'), old_string: '16px', new_string: '20px' } }, { cfg, userText: 'more space' });
  assert.equal(r.decision, 'deny');
  assert.match(r.reason, /The engine has not seen which components use it \(no control center build yet\), so it cannot say this stays in one of them\./);
});
