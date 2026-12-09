// scratch-built.mjs - a component built from scratch where the system has one for the same purpose.
//
// The near-copy check finds a class whose declarations mostly match one of the system's components. A table built
// from divs, a search field with a border of its own or a row of tabs copies none of the system's styles, so it
// passes, though the system has the component for it. Generated pages do this more than anything else.
//
// So the markup is read for what an element is for, not for how it looks: the roles and the native elements that
// say it (a table's rows and cells, a search field, a tab list, a dialog, a switch), as a browser and a screen reader
// read them. When the system has a component for that purpose, found by its name, the raw element is a component
// built by hand. Each finding names what it read (the element and the role or attribute), so nobody is asked to
// trust a guess, and a page with no such role is never flagged: an unlabelled div is read as nothing.
//
// Only raw HTML elements count: a component tag (<DataTable>, <ds-tabs>) is the system already, and so is anything
// inside one of the system's own component files.
//
//   PURPOSES                                → each purpose: its id, how markup says it, and the names a component for it has
//   systemFor(purpose, components)          → the system's component for that purpose, or null
//   scratchFindings(text, addedAt, opts)    → [{ line, text, kind: 'scratch', component, purpose }]; opts.skip leaves out the
//                                             purposes a team's own rule answers

// How the markup says what an element is for, and the words a component made for it is named with.
export const PURPOSES = [
  { id: 'table', purpose: 'a table', says: [/<table\b/i, /\brole\s*=\s*["'](?:table|grid|treegrid)["']/i], names: /^(data[-_ ]?)?(table|grid)$|datatable|datagrid|data[-_ ]?table|data[-_ ]?grid/i },
  { id: 'search field', purpose: 'a search field', says: [/<input\b[^>]*\btype\s*=\s*["']search["']/i, /\brole\s*=\s*["']search(?:box)?["']/i], names: /search/i },
  { id: 'tabs', purpose: 'tabs', says: [/\brole\s*=\s*["']tablist["']/i], names: /^tabs$|tab[-_ ]?(bar|list|group)|segmented/i },
  { id: 'dialog', purpose: 'a dialog', says: [/<dialog\b/i, /\brole\s*=\s*["'](?:alert)?dialog["']/i], names: /dialog|modal/i },
  { id: 'switch', purpose: 'a switch', says: [/\brole\s*=\s*["']switch["']/i], names: /switch|toggle$/i },
  { id: 'menu', purpose: 'a menu', says: [/\brole\s*=\s*["']menu["']/i], names: /^menu$|dropdown[-_ ]?menu|context[-_ ]?menu|menu[-_ ]?list/i },
  { id: 'choice from a list', purpose: 'a choice from a list', says: [/\brole\s*=\s*["'](?:combobox|listbox)["']/i], names: /select|combo[-_ ]?box|autocomplete|dropdown$/i },
  { id: 'group of options', purpose: 'a group of options', says: [/\brole\s*=\s*["']radiogroup["']/i], names: /radio[-_ ]?group|segmented|toggle[-_ ]?group|button[-_ ]?group|chip[-_ ]?group/i },
  { id: 'progress bar', purpose: 'a progress bar', says: [/<progress\b/i, /\brole\s*=\s*["']progressbar["']/i], names: /progress/i },
  { id: 'tooltip', purpose: 'a tooltip', says: [/\brole\s*=\s*["']tooltip["']/i], names: /tooltip/i },
  { id: 'pagination', purpose: 'pagination', says: [/\baria-label\s*=\s*["'][^"']*paginat/i], names: /paginat/i },
  { id: 'breadcrumb', purpose: 'a breadcrumb', says: [/\baria-label\s*=\s*["'][^"']*breadcrumb/i], names: /breadcrumb/i },
  { id: 'disclosure', purpose: 'a disclosure', says: [/<details\b/i], names: /accordion|disclosure|collaps|expand/i },
];

// The system's component for a purpose: the one whose name says it, the shortest name first (Table before
// TableCell), so a part of a component is never named in its place.
export function systemFor(p, components = []) {
  const parts = /cell|row|head|header|footer|item|panel|trigger|content|option|tab$|label|icon/i;
  const fit = components.filter((n) => p.names.test(String(n)) && !parts.test(String(n).replace(p.names, '')));
  return fit.sort((a, b) => String(a).length - String(b).length)[0] ?? null;
}

// The opening tag a line holds, when it is a raw HTML element (lower case, no dash): a component's tag never is.
const RAW_TAG = /<([a-z][a-z0-9]*)\b(?![-:.\w])[^>]*>/g;

export function scratchFindings(text = '', addedAt = new Set(), { components = [], ownFile = false, skip = new Set() } = {}) {
  if (ownFile || !components.length) return [];
  const out = [], seen = new Set();
  String(text).split('\n').forEach((l, i) => {
    const line = i + 1;
    if (!addedAt.has(line)) return;
    for (const m of l.matchAll(RAW_TAG)) {
      const tag = m[0];
      for (const p of PURPOSES) {
        if (skip.has(p.id)) continue;   // a team's own rule names the component for this purpose (use-for.mjs)
        const said = p.says.find((re) => re.test(tag));
        if (!said) continue;
        const component = systemFor(p, components);
        if (!component || seen.has(`${line}|${component}`)) continue;
        seen.add(`${line}|${component}`);
        // What it was read from: the attribute that says it (type="search", role="table"), else the element itself.
        const attr = [...tag.matchAll(/\b(?:role|type|aria-label)\s*=\s*["'][^"']*["']/gi)].map((x) => x[0].replace(/\s*=\s*/, '=')).find((x) => said.test(`<${m[1]} ${x}>`));
        const read = attr ?? `<${m[1]}>`;
        out.push({ line, kind: 'scratch', component, purpose: p.purpose,
          text: `<${m[1]}> builds ${p.purpose} by hand (read from ${read}), and the system's ${component} is for that; use the component, or ask the person whether this one belongs in the system` });
      }
    }
  });
  return out;
}
