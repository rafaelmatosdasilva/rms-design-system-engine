// not-for-new.mjs - a token the team keeps out of new work, as its own words say it.
//
// Marking a token deprecated warns every product at once, so a team puts it off while new screens go on using it. This is
// the step before: "Not for new work", with the token to use instead, written where a deprecation is already written (a
// token's $description, the comment beside a custom property, a variable's description in Figma). Nothing else reads it as
// a deprecation, so nobody who uses the token today is told to move.
//
//   isLeaving(text)               → whether the words keep it out of new work
//   insteadIn(text, known)        → { name } the known token the words name, { said } words that name none, or null
//                                   known: [[name, value]], the first name that fits the most words wins
//   leavingNames(vars)            → the names Figma's own descriptions keep out of new work (the vars snapshot)
const SAYS = /(?<![\w-])@?not[- ]for[- ]new[- ](?:work|use)\b/i;
export const isLeaving = (text) => SAYS.test(String(text ?? ''));

export const wordsIn = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const LEADS = [/@(?:use-?instead|superseded-?by|replaced-?by)\b[\s:]*/gi, /\b(?:replaced|superseded)\s+(?:by|with)\s+/gi, /\bin\s+favou?r\s+of\s+/gi, /\b(?:use|prefer)\s+(?:the\s+)?/gi, /\binstead\s*:\s*/gi];
export function insteadIn(text, known = []) {
  const s = String(text ?? '').replace(/\*\/\s*$/, ''), by = new Map();
  for (const [name, value] of known) { const k = wordsIn(name).join(' '); if (k && !by.has(k)) by.set(k, value); }
  let said = null;
  for (const re of LEADS) for (const m of s.matchAll(re)) {
    const rest = s.slice(m.index + m[0].length).split('\n')[0].replace(/^[\s{`'"(]*var\(/, ''), chunk = /^[\s{`'"(]*(?:var\(\s*)?([^\s,;:{}()`'"]+)/.exec(rest)?.[1]?.replace(/\.+$/, '');
    if (!chunk) continue;
    // A name of several words (Brand/Blue 500) is tried whole first. One written as one word is never cut short: a name the
    // system lacks is said, not taken for a shorter one it has.
    const least = wordsIn(chunk).length, all = wordsIn(rest);
    for (let n = Math.min(all.length, least + 6); n >= least && n > 0; n--) { const hit = by.get(all.slice(0, n).join(' ')); if (hit !== undefined) return { name: hit }; }
    said ??= chunk;
  }
  return said ? { said } : null;
}

export function leavingNames(vars = {}) {
  return new Set(Object.entries(vars?.tokenMeta ?? {}).filter(([, m]) => m?.deprecated !== true && isLeaving(m?.description)).map(([n]) => n));
}
