// What a system's colour modes are. Figma has one word, mode, for a light and dark pair, for a set of themes, for a
// brand in light and dark. Told from what each mode draws, never from the word alone:
//   isDark(mode, vars)         → true | false | null: said in ds-config.json (figma.modes[].scheme), else by a plain
//                                light or dark in its name, else by the page background it draws
//   colourModeKinds(modes, vars) → { kind: 'scheme' | 'themes', modes: [{ dark }] }: a light and a dark alone are a
//                                scheme, any other set is themes.
import { parseColor } from './css-values.mjs';

const DARK = /(^|[^a-z])(dark|night)([^a-z]|$)/i, LIGHT = /(^|[^a-z])(light|day)([^a-z]|$)/i;
const words = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
const lum = ([r, g, b]) => { const f = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };

// The page's own ground in a mode: the token named for it, the plainest name first; never a component's or an inverse one.
const GROUND = [/(^|[/ _-])(app|page|screen|canvas|body)[/ _-]?(background|bg)?([/ _-](default|base|primary|color))?$/i, /(^|\/)(background|bg)([/ _-](default|base|primary|color|body|page|app))?$/i, /(^|\/)surface([/ _-](default|base|primary|color))?$/i];
function groundOf(toks = {}) {
  const names = Object.keys(toks).filter((n) => !/invers|button|input|field|card|modal|tooltip/i.test(n));
  for (const re of GROUND) {
    const hit = names.filter((n) => re.test(n)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((n) => parseColor(toks[n])).find((c) => c && (c[3] ?? 1) >= 1);
    if (hit) return hit;
  }
  return null;
}

export function isDark(mode = {}, vars = {}) {
  if (/^(dark|light)$/i.test(mode.scheme ?? '')) return /dark/i.test(mode.scheme);
  const n = words(mode.name);
  if (DARK.test(n) !== LIGHT.test(n)) return DARK.test(n);
  const g = groundOf(vars?.color?.[mode.snapshotKey ?? String(mode.name ?? '').toLowerCase()]);
  // Under this lightness white words read better on it than black ones.
  return g ? lum(g) < 0.179 : null;
}

export function colourModeKinds(modes = [], vars = {}) {
  const dark = modes.map((m) => !!isDark(m, vars));
  return { kind: modes.length === 2 && dark[0] !== dark[1] ? 'scheme' : 'themes', modes: dark.map((d) => ({ dark: d })) };
}

// The same, for a system read from its code alone: its modes' values are its variables' (--acme-color-background-page),
// known once its stylesheets are read. Each hyphen of a variable's name stands where a design file's name has a slash.
export function modeKindsFromCode(axis, modes = [], allVars = []) {
  if (!axis?.values?.length) return axis;
  const color = {};
  for (const v of allVars) (v.modes ?? []).forEach((m, i) => { if (v.var && v.values?.[i]) (color[m] ??= {})[v.var.replace(/^--/, '').replace(/[-_]+/g, '/')] = v.values[i]; });
  const said = modes.map((m) => ({ ...m, snapshotKey: m.name })), kinds = colourModeKinds(said, { color }), at = new Map(modes.map((m, i) => [m.name, kinds.modes[i].dark]));
  axis.kind = kinds.kind;
  axis.values = axis.values.map((v) => ({ ...v, dark: at.get(v.label) ?? v.dark }));
  return axis;
}
