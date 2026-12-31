// token-file-check.mjs - a team's own token files held to the format they are written in, W3C DTCG 2025.10.
//
// The engine writes its tokens in DTCG's finished version (dtcg.mjs) and holds its own exports to it (export-check.mjs),
// but a token file a team wrote by hand, or had another tool write, was read for its names, layers and values and never
// judged. A file one tool half accepts gives one value in that tool and another elsewhere, and nobody learns which tool
// is right. So each token file of the code side is read here with the line of every name in it, and what the format
// forbids, or leaves a reader unable to settle, is said with its file, its line and the section of the specification
// it breaks. Only the finished version is read: a draft's rules are never measured (the finished-standards rule), so a
// colour written as text, the draft's shape, is a finding like any other value of the wrong shape.
//
// The files are read together, as the team's tools read them: a reference may point into another file, and the same
// path held as a token in one file and as a group in another is a clash. What a group inherits ($extends, or a $ref on
// the group) is resolved before anything is judged, so an inherited token or type counts as there.
//
// What a finding says, by kind (each with the section of the Format module, or of the Color module, it breaks):
//   token-file-name       a name that holds {, } or .  (5.1.1), and two tokens whose names differ only by their
//                         capitals (5.1): advice, since the format allows it and a tool may make one name of the two
//   token-file-property   a property the format reserves, used for something else: an unknown $ property on a token
//                         (5.2) or a group (6.3), a $description that is no text (5.2.1), $extensions that are no
//                         object (5.2.3), a $deprecated that is neither true, false nor text (5.2.4), a $root that is
//                         no token (6.2), an $extends that names a token (6.4)
//   token-file-clash      one object that is a token and a group at once (6.1), the same path a token in one file and a
//                         group in another (6.1), and a name written twice in one object, where a reader keeps only one
//                         (RFC 8259, 4)
//   token-file-ref        a reference to no token, or written wrongly (7.4.5), one to no place in the file for $ref
//                         (7.1.2), references that go round in a loop (7.2.3), a group extended that is not there (6.4),
//                         and groups that extend each other (6.4.4); a reference inside a border, a shadow or any
//                         other composite value is followed as a whole one is
//   token-file-type       a token with no type of its own, of a group around it or of a token it refers to (5.2.2), a
//                         type the format does not define (5.2.2), and a type said on a token that the token it refers
//                         to does not have, or that a part of a composite value cannot take (7.4.5)
//   token-file-shape      a value whose shape does not fit its type: a colour (Color module 4.1), a dimension (8.2), a
//                         font family (8.3), a font weight (8.4), a duration (8.5), a cubic Bézier (8.6), a number
//                         (8.7), a stroke style (9.3), a border (9.4), a transition (9.5), a shadow (9.6), a gradient
//                         (9.7) or a typography (9.8); and, as advice, a colour outside sRGB with no hex fallback
//   token-file-retired    a token marked deprecated with nothing named to use instead (5.2.4): advice, never a fault
//                         of the format, which allows true, but a reader is left with no way across
//
//   TOKEN_FILE_KINDS
//   readJsonLines(text)               → { value, lineOf(path), twice: [{ path, line }] } | { error, line }
//   tokenFileFindings(files)          → [{ kind, level, file, line, token, section, says }] for [{ file, text }]
//   tokenFilesOf(ROOT, cfg)           → [{ file, text }] the token files of the code side (paths.tokenFiles, else every
//                                       .tokens and .tokens.json file, and each JSON file of a tokens folder that holds
//                                       $value), never the engine's own output
//   mayBeTokenFile(path)              → 'name' | 'folder' | null, the same rule for a file read out of git
//   tokenFileCheck(ROOT, cfg)         → { files, findings, errors, warnings }
//   tokenFileLines(result, { top, each }) → the lines a run prints
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, resolve } from 'node:path';
import { codeRoots } from './code-roots.mjs';
import { madeIn } from './made-pages.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';
import { DTCG_VERSION, tokenText } from './dtcg.mjs';
import { outsideSrgb } from './css-values.mjs';

export const TOKEN_FILE_KINDS = ['token-file-name', 'token-file-property', 'token-file-clash', 'token-file-ref', 'token-file-type',
  'token-file-shape', 'token-file-retired'];

const SPEC = `DTCG ${DTCG_VERSION}`;
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const KEY = (path) => path.join('\u0000');
const dotted = (path) => path.join('.');
const show = (v) => { const s = JSON.stringify(v); return s.length > 60 ? `${s.slice(0, 57)}…` : s; };

