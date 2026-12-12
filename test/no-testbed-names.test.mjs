// The engine must stay generic and this repository is public: it is exercised against private projects and built
// from private notes while it is built, and nothing from them (app names, repo names, their design system's
// component or class names, people's names, personal addresses, the private backlog and its item codes) may end up
// in the engine's code, tests, examples, docs or commit messages. This guard fails the moment one does; the
// pre-commit and commit-msg hooks in .githooks run the same check before anything is committed.
// The forbidden names are stored ONLY as hashes, so neither this file nor the check leaks them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { writeFileSync, rmSync, statSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { forbiddenHits, privateFindings, messageFindings, repoFindings, PUBLIC_EXAMPLE, ROOT } from '../.githooks/private-check.mjs';
import { projectTerms } from '../.githooks/private-terms.mjs';
import { tempDir } from './helpers.mjs';

// A project that named a theme, a brand or a mode after a plain word makes that word a name the check carries, and it
// is refused only where the text uses it as a name. An invented host is not such a place: the engine's own tests write
// them throughout, so one more of them was refused for a word a project chose elsewhere, and the way past it is the
// override - the habit that lets a real name through later.
test('a plain word a project named is no name inside an address', async () => {
  const dir = tempDir('named-address-');
  const was = process.env.RMS_PRIVATE_TERMS_DIR;
  try {
    writeFileSync(join(dir, 'private-terms.json'), JSON.stringify({ terms: {}, allow: [], phrases: [], named: { quokka: 'brand mode' } }));
    process.env.RMS_PRIVATE_TERMS_DIR = dir;
    const { localTerms } = await import('../.githooks/private-terms.mjs?address-is-no-name');
    const found = (s) => localTerms().find(s).length;
    // The address, read as the address it is: a label of a dotted host, a file's extension, a URL's scheme.
    assert.equal(found("brand: 'files.quokka.test'"), 0, 'a label of a dotted host');
    assert.equal(found("const theme = await fetch('https://files.quokka.test/light.json')"), 0, 'a label inside a URL');
    assert.equal(found("import theme from './brand.quokka'"), 0, "a file's extension");
    assert.equal(found("open('quokka://brand/mode')"), 0, "a URL's scheme");
    // And still a name wherever the text uses it as one.
    assert.ok(found("setQuery('brand', 'quokka')") > 0, 'quoted, with brand on the line');
    assert.ok(found('each theme, Quokka and the other') > 0, 'capitalised in the middle of a sentence');
    assert.ok(found('the quokka theme') > 0, 'beside theme');
  } finally {
    if (was === undefined) delete process.env.RMS_PRIVATE_TERMS_DIR; else process.env.RMS_PRIVATE_TERMS_DIR = was;
    rmSync(dir, { recursive: true, force: true });
  }
});

export { forbiddenHits };

test('nothing private anywhere in the engine repo', () => {
  const found = repoFindings();
  assert.deepEqual(found, [], 'private content found: ' + found.map((x) => `${x.file}:${x.line} ${x.kind} ${x.what}`).join('; '));
});

test('the matcher normalises spacing, case and separators', () => {
  assert.equal(forbiddenHits('a perfectly generic sentence about buttons and tokens'), 0);
});

test('the public example page is the only address of the owner\'s design system allowed', () => {
  assert.equal(forbiddenHits(PUBLIC_EXAMPLE), 0);
  // The example moved to a repository of its own, so its address carries no private name and needs no exception.
  assert.equal(forbiddenHits(PUBLIC_EXAMPLE.replace('.github.io', '.example.com')), 0, 'nothing private in the example\'s address');
});

// Each planted case is built from parts, so this file does not carry what it plants.
const kinds = (text) => privateFindings(text).map((x) => x.kind);
const code = (letter, n) => letter + String(n);

test('a person, a personal address, the backlog and its codes are refused', () => {
  assert.ok(kinds(['by', 'Jo' + 'hn', 'Sm' + 'ith', 'on tokens'].join(' ')).includes('a person credited'));
  assert.ok(kinds(`(${'Ja' + 'ne'} ${'Ro' + 'e'}, "Tokens at scale")`).includes('a person credited'));
  assert.ok(kinds(`${'Some' + 'one'}'s article on tokens`).includes('a person credited'));
  assert.ok(kinds(`write to ${'some.one'}@${'mail'}.com`).includes('email address'));
  assert.ok(kinds(`// the reviewer is ${'A' + 'na'}`).includes('a person\'s first name'));
  assert.ok(kinds(`the fix (${code('I', 42)}) lands`).includes('backlog item code'));
  assert.ok(kinds(`test('[${code('E', 7)}] a title'`).includes('backlog item code'));
  assert.ok(kinds(`// ${code('G', 5)}: a reason`).includes('backlog item code'));
  assert.ok(kinds(`idea ${code('I', 56)} moves it`).includes('backlog item code'));
  assert.ok(kinds(`what changed: ${code('K', 17)}, the guidance rated`).includes('backlog item code'));
  assert.ok(kinds(['the', 'design', 'system', 'engine', [...'golkcab'].reverse().join('')].join('-')).includes('private name'));
});

