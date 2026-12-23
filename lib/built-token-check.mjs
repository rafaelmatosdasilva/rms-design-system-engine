// built-token-check.mjs - the token files a build writes, built again from their source and compared, line by line.
//
// A team's build turns its token source (DTCG files, or the older Style Dictionary shape with `value`) into files for
// each platform: CSS custom properties, SCSS or Less variables, JSON. Those files are often in the repository, and a
// fix made in one looks right until the next build writes the source's value back over it. So each value a built file
// holds is matched to the source token it was built from (by its name, whatever prefix the build put before it) and
// the two are compared as values, not as text: #0066FF and rgb(0 102 255) are one colour, 1rem and 16px one size. A
// difference is said with the built file, its line, the value written there, the value the source gives and the source
// file and line to change instead.
//
// Which files are built: the ones `paths.builtTokenFiles` names, else every file a Style Dictionary configuration
// writes (its buildPath and destination), and every CSS, SCSS or Less file whose first lines say it was generated
// ("Do not edit directly", "auto-generated", "@generated"). In a git repository only the files it tracks are read,
// since an untracked build output is nobody's edit. The engine's own exports are left out: the export run keeps their
// checksums and refuses to write over one changed by hand (token-export-run.mjs).
//
// What is left alone, as nothing a person can be told for sure: a name that matches no source token (or several that
// disagree on what it is), a value the build computed (a reference inside arithmetic, a composite such as a
// typography), and a value that equals the source in any of its files, since a theme's file gives a mode's value.
//
//   BUILT_KINDS
//   builtValuesOf(file, text)            → [{ name, value, line }] every value a CSS, SCSS, Less or JSON file declares
//   sourceTokensOf(files)                → [{ path, type, raw, file, line }] for [{ file, text }] token source files
//   builtTokenFindings(built, sources)   → [{ kind, level, file, line, token, path, written, source, sourceFile,
//                                           sourceLine, says }] for built [{ file, text, listed? }] and source files
//   builtFilesOf(ROOT, cfg)              → { built: [{ file, text, listed }], sources: [{ file, text }] }
//   builtTokenCheck(ROOT, cfg)           → { files, sources, findings }
//   builtTokenLines(result, { top, each }) → the lines a run prints
//   valuesDiffer(theirs, ours, file)     → [{ name, line, written, wanted }] values one file holds unlike another
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, resolve, dirname, extname, basename } from 'node:path';
import { codeRoots } from './code-roots.mjs';
import { madeIn } from './made-pages.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';
import { colorValue, tokenText } from './dtcg.mjs';
import { readJsonLines, tokenFilesOf } from './token-file-check.mjs';
import { EXPORT_MARK } from './token-exports.mjs';
import { OUT_DIR } from './names.mjs';

export const BUILT_KINDS = ['built-token-edited'];

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const dotted = (path) => path.join('.');
const show = (v) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 60 ? `${s.slice(0, 57)}…` : s; };
const STYLE = new Set(['.css', '.scss', '.less']);

// ── Names: the words of a name, so --acme-color-primary, $color-primary, colorPrimary and color.primary meet ─────────
const words = (name) => String(name).replace(/^(--|\$|@)/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());
const keyOf = (ws) => ws.join('');

