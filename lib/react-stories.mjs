// A React component drawn as its own team shows it: the story beside its file (Storybook's CSF), run in the drawing page
// (react-harness.mjs) when the component alone draws nothing to see - a list with no items, a table with no rows, a panel
// that holds what the page puts in it. The story is the project's own code, imported by its own build; what it needs of
// Storybook, or of files that are not there (its docs page, an addon, a decorator), stands empty, so it draws without it.
//
//   storyOf(file, name)        → { file, story } | null   the story that shows the component in that file
//   storiesOf(file, name)      → [file]   every story file that is this component's: named as its file is, or whose meta says
//                                it shows it
//   storyWrites(file, name)    → (prop) => boolean   whether that story's file writes the prop
//   storiesUsing(file, tags)   → { using, near }   the stories whose own code writes <Tag> (a part shown inside its whole),
//                                and the plainest story of each file beside it
//   storyGivesId(file, tag)    → whether a story beside it writes an id on it (<Field id="a">)
//   missingShapes(text, api)   → [[prop, 'list' | 'object' | null]]   what the code reads into and cannot do without
//   storyImports(code, has)    → the story's code with the imports has(spec) refuses standing empty
//   storyPlugin(files, vite)   → the Vite plugin that reads those files so (a .js story's JSX too, by that Vite's own
//                                compiler: Vite reads JSX only in a file named for it)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { slashed } from './shown-path.mjs';

const STORY = /\.stories\.[jt]sx?$/;
const OTHER = /skeleton|playground|feature-?flag|snapshot|^test/i;   // a story of something else: its loading look, an experiment
const filesIn = (dir) => { try { return readdirSync(dir).filter((f) => STORY.test(f) && !OTHER.test(f)).sort().map((f) => join(dir, f)); } catch { return []; } };

// What a component's file is named for: Shelf of Shelf.tsx, Shelf.vue, shelf.component.ts and Shelf/index.ts.
const stemOf = (file) => { const b = basename(file).replace(/(?:\.component)?\.(?:[jt]sx?|vue)$/, ''); return b === 'index' ? basename(dirname(file)) : b; };
// name: the component's, or the class its file exports (ShelfComponent), as the story's meta says it.
export function storyOf(file, name = '') {
  const dir = dirname(file), stem = stemOf(file);
  const near = [...filesIn(dir), ...filesIn(join(dir, 'stories')), ...filesIn(join(dir, '__stories__'))];
  const of = (f) => basename(f).replace(STORY, '').toLowerCase(), want = [stem, name].map((n) => String(n).toLowerCase()).filter(Boolean);
  const shows = (f) => { try { return new RegExp(`\\bcomponent\\s*:\\s*(?:${[stem, name].map((n) => String(n).replace(/[^\w$]/g, '')).filter(Boolean).join('|')})\\s*[,}\\n]`).test(readFileSync(f, 'utf8')); } catch { return false; } };
  // Its own file by name, else the plainest of several (table-basic), else the one whose meta names the component.
  const hit = near.find((f) => want.includes(of(f))) ?? near.find((f) => new RegExp(`^${want[0].replace(/[^\w]/g, '')}[-.](?:basic|default)$`).test(of(f))) ?? near.find(shows);
  if (!hit) return null;
  const names = [...readFileSync(hit, 'utf8').matchAll(/\bexport\s+(?:const|function)\s+([A-Z][\w$]*)/g)].map((m) => m[1]);
  const story = names.find((n) => n === 'Default') ?? names.find((n) => !OTHER.test(n));
  return story ? { file: hit, story } : null;
}

export function storiesOf(file, name = '') {
  const dir = dirname(file), want = [stemOf(file), name].map((n) => String(n).toLowerCase()).filter(Boolean);
  const names = [...new Set([stemOf(file), name].map((n) => String(n).replace(/[^\w$]/g, '')).filter(Boolean))];
  const shows = new RegExp(`\\bcomponent\\s*:\\s*(?:${names.join('|')})(?:Component|Element)?\\s*[,}\\n]`);
  const all = [dir, join(dir, 'stories'), join(dir, '__stories__')].flatMap((d) => { try { return readdirSync(d).filter((f) => STORY.test(f)).sort().map((f) => join(d, f)); } catch { return []; } });
  return all.filter((f) => { if (want.includes(basename(f).replace(STORY, '').replace(/\.component$/, '').toLowerCase())) return true; try { return shows.test(readFileSync(f, 'utf8')); } catch { return false; } });
}

