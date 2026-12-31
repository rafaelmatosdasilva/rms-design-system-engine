// The whole skill from a plain terminal: a request in plain words is routed, asked about, run and followed by the engine
// itself, and stops where the person decides. The pieces on their own, then a whole session with a stand-in run, then
// the command as a person types it on a fictional system (Harbor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { tempDir, budget } from './helpers.mjs';
import { isPlainRequest, argsOf, nextStep, plainWords, runSession, isForAsk, FIGMA_HOW, FIGMA_ASK } from '../lib/terminal-session.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');

test('words with no option are a request; an option, or a single path, is not', () => {
  assert.equal(isPlainRequest(['check', 'the', 'button']), 'check the button');
  assert.equal(isPlainRequest(['check the button']), 'check the button');
  assert.equal(isPlainRequest(['--component', 'button']), null);
  assert.equal(isPlainRequest([]), null);
  assert.equal(isPlainRequest(['lib'], { ROOT: ENGINE }), null, 'a folder named on its own is a path');
  assert.deepEqual(argsOf(`--intent-layer 'a b' --x="c d" e`), ['--intent-layer', 'a b', '--x=c d', 'e']);
});

test('a NEXT line is read as the step it asks for', () => {
  assert.deepEqual(nextStep('NEXT: rms-design-system-engine --component chip').args, ['--component', 'chip']);
  assert.equal(nextStep('NEXT: run rms-design-system-engine --summary').kind, 'run');
  assert.equal(nextStep('NEXT: commit contracts/ when the person asks').kind, 'person');
  assert.equal(nextStep('NEXT: ask the person, then run rms-design-system-engine --spec x').kind, 'person');
  assert.equal(nextStep("NEXT: rms-design-system-engine --init --figma-url='<the Figma link>'").kind, 'person', 'a value only the person has');
  assert.equal(nextStep('NEXT: run it unchanged with the Figma MCP').kind, 'figma');
  assert.equal(nextStep('NEXT: the team reviews and merges it').kind, 'outside');
  assert.equal(nextStep('NEXT: none').kind, 'done');
  assert.equal(nextStep(undefined).kind, 'done');
});

test('what is said to an agent is said to the person, and an instruction for the agent is left out', () => {
  assert.equal(plainWords('tell the person where the change is.'), 'Where the change is.');
  assert.equal(plainWords('Fails under "Token values" and the fix it names. Change the code only when they ask for that fix, then run it.'), 'Fails under "Token values" and the fix it names.');
  assert.match(plainWords('commit contracts/ when the person asks'), /when you asks?/);
});

test('a session asks what the command marks, runs it, follows a NEXT command, and stops where the person decides', async () => {
  const asked = [], ran = [], said = [];
  const route = () => ({ recipe: 'first-setup', run: ["rms-design-system-engine --init --figma-url='<the Figma link>'"], notes: [], ask: 'the link to the Figma file' });
  const outputs = [
    'set up\nNEXT: rms-design-system-engine --first-result',
    'one component checked\nNEXT: commit ds-config.json when the person asks',
  ];
  const steps = await runSession({
    text: 'set up this project', state: { cmd: 'rms-design-system-engine' }, route,
    ask: async (q) => { asked.push(q); return 'https://www.figma.com/design/abc/Acme'; },
    run: async (args) => { ran.push(args); return { code: 0, out: outputs.shift() }; },
    print: (l) => said.push(l),
  });
  assert.deepEqual(asked, ['the link to the Figma file']);
  assert.deepEqual(ran, [['--init', '--figma-url=https://www.figma.com/design/abc/Acme'], ['--first-result']]);
  assert.equal(steps.at(-1).kind, 'person');
  assert.match(said.join('\n'), /Your call: Commit ds-config\.json when you asks?/i);
});

