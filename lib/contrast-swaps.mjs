// contrast-swaps.mjs - every contrast failure as a swap a person can read before anything changes: the token drawn now,
// the one under it, the contrast now, the system's token proposed in its place and the contrast after, in every mode,
// with the components it reaches.
//
// A colour changed in bulk is only safe when each change is seen first. A finding measured in the browser knows the
// colours it read, not the tokens: each colour is named here by the token that holds exactly that value in that mode
// (a token named for the job first, a semantic one before a primitive), or left as its value when none does. Findings
// that share a pair become one row, and the row's proposal is a colour the system already has (contrast-fix.mjs), for
// the same job, at the opacity that keeps its look, a token made for another component only when nothing else passes,
// marked as borrowed, and never a new value.
//
//   nameColour(value, tokens, job)          → { token, also } | null      tokens: { <token>: colour } of one mode
//   modeOf(theme, palette)                  → the palette's mode for a theme name (null when it cannot be told)
//   swapRows(findings, { palette, components, fills, primitives })
//     findings  [{ kind, component, theme, ratio, threshold, fg, bg, fgToken?, bgToken?, wcag? }]
//               kind: 'text' | 'icon' | 'edge'; a token given is taken as it is, a value is named here
//     palette   { <mode>: { <token>: colour } } the system's colour tokens
//     fills     [{ what: 'text' | 'icon', theme, fg, bg }] every text and icon the browser measured, each on the fill it
//               sits on (a11y-check.mjs's elements): the colour a row changes is drawn there too, so the proposal must
//               pass on each of them, not only on the fill that failed
//   → [{ id, kind, wcag, threshold, now: { token, value }, on: { token, value }, named, contrast: { <mode>: ratio },
//        proposed: { token, rank, opacity?, borrowed? } | { perMode: { <mode>: { token, rank, opacity?, borrowed?, ratio } } } | null, after: { <mode>: ratio }, gap?, closest?, reaches,
//        count, ticked, words, colours: { <mode>: { now, on, to? } }, alsoOn? }]
//     colours: what each mode draws, so a page shows the pair before and after: the colour now, its background, and
//     the proposed token's colour at its opacity (none when nothing passes)
//     alsoOn: the other fills the colour is drawn on, each { mode, token, value }
//   offGround(finding, palette)             → true when its background is one the system does not have (below)
//   offGroundRows(findings, { palette })    → those findings, said apart: [{ kind, theme, fg, bg, ratio, threshold,
//                                             reaches, count, words }]
//   browserFindings(issues)                 → the browser's contrast issues (a11y.json) as swapRows takes them
//   figmaFindings(findings)                 → the Figma colour-pair findings (design-a11y.mjs) as swapRows takes them
//   paletteFrom({ vars, code })             → the system's colour tokens per mode, Figma's or else the code's
//   nameRecords(issues, palette)            → the browser's records, each colour named by its token (fgToken, bgToken)
//
// Pure: nothing is read or written here.
import { parseColor } from './css-values.mjs';
import { pageSurface, inkBeside, inverseBeside } from './theme-page.mjs';
import { semanticFirst } from './token-match.mjs';
import { nearestPassing, ratioOn, fixWords, drawnAt, ROLE_WORDS } from './contrast-fix.mjs';

const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const same = (a, b) => { const p = parseColor(a), q = parseColor(b); return !!p && !!q && [0, 1, 2].every((i) => Math.round(p[i]) === Math.round(q[i])) && Math.abs(p[3] - q[3]) < 0.01; };
const OFF = /(^|[/._-])(disabled)([/._-]|$)/i;
// Said to be a colour by its own name, before one that only names a part (--chart-label).
const COLOURED = /(^|[/._-])(colou?rs?|text|content|foreground|fg|bg|background|surface|ink)([/._-]|$)/i;
const STATE = /(^|[/._-])(hover|active|pressed|focus|focused|selected|visited)([/._-]|$)/i;

