// Maintain usage guidelines: a page's links to the layer's own pages and headings, and its examples of every system
// component (intent-truth.mjs). Both give findings of kinds other checks share (link, stale), so each is named here by
// a label, and its findings are mapped to it.
import { factsFrom, examplesOf, pageLinkFindings } from '../../lib/intent-truth.mjs';
import { readMarkdown, resolveLinks } from '../../lib/doc-source-markdown.mjs';

const FACTS = () => factsFrom({
  components: {
    tileOne: { file: 'src/TileOne.vue', props: { tone: { type: 'string', options: ['calm', 'loud'], from: 'the code' } } },
    acmeBadge: { file: 'src/AcmeBadge.vue', props: { look: { type: 'string', options: ['solid', 'quiet'], from: 'the code' } } },
  },
  files: ['src/TileOne.vue', 'src/AcmeBadge.vue'],
});
const example = (code) => examplesOf({ kind: 'component', layer: 'components', name: 'tileOne', file: 'components/tile-one.md',
  sections: [{ title: 'Examples', text: `\`\`\`vue\n${code}\n\`\`\`` }] }, FACTS(), 'tileOne').map(() => 'example-other-component');

const links = (tileText) => {
  const texts = new Map([['components/tile-one.md', `# tileOne\n\nA tile.\n\n## Looks\n\n${tileText}\n`], ['components/acme-badge.md', '# acmeBadge\n\nA count.\n\n## Sizes\n\nOne.\n']]);
  const { entities } = readMarkdown(texts);
  resolveLinks(entities, { url: () => null, paths: [...texts.keys()] });
  return pageLinkFindings(entities.find((e) => e.file === 'components/tile-one.md'), { entities }).map(() => 'page-link');
};

export const proofs = {
  'intent-truth.mjs:example-other-component': {
    planted: () => example('<TileOne tone="calm"><AcmeBadge look="loud" /></TileOne>'),
    clean: () => example('<TileOne tone="calm"><AcmeBadge look="quiet" /></TileOne>'),
  },
  'intent-truth.mjs:page-link': {
    planted: () => links('See [its sizes](./acme-badge.md#colours) and [the old one](./old-badge.md).'),
    clean: () => links('See [its sizes](./acme-badge.md#sizes) and [the looks](#looks).'),
  },
};