test('a bot signs its own commits, and that sign-off is nobody\'s address', () => {
  // Dependabot ends every commit message this way, and the rule refused the update for it, not for the diff.
  const bot = `${'supp' + 'ort'}@${'git' + 'hub'}.com`;
  assert.deepEqual(kinds(`actions: bump the actions group\n\nSigned-off-by: dependabot[bot] <${bot}>`), []);
  assert.deepEqual(kinds(`Co-authored-by: some-tool[bot] <${bot}>`), []);
  // The bot's own name is invented and stays invented. A project's name can be an ordinary word, so a machine that
  // has run on one holds that word private: the name here was one, and this test failed on that machine and passed
  // on CI, which carries only the hashed list. The gate has to be runnable where the work is done.
  // Only inside that trailer, and only for a bot: a person's sign-off and a loose address are still found.
  assert.ok(kinds(`Signed-off-by: ${'A' + 'na'} <${bot}>`).includes('email address'));
  assert.ok(kinds(`write to ${bot} about it`).includes('email address'));
  assert.ok(kinds(`Signed-off-by: dependabot[bot] <${bot}>\nand write to ${bot}`).includes('email address'));
});

test('a package at a version is no address, and an address beside one is still found', () => {
  // Release notes quote packages as name@version, and every one of them was refused as an email address.
  assert.deepEqual(kinds('Bumps pinia@4.1.0, vue-router@5.5.0, @vitejs/plugin-vue@6.0.10 and vite@8.0.0-beta.3'), []);
  assert.ok(kinds(`pinia@4.1.0 and ${'ana' + '.lopes'}@${'mail' + 'box'}.org`).includes('email address'));
});

test('placeholders, no-reply addresses, colour spaces and products are not private', () => {
  assert.deepEqual(kinds('demo@example.com, git@gitlab.example.com, noreply@anthropic.com, user:secret@gitlab.com'), []);
  assert.deepEqual(kinds('icon@1x.png; Display P3 (D65); a heading H2; fonts from Google Fonts; by the design team'), []);
  assert.deepEqual(kinds('valuesByMode: { S1: 12, S2: 8 }'), []);
  assert.deepEqual(messageFindings('Clean the docs\n\n# a comment git adds\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n'), []);
});

