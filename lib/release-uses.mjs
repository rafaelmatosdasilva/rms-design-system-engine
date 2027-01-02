// release-uses.mjs - which uses of a component a release really changes, one by one, with their lines.
//
// A product behind a release was told every file that names a changed component, and most of those files turned out to
// be fine: the option that went was never set there. This goes down to each use and asks what it writes:
//   • an option removed changes the uses that pass it, and a value removed the uses that pass that value
//   • a changed default changes the uses that leave the option out, which no build ever says
//   • two options no longer taken together change the uses that set both
//   • a state drawn on its own (hover, focus) or a change it does not know changes every use
// A use it cannot read (options spread from an object, a value only known when the page runs, the component handed on in
// code, an import that leads nowhere) is said as one it could not tell, with why, and is never counted as fine.
//
// Which tags are the system's component is import-uses.mjs's answer, and what a tag is given is read by page-check.mjs's
// markup reader: Vue, React, Angular and Web Components (Lit and plain custom elements) alike.
//
//   changeDetail(detail, prev, next)     → a contract change in the code's own words (its prop, its values)
//   codeBreaks(prev, next, name)         → the breaks only the code's half of two contracts shows
//   renamedBreaks(breaks, renames, …)    → the same breaks, one that is a rename carrying what it is called now
//   detailOf(change)                     → what a recorded change says, an older record's read from its sentence
//   usesOfComponent(name, files, opts)   → [{ file, line, given, spread, unread? }] every use with what it is given
//   changedUses(change, uses)            → { touched, unsure }, each use with its file and line (why, when unsure)
//   unansweredOf(changes, uses, answers) → [{ component, given, places }] the combinations in use nothing answers
//   replacementsOf(authored)             → the answers a team wrote (contract.authored.json, replacements)
//
// Pure: it reads the files it is handed and writes nothing.
import { splitSource, parseMarkup, importsOf, importedName } from './page-markup.mjs';
import { isUseOf } from './import-uses.mjs';

const fold = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const kebab = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[\s_/]+/g, '-').toLowerCase();
const pascal = (s) => String(s).replace(/(^|[-_\s/]+)(\w)/g, (m, x, c) => c.toUpperCase());
const equal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sameValue = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// ── What a release changed, in the code's words ─────────────────────────────────
// Every prop the code of a contract takes, by its own name. null when the contract holds no code half.
function codeProps(c) {
  const out = new Map();
  for (const p of c?.props ?? []) {
    const b = p.bindings?.code;
    const name = b?.prop ?? (typeof b?.attribute === 'string' ? b.attribute : null);
    if (name) out.set(name, b);
    for (const n of [...(p.conditions ?? []).map((x) => x.code), ...(p.alsoWrites ?? [])]) if (n && !out.has(String(n).split('.')[0])) out.set(String(n).split('.')[0], {});
  }
  for (const p of c?.codeOnly ?? []) if (p?.name) out.set(p.name, p);
  return out.size ? out : null;
}

const inCode = (contract, prop, value) => {
  const p = (contract?.props ?? []).find((x) => fold(x.name) === fold(prop)), b = p?.bindings?.code;
  const name = b?.prop ?? (typeof b?.attribute === 'string' ? b.attribute : null);
  if (!name || b.key) return null;
  let v = String(value);
  if (b.inverted && /^(true|false)$/i.test(v)) v = /^true$/i.test(v) ? 'false' : 'true';
  else {
    const at = (p.options ?? []).findIndex((o) => sameValue(o, v));
    v = b.valueMap?.[value] ?? (b.options ?? []).find((o) => sameValue(o, v)) ?? (at >= 0 && b.options?.length === p.options.length ? b.options[at] : v);
  }
  return { prop: name, value: String(v) };
};

export function changeDetail(detail, prev, next) {
  if (!detail || !detail.prop) return detail ?? null;
  const p = (prev?.props ?? []).find((x) => x.name === detail.prop), b = p?.bindings?.code;
  if (b?.slot) return { ...detail, slot: b.slot === true ? 'default' : b.slot };
  if (b?.key) return { ...detail, within: b.prop };
  const code = b?.prop ?? (typeof b?.attribute === 'string' ? b.attribute : null);
  if (!code) return detail;
  const now = codeProps(next)?.get(code) ?? null;
  // Figma's half moved and the code's did not: no use of the code changes.
  if (detail.what === 'prop') return { ...detail, code, ...(now ? { codeKept: true } : {}) };
  if (detail.what === 'default') {
    const known = b.default !== undefined || now?.default !== undefined;
    return { ...detail, code, ...(known ? { from: b.default ?? null, to: now?.default ?? null } : {}), ...(known && now && equal(b.default, now.default) ? { codeKept: true } : {}) };
  }
  if (detail.what === 'options') {
    const values = detail.options.map((o) => inCode(prev, detail.prop, o)?.value ?? String(o));
    const left = Array.isArray(now?.options) && Array.isArray(b.options) ? values.filter((v) => !now.options.some((o) => sameValue(o, v))) : values;
    return { ...detail, code, options: left.length ? left : values, ...(left.length ? {} : { codeKept: true }) };
  }
  return { ...detail, code };
}

