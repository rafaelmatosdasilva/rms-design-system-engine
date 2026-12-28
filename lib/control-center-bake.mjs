// control-center-bake.mjs - the control center's accessibility, tried once in a browser while the page is built.
//
// Each component's Accessibility area (and the Status page) tries every variant in a browser: the Tab stops, names,
// focus, text contrast in every colour mode, the WCAG 2.1 page checks and what it does when used. Done in the viewer's
// browser, that takes minutes for a whole system and shows results that are not final yet. Here --control-center opens the
// page it just wrote in Chrome, has it try every component (shared among a few pages at once, #status?bake=i/n), and
// keeps what each found in the page itself (<script id="cc-a11y-baked">). The page then shows those results at once,
// on the Status page and in every Accessibility area, with nothing running while it is read. A component the page could
// not try here (no Chrome, a time limit) is tried in the viewer's browser as before.
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { dirname } from 'node:path';
import { inlinePage } from './control-center-files.mjs';
import { findChrome, launchChrome, connectCDP, openPage, evaluateLarge, FILE_PAGE_LOADED } from './cdp.mjs';

// Video players a component may embed (a media card's frame in every variant). The check measures the frame element
// (its title), never the player inside it, and dozens of live players keep the pages too busy to answer: never loaded.
export const BLOCKED_PLAYERS = ['*youtube.com/embed/*', '*youtube-nocookie.com/embed/*', '*player.vimeo.com/*', '*fast.wistia.net/embed/*', '*fast.wistia.com/embed/*', '*player.twitch.tv/*', '*dailymotion.com/embed/*', '*loom.com/embed/*'];
// How long one question to a page may take. A page that does not answer in that time is not done yet, never waited
// out for the connection's own two minutes, so the build's time limit is a time and not a count of tries.
export const ASK_MS = 15000;

export const BAKED_ID = 'cc-a11y-baked';
// The results kept with the snapshots, so whoever builds next (a person, the team's pipeline) tries only the components
// that changed since, in each theme: { at, themes: { theme: { name: { sig, live, items, parts } } } }. A theme changes the
// colours contrast is measured on, so each has its own. A *.snapshot.json, so the snapshots store carries it to everyone.
// An older file with one set (results) is the default theme's.
export const RESULTS_FILE = 'a11y-results.snapshot.json';
// What a build measured, over what was saved, never in place of it: a theme or a component that gave nothing this time
// keeps what an earlier build measured (a build out of time once saved four empty themes over a system's results).
export function overSaved(saved, themes) {
  return Object.fromEntries([...new Set([...Object.keys(saved ?? {}), ...Object.keys(themes ?? {})])].map((t) => [t, { ...(saved?.[t] ?? {}), ...(themes?.[t] ?? {}) }]));
}
export function readSaved(path) { try { const j = JSON.parse(readFileSync(path, 'utf8')); return j && typeof j.themes === 'object' ? j.themes : j && typeof j.results === 'object' ? { default: j.results } : {}; } catch { return {}; } }
// The saved results by the page's own themes: a file that calls the default theme by another name (an older build
// named it after the system) has it read as default, when that is the one theme it holds the page does not offer.
export function savedFor(saved, themes) {
  if (!saved || saved.default) return saved ?? {};
  const other = Object.keys(saved).filter((t) => !themes.includes(t));
  if (other.length !== 1) return saved;
  const { [other[0]]: base, ...rest } = saved;
  return { default: base, ...rest };
}
// When the saved results were tried (the file's at), or null.
export function savedAt(path) { try { return JSON.parse(readFileSync(path, 'utf8')).at ?? null; } catch { return null; } }
// The themes the page offers: the default one, and every brand and theme of the system (the choice beside the title).
// The widths the page offers a component at, the system's own (DATA.widths): [{ value, label, px }], none when it names none.
export function widthsOf(html) {
  try { return JSON.parse((/<script[^>]*\bid="(?:cc|sg)-data"[^>]*>([\s\S]*?)<\/script>/.exec(html) ?? [])[1] || '{}').widths ?? []; } catch { return []; }
}
export function themesOf(html) {
  let d; try { d = JSON.parse((/<script[^>]*\bid="(?:cc|sg)-data"[^>]*>([\s\S]*?)<\/script>/.exec(html) ?? [])[1] || '{}'); } catch { d = {}; }
  return ['default', ...(d.brands?.list ?? []).filter((b) => b.key).map((b) => b.key)];
}
const BAKED_RE = new RegExp(`<script id="${BAKED_ID}" type="application/json">[\\s\\S]*?<\\/script>`);

