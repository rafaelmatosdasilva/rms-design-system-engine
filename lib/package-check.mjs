// package-check.mjs - the package the system publishes, read the way a product receives it.
//
// Everything else reads the system in its own repository, where every file is there. A product gets only what the
// package holds, and a break between the two shows in the product, after the release: a path that opens nothing, a
// component with no types, styles a build throws away. So the package is listed as npm would pack it (nothing is
// published, written or run: npm pack --dry-run --ignore-scripts), and what a product can import is followed from there.
//
// What a finding says, by kind:
//   pack-no-file      an import path the package or its docs name that opens no file in the package
//   pack-no-types     an import path with no types beside it, in a package written in TypeScript
//   pack-dropped      a stylesheet, or a custom element's registration, that "sideEffects" lets a product's build drop
//   pack-own-copy     a framework the package brings itself (vue, react, @angular/core), so a product runs two of it
//   pack-repo-only    something the package reaches for that only the system's repository has
//
// Vue, React, Angular and Web Components are read alike. Angular's package is the folder ng-packagr builds; a package
// of Web Components is held to its registrations, since a tag nobody registered draws nothing. Lit is meant to be a
// dependency (two copies of it work together), so it is never asked to be a peer.
//
//   PACKAGE_KINDS
//   packageFolders(ROOT)               → [{ dir, pkg }] the project's own package and each of its workspaces' and libraries'
//   publishedPackages(ROOT)            → [{ dir, pkg, notBuilt? }] each package the project publishes (never a private one)
//   packList(dir)                      → [path] what npm would pack, or null when npm cannot say
//   exportTargets(pkg)                 → [{ sub, target, conditions }] every file the package says an import opens
//   packageFindings({ name, pkg, files, read, onDisk, docs, typed })
//                                      → [{ kind, package, path, says, fix }], pure
//   packageCheckOf(ROOT, cfg, { list }) → { packages: [{ name, dir, files, notBuilt?, unread? }], findings }
//   packageLines(result, { top })      → the lines a run prints
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, posix } from 'node:path';
import { builtinModules } from 'node:module';
import { execFileSync } from 'node:child_process';
import { noteFired } from './check-fires.mjs';
import { slashed } from './shown-path.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';

