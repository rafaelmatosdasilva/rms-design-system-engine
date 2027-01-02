// control-center-files.mjs - the control center as a page and the files beside it.
//
// The page links its own styles and code, its fonts and its data as files of their own, in one folder beside it and
// each named by what it holds (assets/control-center.<hash>.css): the page and that folder are all a person downloads to
// open it on their computer. A host serves them once and a browser keeps them, so a visitor coming back after a rebuild
// downloads only what changed (the page and its data), and the component panel, the same page in a frame, reads
// everything from the browser's cache. Classic <script src> files and plain <link> stylesheets, never fetch or a module:
// the page still opens from disk, double-clicked.
//
// The pictures the data carries (a component's Figma images, a screen's shot) go into files of their own too
// (assets/img/<hash>.png), the data keeping their address. A picture hardly compresses, so written into the data it was
// most of what a visitor waited for before the page showed anything (on one guide 690 pictures, 11 MB of 27); as files,
// the browser fetches only the ones on screen and keeps them. A small one stays in the data: a file of its own would
// cost more than it saves. Whatever reads the page back (readPage) gets them written back in, as before.
//
// What only a component's own page reads (its code, its whole changelog, its Code Connect, its Figma images) goes into
// a file of its own too, its part (assets/<base>.part.<hash>.js), loaded when that component's page or panel opens. The
// first screen (Status, the menu, the overview) reads the rest of the data, and of a part only the little it uses (the
// root element of the component's template, the release and date of each change), which stays in the data. A large
// guide's data was mostly these, read by nobody until a component opened. Whatever reads the page back gets every part
// written back in, as before.
//
// More of what the first screen never shows goes into files of its own the same way, each a later file
// (assets/<base>.later.<hash>.js) loaded the first time it is used (LATERS): the brands' embedded fonts (their files
// written in as data, loaded when a brand is chosen), what makes a theme's token files (when one is exported), the
// Showroom screens' drawings (when the Showroom or a screen's card is shown) and the intent layer's text, as the agents read it, for each page (when a page's row opens). The data
// keeps each value's place, empty, so the first screen reads it as before: what is there, never what it says. An
// address that shows one at once (?all, #prototypes, #documentation, a brand already chosen) loads it with the data, so
// the engine's checks in a browser find everything where it was. Whatever reads the page back gets them written back in.
//
// The data and the parts are loaded by a few lines in the page (BOOT), never a fixed <script src>: the component panel,
// the same page in a frame, takes them from the page around it (the same files, so the same data), as that page read
// them, and downloads nothing a second time, on a host that sends no cache header too.
//
//   splitPage(html, base)        → { html, files: Map(name → text or bytes) }   the page as it links its files
//   pageLinks(html, read)        → the files a page uses beside it: what it links, and the parts and pictures its data names
//   writeControlCenter(path, html)  → { files: [names], bytes }           writes the page and its files, removes stale ones
//   readPage(path)               → the page with every file it links written back in (one text, as before the split)
//   pageData(path)               → its data (cc-data), parsed
//   dataIn(html), withData(html, data) → the data of a page's text, and the text with other data
//   writeMachine(path, html)     → { files: [names] }   the page's twin in text beside it (control-center-machine.mjs)
//   copyPage(path, folder)       → the page as index.html and its files, copied there (node control-center-files.mjs page folder)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, unlinkSync, existsSync, mkdirSync, copyFileSync, cpSync, rmSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { machineFiles, isMachineFile, MACHINE_INDEX, MACHINE_TOKENS, MACHINE_DIR } from './control-center-machine.mjs';
import { OUT_DIR } from './names.mjs';
import { handedOn } from './planted-text.mjs';

// What the template marks to go into a file: <!--cc-file:name--> right before its <style> or <script>.
const FILE_MARK = /<!--cc-file:([\w-]+)-->\s*<(style|script)>([\s\S]*?)<\/\2>/g;
const DATA_TAG = /<script type="application\/json" id="(?:cc|sg)-data">([\s\S]*?)<\/script>/;
const APP_MARK = /<!--cc-manifest:(\{[\s\S]*?\})-->/;
const FONT_STYLE = /<style data-font-from="([^"]*)">([\s\S]*?)<\/style>/g;
// The folder beside the page its files go in.
export const ASSETS = 'assets';
// The files this module writes (and may remove): its names, a hash of ten hex digits, .css or .js; in the assets folder,
// or beside the page as an earlier build wrote them (removed once no page links them).
// The page's own files, by their name now or the one they had before the page was called the control center.
const OWN_NAME = /^(?:(?:control-center|styleguide|fonts|[\w+-]+\.(?:data|part|later))\.[0-9a-f]{10}\.(?:css|js)|[\w+-]+\.app\.[0-9a-f]{10}\.webmanifest)$/;
// The pictures taken out of the data: in their own folder in the assets, named by their bytes.
export const PICTURES = `${ASSETS}/img`;
const OWN_PICTURE = /^assets\/img\/[0-9a-f]{10}\.(?:png|jpg|webp|gif|svg)$/;
export const isOwnFile = (rel) => OWN_NAME.test(rel) || OWN_PICTURE.test(rel) || (String(rel).startsWith(ASSETS + '/') && OWN_NAME.test(String(rel).slice(ASSETS.length + 1)));
const hashOf = (text) => createHash('sha1').update(text).digest('hex').slice(0, 10);
const DATA_FILE = /\.data\.[0-9a-f]{10}\.js$/;
// A component's part, or a later file, beside the data in the assets folder, named in the data by its address: both are
// loaded by the page when it needs them, and go wherever the data goes.
const PART_FILE = /\.(?:part|later)\.[0-9a-f]{10}\.js$/;
export const isPartFile = (rel) => PART_FILE.test(String(rel));
const PART_REF = /"((?:assets\/)?[\w+-]+\.(?:part|later)\.[0-9a-f]{10}\.js)"/g;
export const partsOf = (text) => [...String(text ?? '').matchAll(PART_REF)].map((m) => m[1]);

