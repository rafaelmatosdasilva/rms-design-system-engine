// usage-makes.mjs - what a product known by its repository makes without the system, and the options it sets, today and
// before. The rules are the ones a product whose page is one file is counted by, so one number means one thing:
//
//   hardcoded  raw-census.mjs: a value typed in a style where a token of the system holds the same for that kind of
//              property. A token of the system given a value is no such place: that is a change to the token.
//   outside    usage-details.mjs: a class of the product's own that gives an element two looks, on an element with none
//              of the system's classes.
//   own        own-versions.mjs: a component of the system the product draws itself, by its animation or by its name.
//   options    usage-details.mjs optionUses, read from what is written on each use of a component, since code that
//              imports one sets an option by a prop, an attribute or an input and never by a class.
//
// In a repository a class and its style are in different files, so each use of a class is led to the style that reaches
// it: the module it imports, its own component's styles, else the nearest stylesheet of its package or of one that
// package depends on. Only a plain element counts (a div, a button). What a class does on a component, the product's or
// anybody's, is not said in the file that puts it there, so it is left out rather than guessed. Styles are read where a
// style is written (a stylesheet, a <style> block, a Lit css`…`, an Angular component's styles, a styled…`…`), never in
// a style attribute, as on a page. Files a product installs, builds, minifies, copies in or tests with are not read.
//
//   makesReader(ROOT, cfg, { css, components }) → { sign, read(text, file), values, versions, rebuilt(tries, used, product) }
//        values: whether a token of the system holds a value to look for, versions: whether a component of it is known by a
//        class (else hardcoded values, or rebuilt components, are not counted at all)
//   makesToday(dir, reader, { places, product }) → { hardcoded?, own?, outside }, as usageNow.products has them, each
//        place with its file. places: { component: times } the product uses
//   makesByDay(products, reader, { ends, keep, uses }) → { <key>: [{ hardcoded?: [[value, token, times]], own?: [name],
//        outside: [[class, times]] } | null, ...] }. products: [{ key, dir, name }] · uses: usage-days.mjs usesByDay
//   optionsSet(uses, components) → { component: [{ option, on, off, unread }] }. uses: [{ name, open, file }]
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scriptStyles, styleOnly } from './a11y-static.mjs';
import { editTruth } from './edit-check.mjs';
import { angularSelectors, squash } from './import-uses.mjs';
import { leftOutOfGit } from './made-pages.mjs';
import { norm, ownIn, ownSetup, stripComments } from './own-versions.mjs';
import { splitSource } from './page-markup.mjs';
import { censusText, censusTokens } from './raw-census.mjs';
import { isTestFolder } from './test-files.mjs';
import { commitsAt, readBlobs, treeOf } from './usage-days.mjs';
import { STATE, looksOf } from './usage-details.mjs';
import { SKIP, WRITTEN, bare, writes } from './usage-tokens.mjs';

const STYLE = /\.(css|scss|sass|less|pcss|styl)$/i, SCRIPT = /\.([mc]?[jt]s|jsx|tsx)$/i, SHEET = /\.(css|scss|sass|less)(\?.*)?$/i;
const NATIVE = /^[a-z][a-z0-9]*$/;   // a dash is a component of somebody's
const sha = (t) => createHash('sha1').update(t).digest('hex');
const slashed = (p) => p.split(sep).join('/');
// A file somebody else wrote and the product keeps a copy of, or one a tool made: a library's banner with its version, a
// note that it is generated, or a line nobody types.
const copied = (t) => /^\s*(@charset[^;]*;\s*)?\/\*!?[^/]{0,400}?\bv?\d+\.\d+\.\d+\b/.test(t.slice(0, 600)) || /@generated\b|\bdo not edit\b/i.test(t.slice(0, 600)) || /[^\n]{3000}/.test(t);

