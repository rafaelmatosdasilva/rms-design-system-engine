// own-offer.mjs - the choice every menu of token files starts with: the theme in the system's own files. It runs in the page
// (token-maker.mjs), on what the build read from the project (own-format-files.mjs ownData).
//
//   ownFiles(data, ask, sheets) → { files: [{ path, text }] } | { why, names? }
//       ask: { key: the theme of the system it is ('' its own), or none for a new one; name, slug; from: the key of the theme
//              a new one starts from; changes: { mode: { '--x': value } }, light and dark said as the system says them;
//              vars: every variable of the system, names: { '--x': its name in Figma } }
//       sheets: the theme stylesheets the page already holds, where a file is one of them ({ at: [key, n] })
import { bookFor, ownEdit, ownNew, systemOf } from './own-format.mjs';
import { sameText } from './own-values.mjs';
import { keyOf } from './theme-parts.mjs';

export function ownFiles(data, ask, sheets = {}) {
  const sys = systemOf({ axes: data.axes, themes: data.list }), list = (t) => (t?.files ?? []).map((f) => (f.at ? { ...f, text: sheets[f.at[0]]?.[f.at[1]]?.text ?? '' } : f));
  const isNew = ask.key == null, from = isNew ? ask.from ?? '' : ask.key, entry = data.themes[from], own = data.themes[''], system = list(own), names = ask.names ?? {}, vars = ask.vars ?? Object.keys(names);
  if (!isNew && !entry?.files) return { why: entry?.why ?? 'none' };
  // A new one is made from the files of the theme it starts from, else from the system's own.
  const mouldKey = entry?.files ? from : '', mould = isNew ? list(data.themes[mouldKey]) : list(entry); if (!mould.length) return { why: entry?.why ?? own?.why ?? 'none' };
  const changes = {}, books = [[mould, isNew ? mouldKey : from], [system, '']].map(([f, k]) => bookFor(f, sys, k, vars, names));
  for (const [mode, by] of Object.entries(ask.changes ?? {})) {
    const m = sys.modes.find((x) => x.name === mode) ?? sys.modes.find((x) => keyOf(x.name) === keyOf(mode)) ?? (/^(light|all)$/i.test(mode) ? sys.modes.find((x) => (x.cssSelector ?? 'root') === 'root') : null);
    if (!m) return { why: 'mode', names: [mode] };
    // What it only says again, the same as the files say it, is no change of the theme's. A value that is what the token
    // comes to is none either, unless what it points at is changed too and would take it along.
    const at = (n, get) => books.map((b) => b[get](n, m.name)).find(Boolean) ?? null, moved = (n, deep = 0) => { const to = at(n, 'pointsAt'); return !!to && deep < 12 && ((to in by && !sameText(at(to, 'end'), by[to])) || moved(to, deep + 1)); };
    for (const [n, v] of Object.entries(by)) {
      const s = at(n, 'value'), points = at(n, 'pointsAt');
      if (s && (sameText(s.raw, v) || (points && v === `var(${points})`) || (!/^var\(/.test(v) && sameText(at(n, 'end'), v) && !moved(n)))) continue;
      (changes[m.name] ??= {})[n] = v;
    }
  }
  const script = [...new Set([...(data.script?.[''] ?? []), ...(data.script?.[isNew ? mouldKey : from] ?? [])])], o = { sys, names, vars, system, script };
  if (isNew && !Object.keys(changes).length) return { why: 'same' };
  const r = isNew ? ownNew(mould, changes, { ...o, theme: ask.slug, name: ask.name, from: { key: mouldKey, name: sys.themes.find((t) => t.key === mouldKey)?.name ?? '' }, base: from && mouldKey === from ? from : '' }) : ownEdit(mould, changes, { ...o, theme: from });
  if (r.left.length) return { why: r.left.some((l) => l.why === 'script') ? 'value' : 'place', names: r.left.map((l) => l.name) };
  if (r.faults.length) return { why: 'read', names: r.faults };
  return { files: r.files.map(({ path, text }) => ({ path, text })) };
}
