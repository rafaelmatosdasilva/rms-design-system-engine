// check-counts.mjs - how many deterministic checks each part runs, counted from the code that runs them.
//
// The README and the features page say, under each part a person can use today, how many checks it runs that give the
// same answer every time, and how many lean on a model, run only when asked. A number written by hand is out of date
// the day a check is added, so each is counted here from where the checks live, and test/check-counts.test.mjs holds
// both pages to it:
//   Measure Figma-code parity       each addGate() in audit.mjs, the list sync-docs already treats as the truth
//   Test accessibility              each kind of finding the browser check and the code-only check raise, a kind both
//                                   raise counted once, each said in A11Y_CHECKS
//   Lint your codebase rules        each thing its section of the features page says it finds today, Coming soon left out
//   Every other part                each of its checks in feature-checks.mjs, each proved with a planted fault (the
//                                   Figma library's: the file's own readiness and the construction grammar's rules)
// Each part but parity (a table sync-docs keeps) counts a list, and its docs list each line of it, in order.
// A part whose stage is Coming soon shows no line (the owner's, 29 November 2026): a count is a promise of what runs.
//
// On the README each line is a small SVG, because GitHub keeps no colour a README sets: a light and a dark copy, each
// at 4.5:1 or more on both backgrounds GitHub draws a table row on in its theme, so the line reads quieter than the
// description and still passes WCAG AA. They are written to the `badges` branch beside the tests and Scorecard badges
// (badges.mjs), on every change to main, under a name without the count. They used to be named with it and copied by
// hand to the owner's profile, and on 16 December 2026 one count had never been copied: its row showed a broken image
// on main. Now a count that changes is drawn by the merge that changed it, and until that run finishes the row shows
// the count before, never a broken image. The README's alt text carries the count, so the test still sees an old one.
//
//   node lib/check-counts.mjs              -> each part's counts
//   node lib/check-counts.mjs --svg <dir>  -> the README's SVGs, to look at before they are written
import { FEATURE_CHECKS } from './feature-checks.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (root, f) => readFileSync(join(root, f), 'utf8');
const kinds = (src) => new Set([...src.matchAll(/kind: '([a-zA-Z0-9-]+)'/g)].map((m) => m[1]));

// Where each part's checks are listed for people, on its technical page.
const DOCS = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/';
// Every feature people can use that runs checks of its own has its line (the owner's rule, 30 November 2026).

// The kinds the accessibility files write that are no check, each with what it is. Counted as checks, they made the
// README say 52 where 46 were checks: the frameworks a harness draws (vue, react, lit, angular, moved out to
// harness-pick.mjs, 1 December 2026), the signature of a run's drawing, and the area a task is filed under.
export const A11Y_NOT_CHECKS = {
  rendered: 'the signature of what a run drew, kept to reuse it',
  Accessibility: 'the area a task about it is filed under on the control center',
};

