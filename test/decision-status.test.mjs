// decision-status.mjs — per-component decision status + the *why*, so an agent never finds
// two right answers with no note saying which one won.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeFixture } from './helpers.mjs';
import { parseStatusTags, resolveStatus, readStatus, statusFindings, statusLine, lintStatusFields } from '../lib/decision-status.mjs';
import { ownComments } from '../lib/component-source.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';

test('parses the tag convention from a Figma description, and nothing when there are no tags', () => {
  assert.deepEqual(parseStatusTags('A plain description.'), {});
  assert.deepEqual(parseStatusTags('Old toggle. @deprecated merged into switch @use-instead switch @since 2.0'),
    { state: 'deprecated', rationale: 'merged into switch', supersededBy: 'switch', since: '2.0' });
  assert.deepEqual(parseStatusTags('@experimental'), { state: 'experimental' });
  assert.deepEqual(parseStatusTags('@status: current'), { state: 'current' });
  // a replacement alone implies deprecated
  assert.equal(parseStatusTags('@replaced-by chip').state, 'deprecated');
});

test('authored fields win over the captured description; nothing said means null', () => {
  assert.equal(resolveStatus({}, 'no tags'), null);
  const s = resolveStatus({ supersededBy: 'switch', rationale: 'one control, not two' }, '@deprecated old reason @since 1.4');
  assert.deepEqual(s, { state: 'deprecated', supersededBy: 'switch', since: '1.4', rationale: 'one control, not two', source: 'authored+figma' });
  assert.equal(resolveStatus({ status: 'experimental' }, '').source, 'authored');
  assert.equal(resolveStatus({ status: 'bogus' }, '@experimental').state, 'experimental');
  assert.equal(statusLine(s), 'deprecated · use switch instead · since 1.4 · why: one control, not two');
});

// One reading for every reader: the team's record, then Figma, then the comment on the component itself, then Storybook,
// each field from the first that says it, and what replaces it from any of them.
test('a component\'s status read once from every source, each field from the first that says it', () => {
  const names = ['tile', 'chip', ['AcmeChip', 'chip'], ['acme-chip', 'chip']];
  assert.equal(readStatus({}), null);
  assert.equal(readStatus({ figma: ['A tile for one subject.'], code: ['/** A tile. */'] }), null, 'nothing said, nothing read');
  // The team's record wins, field by field.
  const st = readStatus({ authored: { supersededBy: 'chip' }, figma: ['@deprecated two tags confused people @since 2.0'], code: ['/** @deprecated Use tile instead. */'], names });
  assert.deepEqual(st, { state: 'deprecated', supersededBy: 'chip', since: '2.0', rationale: 'two tags confused people', source: 'authored+figma', said: 'figma', word: 'Deprecated' });
  // Figma's line naming a stage, and the code's own tags.
  assert.deepEqual(readStatus({ figma: ['Status: beta'] }), { state: 'experimental', source: 'figma', said: 'figma', word: 'Beta' });
  assert.equal(readStatus({ code: ['/** A chip. @beta */'] }).state, 'experimental');
  assert.equal(readStatus({ storybook: ['autodocs', 'deprecated'] }).said, 'storybook');
  // What replaces it, however a line names it: as written, linked, as a tag, quoted, or by its own name in code.
  for (const line of ['@deprecated Use chip instead.', '@deprecated Use {@link AcmeChip} instead.', '@deprecated Use <AcmeChip /> instead.', '@deprecated Use `acme-chip` instead.',
    '@deprecated In favour of the chip component.', '@deprecated Replaced by AcmeChip.', '@deprecated since 3.0. Migrate to acme-chip.', '@deprecated Use the chip component instead.']) {
    assert.equal(readStatus({ code: [`/** ${line} */`], names })?.supersededBy, 'chip', line);
  }
  // A why that only says what replaces it is no why; one that says more keeps the rest.
  assert.equal(readStatus({ code: ['/** @deprecated Use chip instead. */'], names }).rationale, undefined);
  assert.equal(readStatus({ code: ['/** @deprecated Use chip instead. Two chips confused people. */'], names }).rationale, 'Two chips confused people');
  // A name the system does not have is never taken from a line, and a line is read only once it is retired.
  assert.equal(readStatus({ code: ['/** @deprecated Use tiles instead. */'], names }).supersededBy, undefined);
  assert.equal(readStatus({ figma: ['Use chip instead of a link.'], names }), null);
});

