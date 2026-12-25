// wp-schema.mjs - WordPress's own published theme.json schema, fetched for the tests that check what the engine writes.
//
// Every theme.json the engine writes (token-exports.mjs, the WordPress view of the contracts) names the schema of
// WordPress's latest release (WP_VERSION), and its tests check each file against that very schema with the engine's own
// validator (json-schema.mjs), so a file WordPress would refuse is found here and not in a team's Site Editor. On a
// team's machine nothing is fetched: export-check.mjs holds the files to the engine's own rules for theme.json.
//
// The schema is fetched, never committed (test/.wp-schema/, ignored by git): it comes from WordPress's own code, under
// WordPress's licence, not this repository's. The Tests and Windows workflows fetch it before the suite runs, and a person
// runs `fetch` once; a test with nothing fetched fails and says this command, never skips.
//
//   node lib/wp-schema.mjs fetch     → test/.wp-schema/theme-<WP_VERSION>.json
//   schemaPath(), readSchema()       → where it is, and the schema (null when it was never fetched)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WP_VERSION, WP_SCHEMA } from './token-exports.mjs';
import { makeFigmaFetch } from './figma-fetch.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
export const FETCH_COMMAND = 'node lib/wp-schema.mjs fetch';
export const schemaPath = (root = ENGINE) => join(root, 'test', '.wp-schema', `theme-${WP_VERSION}.json`);
export function readSchema(root = ENGINE) {
  const p = schemaPath(root);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

// WordPress's site answers 503 for longer than a few seconds: waited out and asked again, as the DSDS releases are
// (dsds-release.mjs). Three tries six seconds apart in all failed a Windows run before its tests began (25 December 2026).
const steady = makeFigmaFetch(globalThis.fetch, 30000, { dedupe: false });
export async function fetchSchema({ fetchImpl = steady, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), root = ENGINE } = {}) {
  let last = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetchImpl(WP_SCHEMA, { redirect: 'follow' });
      if (!res.ok) throw new Error(`${WP_SCHEMA} answered ${res.status}`);
      const text = await res.text();
      const schema = JSON.parse(text);   // data, never code: parsed, and nothing in it is run
      if (!schema || typeof schema !== 'object' || !schema.properties?.settings) throw new Error(`${WP_SCHEMA} is not a theme.json schema`);
      mkdirSync(dirname(schemaPath(root)), { recursive: true });
      writeFileSync(schemaPath(root), text);
      return schemaPath(root);
    } catch (e) { last = e; if (attempt < 3) await sleep(2000 * attempt); }
  }
  throw last;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== 'fetch') { console.log(FETCH_COMMAND); process.exit(2); }
  try { console.log(`WordPress ${WP_VERSION}'s theme.json schema in ${await fetchSchema()}`); }
  catch (e) { console.error(`✗ WordPress ${WP_VERSION}'s theme.json schema was not fetched: ${e.message}`); process.exit(1); }
}
