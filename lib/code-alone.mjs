// code-alone.mjs - a prototype written in code is made of what the codebase has. Unless the person gives a Figma screen to
// build from, Figma is not read for it at all: no size, no value, no screen and no sentence about it. What the code lacks
// is said and asked of the system's team, never made up.

// A request or a page that names the screen it is made from: a link to a Figma file.
export const givenScreen = (text) => /\bfigma\.com\/(?:design|file|proto)\//i.test(String(text ?? ''));

// A text without what it says of Figma: a name in brackets goes alone, anything else with its whole sentence.
export function withoutFigma(text) {
  if (typeof text !== 'string' || !/figma/i.test(text)) return text;
  const plain = text.replace(/,\s*Figma(?:'s)?:?\s+`[^`]+`(?=[,)])/gi, '').replace(/\s*\((?:in\s+)?Figma(?:'s)?:?\s+`[^`]+`\)/gi, '');
  return plain.split(/(?<=[.!?])\s+(?=[A-Z`"“*])|\n+/).filter((s) => !/figma/i.test(s)).join(' ').trim();
}

// Names and places are kept as they are: only what a person reads as guidance is.
const KEPT = new Set(['name', 'title', 'file', 'from', 'tag', 'syntax', 'kind', 'component', 'heading']);
const isMap = (v) => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
function plainOf(v, key = '') {
  if (typeof v === 'string') return KEPT.has(key) ? v : withoutFigma(v);
  if (Array.isArray(v)) return v.map((x) => plainOf(x)).filter((x, i) => !(x === '' && v[i] !== '') && !(isMap(x) && typeof v[i].text === 'string' && v[i].text && !x.text));
  if (isMap(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainOf(x, k)]));
  return v;
}

// The system as a prototype in code sees it: each component without the box the design draws, and its guidance without
// what is said of Figma. The one given is left as it is.
export function codeAlone(page) {
  if (!page) return page;
  const components = Object.fromEntries(Object.entries(page.components ?? {}).map(([n, c]) => [n, c?.box ? { ...c, box: null } : c]));
  return { ...page, components, ...(page.context ? { context: { ...plainOf(page.context), codeAlone: true } } : {}) };
}
