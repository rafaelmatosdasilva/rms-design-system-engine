// lost-values.mjs - what a drawn page asks its system's stylesheets for and they do not have: a part whose padding,
// colour or border comes from a variable that is declared nowhere draws without it, and nothing in the page can give it
// back. A header with no margin and a step with no circle read as the page's own mistake until the variable is named.
import { noteFired } from './check-fires.mjs';

// Run in the page. → [{ where, property, variable }], each variable once, on a part that is drawn.
// all: every one a stylesheet on the page asks for, drawn yet or not (a dialog's, before it opens).
export const LOST_VALUES_EXPRESSION = (root = 'body', { all = false } = {}) => `(() => {
  const top = document.querySelector(${JSON.stringify(root)}) || document.body, out = new Map(), sheets = [];
  const name = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement || (a.getRootNode().host ?? null)) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; if (a.localName.includes('-')) return a.localName; } return e.localName; };
  const walk = (list, at, when) => { for (const r of list) {
    if (r.media && !matchMedia(r.media.mediaText).matches) continue;
    if (r.conditionText && r.type === CSSRule.SUPPORTS_RULE && !CSS.supports(r.conditionText)) continue;
    if (r.selectorText && r.style && /var\\(/.test(r.style.cssText)) sheets.push({ r, at });
    if (r.cssRules && r.cssRules.length) walk(r.cssRules, at);
  } };
  const from = (doc, at) => { for (const s of [...(doc.styleSheets || []), ...(doc.adoptedStyleSheets || [])]) { try { walk(s.cssRules, at); } catch (e) { /* another site's, closed to reading */ } } };
  from(document, document);
  const deep = (n) => { for (const e of n.querySelectorAll('*')) if (e.shadowRoot) { from(e.shadowRoot, e.shadowRoot); deep(e.shadowRoot); } };
  deep(top);
  const inPage = (e) => { for (let a = e; a; a = a.parentElement || (a.getRootNode().host ?? null)) if (a === top) return true; return false; };
  for (const { r, at } of sheets.slice(0, 6000)) {
    if (out.size >= ${all ? 3000 : 60}) break;
    // Only one with no fallback: var(--a, 4px) says itself what to draw without it.
    const asks = [...r.style.cssText.matchAll(/(?:^|;)\\s*([\\w-]+)\\s*:([^;]+)/g)].filter(([, p]) => !p.startsWith('--')).flatMap(([, p, v]) => [...v.matchAll(/var\\(\\s*(--[\\w-]+)\\s*\\)/g)].map((m) => [p, m[1]])).filter(([, v]) => !out.has(v) && !/^--(tw|cc|pg)-/.test(v));
    if (!asks.length) continue;
    if (${all}) { const cs = getComputedStyle(at.host || document.documentElement); for (const [property, variable] of asks) if (cs.getPropertyValue(variable) === '') out.set(variable, { where: '', property, variable }); continue; }
    let els; try { els = at.querySelectorAll(r.selectorText.replace(/::[\\w-]+(\\([^)]*\\))?/g, '')); } catch (e) { continue; }
    const e = [...els].slice(0, 40).find((x) => inPage(x) && x.checkVisibility() && x.getBoundingClientRect().width > 0);
    if (!e) continue;
    const cs = getComputedStyle(e);
    for (const [property, variable] of asks) if (!out.has(variable) && cs.getPropertyValue(variable) === '') out.set(variable, { where: name(e), property, variable });
  }
  return [...out.values()];
})()`;

export const lostFired = (found) => noteFired('prototype-render.mjs', found.map((f) => ({ kind: 'lostvalue', ...f })), { kinds: ['lostvalue'] });

