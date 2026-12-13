// How open each component is to restyling: its free inputs (a class, a style, a value as text, every other prop passed
// on) against its closed ones, in Vue, React, Angular and Web Components alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openness, opennessLines, opennessSeries } from '../lib/restyle-openness.mjs';
import { textComponentApi } from '../lib/component-source.mjs';

const free = (o) => o.free.map((f) => `${f.prop}:${f.kind}`);

test('React: a class name, a style, a colour as text and every other prop passed on', () => {
  const text = `export function Tag({ tone = 'calm', size = 'm', className, style, color, ...rest }: { tone?: 'calm' | 'loud'; size?: 's' | 'm'; className?: string; style?: React.CSSProperties; color?: string }) {
  return <span className={className} style={style} {...rest} />;
}`;
  const o = openness(textComponentApi('Tag.tsx', text).props, { text });
  assert.deepEqual(free(o).sort(), ['...rest:rest', 'className:class', 'color:value', 'style:style']);
  assert.deepEqual(o.closed.sort(), ['size', 'tone']);
  assert.equal(o.wide, true, 'four free inputs against two named options');
});

test('Vue, Angular and Web Components: the same inputs read from each', () => {
  const vue = `<script setup lang="ts">
const props = defineProps<{ tone?: 'calm' | 'loud'; customClass?: string; padding?: string }>()
</script>
<template><span v-bind="$attrs" :class="customClass" /></template>`;
  assert.deepEqual(free(openness(textComponentApi('Tag.vue', vue).props, { text: vue })).sort(), ['...rest:rest', 'customClass:class', 'padding:value'], 'Vue');
  const ng = `import { Component, Input } from '@angular/core';
@Component({ selector: 'ds-tag', template: '<span [class]="styleClass"></span>' })
export class TagComponent { @Input() tone: 'calm' | 'loud' = 'calm'; @Input() styleClass = ''; @Input() disabled = false; }`;
  const a = openness(textComponentApi('tag.component.ts', ng).props, { text: ng });
  assert.deepEqual(free(a), ['styleClass:class'], 'Angular');
  assert.equal(a.wide, false, 'one free input');
  assert.deepEqual(a.closed.sort(), ['disabled', 'tone'], 'a field set to false is on or off');
  const lit = `export class DsTag extends LitElement { static properties = { tone: { type: String }, customStyle: { type: String }, radius: { type: String } }; }
customElements.define('ds-tag', DsTag);`;
  assert.deepEqual(free(openness(textComponentApi('ds-tag.js', lit).props, { text: lit })).sort(), ['customStyle:style', 'radius:value'], 'Lit');
});

test('a free input the team needs is kept with its reason, counted and never warned about', () => {
  const o = openness({ className: { type: 'string' }, style: { type: 'object' }, tone: { options: ['a', 'b'] } }, { kept: { className: 'placed by the page grid', style: 'sized by its container' } });
  assert.deepEqual(o.free.map((f) => f.why), ['placed by the page grid', 'sized by its container']);
  assert.equal(o.wide, false);
  assert.equal(o.score, 0);
});

test('the run says the library\'s count and each component that accepts almost anything, and keeps a point a day', () => {
  const wide = openness({ className: { type: 'string' }, style: { type: 'object' } });
  const lines = opennessLines([['Tag', wide], ['Chip', openness({ tone: { options: ['a', 'b'] } })]]);
  assert.match(lines[0], /^🎨 Open to restyling: 2 free inputs on 1 of 2 components\./);
  assert.match(lines[2], /Tag: className \(class\) · style \(style\), against 0 closed/);
  assert.deepEqual(opennessLines([['Chip', openness({ tone: { options: ['a', 'b'] } })]]), []);
  const one = opennessSeries(null, [['Tag', wide]], '2026-12-12T10:00:00Z');
  const again = opennessSeries(one, [['Tag', wide]], '2026-12-12T18:00:00Z');
  assert.equal(again.points.length, 1, 'one point a day');
  assert.deepEqual(opennessSeries(again, [], '2026-12-13T09:00:00Z').points.map((p) => p.day), ['2026-12-12', '2026-12-13']);
});
