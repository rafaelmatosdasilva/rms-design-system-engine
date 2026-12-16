// stores.mjs - where each part of the engine's files lives, and whether this person may write it there: GitLab answers,
// never the setup. A fake GitLab for an invented company (Acme): a token's role in a project, a protected branch, a
// branch that moves.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { placeOf, storesOf, writeAccess, forgetAccess, pullStore, pushStore, pullOnRun, localFiles, accessLines, gitStoreFiles, gitPlaceOf, gitStorePush, lastWriterOf } from '../lib/stores.mjs';
import { execFileSync } from 'node:child_process';
import { mayWrite } from '../lib/intent-changes.mjs';
import { tempDir } from './helpers.mjs';

const HOST = 'gitlab.acme.test';
const env = { GITLAB_TOKEN: 'read-token', GITLAB_WRITE_TOKEN: 'write-token', GITLAB_HOST: HOST };
const LINK = `https://${HOST}/design/snapshots`;

// One project, its branches and files; each token's role in it.
// readOnly: tokens whose user has a role but which may only read (their scopes).
// noRepoRead: tokens whose scopes do not reach the repository, so listing its files is refused though the role allows it.
// treeMissing: the path is not in the store yet, as a first write finds it.
// maxBytes: the most content one commit may carry; a larger one is turned down (413), as a gateway does.
function fakeGitlab({ roles = { 'read-token': 20, 'write-token': 30 }, readOnly = [], noRepoRead = [], treeMissing = false, branch = { name: 'main', can_push: true }, files = {}, maxBytes = Infinity } = {}) {
  let n = 1;
  const g = { head: 'a'.repeat(40), files: { ...files }, calls: [], mrs: [], branches: { [branch.name]: true } };
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, arrayBuffer: async () => { const b = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
  const base = `https://${HOST}/api/v4/projects/${encodeURIComponent('design/snapshots')}`;
  g.get = async (url, { headers = {} } = {}) => {
    g.calls.push(['GET', url, headers['PRIVATE-TOKEN'] ?? null]);
    const level = roles[headers['PRIVATE-TOKEN']];
    if (level == null) return res(404, { message: '404 Project Not Found' });
    if (!url.startsWith(base)) return res(404, {});
    const u = new URL(url), path = decodeURIComponent(url.slice(base.length).split('?')[0]);
    if (path === '') return res(200, { default_branch: branch.name, permissions: { project_access: { access_level: level }, group_access: null } });
    if (path.startsWith('/repository/branches/')) return path.endsWith(branch.name) ? res(200, { name: branch.name, can_push: level >= 30 && branch.can_push, protected: !branch.can_push }) : res(404, {});
    if (path.startsWith('/repository/commits/')) return res(200, { id: g.head, title: g.title ?? null });
    if (path === '/repository/tree') {
      if (noRepoRead.includes(headers['PRIVATE-TOKEN'])) return res(403, { error: 'insufficient_granular_scope', error_description: 'Access denied: This operation requires a fine-grained personal access token with the following project permissions: [Repository: Read].' });
      if (treeMissing) return res(404, { message: '404 Tree Not Found' });
      const pre = u.searchParams.get('path');
      return res(200, Object.keys(g.files).filter((f) => !pre || f.startsWith(pre + '/')).map((f) => ({ type: 'blob', path: f })));
    }
    const raw = /^\/repository\/files\/(.+)\/raw$/.exec(path);
    if (raw) return g.files[raw[1]] != null ? res(200, g.files[raw[1]]) : res(404, {});
    return res(404, {});
  };
  g.send = async (url, { method, headers = {}, body } = {}) => {
    g.calls.push([method, url, headers['PRIVATE-TOKEN'] ?? null, body]);
    const level = roles[headers['PRIVATE-TOKEN']] ?? 0;
    const path = url.slice(base.length).split('?')[0];
    if (level < 30 || readOnly.includes(headers['PRIVATE-TOKEN'])) return res(403, { error: 'insufficient_granular_scope', error_description: 'Access denied: needs Repository: Write' });
    if (path === '/repository/commits' && !body?.branch) return res(400, { error: 'branch is missing' });
    if (path === '/repository/branches') { g.branches[new URL(url).searchParams.get('branch')] = true; return res(201, {}); }
    if (path === '/repository/commits') {
      if (body.branch === branch.name && !branch.can_push) return res(403, { message: 'protected' });
      if (body.actions.reduce((t, a) => t + String(a.content ?? '').length, 0) > maxBytes) return res(413, { message: 'Request Entity Too Large' });
      for (const a of body.actions) if (a.action === 'delete') delete g.files[a.file_path]; else g.files[a.file_path] = Buffer.from(a.content, 'base64').toString('utf8');
      if (body.branch === branch.name) { g.head = String(++n).padStart(40, '0'); g.title = String(body.commit_message ?? '').split('\n')[0]; }
      return res(201, { id: g.head, web_url: `https://${HOST}/design/snapshots/-/commit/${g.head}` });
    }
    if (path === '/merge_requests') { g.mrs.push(body); return res(201, { web_url: `https://${HOST}/design/snapshots/-/merge_requests/${g.mrs.length}` }); }
    return res(404, {});
  };
  g.http = { get: g.get, send: g.send };
  // What could change something: every request but a read and the empty commit that asks whether a token may write.
  g.writes = () => g.calls.filter((c) => c[0] !== 'GET' && !(c[1].endsWith('/repository/commits') && !c[3]?.branch));
  g.probes = () => g.calls.filter((c) => c[0] === 'POST' && c[1].endsWith('/repository/commits') && !c[3]?.branch);
  return g;
}
const project = () => { const d = tempDir('stores-'); return d; };
const cfgWith = (stores) => ({ stores });
beforeEach(() => forgetAccess());

test('a place: a link or a folder alone, a branch from the link, nowhere', () => {
  assert.deepEqual(placeOf(`${LINK}/-/tree/release`), { gitlab: `${LINK}/-/tree/release`, branch: 'release', path: '', tokenEnv: null, writeTokenEnv: null });
  assert.deepEqual(placeOf('../shared'), { folder: '../shared', path: '' });
  assert.equal(placeOf('nowhere'), null);
  const s = storesOf({ stores: { snapshots: { read: LINK }, controlCenter: { read: null, write: { folder: 'public', path: '/guide/' } }, contracts: { read: LINK, write: null } }, intentLayer: { gitlab: `https://${HOST}/design/intent`, autoFix: 'commit' } });
  assert.equal(s.snapshots.write.gitlab, LINK, 'written where it is read, when not said');
  assert.equal(s.contracts.write, null);
  assert.equal(s.controlCenter.write.path, 'guide');
  assert.equal(s.intentLayer.read.gitlab, `https://${HOST}/design/intent`, 'the intent layer named the old way');
  assert.equal(s.intentLayer.mode, 'commit');
  assert.equal(s.decisions.read, null);
});

test('a run that sends nothing (--no-publish, --quick) writes to no store, even with the right to', async () => {
  const g = fakeGitlab({ roles: { 'read-token': 30, 'write-token': 30 } });
  const cfg = cfgWith({ snapshots: { read: LINK, write: LINK } });
  const r = await pushStore(project(), cfg, 'snapshots', new Map([['a11y-results.snapshot.json', '{}']]), 'm', { env, http: g.http, sendsNothing: true });
  assert.equal(r.ok, false);
  assert.match(r.line, /not sent: this run sends nothing/);
  assert.deepEqual(g.writes(), [], 'nothing was sent to GitLab');
  // The same setup, on a run that sends: written.
  const sent = await pushStore(project(), cfg, 'snapshots', new Map([['a11y-results.snapshot.json', '{}']]), 'm', { env, http: g.http, sendsNothing: false });
  assert.equal(sent.ok, true, sent.line);
});

test('a Reporter never writes, even when the setup names a write place', async () => {
  const g = fakeGitlab({ roles: { 'read-token': 20, 'write-token': 20 } });
  const ROOT = project();
  const cfg = cfgWith({ snapshots: { read: LINK, write: LINK } });
  const a = await writeAccess(ROOT, cfg, 'snapshots', { env, http: g.http });
  assert.equal(a.mode, null);
  assert.match(a.why, /Reporter on design\/snapshots; writing needs Developer/);
  const r = await pushStore(ROOT, cfg, 'snapshots', new Map([['figma-vars.snapshot.json', '{}']]), 'm', { env, http: g.http });
  assert.equal(r.ok, false);
  assert.match(r.line, /not sent: GitLab gives the token/);
  assert.deepEqual(g.writes(), [], 'nothing was sent to GitLab');
});

test('a Maintainer\'s token that may only read is read only: GitLab is asked with a commit of nothing', async () => {
  const g = fakeGitlab({ roles: { 'read-token': 40, 'write-token': 40 }, readOnly: ['write-token'] });
  const ROOT = project();
  const a = await writeAccess(ROOT, cfgWith({ snapshots: { read: LINK } }), 'snapshots', { env, http: g.http });
  assert.equal(a.mode, null);
  assert.match(a.why, /may only read design\/snapshots \(GitLab: Access denied/);
  assert.deepEqual(g.writes(), []);
  assert.deepEqual(g.probes().map((c) => c[3]), [{}], 'the only request that could write had nothing in it');
});

test('no write token: read only, and the line says which variable to add', async () => {
  const g = fakeGitlab();
  const a = await writeAccess(project(), cfgWith({ snapshots: { read: { gitlab: LINK, tokenEnv: 'ACME_SNAPSHOTS_TOKEN' } } }), 'snapshots', { env: { GITLAB_HOST: HOST }, http: g.http });
  assert.equal(a.mode, null);
  assert.match(a.why, /add ACME_SNAPSHOTS_TOKEN to \.env/);
});

test('a place\'s own write token: the pipeline\'s where it is set, else GITLAB_WRITE_TOKEN, else the one that reads', async () => {
  const g = fakeGitlab({ roles: { 'read-token': 30, 'write-token': 30, 'guide-token': 30 } });
  const cfg = cfgWith({ snapshots: { read: { gitlab: LINK, writeTokenEnv: 'ACME_GUIDE_TOKEN' } } });
  const sent = async (env) => { forgetAccess(); g.calls.length = 0; await pushStore(project(), cfg, 'snapshots', new Map([['figma-vars.snapshot.json', `{"n":${Math.random()}}`]]), 'm', { env, http: g.http }); return g.calls.filter((c) => c[0] === 'POST' && c[3]?.branch).map((c) => c[2]); };
  assert.deepEqual(await sent({ ...env, ACME_GUIDE_TOKEN: 'guide-token' }), ['guide-token'], 'the pipeline: its own token');
  assert.deepEqual(await sent(env), ['write-token'], 'a computer without it: GITLAB_WRITE_TOKEN');
  assert.deepEqual(await sent({ GITLAB_TOKEN: 'read-token', GITLAB_HOST: HOST }), ['read-token'], 'only one token: the person\'s own');
});

test('a protected branch this token cannot push: a merge request, never a commit on it', async () => {
  const g = fakeGitlab({ branch: { name: 'main', can_push: false } });
  const ROOT = project();
  const cfg = cfgWith({ snapshots: { read: LINK } });
  const r = await pushStore(ROOT, cfg, 'snapshots', new Map([['src/figma-vars.snapshot.json', '{"a":1}']]), 'Snapshots refreshed', { env, http: g.http });
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /merge request into main/);
  assert.equal(g.mrs.length, 1);
  assert.equal(g.mrs[0].target_branch, 'main');
  assert.ok(!g.writes().some((c) => c[0] === 'POST' && c[3]?.branch === 'main'), 'no commit on main');
  assert.equal(await (await mayWrite(ROOT, { stores: { intentLayer: { read: LINK } } }, 'commit', { env, http: g.http })).ok, false, 'the intent layer is not committed there either');
});

test('a store that will not list its files is not taken for empty: nothing is sent, and the line says which permission is missing', async () => {
  const g = fakeGitlab({ noRepoRead: ['write-token', 'read-token'], files: { 'snaps/src/figma-vars.snapshot.json': '{"old":1}' } });
  const cfg = cfgWith({ snapshots: { read: { gitlab: LINK, path: 'snaps' } } });
  const r = await pushStore(project(), cfg, 'snapshots', new Map([['src/figma-vars.snapshot.json', '{"new":1}']]), 'Snapshots refreshed', { env, http: g.http });
  assert.equal(r.ok, false, r.line);
  assert.match(r.line, /would not list the files it holds/);
  assert.match(r.line, /GITLAB_WRITE_TOKEN must be allowed to read the repository/);
  assert.ok(!g.writes().some((c) => c[3]?.branch), 'not one file committed');
  assert.equal(g.files['snaps/src/figma-vars.snapshot.json'], '{"old":1}', 'the store is left as it was');
});

test('a path the store has not got yet is empty for real: every file is created', async () => {
  const g = fakeGitlab({ treeMissing: true });
  const cfg = cfgWith({ snapshots: { read: { gitlab: LINK, path: 'snaps' } } });
  const r = await pushStore(project(), cfg, 'snapshots', new Map([['src/figma-vars.snapshot.json', '{"a":1}']]), 'Snapshots refreshed', { env, http: g.http });
  assert.equal(r.ok, true, r.line);
  const commit = g.writes().find((c) => c[1].endsWith('/repository/commits') && c[3]?.branch);
  assert.deepEqual(commit[3].actions.map((a) => [a.action, a.file_path]), [['create', 'snaps/src/figma-vars.snapshot.json']]);
});

test('Developer on a branch it may push: one commit, files created or updated', async () => {
  const g = fakeGitlab({ files: { 'snaps/src/figma-vars.snapshot.json': '{"old":1}' } });
  const ROOT = project();
  const cfg = cfgWith({ snapshots: { read: { gitlab: LINK, path: 'snaps' } } });
  const r = await pushStore(ROOT, cfg, 'snapshots', new Map([['src/figma-vars.snapshot.json', '{"new":1}'], ['src/figma-structure.snapshot.json', '{}'], ['.env', 'X=1']]), 'Snapshots refreshed', { env, http: g.http });
  assert.equal(r.ok, true, r.line);
  const commit = g.writes().find((c) => c[1].endsWith('/repository/commits'));
  assert.equal(commit[2], 'write-token', 'written with the write token');
  assert.deepEqual(commit[3].actions.map((a) => [a.action, a.file_path]), [['update', 'snaps/src/figma-vars.snapshot.json'], ['create', 'snaps/src/figma-structure.snapshot.json']], 'a file that is not a snapshot is never sent');
  assert.equal(g.files['snaps/src/figma-vars.snapshot.json'], '{"new":1}');
  assert.equal((await mayWrite(ROOT, { stores: { intentLayer: { read: LINK } } }, 'commit', { env, http: g.http })).ok, true);
});

test('read from the store: only its kind of file, a change made here is kept, and a moved branch refuses a write', async () => {
  const g = fakeGitlab({ files: { 'src/figma-vars.snapshot.json': '{"v":1}', '.env': 'GITLAB_TOKEN=x', 'notes.md': 'hi' } });
  const ROOT = project();
  const cfg = cfgWith({ snapshots: { read: LINK } });
  const r1 = await pullStore(ROOT, cfg, 'snapshots', { env, http: g.http });
  assert.deepEqual(r1.written, ['src/figma-vars.snapshot.json']);
  assert.ok(!existsSync(join(ROOT, '.env')) && !existsSync(join(ROOT, 'notes.md')), 'only snapshots come in');
  assert.deepEqual((await pullStore(ROOT, cfg, 'snapshots', { env, http: g.http })).written, [], 'the same commit is not read again');
  // Changed here, and then in the store: this computer's is kept.
  writeFileSync(join(ROOT, 'src/figma-vars.snapshot.json'), '{"v":"mine"}');
  g.files['src/figma-vars.snapshot.json'] = '{"v":2}'; g.head = 'b'.repeat(40);
  const r2 = await pullStore(ROOT, cfg, 'snapshots', { env, http: g.http });
  assert.deepEqual(r2.kept, ['src/figma-vars.snapshot.json']);
  assert.equal(readFileSync(join(ROOT, 'src/figma-vars.snapshot.json'), 'utf8'), '{"v":"mine"}');
  // Someone else writes after this run read it: sending now is refused.
  g.head = 'c'.repeat(40);
  const r3 = await pushStore(ROOT, cfg, 'snapshots', localFiles(ROOT, cfg, 'snapshots'), 'm', { env, http: g.http });
  assert.equal(r3.ok, false);
  assert.match(r3.line, /moved since it was read/);
  assert.ok(!g.writes().length);
});

test('read from the store: a file changed here and there is decided by what each copy was built from', async () => {
  const snap = (v, read) => JSON.stringify({ v, ...(read ? { _built: { code: null, figma: null, figmaRead: read, engine: null, at: read } } : {}) });
  const F = { older: 'src/figma-vars.snapshot.json', newer: 'src/figma-structure.snapshot.json', loose: 'src/figma-icons.snapshot.json' };
  const g = fakeGitlab({ files: { [F.older]: snap(1, '2026-10-20T10:00:00Z'), [F.newer]: snap(1, '2026-10-20T10:00:00Z'), [F.loose]: snap(1) } });
  const ROOT = project();
  const cfg = cfgWith({ snapshots: { read: LINK } });
  await pullStore(ROOT, cfg, 'snapshots', { env, http: g.http });
  // Both sides read Figma again: here once before the store's read, once after; a third with no stamps.
  writeFileSync(join(ROOT, F.older), snap('mine', '2026-10-21T09:00:00Z'));
  writeFileSync(join(ROOT, F.newer), snap('mine', '2026-10-23T09:00:00Z'));
  writeFileSync(join(ROOT, F.loose), snap('mine'));
  Object.assign(g.files, { [F.older]: snap('theirs', '2026-10-22T09:00:00Z'), [F.newer]: snap('theirs', '2026-10-22T09:00:00Z'), [F.loose]: snap('theirs') });
  g.head = 'f'.repeat(40);
  const r = await pullStore(ROOT, cfg, 'snapshots', { env, http: g.http });
  assert.deepEqual(r.written, [F.older]);
  assert.equal(JSON.parse(readFileSync(join(ROOT, F.older), 'utf8')).v, 'theirs', 'the store read Figma later: taken');
  assert.equal(JSON.parse(readFileSync(join(ROOT, F.newer), 'utf8')).v, 'mine', 'this computer read it later: kept');
  assert.equal(JSON.parse(readFileSync(join(ROOT, F.loose), 'utf8')).v, 'mine', 'no stamps to order them: kept, as before');
  assert.match(r.line, /figma-vars\.snapshot\.json over this computer's, built from older inputs/);
  assert.match(r.line, /figma-structure\.snapshot\.json changed here and in .*: this computer's kept, built from newer inputs/);
  assert.match(r.line, /figma-icons\.snapshot\.json changed here and in .*, from inputs that cannot be ordered: this computer's kept/);
});

test('two runs write one store: each file merged, the copy built from newer inputs kept, one that cannot be ordered held', async () => {
  const stamp = (figma) => ({ code: null, figma, figmaRead: null, engine: null, at: '2026-10-29T10:00:00Z' });
  const snap = (v, figma) => JSON.stringify({ v, ...(figma ? { _built: stamp(figma) } : {}) });
  const F = { only: 'src/figma-vars.snapshot.json', theirs: 'src/figma-icons.snapshot.json', older: 'src/figma-structure.snapshot.json', newer: 'src/figma-props.snapshot.json', loose: 'src/figma-examples.snapshot.json' };
  const read = { [F.only]: snap(1, '5'), [F.theirs]: snap(1, '5'), [F.older]: snap(1, '5'), [F.newer]: snap(1, '5'), [F.loose]: snap(1) };
  const g = fakeGitlab({ files: { ...read } });
  const ROOT = project();
  const cfg = cfgWith({ snapshots: { read: LINK } });
  await pullStore(ROOT, cfg, 'snapshots', { env, http: g.http });
  // This run changes four of them; meanwhile another run writes the store (the branch moves).
  const mine = { [F.only]: snap('mine', '6'), [F.older]: snap('mine', '6'), [F.newer]: snap('mine', '8'), [F.loose]: snap('mine') };
  for (const [rel, text] of Object.entries(mine)) writeFileSync(join(ROOT, rel), text);
  Object.assign(g.files, { [F.theirs]: snap('theirs', '7'), [F.older]: snap('theirs', '7'), [F.newer]: snap('theirs', '7'), [F.loose]: snap('theirs') });
  g.head = 'd'.repeat(40);
  const r = await pushStore(ROOT, cfg, 'snapshots', localFiles(ROOT, cfg, 'snapshots'), 'm', { env, http: g.http, force: false });
  assert.equal(r.ok, true, r.line);
  const commit = g.writes().find((c) => c[1].endsWith('/repository/commits'));
  assert.deepEqual(commit[3].actions.map((x) => x.file_path).sort(), [F.newer, F.only].sort(), 'only what this run changed alone, and what it built from newer inputs');
  assert.equal(JSON.parse(g.files[F.older]).v, 'theirs', 'built from an older Figma version than the store\'s: the store\'s kept');
  assert.equal(JSON.parse(readFileSync(join(ROOT, F.older), 'utf8')).v, 'theirs', '... and taken here');
  assert.equal(JSON.parse(readFileSync(join(ROOT, F.theirs), 'utf8')).v, 'theirs', 'changed only in the store: taken here');
  assert.equal(JSON.parse(g.files[F.loose]).v, 'theirs', 'no stamps to order them: held, neither overwritten');
  assert.equal(JSON.parse(readFileSync(join(ROOT, F.loose), 'utf8')).v, 'mine');
  assert.match(r.line, /had moved since it was read/);
  assert.match(r.line, /figma-structure\.snapshot\.json kept as the store has it, built from newer inputs \(Figma version 6 is older than the Figma version 7/);
  assert.match(r.line, /figma-examples\.snapshot\.json held/);
  // The one held, sent on purpose.
  g.head = 'e'.repeat(40);
  const forced = await pushStore(ROOT, cfg, 'snapshots', new Map([[F.loose, readFileSync(join(ROOT, F.loose))]]), 'm', { env, http: g.http, force: true });
  assert.equal(forced.ok, true, forced.line);
  assert.equal(JSON.parse(g.files[F.loose]).v, 'mine');
});

test('a folder store: read and written on this computer; the lines say what each person may do', async () => {
  const ROOT = project(), shared = project();
  mkdirSync(join(shared, 'team'), { recursive: true });
  writeFileSync(join(shared, 'team', 'design-system-engine-kept.json'), '[]');
  const cfg = cfgWith({ decisions: { read: { folder: shared, path: 'team' } }, controlCenter: { write: { folder: join(shared, 'site') } }, snapshots: { read: LINK, write: null } });
  assert.deepEqual((await pullStore(ROOT, cfg, 'kept')).written, ['design-system-engine-kept.json'], 'kept with the decisions: the setup names no place of their own');
  writeFileSync(join(ROOT, 'design-system-engine-kept.json'), '[{"reason":"brand"}]');
  const sent = await pushStore(ROOT, cfg, 'kept', localFiles(ROOT, cfg, 'kept'), 'm');
  assert.equal(sent.ok, true);
  assert.equal(readFileSync(join(shared, 'team', 'design-system-engine-kept.json'), 'utf8'), '[{"reason":"brand"}]');
  const lines = (await accessLines(ROOT, cfg, { env, offline: true })).join('\n');
  assert.match(lines, /Snapshots: lives in design\/snapshots; you can only read it: this setup reads snapshots from design\/snapshots and writes it nowhere/);
  assert.match(lines, /Control center: lives in the folder .*site; you can change it/);
});

test('the differences kept on purpose are a part of their own, kept with the decisions when the setup names no place', () => {
  const both = storesOf({ stores: { decisions: { read: LINK, }, kept: { read: { gitlab: `https://${HOST}/design/intent`, path: 'decisions' } } } });
  assert.equal(both.kept.read.path, 'decisions');
  assert.equal(both.decisions.read.gitlab, LINK);
  assert.equal(storesOf({ stores: { decisions: { read: LINK } } }).kept.read.gitlab, LINK);
  const ROOT = project();
  writeFileSync(join(ROOT, 'design-system-engine-kept.json'), '{}');
  writeFileSync(join(ROOT, 'design-system-engine-checked.json'), '{}');
  assert.deepEqual([...localFiles(ROOT, {}, 'kept').keys()], ['design-system-engine-kept.json']);
  assert.deepEqual([...localFiles(ROOT, {}, 'decisions').keys()], ['design-system-engine-checked.json']);
});

test('publishing the control center sends the page and what it links to, never the rest of its folder', async () => {
  const { pageFiles } = await import('../lib/stores.mjs');
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const d = tempDir('cc-pub-');
  mkdirSync(join(d, 'img'));
  writeFileSync(join(d, 'index.html'), '<a href="chip.html#top">Chip</a><img src="img/logo.svg"><a href="https://acme.example/x.html">x</a><a href="#status">s</a>');
  writeFileSync(join(d, 'chip.html'), '<img src="img/logo.svg"><a href="index.html">back</a>');
  writeFileSync(join(d, 'img', 'logo.svg'), '<svg/>');
  writeFileSync(join(d, 'my.theme.json'), '{}');
  writeFileSync(join(d, 'notes.txt'), 'mine');
  assert.deepEqual([...pageFiles(join(d, 'index.html')).keys()].sort(), ['chip.html', 'img/logo.svg', 'index.html']);
});

test('the team\'s themes: read into the engine\'s own folder, never the project\'s; only theme files go either way', async () => {
  const { THEMES_DIR } = await import('../lib/stores.mjs');
  const ROOT = project(), shared = project();
  mkdirSync(join(shared, 'themes', 'acme'), { recursive: true });
  writeFileSync(join(shared, 'themes', 'ocean.theme.json'), '{"id":"t1","name":"Ocean"}');
  writeFileSync(join(shared, 'themes', 'acme', 'old.theme.json'), '{"id":"t9","name":"Old"}');   // a folder of its own: not this store's
  writeFileSync(join(shared, 'themes', 'notes.md'), 'not a theme');
  const cfg = cfgWith({ themes: { read: { folder: shared, path: 'themes' }, write: { folder: shared, path: 'themes' } } });
  assert.deepEqual((await pullStore(ROOT, cfg, 'themes')).written, ['ocean.theme.json']);
  assert.ok(existsSync(join(ROOT, THEMES_DIR, 'ocean.theme.json')));
  assert.equal(existsSync(join(ROOT, 'ocean.theme.json')), false, 'nothing in the project folder');
  const sent = await pushStore(ROOT, cfg, 'themes', new Map([['sunset.theme.json', Buffer.from('{"id":"t2","name":"Sunset"}')], ['.env', Buffer.from('X=1')]]), 'm');
  assert.equal(sent.ok, true);
  assert.ok(existsSync(join(shared, 'themes', 'sunset.theme.json')));
  assert.equal(existsSync(join(shared, 'themes', '.env')), false, 'only theme files are sent');
});

test('a control center build shares the themes the store lacks, or holds older; a colleague\'s newer one is kept', async () => {
  const { themesToShare, THEMES_DIR } = await import('../lib/stores.mjs');
  const ROOT = project(), mine = project();
  mkdirSync(join(ROOT, THEMES_DIR), { recursive: true });
  writeFileSync(join(ROOT, THEMES_DIR, 'ocean.theme.json'), '{"id":"t1","name":"Ocean","changed":"2026-02-01"}');
  writeFileSync(join(ROOT, THEMES_DIR, 'sand.theme.json'), '{"id":"t3","name":"Sand","changed":"2026-01-01"}');
  writeFileSync(join(mine, 'ocean.theme.json'), '{"id":"t1","name":"Ocean","changed":"2026-01-15"}');   // older than the store's: kept there
  writeFileSync(join(mine, 'sand.theme.json'), '{"id":"t3","name":"Sand","changed":"2026-03-01"}');    // newer: sent
  writeFileSync(join(mine, 'sunset.theme.json'), '{"id":"t2","name":"Sunset"}');                       // new: sent
  writeFileSync(join(mine, 'notes.json'), '{"a":1}');                                                  // not a theme
  assert.deepEqual([...themesToShare(ROOT, [mine], 'acme').keys()].sort(), ['sand.theme.json', 'sunset.theme.json']);
});

// ── Reading a store with the person's own git access, for a computer with no token ──────────────────────────────
// A real repository, read the real way: git init, fetch, ls-tree and cat-file, with only the address swapped for a
// local one. What is proved is the reading and the parsing, which is where this can go wrong.
test('no token: a store is read with the person\'s own git access, under its path, and git is never asked for a password', () => {
  const home = tempDir('git-store-home-');
  const src = tempDir('git-store-src-');
  const run = (args, o = {}) => execFileSync('git', args, { cwd: src, stdio: ['pipe', 'pipe', 'ignore'], ...o });
  run(['init', '-q', '-b', 'main']);
  run(['config', 'user.email', 'demo@example.com']); run(['config', 'user.name', 'Demo']);
  mkdirSync(join(src, 'snapshots'), { recursive: true });
  writeFileSync(join(src, 'snapshots', 'figma-vars.snapshot.json'), '{"a":1}\n');
  writeFileSync(join(src, 'snapshots', 'deep-x.snapshot.json'), '{"b":2}\n');
  writeFileSync(join(src, 'README.md'), 'outside the path\n');
  run(['add', '-A']); run(['commit', '-qm', 'one']);

  // Every address the reader tries resolves to this repository; everything else is the real git.
  const asked = [];
  const git = (args, input) => {
    asked.push(args);
    return execFileSync('git', args.map((a) => (/^(git@|https?:\/\/)/.test(a) ? src : a)), { input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'ignore'] });
  };
  const p = { host: 'gitlab.example.com', path: 'team/design', origin: 'https://gitlab.example.com' };
  const got = gitStoreFiles(p, { branch: 'main', path: 'snapshots' }, { git, home });
  assert.ok(got, 'the store was read');
  assert.match(got.sha, /^[0-9a-f]{40}$/);
  assert.deepEqual([...got.files.keys()].sort(), ['deep-x.snapshot.json', 'figma-vars.snapshot.json']);
  assert.equal(String(got.files.get('figma-vars.snapshot.json')), '{"a":1}\n');   // the file itself, not its listing
  assert.equal(got.files.has('README.md'), false, 'only what the place\'s path holds');

  // The mirror is kept per repository, so a second run fetches only what moved.
  assert.ok(existsSync(join(home, '.cache', 'rms-engine', 'git', 'gitlab.example.com', 'team-design.git', 'HEAD')));
  // SSH is tried first: it is the access a person already has.
  assert.match(asked.find((a) => a.includes('fetch')).join(' '), /git@gitlab\.example\.com:team\/design\.git/);

  // Nothing reachable: null, so the run falls back to what it always said instead of hanging on a password prompt.
  assert.equal(gitStoreFiles(p, { branch: 'main', path: '' }, { git: () => { throw new Error('no'); }, home }), null);
});

// ── Who ran it ──────────────────────────────────────────────────────────────────────────────────────────────────
test('a commit says whose run made it; a checkout with no identity of its own sends no author', async () => {
  const g = fakeGitlab();
  const dir = project();
  const cfg = cfgWith({ snapshots: { read: LINK } });
  const files = new Map([['figma-vars.snapshot.json', '{"a":1}']]);

  await pushStore(dir, cfg, 'snapshots', files, 'Snapshots', { env, http: g.http, runBy: { name: 'Acme Runner', email: 'runner@example.com' } });
  const body = g.calls.find((c) => c[0] === 'POST' && c[1].endsWith('/repository/commits') && c[3]?.branch)?.[3];
  assert.equal(body.author_name, 'Acme Runner');
  assert.equal(body.author_email, 'runner@example.com');

  // Nobody to name (a checkout with no git identity of its own, a pipeline's): the commit goes as it always did, as
  // the token's owner. Said here rather than left to this computer's git settings, which differ from machine to
  // machine and would make this test read them instead of the engine.
  forgetAccess();
  const g2 = fakeGitlab();
  await pushStore(project(), cfg, 'snapshots', new Map([['figma-vars.snapshot.json', '{"b":2}']]), 'Snapshots', { env, http: g2.http, runBy: null });
  const body2 = g2.calls.find((c) => c[0] === 'POST' && c[1].endsWith('/repository/commits') && c[3]?.branch)?.[3];
  assert.equal('author_name' in body2, false, JSON.stringify(body2 && Object.keys(body2)));

  // In a pipeline, who started it is who ran it. A schedule has nobody behind it: GitLab names the schedule's owner,
  // who did nothing that night, so the commit carries no author and says the schedule made it, for History to read.
  const inPipeline = async (source) => {
    forgetAccess();
    const g3 = fakeGitlab();
    const ci = { ...env, GITLAB_CI: 'true', CI_PIPELINE_SOURCE: source, GITLAB_USER_NAME: 'Wombat', GITLAB_USER_EMAIL: 'ben@example.com' };
    await pushStore(project(), cfg, 'snapshots', new Map([['figma-vars.snapshot.json', `{"${source}":1}`]]), 'Snapshots', { env: ci, http: g3.http });
    return g3.calls.find((c) => c[0] === 'POST' && c[1].endsWith('/repository/commits') && c[3]?.branch)?.[3];
  };
  const pushed = await inPipeline('push');
  assert.deepEqual([pushed.author_name, pushed.author_email, pushed.commit_message], ['Wombat', 'ben@example.com', 'Snapshots'], 'who pushed, with no trailer');
  const scheduled = await inPipeline('schedule');
  assert.equal('author_name' in scheduled, false, 'never the schedule\'s owner');
  assert.equal(scheduled.commit_message, 'Snapshots\n\nRun-by: schedule');
  assert.equal('author_email' in body2, false);
});

// ── A store on GitHub ───────────────────────────────────────────────────────────────────────────────────────────
test('a store on GitHub is read and written with git, the same way as one on GitLab', async () => {
  // The link a person pastes, in the shapes GitHub and GitLab give them.
  assert.deepEqual(gitPlaceOf({ github: 'https://github.com/acme/design-store' }), { host: 'github.com', path: 'acme/design-store', origin: 'https://github.com' });
  assert.deepEqual(gitPlaceOf({ github: 'https://github.com/acme/design-store/tree/main/snapshots' }), { host: 'github.com', path: 'acme/design-store', origin: 'https://github.com' });
  assert.deepEqual(gitPlaceOf({ gitlab: 'https://gitlab.acme.test/team/design/-/blob/main/x.json' }), { host: 'gitlab.acme.test', path: 'team/design', origin: 'https://gitlab.acme.test' });
  assert.equal(gitPlaceOf({ github: 'https://github.com/acme' }), null, 'an owner is not a repository');
  assert.equal(gitPlaceOf({ github: 'not a link' }), null);

  const dir = project();
  const cfg = cfgWith({ snapshots: { read: { github: 'https://github.com/acme/design-store' }, write: { github: 'https://github.com/acme/design-store' } } });
  const gitStore = (p, place) => {
    assert.equal(p.host, 'github.com');
    assert.equal(p.path, 'acme/design-store');
    return { sha: 'b'.repeat(40), files: new Map([['figma-vars.snapshot.json', Buffer.from('{"a":1}')]]) };
  };
  const r = await pullStore(dir, cfg, 'snapshots', { env, gitStore });
  assert.deepEqual(r.written, ['figma-vars.snapshot.json']);
  assert.equal(readFileSync(join(dir, 'figma-vars.snapshot.json'), 'utf8'), '{"a":1}');

  // Nothing reachable: said in one line, never thrown at the run.
  forgetAccess();
  const none = await pullStore(project(), cfg, 'snapshots', { env, gitStore: () => null });
  assert.match(none.line, /git could not reach it with this computer's own access/);

  // Writing to GitHub: the same git the reading uses, with no token and no second API. Reachable, so it is offered.
  forgetAccess();
  const pushed = [];
  const w = await pushStore(project(), cfg, 'snapshots', new Map([['figma-vars.snapshot.json', '{"a":1}']]), 'Snapshots', {
    env, gitStore, // What reaches it is the pairs pushStore filtered, not a Map: taking .keys() of those gives indices.
    gitPushStore: (gp, place, files) => { pushed.push([gp.host, [...files].map(([rel]) => rel)]); return { ok: true, sha: 'c'.repeat(40) }; },
  });
  assert.equal(w.ok, true, w.line);
  assert.deepEqual(pushed, [['github.com', ['figma-vars.snapshot.json']]]);
  assert.match(w.line, /with your own git access/);

  // Unreachable: said in one line, never pretended.
  forgetAccess();
  const no = await pushStore(project(), cfg, 'snapshots', new Map([['figma-vars.snapshot.json', '{"a":1}']]), 'Snapshots', { env, gitStore: () => null });
  assert.equal(no.ok, false);
  assert.match(no.line, /git could not reach it/);
});

test('publishing the control center again removes the files an earlier page linked, never one a page there still links', async () => {
  const { pageFiles } = await import('../lib/stores.mjs');
  const { writeControlCenter } = await import('../lib/control-center-files.mjs');
  const page = (n) => `<!--cc-file:control-center-->\n<style>.a{}</style>\n<script type="application/json" id="cc-data">{"n":${n}}</script>`;
  const d = project();
  writeControlCenter(join(d, 'index.html'), page(1));
  const old = [...pageFiles(join(d, 'index.html')).keys()].find((f) => /\.data\./.test(f));
  // The store: the last build's page and data, a page of one component still linking its own, and a file of the team's.
  const g = fakeGitlab({ files: { 'cc/index.html': '<script src="' + old + '"></script>', ['cc/' + old]: 'x', 'cc/index.data.0123456789.js': 'beside the page, as builds once wrote it', 'cc/chip.html': '<script src="chip.data.0123456789.js"></script>', 'cc/chip.data.0123456789.js': 'y', 'cc/notes.txt': 'mine' } });
  writeControlCenter(join(d, 'index.html'), page(2));
  const files = pageFiles(join(d, 'index.html'));
  const r = await pushStore(project(), cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }), 'controlCenter', files, 'Control center', { env, http: g.http });
  assert.equal(r.ok, true, r.line);
  assert.ok('cc/' + old in g.files, 'the last build\'s data stays one send longer, for a tab still open on it');
  assert.ok(!('cc/index.data.0123456789.js' in g.files), 'one an older build left beside the page is removed');
  writeControlCenter(join(d, 'index.html'), page(3));
  assert.equal((await pushStore(project(), cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }), 'controlCenter', pageFiles(join(d, 'index.html')), 'Control center', { env, http: g.http })).ok, true);
  assert.ok(!('cc/' + old in g.files), 'and removed by the send after');
  for (const f of ['cc/chip.data.0123456789.js', 'cc/notes.txt', 'cc/chip.html', ...[...files.keys()].map((k) => 'cc/' + k)]) assert.ok(f in g.files, f);
  // A folder store too.
  const dir = project(), cfg = cfgWith({ controlCenter: { write: { folder: dir } } });
  mkdirSync(join(dir, 'assets')); writeFileSync(join(dir, old), 'x'); writeFileSync(join(dir, 'notes.txt'), 'mine');
  assert.equal((await pushStore(project(), cfg, 'controlCenter', files, 'Control center')).ok, true);
  assert.ok(!existsSync(join(dir, old)) && existsSync(join(dir, 'notes.txt')) && existsSync(join(dir, 'index.html')));
});

test('publishing the control center again removes a picture its last data named, never one another page\'s data still names', async () => {
  const { pageFiles } = await import('../lib/stores.mjs');
  const { writeControlCenter } = await import('../lib/control-center-files.mjs');
  const pic = (seed) => `data:image/png;base64,${Buffer.alloc(3000, seed).toString('base64')}`;
  const page = (seed) => `<!--cc-file:control-center-->\n<style>.a{}</style>\n<script type="application/json" id="cc-data">{"shot":"${pic(seed)}"}</script>`;
  const d = project();
  writeControlCenter(join(d, 'index.html'), page(1));
  const before = [...pageFiles(join(d, 'index.html')).keys()];
  const oldData = before.find((f) => /\.data\./.test(f)), oldPic = before.find((f) => f.startsWith('assets/img/'));
  writeControlCenter(join(d, 'chip.html'), page(2));
  const chip = [...pageFiles(join(d, 'chip.html')).keys()], chipData = chip.find((f) => /\.data\./.test(f)), chipPic = chip.find((f) => f.startsWith('assets/img/'));
  const at = (files) => Object.fromEntries(files.map((f) => ['cc/' + f, readFileSync(join(d, f), 'latin1')]));
  // The store: the last build's page, its data and picture, and a page of one component whose data names a picture of its own.
  const g = fakeGitlab({ files: { ...at([...before, ...chip]) } });
  writeControlCenter(join(d, 'index.html'), page(3));
  const files = pageFiles(join(d, 'index.html'));
  assert.ok([...files.keys()].some((f) => f.startsWith('assets/img/')), 'the picture is sent with the page');
  const r = await pushStore(project(), cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }), 'controlCenter', files, 'Control center', { env, http: g.http });
  assert.equal(r.ok, true, r.line);
  assert.ok(('cc/' + oldData in g.files) && ('cc/' + oldPic in g.files), 'the last build\'s data and picture stay one send longer');
  writeControlCenter(join(d, 'index.html'), page(4));
  assert.equal((await pushStore(project(), cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }), 'controlCenter', pageFiles(join(d, 'index.html')), 'Control center', { env, http: g.http })).ok, true);
  assert.ok(!('cc/' + oldData in g.files) && !('cc/' + oldPic in g.files), 'and are removed by the send after');
  for (const f of ['chip.html', chipData, chipPic]) assert.ok('cc/' + f in g.files, f);
});

