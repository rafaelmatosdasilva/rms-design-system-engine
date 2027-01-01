// product-hosted.mjs - a product's hosted page: whether it answers, and the picture of it that is the product's thumbnail.
//
// A team that hosts its prototypes on a page of its own gives each product a link (products.json → url). That page is the
// most faithful source of the thumbnail on the Products grid: a local build of the product's source differs from what is
// deployed, so a product with a link is pictured from its page only, and nothing is built or installed here. The page is opened in Chrome at its address, as a
// person would (product-shots.mjs, for an http or https address), in the light and the dark mode.
//
//   - A page that does not answer (the host is down, the address is wrong, a status of 400 or more) is said as that, "the page
//     did not answer", and the last picture taken of the same address is kept.
//   - An address that sends the browser to another site or to a sign-in did not answer with the product's page, so what
//     answers is never kept as its picture. A picture kept from before this was asked may be of that other page: it goes.
//   - A product with no link is pictured from its own web page as it opens, built from its source (control-center-gen.mjs,
//     view.productPreviews), and says so; with no web page either, it has no thumbnail.
//   - A picture the team chose (products.json → picture: an image in the product's repository or the system's folder, or an
//     image's https address) comes before both: for a product whose page asks for a sign-in, or that has none to open. It is
//     shown in the same window as every other, filled from its top left corner, and the panel says it was chosen.
//   - A picture is kept with the address it was taken from: a new address is another page, so the old picture is let go.
//
// Kept under the engine's output folder, one folder a product (never in the product's own repository):
//   product-pictures/<key>/record.json   { url, tried, at?, landed?, ok, why? }   tried: the last attempt, at: the last picture
//                                         taken, landed: where that picture was taken
//   product-pictures/<key>/light.jpg, dark.jpg
//
//   reachable(url, { fetch, timeout })       → { ok, status?, why?, elsewhere? }  whether the address answers with its own page
//   takeHosted(ROOT, [{ key, url, picture?, dir? }], opts) (picture: the chosen one, dir: the product's folder)
//                                             → { [key]: record } the pages tried now, their pictures kept
//   hostedOf(ROOT, key, url)                 → { state, at?, tried?, why?, light?, dark? } what is kept for a product
//                                              state: 'none' (no link) | 'waiting' (a link, never tried) | 'pictured' | 'unanswered'
//                                              | 'unpictured' (it answered and could not be pictured). With { pictures: true } the pictures too,
//                                              as data addresses: left out otherwise, since they are large
import { readFileSync, writeFileSync, existsSync, mkdirSync, realpathSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { landedElsewhere } from './running-product.mjs';

const HOME = 'product-pictures';
const dirOf = (ROOT, key) => join(resolve(ROOT), OUT_DIR, HOME, String(key).replace(/[^\w.-]/g, '_'));
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const dataUrl = (p) => { try { return `data:image/jpeg;base64,${readFileSync(p).toString('base64')}`; } catch { return null; } };

// Why an answer is not the product's page, naming where it came from and nothing after its path.
const sentTo = (landed) => { try { const u = new URL(landed); return `it sent the browser to ${u.host}${u.pathname === '/' ? '' : u.pathname}, which is not the product's page`; } catch { return 'it sent the browser elsewhere'; } };

// Whether an address answers with its own page: any answer below 400 after redirects, from the site that was asked.
// Never more than one request.
export async function reachable(url, { fetch: get = globalThis.fetch, timeout = 20_000 } = {}) {
  if (typeof get !== 'function') return { ok: true };   // no way to ask: Chrome's own answer decides
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await get(url, { redirect: 'follow', signal: ctl.signal, headers: { accept: 'text/html,*/*' } });
    try { await r.body?.cancel?.(); } catch { /* not read */ }
    if (r.url && landedElsewhere(url, r.url)) return { ok: false, status: r.status, elsewhere: true, why: sentTo(r.url) };
    return r.status < 400 ? { ok: true, status: r.status } : { ok: false, status: r.status, why: `it answered ${r.status}` };
  } catch (e) {
    return { ok: false, why: ctl.signal.aborted ? 'it did not answer in time' : `it could not be reached (${String(e?.cause?.code ?? e?.code ?? 'no connection')})` };
  } finally { clearTimeout(timer); }
}

// What is kept for a product, against the link it has now.
export function hostedOf(ROOT, key, url, { pictures = false } = {}) {
  if (!url) return { state: 'none' };   // url: the hosted page's address, or the chosen picture as products.json gives it
  const dir = dirOf(ROOT, key), rec = readJson(join(dir, 'record.json'));
  // Kept for another address: another page, so nothing of it is this one's.
  if (!rec || rec.url !== url) return { state: 'waiting' };
  const light = existsSync(join(dir, 'light.jpg')) ? join(dir, 'light.jpg') : null, dark = existsSync(join(dir, 'dark.jpg')) ? join(dir, 'dark.jpg') : null;
  const base = { tried: rec.tried, ...(rec.at ? { at: rec.at } : {}), ...(light || dark ? { kept: true } : {}), ...(pictures && (light || dark) ? { light: dataUrl(light), dark: dataUrl(dark) } : {}) };
  if (!rec.ok) return { state: rec.kind ?? 'unanswered', ...base, ...(rec.why ? { why: rec.why } : {}) };
  return light || dark ? { state: 'pictured', ...base } : { state: 'waiting', tried: rec.tried };
}

