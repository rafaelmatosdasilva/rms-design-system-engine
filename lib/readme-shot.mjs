// readme-shot.mjs - pictures of a built control center, the same every time the page is the same.
//
// The engine's README opens on pictures of the public demo's control center. The demo's repository takes them again
// after each of its builds (its readme-pictures workflow), with this script and a list of what to take that lives
// there, so the engine names no design system. To be the same picture whenever the page is the same, everything that
// could move is held still:
//   - the window: a 1920 x 1080 screen drawn 2000 x 1125 (16:9), the size the README has always shown;
//   - the theme: dark (the page follows the system's scheme, and the browser is told it is dark);
//   - the menu: open, 328px wide in the pictures alone (24px over the usual 304, so the areas' names fit; the
//     owner's, 9 December 2026), its rail showing the icons alone, or folded to the rail when the picture asks
//     (the owner's, 9 December 2026);
//   - the time: the page's clock is stopped two minutes after its last check, so "Last checked" reads "2 min ago";
//   - motion: every animation and transition is off, and the caret and scrollbars are hidden.
// Then each is compared with the picture already there by its pixels, not its bytes (two PNG encoders write the same
// picture differently): only a picture that looks different is written.
//
// What to take is a JSON list, one picture each:
//   { "file": "control-center.png", "search": "?brand=…", "hash": "#tokens?view=map&token=…",
//     "lit": "<a map node whose path is lit>", "center": "<a map node scrolled to the middle of its list>",
//     "menu": "folded" }
// search, lit, center and menu are optional; with no list, one picture of the Status page (control-center.png).
//
//   node lib/readme-shot.mjs --page <the built control center's index.html> --out <folder> [--shots <list.json>]
//   → prints "changed" when any picture changed (and which, on stderr), else "same"; writes only the ones that changed.
// Playwright drives Chrome: the engine's pinned copy (node lib/playwright.mjs --fetch) and the Chrome found on the computer.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { playwrightHere, loadPlaywright } from './playwright.mjs';
import { findChrome } from './cdp.mjs';

export const SHOT = { width: 1920, height: 1080, scale: 2000 / 1920, menuWidth: 328 };
export const DEFAULT_SHOTS = [{ file: 'control-center.png', hash: '#status' }];

// A list of pictures, checked: each a .png file name of its own and an address on the page.
export function readShots(text) {
  const list = JSON.parse(text);
  if (!Array.isArray(list) || !list.length) throw new Error('readme-shot: the list of pictures is empty');
  const seen = new Set();
  for (const s of list) {
    if (!s || typeof s.file !== 'string' || !/^[\w.-]+\.png$/.test(s.file)) throw new Error(`readme-shot: "${s?.file}" is not a .png file name`);
    if (seen.has(s.file)) throw new Error(`readme-shot: ${s.file} is listed twice`);
    seen.add(s.file);
    if (typeof s.hash !== 'string' || !s.hash.startsWith('#')) throw new Error(`readme-shot: ${s.file} has no #address`);
    if (s.search != null && !String(s.search).startsWith('?')) throw new Error(`readme-shot: ${s.file}'s search starts with ?`);
    if (s.menu != null && s.menu !== 'folded' && s.menu !== 'open') throw new Error(`readme-shot: ${s.file}'s menu is "open" or "folded"`);
  }
  return list;
}

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

// When the page's last check was made (the build, or a check tried after it, as each component's accessibility is):
// the clock is stopped two minutes after it, so no date on the page is ahead of the clock.
function lastCheckAt(page) {
  const assets = join(dirname(page), 'assets');
  const data = (existsSync(assets) ? readdirSync(assets).filter((f) => /^index\.data\..*\.js$/.test(f)).map((f) => readFileSync(join(assets, f), 'utf8')).join('') : '') + readFileSync(page, 'utf8');
  const times = [...data.matchAll(/"(?:builtAt|at)":"(\d{4}-\d\d-\d\dT[^"]+)"/g)].map((m) => Date.parse(m[1])).filter((t) => t > 0);
  return times.length ? Math.max(...times) : Date.parse('2026-01-01T00:00:00Z');
}

// On the dependency map: one node's path lit, and one node scrolled to the middle of its list, as a person would.
async function onTheMap(tab, { lit, center }) {
  await tab.evaluate(async ({ lit, center }) => {
    const wait = () => new Promise((r) => setTimeout(r, 300));
    if (lit) { document.querySelector(`[data-dep-lit="${CSS.escape(lit)}"]`)?.click(); await wait(); }
    const row = center && document.querySelector(`.cc-dep-node[data-node="${CSS.escape(center)}"]`);
    let box = row?.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (row && box) { const r = row.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += (r.top + r.height / 2) - (b.top + b.height / 2); await wait(); }
  }, { lit: lit ?? null, center: center ?? null });
}