test('publishing the control center again removes the parts its last data named, never one another page\'s data still names', async () => {
  const { pageFiles } = await import('../lib/stores.mjs');
  const { writeControlCenter } = await import('../lib/control-center-files.mjs');
  const pic = (seed) => `data:image/png;base64,${Buffer.alloc(3000, seed).toString('base64')}`;
  // A component whose Code Connect and Figma image only its own page reads: both in its part.
  const page = (seed) => `<!--cc-file:control-center-->\n<style>.a{}</style>\n<script type="application/json" id="cc-data">${JSON.stringify({ components: [{ name: 'acmeTile', codeConnect: { n: seed }, figmaShots: [{ src: pic(seed) }] }] })}</script>`;
  const d = project();
  writeControlCenter(join(d, 'index.html'), page(1));
  const before = [...pageFiles(join(d, 'index.html')).keys()];
  const oldPart = before.find((f) => /\.part\./.test(f)), oldPic = before.find((f) => f.startsWith('assets/img/'));
  assert.ok(oldPart && oldPic, 'the page sends its part and the picture the part names');
  writeControlCenter(join(d, 'chip.html'), page(2));
  const chip = [...pageFiles(join(d, 'chip.html')).keys()], chipPart = chip.find((f) => /\.part\./.test(f)), chipPic = chip.find((f) => f.startsWith('assets/img/'));
  const at = (files) => Object.fromEntries(files.map((f) => ['cc/' + f, readFileSync(join(d, f), 'latin1')]));
  const g = fakeGitlab({ files: { ...at([...before, ...chip]) } });
  writeControlCenter(join(d, 'index.html'), page(3));
  const files = pageFiles(join(d, 'index.html'));
  const r = await pushStore(project(), cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }), 'controlCenter', files, 'Control center', { env, http: g.http });
  assert.equal(r.ok, true, r.line);
  assert.ok(('cc/' + oldPart in g.files) && ('cc/' + oldPic in g.files), 'the last build\'s part and its picture stay one send longer: a tab still open on it opens its components');
  writeControlCenter(join(d, 'index.html'), page(4));
  assert.equal((await pushStore(project(), cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }), 'controlCenter', pageFiles(join(d, 'index.html')), 'Control center', { env, http: g.http })).ok, true);
  assert.ok(!('cc/' + oldPart in g.files) && !('cc/' + oldPic in g.files), 'and are removed by the send after');
  for (const f of ['chip.html', chipPart, chipPic]) assert.ok('cc/' + f in g.files, f);
  // A folder store whose other page's data cannot be read: its part may still be named there, so none goes.
  const dir = project(), cfg = cfgWith({ controlCenter: { write: { folder: dir } } });
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'chip.html'), '<script id="cc-data" data-src="assets/chip.data.0123456789.js"></script>');
  writeFileSync(join(dir, oldPart), 'x');
  assert.equal((await pushStore(project(), cfg, 'controlCenter', files, 'Control center')).ok, true);
  assert.ok(existsSync(join(dir, oldPart)), 'kept while a page\'s data is missing');
  writeFileSync(join(dir, 'chip.html'), '<p>no data</p>');
  assert.equal((await pushStore(project(), cfg, 'controlCenter', files, 'Control center')).ok, true);
  assert.ok(!existsSync(join(dir, oldPart)), 'removed once no page may name it');
});