// A picture in the data as JSON writes it (base64 holds no quote or escape); one shorter than this stays there.
const PICTURE_IN_DATA = /(\\?")data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})\1/g;   // a drawing's own too, its quotes escaped
const PICTURE_MIN = 2048;
const PICTURE_REF = /(\\?")(assets\/img\/[0-9a-f]{10}\.(png|jpg|webp|gif))\1/g;
const EXT = { png: 'png', jpeg: 'jpg', webp: 'webp', gif: 'gif' };
const MIME = { png: 'png', jpg: 'jpeg', webp: 'webp', gif: 'gif' };
// The data with each picture put in a file (put(rel, bytes)) and named by its address; the pictures a data text names.
function picturesOut(json, put) {
  return json.replace(PICTURE_IN_DATA, (all, q, kind, b64) => {
    if (b64.length < PICTURE_MIN) return all;
    const bytes = Buffer.from(b64, 'base64'), rel = `${PICTURES}/${hashOf(bytes)}.${EXT[kind]}`;
    put(rel, bytes);
    return q + rel + q;
  });
}
export const picturesOf = (text) => [...String(text ?? '').matchAll(PICTURE_REF)].map((m) => m[2]);
// The data with each picture it names written back in (readBytes(rel) → its bytes); one that cannot be read stays an address.
function picturesIn(json, readBytes) {
  return json.replace(PICTURE_REF, (all, q, rel, ext) => { const b = readBytes(rel); return b ? `${q}data:image/${MIME[ext]};base64,${Buffer.from(b).toString('base64')}${q}` : all; });
}

// A JSON text as JavaScript that makes it: the object itself (JSON is JavaScript), measured faster to load and lighter
// than a string parsed after. A < the inline tag had to escape is itself again. A key __proto__ would set the object's
// prototype there, not a key: such data stays text, parsed as JSON.
const unescapeLt = (json) => String(json).replace(/(\\+)u003c/g, (m, bs) => (bs.length % 2 ? bs.slice(1) + '<' : m));
const hasProto = (text) => /"__proto__"\s*:/.test(text);
const asText = (text) => 'String.raw`' + text.replace(/`/g, '\\u0060').replace(/\$\{/g, '\\u0024{') + '`';
const fromText = (lit) => lit.slice('String.raw`'.length, -1);
// A library drawn in every variant repeats itself: the same style rules in each component's sheet, the same markup in
// each case. In a large page's data, each piece its long texts repeat is written once, in a list beside the data, and a
// text is the pieces it is made of ({ "$said": [3, "its own words", 4] }), put together as the data is made. A shorter
// text said whole more than once (the same advice on each component) is one piece the same way. What the
// page reads is the same data. A small page, or one that repeats little, is written as it is.
const SAID = '$said', LONG_TEXT = 600, SAME_TEXT = 40, WORTH = 1 << 20;
const PIECES = /(?<=\})|(?=<)/;
function saidOnce(text) {
  if (text.length < 4 * WORTH || text.includes(`"${SAID}"`)) return null;
  const data = JSON.parse(text), times = new Map();
  const texts = (v, f) => { if (typeof v === 'string') return v.length >= SAME_TEXT ? f(v) : v; if (Array.isArray(v)) return v.map((x) => texts(x, f)); if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = texts(v[k], f); return o; } return v; };
  // Whole ones first: one said twice is a piece itself, never cut into others.
  const whole = new Map(); texts(data, (s) => { whole.set(s, (whole.get(s) ?? 0) + 1); return s; });
  const piecesOf = (s) => (whole.get(s) > 1 ? [s] : s.length >= LONG_TEXT ? s.split(PIECES) : null);
  texts(data, (s) => { for (const p of piecesOf(s) ?? []) if (p.length > 12) times.set(p, (times.get(p) ?? 0) + 1); return s; });
  const at = new Map(), list = [];
  const slim = texts(data, (s) => {
    const parts = [], pieces = piecesOf(s); if (!pieces) return s;
    for (const p of pieces) {
      if (times.get(p) > 1) { if (!at.has(p)) { at.set(p, list.length); list.push(p); } parts.push(at.get(p)); }
      else if (typeof parts.at(-1) === 'string') parts[parts.length - 1] += p;
      else parts.push(p);
    }
    return parts.length === 1 && typeof parts[0] === 'string' ? s : { [SAID]: parts };
  });
  const body = unescapeLt(JSON.stringify(slim)), said = unescapeLt(JSON.stringify(list));
  if (text.length - body.length - said.length < WORTH) return null;
  return `self.CC_DATA_OF=(function(){return (${putBack})(${body},${said});});self.CC_DATA=self.CC_DATA_OF();\n`;
}
// Runs in the page too, from its own text: nothing outside it is read.
function putBack(v, list) {
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = putBack(v[i], list); return v; }
  const said = v.$said;
  if (said) { let s = ''; for (let i = 0; i < said.length; i++) s += typeof said[i] === 'number' ? list[said[i]] : said[i]; return s; }
  for (const k in v) v[k] = putBack(v[k], list);
  return v;
}
const SAID_ONCE = /^self\.CC_DATA_OF=\(function\(\)\{return \(function putBack[\s\S]*?\n\}\)\((\{[\s\S]*\}),(\["[\s\S]*"\])\);\}\);self\.CC_DATA=self\.CC_DATA_OF\(\);\s*$/;
// The data as a script: a function that makes it (CC_DATA_OF), called once for the page (CC_DATA). The component panel
// calls its text again for a copy of its own, as it was before the page's code changed anything (BOOT). Data with a key
// __proto__ stays text (CC_DATA_JSON), parsed by the page.
export function dataScript(json) {
  const text = unescapeLt(json);
  if (!hasProto(text)) { const said = saidOnce(text); if (said) return said; }
  if (!hasProto(text)) return `self.CC_DATA_OF=(function(){return ${text};});self.CC_DATA=self.CC_DATA_OF();\n`;
  return 'self.CC_DATA_JSON=' + asText(text) + ';\n';
}
// The JSON text a data script holds (an earlier build's too: self.CC_DATA=<data>;, and SG_ for one built before the rename).
export function dataOfScript(js) {
  const t = String(js);
  const once = SAID_ONCE.exec(t);
  if (once) { try { return JSON.stringify(putBack(JSON.parse(once[1]), JSON.parse(once[2]))); } catch { return null; } }
  const m = /^self\.(?:CC|SG)_DATA_OF=\(function\(\)\{return ([\s\S]*);\}\);self\.(?:CC|SG)_DATA=self\.(?:CC|SG)_DATA_OF\(\);\s*$/.exec(t) ?? /^self\.(?:CC|SG)_DATA=([\s\S]*);\s*$/.exec(t) ?? /^self\.(?:CC|SG)_DATA_JSON=String\.raw`([\s\S]*)`;\s*$/.exec(t);
  return m ? m[1] : null;
}
// A component's part as a script: a function that makes it, kept by the component's name (CC_PARTS) until the page
// takes it. part: { keys: every key of the component in its order, fields: what of it the part holds }.
export function partScript(name, json) {
  const text = unescapeLt(json);
  return `(self.CC_PARTS=self.CC_PARTS||{})[${JSON.stringify(name)}]=(function(){return ${hasProto(text) ? `JSON.parse(${asText(text)})` : text};});\n`;
}
// The component's name and the part's JSON text a part script holds.
export function partOfScript(js) {
  const m = /^\(self\.CC_PARTS=self\.CC_PARTS\|\|\{\}\)\[("(?:[^"\\]|\\.)*")\]=\(function\(\)\{return ([\s\S]*);\}\);\s*$/.exec(String(js ?? ''));
  if (!m) return null;
  let name; try { name = JSON.parse(m[1]); } catch { return null; }
  const body = m[2], raw = /^JSON\.parse\((String\.raw`[\s\S]*`)\)$/.exec(body);
  return { name, json: raw ? fromText(raw[1]) : body };
}

