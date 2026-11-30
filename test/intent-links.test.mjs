// A guideline page checked against the system as it is (intent-truth.mjs): an example of any system component holds to
// its props and values, not only the page's own component's, and each link to a page of the layer, or to a heading on
// one, leads somewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { factsFrom, examplesOf, pageLinkFindings, headingSlug } from '../lib/intent-truth.mjs';
import { readMarkdown, resolveLinks } from '../lib/doc-source-markdown.mjs';

const FACTS = () => factsFrom({
  components: {
    tileOne: { file: 'src/tiles/TileOne.vue', props: { tone: { type: 'string', options: ['calm', 'loud'], from: 'the code' }, title: { type: 'string' } } },
    acmeBadge: { file: 'src/AcmeBadge.vue', props: { count: { type: 'number' }, look: { type: 'string', options: ['solid', 'quiet'], from: 'the code' } } },
    button: { file: 'src/Button.vue', props: { look: { type: 'string', options: ['primary', 'quiet'], from: 'the code' } } },
  },
  files: ['src/tiles/TileOne.vue', 'src/AcmeBadge.vue', 'src/Button.vue'],
});
const page = (code) => ({ kind: 'component', layer: 'components', name: 'tileOne', file: 'components/tile-one.md',
  sections: [{ title: 'Examples', text: `\`\`\`vue\n${code}\n\`\`\`` }] });

test('an example that calls another system component is held to that component\'s props and values too', () => {
  const ok = examplesOf(page('<TileOne tone="calm">\n  <AcmeBadge look="solid" :count="3" />\n</TileOne>'), FACTS(), 'tileOne');
  assert.deepEqual(ok, []);
  const bad = examplesOf(page('<TileOne tone="calm">\n  <AcmeBadge look="loud" size="s" />\n</TileOne>'), FACTS(), 'tileOne');
  assert.deepEqual(bad.map((f) => [f.kind, f.says]), [['stale', '`look` = `loud` on acmeBadge'], ['stale', '`size` on acmeBadge']]);
  // Kebab case is the same component; a plain HTML element is never taken for one.
  assert.equal(examplesOf(page('<acme-badge look="loud" />'), FACTS(), 'tileOne').length, 1);
  assert.deepEqual(examplesOf(page('<button type="submit" look="loud">Go</button>'), FACTS(), 'tileOne'), []);
  // A page with no component of its own still has its examples checked.
  assert.equal(examplesOf(page('<AcmeBadge look="loud" />'), FACTS(), null).length, 1);
});

test('a link to a page of the layer, or to a heading on one, that leads nowhere is a finding at the page and section', () => {
  const texts = new Map([
    ['components/tile-one.md', '# tileOne\n\nA tile.\n\n## When to use\n\nSee [the badge](./acme-badge.md#when-to-use), [its looks](#looks-and-sizes) and [the old card](./old-card.md).\n\n## Looks\n\nCalm or loud. Back to [the top](#when-to-use). [Gone](./acme-badge.md#retired).\n'],
    ['components/acme-badge.md', '# acmeBadge\n\nA count.\n\n## When to use\n\nOn a tile.\n'],
  ]);
  const { entities } = readMarkdown(texts);
  resolveLinks(entities, { url: () => null, paths: [...texts.keys()] });
  const snap = { entities };
  const tile = entities.find((e) => e.file === 'components/tile-one.md');
  const found = pageLinkFindings(tile, snap);
  assert.deepEqual(found.map((f) => [f.kind, f.where, f.says]), [
    ['link', 'When to use', '#looks-and-sizes'],
    ['link', 'When to use', './old-card.md'],
    ['link', 'Looks', './acme-badge.md#retired'],
  ]);
  assert.match(found[0].truth, /This page has no heading `#looks-and-sizes`/);
  assert.match(found[1].truth, /No page of the layer is `components\/old-card\.md`/);
  // A web address, a link past the layer's folder and a root path are not judged: the snapshot cannot say they are gone.
  const outside = { kind: tile.kind, name: tile.name, file: tile.file, sections: [{ title: 'More', text: '[Site](https://example.com/x) [Up](../../README.md) [Root](/components/x) [Figma](https://www.figma.com/design/abc/x?node-id=1-2)' }] };
  assert.deepEqual(pageLinkFindings(outside, snap), []);
  assert.equal(headingSlug("Do's & Don'ts"), 'dos--donts');
});
