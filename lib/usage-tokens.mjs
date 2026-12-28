// usage-tokens.mjs - which of the system's tokens a product known by its repository types itself, today and before.
//
// A product whose page is one file of the project has its tokens read from that page (usage-history.mjs tokensIn). One
// known by its repository is a folder of styles and code, so each of its files is read here: a custom property used with
// var(--name), and the same token by its Sass name ($name, layout.$name). A Sass name counts only where the file takes it
// from the system: its @use or @import names one of the system's packages, and the package declares that name. A variable
// the product declares itself, or gets through a file of its own, is its own however alike it is called.
//
// The values a product types by hand where a token holds the same are counted by usage-makes.mjs.
//
//   tokenReader(ROOT, { css }) → { names, sign, read(text, file) }, or null for a system with no tokens in its code
//        css: the text of the system's own theme · read → { used: { token: times }, at: { token: line }, changed:
//        { token: [{ line, from, to }] } }: the tokens it types, the line of each one's first use, and the ones of the
//        system it gives another value
//   tokensToday(dir, reader) → { tokens, tokenWhere, tokensChanged }, as usageNow.products has them, each place with its file
//   tokensByDay(products, reader, { ends, keep }) → { <key>: [{ used: { token: times }, changed: [token] } | null, ...] }
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestFile, isTestFolder } from './test-files.mjs';
import { tokenValues, tokensChangedIn } from './usage-details.mjs';
import { commitsAt, readBlobs, treeOf } from './usage-days.mjs';
import { leftOutOfGit } from './made-pages.mjs';

