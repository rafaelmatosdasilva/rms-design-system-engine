// construction-page.mjs - the Rules page's two sides: how the system is built in Figma and in the code, and
// every place that breaks it, each with who fixes it.
//
// The rules the system builds a component by in Figma are mined by construction-grammar.mjs. Beside them, as rules of
// the same shape (id, area, says, follows, of, toFix, status), this adds what is already found elsewhere and was read
// nowhere together:
//   • in Figma, the file's own hygiene (figma-hygiene.mjs): values with no variable or style, instances detached from
//     their component, an instance's layer named unlike its component, a property bound outside its variable's scope,
//     variables left on all scopes. Auto layout and descriptions are the grammar's own rules already, so not twice;
//   • in the code, what the code linting finds: values written by hand (raw-census.mjs), the Status page's code rows
//     (an alias to a token declared nowhere, a font family written by hand), the gates of the comparison that lint the
//     code (their records in findings.json) and a product's near copy of a component.
// Every one is a rule of the system, never a question: none of these is a choice a team makes the other way. Each says
// who fixes it (side and who, as the Status page's To do says it: figma, code, both). The engine changes no code
// people wrote: the code's fix is a patch handed back, as everywhere else.
// Pure: the caller reads the files.
import { hygieneFindings, scopesUsed } from './figma-hygiene.mjs';
import { familiesOf, familyFindings } from './family-consistency.mjs';
import { namedByLook, tokenNames, optionsNamedByLook, offGrid, modeSpellings, statusFamilies } from './system-advice.mjs';
import { layerPlacement } from './layer-placement.mjs';
import { brandLayering } from './brand-layers.mjs';
import { rampsOf, stepContrast, stepSwaps, stepContrastLines, stepSwapLines } from './colour-steps.mjs';
import { slashed } from './shown-path.mjs';
import { notRunRows } from './capture-waits.mjs';
import { JOB } from './token-layers.mjs';

// One rule from the components (or places) read and the ones that break it: to fix while any does, a rule otherwise.
// of: how many were read, or null when only the breaks are known (the code's places), and then no share is said.
function rule(id, area, says, toFix, { of = null, broken = null, side, who, todo }) {
  broken = broken ?? new Set(toFix.map((t) => t.component ?? t.where)).size;
  return { id, area, says, side, who, todo, kind: 'break', status: toFix.length ? 'fix' : 'rule', toFix,
    ...(of != null ? { of, follows: Math.max(0, of - broken) } : {}) };
}

// The rules asked here and not by a grammar, each with what it says: the page asks for a yes or a no, and --construction
// keeps the answer beside the grammar's own (the authored contract's construction). A yes makes it a rule to fix, a no
// takes it off the page (constructionView's answers).
export const CHOICES = {
  'family-has': 'A component has what most of its family has',
  'tokens-step-contrast': 'Each step has the same contrast in every colour',
  'tokens-step-swap': 'A colour stays readable when swapped at the same step',
  'tokens-one-primitive': 'A raw value lives in one primitive the others point to',
  'tokens-first-layer': 'A token that\'s the same in every mode lives in a layer without modes',
  'brands-inherit': 'A brand sets only what it changes from the brand it extends',
  'tokens-one-job': 'A border token does one job: a control\'s edge, or decoration',
  'tokens-variation-list': 'Each mode and brand changes only the tokens it is for',
  'code-variation-list': 'Each theme, mode and density changes only the tokens it is for',
  'code-near-copies': 'A product uses the system\'s component, never a near copy of it',
};

// What each variation may change (variation-lists.mjs variationsOf), one rule a side, each finding a question: never
// said where no variation has a list, since nothing was held to one.
export function variationRules(read = null, askOf = () => '') {
  const out = [];
  for (const [side, id] of [['figma', 'tokens-variation-list'], ['code', 'code-variation-list']]) {
    const mine = (read?.findings ?? []).filter((f) => f.side === side);
    if (!(read?.lists ?? []).some((l) => l.may && l.sides?.includes(side))) continue;
    const r = rule(id, side === 'figma' ? 'tokens' : 'variables', CHOICES[id], mine.map((f) => ({ component: null, where: f.token, value: `In ${f.variation}, it ${f.says}${f.file ? `, at ${f.file}:${f.line}` : ''}. ${askOf(f)}.` })), { side, who: side, todo: 'Settle each one: change it, or write it in that variation\'s list.' });
    out.push(mine.length ? { ...r, who: 'both', status: 'decide', keep: mine.map((f) => ({ component: null, match: f.token })) } : r);
  }
  return out;
}

