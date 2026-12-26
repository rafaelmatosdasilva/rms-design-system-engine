// theme-page.mjs - each colour mode measured on its own page background.
//
// A component with no background of its own is read on what is behind it. When a mode is switched by a class or an
// attribute on the root (a dark theme set by data-theme), the page around the components does not follow: the control
// center's stage keeps its own light colour and a live page with no background keeps the browser's white canvas. The
// dark theme's light text is then read on white, fails, and a dark text colour is proposed that would break the real
// dark theme. So, after each mode is switched on, the system's own page background is painted behind every component
// it measures: on the stages of a page that draws them (the control center's previews), and on the root of a page that
// paints no background of its own. It is painted as the token itself (var(--…)), so it follows every mode. Nothing is
// painted when the system has no page background token, or on a page that paints its own.
//
//   pageSurface(names)              → the system's page background token among custom property names | null
//   paintThemePage({ stage })       → { apply, undo }: in-page expressions that paint it and take it off
//   withThemePage(sw, { stage })    → a mode switch (modeSwitch) that paints the page after switching the mode
//
// Pure: the expressions run in the page.

// The page's own chrome is never the system's surface: the control center's and the engine's own properties.
const OWN = /^--(cc|dse|design-system-engine)-/i;
const PATTERNS = [
  // app or page background, canvas (token-jobs.mjs)
  /(?:^--|-)(?:(?:app|page)[-_]?(?:background|surface|bg)|canvas)(?![a-z])/i,
  // a surface or background on its own, or named for the page (--surface, --bg-default, --background-body)
  /^--(?:colou?r-)?(?:surface|background|bg)(?:-(?:page|default|base|primary|app|body|canvas))?(?:-colou?r)?$/i,
  // the same words further in a longer name (--color-background-page, --sys-surface-default)
  /(?:surface|background|bg)[-_](?:page|default|base|app|body|canvas)(?![a-z])/i,
];

export function pageSurface(names = []) {
  const ok = [...new Set(names)].filter((n) => typeof n === 'string' && n.startsWith('--') && !OWN.test(n));
  for (const re of PATTERNS) { const hit = ok.filter((n) => re.test(n)).sort((a, b) => a.length - b.length || a.localeCompare(b))[0]; if (hit) return hit; }
  return null;
}

// The variable a system's own CSS paints its page with (html, body or :root, background: var(--…)), the surest name of
// its page background whatever it is called (--semantic-surface-elevationMedium). → '--…' | null
export function paintedSurface(cssText = '') {
  for (const m of String(cssText).matchAll(/(?:^|[},;\s])(?:html|body|:root)\s*(?:,\s*(?:html|body|:root)\s*)*\{([^}]*)\}/g)) {
    const v = /(?:^|;|\s)background(?:-color)?\s*:\s*var\(\s*(--[\w-]+)/i.exec(m[1]);
    if (v && !OWN.test(v[1])) return v[1];
  }
  return null;
}

// The places a page draws components on: the control center's stages, every kind it has.
export const CONTROL_CENTER_STAGES = '.pg-preview, .pg-preview-col, .pg-frame, .pg-compare-stage, .cc-wi-view, .cc-cgrid-stage';
const MARK = 'design-system-engine-theme-page';

// The text colour and the dark surface named beside a page surface, in the words systems use for them
// (--color-background-default → --color-content-default, --color-background-knockout): candidates, the likeliest first.
export function inkBeside(surface) {
  return ['content', 'text', 'foreground', 'fg', 'ink'].flatMap((w) => [surface.replace(/(?:background|surface|bg)/i, w), surface.replace(/(?:background|surface|bg)/i, w).replace(/-(?:page|app|body|canvas|base)$/i, '-default')]);
}
export function inverseBeside(surface) {
  const words = ['inverse', 'inverted', 'knockout', 'reverse', 'on-dark'], last = /[-_](?:page|default|base|primary|app|body|canvas)$/i;
  return words.flatMap((w) => [surface.replace(last, '') + '-' + w, surface.replace(last, '') + '-' + w + '-default']);
}
// The examples of a variant whose name says it is for a dark surface, as every harness labels its examples.
const DARK_PROPS = ['inverted', 'inverse', 'isInverted', 'isInverse', 'knockout', 'onDark', 'reversed'];
export const ON_INVERSE = `:is(${DARK_PROPS.flatMap((p) => [`[data-dse-case="${p}=true" i]`, `[data-dse-case^="${p}=true," i]`, `[data-dse-case*=", ${p}=true" i]`]).join(', ')})`;

