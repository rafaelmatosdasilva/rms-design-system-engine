// files-read.mjs - how much of each product's code the usage counts really read, and what stands in the way.
//
// Every count of who uses what (usage-map.mjs) is only as good as the files behind it. A file that cannot be opened, or
// whose imports lead nowhere, used to leave the count in silence, so a product with a third of its files unread looked
// like one that barely uses the system. Here each file that can use a component is either read or not read, and one not
// read says why and what to change.
//
// Whole files only. One use that could not be followed in a file whose other imports were is listed under the
// component it would be a use of (livesIn.unfollowed), and never here.
//
//   A file is not read when     it could not be opened, it is past what one run walks, it is written in a way the
//                               reader does not know, or not one import it draws with could be followed
//   A file is not counted when  nothing in it can use a component (a helper, a store, a type), or its product leaves it
//                               out on purpose (tests, stories, builds, installed packages, a prototype)
//
//   readingOf(files) → { read, unread, products: [{ name, own?, read, unread, causes }], items } | null with no file
//       files: usage-map.mjs productFiles(…), whose own `missed` holds what the walk could not take in
//       causes: [{ cause, says, files, fixes: [{ fix, files, where: [path] }] }], most files first
//   readingIn(reading, folder) → the same count for the files under one folder, null when it holds none
//   readingLines(reading, { strict }) → the terminal's lines · readingSummary(reading) → the summary's · productReading(p) → one product's count in words
//   projectReading(ROOT, cfg) → the reading of a whole project, for a run that has not walked its products yet
//   strangeScript(file, text), strangePage(file, text) → what a file outside the count holds that uses a component in a
//       way the reader does not know: { kind, tags? } | null
import { resolve, relative } from 'node:path';
import { slashed } from './shown-path.mjs';
import { splitSource } from './page-markup.mjs';

// Each cause, in the words the terminal and the control center both say, in the order a person can act on them.
export const CAUSES = {
  alias: 'A path alias the settings lack',
  package: 'A package not installed',
  missing: 'An import that leads to no file',
  syntax: 'A way of writing the engine does not read',
  unopened: 'A file that cannot be opened',
  limit: 'Past what one run reads',
};
const ORDER = Object.keys(CAUSES);

// A way of writing the reader does not know, each with what to do about it.
const KINDS = {
  jsx: 'Rename each `.js` file that holds JSX to `.jsx`',
  render: 'Write the components as tags, not as function calls',
  quoted: 'Write the markup in a template string (`` `<tag>` ``), not in quotes',
  created: 'Write the tag as markup, not with `document.createElement`',
  language: 'Write the template as HTML, not in another template language',
  outside: 'Put the template inside the component\'s own file',
  variable: 'Write the template in the component, or name its file in `templateUrl`',
  export: 'Export the component as `export { Name } from \'…\'`',
  stopped: 'Report the file to the engine, since its reader stopped on it',
};

