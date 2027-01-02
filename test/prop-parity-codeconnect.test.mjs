// Gate 14 reads the project's own Code Connect file the way it is written: a property that only decides whether an
// attribute is written is that attribute's condition, not a missing prop; a Figma value written another way in the code
// (Small → sm) is compared through that map; a true/false the code holds the other way round (showCaption ↔ hideCaption)
// is compared inverted; and a Vue Boolean given no default is false, so a Figma default of true is a real difference.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGate } from './helpers.mjs';
import { invertsValue, flipBoolean } from '../lib/prop-binding.mjs';

const GATE = 'component-prop-check.mjs';
const project = ({ outlinedDefault = true } = {}) => ({
  'ds-config.json': { paths: { snapshotVars: 'figma-vars.snapshot.json' }, componentSrcDirs: ['src'] },
  'figma-component-props.snapshot.json': { tileOne: { properties: {
    size: { type: 'VARIANT', defaultValue: 'Small', variantOptions: ['Small', 'Large'] },
    showCaption: { type: 'BOOLEAN', defaultValue: true },
    showIcon: { type: 'BOOLEAN', defaultValue: true },
    outlined: { type: 'BOOLEAN', defaultValue: outlinedDefault },
    tint: { type: 'BOOLEAN', defaultValue: false },
  } } },
  'src/Tile.vue': `<script setup lang="ts">\ndefineProps<{ size?: 'sm' | 'lg'; hideCaption?: boolean; icon?: string; outlined?: boolean }>()\n</script>\n<template><div class="tile-one"></div></template>\n`,
  'src/Tile.figma.js': `// url=https://www.figma.com/design/AbC/tileOne?node-id=10-20
import figma from 'figma'
const size = figma.selectedInstance.getEnum('size', { Small: 'sm', Large: 'lg' })
const showCaption = figma.selectedInstance.getBoolean('showCaption')
const showIcon = figma.selectedInstance.getBoolean('showIcon')
const outlined = figma.selectedInstance.getBoolean('outlined')
const tint = figma.selectedInstance.getBoolean('tint')
export default {
  example: figma.html\`
<tile-one
  size="\${size}"
  :hideCaption="\${!showCaption}"
  \${showIcon ? 'icon="star"' : ''}
  \${outlined ? 'outlined' : ''}
/>\`,
  imports: ["import Tile from './Tile'"],
}`,
});

test('a condition is a match, a value map and an inverted pair compare equal, a Vue Boolean defaults to false', () => {
  const { code, out } = runGate(GATE, project());
  assert.equal(code, 1, out);
  assert.match(out, /✅ OK        4\n❌ MISSING   1 /, "size, showCaption, showIcon (a condition of icon) and outlined pair; tint is the one missing");
  assert.doesNotMatch(out, /tileOne\/size: (default differs|code prop)/, 'Small is written sm');
  assert.doesNotMatch(out, /tileOne\/showCaption: default differs/, 'showCaption on is hideCaption false');
  assert.match(out, /tileOne\/outlined: default differs - Figma "true" vs code "outlined=false"/);
  assert.doesNotMatch(out, /"showIcon" has no code prop/);
  assert.match(out, /tileOne: Figma property "tint" has no code prop .* its Code Connect file reads it but writes no attribute/);
  const same = runGate(GATE, project({ outlinedDefault: false }));
  assert.doesNotMatch(same.out, /outlined: default differs/);
});

test('a pair is inverted by the project\'s word, its Code Connect file, or names that say opposite things', () => {
  assert.equal(invertsValue('showCaption', 'hideCaption'), true);
  assert.equal(invertsValue('Show caption#1:2', 'noCaption'), true);
  assert.equal(invertsValue('showCaption', 'hasCaption'), false);
  assert.equal(invertsValue('notchWidth', 'showTile'), false, '"notch" is not "no"');
  assert.equal(invertsValue('captionWords', 'muted', { codeConnectProps: [{ figma: 'captionWords', code: 'muted', role: 'value', negated: true }] }), true);
  assert.equal(invertsValue('showCaption', 'hideCaption', { authored: { negated: false } }), false, 'the project\'s word wins');
  assert.equal(flipBoolean(true), 'false'); assert.equal(flipBoolean('False'), 'true'); assert.equal(flipBoolean('x'), 'x');
});

// Figma's Position=Left and the code's labelPosition="right" draw the same: something to look at, never a wrong default.
// The same in the four frameworks. A property that names the label itself is still compared, and so is a value the Code
// Connect file writes.
test('opposite sides of two different things are not a wrong default, in React, Vue, Angular and Lit', () => {
  const code = {
    'src/Pick.tsx': `export function Pick({ labelPosition = 'right' }: { labelPosition?: 'left' | 'right' }) { return <div className="pick" data-side={labelPosition} />; }\n`,
    'src/Pick.vue': `<script setup lang="ts">\nwithDefaults(defineProps<{ labelPosition?: 'left' | 'right' }>(), { labelPosition: 'right' })\n</script>\n<template><div class="pick"></div></template>\n`,
    'src/pick.component.ts': `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-pick', template: '<div class="pick"></div>' })\nexport class PickComponent { @Input() labelPosition: 'left' | 'right' = 'right'; }\n`,
    'src/pick.ts': `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-pick')\nexport class Pick extends LitElement { @property() labelPosition: 'left' | 'right' = 'right'; render() { return html\`<div class="pick"></div>\`; } }\n`,
  };
  for (const [file, source] of Object.entries(code)) {
    const run = (figma) => runGate(GATE, {
      'ds-config.json': { paths: { snapshotVars: 'figma-vars.snapshot.json' }, componentFiles: { pick: file }, componentPropAliases: { pick: { [figma]: 'labelPosition' } } },
      'figma-component-props.snapshot.json': { pick: { properties: { [figma]: { type: 'VARIANT', defaultValue: 'left', variantOptions: ['left', 'right'] } } } },
      [file]: source,
    });
    const apart = run('Position');
    assert.doesNotMatch(apart.out, /default differs/, `${file}\n${apart.out}`);
    assert.match(apart.out, /pick\/Position: Figma "left" and code "labelPosition=right" may each place another part, and draw the same - not compared/, file);
    assert.match(run('Label position').out, /pick\/Label position: default differs - Figma "left" vs code "labelPosition=right"/, file);
  }
});