// The page with these results kept in it (any earlier ones replaced), right after the page's data (cc-data), so the
// page's script, which comes after it, reads them as it starts. baked: { at, themes }.
const DATA_RE = /<script[^>]*\bid="(?:cc|sg)-data"[^>]*>[\s\S]*?<\/script>/;
export function withBaked(html, baked) {
  const tag = `<script id="${BAKED_ID}" type="application/json">${JSON.stringify(baked).replace(/</g, '\\u003c')}</script>`;
  if (BAKED_RE.test(html)) return html.replace(BAKED_RE, () => tag);
  const data = DATA_RE.exec(html);
  if (data) return html.slice(0, data.index + data[0].length) + tag + html.slice(data.index + data[0].length);
  const at = html.search(/<script(?![^>]*application\/json)/);
  return at < 0 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}
export function withoutBaked(html) { return html.replace(BAKED_RE, ''); }

// When each task still open was first found: { key: ISO date }, kept with the snapshots so it follows the team, and put
// in the page (<script id="cc-open-since">), which says how long each open task has been open. A task found closed
// (gone from the open ones) leaves it; one found again starts again.
export const OPEN_FILE = 'open-since.snapshot.json';
export const OPEN_ID = 'cc-open-since';
export function readOpenSince(path) { try { const j = JSON.parse(readFileSync(path, 'utf8')); return j && typeof j.since === 'object' ? j.since : {}; } catch { return {}; } }
export function ageOpen(prev = {}, keys = [], now = new Date().toISOString()) {
  const out = {};
  for (const k of [...new Set(keys)].sort()) out[k] = prev[k] ?? now;
  return out;
}
const OPEN_RE = new RegExp(`<script id="${OPEN_ID}" type="application/json">[\\s\\S]*?<\\/script>`);
export function withOpenSince(html, since) {
  const tag = `<script id="${OPEN_ID}" type="application/json">${JSON.stringify(since ?? {}).replace(/</g, '\\u003c')}</script>`;
  if (OPEN_RE.test(html)) return html.replace(OPEN_RE, () => tag);
  const data = DATA_RE.exec(html);
  if (data) return html.slice(0, data.index + data[0].length) + tag + html.slice(data.index + data[0].length);
  const at = html.search(/<script(?![^>]*application\/json)/);
  return at < 0 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}