// What each kind of finding the accessibility check raises says, in a person's words: the list its docs show, held to
// the kinds the three files raise (test/check-counts.test.mjs), so a new kind needs its line here.
export const A11Y_CHECKS = {
  contrast: 'Text below the contrast WCAG AA asks for, measured against what is really painted behind it, in every colour mode',
  cvdcontrast: 'Text that passes contrast but falls below it for people with a colour vision deficiency',
  iconcontrast: 'An icon that carries meaning below 3:1 against what is behind it',
  boundary: 'A control whose edge is below 3:1 against what is behind it, so its shape cannot be seen',
  stateedge: 'A control whose edge falls below 3:1 when it is hovered, focused or pressed',
  name: 'A control with no accessible name, or an icon-only button named only by its title',
  tooltipname: 'A control named only by its title, a tooltip no one sees on a touch screen or with the keyboard',
  ariastate: 'A control whose state (pressed, checked, expanded) a screen reader is never told',
  aria: 'A control that takes focus inside something hidden from screen readers with aria-hidden',
  semantics: 'A component whose role is not the one its kind of control has',
  annotation: 'A component that does not expose what its Figma accessibility annotation says it must',
  rolecontract: 'A component that does not do what its role promises, such as Space flipping a toggle or ArrowUp stepping a stepper',
  statefollows: 'A state that does not follow the prop that sets it',
  dupid: 'An id that a label, a table header or an aria reference points at, used by two elements',
  unannounced: 'Something a press shows, such as a toast or an error, that a screen reader never says',
  behaviour: 'A story whose play function, the script the team wrote of a person using it, fails',
  keyboard: 'A control a mouse can click that the keyboard never reaches, or a positive tabindex in the code',
  tabindex: 'A positive tabindex on the page, which breaks the order the keyboard moves in',
  tabtrap: 'A keyboard trap: Tab goes round some controls and never leaves them',
  modalescape: 'A modal dialog that lets Tab leave it for the page behind it, or opens without taking the focus',
  escape: 'A dialog or popover that Escape does not close',
  focusreturn: 'A dialog or popover that, once closed, does not give the focus back to what opened it',
  arrows: 'A menu, list, tab list or radio group whose arrow keys do not move the focus inside it',
  activate: 'A control that Enter or Space does not activate',
  pageorder: 'Focus that jumps back up the page as Tab moves on',
  focushidden: 'Focus that lands on something no one can see',
  focus: 'A style that removes the focus outline with nothing to put one back',
  obscured: 'A focused control hidden under something else on the page, such as a bar that stays on screen',
  forcedfocus: 'A control that shows no focus in Windows high-contrast mode',
  forcedcontrast: 'Text or an icon that falls below contrast in Windows high-contrast mode',
  forcedstate: 'A state drawn only by colours that Windows high-contrast mode replaces, so it looks like the rest',
  forcedborder: 'A control whose edge disappears in Windows high-contrast mode',
  spacing: 'Text cut off when a reader sets the wider line, letter and word spacing WCAG allows',
  zoom: 'Text cut off when the page is zoomed to 200%, or a viewport that blocks zoom',
  zoomhidden: 'Something that disappears when the page is zoomed',
  reflow: 'Something that cannot be narrower than a 320 pixel screen, so the page scrolls sideways',
  farmessage: 'A field whose message sits out of the view a magnifier gives of the field',
  tapcontent: 'What a control shows on hover that never shows on a tap',
  pointerdown: 'A control that acts when pressed, before the pointer is released',
  motion: 'An animation that keeps moving when the reader asked for reduced motion, or with no reduced-motion alternative',
  heading: 'A page with no main heading, or with more than one',
  language: 'A page with no language set, so a screen reader cannot pick the voice',
  shortcut: 'A single-key shortcut on the whole page, which fires by mistake for voice control',
  timing: 'Something that closes by itself too soon for people who read slowly',
  gesture: 'An action that needs two fingers or more, with no one-finger way to do it',
  motionact: 'An action on shaking or tilting the device, with no other way to do it',
};

// Each part's checks, in the words its docs list them in (says), and where (docs). The count is the length of the list,
// and test/check-counts.test.mjs holds the docs section to list each one, in order, so no count stands without its list.
// Measure Figma-code parity lists its gates as a table, kept by sync-docs.mjs from audit.mjs.
const registeredSays = (feature) => () => (FEATURE_CHECKS[feature] ?? []).map(([, , says]) => says);
export function lintSays(root) {
  const page = read(root, 'docs/features.md');
  const at = page.indexOf('\n## Lint your codebase rules\n');
  const section = page.slice(at, page.indexOf('\n### What to ask', at));
  return section.split('\n').filter((l) => l.startsWith('- ') && !l.includes('*(Coming soon)*')).map((l) => l.slice(2).replace(/\.$/, ''));
}

