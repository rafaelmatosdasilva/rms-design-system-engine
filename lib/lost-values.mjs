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
    if (out.size >= 60) break;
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

// The parts first, each with what it lost: a person tells the system's team, and leaves the page as it is.
export function lostLines(found) {
  if (!found?.length) return [];
  const by = new Map();
  for (const f of found) { if (!by.has(f.where)) by.set(f.where, []); by.get(f.where).push(f); }
  const parts = [...by].sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([where, list]) => `${where} has no ${[...new Set(list.map((f) => f.property))].slice(0, 3).join(', ')} (${list.slice(0, 2).map((f) => f.variable).join(', ')}${list.length > 2 ? ` and ${list.length - 2} more` : ''})`);
  return [`${found.length} value${found.length === 1 ? '' : 's'} the system's own styles ask for ${found.length === 1 ? 'is' : 'are'} in none of its stylesheets, so these parts draw without ${found.length === 1 ? 'it' : 'them'}: ${parts.join(' · ')}${by.size > 6 ? ` · ${by.size - 6} more parts` : ''}. Nothing in the page can give them: tell the system's team, or bring its stylesheets up to date`];
}
