// running-product.mjs - what a product uses of the system, read from its running pages.
// Run from project root:  rms-design-system-engine --running [<product>]
//
// The engine measures a product from its code. Some products' code is out of reach, and code read alone misses what a
// build adds or drops. This opens a product's pages at the addresses its team gives (products.<name>.url in
// ds-config.json: a test environment by preference, a live one otherwise), at a desktop's and a phone's width, and
// counts from the drawn page:
//   • which of the system's components appear, and how often (by the class or the tag the system draws them with);
//   • each colour, spacing, corner radius and font size the product sets: one of the system's values (any mode's), or
//     one typed by hand, and of those how many are written on the element itself (its style attribute);
//   • the values the system's own components draw, counted apart: the product wrote none of them, so using more of the
//     system never moves the product's share. What a product sets on a component from outside is still the product's.
// Open shadow roots are read like the rest of the page. A closed one cannot be.
// Beside it, what the code read says of the same product: the components its code uses, the values its styles take
// from the system's variables and the ones they type by hand. The two figures side by side turn an estimate into a
// measurement both teams can see, and what only one side shows is said: a component only on the page (the build adds
// it, or the code that draws it was not read), one only in the code (not on these pages, or the build drops it).
//
// Nothing is changed and nothing is sent: the pages are opened in a throwaway Chrome profile, read, and closed. A page
// that does not open says so. One that sends the browser elsewhere (a sign-in) is another page: it says where it landed
// and is left out of every figure.
//
//   addressKind(url)                                  → 'local' | 'test' | 'live' | null
//   runningAddresses(cfg)                             → { [product]: [url] }
//   systemValues(themeText)                           → { colour: [raw], spacing: [raw], radius: [raw], 'font size': [raw] }
//   RUNNING_EXPRESSION(sels, values, limit)           → the in-page measurement. sels: [[component, selector, tag?]]
//   readRunning(urls, { sels, values, chromePath })   → { pages: [{ url, kind, widths: [{ name, landed, stopped, components, values, top } | { name, error }] }], error? }
//     values: { system, byHand, onElement, byKind } the product's own, inside: { system, byHand } the system's components'
//   selectorsOf(names, { classes, tags })             → sels
//   codeFigures({ files, sheets, names, classes, tokens, census }) → { components, fromSystem, byHand }
//   compareRunning(pages, code)                       → { components, onlyPage, onlyCode, share: { page, code }, inside, left, of, stopped, why? }
//   shareSaid(compare)                                → the share in words, or why there is none
//   runningLines(report) / runningMarkdown(report)
import { readFileSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const WIDTHS = [{ name: 'desktop', w: 1280, h: 800, mobile: false }, { name: 'phone', w: 390, h: 844, mobile: true }];
export const KINDS = ['colour', 'spacing', 'radius', 'font size'];

// What an address is: a page on this computer, a test environment (a host label that says so: staging, dev, qa…), or
// the live product.
const TEST_LABEL = /^(staging|stage|stg|dev|develop|development|test|testing|qa|uat|sandbox|preview|preprod|demo|beta|int|integration)$/i;
export function addressKind(url) {
  let u; try { u = new URL(String(url)); } catch { return null; }
  if (u.protocol === 'file:') return 'local';
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (['localhost', '127.0.0.1', '::1'].includes(host) || /\.(localhost|test)$/.test(host)) return 'local';
  return host.split(/[.-]/).some((l) => TEST_LABEL.test(l)) ? 'test' : 'live';
}

// The addresses each product's team gave: products.<name>.url, one or a list. Only web and file addresses.
export function runningAddresses(cfg = {}) {
  const out = {};
  for (const [name, p] of Object.entries(cfg.products ?? {})) {
    const urls = [p?.url ?? []].flat().filter((u) => typeof u === 'string' && addressKind(u));
    if (urls.length) out[name] = [...new Set(urls)];
  }
  return out;
}

// The values the system gives, by kind, from its theme: every custom property's value in every block (each mode), a
// var() followed to what it holds. The page turns each into what the browser computes, so #FFF and rgb(255,255,255)
// are one value.
const COLOURISH = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(.*\)|[a-z]+)$/i;
const LENGTH = /^-?\d*\.?\d+(px|rem|em)$/i;
export function kindOfToken(name) {
  if (/radius|radii|corner|round/i.test(name)) return 'radius';
  if (/font-?size|text-?size|type-?size|(^|-)fs(-|$)|font-(xs|sm|md|lg|xl|\d)/i.test(name)) return 'font size';
  if (/space|spacing|gap|gutter|inset|padding|margin|(^|-)pad(-|$)|stack|(^|-)gap(-|$)/i.test(name)) return 'spacing';
  return null;
}
export function systemValues(themeText = '') {
  const defs = new Map();
  for (const m of String(themeText).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) {
    const l = defs.get(m[1]) ?? []; l.push(m[2].trim()); defs.set(m[1], l);
  }
  const resolved = (name, seen = new Set()) => {
    if (seen.has(name)) return [];
    seen.add(name);
    return (defs.get(name) ?? []).flatMap((v) => {
      const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)$/.exec(v);
      if (!ref) return [v];
      const got = resolved(ref[1], seen);
      return got.length ? got : ref[2] ? [ref[2].trim()] : [];
    });
  };
  const out = Object.fromEntries(KINDS.map((k) => [k, new Set()]));
  for (const name of defs.keys()) {
    for (const v of resolved(name)) {
      const k = kindOfToken(name);
      if (k && LENGTH.test(v)) out[k].add(v);
      else if (!k && COLOURISH.test(v) && !/^(inherit|initial|unset|none|auto|normal|currentcolor)$/i.test(v) && !LENGTH.test(v) && !/^\d/.test(v)) out.colour.add(v);
    }
  }
  return Object.fromEntries(KINDS.map((k) => [k, [...out[k]]]));
}

