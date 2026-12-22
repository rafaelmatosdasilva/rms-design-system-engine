// authored-shape.mjs: the team's own contract file (contract.authored.json) held to one closed shape. A key with a
// slip in it, a value of the wrong kind and a name that points at nothing are each said, every one in one run, at the
// place it is in, instead of being read as nothing while the team believes the rule holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { makeFixture } from './helpers.mjs';
import { authoredShape, authoredLine, AUTHORED_SCHEMA } from '../lib/authored-shape.mjs';
import { nearestName, validate } from '../lib/json-schema.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';
import { PURPOSE_WORDS } from '../lib/use-for.mjs';
import { BEHAVIOUR_IDS } from '../lib/behaviour-contract.mjs';

const known = {
  components: ['acmePanel', 'badge', 'listRow'],
  figmaProps: { acmePanel: { 'Size': ['S', 'M'], 'Media': ['true', 'false'], 'Title#12:0': [] } },
  purposes: PURPOSE_WORDS, behaviours: BEHAVIOUR_IDS,
};
const lines = (doc) => authoredShape(doc, known).map(authoredLine);

test('a file written as the engine reads it is clean, every kind of decision in it', () => {
  const doc = {
    _note: 'the team\'s decisions', $note: 'as the engine writes its own', $comment: 'a plain comment',
    construction: { 'variables-own': 'own', 'one-name': false },
    guards: [{ kind: 'value', value: '#fff', use: 'surface/default', lesson: 'l1', say: 'use the token' }],
    components: {
      acmePanel: {
        description: 'A card for one item', version: '2.0.0', notes: 'kept short',
        bindings: { Size: { attribute: 'size' }, 'Title#12:0': { slot: true }, Media: { attribute: 'hasMedia', negated: false } },
        declinedPairs: { Media: 'image' }, propDescriptions: { Size: 'How much room it takes' }, holds: { Title: 'words', Size: 'one of S, M' },
        semantics: { element: 'article', aria: { role: 'group' } },
        status: { state: 'current' },
        whenNotToUse: 'for a single line', useInstead: 'listRow', neverCombineWith: ['badge'], onlyInside: ['listRow'],
        neverTogether: [{ Size: 'S', Media: 'true' }, { props: { Size: 'S', Media: 'true' }, why: 'no room' }],
        useFor: ['a list', { purpose: 'list', on: 'Report', instead: ['listRow'] }],
        behaviourExceptions: { 'keys-toggle': 'https://example.com/decision' },
        freeInputs: { className: 'placed by the page grid' },
        guidance: { whenToUse: ['for one item'], mistakes: 'two titles', doDont: 'Do: one action', examples: 'Draft: a card' },
        examples: [{ kind: 'do', nodeId: '1:2', caption: 'one action' }],
        links: [{ label: 'Spec', url: 'https://example.com' }],
      },
      badge: { status: 'deprecated', supersededBy: 'listRow', since: '2026-01', rationale: 'merged' },
    },
  };
  assert.deepEqual(lines(doc), []);
  assert.equal(validate(AUTHORED_SCHEMA, doc).valid, true);
});

test('a key with a slip in it is said with the key it was meant to be, at every level of the file', () => {
  const said = lines({
    construct: {},
    guards: [{ kind: 'value', vlaue: '#fff' }],
    components: { acmePanel: { useInsted: ['badge'], bindings: { Size: { atribute: 'size' } }, guidance: { whenToUs: 'x' }, neverTogether: [{ props: { Size: 'S', Media: 'true' }, whyy: 'no room' }] } },
  });
  for (const [at, key, near] of [['(the file)', 'construct', 'construction'], ['guards[0]', 'vlaue', 'value'], ['components.acmePanel', 'useInsted', 'useInstead'],
    ['components.acmePanel.bindings.Size', 'atribute', 'attribute'], ['components.acmePanel.guidance', 'whenToUs', 'whenToUse']])
    assert.ok(said.includes(`${at}: unknown key "${key}" (did you mean "${near}"?), read as nothing`), `${at} ${key}: ${JSON.stringify(said, null, 1)}`);
  assert.ok(said.some((l) => l.startsWith('components.acmePanel.neverTogether[0]: unknown key "whyy" (did you mean "why"?)')), said.join('\n'));
  assert.ok(said.includes('components.acmePanel.bindings.Size: needs "attribute" (the code prop) or "slot" (the code slot), else it binds nothing'));
  assert.ok(lines({ components: { acmePanel: { zzzz: 1 } } }).includes('components.acmePanel: unknown key "zzzz", read as nothing'), 'nothing near: no guess');
});

test('a value of the wrong kind is said where it is', () => {
  const said = lines({ components: { acmePanel: { whenNotToUse: ['for a line'], neverCombineWith: 'badge', examples: [{ caption: 'x' }], links: [{ url: 3 }] } } });
  assert.ok(said.some((l) => l.startsWith('components.acmePanel.whenNotToUse: is array, where string is expected')), said.join('\n'));
  assert.ok(said.some((l) => l.startsWith('components.acmePanel.neverCombineWith: is string, where array is expected')));
  assert.ok(said.some((l) => l.startsWith('components.acmePanel.examples[0]: lacks nodeId')));
  assert.ok(said.some((l) => l.startsWith('components.acmePanel.links[0].url: is integer')));
  assert.deepEqual(authoredShape([], known).map((f) => f.kind), ['authored-shape'], 'a file that is not an object at all');
});

