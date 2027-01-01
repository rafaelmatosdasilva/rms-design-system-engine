// The fixed set of pages every rule about a page is held to (test/page-systems, and its README).
//
// A rule written for one design system is easy to get right there and wrong on the next: a card people press was told
// its words must stay on one line, and a page in Lit had its one title read as three. Trying each rule on every real
// system takes hours, so what those systems have that others do not is kept here, in small invented ones: finished
// pages nothing may be said about, and copies of them with one fault each, which must be found and nothing else.
//
// It runs the command people run, so it holds what prototype.mjs, page-check.mjs, page-layout.mjs, page-render.mjs,
// prototype-render.mjs, prototype-visual.mjs, page-structure.mjs and render-faults.mjs say together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';

const TEST = dirname(fileURLToPath(import.meta.url)), SYSTEMS = join(TEST, 'page-systems');
const SET = JSON.parse(readFileSync(join(SYSTEMS, 'set.json'), 'utf8'));
const CHROME = findChrome({ playwright: true });
const tools = (s) => join(TEST, `.${s.tools}-tools`, 'node_modules');

// What a check says is wrong: each line with a mark of its own, once. The last ❌ only counts the others.
export const saidWrong = (out) => [...new Set(out.split('\n').map((l) => l.trim()).filter((l) => /^(⚠️|❌|•)/u.test(l) && !/^❌ Not ready/u.test(l)).map((l) => l.replace(/^(⚠️|❌|•)\s*/u, '')))];
// What was said against what had to be: { extra, missing }, by a piece of each message, so wording can move around it.
export const held = (said, expected = []) => ({ extra: said.filter((l) => !expected.some((e) => l.includes(e))), missing: expected.filter((e) => !said.some((l) => l.includes(e))) });

function check(name, s, [from, to] = []) {
  const dir = tempDir(`page-systems-${name}-`), page = join(dir, s.page);
  cpSync(join(SYSTEMS, name), dir, { recursive: true });
  symlinkSync(tools(s), join(dir, 'node_modules'), 'dir');
  if (from) {
    const code = readFileSync(page, 'utf8');
    assert.equal(code.split(from).length, 2, `${name}: the piece a fault is put in is in its page once: ${from}`);
    writeFileSync(page, code.replace(from, () => to));
  }
  return new Promise((done) => {
    const run = spawn(process.execPath, [join(TEST, '..', 'audit.mjs'), '--prototype', s.page], { cwd: dir, env: { ...process.env, NO_COLOR: '1', ...(CHROME ? { CHROME_PATH: CHROME } : {}) } });
    let out = '';
    run.stdout.on('data', (d) => { out += d; }); run.stderr.on('data', (d) => { out += d; });
    run.on('close', () => done(out));
  });
}

test('the set: every system in the folder has its page, its faults and what each is told', () => {
  const folders = readdirSync(SYSTEMS, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  assert.deepEqual(Object.keys(SET).sort(), folders);
  for (const [name, s] of Object.entries(SET)) {
    assert.ok(existsSync(join(SYSTEMS, name, s.page)), `${name}: ${s.page}`);
    assert.ok(existsSync(join(SYSTEMS, name, 'ds-config.json')), `${name}: its ds-config.json (git leaves that name out unless .gitignore lets it in)`);
    assert.ok(s.holds, `${name} says what it has that the others do not`);
    assert.ok(Object.keys(s.faults).length >= 2, `${name} has two faults or more`);
    for (const [fault, f] of Object.entries(s.faults)) assert.ok(f.said.length, `${name}, ${fault}: what it is told`);
  }
  for (const written of ['.jsx', '.vue', '.ts', '.js', '.html']) assert.ok(Object.values(SET).some((s) => s.page.endsWith(written)), `a page in ${written}`);
});

test('a rule that says something about a finished page, or stops finding a fault, is told by the line itself', () => {
  const clean = '🎨 DESIGN REVIEW  titled\n✅ Ready: only the system\'s components.';
  assert.deepEqual(held(saidWrong(clean)), { extra: [], missing: [] });
  assert.deepEqual(held(saidWrong(`${clean}\n   ⚠️  the page has corners that are too round`)).extra, ['the page has corners that are too round'], 'a rule too strict');
  assert.deepEqual(held(saidWrong(clean), ['changes nothing']).missing, ['changes nothing'], 'a rule gone blind');
});

for (const [name, s] of Object.entries(SET)) {
  const skip = CHROME && typeof WebSocket !== 'undefined' && existsSync(tools(s)) ? false : `no Chrome, or no build tools (npm ci --prefix test/.${s.tools}-tools)`;
  test(`${name}: nothing is said about its finished page, and each fault put in it is found alone`, { skip, timeout: budget(400000) }, async () => {
    const runs = [['finished', null], ...Object.entries(s.faults)], outs = {};
    // Two at a time: each opens a browser and a build of its own.
    await Promise.all([0, 1].map(async () => { while (runs.length) { const [what, f] = runs.shift(); outs[what] = await check(name, s, f?.put); } }));
    const out = outs.finished;
    assert.deepEqual(held(saidWrong(out), s.notes), { extra: [], missing: [] }, `${name}, finished:\n${out.slice(0, 4000)}`);
    assert.match(out, /^✅ Ready/mu, out.slice(0, 4000));
    for (const part of ['EVERY SIZE', 'AS DRAWN', 'DESIGN REVIEW', ...(s.still ? [] : ['HOW IT WORKS'])]) assert.match(out, new RegExp(`^(?!⏭).*${part}`, 'mu'), `${name}: ${part} was read`);
    for (const [fault, f] of Object.entries(s.faults)) assert.deepEqual(held(saidWrong(outs[fault]), [...(s.notes ?? []), ...f.said]), { extra: [], missing: [] }, `${name}, ${fault}:\n${outs[fault].slice(0, 4000)}`);
  });
}
