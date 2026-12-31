// font-embed.mjs - the webfonts a page links from a font service (fonts.googleapis.com), written into the page as data, so
// it draws in its own fonts on any computer: offline, behind a firewall that blocks the service, or opened as a file.
//
//   embedRemoteFonts(html, { cacheDir, fetchText, fetchBytes, subsets }) → { html, embedded: [url], kept: [{ url, why }] }
//
// Each <link rel="stylesheet"> to the service becomes a <style> with its @font-face rules, every font file in them as a
// data: address. Only the subsets kept (latin and latin-ext by default) are written, the rest left out to keep the page
// small. A stylesheet or a file that cannot be read leaves its link as it was, and says why. What was read is kept in
// cacheDir, so a later build reads nothing again.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const SERVICE = /^https:\/\/fonts\.googleapis\.com\//;
// A current browser's name: the service answers it with woff2 files, the smallest.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MIME = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf' };

const key = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
// The ampersand last, as every HTML unescape must: undone first, it turns the text "&amp;quot;" into a quote instead
// of leaving the escape a page wrote on purpose, and a font URL carrying one would be read wrong.
const unescape = (s) => String(s).replace(/&quot;/g, '"').replace(/&amp;/g, '&');

async function cached(cacheDir, url, ext, read) {
  const file = cacheDir ? join(cacheDir, key(url) + ext) : null;
  if (file && existsSync(file)) return readFileSync(file);
  const data = await read(url);
  if (file) { mkdirSync(cacheDir, { recursive: true }); writeFileSync(file, data); }
  return Buffer.isBuffer(data) ? data : Buffer.from(data);
}

const timeout = () => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined);
const netText = async (url) => { const r = await fetch(url, { headers: { 'user-agent': UA }, signal: timeout() }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
const netBytes = async (url) => { const r = await fetch(url, { headers: { 'user-agent': UA }, signal: timeout() }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); };

// The service's stylesheet → its @font-face rules for the subsets kept; a stylesheet that names no subset keeps them all.
export function keepSubsets(css, subsets = ['latin', 'latin-ext']) {
  const rules = [...String(css).matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?(@font-face\s*\{[^}]*\})/g)];
  const named = rules.some((m) => m[1]);
  return rules.filter((m) => !named || subsets.includes(m[1])).map((m) => m[2]);
}

