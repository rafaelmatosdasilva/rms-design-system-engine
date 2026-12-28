// The component props snapshot refreshed through Figma's REST API: what it keeps of each component.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { refreshComponentProps, descriptionOf } from '../lib/component-props-refresh.mjs';

const C = { dim: (s) => s, yellow: (s) => s };
const props = { label: { type: 'TEXT', defaultValue: 'Go' } };
const reply = (json) => ({ ok: true, status: 200, json: async () => json });
// A file of one set (chip) and two components outside a set (badge, divider), as the REST API answers.
async function refresh({ nodes, sets = [{ node_id: '1:1', name: 'chip' }], before = null }) {
  const path = join(tempDir('props-refresh-'), 'props.json');
  if (before) writeFileSync(path, JSON.stringify(before));
  const figmaFetch = async (url) => (url.includes('/component_sets') ? reply({ meta: { component_sets: sets } })
    : url.includes('/components') ? reply({ meta: { components: [{ node_id: '2:1', name: 'badge' }, { node_id: '3:1', name: 'divider' }] } })
      : nodes ? reply({ nodes }) : { ok: false, status: 429 });
  assert.equal(await refreshComponentProps('KEY', 'token', path, { figmaFetch, C }), true);
  return JSON.parse(readFileSync(path, 'utf8'));
}

test('each component keeps its description, a set\'s and one outside a set, with or without props', async () => {
  const out = await refresh({
    before: { chip: { nodeId: '1:1', properties: {}, description: 'An older line.' } },
    nodes: {
      '1:1': { document: { type: 'COMPONENT_SET', componentPropertyDefinitions: props }, componentSets: { '1:1': { description: 'Picks one of a few.' } }, components: { '1:2': { description: '' } } },
      '2:1': { document: { type: 'COMPONENT', componentPropertyDefinitions: props }, components: { '2:1': { description: 'Counts what is new. ' } }, componentSets: {} },
      '3:1': { document: { type: 'COMPONENT' }, components: { '3:1': { description: 'Parts two rows.' } }, componentSets: {} },
    },
  });
  assert.equal(out.chip.description, 'Picks one of a few.');
  assert.deepEqual(out.chip.properties, props);
  assert.equal(out.badge.description, 'Counts what is new.');
  assert.equal(out.divider.description, 'Parts two rows.', 'a component with a description and nothing else');
});

test('a description emptied in Figma goes; one the answer says nothing of stays', () => {
  assert.equal(descriptionOf('1:1', { componentSets: { '1:1': { description: '' } } }, null, { description: 'Before' }), '');
  assert.equal(descriptionOf('1:1', {}, { description: 'Listed' }, { description: 'Before' }), 'Listed');
  assert.equal(descriptionOf('1:1', {}, null, { description: 'Before' }), 'Before');
});

test('components whose answer failed stay as the snapshot held them', async () => {
  const chip = { nodeId: '1:1', properties: props, annotations: [], description: 'Picks one of a few.' };
  assert.deepEqual((await refresh({ nodes: null, before: { chip } })).chip, chip);
});
