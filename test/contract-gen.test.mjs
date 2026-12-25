// contract-gen.mjs (Phase A) — the standard contract emitter.
// Pins: (1) it emits a W3C DTCG token dictionary + a schema-valid per-component
// contract whose anatomy references tokens by {family.token} and never copies token
// VALUES in; (2) regeneration is merge-aware — authored fields (version, semantics,
// props[].bindings.code) survive, captured fields refresh from the snapshots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { makeFixture } from './helpers.mjs';
import { generateContracts, usageCounts, clashLine } from '../lib/contract-gen.mjs';

const cfg = {
  paths: {
    themeCSS: 'theme.css', snapshotVars: 'vars.json', snapshotStructure: 'struct.json',
    compPropsSnapshot: 'props.json', structureContract: 'structure-contract.mjs',
  },
  figma: { modes: [{ name: 'Light', snapshotKey: 'light' }, { name: 'Dark', snapshotKey: 'dark' }] },
  contracts: { pilot: ['buttonPrimary'] },
};

const fixture = () => makeFixture({
  'theme.css': ':root{}\n',
  'vars.json': {
    color: {
      light: { 'buttonPrimary/background/color': '#0a84ff', 'buttonPrimary/iconText/color': '#ffffff' },
      dark:  { 'buttonPrimary/background/color': '#0060df', 'buttonPrimary/iconText/color': '#ffffff' },
    },
    sizing: { 'radii/button': '24px', 'padding/xs': '4px' },
    typography: { m: { size: '11px', weight: '600', lh: '16px' } },
  },
  'struct.json': { components: { buttonPrimary: { nodeId: '1428:21123', h: 24, paddingVar: { tb: null, lr: 'padding/xs' }, gapVar: null, fontSizeVar: 'm', innerRadiusVar: 'radii/button' } } },
  'props.json': { buttonPrimary: { nodeId: '1428:21123', properties: {
    'label-content#1428:0': { type: 'TEXT', defaultValue: 'label' },
    'disabled': { type: 'VARIANT', defaultValue: 'false', variantOptions: ['false', 'true'] },
    'icon-swap': { type: 'INSTANCE_SWAP', defaultValue: 'IconChevron' },
  }, annotations: [] } },
  'structure-contract.mjs': "export const CONTRACT = { buttonPrimary: { h:24, paddingVar:{tb:null,lr:'padding/xs'}, gapVar:null, gapPx:0, fontSizeVar:'m', innerRadiusVar:'radii/button', strokeSides:'none', children:[{name:'LabelContainer', cssSelector:'.buttonPrimary span', gapVar:null, paddingVar:{tb:null,lr:'padding/xs'}}], propertyMap:{ disabled:{ false:'.buttonPrimary', true:'.buttonPrimary:disabled' } } } };\n",
});

