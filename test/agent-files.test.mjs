// What an agent needs to build with the system, carried inside each release (agent-files.mjs): which package gets the
// folder and how, what goes in it, what stays home, and which files changed between two versions. In every framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { settingsChange, routeOf, changedBetween, changedLine, agentPackages, blockPatch, BLOCK_START } from '../lib/agent-files.mjs';
import { packList } from '../lib/package-check.mjs';
import { recordRelease } from '../lib/releases.mjs';
import { KINDS, acmeSystem, engine, git, put, read, PACKAGE, sources, CONFIG } from './acme-release.mjs';
import { route } from '../lib/route.mjs';
import { makeFixture } from './helpers.mjs';

const DIFF = '.design-system-engine-out/handback/agent-files.diff';
const FILES = ['badge.contract.json', 'button.contract.json', 'catalog.json', 'checks.json', 'llms.txt', 'release.json', 'rules.md', 'tokens.css', 'tokens.json', 'tokens.md'];

for (const kind of Object.keys(KINDS)) test(`${kind}: one folder goes into the package, as a patch that applies, and npm packs all of it`, () => {
  const { dir } = acmeSystem(kind), r = engine(dir, '--agent-files');
  assert.equal(r.code, 0, r.out);
  assert.ok(r.out.includes(`@acme/ui 1.0.0 (${kind}): 10 files in agent-files/`), r.out);
  assert.match(r.out, /2 contracts: badge, button/);
  assert.match(r.out, /npm packs every one of them/);
  // Nothing is written in the system until the team applies it, and nothing but the engine's own folder exists.
  assert.equal(git(dir, 'status', '--porcelain').trim(), '');
  git(dir, 'apply', DIFF);
  assert.deepEqual(readdirSync(join(dir, 'agent-files')).sort(), FILES);
  if (kind === 'Angular') assert.deepEqual(JSON.parse(read(dir, 'ng-package.json')).assets, ['agent-files/**/*']);
  assert.deepEqual(JSON.parse(read(dir, 'package.json')).files, ['src', 'agent-files']);
  const packed = packList(dir);
  for (const f of FILES) assert.ok(packed.includes(`agent-files/${f}`), f);
  const c = JSON.parse(read(dir, 'agent-files/button.contract.json'));
  assert.deepEqual(c.props.find((p) => p.name === 'Size').code.options, ['M', 'L']);
  assert.equal(c.version, undefined);   // the release's version is the one that counts
  assert.match(read(dir, 'agent-files/llms.txt'), /@acme\/ui 1\.0\.0.*\n[\s\S]*button\.contract\.json/);
  assert.match(read(dir, 'agent-files/tokens.md'), /`var\(--accent\)`/);
  assert.match(engine(dir, '--agent-files').out, /up to date with the system: nothing to apply/);
});

test('the settings keep their own layout, whatever they say a package publishes', () => {
  const files = { kind: 'files', file: 'package.json' };
  assert.equal(settingsChange(files, '{ "name": "a", "files": ["dist"] }').text, '{ "name": "a", "files": ["dist", "agent-files"] }');
  assert.equal(settingsChange(files, '{\n  "files": []\n}\n').text, '{\n  "files": ["agent-files"]\n}\n');
  for (const has of ['["agent-files"]', '["./agent-files/"]', '["agent-files/**"]', '["**/*"]', '["."]']) { const src = `{ "files": ${has} }`; assert.equal(settingsChange(files, src).text, src); }
  // No "files": everything goes. A map of paths hides what it does not list.
  const all = { kind: 'everything', file: 'package.json' };
  assert.equal(settingsChange(all, '{ "main": "a.js" }').text, '{ "main": "a.js" }');
  assert.deepEqual(JSON.parse(settingsChange(all, '{\r\n  "exports": {\r\n    ".": "./a.js"\r\n  }\r\n}\r\n').text).exports, { '.': './a.js', './agent-files/*': './agent-files/*' });
  assert.equal(settingsChange(all, '{\r\n  "exports": {\r\n    ".": "./a.js"\r\n  }\r\n}\r\n').text.replace(/\r\n/g, '').includes('\n'), false);
  for (const ex of ['"./a.js"', '{ "import": "./a.js" }', '{ "./*": "./*" }']) { const src = `{ "exports": ${ex} }`; assert.equal(settingsChange(all, src).text, src); }
  const ng = { kind: 'angular', file: 'ng-package.json' };
  assert.deepEqual(JSON.parse(settingsChange(ng, '{ "assets": ["README.md"] }').text).assets, ['README.md', 'agent-files/**/*']);
  assert.equal(settingsChange(ng, '{ "assets": [{ "input": "agent-files", "glob": "**/*", "output": "agent-files" }] }').text.match(/agent-files/g).length, 2);
});