// The pages tried now: each asked first, then opened in Chrome in both modes. A picture is kept only when both the answer and
// the shot are good, and a failure keeps the one taken before for the same address.
const IMAGE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }, HEAVIEST = 12_000_000;
// The image a team chose → { data } or { why }. A path is looked for in the product's folder, then in the system's, and
// never outside them.
async function chosenImage(ROOT, dir, picture, { fetch: get = globalThis.fetch, timeout = 20_000 } = {}) {
  if (/^https?:\/\//i.test(picture)) {
    try {
      const r = await get(picture, { redirect: 'follow', signal: AbortSignal.timeout(timeout), headers: { accept: 'image/*' } }), type = (r.headers.get('content-type') ?? '').split(';')[0].trim();
      if (r.status >= 400) return { why: `it answered ${r.status}` };
      if (!Object.values(IMAGE).includes(type)) return { why: 'that address is not a picture' };
      const b = Buffer.from(await r.arrayBuffer());
      return b.length > HEAVIEST ? { why: 'it is larger than 12 MB' } : { data: `data:${type};base64,${b.toString('base64')}` };
    } catch { return { why: 'it could not be reached' }; }
  }
  const type = IMAGE[/\.(\w+)$/.exec(picture)?.[1].toLowerCase()];
  if (!type) return { why: 'it is not a PNG, JPG, WebP, GIF or AVIF' };
  for (const home of [dir, resolve(ROOT)].filter(Boolean)) {
    const file = resolve(home, picture);
    if (!existsSync(file)) continue;
    const real = realpathSync(file), top = realpathSync(home);
    if (!real.startsWith(top + sep)) continue;
    const b = readFileSync(real);
    return b.length > HEAVIEST ? { why: 'it is larger than 12 MB' } : { data: `data:${type};base64,${b.toString('base64')}` };
  }
  return { why: 'no such file in the product\'s repository or beside products.json' };
}

export async function takeHosted(ROOT, list = [], { chromePath = null, shots = null, check = reachable, fetch = globalThis.fetch, now = () => new Date().toISOString() } = {}) {
  const out = {};
  const take = shots ?? (async (items, opts) => (await import('./product-shots.mjs')).productShots(ROOT, items, [], { chromePath, ...opts }));
  for (const { key, url: address, picture = null, dir: folder = null } of list) {
    const url = picture ?? address;
    if (!key || !url) continue;
    const dir = dirOf(ROOT, key), file = join(dir, 'record.json'), before = readJson(file);
    const same = before?.url === url;
    const record = { url, tried: now(), ...(same && before?.at ? { at: before.at } : {}), ...(same && before?.landed ? { landed: before.landed } : {}), ok: false };
    if (!same) rmSync(dir, { recursive: true, force: true });   // another address: the old picture is another page's
    const image = picture ? await chosenImage(ROOT, folder, picture, { fetch }) : null;
    const answer = image ? { ok: !!image.data, why: image.why } : await check(url);
    // Elsewhere: nothing new is kept, and neither is an old picture nobody knows the place of, which may be of that page.
    const elsewhere = (why) => { record.why = why; record.kind = 'unanswered'; if (!record.landed) { delete record.at; for (const f of ['light.jpg', 'dark.jpg']) rmSync(join(dir, f), { force: true }); } };
    if (answer.elsewhere) elsewhere(answer.why);
    else if (!answer.ok) { record.why = answer.why ?? 'it did not answer'; record.kind = image ? 'unread' : 'unanswered'; }
    else {
      const opts = { settleMs: 2500, scale: 2, maxBytes: 2_500_000 };
      // A chosen picture is drawn on a page of ours, so it is the size of every other and as sharp.
      const page = image && join(dir, 'picture.html');
      if (page) { mkdirSync(dir, { recursive: true }); writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>Picture</title><body style="margin:0"><img alt="" src="${image.data}" style="display:block;width:100vw;height:100vh;object-fit:cover;object-position:left top">`); }
      const item = [{ key, ...(page ? { page } : { url }), size: { w: 1000, h: 620 } }];
      const inMode = async (scheme) => (await take(item.map((x) => ({ ...x })), { ...opts, scheme }))[key] ?? {};
      // A page may send the browser on by itself once it is open, which only the browser sees.
      const away = (s) => !image && !!s.landed && landedElsewhere(url, s.landed);
      const first = await inMode('light'), light = first.shot ?? null;
      const second = light && !image && !away(first) ? await inMode('dark') : {}, dark = second.shot ?? null;
      const gone = [first, second].find(away);
      if (page) rmSync(page, { force: true });
      if (gone) elsewhere(sentTo(gone.landed));
      else if (!light) { record.why = 'it answered, but could not be pictured'; record.kind = 'unpictured'; }
      else {
        mkdirSync(dir, { recursive: true });
        const save = (name, data) => { const m = /^data:image\/jpeg;base64,(.+)$/.exec(data ?? ''); if (m) writeFileSync(join(dir, name), Buffer.from(m[1], 'base64')); else rmSync(join(dir, name), { force: true }); };
        save('light.jpg', light); save('dark.jpg', dark);
        record.ok = true; record.at = record.tried;
        if (first.landed) record.landed = first.landed; else delete record.landed;
      }
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
    out[key] = record;
  }
  return out;
}
