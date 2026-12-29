// own-offer.mjs - the choice every menu of token files starts with: the theme in the system's own files. It runs in the page
// (token-maker.mjs), on what the build read from the project (own-format-files.mjs ownData).
//
//   ownFiles(data, ask, sheets) → { files: [{ path, text }], absent?: ['--x'] } | { why, names? }
//       absent: what it sets that the system's files do not say, which is left out: a theme adds no token of its own
//       why: own-format-files.mjs's, or 'value' (a build works one out), 'place' (no place in the files for one), 'mode' (the
//            files have no such mode), 'read' (what was written did not read back the same), 'same' (it changes nothing)
//       ask: { key: the theme of the system it is ('' its own), or none for a new one; name, slug; from: the key of the theme
//              a new one starts from; changes: { mode: { '--x': value } }, light and dark said as the system says them;
//              vars: every variable of the system, names: { '--x': its name in Figma };
//              linked: { mode: the names a person pointed at another token } }
//       sheets: the theme stylesheets the page already holds, where a file is one of them ({ at: [key, n] })
import { bookFor, ownEdit, ownNew, systemOf } from './own-format.mjs';
import { cellBook, cellEdit, isCells } from './own-cells.mjs';
import { sameText } from './own-values.mjs';
import { keyOf } from './theme-parts.mjs';

export function ownFiles(data, ask, sheets = {}) {
  const sys = systemOf({ axes: data.axes, themes: data.list }), texts = (l) => (l ?? []).map((f) => (f.at ? { ...f, text: sheets[f.at[0]]?.[f.at[1]]?.text ?? '' } : f));
  // A theme whose files are the system's whole set with its values in them (own-cells.mjs) is made when it is asked for.
  const list = (t) => (t?.over ? cellEdit(texts(data.themes[''].files), t.over, { sys, folder: t.folder }).files : texts(t?.files));
  const isNew = ask.key == null, from = keyOf((isNew ? ask.from : ask.key) ?? ''), entry = data.themes[from], own = data.themes[''], system = own?.merged ? texts(own.merged) : list(own), names = ask.names ?? {}, vars = ask.vars ?? Object.keys(names);
  const given = (t) => !!(t?.files || t?.over);
  if (!isNew && !given(entry)) return { why: entry?.why ?? 'none' };
  // A new one is made from the files of the theme it starts from, else from the system's own.
  const mouldKey = given(entry) ? from : '', mould = isNew ? list(data.themes[mouldKey]) : list(entry); if (!mould.length) return { why: entry?.why ?? own?.why ?? 'none' };
  const cells = isCells(mould), absent = new Set(), changes = {}, books = cells ? [cellBook(mould, sys)] : [[mould, isNew ? mouldKey : from], [system, '']].map(([f, k]) => bookFor(f, sys, k, vars, names));
  for (const [mode, by] of Object.entries(ask.changes ?? {})) {
    const m = sys.modes.find((x) => x.name === mode) ?? sys.modes.find((x) => keyOf(x.name) === keyOf(mode)) ?? (/^(light|all)$/i.test(mode) ? sys.modes.find((x) => (x.cssSelector ?? 'root') === 'root') : null);
    if (!m) return { why: 'mode', names: [mode] };
    // What a token comes to once every change is made. One that comes to the same with its own line left out is no change:
    // it follows what it points at, as it did. linked: the names a person pointed at another token themself.
    const at = (n, get) => books.map((b) => b[get](n, m.name)).find((x) => x != null) ?? null, ref = (v) => /^var\(\s*(--[\w-]+)\s*\)$/.exec(String(v))?.[1] ?? null;
    const left = (n, deep = 0) => { const to = at(n, 'pointsAt'); return to && deep < 12 ? comes(to, deep + 1) : at(n, 'end'); }, comes = (n, deep = 0) => { const v = by[n], to = v != null && ref(v); return v == null ? left(n, deep) : to && deep < 12 ? comes(to, deep + 1) : v; };
    for (const [n, v] of Object.entries(by)) {
      if (!books.some((b) => b.find(n))) { absent.add(n); continue; }
      const same = (ask.linked?.[mode] ?? []).includes(n) ? at(n, 'pointsAt') === ref(v) : sameText(left(n), comes(n)); if (at(n, 'value') && same) continue;
      (changes[m.name] ??= {})[n] = v;
    }
  }
  const script = [...new Set([...(data.script?.[''] ?? []), ...(data.script?.[isNew ? mouldKey : from] ?? [])])], o = { sys, names, vars, system, script };
  if (isNew && !Object.keys(changes).length) return { why: 'same' };
  const r = cells ? cellEdit(mould, changes, { sys, folder: isNew ? ask.slug : null }) : isNew ? ownNew(mould, changes, { ...o, theme: ask.slug, name: ask.name, from: { key: mouldKey, name: sys.themes.find((t) => t.key === mouldKey)?.name ?? '' }, base: from && mouldKey === from ? from : '' }) : ownEdit(mould, changes, { ...o, theme: from });
  if (r.left.length) return { why: r.left.some((l) => l.why === 'script') ? 'value' : 'place', names: r.left.map((l) => l.name) };
  if (r.faults.length) return { why: 'read', names: r.faults };
  return { files: r.files.map(({ path, text }) => ({ path, text })), ...(absent.size ? { absent: [...absent] } : {}) };
}
