// never-together.mjs - option pairs a component can never take.
//
// An agent that sees two options apart combines them, and nothing said the component never draws that pair. Where
// each side already says it, the pair is read and written into the contract (neverTogether), the catalog the agent
// asks (--query, llms.txt), the edit check, which refuses it in the code an agent writes, and the Playground, which
// never offers it.
//
//   figmaPairs(axes, variants) → [{ props: { Size: 'M', Icon: 'True' }, from: 'figma' }]
//     axes: [[name, [options]]], the component set's variant properties; variants: every variant's name
//     ('Size=M, Icon=False'). A pair is never together when each option is drawn somewhere and no variant draws both:
//     a hole in the grid that a whole pair explains. A hole only a third option explains is left to the variant grid.
//   typePairs(text, propNames) → the pairs the component's own props type keeps apart: a union of object types, each
//     member its own combination ({ variant: 'link'; size?: never } | { variant: 'solid'; size: 'm' | 'l' }). A pair is
//     never together when no member takes both and each is taken by one. Vue's defineProps<…>, React's props and any
//     TypeScript component alike. from: 'code'
//   guardPairs(text, propNames) → the pairs the component refuses as it runs: a condition of two props that throws or
//     warns (if (this.size === 'xs' && this.icon) throw …). Lit's willUpdate, Angular's ngOnChanges, a React or Vue
//     component's body alike. from: 'code'
//   storyPairs(docs, codeProps) → the pairs its stories never offer: a control shown only on a condition of another
//     (argTypes.icon.if = { arg: 'size', neq: 'xs' }). from: 'storybook'
//   guidelinePairs(lines, props) → the pairs its written page rules out, in a line that says never, don't or avoid and
//     names two options in the code's form (`size="xs"` with `icon`). from: 'guideline', why: the line
//   pairWhy(pair) → why it is never together, in one phrase, the same wherever the pair is shown
//   authoredPairs(entry) → the pairs the team wrote (contract.authored.json → components[name].neverTogether:
//     [{ Size: 'M', Icon: 'True' }] or [{ props: {...}, why }]), from: 'authored'
//   codePairs(catalogEntry, pairs) → each pair as the code writes it: the code's prop names and values
//   pairFindings(text, added, catalog) → [{ line, text }]: a tag the edit added or changed that writes a pair its
//     component never takes. Vue (size="m", :size="'m'", v-bind:size), React (size="m", size={'m'}, icon={true}),
//     Angular (size="m", [size]="'m'") and Web Components (size="m", a bare icon) alike.
//
// Pure: no file is read or written here.

export const axesOfName = (vn) => Object.fromEntries(String(vn).split(/,\s*/).map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]));
const low = (x) => String(x).trim().toLowerCase();
const key = (x) => low(x).replace(/[^a-z0-9]/g, '');

export function figmaPairs(axes = [], variants = []) {
  const grid = (axes ?? []).filter(([, o]) => Array.isArray(o) && o.length > 1);
  const drawn = (variants ?? []).map((v) => Object.fromEntries(Object.entries(axesOfName(v)).map(([k, x]) => [key(k), low(x)])));
  if (grid.length < 2 || !drawn.length) return [];
  const has = (k, o) => drawn.some((d) => d[key(k)] === low(o));
  const both = (a, oa, b, ob) => drawn.some((d) => d[key(a)] === low(oa) && d[key(b)] === low(ob));
  const out = [];
  for (let i = 0; i < grid.length; i++) for (let j = i + 1; j < grid.length; j++) {
    const [a, A] = grid[i], [b, B] = grid[j];
    for (const oa of A) for (const ob of B) if (has(a, oa) && has(b, ob) && !both(a, oa, b, ob)) out.push({ props: { [a]: String(oa), [b]: String(ob) }, from: 'figma' });
  }
  return out;
}

export function authoredPairs(entry) {
  const list = Array.isArray(entry?.neverTogether) ? entry.neverTogether : [];
  return list.map((x) => {
    const props = x && typeof x.props === 'object' ? x.props : x;
    if (!props || typeof props !== 'object' || Object.keys(props).length < 2) return null;
    return { props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, String(v)])), from: 'authored', ...(x.why ? { why: String(x.why) } : {}) };
  }).filter(Boolean);
}