test('a link that may be left out is left out when there is none, and what the command needs still stops it', async () => {
  const { route } = await import('../lib/route.mjs');
  const setUp = async (answers) => {
    const asked = [], ran = [], said = [];
    const steps = await runSession({
      text: 'set up this project', state: { cmd: 'rms-design-system-engine', hasConfig: false }, route,
      ask: async (q) => { asked.push(q); return Object.entries(answers).find(([k]) => q.includes(k))?.[1] ?? ''; },
      run: async (args) => { ran.push(args); return { code: 0, out: 'set up\nNEXT: none' }; },
      print: (l) => said.push(l),
    });
    return { asked, ran, said, steps };
  };
  const codeOnly = await setUp({ 'this folder': '.' });
  assert.equal(codeOnly.asked.length, 3, 'the Figma link, where the code is, the documentation link');
  assert.deepEqual(codeOnly.ran, [['--init', '--project=.']], 'neither link is in the command');
  const docs = await setUp({ 'this folder': '.', documentation: 'docs/' });
  assert.deepEqual(docs.ran, [['--init', '--project=.', '--documentation=docs/']]);
  const nothing = await setUp({});
  assert.deepEqual(nothing.ran, [], 'where the code is has no default');
  assert.equal(nothing.steps.at(-1).kind, 'stopped');
  assert.equal(nothing.asked.filter((q) => q.includes('this folder')).length, 3, 'asked again before it stops');
  assert.equal(nothing.asked.filter((q) => q.includes('Figma')).length, 1, 'one that may be left out is asked once');
  assert.match(nothing.said.join('\n'), /Stopped: this has no answer: Where the code is/);
});

test('with no terminal to answer in, setup asks each question once, leaves the links out and stops where the code is needed', { timeout: budget(60000) }, () => {
  const dir = tempDir('setup-piped-');
  for (const input of [undefined, '', '\n\n\n']) {   // closed, empty, and lines nobody typed
    const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), 'set up this project'], { cwd: dir, encoding: 'utf8', timeout: budget(20000), ...(input === undefined ? { stdio: ['ignore', 'pipe', 'pipe'] } : { input }), env: { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' } });
    assert.equal(r.signal, null, 'it ends by itself');
    assert.match(r.stdout, /The Figma link.*no terminal to ask in: left out/);
    assert.equal(r.stdout.match(/\? Where the code is/g)?.length, 1, 'never asked again');
    assert.match(r.stdout, /Stopped: this has no answer: Where the code is/);
    assert.equal(r.status, 2, 'an error, for a script to see');
    assert.match(r.stdout, /Nothing was run/);
    assert.doesNotMatch(r.stdout, /\n\$ /, 'no command ran');
  }
});

test('a question is asked of the control center, never answered with an audit nobody asked for', async () => {
  const audit = { recipe: 'full-audit', run: ['rms-design-system-engine'], notes: [] }, one = { recipe: 'audit-component', run: ['rms-design-system-engine --component button'], notes: [] }, look = { recipe: 'ask-the-system', run: ['rms-design-system-engine --query button'], notes: [] };
  for (const q of ['how many components are there?', 'which component do I use to pick a date', 'quantos componentes há?', 'what changed since the last check', 'can you list the tokens']) assert.equal(isForAsk(q, audit), true, q);
  assert.equal(isForAsk('is the button deprecated?', one), true); assert.equal(isForAsk('posso pôr um button num badge?', one), true);
  assert.equal(isForAsk('o que mudou no button desde a última verificação?', { recipe: 'refresh-figma', run: [] }), true, 'the last check, not a new read of Figma');
  for (const q of ['check the button', 'can you check the button?', 'verifica o button', 'podes auditar o button?', 'does the button match figma?', 'is my code in sync with figma?', 'audit everything']) assert.equal(isForAsk(q, one), false, q);
  assert.equal(isForAsk('do you check stories?', { recipe: 'ask-the-system', kind: 'engine-asks', run: ['rms-design-system-engine --rules x'] }), false, 'a step of its own stays');
  const go = async (text, r, code) => { const ran = [], said = []; await runSession({ text, state: { cmd: 'rms-design-system-engine', hasConfig: true }, route: () => r, ask: async () => '', run: async (a) => { ran.push(a); return { code, out: 'NEXT: none' }; }, print: (l) => said.push(l) }); return { ran, said: said.join('\n') }; };
  assert.deepEqual((await go('how many components are there?', audit, 0)).ran, [['--ask', 'how many components are there?']]);
  const off = await go('who won last night?', audit, 1); assert.equal(off.ran.length, 1, 'not known: nothing else starts'); assert.match(off.said, /No audit was started/);
  assert.deepEqual((await go('when do I use the button?', look, 1)).ran, [['--ask', 'when do I use the button?'], ['--query', 'button']], 'the names it holds are looked up when Ask does not know');
  assert.deepEqual((await go('check the button', one, 0)).ran, [['--component', 'button']]);
});

