// control-center-machine.mjs - the control center written for machines too, beside the page written for people.
//
// Everything the page shows is already built from the contracts, the intent layer and the audit, and it all reaches
// the page as one object (cc-data, control-center-files.mjs). An agent handed the page's address gets none of it: a few
// megabytes of HTML whose content lives in a JavaScript file beside it. The engine writes a machine index of its own
// (contract-gen.mjs buildLlms), but local, beside the contracts, where only somebody who can run the engine reaches
// it - and when its catalog does not fit, it tells the reader to ask `--query`, which is the one thing an agent with
// only a URL cannot do. So the same build writes the page's own twin in text, next to it, from that same object:
// an index with a line per component, and one file per component holding what its page holds. Written by the build,
// never by hand, so it cannot drift from the page beside it - which is the whole argument for having it at all.
//
// Nothing here invents: a field the data does not hold is a line that is not written. Pure: no I/O (control-center-files.mjs
// writes what this returns, and removes what an earlier build wrote that this one does not).
//
//   MACHINE_INDEX              → 'llms.txt', the index's name beside the page
//   MACHINE_TOKENS             → 'tokens.md', every token beside the index, by kind
//   MACHINE_DIR                → 'c', the folder the components' files go in
//   isMachineFile(rel)         → whether a file beside the page is one of these
//   componentSlug(name)        → its file's name, the page's own anchor for it (c-<slug> there)
//   machineIndex(data)         → the index's text
//   tokensPage(data)           → every token's name as the code writes it, with its value; '' when the page holds none
//   componentPage(c, data)     → one component's text
//   machineFiles(data)         → Map(rel → text): the index and every component, what a build writes

import { faqLines } from './engine-faq.mjs';
import { optionWords } from './tag-use.mjs';
import { groupLines } from './part-words.mjs';

export const MACHINE_INDEX = 'llms.txt';
export const MACHINE_TOKENS = 'tokens.md';
export const MACHINE_DIR = 'c';
const MACHINE_FILE = /^c\/[\w+.-]+\.md$/;
export const isMachineFile = (rel) => String(rel) === MACHINE_INDEX || String(rel) === MACHINE_TOKENS || MACHINE_FILE.test(String(rel));

// The page names each component's own section c-<slug> (control-center-files.mjs BOOT_PARTS); its file is named the same,
// so a reader who has one address has the other.
// The component written as a product writes it, as the page's own code panel writes it at rest: its tag in its
// framework's syntax, each prop it requires given "…". api.syntax is the framework's name (vue, jsx, svelte, html,
// angular), never the code: written out as it was, a page said a bare `html` under its import.
export function callLine(api) {
  const tag = one(api?.tag);
  if (!tag) return '';
  if (api.group && !api.group.draws) return api.group.written;   // alone its name draws nothing
  const syn = api.framework === 'lit' ? 'lit' : String(api.syntax ?? '');
  const bind = (n) => (syn === 'angular' ? `[${n}]="…"` : syn === 'lit' ? `.${n}=\${…}` : syn === 'html' || syn === 'vue' ? `${n}="…"` : `${n}={…}`);
  const attrs = (Array.isArray(api.props) ? api.props : []).filter((p) => p && p.required && p.name).map((p) => bind(one(p.name)));
  const open = `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}`;
  // A custom element is never self-closed (HTML, Lit and Angular templates alike): it is closed by its own end tag.
  return /^(html|lit|angular)$/.test(syn) || /-/.test(tag) ? `${open}></${tag}>` : `${open} />`;
}

export const componentSlug = (name) => String(name ?? '').replace(/[^\w-]+/g, '-');
const fileOf = (name) => `${MACHINE_DIR}/${componentSlug(name)}.md`;

