// @ts-check
// figma-capture.mjs - Figma read in chunks the engine checks, by the Figma tool of the agent's session or by
// figma-cli: the variables, text styles and effect styles, turned into the vars snapshot here with the capture
// recipe's own scripts; and the components, put together in Figma with the recipes' own functions and merged here into
// the five files the gates read about them (structure, props, raw values, state tokens, state bindings).
//
// Through the Figma tool every answer is capped (20,480 bytes), and copying each value into the snapshot by hand takes
// hours on a large file. So the engine writes a read-only script for one chunk (--capture-script vars N, or
// components N). Each answer carries a checksum computed in Figma over what it holds; the agent saves it as it came.
// --capture-import verifies each saved answer against its checksum, says which chunks are missing or changed, and
// once all are there writes the snapshots. For the variables it runs the recipe's own scripts (cookbook/refresh-figma.md,
// Steps 1a, 1b-single, 1b-motion-effects and 1f) on what Figma returned, so the result is the one a capture through
// the Figma tool gives. On a refresh only the checksums are asked (--capture-script vars sums, components sums) and
// only the chunks that changed are read again. figma-cli runs the same scripts itself (`figma-cli eval`), so both
// readers give the same snapshots. No script switches Figma's page: each loads the pages it reads where they are.
//
// Every answer passes through the agent twice (read from Figma, then saved as it came), so each one is compact and
// near the cap: a variable is a short positional record, a colour its hex, a 32-bit float the shortest decimal that
// reads back to it, and a component's facts carry each string once. Here they are decoded back into what Figma holds,
// so the recipes' functions run on the same objects and the snapshots are the ones the full form gives. Answers saved
// in the form before (an `items` list) still read.
//
// The variables' chunk boundaries follow their items (a boundary after an item whose id hashes to it, or, when the
// next item would pass the budget, after the last item in the chunk whose id hashes to a weaker one), so a variable
// added or changed moves only the chunk it is in. Chunks are matched by checksum, not by number: a chunk saved before
// under another number is used as it is. The components are kept by component id throughout (below).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { KEEPS } from './capture-waits.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tmpdir, homedir } from 'node:os';
import { inflateRawSync } from 'node:zlib';
import { OUT_DIR } from './names.mjs';
import { buildStamp, mayWrite } from './stamp.mjs';
import { isUnread } from './dtcg.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));   // the engine's folder: its modules are in lib/
// Bytes of one chunk's payload. With the answer's wrapper an answer stays near 19,000 bytes, under the Figma tool's
// 20,480 and figma-cli's 20,000.
export const BUDGET = 18600;
export const captureDir = (ROOT) => join(ROOT, OUT_DIR, 'figma-capture');
// The variables' boundaries: after an item whose id hashes to STRONG, or, when the chunk is full, after the last one
// whose id hashes to WEAK (once the chunk is half full).
export const STRONG = 1024, WEAK = 16;

// cyrb53: the same 53-bit hash in Figma and here (a checksum, not a secret). → 14 hex digits.
export const HASH_SRC = `function cyrb53(str){let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<str.length;i++){const ch=str.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677);}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return (4294967296*(2097151&h2)+(h1>>>0)).toString(16).padStart(14,'0');}`;
// eslint-disable-next-line no-new-func
export const cyrb53 = new Function(`${HASH_SRC}; return cyrb53;`)();
const BYTES_SRC = 'const bytes=(s)=>{let n=0;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);n+=c<0x80?1:c<0x800?2:(c>=0xd800&&c<0xdc00)?(i++,4):3;}return n;};';

// The compact form, the same in Figma and here. N: a number Figma stores as a 32-bit float (1.2000000476837158) travels
// as '~' and the shortest decimal that reads back to it ('~1.2'); E: N throughout a value, a string that starts with ~
// given one more; sid: a variable's id without 'VariableID:' (one without it starts with =).
export const CODEC_SRC = `const N=(x)=>{if(typeof x!=='number'||Number.isInteger(x)||Math.fround(x)!==x)return x;for(let p=1;p<10;p++){const y=+x.toPrecision(p);if(y===x)return x;if(Math.fround(y)===x)return '~'+y;}return x;};
const E=(x)=>typeof x==='number'?N(x):typeof x==='string'?(x[0]==='~'?'~'+x:x):Array.isArray(x)?x.map(E):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,E(v)])):x;
const sid=(id)=>String(id).startsWith('VariableID:')?String(id).slice(11):'='+id;`;
// eslint-disable-next-line no-new-func
export const { E: encodeValue } = new Function(`${CODEC_SRC}; return { E };`)();
// What E wrote, back.
export function decodeValue(x) {
  if (typeof x === 'string') return x[0] !== '~' ? x : x[1] === '~' ? x.slice(1) : Math.fround(Number(x.slice(1)));
  if (Array.isArray(x)) return x.map(decodeValue);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, decodeValue(v)]));
  return x;
}
const fullId = (s) => (String(s).startsWith('=') ? String(s).slice(1) : `VariableID:${s}`);
// A variable's scopes travel as their place here (0 alone: every scope).
export const SCOPES = ['ALL_SCOPES', 'TEXT_CONTENT', 'CORNER_RADIUS', 'WIDTH_HEIGHT', 'GAP', 'ALL_FILLS', 'FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'STROKE_FLOAT',
  'EFFECT_FLOAT', 'EFFECT_COLOR', 'OPACITY', 'FONT_FAMILY', 'FONT_STYLE', 'FONT_WEIGHT', 'FONT_SIZE', 'LINE_HEIGHT', 'LETTER_SPACING', 'PARAGRAPH_SPACING', 'PARAGRAPH_INDENT', 'FONT_VARIATIONS', 'TRANSFORM'];
const TYPES = ['COLOR', 'FLOAT', 'STRING', 'BOOLEAN'];

// The script for chunk N ('sums' for the checksums alone), to run unchanged in Figma. Read only.
// A chunk is d = { c: collections, v: variables, t: text styles, e: effect styles } (a kind it has none of left out):
// - collection: [id, name, [[modeId, name], …]]
// - variable: [id (sid), characters its name shares with the variable before it in the chunk, the rest of its name,
//   type (0 colour, 1 number, 2 string, 3 boolean; 4 more for a library's), its collection (its place, or its id when
//   the file does not hold it), values, scopes (left out: every scope), description (left out: none)]. values: one
//   value when every mode has it, else one per mode in the collection's order, else { m: [[mode (its place, or its
//   id), value], …] }. A value: a colour's hex (#rrggbb, with alpha below 1), { a: sid } an alias, { c, o } a colour
//   with its own opacity, { x } anything else, else the value (E).
// - text style: [id, name, fontSize, fontName, lineHeight, letterSpacing, paragraphSpacing, textCase,
//   boundVariables (each field's variable as a sid), description, textDecoration (left out: none; an underline or a
//   strike through, with the description written empty before it)]; effect style: [id, name, effects].
/** @param {number | 'sums'} [chunk] @param {number} [budget] */
export function varsScript(chunk = 0, budget = BUDGET) {
  const which = chunk === 'sums' ? "'sums'" : String(Number(chunk) || 0);
  return `// rms-design-system-engine: Figma's variables, text styles and effect styles, chunk ${chunk === 'sums' ? 'checksums' : chunk}. Read only: it changes nothing in Figma.
const CHUNK=${which}, BUDGET=${budget}, STRONG=${STRONG}, WEAK=${WEAK}, SC=${JSON.stringify(SCOPES)};
${HASH_SRC}
${BYTES_SRC}
${CODEC_SRC}
const collections=await figma.variables.getLocalVariableCollectionsAsync();
const idToVar={},order=[];
for(const c of collections)for(const id of c.variableIds){const v=await figma.variables.getVariableByIdAsync(id);if(v&&!idToVar[id]){idToVar[id]=v;order.push(id);}}
// Every variable a text style binds that the file does not hold (a library's), so a bound value resolves.
const textStyles=await figma.getLocalTextStylesAsync();
for(const st of textStyles)for(const a of Object.values(st.boundVariables||{}))for(const x of [].concat(a)){if(!x||!x.id||idToVar[x.id])continue;const t=await figma.variables.getVariableByIdAsync(x.id);if(t){idToVar[x.id]=t;order.push(x.id);}}
// Every alias target the file does not hold (a library's variable), so a token that points at one resolves.
const tried={};for(let added=1;added;){added=0;for(const id of [...order]){for(const val of Object.values(idToVar[id].valuesByMode))for(const a of [val,val&&val.color,val&&val.opacity]){if(!a||a.type!=='VARIABLE_ALIAS'||idToVar[a.id]||tried[a.id])continue;tried[a.id]=1;const t=await figma.variables.getVariableByIdAsync(a.id);if(t){idToVar[a.id]=t;order.push(a.id);added++;}}}}
// Compact records (figma-capture.mjs reads them back).
const T={COLOR:0,FLOAT:1,STRING:2,BOOLEAN:3},colAt=new Map(collections.map((c,i)=>[c.id,i]));
const unit=(x)=>typeof x==='number'&&x>=0&&x<=1;
const hex=(c)=>{const h=[c.r,c.g,c.b].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');const a=c.a===undefined?1:c.a;return '#'+h+(a>=1?'':Math.round(a*255).toString(16).padStart(2,'0'));};
const V=(x,t)=>{if(x==null)return null;if(typeof x!=='object')return E(x);const ks=Object.keys(x);
if(x.type==='VARIABLE_ALIAS'&&ks.length===2)return {a:sid(x.id)};
if(t==='COLOR'&&ks.every(k=>/^[rgba]$/.test(k)&&unit(x[k]))&&['r','g','b'].every(k=>k in x))return hex(x);
if(t==='COLOR'&&'color' in x&&ks.every(k=>k==='color'||k==='opacity'))return 'opacity' in x?{c:V(x.color,t),o:E(x.opacity)}:{c:V(x.color,t)};
return {x:E(x)};};
const vals=(v)=>{const c=collections[colAt.get(v.variableCollectionId)],ms=c?c.modes.map(m=>m.modeId):[],ks=Object.keys(v.valuesByMode),t=v.resolvedType;
if(c&&ks.length===ms.length&&ks.every((k,i)=>k===ms[i])){const e=ks.map(k=>V(v.valuesByMode[k],t)),j=e.map(x=>JSON.stringify(x));return j.every(x=>x===j[0])?e[0]:e;}
return {m:ks.map(k=>[ms.includes(k)?ms.indexOf(k):k,V(v.valuesByMode[k],t)])};};
const scopes=(s)=>s.length===1&&s[0]==='ALL_SCOPES'?0:s.map(x=>SC.includes(x)?SC.indexOf(x):x);
const BV=(x)=>x&&x.type==='VARIABLE_ALIAS'?sid(x.id):Array.isArray(x)?x.map(BV):{x:E(x)};
const items=[];
for(const c of collections)items.push({k:'c',id:c.id,r:()=>[c.id,c.name,c.modes.map(m=>[m.modeId,m.name])]});
for(const id of order){const v=idToVar[id];items.push({k:'v',id,name:v.name,r:(prev)=>{let s=0;const n=v.name;while(s<n.length&&s<prev.length&&n[s]===prev[s])s++;
const t=v.resolvedType in T?T[v.resolvedType]+(v.remote?4:0):(v.remote?'!':'')+v.resolvedType,c=colAt.has(v.variableCollectionId)?colAt.get(v.variableCollectionId):v.variableCollectionId;
const r=[sid(v.id),s,n.slice(s),t,c,vals(v)],sc=scopes([...(v.scopes||[])]),d=v.description||'';if(d)r.push(sc,d);else if(sc!==0)r.push(sc);return r;}});}
// A text style with the variables it binds (boundVariables: the field and the variable), its family in fontName.
for(const st of textStyles)items.push({k:'t',id:st.id,r:()=>{const r=[st.id,st.name,E(st.fontSize),E(st.fontName),E(st.lineHeight),E(st.letterSpacing),E(st.paragraphSpacing),E(st.textCase),Object.fromEntries(Object.entries(st.boundVariables||{}).map(([k,x])=>[k,BV(x)]))];const td=st.textDecoration&&st.textDecoration!=='NONE'?st.textDecoration:'';if(td)r.push(st.description||'',td);else if(st.description)r.push(st.description);return r;}});
for(const st of await figma.getLocalEffectStylesAsync())items.push({k:'e',id:st.id,r:()=>[st.id,st.name,E(st.effects)]});
// Chunks: a boundary after an item whose id hashes to STRONG; when the next item would pass the budget, after the last
// one that hashes to WEAK (in the chunk's second half), else before that item.
const hs=items.map(it=>parseInt(cyrb53(it.id).slice(-6),16)),chunks=[];
for(let i=0;i<items.length;){const recs=[];let size=32,prev='',cut=0,full=false,j=i;
for(;j<items.length;j++){const it=items[j],r=it.r(prev),b=bytes(JSON.stringify(r))+1;if(recs.length&&size+b>BUDGET){full=true;break;}
recs.push([it.k,r]);size+=b;if(it.k==='v')prev=it.name;if(hs[j]%STRONG===0){j++;break;}if(hs[j]%WEAK===0&&size>=BUDGET/2)cut=recs.length;}
if(full&&cut){recs.length=cut;j=i+cut;}
const d={};for(const [k,r] of recs)(d[k]=d[k]||[]).push(r);chunks.push(d);i=j;}
const sums=chunks.map(d=>cyrb53(JSON.stringify(d)));
if(CHUNK==='sums')return {capture:'vars',v:2,of:chunks.length,sums};
if(CHUNK>=chunks.length)return {capture:'vars',v:2,chunk:CHUNK,of:chunks.length,sums,error:'no such chunk'};
return {capture:'vars',v:2,chunk:CHUNK,of:chunks.length,sums,sum:sums[CHUNK],d:chunks[CHUNK]};
`;
}

