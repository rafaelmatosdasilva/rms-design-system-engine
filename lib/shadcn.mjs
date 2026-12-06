// shadcn.mjs - a shadcn/ui system read as its own kind of React.
//
// A shadcn/ui system is React components copied into the project (components/ui), styled with Tailwind, their
// variants written with class-variance-authority and their behaviour from Radix. Read as plain React, the things that
// make it a system are missed: a component's props are `VariantProps<typeof buttonVariants>`, which says nothing until
// its cva call is read; a file is named in kebab case (dropdown-menu.tsx) and holds a family of parts; `asChild` hands
// the element to the child; the `@/` alias is set in components.json and tsconfig. This reads each of those.
//
//   shadcnConfig(ROOT)        → { file, uiDir, registry?, componentsDir, utils, css, alias, style, tsx } | null, from
//                               components.json, its uiDir the registry's own folder when registry.json lists one
//   cvaCalls(text)            → { name: { base, variants: { axis: { option: classes } }, defaultVariants, compoundVariants } }
//   cvaProps(text)            → { prop: { options, default?, type } }: each cva axis a component's props take, and asChild
//   componentName(file)       → 'DropdownMenu' for dropdown-menu.tsx
//   shadcnScaffold(name, …)   → a component written the shadcn way: cva for its variants, cn, data-slot, asChild
//
// Pure reading: nothing is run, and the engine changes no code.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { literalTokens, literalValue, classesIn } from './tailwind-classes.mjs';

// The newest shadcn CLI version whose components.json and components the engine has been proven to read. The weekly
// watch asks npm (lib/pinned-standards.mjs). 4.23.1: a Vite project it made (radix-nova) with six of its components,
// read whole: its components.json, each component by name, its cva variants, and its checkbox's and switch's states in
// shadcn 4's short data variants, which the engine first read here (29 November 2026). 4.24.1: the same project made
// again (radix-nova, from its nova preset on Radix), its six components read as 4.23.1's were, nothing new asked of
// the reader (6 December 2026). Its default is base-nova now, on Base UI: made in it, its checkbox's, switch's and
// radio group's states are read from Base UI's own attributes (primitiveStateProps below).
export const SHADCN_PROVEN = '4.24.1';

const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1')); } catch { return null; } };