// What the first screen never shows, each taken into a later file of its own: out(data) takes it (the data keeps each
// value's place, empty) → what it took, or null for nothing; in(data, it) writes it back where it was.
const LATERS = {
  // Each product's own built page, to try it: loaded when someone opens one.
  productPages: {
    out: (d) => { const ps = Array.isArray(d.productList) ? d.productList.filter((x) => x && typeof x.page === 'string' && x.page && typeof x.key === 'string') : []; if (!ps.length) return null; const o = {}; for (const x of ps) { o[x.key] = x.page; x.page = ''; } return o; },
    in: (d, m) => { for (const x of d.productList ?? []) if (x && x.page === '' && Object.hasOwn(m, x.key)) x.page = m[x.key]; },
  },
  // The brands' embedded fonts: every family's files, written in as data.
  fonts: {
    out: (d) => { const f = d.brands?.faces; if (typeof f !== 'string' || !f) return null; d.brands.faces = ''; return f; },
    in: (d, f) => { if (d.brands) d.brands.faces = f; },
  },
  // The system's pictograms, each one's drawing: loaded when the Iconography page shows them.
  pictograms: {
    out: (d) => { const ps = Array.isArray(d.pictograms) ? d.pictograms : []; if (!ps.some((x) => x?.svg)) return null; const o = ps.map((x) => x?.svg ?? ''); d.pictograms = ps.map((x) => ({ ...x, svg: '' })); return o; },
    in: (d, m) => { (d.pictograms ?? []).forEach((x, i) => { if (x && m[i]) x.svg = m[i]; }); },
  },
  // What makes a chosen theme's token files (token-maker.mjs): loaded when one is exported.
  tokenMaker: {
    out: (d) => { const c = d.tokenMaker?.code; if (typeof c !== 'string' || !c) return null; d.tokenMaker.code = ''; return c; },
    in: (d, c) => { if (d.tokenMaker) d.tokenMaker.code = c; },
  },
  // The Showroom screens' drawings, by screen. A key two screens share stays whole.
  showroom: {
    out: (d) => {
      const ss = Array.isArray(d.showroom) ? d.showroom.filter((x) => x && typeof x.markup === 'string' && x.markup && typeof x.key === 'string') : [];
      const keys = ss.map((x) => x.key), one = ss.filter((x) => keys.indexOf(x.key) === keys.lastIndexOf(x.key));
      if (!one.length) return null;
      const out = {}; for (const x of one) { out[x.key] = x.markup; x.markup = ''; }
      return out;
    },
    in: (d, m) => { for (const x of d.showroom ?? []) if (x && x.markup === '' && Object.hasOwn(m, x.key)) x.markup = m[x.key]; },
  },
  // Each intent layer page's text as the agents read it (reads) and what else is written of its component (others),
  // and the same of each component with no page (noPageOthers). The data keeps each section's lines as empty ones and
  // each other source's name, which is all its row reads (what it says comes from where).
  intentLayer: {
    out: (d) => {
      const il = d.intentLayer; if (!il || !Array.isArray(il.pages)) return null;
      const slimOthers = (os) => os.map((o) => (o && typeof o === 'object' ? { ...o, lines: [] } : o));
      const slimReads = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Array.isArray(v) ? v.map(() => '') : v]));
      const pages = il.pages.map((p) => {
        if (!p || typeof p !== 'object') return null;
        const took = {};
        if (p.reads && typeof p.reads === 'object' && !Array.isArray(p.reads)) { took.reads = p.reads; p.reads = slimReads(p.reads); }
        if (Array.isArray(p.others)) { took.others = p.others; p.others = slimOthers(p.others); }
        return Object.keys(took).length ? took : null;
      });
      let noPageOthers = null;
      if (il.noPageOthers && typeof il.noPageOthers === 'object') { noPageOthers = il.noPageOthers; il.noPageOthers = Object.fromEntries(Object.entries(noPageOthers).map(([k, v]) => [k, Array.isArray(v) ? slimOthers(v) : v])); }
      return pages.some(Boolean) || noPageOthers ? { pages, noPageOthers } : null;
    },
    in: (d, t) => {
      const il = d.intentLayer; if (!il) return;
      (t.pages ?? []).forEach((x, i) => { const p = il.pages?.[i]; if (x && p) Object.assign(p, x); });
      if (t.noPageOthers) il.noPageOthers = t.noPageOthers;
    },
  },
};
// A later file as a script: a function that makes what it holds, kept by its name (CC_LATER) until the page takes it.
export function laterScript(key, json) {
  const text = unescapeLt(json);
  return `(self.CC_LATER=self.CC_LATER||{})[${JSON.stringify(key)}]=(function(){return ${hasProto(text) ? `JSON.parse(${asText(text)})` : text};});\n`;
}
export function laterOfScript(js) {
  const m = /^\(self\.CC_LATER=self\.CC_LATER\|\|\{\}\)\[("(?:[^"\\]|\\.)*")\]=\(function\(\)\{return ([\s\S]*);\}\);\s*$/.exec(String(js ?? ''));
  if (!m) return null;
  let key; try { key = JSON.parse(m[1]); } catch { return null; }
  const body = m[2], raw = /^JSON\.parse\((String\.raw`[\s\S]*`)\)$/.exec(body);
  return { key, json: raw ? fromText(raw[1]) : body };
}
// The data with each later file taken out (put(key, json) → its address), named in the data (ccLater: { key: address }).
function latersOut(json, put) {
  let data;
  try { data = JSON.parse(json); } catch { return json; }
  if (!data || typeof data !== 'object') return json;
  const files = {};
  for (const [k, l] of Object.entries(LATERS)) { const took = l.out(data); if (took != null) files[k] = put(k, JSON.stringify(took)); }
  if (!Object.keys(files).length) return json;
  data.ccLater = files;
  return JSON.stringify(data);
}
// The data with each later file it names written back in (read(address) → the script, or null). One that cannot be read
// stays out, still named in ccLater.
function latersIn(json, read) {
  if (!/"ccLater"\s*:/.test(json)) return json;
  let data;
  try { data = JSON.parse(json); } catch { return json; }
  const files = data?.ccLater;
  if (!files || typeof files !== 'object') return json;
  for (const [k, f] of Object.entries(files)) {
    const l = laterOfScript(read(f));
    let took; try { took = l && l.key === k ? JSON.parse(l.json) : null; } catch { took = null; }
    if (took == null || !LATERS[k]) continue;
    LATERS[k].in(data, took); delete files[k];
  }
  if (!Object.keys(files).length) delete data.ccLater;
  return JSON.stringify(data);
}

