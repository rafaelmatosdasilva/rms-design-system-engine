// windows-steady.mjs - whether Windows is steady enough on main for its six checks to be required.
//
// The engine promises macOS, Linux and Windows, and the whole suite runs on six Windows machines for every pull
// request. For a long time none of them was required to merge, and on 30 November 2026 a Windows-only bug merged
// twice in two days with every required check green: an exported-tokens test and the decision records. The owner
// kept Windows and said its six checks become required once main is steady there.
//
// ── Why a rate, and never a streak ────────────────────────────────────────────────
//
// The obvious reading of "steady" is a run of green. It is also the wrong one, and the engine's own history says so:
// four green Windows runs stood in a row on main one afternoon while three known faults were still in it, unfixed
// and simply not triggered. Read as a streak, that afternoon said go; the faults were still there. A streak measures
// luck as readily as health, and the shorter it is the more luck it measures.
//
// So the question is a rate over a fixed window: of main's last twenty Windows runs, how many failed? Luck cannot
// carry twenty. And beside it one more question the rate alone misses - is any single test failing twice in the
// window? - because a test that fails one run in ten is the thing that would hold every merge once the checks are
// required, and the rate can look fine while it does exactly that.
//
// Two things are not failures, and counting them as such is how a healthy window reads as unready:
//   - A cancelled run never finished, so it says nothing either way. A newer commit cancels its pull request's run
//     by design here, and main's own runs are cancelled when a workflow is superseded.
//   - A run still going is not an answer yet. It is reported, and left out of the count.
//
//   node lib/windows-steady.mjs          -> says where the window stands, and writes nothing
//
// Pure where it matters: steadyFrom() is given the runs, so the rule can be read and tested without GitHub.
import { execFileSync } from 'node:child_process';

// The window, and what it allows. The owner's, 30 November 2026.
export const WINDOW = 20;
export const MOST_FAILED = 1;     // at most one failed run in the window
export const MOST_PER_TEST = 1;   // and no single check failing twice in it

// The six that are required. `install` and `wsl` run in the same workflow and are not among them.
export const SIX = Array.from({ length: 6 }, (_, i) => `windows ${i + 1}/6`);

const FAILED = new Set(['failure', 'timed_out', 'startup_failure', 'action_required']);

// Where the window stands.
//   runs: [{ conclusion, jobs: [{ name, conclusion }] }], newest first
// → { looked, finished, failed, cancelled, running, twice, steady, why }
export function steadyFrom(runs = []) {
  const looked = runs.slice(0, WINDOW);
  const running = looked.filter((r) => !r?.conclusion).length;
  const cancelled = looked.filter((r) => r?.conclusion === 'cancelled').length;
  const bad = looked.filter((r) => FAILED.has(String(r?.conclusion)));
  const finished = looked.length - running;
  // Which of the six failed, and how often: a check failing twice is what would hold every merge.
  const times = {};
  for (const r of bad) for (const j of r.jobs ?? []) {
    if (SIX.includes(j?.name) && FAILED.has(String(j?.conclusion))) times[j.name] = (times[j.name] ?? 0) + 1;
  }
  const twice = Object.entries(times).filter(([, n]) => n > MOST_PER_TEST).map(([name, n]) => ({ name, times: n }));
  const steady = finished > 0 && bad.length <= MOST_FAILED && !twice.length;
  const why = steady
    ? `${bad.length} failed run${bad.length === 1 ? '' : 's'} in the last ${finished} on main, and no check failing twice: the six may be required.`
    : !finished ? 'No finished Windows run on main in the window yet: nothing to read.'
      : twice.length ? `${twice.map((t) => `${t.name} failed ${t.times} times`).join(', ')} in the last ${finished} runs on main: required now, it would hold every merge.`
        : `${bad.length} failed runs in the last ${finished} on main, and at most ${MOST_FAILED} is allowed: not steady yet.`;
  return { looked: looked.length, finished, failed: bad.length, cancelled, running, twice, steady, why };
}

const gh = (args) => { try { return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000 }).trim(); } catch { return ''; } };

// The window as GitHub has it. Without `gh`, or offline, it says so rather than guessing.
export function readWindow({ repo = null } = {}) {
  const where = repo ? ['--repo', repo] : [];
  const raw = gh(['run', 'list', ...where, '--branch', 'main', '--workflow', 'windows.yml', '--limit', String(WINDOW), '--json', 'databaseId,conclusion,createdAt']);
  let list; try { list = JSON.parse(raw || '[]'); } catch { return null; }
  if (!Array.isArray(list)) return null;
  // A failed run is asked for its jobs; a green one has nothing to say about which check failed.
  return list.map((r) => {
    if (!FAILED.has(String(r.conclusion))) return { ...r, jobs: [] };
    let jobs = []; try { jobs = JSON.parse(gh(['run', 'view', String(r.databaseId), ...where, '--json', 'jobs']) || '{}').jobs ?? []; } catch { /* the run's jobs are gone */ }
    return { ...r, jobs };
  });
}

export function report({ repo = null } = {}) {
  const runs = readWindow({ repo });
  if (!runs) return { ok: false, lines: ['❓ Windows runs on main could not be read (gh is not here, or it answered nothing).'] };
  const s = steadyFrom(runs);
  const lines = [
    `${s.steady ? '✅' : '❌'} Windows on main: ${s.failed} failed of the last ${s.finished} finished run${s.finished === 1 ? '' : 's'}${s.cancelled ? `, ${s.cancelled} cancelled` : ''}${s.running ? `, ${s.running} still going` : ''}.`,
    `   ${s.why}`,
  ];
  if (s.twice.length) lines.push(...s.twice.map((t) => `   ${t.name}: ${t.times} times`));
  return { ok: s.steady, ...s, lines };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = report({ repo: process.argv[2] ?? null });
  for (const l of r.lines) console.log(l);
  process.exit(r.ok ? 0 : 1);
}
