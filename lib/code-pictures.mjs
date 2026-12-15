// code-pictures.mjs - each component's code held to its own last build, in every mode and state, as pictures.
//
// The visual compare holds the code to Figma, in one mode and the default state, and never fails. This holds the code to
// itself: the capture (codeReading.pictures: true) pictures each component in every mode and every state it already puts
// on, and a build on the base branch keeps those pictures; a pull request then says which changed and by how much, and
// fails past the team's threshold once the team makes it binding (codePicturesStrict).
//
// Each set of pictures keeps what drew it: the browser and its version, the fonts the page loaded, the pixel ratio and the
// system. A picture drawn by another browser than its reference is not held against it: the references are offered again.
//
//   writePictures(ROOT, outDir, components, drew)   the capture's pictures written to <out>/pictures, taken out of the
//                                                    snapshot (a picture per component, state and mode is too heavy for it)
//   recordPictures(outDir, { commit, branch })      this build's pictures kept as the last build's (<out>/pictures-last-build)
//   comparePictures(outDir, { threshold })          → { record, now, drawer, changed, fresh, gone, same }, the pictures
//                                                    that changed marked in <out>/pictures-diff
//   verdict(cmp, { binding, accepted })              → { code, lines }: 0 nothing held, 1 a change past the threshold
//                                                    while binding, 2 nothing to compare
//   decodePng(buf) / encodePng(w, h, rgba) / diffPixels(a, b)
//
// No dependency: a PNG is read and written with Node's zlib. The engine changes no code: it reports, and the pipeline
// decides what a non-zero exit stops.
import { inflateSync, deflateSync } from 'node:zlib';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const PICTURES = 'pictures';
export const RECORD = 'pictures-last-build';
export const DIFF = 'pictures-diff';
export const MANIFEST = 'pictures.json';
export const CHANGES = 'pictures-changes.json';
// A picture changed when more than this share of its pixels did (0.2%, as the control center's own pages).
export const THRESHOLD = 0.002;
// A pixel changed when one of its channels moved by more than this, out of 255: smoothing that differs by a step is not
// a change anyone sees.
export const TOLERANCE = 8;
export const DEFAULT_STATE = '(default)';

const safe = (s) => String(s).replace(/[^\w.-]+/g, '_');
const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

// ── PNG, read and written ──
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// → { width, height, rgba } for an 8-bit RGB or RGBA picture drawn in one pass (what a browser's screenshot is).
export function decodePng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let at = 8, width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  while (at + 8 <= buf.length) {
    const len = buf.readUInt32BE(at), name = buf.toString('latin1', at + 4, at + 8), data = buf.subarray(at + 8, at + 8 + len);
    if (name === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; interlace = data[12]; }
    else if (name === 'IDAT') idat.push(data);
    else if (name === 'IEND') break;
    at += 12 + len;
  }
  if (depth !== 8 || (type !== 6 && type !== 2) || interlace) throw new Error(`a PNG of ${depth} bits, colour type ${type}${interlace ? ', interlaced' : ''} is not read`);
  const bpp = type === 6 ? 4 : 3, stride = width * bpp, raw = inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 0xff;
    }
  }
  if (bpp === 4) return { width, height, rgba: px };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < px.length; i += 3, j += 4) { rgba[j] = px[i]; rgba[j + 1] = px[i + 1]; rgba[j + 2] = px[i + 2]; rgba[j + 3] = 255; }
  return { width, height, rgba };
}

export function encodePng(width, height, rgba) {
  const stride = width * 4, raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  const chunk = (name, data) => { const len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(name, 'latin1'), data]), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Two pictures of one size → { diff, total, share, marked }: the pixels that changed, and the new picture with them
