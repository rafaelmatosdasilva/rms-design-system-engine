// markup-blocks.mjs - a page's <style>, <script> and comments taken apart from the rest of it, read from the start to the
// end once: what is left holds none, not even one that two halves around a removed one would make.

// The blocks of one element, and the text without them. A closing tag may hold spaces, or anything else, as a browser reads it.
// → { rest, blocks: [{ attrs, text }] }
export function blocksOf(text, tag) {
  let src = String(text ?? '');
  const blocks = [];
  for (let again = true; again;) {
    const open = new RegExp(`<${tag}(?=[\\s/>])([^>]*)>`, 'gi'), close = new RegExp(`</${tag}(?=[\\s/>])[^>]*>`, 'gi'), kept = [];
    let at = 0;
    again = false;
    for (let m = open.exec(src); m; m = open.exec(src)) {
      close.lastIndex = open.lastIndex;
      const end = close.exec(src);
      if (!end) break;
      kept.push(src.slice(at, m.index));
      blocks.push({ attrs: m[1], text: src.slice(open.lastIndex, end.index) });
      at = open.lastIndex = close.lastIndex;
      again = true;
    }
    src = [...kept, src.slice(at)].join('');
  }
  return { rest: src, blocks };
}

// The text without its HTML comments, one that is never closed left as it is.
export function withoutComments(text) {
  let src = String(text ?? '');
  for (let a = src.indexOf('<!--'); a >= 0; a = src.indexOf('<!--')) {
    const b = src.indexOf('-->', a + 4);
    if (b < 0) break;
    src = src.slice(0, a) + src.slice(b + 3);
  }
  return src;
}

// A value written into code: JSON, with what could end a script or a line escaped.
const ESCAPED = { '<': '\\u003C', '>': '\\u003E', '\u2028': '\\u2028', '\u2029': '\\u2029' };
export const inCode = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => ESCAPED[c]);