// What of a component only its own page reads, taken into its part; each says what the data keeps of it for the first
// screen (Status, the overview, the menu, the search), or undefined for nothing. A value it keeps whole is not taken.
// Each kept bit is read where the page reads the whole value today, so the first screen shows exactly what it showed.
const LATER = {
  // Its file in the code: the page reads its text on its own page (Download file); the first screen only its template's
  // root element (the role it gives a component with none stated), so only that start of it stays.
  source: (v) => (v && typeof v === 'object' && typeof v.text === 'string' ? { ...v, text: (/<template>\s*<[a-zA-Z-]+/.exec(v.text) ?? [''])[0] } : v),
  // Its changes: the overview and the logo read the release and the date of each, History which components a commit
  // changed (by its sha; its rows come from the release log). With no release log History lists these rows themselves,
  // so they stay whole.
  changelog: (v, data) => (Array.isArray(v) && (data.releaseLog ?? []).length
    ? v.map((r) => (r && typeof r === 'object' ? pick(r, r.sha ? ['sha', 'date', 'release'] : ['sha', 'subject', 'date', 'release']) : r)) : v),
  codeConnect: () => undefined,
  codeLists: () => undefined,
  figmaShots: () => undefined,
};
const pick = (o, keys) => Object.fromEntries(Object.keys(o).filter((k) => keys.includes(k)).map((k) => [k, o[k]]));
// The data with each component's part taken out (put(name, partJson) → its address), and the parts' addresses in the
// data (ccParts: { name: address }). A component whose name another shares stays whole: its part could not be told apart.
function partsOut(json, put) {
  let data;
  try { data = JSON.parse(json); } catch { return json; }
  if (!data || !Array.isArray(data.components)) return json;
  const names = {};
  for (const c of data.components) if (c && typeof c.name === 'string') names[c.name] = (names[c.name] ?? 0) + 1;
  const parts = {};
  data.components = data.components.map((c) => {
    if (!c || typeof c !== 'object' || typeof c.name !== 'string' || names[c.name] > 1) return c;
    const fields = {}, slim = {};
    for (const k of Object.keys(c)) {
      const keep = Object.hasOwn(LATER, k) ? LATER[k](c[k], data) : c[k];
      if (keep === c[k]) slim[k] = c[k]; else { fields[k] = c[k]; if (keep !== undefined) slim[k] = keep; }
    }
    if (!Object.keys(fields).length) return c;
    parts[c.name] = put(c.name, JSON.stringify({ keys: Object.keys(c), fields }));
    return slim;
  });
  if (!Object.keys(parts).length) return json;
  data.ccParts = parts;
  return JSON.stringify(data);
}
// The data with each part it names written back in (read(address) → the part script, or null), every component's keys
// in their first order. One that cannot be read stays as the data has it, still named in ccParts.
function partsIn(json, read) {
  if (!/"ccParts"\s*:/.test(json)) return json;
  let data;
  try { data = JSON.parse(json); } catch { return json; }
  const parts = data?.ccParts;
  if (!parts || typeof parts !== 'object' || !Array.isArray(data.components)) return json;
  data.components = data.components.map((c) => {
    const f = c && parts[c.name];
    const p = f ? partOfScript(read(f)) : null;
    let part = null; try { part = p && p.name === c.name ? JSON.parse(p.json) : null; } catch { part = null; }
    if (!part || !Array.isArray(part.keys) || !part.fields) return c;
    delete parts[c.name];
    const whole = Object.fromEntries(part.keys.map((k) => [k, Object.hasOwn(part.fields, k) ? part.fields[k] : c[k]]));
    for (const k of Object.keys(c)) if (!Object.hasOwn(whole, k)) whole[k] = c[k];
    return whole;
  });
  if (!Object.keys(parts).length) delete data.ccParts;
  return JSON.stringify(data);
}

