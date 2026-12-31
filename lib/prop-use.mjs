// prop-use.mjs - what a component's own code does with an option it takes, where that is not what its name promises.
//
// A stepper listed "value" and "count", both numbers. Its code draws one and never reads the other, so a page that
// gave value="2" drew 0, and the card and the check both said all was well. A progress bar listed "label" and only
// ever hands it to a screen reader, so three bars stood side by side with nothing saying which was which.
//
//   propUse(text, name, bases)  → 'unread' (no code of its class or of the classes it extends reads it)
//                               | 'spoken' (it only ever fills aria-label) | null (drawn, or not known)
//   unreadByAll(parts)         → the unread ones no neighbouring component reads for it
//   iconNamesIn(text)           → the names an icon component's own table of drawings holds
const quiet = (t) => String(t ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, '$1');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

export function propUse(text, name, bases = null) {
  const own = quiet(text), n = esc(name);
  if (/\bclass\b[^{]*\bextends\b/.test(own)) {
    const all = [own, ...(bases?.list ?? []).map((b) => quiet(b.text))].join('\n');
    const reads = [...all.matchAll(new RegExp(`\\bthis\\.${n}\\b(?!\\s*=(?!=))`, 'g'))];
    const spoken = [...all.matchAll(new RegExp(`aria-label=(["']?)\\$\\{[^{}]*\\bthis\\.${n}\\b[^{}]*\\}`, 'g'))];
    if (reads.length) return spoken.length === reads.length ? 'spoken' : null;
    // Read some other way (this[key], { value } = this, an attribute its styles look at, a change it is told of), or a
    // class it extends that was not found: not known, so nothing is said.
    if (bases?.stops || /\bthis\[|\}\s*=\s*this\b|\bsuper\.render\(/.test(all)) return null;
    if (new RegExp(`\\[${esc(kebab(name))}\\b|\\[${n}\\b|\\.(?:has|get)\\(\\s*["'\`]${n}["'\`]|(?:get|has)Attribute\\(\\s*["'\`](?:${n}|${esc(kebab(name))})["'\`]|reflect:\\s*(?:true|!0)[^)]*\\)\\s*\\]\\s*,[^;]*["']${n}["']`).test(all)) return null;
    // Handed whole to a function that may read it there (field.value inside a helper given this).
    if (/[(,]\s*this\s*[,)]/.test(own) && new RegExp(`\\.${n}\\b(?!\\s*=(?!=))`).test(all)) return null;
    return new RegExp(`["'\`]${n}["'\`]|\\b${n}\\b\\s*[:=;?!]`).test(own) ? 'unread' : null;
  }
  // Vue, Svelte, Angular and React: the markup alone, where a use is an expression that holds the name.
  const markup = /<template\b[^>]*>([\s\S]*)<\/template>/i.exec(own)?.[1] ?? /\breturn\s*\(?\s*(<[\s\S]*)/.exec(own)?.[1] ?? null;
  if (!markup) return null;
  const uses = markup.match(new RegExp(`(?<![\\w.-])(?:props\\.|this\\.)?${n}(?![\\w-]*\\s*=)(?![\\w-])`, 'g')) ?? [];
  const said = markup.match(new RegExp(`(?:v-bind:|:)?\\[?(?:attr\\.)?aria-label\\]?=["'{]+\\s*(?:props\\.|this\\.)?${n}\\s*["'}]+`, 'g')) ?? [];
  return said.length && uses.length === said.length ? 'spoken' : null;
}

// An option one component's code leaves alone may be there for another: a tab's label is read by the row of tabs round
// it. So one is unread only when no component that names it, or that it names, reads an option of that name either.
// parts: { name: { tag, text, unread: [option] } } → { name: [option] }
export function unreadByAll(parts) {
  const all = Object.entries(parts).map(([name, p]) => ({ name, ...p, text: quiet(p.text) })), out = {};
  const names = (text, tag) => !!tag && new RegExp(`(?<![\\w-])${esc(tag)}(?![\\w-])`).test(text);
  for (const c of all) {
    if (!c.unread?.length) continue;
    const near = all.filter((o) => o.name !== c.name && (names(o.text, c.tag) || names(c.text, o.tag)));
    const left = c.unread.filter((p) => !near.some((o) => new RegExp(`(?<!\\bthis)\\.${esc(p)}\\b(?!\\s*=(?!=))|["'\`]${esc(p)}["'\`]\\s*\\]|(?:get|has)Attribute\\(\\s*["'\`]${esc(kebab(p))}`).test(o.text)));
    if (left.length) out[c.name] = left;
  }
  return out;
}

// A table of drawings is long and flat: ["add", a], ["close", b], or icons = { add: AddIcon, close: CloseIcon }.
export function iconNamesIn(text) {
  const t = quiet(text);
  const pairs = [...t.matchAll(/\[\s*(["'`])([a-z][\w-]*)\1\s*,\s*[A-Za-z_$][\w$]*\s*\]/gi)].map((m) => m[2]);
  if (pairs.length >= 8) return [...new Set(pairs)];
  for (const m of t.matchAll(/\b(?:const|let|var)\s+\w*(?:icon|glyph|path)\w*\s*(?::[^=]+)?=\s*\{([^{}]{40,})\}/gi)) {
    const keys = [...m[1].matchAll(/(?:^|,)\s*(["'`]?)([a-z][\w-]*)\1\s*(?::\s*(?:[A-Za-z_$][\w$]*|["'`][^"'`]*["'`])|(?=\s*(?:,|$)))/gi)].map((k) => k[2]);
    if (keys.length >= 8) return [...new Set(keys)];
  }
  return [];
}
