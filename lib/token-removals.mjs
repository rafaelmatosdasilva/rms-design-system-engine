// token-removals.mjs - a token taken out, or its deprecation changed, held against the system's last release.
//
// A product finds out that a token is gone on its next upgrade, when the page it was in has already lost a colour. The
// token files of the last release say what products have today, so they are read out of its tag and compared with the
// files as they are now, before the next release goes out. A token marked deprecated in a release had its warning, and
// taking it out is nobody's surprise. Everything else that breaks or blurs that warning is held:
//
//   token-removed              gone, and the last release never said it was deprecated (in every file that holds it)
//   token-removed-early        gone after its warning, but before the time the team said it would be kept
//   token-deprecated-one-mode  deprecated in one mode's file and not in another's, so half the products are not told
//   token-restored-silently    deprecated in the last release and not now, with nothing that says it is back
//   token-born-deprecated      new since the last release and already deprecated: nobody should start using it
//   token-of-deprecated        bound only to a component that is deprecated, and not marked itself: advice, never held
//
// What a team says about time is read from two places, and nothing is made up where neither speaks: ds-config.json
// deprecatedFor ("90 days", "6 months", "2 releases", "1 minor", "1 major"), and the deprecation's own text ("removed in
// 4.0.0", "until 2027-03-01"). What says a token is back: "$deprecated": false written on it, or a line added since the
// release to a changelog or a changeset that names it.
//
// The token files are the ones the format check reads (token-file-check.mjs tokenFilesOf), the system's own and never a
// product's. A system that has none is read from its theme's CSS (paths.themeCSS): each custom property, deprecated when
// the comment on its line, or alone on the line above it, says so, or when Figma's description did in the release.
//
// The last release is the newest version tag this branch holds, of the package the tokens are in where a repository has
// several. When the tag is the very commit being looked at, the release before it is the one to compare with. With no
// release to read, or a file that cannot be read, it says so, and that is never a pass.
//
//   REMOVAL_KINDS, HELD
//   tokenSet(files)                      → { tokens: Map(name → [{ file, line, deprecated, why, said, leaving }]), refs, unread }
//   compareTokens({ before, now, … })    → [{ kind, level, token, file, line, says, todo }]
//   tooEarly({ … })                      → why a removal is before its time, or null
//   releaseTags(refs, { names, head })   → the tags of the package's releases, newest first
//   tokenRemovals(ROOT, cfg, { today })  → { state, why?, release, files, findings, held, advice, kept }
//   removalLines(result, { top })        → the lines a run prints
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve, relative, dirname, posix } from 'node:path';
import { readJsonLines, tokenFilesOf, mayBeTokenFile, groupPath } from './token-file-check.mjs';
import { compareVersions, systemVersion, productsOf, productImpact, filesOf, placesText, unreadText } from './releases.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { isLeaving } from './not-for-new.mjs';
import { parseStatusTags } from './decision-status.mjs';
import { ofAProduct } from './code-roots.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';
import { OUT_DIR } from './names.mjs';

export const HELD = ['token-removed', 'token-removed-early', 'token-deprecated-one-mode', 'token-restored-silently', 'token-born-deprecated'];
export const REMOVAL_KINDS = [...HELD, 'token-of-deprecated'];
export const KEPT_CHECK = 'Token removals';

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs, most = 3) => `${xs.slice(0, most).join(', ')}${xs.length > most ? ` and ${xs.length - most} more` : ''}`;
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ── The tokens of a set of files ───────────────────────────────────────────────────────────────────────────────────
// The mark a $deprecated is: true or a text that is not empty. said: whether the token's own line says anything at all,
// so "$deprecated": false is told from a token that never mentions it.
const isMark = (d) => d === true || (typeof d === 'string' && d.trim() !== '');
const textOf = (d) => (typeof d === 'string' ? d.trim() : '');
// A token: $value, or the older shape's value with its type beside it.
const isToken = (n) => plain(n) && ('$value' in n || ('value' in n && (!plain(n.value) || 'type' in n)));
const markOf = (n) => ('$deprecated' in n ? n.$deprecated : isToken(n) && !('$value' in n) ? n.deprecated : undefined);

