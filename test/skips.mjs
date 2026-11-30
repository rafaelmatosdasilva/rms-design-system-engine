// Why each check that did not run was skipped, the two kinds said apart.
//
// A run's summary gives one skipped count for two unlike things: a check waiting on a tool anybody can install in a
// minute, and a check this computer can never run. Read as one number, a gate that cannot be met where it runs is
// waved through or read as a failure, and nobody can say which - so every run was read by hand, and a run that was
// short of a tool looked exactly like a run on the wrong machine.
//
// As a reporter, beside whichever one prints the run:
//   node --test --test-reporter=spec --test-reporter-destination=stdout \
//               --test-reporter=./test/skips.mjs --test-reporter-destination=stdout test/*.test.mjs
//
// Or over a run already saved:
//   node test/skips.mjs test.log
//
//   WHY                  → the reasons this suite skips for, each with its kind and what to do about it
//   why(reason)          → { kind: 'install' | 'machine' | 'unknown', how } for one reason
//   sort(skips)          → { install, machine, unknown }, each [{ reason, how, tests }]
//   said(sorted)         → the lines a run ends with
import { basename } from 'node:path';
import { readFileSync } from 'node:fs';

// Read in order, first match wins. A reason that names its own command carries it, so a new tool folder needs no entry
// here: `ready(TOOLS, 'npm ci --prefix test/.x-tools')` already says what to run, and the line below takes it as given.
export const WHY = [
  { is: /Playwright's (?:own )?(Firefox|WebKit)/i, kind: 'machine', how: (m) => `a machine Playwright builds its ${m[1]} for - CI runs these on ubuntu-latest, macos-latest and windows-latest` },
  { is: /safaridriver|Safari'?s? remote automation|automation is off/i, kind: 'machine', how: 'a Mac with Safari automation on (Safari → Settings → Advanced → Show Develop menu, then Develop → Allow Remote Automation)' },
  { is: /\(([^)]*\b(?:npm ci|node lib\/)[^)]*)\)/, kind: 'install', how: (m) => m[1].trim() },
  { is: /no Chrome|Chrome was not found|Chrome is not/i, kind: 'install', how: 'install Google Chrome, or point CHROME_PATH at it' },
  { is: /Firefox/i, kind: 'install', how: 'brew install --cask firefox' },
  { is: /TypeScript/i, kind: 'install', how: 'npm ci --prefix test/.ci-tools' },
  { is: /ESLint/i, kind: 'install', how: 'npm ci --prefix test/.lint-tools' },
  { is: /DSDS|is not fetched/i, kind: 'install', how: 'node lib/dsds-release.mjs fetch' },
  { is: /build tools/i, kind: 'install', how: 'node test/tools.mjs' },
];

export function why(reason) {
  const r = String(reason ?? '').trim();
  for (const w of WHY) {
    const m = w.is.exec(r);
    if (m) return { kind: w.kind, how: typeof w.how === 'function' ? w.how(m) : w.how };
  }
  // Never guessed at: a reason nobody has written down is its own list, so it is added here rather than counted as
  // either. Counted as an install it would hide a machine that cannot run it, and the other way round.
  return { kind: 'unknown', how: null };
}

// skips: [{ reason, test }] → the three lists, each reason once with the tests that gave it.
export function sort(skips) {
  const out = { install: new Map(), machine: new Map(), unknown: new Map() };
  for (const s of skips) {
    const { kind, how } = why(s.reason);
    const m = out[kind];
    if (!m.has(s.reason)) m.set(s.reason, { reason: s.reason, how, tests: [] });
    m.get(s.reason).tests.push(s.test);
  }
  const list = (m) => [...m.values()].sort((a, b) => (a.reason < b.reason ? -1 : 1));
  return { install: list(out.install), machine: list(out.machine), unknown: list(out.unknown) };
}

const count = (rows) => rows.reduce((n, r) => n + r.tests.length, 0);

export function said(sorted) {
  const lines = [];
  const n = count(sorted.install) + count(sorted.machine) + count(sorted.unknown);
  if (!n) return ['', 'Nothing was skipped: every check this run named ran here.'];
  lines.push('', `${n} check${n === 1 ? '' : 's'} did not run. They are not one kind:`);
  const block = (title, rows, lead) => {
    if (!rows.length) return;
    lines.push('', `${title} (${count(rows)}):`);
    for (const r of rows) {
      lines.push(`  ${r.reason}  [${r.tests.length}]`);
      lines.push(`    ${lead}${r.how ?? 'nobody has written down what this one needs - add it to WHY in test/skips.mjs'}`);
    }
  };
  block('Waiting on something to install, and this machine can run them', sorted.install, 'run: ');
  block('This machine cannot run them', sorted.machine, 'needs: ');
  block('Not written down yet', sorted.unknown, '');
  if (count(sorted.install)) lines.push('', 'The gate is met when the first list is empty. The second is met on a machine that can run them, and CI does.');
  return lines;
}

// Every `# SKIP` a saved run printed: TAP writes the reason after it, and node's spec reporter writes it in brackets.
export function fromLog(text) {
  const out = [];
  for (const m of String(text).matchAll(/^\s*ok\s+\d+\s+-\s+(.*?)\s+#\s*SKIP\s*(.*)$/gm)) out.push({ test: m[1].trim(), reason: (m[2] || '').trim() || 'no reason given' });
  return out;
}

export default async function* skips(source) {
  const seen = [];
  for await (const e of source) {
    if (e.type === 'test:pass' && e.data.skip) seen.push({ test: e.data.name, reason: typeof e.data.skip === 'string' ? e.data.skip : 'no reason given' });
  }
  yield `${said(sort(seen)).join('\n')}\n`;
}

if (process.argv[1] && basename(process.argv[1]) === 'skips.mjs') {
  const file = process.argv[2];
  if (!file) { console.error('Usage: node test/skips.mjs <a run\'s saved output>   (or use it as a --test-reporter)'); process.exit(2); }
  console.log(said(sort(fromLog(readFileSync(file, 'utf8')))).join('\n'));
}