// Each pair once, the team's word first: what Figma's grid says and the team also wrote is the team's. Call it with the
// lists most trusted first: the team's, its written page, the code, its stories, Figma's grid.
export function mergePairs(...lists) {
  const seen = new Map();
  for (const p of lists.flat()) { const k = JSON.stringify(Object.entries(p.props).map(([a, b]) => [key(a), low(b)]).sort()); if (!seen.has(k)) seen.set(k, p); }
  return [...seen.values()];
}

// Why a pair is never together, said once for every place that shows it (the edit check, --query, --check-ui, the
// Playground's own copy in the template).
export function pairWhy(p) {
  if (p?.from === 'figma') return 'Figma draws no variant with both';
  if (p?.from === 'code') return p.why ? `the code keeps them apart: ${String(p.why).replace(/\.$/, '')}` : 'the code keeps them apart';
  if (p?.from === 'storybook') return 'its stories never offer both';
  return p?.why ? `the team rules it out: ${String(p.why).replace(/\.$/, '')}` : 'the team rules it out';
}

// ── Pairs the code states ─────────────────────────────────────────────────────
const unq = (s) => String(s ?? '').trim().replace(/^(['"`])(.*)\1$/, '$2');
const noComments = (t) => String(t ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
// Split at a separator outside every bracket and quote.
function splitTop(text, sep) {
  const out = []; let depth = 0, q = null, from = 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q && s[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if ('({[<'.includes(c)) depth++;
    else if (')}]>'.includes(c) && !(c === '>' && s[i - 1] === '=')) depth--;
    else if (depth === 0 && sep.includes(c)) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}
// The values one field of an object type takes: a closed set (string literals, true, false, boolean), never (it is not
// taken at all), or null for an open type (a string, a node, a function), which the pairs leave alone.
function fieldValues(type) {
  const t = String(type).trim().replace(/;$/, '');
  if (/^(never|undefined)$/.test(t)) return 'never';
  const parts = splitTop(t, '|').filter((x) => x !== 'undefined' && x !== 'null');
  if (!parts.length) return 'never';
  const vals = [];
  for (const x of parts) {
    if (/^(['"`]).*\1$/.test(x)) vals.push(unq(x));
    else if (x === 'true' || x === 'false') vals.push(x);
    else if (x === 'boolean') vals.push('true', 'false');
    else return null;
  }
  return [...new Set(vals)];
}
// Each declared type and interface in a file, by name, with its text.
function typeAliases(text) {
  const src = noComments(text), out = new Map();
  const re = /(?:^|\n)\s*(?:export\s+)?(?:declare\s+)?(type|interface)\s+([A-Za-z_$][\w$]*)\s*(?:<[^=>{]*>)?\s*(?:extends\s+([^{]+?))?\s*(=|\{)/g;
  let m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex, depth = m[4] === '{' ? 1 : 0, q = null;
    const start = m[4] === '{' ? i - 1 : i;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === q && src[i - 1] !== '\\') q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if ('({[<'.includes(c)) depth++;
      else if (')}]>'.includes(c) && !(c === '>' && src[i - 1] === '=')) { depth--; if (m[4] === '{' && depth === 0) { i++; break; } }
      else if (m[4] === '=' && depth === 0 && (c === ';' || (c === '\n' && /^\s*(?:export|type|interface|const|let|var|function|class|import|declare|@|$)/.test(src.slice(i + 1, i + 40))))) break;
    }
    const body = src.slice(start, i).trim();
    out.set(m[2], m[1] === 'interface' ? (m[3] ? `${m[3].trim().split(/\s*,\s*/).join(' & ')} & ${body}` : body) : body);
  }
  return out;
}
// A type as the combinations it allows: one map per member, each field to its values ('never', a list, or null).
// null when any member is not an object type the text says in full (a mapped type, an imported one).
function membersOf(type, aliases, depth = 0) {
  if (depth > 6) return null;
  let t = String(type).trim().replace(/;$/, '').trim();
  while (/^\(([\s\S]*)\)$/.test(t) && splitTop(t.slice(1, -1), '|&').length) { const inner = t.slice(1, -1); if (splitTop(t, '|&').length > 1) break; t = inner.trim(); }
  const union = splitTop(t, '|');
  if (union.length > 1) { const all = []; for (const u of union) { const m = membersOf(u, aliases, depth + 1); if (!m) return null; all.push(...m); } return all; }
  const both = splitTop(t, '&');
  if (both.length > 1) {
    let acc = [{}];
    for (const b of both) { const m = membersOf(b, aliases, depth + 1); if (!m) return null; acc = acc.flatMap((a) => m.map((x) => ({ ...a, ...x }))); }
    return acc;
  }
  if (/^\{[\s\S]*\}$/.test(t)) {
    const fields = {};
    for (const f of splitTop(t.slice(1, -1), ';,\n')) {
      const fm = /^(?:readonly\s+)?['"]?([A-Za-z_$][\w$-]*)['"]?\s*(\?)?\s*:\s*([\s\S]+)$/.exec(f.trim());
      if (fm) fields[fm[1]] = fieldValues(fm[3]);
    }
    return [fields];
  }
  if (/^[A-Za-z_$][\w$]*$/.test(t) && aliases.has(t)) return membersOf(aliases.get(t), aliases, depth + 1);
  return null;
}
// Two fields, each value one member takes, and no member that takes both: the pair is never together. A field a member
// does not declare is open there. Each value of a yes-or-no field is said as it is written on a tag: on (true).
function pairsOfMembers(members, names = null) {
  const keys = [...new Set(members.flatMap((m) => Object.keys(m)))].filter((k) => !names || names.has(key(k)));
  const finite = (k) => { const v = new Set(); for (const m of members) if (Array.isArray(m[k])) m[k].forEach((x) => v.add(x)); return [...v]; };
  const takes = (m, k, v) => !(k in m) || m[k] === null || (Array.isArray(m[k]) && m[k].includes(v));
  const out = [];
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = keys[i], b = keys[j];
    for (const va of finite(a)) for (const vb of finite(b)) {
      if (va === 'false' || vb === 'false') continue;   // off is no option written beside another
      if (!members.some((m) => takes(m, a, va)) || !members.some((m) => takes(m, b, vb))) continue;
      if (!members.some((m) => takes(m, a, va) && takes(m, b, vb))) out.push({ props: { [a]: va, [b]: vb }, from: 'code' });
    }
  }
  return out;
}
// A props type written where it is used, not named: Vue's defineProps<{ … } | { … }>(), read up to its closing angle.
function inlineBodies(text) {
  const out = [], re = /\bdefineProps\s*</g;
  while (re.exec(text)) {
    let depth = 1, i = re.lastIndex;
    for (; i < text.length && depth; i++) { const ch = text[i]; if (ch === '<') depth++; else if (ch === '>' && text[i - 1] !== '=') depth--; }
    if (!depth) out.push(['', text.slice(re.lastIndex, i - 1)]);
  }
  return out;
}
export function typePairs(text, propNames = []) {
  const aliases = typeAliases(text);
  const names = propNames?.length ? new Set(propNames.map(key)) : null;
  const out = [];
  for (const [, body] of [...aliases, ...inlineBodies(text)]) {
    const members = membersOf(body, aliases);
    if (!members || members.length < 2 || members.some((m) => !Object.keys(m).length)) continue;
    // A props type: at least two of the component's props among its fields, when its props are known.
    if (names && [...new Set(members.flatMap((m) => Object.keys(m)))].filter((k) => names.has(key(k))).length < 2) continue;
    out.push(...pairsOfMembers(members, names).map((p) => ({ ...p, why: 'its props type has no combination with both' })));
  }
  return mergePairs(out);
}

// One side of a guard's condition: this.size === 'xs', props.size == "xs", size === 'xs', or a prop alone (on).
const SIDE = /^\(?\s*(?:this\.props\.|this\.|props\.|\$props\.)?([A-Za-z_$][\w$]*)(?:\s*(?:\(\s*\))?\s*===?\s*(['"`])([^'"`]*)\2|\s*===?\s*(true))?\s*\)?$/;
export function guardPairs(text, propNames = []) {
  const names = propNames?.length ? new Set(propNames.map(key)) : null;
  const src = noComments(text), out = [];
  const re = /\bif\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)\s*\{?\s*(?:throw\b|console\.(?:error|warn)\s*\(|warn\s*\()/g;
  let m;
  while ((m = re.exec(src))) {
    const sides = m[1].split('&&').map((x) => x.trim());
    if (sides.length !== 2) continue;
    const read = sides.map((x) => SIDE.exec(x)).filter(Boolean);
    if (read.length !== 2) continue;
    const [a, b] = read.map((r) => [r[1], r[3] ?? 'true']);
    if (key(a[0]) === key(b[0]) || (names && !(names.has(key(a[0])) && names.has(key(b[0]))))) continue;
    out.push({ props: { [a[0]]: a[1], [b[0]]: b[1] }, from: 'code', why: 'it refuses them as it runs' });
  }
  return mergePairs(out);
}

// A control its stories show only on a condition of another (Storybook's argTypes[x].if): the other's options that
// hide it, beside it. The control itself is on (a yes-or-no) or each option it lists.
export function storyPairs(docs, codeProps = null) {
  const at = docs?.argTypes ?? {}, out = [];
  const yesNo = (n) => { const c = Object.entries(codeProps ?? {}).find(([k]) => key(k) === key(n))?.[1]; return c?.type === 'boolean' || /^boolean$/i.test(c?.type ?? '') || (Array.isArray(at[n]?.options) && at[n].options.every((o) => typeof o === 'boolean')); };
  const valuesOf = (n) => (yesNo(n) ? ['true'] : Array.isArray(at[n]?.options) ? at[n].options.map(String) : null);
  for (const [p, a] of Object.entries(at)) {
    const c = a?.if;
    if (!c || typeof c !== 'object' || !c.arg || key(c.arg) === key(p)) continue;
    const mine = valuesOf(p);
    if (!mine?.length) continue;
    let hide = [];
    if (c.neq !== undefined) hide = [String(c.neq)];
    else if (c.eq !== undefined) hide = (yesNo(c.arg) ? ['true', 'false'] : (at[c.arg]?.options ?? []).map(String)).filter((o) => o.toLowerCase() !== String(c.eq).toLowerCase());
    else if (c.truthy === false) hide = ['true'];
    else if (c.exists === false) hide = valuesOf(c.arg) ?? [];
    for (const h of hide.filter((x) => x !== 'false')) for (const v of mine) out.push({ props: { [c.arg]: h, [p]: v }, from: 'storybook' });
  }
  return mergePairs(out);
}

// A line of the component's written page that rules a pair out: it says never, don't, do not or avoid, and names two of
// the component's options in the code's form (`size="xs"`, `size: xs`, Size=Small) or a yes-or-no prop alone (`icon`).
// props: { [name]: { options?, values?, type? } }, the code's and Figma's names alike.
const RULES_OUT = /\b(never|don['’]t|do not|avoid|must not|cannot|can['’]t)\b/i;
export function guidelinePairs(lines = [], props = {}) {
  const byKey = new Map(Object.entries(props ?? {}).map(([n, e]) => [key(n), { name: n, opts: (e?.options ?? e?.values ?? e?.variantOptions ?? []).map(String), yesNo: /^bool/i.test(String(e?.type ?? '')) }]));
  const out = [];
  for (const raw of lines ?? []) {
    const line = String(raw ?? '').trim();
    if (!RULES_OUT.test(line)) continue;
    const said = new Map();
    const pairRe = /`?([A-Za-z][\w-]*)\s*(?:=|:)\s*(?:"([^"]*)"|'([^']*)'|\{['"]?([^}'"]*)['"]?\}|([\w-]+))`?/g;
    let m;
    while ((m = pairRe.exec(line))) {
      const p = byKey.get(key(m[1])); if (!p) continue;
      const v = m[2] ?? m[3] ?? m[4] ?? m[5];
      const opt = p.opts.find((o) => o.toLowerCase() === String(v).toLowerCase()) ?? (/^(true|false)$/i.test(v) && (p.yesNo || !p.opts.length) ? v.toLowerCase() : null);
      if (opt != null && !said.has(key(p.name))) said.set(key(p.name), [p.name, opt]);
    }
    for (const b of line.matchAll(/`([A-Za-z][\w-]*)`/g)) {
      const p = byKey.get(key(b[1]));
      if (p && (p.yesNo || p.opts.every((o) => /^(true|false)$/i.test(o)) && p.opts.length) && !said.has(key(p.name))) said.set(key(p.name), [p.name, 'true']);
    }
    if (said.size !== 2) continue;
    const [[a, va], [b, vb]] = [...said.values()];
    if (va === 'false' || vb === 'false') continue;
    out.push({ props: { [a]: va, [b]: vb }, from: 'guideline', why: line.replace(/^[-*•\d.)\s]+/, '') });
  }
  return mergePairs(out);
}

// A pair in the code's words: the catalog's code name for each prop and, where the code names its values otherwise,
// the code's value in the same place (ui-catalog.mjs codeValues).
export function codePairs(entry, pairs = []) {
  const props = entry?.props ?? {};
  const find = (k) => Object.entries(props).find(([n]) => key(n) === key(k));
  return pairs.map((p) => ({ ...p, code: Object.fromEntries(Object.entries(p.props).map(([k, v]) => {
    const hit = find(k), e = hit?.[1] ?? {};
    const i = (e.values ?? []).findIndex((x) => low(x) === low(v));
    const cv = i >= 0 && e.codeValues?.[i] != null ? e.codeValues[i] : v;
    return [e.codeName ?? hit?.[0] ?? k, /^(true|false)$/i.test(cv) ? low(cv) : String(cv)];
  })) }));
}

// Every attribute a tag writes, by its name in the code's own spelling folded (icon-start, iconStart), with the value
// it holds as a literal: a quoted value, a bound literal ('m', true, 3), or true for a bare attribute. A bound name
// (size={x}) holds no value it can be checked by.
export function attrsOf(raw) {
  const out = {};
  const re = /(?:^|\s)(?:v-bind:|:|\[(?:attr\.)?)?([A-Za-z][\w-]*)\]?(?:\s*=\s*("[^"]*"|'[^']*'|\{[^{}]*\}))?/g;
  let m;
  while ((m = re.exec(String(raw ?? '')))) {
    const name = key(m[1]);
    if (!m[2]) { out[name] = 'true'; continue; }
    let v = m[2].slice(1, -1).trim();
    const bound = /^\{/.test(m[2]) || /^(?:v-bind:|:|\[)/.test(m[0].trim());
    if (bound) {
      const lit = /^(["'`])([^"'`]*)\1$/.exec(v);
      if (lit) v = lit[2];
      else if (/^(true|false|-?\d+(\.\d+)?)$/i.test(v)) v = low(v);
      else continue;   // an expression: no value to check
    }
    out[name] = v;
  }
  return out;
}

// Each opening tag of a component: its line, the lines it spans, and the attributes it writes.
function tagsIn(text, component) {
  const k = key(component), out = [];
  const re = /<([A-Za-z][\w.-]*)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*)\/?>/g;
  let m;
  while ((m = re.exec(text))) {
    const tk = key(m[1]);
    if (tk !== k && !(m[1].includes('-') && tk.endsWith(k) && /^[a-z]{1,4}$/.test(tk.slice(0, -k.length)))) continue;
    const from = text.slice(0, m.index).split('\n').length;
    out.push({ from, to: from + m[0].split('\n').length - 1, attrs: attrsOf(m[2]) });
  }
  return out;
}

// catalog: contracts/catalog.json's components, each with neverTogether: [{ props, code, from, why }].
export function pairFindings(text, added, components = {}) {
  const out = [];
  const src = String(text ?? '');
  for (const [name, e] of Object.entries(components ?? {})) {
    const pairs = e?.neverTogether ?? [];
    if (!pairs.length) continue;
    for (const t of tagsIn(src, name)) {
      let touched = false; for (let i = t.from; i <= t.to; i++) if (added.has(i)) touched = true;
      if (!touched) continue;
      for (const p of pairs) {
        const want = Object.entries(p.code ?? p.props);
        if (!want.every(([k, v]) => t.attrs[key(k)] != null && low(t.attrs[key(k)]) === low(v))) continue;
        const said = want.map(([k, v]) => `${k}="${v}"`).join(' and ');
        out.push({ line: t.from, text: `${name} with ${said}: the component never takes this pair (${pairWhy(p)}). Choose one of the two, or ask the person` });
      }
    }
  }
  return out;
}