// In Figma: the hygiene findings as rules, over the components whose record the sweep wrote.
// values: component-values.snapshot.json; scopes: the vars snapshot's variableScopes.
export function figmaRules(values = {}, scopes = null) {
  // Each component read, and each building block withBlocks added: whatever carries a file check (the snapshot's own
  // fields, _updated and _source, carry none).
  const read = Object.entries(values ?? {}).filter(([, v]) => v && typeof v === 'object' && v.hygiene).length;
  if (!read) return [];
  const found = hygieneFindings(values, { scopes });
  const of = (kind) => found.filter((f) => f.kind === kind && f.component).map((f) => ({ component: f.component, value: f.text, ...(f.say ? { fix: { what: null, say: f.say } } : {}) }));
  const side = 'figma', who = 'figma';
  const out = [
    rule('figma-values-bound', 'variables', 'Every value in Figma is bound to a variable or style', of('raw'), { of: read, side, who, todo: 'Bind each value to the variable or style the system has for it, in Figma.' }),
    rule('figma-not-detached', 'nesting', 'An instance stays attached to its component', of('detached'), { of: read, side, who, todo: 'Swap each detached frame back for an instance of its component, in Figma.' }),
    rule('figma-no-empty', 'layout', 'No empty frames inside a component', of('empty'), { of: read, side, who, todo: 'Delete each empty frame, in Figma. Where it only made space, set the auto layout\'s gap or padding instead.' }),
    rule('figma-instance-named', 'naming', 'An instance\'s layer is named as its component, or after its role', of('renamed'), { of: read, side, who, todo: 'Name each layer as its component, or after its role, in Figma.' }),
  ];
  if (scopes) out.push(rule('figma-variable-scope', 'variables', 'A property is bound to a variable scoped for it', of('scope'), { of: read, side, who, todo: 'Bind a variable scoped to that property, or add the scope to the variable, in Figma.' }));
  if (scopes) {
    const vars = Object.values(scopes).filter((v) => v && Array.isArray(v.scopes));
    // What to do with each, said as a task (the owner's, 16 November 2026): the scopes it is bound with, else, bound
    // nowhere, none if it is a primitive and the properties it is for if not.
    const usedBy = scopesUsed(values), join = (w) => (w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : w[0]);
    const all = Object.entries(scopes).filter(([, v]) => v && Array.isArray(v.scopes) && v.scopes.includes('ALL_SCOPES')).map(([id, v]) => {
      const u = usedBy(id);
      return { component: null, where: v.name, value: u ? `Scope it to ${slashed(join(u))}, what it is bound to` : 'Bound nowhere: scope it to nothing if it is a primitive, else to the properties it is for' };
    });
    if (vars.length) out.push(rule('figma-scoped-variables', 'variables', 'Each variable is scoped to what it\'s for', all, { of: vars.length, side, who, todo: 'Scope each variable to the properties it is for, and each primitive to none, in Figma.' }));
  }
  return out;
}

