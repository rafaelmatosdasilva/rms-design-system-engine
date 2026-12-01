// media-widths.mjs - a media query's widths held to the theme's breakpoints, shared by the census of a project
// (raw-census.mjs) and the check on each edit as it is made (edit-check.mjs).
//
// CSS cannot use a variable in a media query, so a width equal to a breakpoint is the system's own value. One pixel
// below a breakpoint (the max-width that meets its min-width, 959px or 959.98px beside 960px) is the same breakpoint
// seen from below. Any other width is one the system does not have, said with the nearest.
//
//   breakpointsOf(themeText)   → Map(px → [token name]) from tokens named for a breakpoint (--breakpoint-md, --bp-lg)
//   offBreakpoint(line, bps)   → [{ value, px, near: { name, px } }] each width on a line that is none of them
const px = (n, unit) => +(Number(n) * (/rem|em/i.test(unit) ? 16 : 1)).toFixed(3);

export function breakpointsOf(themeText = '') {
  const out = new Map();
  for (const m of String(themeText).matchAll(/(--[\w-]+)\s*:\s*([^;}\n]+)/g)) {
    if (!/break-?point|(^|-)bp(-|$)|screen|viewport/i.test(m[1])) continue;
    const w = /^(\d*\.?\d+)(px|rem|em)$/i.exec(m[2].trim());
    if (!w) continue;
    const k = px(w[1], w[2]);
    out.set(k, [...(out.get(k) ?? []), m[1]]);
  }
  return out;
}

export function offBreakpoint(line, bps = new Map()) {
  if (!bps.size || !/@media\b/i.test(line)) return [];
  const out = [];
  for (const w of String(line).matchAll(/\b(?:(?:min|max)-width\s*:|width\s*[<>]=?)\s*(\d*\.?\d+)(px|rem|em)\b/gi)) {
    const v = px(w[1], w[2]);
    if ([...bps.keys()].some((b) => Math.abs(v - b) <= 1)) continue;
    const [nb, names] = [...bps].reduce((a, x) => (Math.abs(x[0] - v) < Math.abs(a[0] - v) ? x : a));
    out.push({ value: `${w[1]}${w[2]}`, px: v, near: { name: names[0], px: nb } });
  }
  return out;
}
