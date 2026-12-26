// class-use.mjs - which classes and ids a page's code really puts on elements.
//
// A use is a class attribute (in markup or in a markup string), className = '…', classList.add/toggle/replace('…'),
// setAttribute('class' | 'id', '…') or an id attribute. A CSS rule naming a class, or a comment or a sentence with the
// word in it, is not a use. Gate [10] (a DS component a product screen uses in Figma, which its code never uses) and the
// control center's Used in area read the same answer from here.

// Blanked, never cut out, so every use keeps its place in the text.
const blank = (m) => m.replace(/[^\n]/g, ' ');

// Every use, with what kind of name it gives ('class' or 'id') and where its value starts.
function eachUse(text, add) {
  const t = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, blank).replace(/<!--[\s\S]*?-->/g, blank).replace(/<style\b[\s\S]*?<\/style>/gi, blank).replace(/(^|[\s;{}()])(\/\/[^\n]*)/g, (m, a, b) => a + blank(b));
  const slots = (v) => v.replace(/\$\{[^}]*\}/g, blank);
  const start = (m, v) => m.index + m[0].lastIndexOf(v);
  for (const m of t.matchAll(/\b(class|id)\s*=\s*(["'`])([\s\S]*?)\2/g)) add(slots(m[3]), m[1], start(m, m[3]));
  for (const m of t.matchAll(/\b(class|id)\s*=\s*\\(["'])([\s\S]*?)\\\2/g)) add(m[3], m[1], start(m, m[3]));
  for (const m of t.matchAll(/\bclassName\s*[+]?=\s*(["'`])([\s\S]*?)\1/g)) add(slots(m[2]), 'class', start(m, m[2]));
  for (const m of t.matchAll(/\bclassList\.(?:add|toggle|replace)\(([^)]*)\)/g)) for (const q of m[1].matchAll(/(["'`])([^"'`]*)\1/g)) add(q[2], 'class', m.index + m[0].indexOf('(') + 1 + q.index + 1);
  for (const m of t.matchAll(/setAttribute\(\s*["'](class|id)["']\s*,\s*(["'`])([^"'`]*)\2/g)) add(m[3], m[1], start(m, m[3]));
}
const words = (v) => new Set(String(v).split(/[^A-Za-z0-9_-]+/).filter(Boolean));

export function usedClasses(text) {
  const out = new Set();
  eachUse(text, (v) => { for (const w of words(v)) out.add(w); });
  return out;
}

// How many times each class or id is put on an element: once per attribute or call that names it.
export function classUseCounts(text) {
  const out = new Map();
  eachUse(text, (v) => { for (const w of words(v)) out.set(w, (out.get(w) ?? 0) + 1); });
  return out;
}

// Where each of the names given is put on an element: a class ('panel') or an id ('#menu'). → Map(name → [offset in the
// text]), once per attribute or call that names it: a rule in the styles, a comment, or an id spelled as a class is no use.
export function classUsePlaces(text, names) {
  const want = new Set(names), out = new Map();
  eachUse(text, (v, kind, at) => {
    const said = new Set();
    for (const m of v.matchAll(/[A-Za-z0-9_-]+/g)) {
      const k = (kind === 'id' ? '#' : '') + m[0];
      if (want.has(k) && !said.has(k)) { said.add(k); (out.get(k) ?? out.set(k, []).get(k)).push(at + m.index); }
    }
  });
  for (const l of out.values()) l.sort((a, b) => a - b);
  return out;
}
