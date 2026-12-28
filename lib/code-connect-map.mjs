// code-connect-map.mjs - what a project's own Figma Code Connect files say about each component: which Figma property
// each code prop is, and how its values are written, read from the committed *.figma.* files (never Figma's API).
//
//   codeConnectMaps(ROOT, { include })   → [{ file, nodeId, slug, id, tag, props: [{ figma, code, kind, role, negated?, equals?, values?, slot? }] }]
//   codeConnectFor(maps, name, nodeId)   → the map that connects that Figma component, or null
//   parseConnectFile(text, file)         → one file's maps
//
// Two forms are read. The classic one, figma.connect(Component, 'url', { props: { label: figma.string('Label') } }),
// names each code prop beside the Figma property it reads; a Figma property whose values map to another figma call
// (label: figma.boolean('Show label', { true: figma.string('Label'), false: undefined })) decides whether that prop is
// written, and the call inside fills it. The template one (figma.selectedInstance.getEnum('size',
// { s: 's' }) into a variable, the variable written into an attribute of figma.html`<button-primary buttonSize="${…}">`)
// names it by the attribute the variable fills. Advisory: the code's own API stays the truth; this pairs names.
import { objectAfter } from './tailwind-classes.mjs';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { readTemplateForm } from './code-connect-template.mjs';

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.design-system-engine-out']);
const nodeIdOf = (raw) => { const m = /node-id=(\d+)(?:-|:|%3A)(\d+)/i.exec(String(raw ?? '')); return m ? `${m[1]}:${m[2]}` : null; };
const slugOf = (url) => { const m = /figma\.com\/(?:file|design)\/[^/]+\/([^?/#]+)/i.exec(String(url ?? '')); return m ? decodeURIComponent(m[1]) : null; };

// The values of an enum's map ({ s: 's', Large: 'lg', 'Extra large': 'xl', True: true }): Figma's option → the code's
// value, a true, false or number written as its text.
function valuesOf(body) {
  const out = {};
  for (const m of String(body ?? '').matchAll(/(?:^|[,{\s])(?:'([^']+)'|"([^"]+)"|([^'":,{}\s]+))\s*:\s*(?:(['"])([^'"]*)\4|(true|false|-?\d+(?:\.\d+)?)(?=\s*[,}]|\s*$))/g)) out[m[1] ?? m[2] ?? m[3]] = m[5] ?? m[6];
  return Object.keys(out).length ? out : undefined;
}
// The object literal right after a position, its braces balanced.
function objectAt(text, from) {
  const i = text.indexOf('{', from);
  if (i < 0) return '';
  let d = 0;
  for (let j = i; j < text.length; j++) { if (text[j] === '{') d++; else if (text[j] === '}' && !--d) return text.slice(i + 1, j); }
  return '';
}

// From a quote at i, just past its closing one: a template literal's ${…} skipped whole, strings inside it too.
function skipQuoted(text, i) {
  const q = text[i++];
  while (i < text.length && text[i] !== q) {
    if (text[i] === '\\') { i += 2; continue; }
    if (q === '`' && text[i] === '$' && text[i + 1] === '{') {
      let d = 1; i += 2;
      while (i < text.length && d) { const c = text[i]; if (c === '\'' || c === '"' || c === '`') { i = skipQuoted(text, i); continue; } if (c === '{') d++; else if (c === '}') d--; i++; }
      continue;
    }
    i++;
  }
  return i + 1;
}
// The top-level entries of an object literal's body: [{ key, value (its source) }], strings and brackets balanced.
function entriesOf(body) {
  const parts = []; let depth = 0, start = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '\'' || c === '"' || c === '`') { i = skipQuoted(body, i) - 1; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && !depth) { parts.push(body.slice(start, i)); start = i + 1; }
  }
  parts.push(body.slice(start));
  const out = [];
  for (const p of parts) {
    const m = /^\s*(?:(['"])(.*?)\1|([A-Za-z_$][\w$]*|-?\d+(?:\.\d+)?))\s*:\s*([\s\S]*?)\s*$/.exec(p.replace(/\/\/[^\n]*$/gm, ''));
    if (m) out.push({ key: m[2] ?? m[3], value: m[4] });
  }
  return out;
}
// One figma.kind('Figma name', { … }) call: { kind, figma, map (the entries of its object, when it has one) } or null.
function callOf(value) {
  const m = /^figma\.(enum|boolean|string|instance|slot|children|nestedProps|textContent)\(\s*(['"`])([^'"`]+)\2\s*(,?)/.exec(String(value).trim());
  if (!m) return null;
  const rest = String(value).trim().slice(m[0].length);
  return { kind: m[1], figma: m[3], map: m[4] && /^\s*\{/.test(rest) ? entriesOf(objectAt(rest, 0)) : null, body: m[4] && /^\s*\{/.test(rest) ? objectAt(rest, 0) : '' };
}
// What one classic prop says: its value (a figma call), each call inside another's values filling it, and the outer
// call deciding whether it is written: a boolean on true (on false: negated), an enum on the option it maps it under.
// A call that maps both ways to another call picks which one fills it: a condition whose direction is not one.
function classicReadings(code, value, conds = []) {
  const call = callOf(value);
  if (!call) return [];
  const inner = call.kind === 'nestedProps' ? [] : (call.map ?? []).filter((e) => callOf(e.value));
  if (!inner.length) {
    const values = call.kind === 'enum' ? valuesOf(call.body) : undefined;
    const flips = call.kind === 'boolean' && call.map && call.map.length && call.map.every((e) => (e.key === 'true' && e.value === 'false') || (e.key === 'false' && e.value === 'true'));
    return [{ figma: call.figma, code, kind: call.kind, role: 'value', ...(flips ? { negated: true } : {}), ...(values ? { values } : {}) }, ...conds];
  }
  const out = [];
  for (const e of inner) {
    const both = call.kind === 'boolean' && inner.length > 1;
    const cond = { figma: call.figma, code, kind: call.kind, role: 'condition', ...(both ? { unclear: true } : call.kind === 'boolean' ? (e.key === 'false' ? { negated: true } : {}) : { equals: e.key }) };
    out.push(...classicReadings(code, e.value, [...conds, cond]));
  }
  const seen = new Set();
  return out.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
}

// A property whose value is chosen by another (Position, whose Top is top-start, top or top-end by Alignment), in either
// form: what it is alone is written in its place (the shortest, which adds nothing), and what it is beside each choice of
// the other is kept. → { src, by: { Position: { figma: 'Alignment', values: { Top: { Start: 'top-start', … } } } } }
export function oneByAnother(text = '') {
  let src = String(text); const by = {};
  const call = /(?:\.getEnum|\bfigma\.enum)\(\s*(['"])([^'"]+)\1\s*,\s*(?=\{)/g;
  for (let m; (m = call.exec(src));) {
    const at = m.index + m[0].length, body = objectAt(src, at); let next = body;
    for (const { key, value } of entriesOf(body)) {
      const inner = /^[\w$.]*(?:\.getEnum|figma\.enum)\(\s*(['"])([^'"]+)\1\s*,\s*\{([^{}]*)\}\s*,?\s*\)$/.exec(value), values = inner && valuesOf(inner[3]);
      if (!values || Object.values(values).some((v) => /^(true|false)$/.test(v)) || (by[m[2]] && by[m[2]].figma !== inner[2])) continue;
      const alone = Object.values(values).sort((a, b) => a.length - b.length)[0];
      ((by[m[2]] ??= { figma: inner[2], values: {} }).values)[key] = values;
      next = next.replace(value, () => `'${alone}'`);
    }
    if (next !== body) { const open = src.indexOf('{', at); src = src.slice(0, open + 1) + next + src.slice(open + 1 + body.length); }
    call.lastIndex = at + 1;
  }
  return { src, by };
}
const chosenBy = (props, by) => props.map((p) => (p.role === 'value' && p.values && by[p.figma] && Object.keys(by[p.figma].values).every((k) => k in p.values) ? { ...p, by: by[p.figma] } : p));

// read(path): the code of a file it imports by a relative path (the functions its attributes are written with), or null.
export function parseConnectFile(text = '', file = '', { read = null } = {}) {
  const { src, by } = oneByAnother(text);
  const out = [];
  // The template form: one component a file, named by its header comments.
  if (/figma\.selectedInstance|figma\.currentLayer/.test(src) || (/\/\/\s*url\s*=/.test(src) && /figma\.(?:html|code|tsx|vue)\s*`/.test(src) && !/figma\.connect\(/.test(src))) {
    const url = /\/\/\s*url\s*=\s*(\S+)/.exec(src)?.[1] ?? null;
    const id = /\/\/\s*component\s*=\s*(\S+)/.exec(src)?.[1] ?? null;
    // Read as the code it is (code-connect-template.mjs): each property by the attribute it fills, and by those it
    // decides are written at all.
    const helpers = read ? [...src.matchAll(/(?:^|\n)\s*import\s[^'"]*?from\s*['"](\.[^'"]+)['"]/g)].map((m) => read(m[1]) ?? '').join('\n') : '';
    const { tag, props, parts } = readTemplateForm(src, id, helpers);
    // A markup attribute (hint-words) is the property the code declares (hintWords).
    for (const p of parts ?? []) if (p.code && /-/.test(p.code) && !/^(?:aria|data)-/.test(p.code)) p.attr = p.code;   // as the file writes it, for the code beside a drawing
    for (const p of [...props, ...(parts ?? [])]) if (p.code && !p.slot && /^[a-z][\w]*-/.test(p.code) && !/^(?:aria|data)-/.test(p.code)) p.code = p.code.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
    out.push({ file, nodeId: nodeIdOf(url), slug: slugOf(url), id, tag, props: chosenBy(props, by), ...(parts ? { parts: chosenBy(parts, by) } : {}) });
    return out;
  }
  // The classic form: figma.connect(Component, 'url', { props: { code: figma.kind('Figma', …) } }).
  for (const m of src.matchAll(/figma\.connect\(\s*([A-Za-z_$][\w$.]*)\s*,\s*(['"`])([^'"`]*)\2/g)) {
    const body = objectAt(src, m.index + m[0].length);
    const propsBody = objectAt(body, (/\bprops\s*:/.exec(body)?.index ?? -1) + 1);
    const props = [];
    for (const { key, value } of entriesOf(propsBody)) if (/^[A-Za-z_$][\w$]*$/.test(key)) props.push(...classicReadings(key, value));
    out.push({ file, nodeId: nodeIdOf(m[3]), slug: slugOf(m[3]), id: null, tag: m[1].split('.').pop(), props: chosenBy(props, by) });
  }
  return out;
}

// Every Code Connect file the project has (figma.config.json codeConnect.include, else any *.figma.* file).
export function codeConnectMaps(ROOT, { include = null } = {}) {
  const files = [];
  const walk = (d) => {
    let names; try { names = readdirSync(d); } catch { return; }
    for (const n of names) {
      if (SKIP.has(n) || n.startsWith('.')) continue;
      const p = join(d, n); let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p);
      else if (/\.figma\.(m?[jt]sx?|vue)$/i.test(n)) files.push(p);
    }
  };
  walk(ROOT);
  const want = (include ?? []).map((g) => new RegExp('^' + String(g).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '(?:.*/)?') + '$'));
  const out = [];
  for (const f of files) {
    const rel = relative(ROOT, f).split(/[\\/]+/).join('/');
    if (want.length && !want.some((re) => re.test(rel))) continue;
    let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
    const read = (spec) => { for (const end of ['', '.ts', '.js', '.mjs', '.tsx', '/index.ts', '/index.js']) { try { return readFileSync(join(dirname(f), spec + end), 'utf8'); } catch { /* the next spelling */ } } return null; };
    out.push(...parseConnectFile(text, rel, { read }));
  }
  return out;
}

// The map that connects a Figma component: by its node id, else by the name its URL carries.
export function codeConnectFor(maps = [], name, nodeId = null) {
  const id = nodeId ? String(nodeId).replace(/-/g, ':') : null;
  const linked = (id && maps.find((m) => m.nodeId === id)) || maps.find((m) => m.slug && m.slug === name);
  if (linked) return linked;
  // A copy of the file has ids of its own, so its link points nowhere here: the one component of the code named with
  // the same words, in any order (Shelf - Open is OpenShelf).
  const words = (x) => String(x ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
  const same = name ? maps.filter((m) => words(m.id ?? m.tag) === words(name)) : [];
  return same.length === 1 ? same[0] : null;
}

// Its file writes another component of the code than the one its pages draw (a dialog put together from parts, beside the
// dialog that takes it all itself): what it writes on a part (label, on DialogHeader) is the drawn one's own prop when
// that carries the component's name (dialogLabel). text: the source drawn, api: its props.
export function fitConnect(m, name, api, text = '') {
  if (!m?.parts?.length || !m.tag || new RegExp(`\\b${m.tag.replace(/[^\w$]/g, '')}\\b`).test(text)) return;
  const flat = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''), LIKE = { title: 'heading', heading: 'title' };
  const own = (code) => { const names = Object.keys(api?.props ?? {}); if (names.some((n) => flat(n) === flat(code))) return null; for (const w of [flat(code), LIKE[flat(code)]]) { const n = w && names.find((x) => flat(x) === flat(name) + w); if (n) return n; } return null; };
  const mine = m.parts.map((p) => ({ p, code: p.slot || p.event ? null : own(p.code) })).filter((x) => x.code); if (!mine.length) return;
  const said = new Set(mine.map((x) => x.p.figma));
  m.parts = m.parts.filter((p) => !mine.some((x) => x.p === p));
  m.props = [...m.props.filter((p) => p.code || !said.has(p.figma)), ...mine.map(({ p: { part: _, attr: __, ...p }, code }) => ({ ...p, code }))];
}

// The project's Code Connect files, asked by component: (name) → the map that connects it, or null. propsSnap: the
// component-props snapshot, whose nodeId says which Figma component each is.
export function codeConnectOf(ROOT, propsSnap = {}) {
  let include = null; try { include = JSON.parse(readFileSync(join(ROOT, 'figma.config.json'), 'utf8'))?.codeConnect?.include ?? null; } catch { /* none */ }
  const maps = codeConnectMaps(ROOT, { include });
  const of = (name) => codeConnectFor(maps, name, propsSnap[name]?.nodeId);
  of.fit = (name, api, text) => fitConnect(of(name), name, api, text);
  // What the file's example writes the same for every case (open, items={[…]}), for each prop the code declares.
  of.given = (name, api) => {
    const m = of(name); if (!m?.file || !m.tag) return {};
    let text; try { text = readFileSync(join(ROOT, m.file), 'utf8'); } catch { return {}; }
    return Object.fromEntries(Object.entries(literalProps(text, m.tag)).filter(([k]) => k in (api?.props ?? {}) && k !== 'id'));
  };
  return of;
}

// The attributes a component's example writes as they are: a word, a yes, a number, a list. Never code (a handler), nor
// what it reads from Figma. → { prop: value }
export function literalProps(text, tag) {
  const at = new RegExp(`<${String(tag).replace(/[^\w.-]/g, '')}(?=[\\s$/>])`).exec(text);
  if (!at) return {};
  const out = {};
  let i = at.index + at[0].length;
  const past = () => { let depth = 0; for (; i < text.length; i++) { if (text[i] === '{') depth++; else if (text[i] === '}' && !--depth) { i++; return; } } };
  while (i < text.length) {
    const rest = text.slice(i), gap = /^\s+/.exec(rest);
    if (gap) { i += gap[0].length; continue; }
    if (rest.startsWith('${')) { i++; past(); continue; }
    const m = /^([A-Za-z_][\w-]*)(\s*=\s*)?/.exec(rest);
    if (!m) break;
    i += m[0].length;
    if (!m[2]) { out[m[1]] = true; continue; }
    if (/['"]/.test(text[i])) { const end = text.indexOf(text[i], i + 1); if (end < 0) break; const v = text.slice(i + 1, end); if (!v.includes('${')) out[m[1]] = v; i = end + 1; continue; }
    if (text.startsWith('${', i)) { i++; past(); continue; }
    if (text[i] !== '{') break;
    const from = i + 1; past();
    const src = text.slice(from, i - 1).trim();
    if (src.includes('${') || src.includes('=>')) continue;
    const v = objectAfter(`args = { v: ${src} }`, /^args$/)?.v;
    if (v !== undefined) out[m[1]] = v;
  }
  return out;
}
