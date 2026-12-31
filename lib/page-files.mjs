// page-files.mjs - whose each file is that uses the system's components: a page a product makes with them, the system's
// own example of how they go together, one of its stories, or its own inside. A system read on its own has no product:
// its stories and the files its components are made of were counted as "the product", and an agent was told to write
// its page as a product that does not exist writes its own.
//
//   pageFileKinds(files, componentFiles, { ROOT })   → Map: file → 'product' | 'example' | 'story' | 'system'
//   ownExamples(files, kinds)                        → [{ name, files: [path], story }] the system's examples, by folder
//   examplesFor(examples, texts)                     → the ones whose name says what the request, or a guideline it meets, says
import { basename, dirname, relative, resolve } from 'node:path';
import { isStoryFile } from './test-files.mjs';
import { slashed } from './shown-path.mjs';

const EXAMPLES = /^(?:examples?|demos?|samples?|recipes?|sandbox(?:es)?|playgrounds?)$/i;
const INSIDE = /^(?:internal|_?internals?|utils?|helpers?|hooks?|tools?|__\w+__|\.storybook|figma|code-connect)$/i;
const TOP = /^(?:src|app|lib|packages|source|client|web|)$/i;

export function pageFileKinds(files, componentFiles, { ROOT }) {
  const rel = (f) => slashed(relative(ROOT, resolve(ROOT, f)));
  const own = new Set([...componentFiles].map(rel)), homes = new Map();
  // A component's own folder, and the folder that holds many of those: what sits beside them is the system's too.
  for (const f of own) { const d = dirname(f); if (!TOP.test(basename(d))) homes.set(d, true); const up = dirname(d); if (up !== '.' && !TOP.test(basename(up))) homes.set(up, (homes.get(up) === true ? 9 : homes.get(up) ?? 0) + 1); }
  const held = [...homes].filter(([, n]) => n === true || n >= 3).map(([d]) => `${d}/`);
  const out = new Map();
  for (const f of files) {
    const p = rel(f.file), parts = p.split('/').slice(0, -1);
    out.set(f, f.productName || p.startsWith('..') ? 'product'
      : own.has(p) ? 'system'
        : parts.some((x) => EXAMPLES.test(x)) ? 'example'
          : isStoryFile(p) || /\.mdx$/i.test(p) ? 'story'
            : /\.figma\.[jt]sx?$/i.test(p) || held.some((d) => p.startsWith(d)) || parts.some((x) => INSIDE.test(x)) ? 'system' : 'product');
  }
  return out;
}

export function ownExamples(files, kinds) {
  const by = new Map();
  for (const f of files) {
    if (kinds.get(f) !== 'example') continue;
    const parts = slashed(f.file).split('/'), at = parts.findIndex((x) => EXAMPLES.test(x)), next = parts[at + 1];
    if (!next) continue;
    const name = next.replace(/\.(?:stories\.)?[a-z]+$/i, ''), e = by.get(name) ?? { name, files: [] };
    e.files.push(slashed(f.file)); by.set(name, e);
  }
  // The code to read first: a page or a component of it, then its story; never the page of words beside them.
  const rank = (p) => (/\.mdx$/i.test(p) ? 2 : isStoryFile(p) ? 1 : 0) * 100 + p.split('/').length;
  return [...by.values()].map((e) => ({ name: e.name, files: e.files.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)) })).sort((a, b) => a.name.localeCompare(b.name));
}

const wordsIn = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2).map((w) => w.replace(/(?<=\w{3})s$/, '').replace(/(?<=\w{3})e$/, ''));
export function examplesFor(examples, texts) {
  const said = texts.map((t) => new Set(wordsIn(t)));
  return examples.map((e) => { const w = wordsIn(e.name); return { ...e, hits: w.length ? Math.max(0, ...said.map((s) => w.filter((x) => s.has(x)).length / w.length)) : 0 }; })
    .filter((e) => e.hits > 0.5).sort((a, b) => b.hits - a.hits).slice(0, 4);
}
