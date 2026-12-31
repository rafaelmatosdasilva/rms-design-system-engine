// usage-readings.mjs - what was counted in a product whose files have no history, kept each day it was counted.
//
// The Usage page's past is read from a product's own git history (usage-days.mjs). A product given as a plain folder (an
// export, a download, a built site) has none, so its past was never known and it had no chart, however often it was
// counted. Each build keeps that day's count here, and the days that were counted are the chart's: nothing is said of a
// day before the first one.
//
// A kept count cannot be made again, since that day's files are gone. So one made by other rules (an earlier version of
// the code that counts) is left out: beside today's it would show a change the product never made.
//
//   keepReadings(file, day, products, { most }) → { day: { key: reading } } with today's in it, the oldest let go past `most`
//        products: { key: { places, types: { used, changed } | null, makes: {...} | null } }
//   readingOn(readings, key, day) → the last reading of that product by that day, or null before its first
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COUNTERS = ['usage-map', 'import-uses', 'page-check', 'class-use', 'test-files', 'class-components', 'usage-tokens', 'usage-makes', 'raw-census', 'own-versions'];
const rules = () => createHash('sha1').update(COUNTERS.map((f) => { try { return readFileSync(join(dirname(fileURLToPath(import.meta.url)), `${f}.mjs`), 'utf8').replace(/\r\n/g, '\n'); } catch { return ''; } }).join('\0')).digest('hex');

export function keepReadings(file, day, products, { most = 365, sign = rules() } = {}) {
  let was = {};
  try { const kept = JSON.parse(readFileSync(file, 'utf8')); if (kept.rules === sign) was = kept.days ?? {}; } catch { /* the first one */ }
  const all = { ...was, ...(Object.keys(products).length ? { [day]: products } : {}) };
  const days = Object.fromEntries(Object.keys(all).filter((d) => d <= day).sort().slice(-most).map((d) => [d, all[d]]));
  if (Object.keys(products).length) try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify({ rules: sign, days }) + '\n'); } catch { /* counted again next time */ }
  return days;
}

export const readingOn = (readings, key, day) => Object.keys(readings).filter((d) => d <= day && readings[d][key]).sort().map((d) => readings[d][key]).pop() ?? null;
