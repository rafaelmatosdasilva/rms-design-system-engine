// page-driver.mjs - one way to open a page and run a script in it, whichever browser draws it.
//
// The engine's measurements are plain JavaScript run in the page (a computed style, a size, where the focus went),
// so they carry over to any browser as they are. What differs is how a page is opened, sized and put in a colour
// scheme, and that is all this layer holds: Chrome through its DevTools protocol (cdp.mjs), Firefox through WebDriver
// BiDi (bidi.mjs), Safari through the WebDriver macOS ships (webdriver.mjs). None needs anything installed but the
// browser itself. When Playwright is here (playwright.mjs: the project's, or the engine's pinned copy) it opens the
// browsers it has instead, the same page API over it, so every check runs the same either way; and it brings WebKit
// where Safari is not, on Linux and Windows. DESIGN_SYSTEM_ENGINE_PLAYWRIGHT=none keeps the engine's own drivers.
//
//   openBrowser(name, path, { scheme })   → { name, label, version, scheme, driver, page(url) → page, close() }
//   page                                   → { evaluate(expr), setViewport(w, h), press(key, { alt, shift }), shot() → PNG, close() }
//
// `scheme` is the colour scheme the whole browser draws in ('light' unless asked). Chrome can change it per page,
// Firefox takes it at start (one browser a scheme), and Safari draws in the Mac's own appearance: its `scheme` is
// null, and a caller leaves untried there what asks for a scheme Safari cannot be put in.
import { launchChrome, connectCDP, openPage, waitForTrue } from './cdp.mjs';
import { launchFirefox, connectBiDi, bidiPage, RETRY } from './bidi.mjs';
import { launchSafari, webdriverSession, webdriverPage } from './webdriver.mjs';
import { playwrightHere, drivenBy, loadPlaywright } from './playwright.mjs';

export const LABEL = { chrome: 'Chrome', firefox: 'Firefox', webkit: 'WebKit' };
const LOADED = 'document.readyState === "complete"';
// The keys a pass presses, in each protocol's terms: Chrome's key and code, and the WebDriver code point Firefox and
// Safari take (the same in BiDi and in classic WebDriver).
export const KEYS = { Tab: { key: 'Tab', code: 'Tab', vk: 9, wd: '\uE004' } };
const WD_ALT = '\uE00A', WD_SHIFT = '\uE008';
// The WebDriver actions for one key press, with its modifiers held around it.
export function keyActions(key, { alt = false, shift = false } = {}) {
  const mods = [alt && WD_ALT, shift && WD_SHIFT].filter(Boolean);
  return [{ type: 'key', id: 'keyboard', actions: [...mods.map((m) => ({ type: 'keyDown', value: m })), { type: 'keyDown', value: KEYS[key].wd }, { type: 'keyUp', value: KEYS[key].wd }, ...mods.reverse().map((m) => ({ type: 'keyUp', value: m }))] }];
}

async function waitFor(evaluate, expression, { attempts = 100, intervalMs = 50 } = {}) {
  for (let i = 0; i < attempts; i++) {
    if (await evaluate(expression).catch(() => false) === true) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

async function chrome(path, { scheme = 'light' } = {}) {
  const b = await launchChrome(path, { tmpPrefix: 'page-driver-' });
  // A browser that opened but never answered is closed here, as Safari's is: left running, it held the whole run open.
  let cdp;
  try { cdp = await connectCDP(b.wsUrl); } catch (e) { b.kill(); throw e; }
  const { send, close } = cdp;
  // Its version, as Chrome says it ("Chrome/131.0.6778.85", "HeadlessChrome/..." when headless).
  const version = String((await send('Browser.getVersion').catch(() => null))?.product ?? '').split('/')[1] || null;
  return {
    scheme,
    version,
    page: async (url, { width = 1280, height = 800 } = {}) => {
      const { targetId, sessionId } = await openPage(send, 'about:blank');
      const setViewport = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, sessionId);
      await setViewport(width, height);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
      await send('Page.navigate', { url }, sessionId);
      await waitForTrue(send, sessionId, `location.href !== "about:blank" && ${LOADED}`, { tolerateErrors: true });
      const evaluate = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result?.value ?? null;
      };
      // A real key press, as a person makes it: Tab moves the focus the way the browser itself decides.
      const press = async (key, { alt = false, shift = false } = {}) => {
        const k = KEYS[key];
        const modifiers = (alt ? 1 : 0) | (shift ? 8 : 0);
        for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers }, sessionId);
      };
      // A picture of the whole page, as a PNG.
      const shot = async () => {
        const [w, h] = (await evaluate('[document.documentElement.scrollWidth, document.documentElement.scrollHeight]')) ?? [width, height];
        return Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 }, captureBeyondViewport: true }, sessionId)).data, 'base64');
      };
      return { evaluate, setViewport, press, shot, close: () => send('Target.closeTarget', { targetId }).catch(() => {}) };
    },
    close: async () => { await close?.(); b.kill(); },
  };
}