export const PARTS = {
  'check-your-figma-library-rules': {
    // The file's own readiness and the rules the construction grammar holds the library to, each proved by a planted
    // fault (feature-checks.mjs). Counted as 8 until 6 December 2026, when the rules ran uncounted beside them.
    file: 'figma-library', docs: 'audit.md#what-the-library-is-checked-for', ai: 0, says: registeredSays('check-your-figma-library-rules'),
  },
  'lint-your-codebase-rules': {
    // Each thing its section of the features page says it finds today, Coming soon left out.
    file: 'lint', docs: 'audit.md#what-it-finds', ai: 0, says: lintSays,
  },
  'measure-figma-code-parity': {
    file: 'parity', docs: 'audit.md#the-gates', ai: 0,
    count: (root) => [...read(root, 'lib/audit.mjs').matchAll(/addGate\(\s*'/g)].length,
  },
  'record-design-decisions': {
    file: 'decisions', docs: 'documentation.md#what-it-checks', ai: 0, says: registeredSays('record-design-decisions'),
  },
  'write-component-specs': {
    file: 'specs', docs: 'documentation.md#what-the-specs-are-checked-for', ai: 0, says: registeredSays('write-component-specs'),
  },
  'maintain-usage-guidelines': {
    file: 'guidelines', docs: 'documentation.md#what-the-guidelines-are-checked-for', ai: 0, says: registeredSays('maintain-usage-guidelines'),
  },
  'publish-a-living-control-center': {
    file: 'control-center', docs: 'collaboration.md#what-the-page-is-checked-for', ai: 0, says: registeredSays('publish-a-living-control-center'),
  },
  'try-components-in-a-playground': {
    file: 'playground', docs: 'collaboration.md#what-the-playground-is-checked-for', ai: 0, says: registeredSays('try-components-in-a-playground'),
  },
  'test-accessibility': {
    // Each kind the browser check and the code-only check raise, a kind both raise counted once, said in A11Y_CHECKS.
    file: 'accessibility', docs: 'test-accessibility.md#each-check-it-runs', ai: 1, says: () => Object.values(A11Y_CHECKS),
  },
};

// The checks one of the accessibility files raises (lib/wcag-page.js, a11y-check.mjs, a11y-static.mjs): what a run of
// it checked, so a check it ran and found nothing for is counted as such (check-fires.mjs).
export const a11yKindsIn = (files, root = ENGINE) => [...new Set([].concat(files).flatMap((f) => [...kinds(read(root, `lib/${f}`))]))].filter((k) => A11Y_CHECKS[k]);

// The kinds the accessibility files raise that are checks: the ones A11Y_CHECKS must say, one line each.
export function a11yKinds(root = ENGINE) {
  return [...new Set([...kinds(read(root, 'lib/wcag-page.js')), ...kinds(read(root, 'lib/a11y-check.mjs')),
    ...kinds(read(root, 'lib/a11y-static.mjs'))])].filter((k) => !A11Y_NOT_CHECKS[k]);
}

// Where a feature's registered checks are listed when its count line does not point there: a Coming soon feature has
// no line, and lint's registered checks are the parts of three of its counted lines, proved one by one.
export const LISTS = {
  'lint-your-codebase-rules': 'audit.md#each-value-patch-loop-token-file-and-behaviour-check',
  'build-from-your-documentation': 'creation.md#what-it-is-checked-for',
  'prototype-with-your-real-components': 'creation.md#what-a-prototype-is-checked-for',
};

// The words of one part's line, as both pages say them.
export function countLine(n, ai) {
  return [`${n} deterministic checks`, ai ? `${ai} AI-assisted, on request` : null].filter(Boolean).join(' · ');
}

export function checkCounts(root = ENGINE) {
  return Object.fromEntries(Object.entries(PARTS).map(([anchor, p]) => {
    const n = p.says ? p.says(root).length : p.count(root);
    return [anchor, { n, ai: p.ai, line: countLine(n, p.ai), docs: DOCS + p.docs, svg: `counts-${p.file}` }];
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
  // The title is what a screen reader says of the file opened alone, and what badges.mjs reads to know what it says.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${x}" height="16" viewBox="0 0 ${x} 16" role="img">`
    + `<title>${line}</title><style>text{font:12px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:${grey}}</style>${body}</svg>\n`;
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
