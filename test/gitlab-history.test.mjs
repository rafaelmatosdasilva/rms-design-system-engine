// a project read from GitLab has no .git in its mirror, so its history comes through the GitLab API: each
// component's changelog (with its release and merge request), the commit behind a line, and the commit an agreement
// records. Kept per commit: nothing is asked twice, and when the branch moves only the files that moved are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fillHistory, blameOf, commitsOf, readHistory, missing, releaseLogOf, tokenOwner, HISTORY_FILE } from '../lib/gitlab-history.mjs';
import { STATE_FILE } from '../lib/gitlab-source.mjs';
import { codeReason, reasonLine } from '../lib/change-reason.mjs';
import { changelogs, repoUrl, defaultBranch, ruleChanges } from '../lib/component-changelog.mjs';
import { recordAgreed } from '../lib/agreed.mjs';
import { budget, tempDir } from './helpers.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40), HEAD = 'd'.repeat(40), NEXT = 'e'.repeat(40);
const commit = (id, title, date, parents = 1) => ({ id, short_id: id.slice(0, 8), title, authored_date: date, author_name: 'QA', parent_ids: Array.from({ length: parents }, (_, i) => String(i).repeat(40)) });
const ROUTES = {
  [`/repository/files/${encodeURIComponent('src/theme.css')}/blame`]: [
    { commit: commit(A, 'Add the tokens', '2026-01-01T10:00:00Z'), lines: [':root {', '  --x: 1px;'] },
    { commit: commit(B, 'Card radius from Figma', '2026-02-01T10:00:00Z'), lines: ['.card {', '  border-radius: var(--radius-m);', '}'] },
  ],
  [`/repository/files/${encodeURIComponent('src/Button.vue')}/blame`]: [{ commit: commit(C, 'Button', '2026-03-01T10:00:00Z'), lines: ['<template>', '</template>'] }],
  '/repository/commits?path=src/theme.css': [commit(B, 'Card radius from Figma', '2026-02-01T10:00:00Z'), commit(HEAD, 'Merge branch x', '2026-02-02T10:00:00Z', 2), commit(A, 'Add the tokens', '2026-01-01T10:00:00Z')],
  '/repository/commits?path=src/Button.vue': [commit(C, 'Button', '2026-03-01T10:00:00Z')],
  [`/repository/commits/${A}/diff`]: [{ old_path: 'src/theme.css', new_path: 'src/theme.css', diff: '@@ -0,0 +1,2 @@\n+:root {\n+  --x: 1px;\n' }],
  [`/repository/commits/${B}/diff`]: [{ old_path: 'src/theme.css', new_path: 'src/theme.css', diff: '@@ -3,3 +3,3 @@\n .card {\n-  border-radius: 4px;\n+  border-radius: var(--radius-m);\n }\n' }],
  [`/repository/commits/${B}/refs`]: [{ type: 'tag', name: 'v1.10.0' }, { type: 'tag', name: 'v1.2.0' }],
  [`/repository/commits/${B}/merge_requests`]: [{ iid: 12, state: 'merged' }],
  [`/repository/commits/${C}/refs`]: [],
  [`/repository/commits/${C}/merge_requests`]: [],
  [`/repository/commits/${A}/refs`]: [{ type: 'tag', name: 'v1.0.0' }],
  [`/repository/commits/${A}/merge_requests`]: [],
  // v1.0.0 is a lightweight tag (dated by its commit); v1.2.0 an annotated one, tagged days after its last commit.
  '/repository/tags': [{ name: 'v1.10.0', created_at: null, commit: { committed_date: '2026-04-01T10:00:00Z' } }, { name: 'v1.2.0', created_at: '2026-02-10T09:00:00Z', commit: { committed_date: '2026-02-01T10:00:00Z' } }, { name: 'v1.0.0', created_at: null, commit: { committed_date: '2026-01-01T10:00:00Z' } }],
  '/repository/compare': { diffs: [{ old_path: 'src/Button.vue', new_path: 'src/Button.vue' }] },
};
// One stand-in GitLab: answers ROUTES, records what it was asked and with which token.
function standIn() {
  const calls = [];
  const answer = (url, token) => {
    const u = new URL(url);
    const p = u.pathname.replace(/^\/api\/v4\/projects\/[^/]+/, '');
    const key = p + (u.searchParams.get('path') ? `?path=${u.searchParams.get('path')}` : '');
    calls.push({ path: key, token });
    const route = ROUTES[key] ?? ROUTES[p];
    return route !== undefined ? { status: 200, body: route } : { status: 404, body: { message: '404 Not Found' } };
  };
  return { calls, answer };
}
const mirror = (origin, host, sha = HEAD) => {
  const dir = tempDir('gl-history-');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, STATE_FILE), JSON.stringify({ source: `${origin}/acme/ui-kit`, origin, host, path: 'acme/ui-kit', branch: null, ref: 'main', sha }));
  writeFileSync(join(dir, 'src', 'theme.css'), ':root {\n  --x: 1px;\n.card {\n  border-radius: var(--radius-m);\n}\n');
  return dir;
};