// How each component is found on a page: the class it is drawn with, and the tag of one that is a custom element.
export function selectorsOf(names = [], { classes = {}, tags = {} } = {}) {
  return names.map((n) => {
    const tag = tags[n] ?? (/^[a-z][a-z0-9]*-[a-z0-9-]*$/.test(n) ? n : null), sel = [classes[n], tag].filter(Boolean).join(', ');
    return sel ? [n, sel, ...(tag ? [tag] : [])] : null;
  }).filter(Boolean);
}

// How many elements one reading goes through, at most.
export const ELEMENT_LIMIT = 5000;

// The measurement, in the page. sels: selectorsOf(). values: systemValues(). The page's own custom
// properties of the same names count as the system's too (a product that loads the system's stylesheet).
export const RUNNING_EXPRESSION = (sels, values, limit = ELEMENT_LIMIT) => `(() => {
  const SELS = ${JSON.stringify(sels)}, VALUES = ${JSON.stringify(values)}, LIMIT = ${Number(limit)};
  const W = innerWidth, H = Math.max(innerHeight, document.documentElement.scrollHeight);
  const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && r.right > 0 && r.left < W; };
  // The page and every open shadow root in it, one inside another.
  const roots = [document];
  for (let i = 0; i < roots.length; i++) for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
  const is = (el, sel) => { try { return !!el && el.matches(sel); } catch { return false; } };
  const components = {}, known = [];
  for (const [name, sel, tag] of SELS) {
    let n = 0;
    try {
      // A custom element and the class it draws itself with inside are one use of it, not two.
      const again = (el) => tag && !is(el, tag) && (el.closest(tag) || is(el.getRootNode().host, tag));
      for (const root of roots) for (const el of root.querySelectorAll(sel)) if (shown(el) && !again(el)) n++;
    } catch { continue; }
    known.push([sel, tag]);
    if (n) components[name] = n;
  }
  // Each system value as the browser computes it, by kind.
  const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  (document.body || document.documentElement).appendChild(probe);
  const PROP = { colour: 'color', spacing: 'padding-top', radius: 'border-top-left-radius', 'font size': 'font-size' };
  const computed = (kind, raw) => { probe.style.setProperty(PROP[kind], ''); probe.style.setProperty(PROP[kind], raw); return probe.style.getPropertyValue(PROP[kind]) ? getComputedStyle(probe).getPropertyValue(PROP[kind]) : null; };
  const sys = {};
  for (const kind of Object.keys(PROP)) sys[kind] = new Set((VALUES[kind] || []).map((v) => computed(kind, v)).filter(Boolean));
  const rootCs = getComputedStyle(document.documentElement);
  for (let i = 0; i < rootCs.length; i++) {
    const name = rootCs[i]; if (!name.startsWith('--')) continue;
    const v = rootCs.getPropertyValue(name).trim(); if (!v) continue;
    const kind = /radius|radii|corner/i.test(name) ? 'radius' : /font-?size|text-?size/i.test(name) ? 'font size' : /space|spacing|gap|gutter|inset|padding|margin/i.test(name) ? 'spacing' : 'colour';
    if (VALUES[kind] && VALUES[kind].length) { const c = computed(kind, v); if (c && (kind !== 'colour' || !/^-?\\d/.test(v))) sys[kind].add(c); }
  }
  probe.remove();
  const PROPS = { colour: ['color', 'background-color', 'border-bottom-color'], spacing: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'row-gap', 'column-gap'], radius: ['border-top-left-radius'], 'font size': ['font-size'] };
  const INHERITED = new Set(['color', 'font-size']);
  // The browser's own value for each tag (a button's grey, its smaller type), read from a blank page beside: a value the
  // page leaves as the browser draws it was typed by nobody.
  const blank = document.createElement('iframe');
  blank.setAttribute('aria-hidden', 'true'); blank.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
  (document.body || document.documentElement).appendChild(blank);
  const bdoc = blank.contentDocument, defaults = new Map();
  const browserDefault = (tag, prop) => {
    if (!bdoc || !bdoc.body) return null;
    let cs = defaults.get(tag);
    if (!cs) { const e = bdoc.createElement(tag); bdoc.body.appendChild(e); cs = bdoc.defaultView.getComputedStyle(e); defaults.set(tag, cs); }
    return cs.getPropertyValue(prop).trim();
  };
  const nameOf = (e) => { const c = [...e.classList].find((x) => !/^(js-|is-|has-|ng-|v-)/.test(x)); return c ? e.tagName.toLowerCase() + '.' + c : e.tagName.toLowerCase(); };

  // Whose each value is. Everything in a system component's own shadow root is the component's. Elsewhere its element and
  // its parts are, but for what the product sets on them from outside, and what the product puts inside it is the product's.
  const OURS = known.map(([sel]) => sel).join(', '), TAGS = new Set(known.map(([, tag]) => tag).filter(Boolean));
  const CLASSES = [...new Set(known.map(([sel]) => (/[.]([A-Za-z_][\\w-]*)/.exec(sel) || [])[1]).filter(Boolean))];
  const ourClass = (c) => CLASSES.some((k) => c === k || (c.startsWith(k) && /^(-|_|[A-Z])/.test(c.slice(k.length))));
  const inOurs = new Map();
  const drawnInside = (root) => {
    if (!root.host) return false;
    if (!inOurs.has(root)) inOurs.set(root, (!!OURS && is(root.host, OURS)) || drawnInside(root.host.getRootNode()));
    return inOurs.get(root);
  };
  // A part carries the component's class with more after it (.card__title), or the mark a framework puts on what one
  // component's template writes: Angular's _ngcontent, or Vue's data-v. A component's root in Vue carries the mark of the
  // template it was placed from too, after its own, so its own is the first, and a rule with it names the component.
  const scoped = (el, root) => el.getAttributeNames().some((a) => (a.startsWith('_ngcontent-') && root.hasAttribute('_nghost-' + a.slice(11))) || (a.startsWith('data-v-') && a === root.getAttributeNames().find((x) => x.startsWith('data-v-')) && rulesIn(root.getRootNode()).some((r) => r.by === 'system' && r.sel.includes('[' + a + ']'))));
  // The rules of a root that set something measured, and who wrote each: the system when it names one of its components,
  // the product when it names anything else, nobody known when it names only plain tags.
  const parts = (text, seps) => { const out = ['']; let depth = 0; for (const ch of text) { if (ch === '(' || ch === '[') depth++; if (ch === ')' || ch === ']') depth--; if (!depth && seps.includes(ch)) out.push(''); else out[out.length - 1] += ch; } return out.map((s) => s.trim()).filter(Boolean); };
  const ALL = Object.values(PROPS).flat(), SHORT = { padding: 'padding', margin: 'margin', row: 'gap', column: 'gap', background: 'background', border: 'border' };
  const shortOf = (prop) => prop.endsWith('radius') ? 'border-radius' : SHORT[prop.split('-')[0]];
  const setIn = (style, prop) => { const v = style.getPropertyValue(prop); if (v) return [prop, v]; const s = shortOf(prop), w = s && style.getPropertyValue(s); return w ? [s, w] : null; };
  let utilities = false;   // Tailwind's: a component is written in the same classes a product adds
  const whose = (sel) => {
    let ours = false, other = false;
    for (const one of parts(sel, ' >+~')) {
      const names = [...one.replace(/:not[(][^)]*[)]/g, '').matchAll(/[.#]([A-Za-z_][\\w-]*)/g)].map((x) => x[1]), tag = (/^[a-z][\\w-]*/i.exec(one) || [''])[0].toLowerCase();
      const here = TAGS.has(tag) || names.some(ourClass);
      if (here) ours = true;
      else if (names.length && !is(document.documentElement, one) && !is(document.body, one)) other = true;   // a theme's class on the page is nobody's
    }
    return other ? 'product' : ours ? 'system' : null;
  };
  const rulesOf = new Map();
  const rulesIn = (root) => {
    if (rulesOf.has(root)) return rulesOf.get(root);
    const out = [];
    const take = (rules, above) => {
      for (const r of rules) {
        if (r.media && !matchMedia(r.media.mediaText).matches) continue;
        if (r.styleSheet) { try { take(r.styleSheet.cssRules, above); } catch { /* another site's */ } continue; }
        let sel = r.selectorText;
        if (sel && above) sel = sel.includes('&') ? sel.replaceAll('&', ':is(' + above + ')') : above + ' ' + sel;
        if (sel && r.style) {
          if (!utilities && r.cssText.includes('--tw-')) utilities = true;
          if (ALL.some((p) => setIn(r.style, p))) for (const one of parts(sel, ',')) out.push({ sel: one, by: whose(one), style: r.style });
        }
        if (r.cssRules && r.cssRules.length) take(r.cssRules, sel || above);
      }
    };
    for (const sheet of [...root.styleSheets, ...(root.adoptedStyleSheets || [])]) {
      if (sheet.disabled || (sheet.media && sheet.media.mediaText && !matchMedia(sheet.media.mediaText).matches)) continue;
      try { take(sheet.cssRules, ''); } catch { /* another site's sheet: not readable */ }
    }
    rulesOf.set(root, out);
    return out;
  };
  // What a rule's value comes to on this element, read on a bare one of the same text size.
  const bare = document.createElement('div'); bare.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  const comesTo = (style, prop, size) => {
    const set = setIn(style, prop); if (!set) return null;
    bare.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;border:1px solid';
    if (prop !== 'font-size') bare.style.fontSize = size;
    bare.style.setProperty(set[0], set[1]);
    return getComputedStyle(bare).getPropertyValue(prop).trim();
  };
  // Which of a system component's elements this is: 'all' (in its shadow root), 'own' (its element or a part), 'held'
  // (something inside it that no name says is its), or null (outside every one).
  const place = (el) => {
    if (!OURS) return null;
    if (drawnInside(el.getRootNode())) return 'all';
    if (is(el, OURS)) return 'own';
    const root = el.parentElement && el.parentElement.closest(OURS);
    if (!root) return null;
    if (scoped(el, root)) return 'all';
    return [...el.classList].some(ourClass) ? 'own' : 'held';
  };
  const matched = new Map();
  const theirs = (el, at, prop, v, size) => {   // the component's, true, or the product's, false
    if (at === 'all') return true;
    if (at === null) return false;
    const inline = setIn(el.style, prop);
    if (inline && (at === 'held' || is(el, OURS))) return false;
    if (!matched.has(el)) {
      const own = rulesIn(el.getRootNode()).filter((r) => r.by && is(el, r.sel) && !(utilities && r.by === 'product' && !/[ >+~]/.test(r.sel)));
      const slot = el.assignedSlot, put = slot && drawnInside(slot.getRootNode()) ? rulesIn(slot.getRootNode()).flatMap((r) => { const x = /::slotted[(](.+)[)]$/.exec(r.sel); return x && is(el, x[1]) ? [{ ...r, by: 'system' }] : []; }) : [];
      matched.set(el, [...own, ...put]);
    }
    const by = new Set(matched.get(el).filter((r) => comesTo(r.style, prop, size) === v).map((r) => r.by));
    return by.has('system') || (at === 'own' && !by.has('product'));
  };
  const counts = { system: 0, byHand: 0, onElement: 0 }, inside = { system: 0, byHand: 0 }, byKind = {}, hand = new Map();
  for (const k of Object.keys(PROPS)) byKind[k] = { system: 0, byHand: 0 };
  (document.body || document.documentElement).appendChild(bare);
  // Every element as the page is written, each one's shadow root before what is put inside it.
  const SKIP = new Set(['svg', 'script', 'style', 'noscript', 'template', 'iframe']);
  const next = document.body ? [...document.body.children].reverse() : [];
  let elements = 0, stopped = false;
  while (next.length) {
    const el = next.pop();
    if (el === bare || SKIP.has(el.localName)) continue;
    for (const from of [el, el.shadowRoot]) if (from) for (let c = from.lastElementChild; c; c = c.previousElementSibling) next.push(c);
    if (!shown(el)) continue;
    if (elements >= LIMIT) { stopped = true; break; }
    elements++;
    // What it inherits from: the slot it is put in, else its parent, else the element whose shadow root it is in.
    const above = el.assignedSlot || el.parentElement || el.getRootNode().host;
    const cs = getComputedStyle(el), parent = above ? getComputedStyle(above) : null, at = place(el);
    for (const [kind, props] of Object.entries(PROPS)) for (const prop of props) {
      const v = cs.getPropertyValue(prop).trim();
      if (!v) continue;
      if (INHERITED.has(prop) && parent && parent.getPropertyValue(prop).trim() === v) continue;   // inherited, counted where it was set
      if (kind === 'colour' && (/^rgba\\([^)]*,\\s*0\\)$/.test(v) || v === 'transparent')) continue;
      if (prop.startsWith('border-') && parseFloat(cs.borderBottomWidth) === 0) continue;
      if (prop === 'color' && !el.childNodes.length) continue;
      if (kind !== 'colour' && (v === '0px' || v === 'normal' || v === 'auto' || v === '1px')) continue;
      if (kind === 'radius' && (parseFloat(v) >= 999 || /%/.test(v))) continue;   // a pill or a circle
      if (!el.style.getPropertyValue(prop) && browserDefault(el.tagName.toLowerCase(), prop) === v) continue;
      if (theirs(el, at, prop, v, cs.fontSize)) { inside[sys[kind].has(v) ? 'system' : 'byHand']++; continue; }
      if (sys[kind].has(v)) { counts.system++; byKind[kind].system++; continue; }
      counts.byHand++; byKind[kind].byHand++;
      if (el.style.getPropertyValue(prop) || (prop.startsWith('padding') && el.style.padding) || (prop.startsWith('margin') && el.style.margin)) counts.onElement++;
      const key = kind + '\\u0000' + prop.replace(/-(top|right|bottom|left)$/, '') + '\\u0000' + v;
      const h = hand.get(key) ?? { kind, prop: prop.replace(/-(top|right|bottom|left)$/, ''), value: v, count: 0, where: nameOf(el) };
      h.count++; hand.set(key, h);
    }
  }
  blank.remove(); bare.remove();
  const top = [...hand.values()].sort((a, b) => b.count - a.count).slice(0, 10);
  // Where it landed, without what follows the path: a sign-in's address carries the person's own state there.
  return { landed: location.href.split(/[?#]/)[0], title: document.title, elements, ...(stopped ? { stopped: LIMIT } : {}), components, values: { ...counts, byKind, inside }, top };
})()`;

