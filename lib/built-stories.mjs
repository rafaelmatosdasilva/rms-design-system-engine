// built-stories.mjs - what a built Storybook puts on a component and in it, for a system whose stories are not beside
// its code: a published package has the built ones only, and a component that shows nothing until a page fills it (a
// table's row, a card with no title) was drawn blank.
//
//   builtStories(ROOT, cfg, groups) → { [name]: { attrs, props, html, round, nested, vars } } the groups its Storybook draws:
//                                     what the story wrote on its element, what it put inside, and the custom elements it sits in,
//                                     with vars: what those hand down to it (a list's room for its marker)
//   readStory(tags)                 → the expression that reads them in a story's own page
//
// The stories run in the team's own build, on a port of this computer. A component's own stories are read first, then
// one with no story of its own (a table's cell) is read in whichever of the others holds it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { staticBuild, serveStatic, storiesByComponent, fileComponentOf, sameComponent, storyUrl, STORY_READY } from './storybook-stories.mjs';
import { buildHash } from './storybook-docs.mjs';

const VERSION = 3;   // raised when what is read of a story changes
const TABS = 4, TRIES = 3, MOST = 60000;   // stories read at once, how many of its own are tried, and the most a component's content may be

// What the elements round one hand down to it, as the variables its own styles read: { '--row-inset': '4rem' }, those only
// that say something else once a copy of it stands alone. A colour is left out: it changes with the theme, and what is
// handed down is read in one. Written once for the story's own page and for the harness (lit-harness.mjs).
export const HANDED = `const dseVars = (el) => {
  const names = new Set(), take = (css) => { for (const m of String(css).matchAll(/var\\(\\s*(--[\\w-]+)/g)) names.add(m[1]); };
  const go = (e) => { const r = e.shadowRoot; if (r) { for (const s of r.adoptedStyleSheets || []) { try { for (const x of s.cssRules) take(x.cssText); } catch { /* another site's */ } } for (const s of r.querySelectorAll('style')) take(s.textContent); for (const x of r.querySelectorAll('*')) go(x); } for (const x of e.children) go(x); };
  go(el); const s = getComputedStyle(el), out = {}; for (const n of names) out[n] = s.getPropertyValue(n).trim(); return out;
};
const dseHanded = (inside, alone) => Object.fromEntries(Object.entries(dseVars(inside)).filter(([n, v]) => v && v !== getComputedStyle(alone).getPropertyValue(n).trim() && !CSS.supports('color', v)));
`;

export function readStory(tags) {
  return `(async () => {
  ${HANDED}
  const root = document.querySelector('#storybook-root, #root'); if (!root) return {};
  await new Promise((r) => setTimeout(r, 60));
  const SKIP = /^(class|style|id|slot|hidden|inert|role|tabindex)$|^on|^data-(?:v-|dse)/;
  const plain = (v) => { if (v === null || typeof v === 'function' || v instanceof Node) return undefined; try { const s = JSON.stringify(v); return s && s.length < 20000 && !/"(?:_\\$litType\\$|strings)"/.test(s) ? JSON.parse(s) : undefined; } catch { return undefined; } };
  // The properties the story set that no attribute says: those the element takes, other than what a new one starts with.
  const fresh = {};
  const own = (el) => {
    const t = el.localName, types = el.constructor.elementProperties, out = {}; if (!types || !t.includes('-')) return out;
    const start = fresh[t] ??= document.createElement(t);
    for (const [k, p] of types) {
      if (typeof k !== 'string' || !/^[A-Za-z]/.test(k) || (p && p.state)) continue;
      const name = p && p.attribute === false ? null : typeof (p && p.attribute) === 'string' ? p.attribute : k.toLowerCase();
      if (name && el.hasAttribute(name)) continue;
      const v = plain(el[k]); if (v === undefined || JSON.stringify(v) === JSON.stringify(plain(start[k]))) continue;
      out[k] = v;
    }
    return out;
  };
  const attrs = (el) => Object.fromEntries([...el.attributes].filter((a) => !SKIP.test(a.name)).map((a) => [a.name, a.value]));
  // It shows something: words or a picture, in it or in what it draws itself.
  const shows = (n) => (n.nodeType === 3 ? !!n.textContent.trim() : /^(svg|img|canvas|video|input|textarea|select)$/i.test(n.localName || '') || (!/^(style|script|template)$/i.test(n.localName || '') && [...n.childNodes, ...(n.shadowRoot ? n.shadowRoot.childNodes : [])].some(shows)));
  const out = {};
  for (const tag of ${JSON.stringify(tags)}) {
    const all = [...root.querySelectorAll(tag)], el = all.find(shows) || all[0]; if (!el) continue;
    const inside = el.cloneNode(true); for (const x of inside.querySelectorAll('script')) x.remove();
    const nested = [...el.querySelectorAll('*')].map((x, i) => [i, own(x)]).filter(([, p]) => Object.keys(p).length);
    const round = []; for (let p = el.parentElement; p && p !== root; p = p.parentElement) if (p.localName.includes('-')) round.unshift([p.localName, Object.entries(attrs(p))]);
    const html = inside.innerHTML.replace(/<!--[\\s\\S]*?-->/g, '').trim();
    if (html.length > ${MOST}) continue;
    let vars = {};
    if (round.length) try { const alone = el.cloneNode(false); root.append(alone); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); vars = dseHanded(el, alone); alone.remove(); } catch { vars = {}; }
    out[tag] = { attrs: attrs(el), props: own(el), html, round, nested, vars, shows: shows(el) };
  }
  return out;
})()`;
}

