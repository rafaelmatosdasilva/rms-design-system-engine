// An awkward library, for any test: what a real, large library has and a tidy test project never does. Its
// components' styles together pass the browser connection's limit, some names carry Figma's status mark and a note,
// and some components play a video in every variant. Each framework the engine draws gets the same library, written
// its own way, into a copy of that framework's fixture:
//
//   awkwardVue(dir, n)      harbor-ds        components/AwTile<i>.vue, with its Figma pages and its componentFiles
//   awkwardReact(dir, n)    beacon-react     src/components/AwTile<i>.jsx and its .css
//   awkwardLit(dir, n)      acme-lit         src/components/aw-tile-<i>.ts
//   awkwardAngular(dir, n)  acme-angular     src/components/aw-tile-<i>.component.ts
//
// Each returns { names, locate } as the framework's harness takes them. awkwardTokens(dir) gives any of those copies a
// large system's tokens and brands: about fifteen hundred, four brands over the system in each of its modes. A problem a large library meets goes here,
// so every test after it meets it too. Build under NODE24_LIMIT (DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE) to meet the
// limit Node 24 has on any Node.
import { writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { resolveNamingSpec, tokenToVar } from '../lib/naming-convention.mjs';

// What Node 24's own WebSocket accepts in one message, about.
export const NODE24_LIMIT = 4 * 1024 * 1024;
// The ones Figma marks: a status mark it leads with, a note in brackets it ends with.
export const MARKED = new Set([3, 57, 140]);
// The ones that play a video in every variant, as a media card does.
export const VIDEO = new Set([0, 1, 2, 3]);
// The ones whose two options never go together, kept apart the framework's own way (a props type, a guard): a tile
// loud and large is none. And the ones that take free styling, a class, a style or a colour as text, as a large
// library's escape hatches do.
export const PAIRED = new Set([5]);
export const FREE = new Set([6]);
export const figmaName = (i) => (MARKED.has(i) ? `🟡 awTile${i} (deprecated, to be removed in 2030)` : `awTile${i}`);
const PLAYER = '<iframe title="How it works" src="https://www.youtube.com/embed/aw-intro" width="320" height="180"></iframe>';
const player = (i) => (VIDEO.has(i) ? PLAYER : '');
// About 25 KB of a component's own rules: two hundred of them pass the limit.
export const awkwardRules = (cls, rules = 600) => Array.from({ length: rules }, (_, k) => `.${cls} .aw-part${k} { margin: ${k % 32}px ${k % 7}px; }`).join('\n');
const edit = (dir, f, fn) => { const p = join(dir, f); const j = JSON.parse(readFileSync(p, 'utf8')); fn(j.components ?? j); writeFileSync(p, JSON.stringify(j)); };

export function awkwardVue(dir, n = 200) {
  const names = [];
  for (let i = 0; i < n; i++) {
    const props = PAIRED.has(i) ? `withDefaults(defineProps<{ tone?: 'quiet'; size?: 'small' | 'large' } | { tone: 'loud'; size?: 'small' }>(), { tone: 'quiet', size: 'small' });`
      : FREE.has(i) ? `withDefaults(defineProps<{ tone?: 'quiet' | 'loud'; color?: string }>(), { tone: 'quiet' });`
        : `withDefaults(defineProps<{ tone?: 'quiet' | 'loud' }>(), { tone: 'quiet' });`;
    writeFileSync(join(dir, 'components', `AwTile${i}.vue`), `<script setup lang="ts">
${props}
</script>
<template><div :class="['aw-tile${i}', \`aw-tile${i}--\${tone}\`]"${FREE.has(i) ? ' :style="{ color }" v-bind="$attrs"' : ''}><span>Tile ${i}</span>${player(i)}</div></template>
<style scoped>
.aw-tile${i} { padding: 4px; }
${awkwardRules(`aw-tile${i}`)}
</style>
`);
    names.push(figmaName(i));
  }
  edit(dir, 'figma/structure.snapshot.json', (c) => { for (const k of names) c[k] = { h: 24, defaultVariant: 'Tone=Quiet', variants: { 'Tone=Quiet': { h: 24 }, 'Tone=Loud': { h: 24 } } }; });
  edit(dir, 'figma/props.snapshot.json', (c) => { names.forEach((k, i) => { c[k] = { nodeId: `90:${i}`, properties: { Tone: { type: 'VARIANT', defaultValue: 'Quiet', variantOptions: ['Quiet', 'Loud'] }, ...(PAIRED.has(i) ? { Size: { type: 'VARIANT', defaultValue: 'Small', variantOptions: ['Small', 'Large'] } } : {}) }, annotations: [] }; }); });
  // A paired tile: Figma draws every one of its four, so the pair is the code's alone.
  edit(dir, 'figma/structure.snapshot.json', (c) => { names.forEach((k, i) => { if (PAIRED.has(i)) c[k] = { h: 24, defaultVariant: 'Tone=Quiet, Size=Small', variants: Object.fromEntries(['Quiet', 'Loud'].flatMap((t) => ['Small', 'Large'].map((s) => [`Tone=${t}, Size=${s}`, { h: 24 }]))) }; }); });
  edit(dir, 'ds-config.json', (c) => { names.forEach((k, i) => { c.componentFiles[k] = `components/AwTile${i}.vue`; }); });
  return { names, locate: (k) => { const i = names.indexOf(k); return i < 0 ? null : join(dir, 'components', `AwTile${i}.vue`); } };
}

export function awkwardReact(dir, n = 200) {
  const names = [];
  for (let i = 0; i < n; i++) {
    writeFileSync(join(dir, 'src', 'components', `aw-tile${i}.css`), `.aw-tile${i} { padding: 4px; }\n${awkwardRules(`aw-tile${i}`)}\n`);
    writeFileSync(join(dir, 'src', 'components', `AwTile${i}.jsx`), `import './aw-tile${i}.css';

export function AwTile${i}(${PAIRED.has(i) ? `{ tone = 'quiet', size = 'small' }` : FREE.has(i) ? `{ tone = 'quiet', className = '', style, ...rest }` : `{ tone = 'quiet' }`}) {${PAIRED.has(i) ? `
  if (tone === 'loud' && size === 'large') console.warn('AwTile${i}: a loud tile comes small only');` : ''}
  return <div className={\`aw-tile${i} aw-tile${i}--\${tone}${FREE.has(i) ? ' \${className}' : ''}\`}${FREE.has(i) ? ' style={style} {...rest}' : ''}><span>Tile ${i}</span>${VIDEO.has(i) ? '<iframe title="How it works" src="https://www.youtube.com/embed/aw-intro" width={320} height={180} />' : ''}</div>;
}
`);
    names.push(`AwTile${i}`);
  }
  return { names, locate: (k) => join(dir, 'src', 'components', `${k}.jsx`) };
}

export function awkwardLit(dir, n = 200) {
  const names = [];
  for (let i = 0; i < n; i++) {
    writeFileSync(join(dir, 'src', 'components', `aw-tile-${i}.ts`), `import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('aw-tile-${i}')
export class AwTile${i} extends LitElement {
  static styles = css\`
    .aw-tile${i} { padding: 4px; }
${awkwardRules(`aw-tile${i}`)}
  \`;
  @property({ reflect: true }) tone: 'quiet' | 'loud' = 'quiet';${PAIRED.has(i) ? `
  @property({ reflect: true }) size: 'small' | 'large' = 'small';
  willUpdate() { if (this.tone === 'loud' && this.size === 'large') console.warn('aw-tile-${i}: a loud tile comes small only'); }` : ''}${FREE.has(i) ? `
  @property() color = '';` : ''}
  render() { return html\`<div class="aw-tile${i} aw-tile${i}--\${this.tone}"><span>Tile ${i}</span>${player(i)}</div>\`; }
}
`);
    names.push(`aw-tile-${i}`);
  }
  return { names, locate: (k) => (names.includes(k) ? join(dir, 'src', 'components', `${k}.ts`) : null) };
}

export function awkwardAngular(dir, n = 200) {
  const names = [];
  for (let i = 0; i < n; i++) {
    writeFileSync(join(dir, 'src', 'components', `aw-tile-${i}.component.ts`), `import { Component, Input } from '@angular/core';

@Component({
  selector: 'aw-tile-${i}',
  standalone: true,
  template: \`<div class="aw-tile${i}" [class.aw-tile${i}--loud]="tone === 'loud'"><span>Tile ${i}</span>${player(i)}</div>\`,
  styles: [\`.aw-tile${i} { padding: 4px; }
${awkwardRules(`aw-tile${i}`)}\`],
})
export class AwTile${i}Component {
  @Input() tone: 'quiet' | 'loud' = 'quiet';${PAIRED.has(i) ? `
  @Input() size: 'small' | 'large' = 'small';
  ngOnChanges() { if (this.tone === 'loud' && this.size === 'large') throw new Error('aw-tile-${i}: a loud tile comes small only'); }` : ''}${FREE.has(i) ? `
  @Input() className = '';
  @Input() color = '';` : ''}
}
`);
    names.push(`aw-tile-${i}`);
  }
  return { names, locate: (k) => (names.includes(k) ? join(dir, 'src', 'components', `${k}.component.ts`) : null) };
}

// A large system's tokens, in Figma's snapshot and the code's CSS alike, laid over a fixture's copy: a primitive ramp,
// semantic tokens that point at it, component tokens that point at those, sizes, and four brands over the system in
// each of its modes (Figma's extended collections, as figma-brands.mjs reads them). A few names are untidy, as a
// real file's are: a space, brackets, a comma, a status mark. → { tokens, brands: [key], themes: ['default', ...keys] }
export const BRANDS = ['North Theme', 'Coast Theme', 'Summit Colours', 'Field Tokens'];
export function awkwardTokens(dir, { components = 75 } = {}) {
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  const spec = resolveNamingSpec(cfg), name = (t) => tokenToVar(t, spec);
  const modes = cfg.figma?.modes?.length ? cfg.figma.modes : [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }];
  const prim = cfg.figma?.primitivePrefix ?? 'primitives/';
  const primVar = (t) => `--${t.slice(prim.length).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  const hex = (h, s, l) => {   // HSL to #rrggbb
    const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
    return `#${f(0)}${f(8)}${f(4)}`;
  };
  // The ramp: twelve hues in ten steps, the same in every mode.
  const HUES = ['Ocean Blue', 'Neutral', 'Forest', 'Ember', 'Plum', 'Sand', 'Teal', 'Rose', 'Slate', 'Lime', 'Amber', 'Indigo'];
  const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
  const ramp = {};
  HUES.forEach((h, i) => STEPS.forEach((st, k) => { ramp[`${prim}${h} ${st}`] = hex(i * 30, i === 1 ? 0.06 : 0.62, 0.96 - k * 0.09); }));
  const step = (hue, st) => `${prim}${HUES[hue % HUES.length]} ${st}`;
  // Semantic tokens: eight groups, five roles, ten states; light on a light step, dark on its mirror.
  const GROUPS = ['surface', 'text', 'border', 'action', 'feedback', 'focus', 'overlay', 'chart'];
  const ROLES = ['default', 'subtle', 'strong', 'inverse', 'muted'];
  const STATES = ['rest', 'hover', 'pressed', 'disabled', 'selected', 'focus', 'visited', 'active', 'raised', 'sunken'];
  const semantic = [];   // [path, hue, light step]
  GROUPS.forEach((g, gi) => ROLES.forEach((r, ri) => STATES.forEach((st, si) => semantic.push([`${g}/${r}/${st}/color`, gi + ri, STEPS[(ri * 2 + si) % 10]]))));
  // Untidy, as real files are: a space and brackets, a heading's number, a comma.
  semantic.push(['Brand Accent/On Surface (legacy)/color', 0, 700], ['text/Heading 1/color', 1, 900], ['surface/elevation 0,5/color', 1, 50]);
  const mirror = (st) => STEPS[9 - STEPS.indexOf(st)];
  // Component tokens: each component's four parts in three states, pointing at a semantic token.
  const PARTS = ['container', 'label', 'icon', '🟡 badge'], CSTATES = ['default', 'hover', 'pressed'];
  const comp = [];   // [path, semantic path]
  for (let c = 0; c < components; c++) PARTS.forEach((pt, pi) => CSTATES.forEach((st, si) => comp.push([`advanced/awTile${c}/${pt}/${st}/color`, semantic[(c * 7 + pi * 3 + si) % semantic.length][0]])));
  const sizing = {};
  for (let k = 0; k < 50; k++) sizing[`spacing/${k}`] = `${k * 2}px`;
  for (let k = 0; k < 40; k++) sizing[`radius/${k}`] = `${k}px`;
  sizing['spacing/0,75'] = '3px';
  // Figma's snapshot: every colour by mode, its alias chain, the ramp apart.
  const vp = join(dir, cfg.paths?.snapshotVars ?? 'figma/vars.snapshot.json');
  const v = JSON.parse(readFileSync(vp, 'utf8'));
  const css = Object.fromEntries(modes.map((m) => [m.snapshotKey, []]));
  const valueOf = {};
  for (const [i, m] of modes.entries()) {
    const dark = i > 0 && /dark/i.test(m.name);
    v.color[m.snapshotKey] ??= {}; v.aliases ??= {}; v.aliases[m.snapshotKey] ??= {}; v.primitives ??= {}; v.primitives[m.snapshotKey] = { ...(v.primitives[m.snapshotKey] ?? {}), ...ramp };
    if (i === 0) for (const [t, h] of Object.entries(ramp)) css[m.snapshotKey].push(`  ${primVar(t)}: ${h};`);
    const sem = {};
    for (const [t, hue, st] of semantic) {
      const to = step(hue, dark ? mirror(st) : st);
      sem[t] = [to, ramp[to]];
      v.color[m.snapshotKey][t] = ramp[to]; v.aliases[m.snapshotKey][t] = [to];
      css[m.snapshotKey].push(`  ${name(t)}: var(${primVar(to)});`);
    }
    for (const [t, to] of comp) {
      v.color[m.snapshotKey][t] = sem[to][1]; v.aliases[m.snapshotKey][t] = [to, sem[to][0]];
      css[m.snapshotKey].push(`  ${name(t)}: var(${name(to)});`);
    }
    valueOf[m.snapshotKey] = sem;
  }
  Object.assign(v.sizing ??= {}, sizing);
  writeFileSync(vp, JSON.stringify(v, null, 2));
  // The code's CSS: the mode's own block, as its selector says.
  const sel = (s = 'root') => (s === 'root' ? ':root' : s.startsWith('class:') ? `:root.${s.slice(6)}` : s.startsWith('data:') ? `:root[data-${s.slice(5).split('=')[0]}="${s.split('=')[1]}"]` : ':root');
  const themeCss = [cfg.paths?.themeCSS].flat()[0] ?? 'styles/tokens.css';
  const sizes = Object.entries(sizing).map(([t, px]) => `  ${tokenToVar(t, spec, { raw: true })}: ${px};`);
  const blocks = modes.map((m, i) => `${sel(m.cssSelector)} {\n${[...css[m.snapshotKey], ...(i ? [] : sizes)].join('\n')}\n}`);
  writeFileSync(join(dir, themeCss), `${readFileSync(join(dir, themeCss), 'utf8')}\n/* The awkward library's tokens */\n${blocks.join('\n')}\n`);
  // Four brands over the system: each sets a sixth of the semantic tokens its own way, a few by pointing at another.
  const collections = BRANDS.map((b, bi) => {
    const overrides = {};
    semantic.forEach(([t, hue, st], k) => {
      if (k % 6 !== bi) return;
      overrides[t] = Object.fromEntries(modes.map((m, i) => [m.name, k % 5 === 0 ? { alias: semantic[(k + 1) % semantic.length][0] } : ramp[step(hue + bi + 1, i && /dark/i.test(m.name) ? mirror(st) : st)]]));
    });
    return { name: b, parent: 'Theme', root: 'Theme', modes: modes.map((m) => m.name), overrides };
  });
  const bp = cfg.paths?.snapshotBrands ? join(dir, cfg.paths.snapshotBrands) : join(dirname(vp), 'figma-brands.snapshot.json');
  writeFileSync(bp, JSON.stringify({ _read: new Date().toISOString(), collections }, null, 2));
  const keys = ['north', 'coast', 'summit', 'field'];
  // Each token as the token check names it (a colour without its last /color), the ramp apart.
  const names = [...semantic.map(([t]) => t), ...comp.map(([t]) => t)].map((t) => t.replace(/\/color$/, '')).concat(Object.keys(sizing));
  return { tokens: Object.keys(ramp).length + semantic.length + comp.length + Object.keys(sizing).length, primitives: Object.keys(ramp).length, names, brands: keys, themes: ['default', ...keys] };
}
