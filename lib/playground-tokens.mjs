// playground-tokens.mjs - the tokens a Playground lists behind its drawing, held to the tokens the drawing reads.
//
// Under each component's drawing, the Playground lists the tokens behind it (its padding, fill, line, corners, shadow,
// text), each a chip a designer opens and changes. Most rows name the variable the code's own rule sets; some are found
// by their value (a text style, a shadow, a part's colour), and a value can be a token's by chance. A designer who
// changes a token listed and sees nothing move, or reads a bare value the system in fact sets with a token, trusts the
// wrong thing. So the list is checked by cause, never by the lookup that made it: in the page as it opens,
//
//   token-moves-nothing   each token listed is given another value on every element of the drawing, and nothing the
//                         drawing shows (a colour, a size, a corner, a shadow, a font, on any element or its ::before
//                         and ::after) changes: the token is listed behind something that does not read it.
//   token-not-named       each row shown as a bare value (no token) whose value a variable of the page holds: that
//                         variable is given another value, and the row's property on the element it describes changes:
//                         the drawing reads a token the list does not name.
//
// Transitions and animations are stopped while it reads, so a change is seen at once, and every value it set is taken
// back after. The same answer every time.
//
//   tokensExpression(id) → the page's expression for one component's page (#c-...): { rows, findings: [{ kind, ... }] }
//   tokenLine(f)         → the words for one finding
import { noteFired } from './check-fires.mjs';

const KINDS = { moves: 'token-moves-nothing', unnamed: 'token-not-named' };
export const TOKEN_KINDS = [{ kind: 'token-moves-nothing' }, { kind: 'token-not-named' }].map((k) => k.kind);

// The expression runs in the page, so what it found is counted where the page is read (control-center-render.mjs):
// read is whether a component's page, the only one with a Playground, was read at all (check-fires.mjs).
export const noteTokens = (findings, read) => { if (read) noteFired('playground-tokens.mjs', findings); };

// The properties a row of the list stands for, by its label.
export const ROW_PROPS = {
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'],
  'padding-top-bottom': ['padding-top', 'padding-bottom'], 'padding-left-right': ['padding-left', 'padding-right'],
  'padding-top': ['padding-top'], 'padding-right': ['padding-right'], 'padding-bottom': ['padding-bottom'], 'padding-left': ['padding-left'],
  gap: ['row-gap', 'column-gap'], background: ['background-color'], border: ['border-top-color'], color: ['color'],
  radius: ['border-top-left-radius'], 'border-top-left-radius': ['border-top-left-radius'], 'border-top-right-radius': ['border-top-right-radius'],
  'border-bottom-right-radius': ['border-bottom-right-radius'], 'border-bottom-left-radius': ['border-bottom-left-radius'],
  'font size': ['font-size'], 'line height': ['line-height'], 'font weight': ['font-weight'], 'letter spacing': ['letter-spacing'],
};

// What is read of each element of the drawing, before and after a token is given another value.
const SEEN = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-width', 'outline-color', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'box-shadow',
  'font-size', 'line-height', 'font-weight', 'letter-spacing', 'font-family', 'fill', 'stroke', 'opacity', 'width', 'height'];

