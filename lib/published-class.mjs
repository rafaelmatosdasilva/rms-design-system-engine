// published-class.mjs - a web component as its published package has it, read as the class its author wrote.
//
// A system whose repository is closed, or that a team only installs, is the files its build wrote: a script whose
// decorators became calls after the class (__decorate([property({ type: Boolean })], t.prototype, "open")), whose class,
// base class and html`` may carry a one-letter name, and the type declarations beside it (tile.d.ts), which keep what
// the script lost: each property's type and every comment. The two say together what the source said, so they are put
// back into the one shape the engine reads (class-components.mjs), and nothing else needs to know about it.
//
//   asWritten(file, text, read)  → the class as its author wrote it, or `text` itself when it is not such a file
//   publishedStyles(text)        → [{ css, at }] each stylesheet a script keeps as a string for unsafeCSS()
//   typesBeside(file)            → the declarations beside a script (tile.js → tile.d.ts), or null
//
// Only what the files say is used. A type is the declarations' own, a default is the one the constructor sets, and a
// property neither gives is left with none.
import { existsSync, readFileSync } from 'node:fs';

const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function typesBeside(file) {
  const p = String(file).replace(/\.(m?)js$/, '.d.$1ts');
  return p !== String(file) && existsSync(p) ? p : null;
}