// The breaks Figma's half does not show: a prop only the code has, or one whose default the code alone changed.
// Said only when both contracts were built with the code read, so a run without it never reads as everything removed.
export function codeBreaks(prev, next, name) {
  const was = codeProps(prev), is = codeProps(next), out = [];
  if (!prev || !next || !was || !is) return out;
  const gone = new Set((prev.props ?? []).filter((p) => !(next.props ?? []).some((q) => q.name === p.name)).map((p) => p.bindings?.code?.prop));
  const figma = new Map((prev.props ?? []).map((p) => [p.bindings?.code?.prop, [p, (next.props ?? []).find((q) => q.name === p.name)]]));
  for (const [n, p] of was) {
    const q = is.get(n), [fp, fq] = figma.get(n) ?? [];
    if (!q) { if (!gone.has(n)) out.push({ level: 'breaking', msg: `${name}: code prop "${n}" removed`, component: name, detail: { what: 'prop', prop: n, code: n } }); continue; }
    if ('default' in p && 'default' in q && !equal(p.default, q.default) && !(fp && fq && !equal(fp.default, fq.default)))
      out.push({ level: 'breaking', msg: `${name}: code prop "${n}" default changed (${JSON.stringify(p.default)} -> ${JSON.stringify(q.default)})`, component: name, detail: { what: 'default', prop: n, code: n, from: p.default, to: q.default } });
    if (Array.isArray(p.options) && Array.isArray(q.options)) {
      const left = p.options.filter((o) => !q.options.some((x) => sameValue(x, o)));
      const said = fp && fq && (fp.options ?? []).some((o) => !(fq.options ?? []).includes(o));
      if (left.length && !said) out.push({ level: 'breaking', msg: `${name}: code prop "${n}" removed option(s) ${left.join(', ')}`, component: name, detail: { what: 'options', prop: n, code: n, options: left.map(String) } });
    }
  }
  // Two options that could be written together and no longer can: ruled out by the team or by the code since, or
  // replaced as a pair by the team's own answer.
  const key = (o) => JSON.stringify(Object.entries(o).map(([k, v]) => [fold(k), String(v).toLowerCase()]).sort());
  const pairs = [
    ...(next.neverTogether ?? []).filter((p) => p.from === 'authored' || (p.from === 'code' && Array.isArray(prev.neverTogether))).filter((p) => !(prev.neverTogether ?? []).some((q) => key(q.props) === key(p.props))).map((p) => [p.props, 'no longer go together']),
    ...(next.replacements ?? []).filter((r) => Object.keys(r.from).length > 1 && !(prev.replacements ?? []).some((q) => key(q.from) === key(r.from))).map((r) => [r.from, 'replaced as a pair']),
  ];
  const seen = new Set();
  for (const [props, how] of pairs) {
    const together = Object.fromEntries(Object.entries(props).map(([k, v]) => { const c = inCode(prev, k, v); return c ? [c.prop, c.value] : [k, String(v)]; }));
    // An option that is gone altogether is said on its own, and one the code never had could not be written.
    const taken = Object.entries(together).every(([k, v]) => [was, is].every((m) => { const e = [...m].find(([n]) => fold(n) === fold(k))?.[1]; return e && (v === '*' || !Array.isArray(e.options) || e.options.some((o) => sameValue(o, v))); }));
    if (!taken || seen.has(key(together))) continue;
    seen.add(key(together));
    out.push({ level: 'breaking', msg: `${name}: ${Object.entries(together).map(([k, v]) => (v === '*' ? k : `${k} "${v}"`)).join(' with ')} ${how}`, component: name, detail: { what: 'pair', together } });
  }
  return out;
}