// ── Values compared as values ─────────────────────────────────────────────────────────────────────────────────────
const num = (n) => String(Math.round(Number(n) * 1000) / 1000);
function colourKey(v) {
  const text = plain(v) ? tokenText(v) : v;
  if (typeof text !== 'string') return null;
  const c = colorValue(text.trim());
  if (!plain(c) || !Array.isArray(c.components)) return null;
  return `rgb(${c.components.map((x) => Math.round(x * 255)).join(',')}/${num(c.alpha ?? 1)})`;
}
function sizeKey(v, units = { px: 1, rem: 16, em: 16 }) {
  if (plain(v) && typeof v.value === 'number' && typeof v.unit === 'string') return units[v.unit] != null ? `${num(v.value * units[v.unit])}` : `${num(v.value)}${v.unit}`;
  if (typeof v === 'number') return v === 0 ? '0' : null;
  const m = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(String(v ?? '').trim());
  if (!m) return null;
  const u = m[2].toLowerCase();
  if (!u) return Number(m[1]) === 0 ? '0' : null;
  return units[u] != null ? `${num(Number(m[1]) * units[u])}` : `${num(m[1])}${u}`;
}
const timeKey = (v) => sizeKey(v, { ms: 1, s: 1000 });
const familyKey = (v) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((f) => String(f).trim().replace(/^["']|["']$/g, '').toLowerCase()).filter(Boolean).join(',');
function bezierKey(v) {
  const list = Array.isArray(v) ? v : (/^cubic-bezier\(([^)]*)\)$/i.exec(String(v ?? '').trim())?.[1] ?? '').split(',');
  return list.length === 4 && list.every((n) => String(n).trim() !== '' && Number.isFinite(Number(n))) ? `cb(${list.map(num).join(',')})` : null;
}
const textKey = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').toLowerCase() : null);

// The type a value is compared as: its own, else what its source value looks like. A composite is never compared.
function kindOf(type, raw) {
  if (['color', 'dimension', 'duration', 'number', 'fontWeight', 'fontFamily', 'cubicBezier'].includes(type)) return type;
  if (type) return ['string', 'text', 'other', 'opacity', 'lineHeight', 'letterSpacing', 'fontSize', 'spacing', 'sizing', 'borderRadius', 'borderWidth', 'fontSizes', 'fontWeights', 'fontFamilies', 'lineHeights', 'paragraphSpacing'].includes(type) ? 'loose' : null;
  if (plain(raw) && 'colorSpace' in raw) return 'color';
  if (plain(raw) && typeof raw.value === 'number') return ['ms', 's'].includes(raw.unit) ? 'duration' : 'dimension';
  if (typeof raw === 'number') return 'number';
  if (Array.isArray(raw)) return raw.length === 4 && raw.every((n) => typeof n === 'number') ? 'cubicBezier' : null;
  return typeof raw === 'string' ? 'loose' : null;
}
// → a key two values share when they are the same value, or null when this value cannot be compared as that type.
function valueKey(kind, v) {
  if (kind === 'color') return colourKey(v);
  if (kind === 'dimension') return sizeKey(v);
  if (kind === 'duration') return timeKey(v);
  if (kind === 'number' || kind === 'fontWeight') return typeof v === 'number' || /^-?\d*\.?\d+$/.test(String(v ?? '').trim()) ? num(v) : textKey(v);
  if (kind === 'fontFamily') return familyKey(v);
  if (kind === 'cubicBezier') return bezierKey(v);
  if (kind === 'loose') return colourKey(v) ?? sizeKey(v) ?? bezierKey(v) ?? textKey(v);
  return null;
}
const sourceText = (v) => { const t = tokenText(v); return typeof t === 'string' || typeof t === 'number' ? String(t) : show(t); };

// ── A built file's values ─────────────────────────────────────────────────────────────────────────────────────────
// Comments blanked with their line breaks kept, so every index still gives its line.
const blank = (s) => s.replace(/[^\n]/g, ' ');
const uncomment = (text, slashes) => { let t = text.replace(/\/\*[\s\S]*?\*\//g, blank); if (slashes) t = t.replace(/(^|[^:"'])\/\/[^\n]*/g, (m, a) => a + blank(m.slice(a.length))); return t; };
const lineAt = (text, i) => { let n = 1; for (let k = 0; k < i; k++) if (text.charCodeAt(k) === 10) n++; return n; };

export function builtValuesOf(file, text) {
  const ext = extname(file).toLowerCase(), out = [];
  if (ext === '.json') {
    const r = readJsonLines(text);
    if (r.error) return out;
    const walk = (node, path) => {
      if (!plain(node)) { if (path.length && node !== null && typeof node !== 'boolean') out.push({ name: dotted(path), path, value: node, line: r.lineOf(path) }); return; }
      const own = '$value' in node ? '$value' : 'value' in node && !plain(node.value) ? 'value' : null;
      if (own) { out.push({ name: dotted(path), path, value: node[own], line: r.lineOf([...path, own]) }); return; }
      for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) walk(v, [...path, k]);
    };
    walk(r.value, []);
    return out;
  }
  if (!STYLE.has(ext)) return out;
  const src = uncomment(String(text ?? ''), ext !== '.css');
  const decl = ext === '.css' ? /(--[A-Za-z0-9_-]+)\s*:\s*([^;{}]+?)\s*(?=;|})/g : /(--[A-Za-z0-9_-]+|[$@][A-Za-z0-9_-]+)\s*:\s*([^;{}]+?)\s*(?=;|})/g;
  for (const m of src.matchAll(decl)) {
    const value = m[2].replace(/\s*!(?:default|global|important)\b/gi, '').trim();
    if (value) out.push({ name: m[1], value, line: lineAt(src, m.index) });
  }
  return out;
}

// A built value that only names another of the file's own (var(--x), $x, @x) is that one's value, marked aliased.
function resolveBuilt(values) {
  const first = new Map();
  for (const v of values) if (!first.has(v.name)) first.set(v.name, v);
  const ref = (s) => (typeof s === 'string' ? (/^var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,[^)]*)?\)$/.exec(s.trim()) ?? /^([$@][A-Za-z0-9_-]+)$/.exec(s.trim()))?.[1] : null);
  return values.map((v) => {
    let value = v.value, seen = new Set();
    for (let r = ref(value); r && !seen.has(r) && first.has(r); r = ref(value)) { seen.add(r); value = first.get(r).value; }
    return ref(value) ? null : { ...v, value, aliased: seen.size > 0 };
  }).filter(Boolean);
}

