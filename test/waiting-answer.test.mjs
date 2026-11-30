// waiting-answer.mjs - who wrote here and has not had an answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ISSUE_TITLE, issueBody, lines, listedIn, run, waiting } from '../lib/waiting-answer.mjs';

const wf = readFileSync(new URL('../.github/workflows/waiting-answer.yml', import.meta.url), 'utf8');
const contributing = readFileSync(new URL('../.github/CONTRIBUTING.md', import.meta.url), 'utf8');

const NOW = new Date('2026-11-30T12:00:00Z');
const at = (daysAgo) => new Date(NOW.getTime() - daysAgo * 24 * 3600 * 1000).toISOString();
const person = (d) => ({ at: at(d), association: 'NONE' });
const maintainer = (d) => ({ at: at(d), association: 'OWNER' });
const bot = (d) => ({ at: at(d), association: 'NONE', bot: true });
const item = (number, posts, kind = 'Issue') => ({ kind, number, title: `Item ${number}`, url: `https://example.com/${number}`, posts });

test('an item that ends with a person who is not the maintainer is waiting', () => {
  const list = waiting([item(1, [person(3)])], NOW);
  assert.equal(list.length, 1);
  assert.equal(list[0].days, 3);
});

test("the maintainer's own issue with a stranger's comment last is waiting: the case that went unseen", () => {
  const list = waiting([item(20, [maintainer(40), person(37)])], NOW);
  assert.deepEqual(list.map((w) => [w.number, w.days]), [[20, 37]]);
});

test('a reply from the maintainer takes an item off the list', () => {
  assert.deepEqual(waiting([item(2, [person(5), maintainer(4)])], NOW), []);
  assert.deepEqual(waiting([item(3, [maintainer(5)])], NOW), [], "the maintainer's own issue, nobody else in it");
});

test('bots neither wait nor answer', () => {
  assert.deepEqual(waiting([item(4, [bot(2)])], NOW), [], "a bot's own issue is nobody waiting");
  const list = waiting([item(5, [person(6), bot(1)])], NOW);
  assert.equal(list.length, 1, "a bot's comment after a person is not an answer");
  assert.equal(list[0].days, 6);
});

test('two posts in a row are one wait, counted from the first', () => {
  const list = waiting([item(6, [maintainer(10), person(8), person(2)])], NOW);
  assert.equal(list[0].days, 8);
});

test('the longest wait comes first, and discussions and pull requests count alike', () => {
  const list = waiting([item(7, [person(1)], 'Discussion'), item(8, [person(9)], 'Pull request'), item(9, [person(4)])], NOW);
  assert.deepEqual(list.map((w) => w.number), [8, 9, 7]);
});

test('the issue this keeps is never itself an item waiting', () => {
  assert.deepEqual(waiting([{ ...item(10, [person(1)]), title: ISSUE_TITLE }], NOW), []);
});

test('the issue names the maintainer, lists each item, and a later body is read back for what is new', () => {
  const list = waiting([item(11, [person(2)]), item(12, [person(0)])], NOW);
  const body = issueBody(list, 'someone');
  assert.match(body, /^@someone 2 people are waiting/);
  assert.match(body, /\[#11 Item 11\]\(https:\/\/example\.com\/11\), waiting for 2 days/);
  assert.match(body, /\[#12 Item 12\]\(https:\/\/example\.com\/12\), waiting since today/);
  assert.deepEqual([...listedIn(body)], [11, 12]);
  assert.equal(lines([{ ...list[0], title: 'a [link] title' }])[0].includes('[link]'), false, 'brackets in a title never break the link');
});

test('report writes nothing and says when nobody is waiting', () => {
  assert.deepEqual(run('report', { repo: '', now: NOW, found: [] }), []);
});

test('the workflow runs when a person writes and daily, and answers a pull request from outside by closing it', () => {
  for (const on of ['issues:', 'issue_comment:', 'discussion:', 'discussion_comment:', 'pull_request_target:', 'schedule:']) {
    assert.ok(wf.includes(on), `runs on ${on}`);
  }
  assert.match(wf, /node lib\/waiting-answer\.mjs check/);
  assert.match(wf, /gh pr close/);
  assert.doesNotMatch(wf, /ref:\s*\$\{\{\s*github\.event\.pull_request/, 'nothing of an outside pull request is checked out');
  assert.match(contributing, /pull requests are not accepted/, 'the closing note says what CONTRIBUTING.md says');
});
