// running-product.mjs - what a product uses of the system, read from its running pages.
// Run from project root:  rms-design-system-engine --running [<product>]
//
// The engine measures a product from its code. Some products' code is out of reach, and code read alone misses what a
// build adds or drops. This opens a product's pages at the addresses its team gives (products.<name>.url in
// ds-config.json: a test environment by preference, a live one otherwise), at a desktop's and a phone's width, and
// counts from the drawn page:
//   • which of the system's components appear, and how often (by the class or the tag the system draws them with);
//   • each colour, spacing, corner radius and font size the page shows: one of the system's values (any mode's), or
//     one typed by hand, and of those how many are written on the element itself (its style attribute).
// Beside it, what the code read says of the same product: the components its code uses, the values its styles take
// from the system's variables and the ones they type by hand. The two figures side by side turn an estimate into a
// measurement both teams can see, and what only one side shows is said: a component only on the page (the build adds
// it, or the code that draws it was not read), one only in the code (not on these pages, or the build drops it).
//
// Nothing is changed and nothing is sent: the pages are opened in a throwaway Chrome profile, read, and closed. A page
// that does not open, or sends the browser elsewhere (a sign-in), says so with where it landed.
//
//   addressKind(url)                                  → 'local' | 'test' | 'live' | null
//   runningAddresses(cfg)                             → { [product]: [url] }
//   systemValues(themeText)                           → { colour: [raw], spacing: [raw], radius: [raw], 'font size': [raw] }
//   RUNNING_EXPRESSION(sels, values)                  → the in-page measurement
//   readRunning(urls, { sels, values, chromePath })   → [{ url, kind, widths: [{ name, landed, components, values, top } | { name, error }] }]
//   codeFigures({ files, sheets, names, classes, tokens, census }) → { components, fromSystem, byHand }
//   compareRunning(pages, code)                       → { components, onlyPage, onlyCode, share: { page, code } }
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

// The measurement, in the page. sels: [[component, selector]]. values: systemValues(). The page's own custom
// properties of the same names count as the system's too (a product that loads the system's stylesheet).
export const RUNNING_EXPRESSION = (sels, values) => `(() => {
  const SELS = ${JSON.stringify(sels)}, VALUES = ${JSON.stringify(values)};
  const W = innerWidth, H = Math.max(innerHeight, document.documentElement.scrollHeight);
  const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && r.right > 0 && r.left < W; };
  const components = {};
  for (const [name, sel] of SELS) { let n = 0; try { for (const el of document.querySelectorAll(sel)) if (shown(el)) n++; } catch { continue; } if (n) components[name] = n; }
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
  const counts = { system: 0, byHand: 0, onElement: 0 }, byKind = {}, hand = new Map();
  for (const k of Object.keys(PROPS)) byKind[k] = { system: 0, byHand: 0 };
  let elements = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (elements >= 5000) break;
    if (el.closest('svg, script, style, noscript, template, iframe')) continue;
    if (!shown(el)) continue;
    elements++;
    const cs = getComputedStyle(el), parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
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
      if (sys[kind].has(v)) { counts.system++; byKind[kind].system++; continue; }
      counts.byHand++; byKind[kind].byHand++;
      if (el.style.getPropertyValue(prop) || (prop.startsWith('padding') && el.style.padding) || (prop.startsWith('margin') && el.style.margin)) counts.onElement++;
      const key = kind + '\\u0000' + prop.replace(/-(top|right|bottom|left)$/, '') + '\\u0000' + v;
      const h = hand.get(key) ?? { kind, prop: prop.replace(/-(top|right|bottom|left)$/, ''), value: v, count: 0, where: nameOf(el) };
      h.count++; hand.set(key, h);
    }
  }
  blank.remove();
  const top = [...hand.values()].sort((a, b) => b.count - a.count).slice(0, 10);
  return { landed: location.href, title: document.title, elements, components, values: { ...counts, byKind }, top };
})()`;