// Only what stands on the component itself retires it: a prop, a method, a type or another export of its file says
// nothing of the component, in every framework.
test('the comment on the component itself, never on a prop, a method or another export', () => {
  const D = '/** @deprecated Use Chip instead. */';
  const retired = (file, text, names) => ownComments(file, text, names).some((c) => /@deprecated/.test(c));
  // On the component: React, Vue, Angular, Lit, a plain custom element, Svelte and a class in CSS.
  assert.ok(retired('Tag.tsx', `import React from 'react';\n${D}\nexport function Tag() {}`, ['tag']));
  assert.ok(retired('Tag.tsx', `${D}\nexport const Tag = forwardRef(function Tag(p, r) { return null; });`, ['tag']));
  assert.ok(retired('Tag.jsx', `const Tag = () => null;\n${D}\nexport default Tag;`, ['tag']));
  assert.ok(retired('AcmeTag.tsx', `${D}\nexport function AcmeTag() {}`, ['tag']), 'its own name not known: the one it exports');
  assert.ok(retired('HbTag.vue', '<!-- @deprecated Use chip instead. -->\n<script setup></script>\n<template><span/></template>', ['tag']));
  assert.ok(retired('HbTag.vue', `<script setup lang="ts">\nimport { ref } from 'vue';\n${D}\nconst props = withDefaults(defineProps<{ a: string }>(), {});\n</script>`, ['tag']));
  assert.ok(retired('acme-tag.component.ts', `import { Component } from '@angular/core';\n${D}\n@Component({ selector: 'acme-tag', template: \`<b (click)="go(1)">{{ a() }}</b>\` })\nexport class AcmeTagComponent {}`, ['acme-tag']));
  assert.ok(retired('acme-tag.ts', `import { LitElement } from 'lit';\n${D}\n@customElement('acme-tag')\nexport class AcmeTag extends LitElement {}`, ['acme-tag']));
  assert.ok(retired('acme-tag.js', `${D}\ncustomElements.define('acme-tag', class extends HTMLElement {});`, ['acme-tag']));
  assert.ok(retired('Tag.svelte', '<!-- @deprecated Use Chip instead. -->\n<script>export let a;</script>\n<b/>', ['tag']));
  assert.ok(retired('theme.css', `.a { color: red }\n/* @deprecated Use .chip instead. */\n.tag { color: blue }`, ['tag']));
  // Not on the component: a prop in each framework's way of writing one, a method, a type, a constant, another export.
  assert.ok(!retired('Tag.tsx', `export interface TagProps {\n  ${D}\n  icon?: string;\n}\nexport function Tag(p: TagProps) {}`, ['tag']));
  assert.ok(!retired('Tag.tsx', `${D}\nexport type OldTagProps = {};\nexport function Tag() {}`, ['tag']));
  assert.ok(!retired('Tag.tsx', `${D}\nexport const TAG_SIZES = ['s'];\nexport function Tag() {}`, ['tag']));
  assert.ok(!retired('Card.tsx', `${D}\nfunction CardOld() {}\nfunction Card() {}\nexport { Card, CardOld };`, ['card']));
  assert.ok(!retired('Icon.tsx', `export function Icon(p) {\n  ${D}\n  const icon = p.icon;\n  return icon;\n}`, ['icon']));
  assert.ok(!retired('HbTag.vue', `<script setup lang="ts">\nwithDefaults(defineProps<{\n  ${D}\n  icon?: string;\n}>(), {});\n</script>`, ['tag']));
  assert.ok(!retired('HbTag.vue', `<script>\nexport default {\n  props: {\n    ${D}\n    icon: String,\n  },\n}\n</script>`, ['tag']));
  assert.ok(!retired('acme-tag.component.ts', `import { Component, input } from '@angular/core';\n@Component({ selector: 'acme-tag', template: '' })\nexport class AcmeTagComponent {\n  ${D}\n  readonly icon = input<string>();\n}`, ['acme-tag']));
  assert.ok(!retired('acme-tag.component.ts', `import { Component } from '@angular/core';\n@Component({ selector: 'acme-tag', template: '' })\nexport class AcmeTagComponent {\n  ${D}\n  open() {}\n}`, ['acme-tag']));
  assert.ok(!retired('acme-tag.ts', `import { LitElement } from 'lit';\n@customElement('acme-tag')\nexport class AcmeTag extends LitElement {\n  ${D}\n  @property() icon = '';\n}`, ['acme-tag']));
  assert.ok(!retired('acme-tag.js', `export class AcmeTag extends HTMLElement {\n  ${D}\n  get icon() { return 1; }\n}\ncustomElements.define('acme-tag', AcmeTag);`, ['acme-tag']));
  assert.ok(!retired('Tag.svelte', `<script>\n  export let label;\n  ${D}\n  export let icon;\n</script>\n<b/>`, ['tag']));
  assert.ok(!retired('theme.css', `/* @deprecated Use .chip instead. */\n.tag--old { color: red }\n.tag { color: blue }`, ['tag']));
});

