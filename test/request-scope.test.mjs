// An edit held to what the request names (request-scope.mjs, guard.mjs): a component or a screen the request did not
// name is held, with what it covered, while the named component's own files pass, in Vue, React, Angular and Web
// Components alike. A limit set earlier in the session ("not the header", "only the tokens", "no new components")
// holds for every later edit until a message names the thing again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { makeFixture } from './helpers.mjs';
import { ownerOf, limitsIn, sessionScope, scopeVerdict, noteScope, sessionMessages } from '../lib/request-scope.mjs';
import { requestNames } from '../lib/route.mjs';
import { judge, holdPrompt } from '../lib/guard.mjs';

const components = ['card', 'button', 'header', 'statusBar', 'iconButton'];
const pages = ['src/pages/Settings.vue', 'src/pages/Gallery.vue', 'apps/checkout/index.html'];
const ctx = { components, pages };
const verdict = (file, ...messages) => scopeVerdict(file, sessionScope(messages, ctx), ctx);
const held = (file, ...messages) => verdict(file, ...messages)?.decision ?? 'pass';

test('what a request names: its components as written or loosely, the screens its words name, the files it gives', () => {
  assert.deepEqual(requestNames('make the card padding 16px', ctx), { components: ['card'], pages: [], files: [] });
  assert.deepEqual(requestNames('fix the status bar colour on the settings page', ctx).components, ['statusBar']);
  assert.deepEqual(requestNames('fix the status bar colour on the settings page', ctx).pages, ['src/pages/Settings.vue']);
  assert.deepEqual(requestNames('change src/lib/format.ts so dates read in full', ctx).files, ['src/lib/format.ts']);
  assert.deepEqual(requestNames('run the audit', ctx), { components: [], pages: [], files: [] });
});

test('the component a file belongs to, read from its path in Vue, React, Angular and Web Components', () => {
  const own = (f) => ownerOf(f, components);
  // Vue
  assert.equal(own('src/components/Card.vue'), 'card');
  assert.equal(own('src/components/HbCard.vue'), 'card', 'a short prefix of the team\'s own');
  assert.equal(own('src/components/card/CardBody.vue'), 'card', 'a file in the component\'s own folder');
  // React
  assert.equal(own('src/Card/index.tsx'), 'card');
  assert.equal(own('src/Card/Card.stories.tsx'), 'card', 'its story follows from it');
  assert.equal(own('src/Card/Card.test.tsx'), 'card', 'its test follows from it');
  assert.equal(own('src/Card/Card.module.css'), 'card', 'its styles follow from it');
  assert.equal(own('src/StatusBar.jsx'), 'statusBar');
  // Angular
  assert.equal(own('projects/ui/src/lib/card/card.component.ts'), 'card');
  assert.equal(own('projects/ui/src/lib/card/card.component.html'), 'card');
  assert.equal(own('projects/ui/src/lib/card/card.component.spec.ts'), 'card');
  // Web Components (Lit and plain custom elements)
  assert.equal(own('src/acme-card.ts'), 'card', 'a custom element\'s tag, read without its prefix');
  assert.equal(own('src/elements/ds-button.js'), 'button');
  assert.equal(own('src/icon-button.ts'), 'iconButton', 'the whole name before the tag\'s last part');
  // The longest name wins, and a word that only ends like one is not it.
  assert.equal(own('src/components/IconButton.vue'), 'iconButton');
  assert.equal(own('src/lib/format.ts'), null);
  assert.equal(own('src/pages/Settings.vue'), null);
});

test('an edit to a component or a screen the request did not name is held, with what the request covered', () => {
  const asked = 'make the card padding 16px';
  for (const f of ['src/components/Card.vue', 'src/Card/Card.tsx', 'src/Card/Card.stories.tsx', 'src/lib/card/card.component.ts', 'src/acme-card.ts']) assert.equal(held(f, asked), 'pass', f);
  for (const f of ['src/components/Button.vue', 'src/Button/Button.tsx', 'src/lib/button/button.component.html', 'src/acme-button.ts']) {
    const v = verdict(f, asked);
    assert.equal(v?.decision, 'deny', f);
    assert.match(v.reason, /The request names card, and .* is part of button, which it did not name\. Ask the person before widening the change to it\./);
    assert.match(v.reason, /told to the person as an item of its own, never fixed inside this change/, 'a fault on the way is an item of its own');
  }
  const screen = verdict('src/pages/Gallery.vue', asked);
  assert.match(screen.reason, /Gallery\.vue is the screen src\/pages\/Gallery\.vue, which it did not name/);
  // A helper or a style sheet that is no component and no screen is not held, nor is a file the request gives by path.
  assert.equal(held('src/lib/format.ts', asked), 'pass');
  assert.equal(held('src/components/Button.vue', 'fix the card, and src/components/Button.vue too'), 'pass');
  // A screen the request names, and the components it names on it.
  assert.equal(held('src/pages/Settings.vue', 'fix the status bar colour on the settings page'), 'pass');
  assert.equal(held('src/StatusBar.vue', 'fix the status bar colour on the settings page'), 'pass');
  assert.equal(held('src/pages/Gallery.vue', 'fix the status bar colour on the settings page'), 'deny');
  // A request that names nothing holds nothing to it.
  assert.equal(held('src/components/Button.vue', 'fix the contrast findings the audit listed'), 'pass');
  // The person's answer to the agent's question widens it.
  assert.equal(held('src/components/Button.vue', asked, 'yes, the button too'), 'pass');
  assert.equal(held('src/components/Button.vue', asked, 'yes, go ahead'), 'pass', 'an answer that names nothing holds nothing');
});

