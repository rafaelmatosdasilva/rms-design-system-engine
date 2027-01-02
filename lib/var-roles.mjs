// var-roles.mjs - a component's custom property set from one made for another job, read in the code.
//
// The Figma library rules read a component's variable that points at a variable of another job (token-layers.mjs). The
// code has the same habit and the same risk: --badge-label: var(--color-surface-warning) looks right until the
// backgrounds are restyled, most often in one mode, and the label changes with them, unsaid. This reads every custom
// property a component's styles or the theme give a component, takes the job from the names at both ends (the same
// words as the Figma side), and lists those whose jobs differ, each at its file and line. A mode's block that sets it
// again is a place of its own.
//
// With each, the token of its own job that holds the same value, when the theme has one: in every block the theme sets
// a value in (:root, each mode), so pointing at it changes nothing on screen today. Only a token beside what it
// borrows (the same first word, --color-…), never a component's own, and none when no such token exists, since a
// token of the right job that draws another colour is a decision, not a fix.
//
//   varRoleOf(name)                        → 'text' | 'icon' | 'surface' | 'border' | 'shadow' | null
//   ofAComponent(name, components)         → whether a custom property is a component's own
//   varRoles(files, { themeFiles, components })
//     files: [{ file, text }] (the theme and every style file); themeFiles: the theme's own file names;
//     components: the system's component names (beside each style file's stem)
//     → [{ kind: 'var-role', file, line, name, uses, own, role, value, to, text }]
import { declarations } from './var-loops.mjs';
import { roleOf, JOB, KIN } from './token-layers.mjs';
import { sameValue } from './css-values.mjs';
import { noteFired } from './check-fires.mjs';

// A place the team keeps on purpose, with its reason (kept.mjs, --keep): a badge's icon drawn in the badge's own
// background colour can be the design. Kept by the property and what it points at, so a line moving keeps it kept, and
// pointing it elsewhere opens it again.
export const KEPT_CHECK = 'var-role';
export const keptWhat = (r) => `${r.name} points at ${r.uses}`;
export const keepMatch = (r) => String(r.name).replace(/^--/, '');

const STATE = /^(hover|focus|active|press|pressed|disabled|selected|checked|open|visited)$/i;
const partsOf = (name) => String(name).replace(/^--/, '').split(/[-_]+/).filter(Boolean);
const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// The job a custom property's name gives it. "on" before another word names what sits on a surface (--color-on-primary,
// --on-surface), a text colour; at the end (--chip-locked-on) or before a state (--tab-on-hover-bg) it says when.
export function varRoleOf(name) {
  const parts = partsOf(name);
  if (parts.some((p, i) => /^on$/i.test(p) && i < parts.length - 1 && !STATE.test(parts[i + 1]))) return 'text';
  return roleOf(parts.filter((p) => !/^on$/i.test(p)).join('/'));
}

// The component a custom property belongs to, and the rest of its name: --badge-label is badge's, and so is
// --acme-icon-button-label icon-button's (the longest name that matches wins). null for a shared token.
function ownerOf(name, comps) {
  const parts = partsOf(name).map((p) => p.toLowerCase());
  let best = null;
  for (const c of comps) for (let i = 0; i + c.length < parts.length; i++) {
    if (c.every((w, k) => parts[i + k] === w) && (!best || c.length > best.c.length)) best = { c, rest: parts.slice(i + c.length) };
  }
  return best;
}

// Whether a custom property is one of these components' own, by their names.
export const ofAComponent = (name, components = []) => !!ownerOf(name, components.flatMap((n) => { const w = kebab(n); return w.length ? [w, [w.join('')]] : []; }));

export function varRoles(files = [], { themeFiles = [], components = [] } = {}) {
  const theme = new Set(themeFiles);
  const all = files.flatMap((f) => declarations(f.file, f.text));
  const stems = files.filter((f) => !theme.has(f.file)).map((f) => String(f.file).split('/').pop().replace(/\.[^.]+$/, '')).filter((s) => !/^(index|style|styles|main|app)$/i.test(s));
  // Each name as its words (icon-button) and as one word (iconbutton), so --iconButton-label and --icon-button-label are
  // both icon button's.
  const comps = [...new Map([...components, ...stems].flatMap((n) => { const w = kebab(n); return w.length ? [w, [w.join('')]] : []; }).map((c) => [c.join('-'), c])).values()];
  if (!comps.length) return noteFired('var-roles.mjs', []);
  // The theme's blocks, each over :root as the cascade lays them: the values a token holds, block by block.
  const ROOT = /^(:root|html)$/i;
  const themed = all.filter((d) => theme.has(d.file));
  const rootDecls = themed.filter((d) => ROOT.test(d.selector));
  const blocks = new Map([[':root', new Map(rootDecls.map((d) => [d.name, d]))]]);
  for (const d of themed) if (!ROOT.test(d.selector)) {
    if (!blocks.has(d.selector)) blocks.set(d.selector, new Map(rootDecls.map((x) => [x.name, x])));
    blocks.get(d.selector).set(d.name, d);
  }
  const valueIn = (name, env, seen = new Set()) => {
    const d = env.get(name);
    if (!d || seen.has(name)) return null;
    seen.add(name);
    const m = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(d.value.trim());
    return m ? (valueIn(m[1], env, seen) ?? m[2]?.trim() ?? null) : d.value.trim();
  };
  const shared = [...new Set(themed.map((d) => d.name))].filter((n) => !ownerOf(n, comps));
  const near = (a, b) => partsOf(a).filter((w) => partsOf(b).includes(w)).length;
  // A shared token of this job, beside the one borrowed, holding its value in every block the theme has.
  const sameOfJob = (own, borrowed) => {
    if (ownerOf(borrowed, comps)) return null;
    const first = partsOf(borrowed)[0];
    const fits = shared.filter((n) => n !== borrowed && partsOf(n)[0] === first && varRoleOf(n) === own
      && [...blocks.values()].every((env) => { const a = valueIn(borrowed, env), b = valueIn(n, env); return a != null && b != null && (a === b || sameValue(a, b)); }));
    return fits.sort((a, b) => near(b, borrowed) - near(a, borrowed) || a.length - b.length || a.localeCompare(b))[0] ?? null;
  };
  const out = [];
  for (const d of all) {
    const m = /^var\(\s*(--[\w-]+)/.exec(d.value.trim());
    if (!m) continue;
    const owner = ownerOf(d.name, comps);
    if (!owner) continue;
    const own = varRoleOf(owner.rest.join('-'));
    const role = varRoleOf(m[1]);
    if (!own || !role || role === own || KIN[own] === role) continue;
    const to = sameOfJob(own, m[1]);
    out.push({ kind: 'var-role', file: d.file, line: d.line, name: d.name, uses: m[1], own, role,
      value: /^var\(\s*--[\w-]+\s*\)$/.test(d.value.trim()) ? d.value.trim() : null, to,
      text: `${d.name} points at ${m[1]}, ${JOB[role]}, where ${JOB[own]} belongs${to ? `, and ${to} holds the same value` : ''}` });
  }
  return noteFired('var-roles.mjs', out);
}