export function nameColour(value, tokens = {}, job = 'text', used = null) {
  const ordered = namesFor(value, tokens, job, used);
  return ordered.length ? { token: ordered[0], also: ordered.slice(1, 4) } : null;
}
// Every token that holds a colour, the best name for that job first. → [token]
export function namesFor(value, tokens = {}, job = 'text', used = null) {
  if (value == null || !parseColor(value)) return [];
  const words = ROLE_WORDS[job] ?? ROLE_WORDS.text;
  const all = semanticFirst(Object.entries(tokens ?? {}).filter(([t, c]) => !OFF.test(t) && same(c, value)).map(([t]) => t));
  if (!all.length) return [];
  // Of the tokens for that job, one at rest before one of a state, and the general one before one made for a part: a
  // word in the page's text colour is said as --content-default, never as --button-ghost-content-active.
  const plain = (list) => list.map((t, i) => [t, STATE.test(t) ? 1 : 0, COLOURED.test(t) ? 0 : 1, t.split(/[/._-]+/).filter(Boolean).length, i]).sort((x, y) => x[1] - y[1] || x[2] - y[2] || x[3] - y[3] || x[4] - y[4]).map((x) => x[0]);
  const byJob = [...plain(all.filter((t) => words.test(t))), ...all.filter((t) => !words.test(t))];
  // One the component's own styles name comes before another that only holds the same colour.
  // Never one made for another job (a text's, for what is behind it) before one of this job.
  const other = (t) => !words.test(t) && Object.values(ROLE_WORDS).some((w) => w !== words && w.test(t));
  const ordered = used ? [...byJob.filter((t) => used.has(t) && !other(t)), ...byJob.filter((t) => !used.has(t) && words.test(t)), ...byJob.filter((t) => used.has(t) && other(t)), ...byJob.filter((t) => !used.has(t) && !words.test(t))] : byJob;
  return ordered;
}

export function modeOf(theme, palette = {}) {
  const modes = Object.keys(palette ?? {});
  if (!modes.length) return null;
  const k = key(theme);
  return modes.find((m) => key(m) === k) ?? modes.find((m) => k && (key(m).includes(k) || k.includes(key(m)))) ?? (modes.length === 1 ? modes[0] : null);
}

const round = (r) => Math.round(r * 100) / 100;
const WCAG = { text: '1.4.3', icon: '1.4.11', edge: '1.4.11' };

// A background no token holds, in a mode whose surfaces are the system's tokens, is the measurement's fault before it
// is the colour's: the page behind the component was not the theme's own (a dark theme read on a white page), or the
// component paints a colour the system does not have. A text colour proposed against it would be fitted to a ground
// the theme never shows, and approved in bulk it would break the real theme. So no swap is proposed from it: it is
// said apart, in plain words, and the finding itself stays in the issues.
const groundsOf = (tokens) => Object.entries(tokens ?? {}).some(([t, c]) => ROLE_WORDS.ground.test(t) && !!parseColor(c));
export function offGround(f, palette = {}) {
  if (!f || f.bgToken || f.bg == null || !parseColor(f.bg)) return false;
  const tokens = palette?.[modeOf(f.theme, palette)];
  return !!tokens && groundsOf(tokens) && !nameColour(f.bg, tokens, 'ground');
}

export function offGroundRows(findings = [], { palette = {} } = {}) {
  const groups = new Map();
  for (const f of findings) {
    if (!offGround(f, palette)) continue;
    const kind = f.kind ?? 'text', theme = modeOf(f.theme, palette) ?? f.theme ?? null;
    const id = `${kind}|${theme}|${f.fgToken ?? f.fg}|${f.bg}`;
    const g = groups.get(id) ?? { id, kind, theme, fg: f.fgToken ?? f.fg ?? null, bg: f.bg, ratio: f.ratio ?? null, threshold: f.threshold ?? null, components: new Set(), count: 0 };
    if (f.ratio != null && (g.ratio == null || f.ratio < g.ratio)) g.ratio = f.ratio;
    if (f.component) g.components.add(f.component);
    g.count++;
    groups.set(id, g);
  }
  return [...groups.values()].map(({ components: c, ...g }) => ({
    ...g, reaches: [...c].sort(),
    words: `measured on ${g.bg}, a background the system has no token for in ${g.theme ?? 'this mode'}: the page behind it was not the theme's own, or the component paints a colour of its own. No swap is proposed: measure it again on the theme's own background before any colour changes.`,
  }));
}