// An alias as the project resolves it: tsconfig's (or jsconfig's) paths, else the shadcn default of @/ → src/ when the
// project has a src folder, else the root (Next.js puts components at the root).
export function resolveAlias(ROOT, spec) {
  const s = String(spec ?? '');
  // Every tsconfig the project keeps (a Vite project puts its paths in one of its own beside tsconfig.json), then jsconfig.
  let configs = [];
  try { configs = readdirSync(ROOT).filter((f) => /^tsconfig(\.[\w-]+)?\.json$/.test(f)).sort((a, b) => a.length - b.length); } catch { /* none */ }
  for (const f of [...configs, 'jsconfig.json']) {
    const paths = readJson(join(ROOT, f))?.compilerOptions?.paths ?? {};
    for (const [from, to] of Object.entries(paths)) {
      const pre = from.replace(/\*$/, '');
      if (from.endsWith('*') ? s.startsWith(pre) : s === from) {
        const target = String([].concat(to)[0] ?? '').replace(/\*$/, '').replace(/^\.\//, '');
        return (target + s.slice(pre.length)).replace(/\/$/, '') || '.';
      }
    }
  }
  if (s.startsWith('@/')) return (existsSync(join(ROOT, 'src')) ? 'src/' : '') + s.slice(2);
  return s;
}

// The folder a shadcn registry keeps its components in: the one most of registry.json's ui files sit in. A project
// that publishes a registry (registry.json, its items of type registry:ui) keeps the library there, and components.json's
// ui folder holds only the few components its own site installed from it (5 of 56 on a public registry). → folder | null
export function registryUiDir(ROOT) {
  const r = readJson(join(ROOT, 'registry.json'));
  const files = (Array.isArray(r?.items) ? r.items : []).flatMap((i) => (Array.isArray(i?.files) ? i.files : [])
    .filter((f) => typeof f?.path === 'string' && /\.(jsx|tsx)$/i.test(f.path) && (f.type ?? i.type) === 'registry:ui').map((f) => f.path.replace(/^\.\//, '')));
  if (!files.length) return null;
  const dirs = files.map((f) => f.split('/').slice(0, -1).join('/'));
  const count = (d) => dirs.filter((x) => x === d).length;
  return [...new Set(dirs)].sort((a, b) => count(b) - count(a))[0] || null;
}

export function shadcnConfig(ROOT) {
  const c = readJson(join(ROOT, 'components.json'));
  if (!c || typeof c !== 'object' || !c.aliases) return null;
  const componentsDir = resolveAlias(ROOT, c.aliases.components ?? '@/components');
  const registry = registryUiDir(ROOT);
  return {
    file: 'components.json',
    uiDir: registry ?? resolveAlias(ROOT, c.aliases.ui ?? `${c.aliases.components ?? '@/components'}/ui`),
    ...(registry ? { registry: 'registry.json' } : {}),
    componentsDir,
    utils: c.aliases.utils ?? '@/lib/utils',
    css: c.tailwind?.css || null,
    style: c.style ?? null,
    tsx: c.tsx !== false,
  };
}

// dropdown-menu.tsx → DropdownMenu: the name shadcn exports a file's component under.
export function componentName(file) {
  return basename(String(file)).replace(/\.[jt]sx?$/, '').split(/[-_.\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
}

// Each cva (or tailwind-variants' tv) call, by the name it is kept under: its base classes, each axis's options and
// their classes, the defaults and the combinations. A class list written as an array is joined, as cva joins it.
export function cvaCalls(text) {
  const ts = literalTokens(text);
  const out = {};
  const asText = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(' ') : typeof v === 'string' ? v : '');
  for (let k = 0; k < ts.length; k++) {
    if (!(ts[k].t === 'id' && /^(cva|tv)$/.test(ts[k].v) && ts[k + 1]?.v === '(')) continue;
    // The name: const buttonVariants = cva(…)
    const name = ts[k - 1]?.v === '=' && ts[k - 2]?.t === 'id' ? ts[k - 2].v : null;
    let base, cfg = null, i = k + 2;
    if (ts[k].v === 'cva') {
      const [b, n] = literalValue(ts, i);
      base = asText(b); i = n;
      if (ts[i]?.v === ',') { const [c] = literalValue(ts, i + 1); cfg = c; }
    } else {
      const [c] = literalValue(ts, i);
      cfg = c; base = asText(c?.base);
    }
    const variants = {};
    for (const [axis, opts] of Object.entries(cfg?.variants ?? {})) {
      if (!opts || typeof opts !== 'object' || Array.isArray(opts)) continue;
      variants[axis] = Object.fromEntries(Object.entries(opts).map(([o, cls]) => [o, typeof cls === 'object' && !Array.isArray(cls) ? asText(cls.base ?? '') : asText(cls)]));
    }
    out[name ?? `cva${Object.keys(out).length}`] = { base, variants, defaultVariants: cfg?.defaultVariants ?? {}, compoundVariants: Array.isArray(cfg?.compoundVariants) ? cfg.compoundVariants : [] };
  }
  return out;
}

// The props a component takes from its cva call: `VariantProps<typeof buttonVariants>` names the call, each axis is
// a prop whose options are its keys, and its default is cva's. "true"/"false" keys are a yes/no prop. A component that
// takes `asChild` hands its element to its child (Radix's Slot), a yes/no prop that is off unless set.
export function cvaProps(text) {
  const src = String(text ?? '');
  const calls = cvaCalls(src);
  const named = [...src.matchAll(/VariantProps\s*<\s*typeof\s+([A-Za-z_$][\w$]*)\s*>/g)].map((m) => m[1]);
  // A file that calls one cva and passes the props to it (buttonVariants({ variant, size })) without naming the type.
  const used = Object.keys(calls).filter((n) => new RegExp(`\\b${n}\\s*\\(`).test(src.replace(new RegExp(`\\b${n}\\s*=\\s*(cva|tv)\\s*\\(`, 'g'), '')));
  const props = {};
  for (const n of [...new Set([...named, ...used])]) {
    const c = calls[n];
    if (!c) continue;
    for (const [axis, opts] of Object.entries(c.variants)) {
      const options = Object.keys(opts);
      const bool = options.length && options.every((o) => o === 'true' || o === 'false');
      const d = c.defaultVariants?.[axis];
      props[axis] = { type: bool ? 'boolean' : 'enum', ...(bool ? {} : { options }), ...(d != null ? { default: String(d) } : bool ? { default: 'false' } : {}) };
    }
  }
  // It composes rather than varies: drawn on, it needs a child to draw, so it is no variant to try (composes).
  if (/\basChild\b/.test(src)) props.asChild = { type: 'boolean', default: 'false', composes: true, description: 'Draws the child element in its place, with these styles and behaviour (Radix Slot)' };
  return props;
}

// ── A primitive's states ─────────────────────────────────────────────────────────────────────────────────────────
// A Radix primitive says its state as an attribute (data-state="checked", data-disabled), and a shadcn component
// styles that attribute (data-[state=checked]:bg-primary) rather than a pseudo-class. The prop that puts the primitive
// in the state comes from the library through {...props}, so the component's own code names none, and its checked look
// was never drawn or compared. Each state its classes style is the prop that sets it, on a component that renders a
// primitive and passes its props on. shadcn 4 writes the state as Tailwind's short data variant (data-checked:bg-primary,
// data-unchecked:bg-input), its 4.23.1 checkbox and switch so: both forms are read.
// Base UI, the library of shadcn 4.24's default style (base-nova), says its states with an attribute of their own:
// data-checked, data-unchecked, data-indeterminate, data-pressed, data-open, data-disabled, data-readonly. Those are
// the same short variants, so the same reading holds, on its own primitives: a Root, or a primitive used whole
// (<TogglePrimitive>), imported from @base-ui/react.
// → { prop: { type, default, library, radix?, description } }
const STATE_PROP = {
  checked: 'checked', unchecked: 'checked', indeterminate: 'checked',
  on: 'pressed', off: 'pressed', pressed: 'pressed',
  open: 'open', closed: 'open',
};
const BASE_UI_STATES = new Set(['checked', 'unchecked', 'indeterminate', 'pressed', 'open', 'closed']);
const LIBRARIES = [
  { name: 'Radix', key: 'radix', from: /^(?:@radix-ui\/[\w-]+|radix-ui)$/, says: (prop) => (prop === 'disabled' ? 'data-disabled' : `data-state="${{ checked: 'checked', pressed: 'on', open: 'open' }[prop]}"`), whole: false },
  { name: 'Base UI', key: 'base-ui', from: /^@base-ui(?:-components)?\/react(?:\/[\w-]+)?$/, says: (prop) => `data-${{ checked: 'checked', pressed: 'pressed', open: 'open', disabled: 'disabled', readOnly: 'readonly' }[prop]}`, whole: true },
];
// The names a file imports from a module that matches: { Switch as SwitchPrimitive } → SwitchPrimitive, * as X → X.
function importedFrom(src, from) {
  const names = [];
  for (const m of src.matchAll(/import\s+([^'";]+?)\s+from\s+["']([^"']+)["']/g)) {
    if (!from.test(m[2])) continue;
    const spec = m[1];
    const star = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(spec);
    if (star) names.push(star[1]);
    const dflt = /^([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(spec.trim());
    if (dflt) names.push(dflt[1]);
    const braces = /\{([^}]*)\}/.exec(spec);
    if (braces) for (const part of braces[1].split(',')) { const n = part.trim().split(/\s+as\s+/).pop().trim(); if (n) names.push(n); }
  }
  return names;
}
// Every character a pattern reads as more than itself, escaped: a name read from a file is matched as written.
const reEscape = (s) => String(s ?? '').replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
export function primitiveStateProps(text) {
  const src = String(text ?? '');
  if (!/\{\s*\.\.\.props\s*\}/.test(src)) return {};
  const lib = LIBRARIES.find((l) => importedFrom(src, l.from).some((n) => new RegExp(`<\\s*${reEscape(n)}${l.whole ? '(?:\\.Root)?' : '\\.Root'}(?![\\w$.])`).test(src)
    || (!l.whole && /<\s*[A-Z][\w$]*\.Root\b/.test(src))));
  if (!lib) return {};
  const variants = new Set(classesIn(src).flatMap((c) => c.variants));
  const props = {};
  const add = (prop) => { props[prop] ??= { type: 'boolean', default: 'false', library: lib.key, ...(lib.key === 'radix' ? { radix: true } : {}), description: `${lib.name} sets ${lib.says(prop)} from it, which the component's classes style` }; };
  for (const v of variants) {
    const m = /^(?:group-|peer-)?data-(?:\[state=([\w-]+)\]|([\w-]+))$/.exec(v);
    const state = m && (m[1] ?? m[2]);
    // Base UI sets its own attributes only: a class written for Radix's data-state (shadcn's base-nova toggle styles
    // data-[state=on]) never applies there, so it is no state the component shows.
    if (state && STATE_PROP[state] && (lib.key === 'base-ui' ? !m[1] && BASE_UI_STATES.has(state) : state !== 'pressed')) add(STATE_PROP[state]);
    if (/^(?:group-|peer-)?data-(?:\[disabled\]|disabled)$/.test(v)) add('disabled');
    if (lib.key === 'base-ui' && /^(?:group-|peer-)?data-readonly$/.test(v)) add('readOnly');
  }
  return props;
}
// The name it had while only Radix was read: the same reading.
export const radixStateProps = primitiveStateProps;

// A shadcn component's root element: data-slot names it (<Comp data-slot="button">), and with asChild it is the child.
// Base UI's useRender draws no element of its own and passes it in its props ({ "data-slot": "badge" }): the same slot.
export const SLOT_RE = /["']?data-slot["']?\s*[=:]\s*["']([\w-]+)["']/g;
export const slotsOf = (text) => [...String(text ?? '').matchAll(SLOT_RE)].map((m) => m[1]);
export const slotOf = (text) => slotsOf(text)[0] ?? null;

// ── Writing one ─────────────────────────────────────────────────────────────────────────────────────────────────
// A declaration written as the Tailwind utility that sets it from the same variable: padding: var(--space-m) is
// p-(--space-m), Tailwind 4's way to read a variable without a value in brackets. A property with no utility, or a
// value that is no variable, is left for the person, never written in brackets.
const UTIL = {
  padding: 'p', 'padding-inline': 'px', 'padding-block': 'py', 'padding-top': 'pt', 'padding-right': 'pr', 'padding-bottom': 'pb', 'padding-left': 'pl',
  'padding-inline-start': 'ps', 'padding-inline-end': 'pe', margin: 'm', 'margin-inline': 'mx', 'margin-block': 'my', gap: 'gap', 'column-gap': 'gap-x', 'row-gap': 'gap-y',
  height: 'h', width: 'w', 'min-height': 'min-h', 'min-width': 'min-w', 'max-width': 'max-w', 'max-height': 'max-h',
  'border-radius': 'rounded', 'background-color': 'bg', background: 'bg', color: 'text', 'border-color': 'border', 'border-width': 'border', 'outline-color': 'outline',
  'font-size': 'text-(length:%)', 'font-weight': 'font', 'line-height': 'leading', 'letter-spacing': 'tracking', 'box-shadow': 'shadow', opacity: 'opacity', 'font-family': 'font-(family-name:%)',
};
// A shorthand of two variables is its two sides: padding: var(--y) var(--x) is py-(--y) px-(--x).
const SIDES = { padding: ['py', 'px'], margin: ['my', 'mx'], gap: ['gap-y', 'gap-x'] };
export function utilityOf({ prop, value }) {
  const two = /^var\((--[\w-]+)\)\s+var\((--[\w-]+)\)$/.exec(String(value).trim());
  if (two && SIDES[prop]) return `${SIDES[prop][0]}-(${two[1]}) ${SIDES[prop][1]}-(${two[2]})`;
  const v = /^var\((--[\w-]+)\)$/.exec(String(value).trim());
  if (prop === 'box-sizing') return value === 'border-box' ? 'box-border' : null;
  if (!v || !UTIL[prop]) return null;
  const u = UTIL[prop];
  // A utility that reads more than one kind of value (text- is a size or a colour) says which kind it is given.
  return u.includes('%') ? u.replaceAll('%', v[1]) : `${u}-(${v[1]})`;
}

const words = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());
const kebab = (s) => words(s).join('-');
const pascal = (s) => words(s).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const camel = (s) => { const p = pascal(s); return p ? p[0].toLowerCase() + p.slice(1) : p; };
const lit = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
const comment = (s) => String(s).replace(/\*\//g, '* /');

// The component written the shadcn way, from its build sheet (build-list.mjs buildSheetRules): its element by its
// role, its variants as a cva call whose classes are the sheet's rules as utilities, cn() joining a className, the
// data-slot shadcn names a component's root with, and asChild through Radix's Slot when the project has it. What the
// sheet says and no utility writes from a variable is listed for the person, as the other scaffolds do.
// → { file, text, files, owed }
export function shadcnScaffold(name, { entry = {}, rules = null, el = { tag: 'div', attrs: '' }, nested = [], owed = [], cfg = null, hasSlot = false, file: at = null } = {}) {
  if (!rules?.sel) return { file: null, text: null, owed: [`${name} has no build sheet: nothing exact to write`] };
  const fname = pascal(name), vname = `${camel(name)}Variants`, slot = kebab(name);
  const left = [...owed];
  const util = (decls, where) => decls.map((d) => { const u = utilityOf(d); if (!u) left.push(`${d.prop}: ${d.value} on ${where}: no Tailwind utility reads it from a variable, so it is not written in brackets`); return u; }).filter(Boolean);
  const base = util([{ prop: 'box-sizing', value: 'border-box' }, ...rules.base], rules.sel);
  for (const r of [...rules.raw.map((x) => `${x} on ${rules.sel}`), ...rules.variants.flatMap((v) => v.raw.map((x) => `${x} on ${v.selector}`))]) left.push(`${r}: Figma binds no variable here, so it is written as it is in the build sheet, never by the scaffold`);
  // Each Figma axis a cva axis, its options as Figma names them, each with the utilities of its rule.
  const isBool = (p) => p.type === 'enum' && (p.values ?? []).length === 2 && (p.values ?? []).every((v) => /^(true|false)$/i.test(String(v)));
  // A yes/no Figma draws as a state of the element (Disabled as :disabled) is the element's own attribute, styled with
  // Tailwind's prefix for it (disabled:opacity-…), never a cva axis: the attribute is what a person's browser sees.
  const STATE = { disabled: 'disabled', checked: 'checked', required: 'required', readonly: 'read-only' };
  const states = [];
  for (const v of rules.variants) {
    const m = /:(disabled|checked|required|read-only)\b/.exec(v.selector.slice(rules.sel.length));
    if (!m) continue;
    const pre = STATE[m[1].replace('-', '')] ?? m[1];
    states.push({ prop: camel(v.prop), on: /^true$/i.test(String(v.value)) });
    base.push(...util(v.decls, v.selector).flatMap((u) => u.split(' ')).map((u) => `${pre}:${u}`));
  }
  const asState = (n) => states.some((x) => x.prop === n);
  const axes = Object.entries(entry.props ?? {}).filter(([, p]) => p.type === 'enum' || p.type === 'boolean')
    .map(([figma, p]) => ({ name: camel(p.codeName ?? figma), bool: isBool(p) || p.type === 'boolean', values: isBool(p) || p.type === 'boolean' ? ['true', 'false'] : (p.values ?? []).map(String), def: p.default }))
    .filter((a) => /^[A-Za-z_$][\w$]*$/.test(a.name) && a.values.length && !asState(a.name));
  const variantsOf = (a) => Object.fromEntries(a.values.map((v) => {
    const rule = rules.variants.find((x) => (camel(x.prop) === a.name) && String(x.value).toLowerCase() === v.toLowerCase());
    return [v, rule ? util(rule.decls, rule.selector).join(' ') : ''];
  }));
  const texts = Object.entries(entry.props ?? {}).filter(([, p]) => p.type === 'text').map(([figma, p]) => camel(p.codeName ?? figma)).filter(Boolean);
  const utilsImport = cfg?.utils ?? '@/lib/utils';
  const note = [`${name}${entry.description ? `: ${comment(entry.description)}` : ''}`, 'Written by rms-design-system-engine --scaffold from what is exact in Figma, the shadcn/ui way; every rule below is checked once it is built.',
    ...(left.length ? ['Still yours to write (the build sheet says it, and Figma does not give it exactly):', ...left.map((l) => `  - ${comment(l)}`)] : [])];
  const cvaBody = axes.length
    ? `, {\n  variants: {\n${axes.map((a) => `    ${a.name}: {\n${Object.entries(variantsOf(a)).map(([v, c]) => `      ${/^[A-Za-z_$][\w$]*$/.test(v) ? v : lit(v)}: ${lit(c)},`).join('\n')}\n    },`).join('\n')}\n  },\n  defaultVariants: {\n${axes.map((a) => `    ${a.name}: ${a.bool ? String(/^true$/i.test(String(a.def))) : lit(String(a.def ?? a.values[0]))},`).join('\n')}\n  },\n}`
    : '';
  const inner = [...nested.map((n) => `      <${pascal(n)} />`), ...texts.map((t) => `      <span data-slot="${slot}-${kebab(t)}">{${t}}</span>`)];
  const params = ['className', ...axes.map((a) => a.name), ...texts, ...(hasSlot ? ['asChild = false'] : []), '...props'];
  const type = `React.ComponentProps<${lit(el.tag)}> & VariantProps<typeof ${vname}>${texts.length || hasSlot ? ` & { ${[...texts.map((t) => `${t}?: React.ReactNode`), ...(hasSlot ? ['asChild?: boolean'] : [])].join('; ')} }` : ''}`;
  const comp = hasSlot ? `asChild ? Slot : ${lit(el.tag)}` : null;
  const tag = hasSlot ? 'Comp' : el.tag;
  const attrs = el.attrs && !hasSlot ? ` ${el.attrs}` : '';
  const file = at ?? `${cfg?.uiDir ?? 'src/components/ui'}/${kebab(name)}.tsx`;
  const text = `import * as React from "react"
${hasSlot ? 'import { Slot } from "@radix-ui/react-slot"\n' : ''}import { cva, type VariantProps } from "class-variance-authority"

import { cn } from ${lit(utilsImport)}

/**
${note.map((l) => ` * ${l}`).join('\n')}
 */
const ${vname} = cva(${lit(base.join(' '))}${cvaBody})

function ${fname}({ ${params.join(', ')} }: ${type}) {
${comp ? `  const Comp = ${comp}\n` : ''}  return (
    <${tag}${attrs} data-slot="${slot}" className={cn(${vname}({ ${[...axes.map((a) => a.name), 'className'].join(', ')} }))} {...props}>
${inner.length ? inner.join('\n') : '      {props.children}'}
    </${tag}>
  )
}

export { ${fname}, ${vname} }
`;
  return { file, text, files: [{ file, text }], owed: left };
}
