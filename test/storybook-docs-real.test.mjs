// What a team writes into Storybook by hand, read from a real Storybook build into the contracts and the guidelines.
//
// The stories are Harbor's (test/fixtures/harbor-stories, laid over harbor-ds), built with the Storybook pinned here the
// way CI installs it:
//   npm ci --prefix test/.storybook-tools      npm ci --prefix test/.storybook11-tools
// Button's story file says what the team wrote (its description, each prop's description, options and default), and
// three of its lines disagree with the code on purpose. Badge's is tagged beta. Nothing here is a stand-in for
// Storybook: what is read is what the preview's own store holds of each story file, as written.
import { test, before, describe } from 'node:test';
import { binIn, runBin } from '../lib/project-bin.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, symlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { budget, fixtureProject, STORYBOOKS } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
// Each Storybook major the suite proves builds the same stories, read the same way.
for (const SB of STORYBOOKS) describe(SB.name, () => {
  const TOOLS = SB.tools;
  const READY = !CHROME || typeof WebSocket === 'undefined' ? 'no Chrome' : SB.missing;

  let dir = null, r = null, button = null, badge = null;
  before(async () => {
    if (READY) return;
    dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), 'storybook-docs-real-', { overlay: join(ENGINE, 'test', 'fixtures', 'harbor-stories') });
    symlinkSync(TOOLS, join(dir, 'node_modules'), 'dir');
    const built = runBin(binIn(TOOLS, 'storybook'), ['build', '-o', 'storybook-static', '--quiet'], spawnSync, {
      cwd: dir, encoding: 'utf8', env: { ...process.env, STORYBOOK_DISABLE_TELEMETRY: '1', NO_COLOR: '1' }, timeout: budget(240000) });
    assert.equal(built.status, 0, `storybook build: ${built.stderr || built.stdout}`.slice(0, 1500));
    process.env.CHROME_PATH ??= CHROME;
    const { generateContracts } = await import('../lib/contract-gen.mjs');
    r = await generateContracts(dir, JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), { force: true });
    button = JSON.parse(readFileSync(join(r.outDir, 'button.contract.json'), 'utf8'));
    badge = JSON.parse(readFileSync(join(r.outDir, 'badge.contract.json'), 'utf8'));
  });

  test("each component's story file is read as the team wrote it, and the contract says where", { skip: READY, timeout: budget(600000) }, () => {
    assert.deepEqual(r.storybookRead.sort(), ['badge', 'button', 'disclosure', 'iconButton']);
    assert.equal(button.storybook.from, 'stories/Button.stories.js');
    assert.equal(button.storybook.description, 'The one action a person takes next on a page.');
    assert.deepEqual(button.storybook.examples.map((e) => e.name), ['Primary', 'Secondary', 'Large', 'Loading', 'Huge'], "every story an example, in the file's order");
    assert.deepEqual(button.storybook.examples[2].args, { size: 'Large', label: 'Continue' });
    assert.deepEqual(r.invalid, [], 'the contracts still validate');
  });

  test("a prop nobody else describes takes the story file's words, said to come from Storybook", { skip: READY, timeout: budget(600000) }, () => {
    const size = button.props.find((p) => p.name === 'size');
    assert.equal(size.description, 'Small in dense layouts, Large where the action leads the page.');
    assert.equal(size.descriptionFrom, 'storybook');
    assert.equal(size.bindings.code.default, 'Small', "the code's default is still the code's");
  });

  test('where the stories and the code or Figma disagree, each is said, and only those', { skip: READY, timeout: budget(600000) }, () => {
    const d = button.storybook.differs.map((x) => `${x.prop}: ${x.what}`).sort();
    assert.deepEqual(d, ['label: a different default', 'size: options Figma does not have', 'size: options the code does not have', 'tone: not in the code']);
    assert.deepEqual(button.storybook.differs.find((x) => x.prop === 'label'), { kind: 'other-default', prop: 'label', what: 'a different default', storybook: 'Go', code: 'Continue' });
    assert.deepEqual(badge.storybook.differs, [], 'a story file that agrees says nothing');
    assert.deepEqual(r.storybookDiffers.map((x) => x.component), ['button']);
  });

  test("a tag that is a status becomes the contract's status", { skip: READY, timeout: budget(600000) }, () => {
    assert.deepEqual(badge.status, { state: 'experimental', source: 'storybook' }, 'beta is experimental');
    assert.equal(button.status, undefined, 'no tag, no status');
  });

  test("the first story is the guidelines' example when no product shows one", { skip: READY, timeout: budget(600000) }, async () => {
    const { storyExample } = await import('../lib/storybook-docs.mjs');
    const { exampleText } = await import('../lib/intent-examples.mjs');
    const e = storyExample(button, button.storybook.examples[0]);
    assert.equal(e.lang, 'vue');
    assert.match(e.code, /^<HbButton variant="Primary" label="Continue" \/>$/);
    assert.equal(exampleText(e), "The team's own story Primary, from stories/Button.stories.js, in Storybook:");
  });

  test('the reading is kept on the build, so a run with no browser reads it again', { skip: READY, timeout: budget(600000) }, async () => {
    const { storybookDocs, DOCS_FILE } = await import('../lib/storybook-docs.mjs');
    assert.ok(existsSync(join(dir, DOCS_FILE)));
    const again = await storybookDocs(dir, {}, { offline: true });
    assert.equal(again.titles['Components/Badge'].tags[0], 'beta');
  });

  test("where the stories disagree, a change to make in the component's Documentation, never a draft to write", { skip: READY, timeout: budget(600000) }, async () => {
    const a = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME }, timeout: budget(280000) });
    assert.ok(a.status === 0 || a.status === 1, `${a.stdout}\n${a.stderr}`.slice(-2000));
    const out = join(dir, '.design-system-engine-out', 'control-center');
    const { serveStatic } = await import('../lib/storybook-stories.mjs');
    const { launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
    const server = await serveStatic(out), c = await launchChrome(CHROME);
    try {
      const { send, close } = await connectCDP(c.wsUrl);
      const { sessionId } = await openPage(send, `${server.url}/index.html#c-button`);
      const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
      // Documentation is in Audit's list (the owner's, 12 December 2026): the tab that holds it, then Documentation in its list.
      const tab = `[...document.querySelectorAll('[role="tab"], .cc-tab')].find((b) => b.offsetParent && (b.dataset.list || '').includes('"docs"'))`;
      assert.ok(await waitForTrue(send, sessionId, `!!${tab}`, { attempts: 200, intervalMs: 50 }), 'the Documentation area');
      await ev(`${tab}.click(); document.querySelector('.cc-tab-menu [data-pick="docs"]').click()`);
      // Its row in the Documentation table opens what to do: each disagreement a change to make, never a draft to write.
      const row = `[...document.querySelectorAll('tbody tr')].find((x) => x.offsetParent && /button/.test(x.textContent))`;
      assert.ok(await waitForTrue(send, sessionId, `!!${row}`, { attempts: 200, intervalMs: 50 }), 'its row');
      await ev(`${row}.click()`);
      const panel = `([...document.querySelectorAll('aside, [class*="panel"]')].filter((x) => x.offsetParent && /What to do/i.test(x.innerText)).pop() || { innerText: '' }).innerText`;
      assert.ok(await waitForTrue(send, sessionId, `/Change this note in its Storybook\?/i.test(${panel})`, { attempts: 200, intervalMs: 50 }), (await ev(panel)).slice(0, 3000));
      const said = await ev(panel);
      assert.match(said, /Label, a different default\. Storybook says Go, and the code says Continue/);
      assert.match(said, /Decide which side is right, then change the story in stories\/Button\.stories\.js, or the component, so the two say the same\./, 'with Figma in it, a person decides');
      assert.doesNotMatch(said, /To draft · Its Storybook/i, 'a disagreement is never a draft');
      assert.match(said, /THE NOTE\s+Label, a different default/i, 'the note as it is, never as what it would say');   // labels are drawn in capitals, which innerText keeps
      close();
    } finally { c.kill(); await server.close(); }
  });
});