// files: [{ file, text }]. A name is its path with dots, or its custom property for a stylesheet.
export function tokenSet(files = []) {
  const tokens = new Map(), refs = new Map(), unread = [], docs = [];
  const add = (name, at) => tokens.set(name, [...(tokens.get(name) ?? []), at]);
  for (const f of files) {
    if (/\.(css|scss|less)$/i.test(f.file)) { cssTokens(f, add, refs); continue; }
    const doc = readJsonLines(f.text);
    if (doc.error || !plain(doc.value)) { unread.push({ file: f.file, line: doc.line ?? 1, why: doc.error ?? 'it holds no object' }); continue; }
    docs.push({ file: f.file, ...doc });
  }
  const at = (path) => { for (const d of docs) { let n = d.value; for (const k of path) n = plain(n) && Object.hasOwn(n, k) ? n[k] : undefined; if (n !== undefined) return n; } return undefined; };
  const leavingOf = (n) => (isLeaving(n.$description ?? n.description) ? String(n.$description ?? n.description) : null);
  // A group with what it extends under it, its own names winning, so an inherited token is there.
  const whole = (node, seen = []) => {
    const to = '$extends' in node ? groupPath(node.$extends) : !isToken(node) && '$ref' in node ? groupPath(node.$ref) : null;
    if (!to || seen.includes(to.join('.'))) return node;
    const base = at(to);
    return plain(base) ? laid(whole(base, [...seen, to.join('.')]), node) : node;
  };
  const laid = (base, own) => {
    const out = { ...base };
    for (const [k, v] of Object.entries(own)) out[k] = plain(v) && plain(base[k]) && !isToken(v) && !k.startsWith('$') ? laid(base[k], v) : v;
    return out;
  };
  for (const doc of docs) {
    const walk = (raw, path, above, out) => {
      const node = whole(raw), own = markOf(node), mark = own === undefined ? above : own, leaving = leavingOf(node) ?? out;
      if (path.length && isToken(node)) {
        const name = path.join('.'), on = own !== undefined && doc.lineOf([...path, '$deprecated']);
        add(name, { file: doc.file, line: on || doc.lineOf(path), deprecated: isMark(mark), why: textOf(mark), said: own !== undefined, leaving });
        for (const m of JSON.stringify(node.$value ?? node.value ?? null).matchAll(/\{([^{}"]+)\}/g)) refs.set(m[1], (refs.get(m[1]) ?? new Set()).add(name));
      }
      for (const [k, v] of Object.entries(node)) if (plain(v) && (!k.startsWith('$') || k === '$root') && !(isToken(node) && k === 'value')) walk(v, [...path, k], mark, leaving);
    };
    walk(doc.value, [], undefined, null);
  }
  return { tokens, refs, unread };
}

// Each custom property a stylesheet declares. A property set again for a mode is the same token, and its comment is
// wherever the team wrote it, so one mark is the token's in the whole file. A name that starts with --_ is private.
const SAYS_SO = /@?\bdeprecated\b|\brenamed to\b/i, SAYS_NOT = /\b(?:not|no longer|never)\s+deprecated\b/i;
// Kept out of new work and only to be deprecated later (not-for-new.mjs): the mark itself is still to come.
const notYet = (c) => isLeaving(c) && !/@deprecated\b/i.test(c);
function cssTokens({ file, text }, add, refs) {
  const seen = new Map();
  const s = String(text ?? '');
  // The comments blanked, so nothing written in one is read as a declaration.
  const bare = s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n'), lines = s.split('\n');
  const commentOf = (i) => /\/\*([\s\S]*?)(?:\*\/|$)/.exec(lines[i] ?? '')?.[1]?.trim() ?? '';
  bare.forEach((l, i) => {
    const found = [...l.matchAll(/(?:^|[;{\s])(--[A-Za-z0-9][\w-]*)\s*:\s*([^;}]*)/g)];
    for (const m of found) {
      const above = i > 0 && !bare[i - 1].trim() ? commentOf(i - 1) : '';
      const beside = [found.length === 1 ? commentOf(i) : '', above], said = beside.find((c) => SAYS_SO.test(c) && !SAYS_NOT.test(c) && !notYet(c)) ?? '', out = beside.find(isLeaving);
      const t = seen.get(m[1]) ?? { file, line: i + 1, deprecated: false, why: '', said: false, leaving: null };
      if (out && !t.leaving) Object.assign(t, { leaving: out }, t.deprecated ? {} : { line: i + 1 });
      if (said && !t.deprecated) Object.assign(t, { line: i + 1, deprecated: true, why: said, said: true });
      seen.set(m[1], t);
      for (const r of m[2].matchAll(/var\(\s*(--[\w-]+)/g)) refs.set(r[1], (refs.get(r[1]) ?? new Set()).add(m[1]));
    }
  });
  for (const [name, t] of seen) add(name, t);
}

// ── The time a deprecated name is kept ─────────────────────────────────────────────────────────────────────────────
const UNITS = { day: 1, week: 7, month: 'month', year: 'year', release: 'release', minor: 'minor', major: 'major' };
// "90 days" → { n: 90, unit: 'day' }, null when nothing is stated, { error } for words that say no time.
export function keptFor(value) {
  if (value == null || value === '') return null;
  const m = /^\s*(\d+)\s*(day|week|month|year|release|minor|major)s?(?:\s+(?:release|version)s?)?\s*$/i.exec(String(value));
  return m && Number(m[1]) > 0 ? { n: Number(m[1]), unit: m[2].toLowerCase(), text: String(value).trim() } : { error: `deprecatedFor is ${JSON.stringify(value)}, which says no time: write it as "90 days", "6 months", "2 releases", "1 minor" or "1 major"` };
}
// The day or the version a deprecation's own text says it stays until. → { date } | { version } | null
export function keptUntil(text) {
  const m = /\b(?:remov(?:e|ed|al|es|ing)|delet(?:e|ed)|dropped|gone|until|kept (?:to|till))\b(?:\s+(?:it|on|in|from|with|by|until|after|version|release))*\s+(?:(\d{4}-\d{2}-\d{2})\b|v?(\d+(?:\.\d+){1,2})\b|v(\d+)\b)/i.exec(String(text ?? ''))
    ?? /\b(?:remov(?:e|ed|al)|gone|until)\b(?:\s+(?:in|with|from|until))*\s+(?:version|release)\s+(?:v?(\d{4}-\d{2}-\d{2})|v?(\d+(?:\.\d+){0,2}))\b/i.exec(String(text ?? ''));
  if (!m) return null;
  return m[1] ? { date: m[1] } : { version: m[2] ?? m[3] };
}
const later = (day, { n, unit }) => {
  const d = new Date(`${day}T00:00:00Z`);
  if (typeof UNITS[unit] === 'number') d.setUTCDate(d.getUTCDate() + n * UNITS[unit]);
  else {
    // The same day of the month, or its last one where the month is shorter (31 August and one month is 30 September).
    const on = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + (unit === 'year' ? 12 * n : n));
    d.setUTCDate(Math.min(on, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return d.toISOString().slice(0, 10);
};
const parts = (v) => String(v ?? '').split('.').map((x) => parseInt(x, 10) || 0);
const stepIs = (a, b, unit) => { const [x, y] = [parts(a), parts(b)]; return unit === 'release' || x[0] !== y[0] || (unit === 'minor' && (x[1] ?? 0) !== (y[1] ?? 0)); };
// Why a removal comes before its time, or null. since: the releases that carried the mark, oldest first, [{ version, at }];
// next: the version being prepared, null when the system still says its last release's; why: the mark's own text.
export function tooEarly({ since = [], next = null, stated = null, why = '', today }) {
  const first = since[0], last = since.at(-1), until = keptUntil(why);
  if (until?.date && today < until.date) return `its deprecation says it is kept until ${until.date}`;
  if (until?.version && compareVersions(last?.version, until.version) < 0 && !(next && compareVersions(next, until.version) >= 0)) return `its deprecation says it is removed in ${until.version}, and ${next ? `this is ${next}` : `the version is still ${last?.version}`}`;
  if (!stated || stated.error || !first) return null;
  if (stated.unit in UNITS && !['release', 'minor', 'major'].includes(stated.unit)) {
    if (!first.at) return null;
    const end = later(first.at.slice(0, 10), stated);
    return today < end ? `a deprecated token is kept for ${stated.text}, and this one was deprecated in ${first.version}, on ${first.at.slice(0, 10)}: it can go from ${end}` : null;
  }
  // The steps from the release that first said so to the one being prepared.
  const chain = [...since.map((r) => r.version), next];
  let n = 0;
  for (let i = 1; i < chain.length; i++) if (chain[i] ? stepIs(chain[i - 1], chain[i], stated.unit) : stated.unit === 'release') n++;
  const noun = stated.unit === 'release' ? 'release' : `${stated.unit} version`;
  return n < stated.n ? `a deprecated token is kept for ${count(stated.n, noun)}, and this one was deprecated in ${first.version}: ${!next && stated.unit !== 'release' ? `the version is still ${last.version}` : n ? `${next ?? 'the next release'} is only ${count(n, noun)} later` : `${next ?? 'the next release'} is the same ${noun}`}` : null;
}

// ── The two sets compared ──────────────────────────────────────────────────────────────────────────────────────────
// before, now: tokenSet's. release: { version }. figma: the names Figma had marked deprecated in the release. early(name,
// why) → why a removal is before its time. told(name) → whether anything written since says the token is back.
// everHeld(name) → whether an older release held it, so one put back is not taken for a new one.
export function compareTokens({ before, now, release, figma = new Set(), early = () => null, told = () => false, everHeld = () => false }) {
  const out = [], v = release?.version, say = (kind, token, at, says, todo) => out.push({ kind, level: 'error', token, file: at.file, line: at.line, says, todo });
  const lost = new Set(now.unread.map((u) => u.file));
  if (before) for (const [name, was] of before.tokens) {
    if (now.tokens.has(name) || was.some((w) => lost.has(w.file))) continue;
    const at = was[0], marked = was.filter((w) => w.deprecated), warned = figma.has(name) || marked.length === was.length;
    if (!warned) {
      say('token-removed', name, at, marked.length ? `is gone, and ${v} marked it deprecated in ${list(marked.map((m) => m.file))} but not in ${list(was.filter((w) => !w.deprecated).map((m) => m.file))}` : `is gone, and ${v} never said it was deprecated`,
        `Put it back marked deprecated, with what to use instead, release that, and take it out in a later release`);
      continue;
    }
    const soon = early(name, marked.map((m) => m.why).find(keptUntil) ?? marked[0]?.why ?? '');
    if (soon) say('token-removed-early', name, at, `is gone before its time: ${soon}`, 'Put it back, still marked deprecated, until then');
  }
  for (const [name, is] of now.tokens) {
    const on = is.filter((t) => t.deprecated), off = is.filter((t) => !t.deprecated), was = before?.tokens.get(name);
    if (on.length && off.length) {
      say('token-deprecated-one-mode', name, off[0], `is deprecated in ${list(on.map((t) => t.file))} and not in ${list(off.map((t) => t.file))}`, 'Mark it in every file that holds it, or in none');
      continue;
    }
    if (!before) continue;
    if (!was) { if (on.length && !everHeld(name)) say('token-born-deprecated', name, on[0], `is new since ${v} and already deprecated`, 'Leave it out, or take the mark off if products are to use it'); continue; }
    if (!on.length && was.every((w) => w.deprecated) && !is.some((t) => t.said) && !told(name)) say('token-restored-silently', name, is[0], `was deprecated in ${v} and is not now, and nothing says it is back`, 'Say so in the changelog, or write "$deprecated": false on it, or mark it deprecated again');
  }
  return out.sort((a, b) => HELD.indexOf(a.kind) - HELD.indexOf(b.kind) || byName(a.token, b.token));
}

// ── The release, read out of git ───────────────────────────────────────────────────────────────────────────────────
const git = (ROOT, args, input) => {
  const r = spawnSync('git', args, { cwd: ROOT, input, maxBuffer: 1 << 28, timeout: 60_000, stdio: ['pipe', 'pipe', 'ignore'] });
  return r.status === 0 ? r.stdout : null;
};
const TAG = /^(?:(.+?)[@/_-])?v?(\d+\.\d+(?:\.\d+)?)(-[\w.-]+)?(?:\+[\w.-]+)?$/;
const BARE = new Set(['', 'v', 'version', 'release', 'releases', 'rel']);
// refs: [{ tag, at, commit }]. names: the packages the tokens are in, the nearest first. A repository with one package tags
// v1.2.0, one with several tags each by its name (@acme/tokens@1.2.0, tokens-v1.2.0). A pre-release counts only where
// there is nothing else. → { tags: [{ tag, version, at, commit }] newest first, why? }
export function releaseTags(refs = [], names = []) {
  const all = new Map();
  for (const r of refs) {
    const m = TAG.exec(r.tag);
    if (!m) continue;
    const family = BARE.has(m[1] ?? '') ? '' : m[1];
    all.set(family, [...(all.get(family) ?? []), { ...r, version: m[2] + (m[3] ?? ''), pre: !!m[3] }]);
  }
  const wanted = [...names.filter(Boolean).flatMap((n) => [n, n.replace(/^@[^/]+\//, '')]), ''];
  const family = wanted.find((n) => all.has(n)) ?? (all.size === 1 ? [...all.keys()][0] : null);
  if (family == null) return { tags: [], why: all.size ? `its version tags are for ${list([...all.keys()].sort(byName))}, and none is the package that holds the tokens` : 'it has no version tag' };
  const mine = all.get(family), full = mine.filter((t) => !t.pre), pick = full.length ? full : mine;
  return { tags: pick.sort((a, b) => compareVersions(b.version, a.version) || byName(String(b.at), String(a.at)) || byName(a.tag, b.tag)).map(({ pre, ...t }) => t) };
}

function reader(ROOT) {
  const prefix = git(ROOT, ['rev-parse', '--show-prefix']);
  if (prefix == null) return null;
  const base = String(prefix).trim(), full = (f) => posix.normalize(posix.join(base || '.', f)), trees = new Map();
  const refsOf = (args) => String(git(ROOT, ['for-each-ref', ...args, '--format=%(refname:strip=2)%09%(creatordate:iso-strict)%09%(objectname)%09%(*objectname)', 'refs/tags']) ?? '')
    .split('\n').map((l) => l.split('\t')).filter((x) => x[0]).map(([tag, at, own, of]) => ({ tag, at: at || null, commit: of || own }));
  return {
    // The tags this branch holds. A team that tags on a release branch has none here, and then any of its tags.
    refs() { const merged = refsOf(['--merged=HEAD']); return merged.some((r) => TAG.test(r.tag)) ? merged : refsOf([]); },
    head: () => String(git(ROOT, ['rev-parse', 'HEAD']) ?? '').trim(),
    // Every file of the system's folder at a tag, from that folder.
    names(tag) {
      if (!trees.has(tag)) trees.set(tag, String(git(ROOT, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', tag]) ?? '').split('\0').filter((f) => f && f.startsWith(base)).map((f) => f.slice(base.length)));
      return trees.get(tag);
    },
    // Several files at a tag in one call: [{ file, text }], one that is not there left out.
    read(tag, files) {
      if (!files.length) return [];
      const buf = git(ROOT, ['cat-file', '--batch'], files.map((f) => `${tag}:${full(f)}`).join('\n') + '\n');
      const out = [];
      let i = 0;
      for (const file of files) {
        const end = buf ? buf.indexOf(10, i) : -1;
        if (end < 0) break;
        const m = / blob (\d+)$/.exec(buf.toString('utf8', i, end));
        i = end + 1;
        if (!m) continue;
        out.push({ file, text: buf.toString('utf8', i, i + Number(m[1])) });
        i += Number(m[1]) + 1;
      }
      return out;
    },
    // The files git leaves out on purpose are what a build made on this computer, never what a release holds.
    ignored(files) { return new Set(files.length ? String(git(ROOT, ['check-ignore', '--stdin', '-z'], files.join('\0')) ?? '').split('\0').filter(Boolean) : []); },
  };
}

const json = (t) => { try { return JSON.parse(t); } catch { return null; } };
const listOf = (x) => [x ?? []].flat().filter((f) => typeof f === 'string' && f);

// Whether a file is the system's own: not a product's, nor what the engine writes.
export function ownFiles(ROOT, cfg) {
  const products = productsOf(ROOT, cfg).filter((p) => p.dir).map((p) => slashed(relative(ROOT, p.dir))).filter((d) => d && d !== '.'), product = ofAProduct(ROOT, cfg), contracts = `${slashed(relative(ROOT, resolve(ROOT, cfg.contracts?.out ?? 'contracts')))}/`;
  return (f) => !f.startsWith('../') && !f.startsWith(`${OUT_DIR}/`) && !f.startsWith(contracts) && !product(f) && !products.some((d) => f.startsWith(`${d}/`));
}

// The token files now, and the same sort of files at a tag: { from: 'files' | 'theme', files }.
function filesNow(ROOT, cfg, git_) {
  const named = listOf(cfg.paths?.tokenFiles), own = ownFiles(ROOT, cfg);
  let files = tokenFilesOf(ROOT, cfg);
  if (!named.length) { files = files.filter((f) => own(f.file)); const ignored = git_?.ignored(files.map((f) => f.file)) ?? new Set(); files = files.filter((f) => !ignored.has(f.file)); }
  if (files.length) return { from: 'files', files };
  const theme = listOf(cfg.paths?.themeCSS).map((f) => { try { return { file: slashed(f), text: readFileSync(resolve(ROOT, f), 'utf8') }; } catch { return null; } }).filter(Boolean);
  return theme.length ? { from: 'theme', files: theme } : { from: null, files: [] };
}
function filesAt(ROOT, cfg, git_, tag, from, today) {
  // The settings of that release say where its files were: a folder moved since is still read.
  const [held] = git_.read(tag, ['ds-config.json']), then = (held && json(held.text)) || cfg;
  const named = listOf((then.paths ?? {})[from === 'theme' ? 'themeCSS' : 'tokenFiles']).map(slashed);
  if (named.length || from === 'theme') return git_.read(tag, named.length ? named : listOf(cfg.paths?.themeCSS).map(slashed));
  const own = ownFiles(ROOT, cfg), now = new Set(today.map((f) => f.file));
  const names = git_.names(tag).filter((f) => mayBeTokenFile(f) && own(f) && (now.has(f) || !existsSync(join(ROOT, f))));
  return git_.read(tag, names).filter((f) => mayBeTokenFile(f.file) === 'name' || f.text.includes('"$value"'));
}

// The names of the packages the files are in, the nearest first, then the system's own.
function packagesOf(ROOT, files) {
  const names = new Set(), root = resolve(ROOT);
  for (const { file } of files) for (let d = dirname(resolve(ROOT, file)); d.startsWith(root); d = dirname(d)) {
    const p = existsSync(join(d, 'package.json')) ? json(readFileSync(join(d, 'package.json'), 'utf8')) : null;
    if (p?.name) { names.add(p.name); break; }
  }
  const own = json(existsSync(join(root, 'package.json')) ? readFileSync(join(root, 'package.json'), 'utf8') : '');
  return [...names, ...(own?.name ? [own.name] : [])];
}

// The lines a changelog or a changeset gained since the release.
function wordsSince(ROOT, git_, tag, files) {
  const dirs = [...new Set(['', ...files.flatMap(({ file }) => { const d = file.split('/').slice(0, -1); return d.map((_, i) => `${d.slice(0, i + 1).join('/')}/`); })])];
  const logs = dirs.flatMap((d) => { try { return readdirSync(join(ROOT, d)).filter((f) => /^(changelog|changes|history|releases?)(\.(md|mdx|txt))?$/i.test(f)).map((f) => d + f); } catch { return []; } });
  try { logs.push(...readdirSync(join(ROOT, '.changeset')).filter((f) => f.endsWith('.md') && !/^readme/i.test(f)).map((f) => `.changeset/${f}`)); } catch { /* none kept */ }
  const then = new Map(git_.read(tag, logs).map((f) => [f.file, new Set(f.text.split(/\r?\n/))]));
  return logs.flatMap((f) => { try { return readFileSync(join(ROOT, f), 'utf8').split(/\r?\n/).filter((l) => !then.get(f)?.has(l)); } catch { return []; } }).join('\n');
}

const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The ways a token is written in code: its custom property, its Sass and Less names, its path, and the one word a script build gives
// it, where that word is long enough to be no other name.
export function writtenAs(name, spec) {
  if (name.startsWith('--')) return [name];
  const path = name.split('.'), slash = path.join('/'), vars = [tokenToVar(slash, spec), tokenToVar(slash, spec, { raw: true }), tokenToVar(slash, { ...spec, case: 'kebab' })];
  const words = path.flatMap((p) => p.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/)).filter(Boolean);
  return [...new Set([...vars, ...vars.flatMap((v) => [`$${v.replace(/^--/, '')}`, `@${v.replace(/^--/, '')}`]), ...(path.length > 1 ? [name] : []), ...(words.length > 2 ? [words.join('')] : [])])];
}

// Where each product still uses the tokens: name → [{ product, uses, places, unread }]. Its files are read once.
function usesIn(ROOT, cfg, names, spec) {
  const products = productsOf(ROOT, cfg), out = new Map(names.map((n) => [n, []]));
  for (const p of names.length ? products : []) {
    const files = filesOf(p), changes = names.flatMap((n) => writtenAs(n, spec).map((w) => ({ kind: 'token', name: w, says: n })));
    const i = productImpact({ ...p, uses: null }, [{ version: '0.0.0', changes }], { cssOf: (t) => t, ...(p.dir && existsSync(p.dir) ? { files } : {}) });
    const unread = unreadText(files.left ? { unread: { files: files.left, why: 'more files than one reading takes' } } : i);
    for (const n of names) {
      const at = new Map(i.behind.flatMap((b) => b.touched).filter((t) => t.change.says === n).flatMap((t) => t.uses).map((u) => [`${u.file}:${u.line}`, u]));
      const uses = [...at.values()].sort((a, b) => byName(a.file, b.file) || a.line - b.line);
      if (uses.length || unread) out.get(n).push({ product: p.name, uses: uses.map(({ file, line }) => ({ file, line })), places: placesText(uses), ...(unread ? { unread } : {}) });
    }
  }
  return { byToken: out, products: products.length };
}

// ── The tokens of a deprecated component ───────────────────────────────────────────────────────────────────────────
const wordsKey = (n) => String(n).replace(/^--/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ');
// contracts: { name: contract }. A token a contract names is the file's of the same words, else the one file token whose
// name ends with them (a file may put the system's name first). usedIn(name) → whether the system's code uses the token
// outside the deprecated components' own files. → [{ token, component, at }]
export function onlyOfDeprecated({ contracts = {}, now, usedIn = () => false }) {
  const keys = new Map([...now.tokens.keys()].map((n) => [n, wordsKey(n)])), exact = new Map([...keys].map(([n, k]) => [k, n]));
  const named = (t) => { const k = wordsKey(t), ends = exact.has(k) ? [exact.get(k)] : [...keys].filter(([, x]) => x.endsWith(` ${k}`)).map(([n]) => n); return ends.length === 1 ? ends[0] : null; };
  const by = new Map();
  for (const [name, c] of Object.entries(contracts)) {
    const said = [...(c?.tokens?.used ?? []), ...[...JSON.stringify([c?.anatomy ?? {}, c?.states ?? [], c?.variants ?? []]).matchAll(/\{([^{}"\s]+)\}/g)].map((m) => m[1])];
    for (const t of new Set(said.map(named).filter(Boolean))) by.set(t, [...(by.get(t) ?? []), name]);
  }
  const dead = (n) => contracts[n]?.status?.state === 'deprecated', marked = (t) => now.tokens.get(t)?.some((x) => x.deprecated);
  const mine = new Map([...by].filter(([t, cs]) => cs.every(dead) && !marked(t) && !usedIn(t)));
  // A token another one points at goes only when that one goes too, or is already on its way.
  for (let left = true; left;) { left = false; for (const t of [...mine.keys()]) if ([...(now.refs.get(t) ?? [])].some((r) => !mine.has(r) && !marked(r))) { mine.delete(t); left = true; } }
  return [...mine].map(([token, cs]) => ({ token, components: [...cs].sort(byName), at: now.tokens.get(token)[0] })).sort((a, b) => byName(a.token, b.token));
}

async function deprecatedOffers(ROOT, cfg, now, tokenFiles, spec) {
  const dir = resolve(ROOT, cfg.contracts?.out ?? 'contracts'), contracts = {};
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.contract.json')).sort(byName)) { const c = json(readFileSync(join(dir, f), 'utf8')); if (c) contracts[f.replace(/\.contract\.json$/, '')] = c; }
  const dead = Object.keys(contracts).filter((n) => contracts[n]?.status?.state === 'deprecated');
  if (!dead.length) return [];
  const { sourceFiles } = await import('./code-roots.mjs'), { codeComponents } = await import('./component-source.mjs');
  const key = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, ''), gone = new Set(dead.map(key)), own = ownFiles(ROOT, cfg);
  const theirs = new Set([...Object.entries(cfg.componentFiles ?? {}), ...codeComponents(ROOT, cfg).map((k) => [k.name, k.file])].filter(([n]) => gone.has(key(n))).map(([, f]) => slashed(relative(ROOT, resolve(ROOT, f)))));
  const isTheirs = (f) => theirs.has(f) || gone.has(key(f.split('/').pop().replace(/\..*$/, '')));
  const code = sourceFiles(ROOT, cfg).filter((f) => own(f.file) && !tokenFiles.some((t) => t.file === f.file) && !isTheirs(f.file)).map((f) => f.text).join('\n');
  const usedIn = (t) => writtenAs(t, spec).some((w) => (w.startsWith('--') ? new RegExp(`var\\(\\s*${escape(w)}(?![\\w-])`) : new RegExp(`(^|[^\\w-])${escape(w)}(?![\\w-])`)).test(code));
  return onlyOfDeprecated({ contracts, now, usedIn }).map(({ token, components, at }) => ({ kind: 'token-of-deprecated', level: 'advice', token, file: at.file, line: at.line,
    says: `is used by ${list(components)} alone, which ${components.length === 1 ? 'is' : 'are'} deprecated`, todo: 'Mark it deprecated too, so it leaves with its component' }));
}

// ── The project ────────────────────────────────────────────────────────────────────────────────────────────────────
// What a kept decision names a finding by: the token and what it is, and the release, so one kept once excuses no other.
export const keptWhat = (f) => `${f.token} ${f.says}`;

// state: 'compared' (every file read), 'partial' (a file of either side could not be read), 'no-release', 'no-tokens'.
export async function tokenRemovals(ROOT, cfg = {}, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const git_ = reader(ROOT), { from, files } = filesNow(ROOT, cfg, git_), spec = resolveNamingSpec(cfg), stated = keptFor(cfg.deprecatedFor);
  const none = (state, why, extra = {}) => ({ state, why, release: null, files: files.map((f) => f.file), findings: [], held: [], advice: [], kept: [], ...extra });
  const now = tokenSet(files);
  const tagged = git_ ? releaseTags(git_.refs(), packagesOf(ROOT, files)) : { tags: [], why: 'this folder is no git checkout' };
  let tags = tagged.tags, before = null, held = [], why = tagged.why ?? null;
  if (from && tags.length) {
    held = filesAt(ROOT, cfg, git_, tags[0].commit, from, files);
    // The release's own commit, with nothing changed since: what that release did is what there is to look at.
    const text = (fs) => JSON.stringify([...fs].sort((a, b) => byName(a.file, b.file)).map((f) => [f.file, f.text.replace(/\r\n/g, '\n')]));
    if (tags[0].commit === git_.head() && text(held) === text(files)) {
      const only = tags[0].version;
      tags = tags.slice(1);
      held = tags.length ? filesAt(ROOT, cfg, git_, tags[0].commit, from, files) : [];
      if (!tags.length) why = `${only} is its first release`;
    }
  }
  if (!from) {
    const left = tags.length ? filesAt(ROOT, cfg, git_, tags[0].commit, 'files', []) : [];
    return none('no-tokens', left.length ? `${tags[0].version} held ${count(left.length, 'token file')} (${list(left.map((f) => f.file))}) and none is found now` : 'no token file is found: name them in paths.tokenFiles, or the theme\'s stylesheet in paths.themeCSS');
  }
  const release = tags[0] ?? null;
  if (release && !held.length) why = `${release.version} holds no ${from === 'theme' ? 'theme stylesheet' : 'token file'} to compare with`;
  if (release && held.length) before = tokenSet(held);
  if (before && !before.tokens.size) { why = `no token could be read in ${release.version}`; before = null; }

  let figma = new Set(), told = () => false, early = () => null, everHeld = () => false;
  if (before) {
    // What Figma said of a token in that release, by the names the code gives it.
    const [snap] = git_.read(release.commit, [slashed(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')]);
    for (const [n, m] of Object.entries((snap && json(snap.text)?.tokenMeta) || {})) if (m?.deprecated === true || parseStatusTags(m?.description).state === 'deprecated') for (const w of [n.split('/').join('.'), tokenToVar(n, spec), tokenToVar(n, spec, { raw: true })]) figma.add(w);
    let words = null;
    told = (n) => { words ??= wordsSince(ROOT, git_, release.commit, files); return [...writtenAs(n, spec), n.split('.').join('/')].some((w) => new RegExp(`(^|[^\\w.-])${escape(w)}(?![\\w-]|\\.\\w)`).test(words)); };
    const older = new Map([[release.tag, before]]), setAt = (t) => { if (!older.has(t.tag)) older.set(t.tag, tokenSet(filesAt(ROOT, cfg, git_, t.commit, from, files))); return older.get(t.tag); };
    everHeld = (n) => tags.slice(1, 31).some((t) => setAt(t).tokens.has(n));
    const said = systemVersion(ROOT, cfg), next = said && compareVersions(said, release.version) > 0 ? said : null;
    early = (n, text) => {
      const since = [];
      if (stated && !stated.error) for (const t of tags) { const is = setAt(t).tokens.get(n); if (t !== release && !(is?.length && is.every((x) => x.deprecated))) break; since.unshift(t); }
      return tooEarly({ since: since.length ? since : [release], next, stated, why: text, today });
    };
  }
  let findings = compareTokens({ before, now, release, figma, early, told, everHeld });
  if (findings.length) {
    const uses = usesIn(ROOT, cfg, [...new Set(findings.filter((f) => /^token-removed/.test(f.kind)).map((f) => f.token))], spec);
    findings = findings.map((f) => (/^token-removed/.test(f.kind) ? { ...f, was: true, products: uses.byToken.get(f.token), read: uses.products } : f));
  }
  try { findings.push(...await deprecatedOffers(ROOT, cfg, now, files, spec)); } catch { /* no contract to read */ }
  noteFired('token-removals.mjs', findings, { kinds: before ? REMOVAL_KINDS : ['token-deprecated-one-mode', 'token-of-deprecated'] });

  const { readKept, keptKey } = await import('./kept.mjs'), byKey = new Map(readKept(ROOT).filter((d) => d.check === KEPT_CHECK).map((d) => [d.key, d]));
  const kept = [], open = [];
  for (const f of findings) { const d = byKey.get(keptKey(`${KEPT_CHECK} :: ${keptWhat(f)}`)); if (d) kept.push({ ...f, reason: d.reason, by: d.by ?? null }); else open.push(f); }
  const unread = [...(before?.unread ?? []).map((u) => ({ ...u, release: release.version })), ...now.unread];
  return { state: !before ? 'no-release' : unread.length || stated?.error ? 'partial' : 'compared', ...(before ? {} : { why: why ?? 'it has no earlier release' }), ...(stated?.error ? { settingWhy: stated.error } : {}),
    release: release ? { version: release.version, tag: release.tag, at: release.at } : null, files: files.map((f) => f.file), tokens: now.tokens.size, unread,
    findings: open, held: open.filter((f) => f.level === 'error'), advice: open.filter((f) => f.level === 'advice'), kept };
}

// ── What a run prints ──────────────────────────────────────────────────────────────────────────────────────────────
export function removalLines(r, { top = Infinity } = {}) {
  const out = [], v = r.release?.version;
  if (r.state === 'no-tokens') return [`Tokens against the last release: not compared, since ${r.why}.`];
  if (r.state === 'no-release') out.push(`Tokens against the last release: not compared, since ${r.why}. A token removed without warning would not be found${/no version tag|no git/.test(r.why) ? ': tag each release (v1.2.0), and in CI fetch the tags with the whole history' : ''}.`);
  for (const u of r.unread ?? []) out.push(`! ${u.file}${u.release ? ` in ${u.release}` : `:${u.line}`} could not be read (${u.why}), so its tokens were not compared.`);
  if (r.settingWhy) out.push(`! ${r.settingWhy}. Until then no removal is held to a time.`);
  if (r.held.length) out.push(`❌ ${count(r.held.length, 'token change')} held${v ? ` against ${v}` : ''}:`);
  else if (r.state === 'compared') out.push(`✅ No token was removed or changed without warning since ${v} (${count(r.tokens, 'token')} now).`);
  else if (r.state === 'partial') out.push(`Nothing held against ${v} in what could be read.`);
  // What to do is the same for every token of a kind, so it is said once, under the last of them.
  const shown = r.held.slice(0, top);
  shown.forEach((f, i) => {
    out.push(`  ✗ ${f.token} ${f.says} (${f.file}:${f.line}${f.was ? ` in ${v}` : ''})`);
    if (f.was) {
      const using = f.products.filter((p) => p.uses.length), blind = new Map();
      for (const p of using) out.push(`      ${p.product} still uses it in ${count(p.uses.length, 'place')}: ${p.places}`);
      if (!f.read) out.push('      No product is set up, so who uses it is not known.');
      else if (!f.products.length) out.push(`      ${f.read === 1 ? 'The one product read does not use it' : `None of the ${f.read} products read uses it`}.`);
      for (const p of f.products.filter((x) => x.unread)) blind.set(p.unread, [...(blind.get(p.unread) ?? []), p.product]);
      for (const [why, names] of blind) out.push(`      Could not tell for ${list(names, 5)}: ${why}.`);
    }
    if (shown[i + 1]?.kind !== f.kind) out.push(`    ${f.todo}.`);
  });
  if (r.held.length > top) out.push(`  and ${r.held.length - top} more`);
  if (r.advice.length) {
    out.push(`${count(r.advice.length, 'token')} to deprecate with ${r.advice.length === 1 ? 'its' : 'their'} component (advice):`);
    for (const f of r.advice.slice(0, top)) out.push(`  • ${f.token} ${f.says} (${f.file}:${f.line}). ${f.todo}.`);
    if (r.advice.length > top) out.push(`  and ${r.advice.length - top} more`);
  }
  if (r.kept.length) out.push(`✋ ${count(r.kept.length, 'token change')} kept on purpose: ${list(r.kept.map((k) => `${k.token} (${k.reason})`))}`);
  return out;
}