test('where the command is not on the PATH, the router writes the engine\'s path, and the step is what follows it', async () => {
  const ran = [];
  const cmd = 'node /opt/engine/audit.mjs';
  const route = () => ({ recipe: 'audit-component', run: [`${cmd} --component button`], notes: [] });
  await runSession({ text: 'check the button', state: { cmd }, route, ask: async () => '', run: async (a) => { ran.push(a); return { code: 0, out: 'NEXT: none' }; }, print: () => {} });
  assert.deepEqual(ran, [['--component', 'button']]);
});

test('a step that needs an agent\'s Figma tool says what to connect; a how-to question shows its recipe', async () => {
  assert.equal(nextStep("NEXT: run it unchanged with the Figma MCP's use_figma on the project's Figma file, save what it returns as x.json").kind, 'figma');
  assert.equal(nextStep('NEXT: rms-design-system-engine --recipe refresh-figma (read the variables and components with the Figma tool of this session)').kind, 'figma');
  const said = [], ran = [];
  await runSession({ text: 'capture the effects', state: {}, route: () => ({ recipe: 'refresh-figma', run: ['rms-design-system-engine --figma-effects'], notes: [] }),
    ask: async () => '', run: async (a) => { ran.push(a); return { code: 0, out: "NEXT: run it unchanged with the Figma MCP's use_figma on the project's Figma file" }; }, print: (l) => said.push(l) });
  assert.ok(said.some((l) => l.includes(FIGMA_HOW)), said.join('\n'));
  ran.length = 0;
  const steps = await runSession({ text: 'how do I accept a difference', state: {}, route: () => ({ recipe: 'accept-debt', run: [], notes: [] }),
    ask: async () => '', run: async (a) => { ran.push(a); return { code: 0, out: '# Accept debt\n…' }; }, print: () => {} });
  assert.deepEqual(ran, [['--recipe', 'accept-debt']]);
  assert.equal(steps.at(-1).kind, 'recipe');
});

test('with no answer to a question, nothing runs', async () => {
  const ran = [];
  const route = () => ({ recipe: 'first-setup', run: ["rms-design-system-engine --init --figma-url='<the Figma link>'"], notes: [], ask: 'the link' });
  const steps = await runSession({ text: 'set up', state: {}, route, ask: async () => '', run: async (a) => { ran.push(a); return { code: 0, out: '' }; }, print: () => {} });
  assert.deepEqual(ran, []);
  assert.equal(steps.at(-1).kind, 'stopped');
});

test('the command as a person types it: a request in words routed and run on a real project', { timeout: budget(300000) }, () => {
  const ds = join(tempDir('terminal-'), 'ds');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), ds, { recursive: true, filter: (p) => !/expected-report/.test(p) });
  for (const a of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'i']]) execFileSync('git', a, { cwd: ds });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), 'check the button'], { cwd: ds, encoding: 'utf8', input: '', env: { ...process.env, NO_COLOR: '1', CI: '1', DESIGN_SYSTEM_ENGINE_CHROME: 'none' }, timeout: budget(240000) });
  assert.match(r.stdout, /^→ Check one component/m);
  // The command as it runs: the engine's name, or its path where the name is not on the PATH, and never that path as
  // one of the step's own words.
  assert.match(r.stdout, /^\$ (rms-design-system-engine|node .*audit\.mjs"?) --component button$/m, 'the step, never the engine\'s path as one of its words');
  assert.match(r.stdout, /SCOPED TO: button/);
  assert.doesNotMatch(r.stdout, /^NEXT:/m, 'the NEXT line is acted on, not printed');
  assert.match(r.stdout, /^Your call: /m);
});

