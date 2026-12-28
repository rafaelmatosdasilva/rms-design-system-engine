// The stylesheets a page's components hold in their shadow roots, each rule written once. Every component built with one
// set of mixins ships the same rules again (its reset, its text styles, its fields), so a large library's sheets were
// the heaviest thing in the page and three quarters of them were copies.
//
//   packSheets({ name: css }) → { rules: [text], of: { name: [first, how many, first, how many, …] } }
//   sheetText(packed, name) → its css, letter by letter as it was; '' for one it has not got
//
// A sheet is cut after each closing brace, wherever that brace is: the pieces only have to join back into the same text.
// The page joins them itself (fillSheets, 00-start.js), once for a sheet.
export function packSheets(sheets) {
  const rules = [], at = new Map(), of = {};
  for (const [name, css] of Object.entries(sheets)) {
    const runs = of[name] = [];
    for (const piece of String(css).split(/(?<=\})/)) {
      if (!piece) continue;
      let i = at.get(piece); if (i === undefined) { i = rules.length; at.set(piece, i); rules.push(piece); }
      const n = runs.length; if (n && runs[n - 2] + runs[n - 1] === i) runs[n - 1]++; else runs.push(i, 1);
    }
  }
  return { rules, of };
}
export function sheetText(packed, name) {
  const runs = packed?.of?.[name] ?? []; let out = '';
  for (let k = 0; k < runs.length; k += 2) out += packed.rules.slice(runs[k], runs[k] + runs[k + 1]).join('');
  return out;
}
