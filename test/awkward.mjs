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
// Each returns { names, locate } as the framework's harness takes them. A problem a large library meets goes here,
// so every test after it meets it too. Build under NODE24_LIMIT (DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE) to meet the
// limit Node 24 has on any Node.
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// What Node 24's own WebSocket accepts in one message, about.
export const NODE24_LIMIT = 4 * 1024 * 1024;
// The ones Figma marks: a status mark it leads with, a note in brackets it ends with.
export const MARKED = new Set([3, 57, 140]);
// The ones that play a video in every variant, as a media card does.
export const VIDEO = new Set([0, 1, 2, 3]);
export const figmaName = (i) => (MARKED.has(i) ? `🟡 awTile${i} (deprecated, to be removed in 2030)` : `awTile${i}`);
const PLAYER = '<iframe title="How it works" src="https://www.youtube.com/embed/aw-intro" width="320" height="180"></iframe>';
const player = (i) => (VIDEO.has(i) ? PLAYER : '');
// About 25 KB of a component's own rules: two hundred of them pass the limit.
export const awkwardRules = (cls, rules = 600) => Array.from({ length: rules }, (_, k) => `.${cls} .aw-part${k} { margin: ${k % 32}px ${k % 7}px; }`).join('\n');
const edit = (dir, f, fn) => { const p = join(dir, f); const j = JSON.parse(readFileSync(p, 'utf8')); fn(j.components ?? j); writeFileSync(p, JSON.stringify(j)); };

export function awkwardVue(dir, n = 200) {
  const names = [];
  for (let i = 0; i < n; i++) {
    writeFileSync(join(dir, 'components', `AwTile${i}.vue`), `<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'quiet' | 'loud' }>(), { tone: 'quiet' });
</script>
<template><div :class="['aw-tile${i}', \`aw-tile${i}--\${tone}\`]"><span>Tile ${i}</span>${player(i)}</div></template>
<style scoped>
.aw-tile${i} { padding: 4px; }
${awkwardRules(`aw-tile${i}`)}
</style>
`);
    names.push(figmaName(i));
  }
  edit(dir, 'figma/structure.snapshot.json', (c) => { for (const k of names) c[k] = { h: 24, defaultVariant: 'Tone=Quiet', variants: { 'Tone=Quiet': { h: 24 }, 'Tone=Loud': { h: 24 } } }; });
  edit(dir, 'figma/props.snapshot.json', (c) => { names.forEach((k, i) => { c[k] = { nodeId: `90:${i}`, properties: { Tone: { type: 'VARIANT', defaultValue: 'Quiet', variantOptions: ['Quiet', 'Loud'] } }, annotations: [] }; }); });
  edit(dir, 'ds-config.json', (c) => { names.forEach((k, i) => { c.componentFiles[k] = `components/AwTile${i}.vue`; }); });
  return { names, locate: (k) => { const i = names.indexOf(k); return i < 0 ? null : join(dir, 'components', `AwTile${i}.vue`); } };
}

export function awkwardReact(dir, n = 200) {
  const names = [];
  for (let i = 0; i < n; i++) {
    writeFileSync(join(dir, 'src', 'components', `aw-tile${i}.css`), `.aw-tile${i} { padding: 4px; }\n${awkwardRules(`aw-tile${i}`)}\n`);
    writeFileSync(join(dir, 'src', 'components', `AwTile${i}.jsx`), `import './aw-tile${i}.css';

export function AwTile${i}({ tone = 'quiet' }) {
  return <div className={\`aw-tile${i} aw-tile${i}--\${tone}\`}><span>Tile ${i}</span>${VIDEO.has(i) ? '<iframe title="How it works" src="https://www.youtube.com/embed/aw-intro" width={320} height={180} />' : ''}</div>;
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
  @property({ reflect: true }) tone: 'quiet' | 'loud' = 'quiet';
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
  @Input() tone: 'quiet' | 'loud' = 'quiet';
}
`);
    names.push(`aw-tile-${i}`);
  }
  return { names, locate: (k) => (names.includes(k) ? join(dir, 'src', 'components', `${k}.component.ts`) : null) };
}
