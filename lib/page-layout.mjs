// How a page may lay itself out: with the system's own layout components first, and where they do not reach, with a
// style that arranges (columns, gaps, margins, a width) and takes every value from the system.
//
// Watched in a trial: with every style refused, agents left forms stuck to the window's edge and stretched across it,
// and a page made of the system's parts alone read as parts stacked on a blank sheet. Free styles are no answer either:
// colours and sizes of the page's own are what a design system is there to end.
//
//   layoutValues(ROOT, cfg)            → what the system names: { vars, sizes, screens, exports }
//   styleFindings(attr, values, opts)  → the text of each part of a style that is not the system's
//   layoutLines(values, components)    → the catalog's lines: what lays a page out here
//   LAYOUT_COMPONENT                   → the name of a component that only arranges others
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const LAYOUT_COMPONENT = /^(?:(?:css|flex|flexible|simple|page|app|ds)?-?(?:grid|stack|container|layout|row|column|col|columns|flex|box|inline|cluster|spacer|section|content)|[hv]-?stack|grid-?(?:item|column|row|col))$/i;

const px = (n, unit) => +(Number(n) * (/em/i.test(unit) ? 16 : 1)).toFixed(3);
const kebab = (s) => String(s).replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase();
const SPACING = /spac|gap|gutter|inset|padding|margin|layout|size|container/i;

// Whether a rule's variables reach a page's own elements: declared on the whole page, or on a theme the page is put in.
// One declared on a component's class holds nothing outside it, and a page that used it got no room at all.
const reaches = (selector, themes) => selector.split(',').some((s) => { const t = s.trim(); return /^(?::root|:host|html|body|\*|@theme(?:\s+\w+)?)$|^(?::root|html|body)?\[data-[^\]]+\]$/.test(t) || themes.has(t); });

export function reachingVars(css, themes = new Set()) {
  const out = new Map(), text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    if (!m[2].includes('--')) continue;
    const selector = m[1].split(';').pop().trim();
    if (!reaches(selector, themes)) continue;
    for (const v of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) if (!out.has(v[1])) out.set(v[1], v[2].trim());
  }
  return out;
}

export async function layoutValues(ROOT, cfg = {}) {
  let css = '';
  for (const f of [cfg.paths?.themeCSS ?? []].flat()) { try { css += `\n${readFileSync(resolve(ROOT, f), 'utf8')}`; } catch { /* no theme file: its packages may still name the sizes */ } }
  const themes = new Set((cfg.figma?.modes ?? []).map((m) => /^class:(.+)$/.exec(m?.cssSelector ?? '')?.[1]).filter(Boolean).map((c) => `.${c}`));
  const vars = reachingVars(css, themes), sizes = new Map(), exports = new Map();
  // Every size the system names, wherever it is declared: what a value written by hand is held to.
  const named = (n, name) => { if (n > 0) sizes.set(n, [...new Set([...(sizes.get(n) ?? []), name])]); };
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*(\d*\.?\d+)(px|rem)\s*(?=[;}\n])/g)) if (SPACING.test(m[1]) && !/font|line|letter|radius|border|icon/i.test(m[1])) named(px(m[2], m[3]), vars.has(m[1]) ? `var(${m[1]})` : m[1]);
  let screens = [];
  try {
    const { packageSizes, systemBreakpoints } = await import('./system-packages.mjs');
    for (const { name, value, from } of packageSizes(ROOT)) { exports.set(name, { value, from }); const v = /^(\d*\.?\d+)(px|r?em)$/.exec(String(value)); if (v) named(px(v[1], v[2]), name); }
    screens = systemBreakpoints(ROOT, cfg).map((b) => ({ name: b.label ?? b.value, px: b.px }));
  } catch { /* neither packages nor breakpoints: the theme is what there is */ }
  // Colours the system sets only inside one of its themes: on a page outside them all, each is empty.
  const open = reachingVars(css), themed = themes.size ? { by: [...themes][0], names: [...vars.keys()].filter((n) => !open.has(n)) } : null;
  return { vars, sizes, screens, exports, themed: themed?.names.length ? themed : null };
}

// Kept for the check that reads the code alone, which must answer at once: maps as lists, and back.
export const keptLayout = (v) => (v ? { vars: [...v.vars], sizes: [...v.sizes], screens: v.screens, exports: [...v.exports], themed: v.themed ?? null } : null);
export const readLayout = (k) => (k ? { vars: new Map(k.vars), sizes: new Map(k.sizes), screens: k.screens ?? [], exports: new Map(k.exports), themed: k.themed ?? null } : null);

