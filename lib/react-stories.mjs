// A React component drawn as its own team shows it: the story beside its file (Storybook's CSF), run in the drawing page
// (react-harness.mjs) when the component alone draws nothing to see - a list with no items, a table with no rows, a panel
// that holds what the page puts in it. The story is the project's own code, imported by its own build; what it needs of
// Storybook, or of files that are not there (its docs page, an addon, a decorator), stands empty, so it draws without it.
//
//   storyOf(file, name)        → { file, story } | null   the story that shows the component in that file
//   storyImports(code, has)    → the story's code with the imports has(spec) refuses standing empty
//   storyPlugin(files, vite)   → the Vite plugin that reads those files so (a .js story's JSX too, by that Vite's own
//                                compiler: Vite reads JSX only in a file named for it)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const STORY = /\.stories\.[jt]sx?$/;
const OTHER = /skeleton|playground|feature-?flag|snapshot|^test/i;   // a story of something else: its loading look, an experiment
const filesIn = (dir) => { try { return readdirSync(dir).filter((f) => STORY.test(f) && !OTHER.test(f)).sort().map((f) => join(dir, f)); } catch { return []; } };

export function storyOf(file, name = '') {
  const dir = dirname(file), base = basename(file).replace(/\.[jt]sx?$/, ''), stem = base === 'index' ? basename(dir) : base;
  const near = [...filesIn(dir), ...filesIn(join(dir, 'stories')), ...filesIn(join(dir, '__stories__'))];
  const of = (f) => basename(f).replace(STORY, '').toLowerCase(), want = [stem, name].map((n) => String(n).toLowerCase()).filter(Boolean);
  const shows = (f) => { try { return new RegExp(`\\bcomponent\\s*:\\s*${stem.replace(/[^\w$]/g, '')}\\s*[,}\\n]`).test(readFileSync(f, 'utf8')); } catch { return false; } };
  // Its own file by name, else the plainest of several (table-basic), else the one whose meta names the component.
  const hit = near.find((f) => want.includes(of(f))) ?? near.find((f) => new RegExp(`^${want[0].replace(/[^\w]/g, '')}[-.](?:basic|default)$`).test(of(f))) ?? near.find(shows);
  if (!hit) return null;
  const names = [...readFileSync(hit, 'utf8').matchAll(/\bexport\s+(?:const|function)\s+([A-Z][\w$]*)/g)].map((m) => m[1]);
  const story = names.find((n) => n === 'Default') ?? names.find((n) => !OTHER.test(n));
  return story ? { file: hit, story } : null;
}

const EMPTY = `const __dseEmpty = new Proxy(function (p) { return (p && p.children) || null; }, { get: (t, k) => (typeof k === 'symbol' || k in t || /^(\\$\\$typeof|defaultProps|propTypes|contextTypes|contextType|childContextTypes|getDerivedStateFromProps|displayName|then)$/.test(k) ? t[k] : __dseEmpty) });\n`;
export function storyImports(code, has = () => true) {
  let used = false;
  const out = String(code)
    .replace(/^[ \t]*import\s+type\s[^;]*?from\s*(['"])[^'"\n]+\1[ \t]*;?/gm, '')
    .replace(/^[ \t]*import\s*(['"])([^'"\n]+)\1[ \t]*;?/gm, (m, q, spec) => (has(spec) ? m : ''))
    .replace(/^[ \t]*import\s+([^'";]+?)\s+from\s*(['"])([^'"\n]+)\2[ \t]*;?/gm, (m, what, q, spec) => {
      if (has(spec)) return m;
      used = true;
      const all = /\*\s*as\s+([\w$]+)/.exec(what)?.[1], own = /^([\w$]+)/.exec(what.trim())?.[1], named = /\{([\s\S]*)\}/.exec(what)?.[1];
      return [all ? `const ${all} = __dseEmpty;` : '', own ? `const ${own} = __dseEmpty;` : '',
        named ? `const { ${named.split(',').map((x) => x.trim().replace(/^type\s+/, '')).filter(Boolean).map((x) => x.replace(/^([\w$]+)\s+as\s+([\w$]+)$/, '$1: $2')).join(', ')} } = __dseEmpty;` : ''].filter(Boolean).join(' ');
    });
  return used ? EMPTY + out : out;
}

const ENDS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
export function storyPlugin(files = [], vite = null) {
  const mine = new Set(files.map((f) => resolve(f)));
  return { name: 'dse-stories', enforce: 'pre', async transform(code, id) {
    const file = resolve(String(id).split('?')[0]);
    // A story's own files beside it too (its demo form, its samples), whose JSX is in a .js as the story's is.
    if (!mine.has(file) && !(mine.size && /[\\/](?:__)?stories(?:__)?[\\/][^\\/]+\.js$/.test(file) && !/[\\/]node_modules[\\/]/.test(file))) return null;
    const req = createRequire(file);
    const has = (spec) => {
      if (/^(storybook|@storybook)(\/|$)/.test(spec) || /\.(mdx?|s[ac]ss|less)$/.test(spec)) return false;
      if (spec.startsWith('.')) return ENDS.some((e) => /\.\w+$/.test(spec + e) && existsSync(resolve(dirname(file), spec + e)));
      try { req.resolve(spec); return true; } catch { return false; }
    };
    const js = storyImports(code, has);
    if (!/\.js$/.test(file)) return { code: js, map: null };
    const jsx = file + 'x';
    if (vite?.transformWithOxc) return { code: (await vite.transformWithOxc(js, jsx, { lang: 'jsx', jsx: { runtime: 'automatic' } })).code, map: null };
    if (vite?.transformWithEsbuild) return { code: (await vite.transformWithEsbuild(js, jsx, { loader: 'jsx', jsx: 'automatic' })).code, map: null };
    return { code: js, map: null };
  } };
}