test('emits a DTCG dictionary + a schema-valid contract that references tokens by {family.token}, no values copied in', async () => {
  const dir = fixture();
  const r = await generateContracts(dir, cfg, {});
  assert.deepEqual(r.invalid, [], 'contract must validate against the schema: ' + JSON.stringify(r.invalid));
  assert.equal(r.components.length, 1);

  const tokens = JSON.parse(readFileSync(r.tokensOut, 'utf8'));
  assert.equal(tokens.radii.button.$type, 'dimension');
  // DTCG's official version, 2025.10: a dimension is its number and unit, a colour its space, components and hex.
  assert.deepEqual(tokens.radii.button.$value, { value: 24, unit: 'px' });
  assert.equal(tokens.buttonPrimary.background.color.$type, 'color');
  assert.deepEqual(tokens.buttonPrimary.background.color.$value, { colorSpace: 'srgb', components: [0.0392, 0.5176, 1], hex: '#0a84ff' });
  assert.equal(tokens.buttonPrimary.background.color.$extensions['com.rms.design-system-engine'].modes.dark.hex, '#0060df');
  assert.equal(tokens.typography.m.$type, 'typography');
  assert.deepEqual(tokens.typography.m.$value, { fontSize: { value: 11, unit: 'px' }, fontWeight: 600, lineHeight: 1.4545 });

  const c = JSON.parse(readFileSync(join(r.outDir, 'buttonPrimary.contract.json'), 'utf8'));
  assert.equal(c.id, 'rms.buttonPrimary');
  const disabled = c.props.find((p) => p.name === 'disabled');
  assert.equal(disabled.bindings.figma.kind, 'VARIANT');
  assert.equal(disabled.bindings.figma.property, 'disabled');
  assert.equal(disabled.bindings.code, null, 'bindings.code is authored, starts unset');
  assert.deepEqual(disabled.options, ['false', 'true']);
  // anatomy references tokens by {family.token}; the resolved values live ONLY in the token file.
  assert.equal(c.anatomy.root.radiusToken, '{radii.button}');
  assert.equal(c.anatomy.root.inset.inlineToken, '{padding.xs}');
  assert.equal(c.anatomy.LabelContainer.selector, '.buttonPrimary span');
  const blob = JSON.stringify(c);
  assert.ok(!blob.includes('24px'), 'contract must not duplicate token dimension VALUES');
  assert.ok(!blob.includes('#0a84ff'), 'contract must not duplicate token color VALUES');
  // disabled maps to a state selector
  assert.ok(c.states.some((s) => s.name === 'disabled=true' && s.selector === '.buttonPrimary:disabled'));

  // generated DS data is kept LOCAL by default: a .gitignore is dropped in each output dir
  assert.ok(readFileSync(join(r.outDir, '.gitignore'), 'utf8').includes('*'), 'contracts dir must be gitignored');
  assert.ok(readFileSync(join(dirname(r.tokensOut), '.gitignore'), 'utf8').includes('*'), 'tokens dir must be gitignored');
});

test('by default emits a contract for EVERY component the scan found (no fixed pilot, project-agnostic)', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: { 'a/color': '#111' }, dark: { 'a/color': '#222' } }, sizing: { 'radii/x': '2px' }, typography: {} },
    'struct.json': { components: {
      widgetOne: { nodeId: '1:1', h: 10, paddingVar: { tb: null, lr: null }, innerRadiusVar: 'radii/x' },
      widgetTwo: { nodeId: '2:2', h: 20, paddingVar: { tb: null, lr: null } },
    } },
    'props.json': { _updated: 'x', widgetOne: { nodeId: '1:1', properties: {}, annotations: [] }, widgetTwo: { nodeId: '2:2', properties: {}, annotations: [] } },
    'structure-contract.mjs': 'export const CONTRACT = { widgetThree: { h:5, paddingVar:{tb:null,lr:null} } };\n',
  });
  // cfg with NO contracts.only / .pilot → default is "everything scanned"
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.deepEqual([...r.components].sort(), ['widgetOne', 'widgetThree', 'widgetTwo']);
  for (const n of ['widgetOne', 'widgetTwo', 'widgetThree']) {
    assert.ok(readFileSync(join(r.outDir, `${n}.contract.json`), 'utf8').includes(`rms.${n}`), `${n} contract must be emitted`);
  }
});

