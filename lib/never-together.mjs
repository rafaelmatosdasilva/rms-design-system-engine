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

// Each pair once, the team's word first: what Figma's grid says and the team also wrote is the team's.
export function mergePairs(...lists) {
  const seen = new Map();
  for (const p of lists.flat()) { const k = JSON.stringify(Object.entries(p.props).map(([a, b]) => [key(a), low(b)]).sort()); if (!seen.has(k)) seen.set(k, p); }
  return [...seen.values()];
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
        const whose = p.from === 'figma' ? 'Figma draws no variant with both' : p.why ? `the team rules it out: ${String(p.why).replace(/\.$/, '')}` : 'the team rules it out';
        out.push({ line: t.from, text: `${name} with ${said}: the component never takes this pair (${whose}). Choose one of the two, or ask the person` });
      }
    }
  }
  return out;
}
