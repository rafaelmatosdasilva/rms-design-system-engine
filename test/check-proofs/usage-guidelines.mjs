// Maintain usage guidelines: each check proved by a mistake planted on purpose, and the same input with it taken out.
// An invented Acme system (tileOne, listMain, cardTile), every input in memory.
import { factsFrom, checkPage, twins, linkFindings } from '../../lib/intent-truth.mjs';
import { copiedLists } from '../../lib/copied-lists.mjs';
import { contentGuidance, copyFindings } from '../../lib/content-guidance.mjs';
import { destructiveKinds, destructiveFindings } from '../../lib/destructive.mjs';
import { docCoverage } from '../../lib/doc-coverage.mjs';
import { sweepRules } from '../../lib/rules-sweep.mjs';
import { mistakeGaps } from '../../lib/mistakes.mjs';
import { exampleTruthFrom, pageOffSystem } from '../../lib/example-system.mjs';
import { layerClashes } from '../../lib/examples-held.mjs';
import { ruleContext } from '../../lib/rule-checks.mjs';

// intent-truth: the system, and a page of it.
const FACTS = () => factsFrom({
  components: { tileOne: { file: 'src/tiles/TileOne.vue', props: { tone: { type: 'string', options: ['calm', 'loud'], from: 'the code' }, title: { type: 'string' } } } },
  tokens: ['--acme-tile-ink'],
  files: ['src/tiles/TileOne.vue'],
  aliases: { TileOne: 'tileOne' },
});
const page = (name, lines = {}, extra = {}) => ({ kind: 'component', layer: 'components', name, id: `component-${name}`, file: `components/${name}.dsds.json`,
  purpose: [], whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections: [], facts: [], repeated: 0, ...lines, ...extra });
const onTile = (lines, extra, facts = FACTS(), opts = {}) => checkPage(page('tileOne', lines, extra), facts, { component: 'tileOne', ...opts });
const changed = () => { const f = FACTS(); f.changed.tileOne = { at: '2026-03-02T10:00:00Z', added: ['glow'], removed: [], how: 'props' }; return f; };
const twinsOf = (other) => {
  const same = ['Use it to show one subject at a glance.', 'Keep its title to one line.', 'Do not nest it in another tile.'];
  const t = twins([[page('tileOne', { whenToUse: same }), 'tileOne'], [page('tileTwo', { whenToUse: other }), 'tileTwo']]);
  return [...t.values()].flat();
};
const layer = { entities: [{ id: 'card', name: 'Card', addresses: ['variant.flat'] }] };
const linked = (to) => linkFindings({ links: [{ to, where: 'Rules', text: 'a card' }] }, layer);

// example-system: a theme with a spacing token, and a page whose example writes its value by hand, or the token.
const acmeTheme = exampleTruthFrom(':root { --acme-space-m: 12px; }');
const exampleOf = (code) => pageOffSystem(page('tileOne', { sections: [{ title: 'Usage', text: `\`\`\`html\n${code}\n\`\`\`` }] }), acmeTheme);

// examples-held: two pages, a rule on one and an example or another limit on the other.
const clashing = (rule, lines, name = 'Content') => {
  const tile = page('tileOne', lines), other = page(name, { rules: [{ text: rule }] }, name === 'Content' ? { kind: 'foundation', layer: 'foundations' } : {});
  return layerClashes({ entities: [other, tile] }, new Map([['tileOne', tile], ...(name === 'Content' ? [] : [[name, other]])]), ruleContext({ components: { tileOne: { props: { tone: { options: ['calm', 'loud'] } } }, cardTile: { props: {} } } }));
};
const sample = (code) => ({ sections: [{ title: 'Usage', text: `\`\`\`html\n${code}\n\`\`\`` }] });