// ── The styles of a text, nested rules written out ──
// Each class with a rule of its own → [its looks as bits, the animations it plays, whether it is global by :global].
export function classStyles(text) {
  const t = String(text ?? '').replace(/#\{[^{}]*\}/g, (m) => '%'.repeat(m.length)), out = {}, keyframes = [], stack = [{ sels: null, decls: [], skip: false }];
  const outside = (s) => { const l = ['']; let d = 0; for (const c of s) { if (c === '(') d++; else if (c === ')') d--; if (c === ',' && !d) l.push(''); else l[l.length - 1] += c; } return l.map((x) => x.trim()).filter(Boolean); };
  const give = (f) => {
    if (!f.sels || f.skip || !f.decls.length) return;
    const looks = looksOf(f.decls).reduce((a, i) => a | (1 << i), 0);
    const plays = f.decls.filter(([p]) => p.startsWith('animation')).map(([p, v]) => `${p}:${v}`).join(';');
    for (const s of f.sels) {
      const global = /:global\b/.test(s), plain = s.replace(/:{1,2}(?:global|local|deep|ng-deep|v-deep|host)\b(?:\(([^)]*)\))?/g, ' $1 ').trim(), own = /(?:^|[\s>+~])\.([a-zA-Z_][\w-]*)$/.exec(plain)?.[1];
      for (const [, n] of plain.matchAll(/\.([a-zA-Z_][\w-]*)/g)) {
        const had = Object.hasOwn(out, n) ? out[n] : (out[n] = [0, '', global]);
        if (n === own) had[0] |= looks;
        if (plays && !had[1].includes(plays)) had[1] += `${plays};`;
      }
    }
  };
  const decl = (s) => { const m = /^\s*([a-z-]+)\s*:\s*([\s\S]+)$/i.exec(s); if (m) stack.at(-1).decls.push([m[1].toLowerCase(), m[2].trim()]); };
  let from = 0, deep = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '"' || c === "'") { const e = /["'\n]/.exec(c === '"' ? t.slice(i + 1, i + 2000).replace(/'/g, ' ') : t.slice(i + 1, i + 2000).replace(/"/g, ' ')); if (e && e[0] === c) i += e.index + 1; }
    else if (c === '(') deep++;
    else if (c === ')') deep = Math.max(0, deep - 1);
    else if (deep && c !== '{') continue;
    else if (c === ';') { decl(t.slice(from, i)); from = i + 1; }
    else if (c === '{') {
      deep = 0;
      const head = t.slice(from, i).trim(), up = stack.at(-1), name = /^@(?:-\w+-)?keyframes\s+([\w-]+)/.exec(head)?.[1];
      from = i + 1;
      if (name) { let d = 1, j = i + 1; for (; j < t.length && d; j++) d += t[j] === '{' ? 1 : t[j] === '}' ? -1 : 0; keyframes.push([name, t.slice(i + 1, j - 1).replace(/\s+/g, ' ')]); i = j - 1; from = j; continue; }
      const root = /^@at-root\s+(.+)$/s.exec(head)?.[1];
      // A mixin's body is styled where it is taken in, and a condition stands around the rule it is in.
      if (/^@(mixin|function|font-face|page|property)\b/.test(head)) stack.push({ sels: null, decls: [], skip: true });
      else if (!root && (!head || head[0] === '@' || /^[\w-]+\s*:$/.test(head))) stack.push({ sels: up.sels, decls: [], skip: up.skip });
      else {
        const own = outside(root ?? head), sels = (root || !up.sels ? own.map((s) => s.replace(/&/g, '')) : up.sels.flatMap((p) => own.map((s) => (s.includes('&') ? s.replace(/&/g, p) : `${p} ${s}`)))).slice(0, 100);
        stack.push({ sels, decls: [], skip: up.skip });
      }
    } else if (c === '}') { deep = 0; decl(t.slice(from, i)); from = i + 1; if (stack.length > 1) give(stack.pop()); }
  }
  return { c: out, k: keyframes };
}

