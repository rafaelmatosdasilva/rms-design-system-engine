// code-library.mjs - the tokens and themes of a system that lives only in code, planned as Figma variables and styles.
//
// --build-library builds a library from a written description. A system with no Figma has no tokens in that description:
// its values are the custom properties its own stylesheets declare. This reads them with the readers the rest of the
// engine uses (codeVariables for each token and its kind, rootTokens for its value in each theme, as the browser
// cascades it) and says what each is in Figma, in the plan library-build.mjs writes:
//   - a variable: a collection a kind, a mode a theme, one pointing at another kept as an alias, where it can be applied
//     (its scopes) and the code's own name beside it (its code syntax, var(--x));
//   - a text style: each text class of the stylesheets, else each step of the type scale, a font shorthand as it is;
//   - an effect style: each shadow.
// A collection holds only the themes one of its tokens changes in, so a scale that never changes keeps one mode.
// What the code does not settle is listed and never guessed: a size that depends on where it is used (%, em, vw), a
// gradient, a font the code leaves to the computer. Those a person has to answer are marked as questions (ask).
//
//   codeModes(cfg, css)                       → [{ name, modes }]: the themes, then each other axis the project names
//   codeLibrary({ sources, axes, naming })    → { collections, textStyles, effectStyles, listed, nameOf }
//   tokenSources(ROOT, cfg)                   → [{ file, text }]: the stylesheets that declare the tokens
//   readCodeLibrary(ROOT, cfg)                → codeLibrary of the project's own stylesheets
//   describedByCode(ROOT, cfg, desc)          → the description library-build.mjs reads, with the code's tokens where it has none
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeVariables } from './control-center-data.mjs';
import { rootTokens, resolveVars, walkCss, loadCssSources, blankComments } from './css-source.mjs';
import { detectModes, loadModes, loadCollections } from './mode-resolver.mjs';
import { outsideSrgb, lengthPx, timeMs, bezierOf } from './css-values.mjs';
import { asFigma, figmaColour } from './library-build.mjs';
import { shadowsOf } from './effects-parity.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { sourceFiles } from './code-roots.mjs';

const PURE = /^var\(\s*(--[\w-]+)\s*\)$/;
const clean = (v) => String(v ?? '').replace(/\s*!important\s*$/, '').trim();
const ROOTISH = /^(?::root|html|:host)(?![\w-])|^\[data-[^\]]+\]$|^\.(?:dark|light)$/;
// A family the computer chooses, never a font a design file can name.
const SYSTEM_FONT = /^(?:system-ui|-apple-system|blinkmacsystemfont|sans-serif|serif|monospace|cursive|fantasy|emoji|math|fangsong|ui-[\w-]+|inherit|initial|unset)$/i;
const WEIGHTS = { normal: 400, bold: 700, regular: 400 };
const EASE = /^(?:ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|(?:cubic-bezier|steps|linear)\(.*\))$/i;
const TYPE_PROPS = /^(?:font|font-size|font-weight|font-family|font-style|line-height|letter-spacing)$/;

