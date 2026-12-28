// usage-details.mjs - what a product makes without the system, and which of a component's options it uses, read from the
// same page the Usage counts come from (a page, a Vue or Angular file, JSX, a Lit element: whatever puts a class on an
// element, class-use.mjs).
//
//   outsideIn(text, { system, known })   the pieces a product drew itself → [{ name, places: [{ line, says }] }]
//     A class of its own that gives an element a look of its own, two of a background, a border, rounded corners and a
//     shadow, on an element that holds none of the system's classes. A class that only places things (a width, a gap, a
//     flex row) is layout, never a piece; one beside a system class dresses that component, which Changed by says.
//   optionUses(text, components)         → { component: [{ option, on, off, unread }] }
//     Each option the code writes as a class or as a part inside, counted over every place the component is used. One
//     the page decides as it runs (a class or a part written by an expression) is unread, never guessed. States (hover,
//     selected, disabled) are left out: a person makes them, not the product.
//   tokenValues(text) → Map(token → its values)   what a text gives each custom property, spaces and case aside
//   tokensChangedIn(text, system)        → { token: [{ line, from, to }] }
//     A token of the system a product gives another value of its own: in a style, a style object, or by script. One given
//     the value the system already gives it is no change. to: '' when the value is worked out as the page runs.
//   screenDetaches(screens, { productOf }) → [{ name, product, screen, id, at, library }] | null when no screen was read
//     for them (screen-layout.mjs reads them since the Usage page shows them).
//
// Pure: nothing is read or written here.
import { classUsePlaces, usedClasses } from './class-use.mjs';
import { styleOnly, scriptStyles } from './a11y-static.mjs';
import { saysAt } from './usage-history.mjs';

const lineOf = (t, at) => { let n = 1; for (let i = t.indexOf('\n'); i >= 0 && i < at; i = t.indexOf('\n', i + 1)) n++; return n; };
const LOOK = [/^background(-color|-image)?$/, /^border(-(top|right|bottom|left|color|style|width))?$/, /^border-radius$/, /^box-shadow$/];
// Which of the four some declarations give an element, [[property, value]] → their places in that list. One set to
// nothing (a button's own border taken off) gives none.
const NOTHING = /^(none|0|0px|transparent|inherit|initial|unset|revert)(\s*!important)?$/i;
export const looksOf = (decls) => LOOK.flatMap((re, i) => (decls.some(([p, v]) => re.test(p) && !NOTHING.test(String(v).trim())) ? [i] : []));