test('emits token $description/$deprecated (tokenMeta), captured component description, and authored prop descriptions', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': {
      color: { light: { 'buttonPrimary/background/color': '#111' }, dark: { 'buttonPrimary/background/color': '#222' } },
      sizing: { 'radii/button': '24px', 'radii/legacy': '8px' },
      typography: {},
      tokenMeta: {
        'radii/button': { description: 'Corner radius for buttons.' },
        'radii/legacy': { deprecated: true },
      },
    },
    'struct.json': { components: { buttonPrimary: { nodeId: '1:1', h: 24, paddingVar: { tb: null, lr: null }, innerRadiusVar: 'radii/button' } } },
    'props.json': { buttonPrimary: { nodeId: '1:1', description: 'Primary call to action.', properties: { disabled: { type: 'VARIANT', defaultValue: 'false', variantOptions: ['false', 'true'] } }, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { buttonPrimary: { h:24, paddingVar:{tb:null,lr:null}, innerRadiusVar:'radii/button' } };\n",
  });
  // prop descriptions are authored (Figma property defs carry none)
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({ components: { buttonPrimary: { propDescriptions: { disabled: 'Whether the button is disabled.' } } } }, null, 2));

  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  const tokens = JSON.parse(readFileSync(r.tokensOut, 'utf8'));
  assert.equal(tokens.radii.button.$description, 'Corner radius for buttons.');   // captured from tokenMeta
  assert.equal(tokens.radii.button.$deprecated, false);
  assert.equal(tokens.radii.legacy.$deprecated, true);                            // captured deprecation

  const c = JSON.parse(readFileSync(join(r.outDir, 'buttonPrimary.contract.json'), 'utf8'));
  assert.equal(c.description, 'Primary call to action.');                          // captured Figma component description
  assert.equal(c.props.find((p) => p.name === 'disabled').description, 'Whether the button is disabled.');  // authored
});

test('each token keeps Figma\'s id for it, a text style its own, never a variable\'s of the same short name', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': {
      color: { light: { 'text/primary': '#111' }, dark: { 'text/primary': '#eee' } },
      sizing: { m: '4px', l: '8px' },
      typography: { 'body/m': { size: '14px', weight: 400, lh: '20px' }, 'caption/l': { size: '12px', weight: 400, lh: '16px' } },
      tokenIds: { 'text/primary': 'VariableID:1:1', m: 'VariableID:1:2', l: 'VariableID:1:3' },
      textStyleIds: { 'body/m': 'S:abc' },
    },
    'struct.json': { components: {} },
    'props.json': {},
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  const tokens = JSON.parse(readFileSync(r.tokensOut, 'utf8'));
  const id = (leaf) => leaf.$extensions?.['com.rms.design-system-engine']?.figmaId ?? null;
  assert.equal(id(tokens.text.primary), 'VariableID:1:1', 'a colour, beside its other modes');
  assert.equal(id(tokens.m), 'VariableID:1:2');
  assert.equal(id(tokens.typography.m), 'S:abc', 'a text style its own');
  assert.equal(id(tokens.typography.l), null, 'never the variable named l');
  assert.equal(tokens.text.primary.$extensions['com.rms.design-system-engine'].modes.dark.hex, '#eeeeee', 'the modes kept beside it');
});

test('lints contract.authored.json: a malformed binding is surfaced, a valid one is not', async () => {
  const dir = fixture();
  writeFileSync(join(dir, 'contract.authored.json'), JSON.stringify({
    components: { buttonPrimary: { bindings: {
      disabled: { atribute: 'isDisabled' },   // typo: should be "attribute"
      'label-content': { slot: true },          // valid
    } } },
  }, null, 2));
  const r = await generateContracts(dir, cfg, {});
  assert.ok(
    r.authoredIssues.some((i) => /disabled/.test(i) && /unknown key "atribute"/.test(i) && /did you mean "attribute"/.test(i)),
    'expected a typo hint: ' + JSON.stringify(r.authoredIssues),
  );
  assert.ok(!r.authoredIssues.some((i) => /label-content/.test(i)), 'a valid binding must not be flagged');
});

