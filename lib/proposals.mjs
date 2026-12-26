// proposals.mjs - proposals drafted from how the system is used.
//
// Several products overriding the same property of a component, or designers detaching the same component in their
// screens, is the system asking for a change. Each is read today one product at a time, where it looks like that
// product's choice. This gathers the overrides the products' code makes (a rule of a product's own that styles a
// system component's class, an inline style on its tag) and the detaches their Figma screens record (the screen
// capture's detached frames), and when the same one repeats in two or more products, drafts a proposal with that
// evidence: what to change, where it was seen and what it would reach. A person accepts it, rejects it or asks for
// research (--proposal <id> --accept | --reject "<why>" | --research, --by "<who>"). A rejected one is kept with its
// reason, so it does not come back each quarter as new.
//
// Promotion has a way back. A component the system keeps that only one product uses, or that carries one product's
// words or data in its own code, costs every other team its weight and serves one. Each is listed with its evidence
// (who uses it, since when) and one question: promote it for a second product, send it back to the one that uses it,
// or keep it. Every proposal, either way, asks the same four questions (PROMOTION_QUESTIONS), so a component enters
// or leaves the system on the same terms.
//
//   withSystemValues(overrides, css, classes) → the overrides, each with was, the system's own value
//   systemReading(ROOT, cfg), changesIn(files, reading) → what the system is, and the changes some files make to it
//   codeOverrides(files, classes, tags)  → [{ component, property, value, product, file, line }], tags what
//     componentTags reads: the elements a Web Component or an Angular component is written as
//   figmaDetaches(screens, { productOf, names }) → [{ component, product, screen }]
//   proposals({ overrides, detaches, reach, decided, least }) → [{ id, kind, component, property?, what, seen, reach, decision, questions }]
//   wayBack({ reach, products, own, held, since, decided }) → the same, for the way back: a system component only one
//     product uses, and one whose own code carries a product's words, each offered back to that product
//   PROMOTION_QUESTIONS                  → the four every proposal asks, whichever way it goes
//   proposalLines(list), proposalsMarkdown(list)
//   readDecided(ROOT), recordDecision(ROOT, id, decision)

import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { slashed } from './shown-path.mjs';
import { scriptStyles } from './a11y-static.mjs';
import { angularSelectors, registeredTags } from './import-uses.mjs';

export const DECISIONS_FILE = 'design-system-engine-proposals.json';
// product and for-now are said of a need the proposal is part of (needs.mjs), and answer the proposal with it.
export const VERDICTS = ['accepted', 'rejected', 'research', 'product', 'for-now'];

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const STYLES = /\.(css|scss|less)$/i, MARKUP = /\.(vue|svelte|jsx|tsx|html?|[mc]?[jt]s)$/i, SCRIPT = /\.([mc]?[jt]s|jsx|tsx)$/i;

// The CSS of a file with each rule's line: a stylesheet whole, a component file's <style> blocks, and the styles a script
// writes (a Lit css`…` block, an Angular component's styles).
function sheetsOf(file, text) {
  if (STYLES.test(file)) return [{ css: text, from: 0 }];
  if (SCRIPT.test(file)) { const css = scriptStyles(text); return css.trim() ? [{ css, from: 0 }] : []; }
  if (!/\.(vue|svelte|html?)$/i.test(file)) return [];
  const out = [];
  for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) out.push({ css: m[1], from: text.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1 });
  return out;
}