// The opening tag a class sits in, and what is inside its element. Read over quotes joined with +. null: no tag there
// (a class given by script), so nothing about the element can be read. inside: null when its end is not found.
export function elementAt(text, at) {
  const lt = text.lastIndexOf('<', at), m = lt >= 0 && at - lt < 1200 ? /^<([a-zA-Z][\w.-]*)/.exec(text.slice(lt, lt + 80)) : null;
  if (!m) return null;
  let end = at;   // the > that ends the tag, never one inside a value
  const before = text.slice(lt, at).replace(/\\?"[^"]*"|\\?'[^']*'/g, '');
  let quote = /["'`]/.exec(before.replace(/=>/g, ''))?.[0] ?? '';
  for (; end < text.length && end - lt < 4000; end++) { const c = text[end]; if (quote) { if (c === quote) quote = ''; } else if (c === '"') quote = c; else if (c === '>' && text[end - 1] !== '=') break; }
  if (text[end] !== '>') return null;
  const open = text.slice(lt, end + 1);
  if (/\/>$/.test(open) || /^(input|img|br|hr|use)$/i.test(m[1])) return { open, inside: '' };
  const re = new RegExp(`<(/?)${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'), body = text.slice(end + 1, end + 12001);
  let deep = 1, x;
  while ((x = re.exec(body))) { deep += x[1] ? -1 : 1; if (!deep) return { open, inside: body.slice(0, x.index) }; }
  return { open, inside: null };
}

export function outsideIn(text, { system = new Set(), known = new Set() } = {}) {
  const t = String(text ?? ''), css = `${styleOnly(t)}\n${scriptStyles(t)}`.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ');
  const looks = new Map();
  for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const given = looksOf(m[2].split(';').map((d) => [d.split(':')[0].trim().toLowerCase(), d.slice(d.indexOf(':') + 1)]));
    // Only the element's own rule: one for its hover, a part of it or a state says nothing of how it is drawn at rest.
    for (const s of m[1].split(',')) {
      const own = /(?:^|[\s>+~])\.([a-zA-Z_][\w-]*)$/.exec(s.trim())?.[1];
      if (!own || system.has(own) || known.has(own)) continue;
      const got = looks.get(own) ?? looks.set(own, new Set()).get(own);
      for (const i of given) got.add(i);
    }
  }
  const names = [...looks].filter(([, got]) => got.size >= 2).map(([n]) => n), at = classUsePlaces(t, names);
  return names.map((name) => ({ name, places: (at.get(name) ?? []).filter((o) => {
    const open = elementAt(t, o)?.open ?? t.slice(t.lastIndexOf('\n', o) + 1, (t.indexOf('\n', o) + 1 || t.length + 1) - 1);
    return ![...usedClasses(open)].some((w) => system.has(w));
  }).map((o) => ({ line: lineOf(t, o), says: saysAt(t, o) })) })).filter((x) => x.places.length).sort((a, b) => a.name.localeCompare(b.name));
}

export const STATE = /^(state|filled|empty|selected|disabled|enabled?|active|checked|open|expanded|focus(ed)?|hover(ed)?|pressed|current|loading)$/i;
const has = (markup, sel) => { const c = /^\.([\w-]+)$/.exec(sel)?.[1]; return c ? markup.classes.has(c) : /^[a-z][\w-]*$/.test(sel) && new RegExp(`<${sel}(?![\\w-])`).test(markup.text); };
const readable = (sel) => /^(\.[\w-]+|[a-z][\w-]*)$/.test(sel ?? '');
// Something the page writes as it runs. A hole that only writes escaped words holds no part.
const decided = (s) => s == null || /\$\{|["'`]\s*\+|\{\s*(children|props|this|slots?)\b|<slot\b|\bv-(html|bind)\b|\[(class|ngClass|innerHTML)|\s:class\b|className=\{/.test(s.replace(/\$\{\s*(esc|escape|escapeHTML|escapeHtml|encode\w*)\([^{}]*\)\s*\}/g, ''));

export function optionUses(text, components = []) {
  const t = String(text ?? ''), out = {};
  const list = components.map((c) => {
    const opts = [];
    for (const k of c.controls ?? []) {
      if (STATE.test(String(k.label).trim()) || (k.options ?? []).some((o) => o.live)) continue;
      if (k.type === 'VARIANT') for (const o of k.options ?? []) { if (o.label !== k.default && o.add?.length && !o.target) opts.push({ option: `${k.label}: ${o.label}`, add: o.add }); }
      if (k.type === 'BOOLEAN' && (readable(k.part) || k.off?.add?.length)) opts.push({ option: k.label, part: readable(k.part) ? k.part : null, off: k.off?.add ?? [] });
    }
    return { c, opts };
  }).filter((x) => x.opts.length && x.c.cls && /^#?[\w-]+$/.test(x.c.cls));
  const at = classUsePlaces(t, list.map((x) => x.c.cls));
  for (const { c, opts } of list) {
    // Each element read once, for every option asked of it.
    const els = (at.get(c.cls) ?? []).map((o) => { const el = elementAt(t, o); return el && { open: usedClasses(el.open), openRuns: decided(el.open), inside: { text: el.inside ?? '', classes: usedClasses(el.inside ?? '') }, insideRuns: decided(el.inside) }; }); if (!els.length) continue;
    out[c.name] = opts.map((o) => {
      const n = { option: o.option, on: 0, off: 0, unread: 0 };
      for (const el of els) {
        let is;
        if (!el) is = 'unread';
        else if (o.add) is = o.add.every((a) => el.open.has(a)) ? 'on' : el.openRuns ? 'unread' : 'off';
        else if (o.off.length && o.off.every((a) => el.open.has(a))) is = 'off';
        else if (o.part) is = has(el.inside, o.part) ? 'on' : el.insideRuns ? 'unread' : 'off';
        else is = el.openRuns ? 'unread' : 'on';
        n[is]++;
      }
      return n;
    });
  }
  return out;
}

// Every value a text gives a custom property: --name: value, '--name': 'value', setProperty('--name', value), and
// Angular's [style.--name]="value". → [{ name, value, at }], value '' when it is worked out as the page runs.
function tokensGiven(text) {
  const t = String(text ?? '').replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')), out = [];
  for (const m of t.matchAll(/(setProperty\(\s*|\[style\.)?(["'`]?)(--[A-Za-z_][\w-]*)(["'`\]]?)\s*([:,=])/g)) {
    const [, how = '', q, name, end, sep] = m, rest = t.slice(m.index + m[0].length, m.index + m[0].length + 400);
    if (how.startsWith('set') ? sep !== ',' : how ? sep !== '=' || end !== ']' : sep !== ':' || q !== end) continue;
    const code = how || q, quoted = code && /^\s*(["'`])((?:(?!\1)[^\\\n])*)\1\s*([,})\n]|$)/.exec(rest);
    const value = how === '[style.' ? '' : code ? (quoted && !quoted[2].includes('${') ? quoted[2] : '') : /^[^;}"\n]*/.exec(rest)[0].includes('${') ? '' : /^[^;}"\n]*/.exec(rest)[0];
    out.push({ name, value: value.replace(/!important\s*$/, '').trim(), at: m.index + m[0].indexOf(name) });
  }
  return out;
}
const plainValue = (v) => v.toLowerCase().replace(/\s+/g, '').replace(/(^|[^\d])0\./g, '$1.');
export function tokenValues(text) {
  const out = new Map();
  for (const { name, value } of tokensGiven(text)) { const l = out.get(name) ?? out.set(name, []).get(name); if (value && !l.includes(value)) l.push(value); }
  return out;
}
export function tokensChangedIn(text, system = new Map()) {
  const out = {}, t = String(text ?? '');
  for (const { name, value, at } of tokensGiven(t)) {
    const was = system.get(name);
    if (!was || (value && was.some((v) => plainValue(v) === plainValue(value)))) continue;
    (out[name] ??= []).push({ line: lineOf(t, at), from: was[0] ?? '', to: value });
  }
  return out;
}

export function screenDetaches(screens = [], { productOf = () => null } = {}) {
  const read = (screens ?? []).filter((s) => Array.isArray(s.detaches));
  if (!read.length) return null;
  const seen = new Set(), out = [];
  for (const s of read) { const product = productOf(s); if (!product) continue; for (const d of s.detaches) { if (seen.has(d.id)) continue; seen.add(d.id); out.push({ name: d.name, product, screen: s.name, id: d.id, at: d.at ?? '', library: d.library === true }); } }
  return out;
}