// A value written into the expression the page runs, as a literal nothing in it can close or break out of.
const lit = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function tokensExpression(id) {
  return `(() => {
  const sec = document.getElementById(${lit(id)});
  const pv = sec && sec.querySelector('.pg-preview'), table = sec && sec.querySelector('.pg-tokens');
  if (!pv || !table || !pv.firstElementChild) return { rows: 0, findings: [] };
  const ROW_PROPS = ${lit(ROW_PROPS)}, SEEN = ${lit(SEEN)};
  // Every element of the drawing, those a component draws in its shadow root too.
  const under = (n) => [...n.children].flatMap((k) => [k, ...(k.shadowRoot ? under(k.shadowRoot) : []), ...under(k)]);
  const nodes = [pv, ...under(pv)], roots = nodes.filter((n) => n.shadowRoot).map((n) => n.shadowRoot);
  const stop = document.createElement('style');
  stop.textContent = '.pg-preview, .pg-preview *, .pg-preview *::before, .pg-preview *::after { transition: none !important; animation: none !important; }';
  document.head.appendChild(stop);
  const stops = roots.map((r) => { const s = document.createElement('style'); s.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }'; r.appendChild(s); return s; });
  const read = () => nodes.map((n) => [null, '::before', '::after'].map((p) => { const cs = getComputedStyle(n, p); return SEEN.map((k) => cs.getPropertyValue(k)).join('|'); }).join('/')).join('\\n');
  // A value of the same kind that differs, so the drawing must move where the token is read.
  const probe = document.createElement('i'); probe.hidden = true; document.body.appendChild(probe);
  const isColour = (v) => { probe.style.color = ''; probe.style.color = v; return !!probe.style.color; };
  const other = (v) => {
    v = String(v || '').trim();
    if (/^-?[\\d.]+(px|rem|em|%)$/.test(v)) return v === '137px' ? '139px' : '137px';
    if (/^-?[\\d.]+$/.test(v)) return v === '137' ? '139' : '137';
    if (/\\d+(px)?\\s+-?\\d+(px)?\\s/.test(v) && /rgb|#|hsl|color/.test(v)) return '0 0 0 13px rgb(1, 2, 3)';
    if (v && isColour(v)) return /^rgb\\(1, 2, 3\\)$/.test(v) ? 'rgb(3, 2, 1)' : 'rgb(1, 2, 3)';
    return '"Planted Sentinel", monospace';
  };
  const given = (name, value) => { for (const n of nodes) if (n.style) n.style.setProperty(name, value); };
  const taken = (name) => { for (const n of nodes) if (n.style) n.style.removeProperty(name); };
  const resolved = (name) => { for (const n of nodes) { const v = getComputedStyle(n).getPropertyValue(name).trim(); if (v) return v; } return ''; };
  const findings = [], rows = [...table.querySelectorAll('tbody tr')];
  try {
    const before = read();
    const listed = new Map();
    for (const tr of rows) for (const b of tr.querySelectorAll('[data-tk-var]')) {
      const name = b.getAttribute('data-tk-var'), label = (tr.cells[0] && tr.cells[0].textContent || '').trim();
      if (/^--[\\w-]+$/.test(name) && !listed.has(name)) listed.set(name, label);
    }
    for (const [name, label] of listed) {
      // One the page gives no value (its rule falls back to its own) says nothing of its kind: a colour is tried, then a size.
      const now = resolved(name);
      const moved = (now ? [other(now)] : ['rgb(1, 2, 3)', '137px']).some((v) => { given(name, v); const m = read() !== before; taken(name); return m; });
      if (!moved) findings.push({ kind: 'token-moves-nothing', token: name, row: label });
    }
    // The page's variables, read once from its own sheets.
    const vars = new Set();
    const walk = (list) => { for (const r of list || []) { if (r.style) for (let i = 0; i < r.style.length; i++) { const p = r.style[i]; if (p.startsWith('--') && !p.startsWith('--cc-')) vars.add(p); } if (r.cssRules) walk(r.cssRules); } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { /* another origin's sheet */ } }
    const same = (a, b) => { if (a === b) return true; if (!isColour(a) || !isColour(b)) return false; probe.style.color = a; const x = getComputedStyle(probe).color; probe.style.color = b; return x === getComputedStyle(probe).color; };
    for (const tr of rows) {
      const label = (tr.cells[0] && tr.cells[0].textContent || '').trim(), props = ROW_PROPS[label];
      if (!props || tr.querySelector('[data-tk-var]')) continue;
      const shown = (tr.cells[1] && tr.cells[1].textContent || '').split('\\u00b7')[0].trim().replace(/\\s+\\d+%$/, '');
      if (!shown || /^(0|0px|-|none|normal|transparent)$/.test(shown)) continue;
      // The element the row describes: the outermost of the drawing that shows this value.
      const el = nodes.slice(1).find((n) => props.every((p) => same(getComputedStyle(n).getPropertyValue(p).trim(), shown)));
      if (!el) continue;
      const was = props.map((p) => getComputedStyle(el).getPropertyValue(p)).join('|');
      for (const name of vars) {
        const v = getComputedStyle(el).getPropertyValue(name).trim();
        if (!v || !same(v, shown)) continue;
        given(name, other(v));
        const now = props.map((p) => getComputedStyle(el).getPropertyValue(p)).join('|');
        taken(name);
        if (now !== was) { findings.push({ kind: 'token-not-named', token: name, row: label, shown }); break; }
      }
    }
  } finally { stop.remove(); stops.forEach((s) => s.remove()); probe.remove(); }
  return { rows: rows.length, findings };
})()`;
}

export function tokenLine(f) {
  if (f.kind === KINDS.moves) return `the Playground lists ${f.token} behind its ${f.row}, but given another value it moves nothing the drawing shows`;
  if (f.kind === KINDS.unnamed) return `the Playground shows its ${f.row} as ${f.shown}, a bare value, but ${f.token} sets it: given another value, the ${f.row} changes`;
  return f.kind;
}
