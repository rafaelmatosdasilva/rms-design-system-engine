// contrast-check.mjs - token-level WCAG contrast, no browser.
//
// Complements the render-based a11y gate: given text/background token PAIRS the project declares,
// compute the WCAG contrast from the DS's own token values (per mode) and flag any pair below AA. Runs
// anywhere (CI without Chrome), it is pure math on resolved token values. Opt-in and project-declared:
//   ds-config.json → a11y.tokenPairs: [ { text: "<token>", bg: "<token>", large?: bool, name?: "…" } ]
// Never imposed (no pairs = does not run), advisory (never fails). Reuses a11y-check's contrast math.

import { contrastRatio } from './a11y-check.mjs';
import { parseColor } from './css-values.mjs';
import { conceptOf } from './state-concepts.mjs';

// Hex (#rgb / #rgba / #rrggbb / #rrggbbaa) -> {r,g,b} in 0-255, or null (the alpha channel is read by
// tokenContrastFindings through css-values.mjs).
export function hexToRgb(hex) {
  if (typeof hex !== 'string') return null;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
  if ((h.length !== 6 && h.length !== 8) || !/^[0-9a-fA-F]+$/.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

// pairs: [{ name?, text, bg, large? }]; resolve(tokenName) -> hex string (or null). Returns the pairs
// whose ratio is below AA (4.5 normal, 3 large), plus how many were checked / skipped (unresolvable).
// A see-through text colour is blended over its background before measuring (what the eye sees).
// A see-through background cannot be measured without the surface under it, so that pair is skipped.
// opts.tinted(bgToken) → true when the code draws that background as a tint (see tintedVars): the
// solid token is not what the eye sees, so the pair joins sameColour and the rendered state contrast
// measures it.
export function tokenContrastFindings(pairs, resolve, opts = {}) {
  const findings = [], sameColour = [];
  let checked = 0, skipped = 0;
  for (const p of pairs || []) {
    const textHex = resolve(p.text);
    const bgHex = resolve(p.bg);
    const tc = parseColor(textHex), bc = parseColor(bgHex);
    if (!tc || !bc || bc[3] < 1) { skipped++; continue; }
    if (opts.tinted?.(p.bg)) { sameColour.push({ name: p.name || `${p.text} on ${p.bg}`, text: p.text, bg: p.bg, hex: textHex, tinted: true }); continue; }
    // Text and background tokens of the same colour: no design shows invisible text, so the
    // component applies the background token as a tint (opacity, color-mix). Not comparable from the
    // tokens alone; the rendered state contrast measures it.
    if (tc.every((v, i) => Math.abs(v - bc[i]) < 1e-6)) { sameColour.push({ name: p.name || `${p.text} on ${p.bg}`, text: p.text, bg: p.bg, hex: textHex }); continue; }
    checked++;
    const a = tc[3];
    const t = { r: tc[0] * a + bc[0] * (1 - a), g: tc[1] * a + bc[1] * (1 - a), b: tc[2] * a + bc[2] * (1 - a) };
    const b = { r: bc[0], g: bc[1], b: bc[2] };
    const ratio = Math.round(contrastRatio(t, b) * 100) / 100;
    const threshold = p.large ? 3 : 4.5;
    if (ratio < threshold) {
      findings.push({ name: p.name || `${p.text} on ${p.bg}`, text: p.text, bg: p.bg, textHex, bgHex, ratio, threshold });
    }
  }
  return { findings, checked, skipped, sameColour };
}

// The CSS variables the code capture saw painted see-through as a background (opacity or
// color-mix), in any component, state or mode: a tint, measured only as rendered.
export function tintedVars(code) {
  const out = new Set();
  const see = (bg, v) => { const c = parseColor(typeof bg === 'object' ? bg?.value : bg); if (v && c && c[3] > 0 && c[3] < 1) out.add(v); };
  for (const c of Object.values(code?.components ?? {})) {
    const v = c.props?.backgroundColor?.var;
    see(c.props?.backgroundColor, v);
    for (const st of Object.values(c.states ?? {})) {
      const ch = st.changed?.backgroundColor, sv = ch?.var ?? v;
      see(ch, sv);
      for (const col of Object.values(st.colors ?? {})) see(col.backgroundColor, sv);
    }
  }
  return out;
}

// State contrast from the code capture (code.snapshot.json), no new browser run: each component's
// text against its own background in every mode, and in every state the capture produced (colours
// measured in every mode the capture recorded). Disabled states are exempt (WCAG 1.4.3). A see-through
// background is blended over the backdrop the capture saw behind it, and skipped when there is none. Large text (24px, or 18.66px bold) needs 3:1.
// opts.surfaces: { <mode>: [colour, …] }, the surfaces the system defines in each mode. A see-through
// background shows whatever it sits on, so it is measured over the backdrop the capture saw and over each
// of these, and the worst one is reported (with the surface it was).
export function stateContrastFindings(code, cfg = {}, opts = {}) {
  const findings = [];
  let checked = 0;
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  for (const [name, c] of Object.entries(code?.components ?? {})) {
    const colors = c.colors ?? {};
    const modes = Object.keys(colors);
    // Only components that show text, on a background the component itself paints (not one set by
    // the page in a style attribute, such as a swatch showing its colour).
    if (!modes.length || c.instance?.hasText === false || /\(style attribute\)/.test(String(c.props?.backgroundColor?.rule ?? ''))) continue;
    const tp = c.parts?.text?.props ?? c.props ?? {};
    const size = num(tp.fontSize?.value), weight = num(tp.fontWeight?.value);
    const threshold = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
    const check = (state, mode, fg, bg, src = {}, backdrop = null) => {
      const f = parseColor(fg);
      const b0 = parseColor(bg);
      if (!f || !b0 || f[3] === 0) return;
      // A see-through background (a tint) is blended over what the capture saw behind it, and over every
      // surface the system defines in that mode: it can sit on any of them.
      let unders = [null];
      if (b0[3] < 1) {
        unders = [backdrop, ...(opts.surfaces?.[mode] ?? [])].map((u) => (u ? { u, c: parseColor(u) } : null)).filter((x) => x?.c && x.c[3] >= 1);
        if (!unders.length) return;
      }
      let worst = null;
      for (const under of unders) {
        const b = under ? [0, 1, 2].map((i) => b0[i] * b0[3] + under.c[i] * (1 - b0[3])).concat(1) : b0;
        if (b[3] < 1) return;
        const a = f[3];
        const ratio = Math.round(contrastRatio({ r: f[0] * a + b[0] * (1 - a), g: f[1] * a + b[1] * (1 - a), b: f[2] * a + b[2] * (1 - a) }, { r: b[0], g: b[1], b: b[2] }) * 100) / 100;
        if (!worst || ratio < worst.ratio) worst = { ratio, on: under && under.u !== backdrop ? under.u : null };
      }
      checked++;
      if (worst.ratio < threshold) findings.push({ component: name, state, mode, ratio: worst.ratio, threshold, fg, bg, onSurface: worst.on, fgVar: src.fg?.var ?? null, bgVar: src.bg?.var ?? null, at: src.fg?.at ?? src.bg?.at ?? null, fgAt: src.fg?.at ?? null, fgRule: src.fg?.rule ?? null });
    };
    const baseSrc = { fg: tp.color ?? c.props?.color, bg: c.props?.backgroundColor };
    for (const m of modes) check('default', m, colors[m].color, colors[m].backgroundColor, baseSrc, colors[m].backdrop);
    const base = colors[modes[0]];
    for (const [label, st] of Object.entries(c.states ?? {})) {
      if (conceptOf(label, cfg) === 'disabled') continue;   // ds-config states, else the names
      if (/^found/i.test(String(st.produced ?? ''))) continue;   // measured on another element: its text may differ
      const ch = st.changed ?? {};
      if (!ch.color && !ch.backgroundColor) continue;
      const src = { fg: ch.color ?? baseSrc.fg, bg: ch.backgroundColor ?? baseSrc.bg };
      // The capture records the state's colours in every mode; an older snapshot only has the change.
      if (st.colors && Object.keys(st.colors).length) for (const [m, col] of Object.entries(st.colors)) check(label, m, col.color, col.backgroundColor, src, col.backdrop ?? colors[m]?.backdrop);
      else check(label, modes[0], ch.color?.value ?? base.color, ch.backgroundColor?.value ?? base.backgroundColor, src);
    }
  }
  // Never silenced: a colour Figma chose on purpose is still flagged when it fails, for the design team to fix.
  return { findings, checked };
}
