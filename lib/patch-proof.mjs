// patch-proof.mjs - a patch the engine hands back, tried before it is offered.
//
// The engine never changes code people wrote: what it finds is handed back as a patch for a person to apply
// (handback/*.diff). A patch that does not apply to the code as it is now, or applies and leaves its finding where it
// was, costs the team more than the finding it came with, and was found only when somebody ran `git apply`. So each
// patch is applied here first, with `git apply`, to a scratch copy of only the files it touches (never the project
// itself), and, where the finding's own check can run on text, that check is run again on the patched copy. A patch
// that fails either is not offered: the run says why its fix is missing, so the finding stands as it is.
//
// No git on the machine is no proof either way: the patch is offered as before, and the run says it was not tried.
//
//   filesOf(diff)                        → the files a unified diff changes, as it names them (b/ side)
//   provePatch(root, diff, { recheck, cfg }) → { tried, applies, fixed, why, left }
//       Then the checks a patch could break on the styles it touches, before and after: a loop of CSS variables
//       (var-loops.mjs) always, and, given the project's cfg, a value written by hand the census finds (raw-census.mjs).
//       A patch that adds one is not offered either, with what it would add.
//       recheck(read): read(file) gives a patched file's text; returns what is still wrong after the patch ([string]),
//       left empty when the patch fixed everything it was for
//   offered(root, diff, opts)            → { offer, line, kind } the decision and the one line a run says when it is not
//       offered, and the kind of refusal it is (patch-does-not-apply, patch-leaves-finding, patch-breaks-other), counted
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, copyFileSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { varLoops } from './var-loops.mjs';
import { censusTokens, censusText, styleOnly } from './raw-census.mjs';
import { noteFired, uncounted } from './check-fires.mjs';

export function filesOf(diff = '') {
  const out = [];
  for (const m of String(diff).matchAll(/^\+\+\+ (?:b\/)?(.+?)\s*$/gm)) if (m[1] !== '/dev/null' && !out.includes(m[1])) out.push(m[1]);
  for (const m of String(diff).matchAll(/^--- (?:a\/)?(.+?)\s*$/gm)) if (m[1] !== '/dev/null' && !out.includes(m[1])) out.push(m[1]);
  return out;
}

// A file the diff names that would land outside the copy (an absolute path, or one climbing out with ..) is refused:
// a patch only ever changes the project's own files.
const inside = (f) => !isAbsolute(f) && !f.split(/[\\/]/).includes('..');

