// The control center published from the system's CI: one link the whole team shares, rebuilt on every push. The
// engine writes the job for the project's host (GitHub Pages or GitLab Pages), never overwrites one that is there,
// never commits, and says who can open the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hostOf, githubJob, gitlabJob, writePublishJob, productRepos, ENGINE_REPO } from '../lib/publish-job.mjs';
import { route } from '../lib/route.mjs';
import { tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const project = (remote, files = {}) => {
  const dir = tempDir('publish-');
  mkdirSync(join(dir, '.git'), { recursive: true });
  if (remote) writeFileSync(join(dir, '.git', 'config'), `[remote "origin"]\n\turl = ${remote}\n`);
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: 'src/theme.css' } }));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof t === 'string' ? t : JSON.stringify(t)); }
  return dir;
};

test('the host is read from the git remote, else from the CI folder the project has', () => {
  assert.equal(hostOf(project('https://github.com/acme/ds.git')), 'github');
  assert.equal(hostOf(project('git@gitlab.acme.io:design/ds.git')), 'gitlab');
  assert.equal(hostOf(project(null, { '.gitlab-ci.yml': 'stages: [test]\n' })), 'gitlab');
  assert.equal(hostOf(project(null)), null);
  assert.deepEqual(productRepos(project(null, { 'products.json': { products: [{ repo: 'acme/app-a' }, { repo: 'not a repo' }] } })), ['acme/app-a']);
});

test('each job builds, audits, checks and publishes public/; the products are checked out beside the system', () => {
  const gh = githubJob({ out: 'apps/control-center/index.html', products: ['acme/app-a'] });
  for (const want of [`git clone --depth 1 ${ENGINE_REPO} ../engine`, 'git clone --depth 1 "https://github.com/acme/app-a.git" ../app-a', 'node ../engine/audit.mjs --control-center --no-a11y-bake', 'node ../engine/audit.mjs --control-center ', 'node ../engine/audit.mjs || true', 'node ../engine/audit.mjs --control-center-check apps/control-center/index.html', 'node ../engine/control-center-files.mjs apps/control-center/index.html public', 'actions/upload-pages-artifact@v3', 'actions/deploy-pages@v4', 'pages: write']) assert.ok(gh.includes(want), want);
  assert.ok(gh.indexOf('--control-center-check') < gh.indexOf('upload-pages-artifact'), 'a page that fails its check is never uploaded');
  const gl = gitlabJob({ out: '.design-system-engine-out/control-center/index.html', products: [] });
  for (const want of ['pages:', 'image: node:24-bookworm', '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH', 'apt-get install -y -qq chromium', 'CHROME_PATH: /usr/bin/chromium', '      - public', 'Only project members']) assert.ok(gl.includes(want), want);
});