// ── The source's tokens ───────────────────────────────────────────────────────────────────────────────────────────
// DTCG's $value, or the older shape's `value` in a file that has no $value at all.
export function sourceTokensOf(files) {
  const out = [];
  for (const f of files) {
    const r = readJsonLines(f.text);
    if (r.error || !plain(r.value)) continue;
    const dtcg = String(f.text).includes('"$value"');
    const walk = (node, path, type) => {
      if (!plain(node)) return;
      const t = (dtcg ? node.$type : node.type ?? node.$type) ?? type;
      const own = dtcg ? '$value' : 'value';
      if (own in node && (dtcg || !plain(node.value) || 'colorSpace' in node.value || 'unit' in node.value)) {
        out.push({ path, type: typeof t === 'string' ? t : null, raw: node[own], file: f.file, line: r.lineOf([...path, own]) });
        return;
      }
      for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) walk(v, [...path, k], typeof t === 'string' ? t : type);
    };
    walk(r.value, [], null);
  }
  return out;
}

// Each source token's value with its references followed: the same file's token first, else any file's. A reference
// inside other text (arithmetic) cannot be followed, and that token is not compared.
function resolvedSources(tokens) {
  const byPath = new Map();
  for (const t of tokens) { const k = dotted(t.path); byPath.set(k, [...(byPath.get(k) ?? []), t]); }
  const refOf = (v) => (typeof v === 'string' ? /^\{([^{}]+)\}$/.exec(v.trim())?.[1] : null);
  const follow = (t, depth = 0) => {
    const r = refOf(t.raw);
    if (!r) return typeof t.raw === 'string' && /\{[^{}]+\}/.test(t.raw) ? null : t;
    const there = depth < 20 ? byPath.get(r) : null;
    return there ? follow(there.find((x) => x.file === t.file) ?? there[0], depth + 1) : null;
  };
  return tokens.map((t) => { const end = follow(t); return end ? { ...t, value: end.raw, type: t.type ?? end.type } : null; }).filter(Boolean);
}

