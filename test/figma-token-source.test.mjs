// A rejected Figma token is said with where it came from: a good token in .env is never sent while an old one is
// still exported, and a team that knew its token was good could not see which one the run sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { figmaTokenSources, rejectedTokenLines, tokenEnd, tokenRefused, tokenSaid, renewSaid } from '../lib/figma-token-source.mjs';
import { tempDir } from './helpers.mjs';

const project = (files) => {
  const base = tempDir('figma-token-');
  const root = join(base, 'ds');
  mkdirSync(root, { recursive: true });
  if (files.here) writeFileSync(join(root, '.env'), files.here);
  if (files.above) writeFileSync(join(base, '.env'), files.above);
  return root;
};

test('the environment\'s token is the one sent; one in .env that differs is said as not sent', () => {
  const root = project({ here: 'OTHER=1\nFIGMA_TOKEN=figd_new_token_9999\n' });
  const src = figmaTokenSources(root, { FIGMA_TOKEN: 'figd_old_token_1111' });
  assert.equal(src.sent.where, 'the environment');
  assert.deepEqual(rejectedTokenLines(src), [
    'The one sent is from the environment (ends …1111).',
    '.env holds another (ends …9999), not sent while the environment has one: if that is the good one, remove the old one from the environment.',
  ]);
});

test('with none in the environment, the project\'s .env is sent, then the one above it', () => {
  const root = project({ here: 'FIGMA_TOKEN="figd_here_2222"\n', above: 'FIGMA_TOKEN=figd_above_3333\n' });
  const src = figmaTokenSources(root, {});
  assert.deepEqual(rejectedTokenLines(src), [
    'The one sent is from .env (ends …2222).',
    '../.env holds another (ends …3333), not sent while .env has one: if that is the good one, remove the old one from .env.',
  ]);
  assert.deepEqual(rejectedTokenLines(figmaTokenSources(project({ above: 'FIGMA_TOKEN=figd_above_3333\n' }), {})), ['The one sent is from ../.env (ends …3333).']);
});

test('the same token in two places is said as the same, and no token is ever said whole', () => {
  const root = project({ here: 'FIGMA_TOKEN=figd_same_4444\n' });
  const lines = rejectedTokenLines(figmaTokenSources(root, { FIGMA_TOKEN: 'figd_same_4444' }));
  assert.deepEqual(lines, ['The one sent is from the environment (ends …4444).', '.env holds the same one.']);
  assert.ok(!lines.join(' ').includes('figd_'), 'only the last four characters');
  assert.equal(tokenEnd('abcdef'), '…cdef');
  assert.deepEqual(rejectedTokenLines(figmaTokenSources(project({}), {})), [], 'no token found: nothing to add');
});

test('a token that expired is told from a wrong one, and from a good one refused something else', async () => {
  const answer = (status, err) => ({ status, text: async () => JSON.stringify({ status, err }) });
  assert.equal(await tokenRefused(answer(403, 'Token has expired')), 'expired');
  assert.equal(await tokenRefused(answer(403, 'Invalid token')), 'invalid');
  assert.equal(await tokenRefused(answer(403, 'Invalid scope(s): file_content:read')), null);
  assert.equal(await tokenRefused(answer(404, 'Not found')), null);
  assert.equal(tokenSaid('expired'), 'The Figma token has expired');
  assert.match(renewSaid('.env'), /Personal access tokens\) and put it in FIGMA_TOKEN in \.env$/);
});

test('a token the run copied from .env into its environment is said to be in .env', () => {
  const root = project({ here: 'FIGMA_TOKEN=figd_here_2222\n', above: 'FIGMA_TOKEN=figd_above_3333\n' });
  const src = figmaTokenSources(root, { FIGMA_TOKEN: 'figd_here_2222', DESIGN_SYSTEM_ENGINE_FIGMA_FROM: '.env' });
  assert.deepEqual([src.sent.where, src.others.map((o) => o.where)], ['.env', ['../.env']]);
});
