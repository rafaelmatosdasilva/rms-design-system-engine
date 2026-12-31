// type-shapes.mjs - what a prop's own type says it takes, in words a page can be written from: the fields of a list's
// items and of an object, from the type the code declares, however it is written:
//   data: ChartData                        (a web component's declarations, a React or Svelte props type)
//   items: { type: Array as PropType<Item[]> }   (Vue)     ·     items = input<Item[]>([])   (Angular)
// A card that says "ChartData" sends whoever writes the page to guess, and a wrong guess draws an empty chart.
//
//   shapeOf(prop, text, { read })  → "{ labels: list of text, datasets: list of { label: text, values: list of number } }"
//                                    or null when the type names no fields (text, a number, a function, one not found)
//   read(from) gives the text of a file the types are imported from, or null
//
// Pure but for read. It reads what is written, and says nothing where it cannot: never a guess.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (t) => String(t ?? '').replace(/\/\*[\s\S]*?\*\/\s*/g, (x) => (/@deprecated/.test(x) ? '/*old*/' : '\n')).replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const OPEN = '([{<', CLOSE = ')]}>';

// Split at the top level only, whatever the brackets hold. An arrow's ">" closes nothing.
function split(s, seps) {
  const out = []; let depth = 0, from = 0, quote = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === quote && s[i - 1] !== '\\') quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (OPEN.includes(c)) depth++;
    else if (CLOSE.includes(c) && !(c === '>' && s[i - 1] === '=')) depth--;
    else if (!depth && seps.includes(c)) { out.push(s.slice(from, i)); from = i + 1; }
  }
  return [...out, s.slice(from)].map((x) => x.trim()).filter(Boolean);
}
// What stands from i to where its statement ends: a ";" or a line that starts another, outside every bracket.
function until(s, i) {
  let depth = 0, quote = null;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (quote) { if (c === quote && s[k - 1] !== '\\') quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (OPEN.includes(c)) depth++;
    else if (CLOSE.includes(c) && !(c === '>' && s[k - 1] === '=')) { if (!depth) return s.slice(i, k).trim(); depth--; }
    else if (!depth && (c === ';' || c === ',')) return s.slice(i, k).trim();
    else if (!depth && (c === '\n' || c === '=') && s[k + 1] !== '>' && s.slice(i, k).trim() && !/[|&:=]\s*$/.test(s.slice(i, k)) && !/^\s*[|&]/.test(s.slice(k + 1))) return s.slice(i, k).trim();
  }
  return s.slice(i).trim();
}

function declared(name, t) {
  const face = new RegExp(`\\binterface\\s+${esc(name)}\\b(?:\\s*<[^{]*?>)?(?:\\s+extends\\s+([^{]+))?\\s*(?=\\{)`).exec(t);
  if (face) return { text: until(t, face.index + face[0].length), also: face[1] ? split(face[1], ',') : [] };
  const type = new RegExp(`\\btype\\s+${esc(name)}\\b(?:\\s*<[^=]*?>)?\\s*=\\s*`).exec(t);
  return type ? { text: until(t, type.index + type[0].length), also: [] } : null;
}
function find(name, t, read, seen = new Set()) {
  const own = declared(name, t);
  if (own) return { ...own, t };
  for (const m of t.matchAll(/\b(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const hit = m[1].split(',').map((x) => /^\s*(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(x)).find((x) => x && (x[2] ?? x[1]) === name);
    if (!hit || seen.has(m[2])) continue;
    seen.add(m[2]);
    const other = read(m[2]);
    const there = other && find(hit[1], bare(other), read, seen);
    if (there) return there;
  }
  return null;
}

const PLAIN = { string: 'text', number: 'number', boolean: 'true or false', Date: 'date', null: 'null' };
// → { say, fields } fields is true once a field was named
function say(type, t, read, depth = 0, seen = []) {
  const s = type.trim().replace(/^\|\s*/, '').replace(/^readonly\s+/, '');
  const any = split(s, '|').filter((x) => x !== 'undefined');
  if (any.length > 1) {
    const each = any.map((x) => say(x, t, read, depth, seen));
    return { say: [...new Set(each.map((x) => x.say))].join(' or '), fields: each.some((x) => x.fields) };
  }
  if (any.length === 1 && any[0] !== s) return say(any[0], t, read, depth, seen);
  if (/^\([\s\S]*\)$/.test(s) && split(s.slice(1, -1), '').length) return say(s.slice(1, -1), t, read, depth, seen);
  const list = /^([\s\S]+)\[\]$/.exec(s)?.[1] ?? /^(?:Readonly)?Array\s*<([\s\S]+)>$/.exec(s)?.[1];
  if (list) { const of = say(list, t, read, depth, seen); return { say: `list of ${/ or /.test(of.say) && !/^\{/.test(of.say) ? `(${of.say})` : of.say}`, fields: of.fields }; }
  if (/^\{/.test(s)) {
    if (depth > 3) return { say: 'object', fields: false };
    const fields = [];
    for (const line of split(s.slice(1, -1), ';,\n')) {
      const m = /^(\/\*old\*\/\s*)?(?:readonly\s+)?['"]?([\w$-]+)['"]?(\?)?\s*:\s*([\s\S]+)$/.exec(line);
      if (!m || m[1]) continue;   // one the code calls deprecated is not offered
      fields.push(`${m[2]}${m[3] ? '?' : ''}: ${say(m[4], t, read, depth + 1, seen).say}`);
    }
    return fields.length ? { say: `{ ${fields.join(', ')} }`, fields: true } : { say: 'object', fields: false };
  }
  if (PLAIN[s]) return { say: PLAIN[s], fields: false };
  if (/^(['"`]).*\1$|^-?[\d.]+$|^(true|false)$/.test(s)) return { say: s.replace(/^["`]|["`]$/g, "'"), fields: false };
  if (/^[A-Za-z_$][\w$]*$/.test(s) && !seen.includes(s)) {
    const d = find(s, t, read);
    if (d) {
      const own = say(d.text, d.t, read, depth, [...seen, s]);
      const also = d.also.map((x) => say(x, d.t, read, depth, [...seen, s])).filter((x) => /^\{ /.test(x.say));
      return also.length && /^\{ /.test(own.say) ? { say: `{ ${[...also, own].map((x) => x.say.slice(2, -2)).join(', ')} }`, fields: true } : own;
    }
  }
  return { say: s.length > 60 ? `${s.slice(0, 57)}…` : s.replace(/\s+/g, ' '), fields: false };
}

export function shapeOf(prop, text, { read = () => null, max = 420 } = {}) {
  const t = bare(text), p = esc(prop);
  const type = [
    new RegExp(`\\b${p}\\s*:\\s*\\{[^{}]*?\\btype\\s*:\\s*[\\w\\s]*?\\bas\\s+(?:\\(\\)\\s*=>\\s*|PropType\\s*<)`),
    new RegExp(`\\b${p}\\s*=\\s*(?:input|model)(?:\\.required)?\\s*<`),
    new RegExp(`(?:^|[\\s;{,(])(?:readonly\\s+)?['"]?${p}['"]?[?!]?\\s*:\\s*(?!\\s*\\{[^}]*\\btype\\s*:)`),
  ].map((re) => { const m = re.exec(t); return m ? until(t, m.index + m[0].length) : null; }).find((x) => x && !/^(Array|Object|String|Number|Boolean|Function)$/.test(x));
  if (!type || /=>/.test(type)) return null;
  const said = say(type, t, read);
  return said.fields ? (said.say.length > max ? `${said.say.slice(0, max - 1)}…` : said.say) : null;
}
