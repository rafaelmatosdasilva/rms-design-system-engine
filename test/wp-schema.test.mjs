// WordPress's schema fetched for the tests (wp-schema.mjs): an answer its site did not give is asked for again, and what
// is not the schema is never kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fetchSchema, readSchema, schemaPath } from '../lib/wp-schema.mjs';
import { tempDir } from './helpers.mjs';

const answers = (...list) => { const f = async () => { f.asked++; const s = list.length > 1 ? list.shift() : list[0]; return { ok: s.status === undefined, status: s.status ?? 200, text: async () => s.body ?? '' }; }; f.asked = 0; return f; };
const sleep = async () => {}, schema = { body: '{"properties":{"settings":{}}}' };

test('a site that is down is asked again, and the schema kept once it answers', async () => {
  const root = tempDir('wp-schema-'), fetchImpl = answers({ status: 503 }, { status: 503 }, schema);
  assert.equal(await fetchSchema({ fetchImpl, sleep, root }), schemaPath(root));
  assert.equal(fetchImpl.asked, 3);
  assert.deepEqual(readSchema(root), { properties: { settings: {} } });
});

test('a site that stays down, or answers something else, is said and keeps nothing', async () => {
  const root = tempDir('wp-schema-');
  await assert.rejects(fetchSchema({ fetchImpl: answers({ status: 503 }), sleep, root }), /answered 503/);
  await assert.rejects(fetchSchema({ fetchImpl: answers({ body: '{"a":1}' }), sleep, root }), /is not a theme\.json schema/);
  assert.equal(existsSync(schemaPath(root)), false);
});
