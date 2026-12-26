// next-step.mjs - one next step, and one plain summary, per run ("the agent's part as small as
// possible"). An agent relays what the engine says instead of composing its own reading of a long report,
// so two runs over the same state say the same thing.
//
//   • nextStep(state)   → the single NEXT line: what to do now, with the exact command.
//   • buildSummary(...) → the plain-language result to relay in the chat as is; also written to
//                         .design-system-engine-out/summary.md, and printed again by `--summary`.
// Pure: the audit passes in what it already computed.
import { ZERO_FAIL } from './run-diff.mjs';

const ANSI = /\x1b\[[0-9;]*m/g;
const clean = (l) => String(l).replace(ANSI, '').trim();
const gateName = (label) => clean(label).replace(/\s{2}\(.*$/, '');

// The ❌ lines of a gate, and the measured differences Gate [13] lists.
// A count line ("❌ FAIL  1", "❌ BROKEN  2 (…)") says how many, not which: left out. A "Fix:" hint the gate
// printed is kept, as the way to fix the line before it.
const COUNT = /^❌\s+[A-Z][A-Z ?]*\s+\d+(\/\d+)?(\s|$)/;
export function failLines(gate) {
  return (gate?.lines ?? []).map(clean).filter((t) => (t.startsWith('❌') && !ZERO_FAIL.test(t) && !COUNT.test(t)) || /^Fix:/.test(t));
}
// What a gate could not check in this run: a gate that did not run, or a ⏭ line inside one that did. A part
// that could not run is never a pass, so the summary says it rather than leave a green gate to stand for it.
export function notCheckedLines(gates) {
  const why = (t) => clean(t).replace(/^⏭\s*/, '').replace(/^\[[^\]]+\]\s*/, '').replace(/^(skipped|SKIPPED)\b\s*[-:–—]?\s*/, '').replace(/\s*[-–—]\s*skipped\.?$/i, '').replace(/\.$/, '');
  const out = [];
  for (const g of gates ?? []) {
    const skips = (g.lines ?? []).map(clean).filter((t) => t.startsWith('⏭'));
    // A check that read nothing (every part skipped) says each part's own reason, as its lines do.
    if (g.notRun && !(g.readNothing && skips.length)) out.push(`${gateName(g.label)}: ${why(g.notRun)}`);
    else if (skips.length) for (const t of skips) out.push(`${gateName(g.label)}: ${why(t)}`);
    else if (g.planLimited) out.push(`${gateName(g.label)}: ${why(g.why ?? 'not run')}`);
  }
  return [...new Set(out)];
}
export function measuredLines(gates) {
  return (gates ?? []).flatMap((g) => (g.lines ?? []).map(clean))
    .filter((t) => /^⚠️\s+\S+ .*: Figma .*, (?:rendered|the code writes) |while disabled \(/.test(t));
}

// state: { failing: [gate], scope: [names], handback: { code, figma }, burndownNext, baselineWritten: { count, file },
//         toBuild: { tokens, file, theme, components } (build mode), cmd }
// noFigma: set up without a Figma file, so nothing was compared with Figma.
// a11y: how many accessibility findings the browser check listed for this run (null when it did not run).
// measured: how many differences the browser measured (they are advisory, so the summary lists them under their own
// heading and the NEXT line names them, or a relay that keeps only the failing gates leaves them out).
// noSnapshot: a Figma file is set up but no Figma data is readable (nothing captured yet), so nothing was compared.
// foundNowhere: the components asked for that are in neither the Figma data nor the code, so nothing of them was checked.
export function nextStep({ failing = [], scope = [], handback = {}, burndownNext = null, baselineWritten = null, toBuild = null, build = false, a11y = null, a11yBlockers = 0, measured = 0, noFigma = false, noSnapshot = false, foundNowhere = [], cmd = 'rms-design-system-engine' } = {}) {
  const rerun = scope.length ? `${cmd} --component ${scope.join(',')}` : cmd;
  if (baselineWritten) return `NEXT: tell the user ${baselineWritten.file} now holds the accepted debt; commit it only when they ask.`;
  // Nothing captured from Figma yet: every check against Figma had nothing to compare, so the capture comes first.
  // A name that is no component the system has: the person is asked which one they mean, never told it passed.
  if (foundNowhere.length && !noSnapshot) return `NEXT: tell the person nothing was checked for ${foundNowhere.join(', ')}: ${foundNowhere.length === 1 ? 'it is' : 'they are'} in neither the Figma data nor the code. Ask which component they mean, or which file it is in; ${cmd} --query <a word of its name> lists the system's components that hold it.`;
  if (noSnapshot) return `NEXT: no Figma data is captured yet, so nothing was compared with Figma. Capture it first: follow ${cmd} --recipe refresh-figma (read the variables and components with the Figma tool of this session, or set FIGMA_TOKEN in the project's .env file), then run ${rerun} again: a gate that fails now fails for want of that data.`;
  // Build mode, one component checked: it is being built from Figma, so a failure is part of building it, not a
  // difference for the person to decide (a build run reported its tag's wrong height instead of fixing it).
  if (failing.length && build && scope.length) {
    const g = failing[0];
    return `NEXT: you are building ${scope.join(', ')} from Figma: fix each ❌ line under "${gateName(g.label)}"${failing.length > 1 ? ` (and ${failing.length - 1} more failing gate${failing.length > 2 ? 's' : ''})` : ''} the way it says (Figma's value wins)${a11y ? `, and each line under the accessibility check` : ''}, then run ${rerun} again until it passes. Tell the person only what you could not fix.`;
  }
  // Built as Figma has it, but not yet usable by everyone: the accessibility lines are part of building it. A line
  // the design causes (it says to send it back to Figma) is the person's to take to the designer.
  if (a11y && build && scope.length) return `NEXT: you are building ${scope.join(', ')}: it matches Figma; now fix each line under the accessibility check (its role, its parts, what it does, its names), then run ${rerun} again. A line that says to send it back to Figma goes to the person instead: tell them, do not change the design.`;
  if (failing.length) {
    const g = failing[0];
    return `NEXT: tell the user what fails under "${gateName(g.label)}"${failing.length > 1 ? ` (and ${failing.length - 1} more failing gate${failing.length > 2 ? 's' : ''})` : ''} and the fix it names${measured ? `, and the ${measured} difference${measured > 1 ? 's' : ''} under "Measured differences"` : ''}. Change the code only when they ask for that fix (a request to fix it is that ask: make the change, do not ask again), then run ${rerun}. To accept a known difference instead: ${cmd} --baseline --findings (only when they ask).`;
  }
  if (handback.code) return `NEXT: show the user ${handback.code}; apply it only when they ask (git apply ${handback.code}; a request to fix it is that ask: do not ask again), then run ${rerun}.`;
  if (handback.figma) return `NEXT: show the user ${handback.figma}, the changes to make in Figma. Nothing is changed in Figma by the skill.`;
  // Build mode: what is built matches; build the next thing, tokens first, then one component at a time.
  if (toBuild?.tokens) return `NEXT: build the tokens: copy the declarations in ${toBuild.file} into ${toBuild.theme ?? 'the theme CSS'}, then run ${cmd}.`;
  if (toBuild?.components?.length) {
    const c = toBuild.components[0];
    // Only what the person asked for: once it is built, the next component waits for them to ask (a build evaluation
    // run built every component when it was asked for the tokens, and ran out of turns before it answered).
    const left = toBuild.components.join(', ');
    return `NEXT: what is built matches Figma. If the person asked for ${c} (or for every component), build it: run ${cmd} --query ${c} for what it needs, write it with those names, then run ${cmd} --component ${c} until it passes. Otherwise stop here and tell them what is built and what is still to build (${left}).`;
  }
  if (burndownNext && !scope.length) return `NEXT: ${cmd} --component ${burndownNext}`;
  // No Figma file: nothing was compared, so "parity holds" would claim what was never checked.
  // What the browser check found is said first: a run with blockers never reads as having nothing to do.
  if (noFigma && a11yBlockers) return `NEXT: tell the user the ${a11yBlockers} accessibility blocker${a11yBlockers > 1 ? 's' : ''} found in the code, the components with the most first, and offer the fix each one names. Change the code only when they ask. To compare it with Figma too, they can give the link to the design system's Figma file (figmaFileKey in ds-config.json).`;
  if (noFigma) return 'NEXT: nothing to do in the code. To compare it with Figma, ask the person for the link to the design system\'s Figma file and add it to ds-config.json as figmaFileKey (only when they ask).';
  return 'NEXT: nothing to do. Parity holds for what was checked.';
}

// The plain summary. verdict: 'failed' | 'debt' | 'pass' | 'baseline' (the run wrote the baseline).
// The state of the Figma data, said once, so no one has to infer it: whether this run refreshed anything
// from the Figma API, and how old the committed snapshots it used are. An agent relays it; it never claims a
// refresh the engine did not make. snapshots: [{ file, ageHours, readable }] (ageHours null when unreadable or not
// stamped; readable false when the file cannot be read at all).
// noLink: set up with no Figma link, so nothing can refresh the snapshots committed in the project: the line says the
// checks against Figma compared the code with them as they are, and that the link is what refreshes them.
export function dataStateLine({ refreshedFromApi = false, fromFigmaCli = null, snapshots = [], cmd = 'rms-design-system-engine', noLink = false } = {}) {
  if (fromFigmaCli) return `**Figma data.** Variables, component props and structure were read from ${fromFigmaCli.file}${fromFigmaCli.source ? ` (${fromFigmaCli.source})` : ''}, written by figma-cli, in this run.`;
  const known = snapshots.filter((s) => Number.isFinite(s.ageHours));
  const age = (h) => (h < 24 ? 'updated today' : `${Math.floor(h / 24)} day${Math.floor(h / 24) === 1 ? '' : 's'} old`);
  const oldest = known.length ? known.reduce((a, b) => (b.ageHours > a.ageHours ? b : a)) : null;
  const missing = snapshots.filter((s) => !Number.isFinite(s.ageHours)).map((s) => s.file);
  const used = oldest ? `the committed snapshots (the oldest, ${oldest.file}, ${age(oldest.ageHours)})` : 'no readable snapshot';
  const gap = missing.length ? ` Not readable: ${missing.join(', ')}.` : '';
  if (refreshedFromApi) return `**Figma data.** Component properties and values were refreshed from the Figma API in this run; variables and structure come from ${used}.${gap}`;
  // Nothing readable at all: said as what it means, nothing compared.
  if (snapshots.length && snapshots.every((s) => s.readable === false) && !noLink) return `**No Figma data captured yet, so nothing was compared with Figma.** Not readable: ${missing.join(', ')}. To capture it: ${cmd} --recipe refresh-figma.`;
  if (noLink) return `**No Figma link, so the Figma data cannot be refreshed.** The checks against Figma compared the code with ${used}, as they are.${gap} Add the Figma file's link (figmaFileKey in ds-config.json) to refresh them.`;
  return `**Figma data was not refreshed in this run.** The audit used ${used}.${gap} To refresh them: ${cmd} --recipe refresh-figma.`;
}

// only: { words, noFigma, a11y: { static, browser } | null } when the run was --only (or had no Figma file): the summary says what ran, so a part
// never reads as the whole system.
// headline: the verification headline (run-diff.mjs verificationLine), under the verdict. figma: whether the Figma file
// is reliable enough to compare (figma-hygiene.mjs reliabilityLine), with the state of the Figma data.
export function buildSummary({ verdict, gates = [], scope = [], burndown = [], next, notRun = 0, baselineWritten = null, data = null, only = null, toBuild = null, noSnapshot = false, foundNowhere = [], headline = null, figma = null, unread = null } = {}) {
  const lines = [];
  const failing = gates.filter((g) => !g.pass && !g.planLimited && !g.baselined && !g.advisoryFirst);
  const debt = gates.filter((g) => g.baselined);
  lines.push(`# ${only && !gates.length ? 'Accessibility result' : 'Parity result'}${scope.length ? ` for ${scope.join(', ')}` : ''}`, '');
  lines.push(verdict === 'baseline' ? `**Baseline written.** ${baselineWritten?.count ?? 0} failing item${baselineWritten?.count === 1 ? '' : 's'} recorded as accepted debt in ${baselineWritten?.file ?? 'design-system-engine-baseline.json'}; from now on only new ones fail.`
    : verdict === 'failed' && unread && !failing.length ? `**Files went unread.** ${unread} of the files that can use a component could not be read, and \`unreadFilesStrict\` makes that fail the run. Every gate that ran passes${notRun ? ` (${notRun} not verified)` : ''}.`
    : verdict === 'failed' ? `**Not in parity.** ${failing.length} of ${gates.length} gate${gates.length === 1 ? ' fails' : 's fail'}.`
    : verdict === 'debt' ? `**No regressions.** ${debt.length} gate${debt.length === 1 ? '' : 's'} carry accepted debt.`
      : only && !gates.length ? '**Accessibility checked.** Its findings are advice: the report lists each with its fix.'
      : foundNowhere.length && scope.length && scope.every((n) => foundNowhere.includes(n)) ? `**Nothing checked.** ${foundNowhere.join(', ')} ${foundNowhere.length === 1 ? 'is' : 'are'} in neither the Figma data nor the code.`
      : noSnapshot ? `**Nothing compared with Figma yet.** No Figma data is captured, so the checks against Figma had nothing to compare; the checks of the code alone pass${notRun ? ` (${notRun} not verified)` : ''}.`
      : toBuild ? `**What is built matches Figma.** Every gate that ran passes${notRun ? ` (${notRun} not verified)` : ''}; the rest is still to build.`
      : `**In parity.** Every gate that ran passes${notRun ? ` (${notRun} not verified)` : ''}.`);
  if (headline && verdict !== 'baseline') lines.push('', headline);
  if (only) {
    lines.push('', only.noFigma ? `Only ${only.words} ran: there is no Figma file yet (figmaFileKey in ds-config.json), so nothing was compared with Figma.`
      : `Only ${only.words} ran in this run; nothing else was checked.`);
    if (only.a11y) {
      const n = (x) => (x == null ? null : `${x} finding${x === 1 ? '' : 's'}`);
      const parts = [only.a11y.static != null ? `${n(only.a11y.static)} from the code` : null, only.a11y.browser != null ? `${n(only.a11y.browser)} in the browser` : `the browser part did not run (${only.a11y.why ?? 'no page or no Chrome'})`].filter(Boolean);
      lines.push(`Accessibility: ${parts.join(', ')}.`);
    }
  }
  if (foundNowhere.length && !(scope.length && scope.every((n) => foundNowhere.includes(n)))) lines.push('', `**Nothing checked for ${foundNowhere.join(', ')}**: in neither the Figma data nor the code.`);
  if (data) lines.push('', data);
  if (figma) lines.push('', figma);
  for (const g of verdict === 'baseline' ? [] : failing) {
    const f = failLines(g);
    lines.push('', `- **${gateName(g.label)}** fails:`);
    for (const t of f.slice(0, 5)) lines.push(/^Fix:/.test(t) ? `    - ${t}` : `  - ${t.replace(/^❌\s*/, '')}`);
    if (f.length > 5) lines.push(`  - and ${f.length - 5} more`);
  }
  const measured = measuredLines(gates);
  if (measured.length) {
    lines.push('', `**Measured differences** (rendered in the browser, advisory): ${measured.length}`);
    for (const t of measured.slice(0, 8)) lines.push(`- ${t.replace(/^⚠️\s*/, '')}`);
    if (measured.length > 8) lines.push(`- and ${measured.length - 8} more`);
  }
  const unchecked = verdict === 'baseline' ? [] : notCheckedLines(gates);
  if (unchecked.length) {
    lines.push('', `**Not checked in this run**: ${unchecked.length}`);
    for (const t of unchecked.slice(0, 6)) lines.push(`- ${t}`);
    if (unchecked.length > 6) lines.push(`- and ${unchecked.length - 6} more`);
  }
  if (burndown.length) {
    lines.push('', burndown[0].replace(/^📉\s*/, ''));
    const up = burndown.find((l) => /^\s*next up:/.test(l));
    if (up) lines.push(`Fix first: ${up.trim().replace(/^next up:\s*/, '')}`);
  }
  if (toBuild) lines.push('', toBuild);
  if (next) lines.push('', next);
  return lines.join('\n') + '\n';
}
