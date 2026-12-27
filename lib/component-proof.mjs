// component-proof.mjs - which components have a test, and which are drawn in a story, each found by the names the tests
// and stories themselves use.
//
// A name found anywhere in a test's text proves little: "link" is in every page, and the tests of a token package name
// the button whose colours they read. A name counts as a component's when it is written as one: a tag of its own
// (<acme-button>), a name in capitals (ButtonTest, <Button>), a file brought in (./button.js), or the test's own file
// name. Each name goes to the longest component it ends with, so IconButton is never a test of Button when the system
// has an IconButton. A test in a package that holds no component counts only when it brings the component in.
//
//   componentIn(names)                    → (identifier) → the component it names, or null
//   namesOf(text, { file })               → the names a test writes as components, its own file's among them
//   proofOf({ components, tests, stories }) → { components, tested, shown, tests, stories }
//     components: [{ name, home }] · tests: [{ file, text, home }] · stories: [name]
//     home: the folder of the package a file is in
//
// Pure: system-health.mjs reads the files.
const words = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
// What a test or a story adds to the name of what it tries.
const ADDED = /^(?:tests?|specs?|stories|story|cy|e2e|unit|a11y)$/;
const bare = (w) => { const out = [...w]; while (out.length > 1 && ADDED.test(out[out.length - 1])) out.pop(); return out; };

export function componentIn(names = []) {
  // Joined as one word too: a component the code calls iconbutton is written IconButton in its tests.
  const list = names.map((name) => ({ name, key: words(name).join('') })).filter((c) => c.key).sort((a, b) => b.key.length - a.key.length);
  const cache = new Map();
  return (id) => {
    if (cache.has(id)) return cache.get(id);
    const w = bare(words(id));
    // Every ending of it that starts on a word: acme-icon-button, icon-button, button.
    const ends = new Set(w.map((_, i) => w.slice(i).join('')));
    const hit = list.find((c) => ends.has(c.key))?.name ?? null;
    cache.set(id, hit);
    return hit;
  };
}

const stem = (f) => String(f ?? '').split(/[\\/]/).pop().replace(/\.(?:[cm]?[jt]sx?|vue|svelte|mdx|html?|css|scss)$/i, '').replace(/\.(?:tests?|specs?|test-d|cy|e2e|stories|story|component)$/i, '');
const BROUGHT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*)(['"`])([^'"`\n]+)\1/g;

export function namesOf(text = '', { file = null } = {}) {
  const t = String(text), brought = new Set(), written = new Set();
  for (const m of t.matchAll(BROUGHT)) brought.add(stem(m[2]));
  for (const m of t.matchAll(/\bimport\s+([^'"`;]+?)\s+from\b/g)) for (const n of m[1].match(/(?<![\w$])[A-Z][A-Za-z0-9]*(?![\w$])/g) ?? []) if (/[a-z]/.test(n)) brought.add(n);
  for (const m of t.matchAll(/<\/?([a-z][a-z0-9]*(?:-[a-z0-9]+)+|[A-Z][A-Za-z0-9]*)(?=[\s/>])/g)) written.add(m[1]);
  for (const m of t.matchAll(/(['"`])([a-z][a-z0-9]*(?:-[a-z0-9]+)+|[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*)\1/g)) written.add(m[2]);
  return { own: file ? [stem(file)] : [], brought: [...brought], written: [...written] };
}

export function proofOf({ components = [], tests = [], stories = [] } = {}) {
  const at = componentIn(components.map((c) => c.name)), homes = new Set(components.map((c) => c.home));
  const tested = new Set(), shown = new Set();
  let counted = 0;
  for (const t of tests) {
    const n = namesOf(t.text, { file: t.file }), here = homes.has(t.home);
    const hits = [...(here ? [...n.own, ...n.written] : []), ...n.brought].map(at).filter(Boolean);
    // A package of its own for the tests: what it brings in is what it tries, and it may then write any of it.
    if (!here && hits.length) hits.push(...n.written.map(at).filter(Boolean));
    if (here || hits.length) counted++;
    for (const h of hits) tested.add(h);
  }
  for (const s of stories) { const h = at(s); if (h) shown.add(h); }
  return { components: components.length, tested: tested.size, shown: shown.size, tests: counted, stories: stories.length };
}