test('lints the authored status fields', () => {
  assert.deepEqual(lintStatusFields('x', { status: 'deprecated', supersededBy: 'y' }), []);
  assert.ok(lintStatusFields('x', { status: 'old' })[0].includes('x.status must be one of'));
  assert.ok(lintStatusFields('x', { rationale: 3 })[0].includes('x.rationale must be a string'));
});

test('cross-checks decisions: unknown / chained targets, no what-or-why, guidance to a deprecated component', () => {
  const built = [
    { name: 'toggle',  contract: { status: { state: 'deprecated', supersededBy: 'switchV1' } } },
    { name: 'switchV1', contract: { status: { state: 'deprecated', supersededBy: 'switch' } } },
    { name: 'switch',  contract: {} },
    { name: 'oldChip', contract: { status: { state: 'deprecated' } } },
    { name: 'ghost',   contract: { status: { state: 'deprecated', supersededBy: 'nope' } } },
    { name: 'card',    contract: { useInstead: ['toggle'], relationships: { composesWith: ['oldChip', 'switch'] } } },
  ];
  const kinds = statusFindings(built).map((f) => `${f.kind}:${f.component}`).sort();
  assert.deepEqual(kinds, [
    'chain:toggle', 'composes-deprecated:card', 'guidance-to-deprecated:card', 'not-legible:oldChip', 'unknown-target:ghost',
  ]);
  const chain = statusFindings(built).find((f) => f.kind === 'chain');
  assert.match(chain.msg, /point it at switch/);
});