// Whether the story that shows a component writes a prop of it, so it can start on another value than the code's own default.
export function storyWrites(file, name = '') {
  const stem = stemOf(file);
  const files = [storyOf(file, name)?.file, ...(/^[A-Z]\w*$/.test(stem) ? storiesUsing(file, [stem]).using ?? [] : []).map((u) => u.file)].filter(Boolean);
  const text = [...new Set(files)].map((f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } }).join('\n');
  return (prop) => !!text && new RegExp(`(?<![\\w$.-])${String(prop).replace(/[^\w$]/g, '')}(?:\\s*[=:]|(?=\\s*(?:/?>|[a-zA-Z-]+=|\\n)))`).test(text);
}

// A part has no story of its own: a table's cell, a header's panel are shown inside the whole they belong to. The stories
// that write it are found by its tag (<Cell, <Table.Cell), beside its file first, then in the folders beside that one.
const BASIC = /[-.](?:basic|default)\.stories\./i;
const exportsIn = (text) => [...text.matchAll(/\bexport\s+(?:const|function)\s+(_?[A-Za-z][\w$]*)/g)].map((m, i, all) => ({ story: m[1], text: text.slice(m.index, all[i + 1]?.index) }));
// The plainest first: a file named for the basic look, a story named Default.
// written: how a template names it, where that is no JSX tag (elementTag).
export function storiesUsing(file, tags = [], { max = 4, written = null } = {}) {
  const dir = dirname(file), here = [dir, join(dir, 'stories'), join(dir, '__stories__')];
  const beside = here.flatMap(filesIn);
  const up = dirname(dir);
  const others = () => { try { return readdirSync(up, { withFileTypes: true }).filter((d) => d.isDirectory() && join(up, d.name) !== dir && d.name !== 'node_modules').flatMap((d) => [join(up, d.name), join(up, d.name, 'stories'), join(up, d.name, '__stories__')]).concat([up, join(up, 'stories'), join(up, '__stories__')]).flatMap(filesIn); } catch { return []; } };
  const names = [...new Set(tags)].filter((t) => /^[A-Z][\w$]*$/.test(t));
  const tag = written ?? (names.length ? new RegExp(`<(?:[\\w$]+\\.)*(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w$.])`) : null);
  const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
  const plain = (l) => l.find((s) => s.story === 'Default') ?? l.find((s) => !OTHER.test(s.story)) ?? null;
  const withTag = (files) => files.flatMap((f) => {
    const text = read(f); if (!tag?.test(text)) return [];
    const all = exportsIn(text), own = all.filter((s) => tag.test(s.text) && !OTHER.test(s.story)), first = plain(own) ?? plain(all);
    return [first, ...own.filter((s) => s !== first)].filter(Boolean).map((s, i) => ({ file: f, story: s.story, i }));
  }).sort((a, b) => a.i - b.i || Number(BASIC.test(b.file)) - Number(BASIC.test(a.file)) || Number(b.story === 'Default') - Number(a.story === 'Default')).map(({ file: f, story }) => ({ file: f, story }));
  const using = withTag(beside);
  if (!using.length && tag) using.push(...withTag(others()));
  const near = beside.flatMap((f) => { const hit = plain(exportsIn(read(f))); return hit ? [{ file: f, story: hit.story }] : []; });
  return { using: using.slice(0, max), near: near.slice(0, 2) };
}

// A custom element as a story's template writes it: by its tag, or with its library's prefix filled in (<${prefix}-tile).
export function elementTag(tag) {
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), t = String(tag ?? '');
  return /^[a-z][a-z0-9]*-[a-z0-9-]*$/.test(t) ? new RegExp(`<(?:${esc(t)}|\\$\\{[^{}]+\\}${esc(t.slice(t.indexOf('-')))})(?![\\w-])`) : null;
}

// An id its code never names, handed on with the rest of its props (...other): its label and its field are joined by it, and
// only what uses the component says it takes one.
export function storyGivesId(file, tag) {
  const dir = dirname(file); if (!/^[A-Z][\w$]*$/.test(String(tag ?? ''))) return false;
  const at = new RegExp(`<${tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s(?:[^<>]|=>)*?\\bid=`);
  return [dir, join(dir, 'stories'), join(dir, '__stories__')].flatMap(filesIn).some((f) => { try { return at.test(readFileSync(f, 'utf8')); } catch { return false; } });
}

