// Every command a message, a page or a guide names is one the engine has: a next step nobody can run is a dead end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { knownFlags } from '../lib/known-flags.mjs';
import { makeFixture } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const filesIn = (dir, ext) => readdirSync(join(ENGINE, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(`${dir}/${e.name}`, ext) : ext.test(e.name) ? [`${dir}/${e.name}`] : []));

// An option named as the engine's own: after its command (written out, or the variable a module keeps it in), or as the
// thing to run. One whose name a module completes as it goes (--figma-${kind}) is left out: its whole name is not there.
const NAMED = /(?:rms-design-system-engine|audit\.mjs|\$\{(?:cmd|bin|engine)\}|\b[Rr]un|NEXT:)\s+[`'"]?(--[a-z][a-z0-9]*(?:-[a-z0-9]+)*)(?!-\$\{|[\w-])/g;
export const namedIn = (text) => [...text.matchAll(NAMED)].map((m) => ({ flag: m[1], line: text.slice(0, m.index).split('\n').length }));

test('the reader finds a command however a message writes it, and leaves one completed as it runs', () => {
  const named = (s) => namedIn(s).map((x) => x.flag);
  assert.deepEqual(named('run rms-design-system-engine --made-up first'), ['--made-up']);
  assert.deepEqual(named('(${cmd} --made-up), or ${cmd} --other <folder>'), ['--made-up', '--other']);
  assert.deepEqual(named('NEXT: run --made-up again'), ['--made-up']);
  assert.deepEqual(named('run rms-design-system-engine --figma-${kind} first'), []);
});

test('every command the engine, its page, its docs and its guide name is one of its options', () => {
  const known = knownFlags();
  const files = [...filesIn('lib', /\.mjs$/), ...filesIn('templates', /\.(?:m?js|html|md)$/), ...filesIn('docs', /\.md$/), ...filesIn('reference', /\.md$/), ...filesIn('cookbook', /\.md$/), 'rms-design-system-engine.md', 'README.md', 'AGENTS.md'].filter((f) => existsSync(join(ENGINE, f)));
  let named = 0;
  const wrong = files.flatMap((f) => namedIn(readFileSync(join(ENGINE, f), 'utf8')).filter((x) => (named++, !known.has(x.flag))).map((x) => `${f}:${x.line} names ${x.flag}`));
  assert.ok(named > 500, `only ${named} commands were found, so the reader no longer reads them`);
  assert.deepEqual(wrong, []);
});

test('a system that says nothing of Figma is asked which it is, in words, by every command that needs its contracts', () => {
  const button = 'export function Button({ label }) {\n  return <button className="button">{label}</button>;\n}\n';
  const run = (config, ...args) => {
    const dir = makeFixture({ 'ds-config.json': config, 'src/components/Button.jsx': button });
    const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8' });
    return { dir, code: r.status, out: r.stdout + r.stderr };
  };
  for (const args of [['--contracts-out', 'published'], ['--code-connect-draft'], ['--prop-pairs'], ['--prop-descriptions']]) {
    const r = run({ name: 'Acme' }, ...args);
    assert.equal(r.code, 2, `${args[0]}: ${r.out}`);
    assert.match(r.out, /No contracts to write\. ds-config\.json does not say whether this system has a Figma file\. If it has none, write "figmaFileKey": ""/, args[0]);
    assert.doesNotMatch(r.out, /\n\s+at |Node\.js v/, `${args[0]} ends in words, never a stack`);
  }
  assert.match(run({ name: 'Acme', figmaFileKey: 'abc' }, '--contracts-out', 'published').out, /Figma has not been read here yet/);
  assert.match(run({ name: 'Acme' }, '--outputs').out, /No contracts to write\. ds-config\.json does not say/, 'and by the one the messages send people to');
  // What it says to write works.
  const r = run({ name: 'Acme', figmaFileKey: '' }, '--contracts-out', 'published');
  assert.equal(r.code, 0, r.out);
  assert.ok(existsSync(join(r.dir, 'published', 'README.md')));
});
