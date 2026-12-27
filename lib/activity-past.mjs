// activity-past.mjs - what happened before Activity began to record it, read from what the project already holds.
//
// A build compares with the build before it (value-history.mjs), so the first one has nothing to say. Most of the past
// is still there: the commits of the token stylesheets and of the Figma snapshots, the audits' own record, and each
// product's git. This reads them, with no network, into the entries value-history.mjs writes, so Activity draws one kind.
//
//   cssMoves(files, isTheme)                    → { total, items } a commit changed in the token stylesheets, else null
//   figmaPast(ROOT, { vars, brands, skip })     → a token or a theme changed, an entry a read of Figma kept in git
//   themesPast(ROOT, { files, modes })          → a theme's stylesheet made, changed, renamed or deleted, an entry a commit
//   auditsPast(history)                         → the checks that began to fail or to pass, an entry an audit
//   productsPast(products, { name, slug, components }) → a version adopted, a component used for the first time
//   writtenIn(files, { folder, components })    → { docs, intent }: the pages a commit wrote, and the components they document
//   notSaidTwice(entries, past)                 → the entries without the values the past already gives, with who and where
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { codeTokens, compareTokens, figmaTokens, keptOf, themeMoves, themeTokens } from './value-history.mjs';
import { brandKeyOf, brandList, brandsFromCss, modeDeclsOf } from './figma-brands.mjs';
import { brandTree } from './brand-tree.mjs';
import { doneBy } from './who-did-it.mjs';
import { commitUrl, normalizeRepo } from './component-changelog.mjs';

const ITEMS = 60;      // the values one entry keeps; total says how many there were
const READS = 100;     // the snapshot's newest commits read
const git = (cwd, args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); return r.status === 0 ? r.stdout : ''; };
const squash = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Each custom property a patch's removed and added lines declare, paired in the order they stand: a stylesheet repeats a
// name once a mode, and the lines alone do not say which.
export function cssMoves(files = [], isTheme = () => true) {
  const was = new Map(), now = new Map();
  const put = (m, n, v) => { if (!m.has(n)) m.set(n, []); m.get(n).push(v.trim()); };
  for (const f of files.filter((x) => /\.(css|scss)$/i.test(x.path ?? '') && isTheme(x.path))) for (const l of String(f.diff ?? '').split('\n')) {
    if (!/^[+-]/.test(l)) continue;
    for (const m of l.slice(1).replace(/\/\*.*?\*\//g, '').matchAll(/(?:^|[\s;{])(--[\w-]+)\s*:\s*([^;}]+)/g)) put(l[0] === '-' ? was : now, m[1], m[2]);
  }
  const all = [], seen = new Set();
  const say = (x) => { const k = JSON.stringify(x); if (!seen.has(k)) { seen.add(k); all.push(x); } };
  for (const name of [...new Set([...was.keys(), ...now.keys()])].sort()) {
    // A line moved or only written again is no change: what both sides hold goes first.
    const a = [...(was.get(name) ?? [])], b = [...(now.get(name) ?? [])];
    for (const v of [...a]) { const i = b.indexOf(v); if (i >= 0) { b.splice(i, 1); a.splice(a.indexOf(v), 1); } }
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] != null && b[i] != null) say({ name, change: 'changed', from: a[i], to: b[i] });
      else if (b[i] != null) { if (!was.has(name)) say({ name, change: 'added', to: b[i] }); }
      else if (!now.has(name)) say({ name, change: 'removed', from: a[i] });
    }
  }
  return all.length ? keptOf(all, ITEMS) : null;
}

const commitsOf = (cwd, files) => git(cwd, ['log', `--max-count=${READS}`, '--no-merges', '--format=%H%x1f%aI', '--', ...files]).split('\n').filter(Boolean)
  .map((l) => { const [sha, at] = l.split('\x1f'); return { sha, at: new Date(at).toISOString() }; }).reverse();
const readAt = (cwd, sha, file) => { try { return JSON.parse(git(cwd, ['show', `${sha}:${file}`]) || 'null'); } catch { return null; } };

