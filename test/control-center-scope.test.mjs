// A control center for one component: --component X --control-center builds a page of X and the components it nests
// only, each nested one followed in turn, beside the whole system's page (never in its place), and says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scopeView } from '../lib/control-center-data.mjs';
import { builtFromAll, classesDrawn } from '../lib/built-from.mjs';
import { budget, tempDir } from './helpers.mjs';
import { readPage } from '../lib/control-center-files.mjs';
import { scopedName } from '../lib/control-center-gen.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('the components asked for, in any case, and every one they nest, followed in turn', () => {
  const comps = [{ name: 'card', cls: 'card' }, { name: 'button', cls: 'btn' }, { name: 'icon', cls: 'icon' }, { name: 'badge', cls: 'badge' }, { name: 'toast', cls: 'toast', codeOnly: {} }];
  const nests = { card: ['button'], button: ['icon'], icon: [], badge: [], toast: ['icon'] };
  const r = scopeView(comps, ['Card', 'nope'], (c) => nests[c.name]);
  assert.deepEqual(r.components.map((c) => c.name), ['card', 'button', 'icon'], 'in the page\'s own order');
  assert.deepEqual(r.scope, { asked: ['card'], nested: ['button', 'icon'], missing: ['nope'] });
  assert.equal(r.codeOnly, 0);
  const t = scopeView(comps, ['toast'], (c) => nests[c.name]);
  assert.deepEqual([t.components.map((c) => c.name), t.codeOnly], [['icon', 'toast'], 1]);
  assert.deepEqual(scopeView(comps, ['btn'], (c) => nests[c.name]).scope.asked, ['button'], 'by its class too');
});

test('a nested component is found by the file its tag leads to (HbBadge for Figma\'s badge)', () => {
  const dir = tempDir('cc-nest-');
  writeFileSync(join(dir, 'HbBadge.vue'), '<template><b class="hb-badge" /></template>');
  writeFileSync(join(dir, 'HbButton.vue'), '<script setup>import HbBadge from \'./HbBadge.vue\'</script><template><button class="hb-button"><HbBadge /></button></template>');
  const components = [{ name: 'button', cls: 'hb-button', file: 'HbButton.vue' }, { name: 'badge', cls: 'hb-badge', file: 'HbBadge.vue' }];
  assert.deepEqual(builtFromAll(dir, {}, { components }).button, { uses: ['badge'], from: 'code', times: { badge: 1 } });
});

test('a page of many components has a name a disk takes, the same each time and no other set\'s', () => {
  assert.equal(scopedName(['Tile', 'Shelf / Wide']), 'Tile+Shelf-Wide');
  const many = Array.from({ length: 40 }, (_, i) => `Shelf - Kind ${i}`), name = scopedName(many);
  assert.ok(name.length <= 120, name); assert.match(name, /^Shelf---Kind-0\+Shelf---Kind-1\+38-more-/);
  assert.equal(scopedName(many), name); assert.notEqual(scopedName([...many.slice(0, 39), 'Tile']), name);
});

test('--component X --control-center builds X and what it nests, beside the whole system\'s page', { timeout: budget(300000) }, () => {
  const dir = tempDir('cc-scope-');
  cpSync(HARBOR, dir, { recursive: true });
  // The button nests the badge (its tag, as its own file names it).
  writeFileSync(join(dir, 'components', 'HbButton.vue'), `<script setup lang="ts">
import HbBadge from './HbBadge.vue';
withDefaults(defineProps<{ variant?: 'Primary' | 'Secondary'; size?: 'Small' | 'Large'; label?: string }>(), { variant: 'Primary', size: 'Small', label: 'Continue' });
</script>
<template><button :class="['hb-button', { 'hb-button--secondary': variant === 'Secondary' }]" type="button">{{ label }}<HbBadge /></button></template>
`);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--component', 'button', '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  const out = r.stdout + r.stderr;
  assert.match(out, /🖼 {2}Control center of button → \.design-system-engine-out\/control-center\/button\.html {2}\(and the component it nests: badge · the engine's template\)/, out);
  assert.match(out, /The whole system's control center: rms-design-system-engine --control-center/);
  assert.match(out, /button: \.design-system-engine-out\/control-center\/button\.html#c-button/);
  assert.ok(!existsSync(join(dir, '.design-system-engine-out', 'control-center', 'index.html')), 'the whole system\'s page is not written in its place');
  const page = readPage(join(dir, '.design-system-engine-out', 'control-center', 'button.html'));
  const data = JSON.parse(page.match(/<script type="application\/json" id="cc-data">([\s\S]*?)<\/script>/)?.[1] ?? 'null');
  assert.ok(data, 'the page holds its data');
  assert.deepEqual(data.components.map((c) => c.name).sort(), ['badge', 'button']);
  assert.deepEqual(data.scope, { asked: ['button'], nested: ['badge'], missing: [] });
  assert.ok(!('allComponents' in data), 'the whole system\'s list stays off the page');
});

test('a Vue component is built with the components whose roots its markup holds, never one a shared class names', () => {
  const m = '<div data-v-aa class="modal"><div data-v-aa class="title secondary">T</div><button data-v-bb data-v-aa class="button-success m"><span data-v-bb class="label">Ok</span></button><button data-v-cc data-v-aa class="button-secondary">No</button></div>';
  const names = [{ name: 'buttonSuccess', cls: 'button-success' }, { name: 'buttonSecondary', cls: 'button-secondary' }, { name: 'checkboxAlt', cls: 'secondary' }, { name: 'textLabel', cls: 'label' }];
  assert.deepEqual(classesDrawn(m, 'modal', names, 'modalSuccess'), ['buttonSuccess', 'buttonSecondary']);
});