export function swapRows(findings = [], { palette = {}, components = [], fills = [], primitives = false, leaving = null } = {}) {
  const groups = new Map();
  for (const f of findings) {
    if (!f || (f.fg == null && !f.fgToken)) continue;
    if (offGround(f, palette)) continue;   // said apart (offGroundRows), never a swap
    // Read on its own fill, it passes: nothing to change.
    if (f.ratio != null && f.threshold != null && f.ratio + 1e-9 >= f.threshold) continue;
    const kind = f.kind ?? 'text', mode = modeOf(f.theme, palette) ?? f.theme ?? null;
    const tokens = palette[mode] ?? {};
    const fgToken = f.fgToken ?? nameColour(f.fg, tokens, kind)?.token ?? null;
    const bgToken = f.bgToken ?? nameColour(f.bg, tokens, 'ground')?.token ?? null;
    const id = `${kind}|${fgToken ?? f.fg}|${bgToken ?? f.bg}|${f.threshold}`;
    const g = groups.get(id) ?? { id, kind, wcag: f.wcag ?? WCAG[kind] ?? '1.4.3', threshold: f.threshold, fgToken, bgToken, fg: f.fg ?? null, bg: f.bg ?? null, measured: {}, components: new Set(), count: 0 };
    if (mode) g.measured[mode] = { fg: f.fg ?? tokens[fgToken], bg: f.bg ?? tokens[bgToken], ratio: Math.min(f.ratio ?? Infinity, g.measured[mode]?.ratio ?? Infinity) };
    if (f.use && !g.use) g.use = f.use;
    if (f.drawn && !g.drawn) g.drawn = f.drawn;
    if (f.component) g.components.add(f.component);
    g.count++;
    groups.set(id, g);
  }
  const rows = [];
  for (const g of groups.values()) {
    // Both tokens known: the pair is the same in every mode the system has, each measured from the tokens. Else only
    // the modes it was measured in, with the colours read there.
    const known = g.fgToken && g.bgToken && Object.keys(palette).every((m) => palette[m]?.[g.fgToken] != null && palette[m]?.[g.bgToken] != null) && Object.keys(palette).length;
    const modes = known ? Object.keys(palette) : Object.keys(g.measured);
    const fgIn = (m) => (known ? palette[m][g.fgToken] : g.measured[m]?.fg);
    // A see-through fill: the colour it is drawn as in that mode, over the page, never its token's solid colour.
    const bgIn = (m) => (g.drawn?.[m] ? g.drawn[m].bg : known ? palette[m][g.bgToken] : g.measured[m]?.bg);
    const contrast = Object.fromEntries(modes.map((m) => [m, round(ratioOn(fgIn(m), bgIn(m)) ?? g.measured[m]?.ratio ?? NaN)]).filter(([, r]) => Number.isFinite(r)));
    const grounds = modes.map((m) => ({ mode: m, colour: bgIn(m) })).filter((x) => x.colour != null && palette[x.mode]);
    // The colour changed is the one drawn on every other fill it was measured on in that mode (a badge's number on the
    // badge's own colour): a proposal that passes on the failing fill and fails there makes a component worse.
    const alsoOn = grounds.length ? drawnOn(fills, g.kind, grounds, fgIn, palette) : [];
    const reaches = [...g.components].sort();
    const fix = g.use ? g.use : grounds.length ? nearestPassing({ primitives, leaving, failing: g.fgToken, colours: Object.fromEntries(modes.map((m) => [m, fgIn(m)])), grounds: [...grounds, ...alsoOn], threshold: g.threshold, palette, kind: g.kind, components, component: reaches.length === 1 ? reaches[0] : null }) : { gap: true };
    // Pointed per mode: the failing token keeps its name and each mode's value becomes a colour the system has.
    const proposed = fix.gap ? null : fix.perMode ? { perMode: fix.perMode, ...(fix.kept?.length ? { kept: fix.kept } : {}) } : { token: fix.token, rank: fix.rank, ...(fix.opacity != null ? { opacity: fix.opacity } : {}), ...(fix.opacityToken ? { opacityToken: fix.opacityToken } : {}), ...(fix.borrowed ? { borrowed: fix.borrowed } : {}) };
    rows.push({
      id: g.id, kind: g.kind, wcag: g.wcag, threshold: g.threshold,
      now: { token: g.fgToken, value: g.fgToken ? null : g.fg }, on: { token: g.bgToken, value: g.bgToken ? null : g.bg },
      named: !!(g.fgToken && g.bgToken),
      contrast, proposed, after: fix.gap ? {} : fix.perMode ? Object.fromEntries(Object.entries(fix.perMode).map(([m, x]) => [m, x.ratio])) : fix.ratios,
      ...(fix.gap ? { gap: true, ...(fix.closest ? { closest: fix.closest } : {}) } : {}),
      reaches, count: g.count,
      colours: Object.fromEntries(modes.filter((m) => fgIn(m) != null && bgIn(m) != null).map((m) => {
        // A proposal per mode draws each mode's own colour.
        const p = proposed?.perMode ? proposed.perMode[m] : proposed, to = p && palette[m]?.[p.token];
        return [m, { now: fgIn(m), on: bgIn(m), ...(to ? { to: p.opacity != null ? drawnAt(to, p.opacity) : to } : {}) }];
      })),
      ...(alsoOn.length ? { alsoOn: alsoOn.map((x) => ({ mode: x.mode, token: nameColour(x.colour, palette[x.mode], 'ground')?.token ?? null, value: x.colour })) } : {}),
      // Ticked by default when there is a token to put in. A row with none is said plainly and asks nothing.
      ticked: !!proposed,
      words: grounds.length ? fixWords(fix, { failing: g.fgToken ?? g.fg }) : 'the system\'s colours for this mode were not read: the agent proposes the swap for approval before anything changes',
    });
  }
  // The ones that reach most first, then by how far under.
  return rows.sort((a, b) => b.reaches.length - a.reaches.length || Math.min(...Object.values(a.contrast)) - Math.min(...Object.values(b.contrast)));
}

