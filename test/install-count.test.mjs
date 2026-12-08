// install-count.mjs - how many people installed the engine, counted apart from the engine's own machines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARKER, markerText, countUrl, wanted, countLine } from '../lib/install-count.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');

test('the file says what it is, so whoever opens it is not left guessing', () => {
  const t = markerText('v4.12.0');
  assert.match(t, /^rms-design-system-engine v4\.12\.0/);
  assert.match(t, /exists to be counted/);
  assert.match(t, /nothing about you/);
  assert.match(t, /DESIGN_SYSTEM_ENGINE_NO_COUNT=1/, 'and how to leave it out');
  assert.ok(t.length < 1200, 'small: it is fetched by every install');
  assert.doesNotMatch(markerText(), /undefined|null/, 'with no tag it still reads as a sentence');
});

test('the newest release unless a tag is asked for', () => {
  assert.equal(countUrl('acme/engine'), `https://github.com/acme/engine/releases/latest/download/${MARKER}`);
  assert.equal(countUrl('acme/engine', 'v2.0.0'), `https://github.com/acme/engine/releases/download/v2.0.0/${MARKER}`);
});

test('a build machine is never counted, nor an install that said not to', () => {
  assert.equal(wanted({}), true);
  assert.equal(wanted({ DESIGN_SYSTEM_ENGINE_NO_COUNT: '1' }), false);
  assert.equal(wanted({ CI: 'true' }), false, 'CI is the very thing this tells apart from a person');
  assert.equal(wanted({ CI: 'false' }), true, 'and a variable that says false means false');
  assert.equal(wanted({ CI: '0' }), true);
});

test('the line the installer prints says what happened and how to stop it', () => {
  const l = countLine();
  assert.match(l, /nothing about you/);
  assert.match(l, /DESIGN_SYSTEM_ENGINE_NO_COUNT=1/);
});

test('both installers fetch it, once, and never on CI or a tagged install', () => {
  for (const f of ['install.sh', 'install.ps1']) {
    const t = read(f);
    assert.match(t, /releases\/latest\/download\/installed\.txt/, `${f} fetches the counted file`);
    assert.match(t, /DESIGN_SYSTEM_ENGINE_NO_COUNT/, `${f} can be told not to`);
    assert.match(t, /\bCI\b/, `${f} leaves a build machine out`);
    assert.match(t, /Counted this install/, `${f} says so while it happens`);
    assert.equal(t.split('releases/latest/download/installed.txt').length - 1, 1, `${f} fetches it once`);
  }
  // The install must not fail because the count did: a counter is never worth an install.
  assert.match(read('install.sh'), /installed\.txt[\s\S]{0,120}\|\| true/, 'install.sh swallows a failed count');
  assert.match(read('install.ps1'), /installed\.txt[\s\S]{0,200}catch \{ \}/, 'install.ps1 swallows a failed count');
});

test('every release carries it, under the name the installers ask for', () => {
  const wf = read('.github/workflows/release.yml');
  assert.match(wf, /node lib\/install-count\.mjs "\$\{\{ steps\.tag\.outputs\.next \}\}" > installed\.txt/);
  assert.match(wf, /gh release upload[^\n]*installed\.txt/, 'and it is attached to the release');
});

test('what it does is on the security page, and its host is in the firewall list', () => {
  const sec = read('docs/security.md');
  assert.match(sec, /### Counting installs/);
  assert.match(sec, /release-assets\.githubusercontent\.com/, 'where GitHub actually serves a release file from');
  assert.match(sec, /DESIGN_SYSTEM_ENGINE_NO_COUNT=1/);
  // The promise that stood before this has to say the exception, or it is no longer true.
  assert.doesNotMatch(sec, /no analytics, no crash report and no usage ping/, 'the old wording promised more than is true');
  assert.match(sec, /counting installs/i);
  assert.match(read('docs/setup.md'), /DESIGN_SYSTEM_ENGINE_NO_COUNT=1/, 'and the variable is listed with the others');
  assert.match(read('.github/SECURITY.md'), /counting installs/i, 'the summary for security teams says it too');
});
