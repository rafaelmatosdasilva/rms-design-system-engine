// privacy-again.mjs - a Dependabot pull request's privacy check, run again once its description is trimmed.
//
// dependabot-auto-merge.yml cuts the quoted release notes out of the description (dependabot-body.mjs), but the privacy
// check starts at the same moment and may read it first: it refuses a name in the quotes and stays red. The edit starts
// no check of its own, because GitHub starts no run from an edit made with a workflow's GITHUB_TOKEN, and #1139 waited
// on 23 December 2026 until somebody edited the description by hand. A check started by hand (workflow_dispatch) is not
// counted by main's rules, which take only the pull request's own, so the pull request's own run is what runs again:
// privacy.yml reads the title and description as they are now, so it judges what will be merged.
//
// GitHub runs nothing again while it is still going, and either of the two may end first, so each asks once and nobody
// holds a machine waiting: the trim, once done, runs again a check that has already failed, and a check that fails
// (privacy-again.yml) is run again when the description is already trimmed. Only a first attempt is run again: that one
// may have read the old words, a second read the new ones, and its refusal is a result.
//
//   toRunAgain(runs)   → [run id]
//   node lib/privacy-again.mjs <head sha>            after the trim
//   node lib/privacy-again.mjs <head sha> <branch>   after a check failed: only when that branch's description is trimmed

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ownWords } from './dependabot-body.mjs';
import { alreadyRunning } from './unstarted.mjs';

export const toRunAgain = (runs = []) => runs.filter((r) => r.status === 'completed' && r.conclusion === 'failure' && r.run_attempt === 1).map((r) => r.id);
export function isTrimmed(body) {
  const text = String(body ?? '').replace(/\r\n/g, '\n').trim();
  return ownWords(text) === text;
}

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export function again(sha, branch = '', { repo = process.env.GITHUB_REPOSITORY ?? '', ask = (path) => JSON.parse(gh(['api', `repos/${repo}/${path}`])),
  rerun = (id) => gh(['run', 'rerun', String(id), '--failed', '--repo', repo]) } = {}) {
  if (branch) {
    const pr = ask(`pulls?state=open&head=${encodeURIComponent(`${repo.split('/')[0]}:${branch}`)}`).find((p) => p.head.sha === sha && p.user.login === 'dependabot[bot]');
    if (!pr) { console.log('No open pull request of Dependabot\'s has this commit as its newest.'); return []; }
    if (!isTrimmed(pr.body)) { console.log(`The description of #${pr.number} is not trimmed yet: the trim runs the check again itself.`); return []; }
  }
  const ran = [];
  for (const id of toRunAgain(ask(`actions/workflows/privacy.yml/runs?head_sha=${sha}&event=pull_request&per_page=100`).workflow_runs)) {
    try { rerun(id); ran.push(id); console.log(`The privacy check (${id}) failed on its first attempt, so it reads the description again.`); } catch (e) {
      if (!alreadyRunning(e)) throw e;
      console.log(`The privacy check (${id}) is already running again.`);
    }
  }
  if (!ran.length) console.log('No privacy check to run again now.');
  return ran;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [sha, branch] = process.argv.slice(2);
  if (!sha) { console.error('usage: node lib/privacy-again.mjs <head sha> [branch]'); process.exit(2); }
  again(sha, branch);
}