// How the page loads its data and parts (the data file's address in data-src): written in while the page is read, so its
// code finds them there (document.write, the one way a classic script can load another before the next one runs, from
// disk too). The component panel (?embed) is this page in a frame, from the same address: when the page around it holds
// the same data file, it makes its own copy from that page's (its function's text, run here, so the copy is this
// frame's and as it was before that page's code changed it) instead of downloading it again; a parent of another
// origin, or with other data, and it loads it as any page does.
const BOOT_DATA = "(function(f){self.CC_DATA_FILE=f;var up=null;try{up=window.parent!==window&&window.parent.CC_DATA_FILE===f?window.parent:null;}catch(e){up=null;}"
  + "try{if(up&&up.CC_DATA_OF){self.CC_DATA=(0,eval)('('+up.CC_DATA_OF+')()');return;}if(up&&typeof up.CC_DATA_JSON==='string'){self.CC_DATA_JSON=up.CC_DATA_JSON;return;}}catch(e){/* loaded as usual */}"
  + "document.write('<script src='+JSON.stringify(f)+'><\\/script>');})(document.currentScript.getAttribute('data-src'));";
// Then the parts the address opens on, before the page's code runs: the component it names (#c-chip), or every one with
// ?all (?all&only=a,b: those), as the engine's checks open it, so those draw as before. CC_PART_TAKE(name): the part the
// page around the panel already holds, copied the same way. The page's code loads any other part when it opens.
const BOOT_PARTS = "(function(){var D=self.CC_DATA;if(!D&&typeof self.CC_DATA_JSON==='string'){try{D=self.CC_DATA=JSON.parse(self.CC_DATA_JSON);}catch(e){return;}}"
  + "var P=(D&&D.ccParts)||{};if(!D||(!D.ccParts&&!D.ccLater))return;var parts=self.CC_PARTS=self.CC_PARTS||{},files=self.CC_PART_FILES=self.CC_PART_FILES||{},up=null;"
  + "try{up=window.parent!==window&&window.parent.CC_DATA_FILE===self.CC_DATA_FILE&&window.parent.CC_PARTS?window.parent:null;}catch(e){up=null;}"
  + "self.CC_PART_TAKE=function(n){try{if(up&&up.CC_PARTS[n]&&(up.CC_PART_FILES||{})[n]===P[n]){parts[n]=(0,eval)('('+up.CC_PARTS[n]+')');files[n]=P[n];return true;}}catch(e){/* loaded as usual */}return false;};"
  + "var all=/[?&]all\\b/.test(location.search),only=/[?&]only=([^&]*)/.exec(location.search),id=(/^#([^\\/?]*)/.exec(location.hash)||[])[1]||'',tags='';"
  + "only=only?decodeURIComponent(only[1]).split(','):null;"
  + "Object.keys(P).forEach(function(n){if(!(all?!only||only.indexOf(n)>=0:'c-'+n.replace(/[^\\w-]+/g,'-')===id)||parts[n]||self.CC_PART_TAKE(n))return;files[n]=P[n];tags+='<script src='+JSON.stringify(P[n])+'><\\/script>';});"
  + "var L=D.ccLater||{},h=location.hash,b=/[?&]brand=([^&]*)/.exec(location.search),kept=null;try{kept=localStorage.getItem('cc-brand')||localStorage.getItem('sg-brand');}catch(e){kept=null;}"
  + "var at={tokenMaker:all,fonts:all||/^#(showroom|prototypes)/.test(h)||(b?b[1]!=='default':!!kept),showroom:all||/^#(showroom|prototypes)/.test(h),intentLayer:all||/^#documentation/.test(h),productPages:all||/[?&]product=/.test(location.search),pictograms:all||/^#iconography/.test(h)},lf=self.CC_LATER_FILES=self.CC_LATER_FILES||{};"
  + "Object.keys(L).forEach(function(k){if(!at[k]||(self.CC_LATER||{})[k])return;lf[k]=L[k];tags+='<script src='+JSON.stringify(L[k])+'><\\/script>';});"
  + "if(tags)document.write(tags);})();";
