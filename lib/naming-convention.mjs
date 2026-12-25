// naming-convention.mjs — the ONE place that maps a Figma token path ⇄ a CSS custom-property name.
//
// Every DS may name its tokens and its CSS vars differently, so the mapping is NOT hardcoded: each
// project declares its own convention in `ds-config.json → figma.namingConvention`, and this module
// applies it. Zero-config reproduces the historical behaviour EXACTLY (no regression). No DS shape is
// imposed — this honours the No-imposed-structure principle. It replaces ~6 duplicated inline copies
// of the convention that previously lived (and drifted) across the gate scripts, and that baked one
// DS's quirks (`iconText`→`text`, drop `/default`) into the engine.
//
//   figma.namingConvention: {
//     prefix?:       "--",                 // CSS custom-property prefix
//     separator?:    "-",                  // what joins the token path segments in the CSS var
//     dropSegments?: ["color", "default"], // trailing path segments dropped before mapping
//     aliases?:      { iconText: "text" }, // per-segment renames (Figma segment → CSS segment)
//     iconTextAlias?: true,                // legacy shorthand: false removes the iconText→text alias
//     colorNamespace?: "color",            // colour tokens get this first segment (Tailwind v4: --color-surface-base)
//     namespaces?:   { space: "spacing" }, // the first segment renamed, colour and sizing alike (--spacing-2)
//     preset?:       "tailwind",           // colorNamespace "color" and namespaces space→spacing, radii→radius
//     case?:         "preserve"            // per-segment case: "preserve" | "kebab"
//                                          //   "kebab" splits camelCase (selectedHover → selected-hover),
//                                          //   so a DS that flattens combined states in code can match.
//     dropRestatedFolders?: true           // a folder whose words the name itself says again is only a folder:
//                                          //   Edge/edge-calm-1 → --edge-calm-1. Chip/Mint/chip-ink
//                                          //   keeps Mint, which the name does not say.
//   }
//
// `dropSegments` and `iconTextAlias` are the SAME keys parity-check.mjs already reads — this module is
// the one place every other gate now shares, so the schema stays single. Importing this runs nothing.

export const DEFAULT_NAMING = {
  prefix: '--',
  separator: '-',
  dropSegments: ['color', 'default'],
  aliases: { iconText: 'text' },
  case: 'preserve',
};

// Build the effective spec from ds-config, honouring the legacy `iconTextAlias` boolean.
export const PRESETS = { tailwind: { colorNamespace: 'color', namespaces: { space: 'spacing', spaces: 'spacing', radii: 'radius', rounded: 'radius' } } };
export function resolveNamingSpec(cfg = {}) {
  const nc = (cfg && cfg.figma && cfg.figma.namingConvention) || {};
  const preset = PRESETS[nc.preset] ?? {};
  const aliases = { ...(nc.aliases ?? DEFAULT_NAMING.aliases) };
  if (nc.iconTextAlias === false) delete aliases.iconText;
  return {
    prefix:       nc.prefix       ?? DEFAULT_NAMING.prefix,
    separator:    nc.separator    ?? DEFAULT_NAMING.separator,
    dropSegments: nc.dropSegments ?? DEFAULT_NAMING.dropSegments,
    aliases,
    case:         nc.case         ?? DEFAULT_NAMING.case,
    ...(nc.dropRestatedFolders ? { dropRestatedFolders: true } : {}),
    colorNamespace: nc.colorNamespace ?? preset.colorNamespace ?? null,
    namespaces:   { ...(preset.namespaces ?? {}), ...(nc.namespaces ?? {}) },
  };
}

// selectedHover → "selected<sep>hover" (lowercased). Only splits a lower/digit→Upper boundary,
// so an already-kebab or single-word segment is unchanged.
function applyCase(seg, mode, sep) {
  if (mode === 'kebab') return seg.replace(/([a-z0-9])([A-Z])/g, `$1${sep}$2`).toLowerCase();
  return seg;
}

// A Figma name segment as a CSS custom property can hold it: each run of what a name cannot carry (a space, a comma,
// brackets, a dot) is one hyphen, and such a run at either end goes, as the tokens export cleans a name (cssName in
// token-exports.mjs). Case is kept (the case knob decides it), and a segment already valid is unchanged, its own
// hyphens included ("heading 1" → "heading-1", "0,75" → "0-75", "radius-lg (radius)" → "radius-lg-radius").
export const cssSegment = (seg) => String(seg).replace(/^[^A-Za-z0-9_-]+|[^A-Za-z0-9_-]+$/g, '').replace(/[^A-Za-z0-9_-]+/g, '-');

const wordsOf = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
function withoutRestated(segs) {
  const said = new Set(wordsOf(segs[segs.length - 1]));
  return segs.filter((s, i) => { const w = wordsOf(s); return i === segs.length - 1 || !w.length || !w.every((x) => said.has(x)); });
}