// copied-lists
const listFacts = { comps: new Map(), components: { tileOne: { props: { size: {}, tone: {}, dense: {}, label: {} } } }, tokens: [] };
const propTable = (rows) => ({ sections: [{ title: 'Props', text: `| Prop | Type |\n|---|---|\n${rows.map((r) => `| \`${r}\` | string |`).join('\n')}` }] });

// content-guidance
const guide = (rule) => contentGuidance({ entities: [{ name: 'Content', kind: 'foundation', layer: 'foundations', rules: [{ text: rule }] }] }).rules;
const copy = (rule, text, role = 'text') => copyFindings([{ text, component: 'Button', role }], guide(rule));

// destructive
const btn = (text, line = 1) => ({ name: 'Button', tag: null, attrs: {}, text, line, children: [] });
const permanent = destructiveKinds([{ name: 'Deleting', rules: ['Deleting a project is permanent.'], sections: [] }]);

// doc-coverage: one component, with or without what its page and comments say.
const il = (more = {}) => ({ purpose: 'A tile for one subject.', whenToUse: [], whenNotToUse: [], mistakes: [], limitations: [], rules: [], examples: ['<cardTile />'], ...more });
const cover = (c, intent = il(), { name = 'cardTile', uses = {} } = {}) => {
  const ctx = intent ? { components: { [name]: { intentLayer: intent } } } : null;
  return Object.values(docCoverage({ components: { [name]: c }, uses }, ctx).components).flatMap((x) => x.missing);
};

// rules-sweep: its findings carry no kind, so each list it gives is named by the check it is.
const swept = (ctx) => { const s = sweepRules({ rules: [], limits: [], inside: [], ...ctx }); return [...(s.contradictions.length ? ['contradiction'] : []), ...(s.twice.length ? ['said-twice'] : []), ...(s.nothing.length ? ['names-nothing'] : [])]; };
const comp = (more = {}) => ({ guidelines: null, mistakes: [], limitations: [], donts: [], notFor: null, never: [], intentLayer: { rules: [], mistakes: [], limitations: [], whenNotToUse: [], whenToUse: [], ...more } });
const btnPage = (rules, mistakes = []) => swept({ components: { button: comp({ rules, mistakes }) } });

// mistakes: a written mistake that leaves out its why or its instead.
const gapsOf = (m) => mistakeGaps([{ layer: 'components', name: 'cardTile', mistakes: [m] }], ['cardTile']).flatMap((g) => (g.partial.length ? ['mistake-partial'] : []));

export const proofs = {
  'rules-sweep.mjs:contradiction': {
    planted: async () => btnPage(['A destructive action always sits behind a primary button.'], ['A destructive action behind a primary button.']),
    clean: async () => btnPage(['A destructive action always sits behind a primary button.']),
  },
  'rules-sweep.mjs:said-twice': {
    planted: async () => swept({ components: { button: { ...comp({ rules: ['Keep the primary button label to two short words at most.'] }), guidelines: 'Keep primary button labels to two short words at most.' } } }),
    clean: async () => swept({ components: { button: comp({ rules: ['Keep the primary button label to two short words at most.'] }) } }),
  },
  'rules-sweep.mjs:names-nothing': {
    planted: async () => swept({ rules: [{ title: 'Tone', text: 'Write in the voice of a helpful colleague, warm but never chatty.' }], components: { button: comp() } }),
    clean: async () => swept({ rules: [{ title: 'Tone', text: 'Write each button label in the voice of a helpful colleague.' }], components: { button: comp() } }),
  },
  'mistakes.mjs:mistake-partial': {
    planted: async () => gapsOf('A card inside a card.'),
    clean: async () => gapsOf('A card inside a card. It draws a box in a box and the hierarchy is lost. Lay its parts out inside one card.'),
  },
  'intent-truth.mjs:name': { planted: async () => onTile({ whenToUse: ['Set `showBadgeCount` to show a count.'] }), clean: async () => onTile({ whenToUse: ['Set `title` to show a heading.'] }) },
  'intent-truth.mjs:claim': { planted: async () => onTile({ whenToUse: ['Use `tone="shouty"` for alerts.'] }), clean: async () => onTile({ whenToUse: ['Use `tone="loud"` for alerts.'] }) },
  'intent-truth.mjs:stale': { planted: async () => onTile({}, { updatedAt: '2026-03-01T10:00:00Z' }, changed()), clean: async () => onTile({}, { updatedAt: '2026-03-03T10:00:00Z' }, changed()) },
  'intent-truth.mjs:twin': {
    planted: async () => twinsOf(['Use it to show one subject at a glance.', 'Keep its title to one line.', 'Do not nest it in another tile.']),
    clean: async () => twinsOf(['Use it to compare two subjects side by side.', 'Give each half a heading of its own.', 'Place it inside a wide column only.']),
  },
  'intent-truth.mjs:link': { planted: async () => linked('card-legacy'), clean: async () => linked('card') },
  'example-system.mjs:offsystem': { planted: async () => exampleOf('<tile-one style="padding: 12px"></tile-one>'), clean: async () => exampleOf('<tile-one tone="calm"></tile-one>') },
  'examples-held.mjs:example-wording': { planted: async () => clashing('Use "sign in", not "log in".', sample('<tile-one title="Log in to Acme"></tile-one>')), clean: async () => clashing('Use "sign in", not "log in".', sample('<tile-one title="Sign in to Acme"></tile-one>')) },
  'examples-held.mjs:example-rule': { planted: async () => clashing('Never put a tileOne inside a cardTile.', sample('<card-tile><tile-one></tile-one></card-tile>'), 'cardTile'), clean: async () => clashing('Never put a tileOne inside a cardTile.', sample('<card-tile></card-tile>\n<tile-one></tile-one>'), 'cardTile') },
  'examples-held.mjs:two-limits': { planted: async () => clashing('Tile one titles have at most 4 words.', { rules: [{ text: 'Keep the title under 9 words.' }] }, 'cardTile'), clean: async () => clashing('Tile one titles have at most 4 words.', { rules: [{ text: 'Keep the title under 5 words.' }] }, 'cardTile') },
  'copied-lists.mjs:copy': { planted: async () => copiedLists(propTable(['size', 'tone', 'dense', 'label']), listFacts, { component: 'tileOne' }), clean: async () => copiedLists({ sections: [{ title: 'Props', text: 'See its contract for the props.' }] }, listFacts, { component: 'tileOne' }) },
  'content-guidance.mjs:term': { planted: async () => copy('Use "sign in", not "log in".', 'Log in to Acme'), clean: async () => copy('Use "sign in", not "log in".', 'Sign in to Acme') },
  'content-guidance.mjs:mark': { planted: async () => copy('No exclamation marks.', 'Saved!'), clean: async () => copy('No exclamation marks.', 'Saved') },
  'content-guidance.mjs:verb': { planted: async () => copy('Buttons start with a verb.', 'Your account', 'button'), clean: async () => copy('Buttons start with a verb.', 'Open account', 'button') },
  'content-guidance.mjs:blame': { planted: async () => copy('Errors never blame the person.', 'You entered an invalid email', 'error'), clean: async () => copy('Errors never blame the person.', 'This email has no @ in it', 'error') },
  'content-guidance.mjs:case': { planted: async () => copy('Write in sentence case.', 'Recent Orders Overview'), clean: async () => copy('Write in sentence case.', 'Recent orders overview') },
  'destructive.mjs:destructive-kind': {
    planted: async () => destructiveFindings({ children: [btn('Delete project')] }, permanent),
    clean: async () => destructiveFindings({ children: [{ name: 'ConfirmDialog', attrs: {}, children: [btn('Delete project')] }] }, permanent),
  },
  'doc-coverage.mjs:page': { planted: async () => cover({}, null), clean: async () => cover({}) },
  'doc-coverage.mjs:purpose': { planted: async () => cover({}, il({ purpose: '' })), clean: async () => cover({}) },
  'doc-coverage.mjs:example': { planted: async () => cover({}, il({ examples: [] })), clean: async () => cover({}) },
  'doc-coverage.mjs:prop': { planted: async () => cover({ props: { size: {} } }), clean: async () => cover({ props: { size: { description: 'How big it is drawn.' } } }) },
  'doc-coverage.mjs:fields': {
    planted: async () => cover({ props: { tags: { type: 'array', description: 'Its tags.' } } }),
    clean: async () => cover({ props: { tags: { type: 'array', description: 'Its tags.' } }, fields: { tags: { label: {} } } }),
  },
  'doc-coverage.mjs:field': {
    planted: async () => cover({ props: { tags: { type: 'array', description: 'Its tags.' } }, fields: { tags: { label: {} } } }, il(), { uses: { 'cardTile\u0000tags': { values: [[{ label: 'New', href: '/new' }]] } } }),
    clean: async () => cover({ props: { tags: { type: 'array', description: 'Its tags.' } }, fields: { tags: { label: {} } } }, il(), { uses: { 'cardTile\u0000tags': { values: [[{ label: 'New' }]] } } }),
  },
  'doc-coverage.mjs:values': {
    planted: async () => cover({ props: { size: { description: 'How big.', options: ['s', 'm'] } } }),
    clean: async () => cover({ props: { size: { description: 'How big.', options: ['s', 'm'] } } }, il({ rules: ['Use s inside a toolbar and m everywhere else.'] })),
  },
  'doc-coverage.mjs:keyboard': { planted: async () => cover({}, il(), { name: 'menuList' }), clean: async () => cover({}, il({ rules: ['Tab moves to it and Enter opens it.'] }), { name: 'menuList' }) },
  'doc-coverage.mjs:overflow': {
    planted: async () => cover({ slots: { default: true } }),
    clean: async () => cover({ slots: { default: true } }, il({ rules: ['Long text wraps to a second line.'] })),
  },
  'doc-coverage.mjs:oneAction': {
    planted: async () => cover({ props: { primaryAction: { description: 'Its main action.' }, secondaryAction: { description: 'Its other action.' } } }),
    clean: async () => cover({ props: { primaryAction: { description: 'Its main action.' }, secondaryAction: { description: 'Its other action.' } } }, il({ rules: ['With one action only, the primary button stays on the right.'] })),
  },
  'doc-coverage.mjs:event': { planted: async () => cover({ events: ['picked'] }), clean: async () => cover({ events: ['picked'], commentWords: ['picked'] }) },
  'doc-coverage.mjs:slot': { planted: async () => cover({ slots: { named: ['start'] } }), clean: async () => cover({ slots: { named: ['start'] }, commentWords: ['start'] }) },
  'doc-coverage.mjs:apart': {
    planted: async () => docCoverage({ components: { card: {}, cards: {} } }, { components: { card: { intentLayer: il({ purpose: 'a box' }) }, cards: { intentLayer: il({ purpose: 'a box' }) } } }).components.card.missing,
    clean: async () => docCoverage({ components: { card: {}, cards: {} } }, { components: { card: { intentLayer: il({ purpose: 'a box that holds one thing' }) }, cards: { intentLayer: il({ purpose: 'a grid of several boxes' }) } } }).components.card.missing,
  },
};
