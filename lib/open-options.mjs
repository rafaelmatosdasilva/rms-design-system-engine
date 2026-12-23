// open-options.mjs - an option typed as any text, in a component whose code only answers to a few values.
//
// size: string takes "medium" when the component only knows s, m and l: nothing refuses it, nothing is drawn for it,
// and nobody is told. The type is the one place an editor, a build and an agent all read, so the list belongs there.
// The code already holds that list, in what it does with the value: the keys of the map it looks it up in, the values
// it is compared with, the classes and attribute selectors its styles have for it. This reads them, in Vue, React,
// Angular and Web Components alike, and offers the closed list to write.
//
// An option meant to be open is left alone: one shown as text, handed to a plain element (href, placeholder), used as a
// measure in a style, or passed on as it is when the map has no entry for it. So is one whose type is a name the reader
// cannot open, and one the team keeps open with its reason (contract.authored.json, freeInputs). It is advice.
//
//   OPEN_OPTION_KINDS
//   answersTo(prop, { text, template, styles, others }) → { values, open } what the code does with the prop
//   openOptions(components, { kept }) → [{ kind, component, file, line, prop, type, values, unanswered, says, fix }]
//                                       components as code-grammar.mjs codeInputs gives them, each with its stories
//   openOptionsOf(ROOT, cfg, { figmaProps, counted }) → the same for the project's components; counted false when a
//                                       run reads them again for something else (the catalog), so none counts twice
//   openOptionLines(findings, { top }) → the lines a run prints
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { noteFired, uncounted } from './check-fires.mjs';
import { frameworkOfFile } from './own-behaviour.mjs';

export const OPEN_OPTION_KINDS = ['open-option'];

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const noComments = (t) => String(t ?? '').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:\\'"`])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
const VALUE = /^[A-Za-z0-9][\w-]*$/;
// More than this is a catalogue (every icon's name), not a choice a type lists by hand.
const MOST = 24;
// Content, an address or an identity by its name: open by nature.
const OPEN_NAME = /^(id|name|value|modelvalue|defaultvalue|text|href|to|src|alt|url|placeholder|description|message|children|content|query|key|for|htmlfor|locale|lang|path|class|classname|style|styles|sx|css)$|(label|title|text|id|url|name|class|classname|message|path)$|^(aria|data)[-A-Z]/i;

