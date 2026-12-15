// numbers-check.mjs - every figure the control center shows, counted again from the facts before it is published.
//
// The page's figures are counted in the browser from the data the build put in it, so a number is only ever as right
// as the data behind it. Nothing looked at that data again: a component dropped while the view was being assembled, a
// findings file read from the wrong run, a token list filtered twice, all come out as a smaller number on a page
// nobody disbelieves. A wrong count on a status page is believed, which is what makes it worth checking.
//
// So each figure is counted a second time, straight from what the engine wrote on disk - the audit's own findings
// file, the accessibility results, the differences record, the theme's custom properties - by code that shares
// nothing with the build that assembled the view, and the two are put side by side. The same source read twice by
// one path proves nothing; these are the sources the build read, read again on their own terms.
//
//   recount(read) → what the facts say, each figure or null when the engine has nothing of it to read
//   wholeSystem(view) → whether this page is the system (a page built for some components only is never compared)
//   numbersFindings(view, counted) → [{ figure, shown, counted, says }], empty when every figure agrees
//   numbersLines(found) → what a run says
//
// A figure the facts cannot answer is never guessed, and never counted as agreeing: it is left out, and a run that
// could check none of them says so rather than reading as a clean check.
//
// Pure: `read` is given (a path → parsed JSON, or null), so nothing is read here.
import { noteFired } from './check-fires.mjs';

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
const len = (v) => (Array.isArray(v) ? v.length : null);

// What the files the engine wrote say, each on its own. OUT_DIR is where a run puts them.
export function recount(read, { outDir = '.design-system-engine-out' } = {}) {
  const at = (f) => read(`${outDir}/${f}`);
  const out = {};
  const diff = at('differences.json');
  if (diff) { out.differences = num(diff.total); out.keptDifferences = len(diff.kept); }
  const a11y = at('a11y.json');
  if (a11y?.verdict) out.a11yBlockers = num(a11y.verdict.blockers);
  const findings = at('findings.json');
  if (Array.isArray(findings?.gates)) out.gatesFailed = findings.gates.filter((g) => g && g.ok === false).length;
  return out;
}

// What the page will show, read out of the view the build assembled: the same figures, by the field the page counts.
export function shownBy(view = {}) {
  const out = {};
  if (view.differences) { out.differences = num(view.differences.total); out.keptDifferences = num(view.differences.kept); }
  const comps = Array.isArray(view.components) ? view.components : null;
  // A page's blockers add up to the system's only when every component on it was checked: one whose accessibility
  // was never read holds blockers nobody counted, and the two sides would differ for a reason that is not a fault.
  // And only when its issues carry a count of blockers: the control center's own page groups each component's issues by
  // kind, with no count of blockers, so it shows no such figure, and summing a field it never has read 0 against the
  // audit's 13 (the RMS DS with its products' screens checked too) and stopped the build of a correct page.
  const carries = comps?.some((c) => (c?.a11y?.checked?.issues ?? []).some((i) => num(i?.blockers) != null));
  if (carries && comps.every((c) => c?.a11y?.checked && !c.a11y.checked.notRead && Array.isArray(c.a11y.checked.issues))) {
    out.a11yBlockers = comps.reduce((t, c) => t + c.a11y.checked.issues.reduce((n, i) => n + (num(i?.blockers) ?? 0), 0), 0);
  }
  if (Array.isArray(view.gates)) out.gatesFailed = view.gates.filter((g) => g && g.ok === false).length;
  return out;
}

// A page built for some components only (--only) is not the system, and the files a second count reads are the whole
// system's: held against each other they differ for a reason that is not a fault. Found by this check's own first run
// on a one-component page, which is the kind of false alarm that would make it worse than no check at all.
export const wholeSystem = (view = {}) => !view?.scope;

const SAYS = {
  differences: 'the differences between Figma and the code',
  keptDifferences: 'the differences a person kept',
  a11yBlockers: 'the accessibility blockers',
  gatesFailed: 'the checks that failed',
};

// Where the page and the facts differ. Only a figure both sides have is compared: one the facts cannot answer is the
// build's to show and nothing here can judge it.
export function numbersFindings(view = {}, counted = {}) {
  if (!wholeSystem(view)) return [];
  const shown = shownBy(view), out = [];
  for (const [figure, n] of Object.entries(counted)) {
    if (n == null) continue;
    const page = shown[figure];
    if (page == null || page === n) continue;
    out.push({ figure, shown: page, counted: n,
      says: `the page shows ${page} for ${SAYS[figure] ?? figure}, and the facts say ${n}` });
  }
  // A figure is said, with no kind: counted under the label its check is registered with (check-fires.mjs).
  return noteFired('numbers-check.mjs', out, { kindOf: () => 'figure' });
}

// What a run says. A difference stops a publish: a figure nobody can check is worse than one that is plainly missing.
export function numbersLines(found = [], { checked = 0 } = {}) {
  if (!found.length) return checked ? [] : ['', '⚠️  NO FIGURE COULD BE COUNTED AGAIN  the files a second count reads are not there, so the page\'s figures stand unchecked.'];
  return ['', `❌ A FIGURE THE PAGE SHOWS IS NOT WHAT THE FACTS SAY  ${found.length}:`,
    ...found.map((f) => `   • ${f.says}`),
    '   The page is built from the facts, so one of the two was assembled wrongly. Run the audit again before publishing it.'];
}