// A write GitLab turns down says why, in GitLab's own words; a gateway's page says nothing more than its status.
test('a refused commit says GitLab\'s reason; a page with none says the status alone', async () => {
  const { reasonOf } = await import('../lib/stores.mjs');
  assert.equal(await reasonOf({ text: async () => '{"message":"A file with this name doesn\'t exist"}' }), ': "A file with this name doesn\'t exist"');
  assert.equal(await reasonOf({ json: async () => ({ message: { base: ['branch is protected'], file_path: ['is invalid'] } }) }), ': "base branch is protected; file_path is invalid"');
  assert.equal(await reasonOf({ text: async () => '<html>502 Bad Gateway</html>' }), '');
  assert.equal(await reasonOf({ json: async () => { throw new Error('no body'); } }), '');
  const g = fakeGitlab();
  g.http.send = async (url, o) => (o?.body?.branch ? { ok: false, status: 400, json: async () => ({ message: 'A file with this name already exists' }) } : fakeGitlab().http.send(url, o));
  forgetAccess();
  const r = await pushStore(project(), cfgWith({ controlCenter: { write: LINK } }), 'controlCenter', new Map([['index.html', '<p>x</p>']]), 'Control center published', { env, http: g.http, retryMs: 1 });
  assert.equal(r.ok, false);
  assert.match(r.line, /GitLab answered 400 to the commit: "A file with this name already exists"/);
});

