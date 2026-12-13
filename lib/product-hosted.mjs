// product-hosted.mjs - a product's hosted page: whether it answers, and the picture of it that is the product's thumbnail.
//
// A team that hosts its prototypes on a page of its own gives each product a link (products.json → url). That page is the
// most faithful source of the thumbnail on the Products grid: a local build of the product's source differs from what is
// deployed, so a product with a link is pictured from its page only, and nothing is built or installed here. The page is opened in Chrome at its address, as a
// person would (product-shots.mjs, for an http or https address), in the light and the dark mode.
//
//   - A page that does not answer (the host is down, the address is wrong, a status of 400 or more) is said as that, "the page
//     did not answer", and the last picture taken of the same address is kept.
//   - A product with no link is pictured from its own web page as it opens, built from its source (control-center-gen.mjs,
//     view.productPreviews), and says so; with no web page either, it has no thumbnail.
//   - A picture is kept with the address it was taken from: a new address is another page, so the old picture is let go.
//
// Kept under the engine's output folder, one folder a product (never in the product's own repository):
//   product-pictures/<key>/record.json   { url, tried, at?, ok, why? }   tried: the last attempt, at: the last picture taken
//   product-pictures/<key>/light.jpg, dark.jpg
//
//   reachable(url, { fetch, timeout })       → { ok, status?, why? }  whether the address answers with a page
//   takeHosted(ROOT, [{ key, url }], opts)   → { [key]: record } the pages tried now, their pictures kept
//   hostedOf(ROOT, key, url)                 → { state, at?, tried?, why?, light?, dark? } what is kept for a product
//                                              state: 'none' (no link) | 'waiting' (a link, never tried) | 'pictured' | 'unanswered'
//                                              | 'unpictured' (it answered and could not be pictured). With { pictures: true } the pictures too,
//                                              as data addresses: left out otherwise, since they are large
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';

const HOME = 'product-pictures';
const dirOf = (ROOT, key) => join(resolve(ROOT), OUT_DIR, HOME, String(key).replace(/[^\w.-]/g, '_'));
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const dataUrl = (p) => { try { return `data:image/jpeg;base64,${readFileSync(p).toString('base64')}`; } catch { return null; } };

// Whether an address answers with a page: any answer below 400 after redirects. Never more than one request.
export async function reachable(url, { fetch: get = globalThis.fetch, timeout = 20_000 } = {}) {
  if (typeof get !== 'function') return { ok: true };   // no way to ask: Chrome's own answer decides
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await get(url, { redirect: 'follow', signal: ctl.signal, headers: { accept: 'text/html,*/*' } });
    try { await r.body?.cancel?.(); } catch { /* not read */ }
    return r.status < 400 ? { ok: true, status: r.status } : { ok: false, status: r.status, why: `it answered ${r.status}` };
  } catch (e) {
    return { ok: false, why: ctl.signal.aborted ? 'it did not answer in time' : `it could not be reached (${String(e?.cause?.code ?? e?.code ?? 'no connection')})` };
  } finally { clearTimeout(timer); }
}

// What is kept for a product, against the link it has now.
export function hostedOf(ROOT, key, url, { pictures = false } = {}) {
  if (!url) return { state: 'none' };
  const dir = dirOf(ROOT, key), rec = readJson(join(dir, 'record.json'));
  // Kept for another address: another page, so nothing of it is this one's.
  if (!rec || rec.url !== url) return { state: 'waiting' };
  const light = existsSync(join(dir, 'light.jpg')) ? join(dir, 'light.jpg') : null, dark = existsSync(join(dir, 'dark.jpg')) ? join(dir, 'dark.jpg') : null;
  const base = { tried: rec.tried, ...(rec.at ? { at: rec.at } : {}), ...(light || dark ? { kept: true } : {}), ...(pictures && (light || dark) ? { light: dataUrl(light), dark: dataUrl(dark) } : {}) };
  if (!rec.ok) return { state: rec.kind === 'unpictured' ? 'unpictured' : 'unanswered', ...base, ...(rec.why ? { why: rec.why } : {}) };
  return light || dark ? { state: 'pictured', ...base } : { state: 'waiting', tried: rec.tried };
}

// The pages tried now: each asked first, then opened in Chrome in both modes. A picture is kept only when both the answer and
// the shot are good, and a failure keeps the one taken before for the same address.
export async function takeHosted(ROOT, list = [], { chromePath = null, shots = null, check = reachable, now = () => new Date().toISOString() } = {}) {
  const out = {};
  const take = shots ?? (async (items, opts) => (await import('./product-shots.mjs')).productShots(ROOT, items, [], { chromePath, ...opts }));
  for (const { key, url } of list) {
    if (!key || !url) continue;
    const dir = dirOf(ROOT, key), file = join(dir, 'record.json'), before = readJson(file);
    const same = before?.url === url;
    const record = { url, tried: now(), ...(same && before?.at ? { at: before.at } : {}), ok: false };
    if (!same) rmSync(dir, { recursive: true, force: true });   // another address: the old picture is another page's
    const answer = await check(url);
    if (!answer.ok) { record.why = answer.why ?? 'it did not answer'; record.kind = 'unanswered'; }
    else {
      const opts = { settleMs: 2500, scale: 2, maxBytes: 2_500_000 };
      const item = [{ key, url, size: { w: 1000, h: 620 } }];
      const light = (await take(item.map((x) => ({ ...x })), { ...opts, scheme: 'light' }))[key]?.shot ?? null;
      const dark = light ? (await take(item.map((x) => ({ ...x })), { ...opts, scheme: 'dark' }))[key]?.shot ?? null : null;
      if (!light) { record.why = 'it answered, but could not be pictured'; record.kind = 'unpictured'; }
      else {
        mkdirSync(dir, { recursive: true });
        const save = (name, data) => { const m = /^data:image\/jpeg;base64,(.+)$/.exec(data ?? ''); if (m) writeFileSync(join(dir, name), Buffer.from(m[1], 'base64')); else rmSync(join(dir, name), { force: true }); };
        save('light.jpg', light); save('dark.jpg', dark);
        record.ok = true; record.at = record.tried;
      }
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
    out[key] = record;
  }
  return out;
}