// ── JSON read with the line of every name ──────────────────────────────────────────────────────────────────────────
// JSON.parse keeps the last of two names that are the same and gives no line for anything, so the file is read here by
// hand: the same value JSON.parse gives, the line each name of each object starts on, and each name written twice.
export function readJsonLines(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '');
  let i = 0, line = 1;
  const lines = new Map(), twice = [];
  const fail = (why) => { const e = new Error(why); e.line = line; throw e; };
  const space = () => { for (; i < s.length; i++) { const c = s[i]; if (c === '\n') line++; else if (c !== ' ' && c !== '\t' && c !== '\r') break; } };
  const str = () => {
    if (s[i] !== '"') fail('a name or text in quotes was expected');
    let out = '';
    for (i++; i < s.length; i++) {
      const c = s[i];
      if (c === '"') { i++; return out; }
      if (c === '\n') fail('a line break inside a text');
      if (c === '\\') {
        const n = s[++i];
        if (n === 'u') { out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; }
        else out += { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[n] ?? n;
      } else out += c;
    }
    fail('a text with no end');
  };
  const value = (path) => {
    space();
    const c = s[i];
    if (c === '{') {
      i++;
      const obj = {};
      space();
      if (s[i] === '}') { i++; return obj; }
      for (;;) {
        space();
        const at = line, k = str(), p = [...path, k];
        if (Object.prototype.hasOwnProperty.call(obj, k)) twice.push({ path: p, line: at });
        lines.set(KEY(p), at);
        space();
        if (s[i] !== ':') fail('a colon after a name was expected');
        i++;
        Object.defineProperty(obj, k, { value: value(p), enumerable: true, writable: true, configurable: true });
        space();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return obj; }
        fail('a comma or } was expected');
      }
    }
    if (c === '[') {
      i++;
      const arr = [];
      space();
      if (s[i] === ']') { i++; return arr; }
      for (;;) {
        arr.push(value([...path, String(arr.length)]));
        space();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return arr; }
        fail('a comma or ] was expected');
      }
    }
    if (c === '"') return str();
    const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(s.slice(i, i + 64));
    if (!m) fail('a value was expected');
    i += m[0].length;
    return m[0] === 'true' ? true : m[0] === 'false' ? false : m[0] === 'null' ? null : Number(m[0]);
  };
  try {
    const v = value([]);
    space();
    if (i < s.length) fail('more after the end of the JSON');
    // A path's line: its own name's, else the nearest name above it that has one.
    const lineOf = (path) => { for (let n = path.length; n > 0; n--) { const l = lines.get(KEY(path.slice(0, n))); if (l) return l; } return 1; };
    return { value: v, lineOf, twice };
  } catch (e) {
    return { error: e.message, line: e.line ?? line };
  }
}

// ── The format's rules ─────────────────────────────────────────────────────────────────────────────────────────────
const TYPES = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number',
  'strokeStyle', 'border', 'transition', 'shadow', 'gradient', 'typography']);
const TOKEN_PROPS = new Set(['$value', '$type', '$description', '$extensions', '$deprecated']);
const GROUP_PROPS = new Set(['$type', '$description', '$extensions', '$deprecated', '$extends', '$root']);
const COLOR_SPACES = new Set(['srgb', 'srgb-linear', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'display-p3', 'a98-rgb',
  'prophoto-rgb', 'rec2020', 'xyz-d65', 'xyz-d50']);
const WEIGHT_NAMES = new Set(['thin', 'hairline', 'ultra-light', 'extra-light', 'light', 'normal', 'regular', 'book', 'medium',
  'semi-bold', 'demi-bold', 'bold', 'extra-bold', 'ultra-bold', 'black', 'heavy', 'extra-black', 'ultra-black']);
