// The questions a terminal asks (terminal-session.mjs): one that may be left out is left out on an empty answer and the
// step runs without it; one the step needs is asked again, never for ever, and stops with a clear message where nobody
// can answer. The pieces with a stand-in for the person, then "Set up this project" typed for real in an empty project
// with only code, once per kind of code the engine reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { tempDir, budget } from './helpers.mjs';
import { runSession } from '../lib/terminal-session.mjs';
import { route } from '../lib/route.mjs';

const AUDIT = join(dirname(dirname(fileURLToPath(import.meta.url))), 'lib', 'audit.mjs');
const CMD = 'rms-design-system-engine';

// answers: what the person types, in order, then `after` for every question past them ('' is Enter, null is no input).
async function session(text, answers, { state = { hasConfig: false }, after = null } = {}) {
  const asked = [], ran = [], said = [];
  const steps = await runSession({
    text, state: { cmd: CMD, ...state }, route,
    ask: async (q) => { asked.push(q); if (asked.length > 50) throw new Error('asked for ever'); return answers.length ? answers.shift() : after; },
    run: async (a) => { ran.push(a); return { code: 0, out: 'NEXT: none' }; },
    print: (l) => said.push(l),
  });
  return { asked, ran, said: said.join('\n'), steps };
}

test('an empty answer to a question that may be left out leaves its option out, and setup goes on', async () => {
  const s = await session('Set up this project', ['', '.', '']);
  assert.deepEqual(s.ran, [['--init', '--project=.']]);
  assert.match(s.asked[0], /Figma link \(optional, Enter to leave it out\)/, 'said as optional');
  assert.match(s.asked[2], /documentation link \(optional, Enter to leave it out\)/);
  const given = await session('Set up this project', ['https://www.figma.com/design/abc/Acme', '.', 'docs']);
  assert.deepEqual(given.ran, [['--init', '--figma-url=https://www.figma.com/design/abc/Acme', '--project=.', '--documentation=docs']]);
});

test('a question the step needs is asked again on an empty answer, and never for ever', async () => {
  const s = await session('Set up this project', ['', '', '  ', '.', '']);
  assert.deepEqual(s.ran, [['--init', '--project=.']]);
  assert.match(s.said, /needs an answer/);
  const blank = await session('Set up this project', [], { after: '' });
  assert.deepEqual(blank.ran, []);
  assert.equal(blank.steps.at(-1).kind, 'stopped');
  assert.match(blank.said, /Stopped: [\s\S]*Nothing was run/);
});

test('with the input closed, the session stops at once and says how to go on, whatever the question', async () => {
  for (const [text, answers, state] of [
    ['Set up this project', [], { hasConfig: false }],
    ['Set up this project', [''], { hasConfig: false }],
    ['check the button', [], { hasConfig: true, components: ['buttonPrimary', 'buttonSecondary'] }],
  ]) {
    const s = await session(text, [...answers], { state });
    assert.equal(s.asked.length, answers.length + 1, 'asked once, never again');
    assert.deepEqual(s.ran, []);
    assert.equal(s.steps.at(-1).kind, 'stopped');
    assert.match(s.said, /Stopped: [\s\S]*Nothing was run/);
  }
});

test('"all" taken for which component checks all of them, with nothing asked twice', async () => {
  const state = { hasConfig: true, components: ['buttonPrimary', 'buttonSecondary', 'chip'] };
  const all = await session('check the button', ['all'], { state });
  assert.equal(all.asked.length, 1);
  assert.deepEqual(all.ran, [['--component', 'buttonPrimary,buttonSecondary']]);
  const one = await session('check the button', ['buttonPrimary'], { state });
  assert.equal(one.asked.length, 1);
  assert.deepEqual(one.ran, [['--component', 'buttonPrimary']]);
});