// The first read recorded says nothing: a system's every token at once is no change. The commit is by whoever saved the
// read, never by who made the change in Figma: who(before, at) answers that from Figma's versions, or nobody is named.
export function figmaPast(ROOT, { vars = null, brands = null, skip = () => false, repo = null, who = () => null } = {}) {
  const out = [];
  const each = (file, valueOf, say) => {
    let last = null, before = null;
    for (const c of file ? commitsOf(ROOT, [file]) : []) {
      const doc = readAt(ROOT, c.sha, file); if (!doc) continue;
      const is = valueOf(doc);
      const by = last ? who(before, c.at) : null;
      if (last) say({ at: c.at, sha: c.sha, short: c.sha.slice(0, 7), url: commitUrl(repo, c.sha), ...(by ? { by } : {}) }, last, is);
      last = is; before = c.at;
    }
  };
  const entry = (e, items) => { if (items.length) out.push({ ...e, ...keptOf(items, ITEMS) }); };
  each(vars, (d) => figmaTokens(d, { skip }), (e, a, b) => entry({ ...e, source: 'figma', kind: 'tokens' }, compareTokens(a, b)));
  // A theme kept as a stylesheet is said by that file's own commits (themesPast), with who made each.
  each(brands, (d) => themeTokens(brandList({ ...d, collections: (d.collections ?? []).filter((c) => c.root !== 'stylesheet') })), (e, a, b) => {
    if (Object.keys(a).length && Object.keys(b).length) out.push(...themeMoves(a, b, e));
  });
  return out;
}