const ARRANGES = /^(?:display|flex(?:-(?:direction|wrap|flow|grow|shrink|basis))?|order|(?:align|justify|place)-(?:items|content|self)|gap|row-gap|column-gap|grid(?:-(?:template(?:-(?:columns|rows|areas))?|auto-(?:flow|columns|rows)|area|column|row|column-start|column-end|row-start|row-end))?|(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:min-|max-)?(?:width|height|inline-size|block-size)|box-sizing|text-align)$/;
const TYPE = /^(?:font|font-size|font-weight|line-height|letter-spacing|font-family)$/;
const WIDE = /^(?:(?:min-|max-)?(?:width|inline-size)|flex(?:-basis)?|grid-(?:template|auto)-columns|grid-template|grid)$/;
const COLOUR = /^color$/;
// What a part of the page's own may be drawn with, so a comparison, a panel or the open row can be shown: the system's
// colours alone, and never on a component, whose look is its own.
const DRAWS = /^(?:background(?:-color)?|border(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?(?:-color)?)$/;

// The declarations of a style: { prop, value, code } (code: the value is the script's, a name or an expression).
export function declarations(raw, value) {
  const name = String(raw).replace(/^(?::|v-bind:)/, '');
  if (/^style:/.test(name)) return [{ prop: kebab(name.slice(6)), value: String(value ?? '').replace(/^\{|\}$/g, '').trim(), code: /^\{/.test(String(value ?? '')) }];
  // A note beside a value (// stays over the top) is no value.
  let text = String(value ?? '').replace(/\/\*[\s\S]*?\*\/|(^|[\s,{])\/\/[^\n]*/g, '$1').trim(); const bound = /^(?::|v-bind:)/.test(raw) || /^\{/.test(text);
  if (!bound) return text.split(';').map((d) => /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(d)).filter(Boolean).map((m) => ({ prop: m[1].toLowerCase(), value: m[2], code: false }));
  while (/^\{[\s\S]*\}$/.test(text)) text = text.slice(1, -1).trim();
  if (/^[A-Za-z_$][\w$.]*$/.test(text)) return [{ prop: null, value: text, code: true }];
  // One whole style or another (late ? bodyStrong : body): each is read, the question is no value.
  const pick = /^[^?{]*[^?{\s.]\s*\?(?![.?])\s*(\{[^{}]*\}|[A-Za-z_$][\w$.]*)\s*:\s*(\{[^{}]*\}|[A-Za-z_$][\w$.]*)$/.exec(text);
  if (pick) return [pick[1], pick[2]].filter((v) => !/^(?:undefined|null)$/.test(v)).flatMap((v) => declarations(raw, `{${v}}`));
  const parts = []; let d = 0, q = null, cur = '';
  for (const ch of text) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (/["'`]/.test(ch)) q = ch; else if (/[([{]/.test(ch)) d++; else if (/[)\]}]/.test(ch)) d--;
    if (ch === ',' && !d) { parts.push(cur); cur = ''; } else cur += ch;
  }
  return [...parts, cur].map((p) => p.trim()).filter(Boolean).map((p) => {
    if (p.startsWith('...')) return { prop: null, value: p.slice(3).trim(), code: true };
    const m = /^(['"]?)([\w-]+)\1\s*(?::\s*([\s\S]+))?$/.exec(p);
    if (!m) return { prop: '?', value: p, code: true };
    const v = m[3] ?? m[2], lit = v.includes('${') ? null : /^(['"`])([^'"`]*)\1$/.exec(v);
    return { prop: kebab(m[2]), value: lit ? lit[2] : v, code: !lit, number: /^-?\d*\.?\d+$/.test(v) };
  });
}

// imports: each name the page imports → where from. bindings: the literals its script names.
export function styleFindings(attr, values, { imports = new Map(), bindings = {}, scope = null, own = false } = {}) {
  const out = [], { vars, sizes, screens, exports } = values;
  const ours = (name) => { const from = imports.get?.(name) ?? null; return !!from && ((scope && from.startsWith(`${scope}/`)) || [...exports.values()].some((e) => e.from === from)); };
  const near = (n) => { const all = [...sizes.keys()].sort((a, b) => a - b), below = all.filter((v) => v <= n).pop(), above = all.find((v) => v > n); return [below, above].filter((v) => v != null).map((v) => `${sizes.get(v)[0]} (${v}px)`).join(' or '); };
  const hand = (prop, n, text) => {
    if (n === 0 || (n <= 1 && !/width|size/.test(prop))) return null;
    if (WIDE.test(prop) && screens.some((s) => s.px === n)) return null;
    const names = sizes.get(n);
    if (names && !WIDE.test(prop)) { const reach = names.find((x) => x.startsWith('var(')) ?? names.find((x) => exports.has(x)); return reach ? `${prop}: ${text} is written by hand: use ${reach}${exports.has(reach) ? ` from ${exports.get(reach).from}` : ''}` : null; }
    if (names) return null;
    if (WIDE.test(prop)) return `${prop}: ${text} is a width of the page's own: use one of the system's screen widths${screens.length ? ` (${screens.map((s) => `${s.px}px`).join(', ')})` : ''}, a percentage, fr, or up to 90ch for text`;
    return `${prop}: ${text} is not a space the system has${near(n) ? `: the nearest are ${near(n)}` : ''}`;
  };
  const read = (prop, value) => {
    if (DRAWS.test(prop)) {
      const said = String(value), rest = said.replace(/var\((?:[^()]|\([^()]*\))*\)/g, ' ').replace(/\b(?:solid|none|transparent|0|1px)\b/g, ' ');
      for (const m of said.matchAll(/var\(\s*(--[\w-]+)/g)) if (!vars.has(m[1])) out.push(`${prop}: var(${m[1]}) is no token of the system`);
      if (/[\w#]/.test(rest)) out.push(`${prop}: ${said.slice(0, 40)} is the page's own: take the colour from the system's tokens, with a line of 1px solid at most`);
      return;
    }
    for (const m of String(value).matchAll(/var\(\s*(--[\w-]+)/g)) if (!vars.has(m[1])) out.push(`${prop}: var(${m[1]}) ${sizes.size && [...sizes.values()].flat().includes(m[1]) ? 'is set only inside one of the system\'s components, so it is empty on a page' : 'is no token of the system'}`);
    const rest = String(value).replace(/var\((?:[^()]|\([^()]*\))*\)/g, ' ');
    if (COLOUR.test(prop) || TYPE.test(prop)) { if (/[\w#]/.test(rest.replace(/\b(?:inherit|currentcolor)\b/gi, ''))) out.push(`${prop}: ${String(value).slice(0, 40)} is the page's own: take it from the system's ${COLOUR.test(prop) ? 'colour' : 'text'} tokens, or use the component that says it that way`); return; }
    for (const m of rest.matchAll(/(-?\d*\.?\d+)(px|r?em|pt|cm|mm|in|vw|vh|dvh|svh|lvh|vmin|vmax|ch|%|fr)?(?![\w.])/g)) {
      const n = Math.abs(Number(m[1])), unit = m[2] ?? '';
      if (/^(?:%|fr|vw|vh|dvh|svh|lvh)$/.test(unit) || (!unit && !/^(?:padding|margin|gap|row-gap|column-gap|(?:min-|max-)?(?:width|height|inline-size|block-size))/.test(prop))) continue;
      if (unit === 'ch') { if (n > 90) out.push(`${prop}: ${m[0]} runs past what reads well: 90ch at most`); continue; }
      const said = hand(prop, px(n, unit || 'px'), m[0]);
      if (said) out.push(said);
    }
  };
  for (const d of declarations(attr.raw, attr.value)) {
    if (d.prop && !ARRANGES.test(d.prop) && !TYPE.test(d.prop) && !COLOUR.test(d.prop) && !(own && DRAWS.test(d.prop))) { out.push(`${d.prop === '?' ? d.value.slice(0, 40) : d.prop}: a page's own style may only arrange (columns, gaps, margins, padding, widths) and take the system's text styles; how a part looks is the component's`); continue; }
    if (!d.code || d.number) { read(d.prop, d.value); continue; }
    // A name: the system's own value, or one the script wrote, read as if it were here.
    const names = [...d.value.replace(/(['"`])((?:(?!\1).)*?)\1/g, ' ').matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)/g)].map((m) => m[1]);
    for (const m of d.value.matchAll(/(['"`])((?:(?!\1).)*?)\1/g)) if (d.prop && /\d|--/.test(m[2])) read(d.prop, m[2].replace(/\$\{[^}]*\}/g, ' '));
    // What a choice asks (phone ? a : b) is no value: only what it picks is.
    const asked = new Set([...d.value.matchAll(/(?<![\w$.])([A-Za-z_$][\w$.]*)[^?:,]*\?(?![.?])/g)].flatMap((m) => m[0].match(/[A-Za-z_$][\w$]*/g) ?? []));
    for (const n of new Set(names)) {
      if (asked.has(n)) continue;
      if (ours(n) || /^(?:Math|String|Number|true|false|null|undefined)$/.test(n)) continue;
      const lit = bindings[n];
      if (lit != null && /^\s*\{/.test(String(lit))) { out.push(...styleFindings({ raw: 'style', value: `{${lit}}` }, values, { imports, bindings: {}, scope, own })); continue; }
      const word = lit != null && /^\s*(['"`]?)([^'"`]*)\1\s*;?\s*$/.exec(String(lit));
      if (word && d.prop) { read(d.prop, word[2]); continue; }
      if (lit == null && d.value.includes('?')) continue;   // which of two to use: each is read where it is written
      out.push(`${d.prop ?? 'style'}: ${n} is not a value the system names: write the token, or import it from the system`);
    }
  }
  return [...new Set(out)];
}

// The catalog's lines. The system's own layout components come first: a page laid out by them keeps its columns at
// every width without a style.
// A space anyone may use, never one a component keeps for itself (the gap of a bullet list): named for the space at its
// start, after the few letters every token of the system begins with.
export function generalSpace(vars) {
  const names = [...vars.keys()].map((n) => n.replace(/^--/, '')), firsts = new Map();
  for (const n of names) { const f = n.split('-')[0]; firsts.set(f, (firsts.get(f) ?? 0) + 1); }
  const [lead, many] = [...firsts].sort((a, b) => b[1] - a[1])[0] ?? [], SPACE = /^(?:spac|gap|gutter|layout|inset|size)/i, prefix = names.length > 3 && many > names.length * 0.6 && !SPACE.test(lead) ? `${lead}-` : '';
  return (n) => { const bare = n.replace(/^var\(|\)$/g, '').replace(/^--/, ''); return SPACE.test(bare.startsWith(prefix) ? bare.slice(prefix.length) : bare); };
}

export function layoutLines(values, components = []) {
  const own = components.filter((n) => LAYOUT_COMPONENT.test(n)), { vars, screens, exports } = values;
  const general = generalSpace(vars);
  const size = ([, v]) => /^\d*\.?\d+(?:px|rem)$/.test(v) && v !== '0px';
  const spaces = [...vars].filter(([n]) => /spac|gap|gutter|layout|inset/i.test(n) && !/advanced|letter|line|height|icon/i.test(n)).filter(size).sort((a, b) => general(b[0]) - general(a[0])).slice(0, 16).map(([n, v]) => `var(${n}) (${v})`);
  const coded = (re) => [...exports].filter(([n, e]) => re.test(n) && e.value !== 'text style'), taken = (coded(/^spac/i).length ? coded(/^spac/i) : coded(/^layout/i)).slice(0, 14), from = taken[0]?.[1].from;
  const styles = [...exports].filter(([n, e]) => e.value === 'text style' && /head|title|display|body|label|caption/i.test(n)).slice(0, 24);
  const type = [...vars.keys()].filter((n) => /font-?size|text-?style|type-/i.test(n)).slice(0, 8).map((n) => `var(${n})`);
  return ['How to lay the page out (nobody else gives it its margins, its columns or its width):',
    ...(own.length ? [`  the system's own layout components, first: ${own.join(', ')} (--detail ${own.slice(0, 4).join(',')})`] : []),
    ...(spaces.length ? [`  spaces: ${spaces.join(', ')}`] : []),
    ...(taken.length ? [`  spaces, as code: import { ${taken.map(([n]) => n).join(', ')} } from '${from}' (${taken.map(([, e]) => e.value).join(', ')})`] : []),
    ...(screens.length ? [`  widths: the system's screens (${screens.map((s) => `${s.name} ${s.px}px`).join(', ')}), a percentage, fr, or up to 90ch for text`] : ['  widths: a percentage, fr, or up to 90ch for text']),
    ...(styles.length ? [`  text styles, as code (style={{ ...${styles[0][0]} }}): import { ${styles.map(([n]) => n).join(', ')} } from '${styles[0][1].from}'`] : []),
    ...(type.length && !styles.length ? [`  text sizes: ${type.join(', ')}`] : []),
    '  where no layout component reaches, a style on a div, main or section may arrange (display, columns, gap, margin, padding, width) with those values only. On those same elements, never on a component, a background or a 1px solid line may take one of the system\'s colour tokens: a bar that compares two figures, a panel, a divider. A colour, a shadow or a size of your own is refused.',
    ...(values.themed ? [`  ${values.themed.names.length} of its tokens have a value only inside a theme (var(${values.themed.names.find((n) => /interactive|primary|background|text/i.test(n)) ?? values.themed.names[0]}) among them): put the whole page in ${components.includes('Theme') ? `the system's Theme (--detail Theme)` : `className="${values.themed.by.slice(1)}"`}, or what they colour is not seen`] : []),
    ...(barExample(values) ? [`  two figures compared: ${barExample(values)}`] : [])];
}

// How a page takes its column and its margins here, written out with the system's own values: a warning that says only
// "centre it" was read, and the page left where it stood.
export function columnExample(values, syntax = 'jsx', { form = false } = {}) {
  if (!values) return '';
  const all = [...values.sizes].filter(([, names]) => names.length), jsx = syntax === 'jsx';
  const general = generalSpace(values.vars), named = (names) => (jsx ? names.find((n) => values.exports.has(n) && /spac/i.test(n)) ?? names.find((n) => values.exports.has(n)) : null) ?? names.find((n) => n.startsWith('var(') && general(n)) ?? names.find((n) => /^var\(.*spac/i.test(n)) ?? names.find((n) => n.startsWith('var('));
  const near = (want) => all.map(([n, names]) => ({ n, name: named(names) })).filter((x) => x.name && x.n >= 12).sort((a, b) => Math.abs(a.n - want) - Math.abs(b.n - want))[0]?.name;
  const top = near(48), side = near(16); if (!top || !side) return '';
  const coded = [...new Set([top, side])].filter((n) => values.exports.has(n)), from = coded.length ? values.exports.get(coded[0]).from : null;
  const part = (n) => (values.exports.has(n) ? `\${${n}}` : n);
  const pad = coded.length ? `\`${part(top)} ${part(side)}\`` : `'${top} ${side}'`;
  // What is typed into stands in a narrow column: the system's smallest screen, never a line of reading.
  const least = Math.min(...(values.screens ?? []).map((s) => s.px).filter((n) => n >= 280 && n <= 480)), wide = form && Number.isFinite(least) ? `${least}px` : '60ch';
  return jsx ? `<main style={{ maxWidth: '${wide}', margin: '0 auto', padding: ${pad} }}>${from ? `, with import { ${coded.join(', ')} } from '${from}'` : ''}` : `<main style="max-width: ${wide}; margin: 0 auto; padding: ${top} ${side}">`;
}

// A page of several groups, arranged and ready to be filled: told in words alone, the groups came out stuck to one
// another, in a phone's column, or each starting at an edge of its own. Written with the system's own values, so the
// check takes it as it is, and one column on a phone with nothing more to write.
// What the frames below are written with: the system's own spaces, screen widths and quiet line, in the page's syntax.
function frameKit(values, syntax) {
  if (!values) return null;
  const jsx = syntax === 'jsx', all = [...values.sizes].filter(([, names]) => names.length);
  const general = generalSpace(values.vars), pick = (names) => (jsx ? names.find((n) => values.exports.has(n) && /spac/i.test(n)) : null) ?? names.find((n) => n.startsWith('var(') && general(n)) ?? null;
  const near = (want) => all.map(([n, names]) => ({ n, name: pick(names) })).filter((x) => x.name && x.n >= 4).sort((a, b) => Math.abs(a.n - want) - Math.abs(b.n - want))[0]?.name;
  const [s, m, l, xl] = [near(8), near(16), near(32), near(48)]; if (!s || !m || !l || !xl) return null;
  const px = (values.screens ?? []).map((x) => x.px).sort((a, b) => a - b), least = px.find((n) => n >= 280 && n <= 480), wide = least && px.find((n) => n >= least * 2 + 32 && n <= 1000), broad = px.find((n) => n >= 1000 && n <= 1400);
  const line = [...values.vars.keys()].filter((n) => /border-?subtle|divider|border(?:-color)?$/i.test(n)).sort((a, b) => /divider|subtle/i.test(b) - /divider|subtle/i.test(a) || a.length - b.length || a.localeCompare(b))[0];
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const two = (a, b) => (values.exports.has(a) || values.exports.has(b) ? { code: `\`${[a, b].map((n) => (values.exports.has(n) ? `\${${n}}` : n)).join(' ')}\`` } : `${a} ${b}`);
  const value = (v) => (v.code ?? (values.exports.has(v) ? v : `'${v}'`));
  const style = (o) => (jsx ? `style={{ ${Object.entries(o).map(([k, v]) => `${k}: ${value(v)}`).join(', ')} }}` : `style="${Object.entries(o).map(([k, v]) => `${kebab(k)}: ${v}`).join('; ')}"`);
  const note = (t) => (jsx ? `{/* ${t} */}` : `<!-- ${t} -->`);
  const coded = [...new Set([s, m, l, xl])].filter((n) => values.exports.has(n));
  const open = (width) => [`  <main ${style({ padding: two(xl, m) })}>`, `    <div ${style({ maxWidth: width, margin: '0 auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: l })}>`];
  const from = jsx && coded.length ? [`  import { ${coded.join(', ')} } from '${values.exports.get(coded[0]).from}';`] : [];
  return { jsx, s, m, l, line, two, style, note, open, from, least, wide: wide ? `${wide}px` : '80ch', broad: broad ? `${broad}px` : '100%', close: ['    </div>', '  </main>'] };
}

export function groupsExample(values, syntax = 'jsx') {
  const k = frameKit(values, syntax); if (!k) return [];
  const { jsx, s, m, l, line, two, style, note } = k, cols = `repeat(auto-fit, minmax(min(100%, ${k.wide.endsWith('px') ? `${k.least}px` : '34ch'}), 1fr))`;
  return ['A page of several groups (documents to hand in, settings, the parts of a form), arranged: keep this frame as it is and fill it with the components. It is two columns on a wide screen and one on a phone by itself.',
    ...k.from, ...k.open(k.wide),
    `      <div ${style({ display: 'grid', gap: s })}>${note('the title, the largest words on the page; one line with what to do and its limits')}</div>`,
    `      ${note('one section for each group, all the same')}`,
    `      <section ${style({ display: 'grid', gridTemplateColumns: cols, gap: two(m, l), paddingTop: m, ...(line ? { borderTop: `1px solid var(${line})` } : {}) })}>`,
    `        <div ${style({ display: 'grid', gap: s, alignContent: 'start', justifyItems: 'start' })}>${note('its name, how it stands (the system\'s tag), a short help')}</div>`,
    `        <div ${style({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: m, alignContent: 'start' })}>${note(`for each item a <div ${jsx ? 'style={{ display: \'grid\', gap: …, justifyItems: \'start\' }}' : 'style="display: grid; gap: …; justify-items: start"'}> with the smallest space: its name, its box, and the button that puts it right`)}</div>`,
    '      </section>',
    `      <div ${style({ display: 'grid', gap: s, justifyItems: 'start' })}>${note('what is still missing, by name; then the one heavy button')}</div>`,
    ...k.close];
}

// A few things to choose between: listed in rows, what sets them apart (the price first of all) was small and far from
// its name, and nothing could be compared at a glance.
export function choicesExample(values, syntax = 'jsx') {
  const k = frameKit(values, syntax); if (!k) return [];
  const { s, m, style, note } = k;
  return ['Two to four things to choose between (plans, offers, versions), arranged: side by side in the system\'s own card or tile, the selectable one where it has it, never rows of a list or a table.',
    ...k.from, ...k.open(k.broad),
    `      <div ${style({ display: 'grid', gap: s })}>${note('the title; what the person has now, in one line')}</div>`,
    `      <div ${style({ display: 'grid', gap: s, justifyItems: 'start' })}>${note('what changes every figure at once (monthly or yearly), with its label, no wider than its words; what they have now keeps its mark in the period they pay by')}</div>`,
    `      <div ${style({ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 30ch), 1fr))', gap: m })}>${note(`a card each, all the same height, the one they have chosen from the start, and in each a <div> with display: grid and the smallest space: its name with the tag of the one they have on the same line, its price in one of the system's large text styles with what the other period saves on it in money under it, then the same facts in the same order in every card (a quiet label, its value), also what one of them does not have`)}</div>`,
    `      <div ${style({ display: 'grid', gap: s, justifyItems: 'start' })}>${note('what choosing changes and from when; then the one heavy button, naming what was chosen')}</div>`,
    `      ${note('confirming says the old and the new side by side, and the page after it the same: what they have until when, what starts when, the first amount and its date, how to go back')}`,
    ...k.close];
}

// One thing worked on with what is known about it beside it.
export function besideExample(values, syntax = 'jsx') {
  const k = frameKit(values, syntax); if (!k) return [];
  const { s, m, l, line, style, note } = k;
  return ['One thing worked on with what is known about it beside it (a request and its customer, an order, a record), arranged: the work takes the wide column, the facts the narrow one, and on a phone the facts come under it.',
    ...k.from, ...k.open(k.broad),
    `      <div ${style({ display: 'grid', gap: s, justifyItems: 'start' })}>${note('the title: what it is about, in the words of who asked; its number, how it stands (the system\'s tag) and since when, on one line under it')}</div>`,
    `      <div ${style({ display: 'flex', flexWrap: 'wrap', gap: l, alignItems: 'flex-start' })}>`,
    `        <div ${style({ flex: '999 1 60%', minWidth: 'min(100%, 45ch)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: m })}>${note('the work, oldest first: each entry with who, when and the words, whose side it comes from told apart by more than colour; then the field to answer in, as wide as the entries, its one heavy button under it')}</div>`,
    `        <aside ${style({ flex: '1 1 30ch', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: m, ...(line ? { borderTop: `1px solid var(${line})` } : {}), paddingTop: m })}>${note('what can be changed about it first (its status, its priority; never said again in a tag beside it, and choosing its last status finishes it), then the facts, each a quiet label over its value')}</aside>`,
    '      </div>',
    `      ${note('once it is finished: the last entry is the one that settled it, one message says so and when, the field to answer in is gone, what could be changed is said as words, and one quiet button opens it again')}`,
    ...k.close];
}

// One thing followed until it is done: a parcel, a repair, a claim. Told as loose lines beside a table, neither what comes
// next nor where it stands was seen.
export function followExample(values, syntax = 'jsx') {
  const k = frameKit(values, syntax); if (!k) return [];
  const { s, m, l, style, note } = k;
  return ['One thing followed until it is done (a parcel, a repair, a claim, an application), arranged: where it stands and what comes next on the wide side with what can still be changed under it, its steps on the narrow one, each side in the same place in every state.',
    ...k.from, ...k.open(k.broad),
    `      <div ${style({ display: 'grid', gap: s, justifyItems: 'start' })}>${note('what it is and who it is from, quiet; the title: where it stands now, in kind words when it went wrong (Sorry, we missed you); one line that says where it is and when that was read')}</div>`,
    `      <div ${style({ display: 'flex', flexWrap: 'wrap', gap: l, alignItems: 'flex-start' })}>`,
    `        <div ${style({ flex: '999 1 60%', minWidth: 'min(100%, 45ch)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: l })}>${note('first one card: when it comes or what happens next in the system\'s large text, that nothing has to be done if so, then where it is going, on its own lines under a quiet label; then what can still be changed and until when, a row for each choice, a line between rows, with its name, what it brings and a button or link that opens it, the buttons all one width; after a change the title, the card and the steps all say the new thing')}</div>`,
    `        <aside ${style({ flex: '1 1 30ch', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: m, justifyItems: 'start' })}>${note('the steps in the system\'s own progress steps, upright, where it has them: what is done with its day and hour, where it is now, what went wrong marked as such, and what is still to come with when; else a list where each step carries its mark')}</aside>`,
    '      </div>',
    ...k.close];
}

// Two figures side by side, for a system with no chart: a progress bar says "done so far", which a comparison is not.
export function barExample(values) {
  const all = [...(values?.vars.keys() ?? [])], first = (...res) => { for (const re of res) { const hit = all.filter((n) => re.test(n)).sort((a, b) => a.length - b.length || a.localeCompare(b))[0]; if (hit) return hit; } return null; };
  const now = first(/-interactive$/i, /(?:primary|accent|brand)$/i), then = first(/border-strong(?:-0?1)?$/i, /(?:border|neutral)[\w-]*(?:strong|secondary)$/i, /border$/i);
  const at = (values?.sizes?.get(16) ?? values?.sizes?.get(8) ?? []), space = at.find((n) => values.exports.has(n) && /spac/i.test(n)) ?? at.find((n) => /^var\(.*(?:spac|gap)(?!e?-?mono)/i.test(n)) ?? null;
  return now && then ? `a row each, its name, its figure ending on the right, and between them a bar as long as its share (width: 72%, ${space ? `height: ${space}, ` : ''}background: var(${now}) for the one that matters, var(${then}) for the other), aria-hidden since the figure says it` : '';
}

// How an item's name and the words that explain it are told apart here, with the system's own text styles.
export function namesExample(values, syntax = 'jsx') {
  if (!values) return '';
  const styles = [...values.exports].filter(([, e]) => e.value === 'text style').map(([n]) => n), first = (...res) => { for (const re of res) { const hit = styles.filter((n) => re.test(n)).sort((a, b) => a.length - b.length || a.localeCompare(b))[0]; if (hit) return hit; } return null; };
  const name = first(/^heading-?compact-?0?1$/i, /^heading-?0?1$/i, /label|heading/i), help = first(/^helper/i, /caption|label/i), quiet = [...values.vars.keys()].find((n) => /text.*secondary$/i.test(n)) ?? null;
  if (syntax !== 'jsx' || !name || !help) return '';
  return `<div style={{ ...${name} }}>Name</div> <div style={{ ...${help}${quiet ? `, color: 'var(${quiet})'` : ''} }}>What explains it</div>, with import { ${name}, ${help} } from '${values.exports.get(name).from}'`;
}

// What makes a page finished and not only correct, said before it is written.
export const FINISHED = ['A finished page, not parts on a blank sheet (it is reviewed as one):',
  '  room at the edges at every width; a form in a narrow column as wide as what is typed (one of the system\'s smallest screen widths), a text in one a person can read across, never the whole window; a page of several groups takes half a wide screen or more, each group\'s title, how it stands and its help on one side and its boxes on the other, with a line or clear room before the next group and before the button at the end; what matters most the largest and first.',
  '  content as it would really be: believable names, dates near today that agree with each other (the last three payslips are the last three months) and amounts; what someone must supply says its limits once, at the start, before they try (size, format, length); right above an action that is off, what is still missing by its name (Add the March payslip to send), and that all is in once it is; once it was used it leaves, with a message in its place that says what happens next.',
  '  an error is said once, where it can be put right, with what theirs is against the limit and what to do next; two messages never repeat or contradict each other. The link that helps with a field stands right under that field. The way to put it right is a button with a border that keeps its words after a second try, and what was accepted can still be replaced or taken out until it is sent.',
  '  one heavy button on the page; what each item repeats is a quiet one, and a message is the system\'s light kind. A button names what it does and how much: Pay £42.10, Add a payslip, never Add alone.',
  '  what can be pressed works to its end: the action a warning asks for opens what it needs, paying or downloading shows it working beside where it was pressed and then says it is done, a limit (size and kind) holds wherever a person can break it, Escape closes what opened, and the page takes back the room it had. Nothing on the page says it is a prototype; that goes in your reply.',
  '  the request\'s own words on its titles, buttons and choices; a guideline\'s wording is for what the request leaves open.',
  '  a long list sorts and pages, and its totals follow its filters; it is one block, joined as the system\'s own table examples join it: title and count, search and filters in one bar, the table, its pages right under it, and an empty state inside that same block, in the place the rows and their column titles had, that quotes what was searched for and offers the way back.',
  '  details show more than the row did, start at the top of the screen and are wide enough to read; their section titles are smaller than the name of what is open, a total stands out, and the list beside them stays the one it was: the same filter control, the same columns while there is room. A control that changes its kind as something opens reads as another page: choose the one that fits both.',
  '  a product\'s shell carries the person\'s account and an icon on each item of its navigation, where the system has them, and the content starts close to it; a card that sums something up links to the whole of it.',
  '  a card\'s title small (the system\'s smallest heading) and its figure large, cards side by side the same height, amounts in a column ending on the right; an item\'s name stands out from the words that explain it; the open row is marked in its list.',
  '  the page groups things as the request does (three payslips are one group, 2 of 3 in), and each thing it names is titled by that name one step under the page\'s title, with how it stands in a word at the right edge (Done, 2 of 3 in, Failed) and a line or clear room between groups. How it stands is said once for each item, on its own line, never again by a second mark under it, and one box holds an item (its name, its state, what went wrong and the way to put it right), not a stack of them: a file\'s own name does not say which document it is. The title and the control under it do not say it twice, and a group that is complete stops asking: what adds to it leaves, what replaces or removes stays.',
  '  parts one under another share their left and right edges, and beside a navigation they fill the room there is: a message as wide as the cards below it, its action at the end of its line. The title says what this page is, not the product\'s name again.',
  '  what one part says fits the others: a reading that is late makes this month\'s usage an estimate, a paid bill is no longer the next one. What a person changes is changed everywhere it is said, the title, the state beside it, the summary and the history too, before the page says it is saved. Times agree with the page\'s own clock: what was just done comes after everything before it, never past a limit the page itself gave, and in each state it is made from.',
  '  what a choice means is read before it is chosen: its name, and under it what it brings and until when (Collect it: Park Row, open until 20:00), never bare names with a dead button under them; a time limit is an hour or a date. What cannot be changed says why, and a choice can be taken back. Few enough to see (the free times of a day, three people) are shown, not kept in a list that opens; none is chosen ahead of the person unless it is theirs already, and a calendar opens where there is something to choose. Section titles are one size, well under the page\'s title.',
  '  facts of a different kind are not sentences of the same weight one under another: the one looked for is large, each of the others has a quiet label over it, and an address or a list keeps its lines.',
  '  two figures the request compares are drawn to compare, not only said (a bar each, as long as its share), with the difference in words.',
  '  what loads keeps the place and the height of what comes, a button\'s too, so nothing jumps: shapes only, no words or links among them.',
  '  on a phone it is arranged again: what matters stays in sight without scrolling sideways, and details take the screen. Search and the list come before summaries, and a summary is one line. A row takes two lines, its figure at the right edge, so eight or more are seen at once. What acts on several still says it in words (2 selected, Download), never a number and an icon.',
  '  a state (loading, empty, an error, details open, everything handed in and ready to send) is a page of its own that shows this one with a prop, so each is pictured: in prototypes/OrdersLoading.jsx, import Orders from \'./Orders\'; export default () => <Orders loading />.',
  '  before marking something missing, make it from what there is: a chart nobody has can be figures with bars drawn in the system\'s colours, or a short table; never a progress bar, which says how much is done. What stays missing goes in your reply and in data-missing, never as words on the page.'];