export function provePatch(root, diff, { recheck = null, cfg = null } = {}) {
  if (!String(diff).trim()) return { tried: false, applies: false, fixed: false, why: 'the patch is empty', left: [] };
  const files = filesOf(diff);
  const outside = files.filter((f) => !inside(f));
  if (outside.length) return { tried: true, applies: false, fixed: false, why: `it changes ${outside.join(', ')}, outside the project`, left: [] };
  const git = spawnSync('git', ['--version'], { encoding: 'utf8' });
  if (git.status !== 0) return { tried: false, applies: true, fixed: true, why: 'git is not here to try it', left: [] };
  const dir = mkdtempSync(join(tmpdir(), 'rms-patch-proof-'));
  try {
    for (const f of files) {
      const from = resolve(root, f);
      if (!existsSync(from)) continue;
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      copyFileSync(from, join(dir, f));
    }
    const patch = join(dir, '.rms-patch-proof.diff');
    writeFileSync(patch, String(diff).endsWith('\n') ? diff : `${diff}\n`);
    // Outside a repository git apply is a patch tool for the files in the folder it runs in.
    const r = spawnSync('git', ['apply', '--whitespace=nowarn', patch], { cwd: dir, encoding: 'utf8' });
    if (r.status !== 0) {
      const why = String(r.stderr || r.stdout || '').split('\n').map((l) => l.replace(/^error:\s*/, '').trim()).find(Boolean) ?? 'git apply refused it';
      return { tried: true, applies: false, fixed: false, why: `it does not apply to the code as it is now (${why.replace(join(dir, ''), '')})`, left: [] };
    }
    const read = (f) => { try { return readFileSync(join(dir, f), 'utf8'); } catch { return ''; } };
    const before = (f) => { try { return readFileSync(resolve(root, f), 'utf8'); } catch { return ''; } };
    // The checks run again here read a scratch copy, so what they find is not counted as the project's (check-fires.mjs).
    const left = uncounted(() => [].concat((recheck ? recheck(read) : []) ?? []).filter(Boolean));
    const broken = uncounted(() => othersBroken(root, files, before, read, cfg));
    if (broken.length) return { tried: true, applies: true, breaks: true, fixed: false, why: `it applies, and breaks another check: ${broken.slice(0, 3).join(' · ')}${broken.length > 3 ? ` · … (${broken.length})` : ''}`, left: broken };
    return { tried: true, applies: true, fixed: !left.length, why: left.length ? `it applies, and leaves what it was for in place: ${left.slice(0, 3).join(' · ')}${left.length > 3 ? ` · … (${left.length})` : ''}` : null, left };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// The checks a patch could break on the styles it touches, run on the file before and after it: what is found after and
// was not before is the patch's doing. → [what it adds]
const STYLE_FILE = /\.(css|scss|less|vue|svelte)$/i;
function othersBroken(root, files, before, after, cfg) {
  const styles = files.filter((f) => STYLE_FILE.test(f));
  if (!styles.length) return [];
  const out = [];
  const loopKey = (l) => [...l.loop].sort().join('|');
  const was = new Set(varLoops(styles.map((f) => ({ file: f, text: before(f) }))).map(loopKey));
  for (const l of varLoops(styles.map((f) => ({ file: f, text: after(f) })))) if (!was.has(loopKey(l))) out.push(`a loop of CSS variables, ${[...l.loop, l.loop[0]].join(' → ')}`);
  if (cfg) {
    const themePaths = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();
    const theme = themePaths.map((p) => { try { return readFileSync(resolve(root, p), 'utf8'); } catch { return ''; } }).join('\n');
    const tokens = censusTokens(theme);
    // A theme file's own custom properties are the tokens themselves, as the census reads them (raw-census.mjs).
    const isTheme = (f) => themePaths.some((p) => resolve(root, p) === resolve(root, f));
    const text = (f, t) => (/\.(vue|svelte)$/i.test(f) ? styleOnly(t) : t);
    const key = (x) => `${x.kind}|${x.prop}|${x.value}`;
    for (const f of styles) {
      const had = new Map();
      for (const x of censusText(text(f, before(f)), tokens, { theme: isTheme(f) })) had.set(key(x), (had.get(key(x)) ?? 0) + 1);
      for (const x of censusText(text(f, after(f)), tokens, { theme: isTheme(f) })) {
        const n = had.get(key(x)) ?? 0;
        if (n > 0) { had.set(key(x), n - 1); continue; }
        out.push(`${f}: ${x.text}`);
      }
    }
  }
  return out;
}

// Whether to offer a patch, and the line a run says when it is not: what the patch was for, and why it is missing.
export function offered(root, diff, { recheck = null, what = 'the patch', cfg = null } = {}) {
  const p = provePatch(root, diff, { recheck, cfg });
  const kind = p.applies && p.fixed ? null : !p.applies ? 'patch-does-not-apply' : p.breaks ? 'patch-breaks-other' : 'patch-leaves-finding';
  // A patch never tried (no git here) was checked by nothing, so nothing is counted for it.
  if (p.tried || kind) noteFired('patch-proof.mjs', kind ? [kind] : []);
  if (!kind) return { offer: true, line: p.tried ? null : `   (${what} was not tried before it was offered: ${p.why})`, proof: p };
  return { offer: false, kind, line: `   ✗ ${what} is not offered: ${p.why}. The findings it was for stand as they are.`, proof: p };
}
