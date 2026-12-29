// theme-parts.mjs - which theme each stylesheet, and each block of one, belongs to.
//
//   stemOf(path)                  → a stylesheet's name with no folder, no ending and no leading "_" (_acme.scss → acme)
//   namedIn(selector, modes)      → the themes a selector names, as keys: [data-brand="acme"], .theme-acme → ['acme']; a
//                                   mode's own attribute or class names none
//   modeInName(words, modes)      → the mode one of these words is, by its name in ds-config.json, or null
//   themeParts(files, { modes })  → [{ name, parts: [{ file, only, mode }] }] for files [{ name, css, source? }]: only, the
//                                   theme's key in a file several themes share; mode, the one its file's name says
export const stemOf = (p) => String(p ?? '').split('?')[0].split(/[\\/]/).pop().replace(/\.(css|scss|sass|less)$/i, '').replace(/^_(?=.)/, '');
export const keyOf = (s) => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const attrOf = (m) => { const at = /^data:([\w-]+)=(.+)$/.exec(String(m?.cssSelector ?? '')); return at && (at[1].startsWith('data-') ? at[1] : `data-${at[1]}`); };
const MODE_WORD = /^(light|dark|dim|night|day|(?:high-)?contrast|system|auto|default|compact|cozy|comfortable|rtl|ltr)$/i;
export function namedIn(selector, modes = []) {
  const sel = String(selector).replace(/:not\([^()]*\)/g, ''), attrs = new Set(modes.map(attrOf).filter(Boolean)), out = new Set();
  const classes = new Set(modes.map((m) => /^class:([\w-]+)$/.exec(String(m?.cssSelector ?? ''))?.[1]).filter(Boolean));
  for (const [, attr, v] of sel.matchAll(/\[(data-[\w-]+)\s*=\s*["']?([^"'\]]+)["']?\s*\]/g)) if (!attrs.has(attr) && !MODE_WORD.test(v)) out.add(keyOf(v));
  for (const [, c] of sel.matchAll(/\.([\w-]+)/g)) { const m = /^(?:theme|brand)-+(.+)$/.exec(c) ?? /^(.+)-(?:theme|brand)$/.exec(c); if (m && !classes.has(c) && !MODE_WORD.test(m[1])) out.add(keyOf(m[1])); }
  return [...out];
}

export function modeInName(words, modes = []) {
  for (const w of [].concat(words)) { const m = modes.find((x) => keyOf(x.name) === keyOf(w) || (x.snapshotKey && keyOf(x.snapshotKey) === keyOf(w))); if (m) return m.name; }
  return null;
}
// A folder or a file that says what it holds, and never whose it is.
const PLACE = /^(themes?|brands?|css|scss|styles?|stylesheets?|tokens?|variables?|colou?rs?|index|main|base|src|lib|dist|public|assets|packages|\.+|)$/i;

export function themeParts(files = [], { modes = [] } = {}) {
  const themes = [], at = new Map();
  const put = (name, part) => { const k = keyOf(name); if (!at.has(k)) { at.set(k, { name, parts: [] }); themes.push(at.get(k)); } at.get(k).parts.push(part); };
  // The theme and the mode a file's name says together: acme-dark, or dark in a folder acme.
  const read = files.map((f) => {
    const stem = stemOf(f.name), words = stem.split(/[-_.]+/), said = modeInName([stem, words.at(-1), words[0]], modes), folder = String(f.source ?? '').split(/[\\/]/).slice(0, -1).pop() ?? '';
    const rest = said ? [stem].filter((x) => keyOf(x) !== keyOf(said)).map((x) => { const w = x.split(/([-_.]+)/); return keyOf(w.at(-1)) === keyOf(said) ? w.slice(0, -2).join('') : keyOf(w[0]) === keyOf(said) ? w.slice(2).join('') : x; })[0] : stem;
    const whose = rest && !PLACE.test(rest) ? rest : !PLACE.test(folder) && !/^[\w-]+(\.[\w-]+)+$/.test(folder) ? folder : null;
    return { f, stem, mode: said, whose };
  });
  for (const r of read) {
    const named = [...new Set([...String(r.f.css ?? '').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)].flatMap((m) => namedIn(m[1], modes)))];
    if (named.length > 1) { for (const k of named) put(k, { file: r.f, only: k, mode: null }); continue; }
    // One theme only where another file says the same one, and no two of them the same mode.
    const kin = r.whose ? read.filter((x) => x.whose && keyOf(x.whose) === keyOf(r.whose)) : [];
    const together = kin.length > 1 && kin.some((x) => x.mode) && new Set(kin.map((x) => x.mode ?? '')).size === kin.length;
    put(together ? r.whose : r.stem, { file: r.f, only: null, mode: together ? r.mode : null });
  }
  return themes;
}