// The keys of the object literal whose { is at `open`, at its own level, quoted ones as written.
function ownKeys(text, open) {
  const keys = [];
  let depth = 0, fresh = true;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (depth === 1 && fresh) {
      const k = /^\s*(?:(['"`])([^'"`]+)\1|([A-Za-z_$][\w$]*|\d+))\s*:/.exec(text.slice(i, i + 200));
      if (k) { keys.push(k[2] ?? k[3]); i += k[0].length - 1; fresh = false; continue; }
      if (/\S/.test(ch) && ch !== ',') fresh = false;
    }
    if (ch === "'" || ch === '"' || ch === '`') { for (i++; i < text.length && text[i] !== ch; i++) if (text[i] === '\\') i++; continue; }
    if ('{[('.includes(ch)) { depth++; if (depth === 1) fresh = true; } else if ('}])'.includes(ch)) { if (--depth === 0) break; } else if (ch === ',' && depth === 1) fresh = true;
  }
  return keys;
}
const closing = (t, open) => { let d = 0; for (let i = open; i < t.length; i++) { if (t[i] === '{') d++; else if (t[i] === '}' && --d === 0) return i; } return t.length; };

// Tags with their attributes, so a value handed to a plain element is told from one handed to another component.
const TAG = /<([A-Za-z][\w.-]*)((?:[^<>"'`{}]|"[^"]*"|'[^']*'|`[^`]*`|\{(?:[^{}]|\{[^{}]*\})*\}|=>)*)>/g;

export function answersTo(prop, { text = '', template = '', styles = [], others = [], framework = null } = {}) {
  const src = noComments(`${text}\n${template ?? ''}`), css = noComments([...styles, text].join('\n'));
  const p = esc(prop), P = `(?<![\\w$.'"\`-])(?:(?:this|props|self|\\$props)\\.)?${p}(?:\\(\\))?(?![\\w$-])`;
  const values = new Set(), add = (list) => { for (const v of list) if (VALUE.test(v)) values.add(v); };

  // Shown, handed on or measured with: open on purpose.
  const shown = new RegExp(`\\{\\{\\s*${P}\\s*(?:\\|[^}]*)?\\}\\}|>[^<>{}\`]*\\$?\\{\\s*${P}\\s*\\}\\s*(?:<|[^<>{}]*<\\/)`);
  if (shown.test(src)) return { values: [], open: 'shown as text' };
  if (new RegExp(`\\]\\s*(?:\\?\\?|\\|\\|)\\s*${P}`).test(src)) return { values: [], open: 'passed on when it has no entry' };
  if (new RegExp(`\\$\\{\\s*${P}\\s*\\}(?:px|r?em|%|v[hw]|ms|s)\\b|${P}\\s*\\+\\s*['"\`](?:px|r?em|%)|\\b(?:parseInt|parseFloat|Number)\\(\\s*${P}`).test(src)) return { values: [], open: 'a measure' };
  if (new RegExp(`\\b(?:style|styleMap)\\b[^\\n]{0,20}[={(]\\s*["'{(]*\\{?[^{}\\n]*:\\s*${P}\\s*[,}]`).test(src)) return { values: [], open: 'a value in a style' };
  for (const m of src.matchAll(TAG)) {
    if (/[A-Z.-]/.test(m[1])) continue;
    const a = new RegExp(`(?:^|\\s)(?::|v-bind:|\\.|\\?)?\\[?([\\w.:-]+)\\]?\\s*=\\s*(?:"\\s*${P}\\s*"|'\\s*${P}\\s*'|\\{\\s*${P}\\s*\\}|["']?\\$\\{\\s*${P}\\s*\\}["']?|"\\{\\{\\s*${P}\\s*\\}\\}")`, 'g');
    for (const x of m[2].matchAll(a)) if (!/^(?:attr\.)?(class|className|key|ref|part|data-[\w-]+)$/.test(x[1])) return { values: [], open: `the ${x[1]} of a <${m[1]}>` };
  }

  // Looked up in a map: MAP[size], MAP[size ?? 'm'], { s: 1, m: 2 }[size].
  for (const m of src.matchAll(new RegExp(`(?:\\b([A-Za-z_$][\\w$]*)|(\\}))\\s*(?:\\?\\.)?\\[\\s*${P}(?:\\s*(?:\\?\\?|\\|\\||as\\b)[^\\]]*)?\\s*\\]`, 'g'))) {
    if (m[1]) {
      const at = new RegExp(`(?:^|[^\\w$.])${esc(m[1])}\\s*(?::[^=;\\n]{0,200})?=\\s*(?:Object\\.freeze\\(\\s*)?\\{`).exec(src);
      if (at) add(ownKeys(src, at.index + at[0].length - 1));
    } else {
      let d = 0, i = m.index;
      for (; i >= 0; i--) { if (src[i] === '}') d++; else if (src[i] === '{' && --d === 0) break; }
      if (i >= 0) add(ownKeys(src, i));
    }
  }
  // Compared with, listed, or switched on.
  for (const m of src.matchAll(new RegExp(`${P}\\s*[!=]==?\\s*(['"\`])([^'"\`]+)\\1`, 'g'))) add([m[2]]);
  for (const m of src.matchAll(new RegExp(`(['"\`])([^'"\`]+)\\1\\s*[!=]==?\\s*${P}`, 'g'))) add([m[2]]);
  for (const m of src.matchAll(new RegExp(`\\[([^\\[\\]]*)\\]\\s*\\.includes\\(\\s*${P}\\s*\\)`, 'g'))) add([...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map((x) => x[1]));
  for (const m of src.matchAll(new RegExp(`\\bswitch\\s*\\(\\s*${P}\\s*\\)\\s*\\{`, 'g'))) {
    const open = m.index + m[0].length - 1;
    add([...src.slice(open, closing(src, open)).matchAll(/\bcase\s+['"`]([^'"`]+)['"`]\s*:/g)].map((x) => x[1]));
  }
  // A class built from it (btn--${size}, 'btn--' + size), and the classes the styles have for it. A class another line
  // writes whole (btn--disabled) is not one of its values, and one two props share says nothing of either.
  const prefixes = (q) => [...src.matchAll(new RegExp(`([A-Za-z_][\\w-]*[-_])(?:\\$\\{\\s*${q}[^}]*\\}|['"\`]\\s*\\+\\s*${q})`, 'g'))].map((m) => m[1]);
  const theirs = new Set(others.flatMap((o) => prefixes(P.replace(p, esc(o)))));
  for (const pre of new Set(prefixes(P))) {
    if (theirs.has(pre)) continue;
    add([...css.matchAll(new RegExp(`\\.${esc(pre)}([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?![\\w-])`, 'g'))].map((m) => m[1])
      .filter((v) => !new RegExp(`['"\`\\s.]${esc(pre + v)}['"\`\\s]\\s*(?::|\\]|,|\\)|&&|=)`).test(noComments(text).split(/<style\b[\s\S]*?(?:<\/style\b[^>]*>|$)|css`[\s\S]*?`/i).join(''))));
  }
  // An attribute its styles select on: its own on a custom element, else a data- one it is written to.
  const own = framework === 'lit' || framework === 'web-components' || framework === 'angular', names = [...new Set([prop, kebab(prop), prop.toLowerCase()])];
  for (const n of [...names.map((x) => `data-${x}`), ...(own ? names : [])]) {
    add([...css.matchAll(new RegExp(`\\[${esc(n)}\\s*=\\s*(['"]?)([\\w-]+)\\1\\s*\\]`, 'g'))].map((m) => m[2]));
  }
  return { values: [...values], open: null };
}

// Whether the prop takes any text: its type says so, or nothing says anything (a plain JavaScript component, a field
// that only has a text to start with). A type written as a name is one the reader did not open: never called open.
function takesAnyText(prop, e, text, framework, file) {
  if (Array.isArray(e?.options) && e.options.length) return null;
  const t = noComments(text), p = esc(prop);
  if (new RegExp(`\\b${p}['"]?\\s*[?!]?\\s*:\\s*(?!(?:String|Number|Boolean|Object|Array|Function|Date)\\b)(?:[A-Z][\\w$]*|\\(?\\s*['"\`][^'"\`]*['"\`]\\s*\\|)`).test(t)) return null;
  if (new RegExp(`\\b${p}\\s*:\\s*(?:PropTypes|T)\\.oneOf|\\b${p}\\s*:\\s*\\{[^{}]*(?:\\bas\\s|\\bvalidator\\b)|\\b${p}\\s*:\\s*String\\s+as\\b|\\b${p}\\s*=\\s*input(?:\\.required)?<(?!\\s*(?:string|any|unknown)\\s*[>,])`).test(t)) return null;
  if (new RegExp(`\\{[^{}\\n]*['"][^{}\\n]*\\|[^{}\\n]*\\}(?:\\s*\\[?(?:props\\.)?${p}\\b|\\s*\\*\\/\\s*(?:this\\.)?${p}\\b)`).test(text)) return null;
  const type = String(e?.type ?? '').trim().toLowerCase();
  if (/^(string|any|unknown)$/.test(type)) return type;
  if (type || (e?.default !== undefined && typeof e.default !== 'string')) return null;
  if (/\.jsx?$/.test(file) || (framework === 'vue' && !/<script\b[^>]*\blang\s*=\s*["']tsx?["']/.test(text))) return 'untyped';
  return framework === 'angular' || framework === 'lit' || framework === 'web-components' ? (typeof e?.default === 'string' ? 'string' : null) : null;
}

// How the closed list is written where this component is written.
function written(prop, values, { framework, text, file }) {
  const union = values.map((v) => `'${v}'`).join(' | '), list = `[${values.map((v) => `'${v}'`).join(', ')}]`;
  if (framework === 'vue' && !/defineProps\s*</.test(text)) return `validator: (v) => ${list}.includes(v)`;
  if (/\.(jsx?|mjs)$/.test(file)) return framework === 'react' ? `${prop}: PropTypes.oneOf(${list})` : `/** @type {${union}} */`;
  return `${prop}: ${union}`;
}

export function openOptions(components = [], { kept = {} } = {}) {
  const out = [];
  for (const c of components) {
    const framework = frameworkOfFile(c.file, c.text);
    if (!framework) continue;
    const props = Object.entries(c.api?.props ?? c.api ?? {}), free = new Set(Object.keys(kept?.[c.name]?.freeInputs ?? {}).map(norm));
    for (const [prop, e] of props) {
      if (OPEN_NAME.test(prop) || free.has(norm(prop))) continue;
      const type = takesAnyText(prop, e, c.text, framework, c.file);
      if (!type) continue;
      const { values: found, open } = answersTo(prop, { text: c.text, template: c.template, styles: (c.styles ?? []).map((s) => s.text), others: props.map(([n]) => n).filter((n) => n !== prop), framework });
      if (open || found.length < 2) continue;
      const values = [...found];
      if (typeof e?.default === 'string' && VALUE.test(e.default) && !values.includes(e.default)) values.unshift(e.default);
      if (values.length > MOST) continue;
      // What its stories and Figma use that the code has nothing for: each is drawn as if it were not said.
      const known = new Set(values.map(norm)), unanswered = [];
      const ask = (v, from) => { if (VALUE.test(v) && !known.has(norm(v)) && !unanswered.some((u) => norm(u.value) === norm(v))) unanswered.push({ value: v, from }); };
      const args = new RegExp(`(?:\\b${esc(prop)}\\s*:\\s*|[\\s:]${esc(prop)}=)["'{]*['"\`]([\\w-]+)['"\`]`, 'g');
      for (const s of c.stories ?? []) for (const m of noComments(s.text).matchAll(args)) ask(m[1], 'a story');
      for (const [n, f] of Object.entries(c.figmaProps ?? {})) if (norm(n.replace(/#.*$/, '')) === norm(prop)) for (const v of f?.variantOptions ?? f?.options ?? []) if (typeof v === 'string') ask(v, 'Figma');
      const fix = written(prop, values, { framework, text: c.text, file: c.file });
      // Where it is declared: in a Vue file its script, never the template above it.
      const from = framework === 'vue' ? Math.max(0, c.text.search(/<script\b/)) : 0;
      const at = new RegExp(`(?:^|[^\\w$.-])${esc(prop)}['"]?\\s*[?!]?\\s*[:=,}]`).exec(c.text.slice(from));
      const line = at ? c.text.slice(0, from + at.index + 1).split('\n').length : 1;
      out.push({ kind: 'open-option', component: c.name, file: c.file, line, prop, type, values, unanswered, fix,
        says: `${prop} ${type === 'untyped' ? 'has no type' : `takes ${type === 'string' ? 'any text' : 'anything'}`}, and the code answers only to ${values.join(', ')}${unanswered.length ? `; ${unanswered.map((u) => `${u.value} (${u.from})`).join(', ')} ${unanswered.length === 1 ? 'draws' : 'draw'} nothing of ${unanswered.length === 1 ? 'its' : 'their'} own` : ''}` });
    }
  }
  return noteFired('open-options.mjs', out, { kinds: OPEN_OPTION_KINDS });
}

export async function openOptionsOf(ROOT, cfg = {}, { figmaProps = null, counted = true } = {}) {
  const read = (p) => { try { return readFileSync(resolve(ROOT, p), 'utf8'); } catch { return ''; } };
  const json = (p) => { try { return JSON.parse(read(p)); } catch { return {}; } };
  const { codeInputs } = await import('./code-grammar.mjs');
  const comps = await codeInputs(ROOT, cfg, { figmaProps: figmaProps ?? json(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') });
  const authored = json(cfg.contracts?.authored ?? 'contract.authored.json');
  const find = () => openOptions(comps, { kept: authored.components ?? {} });
  return counted ? find() : uncounted(find);
}

export function openOptionLines(findings = [], { top = 5 } = {}) {
  if (!findings.length) return [];
  const n = findings.length;
  const out = [`${n} option${n === 1 ? ' takes' : 's take'} any text where the code only answers to a few values (advice). A closed list lets the editor, the build and an agent refuse the rest.`];
  for (const f of findings.slice(0, top)) out.push(`  ${f.component} (${f.file}:${f.line}): ${f.says}. Write ${f.fix}`);
  if (n > top) out.push(`  … and ${n - top} more, on the control center's Rules page.`);
  out.push('  One meant to be open is kept with its reason in contract.authored.json (freeInputs).');
  return out;
}