// A value of a variable, back from its compact form. A hex colour is { r, g, b, a } (an alpha of ff below 1 reads
// back as 0.999, which the recipe's toHex writes as ff again).
function valueBack(x, type) {
  if (x == null) return null;
  if (typeof x === 'string' && type === 'COLOR') {
    const b = (i) => parseInt(x.slice(i, i + 2), 16) / 255;
    return { r: b(1), g: b(3), b: b(5), a: x.length > 7 ? (x.slice(7, 9) === 'ff' ? 0.999 : b(7)) : 1 };
  }
  if (typeof x === 'object' && !Array.isArray(x)) {
    if ('a' in x) return { type: 'VARIABLE_ALIAS', id: fullId(x.a) };
    if ('c' in x) return 'o' in x ? { color: valueBack(x.c, type), opacity: decodeValue(x.o) } : { color: valueBack(x.c, type) };
    if ('x' in x) return decodeValue(x.x);
  }
  return decodeValue(x);
}
const boundBack = (x) => (typeof x === 'string' ? { type: 'VARIABLE_ALIAS', id: fullId(x) } : Array.isArray(x) ? x.map(boundBack) : decodeValue(x?.x));
const defined = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x != null));

// The chunks' records (in the order of the checksums), back as the items the recipe's scripts read: { k: 'collection'
// | 'var' | 'text' | 'effect', id, v } with v shaped as Figma's own (valuesByMode, boundVariables, effects).
export function varsItems(ds) {
  const cols = ds.flatMap((d) => d.c ?? []).map(([id, name, modes]) => ({ id, name, modes: modes.map(([modeId, n]) => ({ modeId, name: n })) }));
  const items = cols.map((c) => ({ k: 'collection', id: c.id, v: c }));
  for (const d of ds) {
    let prev = '';
    for (const [s, shared, rest, tc, cx, vals, sc = 0, description = ''] of d.v ?? []) {
      const name = prev.slice(0, shared) + rest; prev = name;
      const remote = typeof tc === 'number' ? tc >= 4 : String(tc).startsWith('!');
      const resolvedType = typeof tc === 'number' ? TYPES[tc % 4] : String(tc).replace(/^!/, '');
      const col = typeof cx === 'number' ? cols[cx] : null, ms = col ? col.modes.map((m) => m.modeId) : [];
      const valuesByMode = vals && typeof vals === 'object' && !Array.isArray(vals) && 'm' in vals
        ? Object.fromEntries(vals.m.map(([m, x]) => [typeof m === 'number' ? ms[m] : m, valueBack(x, resolvedType)]))
        : Object.fromEntries(ms.map((m, i) => [m, valueBack(Array.isArray(vals) ? vals[i] : vals, resolvedType)]));
      const id = fullId(s);
      items.push({ k: 'var', id, v: { id, name, resolvedType, variableCollectionId: col ? col.id : cx, valuesByMode, scopes: sc === 0 ? ['ALL_SCOPES'] : sc.map((x) => (typeof x === 'number' ? SCOPES[x] : x)), description, remote } });
    }
  }
  for (const d of ds) for (const [id, name, fontSize, fontName, lineHeight, letterSpacing, paragraphSpacing, textCase, bound, description = '', textDecoration] of d.t ?? []) {
    const v = defined({ id, name, fontSize: decodeValue(fontSize), fontName: decodeValue(fontName), lineHeight: decodeValue(lineHeight), letterSpacing: decodeValue(letterSpacing), paragraphSpacing: decodeValue(paragraphSpacing), textCase: decodeValue(textCase), textDecoration });
    items.push({ k: 'text', id, v: { ...v, boundVariables: Object.fromEntries(Object.entries(bound ?? {}).map(([k, x]) => [k, boundBack(x)])), description } });
  }
  for (const d of ds) for (const [id, name, effects] of d.e ?? []) items.push({ k: 'effect', id, v: { id, name, effects: decodeValue(effects) } });
  return items;
}

// A saved answer: the tool's text as it came (a JSON object, or the JSON inside the text the tool wrapped it in).
export function parseAnswer(text) {
  const t = String(text).trim();
  try { return JSON.parse(t); } catch { /* wrapped */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* not JSON */ } }
  return null;
}

// The saved answers of a capture in dir. → { sums (the latest list), of, chunks: Map(sum → the chunk's compact
// records d, or its items in the form before), bad: [file: why], missing: [chunk numbers to read again], stale: [files
// no longer in the list], older: [files in the form before that the latest checksums leave out] }
export function readCapture(dir, kind = 'vars') {
  const out = { sums: null, of: 0, v: 1, plan: null, chunks: new Map(), bad: [], missing: [], stale: [], changed: [], older: [], files: new Map() };
  if (!existsSync(dir)) return out;
  let latest = -Infinity;
  const read = new Map();   // sum → { chunk, at, v }
  for (const f of readdirSync(dir).filter((x) => x.startsWith(`${kind}-`) && x.endsWith('.json'))) {
    const p = join(dir, f), a = parseAnswer(readFileSync(p, 'utf8'));
    if (!a || a.capture !== kind) { out.bad.push(`${f}: not an answer of the ${kind} capture script`); continue; }
    if (a.error) { out.bad.push(`${f}: ${a.error}`); continue; }
    const at = statSync(p).mtimeMs;
    if (Array.isArray(a.sums) && at > latest) { latest = at; out.sums = a.sums; out.of = a.of; out.v = a.v ?? 1; out.plan = a.plan ?? null; }
    const body = a.d ?? a.items;
    if (!body || typeof body !== 'object') continue;
    const sum = cyrb53(JSON.stringify(body));
    if (sum !== a.sum) { out.bad.push(`${f}: its checksum does not match what it holds (changed or cut while it was saved)`); continue; }
    out.chunks.set(sum, body); out.files.set(sum, f); read.set(sum, { chunk: a.chunk, at, v: a.v ?? 1 });
  }
  if (out.sums) {
    out.missing = out.sums.map((s, i) => (out.chunks.has(s) ? null : i)).filter((i) => i != null);
    out.stale = [...out.files].filter(([s]) => !out.sums.includes(s)).map(([, f]) => f);
    out.older = [...out.files].filter(([s]) => !out.sums.includes(s) && read.get(s).v !== out.v).map(([, f]) => f);
    // A chunk read after the checksums that no longer matches them: Figma changed in between.
    out.changed = [...read].filter(([s, r]) => !out.sums.includes(s) && r.at >= latest && out.missing.includes(r.chunk)).map(([, r]) => r.chunk);
  }
  return out;
}

// A Figma stand-in made of what the chunks hold, for the recipe's scripts to run on.
export function standInFigma(items) {
  const cols = [], byCol = new Map(), vars = {}, texts = [], effects = [];
  for (const it of items) if (it.k === 'collection') { const c = { ...it.v, variableIds: [] }; cols.push(c); byCol.set(c.id, c); }
  for (const it of items) {
    if (it.k === 'var') { vars[it.v.id] = it.v; const c = byCol.get(it.v.variableCollectionId); if (c && !it.v.remote) c.variableIds.push(it.v.id); }
    else if (it.k === 'text') texts.push(it.v);
    else if (it.k === 'effect') effects.push(it.v);
  }
  const local = () => cols.flatMap((c) => c.variableIds.map((id) => vars[id]));
  return {
    variables: {
      getLocalVariableCollectionsAsync: async () => cols,
      getVariableByIdAsync: async (id) => vars[id] ?? null,
      getVariableCollectionByIdAsync: async (id) => byCol.get(id) ?? null,
      getLocalVariablesAsync: async () => local(),
    },
    getLocalTextStylesAsync: async () => texts,
    getLocalEffectStylesAsync: async () => effects,
  };
}

// The recipe's own scripts, as use_figma runs them, with ds-config.json's values filled in where the recipe says to.
const FENCE = '`'.repeat(3);
export function recipeScripts(engineDir = ENGINE) {
  const md = readFileSync(join(engineDir, 'cookbook', 'refresh-figma.md'), 'utf8');
  const after = (heading) => md.split(heading)[1].split(FENCE + 'js\n')[1].split(FENCE)[0];
  const blocks = [...md.matchAll(new RegExp(FENCE + 'js\\n([\\s\\S]*?)' + FENCE, 'g'))].map((m) => m[1]);
  return {
    probe: after('### Step 1a - Probe'),
    single: after('### Step 1b-single'),
    motion: blocks.find((b) => b.includes('MOTION_COLLECTION')),
    scopes: after('### Step 1f - Variable scopes'),
  };
}
const q = (v) => (v == null ? 'null' : JSON.stringify(v));
function fill(script, cfg, collectionNames) {
  const f = cfg.figma ?? {};
  const motion = f.motionCollection ?? collectionNames.find((n) => /motion|animation/i.test(n)) ?? null;
  const subs = [
    [/(let|const)\s+COLOR_COLLECTION\s*=\s*'[^']*'/, (m, k) => `${k} COLOR_COLLECTION=${q(f.colorCollection ?? 'Theme')}`],
    [/const\s+SIZING_COLLECTION\s*=\s*'[^']*'/, () => `const SIZING_COLLECTION=${q(f.sizingCollection ?? null)}`],
    [/const\s+PRIMITIVE_PREFIX\s*=\s*'[^']*'/, () => `const PRIMITIVE_PREFIX=${q(f.primitivePrefix ?? 'primitives/')}`],
    [/let\s+MODES\s*=\s*\[[^\]]*\]/, () => `let MODES=${JSON.stringify((f.modes ?? []).map((m) => ({ name: m.name, snapshotKey: m.snapshotKey })))}`],
    [/const\s+COLLECTIONS\s*=\s*\[\]/, () => `const COLLECTIONS=${JSON.stringify(f.collections ?? [])}`],
    [/const\s+MOTION_COLLECTION\s*=\s*'[^']*'/, () => `const MOTION_COLLECTION=${q(motion ?? '\u0000none')}`],
    [/const\s+BATCH_START\s*=\s*0,\s*BATCH_END\s*=\s*\d+/, () => 'const BATCH_START=0, BATCH_END=1e9'],
  ];
  let s = script;
  for (const [re, to] of subs) s = s.replace(re, to);
  return s;
}
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
export async function runRecipe(script, figma) { return new AsyncFunction('figma', script)(figma); }

// The vars snapshot from the chunks' items, with the recipe's scripts. → the snapshot's keys (no stamp, no _updated).
export async function varsFromItems(items, cfg = {}, { engineDir = ENGINE } = {}) {
  const S = recipeScripts(engineDir);
  const names = items.filter((i) => i.k === 'collection').map((i) => i.v.name);
  const run = (k) => runRecipe(fill(S[k], cfg, names), standInFigma(items));
  const hasColour = items.some((i) => i.k === 'var' && i.v.resolvedType === 'COLOR' && !i.v.remote);
  const single = hasColour ? await run('single') : {};
  const probe = hasColour ? await run('probe') : { brokenAliases: [] };
  const motion = await run('motion');
  const scopes = await run('scopes');
  // Each variable's own description (tokenMeta), as the recipe asks: @deprecated in it marks the token deprecated.
  const tokenMeta = {};
  for (const i of items) if (i.k === 'var' && !i.v.remote && String(i.v.description ?? '').trim()) tokenMeta[i.v.name] = { description: i.v.description.trim(), deprecated: /@deprecated/i.test(i.v.description) };
  // Each text style's own description (textStyleMeta, by its name), read the same way: a text style is a token too.
  const textStyleMeta = {};
  for (const i of items) if (i.k === 'text' && String(i.v.description ?? '').trim()) textStyleMeta[i.v.name] = { description: i.v.description.trim(), deprecated: /@deprecated/i.test(i.v.description) };
  // Each local variable's and text style's id, by its name. Figma keeps an id when a token is renamed, so whatever
  // follows the system by it (the DSDS view's uuid, contract-dsds.mjs) tells a rename from a token removed and another
  // added.
  const tokenIds = {}, textStyleIds = {};
  for (const i of items) if (i.k === 'var' && !i.v.remote && i.v.id) tokenIds[i.v.name] = i.v.id;
  // A text style by the key the recipe gives it in typography (its name trimmed, in lower case), so the two line up.
  for (const i of items) if (i.k === 'text' && i.v.id) textStyleIds[String(i.v.name).trim().toLowerCase()] = i.v.id;
  // The primitives as Figma has them in each colour mode (the ramp the tokens point at), each link followed.
  const primitives = primitivesFromItems(items, cfg);
  const figmaTokens = tokensFromItems(items);
  return {
    ...(figmaTokens.tokens.length ? { figmaTokens } : {}),
    ...single,
    ...(Object.values(primitives).some((m) => Object.keys(m).length) ? { primitives } : {}),
    brokenAliases: probe.brokenAliases ?? [],
    ...(Object.keys(motion.motion ?? {}).length ? { motion: motion.motion } : {}),
    ...(Object.keys(motion.effects ?? {}).length ? { effects: motion.effects } : {}),
    variableScopes: scopes.scopes ?? {},
    ...(Object.keys(tokenMeta).length ? { tokenMeta } : {}),
    ...(Object.keys(textStyleMeta).length ? { textStyleMeta } : {}),
    ...(Object.keys(tokenIds).length ? { tokenIds } : {}),
    ...(Object.keys(textStyleIds).length ? { textStyleIds } : {}),
  };
}

// Every token as Figma keeps it, for the control center's Tokens page: Figma's collections (each with its modes, in order),
// and each token's collection, kind, scopes, description, its value in each mode of its collection (an alias followed to
// the value it ends at) and, in a mode where it points at another token, that token's name. Nothing guessed.
// → { collections: [{ name, modes: [name] }], tokens: [{ name, collection, kind, scopes?, description?, values: { mode: value }, aliases?: { mode: name } }] }
// A motion value as CSS writes it: Figma's easing ({ easingFunctionCubicBezier: { x1, y1, x2, y2 } }, or the curve itself)
// as cubic-bezier(…), a timing (seconds) as milliseconds. Anything else: null.
export function motionValue(v, kind = null) {
  if (typeof v === 'number' && kind === 'TIMING') return Math.round(v * 1000) + 'ms';
  const b = v && typeof v === 'object' ? (v.easingFunctionCubicBezier ?? v.cubicBezier ?? v) : null;
  if (b && ['x1', 'y1', 'x2', 'y2'].every((k) => typeof b[k] === 'number')) return `cubic-bezier(${[b.x1, b.y1, b.x2, b.y2].map((n) => Math.round(n * 100) / 100).join(', ')})`;
  if (v && typeof v === 'object' && /LINEAR/i.test(v.type ?? '')) return 'linear';
  return null;
}
// A number Figma keeps with no unit, known by the variable's name, since Figma has no scope for a count: a grid's
// columns, a z-index, a layer, an order, a ratio, a flex factor. Its last segment is, or ends with, one of those words
// (grid/columns, elevation/z-index, grid/column-count; never layout/column-gap). The capture recipe
// (cookbook/refresh-figma.md) and figma-cli-import.mjs use this same pattern, so a 12 stays 12 and never becomes 12px.
export const COUNT_NAME = /(^|[/\s_-])(columns?|cols?|count|z-?index|layers?|order|ratio|flex|grow|shrink)$/i;