// One line of text out of whatever the data holds: never a newline, never twice the spaces, never a stray pipe inside
// a table cell.
const one = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();
const cell = (x) => one(x).replace(/\|/g, '\\|');
// A value only where it is one a reader can write: a default the page holds as a list or a record (a chart's bars) is
// shown by the page's own control, and as words it would read as an object.
const plain = (x) => (x === null || x === undefined || typeof x === 'object' ? '' : cell(x));
// A list's items as words: a record says itself by its own words (says, name, label), never as "[object Object]".
const word = (x) => (x && typeof x === 'object' ? one(x.says ?? x.name ?? x.label ?? x.text ?? '') : one(x));
const list = (x) => (Array.isArray(x) ? x.map(word).filter(Boolean) : []);
// The success criterion a line is about, named once: the data holds it as its number or with WCAG already before it.
const criterion = (x) => { const sc = one(x).replace(/^WCAG\s+/i, ''); return sc ? ` (WCAG ${sc})` : ''; };
// A heading and its lines, left out whole when there is nothing under it.
const part = (heading, lines) => (lines.filter(Boolean).length ? ['', `## ${heading}`, '', ...lines.filter(Boolean)] : []);

// Where the page came from, so a reader can tell a current twin from one built from older inputs (stamp.mjs writes it
// into the page's head and cc-data keeps it).
function fromLine(data) {
  const b = data.built ?? {};
  const bits = [b.code && `code ${one(b.code).slice(0, 10)}`, b.figma && `Figma ${one(b.figma)}`, b.engine && `engine ${one(b.engine).slice(0, 10)}`, (b.at || data.builtAt) && `built ${one(b.at || data.builtAt)}`];
  return bits.filter(Boolean).join(', ');
}

// A component that is only ever placed inside another (a part) is not a component to choose: the index lists it under
// its root, as the contracts' index does.
const rootOf = (c) => one(c?.partOf?.root ?? c?.partOf);
const partsOf = (data, name) => (data.components ?? []).filter((x) => x && x.partOf && rootOf(x) === name);

// The components built from this one: those whose own list of what they hold (uses) names it.
// Why the list of what it is built from may be short, in the reading's own words (built-from.mjs).
const unreadWords = (c) => `may be short: ${one(c.usesUnread)}`;
const builtFromIt = (data, name) => [...(data.components ?? []), ...(data.notInFigma ?? [])].filter((x) => x && x.name && x.name !== name && list(x.uses).includes(name)).map((x) => x.name);

// A component being retired (retiring, control-center-data.mjs deprecationOf: { from, instead }), and what to use in its
// place only where the system says so: a replacement nobody named is never guessed, and none is itself.
const insteadOf = (c) => { const to = one(c.retiring?.instead); return to && to !== c.name ? to : ''; };
const retiringWords = (c) => (c.retiring ? `being retired${insteadOf(c) ? `, use ${insteadOf(c)} instead` : ''}` : '');
function retiringLine(c, data) {
  if (!c.retiring) return '';
  const to = insteadOf(c), from = one(c.retiring.from);
  const link = (data.components ?? []).some((x) => x && x.name === to) ? `[${to}](./${componentSlug(to)}.md)` : to;
  return `**Being retired${from ? `, as ${from} says` : ''}.** ${to ? `Use ${link} instead.` : 'No replacement is recorded.'}`;
}

// The props an agent must write exactly: the code's own API where the page has it, else the controls the page offers.
// Each with the values it takes, where the page knows them: an agent that reads only the index otherwise guesses them.
function propsOf(c) {
  const controls = (c.controls ?? []).filter((x) => x && (x.prop || x.label));
  const of = (name, own) => optionWords(name, own?.length ? own.map(one) : optionsIn(controls.find((x) => x.prop === name)));
  const api = (c.api?.props ?? []).map((p) => (p && typeof p === 'object' ? [one(p.name), p.values] : [one(p)])).filter(([n]) => n);
  if (api.length) return api.map(([n, values]) => of(n, values));
  return controls.map((x) => optionWords(one(x.prop || x.label), optionsIn(x)));
}