test('every name the file points at must be one the system has, with the one it was meant to be', () => {
  const said = lines({ components: {
    acmePanl: {},
    acmePanel: {
      useInstead: ['listRw'], neverCombineWith: ['badg'], onlyInside: ['nowhere'], useFor: [{ purpose: 'lists', instead: ['listRow', 'lstRow'] }, 'a carousel'],
      bindings: { Sise: { attribute: 'size' }, Title: { slot: true } }, propDescriptions: { Medai: 'x' },
      neverTogether: [{ Size: 'XL', Media: 'true' }, { props: { Sizes: 'S', Media: 'true' } }],
      behaviourExceptions: { 'keys-togle': 'https://example.com' },
    },
  } });
  for (const l of [
    'components.acmePanl: the component "acmePanl" is not one the system has (did you mean "acmePanel"?), so nothing follows it',
    'components.acmePanel.useInstead: the component "listRw" is not one the system has (did you mean "listRow"?), so nothing follows it',
    'components.acmePanel.neverCombineWith: the component "badg" is not one the system has (did you mean "badge"?), so nothing follows it',
    'components.acmePanel.onlyInside: the component "nowhere" is not one the system has, so nothing follows it',
    'components.acmePanel.useFor[0].instead: the component "lstRow" is not one the system has (did you mean "listRow"?), so nothing follows it',
    'components.acmePanel.useFor[1].purpose: the purpose "a carousel" is not one the system has, so nothing follows it',
    'components.acmePanel.bindings: the Figma property "Sise" is not one the system has (did you mean "Size"?), so nothing follows it',
    'components.acmePanel.propDescriptions: the Figma property "Medai" is not one the system has (did you mean "Media"?), so nothing follows it',
    'components.acmePanel.neverTogether[0].Size: the option "XL" is not one the system has, so nothing follows it',
    'components.acmePanel.neverTogether[1]: the Figma property "Sizes" is not one the system has (did you mean "Size"?), so nothing follows it',
    'components.acmePanel.behaviourExceptions: the behaviour "keys-togle" is not one the system has (did you mean "keys-toggle"?), so nothing follows it',
  ]) assert.ok(said.includes(l), `${l}\n---\n${said.join('\n')}`);
  assert.ok(!said.some((l) => /"Title"|"lists"|"listRow" is not/.test(l)), 'a Figma property with its id, a purpose in the plural and a name that exists are not flagged');
  assert.deepEqual(authoredShape({ components: { anything: { useInstead: 'whatever' } } }, {}), [], 'names this run did not read are never guessed');
});

test('nearestName finds a slip, a name cut short and the same letters, and guesses nothing far away', () => {
  assert.equal(nearestName('atribute', ['attribute', 'slot']), 'attribute');
  assert.equal(nearestName('use_instead', ['useInstead']), 'useInstead');
  assert.equal(nearestName('construct', ['construction', 'components']), 'construction');
  assert.equal(nearestName('zzzz', ['attribute', 'slot']), null);
  assert.equal(nearestName('', ['a']), null);
});

// The names of the system come from Figma and from the code alike: a component only the code has, in any of the four
// frameworks, is one the file may point at, and a slip in its name is still said.
test('a component only the code has is a name the file may point at: Vue, React, Angular and Web Components alike', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n', 'vars.json': { color: { light: {} }, sizing: {}, typography: {} },
    'struct.json': { components: { acmePanel: { nodeId: '1:1', h: 24 } } },
    'props.json': { acmePanel: { nodeId: '1:1', properties: { Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['S', 'M'] } } } },
  });
  const put = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); };
  put('src/components/StatusPill.vue', '<template><span class="status-pill"><slot /></span></template>\n<script setup>defineProps({ tone: String })</script>\n');
  put('src/components/MetricCard.tsx', 'export function MetricCard({ value }: { value: string }) { return <div className="metric-card">{value}</div>; }\n');
  put('src/components/rating-stars.component.ts', "import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-rating-stars', template: '<div class=\"rating-stars\"></div>' })\nexport class RatingStarsComponent { @Input() value = 0; }\n");
  put('src/components/acme-hint.ts', "import { LitElement, html } from 'lit';\nexport class AcmeHint extends LitElement { render() { return html`<p class=\"acme-hint\"><slot></slot></p>`; } }\ncustomElements.define('acme-hint', AcmeHint);\n");
  const cfg = { paths: { themeCSS: 'theme.css', snapshotVars: 'vars.json', snapshotStructure: 'struct.json', compPropsSnapshot: 'props.json' }, figma: { modes: [{ name: 'Light', snapshotKey: 'light' }] } };
  const first = await generateContracts(dir, cfg, {});
  const names = first.components.map((c) => c.name ?? c).map(String);
  const code = ['StatusPill', 'MetricCard', 'rating-stars', 'acme-hint'].filter((n) => names.some((x) => x.toLowerCase() === n.toLowerCase()));
  assert.equal(code.length, 4, `every framework's component is a component of the system: ${names.join(', ')}`);
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({ components: { acmePanel: { useInstead: [...code, 'StatusPil'], neverTogether: [{ Size: 'L', Tone: 'x' }] } } }));
  const r = await generateContracts(dir, cfg, { force: true });
  assert.deepEqual(r.authoredIssues, [
    'components.acmePanel.useInstead: the component "StatusPil" is not one the system has (did you mean "StatusPill"?), so nothing follows it',
    'components.acmePanel.neverTogether[0].Size: the option "L" is not one the system has, so nothing follows it',
    'components.acmePanel.neverTogether[0]: the Figma property "Tone" is not one the system has, so nothing follows it',
  ]);
});