export function tokensFromItems(items = []) {
  const cols = items.filter((i) => i.k === 'collection').map((i) => i.v);
  const colById = new Map(cols.map((c) => [c.id, c]));
  const vars = items.filter((i) => i.k === 'var' && !i.v.remote).map((i) => i.v);
  const byId = new Map(items.filter((i) => i.k === 'var').map((i) => [i.v.id, i.v]));
  const hex = (c) => { const h = (n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0'); return '#' + h(c.r) + h(c.g) + h(c.b) + (c.a != null && c.a < 0.995 ? h(c.a) : ''); };
  const shown = (v, kind, scopes, name = '') => {
    if (v == null) return null;
    if (kind === 'COLOR' && typeof v === 'object') return ['r', 'g', 'b'].every((k) => typeof v[k] === 'number') ? hex(v) : null;   // a shape it cannot read: no value, never one made up
    // Motion: an easing as CSS writes it, a time in milliseconds (Figma keeps seconds).
    if (typeof v === 'object') return motionValue(v) ?? JSON.stringify(v);
    if (kind === 'TIMING' && typeof v === 'number') return motionValue(v, kind);
    if (kind === 'FLOAT' && typeof v === 'number') {
      const n = Math.round(v * 1000) / 1000;
      return (scopes ?? []).some((s) => /OPACITY/.test(s)) ? n + '%' : (scopes ?? []).some((s) => /FONT_WEIGHT|FONT_VARIATIONS/.test(s)) || COUNT_NAME.test(name) ? String(n) : n + 'px';
    }
    return String(v);
  };
  // A mode of the token's own collection by name, else its first: an alias into another collection reads it there.
  const modeOf = (c, name) => (c?.modes ?? []).find((m) => m.name === name) ?? (c?.modes ?? [])[0];
  // What a variable holds in a mode. One of a library names a collection this file does not list, so its modes have no
  // names here: its value is the one of its default mode, the first, as Figma itself draws it.
  const heldBy = (v, modeName) => { const c = colById.get(v.variableCollectionId), m = modeOf(c, modeName); return m ? v.valuesByMode?.[m.modeId] : c ? undefined : Object.values(v.valuesByMode ?? {})[0]; };
  const resolve = (v, modeName) => {
    let cur = v, alias = null;
    for (let step = 0; cur && step < 12; step++) {
      const x = heldBy(cur, modeName);
      if (x && typeof x === 'object' && x.type === 'VARIABLE_ALIAS') { const t = byId.get(x.id); if (step === 0) alias = t?.name ?? null; cur = t; continue; }
      // A colour with its own opacity (Figma's composed colour): its colour, an alias or not, drawn at that opacity.
      if (isComposed(x)) {
        if (step === 0 && x.color?.type === 'VARIABLE_ALIAS') alias = byId.get(x.color.id)?.name ?? null;
        const c = composedColour(x, modeName, byId, heldBy);
        return { value: c ? shown(c, 'COLOR', cur.scopes, v.name) : null, alias };
      }
      return { value: shown(x, cur.resolvedType, cur.scopes, v.name), alias };
    }
    return { value: null, alias };
  };
  const tokens = vars.map((v) => {
    const c = colById.get(v.variableCollectionId), values = {}, aliases = {};
    for (const m of c?.modes ?? []) { const r = resolve(v, m.name); values[m.name] = r.value; if (r.alias) aliases[m.name] = r.alias; }
    return { name: v.name, collection: c?.name ?? null, kind: v.resolvedType, ...((v.scopes ?? []).length && !(v.scopes.length === 1 && v.scopes[0] === 'ALL_SCOPES') ? { scopes: v.scopes } : {}), ...(String(v.description ?? '').trim() ? { description: v.description.trim() } : {}), values, ...(Object.keys(aliases).length ? { aliases } : {}) };
  });
  return { collections: cols.map((c) => ({ name: c.name, modes: (c.modes ?? []).map((m) => m.name) })), tokens };
}

// A token's value in a mode as a vars snapshot keeps it. A snapshot saved before a colour with an opacity of its own was
// read (a scrim at 88%) has #NaNNaNNaN for it in figmaTokens, and the colour itself in its colour map, read apart: that
// one is taken, so nothing has to be read from Figma again. Neither: null, never a value that is none.
const modeKey = (m) => String(m).toLowerCase().replace(/[^a-z0-9]+/g, '-');
export function keptValue(vars, token, mode) {
  const v = token?.values?.[mode] ?? null;
  if (!isUnread(v)) return v;
  const key = Object.keys(vars?.color ?? {}).find((k) => modeKey(k) === modeKey(mode)), kept = vars?.color?.[key]?.[token.name] ?? null;
  return isUnread(kept) ? null : kept;
}

// Figma's composed colour: a colour with an opacity of its own, either one a variable (an alias), the opacity a
// percentage from 0 to 100 or an alias to a number variable (none given: drawn whole). → { r, g, b, a } with the opacity
// applied, or null.
export const isComposed = (x) => !!x && typeof x === 'object' && x.type !== 'VARIABLE_ALIAS' && 'color' in x;
export function composedColour(x, modeName, byId, valueOf) {
  const follow = (val, d = 0) => {
    if (d > 12 || val == null) return null;
    if (typeof val === 'object' && val.type === 'VARIABLE_ALIAS') { const t = byId.get(val.id); return t ? follow(valueOf(t, modeName), d + 1) : null; }
    if (isComposed(val)) return composedColour(val, modeName, byId, valueOf);
    return val;
  };
  const c = follow(x.color), o = x.opacity == null ? 100 : follow(x.opacity);
  if (!c || typeof c !== 'object' || !('r' in c) || typeof o !== 'number') return null;
  return { r: c.r, g: c.g, b: c.b, a: (c.a ?? 1) * Math.max(0, Math.min(100, o)) / 100 };
}

// items (the capture's variables and collections) → { snapshotKey: { 'primitives/…': '#rrggbb' } } for the colour
// collection's modes (ds-config.json figma.modes, by name), each primitive's value in that mode, its links followed (a
// link into a collection of one mode reads that mode).
export function primitivesFromItems(items = [], cfg = {}) {
  const prefix = cfg.figma?.primitivePrefix ?? 'primitives/';
  const cols = items.filter((i) => i.k === 'collection').map((i) => i.v), vars = new Map(items.filter((i) => i.k === 'var').map((i) => [i.v.id, i.v]));
  const colour = cols.find((c) => c.name === cfg.figma?.colorCollection) ?? cols.find((c) => (c.modes ?? []).length > 1 && [...vars.values()].some((v) => v.variableCollectionId === c.id && v.resolvedType === 'COLOR'));
  if (!colour) return {};
  const hex = (c) => '#' + [c.r, c.g, c.b].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('') + (c.a != null && c.a < 1 ? Math.round(c.a * 255).toString(16).padStart(2, '0') : '');
  const modes = (cfg.figma?.modes ?? []).length ? cfg.figma.modes : (colour.modes ?? []).map((m) => ({ name: m.name, snapshotKey: String(m.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') }));
  const valueIn = (v, modeName, d = 0) => {
    if (!v || d > 10) return null;
    const col = cols.find((c) => c.id === v.variableCollectionId);
    const m = (col?.modes ?? []).find((x) => x.name === modeName) ?? (col?.modes ?? [])[0];
    const x = m ? v.valuesByMode?.[m.modeId] : Object.values(v.valuesByMode ?? {})[0];
    if (x && typeof x === 'object' && x.type === 'VARIABLE_ALIAS') return valueIn(vars.get(x.id), modeName, d + 1);
    if (isComposed(x)) { const c = composedColour(x, modeName, vars, (vv, mn) => { const cc = cols.find((k) => k.id === vv.variableCollectionId); const mm = (cc?.modes ?? []).find((k) => k.name === mn) ?? (cc?.modes ?? [])[0]; return mm ? vv.valuesByMode?.[mm.modeId] : Object.values(vv.valuesByMode ?? {})[0]; }); return c ? hex(c) : null; }
    return x && typeof x === 'object' && 'r' in x ? hex(x) : null;
  };
  const out = {};
  for (const m of modes) {
    if (!(colour.modes ?? []).some((x) => x.name === m.name)) continue;
    out[m.snapshotKey] = {};
    for (const v of vars.values()) if (v.variableCollectionId === colour.id && v.resolvedType === 'COLOR' && String(v.name).startsWith(prefix)) { const h = valueIn(v, m.name); if (h) out[m.snapshotKey][v.name] = h; }
  }
  return out;
}

// Each value in a snapshot's parts that is none, with the place it is in: [{ at: 'color / light / card/border', value }].
export function unreadIn(x, at = []) {
  if (x && typeof x === 'object') return Object.entries(x).flatMap(([k, v]) => (k === 'description' ? [] : unreadIn(v, [...at, k])));
  return isUnread(x) ? [{ at: at.join(' / '), value: String(x) }] : [];
}

// --capture-import: verify the saved answers; when every chunk is there, write the vars snapshot.
// → { ok, missing, bad, stale, path?, counts?, kept? }
// figmaVersion: the file's version, when the API gives it (FIGMA_TOKEN), read after the capture as Step 5 says.
export async function importCapture(ROOT, cfg = {}, { dir = captureDir(ROOT), source = 'the Figma tool', now = new Date().toISOString(), engineDir = ENGINE, figmaVersion = null } = {}) {
  const c = readCapture(dir, 'vars');
  const base = { kind: 'vars', missing: c.missing, bad: c.bad, stale: c.stale, changed: c.changed, older: c.older, of: c.of };
  if (!c.sums) return { ok: false, ...base, missing: [0], why: 'no answer saved yet' };
  if (c.missing.length) return { ok: false, ...base };
  // The compact records decoded back into what Figma holds; answers in the form before hold the items themselves.
  const parts = c.sums.map((s) => c.chunks.get(s));
  const items = parts.every(Array.isArray) ? parts.flat() : varsItems(parts.filter((p) => !Array.isArray(p)));
  const built = await varsFromItems(items, cfg, { engineDir });
  const path = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
  let prev = {}; try { prev = JSON.parse(readFileSync(join(ROOT, path), 'utf8')); } catch { /* first capture */ }
  // The recipe keeps the text styles already there when Figma returned none.
  if (!Object.keys(built.typography ?? {}).length && prev.typography) built.typography = prev.typography;
  const stamp = buildStamp(ROOT, { engineDir, figma: figmaVersion, figmaRead: now });
  const snap = { ...prev, _updated: now, _source: `${source}, read in ${c.sums.length} checked chunk${c.sums.length === 1 ? '' : 's'}`, ...built, _built: stamp };
  // The file's version is the one the API gives after this capture, or none: an older one would claim a freshness
  // this capture did not check.
  if (figmaVersion) snap._figmaVersion = figmaVersion; else delete snap._figmaVersion;
  // A value that is none (#b2b2b2NaN) is refused here, before it reaches the snapshot and everything built from it.
  const wrong = unreadIn(built);
  if (wrong.length) return { ok: false, ...base, why: 'unread values', wrong };
  const may = mayWrite(join(ROOT, path), stamp, { ROOT, engineDir, label: path });
  if (!may.ok) return { ok: false, ...base, kept: may.line };
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), JSON.stringify(snap, null, 2) + '\n');
  for (const f of c.stale) { try { unlinkSync(join(dir, f)); } catch { /* left */ } }
  // The code's own token values at this same moment, kept beside it, so a token the code changes after this read is
  // known to have been changed in the code first (code-led-tokens.mjs). Best-effort: the read never fails for it.
  try {
    const { codeValues, keepCodeAtRead } = await import('./code-led-tokens.mjs');
    const { loadCssSources } = await import('./css-source.mjs');
    const { allModes } = await import('./mode-resolver.mjs');
    keepCodeAtRead(ROOT, OUT_DIR, now, codeValues(loadCssSources(ROOT, [cfg.paths?.themeCSS ?? 'src/theme.css'].flat()).files, allModes(cfg)));
  } catch { /* the code's values are kept when they can be read */ }
  const colours = Object.values(snap.color ?? {}).reduce((n, m) => n + Object.keys(m ?? {}).length, 0);
  return { ok: true, ...base, path, counts: { chunks: c.sums.length, colours, modes: Object.keys(snap.color ?? {}).length, sizing: Object.keys(snap.sizing ?? {}).length, textStyles: Object.keys(snap.typography ?? {}).length, scopes: Object.keys(snap.variableScopes ?? {}).length } };
}

// ── Components: everything the gates need, read per component in Figma with the recipes' own functions ──
// The facts are put together in Figma (the node trees are far too large to send), so each script carries the recipes'
// functions unchanged: Step 1c of cookbook/refresh-figma.md (structure, every variant, props) and, from
// cookbook/full-audit.md, the raw-value sweep (component-values.snapshot.json) and the state walk
// (component-state-tokens.json, component-state-bindings.json). A component's items: { k: 'component' | 'variant' |
// 'props' | 'values' | 'states' | 'bindings', id, v }, its variants as items of their own; a part the Figma tool could
// not read is an item { v: { name, error } }, and the import keeps what that part held before.
//
// Everything is kept by component id, never by position, so a component added to the file mid-capture shifts no other:
// - the checksums: one per component, over its items, read in pages (--capture-script components sums), each one short
//   enough for the Figma tool, in the order of the components' id hash; a page says where the next one starts.
// - the reads (--capture-script components next, one at a time): each takes, in the file's order, the components whose
//   items no answer holds yet and answers as many as fit. Their items travel compressed: the JSON text, deflated (the
//   format zlib reads) and in base64, about a tenth of its size, since a component's facts repeat its token, layer and
//   variant names. A component larger than one answer comes in slices of that text.
// - the import matches each component's items to its checksum, in whichever answer they were saved.
// No script switches Figma's page (that is saved with the file and changes its version): each page is loaded where it is.
export const COMPONENT_FUNCTIONS = ['prop', 'parseAxes', 'restingVariant', 'restingOf', 'deepHasStroke', 'getBoundPaddingVar', 'childFrames', 'deepFacts', 'paintFacts', 'componentFacts', 'propsFacts', 'skeletonOf'];
export const AUDIT_FUNCTIONS = ['stateTokensOf', 'getBindings', 'stateBindingsOf', 'collectRaw', 'hygieneOf'];
// The keys componentFacts writes, and propsFacts: an older snapshot's other keys are kept, these are replaced.
export const STRUCTURE_KEYS = ['nodeId', 'h', 'paddingVar', 'gapVar', 'fontSizeVar', 'fontWeightVar', 'fillStructure', 'innerRadiusVar', 'strokeOnDefault', 'strokeOnAnyState',
  'sizingV', 'layout', 'slot', 'minH', 'iconSize', 'iconGlyph', 'turns', 'childFramePadding', 'childFrameGaps', 'variantStroke', 'variantHeight', 'restingState', 'restingStroke', 'variantOpacity',
  'box', 'paddingPx', 'radiusPx', 'gapPx', 'colors', 'inFlow', 'stroke', 'opacity', 'text', 'toggles', 'defaultVariant', 'variants', 'slots', 'fillOpacity', 'variantFillOpacity', 'drawnOn', 'fills', 'edges'];
export const PROPS_KEYS = ['nodeId', 'pageId', 'properties', 'annotations', 'layerAnnotations', 'description'];
export const TIME = 20000;   // ms a call spends reading components in Figma before it answers, well within the Figma tool's wait
// figma-cli's Safe Mode stops every script after 25 s, whatever wait the caller asks for (its daemon's plugin call), and
// a call spends 4 to 6 s more than its reading time indexing the file and fitting its answer: on a 203-page file a
// 20 s read answered in 26 s and was stopped. So a call through figma-cli reads for 10 s, about 14 s in all.
export const FIGMA_CLI_TIME = 10000;
export const ANSWER = 19000;   // bytes of one answer of the components, all of it
export const SCRIPT_MAX = 50000;   // characters the Figma tool takes in one script
const READ_IDS = 400;   // the components a read is offered, at most (each answer holds far fewer)
// How a structure or props snapshot was read, by the marker it carries (_readBy), else by what its _source says (one
// written before the marker): 'capture' (the capture recipe's scripts, read in checked chunks: every variant, every
// prop, through the Plugin API), 'design.json' (figma-cli's snapshot file: the first variant of each set, its variant
// props only), or null. A capture is the fuller read, and a design.json read never replaces one (importFigmaCli).
export const READ_BY = { capture: 2, 'design.json': 1 };
export const readBy = (snap) => (snap?._readBy in READ_BY ? snap._readBy : /checked chunk/.test(String(snap?._source ?? '')) ? 'capture' : /design\.json/.test(String(snap?._source ?? '')) ? 'design.json' : null);
// The six files the components capture writes (the structure and props snapshots where ds-config.json puts them, the
// skeleton beside the structure unless paths.snapshotSkeleton says otherwise).
export const componentFiles = (cfg = {}) => {
  const structure = cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json';
  return { structure, props: cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json',
    values: 'component-values.snapshot.json', states: 'component-state-tokens.json', bindings: 'component-state-bindings.json',
    skeleton: cfg.paths?.snapshotSkeleton ?? structure.replace(/[^/\\]+$/, 'figma-skeleton.snapshot.json') };
};

// A recipe function's own prose, left behind: the cookbook is where a person reads it, and the Figma tool only runs the
// code. Dropping it gave the script back 5,600 characters of the 50,000 the tool takes, which it had come within 42 of.
// A line whose first characters are // is a comment wherever it sits, with one exception: inside a template literal
// that spans lines, where it would be text. No recipe function has one, and the test 'the script carries the code and
// not the cookbook's prose' fails the moment one does, so dropping it by the line stays safe. For the same reason each
// line's indent goes too, with the blank lines: JavaScript does not read them, and they were 2,000 characters more.
export const withoutProse = (fn) => fn.split('\n').filter((l) => !/^\s*\/\//.test(l) && l.trim()).map((l) => l.trimStart()).join('\n');
export const spansLines = (fn) => fn.split('\n').some((l) => (l.match(/`/g) ?? []).length % 2);

// The source of each named function in the recipes' code blocks (cookbook/refresh-figma.md, cookbook/full-audit.md),
// its prose dropped; `prose: true` keeps it, for whoever is showing the function rather than running it.
export function recipeFunctions(engineDir = ENGINE, names = [...COMPONENT_FUNCTIONS, ...AUDIT_FUNCTIONS], { prose = false } = {}) {
  const code = ['refresh-figma.md', 'full-audit.md'].map((f) => readFileSync(join(engineDir, 'cookbook', f), 'utf8'))
    .flatMap((md) => [...md.matchAll(new RegExp(FENCE + 'js\\n([\\s\\S]*?)' + FENCE, 'g'))].map((m) => m[1])).join('\n');
  return names.map((name) => {
    const m = new RegExp(`^(async )?function ${name}\\(`, 'm').exec(code);
    if (!m) throw new Error(`the cookbook has no function ${name}`);
    let i = code.indexOf('{', code.indexOf(')', m.index)), depth = 0;
    for (; i < code.length; i++) { if (code[i] === '{') depth++; else if (code[i] === '}' && --depth === 0) break; }
    const fn = code.slice(m.index, i + 1);
    if (prose) return fn;
    if (spansLines(fn)) throw new Error(`the recipe function ${name} holds a template literal across lines: its prose cannot be dropped by the line`);
    return withoutProse(fn);
  });
}

// zip(text) → the text's UTF-8 bytes deflated (one block of fixed Huffman codes, LZ77 matches found through hash chains)
// and in base64: what zlib's inflateRaw reads back here.
export const ZIP_SRC = `const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
function zip(s){const a=[];for(let i=0;i<s.length;i++){let c=s.charCodeAt(i);if(c<128)a.push(c);else if(c<2048)a.push(192|c>>6,128|c&63);else if(c>=0xd800&&c<0xdc00&&i+1<s.length){c=0x10000+((c-0xd800)<<10)+(s.charCodeAt(++i)-0xdc00);a.push(240|c>>18,128|c>>12&63,128|c>>6&63,128|c&63);}else a.push(224|c>>12,128|c>>6&63,128|c&63);}
const n=a.length,o=[],head=new Int32Array(32768).fill(-1),prev=new Int32Array(n);let bb=0,bn=0;
const put=(v,k)=>{bb|=v<<bn;bn+=k;while(bn>=8){o.push(bb&255);bb>>>=8;bn-=8;}};
const huff=(v,k)=>{let r=0;for(let i=0;i<k;i++){r=r<<1|v&1;v>>=1;}put(r,k);};
const sym=(c)=>c<144?huff(48+c,8):c<256?huff(256+c,9):c<280?huff(c-256,7):huff(c-88,8);
const hash=(i)=>(a[i]<<10^a[i+1]<<5^a[i+2])&32767,add=(i)=>{if(i+2<n){const k=hash(i);prev[i]=head[k];head[k]=i;}};
put(3,3);
for(let i=0;i<n;){let bl=0,bd=0;if(i+2<n)for(let j=head[hash(i)],c=0;j>=0&&i-j<=32768&&c<64;j=prev[j],c++){let l=0;while(l<258&&i+l<n&&a[j+l]===a[i+l])l++;if(l>bl){bl=l;bd=i-j;if(l===258)break;}}
if(bl<3){sym(a[i]);add(i);i++;continue;}
let c=0;while(LB[c+1]<=bl)c++;sym(257+c);put(bl-LB[c],c<8||c===28?0:(c-4)>>2);let d=0;while(DB[d+1]<=bd)d++;huff(d,5);put(bd-DB[d],d<4?0:(d-2)>>1);
for(let t=0;t<bl;t++)add(i+t);i+=bl;}
sym(256);if(bn)o.push(bb&255);
const B='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let z='';
for(let i=0;i<o.length;i+=3){const v=o[i]<<16|(o[i+1]|0)<<8|(o[i+2]|0);z+=B[v>>18&63]+B[v>>12&63]+(i+1<o.length?B[v>>6&63]:'=')+(i+2<o.length?B[v&63]:'=');}
return z;}`;
// What zip wrote, back as text (whitespace the saving added is left out).
export const unzip = (z) => inflateRawSync(Buffer.from(String(z).replace(/\s+/g, ''), 'base64')).toString('utf8');
const zSum = (z) => cyrb53(String(z).replace(/\s+/g, ''));

// Page ids as the Figma tool writes them (1:2, where a link says 1-2), from one id or a list: null for none.
export const pageList = (ids) => (ids == null ? null : [ids].flat().filter(Boolean).map((id) => String(id).replace('-', ':')));

// The names of the components on the pages a /nodes answer of the Figma REST API holds (depth 1): each set, and each
// component outside a set, on every page asked for (figma.componentsPage, one id or a list), an excluded one left out.
export function pageInventory(nodes, pages, exclude = null) {
  const skip = new Set(pageList(exclude) ?? []), names = new Set();
  for (const id of pageList(pages) ?? []) {
    if (skip.has(id)) continue;
    const doc = (nodes?.[id] ?? nodes?.[id.replace(':', '-')])?.document;
    for (const c of doc?.children ?? []) if (c.type === 'COMPONENT_SET' || c.type === 'COMPONENT') names.add(c.name);
  }
  return names;
}

// The script for one call, to run unchanged in Figma. Read only. call: 'sums' (a page of the checksums, from the key
// `after` on, in the pass `pass`) or 'read' (as many of the components `ids` as fit, in that order, or slice `slice` of
// the first one). pages: the pages to read (ds-config.json figma.componentsPage, one id or a list), null for every page.
// exclude: pages never read, nor loaded (figma.excludePages), whichever pages are read. The pages are each loaded where
// they are (PAGES in the script): switching the page is saved with the file and changes it.
export function componentsScript(call = 'sums', { budget = BUDGET, time = TIME, pages = null, exclude = null, pass = null, after = null, ids = [], slice = null, level = 0, limit = ANSWER, engineDir = ENGINE } = {}) {
  const pageIds = pageList(pages), skip = pageList(exclude) ?? [];
  // Each call carries only its own part: the checksums' or the read's (the compression with it). Both in one script left
  // the Figma tool's limit no room for a fact more. In both, a component is never started when the slowest one so far
  // (slow) would take the call past TIME: one heavy set read last ran a call through figma-cli past the 25 s its Safe
  // Mode allows. Said here, outside the script, since every character of the script counts against the tool's limit.
  const sumsPart = `if(CALL==='sums'){
// [id, checksum, place in the file, its page], in the order of the id hash from AFTER on, until TIME or BUDGET. The page
// is outside the checksum, so adding it changed no component's.
const key=(x)=>cyrb53(x.id)+' '+x.id,pos=new Map(all.map((x,i)=>[x.id,i]));
const todo=all.filter((x)=>AFTER==null||key(x)>AFTER).sort((a,b)=>(key(a)<key(b)?-1:1));
const sums=[];let size=0,last=null,after=null,slow=0;
for(const r of todo){
if(sums.length&&(Date.now()-T0+slow>=TIME||size>BUDGET)){after=last;break;}
const t=Date.now(),e=[r.id,cyrb53(JSON.stringify(await itemsOf(r))),pos.get(r.id),PAGE_OF.get(r.id)];slow=Math.max(slow,Date.now()-t);
sums.push(e);size+=bytes(JSON.stringify(e))+1;last=key(r);
}
return {capture:'components',v:3,kind:'sums',pass:PASS||Date.now().toString(36),from:AFTER,after,of:all.length,sums};
}
`;
  const readPart = `${ZIP_SRC}
const byId=new Map(all.map((x)=>[x.id,x])),gone=IDS.filter((id)=>!byId.has(id));
const answer=(o)=>({capture:'components',v:3,kind:'read',pass:PASS,of:all.length,...(gone.length?{gone}:{}),...o});
const fits=(o)=>bytes(JSON.stringify(o))<=ANSWER;
// A component larger than one answer: slice SLICE of its compressed text.
const sliced=async(r,k)=>{const its=await itemsOf(r),z=zip(JSON.stringify(its)),w=ANSWER-600,n=Math.ceil(z.length/w);
if(k>=n)return answer({error:'Figma changed after the checksums were read: read them again'});
const part=z.slice(k*w,(k+1)*w);return answer({sums:{[r.id]:cyrb53(JSON.stringify(its))},slice:k,slices:n,sum:cyrb53(part),z:part});};
if(SLICE!=null){const r=byId.get(IDS[0]);return r?sliced(r,SLICE):answer({error:'no longer in the file: read the checksums again'});}
// The components asked, in order, until TIME or far more than an answer holds, then as many as fit, zipped.
const got=[];let raw=0,slow=0;
for(const id of IDS){const r=byId.get(id);if(!r)continue;if(got.length&&(Date.now()-T0+slow>=TIME||raw>ANSWER*24))break;const t0=Date.now(),its=await itemsOf(r),t=JSON.stringify(its);slow=Math.max(slow,Date.now()-t0);got.push({r,its,sum:cyrb53(t)});raw+=t.length;}
if(!got.length)return answer({sums:{},sum:cyrb53(''),z:''});
const make=(k)=>{const g=got.slice(0,k),z=zip(JSON.stringify(g.flatMap((x)=>x.its)));return answer({sums:Object.fromEntries(g.map((x)=>[x.r.id,x.sum])),sum:cyrb53(z),z});};
let lo=0,hi=got.length,best=null;
while(lo<hi){const k=(lo+hi+1)>>1,o=make(k);if(fits(o)){lo=k;best=o;}else hi=k-1;}
return best||sliced(got[0].r,0);
`;
  // Both at once, for a first read: each component read a single time gives its checksum and its items, as many as the
  // answer holds (limit, or null through figma-cli, whose answer is fetched in parts). One too large for an answer gives
  // its checksum here and is read in slices after. LEVEL is for a component that alone outlasts a call: 1 reads that one
  // without its layer tree, 2 reads nothing of it and says so, so the rest of the file is still read.
  const bothPart = `${ZIP_SRC}
// Between two parts Figma gets its turn, so a script asking how far this one is gets its answer.
const breathe=()=>new Promise((r)=>{if(typeof MessageChannel==='undefined')return typeof setTimeout==='undefined'?r():setTimeout(r,0);const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();r();};c.port2.postMessage(0);});
const LEVEL=${level},LIMIT=${limit},LATE='it takes longer to read than one call may last';
const key=(x)=>cyrb53(x.id)+' '+x.id,pos=new Map(all.map((x,i)=>[x.id,i])),pass=PASS||Date.now().toString(36);
const todo=all.filter((x)=>AFTER==null||key(x)>AFTER).sort((a,b)=>(key(a)<key(b)?-1:1));
const late=(r,ks)=>ks.map((k)=>({k:k,id:k==='component'?r.id:r.id+'#'+k,v:{name:r.name,error:LATE}})),none=(r)=>late(r,['component','props','values','states','bindings','skeleton']);
const got=async(r)=>(LEVEL===0?itemsOf(r):LEVEL===1?[...await readOnce(r,true),...late(r,['skeleton'])]:none(r));
const entry=(r,its)=>[r.id,cyrb53(JSON.stringify(its)),pos.get(r.id),PAGE_OF.get(r.id)];
const make=(sums,held,items,after)=>{const z=zip(JSON.stringify(items));return {capture:'components',v:3,kind:'sums',pass,from:AFTER,after,of:all.length,sums,...(held.length?{read:{capture:'components',v:3,kind:'read',pass,of:all.length,sums:Object.fromEntries(held),sum:cyrb53(z),z}}:{})};};
const fits=(r,e,its)=>LIMIT==null||bytes(JSON.stringify(make([...sums,e],[...held,[e[0],e[1]]],[...items,...its],key(r))))<=LIMIT;
const sums=[],held=[],items=[];let raw=0,last=null,after=null,slow=0;
for(const r of todo){
if(sums.length&&(LEVEL||Date.now()-T0+slow>=TIME||raw>8e6)){after=last;break;}
const t=Date.now();let its=await got(r),e=entry(r,its);slow=Math.max(slow,Date.now()-t);
if(LEVEL&&!fits(r,e,its)){its=none(r);e=entry(r,its);}
if(fits(r,e,its)){held.push([e[0],e[1]]);items.push(...its);raw+=JSON.stringify(its).length;}
else if(held.length){after=last;break;}
sums.push(e);last=key(r);
}
return make(sums,held,items,after);
`;
  const what = call === 'both' ? 'their checksums and what each holds' : call === 'sums' ? `the checksums${after ? ', continued' : ''}` : slice != null ? `slice ${slice} of one component` : 'the next components';
  return `// rms-design-system-engine: Figma's components, ${what}. Read only: it changes nothing in Figma and never switches its page.
// Each component is read with the recipes' own functions (cookbook/refresh-figma.md Step 1c; cookbook/full-audit.md, the
// state walk and the raw-value sweep).
const CALL=${JSON.stringify(call)}, BUDGET=${budget}, ANSWER=${ANSWER}, TIME=${time}, PAGE_IDS=${JSON.stringify(pageIds && pageIds.length ? pageIds : null)}, NOT=${JSON.stringify(skip)};
const PASS=${JSON.stringify(pass)}, AFTER=${JSON.stringify(after)}, IDS=${JSON.stringify(call === 'read' ? ids : null)}, SLICE=${JSON.stringify(call === 'read' ? slice : null)};
const T0=Date.now();
${HASH_SRC}
${BYTES_SRC}
${recipeFunctions(engineDir).join('\n')}
const PAGES=(PAGE_IDS?await Promise.all(PAGE_IDS.map((id)=>figma.getNodeByIdAsync(id))):figma.root.children).filter((p)=>p&&p.type==='PAGE'&&!NOT.includes(p.id));
for(const p of PAGES)await p.loadAsync();
// The file's own variables, the same in every call, so a component reads alike whatever else the call reads.
const LOCAL={},NAMES={};
for(const v of await figma.variables.getLocalVariablesAsync()){LOCAL[v.id]=v;NAMES[v.id]=v.name;}
const PAGE_OF=new Map();
const found=PAGES.flatMap((p)=>{const xs=p.findAllWithCriteria({types:['COMPONENT_SET','COMPONENT']});for(const x of xs)PAGE_OF.set(x.id,p.id);return xs;});
// The components a slot prefers, named from these pages alone, for the same reason.
deepFacts.byKey=new Map(found.filter((x)=>prop(x,'key')).map((x)=>[x.key,x.name]));
// Each set, and each component outside a set. One whose name starts with _ or . (a status mark in front of it or not,
// 🟡 .tableRow) is a building block of others, not part of the system: read too, so its construction is checked, and
// kept apart when the answers are read back (componentsFromItems).
const all=found.filter((x)=>(x.type==='COMPONENT_SET'||!x.parent||x.parent.type!=='COMPONENT_SET'));
// One component's items: each part read on its own, so one the Figma tool cannot read leaves the others.
async function readOnce(r${call === 'both' ? ',light' : ''}){
const id=r.id,name=r.name,out=[];
const read=async(k,at,f)=>{${call === 'both' ? 'await breathe();' : ''}try{return await f();}catch(e){out.push({k,id:at,v:{name,error:String(e&&e.message||e).slice(0,200)}});return null;}};
const s=await read('component',id,()=>componentFacts(r,{...LOCAL}));
if(s){const {variants,...entry}=s;out.push({k:'component',id,v:{name,...entry}});for(const [vn,g] of Object.entries(variants||{}))out.push({k:'variant',id:id+'|'+vn,v:{of:id,name:vn,...g}});}
const p=await read('props',id+'#props',()=>propsFacts(r));if(p)out.push({k:'props',id:id+'#props',v:{name,...p}});
const values=await read('values',id+'#values',()=>{const nums=new Set(),colors=new Set();collectRaw(r,nums,colors);return {nums:[...nums].sort((a,b)=>a-b),colors:[...colors].sort(),hygiene:hygieneOf(r,prop(r,'description'))};});
if(values)out.push({k:'values',id:id+'#values',v:values});
const states=await read('states',id+'#states',()=>stateTokensOf(r,NAMES));if(states)out.push({k:'states',id:id+'#states',v:states});
if(r.type==='COMPONENT_SET'){const b=await read('bindings',id+'#bindings',()=>stateBindingsOf(r,LOCAL));if(b)out.push({k:'bindings',id:id+'#bindings',v:{variants:b}});}
const sk=${call === 'both' ? 'light?null:' : ''}await read('skeleton',id+'#skeleton',()=>skeletonOf(r,NAMES));if(sk)out.push({k:'skeleton',id:id+'#skeleton',v:sk});
// What JSON keeps (no symbol such as figma.mixed, no undefined), so the checksum is over what the answer carries.
return JSON.parse(JSON.stringify(out));
}
// Figma fills in the layers of a nested instance lazily: the first walk of a component can miss them (its label text in
// a nested toggle), so a read depended on what the call had read before and the checksums said Figma changed when it had
// not. The component is walked once first, then read until two reads agree, so every call reads it alike.
async function itemsOf(r){
try{r.findAll(()=>false);}catch(e){/* a node the walk cannot reach: the reads below say so */}
await figma.getNodeByIdAsync(r.id);
let a=await readOnce(r);
for(let i=0;i<2;i++){const b=await readOnce(r);if(JSON.stringify(b)===JSON.stringify(a))return b;a=b;}
return a;
}
${call === 'both' ? bothPart : call === 'sums' ? sumsPart : readPart}`;
}

// The component an item belongs to: its id up to the first | # or ~ (a component's own id has none).
export const rootOf = (id) => String(id).split(/[|#~]/)[0];

// An answer that holds both the checksums and what those components hold (bothPart), saved as the two it is: the
// checksums under the name it was saved as, what it read beside them. The answers read before keep their own names.
export function splitAnswers(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir).filter((x) => /^components-sums(-\d+)?\.json$/.test(x))) {
    const a = parseAnswer(readFileSync(join(dir, f), 'utf8'));
    if (!a?.read || a.kind !== 'sums' || a.error) continue;
    let n = 0;
    while (existsSync(join(dir, `components-${a.pass}-${n}.json`))) n++;
    const { read, ...sums } = a;
    writeFileSync(join(dir, `components-${a.pass}-${n}.json`), JSON.stringify(read) + '\n');
    writeFileSync(join(dir, f), JSON.stringify(sums) + '\n');
  }
}

// The saved answers of the components capture in dir (format 3; format 2's reads still serve, an older capture's
// answers read as readCapture does).
// → { v, pass, complete, next (the checksums page to read next), entries ([{ id, sum, pos }]), of, todo (the ids no
//     answer holds yet, in the file's order), slice ({ id, slice, slices } when one is read in slices), slot (the
//     number the next read is saved as), changed (ids), gone, added, have (id → items), used, bad, stale, older }
/**
 * @typedef {{ v: number, pass?: any, pages?: number, complete?: boolean, next?: { pass: any, after: any, page: number } | null,
 *   entries?: { id: string, sum: string, pos: number, page?: number }[], of?: number, todo?: string[],
 *   slice?: { id: string, slice: number, slices: number } | null, slot?: number, changed?: string[], gone?: string[],
 *   added?: number, have?: Map<string, any>, used?: Set<string>, bad?: string[], stale?: string[], older?: string[],
 *   any?: boolean, both?: boolean, missing?: any, sums?: any, chunks?: any }} ComponentsCapture  the saved answers of the components capture, as read
 */
/** @returns {ComponentsCapture} */
export function readComponents(dir) {
  const out = { v: 3, pass: null, pages: 0, complete: false, next: null, entries: [], of: 0, todo: [], slice: null, slot: 0, changed: [], gone: [], added: 0, have: new Map(), used: new Set(), bad: [], stale: [], older: [] };
  if (!existsSync(dir)) return out;
  splitAnswers(dir);
  const answers = [];
  for (const f of readdirSync(dir).filter((x) => x.startsWith('components-') && x.endsWith('.json')).sort()) {
    const a = parseAnswer(readFileSync(join(dir, f), 'utf8'));
    if (!a || a.capture !== 'components') { out.bad.push(`${f}: not an answer of the components capture script`); continue; }
    if (a.error) { out.bad.push(`${f}: ${a.error}`); continue; }
    answers.push({ f, a });
  }
  if (answers.length && !answers.some(({ a }) => a.v >= 2)) return { ...readCapture(dir, 'components'), v: 1 };
  // The checksums: components-sums.json starts the pass, each next page continues where the one before stopped.
  const pages = answers.filter(({ a }) => a.v === 3 && a.kind === 'sums');
  const first = pages.find(({ f }) => f === 'components-sums.json');
  const chain = first ? [first] : [];
  for (let cur = first?.a; cur && cur.after != null;) {
    const k = chain.length + 1, fits = ({ a }) => a.pass === first.a.pass && a.from === cur.after;
    const nx = pages.find((p) => fits(p) && p.f === `components-sums-${k}.json`) ?? pages.find(fits);
    if (!nx) { out.next = { pass: first.a.pass, after: cur.after, page: k }; break; }
    chain.push(nx); cur = nx.a;
  }
  for (const p of pages) if (!chain.includes(p)) out.stale.push(p.f);
  for (const { f, a } of answers) if (a.v !== 3 && !(a.v === 2 && a.kind === 'read' && !a.slices)) { out.stale.push(f); out.older.push(f); }   // read before, in a form this one does not use
  if (!first) return out;
  out.pass = first.a.pass; out.pages = chain.length; out.complete = !out.next; out.of = chain[chain.length - 1].a.of ?? 0;
  const seen = new Set();
  for (const { a } of chain) for (const [id, sum, pos, page] of a.sums ?? []) if (!seen.has(id)) { seen.add(id); out.entries.push({ id, sum, pos: pos ?? Infinity, ...(page ? { page } : {}) }); }
  out.entries.sort((x, y) => x.pos - y.pos);   // the file's order, for the reads and the snapshots
  // Each component's items, by checksum, from every answer that holds them whole (or every slice of them).
  const cand = new Map();
  const add = (id, sum, items, files) => {
    const by = cand.get(id) ?? cand.set(id, new Map()).get(id);
    const c = by.get(sum) ?? by.set(sum, { items, files: new Set() }).get(sum);
    for (const f of files) c.files.add(f);
  };
  const sliced = new Map(), taken = new Set();
  const reads = answers.filter(({ a }) => a.kind === 'read' && (a.v === 3 || (a.v === 2 && !a.slices)));
  for (const { f, a } of reads) {
    const body = a.v === 3 ? a.z : a.items;
    if (body == null || (a.v === 3 ? zSum(body) : cyrb53(JSON.stringify(body))) !== a.sum) { out.bad.push(`${f}: its checksum does not match what it holds (changed or cut while it was saved)`); continue; }
    if (a.pass === out.pass) { const m = /-(\d+)\.json$/.exec(f); if (m) taken.add(Number(m[1])); }
    if (a.slice != null) {
      const [id, sum] = Object.entries(a.sums ?? {})[0] ?? [];
      if (!sum) continue;
      const s = sliced.get(`${id} ${sum}`) ?? sliced.set(`${id} ${sum}`, { id, sum, n: a.slices, parts: [], files: new Set(), pass: a.pass }).get(`${id} ${sum}`);
      s.parts[a.slice] = String(a.z).replace(/\s+/g, ''); s.files.add(f);
      continue;
    }
    let items;
    try { items = a.v === 3 ? (a.z ? JSON.parse(unzip(a.z)) : []) : a.items; } catch { out.bad.push(`${f}: what it holds does not read back`); continue; }
    const groups = new Map();
    for (const it of items) { const r = rootOf(it.id); (groups.get(r) ?? groups.set(r, []).get(r)).push(it); }
    for (const [id, sum] of Object.entries(a.sums ?? {})) {
      const its = groups.get(id) ?? [];
      if (cyrb53(JSON.stringify(its)) !== sum) { out.bad.push(`${f}: ${id} does not match its checksum`); continue; }
      add(id, sum, its, [f]);
    }
  }
  for (const s of sliced.values()) {
    if (![...Array(s.n).keys()].every((i) => s.parts[i])) continue;
    let items = null;
    try { items = JSON.parse(unzip(s.parts.join(''))); } catch { /* checked below */ }
    if (items && cyrb53(JSON.stringify(items)) === s.sum) add(s.id, s.sum, items, s.files);
    else out.bad.push(`${[...s.files].join(', ')}: the slices of ${s.id} do not match its checksum`);
  }
  // Whether any component's items are saved at all, and whether this pass reads them with their checksums.
  out.any = cand.size > 0 || sliced.size > 0; out.both = reads.some(({ a }) => a.pass === out.pass);
  if (!out.complete) return out;
  const held = (e) => cand.get(e.id)?.has(e.sum);
  const byId = new Map(out.entries.map((e) => [e.id, e]));
  out.todo = out.entries.filter((e) => !held(e)).map((e) => e.id);
  // A component read in slices: the next read is its first slice not saved yet.
  for (const s of sliced.values()) {
    const e = byId.get(s.id);
    if (e && e.sum === s.sum && !held(e)) { out.slice = { id: s.id, slice: [...Array(s.n).keys()].find((i) => !s.parts[i]), slices: s.n }; break; }
  }
  while (taken.has(out.slot)) out.slot++;
  // Read for this pass but no longer what the checksums say, or gone from the file: Figma changed in between.
  for (const { a } of reads) {
    if (a.pass !== out.pass) continue;
    for (const [id, sum] of Object.entries(a.sums ?? {})) { const e = byId.get(id); if (e && sum !== e.sum && !held(e)) out.changed.push(id); }
    for (const id of a.gone ?? []) if (byId.has(id)) out.gone.push(id);
    if (typeof a.of === 'number') out.added = Math.max(out.added, a.of - out.entries.length);
  }
  out.added = Math.max(out.added, out.of - out.entries.length, 0);
  out.changed = [...new Set(out.changed)];
  out.gone = [...new Set(out.gone)];
  for (const e of out.entries) { const c = cand.get(e.id)?.get(e.sum); if (c) { out.have.set(e.id, c.items); for (const f of c.files) out.used.add(f); } }
  for (const { f } of reads) if (!out.used.has(f) && !out.bad.some((b) => b.startsWith(`${f}:`)) && !(out.slice && [...(sliced.get(`${out.slice.id} ${byId.get(out.slice.id).sum}`)?.files ?? [])].includes(f))) out.stale.push(f);
  return out;
}

// The script for the next call and the file its answer is saved as. chunk: 'sums' (the next page of the checksums, or
// a new pass when the last one is complete or fresh is set), or anything else for the next read. → { script, save } or
// { error }
/** @param {string | null} dir @param {any} chunk @param {{ cfg?: any, engineDir?: string, fresh?: boolean, time?: number }} [opts] */
export function componentsCall(dir, chunk, { cfg = {}, engineDir = ENGINE, fresh = false, time = TIME } = {}) {
  const pages = cfg.figma?.componentsPage ?? cfg.componentsPage ?? null, exclude = cfg.figma?.excludePages ?? null;
  const c = dir ? readComponents(dir) : /** @type {ComponentsCapture} */ ({ v: 3 });
  // light and skip: the component the last call could not finish, read without its layer tree, or left out by name.
  const level = { light: 1, skip: 2 }[chunk] ?? 0;
  if (chunk === 'sums' || level) {
    const go = !fresh && c.v === 3 && c.next;
    // Nothing saved yet: what each component holds comes with its checksum. A later read asks the checksums alone, then
    // what changed.
    const both = level || !c.any || (go && c.both);
    return { script: componentsScript(both ? 'both' : 'sums', { pages, exclude, pass: go ? c.next.pass : null, after: go ? c.next.after : null, time, level, engineDir }), save: go ? `components-sums-${c.next.page}.json` : 'components-sums.json' };
  }
  if (c.v !== 3 || !c.complete) return { error: 'the checksums are not all read yet: run rms-design-system-engine --capture-script components sums first, and --capture-import says what to read next' };
  if (!c.todo.length) return { error: 'every component is read: run rms-design-system-engine --capture-import' };
  const read = c.slice ? { ids: [c.slice.id], slice: c.slice.slice } : { ids: c.todo.slice(0, READ_IDS) };
  // Named by the pass too, so a read of this pass never replaces one an earlier capture saved under the same number.
  return { script: componentsScript('read', { pages, exclude, pass: c.pass, ...read, time, engineDir }), save: `components-${c.pass}-${c.slot}.json` };
}

// The script for a chunk: the variables' by number, the components' through componentsCall.
/** @param {string} kind @param {any} chunk @param {{ dir?: string, cfg?: any, engineDir?: string, fresh?: boolean }} [opts] */
export function captureScript(kind, chunk, { dir, cfg = {}, engineDir = ENGINE, fresh = false } = {}) {
  if (kind === 'vars') return varsScript(chunk);
  const call = componentsCall(dir, chunk, { cfg, engineDir, fresh });
  if (call.error) throw new Error(call.error);
  return call.script;
}

// Items with their parts put back together (answers of the form before carried an item larger than one answer in parts).
export function partsBack(items) {
  const out = [], parts = new Map();
  for (const it of items) {
    if (it.k !== 'part') { out.push(it); continue; }
    const p = parts.get(it.v.of);
    if (!p) { const q = { at: out.length, k: it.v.k, n: it.v.n, s: [] }; parts.set(it.v.of, q); out.push(null); q.s[it.v.j] = it.v.s; }
    else p.s[it.v.j] = it.v.s;
  }
  for (const [id, p] of parts) {
    let v = null;
    try { if (p.s.length === p.n && p.s.every((x) => typeof x === 'string')) v = JSON.parse(p.s.join('')); } catch { /* left out */ }
    out[p.at] = v ? { k: p.k, id, v } : null;
  }
  return out.filter(Boolean);
}

// A component Figma does not publish to its library: its name starts with a dot or an underscore (.tableRow, _base),
// after any status mark in front of it (🟡 .tableRow). A building block of others, never a component of the system.
export const unpublished = (name) => /^[._]/.test(String(name ?? '').replace(/^[^\p{L}\p{N}._]+/u, ''));

// A listing of component names by their node id (what Figma's REST endpoints give), without the ones Figma does not
// publish: the code is never asked for a building block, and the control center gives it no page. → { names, hidden }
export function publishedByNode(byId) {
  const names = {}, hidden = [];
  for (const [id, name] of Object.entries(byId ?? {})) {
    if (!unpublished(name)) { names[id] = name; continue; }
    if (!hidden.includes(name)) hidden.push(name);
  }
  return { names, hidden };
}

// What the items hold, by component name. → { names, structure, props, values, states, bindings, skeleton, errors,
// variants, dupes, unpublished }
export function componentsFromItems(items) {
  const all = partsBack(items);
  const byId = new Map(), names = [], structure = {}, props = {}, values = {}, states = {}, bindings = {}, skeleton = {}, errors = [], dupes = [], hidden = [];
  // A building block (a name Figma does not publish, .tableRow): never a component of the system, so none of the snapshots
  // the pages and the code read hold it; its layers and its file check are kept apart, for its construction to be checked.
  const blockIds = new Map(), blocks = {};
  let variants = 0;
  for (const it of all) {
    if (it.k !== 'component' || byId.has(it.id)) continue;
    const { name, error, ...entry } = it.v;
    if (unpublished(name)) { if (!hidden.includes(name)) hidden.push(name); if (!error) blockIds.set(it.id, name); continue; }
    if (names.includes(name)) { dupes.push(name); continue; }
    byId.set(it.id, name); names.push(name);
    if (error) errors.push({ name, kind: 'structure', error }); else structure[name] = entry;
  }
  for (const it of all) {
    const block = it.k === 'skeleton' || it.k === 'values' ? blockIds.get(rootOf(it.id)) : null;
    if (block && !it.v?.error) { if (it.k === 'skeleton') blocks[block] = { ...blocks[block], ...it.v }; else blocks[block] = { ...blocks[block], hygiene: it.v.hygiene }; continue; }
    const name = it.k === 'component' ? null : byId.get(it.k === 'variant' ? it.v.of : rootOf(it.id));
    if (!name) continue;
    if (it.v?.error) { errors.push({ name, kind: it.k, error: it.v.error }); continue; }
    if (it.k === 'variant') { const { of, name: vn, ...g } = it.v; if (structure[name]) { (structure[name].variants ??= {})[vn] = g; variants++; } }
    else if (it.k === 'props') { const { name: _n, ...p } = it.v; props[name] = p; }
    else if (it.k === 'values') values[name] = it.v;
    else if (it.k === 'states') states[name] = it.v;
    else if (it.k === 'bindings') bindings[name] = it.v.variants ?? {};
    else if (it.k === 'skeleton') skeleton[name] = it.v;
  }
  return { names, structure, props, values, states, bindings, skeleton, errors, variants, dupes: [...new Set(dupes)], unpublished: hidden, blocks };
}

// component-state-tokens.json from each component's own tokens: the counts summed, a token hidden-only when no
// component binds it on a visible layer, toggleable when a visibility variable can show it somewhere.
export function stateTokensFile(per) {
  const counts = {}, shown = new Set(), toggle = new Set();
  for (const s of Object.values(per)) {
    for (const [t, n] of Object.entries(s.tokens ?? {})) { counts[t] = (counts[t] ?? 0) + n; if (!(s.hidden ?? []).includes(t)) shown.add(t); }
    for (const t of s.toggleable ?? []) toggle.add(t);
  }
  const hiddenOnly = Object.keys(counts).filter((t) => !shown.has(t)).sort();
  return { _hiddenOnly: hiddenOnly, _hiddenToggleable: hiddenOnly.filter((t) => toggle.has(t)), ...counts };
}

// --capture-import for the components: when every chunk is there, write the six files. A part a chunk did not read
// (an older capture's answers, or one the Figma tool could not read) keeps what the file held; a component no longer in
// Figma is taken out of each.
export async function importComponents(ROOT, cfg = {}, { dir = captureDir(ROOT), source = 'the Figma tool', now = new Date().toISOString(), engineDir = ENGINE, figmaVersion = null } = {}) {
  const c = readComponents(dir);
  if (c.v === 1) {
    const base = { kind: 'components', v: 1, missing: c.missing, bad: c.bad, stale: c.stale, changed: c.changed, of: c.of };
    if (!c.sums) return { ok: false, ...base, missing: ['sums'], why: 'no answer saved yet' };
    if (c.missing.length) return { ok: false, ...base };
    const items = c.sums.flatMap((s) => c.chunks.get(s));
    return writeComponents(ROOT, cfg, items, { base, chunks: c.sums.length, stale: c.stale, dir, source, now, engineDir, figmaVersion });
  }
  const base = { kind: 'components', v: 3, pass: c.pass, todo: c.todo, slot: c.slot, slice: c.slice, bad: c.bad, stale: c.stale, older: c.older, changed: c.changed, gone: c.gone, read: c.entries.length, total: c.of };
  if (!c.pass) return { ok: false, ...base, why: 'no answer saved yet' };
  if (!c.complete) return { ok: false, ...base, why: 'checksums', next: c.next };
  if (c.changed.length || c.gone.length || c.todo.length) return { ok: false, ...base };
  const items = c.entries.flatMap((e) => c.have.get(e.id) ?? []);
  const pages = new Map(c.entries.filter((e) => e.page).map((e) => [e.id, e.page]));
  return writeComponents(ROOT, cfg, items, { base, chunks: c.used.size, stale: c.stale, added: c.added, dir, source, now, engineDir, figmaVersion, pages });
}

// The first of these that is a Figma node id (a page's name is not one): the page a component is on.
const pageIdOf = (...seen) => seen.map((x) => (x == null ? null : String(x).replace('-', ':'))).find((x) => x && /^\d+:\d+$/.test(x)) ?? null;

function writeComponents(ROOT, cfg, items, { base, chunks, stale = [], added = 0, dir, source, now, engineDir, figmaVersion, pages = new Map() }) {
  const got = componentsFromItems(items);
  const paths = componentFiles(cfg);
  const read = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return null; } };
  const prev = Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, read(p)]));
  const inFigma = new Set(got.names), removed = new Set();
  const failed = (name, kind) => got.errors.some((e) => e.name === name && e.kind === kind);
  const meta = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => k.startsWith('_')));
  const own = (o) => Object.entries(o ?? {}).filter(([k]) => !k.startsWith('_'));
  const keep = (old, keys) => Object.fromEntries(Object.entries(old ?? {}).filter(([k]) => !keys.includes(k)));
  const how = `${source}, read in ${chunks} checked chunk${chunks === 1 ? '' : 's'} with the capture recipes' functions`;
  const stamp = buildStamp(ROOT, { engineDir, figma: figmaVersion, figmaRead: now });
  const snaps = {};
  // The structure: what the capture reads replaced, the keys it does not read kept, a component not read kept as it was.
  const prevS = prev.structure ?? {};
  const components = {};
  for (const name of got.names) {
    if (got.structure[name]) components[name] = { ...got.structure[name], ...keep(prevS.components?.[name], STRUCTURE_KEYS) };
    else if (prevS.components?.[name]) components[name] = prevS.components[name];
  }
  for (const k of Object.keys(prevS.components ?? {})) if (!inFigma.has(k)) removed.add(k);
  snaps.structure = { ...prevS, _updated: now, _note: prevS._note ?? 'Each component\'s structure as Figma draws it, read with the capture recipe\'s Step 1c functions (cookbook/refresh-figma.md). Do not edit by hand.', _source: how, _readBy: 'capture', components, _built: stamp };
  // The props: a component with nothing to record has no entry.
  const prevP = prev.props ?? {};
  const props = meta(prevP);
  const noPage = [];
  for (const name of got.names) {
    // The page it is on, beside the node it is (the contracts' specs view names it): from the checksums, else what the
    // saved answer says of the node's page (an answer from the recipe followed by hand), else what the file held.
    if (got.props[name]) {
      const pageId = pageIdOf(pages.get(got.props[name].nodeId), got.props[name].pageId, got.structure[name]?.pageId, got.structure[name]?.page, got.skeleton[name]?.pageId, prevP[name]?.pageId);
      props[name] = { ...got.props[name], ...(pageId ? { pageId } : {}), ...keep(prevP[name], PROPS_KEYS) };
      if (!pageId) noPage.push(name);
    } else if (failed(name, 'props') && prevP[name]) props[name] = prevP[name];
  }
  for (const [k] of own(prevP)) if (!inFigma.has(k)) removed.add(k);
  snaps.props = Object.assign(props, { _updated: now, _source: how, _readBy: 'capture', _built: stamp });
  // The raw values, the state tokens and the state bindings: written once a chunk read them, a component not read kept.
  const notRead = {};
  if (Object.keys(got.values).length) {
    const values = { ...meta(prev.values), _updated: now, _source: how };
    for (const name of got.names) { const v = got.values[name] ?? prev.values?.[name]; if (v) values[name] = v; else (notRead.values ??= []).push(name); }
    for (const [k] of own(prev.values)) if (!inFigma.has(k)) removed.add(k);
    snaps.values = { ...values, _built: stamp };
  }
  let statesKept = null;
  if (Object.keys(got.states).length) {
    const before = prev.states?._components ?? {}, per = {};
    for (const name of got.names) { const s = got.states[name] ?? before[name]; if (s) per[name] = s; else (notRead.states ??= []).push(name); }
    for (const k of Object.keys(before)) if (!inFigma.has(k)) removed.add(k);
    // A file written another way holds no component's own tokens: recounted only once every component is read.
    if (notRead.states && prev.states && !prev.states._components) statesKept = notRead.states;
    else snaps.states = { ...meta(prev.states), _updated: now, _source: how, ...stateTokensFile(per), _components: per, _built: stamp };
  }
  if (Object.keys(got.bindings).length || Object.keys(got.states).length) {
    const prevB = prev.bindings ?? {}, bindings = { ...meta(prevB), _updated: now, _source: how };
    for (const name of got.names) {
      if (name in got.bindings) { if (Object.keys(got.bindings[name]).length) bindings[name] = got.bindings[name]; }
      else if (got.states[name] && !failed(name, 'bindings')) { /* read: a component outside a set has no variants to bind */ }
      else if (prevB[name]) bindings[name] = prevB[name];
    }
    for (const [k] of own(prevB)) if (!inFigma.has(k)) removed.add(k);
    snaps.bindings = { ...bindings, _built: stamp };
  }
  // The skeleton: how each component is built, every variant's layer tree (skeletonOf); a component not read kept.
  if (Object.keys(got.skeleton).length) {
    // _keeps: what this capture's recipe records, so a rule that needs a field it does not keep says it waits (capture-waits.mjs).
    /** @type {Record<string, any>} */
    const skel = { ...meta(prev.skeleton), _updated: now, _keeps: KEEPS, _note: prev.skeleton?._note ?? 'How each component is built in Figma: every variant\'s layer tree, its auto layout, what each layer is wired to, styles, how each text layer grows and truncates, modes, nesting, slots and swaps, reactions and dev links, and beside the trees what each layer of each variant binds and its opacity and border, read with the capture recipe\'s skeletonOf (cookbook/refresh-figma.md). Do not edit by hand.', _source: how };
    for (const name of got.names) { const v = got.skeleton[name] ?? prev.skeleton?.[name]; if (v) skel[name] = v; else (notRead.skeleton ??= []).push(name); }
    // The building blocks' layers and file check, apart from the system's components (componentsFromItems).
    if (Object.keys(got.blocks ?? {}).length) skel._blocks = got.blocks;
    for (const [k] of own(prev.skeleton)) if (!inFigma.has(k)) removed.add(k);
    snaps.skeleton = { ...skel, _built: stamp };
  }
  const kept = [], written = [];
  for (const [k, snap] of Object.entries(snaps)) {
    const may = mayWrite(join(ROOT, paths[k]), stamp, { ROOT, engineDir, label: paths[k] });
    if (!may.ok) { kept.push(may.line); continue; }
    mkdirSync(dirname(join(ROOT, paths[k])), { recursive: true });
    writeFileSync(join(ROOT, paths[k]), JSON.stringify(snap, null, 2) + '\n');
    written.push(paths[k]);
  }
  if (!written.length) return { ok: false, ...base, kept: kept.join('\n') };
  for (const f of new Set(stale)) { try { unlinkSync(join(dir, f)); } catch { /* left */ } }
  return { ok: true, ...base, paths, written, noPage, removed: [...removed].filter((n) => !unpublished(n)), unpublished: got.unpublished, dupes: got.dupes, errors: got.errors, notRead, statesKept, added, ...(kept.length ? { kept: kept.join('\n') } : {}),
    counts: { chunks, components: Object.keys(components).length, variants: got.variants, props: Object.keys(got.props).length, values: Object.keys(got.values).length, states: Object.keys(got.states).length, skeleton: Object.keys(got.skeleton).length } };
}

// figma-cli reads the same chunks itself: the checksums first, then each chunk not saved yet.
// run(code) → the text figma-cli printed (or a promise of it). kind: vars or components. → the import's result.
//
// Safe Mode's plugin can drop for a minute or more (a figma-cli snapshot of a large file that ran past its 25 s takes it
// down), and figma-cli then prints its own error line and exits 0: "✗ fetch failed", "Plugin not connected". A call
// that lost Figma that way is asked again after a pause, each pause longer (dropWaits × retryMs, the last one repeated),
// until Figma answers or dropWaitMs has passed since it was lost, read on the clock. Every script only reads, so asking
// again changes nothing. Only an answer that holds what was asked is ever saved, and saved as the answer alone, never
// with a line figma-cli printed around it: a chunk saved as an error is no chunk, and the next call would ask for it
// again and again.
export const DROP_WAITS = [1, 2, 4, 8, 12];
export const DROP_WAIT_MS = 300000;
export async function captureWithFigmaCli(ROOT, cfg = {}, { kind = 'vars', run = figmaCliEval(ROOT, { background: kind === 'components' }), dir = captureDir(ROOT), engineDir = ENGINE, figmaVersion = null, pause = (ms) => new Promise((r) => setTimeout(r, ms)), retryMs = 5000,
  dropWaitMs = DROP_WAIT_MS, clock = Date.now, via = 'figma-cli', time = via === 'figma-cli' ? FIGMA_CLI_TIME : TIME } = {}) {
  mkdirSync(dir, { recursive: true });
  // via: the route the runner is, named in the snapshots and in what an error says (figma-cli, Figma Console MCP).
  const opts = { dir, source: via, engineDir, figmaVersion };
  const lastLine = (t) => String(t ?? '').trim().split('\n').map((l) => l.trim()).filter(Boolean).slice(-1)[0];
  // One script, its answer held to what it must hold. Safe Mode's plugin can also answer a call it dropped with a line
  // of its own that says nothing of Figma being gone (right after a snapshot, or while it reconnects): an answer
  // without what was asked is asked once more after a pause, and the error says what figma-cli printed.
  const ask = async (script, ok, what) => {
    let text = null, a = null, plain = 0, lostAt = null, drops = 0;
    for (;;) {
      let thrown = null;
      try { text = await run(script); } catch (e) { thrown = e; }
      if (!thrown) { a = parseAnswer(text); if (ok(a) && !a.error) return { text, a }; }
      const said = thrown ? String(thrown.message ?? thrown).split('\n').slice(-1)[0] : a?.error ?? lastLine(text);
      if (thrown ? LOST_FIGMA.test(String(thrown.message)) : !ok(a) && LOST_FIGMA.test(String(text ?? ''))) {
        const gone = String(thrown?.message ?? text).split('\n').map((l) => l.trim()).find((l) => LOST_FIGMA.test(l)) ?? said;
        lostAt ??= clock();
        const left = dropWaitMs - (clock() - lostAt);
        if (left <= 0) throw new Error(`${via} lost Figma and it did not come back in ${Math.round(dropWaitMs / 1000)} s (${drops + 1} tries for ${what}): ${gone}`);
        await pause(Math.min(left, retryMs * DROP_WAITS[Math.min(drops, DROP_WAITS.length - 1)]));
        drops++;
        continue;
      }
      if (thrown) throw thrown;
      if (!ok(a) && OUT_OF_TIME.test(String(text ?? ''))) throw new Error(lastLine(text));
      if (plain++) throw new Error(`${via} did not return ${what}, twice${said ? `: ${said}` : ''}`);
      await pause(retryMs);
    }
  };
  // What is saved: the answer alone, as JSON.
  const saveAnswer = (file, a) => writeFileSync(join(dir, file), JSON.stringify(a) + '\n');
  if (kind === 'components') {
    // A call the runner stopped for time (figma-cli's Safe Mode: "Plugin execution timeout (25s)") is asked again with
    // half the reading time, down to a second, and the calls after it keep the shorter time: the same script again would
    // most likely be stopped again. Each call still reads at least one component.
    let t = time;
    const timed = async (make, ok, what) => {
      for (;;) {
        try { return await ask(make(t), ok, what); }
        catch (e) { if (!OUT_OF_TIME.test(String(e?.message)) || t <= 1000) throw e; t = Math.max(1000, Math.floor(t / 2)); }
      }
    };
    // The whole file, each component read once, its checksum and its items in one answer. What no call can finish is read
    // lighter, then left out by name (bothPart's LEVEL), so one heavy component never ends the read of the others.
    // from: where a first read that was stopped had got to ({ n, pass, after }), so it goes on from there.
    const whole = async (from = null) => {
      const pages = cfg.figma?.componentsPage ?? cfg.componentsPage ?? null, exclude = cfg.figma?.excludePages ?? null;
      let level = 0;
      for (let n = from?.n ?? 0, pass = from?.pass ?? null, after = from?.after ?? null; n < 10000; n++) {
        let a;
        try {
          ({ a } = await timed((tt) => componentsScript('both', { pages, exclude, pass, after, time: tt, level, limit: via === 'figma-cli' ? null : ANSWER, engineDir }), (x) => x?.capture === 'components' && Array.isArray(x?.sums), 'the components (is Figma Desktop open on the design system\'s file?)'));
        } catch (e) { if (!OUT_OF_TIME.test(String(e?.message)) || level >= 2) throw e; level++; continue; }
        if (level) { level = 0; t = Math.max(1000, Math.floor(time / 4)); }
        saveAnswer(n ? `components-sums-${n}.json` : 'components-sums.json', a);
        splitAnswers(dir);
        if (a.after == null) return;
        if (a.after === after) throw new Error(`${via} returned the same page of the components twice: the import says why`);
        pass = a.pass; after = a.after;
      }
    };
    // A later read asks only the checksums, then what changed.
    const checksums = async () => {
      for (let fresh = true, page = 0, from; page < 10000; fresh = false, page++) {
        const call = componentsCall(dir, 'sums', { cfg, engineDir, fresh, time: t });
        const { a } = await timed((tt) => componentsCall(dir, 'sums', { cfg, engineDir, fresh, time: tt }).script, (x) => x?.capture === 'components' && Array.isArray(x?.sums), 'the checksums (is Figma Desktop open on the design system\'s file?)');
        saveAnswer(call.save, a);
        if (a.after == null) break;
        // A page that does not move on would be asked for ever.
        if (a.after === from) throw new Error(`${via} returned the same page of the checksums twice: the import says why`);
        from = a.after;
      }
    };
    const part = stoppedAt(dir);
    if (part || !readComponents(dir).any) await whole(part);
    else {
      try { await checksums(); }
      catch (e) { if (!OUT_OF_TIME.test(String(e?.message))) throw e; t = time; await whole(); }
    }
    // The reads, one after the other, each taking the components the last left, until every one is read.
    for (let last = null; ;) {
      const c = readComponents(dir), now = JSON.stringify([c.todo.length, c.slice]);
      if (!c.todo.length || c.changed.length || c.gone.length) break;
      if (now === last) throw new Error(`${via} read nothing new the last time: the import says why`);
      last = now;
      const call = componentsCall(dir, 'next', { cfg, engineDir, time: t });
      if (call.error) throw new Error(call.error);
      const { a } = await timed((tt) => componentsCall(dir, 'next', { cfg, engineDir, time: tt }).script, (x) => x?.capture === 'components' && typeof x?.z === 'string', 'the components');
      saveAnswer(call.save, a);
    }
    return importComponents(ROOT, cfg, opts);
  }
  const script = (chunk) => captureScript(kind, chunk, { dir, cfg, engineDir });
  const { a: sums } = await ask(script('sums'), (x) => !!x?.sums, 'the checksums (is Figma Desktop open on the design system\'s file?)');
  saveAnswer(`${kind}-sums.json`, sums);
  for (const n of readCapture(dir, kind).missing) {
    const { a } = await ask(script(n), (x) => !!(x?.d || x?.items), `chunk ${n}`);
    saveAnswer(`${kind}-${n}.json`, a);
  }
  return importCapture(ROOT, cfg, opts);
}
// Where a whole read that was stopped part-way (the computer asleep, the terminal closed) had got to: the last answer
// saved, when it says there is more and is from the last two hours. → { n, pass, after } | null
const STOPPED_FOR = 2 * 3600 * 1000;
function stoppedAt(dir) {
  if (!readComponents(dir).both) return null;
  for (let n = 0, last = null; ; n++) {
    const file = join(dir, n ? `components-sums-${n}.json` : 'components-sums.json');
    let a = null; try { a = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none, or cut short as it was written */ }
    if (a) { last = { n: n + 1, pass: a.pass, after: a.after, at: statSync(file).mtimeMs }; continue; }
    return last && last.after != null && Date.now() - last.at < STOPPED_FOR ? { n: last.n, pass: last.pass, after: last.after } : null;
  }
}
// One script through figma-cli. A call that fails (Safe Mode's plugin can drop one, right after a snapshot or while it
// reconnects) is tried once more after a pause, so one dropped call does not end a capture; the error says what
// figma-cli printed, which in Safe Mode is on stdout, stderr left empty. Every read through figma-cli goes through here
// (the capture, the examples, the brands, a screen's layout), so none of them loses a failure.
//
// A call where figma-cli lost Figma, rather than one whose script failed or ran out of time, is tried up to four times,
// the pauses longer each time. figma-cli gives its daemon 1 s to answer a health check before it calls it gone, starts
// a second one that dies on the port the first still holds, and prints how to connect: on a 203-page file the daemon
// answered in up to 0.5 s while Figma read components, and one call in a 20-minute read missed it. Every script it
// runs here only reads, so running one again changes nothing.
//
// That second start also writes a new token to figma-cli's token file before its daemon dies, while the daemon still
// running keeps the old one: from then on it refuses every call, and figma-cli calls it gone each time. Nothing ends
// that but a restart, which writes one token both keep. So a call that lost Figma asks the daemon with the token in the
// file, and only when it refuses that token (403) restarts it, once; its plugin finds the new one within seconds.
export async function daemonTokenStale({ fetchImpl = fetch, env = process.env, home = homedir() } = {}) {
  let token;
  try { token = readFileSync(join(home, '.figma-ds-cli', '.daemon-token'), 'utf8').trim(); } catch { return false; }
  try {
    const r = await fetchImpl(`http://127.0.0.1:${env.DAEMON_PORT || 3456}/health`, { headers: { 'X-Daemon-Token': token }, signal: AbortSignal.timeout(5000) });
    return r.status === 403;
  } catch { return false; }
}
// What figma-cli prints when it lost Figma, its daemon or its plugin, rather than when a script failed: its own words
// for a connection that went ("fetch failed" when the daemon or the plugin behind it dropped mid-call).
export const LOST_FIGMA = /Make sure Figma is running|connect --safe|Not connected|Plugin not connected|Daemon failed to start|ECONNREFUSED|ECONNRESET|fetch failed|socket hang up/i;
// What figma-cli says when its Safe Mode stopped a script for time. The same script run again is stopped again, so it is
// not tried twice here: the capture asks again with a shorter reading time.
export const OUT_OF_TIME = /execution timeout|timed out|ETIMEDOUT|did not answer within \d+ ?s/i;
//
// background: the script is started and left running in Figma, and short scripts ask for its answer, so the 25 to 30 s
// figma-cli gives one script (Safe Mode's plugin, its daemon in Browser Mode) no longer bound what is read. Where Figma
// keeps nothing between two scripts, the script is run the plain way. JOB_MS: how long one may take in all.
export const JOB_MS = 300000;
const PART = 19000;
export function figmaCliEval(ROOT, { background = false, jobMs = JOB_MS, pollMs = 1000, clock = Date.now, pause: wait = null, ...o } = {}) {
  const run = figmaCliRun(ROOT, { ...o, ...(wait ? { pause: wait } : {}) }), pause = wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  if (!background) return run;
  let n = 0;
  return async (code) => {
    const id = `${process.pid}-${clock().toString(36)}-${n++}`, says = (t, what) => String(t ?? '').includes(`rms-job ${id} ${what}`);
    const jobs = 'globalThis.__rmsReads';
    const started = await run(`${jobs}=${jobs}||{};const j=${jobs}['${id}']={};(async()=>{\n${code}\n})().then((v)=>{j.v=(typeof v==='string'?v:JSON.stringify(v===undefined?null:v)).replace(/[\\u0080-\\uffff]/g,(c)=>'\\\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));},(e)=>{j.e=String(e&&e.message||e);});return 'rms-job ${id} started';`);
    if (!says(started, 'started')) return started;
    const ask = `const j=(${jobs}||{})['${id}'];if(!j)return 'rms-job ${id} gone';if(j.e==null&&j.v==null)return 'rms-job ${id} running';if(j.e==null)return 'rms-job ${id} ready '+j.v.length;delete ${jobs}['${id}'];return 'rms-job ${id} failed '+j.e;`;
    // The answer, PART characters a script: figma-cli cuts what it prints at 20,000.
    const part = (k) => `const j=(${jobs}||{})['${id}'];return 'rms-job ${id} part<'+j.v.slice(${k * PART},${(k + 1) * PART})+'>part';`;
    for (const t0 = clock(); ;) {
      await pause(pollMs);
      let text = null;
      try { text = await run(ask); } catch (e) { if (!OUT_OF_TIME.test(String(e?.message))) throw e; }
      if (says(text, 'gone')) return run(code);
      if (says(text, 'failed')) throw new Error(`figma-cli eval did not finish, once: ✗ Error: ${String(text).split(`rms-job ${id} failed `)[1].trim()}`);
      // Figma busy with the read answers nothing for a while: that is not an answer, and the read goes on.
      if (says(text, 'ready')) {
        const size = Number(String(text).split(`rms-job ${id} ready `)[1].trim().split(/\s/)[0]), out = [];
        for (let k = 0; k * PART < size; k++) {
          const got = new RegExp(`rms-job ${id} part<([^]*)>part`).exec(String(await run(part(k))))?.[1];
          if (got == null) throw new Error(`figma-cli did not return part ${k + 1} of an answer of ${size} characters`);
          out.push(got);
        }
        await run(`delete ${jobs}['${id}'];return 'rms-job ${id} done';`);
        return out.join('');
      }
      if (clock() - t0 > jobMs) throw new Error(`figma-cli eval timed out: Figma was still reading after ${Math.round(jobMs / 1000)} s`);
    }
  };
}
function figmaCliRun(ROOT, { spawn = spawnSync, pause = (ms) => new Promise((r) => setTimeout(r, ms)), retryMs = 5000, timeout = 120000, stale = daemonTokenStale } = {}) {
  const lastLine = (s) => String(s ?? '').trim().split('\n').map((l) => l.trim()).filter(Boolean).slice(-1)[0];
  const waits = [1, 3, 6];   // × retryMs before the second, third and fourth try
  return async (code) => {
    const file = join(tmpdir(), `rms-capture-${process.pid}-${Date.now()}.js`);
    writeFileSync(file, code);
    try {
      let why = null, tries = 0, restarted = false;
      for (let lost = false; tries < (lost ? 4 : 2); tries++) {
        if (lost && !restarted && await stale()) { restarted = true; spawn('figma-cli', ['daemon', 'restart'], { cwd: ROOT, encoding: 'utf8', timeout: 30000 }); }
        if (tries) await pause(retryMs * waits[tries - 1]);
        const r = spawn('figma-cli', ['eval', '--file', file], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, timeout });
        if (!r.error && r.status === 0) return r.stdout;
        why = r.error?.message ?? lastLine(r.stderr) ?? lastLine(r.stdout) ?? `exit ${r.status}`;
        lost = !r.error && LOST_FIGMA.test(`${r.stdout ?? ''}\n${r.stderr ?? ''}`);
        if (!lost && OUT_OF_TIME.test(`${r.stdout ?? ''}\n${r.stderr ?? ''}\n${r.error?.message ?? ''}`)) { tries++; break; }
      }
      throw new Error(`figma-cli eval did not finish, ${tries === 1 ? 'once' : tries === 2 ? 'twice' : `${tries} times`}: ${why}`);
    } finally { try { unlinkSync(file); } catch { /* gone */ } }
  };
}


// What to do when one component alone outlasts a call, said beside the call it can happen in.
const STOPPED = 'If Figma stops that call for time: --capture-script components light in its place reads the component it stopped on without its layer tree, and components skip leaves that one out by name. Then go on as before.';
// What --capture-import says. r: importCapture's or importComponents' result; dir relative to the project.
export function importLines(r, rel) {
  const kind = r.kind ?? 'vars', lines = [];
  for (const b of r.bad ?? []) lines.push(`❌ ${b}`);
  if (r.kept && !r.ok) { lines.push(r.kept); return lines; }
  if (r.wrong?.length) {
    const n = r.wrong.length;
    lines.push(`❌ ${n} value${n === 1 ? '' : 's'} read from Figma ${n === 1 ? 'is' : 'are'} none, so the snapshot was not written and the one before stays:`, ...r.wrong.slice(0, 10).map((w) => `   • ${w.at} is ${w.value}`), ...(n > 10 ? [`   … and ${n - 10} more`] : []));
    lines.push('NEXT: tell the person which values Figma gave no readable value for, by the names above. Never write one in by hand.');
    return lines;
  }
  const tool = 'run the script it writes unchanged with the Figma tool (use_figma)';
  if (!r.ok && kind === 'components' && r.v === 3) {
    if (r.older?.length) lines.push(`${r.older.length} component answer${r.older.length === 1 ? ' was' : 's were'} saved in a form before this one (${r.older.slice(0, 3).join(', ')}${r.older.length > 3 ? ', …' : ''}): the checksums are read again in the compact form; a component those answers hold whole is not read again.`);
    if (r.why === 'no answer saved yet') lines.push(`No component answer saved in ${rel} yet.`, `NEXT: run rms-design-system-engine --capture-script components sums, ${tool}, save its answer as it came to ${rel}/components-sums.json, then run rms-design-system-engine --capture-import again.`, STOPPED);
    else if (r.why === 'checksums') lines.push(`The checksums of ${r.read} of ${r.total} components read so far.`, `NEXT: run rms-design-system-engine --capture-script components sums (it goes on where the last answer stopped), ${tool}, save its answer as it came to ${rel}/components-sums-${r.next.page}.json, then run rms-design-system-engine --capture-import again.`, STOPPED);
    else if (r.changed?.length || r.gone?.length) {
      const some = (ids) => `${ids.slice(0, 5).join(', ')}${ids.length > 5 ? ', …' : ''}`;
      lines.push(`Figma changed after the checksums were read (${[r.changed?.length ? `${r.changed.length} component${r.changed.length === 1 ? '' : 's'}: ${some(r.changed)}` : '', r.gone?.length ? `no longer in the file: ${some(r.gone)}` : ''].filter(Boolean).join('; ')}).`);
      lines.push(`NEXT: run rms-design-system-engine --capture-script components sums new, ${tool}, save its answer as it came to ${rel}/components-sums.json, then read what --capture-import names.`);
    } else {
      lines.push(`${r.todo.length} of ${r.read} components still to read${r.slice ? ` (one too large for an answer, read in ${r.slice.slices} slices: slice ${r.slice.slice} next)` : ''}.`);
      lines.push(`NEXT: run rms-design-system-engine --capture-script components next, ${tool}, save its answer as it came to ${rel}/components-${r.pass}-${r.slot}.json, then run rms-design-system-engine --capture-import again. One at a time: each read takes the components the last one left, as many as fit.`);
    }
    return lines;
  }
  if (!r.ok) {
    const left = r.missing ?? [];
    if (r.changed?.length) lines.push(`Figma changed after the checksums were read (chunk ${r.changed.join(', ')}).`);
    const what = kind === 'components' ? 'component ' : '';
    lines.push(r.why === 'no answer saved yet' ? `No ${what}answer saved in ${rel} yet.` : `${left.length} of ${r.of} ${what}chunk${r.of === 1 ? '' : 's'} still to read: ${left.join(', ')}.`);
    if (r.older?.length) lines.push(`${r.older.length} answer${r.older.length === 1 ? ' was' : 's were'} saved in the form before (${r.older.slice(0, 3).join(', ')}${r.older.length > 3 ? ', …' : ''}): the checksums now are of the compact form, so read the chunks named again; the import clears the old answers.`);
    if (r.changed?.length) lines.push(`NEXT: run rms-design-system-engine --capture-script ${kind} sums${kind === 'components' ? ' new' : ''}, ${tool}, save its answer as it came to ${rel}/${kind}-sums.json, then read each chunk --capture-import names.`);
    else if (kind === 'components') lines.push(`NEXT: run rms-design-system-engine --capture-script components sums${r.why === 'no answer saved yet' ? '' : ' new'}, ${tool}, save its answer as it came to ${rel}/components-sums.json, then run rms-design-system-engine --capture-import again.`);
    else lines.push(`NEXT: for each, run rms-design-system-engine --capture-script ${kind} <chunk>, ${tool}, save its answer as it came to ${rel}/${kind}-<chunk>.json, then run rms-design-system-engine --capture-import again.`);
    return lines;
  }
  const n = r.counts;
  if (kind === 'vars') { lines.push(`✓ Figma's variables read in ${n.chunks} checked chunk${n.chunks === 1 ? '' : 's'}: ${n.colours} colours in ${n.modes} mode${n.modes === 1 ? '' : 's'}, ${n.sizing} sizes, ${n.textStyles} text styles, the scopes of ${n.scopes} variables → ${r.path}`); return lines; }
  const also = n.values || n.states ? `, the raw values of ${n.values}${n.skeleton ? `, the states of ${n.states} and how ${n.skeleton} are built` : ` and the states of ${n.states}`}` : '';
  lines.push(`✓ Figma's components read in ${n.chunks} checked chunk${n.chunks === 1 ? '' : 's'}: ${n.components} component${n.components === 1 ? '' : 's'} with ${n.variants} variants, the props of ${n.props}${also} → ${r.written.join(', ')}`);
  if (r.removed?.length) lines.push(`Taken out, no longer in Figma: ${r.removed.join(', ')}.`);
  if (r.noPage?.length) lines.push(`ℹ️  ${r.noPage.length} component${r.noPage.length === 1 ? '' : 's'} with no Figma page in what was read, so ${r.noPage.length === 1 ? 'its spec names' : 'their specs name'} no page in metadata.source: ${r.noPage.slice(0, 8).join(', ')}${r.noPage.length > 8 ? ', …' : ''}. rms-design-system-engine --capture-script components sums new records each one's page.`);
  if (r.errors?.length) lines.push(`⚠️  Not read in Figma, kept as it was: ${r.errors.map((e) => `${e.name} (${e.kind}: ${e.error})`).join('; ')}.`);
  for (const [k, names] of Object.entries(r.notRead ?? {})) lines.push(`ℹ️  ${names.length} component${names.length === 1 ? '' : 's'} not read for ${k === 'values' ? 'the raw values' : 'the states'} in this capture, and none before: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ', …' : ''}.`);
  if (r.statesKept) lines.push(`${componentFiles().states} kept as it was: it was not written per component, and ${r.statesKept.length} component${r.statesKept.length === 1 ? ' was' : 's were'} not read with their states. Read them all once: rms-design-system-engine --capture-script components sums new.`);
  if (r.added) lines.push(`ℹ️  Figma has ${r.added} more component${r.added === 1 ? '' : 's'} than when the checksums were read: rms-design-system-engine --capture-script components sums new reads ${r.added === 1 ? 'it' : 'them'} next time.`);
  if (r.unpublished?.length) lines.push(`Building blocks, not published in Figma's library (a name that starts with . or _): no page and no code of their own, but how they are built is checked: ${r.unpublished.join(', ')}.`);
  if (r.dupes?.length) lines.push(`⚠️  Two components share a name, the first one is kept: ${r.dupes.join(', ')}. Rename one in Figma.`);
  if (r.kept) lines.push(r.kept);
  return lines;
}