test('authored decisions live in the committed contract.authored.json; regen reflects them and refreshes captured', async () => {
  const dir = fixture();
  const r1 = await generateContracts(dir, cfg, {});
  // the committed authored file is scaffolded on first run
  assert.ok(existsSync(r1.authoredPath), 'authored file scaffolded');

  // author a binding + semantics + version in the COMMITTED authored file (not the local view)
  const authored = JSON.parse(readFileSync(r1.authoredPath, 'utf8'));
  authored.components.buttonPrimary = {
    version: '1.2.0',
    semantics: { element: 'button', aria: { 'aria-disabled': 'reflects the disabled state' } },
    bindings: { disabled: { attribute: 'isDisabled' } },
  };
  writeFileSync(r1.authoredPath, JSON.stringify(authored, null, 2));

  // change a captured input (token value) and regenerate
  const vars = JSON.parse(readFileSync(join(dir, 'vars.json'), 'utf8'));
  vars.sizing['radii/button'] = '999px';
  writeFileSync(join(dir, 'vars.json'), JSON.stringify(vars));
  const r2 = await generateContracts(dir, cfg, {});

  const c2 = JSON.parse(readFileSync(join(r2.outDir, 'buttonPrimary.contract.json'), 'utf8'));
  // authored reflected FROM the committed file
  assert.equal(c2.version, '1.2.0');
  assert.equal(c2.semantics.element, 'button');
  assert.deepEqual(c2.props.find((p) => p.name === 'disabled').bindings.code, { attribute: 'isDisabled' });
  // captured refreshed: the token dictionary picked up the new value; the contract still refs by name
  const tokens = JSON.parse(readFileSync(r2.tokensOut, 'utf8'));
  assert.deepEqual(tokens.radii.button.$value, { value: 999, unit: 'px' });
  assert.equal(c2.anatomy.root.radiusToken, '{radii.button}');
});

test('detects breaking vs additive contract changes and token removals between runs', async () => {
  const files = {
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {}, dark: {} }, sizing: { 'radii/button': '24px', 'radii/legacy': '8px' }, typography: {} },
    'struct.json': { components: { widget: { nodeId: '1:1', h: 10, paddingVar: { tb: null, lr: null }, innerRadiusVar: 'radii/button' } } },
    'props.json': { widget: { nodeId: '1:1', properties: { variant: { type: 'VARIANT', defaultValue: 'a', variantOptions: ['a', 'b'] } }, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { widget: { h:10, paddingVar:{tb:null,lr:null}, innerRadiusVar:'radii/button' } };\n",
  };
  const dir = makeFixture(files);
  const cfgLocal = { paths: cfg.paths, figma: cfg.figma };
  await generateContracts(dir, cfgLocal, {});   // baseline

  // Break the shape: remove option "b", change the default, remove a token, add a token.
  writeFileSync(join(dir, 'props.json'), JSON.stringify({ widget: { nodeId: '1:1', properties: { variant: { type: 'VARIANT', defaultValue: 'z', variantOptions: ['a'] } }, annotations: [] } }));
  writeFileSync(join(dir, 'vars.json'), JSON.stringify({ color: { light: {}, dark: {} }, sizing: { 'radii/button': '24px', 'radii/new': '2px' }, typography: {} }));
  const r = await generateContracts(dir, cfgLocal, {});

  assert.ok(r.breaking.some((c) => c.level === 'breaking' && /removed option\(s\) b/.test(c.msg)), 'option removal is breaking: ' + JSON.stringify(r.breaking));
  assert.ok(r.breaking.some((c) => c.level === 'breaking' && /default changed/.test(c.msg)), 'default change is breaking');
  assert.ok(r.breaking.some((c) => c.level === 'breaking' && /token "radii\.legacy" removed/.test(c.msg)), 'token removal is breaking');
  assert.ok(r.breaking.some((c) => c.level === 'additive' && /token "radii\.new" added/.test(c.msg)), 'token addition is additive');
  assert.ok(r.breaking.some((c) => /bump the major/.test(c.msg)), 'version-bump note present when version unchanged');
});

