// example-fresh.mjs - noticing when the public example control center has stopped being rebuilt.
//
// The README's one screen of real output is a control center this engine builds, published from the design system's
// own repository. Every merge here is supposed to reach it: that repository rebuilds on its own schedule, and a
// session that merges something starts the build at once, because the schedule alone runs hours late.
//
// None of that is visible from here, and the failure is the quiet kind. A page that stops being rebuilt does not
// break: it keeps showing the last thing that was built, still a page, still answering 200, quietly describing an
// engine from last week. It is the same shape as the README's badges (badges.mjs), and it went wrong the same way -
// the example sat six days behind main while its workflow was disabled and nobody could see it from this repository.
//
// So this asks the state rather than waiting to be told, as release-due.mjs and badges.mjs do: what engine did the
// published page say it was built from, and how far is that behind main? Every control center carries that stamp in
// its head (stamp.mjs META), so the answer is read from the page itself, never guessed from a workflow's history,
// which is what hid the fault last time: the workflow was disabled, so it had no failing runs to find.
//
//   node lib/example-fresh.mjs report  -> says what it found and writes nothing
//   node lib/example-fresh.mjs check   -> opens, updates or closes the one issue
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { META } from './stamp.mjs';

// The one public page this repository may name (.githooks/private-check.mjs PUBLIC_EXAMPLE, which the privacy check
// allows through by this exact address). test/example-fresh.test.mjs holds the two in step.
export const EXAMPLE = 'https://rafaelmatosdasilva.github.io/rms-design-system-engine-demo/';

// How long the example may be behind main before it is worth an issue. It rebuilds on a ten-minute schedule and
// again whenever a session merges something, so a day is already a hundred missed turns; two days is slack for a
// quiet weekend and still finds the week-long stall this was written for.
export const STALE_DAYS = 2;
const ISSUE_TITLE = 'The public example is not being rebuilt';
const ISSUE_LABEL = 'maintenance';

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
// Asking after something that may not be there is a normal answer here, not a fault, so what gh says about it stays
// out of the run's log.
const ghJson = (args) => {
  try { return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); }
  catch { return null; }
};
const days = (iso) => (Date.now() - new Date(iso).getTime()) / 86400000;

/**
 * What the published page says it was built from. Every control center writes this stamp into its head (stamp.mjs).
 * → { engine, at, code } | { why } - never throws, since every way of failing here is something to report.
 */
export async function publishedStamp(url = EXAMPLE, get = fetch) {
  let text;
  try {
    const r = await get(url);
    if (!r.ok) return { why: `the example answered ${r.status}` };
    text = await r.text();
  } catch (e) {
    return { why: `the example could not be read: ${e.message}` };
  }
  const tag = new RegExp(`<meta name="${META}" content="([^"]*)">`).exec(text);
  if (!tag) return { why: 'the example carries no build stamp, so what built it cannot be told' };
  // The stamp is JSON written into an attribute, so its quotes come back as entities.
  const json = tag[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  let stamp;
  try { stamp = JSON.parse(json); } catch { return { why: 'the example\'s build stamp is not readable' }; }
  if (!stamp?.engine) return { why: 'the example\'s build stamp names no engine commit' };
  return { engine: stamp.engine, at: stamp.at ?? null, code: stamp.code ?? null };
}

/**
 * How far the page's engine is behind this repository's main, and since when.
 * → { behind, since, head } | { why } | null when it is up to date.
 */
export function behindMain(repo, engine, compare = ghJson) {
  const c = compare(['api', `repos/${repo}/compare/${engine}...main`]);
  if (!c) return { why: `the example was built from engine commit ${String(engine).slice(0, 8)}, which this repository does not know` };
  if (!c.behind_by && !c.ahead_by) return null;
  // ahead_by counts what main has that the page does not: that is the direction that matters here.
  if (!c.ahead_by) return null;
  // The first commit it missed says how long it has been behind, not the newest one.
  const first = c.commits?.[0]?.commit?.committer?.date ?? c.commits?.[0]?.commit?.author?.date ?? null;
  return { behind: c.ahead_by, since: first, head: c.commits?.[c.commits.length - 1]?.sha ?? null };
}

/** Is the example out of date, and for how long? One answer, whatever the cause. */
export async function stale(repo, { url = EXAMPLE, get = fetch, compare = ghJson } = {}) {
  const wrong = [];
  const stamp = await publishedStamp(url, get);
  if (stamp.why) return [stamp.why];

  const lag = behindMain(repo, stamp.engine, compare);
  if (lag?.why) {
    wrong.push(lag.why);
  } else if (lag) {
    // A fresh merge is only the example not having rebuilt yet, so the lag has to have lasted to count.
    const old = lag.since ? days(lag.since) : null;
    if (old === null || old > STALE_DAYS) {
      wrong.push(`the example was built from an engine ${lag.behind} commit${lag.behind === 1 ? '' : 's'} behind main`
        + (old === null ? '' : `, and has been for ${Math.floor(old)} day${Math.floor(old) === 1 ? '' : 's'}`));
    }
  }
  // A page can also be current and simply very old, when nothing has merged here for a while: that is not a fault,
  // so only the build's own age is said, and only when it is far past the schedule it claims to keep.
  if (!wrong.length && stamp.at && days(stamp.at) > STALE_DAYS * 7) {
    wrong.push(`the example last rebuilt ${Math.floor(days(stamp.at))} days ago, though it is current with main`);
  }
  return wrong;
}

const issueBody = (wrong, repo) => [
  'The README shows one screen of a control center this engine builds, published from the design system\'s own',
  'repository. It has stopped keeping up with `main`.',
  '',
  ...wrong.map((w) => `- ${w}`),
  '',
  'A page that stops being rebuilt does not break. It keeps answering 200 with the last thing that was built, so',
  'nothing here can see it without asking, which is why this asks. Last time the cause was two layers deep: its',
  'workflow had been disabled after failing, and it had been failing because GitHub Pages was not configured on that',
  'repository at all, so there were no failing runs left to find.',
  '',
  '`node lib/example-fresh.mjs report` says the same from a terminal.',
  '',
  `Written by \`lib/example-fresh.mjs\` for ${repo}.`,
].join('\n');

const openIssue = (repo) => ghJson(['issue', 'list', '--repo', repo, '--state', 'open', '--search',
  `"${ISSUE_TITLE}" in:title`, '--json', 'number,title'])?.[0] ?? null;

export async function run(mode = 'report') {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('GITHUB_REPOSITORY is not set');

  const wrong = await stale(repo);
  console.log(wrong.length ? wrong.join('\n') : 'the public example is current with main');
  if (mode !== 'check') return wrong;

  const existing = openIssue(repo);
  if (wrong.length && !existing) {
    gh(['issue', 'create', '--repo', repo, '--title', ISSUE_TITLE, '--body', issueBody(wrong, repo),
      '--label', ISSUE_LABEL]);
    console.log('opened an issue: the public example is not being rebuilt');
  } else if (wrong.length && existing) {
    gh(['issue', 'edit', String(existing.number), '--repo', repo, '--body', issueBody(wrong, repo)]);
    console.log(`issue #${existing.number} brought up to date`);
  } else if (!wrong.length && existing) {
    gh(['issue', 'close', String(existing.number), '--repo', repo,
      '--comment', 'The public example is being rebuilt again.']);
    console.log(`issue #${existing.number} closed: the example is current`);
  }
  return wrong;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv[2] === 'check' ? 'check' : 'report').catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
