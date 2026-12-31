// only-the-system.mjs - what a page holds that is not the system's, beyond the elements and styles written in its markup.
//
// The markup check (page-check.mjs) refuses a drawn element or a style of the page's own. A page can still bring its own
// look in by two other ways, and both draw just the same:
//   · its script: a style set on an element, a style sheet or an element made while the page runs
//   · a style sheet it links, which is not a file of the system
// And what is left, the elements that group and draw nothing, is counted, so a person can see it is all there is.
//
//   ownInScript(text, script)     → [{ line, message }]
//   ownStyleSheets(text, inside)  → [{ line, message }]   inside(href) says whether the file is the system's
//   outsideLines(outside, given)  → the lines to print
const lineAt = (t, i) => t.slice(0, i).split('\n').length;
const LOOKS = [
  [/\.style\s*(?:\.\s*[\w$]+|\[[^\]\n]+\])\s*=(?!=)/g, 'sets a style on an element'],
  [/\.style\s*=(?!=)/g, 'sets a style on an element'],
  [/\.style\s*\.\s*setProperty\s*\(/g, 'sets a style on an element'],
  [/Object\.assign\(\s*[^,;\n]*\.style\s*,/g, 'sets a style on an element'],
  [/\.setAttribute\(\s*['"`]style['"`]/g, 'sets a style on an element'],
  [/\.insertRule\s*\(|\badoptedStyleSheets\b|new\s+CSSStyleSheet\b/g, 'adds a style sheet'],
];
const DRAWS = [
  [/document\s*\.\s*createElement(?:NS)?\s*\(\s*(?:['"`][^'"`]*['"`]\s*,\s*)?['"`]([\w-]+)['"`]/g, (m) => `makes a <${m[1]}>`, (m, tags) => !tags.has(m[1].toLowerCase())],
  [/\.(?:innerHTML|outerHTML)\s*\+?=(?!=)|\.insertAdjacentHTML\s*\(|document\.write(?:ln)?\s*\(/g, () => 'writes markup of its own', () => true],
];

export function ownInScript(text, { html = false, tags = new Set() } = {}) {
  const t = String(text ?? ''), out = [];
  const parts = /<script\b/i.test(t) ? [...t.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => [m.index + m[0].indexOf('>') + 1, m[1]]) : [[0, t]];
  const blank = (x) => x.replace(/[^\n]/g, ' ');
  const say = (at, what, need) => out.push({ line: lineAt(t, at), message: `the page's script ${what}: it is drawn the same as if the page had written it, and it is not the system's. ${need}` });
  for (const [from, body] of parts) {
    const code = body.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/[^\n]*/g, blank);
    for (const [re, what] of LOOKS) for (const m of code.matchAll(re)) say(from + m.index, what, 'Set the component\'s own prop, or write the need as a data-missing div');
    if (html) for (const [re, what, counts] of DRAWS) for (const m of code.matchAll(re)) if (counts(m, tags)) say(from + m.index, what(m), 'Write the system\'s component in the page and show it by its own prop');
  }
  const seen = new Set();
  return out.filter((x) => !seen.has(`${x.line}|${x.message}`) && seen.add(`${x.line}|${x.message}`)).sort((a, b) => a.line - b.line);
}

export function ownStyleSheets(text, inside = () => false) {
  const t = String(text ?? '').replace(/<!--[\s\S]*?-->/g, (x) => x.replace(/[^\n]/g, ' ')), out = [];
  for (const m of t.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(m[0])) continue;
    const href = m[0].match(/\bhref\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? '';
    if (!inside(href)) out.push({ line: lineAt(t, m.index), message: `<link> to ${href || 'a style sheet'}: a style sheet that is not the system's. The page is drawn with the system's own styles, so take it out` });
  }
  return out;
}

// The elements in the page that are not components: those that group and draw nothing, and the plain text a component is
// made to be given. → what a person reads, one line each kind
export function outsideLines(outside = [], { layout = false } = {}) {
  const by = (given) => {
    const n = new Map();
    for (const x of outside) if (!!x.given === given) n.set(x.tag, [...(n.get(x.tag) ?? []), x.line]);
    return [...n].map(([tag, lines]) => `<${tag}> ${lines.length > 1 ? `×${lines.length} (lines ${lines.slice(0, 4).join(', ')}${lines.length > 4 ? '…' : ''})` : `(line ${lines[0]})`}`).join(', ');
  };
  const own = by(false), given = by(true), out = [];
  // Where a page may arrange itself with the system's own spaces, an element that holds parts is how it does.
  if (own && layout) out.push(`holding parts, and drawing nothing: ${own}`);
  else if (own) out.push(`⚠️  not the system's, and drawing nothing: ${own}. Take each out, or use the system's own layout component`);
  if (given) out.push(`plain text inside a component whose own styles dress it: ${given}`);
  return out;
}
