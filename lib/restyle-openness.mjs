// restyle-openness.mjs - how far each component lets a caller restyle it.
//
// A free input (a class name, a style object, a colour or a padding taken as text, every other prop passed on to the
// root) hands one of the system's design decisions to each place that uses the component, and those places use it. A
// closed input (one of a set of named options, on or off) keeps the decision in the system, and is also what lets a
// type check refuse a value nobody designed, which matters more as agents write the calls. This counts both per
// component, from its own code, in Vue, React, Angular and Web Components alike.
//
//   openness(api, { text, kept }) → { free: [{ prop, kind, why? }], closed: [prop], score, wide }
//     api:  the code's own props ({ [name]: { options, type, holds } })
//     text: the component's own file, for what it passes on (React's {...rest}, Vue's v-bind="$attrs")
//     kept: the free inputs the team says it needs, each with why (contract.authored.json → components[name].freeInputs:
//           { className: 'placed by the grid' }). A kept input is still counted, never warned about.
//     score: free inputs not kept, out of every input that is free or closed (0 to 1)
//     wide:  true when it accepts almost anything: at least two free inputs not kept, and no fewer than its closed ones
//
//   FREE_KINDS: class · style · value (a colour, a size, a space taken as text) · rest (every other prop passed on)
//   opennessLines(byComponent) → the run's lines: the library's count, and each component that accepts almost anything
//   opennessSeries(prev, now, at) → the count kept over time: one point a day, the library's and each component's
//
// Pure: nothing is read or written here.

const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const CLASS = /^(class|classname|classes|klass|.+class(name)?(es)?)$/i;
const STYLE = /^(style|styles|sx|css|.+style(s)?)$/i;
// A visual quality a caller sets by value: a colour, a size, a space, a corner, a shadow, a font.
const VALUE = /^(colou?r|background(colou?r)?|bg|fill|stroke|border(colou?r|width|radius)?|radius|rounded|corner(radius)?|padding\w*|margin\w*|gap|spacing|width|height|min(width|height)|max(width|height)|size|fontsize|fontweight|font(family)?|lineheight|shadow|elevation|opacity|z(index)?|textcolou?r|tint|accent)$/i;
// Every other prop handed on to the root: React's {...rest} or {...props} on an element, Vue's v-bind="$attrs".
const REST = /<[a-z][\w-]*\b[^>]*\{\s*\.\.\.(rest|props|other|others|restProps|attrs|htmlProps|domProps)\s*\}|v-bind\s*=\s*["']\$attrs["']/;

export const FREE_KINDS = ['class', 'style', 'value', 'rest'];

const closedProp = (e) => (Array.isArray(e?.options) && e.options.length > 1) || /^bool(ean)?$/i.test(String(e?.type ?? '').trim()) || typeof e?.default === 'boolean';
// Plain words count as a value here: a colour or a padding the code reads as text holds words, not content.
const openType = (e) => !Array.isArray(e?.options) && (!e?.holds || e.holds.kind === 'words') && /^(string|number|any|unknown|object|cssproperties|record<.*>|string\s*\|\s*number|number\s*\|\s*string)$/i.test(String(e?.type ?? 'string').replace(/\s+/g, ' ').trim());

export function openness(api = {}, { text = '', kept = {} } = {}) {
  const free = [], closed = [];
  const keptBy = new Map(Object.entries(kept ?? {}).map(([k, why]) => [key(k), String(why ?? '')]));
  for (const [prop, e] of Object.entries(api ?? {})) {
    let kind = null;
    if (CLASS.test(prop)) kind = 'class';
    else if (STYLE.test(prop) && !closedProp(e)) kind = 'style';
    else if (VALUE.test(prop) && openType(e)) kind = 'value';
    if (kind) { const why = keptBy.get(key(prop)); free.push({ prop, kind, ...(why ? { why } : {}) }); continue; }
    if (closedProp(e)) closed.push(prop);
  }
  if (REST.test(String(text ?? ''))) { const why = keptBy.get('rest'); free.push({ prop: '...rest', kind: 'rest', ...(why ? { why } : {}) }); }
  const loose = free.filter((f) => !f.why).length;
  const all = free.length + closed.length;
  return { free, closed, score: all ? Math.round((loose / all) * 100) / 100 : 0, wide: loose >= 2 && loose >= closed.length };
}

const said = (f) => `${f.prop} (${f.kind === 'value' ? 'a value as text' : f.kind === 'rest' ? 'every other prop passed on' : f.kind})`;

// byComponent: [[name, openness]] → the run's lines.
export function opennessLines(byComponent = [], { max = 10 } = {}) {
  const withFree = byComponent.filter(([, o]) => o?.free?.length);
  if (!withFree.length) return [];
  const freeN = withFree.reduce((n, [, o]) => n + o.free.length, 0), keptN = withFree.reduce((n, [, o]) => n + o.free.filter((f) => f.why).length, 0);
  const wide = byComponent.filter(([, o]) => o?.wide).sort((a, b) => b[1].score - a[1].score);
  const lines = [`🎨 Open to restyling: ${freeN} free input${freeN === 1 ? '' : 's'} on ${withFree.length} of ${byComponent.length} component${byComponent.length === 1 ? '' : 's'}${keptN ? `, ${keptN} of them kept with a reason` : ''}. Each hands a design decision to every place that uses it.`];
  if (wide.length) {
    lines.push(`   ${wide.length} accept${wide.length === 1 ? 's' : ''} almost anything: more free inputs than named options.`);
    for (const [name, o] of wide.slice(0, max)) lines.push(`     ${name}: ${o.free.filter((f) => !f.why).map(said).join(' · ')}, against ${o.closed.length} closed`);
    if (wide.length > max) lines.push(`     … and ${wide.length - max} more.`);
    lines.push('   A free input the component needs is kept with its reason in contract.authored.json (freeInputs).');
  }
  return lines;
}

// One point a day, the latest last, at most a year of them: the library's free and closed inputs and each component's
// free ones, so the count is seen moving over time.
export function opennessSeries(prev = null, byComponent = [], at = new Date().toISOString()) {
  const day = String(at).slice(0, 10);
  const point = { day, free: 0, closed: 0, components: {} };
  for (const [name, o] of byComponent) {
    point.free += o?.free?.length ?? 0; point.closed += o?.closed?.length ?? 0;
    if (o?.free?.length) point.components[name] = o.free.length;
  }
  const points = (Array.isArray(prev?.points) ? prev.points : []).filter((p) => p?.day !== day);
  points.push(point);
  return { points: points.slice(-366) };
}
