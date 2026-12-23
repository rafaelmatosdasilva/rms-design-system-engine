// var-loops.mjs - a CSS variable that comes back to itself through the var() it is written with.
//
// A custom property may be written with another (--a: var(--b)). When the chain comes back to where it started
// (--a uses --b, --b uses --a), a browser treats every property of the loop as invalid, so what each styles falls back
// without a word and nothing on the page says why. The alias check finds a variable that points at one the theme no
// longer has; this finds the ones that point back at themselves.
//
// Read per block, as the cascade reads them: :root's properties, and each other block's (a mode, a component) laid
// over :root's, since a mode's --a and :root's --b meet on the same element. A loop is said once, in the order it is
// written, with each property's file and line.
//
//   declarations(file, text)  → [{ file, line, selector, name, value, uses: [name] }]
//   varLoops(files)           → [{ kind: 'var-loop', file, line, loop: [name], where: [file:line], text }]
import { noteFired } from './check-fires.mjs';
const COMMENT = /\/\*[\s\S]*?\*\//g;

export function declarations(file, text) {
  const src = String(text ?? '').replace(COMMENT, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  // Each innermost block, with its selector and where its body starts (a mode's block inside @media included): a brace
  // that closes right after one that opens. Read brace by brace and never by one pattern over the whole text, which
  // starts again at every character of a stretch with no brace in it: a page is one long such stretch once all but its
  // styles is blanked, and one of 370 KB held a build for minutes (23 December 2026). The lines are counted on from the
  // last one asked for, for the same reason.
  let line = 1, next = src.indexOf('\n');
  const lineAt = (i) => { while (next >= 0 && next < i) { line++; next = src.indexOf('\n', next + 1); } return line; };
  let before = -1, opened = -1;   // the brace before the last one, and the last one when it opens a block
  for (const { 0: brace, index: i } of src.matchAll(/[{}]/g)) {
    if (brace === '}' && opened >= 0) {
      const selector = src.slice(before + 1, opened).trim().replace(/\s+/g, ' ');
      if (selector && !selector.startsWith('@')) for (const d of src.slice(opened + 1, i).matchAll(/(--[\w-]+)\s*:\s*([^;]*)/g)) {
        const uses = [...d[2].matchAll(/var\(\s*(--[\w-]+)/g)].map((u) => u[1]);
        out.push({ file, line: lineAt(opened + 1 + d.index), selector, name: d[1], value: d[2].trim(), uses });
      }
      before = i; opened = -1;
    } else if (brace === '}') before = i;
    else { before = opened >= 0 ? opened : before; opened = i; }
  }
  return out;
}

export function varLoops(files = []) {
  const all = files.flatMap((f) => declarations(f.file, f.text));
  const ROOT = /^(:root|html)$/i;
  const rootDecls = all.filter((d) => ROOT.test(d.selector));
  const scopes = new Map([[':root', rootDecls]]);
  for (const d of all) if (!ROOT.test(d.selector)) scopes.set(d.selector, [...(scopes.get(d.selector) ?? []), d]);
  const out = [], said = new Set();
  for (const [selector, own] of scopes) {
    // This block's properties over :root's: the one written last in the block wins, as the cascade has it.
    const env = new Map();
    for (const d of selector === ':root' ? own : [...rootDecls, ...own]) env.set(d.name, d);
    for (const start of env.keys()) {
      // Walk each chain; a name met again on the same walk closes a loop.
      const path = [], onPath = new Set();
      const walk = (name) => {
        if (onPath.has(name)) {
          const loop = path.slice(path.indexOf(name));
          const key = [...loop].sort().join('|');
          if (!said.has(key)) {
            said.add(key);
            const at = loop.map((n) => env.get(n));
            const first = at.reduce((a, d) => (d.file < a.file || (d.file === a.file && d.line < a.line) ? d : a));
            const turned = [...loop.slice(loop.indexOf(first.name)), ...loop.slice(0, loop.indexOf(first.name))];
            out.push({ kind: 'var-loop', file: first.file, line: first.line, loop: turned,
              where: turned.map((n) => `${env.get(n).file}:${env.get(n).line}`),
              text: `${[...turned, turned[0]].join(' → ')} comes back to itself, so the browser drops ${turned.length === 1 ? 'it' : `all ${turned.length}`} and what ${turned.length === 1 ? 'it styles' : 'they style'} falls back` });
          }
          return;
        }
        const d = env.get(name);
        if (!d) return;
        path.push(name); onPath.add(name);
        for (const u of d.uses) walk(u);
        path.pop(); onPath.delete(name);
      };
      walk(start);
    }
  }
  return noteFired('var-loops.mjs', out);
}