const STROKES = new Set(['solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'outset', 'inset']);
const SECTION = { color: 'Color module 4.1', dimension: '8.2', fontFamily: '8.3', fontWeight: '8.4', duration: '8.5',
  cubicBezier: '8.6', number: '8.7', strokeStyle: '9.3', border: '9.4', transition: '9.5', shadow: '9.6', gradient: '9.7',
  typography: '9.8' };
const COMPOSITE = { border: { color: 'color', width: 'dimension', style: 'strokeStyle' },
  transition: { duration: 'duration', delay: 'duration', timingFunction: 'cubicBezier' },
  shadow: { color: 'color', offsetX: 'dimension', offsetY: 'dimension', blur: 'dimension', spread: 'dimension' },
  typography: { fontFamily: 'fontFamily', fontSize: 'dimension', fontWeight: 'fontWeight', letterSpacing: 'dimension', lineHeight: 'number' } };

const refOf = (v) => { const m = typeof v === 'string' && /^\{([^{}]+)\}$/.exec(v.trim()); return m ? m[1].split('.') : null; };
// A JSON Pointer as the names it goes through, or null when it is not one into this file (RFC 6901).
const pointerPath = (ptr) => { const m = typeof ptr === 'string' && /^#(?:\/(.*))?$/s.exec(ptr); return m ? (m[1] == null ? [] : m[1].split('/').map((k) => k.replace(/~1/g, '/').replace(/~0/g, '~'))) : null; };
// The place $extends or a group's $ref names: {group}, #/group, or an object holding that $ref.
export const groupPath = (v) => pathOf(v);
const pathOf = (v) => refOf(v) ?? pointerPath(plain(v) ? v.$ref : v);
// A reference written wrongly: text that opens or closes with a brace and is no {group.token}.
const brokenBrace = (v) => typeof v === 'string' && /^\s*\{|\}\s*$/.test(v) && !refOf(v);
const isPointer = (v) => plain(v) && typeof v.$ref === 'string' && Object.keys(v).length === 1;
const isRef = (v) => !!refOf(v) || (plain(v) && typeof v.$ref === 'string' && Object.keys(v).length === 1);

// Why a value does not fit its type, or null. A reference inside a composite value is checked where it points, so
// here it fits; so does a $ref in the place of one number or word of a value (7.3).
const holds = (v, fits) => isPointer(v) || fits(v);
const isNumber = (v) => typeof v === 'number';
// The parts of a composite value and the type each must have: [name, its path in the value, its value, its type].
function partsOf(type, v) {
  const each = (name, list, want, at = []) => (Array.isArray(list) ? list.map((x, i) => [name, [...at, String(i)], x, want]) : []);
  if (type === 'shadow' && Array.isArray(v)) return v.flatMap((one, i) => (isRef(one) ? [['its shadow', [String(i)], one, 'shadow']] : partsOf('shadow', one).map(([n, p, x, w]) => [n, [String(i), ...p], x, w])));
  if (type === 'gradient' && Array.isArray(v)) return v.flatMap((stop, i) => (isRef(stop) ? [['its stop', [String(i)], stop, 'gradient']] : plain(stop) ? [['its color', [String(i), 'color'], stop.color, 'color'], ['its position', [String(i), 'position'], stop.position, 'number']] : []));
  if (type === 'strokeStyle' && plain(v)) return each('its dash', v.dashArray, 'dimension', ['dashArray']);
  if (type === 'fontFamily') return each('its name', v, 'fontFamily');
  return COMPOSITE[type] && plain(v) ? Object.entries(COMPOSITE[type]).filter(([k]) => k in v).map(([k, want]) => [`its ${k}`, [k], v[k], want]) : [];
}
function shapeFault(type, v) {
  if (isRef(v)) return null;
  switch (type) {
    case 'color': {
      if (!plain(v)) return 'a colour is an object of its colour space and components, never text (the draft\'s shape)';
      if (!COLOR_SPACES.has(v.colorSpace)) return `its colour space ${show(v.colorSpace)} is none the format names`;
      if (!Array.isArray(v.components) || v.components.length !== 3 || !v.components.every((c) => holds(c, (x) => isNumber(x) || x === 'none'))) return 'a colour has three components, each a number or none';
      if ('alpha' in v && !holds(v.alpha, (x) => isNumber(x) && x >= 0 && x <= 1)) return 'its alpha is a number from 0 to 1';
      if ('hex' in v && !holds(v.hex, (x) => /^#[0-9a-fA-F]{6}$/.test(String(x)))) return 'its hex fallback is six digits after #';
      return null;
    }
    case 'dimension':
      return plain(v) && holds(v.value, isNumber) && holds(v.unit, (x) => ['px', 'rem'].includes(x)) ? null : 'a dimension is a number with px or rem as its unit';
    case 'duration':
      return plain(v) && holds(v.value, isNumber) && holds(v.unit, (x) => ['ms', 's'].includes(x)) ? null : 'a duration is a number with ms or s as its unit';
    case 'number':
      return typeof v === 'number' ? null : 'a number token holds a JSON number';
    case 'fontFamily':
      return typeof v === 'string' || (Array.isArray(v) && v.length && v.every((x) => holds(x, (y) => typeof y === 'string'))) ? null : 'a font family is one name, or a list of names';
    case 'fontWeight':
      if (typeof v === 'number') return v >= 1 && v <= 1000 ? null : 'a font weight is a number from 1 to 1000';
      return typeof v === 'string' && WEIGHT_NAMES.has(v) ? null : `${show(v)} is no font weight the format names`;
    case 'cubicBezier':
      if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => holds(n, isNumber))) return 'a cubic Bézier is four numbers';
      return [v[0], v[2]].every((n) => holds(n, (x) => x >= 0 && x <= 1)) ? null : 'a cubic Bézier\'s first and third numbers are from 0 to 1';
    case 'strokeStyle':
      if (typeof v === 'string') return STROKES.has(v) ? null : `${show(v)} is no stroke style the format names`;
      if (!plain(v) || !Array.isArray(v.dashArray) || !['round', 'butt', 'square'].includes(v.lineCap)) return 'a stroke style is one of its names, or a dash list with a line cap';
      return v.dashArray.every((d) => !shapeFault('dimension', d)) ? null : 'each dash of a stroke style is a dimension';
    case 'shadow': {
      const list = Array.isArray(v) ? v : [v];
      for (const one of list) { const f = compositeFault('shadow', one); if (f) return f; if (plain(one) && 'inset' in one && typeof one.inset !== 'boolean') return 'a shadow\'s inset is true or false'; }
      return null;
    }
    case 'gradient':
      if (!Array.isArray(v)) return 'a gradient is a list of stops';
      for (const stop of v) {
        if (isRef(stop)) continue;
        if (!plain(stop) || !('color' in stop) || !('position' in stop)) return 'each stop of a gradient has a colour and a position';
        const f = shapeFault('color', stop.color) ?? (isRef(stop.position) || typeof stop.position === 'number' ? null : 'a stop\'s position is a number');
        if (f) return f;
      }
      return null;
    case 'border': case 'transition': case 'typography':
      return compositeFault(type, v);
    default:
      return null;
  }
}
function compositeFault(type, v) {
  if (!plain(v)) return `a ${type} is an object of its parts`;
  const parts = COMPOSITE[type];
  const missing = Object.keys(parts).filter((k) => !(k in v));
  if (missing.length) return `a ${type} needs ${missing.join(', ')}`;
  for (const [k, t] of Object.entries(parts)) { const f = shapeFault(t, v[k]); if (f) return `its ${k}: ${f}`; }
  return null;
}

// ── The files read together ────────────────────────────────────────────────────────────────────────────────────────
export function tokenFileFindings(files = []) {
  const out = [];
  const docs = [];
  for (const { file, text } of files) {
    const r = readJsonLines(text);
    if (r.error) { out.push({ kind: 'token-file-clash', level: 'error', file, line: r.line, token: null, section: 'RFC 8259', says: `is not JSON a tool can read: ${r.error}` }); continue; }
    if (!plain(r.value)) { out.push({ kind: 'token-file-clash', level: 'error', file, line: 1, token: null, section: `${SPEC} 4`, says: 'is not a JSON object of tokens and groups' }); continue; }
    docs.push({ file, ...r });
  }
  const say = (doc, kind, path, section, says, level = 'error') => out.push({ kind, level, file: doc.file, line: doc.lineOf(path), token: path.length ? dotted(path) : null, section: section.startsWith('RFC') || section.startsWith('Color') ? `${section.startsWith('Color') ? `${SPEC} ` : ''}${section}` : `${SPEC} ${section}`, says });

  // Every token and group of every file, by path: a reference may point into another file.
  const tokens = new Map(), groups = new Map();   // groups: a path → every file's part of that group
  const pointer = (doc, ptr) => {
    const path = pointerPath(ptr);
    if (!path) return undefined;
    let x = doc.value;
    for (const k of path) { x = (plain(x) || Array.isArray(x)) && Object.hasOwn(x, k) ? x[k] : undefined; if (x === undefined) return undefined; }
    return x;
  };
  // A token is an object with $value, or one whose $ref points at a token or into a token's value (7.1.2). A $ref to a
  // group is that group extended (6.4.1).
  const isToken = (doc, v, seen = new Set()) => {
    if ('$value' in v) return true;
    if (typeof v.$ref !== 'string' || seen.has(v.$ref)) return false;
    if (pointerPath(v.$ref)?.includes('$value')) return true;
    const to = pointer(doc, v.$ref);
    return plain(to) && isToken(doc, to, seen.add(v.$ref));
  };
  const valued = (v) => ('$value' in v ? v : { ...v, $value: { $ref: v.$ref } });
  const at = (doc, path) => { let x = doc.value; for (const k of path) x = plain(x) ? x[k] : undefined; return x; };
  const collect = (doc, node, path) => {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$') && k !== '$root') continue;
      if (!plain(v)) continue;
      const p = [...path, k];
      if (isToken(doc, v)) { if (!tokens.has(KEY(p))) tokens.set(KEY(p), { doc, path: p, node: valued(v) }); }
      else { groups.set(KEY(p), [...(groups.get(KEY(p)) ?? []), { doc, path: p, node: v }]); collect(doc, v, p); }
    }
  };
  for (const d of docs) collect(d, d.value, []);

  // What a group takes from others: the groups its $extends or its own $ref names, in every file that holds it (6.4).
  const basesOf = (path) => (groups.get(KEY(path)) ?? []).flatMap((g) => ['$extends', '$ref'].map((k) => pathOf(g.node[k])).filter(Boolean));
  // The paths a place in the files can be read at: its own, then the same place in each group a group around it
  // extends, nearest first, so what is written locally wins over what is inherited (6.4.3). A group that extends its own
  // child names ever longer paths, so the list stops a few names past the one asked for.
  const waysTo = (path) => {
    const out = [], seen = new Set(), go = (p) => {
      if (seen.has(KEY(p)) || p.length > path.length + 8 || seen.size > 400) return;
      seen.add(KEY(p)); out.push(p);
      for (let n = p.length; n > 0; n--) for (const base of basesOf(p.slice(0, n))) go([...base, ...p.slice(n)]);
    };
    go(path);
    return out;
  };
  // The token at a path, its own or one a group around it inherits; and whether a group is there, in the same way.
  const tokenAt = (path) => { for (const p of waysTo(path)) { const t = tokens.get(KEY(p)); if (t) return { ...t, asked: path }; } return null; };
  const isGroup = (path) => waysTo(path).some((p) => groups.has(KEY(p)));
  // The token a whole value refers to: {group.token}, or a $ref to that token's value (7.1).
  const refersTo = (v) => {
    const braces = refOf(v);
    if (braces) return braces;
    const p = isRef(v) ? pointerPath(v.$ref) : null;
    if (!p) return null;
    const token = p.at(-1) === '$value' ? p.slice(0, -1) : p;
    return tokenAt(token) ? token : null;
  };
  // A token's type (5.2.2): its own, else that of the token it refers to, else the nearest group's around it, a type the
  // group inherits included.
  const typeOf = (t, seen = new Set()) => {
    if (typeof t.node.$type === 'string') return t.node.$type;
    const ref = refersTo(t.node.$value), path = t.asked ?? t.path;
    if (ref && !seen.has(KEY(path))) {
      seen.add(KEY(path));
      const to = tokenAt(ref), type = to && typeOf(to, seen);
      if (type) return type;
    }
    for (let n = path.length - 1; n > 0; n--) for (const p of waysTo(path.slice(0, n))) {
      const g = (groups.get(KEY(p)) ?? []).find((x) => typeof x.node.$type === 'string' && (x.doc === t.doc || p.length !== n || KEY(p) !== KEY(path.slice(0, n))));
      if (g) return g.node.$type;
    }
    if (typeof t.doc.value.$type === 'string') return t.doc.value.$type;
    // Inherited from a group that had its type from one around it: the type the token had there.
    return t.asked && KEY(t.asked) !== KEY(t.path) ? typeOf({ ...t, asked: t.path }, seen) : null;
  };
  // A reference followed to its end: the token it gives, or where it breaks or loops.
  const follow = (value, start = null) => {
    const seen = new Set(start ? [KEY(start)] : []);
    let from = null, ref = refersTo(value);
    while (ref) {
      const to = tokenAt(ref);
      if (!to) return { broken: dotted(ref), from };
      if (seen.has(KEY(ref))) return { loop: dotted(ref) };
      seen.add(KEY(ref));
      from = to;
      ref = refersTo(to.node.$value);
    }
    return { end: from };
  };
  // Does a group come back to itself through what it extends? The group it names, every group inside that one and what
  // each of them extends in turn: when one of them is the group itself or holds it, there is no end to it (6.4.4).
  const extendsItself = (path, base) => {
    const seen = new Set(), next = [base];
    while (next.length) {
      const p = next.pop(), k = KEY(p);
      if (k === KEY(path) || KEY(path).startsWith(`${k}\u0000`)) return true;
      if (seen.has(k)) continue;
      seen.add(k);
      for (const g of groups.keys()) if (g === k || g.startsWith(`${k}\u0000`)) next.push(...basesOf(g.split('\u0000')));
    }
    return false;
  };
  // Every $ref inside a value, with where it sits.
  const refsIn = (v, path, list = []) => {
    if (plain(v)) { if (typeof v.$ref === 'string') list.push({ ptr: v.$ref, path }); for (const [k, x] of Object.entries(v)) if (k !== '$ref') refsIn(x, [...path, k], list); }
    else if (Array.isArray(v)) v.forEach((x, n) => refsIn(x, [...path, String(n)], list));
    return list;
  };

  for (const doc of docs) {
    for (const t of doc.twice) say(doc, 'token-file-clash', t.path, 'RFC 8259 4', `the name ${show(t.path.at(-1))} is written twice in one object, and a reader keeps only one of the two`);
    const walk = (node, path, inGroup) => {
      for (const [k, v] of Object.entries(node)) {
        const p = [...path, k];
        if (k.startsWith('$')) {
          const allowed = inGroup ? GROUP_PROPS : TOKEN_PROPS;
          // $ref in place of $value makes a token, and on a group it extends another (7.1.2, 6.4.1): checked below.
          if (k === '$ref' && !('$value' in node) && path.length) {
            if (!isToken(doc, node)) extended(doc, p, path, v);
            continue;
          }
          if (!allowed.has(k)) { say(doc, 'token-file-property', p, inGroup ? '6.3' : '5.2', `${show(k)} is no property a ${inGroup ? 'group' : 'token'} has: a name that starts with $ is kept for the format`); continue; }
          if (k === '$description' && typeof v !== 'string') say(doc, 'token-file-property', p, '5.2.1', 'a description is plain text');
          if (k === '$extensions' && !plain(v)) say(doc, 'token-file-property', p, '5.2.3', 'extensions are an object, each tool\'s under a key of its own');
          if (k === '$deprecated' && typeof v !== 'boolean' && typeof v !== 'string') say(doc, 'token-file-property', p, '5.2.4', 'deprecated is true, false, or the text that says why');
          if (k === '$type' && typeof v === 'string' && !TYPES.has(v)) say(doc, 'token-file-type', p, '5.2.2', `the type ${show(v)} is none the format defines`);
          if (k === '$type' && typeof v !== 'string') say(doc, 'token-file-type', p, '5.2.2', 'a type is one of the format\'s type names, as text');
          if (k === '$root' && !(plain(v) && '$value' in v)) say(doc, 'token-file-property', p, '6.2', '$root is the token a group holds for itself, an object with $value');
          if (k === '$root' && plain(v) && '$value' in v) checkToken(p, v);
          if (k === '$extends') extended(doc, p, path, v);
          continue;
        }
        if (/[{}.]/.test(k)) say(doc, 'token-file-name', p, '5.1.1', `the name ${show(k)} holds a character the format keeps for references ({, } or .)`);
        if (!plain(v)) { say(doc, 'token-file-clash', p, '6.1', `is neither a token (an object with $value) nor a group: it holds ${show(v)}`); continue; }
        if (isToken(doc, v)) {
          const children = Object.keys(v).filter((x) => !x.startsWith('$'));
          if (children.length) say(doc, 'token-file-clash', p, '6.1', `is a token and a group at once: it holds ${'$value' in v ? '$value' : '$ref to a token'} and ${children.slice(0, 3).map(show).join(', ')}`);
          const other = groups.get(KEY(p))?.[0];
          if (other && docs.indexOf(other.doc) < docs.indexOf(doc)) say(doc, 'token-file-clash', p, '6.1', `is a token here and a group in ${other.doc.file}, so the two files cannot be read together`);
          walk(v, p, false);
          checkToken(p, valued(v));
        } else {
          const other = tokens.get(KEY(p));
          if (other && docs.indexOf(other.doc) < docs.indexOf(doc)) say(doc, 'token-file-clash', p, '6.1', `is a group here and a token in ${other.doc.file}, so the two files cannot be read together`);
          walk(v, p, true);
        }
      }
    };
    const checkToken = (p, v) => {
      const t = { doc, path: p, node: v };
      for (const r of refsIn(v.$value, [...p, '$value'])) if (pointer(doc, r.ptr) === undefined && !inheritedPlace(r.ptr)) say(doc, 'token-file-ref', r.path, '7.1.2', `$ref points at ${show(r.ptr)}, which is no place in the file`);
      if (brokenBrace(v.$value)) say(doc, 'token-file-ref', [...p, '$value'], '7.4.5', `${show(v.$value)} is a reference written wrongly: a token is named as {group.token}`);
      else if (refersTo(v.$value)) {
        const f = follow(v.$value, p);
        if (f.broken) { say(doc, 'token-file-ref', [...p, '$value'], '7.4.5', !f.from ? `refers to {${f.broken}}, which is no token of the files` : `refers through {${dotted(f.from.asked)}} to {${f.broken}}, which is no token of the files`); return; }
        if (f.loop) { say(doc, 'token-file-ref', [...p, '$value'], '7.2.3', `its references go round in a loop through {${f.loop}}`); return; }
        const mine = typeof v.$type === 'string' ? v.$type : null, theirs = typeOf(f.end);
        if (mine && theirs && mine !== theirs) say(doc, 'token-file-type', p, '7.4.5', `says it is a ${mine}, but the token it refers to, {${dotted(f.end.asked)}}, is a ${theirs}: the type is lost along the chain`);
        else if (!typeOf(t)) say(doc, 'token-file-type', p, '5.2.2', 'has no type: none of its own, of a group around it or of the token it refers to');
      } else if (!isRef(v.$value)) {
        const type = typeOf(t);
        if (!type) say(doc, 'token-file-type', p, '5.2.2', 'has no type: none of its own, of a group around it or of a token it refers to');
        else if (TYPES.has(type)) {
          const fault = shapeFault(type, v.$value);
          if (fault) say(doc, 'token-file-shape', [...p, '$value'], SECTION[type], `${fault} (it holds ${show(v.$value)})`);
          else checkParts(type, v.$value, [...p, '$value']);
          if (!fault && type === 'color' && !('hex' in v.$value) && outsideSrgb(tokenText(v.$value))) say(doc, 'token-file-shape', [...p, '$value'], SECTION.color, 'is outside sRGB and has no hex fallback, so a tool or a screen that shows only sRGB picks a nearest colour of its own', 'warning');
        }
      }
      // Deprecated with nothing named to use instead: true, empty text, or text that names no token of the files.
      const dep = v.$deprecated ?? inherited(p);
      if (dep === true || (typeof dep === 'string' && !namesToken(dep))) {
        const named = typeof dep === 'string' ? [...dep.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]).filter((n) => !tokenAt(n.split('.'))) : [];
        say(doc, 'token-file-retired', 'deprecated' in v || '$deprecated' in v ? [...p, '$deprecated'] : p, '5.2.4',
          named.length ? `is deprecated in favour of {${named[0]}}, which is no token of the files` : 'is deprecated with nothing named to use instead: say which token replaces it, as {group.token}', 'warning');
      }
    };
    // Each reference inside a composite value: the token it names is there, and is the type that part needs.
    const checkParts = (type, value, path) => {
      for (const [name, sub, x, want] of partsOf(type, value)) {
        const where = [...path, ...sub];
        if (brokenBrace(x)) { say(doc, 'token-file-ref', where, '7.4.5', `${name}: ${show(x)} is a reference written wrongly: a token is named as {group.token}`); continue; }
        if (!refersTo(x)) { if (!isRef(x) && want !== type) checkParts(want, x, where); continue; }
        const f = follow(x), theirs = f.end && typeOf(f.end);
        if (f.broken) say(doc, 'token-file-ref', where, '7.4.5', `${name} refers ${f.from ? `through {${dotted(f.from.asked)}} ` : ''}to {${f.broken}}, which is no token of the files`);
        else if (f.loop) say(doc, 'token-file-ref', where, '7.2.3', `${name}: its references go round in a loop through {${f.loop}}`);
        else if (theirs && theirs !== want) say(doc, 'token-file-type', where, '7.4.5', `${name} needs a ${want}, but the token it refers to, {${dotted(f.end.asked)}}, is a ${theirs}`);
      }
    };
    // What a group extends: a group that is there, and one that does not lead back to it.
    const extended = (from, p, path, v) => {
      const ref = pathOf(v), key = p.at(-1), named = refOf(v) ? `{${dotted(ref)}}` : show(plain(v) ? v.$ref : v);
      if (!ref) say(from, 'token-file-property', p, '6.4', `${key} names a group as a reference, such as {base.colour} or #/base/colour`);
      else if (tokenAt(ref)) say(from, 'token-file-property', p, '6.4', `${key} names ${named}, a token, where only a group can be extended`);
      else if (ref.length && !isGroup(ref)) say(from, 'token-file-ref', p, '6.4', `${key} names ${named}, which is no ${key === '$ref' ? 'token or group' : 'group'} of the files`);
      else if (extendsItself(path, ref)) say(from, 'token-file-ref', p, '6.4.4', `${key} names ${named}, which leads back to this group, so what it inherits has no end`);
    };
    const inherited = (p) => { for (let n = p.length - 1; n > 0; n--) { const g = at(doc, p.slice(0, n)); if (plain(g) && '$deprecated' in g) return g.$deprecated; } return undefined; };
    walk(doc.value, [], true);
  }
  // A $ref to a place a group inherits: in the file once its groups are resolved, though not as it is written.
  function inheritedPlace(ptr) {
    const path = pointerPath(ptr), cut = path ? path.indexOf('$value') : -1;
    if (!path) return false;
    const t = tokenAt(cut < 0 ? path : path.slice(0, cut));
    if (!t) return cut < 0 && isGroup(path);
    let x = t.node;
    for (const k of cut < 0 ? [] : path.slice(cut)) x = (plain(x) || Array.isArray(x)) && Object.hasOwn(x, k) ? x[k] : undefined;
    return x !== undefined;
  }
  // Token names are case-sensitive, and most of what they are written out as is not read that way (5.1).
  const folded = new Map();
  for (const t of tokens.values()) {
    const k = KEY(t.path).toLowerCase(), first = folded.get(k);
    if (first) say(t.doc, 'token-file-name', t.path, '5.1', `differs from {${dotted(first.path)}}${first.doc === t.doc ? '' : ` in ${first.doc.file}`} only by its capitals, and a tool that writes both out under one name keeps only one`, 'warning');
    else folded.set(k, t);
  }
  noteFired('token-file-check.mjs', out, { kinds: TOKEN_FILE_KINDS });
  return out;

  function namesToken(text) {
    const braces = [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]);
    if (braces.length) return braces.some((n) => tokenAt(n.split('.')));
    return [...text.matchAll(/[A-Za-z][\w-]*(?:\.[\w-]+)+/g)].some((m) => tokenAt(m[0].split('.')));
  }
}

