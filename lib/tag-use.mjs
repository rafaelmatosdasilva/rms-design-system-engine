// tag-use.mjs - a web component used in markup, held to its own component: its tag, its options and their values.
//
// A system of web components is used by tag, so the tag says exactly which component is meant. The other readings go by
// name: they know the values any component gives an option called "variant", never whether this one takes the value, and a
// plain <button> looked like a use of a component called button. Here each tag is held to the component that owns it.
//
//   tagFacts(components)       → Map(tag → { name, props: Map(plain name → { name, values }), file })
//   factsOf(ROOT, cfg, contracts) → the same, read from the contracts and the catalog an audit wrote
//   tagsIn(text)               → [{ tag, line, attrs: [{ name, value }], script }] the custom elements a text uses
//   tagFindings(text, facts)   → [{ line, kind: 'component' | 'prop name' | 'prop value', found, want?, valid?, component? }]
//   optionWords(name, values) → an option with the values it takes, for an agent's index: "size (s, m, l)"
//   HTML_TAGS                  → the elements of HTML, which are never a component of the system
//
// Precise before complete: an attribute every element takes, a binding whose value the markup does not hold, and an
// attribute the component's own code names somewhere are left alone.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { takesName, takesValue, valueWords } from './open-lists.mjs';
import { retiredLine } from './retired-props.mjs';

export const HTML_TAGS = new Set('a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr'.split(' '));
const GLOBAL = /^(class|className|style|children|innerHTML|textContent|dangerouslySetInnerHTML|id|key|ref|slot|role|title|tabindex|hidden|lang|dir|draggable|part|is|inert|popover|autofocus|translate|spellcheck|contenteditable|exportparts|nonce|accesskey|enterkeyhint|inputmode|item(id|prop|ref|scope|type)|aria-.*|data-.*|v-.*|on.*)$/i;
// An agent that reads only the index guesses the values it does not see. A long list is left to the component's own file.
export const optionWords = (name, values, { most = 30, open = null } = {}) => {
  const list = (values ?? []).map(String).filter(Boolean);
  if (list.length < 2 || list.every((v) => /^(true|false|yes|no)$/i.test(v))) return name;
  return list.length > most ? `${name} (one of ${list.length} values, in its file)` : `${name} (${valueWords({ open }, list).join(', ')})`;
};
const plain = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The nearest name, a letter or two away. In a short one a single letter: two would make most words near one another.
const near = (word, list, max = plain(word).length < 5 ? 1 : 2) => {
  const far = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  };
  let best = null, at = max + 1;
  for (const x of list) { const d = far(plain(word), plain(x)); if (d < at) { at = d; best = x; } }
  return best;
};

// components: [{ name, tag, file, props: { figma or code name: { codeName, values, type } } }]
export function tagFacts(components = []) {
  const out = new Map();
  for (const c of components) {
    const tag = String(c?.tag ?? '').toLowerCase();
    if (!tag.includes('-')) continue;   // a custom element's name always has a hyphen
    const props = new Map();
    for (const [n, p] of Object.entries(c.props ?? {})) {
      const name = p?.codeName || n;
      props.set(plain(name), { name, values: p?.type === 'enum' && p.values?.length ? p.values.map(String) : null, open: p?.open ?? null, ...(p?.retiredValues ? { retiredValues: p.retiredValues } : {}) });
    }
    // One on its way out is known, and answered with what replaces it (retired-props.mjs).
    for (const [n, r] of Object.entries(c.retiredProps ?? {})) if (!props.has(plain(r.codeName ?? n))) props.set(plain(r.codeName ?? n), { name: r.codeName ?? n, values: null, open: null, retired: r });
    out.set(tag, { name: c.name, props, propList: c.propList ?? null, file: c.file ?? null, source: c.source ?? null });
  }
  return out;
}