// Every picture, each in a fresh window (nothing one leaves, a theme kept on the device, reaches the next).
export async function takeShots(page, shots = DEFAULT_SHOTS) {
  const found = playwrightHere();
  if (!found) throw new Error('no Playwright: run node lib/playwright.mjs --fetch');
  const { chromium } = await loadPlaywright(found);
  const browser = await chromium.launch({ executablePath: findChrome({ playwright: true }) ?? undefined });
  const out = {};
  try {
    for (const s of shots) {
      const ctx = await browser.newContext({ viewport: { width: SHOT.width, height: SHOT.height }, deviceScaleFactor: SHOT.scale, colorScheme: 'dark', reducedMotion: 'reduce', locale: 'en-GB', timezoneId: 'UTC' });
      // The width as a style from the first frame, as if the page were built that wide: set later, by the menu's
      // own script, it moved text a few pixels differently from one run to the next.
      await ctx.addInitScript(([folded, w]) => { const css = () => { const st = document.createElement('style'); st.textContent = `#cc-sidebar { --cc-side-w: ${w}px !important; }`; document.documentElement.appendChild(st); }; if (document.documentElement) css(); else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); css(); } }).observe(document, { childList: true }); try { localStorage.setItem('cc-menu-w', String(w)); localStorage.setItem('cc-rail-compact', '1'); if (folded) localStorage.setItem('cc-menu-folded', '1'); } catch { /* no storage */ } }, [s.menu === 'folded', SHOT.menuWidth]);
      const tab = await ctx.newPage();
      await tab.clock.setFixedTime(lastCheckAt(page) + 2 * 60 * 1000);
      await tab.goto(pathToFileURL(page).href + (s.search ?? '') + s.hash, { waitUntil: 'load' });
      await tab.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } ::-webkit-scrollbar { display: none; } html, * { scrollbar-width: none !important; }' });
      await tab.evaluate(() => document.fonts.ready);
      await tab.waitForTimeout(2500);   // its first render, its icons, its figures and a theme's own fonts
      if (s.lit || s.center) await onTheMap(tab, s);
      await tab.mouse.move(SHOT.width / 2, 200);   // the pointer off anything it would light
      await tab.evaluate(() => document.fonts.ready);
      await tab.waitForTimeout(500);
      out[s.file] = await tab.screenshot({ animations: 'disabled', caret: 'hide', type: 'png' });
      await ctx.close();
    }
  } finally { await browser.close(); }
  return out;
}

// The same picture, pixel for pixel: both drawn in the browser, their pixels read back and compared.
export async function samePixels(a, b) {
  if (!a || !b) return false;
  if (a.equals(b)) return true;
  const { chromium } = await loadPlaywright(playwrightHere());
  const browser = await chromium.launch({ executablePath: findChrome({ playwright: true }) ?? undefined });
  try {
    const tab = await browser.newPage();
    return await tab.evaluate(async ([x, y]) => {
      const px = async (b64) => { const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data }; };
      const [p, q] = [await px(x), await px(y)];
      if (p.w !== q.w || p.h !== q.h) return false;
      for (let i = 0; i < p.d.length; i++) if (p.d[i] !== q.d[i]) return false;
      return true;
    }, [a.toString('base64'), b.toString('base64')]);
  } finally { await browser.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const page = arg('--page', null), dir = arg('--out', null), list = arg('--shots', null);
  if (!page || !existsSync(page) || !dir) { console.error('readme-shot: --page <the built control center\'s index.html> --out <folder> [--shots <list.json>]'); process.exit(2); }
  const shots = await takeShots(resolve(page), list ? readShots(readFileSync(list, 'utf8')) : DEFAULT_SHOTS);
  const changed = [];
  for (const [file, shot] of Object.entries(shots)) {
    const at = join(resolve(dir), file);
    if (await samePixels(existsSync(at) ? readFileSync(at) : null, shot)) continue;
    mkdirSync(resolve(dir), { recursive: true }); writeFileSync(at, shot); changed.push(file);
  }
  console.log(changed.length ? 'changed' : 'same');
  for (const f of changed) console.error(`  ${f}: new picture`);
}
