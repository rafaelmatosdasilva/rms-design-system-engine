// fjord.mjs - an invented design system's control center data, for test/ask.test.mjs.
//
// Ask answers from the data a control center is built with (window.CC_DATA). The harbor-ds fixture builds a real one,
// but with three components it has nothing to choose between, no products, no decisions and no history. This is a
// larger system written by hand in the same shape, every name in it made up: fifteen components with what each is for,
// tokens with a light and a dark value, two products, two brands, its decisions, its construction rules and the
// counts of the checks that fired. The questions the test asks of it are its own (fjord-questions.mjs), and every
// number they expect is worked out from this object, never from Ask.

const AT = '2026-12-01T09:00:00.000Z';
const FIGMA = 'https://www.figma.com/design/fjordFileKey?node-id=';
const CODE = 'https://git.example.com/fjord/ui/-/blob/main/src/components/';

// One component: its name, what it is for, its props ([name, type, values?, default?]), and what else it has.
function comp(name, file, description, props, more = {}) {
  const api = {
    file: `src/components/${file}`, tag: file.replace(/^.*\//, '').replace(/\.vue$/, ''), syntax: 'vue',
    props: props.map(([n, type, values, def, required]) => ({ name: n, type, ...(values ? { values } : {}), ...(def !== undefined ? { default: def } : {}), required: !!required })),
    events: more.events ?? [], slots: more.slots ?? [],
  };
  const controls = props.filter(([, , values]) => values).map(([n, , values, def], at) => ({ label: n, prop: n, type: 'VARIANT', default: def, options: values.map((v) => ({ label: v })), at }));
  const node = 1000 + name.length * 7;
  return {
    name, cls: `fj-${name.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase())}`, role: null, description, note: '',
    usage: more.usage ?? [], tokens: more.tokens ?? [], controls, api,
    import: { line: `import ${api.tag} from '@/components/${file}';`, from: `@/components/${file}` },
    intentLayer: { source: 'the intent layer', purpose: description, status: more.status ?? 'stable', whenToUse: more.when ?? [], whenNotToUse: more.whenNot ?? [], mistakes: more.mistakes ?? [], limitations: [], rules: [] },
    a11y: { role: more.role ?? null, expects: [], excused: [], checked: { at: AT, issues: more.a11yIssues ?? [] }, behaviours: [], notes: [], static: [], sources: [] },
    a11yFindings: more.a11yFindings ?? [],
    differences: more.differences ?? [],
    parity: { agreed: more.agreed ?? [{ what: 'gap', value: '8px', since: AT, commit: 'a1b2c3d' }], props: [], tokens: [], differ: more.differences ?? [], notBuilt: [],
      counts: { agree: (more.agreed ?? [1]).length, differ: (more.differences ?? []).length, notBuilt: 0, notCompared: 0 } },
    links: [{ label: 'Figma', url: FIGMA + node }, { label: 'Code', url: CODE + file }],
    changelog: more.changelog ?? [],
    uses: more.uses ?? [],
    updated: { figmaRead: AT },
  };
}

const PRODUCTS = [
  { key: 'atlas-portal', name: 'Atlas Portal', href: 'https://atlas.example.com/' },
  { key: 'tern-mobile', name: 'Tern Mobile', href: 'https://tern.example.com/' },
];
const usedBy = (...keys) => PRODUCTS.filter((p) => keys.includes(p.key)).map((p) => ({ key: p.key, name: p.name, href: p.href, copied: true }));
const change = (date, subject, by) => ({ sha: 'f00d' + date.replace(/\D/g, '').slice(0, 8), short: 'f00d' + date.slice(5, 7), date, subject, by, url: 'https://git.example.com/fjord/ui/-/commit/f00d', says: subject });
const focusFinding = (name) => ({ check: 'Accessibility in the Figma file', what: `${name} has no focus state in Figma`, plain: `${name} has no focus state in Figma, so the code invents its focus ring.`, who: 'figma', todo: 'In Figma, add a focus state.', wcag: 'WCAG 2.4.7 Focus Visible (AA)', from: 'Read from the Figma file' });
const SIZES = ['s', 'm', 'l'];

const components = [
  comp('dataGrid', 'data/DataGrid.vue', 'Shows records in rows and columns, to compare and sort them.',
    [['columns', 'array', null, undefined, true], ['rows', 'array', null, undefined, true], ['sortable', 'boolean'], ['dense', 'boolean']],
    { events: ['rowClicked', 'sortChanged'], uses: ['searchField', 'actionButton', 'spinner'], usage: usedBy('atlas-portal', 'tern-mobile'), when: ['Use it to show a list of records with the same fields, so people can compare them.'], whenNot: ['Do not use it for page layout.'], role: 'table', changelog: [change('2026-11-20T10:00:00.000Z', 'Sticky header on scroll', 'mira.holt')] }),
  comp('actionButton', 'buttons/ActionButton.vue', 'The main call to action of a screen.',
    [['size', 'string', SIZES, 'm'], ['disabled', 'boolean'], ['fullWidth', 'boolean'], ['icon', 'string'], ['label', 'string']],
    { events: ['click'], usage: usedBy('atlas-portal', 'tern-mobile'), when: ['Use it for the one main action on a screen.'], mistakes: ['Putting two action buttons side by side, so neither reads as the main action.'], role: 'button', a11yFindings: [focusFinding('actionButton')],
      tokens: [{ prop: 'border-radius', var: '--fj-radius-button', selector: '.fj-action-button' }, { prop: 'background', var: '--fj-primary', selector: '.fj-action-button' }],
      changelog: [change('2026-11-28T15:30:00.000Z', 'Icon sits before the label', 'developer.two'), change('2026-10-02T09:00:00.000Z', 'Full width option', 'mira.holt')] }),
  comp('dangerButton', 'buttons/DangerButton.vue', 'A button for an action that destroys data, such as deleting.',
    [['size', 'string', SIZES, 'm'], ['disabled', 'boolean'], ['label', 'string']],
    { usage: usedBy('atlas-portal'), when: ['Use it to confirm before deleting something.'], role: 'button' }),
  comp('toggleSwitch', 'forms/ToggleSwitch.vue', 'Turns a setting on or off at once, a yes or no choice.',
    [['checked', 'boolean'], ['disabled', 'boolean'], ['label', 'string']],
    { events: ['change'], usage: usedBy('tern-mobile'), when: ['Use it for a yes or no setting that applies straight away.'], role: 'switch', changelog: [change('2026-11-30T08:00:00.000Z', 'Larger touch target', 'developer.two')] }),
  comp('spinner', 'feedback/Spinner.vue', 'Shows that something is loading.',
    [['size', 'string', SIZES, 'm']], { when: ['Use it while content is loading.'], usage: usedBy('atlas-portal') }),
  comp('snackbar', 'feedback/Snackbar.vue', 'A short message after an action, that goes away by itself.',
    [['message', 'string'], ['tone', 'string', ['info', 'success', 'error'], 'info']],
    { when: ['Use it to confirm an action just taken.'], usage: usedBy('atlas-portal', 'tern-mobile') }),
  comp('dateField', 'forms/DateField.vue', 'A field to pick a date from a calendar.',
    [['value', 'string'], ['min', 'string'], ['max', 'string'], ['disabled', 'boolean']], { when: ['Use it to pick a date.'] }),
  comp('secretField', 'forms/SecretField.vue', 'A password field that hides what is typed.',
    [['value', 'string'], ['reveal', 'boolean']], { when: ['Use it for a password.'], whenNot: ['Do not use it for a one-time code.'] }),
  comp('searchField', 'forms/SearchField.vue', 'A field to search with, with a clear button.',
    [['value', 'string'], ['placeholder', 'string']], { events: ['search'], when: ['Use it for a search field.'], usage: usedBy('atlas-portal') }),
  comp('noResults', 'feedback/NoResults.vue', 'What to show when a search or a list has no results.',
    [['title', 'string']], { when: ['Use it when there are no results to show.'] }),
  comp('dialogBox', 'overlays/DialogBox.vue', 'A dialog over the page that asks for a decision.',
    [['open', 'boolean'], ['title', 'string']], { events: ['close'], slots: ['default', 'footer'], uses: ['actionButton', 'dangerButton'], when: ['Use it for a dialog that needs an answer before going on.'], usage: usedBy('atlas-portal'), role: 'dialog', a11yFindings: [focusFinding('dialogBox')] }),
  comp('tabStrip', 'navigation/TabStrip.vue', 'Tabs that switch between views of the same content.',
    [['tabs', 'array', null, undefined, true], ['active', 'number']], { events: ['change'], when: ['Use it for tabs between related views.'] }),
  comp('tooltip', 'overlays/Tooltip.vue', 'A hint shown on hover or focus.',
    [['text', 'string']], { when: ['Use it to show a hint on hover.'] }),
  comp('summaryCard', 'cards/SummaryCard.vue', 'A card that sums up one record in a few lines.',
    [['title', 'string'], ['amount', 'string']],
    { uses: ['actionButton'], when: ['Use it to sum up one record.'], mistakes: ['Filling it with a whole form.', 'Using it as a button.'], usage: usedBy('tern-mobile'),
      differences: [{ check: 'Token values', what: 'padding', plain: 'Figma pads summaryCard by 16px, the code by 12px.', who: 'both', todo: 'Decide which is right.' }] }),
  comp('fileDrop', 'forms/FileDrop.vue', 'A place to drop a file to upload it.',
    [['accept', 'string'], ['multiple', 'boolean']], { when: ['Use it to upload a file.'] }),
];

// Tokens: a light and a dark value each, in three collections.
const v = (figma, cssVar, type, collection, values, description = '') => ({ figma, var: cssVar, type, collection, modes: values.length > 1 ? ['Light', 'Dark'] : ['Value'], values, ...(description ? { description } : {}) });
const allVars = [
  v('primitives/blue', '--fj-blue', 'colour', 'Primitives', ['#1f5fbf']),
  v('primitives/red', '--fj-red', 'colour', 'Primitives', ['#c2261d']),
  v('primitives/green', '--fj-green', 'colour', 'Primitives', ['#1e7d32']),
  v('primitives/amber', '--fj-amber', 'colour', 'Primitives', ['#b86e00']),
  v('base/primary/color', '--fj-primary', 'colour', 'Theme', ['#1f5fbf', '#7aa7ec'], 'The brand colour, for the main actions.'),
  v('semantic/negative/color', '--fj-negative', 'colour', 'Theme', ['#c2261d', '#ef8a84'], 'Errors: error text and borders.'),
  v('semantic/positive/color', '--fj-positive', 'colour', 'Theme', ['#1e7d32', '#7cc488'], 'Success.'),
  v('semantic/warning/color', '--fj-warning', 'colour', 'Theme', ['#b86e00', '#f0b45a'], 'Warnings.'),
  v('semantic/info/color', '--fj-info', 'colour', 'Theme', ['#1f5fbf', '#7aa7ec'], 'Information.'),
  v('spacing/gap/xs', '--fj-gap-xs', 'spacing', 'Spacing', ['4px']),
  v('spacing/gap/s', '--fj-gap-s', 'spacing', 'Spacing', ['8px']),
  v('spacing/gap/m', '--fj-gap-m', 'spacing', 'Spacing', ['16px']),
  v('spacing/gap/l', '--fj-gap-l', 'spacing', 'Spacing', ['24px']),
  v('radius/button', '--fj-radius-button', 'radius', 'Spacing', ['6px']),
  v('radius/card', '--fj-radius-card', 'radius', 'Spacing', ['12px']),
  v('base/typography/fontFamily', '--fj-font', 'typography', 'Theme', ['Atkinson Hyperlegible']),
];
const usedTokens = ['base/primary/color', 'semantic/negative/color', 'spacing/gap/s', 'spacing/gap/m', 'radius/button'];

export const FJORD = {
  title: 'Fjord',
  components,
  tokens: {
    colors: [{ group: 'semantic', items: allVars.filter((x) => x.collection === 'Theme').map((x) => ({ figma: x.figma, var: x.var, values: { light: x.values[0], dark: x.values[1] } })) }],
    spacing: allVars.filter((x) => x.type === 'spacing').map((x) => ({ figma: x.figma, var: x.var, value: x.values[0] })),
    radii: allVars.filter((x) => x.type === 'radius').map((x) => ({ figma: x.figma, var: x.var, value: x.values[0] })),
    sizing: [],
    typeFamily: { figma: 'base/typography/fontFamily', var: '--fj-font', value: 'Atkinson Hyperlegible', styles: ['l/regular', 'l/strong', 'm/regular', 'm/strong', 's/regular'] },
    typography: ['l/regular', 'l/strong', 'm/regular', 'm/strong', 's/regular'].map((scale) => ({ scale, size: { var: `--fj-${scale.split('/')[0]}-size`, value: '16px', figma: `typography/${scale.split('/')[0]}/fontSize` }, weight: { var: '--fj-weight', value: /strong/.test(scale) ? '700' : '400', figma: 'base/typography/weight' }, family: { figma: 'base/typography/fontFamily', value: 'Atkinson Hyperlegible' } })),
  },
  icons: ['arrow-left', 'arrow-right', 'check', 'close', 'download', 'edit', 'eye', 'filter', 'info', 'search', 'trash', 'upload'],
  notAgreed: { differences: 1, unrealized: 0, waiting: ['orbitDial (not built yet)', 'pebbleChart (not built yet)'] },
  codeOnly: 0,
  figmaComponents: true,
  modes: [
    { label: 'Theme', colour: true, values: [{ label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }], attr: 'data-theme', scoped: true },
    { label: 'Breakpoint', attr: 'data-size', scoped: true, values: [{ label: 'Desktop', value: '' }, { label: 'Tablet', value: 'tablet' }, { label: 'Phone', value: 'phone' }] },
  ],
  differences: { total: 1, kept: 0, at: AT, file: '.design-system-engine-out/differences.md' },
  decisions: [
    { what: 'Snackbars never hold a button', ruledOut: ['an undo button in the snackbar'], why: 'A message that goes away by itself cannot hold an action people must reach.', by: 'mira.holt', at: '2026-11-10T10:00:00.000Z', kind: 'decision', component: 'snackbar', status: 'holds', title: 'Snackbars never hold a button', from: 'the decision records' },
    { what: 'One main action per screen', ruledOut: [], why: null, by: 'developer.two', at: '2026-11-12T10:00:00.000Z', kind: 'decision', component: 'actionButton', status: 'holds', title: 'One main action per screen', from: 'the decision records' },
  ],
  allVars,
  usedTokens,
  notUsedYet: allVars.map((x) => x.figma).filter((f) => !usedTokens.includes(f) && !f.startsWith('primitives/')),
  tokenUsesFigma: { 'spacing/gap/s': ['actionButton', 'dataGrid', 'summaryCard'], 'base/primary/color': ['actionButton'], 'radius/button': ['actionButton', 'dangerButton'] },
  brands: { list: [{ key: 'fjord', name: 'Fjord', parent: null, own: 15, overrides: 0, fonts: ['Atkinson Hyperlegible'] }, { key: 'night', name: 'Night', parent: 'fjord', own: 4, overrides: 4, fonts: [] }] },
  productList: PRODUCTS.map((p) => ({ ...p, folder: p.key, uses: '3.2.0', latest: '3.2.0', behind: false, components: components.filter((c) => c.usage.some((u) => u.key === p.key)).map((c) => ({ name: c.name, copied: true })), findings: 0, updated: AT })),
  construction: {
    rules: [
      { id: 'auto-layout', area: 'architecture', says: 'A component is laid out with auto layout', follows: 14, of: 15, share: 14 / 15, toFix: [], status: 'mined', side: 'figma' },
      { id: 'named-layers', area: 'naming', says: 'Every layer has a name of its own', follows: 12, of: 15, share: 0.8, toFix: [], status: 'mined', side: 'figma' },
    ],
    components: 15, families: [], listed: true, figmaUrls: {},
    score: { score: 87, areas: [{ area: 'Architecture', score: 93, rules: 1 }, { area: 'Naming', score: 80, rules: 1 }] },
  },
  // How often each check fired on the latest run, per feature by its anchor on the features page (view.checkFires).
  checkFires: [
    { feature: 'measure-figma-code-parity', id: 'token-values', says: 'Token values', n: 9, at: AT },
    { feature: 'measure-figma-code-parity', id: 'sizes', says: 'Sizes', n: 3, at: AT },
    { feature: 'test-accessibility', id: 'focus-visible', says: 'Focus visible', n: 2, at: AT },
    { feature: 'lint-your-codebase-rules', id: 'hard-coded-colour', says: 'Hard-coded colour', n: 5, at: AT },
  ],
  // The guidance of no one component (lib/ask-pages.mjs).
  askPages: [{ name: 'Writing', layer: 'patterns', url: 'https://git.example.com/fjord/guidance/writing.md', lines: [
    ['about', '', 'How the products speak: short, calm and exact.'],
    ['part', 'Numbers', 'Separate the parts of an invoice number with a thin space in tables.'],
    ['not', '', 'Do not shorten month names in a sentence.'],
  ] }],
  // The team's words, from the lists in its writing guide (lib/words-page.mjs).
  words: {
    rows: [
      { words: ['log in'], stance: 'avoid', use: 'sign in', note: null, check: 'held', page: 'Writing', url: 'https://git.example.com/fjord/guidance/writing.md', section: 'Words' },
      { words: ['setup'], stance: 'avoid', use: 'set up', note: 'As a verb', check: 'where', page: 'Writing', url: null, section: 'Words' },
      { words: ['whitelist'], stance: 'avoid', use: 'allowlist', note: 'When talking to partners', check: 'note', page: 'Writing', url: null, section: 'Words' },
      { words: ['simply'], stance: 'care', use: null, note: 'It can sound dismissive', check: 'note', page: 'Writing', url: null, section: 'Words' },
      { words: ['berth'], stance: 'prefer', use: null, note: null, meaning: 'The place a boat is kept', check: null, page: 'Writing', url: null, section: 'Words' },
    ],
    offers: [{ ways: [{ text: 'email', n: 5, products: ['Harbour desk'], example: 'Work email' }, { text: 'e-mail', n: 2, products: ['Quay app'], example: 'Your e-mail' }], page: 'Writing', url: null, columns: ['Word', 'Use'], cells: ['e-mail', 'Avoid'], row: '| e-mail | Avoid |' }],
  },
  builtAt: AT,
  built: { at: AT },
  releaseLog: [{ tag: 'v3.2.0', at: '2026-11-25T10:00:00.000Z' }],
  links: [{ label: 'Figma file', url: FIGMA.split('?')[0] }, { label: 'Code repository', url: CODE.split('/-/')[0] }],
};