const STYLE = /\.(css|scss|sass|less|pcss|styl)$/i, CODE = /\.(jsx|tsx|vue|svelte|html?|[mc]?[jt]s)$/i;
// Folders of what a product installs, builds or copies in from somebody else, or keeps as it was at a version (2026.11.02).
export const SKIP = /^(node_modules|bower_components|dist|build|coverage|out|vendors?|vendored|third[-_]?party|v?\d+(\.\d+){2,})$/i;
const sha = (t) => createHash('sha1').update(t).digest('hex');
export const WRITTEN = 500_000;   // longer than this, a file was built and kept in the repository: nobody types in it
const slashed = (p) => p.split(sep).join('/');
// A file a product writes: never one it installs, builds, minifies or tests with.
export const writes = (rel) => { const at = rel.split('/'), name = at.pop(); return (STYLE.test(name) || CODE.test(name)) && !/\.min\.|\.d\.[mc]?ts$/i.test(name) && !isTestFile(rel) && !at.some((d) => d.startsWith('.') || SKIP.test(d) || isTestFolder(d)); };
// Comments out, each line kept where it is. `//` is a comment in Sass, and half an address in CSS.
export const bare = (t, sass) => { const blank = (c) => c.replace(/[^\n]/g, ' '); const s = t.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, blank); return sass ? s.replace(/(^|[^:"'(])\/\/[^\n]*/g, (m, a) => a + blank(m.slice(a.length))) : s; };

// The packages whose Sass is the system's: its own, and those of its scope it installs (@acme/ds → @acme/layout).
function sassOf(root) {
  let name; try { name = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name; } catch { return { packages: [], names: new Set() }; }
  const scope = /^(@[^/]+)\//.exec(name ?? '')?.[1], names = new Set(), packages = name ? [name] : [];
  const walk = (dir, deep = 0) => {
    let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (e.name.startsWith('.') || /^(node_modules|es|lib|umd)$/.test(e.name) || isTestFolder(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (deep < 8) walk(p, deep + 1); }
      // Only what stands at the start of a line is declared for others: one inside a rule or a mixin is its own.
      // A word, a switch or a list sets how the system is built, and is no token ($prefix: 'acme').
      else if (/\.s[ac]ss$/i.test(e.name)) for (const m of readFileSync(p, 'utf8').matchAll(/^\$([A-Za-z][\w-]*)\s*:\s*([^;\n]*)/gm)) if (!/^(["'([]|(true|false|null)\b|(map|meta|list)\.|$)/.test(m[2])) names.add(m[1]);
    }
  };
  let own = []; try { own = scope ? readdirSync(join(root, 'node_modules', scope)).map((n) => `${scope}/${n}`) : []; } catch { /* none installed */ }
  packages.push(...own.filter((p) => !packages.includes(p)));
  // A package of icons or pictures holds thousands of files and no token.
  for (const p of own) if (!/icon|pictogram|illustration/i.test(p)) walk(join(root, 'node_modules', p));
  if (name) for (const d of ['src', 'scss', 'sass', 'styles', 'css']) walk(join(root, d));
  return { packages, names };
}

export function tokenReader(ROOT, { css = '' } = {}) {
  const root = resolve(ROOT), theme = bare(css, false), all = tokenValues(theme);
  const names = [...new Set([...theme.matchAll(/(?:^|[\s{;])(--[\w-]+)\s*:/g)].map((m) => m[1]))], system = new Set(names), sass = sassOf(root);
  const values = new Map([...all].filter(([n]) => system.has(n)));   // a class written block--part:hover is no token
  if (!names.length && !sass.names.size) return null;
  // The word the system puts before its tokens' names (--acme-ink), so $ink is told to be the same token.
  const first = {}; for (const n of names) { const w = /^--([a-z0-9]+)-/i.exec(n)?.[1]; if (w) first[w] = (first[w] ?? 0) + 1; }
  const word = Object.keys(first).sort((a, b) => first[b] - first[a])[0], said = word && first[word] > names.length / 2 ? word : null;
  const asToken = (n) => [said && `--${said}-${n}`, `--${n}`].find((x) => x && system.has(x)) ?? `$${n}`;
  const ofSystem = (from) => { const f = from.replace(/^~/, ''); return sass.packages.some((p) => f === p || f.startsWith(p + '/')); };
  const reading = (text, file) => {
    if (!text || text.length > WRITTEN || (!text.includes('--') && !text.includes('$')) || (!STYLE.test(file) && !text.includes('--') && !/<style/i.test(text))) return { used: {}, at: {}, changed: {} };
    const isSass = /\.s[ac]ss$/i.test(file) || /<style[^>]*\blang=["']s[ac]ss/i.test(text), t = bare(String(text ?? ''), /\.(s[ac]ss|less|styl)$/i.test(file));
    const used = {}, at = {}, lines = [0]; for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) lines.push(i + 1);
    const line = (i) => { let a = 0, b = lines.length; while (b - a > 1) { const m = (a + b) >> 1; if (lines[m] <= i) a = m; else b = m; } return a + 1; };
    const hit = (n, i) => { used[n] = (used[n] ?? 0) + 1; const l = line(i); if (!(at[n] <= l)) at[n] = l; };
    for (const m of t.matchAll(/var\(\s*(--[\w-]+)/g)) if (system.has(m[1])) hit(m[1], m.index);
    if (isSass && sass.names.size) {
      const spaces = new Set(); let open = false;
      for (const m of t.matchAll(/@(use|import)\s+["']([^"']+)["']([^;\n]*)/g)) {
        if (!ofSystem(m[2])) continue;
        const as = /\bas\s+([\w-]+|\*)/.exec(m[3])?.[1];
        if (m[1] === 'import' || as === '*') open = true; else spaces.add(as ?? m[2].split('/').pop().replace(/^_|\.s[ac]ss$/g, ''));
      }
      if (open || spaces.size) {
        const mine = new Set([...t.matchAll(/(?:^|[;{(,\s])\$([\w-]+)\s*:/g)].map((m) => m[1]));
        for (const m of t.matchAll(/(?:([\w-]+)\.)?\$([A-Za-z][\w-]*)/g)) if (sass.names.has(m[2]) && (m[1] ? spaces.has(m[1]) : open && !mine.has(m[2]))) hit(asToken(m[2]), m.index);
      }
    }
    return { used, at, changed: values.size ? tokensChangedIn(t, values) : {} };
  };
  // What a kept count depends on beside its commit: the tokens, and the code that reads them.
  const code = ['usage-tokens', 'usage-details', 'test-files'].map((f) => { try { return readFileSync(join(dirname(fileURLToPath(import.meta.url)), `${f}.mjs`), 'utf8'); } catch { return ''; } });
  return { names, sign: sha(JSON.stringify([[...values], names, sass.packages, [...sass.names].sort(), code])), read: reading };
}

const WHERE = 10;   // the files a token's panel names, a product
export function tokensToday(dir, reader) {
  const tokens = {}, where = {}, changed = {}, built = leftOutOfGit(dir);
  const walk = (d) => {
    let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const p = join(d, e.name), rel = slashed(relative(dir, p));
      if (built.has(p) || e.name.startsWith('.')) continue;
      if (e.isDirectory()) { if (!SKIP.test(e.name) && !isTestFolder(e.name)) walk(p); continue; }
      if (!e.isFile() || !writes(rel)) continue;
      let r; try { r = reader.read(readFileSync(p, 'utf8'), rel); } catch { continue; }
      for (const [n, v] of Object.entries(r.used)) { tokens[n] = (tokens[n] ?? 0) + v; (where[n] ??= []).push({ file: rel, line: r.at[n], n: v }); }
      for (const [n, l] of Object.entries(r.changed)) (changed[n] ??= []).push(...l.map((w) => ({ ...w, file: rel })));
    }
  };
  walk(dir);
  for (const [n, l] of Object.entries(where)) where[n] = l.sort((a, b) => b.n - a.n || a.file.localeCompare(b.file)).slice(0, WHERE).concat(l.length > WHERE ? [{ more: l.length - WHERE }] : []);
  return { tokens, tokenWhere: where, tokensChanged: changed };
}

export function tokensByDay(products, reader, { ends = [], keep = null } = {}) {
  const out = {};
  for (const { key, dir } of products) {
    try {
      const commits = commitsAt(dir, ends); if (!commits.some(Boolean)) continue;
      const file = keep && join(keep, `${String(key).replace(/[^\w.-]+/g, '-')}.tokens.json`);
      let kept = null; try { kept = file && JSON.parse(readFileSync(file, 'utf8')); } catch { /* first time */ }
      const known = kept?.sign === reader.sign ? kept.commits ?? {} : {}, got = {}, missing = [...new Set(commits.filter((c) => c && !known[c]))];
      const trees = missing.map((c) => [c, [...treeOf(dir, c)].filter(([rel]) => writes(rel))]), counted = new Map();
      // A few thousand files at a time, each text let go once it is counted.
      const want = new Map(); for (const [, l] of trees) for (const [rel, blob] of l) if (!want.has(blob)) want.set(blob, rel);
      const all = [...want]; for (let i = 0; i < all.length; i += 2000) {
        const some = all.slice(i, i + 2000), texts = new Map(); readBlobs(dir, some.map(([b]) => b), texts);
        for (const [b, rel] of some) { const r = reader.read(texts.get(b) ?? '', rel); counted.set(b, { used: Object.entries(r.used), changed: Object.keys(r.changed) }); }
      }
      for (const [c, l] of trees) {
        const used = {}, changed = new Set();
        for (const [, b] of l) { const r = counted.get(b); for (const [n, v] of r.used) used[n] = (used[n] ?? 0) + v; for (const n of r.changed) changed.add(n); }
        got[c] = { used, changed: [...changed].sort() };
      }
      const now = Object.fromEntries([...new Set(commits.filter(Boolean))].map((c) => [c, known[c] ?? got[c]]));
      if (file && missing.length) try { mkdirSync(keep, { recursive: true }); writeFileSync(file, JSON.stringify({ sign: reader.sign, commits: now })); } catch { /* counted again next time */ }
      out[key] = commits.map((c) => (c ? now[c] : null));
    } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* today's number alone */ }
  }
  return out;
}