// The end of the string, template or comment that opens at `i`, else i itself.
function past(s, i) {
  const c = s[i];
  if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 1; }
  if (c === '/' && s[i + 1] === '/') { const e = s.indexOf('\n', i); return e < 0 ? s.length : e; }
  if (c !== '"' && c !== "'" && c !== '`') return i;
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === c) return j;
    if (c === '`' && s[j] === '$' && s[j + 1] === '{') {
      let depth = 1;
      for (j += 2; j < s.length && depth; j++) { const to = past(s, j); if (to !== j) { j = to; continue; } if (s[j] === '{') depth++; else if (s[j] === '}') depth--; }
      j--;
    }
  }
  return s.length;
}
// The index of the bracket that closes the one at `open`.
function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const to = past(s, i);
    if (to !== i) { i = to; continue; }
    if ('([{'.includes(s[i])) depth++;
    else if (')]}'.includes(s[i]) && --depth === 0) return i;
  }
  return s.length;
}
// The parts of a list written between brackets, split on its own commas.
function parts(s, sep = ',') {
  const out = []; let from = 0, depth = 0;
  for (let i = 0; i < s.length; i++) {
    const to = past(s, i);
    if (to !== i) { i = to; continue; }
    if ('([{'.includes(s[i])) depth++;
    else if (')]}'.includes(s[i])) depth--;
    else if (s[i] === sep && !depth) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}
// The names a script takes from a package or a file, by what each is called there: { local: imported }.
function imported(text, from) {
  const out = {};
  for (const m of text.matchAll(/\bimport\s*(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    if (!from.test(m[2])) continue;
    for (const one of m[1].split(',')) { const n = /^\s*([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(one); if (n) out[n[2] ?? n[1]] = n[1]; }
  }
  return out;
}
// Its literals as a person writes them: !0 and !1 are true and false, void 0 is undefined.
const plain = (s) => s.replace(/(^|[^\w$!])!0\b/g, '$1true').replace(/(^|[^\w$!])!1\b/g, '$1false').replace(/\bvoid 0\b/g, 'undefined');

// The members a declared class has, each with its comment and its type as written: name → { doc, type }.
function declaredMembers(dts, open) {
  const out = new Map(), body = dts.slice(open + 1, closing(dts, open));
  let doc = '';
  for (let i = 0; i < body.length;) {
    const rest = body.slice(i), ws = /^\s+/.exec(rest);
    if (ws) { i += ws[0].length; continue; }
    if (rest.startsWith('/*')) { const e = past(body, i); doc = body.slice(i, e + 1); i = e + 1; continue; }
    if (rest.startsWith('//')) { i = past(body, i) + 1; continue; }
    let end = i, depth = 0;
    for (; end < body.length; end++) {
      const to = past(body, end); if (to !== end) { end = to; continue; }
      if ('([{'.includes(body[end])) depth++; else if (')]}'.includes(body[end])) depth--; else if (body[end] === ';' && !depth) break;
    }
    const one = body.slice(i, end);
    const m = /^((?:(?:public|private|protected|static|readonly|declare|accessor|override|abstract)\s+)*)(?:get\s+(?=[\w$]+\s*\())?([A-Za-z_$][\w$]*)\s*[?!]?\s*(?:\(\s*\)\s*)?(?::\s*([\s\S]+))?$/.exec(one);
    if (m && !/\bstatic\b/.test(m[1]) && !(out.has(m[2]) && !doc)) out.set(m[2], { doc, type: (m[3] ?? '').trim() });
    doc = ''; i = end + 1;
  }
  return out;
}

const DECORATED = /\b[\w$]+\(\s*\[/g;
const MEMO = new Map();
export function asWritten(file, text, read = null) {
  const t = String(text ?? '');
  if (!/\.m?js$/.test(String(file)) || !/\.prototype\s*,\s*["']/.test(t) && !/\bcustomElements\.define\s*\(/.test(t) || !/\bclass\b/.test(t)) return t;
  const key = `${file}\u0000${t.length}`, had = MEMO.get(key);
  if (had && had.text === t) return had.out;
  let out;
  try { out = rebuild(String(file), t, read) ?? t; } catch { out = t; }
  MEMO.set(key, { text: t, out });
  return out;
}

function rebuild(file, t, read) {
  const lit = imported(t, /^lit(?:-element|-html)?(?:\/|$)|^@lit\//);
  const kinds = new Set(['property', 'state', 'internalProperty', 'customElement']);
  // Every call that decorates: the decorators, whose prototype, which member.
  const calls = [];
  for (const m of t.matchAll(DECORATED)) {
    const open = m.index + m[0].length - 1, shut = closing(t, open);
    const after = /^\s*,\s*([\w$]+)(\.prototype)?\s*(?:,\s*["']([^"']+)["'][^)]*)?\)\s*;?/.exec(t.slice(shut + 1, shut + 300));
    if (!after || (after[2] && !after[3])) continue;
    calls.push({ from: m.index, to: shut + 1 + after[0].length, owner: after[1], member: after[3] ?? null,
      by: parts(t.slice(open + 1, shut)).map((d) => { const c = /^([\w$.]+)\s*(\([\s\S]*\))?$/.exec(d); return c ? { name: lit[c[1]] ?? c[1].split('.').pop(), args: c[2] ?? '()' } : null; }).filter(Boolean) });
  }
  const mine = calls.filter((c) => c.member && c.by.some((d) => kinds.has(d.name)));
  const own = /(?:^|[^\w$.])class\s+([\w$]+)?\s*extends\s+([\w$]+)\s*\{/.exec(t);
  const short = own && (!/^[A-Z][\w$]{2,}$/.test(own[1] ?? '') || !/^[A-Z][\w$]{2,}/.test(own[2]));
  if (!own || (!mine.length && !short)) return null;
  // Already the shape a person writes, or a class of another kind of thing.
  const dtsFile = typesBeside(file);
  let dts = '';
  if (dtsFile) { try { dts = (read ?? ((p) => readFileSync(p, 'utf8')))(dtsFile) || readFileSync(dtsFile, 'utf8'); } catch { /* read without its types */ } }
  // Its class: the one whose members are decorated, else the one the file defines or exports.
  const owner = mine[0]?.owner ?? /\bdefine\s*\(\s*["'][\w-]+["']\s*,\s*([\w$]+)/.exec(t)?.[1] ?? own[1];
  const alias = new RegExp(`\\b(?:let|const|var)\\s+${escRe(owner)}\\s*=\\s*([\\w$]+)\\s*;`).exec(t)?.[1];
  const heads = [...t.matchAll(/(?:(?:const|let|var)\s+([\w$]+)\s*=\s*(?:\(?\s*[\w$]+\s*=\s*)?)?\bclass\b\s*([\w$]+)?\s*extends\s+([\w$]+)\s*\{/g)];
  const head = heads.find((h) => [h[1], h[2]].some((n) => n && (n === owner || n === alias))) ?? heads[0];
  if (!head) return null;
  const open = head.index + head[0].length - 1, shut = closing(t, open);
  const exported = new RegExp(`\\bexport\\s*\\{[^}]*\\b${escRe(owner)}\\s+as\\s+([\\w$]+)`).exec(t)?.[1] ?? null;
  const bases = imported(t, /^/);
  const base = bases[head[3]] ?? head[3];
  const cls = exported && exported !== 'default' ? exported : /\bclass\s+([A-Z][\w$]*)\s+extends/.exec(dts)?.[1] ?? (/^[A-Z][\w$]{2,}$/.test(owner) ? owner : null);
  if (!cls) return null;
  const declared = new RegExp(`(\\/\\*\\*(?:(?!\\*\\/)[\\s\\S])*\\*\\/)?\\s*(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:abstract\\s+)?class\\s+${escRe(cls)}\\b[^{]*\\{`).exec(dts);
  const members = declared ? declaredMembers(dts, declared.index + declared[0].length - 1) : new Map();
  let body = t.slice(open + 1, shut);
  // What the constructor sets, one statement a line: the build joins them with commas.
  const defaults = new Map();
  const ctor = /\bconstructor\s*\([^)]*\)\s*\{/.exec(body);
  if (ctor) {
    const at = ctor.index + ctor[0].length - 1, end = closing(body, at);
    const says = parts(body.slice(at + 1, end), ';').flatMap((s) => (/^(?:if|for|while|const|let|var|return|try)\b/.test(s) ? [s] : parts(s)));
    for (const s of says) { const d = /^this\.([\w$]+)\s*=(?![=>])\s*([\s\S]+)$/.exec(s); if (d && !/^(?:void 0|undefined)$/.test(d[2].trim())) defaults.set(d[1], plain(d[2].trim())); }
    body = `${body.slice(0, at + 1)}\n${says.filter((s) => !/^this\.[\w$]+\s*=\s*(?:void 0|undefined)$/.test(s)).map((s) => `    ${s};`).join('\n')}\n  ${body.slice(end)}`;
  }
  const fields = mine.filter((c) => c.owner === mine[0].owner).map((c) => {
    const d = c.by.find((x) => kinds.has(x.name)), said = members.get(c.member), v = defaults.get(c.member);
    const accessor = new RegExp(`(?:^|\\n)\\s*(?:get|set)\\s+${escRe(c.member)}\\s*\\(`).test(body);
    return `${said?.doc ? `  ${said.doc}\n` : ''}  @${d.name}${plain(d.args)} ${c.member}${said?.type ? `: ${said.type.replace(/\s+/g, ' ')}` : ''}${!accessor && v ? ` = ${v}` : ''};`;
  });
  const tag = calls.find((c) => !c.member && c.by.some((d) => d.name === 'customElement'));
  // The rest of the file as it is, less the calls told above, and the tags of html`` and css`` by their own names.
  let rest = t.slice(shut + 1);
  for (const c of [...calls].reverse()) if (c.from > shut) rest = rest.slice(0, c.from - shut - 1) + rest.slice(c.to - shut - 1);
  let whole = `${t.slice(0, head.index)}${declared?.[1] ? `${declared[1]}\n` : ''}${tag ? `@customElement${tag.by.find((d) => d.name === 'customElement').args}\n` : ''}export class ${cls} extends ${base} {\n${fields.join('\n')}\n${plain(body)}}${rest}`;
  for (const [local, name] of Object.entries(lit)) if (local !== name && ['html', 'css', 'svg'].includes(name)) whole = whole.replace(new RegExp(`(^|[^\\w$.\`-])${escRe(local)}\``, 'g'), `$1${name}\``);
  whole = whole.replace(new RegExp(`(\\bdefine\\s*\\(\\s*["'][\\w-]+["']\\s*,\\s*)${escRe(owner)}\\b`), `$1${cls}`);
  return whole;
}

// The styles a build keeps as a plain string (what unsafeCSS() is handed, or what is put in the page's head), and the
// css`` it calls by another name: where each stands in the script, and the CSS as written there. A string is a
// stylesheet when it holds rules, each a selector with a declaration in its braces, and nothing else.
const RULES = /^\s*(?:@charset\b[^;]*;\s*)?(?:@[\w-]+[^{};]*[{;]|[^{}<>`$]+\{\s*(?:--)?[\w-]+\s*:)[\s\S]*\}\s*$/;
export function publishedStyles(text) {
  const t = String(text ?? ''), out = [];
  const lit = imported(t, /^lit(?:-element|-html)?(?:\/|$)|^@lit\//);
  if (!Object.keys(lit).length && !/\bcustomElements\.define\s*\(/.test(t)) return out;
  for (const m of t.matchAll(/(?:^|[;\n,]|\b(?:const|let|var)\s)\s*[\w$]+\s*=\s*(["'`])/g)) {
    const at = m.index + m[0].length - 1, css = t.slice(at + 1, past(t, at));
    if (css.length > 20 && RULES.test(css.replace(/\\(["'`])/g, '$1'))) out.push({ at: at + 1, css });
  }
  const named = Object.entries(lit).find(([local, n]) => n === 'css' && local !== 'css')?.[0];
  if (named) for (const m of t.matchAll(new RegExp(`(?:^|[^\\w$.\`-])${escRe(named)}\``, 'g'))) { const at = m.index + m[0].length - 1; out.push({ at: at + 1, css: t.slice(at + 1, past(t, at)) }); }
  return out;
}