// The tokens as the code writes them, by kind: an agent that is told to write no value by hand has to be told the names.
const tokensOf = (data) => (data.allVars ?? []).filter((v) => v && typeof v === 'object' && one(v.var));
const byKind = (vars) => { const m = new Map(); for (const v of vars) { const k = one(v.type) || 'other'; m.set(k, [...(m.get(k) ?? []), v]); } return m; };
export function tokensPage(data = {}, { from: source = "the control center's own data" } = {}) {
  const vars = tokensOf(data), from = fromLine(data);
  if (!vars.length) return '';
  const mode = list(vars.find((v) => (v.modes ?? []).length > 1)?.modes)[0];
  const out = [`# ${one(data.title) || 'Design system'} - tokens`, '',
    `> Written by rms-design-system-engine from ${source}, on every build${from ? ` (${from})` : ''}. Never edit this file: the next build writes it again.`, '',
    `Write \`var(<name>)\`, never the value. A token that points at another is the one made for a use: take it before the one it points at.${mode ? ` Values are ${mode}'s: the other themes give the same names their own.` : ''}`];
  for (const [kind, all] of byKind(vars)) {
    // Those made for a use first: they point at another token.
    const points = (v) => one(list(v.aliases)[0]);
    const rows = [...all.filter(points), ...all.filter((v) => !points(v))];
    out.push(...part(kind.charAt(0).toUpperCase() + kind.slice(1), ['| token | value | points at |', '|---|---|---|', ...rows.map((v) => `| ${cell(v.var)} | ${plain((v.values ?? [])[0])} | ${cell(points(v))} |`)]));
  }
  return [...out, ''].join('\n');
}

// The index: what the system holds, a line each, every line pointing at the file that holds the rest.
export function machineIndex(data = {}) {
  const comps = (data.components ?? []).filter((c) => c && c.name);
  const whole = comps.filter((c) => !c.partOf);
  const from = fromLine(data);
  const tokenFamilies = Object.keys(data.tokens ?? {}).filter((k) => !k.startsWith('$'));
  const lines = [`# ${one(data.title) || 'Design system'} - machine-readable index`, '',
    `> Written by rms-design-system-engine from the same data as the control center beside it (index.html), on every build.`
    + ` ${whole.length} components, ${(data.allVars ?? []).length} variables.${from ? ` From ${from}.` : ''}`, '',
    // A list of what exists leaves an agent free to build its own; one sentence saying the system is installed is what
    // moves it onto the system (the same sentence the contracts' index carries, for the same reason).
    '**Use these components.** This design system is part of this project: build nothing by hand that a component below'
    + ' already covers, and write every component, prop, value and token name exactly as it is written here.'
    + (tokensOf(data).length ? ` Write no colour, size, font or time of your own: its token is in \`./${MACHINE_TOKENS}\`.` : ''), '',
    `Each component has its own file with its props, its tokens, its accessibility and where its design and code differ: read \`./${MACHINE_DIR}/<name>.md\`. Nothing here is written by hand.`,
    '', '## Components', ''];
  for (const c of whole) {
    const props = propsOf(c), said = one(c.description || c.note), tag = one(c.api?.tag);
    const inside = partsOf(data, c.name);
    lines.push(`- [${c.name}](./${fileOf(c.name)})${c.retiring ? ` - **${retiringWords(c)}**` : ''}${said ? ` - ${said}` : ''}${tag && tag !== c.name ? ` · written \`<${tag}>\`` : ''}${props.length ? ` · props: ${props.join(', ')}` : ''}`);
    const avoid = list(writtenOf(c).whenNotToUse)[0];
    if (avoid) lines.push(`    - avoid: ${avoid}`);
    if (inside.length) lines.push(`    - parts (placed only inside it, never on their own): ${inside.map((p) => `${p.name}${p.retiring ? ` (${retiringWords(p)})` : ''}`).join(', ')}`);
    if (list(c.uses).length || c.usesUnread) lines.push(`    - composes: ${list(c.uses).join(', ') || 'not known'}${c.usesUnread ? ` (${unreadWords(c)})` : ''}`);
    const differ = c.parity?.counts?.differ ?? (c.differences ?? []).length;
    if (differ) lines.push(`    - the design and the code differ in ${differ} place${differ === 1 ? '' : 's'}: see its file`);
  }
  return [...lines,
    ...part('Tokens', [tokenFamilies.length ? `- families: ${tokenFamilies.join(', ')}` : '',
      tokensOf(data).length ? `- [Every token](./${MACHINE_TOKENS}), by kind: ${[...byKind(tokensOf(data))].map(([k, l]) => `${l.length} ${k}`).join(', ')}.` : '',
      (data.usedTokens ?? []).length ? `- ${(data.usedTokens ?? []).length} of ${(data.allVars ?? []).length} variables are used in the code.` : '',
      (data.icons ?? []).length ? `- ${(data.icons ?? []).length} icons.` : '']),
    ...part('Accessibility', [Object.keys(data.wcag21?.criteria ?? {}).length ? `- ${Object.keys(data.wcag21.criteria).length} WCAG 2.1 criteria are checked on every build.` : '']),
    ...part('Decided against', ruledOutLines(data.decisions, null)),
    // What teams ask about the engine that keeps this system, answered from its docs, so an agent asked the same
    // question says what the engine does rather than what a tool like it might do (engine-faq.mjs).
    ...part('Questions about the engine', faqLines()),
    ''].join('\n');
}

// The tokens a component holds: the page's own list where it has one (a property and the variable it reads), else the
// variables the sweep found on it, which is what most components have.
function tokenLines(c) {
  const own = (c.tokens ?? []).filter((t) => t && t.var);
  if (own.length) return own.map((t) => `- ${one(t.prop)}: ${one(t.var)}`);
  return (c.allTokens ?? []).filter((t) => t && t.var).map((t) => `- ${one(t.var)}${list(t.props).length ? ` (${list(t.props).join(', ')})` : ''}`);
}

// The values an option takes, as the page's own controls hold them ({ label }, realizedControls in control-center-data.mjs;
// an older page kept them as plain words). The label is what a person picks and what the code is written with.
function optionsIn(ctl) { return (ctl?.options ?? []).map((o) => one(o && typeof o === 'object' ? o.label : o)).filter(Boolean); }
const optionsOf = (ctl) => optionsIn(ctl).join(', ');

// An accessibility note the page shows (a11y-check.mjs keeps it as { text, uses, sc, kind }, and an older page as a
// plain string): its words, with the success criterion it is about where it names one.
function noteLines(notes) {
  return (notes ?? []).map((n) => (typeof n === 'string' ? one(n) : `${one(n?.text)}${criterion(n?.sc)}`)).filter(Boolean).map((l) => `- ${l}`);
}

// What the team looked at and turned down (decisions.mjs: { component, what, ruledOut: [string], why }). Only the
// decisions that rule an option out are worth an agent's reading: one that does not is history, and one that does
// stops the same option being proposed again. for: a component's name, or null for the system's own.
function ruledOutLines(decisions, forComponent) {
  return (decisions ?? [])
    .filter((d) => d && list(d.ruledOut).length && (forComponent ? d.component === forComponent : !d.component))
    .map((d) => `- ${list(d.ruledOut).join(', ')} - turned down${d.what ? `, ${one(d.what)}` : ''}${d.why ? `: ${one(d.why)}` : ''}${d.lapsed ? `. Its reason no longer holds: ${one(d.lapsed)}. It stands until the team decides again.` : ''}`);
}

// How much of a component was compared, written only when something was: four zeroes say nothing and a component with
// no comparison at all should not carry a heading about one.
function countsLine(counts) {
  if (!counts || !Object.values(counts).some((n) => Number(n) > 0)) return '';
  return `${counts.agree ?? 0} agree, ${counts.differ ?? 0} differ, ${counts.notBuilt ?? 0} not built, ${counts.notCompared ?? 0} not compared.`;
}

// One component, in the order a reader needs it: what it is, how to write it, what it takes, then what is known about it.
// What the team wrote about a component: its page of the intent layer first, then, for each part that page leaves out,
// the guidance the component's own page shows (Figma, the code's note, contract.authored.json). What an audit saw
// going wrong in the products is no guidance. The same reading as Ask's (js/42-ask.js guideOf).
export function writtenOf(c = {}) {
  const il = c.intentLayer ?? {}, g = c.guidance ?? {}, texts = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  const said = (k) => texts((g.sections ?? []).find((s) => s?.key === k && !s.draft && !/^the products/i.test(s.from ?? ''))?.text);
  const either = (k, other) => (texts(il[k]).length ? texts(il[k]) : other);
  return { purpose: il.purpose ?? '', ...Object.fromEntries(['whenToUse', 'whenNotToUse', 'mistakes', 'limitations'].map((k) => [k, either(k, said(k))])), rules: either('rules', texts(g.doDont?.text)) };
}

export function componentPage(c = {}, data = {}) {
  const from = fromLine(data);
  const il = writtenOf(c);
  const props = (c.api?.props ?? []).filter((p) => p && typeof p === 'object' && p.name);
  const controls = (c.controls ?? []).filter((x) => x && (x.prop || x.label));
  const propRows = props.length
    ? ['| prop | type | default | values |', '|---|---|---|---|',
      ...props.map((p) => { const ctl = controls.find((x) => x.prop === p.name) ?? {}; return `| ${cell(p.name)} | ${cell(p.type)} | ${plain(ctl.fromCode ? p.default : ctl.default ?? p.default)} | ${cell(optionsOf(ctl) || (p.values ?? []).join(', '))} |`; })]
    : (controls.length ? ['| option | type | default |', '|---|---|---|', ...controls.map((x) => `| ${cell(x.prop || x.label)} | ${cell(x.type)} | ${plain(x.default)} |`)] : []);
  const diffs = (c.differences ?? []).filter((d) => d && (d.plain || d.what));
  // What only one theme has is said with that theme's name, so it is never read as true in every one.
  const themeName = (k) => (data?.brands?.list ?? []).find((b) => b.key === k)?.name ?? k;
  const themeWords = (f) => (f.themes?.length ? ` Only in ${f.themes.map(themeName).join(', ')}.` : '');
  const finds = [...(c.a11yFindings ?? []), ...(c.a11yThemed ?? [])].filter((f) => f && (f.plain || f.what));
  const inside = partsOf(data, c.name).map((p) => p.name);
  const writtenAs = (p) => (p.attr === false ? ' (set in a script, not in HTML)' : p.attr && p.attr !== p.name.toLowerCase() ? ` (in HTML: ${one(p.attr)})` : '');
  const saysFor = (kind, n) => (c.api?.says?.[kind]?.[n] ? `: ${one(c.api.says[kind][n])}` : '');
  const call = callLine(c.api), code = !!(c.import?.line || call);
  return [`# ${c.name}`, '',
    retiringLine(c, data), '',
    one(c.description || c.note),
    c.partOf ? `\nPlaced only inside ${rootOf(c)}, never on its own.` : '',
    '', `> Written by rms-design-system-engine from the control center's own data, on every build${from ? ` (${from})` : ''}. Never edit this file: the next build writes it again. The page for people is \`../index.html#c-${componentSlug(c.name)}\`.`,
    ...part('Write it like this', [code ? '```' : '', c.import?.line ? one(c.import.line) : '', call, code ? '```' : '',
      c.api?.tag ? `Its tag is \`${one(c.api.tag)}\`.` : '', c.api?.file ? `Its code is \`${one(c.api.file)}\`.` : '']),
    ...part('What it takes', propRows),
    ...part('What each prop is for', props.filter((p) => p.description || writtenAs(p)).map((p) => `- ${one(p.name)}${writtenAs(p)}${p.description ? `: ${one(p.description)}` : ''}`)),
    ...part('Events', list(c.api?.events).map((e) => `- ${e}${saysFor('events', e)}`)),
    ...part('Slots', list(c.api?.slots ?? c.slots).map((s) => `- ${s}${saysFor('slots', s)}`)),
    ...part('CSS properties a page may set on it', (c.api?.cssProps ?? []).map((x) => `- ${one(x.name)}${x.default ? ` (${one(x.default)})` : ''}${x.description ? `: ${one(x.description)}` : ''}`)),
    ...part('What it is for', [il.purpose ? one(il.purpose) : '']),
    ...part('When to use it', list(il.whenToUse).map((x) => `- ${x}`)),
    ...part('When not to use it', list(il.whenNotToUse).map((x) => `- ${x}`)),
    ...part('Rules', list(il.rules).map((x) => `- ${x}`)),
    ...part('Mistakes made with it', list(il.mistakes).map((x) => `- ${x}`)),
    ...part('What it cannot do', list(il.limitations).map((x) => `- ${x}`)),
    ...part('How its parts are written', c.api?.group ? groupLines(c.api.group, { indent: '' }).map((l) => (/^ /.test(l) ? `- ${l.trim()}` : l)) : []),
    ...part('Its parts', inside.length ? [`Placed only inside it, never on their own: ${inside.join(', ')}.`] : []),
    ...part('What it is built from', [...list(c.uses).map((x) => `- ${x}`), ...(c.usesUnread ? ['', `This list ${unreadWords(c)}.`] : [])]),
    ...part('What is built from it', builtFromIt(data, c.name).map((x) => `- ${x}`)),
    ...part('The tokens it uses', tokenLines(c)),
    ...part('Accessibility', [c.a11y?.role ? `Its role is \`${one(c.a11y.role)}\`${c.a11y.roleFrom ? ` (${one(c.a11y.roleFrom)})` : ''}.` : '',
      // What it expects is a list of { says, wcag }: each is its own line, in its own words, never the object itself.
      ...(Array.isArray(c.a11y?.expects) && c.a11y.expects.some((e) => e && (e.says || typeof e === 'string')) ? ['It expects:'] : []),
      ...(Array.isArray(c.a11y?.expects) ? c.a11y.expects : []).map((e) => (typeof e === 'string' ? one(e) : e && e.says ? `${one(e.says)}${criterion(e.wcag)}` : '')).filter(Boolean).map((x) => `- ${x}`),
      ...noteLines(c.a11y?.notes),
      ...finds.map((f) => `- ${one(f.plain || f.what)}${criterion(f.wcag)}${themeWords(f)}${f.todo ? ` To fix: ${one(f.todo)}` : ''}`)]),
    ...part('Where the design and the code differ', [countsLine(c.parity?.counts),
      ...diffs.map((d) => `- ${one(d.plain || d.what)}${d.todo ? ` To fix: ${one(d.todo)}` : ''}`)]),
    ...part('Decided against', ruledOutLines(data.decisions, c.name)),
    ...part('Where it came from', [...(c.links ?? []).filter((l) => l && l.url).map((l) => `- [${one(l.label) || one(l.url)}](${one(l.url)})`),
      ...(c.changelog ?? []).slice(0, 5).filter((x) => x && x.subject).map((x) => `- ${one(x.date)} ${one(x.subject)}${x.by ? ` (${one(x.by)})` : ''}`)]),
    ''].filter((l) => l !== null).join('\n').replace(/\n{3,}/g, '\n\n');
}

// The whole twin: the index and one file per component, in the page's own order.
export function machineFiles(data = {}) {
  const files = new Map();
  if (!(data.components ?? []).some((c) => c && c.name)) return files;   // no components, nothing to say
  files.set(MACHINE_INDEX, machineIndex(data));
  const tokens = tokensPage(data);
  if (tokens) files.set(MACHINE_TOKENS, tokens);
  for (const c of data.components) if (c && c.name) files.set(fileOf(c.name), componentPage(c, data));
  return files;
}