// marked (magenta over a paler picture), for a person to see where.
export function diffPixels(a, b, { tolerance = TOLERANCE } = {}) {
  const total = b.width * b.height, marked = Buffer.alloc(total * 4);
  let diff = 0;
  for (let i = 0; i < total * 4; i += 4) {
    const moved = Math.max(Math.abs(a.rgba[i] - b.rgba[i]), Math.abs(a.rgba[i + 1] - b.rgba[i + 1]), Math.abs(a.rgba[i + 2] - b.rgba[i + 2]), Math.abs(a.rgba[i + 3] - b.rgba[i + 3]));
    if (moved > tolerance) { diff++; marked[i] = 255; marked[i + 1] = 0; marked[i + 2] = 200; marked[i + 3] = 255; continue; }
    for (let k = 0; k < 3; k++) marked[i + k] = 255 - ((255 - b.rgba[i + k]) >> 2);
    marked[i + 3] = 255;
  }
  return { diff, total, share: total ? diff / total : 0, marked };
}

// ── Written by the capture ──
// components[name].pictures: { [state]: { [mode]: { data (base64 PNG), width, height } } }, taken out of each component.
export function writePictures(ROOT, outDir, components, drew) {
  const dir = join(outDir, PICTURES);
  rmSync(dir, { recursive: true, force: true });
  const pictures = {}, from = {};
  for (const [name, c] of Object.entries(components ?? {})) {
    const pics = c?.pictures;
    if (c) delete c.pictures;
    if (!pics) continue;
    // Where it was pictured: the page and how the instance was found. Pictured elsewhere next time, it is not compared.
    from[name] = { page: c.instance?.page ?? null, how: c.instance?.how ?? null };
    for (const [state, byMode] of Object.entries(pics)) for (const [mode, p] of Object.entries(byMode ?? {})) {
      if (!p?.data) continue;
      const bytes = Buffer.from(p.data, 'base64'), file = `${safe(name)}/${safe(state)}~${safe(mode)}.png`;
      mkdirSync(join(dir, safe(name)), { recursive: true });
      writeFileSync(join(dir, file), bytes);
      ((pictures[name] ??= {})[state] ??= {})[mode] = { file, width: p.width, height: p.height, sha: createHash('sha256').update(bytes).digest('hex').slice(0, 16) };
    }
  }
  if (!Object.keys(pictures).length) return null;
  const manifest = { at: new Date().toISOString(), drew: drew ?? null, from, pictures };
  writeFileSync(join(dir, MANIFEST), JSON.stringify(manifest, null, 1) + '\n');
  return manifest;
}

export const readPictures = (outDir, which = PICTURES) => readJson(join(outDir, which, MANIFEST));

// This build's pictures kept as the last build's, for the pull requests after it (a build on the base branch).
export function recordPictures(outDir, { commit = null, branch = null } = {}) {
  const now = readPictures(outDir);
  if (!now) return null;
  const rec = join(outDir, RECORD);
  rmSync(rec, { recursive: true, force: true });
  cpSync(join(outDir, PICTURES), rec, { recursive: true });
  const kept = { ...now, commit, branch, kept: new Date().toISOString() };
  writeFileSync(join(rec, MANIFEST), JSON.stringify(kept, null, 1) + '\n');
  return kept;
}

// What drew two sets of pictures differently, in words: the browser's version, the system, the pixel ratio, the fonts.
export function drawerChanges(was, now) {
  if (!was || !now) return [];
  const out = [];
  const v = (d) => d?.browser?.product ?? null;
  if (v(was) && v(now) && v(was) !== v(now)) out.push(`the browser (${v(was)} → ${v(now)})`);
  if (was.platform && now.platform && was.platform !== now.platform) out.push(`the system (${was.platform} → ${now.platform})`);
  if (was.pixelRatio && now.pixelRatio && was.pixelRatio !== now.pixelRatio) out.push(`the pixel ratio (${was.pixelRatio} → ${now.pixelRatio})`);
  const wf = new Set(was.fonts ?? []), nf = new Set(now.fonts ?? []);
  const lost = [...wf].filter((f) => !nf.has(f)), got = [...nf].filter((f) => !wf.has(f));
  if (lost.length || got.length) out.push(`the fonts (${[...lost.map((f) => `${f} gone`), ...got.map((f) => `${f} new`)].slice(0, 4).join(', ')})`);
  return out;
}

