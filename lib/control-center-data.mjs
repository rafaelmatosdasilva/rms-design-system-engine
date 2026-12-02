// control-center-data.mjs - what the engine's control center may show: only what Figma and the code agree on.
//
// A prop is shown as a control when Gate [15] matched it (component-prop-result.json, status "match"): Figma has it,
// the code accepts it under its counterpart name, with the same options and default. The control carries both
// names: Figma's as the label people read, the code's as the prop the code takes. Everything else (a prop missing on
// one side, a renamed one, a different default or option, a component not built yet, a recorded value that moved on
// one side) is not shown: it is counted in one line, and the person decides it before it appears.
//
// Pure: agreedView takes what the generator read and returns { components, notAgreed, modes }.
import { controlCenterOf } from './old-names.mjs';
import { roleWord, roleMarkup, roleSheetLines, roleOf } from './role-markup.mjs';
import { textStyle, textStyleKey, styleFields } from './text-styles.mjs';
import { sameValue } from './css-values.mjs';
import { behavioursFor, partSheetLines, roleKey } from './behaviour-contract.mjs';
import { requirementEntry } from './annotation-categories.mjs';
import { WCAG22, WCAG21_KIND, BEYOND_AA, BEYOND_KIND } from './wcag21.mjs';
import { figmaPropFor, BEHAVIOUR_PROP, STATE_PROP as STATE_DEFAULT_OFF } from './component-harness.mjs';
import { conventionFor } from './prop-binding.mjs';
import { figmaHolds, holdsDiffer } from './prop-holds.mjs';
import { slashed } from './shown-path.mjs';

