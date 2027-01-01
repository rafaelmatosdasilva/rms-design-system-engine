// Prototype with your real components, the part that checks what an AI agent writes: each UI edit checked as it is
// made (edit-check.mjs), the team's rules read for what holds them (rule-checks.mjs), a change to the system held for a
// person's sign-off and never signed off by the agent that made it (sign-off.mjs, guard.mjs), and the agent's plan
// checked against the catalog before anything is drawn (ui-catalog.mjs, checkUi). An invented system (Acme): Tile,
// Button, Chip, cardTile. A finding with no kind of its own (ui-catalog.mjs's sentences, the edit check's colours and
// sizes, a refused sign-off, the guard's verdicts) is named here by a label of its own, and its sentence is mapped to it.
// A team rule too vague to check (rule-checks.mjs) belongs to Maintain usage guidelines.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tempDir } from '../helpers.mjs';
import { editFindings, themeSizes, editKind } from '../../lib/edit-check.mjs';
import { themeValues } from '../../lib/tailwind-check.mjs';
import { primitiveTable } from '../../lib/primitives.mjs';
import { steeringTruth } from '../../lib/steering-check.mjs';
import { varsByMode, pairsOf } from '../../lib/token-pairs.mjs';
import { systemRules } from '../../lib/system-advice.mjs';
import { formatCollections } from '../../lib/format-tokens.mjs';
import { withGuard, guardsOf } from '../../lib/lessons.mjs';
import { ruleContext, pageRules, ruleProposals } from '../../lib/rule-checks.mjs';
import { additionsOf, valueChangesOf, refusal, readHeld } from '../../lib/sign-off.mjs';
import { judge } from '../../lib/guard.mjs';
import { designRead, unexampled } from '../../lib/design-read.mjs';
import { requestHolds, noteHold } from '../../lib/request-hold.mjs';
import { checkUi, UI_SAID } from '../../lib/ui-catalog.mjs';
import { useForRules } from '../../lib/use-for.mjs';
import { tagFacts } from '../../lib/tag-use.mjs';

const F = 'prototype-with-your-real-components';
// A library the project installs that places a panel beside its control (own-behaviour.mjs).
const FLOATING = [{ pkg: '@floating-ui/dom', entry: '', name: 'computePosition', kind: 'own-anchor-position', frameworks: null }];
const G = 'maintain-usage-guidelines';

// ── edit-check.mjs ────────────────────────────────────────────────────────────────────────────────────────────────
const truth = steeringTruth({ catalog: { components: { chip: { props: {} }, button: { props: {} } } }, cssVars: ['--text-primary'] });
const base = { truth, tokenByValue: new Map() };
const TAGS = tagFacts([{ name: 'tile', tag: 'acme-tile' }, { name: 'row', tag: 'acme-row' }]);
const RETIRING = tagFacts([{ name: 'chip', tag: 'acme-chip', props: { compact: { type: 'boolean' } }, retiredProps: { dense: { useInstead: 'compact' } } }]);
const LEAVING = [{ id: '--acme-ink', name: 'acme.ink', names: ['acme.ink'], forms: ['--acme-ink'], deeper: new Set(), utilities: [], useUtilities: [], use: { id: '--acme-text', name: 'acme.text', side: 'file' } }];
const edit = (lines, more = {}, opts = {}) => editFindings(lines, lines.join('\n'), { ...base, ...more }, opts);
const editAt = (full, at, more = {}, opts = {}) => { const l = full.split('\n'); return editFindings(at.map((i) => l[i]), full, { ...base, ...more }, opts); };

// What the edit check says with no kind of its own, as the labels the module gives it (edit-check.mjs).
const said = (found) => found.map((f) => editKind(f) ?? f.text);
const chipCatalog = { components: { chip: { props: { Size: { type: 'enum', values: ['M', 'L'], codeName: 'size' } } } } };
const colours = { truth: steeringTruth({ catalog: chipCatalog, cssVars: ['--text-primary'] }), tokenByValue: new Map([['#1b2433', ['--text-primary']]]) };
const sizes = themeSizes(':root {\n  --space-2: 8px;\n  --space-3: 12px;\n}');
const primitives = primitiveTable({ primitives: [{ component: 'Text', props: { size: 'medium' }, when: { font: 'var(--body-medium)' } }] });
const imports = { replaced: { '@old/ui': '@acme/ds' }, system: '@acme/ds' };
const nesting = { modal: { children: ['button'], neverCombineWith: ['modal'], props: {} }, button: {} };
const scratchTruth = { ...truth, components: ['DataTable', 'TableRow', 'Button'] };
const copySystem = '.button { display: inline-flex; padding: 4px 12px; border-radius: 6px; background: var(--button-background); color: var(--button-text); font: inherit; }\n';
const copies = { targets: () => systemRules(copySystem, { button: '.button' }) };
const pairTheme = [':root {', '  --content-on-interactive: #ffffff;', '  --surface-interactive: #1a5fd0;', '  --surface-base: #ffffff;', '}'].join('\n');
const colorVars = varsByMode(pairTheme);
const pairs = pairsOf(colorVars);
const formats = formatCollections({ modeVariants: { Market: { modes: [{ name: 'United Kingdom', snapshotKey: 'uk' }, { name: 'Brazil', snapshotKey: 'br' }], vars: {
  'format/date': { kind: 'string', values: { uk: 'DD/MM/YYYY', br: 'DD/MM/YYYY' } },
} } } });
const guards = guardsOf(withGuard({ kind: 'value', value: '#fff', use: 'var(--surface-page)', component: 'cardTile' }, { id: 'L5', say: 'a tile sits on the page surface' }).authored);

