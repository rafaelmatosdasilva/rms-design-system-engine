// lost-values.mjs - what a drawn page asks its system's stylesheets for and they do not have: a part whose padding,
// colour or border comes from a variable that is declared nowhere draws without it, and nothing in the page can give it
// back. A header with no margin and a step with no circle read as the page's own mistake until the variable is named.
import { noteFired } from './check-fires.mjs';

// Run in the page. → [{ where, property, variable }], each variable once, on a part that is drawn.
export const LOST_VALUES_EXPRESSION = (root = 'body') => `(() => {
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
    if (out.size >= 400) break;
    // Only one with no fallback: var(--a, 4px) says itself what to draw without it.
    const asks = [...r.style.cssText.matchAll(/(?:^|;)\\s*([\\w-]+)\\s*:([^;]+)/g)].filter(([, p]) => !p.startsWith('--')).flatMap(([, p, v]) => [...v.matchAll(/var\\(\\s*(--[\\w-]+)\\s*\\)/g)].map((m) => [p, m[1]])).filter(([, v]) => !out.has(v) && !/^--(tw|cc|pg)-/.test(v));
    if (!asks.length) continue;
    let els; try { els = at.querySelectorAll(r.selectorText.replace(/::[\\w-]+(\\([^)]*\\))?/g, '')); } catch (e) { continue; }
    const e = [...els].slice(0, 40).find((x) => inPage(x) && x.checkVisibility() && x.getBoundingClientRect().width > 0);
    if (!e) continue;
    const cs = getComputedStyle(e);
    for (const [property, variable] of asks) if (!out.has(variable) && cs.getPropertyValue(variable) === '') out.set(variable, { where: name(e), property, variable });
  }
  return [...out.values()];
})()`;

export const lostFired = (found) => noteFired('prototype-render.mjs', found.map((f) => ({ kind: 'lostvalue', ...f })), { kinds: ['lostvalue'] });

// Which of them the design has, for a page built from a Figma screen: found by the name the project writes its variables
// with, never by a likeness. The page is still drawn from the code alone, so this only tells where the two differ. → Map(variable → the name in Figma)
export function alsoInFigma(lost, vars, { toVars = (n) => [`--${n.replace(/\//g, '-')}`] } = {}) {
  const wanted = new Set(lost.map((f) => f.variable)), held = new Map();
  for (const t of vars?.figmaTokens?.tokens ?? []) for (const v of toVars(t.name)) if (wanted.has(v) && !held.has(v)) held.set(v, t.name);
  return held;
}
// A system whose stylesheets hold each width's values under an attribute (:root[data-size="phone"]) leaves setting it to
// the product. Run in the page: it reads those widths from the stylesheets and sets the attribute from the window's
// width, now and as it changes. Nothing is set where no stylesheet says a width.
export const WIDTH_SWITCH = `(() => {
  const list = [], width = (s) => { for (const p of s) if (/^--viewport-(?:min-?)?width$/i.test(p)) return parseFloat(s.getPropertyValue(p)); return NaN; };
  for (const sheet of document.styleSheets) { let rules; try { rules = sheet.cssRules; } catch (e) { continue; } for (const r of rules) {
    const at = /^:root(?:\\[(data-[\\w-]+)=["']?([\\w-]+)["']?\\])?$/.exec(r.selectorText || ''), px = at ? width(r.style) : NaN;
    if (Number.isFinite(px)) list.push({ attr: at[1] || null, value: at[2] || null, px });
  } }
  const attr = list.find((x) => x.attr)?.attr;
  if (!attr || list.some((x) => x.attr && x.attr !== attr)) return false;
  list.sort((a, b) => a.px - b.px);
  const set = () => { const m = [...list].reverse().find((x) => innerWidth >= x.px) || list[0]; if (m.value) document.documentElement.setAttribute(attr, m.value); else document.documentElement.removeAttribute(attr); };
  set(); addEventListener('resize', set); return true;
})()`;

// The same as gaps for the system's team, one a component: its name is the need, so the request stays one however many
// values are added or answered. sources: [{ name, file, text }], each component with its own code; used: the ones the page
// is made of. Only a component the page draws, itself or inside another, or one the value is named after, is said to
// ask. A value a shared stylesheet asks for goes under the start of its own name, which is the same on every page. → [{ need, kind, used, values, why }]
export function lostGaps(found, sources = [], used = []) {
  const path = (s) => String(s.file ?? '').replace(/\.\w+$/, '').split('/').slice(-3).join('/'), drawn = new Set(used), plain = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  for (let grew = true; grew;) { grew = false; for (const s of sources) if (!drawn.has(s.name) && s.file && sources.some((o) => drawn.has(o.name) && o !== s && o.text.includes(path(s)))) { drawn.add(s.name); grew = true; } }
  const by = new Map();
  for (const f of found ?? []) {
    const asks = new RegExp(`${f.variable}(?![\\w-])`), those = sources.filter((s) => asks.test(s.text));
    const owner = (those.find((s) => drawn.has(s.name)) ?? those.find((s) => plain(f.variable).includes(plain(s.name))))?.name ?? null;
    const start = f.variable.split('-').slice(0, -1).join('-').replace(/-+$/, '') || f.variable, key = owner ?? start;
    if (!by.has(key)) by.set(key, { need: owner ? `The style values ${owner} asks for` : `The style values under ${start}`, kind: 'token', used: owner, values: [] });
    if (!by.get(key).values.includes(f.variable)) by.get(key).values.push(f.variable);
  }
  return [...by.values()].map((g) => ({ ...g, values: g.values.sort(), why: 'the system\'s own styles ask for them and no stylesheet declares them, so the part draws without them' })).sort((a, b) => b.values.length - a.values.length);
}

// The parts first, each with what it lost: a person tells the system's team, and leaves the page as it is.
export function lostLines(found, figma = new Map()) {
  if (!found?.length) return [];
  const by = new Map(), n = found.length, one = n === 1, held = found.filter((f) => figma.has(f.variable)).length;
  for (const f of found) { if (!by.has(f.where)) by.set(f.where, []); by.get(f.where).push(f); }
  const parts = [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([where, list]) => `${where} has no ${[...new Set(list.map((f) => f.property))].slice(0, 3).join(', ')} (${list.slice(0, 2).map((f) => f.variable).join(', ')}${list.length > 2 ? ` and ${list.length - 2} more` : ''})`);
  const there = held ? ` ${held === n ? (one ? 'It exists' : 'All of them exist') : `${held} of them exist${held === 1 ? 's' : ''}`} in Figma and not in the code.` : '';
  return [`${n} value${one ? '' : 's'} the system's own styles ask for ${one ? 'is' : 'are'} in none of its stylesheets, so these parts draw without ${one ? 'it' : 'them'}: ${parts.join(' · ')}${by.size > 6 ? ` · ${by.size - 6} more parts` : ''}.${there} Nothing was added in ${one ? 'its' : 'their'} place: ask the system's team for ${one ? 'it' : 'them'}, or bring its stylesheets up to date`];
}