// ── Built against source ──────────────────────────────────────────────────────────────────────────────────────────
export function builtTokenFindings(built = [], sourceFiles = []) {
  const sources = resolvedSources(sourceTokensOf(sourceFiles));
  const byKey = new Map();
  for (const s of sources) { const k = keyOf(s.path.flatMap(words)); byKey.set(k, [...(byKey.get(k) ?? []), s]); }
  const out = [];
  for (const f of built) {
    const values = resolveBuilt(builtValuesOf(f.file, f.text));
    if (!values.length) continue;
    // The prefix the build put before every name (none, or one or two words), as most of the file's names say it.
    const at = (v, n) => byKey.get(keyOf((v.path ? v.path.flatMap(words) : words(v.name)).slice(n)));
    let best = 0, most = -1;
    for (let n = 0; n <= 2; n++) { const c = values.filter((v) => at(v, n)).length; if (c > most) { most = c; best = n; } }
    if (!most || (!f.listed && most * 2 < values.length)) continue;
    for (const v of values) {
      const list = at(v, best);
      if (!list) continue;
      const paths = new Set(list.map((s) => dotted(s.path)));
      if (paths.size > 1) continue;
      // An alias built as an alias: the token it names is compared on its own line, and said there once.
      if (v.aliased && list.every((s) => typeof s.raw === 'string' && /^\{[^{}]+\}$/.test(s.raw.trim()))) continue;
      const kind = kindOf(list[0].type, list[0].value);
      const wanted = list.map((s) => valueKey(kind, s.value));
      const written = valueKey(kind, v.value);
      if (written == null || wanted.some((w) => w == null) || wanted.includes(written)) continue;
      const s = list[0];
      const said = [...new Set(list.map((x) => sourceText(x.value)))];
      const gives = said.length === 1 ? said[0] : `${said.slice(0, -1).join(', ')} or ${said.at(-1)}`;
      const name = v.path ? dotted(v.path) : v.name;
      out.push({ kind: 'built-token-edited', level: 'error', file: f.file, line: v.line, token: name, path: dotted(s.path),
        written: String(typeof v.value === 'string' ? v.value : JSON.stringify(v.value)), source: gives, sourceFile: s.file, sourceLine: s.line,
        says: `holds ${show(v.value)}, and its source {${dotted(s.path)}} gives ${gives}: the next build writes that back over it. Change it in ${s.file}, line ${s.line}, and build again` });
    }
  }
  noteFired('built-token-check.mjs', out, { kinds: BUILT_KINDS });
  return out;
}

// ── Which files are built, and from what ─────────────────────────────────────────────────────────────────────────
const SKIP = new Set(['node_modules', 'coverage', 'storybook-static', 'vendor', '.git']);
const GENERATED = /do not edit|auto-?generated|@generated|generated (?:by|from|automatically|file)|this file (?:is|was) generated/i;
const SD_CONFIG = /^(?:sd|style-?dictionary|tokens?)(?:[.-]config)?\.(?:json|[cm]?js|ts)$|^config\.json$/i;

// Strings in a configuration, each with where it starts, under one property name (buildPath: 'x', "destination": "y").
const stringsOf = (text, prop) => [...String(text).matchAll(new RegExp(`["']?${prop}["']?\\s*:\\s*(?:\\[([^\\]]*)\\]|["'\`]([^"'\`]+)["'\`])`, 'g'))]
  .map((m) => ({ at: m.index, list: m[1] != null ? [...m[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((x) => x[1]) : [m[2]] }));
const globRe = (g) => new RegExp(`^${g.replace(/^\.\//, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002')
  .replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0001/g, '(?:.*/)?').replace(/\u0002/g, '.*')}$`);

function walkFiles(dir, depth, found, own) {
  if (depth > 8 || found.length >= 4000) return;
  let names; try { names = readdirSync(dir); } catch { return; }
  const made = madeIn(dir, names);
  for (const n of names) {
    if (SKIP.has(n) || n.startsWith('.') || made.has(n)) continue;
    const abs = join(dir, n);
    if (own.has(abs)) continue;
    let st; try { st = statSync(abs); } catch { continue; }
    if (st.isDirectory()) walkFiles(abs, depth + 1, found, own);
    else if (st.size <= 2 * 1024 * 1024) found.push(abs);
  }
}
const tracked = (root) => { try { return new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean).map((f) => resolve(root, f))); } catch { return null; } };