export function paintThemePage({ stage = null } = {}) {
  const apply = `(() => {
    if (document.getElementById(${JSON.stringify(MARK)})) return;
    const pick = ${pageSurface.toString().replace(/^function pageSurface/, 'function')};
    const OWN = ${OWN}, PATTERNS = [${PATTERNS.join(', ')}];
    const names = new Set(), painted = [];
    // What the system's own CSS paints its page with (html, body, :root), whatever it is named (paintedSurface).
    const ROOTS = /^\\s*(html|body|:root)(\\s*,\\s*(html|body|:root))*\\s*$/i, BG = /background(?:-color)?\\s*:\\s*var\\(\\s*(--[\\w-]+)/i;
    const walk = (rules) => { for (const r of rules) { if (r.style && r.selectorText && ROOTS.test(r.selectorText)) { const v = BG.exec(r.style.cssText); if (v && !OWN.test(v[1])) painted.push(v[1]); } if (r.style) for (let i = 0; i < r.style.length; i++) if (r.style[i].startsWith('--')) names.add(r.style[i]); if (r.cssRules) { try { walk(r.cssRules); } catch (e) {} } if (r.styleSheet) { try { walk(r.styleSheet.cssRules); } catch (e) {} } } };
    for (const sh of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) { try { walk(sh.cssRules); } catch (e) {} }
    const cs = getComputedStyle(document.documentElement);
    for (let i = 0; i < cs.length; i++) if (cs[i].startsWith('--')) names.add(cs[i]);
    const opaque = (c) => { const m = String(c).match(/^rgba?\\(([^)]+)\\)/); if (!m) return false; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p[3] === undefined || parseFloat(p[3]) >= 1; };
    // Only a token that is set in this mode and paints a solid colour stands for the page.
    const probe = document.createElement('div'); (document.body || document.documentElement).appendChild(probe);
    let surface = null; const left = [...names].filter((n) => cs.getPropertyValue(n).trim() !== '');
    for (let i = 0; i < 4 + painted.length && !surface; i++) { const n = painted.shift() ?? pick(left); if (!n) break; probe.style.backgroundColor = 'var(' + n + ')'; if (opaque(getComputedStyle(probe).backgroundColor)) surface = n; else left.splice(left.indexOf(n), 1); }
    probe.remove();
    if (!surface) return;
    const where = [];
    const stage = ${JSON.stringify(stage)};
    if (stage && document.querySelector(stage)) where.push(stage);
    // A page that paints nothing behind its content shows the browser's canvas: the page's root is painted instead.
    if (!opaque(cs.backgroundColor) && !(document.body && opaque(getComputedStyle(document.body).backgroundColor))) where.push(':root');
    // The engine's own page of examples (#dse-harness) paints a plain white of its own, which is no theme's: the theme's
    // surface is painted there too, with the theme's own text colour for what a component leaves to the page around it.
    const examples = !!document.getElementById('dse-harness'), solid = (n) => { if (!n || cs.getPropertyValue(n).trim() === '') return false; const d = document.createElement('div'); document.body.appendChild(d); d.style.backgroundColor = 'var(' + n + ')'; const ok = opaque(getComputedStyle(d).backgroundColor); d.remove(); return ok; };
    if (examples && !where.includes(':root')) where.push('body');
    if (!where.length) return;
    const besides = (f) => f(surface).find((n) => n !== surface && solid(n)) ?? null;
    const inkOf = ${inkBeside}, darkOf = ${inverseBeside};
    const more = !examples ? [] : [[besides(inkOf), (v) => 'body { color: var(' + v + ') !important; }'],
      // An example of a variant made for a dark surface (inverted, knockout, on dark) stands on the system's own one, as
      // the product puts it there, in the text colour of that surface: read on the light page, every one of them would fail for where it was drawn.
      [besides(darkOf), (v) => { const ink = inkOf(v).find((n) => n !== v && solid(n)); return ${JSON.stringify(ON_INVERSE)} + ' { background-color: var(' + v + ') !important;' + (ink ? ' color: var(' + ink + ') !important;' : '') + ' }'; }]].filter(([v]) => v).map(([v, css]) => css(v));
    const s = document.createElement('style'); s.id = ${JSON.stringify(MARK)};
    s.textContent = where.map((w) => ':is(' + w + '):not(#dse-none) { background-color: var(' + surface + ') !important; background-image: none !important; }').concat(more).join('\\n');
    document.head.appendChild(s);
  })()`;
  const undo = `document.getElementById(${JSON.stringify(MARK)})?.remove()`;
  return { apply, undo };
}

// A mode switch that paints the mode's page background once the mode is on, and takes it off before the mode is undone.
export function withThemePage(sw, { stage = null } = {}) {
  if (!sw || sw.unsupported) return sw;
  const p = paintThemePage({ stage });
  return { ...sw, apply: sw.apply ? `${sw.apply}; ${p.apply}` : p.apply, undo: sw.undo ? `${p.undo}; ${sw.undo}` : p.undo };
}