const bootTags = (file) => `<script id="cc-data" data-src="${file}">${BOOT_DATA}</script><script data-cc-parts>${BOOT_PARTS}</script>`;
const BOOT_DATA_TAG = /<script id="(?:cc|sg)-data" data-src="((?:assets\/)?[^"/]+\.data\.[0-9a-f]{10}\.js)">[\s\S]*?<\/script>/;
const BOOT_PARTS_TAG = /<script data-(?:cc|sg)-parts>[\s\S]*?<\/script>/;

// The page as it links its files. base: the page's own name (index), which names its data file.
// A page with no mark (a project's own template) stays as it is.
export function splitPage(html, base = 'index') {
  const files = new Map();
  if (!/<!--cc-file:[\w-]+-->/.test(html)) return { html, files };
  const put = (name, ext, text) => { const f = `${ASSETS}/${name}.${hashOf(text)}.${ext}`; files.set(f, text); return f; };
  let out = html.replace(FILE_MARK, (all, name, tag, body) => (tag === 'style' ? `<link rel="stylesheet" href="${put(name, 'css', body)}">` : `<script src="${put(name, 'js', body)}"></script>`));
  // The name it has once installed as an app: a manifest beside it, opening this page (control-center-gen.mjs writes it in).
  const name = String(base).replace(/[^\w+-]+/g, '-');
  // Its icon goes into a picture file beside the others (assets/img/<hash>.png or .svg), named from the manifest, which
  // sits in the assets folder too.
  const iconOut = (i) => { const p = /^data:image\/(png|svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/.exec(i?.src ?? ''); if (!p) return i; const bytes = Buffer.from(p[2], 'base64'), rel = `${PICTURES}/${hashOf(bytes)}.${p[1] === 'png' ? 'png' : 'svg'}`; files.set(rel, bytes); return { ...i, src: rel.slice(ASSETS.length + 1) }; };
  out = out.replace(APP_MARK, (all, json) => { try { const j = JSON.parse(json), m = { ...j, ...(j.icons ? { icons: j.icons.map(iconOut) } : {}), start_url: base === 'index' ? '../' : `../${base}.html`, scope: '../' }; return `<link rel="manifest" href="${put(`${name}.app`, 'webmanifest', JSON.stringify(m, null, 2) + '\n')}">`; } catch { return ''; } });
  out = out.replace(FONT_STYLE, (all, from, body) => `<link rel="stylesheet" href="${put('fonts', 'css', body)}" data-font-from="${from}">`);
  out = out.replace(DATA_TAG, (all, json) => {
    const index = latersOut(partsOut(picturesOut(json, (rel, bytes) => files.set(rel, bytes)), (comp, part) => put(`${name}.part`, 'js', partScript(comp, part))), (key, t) => put(`${name}-${key}.later`, 'js', laterScript(key, t)));
    return bootTags(put(`${name}.data`, 'js', dataScript(index)));
  });
  return { html: out, files };
}

// The local files a page links (src= and href= that are a file beside it).
export const linksOf = (html) => [...String(html).matchAll(/\b(?:src|href)="([^"#?:]+)"/g)].map((m) => m[1]).filter((f) => !f.startsWith('/') && !f.includes('..'));
// The files a page uses beside it: what it links, and the parts and pictures named in the data file it links (a part's
// pictures too). read(rel) → that file's text, or null when it cannot be read: then what it names is not known, and
// unknown says so.
export function pageLinks(html, read) {
  const out = linksOf(html);
  let unknown = false;
  for (const l of out.filter((f) => DATA_FILE.test(f))) {
    const t = read(l);
    if (t == null) { unknown = true; continue; }
    const parts = partsOf(t);
    out.push(...picturesOf(t), ...parts);
    for (const p of parts) { const pt = read(p); if (pt == null) unknown = true; else out.push(...picturesOf(pt)); }
  }
  // The icon its manifest names, an address beside the manifest in the assets folder.
  for (const l of out.filter((f) => /\.webmanifest$/.test(f))) {
    const t = read(l);
    if (t == null) { unknown = true; continue; }
    try { for (const i of JSON.parse(t).icons ?? []) { const rel = `${dirname(l)}/${i.src}`; if (OWN_PICTURE.test(rel)) out.push(rel); } } catch { /* not a manifest it wrote */ }
  }
  return Object.assign(out, { unknown });
}

// Writes the page and the files it links; then removes the files this module wrote that no page beside it links
// any more, so the folder holds what its pages use. The page's build before this one keeps its files one build longer:
// a tab opened on it still finds a component's part when that component opens, and only the build before that goes.
// split: false writes the page whole.
export function writeControlCenter(outPath, html, { split = true } = {}) {
  const dir = dirname(outPath);
  mkdirSync(dir, { recursive: true });
  const page = split ? splitPage(html, basename(outPath).replace(/\.html?$/i, '')) : { html, files: new Map() };
  let bytes = Buffer.byteLength(page.html);
  for (const [name, text] of page.files) {
    bytes += Buffer.byteLength(text);
    const p = join(dir, name);
    if (!existsSync(p)) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); }   // named by what it holds: one already there is the same
  }
  const read = (rel) => { try { return readFileSync(join(dir, rel), 'utf8'); } catch { return null; } };
  const before = read(basename(outPath));
  writeFileSync(outPath, page.html);
  const used = new Set();
  let unknown = false;
  if (before != null) { const l = pageLinks(before, read); l.forEach((x) => used.add(x)); unknown ||= l.unknown; }
  for (const f of readdirSync(dir)) if (/\.html?$/i.test(f)) { const h = read(f); if (h == null) continue; const l = pageLinks(h, read); l.forEach((x) => used.add(x)); unknown ||= l.unknown; }
  const list = (d) => { try { return readdirSync(join(dir, d)).map((f) => `${d}/${f}`); } catch { return []; } };
  // A part or a picture is removed only when every page's data could be read: one that could not may still name it.
  const mine = [...readdirSync(dir), ...list(ASSETS).filter((f) => !(unknown && isPartFile(f))), ...(unknown ? [] : list(PICTURES))];
  for (const f of mine) if (isOwnFile(f) && !used.has(f)) { try { unlinkSync(join(dir, f)); } catch { /* gone already */ } }
  return { files: [...page.files.keys()], bytes };
}

// The page's twin in text beside it: the index and one file per component, from the page's own data
// (control-center-machine.mjs). An agent handed the page's address can read nothing of a page whose content lives in a
// JavaScript file; these are the same facts as plain text, at addresses it can guess.
//
// One twin to a folder, the page's own: a project builds one control center page (its ds-config.json names it), and the
// twin is published with it as index.html is (copyPage). A component the system no longer holds leaves with its file.
export function writeMachine(outPath, html, { allow = null } = {}) {
  const dir = dirname(outPath);
  let data;
  try { const m = DATA_TAG.exec(String(html)); data = m ? JSON.parse(m[1]) : null; } catch { data = null; }
  // Read by agents, so without the passages written to steer one (planted-text.mjs). allow: what the team kept.
  const files = data ? machineFiles(handedOn(data, { allow })) : new Map();
  if (!files.size) return { files: [] };
  for (const [rel, text] of files) { const p = join(dir, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); }
  const was = (() => { try { return readdirSync(join(dir, MACHINE_DIR)).map((f) => `${MACHINE_DIR}/${f}`); } catch { return []; } })();
  for (const f of [MACHINE_INDEX, MACHINE_TOKENS, ...was]) if (isMachineFile(f) && !files.has(f)) { try { unlinkSync(join(dir, f)); } catch { /* gone already */ } }
  return { files: [...files.keys()] };
}

// The page with every file it links written back in: one text, as the page was before the split, for whatever reads
// the page's styles, code or data from its text (the control center check, the accessibility bake, the tests).
// readFile: how a file is read (a test's own); readBytes: how a picture is. marks: each file keeps the mark it was split
// by, for a page about to be written again (splitPage), which without them went out as one file of many megabytes.
export function inlinePage(html, dir, readFile = (p) => readFileSync(p, 'utf8'), readBytes = (p) => readFileSync(p), { marks = false } = {}) {
  const mark = (f) => (marks ? `<!--cc-file:${/([\w-]+)\.[0-9a-f]{10}\.\w+$/.exec(f)[1]}-->` : '');
  const read = (rel) => { try { return readFile(join(dir, rel)); } catch { return null; } };
  const bytes = (rel) => { try { return readBytes(join(dir, rel)); } catch { return null; } };
  const dataTag = (all, f) => { const j = dataOfScript(read(f) ?? ''); return j == null ? all : `<script type="application/json" id="cc-data">${picturesIn(latersIn(partsIn(j, read), read), bytes).replace(/</g, '\\u003c')}</script>`; };
  let out = String(html);
  // The page's own loader (BOOT), or an earlier build's plain tag; its parts' loader goes with it.
  if (BOOT_DATA_TAG.test(out)) { const was = out; out = out.replace(BOOT_DATA_TAG, dataTag); if (out !== was && !BOOT_DATA_TAG.test(out)) out = out.replace(BOOT_PARTS_TAG, ''); }
  return out
    .replace(/<script src="((?:assets\/)?[^"/]+\.data\.[0-9a-f]{10}\.js)" id="(?:cc|sg)-data"><\/script>/, dataTag)
    .replace(/<link rel="stylesheet" href="((?:assets\/)?(?:control-center|styleguide|fonts)\.[0-9a-f]{10}\.css)"( data-font-from="[^"]*")?>/g, (all, f, from) => { const t = read(f); return t == null ? all : `${from ? '' : mark(f)}<style${from ?? ''}>${t}</style>`; })
    .replace(/<script src="((?:assets\/)?(?:control-center|styleguide)\.[0-9a-f]{10}\.js)"><\/script>/g, (all, f) => { const t = read(f); return t == null ? all : `${mark(f)}<script>${t}</script>`; });
}
export function readPage(file, { marks = false } = {}) { return inlinePage(readFileSync(file, 'utf8'), dirname(file), undefined, undefined, { marks }); }
export function pageData(file) {
  const m = DATA_TAG.exec(readPage(file));
  return m ? JSON.parse(m[1]) : null;
}
// The data of a page's text (readPage), and the same page with other data: what a refresh of one part of the page writes.
export function dataIn(html) { const m = DATA_TAG.exec(String(html)); return m ? JSON.parse(m[1]) : null; }
export function withData(html, data) { return String(html).replace(DATA_TAG, () => `<script type="application/json" id="cc-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`); }
// The page, as index.html, and the files it links, copied into a folder (a Pages job's public/): never the rest of
// the page's folder.
// The team's Storybook built to files, beside the page that draws its stories in the Playground (control-center-gen.mjs):
// one origin for both, so the page can set a story's args and read what it drew.
export const STORYBOOK_DIR = 'storybook';

// How many times each check found something (check-fires.mjs), as the project's output folder keeps it: published
// beside the page (data/check-fires.json), for every team, so a job that starts from a fresh checkout can fetch the
// last counts back before it builds, and the page it publishes first carries them too. Only the engine's own names
// for its checks and the counts, the same list the page's data already holds.
export const PAGE_DATA = 'data';
export const COUNTS = 'check-fires.json';

export function copyPage(page, toDir, { root = process.cwd() } = {}) {
  const dir = dirname(page), html = readFileSync(page, 'utf8');
  mkdirSync(toDir, { recursive: true });
  const counts = join(root, OUT_DIR, COUNTS), kept = [];
  if (existsSync(counts)) { mkdirSync(join(toDir, PAGE_DATA), { recursive: true }); copyFileSync(counts, join(toDir, PAGE_DATA, COUNTS)); kept.push(`${PAGE_DATA}/${COUNTS}`); }
  const files = [...new Set(pageLinks(html, (rel) => { try { return readFileSync(join(dir, rel), 'utf8'); } catch { return null; } }))].filter((f) => isOwnFile(f) && existsSync(join(dir, f)));
  // The twin in text goes with the page: a job that publishes the page publishes what machines read of it too.
  const twin = [MACHINE_INDEX, MACHINE_TOKENS, ...(() => { try { return readdirSync(join(dir, MACHINE_DIR)).map((f) => `${MACHINE_DIR}/${f}`); } catch { return []; } })()]
    .filter((f) => isMachineFile(f) && existsSync(join(dir, f)));
  for (const f of [...files, ...twin]) { mkdirSync(dirname(join(toDir, f)), { recursive: true }); copyFileSync(join(dir, f), join(toDir, f)); }
  // Its Storybook, when its Playground draws the stories: published with it, or every live story would be a blank frame.
  // The build puts it there only when the page draws its stories, and takes it out when it no longer does.
  const stories = existsSync(join(dir, STORYBOOK_DIR, 'iframe.html'));
  if (stories) { rmSync(join(toDir, STORYBOOK_DIR), { recursive: true, force: true }); cpSync(join(dir, STORYBOOK_DIR), join(toDir, STORYBOOK_DIR), { recursive: true }); }
  writeFileSync(join(toDir, 'index.html'), html);
  return ['index.html', ...files, ...twin, ...(stories ? [`${STORYBOOK_DIR}/`] : []), ...kept];
}

//   node control-center-files.mjs <page.html> <folder>   copyPage, for the publishing job (as lib/control-center-files.mjs, or the
//   engine's control-center-files.mjs that the teams' publishing jobs run)
const SELF = fileURLToPath(import.meta.url);
if (process.argv[1] && [SELF, join(dirname(dirname(SELF)), 'control-center-files.mjs'), join(dirname(dirname(SELF)), 'styleguide-files.mjs')].includes(resolve(process.argv[1]))) {
  const [page, to] = process.argv.slice(2);
  if (!page || !to) { console.error('usage: node control-center-files.mjs <page.html> <folder>'); process.exit(1); }
  console.log(`Copied ${copyPage(resolve(page), resolve(to)).join(', ')} into ${to}`);
}
