// harness-pick.mjs - which of the project's own builds draws its components, and what each needs to start.
//
// A design system's components are drawn by its own framework (vue-harness.mjs, react-harness.mjs, lit-harness.mjs,
// angular-harness.mjs): its Vite, Nuxt or webpack, its React, its Lit, its Angular. Which ones a project has is read
// from its component files, each framework's by its extension and, for a class (Lit, plain custom elements, Angular),
// by what the class is. The accessibility check draws every component this way, and so does the check that draws a
// guideline page's examples (example-draw.mjs): one choice, made here, for both.
//
//   FRAMEWORKS                                          → [{ kind, label, ext, is?, fits?, start }]
//   frameworkHarnesses(ROOT, cfg, { locator, components }) → [{ kind, label, start, names, opts } | { kind, label, why }]
//       start(ROOT, cfg, names, opts) draws them; names are every component of that framework (Figma's, and the ones only
//       the code has), or the components asked for. A framework the project has no file of is left out.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const classOf = (kinds) => async (f, text) => kinds.includes((await import('./class-components.mjs')).classKind(f, text));
export const FRAMEWORKS = [
  { kind: 'vue', label: 'Vue', ext: /\.vue$/, start: async () => (await import('./vue-harness.mjs')).startVueHarness },
  { kind: 'react', label: 'React', ext: /\.(jsx|tsx|js)$/, is: 'react', start: async () => (await import('./react-harness.mjs')).startReactHarness },
  { kind: 'lit', label: 'Lit and Web Components', ext: /\.(m?js|ts)$/, fits: classOf(['lit', 'web component']), start: async () => (await import('./lit-harness.mjs')).startLitHarness },
  { kind: 'angular', label: 'Angular', ext: /\.ts$/, fits: classOf(['angular']), start: async () => (await import('./angular-harness.mjs')).startAngularHarness },
];

export async function frameworkHarnesses(ROOT, cfg = {}, { locator = null, components = [] } = {}) {
  const out = [];
  locator ??= await (await import('./component-locator.mjs')).loadLocator(ROOT, cfg);
  const { componentSourceFiles, resolveComponentFile, textReader, codeComponents, reactFile: isReact } = await import('./component-source.mjs');
  let propsSnap = {};
  try { propsSnap = JSON.parse(readFileSync(join(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* none */ }
  for (const fw of FRAMEWORKS) {
    try {
      const readRendered = textReader();
      // React's .js files are its only when they return JSX and are no class component (reactFile); a Lit, Web
      // Components or Angular file is its framework's by its class.
      const ofFw = async (f, text) => fw.ext.test(f) && (fw.is !== 'react' || isReact(f, /\.js$/.test(f) ? text() : '')) && (!fw.fits || await fw.fits(f, text()));
      const files = [];
      for (const f of componentSourceFiles(ROOT, cfg)) if (await ofFw(f, () => readRendered(f))) files.push(f);
      if (!files.length) continue;
      // JSX in a project with no React of its own (examples, a CSS system's markup) has nothing of the project's to
      // draw it with.
      if (fw.kind === 'react' && !(await import('./vue-harness.mjs')).projectModule(ROOT, 'react')) continue;
      const start = await fw.start();
      const read = textReader();
      // Every component: Figma's, and the ones only the code has (a file whose root carries a class of its own).
      const figmaNames = [...new Set([...locator.names(), ...Object.keys(propsSnap).filter((n) => !n.startsWith('_'))])];
      const locate = (n) => { const f = resolveComponentFile(n, { ROOT, cfg, files, read, classFor: (x) => locator.classFor(x) }).file; return !fw.fits || (f && files.includes(resolve(ROOT, f))) ? f : null; };
      const seen = new Set(figmaNames.map(locate).filter(Boolean).map((f) => resolve(ROOT, f)));
      const own = [];   // never a name that only holds its parts: it draws nothing alone
      for (const k of codeComponents(ROOT, cfg, read)) if (!k.group && await ofFw(k.file, () => read(join(ROOT, k.file))) && !seen.has(resolve(ROOT, k.file))) own.push(k);
      const ownFile = new Map(own.map((k) => [k.name, resolve(ROOT, k.file)]));
      const names = components.length ? components : [...figmaNames, ...own.map((k) => k.name)];
      out.push({ kind: fw.kind, label: fw.label, start, names, opts: { propsSnap, read, locate: (n) => ownFile.get(n) ?? locate(n), alone: true, ...(fw.kind === 'lit' ? { deep: true } : {}) } });
    } catch (e) { out.push({ kind: fw.kind, label: fw.label, why: String(e?.message ?? e).split('\n')[0] }); }
  }
  return out;
}
