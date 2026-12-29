// read-tokens.mjs - the custom properties a system's own published CSS reads (`font-size: var(--acme-body-size, 14px)`) that
// its list of tokens does not hold: Figma has no variable for them, or the CSS gives them only as a fallback. The system
// reads each from outside, so a theme can give it a value as it does any other token, under the name the CSS has already.
//
//   readTokens(css, { known }) → [{ figma, var, type, sets, group, modes, values, aliases?, fallback?, fromCss: true }]
//     css    the system's stylesheets, those its components keep in their shadow roots included (one text or a list)
//     known  the custom properties the page lists as tokens already
//
// Rows as the control center's list of tokens has them, so everything that reads a token reads these. Only sizes: text (its
// size, weight, line height and letter spacing), corners, heights and inner padding. Left out, so nothing offered does
// nothing or says a value the system does not:
//   - one a component sets on itself (`--tile-height-local: clamp(…)`): a value given on the page never reaches it. What
//     feeds it from outside is followed instead, and is the one listed;
//   - one read with two different fallbacks, or with none and never given a value: no one value is its own;
//   - one the page gives another value at a breakpoint: one value would take the others' place;
//   - a height named for a width or for an icon: it is another part's size;
//   - a limit (`-min`, `-max`): it holds a size back, and is no size of its own.
import { walkCss } from './css-source.mjs';
import { sheetText } from './shared-rules.mjs';

const ROOT = /^(:root|html|:root,? ?html)$/i;
const SIZE = /^-?(\d+\.?\d*|\.\d+)(px|rem|em|%)?$/i;
const KINDS = [
  ['text', 'Text size', 'typography', /^font-size$/],
  ['weight', 'Text weight', 'typography', /^font-weight$/],
  ['line', 'Line height', 'typography', /^line-height$/],
  ['letter', 'Letter spacing', 'typography', /^letter-spacing$/],
  ['corner', 'Corners', 'radius', /^border(-[a-z]+)*-radius$/],
  ['height', 'Heights', 'size', /^(min-|max-)?(height|block-size)$/, /width|caret|arrow|icon/i],
  ['padding', 'Inner padding', 'spacing', /^padding(-|$)/],
];

// One size written two ways (.875rem in a minified sheet, 0.875rem in another) is one: how it is told apart, and written.
const plain = (v) => { const m = SIZE.exec(v); return m ? String(Math.round(parseFloat(v) * 1e4) / 1e4) + (m[2] ?? '').toLowerCase() : v; };

// Each var() of a value: { name, fallback }, a fallback's own var()s apart from the outer one.
export function varReads(value) {
  const out = [], s = String(value);
  for (let i = s.indexOf('var('); i >= 0; i = s.indexOf('var(', i + 4)) {
    let depth = 0, comma = -1, end = -1;
    for (let j = i + 3; j < s.length; j++) {
      if (s[j] === '(') depth++;
      else if (s[j] === ')') { if (!--depth) { end = j; break; } }
      else if (s[j] === ',' && depth === 1 && comma < 0) comma = j;
    }
    if (end < 0) break;
    const name = s.slice(i + 4, comma < 0 ? end : comma).trim();
    if (/^--[\w-]+$/.test(name)) out.push({ name, fallback: comma < 0 ? null : s.slice(comma + 1, end).trim() });
  }
  return out;
}

// The CSS a page's components bring in their shadow roots: the sheets many drawings share, each whole again (they are kept
// as runs of shared rules), and the short ones a drawing holds itself.
export function drawnCss(view) {
  const out = new Set(Object.keys(view?.sheets?.of ?? {}).map((n) => sheetText(view.sheets, n)));
  for (const c of view?.components ?? []) for (const r of c.renders ?? []) for (const m of String(r.markup ?? '').matchAll(/<style[^>]*>([^<]+)<\/style>/g)) out.add(m[1]);
  return [...out].filter(Boolean);
}