export const PACKAGE_KINDS = ['pack-no-file', 'pack-no-types', 'pack-dropped', 'pack-own-copy', 'pack-repo-only'];

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const isDir = (f) => { try { return statSync(f).isDirectory(); } catch { return false; } };
const clean = (p) => posix.normalize(slashed(String(p))).replace(/^\.\//, '');
const escaped = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&');

// ── Which packages ────────────────────────────────────────────────────────────────────────────────────────
// The folders a workspace names, one * a level deep, as npm, yarn and pnpm write them.
function workspaceDirs(ROOT, pkg) {
  let globs = Array.isArray(pkg?.workspaces) ? pkg.workspaces : pkg?.workspaces?.packages ?? [];
  try {
    const block = /^packages:\s*\n((?:[ \t]*(?:-[^\n]*|#[^\n]*)?\n?)+)/m.exec(readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8'))?.[1] ?? '';
    globs = [...globs, ...[...block.matchAll(/^\s*-\s*['"]?([^'"\n#]+?)['"]?\s*(?:#.*)?$/gm)].map((m) => m[1])];
  } catch { /* not a pnpm workspace */ }
  const out = new Set();
  for (const g of globs) {
    if (typeof g !== 'string' || g.startsWith('!')) continue;
    const at = clean(g).replace(/\/$/, ''), star = at.indexOf('*');
    if (star === -1) { out.add(join(ROOT, at)); continue; }
    const base = join(ROOT, at.slice(0, star));
    let names; try { names = readdirSync(base); } catch { continue; }
    for (const n of names) if (n !== 'node_modules' && !n.startsWith('.') && isDir(join(base, n))) out.add(join(base, n));
  }
  // An Angular workspace names its libraries in angular.json, and its package.json may name no workspace.
  for (const p of Object.values(json(join(ROOT, 'angular.json'))?.projects ?? {})) if (p?.projectType === 'library' && typeof p.root === 'string' && p.root) out.add(join(ROOT, clean(p.root)));
  return [...out];
}

export function packageFolders(ROOT) {
  const root = json(join(ROOT, 'package.json')), out = [], seen = new Set();
  for (const dir of [ROOT, ...workspaceDirs(ROOT, root)].map((d) => resolve(d))) {
    const pkg = seen.has(dir) ? null : json(join(dir, 'package.json'));
    seen.add(dir);
    if (pkg) out.push({ dir, pkg });
  }
  return out;
}

// The folder a package is published from: publishConfig.directory, or the one ng-packagr builds. null: it is this one.
function publishedFrom(dir, pkg) {
  if (typeof pkg?.publishConfig?.directory === 'string') return resolve(dir, pkg.publishConfig.directory);
  const ng = json(join(dir, 'ng-package.json')) ?? (pkg?.ngPackage && typeof pkg.ngPackage === 'object' ? pkg.ngPackage : null);
  return ng ? resolve(dir, typeof ng.dest === 'string' ? ng.dest : 'dist') : null;
}

export function publishedPackages(ROOT) {
  const root = json(join(ROOT, 'package.json'));
  const pnpm = existsSync(join(ROOT, 'pnpm-lock.yaml'));
  const out = [], seen = new Set();
  for (const dir of [ROOT, ...workspaceDirs(ROOT, root)]) {
    let pkg = dir === ROOT ? root : json(join(dir, 'package.json'));
    if (!pkg?.name || pkg.private === true || seen.has(pkg.name)) continue;
    const entry = pkg.exports ?? pkg.main ?? pkg.module ?? pkg.types ?? pkg.style ?? pkg.files ?? pkg.publishConfig;
    const from = publishedFrom(dir, pkg);
    // A package.json that says nothing a product could import is a project's own, not a package.
    if (!entry && !from) continue;
    seen.add(pkg.name);
    if (from && from !== dir) {
      const built = json(join(from, 'package.json'));
      out.push(built ? { dir: from, pkg: built } : { dir, pkg, notBuilt: slashed(relative(ROOT, from)) });
      continue;
    }
    // pnpm publishes with the fields publishConfig holds in place of the package's own.
    if (pnpm && pkg.publishConfig) for (const k of ['main', 'module', 'types', 'typings', 'exports', 'style']) if (pkg.publishConfig[k] !== undefined) pkg = { ...pkg, [k]: pkg.publishConfig[k] };
    out.push({ dir, pkg });
  }
  return out;
}

export function packList(dir) {
  try {
    const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts', '--loglevel=error'], {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, timeout: 60000, shell: process.platform === 'win32',
      env: { ...process.env, npm_config_update_notifier: 'false', npm_config_workspaces: 'false' },
    });
    const j = JSON.parse(out.slice(out.search(/[[{]/)));
    const one = Array.isArray(j) ? j[0] : j.files ? j : Object.values(j)[0];
    return Array.isArray(one?.files) ? one.files.map((f) => clean(f.path)) : null;
  } catch { return null; }
}

// ── What an import opens ──────────────────────────────────────────────────────────────────────────────────
// The conditions a product's tools read. A package may add its own ("source", for its own repository's build), which
// opens nothing in a product.
const READ = /^(types.*|import|require|default|node|browser|module|module-sync|style|sass|production|development|react-server|worker|deno|bun|edge-light|\d+)$/;
export function exportTargets(pkg = {}) {
  const out = [];
  const leaves = (v, sub, conditions) => {
    if (conditions.some((c) => !READ.test(c))) return;
    // A folder ("./": "./") opens whatever is in it, as a pattern does.
    if (typeof v === 'string' && v.endsWith('/')) out.push({ sub: `${sub}*`, target: `${v === './' ? '' : clean(v)}*`, conditions });
    else if (typeof v === 'string') out.push({ sub, target: clean(v), conditions });
    else if (Array.isArray(v)) { if (v.length) leaves(v[0], sub, conditions); }
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, sub, [...conditions, k]);
  };
  const ex = pkg.exports;
  if (ex !== undefined && ex !== null) {
    const map = typeof ex === 'object' && !Array.isArray(ex) && Object.keys(ex).some((k) => k.startsWith('.')) ? ex : { '.': ex };
    for (const [sub, v] of Object.entries(map)) leaves(v, sub, []);
    return out;
  }
  for (const k of ['main', 'module', 'style']) if (typeof pkg[k] === 'string') out.push({ sub: '.', target: clean(pkg[k]), conditions: [k] });
  for (const k of ['types', 'typings']) if (typeof pkg[k] === 'string') out.push({ sub: '.', target: clean(pkg[k]), conditions: ['types'] });
  return out;
}

const ENDS = ['', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.vue', '.d.ts', '.json', '.css', '/index.js', '/index.mjs', '/index.cjs', '/index.ts', '/index.d.ts'];
// The file of the package a path opens, as Node and the bundlers look for it; a path written .js may be a .ts or .d.ts.
function opens(files, path) {
  for (const e of ENDS) if (files.has(path + e)) return path + e;
  const as = /\.(m|c)?jsx?$/.exec(path);
  if (as) for (const e of [`.d.${as[1] ?? ''}ts`, `.${as[1] ?? ''}ts`, '.tsx']) { const f = path.slice(0, as.index) + e; if (files.has(f)) return f; }
  return null;
}
// What a pattern stands for, the same words at every * of it, as Node reads "./dist/*/*.js".
const starRe = (p) => new RegExp(`^${escaped(p).split('*').map((x, i) => (i === 0 ? '' : i === 1 ? '(.+)' : '\\1') + x).join('')}$`);
// A stylesheet or a script path of the package as "sideEffects" matches it: a pattern with no slash fits any folder.
function globRe(glob) {
  let g = String(glob).replace(/^\.?\//, '');
  if (!g.includes('/')) g = `**/${g}`;
  const body = escaped(g).replace(/\\\{([^{}]*)\\\}/g, (_, x) => `(?:${x.split(',').join('|')})`)
    .replace(/\*\*\/|\*\*|\*|\?/g, (m) => (m === '**/' ? '(?:.*/)?' : m === '**' ? '.*' : m === '*' ? '[^/]*' : '[^/]'));
  return new RegExp(`^${body}$`);
}

const notShipped = (f) => isTestFile(f, { folders: false }) || isStoryFile(f);
const SCRIPT = /\.(m|c)?[jt]sx?$|\.vue$/;
const noComments = (t) => String(t).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\'"`])\/\/[^\n]*/g, '$1');
// Where a script's words are only text: inside a string, a template, a comment or a pattern. One mark per character.
function textMarks(t) {
  const mark = new Uint8Array(t.length), holes = [];
  let before = '';   // the last character of code, which says whether a / divides or opens a pattern
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    let end = -1;
    if (c === '/' && t[i + 1] === '*') { end = t.indexOf('*/', i + 2); end = end < 0 ? t.length : end + 1; }
    else if (c === '/' && t[i + 1] === '/') { end = t.indexOf('\n', i); if (end < 0) end = t.length; }
    else if (c === '/' && (before === '' || '(,=:[!&|?{};+*~^<>%'.includes(before) || /\b(?:return|typeof|case)\s*$/.test(t.slice(Math.max(0, i - 12), i)))) {
      let set = false; end = i + 1;
      for (; end < t.length && t[end] !== '\n' && (set || t[end] !== '/'); end++) { if (t[end] === '\\') end++; else if (t[end] === '[') set = true; else if (t[end] === ']') set = false; }
    } else if (c === '"' || c === "'") { for (end = i + 1; end < t.length && t[end] !== c && t[end] !== '\n'; end++) if (t[end] === '\\') end++; }
    else if (c === '`' || (c === '}' && holes.at(-1) === 0)) {
      // A template, up to its end or to the ${ that goes back to code.
      if (c === '}') holes.pop();
      for (end = i + 1; end < t.length && t[end] !== '`'; end++) { if (t[end] === '\\') end++; else if (t[end] === '$' && t[end + 1] === '{') { holes.push(0); end++; break; } }
    } else if (holes.length) { if (c === '{') holes[holes.length - 1]++; else if (c === '}') holes[holes.length - 1]--; }
    if (end >= 0) { mark.fill(1, i, Math.min(end + 1, t.length)); i = end; if (t[i] !== '\n') before = '"'; } else if (/\S/.test(c)) before = c;
  }
  return mark;
}
// What a script or a stylesheet of the package imports: statements only, so words inside a text are never read as one.
function importsIn(file, text) {
  const out = [];
  if (/\.css$/.test(file)) {
    for (const m of noComments(text).matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g)) if (!/^([a-z]+:|\/\/)/i.test(m[1])) out.push({ spec: m[1], css: true });
    return out;
  }
  const t = file.endsWith('.vue') ? [...String(text).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]).join('\n') : String(text);
  // Code written inside a text or a comment (an example in an error's words) imports nothing.
  let marks = null;
  const real = (m) => !(marks ??= textMarks(t))[m.index + m[0].search(/\b(?:import|export|require)\b/)];
  for (const m of t.matchAll(/(?:^|[;}\n])\s*(?:import|export)\b\s*(?:[^'"`;()]{0,4000}?\bfrom\s*)?['"]([^'"\n]+)['"]/g)) if (real(m)) out.push({ spec: m[1] });
  for (const m of t.matchAll(/\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g)) if (real(m)) out.push({ spec: m[1], lazy: true });
  // Only a require the file always runs: one inside a function or a try is asked for when it is there.
  for (const m of t.matchAll(/^(?:(?:const|let|var)\s+[^=\n]*=\s*(?:[\w$.]+\()?)?require\(\s*['"]([^'"\n]+)['"]\s*\)/gm)) if (real(m)) out.push({ spec: m[1] });
  return out;
}

const packageName = (spec) => /^(@[a-z0-9~-][\w.~-]*\/[a-z0-9~-][\w.~-]*|[a-z0-9~-][\w.~-]*)(\/|$)/i.exec(spec)?.[1] ?? null;
const BUILTIN = new Set(builtinModules);
const ALIAS = /^(@|~|\$lib|src|#[\w-]*)\//;

// The frameworks a product must have only one of, and the line their own build carries, which says a copy was built in.
// itself: the framework's own packages, which bring each other on purpose.
const FRAMEWORKS = [
  { name: 'Vue', itself: /^(vue$|@vue\/)/, pkgs: ['vue', '@vue/runtime-core', '@vue/runtime-dom'], built: /@vue\/(runtime-core|reactivity) v\d/, peer: 'vue' },
  { name: 'React', itself: /^react(-dom)?$/, pkgs: ['react', 'react-dom'], built: /@license React\s*\n?\s*\*?\s*(react|react-dom)[\w.-]*\.(production|development)/, peer: 'react' },
  { name: 'Angular', itself: /^@angular\//, pkgs: ['@angular/core', '@angular/common'], built: /@license Angular v\d[\s\S]{0,200}?\bfunction\s+ɵɵdefineInjectable\b/, peer: '@angular/core' },
];
const REGISTERS = /\bcustomElements\.define\s*\(|(?:^|[^.\w$])@?customElement\s*\(\s*['"`]/;

// ── The findings ──────────────────────────────────────────────────────────────────────────────────────────
// files: the paths in the package. read(path) → its text. onDisk(path) → whether the repository has it. docs: [{ file,
// text }]. typed: the package is written in TypeScript. siblings: { name: private } of the repository's own packages.
export function packageFindings({ name, pkg = {}, files = [], read = () => '', onDisk = () => false, docs = [], typed = false, siblings = {} } = {}) {
  const has = new Set(files.map(clean)), out = [], said = new Set();
  const add = (kind, path, says, fix) => { const k = `${kind} ${path} ${says}`; if (!said.has(k)) { said.add(k); out.push({ kind, package: name, path, says, fix }); } };
  const importOf = (sub) => (sub === '.' ? name : `${name}${sub.slice(1)}`);
  const missing = (target) => {
    if (onDisk(target)) return { why: `${target} is in the repository and left out of the package`, fix: `add "${target.includes('/') ? target.split('/')[0] : target}" to "files" in package.json` };
    const base = target.split('/').pop().replace(/\.[^.]+$/, ''), near = [...has].find((f) => f.split('/').pop().replace(/\.[^.]+$/, '') === base && f !== target && SCRIPT.test(f) === SCRIPT.test(target));
    return { why: `${target} is not there`, fix: near ? `point it at ${near}` : 'point it at a file the build writes, or take the path out' };
  };

  // Every path the package names, and the files each opens, the start of what is followed below.
  const targets = exportTargets(pkg), open = new Set();
  const field = pkg.exports != null ? 'exports' : null;
  for (const { sub, target, conditions } of targets) {
    if (target.includes('*')) {
      const re = starRe(target), hits = [...has].filter((f) => re.test(f));
      if (!hits.length) add('pack-no-file', importOf(sub), `no file in the package fits ${target}`, 'point it at the folder the build writes, or add that folder to "files" in package.json');
      else for (const f of hits) if (!notShipped(f)) open.add(f);
      continue;
    }
    const f = field ? (has.has(target) ? target : null) : opens(has, target);
    if (f) { open.add(f); continue; }
    const m = missing(target);
    add('pack-no-file', importOf(sub), `${field ? `${conditions.length ? `its "${conditions.join('" and "')}"` : 'it'} names a file` : `"${conditions[0]}" names a file`} the package does not hold: ${m.why}`, m.fix);
  }
  if (!targets.length && opens(has, 'index')) open.add(opens(has, 'index'));

  // Every import of it its docs show.
  const own = new RegExp(`(?:\\bfrom\\s*|\\bimport\\s*\\(?\\s*|@import\\s+(?:url\\(\\s*)?|\\brequire\\(\\s*)['"](${escaped(name)}(?:/[^'"\\s]+)?)['"]`, 'g');
  const subs = [...new Set(targets.map((t) => t.sub))];
  for (const d of docs) for (const m of String(d.text).matchAll(own)) {
    if (m[1] === name) continue;
    const path = m[1].slice(name.length + 1), sub = `./${path}`;
    const f = field ? (subs.includes(sub) || subs.some((s) => s.includes('*') && starRe(s).test(sub))) : opens(has, path);
    if (f) { if (typeof f === 'string') open.add(f); continue; }
    const line = String(d.text).slice(0, m.index).split('\n').length;
    const file = opens(has, path);
    add('pack-no-file', m[1], `${d.file}:${line} tells people to import it, and the package has no such path`,
      field ? `add "${sub}" to "exports" in package.json${file ? `, opening ./${file}` : ''}, or correct the docs` : 'add the file to "files" in package.json, or correct the docs');
  }

  // Types beside each path a script opens.
  if (typed || [...has].some((f) => /\.d\.[mc]?ts$/.test(f))) {
    for (const sub of subs) {
      const mine = targets.filter((t) => t.sub === sub), script = mine.find((t) => /\.(m|c)?js$/.test(t.target) && !t.conditions.includes('types'));
      if (!script || mine.some((t) => t.conditions.some((c) => /^types/.test(c)))) continue;
      const beside = (t) => t.replace(/\.(m|c)?js$/, (_, x) => `.d.${x ?? ''}ts`);
      const list = script.target.includes('*') ? [...has].filter((f) => starRe(script.target).test(f) && !notShipped(f)) : has.has(script.target) || !field ? [opens(has, script.target)].filter(Boolean) : [];
      // A script that exports nothing (one run for what it does) has no type to give.
      const bare = list.filter((f) => /\.(m|c)?js$/.test(f) && !has.has(beside(f)) && /\bexports?\b/.test(read(f) ?? ''));
      if (!bare.length || pkg.typesVersions) continue;
      const top = pkg.types ?? pkg.typings;
      add('pack-no-types', importOf(sub), `${bare.length > 1 ? `${bare.length} files it opens have` : `${bare[0]} has`} no types beside ${bare.length > 1 ? 'them' : 'it'}${field && sub === '.' && top ? `, and "types" outside "exports" is not read once "exports" is there` : ''}`,
        field ? `add "types" to ${sub === '.' ? 'its' : `the "${sub}"`} entry in "exports"${sub === '.' && top ? `, opening ${top}` : ', opening the .d.ts the build writes'}, as the first condition` : 'add "types" to package.json, opening the .d.ts the build writes');
    }
  }

  // What each file a product can open reaches for, followed through the package.
  const listed = { ...pkg.dependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies };
  const styles = new Set(), registers = new Set(), queue = [...open], done = new Set(), copies = new Map(), lacks = new Set();
  while (queue.length) {
    const f = queue.pop();
    if (done.has(f)) continue;
    done.add(f);
    if (/\.css$/.test(f)) styles.add(f);
    else if (!SCRIPT.test(f)) continue;
    const text = String(read(f) ?? '');
    if (SCRIPT.test(f) && !/\.d\.[mc]?ts$/.test(f)) {
      if (REGISTERS.test(noComments(text))) registers.add(f);
      if (f.endsWith('.vue') && /<style\b/i.test(text)) styles.add(f);
      for (const w of FRAMEWORKS) if (w.built.test(text)) copies.set(w, f);
    }
    for (const i of importsIn(f, text)) {
      const spec = i.spec.replace(/[?#].*$/, '');
      if (/^\.{1,2}(\/|$)/.test(spec) || (i.css && !spec.startsWith('~') && opens(has, clean(posix.join(posix.dirname(f), spec))))) {
        const at = clean(posix.join(posix.dirname(f), spec)), hit = at.startsWith('..') ? null : opens(has, at);
        if (hit) { queue.push(hit); continue; }
        const left = !at.startsWith('..') && ENDS.some((e) => onDisk(at + e));
        add('pack-repo-only', f, `it imports '${i.spec}', ${at.startsWith('..') ? 'outside the package' : left ? 'a file the package leaves out' : 'a file the package does not hold'}`,
          left ? `add "${at.includes('/') ? at.split('/')[0] : at}" to "files" in package.json, or build it in` : 'build what it needs into the package');
        continue;
      }
      const dep = packageName(spec.replace(/^~/, ''));
      if (ALIAS.test(spec) && !(dep && dep in listed)) {
        if (!spec.startsWith('#') || !pkg.imports) add('pack-repo-only', f, `it imports '${i.spec}', a short path only the repository's own build knows`, 'have the build write it as a relative path');
        continue;
      }
      if (!dep || dep === name || dep in listed || spec.startsWith('node:') || BUILTIN.has(dep) || i.css) continue;
      // Types a declaration names may come from the @types package.
      if (/\.d\.[mc]?ts$/.test(f) && `@types/${dep.replace(/^@/, '').replace('/', '__')}` in listed) continue;
      if (lacks.has(dep) || (i.lazy && !(dep in (pkg.devDependencies ?? {})))) continue;
      lacks.add(dep);
      const framework = FRAMEWORKS.some((w) => w.pkgs.includes(dep));
      add('pack-repo-only', dep, `${f} imports it, and ${dep in (pkg.devDependencies ?? {}) ? 'package.json lists it for development only' : 'package.json does not list it'}, so a product may not have it`,
        `list ${dep} in "${framework ? 'peerDependencies' : 'dependencies'}"`);
    }
  }
  for (const [dep, v] of Object.entries({ ...pkg.dependencies, ...pkg.peerDependencies })) {
    if (/^(file|link|portal):/.test(String(v))) add('pack-repo-only', dep, `it is listed as ${v}, a folder of the repository`, 'publish it and list its version, or build it into the package');
    else if (siblings[dep] === true) add('pack-repo-only', dep, 'it is a private package of the repository, so a product cannot install it', 'publish it too, or build it into the package');
  }

  // Styles and registrations a product's build may throw away.
  const kept = pkg.sideEffects;
  if (kept === false || Array.isArray(kept)) {
    const res = Array.isArray(kept) ? kept.map(globRe) : [], drops = (f) => !res.some((r) => r.test(f));
    const say = (list, what, pattern) => {
      const lost = [...list].filter(drops).sort();
      if (lost.length) add('pack-dropped', lost[0], `${lost.length === 1 ? what[0] : `${lost.length} ${what[1]}`} a product's build may drop, since "sideEffects" ${kept === false ? 'says nothing in the package has any' : 'does not list them'}`,
        `${kept === false ? 'write "sideEffects" as' : 'add to "sideEffects"'} ${pattern(lost)}`);
    };
    say([...styles].filter((f) => f.endsWith('.css')), ['a stylesheet', 'stylesheets'], () => '["**/*.css"]');
    say([...styles].filter((f) => f.endsWith('.vue')), ['a component whose styles', 'components whose styles'], () => '["**/*.vue"]');
    say(registers, ['the registration of a custom element', 'registrations of custom elements'], (l) => JSON.stringify(l.length > 4 ? [`${posix.dirname(l[0])}/**`] : l));
  }

  // A framework of its own.
  for (const w of FRAMEWORKS) {
    if (w.itself.test(name)) continue;
    const dep = w.pkgs.find((p) => p in (pkg.dependencies ?? {}) && !(p in (pkg.peerDependencies ?? {})));
    if (dep) add('pack-own-copy', dep, `${w.name} is one of its "dependencies", so a product on another version runs two copies of it`, `move ${dep} to "peerDependencies", and to "devDependencies" for the repository's own use`);
    else if (copies.has(w)) add('pack-own-copy', copies.get(w), `${w.name} itself is built into it, so a product runs two copies of it`, `leave ${w.peer} out of the build (external) and list it in "peerDependencies"`);
  }
  return noteFired('package-check.mjs', out, { kinds: PACKAGE_KINDS });
}

// ── The project's own ─────────────────────────────────────────────────────────────────────────────────────
// The pages that tell people how to import it: every Markdown and MDX page and story's docs, never a changelog.
function docsOf(ROOT) {
  const out = [];
  const walk = (dir, depth) => {
    let names; try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const n of names) {
      if (n.name.startsWith('.') || /^(node_modules|dist|build|coverage)$/.test(n.name)) continue;
      const f = join(dir, n.name);
      if (n.isDirectory()) { if (depth < 6) walk(f, depth + 1); } else if (/\.(md|mdx)$/i.test(n.name) && !/^(changelog|history|migrat)/i.test(n.name) && out.length < 2000) {
        try { out.push({ file: slashed(relative(ROOT, f)), text: readFileSync(f, 'utf8') }); } catch { /* unreadable */ }
      }
    }
  };
  walk(ROOT, 0);
  return out;
}

export function packageCheckOf(ROOT, cfg = {}, { list = packList } = {}) {
  const found = publishedPackages(ROOT), packages = [], findings = [];
  if (!found.length) return { packages, findings };
  const siblings = Object.fromEntries(workspaceDirs(ROOT, json(join(ROOT, 'package.json'))).map((d) => json(join(d, 'package.json'))).filter((p) => p?.name).map((p) => [p.name, p.private === true]));
  let docs = null;
  for (const { dir, pkg, notBuilt } of found) {
    const at = { name: pkg.name, dir: slashed(relative(ROOT, dir)) || '.' };
    if (notBuilt) { packages.push({ ...at, notBuilt: [notBuilt] }); continue; }
    // A folder the package names that is not there at all is a build not made here, never a break in the package.
    const tops = [...new Set(exportTargets(pkg).map((t) => t.target).filter((t) => t.includes('/')).map((t) => t.split('/')[0]))];
    const unmade = tops.filter((t) => !t.includes('*') && !existsSync(join(dir, t)));
    if (unmade.length) { packages.push({ ...at, notBuilt: unmade }); continue; }
    const files = list(dir);
    if (!files) { packages.push({ ...at, unread: true }); continue; }
    docs ??= docsOf(ROOT);
    packages.push({ ...at, files: files.length });
    findings.push(...packageFindings({ name: pkg.name, pkg, files, docs, siblings,
      read: (f) => { try { return readFileSync(join(dir, f), 'utf8'); } catch { return ''; } }, onDisk: (f) => existsSync(join(dir, f)), typed: existsSync(join(dir, 'tsconfig.json')) }));
  }
  return { packages, findings };
}

export function packageLines({ packages = [], findings = [] } = {}, { top = 5 } = {}) {
  const out = [], many = packages.length > 1;
  if (findings.length) {
    out.push(`What a product receives: ${findings.length} thing${findings.length === 1 ? '' : 's'} in the published package${many ? 's' : ''} would break or go missing there (advice).`);
    for (const f of findings.slice(0, top)) out.push(`  ${many ? `${f.package}: ` : ''}${f.path}: ${f.says}. To fix it, ${f.fix}.`);
    if (findings.length > top) out.push(`  … and ${findings.length - top} more, on the control center's Rules page.`);
  }
  const unmade = packages.filter((p) => p.notBuilt), unread = packages.filter((p) => p.unread);
  if (unmade.length) out.push(`Not checked: ${unmade.map((p) => p.name).join(', ')}, not built here (no ${[...new Set(unmade.flatMap((p) => p.notBuilt))].join(', ')} folder). Build ${unmade.length === 1 ? 'it' : 'them'} first, then run this again.`);
  if (unread.length) out.push(`Not checked: ${unread.map((p) => p.name).join(', ')}, npm could not list what it would pack.`);
  return out;
}
