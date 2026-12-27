// A system's text styles read from its CSS variables, for one that keeps none in Figma: each style is a set of variables of
// one name, its size and what goes with it (--heading-07-font-size, --heading-07-font-weight, --heading-07-line-height).
//   typeByWidth(type, widths, styles) → the same styles, each with its whole look at every breakpoint it changes at (at), as the
//                 system's own type package says (packageType), and the breakpoints themselves (widths)
//   codeType(css) → { family, styles: [{ scale, size, weight, lh, ls }] } each part { var, value }, or null when it names none
const PARTS = { 'font-size': 'size', 'font-weight': 'weight', 'line-height': 'lh', 'letter-spacing': 'ls' };
const SIZE = /^\d*\.?\d+(px|rem)$/;

export function codeType(css = '') {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, ''), by = new Map();
  for (const [, name, part, value] of text.matchAll(/--([\w-]+?)-(font-size|font-weight|line-height|letter-spacing)\s*:\s*([^;{}]+)/g)) {
    const style = by.get(name) ?? {}, key = PARTS[part];
    if (!style[key]) style[key] = { var: `--${name}-${part}`, value: value.trim() };   // the first said, the one that holds whatever the screen
    by.set(name, style);
  }
  const sized = [...by].filter(([, s]) => SIZE.test(s.size?.value ?? '') && (s.weight || s.lh));   // a size alone is a component's own setting, never a text style
  if (sized.length < 2) return null;
  // The prefix every one of them has is the library's, not part of a style's name.
  const first = sized.map(([n]) => n.split('-')[0]), shared = first.every((w) => w === first[0]) ? first[0].length + 1 : 0;
  const styles = sized.map(([n, s]) => ({ scale: n.slice(shared).replace(/-/g, ' ') || n, ...s }));
  const family = /(?:^|[}\s,])(?:body|html|:root)[^{}]*\{[^{}]*?font-family\s*:\s*([^;{}]+)/.exec(text)?.[1].trim() ?? null;
  return { family: family && !/^(inherit|initial|unset)$/.test(family) ? family : null, styles };
}

const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export function typeByWidth(type, widths = [], styles = {}) {
  const by = new Map(Object.entries(styles).map(([n, s]) => [squash(n), s]));
  let any = false;
  const out = type.styles.map((st) => {
    const said = by.get(squash(st.scale))?.at; if (!said || widths.length < 2) return st;
    // What a breakpoint does not say stays as the one under it left it.
    const at = {}; let now = Object.fromEntries(['size', 'weight', 'lh', 'ls'].filter((k) => st[k]).map((k) => [k, st[k].value]));
    for (const w of widths) { now = { ...now, ...(said[w.value] ?? said[w.label] ?? {}) }; at[w.value] = now; }
    any = true; return { ...st, at };
  });
  return any ? { ...type, styles: out, widths } : type;
}