export function builtFilesOf(ROOT, cfg = {}) {
  const read = (abs) => { try { return readFileSync(abs, 'utf8'); } catch { return null; } };
  const rel = (abs) => slashed(relative(ROOT, abs));
  const own = new Set([resolve(ROOT, OUT_DIR), resolve(ROOT, cfg?.contracts?.out ?? 'contracts')]);
  const sources = new Map(tokenFilesOf(ROOT, cfg).map((f) => [resolve(ROOT, f.file), f]));
  const built = new Map();
  const add = (abs, listed) => {
    if (built.has(abs) || sources.has(abs) || !existsSync(abs)) return;
    const text = read(abs);
    if (text == null || text.includes(EXPORT_MARK)) return;
    built.set(abs, { file: rel(abs), text, listed });
  };
  const listed = [cfg?.paths?.builtTokenFiles ?? []].flat().filter(Boolean);
  if (listed.length) for (const f of listed) add(resolve(ROOT, f), true);
  else {
    for (const root of codeRoots(ROOT, cfg)) {
      const files = [];
      walkFiles(root, 0, files, own);
      const mine = tracked(root);
      const kept = (abs) => !mine || mine.has(abs);
      // What a Style Dictionary configuration says it writes, and the source it reads.
      for (const abs of files.filter((a) => SD_CONFIG.test(basename(a)) && relative(root, a).split(/[\\/]/).length <= 3)) {
        const text = read(abs);
        if (!text || !/buildPath/.test(text)) continue;
        const base = dirname(abs);
        const paths = stringsOf(text, 'buildPath'), dests = stringsOf(text, 'destination');
        for (const d of dests) {
          const bp = [...paths].reverse().find((p) => p.at < d.at)?.list[0] ?? '';
          const at = resolve(base, bp, d.list[0]);
          if (kept(at) && [...STYLE, '.json'].includes(extname(at).toLowerCase())) { sources.delete(at); add(at, true); }
        }
        for (const g of stringsOf(text, 'source').flatMap((s) => s.list).filter((g) => /\.json$/i.test(g))) {
          const re = globRe(g);
          for (const a of files) if (re.test(slashed(relative(base, a))) && !sources.has(a) && !built.has(a)) { const t = read(a); if (t) sources.set(a, { file: rel(a), text: t }); }
        }
      }
      // A stylesheet that says it was generated.
      for (const abs of files) {
        if (!STYLE.has(extname(abs).toLowerCase()) || built.has(abs) || !kept(abs)) continue;
        const text = read(abs);
        if (text && GENERATED.test(text.slice(0, 600))) add(abs, false);
      }
    }
  }
  const byName = (a, b) => a.file.localeCompare(b.file);
  return { built: [...built.values()].sort(byName), sources: [...sources.values()].sort(byName) };
}

export function builtTokenCheck(ROOT, cfg = {}) {
  const { built, sources } = builtFilesOf(ROOT, cfg);
  const findings = built.length && sources.length ? builtTokenFindings(built, sources) : [];
  return { files: built.map((f) => f.file), sources: sources.map((f) => f.file), findings };
}

export function builtTokenLines(r, { top = 10, each = 8 } = {}) {
  if (!r.files.length || !r.sources.length) return [];
  if (!r.findings.length) return [`✅ ${r.files.length === 1 ? 'The built token file holds' : `All ${r.files.length} built token files hold`} what their source gives.`];
  const byFile = new Map();
  for (const x of r.findings) byFile.set(x.file, [...(byFile.get(x.file) ?? []), x]);
  const n = r.findings.length;
  const out = [`Built token files edited by hand: ${n} value${n === 1 ? '' : 's'} the next build will erase, in ${byFile.size} of ${r.files.length} file${r.files.length === 1 ? '' : 's'}`];
  for (const [file, list] of [...byFile].slice(0, top)) {
    out.push(`  ${file}`);
    for (const x of list.slice(0, each)) out.push(`    ✗ line ${x.line}, ${x.token} ${x.says}`);
    if (list.length > each) out.push(`    and ${list.length - each} more`);
  }
  if (byFile.size > top) out.push(`  and ${byFile.size - top} more file${byFile.size - top === 1 ? '' : 's'}`);
  return out;
}

// ── One file against another of the same shape: what the export run says of a file changed by hand ───────────────
export function valuesDiffer(theirs, ours, file) {
  // Each name by its place among the declarations of that name (a mode's block says it again), so a mode meets its own.
  const nth = (list) => { const seen = new Map(); return list.map((v) => { const n = seen.get(v.name) ?? 0; seen.set(v.name, n + 1); return [`${v.name}\u0000${n}`, v]; }); };
  const mine = new Map(nth(resolveBuilt(builtValuesOf(file, ours))));
  const out = [];
  for (const [k, v] of nth(resolveBuilt(builtValuesOf(file, theirs)))) {
    const o = mine.get(k);
    if (!o) continue;
    const kind = kindOf(null, o.value);
    const a = valueKey(kind, v.value), b = valueKey(kind, o.value);
    if (a !== b) out.push({ name: v.name, line: v.line, written: sourceText(v.value), wanted: sourceText(o.value) });
  }
  return out;
}