// ── The token files of the code side ───────────────────────────────────────────────────────────────────────────────
const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'storybook-static', 'vendor']);
const TOKEN_FOLDER = /(^|[-_])tokens?$/i, BY_NAME = /\.tokens(\.json)?$/i, NOT_TOKENS = /^(package|tsconfig)/;
// Whether a file's path alone says it may be a token file: 'name' by its own name, 'folder' for a JSON file of a tokens
// folder (one that must hold $value too), else null. The same rule as tokenFilesOf's, for files that are only in git.
export function mayBeTokenFile(file) {
  const dirs = String(file).split('/'), name = dirs.pop();
  if (name.startsWith('.') || dirs.some((d) => SKIP.has(d) || d.startsWith('.'))) return null;
  if (BY_NAME.test(name)) return 'name';
  return dirs.some((d) => TOKEN_FOLDER.test(d)) && extname(name).toLowerCase() === '.json' && !NOT_TOKENS.test(name) ? 'folder' : null;
}
export function tokenFilesOf(ROOT, cfg = {}) {
  const read = (abs) => { try { return readFileSync(abs, 'utf8'); } catch { return null; } };
  const listed = [cfg?.paths?.tokenFiles ?? []].flat().filter(Boolean);
  if (listed.length) return listed.map((f) => resolve(ROOT, f)).filter((f) => existsSync(f)).map((abs) => ({ file: slashed(relative(ROOT, abs)), text: read(abs) })).filter((f) => f.text != null);
  // The engine's own output is the engine's: the contracts folder it builds and its output folders.
  const own = new Set([resolve(ROOT, cfg?.contracts?.out ?? 'contracts')]);
  const found = [];
  const go = (dir, depth, inTokens) => {
    if (depth > 8 || found.length >= 400) return;
    let names; try { names = readdirSync(dir); } catch { return; }
    const made = madeIn(dir, names);
    for (const n of names) {
      if (SKIP.has(n) || n.startsWith('.') || made.has(n)) continue;
      const abs = join(dir, n);
      if (own.has(abs)) continue;
      let st; try { st = statSync(abs); } catch { continue; }
      if (st.isDirectory()) { go(abs, depth + 1, inTokens || TOKEN_FOLDER.test(n)); continue; }
      if (st.size > 2 * 1024 * 1024) continue;
      const byName = BY_NAME.test(n);
      if (!byName && !(inTokens && extname(n).toLowerCase() === '.json' && !NOT_TOKENS.test(n))) continue;
      const text = read(abs);
      if (text == null || (!byName && !text.includes('"$value"'))) continue;
      found.push({ file: slashed(relative(ROOT, abs)), text });
    }
  };
  for (const root of codeRoots(ROOT, cfg)) go(root, 0, false);
  const seen = new Set();
  return found.filter((f) => (seen.has(f.file) ? false : seen.add(f.file))).sort((a, b) => a.file.localeCompare(b.file));
}