// Where a mode is switched on, as a selector: "class:dark", "data:theme=dark", a media query, or the root itself.
function at(sel, css) {
  if (!sel || sel === 'root') return `:root{${css}}`;
  if (sel === 'dark-media') return `@media (prefers-color-scheme: dark){:root{${css}}}`;
  if (sel.startsWith('media:')) return `@media ${sel.slice(6)}{:root{${css}}}`;
  if (sel.startsWith('class:')) return `:root.${sel.slice(6)}{${css}}`;
  if (sel.startsWith('data:')) { const [a, v = ''] = sel.slice(5).split('='); return `:root[${a.startsWith('data-') ? a : `data-${a}`}="${v}"]{${css}}`; }
  return '';
}
// The design's own value of each one the stylesheets lack, found by the name the project writes its variables with and
// never by a likeness. vars: the kept read of Figma, whose figmaTokens hold every mode's value. modes: the colour modes
// the project switches. → { css, values: Map(variable → { token, value }) }. The css sits in a layer, so whatever the
// system declares itself always wins.
export function valuesInFigma(lost, vars, { toVars = (n) => [`--${n.replace(/\//g, '-')}`], modes = [] } = {}) {
  const wanted = new Set(lost.map((f) => f.variable)), values = new Map(), blocks = new Map();
  const switches = new Map(modes.map((m) => [String(m.name).toLowerCase(), m.cssSelector ?? 'root']));
  const own = (collection, mode) => (vars?.modeVariants?.[collection]?.modes ?? []).find((m) => m.name === mode)?.cssSelector ?? switches.get(String(mode).toLowerCase()) ?? null;
  for (const t of vars?.figmaTokens?.tokens ?? []) {
    const variable = toVars(t.name).find((v) => wanted.has(v) && !values.has(v)), all = Object.entries(t.values ?? {}).filter(([, v]) => v != null && v !== '');
    if (!variable || !all.length) continue;
    const base = all.find(([m]) => own(t.collection, m) === 'root') ?? all[0];
    values.set(variable, { token: t.name, value: String(base[1]) });
    for (const [mode, value] of all) {
      const sel = mode === base[0] ? 'root' : own(t.collection, mode);
      if (!sel || (sel !== 'root' && value === base[1])) continue;
      if (!blocks.has(sel)) blocks.set(sel, []);
      blocks.get(sel).push(`${variable}:${value}`);
    }
  }
  const css = [...blocks].sort(([a], [b]) => (b === 'root') - (a === 'root')).map(([sel, list]) => at(sel, list.join(';'))).join('');
  return { css: css ? `@layer dse-figma-values{${css}}` : '', values };
}
// A system that gives each width its own values under an attribute (data-size="phone") leaves setting it to the product.
// → the script that sets it from the window's width, now and as it changes, or null when no collection works so.
export function widthSwitch(vars) {
  for (const { modes = [], vars: held = {} } of Object.values(vars?.modeVariants ?? {})) {
    const key = Object.keys(held).find((k) => /^viewport\/(?:min-?)?width$/i.test(k)), px = (m) => parseFloat(held[key]?.values?.[m.snapshotKey]);
    if (!key || modes.length < 2 || !modes.every((m) => Number.isFinite(px(m)))) continue;
    const list = modes.map((m) => { const x = /^data:([\w-]+)=(.+)$/.exec(m.cssSelector ?? ''); return { px: px(m), attr: x ? (x[1].startsWith('data-') ? x[1] : `data-${x[1]}`) : null, value: x?.[2] ?? null }; }).sort((a, b) => a.px - b.px);
    const attr = list.find((m) => m.attr)?.attr;
    if (!attr || list.some((m) => m.attr && m.attr !== attr)) continue;
    return `const list = ${JSON.stringify(list.map(({ px, value }) => ({ px, value })))}, set = () => { const m = [...list].reverse().find((x) => innerWidth >= x.px) || list[0]; if (m.value) document.documentElement.setAttribute('${attr}', m.value); else document.documentElement.removeAttribute('${attr}'); }; set(); addEventListener('resize', set);`;
  }
  return null;
}

// The parts first, each with what it lost: a person tells the system's team, and leaves the page as it is. A value the
// design has is said with it, ready to add, and the page is drawn with it.
export function lostLines(found, values = new Map()) {
  if (!found?.length) return [];
  const by = new Map(), n = found.length, held = found.filter((f) => values.has(f.variable)).length, one = n === 1;
  for (const f of found) { if (!by.has(f.where)) by.set(f.where, []); by.get(f.where).push(f); }
  const said = (f) => `${f.variable}${values.has(f.variable) ? `: ${values.get(f.variable).value}` : ''}`;
  const parts = [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([where, list]) => `${where} has no ${[...new Set(list.map((f) => f.property))].slice(0, 3).join(', ')} (${list.slice(0, 2).map(said).join(', ')}${list.length > 2 ? ` and ${list.length - 2} more` : ''})`);
  const end = held ? `Figma has ${held === n ? (one ? 'it' : 'all of them') : `${held} of them`}, and the page is drawn with ${held === 1 ? 'that value' : 'those values'} here. The product goes without until its stylesheets have ${held === 1 ? 'it' : 'them'}: export the tokens again, or tell the system's team` : 'Nothing in the page can give them: tell the system\'s team, or bring its stylesheets up to date';
  return [`${n} value${one ? '' : 's'} the system's own styles ask for ${one ? 'is' : 'are'} in none of its stylesheets${held ? '' : `, so these parts draw without ${one ? 'it' : 'them'}`}: ${parts.join(' · ')}${by.size > 6 ? ` · ${by.size - 6} more parts` : ''}. ${end}`];
}