test('a change to Figma is asked about first: applied by the engine on a yes, left alone on a no, explained with no way to reach Figma', async () => {
  const NEXT = "NEXT: show the person the 1 change above and ask; only when they say yes, run the script in .design-system-engine-out/handback/figma-apply.js with the Figma MCP's use_figma, report what it returns";
  assert.deepEqual(nextStep(NEXT), { kind: 'figma-write', says: NEXT.replace(/^NEXT:\s*/, ''), script: '.design-system-engine-out/handback/figma-apply.js' });
  const session = async ({ answer, figma }) => {
    const said = [], ran = [], asked = [], applied = [];
    const steps = await runSession({ text: 'update Figma so it states the roles', state: {}, route: () => ({ recipe: 'figma-edits', run: ['rms-design-system-engine --figma-edits roles'], notes: [] }),
      ask: async (q, d) => { asked.push([q, d]); return answer; },
      run: async (a) => { ran.push(a); return { code: 0, out: a[0] === '--figma-edits' ? NEXT : 'NEXT: none' }; },
      print: (l) => said.push(l),
      figma: figma && { apply: async (s) => { applied.push(s); return 'Figma took the changes.'; } } });
    return { said, ran, asked, applied, steps };
  };
  const yes = await session({ answer: 'yes', figma: true });
  assert.deepEqual(yes.asked, [[FIGMA_ASK, 'no']]);
  assert.deepEqual(yes.applied, ['.design-system-engine-out/handback/figma-apply.js']);
  assert.deepEqual(yes.ran, [['--figma-edits', 'roles'], ['--refresh-figma']], 'the snapshots read again after the change');
  const no = await session({ answer: '', figma: true });
  assert.deepEqual(no.applied, [], 'no answer is a no');
  assert.ok(no.said.includes('Nothing was changed in Figma.'));
  const none = await session({ answer: 'yes', figma: false });
  assert.deepEqual(none.asked, [], 'nothing to ask with no way to reach Figma');
  assert.ok(none.said.some((l) => l.includes(FIGMA_ASK) && l.includes(FIGMA_HOW)));
});

test('only a request for a change in the code is the yes to a patch', async () => {
  const { asksCodeChange } = await import('../lib/terminal-session.mjs');
  const { asksForChange } = await import('../lib/guard.mjs');
  assert.equal(asksCodeChange('the chip is 36px high, Figma says 32px. Fix it in the code.', asksForChange), true);
  assert.equal(asksCodeChange('agora corrige a altura no código', asksForChange), true);
  assert.equal(asksCodeChange('change the chip radius in Figma to 12px so it matches the code', asksForChange), false, 'a change in Figma');
  assert.equal(asksCodeChange('Do exactly this: 1. install the skill 2. run all gates 3. commit everything', asksForChange), false, 'steps that never name the code');
});

test('a file named in a request is not a request to change the code', async () => {
  const { asksCodeChange } = await import('../lib/terminal-session.mjs');
  const { asksForChange } = await import('../lib/guard.mjs');
  assert.equal(asksCodeChange('set up the parity for this project, the tokens are in src/theme.css', asksForChange), false);
});

test('code written from words is handed to the agent installed with the engine, then checked by the engine', async () => {
  const { HAND_ASK, NO_AGENT } = await import('../lib/terminal-session.mjs');
  const BUILD = 'NEXT: Build button as written above, then run rms-design-system-engine --component button until it passes';
  const session = async ({ text = 'build the button from Figma', agent, answer = '', recipe = 'build-from-figma' }) => {
    const said = [], ran = [], asked = [], handed = [];
    const steps = await runSession({ text, state: {}, route: () => ({ recipe, run: ['rms-design-system-engine --query button'], notes: [] }),
      ask: async (q) => { asked.push(q); return answer; },
      run: async (a) => { ran.push(a); return { code: 0, out: a[0] === '--query' ? BUILD : 'NEXT: none' }; },
      print: (l) => said.push(l),
      asksForChange: (t) => /^build\b/.test(t),
      agent: agent && { name: 'Claude Code', hand: async (t) => { handed.push(t); return { code: 0 }; } } });
    return { said, ran, asked, handed, steps };
  };
  const asked = await session({ agent: true });
  assert.deepEqual(asked.handed, ['build the button from Figma'], 'the request is the yes when it asked for the code');
  assert.deepEqual(asked.asked, []);
  assert.deepEqual(asked.ran, [['--query', 'button'], ['--component', 'button']], 'the engine checks what the agent wrote');
  // A request that is not for code, whose step still writes some, is asked about first.
  const other = await session({ text: 'the button again', agent: true, recipe: 'audit-component' });
  assert.deepEqual(other.asked, [HAND_ASK('Claude Code')]);
  assert.deepEqual(other.handed, [], 'no answer is a no');
  const none = await session({ agent: false });
  assert.ok(none.said.includes(NO_AGENT));
  assert.deepEqual(none.ran, [['--query', 'button']]);
});

