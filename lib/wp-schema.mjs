// wp-schema.mjs - WordPress's own published theme.json schema, fetched for the tests that check what the engine writes.
//
// Every theme.json the engine writes (token-exports.mjs, the WordPress view of the contracts) names the schema of
// WordPress's latest release (WP_VERSION), and its tests check each file against that very schema with the engine's own
// validator (json-schema.mjs), so a file WordPress would refuse is found here and not in a team's Site Editor. On a
// team's machine nothing is fetched: export-check.mjs holds the files to the engine's own rules for theme.json.
//
// The schema is fetched, never committed (test/.wp-schema/, ignored by git): it comes from WordPress's own code, under
// WordPress's licence, not this repository's. The Tests and Windows workflows fetch it before the suite runs, and a person
// runs `fetch` once (the workflows keep it between runs); a test with nothing fetched fails and says this command, never skips.
//
//   node lib/wp-schema.mjs fetch     → test/.wp-schema/theme-<WP_VERSION>.json
//   schemaPath(), readSchema()       → where it is, and the schema (null when it was never fetched)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WP_VERSION, WP_SCHEMA } from './token-exports.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
export const FETCH_COMMAND = 'node lib/wp-schema.mjs fetch';
export const schemaPath = (root = ENGINE) => join(root, 'test', '.wp-schema', `theme-${WP_VERSION}.json`);
export function readSchema(root = ENGINE) {
  const p = schemaPath(root);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

async function fetchSchema() {
  let last = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(WP_SCHEMA, { redirect: 'follow' });
      if (!res.ok) throw new Error(`${WP_SCHEMA} answered ${res.status}`);
      const text = await res.text();
      const schema = JSON.parse(text);   // data, never code: parsed, and nothing in it is run
      if (!schema || typeof schema !== 'object' || !schema.properties?.settings) throw new Error(`${WP_SCHEMA} is not a theme.json schema`);
      mkdirSync(dirname(schemaPath()), { recursive: true });
      writeFileSync(schemaPath(), text);
      return schemaPath();
    } catch (e) { last = e; if (attempt < 5) await new Promise((r) => setTimeout(r, 5000 * attempt)); }   // a site down for a moment gets most of a minute
  }
  throw last;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== 'fetch') { console.log(FETCH_COMMAND); process.exit(2); }
  try { console.log(`WordPress ${WP_VERSION}'s theme.json schema in ${await fetchSchema()}`); }
  catch (e) { console.error(`✗ WordPress ${WP_VERSION}'s theme.json schema was not fetched: ${e.message}`); process.exit(1); }
}
