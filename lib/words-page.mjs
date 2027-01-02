// words-page.mjs - the team's words for the Voice page and for Ask: each row of its word lists with its condition and
// whether a check holds it, and the words the products say in two ways that no list holds, each offered as a row to add.
//
//   productTexts(ROOT, cfg)               → [{ text, component, role, product }]: what the products show, in any framework
//   wordsView(intent, texts, decisions)   → { rows, offers }, or null when the team keeps no list of words
//     rows:   { words, stance, use, or, note, meaning, check, of, page, url, section }
//             check   'held' (a check holds it), 'where' (held only where its condition says), 'note' (for a person)
//     offers: { ways: [{ text, n, products, example }], page, url, row, columns, cells }
// An offer the team turned down is a decision on the list's page that names the words, and is not made again.
import { contentGuidance, isHeld, textsOfMarkup } from './content-guidance.mjs';
import { offerRow, wordWays } from './word-list.mjs';

export async function productTexts(ROOT, cfg) {
  const { productFiles } = await import('./usage-map.mjs');
  return productFiles(ROOT, cfg).filter((f) => f.productName && !f.prototype).flatMap((f) => textsOfMarkup(f.text).map((t) => ({ ...t, product: f.productName })));
}

const turnedDown = (ways, decisions) => decisions.some((d) => { const said = [d.what, d.title, ...(d.ruledOut ?? [])].filter(Boolean).join(' ').toLowerCase(); return ways.every((w) => said.includes(`"${w.text}"`)); });

// A word kept for some places ("only for serious errors") is right there, so it reads as one to take care with. Checks
// still hold it everywhere else.
const shownAs = (r) => (r.stance === 'avoid' && r.when?.kept ? 'care' : r.stance);

export function wordsView(intent, texts = [], decisions = []) {
  const { rules, lists = [] } = contentGuidance(intent);
  const listed = rules.filter((r) => r.row);
  if (!listed.length) return null;
  const rows = listed.map((r) => ({ words: r.words, stance: shownAs(r), use: r.use, ...(r.or ? { or: r.or } : {}), note: r.note, ...(r.meaning ? { meaning: r.meaning } : {}),
    check: !isHeld(r) ? (r.stance === 'prefer' && !r.when ? null : 'note') : r.when || r.of ? 'where' : 'held', ...(r.of ? { of: r.of } : {}), page: r.page, url: r.url, section: r.section }));
  // The list every product reads: a component's own list is no place for a word said across them.
  const list = lists.filter((l) => !l.rules.some((r) => r.of)).sort((a, b) => b.rules.length - a.rules.length)[0];
  // A word a sentence of the guidance already rules on is decided too.
  const offers = list ? wordWays(texts, rules.filter((r) => r.kind === 'term')).filter((o) => !turnedDown(o.ways, decisions)).map((o) => ({ ways: o.ways, page: list.page, url: list.url, columns: list.table.columns, ...offerRow(list.table, list.columns, o) })) : [];
  return { rows, offers };
}