// ── rule-checks.mjs ───────────────────────────────────────────────────────────────────────────────────────────────
const ruleCtx = ruleContext({ components: { Tile: { props: { tone: { options: ['calm', 'loud'] } } }, Button: { props: { variant: { options: ['primary', 'secondary'] } } } } });
const proposalsFor = (rule) => {
  const entity = { name: 'Tile', whenToUse: ['To group related content.'], purpose: ['A tile groups related content.'], rules: [rule] };
  const page = pageRules(entity, 'Tile', ruleCtx);
  return [...ruleProposals(new Map(page ? [[entity, page]] : [])).values()];
};

// ── sign-off.mjs, guard.mjs ───────────────────────────────────────────────────────────────────────────────────────
const CHIP = `<script setup>\ndefineProps({ size: { type: String, default: 's', validator: (v) => ['s', 'l'].includes(v) } })\n</script>\n`;
const THEME = ':root {\n  --acme-surface: #eeeeee;\n}\n';
const cfg = { paths: { themeCSS: 'src/theme.css' } };
const project = () => {
  const root = tempDir('proof-signoff-');
  const files = {
    'ds-config.json': JSON.stringify(cfg),
    'src/theme.css': THEME,
    'src/Chip.vue': CHIP,
    'contracts/chip.contract.json': JSON.stringify({ name: 'chip', source: { code: { file: 'src/Chip.vue' } }, props: [{ name: 'size', type: 'enum', options: ['s', 'l'] }] }),
  };
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), t); }
  return root;
};
// What sign-off.mjs refuses, as labels: the same agent session reviewing its own change, an agent's name where a person's goes.
const refused = (r) => (!r ? [] : /agent session .* made the change/.test(r) ? ['signs-own-change'] : /is not a person's name/.test(r) ? ['agent-signs-as-person'] : /made this change, so .* cannot sign it off/.test(r) ? ['same-name-signs'] : /names who reviewed the change/.test(r) ? ['no-reviewer'] : ['other']);
// The guard's verdict on an edit of the theme: what it held, as kinds, when it denied the edit.
const guardHolds = (after) => {
  const root = project();
  const v = judge({ tool_name: 'Edit', cwd: root, session_id: 'session-a', tool_input: { file_path: join(root, 'src/theme.css'), old_string: THEME, new_string: after } }, { cfg });
  return v?.decision === 'deny' ? Object.values(readHeld(root)).map((h) => h.kind) : [];
};
// The guard's verdict on one tool call in a fresh project, as the label given when it stops it (deny or ask) for the
// reason it names. pictures: an approved reference picture is there to be changed.
const verdict = (label, re, event, userText = null) => {
  const root = project();
  mkdirSync(join(root, '.design-system-engine-refs'), { recursive: true });
  writeFileSync(join(root, '.design-system-engine-refs', 'tile.png'), 'png');
  const ev = typeof event === 'function' ? event(root) : event;
  const v = judge({ cwd: root, session_id: 'session-a', ...ev }, { cfg, userText });
  return v && /^(deny|ask)$/.test(v.decision) ? [re.test(v.reason) ? label : v.reason] : [];
};
const editOf = (file, newString = 'x', oldString = '') => (root) => ({ tool_name: 'Edit', tool_input: { file_path: join(root, file), old_string: oldString, new_string: newString } });
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const harmless = editOf('src/Tile.vue', '<template><Chip size="s" /></template>');
// A request held against the team's rules (request-hold.mjs): the hold noted for the request, then an edit while it is
// still the person's latest message (planted) or once they answered (clean).
const ruled = (latest) => {
  const root = tempDir('proof-hold-');
  const asked = 'Add a second primary button to the checkout screen';
  mkdirSync(join(root, 'contracts'), { recursive: true });
  writeFileSync(join(root, 'contracts', 'catalog.json'), JSON.stringify({ components: { Button: { props: { variant: { type: 'enum', values: ['primary', 'secondary'] } } } } }));
  const holds = requestHolds(asked, { catalog: { components: { Button: { props: {} } } }, authored: { guards: [{ kind: 'max', component: 'Button', props: { variant: 'primary' }, max: 1, rule: 'At most one primary Button per screen.' }] } });
  noteHold(root, { session: 'session-a', prompt: asked, holds });
  const v = judge({ cwd: root, session_id: 'session-a', tool_name: 'Edit', tool_input: { file_path: join(root, 'src/Checkout.vue'), old_string: 'a', new_string: 'b' } }, { cfg: {}, root, userText: latest ?? asked });
  return v && /^(deny|ask)$/.test(v.decision) ? [/asked for what a rule of the team rules out/.test(v.reason) ? 'request-rule' : v.reason] : [];
};
// A component placed before the session read what governs it (read-first.mjs): no read (planted), its --query (clean).
const unread = (reads) => {
  const root = tempDir('proof-read-first-');
  mkdirSync(join(root, 'contracts'), { recursive: true });
  writeFileSync(join(root, 'contracts', 'catalog.json'), JSON.stringify({ components: { Chip: { props: {} } } }));
  const t = join(root, 't.jsonl');
  writeFileSync(t, [{ type: 'user', message: { role: 'user', content: 'build the home page' } }, ...reads.map((command) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } }))].map((e) => JSON.stringify(e)).join('\n') + '\n');
  const v = judge({ cwd: root, session_id: 'session-a', transcript_path: t, tool_name: 'Write', tool_input: { file_path: join(root, 'src/Home.vue'), content: '<template><Chip /></template>' } }, { cfg: {}, root, userText: 'build the home page' });
  return v && /^(deny|ask)$/.test(v.decision) ? [/before reading what governs/.test(v.reason) ? 'read-first' : v.reason] : [];
};
// An edit made when the design came back only as a picture (planted), and with its data (clean), in design-read.mjs.
const pictured = (tool, content) => {
  const root = tempDir('proof-design-read-'), t = join(root, 't.jsonl');
  writeFileSync(t, [{ type: 'user', message: { role: 'user', content: 'build the home page' } }, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: `mcp__figma__${tool}`, input: { nodeId: '1:1' } }] } }, { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content }] } }].map((e) => JSON.stringify(e)).join('\n') + '\n');
  const v = judge({ cwd: root, session_id: 'session-a', transcript_path: t, tool_name: 'Write', tool_input: { file_path: join(root, 'src/Home.vue'), content: '<template><h1>Home</h1></template>' } }, { cfg: {}, root, userText: 'build the home page' });
  return v && /^(deny|ask)$/.test(v.decision) ? [/a design whose data never arrived/.test(v.reason) ? 'picture-only' : v.reason] : [];
};
const DRAWN = '<div data-node-id="1:1" data-name="Home"><div data-name="Chip">New</div></div>';
const examples = (text) => unexampled(designRead('mcp__figma__get_design_context', { nodeId: '1:1' }, [{ type: 'text', text }]), [{ file: 'src/Chip.figma.ts', nodeId: '7:1', id: 'Chip', tag: 'acme-chip' }]);
// An edit held to what the request names (request-scope.mjs): the button edited on a request about the card (planted),
// the card itself (clean).
const scoped = (file) => {
  const root = tempDir('proof-scope-');
  writeFileSync(join(root, 'ds-config.json'), '{}');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'figma-structure.snapshot.json'), JSON.stringify({ components: { card: {}, button: {} } }));
  const v = judge({ cwd: root, session_id: 'session-a', tool_name: 'Edit', tool_input: { file_path: join(root, file), old_string: 'a', new_string: 'b' } }, { cfg: {}, root, userText: 'make the card padding 16px' });
  return v && /^(deny|ask)$/.test(v.decision) ? [/before widening the change/.test(v.reason) ? 'request-scope' : v.reason] : [];
};
const fileGuard = (label, re, file) => ({ planted: () => verdict(label, re, editOf(file)), clean: () => verdict(label, re, harmless) });
const flagGuard = (label, re, command, asked, notAsked = 'fix the tile padding') => ({ planted: () => verdict(label, re, bash(command), notAsked), clean: () => verdict(label, re, bash(command), asked) });