export async function embedRemoteFonts(html, { cacheDir = null, fetchText = netText, fetchBytes = netBytes, subsets = ['latin', 'latin-ext'] } = {}) {
  const embedded = [], kept = [];
  const links = [...String(html).matchAll(/<link\b[^>]*\brel=["']?stylesheet["']?[^>]*>/gi)]
    .map((m) => ({ tag: m[0], url: unescape((/\bhref=["']([^"']+)["']/i.exec(m[0]) || [])[1] || '') }))
    .filter((l) => SERVICE.test(l.url));
  let out = String(html);
  for (const l of links) {
    try {
      const css = (await cached(cacheDir, l.url, '.css', fetchText)).toString('utf8');
      const faces = [];
      // A link may name the subsets it needs (data-subsets="latin"): the page's own faces, whose words are its own, keep
      // only those; a system's font keeps every subset asked for, its names may need them.
      const own = /\bdata-subsets=["']([\w, -]+)["']/.exec(l.tag);
      for (const face of keepSubsets(css, own ? own[1].split(/[\s,]+/).filter(Boolean) : subsets)) {
        let f = face;
        for (const u of [...new Set([...face.matchAll(/url\(\s*['"]?(https?:[^'")\s]+)['"]?\s*\)/g)].map((m) => m[1]))]) {
          const ext = (/\.(woff2|woff|ttf|otf)(?:$|\?)/i.exec(u) || [])[1]?.toLowerCase() ?? 'woff2';
          const data = await cached(cacheDir, u, '.' + ext, fetchBytes);
          f = f.split(u).join(`data:${MIME[ext]};base64,${data.toString('base64')}`);
        }
        faces.push(f);
      }
      if (!faces.length) throw new Error('no @font-face in it');
      out = out.split(l.tag).join(`<style data-font-from="${l.url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">\n${faces.join('\n')}\n</style>`);
      embedded.push(l.url);
    } catch (e) {
      kept.push({ url: l.url, why: String(e?.message || e).split('\n')[0] });
    }
  }
  return { html: out, embedded, kept };
}

// The families the page's CSS names in a font-family that nothing carries: no @font-face for them and no font service
// link naming them, and not one a computer has by itself (sans-serif, system-ui, Arial, Menlo…).
const GENERIC = /^(?:sans-serif|serif|monospace|cursive|fantasy|emoji|math|fangsong|system-ui|ui-[\w-]+|-apple-system|blinkmacsystemfont|inherit|initial|unset|revert|arial|helvetica|helvetica neue|times|times new roman|georgia|verdana|tahoma|trebuchet ms|courier|courier new|menlo|monaco|consolas|sf mono|sf pro(?: [\w ]+)?|segoe ui(?: [\w ]+)?|apple color emoji|segoe ui emoji|segoe ui symbol|noto color emoji|liberation mono|dejavu sans mono|sfmono-regular|andale mono|lucida console)$/i;
export function missingFamilies(html) {
  const css = [...String(html).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const carried = new Set([...css.matchAll(/@font-face\s*\{[^}]*?font-family:\s*['"]?([^;'"}]+)/gi)].map((m) => m[1].trim().toLowerCase()));
  for (const m of String(html).matchAll(/<link\b[^>]*href=["']https:\/\/fonts\.googleapis\.com\/css2?\?([^"']+)["']/gi))
    for (const f of unescape(m[1]).matchAll(/family=([^:&]+)/g)) carried.add(decodeURIComponent(f[1].replace(/\+/g, ' ')).toLowerCase());
  const named = new Map();
  // A family named through a custom property (font-family: var(--font-family, inter)) is read from where the page
  // defines it, else from its fallback.
  const defs = new Map([...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]));
  const first = (v, depth = 0) => {
    const x = String(v).replace(/!important/i, '').trim();
    const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/.exec(x);
    if (ref && depth < 8) return first(defs.get(ref[1]) ?? ref[2] ?? '', depth + 1);
    return x.split(',')[0].trim().replace(/^['"]|['"]$/g, '').trim();
  };
  const decls = [...css.replace(/@font-face\s*\{[^}]*\}/g, '').matchAll(/(?:^|[;{\s])font-family\s*:\s*([^;}]+)/gi)].map((m) => m[1])
    .concat([...String(html).matchAll(/\sstyle=["'][^"']*?font-family\s*:\s*([^;"']+)/gi)].map((m) => m[1]))
    // Every family a theme names through a font token (--…font-family: …, --…fontFamily: …), each theme's and brand's,
    // so the page has the font of whichever theme is chosen.
    .concat([...css.matchAll(/--[\w-]*font-?family[\w-]*\s*:\s*([^;}]+)/gi)].map((m) => m[1]));
  for (const d of decls)
    {
      // The family it asks for first: the rest are fallbacks, there for a computer that lacks it.
      const f = first(d);
      if (!f || /[()]/.test(f) || GENERIC.test(f) || carried.has(f.toLowerCase())) continue;
      if (!named.has(f.toLowerCase())) named.set(f.toLowerCase(), f);
    }
  return [...named.values()];
}

// Each family a font service has, as its stylesheet's address: the widest weights it takes (a variable font's whole
// range, else its usual weights), asked in turn until the service answers. → [{ family, url }], [{ family, why }]
export async function serviceFonts(families, { fetchText = netText, cacheDir = null } = {}) {
  const asks = ['ital,wght@0,100..900;1,100..900', 'ital,wght@0,200..900;1,200..900', 'ital,wght@0,300..800;1,300..800', 'wght@100..900', 'wght@300..800', 'ital,wght@0,400;0,700;1,400;1,700', 'wght@400;700', ''];
  const found = [], missing = [];
  for (const family of families) {
    const base = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(family).replace(/%20/g, '+');
    let hit = null;
    for (const a of asks) {
      const url = base + (a ? ':' + a : '') + '&display=swap';
      try { await cached(cacheDir, url, '.css', fetchText); hit = url; break; } catch { /* the next */ }
    }
    if (hit) found.push({ family, url: hit }); else missing.push({ family, why: 'not on the font service' });
  }
  return { found, missing };
}

// Each family's own files, wherever the system keeps them: any folder of its code (fonts/Acme/Acme-Bold.otf,
// assets/Inter-Regular.woff2, a family folder such as fonts/Inter/Regular.woff2, an installed @fontsource package),
// each written in as data. roots: the folders to look in. → { faces: [css], found: [family], missing: [family] }
const SKIP = /^(?:\.git|\.design-system-engine-[\w-]+|\.cache|\.next|\.nuxt|coverage)$/;
const SCRIPTS = /cyrillic|greek|vietnamese|hebrew|arabic|devanagari|thai|khmer|japanese|korean|chinese|symbols|math/;
export async function localFonts(families, roots = []) {
  const { fontFaces } = await import('./figma-brands.mjs');
  const files = [], seen = new Set();
  const walk = (d, depth) => {
    if (depth > 9 || files.length > 4000) return;
    let ns; try { ns = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const n of ns) {
      const p = join(d, n.name);
      if (n.isDirectory()) {
        if (SKIP.test(n.name)) continue;
        // In installed packages only the font packages are read (@fontsource/inter, @fontsource-variable/inter).
        if (n.name === 'node_modules') { for (const s of ['@fontsource', '@fontsource-variable']) walk(join(p, s), depth + 1); continue; }
        walk(p, depth + 1);
      } else if (/\.(woff2?|otf|ttf)$/i.test(n.name) && !seen.has(p)) { seen.add(p); files.push({ dir: basename(d), name: n.name, path: p }); }
    }
  };
  for (const r of roots) walk(r, 0);
  const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const faces = [], found = [], missing = [];
  for (const family of families) {
    const fam = sq(family);
    // A file named after the family, or one in a folder named after it (its name then read as the family's).
    const mine = files.filter((f) => sq(f.name).startsWith(fam) || sq(f.dir) === fam)
      .filter((f) => !SCRIPTS.test(f.name.toLowerCase()) || /latin/.test(f.name.toLowerCase()) && !/latin-?ext/.test(f.name.toLowerCase()))
      .map((f) => ({ name: sq(f.name).startsWith(fam) ? f.name : `${family}-${f.name}`, get data() { return readFileSync(f.path); } }));
    const own = mine.length ? fontFaces(family, mine) : [];
    if (own.length) { faces.push(...own); found.push(family); } else missing.push(family);
  }
  return { faces, found, missing };
}

// The faces of families a page names and nothing on it loads, with nothing fetched: the system's own font files first, in
// any folder of its code, then what an earlier build of the control center already read from a font service (cacheDir).
// → { css, found: [family], missing: [family] }
export async function facesAtHand(families, roots = [], { cacheDir = null } = {}) {
  const own = await localFonts(families, roots), css = [...own.faces];
  const nothing = async () => { throw new Error('not read before'); };
  const read = cacheDir && own.missing.length ? await serviceFonts(own.missing, { cacheDir, fetchText: nothing }) : { found: [], missing: own.missing.map((family) => ({ family })) };
  const kept = read.found.length ? await embedRemoteFonts(read.found.map((f) => `<link rel="stylesheet" href="${f.url.replace(/&/g, '&amp;')}">`).join('\n'), { cacheDir, fetchText: nothing, fetchBytes: nothing }) : { html: '', embedded: [] };
  css.push(...[...kept.html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1].trim()));
  const linked = read.found.filter((f) => kept.embedded.includes(f.url)).map((f) => f.family), left = families.filter((f) => !own.found.includes(f) && !linked.includes(f));
  const open = cacheDir && left.length ? await fontsourceFonts(left, { cacheDir, fetchText: nothing, fetchBytes: nothing }) : { faces: [], found: [], missing: left };
  css.push(...open.faces);
  return { css: css.join('\n'), found: families.filter((f) => !open.missing.includes(f)), missing: open.missing };
}

// Each family Fontsource has (open fonts beyond one service: Google's and others), its files written in as data: the
// variable file when it has one, else each weight and style it has, latin and latin-ext. → { faces, found, missing }
export async function fontsourceFonts(families, { fetchText = netText, fetchBytes = netBytes, cacheDir = null } = {}) {
  const faces = [], found = [], missing = [];
  for (const family of families) {
    const id = String(family).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    try {
      const meta = JSON.parse(String(await cached(cacheDir, `https://api.fontsource.org/v1/fonts/${id}`, '.json', fetchText)));
      const subsets = ['latin', 'latin-ext'].filter((s) => (meta.subsets ?? []).includes(s));
      const range = (s) => meta.unicodeRange?.[s] ? ` unicode-range: ${meta.unicodeRange[s]};` : '';
      const own = [];
      const face = async (url, weight, style, s) => {
        const data = await cached(cacheDir, url, '.woff2', fetchBytes);
        own.push(`@font-face { font-family: "${meta.family ?? family}"; src: url(data:font/woff2;base64,${data.toString('base64')}) format("woff2"); font-weight: ${weight}; font-style: ${style}; font-display: swap;${range(s)} }`);
      };
      const ws = meta.weights ?? [400], styles = meta.styles ?? ['normal'];
      let variable = false;
      if (meta.variable) try {
        for (const st of styles) for (const s of subsets) await face(`https://cdn.jsdelivr.net/fontsource/fonts/${id}:vf@latest/${s}-wght-${st}.woff2`, `${Math.min(...ws)} ${Math.max(...ws)}`, st, s);
        variable = true;
      } catch { own.length = 0; }
      if (!variable) for (const w of ws) for (const st of styles) for (const s of subsets) {
        const url = meta.variants?.[w]?.[st]?.[s]?.url?.woff2;
        if (url) await face(url, w, st, s);
      }
      if (!own.length) throw new Error('no files');
      faces.push(...own); found.push(meta.family ?? family);
    } catch { missing.push(family); }
  }
  return { faces, found, missing };
}
