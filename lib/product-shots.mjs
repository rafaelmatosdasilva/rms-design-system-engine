// product-shots.mjs - a picture of each product's own page, and where each design system component sits on it, for the
// control center's "Used in" area. Taken in Chrome from the built page each time the control center is built, so it is always
// the product as it is now; a product can give a picture of its own instead (controlCenter.plugins[].image).
//
// productShots(ROOT, products, components) → { [key]: { shot, w, h, boxes: { [component]: [[x, y, w, h]] }, from } }
//   products: [{ key, page?, image? }] (page: the product's built HTML, from the project root; image: a picture of its own)
//   components: [{ name, cls }] (cls: the component's class, without its dot)
// No Chrome, or a page that does not open: that product has no picture, and the control center shows its card without one.

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

// The window a product opens in, when its code says (a Figma plugin's showUI(__html__, { width, height })).
export function windowSize(text = '') {
  const m = /showUI\s*\([^)]*?width\s*:\s*([\d.e+]+)[^)]*?height\s*:\s*([\d.e+]+)/.exec(String(text));
  const w = m && Number(m[1]), h = m && Number(m[2]);
  return w > 0 && h > 0 ? { w: Math.round(w), h: Math.round(h) } : null;
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

export async function productShots(ROOT, products = [], components = [], { chromePath = null, maxBytes = 1_500_000, settleMs = 600, scheme = null, scale = 1, accent = false } = {}) {
  const out = {};
  const pages = [];
  for (const p of products) {
    // the product's own picture, when its folder has one where projects keep it (docs/preview.png, a screenshot)
    // A picture the product keeps of itself comes first: a product's first screen may wait on its host (a Figma plugin
    // on Figma's data), so taken here it shows empty or loading (the owner's page, 9 December 2026). Its built page is
    // pictured only when it keeps none.
    if (!p.image && p.page) {
      const dir = dirname(resolve(ROOT, p.page));
      const found = ['docs/preview', 'docs/screenshot', 'preview', 'screenshot', 'docs/cover', '.github/preview'].flatMap((b) => ['.png', '.jpg', '.jpeg', '.webp'].map((e) => join(dir, b + e))).find(existsSync);
      if (found) p.image = found;
    }
    if (p.image) {
      const abs = resolve(ROOT, p.image);
      const mime = MIME[extname(abs).toLowerCase()];
      if (mime && existsSync(abs) && readFileSync(abs).length <= maxBytes) out[p.key] = { shot: `data:${mime};base64,${readFileSync(abs).toString('base64')}`, boxes: {}, from: 'image' };
      continue;
    }
    if (p.page && existsSync(resolve(ROOT, p.page))) pages.push(p);
  }
  if (!pages.length) return out;
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('./cdp.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true });
  if (!chrome || typeof WebSocket === 'undefined') return out;
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-shots-' });
    cdp = await connectCDP(browser.wsUrl);
    const { send } = cdp;
    const sels = components.filter((c) => c.cls && /^[A-Za-z_-][\w-]*$/.test(c.cls)).map((c) => [c.name, '.' + c.cls]);
    for (const p of pages) {
      const abs = resolve(ROOT, p.page);
      // its window: what its code next to the page asks for, else a desktop window
      const size = p.size ?? ['code.js', 'main.js', 'dist/code.js'].map((f) => join(dirname(abs), f)).filter(existsSync).map((f) => windowSize(readFileSync(f, 'utf8'))).find(Boolean) ?? { w: 1000, h: 700 };
      try {
        const { targetId, sessionId } = await openPage(send, 'about:blank');
        await send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: scale, mobile: false }, sessionId);
        // light or dark, when asked: a page that follows the system's mode is pictured in that one
        if (scheme) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
        await send('Page.navigate', { url: pathToFileURL(abs).href }, sessionId);
        if (!(await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { attempts: 200, intervalMs: 50, tolerateErrors: true }))) { await send('Target.closeTarget', { targetId }); continue; }
        await new Promise((r) => setTimeout(r, settleMs));   // its first render, fonts and icons (longer for a web app that loads its data first)
        const expr = `(() => { const out = {}; const W = innerWidth, H = innerHeight;
          for (const [name, sel] of ${JSON.stringify(sels)}) {
            const boxes = [];
            for (const el of document.querySelectorAll(sel)) {
              const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
              if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) continue;
              boxes.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]);
              if (boxes.length >= 12) break;
            }
            if (boxes.length) out[name] = boxes;
          }
          return out; })()`;
        const boxes = (await send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId)).result?.value ?? {};
        const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72, clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 } }, sessionId);
        // Its accent, when asked: the colour it shows most among its saturated ones (a button, a status, a swatch), read
        // from the picture just taken, for a backdrop of its own. None when it shows only greys.
        let tint = null;
        if (accent && shot?.data) {
          const expr2 = `new Promise((ok) => { const im = new Image(); im.onload = () => { const W = 160, H = Math.round(160 * im.height / im.width), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, bins = new Map();
            for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); if (s < 0.35 || l < 0.2 || l > 0.8) continue;
              let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h = Math.round(((h * 60) + 360) % 360 / 20); const e = bins.get(h) ?? [0, 0, 0, 0]; e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2]; bins.set(h, e); }
            const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0]; ok(top && top[0] > 20 ? '#' + [1, 2, 3].map((k) => Math.round(top[k] / top[0]).toString(16).padStart(2, '0')).join('') : null); }; im.onerror = () => ok(null); im.src = 'data:image/jpeg;base64,${shot.data}'; })`;
          tint = (await send('Runtime.evaluate', { expression: expr2, awaitPromise: true, returnByValue: true }, sessionId)).result?.value ?? null;
        }
        if (shot?.data && shot.data.length * 0.75 <= maxBytes) out[p.key] = { shot: `data:image/jpeg;base64,${shot.data}`, w: size.w, h: size.h, boxes, from: 'page', ...(tint ? { accent: tint } : {}) };
        await send('Target.closeTarget', { targetId });
      } catch { /* this product has no picture */ }
    }
  } catch { /* no browser: no pictures */ }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } }
  return out;
}