// A calc() of fixed lengths and numbers, in px: calc(1rem * 2), calc((8px + 4px) / 2). → null when a part of it is not fixed
function sum(text, rootPx) {
  const s = clean(text).toLowerCase();
  if (!/^calc\(/.test(s)) return null;
  const t = s.replace(/calc\(/g, '(').match(/[\d.]+[a-z%]*|[-+*/()]/g) ?? [];
  if (t.join('') !== s.replace(/calc\(/g, '(').replace(/\s+/g, '')) return null;
  let i = 0;
  const atom = () => {
    const x = t[i++];
    if (x === '(') { const v = add(); return t[i++] === ')' ? v : NaN; }
    if (x === '-') return -atom();
    return /^[\d.]+$/.test(x ?? '') ? parseFloat(x) : lengthPx(x, { rootPx }) ?? NaN;
  };
  const times = () => { let v = atom(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * atom() : v / atom(); return v; };
  const add = () => { let v = times(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + times() : v - times(); return v; };
  const v = add();
  return i === t.length && Number.isFinite(v) ? +v.toFixed(4) : null;
}
const fontOf = (text) => { const f = clean(text).split(',')[0].trim().replace(/^["']|["']$/g, ''); return !f || SYSTEM_FONT.test(f) ? null : f; };
const weightOf = (text) => { const s = clean(text).toLowerCase(), n = WEIGHTS[s] ?? Number(s); return Number.isFinite(n) && n >= 1 && n <= 1000 ? n : null; };

// What a typography token sets, from its name: the property its words say, and the rest of its name (the step it is of).
const TYPE_WORDS = [
  ['lineHeight', /(?:^|-)(?:line-height|lineheight|leading|lh)(?=-|$)/], ['letterSpacing', /(?:^|-)(?:letter-spacing|letterspacing|tracking)(?=-|$)/],
  ['weight', /(?:^|-)(?:font-weight|fontweight|weight)(?=-|$)/], ['family', /(?:^|-)(?:font-family|fontfamily|font-stack|family|typeface)(?=-|$)/],
  ['size', /(?:^|-)(?:font-size|fontsize|text-size|size)(?=-|$)/],
];
function typePart(name, text) {
  const n = name.toLowerCase();
  for (const [part, re] of TYPE_WORDS) if (re.test(n)) return { part, step: n.replace(re, '').replace(/^-+|-+$/g, '').replace(/--+/g, '-').replace(/^(?:font|text|type|typography)(?:-|$)/, '') };
  const step = n.replace(/^(?:font|text|type|typography)(?:-|$)/, '');
  if (step === n) return null;
  if (lengthPx(text) != null) return { part: 'size', step };
  return /[a-z]/i.test(text) && !/\d+(?:px|rem|em)\b/.test(text) ? { part: weightOf(text) != null ? 'weight' : 'family', step } : null;
}
// The steps of a text style's name as a folder: body-md → body/md, md → text/md.
const styleName = (step) => (step.includes('-') ? step.replace('-', '/') : `text/${step || 'base'}`);

// A font shorthand (600 14px/20px "Inter", sans-serif), each part as it is written. → null when it is none
export function fontParts(value) {
  const s = clean(value), m = /(?:^|\s)((?:var|calc|clamp)\([^()]*(?:\([^()]*\)[^()]*)*\)|[\d.]+(?:px|rem|em|pt|%))(?:\s*\/\s*((?:var|calc)\([^()]*(?:\([^()]*\)[^()]*)*\)|[\d.]+(?:px|rem|em|%)?))?\s+(.+)$/.exec(s);
  if (!m) return null;
  const before = s.slice(0, m.index).split(/\s+(?![^(]*\))/).filter(Boolean), weight = before.find((w) => /^(?:\d+|bold|normal|var\(.*\))$/.test(w)) ?? '400';
  return { size: m[1], lineHeight: m[2] ?? null, weight, family: m[3], ...(before.some((w) => /^(?:italic|oblique)/.test(w)) ? { italic: true } : {}) };
}

// The themes the project switches its tokens with, then each other axis it names (a density, a screen size): what the
// setup says, else what the stylesheets hold. A theme no block sets is left out, never assumed.
export function codeModes(cfg = {}, css = '') {
  const set = (cfg.figma?.modes ?? []).length ? loadModes(cfg) : null;
  const axes = loadCollections(cfg), others = new Set(axes.flatMap((c) => c.modes.map((m) => m.cssSelector)).filter((s) => s && s !== 'root'));
  // A block another axis names is no theme, and one whose own word is not the theme's (data-tone="soft") keeps that word.
  const own = (m) => { const w = /^(?:data:[^=]*=|class:)["']?([\w-]+)/.exec(m.cssSelector ?? '')?.[1]; return !w || m.cssSelector === 'root' || w.toLowerCase().includes(String(m.snapshotKey)) || !/^(?:light|dark)$/.test(m.snapshotKey) ? m : { ...m, name: w[0].toUpperCase() + w.slice(1), snapshotKey: w.toLowerCase() }; };
  const themes = set ?? (() => { const d = detectModes(css, ['light', 'dark'], { guessed: true }); return d.modes.filter((m) => !d.unsure.includes(m.snapshotKey) && !others.has(m.cssSelector)).map(own).map((m, _, l) => (m.cssSelector === 'root' && m.snapshotKey === 'light' && l.length > 1 && !l.some((o) => /dark|night|dim/.test(o.snapshotKey)) ? { ...m, name: 'Default' } : m)); })();
  return [{ name: null, modes: themes }, ...axes.map((c) => ({ name: c.name, modes: c.modes }))];
}

const GROUP = { colour: 'Color', spacing: 'Spacing', radius: 'Radius', border: 'Border', typography: 'Typography', motion: 'Motion', opacity: 'Opacity', size: 'Size', number: 'Number', text: 'Text' };
const PART_SCOPE = { size: 'FONT_SIZE', lineHeight: 'LINE_HEIGHT', letterSpacing: 'LETTER_SPACING', weight: 'FONT_WEIGHT', family: 'FONT_FAMILY' };

export function codeLibrary({ sources = [], axes = [], naming = {} } = {}) {
  const listed = [], say = (what, why, ask = false) => { if (!listed.some((l) => l.what === what && l.why === why)) listed.push({ what, why, ...(ask ? { ask } : {}) }); };
  const themes = axes[0]?.modes?.length ? axes[0].modes : [{ name: null, snapshotKey: 'value', cssSelector: 'root' }];
  const all = [{ name: null, modes: themes }, ...axes.slice(1)].map((a) => ({ ...a, maps: a.modes.map((m) => rootTokens(sources, m)) }));
  const rows = codeVariables(sources, all.flatMap((a) => a.modes), rootTokens);
  const known = new Map(rows.map((r) => [r.var, r]));
  const rootPx = (() => {
    let px = 16;
    for (const s of sources) for (const r of walkCss(s.text, s.file)) if (!r.atRules?.length && r.selectors.some((x) => /^(?:html|:root)$/.test(x.trim()))) for (const d of r.decls) if (d.prop === 'font-size') { const pc = /^([\d.]+)%$/.exec(clean(d.value)); px = pc ? (16 * parseFloat(pc[1])) / 100 : lengthPx(d.value) ?? px; }
    return px;
  })();
  const len = (t, o) => lengthPx(t, { rootPx, ...o }) ?? sum(t, rootPx);
  const em = (t) => { const m = /^(-?[\d.]+)em$/i.exec(clean(t)); return m ? parseFloat(m[1]) : null; };
  // The code's name as Figma groups one, always one the naming convention turns back into the code's.
  const spec = resolveNamingSpec(naming);
  const bodies = rows.map((r) => r.figma), lead = /^[^-]+-/.exec(bodies[0] ?? '')?.[0];
  const shared = lead && bodies.length > 2 && bodies.every((b) => b.startsWith(lead)) ? lead : null;   // every name opens with the system's own word: a folder above the others
  const nameFor = (v) => {
    const body = v.startsWith(spec.prefix) ? v.slice(spec.prefix.length) : v.replace(/^--/, '');
    const group = (b) => b.replace(/^([^-]+)-(?=[^-])/, '$1/'), rest = shared && body.startsWith(shared) ? body.slice(shared.length) : null;
    const tries = rest ? [`${shared.slice(0, -1)}/${group(rest)}`, `${shared.slice(0, -1)}/${rest}`, body] : [group(body), body];
    return tries.find((n) => { try { return tokenToVar(n, spec) === v; } catch { return false; } }) ?? tries[0];
  };

  // ── What each token is ──
  const facts = new Map(), nameOf = new Map();
  for (const r of rows) {
    const at = all.findIndex((a) => a.maps.some((m) => clean(m.get(r.var)?.value) !== clean(a.maps[0].get(r.var)?.value)));
    const axis = all[Math.max(0, at)], changes = at >= 0;
    const raw = axis.maps.map((m) => clean(m.get(r.var)?.value)), text = axis.maps.map((m, i) => { const x = resolveVars(raw[i], m); return x.unresolved.length ? null : clean(x.value); });
    if (changes && all.slice(at + 1).some((a) => a.maps.some((m) => clean(m.get(r.var)?.value) !== clean(a.maps[0].get(r.var)?.value)))) say(r.var, `it changes with ${axis.name ?? 'the theme'} and with another axis, and a Figma collection holds one: only the first is carried`);
    const first = text.find((t) => t) ?? '', s = r.figma.toLowerCase(), f = { row: r, axis, changes, raw, text, base: first };
    if (!raw.some(Boolean)) continue;
    if (!first) { say(r.var, 'it points at a custom property the stylesheets do not declare'); continue; }
    if (r.type === 'shadow' && /\d/.test(first) && !figmaColour(first) && len(first, { unitless: true }) == null) f.kind = 'shadow';
    else if (r.type === 'shadow' && /^none$/i.test(first)) f.kind = 'shadow';
    else if (figmaColour(first)) f.kind = 'colour';
    else if (timeMs(first) != null) { f.kind = 'motion'; f.read = (t) => timeMs(t); f.type = 'FLOAT'; }
    else if (EASE.test(first) || bezierOf(first)) { f.kind = 'motion'; f.read = (t) => t; f.type = 'STRING'; }
    else if (r.type === 'typography' || /^(?:text|type|tracking|leading)-/.test(s)) {
      if (fontParts(first)) f.kind = 'font';
      else if (typePart(r.figma, first)) { f.kind = 'typography'; Object.assign(f, typePart(r.figma, first)); }
    } else if (/opacity|alpha/.test(s) && /^(?:0|1|0?\.\d+|[\d.]+%)$/.test(first)) { f.kind = 'opacity'; f.read = (t) => (t.endsWith('%') ? parseFloat(t) : +(parseFloat(t) * 100).toFixed(4)); f.scopes = ['OPACITY']; }
    else if (len(first) != null || /^-?[\d.]+$/.test(first)) {
      const sized = len(first) != null && !/^-?[\d.]+$/.test(first);
      f.kind = ['spacing', 'radius', 'border'].includes(r.type) ? r.type : /(?:^|-)(?:size|sizes|sizing|width|height|container|breakpoint|screen)(?:-|$)/.test(s) ? 'size' : sized ? 'spacing' : 'number';
      if (f.kind === 'spacing' && r.type !== 'spacing') f.kind = 'size';
      f.read = (t) => len(t, { unitless: true });
      f.scopes = { spacing: ['GAP', 'WIDTH_HEIGHT'], size: ['WIDTH_HEIGHT'], radius: ['CORNER_RADIUS'], border: ['STROKE_FLOAT'] }[f.kind];
    }
    if (!f.kind) { say(r.var, why(first)); continue; }
    if (f.kind === 'typography') {
      f.scopes = [PART_SCOPE[f.part]];
      if (f.part === 'family') { f.type = 'STRING'; f.read = fontOf; if (!fontOf(first)) { say(r.var, `the code leaves the font to the computer (${first.length > 50 ? `${first.slice(0, 50)}…` : first}): which font should Figma use for it?`, true); f.novar = true; } }
      else if (f.part === 'weight') f.read = weightOf;
      // A line height with no unit is a share of the size it is used with: each text style holds it as a percentage.
      else if (f.part === 'lineHeight' && /^[\d.]+%?$/.test(first)) { f.novar = true; f.share = true; }
      else if (f.part === 'letterSpacing' && em(first) != null) { f.novar = true; f.share = true; }
      else f.read = (t) => len(t);
    }
    if (f.kind === 'colour') { f.type = 'COLOR'; f.read = figmaColour; }
    f.type ??= 'FLOAT';
    facts.set(r.var, f);
    if (!['shadow', 'font'].includes(f.kind) && !f.novar) nameOf.set(r.var, nameFor(r.var));
  }

  // ── The variables ──
  const groups = new Map();
  for (const [v, f] of facts) {
    if (!nameOf.has(v)) continue;
    const values = f.axis.modes.map((m, i) => {
      const to = PURE.exec(f.raw[i])?.[1], t = to ? facts.get(to) : null;
      if (t && nameOf.has(to) && t.type === f.type) return { alias: nameOf.get(to) };
      if (f.text[i] == null) return null;
      const got = f.read(f.text[i]);
      if (f.kind === 'colour' && got && outsideSrgb(f.text[i])) say(v, 'it is a colour ordinary screens cannot show: Figma is given the nearest one it can');
      return got == null ? null : { value: got };
    });
    // A value that could not be read in one theme leaves that theme for a person, and a token with none is not made.
    if (!values.some(Boolean)) { say(v, why(f.base)); nameOf.delete(v); continue; }
    values.forEach((x, i) => { if (!x) say(v, f.raw[i] ? `in ${f.axis.modes[i].name} its value cannot be held by a variable (${f.raw[i]})` : `the code gives it no value in ${f.axis.modes[i].name}: what should it be there?`, !f.raw[i]); });
    const name = GROUP[f.kind] + (f.changes && f.axis.name ? ` ${f.axis.name}` : '');
    if (!groups.has(name)) groups.set(name, { name, axis: f.axis, used: new Set(), rows: [] });
    const g = groups.get(name);
    f.axis.maps.forEach((m, i) => { if (i && f.raw[i] !== f.raw[0]) g.used.add(i); });
    g.rows.push({ name: nameOf.get(v), type: f.type, values, css: v, scopes: f.scopes });
  }
  // Where an alias's own target turned out to have no variable, the value it stands for is written in its place.
  const made = new Set(nameOf.values());
  const collections = [...groups.values()].map((g) => {
    const keep = g.axis.modes.map((_, i) => i).filter((i) => i === 0 || g.used.has(i)), many = keep.length > 1;
    return { name: g.name, modes: many ? keep.map((i) => g.axis.modes[i].name) : [null],
      variables: g.rows.map((r) => ({ name: r.name, type: r.type, values: Object.fromEntries(keep.flatMap((i) => {
        let x = r.values[i];
        if (x?.alias && !made.has(x.alias)) { const f = facts.get(r.css), got = f.text[i] == null ? null : f.read(f.text[i]); x = got == null ? null : { value: got }; }
        return x ? [[many ? g.axis.modes[i].name : '', x]] : [];
      })), description: null, code: r.css, ...(r.scopes ? { scopes: r.scopes } : {}) })) };
  });
  const baseOf = all[0].maps[0], resolved = (t) => { const x = resolveVars(clean(t), baseOf); return x.unresolved.length ? null : clean(x.value); };

  // ── The text styles ──
  const textStyles = [], families = [...facts].filter(([, f]) => f.part === 'family');
  // One part of a style as it is written (a value, or the custom property it reads): what the style holds, and the
  // variable it is bound to when there is one.
  const put = (style, part, written) => {
    if (written == null) return;
    const to = PURE.exec(clean(written))?.[1], t = resolved(written);
    if (t == null || /^(?:inherit|normal|initial|unset)$/.test(t) && part !== 'weight') return;
    if (to && nameOf.has(to)) style.binds[{ size: 'fontSize', lineHeight: 'lineHeight', letterSpacing: 'letterSpacing', weight: 'fontWeight', family: 'fontFamily' }[part]] = nameOf.get(to);
    if (part === 'size') { style.fontSize = len(t); if (style.fontSize == null) say(`text style ${style.name}`, `its size (${t}) depends on where it is used`); }
    else if (part === 'lineHeight') {
      const pc = /^([\d.]+)%$/.exec(t), n = /^[\d.]+$/.test(t) ? parseFloat(t) : em(t);
      style.lineHeight = pc ? { unit: 'PERCENT', value: parseFloat(pc[1]) } : n != null ? { unit: 'PERCENT', value: +(n * 100).toFixed(4) } : len(t) != null ? { unit: 'PIXELS', value: len(t) } : null;
      if (!style.lineHeight) say(`text style ${style.name}`, `its line height (${t}) depends on where it is used`);
    } else if (part === 'letterSpacing') {
      const n = em(t);
      style.letterSpacing = n != null ? { unit: 'PERCENT', value: +(n * 100).toFixed(4) } : len(t) != null ? { unit: 'PIXELS', value: len(t) } : null;
    } else if (part === 'weight') style.font.weight = weightOf(t);
    else if (part === 'family') style.font.family = fontOf(t);
  };
  const begin = (name) => ({ name, description: null, fontSize: null, lineHeight: null, letterSpacing: null, font: { family: null, weight: null }, binds: {} });
  const finish = (s, from) => {
    if (s.fontSize == null) return;
    if (textStyles.some((x) => x.name === s.name)) { say(`text style ${s.name}`, `${from} and another place give a style of that name: the first is kept`); return; }
    if (!s.font.family) {
      if (families.length === 1) put(s, 'family', `var(${families[0][0]})`);
      else if (families.length > 1) say('fonts', `the code has ${families.length} fonts (${families.map(([v]) => v).join(', ')}) and does not say which one each text size is set in: which goes with which?`, true);
      else say('fonts', 'the code names no font for its text sizes: which font should the text styles use? Each keeps the one Figma gives a new style until then', true);
    }
    for (const k of ['lineHeight', 'letterSpacing']) if (s[k] == null) delete s[k];
    textStyles.push(s);
  };
  // The text classes: a class that sets nothing but type, its size among it, is a text style the code already has.
  for (const src of sources) for (const r of walkCss(src.text, src.file)) {
    if (r.atRules?.length || !r.decls.length || !r.decls.every((d) => TYPE_PROPS.test(d.prop))) continue;
    const cls = r.selectors.map((x) => /^\.([\w-]+)$/.exec(x.trim())?.[1]).filter(Boolean);
    if (!cls.length || !r.decls.some((d) => d.prop === 'font' || d.prop === 'font-size')) continue;
    for (const c of cls) {
      const s = begin(styleName(c.replace(/^(?:text|type|typography|font)-(?=.)/, '')));
      s.description = null; s.code = `.${c}`;
      for (const d of r.decls) {
        if (d.prop === 'font') { const p = fontParts(d.value) ?? fontParts(resolved(d.value) ?? ''); if (p) for (const k of ['size', 'lineHeight', 'weight', 'family']) put(s, k, p[k]); }
        else put(s, { 'font-size': 'size', 'line-height': 'lineHeight', 'letter-spacing': 'letterSpacing', 'font-weight': 'weight', 'font-family': 'family' }[d.prop], d.value);
        if (/italic|oblique/.test(d.value) && /^font(-style)?$/.test(d.prop)) s.font.italic = true;
      }
      finish(s, s.code);
    }
  }
  for (const [v, f] of facts) if (f.kind === 'font') {
    const p = fontParts(f.raw[0]) ?? fontParts(f.base), s = begin(styleName(f.row.figma.toLowerCase().replace(/^(?:font|text|type|typography)-(?=.)/, '')));
    for (const k of ['size', 'lineHeight', 'weight', 'family']) put(s, k, p[k]);
    if (p.italic) s.font.italic = true;
    if (f.changes) say(v, 'a whole font that changes by theme: its text style holds the first theme\'s');
    finish(s, v);
  }
  // Else each step of the type scale: the size, and whatever else of the same name the code declares.
  if (!textStyles.length) {
    const parts = (k, step) => [...facts].find(([, f]) => f.part === k && f.step === step)?.[0];
    for (const [v, f] of facts) {
      if (f.part !== 'size') continue;
      const s = begin(styleName(f.step));
      put(s, 'size', `var(${v})`);
      for (const k of ['lineHeight', 'letterSpacing', 'weight', 'family']) { const w = parts(k, f.step); if (w) put(s, k, `var(${w})`); }
      finish(s, v);
    }
    if (textStyles.length && [...facts].some(([, f]) => f.part === 'weight') && textStyles.some((s) => s.font.weight == null)) say('font weights', 'the code does not say which weight goes with which text size: each text style without one is Regular');
  }
  for (const s of textStyles) if (s.font.weight == null && !s.binds.fontWeight) s.font.weight = 400;
  for (const [v, f] of facts) if (f.share && !textStyles.length) say(v, 'a share of a text size, which no variable holds and no text style here uses');

  // ── The effect styles ──
  const effectStyles = [];
  for (const [v, f] of facts) {
    if (f.kind !== 'shadow') continue;
    const i0 = 0, layers = /^none$/i.test(f.base) ? [] : splitTop(f.raw[i0] && !PURE.test(f.raw[i0]) ? f.raw[i0] : f.base);
    const map = f.axis.maps[i0], read = shadowsOf(layers.map((l) => resolveVars(l, map).value).join(', '));
    const effects = read.map((e, i) => {
      const to = (layers[i].match(/var\(\s*--[\w-]+\s*\)/g) ?? []).map((x) => PURE.exec(x)[1]).find((x) => facts.get(x)?.kind === 'colour' && nameOf.has(x));
      return { type: e.type, x: e.x, y: e.y, radius: e.radius, spread: e.spread, color: e.color ? asFigma(e.color) : null, ...(to ? { variable: nameOf.get(to) } : {}) };
    });
    const unread = effects.some((e) => !e.color) || layers.some((l) => l.split(/\s+(?![^(]*\))/).some((w) => /^-?[\d.]+(?:em|%|vw|vh)$/.test(w)));
    if (!effects.length && !/^none$/i.test(f.base)) { say(v, why(f.base)); continue; }
    if (unread) { say(v, `a shadow whose colour or size Figma cannot hold (${f.base})`); continue; }
    // An effect style has one value: it follows a theme only through a colour variable.
    if (f.changes) say(v, `it is written anew in ${f.axis.modes.filter((_, i) => f.raw[i] !== f.raw[0]).map((m) => m.name).join(', ')}, and an effect style holds one shadow: ${f.axis.modes[0].name}'s is drawn. A colour variable inside it would carry the change`);
    effectStyles.push({ name: nameFor(v), description: null, effects, code: v });
  }
  // What a width of the screen changes, which no theme carries.
  const wide = new Set();
  for (const s of sources) for (const r of walkCss(s.text, s.file)) if ((r.atRules ?? []).some((a) => /\b(?:min|max)-(?:width|height)|\bwidth\s*[<>]/.test(a)) && r.selectors.some((x) => ROOTISH.test(x.trim()))) for (const d of r.decls) if (known.has(d.prop) && !(facts.get(d.prop)?.changes && facts.get(d.prop).axis.name)) wide.add(d.prop);
  if (wide.size) say(`${[...wide].slice(0, 4).join(', ')}${wide.size > 4 ? ` and ${wide.size - 4} more` : ''}`, 'changes with the width of the screen: the value outside that width is written');
  return { collections, textStyles, effectStyles, listed, nameOf };
}
const splitTop = (s) => { const out = []; let d = 0, cur = ''; for (const ch of String(s ?? '')) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
// Why a value has no variable, in the words of what it is.
function why(t) {
  const shown = t.length > 60 ? `${t.slice(0, 60)}…` : t;
  if (/gradient\(/.test(t)) return 'a gradient, which a Figma variable cannot hold';
  if (/^url\(/.test(t)) return 'an image, which a Figma variable cannot hold';
  if (/%|(?:\d)(?:em|ch|ex|v[wh]|vmin|vmax|[sdl]v[wh]|cq\w+|fr)\b|\b(?:clamp|min|max)\(/.test(t)) return `${shown} depends on where it is used, and a Figma variable holds a fixed number`;
  if (/currentcolor|color-mix|\bfrom\b/i.test(t)) return `${shown} is worked out from another colour, and a Figma variable holds a fixed one`;
  return `${shown} is nothing a Figma variable holds`;
}

// The stylesheets that declare the tokens: those the setup names, else every one of the project's own that declares a
// custom property on the page's root.
export function tokenSources(ROOT, cfg = {}) {
  const named = [cfg.paths?.themeCSS ?? []].flat().filter((f) => f && !/^https?:/.test(f));
  const load = (files) => loadCssSources(ROOT, files, { read: (p) => readFileSync(p, 'utf8') }).files.map(({ file, text }) => ({ file, text }));
  const got = load(named);
  if (got.some((s) => /--[\w-]+\s*:/.test(s.text))) return got;
  const own = sourceFiles(ROOT, cfg).filter((f) => /\.(?:css|scss|less)$/i.test(f.file)).map((f) => ({ file: f.file, text: blankComments(f.text) }))
    .filter((f) => walkCss(f.text, f.file).some((r) => r.selectors.some((s) => /^(?::root|html)(?![\w-])/.test(s.trim())) && r.decls.some((d) => d.prop.startsWith('--')))).sort((a, b) => (a.file < b.file ? -1 : 1));
  return load(own.map((f) => f.file));
}
export function readCodeLibrary(ROOT, cfg = {}) {
  const sources = tokenSources(ROOT, cfg);
  const css = sources.map((s) => s.text).join('\n'), axes = codeModes(cfg, css);
  const out = codeLibrary({ sources, axes, naming: cfg.figma?.namingConvention ?? {} });
  // A theme the stylesheets set and the setup does not name is left out of every collection: said, since nobody would see it.
  const named = new Set(axes.flatMap((a) => a.modes.map((m) => m.cssSelector)));
  const left = codeModes({}, css)[0].modes.filter((m) => !named.has(m.cssSelector));
  if (left.length) out.listed.push({ what: `the ${left.map((m) => m.name).join(', ')} theme${left.length === 1 ? '' : 's'}`, why: 'the stylesheets set it and ds-config.json (figma.modes) does not name it: its values are not in the plan' });
  return { files: sources.map((s) => s.file), ...out };
}

// A description with no tokens of its own, filled with what the code declares, for a system that has no Figma: with a
// description or without one. A system that has Figma, or a description that holds its tokens, is left as it is.
export function describedByCode(ROOT, cfg = {}, desc = {}) {
  if (desc.tokens?.length || cfg.figmaFileKey || cfg.figmaSourceKey) return desc;
  const snaps = [cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json', cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'];
  if (snaps.some((f) => existsSync(join(ROOT, f)))) return desc;
  const code = readCodeLibrary(ROOT, cfg);
  if (!code.collections.length && !code.textStyles.length && !code.effectStyles.length) return desc;
  return { ...(desc.why ? { system: cfg.name ?? 'Design system', tokens: [], themes: [], components: [], file: null } : desc), code };
}