const slug = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// A Figma prop name without its node suffix ("Label#3:4" → "Label").
const cleanName = (k) => String(k).replace(/#[\d:]+$/, '');

// The mode axes the page offers, like Figma's mode collections: colour from ds-config.json figma.modes (the same
// cssSelector forms the capture reads), size from the sizing collection's own modes (vars snapshot modeVariants).
// An axis is `scoped` when its CSS is an attribute block that nests ([data-color], [data-size]): then each component
// can flip its own preview, as a Figma mode does on a frame. A :root-only switch is global.
// The system's page text styles (its html and body rules' colour and font, the ones a component inherits) declared
// again on every element that carries its own mode: an inherited value is resolved on the page, so without this a
// component switched to Light on a Dark page would still inherit the Dark page's text colour.
const INHERITED = /^(color|font|font-family|font-size|font-weight|line-height|letter-spacing)$/;
export function modeRootCSS(css = '', scopes = MODE_SCOPES) {
  const text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
  const decls = {};
  for (const m of text.matchAll(/(?:^|[}\s,])(html|body)\s*\{([^{}]*)\}/g)) {
    for (const d of m[2].matchAll(/([\w-]+)\s*:\s*([^;]+);/g)) if (INHERITED.test(d[1]) && /var\(/.test(d[2])) decls[d[1]] = d[2].trim();
  }
  const body = Object.entries(decls).map(([k, v]) => `${k}: ${v};`).join(' ');
  return body ? `\n\n  /* == The page's text styles on each element with its own mode (inherited values follow that mode) == */\n  ${scopes.map((a) => `[${a}]`).join(', ')} { ${body} }\n` : '';
}

// The attributes an element carries its own mode with: the page's colour and size switches, and a colour mode the
// product sets with an attribute of its own ([data-theme="dark"]).
export const MODE_SCOPES = ['data-color', 'data-size'];
export const modeScopes = (cfg = {}) => { const m = colourAttrMode(cfg); return m ? [...MODE_SCOPES, m.attr] : MODE_SCOPES; };

// A colour mode the product sets with an attribute on its root ([data-theme="dark"] on <html>): the attribute, and the
// value its root mode takes on the page (Light → light), so a preview can go back to it inside a page in another mode.
// → { attr, base } or null.
export function colourAttrMode(cfg = {}) {
  const modes = cfg.figma?.modes ?? [];
  const data = modes.map((m) => String(m.cssSelector ?? 'root')).find((x) => x.startsWith('data:'));
  if (!data) return null;
  const a = data.slice(5).split('=')[0], attr = a.startsWith('data-') ? a : `data-${a}`;
  if (attr === 'data-color' || attr === 'data-size') return null;
  const root = modes.find((m) => String(m.cssSelector ?? 'root') === 'root');
  const base = root ? String(root.name ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') : '';
  return base ? { attr, base } : null;
}

// The product's own mode blocks on its root (:root[data-theme="dark"], :root[data-size="phone"], and the two at once)
// again without :root, so they nest as a Figma mode does on a frame: one component or one section of the page can be
// shown in a mode of its own. For a colour mode set this way (colourAttrMode), the root's own values of every variable
// its blocks change are written under its root mode's name too ([data-theme="light"]), so a preview can go back to it
// inside a page in another mode. '' when the theme has no such block.
export function attrModeCSS(css = '', mode = null) {
  const text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
  const decls = (body) => Object.fromEntries([...String(body).matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)].map((d) => [d[1], d[2].trim()]));
  const lines = (o) => Object.entries(o).map(([k, v]) => `    ${k}: ${v};`).join('\n');
  const blocks = [...text.matchAll(/(?:^|[}\s;]):root((?:\[[\w-]+=["']?[\w-]+["']?\])+)\s*\{([^{}]*)\}/g)].map((m) => ({ attrs: m[1].match(/\[[^\]]+\]/g), body: m[2] }));
  if (!blocks.length) return '';
  // [a][b] on one element, and each under the other: a section in one mode inside a page in the other.
  const nested = (attrs) => attrs.length === 1 ? attrs[0] : [attrs.join(''), attrs.join(' '), [...attrs].reverse().join(' ')].join(', ');
  let base = '';
  if (mode?.attr && mode.base) {
    const root = {};
    for (const m of text.matchAll(/(?:^|[}\s,;]):root\s*\{([^{}]*)\}/g)) Object.assign(root, decls(m[1]));
    const changed = [...new Set(blocks.filter((b) => b.attrs.length === 1 && b.attrs[0].startsWith(`[${mode.attr}=`)).flatMap((b) => Object.keys(decls(b.body))))].filter((k) => root[k] != null);
    if (changed.length) base = `  [${mode.attr}="${mode.base}"] {\n${lines(Object.fromEntries(changed.map((k) => [k, root[k]])))}\n  }\n`;
  }
  return `\n\n  /* == The product's own mode blocks on any element, each preview or section in its own (code values, nothing copied by hand) == */\n` + base +
    blocks.map((b) => `  ${nested(b.attrs)} {\n${lines(decls(b.body))}\n  }\n`).join('');
}

// The lines of a component's own CSS rules (every rule whose selector names its class, or its id when the selector
// is one, as #tt), 1-based, in a stylesheet.
export function ruleLines(css = '', cls = '') {
  if (!cls) return [];
  const token = /^[.#]/.test(cls) ? cls : `.${cls}`;
  const text = String(css), want = new RegExp(`${token.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}(?![\\w-])`), out = [];
  const lineAt = (i) => text.slice(0, i).split('\n').length;
  let depth = 0, start = 0, ruleStart = -1, ruleDepth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') { if (ruleStart < 0 && want.test(text.slice(start, i).replace(/\/\*[\s\S]*?\*\//g, ''))) { ruleStart = lineAt(start + text.slice(start, i).search(/\S/)); ruleDepth = depth; } depth++; start = i + 1; }
    else if (ch === '}') { depth--; if (ruleStart > 0 && depth === ruleDepth) { for (let l = ruleStart; l <= lineAt(i); l++) out.push(l); ruleStart = -1; } start = i + 1; }
    else if (ch === ';' && depth === 0) start = i + 1;
  }
  return [...new Set(out)];
}

// The lines of every object entry keyed by a component's name (badge: { … } or "badge": { … }), 1-based, in a
// contract or config file, so a change to its contract dates the component as a change to its CSS does.
export function entryLines(text = '', key = '') {
  if (!key) return [];
  const src = String(text), lines = src.split('\n'), out = [];
  const head = new RegExp(`^\\s*["']?${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\s*:\\s*\\{`);
  lines.forEach((l, i) => {
    if (!head.test(l)) return;
    let depth = 0;
    for (let j = i; j < lines.length; j++) {
      for (const ch of lines[j].replace(/\/\/.*$/, '')) { if (ch === '{') depth++; else if (ch === '}') depth--; }
      out.push(j + 1);
      if (depth <= 0) break;
    }
  });
  return [...new Set(out)];
}

// The code's own breakpoint modes: each @media block (not a colour or contrast preference) that sets variables on
// :root, with the base :root's values for the same variables. → [{ condition, decls, base, rules }]
export function codeSizeBlocks(css = '') {
  const text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, '');   // a comment can name @media without being one
  const decls = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const outside = text.replace(/@(media|supports|container)\b[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  const base = {};
  for (const m of outside.matchAll(/(?:^|[}\s,]):root\s*\{([^{}]*)\}/g)) Object.assign(base, decls(m[1]));
  const out = [];
  for (const m of text.matchAll(/@media\s*([^{]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    if (/prefers-color-scheme|prefers-contrast/.test(m[1])) continue;
    const rules = [...m[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ sel: r[1].trim(), body: r[2].trim() }));
    const root = rules.filter((r) => r.sel === ':root');
    if (!root.length) continue;
    const d = Object.assign({}, ...root.map((r) => decls(r.body)));
    out.push({ condition: m[1].trim().replace(/\s+/g, ' '), decls: d, base: Object.fromEntries(Object.keys(d).map((k) => [k, base[k] ?? null])), rules: rules.filter((r) => r.sel !== ':root') });
  }
  return out;
}

// Which breakpoint block draws a sizing collection's second mode: the one that sets the collection's variables, else
// the only one there is. → { block, base, mode } (the snapshot keys) or null.
export function codeSizeMode(def = {}, themeCss = '') {
  const ms = def?.modes ?? [];
  if (ms.length !== 2) return null;
  const blocks = codeSizeBlocks(themeCss);
  const names = Object.keys(def.vars ?? {}).map((t) => `--${t.replace(/\//g, '-')}`);
  const named = blocks.filter((b) => names.some((n) => n in b.decls));
  const block = named.length === 1 ? named[0] : (!named.length && blocks.length === 1 ? blocks[0] : null);
  return block ? { block, base: String(ms[0].snapshotKey), mode: String(ms[1].snapshotKey), names: Object.fromEntries(Object.keys(def.vars ?? {}).map((t) => [`--${t.replace(/\//g, '-')}`, t])) } : null;
}

// The page's own toggle for a breakpoint mode: the theme's @media values under [data-size="<mode>"], the base values
// under [data-size="<base>"], so a preview, or the page on a phone, can be shown in either. '' when the code has none.
export function codeSizeCSS(modeVariants = {}, themeCss = '') {
  for (const def of Object.values(modeVariants ?? {})) {
    const hit = codeSizeMode(def, themeCss);
    if (!hit) continue;
    const { block, base, mode } = hit;
    const lines = (map) => Object.entries(map).filter(([, v]) => v != null).map(([k, v]) => `    ${k}: ${v};`).join('\n');
    return `\n\n  /* == Size toggle - the theme's own ${block.condition} block, under [data-size] (code values, nothing copied by hand) == */\n` +
      `  [data-size="${base}"] {\n${lines(block.base)}\n  }\n  [data-size="${mode}"] {\n${lines(block.decls)}\n  }\n` +
      block.rules.map((r) => `  [data-size="${mode}"] ${r.sel} { ${r.body} }\n`).join('');
  }
  return '';
}

// The widths a component is shown at, from Figma: each mode of a collection that sets a viewport or breakpoint width
// variable (viewport/min-width: Desktop 1680px, Phone 350px), narrowest first. → [{ value, label, px }] | [] (none).
export function viewportWidths(figmaVars = {}) {
  for (const col of Object.values(figmaVars?.modeVariants ?? {})) {
    const name = Object.keys(col?.vars ?? {}).find((n) => /(^|\/)(viewport|breakpoint|screen|device)s?([/-](min-)?width)?$/i.test(n) || /(^|\/)(viewport|breakpoint|screen)[/-]?(min-)?width$/i.test(n));
    if (!name) continue;
    const vals = col.vars[name].values ?? {};
    const out = (col.modes ?? []).map((m) => ({ value: String(m.snapshotKey ?? m.name).toLowerCase(), label: m.name, px: parseFloat(vals[m.snapshotKey] ?? vals[m.name]) })).filter((w) => w.px > 0);
    if (out.length) return out.sort((a, b) => a.px - b.px);
  }
  return [];
}

export function modeAxes(cfg = {}, figmaVars = {}, themeCss = '') {
  const axes = [];
  const modes = cfg.figma?.modes?.length ? cfg.figma.modes : [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'dark-media' }];
  // Each switch is named as Figma names the collection it switches (Styling, Sizing), never by what it is about.
  const colour = { label: cfg.figma?.colorCollection || 'Mode', colour: true, values: [] };
  for (const m of modes) {
    const sel = m.cssSelector ?? 'root';
    if (sel === 'root') colour.values.push({ label: m.name, value: '' });
    else if (sel === 'dark-media' || sel === 'color-scheme') { colour.attr = 'data-color'; colour.scoped = true; colour.values.push({ label: m.name, value: 'dark' }); Object.assign(colour, { media: '(prefers-color-scheme: dark)', mediaValue: 'dark' }); }
    else if (sel.startsWith('data:')) { const [a, v = ''] = sel.slice(5).split('='); colour.attr = colour.attr ?? (a.startsWith('data-') ? a : `data-${a}`); colour.values.push({ label: m.name, value: v }); }
    else if (sel.startsWith('class:')) { colour.classes = true; colour.values.push({ label: m.name, value: sel.slice(6) }); }
    // other media modes (breakpoints, contrast) are not a switch on one page
  }
  // In Figma's own order of the collection's modes when the snapshot records it (Dark before Light, as the file has it).
  const figmaOrder = figmaVars._modeOrder?.color;
  if (Array.isArray(figmaOrder)) {
    const keyOf = (label) => modes.find((m) => m.name === label)?.snapshotKey ?? String(label).toLowerCase();
    const at = (v) => { const i = figmaOrder.indexOf(keyOf(v.label)); return i < 0 ? 99 : i; };
    colour.values.sort((a, b) => at(a) - at(b));
  }
  // The derived [data-color] blocks name the light mode too, so a scoped preview can go back to light inside a dark page.
  if (colour.attr === 'data-color') colour.values = colour.values.map((v) => (v.value === '' ? { ...v, value: 'light' } : v));
  // A colour mode the product sets with an attribute of its own nests too (attrModeCSS): its root mode is named, so a
  // preview can go back to it inside a page in another mode.
  const am = colourAttrMode(cfg);
  if (am && colour.attr === am.attr && new RegExp(`:root\\[${am.attr}=`).test(String(themeCss))) {
    colour.scoped = true;
    colour.values = colour.values.map((v) => (v.value === '' ? { ...v, value: am.base } : v));
  }
  // The mode the page rests on when the device's media query does not match: the root one, wherever Figma lists it.
  if (colour.media) colour.restValue = colour.values.find((v) => v.value !== colour.mediaValue)?.value ?? '';
  if (colour.values.length > 1) axes.push(colour);
  for (const [collection, def] of Object.entries(figmaVars.modeVariants ?? {})) {
    const ms = def?.modes ?? [];
    if (ms.length < 2 || !Object.values(def.vars ?? {}).some((v) => v?.kind === 'scalar')) continue;
    // A mode the code has no CSS for (no @media, [data-…] or class block sets these variables) is offered but not
    // drawn: the page would show Figma's values, not the code's.
    const vars = Object.keys(def.vars ?? {}).map((t) => `--${t.replace(/\//g, '-')}`);
    const inCode = (m) => { const k = String(m.snapshotKey); return new RegExp(`\\[data-[\\w-]+=["']?${k}["']?\\]|\\.${k}\\b`).test(themeCss) || [...String(themeCss).matchAll(/@media\s*([^{]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g)].some((b) => !/prefers-/.test(b[1]) && vars.some((v) => b[2].includes(`${v}:`))); };
    // When the theme draws the second mode in a breakpoint block, the page toggles it with [data-size] (codeSizeCSS):
    // the base is then a value of its own, so a page seen on a phone can still be switched back, and the switch says
    // what the mode changes, from the code's own values.
    const code = codeSizeMode(def, themeCss);
    const axis = { label: collection || cfg.figma?.sizingCollection || 'Mode', attr: 'data-size', scoped: true, values: ms.map((m, i) => ({ label: m.name ?? m.snapshotKey, value: i === 0 ? (code ? String(m.snapshotKey) : '') : m.snapshotKey, ...(i > 0 && !inCode(m) ? { notInCode: true } : {}) })) };
    if (code) Object.assign(axis, { media: code.block.condition, mediaValue: code.mode });   // the device or window the code draws it on
    if (code) axis.restValue = axis.values.find((v) => v.value !== code.mode && !v.notInCode)?.value ?? axis.values[0].value;
    if (code) axis.changes = { [code.mode]: Object.entries(code.block.decls).filter(([k, v]) => code.block.base[k] != null && code.block.base[k] !== v).map(([k, v]) => ({ name: code.names[k] ?? k, from: code.block.base[k], to: v })) };
    axes.push(axis);
    break;
  }
  return axes;
}

// What an option's selector adds to the component's own: classes, attributes, or a live state the page cannot hold
// (:hover, :focus). '.chip.chip--l' over '.chip' adds chip--l; '.button:disabled' sets disabled.
export function optionEffect(baseSelector, optionSelector) {
  if (!optionSelector) return null;
  // A class inside :not() is one the option must not have, never one it adds.
  const last = (String(optionSelector).trim().split(/\s+|>|\+|~/).filter(Boolean).pop() ?? '').replace(/:not\([^()]*\)/g, '');
  const baseClasses = new Set((String(baseSelector ?? '').match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1)));
  const add = (last.match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1)).filter((c) => !baseClasses.has(c));
  const attrs = {};
  for (const m of last.matchAll(/\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) attrs[m[1]] = m[2] ?? '';
  for (const m of last.matchAll(/:(disabled|checked|indeterminate|required|invalid)\b/g)) attrs[m[1] === 'invalid' ? 'aria-invalid' : m[1]] = m[1] === 'invalid' ? 'true' : '';
  const liveState = /:(hover|focus-visible|focus-within|focus|active)\b/.exec(last)?.[1] ?? null;
  const live = !!liveState;
  // A state set on an earlier part (.checkbox-input:checked + .checkbox-box): the option is that part's state, so
  // the page sets it there (the input ticked), and the last part's class is the part itself, never added to the root.
  const compounds = String(optionSelector).trim().split(/\s*[\s>+~]\s*/).filter(Boolean);
  const stateAt = compounds.findIndex((c) => /:(disabled|checked|indeterminate|required|invalid)\b|\[[\w-]+/.test(c.replace(/:not\([^()]*\)/g, '')));
  if (stateAt >= 0 && stateAt < compounds.length - 1) {
    const at = compounds[stateAt].replace(/:not\([^()]*\)/g, '');
    const target = (at.match(/^[a-z][\w-]*/i)?.[0] ?? '') + (at.match(/\.[\w-]+/g) ?? []).join('');
    const partAttrs = {};
    for (const m of at.matchAll(/\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) partAttrs[m[1]] = m[2] ?? '';
    for (const m of at.matchAll(/:(disabled|checked|indeterminate|required|invalid)\b/g)) partAttrs[m[1] === 'invalid' ? 'aria-invalid' : m[1]] = m[1] === 'invalid' ? 'true' : '';
    if (target) return { add: [], attrs: partAttrs, target, ...(live ? { live: true, state: liveState } : {}) };
  }
  if (!add.length && !Object.keys(attrs).length) return live ? { live: true, state: liveState } : {};
  // A state on one of the component's parts alone (.radioButton-input:checked): set on that part, the part's class
  // never added to the root.
  const part = Object.keys(attrs).length && add.length === 1 && [...baseClasses].some((b) => add[0].startsWith(`${b}-`)) ? add[0] : null;
  if (part) return { add: [], attrs, target: `.${part}`, ...(live ? { live: true, state: liveState } : {}) };
  return { add, attrs, ...(live ? { live: true, state: liveState } : {}) };
}

// The part a boolean shows or a text prop writes: the contract's child of that name ("Show Icon" → its Icon child),
// else the part the word names in common markup (an icon is an svg or an *icon* class, a label its text).
function partFor(propName, list = [], fallback = null) {
  const word = String(propName).replace(/^(show|has|with)[\s_-]*/i, '').replace(/[\s_-]*(left|right|start|end)$/i, '').trim().toLowerCase();
  const named = (list ?? []).find((p) => String(p.name).toLowerCase() === word) ?? (list ?? []).find((p) => String(p.name).toLowerCase().includes(word));
  if (named) return String(named.selector).trim().split(/\s+/).pop();
  const kind = /icon|glyph|symbol/.test(word) ? 'icon' : /label|text|title|value/.test(word) ? 'label' : fallback;
  // The prop's own word first (a title is a title class or a heading before it is any label), in the order to search.
  const own = /^[a-z]+$/.test(word) && !/^(label|text|icon)$/.test(word) ? `[class*="${word}"], ` : '';
  const heading = /title|heading/.test(word) ? 'h1, h2, h3, h4, ' : '';
  return kind === 'icon' ? 'svg, [class*="icon"]' : kind === 'label' ? `${own}${heading}[class*="label"], [class*="text"], span` : null;
}

// The class a variant option would carry in the code, only when the project's CSS has that selector.
function variantClass(cls, option, cssText) {
  if (!cls) return null;
  const c = `${cls}--${slug(option)}`;
  return new RegExp(`\\.${c}(?![\\w-])`).test(cssText) ? c : null;
}

// ── An HTML and CSS system: no code props to compare, so a Figma prop counts when the code realizes it ─────────────
// The contract's propertyMap (Figma prop → option → selector, or one selector for a boolean or a text), ds-config.json
// htmlRealizations ({ component: { prop: selector } }), else a modifier class the CSS has (.chip--l) and, for a
// disabled switch, a :disabled rule. A prop whose name the contract spells another way is found by its options when
// they are the same set. → { controls, unrealized: [prop names] }. Instance swaps are not a control.
const lc = (s) => String(s).toLowerCase().replace(/[\s_-]+/g, ' ').trim();
function mapFor(map = {}, prop, options = null) {
  const key = Object.keys(map ?? {}).find((k) => lc(k) === lc(prop));
  if (key) return map[key];
  if (options?.length) {
    const want = options.map(lc).sort().join('|');
    const same = Object.entries(map ?? {}).find(([, v]) => v && typeof v === 'object' && Object.keys(v).map(lc).sort().join('|') === want);
    if (same) return same[1];
  }
  return undefined;
}
const optionKey = (obj, option) => Object.keys(obj ?? {}).find((k) => lc(k) === lc(option));
// One selector for a boolean: ".badge.no-label .badge-label" hides the label with no-label; ".button svg" is the part.
function booleanSelector(base, sel, cssText) {
  const compounds = String(sel).trim().split(/\s+/).filter(Boolean);
  if (!compounds.length || /:has\(|@/.test(sel)) return null;
  const baseClasses = new Set((base.match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1)));
  const first = (compounds[0].match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1));
  const modifier = first.filter((c) => !baseClasses.has(c));
  const inCss = (c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(cssText);
  // One compound: the modifier is the prop's state. A negative one (no-divider-top, often on a layer such as ::after)
  // is the state with the part hidden, so it is the off state; any other is the on state.
  if (compounds.length === 1) return modifier.length && modifier.every(inCss) ? (/^(no|hide|without)[-_]/.test(modifier[0]) ? { off: { add: modifier, attrs: {} } } : { on: { add: modifier, attrs: {} } }) : null;
  const part = compounds[compounds.length - 1];
  // The part too, so a part no instance holds can still be drawn when the prop turns it on.
  if (modifier.length && modifier.every(inCss) && /^(no|hide|without)[-_]/.test(modifier[0])) return { off: { add: modifier, attrs: {} }, part };
  return { part };
}
// A selector that concerns the component: one of its compound classes is the component's own or one of its parts
// (.radioButton, .radioButton-input), or it names no class at all (a state such as :hover). → boolean
export function ownSelector(cls, sel) {
  if (!cls || typeof sel !== 'string') return true;
  const classes = (sel.match(/\.[\w-]+/g) ?? []).map((k) => k.slice(1));
  return !classes.length || classes.some((k) => k === cls || k.startsWith(`${cls}-`));
}
// A component whose selector names it inside another (.segmented-control button): the part its view draws, one of
// them, inside the parent ('button'). null when the selector is one part, when its first part is the component itself
// (the segmented control stays whole), or when it is not a selector a browser parses: a convention made from a name
// with a note in it (.🟡 .cardTile (deprecated, to be removed in 2030)) names nothing, and its last word is no part.
const COMPOUND = /^(?:[a-zA-Z][\w-]*|\*)?(?:[.#]-?[_a-zA-Z][\w-]*|\[[^\]]+\]|::?[a-zA-Z][\w-]*(?:\([^()]*\))?)*$/;
export function innerPart(name, sel, source = null) {
  const parts = String(sel ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2 || source === 'convention') return null;
  if (!parts.every((p) => /^[>+~]$/.test(p) || COMPOUND.test(p))) return null;
  const camel = (k) => k.replace(/^\./, '').replace(/[-_]+(\w)/g, (m, ch) => ch.toUpperCase()).toLowerCase();
  if (camel(parts[0]) === String(name).toLowerCase()) return null;
  const last = parts.at(-1);
  return /^[>+~]$/.test(last) ? null : last;
}
// A state a screen reader hears on a part while the look is drawn on the component (a field's wrapper takes a class,
// the field itself is disabled): the contract's heardOn says it per option ({ Disabled: { True: '.field:disabled' } }).
// '.field:disabled' → { target: '.field', attrs: { disabled: '' } }; null when it sets nothing.
export function heardEffect(sel) {
  if (typeof sel !== 'string' || !sel.trim()) return null;
  const attrs = {};
  for (const m of sel.matchAll(/\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) attrs[m[1]] = m[2] ?? '';
  for (const m of sel.matchAll(/:(disabled|checked|indeterminate|required|invalid)\b/g)) attrs[m[1] === 'invalid' ? 'aria-invalid' : m[1]] = m[1] === 'invalid' ? 'true' : '';
  const target = sel.replace(/\[[^\]]*\]|:(disabled|checked|indeterminate|required|invalid)\b/g, '').trim();
  return target && Object.keys(attrs).length ? { target, attrs } : null;
}
// Every option heardOn names gets its part's state too (effect.also), so the control center sets it with the look and the
// state check counts it.
export function addHeard(controls, heardOn) {
  if (!heardOn) return controls;
  const add = (effect, sel) => { const h = heardEffect(sel); if (effect && h) (effect.also ??= []).push(h); };
  for (const k of controls) {
    const byOption = heardOn[k.label];
    if (!byOption) continue;
    if (k.type === 'BOOLEAN') add(k.on, byOption.True ?? byOption.true);
    for (const o of k.options ?? []) add(o, byOption[o.label]);
  }
  return controls;
}
export function realizedControls({ name, defs = {}, cls = null, propertyMap = {}, realizations = {}, cssText = '', parts = [] }) {
  const base = cls ? `.${cls}` : '';
  const controls = [], unrealized = [];
  for (const [label, d] of Object.entries(defs)) {
    if (!d || d.type === 'INSTANCE_SWAP') continue;
    const opts = d.variantOptions ?? [];
    const yesNo = d.type === 'VARIANT' && opts.length === 2 && opts.every((o) => /^(true|false)$/i.test(o));
    const pm = mapFor(propertyMap, label, d.type === 'VARIANT' && !yesNo ? opts : null);
    const hr = mapFor(realizations, label);
    const control = { label, prop: label, type: d.type, default: d.defaultValue ?? null };
    if (d.type === 'BOOLEAN' || yesNo) {
      control.type = 'BOOLEAN';
      control.default = String(d.defaultValue).toLowerCase() === 'true';
      let found = null;
      if (pm && typeof pm === 'object') {
        const on = optionEffect(base, pm[optionKey(pm, 'true')]), off = optionEffect(base, pm[optionKey(pm, 'false')]);
        found = {};
        if (on && (on.add?.length || Object.keys(on.attrs ?? {}).length)) found.on = on;
        if (off && (off.add?.length || Object.keys(off.attrs ?? {}).length)) found.off = off;
        if (!found.on && !found.off) found = null;
      } else if (typeof pm === 'string') found = booleanSelector(base, pm, cssText);
      // A realization names a part (".listItem-icon"), never a class to put on the component itself; only a no- or
      // hide- modifier that hides the part (".x.no-icon svg") is a class.
      if (!found && typeof hr === 'string') { const b = booleanSelector(base, hr, cssText); found = b?.off ? b : { part: String(hr).trim().split(/\s+/).pop() }; }
      if (!found && /^(is)?disabled$/i.test(label) && cls && new RegExp(`\\.${cls}[^{,]*:disabled`).test(cssText)) found = { on: { add: [], attrs: { disabled: '' } } };
      if (!found) { const c = variantClass(cls, label, cssText); if (c) found = { on: { add: [c], attrs: {} } }; }
      if (!found) { unrealized.push(label); continue; }
      Object.assign(control, found);
    } else if (d.type === 'VARIANT') {
      const options = opts.map((o) => {
        const k = pm && typeof pm === 'object' ? optionKey(pm, o) : undefined;
        // A selector of another element (a product's own markup the contract also maps) is not this component's.
        if (k !== undefined && ownSelector(cls, pm[k])) return { label: o, ...(optionEffect(base, pm[k]) ?? {}), mapped: true };
        const c = variantClass(cls, o, cssText);
        if (c) return { label: o, add: [c], attrs: {}, mapped: true };
        // A chosen state (Selected, Checked, On) is the component's own :checked rule when its CSS has one.
        const ch = /^(selected|checked|on)$/i.test(o) && cls ? new RegExp(`\\.(${cls.replace(/[-]/g, '\\-')}(?:-[\\w-]+)?):checked`).exec(cssText) : null;
        if (ch) return { label: o, ...(optionEffect(base, `.${ch[1]}:checked`) ?? {}), mapped: true };
        return { label: o };
      });
      // Realized when at least one option other than the default is; an option the code does not build is offered but
      // marked so (unbuilt), never drawn with another's look.
      const others = options.filter((o) => lc(o.label) !== lc(d.defaultValue ?? ''));
      if (!others.some((o) => o.mapped)) { unrealized.push(label); continue; }
      control.options = options.map(({ mapped, ...o }) => (mapped || lc(o.label) === lc(d.defaultValue ?? '') ? o : { ...o, unbuilt: true }));
    } else if (d.type === 'TEXT') {
      const sel = typeof hr === 'string' ? hr : (typeof pm === 'string' ? pm : null);
      const part = sel ? String(sel).trim().split(/\s+/).pop() : partFor(label.replace(/\s*content$/i, ''), parts, null);
      if (!part) { unrealized.push(label); continue; }
      control.part = part;
    } else continue;
    controls.push(control);
  }
  return { controls, unrealized };
}

// propsSnap: figma-component-props.snapshot.json · rows: component-prop-result.json rows · agreedRecord: the agreed
// record ({ facts }) · classFor(name) → the component's class · cssText: the project's CSS · probes: { name: markup }
// · probeList: every probe the contract has (one that holds the component's class is a candidate too) · unbuilt: names
// Figma has and the code does not yet.
// check: parity-check.mjs --json result · figmaVars: the vars snapshot · pages: the project's own HTML (text) ·
// usage: { name: [app labels] } · notes: { name: the code's own note } · icons: the icon ids · title: the system's name.
// propertyMaps: { name: the contract's propertyMap (Figma prop → option → selector) } · heardOn: { name: { prop: { option: selector } } }
// (the part a state is heard on) · parts: { name: [{ name, selector }] }
// from the contract's children. · jsx: { name: the markup a React component's own JSX returns (jsx-markup.mjs) }, used
// when neither the contract nor a page has it. · renders: { name: [{ props, markup }] }, a Vue component in each of its
// variants as its own build renders them (vue-harness.mjs), kept when its markup is that build's.
export function agreedView({ propsSnap = {}, rows = [], agreedRecord = {}, classFor = () => null, cssText = '', probes = {}, probeList = [], unbuilt = [], cfg = {},
  check = null, figmaVars = {}, pages = [], usage = {}, notes = {}, icons = [], title = '', propertyMaps = {}, heardOn = {}, parts = {}, jsx = {}, renders = {}, alsoNames = [], themeCss = '', cats = null, codeOnly = [], fileState = null } = {}) {
  const byComponent = new Map();
  for (const r of rows) { if (!byComponent.has(r.component)) byComponent.set(r.component, []); byComponent.get(r.component).push(r); }
  const components = [], waiting = [];
  let undecided = 0, unrealized = 0;
  // alsoNames: components the catalog has that Figma lists no props for (a prototype draws them as they are, when the
  // code has their markup); they never count as waiting or undecided.
  const extra = alsoNames.filter((n) => !(n in propsSnap)).map((n) => [n, { properties: {}, noProps: true }]);
  for (const [name, entry] of [...Object.entries(propsSnap), ...extra]) {
    if (name.startsWith('_') || !entry || typeof entry !== 'object') continue;
    if (entry.noProps && unbuilt.includes(name)) continue;
    const mine = byComponent.get(name) ?? [];
    if (unbuilt.includes(name) || mine.some((r) => /^\(no code file/.test(String(r.codeValue)))) { waiting.push(`${name} (not built yet)`); continue; }
    const cls = String(classFor(name) ?? '').replace(/^\./, '') || null;   // the class itself, without its dot
    const defs = Object.fromEntries(Object.entries(entry.properties ?? {}).map(([k, d]) => [cleanName(k), d]));
    const controls = [], propsNotBuilt = [];
    // An HTML and CSS system has no code props for Gate [15] to pair: what the code realizes is what agrees.
    if (!mine.length && (cfg.frameworkComponents === false || !rows.length)) {
      const r = realizedControls({ name, defs, cls, propertyMap: propertyMaps[name] ?? {}, realizations: cfg.htmlRealizations?.[name] ?? {}, cssText, parts: parts[name] ?? [] });
      controls.push(...r.controls);
      unrealized += r.unrealized.length;
      // Figma's props the code does not build: shown in the panel as such, never drawn with Figma's look.
      propsNotBuilt.push(...r.unrealized.map((label) => ({ label, type: defs[label]?.type ?? 'BOOLEAN' })));
    }
    for (const r of mine) {
      if (r.status !== 'match') { undecided++; continue; }   // missing, renamed, another value, or a prop only the code has
      const d = defs[r.figmaProp];
      // A component swap is which instance sits in a part: no switch says that (its show* switch shows or hides the part).
      if (!d || d.type === 'INSTANCE_SWAP') continue;
      const prop = /^\(|^not in code$/.test(String(r.codeProp)) || !r.codeProp ? r.figmaProp : r.codeProp;
      const control = { label: r.figmaProp, prop, type: d.type, default: d.defaultValue ?? null };
      const pm = propertyMaps[name]?.[r.figmaProp] ?? propertyMaps[name]?.[cleanName(r.figmaProp)] ?? null;
      const base = cls ? `.${cls}` : '';
      // An option's effect: the contract's selector for it, else the modifier class the CSS has.
      const effect = (option) => (pm && pm[option] != null ? optionEffect(base, pm[option]) : (() => { const c = variantClass(cls, option, cssText); return c ? { add: [c], attrs: {} } : {}; })());
      // A True/False variant is a switch, as a boolean prop is.
      const opts = d.variantOptions ?? [];
      const yesNo = d.type === 'VARIANT' && opts.length === 2 && opts.every((o) => /^(true|false)$/i.test(o));
      if (d.type === 'BOOLEAN' || yesNo) {
        control.type = 'BOOLEAN';
        // A state Figma's default variant has on (Disabled) starts off, as the component is first met.
        control.default = STATE_DEFAULT_OFF.test(cleanName(r.figmaProp).replace(/\s+/g, '')) ? false : String(d.defaultValue).toLowerCase() === 'true';
        const onKey = opts.find((o) => /^true$/i.test(o)) ?? 'True';
        const on = pm ? optionEffect(base, pm[onKey] ?? pm.true ?? pm.True) : null;
        if (on && (on.add?.length || Object.keys(on.attrs ?? {}).length)) control.on = on;
        else if (/^(is)?disabled$/i.test(r.figmaProp)) control.on = { add: [], attrs: { disabled: '' } };
        else { const c = variantClass(cls, r.figmaProp, cssText); if (c) control.on = { add: [c], attrs: {} }; else control.part = partFor(r.figmaProp, parts[name]); }
      } else if (d.type === 'VARIANT') control.options = opts.map((o) => ({ label: o, ...effect(o) }));
      else if (d.type === 'TEXT') control.part = partFor(r.figmaProp, parts[name], 'label');
      controls.push(control);
    }
    // Figma's order, as its panel lists the props: the variants first, then the rest in the order Figma keeps them.
    const figmaOrder = [...Object.keys(defs).filter((k) => defs[k].type === 'VARIANT'), ...Object.keys(defs).filter((k) => defs[k].type !== 'VARIANT')];
    const at = (label) => { const i = figmaOrder.indexOf(label); return i < 0 ? figmaOrder.length : i; };
    controls.forEach((k) => { k.at = at(k.label); });
    propsNotBuilt.forEach((k) => { k.at = at(k.label); });
    controls.sort((a, b) => a.at - b.at);
    // Its markup: the fullest of the contract's probes, its instances in the project's pages, what the pages' scripts
    // build and what its React source returns.
    const candidates = [
      ...[probes[name], ...probeList.filter((p) => p !== probes[name])].flatMap((p) => (p === probes[name] && p ? [p] : instanceMarkups(p, cls, 1))).map((markup) => ({ markup, from: 'contract' })),
      ...pages.flatMap((h) => instanceMarkups(h, cls)).map((markup) => ({ markup, from: 'page' })),
      ...pages.flatMap((h) => scriptMarkups(h, cls)).map((markup) => ({ markup, from: 'script' })),
      ...(jsx[name] ? [{ markup: jsx[name], from: 'jsx' }] : []),
    ];
    // An instance hidden at rest (a hidden class or attribute, or an extra class whose own rule sets display: none, such
    // as a reset button that shows only once zoomed) would draw nothing: the next one is used when there is one.
    const shown = candidates.filter((c) => !hiddenAtRest(c.markup, cls, cssText));
    // Of those, the ones holding every part a prop shows, hides or writes (an icon, a label): an instance without the
    // icon cannot show it when show-icon is on, and a bare text label cannot be hidden.
    const named = controls.filter((k) => k.part && (k.type === 'BOOLEAN' || k.type === 'TEXT'));
    const held = (m) => named.filter((k) => holdsPart(m, k.part)).length;
    const pool = shown.length ? shown : candidates;
    const most = Math.max(0, ...pool.map((c) => held(c.markup)));
    const chosen = fullestMarkup(pool.filter((c) => held(c.markup) === most));
    const markup = chosen?.markup ?? null;
    // Every other markup the code shows for it, fullest first: a drawing picks the one that fits each instance's words.
    const markups = [...new Set(candidates.map((c) => c.markup).filter((m) => m && elementsIn(m) <= 30))].sort((a, b) => elementsIn(b) - elementsIn(a)).slice(0, 6);
    // A component with no props and no markup to draw is never left off without a word: still the system's when the
    // code has its file (drawn as a stand-in), one the code does not have yet when it has none, and the Status page's
    // to confirm when a file is only suggested (its pairing task).
    if (entry.noProps && !markup) {
      const st = fileState?.(name);
      if (st === 'none' || st === 'missing') waiting.push(`${name} (not built yet)`);
      if (st !== 'paired' && st !== 'pinned') continue;
    }
    // Its role as a Figma note states it: only a note that is a requirement (annotation-categories.mjs), never one
    // in a design-intent category.
    addHeard(controls, heardOn[name]);
    components.push({ name, cls, role: roleWord(requirementEntry(entry, cats, cfg).annotations), description: entry.description ?? '', note: notes[name.toLowerCase()] ?? notes[name] ?? '',
      markup, markups: markups.length > 1 ? markups : undefined, markupFrom: chosen?.from ?? 'role', ...(renders[name] && chosen?.from === 'jsx' && chosen.markup === jsx[name] ? { renders: renders[name] } : {}),
      usage: usage[name] ?? [], tokens: componentTokens(cssText, cls), controls, ...(propsNotBuilt.length ? { unbuilt: propsNotBuilt } : {}) });
  }
  // The components the code has that Figma does not list. Once Figma's components are captured, the page is the
  // Each one has its page, marked Only in the code, with its file and the props its code declares; with Figma's data it
  // is also a task (add it to Figma, or remove it from the code). Drawn from an instance in the project's pages, else
  // its own source (a Vue template, a React return), else a stand-in.
  // ds-config.json → controlCenter.showCodeOnly: false leaves them off the pages once Figma's data is captured: a task each.
  const figmaHas = Object.keys(propsSnap).some((n) => !n.startsWith('_'));
  const showCodeOnly = !figmaHas || controlCenterOf(cfg)?.showCodeOnly !== false;
  const notInFigma = [];
  for (const k of codeOnly) {
    if (components.some((c) => c.name === k.name) || notInFigma.some((n) => n.name === k.name)) continue;
    if (!showCodeOnly) { notInFigma.push({ name: k.name, file: k.file }); continue; }
    const cls = k.cls ? String(k.cls).replace(/^\./, '') : null;
    const candidates = [...(cls ? pages.flatMap((h) => instanceMarkups(h, cls)).map((markup) => ({ markup, from: 'page' })) : []), ...(k.markup ? [{ markup: k.markup, from: k.from ?? 'source' }] : [])];
    const shown = candidates.filter((c) => !hiddenAtRest(c.markup, cls, cssText));
    const chosen = candidates.length ? fullestMarkup(shown.length ? shown : candidates) : null;
    components.push({ name: k.name, cls, role: null, description: '', note: notes[k.name.toLowerCase()] ?? notes[k.name] ?? '', markup: chosen?.markup ?? null, markupFrom: chosen?.from ?? 'role',
      usage: usage[k.name] ?? [], tokens: cls ? componentTokens(cssText, cls) : [], controls: [], codeOnly: { file: k.file, props: k.props ?? [], figma: figmaHas } });
  }
  // A recorded value that moved on one side since it was agreed is not agreed any more.
  for (const f of Object.values(agreedRecord.facts ?? {})) if (f && f.figma !== undefined && f.code !== undefined && String(f.figma) !== String(f.code)) undecided++;
  const tokens = check ? agreedTokens(check, figmaVars) : null;
  undecided += tokens?.differences ?? 0;
  const said = [];
  if (undecided) said.push(`${undecided} value${undecided === 1 ? '' : 's'} where Figma and the code differ`);
  if (unrealized) said.push(`${unrealized} Figma propert${unrealized === 1 ? 'y' : 'ies'} the code does not build yet`);
  if (waiting.length) said.push(`${waiting.length} component${waiting.length === 1 ? '' : 's'} the code does not have yet (${waiting.map((w) => w.replace(/ \(not built yet\)$/, '')).join(', ')})`);
  if (notInFigma.length) said.push(`${notInFigma.length} component${notInFigma.length === 1 ? '' : 's'} the code has and Figma does not`);
  const line = said.length ? `Left off this page until Figma and the code agree: ${said.join(', ').replace(/, ([^,]*)$/, ' and $1')}. Each one is on the Status page, with who does it and what to do.` : 'Figma and the code agree on everything this page shows.';
  const onlyCode = components.filter((c) => c.codeOnly).length;
  // Before Figma's data is captured, every component is the code's alone: said so, never "Figma and the code agree".
  const shownLine = !figmaHas && onlyCode ? `No Figma data yet: these are the ${onlyCode} component${onlyCode === 1 ? '' : 's'} the code has, compared with nothing in Figma. Capture Figma's data (rms-design-system-engine --recipe refresh-figma) to compare them.`
    : onlyCode ? `${line} ${onlyCode} component${onlyCode === 1 ? ' the code has is' : 's the code has are'} not in Figma: shown, marked as compared with nothing.` : line;
  return { title, components, tokens, icons, notAgreed: { differences: undecided, unrealized, waiting, line: shownLine }, codeOnly: onlyCode,
    ...(notInFigma.length ? { notInFigma: notInFigma.sort((a, b) => a.name.localeCompare(b.name)) } : {}), figmaComponents: figmaHas, modes: modeAxes(cfg, figmaVars, themeCss), widths: viewportWidths(figmaVars) };
}

// The primitive colours (Figma's primitives/… ramp) the theme declares with Figma's value in every mode, for the ramp
// the style guide shows first. A primitive is named by the convention (primitives/Neutral 100 → --neutral-100) and
// read from the theme's own blocks: :root for the root mode, the dark media block, or a [data-…] / class block.
// → { group: 'primitives', items: [{ figma, var, values }] } | null
export function primitiveColours(figmaVars = {}, themeCss = '', cfg = {}) {
  const prim = figmaVars.primitives ?? {};
  const prefix = cfg.figma?.primitivePrefix ?? 'primitives/';
  const modes = cfg.figma?.modes?.length ? cfg.figma.modes : [{ snapshotKey: 'light', cssSelector: 'root' }, { snapshotKey: 'dark', cssSelector: 'dark-media' }];
  const css = String(themeCss).replace(/\/\*[\s\S]*?\*\//g, '');
  const decls = (body) => Object.fromEntries([...String(body).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().toLowerCase()]));
  const block = (re) => { let out = {}; for (const m of css.matchAll(re)) out = { ...out, ...decls(m[1]) }; return out; };
  // The theme's top-level :root blocks, and the :root blocks inside its dark media blocks.
  const media = [], top = [];
  for (let i = 0, depth = 0, start = 0, head = ''; i < css.length; i++) {
    if (css[i] === '{') { if (depth === 0) { head = css.slice(start, i).trim(); start = i + 1; } depth++; }
    else if (css[i] === '}') { depth--; if (depth === 0) { (/^@media/.test(head) ? media : top).push([head, css.slice(start, i)]); start = i + 1; } }
  }
  const root = Object.assign({}, ...top.filter(([h]) => /(^|,)\s*:root\s*$/.test(h)).map(([, b]) => decls(b)));
  const dark = Object.assign({}, ...media.filter(([h]) => /prefers-color-scheme:\s*dark/.test(h)).map(([, b]) => decls((b.match(/:root\s*\{([^{}]*)\}/) ?? [])[1] ?? '')));
  const of = (m) => {
    const sel = m.cssSelector ?? 'root';
    if (sel === 'root') return root;
    if (sel === 'dark-media') return { ...root, ...dark };
    const [a, v = ''] = sel.replace(/^(data|class):/, '').split('=');
    const re = sel.startsWith('class:') ? new RegExp(`\\.${a}\\s*\\{([^{}]*)\\}`, 'g') : new RegExp(`\\[(?:data-)?${a.replace(/^data-/, '')}=["']?${v}["']?\\]\\s*\\{([^{}]*)\\}`, 'g');
    return { ...root, ...block(re) };
  };
  const names = [...new Set(Object.values(prim).flatMap((m) => Object.keys(m ?? {})))];
  const items = [];
  // Figma's capture holds no primitives (only the semantic layer): the ramp as the code declares it in each mode, its
  // variables named with the prefix (--primitives-neutral000), so the foundation still shows the layer the rest points at.
  if (!names.length) {
    const pre = '--' + prefix.replace(/\/+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-';
    const vars = Object.keys(root).filter((k) => k.toLowerCase().startsWith(pre) && /^(#|rgb|hsl|oklch|color\()/i.test(root[k]));
    for (const v of vars) {
      const values = {};
      for (const m of modes) { const have = of(m)[v]; if (have) values[m.snapshotKey ?? 'light'] = have; }
      items.push({ figma: prefix + v.slice(pre.length), var: v, values, primitive: true, fromCode: true });
    }
    items.sort((x, y) => x.figma.localeCompare(y.figma, undefined, { numeric: true }));
    return items.length ? { group: 'primitives', items } : null;
  }
  for (const name of names) {
    const v = `--${name.slice(name.startsWith(prefix) ? prefix.length : 0).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
    const values = {};
    let ok = true;
    for (const m of modes) {
      const want = prim[m.snapshotKey]?.[name];
      if (want == null) continue;
      const have = of(m)[v];
      if (!have || have !== String(want).toLowerCase()) { ok = false; break; }
      values[m.snapshotKey] = want;
    }
    if (ok && Object.keys(values).length) items.push({ figma: name.slice(name.startsWith(prefix) ? prefix.length : 0), var: v, values, primitive: true });
  }
  return items.length ? { group: 'primitives', items } : null;
}

// ── Tokens: only the ones the token check found equal to Figma (parity-check.mjs --json → passVars) ─────────────
// A colour counts when it matches in every mode Figma has it in. Sizing is split into spacing, radii and the rest by
// its Figma name. Returns { colors: [{ group, items }], spacing, radii, sizing, typography, differences }.
export function agreedTokens(check = {}, figmaVars = {}) {
  const pass = check.passVars ?? [];
  const colours = new Map();
  for (const p of pass.filter((x) => x.dimension === 'color')) {
    if (!colours.has(p.token)) colours.set(p.token, { var: p.cssVar, values: {} });
    colours.get(p.token).values[p.mode] = p.value;
  }
  const modesOf = (token) => Object.keys(figmaVars.color ?? {}).filter((m) => figmaVars.color[m]?.[token] != null);
  // What the token is for, as Figma describes it: the token panel shows it.
  const describe = (token) => { const m = figmaVars.tokenMeta ?? {}; const d = String(m[token]?.description ?? m[token.replace(/\/colou?r$/, '')]?.description ?? '').trim(); return d ? { description: d } : {}; };
  const groups = new Map();
  for (const [token, c] of colours) {
    const modes = modesOf(token);
    if (modes.length && modes.some((m) => !(m in c.values))) continue;   // equal in one mode, not in another: not agreed
    const name = token.replace(/\/colou?r$/, '');
    const group = name.includes('/') ? name.split('/')[0] : 'color';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ figma: name, var: c.var, values: c.values, ...describe(token) });
  }
  // A size whose value changes with a mode (a breakpoint): every mode's Figma value, the base first.
  const byMode = (token) => {
    for (const def of Object.values(figmaVars.modeVariants ?? {})) {
      const v = def?.vars?.[token];
      if (v?.values) return (def.modes ?? []).map((m) => ({ mode: m.name ?? m.snapshotKey, value: v.values[m.snapshotKey] })).filter((x) => x.value != null);
    }
    return null;
  };
  // A size is a length (16px, 1.5rem, 0): a value the sizes' collection holds that is not one (a colour, a family, a
  // weight, a count) is never shown as a space, a radius or a size.
  const isLength = (v) => /^-?(\d+\.?\d*|\.\d+)(px|rem|em)$|^0$/.test(String(v ?? '').trim());
  const sizes = pass.filter((x) => x.dimension === 'sizing' && isLength(x.value)).map((p) => ({ figma: p.token, var: p.cssVar, value: p.value, ...(byMode(p.token) ? { modes: byMode(p.token) } : {}), ...describe(p.token) }));
  const isRadius = (t) => /radi(i|us)|corner/i.test(t.figma), isSpace = (t) => /\b(gap|padding|margin|space|spacing|inset)\b/i.test(t.figma.replace(/\//g, ' '));
  // Text styles. A style is shown only when every field Figma gives it was compared and agrees, in every mode when a
  // field changes with a mode: a field the check did not compare, or one that differs, keeps the whole style off the
  // page (never a value drawn from the browser's default). Its family is one token of its own (typeFamily), so a family
  // that differs does not keep every style off. A check without the snapshot's styles groups what it compared.
  const typo = figmaVars.typography ?? {};
  const fieldOf = (token) => { const cut = String(token ?? '').lastIndexOf('/'); return cut < 1 ? null : [token.slice(0, cut), token.slice(cut + 1)]; };
  const tPass = pass.filter((x) => x.dimension === 'typography' && !x.family), tFail = (check.fail ?? []).filter((x) => x.dimension === 'typography' && !x.family);
  const failed = new Set(tFail.map((f) => f.token));
  const scales = new Map();
  for (const p of tPass) {
    const sf = fieldOf(p.token);
    if (!sf || failed.has(p.token)) continue;
    const [scale, prop] = sf;
    if (!scales.has(scale)) scales.set(scale, { scale });
    const t = scales.get(scale);
    // The base value first (the root mode is the first a mode-bound field is compared in), each mode's after it.
    if (!t[prop]) t[prop] = { var: p.cssVar, value: p.value, ...(p.variable ? { figma: p.variable } : {}) };
    if (p.mode && p.mode !== '-') (t[prop].modes ??= {})[p.mode] = p.value;
  }
  // A style the snapshot has with a field not agreed: off the page, with why.
  const typeLeftOff = [];
  for (const [scale, t] of [...scales]) {
    const entry = textStyle(typo, scale);
    if (!entry) continue;
    const missing = styleFields(entry).filter((f) => !t[f]);
    if (missing.length) { scales.delete(scale); typeLeftOff.push({ style: scale, fields: missing, differs: missing.filter((f) => failed.has(`${scale}/${f}`)) }); }
  }
  // The snapshot's other styles, when the check compared text styles at all (with nothing compared, as before: no list).
  const compared = tPass.length || tFail.length || (check.skip ?? []).some((sk) => sk.dimension === 'typography' && /^not compared/.test(sk.reason ?? ''));
  if (compared) for (const k of Object.keys(typo)) if (!scales.has(k) && !typeLeftOff.some((x) => x.style === k)) {
    const fields = styleFields(typo[k]);
    if (fields.length) typeLeftOff.push({ style: k, fields, differs: fields.filter((f) => failed.has(`${k}/${f}`)) });
  }
  // Each value by the name of the Figma variable its text style binds (typography/m/font-size, font-family), and the
  // styles in Figma's own order.
  const FIG_PROP = { size: 'font-size', lh: 'line-height', weight: 'font-weight', ls: 'letter-spacing' };
  const sized = new Set(Object.keys(figmaVars.sizing ?? {}));
  for (const t of scales.values()) {
    for (const [prop, v] of Object.entries(t)) {
      if (prop === 'scale' || !v || v.figma) continue;
      const name = `typography/${t.scale}/${FIG_PROP[prop] ?? prop}`;
      // A style named in full (s/regular) binds its scale's variable (typography/s/font-size): named by it when the
      // values agree.
      const cut = t.scale.lastIndexOf('/');
      const ofScale = cut > 0 ? `typography/${t.scale.slice(0, cut)}/${FIG_PROP[prop] ?? prop}` : null;
      // A value Figma keeps in the text style itself, with no variable of its own (a weight): named by that style.
      if (sized.has(name)) v.figma = name;
      else if (ofScale && sized.has(ofScale) && sameValue(figmaVars.sizing[ofScale], v.value, 'any')) v.figma = ofScale;
      else if (textStyle(figmaVars.typography, t.scale)) v.figma = `text style ${t.scale}`;
    }
    const fam = Object.keys(figmaVars.strings ?? {}).find((k) => /(^|\/)font-?family$/i.test(k));
    if (fam && !t.family) t.family = { figma: fam, value: figmaVars.strings[fam] };
  }
  const typeOrder = Object.keys(figmaVars.typography ?? {});
  const typeAt = (t) => { const i = typeOrder.indexOf(textStyleKey(figmaVars.typography, t.scale)); return i < 0 ? typeOrder.length : i; };
  // The family, once: agreed (the variable the styles bind, or the code's page font) or differing (on the Status page).
  const famPass = pass.find((x) => x.dimension === 'typography' && x.family), famFail = (check.fail ?? []).find((x) => x.dimension === 'typography' && x.family);
  const typeFamily = famFail ? { differs: true, figma: famFail.figma ?? famFail.value ?? null, code: famFail.css ?? null, var: famFail.cssVar ?? null, variable: famFail.variable ?? null, styles: famFail.styles ?? [] }
    : famPass ? { figma: famPass.variable ?? 'text styles', var: /^--/.test(famPass.cssVar ?? '') ? famPass.cssVar : null, value: famPass.value, styles: famPass.styles ?? [] } : null;
  const differences = (check.fail ?? []).length + (check.aliasFail ?? []).length;
  return {
    colors: [...groups].map(([group, items]) => ({ group, items })),
    spacing: sizes.filter((t) => isSpace(t) && !isRadius(t)),
    radii: sizes.filter(isRadius),
    sizing: sizes.filter((t) => !isSpace(t) && !isRadius(t)),
    typography: [...scales.values()].sort((a, b) => typeAt(a) - typeAt(b)),
    ...(typeFamily ? { typeFamily } : {}),
    ...(typeLeftOff.length ? { typeLeftOff: typeLeftOff.sort((a, b) => typeOrder.indexOf(a.style) - typeOrder.indexOf(b.style)) } : {}),
    differences,
  };
}

// ── The text styles on the Status page ───────────────────────────────────────────────────────────────────────────────
// What the token check found in the text styles (parity-check.mjs, its typography): each style with a field that
// differs from the code, one task a style with every field and mode that differs; the family when it differs, one task
// for every style that uses it; and the styles not compared in full (a field with no variable in Figma and no TYPO
// entry), one task for them all. → system tasks ({ who, area, type, kind, say, todo }), in Figma's order.
const FIELD_WORD = { size: 'font size', weight: 'font weight', lh: 'line height', ls: 'letter spacing', ps: 'paragraph spacing', textTransform: 'case' };
export function typographyTodos(check = {}, figmaVars = {}) {
  const out = [];
  const typo = figmaVars.typography ?? {};
  const order = Object.keys(typo);
  const fails = (check.fail ?? []).filter((f) => f.dimension === 'typography' && !f.family);
  const byStyle = new Map();
  for (const f of fails) {
    const cut = String(f.token ?? '').lastIndexOf('/');
    if (cut < 1) continue;
    const style = f.token.slice(0, cut), field = f.token.slice(cut + 1);
    (byStyle.get(style) ?? byStyle.set(style, []).get(style)).push({ ...f, field });
  }
  const at = (k) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
  for (const [style, list] of [...byStyle].sort((a, b) => at(a[0]) - at(b[0]))) {
    const parts = list.map((f) => {
      const where = f.mode && f.mode !== '-' ? ` in ${f.mode}` : '';
      return f.issue ? `${FIELD_WORD[f.field] ?? f.field}${where}: the code has no ${f.cssVar} (Figma ${f.value ?? '?'})` : `${FIELD_WORD[f.field] ?? f.field}${where}: Figma ${f.figma}, the code ${f.css} (${f.cssVar})`;
    });
    out.push({ who: 'both', area: 'System', type: 'Tokens, text styles', kind: 'Text style', say: `Text style ${style} differs from the code: ${parts.join('; ')}.`,
      todo: 'Decide which side is right: change the text style (or the variable it binds) in Figma, or the code\'s variable.' });
  }
  const fam = (check.fail ?? []).find((f) => f.dimension === 'typography' && f.family);
  if (fam) {
    const n = (fam.styles ?? []).length;
    const said = fam.issue ? `the code does not declare ${fam.cssVar}` : `the code's ${fam.cssVar} is ${fam.css}`;
    out.push({ who: 'both', area: 'System', type: 'Tokens, text styles', kind: 'Font family', say: `The text styles' family differs: Figma ${fam.figma ?? fam.value}${fam.variable ? ` (${fam.variable})` : ''}, ${n} style${n === 1 ? '' : 's'}; ${said}. The guide draws the system in the code's family meanwhile.`,
      todo: 'Decide which family is right, then change it in Figma or a developer changes the code (Claude can, when asked).' });
  }
  const skipped = new Map();
  for (const sk of check.skip ?? []) {
    if (sk.dimension !== 'typography' || sk.family || !/^not compared/.test(sk.reason ?? '')) continue;
    const cut = String(sk.token ?? '').lastIndexOf('/');
    if (cut < 1) continue;
    const style = sk.token.slice(0, cut);
    (skipped.get(style) ?? skipped.set(style, []).get(style)).push(FIELD_WORD[sk.token.slice(cut + 1)] ?? sk.token.slice(cut + 1));
  }
  if (skipped.size) {
    const list = [...skipped].sort((a, b) => at(a[0]) - at(b[0]));
    const shown = list.slice(0, 6).map(([s, f]) => `${s} (${f.join(', ')})`).join(', ') + (list.length > 6 ? `, and ${list.length - 6} more` : '');
    out.push({ who: 'both', area: 'System', type: 'Tokens, text styles', kind: 'Not compared', say: `${list.length} text style${list.length === 1 ? ' is' : 's are'} not compared in full: ${shown}. Neither a variable bound in Figma nor a TYPO entry names the code's variable for ${list.length === 1 ? 'that field' : 'those fields'}.`,
      todo: 'Bind each field of the text style to its variable in Figma (the engine then pairs it with the code\'s variable of the same name), or name the code\'s variable in TYPO in design-system-engine-map.mjs (a style, or a scale such as \'s\' for all its styles).' });
  }
  return out;
}

// An instance copied from a page, without its handlers and its ids (a script's hooks, unique to that page), except an id
// the instance itself points to (aria-labelledby, aria-describedby, aria-controls, for): the label a group is named by
// stays with it, so the copy is named as the product names it. The control center makes each one unique where it draws it.
export function keepReferencedIds(html) {
  const refs = new Set();
  for (const r of String(html).matchAll(/\s(?:aria-(?:labelledby|describedby|controls|owns|errormessage|activedescendant|details|flowto)|for|headers|list)\s*=\s*("([^"]*)"|'([^']*)')/gi)) for (const id of (r[2] ?? r[3] ?? '').split(/\s+/)) if (id) refs.add(id);
  return String(html).replace(/\s(id|on\w+)\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/gi, (all, attr, v, dq, sq) => (/^id$/i.test(attr) && refs.has(dq ?? sq ?? v) ? all : '')).trim();
}

// ── A component's real markup: the first element in the project's own pages that carries its class ───────────────
// Static HTML only (a React page renders in the browser). Ids, inline handlers and scripts are taken out, so the copy
// is markup and nothing else.
// Whether a piece of markup's own element is hidden until something happens: a hidden attribute, an inline
// display: none, a hidden class, or a class besides the component's own whose rule is display: none.
// Whether markup holds a part a prop names: a tag (svg, span), a class (.label) or a class fragment ([class*="text"]),
// any of a selector list, below the component's own element.
export function holdsPart(markup, sel) {
  const inner = String(markup ?? '').replace(/^<[^>]*>/, '');
  return String(sel ?? '').split(',').map((x) => x.trim().split(/\s+/).pop()).some((x) => {
    const tag = /^([a-z][\w-]*)/i.exec(x)?.[1], cls = /\.([\w-]+)/.exec(x)?.[1], frag = /\[class\*=["']?([\w-]+)["']?\]/.exec(x)?.[1];
    const classes = [...inner.matchAll(/\bclass\s*=\s*["']([^"']*)["']/g)].map((m) => m[1]).join(' ');
    return (tag ? new RegExp(`<${tag}\\b`, 'i').test(inner) : true) && (cls ? new RegExp(`(^|\\s)${cls}(\\s|$)`).test(classes) : true) && (frag ? classes.includes(frag) : true) && Boolean(tag || cls || frag);
  });
}

export function hiddenAtRest(markup, cls, cssText = '') {
  const open = String(markup ?? '').match(/^<[a-zA-Z][\w-]*\b([^>]*)>/);
  if (!open) return false;
  if (/(^|\s)hidden(\s|=|$)/.test(open[1]) || /aria-hidden\s*=\s*["']true/.test(open[1]) || /\bstyle\s*=\s*["'][^"']*display\s*:\s*none/.test(open[1])) return true;
  const classes = (open[1].match(/\bclass\s*=\s*["']([^"']*)["']/)?.[1] ?? '').split(/\s+/).filter((c) => c && c !== cls);
  return classes.some((c) => /^(hidden|is-hidden|d-none|invisible)$/.test(c)
    || new RegExp(`(^|[},\\s])\\.${c.replace(/[-]/g, '\\-')}\\s*\\{[^}]*\\bdisplay\\s*:\\s*none`).test(String(cssText)));
}

export function instanceMarkup(html, cls) {
  return instanceMarkups(html, cls, 1)[0] ?? null;
}

// Every element in a piece of HTML that carries the class, outermost first (the first `max` of them).
export function instanceMarkups(html, cls, max = 20) {
  if (!html || !cls) return [];
  const open = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\bclass\\s*=\\s*["'][^"']*(?<![\\w-])${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])[^"']*["'][^>]*>`, 'g');
  const body = html.replace(/<script\b[\s\S]*?(?:<\/script\b[^>]*>|$)/gi, '').replace(/<style\b[\s\S]*?(?:<\/style\b[^>]*>|$)/gi, '').replace(/<template\b[\s\S]*?(?:<\/template\b[^>]*>|$)/gi, '');
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
  const out = [];
  let m;
  while (out.length < max && (m = open.exec(body))) {
    const tag = m[1].toLowerCase();
    let end = m.index + m[0].length;
    if (!VOID.test(tag) && !/\/>$/.test(m[0])) {
      const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
      re.lastIndex = end;
      let depth = 1, t;
      while (depth && (t = re.exec(body))) { if (t[1]) depth--; else if (!/\/>$/.test(t[0])) depth++; end = re.lastIndex; }
      if (depth) continue;
    }
    out.push(keepReferencedIds(body.slice(m.index, end)));
    open.lastIndex = end;
  }
  return out;
}

// The markup a page's scripts build for a component: a string written piece by piece ('<button class="node' + (on ?
// ' node-selected' : '') + '">' + esc(name) + '</button>'), read as its literal pieces only, so what a value would
// fill is left empty and a branch is left out. Only a string that closes the component's element counts.
export function scriptMarkups(html, cls, max = 20) {
  if (!html || !cls) return [];
  const scripts = [...String(html).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]);
  const out = [];
  const hasCls = new RegExp(`<[a-zA-Z][\\w-]*\\b[^<>]*\\bclass\\s*=\\s*["'][^"']*(?<![\\w-])${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
  for (const js of scripts) {
    // A variable that holds markup (var badge = remote ? '<span…>' : '') is a part, not words.
    markupVars = new Set([...js.matchAll(/\b(?:var|let|const)\s+([\w$]+)\s*=[^;]*?['"`]\s*</g)].map((m) => m[1]));
    for (let i = 0; i < js.length && out.length < max; i++) {
      const q = js[i];
      if (q !== "'" && q !== '"' && q !== '`') continue;
      if (/[\w$\\]/.test(js[i - 1] ?? '')) continue;
      const first = literalAt(js, i);
      if (!first) continue;
      if (!/^\s*<[a-zA-Z]/.test(first.text) || !hasCls.test(first.text + '"')) { i = first.end - 1; continue; }
      const { text, end } = concatenation(js, i);
      i = end - 1;
      const m = instanceMarkup(text, cls);
      if (m) out.push(m.replace(/\s{2,}/g, ' '));
    }
  }
  return out;
}
// A string literal starting at i: its text (a template's ${…} left empty) and where it ends.
function literalAt(js, i) {
  const q = js[i];
  let text = '', j = i + 1;
  while (j < js.length) {
    const ch = js[j];
    if (ch === '\\') { text += js[j + 1] === 'n' ? '\n' : js[j + 1]; j += 2; continue; }
    if (ch === q) return { text, end: j + 1 };
    if (q === '`' && ch === '$' && js[j + 1] === '{') { const e = balanced(js, j + 1); if (e < 0) return null; j = e; continue; }
    if (q !== '`' && ch === '\n') return null;
    text += ch; j++;
  }
  return null;
}
// The index just past the bracket that closes the one at i, or -1.
function balanced(js, i) {
  const open = js[i], close = { '(': ')', '[': ']', '{': '}' }[open];
  let depth = 0;
  for (let j = i; j < js.length; j++) {
    const ch = js[j];
    if (ch === "'" || ch === '"' || ch === '`') { const l = literalAt(js, j); if (!l) return -1; j = l.end - 1; continue; }
    if (ch === open) depth++;
    else if (ch === close && --depth === 0) return j + 1;
  }
  return -1;
}
// A run of pieces joined by + from i: the literal pieces at its own level, joined. A value written as text (a name, a
// count, esc(…)) becomes the placeholder Label, where the drawing writes the designed words; a value inside a tag, or one
// a helper builds (an icon's markup), is left empty. A part written only when an option is on (cond ? '<span…>' : '')
// is kept, so the drawing has every part; a class added the same way is left out.
const TEXT_CALL = /^(esc|escape\w*|encode\w*|String|text\w*|t)$/i;
let markupVars = new Set();
function concatenation(js, i, stop = js.length) {
  let text = '', j = i;
  const inTag = () => text.lastIndexOf('<') > text.lastIndexOf('>');
  while (j < stop) {
    while (j < stop && /\s/.test(js[j])) j++;
    if (js.startsWith('//', j)) { while (j < stop && js[j] !== '\n') j++; continue; }
    if (js.startsWith('/*', j)) { const e = js.indexOf('*/', j + 2); j = e < 0 ? stop : e + 2; continue; }
    const ch = js[j];
    if (ch === "'" || ch === '"' || ch === '`') { const l = literalAt(js, j); if (!l) break; text += l.text; j = l.end; }
    else if (ch === '(' || ch === '[') {
      const e = balanced(js, j); if (e < 0) break;
      if (ch === '(' && !inTag()) { const part = optionalPart(js, j + 1, e - 1); if (part) text += part; }
      j = e;
    } else if (/[\w$.]/.test(ch)) {
      const from = j;
      while (j < stop && /[\w$.]/.test(js[j])) j++;
      const name = js.slice(from, j).split('.').pop();
      let called = false;
      while (js[j] === '(' || js[j] === '[') { const e = balanced(js, j); if (e < 0) return { text, end: stop }; called = called || js[j] === '('; j = e; }
      if (!inTag() && (called ? TEXT_CALL.test(name) : !markupVars.has(js.slice(from, j)))) text += 'Label';
    } else break;
    while (j < stop && /[ \t\r\n]/.test(js[j])) j++;
    if (js[j] === '+' && js[j + 1] !== '+' && js[j + 1] !== '=') { j++; continue; }
    break;
  }
  return { text, end: Math.max(j, i + 1) };
}
// The element a bracketed `cond ? '<…>' : ''` writes when its option is on, or null.
function optionalPart(js, from, to) {
  let depth = 0, q = -1, c = -1;
  for (let k = from; k < to; k++) {
    const ch = js[k];
    if (ch === "'" || ch === '"' || ch === '`') { const l = literalAt(js, k); if (!l) return null; k = l.end - 1; continue; }
    if ('([{'.includes(ch)) depth++; else if (')]}'.includes(ch)) depth--;
    else if (!depth && ch === '?' && q < 0) q = k;
    else if (!depth && ch === ':' && q >= 0) { c = k; break; }
  }
  if (q < 0 || c < 0) return null;
  let k = q + 1; while (/\s/.test(js[k])) k++;
  const { text } = concatenation(js, k, c);
  return /^\s*<[a-zA-Z]/.test(text) ? text : null;
}

// The markup a drawing uses: the fullest of what the code shows for the component (the contract's probes, its
// instances in the pages, what the pages' scripts build, what its React source returns), so a list item a script
// builds with its icon and name is drawn with them rather than from a test's one-line probe. A candidate larger than
// a component (a whole section) counts only when nothing else is there.
const elementsIn = (m) => (String(m).match(/<[a-zA-Z]/g) ?? []).length;
export function fullestMarkup(candidates, limit = 30) {
  const ok = candidates.filter((c) => c && c.markup);
  const fit = ok.filter((c) => elementsIn(c.markup) <= limit);
  const pool = fit.length ? fit : ok.slice(0, 1);
  return pool.reduce((best, c) => (!best || elementsIn(c.markup) > elementsIn(best.markup) ? c : best), null);
}

// The tokens a component's own rules use: each var() in a rule whose selector holds its class, with the property.
export function componentTokens(cssText, cls) {
  if (!cls) return [];
  const out = [], seen = new Set();
  const clean = String(cssText).replace(/\/\*[\s\S]*?\*\//g, '');
  const classRe = new RegExp(`\\.${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim();
    if (!classRe.test(selector) || selector.startsWith('@')) continue;
    for (const decl of m[2].split(';')) {
      const i = decl.indexOf(':'); if (i < 0) continue;
      const prop = decl.slice(0, i).trim();
      for (const v of decl.slice(i + 1).matchAll(/var\(\s*(--[\w-]+)/g)) {
        const key = `${prop} ${v[1]}`;
        if (!seen.has(key)) { seen.add(key); out.push({ prop, var: v[1], selector }); }
      }
    }
  }
  return out;
}

// Every token a component is drawn with, visible in a variant or not: each var() in a rule for its class or one of its
// parts (.badge-label, .badge__icon; never another component's class), with the properties it sets, ordered colour,
// type, spacing, radius, border, shadow, then the rest. → [{ var, props: [prop] }]
const TOKEN_KINDS = [/^(color|background|background-color|border(-\w+)?-color|outline-color|fill|stroke|caret-color|accent-color|text-decoration-color)$/, /^(font|font-\w+|line-height|letter-spacing|text-\w+)$/, /^(padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left)(-\w+)*$/, /radius/, /^(border|outline)(-\w+)*$/, /shadow/];
export function allComponentTokens(cssText, cls, otherClasses = []) {
  if (!cls) return [];
  const clean = String(cssText).replace(/\/\*[\s\S]*?\*\//g, '');
  const q = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A component the system defines by id (#tt) is matched by that id; any other by its class and its parts' classes.
  const classRe = /^#/.test(cls) ? new RegExp(`#(${q(cls.slice(1))})(?![\\w-])`, 'g') : new RegExp(`\\.(${q(cls)}(?:(?:-|__)[\\w-]+)?)(?![\\w-])`, 'g');
  const others = new Set(otherClasses.filter((o) => o && o !== cls));
  const by = new Map();
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim();
    if (selector.startsWith('@')) continue;
    if (![...selector.matchAll(classRe)].some((h) => !others.has(h[1]))) continue;
    for (const decl of m[2].split(';')) {
      const i = decl.indexOf(':'); if (i < 0) continue;
      const prop = decl.slice(0, i).trim();
      if (prop.startsWith('--')) continue;   // a variable it sets, not one it draws with
      for (const v of decl.slice(i + 1).matchAll(/var\(\s*(--[\w-]+)/g)) { const e = by.get(v[1]) ?? by.set(v[1], { var: v[1], props: [] }).get(v[1]); if (!e.props.includes(prop)) e.props.push(prop); }
    }
  }
  const kind = (e) => { const k = e.props.map((p) => TOKEN_KINDS.findIndex((re) => re.test(p))).filter((n) => n >= 0); return k.length ? Math.min(...k) : TOKEN_KINDS.length; };
  return [...by.values()].map((e, i) => ({ e, i, k: kind(e) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.e);
}

// A Figma variant's name as its props: 'Size=L, State=Default' → { Size: 'L', State: 'Default' }; none → null.
export function variantOf(name) {
  if (!name) return null;
  const out = {};
  for (const part of String(name).split(',')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return Object.keys(out).length ? out : null;
}

// Which components use each token: in their own rules, or through another token whose value names it
// (--button-background: var(--neutral-100) makes the button a user of --neutral-100, through --button-background).
// → { '--var': { direct: [name], via: [{ name, through }] } }, for the control center's "What uses it" view.
export function tokenUses(cssText, comps = []) {
  const clean = String(cssText).replace(/\/\*[\s\S]*?\*\//g, '');
  const refs = {};   // --x → the variables its value names, in any mode
  for (const m of clean.matchAll(/(--[\w-]+)\s*:([^;{}]*)/g)) for (const v of m[2].matchAll(/var\(\s*(--[\w-]+)/g)) (refs[m[1]] ??= new Set()).add(v[1]);
  const out = {}, at = (v) => (out[v] ??= { direct: [], via: [] });
  for (const c of comps) {
    if (!c.cls || /^#/.test(c.cls)) continue;
    const own = [...new Set(componentTokens(clean, c.cls).map((t) => t.var))];
    for (const v of own) if (!at(v).direct.includes(c.name)) at(v).direct.push(c.name);
    // Nearest first: each token its own ones name, then the ones those name, each once, with the own one it came through.
    const seen = new Set(own), queue = own.map((v) => [v, v]);
    while (queue.length) {
      const [v, first] = queue.shift();
      for (const r of refs[v] ?? []) { if (seen.has(r)) continue; seen.add(r); at(r).via.push({ name: c.name, through: first }); queue.push([r, first]); }
    }
  }
  return out;
}

// ── The page's own look, from the system: each role the template's layout uses, filled with one of the system's own
// tokens (controlCenter.chrome in ds-config.json names one by hand: { "text": "--my-ink" }). A role with no token is left
// to the browser's own and listed, never given a value of the engine's.
// tokens: agreedTokens() · themeCss: the system's CSS (its font) · componentNames: tokens named after one component
// (badge/background) are only a last resort · icons: { size } the system's icon size, read from its icon set.
const CHROME_COLOURS = [
  ['surface', [/(surface|background|bg)/, /(elevationhigh|high|raised|card|elevated|primary|default|base)/]],
  ['bg', [/(surface|background|bg|canvas)/, /(page|canvas|app|window|elevationlow|low|sunken|base|default)/]],
  ['bg-2', [/(surface|background|bg)/, /(elevationmedium|medium|elevationlow|low|secondary|subtle|muted|alt|sunken|detail)/]],
  ['text', [/(text|content|foreground|fg|ink)/, /(primary|default|base|strong)/]],
  ['text-2', [/(text|content|foreground|fg|ink)/, /(secondary)/]],
  ['muted', [/(text|content|foreground|fg|ink)/, /(tertiary|muted|subtle|placeholder|disabled)/]],
  ['border', [/(border|divider|stroke|outline|line)/, /(default|primary|base|subtle|divider)?/]],
  ['accent', [/(accent|brand|focus|link|interactive|highlight|action)/, /.*/]],
  ['warning', [/(warning|caution|attention)/, /.*/]],
  ['positive', [/(positive|success|valid)/, /.*/]],
  ['negative', [/(negative|error|danger|critical)/, /.*/]],
];
// The look of the system's own card (its rule for the class alone): the border's colour and width, its corner radius and
// shadow, each as the CSS writes it. → { border, width, radius, shadow } (each or null), or null with no rule.
export function cardLook(themeCss = '', cls = null) {
  if (!cls) return null;
  const clean = String(themeCss).replace(/\/\*[\s\S]*?\*\//g, '');
  const re = new RegExp(`(?:^|[}\\s])\\.${cls.replace(/[-]/g, '\\-')}\\s*\\{([^}]*)\\}`, 'g');
  const body = [...clean.matchAll(re)].map((m) => m[1]).join(';');
  if (!body) return null;
  const decl = (prop) => { const m = new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`).exec(body); return m ? m[1].trim().replace(/\\s*!important$/, '') : null; };
  const out = { border: decl('border-color'), width: decl('border-width'), radius: decl('border-radius'), shadow: decl('box-shadow') };
  const b = decl('border');
  if (b && !/^(none|0)$/.test(b)) {
    const vars = b.match(/var\([^()]*\)|#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? [];
    const width = /^(var\([^()]*\)|[\d.]+px)\s/.exec(b)?.[1] ?? null;
    out.width ??= width;
    out.border ??= vars.filter((v) => v !== width).pop() ?? null;
  }
  return out;
}

// The template's default text sizes (its :root), each role's target when the page picks the system's nearest style:
// 12, 13, 14 and 15px, a tenth over the 11 to 14 the page began with, so it reads at ease.
const TYPE_ROLES = [['xs', 12], ['s', 14], ['m', 14], ['l', 16], ['xl', 20]];

const PURE_BLACK = /^(#000(000)?(ff)?|black|rgba?\(\s*0\s*,\s*0\s*,\s*0\s*(,\s*1(\.0*)?\s*)?\))$/i;
const PURE_WHITE = /^(#fff(fff)?(ff)?|white|rgba?\(\s*255\s*,\s*255\s*,\s*255\s*(,\s*1(\.0*)?\s*)?\))$/i;
export function chromeRoles({ tokens = null, themeCss = '', componentNames = [], icons = {}, override = {}, card = null, scopes = MODE_SCOPES } = {}) {
  const roles = {}, from = {};
  const comps = new Set(componentNames.map((n) => n.toLowerCase()));
  const flat = (tokens?.colors ?? []).flatMap((g) => g.items).filter((t) => t?.var);
  const words = (t) => t.figma.toLowerCase().replace(/[^a-z0-9/]+/g, '').split('/');
  // A token for everyone before one a component owns: a shared group (semantic/content/primary, color/text), then the
  // shortest CSS name (--border before --card-border); a group named after a component comes last.
  const GENERIC = /^(semantic|global|base|core|sys|system|foundation|foundations|theme|color|colors|palette|alias|ref|common)$/;
  const rank = (t) => { const g = words(t)[0]; return (GENERIC.test(g) ? 0 : 50) + (comps.has(g) ? 100 : 0) + t.var.length; };
  const used = new Set();
  const byVar = new Map(flat.map((t) => [t.var, t]));
  // What the system's own page uses: the background and text colour its html or body rule sets.
  const page = [...String(themeCss).matchAll(/(?:^|[}\s;])(?:html|body|:root)\b[^{]*\{([^}]*)\}/g)].map((m) => m[1]).join(';');
  const pageVar = (prop) => { const m = new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*var\\((--[\\w-]+)`).exec(page); return m && byVar.has(m[1]) ? byVar.get(m[1]) : null; };
  // Never pure black behind the page in a dark mode, never pure white for its text or lines there: a token that is
  // one in a dark mode is passed over for one that is not, and with none the template's own default stays.
  const pure = (t, role) => Object.entries(t?.values ?? {}).some(([m, v]) => /dark|night|dim/i.test(m) && (/^(bg|bg-2|surface|stage)$/.test(role) ? PURE_BLACK.test(String(v).trim()) : /^(text|text-2|muted|border)$/.test(role) && PURE_WHITE.test(String(v).trim())));
  for (const [role, t] of [['bg', pageVar('background(?:-color)?')], ['text', pageVar('color')]]) if (t && !pure(t, role)) { roles[role] = `var(${t.var})`; from[role] = `${t.figma} (the system's page)`; used.add(t.var); }
  for (const [role, [what, which]] of CHROME_COLOURS) {
    if (roles[role]) continue;
    const pick = flat.filter((t) => !used.has(t.var) && rank(t) < 100 && !pure(t, role) && words(t).some((w) => what.test(w)) && words(t).some((w) => which.test(w)))
      .sort((a, b) => rank(a) - rank(b) || a.figma.localeCompare(b.figma))[0];
    if (pick) { roles[role] = `var(${pick.var})`; from[role] = pick.figma; if (!['positive', 'negative', 'warning'].includes(role)) used.add(pick.var); }
  }
  // A role with no token of its own takes the one it follows (the page's background its surface, the second text the
  // first), and the preview stage is the page's background. Worked out again once controlCenter.chrome is applied, so a
  // role named by hand carries to every role that follows it, unless that one is named by hand too.
  const FOLLOWS = [['bg', 'surface'], ['bg-2', 'bg'], ['text-2', 'text'], ['muted', 'text-2'], ['accent', 'text'], ['stage', 'bg']];
  const followed = new Set();
  const follow = (named = new Set()) => {
    for (const [role, of] of FOLLOWS) if (!named.has(role) && (!roles[role] || followed.has(role)) && roles[of]) { roles[role] = roles[of]; from[role] = from[of]; followed.add(role); }
  };
  follow();
  if (roles.warning) from.warning = from.warning ?? '';
  // The system's yellow, darkened with its text where it is read on a light page (the template's dark mode reads it as
  // it is). Without one, the page's own yellow stands as it is.
  if (roles.warning) roles['warning-ink-system'] = 'color-mix(in srgb, var(--cc-warning) 45%, var(--cc-text))';
  // Type: the page's text sizes are the template's own (TYPE_ROLES, its :root: 12, 14, 16 and 20px), whatever the
  // system's scale; each takes the weight of the system's text style nearest to it, within 2px. The heading weight is
  // the system's largest style's.
  const type = (tokens?.typography ?? []).filter((t) => t.size?.var && Number.isFinite(parseFloat(t.size.value))).sort((a, b) => parseFloat(a.size.value) - parseFloat(b.size.value));
  if (type.length) {
    const near = (want) => type.map((t) => [t, Math.abs(parseFloat(t.size.value) - want)]).filter(([, d]) => d <= 2).sort((a, b) => a[1] - b[1] || parseFloat(a[0].size.value) - parseFloat(b[0].size.value))[0]?.[0] ?? null;
    const put = (role, t) => { if (t?.weight?.var) roles[`${role}-weight`] = `var(${t.weight.var})`; };
    for (const [role, want] of TYPE_ROLES) put(role, near(want));
    const l = type[type.length - 1], m = near(TYPE_ROLES.find(([r]) => r === 'm')[1]) ?? type[Math.floor((type.length - 1) / 2)];
    if (roles.l) { roles.h1 = roles.h2 = roles.l; from.h1 = from.h2 = from.l; }
    if (l.weight?.var) roles['heading-weight'] = `var(${l.weight.var})`;
    // The page's lines a little more open than the system's body text (its line height and 2px), so a list of names
    // that wraps still reads as lines.
    if (m.lh?.var) roles.lh = `calc(var(${m.lh.var}) + 2px)`;
    // Body text to read (a row's words, a side panel's): the smallest of the system's line heights at least one and a half
    // times the page's text, so a paragraph that wraps has room between its lines and still uses the system's own measure.
    const page = TYPE_ROLES.find(([r]) => r === 'm')[1];
    const up = type.find((t) => t.lh?.var && parseFloat(t.lh.value) >= 1.5 * page);
    if (up) roles['lh-read'] = `var(${up.lh.var})`;
    // A page's title is the template's size too (--cc-title), never the system's heading: one system's large heading
    // once made its titles smaller than another's (the owner's, 30 November 2026). Its weight is the system's.
  }
  // No font role: the page's text inherits the font the system sets on its own page, with its fallbacks, as its
  // components do. A family variable alone (Inter) would fall to the browser's serif where that font is not installed.
  // Spacing and corners are the template's own (--cc-space-… and --cc-radius… in the template), never the system's: the
  // page's structure (its chips, counts, rows and paddings) stays the same whatever tokens a system has (the owner's
  // decision, 22 November 2026). A system with two spaces (8 and 12) once had all seven steps fall on them, 2px becoming
  // 8 and 32px becoming 12, and every page came out wrong. Colours and text still come from the system.
  if (icons.size) { roles.icon = `${icons.size}px`; from.icon = 'the size of the system\'s icons'; }
  // Every box on the page (the Playground, its tables, the code) looks like the system's own card, as the overview's
  // cards are that card: its border colour and width, its radius and its shadow.
  const look = cardLook(themeCss, card?.cls);
  if (look) {
    const at = `the system's card (.${card.cls})`;
    if (look.border) { roles.border = look.border; from.border = at; }
    if (look.width) { roles['line-width'] = look.width; from['line-width'] = at; }
    if (look.radius) { const one = !/\s/.test(String(look.radius).replace(/\([^)]*\)/g, '')); roles.radius = roles['radius-l'] = one ? `calc(${look.radius} + 4px)` : look.radius; from.radius = from['radius-l'] = at; }   // a single corner value 4px rounder
    roles.shadow = look.shadow ?? 'none'; from.shadow = at;
  }
  const named = new Set();
  for (const [role, v] of Object.entries(override ?? {})) if (typeof v === 'string' && v) { roles[role] = /^--/.test(v) ? `var(${v})` : v; from[role] = 'controlCenter.chrome'; named.add(role); }
  follow(named);
  // The page's panels are a faint layer of its text over its background (the template's own rule), unless the team names
  // their colour by hand: then its own token, written apart (--cc-bg-2-own), wins in every brand and mode.
  for (const role of ['bg-2', 'surface']) if (named.has(role)) roles[`${role}-own`] = roles[role];
  const NEEDED = ['bg', 'surface', 'text', 'muted', 'border', 'accent'];   // text sizes, spacing and corners are the template's own
  const missing = NEEDED.filter((r) => !roles[r]);
  // Declared again on every element that carries its own mode, so a preview in Light on a Dark page resolves the
  // page's roles with its own values (a variable is resolved where it is declared, then inherited as it is).
  const css = Object.keys(roles).length ? `:root, ${scopes.map((a) => `[${a}]`).join(', ')} { ${Object.entries(roles).map(([k, v]) => `--cc-${k}: ${v};`).join(' ')} }` : '';
  return { roles, from, missing, css, contrast: pageContrast(roles, byVar) };
}

// The page's own text on its own backgrounds, in every colour mode, from the tokens' values: each pair below WCAG's
// 4.5:1 for body text (1.4.3), so a page that is hard to read in Dark fails its check. → [{ text, on, mode, ratio }]
const PAGE_PAIRS = [['text', 'bg'], ['text-2', 'bg'], ['muted', 'bg'], ['text', 'bg-2'], ['text-2', 'bg-2'], ['muted', 'bg-2']];
export function pageContrast(roles = {}, byVar = new Map()) {
  const tokenOf = (role) => { const m = /^var\((--[\w-]+)\)$/.exec(roles[role] ?? ''); return m ? byVar.get(m[1]) : null; };
  const modes = [...new Set(PAGE_PAIRS.flat().flatMap((r) => Object.keys(tokenOf(r)?.values ?? {})))];
  const out = [], seen = new Set();
  for (const mode of modes) for (const [fg, bg] of PAGE_PAIRS) {
    const f = rgbaOf(tokenOf(fg)?.values?.[mode]), b = rgbaOf(tokenOf(bg)?.values?.[mode]);
    if (!f || !b || b[3] < 1) continue;   // a see-through background depends on what is under it
    const blend = f.map((c, i) => (i < 3 ? c * f[3] + b[i] * (1 - f[3]) : 1));
    const lum = (c) => { const [r, g, bl] = c.slice(0, 3).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
    const [hi, lo] = [lum(blend), lum(b)].sort((x, y) => y - x);
    const ratio = Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10;
    const key = `${mode}:${roles[fg]}:${roles[bg]}`;
    if (ratio < 4.5 && !seen.has(key)) { seen.add(key); out.push({ text: fg, on: bg, mode, ratio }); }
  }
  return out;
}
function rgbaOf(v) {
  const s = String(v ?? '').trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) { let h = m[1]; if (h.length <= 4) h = h.split('').map((c) => c + c).join(''); const n = (i) => parseInt(h.slice(i, i + 2), 16); return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1]; }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : +m[4]];
  return null;
}

// ── The system's own segmented control, for every switch the page offers ────────────────────────────────────────────
// Read from a component's markup: a root holding two or more of the same element (button, a, li, a tab) where one
// carries a class or attribute the others lack (selected, active, aria-selected): that is the selected state. A name
// that says it (segment, toggle, tabs, switcher, picker) is preferred. → { from, open, close, item: { tag, classes,
// label }, selected: { add, attrs } } or null (the page then uses a plain row of buttons the browser draws).
export function segmentedUi(components = []) {
  const best = choiceGroups(components).sort((a, b) => a.score - b.score)[0];
  if (!best) return null;
  const { score, ...ui } = best;
  return ui;
}

// The system's own tabs, for the switch between a component's areas: a component named for tabs whose markup is a group
// with a selected item, read as segmentedUi reads one. → same shape, standIn null, or null (the page then draws its
// own tabs, a row of words with a line under the chosen one, in the system's colours, text styles and spacing, without a
// note: a base the page always has).
export function tabsUi(components = []) {
  const best = choiceGroups(components).filter((g) => g.standIn === 'tabs').sort((a, b) => a.score - b.score)[0];
  if (!best) return null;
  const { score, ...ui } = best;
  return { ...ui, standIn: null };
}

function choiceGroups(components) {
  const found = [];
  for (const c of components) {
    const m = /^\s*<([a-z][\w-]*)\b([^>]*)>([\s\S]*)<\/\1>\s*$/i.exec(c.markup ?? '');
    if (!m) continue;
    const [, rootTag, rootAttrs, inner] = m;
    const kids = [...inner.matchAll(/<(button|a|li|div|span)\b([^>]*)>([\s\S]*?)<\/\1>/gi)].map((k) => ({ tag: k[1].toLowerCase(), attrs: k[2], inner: k[3] }));
    const byTag = {};
    for (const k of kids) (byTag[k.tag] ??= []).push(k);
    const items = Object.values(byTag).filter((list) => list.length >= 2).sort((a, b) => b.length - a.length)[0];
    if (!items) continue;
    const classesOf = (a) => (/\bclass\s*=\s*["']([^"']*)["']/i.exec(a)?.[1] ?? '').split(/\s+/).filter(Boolean);
    const sets = items.map((k) => classesOf(k.attrs));
    const common = sets[0].filter((x) => sets.every((s) => s.includes(x)));
    const odd = sets.map((s) => s.filter((x) => !common.includes(x)));
    const selectedIdx = odd.findIndex((s) => s.some((x) => /^(is-)?(selected|active|current|checked|on)$/i.test(x)));
    const attrSel = items.findIndex((k) => /aria-(selected|pressed|checked)\s*=\s*["']true["']/i.test(k.attrs));
    if (selectedIdx < 0 && attrSel < 0) continue;
    const selected = selectedIdx >= 0 ? { add: odd[selectedIdx].filter((x) => /^(is-)?(selected|active|current|checked|on)$/i.test(x)), attrs: {} }
      : { add: [], attrs: { [/aria-(selected|pressed|checked)/i.exec(items[attrSel].attrs)[0].toLowerCase()]: 'true' } };
    const label = /<span\b[^>]*\bclass\s*=\s*["']([^"']*(?:label|text)[^"']*)["']/i.exec(items[0].inner)?.[1]?.split(/\s+/)[0] ?? null;
    // A segmented control by name first; then tabs, the same choice drawn another way; then any group with a selected
    // item. Anything but a segmented control is a stand-in, and the page says so.
    const own = /(segment|toggle|switcher|picker|chooser)/i.test(c.name), tabs = !own && /tab/i.test(c.name);
    const score = (own ? 0 : tabs ? 1 : 10) + (items[0].tag === 'button' ? 0 : 2);
    const base = (/\bclass\s*=\s*["']([^"']*)["']/i.exec(rootAttrs)?.[1] ?? '').split(/\s+/).filter(Boolean)[0];
    // The control itself, without the modifiers one product gave it (full-width, compact): only its own class.
    // Its decoration too (an empty aria-hidden part, as a sliding pill the system's script places).
    const deco = [...inner.matchAll(/<span\b[^>]*aria-hidden\s*=\s*["']true["'][^>]*>\s*<\/span>/gi)].map((d) => d[0]).join('');
    found.push({ score, from: c.name, open: `<${rootTag}${base ? ` class="${base}"` : ''}>${deco}`, close: `</${rootTag}>`, item: { tag: items[0].tag, classes: common, label }, selected, standIn: own ? null : tabs ? 'tabs' : c.name });
  }
  return found;
}

// What the page could not take from the system, and what it used instead: one line each, for the overview and the To
// do list. ui: the picks above (segmented, field, button, card, iconButton, overlay).
export function standInGaps(ui = {}) {
  const gaps = [];
  if (!ui.segmented) gaps.push({ control: 'segmented control', uses: 'its default segmented control, drawn with its tokens' });
  if (!ui.field) gaps.push({ control: 'text field', uses: 'its default text field, drawn with its tokens' });
  else if (ui.field.standIn) gaps.push({ control: 'text field', uses: `its ${ui.field.standIn}` });
  if (!ui.button) gaps.push({ control: 'text button', uses: 'its default button, drawn with its tokens' });
  if (!ui.card) gaps.push({ control: 'card', uses: 'its default card, with the tables\' border and corners' });
  if (!ui.tip) gaps.push({ control: 'tooltip', uses: 'its default tooltip, drawn with its tokens' });
  if (!ui.iconButton) gaps.push({ control: 'icon button', uses: 'plain buttons drawn with its tokens' });
  return gaps.map((g) => ({ ...g, say: `This system has no ${g.control}, so the page uses ${g.uses}.`, todo: `Design ${/^[aeiou]/i.test(g.control) ? 'an' : 'a'} ${g.control} in Figma and build it, and the page uses it; or keep the stand-in.` }));
}

// The system's own text field, for the page's text inputs: a component's markup holding a text <input> (role
// textbox, or a name that says input or field, preferred), cut to its root and the input, each keeping only the
// classes the system's own CSS defines (a product's extra classes stay out). → { from, markup } or null.
// The system's own text button, for the links the page shows (each component's products): a component whose role is a
// button or a link, with a text label, and a class the system's CSS styles. The quietest one wins (a link, then a
// tertiary or ghost button, then a secondary one; a primary or destructive one last); an icon-only button never.
// ds-config.json → controlCenter.ui.button names one instead. → { from, cls, label: { tag, cls } } | null
// How a component moves, read from the system's own CSS, so the control center can play it: an entry animation on its
// own rule, the modifiers that play an exit (.toast.toast-out), and, for a component shown inside an overlay, the
// container, its open and closing classes and its other layers (.modal.is-open, .modal.is-closing, .modal-overlay).
// A looping animation (a spinner) always plays and needs no button. → { entry, exits, overlay } | null
// The classes an Angular template enters and leaves an element with (animate.enter="toast-in" animate.leave="toast-out",
// Angular's own since v20.2), and a class of that element to find it by in the drawing. Its template is the file's
// inline template, and its templateUrl file when one is passed. → { enter, leave, at } | null
export function angularEnterLeave(text = '') {
  for (const m of String(text).matchAll(/<([a-z][\w-]*)\b([^>]*\banimate\.(?:enter|leave)\s*=\s*["'][^>]*)>/gi)) {
    const attrs = m[2];
    const val = (k) => new RegExp(`\\banimate\\.${k}\\s*=\\s*["']([\\w\\s-]+)["']`).exec(attrs)?.[1]?.trim() ?? null;
    const enter = val('enter'), leave = val('leave');
    if (!enter && !leave) continue;
    const at = /(?:^|\s)class\s*=\s*["']([\w-]+)/.exec(attrs)?.[1] ?? null;
    return { enter, leave, at };
  }
  return null;
}

// How a Lit component or a plain custom element moves, from the styles it gives its own host: an animation on :host is
// its entry, and one on :host(.closing) or :host([closing]) an exit, played by putting that class or attribute on it.
// Its styles live in its shadow root, out of the page's reach, so they are read from its own source. → { entry, exits: [{ cls } | { attr }] } | null
export function hostMotion(text = '') {
  const t = String(text).replace(/\/\*[\s\S]*?\*\//g, '');
  const moves = (b) => /(^|;|\{|\s)animation(-name)?\s*:/.test(b) && !/\binfinite\b/.test(b) && !/animation(-name)?\s*:\s*none/.test(b);
  let entry = false; const exits = [];
  for (const m of t.matchAll(/([^{}`]+)\{([^{}]*)\}/g)) {
    if (!moves(m[2])) continue;
    for (const sel of m[1].split(',').map((x) => x.trim())) {
      if (/^:host$/.test(sel)) entry = true;
      const c = /^:host\(\s*\.([\w-]+)\s*\)$/.exec(sel); if (c && !exits.some((x) => x.cls === c[1])) exits.push({ cls: c[1] });
      const a = /^:host\(\s*\[([\w-]+)\]\s*\)$/.exec(sel); if (a && !exits.some((x) => x.attr === a[1])) exits.push({ attr: a[1] });
    }
  }
  return entry || exits.length ? { entry, exits } : null;
}

export function motionUi(cls = '', css = '') {
  if (!cls || /^#/.test(cls)) return null;
  const text = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sels: m[1].split(',').map((x) => x.trim().replace(/\s+/g, ' ')), body: m[2] }));
  const esc = (c) => c.replace(/[-]/g, '\\-');
  const me = esc(cls);
  const moves = (b) => /(^|;)\s*animation(-name)?\s*:/.test(b) && !/\binfinite\b/.test(b) && !/animation(-name)?\s*:\s*none/.test(b);
  let entry = false; const exits = new Set(), states = new Map();
  for (const r of rules) {
    if (!moves(r.body)) continue;
    for (const sel of r.sels) {
      if (new RegExp(`^\\.${me}$`).test(sel)) entry = true;
      let m = new RegExp(`^\\.${me}\\.([\\w-]+)$`).exec(sel);
      if (m) exits.add(m[1]);
      m = new RegExp(`^\\.([\\w-]+)\\.([\\w-]+) \\.${me}$`).exec(sel);
      if (m) { if (!states.has(m[1])) states.set(m[1], new Set()); states.get(m[1]).add(m[2]); }
    }
  }
  let overlay = null;
  for (const [container, st] of states) {
    const c = esc(container);
    const open = rules.flatMap((r) => r.sels.map((sel) => [sel, r.body])).map(([sel, body]) => [new RegExp(`^\\.${c}\\.([\\w-]+)$`).exec(sel), body])
      .find(([m, body]) => m && /display\s*:\s*(?!none)[\w-]+/.test(body))?.[0]?.[1];
    if (!open) continue;
    const layers = new Set();
    for (const r of rules) for (const sel of r.sels) { const m = new RegExp(`^\\.${c}(?:\\.[\\w-]+)? (?:> )?\\.([\\w-]+)$`).exec(sel); if (m && m[1] !== cls) layers.add(m[1]); }
    overlay = { container, open, closing: [...st].find((x) => x !== open) ?? null, layers: [...layers] };
    break;
  }
  if (!entry && !exits.size && !overlay) return null;
  return { entry, exits: [...exits], overlay };
}

export function buttonUi(components = [], systemCss = '', prefer = null) {
  const defined = (c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(systemCss);
  const found = [];
  for (const c of components) {
    const m = /^\s*<(button|a)\b([^>]*)>([\s\S]*)<\/\1>\s*$/i.exec(c.markup ?? '');
    if (!m || !(prefer ? c.name === prefer : ['button', 'link'].includes(c.role) || m[1].toLowerCase() === 'a')) continue;
    const cls = (/\bclass\s*=\s*["']([^"']*)["']/i.exec(m[2])?.[1] ?? '').split(/\s+/).filter(Boolean)[0];
    if (!cls || !defined(cls)) continue;
    // Its label part, even one a product fills at run time (an empty span); only the classes the system styles.
    const lab = /<(span|strong|b|em)\b([^>]*)>([^<]*)<\/\1>/i.exec(m[3]);
    const bare = m[3].replace(/<svg[\s\S]*?<\/svg>/gi, '').replace(/<[^>]+>/g, '').trim();
    if (!lab && !bare) continue;   // icon only
    const labelCls = lab ? (/\bclass\s*=\s*["']([^"']*)["']/i.exec(lab[2])?.[1] ?? '').split(/\s+/).filter((k) => k && defined(k)).join(' ') : '';
    const rank = c.role === 'link' || m[1].toLowerCase() === 'a' ? 0 : /(link|tertiary|ghost|subtle|plain|text)/i.test(c.name) ? 1 : /(secondary|outline)/i.test(c.name) ? 2 : /(primary|danger|destructive|cta)/i.test(c.name) ? 5 : 3;
    found.push({ rank, from: c.name, cls, label: lab ? { tag: lab[1].toLowerCase(), cls: labelCls } : null });
  }
  const best = found.sort((a, b) => a.rank - b.rank)[0];
  if (!best) return null;
  const { rank, ...ui } = best;
  return ui;
}

// The system's own card, for the overview's links to each section: a component named card or tile whose root class the
// system's CSS styles. → { from, cls } | null
// The system's own icon-only button (an svg and no label), for the page's menu and close buttons on a phone.
// → { from, cls } | null
export function iconButtonUi(components = [], systemCss = '') {
  const defined = (c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(systemCss);
  for (const c of components) {
    const m = /^\s*<button\b([^>]*)>([\s\S]*)<\/button>\s*$/i.exec(c.markup ?? '');
    if (!m || (c.role && c.role !== 'button') || !/<svg\b/i.test(m[2])) continue;
    if (m[2].replace(/<svg[\s\S]*?<\/svg>/gi, '').replace(/<[^>]+>/g, '').trim()) continue;   // it has a label
    if (/<(span|strong|b|em)\b[^>]*>\s*<\/\1>/i.test(m[2].replace(/<svg[\s\S]*?<\/svg>/gi, ''))) continue;   // an empty label holder
    const cls = (/\bclass\s*=\s*["']([^"']*)["']/i.exec(m[1])?.[1] ?? '').split(/\s+/).filter(Boolean)[0];
    if (cls && defined(cls)) return { from: c.name, cls };
  }
  return null;
}

// The system's own tip trigger, for what the page explains on demand (how each Health number is counted): a component
// whose root carries data-tip, so the system's own script shows the tip on hover and focus, with a class the system's
// CSS styles; one named for a tip, info or help first. Its markup is kept, with the tip's words ({tip}) and the trigger's
// name ({name}) left to fill and only the classes the system defines. → { from, markup } | null
export function tipUi(components = [], systemCss = '') {
  const defined = (c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(systemCss);
  const found = [];
  for (const c of components) {
    const m = /^\s*<([a-z][\w-]*)\b([^>]*)>([\s\S]*)<\/\1>\s*$/i.exec(c.markup ?? '');
    if (!m || !/\sdata-tip\s*=/i.test(m[2])) continue;
    const cls = (/\bclass\s*=\s*["']([^"']*)["']/i.exec(m[2])?.[1] ?? '').split(/\s+/).filter((k) => k && defined(k));
    if (!cls.length) continue;
    const rest = m[2].replace(/\s(class|data-tip|aria-label|aria-labelledby|aria-describedby|id|title)\s*=\s*("[^"]*"|'[^']*')/gi, '').trim();
    found.push({ score: /tip|info|help/i.test(c.name) ? 0 : 1, from: c.name, markup: `<${m[1]} class="${cls.join(' ')}"${rest ? ' ' + rest : ''} data-tip="{tip}" aria-label="{name}">${m[3]}</${m[1]}>` });
  }
  const best = found.sort((a, b) => a.score - b.score)[0];
  return best ? { from: best.from, markup: best.markup } : null;
}

export function cardUi(components = [], systemCss = '') {
  const defined = (c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(systemCss);
  for (const c of components) {
    if (!/(^|[^a-z])(card|tile)$/i.test(c.name) && !/^(card|tile)/i.test(c.name)) continue;
    const cls = (/^\s*<[a-z][\w-]*\b[^>]*\bclass\s*=\s*["']([^"']*)["']/i.exec(c.markup ?? '')?.[1] ?? '').split(/\s+/).filter(Boolean)[0];
    if (cls && defined(cls)) return { from: c.name, cls };
  }
  return null;
}

export function fieldUi(components = [], systemCss = '') {
  const defined = (c) => new RegExp(`\\.${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(systemCss);
  const keep = (attrs) => (/\bclass\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1] ?? '').split(/\s+/).filter((c) => c && defined(c));
  const found = [];
  for (const c of components) for (const mk of [c.markup, ...(c.markups ?? [])]) {
    const root = /^\s*<([a-z][\w-]*)\b([^>]*)>/i.exec(mk ?? '');
    const input = /<input\b([^>]*)>/i.exec(mk ?? '');
    if (!root || !input) continue;
    const type = (/\btype\s*=\s*["']?([\w-]+)/i.exec(input[1])?.[1] ?? 'text').toLowerCase();
    if (!/^(text|search|email|url|tel)$/.test(type)) continue;
    const ic = keep(input[1]), rc = keep(root[2]);
    const inputTag = `<input type="text" aria-label="Value"${ic.length ? ` class="${ic.join(' ')}"` : ''}>`;
    const markup = root[1].toLowerCase() === 'input' ? inputTag : `<${root[1]}${rc.length ? ` class="${rc.join(' ')}"` : ''}>${inputTag}</${root[1]}>`;
    const field = c.role === 'textbox' || /input|field|text/i.test(c.name);
    const score = (field ? 0 : 10) + (ic.length || rc.length ? 0 : 5);
    // A field none of whose classes the system styles is no field of its own: the page's default one reads better.
    if (!ic.length && !rc.length) continue;
    found.push({ score, from: c.name, markup, standIn: field ? null : /search/i.test(c.name) || type === 'search' ? 'search field' : c.name });
  }
  const best = found.sort((a, b) => a.score - b.score)[0];
  return best ? { from: best.from, markup: best.markup, ...(best.standIn ? { standIn: best.standIn } : {}) } : null;
}

// ── How to use a component: the same four sections on every page ──────────────────────────────────────────────────
// Read from what the team already writes: Figma's description and annotations, and the code's own note, where a line
// starts with the section's name (When not to use: …, or the name on its own line with the text below it); then
// contract.authored.json → components.<name>.guidance ({ whenToUse, whenNotToUse, mistakes, limitations }, a string or
// a list). A section nobody has written yet is listed as missing, so the overview can count the gaps.
export const GUIDANCE = [
  ['whenToUse', 'When to use', /^(when to use|use (it )?when|usage|quando usar)$/i],
  ['whenNotToUse', 'When not to use', /^(when not to use|do not use (it )?when|don'?t use (it )?when|avoid|quando n[ãa]o usar)$/i],
  ['mistakes', 'Common mistakes', /^(common mistakes|mistakes|common errors|erros comuns)$/i],
  ['limitations', 'Limitations', /^(limitations|limits|known limitations|limita[çc][õo]es)$/i],
];
// What a token says it is for, from the vars snapshot: a variable's description (tokenMeta, its name with or without
// /color), and a text style's (textStyleMeta), the style named "text style <its name>" as the page names it, by its
// full name or its short one (m for body/m). → (name) => its description, or ''
//
// The two sides of a text style are keyed differently: the typography snapshot lower-cases a style's name (xl/regular)
// and the descriptions keep Figma's own (XL/Regular), so a team that names its styles with capitals saw none of their
// descriptions. Both sides are lower-cased here, as the rules reading already does (build-rules.mjs).
export function tokenDescriptions(snap = {}) {
  const low = (x) => String(x).toLowerCase();
  const meta = snap.tokenMeta ?? {};
  const styles = Object.fromEntries(Object.entries(snap.textStyleMeta ?? {}).map(([k, v]) => [low(k), v]));
  const style = (s) => styles[low(s)]?.description ?? Object.entries(styles).find(([k]) => k.split('/').pop() === low(s))?.[1]?.description;
  return (n) => String((/^text style /.test(n) ? style(String(n).slice(11)) : meta[n]?.description ?? meta[`${n}/color`]?.description ?? meta[String(n).replace(/\/colou?r$/, '')]?.description) ?? '').trim();
}

// Its Do and don't: a "Do and don't" heading (Dos and don'ts, Do & don't), and a Do: or Don't: line, written as one.
const DO_HEAD = /^do'?s?\s*(?:and|&)\s*don'?t'?s?\s*:?\s*(.*)$/i;
const DO_LINE = /^(do|don'?t|do not)\s*:\s*(.+)$/i;
const doLine = (m) => `${/^do$/i.test(m[1]) ? 'Do' : "Don't"}: ${m[2].trim()}`;
// seen: what the last audit found the products doing with the component (a rule laid over it, a look-alike built by
// hand, a parent's rule overriding it), said plainly; it fills Common mistakes when the team wrote none.
// intentLayer: the component's page in the team's intent layer (intent-layer.mjs → componentIntent), its lines already
// sorted by kind. Each kind keeps the first source that wrote it (Figma, the code, the intent layer, then
// contract.authored.json) and lists every other source that wrote it too under `also`, so a component's documentation
// shows where each line came from and where two sources say it differently.
export function guidanceView({ description = '', annotations = [], note = '', authored = null, seen = [], intentLayer = null } = {}) {
  const found = {}, from = {}, link = {}, also = {};
  const add = (key, list, source, url = null) => {
    if (!list?.length) return;
    if (!found[key]?.length) { found[key] = list; from[key] = source; if (url) link[key] = url; return; }
    (also[key] ??= []).push({ from: source, text: list, ...(url ? { url } : {}) });
  };
  // One source's text, read for "When to use: …" lines and the lines under them. Its Do and don't too: a line that
  // starts with Do: or Don't: (Do not: reads as Don't:), or the lines under a "Do and don't" heading.
  const read = (texts) => {
    const out = {};
    for (const text of texts) {
      let cur = null;
      for (const raw of String(text ?? '').split(/\r?\n/)) {
        const line = raw.replace(/^\s*(?:[-*•]|#+)\s*/, '').trim();
        if (!line) { cur = null; continue; }
        const head = DO_HEAD.exec(line), one = DO_LINE.exec(head ? head[1] : line);
        if (head) { cur = 'doDont'; out.doDont ??= []; if (head[1].trim()) out.doDont.push(one ? doLine(one) : head[1].trim()); continue; }
        if (one) { (out.doDont ??= []).push(doLine(one)); cur = null; continue; }
        if (cur === 'doDont') { out.doDont.push(line); continue; }
        const m =/^([^:–—-]{3,40}?)\s*[:–—-]\s*(.*)$/.exec(line) ?? (/^[^:]{3,40}:?$/.test(line) ? [line, line.replace(/:$/, ''), ''] : null);
        const hit = m && GUIDANCE.find(([, , re]) => re.test(m[1].trim()));
        if (hit) { cur = hit[0]; out[cur] ??= []; if (m[2].trim()) out[cur].push(m[2].trim()); continue; }
        if (cur) out[cur].push(line);
      }
    }
    return out;
  };
  const figma = read([description, ...(annotations ?? []).map((a) => (typeof a === 'string' ? a : a?.label ?? a?.labelMarkdown ?? ''))]);
  const code = read([note]);
  for (const [key] of GUIDANCE) add(key, figma[key], 'Figma');
  for (const [key] of GUIDANCE) add(key, code[key], 'the code');
  if (intentLayer) {
    const where = `${intentLayer.source ?? 'the intent layer'} (${intentLayer.file ?? 'its page'})`;   // the source it came from, by its own name
    for (const [key] of GUIDANCE) add(key, (intentLayer[key] ?? []).map(String).filter(Boolean), where, intentLayer.url ?? null);
  }
  for (const [key] of GUIDANCE) {
    const v = authored?.[key];
    const list = Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v.trim() ? [v.trim()] : [];
    add(key, list, 'contract.authored.json');
  }
  if (!found.mistakes?.length && seen.length) { found.mistakes = [...new Set(seen.map(String))].slice(0, 6); from.mistakes = "the products' code, as the last audit found it"; }
  const sections = GUIDANCE.map(([key, title]) => ({ key, title, text: found[key]?.length ? found[key] : null,
    ...(found[key]?.length ? { from: from[key] } : {}), ...(link[key] ? { url: link[key] } : {}), ...(also[key] ? { also: also[key] } : {}) }));
  // Its Do and don't, apart from the four sections (an intent-layer page's is read where the page is): Figma's, the
  // code's, then contract.authored.json → guidance.doDont (a string or a list, each line Do: … or Don't: …).
  add('doDont', figma.doDont, 'Figma');
  add('doDont', code.doDont, 'the code');
  const d = authored?.doDont;
  add('doDont', (Array.isArray(d) ? d : typeof d === 'string' ? d.split(/\r?\n/) : []).map((x) => String(x).replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).map((x) => (DO_LINE.exec(x) ? doLine(DO_LINE.exec(x)) : x)), 'contract.authored.json');
  const doDont = found.doDont?.length ? { text: found.doDont, from: from.doDont, ...(also.doDont ? { also: also.doDont } : {}) } : null;
  return { sections, missing: sections.filter((x) => !x.text).map((x) => x.key), ...(doDont ? { doDont } : {}) };
}

// ── How ready a component is: stable, beta or deprecated ─────────────────────────────────────────────────────────────
// From where the team already says it: contract.authored.json → components.<name>.status, a line of Figma's description
// or annotations (Status: beta), else its code (@deprecated, @beta, @status beta). Nothing said, nothing shown: a status
// is never guessed. → { status: 'Beta', kind: 'stable' | 'beta' | 'deprecated', from } | null
const STATUS_KIND = [['deprecated', /^(deprecated|obsolete|retired|legacy)$/i], ['beta', /^(beta|alpha|experimental|preview|draft|wip|new)$/i], ['stable', /^(stable|ready|released|production|done)$/i]];
export function statusView({ description = '', annotations = [], note = '', authored = null, text = '' } = {}) {
  const pick = (word, from) => { const k = STATUS_KIND.find(([, re]) => re.test(String(word).trim())); return k ? { status: String(word).trim().replace(/^\w/, (ch) => ch.toUpperCase()).toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase()), kind: k[0], from } : null; };
  if (authored) { const r = pick(authored, 'contract.authored.json'); if (r) return r; }
  for (const t of [description, ...(annotations ?? []).map((a) => (typeof a === 'string' ? a : a?.label ?? ''))]) {
    const m = /(?:^|\n)\s*(?:status|maturity|stage)\s*[:=–—-]\s*([A-Za-z]+)/i.exec(String(t ?? ''));
    if (m) { const r = pick(m[1], 'Figma'); if (r) return r; }
  }
  for (const [t, from] of [[note, 'the code'], [text, 'the code']]) {
    const s = String(t ?? '');
    if (/@deprecated\b/.test(s)) return { status: 'Deprecated', kind: 'deprecated', from };
    const m = /@status\s+([A-Za-z]+)/.exec(s) ?? /@(beta|alpha|experimental)\b/.exec(s);
    if (m) { const r = pick(m[1], from); if (r) return r; }
  }
  return null;
}

// Whether it is being retired, and what replaces it: a release that retired it (its migration), else a status of
// deprecated said in Figma or the code, with the component a line there names to use instead ("use X instead",
// "replaced by X", @deprecated Use X), when the system has one by that name. → { from, instead } | null
export function deprecationOf({ status = null, migration = null, description = '', annotations = [], note = '', text = '', names = [] } = {}) {
  const known = new Map(names.map((n) => [String(n).toLowerCase().replace(/[^a-z0-9]/g, ''), n]));
  const find = (s) => {
    for (const re of [/\buse\s+(?:the\s+)?[`'"]?([A-Za-z][\w-]*)[`'"]?\s+instead\b/i, /\breplaced\s+by\s+(?:the\s+)?[`'"]?([A-Za-z][\w-]*)/i, /@deprecated\s+(?:use\s+)?[`'"]?([A-Za-z][\w-]*)/i, /\bsuperseded\s+by\s+(?:the\s+)?[`'"]?([A-Za-z][\w-]*)/i]) {
      const m = re.exec(String(s ?? ''));
      const hit = m && known.get(m[1].toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (hit) return hit;
    }
    return null;
  };
  const said = [description, ...(annotations ?? []).map((a) => (typeof a === 'string' ? a : a?.label ?? '')), note, text];
  if (migration) return { from: 'a release', instead: migration.toName ?? said.map(find).find(Boolean) ?? null };
  if (status?.kind === 'deprecated') return { from: status.from ?? null, instead: said.map(find).find(Boolean) ?? null };
  return null;
}

// Its test coverage, from the coverage summary the project's tests write (Istanbul's json-summary: { "<file>": { lines:
// { pct } } }): the entry for its own file. → { lines: 87.5 } | null
export function coverageOf(summary, file) {
  if (!summary || !file) return null;
  const want = String(file).replace(/^\.\//, '');
  const key = Object.keys(summary).find((k) => k !== 'total' && (k === want || k.endsWith('/' + want)));
  const pct = key ? summary[key]?.lines?.pct : null;
  return typeof pct === 'number' ? { lines: pct } : null;
}

// ── The Playground's controls for what only the code's API takes ────────────────────────────────────────────────────
// For a component its own build draws in each case (c.renders), each prop of its API that no Figma control stands for
// (selected, an alignment its code documents) is a control too, after Figma's: an on/off one as false and true, one
// with values as those values. What a prop does to behaviour only (allowEventPropagation) is not one.
// A Figma prop that stands for it without being agreed yet (size for buttonSize) names it, as its drawings are named.
// It starts where Figma's default has it. controls: Figma's, api: apiView(), figmaProps: every prop Figma gives it
// ({ name: { defaultValue } }, or their names). → [control]
export function codeControls(controls = [], api = null, figmaProps = [], connect = []) {
  const figmaDefs = Array.isArray(figmaProps) ? Object.fromEntries(figmaProps.map((n) => [cleanName(n), {}])) : Object.fromEntries(Object.entries(figmaProps ?? {}).map(([n, d]) => [cleanName(n), d ?? {}]));
  if (!api?.props?.length) return [];
  const names = api.props.map((p) => p.name), figma = controls.flatMap((k) => [k.label, k.prop].filter(Boolean));
  const out = [];
  for (const p of api.props) {
    if (BEHAVIOUR_PROP.test(p.name) || figmaPropFor(figma, p.name, names)) continue;
    // The Figma property the project's Code Connect pairs it with (size for buttonSize), else the one its name gives.
    const cc = connect.find((x) => x.code === p.name && x.kind !== 'instance' && !(x.kind === 'boolean' && !/^boolean$/.test(p.type ?? '')));
    const ccLabel = cc ? Object.keys(figmaDefs).find((k) => k.toLowerCase() === String(cc.figma).toLowerCase()) : null;
    if (cc && figma.some((f) => f.toLowerCase() === String(cc.figma).toLowerCase())) continue;   // already a Figma control
    const label = ccLabel ?? figmaPropFor(Object.keys(figmaDefs), p.name, names) ?? p.name;
    const base = { label, prop: p.name, fromCode: true, at: 1000 + out.length };
    const fig = figmaDefs[label]?.defaultValue;
    // A state (disabled, selected) starts off, wherever Figma's default variant sits: the component as it is first met.
    if (/^boolean$/.test(p.type ?? '')) out.push({ ...base, type: 'BOOLEAN', default: STATE_DEFAULT_OFF.test(String(label).replace(/\s+/g, '')) ? false : String(fig ?? p.default) === 'true' });
    else if ((p.values ?? []).length > 1) out.push({ ...base, type: 'VARIANT', default: fig != null && p.values.includes(String(fig)) ? String(fig) : p.default ?? p.values[0], options: p.values.map((v) => ({ label: v })) });
    // A text Figma has as a text prop (labelContent for label): a field, its words written where its build drew Figma's.
    else if (/^string$/.test(p.type ?? '') && figmaDefs[label]?.type === 'TEXT' && String(fig ?? '').trim()) out.push({ ...base, type: 'TEXT', default: String(fig) });
    // A text only the code has (buttonLabel): a field, its build drawing its own name as its words.
    else if (/^string$/.test(p.type ?? '') && !figmaDefs[label] && CODE_TEXT.test(p.name) && !/icon|url|src|href|image/i.test(p.name)) out.push({ ...base, type: 'TEXT', default: humanName(p.name) });
  }
  // Figma's switch that shows a part (showButton, showIcon), where the code shows it whenever its props are given
  // (buttonLabel, icon): a switch, drawn as its build draws Figma's case. Never in the code shown: giving the part's
  // props is what shows it there.
  const taken = new Set([...controls, ...out].map((k) => k.label));
  for (const [n, d] of Object.entries(figmaDefs)) {
    const part = /^(show|has|with)(.+)$/i.exec(n)?.[2];
    if (!part || d?.type !== 'BOOLEAN' || taken.has(n)) continue;
    const sq = part.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!names.some((x) => { const k = x.toLowerCase().replace(/[^a-z0-9]/g, ''); return k === sq || k.startsWith(sq); })) continue;
    out.push({ label: n, prop: n, fromCode: true, showsPart: true, at: 1000 + out.length, type: 'BOOLEAN', default: String(d.defaultValue) !== 'false' });
  }
  return out;
}
const CODE_TEXT = /(label|title|text|description|caption|heading|subtitle|message|hint|placeholder|content)$/i;
const humanName = (d) => { const w = String(d).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(); return w.charAt(0).toUpperCase() + w.slice(1); };

// ── A component's code API, as its page lists it ──────────────────────────────────────────────────────────────────────
// api: component-api.mjs apiFor(). → { file, tag?, syntax?, props: [{ name, values?, type?, default?, required? }],
// events: [names], slots: [names] } | null when the code states none. A callback prop (onChange) is listed once, as an
// event; "required" is only what the code says (a default makes a prop not required), never a guess.
export function apiView(api, file = api?.file) {
  if (!api?.file) return null;
  const events = api.events ?? [];
  const props = Object.entries(api.props ?? {}).filter(([n]) => !events.includes(n)).map(([n, f]) => ({ name: n,
    ...(f.options ? { values: f.options } : f.type ? { type: f.type } : {}), ...(f.default != null ? { default: String(f.default) } : {}), ...(typeof f.required === 'boolean' ? { required: f.required } : {}) }));
  const slots = [...(api.slots?.default ? ['default'] : []), ...(api.slots?.named ?? [])];
  if (!props.length && !events.length && !slots.length) return null;
  return { file, ...(api.tag ? { tag: api.tag, syntax: api.syntax, ...(api.framework ? { framework: api.framework } : {}), ...(api.exportName ? { exportName: api.exportName } : {}) } : {}), props, events, slots };
}

// ── Accessibility, per component: what it owes and what the last browser check found ─────────────────────────────────
// Each check of a11y-check.mjs, by the WCAG success criterion it stands for (the WCAG 2.2 checks of wcag-page.js and
// a11y-static.mjs added from wcag21.mjs).
const A11Y_WCAG_OWN = {
  contrast: '1.4.3', hovercontrast: '1.4.3', focuscontrast: '1.4.11', iconcontrast: '1.4.11', name: '4.1.2', focus: '2.4.7', ariastate: '4.1.2', keyboard: '2.1.1',
  target: '2.5.8', tabtrap: '2.1.2', tabindex: '2.4.3', escape: '2.1.1', modalescape: '2.4.3', tapcontent: '1.4.13', unannounced: '4.1.3', focusreturn: '2.4.3', heading: '1.3.1',
  spacing: '1.4.12', activate: '2.1.1', arrows: '2.1.1', zoom: '1.4.4', obscured: '2.4.11', focusthin: '2.4.13', rolecontract: '4.1.2', annotation: '4.1.2',
  reflow: '1.4.10', partrole: '1.3.1', partnotyet: '1.3.1', behaviour: '2.1.1', statefollows: '4.1.2', semantics: '4.1.2',
  statecontrast: '1.4.3', stateedge: '1.4.11', target44: '2.5.5', cvdvariant: '1.4.1',
};
// What the checks look at beyond WCAG 2.2 at A and AA (wcag21.mjs BEYOND_AA): forced colours and reduced motion are
// rows of their own, named in words, never a criterion. Mixing them into 1.4.11 and 2.4.7 said an AA criterion was
// broken where the standard asks nothing at all, which is what a team reads first and acts on.
export const A11Y_WCAG = { ...WCAG21_KIND, ...A11Y_WCAG_OWN, ...BEYOND_KIND };
// The criteria the page names, with their WCAG title and level (every WCAG 2.2 criterion at A and AA, and the AAA ones
// the checks stand for).
export const WCAG_CRITERIA = {
  ...Object.fromEntries(WCAG22.map((c) => [c.sc, [c.name, c.level]])),
  ...Object.fromEntries(BEYOND_AA.map((b) => [b.sc, [b.name, '']])),
  '2.5.5': ['Target Size (Enhanced)', 'AAA'],
  '1.3.1': ['Info and Relationships', 'A'], '1.4.3': ['Contrast (Minimum)', 'AA'], '1.4.4': ['Resize Text', 'AA'], '1.4.10': ['Reflow', 'AA'],
  '1.4.11': ['Non-text Contrast', 'AA'], '1.4.12': ['Text Spacing', 'AA'], '2.1.1': ['Keyboard', 'A'], '2.1.2': ['No Keyboard Trap', 'A'],
  '2.4.3': ['Focus Order', 'A'], '2.4.7': ['Focus Visible', 'AA'], '2.4.11': ['Focus Not Obscured (Minimum)', 'AA'],
  '2.4.13': ['Focus Appearance', 'AAA'], '2.5.8': ['Target Size (Minimum)', 'AA'], '3.3.1': ['Error Identification', 'A'], '4.1.2': ['Name, Role, Value', 'A'],
};
// The static findings (a11y-static.mjs) that belong to a component: in a file named after it (or its class), or, in a
// shared script, with its class or name in the code around the finding. → { name: [{ kind, file, line, desc, fix }] }
export function wcagStatics(findings = [], components = []) {
  const out = {};
  const kinds = new Set(['shortcut', 'timing', 'gesture', 'motionact']);
  const esc = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const words = components.map((c) => ({ name: c.name, file: new RegExp(`(?:^|[\\/._-])(?:${[c.name, c.cls].filter(Boolean).map(esc).join('|')})(?:[\\/._-]|$)`, 'i'),
    code: c.cls ? new RegExp(`[.'"\\s]${esc(c.cls)}(?![\\w-])`) : null }));
  for (const f of findings) {
    if (!kinds.has(f.kind)) continue;
    const base = String(f.file ?? '').replace(/\.[^./\\]+$/, '');
    const own = words.filter((w) => w.file.test(base));
    const hit = own.length ? own : words.filter((w) => w.code && w.code.test(f.near ?? ''));
    for (const w of hit) (out[w.name] ??= []).push({ kind: f.kind, file: f.file, line: f.line, desc: f.desc, fix: f.fix ?? '' });
  }
  return out;
}
const wcagOfLine = (line) => (/error/i.test(line) ? '3.3.1' : '4.1.2');
// "WCAG 2.1.1 Keyboard (A)": a criterion as the page names it. What is beyond A and AA carries no number, so it reads
// "Forced colours: icons, borders, states and the focus ring stay visible (beyond WCAG 2.2 at A and AA)" and nothing
// mistakes it for a criterion that failed.
export const BEYOND_LABEL = ' (beyond WCAG 2.2 at A and AA)';
export const wcagLabel = (id) => (!id ? null : !WCAG_CRITERIA[id] ? `WCAG ${id}` : /^\d/.test(String(id))
  ? `WCAG ${id} ${WCAG_CRITERIA[id][0]} (${WCAG_CRITERIA[id][1]})` : `${id}: ${WCAG_CRITERIA[id][0]}${BEYOND_LABEL}`);

// What a finding affects, in plain words, from what the check recorded: the part of the component (its label, an icon,
// a button, the whole component), what of it (its text, its focus ring, its tap area), the words on it, the state and the
// colour mode it was seen in, and the measure against what it needs. r: a11y.json's issue · cls: the component's class.
const AFFECTS = { contrast: 'Text colour', hovercontrast: 'Text colour on hover', statecontrast: 'Text colour when focused or pressed', cvdcontrast: 'Text colour for colour-blind readers', iconcontrast: 'Icon colour', focuscontrast: 'Focus ring colour', focus: 'Focus ring', target: 'Tap area', target44: 'Tap area', name: 'Name a screen reader says', semantics: 'Role', keyboard: 'Keyboard use', zoom: 'Zoomed text', reflow: 'Narrow screen', spacing: 'Text spacing', boundary: 'Edge colour', stateedge: 'Edge colour when focused or pressed' };
const TAG_WORD = { button: 'Button', a: 'Link', input: 'Field', select: 'Select', textarea: 'Text field', img: 'Image', svg: 'Icon', label: 'Label', li: 'List item', ul: 'List', h1: 'Heading', h2: 'Heading', h3: 'Heading', table: 'Table', dialog: 'Dialog' };
export function affected(r = {}, cls = null) {
  const sel = String(r.selector ?? '');
  const [own, inside] = sel.split(' in ');
  const human = (w) => String(w).replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());
  let part = '';
  const tag = /^<(\w+)>/.exec(own ?? '');
  const el = /^(\w+)?((?:\.[\w-]+)+)/.exec(own ?? '');
  if (tag) part = TAG_WORD[tag[1].toLowerCase()] ?? `<${tag[1]}>`;
  else if (el) {
    const classes = el[2].split('.').filter(Boolean);
    part = cls && classes.includes(cls) ? 'The whole component' : human(classes[0]);
  } else if (own && /^\w+$/.test(own)) part = TAG_WORD[own.toLowerCase()] ?? human(own);
  return {
    part: part || (inside ? 'A part of it' : 'The whole component'),
    what: AFFECTS[r.issue] ?? null,
    element: own && !/ with | no /.test(own) ? own.trim() : tag ? `<${tag[1]}>` : null,
    text: r.text ?? null,
    state: r.state ?? null,
    mode: r.theme ?? null,
    measured: r.contrast != null ? `${r.contrast}:1` : r.size ?? null,
    needs: r.needs != null ? `${r.needs}:1` : null,
    places: r.places ?? null,
  };
}

// name, cls: the component · role: its role word (Figma's annotation, else the authored contract) · annotations: Figma's
// notes on it · parts: its part roles ([{ layer, part }]) · exceptions: behaviours the person excused ({ id: reason }) ·
// result: the last browser check (a11y.json), or null · guide: { kind: { title(n), fix } } (a11y-check.mjs A11Y_GUIDE).
// → { role, element, expects: [{ says, wcag }], excused: [{ says, reason }], checked: null | { at, notRead?, issues: [{ kind,
// title, fix, wcag, details: [where each one is] }] } }, one issue per kind of problem, each wcag as the page names it ("WCAG 4.1.2 Name, Role, Value (A)").
// A component with no role of its own, read from its markup: its root a plain element (a span, a div, a p) that is
// nothing to press, type in or go to: no role, tabindex, href, click handler or contenteditable on it. A screen reader
// reads what it holds as it is, so "no role" is its answer, never one a person has to decide.
// → { tag } | null (no markup, or a root that is a control, a landmark or says a role)
const STATIC_TAGS = new Set(['span', 'div', 'p', 'small', 'strong', 'em', 'b', 'i']);
export function staticRole(markup) {
  // A comment's body is written as "no dash, or a dash that does not end it", never `[\s\S]*?`: inside a repeated
  // group a lazy any-character can end a comment at every `-->` in turn, and markup of many `--><!--` takes
  // exponential time to refuse.
  const m = /^\s*(?:<!--(?:[^-]|-(?!->))*-->\s*)*<([a-zA-Z][\w-]*)([^>]*)>/.exec(String(markup ?? ''));
  if (!m || !STATIC_TAGS.has(m[1].toLowerCase())) return null;
  if (/\s(role|tabindex|href|contenteditable|on[a-z]+|aria-(pressed|checked|expanded|selected|haspopup))\s*=/i.test(' ' + m[2])) return null;
  return { tag: m[1].toLowerCase() };
}
export function a11yView({ name, cls = null, role = null, roleFrom = null, annotations = [], parts = [], exceptions = {}, result = null, guide = {}, notes = [] } = {}) {
  const expects = [];
  const known = role && roleOf(role);
  // Where each row comes from: the Figma annotation that states the role, else the authored contract.
  const fromRole = roleFrom === 'figma' ? `Figma annotation Role: ${role}` : roleFrom === 'contract' ? 'contract.authored.json semantics' : 'its role';
  if (role) {
    expects.push({ says: known ? `It is ${roleMarkup(role)}.` : `It carries role="${role}".`, wcag: '4.1.2', from: fromRole });
    for (const line of roleSheetLines(role)) expects.push({ says: `It has ${line}.`, wcag: wcagOfLine(line), from: fromRole });
  }
  const b = behavioursFor(role, annotations.map((a) => (typeof a === 'string' ? { label: a } : a)), exceptions);
  for (const r of b.rows) expects.push({ says: (r.sheet ?? r.says).replace(/^\w/, (ch) => ch.toUpperCase()) + '.', wcag: r.act?.keys ? '2.1.1' : '4.1.2', from: r.from === 'Figma annotation' ? 'Figma annotation' : fromRole });
  parts.forEach((p, i) => { const line = partSheetLines([p])[0]; if (line) expects.push({ says: line.replace(/^\w/, (ch) => ch.toUpperCase()) + '.', wcag: '1.3.1', from: `Figma annotation on the "${p.layer}" layer` }); });
  const excused = b.excepted.map((x) => ({ says: x.id, reason: x.reason }));
  let checked = null;
  if (result) {
    const at = result.checkedAt ?? null;
    // Not checked, with why when the check said it (the code has no markup for it, the check ran out of time).
    const nr = (result.notRead ?? []).find((x) => String(x).split(' (')[0] === name);
    const why = nr && /\((.+)\)$/.exec(String(nr))?.[1];
    if (nr) checked = { at, notRead: true, ...(why ? { why } : {}), issues: [] };
    else {
      const mine = new RegExp(`\\.${String(cls ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
      const seen = new Set(), found = [];
      for (const r of result.issues ?? []) {
        // its own: the check named it, or the finding is on its class, or starts with its name ("stepper: …")
        const sel = String(r.selector ?? '');
        if (!(r.component === name || (!r.component && ((cls && mine.test(sel)) || sel.startsWith(`${name}: `))))) continue;
        const detail = r.contrast != null ? `${r.text ? `"${r.text}" ` : ''}${r.contrast}:1, needs ${r.needs}:1${r.theme ? ` (${r.theme})` : ''}` : String(r.selector ?? '');
        const k = r.issue + '|' + detail;
        if (seen.has(k)) continue;
        seen.add(k);
        found.push({ kind: r.issue, fix: r.fix ?? guide[r.issue]?.fix ?? '', detail, item: affected(r, cls), ...(r.rule ? { wcag: r.wcag ?? null, help: r.help } : {}) });
      }
      // One line per kind of problem: how many, where each is, the fix and the criterion once.
      const issues = [];
      for (const f of found) {
        const same = issues.find((i) => i.kind === f.kind);
        if (same) { same.details.push(f.detail); same.items.push(f.item); continue; }
        issues.push({ kind: f.kind, fix: f.fix, wcag: A11Y_WCAG[f.kind] ?? f.wcag ?? null, details: [f.detail], items: [f.item], ...(f.help ? { help: f.help } : {}) });
      }
      // An axe-core rule is said in its own words (its help line).
      for (const i of issues) i.title = guide[i.kind]?.title ? guide[i.kind].title(i.details.length) : i.help ?? i.kind;
      checked = { at, issues };
    }
  }
  for (const x of expects) x.wcag = wcagLabel(x.wcag);
  for (const x of checked?.issues ?? []) x.wcag = wcagLabel(x.wcag);
  // What the page tries on the live component: each behaviour its role and Figma's notes ask for.
  const behaviours = b.rows.map((r) => ({ id: r.id, says: r.says, act: r.act, expect: r.expect }));
  return { role: role ?? null, roleFrom, ...(known ? { element: roleMarkup(role), key: roleKey(role) } : {}), expects, excused, checked, behaviours, notes };
}

// ── Parity, per component: what agrees with Figma and what does not ────────────────────────────────────────────────
// agreed: the agreed record (agreed.mjs) · census: the last audit's census entry for it ({ compared, differ,
// notComparable, reasons }) · differences: its open differences (each { what, plain?, who?, todo? }) · controls: the
// props both sides have · unbuilt: Figma props the code does not build · ownTokens: its tokens equal to Figma.
// → { agreed: [{ what, value, since, commit }], props: [{ figma, code }], tokens: [{ figma, var }], differ, notBuilt:
// [labels], notCompared: { count, reasons: [[why, n]] } | null, counts: { agree, differ, notBuilt, notCompared } }
// A fact the record holds that an open difference names is not listed as agreeing: the record is the last agreement.
export function parityView({ name, agreed = {}, census = null, differences = [], controls = [], unbuilt = [], ownTokens = null } = {}) {
  const prefix = `${name} · `;
  const open = differences.map((d) => String(d.what ?? ''));
  const facts = Object.entries(agreed.facts ?? {})
    .filter(([k, f]) => k.startsWith(prefix) && f && f.figma !== undefined && String(f.figma) === String(f.code) && !open.some((w) => w.includes(k)))
    .map(([k, f]) => ({ what: k.slice(prefix.length), value: String(f.code), since: f.at ?? null, commit: f.commit ?? null }))
    .sort((a, b) => a.what.localeCompare(b.what));
  const props = controls.map((k) => ({ figma: k.label, code: k.prop ?? k.label }));
  const tokens = [...(ownTokens?.colors ?? []), ...(ownTokens?.sizes ?? [])].map((t) => ({ figma: t.figma, var: t.var }));
  const notCompared = census && census.notComparable ? { count: census.notComparable, reasons: Object.entries(census.reasons ?? {}) } : null;
  const notBuilt = unbuilt.map((u) => u.label ?? u);
  return { agreed: facts, props, tokens, differ: differences, notBuilt, notCompared,
    counts: { agree: facts.length + props.length + tokens.length, differ: differences.length, notBuilt: notBuilt.length, notCompared: notCompared?.count ?? 0 } };
}

// ── What the audit found on a component, split by where it belongs: a difference from Figma goes to Parity, an
// accessibility problem (a text's contrast) to Accessibility. list: [{ check, … }] → { parity: [...], a11y: [...] }
export const A11Y_CHECK = /contrast|accessib|focus|keyboard|target size|screen reader/i;
export function splitFindings(list = []) {
  return { parity: list.filter((x) => !A11Y_CHECK.test(x.check ?? '')), a11y: list.filter((x) => A11Y_CHECK.test(x.check ?? '')) };
}

// ── Parity, one table: every prop, variable and value of the component, Figma beside code ──────────────────────────
// Everything the component has, whatever the Playground shows. propsSnap: the Figma props snapshot · controls: the props
// both sides have ({ label, prop }) · unbuilt: Figma props the code does not build · codeProps: the code's own props
// (component-api, { name: { default } }) · allTokens: every CSS variable its rules use ({ var, figma }) · check: the token
// check's result (passVars, fail, skip) · agreed: the agreed record (facts, seen) · propsAt / checkedAt: when Figma's props
// were read and when the tokens were checked.
// → [{ type: 'Prop'|'Token'|'Value', figma: { name, value } | null, code: { name, value } | null,
//      status: 'match'|'differs'|'figma'|'code'|'paired', renamed?, defaultDiffers?: { figma, code }, holdsDiffers?: { figma, code }, at }], props first, then variables, then values. status figma:
// only in Figma; code: only in code; paired: both sides have it, and the token check did not compare it (why says why). at: a value's time is since both sides agreed, or when it last moved.
// A compared value and where Figma's structure capture keeps the variable that sets it on the component's frame.
const VALUE_VAR = { 'padding (left/right)': 'paddingVar.lr', 'padding (top/bottom)': 'paddingVar.tb', gap: 'gapVar', 'font size': 'fontSizeVar', 'font weight': 'fontWeightVar' };
export function parityRows({ name, propsSnap = {}, controls = [], unbuilt = [], codeProps = {}, allTokens = [], check = null, agreed = {}, propsAt = null, checkedAt = null, slotParts = [], structure = null, rootClass = null } = {}) {
  const lc = (x) => String(x ?? '').toLowerCase().replace(/[\s_-]+/g, '');
  const rows = [];
  // The code's props as the API reader gives them (a list, each with its name) or keyed by name.
  if (Array.isArray(codeProps)) codeProps = Object.fromEntries(codeProps.filter((d) => d?.name).map((d) => [d.name, d]));
  // Props: each Figma property, paired with the code prop that realizes it, then the code's own props Figma lacks.
  const fprops = propsSnap[name]?.properties ?? {};
  const say = (d) => {
    if (d.type === 'VARIANT') return `${(d.variantOptions ?? []).join(', ')} · default ${d.defaultValue}`;
    if (d.type === 'BOOLEAN') return `on or off · default ${d.defaultValue ? 'on' : 'off'}`;
    if (d.type === 'TEXT') return `text · default ${JSON.stringify(String(d.defaultValue ?? ''))}`;
    if (d.type === 'INSTANCE_SWAP') return 'a component swap';
    return String(d.type ?? '').toLowerCase();
  };
  const paired = new Set();
  const notBuilt = new Set(unbuilt.map((u) => lc(u.label ?? u)));
  // What goes inside it: in an HTML and CSS system (no code props) the markup puts any content in, so a Figma slot or
  // component swap is realized by what the markup holds; with code props, a slot by the children it takes.
  const html = !Object.keys(codeProps).length;
  for (const [key, d] of Object.entries(fprops)) {
    const label = key.split('#')[0];
    const ctl = controls.find((k) => lc(k.label) === lc(label));
    const own = ctl ? null : Object.keys(codeProps).find((n) => lc(n) === lc(label));
    // The naming conventions the props check and the contracts pair by (prop-binding.mjs), so the three agree: a value under
    // another name (showLabel → showLabels) is that prop, its name a difference; a showX that decides x is matched there.
    const conv = ctl || own ? null : conventionFor(label, d, codeProps);
    if (conv?.role === 'condition') { paired.add(lc(conv.code)); rows.push({ type: 'Prop', figma: { name: label, value: say(d) }, code: { name: conv.code, value: 'shown when it is set' }, status: 'match', at: propsAt, decides: true }); continue; }
    const codeName = ctl ? (ctl.prop ?? ctl.label) : own ?? conv?.code;
    // A Figma slot the code holds in a part of its own (the contract names it: .modal-slot): paired with that part.
    const slotFigma = Object.values(fprops).filter((x) => x.type === 'SLOT').length;
    const part = d.type === 'SLOT' && !codeName ? slotParts.find((x) => lc(x.name) === lc(label)) ?? (slotFigma === 1 && slotParts.length === 1 ? slotParts[0] : null) : null;
    if (part?.selector) { rows.push({ type: 'Prop', figma: { name: label, value: say(d) }, code: { name: part.selector, value: 'its slot' }, status: 'match', at: propsAt, slot: true }); continue; }
    const inside = !codeName && !notBuilt.has(lc(label)) && (html ? d.type === 'SLOT' || d.type === 'INSTANCE_SWAP' : d.type === 'SLOT' && 'children' in codeProps);
    if (inside) { rows.push({ type: 'Prop', figma: { name: label, value: say(d) }, code: html ? { name: 'its content', value: 'what the markup puts inside' } : { name: 'children', value: 'what it wraps' }, status: 'match', at: propsAt, slot: d.type === 'SLOT' }); continue; }
    if (codeName && !notBuilt.has(lc(label))) {
      paired.add(lc(codeName));
      const def = codeProps[codeName]?.default;
      // The same property under another name (Figma's size, the code's buttonSize) is a difference too: one name in both.
      const renamed = lc(codeName) !== lc(label);
      // So is a different default: what the component is when nobody sets it (Figma's size s, the code's m; Figma's
      // icon shown, the code's hidden). A text's default is Figma's sample words, not one the code copies: never compared.
      const bare = (v) => String(v).trim().replace(/^['"`]|['"`]$/g, '');
      const opts = (d.variantOptions ?? []).map((o) => lc(o)).sort().join(',');
      let defaultDiffers = null, codeSays = def === undefined ? '' : `default ${def}`;
      if (d.type === 'BOOLEAN' || (d.type === 'VARIANT' && opts === 'false,true')) {
        const fOn = String(d.defaultValue) === 'true';
        const cOn = def === undefined ? (/bool/i.test(String(codeProps[codeName]?.type ?? '')) ? false : undefined) : bare(def) === 'true';
        if (def === undefined && cOn === false) codeSays = 'default off'; // Vue's, when none is written
        if (cOn !== undefined && cOn !== fOn) defaultDiffers = { figma: fOn ? 'on' : 'off', code: cOn ? 'on' : 'off' };
      } else if (d.type === 'VARIANT' && def !== undefined && d.defaultValue != null && lc(bare(def)) !== lc(d.defaultValue)) defaultDiffers = { figma: String(d.defaultValue), code: bare(def) };
      // And what it may hold (prop-holds.mjs): Figma's text takes words, the code's ReactNode anything.
      const holdsDiffers = holdsDiffer(figmaHolds(d, structure?.slots?.[label]), codeProps[codeName]?.holds ?? null);
      rows.push({ type: 'Prop', figma: { name: label, value: say(d) }, code: { name: codeName, value: codeSays }, status: renamed || defaultDiffers || holdsDiffers ? 'differs' : 'match', ...(renamed ? { renamed: true } : {}), ...(defaultDiffers ? { defaultDiffers } : {}), ...(holdsDiffers ? { holdsDiffers } : {}), at: propsAt });
    } else rows.push({ type: 'Prop', figma: { name: label, value: say(d) }, code: null, status: 'figma', at: propsAt });
  }
  for (const [n, d] of Object.entries(codeProps)) {
    if (paired.has(lc(n)) || /^(on[A-Z]|class(Name)?$|style$|children$|id$|ref$|key$)/.test(n)) continue;
    rows.push({ type: 'Prop', figma: null, code: { name: n, value: d?.default === undefined ? '' : `default ${d.default}` }, status: 'code', at: propsAt });
  }
  // Variables: each CSS variable its rules use, with Figma's variable and the values in each mode, then the Figma
  // variables named after it that have no CSS variable.
  const modes = (list) => [...new Set(list.map((v) => (v.mode && v.mode !== '-' ? `${v.mode} ` : '') + (v.value ?? v.css ?? '')))].join(' · ');
  const seenVar = new Set();
  // A pair the token check found but did not compare (a variable declared in a component's own rule, injected at run
  // time, a value it cannot read as a colour) or found waiting on a library update: one row with both names, never a
  // Figma-only row beside a code-only one.
  const found = [...(check?.skip ?? []), ...(check?.newSkip ?? []), ...(check?.pendingFigmaSync ?? []).map((v) => ({ ...v, pending: true }))].filter((v) => v.cssVar && v.token);
  const pairedTokens = new Set();
  for (const t of allTokens) {
    if (!t?.var || seenVar.has(t.var)) continue;
    seenVar.add(t.var);
    const pass = (check?.passVars ?? []).filter((v) => v.cssVar === t.var);
    const fail = (check?.fail ?? []).filter((v) => v.cssVar === t.var);
    const other = !t.figma && !pass.length && !fail.length ? found.filter((v) => v.cssVar.toLowerCase() === t.var.toLowerCase()) : [];
    if (other.length) {
      for (const v of other) pairedTokens.add(v.token);
      const figmaName = String(other[0].token).replace(/\/color$/, '');
      const pending = other.filter((v) => v.pending);
      if (pending.length) rows.push({ type: 'Token', figma: { name: figmaName, value: modes(pending.map((v) => ({ mode: v.mode, value: v.consumerFigma }))) }, code: { name: t.var, value: modes(pending.map((v) => ({ mode: v.mode, value: v.css }))) }, status: 'differs', at: checkedAt, why: 'the code has the library\'s newer value; this file has not taken the library update' });
      else rows.push({ type: 'Token', figma: { name: figmaName, value: '' }, code: { name: t.var, value: '' }, status: 'paired', at: checkedAt, why: other[0].reason ?? null });
      continue;
    }
    if (!t.figma && !pass.length && !fail.length) { rows.push({ type: 'Token', figma: null, code: { name: t.var, value: '' }, status: 'code', at: checkedAt }); continue; }
    const figmaName = t.figma ?? String((pass[0] ?? fail[0]).token ?? '').replace(/\/color$/, '');
    if (fail.length) rows.push({ type: 'Token', figma: { name: figmaName, value: [...new Set(fail.map((v) => (v.mode && v.mode !== '-' ? `${v.mode} ` : '') + (v.figma ?? v.value ?? '')))].join(' · ') }, code: { name: t.var, value: [...new Set(fail.map((v) => (v.mode && v.mode !== '-' ? `${v.mode} ` : '') + (v.css ?? 'not declared')))].join(' · ') }, status: 'differs', at: checkedAt });
    else rows.push({ type: 'Token', figma: { name: figmaName, value: modes(pass) }, code: { name: t.var, value: modes(pass) }, status: pass.length ? 'match' : 'differs', at: checkedAt });
  }
  const prefix = lc(name);
  const figmaOnly = new Map();
  for (const sk of check?.skip ?? []) {
    const tok = String(sk.token ?? '');
    if (lc(tok.split('/')[0]) !== prefix || figmaOnly.has(tok) || pairedTokens.has(tok)) continue;
    figmaOnly.set(tok, { type: 'Token', figma: { name: tok, value: '' }, code: null, status: 'figma', at: checkedAt, why: sk.reason ?? null });
  }
  rows.push(...figmaOnly.values());
  // Values: every value the audit compares (height, padding, font size, a state's opacity), each with when it last held.
  const pre = `${name} · `;
  for (const [k, f] of Object.entries(agreed.seen ?? {}).filter(([k]) => k.startsWith(pre)).sort(([a], [b]) => a.localeCompare(b))) {
    const moves = f.moves ?? [];
    const at = f.same ? (agreed.facts?.[k]?.at ?? moves.at(-1)?.at ?? null) : (moves.at(-1)?.at ?? null);
    // Where it is: these values are the component's own, on its outer frame (its root element in the code); in Figma,
    // the variable that sets it when the capture read one ("a fixed value" when it read none).
    const prop = k.slice(pre.length), vk = VALUE_VAR[prop];
    const fv = vk && structure ? vk.split('.').reduce((o, x) => (o == null ? o : o[x]), structure) : undefined;
    const fWhere = 'Outer frame' + (fv === undefined ? '' : fv ? ` · ${fv}` : ' · a fixed value');
    rows.push({ type: 'Value', figma: { name: prop, value: String(f.figma ?? ''), where: fWhere }, code: { name: prop, value: String(f.code ?? ''), where: rootClass ? `Root element · .${rootClass}` : 'Root element' }, status: f.same ? 'match' : 'differs', at });
  }
  return rows;
}

// ── How a product brings the component in ─────────────────────────────────────────────────────────────────────────
// tag, syntax: component-api.mjs callName · file: its path from the project root · text: its source · pkg: { name, dir }
// of the package the file belongs to, when it is not the project itself · template: ds-config controlCenter.importFrom
// ("@/components/{path}", {path} the file's path from src/ or the package, {name} its tag).
// → { line, from } | null. A Vue or Svelte file is a default import; a React one is named unless only a default export
// gives it. Without a template: the package's name and path, else @/ and the path under src/, else ./ and the path.
export function importOf({ tag, syntax, file, text = '', pkg = null, template = null, exportName = null } = {}) {
  if (!tag || !file || syntax === 'html') return null;
  const ext = (file.match(/\.[^./]+$/) ?? [''])[0];
  const keepExt = /^\.(vue|svelte)$/.test(ext);
  const strip = (p) => (keepExt ? p : p.slice(0, p.length - ext.length));
  let from;
  const underSrc = file.match(/(?:^|\/)src\/(.+)$/);
  if (template) from = template.replace('{path}', strip(underSrc ? underSrc[1] : file)).replace('{name}', tag);
  else if (pkg?.name && pkg.dir && slashed(file).startsWith(slashed(pkg.dir) + '/')) from = `${pkg.name}/${strip(file.slice(pkg.dir.length + 1)).replace(/^src\//, '')}`;
  else if (underSrc) from = `@/${strip(underSrc[1])}`;
  else from = `./${strip(file)}`;
  // An Angular component is brought in by its class, never by its selector.
  if (syntax === 'angular') return exportName ? { line: `import { ${exportName} } from '${from}';`, from } : null;
  const named = syntax === 'jsx' && new RegExp(`export\\s+(?:function|const|let|class)\\s+${tag}\\b`).test(text);
  return { line: named ? `import { ${tag} } from '${from}';` : `import ${tag} from '${from}';`, from };
}

// How a product brings in a system whose components are CSS classes (no module to import): its stylesheet, by the name
// the package gives it. file: the stylesheet's path from the project root · pkg: { name, dir, exports } of the package
// it belongs to (the root's own counts). → { line, from, css: true } | null. The package's exports name it when they map
// a path to the file (@acme/ds/theme.css), else the package's name and the path, else the path itself.
export function stylesheetImport({ file, pkg = null } = {}) {
  if (!file) return null;
  const rel = String(file).replace(/^\.\//, '');
  const inPkg = pkg?.name ? (pkg.dir && pkg.dir !== '.' ? (rel.startsWith(pkg.dir + '/') ? rel.slice(pkg.dir.length + 1) : null) : rel) : null;
  let from;
  if (inPkg != null) {
    const ex = pkg.exports && typeof pkg.exports === 'object' ? Object.entries(pkg.exports).find(([, v]) => typeof v === 'string' && v.replace(/^\.\//, '') === inPkg) : null;
    from = ex ? `${pkg.name}/${ex[0].replace(/^\.\//, '')}` : `${pkg.name}/${inPkg}`;
  } else from = `./${rel}`;
  return { line: `@import '${from}';`, from, css: true };
}

// The functions of the system's own script that build or drive a component: those whose body names its class as a
// class (a '.toast' or 'toast' string, classList, className, class="…") and whose own name shares a word with the
// component's (showToast for toast, createSegmentedControl for segmentedControl), never one that only uses it inside
// something else. text: the script · cls: the component's class · name: the component's name.
// → [{ name, args, exported }] in the order the script has them. exported: the script is a module that exports it.
export function scriptUses({ text = '', cls = '', name = '' } = {}) {
  const words = (w) => String(w).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter((x) => x.length >= 4);
  const own = words(name || cls);
  const c = String(cls).replace(/^[.#]/, '');
  if (!c || /^#/.test(cls)) return [];
  const e = c.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  const names = new RegExp(`(['"\`])\\.?${e}\\1|classList\\.\\w+\\(\\s*['"\`]${e}['"\`]|class(?:Name)?\\s*=\\s*['"\`][^'"\`]*\\b${e}\\b|['"\`][^'"\`\\n]*\\.${e}(?![\\w-])[^'"\`\\n]*['"\`]`);
  const t = String(text), fns = [...t.matchAll(/^(export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)\s*\{/gm)];
  return fns.map((m, i) => ({ name: m[2], args: m[3].replace(/\s+/g, ' ').trim(), exported: !!m[1] || new RegExp(`export\\s*\\{[^}]*\\b${m[2]}\\b`).test(t), body: t.slice(m.index, i + 1 < fns.length ? fns[i + 1].index : t.length) }))
    .filter((f) => words(f.name).some((w) => own.includes(w)) && names.test(f.body.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''))).map(({ name: n, args, exported }) => ({ name: n, args, exported }));
}

// The system's components a component is built with: those whose class its markup holds (HTML), or that its own file
// uses (a tag, an import). Itself and its own parts never count. names: [{ name, cls }].
// tags: { name: [the tag its own file gives it (HbBadge for a Figma badge)] }, so a prefixed tag is known as well.
export function nestedComponents({ name, cls = null, markup = '', text = '', names = [], tags = {}, files = {} } = {}) {
  let classes = new Set([...String(markup).matchAll(/class\s*=\s*["']([^"']*)["']/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean));
  // Markup its Vue build drew (scoped: data-v-…): a component nested in it is an element that carries its own scope and
  // the parent's, and the classes on that root name it; a class the parent's own elements have (secondary) names nothing.
  const own = /^\s*<[a-z][^>]*?\s(data-v-[\w]+)/i.exec(String(markup))?.[1];
  if (own) {
    classes = new Set();
    for (const m of String(markup).matchAll(/<[a-z][^>]*>/gi)) {
      const scopes = [...m[0].matchAll(/\s(data-v-[\w]+)/g)].map((x) => x[1]);
      if (!scopes.includes(own) || !scopes.some((x) => x !== own)) continue;
      for (const k of (/class\s*=\s*["']([^"']*)["']/.exec(m[0])?.[1] ?? '').split(/\s+/)) if (k) classes.add(k);
    }
  }
  const out = [];
  for (const o of names) {
    if (o.name === name || (cls && o.cls === cls)) continue;
    const inMarkup = o.cls && classes.has(o.cls) && !(cls && o.cls.startsWith(cls + '-') || cls && o.cls.startsWith(cls + '__'));
    const tagNames = [o.name.replace(/(^|[-_/\s]+)(\w)/g, (m, s2, ch) => ch.toUpperCase()), ...(tags[o.name] ?? [])].filter((x) => /^[A-Za-z][\w-]*$/.test(x));
    // Its tag (<ButtonSecondary>, <button-secondary>), or an import that binds it by name or brings in its own file
    // (…/buttons/Secondary), each on one import line: a file named Secondary.vue is never every Secondary in the code.
    // Kebab only for a name of two words or more: <button> is the browser's own element, never the Button component.
    const kebab = (x) => { const k = x.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(); return k.includes('-') ? k : x; };
    const fileTail = files[o.name] ? String(files[o.name]).replace(/\\/g, '/').replace(/\.\w+$/, '').split('/').slice(-2).join('/') : null;
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const inText = text && (tagNames.some((tagName) => new RegExp(`<(${esc(tagName)}|${esc(kebab(tagName))})(?![\\w-])|import\\s+(\\{[^}\\n]*\\b${esc(tagName)}\\b[^}\\n]*\\}|${esc(tagName)})\\s+from`).test(text))
      || (fileTail && new RegExp(`from\\s+['"][^'"\\n]*/${esc(fileTail)}(\\.\\w+)?['"]|import\\(\\s*['"\`][^'"\`\\n]*/${esc(fileTail)}(\\.\\w+)?['"\`]`).test(text)));
    if (inMarkup || inText) out.push(o.name);
  }
  return out;
}


// A page for some components only (--component X --control-center): the ones asked for, as named in any case or
// spacing, and every component they nest, each nested one followed in turn. nestsOf(c, names) → the names c nests.
// → { components, codeOnly, scope: { asked, nested, missing } }, in the page's own order.
export function scopeView(components = [], asked = [], nestsOf = () => []) {
  const squash = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const byName = new Map(components.map((c) => [squash(c.name), c]));
  const names = components.map((c) => ({ name: c.name, cls: c.cls }));
  const found = [], missing = [];
  for (const a of asked) { const c = byName.get(squash(a)) ?? components.find((x) => x.cls && squash(x.cls) === squash(a)); if (c) found.push(c.name); else missing.push(String(a)); }
  const keep = new Set(found), queue = [...found];
  while (queue.length) {
    const c = byName.get(squash(queue.shift()));
    for (const n of c ? nestsOf(c, names) : []) if (!keep.has(n)) { keep.add(n); queue.push(n); }
  }
  const kept = components.filter((c) => keep.has(c.name));
  return { components: kept, codeOnly: kept.filter((c) => c.codeOnly).length, scope: { asked: [...new Set(found)], nested: kept.map((c) => c.name).filter((n) => !found.includes(n)), missing } };
}

// ── Motion: the system's durations and easings, what it does for less motion, and how Figma's prototype moves ──
// cssText: the system's CSS. figmaVars: the vars snapshot (its motion or animation variables, { name: value }), named
// to a CSS variable by ds-config.json figma.motion.explicit, else the raw naming convention. files: [{ file, text }],
// to say where the system answers a request for less motion. transitions: [{ component, change, trigger, ms, easing,
// code }], Figma's prototype read for each component (motion-parity.mjs).
// → { durations: [{ figma, var, value, ms }], easings: [{ figma, var, value, bezier }], reduced, transitions } | null
const EASE_RE = /^(cubic-bezier\([^)]*\)|steps\([^)]*\)|linear\([^)]*\)|linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end)$/i;
export async function motionTokens(cssText = '', { figmaVars = {}, cfg = {}, files = [], transitions = [] } = {}) {
  const { timeMs, bezierOf, sameValue, sameEasing } = await import('./css-values.mjs');
  const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
  const text = String(cssText).replace(/\/\*[\s\S]*?\*\//g, '');
  // Each custom property once, the first time it is declared (the base mode), an alias followed to its value.
  const decl = new Map();
  for (const m of text.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+?)\s*(?:!important\s*)?(?=;|})/g)) if (!decl.has(m[1])) decl.set(m[1], m[2].trim());
  const resolve = (v, n = 0) => { const a = /^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/.exec(v); return a && n < 5 && decl.has(a[1]) ? resolve(decl.get(a[1]), n + 1) : v; };
  // Figma's motion variables, each with the CSS variable it is written as.
  const figma = figmaVars.motion && Object.keys(figmaVars.motion).length ? figmaVars.motion : figmaVars.animation ?? {};
  const spec = resolveNamingSpec(cfg), explicit = cfg.figma?.motion?.explicit ?? {};
  const figmaOf = new Map();
  for (const [name, value] of Object.entries(figma)) {
    if (name.startsWith('_') || value == null) continue;
    const cssVar = explicit[name] ?? tokenToVar(name, spec, { raw: true });
    if (cssVar) figmaOf.set(cssVar, { name, value: String(value) });
  }
  const durations = [], easings = [];
  for (const [cssVar, raw] of decl) {
    const value = resolve(raw);
    const f = figmaOf.get(cssVar);
    // Named as Figma when its variable has the same value; a value Figma gives otherwise is the token check's to say.
    const same = (kind) => f && (kind === 'time' ? sameValue(f.value, value, 'time') : sameEasing(f.value, value) ?? f.value.replace(/\s+/g, '') === value.replace(/\s+/g, ''));
    const ms = timeMs(value);
    if (ms != null) durations.push({ figma: same('time') ? f.name : null, var: cssVar, value, ms });
    else if (EASE_RE.test(value)) easings.push({ figma: same('ease') ? f.name : null, var: cssVar, value, bezier: bezierOf(value) });
  }
  durations.sort((a, b) => a.ms - b.ms || !!b.figma - !!a.figma || a.var.localeCompare(b.var));
  // Where the system ends its motion for a person who asks for less (prefers-reduced-motion), and what it ends.
  let reduced = null;
  for (const { file, text: t } of files) {
    const at = String(t ?? '').search(/@media[^{]*prefers-reduced-motion\s*:\s*reduce/);
    if (at < 0) continue;
    const block = String(t).slice(at, at + 600);
    reduced = { at: `${file}:${String(t).slice(0, at).split('\n').length}`, ends: ['animation', 'transition'].filter((k) => new RegExp(`${k}(-duration)?\\s*:`).test(block)) };
    break;
  }
  if (!durations.length && !easings.length && !transitions.length) return null;
  // Each Figma motion variable by the CSS variable it is written as, for what reads its description (tokenPurposes).
  return { durations, easings, reduced, transitions, figmaHas: figmaOf.size > 0, figmaNames: Object.fromEntries([...figmaOf].map(([v, f]) => [v, f.name])) };
}

// The motion the code has and Figma has none of: one row of the system's To do, for whoever keeps Figma, since
// nothing compares the system's motion with Figma until Figma has its variables. m: motionTokens(…).
// → [{ kind, type, who, say, todo }], none when Figma has motion variables or the code has no motion.
export function motionTodos(m, components = []) {
  if (!m || m.figmaHas) return [];
  const d = m.durations ?? [], e = m.easings ?? [];
  if (!d.length && !e.length) return [];
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  // Each token goes to the component it is named after (--modal-duration: modal), the longest name that fits; the rest
  // stay with the system.
  const sqz = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const names = components.map(String).filter((c) => sqz(c).length >= 3).sort((a, b) => sqz(b).length - sqz(a).length);
  const owner = (t) => names.find((c) => sqz(t.var).includes(sqz(c))) ?? null;
  const groups = new Map();
  for (const [kind, t] of [...d.map((t) => ['d', t]), ...e.map((t) => ['e', t])]) { const o = owner(t); if (!groups.has(o)) groups.set(o, { d: [], e: [] }); groups.get(o)[kind].push(t); }
  return [...groups].map(([component, g]) => {
    const list = [...g.d, ...g.e].map((t) => `${t.var} ${t.value}`);
    const what = [g.d.length ? n(g.d.length, 'duration', 'durations') : '', g.e.length ? n(g.e.length, 'easing', 'easings') : ''].filter(Boolean).join(' and ');
    return { kind: 'Motion variables', type: 'Motion, variables', who: 'figma', ...(component ? { component, vars: list } : {}),
      say: `Figma has no motion variables, while the code has ${what}${component ? ` for ${component}` : ''} (${list.slice(0, 6).join(', ')}${list.length > 6 ? `, and ${list.length - 6} more` : ''}). Nothing compares ${component ? 'its' : "the system's"} motion with Figma until Figma has them.`,
      todo: 'Add them in Figma to a variable collection named Motion: each duration a number in milliseconds, each easing its curve as text (cubic-bezier(…) or ease-out), named as the code names them. The next refresh of the Figma data reads them, and the motion page names each one.' };
  });
}

// Every variable Figma has (the captured snapshot), for the control center's Tokens page: each with its Figma name, the
// code's variable when the code declares it, its type (colour, typography, spacing, radius, motion, shadow, number,
// boolean, text), its collection when the capture kept it, and its value in each mode Figma gives it.
// vars: the Figma variables snapshot; css: the system's own CSS (to know which variables the code declares).
// → [{ figma, var, type, collection, modes: [label], values: [value], aliases?: [the token each mode points at, or null] }]
// A motion token's value as CSS writes it: an easing as cubic-bezier(…), a timing in milliseconds. An easing a capture
// could only write as "[object Object]" is read from design.json (design: figma-cli's snapshot) when it holds it.
function motionShown(t, m, v, design) {
  let x = v;
  if (x === '[object Object]' && design) {
    for (const c of design.variables ?? []) if (c.name === t.collection) for (const dv of c.variables ?? []) if (dv.name === t.name) x = dv.values?.[m] ?? x;
  }
  if (x && typeof x === 'object') { const b = x.easingFunctionCubicBezier ?? x; if (['x1', 'y1', 'x2', 'y2'].every((k) => typeof b[k] === 'number')) return `cubic-bezier(${[b.x1, b.y1, b.x2, b.y2].map((n) => Math.round(n * 100) / 100).join(', ')})`; return /LINEAR/i.test(x.type ?? '') ? 'linear' : null; }
  if (t.kind === 'TIMING' && x != null && /^-?[\d.]+$/.test(String(x))) return Math.round(Number(x) * 1000) + 'ms';
  return x === '[object Object]' ? null : x;
}
// What a token styles, from its name, else from its value: the rules every token list here sorts by.
export function tokenKind(n, value, kind) {
  if (kind) return kind;
  const s = String(n).toLowerCase();
  if (/typography|font|lineheight|letterspacing|textcase|texttransform/.test(s)) return 'typography';
  if (/radius|radii|corner/.test(s)) return 'radius';
  if (/spacing|gap|padding|margin|inset/.test(s)) return 'spacing';
  if (/duration|delay|easing|timingfunction|timmingfunction|transition|motion/.test(s)) return 'motion';
  if (/^#[0-9a-f]{3,8}$/i.test(String(value)) || /^rgba?\(/i.test(String(value))) return 'colour';
  return 'number';
}
// A code token's name is written with dashes (--line-height, --space-m) and its colour in any CSS form: the same rules,
// read for that.
const codeTokenKind = (n, value) => {
  const s = String(n).toLowerCase(), v = String(value).trim();
  if (/line-height|letter-spacing|font/.test(s)) return 'typography';
  if (/(^|-)space(-|$)/.test(s)) return 'spacing';
  if (/shadow|elevation/.test(s)) return 'shadow';
  if (/border|stroke|outline/.test(s) && !/radius/.test(s)) return 'border';
  if (/^(hsla?|oklch|oklab|color|hwb|lab|lch)\(|^transparent$/i.test(v)) return 'colour';
  return tokenKind(n, v);
};

// A system read from its code alone: every custom property its token files declare at their root, in each mode the
// project sets (its :root, a mode's class or attribute, a media query), as the Tokens page lists Figma's variables,
// so the page and its downloads are the same with or without Figma. A token that is only another's var() points at
// it, as an alias does. Each is in the collection of the file it is declared in, never one made up.
// sources: [{ file, text }] · modes: [{ name, snapshotKey, cssSelector }] → the same rows allVariables gives
export function codeVariables(sources = [], modes = [], readRoot) {
  const list = modes.length ? modes : [{ name: 'Value', snapshotKey: 'value', cssSelector: 'root' }];
  const per = list.map((m) => readRoot(sources, m));
  const names = [...new Set(per.flatMap((v) => [...v.keys()]))];
  // An alias styles what it points at: its kind is read from the value at the end of its chain.
  const ends = (v, seen = new Set()) => { const x = String(per.map((m) => m.get(v)).find(Boolean)?.value ?? '').trim(); const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(x); return m && !seen.has(m[1]) && names.includes(m[1]) ? ends(m[1], seen.add(v)) : { v, x }; };
  return names.map((v) => {
    const at = per.map((m) => m.get(v) ?? null);
    const first = at.find(Boolean);
    const raw = at.map((x) => (x ? String(x.value).trim() : null));
    const aliases = raw.map((x) => { const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(x ?? ''); return m && names.includes(m[1]) ? m[1].slice(2) : null; });
    // Each mode's value as that mode resolves it, as Figma's variables come: the alias beside it says where it is from.
    const resolved = (x, i, seen = new Set()) => { const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(x ?? ''); if (!m || seen.has(m[1])) return x; seen.add(m[1]); const t = per[i].get(m[1]) ?? per.map((p) => p.get(m[1])).find(Boolean); return t ? resolved(String(t.value).trim(), i, seen) : x; };
    const values = raw.map((x, i) => resolved(x, i));
    return { figma: v.slice(2), var: v, type: (() => { const e = ends(v); return codeTokenKind(e.v === v ? v : `${v} ${e.v}`, e.x); })(), collection: String(first?.file ?? '').split('/').pop() || null,
      modes: list.map((m) => m.name ?? m.snapshotKey), values, ...(aliases.some(Boolean) ? { aliases } : {}), fromCode: true };
  });
}

export function allVariables(vars = {}, css = '', design = null) {
  const declared = new Set((String(css).match(/--[\w-]+(?=\s*:)/g) ?? []));
  const codeVar = (n) => { const v = '--' + String(n).replace(/[/\s]+/g, '-'); return declared.has(v) ? v : null; };
  // Figma's own tokens, as the capture kept them (figmaTokens): each in its collection, every mode of it, its aliases.
  // What it styles: Figma's scope first, then its name, then the kind of its value.
  if ((vars.figmaTokens?.tokens ?? []).length) {
    const SCOPE = [[/CORNER_RADIUS/, 'radius'], [/FONT_|LINE_HEIGHT|LETTER_SPACING|PARAGRAPH/, 'typography'], [/EFFECT_/, 'shadow'], [/STROKE_/, 'border'], [/OPACITY/, 'opacity'], [/GAP/, 'spacing'], [/WIDTH_HEIGHT/, 'size'], [/FILL|COLOR/, 'colour'], [/TEXT_CONTENT/, 'text']];
    const KIND = { COLOR: 'colour', FLOAT: 'number', STRING: 'text', BOOLEAN: 'boolean' };
    const named = (n) => { const s = String(n).toLowerCase(), parts = s.split(/[/\s]+/); return parts.some((p) => p === 'type' || p.includes('typography') || /^font/.test(p)) ? 'typography' : /radius|radii|corner/.test(s) ? 'radius' : /shadow|elevation/.test(s) ? 'shadow' : /border|stroke|outline/.test(s) ? 'border' : /duration|delay|easing|timingfunction|timmingfunction|transition|motion/.test(s) ? 'motion' : /spacing|gap|padding|margin|inset/.test(s) ? 'spacing' : null; };
    const modesOf = new Map(vars.figmaTokens.collections.map((c) => [c.name, c.modes]));
    return vars.figmaTokens.tokens.map((t) => {
      const scope = (t.scopes ?? []).join(' '), byScope = SCOPE.find(([re]) => re.test(scope))?.[1];
      const type = /motion/i.test(t.collection ?? '') ? 'motion' : byScope ?? named(t.name) ?? KIND[t.kind] ?? 'number';
      const modes = modesOf.get(t.collection) ?? Object.keys(t.values ?? {});
      return { figma: t.name, var: codeVar(t.name), type, collection: t.collection, modes, values: modes.map((m) => (t.kind === 'EASING' || t.kind === 'TIMING' ? motionShown(t, m, t.values?.[m] ?? null, design) : t.values?.[m] ?? null)), ...(t.aliases ? { aliases: modes.map((m) => t.aliases[m] ?? null) } : {}), ...(t.description ? { description: t.description } : {}) };
    });
  }
  const of = vars._collections?.of ?? {};
  const mv = vars.modeVariants ?? {};
  const label = (k, modes) => modes.find((m) => m.snapshotKey === k)?.name ?? k.charAt(0).toUpperCase() + k.slice(1);
  const typeOf = tokenKind;
  const out = [], seen = new Set();
  // Its name decides first: a border or a shadow is under its own chip whatever its value is (a colour, a width).
  // A part named type or typography (or a font's) is typography, a colour among them included.
  const byName = (n, type) => {
    const s = String(n).toLowerCase(), parts = s.split(/[/\s]+/);
    if (parts.some((p) => p === 'type' || p.includes('typography') || /^font/.test(p))) return 'typography';
    return /radius|radii|corner/.test(s) ? 'radius' : /shadow|elevation/.test(s) ? 'shadow' : /border|stroke|outline/.test(s) ? 'border' : type;
  };
  const push = (n, type, modes, values, collection, aliases) => {
    if (seen.has(n)) return; seen.add(n);
    type = byName(n, type);
    const description = vars.tokenMeta?.[n]?.description || '';
    out.push({ figma: n, var: codeVar(n), type, collection: of[n] ?? collection ?? null, modes, values, ...(aliases && aliases.some(Boolean) ? { aliases } : {}), ...(description ? { description } : {}) });
  };
  // The token another points at (its first step), in a mode: a colour's per mode, any other's when the capture kept it.
  const other = vars.otherAliases ?? {};
  const firstOf = (chain) => (Array.isArray(chain) ? chain[0] : chain) ?? null;
  // A variable whose value changes with a collection's modes: its value in each (Breakpoint, Theme…).
  const varying = (n) => { for (const [c, d] of Object.entries(mv)) if (d.vars?.[n]) return { c, d }; return null; };
  // Its collection only as Figma's data names it, never guessed: one that does not change takes its collection's modes
  // (the same value in each) when the capture kept which collection it is in; else it is in none yet.
  const moded = (n, type, base) => {
    const v = varying(n);
    const own = firstOf(other[n]);
    if (!v && of[n] && mv[of[n]]) { const ms = mv[of[n]].modes ?? []; return push(n, type, ms.map((m) => m.name), ms.map(() => base), of[n], ms.map(() => own)); }
    if (!v) return push(n, type, ['Value'], [base], of[n] ?? null, [own]);
    const keys = (v.d.modes ?? []).map((m) => m.snapshotKey);
    push(n, type, keys.map((k) => label(k, v.d.modes)), keys.map((k) => v.d.vars[n].values?.[k] ?? base), v.c, keys.map((k) => v.d.vars[n].aliases?.[k] ?? own));
  };
  // Colours: every one in each colour mode (Light, Dark), the colour collection's.
  const cm = Object.keys(vars.color ?? {});
  const named = vars._collections?.colorModes ?? [];
  const colourModes = cm.map((k) => named.find((x) => String(x).toLowerCase() === k.toLowerCase()) ?? k.charAt(0).toUpperCase() + k.slice(1));
  const names = new Set(cm.flatMap((k) => Object.keys(vars.color[k] ?? {})));
  for (const n of names) push(n, 'colour', colourModes, cm.map((k) => vars.color[k]?.[n] ?? ''), vars._collections?.color ?? null, cm.map((k) => firstOf(vars.aliases?.[k]?.[n])));
  // Motion is a collection of its own in Figma (one value each); effect styles are styles, in no collection: not listed.
  for (const [n, v] of Object.entries(vars.motion ?? {})) push(n, 'motion', ['Value'], [v], of[n] ?? null, [firstOf(other[n])]);
  for (const [n, v] of Object.entries(vars.booleans ?? {})) moded(n, 'boolean', v);
  for (const [n, v] of Object.entries(vars.strings ?? {})) moded(n, 'text', v);
  for (const [n, v] of Object.entries(vars.sizing ?? {})) moded(n, typeOf(n, v), v);
  // Those that change with a mode and are in none of the above.
  for (const d of Object.values(mv)) for (const [n, x] of Object.entries(d.vars ?? {})) if (!seen.has(n)) moded(n, x.kind === 'boolean' ? 'boolean' : x.kind === 'string' ? 'text' : x.kind === 'color' ? 'colour' : typeOf(n, Object.values(x.values ?? {})[0]), Object.values(x.values ?? {})[0]);
  return out;
}
