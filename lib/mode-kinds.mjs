// What a system's colour modes are. Figma has one word, mode, for a light and dark pair, for a set of themes, for a
// brand in light and dark; the page offers each its own way. Told from what each mode draws, never from the word alone:
//   isDark(mode, vars)         → true | false | null: said in ds-config.json (figma.modes[].scheme), else by a plain
//                                light or dark in its name, else by the page background it draws
//   colourModeKinds(modes, vars) → { kind: 'scheme' | 'themes', modes: [{ dark, family }] }: a light and a dark alone
//                                are a scheme; any other set is themes. family is the theme a mode belongs to when a
//                                theme is drawn in light and in dark (Acme Light, Acme Dark), null when none is
//                                (figma.modes[].theme names it where the names do not).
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

// A mode's theme: its name without the word that says light or dark.
const themeName = (m) => String(m.theme ?? words(m.name).replace(/(^|[^a-z])(dark|night|light|day)(?=[^a-z]|$)/i, '$1').replace(/\b(mode|theme)\b/gi, '').replace(/^[\s/·|,()_-]+|[\s/·|,()_-]+$/g, '').replace(/\s+/g, ' '));

export function colourModeKinds(modes = [], vars = {}) {
  const read = modes.map((m) => ({ dark: isDark(m, vars), family: themeName(m) }));
  if (read.length === 2 && read.filter((r) => r.dark).length === 1 && !modes.some((m) => m.theme)) return { kind: 'scheme', modes: read.map((r) => ({ dark: !!r.dark, family: null })) };
  // Themes in light and dark only where at least one has both, and none has two of the same.
  const by = Map.groupBy ? Map.groupBy(read, (r) => r.family.toLowerCase()) : read.reduce((a, r) => a.set(r.family.toLowerCase(), [...(a.get(r.family.toLowerCase()) ?? []), r]), new Map());
  const sets = [...by.values()], paired = sets.some((x) => x.length === 2 && !!x[0].dark !== !!x[1].dark) && sets.every((x) => x.length === 1 || (x.length === 2 && !!x[0].dark !== !!x[1].dark));
  return { kind: 'themes', modes: read.map((r) => ({ dark: !!r.dark, family: paired ? r.family || 'Standard' : null })) };
}