test('contract-gen emits status, tags llms.txt, reports a newly deprecated component, and explains deprecated tokens', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': {
      color: { light: {}, dark: {} },
      sizing: { 'radii/button': '24px', 'radii/legacy': '8px' },
      typography: {},
      tokenMeta: { 'radii/legacy': { description: '@deprecated too sharp @use-instead radii/button', deprecated: true } },
    },
    'struct.json': { components: { toggle: { nodeId: '1:1', h: 24 }, switch: { nodeId: '1:2', h: 24 } } },
    'props.json': {
      toggle: { nodeId: '1:1', description: 'Legacy toggle. @deprecated @use-instead switch', properties: {}, annotations: [] },
      switch: { nodeId: '1:2', description: 'On/off control.', properties: {}, annotations: [] },
    },
  });
  const cfg = { paths: { themeCSS: 'theme.css', snapshotVars: 'vars.json', snapshotStructure: 'struct.json', compPropsSnapshot: 'props.json' },
    figma: { modes: [{ name: 'Light', snapshotKey: 'light' }, { name: 'Dark', snapshotKey: 'dark' }] } };
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({ components: { toggle: { rationale: 'two on/off controls confused people' } } }));

  const r = await generateContracts(dir, cfg, {});
  assert.deepEqual(r.invalid, []);
  const toggle = JSON.parse(readFileSync(join(r.outDir, 'toggle.contract.json'), 'utf8'));
  assert.deepEqual(toggle.status, { state: 'deprecated', supersededBy: 'switch', rationale: 'two on/off controls confused people', source: 'authored+figma' });
  const sw = JSON.parse(readFileSync(join(r.outDir, 'switch.contract.json'), 'utf8'));
  assert.equal(sw.status, undefined, 'a component with no decision gets no status field');
  assert.deepEqual(r.statusCounts, { deprecated: 1 });
  assert.deepEqual(r.statusIssues, []);
  assert.ok(r.prune.deprecatedComponents.includes('toggle'));

  const llms = readFileSync(r.llmsOut, 'utf8');
  assert.match(llms, /- \[deprecated\] \[toggle\]/);
  assert.match(llms, /status: deprecated · use switch instead · why: two on\/off controls confused people/);

  const tokens = JSON.parse(readFileSync(r.tokensOut, 'utf8'));
  assert.equal(tokens.radii.legacy.$deprecated, 'Use radii/button instead. too sharp');   // DTCG string form
  assert.ok(r.prune.deprecatedTokens.includes('radii.legacy'));

  // Its code says it too, on the component itself, and only there: a prop it retires leaves it as it is.
  const code = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {}, dark: {} }, sizing: {}, typography: {} },
    'struct.json': { components: { tag: { nodeId: '2:1', h: 24 }, chip: { nodeId: '2:2', h: 24 }, field: { nodeId: '2:3', h: 24 } } },
    'props.json': { tag: { nodeId: '2:1', description: 'A tag.', properties: {}, annotations: [] }, chip: { nodeId: '2:2', description: 'A chip.', properties: {}, annotations: [] }, field: { nodeId: '2:3', description: 'A field.', properties: {}, annotations: [] } },
    'src/Tag.jsx': '/**\n * A tag.\n * @deprecated Use {@link Chip} instead.\n */\nexport function Tag({ label = "x" }) { return <span className="tag">{label}</span>; }\n',
    'src/Chip.jsx': 'export function Chip({ label = "x" }) { return <span className="chip">{label}</span>; }\n',
    'src/Field.tsx': 'export interface FieldProps {\n  label?: string;\n  /** @deprecated Use chip instead. */\n  icon?: string;\n}\nexport function Field({ label = "x" }: FieldProps) { return <input className="field" />; }\n',
  });
  const r3 = await generateContracts(code, { ...cfg, paths: { ...cfg.paths }, componentFiles: { tag: 'src/Tag.jsx', chip: 'src/Chip.jsx', field: 'src/Field.tsx' } }, {});
  const tag = JSON.parse(readFileSync(join(r3.outDir, 'tag.contract.json'), 'utf8'));
  assert.deepEqual(tag.status, { state: 'deprecated', supersededBy: 'chip', source: 'code' });
  assert.equal(JSON.parse(readFileSync(join(r3.outDir, 'field.contract.json'), 'utf8')).status, undefined, 'a deprecated prop does not retire its component');
  assert.match(readFileSync(r3.llmsOut, 'utf8'), /- \[deprecated\] \[tag\][\s\S]*status: deprecated · use chip instead/);
  // The catalog --query, the MCP server and the check of generated UI read: retired, and what to use instead.
  const catalog = JSON.parse(readFileSync(join(r3.outDir, 'catalog.json'), 'utf8')).components;
  assert.equal(catalog.tag.status, 'deprecated');
  assert.deepEqual(catalog.tag.useInstead, ['chip']);
  assert.equal(catalog.field.status, undefined);

  // Deprecating a component between runs is reported as a deprecation change.
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({ components: { switch: { status: 'deprecated', supersededBy: 'toggle' } } }));
  const r2 = await generateContracts(dir, cfg, {});
  assert.ok(r2.breaking.some((c) => c.level === 'deprecation' && /component "switch" deprecated \(use toggle\)/.test(c.msg)));
  assert.ok(r2.statusIssues.some((f) => f.kind === 'chain'), 'two components pointing at each other, both deprecated');
});

test('a component that says it is retired is never its own replacement, and the one it names after "the generic" is', () => {
  const names = ['find-box', ['acme-find-box', 'find-box'], 'field-form', ['acme-field-form', 'field-form']];
  const st = readStatus({ code: ['/**\n * A box to look for things.\n *\n * @deprecated `acme-find-box` is deprecated in favor of the generic\n * `acme-field-form` base component, and goes in spring.\n *\n * More.\n * @use Never\n */'], names });
  assert.equal(st.supersededBy, 'field-form');
  assert.match(st.rationale, /goes in spring/);
  assert.doesNotMatch(st.rationale, /More|Never/);
  assert.equal(readStatus({ code: ['/** @deprecated acme-field-form */'], names }).supersededBy, 'field-form');
});