// How many pages try at once: one a core, up to four, and as many as the machine's memory holds. A large system's page
// grew to some 5 GB by the end of its sweep; four at once on a 16 GB laptop swapped until the build looked stalled.
export const PAGE_BYTES = 5 * 1024 ** 3;
export const jobsFor = ({ cores = cpus().length, memory = totalmem() } = {}) => Math.max(1, Math.min(4, cores, Math.floor((memory * 0.6) / PAGE_BYTES)));
// The components page i of jobs tries, as the page's own sweep shares them out (by name, every jobs-th one).
export const shareOf = (names, i, jobs) => [...names].sort((a, b) => a.localeCompare(b)).filter((_, k) => k % jobs === i);
// Try every component of the page at file in Chrome, in each theme it offers, and keep the results in it. jobs: pages
// trying at once, in one theme at a time.
// → { tried, of, unfinished, unmeasured, dead, errors, ms } | { skipped: why }. unmeasured: the components no page could
// measure (nothing drawn to try, or the wait ran out first), by name. errors: each script error the page threw while trying,
// once; dead: the page's script stopped before it could try anything.
export async function bakeA11y(file, { saved = null, chromePath = process.env.CHROME_PATH || findChrome({ playwright: true }), jobs = jobsFor(), timeoutMs = 60 * 60 * 1000, askMs = ASK_MS, readEveryMs = 60000, say = null, sayEveryMs = 60000 } = {}) {
  if (!chromePath) return { skipped: 'no Chrome found (set CHROME_PATH)' };
  if (typeof WebSocket === 'undefined') return { skipped: 'this Node has no WebSocket (Node 22 or later)' };
  const t0 = Date.now();
  // Results an earlier build kept in the page are taken out; the saved ones (saved: { theme: { name: result } }) go in
  // instead, and the page tries only the components whose signature changed since (its code, the system's CSS, the check).
  const before = readFileSync(file, 'utf8'), clean = withoutBaked(before);
  const themes = themesOf(inlinePage(clean, dirname(file)));   // its data may be a file beside it
  saved = saved && savedFor(saved, themes);
  const start = saved && Object.keys(saved).length ? withBaked(clean, { at: null, themes: saved }) : clean;
  if (start !== before) writeFileSync(file, start);
  const { wsUrl, kill } = await launchChrome(chromePath);
  let ticker = null;
  try {
    const { send, on, close } = await connectCDP(wsUrl, { timeoutMs: 120000 });
    // The time limit is one deadline for the whole bake, by the clock.
    const deadline = t0 + timeoutMs, left = () => deadline - Date.now();
    // A question that gets no answer within askMs (or before the deadline) is answered null: not done yet.
    // Reading what a page measured comes after the deadline too, so `after` gives a question its full askMs even then.
    const ask = (method, params, sessionId, { after = false } = {}) => new Promise((res) => {
      const timer = setTimeout(() => res(null), after ? askMs : Math.max(0, Math.min(askMs, left())));
      send(method, params, sessionId).then((r) => { clearTimeout(timer); res(r); }, () => { clearTimeout(timer); res(null); });
    });
    // The same, for the slices of a large answer: a slice with no answer ends the read.
    const readSend = (method, params, sessionId) => ask(method, params, sessionId, { after: true }).then((r) => { if (r === null) throw new Error(`${method}: no answer within ${askMs / 1000}s`); return r; });
    const value = async (sessionId, expression, opts) => (await ask('Runtime.evaluate', { expression, returnByValue: true }, sessionId, opts))?.result?.value;
    // Polled once a second until true, or until the deadline.
    const until = async (sessionId, expression, intervalMs = 1000) => {
      while (left() > 0) {
        if ((await value(sessionId, expression)) === true) return true;
        await new Promise((r) => setTimeout(r, Math.min(intervalMs, Math.max(0, left()))));
      }
      return false;
    };
    // A page's answer read back in slices, so a large system's results never pass the connection's limit.
    const large = (sessionId, expression) => evaluateLarge(readSend, sessionId, expression).catch(() => null);
    const errors = new Set();
    on('Runtime.exceptionThrown', (p) => errors.add(String(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? '').split('\n')[0]));
    const byTheme = {}, all = [];
    // Said as it goes (say, once a minute): each theme's components measured so far, and the time it has left. Up to an
    // hour of silence after "Trying the accessibility" read as a stalled build to the team that waited through it.
    const tally = {};   // theme → [{ n, of, done }] for each of its pages
    ticker = say ? setInterval(() => {
      const seen = Object.entries(tally).filter(([, ps]) => ps.length);
      if (!seen.length) return;
      const mins = Math.round((Date.now() - t0) / 60000), rest = Math.max(0, Math.round(left() / 60000));
      say(`   ♿ ${mins} min: ` + seen.map(([th, ps]) => `${th} ${ps.every((p) => p.done) ? 'done' : `${ps.reduce((t, p) => t + p.n, 0)} of ${Math.max(0, ...ps.map((p) => p.of))}`}`).join(' · ') + ` (at most ${rest} min left)`);
    }, sayEveryMs) : null;
    ticker?.unref?.();
    // One theme's pages: jobs of them, each trying its share of the components.
    const tryTheme = (theme, jobs) => Promise.all(Array.from({ length: jobs }, async (_, i) => {
        const { targetId, sessionId } = await openPage(send, 'about:blank');
        await send('Network.enable', {}, sessionId).catch(() => {});
        await send('Network.setBlockedURLs', { urls: BLOCKED_PLAYERS }, sessionId).catch(() => {});
        await send('Page.navigate', { url: `file://${file}?brand=${encodeURIComponent(theme)}#status?bake=${i}/${jobs}` }, sessionId);
        // Each page as if it had the focus and a desktop window, so none is held back as a page out of view.
        await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId).catch(() => {});
        await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId).catch(() => {});
        await until(sessionId, FILE_PAGE_LOADED, 50);
        // A page whose script stopped while it was being drawn never tries anything: said at once, never waited out. Only a
        // page that answers no: one too busy to answer in time is still working, read as the others are (a Windows run
        // building four brands at once, 10 December 2026).
        const alive = await value(sessionId, "typeof window.__ccA11yResults === 'function'");
        if (alive === false && left() > 0) { await send('Target.closeTarget', { targetId }).catch(() => {}); return { done: false, dead: true, results: {}, of: 0 }; }
        // What it has measured, read once a minute while it works and kept: a page slows as its sweep goes on, so one
        // read at the end could take longer than its askMs and lose an hour's work (a large system's five themes did).
        const RESULTS = 'JSON.stringify(window.__ccA11yResults ? window.__ccA11yResults() : {})';
        let results = {};
        const keep = (r) => { try { const j = JSON.parse(r || 'null'); if (j && Object.keys(j).length >= Object.keys(results).length) results = j; } catch { /* the last read stays */ } };
        let done = false;
        const mine = { n: 0, of: 0, done: false };
        if (say) (tally[theme] ??= []).push(mine);
        const COUNT = "(() => { const d = self.CC_DATA || {}; return [window.__ccA11yResults ? Object.keys(window.__ccA11yResults()).length : 0, (d.components || []).length]; })()";
        if (alive === true) {
          for (let last = Date.now(), counted = 0; left() > 0;) {
            if ((await value(sessionId, 'window.__ccSweepDone === true')) === true) { done = true; break; }
            if (say && Date.now() - counted >= 10000) { const c = await value(sessionId, COUNT); if (Array.isArray(c)) { mine.n = c[0]; mine.of = c[1] || mine.of; } counted = Date.now(); }
            if (Date.now() - last >= readEveryMs) { keep(await large(sessionId, RESULTS)); last = Date.now(); }
            await new Promise((r) => setTimeout(r, Math.min(1000, Math.max(0, left()))));
          }
        }
        // Read after the deadline too: what the page measured by then is kept, each question still given askMs.
        keep(await large(sessionId, RESULTS));
        const n = await value(sessionId, "((self.CC_DATA || JSON.parse(self.CC_DATA_JSON || (document.getElementById('cc-data') || {}).textContent || '{}')).components || []).length", { after: true });
        // The components it could not measure: the ones its sweep tried with nothing to measure, and, when the wait ran
        // out, the ones of its share it never reached. Said by name, never kept as measured.
        const m = await large(sessionId, `JSON.stringify({ missed: window.__ccSweepMissed ? window.__ccSweepMissed() : [], names: ((self.CC_DATA || JSON.parse(self.CC_DATA_JSON || (document.getElementById('cc-data') || {}).textContent || '{}')).components || []).map(function (c) { return c.name; }) })`);
        let missed;
        try { const j = JSON.parse(m || '{}'); missed = [...(j.missed ?? []), ...(done ? [] : shareOf(j.names ?? [], i, jobs).filter((x) => !results[x]?.live))]; } catch { missed = []; }
        // Every task this page found open (all of the page's, and the accessibility of the components it tried).
        const k = await large(sessionId, 'JSON.stringify(window.__ccOpenKeys ? window.__ccOpenKeys() : null)');
        let open; try { open = JSON.parse(k || 'null'); } catch { open = null; }
        await send('Target.closeTarget', { targetId }).catch(() => {});   // the next theme opens its own pages
        mine.done = true;
        return { done, results, of: n ?? 0, open, missed };
      }));
    // With results saved from an earlier build, a page tries only the components changed since, and loading the page is
    // most of its time: one page a theme, every theme at once (a large system's five themes, four pages each one after
    // another, loaded its 20 MB page twenty times for a handful of components). With nothing saved, every component is
    // tried: a theme at a time, its components shared out among jobs pages.
    if (saved && Object.keys(saved).length) {
      // At most jobs pages at a time, the next theme as one ends: five themes' pages at once on a two-core machine
      // only took turns.
      const each = new Array(themes.length);
      let at = 0;
      await Promise.all(Array.from({ length: Math.min(jobs, themes.length) }, async () => { while (at < themes.length) { const k = at++; each[k] = await tryTheme(themes[k], 1); } }));
      themes.forEach((theme, k) => { byTheme[theme] = Object.assign({}, ...each[k].map((p) => p.results)); all.push(...each[k]); });
    } else for (const theme of themes) {
      const parts = await tryTheme(theme, jobs);
      byTheme[theme] = Object.assign({}, ...parts.map((p) => p.results));
      all.push(...parts);
      if (parts.some((p) => p.dead)) break;   // a page whose script stopped stops in every theme: said once
    }
    if (ticker) clearInterval(ticker);
    close();
    const parts = all;
    writeFileSync(file, withBaked(readFileSync(file, 'utf8'), { at: new Date().toISOString(), themes: byTheme }));
    const reused = saved ? Object.keys(byTheme).reduce((t, th) => t + Object.keys(byTheme[th]).filter((n) => saved[th]?.[n] && saved[th][n].sig === byTheme[th][n].sig).length, 0) : 0;
    const results = byTheme[themes[0]] ?? {};
    // The open tasks, only when every page said them: a page that could not leaves the record as it was.
    const open = parts.every((p) => Array.isArray(p.open)) ? [...new Set(parts.flatMap((p) => p.open))] : null;
    const triedAll = Object.values(byTheme).reduce((t, r) => t + Object.keys(r).length, 0);
    const unmeasured = [...new Set(parts.flatMap((p) => p.missed ?? []))].sort();
    return { results, themes: byTheme, themeList: themes, triedAll, open, reused, tried: Object.keys(results).length, of: Math.max(0, ...parts.map((p) => p.of)), unfinished: parts.filter((p) => !p.done).length, unmeasured, dead: parts.some((p) => p.dead), errors: [...errors], ms: Date.now() - t0 };
  } finally { if (ticker) clearInterval(ticker); kill(); }
}
