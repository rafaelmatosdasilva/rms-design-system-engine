// token-export-run.mjs - the tokens straight out of a Figma file, in the formats asked for, with no project.
//
//   rms-design-system-engine --export-tokens <Figma link> --as <format>[,<format>…]|all
//
// One is for the control center: theme, the DTCG file with what each of the Figma file's own themes sets (its extended
// collections, figma-brands.mjs), which New theme, From a Figma file, opens in the theme editor (theme-from-file.mjs).
//
// One format needs the project: own, the project's own token files with Figma's values in them (own-format-files.mjs),
// written under own/ so it never stands beside another tokens.css.
//
// Everything a project would hold is made here in memory: no ds-config.json, no package.json, no git. Figma is read
// the way every other command reads it (figma-cli, else Figma Console MCP, else the Figma tool of the agent's session,
// in the checked chunks of figma-capture.mjs), into the engine's own folder inside the output folder, never into a
// project's snapshots. The variables become the one DTCG dictionary every export is written from
// (token-exports.mjs fromVariables), and each format is a view of it, so a token is spelled and valued alike in all.
//
// What it never does: write over a file it did not write. A file in the output folder that no export made, or one
// changed by hand since, stops the run and is named, so a person's own tokens.css is never lost to an export.
//
//   FORMATS, ALL, formatsAsked(text)  → { formats, unknown }
//   exportTokens({ link, as, cwd, out, from, … }) → { ok, lines, files, counts, findings } (findings: export-check.mjs) | { ok: false, error } |
//                                                   { ok: false, next: [...] } (the Figma tool reads a chunk first)
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { slashed } from './shown-path.mjs';
import { figmaFileKeyOf } from './figma-link.mjs';
import { NS, pathOf, fromVariables, styleDictionary, tokensStudio, wordpressFiles, cssVariables, scssVariables, stylesheetModel, sheetNotes, leaves, withOtherModes, modesOf, dtcgFile, valueNote } from './token-exports.mjs';
import { exportFindings, findingLines } from './export-check.mjs';
import { valuesDiffer } from './built-token-check.mjs';
import { brandsCaptureScript, brandsSnapshot, readBrandsWith, brandList } from './figma-brands.mjs';

// Each format by the word people ask for it with, the files it writes and what it is. The words people also use for
// one (dtcg for json, sd, studio, wp) are kept apart so the list the run says stays short.
export const FORMATS = {
  own: { files: ['own/…'], said: "the project's own token files, in the format they are in" },
  css: { files: ['tokens.css'], said: 'CSS custom properties' },
  scss: { files: ['_tokens.scss'], said: 'SCSS variables' },
  json: { files: ['tokens.json'], said: 'W3C DTCG JSON' },
  'style-dictionary': { files: ['style-dictionary.json'], said: 'Style Dictionary' },
  'tokens-studio': { files: ['tokens-studio.json'], said: 'Tokens Studio' },
  wordpress: { files: ['wordpress/theme.json'], said: 'a WordPress theme.json' },
  theme: { files: ['theme-tokens.json'], said: "a file the control center's New theme reads, with the themes the Figma file holds" },
};
const ALSO = { project: 'own', ours: 'own', native: 'own',  dtcg: 'json', w3c: 'json', sass: 'scss', sd: 'style-dictionary', styledictionary: 'style-dictionary', studio: 'tokens-studio', tokensstudio: 'tokens-studio', wp: 'wordpress', 'theme.json': 'wordpress' };
// Every format a team's own tools read: theme is the control center's, and is written only when asked for by name.
export const ALL = Object.keys(FORMATS).filter((f) => f !== 'theme');

export function formatsAsked(text) {
  const words = String(text ?? '').toLowerCase().split(/[\s,+|/]+|\band\b/).map((w) => w.trim().replace(/^\./, '')).filter(Boolean);
  if (words.includes('format')) words.splice(words.indexOf('format'), 1);
  if (words.includes('all')) return { formats: [...ALL], unknown: [] };
  const formats = [], unknown = [];
  for (const w of words) {
    const f = FORMATS[w] ? w : ALSO[w] ?? ALSO[w.replace(/[\s_-]+/g, '')] ?? null;
    if (!f) unknown.push(w); else if (!formats.includes(f)) formats.push(f);
  }
  return { formats, unknown };
}