// A break that is a rename carries its own answer: the new name, or the new value in the same place (renames.mjs).
export function renamedBreaks(breaks, renames = [], prev = null, next = null) {
  return breaks.map((b) => {
    const d = b.detail;
    if (!d?.code) return b;
    for (const r of renames) {
      if (r.kind === 'prop' && d.what === 'prop' && r.from === d.prop) return { ...b, detail: { ...d, becomes: { from: { [d.code]: '*' }, to: { [r.code.to]: '*' } } } };
      if (r.kind === 'value' && d.what === 'options' && r.prop === d.prop) {
        const was = inCode(prev, r.prop, r.from), is = inCode(next, r.prop, r.to);
        if (was && is) return { ...b, detail: { ...d, becomes: { from: { [was.prop]: was.value }, to: { [is.prop]: is.value } } } };
      }
    }
    return b;
  });
}

// What a recorded change says. A record made before the detail was kept has only its sentence.
export function detailOf(change) {
  if (change?.detail) return change.detail;
  const s = String(change?.says ?? '');
  let m;
  if ((m = /prop "([^"]+)" removed option\(s\) (.+)$/.exec(s))) return { what: 'options', prop: m[1], options: m[2].split(',').map((x) => x.trim()).filter(Boolean) };
  if ((m = /prop "([^"]+)" removed$/.exec(s))) return { what: 'prop', prop: m[1] };
  if ((m = /prop "([^"]+)" default changed \((.*) -> (.*)\)$/.exec(s))) { const v = (x) => { try { return JSON.parse(x); } catch { return null; } }; return { what: 'default', prop: m[1], from: v(m[2]), to: v(m[3]) }; }
  if ((m = /state "([^"]+)" removed$/.exec(s))) return { what: 'state', state: m[1] };
  return { what: 'component' };
}