// The fills, other than the failing one, that a row's colour is drawn on in each of its modes, from what the browser
// measured: [{ mode, colour }].
const FILL_OF = { text: 'text', icon: 'icon' };
function drawnOn(fills, kind, grounds, fgIn, palette) {
  const what = FILL_OF[kind];
  if (!what || !fills?.length) return [];
  const out = [];
  for (const { mode, colour } of grounds) {
    const fg = fgIn(mode);
    if (fg == null) continue;
    for (const f of fills) {
      if (f.what !== what || f.bg == null || modeOf(f.theme, palette) !== mode || !same(f.fg, fg) || same(f.bg, colour)) continue;
      if (!out.some((x) => x.mode === mode && same(x.colour, f.bg))) out.push({ mode, colour: f.bg });
    }
  }
  return out;
}

// The browser's records (a11yFindingRecord) for text and non-text contrast, as swapRows takes them.
const BROWSER_KIND = { contrast: 'text', hovercontrast: 'text', statecontrast: 'text', cvdcontrast: 'text', iconcontrast: 'icon', focuscontrast: 'edge' };
export function browserFindings(issues = []) {
  return issues.filter((r) => BROWSER_KIND[r.issue] && r.contrast != null && r.fg).map((r) => ({
    kind: BROWSER_KIND[r.issue],
    component: r.component ?? null, theme: r.theme ?? r.modes?.[0] ?? null, ratio: r.contrast, threshold: r.needs, fg: r.fg, bg: r.bg ?? null,
    ...(r.fgToken ? { fgToken: r.fgToken } : {}), ...(r.bgToken ? { bgToken: r.bgToken } : {}),
  }));
}
// The Figma colour pairs (design-a11y.mjs's contrast findings): both tokens are known.
export function figmaFindings(findings = []) {
  return findings.filter((f) => f.kind === 'contrast' && f.textToken && f.bg).map((f) => ({ kind: f.large ? 'icon' : 'text', component: f.component ?? null, theme: f.modes?.[0] ?? null, ratio: f.ratio, threshold: f.threshold, fgToken: f.textToken, bgToken: f.bg, ...(f.drawn ? { drawn: f.drawn } : {}),
    // The finding's own proposal, measured on what Figma draws (see-through fills mixed), so the page's pair and
    // its words name the same colour (design-a11y.mjs).
    use: f.gap ? { gap: true } : f.usePerMode ? { perMode: f.usePerMode, ...(f.useKept ? { kept: f.useKept } : {}) } : f.useToken ? { token: f.useToken, rank: f.useRank, ratios: f.useRatios, ...(f.useOpacity != null ? { opacity: f.useOpacity } : {}), ...(f.useOpacityToken ? { opacityToken: f.useOpacityToken } : {}), ...(f.borrowed ? { borrowed: f.borrowed } : {}) } : null }));
}

