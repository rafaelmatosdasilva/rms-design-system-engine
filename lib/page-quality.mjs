// page-quality.mjs - what a prototype gets wrong as a page, beyond using the system right: the habits agents fall into
// (a card inside a card, more than one main action, a destructive action louder than the main one, a heading level
// skipped, a label written only as a placeholder, several alerts on one page, sections all at one weight), and the
// states a page owes and leaves out (nothing for an empty list, a form with no error, data that loads with nothing
// shown meanwhile), and the team's own rules on how two components sit together (side-by-side.mjs). Read from the page's structure, the same for every framework: a page in the project's code (Vue,
// React, Svelte, HTML: the page check's parsed tree) or one of the engine's compositions. Each finding has its line or
// part, and the page a score out of 10 for its hierarchy and clarity, beside the system's own checks.
//
// A node: { name (the system component, or null), tag (the element, or null), attrs: { name: value | true }, text,
// line, path, children: [node] }.

import { destructiveFindings } from './destructive.mjs';
import { noteFired } from './check-fires.mjs';
import { pageNodes, plainNodes, placementFindings } from './side-by-side.mjs';

const has = (re, s) => re.test(String(s ?? ''));
const vals = (n) => Object.entries(n.attrs ?? {}).filter(([, v]) => typeof v === 'string').map(([, v]) => v);
const attr = (n, re) => Object.entries(n.attrs ?? {}).find(([k]) => re.test(k));
const label = (n) => `${n.name ?? `<${n.tag}>`}${n.text && !/[{}`$]/.test(n.text) ? ` "${n.text.slice(0, 40)}"` : ''}`;   // words the script puts together are not said as its code
const where = (n) => (n.line != null ? { line: n.line } : n.path != null ? { path: n.path } : {});

const OVERLAY = /dialog|modal|drawer|sheet|popover|overlay|side ?panel|sidepanel|tooltip|menu/i;
const SURFACE = /card|tile/i;
const BUTTON = /button|btn|\bcta\b|action(?!bar)/i;
const PRIMARY = /\b(primary|cta|main|filled|solid|contained)\b/i;
const EMPHASIS_ATTR = /^(variant|type|kind|appearance|priority|emphasis|level|color|intent|hierarchy|mode|theme)$/i;
// What in a page's own code can change what it shows: a hook, a ref, a signal, a class's own field, a data() of its own.
const HOLDS_STATE = /\buse[A-Z]\w*\s*\(|\b(?:ref|shallowRef|reactive|signal|createSignal|writable|data)\s*\(|\$state\b|@(?:state|property|Input)\b|\bthis\.|\bclass\s/;
const TAKES_FILES = /(?:upload(?:er)?|drop-?(?:zone|area|container)|file-?(?:input|field|picker))(?:-?button)?$/i;
const DESTRUCTIVE = /\b(danger|destructive|critical|negative|delete|remove|discard|erase|destroy|cancel subscription)\b/i;
const INPUT = /^(input|textarea|select)$/i;
const INPUT_NAME = /input|field|textarea|select|search|combo|picker/i;
const LABELLED = /^(label|aria-?label|aria-?labelledby|labelContent|labelText|title|legend)$/i;
const ALERT = /alert|banner|toast|snackbar|notification|callout|notice/i;
const SECTION = /^(section|article|fieldset)$/i;
const SECTION_NAME = /section|card|panel|group|block/i;

function flat(root) {
  const out = [];
  const go = (n, parents) => { for (const c of [...(n.given ?? []), ...(n.children ?? [])]) { out.push({ n: c, parents }); go(c, [...parents, c]); } };
  go(root, []);
  return out;
}
const headingLevel = (n) => {
  const t = /^h([1-6])$/i.exec(n.tag ?? ''); if (t) return +t[1];
  const a = attr(n, /^(as|tag|level|(?:heading-?)?tag-?name|heading-?tag|heading-?level|aria-level|variant)$/i);
  const m = a && /^h?([1-6])$/i.exec(String(a[1]));
  return m && (n.tag === null || n.name || /^\d$/.test(String(a[1])) || /^h\d$/i.test(String(a[1]))) && (/^h\d$/i.test(String(a[1])) || /level/i.test(a[0])) ? +m[1] : null;
};
const isPrimary = (n) => has(PRIMARY, n.name) || Object.entries(n.attrs ?? {}).some(([k, v]) => EMPHASIS_ATTR.test(k) && typeof v === 'string' && PRIMARY.test(v)) || (n.attrs?.primary === true);
const isButton = (n) => (n.tag && /^button$/i.test(n.tag)) || has(BUTTON, n.name) || n.attrs?.role === 'button';
// The words of an action that destroys, and an action styled as one (its variant, its name).
const DESTRUCTIVE_WORD = /\b(delete|remove|discard|erase|destroy|revoke|purge|wipe|terminate|deactivate)\b/i;
const STYLED_DESTRUCTIVE = (n) => vals(n).some((v) => /\b(danger|destructive|critical|negative|error)\b/i.test(v)) || has(/danger|destructive/i, n.name) || n.attrs?.danger === true || n.attrs?.destructive === true;
const isDestructive = (n) => vals(n).some((v) => DESTRUCTIVE.test(v)) || has(DESTRUCTIVE, n.text) || has(/danger|destructive/i, n.name);

// placements: the guards that say how two components sit together, and entryOf(component), its catalog entry.
// → [{ kind, message, line | path }]
export function habitFindings(root, { templates = [], destructive = [], markup = '', script = '', placements = [], entryOf = undefined } = {}) {
  const all = flat(root);
  const out = [];
  const add = (kind, n, message) => out.push({ kind, message, ...(n ? where(n) : {}) });
  const shell = new Set(templates);
  const inOverlay = (parents) => parents.some((p) => has(OVERLAY, p.name));

  // What the page starts with hidden, or keeps in a <template id> its script copies, waits for its moment: it is not in view now.
  const waits = (n) => (/^template$/i.test(n.tag ?? '') && !!n.attrs?.id) || ['hidden', 'dismissed', 'closed'].some((k) => k in (n.attrs ?? {}) && String(n.attrs[k]) !== 'false') || String(n.attrs?.open) === 'false';

  // A card inside a card: a surface inside another one draws a box in a box.
  for (const { n, parents } of all) if (n.name && !shell.has(n.name) && SURFACE.test(n.name) && parents.some((p) => p.name && !shell.has(p.name) && SURFACE.test(p.name) && !/(?:Group|List|Grid)$/i.test(p.name))) add('nested', n, `${label(n)} is a card inside a card (${parents.filter((p) => p.name && SURFACE.test(p.name)).map((p) => p.name).join(' › ')}): one surface, its parts laid out inside it`);

  // One main action in view (an action inside a dialog or a panel is that layer's own).
  const actions = all.filter(({ n, parents }) => isButton(n) && !inOverlay(parents) && !waits(n) && !parents.some(waits));
  // Two tabs are never read together: the main action of one is not beside the other's. The tab with the most is counted.
  const tabOf = ({ parents }) => parents.filter((p) => /tab[-_]?(panel|pane|content|item)$/i.test(p.name ?? '') || /(^|[-_])tab$|Tab$/.test(p.name ?? '')).at(-1) ?? null;
  const main = actions.filter(({ n }) => isPrimary(n)), open = main.filter((a) => !tabOf(a));
  const inTab = [...new Set(main.map(tabOf).filter(Boolean))].map((t) => main.filter((a) => tabOf(a) === t)).sort((a, b) => b.length - a.length)[0] ?? [];
  const primaries = main.filter((a) => open.includes(a) || inTab.includes(a));
  if (primaries.length > 1) add('primary', primaries[1].n, `${primaries.length} main actions in view (${primaries.map(({ n }) => label(n)).join(', ')}): keep one primary, the rest secondary`);

  // An action written off for good (disabled, with nothing that turns it on): the page says it will work and it never can.
  if (script) for (const { n } of actions) { const v = n.attrs?.disabled ?? n.attrs?.isDisabled; if (v === true || /^\{?\s*true\s*\}?$/.test(String(v ?? '')) || (v && !/^\{?\s*false\s*\}?$/.test(String(v)) && !HOLDS_STATE.test(script))) add('off', n, `${label(n)} is off for good: nothing on the page turns it on. Keep what is still missing in the page's state and turn it on when that is in, so whoever looks can try it, and show the page with everything in as one of its states`); }

  // A place to give a file that nothing listens to: the page says "upload" and what is chosen goes nowhere.
  if (script) for (const { n } of all) if (n.name && TAKES_FILES.test(n.name) && !Object.keys(n.attrs ?? {}).some((k) => /^(?:on[A-Z:]|@|\(|v-on|v-model|\.\.\.|\{\.\.\.)/.test(k))) add('deaf', n, `${label(n)} takes a file and nothing on the page hears it: give it its change event, show the file where it belongs, and refuse one over the limit the page states. A page of code keeps what was given in its own state, as any component does (in React: const [files, setFiles] = useState([]), and setFiles in the change event)`);

  // A destructive action louder than the main one: the one people must not press by mistake is not the most prominent.
  for (const { n } of actions) if (isDestructive(n) && isPrimary(n)) add('destructive', n, `${label(n)} is destructive and styled as the main action: make the safe action the primary one, and this one secondary or behind a confirmation`);

  // A dialog's own rules, which a reviewer checks on any page: no dialog opened over another, one main action in its
  // footer, and its destructive main action styled as destructive (a confirmation whose Delete looks like any Save).
  const DIALOG = /dialog|modal|confirm/i;
  const isDialog = (n) => has(DIALOG, n.name) || /^dialog$/i.test(n.tag ?? '') || n.attrs?.role === 'dialog' || n.attrs?.role === 'alertdialog';
  for (const { n, parents } of all) if (isDialog(n) && parents.some(isDialog)) add('stacked', n, `${label(n)} opens over another dialog (${parents.filter(isDialog).map(label).join(' › ')}): close the first, or put the second step inside it`);
  for (const { n } of all.filter(({ n }) => isDialog(n))) {
    const own = flat(n).filter(({ n: c, parents: ps }) => isButton(c) && !ps.some(isDialog));
    const mains = own.filter(({ n: c }) => isPrimary(c) || (isDestructive(c) && STYLED_DESTRUCTIVE(c)));
    if (mains.length > 1) add('dialog-primary', mains[1].n, `${label(n)} has ${mains.length} main actions (${mains.map(({ n: c }) => label(c)).join(', ')}): one in its footer, the rest secondary`);
    for (const { n: c } of own) if (isPrimary(c) && has(DESTRUCTIVE_WORD, c.text) && !STYLED_DESTRUCTIVE(c)) add('dialog-destructive', c, `${label(c)} is ${label(n)}'s destructive main action and is styled like any other: style it as destructive`);
  }

  // Headings: one main heading, and no level skipped on the way down.
  const heads = all.map(({ n }) => ({ n, level: headingLevel(n) })).filter((h) => h.level);
  if (heads.filter((h) => h.level === 1).length > 1) add('heading', heads.filter((h) => h.level === 1)[1].n, 'more than one main heading (h1): a page has one');
  for (let i = 1; i < heads.length; i++) if (heads[i].level > heads[i - 1].level + 1) add('heading', heads[i].n, `heading level ${heads[i].level} follows level ${heads[i - 1].level}: a level is skipped (screen readers read the outline by them)`);
  if (heads.length && heads[0].level > 2) add('heading', heads[0].n, `the page's first heading is level ${heads[0].level}: start at 1 (or 2 under the product's own)`);

  // A label written only as a placeholder: it disappears as soon as someone types, and some screen readers skip it.
  for (const { n, parents } of all) {
    const field = (n.tag && INPUT.test(n.tag)) || (n.name && INPUT_NAME.test(n.name));
    if (!field || !attr(n, /^placeholder$/i)) continue;
    if (has(/^(hidden|checkbox|radio|submit|button|reset)$/i, n.attrs?.type)) continue;
    if (attr(n, LABELLED) || parents.some((p) => /^label$/i.test(p.tag ?? '')) || (n.attrs?.id && all.some(({ n: o }) => /^label$/i.test(o.tag ?? '') && String(o.attrs?.for ?? o.attrs?.htmlFor ?? '') === String(n.attrs.id)))) continue;
    add('placeholder', n, `${label(n)} is labelled only by its placeholder: give it a label (or aria-label) that stays when someone types`);
  }

  // Several signals at alert level on one page: a page asks for attention only where it matters.
  const alerts = all.filter(({ n, parents }) => n.name && ALERT.test(n.name) && !/(page|hero|site|image)[-_]?banner/i.test(n.name) && !inOverlay(parents) && ![n, ...parents.map((p) => p.n ?? p)].some((x) => x.sometimes || waits(x)));
  if (alerts.length > 1) add('alerts', alerts[1].n, `${alerts.length} alerts on one page (${alerts.map(({ n }) => n.name).join(', ')}): keep the one that matters now; the rest inline, or gone once resolved`);

  // Every section at one weight: three or more sections and no heading to lead them.
  const sections = all.filter(({ n }) => (n.tag && SECTION.test(n.tag)) || (n.name && !shell.has(n.name) && SECTION_NAME.test(n.name)));
  // A heading component that takes its level from where it sits (<Heading> in a <Section>) leads them too.
  // So does a page header given its title, alone or in the object a template takes for its header (:header-params).
  const titled = ({ n }) => n.name && ((/header|heading|hero|title|^page$/i.test(n.name) && attr(n, /^(title|heading|label|text)$/i)) || attr(n, /^(page)?-?(header|heading)(-?(params|props|data|title|text))?$/i));
  if (sections.length >= 3 && !heads.length && !all.some(titled) && !all.some(({ n }) => n.name && /^(?:page|main)?\W*(?:heading|title|header)$/i.test(n.name))) add('flat', sections[0].n, `${sections.length} sections and no heading: every part has the same weight. Give the page a main heading, and the section that matters most first`);
  // What the team approved on how two components sit together: the order is the one the page is read in.
  if (placements.length) for (const f of placementFindings(root.read ?? plainNodes(root), placements, { entryOf })) out.push({ kind: 'placement', message: f.message, ...(f.line != null ? { line: f.line } : f.path != null ? { path: f.path } : {}) });
  // What each destructive action owes, by the kind the team's intent layer gives it (destructive.mjs).
  if (destructive.length) out.push(...destructiveFindings(root, destructive, { markup, script }));
  return noteFired('page-quality.mjs', out, { except: OWED });
}

const WEIGHT = { primary: 2, destructive: 2, 'destructive-kind': 2, stacked: 2, 'dialog-primary': 1, 'dialog-destructive': 1, nested: 1, heading: 1, placeholder: 1, alerts: 1, flat: 1, off: 1, placement: 1 };
// → { score, findings }
// said(message): one another check of the same run has already said, so it is neither repeated nor counted twice.
export function habitReview(root, { said = () => false, ...opts } = {}) {
  const findings = habitFindings(root, opts).filter((f) => !said(f.message));
  const seen = new Set();
  const once = findings.filter((f) => { const k = `${f.kind}|${f.message}`; return !seen.has(k) && seen.add(k); });
  const lost = Object.entries(Object.groupBy ? Object.groupBy(once, (f) => f.kind) : once.reduce((m, f) => ((m[f.kind] ??= []).push(f), m), {})).reduce((s, [k, list]) => s + (WEIGHT[k] ?? 1) * Math.min(list.length, 2), 0);
  return { score: Math.max(0, 10 - lost), findings: once };
}

// ── The states a page owes ──────────────────────────────────────────────────────────────────────────────────────
// A list owes what shows when it is empty, a form its errors, data that loads what shows meanwhile. Read from the page's
// structure and its own code: a branch on the list's length, an empty-state component or prop, an error prop or
// message, a loading flag or skeleton. The system's own components for each are named, so the fix uses them.
const LIST_NAME = /table|list|grid|feed|tree|gallery|results/i;
// What a page is moved around by, or its own frame, always holds the same few things: a list of links is its navigation,
// and a grid with its cells written in the page is its layout. Neither can come back with nothing in it. A table or a
// feed can, whoever wrote its rows.
const FIXED_LIST = (n) => /link|nav|menu|header|footer|breadcrumb|toolbar/i.test(n.name) || (/grid/i.test(n.name) && !/data|table/i.test(n.name) && (n.children ?? []).length > 0);
// A choice that is ticked or not cannot be filled in wrong, unless it must be made.
const PICK = /check-?box|radio|toggle|switch/i;
const pickOnly = (n) => (PICK.test(n.name ?? '') || PICK.test(String(n.attrs?.type ?? ''))) && !attr(n, /^required$/i);
// A plain page has no binding: its script puts the error on the field.
const SCRIPT_ERROR = /\.\w*(?:error|invalid)\w*\s*=(?!=)|setCustomValidity\s*\(|setAttribute\(\s*['"`][\w-]*(?:error|invalid)/i;
// A colour called error is a look, not an error shown.
const TINT = /\b(?:accent|colou?r|[\w-]*-colou?r)\s*=\s*["'][^"']*["']/gi;
const EMPTY = /\.length\s*(?:===?|==|<=?|>)\s*0|!\s*[\w$.?]+\.length\b|\.length\s*\?|\blength\s*&&|\bempty\b|no ?(data|results|items|records)|nothing (to show|found|here)|\{:else\}|v-else|#if/i;
const ERROR = /error|invalid|validation|errorMessage|helperText|feedback/i;
// Waiting for the page itself (a component to be ready, a frame, a timer) loads nothing.
const ASYNC = /\bfetch\(|\bawait\b(?!\s+(?:customElements|document\.fonts|nextTick|[\w$.()]*\.updateComplete|new Promise\([^;]{0,60}(?:setTimeout|requestAnimationFrame)))|axios|useQuery|useSWR|\$fetch|onMounted\(\s*async|\.then\(/;
const LOADING = /loading|isLoading|pending|skeleton|spinner|busy|progress/i;
// A page that genuinely needs none of a state says so, with why: data-no-empty="this list always has the three
// plans". A check a page cannot satisfy honestly is a check people turn off, so the way out is here - and it costs
// a reason, as every other way out in this engine does. A reason too thin to be one is said rather than taken.
export function statesExcused(markup = '') {
  const out = [], thin = [];
  for (const m of String(markup).matchAll(/\bdata-no-(empty|error|loading)\s*=\s*["']([^"']*)["']/gi)) {
    if (m[2].trim().length >= 8) out.push({ kind: m[1].toLowerCase(), why: m[2].trim() });
    else thin.push({ kind: m[1].toLowerCase(), thin: true, message: `data-no-${m[1].toLowerCase()} says this page needs no ${m[1].toLowerCase()} state: say why in it ("this list always has the three plans")` });
  }
  return { excused: out, thin };
}

// The states a page owes, found by owedStates; every other kind here is a habit, found by habitFindings.
const OWED = ['empty', 'error', 'loading'];

export function owedStates(root, { markup = '', script = '', components = [], templates = [] } = {}) {
  const all = flat(root).map((x) => x.n);
  const shell = new Set(templates);
  const { excused, thin } = statesExcused(markup);
  const said = new Set(excused.map((e) => e.kind));
  const out = [...thin];
  const system = (re) => components.filter((c) => re.test(c));
  const lists = all.filter((n) => (n.name && !shell.has(n.name) && LIST_NAME.test(n.name) && !FIXED_LIST(n)) || attr(n, /^(v-for|v-each)$/i));
  // A list made of data (`names.map((n) => ({ … }))`) draws nothing: only one that gives parts of the page does.
  const looped = /v-for=|\{#each\b|\.map\((?!\s*\(?[\w\s{},:]*\)?\s*=>\s*\(\s*\{)\s*\(?[\w{]/.test(markup);
  // The slots of what someone has to hand in ask for each thing themselves, so nothing handed in yet is not an empty list.
  const slots = !lists.length && all.some((n) => n.name && TAKES_FILES.test(n.name));
  if ((lists.length || looped) && !slots && !EMPTY.test(markup) && !lists.some((n) => attr(n, /empty|noData|noResults|emptyText|emptyState|placeholder/i))) {
    const use = system(/empty/i);
    out.push({ kind: 'empty', message: `the page shows a list and nothing for when it has no items: show its empty state${use.length ? ` with the system's ${use.slice(0, 2).join(' or ')}` : ' (the list\'s own empty prop, or a message that says what to do next)'}`, ...(lists[0] ? where(lists[0]) : {}) });
  }
  // What searches, filters or pages a list is never wrong: only what is filled in and sent owes an error.
  const looks = (n) => /search|filter|pagination|toolbar/i.test(n.name ?? '') || has(/^search$/i, n.attrs?.type) || has(/^(?:search|toolbar)$/i, n.attrs?.role);
  const sent = all.some((n) => /^form$/i.test(n.tag ?? n.name ?? '') || /form/i.test(n.name ?? ''));
  const chosen = (n) => !sent && /^select$|dropdown|select|picker/i.test(n.tag ?? n.name ?? '');
  const fields = all.filter((n) => !looks(n) && !chosen(n)).filter((n) => (n.tag && INPUT.test(n.tag) && !has(/^(hidden|submit|button|reset)$/i, n.attrs?.type)) || (n.name && INPUT_NAME.test(n.name))).filter((n) => !pickOnly(n));
  if (fields.length && !SCRIPT_ERROR.test(script) && !fields.some((n) => attr(n, ERROR)) && !all.some((n) => n.name && ERROR.test(n.name)) && !ERROR.test(markup.replace(TINT, ''))) {
    const use = system(/error|feedback|message|alert/i);
    out.push({ kind: 'error', message: `the page takes input and shows no error: show what is wrong at the field${use.length ? ` (the system's ${use.slice(0, 2).join(' or ')})` : ' (its error prop)'}, said in words`, ...where(fields[0]) });
  }
  if (ASYNC.test(script) && !LOADING.test(markup) && !LOADING.test(script.replace(/\bfetch\(|\bawait\b/g, ''))) {
    const use = system(/skeleton|spinner|loader|loading|progress/i);
    out.push({ kind: 'loading', message: `the page loads its data and shows nothing meanwhile: show it loading${use.length ? ` with the system's ${use.slice(0, 2).join(' or ')}` : ''}` });
  }
  return noteFired('page-quality.mjs', out.filter((o) => o.thin || !said.has(o.kind)), { kinds: OWED });
}

// ── Adapters ─────────────────────────────────────────────────────────────────────────────────────────────────
// The page check's parsed tree (page-check.mjs parseMarkup, each node marked with the system component it is), and the
// markup it came from (for the text between a tag and its end).
export function fromPageTree(tree, markup = '', { script = '', syntax = 'vue' } = {}) {
  const textOf = (n) => {
    if (n.end == null) return null;
    const close = markup.indexOf(`</${n.tag}`, n.end);
    const inner = close > n.end ? markup.slice(n.end, close) : '';
    const t = inner.replace(/<[^>]*>/g, ' ').replace(/\{\{[^}]*\}\}|\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim();
    return t && t.length <= 80 ? t : null;
  };
  const conv = (n) => ({
    name: n.system ?? null, tag: n.system ? null : n.tag, line: n.line,
    sometimes: n.sometimes || (n.attrs ?? []).some((a) => /^(?:v-(?:if|else-if|else|show)|\*ngIf)$/.test(a.raw)) || undefined,
    attrs: Object.fromEntries((n.attrs ?? []).filter((a) => a.name || a.raw).map((a) => [String(a.name ?? a.raw).replace(/^[:@]|^v-bind:/, ''), a.value === null || a.value === undefined ? true : String(a.value).replace(/^['"`]|['"`]$/g, '')])),
    text: (n.attrs ?? []).find((a) => /^(label|text|title|labelContent)$/i.test(a.name ?? ''))?.value ?? textOf(n),
    children: [...(n.given ?? []), ...(n.children ?? [])].map(conv),
  });
  // The same page in the order it is read, with its slots and conditions kept: what a placement is held against.
  let read = null;
  return Object.defineProperty({ children: (tree.children ?? []).map(conv) }, 'read', { enumerable: false, get: () => (read ??= pageNodes({ tree, markup, script, syntax })) });
}
// A composition ({ component, props, children }), the engine's own format.
export function fromComposition(tree) {
  let i = 0;
  const conv = (n, path) => ({
    name: n.component && !/^(Page|Stack|Row|Columns|Text|Missing)$/.test(n.component) ? n.component : null,
    tag: n.component === 'Text' ? (n.props?.as ?? 'p') : null, path,
    attrs: Object.fromEntries(Object.entries(n.props ?? {}).map(([k, v]) => [k, typeof v === 'boolean' ? v : String(v)])),
    text: [n.props?.Label, n.props?.label, n.props?.text, n.props?.Text, n.props?.title].find((v) => typeof v === 'string') ?? null,
    children: (n.children ?? []).map((c, k) => conv(c, `${path}.${k}`)),
  });
  void i;
  return { children: [conv(tree, '0')] };
}

export const habitLines = (r) => (r?.findings ?? []).map((f) => `⚠️  ${f.line != null ? `line ${f.line}: ` : ''}${f.message}`);
export const stateLines = (list) => (list ?? []).map((f) => `⚠️  ${f.line != null ? `line ${f.line}: ` : ''}${f.message}`);