const each = (m) => Object.entries(m?.pictures ?? {}).flatMap(([component, byState]) => Object.entries(byState).flatMap(([state, byMode]) => Object.entries(byMode).map(([mode, p]) => ({ component, state, mode, ...p }))));
const keyOf = (p) => `${p.component}\u0000${p.state}\u0000${p.mode}`;

// This build's pictures against the last build's: each that changed by more than the threshold, how much, and marked in
// <out>/pictures-diff; the ones new and gone; and what drew them, when it is not what drew the references.
export function comparePictures(outDir, { threshold = THRESHOLD, tolerance = TOLERANCE } = {}) {
  const record = readPictures(outDir, RECORD), now = readPictures(outDir);
  const out = { record: record ? { at: record.at, kept: record.kept ?? null, commit: record.commit ?? null, branch: record.branch ?? null, drew: record.drew ?? null } : null, now: now ? { at: now.at, drew: now.drew ?? null } : null, drawer: [], changed: [], fresh: [], gone: [], moved: [], same: 0, unread: [], threshold };
  if (!record || !now) return out;
  out.drawer = drawerChanges(record.drew, now.drew);
  const diffDir = join(outDir, DIFF);
  rmSync(diffDir, { recursive: true, force: true });
  // A component pictured from another page, or found another way (an instance, a copy, a bare element), is not the same
  // picture of it: said, never compared.
  const placed = (f) => (f ? `${f.page ?? 'a page'}${f.how ? `, ${f.how === 'found' ? 'an instance' : f.how === 'bare' ? 'a bare element' : f.how.replace(/-/g, ' ')}` : ''}` : null);
  const moved = new Set();
  for (const [name, f] of Object.entries(now.from ?? {})) {
    const r = record.from?.[name];
    if (r && (r.page !== f.page || r.how !== f.how)) { moved.add(name); out.moved.push({ component: name, was: placed(r), now: placed(f) }); }
  }
  const was = new Map(each(record).filter((p) => !moved.has(p.component)).map((p) => [keyOf(p), p]));
  for (const p of each(now)) {
    if (moved.has(p.component)) continue;
    const r = was.get(keyOf(p));
    was.delete(keyOf(p));
    if (!r) { out.fresh.push({ component: p.component, state: p.state, mode: p.mode, file: p.file }); continue; }
    if (r.sha && r.sha === p.sha) { out.same++; continue; }
    let a, b;
    try { a = decodePng(readFileSync(join(outDir, RECORD, r.file))); b = decodePng(readFileSync(join(outDir, PICTURES, p.file))); }
    catch (e) { out.unread.push({ component: p.component, state: p.state, mode: p.mode, why: String(e.message ?? e) }); continue; }
    const base = { component: p.component, state: p.state, mode: p.mode, file: p.file, was: r.file };
    if (a.width !== b.width || a.height !== b.height) { out.changed.push({ ...base, share: 1, size: { was: [r.width, r.height], now: [p.width, p.height] } }); continue; }
    const d = diffPixels(a, b, { tolerance });
    if (d.share <= threshold) { out.same++; continue; }
    const diffFile = p.file;
    mkdirSync(join(diffDir, safe(p.component)), { recursive: true });
    writeFileSync(join(diffDir, diffFile), encodePng(b.width, b.height, d.marked));
    out.changed.push({ ...base, share: d.share, diff: diffFile });
  }
  for (const r of was.values()) out.gone.push({ component: r.component, state: r.state, mode: r.mode });
  out.changed.sort((x, y) => y.share - x.share || x.component.localeCompare(y.component));
  return out;
}

// A component's new pictures are accepted when a person signed off "new pictures of <component>" after the references
// were kept: a sign-off from before them was for an older change.
export const acceptedBy = (signOffs, keptAt) => (name) => (signOffs ?? []).some((s) => s.what === `new pictures of ${name}` && s.by && (!keptAt || String(s.at) > String(keptAt)));

