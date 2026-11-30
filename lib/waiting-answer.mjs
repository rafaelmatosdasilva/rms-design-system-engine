// waiting-answer.mjs - somebody wrote here, and nobody has answered them.
//
// CONTRIBUTING.md promises a first answer to every issue within a week. Nothing kept that promise but the maintainer's
// inbox, and the maintainer's inbox is where it gets lost: this repository makes hundreds of pull requests and
// thousands of workflow runs a month, nearly all of them its own, and one sentence from a person ("could I take this
// one?") sits among them with the same weight as a bot's. A person once offered to help on a sister project and
// waited five weeks for a reply that never came, because the notification was one of thousands.
//
// So this asks the state, as main-red.mjs and release-due.mjs do, never the event: of everything here that people
// write in (issues, pull requests, discussions), which ones end with a post from someone who is not the maintainer
// and not a bot? Those are waiting. The answer is the same whether the notification was read, missed, or never sent,
// and a reply from the maintainer is what takes an item off the list, so nothing has to be remembered or labelled.
//
// It keeps one issue open while anything is waiting, naming the maintainer so GitHub tells them, listing each item
// with how long it has waited, and saying so again in a comment only when a new one joins. It closes the issue when
// nothing is waiting.
//
//   node lib/waiting-answer.mjs report   -> says what is waiting and writes nothing
//   node lib/waiting-answer.mjs check    -> opens, updates or closes the one issue

// The maintainer, as GitHub marks each post: the account that owns the repository.
export const MAINTAINER = 'OWNER';
// How far back to look. An item keeps its place by its latest post, so only something unanswered for this long would
// fall off, and by then the issue has said so for three months.
export const LOOK_BACK_DAYS = 90;
export const ISSUE_TITLE = 'Someone is waiting on an answer';

const DAY = 24 * 3600 * 1000;

/** A post by a bot (dependabot, the workflows here) is never a person waiting, and never an answer. */
export const isBot = (post = {}) => post.bot === true;
export const isMaintainer = (post = {}) => post.association === MAINTAINER;

/**
 * The items whose latest post is from a person who is not the maintainer.
 *
 * @param {object[]} items  { kind, number, title, url, posts: [{ at, association, bot }] }, the opening post first;
 *                          bots' posts are skipped, since they neither wait nor answer
 * @param {Date} now
 * @returns {object[]}      the waiting ones, the longest wait first: { kind, number, title, url, since, days }
 */
