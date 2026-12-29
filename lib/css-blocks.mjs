// css-blocks.mjs - a stylesheet read as its blocks and declarations, each with the place it stands in the text.
//
// Two readers need more than css-source.mjs gives (a line each): the brands, which are a stylesheet's blocks in order,
// and the files a theme is handed back in, which are changed in place, so every byte nobody changed stays as it was. The
// text is never rewritten to be read: comments and strings are stepped over where they stand.
//
//   parseSheet(text, { scss })  → { decls, rules, comments, statements }
//       decls:      [{ prop, at, from, to, end, flag, rule }] at: the name's start; from..to: the value, without its !flags;
//                   end: past the ";" (or where the value ends, when it has none: `open` is then true)
//       rules:      [{ head, headAt, open, close, end, parent, sels, media, at, inside }] sels: the selectors with every
//                   level above them put in; media: the conditions of every @media around it; at: its own at-rule, or null;
//                   inside: the at-rules around it other than @media, @supports and @layer
//       comments:   [[from, to]]   statements: [{ text, from, to }] an at-rule with no block (@use, @import, @include)
//   splitTop(text, ch)          → the text split at that character, never inside a string or brackets
//   blockInMode(block, mode)    → whether a block ({ media, sel }) belongs to a mode as ds-config.json lists it
const CLEAR = /^@(media|supports|layer|theme)\b/i;

export function splitTop(text, ch = ',') {
  const out = []; let depth = 0, quote = null, from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ch && depth <= 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out;
}

const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim();
const under = (parents, own) => (parents ? parents.flatMap((p) => own.map((x) => (x.includes('&') ? x.replace(/&/g, p) : `${p} ${x}`))) : own);

export function parseSheet(text, { scss = false } = {}) {
  const decls = [], rules = [], comments = [], statements = [], stack = [];
  let from = 0, colon = -1, paren = 0;
  const top = () => stack[stack.length - 1] ?? null;
  // The words from `a` to `b` with the comments and the spaces before them left out: where they start.
  const starts = (a, b) => { for (;;) { while (a < b && /\s/.test(text[a])) a++; const c = comments.find((x) => x[0] === a); if (!c || a >= b) return a; a = c[1]; } };
  const flush = (to, closed) => {
    const at = starts(from, to), said = text.slice(at, to);
    if (!said.trim()) return;
    if (said[0] === '@' && (colon < 0 || !/^@[\w-]+\s*:/.test(said))) { statements.push({ text: bare(said), from: at, to: closed ? to + 1 : to, rule: top() }); return; }
    if (colon < at) return;
    const prop = bare(text.slice(at, colon));
    if (!/^(--|\$|@)?[\w-]+$|#\{/.test(prop)) return;
    let a = starts(colon + 1, to), b = to;
    for (;;) { while (b > a && /\s/.test(text[b - 1])) b--; const c = comments.find((x) => x[1] === b && x[0] >= a); if (!c) break; b = c[0]; }
    const flag = /\s*(?:!\s*(?:important|default|global)\s*)+$/i.exec(text.slice(a, b));
    if (flag) b -= flag[0].length;
    if (b <= a) return;
    decls.push({ prop, at, colon, from: a, to: b, end: closed ? to + 1 : b + (flag ? flag[0].length : 0), open: !closed, flag: flag ? flag[0].trim() : '', rule: top() });
  };
  const next = (i) => { from = i; colon = -1; paren = 0; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2), to = e < 0 ? text.length : e + 2; comments.push([i, to]); i = to - 1; continue; }
    if (scss && c === '/' && text[i + 1] === '/' && !paren && text[i - 1] !== ':') { let to = text.indexOf('\n', i); if (to < 0) to = text.length; comments.push([i, to]); i = to - 1; continue; }
    if (c === '"' || c === "'") { for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++; continue; }
    if (c === '#' && text[i + 1] === '{') { let d = 0; for (; i < text.length; i++) { if (text[i] === '{') d++; else if (text[i] === '}' && !--d) break; } continue; }
    if (c === '(' || c === '[') { paren++; continue; }
    if (c === ')' || c === ']') { paren = Math.max(0, paren - 1); continue; }
    if (paren) continue;
    if (c === ':' && colon < 0) { colon = i; continue; }
    if (c === ';') { flush(i, true); next(i + 1); continue; }
    if (c === '{') {
      const at = starts(from, i), head = bare(text.slice(at, i)), up = top();
      const own = head.startsWith('@') ? null : splitTop(head).map((x) => x.trim()).filter(Boolean);
      const theme = /^@theme\b/i.test(head) && !up?.sels, media = /^@media\s*(.*)$/i.exec(head);
      const rule = { head, headAt: at, open: i, close: text.length, end: text.length, parent: up, at: own ? null : head,
        sels: theme ? [':root'] : own ? under(up?.sels ?? null, own) : up?.sels ?? null,
        media: [...(up?.media ?? []), ...(media ? [media[1]] : [])], inside: [...(up?.inside ?? []), ...(!own && !CLEAR.test(head) ? [head] : [])] };
      rules.push(rule); stack.push(rule); next(i + 1); continue;
    }
    if (c === '}') {
      flush(i, false);
      const r = stack.pop(); if (r) { r.close = i; r.end = i + 1; }
      next(i + 1);
    }
  }
  flush(text.length, false);
  return { decls, rules, comments, statements };
}

const DARK_MEDIA = /prefers-color-scheme:\s*dark/i;
const flat = (s) => String(s).replace(/\s+/g, '').toLowerCase();
// Whether a block belongs to a mode: { cssSelector } as ds-config.json lists it. root is the base (top level, no media
// query of a colour scheme); data:attr=value is a block whose selector sets that attribute; class:name one whose selector
// carries that class; dark-media (and color-scheme) is a block inside @media (prefers-color-scheme: dark), or one under
// [data-color="dark"], where the page puts that mode; media:<condition> a block on the root inside that query. What a selector leaves out (:not([data-theme="dark"])) is no block of that mode.
export function blockInMode(block, mode) {
  const sel = String(mode?.cssSelector ?? 'root'), own = String(block.sel ?? '').replace(/:not\([^()]*\)/g, ''), root = /(^|,)\s*:root\s*($|,)/.test(own);
  if (sel === 'dark-media' || sel === 'color-scheme') return (DARK_MEDIA.test(block.media ?? '') && root) || /\[data-color=["']?dark["']?\]/.test(own);
  if (sel.startsWith('media:')) return root && flat(block.media ?? '') === flat(sel.slice(6));
  const at = /^data:([\w-]+)=(.+)$/.exec(sel);
  if (at) { const attr = at[1].startsWith('data-') ? at[1] : `data-${at[1]}`; return new RegExp(`\\[${attr}=["']?${at[2]}["']?\\]`).test(own); }
  // class:theme-dark is a block whose selector carries that class (:root.theme-dark, .theme-dark).
  const cls = /^class:([\w-]+)$/.exec(sel);
  if (cls) return new RegExp(`\\.${cls[1]}(?![\\w-])`).test(own);
  return !block.media && root;
}