// The props a component's code reads into (state.value, items.filter) with nothing said for when they are not given, and
// the ones it declares it cannot do without: what kind of thing each is, as the code uses it.
const LISTS = 'filter|map|forEach|reduce|some|every|find|findIndex|includes|slice|join|flatMap|sort|concat|length';
export function missingShapes(text = '', api = {}) {
  const src = String(text).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/g, '$1');
  const out = [];
  for (const [k, d] of Object.entries(api.props ?? {})) {
    if (!/^[A-Za-z_$][\w$]*$/.test(k) || k === 'children' || d.default != null || d.options?.length || /^on[A-Z]/.test(k)) continue;
    const id = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), at = `(?:\\bprops\\.|(?<![\\w$.'"\`-]))${id}`;
    const list = new RegExp(`${at}\\??\\.(?:${LISTS})\\b|\\.\\.\\.(?:props\\.)?${id}\\s*\\]`).test(src) || /\[\]\s*$|^(?:Readonly)?Array\b/.test(String(d.type ?? ''));
    const object = new RegExp(`${at}\\.[A-Za-z_$]`).test(src);
    if (list || object || d.required) out.push([k, list ? 'list' : object ? 'object' : null]);
  }
  return out;
}

const EMPTY = `const __dseEmpty = new Proxy(function (p) { return (p && p.children) || null; }, { get: (t, k) => (k === 'toString' ? () => '' : typeof k === 'symbol' || k in t || /^(\\$\\$typeof|defaultProps|propTypes|contextTypes|contextType|childContextTypes|getDerivedStateFromProps|displayName|then|nodeType|_\\$lit\\w*\\$)$/.test(k) ? t[k] : __dseEmpty) });\n`;
const NG_STORY = `const { NAMES } = new Proxy({ moduleMetadata: (m) => ({ __dseMeta: m }), argsToTemplate: (a) => Object.entries(a || {}).filter(([, v]) => v !== undefined).map(([k, v]) => (typeof v === 'function' ? '(' + k + ')="' + k + '($event)"' : '[' + k + ']="' + k + '"')).join(' ') }, { get: (t, k) => t[k] || (() => null) });`;
// Storybook's own hooks (its preview API), as a story drawn once needs them: each starts on what it is given and stays there.
const HOOKS = `const { NAMES } = new Proxy({ useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useReducer: (r, v, f) => [f ? f(v) : v, () => {}], useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, useArgs: () => [{}, () => {}, () => {}], useGlobals: () => [{}, () => {}], useParameter: (k, v) => v }, { get: (t, k) => t[k] || (() => undefined) });`;
const STORYBOOK = /^(storybook|@storybook)(\/|$)/;
export function storyImports(code, has = () => true) {
  let used = false;
  const out = String(code)
    .replace(/^[ \t]*import\s+type\s[^;]*?from\s*(['"])[^'"\n]+\1[ \t]*;?/gm, '')
    .replace(/^[ \t]*import\s*(['"])([^'"\n]+)\1[ \t]*;?/gm, (m, q, spec) => (has(spec) ? m : ''))
    .replace(/^[ \t]*import\s+([^'";]+?)\s+from\s*(['"])([^'"\n]+)\2[ \t]*;?/gm, (m, what, q, spec) => {
      if (has(spec)) return m;
      used = true;
      // What an Angular story says of the parts its template uses, and of the inputs it hands on: kept, never emptied.
      const stand = /^@storybook\/angular/.test(spec) ? NG_STORY : /^(?:@?storybook)\/(?:preview-api|client-api|addons)$/.test(spec) && /\{/.test(what) ? HOOKS : null;
      if (stand) return stand.replace('NAMES', () => (/\{([\s\S]*)\}/.exec(what)?.[1] ?? '').split(',').map((x) => x.trim()).filter((x) => x && !/^type\s/.test(x)).map((x) => x.replace(/^([\w$]+)\s+as\s+([\w$]+)$/, '$1: $2')).join(', '));
      const all = /\*\s*as\s+([\w$]+)/.exec(what)?.[1], own = /^([\w$]+)/.exec(what.trim())?.[1], named = /\{([\s\S]*)\}/.exec(what)?.[1];
      return [all ? `const ${all} = __dseEmpty;` : '', own ? `const ${own} = __dseEmpty;` : '',
        named ? `const { ${named.split(',').map((x) => x.trim().replace(/^type\s+/, '')).filter(Boolean).map((x) => x.replace(/^([\w$]+)\s+as\s+([\w$]+)$/, '$1: $2')).join(', ')} } = __dseEmpty;` : ''].filter(Boolean).join(' ');
    });
  return used ? EMPTY + out : out;
}

const ENDS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
// js: the project has no Vite config of its own, so nothing says how its .js files are read: one that holds JSX is read as
// the .jsx it is. Where it has one, its own build reads its own files and this leaves them alone.
const HOLDS_JSX = /(?:return|=>|\(|\?|:|&&|\|\||=)\s*\(?\s*<(?:[A-Za-z][\w.$-]*[\s/>]|>)/;
export function storyPlugin(files = [], vite = null, { js: anyJs = false } = {}) {
  const mine = new Set(files.map((f) => resolve(f)));
  const asJsx = async (code, file) => {
    const jsx = file + 'x';
    if (vite?.transformWithOxc) return { code: (await vite.transformWithOxc(code, jsx, { lang: 'jsx', jsx: { runtime: 'automatic' } })).code, map: null };
    if (vite?.transformWithEsbuild) return { code: (await vite.transformWithEsbuild(code, jsx, { loader: 'jsx', jsx: 'automatic' })).code, map: null };
    return { code, map: null };
  };
  return { name: 'dse-stories', enforce: 'pre', async transform(code, id) {
    const file = resolve(String(id).split('?')[0]);
    // A story's own files beside it too (its demo form, its samples), whose JSX is in a .js as the story's is.
    // Any other file of the project's a story brings in (its sample data, a demo part) that itself asks something of
    // Storybook: only that stands empty, everything else of it is as the project's build reads it.
    const asks = mine.size && !mine.has(file) && /\.[mc]?[jt]sx?$/.test(file) && !/[\\/]node_modules[\\/]|^\0/.test(String(id)) && /\bfrom\s*['"]@?storybook(?:\/|['"])/.test(code);
    if (asks) { const js = storyImports(code, (spec) => !STORYBOOK.test(spec)); return /\.js$/.test(file) && HOLDS_JSX.test(js) ? asJsx(js, file) : { code: js, map: null }; }
    if (!mine.has(file) && !(mine.size && /[\\/](?:__)?stories(?:__)?[\\/][^\\/]+\.js$/.test(file) && !/[\\/]node_modules[\\/]/.test(file))) return anyJs && /\.js$/.test(file) && !/[\\/]node_modules[\\/]|[\\/]vite-cache[\w-]*[\\/]|^\0/.test(String(id)) && HOLDS_JSX.test(code) ? asJsx(code, file) : null;
    const req = createRequire(file);
    const has = (spec) => {
      if (STORYBOOK.test(spec) || /\.(mdx?|s[ac]ss|less)$/.test(spec)) return false;
      if (spec.startsWith('.')) return ENDS.some((e) => /\.\w+$/.test(spec + e) && existsSync(resolve(dirname(file), spec + e)));
      try { req.resolve(spec); return true; } catch { return false; }
    };
    const js = storyImports(code, has);
    if (!/\.js$/.test(file)) return { code: js, map: null };
    return asJsx(js, file);
  } };
}

// Files as Vite's own scan takes them: patterns from the root, so what a pattern reads as its own is written plain.
export const scanned = (files) => [...new Set(files)].map((f) => f.replace(/^\//, '').replace(/[\\()[\]{}!*?+@]/g, '\\$&'));

// The file a component a story draws comes from, by the name the story calls it: a part wrapped so that it says no name of
// its own (a forwardRef of an arrow function) is known by what its file exports. ROOT: the project. → { file, name } | null
export function partFile(ROOT, stories = [], tag) {
  const known = new RegExp(`import\\s+(?!type\\b)([^;'"]*?)\\s+from\\s*['"]([^'"]+)['"]`, 'g');
  for (const f of stories) {
    let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
    for (const [, what, from] of text.matchAll(known)) {
      const braces = /\{([\s\S]*)\}/.exec(what)?.[1] ?? '', named = braces.split(',').map((x) => x.trim().split(/\s+as\s+/)).find((x) => (x[1] ?? x[0]) === tag);
      const name = named ? named[0] : what.replace(/\{[\s\S]*\}/, '').split(',')[0].trim() === tag ? 'default' : null;
      if (!name || !/^\.\.?(\/|$)/.test(from)) continue;
      const base = resolve(dirname(f), from);
      const file = ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'].map((x) => base + x).find((x) => existsSync(x) && statSync(x).isFile());
      if (file) return { file: '/' + slashed(relative(ROOT, file)), name };
    }
  }
  return null;
}
