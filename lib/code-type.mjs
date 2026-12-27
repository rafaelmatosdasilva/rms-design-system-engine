// A system's text styles read from its CSS variables, for one that keeps none in Figma: each style is a set of variables of
// one name, its size and what goes with it (--heading-07-font-size, --heading-07-font-weight, --heading-07-line-height).
//   typeByWidth(type, widths, styles) → the same styles, each with its whole look at every breakpoint it changes at (at), as the
//                 system's own type package says (packageType), and the breakpoints themselves (widths)
//   codeType(css) → { family, styles: [{ scale, size, weight, lh, ls, family, textTransform }], widths } each part { var, value },
//                 or null when it names none. A part that points at another variable has the value it ends in. A style named
//                 again for a screen (heading-lg-mobile beside heading-lg) is that style there: at and vars, by screen
const PARTS = { 'font-size': 'size', 'font-weight': 'weight', 'line-height': 'lh', 'letter-spacing': 'ls', 'font-family': 'family', 'text-transform': 'textTransform' };
const SIZE = /^(?:\d*\.?\d+(?:px|rem)|clamp\(.+\))$/;
// The widest last, as a system's own breakpoints are listed; the style with no such word is the widest there is.
const SCREENS = [['mobile', /^(?:mobile|phone|handset)$/], ['tablet', /^tablet$/], ['desktop', /^desktop$/]];
// A name that says it is a text style: by its group, or by the job its first word gives it.
const TYPE_GROUP = /^(?:typography|typo|type|typescale|textstyle|textstyles)$/, TYPE_JOB = /^(?:display|heading|headline|title|subtitle|body|paragraph|caption|overline)$/;
const HOLDER = /^(?:theme|semantic|global|sys|system|token|tokens|typography|typo|type|typescale|textstyle|textstyles|font)$/;

export function codeType(css = '') {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, ''), by = new Map(), said = new Map();
  for (const [, name, value] of text.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) if (!said.has(name)) said.set(name, value.trim());   // the first said, the one that holds whatever the theme or screen
  const ends = (v, seen = new Set()) => { const m = /^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/.exec(v); if (!m) return v; if (seen.has(m[1])) return ''; seen.add(m[1]); return said.has(m[1]) ? ends(said.get(m[1]), seen) : ends((m[2] ?? '').trim(), seen); };
  for (const [v, value] of said) {
    const m = /^--([\w-]+?)-(font-size|font-weight|line-height|letter-spacing|font-family|text-transform)$/.exec(v); if (!m) continue;
    const end = ends(value); if (!end) continue;
    const style = by.get(m[1]) ?? {}; style[PARTS[m[2]]] = { var: v, value: end };
    if (m[2] === 'font-size' && end !== value) style.through = true;
    by.set(m[1], style);
  }
  // A size alone is a component's own setting, never a text style. So is one that takes a text style's tokens (--chip-font-size:
  // var(--body-font-size)), unless its own name says it is one.
  const named = (n) => { const w = n.split('-'); return w.some((x) => TYPE_GROUP.test(x)) || w.slice(0, 2).some((x) => TYPE_JOB.test(x)); };
  const sized = [...by].filter(([n, s]) => SIZE.test(s.size?.value ?? '') && (s.weight || s.lh) && (!s.through || named(n)));
  if (sized.length < 2) return null;
  // The words every one of them starts with are the library's (its prefix, then the group they sit in), not part of a style's name.
  const words = sized.map(([n]) => n.split('-')); let shared = 0;
  while (words.every((w) => w.length > shared + 1 && w[shared] === words[0][shared]) && (!shared || HOLDER.test(words[0][shared]))) shared++;
  let styles = sized.map(([, s], i) => { const { through: _, ...parts } = s; return { scale: words[i].slice(shared).join(' '), ...parts }; });
  // A style of one name for each screen is one style.
  const base = new Map(styles.map((s) => [s.scale, s])), used = new Set(), gone = new Set();
  for (const s of styles) {
    const w = s.scale.split(' '), screen = SCREENS.find(([, re]) => re.test(w[w.length - 1]))?.[0], of = screen && base.get(w.slice(0, -1).join(' '));
    if (!of) continue;
    const keys = Object.keys(s).filter((k) => k !== 'scale'), put = (to, name, from) => { (to.at ??= {})[name] = Object.fromEntries(keys.filter((k) => from[k]).map((k) => [k, from[k].value])); (to.vars ??= {})[name] = Object.fromEntries(keys.filter((k) => from[k]).map((k) => [k, from[k].var])); };
    put(of, screen, s); used.add(screen); gone.add(s);
  }
  if (used.size) {
    used.add('desktop'); styles = styles.filter((s) => !gone.has(s));
    for (const s of styles) if (s.at && !s.at.desktop) { const keys = Object.values(PARTS).filter((k) => s[k]); s.at.desktop = Object.fromEntries(keys.map((k) => [k, s[k].value])); s.vars.desktop = Object.fromEntries(keys.map((k) => [k, s[k].var])); }
  }
  const family = /(?:^|[}\s,])(?:body|html|:root)[^{}]*\{[^{}]*?(?<![\w-])font-family\s*:\s*([^;{}]+)/.exec(text)?.[1].trim() ?? null;
  return { family: family && !/^(inherit|initial|unset)$/.test(family) ? ends(family) || family : null, styles, ...(used.size ? { widths: SCREENS.filter(([n]) => used.has(n)).map(([n]) => ({ label: n, value: n })) } : {}) };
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