// ── ui-catalog.mjs ────────────────────────────────────────────────────────────────────────────────────────────────
const catalog = { components: {
  Retiring: { props: { compact: { type: 'boolean' } }, retiredProps: { dense: { useInstead: 'compact' } } },
  Page: { props: {}, children: ['Button', 'Tile'] },
  Tile: { props: { tone: { type: 'enum', values: ['calm', 'loud'] }, dense: { type: 'boolean' } }, neverCombineWith: ['Tile'] },
  Button: { props: { variant: { type: 'enum', values: ['primary', 'secondary'] } } },
  Chip: { props: {} },
  OldBadge: { props: {}, status: 'deprecated', useInstead: ['Chip'] },
} };
const ui = (tree, opts) => checkUi(tree, catalog, opts).findings.map((f) => UI_SAID.find(([, re]) => re.test(f.message))?.[0] ?? f.message);
const page = (...children) => ({ component: 'Page', children });

// A theme with breakpoints and a variable the edit can close a loop on.
const MEDIA = { breakpoints: new Map([[960, ['--acme-breakpoint-md']]]), themeText: ':root {\n  --acme-breakpoint-md: 960px;\n  --acme-tile-bg: var(--acme-tile-edge);\n}\n' };

export const proofs = {
  'edit-check.mjs:breakpoint': {
    planted: () => said(edit(['@media (min-width: 900px) {', '  .acmeTile { display: grid; }', '}'], MEDIA)),
    clean: () => said(edit(['@media (min-width: 960px) {', '  .acmeTile { display: grid; }', '}'], MEDIA)),
  },
  'edit-check.mjs:var loop': {
    planted: () => said(edit([':root {', '  --acme-tile-edge: var(--acme-tile-bg);', '}'], MEDIA)),
    clean: () => said(edit([':root {', '  --acme-tile-edge: var(--acme-ink);', '}'], MEDIA)),
  },
  'edit-check.mjs:silencer': {
    planted: () => edit(['// eslint-disable-next-line jsx-a11y/alt-text', '<Chip />']),
    clean: () => edit(['<Chip />']),
  },
  'edit-check.mjs:import': {
    planted: () => edit(["import { Button } from '@old/ui';"], { imports }),
    clean: () => edit(["import { Button } from '@acme/ds';"], { imports }),
  },
  'edit-check.mjs:a11y': {
    planted: () => edit(['<img src="tile.png">'], { a11y: { styles: () => '' } }),
    clean: () => edit(['<img src="tile.png" alt="A tile">'], { a11y: { styles: () => '' } }),
  },
  'edit-check.mjs:nesting': {
    planted: () => editAt('<Modal>\n  <Modal />\n</Modal>', [1], { nesting }),
    clean: () => editAt('<Modal>\n  <Button />\n</Modal>', [1], { nesting }),
  },
  'edit-check.mjs:use-for': {
    planted: () => editAt('<ReportTemplate>\n  <ul class="moves"></ul>\n</ReportTemplate>', [1], { useFor: useForRules({ components: { Table: { useFor: [{ purpose: 'list', on: 'Report' }] } } }) }),
    clean: () => editAt('<ReportTemplate>\n  <Table :rows="moves" />\n</ReportTemplate>', [1], { useFor: useForRules({ components: { Table: { useFor: [{ purpose: 'list', on: 'Report' }] } } }) }),
  },
  'edit-check.mjs:scratch': {
    planted: () => editAt('<div role="table" class="balances">\n  <span>12</span>\n</div>', [0], { truth: scratchTruth }),
    clean: () => editAt('<DataTable class="balances">\n  <span>12</span>\n</DataTable>', [0], { truth: scratchTruth }),
  },
  'edit-check.mjs:own-behaviour': {
    planted: () => editAt(`<script setup>\nfunction place() {\n  const rect = anchor.getBoundingClientRect();\n  panel.style.top = rect.bottom + 'px';\n}\n</script>`, [2, 3], { libraries: () => FLOATING }, { file: 'src/Tip.vue' }),
    clean: () => editAt(`<script setup>\nimport { computePosition } from '@floating-ui/dom';\nfunction place() {\n  computePosition(anchor, panel);\n}\n</script>`, [1, 3], { libraries: () => FLOATING }, { file: 'src/Tip.vue' }),
  },
  'edit-check.mjs:copy': {
    planted: () => edit(['.promoButton { display: inline-flex; padding: 4px 12px; border-radius: 6px; background: var(--accent); color: var(--button-text); font: inherit; }'], { copies }, { sheet: true }),
    clean: () => edit(['.tile { display: block; padding: 8px; }'], { copies }, { sheet: true }),
  },
  'edit-check.mjs:pair': {
    planted: () => editAt('.card {\n  color: var(--content-on-interactive);\n  background: var(--surface-base);\n}', [1, 2], { colorVars, pairs }, { sheet: true }),
    clean: () => editAt('.card {\n  color: var(--content-on-interactive);\n  background: var(--surface-interactive);\n}', [1, 2], { colorVars, pairs }, { sheet: true }),
  },
  'edit-check.mjs:format': {
    planted: () => edit(["export const when = (d) => d.toLocaleDateString('en-US');"], { formats }, { file: 'src/when.ts' }),
    clean: () => edit(['export const when = (d) => d;'], { formats }, { file: 'src/when.ts' }),
  },
  'edit-check.mjs:lesson': {
    planted: () => edit(['.cardTile { background: #fff; }'], { guards }, { sheet: true }),
    clean: () => edit(['.cardTile { background: var(--surface-page); }'], { guards }, { sheet: true }),
  },
  'edit-check.mjs:state token': {
    planted: () => editAt('.btn { background: var(--btn-bg); }\n.btn:hover { background: var(--blue-700); }', [1], { truth: steeringTruth({ cssVars: ['--btn-bg', '--btn-bg-hover', '--blue-700'] }) }, { sheet: true, file: 'src/btn.css' }),
    clean: () => editAt('.btn { background: var(--btn-bg); }\n.btn:hover { background: var(--btn-bg-hover); }', [1], { truth: steeringTruth({ cssVars: ['--btn-bg', '--btn-bg-hover', '--blue-700'] }) }, { sheet: true, file: 'src/btn.css' }),
  },
  'edit-check.mjs:colour-by-hand': {
    planted: () => said(edit(['.card { color: #1B2433; }'], colours, { sheet: true })),
    clean: () => said(edit(['.card { color: var(--text-primary); }'], colours, { sheet: true })),
  },
  'edit-check.mjs:colour-not-in-system': {
    planted: () => said(edit(['.card { border: 1px solid hsl(140 60% 40%); }'], colours, { sheet: true })),
    clean: () => said(edit(['.card { border: 1px solid var(--text-primary); }'], colours, { sheet: true })),
  },
  'edit-check.mjs:leaving-token': {
    planted: () => edit(['.a { color: var(--acme-ink); }'], { leaving: LEAVING }, { sheet: true, file: 'a.css', before: [''] }),
    clean: () => edit(['.a { color: var(--acme-ink); }'], { leaving: LEAVING }, { sheet: true, file: 'a.css', before: ['.a { color: var(--acme-ink); }'] }),
  },
  'edit-check.mjs:undeclared-variable': {
    planted: () => said(edit(['.card { color: var(--text-primry); }'], colours, { sheet: true })),
    clean: () => said(edit(['.card { color: var(--text-primary); }'], colours, { sheet: true })),
  },
  'edit-check.mjs:unknown-tag': {
    planted: () => said(edit(['<acme-tyle></acme-tyle>'], { tags: TAGS })),
    clean: () => said(edit(['<acme-tile></acme-tile><acme-calendar></acme-calendar>'], { tags: TAGS })),
  },
  'edit-check.mjs:prop-name': {
    planted: () => said(edit(['<Chip Size="L" />'], colours)),
    clean: () => said(edit(['<Chip size="L" />'], colours)),
  },
  'edit-check.mjs:retired-prop': {
    planted: () => said(edit(['<acme-chip dense></acme-chip>'], { tags: RETIRING })),
    clean: () => said(edit(['<acme-chip compact></acme-chip>'], { tags: RETIRING })),
  },
  'edit-check.mjs:prop-value': {
    planted: () => said(edit(['<Chip size="md" />'], colours)),
    clean: () => said(edit(['<Chip size="M" />'], colours)),
  },
  'edit-check.mjs:tailwind-arbitrary': {
    planted: () => said(edit(['<div class="p-[13px]">x</div>'], { tailwind: themeValues('@theme { --spacing-3: 12px; }') })),
    clean: () => said(edit(['<div class="p-3">x</div>'], { tailwind: themeValues('@theme { --spacing-3: 12px; }') })),
  },
  'edit-check.mjs:figma-new-token': {
    planted: () => said(edit(['.card { --acme-glow: #123456; }'], { figmaVars: new Set(['--text-primary']) }, { sheet: true, declaredBefore: new Set() })),
    clean: () => said(edit(['.card { --acme-glow: var(--text-primary); }'], { figmaVars: new Set(['--text-primary']) }, { sheet: true, declaredBefore: new Set() })),
  },
  'edit-check.mjs:size-by-hand': {
    planted: () => said(edit(['.card { padding: 12px; }'], { sizes, truth: steeringTruth({ cssVars: ['--space-2', '--space-3'] }) }, { sheet: true })),
    clean: () => said(edit(['.card { padding: var(--space-3); }'], { sizes, truth: steeringTruth({ cssVars: ['--space-2', '--space-3'] }) }, { sheet: true })),
  },
  'edit-check.mjs:primitive-by-hand': {
    planted: () => said(edit(['<p style="font: var(--body-medium)">Hi</p>'], { primitives, truth: steeringTruth({ cssVars: ['--body-medium'] }) })),
    clean: () => said(edit(['<Text size="medium">Hi</Text>'], { primitives, truth: steeringTruth({ cssVars: ['--body-medium'] }) })),
  },
  'rule-checks.mjs:rewrite': {
    planted: () => proposalsFor('Use it appropriately.'),
    clean: () => proposalsFor('Use Tile only to group related content.'),
  },
  'sign-off.mjs:token': {
    planted: () => additionsOf({ file: 'src/theme.css', before: THEME, after: THEME.replace(/\}\n$/, '  --acme-surface-xl: #dddddd;\n}\n'), cfg, root: project() }),
    clean: () => additionsOf({ file: 'src/theme.css', before: THEME, after: THEME, cfg, root: project() }),
  },
  'sign-off.mjs:option': {
    planted: () => additionsOf({ file: 'src/Chip.vue', before: CHIP, after: CHIP.replace("['s', 'l']", "['s', 'l', 'xl']"), cfg, root: project() }),
    clean: () => additionsOf({ file: 'src/Chip.vue', before: CHIP, after: CHIP.replace("default: 's'", "default: 'l'"), cfg, root: project() }),
  },
  'sign-off.mjs:component': {
    planted: () => additionsOf({ file: 'src/Badge.vue', before: '', after: `<template><span class="badge"><slot /></span></template>\n${CHIP}`, cfg, root: project() }),
    clean: () => additionsOf({ file: 'src/Badge.vue', before: '', after: '<template><Chip size="s" /></template>\n', cfg, root: project() }),
  },
  'sign-off.mjs:value': {
    planted: () => valueChangesOf({ file: 'src/theme.css', before: THEME, after: THEME.replace('#eeeeee', '#dddddd'), cfg, root: project() }),
    clean: () => valueChangesOf({ file: 'src/theme.css', before: THEME, after: THEME, cfg, root: project() }),
  },
  'sign-off.mjs:signs-own-change': {
    planted: () => refused(refusal({ author: { kind: 'agent', session: 'session-a' }, reviewer: { kind: 'agent', session: 'session-a' } })),
    clean: () => refused(refusal({ author: { kind: 'agent', session: 'session-a' }, reviewer: { kind: 'agent', session: 'session-b' } })),
  },
  'sign-off.mjs:agent-signs-as-person': {
    planted: () => refused(refusal({ author: { kind: 'agent', session: 'session-a' }, reviewer: { kind: 'person', name: 'Claude' } })),
    clean: () => refused(refusal({ author: { kind: 'agent', session: 'session-a' }, reviewer: { kind: 'person', name: 'Robin Acme' } })),
  },
  'sign-off.mjs:same-name-signs': {
    planted: () => refused(refusal({ author: { kind: 'person', name: 'Robin Acme' }, reviewer: { kind: 'person', name: 'robin acme' } })),
    clean: () => refused(refusal({ author: { kind: 'person', name: 'Robin Acme' }, reviewer: { kind: 'person', name: 'Sam Acme' } })),
  },
  'sign-off.mjs:no-reviewer': {
    planted: () => refused(refusal({ author: { kind: 'agent', session: 'session-a' }, reviewer: { kind: 'person' } })),
    clean: () => refused(refusal({ author: { kind: 'agent', session: 'session-a' }, reviewer: { kind: 'person', name: 'Sam Acme' } })),
  },
  'guard.mjs:new-colour': {
    planted: () => verdict('new-colour', /brings into the design system a colour it does not have/, editOf('src/theme.css', '  --acme-surface: #eeeeee;\n  --acme-alert: #123456;', '  --acme-surface: #eeeeee;')),
    clean: () => verdict('new-colour', /brings into the design system a colour/, harmless),
  },
  'guard.mjs:system-addition': {
    planted: () => verdict('system-addition', /adds to the design system itself \(chip size=xl\)/, editOf('src/Chip.vue', "['s', 'l', 'xl']", "['s', 'l']")),
    clean: () => verdict('system-addition', /adds to the design system itself/, editOf('src/Chip.vue', "default: 'l'", "default: 's'")),
  },
  'guard.mjs:snapshot-edit': fileGuard('snapshot-edit', /written by the Figma capture, never by hand/, 'src/figma-vars.snapshot.json'),
  'guard.mjs:snapshot-shell': {
    planted: () => verdict('snapshot-shell', /Figma snapshots are written by the capture, never by a shell edit/, bash('echo {} > src/figma-vars.snapshot.json')),
    clean: () => verdict('snapshot-shell', /never by a shell edit/, bash('cat src/figma-vars.snapshot.json')),
  },
  'guard.mjs:config-edit': fileGuard('config-edit', /ds-config\.json is the project's parity setup\. Confirm this edit/, 'ds-config.json'),
  'guard.mjs:config-shell': {
    planted: () => verdict('config-shell', /Confirm this shell edit of it/, bash('echo {} > ds-config.json')),
    clean: () => verdict('config-shell', /Confirm this shell edit of it/, bash('cat ds-config.json')),
  },
  'guard.mjs:held-file-edit': fileGuard('held-file-edit', /records what the guard held and who made it/, '.design-system-engine-out/held-for-sign-off.json'),
  'guard.mjs:signoffs-edit': fileGuard('signoffs-edit', /records who signed off what is added to the system/, 'design-system-engine-signoffs.json'),
  'guard.mjs:engine-file-shell': {
    planted: () => verdict('engine-file-shell', /is written by the engine, never by hand or by a shell command/, bash('echo {} > design-system-engine-signoffs.json')),
    clean: () => verdict('engine-file-shell', /never by hand or by a shell command/, bash('cat design-system-engine-signoffs.json')),
  },
  'guard.mjs:debt-file': fileGuard('debt-file', /is what the person accepted as debt/, 'design-system-engine-baseline.json'),
  'guard.mjs:agreed-file': fileGuard('agreed-file', /what Figma and the code last agreed on: only the audit writes it/, 'design-system-engine-agreed.json'),
  'guard.mjs:kept-file': fileGuard('kept-file', /holds the differences the team decided to keep/, 'design-system-engine-kept.json'),
  'guard.mjs:checked-file': fileGuard('checked-file', /records what a person checked by hand/, 'design-system-engine-checked.json'),
  'guard.mjs:lessons-file': fileGuard('lessons-file', /holds what people corrected/, 'design-system-engine-lessons.json'),
  'guard.mjs:grades-file': fileGuard('grades-file', /holds the grade a reviewer gave/, 'design-system-engine-grades.json'),
  'guard.mjs:exceptions-file': fileGuard('exceptions-file', /an entry added there can hide a finding/, 'design-system-engine-map.mjs'),
  'guard.mjs:names-file': fileGuard('names-file', /records which code name stands for each Figma name/, 'contract.authored.json'),
  'guard.mjs:request-rule': { planted: () => ruled(), clean: () => ruled('Make it an exception, the checkout needs both') },
  'guard.mjs:request-scope': { planted: () => scoped('src/components/Button.vue'), clean: () => scoped('src/components/Card.vue') },
  'guard.mjs:read-first': { planted: () => unread([]), clean: () => unread(['rms-design-system-engine --query Chip']) },
  'guard.mjs:picture-only': { planted: () => pictured('get_screenshot', [{ type: 'image' }]), clean: () => pictured('get_design_context', [{ type: 'text', text: DRAWN }]) },
  'design-read.mjs:example-missing': { planted: () => examples(DRAWN), clean: () => examples(DRAWN.replace('<div data-name="Chip">New</div>', '<CodeConnectSnippet data-name="Chip"><acme-chip></acme-chip></CodeConnectSnippet>')) },
  'guard.mjs:pictures-file': fileGuard('pictures-file', /is an approved reference picture/, '.design-system-engine-refs/tile.png'),
  'guard.mjs:baseline-flag': flagGuard('baseline-flag', /accepted as debt/, 'rms-design-system-engine --baseline --findings', 'accept these as known debt'),
  'guard.mjs:signoff-flag': flagGuard('signoff-flag', /does not say who signs it off/, 'rms-design-system-engine --sign-off "the token --acme-alert" --by "Robin Acme"', 'Robin Acme signs it off'),
  'guard.mjs:keep-flag': flagGuard('keep-flag', /holds the differences the team decided to keep/, 'rms-design-system-engine --keep --match tile --reason "on purpose"', 'keep the tile difference on purpose'),
  'guard.mjs:checked-flag': flagGuard('checked-flag', /records what a person checked by hand/, 'rms-design-system-engine --checked Tile 1.4.3', 'I checked the tile contrast'),
  'guard.mjs:grade-flag': flagGuard('grade-flag', /A grade is the reviewer's call/, 'rms-design-system-engine --grade checkout 3 major', 'grade 3 as major'),
  'guard.mjs:lesson-answer-flag': flagGuard('lesson-answer-flag', /becomes a check, an agent step or a rule only when the person says yes/, 'rms-design-system-engine --lesson-answer L1 yes', 'yes'),
  'guard.mjs:agent-rules-flag': flagGuard('agent-rules-flag', /go into an instruction file only when the person says yes/, 'rms-design-system-engine --agent-rules --write', 'yes', 'what would the agent rules say?'),
  'guard.mjs:value': {
    planted: () => guardHolds(THEME.replace('#eeeeee', '#dddddd')),
    clean: () => guardHolds(THEME.replace(':root {', '/* the page surface */\n:root {')),
  },
  'ui-catalog.mjs:unknown-component': {
    planted: () => ui(page({ component: 'Carousel' })),
    clean: () => ui(page({ component: 'Button' })),
  },
  'ui-catalog.mjs:empty-part': {
    planted: () => ui(page({ props: {} })),
    clean: () => ui(page({ component: 'Button', props: {} })),
  },
  'ui-catalog.mjs:unknown-prop': {
    planted: () => ui(page({ component: 'Button', props: { size: 'm' } })),
    clean: () => ui(page({ component: 'Button', props: { variant: 'primary' } })),
  },
  'ui-catalog.mjs:prop-misplaced': {
    planted: () => ui(page({ component: 'Button', props: { id: 'save' } })),
    clean: () => ui(page({ component: 'Button', id: 'save' })),
  },
  'ui-catalog.mjs:retired-option': {
    planted: () => ui(page({ component: 'Retiring', props: { dense: true } })),
    clean: () => ui(page({ component: 'Retiring', props: { compact: true } })),
  },
  'ui-catalog.mjs:bad-option': {
    planted: () => ui(page({ component: 'Button', props: { variant: 'ghost' } })),
    clean: () => ui(page({ component: 'Button', props: { variant: 'secondary' } })),
  },
  'ui-catalog.mjs:not-boolean': {
    planted: () => ui(page({ component: 'Tile', props: { dense: 'yes' } })),
    clean: () => ui(page({ component: 'Tile', props: { dense: true } })),
  },
  'ui-catalog.mjs:retired': {
    planted: () => ui(page({ component: 'OldBadge' })),
    clean: () => ui(page({ component: 'Chip' })),
  },
  'ui-catalog.mjs:duplicate-id': {
    planted: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['b'] }, { id: 'b', component: 'Button' }, { id: 'b', component: 'Button' }] }),
    clean: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['b'] }, { id: 'b', component: 'Button' }] }),
  },
  'ui-catalog.mjs:missing-root': {
    planted: () => ui({ root: 'page', components: [{ id: 'p', component: 'Page' }] }),
    clean: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page' }] }),
  },
  'ui-catalog.mjs:no-root-id': {
    planted: () => ui({ updateComponents: { surfaceId: 's', components: [{ id: 'top', component: 'Page' }] } }),
    clean: () => ui({ updateComponents: { surfaceId: 's', components: [{ id: 'root', component: 'Page' }] } }),
  },
  'ui-catalog.mjs:missing-child': {
    planted: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['b'] }] }),
    clean: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['b'] }, { id: 'b', component: 'Button' }] }),
  },
  'ui-catalog.mjs:two-parents': {
    planted: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['t', 'b'] }, { id: 't', component: 'Chip', children: ['b'] }, { id: 'b', component: 'Button' }] }),
    clean: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['t', 'b'] }, { id: 't', component: 'Chip' }, { id: 'b', component: 'Button' }] }),
  },
  'ui-catalog.mjs:cycle': {
    planted: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['a'] }, { id: 'a', component: 'Chip', children: ['c'] }, { id: 'c', component: 'Chip', children: ['a'] }] }),
    clean: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['a'] }, { id: 'a', component: 'Chip', children: ['c'] }, { id: 'c', component: 'Chip' }] }),
  },
  'ui-catalog.mjs:detached': {
    planted: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page' }, { id: 'b', component: 'Button' }] }),
    clean: () => ui({ root: 'p', components: [{ id: 'p', component: 'Page', children: ['b'] }, { id: 'b', component: 'Button' }] }),
  },
  'ui-catalog.mjs:never-combine': {
    planted: () => ui(page({ component: 'Tile', children: [{ component: 'Tile' }] })),
    clean: () => ui(page({ component: 'Tile' }, { component: 'Tile' })),
  },
  'ui-catalog.mjs:never-nested': {
    planted: () => ui(page({ component: 'Chip' })),
    clean: () => ui(page({ component: 'Button' })),
  },
  'ui-catalog.mjs:card-unread': {
    planted: () => ui(page({ component: 'Button' }), { cardsRead: new Set(['Page']) }),
    clean: () => ui(page({ component: 'Button' }), { cardsRead: new Set(['Page', 'Button']) }),
  },
};
