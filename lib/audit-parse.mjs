// audit-parse.mjs - turn a gate script's output into the lines the audit report shows.
//
// Kept out of audit.mjs so tests can feed a gate's real output through the same parser the report
// uses. Rules, the same for every gate:
//   • the gate's own summary lines (its summary pattern) are shown;
//   • a skip or "not verified" line is always shown, so a gate that did not check anything never
//     reads as a silent green;
//   • a passing gate that printed no line at all says so, instead of showing an empty green;
//   • a failing gate that printed nothing at all says what the process did (killed, could not start), since that
//     is a gate that never ran rather than a system that is wrong;
//   • on a fail, the ❌/🚨 lines are added, each line once;
//   • status null means only one thing: the script file does not exist;
//   • exit 2 means only one thing: the gate could not run (its input is missing). It is shown as
//     ⏭ not verified with the gate's own reason. It never fails the run and is never a pass: the
//     verdict counts it separately.

export const SKIP_RE = /^\s*⏭|\bskipped\b|\bskipping\b|\bnot verified\b|\bnot run\b/i;

export function parseGateOutput(r, summaryRe, { maxDetails = 20 } = {}) {
  if (r.status === null) return { pass: true, lines: ['⏭ script not found - skipped'] };
  const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  if (r.status === 2) return notRunResult(out);
  const pass = r.status === 0;
  const seen = new Set();
  const keep = (l) => { const k = l.trim(); if (!k || seen.has(k)) return false; seen.add(k); return true; };
  const rows = out.split('\n');
  // A divider ("─── Values not verified ──") heads a list in the script's own output; it is never a result line.
  const summary = rows.filter((l) => l.trim() && !/^\s*─/.test(l) && (summaryRe.test(l) || SKIP_RE.test(l))).filter(keep).map((l) => l.trim());
  // Each failing line with the lines indented under it (what it names: a file and line, a variable, a selector), so a
  // count never stands alone in the report.
  const failDetails = [];
  if (!pass) {
    const indent = (l) => l.match(/^\s*/)[0].length;
    for (let i = 0; i < rows.length && failDetails.length < maxDetails; i++) {
      if (!/🚨|❌/.test(rows[i])) continue;
      // A failing line the summary already shows is not repeated; what is under it still is.
      if (keep(rows[i])) failDetails.push('  ' + rows[i].trim());
      for (let j = i + 1; j < rows.length && failDetails.length < maxDetails; j++) {
        if (!rows[j].trim() || indent(rows[j]) <= indent(rows[i]) || /🚨|❌|✅|⏭/.test(rows[j])) break;
        if (keep(rows[j])) failDetails.push('    ' + rows[j].trim());
      }
    }
  }
  if (pass && !summary.length) summary.push('⚠️  this gate printed no result line, so its outcome is not visible here');
  if (!pass && !summary.length && !failDetails.length) {
    const last = rows.map((l) => l.trim()).filter(Boolean).slice(-3);
    // Nothing at all from a gate is the process, not the gate. "Failed without printing a reason" reads as a gate that
    // ran and had nothing to say, and sends whoever reads it looking at the design system; on a machine carrying six
    // suites at once the answer is almost always that the gate was starved or never started. What it did is said here.
    const why = r.error ? `it could not start (${r.error.message})`
      : r.signal ? `it was stopped by ${r.signal}, which on a busy machine means it ran out of time or memory`
        : `it ended with status ${r.status} and printed nothing at all`;
    failDetails.push(...(last.length ? last.map((l) => '  ' + l) : [`  ❌ the gate printed no reason: ${why}`]));
  }
  return { pass, lines: [...summary, ...failDetails] };
}

// The summary pattern of every gate the audit parses generically. One table, so a test can check a
// gate's real output against the pattern the report uses.
export const GATE_SUMMARY = {
  'mode-completeness-check.mjs': /✅ OK|❌ FAIL|ADAPTS|STATIC|SKIPPED/,
  'exemption-check.mjs': /VALID|STALE|BROKEN/,
  'naming-check.mjs': /TRACEABLE|UNINVENTED|UNDOCUMENTED/,
  'docs-truth-check.mjs': /\[docs-truth\]/,
  'case-check.mjs': /\[text-case\]/,
  'reimplementation-check.mjs': /\[reimplementation\]/,
  'container-containment-check.mjs': /✅|❌/,
  'state-check.mjs': /COVERED|UNCOVERED|⚠️|⏭ HIDDEN/,
  'state-binding-check.mjs': /COVERED|MISSING/,
  'state-opacity-check.mjs': /CORRECT|MISMATCH/,
  'component-prop-check.mjs': /OK|MISSING|NAME|VALUE|SLOT|NO FILE|EXTRA|GENERATED|RENAME\?|REALIZED|UNREALIZED|UNMAPPED|VIA STATE|named differently from the rest/,
  'component-composition-check.mjs': /OK|MISSING|NO FILE|EXTRA|SKIP/,
  'template-composition-check.mjs': /USES|MISSING|NO FILE|ORDER|skipped/,
  'html-structure-check.mjs': /✅|❌|ℹ️ {2}\[15\]/,
  'screen-element-check.mjs': /IN CODE|MISSING|MISMATCH|SEP GAP|counterpart|built as|row-separator|ADVISORY/,
  'icon-slot-check.mjs': /✅|❌/,
  'component-slot-check.mjs': /✅|❌/,
  'form-control-check.mjs': /✅|❌/,
  'pseudo-element-check.mjs': /DOCUMENTED|UNDOCUMENTED|✅|❌/,
  'icon-check.mjs': /DOCUMENTED|UNDOCUMENTED|✅|❌/,
  'icon-freshness-check.mjs': /MATCH|CHANGED/,
  'icon-inventory-check.mjs': /IN CODE|MISSING/,
  'transition-check.mjs': /✅|❌/,
  'motion-check.mjs': /MATCH|MISMATCH|SKIPPED|⏭/,
  'effect-check.mjs': /MATCH|MISMATCH|SKIPPED|⏭/,
  'rendered-check.mjs': /✅|❌|⏭/,
  'coverage-check.mjs': /MODELLED|UNCHECKED|NO RENDERED|SINGLE-VARIANT|MODE-BLIND|MODE COVERAGE|UNVERIFIED FILL|FILL COVERAGE|CODE CAPTURE|IN PROGRESS|READY TO COMPARE/,
};

// A gate that exited 2: its reason (the lines it printed, without the exit note), as a neutral result.
export function notRunResult(out) {
  const said = String(out).split('\n').map((l) => l.trim()).filter((l) => l && !/^\(exit 2\b/.test(l));
  const reason = (said[0] ?? 'its input is missing').replace(/^(?:[\u26A0\u23ED\u274C\s]|\uFE0F)+/u, '');
  return { pass: true, planLimited: true, notRun: reason, lines: [`⏭ not verified - ${reason}`, ...said.slice(1, 4).map((l) => '   ' + l)] };
}