// Map a Figma token PATH ("node/border/selected/color") to a CSS var ("--node-border-selected").
// `raw:true` skips dropSegments + aliases + case — the purely structural form (effect/motion style
// names): just prefix + segments joined by the separator.
// A namespace (Tailwind v4's --color-…, --spacing-…) is part of the name in both forms: `namespaces` renames the
// first segment, and a colour token (the non-raw form) is put under `colorNamespace`. Both forms give a valid CSS
// custom property name (cssSegment), whatever Figma's name holds.
export function tokenToVar(token, spec = DEFAULT_NAMING, { raw = false } = {}) {
  let segs = String(token).split('/');
  if (spec.dropRestatedFolders) segs = withoutRestated(segs);
  if (!raw) {
    while (segs.length > 1 && spec.dropSegments.includes(segs[segs.length - 1])) segs.pop();
    segs = segs.map((s) => spec.aliases[s] ?? s);
    segs = segs.map((s) => applyCase(s, spec.case, spec.separator));
  }
  segs = segs.map(cssSegment).filter(Boolean);
  if (!segs.length) segs = [''];
  if (spec.namespaces && spec.namespaces[segs[0]]) segs[0] = spec.namespaces[segs[0]];
  if (!raw && spec.colorNamespace && segs[0] !== spec.colorNamespace) segs.unshift(spec.colorNamespace);
  return spec.prefix + segs.join(spec.separator);
}

// Every token name a vars snapshot holds, of every collection.
export function tokenNames(snap = {}) {
  return new Set([
    ...Object.values(snap.color ?? {}).flatMap((m) => Object.keys(m ?? {})), ...Object.keys(snap.sizing ?? {}), ...Object.keys(snap.strings ?? {}),
    ...Object.values(snap.modeVariants ?? {}).flatMap((s) => Object.keys(s?.vars ?? {})),
    ...(snap.figmaTokens?.tokens ?? []).filter((t) => t?.name && t.kind !== 'BOOLEAN').map((t) => t.name),
  ]);
}
// The name the code gives a token when it is not the convention's, for the ones that can only be that token:
//   • the same words in another order, three or more (Chip/Mint/chip-ink is --chip-ink-mint). Two say too little:
//     Edge/shelf is never --shelf-edge;
//   • without its folders, when its own name says two words or more (Extras/Glow/soft-glow is --soft-glow). One word
//     says too little: Knob/background is never --background;
//   • the name Figma keeps in brackets beside a value (12px (gap-04) is --gap-04).
// Only a variable the CSS declares, that no other token is named for, and that one token alone points at. What it holds
// is still compared. given: what the project's map already says ({ token: variable }), which stands. → Map(the convention's name in lower case → the declared one)
export function namesInCode(tokens, declared, spec = DEFAULT_NAMING, given = {}) {
  const names = [...declared], lower = new Set(names.map((n) => n.toLowerCase())), forms = (t) => [...new Set([tokenToVar(t, spec), tokenToVar(t, spec, { raw: true })])];
  const words = (n) => wordsOf(n.startsWith(spec.prefix) ? n.slice(spec.prefix.length) : n), key = (n) => words(n).sort().join(' ');
  const taken = new Set(Object.values(given).filter(Boolean).map((v) => String(v).toLowerCase())), missing = [];
  for (const t of tokens) {
    if (Object.hasOwn(given, t)) continue;
    const own = forms(t), hit = own.filter((v) => lower.has(v.toLowerCase())); if (hit.length) hit.forEach((v) => taken.add(v.toLowerCase())); else missing.push([t, own]); }
  const byWords = new Map(), byName = new Map();
  for (const n of names) if (n.startsWith(spec.prefix) && !taken.has(n.toLowerCase())) { byWords.set(key(n), [...(byWords.get(key(n)) ?? []), n]); byName.set(words(n).join(' '), n); }
  const found = missing.map(([t, own]) => {
    const same = words(own[0]).length > 2 ? byWords.get(key(own[0])) ?? [] : [], last = String(t).split('/').pop(), bracketed = /\(([^()]+)\)\s*$/.exec(last)?.[1];
    const alone = [bracketed, last].filter(Boolean).map((x) => wordsOf(x)).find((w) => w.length > 1 && byName.has(w.join(' ')));
    return [own, same.length === 1 ? same[0] : !same.length && alone ? byName.get(alone.join(' ')) : null];
  }).filter(([, n]) => n);
  const times = new Map(); for (const [, n] of found) times.set(n, (times.get(n) ?? 0) + 1);
  return new Map(found.filter(([, n]) => times.get(n) === 1).flatMap(([own, n]) => own.map((v) => [v.toLowerCase(), n])));
}

// Best-effort reverse: a CSS var ("--node-border-selected") back to a token path
// ("node/border/selected"). Used by the CSS→Figma round-trip (naming gate).
export function varToToken(cssVar, spec = DEFAULT_NAMING) {
  const body = cssVar.startsWith(spec.prefix) ? cssVar.slice(spec.prefix.length) : cssVar.replace(/^--/, '');
  return body.split(spec.separator).join('/');
}

// A text scale key from what a structure snapshot records for a component's font: the key itself ('m'), or a bound
// typography variable's name, whose scale is the segment beside the property (typography/m/font-size → 'm',
// font-size/m → 'm'). A capture that kept the variable's full name reads the same as one that kept the key.
const TEXT_PROP = /^(font-?size|size|font-?weight|weight|line-?height)$/i;
export function textScaleKey(v) {
  if (v == null || !String(v).includes('/')) return v;
  const parts = String(v).split('/');
  const i = parts.findIndex((p) => TEXT_PROP.test(p));
  return i > 0 ? parts[i - 1] : i === 0 && parts.length > 1 ? parts[1] : v;
}
// A structure snapshot's components with their font fields read as text scale keys.
export function withTextScaleKeys(components = {}) {
  const out = {};
  for (const [name, c] of Object.entries(components ?? {})) out[name] = c && typeof c === 'object' ? { ...c, fontSizeVar: textScaleKey(c.fontSizeVar), fontWeightVar: textScaleKey(c.fontWeightVar) } : c;
  return out;
}