test('a commit the gateway timed out on but GitLab made is sent, said once and never sent again', async () => {
  const g = fakeGitlab();
  const send = g.http.send;
  g.http.send = async (url, o) => { const r = await send(url, o); return o?.body?.branch ? { ...r, ok: false, status: 502, json: async () => ({}) } : r; };
  const ROOT = project(), cfg = cfgWith({ controlCenter: { write: LINK } });
  const r = await pushStore(ROOT, cfg, 'controlCenter', new Map([['index.html', '<p>new</p>']]), 'Control center published', { env, http: g.http, retryMs: 1 });
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /committed on/);
  assert.equal(g.files['index.html'], '<p>new</p>');
  const other = fakeGitlab();
  other.http.send = async (url, o) => (o?.body?.branch ? { ok: false, status: 502, json: async () => ({}) } : (await fakeGitlab().http.send(url, o)));
  forgetAccess();
  const never = await pushStore(project(), cfg, 'controlCenter', new Map([['index.html', '<p>x</p>']]), 'Control center published', { env, http: other.http, retryMs: 1 });
  assert.equal(never.ok, false, 'one that never landed is not sent');
  assert.match(never.line, /GitLab answered 502 to the commit \(sent 3 times\)/);
  // A gateway that turns the commit down once, and takes it the next time: sent again, and said sent.
  const once = fakeGitlab(), sendOnce = once.http.send;
  let refused = 0;
  once.http.send = async (url, o) => (o?.body?.branch && refused++ === 0 ? { ok: false, status: 502, json: async () => ({}) } : sendOnce(url, o));
  forgetAccess();
  const again = await pushStore(project(), cfg, 'controlCenter', new Map([['index.html', '<p>again</p>']]), 'Control center published', { env, http: once.http, retryMs: 1 });
  assert.equal(again.ok, true, again.line);
  assert.equal(once.files['index.html'], '<p>again</p>');
});

