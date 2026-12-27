// structure-file.mjs - Figma's structure snapshot, in a shape the engine does not read.
//
// Every reader takes its components from under "components" ({ _meta, components: { Name: {…} } }). A file written by
// hand or by another tool with the components at its top, beside _meta, read as a system with no structure at all: its
// heights, corners and drawn colours were left out with nothing said. This says so.
//
//   looseStructure(snapshot) → the names of the components at its top, [] when the file is as it should be
//   looseStructureLine(names, file) → what to say, in one line
export function looseStructure(snap) {
  if (!snap || typeof snap !== 'object' || Array.isArray(snap) || snap.components) return [];
  return Object.keys(snap).filter((k) => !k.startsWith('_') && snap[k] && typeof snap[k] === 'object' && !Array.isArray(snap[k]));
}
export const looseStructureLine = (names, file) => `⚠️  ${file}: its ${names.length} component${names.length === 1 ? ' is' : 's are'} at the top of the file, where nothing reads ${names.length === 1 ? 'it' : 'them'}, so no height, corner or drawn colour from Figma was used. Move ${names.length === 1 ? 'it' : 'them'} under "components".`;