const pct = (s) => `${s >= 1 ? 100 : s * 100 < 1 ? (s * 100).toFixed(1) : Math.round(s * 100)}%`;
const where = (c) => `${c.state === DEFAULT_STATE ? '' : `${c.state}, `}${c.mode}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const size = (wh) => wh.map((n) => Math.round(n)).join('×');

// A change accepted: a person signed off "new pictures of <component>" after the references were kept (accepted(name)).
// → { code, lines, held }
export function verdict(cmp, { binding = false, accepted = () => false, cmd = 'rms-design-system-engine' } = {}) {
  if (!cmp.now) return { code: 2, held: [], lines: [`🖼️ No pictures of the code to compare: turn on codeReading.pictures in ds-config.json and run the audit (it pictures each component in every mode and state).`] };
  if (!cmp.record) return { code: 0, held: [], lines: [`🖼️ No pictures kept from the base branch yet. A build there keeps them: ${cmd} --pictures --record, and the pipeline keeps the folder in its cache.`] };
  const lines = [], byComp = new Map();
  for (const c of cmp.changed) (byComp.get(c.component) ?? byComp.set(c.component, []).get(c.component)).push(c);
  if (cmp.drawer.length) {
    lines.push(`🖼️ Drawn by something other than the base branch's pictures: ${cmp.drawer.join(', ')}. ${cmp.changed.length ? `${plural(cmp.changed.length, 'picture')} of ${plural(byComp.size, 'component')} differ, and none is held against the change.` : 'None of the pictures differs.'}`);
    lines.push(`   NEXT: keep these as the new references with a build on the base branch (${cmd} --pictures --record).`);
    return { code: 0, held: [], lines };
  }
  const held = [];
  if (!cmp.changed.length) lines.push(`🖼️ Each component draws as it did in the last build on the base branch: ${plural(cmp.same, 'picture')} the same${cmp.fresh.length ? `, ${cmp.fresh.length} new` : ''}${cmp.gone.length ? `, ${cmp.gone.length} gone` : ''}.`);
  else {
    lines.push(`🖼️ ${plural(byComp.size, 'component')} ${byComp.size === 1 ? 'draws' : 'draw'} differently from the last build on the base branch (past ${pct(cmp.threshold)} of a picture's pixels):`);
    for (const [name, list] of byComp) {
      const ok = accepted(name);
      if (!ok) held.push(name);
      const said = list.slice(0, 3).map((c) => `${where(c)} ${c.size ? `its size ${size(c.size.was)} → ${size(c.size.now)}` : pct(c.share)}`).join(', ');
      lines.push(`   ${ok ? '✓' : binding ? '✗' : '•'} ${name}: ${said}${list.length > 3 ? ` and ${list.length - 3} more` : ''}${ok ? ' (signed off)' : ''}`);
    }
    if (cmp.fresh.length || cmp.gone.length) lines.push(`   ${[cmp.fresh.length && `${plural(cmp.fresh.length, 'picture')} new`, cmp.gone.length && `${plural(cmp.gone.length, 'picture')} gone`].filter(Boolean).join(', ')}.`);
    if (held.length) lines.push(`   Where it changed is marked in ${DIFF}. A change meant: ${cmd} --sign-off "new pictures of ${held[0]}" --by "<who>".${binding ? '' : ' Not binding: codePicturesStrict makes a change nobody signed off fail.'}`);
  }
  if (cmp.moved.length) lines.push(`   Pictured from another place than in the last build, so not compared: ${cmp.moved.slice(0, 6).map((m) => `${m.component} (${m.was} → ${m.now})`).join(', ')}${cmp.moved.length > 6 ? ` and ${cmp.moved.length - 6} more` : ''}.`);
  if (cmp.unread.length) lines.push(`   Not compared: ${cmp.unread.map((u) => `${u.component} ${where(u)} (${u.why})`).join(', ')}.`);
  return { code: binding && held.length ? 1 : 0, held, lines };
}