// contracts: contractsByFile(ROOT, cfg) (sign-off.mjs), given by the caller. This file reads nothing that reads the whole engine.
export function factsOf(ROOT, cfg = {}, contracts = new Map()) {
  let catalog;
  try { catalog = JSON.parse(readFileSync(resolve(ROOT, cfg.contracts?.out ?? 'contracts', 'catalog.json'), 'utf8')).components ?? {}; } catch { return new Map(); }
  const list = [];
  for (const c of contracts.values()) {
    const code = c?.source?.code;
    // A component with no option read is not one known to take none: its attributes are left alone (props: none).
    if (code?.tag && catalog[c.name]) list.push({ name: c.name, tag: code.tag, file: code.file, props: catalog[c.name].props ?? {}, retiredProps: catalog[c.name].retiredProps ?? {}, propList: catalog[c.name].propList, source: () => { try { return readFileSync(join(ROOT, code.file), 'utf8'); } catch { return null; } } });
  }
  return tagFacts(list);
}

const blank = (s) => s.replace(/[^\n]/g, ' ');

// The attributes of a tag, read letter by letter from after its name to the > that closes it, a value in braces taken
// whole however deep it goes. → [{ name, value, at }], value null for code, or null when it is no tag
function attrsAt(src, from) {
  const out = [], space = (i) => { while (i < src.length && /\s/.test(src[i])) i++; return i; };
  const braces = (i) => { let deep = 0; for (; i < src.length; i++) { if (src[i] === '{') deep++; else if (src[i] === '}' && --deep === 0) return i + 1; } return -1; };
  const until = (i, stop) => { while (i < src.length && !stop.test(src[i])) i++; return i; };
  for (let i = from; ;) {
    const next = space(i);
    if (next >= src.length) return null;
    if (src[next] === '>') return out;
    if (src[next] === '/') { const end = space(next + 1); return src[end] === '>' ? out : null; }
    if (next === i) return null;
    const stop = src[next] === '{' ? braces(next) : until(next, /[\s"'<>/=]/);
    if (stop <= next) return null;
    const one = { name: src.slice(next, stop), value: '', at: next };
    i = stop;
    const eq = space(i);
    if (src[eq] === '=') {
      const v = space(eq + 1), q = src[v];
      if (q === '"' || q === "'") { const end = src.indexOf(q, v + 1); if (end < 0) return null; one.value = src.slice(v + 1, end); i = end + 1; }
      else if (q === '{' || (q === '$' && src[v + 1] === '{')) { i = braces(v); if (i < 0) return null; one.value = null; }
      else { i = until(v, /[\s"'<>=`]/); if (i === v) return null; one.value = src.slice(v, i); if (one.value.endsWith('/') && src[i] === '>') { one.value = one.value.slice(0, -1); i--; } }
    }
    out.push(one);
  }
}

// Each use of a component by its own name (<Tile kind="plain">), as tagsIn gives a web component's.
export function namedTagsIn(text) {
  const src = String(text ?? '').replace(/<!--[\s\S]*?-->/g, blank), lineAt = (i) => src.slice(0, i).split('\n').length, out = [];
  for (const m of src.matchAll(/<([A-Z][\w.]*)(?=[\s/>])/g)) { const attrs = attrsAt(src, m.index + m[0].length); if (attrs) out.push({ tag: m[1], line: lineAt(m.index), attrs: attrs.map((a) => ({ name: bound(a.name) ?? a.name, bound: !!bound(a.name) || a.value === null, value: a.value, line: lineAt(a.at) })) }); }
  return out;
}
export function tagsIn(text) {
  const src = String(text ?? '').replace(/<!--[\s\S]*?-->/g, blank);
  const lineAt = (i) => src.slice(0, i).split('\n').length;
  const out = [];
  for (const m of src.matchAll(/<([a-z][\w.]*-[\w.-]*)(?=[\s/>])/gi)) {
    if (/^[A-Z]/.test(m[1])) continue;
    const attrs = attrsAt(src, m.index + m[0].length);
    if (attrs) out.push({ tag: m[1].toLowerCase(), line: lineAt(m.index), attrs: attrs.map((a) => ({ name: a.name, value: a.value, line: lineAt(a.at) })), script: false });
  }
  // One a script makes: the same component, its options set elsewhere in the code.
  for (const m of src.matchAll(/createElement\(\s*(['"`])([a-z][\w.]*-[\w.-]*)\1/g)) out.push({ tag: m[2].toLowerCase(), line: lineAt(m.index), attrs: [], script: true });
  return out;
}

// A name the framework reads as a binding: .prop, ?prop, :prop, @event, [prop], (event), #ref, *directive. The option it
// sets is known, its value is code.
const bound = (n) => { const m = /^(?:\[\(?([\w.-]+)\)?\]|[.?:]([\w-]+))$/.exec(n); return m ? m[1] ?? m[2] : null; };

export function tagFindings(text, facts, { unknownTags = true } = {}) {
  const out = [];
  if (!facts?.size) return out;
  // The system's own prefix: the first part of its tags, where more than one tag starts with it.
  const count = {};
  for (const t of facts.keys()) { const p = t.split('-')[0]; count[p] = (count[p] ?? 0) + 1; }
  const prefixes = new Set(Object.keys(count).filter((p) => count[p] > 1));
  const defined = new Set([...String(text ?? '').matchAll(/(?:customElements\.define|customElement)\(\s*(['"`])([\w.-]+)\1/g)].map((m) => m[2].toLowerCase()));
  for (const u of tagsIn(text)) {
    const c = facts.get(u.tag);
    if (!c) {
      if (!prefixes.has(u.tag.split('-')[0]) || defined.has(u.tag)) continue;
      const want = near(u.tag, facts.keys(), u.tag.slice(u.tag.indexOf('-') + 1).length < 5 ? 1 : 2);
      if (unknownTags || want) out.push({ line: u.line, kind: 'component', found: `<${u.tag}>`, want: want ? `<${want}>` : null });
      continue;
    }
    if (!c.props.size) continue;
    let code;
    for (const a of u.attrs) {
      const b = bound(a.name), name = b ?? a.name;
      if (/^[@(#*]/.test(a.name) || GLOBAL.test(name) || !/^[\w-]+$/.test(name)) continue;
      const p = c.props.get(plain(name));
      if (!p) {
        if (c.propList?.whole === false || takesName(c.propList, name)) continue;   // more than the list says
        code ??= String(c.source?.() ?? '');
        const camel = name.replace(/-([a-z])/g, (_, x) => x.toUpperCase());
        if ([name, camel].some((n) => new RegExp(`(?:['"\`\\[]|\\bthis\\.)${n}(?![\\w-])`).test(code))) {
          continue;   // read by its code (this.name, 'name', [name]) though no option lists it: left alone
        }
        const want = near(name, [...c.props.values()].filter((x) => !x.retired).map((x) => x.name));
        out.push({ line: a.line, kind: 'prop name', found: name, want, component: c.name, tag: u.tag });
        continue;
      }
      const gone = p.retired ?? (!b && a.value && Object.entries(p.retiredValues ?? {}).find(([v]) => v === a.value)?.[1]);
      if (gone) { out.push({ line: a.line, kind: 'retired', found: p.retired ? name : `${name}="${a.value}"`, want: gone.useInstead ?? null, said: retiredLine(`<${u.tag}> ${p.retired ? `"${name}"` : `${name}="${a.value}"`}`, gone, { value: !p.retired }), component: c.name, tag: u.tag }); continue; }
      if (b || a.value === null || !p.values || !a.value || /[{}$]/.test(a.value) || takesValue({ options: p.values, open: p.open }, a.value) !== 'no') continue;
      const want = p.values.find((v) => plain(v) === plain(a.value)) ?? near(a.value, p.values);
      out.push({ line: a.line, kind: 'prop value', found: `${name}="${a.value}"`, want: want ? `${name}="${want}"` : null, valid: p.values, component: c.name, tag: u.tag });
    }
  }
  return out;
}