test('blame, the commits of a file with a pattern, their releases and merge requests, asked once per commit', async () => {
  const gl = standIn();
  const fetchImpl = async (url, init) => { const r = gl.answer(url, init.headers?.['PRIVATE-TOKEN'] ?? null); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
  const env = { GITLAB_TOKEN: 'secret', GITLAB_HOST: 'code.acme.example' };
  const dir = mirror('https://code.acme.example', 'code.acme.example');
  const req = { blame: ['src/theme.css', 'ds-config.json'], paths: [{ path: 'src/theme.css', pattern: '\\.card[^a-zA-Z0-9_-]' }, { path: 'src/Button.vue' }] };
  await fillHistory(dir, req, { fetchImpl, env });
  assert.ok(gl.calls.every((c) => c.token === 'secret'), 'the token goes to the host GITLAB_HOST names');
  const h = readHistory(dir);
  assert.deepEqual(h.blame['src/theme.css'], [[1, 2, A], [3, 3, B]]);
  assert.equal(h.blame['ds-config.json'], null, 'not on GitLab: a file the engine wrote');
  assert.deepEqual(h.commits['src/theme.css'], [B, A], 'a merge is left out');
  assert.equal(missing(dir, req), null, 'all of it is kept');
  const before = gl.calls.length;
  await fillHistory(dir, req, { fetchImpl, env });
  assert.equal(gl.calls.length, before, 'the same commit: nothing is asked again');
  // The commits that changed the card's own rule, with what changed, its earliest release and its merge request.
  assert.deepEqual(commitsOf(dir, ['src/theme.css'], { pattern: '\\.card[^a-zA-Z0-9_-]', ruleChanges }), [
    { sha: B, short: B.slice(0, 7), date: '2026-02-01T10:00:00Z', subject: 'Card radius from Figma', release: 'v1.2.0', releasedAt: '2026-02-10T09:00:00Z', pr: '12', by: 'Done by QA', changed: ['border-radius 4px → --radius-m'] },
  ]);
  assert.deepEqual(commitsOf(dir, ['src/Button.vue']).map((r) => [r.short, r.release, r.pr]), [[C.slice(0, 7), null, null]]);
  const b = blameOf(dir, 'src/theme.css');
  assert.equal(b.get(3).subject, 'Card radius from Figma');
  assert.equal(b.get(1).date, '2026-01-01');
  assert.deepEqual(blameOf(dir, 'ds-config.json'), { uncommitted: true });
  // The branch moves: only the file GitLab says moved is asked again.
  writeFileSync(join(dir, STATE_FILE), JSON.stringify({ source: 'https://code.acme.example/acme/ui-kit', origin: 'https://code.acme.example', host: 'code.acme.example', path: 'acme/ui-kit', ref: 'main', sha: NEXT }));
  gl.calls.length = 0;
  await fillHistory(dir, req, { fetchImpl, env });
  const asked = gl.calls.map((c) => c.path);
  assert.ok(asked.some((p) => p.startsWith('/repository/compare')));
  assert.ok(asked.includes('/repository/commits?path=src/Button.vue'), 'the file that moved is asked again');
  assert.ok(!asked.some((p) => p.includes('theme.css')), 'the theme did not move: kept');
  assert.ok(!asked.some((p) => p.includes(`${B}/diff`)), 'a diff never changes: kept');
  assert.equal(readHistory(dir).sha, NEXT);
});

test('the readers the engine already has read GitLab in a mirror (changelog, reason, repository, branch, agreed commit)', { timeout: budget(120000) }, async () => {
  // The readers are synchronous and ask GitLab from a child process, so the stand-in GitLab runs in a process of its own.
  const work = tempDir('gl-server-');
  writeFileSync(join(work, 'routes.json'), JSON.stringify(ROUTES));
  writeFileSync(join(work, 'server.mjs'), `import { createServer } from 'node:http'; import { readFileSync, appendFileSync } from 'node:fs';
    const routes = JSON.parse(readFileSync(${JSON.stringify(join(work, 'routes.json'))}, 'utf8'));
    const s = createServer((req, res) => { const u = new URL(req.url, 'http://x'); const p = u.pathname.replace(/^\\/api\\/v4\\/projects\\/[^/]+/, ''); const key = p + (u.searchParams.get('path') ? '?path=' + u.searchParams.get('path') : '');
      appendFileSync(${JSON.stringify(join(work, 'calls.txt'))}, key + ' ' + (req.headers['private-token'] ?? '-') + '\\n');
      const r = routes[key] ?? routes[p]; res.writeHead(r === undefined ? 404 : 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(r ?? {})); });
    s.listen(0, '127.0.0.1', () => console.log(s.address().port));`);
  const child = spawn(process.execPath, [join(work, 'server.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((ok) => child.stdout.once('data', (d) => ok(String(d).trim())));
  const host = `127.0.0.1:${port}`;
  const server = { close: () => child.kill() };
  const keep = { t: process.env.GITLAB_TOKEN, h: process.env.GITLAB_HOST };
  process.env.GITLAB_TOKEN = 'secret'; process.env.GITLAB_HOST = host;
  try {
    const dir = mirror(`http://${host}`, host);
    assert.equal(repoUrl(dir), `http://${host}/acme/ui-kit`);
    assert.equal(defaultBranch(dir), 'main');
    // The reason a line changed, as a finding gives it.
    assert.equal(reasonLine(codeReason(dir, 'src/theme.css:4')), 'last changed 2026-02-01 by QA: "Card radius from Figma" (bbbbbbb)');
    // The control center's changelog, from GitLab.
    const logs = changelogs(dir, [{ name: 'card', files: ['src/theme.css'], pattern: '\\.card[^a-zA-Z0-9_-]' }, { name: 'button', files: ['src/Button.vue'] }]);
    assert.deepEqual(logs.card.map((r) => [r.short, r.release, r.pr, r.changed]), [[B.slice(0, 7), 'v1.2.0', '12', ['border-radius 4px → --radius-m']]]);
    assert.deepEqual(logs.button.map((r) => r.subject), ['Button']);
    // The commit an agreement records: the mirror's own.
    const { agreed } = recordAgreed(dir, [{ key: 'card · radius', figma: '8px', code: '8px', same: true }]);
    assert.equal(agreed.facts['card · radius'].commit, HEAD.slice(0, 7));
    const { readdirSync, readFileSync } = await import('node:fs');
    assert.ok(readFileSync(join(work, 'calls.txt'), 'utf8').split('\n').filter(Boolean).every((l) => l.endsWith(' secret')), 'every call carries the token (the first, to the project itself, too)');
    assert.ok(readdirSync(dir).includes(HISTORY_FILE));
  } finally {
    server.close();
    if (keep.t === undefined) delete process.env.GITLAB_TOKEN; else process.env.GITLAB_TOKEN = keep.t;
    if (keep.h === undefined) delete process.env.GITLAB_HOST; else process.env.GITLAB_HOST = keep.h;
  }
});

test('a project that is not a GitLab mirror is never asked', () => {
  const dir = tempDir('not-mirror-');
  assert.equal(blameOf(dir, 'a.css'), undefined);
  assert.equal(commitsOf(dir, ['a.css']), null);
  assert.equal(missing(dir, { blame: ['a.css'] }), null);
});

test('a release that could not be read is asked again on the next run, never left to read as unreleased', async () => {
  const gl = standIn();
  let down = true;
  const fetchImpl = async (url, init) => {
    if (down && url.includes(`/repository/commits/${B}/refs`)) return { ok: false, status: 500, json: async () => ({}) };
    const r = gl.answer(url, init.headers?.['PRIVATE-TOKEN'] ?? null); return { ok: r.status === 200, status: r.status, json: async () => r.body };
  };
  const env = { GITLAB_TOKEN: 'secret', GITLAB_HOST: 'code.acme.example' };
  const dir = mirror('https://code.acme.example', 'code.acme.example');
  const req = { paths: [{ path: 'src/theme.css' }] };
  await fillHistory(dir, req, { fetchImpl, env });
  assert.equal(commitsOf(dir, ['src/theme.css'])?.find((r) => r.sha === B)?.release ?? null, null, 'the request failed');
  assert.deepEqual(missing(dir, req)?.paths.map((x) => x.path), ['src/theme.css'], 'its release is still to read');
  down = false; gl.calls.length = 0;
  await fillHistory(dir, req, { fetchImpl, env });
  assert.ok(!gl.calls.some((c) => c.path === '/repository/commits?path=src/theme.css'), 'its commits are not listed again');
  assert.equal(commitsOf(dir, ['src/theme.css']).find((r) => r.sha === B).release, 'v1.2.0');
  assert.equal(missing(dir, req), null);
});

test('a commit read as in no release is asked again once a day, even while the mirror stays on one commit', async () => {
  // A release is tagged after the code was taken more often than not: a hotfix merged, then tagged. Asked once and
  // never again, its commits read as unreleased for good and the History page showed them with no release.
  const gl = standIn();
  const fetchImpl = async (url, init) => { const r = gl.answer(url, init.headers?.['PRIVATE-TOKEN'] ?? null); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
  const env = { GITLAB_TOKEN: 'secret', GITLAB_HOST: 'code.acme.example' };
  const dir = mirror('https://code.acme.example', 'code.acme.example');
  const req = { paths: [{ path: 'src/theme.css' }] };
  const t0 = Date.parse('2026-05-01T09:00:00Z');
  await fillHistory(dir, req, { fetchImpl, env, now: t0 });
  // As GitLab answered before B's release was tagged: in no release.
  const h = readHistory(dir); h.refs[B] = { release: null, mr: '12' }; writeFileSync(join(dir, HISTORY_FILE), JSON.stringify(h));
  assert.equal(missing(dir, req, readHistory(dir), t0 + 60 * 60 * 1000), null, 'within the day: nothing asked');
  const later = t0 + 25 * 60 * 60 * 1000;
  assert.deepEqual(missing(dir, req, readHistory(dir), later)?.paths.map((x) => x.path), ['src/theme.css'], 'a day on: asked again');
  gl.calls.length = 0;
  await fillHistory(dir, req, { fetchImpl, env, now: later });
  assert.ok(gl.calls.some((c) => c.path === `/repository/commits/${B}/refs`), 'its release asked again');
  assert.ok(!gl.calls.some((c) => c.path === `/repository/commits/${A}/refs`), 'never a commit whose release is known');
  assert.equal(commitsOf(dir, ['src/theme.css']).find((r) => r.sha === B).release, 'v1.2.0', 'the release tagged since');
});

test('whose token the engine reads GitLab with: asked once a day, kept, and never sent to a host it may not go to', async () => {
  let asked = 0, sentTo = null;
  const fetchImpl = async (url, init) => { asked++; sentTo = [url, init.headers?.['PRIVATE-TOKEN'] ?? null]; return { ok: true, status: 200, json: async () => ({ name: 'QA Lead', username: 'qa.lead' }) }; };
  const env = { GITLAB_TOKEN: 'secret', GITLAB_HOST: 'code.acme.example' };
  const dir = mirror('https://code.acme.example', 'code.acme.example');
  const t0 = Date.parse('2026-05-01T09:00:00Z');
  assert.equal(await tokenOwner(dir, { fetchImpl, env, now: t0 }), 'QA Lead');
  assert.deepEqual(sentTo, ['https://code.acme.example/api/v4/user', 'secret'], 'one read-only request, to its own host');
  assert.equal(await tokenOwner(dir, { fetchImpl, env, now: t0 + 60 * 60 * 1000 }), 'QA Lead', 'kept within the day');
  assert.equal(asked, 1);
  assert.equal(await tokenOwner(dir, { fetchImpl, env, offline: true, now: t0 + 3 * 24 * 60 * 60 * 1000 }), 'QA Lead', 'offline: the name kept');
  assert.equal(asked, 1);
  const other = mirror('https://code.acme.example', 'code.acme.example');
  assert.equal(await tokenOwner(other, { fetchImpl, env: { GITLAB_TOKEN: 'secret', GITLAB_HOST: 'elsewhere.example' }, now: t0 }), null, 'a host the token may not go to is never asked');
  assert.equal(asked, 1);
});

test('a record kept before releases were dated asks for the tags once, then never again', async () => {
  const gl = standIn();
  const fetchImpl = async (url, init) => { const r = gl.answer(url, init.headers?.['PRIVATE-TOKEN'] ?? null); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
  const env = { GITLAB_TOKEN: 'secret', GITLAB_HOST: 'code.acme.example' };
  const dir = mirror('https://code.acme.example', 'code.acme.example');
  const req = { paths: [{ path: 'src/Button.vue' }] };
  await fillHistory(dir, req, { fetchImpl, env });
  // As an older engine left it: the releases known, their days not.
  const h = readHistory(dir);
  h.refs[A] = { release: 'v1.0.0', mr: null }; h.refs[B] = { release: 'v9.9.9', mr: null }; delete h.tags;
  writeFileSync(join(dir, HISTORY_FILE), JSON.stringify(h));
  assert.notEqual(missing(dir, req), null, 'undated releases are asked for');
  const before = gl.calls.length;
  await fillHistory(dir, req, { fetchImpl, env });
  assert.deepEqual(gl.calls.slice(before).map((c) => c.path), ['/repository/tags'], 'one list of tags, nothing else');
  assert.deepEqual(readHistory(dir).tags, { 'v1.10.0': '2026-04-01T10:00:00Z', 'v1.2.0': '2026-02-10T09:00:00Z', 'v1.0.0': '2026-01-01T10:00:00Z', 'v9.9.9': null });
  assert.equal(missing(dir, req), null, 'a tag GitLab does not list is kept as unknown, not asked every run');
});

test('a release log: every commit of each of the last releases, whatever it changed, merges left out, asked once', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    const u = new URL(url), p = u.pathname.replace(/^\/api\/v4\/projects\/[^/]+/, '');
    calls.push(p + (u.searchParams.get('from') ? `?${u.searchParams.get('from')}..${u.searchParams.get('to')}` : ''));
    const body = p === '/repository/tags' ? [{ name: 'v1.1.0', created_at: '2026-03-02T09:00:00Z' }, { name: 'v1.0.0', created_at: null, commit: { committed_date: '2026-01-02T09:00:00Z' } }, { name: 'nightly', created_at: null }]
      : p === '/repository/compare' && u.searchParams.get('from') === 'v1.0.0' ? { commits: [commit(B, '#41 - tile caption wraps', '2026-02-01T10:00:00Z'), commit(NEXT, 'Merge branch x', '2026-03-01T10:00:00Z', 2), commit(C, 'Versioning', '2026-03-01T11:00:00Z')] }
      : p === '/repository/compare' ? { commits: [commit(HEAD, '#42 - network retries', '2026-03-05T10:00:00Z')] }
      : p === '/repository/commits' ? [commit(A, 'First', '2026-01-01T10:00:00Z')] : null;
    return body ? { ok: true, status: 200, json: async () => body } : { ok: false, status: 404, json: async () => ({}) };
  };
  const dir = mirror('https://code.acme.example', 'code.acme.example');
  await fillHistory(dir, { releases: 5 }, { fetchImpl, env: {} });
  const log = releaseLogOf(dir, { releases: 5 });
  assert.deepEqual(log.map((g) => [g.release, g.releasedAt, g.commits.map((c) => c.subject)]), [
    [null, null, ['#42 - network retries']],
    ['v1.1.0', '2026-03-02T09:00:00Z', ['Versioning', '#41 - tile caption wraps']],
    ['v1.0.0', '2026-01-02T09:00:00Z', ['First']],
  ]);
  const before = calls.length;
  assert.equal(missing(dir, { releases: 5 }), null, 'all of it kept for this commit');
  await fillHistory(dir, { releases: 5 }, { fetchImpl, env: {} });
  assert.equal(calls.length, before, 'nothing asked again');
});