// Each address at each width, in a throwaway Chrome. launch: a stand-in for tests ({ send, close }).
export async function readRunning(urls = [], { sels = [], values = {}, chromePath = null, widths = WIDTHS, settleMs = 1500, waitMs = 30000, limit = ELEMENT_LIMIT, launch = null } = {}) {
  const cdpLib = await import('./cdp.mjs');
  let browser = null, cdp = null;
  const out = [];
  try {
    if (launch) cdp = await launch();
    else {
      const chrome = chromePath ?? cdpLib.findChrome({ playwright: true });
      if (!chrome || typeof WebSocket === 'undefined') return { error: 'no Chrome (set CHROME_PATH)', pages: [] };
      browser = await cdpLib.launchChrome(chrome, { tmpPrefix: 'dse-running-' });
      cdp = await cdpLib.connectCDP(browser.wsUrl);
    }
    const { send } = cdp;
    for (const url of urls) {
      const page = { url, kind: addressKind(url), widths: [] };
      for (const w of widths) {
        let targetId = null;
        try {
          const opened = await cdpLib.openPage(send, 'about:blank');
          targetId = opened.targetId;
          const { sessionId } = opened;
          await send('Emulation.setDeviceMetricsOverride', { width: w.w, height: w.h, deviceScaleFactor: 1, mobile: !!w.mobile }, sessionId);
          await send('Page.enable', {}, sessionId);
          const nav = await send('Page.navigate', { url }, sessionId);
          if (nav?.errorText) { page.widths.push({ name: w.name, error: `did not open (${nav.errorText})` }); continue; }
          const loaded = await cdpLib.waitForTrue(send, sessionId, `document.readyState === 'complete' && location.href !== 'about:blank'`, { attempts: Math.ceil(waitMs / 100), intervalMs: 100, tolerateErrors: true });
          if (!loaded) { page.widths.push({ name: w.name, error: `did not finish loading in ${Math.round(waitMs / 1000)}s` }); continue; }
          await new Promise((r) => setTimeout(r, settleMs));
          const res = (await send('Runtime.evaluate', { expression: RUNNING_EXPRESSION(sels, values, limit), returnByValue: true }, sessionId))?.result?.value;
          page.widths.push(res ? { name: w.name, ...res } : { name: w.name, error: 'the page could not be read' });
        } catch (e) { page.widths.push({ name: w.name, error: `could not be read (${String(e?.message ?? e).slice(0, 80)})` }); }
        finally { if (targetId) await send('Target.closeTarget', { targetId }).catch(() => {}); }
      }
      out.push(page);
    }
  } catch (e) { return { error: `no browser (${String(e?.message ?? e).slice(0, 80)})`, pages: out }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } }
  return { pages: out };
}