test('flags a contract that references a token defined nowhere (silent-failure risk)', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {}, dark: {} }, sizing: { 'radii/button': '24px' }, typography: {} },
    'struct.json': { components: { widget: { nodeId: '1:1', h: 10, paddingVar: { tb: null, lr: null }, innerRadiusVar: 'radii/ghost' } } },
    'props.json': { widget: { nodeId: '1:1', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { widget: { h:10, paddingVar:{tb:null,lr:null}, innerRadiusVar:'radii/ghost' } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.ok(r.undefinedRefs.some((u) => /widget/.test(u) && /radii\.ghost/.test(u)), 'undefined ref flagged: ' + JSON.stringify(r.undefinedRefs));
});

test('flags a semantic type mismatch (a color token used where a dimension is expected)', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: { 'brand/color': '#111' }, dark: { 'brand/color': '#222' } }, sizing: { 'radii/button': '24px' }, typography: {} },
    'struct.json': { components: { widget: { nodeId: '1:1', h: 10, paddingVar: { tb: null, lr: null }, innerRadiusVar: 'brand/color' } } },
    'props.json': { widget: { nodeId: '1:1', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { widget: { h:10, paddingVar:{tb:null,lr:null}, innerRadiusVar:'brand/color' } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.ok(
    r.typeMismatches.some((t) => /widget/.test(t) && /brand\.color/.test(t) && /color/.test(t) && /dimension/.test(t)),
    'type mismatch flagged: ' + JSON.stringify(r.typeMismatches),
  );
  assert.equal(r.undefinedRefs.length, 0, 'the token exists, so it is not undefined — only mistyped');
});

test('emits an llms.txt AI index listing components and the token dictionary', async () => {
  const dir = fixture();
  const r = await generateContracts(dir, cfg, {});
  const llms = readFileSync(r.llmsOut, 'utf8');
  assert.match(llms, /# Design system/);
  assert.match(llms, /buttonPrimary\]\(\.\/buttonPrimary\.contract\.json\)/);
  assert.match(llms, /tokens\.json/);
  // the index says to use the components, not only which exist.
  assert.match(llms, /\*\*Use these components\.\*\* This design system is part of this project: build nothing by hand/);
  assert.match(llms, /--query <name>/);
});

test('a token whose path collides with another is surfaced in droppedTokens, not silently lost', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    // color "spacing" (a leaf) then sizing "spacing/xs" (would descend through the leaf) → collision
    'vars.json': { color: { light: { spacing: '#111' }, dark: { spacing: '#111' } }, sizing: { 'spacing/xs': '4px' }, typography: {} },
    'struct.json': { components: { widget: { nodeId: '1:1', h: 10, paddingVar: { tb: null, lr: null } } } },
    'props.json': { widget: { nodeId: '1:1', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { widget: { h:10, paddingVar:{tb:null,lr:null} } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.ok(r.droppedTokens.includes('spacing/xs'), 'collision surfaced: ' + JSON.stringify(r.droppedTokens));
  // a cleanly-namespaced DS drops nothing
  const r2 = await generateContracts(fixture(), cfg, {});
  assert.deepEqual(r2.droppedTokens, []);
  assert.deepEqual(r2.tokenClashes, []);
});

test('a token and a group of the same name are both named, with their collections, and the one file is kept', async () => {
  // Either order: the group placed first (xs/raised, then xs) and the token first (gap, then gap/inner).
  const figmaTokens = { tokens: [
    { name: 'xs/raised', collection: 'Shadows' }, { name: 'xs', collection: 'Spacing' },
    { name: 'gap', collection: 'Spacing' }, { name: 'gap/inner', collection: 'Layout' },
  ] };
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: { 'xs/raised': '#111' }, dark: { 'xs/raised': '#111' } }, sizing: { xs: '4px', gap: '8px', 'gap/inner': '4px' }, typography: {}, figmaTokens },
    'struct.json': { components: { widget: { nodeId: '1:1', h: 10, paddingVar: { tb: null, lr: null } } } },
    'props.json': { widget: { nodeId: '1:1', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { widget: { h:10, paddingVar:{tb:null,lr:null} } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.deepEqual(r.droppedTokens.sort(), ['gap/inner', 'xs']);
  const lines = Object.fromEntries(r.tokenClashes.map((c) => [c.name, c.line]));
  assert.equal(lines.xs, 'In Figma, `xs` (collection Spacing) is a variable and `xs/…` (collection Shadows) is a group of variables: one tokens.json cannot hold both. Rename one in Figma.');
  assert.equal(lines['gap/inner'], 'In Figma, `gap` (collection Spacing) is a variable and `gap/…` (collection Layout) is a group of variables: one tokens.json cannot hold both. Rename one in Figma.');
  // One tokens.json still, holding the side placed first.
  const tokens = JSON.parse(readFileSync(r.tokensOut, 'utf8'));
  assert.equal(tokens.xs.raised.$type, 'color');
  assert.equal(tokens.gap.$type, 'dimension');
  // No collection captured (an older snapshot): the line still names both sides.
  assert.equal(clashLine({ leaf: { name: 'a', kind: 'variable', collection: null }, group: { name: 'a', kind: 'variable', collection: null } }), 'In Figma, `a` is a variable and `a/…` is a group of variables: one tokens.json cannot hold both. Rename one in Figma.');
});

test('emits a grounded usage scaffold from the contract props (default / first option)', async () => {
  const dir = fixture();
  const r = await generateContracts(dir, cfg, {});
  const c = JSON.parse(readFileSync(join(r.outDir, 'buttonPrimary.contract.json'), 'utf8'));
  assert.ok(c.usage, 'contract should carry a usage scaffold');
  assert.equal(c.usage.props['label-content'], 'label', 'text prop uses its default value');
  assert.equal(c.usage.props.disabled, 'false', 'variant prop uses its default (or first option)');
});

test('emits slot constraints from the INSTANCE_SWAP props', async () => {
  const dir = fixture();
  const r = await generateContracts(dir, cfg, {});
  const c = JSON.parse(readFileSync(join(r.outDir, 'buttonPrimary.contract.json'), 'utf8'));
  assert.ok(Array.isArray(c.slots) && c.slots.length, 'contract should carry a slots array');
  const icon = c.slots.find((s) => s.name === 'icon-swap');
  assert.ok(icon, 'the INSTANCE_SWAP prop is emitted as a slot');
  assert.equal(icon.default, 'IconChevron');
});

test('usageCounts counts how many components depend on each token / component (blast radius)', () => {
  const built = [
    { name: 'buttonPrimary',   contract: { anatomy: { root: { radiusToken: '{radii.button}' } }, relationships: { composesWith: ['icon'] } } },
    { name: 'buttonSecondary', contract: { anatomy: { root: { radiusToken: '{radii.button}' } }, relationships: { composesWith: ['icon'] } } },
    { name: 'card',            contract: { anatomy: { root: { gapToken: '{spacing.md}' } } } },
  ];
  const u = usageCounts(built);
  assert.equal(u.tokens.get('radii.button'), 2, 'radii.button is used by 2 components');
  assert.equal(u.tokens.get('spacing.md'), 1);
  assert.equal(u.components.get('icon'), 2, 'icon is composed by 2 components');
});

test('a slot takes Figma\'s preferred components, and a boolean names the layers it toggles', async () => {
  const dir = fixture();
  const st = JSON.parse(readFileSync(join(dir, 'struct.json'), 'utf8'));
  st.components.buttonPrimary.slots = { 'icon-swap': ['IconChevron', 'IconPlus'] };
  st.components.buttonPrimary.toggles = { 'show-icon': ['Icon'] };
  writeFileSync(join(dir, 'struct.json'), JSON.stringify(st));
  const pr = JSON.parse(readFileSync(join(dir, 'props.json'), 'utf8'));
  pr.buttonPrimary.properties['show-icon#1:9'] = { type: 'BOOLEAN', defaultValue: true };
  writeFileSync(join(dir, 'props.json'), JSON.stringify(pr));
  const r = await generateContracts(dir, cfg, {});
  assert.deepEqual(r.invalid, []);
  const c = JSON.parse(readFileSync(join(r.outDir, 'buttonPrimary.contract.json'), 'utf8'));
  assert.deepEqual(c.slots.find((s) => s.name === 'icon-swap').accepts, ['IconChevron', 'IconPlus']);
  assert.deepEqual(c.props.find((p) => p.name === 'show-icon').toggles, ['Icon']);
});

test('llms.txt stays small enough for an agent to read whole: past the limit the catalog table stays in catalog.json', async () => {
  const { buildLlms, LLMS_MAX_BYTES } = await import('../lib/contract-gen.mjs');
  const built = Array.from({ length: 400 }, (_, i) => ({ name: `component${i}`, contract: { description: 'A component with a long enough description to take some room in the index.', props: [{ name: 'size' }, { name: 'tone' }] } }));
  const catalog = { rules: ['Use only these components.'], components: Object.fromEntries(built.map((b) => [b.name, { selector: `.${b.name}`, props: { Size: { type: 'enum', values: ['S', 'M', 'L'] }, Tone: { type: 'enum', values: ['neutral', 'danger'] } } }])) };
  const text = buildLlms(built, {}, 0, catalog);
  assert.match(text, /The full table \(400 components\) is too long to read at once: ask for one component with `rms-design-system-engine --query <name>`/);
  assert.ok(Buffer.byteLength(text) < Buffer.byteLength(buildLlms(built, {}, 0, catalog, { maxBytes: Infinity })));
  assert.equal(LLMS_MAX_BYTES, 65536);
  // A small system keeps its table.
  const few = built.slice(0, 3);
  assert.doesNotMatch(buildLlms(few, {}, 0, { rules: [], components: Object.fromEntries(few.map((b) => [b.name, { props: {} }])) }), /too long/);
});

test('llms.txt carries the owner\'s primitives table, and nothing when there is none', async () => {
  const { primitiveGuideLines } = await import('../lib/primitives.mjs');
  const { buildLlms } = await import('../lib/contract-gen.mjs');
  const primitives = primitiveGuideLines({ primitives: [{ component: 'Text', props: { size: 'small' }, when: { font: 'var(--body-small)' } }] });
  const text = buildLlms([], {}, 0, null, { primitives });
  assert.match(text, /## Primitives\n\nWrite the component, never a plain element \(div, span, p\) styled like it:\n- <Text size="small"> for an element styled with font: var\(--body-small\)\n/);
  assert.doesNotMatch(buildLlms([], {}, 0, null), /Primitives/);
});

test('llms.txt says what each token is for in the team\'s words, the brand\'s first, the same words once', async () => {
  const { buildLlms } = await import('../lib/contract-gen.mjs');
  const tokens = {
    surface: { card: { color: { $value: '#fff', $description: 'Behind a card and its content' } }, sheet: { color: { $value: '#fafafa', $description: 'Behind a card and its content' } } },
    base: { accent: { color: { $value: '#05f', $description: 'The main brand colour' } }, weight: { $value: 400, $description: 'font-weight' }, old: { $value: 1, $description: '@deprecated' } },
  };
  const text = buildLlms([], tokens, 5, null);
  assert.match(text, /\*\*What the tokens are for, in the team's words \(their Figma descriptions, 3 tokens\):\*\*\n  The main brand colour: base\/accent\/color\n  Behind a card and its content: surface\/card\/color, surface\/sheet\/color\n/);
  assert.doesNotMatch(text, /font-weight|deprecated/, 'a description that only names what it sets, or only that it is deprecated, is left out');
  assert.doesNotMatch(buildLlms([], { a: { $value: 1 } }, 1, null), /What the tokens are for/);
});

test('a component named with a slash (table/row) gets its own folder, not a failed write', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {}, dark: {} }, sizing: {} },
    'struct.json': { components: { 'table/row': { nodeId: '1:2', h: 32 } } },
    'props.json': { 'table/row': { nodeId: '1:2', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { 'table/row': { h: 32 } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.ok(r.components.includes('table/row'), JSON.stringify(r.components));
  assert.ok(existsSync(join(r.outDir, 'table', 'row.contract.json')));
});

test('a text style keeps a token when Figma also has variables under its name (typography/m/font-size): textStyle.m, and the contract points there', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {}, dark: {} }, sizing: { 'typography/m/font-size': '11px', 'typography/m/line-height': '16px' }, typography: { m: { size: '11px', weight: '600', lh: '16px' }, s: { size: '10px', weight: '700', lh: '15px' } } },
    'struct.json': { components: { label: { nodeId: '1:3', h: 16, fontSizeVar: 'm' }, tag: { nodeId: '1:4', h: 16, fontSizeVar: 's' } } },
    'props.json': { label: { nodeId: '1:3', properties: {}, annotations: [] }, tag: { nodeId: '1:4', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { label: { h: 16, fontSizeVar: 'm' }, tag: { h: 16, fontSizeVar: 's' } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.deepEqual(r.undefinedRefs, []);
  assert.deepEqual(r.droppedTokens ?? [], []);
  const tokens = JSON.parse(readFileSync(r.tokensOut, 'utf8'));
  assert.deepEqual(tokens.typography.m['font-size'].$value, { value: 11, unit: 'px' }, 'the variables keep their own path');
  assert.deepEqual(tokens.textStyle.m.$value.fontSize, { value: 11, unit: 'px' });
  assert.equal(tokens.typography.s.$type, 'typography', 'a style with no variables under it stays where it was');
  assert.equal(JSON.parse(readFileSync(join(r.outDir, 'label.contract.json'), 'utf8')).anatomy.root.typographyToken, '{textStyle.m}');
  assert.equal(JSON.parse(readFileSync(join(r.outDir, 'tag.contract.json'), 'utf8')).anatomy.root.typographyToken, '{typography.s}');
});

test('a size bound to a scale\'s variable (s) points at that scale\'s style: the one its weight names, else the regular one', async () => {
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {}, dark: {} }, sizing: { 'typography/s/font-size': '12px' }, typography: { 's/regular': { size: '12px', weight: '400', lh: '16px' }, 's/strong': { size: '12px', weight: '700', lh: '16px' }, 'm/regular': { size: '14px', weight: '400', lh: '20px' } } },
    'struct.json': { components: { tag: { nodeId: '1:3', h: 16, fontSizeVar: 's' }, label: { nodeId: '1:4', h: 16, fontSizeVar: 's', fontWeightVar: 'strong' } } },
    'props.json': { tag: { nodeId: '1:3', properties: {}, annotations: [] }, label: { nodeId: '1:4', properties: {}, annotations: [] } },
    'structure-contract.mjs': "export const CONTRACT = { tag: { h: 16, fontSizeVar: 's' }, label: { h: 16, fontSizeVar: 's', fontWeightVar: 'strong' } };\n",
  });
  const r = await generateContracts(dir, { paths: cfg.paths, figma: cfg.figma }, {});
  assert.deepEqual(r.undefinedRefs, [], 'never {typography.s}');
  const token = (n) => JSON.parse(readFileSync(join(r.outDir, `${n}.contract.json`), 'utf8')).anatomy.root.typographyToken;
  assert.equal(token('tag'), '{typography.s/regular}', 'no weight named: the regular one');
  assert.equal(token('label'), '{typography.strong}', 'the weight it recorded (its style\'s short name)');
});

test('a component whose name has spaces gets an id the contract schema takes', async () => {
  const dir = makeFixture({ 'theme.css': ':root{}\n', 'vars.json': { color: { light: {}, dark: {} }, sizing: {}, typography: {} },
    'struct.json': { components: { 'Shelf - Wide': { nodeId: '1:2', h: 24 } } }, 'props.json': { 'Shelf - Wide': { nodeId: '1:2', properties: {}, annotations: [] } }, 'structure-contract.mjs': 'export const CONTRACT = {};\n' });
  const r = await generateContracts(dir, { ...cfg, contracts: { pilot: ['Shelf - Wide'] } }, {});
  assert.deepEqual(r.invalid, []);
  assert.equal(JSON.parse(readFileSync(join(r.outDir, 'Shelf - Wide.contract.json'), 'utf8')).id, 'rms.Shelf-Wide');
});