test('a word of the web a project happens to use is no project\'s: the name it really chose still is', () => {
  const dir = tempDir('web-words-');
  try {
    writeFileSync(join(dir, 'figma-component-props.snapshot.json'), JSON.stringify({
      components: { CardTile: { properties: { textContent: { type: 'TEXT' }, required: { type: 'BOOLEAN' }, download: { type: 'BOOLEAN' }, classList: { type: 'TEXT' }, quokkaLabel: { type: 'TEXT' } } } },
    }));
    const { terms } = projectTerms(dir);
    // The platform's own names for things. The engine writes them in its own files, so taking one for a secret
    // refuses an honest commit; four did before this list existed.
    for (const w of ['textcontent', 'required', 'download', 'classlist']) assert.equal(terms.has(w), false, `${w} is the web's word, not a project's`);
    // What the project actually named stays refused, which is the whole point of the guard.
    assert.equal(terms.has('quokkalabel'), true, [...terms.keys()].join(' '));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a component\'s parts keyed by their names are read as names, never stop the list being made', () => {
  const dir = tempDir('parts-keyed-');
  try {
    writeFileSync(join(dir, 'figma-structure.snapshot.json'), JSON.stringify({
      components: { QuokkaTile: { parts: { quokkaHandle: { h: 4 }, wombatCap: { name: 'wombatCapLabel' } } }, NumbatRow: { parts: ['numbatDot'] } },
    }));
    const { terms } = projectTerms(dir);
    for (const w of ['quokkahandle', 'wombatcaplabel', 'numbatdot']) assert.equal(terms.has(w), true, `${w}: ${[...terms.keys()].join(' ')}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the engine\'s own name is never a project\'s, and a hosted file is no repository', () => {
  const dir = tempDir('own-name-');
  try {
    // What a project's setup carries: its own name, the stylesheets its product loads at runtime, and the engine's own
    // public address - which the engine itself writes into the projects it works on. A host of their own is not
    // written here: this repository refuses a company host even an invented one, which is the guard working.
    writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({
      name: 'Quokka DS',
      paths: { themeCSSFrom: ['https://files.quokka.example/Design-System/light_desktop.css'] },
      engine: 'https://github.com/someone/rms-design-system-engine.git',
    }));
    const { terms } = projectTerms(dir);
    const has = (w) => terms.has(w);
    // The engine's own name, and the account a public repository sits under, say nothing about this project.
    assert.equal(has('rmsdesignsystemengine'), false, 'the engine\'s own name');
    assert.equal(has('someone'), false, 'nor the account it lives under');
    // A URL whose last part is a file is no repository, so its folder is not an owner and the file is not a name.
    assert.equal(has('designsystem'), false, 'a hosted stylesheet\'s folder is no repository owner');
    assert.equal(has('lightdesktop'), false, 'nor is the file a repository name');
    // What the project did choose is still refused, which is the point of the guard.
    assert.equal(has('quokkads'), true, [...terms.keys()].join(' '));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a pull request is opened only when its title and description carry nothing private', () => {
  const dir = tempDir('pr-gate-');
  const check = join(ROOT, '.githooks', 'private-check.mjs');
  const run = (title, body) => {
    const f = join(dir, 'body.md');
    writeFileSync(f, body);
    // PATH without gh: a run that reaches the opening would fail loudly instead of opening anything by accident.
    return spawnSync(process.execPath, [check, '--pr', '--title', title, '--body', f], { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
  };
  try {
    // The form that gets written by hand: an item code in parentheses, in the description.
    const bad = run('A fix', `## A control that moves nothing (${code('E', 82)})\n`);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /carries something private/);
    assert.match(bad.stderr, /the description  backlog item code/);
    assert.match(bad.stderr, /Nothing was opened/);
    // And in the title, which CI reads too but only once it is public.
    const titled = `Fixes [${code('E', 82)}] at last`;
    assert.equal(run(titled, 'Clean.\n').status, 1);
    assert.match(run(titled, 'Clean.\n').stderr, /the title  backlog item code/);
    // A clean one is not refused: it goes on to open the pull request, which fails here for want of gh, never for content.
    const clean = run('A control that moves nothing', 'A component that gives its own value back is bound on both sides.\n');
    assert.ok(!/carries something private/.test(clean.stderr), clean.stderr);
    // Told nothing to open, it says so rather than reading the first argument as a file.
    const bare = spawnSync(process.execPath, [check, '--pr'], { encoding: 'utf8' });
    assert.equal(bare.status, 2);
    assert.match(bare.stderr, /--pr needs --title/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// A computer that holds no one's project, said once (--none): the hooks check with no list there, and refuse until said.
function noneHome() {
  const home = tempDir('terms-said-none-');
  spawnSync(process.execPath, [join(ROOT, '.githooks', 'private-terms.mjs'), '--none'], { env: { ...process.env, RMS_PRIVATE_TERMS_DIR: home }, encoding: 'utf8' });
  return home;
}

test('the commit hooks refuse a private change and let a clean one through', () => {
  const dir = tempDir('private-check-'), home = noneHome();
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
    git('init', '-q'); git('config', 'user.email', 'demo@example.com'); git('config', 'user.name', 'Demo');
    const check = (...a) => spawnSync(process.execPath, [join(ROOT, '.githooks', 'private-check.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '', RMS_PRIVATE_TERMS_DIR: home } });
    // The check reads the staged diff of the repository it runs in: run it from a copy of itself there.
    execFileSync('mkdir', ['-p', join(dir, '.githooks')]);
    for (const f of ['private-check.mjs', 'private-terms.mjs']) execFileSync('cp', [join(ROOT, '.githooks', f), join(dir, '.githooks', f)]);
    const staged = () => spawnSync(process.execPath, [join(dir, '.githooks', 'private-check.mjs'), '--staged'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '', RMS_PRIVATE_TERMS_DIR: home } });
    writeFileSync(join(dir, 'a.md'), 'A clean line about tokens.\n'); git('add', 'a.md');
    assert.equal(staged().status, 0, staged().stderr);
    writeFileSync(join(dir, 'b.md'), `Mail ${'some.one'}@${'mail'}.com about it (${code('I', 42)}).\n`); git('add', 'b.md');
    const r = staged();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /b\.md:1 {2}email address/);
    assert.match(r.stderr, /backlog item code/);
    const msg = join(dir, 'MSG'); writeFileSync(msg, `Fix it, ${code('E', 7)}: done\n\n// ${code('G', 5)}: why\n`);
    assert.equal(check('--message', msg).status, 1);
    writeFileSync(msg, 'Fix the chip radius\n');
    assert.equal(check('--message', msg).status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); }
});

// ── What leaks without naming anyone ───────────────────────────────────────────────────────────────────────────
// Every planted case is built from parts: this file is checked too, and must carry none of them.
const j = (...p) => p.join('');

test('a Figma file key, a company host, a path on a computer and a secret are refused', () => {
  assert.ok(kinds(`see https://www.figma.com/${'design'}/${j('Zq8', 'Yw7', 'Xv6', 'Wu5', 'Vt4', 'Us3', 'Tr2')}/file`).includes('Figma file key'));
  assert.ok(kinds(`"figmaFileKey": "${j('Qa1', 'Sb2', 'Tc3', 'Ud4', 'Ve5', 'Wf6')}"`).includes('Figma file key'));
  assert.ok(kinds(`clone https://${j('git', 'lab')}.${j('glo', 'bex')}.com/web/lib`).includes('a company host'));
  assert.ok(kinds(`https://${j('ji', 'ra')}.${j('glo', 'bex')}.io/browse/X-1`).includes('a company host'));
  assert.ok(kinds(`the wiki at https://docs.${j('glo', 'bex')}.${j('inter', 'nal')}/a`).includes('a company host'));
  assert.ok(kinds(`ssh ${j('19', '2.168')}.1.20`).includes('a company host'));
  assert.ok(kinds(`open ${'/'}${j('Us', 'ers')}/${j('ja', 'ne')}/Documents/acme`).includes('a path on someone\'s computer'));
  assert.ok(kinds(`at ${'/'}${j('ho', 'me')}/${j('ja', 'ne')}/src`).includes('a path on someone\'s computer'));
  assert.ok(kinds(`C:${'\\'}${j('Us', 'ers')}${'\\'}${j('ja', 'ne')}${'\\'}ds`).includes('a path on someone\'s computer'));
  assert.ok(kinds(`a scratch folder: -${j('Us', 'ers')}-${j('ja', 'ne')}-Documents-x`).includes('a path on someone\'s computer'));
  for (const t of [j('fi', 'gd_', 'a'.repeat(30)), j('gh', 'p_', 'b'.repeat(36)), j('github', '_pat_', 'c'.repeat(40)), j('gl', 'pat-', 'd'.repeat(22)),
    j('s', 'k-ant-', 'e'.repeat(30)), j('AK', 'IA', 'ABCDEFGHIJKLMNOP'), j('xo', 'xb-', '1'.repeat(12)), j('-----BEGIN ', 'RSA PRIVATE', ' KEY-----')]) {
    assert.ok(kinds(`token: ${t}`).includes('a secret'), t.slice(0, 6));
  }
});

test('placeholders and public addresses are not private', () => {
  assert.deepEqual(kinds('https://www.figma.com/design/AbCdEf123456XyZ/demo and https://gitlab.com/acme/ui and https://github.com/acme/ui'), []);
  assert.deepEqual(kinds('git@gitlab.example.com:acme/ds.git, https://git.acme.io/ds, https://code.acme.example, https://wiki.example.com'), []);
  assert.deepEqual(kinds('/Users/me/dev/ds, /home/user/engine, /Users/you/My Projects, http://localhost:5173, 127.0.0.1'), []);
  assert.deepEqual(kinds('C:\\Users\\${name}\\ds and /Users/<you>/ds'), []);
});

test('a font, an image outside the fixtures and a copied Figma file are refused; an invented fixture is not', async () => {
  const { fileFindings } = await import('../.githooks/private-check.mjs');
  const k = (f, text = '') => fileFindings(f, () => text).map((x) => x.kind);
  assert.ok(k('assets/Brand-Bold.woff2').includes('a font file'));
  assert.ok(k('test/fixtures/demo/Brand.otf').includes('a font file'), 'a font is refused even in a fixture');
  assert.ok(k('docs/screen.png').includes('a private file'));
  assert.ok(k('logo.svg').includes('a private file'));
  assert.deepEqual(k('test/fixtures/demo-ds/shot.png'), []);
  const nodes = JSON.stringify(Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`c${i}`, { nodeId: `${100 + i}:${200 + i}` }])));
  assert.ok(k('snapshots/figma-structure.json', nodes).includes('data copied from a Figma file'));
  assert.deepEqual(k('test/fixtures/demo-ds/figma-structure.json', nodes), []);
  assert.deepEqual(k('src/small.json', '{"a": "1:2"}'), []);
});

test('a project the engine worked on gives its own names, and only those a person chose', async () => {
  const { projectTerms } = await import('../.githooks/private-terms.mjs');
  const dir = tempDir('terms-');
  try {
    const name = j('Zor', 'ble');
    writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: `${name} DS`, figmaUrl: `https://www.figma.com/design/${j('Pq9', 'Or8', 'Ns7', 'Mt6', 'Lu5', 'Kv4')}/x` }));
    writeFileSync(join(dir, 'figma-component-props.snapshot.json'), JSON.stringify({ [j('header', 'Quokka')]: { nodeId: '1:2', properties: { [j('show', 'Wombat') + '#1:2']: { type: 'BOOLEAN' }, size: { type: 'VARIANT', variantOptions: [j('Zib', 'bets'), 'large'] } } }, buttonPrimary: { nodeId: '1:3', properties: {} } }));
    writeFileSync(join(dir, 'figma-vars.snapshot.json'), JSON.stringify({ typography: { [j('Glim', 'mox')]: { 'base/font/family': j('Plo', 'nk Sans'), [j('quok', 'ka')]: 1 } } }));
    writeFileSync(join(dir, 'figma-structure.snapshot.json'), JSON.stringify({ components: { [j('header', 'Quokka')]: { paddingVar: 'x', radiusPx: 4 } } }));
    const t = [...projectTerms(dir).terms.keys()];
    for (const want of [j('zor', 'ble'), j('header', 'quokka'), j('show', 'wombat'), j('plo', 'nksans'), j('pq9', 'or8', 'ns7', 'mt6', 'lu5', 'kv4')]) assert.ok(t.includes(want), want);
    // One plain word counts only where a dictionary can tell it is no word (a computer without one counts none).
    const dict = ['/usr/share/dict/words', '/usr/share/dict/web2', '/usr/dict/words', '/usr/share/dict/american-english'].some((f) => { try { return statSync(f).isFile(); } catch { return false; } });
    if (dict) for (const want of [j('zib', 'bets'), j('glim', 'mox')]) assert.ok(t.includes(want), want);
    for (const not of ['buttonprimary', 'large', 'paddingvar', 'radiuspx', 'nodeid', 'size']) assert.ok(!t.includes(not), not);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the names of the projects on this computer are refused in a commit, and an allowed one is not', () => {
  const home = tempDir('terms-home-');
  const proj = tempDir('terms-proj-');
  try {
    const comp = j('header', 'Quokka');
    writeFileSync(join(proj, 'ds-config.json'), '{}');
    writeFileSync(join(proj, 'figma-component-props.snapshot.json'), JSON.stringify({ [comp]: { properties: {} }, [j('card', 'Wombat')]: { properties: {} } }));
    writeFileSync(join(proj, 'figma-vars.snapshot.json'), JSON.stringify({ typography: { light: { 'base/font/family': `${j('Zor', 'ble')} ${j('Gro', 'tesk')}` } } }));
    writeFileSync(join(home, 'private-projects.json'), JSON.stringify({ projects: [proj] }));
    const env = { ...process.env, RMS_PRIVATE_TERMS_DIR: home };
    const text = join(home, 'say.txt');
    const check = () => spawnSync(process.execPath, [join(ROOT, '.githooks', 'private-check.mjs'), '--text', text], { encoding: 'utf8', env });
    writeFileSync(text, `the ${comp} and the card-wombat\n`);
    const r = check();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /a project's own name: headerquokka/);
    assert.match(r.stderr, /a project's own name: cardwombat/, 'a kebab-case spelling is the same name');
    writeFileSync(text, `set in ${j('Zor', 'ble')} ${j('Gro', 'tesk')}, the brand font\n`);
    assert.match(check().stderr, /a project's own name: zorblegrotesk/, 'a font written as words apart is found in prose');
    writeFileSync(text, 'a header, quokka and a card wombat in a sentence\n');
    assert.equal(check().status, 0, 'words apart in a sentence make no name');
    spawnSync(process.execPath, [join(ROOT, '.githooks', 'private-terms.mjs'), '--allow', comp], { env });
    writeFileSync(text, `the ${comp}\n`);
    assert.equal(check().status, 0, check().stderr);
  } finally { rmSync(home, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }); }
});

test('a project is never remembered from a temporary folder or while tests run', async () => {
  const { rememberProject } = await import('../.githooks/private-terms.mjs');
  const dir = tempDir('remember-');
  try { writeFileSync(join(dir, 'ds-config.json'), '{}'); assert.equal(rememberProject(dir), false); } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a push is refused for any commit it sends: its lines, its files, its author', () => {
  const dir = tempDir('private-push-'), home = noneHome();
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'demo@example.com'); git('config', 'user.name', 'Demo');
    execFileSync('mkdir', ['-p', join(dir, '.githooks')]);
    for (const f of ['private-check.mjs', 'private-terms.mjs']) execFileSync('cp', [join(ROOT, '.githooks', f), join(dir, '.githooks', f)]);
    const push = (stdin) => spawnSync(process.execPath, [join(dir, '.githooks', 'private-check.mjs'), '--push'], { cwd: dir, encoding: 'utf8', input: stdin, env: { ...process.env, CI: '', RMS_PRIVATE_TERMS_DIR: home } });
    writeFileSync(join(dir, 'a.md'), 'A clean line.\n'); git('add', '-A'); git('commit', '-qm', 'Clean', '--no-verify');
    const clean = git('rev-parse', 'HEAD').trim();
    assert.equal(push(`refs/heads/main ${clean} refs/heads/main ${'0'.repeat(40)}\n`).status, 0);
    writeFileSync(join(dir, 'b.md'), `See https://${j('git', 'lab')}.${j('glo', 'bex')}.com/x\n`); git('add', '-A'); git('commit', '-qm', 'Docs', '--no-verify');
    writeFileSync(join(dir, 'Brand.woff2'), 'x'); git('add', '-A');
    git('-c', `user.email=${j('ja', 'ne')}@${j('gm', 'ail')}.com`, 'commit', '-qm', 'Font', '--no-verify');
    const head = git('rev-parse', 'HEAD').trim();
    const r = push(`refs/heads/main ${head} refs/heads/main ${clean}\n`);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /b\.md:1 {2}a company host/);
    assert.match(r.stderr, /Brand\.woff2 {2}a font file/);
    assert.match(r.stderr, /its author {2}a personal address/);
    assert.doesNotMatch(r.stderr, /a\.md/, 'a commit the remote already has is not checked again');
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); }
});

