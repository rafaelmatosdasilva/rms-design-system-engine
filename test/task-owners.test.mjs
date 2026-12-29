// A task's panel names the team that owns what it is about, and where that was read: the component's owner (ds-config.json
// owners, else CODEOWNERS), else the owners key that fits. The Where label in the tables never carries it.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import { componentOwner } from '../lib/decided-by.mjs';
import assert from 'node:assert/strict';

const page = templateText();
const ownerWith = (owners, components = []) => { const i = page.indexOf('function taskOwner'), j = page.indexOf('\n  }', i) + 4; return new Function('OWNERS', 'COMPONENTS', `${page.slice(i, j)}; return taskOwner;`)(owners, components); };
const team = (o) => o && o.team;

test('a task names its owning team: the component\'s, else the layer of a token it names, else the default', () => {
  const owner = ownerWith({ 'primitives/': 'Brand team', 'kit/tile/': 'Tiles team', tileCard: 'Cards team', '*': 'Product teams' });
  assert.equal(team(owner('tileCard')), 'Cards team');
  assert.deepEqual(owner('tileCard'), { team: 'Cards team', from: 'ds-config.json owners', rule: 'tileCard' }, 'with where it was read');
  assert.equal(team(owner('The token primitives/blue500 has no description')), 'Brand team');
  assert.equal(team(owner('kit/tile/border/color is under 3:1')), 'Tiles team', 'the longest key first');
  assert.equal(team(owner('badgeNote')), 'Product teams');
  assert.equal(ownerWith({})('tileCard'), null, 'none set: nothing said');
  assert.equal(team(owner('Acme shop is still on 1.2.0', 'Checkout team')), 'Checkout team', 'a task that knows its team (a late product\'s) says it');
});

test('an owner\'s key may be a glob, and its value a team with the person who decides', () => {
  const owner = ownerWith({ 'tile*': 'Tiles team', listMain: { team: 'Lists team', decides: 'QA lead' }, '*': { decides: 'Design lead' } });
  assert.equal(team(owner('tileCard')), 'Tiles team');
  assert.equal(team(owner('listMain')), 'Lists team', 'the team is said, not the person');
  assert.equal(team(owner('badgeNote')), 'Design lead', 'a default with only who decides');
});

test('a component says the owner the build read for it, CODEOWNERS included', () => {
  const read = { team: '@acme/cards-team', from: 'CODEOWNERS', rule: '/src/kit/tiles/' };
  const owner = ownerWith({ '*': 'Product teams' }, [{ name: 'tileCard', owner: read }]);
  assert.deepEqual(owner('tileCard'), read);
  assert.equal(team(owner('badgeNote')), 'Product teams');
});

test('the owner is said in the panel, never after where it is fixed in a table', () => {
  assert.doesNotMatch(page, /teamNote\(/, 'no who-acts label carries a team');
  assert.match(page, /\+ ownerCard\(\)\s*\+ card\('Why'/, 'the Owner line sits right above Why');
  assert.match(page, /card\('Owner', /);
  assert.match(page, /taskOwner\(comp \|\| f\.say \|\| '', f\.team\)/, 'a system task carries the team it knows');
  assert.match(page, /DATA\.systemTodo[^\n]*team: t\.team/);
});

test('componentOwner: the team\'s own word first, then CODEOWNERS, then the default', () => {
  const rules = [{ pattern: '/src/kit/', owners: ['@acme/design-system'] }, { pattern: '/src/kit/tiles/', owners: ['@acme/cards-team'] }];
  const file = 'src/kit/tiles/TileCard.vue';
  assert.deepEqual(componentOwner('tileCard', { rules, file }), { team: '@acme/cards-team', from: 'CODEOWNERS', rule: '/src/kit/tiles/' }, 'the last rule that matches wins');
  assert.deepEqual(componentOwner('tileCard', { owners: { 'tile*': 'Cards team' }, rules, file }), { team: 'Cards team', from: 'ds-config.json owners', rule: 'tile*' }, 'a key for the component overrides');
  assert.equal(componentOwner('tileCard', { owners: { '*': 'Product teams' }, rules, file }).from, 'CODEOWNERS', 'the default never hides a code owner');
  assert.deepEqual(componentOwner('badgeNote', { owners: { '*': 'Product teams' }, rules: [], file: null }), { team: 'Product teams', from: 'ds-config.json owners', rule: '*' });
  assert.equal(componentOwner('badgeNote', { rules: [{ pattern: '/docs/', owners: ['@docs'] }], file: 'src/x/BadgeNote.vue' }), null, 'nothing fits: no owner');
  assert.equal(componentOwner('x', { rules: [{ pattern: '/src/', owners: [] }], file: 'src/x.vue' }), null, 'a rule that clears ownership leaves none');
});