// Each rule a product writes for one of the system's components: its selector names the component's class (alone, or
// with a modifier or a part of it), and each property it sets. classes: { component: '.class' }. files: { file, text,
// product, productName } (usage-map.mjs productFiles), only a product's own counted.
// tags: { component: [{ tag, attrs }] }, for a component written as an element of its own (acme-button) or as an
// attribute on one (button[acme-button]).
export function codeOverrides(files = [], classes = {}, tags = {}) {
  const names = [...new Set([...Object.keys(classes), ...Object.keys(tags)])];
  // The component a selector styles by its element: acme-button { … }, or [acme-button] { … }.
  const own = Object.entries(tags).flatMap(([c, l]) => l.map((t) => [c, t.attrs?.length ? `\\[${esc(t.attrs[0])}(?=[\\]=~|^$*])` : t.tag?.includes('-') ? `(?<![\\w.#:-])${esc(t.tag)}(?![\\w-])` : null])).filter(([, re]) => re).map(([c, re]) => [c, new RegExp(re)]);
  const cls = Object.entries(classes).map(([c, s]) => [c, String(s ?? '').match(/^\.([A-Za-z][\w-]*)/)?.[1]]).filter(([, k]) => k);
  const out = [];
  for (const f of files) {
    if (!f.productName) continue;
    const text = String(f.text ?? '');
    for (const { css, from } of sheetsOf(f.file, text)) {
      const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
      for (const m of clean.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)) {
        const selector = m[1].trim();
        // The component whose element the rule styles, before one it only stands in: .node ~ .divider changes the divider.
        const last = lastParts(selector).join(' '), names1 = (k) => new RegExp(`\\.${esc(k)}(?![\\w])|\\.${esc(k)}(?:--|__)`);
        const hit = cls.find(([, k]) => names1(k).test(last)) ?? cls.find(([, k]) => names1(k).test(selector));
        const by = hit ? hit[0] : own.find(([, re]) => re.test(selector))?.[0];
        if (!by) continue;
        const line = from + clean.slice(0, m.index + (m[1].length - m[1].trimStart().length)).split('\n').length;
        for (const d of m[2].matchAll(/([a-z-]+)\s*:\s*([^;]+)/gi)) {
          if (d[1].startsWith('--')) continue;
          out.push({ component: by, property: d[1].toLowerCase(), value: d[2].trim(), product: f.productName, file: f.file, line, selector });
        }
      }
    }
    // An inline style on the component's own tag, as each framework writes it: style="padding: 4px", React's
    // style={{ padding: 4 }}, Vue's :style="{ padding: '4px' }", Angular's [style.padding]="'4px'" and
    // [style.padding.px]="4", Lit's style=${styleMap({ padding: '4px' })}.
    if (MARKUP.test(f.file)) for (const c of names) for (const form of [{ tag: c.charAt(0).toUpperCase() + c.slice(1), attrs: [] }, ...(tags[c] ?? [])]) {
      const tag = form.tag ?? '[A-Za-z][\\w-]*';
      const start = `<${form.tag ? esc(tag) : tag}(?=[\\s/>])${(form.attrs ?? []).map((a) => `(?=[^>]*?\\s\\[?${esc(a)}(?![\\w-]))`).join('')}`;
      const push = (at, p, v) => out.push({ component: c, property: p.replace(/[A-Z]/g, (x) => `-${x.toLowerCase()}`).toLowerCase(), value: String(v).trim().replace(/^['"]|['"]$/g, ''), product: f.productName, file: f.file, line: text.slice(0, at).split('\n').length, selector: 'style' });
      for (const m of text.matchAll(new RegExp(`${start}[^>]*?\\s(?::style\\s*=\\s*"\\s*\\{([^"}]*)\\}\\s*"|style\\s*=\\s*["']?\\$\\{\\s*styleMap\\(\\s*\\{([^}]*)\\})`, 'g'))) for (const d of (m[1] ?? m[2]).matchAll(/['"]?([A-Za-z-]+)['"]?\s*:\s*('[^']*'|"[^"]*"|[^,]+)/g)) push(m.index, d[1], d[2]);
      for (const m of text.matchAll(new RegExp(`${start}[^>]*>?`, 'g'))) for (const d of m[0].matchAll(/\[style\.([A-Za-z-]+)(?:\.(px|rem|em|%))?\]\s*=\s*"([^"]*)"/g)) push(m.index, d[1], `${d[3].trim().replace(/^'|'$/g, '')}${d[2] ?? ''}`);
      for (const m of text.matchAll(new RegExp(`${start}[^>]*?\\sstyle\\s*=\\s*(?:"([^"]*)"|\\{\\{([^}]*)\\}\\})`, 'g'))) {
        const line = text.slice(0, m.index).split('\n').length;
        const decls = m[1] != null ? [...m[1].matchAll(/([a-z-]+)\s*:\s*([^;]+)/gi)].map((d) => [d[1], d[2]]) : [...m[2].matchAll(/([A-Za-z]+)\s*:\s*([^,]+)/g)].map((d) => [d[1].replace(/[A-Z]/g, (x) => `-${x.toLowerCase()}`), d[2]]);
        for (const [p, v] of decls) out.push({ component: c, property: p.toLowerCase(), value: String(v).trim().replace(/^['"]|['"]$/g, ''), product: f.productName, file: f.file, line, selector: 'style' });
      }
    }
  }
  return out;
}

// A selector split where the pattern stands outside any brackets: at its commas, or at its combinators.
function splitOutside(text, at) {
  const out = ['']; let depth = 0;
  for (const ch of String(text)) {
    if (/[([]/.test(ch)) depth++; else if (/[)\]]/.test(ch)) depth--;
    if (!depth && at.test(ch)) out.push(''); else out[out.length - 1] += ch;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
// The element each selector of a list styles: its last part, without what it stands in.
const lastParts = (selector) => splitOutside(selector, /,/).map((s) => splitOutside(s, /[\s>+~]/).at(-1)).filter(Boolean);
const elementOf = (part) => ({ classes: [...part.replace(/\([^)]*\)|\[[^\]]*\]/g, '').matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]), pseudo: /::([\w-]+)|:(before|after)\b/.exec(part)?.slice(1).find(Boolean) ?? '', state: /(?<!:):(?!before\b|after\b|:)[\w-]/.test(part) || /[#[]/.test(part) });

// The system's own rules a value can be read from: elements by their classes alone, outside any condition (@media,
// @container, @supports), with the classes of what it stands in (under). A rule for a state or an attribute says when,
// not what it is.
function plainRules(css) {
  const clean = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, ' '), out = [], open = [];
  let from = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === ';' && !open.some((o) => o.rule)) from = i + 1;
    else if (ch === '{') { const head = clean.slice(from, i).trim(); open.push({ head, at: i + 1, rule: !head.startsWith('@'), when: /^@(?!layer\b)/.test(head) }); from = i + 1; }
    else if (ch === '}') {
      const o = open.pop(); from = i + 1;
      if (!o?.rule || open.length && open.some((x) => x.when || x.rule)) continue;
      const set = [...clean.slice(o.at, i).matchAll(/(?:^|;)\s*([a-z-]+)\s*:\s*([^;{}]+)/gi)].map((d) => [d[1].toLowerCase(), d[2].trim()]).filter(([p]) => !p.startsWith('--'));
      for (const s of splitOutside(o.head, /,/)) {
        const parts = splitOutside(s, /[\s>+~]/).map(elementOf), el = parts.at(-1);
        if (el?.classes.length && parts.every((x) => !x.state && x.classes.length)) out.push({ ...el, under: parts.slice(0, -1).flatMap((x) => x.classes), set });
      }
    }
  }
  return out;
}

const SIDES = ['top', 'right', 'bottom', 'left'];
const LONG = { flex: /^flex-(grow|shrink|basis)$/, margin: /^margin-/, padding: /^padding-/, inset: /^(top|right|bottom|left)$/, overflow: /^overflow-[xy]$/, gap: /^(row|column)-gap$/ };
const plainValue = (v) => String(v).replace(/\s*!important\s*$/i, '').replace(/\s+/g, ' ').trim();
// What one element's rules set a property to: itself, the side of a shorthand (margin for margin-top), or, for a
// shorthand, the parts of it they set. null: they do not set it.
function valueIn(set, property) {
  const side = /^(margin|padding)-(top|right|bottom|left)$/.exec(property) ?? (SIDES.includes(property) ? [property, 'inset', property] : null);
  let value = null; const parts = new Map();
  for (const [p, v] of set) {
    if (p === property) { value = v; parts.clear(); }
    else if (side && p === side[1]) { const l = splitOutside(plainValue(v), /\s/); value = l[SIDES.indexOf(side[2])] ?? l[SIDES.indexOf(side[2]) - 2] ?? l[0]; }
    else if (property === 'background-color' && p === 'background') value = v;
    else if (LONG[property]?.test(p)) parts.set(p, v);
  }
  if (value == null && parts.size) return [...parts].map(([p, v]) => `${p}: ${plainValue(v)}`).join('; ');
  return value == null ? null : plainValue(value);
}

// What the system gives each property a product sets, beside it: was, its value in the system's own styles, or null where
// they do not set it; no was at all where the element is one the product put there. part names the element, when it is
// not the component itself. same: the product repeats the system's value, which changes nothing.
export function withSystemValues(overrides = [], css = '', classes = {}) {
  const rules = plainRules(css), read = new Map();
  // Every class the system's styles name, in any rule: a part it styles only in one state (.tab:hover .tab-title) is its own.
  const known = new Set([...String(css).replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/([^{};]*)\{/g)].flatMap((m) => [...m[1].matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((x) => x[1])));
  const elementSet = (selector, component) => {
    const key = `${component}\n${selector}`;
    if (read.has(key)) return read.get(key);
    const root = String(classes[component] ?? '').replace(/^\./, '');
    const ofRoot = (c) => !!root && c.toLowerCase().startsWith(root.toLowerCase());
    let found = null;
    for (const part of selector === 'style' ? (root ? [`.${root}`] : []) : lastParts(selector ?? '')) {
      const el = elementOf(part);
      // A class the system writes on the component itself (.tab.tab-active) says the element is the component.
      if (!el.classes.includes(root) && rules.some((r) => r.classes.includes(root) && r.classes.some((c) => c !== root && el.classes.includes(c)))) el.classes.push(root);
      const hits = rules.filter((r) => r.pseudo === el.pseudo && r.under.every((c) => c === root) && r.classes.every((c) => el.classes.includes(c)));
      // Named by a rule of the system's, or by one it wears or is told apart by (.item:not(.tab-active)); else it is an
      // element of the product's own, or no part of this component.
      const named = hits.flatMap((r) => r.classes).find(ofRoot) ?? el.classes.find((c) => ofRoot(c) && known.has(c));
      const told = named ? null : [...part.matchAll(/:not\(\.(-?[A-Za-z_][\w-]*)\)/g)].map((m) => m[1]).find((c) => ofRoot(c) && known.has(c) && rules.some((x) => x.classes.includes(root) && x.classes.includes(c)));
      if (told) el.classes.push(root), hits.push(...rules.filter((x) => x.pseudo === el.pseudo && !x.under.length && x.classes.every((c) => c === root)));
      if (!named && !told) continue;
      const name = el.classes.includes(root) ? '' : named;
      found = { set: [...hits].sort((a, b) => a.classes.length - b.classes.length).flatMap((r) => r.set), part: name + (el.pseudo ? `::${el.pseudo}` : '') };
      break;
    }
    read.set(key, found);
    return found;
  };
  return overrides.map((o) => {
    const el = elementSet(o.selector, o.component);
    if (!el) return o;
    const was = valueIn(el.set, o.property);
    return { ...o, was, ...(el.part ? { part: el.part } : {}), ...(was != null && was === plainValue(o.value) ? { same: true } : {}) };
  });
}

// The detached frames each product's screens hold, by the system component each was. screens: the screen layout
// snapshot's screens ({ id, name, tree }), productOf(screen) → its product, names: the system's components.
export function figmaDetaches(screens = [], { productOf = () => null, names = [] } = {}) {
  const byKey = new Map(names.map((n) => [norm(n), n]));
  const out = [];
  for (const s of screens) {
    const product = productOf(s);
    if (!product) continue;
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (n.detached) { const c = byKey.get(norm(n.detached)) ?? byKey.get(norm(String(n.detached).split(/[/,=]/)[0])); if (c) out.push({ component: c, product, screen: s.name }); }
      for (const k of n.children ?? []) walk(k);
    };
    walk(s.tree);
  }
  return out;
}

const uniq = (l) => [...new Set(l)];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The proposals: an override of the same component's same property in at least `least` products, and a detach of the
// same component in as many. reach: { component: [products that use it] }. decided: readDecided().
export const PROMOTION_QUESTIONS = [
  'Can what it knows of one product come out of it, and be passed in instead?',
  'Is it made of the system\'s tokens and components alone?',
  'Would a second product use it as it is, with nothing of its own added?',
  'Who keeps it once it is the system\'s, and answers for it?',
];

export function proposals({ overrides = [], detaches = [], reach = {}, decided = {}, least = 2 } = {}) {
  const out = [];
  const groups = new Map();
  for (const o of overrides) { const k = `override:${o.component}:${o.property}`; groups.set(k, [...(groups.get(k) ?? []), o]); }
  for (const [id, list] of groups) {
    const products = uniq(list.map((o) => o.product));
    if (products.length < least) continue;
    const { component, property } = list[0];
    const values = uniq(list.map((o) => o.value));
    out.push({
      id, kind: 'override', component, property, products,
      what: `${component}'s ${property}: ${products.length} products set it themselves (${values.slice(0, 4).join(' · ')}${values.length > 4 ? ' · …' : ''}). Give ${component} an option for it, or change its ${property} if they agree.`,
      seen: list.map((o) => ({ product: o.product, at: `${o.file}:${o.line}`, value: o.value })),
      reach: reach[component] ?? products, decision: decided[id] ?? null, questions: PROMOTION_QUESTIONS,
    });
  }
  const dg = new Map();
  for (const d of detaches) dg.set(d.component, [...(dg.get(d.component) ?? []), d]);
  for (const [component, list] of dg) {
    const products = uniq(list.map((d) => d.product));
    if (products.length < least) continue;
    const id = `detach:${component}`;
    out.push({
      id, kind: 'detach', component, products,
      what: `${component} is detached in the screens of ${products.length} products. Ask what each changed after detaching it: that is what ${component} lacks.`,
      seen: list.map((d) => ({ product: d.product, at: d.screen })),
      reach: reach[component] ?? products, decision: decided[id] ?? null, questions: PROMOTION_QUESTIONS,
    });
  }
  return out.sort((a, b) => (a.decision ? 1 : 0) - (b.decision ? 1 : 0) || b.products.length - a.products.length || a.id.localeCompare(b.id));
}

// The way back. reach: { component: [the products whose code uses it] } · products: every product the project has ·
// own: { component: { file, text } } its own code · held: { component: [the system's components that hold it] } ·
// since: (component, product) → the date that product began using it, or null.
// Only a project with two products or more has a second product to ask about. A component another of the system's
// holds serves the system through it, and is no product's.
const wordForms = (name) => {
  const w = String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return [...new Set([w.join(' '), w.join('-'), w.join('_'), w.join('')])].filter((f) => f.replace(/[^a-z0-9]/g, '').length >= 4);
};
export function wayBack({ reach = {}, products = [], own = {}, held = {}, since = () => null, decided = {} } = {}) {
  const all = uniq(products.filter(Boolean));
  if (all.length < 2) return [];
  const out = [];
  for (const [component, users] of Object.entries(reach)) {
    if ((held[component] ?? []).length) continue;
    const ps = uniq(users ?? []);
    if (ps.length !== 1) continue;
    const [product] = ps, when = since(component, product), id = `one-product:${component}`;
    out.push({
      id, kind: 'one-product', component, products: ps,
      what: `${component} is the system's, and only ${product} uses it${when ? ` (since ${when})` : ''}. Promote it for a second product, send it back to ${product}, or keep it.`,
      seen: [{ product, at: when ? `since ${when}` : 'its code' }],
      reach: ps, decision: decided[id] ?? null, questions: PROMOTION_QUESTIONS,
    });
  }
  // A product's words in the component's own code: its name in a label, a class, a key, a path.
  for (const [component, file] of Object.entries(own)) {
    const text = String(file?.text ?? '').toLowerCase();
    const found = all.map((p) => [p, wordForms(p).find((f) => new RegExp(`(?<![a-z0-9])${esc(f)}(?![a-z0-9])`).test(text))]).filter(([, f]) => f);
    if (!found.length) continue;
    const id = `product-words:${component}`;
    out.push({
      id, kind: 'product-words', component, products: found.map(([p]) => p),
      what: `${component} carries ${found.map(([p]) => `${p}'s`).join(' and ')} words in its own code (${found.map(([, f]) => f).join(' · ')}). Take them out and pass them in, or send it back to ${found.length === 1 ? found[0][0] : 'the product they belong to'}.`,
      seen: found.map(([p, f]) => ({ product: p, at: file.file, value: f })),
      reach: uniq([...(reach[component] ?? []), ...found.map(([p]) => p)]), decision: decided[id] ?? null, questions: PROMOTION_QUESTIONS,
    });
  }
  return out.sort((a, b) => (a.decision ? 1 : 0) - (b.decision ? 1 : 0) || a.id.localeCompare(b.id));
}

const SAID = { accepted: 'accepted', rejected: 'rejected', research: 'asked for research', product: 'accepted in the product', 'for-now': 'accepted for now' };
const decisionText = (d) => `${SAID[d.verdict] ?? d.verdict}${d.by ? ` by ${d.by}` : ''}${d.at ? ` on ${String(d.at).slice(0, 10)}` : ''}${d.lookAgain ? ` (look again ${d.lookAgain})` : ''}${d.reason ? `: ${d.reason}` : ''}`;

// The terminal's lines: each open proposal with its evidence, then each decided one in a line.
export function proposalLines(list = [], { cmd = 'rms-design-system-engine', most = 8 } = {}) {
  const open = list.filter((p) => !p.decision), done = list.filter((p) => p.decision);
  const lines = [];
  if (open.length) {
    const back = open.filter((p) => p.kind === 'one-product' || p.kind === 'product-words').length;
    lines.push(`📮 ${plural(open.length, 'proposal', 'proposals')} drafted from how the products use the system${back ? `: ${open.length - back} the same workaround in two or more products, ${back} a component one product holds the system to` : ', each one the same workaround in two or more products'}:`);
    for (const p of open.slice(0, most)) {
      lines.push(`   ${p.id}`);
      lines.push(`      ${p.what}`);
      lines.push(`      seen: ${p.seen.slice(0, 4).map((s) => `${s.product} ${s.at}`).join(' · ')}${p.seen.length > 4 ? ` · and ${p.seen.length - 4} more` : ''}`);
      lines.push(`      would reach: ${p.reach.join(' · ')}`);
    }
    if (open.length > most) lines.push(`   and ${open.length - most} more`);
    lines.push(`   Each, either way, answers the same four: ${PROMOTION_QUESTIONS.join(' ')}`);
    lines.push(`   Decide each: ${cmd} --proposal <id> --accept, --reject "<why>" or --research, with --by "<who>".${back ? ' For one offered back, accept sends it back to its product, and a rejection keeps it in the system, its why saying for whom.' : ''}`);
  }
  for (const p of done) lines.push(`   ${p.id}: ${decisionText(p.decision)}`);
  return lines;
}

export function proposalsMarkdown(list = []) {
  if (!list.length) return '';
  const out = ['# Proposals drafted from how the system is used', '', 'Each is the same workaround in two or more products, or a component of the system that one product holds it to. A person accepts it, rejects it with a reason, or asks for research.', ''];
  for (const p of list) {
    out.push(`## ${p.id}`, '', p.what, '');
    if (p.decision) out.push(`**${decisionText(p.decision)}**`, '');
    out.push('Seen:', '', ...p.seen.map((s) => `- ${s.product}: ${s.at}${s.value ? ` (\`${s.value}\`)` : ''}`), '', `Would reach: ${p.reach.join(' · ')}`, '');
    if (p.questions?.length) out.push('Before it is decided:', '', ...p.questions.map((q) => `- ${q}`), '');
  }
  return out.join('\n');
}

// The elements each component is written as, from its own file: an Angular selector, a Web Component's registered tag.
// files: { component: { text } }.
export function componentTags(files = {}) {
  return Object.fromEntries(Object.entries(files).map(([n, f]) => [n, [...angularSelectors(f?.text), ...registeredTags(f?.text).map((tag) => ({ tag, attrs: [] }))]]).filter(([, l]) => l.length));
}

// What people decided, kept in the project beside its other records: { id: { verdict, reason, by, at } }. need: the
// need the decision was taken on (needs.mjs), when it was.
export function readDecided(ROOT) {
  try { return JSON.parse(readFileSync(join(ROOT, DECISIONS_FILE), 'utf8')).proposals ?? {}; } catch { return {}; }
}
export function recordDecision(ROOT, id, { verdict, reason = null, by, at = new Date().toISOString(), lookAgain = null, need = null }) {
  if (!VERDICTS.includes(verdict)) throw new Error(`a verdict is one of ${VERDICTS.join(', ')}`);
  if (!by) throw new Error('a decision says who made it (--by "<who>")');
  if (verdict === 'rejected' && !reason) throw new Error('a rejection says why (--reject "<why>"), so it does not come back');
  const all = readDecided(ROOT);
  all[id] = { verdict, ...(reason ? { reason } : {}), by, at, ...(lookAgain ? { lookAgain } : {}), ...(need ? { need } : {}) };
  writeFileSync(join(ROOT, DECISIONS_FILE), JSON.stringify({ proposals: all }, null, 1) + '\n');
  return all[id];
}

// What a change to a component is read against: the system's components, their classes and elements, and its own styles;
// and the products' files. → { names, classes, tags, own, systemCss, files, sheets }
export async function systemReading(ROOT, cfg = {}) {
  const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
  const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
  const names = Object.keys(readJson(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'))?.components ?? {}).filter((n) => !n.startsWith('_'));
  const { loadLocator } = await import('./component-locator.mjs');
  const locator = await loadLocator(ROOT, cfg);
  const classes = Object.fromEntries(names.map((n) => [n, locator.selectorFor(n)]).filter(([, s]) => s && /^\./.test(s)));
  // Each component's own code (its file named as it is, the system's own folders only).
  const { componentSourceFiles } = await import('./component-source.mjs');
  const { basename, relative } = await import('node:path');
  const squashed = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const own = {};
  for (const f of componentSourceFiles(ROOT, cfg, { own: true })) {
    const n = names.find((x) => squashed(basename(f).replace(/(\.component)?\.[^.]+$/, '')) === squashed(x));
    if (n && !own[n]) { try { own[n] = { file: slashed(relative(ROOT, f)), text: readFileSync(f, 'utf8') }; } catch { /* unreadable: no words read */ } }
  }
  // A package that holds the system's own components is the system, never a product.
  const systemFiles = Object.values(own).map((f) => f.file);
  const { productFiles } = await import('./usage-map.mjs');
  const files = productFiles(ROOT, cfg, { systemFiles });
  // A product's stylesheets as well as its markup (the usage map reads markup only), in a folder beside the system or
  // an app inside it alike.
  const { sourceFiles } = await import('./code-roots.mjs'), { productResolver } = await import('./usage-map.mjs');
  const productOf = productResolver(ROOT, cfg, { systemFiles });
  const sheets = sourceFiles(ROOT, cfg).filter((f) => STYLES.test(f.file)).map((f) => ({ ...f, productName: productOf(resolve(ROOT, f.file)) })).filter((f) => f.productName);
  const tags = componentTags(own);
  // Each with what the system gives it, from the system's own styles; one that repeats the system's value changes nothing.
  const theme = [cfg.paths?.themeCSS ?? []].flat().map((f) => readText(resolve(ROOT, f))).join('\n');
  const systemCss = [theme, ...sourceFiles(ROOT, cfg).filter((f) => !productOf(resolve(ROOT, f.file)) && (STYLES.test(f.file) || Object.values(own).some((x) => x.file === slashed(f.file)))).flatMap((f) => sheetsOf(f.file, f.text).map((x) => x.css))].join('\n');
  return { names, classes, tags, own, systemCss, files, sheets };
}
// The changes some files make to the system's components, read against it (systemReading), in every framework; one that
// repeats the system's own value is none. files: { file, text, productName }.
export const changesIn = (files, { classes, tags, systemCss }) => withSystemValues(codeOverrides(files, classes, tags), systemCss, classes).filter((o) => !o.same);

// The whole reading for a project: its system's components and their classes, its products' files, its screens.
// → { list, overrides, detaches, reach, screensRead }
export async function projectProposals(ROOT, cfg = {}) {
  const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
  const reading = await systemReading(ROOT, cfg), { names, classes, tags, own, files, sheets } = reading;
  const { basename } = await import('node:path'), { spawnSync } = await import('node:child_process');
  const overrides = changesIn([...files, ...sheets], reading);
  const figmaDir = dirname(cfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json');
  const layout = readJson(resolve(ROOT, cfg.paths?.screenLayout ?? slashed(join(figmaDir, 'figma-screen-layout.snapshot.json'))));
  let detaches = [];
  if (layout?.screens?.length) {
    const { productOfScreen } = await import('./screen-parity.mjs');
    const sc = readJson(resolve(ROOT, cfg.paths?.snapshotScreenComponents ?? slashed(join(figmaDir, 'figma-screen-components.snapshot.json'))))?.screens ?? {};
    const products = [...new Set(files.map((f) => f.productName).filter(Boolean))];
    detaches = figmaDetaches(layout.screens, { names, productOf: (s) => productOfScreen(s, { declared: [...(cfg.frames ?? []), ...(cfg.screens ?? [])], screenComponents: sc, products }) });
  }
  // What a change would reach: every product whose code uses the component.
  const reach = {};
  for (const n of names) {
    const c = classes[n]?.slice(1), tag = n.charAt(0).toUpperCase() + n.slice(1);
    const elements = (tags[n] ?? []).map((t) => (t.attrs?.length ? `|<[^>]*\\s${esc(t.attrs[0])}(?=[\\s=/>])` : `|<${esc(t.tag)}(?=[\\s/>])`)).join('');
    const re = new RegExp(`<${esc(tag)}(?=[\\s/>])${elements}${c ? `|(?<![\\w-])${esc(c)}(?![\\w])` : ''}`);
    const ps = [...new Set(files.filter((f) => f.productName && re.test(f.text ?? '')).map((f) => f.productName))].sort();
    if (ps.length) reach[n] = ps;
  }
  // The way back: what of the system holds each component, and since when its one product uses it (the first commit
  // that wrote it in that product's file).
  const decided = readDecided(ROOT);
  const { usesIn } = await import('./usage-map.mjs');
  const held = {};
  for (const n of names) held[n] = Object.entries(own).filter(([m, f]) => m !== n && usesIn(n, classes[n], f.file, f.text, null, f.links)).map(([m]) => m);
  const since = (n, product) => {
    const f = files.find((x) => x.productName === product && usesIn(n, classes[n], x.file, x.text ?? '', null, x.links));
    if (!f) return null;
    const abs = resolve(ROOT, f.file), tag = n.charAt(0).toUpperCase() + n.slice(1);
    const needle = new RegExp(`<${esc(tag)}(?=[\\s/>])`).test(f.text ?? '') || !classes[n] ? `<${tag}` : classes[n].slice(1);
    const r = spawnSync('git', ['log', '--reverse', '--format=%as', `-S${needle}`, '--', basename(abs)], { cwd: dirname(abs), encoding: 'utf8', timeout: 5000 });
    return r.status === 0 ? String(r.stdout).split('\n')[0].trim() || null : null;
  };
  // Which products use each component, an app inside the project as much as one in a folder of its own.
  const products = [...new Set(files.map((f) => f.productName).filter(Boolean))];
  const usedBy = Object.fromEntries(names.map((n) => [n, [...new Set(files.filter((f) => f.productName && usesIn(n, classes[n], f.file, f.text ?? '', null, f.links)).map((f) => f.productName))].sort()]).filter(([, ps]) => ps.length));
  // A proposal nobody decided takes the answer of the need it is part of, and one accepted for now is open again on its day.
  const { decidedNeeds, answerProposals } = await import('./needs.mjs');
  const drafted = proposals({ overrides, detaches, reach, decided, least: Number(cfg.proposals?.least) || 2 });
  const list = [...answerProposals(drafted, await decidedNeeds(ROOT, cfg)),
    ...(cfg.proposals?.wayBack === false ? [] : wayBack({ reach: usedBy, products, own, held, since, decided }))];
  return { list, overrides, detaches, reach, screensRead: !!layout?.screens?.length };
}