const RENDER = /\b(?:React\.createElement|createElement|h|jsxs?|_jsxs?)\(\s*[A-Z][\w$]*[a-z][\w$]*\s*[,)]/;
const CREATED = /\bdocument\.createElement\(\s*['"]([a-z][a-z0-9]*-[a-z0-9-]*)['"]/g;
const imported = (t) => /\bimport\s+[^'"()]+?\s+from\s+['"]/.test(t);
// h( and jsx( are only a render function where the file brings one in.
const renders = (t) => RENDER.test(t) && imported(t) && /from\s+['"](?:react|vue|preact)(?:\/[\w-]+)?['"]/.test(t);

// A script the count has no markup from: JSX kept in a .js file, components drawn by calls, a tag made by the script.
export function strangeScript(file, text) {
  const t = String(text ?? '');
  if (/\.[mc]?js$/i.test(file) && imported(t) && /(?:\breturn|=>|[(=?:&|])\s*<(?:[A-Z][\w$]*(?:\.[\w$]+)*)(?=[\s/>])/.test(t)) return { kind: 'jsx' };
  if (renders(t)) return { kind: 'render' };
  const tags = [...t.matchAll(CREATED)].map((m) => m[1]);
  return tags.length ? { kind: 'created', tags: [...new Set(tags)] } : null;
}

// A page in a template language: what it draws, by the tags it writes. tags: the custom ones, which count only where
// the system declares one of them; a component's own name (<Card>) is enough by itself.
export const PAGE_LANGUAGES = /\.(?:pug|haml|slim|astro|twig|hbs|handlebars|ejs|erb|njk|liquid|cshtml|marko|php)$/i;
export function strangePage(file, text) {
  const t = String(text ?? '');
  if (/\.(?:astro|marko)$/i.test(file) && /<[A-Z][\w$]*(?=[\s/>])/.test(t)) return { kind: 'language' };
  const indented = /\.(?:pug|haml|slim)$/i.test(file);
  const tags = [...t.matchAll(indented ? /^\s*%?([a-z][a-z0-9]*-[a-z0-9-]*)/gm : /<([a-z][a-z0-9]*-[a-z0-9-]*)(?=[\s/>])/g)].map((m) => m[1]);
  return tags.length ? { kind: 'language', tags: [...new Set(tags)] } : null;
}

// A file the count did take in, with nothing found in it: is it written in a way the reader does not know?
function strangeSource(file, text) {
  const t = String(text ?? '');
  if (/\.vue$/i.test(file)) {
    const open = /<template\b([^>]*)>/i.exec(t)?.[1];
    const lang = open && /\blang\s*=\s*['"]([\w-]+)['"]/.exec(open)?.[1];
    if (lang && !/^html$/i.test(lang)) return { kind: 'language' };
    if (open && /\bsrc\s*=\s*['"]/.test(open)) return { kind: 'outside' };
    const script = open == null ? splitSource(file, t).script : '';
    return renders(script) || (imported(script) && /(?:\breturn|=>|[(=?:&|])\s*<[A-Z][\w$]*(?=[\s/>])/.test(script)) ? { kind: 'render' } : null;
  }
  if (/@Component\s*\(/.test(t) && /\.[mc]?[jt]s$/i.test(file)) {
    const url = /\btemplateUrl\s*:\s*['"`]([^'"`]+)['"`]/.exec(t)?.[1];
    if (url && !/\.html?$/i.test(url)) return { kind: 'language' };
    return !url && /\btemplate\s*:\s*[A-Za-z_$(]/.test(t) ? { kind: 'variable' } : null;
  }
  return /\.(?:jsx|tsx|[mc]?[jt]s)$/i.test(file) ? strangeScript(file, t) : null;
}

// One file of the count: read (null), not counted (false), or not read, with why.
function whyUnread(f) {
  const links = f.links;
  if (links === null) return { cause: 'syntax', kind: 'stopped' };
  if (links.uses.length) return null;
  if (links.reading.quoted) return { cause: 'syntax', kind: 'quoted' };
  if (links.reading.followed) return null;
  // One not read for its imports names the cause most of them share; two alike, the first the file writes.
  const lost = links.reading.lost.map((x) => x ?? { cause: 'syntax', kind: 'export' });
  if (lost.length) {
    const n = (c) => lost.filter((x) => x.cause === c).length;
    const cause = lost.reduce((a, x) => (n(x.cause) > n(a) ? x.cause : a), lost[0].cause);
    const same = lost.filter((x) => x.cause === cause);
    return { ...same[0], names: [...new Set(same.map((x) => x.name).filter(Boolean))] };
  }
  const strange = links.reading.draws && !/\.vue$/i.test(f.file) ? null : strangeSource(f.file, f.text);
  if (strange) return { cause: 'syntax', ...strange };
  return links.reading.elsewhere ? false : null;
}

const code = (x) => `\`${x}\``;
const list = (names, k = 4) => names.slice(0, k).map(code).join(', ') + (names.length > k ? ` and ${names.length - k} more` : '');
// Several paths under one scope are one alias: @ui/button and @ui/card are @ui/*.
function aliasNames(names) {
  const scopes = new Map();
  for (const n of names) { const s = /^(@[^/]+)\/./.exec(n)?.[1] ?? n; scopes.set(s, [...(scopes.get(s) ?? []), n]); }
  return [...scopes].map(([s, all]) => (all.length > 1 ? `${s}/*` : all[0]));
}
const inFolder = (folder, file) => (folder && folder !== '.' ? `${folder}/${file}` : file);
// What to change for the files of one group. at: what its files share, names: what they could not follow.
function fixOf(at, names) {
  if (at.cause === 'alias' && at.extends) return at.extends.pkg ? `Install ${code(at.extends.name)}, which ${code(at.extends.by)} extends` : `Make ${code(at.extends.name)}, which ${code(at.extends.by)} extends, or name the right file there`;
  if (at.cause === 'alias') return `Add ${list(aliasNames(names))} to ${/\.json$/.test(at.config) ? '`paths`' : '`resolve.alias`'} in ${code(inFolder(at.folder, at.config))}, or list it in \`package.json\` if it is a package`;
  if (at.cause === 'package') return `Install the packages of ${code(inFolder(at.folder, 'package.json'))}: ${list(names)}`;
  if (at.cause === 'missing') return `Correct the import, or make the file it names: ${list(names)}`;
  if (at.cause === 'unopened') return `Let whoever runs the engine open ${list(names)}, or remove it if it is a link that leads nowhere`;
  if (at.cause === 'limit') return `Set ${code(`usage.${at.setting}`)} to ${at.need} in \`ds-config.json\``;
  return KINDS[at.kind] ?? KINDS.export;
}
// The files that share a fix are said together: one settings file, one install, one way of writing.
const groupOf = (at) => [at.cause, at.cause === 'alias' || at.cause === 'package' ? `${at.folder}|${at.config ?? ''}|${at.extends?.name ?? ''}` : at.kind ?? at.setting ?? ''].join('|');

const WHERE = 12;
function causesOf(items) {
  const groups = new Map();
  for (const x of items) {
    const k = groupOf(x.at), g = groups.get(k) ?? { at: { ...x.at }, names: new Set(), where: [] };
    for (const n of x.at.names ?? [x.at.name ?? (x.at.cause === 'unopened' ? x.file : null)]) if (n) g.names.add(n);
    if (x.at.need > (g.at.need ?? 0)) g.at.need = x.at.need;
    g.where.push(x.file);
    groups.set(k, g);
  }
  const by = new Map();
  for (const g of groups.values()) by.set(g.at.cause, [...(by.get(g.at.cause) ?? []), { fix: fixOf(g.at, [...g.names].sort()), files: g.where.length, where: g.where.sort().slice(0, WHERE) }]);
  return [...by].map(([cause, fixes]) => ({ cause, says: CAUSES[cause], files: fixes.reduce((n, x) => n + x.files, 0), fixes: fixes.sort((a, b) => b.files - a.files || a.fix.localeCompare(b.fix)) }))
    .sort((a, b) => b.files - a.files || ORDER.indexOf(a.cause) - ORDER.indexOf(b.cause));
}
const countOf = (items) => { const no = items.filter((x) => x.at); return { read: items.length - no.length, unread: no.length, causes: causesOf(no) }; };

export function readingOf(files) {
  const items = [];
  const add = (f, at) => items.push({ file: f.file, product: f.productName ?? null, ...(at ? { at } : {}) });
  for (const f of files ?? []) {
    if (f.prototype) continue;
    const at = whyUnread(f);
    if (at !== false) add(f, at);
  }
  for (const m of files?.missed ?? []) {
    // A tag a script or a template language writes is a use only where the system declares it.
    if (m.prototype || (m.at.tags && !m.at.tags.some((t) => files.drawsTag?.(t)))) continue;
    add(m, m.at);
  }
  if (!items.length) return null;
  const by = new Map();
  for (const x of items) by.set(x.product, [...(by.get(x.product) ?? []), x]);
  const products = [...by].map(([name, all]) => ({ name: name ?? 'this project', ...(name ? {} : { own: true }), ...countOf(all) }))
    .sort((a, b) => !!a.own - !!b.own || b.unread - a.unread || a.name.localeCompare(b.name));
  const { read, unread } = countOf(items);
  return { read, unread, products, items };
}

export function readingIn(reading, folder) {
  const at = String(folder ?? '').replace(/\/+$/, '');
  const items = (reading?.items ?? []).filter((x) => x.file.startsWith(at + '/'));
  return items.length ? countOf(items) : null;
}

const files = (n) => `${n} file${n === 1 ? '' : 's'}`;
export const productReading = (p) => (p.unread ? `${p.read} of ${files(p.read + p.unread)} read` : `${p.read === 1 ? 'its 1 file' : `all ${files(p.read)}`} read`);

export function readingLines(reading, { strict = false } = {}) {
  if (!reading) return [];
  const all = reading.read + reading.unread;
  if (!reading.unread) return [`✅ Files read for the usage counts: all ${all}`];
  const out = [`${strict ? '❌' : '⚠️ '} Files read for the usage counts: ${reading.read} of ${all}. ${reading.unread} not read, so a count may miss what ${reading.unread === 1 ? 'it uses' : 'they use'}${strict ? '' : ' (`unreadFilesStrict: true` in ds-config.json makes this fail the run)'}`];
  for (const p of reading.products) {
    out.push(`   ${p.name}: ${productReading(p)}`);
    for (const c of p.causes) {
      out.push(`     · ${c.says} (${files(c.files)})`);
      for (const x of c.fixes) out.push(`         ${x.fix}`, `         in ${x.where.slice(0, 3).join(', ')}${x.files > 3 ? ` and ${x.files - 3} more` : ''}`);
    }
  }
  return out;
}

// The same for the run's summary: one line, then a line a product and cause, the fix beside it.
export function readingSummary(reading, { most = 12 } = {}) {
  if (!reading) return [];
  const all = reading.read + reading.unread;
  if (!reading.unread) return [`**Files read for the usage counts**: all ${all}.`];
  const rows = reading.products.filter((p) => p.unread).flatMap((p) => [`- ${p.name}: ${productReading(p)}`, ...p.causes.flatMap((c) => c.fixes.map((x) => `  - ${c.says} (${files(x.files)}). ${x.fix}`))]);
  return [`**Files read for the usage counts**: ${reading.read} of ${all}. A count may miss what the other ${reading.unread === 1 ? 'one uses' : `${reading.unread} use`}.`, ...rows.slice(0, most), ...(rows.length > most ? [`- and ${rows.length - most} more, in the full report`] : [])];
}

// The same as data people and pages read: without each file's own entry, which only the run needs.
export const readingData = (reading) => (reading ? { read: reading.read, unread: reading.unread, products: reading.products } : null);

export async function projectReading(ROOT, cfg = {}) {
  const { productFiles } = await import('./usage-map.mjs');
  const { codeComponents } = await import('./component-source.mjs');
  const root = resolve(ROOT);
  let own = [];
  try { own = codeComponents(root, cfg).map((k) => [k.name, slashed(relative(root, resolve(root, k.file)))]); } catch { /* no component file of its own */ }
  return readingOf(productFiles(root, cfg, { systemFiles: own.map(([, f]) => f), definedIn: Object.fromEntries(own) }));
}
