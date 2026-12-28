// sass-settings.mjs - the Sass setting a system's font family comes from, when its CSS writes the family out and no custom
// property holds it. A setting is a variable a package lets be set (`!default`), or an entry of a map that is one.
//
//   sassFontSetting(root, family) → { name: '$font-family-sans', key: null | 'sans', from: '@acme/type', stack } or null
//   editorSettings(root, view)    → { settings: { font } } for the theme editor, {} when a token holds the family or none is sure
//
// Named only when it is certain: one setting, in the system's own source or in a package of its own scope, whose value is
// the family's whole stack as the CSS writes it. Two that hold it, or none, name nothing: a wrong setting is worse than none.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isTestFolder } from './test-files.mjs';

const SKIP = /^(node_modules|vendor|dist|build|out|examples?|\..*)$/i;
const MOST = 4000;   // files read in all: past it nothing is certain, so nothing is named

function scssFiles(dir, out) {
  let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const f of list) {
    if (out.length > MOST) return out;
    if (f.isDirectory()) { if (!SKIP.test(f.name) && !isTestFolder(f.name)) scssFiles(join(dir, f.name), out); } else if (/\.scss$/i.test(f.name)) out.push(join(dir, f.name));
  }
  return out;
}

// Comments blanked, quotes and brackets kept: a // inside a quoted address is no comment.
const bare = (scss) => scss.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '/' ? ' ' : m));
// A stack as it reads, whatever wrote it: unquote("…") and quoting put aside.
const plain = (v) => String(v).replace(/^(?:string\.)?unquote\(\s*(["'])([\s\S]*)\1\s*\)$/, '$2').replace(/["']/g, '').replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim().toLowerCase();

// A text cut at the commas of its own level.
function parts(text) {
  const out = []; let deep = 0, quote = '', from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (quote) { if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(') deep++;
    else if (c === ')') deep--;
    else if (c === ',' && !deep) { out.push(text.slice(from, i)); from = i + 1; }
  }
  return [...out, text.slice(from)].map((x) => x.trim()).filter(Boolean);
}

// The settings one file declares at its top level: → [{ name, value }]
function settingsIn(scss) {
  const text = bare(scss), out = []; let deep = 0, quote = '', from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (quote) { if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '{' || c === '(') deep++;
    else if (c === '}' || c === ')') { deep--; if (c === '}' && !deep) from = i + 1; }
    else if (c === ';' && !deep) { const m = /^\s*(\$[\w-]+)\s*:\s*([\s\S]*?)\s*!default\s*$/.exec(text.slice(from, i)); if (m) out.push({ name: m[1], value: m[2] }); from = i + 1; }
  }
  return out;
}

export function sassFontSetting(root, family) {
  const stack = plain(family ?? '');
  if (!stack.includes(',')) return null;   // one name alone is said in many places: a whole stack is not
  let name = null; try { name = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name ?? null; } catch { return null; }
  const scope = /^(@[^/]+)\//.exec(name ?? '')?.[1], at = scope ? join(root, 'node_modules', scope) : null;
  let own = []; try { own = at && existsSync(at) ? readdirSync(at).sort() : []; } catch { /* none installed */ }
  const found = new Map(); let read = 0;
  for (const [from, dir] of [[name, root], ...own.filter((n) => `${scope}/${n}` !== name).map((n) => [`${scope}/${n}`, join(at, n)])]) {
    const files = scssFiles(dir, []); if ((read += files.length) > MOST) return null;
    for (const f of files) {
      let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
      if (!/!default/.test(text)) continue;
      for (const s of settingsIn(text)) {
        if (plain(s.value) === stack) found.set(`${from} ${s.name}`, { name: s.name, key: null, from });
        else if (/^\([\s\S]*\)$/.test(s.value)) for (const e of parts(s.value.slice(1, -1))) {
          const m = /^(["']?)([\w-]+)\1\s*:\s*([\s\S]+)$/.exec(e);
          if (m && plain(m[3]) === stack) found.set(`${from} ${s.name} ${m[2]}`, { name: s.name, key: m[2], from });
        }
      }
    }
  }
  return found.size === 1 ? { ...[...found.values()][0], stack: String(family) } : null;
}

export function editorSettings(root, view = {}) {
  const family = view.typeFromCode?.family, font = family && !view.tokens?.typeFamily?.var ? sassFontSetting(root, family) : null;
  return font ? { settings: { font } } : {};
}