// Read once for each build of the Storybook, and kept with what the engine writes: the page, the checks and the
// Playground all draw from the one reading.
export async function builtStories(ROOT, cfg, groups, opts = {}) {
  const dir = staticBuild(ROOT, cfg), want = groups.filter((g) => /^[a-z][a-z0-9]*-[a-z0-9-]*$/.test(g.tag ?? '')).map((g) => ({ name: g.name, tag: g.tag }));
  if (!dir || !want.length || typeof WebSocket === 'undefined') return {};
  const out = resolve(ROOT, cfg.out ?? '.design-system-engine-out'), file = join(out, 'built-stories.json'), build = `${VERSION} ${buildHash(dir)}`;
  let kept = null; try { kept = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none kept */ }
  if (kept?.build !== build) kept = { build, asked: [], stories: {} };
  const asked = new Set(kept.asked), left = want.filter((g) => !asked.has(g.name));
  if (left.length) {
    const read = await readBuilt(dir, left, opts);
    if (read) {
      kept = { build, asked: [...kept.asked, ...left.map((g) => g.name)], stories: { ...kept.stories, ...read } };
      try { mkdirSync(out, { recursive: true }); writeFileSync(file, JSON.stringify(kept)); } catch { /* used, unsaved */ }
    }
  }
  return Object.fromEntries(want.filter((g) => kept.stories[g.name]).map((g) => [g.name, kept.stories[g.name]]));
}

// → the same for the groups asked for, read in Chrome, or null when it could not be.
async function readBuilt(dir, want, { chromePath = null } = {}) {
  let index = null; for (const f of ['index.json', 'stories.json']) { try { index = JSON.parse(readFileSync(join(dir, f), 'utf8')); break; } catch { /* the other */ } }
  const by = index ? storiesByComponent(index) : {}, names = Object.keys(by);
  const stories = Object.values(index?.entries ?? index?.stories ?? {}).filter((e) => (e?.type ?? 'story') === 'story' && e.id && fileComponentOf(e));
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('./cdp.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true }); if (!chrome || !names.length) return null;
  const tags = want.map((g) => g.tag), found = {}, better = (tag, r) => { const was = found[tag]; if (!was || (!was.shows && r.shows)) found[tag] = r; };
  let server = null, browser = null, cdp = null;
  try {
    server = await serveStatic(dir); browser = await launchChrome(chrome, { tmpPrefix: 'dse-stories-' }); cdp = await connectCDP(browser.wsUrl);
    const jobs = want.map((g) => ({ tag: g.tag, ids: (by[names.find((n) => sameComponent(n, g.name))] ?? stories.filter((e) => sameComponent(fileComponentOf(e) ?? '', g.name))).slice(0, TRIES).map((s) => s.id) })).filter((j) => j.ids.length);
    const others = {};   // a tag seen in another component's story, kept for one with none of its own
    const work = async () => {
      const { sessionId } = await openPage(cdp.send, 'about:blank');
      for (let j; (j = jobs.shift());) for (const id of j.ids) {
        await cdp.send('Page.navigate', { url: storyUrl(server.url, id) }, sessionId);
        if (!(await waitForTrue(cdp.send, sessionId, `document.readyState === 'complete' && (${STORY_READY})`, { attempts: 200, intervalMs: 50, tolerateErrors: true }))) continue;
        const r = (await cdp.send('Runtime.evaluate', { expression: readStory(tags), awaitPromise: true, returnByValue: true }, sessionId))?.result?.value ?? {};
        for (const [t, x] of Object.entries(r)) if (t === j.tag) better(t, x); else if (!others[t] || (!others[t].shows && x.shows)) others[t] = x;
        if (found[j.tag]?.shows) break;
      }
    };
    await Promise.all(Array.from({ length: Math.min(TABS, jobs.length) }, work));
    for (const [t, x] of Object.entries(others)) if (!found[t]) found[t] = x;
  } catch { return null; }
  finally { try { cdp?.close(); } catch { /* gone */ } browser?.kill(); await server?.close(); }
  return Object.fromEntries(want.filter((g) => found[g.tag]).map((g) => { const { shows: _, ...x } = found[g.tag]; return [g.name, x]; }));
}
