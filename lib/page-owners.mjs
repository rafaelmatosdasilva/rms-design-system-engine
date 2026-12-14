// Whose page a page of the intent layer is, said in one place (it imports nothing, so every reader of the layer can).
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Whose page each one is, when several components read the same one: the component it is named for, else the last
// to match it (the last of two it is named for, as it always was). Never the other way round: a page named Tile One is tileOne's, whichever component shares its file.
// matched: matchComponents'. → Map(entity → name)
export function pageOwners(matched) {
  const out = new Map(), isNamed = (n, e) => [norm(e.name), norm(String(e.id ?? '').replace(/^(component|element)[-_:]?/i, ''))].includes(norm(n));
  for (const [n, e] of matched ?? []) if (!out.has(e) || isNamed(n, e) || !isNamed(out.get(e), e)) out.set(e, n);
  return out;
}