// In Figma, the components of one type compared with each other (family-consistency.mjs): a state set one way on most
// and another on a few, one thing called two names, a property most of them have and one lacks (to check: a component
// may leave it out on purpose, so that one is to decide). props: the props snapshot.
export function familyRules(props = {}) {
  const fams = familiesOf(props);
  if (!fams.length) return [];
  const of = fams.reduce((n, f) => n + f.list.length, 0);
  const found = familyFindings(props);
  const items = (kind) => found.filter((f) => f.kind === kind).map((f) => ({ component: f.component, value: `${f.name}: ${f.why}; ${f.want}` }));
  const side = 'figma';
  const has = rule('family-has', 'architecture', CHOICES['family-has'], items('missing'), { of, side, who: 'both', todo: 'Check each: add what the family has, or keep it out on purpose.' });
  return [
    rule('family-states', 'architecture', 'A family handles its states the same way', items('shape'), { of, side, who: 'figma', todo: 'Set each state as most of the family does, in Figma.' }),
    rule('family-names', 'naming', 'One thing has one name across a family', items('name'), { of, side, who: 'figma', todo: 'Rename each property to the name most of the family uses, in Figma.' }),
    has.toFix.length ? { ...has, status: 'decide' } : has,
  ];
}
// A variant option named by its look, where a role belongs (Color=Blue, where Tone=Primary says what it is for): every
// component's, families or not.
export function optionsRule(props = {}) {
  const of = Object.keys(props ?? {}).filter((n) => !n.startsWith('_')).length;
  return rule('options-named-by-role', 'naming', 'A variant option is named for its role, never its look (Primary, not Blue)', optionsNamedByLook(props).map((x) => ({ component: x.component, value: `${x.prop}=${x.option}` })), { of, side: 'figma', who: 'figma', todo: 'Rename each option for the role it plays (Primary, Danger), in Figma and in the code\'s prop.' });
}

