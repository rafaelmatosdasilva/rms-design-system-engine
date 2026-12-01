// Maintain usage guidelines: a page's link to a Figma node, followed to that node (figma-links.mjs). Figma's answer is
// stood in for: the planted page links to a node the file no longer has, the clean one to a node it has.
import { askFigma, pageFigmaLinks, figmaLinkFinding } from '../../lib/figma-links.mjs';
import { pageTexts } from '../../lib/intent-truth.mjs';

const fetchImpl = async (url) => {
  const ids = decodeURIComponent(new URL(url).searchParams.get('ids')).split(',');
  return { ok: true, status: 200, json: async () => ({ nodes: Object.fromEntries(ids.map((i) => [i, i === '12:34' ? { document: {} } : null])) }) };
};
const page = (node) => ({ kind: 'component', name: 'tileOne', file: 'components/tile-one.md', sections: [{ title: 'Looks', text: `[The design](https://www.figma.com/design/AcmeKit1/Acme?node-id=${node})` }] });
const check = async (node) => {
  const links = pageFigmaLinks([page(node)], pageTexts);
  const answers = await askFigma(links, { token: 't', fetchImpl, now: 'x' });
  return links.map((l) => figmaLinkFinding(l, answers)).filter(Boolean);
};

export const proofs = {
  'figma-links.mjs:link': { planted: () => check('5-6'), clean: () => check('12-34') },
};