test('a project name hashed here is refused as an identifier, with no list on the computer (the cloud, GitHub), and never in prose', async () => {
  const { FORBIDDEN_TERMS, termHits, privateFindings, hash } = await import('../.githooks/private-check.mjs');
  const name = 'quokkatile';   // invented: stands for a project's component name
  FORBIDDEN_TERMS.add(hash(name));
  try {
    for (const written of ['<QuokkaTile />', 'quokka-tile', 'quokka_tile', 'const quokkaTile = 1']) assert.ok(termHits(written) > 0, written);
    assert.equal(termHits('a quokka and a tile'), 0, 'words apart in a sentence are not a name');
    assert.ok(privateFindings('import QuokkaTile from "./x"').some((f) => /own name/.test(f.kind) && !/quokka/i.test(f.what)), 'refused, without saying the name');
  } finally { FORBIDDEN_TERMS.delete(hash(name)); }
});

test('the hooks refuse while this computer\'s list was never said; one that holds none says so once; CI checks without it', () => {
  const home = tempDir('terms-unsaid-'), dir = tempDir('terms-msg-');
  try {
    const msg = join(dir, 'MSG'); writeFileSync(msg, 'Fix the chip radius\n');
    const run = (file, args, env) => spawnSync(process.execPath, [join(ROOT, '.githooks', file), ...args], { encoding: 'utf8', env: { ...process.env, RMS_PRIVATE_TERMS_DIR: home, ...env } });
    const unsaid = run('private-check.mjs', ['--message', msg], { CI: '' });
    assert.equal(unsaid.status, 1, 'knowing no project, it would refuse no one\'s and look green');
    assert.match(unsaid.stderr, /no project names are known on this computer/);
    assert.match(unsaid.stderr, /--none/);
    assert.equal(run('private-check.mjs', ['--message', msg], { CI: 'true' }).status, 0, 'CI has no list by design: the hashed names are its own');
    assert.equal(run('private-check.mjs', ['--text', msg], { CI: '' }).status, 0, 'reading a text is no gate');
    assert.equal(run('private-terms.mjs', ['--none'], {}).status, 0);
    assert.equal(run('private-check.mjs', ['--message', msg], { CI: '' }).status, 0, 'said once, the hooks check with no list');
    // A computer that holds a project cannot say it holds none.
    writeFileSync(join(home, 'private-projects.json'), JSON.stringify({ projects: [dir] }));
    assert.equal(run('private-terms.mjs', ['--none'], {}).status, 2);
  } finally { rmSync(home, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); }
});