// Each address at each width, in a throwaway Chrome. launch: a stand-in for tests ({ send, close }).
export async function readRunning(urls = [], { sels = [], values = {}, chromePath = null, widths = WIDTHS, settleMs = 1500, waitMs = 30000, launch = null } = {}) {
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
          const res = (await send('Runtime.evaluate', { expression: RUNNING_EXPRESSION(sels, values), returnByValue: true }, sessionId))?.result?.value;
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

// Elsewhere than asked: a sign-in, or another site.
export function landedElsewhere(asked, landed) {
  try {
    const a = new URL(asked), l = new URL(landed);
    if (a.host !== l.host) return true;
    return /(^|\/)(login|log-in|signin|sign-in|auth|sso|oauth)(\/|$|\?)/i.test(l.pathname) && !/(login|signin|sign-in|auth)/i.test(a.pathname);
  } catch { return false; }
}

// What the code read says of the same product. files: its markup ({ file, text }); sheets: its style files' text;
// names and classes: the system's components and their selectors; tokens: the system's variable names; census: its
// values typed by hand ({ files: [{ findings }] }, raw-census.mjs).
export function codeFigures({ files = [], sheets = [], names = [], classes = {}, tokens = [], census = null, usesIn }) {
  const components = {};
  for (const n of names) { const c = files.reduce((s, f) => s + usesIn(n, classes[n], f.file, f.text ?? '', null, f.links), 0); if (c) components[n] = c; }
  const known = new Set(tokens);
  let fromSystem = 0;
  for (const t of [...sheets, ...files.map((f) => f.text ?? '')]) for (const m of String(t).matchAll(/var\(\s*(--[\w-]+)/g)) if (known.has(m[1])) fromSystem++;
  const byHand = (census?.files ?? []).reduce((s, f) => s + f.findings.filter((x) => ['colour', 'color', 'spacing', 'radius', 'font size'].includes(x.kind)).length, 0);
  return { components, fromSystem, byHand };
}

// The page and the code side by side: every component either names, how many times on each width and in the code,
// and the share of values that come from the system on each side.
export function compareRunning(pages = [], code = null) {
  const read = pages.flatMap((p) => p.widths.filter((w) => !w.error));
  const onPage = {};
  for (const w of read) for (const [n, c] of Object.entries(w.components ?? {})) onPage[n] = Math.max(onPage[n] ?? 0, c);
  const inCode = code?.components ?? {};
  const all = [...new Set([...Object.keys(onPage), ...Object.keys(inCode)])].sort((a, b) => (onPage[b] ?? 0) - (onPage[a] ?? 0) || a.localeCompare(b));
  const sum = (k) => read.reduce((s, w) => s + (w.values?.[k] ?? 0), 0);
  const pct = (a, b) => (a + b ? Math.round((100 * a) / (a + b)) : null);
  return {
    components: all.map((n) => ({ name: n, page: onPage[n] ?? 0, code: inCode[n] ?? 0 })),
    onlyPage: code ? all.filter((n) => onPage[n] && !inCode[n]) : [],
    onlyCode: read.length ? all.filter((n) => inCode[n] && !onPage[n]) : [],
    share: { page: pct(sum('system'), sum('byHand')), code: code ? pct(code.fromSystem, code.byHand) : null },
  };
}

const KIND_WORD = { local: 'on this computer', test: 'a test environment', live: 'the live product' };
const listOf = (obj, n = 6) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => `${k} ×${c}`).join(', ');

// One product's report: { product, pages, code, compare, unseen }.
export function runningLines(r) {
  const out = [`\n🌐 What ${r.product} uses of the system, read from its running pages`];
  for (const p of r.pages) {
    out.push(`   ${p.url} (${KIND_WORD[p.kind] ?? 'an address'})${p.kind === 'live' ? ' - a test environment is better: what is measured there is not seen by the product\'s users' : ''}`);
    for (const w of p.widths) {
      if (w.error) { out.push(`     ${w.name}: ${w.error}`); continue; }
      const away = landedElsewhere(p.url, w.landed) ? ` (it sent the browser to ${w.landed}, so this is that page, not the product: give an address that opens without signing in)` : '';
      const comps = Object.keys(w.components).length;
      out.push(`     ${w.name}: ${plural(comps, 'of the system\'s components', 'of the system\'s components')}${comps ? ` (${listOf(w.components)})` : ''}, values: ${w.values.system} the system's, ${w.values.byHand} typed by hand${w.values.onElement ? ` (${w.values.onElement} on the element itself)` : ''}${away}`);
    }
  }
  const c = r.compare;
  if (r.code) {
    out.push(`   The code read says: ${plural(Object.keys(r.code.components).length, 'component', 'components')} of the system${Object.keys(r.code.components).length ? ` (${listOf(r.code.components)})` : ''}, values: ${r.code.fromSystem} from the system's variables, ${r.code.byHand} typed by hand`);
    if (c.share.page != null && c.share.code != null) out.push(`   From the system: ${c.share.page}% of what the page shows, ${c.share.code}% of what the code writes`);
    if (c.onlyPage.length) out.push(`   Only on the page: ${c.onlyPage.join(', ')} (the build adds it, or the code that draws it was not read)`);
    if (c.onlyCode.length) out.push(`   Only in the code: ${c.onlyCode.join(', ')} (not on these pages, or the build drops it)`);
  } else if (c.share.page != null) out.push(`   From the system: ${c.share.page}% of what the page shows. Its code was not read, so this is the only figure`);
  const top = r.pages.flatMap((p) => p.widths.filter((w) => !w.error).flatMap((w) => w.top ?? []));
  const merged = new Map();
  for (const t of top) { const k = `${t.prop} ${t.value}`; const m = merged.get(k); if (!m || m.count < t.count) merged.set(k, t); }
  const most = [...merged.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  if (most.length) out.push(`   Typed by hand most often: ${most.map((t) => `${t.prop} ${t.value} ×${t.count} (${t.where})`).join(' · ')}`);
  for (const u of r.unseen ?? []) out.push(`   Not seen: ${u}`);
  return out;
}

export function runningMarkdown(r, { at = null } = {}) {
  const out = [`## Measured on its running pages${at ? ` (${at})` : ''}`, ''];
  out.push('| Page | Width | System components | System values | Typed by hand | On the element |', '|---|---|---|---|---|---|');
  for (const p of r.pages) for (const w of p.widths) out.push(w.error ? `| ${p.url} | ${w.name} | ${w.error} | | | |` : `| ${p.url} | ${w.name} | ${Object.keys(w.components).length} | ${w.values.system} | ${w.values.byHand} | ${w.values.onElement} |`);
  out.push('');
  if (r.compare.components.length) {
    out.push('| Component | On the page | In the code |', '|---|---|---|', ...r.compare.components.map((x) => `| ${x.name} | ${x.page} | ${x.code} |`), '');
  }
  const c = r.compare;
  if (c.share.page != null) out.push(`From the system: ${c.share.page}% of what the page shows${c.share.code != null ? `, ${c.share.code}% of what the code writes` : ''}.`, '');
  return out.join('\n');
}

// The theme's text, from the paths the project names.
export function themeText(ROOT, cfg = {}) {
  return [cfg.paths?.themeCSS ?? 'src/theme.css', ...[cfg.paths?.pluginCSS ?? []].flat()].flat().map((p) => resolve(ROOT, p)).filter((p) => existsSync(p) && /\.(css|scss|less)$/i.test(extname(p))).map((p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } }).join('\n');
}