// The system's colour tokens per mode: Figma's colour variables when the snapshot has them, else the code's own
// tokens as the capture read them in each mode (code.snapshot.json's tokens: { '--name': { modes: { mode: { value } } } }),
// colours only. Vue, React, Angular and Web Components alike: what is read is the token, not the framework.
// → { <mode>: { <token>: colour } }
export function paletteFrom({ vars = null, code = null } = {}) {
  // The primitives too, mode by mode: a raw colour of the system is one a proposal may name (contrast-fix.mjs).
  if (vars?.color && Object.keys(vars.color).length) return Object.fromEntries(Object.entries(vars.color).map(([m, t]) => [m, { ...(vars.primitives?.[m] ?? {}), ...t }]));
  const out = {};
  for (const [name, t] of Object.entries(code?.tokens ?? {})) for (const [m, fact] of Object.entries(t?.modes ?? {})) {
    const v = fact?.value;
    if (typeof v === 'string' && parseColor(v)) (out[m] ??= {})[name] = v;
  }
  return out;
}

// Whether words that vanish on the page's own surface are ones made for a dark surface that the component leaves to
// whatever holds it: a navigation item, clear by its own word (background: none), in the text colour of the system's
// inverse surface. Drawn by itself on the light page it cannot be read, and in its header it can, so it is judged there.
// Never a component that has a background of its own beside that colour: there the words are its own to get right.
export function madeForDark({ fg, bg } = {}, css = '', tokens = {}) {
  const names = Object.keys(tokens ?? {}), surface = pageSurface(names);
  if (!surface || !fg || !bg || !same(bg, tokens[surface])) return false;
  const dark = inverseBeside(surface).find((n) => tokens[n]), ink = dark && inkBeside(dark).find((n) => n !== dark && tokens[n]);
  if (!ink || !same(fg, tokens[ink])) return false;
  for (const m of String(css).matchAll(/\{([^{}]*)\}/g)) {
    const color = /(?:^|;)\s*color\s*:([^;]*)/.exec(m[1])?.[1];
    if (color?.includes(ink) && /(?:^|;)\s*background(?:-color)?\s*:\s*(?:none|transparent)\s*(?:;|$)/.test(m[1])) return true;
  }
  return false;
}

// Whether a colour is the page's own surface in a theme.
export function onPageSurface(bg, tokens = {}) { const surface = pageSurface(Object.keys(tokens ?? {})); return !!surface && !!bg && same(bg, tokens[surface]); }

// Each browser record's colours named by the tokens that hold them in its theme, in place (fgToken, bgToken). A
// colour no token holds keeps its value only. → the same records
// cssOf: a component's own styles by its name, when they are known: a token they use is the one named.
export function nameRecords(issues = [], palette = {}, cssOf = null) {
  const kept = new Map(), usedIn = (name) => { if (!cssOf || !name) return null; if (!kept.has(name)) kept.set(name, new Set([...String(cssOf(name) ?? '').matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]))); return kept.get(name); };
  for (const r of issues) {
    if (!BROWSER_KIND[r.issue] || !r.fg) continue;
    const tokens = palette[modeOf(r.theme ?? r.modes?.[0], palette)] ?? {};
    const fg = nameColour(r.fg, tokens, BROWSER_KIND[r.issue], usedIn(r.component)), bg = nameColour(r.bg, tokens, 'ground', usedIn(r.component));
    if (fg && !r.fgToken) r.fgToken = fg.token;
    if (bg && !r.bgToken) r.bgToken = bg.token;
  }
  return issues;
}