test('a large control center goes in parts only when one commit is turned down: pictures, then its parts and data, the page that links them last', async () => {
  const { inParts, publishParts, PUBLISHED } = await import('../lib/stores.mjs');
  const act = (file_path, n, action = 'create') => ({ action, file_path, ...(action === 'delete' ? {} : { content: 'x'.repeat(n) }) });
  const acts = [act('cc/index.html', 10), act('cc/assets/index.data.0123456789.js', 60), act('cc/assets/img/0123456789.png', 50), act('cc/assets/tile.part.0123456789.js', 30), act('cc/assets/img/abcdef0123.png', 50), act('cc/old.data.0123456789.js', 0, 'delete')];
  assert.deepEqual(inParts(acts, 1000).map((p) => p.length), [6], 'it all fits: one part');
  const parts = inParts(acts, 100).map((p) => p.map((x) => x.file_path.replace('cc/', '')));
  assert.deepEqual(parts, [['assets/img/0123456789.png', 'assets/img/abcdef0123.png'], ['assets/tile.part.0123456789.js', 'assets/index.data.0123456789.js'], ['index.html', 'old.data.0123456789.js']]);
  // The marker: taken out in the first part, written again in the last; one part when it fits, the marker in it.
  const marked = publishParts(acts, { marker: `cc/${PUBLISHED}`, marked: true, bytes: 100 }).map((p) => p.map((x) => `${x.action} ${x.file_path.replace('cc/', '')}`));
  assert.equal(marked[0][0], `delete ${PUBLISHED}`);
  assert.equal(marked.at(-1).at(-1), `create ${PUBLISHED}`);
  assert.deepEqual(publishParts(acts, { marker: `cc/${PUBLISHED}`, marked: true, bytes: 1000 }).map((p) => p.length), [7]);

  // A host that takes it whole: one commit, every file and the marker in it, however large.
  const files = new Map([['index.html', '<script src="assets/index.data.0123456789.js"></script>'], ['assets/index.data.0123456789.js', 'd'.repeat(200)], ['assets/img/0123456789.png', 'p'.repeat(150)], ['assets/img/abcdef0123.png', 'q'.repeat(150)]]);
  const commitsOf = (g) => g.writes().filter((c) => c[1].endsWith('/repository/commits'));
  const g = fakeGitlab(), ROOT = project();
  const r = await pushStore(ROOT, cfgWith({ controlCenter: { write: LINK } }), 'controlCenter', files, 'Control center published', { env, http: g.http, partBytes: 450 });
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /4 files committed on .* in one commit/);
  assert.equal(commitsOf(g).length, 1, 'one commit');
  assert.deepEqual(commitsOf(g)[0][3].commit_message, 'Control center published');
  for (const [k, v] of files) assert.equal(g.files[k], v, k);
  assert.match(g.files[PUBLISHED], /"complete": true/);
  // The same page again: nothing sent, the marker already there.
  forgetAccess();
  assert.match((await pushStore(ROOT, cfgWith({ controlCenter: { write: LINK } }), 'controlCenter', files, 'Control center published', { env, http: g.http })).line, /already has these files/);
  assert.equal(commitsOf(g).length, 1, 'still the one commit');

  // A host that turns the one commit down for its size (413): three parts in order, the marker gone from the first
  // and back in the last, and every part but the last asking the store's CI not to run.
  forgetAccess();
  const small = fakeGitlab({ maxBytes: 500, files: { [PUBLISHED]: '{"complete":true}' } }), seen = [];
  const send0 = small.http.send;
  small.http.send = async (url, o) => { const res = await send0(url, o); if (o?.body?.branch && res.ok) seen.push(PUBLISHED in small.files); return res; };
  const p = await pushStore(project(), cfgWith({ controlCenter: { write: LINK } }), 'controlCenter', files, 'Control center published', { env, http: small.http, partBytes: 450 });
  assert.equal(p.ok, true, p.line);
  assert.match(p.line, new RegExp(`4 files committed on .* in 3 parts, ${PUBLISHED.replace('.', '\\.')} last: GitLab would not take them as one commit \\(it answered 413\\)`));
  const sent = commitsOf(small);
  assert.equal(sent.length, 4, 'the one commit tried, then three parts');
  assert.deepEqual(sent.slice(1).map((c) => c[3].commit_message.split('\n')[0]), ['Control center published (part 1 of 3)', 'Control center published (part 2 of 3)', 'Control center published (part 3 of 3)']);
  assert.deepEqual(sent.slice(1).map((c) => c[3].commit_message.includes('[skip ci]')), [true, true, false]);
  assert.deepEqual(sent.at(-1)[3].actions.map((x) => x.file_path), ['index.html', PUBLISHED], 'the page, then the marker, last');
  assert.deepEqual(seen, [false, false, true], 'the marker is missing until the last part has landed');
  for (const [k, v] of files) assert.equal(small.files[k], v, k);
  // Refused for something else (400): never split, said as GitLab said it.
  forgetAccess();
  const bad = fakeGitlab(), sendBad = bad.http.send;
  bad.http.send = async (url, o) => (o?.body?.branch ? { ok: false, status: 400, json: async () => ({ message: 'A file with this name already exists' }) } : sendBad(url, o));
  const no = await pushStore(project(), cfgWith({ controlCenter: { write: LINK } }), 'controlCenter', files, 'Control center published', { env, http: bad.http, partBytes: 450 });
  assert.equal(no.ok, false);
  assert.equal(commitsOf(bad).length, 0, 'one refused commit, no parts');
  // The branch moves between two parts: what landed is said, and the rest waits for the next round.
  const m = fakeGitlab({ maxBytes: 500 }), send = m.http.send;
  m.http.send = async (url, o) => { const res = await send(url, o); if (o?.body?.branch && /part 1 of/.test(o.body.commit_message)) m.head = 'f'.repeat(40); return res; };
  forgetAccess();
  const moved = await pushStore(project(), cfgWith({ controlCenter: { write: LINK } }), 'controlCenter', files, 'Control center published', { env, http: m.http, partBytes: 450 });
  assert.equal(moved.ok, false);
  assert.match(moved.line, /1 of 3 parts committed, then main moved \(now ffffffff\): run again to send the rest/);
  assert.equal(m.files['index.html'], undefined, 'the page never names files not there yet');
  assert.equal(m.files[PUBLISHED], undefined, 'and no marker says a half-published page is whole');
});

test('a merge request is one commit on its own branch too, in parts only when GitLab will not take it', async () => {
  const { PUBLISHED } = await import('../lib/stores.mjs');
  const files = new Map([['index.html', '<p>page</p>'], ['assets/index.data.0123456789.js', 'd'.repeat(120)], ['assets/img/0123456789.png', 'p'.repeat(120)]]);
  const cfg = cfgWith({ controlCenter: { write: LINK, mode: 'merge-request' } });
  const onBranch = (g) => g.writes().filter((c) => c[1].endsWith('/repository/commits') && String(c[3].branch).startsWith('design-system-engine/'));
  const g = fakeGitlab();
  const r = await pushStore(project(), cfg, 'controlCenter', files, 'Control center published', { env, http: g.http, partBytes: 150 });
  assert.equal(r.ok, true, r.line);
  assert.equal(onBranch(g).length, 1, 'one commit');
  assert.ok(onBranch(g)[0][3].actions.some((x) => x.file_path === PUBLISHED));
  assert.equal(g.mrs.length, 1);
  forgetAccess();
  const small = fakeGitlab({ maxBytes: 400 });
  const p = await pushStore(project(), cfg, 'controlCenter', files, 'Control center published', { env, http: small.http, partBytes: 150 });
  assert.equal(p.ok, true, p.line);
  assert.deepEqual(onBranch(small).map((c) => c[3].commit_message.split('\n')[0]), ['Control center published', 'Control center published (part 1 of 3)', 'Control center published (part 2 of 3)', 'Control center published (part 3 of 3)']);
  assert.equal(onBranch(small).at(-1)[3].actions.at(-1).file_path, PUBLISHED, 'the marker last');
  assert.equal(small.mrs.length, 1, 'one merge request lands them together');
});

test('the control center lands as one commit with git (GitHub, or GitLab with no token), and in a folder the marker is written last', async () => {
  const { PUBLISHED } = await import('../lib/stores.mjs');
  const home = tempDir('git-cc-home-'), remote = tempDir('git-cc-remote-'), seed = tempDir('git-cc-seed-');
  const run = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  run(['init', '--bare', '-q', '-b', 'main', remote]);
  run(['init', '-q', '-b', 'main'], seed);
  run(['config', 'user.email', 'demo@example.com'], seed); run(['config', 'user.name', 'Demo'], seed);
  writeFileSync(join(seed, 'README.md'), 'store');
  run(['add', '-A'], seed); run(['commit', '-qm', 'one'], seed); run(['push', '-q', remote, 'main'], seed);
  const git = (args, input, e) => execFileSync('git', args.map((a) => (/^(git@|https?:\/\/)/.test(a) ? remote : a)), { input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...e } });
  const cfg = cfgWith({ controlCenter: { write: { github: 'https://github.com/acme/design-store', path: 'cc' } } });
  const files = new Map([['index.html', '<p>page</p>'], ['assets/index.data.0123456789.js', 'd'.repeat(5000)], ['assets/img/0123456789.png', 'p'.repeat(5000)], ['assets/tile.part.0123456789.js', 't'.repeat(5000)]]);
  const count = () => Number(String(run(['rev-list', '--count', 'main'], remote)).trim());
  const before = count();
  const r = await pushStore(project(), cfg, 'controlCenter', files, 'Control center published', {
    env, gitStore: () => ({ sha: 'b'.repeat(40), files: new Map() }),
    gitPushStore: (gp, place, sendable, message, o) => gitStorePush(gp, place, sendable, message, { ...o, git, home }), partBytes: 100,
  });
  assert.equal(r.ok, true, r.line);
  assert.equal(count(), before + 1, 'one commit, whatever its size');
  const names = String(run(['ls-tree', '-r', '--name-only', 'main'], remote)).split('\n').filter(Boolean).sort();
  assert.deepEqual(names, ['README.md', 'cc/assets/img/0123456789.png', 'cc/assets/index.data.0123456789.js', 'cc/assets/tile.part.0123456789.js', `cc/${PUBLISHED}`, 'cc/index.html'].sort());
  assert.match(r.line, /4 files pushed/, 'the marker is not counted as a file of the page');

  // A folder: the marker taken away first and written once every other file is there.
  const dir = project();
  writeFileSync(join(dir, PUBLISHED), 'old');
  const f = await pushStore(project(), cfgWith({ controlCenter: { write: { folder: dir } } }), 'controlCenter', files, 'Control center');
  assert.equal(f.ok, true, f.line);
  assert.match(readFileSync(join(dir, PUBLISHED), 'utf8'), /"complete": true/);
});

