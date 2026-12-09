// Work that pinned a release of the system is checked against that release: a release made in the middle of the work
// brings no findings that do not apply to it yet, and each check says which release it read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { pinOf, releaseFolder, readLine, RELEASES_DIR } from '../lib/pinned-release.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

// A system with two releases: v1 has --promo-accent, v2 renames it --promo-highlight.
function system() {
  const d = tempDir('pinned-release-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'demo-ds'), d, { recursive: true });
  const git = (...a) => { const r = spawnSync('git', a, { cwd: d, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q');
  writeFileSync(join(d, '.gitignore'), '.design-system-engine-out/\n');
  appendFileSync(join(d, 'src', 'theme.css'), '\n:root { --promo-accent: #7a00ff; }\n');
  git('add', '-A'); git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'v1'); git('tag', 'v1');
  const v1 = git('rev-parse', 'HEAD');
  const theme = join(d, 'src', 'theme.css');
  writeFileSync(theme, readFileSync(theme, 'utf8').replace('--promo-accent', '--promo-highlight'));
  git('add', '-A'); git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'v2'); git('tag', 'v2');
  return { d, v1, git };
}
const page = (d) => { mkdirSync(join(d, 'prototypes'), { recursive: true }); writeFileSync(join(d, 'prototypes', 'promo.css'), '.promo { color: var(--promo-accent); }\n'); };
const check = (d) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--edit-check', 'prototypes/promo.css', '--json'], { cwd: d, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

test('a page pinned to v1 is checked against v1, and the check says so', () => {
  const { d, v1 } = system();
  page(d);
  // Not pinned: the system as it is today has no --promo-accent.
  let r = check(d);
  let out = JSON.parse(r.stdout);
  assert.ok(out.files[0]?.findings.some((f) => /--promo-accent/.test(f.text)), r.stdout);
  assert.equal(out.files[0].release, undefined);
  // Pinned to v1: --promo-accent is the system's, so nothing is found, and nothing of the release is in the system's folder.
  writeFileSync(join(d, 'design-system-pin.json'), JSON.stringify({ system: { ref: 'v1', commit: v1 } }));
  const pin = pinOf(d, join(d, 'prototypes', 'promo.css'));
  assert.deepEqual([pin.ref, pin.commit], ['v1', v1]);
  r = check(d);
  out = JSON.parse(r.stdout);
  assert.equal(r.status, 0, r.stdout);
  assert.deepEqual(out.files, [], 'no finding against v1');
  assert.ok(existsSync(join(d, RELEASES_DIR, v1.slice(0, 12), 'src', 'theme.css')), 'the release is written out in the engine\'s folder');
  // A token v1 does not have is still found, and the file says which release it was read against.
  writeFileSync(join(d, 'prototypes', 'promo.css'), '.promo { color: var(--promo-highlight); }\n');
  r = check(d);
  out = JSON.parse(r.stdout);
  assert.ok(out.files[0].findings.some((f) => /--promo-highlight/.test(f.text)), r.stdout);
  assert.equal(out.files[0].release.ref, 'v1');
  // The terminal says it too.
  const t = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--edit-check', 'prototypes/promo.css'], { cwd: d, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.match(t.stdout, /Read against v1, the release this work pinned, not the system as it is today/);
});

test('a pin by tag alone is found by its commit, and a pin of the system here reads it where it is', () => {
  const { d, v1 } = system();
  writeFileSync(join(d, 'design-system-pin.json'), JSON.stringify({ system: { ref: 'v1' } }));
  assert.equal(pinOf(d, join(d, 'src', 'x.css')).commit, v1);
  assert.equal(pinOf(d, join(d, 'src', 'x.css')).ref, 'v1');
  // The release is written out once: a second ask uses the folder already there.
  const at = releaseFolder(d, v1);
  assert.ok(existsSync(join(at, 'src', 'theme.css')));
  assert.equal(releaseFolder(d, v1), at);
  assert.match(readFileSync(join(at, 'src', 'theme.css'), 'utf8'), /--promo-accent/);
  // No pin, no release read.
  assert.equal(pinOf(tempDir('no-pin-'), 'a.css'), null);
  assert.equal(readLine(null), null);
  assert.match(readLine({ pinned: true, ref: 'v2', here: true }), /Read against v2, the release this work pinned, which is the system here/);
  assert.match(readLine({ pinned: true, ref: 'v1', today: ["the components' props"] }), /\(the components' props from today's, which the release does not keep\)/);
});