export function tokenFileCheck(ROOT, cfg = {}) {
  const files = tokenFilesOf(ROOT, cfg);
  const findings = files.length ? tokenFileFindings(files) : [];
  return { files: files.map((f) => f.file), findings, errors: findings.filter((x) => x.level === 'error').length, warnings: findings.filter((x) => x.level === 'warning').length };
}

export function tokenFileLines(r, { top = 10, each = 8 } = {}) {
  if (!r.files.length) return [];
  if (!r.findings.length) return [`✅ ${r.files.length === 1 ? 'The token file follows' : `All ${r.files.length} token files follow`} the W3C token format (${SPEC}).`];
  const byFile = new Map();
  for (const x of r.findings) byFile.set(x.file, [...(byFile.get(x.file) ?? []), x]);
  const out = [`Token files against the W3C token format (${SPEC}): ${r.errors} error${r.errors === 1 ? '' : 's'}, ${r.warnings} warning${r.warnings === 1 ? '' : 's'} in ${byFile.size} of ${r.files.length} file${r.files.length === 1 ? '' : 's'}`];
  for (const [file, list] of [...byFile].slice(0, top)) {
    out.push(`  ${file}`);
    for (const x of list.slice(0, each)) out.push(`    ${x.level === 'error' ? '✗' : '!'} line ${x.line}${x.token ? `, ${x.token}` : ''} ${x.says} (${x.section})`);
    if (list.length > each) out.push(`    and ${list.length - each} more`);
  }
  if (byFile.size > top) out.push(`  and ${byFile.size - top} more file${byFile.size - top === 1 ? '' : 's'}`);
  return out;
}