// ── Writing a store with the person's own git access ────────────────────────────────────────────────────────────
test('no token: a store is written by git push, built without checking anything out, and a refusal is passed on', () => {
  const home = tempDir('git-push-home-');
  const remote = tempDir('git-push-remote-');
  const seed = tempDir('git-push-seed-');
  const run = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });

  // A repository to push into, with something already in it.
  run(['init', '--bare', '-q', '-b', 'main', remote]);
  run(['init', '-q', '-b', 'main'], seed);
  run(['config', 'user.email', 'demo@example.com'], seed); run(['config', 'user.name', 'Demo'], seed);
  mkdirSync(join(seed, 'protos'), { recursive: true });
  writeFileSync(join(seed, 'protos', 'Old.json'), '{"a":1}');
  run(['add', '-A'], seed); run(['commit', '-qm', 'one'], seed); run(['push', '-q', remote, 'main'], seed);

  // No identity of its own, as a CI runner and a fresh container have none: git refuses a commit whose committer
  // it had to guess, so the engine has to name one. This is how that was found.
  const bare = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: '', GIT_AUTHOR_EMAIL: '', GIT_COMMITTER_NAME: '', GIT_COMMITTER_EMAIL: '' };
  const git = (args, input, env) => execFileSync('git', args.map((a) => (/^(git@|https?:\/\/)/.test(a) ? remote : a)), { input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'], env: { ...bare, ...env } });
  const p = { host: 'gitlab.acme.test', path: 'team/design', origin: 'https://gitlab.acme.test' };
  const place = { branch: 'main', path: 'protos' };

  const r = gitStorePush(p, place, new Map([['New.json', '{"b":2}']]), 'Prototypes', { git, home, who: { name: 'Acme Runner', email: 'runner@example.com' } });
  assert.equal(r.ok, true, r.why);
  assert.match(r.sha, /^[0-9a-f]{40}$/);

  // It is really there, under the place's path, beside what was there before.
  const names = String(run(['ls-tree', '-r', '--name-only', 'main'], remote)).split('\n').filter(Boolean);
  assert.deepEqual(names.sort(), ['protos/New.json', 'protos/Old.json'], 'added, never replacing the tree');
  assert.equal(String(run(['show', 'main:protos/New.json'], remote)).trim(), '{"b":2}');
  // Whose run made it, as the API path records it too.
  assert.match(String(run(['log', '-1', '--format=%an <%ae>', 'main'], remote)), /Acme Runner <runner@example\.com>/);

  // The same content again changes nothing: no empty commit is pushed.
  const again = gitStorePush(p, place, new Map([['New.json', '{"b":2}']]), 'Prototypes', { git, home });
  assert.equal(again.unchanged, true, JSON.stringify(again));

  // Nobody named: the commit still happens, and says the engine made it rather than failing for want of a name.
  forgetAccess();
  const anon = gitStorePush(p, place, new Map([['Anon.json', '{"c":3}']]), 'Prototypes', { git, home });
  assert.equal(anon.ok, true, anon.why);
  assert.match(String(run(['log', '-1', '--format=%an', 'main'], remote)), /rms-design-system-engine/);

  // A host that refuses says why, in its own words, and nothing throws at the run. Everything but the push is the
  // real git: a double that refuses every call would fail at the fetch and never reach the thing being tested.
  const refusing = (args, input, env) => {
    if (args.includes('push')) { const e = new Error('refused'); e.stderr = 'remote: GitLab: You are not allowed to push code to protected branches on this project.\n'; throw e; }
    return git(args, input, env);
  };
  const no = gitStorePush(p, place, new Map([['x.json', '{}']]), 'Prototypes', { git: refusing, home });
  assert.equal(no.ok, false);
  assert.match(no.why, /not allowed to push code to protected branches/);
});