export function waiting(items = [], now = new Date()) {
  const out = [];
  for (const item of items) {
    if (item.title === ISSUE_TITLE) continue;
    const people = (item.posts ?? []).filter((p) => !isBot(p)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    if (!people.length || isMaintainer(people[people.length - 1])) continue;
    // The wait started with the first post after the maintainer last wrote: two messages in a row are one wait.
    let first = people.length - 1;
    while (first > 0 && !isMaintainer(people[first - 1])) first--;
    const since = people[first].at;
    out.push({ kind: item.kind, number: item.number, title: item.title, url: item.url, since,
      days: Math.floor((now.getTime() - Date.parse(since)) / DAY) });
  }
  return out.sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
}

const waited = (days) => (days < 1 ? 'since today' : days === 1 ? 'for a day' : `for ${days} days`);

export function lines(list = []) {
  return list.map((w) => `- ${w.kind} [#${w.number} ${w.title.replace(/[[\]]/g, '')}](${w.url}), waiting ${waited(w.days)}`);
}

export const issueBody = (list, owner = '') => [
  `${owner ? `@${owner} ` : ''}${list.length === 1 ? 'One person is' : `${list.length} people are`} waiting on an answer here. Each item below ends with a post from someone who is not the maintainer, and a reply there takes it off this list.`,
  '',
  ...lines(list),
  '',
  'CONTRIBUTING.md promises a first answer within a week, a no included. This issue closes itself once nothing is waiting.',
  '',
  'Asked by `.github/workflows/waiting-answer.yml`; `node lib/waiting-answer.mjs report` asks the same and writes nothing.',
].join('\n');

// The items an earlier body listed, so a comment is posted only for a new one.
export const listedIn = (body = '') => new Set([...String(body).matchAll(/\[#(\d+) /g)].map((m) => Number(m[1])));

// ── Asking GitHub, and keeping one issue current ─────────────────────────────────
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const gh = (args) => { try { return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).trim(); } catch { return ''; } };
const json = (args, fallback) => { try { return JSON.parse(gh(args) || JSON.stringify(fallback)); } catch { return fallback; } };
// gh api --paginate prints one array per page; --slurp gathers them into one array of pages.
const pages = (path) => json(['api', '--paginate', '--slurp', path], []).flat();

const postOf = (x) => ({ at: x.created_at, association: x.author_association, bot: x.user?.type === 'Bot' });
const gqlPost = (x) => ({ at: x.createdAt, association: x.authorAssociation, bot: x.author?.__typename === 'Bot' });

const DISCUSSIONS = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
  discussions(first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes {
    number title url closed createdAt authorAssociation author { __typename }
    comments(last: 50) { nodes { createdAt authorAssociation author { __typename }
      replies(last: 50) { nodes { createdAt authorAssociation author { __typename } } } } } } } } }`;

/** Every issue, pull request and open discussion touched in the look-back window, each with its posts. */
export function items(repo, now = new Date()) {
  const since = new Date(now.getTime() - LOOK_BACK_DAYS * DAY).toISOString();
  const threads = pages(`repos/${repo}/issues?state=all&since=${since}&per_page=100`);
  const comments = pages(`repos/${repo}/issues/comments?since=${since}&per_page=100`);
  const byNumber = new Map();
  for (const t of threads) {
    byNumber.set(t.number, { kind: t.pull_request ? 'Pull request' : 'Issue', number: t.number, title: t.title,
      url: t.html_url, posts: [postOf(t)] });
  }
  for (const c of comments) {
    const n = Number(String(c.issue_url).split('/').pop());
    byNumber.get(n)?.posts.push(postOf(c));
  }
  const [owner, name] = repo.split('/');
  const found = json(['api', 'graphql', '-f', `query=${DISCUSSIONS}`, '-f', `owner=${owner}`, '-f', `name=${name}`], {});
  const discussions = (found.data?.repository?.discussions?.nodes ?? []).filter((d) => !d.closed).map((d) => ({
    kind: 'Discussion', number: d.number, title: d.title, url: d.url,
    posts: [gqlPost(d), ...(d.comments?.nodes ?? []).flatMap((c) => [gqlPost(c), ...(c.replies?.nodes ?? []).map(gqlPost)])],
  }));
  return [...byNumber.values(), ...discussions];
}

const openIssue = (repo) => json(['issue', 'list', '--repo', repo, '--state', 'open', '--search',
  `"${ISSUE_TITLE}" in:title`, '--json', 'number,title,body'], []).find((i) => i.title === ISSUE_TITLE) ?? null;

export function run(mode = 'report', { repo = process.env.GITHUB_REPOSITORY ?? '', owner = process.env.GITHUB_REPOSITORY_OWNER ?? '', now = new Date(), found = null } = {}) {
  const list = waiting(found ?? (repo ? items(repo, now) : []), now);
  for (const l of list.length ? lines(list) : ['Nobody is waiting on an answer.']) console.log(l);
  if (mode !== 'check' || !repo) return list;

  const existing = openIssue(repo);
  if (list.length && !existing) {
    gh(['issue', 'create', '--repo', repo, '--title', ISSUE_TITLE, '--body', issueBody(list, owner)]);
    console.log(`opened an issue: ${ISSUE_TITLE}`);
  } else if (list.length && existing) {
    const before = listedIn(existing.body);
    gh(['issue', 'edit', String(existing.number), '--repo', repo, '--body', issueBody(list, owner)]);
    const added = list.filter((w) => !before.has(w.number));
    if (added.length) {
      gh(['issue', 'comment', String(existing.number), '--repo', repo, '--body',
        [`${owner ? `@${owner} ` : ''}New since this was last said:`, '', ...lines(added)].join('\n')]);
    }
    console.log(`issue #${existing.number} brought up to date${added.length ? `, ${added.length} new` : ''}`);
  } else if (!list.length && existing) {
    gh(['issue', 'close', String(existing.number), '--repo', repo, '--comment', 'Everyone has had an answer.']);
    console.log(`issue #${existing.number} closed: nobody is waiting`);
  }
  return list;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] ?? 'report';
  if (!['report', 'check'].includes(mode)) {
    console.error('usage: node lib/waiting-answer.mjs [report | check]');
    process.exit(2);
  }
  run(mode, { repo: process.env.GITHUB_REPOSITORY || 'rafaelmatosdasilva/rms-design-system-engine',
    owner: process.env.GITHUB_REPOSITORY_OWNER || '' });
}