// The tokens: how they are named, layered and used, as the system-health advice and the token checks already read
// them. vars: the vars snapshot; todos: the Status page's system rows; brands: the brands snapshot or null; jobs: the
// last audit's token-jobs.json; primitivePrefix.
export function tokenRules({ vars = null, todos = [], brands = null, jobs = null, primitivePrefix = 'primitives/' } = {}) {
  const out = [], side = 'figma';
  const names = vars ? tokenNames(vars) : [];
  const said = (kind, who) => todos.filter((t) => t.kind === kind && (!who || t.who === who)).map((t) => ({ component: null, where: 'The tokens', value: t.say }));
  const fromTodo = (kind, id, area, says, who, { decide = false, onlyWho = null } = {}) => {
    const it = said(kind, onlyWho);
    if (!it.length && !names.length) return;
    // What the check read and how many broke it, when it says so: the rule then reads 207 of 207 (100%) rather than
    // a phrase standing in for a number it never had.
    const t = todos.find((x) => x.kind === kind && (!onlyWho || x.who === onlyWho));
    const r = rule(id, area, says, it, { side, who, todo: t?.todo ?? '', ...(t?.of != null ? { of: t.of, broken: t.n ?? it.length } : {}) });
    out.push(decide && it.length ? { ...r, status: 'decide' } : r);
  };
  if (names.length) {
    const semantic = names.filter((n) => !n.startsWith(primitivePrefix));
    out.push(rule('tokens-named-by-role', 'naming', 'A semantic token is named for its role, never its look (blue-500)', namedByLook(names, { primitivePrefix }).map((x) => ({ component: null, where: x.name, value: `named by its look ("${x.word}")` })), { of: semantic.length, side, who: 'figma', todo: 'Rename each one in Figma to the role it plays.' }));
  }
  fromTodo('Brand in the name', 'tokens-no-brand', 'naming', 'A token is named for its role, never after a product or brand', 'figma');
  if (vars) {
    // The library's own grid, mined from its spacing and size tokens: a value off it is a step the scale does not have.
    const g = offGrid(vars);
    if (g) out.push(rule('tokens-on-grid', 'tokens', `Spacing, radii and sizes follow the ${g.base}px grid`, g.off.map((x) => ({ component: null, where: x.name, value: `${x.value}px` })), { of: g.of, broken: g.off.length, side, who: 'figma', todo: `Move each to the nearest step of ${g.base}px, or say why it is off the grid.` }));
    // A mode spelled two ways across collections: they are paired by name, so the two never meet.
    const ms = modeSpellings(vars);
    out.push(rule('modes-one-name', 'naming', 'A mode has one name in every collection (Dark, never dark mode in another)', ms.map((m) => ({ component: null, where: 'The modes', value: m.spellings.join(' and ') })), { side, who: 'figma', todo: 'Rename the modes so each is spelled one way in every collection.' }));
    // The status colours, by family: one missing where the others are there is a state the products colour by hand.
    const st = statusFamilies([...new Set(Object.values(vars.color ?? {}).flatMap((m) => Object.keys(m ?? {})))]);
    if (st) out.push(rule('tokens-status-families', 'tokens', 'There\'s a colour for error, warning, success and info', st.missing.map((f) => ({ component: null, where: 'The status colours', value: `no ${f} colour` })), { side, who: 'figma', todo: 'Add the missing status colours, or say in the intent layer what a product uses instead.' }));
    // A step of the colour scales means the same in every colour, so one colour can be swapped for another at a step.
    if (rampsOf(vars).ramps.size >= 2) {
      const modes = Object.keys(vars.color ?? {});
      const split = stepContrast(vars), steps = stepContrastLines(split, modes).map((x) => ({ component: null, ...x }));
      const a = rule('tokens-step-contrast', 'tokens', CHOICES['tokens-step-contrast'], steps, { of: split.compared, broken: split.length, side, who: 'figma', todo: 'Decide for each step: make its colours as light as each other, or say in the intent layer which colours may not stand in for each other.' });
      out.push(steps.length ? { ...a, status: 'decide' } : a);
      const swapped = stepSwaps(vars), swaps = stepSwapLines(swapped).map((x) => ({ component: null, ...x }));
      const b = rule('tokens-step-swap', 'tokens', CHOICES['tokens-step-swap'], swaps, { of: swapped.checked, broken: new Set(swapped.map((x) => `${x.text}|${x.surface}`)).size, side, who: 'figma', todo: 'Decide for each: move the colours that break it to a step that reaches the ratio, or keep this token on its colour on purpose.' });
      out.push(swaps.length ? { ...b, status: 'decide' } : b);
    }
  }
  fromTodo('Description', 'tokens-described', 'documentation', 'Every shared token has a description in Figma', 'figma');
  fromTodo('Broken alias', 'tokens-aliases', 'tokens', 'Every alias points to a variable in the file', 'figma', { onlyWho: 'figma' });
  fromTodo('Same value', 'tokens-one-primitive', 'tokens', CHOICES['tokens-one-primitive'], 'both', { decide: true });
  if (vars) {
    const lp = layerPlacement(vars);
    if (lp.length || (vars.color && Object.keys(vars.color).length > 1)) {
      const it = lp.flatMap((c) => c.still.map((f) => ({ component: null, where: `${c.collection}, ${f.family}`, value: `${f.count} token${f.count === 1 ? ' is' : 's are'} defined the same in every mode (${f.examples.join(', ')})` })));
      const r = rule('tokens-first-layer', 'tokens', CHOICES['tokens-first-layer'], it, { of: lp[0]?.total ?? null, side, who: 'both', todo: 'Decide for each family: move it to a layer without modes that aliases this one, or keep it here on purpose.' });
      out.push(it.length ? { ...r, status: 'decide', follows: lp[0].total - lp[0].count } : r);
    }
  }
  if (brands) {
    const rows = brandLayering(brands).filter((b) => b.parent);
    if (rows.length) {
      const it = rows.flatMap((b) => b.same.map((s) => ({ component: null, where: `${b.brand} (over ${b.parent})`, value: `sets ${s.variable} in ${s.mode} as it already inherits it` })));
      const r = rule('brands-inherit', 'tokens', CHOICES['brands-inherit'], it, { of: rows.length, side, who: 'both', todo: 'Keep each value the brand must hold; remove the rest, so it follows the brand it extends.' });
      out.push(it.length ? { ...r, status: 'decide' } : r);
    }
  }
  if (Array.isArray(jobs) && jobs.length) {
    out.push(rule('tokens-control-border', 'tokens', 'A border token a control uses reaches 3:1 against what it sits on', jobs.filter((j) => j.low?.length).map((j) => ({ component: null, where: j.var, value: `under 3:1 on ${j.low.map((x) => x.name).join(', ')}` })), { of: jobs.length, side, who: 'figma', todo: 'Give each control a border colour that reaches 3:1, in Figma.' }));
    const two = jobs.filter((j) => j.others?.length).map((j) => ({ component: null, where: j.var, value: `a control's edge and decorative on ${j.others.join(', ')}` }));
    const r = rule('tokens-one-job', 'tokens', CHOICES['tokens-one-job'], two, { of: jobs.length, side, who: 'both', todo: 'Decide for each: give controls a border token of their own, or keep one token on purpose.' });
    out.push(two.length ? { ...r, status: 'decide' } : r);
  }
  return out;
}