// A Firefox that has lost its tabs for good is started again. On GitHub's Windows runners a Firefox could reach a state
// where every new tab lost its browsing context as it loaded, the reopens bidi.mjs makes included, so every page a pass
// opened after that said Not tried (24 November 2026: "used", "drag" and "plain" in one pass). A page that cannot be
// opened for that reason gets a fresh Firefox, at most RESTARTS times a browser, so a Firefox that cannot hold a tab at
// all still ends the pass and says why.
export const RESTARTS = 2;
async function startFirefox(path, scheme) {
  const b = await launchFirefox(path, { scheme });
  // Found on a test run: Firefox opened its WebDriver BiDi port and then never answered session.new. The error was
  // thrown, but Firefox and its socket were left open, and the run waited on them for five hours.
  let bidi;
  try { bidi = await connectBiDi(b.wsUrl); } catch (e) { b.kill(); throw e; }
  return { b, bidi };
}
// A step that kept meeting the same fault (bidi.mjs TRIES) escalates to here: a lost context Firefox never recovered
// from, or a Firefox that stopped answering at all, is met by starting it again. Both read the same from outside.
export async function firefoxPages(start, { restarts = RESTARTS, gone = RETRY } = {}) {
  let now = await start(), left = restarts;
  const stop = async (x) => { try { await x.bidi.close(); } catch { /* already gone */ } x.b.kill(); };
  return {
    version: now.bidi.version ?? null,
    page: async (url, size) => {
      for (;;) {
        try { const p = await bidiPage(now.bidi.send, url, size); await waitFor(p.evaluate, LOADED); return p; } catch (e) {
          if (!gone.test(String(e?.message)) || left <= 0) throw e;
          left--;
          await stop(now);
          now = await start();
        }
      }
    },
    close: () => stop(now),
  };
}
async function firefox(path, { scheme = 'light' } = {}) {
  const ff = await firefoxPages(() => startFirefox(path, scheme));
  return { scheme, version: ff.version, page: ff.page, close: ff.close };
}

async function webkit(path) {
  const b = await launchSafari(path);
  let session;
  try { session = await webdriverSession(b.base); } catch (e) { b.kill(); throw e; }
  return {
    scheme: null,
    version: session.version ?? null,
    // Safari runs one session at a time, so one page at a time: a page is the session's window.
    page: async (url, size) => { const p = await webdriverPage(session, url, size); await waitFor(p.evaluate, LOADED); return { ...p, close: async () => {} }; },
    close: async () => { await session.close(); b.kill(); },
  };
}

// The same browser and page, through Playwright. Chrome is the one found on the computer (`path`); Firefox and WebKit
// are Playwright's own builds, so `path` is not theirs to take. Every scheme can be set, WebKit's too.
const PW_TYPE = { chrome: 'chromium', firefox: 'firefox', webkit: 'webkit' };
const PW_KEY = { Tab: 'Tab' };
async function viaPlaywright(name, path, { scheme = 'light', here = playwrightHere() } = {}) {
  const pw = await loadPlaywright(here);
  const browser = await pw[PW_TYPE[name]].launch({ headless: true, ...(name === 'chrome' && path ? { executablePath: path } : {}) });
  return {
    scheme,
    version: (() => { try { return browser.version() || null; } catch { return null; } })(),
    page: async (url, { width = 1280, height = 800 } = {}) => {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: scheme });
      try {
        const page = await context.newPage();
        // A large page (a whole control center in one file) takes Firefox longer than Playwright's 30 seconds to load: as
        // long as the engine's own drivers give it.
        await page.goto(url, { waitUntil: 'load', timeout: 120000 });
        // An expression, as the engine's own drivers take it: its value, a promise awaited, and nothing as null.
        const evaluate = async (expression) => (await page.evaluate(expression)) ?? null;
        const setViewport = (w, h) => page.setViewportSize({ width: w, height: h });
        const press = (key, { alt = false, shift = false } = {}) => page.keyboard.press([alt && 'Alt', shift && 'Shift', PW_KEY[key] ?? key].filter(Boolean).join('+'));
        const shot = () => page.screenshot({ fullPage: true });
        return { evaluate, setViewport, press, shot, close: () => context.close().catch(() => {}) };
      } catch (e) { await context.close().catch(() => {}); throw e; }
    },
    close: () => browser.close().catch(() => {}),
  };
}

const OPEN = { chrome, firefox, webkit };

// `driver` forces one ('engine' or 'playwright'), for the tests that hold the two to the same answers.
export async function openBrowser(name, path, opts = {}) {
  if (!OPEN[name]) throw new Error(`no driver for ${name}`);
  const driver = opts.driver ?? drivenBy(name, { path });
  const b = driver === 'playwright' ? await viaPlaywright(name, path, opts) : await OPEN[name](path, opts);
  return { name, label: LABEL[name], driver, ...b };
}