test('a set-up that does not allow it is said, with what to do by hand, and the settings are left alone', () => {
  const at = (files) => routeOf(makeFixture(files), files['package.json'] ?? {});
  assert.match(at({ 'ng-package.js': 'module.exports = {}' }).refused, /is a script/);
  assert.match(at({ 'package.json': { name: 'a', publishConfig: { directory: 'dist' } } }).refused, /published from dist/);
  assert.match(at({ 'package.json': { name: 'a', scripts: { release: 'npm run build && npm publish ./dist --access public' } } }).byHand, /copy agent-files\/ into dist/);
  assert.equal(at({ 'package.json': { name: 'a', scripts: { release: 'npm publish --access public' } } }).refused, undefined);
  const { dir } = acmeSystem('React', { pkg: { publishConfig: { directory: 'dist' } } }), r = engine(dir, '--agent-files');
  assert.match(r.out, /The set-up does not allow it by itself: it is published from dist[\s\S]*By hand: have that build copy/);
  git(dir, 'apply', DIFF);
  assert.equal(git(dir, 'diff', '--name-only').trim(), '');
  assert.ok(existsSync(join(dir, 'agent-files', 'release.json')));
});

test('a folder npm or git would still leave out is found here, not in a product', () => {
  const npm = acmeSystem('React', { pkg: { files: undefined }, files: { '.npmignore': 'agent-files/*.md\n' } }), r = engine(npm.dir, '--agent-files');
  assert.equal(r.code, 1);
  assert.match(r.out, /npm would still leave out rules\.md, tokens\.md/);
  const ignored = acmeSystem('React', { files: { '.gitignore': '.design-system-engine-out/\nagent-files/\n' } });
  assert.match(engine(ignored.dir, '--agent-files').out, /git ignores agent-files\/ here/);
});