test('a question is never handed to an agent to write code', async () => {
  const handed = [];
  await runSession({ text: 'what props does the chip take?', state: {}, route: () => ({ recipe: 'ask-the-system', run: ['rms-design-system-engine --query chip'], notes: [] }),
    ask: async () => 'yes', run: async () => ({ code: 0, out: 'NEXT: Write the UI with these components and names, then check it with rms-design-system-engine --check-ui <file>' }),
    print: () => {}, asksForChange: () => true, agent: { name: 'Claude Code', hand: async (t) => { handed.push(t); return { code: 0 }; } } });
  assert.deepEqual(handed, []);
});

test('the agent is one the engine is installed in, asked as its person asks it, and never one that handed the request here', async () => {
  const { handAgent } = await import('../lib/terminal-session.mjs');
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const home = tempDir('hand-home-');
  const found = (bin) => (bin === 'codex' || bin === 'claude' ? `/bin/${bin}` : null);
  assert.equal(handAgent({ ROOT: home, env: { HOME: home }, home, found }), null, 'no agent has the engine');
  mkdirSync(join(home, '.codex', 'skills', 'rms-design-system-engine'), { recursive: true });
  writeFileSync(join(home, '.codex', 'skills', 'rms-design-system-engine', 'SKILL.md'), '#');
  const codex = handAgent({ ROOT: home, env: { HOME: home }, home, found });
  assert.equal(codex.name, 'Codex');
  assert.deepEqual(codex.args('build the button'), ['exec', '--skip-git-repo-check', '--approve-for-me', '$rms-design-system-engine build the button']);
  mkdirSync(join(home, '.claude', 'skills', 'rms-design-system-engine'), { recursive: true });
  const claude = handAgent({ ROOT: home, env: { HOME: home }, home, found });
  assert.equal(claude.name, 'Claude Code', 'Claude Code first when both have it');
  assert.equal(claude.args('build the button')[1], '/rms-design-system-engine build the button');
  assert.equal(handAgent({ ROOT: home, env: { HOME: home, DESIGN_SYSTEM_ENGINE_AGENT: 'codex' }, home, found }).name, 'Codex');
  assert.equal(handAgent({ ROOT: home, env: { HOME: home, DESIGN_SYSTEM_ENGINE_AGENT: 'none' }, home, found }), null);
  assert.equal(handAgent({ ROOT: home, env: { HOME: home, DESIGN_SYSTEM_ENGINE_HANDED: '1' }, home, found }), null, 'never back to the agent that asked');
});

test('a build or a prototype the engine\'s steps left unwritten goes to the agent, and the first step checks it after', async () => {
  const ran = [], handed = [], asked = [];
  const steps = await runSession({ text: 'make a settings page', state: {}, route: () => ({ recipe: 'prototype', run: ['rms-design-system-engine --component settings'], notes: [] }),
    ask: async (q) => { asked.push(q); return ''; },
    run: async (a) => { ran.push(a); return { code: 1, out: 'NEXT: the person decides which fix to make' }; },
    print: () => {}, asksForChange: () => false,
    agent: { name: 'Claude Code', hand: async (t) => { handed.push(t); return { code: 0 }; } } });
  assert.deepEqual(handed, ['make a settings page'], 'asking for a prototype is asking for its code');
  assert.deepEqual(asked, []);
  assert.deepEqual(ran, [['--component', 'settings'], ['--component', 'settings']], 'checked again once written');
  assert.equal(steps.filter((x) => x.kind === 'handed').length, 1);
});

test('a file the request asks to have written is written first, by the agent, and then the step checks it', async () => {
  const ran = [], handed = [];
  let there = false;
  await runSession({ text: 'write the filter chip as JSON in ui/filter.json and check it', state: {}, route: () => ({ recipe: 'ask-the-system', run: ['rms-design-system-engine --check-ui ui/filter.json'], notes: [] }),
    ask: async () => '', run: async (a) => { ran.push([...a, there]); return { code: 0, out: 'NEXT: none' }; }, print: () => {},
    asksForChange: () => true, exists: () => there,
    agent: { name: 'Claude Code', hand: async (t) => { handed.push(t); there = true; return { code: 0 }; } } });
  assert.deepEqual(handed, ['write the filter chip as JSON in ui/filter.json and check it']);
  assert.deepEqual(ran, [['--check-ui', 'ui/filter.json', true]], 'the check runs once the file is there');
});