// The themes kept as stylesheets, by the commits of each: who made it, changed it, gave it another name or took it out.
// files: their paths from ROOT, those of themes gone by now too. system: the system's own token stylesheets, whose values a
// theme draws what it does not set with. modes, and declared (brands.tree): as ds-config.json lists them.
export function themesPast(ROOT, { files = [], system = [], modes = [], declared = null, repo = null } = {}) {
  const top = git(ROOT, ['rev-parse', '--show-prefix']).trim(), paths = new Set(files.map((f) => top + String(f).replace(/^\.\//, ''))); if (!paths.size) return [];
  // The oldest commits of a clone cut short hold every file as if they had made it: they made none of them.
  let cut = new Set(); try { cut = new Set(readFileSync(resolve(ROOT, git(ROOT, ['rev-parse', '--git-path', 'shallow']).trim()), 'utf8').split('\n').filter(Boolean)); } catch { /* a whole clone */ }
  const log = git(ROOT, ['log', `--max-count=${READS * 10}`, '--no-merges', '-M', '--name-status', '-z', '--format=%x01%H%x1f%aI%x1f%an%x1f%cn%x1e', '--', ':(top,glob)**/*.css']).split('\x01').filter(Boolean);
  const steps = [];
  for (const c of log) {   // newest first, so a file is followed back through the names it had
    const [head, rest = ''] = c.split('\x1e'), [sha, at, author, committer] = head.split('\x1f'), f = rest.replace(/^[\0\n]+/, '').split('\0').filter(Boolean), found = [];
    for (let i = 0; i < f.length;) { const how = f[i][0]; if (how === 'R' || how === 'C') { found.push({ how, old: f[i + 1], path: f[i + 2] }); i += 3; } else { found.push({ how, path: f[i + 1] }); i += 2; } }
    const mine = found.filter((x) => paths.has(x.path) || (x.how === 'R' && paths.has(x.old)));
    if (!mine.length || cut.has(sha)) continue;
    for (const x of mine) if (x.how === 'R') { paths.add(x.old); paths.add(x.path); }
    steps.push({ e: { at: new Date(at).toISOString(), by: doneBy({ author, committer }), sha, short: sha.slice(0, 7), url: commitUrl(repo, sha) }, sha, mine });
    if (steps.length >= READS) break;
  }
  // Every theme's file together, as each commit left them: what a theme extends is in another one's file.
  const show = (rev, path) => { const r = spawnSync('git', ['show', `${rev}:${path}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); return r.status === 0 ? r.stdout : null; };
  const now = new Map(), keyAt = (path) => brandKeyOf(basename(path).replace(/\.css$/i, '')); steps.reverse();
  if (steps.length) for (const p of paths) { const css = show(`${steps[0].sha}^`, p); if (css != null) now.set(p, css); }
  const themesNow = () => { const list = brandList(brandsFromCss([...now].map(([p, css]) => ({ name: basename(p), css })), { modes })); return themeTokens(list, { tree: brandTree(list, { declared }) }); };
  const systemAt = (rev) => codeTokens(modes.map((m) => m.name), (m) => modeDeclsOf(system.map((f) => show(rev, top + String(f).replace(/^\.\//, '')) ?? '').join('\n'), m, modes));
  let was = themesNow();
  return steps.flatMap(({ e, sha, mine }) => {
    const renamed = {};
    for (const x of mine) { if (x.how === 'D' || x.how === 'R') now.delete(x.old ?? x.path); if (x.how === 'R') renamed[keyAt(x.path)] = keyAt(x.old); if (x.how !== 'D') now.set(x.path, show(sha, x.path) ?? ''); }
    const is = themesNow(), out = themeMoves(was, is, e, { base: [systemAt(`${sha}^`), systemAt(sha)], renamed }); was = is; return out;
  }).map((x) => (x.items ? { ...x, ...keptOf(x.items, ITEMS), total: x.total } : x));
}

// A check's result against the audit before it. One neither audit could run, or only one of them had, says nothing.
export function auditsPast(history = []) {
  const out = [], label = (g) => String(g.label ?? '').split(/\s{2,}\(/)[0].trim();
  const list = (Array.isArray(history) ? history : []).filter((x) => x?.timestamp && Array.isArray(x.gates)).sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
  const last = new Map();
  for (const x of list) {
    const items = [];
    for (const g of x.gates) {
      if (g.planLimited || typeof g.pass !== 'boolean') continue;
      const n = label(g);
      if (last.has(n) && last.get(n) !== g.pass) items.push({ name: n, change: g.pass ? 'passes again' : 'fails' });
      last.set(n, g.pass);
    }
    if (items.length) out.push({ at: x.timestamp, source: 'audit', kind: 'checks', total: items.length, items, pass: x.pass ?? null, of: x.total ?? null });
  }
  return out;
}

// products: [{ name, dir }], those with a git of their own. name: the system's package; slug: its repository
// ("owner/name"), as a dependency on it is written; components: [{ name, cls }] or [{ name, words: [...] }].
export function productsPast(products = [], { name = null, slug = null, components = [] } = {}) {
  const out = [];
  const looks = components.map((c) => ({ name: c.name, words: (c.words ?? [/^[.]?[\w-]+$/.test(c.cls ?? '') ? String(c.cls).replace(/^\./, '') : null]).filter(Boolean) })).filter((c) => c.words.length)
    .map((c) => ({ name: c.name, re: new RegExp(`(?:class(?:Name)?=["'\`][^"'\`]*|classList\\.[a-z]+\\([^)]*["'\`]|<)(?<![\\w-])(?:${c.words.map(esc).join('|')})(?![\\w-])`) }));
  const seen = new Set();   // one folder named two ways (beside the system, and in its setup) is one product
  for (const p of products) {
    if (!p.dir || !existsSync(join(p.dir, '.git'))) continue;
    const real = realpathSync(p.dir); if (seen.has(real)) continue; seen.add(real);
    const repo = normalizeRepo(git(p.dir, ['remote', 'get-url', 'origin']).trim());
    const log = (args) => git(p.dir, ['log', '--reverse', '--no-merges', '--no-color', '--unified=0', '-p', '--format=%x00%H%x1f%aI%x1f%an%x1f%cn', ...args]).split('\0').filter(Boolean)
      .map((t) => { const nl = t.indexOf('\n'), [sha, at, author, committer] = t.slice(0, nl < 0 ? undefined : nl).split('\x1f'); return { sha, short: sha.slice(0, 7), at: new Date(at).toISOString(), by: doneBy({ author, committer }), url: commitUrl(repo, sha), added: nl < 0 ? [] : t.slice(nl).split('\n').filter((l) => /^\+(?!\+\+ )/.test(l)) }; });
    const entry = (c, more) => { const { added, sha, ...e } = c; out.push({ ...e, sha, source: 'products', ...(more.kind === 'adopted' ? { names: [p.name] } : { name: p.name }), ...more }); };
    let version = null;
    if (name || slug) for (const c of log(['--', 'package.json'])) {
      const l = c.added.find((x) => (name && x.includes(`"${name}"`) && /:\s*"/.test(x)) || (slug && x.includes(slug) && /[#@^~]/.test(x)));
      const v = l && /(\d+\.\d+\.\d+[\w.-]*)"/.exec(l)?.[1];
      if (v && v !== version) { entry(c, { kind: 'adopted', to: 'v' + v, ...(version ? { from: 'v' + version } : {}) }); version = v; }
    }
    // Only what the product uses today: a word that came and went is no use of a component.
    const left = new Map(looks.map((x) => [x.name, x.re])), found = [];
    for (const c of log(['--', '*.html', '*.vue', '*.jsx', '*.tsx', '*.js', '*.ts', '*.svelte', ':!*.min.js', ':!dist', ':!test', ':!ui.html'])) {
      const here = [];
      for (const [n, re] of left) if (c.added.some((l) => l.length < 5000 && re.test(l))) { here.push(n); left.delete(n); }
      if (here.length) found.push([c, here]);
    }
    for (const [c, here] of found) entry(c, { kind: 'using', total: here.length, items: here.sort() });
  }
  // The products that took one version from the same one on the same day did one thing.
  const one = new Map();
  return out.filter((e) => {
    if (e.kind !== 'adopted') return true;
    const k = [e.at.slice(0, 10), e.from ?? '', e.to].join(), first = one.get(k);
    if (!first) { one.set(k, e); return true; }
    first.names.push(...e.names); return false;
  });
}

// The pages of documentation a commit wrote, apart from its code: those of the intent layer's folder, and the others. A
// page is about the component it is named after.
export function writtenIn(files = [], { folder = null, components = [], isDoc = (p) => /\.mdx?$/i.test(p) } = {}) {
  const by = new Map(components.map((n) => [squash(n), n])), dir = folder ? String(folder).replace(/^\.\//, '').replace(/\/?$/, '/') : null;
  const of = (list) => list.length ? { pages: list.map((p) => basename(p).replace(/\.[^.]+$/, '')), components: [...new Set(list.map((p) => by.get(squash(basename(p).replace(/\.[^.]+$/, '')))).filter(Boolean))].sort() } : null;
  const pages = files.map((f) => String(f.path ?? '')).filter((p) => !/(^|\/)(changelog|license)[^/]*$/i.test(p) && isDoc(p));
  const intent = pages.filter((p) => dir && p.startsWith(dir));
  return { intent: of(intent), docs: of(pages.filter((p) => !intent.includes(p))) };
}

const valueKey = (e, x) => [e.kind, e.name ?? '', x.name, x.change, x.from ?? '', x.to ?? ''].join('\n');
export function notSaidTwice(entries = [], past = []) {
  // What happened to a theme whole (made, renamed, taken out) is said by its commit, dated and with who.
  const whole = (e) => [e.kind, e.key ?? e.name, e.change].join('\n'), told = new Set(past.filter((e) => e.kind === 'theme' && e.change).map(whole));
  const said = new Set(past.flatMap((e) => (e.items ?? []).filter((x) => x && typeof x === 'object').map((x) => valueKey(e, x))));
  return entries.flatMap((e) => {
    if (e.kind === 'theme' && e.change && !e.made && told.has(whole(e))) return [];
    if (!['tokens', 'theme'].includes(e.kind) || !e.items) return [e];
    const items = e.items.filter((x) => !said.has(valueKey(e, x))), gone = e.items.length - items.length;
    if (!gone) return [e];
    const left = new Set(items.map((x) => x.name)), went = new Set(e.items.map((x) => x.name).filter((n) => !left.has(n)));
    return items.length ? [{ ...e, items, total: (e.total ?? e.items.length) - gone, ...(e.names ? { names: e.names.filter((n) => !went.has(n)) } : {}) }] : [];
  });
}