// ── What a use is given ─────────────────────────────────────────────────────────
// Split at the first of a list of operators that stands outside every bracket and quote. → [before, operator, after] | null
function splitAt(s, ops) {
  let depth = 0, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if ('([{'.includes(c)) { depth++; continue; }
    if (')]}'.includes(c)) { depth--; continue; }
    if (depth) continue;
    if (c === '?' && s[i + 1] === '.') { i++; continue; }
    const op = ops.find((o) => s.startsWith(o, i) && !(o === '?' && s[i + 1] === '?'));
    if (op) return [s.slice(0, i), op, s.slice(i + op.length)];
    if (s.startsWith('??', i) || s.startsWith('||', i) || s.startsWith('&&', i)) i++;
  }
  return null;
}
// The values an expression can come to: the ones it writes out, whether there are others it does not (open), and
// whether it can come to nothing at all (unset), which leaves the option to its default.
export function outcomes(expr) {
  let e = String(expr ?? '').trim();
  while (/^\([\s\S]*\)$/.test(e)) { let d = 0, whole = true; for (let i = 0; i < e.length - 1; i++) { if (e[i] === '(') d++; else if (e[i] === ')' && --d === 0) { whole = false; break; } } if (!whole) break; e = e.slice(1, -1).trim(); }
  e = e.replace(/\s+as\s+const$/, '');
  const lit = /^(["'`])((?:\\.|(?!\1)[\s\S])*)\1$/.exec(e);
  if (lit && !(lit[1] === '`' && lit[2].includes('${'))) return { values: [lit[2]], open: false, unset: false };
  if (/^(true|false|null|-?\d+(\.\d+)?)$/.test(e)) return { values: [e], open: false, unset: false };
  if (e === 'undefined' || e === 'void 0') return { values: [], open: false, unset: true };
  const join = (a, b) => ({ values: [...new Set([...a.values, ...b.values])], open: a.open || b.open, unset: a.unset || b.unset });
  // The ternary first: it binds loosest. Its own ":" is the one its "?" leaves over.
  const t = splitAt(e, ['?']);
  if (t) {
    let rest = t[2], depth = 0, at = -1, q = null;
    for (let i = 0, open = 0; i < rest.length; i++) {
      const c = rest[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--;
      else if (!depth && c === '?' && rest[i + 1] !== '.' && rest[i + 1] !== '?' && rest[i - 1] !== '?') open++;
      else if (!depth && c === ':' && open-- === 0) { at = i; break; }
    }
    if (at >= 0) return join(outcomes(rest.slice(0, at)), outcomes(rest.slice(at + 1)));
    return { values: [], open: true, unset: true };
  }
  const or = splitAt(e, ['??', '||']);
  if (or) { const a = outcomes(or[0]), b = outcomes(or[2]); return { values: join(a, b).values, open: a.open || b.open, unset: b.unset }; }
  const and = splitAt(e, ['&&']);
  if (and) return { values: outcomes(and[2]).values, open: true, unset: true };
  return { values: [], open: true, unset: true };
}

// Where an opening tag ends: the first > outside its quotes and braces. A template literal's ${…} is stepped over whole.
function tagEnd(t, from) {
  let q = null, depth = 0;
  for (let i = from; i < t.length; i++) {
    const c = t[i];
    if (c === '$' && t[i + 1] === '{' && !(q && q === '`')) { let d = 0; for (; i < t.length; i++) { if (t[i] === '{') d++; else if (t[i] === '}' && --d === 0) break; } continue; }
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if (c === '{') depth++;
    else if (c === '}') depth = Math.max(0, depth - 1);
    else if (c === '>' && !depth) return i;
  }
  return -1;
}

const HOLE = /^\u0001(\d+)\u0001$/;
// One opening tag's options: { given: { <folded name>: { name, values, open, unset, at } }, spread: position | -1 }.
// null when the tag cannot be read to its end.
export function readTag(raw, syntax) {
  const end = tagEnd(raw, 1);
  if (end < 0) return null;
  let tag = raw.slice(0, end + 1);
  // A template literal's holes stand for their expressions while the tag is read: a hole alone is a value, one in a
  // longer value makes it unknown, and one where an option goes may hand in any of them.
  const holes = [];
  if (syntax === 'html') {
    let out = '';
    for (let i = 0; i < tag.length; i++) {
      if (tag[i] !== '$' || tag[i + 1] !== '{') { out += tag[i]; continue; }
      let d = 0, j = i + 1; for (; j < tag.length; j++) { if (tag[j] === '{') d++; else if (tag[j] === '}' && --d === 0) break; }
      out += `\u0001${holes.push(tag.slice(i + 2, j)) - 1}\u0001`; i = j;
    }
    tag = out;
  }
  const node = parseMarkup(tag, { syntax }).children[0];
  if (!node) return null;
  const given = {}; let spread = -1;
  node.attrs.forEach((a, at) => {
    if (HOLE.test(a.raw) || /^\{\s*\.\.\./.test(a.raw) || (syntax === 'vue' && (a.raw === 'v-bind' || /^(?::|v-bind:)\[/.test(a.raw)))) { spread = at; return; }
    if (a.kind !== 'prop' && a.kind !== 'model') return;
    let v;
    if (a.kind === 'model') v = { values: [], open: true, unset: true };
    else if (a.value === true) v = { values: ['true'], open: false, unset: false };
    else if (a.value == null) v = a.bound ? { values: [], open: true, unset: true } : { values: ['true'], open: false, unset: false };
    else if (HOLE.test(a.value)) {
      v = outcomes(holes[Number(HOLE.exec(a.value)[1])]);
      // Lit's ?icon=${on} writes the attribute only when it is on; an attribute given nothing is written empty.
      if (a.raw.startsWith('?')) v = { ...v, unset: v.unset || v.open || v.values.includes('false') };
    } else if (a.value.includes('\u0001')) v = { values: [], open: true, unset: false };
    else if (!a.bound && syntax !== 'jsx' && /\{\{/.test(a.value)) v = { values: [], open: true, unset: false };
    else if (a.bound) v = outcomes(/^\{[\s\S]*\}$/.test(a.value) && (syntax === 'jsx' || syntax === 'svelte') ? a.value.slice(1, -1) : a.value);
    // An attribute written empty is a yes-or-no switched on (<x-chip icon="">).
    else v = { values: a.value === '' ? ['', 'true'] : [a.value], open: false, unset: false };
    given[fold(a.name)] = { name: a.name, at, ...v };
  });
  return { given, spread };
}

// Comments blanked where they stand, so a tag somebody commented out is no use and every line stays true.
const blank = (m) => m.replace(/[^\n]/g, ' ');
const noComments = (t, syntax) => {
  const s = String(t).replace(/<!--[\s\S]*?-->/g, blank);
  return syntax === 'jsx' ? s.replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, blank).replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, blank).replace(/^[ \t]*\/\/[^\n]*/gm, blank) : s;
};
const lineIn = (t, i) => { let n = 1; for (let k = t.indexOf('\n'); k >= 0 && k < i; k = t.indexOf('\n', k + 1)) n++; return n; };

// A tag in a document: read as the framework its own options are written in.
const docSyntax = (raw) => (/[\s"'](?:\[|\()[\w.(]+[\])]/.test(raw) ? 'angular' : /\s(?:[:@#]|v-)[\w[]/.test(raw) ? 'vue' : /=\{|\{\s*\.\.\./.test(raw) ? 'jsx' : 'html');

// A file split into its markup and its script once, however many components are looked for in it.
const splits = new WeakMap();
const splitOf = (f) => { if (!splits.has(f)) { const src = splitSource(f.path ?? f.file, String(f.text ?? '')); splits.set(f, { ...src, clean: src.syntax ? noComments(src.markup, src.syntax) : '' }); } return splits.get(f); };

// Every use of a component in a set of files. files: [{ file, text, doc?, links? }], linksOf(f) → import-uses.mjs's reading.
// cls: the class it is drawn by, where the system says one: an element with that class is a use too.
export function usesOfComponent(name, files = [], { linksOf = (f) => f.links ?? null, cls = null, defined = null } = {}) {
  const out = [];
  const Tag = pascal(name), tag = kebab(name);
  const forms = [Tag, ...(tag.includes('-') ? [tag] : []), ...(/^[a-z]+(-[a-z0-9]+)+$/.test(name) ? [name] : [])];
  const byName = new RegExp(`<(${[...new Set(forms)].map(esc).join('|')})(?=[\\s/>]|$)`, 'g');
  const className = cls ? /^[.#]?([A-Za-z][\w-]*)/.exec(String(cls))?.[1] : null;
  const byClass = className ? new RegExp(`(?:class|className)\\s*=\\s*(?:\\{\\s*)?(["'\`])([^"'\`]*(?<![\\w-])${esc(className)}(?![\\w-])[^"'\`]*)\\1`, 'g') : null;
  for (const f of files) {
    const text = String(f.text ?? '');
    if (/\.(css|scss|less)$/i.test(f.file)) continue;
    if (f.doc) {
      for (const m of text.matchAll(byName)) {
        const raw = text.slice(m.index), end = tagEnd(raw, 1), one = end < 0 ? raw : raw.slice(0, end + 1);
        out.push({ file: f.file, line: lineIn(text, m.index), doc: true, ...(readTag(one, docSyntax(one)) ?? { given: {}, spread: -1, unread: 'its example is cut short' }) });
      }
      continue;
    }
    const src = splitOf(f);
    if (!src.syntax) continue;
    const markup = src.clean;
    // A class file's markup stands where it stood in the file, so its ${…} are read from the file itself.
    const page = /\.html?$/i.test(f.file), full = src.syntax === 'html' && !page && markup.length === text.length ? text : markup;
    // A page's own file may be an Angular template or hold Vue's: each tag is read by how its options are written.
    const read = (at) => { const raw = full.slice(at); if (!page) return readTag(raw, src.syntax); const e = tagEnd(raw, 1), k = e < 0 ? 'html' : docSyntax(raw.slice(0, e + 1)); return readTag(raw, k === 'jsx' ? 'html' : k); };
    const links = linksOf(f), first = src.line - 1, taken = new Set();
    const add = (at, more = {}) => { taken.add(at); out.push({ file: f.file, line: first + lineIn(markup, at), at, ...(read(at) ?? { given: {}, spread: -1, unread: 'its tag could not be read to its end' }), ...more }); };
    for (const u of (links?.uses ?? []).filter((x) => isUseOf(x, name, defined))) if (u.at != null && markup[u.at] === '<') add(u.at);
    for (const u of links?.unfollowed ?? []) if (fold(u.name) === fold(name) && u.at != null && markup[u.at] === '<') add(u.at, { unread: `where it comes from could not be followed: ${u.why}` });
    for (const m of markup.matchAll(byName)) if (!taken.has(m.index) && !links?.covered?.has(m[1])) add(m.index);
    // Its class on an element the page draws by hand: which options it stands for is only in the class names.
    if (byClass) for (const m of markup.matchAll(byClass)) {
      const at = markup.lastIndexOf('<', m.index);
      if (at < 0 || taken.has(at)) continue;
      taken.add(at);
      out.push({ file: f.file, line: first + lineIn(markup, m.index), given: {}, spread: -1, classes: m[2].split(/\s+/).filter((c) => c.startsWith(className) && c !== className).map((c) => fold(c.slice(className.length))), unread: `it is written by its class (${className}), which does not say every option` });
    }
    // The component handed on in code, never written as a tag there: made by a call, or picked as the page runs.
    const script = String(src.script ?? '');
    const imps = importsOf(script);
    const local = [...imps.keys()].find((k) => { const as = importedName(imps, k); return fold(as === 'default' || !as ? k : as) === fold(name) || (as === 'default' && fold(String(imps.get(k)).split('/').pop().replace(/\.\w+$/, '')) === fold(name)); });
    const covered = links ? links.own.some((o) => o.local === local) : false;
    if (local && !covered) {
      const code = noComments(script, 'jsx').replace(/\/\/[^\n'"`]*$/gm, blank)
        .replace(/\b(?:import|export)\s*(?:type\s*)?[^'";()=]*?\bfrom\s*['"][^'"]*['"]/g, blank).replace(/\bexport\s*\{[^}]*\}/g, blank)
        .replace(/\bcomponents\s*:\s*\{[^}]*\}/g, blank).replace(/\b(?:imports|exports|declarations)\s*:\s*\[[^\]]*\]/g, blank)
        .replace(/\b(?:view|content)(?:Child|Children)(?:\.required)?(?:<[^>]*>)?\([^)]*\)[^;\n]*/gi, blank);
      const at = new RegExp(`(?<![\\w$.<'"\`/-])(?<!typeof\\s+)${esc(local)}(?![\\w$-])(?!\\s*=[^=>])`).exec(code);
      const is = /<component\b[^>]*(?::|v-bind:)is\s*=/.exec(markup);
      const lineOf = () => { const i = text.indexOf(script); return at ? (script === text ? lineIn(text, at.index) : i >= 0 ? lineIn(text, i + at.index) : 1) : first + lineIn(markup, is.index); };
      if (at || (is && src.syntax === 'vue')) out.push({ file: f.file, line: lineOf(), given: {}, spread: -1, unread: at ? 'it is handed on in code, not written as a tag' : 'the page picks its component as it runs' });
    }
    if (src.syntax === 'vue') {
      // A Vue file that draws in JSX, or in a template language this does not read.
      const drawn = [Tag, ...(local ? [local] : [])];
      if (/<script\b[^>]*\blang\s*=\s*["'][jt]sx["']/i.test(text) && !covered) for (const m of noComments(text, 'jsx').matchAll(new RegExp(`<(?:${[...new Set(drawn)].map(esc).join('|')})(?=[\\s/>])`, 'g'))) if (!/<template\b/i.test(text) || m.index > text.search(/<script\b/i)) out.push({ file: f.file, line: lineIn(text, m.index), ...(readTag(text.slice(m.index), 'jsx') ?? { given: {}, spread: -1, unread: 'its tag could not be read to its end' }) });
      const lang = /<template\b[^>]*\blang\s*=\s*["'](?!html)([\w-]+)["']/i.exec(text)?.[1];
      const named = lang && new RegExp(`(?<![\\w-])(?:${[...new Set([...forms, ...drawn])].map(esc).join('|')})(?![\\w-])`).exec(src.markup);
      if (named) out.push({ file: f.file, line: first + lineIn(src.markup, named.index), given: {}, spread: -1, unread: `its template is written in ${lang}, which is not read` });
    }
    // A custom element made by its tag's name.
    for (const m of script.matchAll(new RegExp(`\\bcreateElement\\(\\s*['"](${[...new Set([tag, ...(links?.uses ?? []).filter((x) => isUseOf(x, name, defined) && x.tag).map((x) => x.tag)])].map(esc).join('|')})['"]`, 'g'))) {
      const i = text.indexOf(m[0]);
      out.push({ file: f.file, line: i < 0 ? 1 : lineIn(text, i), given: {}, spread: -1, unread: 'it is made in code, not written as a tag' });
    }
  }
  return passedOn(out, files);
}

// A Vue component whose root is the use hands it whatever it is given and does not declare, with nothing written to say
// so. Each such use carries the options other files give that component, so a value set from outside is not missed.
function passedOn(uses, files) {
  for (const u of uses) {
    if (u.at == null || !/\.vue$/i.test(u.file)) continue;
    const f = files.find((x) => x.file === u.file), src = splitOf(f);
    if (/\binheritAttrs\s*:\s*false/.test(src.script)) continue;
    const markup = src.clean, roots = parseMarkup(markup, { syntax: 'vue' }).children;
    if (roots.length !== 1 || roots[0].at !== u.at) continue;
    const me = pascal(u.file.split('/').pop().replace(/\.vue$/i, '')), re = new RegExp(`<(?:${esc(me)}|${esc(kebab(me))})(?=[\\s/>])`, 'g');
    for (const g of files) {
      if (g === f || g.doc || !/\.(vue|jsx|tsx)$/i.test(g.file)) continue;
      const text = String(g.text ?? '');
      for (const m of text.matchAll(re)) {
        const t = readTag(text.slice(m.index), /\.vue$/i.test(g.file) ? 'vue' : 'jsx');
        for (const k of Object.keys(t?.given ?? {})) (u.outside ??= {})[k] ??= `${me} hands on what it is given, and ${g.file}:${lineIn(text, m.index)} sets ${t.given[k].name}`;
        if (t && t.spread >= 0) u.outside = { ...(u.outside ?? {}), '*': `${me} hands on what it is given, and ${g.file}:${lineIn(text, m.index)} spreads its options` };
      }
    }
  }
  return uses;
}

// ── Which uses a change touches ─────────────────────────────────────────────────
// Drawn on its own, whatever a use is given.
const DRAWN = new Set(['hover', 'hovered', 'focus', 'focused', 'focusvisible', 'active', 'pressed', 'rest', 'default', 'enabled', 'visited']);
const SPREAD = 'its options come from an object, read only when the page runs';

// Whether a use gives an option a value of a list ('*': any): 'yes', 'no', or why it cannot be told.
function gives(u, prop, values) {
  const k = fold(prop), g = u.given[k];
  if (!g) return u.spread >= 0 ? SPREAD : u.outside?.[k] ?? u.outside?.['*'] ?? 'no';
  if (values === '*') return 'yes';
  if (u.spread > g.at) return SPREAD;
  if (g.values.some((v) => values.some((x) => sameValue(x, v)))) return 'yes';
  return g.open ? `${g.name} takes a value only known when the page runs` : 'no';
}

function judge(d, u) {
  if (d.what === 'component' || (d.what === 'state' && DRAWN.has(fold(d.state)))) return 'yes';
  const prop = d.code ?? d.prop;
  if (u.classes) {
    const gone = d.what === 'options' ? d.options : d.what === 'prop' ? [d.code ?? d.prop] : d.what === 'state' ? [d.state] : [];
    return gone.some((v) => u.classes.includes(fold(v))) ? 'yes' : u.unread;
  }
  if (u.unread) return u.unread;
  if (d.what === 'state') { const g = u.given[fold(d.state)]; return g && !g.open && g.values.every((v) => v === 'false') ? 'no' : gives(u, d.state, '*'); }
  if (d.slot) return `${d.prop} is content placed inside it, which is not read`;
  if (d.within) return `${d.prop} is set inside ${d.within}, which is not read`;
  if (d.what === 'prop') return gives(u, prop, '*');
  if (d.what === 'options') return gives(u, prop, d.options);
  if (d.what === 'pair') {
    const each = Object.entries(d.together).map(([p, v]) => gives(u, p, v === '*' ? '*' : [v]));
    return each.includes('no') ? 'no' : each.find((x) => x !== 'yes') ?? 'yes';
  }
  if (d.what === 'default') {
    const g = u.given[fold(prop)];
    if (!g) { const o = gives(u, prop, '*'); return o === 'no' ? 'yes' : o; }
    if (u.spread > g.at) return SPREAD;
    if (g.open) return g.unset ? `${g.name} takes a value only known when the page runs, and with none the new default applies` : 'no';
    return g.unset ? 'yes' : 'no';
  }
  return 'the change is not one this can read';
}

// What a use writes of what a change took away, as it reads on its tag: size="xl", or dense alone.
function wroteOf(d, u) {
  if (!['prop', 'options', 'pair'].includes(d.what)) return null;
  const one = (p, vs) => { const g = u.given[fold(p)], v = vs === '*' ? (g?.values ?? []).filter((x) => x && x !== 'true') : (g?.values ?? []).filter((x) => vs.some((o) => sameValue(o, x))), n = g?.name ?? p; return v.length === 1 && !(vs === '*' && g.open) ? `${n}="${v[0]}"` : n; };
  return d.what === 'pair' ? Object.entries(d.together).map(([p, v]) => one(p, v === '*' ? '*' : [v])).join(' ') : one(d.code ?? d.prop, d.what === 'options' ? d.options : '*');
}
// The answers that say what to write instead at this use: the change's own rename, or the team's.
function answersAt(d, u, answers) {
  const props = d.what === 'pair' ? Object.keys(d.together) : ['prop', 'options'].includes(d.what) ? [d.code ?? d.prop] : [];
  return [...(d.becomes ? [d.becomes] : []), ...answers].filter((a) => props.every((p) => Object.keys(a.from).some((k) => fold(k) === fold(p))) && Object.entries(a.from).every(([k, v]) => gives(u, k, v === '*' ? '*' : [v]) === 'yes'));
}

// answers: the team's, given when what to do at each use is wanted too. A touched use then carries wrote and answers.
export function changedUses(change, uses = [], answers = null) {
  const d = detailOf(change), touched = [], unsure = [];
  if (d.codeKept) return { touched, unsure };
  // The record may hold only Figma's name for the option. A use that writes it proves the code calls it the same.
  const nameless = d.prop && !d.code && !d.slot && !d.within && !uses.some((u) => u.given[fold(d.prop)]);
  for (const u of uses) {
    const said = nameless && !u.unread ? `the release does not say what ${d.prop} is called in the code` : judge(d, u);
    const at = { file: u.file, line: u.line, ...(u.doc ? { doc: true } : {}) };
    if (said === 'yes') touched.push(!answers || !u.given ? at : { ...at, ...(wroteOf(d, u) ? { wrote: wroteOf(d, u) } : {}), ...(answersAt(d, u, answers).length ? { answers: answersAt(d, u, answers) } : {}) }); else if (said !== 'no') unsure.push({ ...at, why: said });
  }
  return { touched, unsure };
}

// ── What the migration has no answer for ────────────────────────────────────────
// contract.authored.json, components.<name>.replacements: [{ from: { variant: "outline", size: "xs" }, to: { look: "quiet" }, why? }].
// '*' in from is any value. from and to are written in the code's names or Figma's.
export function replacementsOf(entry) {
  return (Array.isArray(entry?.replacements) ? entry.replacements : []).filter((r) => r && typeof r.from === 'object' && r.from && Object.keys(r.from).length)
    .map((r) => ({ from: Object.fromEntries(Object.entries(r.from).map(([k, v]) => [k, String(v)])), to: r.to && typeof r.to === 'object' ? Object.fromEntries(Object.entries(r.to).map(([k, v]) => [k, String(v)])) : {}, ...(r.why ? { why: String(r.why) } : {}) }));
}

const LATER = 'a value only known when the page runs';
// changes: one component's, of one release, a rename among them its own answer. answers: [{ from, to }], the team's.
export function unansweredOf(changes = [], uses = [], answers = []) {
  const groups = new Map();
  const ds = changes.map((c) => [c, detailOf(c)]).filter(([, d]) => !d.codeKept && ['prop', 'options', 'pair'].includes(d.what) && !d.slot && !d.within);
  if (!ds.length) return [];
  answers = [...answers, ...ds.map(([, d]) => d.becomes).filter(Boolean)];
  const hit = new Map(ds.map(([c, d]) => [d, new Set(changedUses(c, uses).touched.map((t) => `${t.file}:${t.line}`))]));
  for (const u of uses) {
    if (u.unread) continue;
    const given = {};
    for (const [, d] of ds) {
      if (!hit.get(d).has(`${u.file}:${u.line}`) || judge(d, u) !== 'yes') continue;
      for (const p of d.what === 'pair' ? Object.keys(d.together) : [d.code ?? d.prop]) {
        const g = u.given[fold(p)]; if (!g) continue;
        const gone = d.what === 'options' ? g.values.filter((v) => d.options.some((o) => sameValue(o, v))) : d.what === 'pair' && d.together[p] !== '*' ? [d.together[p]] : g.values.filter(Boolean);
        given[g.name] = gone.length ? gone : [LATER];
      }
    }
    if (!Object.keys(given).length) continue;
    // Each combination it can come to, held to the answers: covered when what they start from is every part of it.
    let combos = [{}];
    for (const [k, vs] of Object.entries(given)) combos = combos.flatMap((c) => vs.map((v) => ({ ...c, [k]: v }))).slice(0, 64);
    for (const c of combos) {
      const covered = new Set();
      const has = (k, v) => { const own = Object.entries(c).find(([n]) => fold(n) === fold(k)); if (own) return v === '*' || sameValue(own[1], v); return gives(u, k, v === '*' ? '*' : [v]) === 'yes'; };
      for (const a of answers) if (Object.entries(a.from).every(([k, v]) => has(k, v))) Object.keys(a.from).forEach((k) => covered.add(fold(k)));
      if (Object.keys(c).every((k) => covered.has(fold(k)))) continue;
      const id = JSON.stringify(Object.entries(c).sort());
      if (!groups.has(id)) groups.set(id, { component: changes[0].name, given: c, places: [] });
      groups.get(id).places.push({ file: u.file, line: u.line });
    }
  }
  return [...groups.values()].sort((a, b) => b.places.length - a.places.length);
}

// A combination as it reads on a tag.
export const givenText = (given) => Object.entries(given).map(([k, v]) => (v === LATER ? `${k} with ${LATER}` : `${k}="${v}"`)).join(' ');
