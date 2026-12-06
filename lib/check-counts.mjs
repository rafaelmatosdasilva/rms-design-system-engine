// check-counts.mjs - how many deterministic checks each part runs, counted from the code that runs them.
//
// The README and the features page say, under each part a person can use today, how many checks it runs that give the
// same answer every time, and how many lean on a model, run only when asked. A number written by hand is out of date
// the day a check is added, so each is counted here from where the checks live, and test/check-counts.test.mjs holds
// both pages to it:
//   Measure Figma-code parity       each addGate() in audit.mjs, the list sync-docs already treats as the truth
//   Test accessibility              each kind of finding the browser check and the code-only check raise, a kind both
//                                   raise counted once
//   Check your Figma library rules  each kind of finding the Figma file's own readiness check raises (figma-hygiene.mjs)
//   Lint your codebase rules        each thing its section of the features page says it finds today, Coming soon left out
//   Record design decisions         each of its checks in feature-checks.mjs, each proved with a planted fault
//   Write component specs, Maintain usage guidelines, Publish a living control center: the same, from feature-checks.mjs
// A part whose stage is Coming soon shows no line (the owner's, 29 November 2026): a count is a promise of what runs.
//
// On the README each line is a small SVG, hosted with the owner's profile beside every other badge, because GitHub
// keeps no colour a README sets: a light and a dark copy, each at 4.5:1 or more on both backgrounds GitHub draws a table
// row on in its theme, so the line reads quieter than the description and still passes WCAG AA. The count is in the
// file's name, so a count that changes needs a new file and the test sees an old one.
//
//   node lib/check-counts.mjs              -> each part's counts
//   node lib/check-counts.mjs --svg <dir>  -> the README's SVGs, to copy into the profile's assets/badges/
import { FEATURE_CHECKS } from './feature-checks.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (root, f) => readFileSync(join(root, f), 'utf8');
const kinds = (src) => new Set([...src.matchAll(/kind: '([a-zA-Z0-9-]+)'/g)].map((m) => m[1]));

// Where each part's checks are listed for people, on its technical page.
const DOCS = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/';
// A feature counted nowhere else is counted from the checks it runs, each proved by a planted fault (feature-checks.mjs).
// Every feature people can use that runs checks of its own has its line (the owner's rule, 30 November 2026).
const registered = (feature) => () => (FEATURE_CHECKS[feature] ?? []).length;

// The kinds the accessibility files write that are no check, each with what it is. Counted as checks, they made the
// README say 52 where 46 were checks: the frameworks a harness draws (vue, react, lit, angular, moved out to
// harness-pick.mjs, 1 December 2026), the signature of a run's drawing, and the area a task is filed under.
export const A11Y_NOT_CHECKS = {
  rendered: 'the signature of what a run drew, kept to reuse it',
  Accessibility: 'the area a task about it is filed under on the control center',
};