// ── What is written on an element ──
// From a brace to the one that closes it, quotes read over. → the index after it
function closed(t, i) {
  let d = 0, q = '';
  for (; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '\\') i++; else if (q === '`' && c === '$' && t[i + 1] === '{') i = closed(t, i + 1) - 1; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if (c === '{') d++;
    else if (c === '}' && !--d) return i + 1;
  }
  return t.length;
}
// An opening tag's attributes: [{ name, value, code }]. code: the value is an expression. value null: written alone.
// A name '…' is everything an object holds, handed on at once.
export function attributesOf(open) {
  const t = String(open), out = []; let i = /^<[^\s/>]*/.exec(t)?.[0].length ?? 0;
  while (i < t.length) {
    const c = t[i];
    if (/[\s/>,]/.test(c)) { i++; continue; }
    if (c === '{' || (c === '$' && t[i + 1] === '{')) { const e = closed(t, c === '{' ? i : i + 1); if (/^\$?\{\s*\.\.\./.test(t.slice(i, e))) out.push({ name: '…', value: t.slice(i, e), code: true }); i = e; continue; }
    const name = /^[^\s=/>"'`{}]+/.exec(t.slice(i, i + 200))?.[0]; if (!name) { i++; continue; }
    i += name.length; const eq = /^\s*=\s*/.exec(t.slice(i, i + 200));
    if (!eq) { out.push({ name, value: null, code: false }); continue; }
    i += eq[0].length; const q = t[i];
    if (q === '"' || q === "'") { let e = i + 1; while (e < t.length && t[e] !== q) e = t[e] === '$' && t[e + 1] === '{' ? closed(t, e + 1) : e + 1; out.push({ name, value: t.slice(i + 1, e), code: false }); i = e + 1; }
    else if (q === '{' || (q === '$' && t[i + 1] === '{')) { const a = q === '{' ? i : i + 1, e = closed(t, a); out.push({ name, value: t.slice(a + 1, e - 1), code: true }); i = e; }
    else { const v = /^[^\s>]*/.exec(t.slice(i))[0]; out.push({ name, value: v, code: false }); i += v.length || 1; }
  }
  return out;
}

// The classes an expression or a plain value names: words, members of a style module ([local, name]), and the ends of
// names whose start is worked out as the page runs (`${prefix}--btn`).
function classesIn(value, code, binds, got) {
  const words = (s, before, after) => { const l = s.split(/\s+/).filter(Boolean); if (before && l.length && !/^\s/.test(s)) got.ends.push(l.shift()); if (after && l.length && !/\s$/.test(s)) l.pop(); got.names.push(...l.filter((w) => /^[a-zA-Z_][\w-]*$/.test(w))); };
  // Plain words with holes in them, each hole an expression.
  const mixed = (s) => { let from = 0, held = false; for (let i = 0; i < s.length; i++) { const two = s.slice(i, i + 2); if (two !== '${' && two !== '{{') continue; const e = closed(s, two === '${' ? i + 1 : i); words(s.slice(from, i), held, true); classesIn(s.slice(i + 2, e - (two === '${' ? 1 : 2)), true, binds, got); from = e; i = e - 1; held = true; } words(s.slice(from), held, false); };
  if (!code) { mixed(value); return; }
  let t = value.replace(/([!=]==?\s*)(["'])[^"'\n]*\2/g, '$1 ').replace(/(["'])[^"'\n]*\1(\s*[!=]==?)/g, ' $2');
  t = t.replace(/([A-Za-z_$][\w$]*)(?:\??\.([A-Za-z_]\w*)|(?:\?\.)?\[\s*(["'`])([\w-]+)\3\s*\])/g, (m, l, a, q, b) => { if (!binds.has(l)) return m; got.members.push([l, a ?? b]); return ' '.repeat(m.length); });
  let rest = '';
  for (let i = 0; i < t.length; i++) {
    const q = t[i];
    if (q === '`') { let e = i + 1; while (e < t.length && t[e] !== '`') e = t[e] === '$' && t[e + 1] === '{' ? closed(t, e + 1) : e + 1; mixed(t.slice(i + 1, e)); i = e; rest += ' '; }
    else if (q === '"' || q === "'") { let e = t.indexOf(q, i + 1); if (e < 0) e = t.length; words(t.slice(i + 1, e)); i = e; rest += ' '; }
    else rest += q;
  }
  for (const m of rest.matchAll(/(?:^\s*|[{,]\s*)([A-Za-z_][\w-]*)\s*:(?!:)/g)) got.names.push(m[1]);
}
const CLASS = /^(class|className|:class|v-bind:class|\[class\]|\[className\]|\[ngClass\]|ngClass)$/;

// ── One file, read once however many days hold it ──
// → { h: [[line, kind, value, token]], s: its styles, e: [[line, names, members]], b: { local: style file }, u: an
// Angular component's style files, i: the files a script imports } , each only where there is any.
function fileReader({ tokens, tokenNames, isSystem, isPart, selectors }) {
  const hard = (css) => (!tokens ? [] : censusText(css.replace(/(^|[\s;{(])\$(?=[\w-]+\s*:)/gm, '$1--'), tokens, { exact: true })
    .filter((x) => tokenNames.has(x.token) && !tokenNames.has(x.prop)).map((x) => [x.line, x.kind, x.value, x.names ? tokenFor(x.prop, x.names) : x.token]));
  return (text, file) => {
    if (/(^|\/)package\.json$/.test(file)) { try { const p = JSON.parse(text); return { p: p.name ?? '', d: Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.peerDependencies }) }; } catch { return { p: '', d: [] }; } }
    const raw = String(text ?? ''); if (!raw || raw.length > WRITTEN || copied(raw)) return {};
    const t = bare(raw, !/\.(css|pcss|html?)$/i.test(file)), out = {};
    const css = STYLE.test(file) ? t : SCRIPT.test(file) ? (/css\s*`|styled|@Component|<style/.test(t) ? scriptStyles(t) : '') : /<style/i.test(t) ? styleOnly(t) : '';
    if (css.trim()) { const h = hard(css), s = /\.(sass|styl)$/i.test(file) ? null : classStyles(css); if (h.length) out.h = h; if (s && (Object.keys(s.c).length || s.k.length)) out.s = s; }
    if (STYLE.test(file)) return out;
    const binds = new Map([...t.matchAll(/import\s+(?:\*\s+as\s+)?([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+)["']/g), ...t.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*require\(\s*["']([^"']+)["']/g)].filter((m) => SHEET.test(m[2])).map((m) => [m[1], m[2].replace(/\?.*$/, '')]));
    if (/<style[^>]*\bmodule\b/i.test(t)) binds.set('$style', '');
    if (binds.size) out.b = Object.fromEntries(binds);
    const meta = /@Component\s*\(\s*\{([\s\S]*?)\}\s*\)\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\b/.exec(t)?.[1], urls = meta && /\bstyleUrls?\s*:\s*(\[[^\]]*\]|["'`][^"'`]*["'`])/.exec(meta)?.[1];
    if (urls) out.u = [...urls.matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
    if (!/class/i.test(t) || !t.includes('<')) return out;
    let src; try { src = splitSource(file, t, { read: () => '' }); } catch { return out; }
    if (!src.syntax || !src.markup) return out;
    const script = SCRIPT.test(file), inPlace = script && src.syntax !== 'jsx' && src.markup.length === t.length;   // its markup stands where the file has it
    if (script && src.syntax === 'html') out.i = [...t.matchAll(/from\s+["'](\.[^"']+)["']/g)].map((m) => m[1]);
    // One cx() for a whole module: classNames.bind(styles).
    const bound = /\.bind\(\s*([A-Za-z_$][\w$]*)\s*\)/.exec(t)?.[1], els = []; let line = src.line, seen = 0;
    for (const m of src.markup.matchAll(/<([a-z][\w.:-]*)(?=[\s/>])/g)) {
      if (!NATIVE.test(m[1])) continue;
      let i = m.index + m[0].length, q = '', d = 0;
      for (; i < src.markup.length && i - m.index < 6000; i++) { const c = src.markup[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'" || c === '`') q = c; else if (c === '{') d++; else if (c === '}') d--; else if (c === '>' && d <= 0) break; }
      const open = (inPlace ? t : src.markup).slice(m.index, i); if (!/class/i.test(open)) continue;
      const attrs = attributesOf(open), got = { names: [], members: [], ends: [] };
      for (const a of attrs) {
        const one = /^(?:\[class\.([\w-]+)\]|class:([\w-]+))$/.exec(a.name); if (one) { got.names.push(one[1] ?? one[2]); continue; }
        if (CLASS.test(a.name) && a.value != null) classesIn(a.value, a.code || /^[:[]|^v-/.test(a.name), binds, got);
      }
      if (!got.names.length && !got.members.length) continue;
      if (got.names.some(isSystem) || got.ends.some(isPart)) continue;   // the system's, dressed by the product
      const has = new Set(attrs.map((a) => a.name.replace(/[[\]()*]/g, '').toLowerCase()));
      if (selectors.some((s) => (!s.tag || s.tag === m[1]) && s.attrs.length && s.attrs.every((a) => has.has(a)))) continue;
      for (; seen < m.index; seen++) if (src.markup[seen] === '\n') line++;
      const names = [...new Set(got.names)], members = got.members.concat(bound && binds.has(bound) ? names.map((n) => [bound, n]) : []);
      els.push([line, bound && binds.has(bound) ? [] : names, members]);
    }
    if (els.length) out.e = els;
    return out;
  };
}
// Of the tokens that hold one value, the one made for what the property paints.
const FOR = [[/^(color|caret-color|-webkit-text-fill-color)$/, /(^|-)(text|link|foreground|fg|ink)(-|$)/], [/^(fill|stroke)$/, /(^|-)(icon|text)(-|$)/], [/^background/, /(^|-)(background|bg|surface|layer|field|fill)(-|$)/], [/^(border|outline)/, /(^|-)(border|outline|stroke|focus|divider)(-|$)/], [/^(margin|padding|gap|row-gap|column-gap)/, /(^|-)(spacing|space)(-|$)/]];
const tokenFor = (prop, names) => { const re = FOR.find(([p]) => p.test(prop))?.[1], fit = re ? names.filter((n) => re.test(n)) : []; return (fit.length ? fit : names).reduce((a, b) => (b.split('-').length < a.split('-').length ? b : a)); };

// ── A product's files together ──
// files: Map(path → what fileReader read). → { hardcoded, pieces: [{ name, places }], tries: [[class, its animations,
// places, whether it draws anything]], keyframes }
function together(files, isSystem) {
  const dirOf = (p) => posix.dirname(p), sheets = [...files.keys()].filter((p) => STYLE.test(p)), have = new Set(sheets);
  const packages = [...files].filter(([, f]) => f.d).map(([p, f]) => ({ at: dirOf(p) === '.' ? '' : dirOf(p) + '/', ...f })).sort((a, b) => b.at.length - a.at.length), home = new Map();
  const packageOf = (p) => { const d = dirOf(p); if (!home.has(d)) home.set(d, packages.find((x) => p.startsWith(x.at)) ?? null); return home.get(d); };
  // Where an import of a style leads: beside the file, else (an alias) the one file whose path ends the same.
  const byEnd = new Map(), led = new Map();
  const leads = (from, spec) => {
    const key = `${dirOf(from)}\0${spec}`; if (led.has(key)) return led.get(key);
    let at;
    if (spec.startsWith('.')) { const p = posix.normalize(posix.join(dirOf(from), spec)); at = have.has(p) ? p : null; }
    else { const end = `/${spec.replace(/^(~|@\/|~\/|src\/|\/)+/, '')}`; if (!byEnd.has(end)) byEnd.set(end, sheets.filter((p) => `/${p}`.endsWith(end))); const l = byEnd.get(end); at = l.length === 1 ? l[0] : null; }
    led.set(key, at); return at;
  };
  const scoped = new Set(sheets.filter((p) => /\.module\.\w+$/.test(p)));
  for (const [p, f] of files) for (const s of [...Object.values(f.b ?? {}), ...(f.u ?? [])]) { const at = s && leads(p, s); if (at) scoped.add(at); }
  const wide = new Map();
  for (const p of sheets) for (const [n, v] of Object.entries(files.get(p).s?.c ?? {})) if (!scoped.has(p) || v[2]) (wide.get(n) ?? wide.set(n, []).get(n)).push(p);
  const near = (a, b) => { const x = a.split('/'), y = b.split('/'); let i = 0; while (i < x.length - 1 && x[i] === y[i]) i++; return i; };
  const stylesIn = (p, n) => (p != null && files.get(p)?.s && Object.hasOwn(files.get(p).s.c, n) ? p : null);
  const reaches = (file, n) => {
    const own = stylesIn(file, n); if (own) return own;
    const part = /\.html?$/i.test(file) ? file.replace(/\.html?$/i, '.ts') : file, f = files.get(part);
    for (const s of f?.u ?? []) { const at = stylesIn(leads(part, s), n); if (at) return at; }
    if (part !== file && f?.u) { const at = stylesIn(part, n); if (at) return at; }
    // A Lit element's styles kept in a script of their own.
    for (const s of files.get(file).i ?? []) for (const p of [s, s.replace(/\.js$/, '.ts'), `${s}.ts`, `${s}.js`]) { const at = stylesIn(posix.normalize(posix.join(dirOf(file), p)), n); if (at) return at; }
    if (files.get(file).i) return null;   // nothing outside a shadow root reaches in
    const mine = packageOf(file), l = (wide.get(n) ?? []).filter((p) => { const o = packageOf(p); return o === mine || (!!o?.p && !!mine?.d.includes(o.p)); });
    return l.length ? l.reduce((a, b) => (near(b, file) > near(a, file) ? b : a)) : null;
  };
  const camel = (n) => n.replace(/-+(\w)/g, (m, c) => c.toUpperCase());
  const hardcoded = [], found = new Map();
  for (const [p, f] of files) {
    for (const [line, kind, value, token] of f.h ?? []) hardcoded.push({ file: p, line, kind, value, token });
    for (const [line, names, members] of f.e ?? []) {
      const at = names.map((n) => [n, isSystem(n) ? null : reaches(p, n)]);
      for (const [l, n] of members) {
        const spec = f.b?.[l], s = spec === '' ? p : spec ? leads(p, spec) : null, c = s && files.get(s)?.s?.c; if (!c) continue;
        const name = Object.hasOwn(c, n) ? n : Object.keys(c).find((k) => camel(k) === n); if (name) at.push([name, s]);
      }
      for (const [n, s] of at) { if (!s) continue; const k = `${s}\0${n}`, had = found.get(k) ?? found.set(k, { name: n, style: files.get(s).s.c[n], places: [] }).get(k); if (!had.places.some((w) => w.file === p && w.line === line)) had.places.push({ file: p, line }); }
    }
  }
  const bits = (v) => v.toString(2).replace(/0/g, '').length, all = [...found.values()], order = (a, b) => a.name.localeCompare(b.name);
  return { hardcoded, pieces: all.filter((x) => bits(x.style[0]) >= 2).map(({ name, places }) => ({ name, places })).sort(order),
    tries: all.map((x) => [x.name, x.style[1], x.places, x.style[0] > 0]), keyframes: all.some((x) => x.style[1]) ? [...new Map([...files.values()].flatMap((f) => f.s?.k ?? []))] : [] };
}

export function makesReader(ROOT, cfg = {}, { css = '', components = [], definedIn = {} } = {}) {
  const root = resolve(ROOT), theme = stripComments(css), truth = editTruth(root, cfg), tokenNames = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const tokens = tokenNames.size ? { ...censusTokens(css, truth.tokenByValue), sizes: truth.sizes } : null;
  // A system whose tokens hold no value a style could be compared with has none to count by.
  const holds = !!tokens && ['colours', 'sizes', 'durations', 'layers', 'shadows'].some((k) => (tokens[k] instanceof Map ? tokens[k].size : Object.values(tokens[k] ?? {}).some((v) => (v instanceof Map ? v.size : v?.length))));
  const plain = (c) => (/^\.?[\w-]+$/.test(c ?? '') ? c.replace(/^\./, '') : ''), systemClasses = new Set([...theme.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]));
  for (const c of components) if (plain(c.cls)) systemClasses.add(plain(c.cls));
  const ends = new Set([...systemClasses].filter((c) => c.includes('--')).map((c) => c.slice(c.indexOf('--'))));
  const isSystem = (n) => systemClasses.has(n), isPart = (e) => ends.has(e);
  const texts = [...new Set(Object.values(definedIn))].map((f) => { try { return readFileSync(resolve(root, f), 'utf8'); } catch { return ''; } });
  const selectors = texts.flatMap((t) => (t.includes('@Component') ? angularSelectors(t) : []));
  const read = fileReader({ tokens, tokenNames, isSystem, isPart, selectors });

  // Own versions, by the one rule every page is held to: the classes it could be about are given to it as a page of their
  // own, with the components the product uses on it. A component is known there by a class of the theme: its own, or its
  // name after the word the theme starts its classes with (.acme--tile). With no component known so, nothing is counted.
  const names = components.map((c) => c.name), known = new Set(cfg.knownReimplementations ?? []), used = (n) => `used-${norm(n)}`;
  const starts = {}; for (const c of systemClasses) { const w = /^([a-z][\w]*?)--?[a-z]/i.exec(c)?.[1]; if (w) starts[w] = (starts[w] ?? 0) + 1; }
  const start = Object.keys(starts).sort((a, b) => starts[b] - starts[a])[0], byNorm = new Map([...systemClasses].map((c) => [norm(c), c]));
  const classOf = Object.fromEntries(components.map((c) => [c.name, byNorm.get(norm(plain(c.cls))) ?? (start && starts[start] > systemClasses.size / 2 ? byNorm.get(norm(start + c.name)) : null) ?? null]));
  const setup = ownSetup({ themeText: theme, universe: names, selOf: (n) => classOf[n] }), loops = [...setup.keyframes];
  const first = new Set(setup.comps.map((c) => c.name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase().slice(0, 3))[0]).filter(Boolean));
  // One known by its name alone has to draw something: .copy that only sets a paragraph is no copy button.
  const could = ([n, plays, , drawn]) => /\binfinite\b/i.test(plays) || (drawn && first.has(n.replace(/^[^A-Za-z0-9]+/, '').toLowerCase().slice(0, 3)));
  const memo = new Map();
  const rebuilt = (tries, keyframes, uses, product = '') => {
    const l = tries.filter(could); if (!l.length) return [];
    const here = names.filter((n) => uses?.[n]), text = `<style>${keyframes.map(([n, b]) => `@keyframes ${n}{${b}}`).join('\n')}\n${l.map(([n, plays]) => `.${n}{color:inherit;${plays}}`).join('\n')}</style>${[...new Set(l.map(([n]) => n)), ...here.map(used)].map((n) => `<i class="${n}"></i>`).join('')}`;
    if (!memo.has(text)) {
      setup.keyframes.clear(); for (const [k, v] of loops) setup.keyframes.set(k, v);
      memo.set(text, [...ownIn(text, { ...setup, selOf: used })].map(([comp, set]) => ({ comp, classes: [...set].sort() })));
    }
    return memo.get(text).filter((o) => !known.has(`${product}/${o.comp}`));
  };
  // What a kept count depends on beside its commit: the system it is held to, and the code that reads.
  const code = ['usage-makes', 'usage-details', 'usage-tokens', 'raw-census', 'own-versions', 'a11y-static', 'page-check', 'edit-check', 'test-files'].map((f) => { try { return readFileSync(join(dirname(fileURLToPath(import.meta.url)), `${f}.mjs`), 'utf8'); } catch { return ''; } });
  return { values: holds, versions: setup.comps.length > 0, read, isSystem, could, rebuilt, sign: sha(JSON.stringify([css, components.map((c) => [c.name, c.cls ?? null]), selectors.map((s) => [s.tag, s.attrs]), names, code])) };
}
const reads = (rel) => writes(rel) || (/(^|\/)package\.json$/.test(rel) && !rel.split('/').slice(0, -1).some((d) => d.startsWith('.') || SKIP.test(d) || isTestFolder(d)));

// A piece that is a version of a component is counted as that, once.
const settled = (t, reader, uses, product) => { const own = reader.rebuilt(t.tries, t.keyframes, uses, product), mine = new Set(own.flatMap((o) => o.classes)); return { own, pieces: t.pieces.filter((p) => !mine.has(p.name)) }; };

export function makesToday(dir, reader, { places = {}, product = '' } = {}) {
  const files = new Map(), built = leftOutOfGit(dir);
  const walk = (d) => {
    let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const p = join(d, e.name), rel = slashed(relative(dir, p));
      if (built.has(p) || e.name.startsWith('.')) continue;
      if (e.isDirectory()) { if (!SKIP.test(e.name) && !isTestFolder(e.name)) walk(p); continue; }
      if (!e.isFile() || !reads(rel)) continue;
      try { files.set(rel, reader.read(readFileSync(p, 'utf8'), rel)); } catch { /* not readable: not counted */ }
    }
  };
  walk(dir);
  const t = together(files, reader.isSystem), { own, pieces } = settled(t, reader, places, product);
  return { ...(reader.values ? { hardcoded: t.hardcoded } : {}), ...(reader.versions ? { own: own.map((o) => ({ ...o, places: t.tries.filter(([n]) => o.classes.includes(n)).flatMap((x) => x[2]) })) } : {}), outside: pieces };
}

const times = (list, key) => { const m = new Map(); for (const x of list) { const k = JSON.stringify(key(x)); m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([k, n]) => [...JSON.parse(k), n]); };
export function makesByDay(products, reader, { ends = [], keep = null, uses = {} } = {}) {
  const out = {};
  for (const { key, dir, name = key } of products) {
    try {
      const commits = commitsAt(dir, ends); if (!commits.some(Boolean)) continue;
      const file = keep && join(keep, `${String(key).replace(/[^\w.-]+/g, '-')}.makes.json`);
      let kept = null; try { kept = file && JSON.parse(readFileSync(file, 'utf8')); } catch { /* first time */ }
      const known = kept?.sign === reader.sign ? kept.commits ?? {} : {}, got = {}, missing = [...new Set(commits.filter((c) => c && !known[c]))];
      const trees = missing.map((c) => [c, [...treeOf(dir, c)].filter(([rel]) => reads(rel))]), read = new Map(), ext = (rel) => rel.split('/').pop().split('.').slice(-2).join('.');
      const want = new Map(); for (const [, l] of trees) for (const [rel, blob] of l) want.set(`${blob} ${/^package\.json$/.test(ext(rel)) ? 'package.json' : rel.split('.').pop()}`, [blob, rel]);
      // A few thousand files at a time, each text let go once it is read.
      const all = [...want]; for (let i = 0; i < all.length; i += 2000) {
        const some = all.slice(i, i + 2000), texts = new Map(); readBlobs(dir, some.map(([, [b]]) => b), texts);
        for (const [id, [b, rel]] of some) { let r = {}; try { r = reader.read(texts.get(b) ?? '', rel); } catch { /* not readable: not counted */ } read.set(id, r); }
      }
      for (const [c, l] of trees) {
        const t = together(new Map(l.map(([rel, b]) => [rel, read.get(`${b} ${/^package\.json$/.test(ext(rel)) ? 'package.json' : rel.split('.').pop()}`)])), reader.isSystem);
        got[c] = { h: times(t.hardcoded, (x) => [x.value, x.token]), p: t.pieces.map((p) => p.name), t: t.tries.filter(reader.could).map(([n, plays, , drawn]) => [n, plays, 0, drawn]), k: t.keyframes };
      }
      const now = Object.fromEntries([...new Set(commits.filter(Boolean))].map((c) => [c, known[c] ?? got[c]]));
      if (file && missing.length) try { mkdirSync(keep, { recursive: true }); writeFileSync(file, JSON.stringify({ sign: reader.sign, commits: now })); } catch { /* counted again next time */ }
      out[key] = commits.map((c, i) => {
        if (!c) return null;
        const d = now[c], s = settled({ tries: d.t, keyframes: d.k, pieces: d.p.map((n) => ({ name: n })) }, reader, uses[key]?.[i] ?? {}, name);
        return { ...(reader.values ? { hardcoded: d.h } : {}), ...(reader.versions ? { own: s.own.map((o) => o.comp) } : {}), outside: times(s.pieces, (x) => [x.name]) };
      });
    } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* today's number alone */ }
  }
  return out;
}

// ── The options set on each use of a component ──
// An option is asked only where the code's word for it is known: a control tied to a prop, and each choice to the value
// the code takes for it. A choice left as the component has it by itself is not set. on: written, off: left out or
// given another value, unread: decided as the page runs, or handed on with everything an object holds.
function optionsOf(c) {
  const out = [], props = c.api?.props ?? null;
  for (const k of c.controls ?? []) {
    if (!/^[A-Za-z][\w-]*$/.test(k.prop ?? '') || k.number || STATE.test(String(k.label).trim()) || (k.options ?? []).some((o) => o.live)) continue;
    const prop = props?.find((p) => squash(p.name) === squash(k.prop)); if (props?.length ? !prop : !k.fromCode) continue;
    const maps = (c.codeConnect?.props ?? []).filter((p) => p.code === k.prop && p.values).map((p) => p.values), said = [...String(prop?.type ?? '').matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
    if (k.type === 'VARIANT') for (const o of k.options ?? []) {
      if (o.label === k.default) continue;
      const v = k.fromCode && !k.inFigma ? [o.label] : [...maps.map((m) => m[o.label]), ...said.filter((s) => squash(s) === squash(o.label)), ...(k.fromCode ? [o.label] : [])].filter((x) => x != null);
      if (v.length) out.push({ option: `${k.label}: ${o.label}`, prop: squash(k.prop), values: new Set(v.map(String)) });
    }
    if (k.type === 'BOOLEAN') { const isOn = k.default === true || k.default === 'true'; out.push({ option: isOn ? `${k.label}: false` : k.label, prop: squash(k.prop), values: new Set([String(!isOn)]) }); }
  }
  return out;
}
// What one tag gives each prop: a value it writes, or null for one worked out as the page runs.
export function givenOn(open, file) {
  const given = new Map(), jsx = /\.(jsx|tsx|mdx)$/i.test(file) || (/\.[mc]?js$/i.test(file) && /[\w-]=\{/.test(open)); let all = false;
  for (const a of attributesOf(open)) {
    if (a.name === '…' || a.name === 'v-bind') { all = true; continue; }
    if (/^(@|\(|v-on:|#|v-slot|\*)/.test(a.name)) continue;
    const bound = /^(:|\.|\?|\[|v-bind:|v-model:)/.test(a.name), name = squash(a.name.replace(/^(v-bind:|v-model:)/, ''));
    let v = a.value == null ? 'true' : a.value.trim();
    if (a.code || (bound && a.value != null)) { const m = /^(?:(["'`])([^"'`$]*)\1|(true|false|\d+(?:\.\d+)?))$/.exec(v); v = m ? m[2] ?? m[3] : null; }
    else if (/\$\{|\{\{/.test(v) || (!jsx && a.value && !v)) v = null;   // a hole a script fills
    else if (v === '' && a.value != null) v = 'true';
    given.set(name, v);
  }
  return { given, all };
}
export function optionsSet(uses, components) {
  const by = new Map(), out = {};
  for (const { name, open, file } of uses) {
    if (!by.has(name)) { const c = components.find((x) => x.name === name); by.set(name, c ? optionsOf(c) : []); }
    const opts = by.get(name); if (!opts.length || open == null) continue;
    const { given, all } = givenOn(open, file), list = (out[name] ??= opts.map((o) => ({ option: o.option, on: 0, off: 0, unread: 0 })));
    opts.forEach((o, i) => { const has = given.has(o.prop), v = given.get(o.prop); list[i][has ? (v == null ? 'unread' : o.values.has(v) ? 'on' : 'off') : all ? 'unread' : 'off']++; });
  }
  return out;
}