test('the job is written for the host, never over one that is there; on GitLab beside a pipeline it already has', () => {
  const gh = project('https://github.com/acme/ds.git', { 'products.json': { products: [{ repo: 'acme/app-a' }] } });
  const r = writePublishJob(gh, { controlCenter: { out: 'apps/control-center/index.html' } });
  assert.deepEqual([r.host, r.file, r.wrote], ['github', '.github/workflows/control-center.yml', true]);
  assert.match(r.lines.join('\n'), /Settings → Pages → Source: GitHub Actions[\s\S]*public, even from a private repository[\s\S]*1 product beside the system/);
  writeFileSync(join(gh, '.github/workflows/control-center.yml'), 'name: mine\n');
  const again = writePublishJob(gh, {});
  assert.equal(again.wrote, false);
  assert.match(again.lines[0], /already there and differs from the engine's job: it is left as it is/);
  assert.equal(readFileSync(join(gh, '.github/workflows/control-center.yml'), 'utf8'), 'name: mine\n');
  const gl = project('https://gitlab.com/acme/ds.git', { '.gitlab-ci.yml': 'stages: [test]\n' });
  const g = writePublishJob(gl, {});
  assert.equal(g.file, '.gitlab/control-center.gitlab-ci.yml');
  assert.equal(readFileSync(join(gl, '.gitlab-ci.yml'), 'utf8'), 'stages: [test]\n', 'the project\'s pipeline is not rewritten');
  assert.match(g.lines.join('\n'), /include: \[\{ local: '\.gitlab\/control-center\.gitlab-ci\.yml' \}\][\s\S]*Only project members/);
  assert.equal(writePublishJob(project(null), {}).host, null);
});

test('a request to share the control center writes the job; building it stays a build', () => {
  for (const t of ['publish the control center for the team', 'share the styleguide on GitLab Pages', 'a link to the control center everyone can open', 'publica o guia de estilo']) {
    const r = route(t, { components: ['button'] });
    assert.deepEqual([r.recipe, r.run], ['publish-control-center', ['rms-design-system-engine --publish-control-center']], t);
  }
  assert.deepEqual(route('build the control center', { components: ['button'] }).run, ['rms-design-system-engine --control-center']);
  assert.deepEqual(route('build the style guide', { components: ['button'] }).run, ['rms-design-system-engine --control-center']);
});

test('--publish-control-center writes the job and says what to do next; --print only shows it', () => {
  const dir = project('https://github.com/acme/ds.git');
  const p = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--publish-control-center', '--print'], { cwd: dir, encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /^name: control center/);
  assert.ok(!existsSync(join(dir, '.github/workflows/control-center.yml')), '--print writes nothing');
  const w = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--publish-control-center'], { cwd: dir, encoding: 'utf8' });
  assert.equal(w.status, 0, w.stderr);
  assert.match(w.stdout, /✅ Wrote \.github\/workflows\/control-center\.yml[\s\S]*NEXT: tell the person the job is written/);
  const gl = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--publish-control-center', '--host', 'gitlab'], { cwd: project(null), encoding: 'utf8' });
  assert.match(gl.stdout, /✅ Wrote \.gitlab-ci\.yml/);
});

test('a job that publishes the page alone (written before the page had files beside it, or by hand) is named, with the line to put instead', async () => {
  const { pageOnlyCopies, pageOnlyLines, githubJob } = await import('../lib/publish-job.mjs');
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const out = '.design-system-engine-out/control-center/index.html';
  const d = tempDir('pj-alone-');
  mkdirSync(join(d, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(d, '.github', 'workflows', 'control-center.yml'), githubJob({ out }));
  assert.deepEqual(pageOnlyCopies(d, out), [], 'the engine\'s own job copies the page with its files');
  writeFileSync(join(d, '.github', 'workflows', 'acme-site.yml'), `jobs:\n  site:\n    steps:\n      - run: |\n          node ../engine/audit.mjs --control-center\n          mkdir -p ../site && cp ${out} ../site/index.html\n`);
  const found = pageOnlyCopies(d, out);
  assert.deepEqual(found.map((f) => [f.file, f.line, f.fix]), [['.github/workflows/acme-site.yml', 6, `node ../engine/control-center-files.mjs ${out} ../site`]]);
  assert.match(pageOnlyLines(found, { stop: true }).join('\n'), /^❌ \.github\/workflows\/acme-site\.yml:6 publishes the control center's page alone[\s\S]*Nothing is published until it copies them[\s\S]*Replace that line with: node \.\.\/engine\/control-center-files\.mjs/);
  writeFileSync(join(d, '.gitlab-ci.yml'), `pages:\n  script:\n    - cp public/notes.html public/index.html\n    - cp -r .design-system-engine-out/control-center public\n`);
  assert.equal(pageOnlyCopies(d, out).length, 1, 'another page copied, or the whole folder: nothing to say');
});

test('every store gets the same job, whatever CI the team runs; and a job never assumes the branch is main', async () => {
  const { writeStoreJobs, layerJob } = await import('../lib/publish-job.mjs');
  const root = tempDir('acme-store-job-');
  // A store that tells a CI of its own, and a setting naming one: neither changes what is written.
  const place = { gitlab: 'https://gitlab.acme.test/design/guide', branch: 'master', notify: [{ url: 'https://ci.acme.test/job/guide/build' }] };
  const cfg = { ci: 'something', profile: { source: 'https://gitlab.acme.test/design/profile/-/blob/master/profile.json' } };
  const lines = writeStoreJobs(root, cfg, place);
  assert.match(lines[0], /control-center-store-job\.yml to design\/guide \(its \.gitlab-ci\.yml\)/);
  // Exactly what a store gets, and nothing else: one job for it (the profile it reads is already set up here).
  assert.deepEqual(readdirSync(join(root, '.design-system-engine-out')).sort(), ['control-center-store-job.yml'], 'one job for every store, whatever CI the team runs');
  // A store with no branch named anywhere: the job never assumes main where it can say the default branch instead.
  const gh = layerJob({ host: 'github', url: 'https://github.com/acme/guidelines' }, { host: 'gitlab', origin: 'https://gitlab.acme.test', path: 'design/guide', branch: 'master' });
  assert.doesNotMatch(gh.text, /branches: \[main\]/);
  assert.match(gh.text, /if: github\.ref == format\('refs\/heads\/\{0\}', github\.event\.repository\.default_branch\)/);
  assert.match(gh.text, /-F "ref=master"/, 'the trigger asks for the store\'s branch');
});