test('a project\'s people are its names too: each one\'s whole name and account, never a bot, a shared mailbox or this computer\'s own person', async () => {
  const { authorsOf } = await import('../.githooks/private-terms.mjs');
  const log = [
    ['Acme Tester', 'acme.tester@acme.example'],
    ['Acme Tester', 'atester@acme.example'],   // the same person again: once
    ['dependabot[bot]', '49699333+dependabot[bot]@users.noreply.github.com'],
    ['Build', 'build@acme.example'],
    ['Owner Role', 'owner.role@example.com'],   // this computer's own person
    ['Acme Designer', 'info@acme.example'],     // a shared mailbox gives no account
  ].map((x) => x.join('\t')).join('\n');
  const git = (args) => (args.includes('log') ? log : args.includes('user.name') ? 'Owner Role\n' : 'owner.role@example.com\n');
  assert.deepEqual(authorsOf('/x', { git }), [{ name: 'Acme Tester', users: ['atester'] }, { name: 'Acme Designer', users: [] }], 'an account that is the name already adds nothing');
  // In a project, the whole name is a term and words apart too, as a project's own name is.
  const dir = tempDir('terms-people-');
  try {
    const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    writeFileSync(join(dir, 'ds-config.json'), '{}');
    g('init', '-q'); g('add', '-A'); g('-c', 'user.name=Acme Tester', '-c', 'user.email=acme.tester@acme.example', 'commit', '-qm', 'first');
    const t = projectTerms(dir);
    assert.ok(t.terms.has('acmetester'), [...t.terms.keys()].join(' '));
    assert.ok(t.phrases.includes('acmetester'), 'matched in prose too, as words apart');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('hashing the names keeps every one already there and drops only what was allowed', () => {
  const engine = tempDir('terms-engine-'), home = tempDir('terms-list-'), proj = tempDir('terms-proj-');
  try {
    execFileSync('mkdir', ['-p', join(engine, '.githooks')]);
    for (const f of ['private-check.mjs', 'private-terms.mjs']) execFileSync('cp', [join(ROOT, '.githooks', f), join(engine, '.githooks', f)]);
    const h = (x) => execFileSync(process.execPath, ['-e', `process.stdout.write(require('node:crypto').createHash('sha256').update(${JSON.stringify(x)}).digest('hex').slice(0, 16))`], { encoding: 'utf8' });
    const file = join(engine, '.githooks', 'private-check.mjs');
    const older = h('olderprojectword'), allowed = 'acmewidgetkit';
    // A block that already holds a name from a project no longer on this computer, and one a person will allow.
    const src = execFileSync('cat', [file], { encoding: 'utf8' }).replace(/(\/\/ BEGIN hashed project names\n)[\s\S]*?(\/\/ END hashed project names)/, `$1export const FORBIDDEN_TERMS = new Set([\n  '${older}',\n  '${h(allowed)}',\n]);\nexport const FORBIDDEN_PHRASES = new Set([]);\n$2`);
    writeFileSync(file, src);
    writeFileSync(join(proj, 'ds-config.json'), JSON.stringify({ name: 'Acme Widget Kit' }));
    writeFileSync(join(home, 'private-projects.json'), JSON.stringify({ projects: [proj] }));
    const env = { ...process.env, RMS_PRIVATE_TERMS_DIR: home };
    spawnSync(process.execPath, [join(engine, '.githooks', 'private-terms.mjs'), '--allow', allowed], { env, encoding: 'utf8' });
    const r = spawnSync(process.execPath, [join(engine, '.githooks', 'private-terms.mjs'), '--hashes'], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const block = /BEGIN hashed project names\n([\s\S]*?)\/\/ END hashed project names/.exec(execFileSync('cat', [file], { encoding: 'utf8' }))[1];
    assert.ok(block.includes(older), 'a name once refused is never forgotten');
    assert.ok(!block.includes(h(allowed)), 'what a person allowed leaves the list');
    assert.ok(block.includes(h('widget')) || block.split("'").length > 5, 'the project\'s own names came in');
  } finally { for (const d of [engine, home, proj]) rmSync(d, { recursive: true, force: true }); }
});

test('a person by name or account is refused, invented ones too; a role, a typeface, a product and the owner are not', async () => {
  const { privateFindings } = await import('../.githooks/private-check.mjs');
  const person = (t) => privateFindings(t, { names: false }).filter((f) => f.kind === 'a person\'s name').map((f) => f.what);
  const first = j('Mari', 'ana'), last = j('Quo', 'kka');   // a common first name and an invented surname
  assert.deepEqual(person(`Reviewed by ${first} ${last}.`), [`${first} ${last}`]);
  assert.deepEqual(person(`Signed ${first} da ${last}.`), [`${first} da ${last}`], 'with a particle');
  assert.deepEqual(person(`the account ${first.toLowerCase()}.${last.toLowerCase()} committed it`), [`${first.toLowerCase()}.${last.toLowerCase()}`]);
  assert.deepEqual(person(`under ${first.toLowerCase()}_${last.toLowerCase()} too`), [`${first.toLowerCase()}.${last.toLowerCase()}`]);
  for (const fine of ['the QA Lead signs it', 'qa.lead commits', `set in ${j('Sof', 'ia')} Pro`, 'Max Width and Will Change', 'Design Tokens', `${first.toLowerCase()}.${last.toLowerCase()}@example.com`, `files/${first.toLowerCase()}.json`]) assert.deepEqual(person(fine), [], fine);
});

test('a pull request lists the names its changes add, and opens only once they were read', () => {
  const remote = tempDir('pr-names-remote-'), dir = tempDir('pr-names-'), home = noneHome();
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: remote });
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'qa@example.com'); git('config', 'user.name', 'QA');
    execFileSync('mkdir', ['-p', join(dir, '.githooks')]);
    for (const f of ['private-check.mjs', 'private-terms.mjs']) execFileSync('cp', [join(ROOT, '.githooks', f), join(dir, '.githooks', f)]);
    writeFileSync(join(dir, 'a.md'), 'A clean line.\n'); git('add', '-A'); git('commit', '-qm', 'base', '--no-verify');
    git('remote', 'add', 'origin', remote); git('push', '-q', 'origin', 'main');
    git('switch', '-q', '-c', 'change');
    const company = `${j('Nor', 'thwind')} ${j('Tra', 'ders')}`;   // invented, as the rules ask
    writeFileSync(join(dir, 'b.md'), `Built for ${company}.\n`); git('add', '-A'); git('commit', '-qm', 'change', '--no-verify');
    const body = join(dir, 'BODY'); writeFileSync(body, 'A change.\n');
    const pr = (...more) => spawnSync(process.execPath, [join(dir, '.githooks', 'private-check.mjs'), '--pr', '--title', 'A change', '--body', body, ...more, '--', '--base', 'main'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '', PATH: process.env.PATH.split(':').filter((p) => !/gh|homebrew|local/.test(p)).join(':'), RMS_PRIVATE_TERMS_DIR: home } });
    const unread = pr();
    assert.equal(unread.status, 3, unread.stderr);
    assert.match(unread.stderr, new RegExp(company));
    assert.notEqual(pr('--names-read').status, 3, 'read: it goes on to open the pull request');
  } finally { for (const d of [remote, dir, home]) rmSync(d, { recursive: true, force: true }); }
});