// A setup that names no branch means the default one. Pushing to "HEAD" made a branch called HEAD on GitHub, beside
// main, and the next publish, built on main, was refused as behind it: a real run publishing contracts found it.
test('no token, no branch named: every push lands on the default branch, by its name, and the next builds on it', () => {
  const home = tempDir('git-default-home-');
  const remote = tempDir('git-default-remote-');
  const seed = tempDir('git-default-seed-');
  const run = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  run(['init', '--bare', '-q', '-b', 'main', remote]);
  run(['init', '-q', '-b', 'main'], seed);
  run(['config', 'user.email', 'demo@example.com'], seed); run(['config', 'user.name', 'Demo'], seed);
  writeFileSync(join(seed, 'README.md'), '# specs');
  run(['add', '-A'], seed); run(['commit', '-qm', 'one'], seed); run(['push', '-q', remote, 'main'], seed);
  const git = (args, input, env) => execFileSync('git', args.map((a) => (/^(git@|https?:\/\/)/.test(a) ? remote : a)), { input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  const p = { host: 'github.com', path: 'acme/specs', origin: 'https://github.com' };
  const place = { path: 'specs/contracts' };

  const first = gitStorePush(p, place, new Map([['card.contract.json', '{"a":1}']]), 'Contracts (1)', { git, home });
  assert.equal(first.ok, true, first.why);
  const second = gitStorePush(p, place, new Map([['card.contract.json', '{"a":2}'], ['chip.contract.json', '{}']]), 'Contracts (2)', { git, home });
  assert.equal(second.ok, true, second.why);

  const branches = String(run(['for-each-ref', '--format=%(refname:short)', 'refs/heads'], remote)).split('\n').filter(Boolean);
  assert.deepEqual(branches, ['main'], 'no branch called HEAD');
  assert.equal(String(run(['rev-parse', 'main'], remote)).trim(), second.sha);
  assert.deepEqual(String(run(['log', '--format=%s', 'main'], remote)).split('\n').filter(Boolean), ['Contracts (2)', 'Contracts (1)', 'one']);
  assert.equal(String(run(['show', 'main:specs/contracts/card.contract.json'], remote)).trim(), '{"a":2}');
});

test('no token, a protected branch on GitLab: the push goes to a branch of its own with a merge request asked for through push options', () => {
  const home = tempDir('git-mr-home-');
  const remote = tempDir('git-mr-remote-');
  const seed = tempDir('git-mr-seed-');
  const run = (args, cwd) => execFileSync('git', args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  run(['init', '--bare', '-q', '-b', 'main', remote]);
  run(['config', 'receive.advertisePushOptions', 'true'], remote);   // GitLab takes push options; a bare repository must be told to
  run(['init', '-q', '-b', 'main'], seed);
  run(['config', 'user.email', 'demo@example.com'], seed); run(['config', 'user.name', 'Demo'], seed);
  writeFileSync(join(seed, 'Old.json'), '{"a":1}');
  run(['add', '-A'], seed); run(['commit', '-qm', 'one'], seed); run(['push', '-q', remote, 'main'], seed);
  const before = String(run(['rev-parse', 'main'], remote)).trim();

  // main is protected, as GitLab says it; any other branch takes the push. Every push's arguments are kept.
  const pushes = [];
  const git = (args, input, env) => {
    const real = args.map((a) => (/^(git@|https?:\/\/)/.test(a) ? remote : a));
    if (args.includes('push')) {
      pushes.push(args);
      if (args.some((a) => /:refs\/heads\/main$/.test(a))) { const e = new Error('refused'); e.stderr = 'remote: GitLab: You are not allowed to push code to protected branches on this project.\n'; throw e; }
    }
    return execFileSync('git', real, { input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  };
  const p = { host: 'gitlab.acme.test', path: 'team/design', origin: 'https://gitlab.acme.test' };
  const mr = { always: false, branch: 'design-system-engine/snapshots-20261027120000' };
  const r = gitStorePush(p, { branch: 'main' }, new Map([['New.json', '{"b":2}']]), 'Snapshots read from Figma\n\nmore', { git, home, mergeRequest: mr });
  assert.equal(r.ok, true, r.why);
  assert.deepEqual({ ...r.mergeRequest, url: undefined }, { branch: mr.branch, target: 'main', url: undefined });
  assert.equal(r.mergeRequest.url, 'https://gitlab.acme.test/team/design/-/merge_requests?scope=all&state=opened&source_branch=design-system-engine%2Fsnapshots-20261027120000');
  assert.equal(pushes.length, 2, 'the branch first, then the merge request');
  const opts = pushes[1].flatMap((a, i, all) => (all[i - 1] === '-o' ? [a] : []));
  assert.deepEqual(opts, ['merge_request.create', 'merge_request.target=main', 'merge_request.remove_source_branch', 'merge_request.title=Snapshots read from Figma']);
  // main never moved; the change is on its own branch, beside what was there.
  assert.equal(String(run(['rev-parse', 'main'], remote)).trim(), before);
  assert.deepEqual(String(run(['ls-tree', '--name-only', mr.branch], remote)).split('\n').filter(Boolean).sort(), ['New.json', 'Old.json']);

  // The setup asks for a merge request: the branch is never pushed to, and the default branch is the target the host names.
  pushes.length = 0;
  const always = gitStorePush(p, {}, new Map([['Other.json', '{}']]), 'Decisions', { git, home, mergeRequest: { always: true, branch: 'design-system-engine/decisions-1' } });
  assert.equal(always.ok, true, always.why);
  assert.equal(always.mergeRequest.target, 'main', 'read from the host: HEAD is main');
  assert.equal(pushes.length, 1);
  assert.ok(pushes[0].includes('merge_request.target=main'));

  // A refusal that is not the branch's protection, and no merge request asked for: passed on as before.
  const noAccess = (args, input, env) => { if (args.includes('push')) { const e = new Error('x'); e.stderr = 'ERROR: You are not allowed to access this project.\n'; throw e; } return git(args, input, env); };
  const r2 = gitStorePush(p, { branch: 'main' }, new Map([['Third.json', '{}']]), 'x', { git: noAccess, home, mergeRequest: mr });
  assert.equal(r2.ok, false);
  assert.match(r2.why, /not allowed to access this project/);
  const r3 = gitStorePush(p, { branch: 'main' }, new Map([['Third.json', '{}']]), 'x', { git, home });
  assert.equal(r3.ok, false, 'no merge request asked for (GitHub): the protection\'s refusal is the answer');
  assert.match(r3.why, /protected branches/);
});

test('no token on GitLab: pushStore asks for a merge request when the branch is protected, and says it was sent as one', async () => {
  const cfg = cfgWith({ snapshots: { read: LINK, write: LINK } });
  const noToken = { GITLAB_HOST: HOST };
  let asked = null;
  const w = await pushStore(project(), cfg, 'snapshots', new Map([['figma-vars.snapshot.json', '{"a":1}']]), 'Snapshots', {
    env: noToken, gitStore: () => ({ sha: 'a'.repeat(40), files: new Map() }), runBy: null,
    gitPushStore: (gp, place, files, message, o) => { asked = o.mergeRequest; return { ok: true, sha: 'c'.repeat(40), mergeRequest: { branch: o.mergeRequest.branch, target: 'main', url: 'https://x/mr' } }; },
  });
  assert.equal(w.ok, true, w.line);
  assert.equal(asked.always, false);
  assert.match(asked.branch, /^design-system-engine\/snapshots-\d{14}$/);
  assert.match(w.line, /sent as a merge request into main with your own git access \(https:\/\/x\/mr\) - main is protected/);
});

// ── Prototypes as a part of their own ───────────────────────────────────────────────────────────────────────────
test('prototypes are a part: read into the project\'s own folder, and what a person drew is sent from it', async () => {
  const g = fakeGitlab({ files: { 'protos/Signup.vue': '<template><div/></template>', 'protos/Flow.json': '{"root":"a"}', 'protos/notes.txt': 'mine' } });
  const dir = project();
  const cfg = cfgWith({ prototypes: { read: { gitlab: LINK, path: 'protos' } } });

  // Read: into prototypes/, where --prototype already looks, and only what the part takes.
  const r = await pullStore(dir, cfg, 'prototypes', { env, http: g.http });
  assert.deepEqual(r.written.sort(), ['Flow.json', 'Signup.vue'], r.line);
  assert.equal(readFileSync(join(dir, 'prototypes', 'Signup.vue'), 'utf8'), '<template><div/></template>');
  assert.equal(existsSync(join(dir, 'prototypes', 'notes.txt')), false, 'a note left beside one is not the team\'s');

  // Sent: what is in the folder, flat, and nothing else that happens to sit there.
  mkdirSync(join(dir, 'prototypes'), { recursive: true });
  writeFileSync(join(dir, 'prototypes', 'Reset.vue'), '<template><p/></template>');
  writeFileSync(join(dir, 'prototypes', 'screenshot.png'), 'not a prototype');
  const mine = localFiles(dir, cfg, 'prototypes');
  assert.deepEqual([...mine.keys()].sort(), ['Flow.json', 'Reset.vue', 'Signup.vue']);
});

test('a prototype travels whole, in its product\'s folder: its check, notes, handoff versions and pictures with it', () => {
  const dir = project();
  const cfg = cfgWith({ prototypes: { read: { gitlab: LINK, path: 'protos' } } });
  const at = (rel, text = 'x') => { mkdirSync(join(dir, 'prototypes', dirname(rel)), { recursive: true }); writeFileSync(join(dir, 'prototypes', rel), text); };
  at('Orders/orders-list.vue'); at('Orders/orders-list.check.json', '{}'); at('Orders/orders-list.comments.json', '{}'); at('Orders/orders-list.handoff-notes.md');
  at('Orders/orders-list.handoffs/v1.json', '{}'); at('Orders/orders-list.handoffs/v1.md'); at('Orders/orders-list.screens/@phone.png'); at('Orders/orders-list.screens/.empty.png');
  at('Orders/notes.txt'); at('Orders/deeper/x.vue'); at('Orders/orders-list.screens/a.txt'); at('stray.png');
  assert.deepEqual([...localFiles(dir, cfg, 'prototypes').keys()].sort(), [
    'Orders/orders-list.check.json', 'Orders/orders-list.comments.json', 'Orders/orders-list.handoff-notes.md',
    'Orders/orders-list.handoffs/v1.json', 'Orders/orders-list.handoffs/v1.md', 'Orders/orders-list.screens/.empty.png', 'Orders/orders-list.screens/@phone.png', 'Orders/orders-list.vue',
  ], 'one product folder deep, and only what a prototype keeps');
});

// ── Telling a CI the git host cannot reach ────────────────────────────────────────────────────────────────────────
// Acme's CI sits on a network its GitLab cannot send webhooks into; the engine, on a computer inside it, calls the CI.
const CI = 'https://ci.acme.test/job/control-center/build';
function fakeCi(answer = { ok: true, status: 201 }) {
  const c = { calls: [] };
  c.send = async (url, o) => { c.calls.push([url, o]); return typeof answer === 'function' ? answer(url, o) : answer; };
  return c;
}
const notifyCfg = (notify, extra = {}) => cfgWith({ controlCenter: { read: { gitlab: LINK, path: 'cc' }, notify, ...extra } });
const page = () => new Map([['index.html', '<p>hi</p>']]);

test('a commit that landed tells the CI once, with the credential from .env as Basic; never the query in the line', async () => {
  const g = fakeGitlab(), ci = fakeCi(), ROOT = project();
  writeFileSync(join(ROOT, '.env'), 'ACME_CI_AUTH=builder:api-secret\n');
  const r = await pushStore(ROOT, notifyCfg({ url: `${CI}?token=build-secret`, authEnv: 'ACME_CI_AUTH' }), 'controlCenter', page(), 'Control center published', { env, http: g.http, notifySend: ci.send, runBy: null });
  assert.equal(r.ok, true, r.line);
  assert.equal(r.landed, true);
  assert.equal(ci.calls.length, 1);
  assert.equal(ci.calls[0][0], `${CI}?token=build-secret`);
  assert.equal(ci.calls[0][1].method, 'POST');
  assert.equal(ci.calls[0][1].headers.Authorization, `Basic ${Buffer.from('builder:api-secret').toString('base64')}`);
  assert.match(r.line, /committed on[^\n]*\n🔔 Control center: told ci\.acme\.test\/job\/control-center\/build \(201\)$/);
  assert.ok(!/build-secret|api-secret|builder/.test(r.line), 'no query, no credential in the line');
});

test('a token with no colon is sent as Bearer; a link alone or a list of them works too', async () => {
  const g = fakeGitlab(), ci = fakeCi({ ok: true, status: 200 });
  const r = await pushStore(project(), notifyCfg(['https://hooks.acme.test/a', { url: 'https://hooks.acme.test/b', method: 'put', authEnv: 'ACME_HOOK' }]), 'controlCenter', page(), 'm', { env: { ...env, ACME_HOOK: 'opaque' }, http: g.http, notifySend: ci.send, runBy: null });
  assert.deepEqual(ci.calls.map(([u, o]) => [u, o.method, o.headers.Authorization ?? null]), [['https://hooks.acme.test/a', 'POST', null], ['https://hooks.acme.test/b', 'PUT', 'Bearer opaque']]);
  assert.equal((r.line.match(/🔔/g) ?? []).length, 2, r.line);
});

test('nothing that did not land on the branch tells the CI: a merge request, the same files, a refusal, an offline run', async () => {
  const send = (g, cfg, o = {}, ROOT = project()) => { forgetAccess(); return pushStore(ROOT, cfg, 'controlCenter', page(), 'm', { env, http: g.http, notifySend: ci.send, runBy: null, ...o }); };
  const ci = fakeCi();
  const mr = await send(fakeGitlab(), notifyCfg(CI, { mode: 'merge-request' }));
  assert.match(mr.line, /merge request/);
  const protectedBranch = await send(fakeGitlab({ branch: { name: 'main', can_push: false } }), notifyCfg(CI));
  assert.match(protectedBranch.line, /merge request/);
  const once = fakeGitlab(), ROOT = project();
  await send(once, notifyCfg([]), {}, ROOT);
  const same = await send(once, notifyCfg(CI), {}, ROOT);
  assert.match(same.line, /already has these files/);
  const refused = fakeGitlab();
  refused.http.send = async (url, o) => (o?.body?.branch ? { ok: false, status: 400, json: async () => ({ message: 'no' }) } : fakeGitlab().http.send(url, o));
  const no = await send(refused, notifyCfg(CI));
  assert.equal(no.ok, false);
  const offline = await send(fakeGitlab(), cfgWith({ controlCenter: { write: { folder: join(project(), 'site') }, notify: CI } }), { offline: true });
  assert.equal(offline.ok, true, offline.line);
  assert.equal(ci.calls.length, 0, 'never called');
  for (const r of [mr, protectedBranch, same, no, offline]) assert.ok(!/🔔|told/.test(r.line), r.line);
});

test('a folder written tells the CI; a push with the person\'s own git access does too', async () => {
  const ci = fakeCi(), dir = join(project(), 'site');
  const f = await pushStore(project(), cfgWith({ controlCenter: { write: { folder: dir }, notify: 'http://localhost:8080/hook' } }), 'controlCenter', page(), 'm', { notifySend: ci.send });
  assert.equal(f.landed, true);
  assert.match(f.line, /written to[^\n]*\n🔔 Control center: told localhost:8080\/hook \(201\)/);
  const p = await pushStore(project(), notifyCfg(CI), 'controlCenter', page(), 'm', {
    env: { GITLAB_HOST: HOST }, gitStore: () => ({ sha: 'a'.repeat(40), files: new Map() }), runBy: null, notifySend: ci.send,
    gitPushStore: () => ({ ok: true, sha: 'c'.repeat(40) }),
  });
  assert.match(p.line, /pushed to[^\n]*\n🔔 Control center: told/);
  assert.equal(ci.calls.length, 2);
});

test('a token the engine uses elsewhere, an http link, a password in the link or a missing variable: no call, one line', async () => {
  const ci = fakeCi(), g = fakeGitlab();
  const ROOT = project();
  const cfg = cfgWith({
    snapshots: { read: { gitlab: LINK, tokenEnv: 'ACME_SNAPSHOTS_TOKEN' } },
    controlCenter: { read: { gitlab: LINK, path: 'cc' }, notify: [
      { url: CI, authEnv: 'GITLAB_TOKEN' }, { url: CI, authEnv: 'ACME_SNAPSHOTS_TOKEN' }, { url: CI, authEnv: 'FIGMA_TOKEN' },
      'http://ci.acme.test/job/x/build', 'https://builder:pw@ci.acme.test/job/x/build', { url: CI, authEnv: 'ACME_CI_AUTH' }] },
  });
  const r = await pushStore(ROOT, cfg, 'controlCenter', page(), 'm', { env: { ...env, ACME_SNAPSHOTS_TOKEN: 'snap', FIGMA_TOKEN: 'figd' }, http: g.http, notifySend: ci.send, runBy: null });
  assert.equal(r.ok, true, r.line);
  assert.equal(ci.calls.length, 0);
  const lines = r.line.split('\n').slice(1);
  assert.equal(lines.length, 6, r.line);
  assert.match(lines[0], /^⚠️ {2}Control center: ci\.acme\.test\/job\/control-center\/build not told: GITLAB_TOKEN holds a token the engine uses for something else/);
  assert.match(lines[1], /ACME_SNAPSHOTS_TOKEN holds a token the engine uses/);
  assert.match(lines[2], /FIGMA_TOKEN holds a token the engine uses/);
  assert.match(lines[3], /ci\.acme\.test\/job\/x\/build not told: only an https link is called/);
  assert.match(lines[4], /carries a user or password/);
  assert.ok(!lines[4].includes('pw'), 'the password is not repeated');
  assert.match(lines[5], /^ℹ️ {2}Control center: ci\.acme\.test\/job\/control-center\/build not told: set ACME_CI_AUTH in \.env/);
});

test('a CI that refuses or never answers is said, and the write still counts', async () => {
  const refuses = fakeCi({ ok: false, status: 403 });
  const a = await pushStore(project(), notifyCfg(CI), 'controlCenter', page(), 'm', { env, http: fakeGitlab().http, notifySend: refuses.send, runBy: null });
  assert.equal(a.ok, true);
  assert.match(a.line, /\n⚠️ {2}Control center: ci\.acme\.test\/job\/control-center\/build answered 403$/);
  let aborted = false;
  const silent = (url, o) => new Promise(() => { o.signal.addEventListener('abort', () => { aborted = true; }); });
  const b = await pushStore(project(), notifyCfg(CI), 'controlCenter', page(), 'm', { env, http: fakeGitlab().http, notifySend: silent, notifyTimeoutMs: 30, runBy: null });
  assert.equal(b.ok, true);
  assert.equal(aborted, true, 'the request is ended, not left open');
  assert.match(b.line, /build did not answer in 0 s$/);
  const down = async () => { throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }); };
  const c = await pushStore(project(), notifyCfg(CI), 'controlCenter', page(), 'm', { env, http: fakeGitlab().http, notifySend: down, runBy: null });
  assert.equal(c.ok, true);
  assert.match(c.line, /could not be reached \(ECONNREFUSED\)$/);
});

test('the real sender: a trigger that takes an empty POST, over Node\'s own http', async () => {
  const { createServer } = await import('node:http');
  const got = [];
  const server = createServer((req, res) => { let n = 0; req.on('data', (d) => { n += d.length; }); req.on('end', () => { got.push([req.method, req.url, req.headers.authorization, req.headers['content-length'], n]); res.statusCode = 201; res.end(); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${server.address().port}/job/control-center/build`;
    const r = await pushStore(project(), cfgWith({ controlCenter: { write: { folder: join(project(), 'site') }, notify: { url, authEnv: 'ACME_CI_AUTH' } } }), 'controlCenter', page(), 'm', { env: { ACME_CI_AUTH: 'builder:api-secret' } });
    assert.deepEqual(got, [['POST', '/job/control-center/build', `Basic ${Buffer.from('builder:api-secret').toString('base64')}`, '0', 0]]);
    assert.match(r.line, /🔔 Control center: told 127\.0\.0\.1:\d+\/job\/control-center\/build \(201\)$/);
  } finally { server.close(); }
});

test('who last wrote a part in its store: the author GitLab recorded on its newest commit there, asked only of a GitLab store', async () => {
  const asked = [];
  const http = {
    get: async (url) => {
      asked.push(url);
      const u = new URL(url);
      if (!u.pathname.endsWith('/repository/commits')) return { ok: true, status: 200, json: async () => ({ default_branch: 'main' }) };
      return { ok: true, status: 200, json: async () => [{ id: 'c1', author_name: 'QA Lead', committer_name: 'Design system bot' }] };
    },
    send: async () => ({ ok: false, status: 405, json: async () => ({}) }),
  };
  const ROOT = tempDir('stores-writer-');
  const cfg = { stores: { contracts: { read: { gitlab: `https://${HOST}/design/snapshots`, path: 'specs/contracts' } } } };
  assert.equal(await lastWriterOf(ROOT, cfg, 'contracts', { env, http }), 'QA Lead', 'the author: whose run wrote them, not the token that carried it');
  const q = new URL(asked.find((u) => u.includes('/repository/commits')));
  assert.equal(q.searchParams.get('path'), 'specs/contracts', 'its own path in the store');
  assert.equal(q.searchParams.get('per_page'), '1');
  assert.equal(await lastWriterOf(ROOT, cfg, 'contracts', { env, http, offline: true }), null, 'offline: nothing asked');
  assert.equal(await lastWriterOf(ROOT, { stores: { contracts: { read: { folder: '../contracts' } } } }, 'contracts', { env, http }), null, 'a folder has no commit to read');
  assert.equal(await lastWriterOf(ROOT, {}, 'contracts', { env, http }), null, 'no store: none');
});

// A construction rule answered on one computer went no further than its contract.authored.json, and a run on another
// computer published a page without those answers over the one that had them (decisions-join.mjs).
test('the authored contract is a team decision: read on every run and joined with this computer\'s, never one chosen over the other', async () => {
  const theirs = { components: { acmeTile: { neverCombineWith: ['acmeNotice'] } }, construction: { 'layers-named': true, 'one-root': false } };
  const g = fakeGitlab({ files: { 'decisions/contract.authored.json': JSON.stringify(theirs) } });
  const ROOT = project();
  const cfg = cfgWith({ decisions: { read: `${LINK}/-/tree/main/decisions`, write: `${LINK}/-/tree/main/decisions` } });
  cfg.stores.decisions.read = { gitlab: LINK, path: 'decisions' }; cfg.stores.decisions.write = { gitlab: LINK, path: 'decisions' };
  // This computer's copy: older, with an answer of its own the store does not have.
  writeFileSync(join(ROOT, 'contract.authored.json'), JSON.stringify({ _note: 'here', components: { acmeTile: { neverCombineWith: ['acmeNotice'] } }, construction: { 'icons-sized': true } }));
  const r = await pullStore(ROOT, cfg, 'decisions', { env, http: g.http });
  assert.deepEqual(r.joined, ['contract.authored.json']);
  const now = JSON.parse(readFileSync(join(ROOT, 'contract.authored.json'), 'utf8'));
  assert.deepEqual(now.construction, { 'icons-sized': true, 'layers-named': true, 'one-root': false }, 'every answer of both');
  assert.deepEqual(now.components.acmeTile.neverCombineWith, ['acmeNotice'], 'a list is not doubled');
  assert.ok(localFiles(ROOT, cfg, 'decisions').has('contract.authored.json'), 'and it is sent with the other decisions');
  // The same rule answered two ways: this computer's answer kept, and said.
  g.files['decisions/contract.authored.json'] = JSON.stringify({ construction: { 'icons-sized': false, 'gap-tokens': true } }); g.head = 'b'.repeat(40);
  writeFileSync(join(ROOT, 'contract.authored.json'), JSON.stringify({ ...now, construction: { ...now.construction, 'one-root': true } }));
  const r2 = await pullStore(ROOT, cfg, 'decisions', { env, http: g.http });
  assert.match(r2.line, /joined.*icons-sized/s);
  const after = JSON.parse(readFileSync(join(ROOT, 'contract.authored.json'), 'utf8'));
  assert.equal(after.construction['icons-sized'], true);
  assert.equal(after.construction['gap-tokens'], true);
});

test('a page built from fewer decisions than the published one is not sent over it, unless forced', async () => {
  const { decisionKeys } = await import('../lib/decisions-join.mjs');
  const g = fakeGitlab();
  const cfg = cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } });
  const full = project(), old = project();
  writeFileSync(join(full, 'contract.authored.json'), JSON.stringify({ construction: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`rule-${i}`, true])) }));
  writeFileSync(join(old, 'contract.authored.json'), JSON.stringify({ construction: { 'rule-0': true } }));
  const published = { record: { decisions: decisionKeys(full) } };
  const files = () => new Map([['index.html', Buffer.from('<html></html>')], ['built-from.json', Buffer.from('{"sources":{}}')]]);
  const refused = await pushStore(old, cfg, 'controlCenter', files(), 'Control center', { env, http: g.http, published });
  assert.equal(refused.ok, false);
  assert.match(refused.line, /13 decisions this computer does not have/);
  assert.equal(g.writes().length, 0, 'nothing sent');
  // The computer with every decision publishes, and its record says which decisions the page was built from.
  const sent = files();
  assert.equal((await pushStore(full, cfg, 'controlCenter', sent, 'Control center', { env, http: g.http, published })).ok, true);
  assert.deepEqual(JSON.parse(sent.get('built-from.json').toString('utf8')).decisions, decisionKeys(full));
  assert.equal((await pushStore(old, cfg, 'controlCenter', files(), 'Control center', { env, http: g.http, published, force: true })).ok, true, '--force sends it');
});

test('an authored contract under another name (contracts.authored) is a decisions file too', () => {
  const ROOT = project();
  mkdirSync(join(ROOT, 'design'), { recursive: true });
  writeFileSync(join(ROOT, 'design/acme.authored.json'), '{"construction":{"r1":true}}');
  const cfg = { ...cfgWith({ decisions: { read: LINK } }), contracts: { authored: 'design/acme.authored.json' } };
  assert.ok(localFiles(ROOT, cfg, 'decisions').has('design/acme.authored.json'));
  assert.ok(!localFiles(ROOT, cfgWith({ decisions: { read: LINK } }), 'decisions').has('design/acme.authored.json'), 'only the name the setup gives');
});

// Decisions recorded on a computer before the store held their file were never sent: "sent by the next write", which
// never came, and the page that computer published then refused every other computer's (16 December 2026).
test('decisions this computer has and the store lacks are sent on the next run, joined with the store\'s', async () => {
  const g = fakeGitlab({ files: { 'decisions/contract.authored.json': JSON.stringify({ construction: { 'rule-0': true } }) } });
  const ROOT = project();
  const cfg = cfgWith({}); cfg.stores.decisions = { read: { gitlab: LINK, path: 'decisions' }, write: { gitlab: LINK, path: 'decisions' } };
  writeFileSync(join(ROOT, 'contract.authored.json'), JSON.stringify({ construction: { 'rule-0': true } }));
  await pullOnRun(ROOT, cfg, { env, http: g.http });
  assert.equal(g.writes().length, 0, 'nothing to send while both agree');
  // Answers recorded here, outside any command that sends them: the next run sends them, and the store keeps its own.
  writeFileSync(join(ROOT, 'contract.authored.json'), JSON.stringify({ construction: Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`rule-${i}`, true])) }));
  const lines = await pullOnRun(ROOT, cfg, { env, http: g.http });
  const store = JSON.parse(g.files['decisions/contract.authored.json']);
  assert.equal(Object.keys(store.construction).length, 5, 'every decision of this computer now in the store: ' + lines.join(' | '));
});