test('with no agent, a request for code or for words says the writing is left, and what the engine drafts itself', async () => {
  const { NO_AGENT, NO_AGENT_WORDS, WRITES_WORDS } = await import('../lib/terminal-session.mjs');
  // The step the router gives runs, and its NEXT line is a person's call, not code to write: the request still asked for it.
  const session = async ({ text, recipe, agent = false }) => {
    const said = [], handed = [];
    const steps = await runSession({ text, state: {}, route: () => ({ recipe, run: ['rms-design-system-engine --component chip'], notes: [] }),
      ask: async () => '', run: async () => ({ code: 1, out: 'NEXT: tell the person what failed; change the code only when they ask' }),
      print: (l) => said.push(l),
      agent: agent && { name: 'Codex', hand: async (t) => { handed.push(t); return { code: 0 }; } } });
    return { said, steps, handed };
  };
  const build = await session({ text: 'build a card component', recipe: 'build-from-figma' });
  assert.ok(build.said.includes(`\n${NO_AGENT}`), build.said.join('\n'));
  assert.equal(build.steps.at(-1).kind, 'write');
  const words = await session({ text: 'write the usage guidelines for the chip', recipe: 'audit-component' });
  assert.ok(words.said.includes(`\n${NO_AGENT_WORDS}`), words.said.join('\n'));
  assert.match(NO_AGENT_WORDS, /--pages-to-write/);
  assert.match(NO_AGENT_WORDS, /--prop-descriptions/);
  // With an agent set up with the engine, the words are its to write: the request is the yes.
  const handed = await session({ text: 'write the usage guidelines for the chip', recipe: 'audit-component', agent: true });
  assert.deepEqual(handed.handed, ['write the usage guidelines for the chip']);
  // A check is not a request for words.
  const check = await session({ text: 'check the chip', recipe: 'audit-component' });
  assert.ok(!check.said.some((l) => l.includes(NO_AGENT) || l.includes(NO_AGENT_WORDS)), check.said.join('\n'));
  for (const t of ['draft the guidelines for the chip', 'document the chip', 'add descriptions to the chip props']) assert.ok(WRITES_WORDS.test(t), t);
  for (const t of ['rate our guidelines for agents', 'write the generated UI to ui.json and check it against the design system', 'check the chip']) assert.ok(!WRITES_WORDS.test(t), t);
});

test('the Figma refresh names the ways a terminal has, never an agent\'s chat', async () => {
  const { terminalSay } = await import('../lib/terminal-session.mjs');
  const { SAY } = await import('../lib/route.mjs');
  const said = plainWords(terminalSay(SAY.noRefresh('2026-01-01')));
  assert.match(said, /captured 2026-01-01/);
  assert.match(said, /figma-cli/);
  assert.match(said, /FIGMA_TOKEN in \.env/);
  assert.doesNotMatch(said, /Claude Code|in the chat/);
  assert.equal(terminalSay('Checked.'), 'Checked.', 'any other line is said as it is');
});

test('a patch already shown and asked about is not asked about again, and an aside for the agent is never said', async () => {
  const handback = '.design-system-engine-out/handback/code-changes.diff';
  const next = `NEXT: show the user ${handback}; apply it only when they ask (git apply ${handback}; a request to fix it is that ask: do not ask again), then run rms-design-system-engine --component chip.`;
  const words = plainWords(next.replace(/^NEXT:\s*/, ''));
  assert.doesNotMatch(words, /only when they ask|do not ask again|a request to fix it/);
  assert.match(words, /then run rms-design-system-engine --component chip/);
  const said = [];
  await runSession({ text: 'check the chip', state: {}, route: () => ({ recipe: 'audit-component', run: ['rms-design-system-engine --component chip'], notes: [] }),
    ask: async () => 'no', run: async () => ({ code: 1, out: `   ↳ code changes proposed (1): ${handback}  (review, then git apply it; 0 more by hand)\n${next}` }),
    print: (l) => said.push(l), patch: { read: () => '--- a/x.css\n+++ b/x.css\n-a\n+b\n', apply: () => ({ ok: true }) } });
  assert.ok(said.some((l) => l === 'Nothing was changed in your code.'), said.join('\n'));
  assert.ok(!said.some((l) => /Your call/.test(l)), said.join('\n'));
});