test('several packages in one repository: each carries the components its own folder holds', () => {
  const src = sources('React'), { dir } = acmeSystem('React');
  const files = CONFIG('React').componentFiles;
  put(dir, {
    'package.json': { name: 'acme', private: true, workspaces: ['packages/*'] },
    'packages/actions/package.json': PACKAGE('React', '2.1.0').replace('@acme/ui', '@acme/actions'), 'packages/actions/src/AcButton.tsx': src['src/AcButton.tsx'],
    'packages/labels/package.json': PACKAGE('React', '1.4.0').replace('@acme/ui', '@acme/labels'), 'packages/labels/src/AcBadge.tsx': src['src/AcBadge.tsx'],
    'packages/inside/package.json': { name: '@acme/inside', private: true, peerDependencies: { react: '*' } },
    'packages/vue/package.json': { name: '@acme/vue', version: '1.0.0', peerDependencies: { vue: '>=3' } },
    'ds-config.json': { ...CONFIG('React'), componentFiles: { button: `packages/actions/${files.button}`, badge: `packages/labels/${files.badge}` } },
  });
  git(dir, 'rm', '-q', 'src/AcButton.tsx', 'src/AcBadge.tsx'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'packages');
  const r = engine(dir, '--agent-files');
  assert.match(r.out, /@acme\/actions 2\.1\.0 \(React\): 9 files in packages\/actions\/agent-files\//);
  assert.match(r.out, /@acme\/vue 1\.0\.0 \(Vue\): nothing proposed, none of the components read here is in its folder/);
  assert.doesNotMatch(r.out, /@acme\/inside/);
  git(dir, 'apply', DIFF);
  assert.deepEqual(Object.keys(JSON.parse(read(dir, 'packages/actions/agent-files/catalog.json')).components), ['button']);
  assert.deepEqual(Object.keys(JSON.parse(read(dir, 'packages/labels/agent-files/catalog.json')).components), ['badge']);
  assert.deepEqual(JSON.parse(read(dir, 'design-system-engine-releases.json')).agentFiles.map((x) => `${x.package} ${x.version}`), ['@acme/actions 2.1.0', '@acme/labels 1.4.0']);
});

test('the libraries of an Angular workspace are its packages too', () => {
  const dir = makeFixture({ 'package.json': { name: 'work', private: true }, 'angular.json': { projects: { ui: { projectType: 'library', root: 'projects/ui' }, app: { projectType: 'application', root: 'projects/app' } } }, 'projects/ui/package.json': { name: '@acme/ui', peerDependencies: { '@angular/core': '>=17' } }, 'projects/ui/ng-package.json': {}, 'projects/app/package.json': { name: 'app' } });
  const got = agentPackages(dir, { button: 'projects/ui/src/button.ts' });
  assert.deepEqual(got.map((p) => [p.pkg.name, p.framework, p.route.kind, p.components]), [['@acme/ui', 'Angular', 'angular', ['button']]]);
});

test('what the team marked internal stays home, and so does everything private', () => {
  const props = sources('React')['figma/props.json'];
  const internal = { ...props, badge: { ...props.badge, description: 'Only ours. @internal' }, '.draft': { nodeId: '30:1', properties: {} } };
  const vars = { ...sources('React')['figma/vars.json'] }; vars.color = { light: { ...vars.color.light, 'lab/color': '#ff00ff' } };
  const { dir } = acmeSystem('React', {
    config: { agentFiles: { internal: ['lab/*'] }, products: { Harbor: { dir: '../harbor' } } },
    files: { 'figma/props.json': internal, 'figma/vars.json': vars, 'src/theme.css': '/* ask sam@example.com */\n:root { --accent: #1f5fd6; --text: #1b2433; --gap-s: 4px; --lab: #ff00ff; }\n.ac-button { background: var(--accent); }\n',
      'contract.authored.json': { components: { button: { notes: 'Lee owes us a decision', whenNotToUse: 'See https://www.figma.com/design/abc/Acme?node-id=1-2 or write to sam@example.com, or ' + `/${'Users'}/sam/notes.md`, description: 'Use it for an action, never a badge.' } } } },
  });
  const r = engine(dir, '--agent-files');
  assert.match(r.out, /1 contract: button/);
  assert.match(r.out, /left out, marked internal: 1 component: badge \(@internal in its description\)/);
  assert.match(r.out, /left out, marked internal: 1 token: lab\/color \(agentFiles\.internal in ds-config\.json\)/);
  git(dir, 'apply', DIFF);
  const all = readdirSync(join(dir, 'agent-files')).map((f) => read(dir, 'agent-files', f)).join('\n');
  assert.doesNotMatch(all, /figma\.com|sam@example|\/Users\/|Lee owes|Harbor|10:1|#ff00ff|--lab\b|ac-badge|Only ours/);
});

test('the record says which files changed between two versions, and recording a breaking change keeps it', () => {
  const { dir } = acmeSystem('Vue');
  engine(dir, '--agent-files'); git(dir, 'apply', DIFF); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', '1.0.0');
  put(dir, { ...sources('Vue', { sizes: ['M'] }), 'package.json': read(dir, 'package.json').replace('1.0.0', '1.1.0') });
  const r = engine(dir, '--agent-files');
  assert.match(r.out, /since 1\.0\.0: changed: button's contract/);
  assert.doesNotMatch(r.out, /since 1\.0\.0:.*badge|since 1\.0\.0:.*token reference|since 1\.0\.0:.*the rules/);
  git(dir, 'apply', DIFF);
  recordRelease(dir, { version: '2.0.0', changes: [{ kind: 'prop', component: 'button' }] });
  const doc = JSON.parse(read(dir, 'design-system-engine-releases.json'));
  assert.deepEqual(doc.agentFiles.map((x) => x.version), ['1.0.0', '1.1.0']);
  assert.deepEqual(doc.releases.map((x) => x.version), ['2.0.0']);
  assert.deepEqual(changedBetween({ a: '1', b: '1' }, { b: '2', c: '1' }), { added: ['c'], removed: ['a'], changed: ['b'] });
  assert.equal(changedLine({ added: [], removed: ['x.contract.json'], changed: ['rules.md'] }), "changed: the rules (rules.md) · gone: x's contract");
  assert.equal(changedLine({ added: [], removed: [], changed: [] }), 'nothing changed');
});

test("the product's block names the work that calls for each file, in the file each agent reads", () => {
  const rel = [{ package: '@acme/ui', version: '1.0.0' }];
  const fresh = makeFixture({ 'package.json': {} }), b = blockPatch(fresh, rel);
  assert.deepEqual(b.files, ['AGENTS.md', 'CLAUDE.md']);
  git(fresh, 'init', '-q'); put(fresh, { 'b.diff': b.diff }); git(fresh, 'apply', 'b.diff');
  const text = read(fresh, 'AGENTS.md');
  for (const job of ['Building or changing a screen', 'Choosing a component', 'Writing a colour']) assert.ok(text.includes(job), job);
  assert.ok(text.includes('node_modules/@acme/ui/agent-files/'));
  assert.equal(read(fresh, 'CLAUDE.md'), '@AGENTS.md\n');
  assert.equal(blockPatch(fresh, rel).diff, '');
  // Its own words stay, and a second package is written in the same block.
  const own = makeFixture({ 'CLAUDE.md': '# Ours\r\n\r\nBe kind.\r\n', 'AGENTS.md': `# A\n\n${text}\nLast.\n` }), two = blockPatch(own, [...rel, { package: '@acme/icons', version: '1.0.0' }]);
  assert.deepEqual([...two.files].sort(), ['AGENTS.md', 'CLAUDE.md']);
  git(own, 'init', '-q'); put(own, { 'b.diff': two.diff }); git(own, 'apply', 'b.diff');
  assert.equal(read(own, 'AGENTS.md').split(BLOCK_START).length, 2);
  assert.ok(read(own, 'AGENTS.md').endsWith('\nLast.\n') && read(own, 'CLAUDE.md').startsWith('# Ours\r\n\r\nBe kind.\r\n'));
});

test('a request in words reaches it, and a request about something near does not', () => {
  const P = { hasConfig: true, components: ['badge', 'button'] }, runs = (t) => route(t, P).run.join();
  for (const t of ['pack the agent files into our releases', 'ship the contracts inside our npm package', 'include llms.txt in each release', 'leva os contratos em cada versão do pacote']) assert.equal(runs(t), 'rms-design-system-engine --agent-files', t);
  assert.equal(runs("point Shop's agents at the release it installed"), 'rms-design-system-engine --agent-files --product Shop');
  for (const t of ['publish the contracts to GitLab', 'how do I put the contracts in our package?', 'add the button to the release notes', 'what would the next release change in the contracts?']) assert.doesNotMatch(runs(t), /--agent-files/, t);
});