// Elsewhere than asked: a sign-in, or another site. The same site with or without its www is the same site.
export function landedElsewhere(asked, landed) {
  try {
    const a = new URL(asked), l = new URL(landed);
    const site = (u) => u.host.replace(/^www\./, '');
    if (site(a) !== site(l)) return true;
    return /(^|\/)(login|log-in|signin|sign-in|auth|sso|oauth)(\/|$|\?)/i.test(l.pathname) && !/(login|signin|sign-in|auth)/i.test(a.pathname);
  } catch { return false; }
}

// What the code read says of the same product. files: its markup ({ file, text }); sheets: its style files' text;
// names and classes: the system's components and their selectors; tags: the custom element each is;
// tokens: the system's variable names; census: its values typed by hand ({ files: [{ findings }] }, raw-census.mjs).
export function codeFigures({ files = [], sheets = [], names = [], classes = {}, tags = {}, tokens = [], census = null, usesIn }) {
  const components = {};
  // One known by another name than its tag (Button is <acme-button>) is counted by the tag where nothing else says it.
  const byTag = (n, text) => (tags[n] !== n && /^[a-z][\w-]*$/.test(tags[n] ?? '') ? (text.match(new RegExp(`<${tags[n]}(?=[\\s/>])`, 'g')) ?? []).length : 0);
  for (const n of names) { const c = files.reduce((s, f) => s + (usesIn(n, classes[n], f.file, f.text ?? '', null, f.links) || byTag(n, f.text ?? '')), 0); if (c) components[n] = c; }
  const known = new Set(tokens);
  let fromSystem = 0;
  for (const t of [...sheets, ...files.map((f) => f.text ?? '')]) for (const m of String(t).matchAll(/var\(\s*(--[\w-]+)/g)) if (known.has(m[1])) fromSystem++;
  const byHand = (census?.files ?? []).reduce((s, f) => s + f.findings.filter((x) => ['colour', 'color', 'spacing', 'radius', 'font size'].includes(x.kind)).length, 0);
  return { components, fromSystem, byHand };
}

// The page and the code side by side: every component either names, how many times on each width and in the code,
// and the share of the product's own values that come from the system on each side. A page that landed elsewhere is in
// none of it. inside: the values the system's components draw. left: the pages left out, of: how many were asked.
// stopped: the pages whose reading stopped at its limit. why: why the page has no share, when it has none.
const readHere = (p) => p.widths.filter((w) => !w.error && !landedElsewhere(p.url, w.landed));
const sentAway = (p) => p.widths.filter((w) => !w.error && landedElsewhere(p.url, w.landed));
export function compareRunning(pages = [], code = null) {
  const read = pages.flatMap(readHere);
  const onPage = {};
  for (const w of read) for (const [n, c] of Object.entries(w.components ?? {})) onPage[n] = Math.max(onPage[n] ?? 0, c);
  const inCode = code?.components ?? {};
  const all = [...new Set([...Object.keys(onPage), ...Object.keys(inCode)])].sort((a, b) => (onPage[b] ?? 0) - (onPage[a] ?? 0) || a.localeCompare(b));
  const sum = (of) => read.reduce((s, w) => s + (of(w.values ?? {}) ?? 0), 0);
  const pct = (a, b) => (a + b ? Math.round((100 * a) / (a + b)) : null);
  const page = pct(sum((v) => v.system), sum((v) => v.byHand));
  const inside = { system: sum((v) => v.inside?.system), byHand: sum((v) => v.inside?.byHand) };
  const widthsOf = (pick) => pages.map((p) => ({ url: p.url, widths: pick(p).map((w) => w.name) })).filter((p) => p.widths.length);
  const left = widthsOf(sentAway);
  const why = page != null ? null : read.length ? `the product sets no value of its own on these pages${inside.system + inside.byHand ? ', and all they show is drawn by the system\'s components' : ''}` : left.length ? 'no page of the product was read, since each one sent the browser elsewhere or did not open' : 'no page could be read';
  return {
    components: all.map((n) => ({ name: n, page: onPage[n] ?? 0, code: inCode[n] ?? 0 })),
    onlyPage: code ? all.filter((n) => onPage[n] && !inCode[n]) : [],
    onlyCode: read.length ? all.filter((n) => inCode[n] && !onPage[n]) : [],
    share: { page, code: code ? pct(code.fromSystem, code.byHand) : null },
    inside, left, of: pages.length, stopped: widthsOf((p) => readHere(p).filter((w) => w.stopped)),
    ...(why ? { why } : {}),
  };
}

// The share in words, the same wherever it is said: the report, its Markdown and the adoption plan.
export function shareSaid({ share, why }) {
  const code = share.code != null ? `${share.code}% of what the code writes` : null;
  return share.page != null ? `${share.page}% of the values the product sets on its pages${code ? `, ${code}` : ''}` : `no share of its pages (${why ?? 'none was read'})${code ? `, ${code}` : ''}`;
}
const pagesSaid = (list) => list.map((p) => `${p.url} (${p.widths.join(', ')})`).join(' · ');
const leftSaid = (c) => `Left out of every figure: ${c.left.length} of ${plural(c.of, 'page', 'pages')}, which sent the browser elsewhere: ${pagesSaid(c.left)}`;
const stoppedSaid = (c, limit) => `The reading stopped at ${limit.toLocaleString('en-US')} elements, so what comes after them is in no figure: ${pagesSaid(c.stopped)}`;
const limitOf = (r) => Math.max(...r.pages.flatMap((p) => p.widths.map((w) => w.stopped ?? 0)));

const KIND_WORD = { local: 'on this computer', test: 'a test environment', live: 'the live product' };
const listOf = (obj, n = 6) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => `${k} ×${c}`).join(', ');