// The gates of the comparison that lint the code, by the check name their records carry (findings.json), with the
// rule each says in plain words when the record has none.
const CODE_GATES = [
  ['Tokens used in screens exist in CSS', 'code-bound-tokens-exist', 'variables', 'Every token a screen binds in Figma has its CSS variable', 'Declare each token as a CSS variable, as the theme declares the others.'],
  ['Every mode is covered', 'code-modes-covered', 'variables', 'Every token adapts in every mode the system has', 'Give each token its value in each mode it lacks.'],
  ['No invented CSS variables', 'code-variables-traced', 'variables', 'Every CSS variable traces back to a Figma token', 'Name each variable after the Figma token it carries, or remove it.'],
  ['No invented text casing', 'code-text-casing', 'styles', 'Text is cased only as the system defines', 'Remove each text-transform the system does not define.'],
  ['No hand-built DS components', 'code-no-hand-built', 'architecture', 'A screen uses the system\'s component, never a look-alike built by hand', 'Use the system\'s component in place of each one built by hand.'],
  ['Clean CSS', 'code-clean-css', 'styles', 'No unused variable, no value that contradicts Figma', 'Remove each unused variable, and write each value as Figma states it.'],
];
// In the code. census: raw-census.mjs censusOf; records: findings.json's findings; todos: the Status page's system
// rows (only the code's own: who "code"); copies: [{ component, product, file, line, cls, same, of }].
export function codeRules({ census = null, records = null, todos = [], copies = [], classes = null, tokenFiles = null, behaviour = null, packages = null, openOptions = null } = {}) {
  const side = 'code', who = 'code', out = [];
  // The classes the markup puts on elements against the classes the stylesheets define (class-debt.mjs): a hook
  // nobody styled, and a rule nothing can reach. Each is a place to change, so neither says a share.
  if (classes) {
    out.push(rule('code-class-styled', 'styles', 'Every class in the markup has a style',
      classes.unstyled.map((x) => ({ component: null, where: x.file, value: `.${x.cls}` })),
      { side, who, todo: 'Decide for each: style it, or take the class out of the markup. Hand the change back as a patch.' }));
    out.push(rule('code-class-used', 'styles', 'Every CSS class is used somewhere',
      classes.unused.map((x) => ({ component: null, where: `${x.file}:${x.line}`, value: `.${x.cls}` })),
      { side, who, todo: 'Decide for each: use it, or delete the rule. Hand the change back as a patch.' }));
  }
  if (census) {
    const places = (census.files ?? []).flatMap((f) => (f.findings ?? []).filter((x) => x.level === 'error').map((x) => ({ component: null, where: `${f.file}:${x.line}`, value: x.text })));
    out.push(rule('code-values-tokens', 'variables', 'The code uses tokens, never raw values', places, { side, who, todo: 'Write each value with the token named beside it.' }));
    // A component's custom property set from one made for another job (var-roles.mjs), said as the Figma side's own
    // rule: what it borrows in the action, so the places that borrow alike share it, said once over them, and each
    // place says only the token it uses (token-layers.mjs).
    // Each place is its token, and its file is said once in the action when every one is in the same file, so no row
    // says the same path again.
    const borrowing = (census.files ?? []).flatMap((f) => (f.findings ?? []).filter((x) => x.kind === 'role' && x.uses && JOB[x.role]).map((x) => ({ f, x })));
    const oneFile = new Set(borrowing.map(({ f }) => f.file)).size === 1;
    const roles = borrowing.map(({ f, x }) => ({ component: null, where: x.prop,
      value: `Point it at a token of its own job, not ${JOB[x.role]}${oneFile ? `, in ${f.file}` : ''}: uses \`${x.uses}\`${x.to ? `, and \`${x.to}\` holds the same value` : ''}, ${oneFile ? `line ${x.line}` : `at ${f.file}:${x.line}`}.` }));
    if (roles.length) out.push({ ...rule('code-token-role', 'variables', 'Colours keep to their job', roles, { side, who, todo: null }),
      keep: borrowing.map(({ x }) => ({ component: null, match: String(x.prop).replace(/^--/, '') })),
      detail: 'A text colour that points at a background colour changes, unnoticed, whenever the backgrounds are restyled, most often in dark mode only.' });
  }
  // The team's own token files against the W3C token format (token-file-check.mjs): each break with its line and the
  // section of the specification, a deprecation with no way across among them.
  if (tokenFiles?.files?.length) {
    const places = tokenFiles.findings.map((x) => ({ component: null, where: `${x.file}:${x.line}`, value: `${x.token ? `${x.token} ` : ''}${x.says} (${x.section})` }));
    out.push(rule('code-token-format', 'variables', 'Every token file follows the W3C token format it is written in', places, { side, who, todo: 'Change each token as the line beside it says, so every tool reads the same value.' }));
  }
  // The published package as a product receives it (package-check.mjs), and the options typed wider than the code
  // answers to (open-options.mjs). A package not built here was not read, so it says nothing, never that it passed.
  if (packages?.packages?.some((p) => p.files)) {
    out.push(rule('code-package-whole', 'architecture', 'The published package holds everything a product needs from it', packages.findings.map((x) => ({ component: null, where: packages.packages.length > 1 ? `${x.package}, ${x.path}` : x.path, value: `${x.says}. To fix it, ${x.fix}` })), { side, who, todo: 'Change the setting each line names, then build and pack again.' }));
  }
  if (openOptions) {
    out.push(rule('code-options-closed', 'interactions', 'An option that takes a few values lists them in its type', openOptions.map((x) => ({ component: x.component, where: `${x.file}:${x.line}`, value: `${x.says}. Write \`${x.fix}\`` })), { side, who, todo: 'Write each option\'s list where its type is. Keep one open on purpose with its reason in `freeInputs`.' }));
  }
  const alias = todos.filter((t) => t.who === 'code' && t.kind === 'Broken alias');
  if (alias.length) out.push(rule('code-aliases', 'variables', 'Every alias in the code points at a token that exists', alias.map((t) => ({ component: null, where: 'The system', value: t.say })), { side, who, todo: alias[0].todo }));
  const fonts = todos.filter((t) => t.who === 'code' && t.kind === 'Font written by hand');
  const combos = todos.filter((t) => t.who === 'code' && t.kind === 'Modes together');
  if (combos.length) out.push(rule('code-modes-together', 'variables', 'Every combination of modes draws right, not only each mode alone', combos.map((t) => ({ component: t.component ?? null, where: t.component ? null : 'The system', value: t.say })), { side, who, todo: combos[0].todo }));
  if (fonts.length) out.push(rule('code-font-family', 'styles', 'A font family is written with the system\'s family variable', fonts.map((t) => ({ component: null, where: 'The system', value: t.say })), { side, who, todo: fonts[0].todo }));
  if (records) for (const [check, id, area, says, todo] of CODE_GATES) {
    const mine = records.filter((r) => r.check === check);
    out.push(rule(id, area, mine.find((r) => r.rule)?.rule ?? says, mine.map((r) => ({ component: r.component ?? null, where: r.component ? null : (r.product ?? 'The system'), value: r.evidence })), { side, who, todo }));
  }
  // Behaviour a component writes by hand that a library the project installs gives (own-behaviour.mjs): a change to
  // make, the library's name and the lines to drop with each, or a reason to keep the component's own.
  // Each one may be kept instead (Keep its own): the words --keep finds it by, for the request the button sends.
  // The code's rule, said as the code's in its name. One component: its whole task in one sentence (which component,
  // which lines, what to use), with no list under it saying it again. Several: the task names what to use, and each
  // component's row the lines it drops. Keep its own code is the other answer.
  if (behaviour?.length) {
    const libs = [...new Set(behaviour.map((f) => `\`${f.name}\` from \`${f.library}\``))];
    const span = (l) => (l?.[0] === l?.[1] ? `line ${l?.[0]}` : `lines ${l?.[0]} to ${l?.[1]}`);
    const does = (f) => `where it ${f.keepMatch ?? 'does it'} by hand`;
    const one = behaviour.length === 1 ? behaviour[0] : null;
    const todo = one ? `In \`${one.component}\`, use \`${one.name}\` from \`${one.library}\` and drop ${span(one.lines)} of \`${one.file}\`, ${does(one)}.`
      : libs.length === 1 ? `Use ${libs[0]} in place of the code each component writes by hand.` : 'Use the function each component\'s row names, from the library the project installs, in place of the code written by hand.';
    out.push({ ...rule('code-behaviour-installed', 'interactions', 'The code uses the behaviour its libraries give, never its own by hand', behaviour.map((f) => ({ component: f.component, where: `${f.file}:${f.line}`,
      value: `Drop ${span(f.lines)}, ${does(f)}${libs.length === 1 ? '' : `, for \`${f.name}\` from \`${f.library}\``}` })),
    { side, who, todo }), keep: behaviour.map((f) => ({ component: f.component, match: f.keepMatch ?? null })), ...(one ? { saidWhole: true } : {}) });
  }
  if (copies.length) {
    const r = rule('code-near-copies', 'products', CHOICES['code-near-copies'], copies.map((x) => ({ component: x.component, where: `${x.product}, ${x.file}:${x.line}`, value: `${x.product}'s .${x.cls} is nearly ${x.component} (${x.same} of ${x.of} declarations alike)` })), { side, who: 'both', todo: 'Decide for each: use the component in the product, with a new option if it needs one, or add the new one to the system on purpose.' });
    out.push({ ...r, status: 'decide' });
  }
  return out;
}

// Both sides on one page: the grammar's rules (each said as Figma's, its fix the designer's unless it is to decide),
// then the hygiene's, the families', the tokens', the code's own grammar (codeGrammar, code-grammar.mjs) and what the
// code linting finds. null when there is nothing on either side.
// figmaUrls: { component: its node in the Figma file }, so a component a Figma rule changes opens where it is checked.
// waiting: the checks that wait on a fresh read of Figma (capture-waits.mjs): each such rule is Not run, and the Figma card
// (scan-status.mjs) asks for the scan.
export function constructionView({ grammar = null, codeGrammar = null, figma = [], family = [], tokens = [], code = [], families = [], components = [], listed = true, figmaUrls = {}, waiting = [], answers = {} } = {}) {
  const mined = (grammar ?? []).map((r) => ({ ...r, side: 'figma', who: r.status === 'decide' ? 'both' : 'figma' }));
  // How the code builds a component (code-grammar.mjs), said as the code's: its fix is a patch handed back.
  const minedCode = (codeGrammar ?? []).map((r) => ({ ...r, side: 'code', who: r.status === 'decide' ? 'both' : 'code' }));
  const answered = (r) => (r.status !== 'decide' || !(r.id in CHOICES) || typeof answers?.[r.id] !== 'boolean' ? [r] : answers[r.id] ? [{ ...r, status: 'fix' }] : []);
  const rules = [...mined, ...[...figma, ...family, ...tokens].flatMap(answered), ...minedCode, ...code.flatMap(answered)];
  if (!rules.length && !waiting.length) return null;
  // A check that reads what the last scan did not keep has not run: Not run, with what it waits for in its panel, never
  // Done on nothing (the owner's, 22 December 2026: a banner above the table said it once and every row looked done).
  const waitsFor = new Map(waiting.flatMap((w) => w.rules.map((id) => [id, w.what])));
  for (const r of rules) if (r.side === 'figma' && waitsFor.has(r.id)) { r.status = 'notrun'; r.waits = waitsFor.get(r.id); r.toFix = []; }
  // A waiting check finds nothing, so nothing made a rule of it: its row is added, said as the check says itself.
  rules.push(...notRunRows(waiting, new Set(rules.filter((r) => r.side === 'figma').map((r) => r.id))).map((r) => ({ ...r, side: 'figma', who: 'figma' })));
  const named = new Set(rules.filter((r) => r.side === 'figma').flatMap((r) => (r.toFix ?? []).map((t) => t.component).filter(Boolean)));
  const urls = Object.fromEntries([...named].filter((n) => figmaUrls[n]).map((n) => [n, figmaUrls[n]]));
  return { rules, components, families, listed, ...(Object.keys(urls).length ? { figmaUrls: urls } : {}), ...(waiting.length ? { waiting } : {}) };
}