test('a decisions file the store has never held is sent on the next run', async () => {
  const g = fakeGitlab({ files: { 'decisions/README.md': 'x' } });
  const ROOT = project();
  const cfg = cfgWith({}); cfg.stores.decisions = { read: { gitlab: LINK, path: 'decisions' }, write: { gitlab: LINK, path: 'decisions' } };
  writeFileSync(join(ROOT, 'contract.authored.json'), JSON.stringify({ construction: { 'rule-0': true, 'rule-1': true } }));
  await pullOnRun(ROOT, cfg, { env, http: g.http });
  assert.ok(g.files['decisions/contract.authored.json'], 'sent');
  assert.equal(Object.keys(JSON.parse(g.files['decisions/contract.authored.json']).construction).length, 2);
});

test('a publish sends its decisions to the store before the page, and a refusal says when the page ahead was published', async () => {
  const { decisionKeys } = await import('../lib/decisions-join.mjs');
  const g = fakeGitlab();
  const cfg = cfgWith({ controlCenter: { write: { gitlab: LINK, path: 'cc' } } }); cfg.stores.decisions = { read: { gitlab: LINK, path: 'decisions' }, write: { gitlab: LINK, path: 'decisions' } };
  const full = project(), old = project();
  writeFileSync(join(full, 'contract.authored.json'), JSON.stringify({ construction: { 'rule-0': true, 'rule-1': true, 'rule-2': true } }));
  writeFileSync(join(old, 'contract.authored.json'), JSON.stringify({ construction: { 'rule-0': true } }));
  const files = () => new Map([['index.html', Buffer.from('<html></html>')], ['built-from.json', Buffer.from('{"sources":{}}')]]);
  const sent = await pushStore(full, cfg, 'controlCenter', files(), 'Control center', { env, http: g.http, published: { record: { decisions: {} } } });
  assert.equal(sent.ok, true, sent.line);
  const order = g.writes().filter((c) => c[3]?.branch).map((c) => c[3].actions.map((a) => a.file_path).join(','));
  assert.ok(order.length >= 2 && /decisions\/contract\.authored\.json/.test(order[0]) && /cc\//.test(order[order.length - 1]), 'decisions first, then the page: ' + order.join(' ; '));
  const published = { record: { decisions: decisionKeys(full), publishedAt: '2026-12-16T15:13:10.667Z' } };
  const refused = await pushStore(old, cfg, 'controlCenter', files(), 'Control center', { env, http: g.http, published });
  assert.equal(refused.ok, false);
  assert.match(refused.line, /2 decisions this computer does not have/);
  assert.match(refused.line, /published on 2026-12-16 at 15:13 UTC from another computer/);
});