test('another system: its folder is asked for, then its Figma file, which may be left out', async () => {
  const s = await session('check the chip of the Northwind design system', ['../northwind', ''], { state: { hasConfig: true, components: ['chip'], names: ['Harbor'] } });
  assert.equal(s.asked.length, 2, s.asked.join('\n'));
  assert.match(s.asked[0], /Northwind/);
  assert.match(s.asked[1], /Figma link \(optional/);
  assert.equal(s.ran[0][0], '--project=../northwind');
  assert.ok(!s.ran[0].some((a) => /figma|[<>]/i.test(a)), s.ran[0].join(' '));
});

test('a WordPress theme named in the request: changing it is asked, and Enter makes only the patch', async () => {
  const text = 'export the tokens to the WordPress theme in ../acme-theme', state = { hasConfig: true };
  const no = await session(text, [], { state, after: '' });
  assert.deepEqual(no.ran.at(-1), ['--wordpress', '../acme-theme']);
  assert.ok(no.asked.some((q) => /change the theme/i.test(q)), no.asked.join('\n'));
  assert.deepEqual((await session(text, ['yes'], { state })).ran.at(-1), ['--wordpress', '../acme-theme', '--apply']);
});

test('a decision with no page named asks both parts, each put where it goes', async () => {
  const s = await session('record a decision', ['the grid', 'eight columns'], { state: { hasConfig: true } });
  assert.deepEqual(s.ran, [['--decision', 'the grid', 'eight columns']]);
});

// ── The command as a person types it ──
const CODE = {
  react: { pkg: { react: '18.3.1' }, files: { 'src/Button.jsx': 'export function Button({ children }) { return <button className="btn">{children}</button>; }\n' } },
  vue: { pkg: { vue: '3.5.0' }, files: { 'src/Button.vue': '<template><button class="btn"><slot /></button></template>\n' } },
  angular: { pkg: { '@angular/core': '18.0.0' }, files: { 'src/button.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-button', template: '<button class=\"btn\"><ng-content /></button>' })\nexport class ButtonComponent {}\n" } },
  lit: { pkg: { lit: '3.2.0' }, files: { 'src/button.js': "import { LitElement, html } from 'lit';\nclass AcmeButton extends LitElement { render() { return html`<button class=\"btn\"><slot></slot></button>`; } }\ncustomElements.define('acme-button', AcmeButton);\n" } },
  'custom elements': { pkg: {}, files: { 'src/button.js': "class AcmeButton extends HTMLElement { connectedCallback() { this.innerHTML = '<button class=\"btn\"></button>'; } }\ncustomElements.define('acme-button', AcmeButton);\n" } },
};
function onlyCode({ pkg, files }) {
  const dir = tempDir('only-code-');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-ds', dependencies: pkg }));
  writeFileSync(join(dir, 'src', 'tokens.css'), ':root { --color-primary: #0055ff; --space-2: 8px; }\n.btn { color: var(--color-primary); padding: var(--space-2); }\n');
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  return dir;
}
const ENV = { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_CHROME: 'none', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1', DESIGN_SYSTEM_ENGINE_AGENT: 'none' };

// A person at a terminal: stdin says it is one, and each answer is typed when its question shows (null closes the input).
function typed(dir, answers) {
  const tty = join(tempDir('tty-'), 'tty.mjs');
  writeFileSync(tty, 'process.stdin.isTTY = true;\n');
  return new Promise((done) => {
    const child = spawn(process.execPath, ['--import', pathToFileURL(tty).href, AUDIT, 'Set', 'up', 'this', 'project'], { cwd: dir, env: ENV });
    let out = '', seen = 0;
    child.stdout.on('data', (d) => {
      out += d;
      const asked = (out.match(/(^|\s)\? [A-Z]/g) ?? []).length;   // what is typed is not echoed here, so prompts share a line
      while (seen < asked) {
        const a = answers[seen++];
        if (a == null) child.stdin.end(); else child.stdin.write(`${a}\n`);
      }
    });
    child.stderr.on('data', (d) => { out += d; });
    const stop = setTimeout(() => child.kill(), budget(60000));   // a question nobody answers fails the test, never holds it
    child.on('close', (code) => { clearTimeout(stop); done({ code, out }); });
  });
}

for (const [name, code] of Object.entries(CODE)) {
  test(`"Set up this project" in an empty project with only ${name} code: Enter for no Figma file, and it is set up`, { timeout: budget(120000) }, async () => {
    const dir = onlyCode(code);
    const r = await typed(dir, ['', '', '.', '']);
    assert.ok(existsSync(join(dir, 'ds-config.json')), r.out);
    const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
    assert.equal(cfg.figmaFileKey, '');
    assert.match(r.out, /needs an answer/, 'where the code is: asked again');
    assert.match(r.out, /No Figma file: .*To add it later: rms-design-system-engine --init --figma-url=<link>/);
    assert.doesNotMatch(r.out, /Stopped:|captures the Figma data|the first run reads it/);
    assert.match(r.out, /No Figma file: the first run checks the code alone/);
  });
}

test('the way setup says to add Figma later works', { timeout: budget(120000) }, () => {
  const dir = onlyCode(CODE.react);
  const run = (...a) => spawnSync(process.execPath, [AUDIT, ...a], { cwd: dir, encoding: 'utf8', env: ENV });
  assert.equal(run('--init', '--no-hooks', '--project=.').status, 0);
  const r = run('--init', '--figma-url=https://www.figma.com/design/AbCdEf123456XyZ/X');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')).figmaFileKey, 'AbCdEf123456XyZ');
});

test('with nobody to answer (piped, or closed half way), setup stops with a clear message and an error, and writes nothing', { timeout: budget(120000) }, async () => {
  const dir = onlyCode(CODE.react);
  const piped = spawnSync(process.execPath, [AUDIT, 'Set up this project'], { cwd: dir, encoding: 'utf8', input: '', env: ENV, timeout: budget(60000) });
  const closed = await typed(dir, ['', null]);
  for (const [code, out] of [[piped.status, piped.stdout + piped.stderr], [closed.code, closed.out]]) {
    assert.equal(code, 2, out);
    assert.match(out, /Stopped: [\s\S]*Nothing was run/);
    assert.match(out, /--init --project=/, 'the command to run with the answer in it');
  }
  assert.ok(!existsSync(join(dir, 'ds-config.json')));
});