// The file's name as its link says it (figma.com/design/<key>/Acme-Design-System), for the files' own description.
export function fileNameOf(link) {
  const m = /figma\.com\/(?:design|file)\/[a-zA-Z0-9]+\/([^/?#]+)/.exec(String(link ?? ''));
  if (!m || /^branch$/i.test(m[1])) return null;
  try { return decodeURIComponent(m[1]).replace(/-+/g, ' ').trim() || null; } catch { return null; }
}

const KEY = /^[a-zA-Z0-9]{10,}$/;
const sha = (text) => createHash('sha256').update(text).digest('hex');
const json = (x) => JSON.stringify(x, null, 2) + '\n';

// The engine's own folder in the output folder: the chunks Figma answered, the snapshot made of them, and the list
// of files the last export wrote with what each held, which is how a file changed by hand is told apart.
export const workDir = (outDir) => join(outDir, OUT_DIR);
const snapshotRel = join(OUT_DIR, 'export', 'figma-vars.snapshot.json');
const manifestPath = (outDir) => join(workDir(outDir), 'export', 'written.json');
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

// What each theme of the Figma file sets itself, by token and by mode ('' where its collection has one mode alone): only its
// own values, never its parent's, so what opens it keeps the theme it is over.
export function themesOf(snap) {
  const single = new Set((snap?.collections ?? []).filter((c) => (c.modes ?? []).length < 2).flatMap((c) => c.modes ?? [])), several = new Set((snap?.collections ?? []).filter((c) => (c.modes ?? []).length > 1).flatMap((c) => c.modes));
  const said = (v) => (v && typeof v === 'object' ? (!v.alias ? null : v.opacity != null && v.opacity < 100 ? `{${pathOf(v.alias).join('.')}} at ${v.opacity}%` : `{${pathOf(v.alias).join('.')}}`) : typeof v === 'boolean' ? String(v) : v);
  return (snap ? brandList(snap) : []).map((b) => ({ key: b.key, name: b.name, parent: b.parent, tokens: Object.fromEntries(Object.entries(b.ownOverrides).map(([n, by]) => [pathOf(n).join('.'), Object.fromEntries(Object.entries(by).map(([m, v]) => [single.has(m) && !several.has(m) ? '' : m, said(v)]).filter(([, v]) => v != null))]).filter(([n, by]) => n && Object.keys(by).length)) }));
}

// The files of each format asked for, made from one dictionary. → [{ file, text }], lines to say.
export function filesFor(formats, tokens, { name = null, brands = null } = {}) {
  const files = [], lines = [];
  for (const f of formats) {
    if (f === 'css') { const r = cssVariables(tokens); files.push({ file: 'tokens.css', text: r.css, format: f }); if (r.modes.length) lines.push(`   tokens.css switches mode with ${r.modes.map((m) => m.selector).join(', ')}`); }
    if (f === 'scss') { const r = scssVariables(tokens); files.push({ file: '_tokens.scss', text: r.scss, format: f }); if (r.maps.length) lines.push(`   _tokens.scss holds every mode in ${r.maps.join(', ')}`); }
    if (f === 'theme') {
      const d = dtcgFile(tokens).tokens, themes = themesOf(brands);
      files.push({ file: 'theme-tokens.json', text: json(themes.length ? { ...d, $extensions: { ...d.$extensions, [NS]: { ...d.$extensions?.[NS], themes } } } : d), format: f });
      if (themes.length) lines.push(`   theme-tokens.json holds ${themes.length} theme${themes.length === 1 ? '' : 's'} of the file: ${themes.slice(0, 5).map((t) => t.name).join(', ')}${themes.length > 5 ? ', …' : ''}`);
      lines.push('   Open it in the control center: Themes, New theme, From a tokens file.');
    }
    if (f === 'json') {
      const d = dtcgFile(tokens);
      files.push({ file: 'tokens.json', text: json(d.tokens), format: f });
      if (d.kept.length) lines.push(`   ${d.kept.length} boolean variable${d.kept.length === 1 ? ' is' : 's are'} kept under $extensions in tokens.json, since DTCG 2025.10 has no type for them: ${d.kept.slice(0, 4).join(', ')}${d.kept.length > 4 ? ', …' : ''}`);
      if (d.untyped.length) lines.push(`   ${d.untyped.length} token${d.untyped.length === 1 ? ' is' : 's are'} kept under $extensions in tokens.json, since DTCG 2025.10 has no type for a text or for a size in another unit than px and rem: ${d.untyped.slice(0, 4).join(', ')}${d.untyped.length > 4 ? ', …' : ''}`);
    }
    if (f === 'style-dictionary') {
      files.push({ file: 'style-dictionary.json', text: json(styleDictionary(tokens)), format: f });
      const n = withOtherModes(tokens);
      if (n) lines.push(`   ${n} token${n === 1 ? ' has' : 's have'} a value in another mode, which Style Dictionary's file has no place for: ${formats.includes('json') ? 'tokens.json carries them' : 'add json to carry them'}`);
    }
    if (f === 'tokens-studio') files.push({ file: 'tokens-studio.json', text: json(tokensStudio(tokens)), format: f });
    if (f === 'wordpress') {
      const wp = wordpressFiles(tokens, { name });
      files.push({ file: 'wordpress/theme.json', text: json(wp.theme), format: f });
      for (const v of wp.variations) files.push({ file: `wordpress/${v.file}`, text: json(v.theme), format: f });
      lines.push(`   wordpress/: the tokens as presets${wp.variations.length ? `, and a style variation for ${wp.variations.map((v) => v.mode).join(', ')}` : ''}. The components' styles need the design system's code, so they are not in it (rms-design-system-engine --wordpress in the project adds them).`);
    }
  }
  const named = files.some((f) => f.format === 'style-dictionary' || f.format === 'tokens-studio') && valueNote(tokens);
  if (named) lines.push(`   ${named} (${files.filter((f) => f.format === 'style-dictionary' || f.format === 'tokens-studio').map((f) => f.file).join(', ')})`);
  return { files, lines };
}

// What the dictionary holds, said in numbers.
export function countsOf(tokens, dropped = []) {
  let count = 0, aliases = 0;
  const collections = new Set(), modes = new Set();
  for (const { leaf } of leaves(tokens)) {
    count++;
    const ext = leaf.$extensions?.['com.rms.design-system-engine'] ?? {};
    if (ext.collection) collections.add(ext.collection);
    const m = modesOf(leaf);
    if (m) for (const n of Object.keys(m)) modes.add(n);
    if ([leaf.$value, ...Object.values(m ?? {})].some((v) => typeof v === 'string' && /^\{[^}]+\}$/.test(v))) aliases++;
  }
  return { tokens: count, collections: collections.size, modes: [...modes], aliases, dropped: dropped.length };
}

// Which of the files would be written over something the engine did not write. → [{ file, why }]
export function notOurs(outDir, files, manifest = readJson(manifestPath(outDir)) ?? {}) {
  const out = [];
  for (const { file } of files) {
    const at = join(outDir, file);
    if (!existsSync(at)) continue;
    const was = manifest.files?.[file];
    if (!was) out.push({ file, why: 'no export wrote it' });
    else {
      const text = readFileSync(at, 'utf8');
      if (sha(text) === was) continue;
      // Which values were changed, where the file says them (built-token-check.mjs), beside what this export writes.
      const ours = files.find((f) => f.file === file)?.text ?? '';
      const diff = valuesDiffer(text, ours, file).slice(0, 3).map((d) => `line ${d.line}, ${d.name} is ${d.written} where this export writes ${d.wanted}`);
      out.push({ file, why: `it was changed by hand after the last export${diff.length ? `: ${diff.join(' · ')}` : ''}` });
    }
  }
  return out;
}

// The Figma tool of the session reads the variables: the script for each chunk still to read, written to a file, and
// what to do with each. A capture already made into the snapshot starts again from its checksums, so a second export
// reads Figma as it is now, and only the chunks that changed.
export async function chunksToRead(outDir, { fc = null } = {}) {
  fc ??= await import('./figma-capture.mjs');
  const dir = fc.captureDir(outDir);
  mkdirSync(dir, { recursive: true });
  const snap = join(outDir, snapshotRel);
  // Every answer is older than the variables made of them: that capture is done, and Figma is asked what it holds now.
  // Each answer carries the checksums it was read against, so it is their age that says so, not one file's.
  const answers = readdirSync(dir).filter((f) => /^vars-.+\.json$/.test(f)).map((f) => statSync(join(dir, f)).mtimeMs);
  const imported = existsSync(snap) && answers.length && statSync(snap).mtimeMs >= Math.max(...answers);
  const c = fc.readCapture(dir, 'vars');
  if (!c.sums || imported) {
    const file = join(dir, 'vars-sums.js');
    writeFileSync(file, fc.captureScript('vars', 'sums', { dir }));
    return { done: false, dir, scripts: [{ script: file, save: join(dir, 'vars-sums.json') }] };
  }
  if (!c.missing.length) return { done: true, dir, scripts: [] };
  const scripts = c.missing.map((n) => {
    const file = join(dir, `vars-${n}.js`);
    writeFileSync(file, fc.captureScript('vars', n, { dir }));
    return { script: file, save: join(dir, `vars-${n}.json`) };
  });
  return { done: false, dir, scripts, bad: c.bad };
}

// The themes of the file read by the Figma tool of the session: the list of its extended collections, then each one's values
// in parts. → { done, scripts } | { done: true, snap }. Read beside the variables' chunks, and only for the theme format.
const PART = 80;
export async function themesToRead(outDir, { fc = null } = {}) {
  fc ??= await import('./figma-capture.mjs');
  const dir = fc.captureDir(outDir), answer = (n) => { try { return brandsSnapshotPart(readFileSync(join(dir, `themes-${n}.json`), 'utf8')); } catch { return null; } };
  const ask = (n, script) => { mkdirSync(dir, { recursive: true }); const file = join(dir, `themes-${n}.js`); writeFileSync(file, script); return { script: file, save: join(dir, `themes-${n}.json`) }; };
  const list = answer('list');
  if (!Array.isArray(list?.collections)) return { done: false, scripts: [ask('list', brandsCaptureScript())] };
  const parts = [], scripts = [];
  list.collections.forEach((c, i) => {
    for (let from = 0; from < (c.overridden ?? 0); from += PART) { const n = `${i + 1}-${from}`, a = answer(n); if (a?.collection === c.name && a.overrides) parts.push(a); else scripts.push(ask(n, brandsCaptureScript({ collection: c.name, from, count: PART }))); }
  });
  return scripts.length ? { done: false, scripts } : { done: true, snap: brandsSnapshot([list, ...parts]), files: readdirSync(dir).filter((f) => /^themes-.+\.js(on)?$/.test(f)).map((f) => join(dir, f)) };
}
// One answer, as it came: the JSON in it, or in the text the tool wrapped it in.
const brandsSnapshotPart = (text) => { let v = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); if (typeof v === 'string') v = JSON.parse(v); return v; };