// One product's report: { product, pages, code, compare, unseen }.
export function runningLines(r) {
  const out = [`\n🌐 What ${r.product} uses of the system, read from its running pages`];
  for (const p of r.pages) {
    out.push(`   ${p.url} (${KIND_WORD[p.kind] ?? 'an address'})${p.kind === 'live' ? ' - a test environment is better: what is measured there is not seen by the product\'s users' : ''}`);
    for (const w of p.widths) {
      if (w.error) { out.push(`     ${w.name}: ${w.error}`); continue; }
      if (landedElsewhere(p.url, w.landed)) { out.push(`     ${w.name}: left out, since it sent the browser to ${w.landed}, which is not the product: give an address that opens without signing in`); continue; }
      const comps = Object.keys(w.components).length, drawn = (w.values.inside?.system ?? 0) + (w.values.inside?.byHand ?? 0);
      out.push(`     ${w.name}: ${plural(comps, 'of the system\'s components', 'of the system\'s components')}${comps ? ` (${listOf(w.components)})` : ''}, values: ${w.values.system} the system's, ${w.values.byHand} typed by hand${w.values.onElement ? ` (${w.values.onElement} on the element itself)` : ''}${drawn ? `, and ${drawn} drawn by the system's components, counted apart` : ''}`);
    }
  }
  const c = r.compare;
  if (r.code) {
    out.push(`   The code read says: ${plural(Object.keys(r.code.components).length, 'component', 'components')} of the system${Object.keys(r.code.components).length ? ` (${listOf(r.code.components)})` : ''}, values: ${r.code.fromSystem} from the system's variables, ${r.code.byHand} typed by hand`);
    out.push(`   From the system: ${shareSaid(c)}`);
    if (c.onlyPage.length) out.push(`   Only on the page: ${c.onlyPage.join(', ')} (the build adds it, or the code that draws it was not read)`);
    if (c.onlyCode.length) out.push(`   Only in the code: ${c.onlyCode.join(', ')} (not on these pages, or the build drops it)`);
  } else out.push(`   From the system: ${shareSaid(c)}. Its code was not read${c.share.page != null ? ', so this is the only figure' : ''}`);
  if (c.left?.length) out.push(`   ${leftSaid(c)}`);
  if (c.stopped?.length) out.push(`   ${stoppedSaid(c, limitOf(r))}`);
  const top = r.pages.flatMap((p) => readHere(p).flatMap((w) => w.top ?? []));
  const merged = new Map();
  for (const t of top) { const k = `${t.prop} ${t.value}`; const m = merged.get(k); if (!m || m.count < t.count) merged.set(k, t); }
  const most = [...merged.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  if (most.length) out.push(`   Typed by hand most often: ${most.map((t) => `${t.prop} ${t.value} ×${t.count} (${t.where})`).join(' · ')}`);
  for (const u of r.unseen ?? []) out.push(`   Not seen: ${u}`);
  return out;
}

export function runningMarkdown(r, { at = null } = {}) {
  const out = [`## Measured on its running pages${at ? ` (${at})` : ''}`, ''];
  out.push('| Page | Width | System components | System values | Typed by hand | On the element | Drawn by the system\'s components |', '|---|---|---|---|---|---|---|');
  for (const p of r.pages) for (const w of p.widths) {
    const none = w.error ?? (landedElsewhere(p.url, w.landed) ? `left out: it sent the browser to ${w.landed}` : null);
    out.push(none ? `| ${p.url} | ${w.name} | ${none} | | | | |` : `| ${p.url} | ${w.name} | ${Object.keys(w.components).length} | ${w.values.system} | ${w.values.byHand} | ${w.values.onElement} | ${(w.values.inside?.system ?? 0) + (w.values.inside?.byHand ?? 0)} |`);
  }
  out.push('');
  if (r.compare.components.length) {
    out.push('| Component | On the page | In the code |', '|---|---|---|', ...r.compare.components.map((x) => `| ${x.name} | ${x.page} | ${x.code} |`), '');
  }
  const c = r.compare;
  out.push(`From the system: ${shareSaid(c)}.`, '');
  if (c.left?.length) out.push(`${leftSaid(c)}.`, '');
  if (c.stopped?.length) out.push(`${stoppedSaid(c, limitOf(r))}.`, '');
  return out.join('\n');
}

// The theme's text, from the paths the project names.
export function themeText(ROOT, cfg = {}) {
  return [cfg.paths?.themeCSS ?? 'src/theme.css', ...[cfg.paths?.pluginCSS ?? []].flat()].flat().map((p) => resolve(ROOT, p)).filter((p) => existsSync(p) && /\.(css|scss|less)$/i.test(extname(p))).map((p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } }).join('\n');
}