export const PARTS = {
  'check-your-figma-library-rules': {
    file: 'figma-library', docs: 'audit.md#the-figma-file-itself', ai: 0,
    // The file's own readiness (figma-hygiene.mjs's kinds), and the rules the construction grammar holds the library
    // to (family, build, naming, layout, tokens...), each proved by a planted fault (feature-checks.mjs). Counted as 8
    // until 6 December 2026, when the rules ran uncounted beside them.
    count: (root) => kinds(read(root, 'lib/figma-hygiene.mjs')).size + registered('check-your-figma-library-rules')(),
  },
  'lint-your-codebase-rules': {
    file: 'lint', docs: 'audit.md#lint-your-codebase-rules', ai: 0,
    count: (root) => {
      const page = read(root, 'docs/features.md');
      const at = page.indexOf('\n## Lint your codebase rules\n');
      const section = page.slice(at, page.indexOf('\n### What to ask', at));
      return section.split('\n').filter((l) => l.startsWith('- ') && !l.includes('*(Coming soon)*')).length;
    },
  },
  'measure-figma-code-parity': {
    file: 'parity', docs: 'audit.md#the-gates', ai: 0,
    count: (root) => [...read(root, 'lib/audit.mjs').matchAll(/addGate\(\s*'/g)].length,
  },
  'record-design-decisions': {
    file: 'decisions', docs: 'documentation.md#what-it-checks', ai: 0,
    count: registered('record-design-decisions'),
  },
  'write-component-specs': {
    file: 'specs', docs: 'documentation.md#what-the-specs-are-checked-for', ai: 0,
    count: registered('write-component-specs'),
    listed: true,   // its docs list each check in feature-checks.mjs's own words (test/check-counts.test.mjs)
  },
  'maintain-usage-guidelines': {
    file: 'guidelines', docs: 'documentation.md#what-the-guidelines-are-checked-for', ai: 0,
    count: registered('maintain-usage-guidelines'),
    listed: true,   // its docs list each check in feature-checks.mjs's own words (test/check-counts.test.mjs)
  },
  'publish-a-living-control-center': {
    file: 'control-center', docs: 'collaboration.md#what-the-page-is-checked-for', ai: 0,
    count: registered('publish-a-living-control-center'),
    listed: true,   // its docs list each check in feature-checks.mjs's own words (test/check-counts.test.mjs)
  },
  'try-components-in-a-playground': {
    file: 'playground', docs: 'collaboration.md#what-the-playground-is-checked-for', ai: 0,
    count: registered('try-components-in-a-playground'),
    listed: true,   // its docs list each check in feature-checks.mjs's own words (test/check-counts.test.mjs)
  },
  'test-accessibility': {
    file: 'accessibility', docs: 'test-accessibility.md#what-it-tries', ai: 1,
    count: (root) => [...new Set([...kinds(read(root, 'lib/wcag-page.js')), ...kinds(read(root, 'lib/a11y-check.mjs')),
      ...kinds(read(root, 'lib/a11y-static.mjs'))])].filter((k) => !A11Y_NOT_CHECKS[k]).length,
  },
};

// The words of one part's line, as both pages say them.
export function countLine(n, ai) {
  return [`${n} deterministic checks`, ai ? `${ai} AI-assisted, on request` : null].filter(Boolean).join(' · ');
}

export function checkCounts(root = ENGINE) {
  return Object.fromEntries(Object.entries(PARTS).map(([anchor, p]) => {
    const n = p.count(root);
    return [anchor, { n, ai: p.ai, line: countLine(n, p.ai), docs: DOCS + p.docs, svg: `counts-${p.file}-${n}` }];
  }));
}

// The two greys: the dimmest that keep 4.5:1 (4.6 for margin) on GitHub's page and its striped table row.
export const GREY = { light: '#6a717a', dark: '#7e858e' };
export const BACKGROUNDS = { light: ['#ffffff', '#f6f8fa'], dark: ['#0d1117', '#151b23'] };

// Tabler's outline icons: a circled check for the deterministic checks, sparkles for the ones a model reads.
const CHECK = '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 12l2 2l4 -4"/>';
const SPARKLES = '<path d="M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6z"/>';

export function countSvg(line, grey) {
  let x = 0;
  const body = line.split(' · ').map((text, i) => {
    if (i) x += 10;
    const icon = `<g transform="translate(${x},1) scale(0.583)" fill="none" stroke="${grey}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${i ? SPARKLES : CHECK}</g>`;
    x += 19;
    const label = `<text x="${x}" y="12.5">${text}</text>`;
    x += Math.round(text.length * 6.4);
    return icon + label;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${x}" height="16" viewBox="0 0 ${x} 16" role="img">`
    + `<style>text{font:12px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:${grey}}</style>${body}</svg>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const counts = checkCounts();
  const at = process.argv.indexOf('--svg');
  if (at < 0) { for (const [a, c] of Object.entries(counts)) console.log(`${a}: ${c.line}`); process.exit(0); }
  const dir = process.argv[at + 1];
  mkdirSync(dir, { recursive: true });
  for (const c of Object.values(counts)) {
    writeFileSync(join(dir, `${c.svg}.svg`), countSvg(c.line, GREY.light));
    writeFileSync(join(dir, `${c.svg}-dark.svg`), countSvg(c.line, GREY.dark));
    console.log(`${c.svg}.svg  ${c.svg}-dark.svg`);
  }
}