// Figma read by figma-cli or Figma Console MCP, when either answers. → { ok, via } | { error } | null (neither: the
// Figma tool of the session reads it).
// figma-cli reads the file in front of its browser: another one there, and the next route is asked (Figma Console MCP, then
// the Figma tool of the session), since both read the file the link names. → { other } when only the last is left.
export async function readWithRunner(cwd, outDir, cfg, { env = process.env, src = null, fc = null, themes = false } = {}) {
  src ??= await import('./figma-source.mjs');
  fc ??= await import('./figma-capture.mjs');
  let runner = await src.figmaRunner(cwd, cfg, { env });
  if (!runner) return null;
  if (runner.error) return { error: runner.error };
  try {
    const inFront = async () => { try { return String(await runner.run('return figma.fileKey ?? null', { fileKey: cfg.figmaFileKey }) ?? '').trim().replace(/^"|"$/g, ''); } catch { return null; } };   // the capture says what is wrong
    const another = (k) => !!k && KEY.test(k) && k !== cfg.figmaFileKey;
    let open = await inFront(); const first = open;
    if (another(open) && src.figmaRouteChoice?.(cfg, env) !== 'figma-cli') {
      runner.close(); const next = runner.via === 'figma-cli' ? await src.figmaRunner(cwd, cfg, { env, cliAnswers: () => false }) : null;
      if (!next || next.error) { runner = { close() {} }; return { other: first }; }
      runner = next; open = await inFront(); if (another(open)) return { other: first };
    }
    if (another(open)) return { error: `Figma has another file open (${open}), not the one the link names (${cfg.figmaFileKey}): open the linked file in Figma and export again` };
    const r = await fc.captureWithFigmaCli(outDir, cfg, { kind: 'vars', run: (code) => runner.run(code, { fileKey: cfg.figmaFileKey }), via: runner.via });
    // The themes are beside the variables: one that did not answer is said, and the variables are still written.
    let brands = null, noThemes = null;
    if (r.ok && themes) try { brands = await readBrandsWith((code) => runner.run(code, { fileKey: cfg.figmaFileKey }), { library: false }); } catch (e) { noThemes = String(e.message).split('\n')[0]; }
    return r.ok ? { ok: true, via: runner.via, brands, noThemes } : { error: `${runner.via} did not read every variable${r.why ? `: ${r.why}` : r.kept ? `: ${r.kept}` : ''}` };
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
  finally { try { runner.close(); } catch { /* already stopped */ } }
}

// The file's name, its version and when that version was saved, from Figma's API (the one call every plan answers), when a
// FIGMA_TOKEN is set. → { name, version, saved } | null, never an error: the stamp then says the file alone.
export async function figmaFile(fileKey, env = process.env, fetchImpl = globalThis.fetch) {
  if (!env.FIGMA_TOKEN || !fileKey) return null;
  try {
    const res = await fetchImpl(`https://api.figma.com/v1/files/${fileKey}?depth=1`, { headers: { 'X-Figma-Token': env.FIGMA_TOKEN }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const j = await res.json();
    return { name: j.name ?? null, version: j.version ?? null, saved: j.lastModified ?? null };
  } catch { return null; }
}

// The key of the Figma file a link names, or null for a link to none.
export const fileKeyOf = (link) => { const k = figmaFileKeyOf(link); return k && KEY.test(k) ? k : null; };

export async function exportTokens({ link = null, as = null, cwd = process.cwd(), out = null, from = null, env = process.env, deps = {} } = {}) {
  const { formats, unknown } = formatsAsked(as);
  const choices = `${ALL.join(', ')} or all`, asTheme = formats.includes('theme');
  if (!as) return { ok: false, error: `say which format: --as ${choices}` };
  if (unknown.length) return { ok: false, error: `${unknown.join(', ')}: not a format the engine writes. It writes ${choices}` };
  const fileKey = link ? figmaFileKeyOf(link) : null;
  if (!from && !(fileKey && KEY.test(fileKey))) return { ok: false, error: link ? `${link} is not a link to a Figma file (figma.com/design/<file>/…)` : 'give the link to the Figma file: --export-tokens <link>' };
  const outDir = resolve(cwd, out ?? 'tokens');
  const cfg = { figmaFileKey: fileKey ?? '', paths: { snapshotVars: snapshotRel } };
  const lines = [];

  // Figma read, unless a snapshot is given.
  let vars, brands = null, read0 = [];
  if (from) {
    vars = readJson(resolve(cwd, from));
    if (!vars) return { ok: false, error: `${from} is not a variables snapshot the engine can read` };
  } else {
    const read = await (deps.readWithRunner ?? readWithRunner)(cwd, outDir, cfg, { env, themes: asTheme });
    if (read?.error) return { ok: false, error: `Figma not read: ${read.error}` };
    if (read?.ok) { lines.push(`Figma read through ${read.via}.`); brands = read.brands ?? null; if (read.noThemes) lines.push(`⚠️  the themes of the file were not read (${read.noThemes}): theme-tokens.json holds its variables alone`); }
    else {
      const c = await (deps.chunksToRead ?? chunksToRead)(outDir);
      if (!c.done) return { ok: false, next: c.scripts, dir: c.dir, bad: c.bad ?? [], fileKey, other: read?.other };
      // Before the variables are made of their chunks, so a run that waits for the themes finds those chunks still good.
      if (asTheme) {
        const t = await (deps.themesToRead ?? themesToRead)(outDir);
        if (!t.done) return { ok: false, next: t.scripts, dir: c.dir, bad: [], fileKey, other: read?.other };
        brands = t.snap; read0 = t.files ?? [];
      }
      const fc = deps.fc ?? await import('./figma-capture.mjs');
      const r = await fc.importCapture(outDir, cfg, { dir: c.dir, source: 'the Figma tool' });
      if (!r.ok) return { ok: false, error: `the chunks Figma answered could not be made into the variables${r.why ? `: ${r.why}` : r.kept ? `: ${r.kept}` : ''}` };
      for (const f of read0) unlinkSync(f);   // read: the next export asks Figma again
      lines.push('Figma read through the Figma tool of this session, in checked chunks.');
    }
    vars = readJson(join(outDir, snapshotRel));
    if (!vars) return { ok: false, error: 'Figma was read, and no variables were saved' };
  }

  const { allVariables } = await import('./control-center-data.mjs');
  const all = allVariables(vars, '', null);
  if (!all.length && !brands?.collections?.length) return { ok: false, error: 'the Figma file has no variables to export (tokens are read from Figma\'s variables)' };
  // Where they came from: the file, and its version and the day it was saved when Figma's API says them (a FIGMA_TOKEN),
  // else the version a saved snapshot recorded. Never today's date: an export of unchanged tokens stays the same file.
  const said = fileKey ? await (deps.figmaFile ?? figmaFile)(fileKey, env) : null;
  const name = said?.name ?? fileNameOf(link);
  const source = fileKey ? { fileKey, name, version: said?.version ?? vars._figmaVersion ?? null, saved: said?.saved ?? null } : null;
  const { tokens, dropped, valued, unread } = fromVariables(all, { name, source });
  const made = filesFor(formats, tokens, { name, brands });
  // The project's own files, where the command runs in the project of that Figma file: nothing is made up for one that
  // has none. Asked for by name it says why it cannot, and in all it is left out with the same line.
  if (formats.includes('own')) {
    const asked = !/\ball\b/i.test(String(as)), cfgOwn = readJson(join(cwd, 'ds-config.json')), theirsToo = cfgOwn && (from || !cfgOwn.figmaFileKey || cfgOwn.figmaFileKey === fileKey);
    const { ownOfFigma, WHY } = await import('./own-format-files.mjs');
    const o = theirsToo ? ownOfFigma(cwd, cfgOwn, all) : null, worked = o?.left?.length || o?.faults?.length;
    const no = !cfgOwn ? 'it is read from a project, and there is none in this folder (no ds-config.json)' : !theirsToo ? "this project's Figma file is another one" : o.why ? WHY[o.why] : worked ? `${o.left.length ? o.left.slice(0, 5).map((l) => l.name).join(', ') : o.faults[0]} cannot be written in it` : null;
    if (no && asked && formats.length === 1) return { ok: false, error: `the project's own files were not written: ${no}` };
    if (no) { if (asked || cfgOwn) made.lines.push(`⚠️  the project's own files were not written: ${no}`); }
    else {
      made.files.unshift(...o.files.map((f) => ({ file: `own/${f.path}`, text: f.text, format: 'own' })));
      made.lines.unshift(`   own/: the project's own token files with Figma's values, ${o.changed ? `${o.changed} token${o.changed === 1 ? '' : 's'} changed` : 'nothing to change'}. Each takes the place of the file of its name in the project.`);
      if (o.absent.length) made.lines.push(`⚠️  ${o.absent.length} token${o.absent.length === 1 ? '' : 's'} of Figma left out of own/, which ${o.absent.length === 1 ? 'is' : 'are'} not in the project's files: ${o.absent.slice(0, 5).join(', ')}${o.absent.length > 5 ? ', …' : ''}`);
    }
  }
  // Each file held to its format's own rules and read back into the tokens, before it is handed over (export-check.mjs).
  const faults = exportFindings(tokens, made.files.filter((f) => f.format !== 'own'));
  const theirs = notOurs(outDir, made.files);
  if (theirs.length) return { ok: false, error: `nothing was written: ${theirs.map((t) => `${slashed(relative(cwd, join(outDir, t.file)))} (${t.why})`).join(', ')}. Move it away, or export to another folder (--out <folder>)` };

  // Written, and a variation of an earlier export that this one no longer has taken away with it.
  const manifest = readJson(manifestPath(outDir)) ?? {};
  const before = manifest.files ?? {}, now = {};
  for (const { file, text } of made.files) { const at = join(outDir, file); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); now[file] = sha(text); }
  for (const [file, hash] of Object.entries(before)) {
    if (now[file] || !file.startsWith('wordpress/') || !formats.includes('wordpress')) { if (!now[file]) now[file] = hash; continue; }
    const at = join(outDir, file);
    if (existsSync(at) && sha(readFileSync(at, 'utf8')) === hash) unlinkSync(at);
  }
  mkdirSync(dirname(manifestPath(outDir)), { recursive: true });
  writeFileSync(manifestPath(outDir), json({ figmaFileKey: fileKey, exported: new Date().toISOString(), files: now }));

  const counts = countsOf(tokens, dropped);
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const held = [counts.collections ? plural(counts.collections, 'collection') : null, counts.modes.length ? `${plural(counts.modes.length, 'mode')} (${counts.modes.join(', ')})` : 'one mode',
    counts.aliases ? `${plural(counts.aliases, 'alias', 'aliases')} kept as references` : null].filter(Boolean);
  lines.push(`✅ ${plural(counts.tokens, 'token')}${name ? ` from ${name}` : ''}: ${held.join(', ')}`);
  for (const f of made.files) lines.push(`   ${slashed(relative(cwd, join(outDir, f.file))) || f.file}`);
  lines.push(...made.lines);
  if (dropped.length) lines.push(`⚠️  ${plural(dropped.length, 'token')} left out: two have one name (${dropped.slice(0, 5).join(', ')}${dropped.length > 5 ? ', …' : ''})`);
  if (unread.length) lines.push(`⚠️  ${plural(unread.length, 'token')} left out, with no value that could be read: ${unread.slice(0, 5).join(', ')}${unread.length > 5 ? ', …' : ''}`);
  if (valued.length) lines.push(`⚠️  ${plural(new Set(valued.map((v) => v.token)).size, 'token')} pointing at one left out, written with the value Figma gives instead: ${valued.slice(0, 5).map((v) => `${v.token} (pointed at ${v.target})`).join(', ')}${valued.length > 5 ? ', …' : ''}`);
  // What only the stylesheets leave out, since two names can come out as one there, and what they write in its place.
  const sheets = made.files.filter((f) => ['css', 'scss'].includes(f.format)).map((f) => f.file);
  if (sheets.length) lines.push(...sheetNotes(stylesheetModel(tokens)).map((n) => `⚠️  ${sheets.join(' and ')}: ${n}`));
  lines.push(...findingLines(faults));
  return { ok: true, lines, files: made.files.map((f) => join(outDir, f.file)), counts: { ...counts, faults: faults.length }, findings: faults, outDir, name };
}

// The lines a run prints when the Figma tool of the session has chunks to read first.
export function nextLines(r, cwd = process.cwd()) {
  const rel = (p) => slashed(relative(cwd, p));
  const out = [`Figma is read through the Figma tool of this session (${r.other ? 'figma-cli has another file open' : 'figma-cli and Figma Console MCP did not answer'}): ${r.next.length === 1 ? 'one script' : `${r.next.length} scripts`} to run first, each read only.`];
  for (const s of r.bad ?? []) out.push(`⚠️  ${s}`);
  for (const s of r.next) out.push(`   ${rel(s.script)} → save its answer, as it came, to ${rel(s.save)}`);
  out.push(`NEXT: run each script unchanged with the Figma tool (use_figma, file key ${r.fileKey}), save each answer where its line says, then run the same command again. It names any chunk still to read, and writes the files once every one is there.`);
  return out;
}