test('a limit set earlier in the session holds for every later edit, until a message names the thing again', () => {
  assert.deepEqual(limitsIn('fix the card, but not the header', ctx).not.components, ['header']);
  assert.deepEqual(limitsIn('não mexe no header, só no card', ctx).not.components, ['header']);
  assert.deepEqual(limitsIn('only change the card', ctx).only.components, ['card']);
  assert.equal(limitsIn('only the tokens this time', ctx).only, 'tokens');
  assert.equal(limitsIn('no new components, please', ctx).noNew, true);
  assert.equal(limitsIn('sem criar componentes novos', ctx).noNew, true);

  // Not the header: said once, held three messages later, in the words it was said.
  const not = verdict('src/Header.tsx', 'fix the card spacing, but leave the header alone', 'now the colours', 'and the hover');
  assert.equal(not?.decision, 'deny');
  assert.match(not.reason, /said not to change header \("fix the card spacing, but leave the header alone"\)/);
  assert.equal(held('src/Header.tsx', 'fix the card spacing, but not the header', 'ok, change the header too'), 'pass', 'named in the latest message');
  assert.equal(held('src/Header.tsx', 'fix the card spacing, but not the header', 'ok, change the header too', 'and its colour'), 'pass', 'named again: lifted');
  // Only the card: a later message naming nothing stays inside it, one naming more widens it.
  assert.equal(held('src/Button.vue', 'only change the card', 'now make it rounder'), 'deny');
  assert.match(verdict('src/Button.vue', 'only change the card', 'now make it rounder').reason, /limited this work to card \("only change the card"\)/);
  assert.equal(held('src/Card.vue', 'only change the card', 'now make it rounder'), 'pass');
  assert.equal(held('src/Button.vue', 'only change the card', 'and the button too', 'make them rounder'), 'pass');
  // Only the tokens: no component and no screen.
  assert.equal(held('src/Card.vue', 'only the tokens, please', 'make the spacing tighter'), 'deny');
  assert.equal(held('src/tokens.css', 'only the tokens, please', 'make the spacing tighter'), 'pass');
  // No new components: a new component file is held in every framework, an edit of one there is not.
  const fresh = (f, ...m) => scopeVerdict(f, sessionScope(m, ctx), ctx, { isNew: true })?.decision ?? 'pass';
  for (const f of ['src/components/Banner.vue', 'src/Banner.tsx', 'src/lib/banner/banner.component.ts', 'src/components/acme-banner.ts']) assert.equal(fresh(f, 'no new components', 'build the promo strip'), 'deny', f);
  assert.equal(fresh('src/pages/promo.html', 'no new components', 'build the promo strip'), 'pass', 'a page is not a component');
  assert.equal(held('src/components/Banner.vue', 'no new components', 'build the promo strip'), 'pass', 'an edit of a file already there');
});

test('in the guard: the session\'s messages kept as they arrive, an edit held where the system is set up', async () => {
  const root = makeFixture({
    'ds-config.json': { paths: {} },
    'src/figma-structure.snapshot.json': { _updated: '2026-12-01T10:00:00.000Z', components: { card: {}, button: {}, header: {} } },
    'src/components/Card.vue': '<template><div class="card" /></template>',
    'src/components/Button.vue': '<template><button /></template>',
    'src/components/Header.vue': '<template><header /></template>',
  });
  const edit = (f, userText, session = 's1') => judge({ tool_name: 'Edit', cwd: root, session_id: session, tool_input: { file_path: join(root, f), old_string: 'a', new_string: 'b' } }, { cfg: {}, root, userText });
  await holdPrompt({ session_id: 's1', prompt: 'fix the card padding, but leave the header alone' }, { root, cfg: {} });
  assert.equal(edit('src/components/Card.vue', 'fix the card padding, but leave the header alone'), null);
  assert.match(edit('src/components/Button.vue', 'fix the card padding, but leave the header alone')?.reason, /before widening the change/);
  await holdPrompt({ session_id: 's1', prompt: 'and make it a little rounder' }, { root, cfg: {} });
  assert.deepEqual(sessionMessages(root, { session: 's1', latest: 'and make it a little rounder' }), ['fix the card padding, but leave the header alone', 'and make it a little rounder']);
  assert.match(edit('src/components/Header.vue', 'and make it a little rounder')?.reason, /said not to change header/, 'the earlier limit still holds');
  // A new session starts again.
  noteScope(root, { session: 's2', words: 'fix the button' });
  assert.deepEqual(sessionMessages(root, { session: 's2', latest: 'fix the button' }), ['fix the button']);
  assert.equal(edit('src/components/Header.vue', 'make the header taller', 's2'), null);
  // No setup, no hold: the guard reads nothing it was not given.
  const bare = makeFixture({ 'src/components/Button.vue': 'x' });
  assert.equal(judge({ tool_name: 'Edit', cwd: bare, tool_input: { file_path: join(bare, 'src/components/Button.vue'), old_string: 'x', new_string: 'y' } }, { cfg: {}, root: bare, userText: 'fix the card' }), null);
});