test('the company a project is for is one of its names: said once here or read from its profile, asked once, and only where the list is kept', async () => {
  const home = tempDir('terms-company-'), proj = tempDir('terms-company-proj-');
  const was = process.env.RMS_PRIVATE_TERMS_DIR;
  process.env.RMS_PRIVATE_TERMS_DIR = home;
  try {
    const m = await import('../.githooks/private-terms.mjs');
    writeFileSync(join(proj, 'ds-config.json'), '{}');
    assert.equal(m.askCompany(proj), false, 'a computer that keeps no list is never asked');
    writeFileSync(join(home, 'private-projects.json'), JSON.stringify({ projects: [realpathSync(proj)] }));
    assert.equal(m.askCompany(proj), true, 'a project it remembers, with no company said');
    assert.equal(m.askCompany(proj), false, 'asked once');
    const company = `${j('North', 'wind')} ${j('Hold', 'ings')}`;   // invented, as the rules ask
    assert.equal(m.rememberCompany(proj, company), true);
    assert.deepEqual(m.companyNames(proj), [company]);
    const t = m.projectTerms(proj);
    assert.ok(t.terms.has(j('northwind', 'holdings')), 'the whole name');
    assert.ok(t.phrases.includes(j('northwind', 'holdings')), 'and as words apart, in prose');
    writeFileSync(join(proj, 'design-system-engine-profile.json'), JSON.stringify({ profile: 1, name: j('Quokka', ' Labs'), client: j('quokka', 'labs') }));
    assert.deepEqual(m.companyNames(proj), [company, j('Quokka', ' Labs'), j('quokka', 'labs')], 'a profile says what the team calls it');
    assert.ok(!JSON.stringify(m.projectTerms(proj)).includes('undefined'));
  } finally {
    if (was === undefined) delete process.env.RMS_PRIVATE_TERMS_DIR; else process.env.RMS_PRIVATE_TERMS_DIR = was;
    for (const d of [home, proj]) rmSync(d, { recursive: true, force: true });
  }
});

// An old glob's deprecation notice, as npm copies it into a lockfile, tells you to write to its author: the registry's
// words, never this repository's. Its addresses and people are not read; anything else in it still is.
test('a lockfile\'s deprecation notice is the registry\'s, not ours: its addresses are not read, elsewhere they are', async () => {
  const { registryNotice } = await import('../.githooks/private-check.mjs');
  const notice = '      "deprecated": "Old versions are not supported. Support may be purchased by contacting someone@example.org",';
  assert.equal(registryNotice('test/.cra-tools/package-lock.json', notice), true);
  assert.equal(registryNotice('package-lock.json', notice), true);
  assert.equal(registryNotice('test/.cra-tools/package.json', notice), false, 'only a lockfile');
  assert.equal(registryNotice('test/.cra-tools/package-lock.json', '      "license": "ISC",'), false, 'only its deprecated line');
  assert.equal(registryNotice('docs/setup.md', notice), false);
});