export function readTokens(css, { known = [] } = {}) {
  const has = new Set(known), at = new Map();
  const of = (name) => at.get(name) ?? at.set(name, { root: new Set(), rootWhen: false, own: [], falls: new Set(), bare: 0, props: new Map(), feeds: new Set() }).get(name);
  for (const text of [css].flat()) for (const rule of walkCss(String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, ''))) {
    const root = rule.selectors.length > 0 && rule.selectors.every((s) => ROOT.test(s.trim()));
    const when = rule.atRules.some((a) => !/^@layer\b/i.test(a));
    for (const d of rule.decls) {
      const custom = d.prop.startsWith('--');
      if (custom) { const t = of(d.prop); if (!root) t.own.push(d.value); else if (when) t.rootWhen = true; else t.root.add(plain(d.value)); }
      for (const r of varReads(d.value)) {
        const t = of(r.name);
        if (r.fallback) t.falls.add(plain(r.fallback)); else t.bare++;
        if (custom) t.feeds.add(d.prop); else t.props.set(d.prop, (t.props.get(d.prop) ?? 0) + 1);
      }
    }
  }
  // What a property says when nobody else sets it: the page's own value, else the one fallback it is read with.
  const said = (name) => { const t = at.get(name); if (!t) return null; const from = t.root.size ? t.root : t.falls; return from.size === 1 ? [...from][0] : null; };
  const ends = (name, seen = new Set()) => {
    const v = said(name); if (v == null || seen.has(name)) return null;
    const r = varReads(v)[0]; if (!r) return SIZE.test(v) ? v : null;
    if (!new RegExp('^var\\(').test(v) || !v.endsWith(')') || varReads(v).length !== 1 + (r.fallback ? varReads(r.fallback).length : 0)) return null;
    return ends(r.name, new Set(seen).add(name)) ?? (r.fallback && SIZE.test(r.fallback) ? plain(r.fallback) : null);
  };
  // The properties it is drawn with, through every custom property written from it.
  const drawn = (name) => {
    const out = new Map(), seen = new Set([name]), todo = [name];
    while (todo.length) { const t = at.get(todo.pop()); for (const [p, n] of t?.props ?? []) out.set(p, (out.get(p) ?? 0) + n); for (const f of t?.feeds ?? []) if (!seen.has(f)) { seen.add(f); todo.push(f); } }
    return out;
  };
  const rows = [];
  for (const [name, t] of at) {
    if (has.has(name) || /-(min|max)$/i.test(name) || t.rootWhen || (!t.props.size && !t.feeds.size)) continue;
    // Set by components from other tokens: a step between a token and what it draws, never one to give a value to.
    if (!t.root.size && t.own.some((v) => v.includes('var('))) continue;
    const value = ends(name); if (value == null || Math.abs(parseFloat(value)) > 9999) continue;
    const props = drawn(name), count = KINDS.filter((k) => !k[4]?.test(name)).map((k) => [k, [...props].reduce((n, [p, c]) => n + (k[3].test(p) ? c : 0), 0)]).sort((a, b) => b[1] - a[1])[0];
    if (!count[1]) continue;
    const [sets, group, type] = count[0], to = varReads(said(name))[0]?.name ?? null;
    // A length written 0 is one still: 0px, so a size typed over it is a size.
    const length = sets !== 'weight' && !(sets === 'line' && !/[a-z%]/i.test(value));
    rows.push({ figma: name.slice(2), var: name, type, sets, group, modes: ['Value'], values: [length && /^-?0*\.?0+$/.test(value) ? '0px' : value],
      ...(to ? { aliases: [to.slice(2)] } : {}), ...(t.root.size ? {} : { fallback: true }), fromCss: true });
  }
  // One that follows another is told so only where that one is listed too, here or on the page.
  const listed = new Set(rows.map((r) => r.var));
  for (const r of rows) if (r.aliases && !listed.has('--' + r.aliases[0])) delete r.aliases;
  const order = (r) => KINDS.findIndex((k) => k[0] === r.sets);
  return rows.sort((a, b) => order(a) - order(b) || a.var.localeCompare(b.var, 'en', { numeric: true }));
}
