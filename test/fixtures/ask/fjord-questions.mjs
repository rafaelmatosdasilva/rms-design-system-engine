// fjord-questions.mjs - questions about the Fjord fixture's own data (fjord.mjs), each with what its answer must say.
//
// A question is [words, expect]: expect.lead is matched against the answer's first line, expect.has and expect.not
// against all of it, expect.comp lists the components the answer may name first. Every number and name here is read
// from the data, so changing the fixture changes what is expected rather than breaking the test.

const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function fjordQuestions(D) {
  const byName = Object.fromEntries(D.components.map((c) => [c.name, c]));
  const vars = D.allVars, theme = D.modes.find((m) => m.colour), bp = D.modes.find((m) => !m.colour);
  const negative = vars.find((v) => v.figma === 'semantic/negative/color'), primary = vars.find((v) => v.figma === 'base/primary/color');
  const font = vars.find((v) => /fontFamily/.test(v.figma)).values[0];
  const latest = (name) => [...byName[name].changelog].sort((a, b) => b.date.localeCompare(a.date))[0];
  const mostUsedBy = {}; for (const c of D.components) for (const u of c.uses) mostUsedBy[u] = (mostUsedBy[u] ?? 0) + 1;
  const mostUsed = Object.keys(mostUsedBy).sort((a, b) => mostUsedBy[b] - mostUsedBy[a])[0];
  const biggest = [...D.productList].sort((a, b) => b.components.length - a.components.length)[0];
  const fires = (feature) => D.checkFires.filter((x) => x.feature === feature).sort((a, b) => b.n - a.n)[0];
  const props = (name) => byName[name].api.props;
  return [
    // Counts, from the data
    ['How many components do we have?', { lead: new RegExp(`\\b${D.components.length} components`) }],
    ['How many icons?', { lead: new RegExp(`\\b${D.icons.length} icons`) }],
    ['How many themes?', { lead: new RegExp(`\\b${theme.values.length} themes`) }],
    ['How many breakpoints?', { lead: new RegExp(`\\b${bp.values.length} breakpoints`) }],
    ['How many brands?', { lead: new RegExp(`\\b${D.brands.list.length} brands`) }],
    ['How many spacing tokens?', { lead: new RegExp(`\\b${vars.filter((v) => v.type === 'spacing').length} spacing tokens`) }],
    ['How many tokens do we have?', { lead: new RegExp(`\\b${vars.length}\\b`) }],
    ['Quantos componentes temos?', { lead: new RegExp(`\\b${D.components.length} componentes`) }],
    // Which component for a job: from what each is for
    ['Which component should I use to show a list of records?', { comp: ['dataGrid'] }],
    ['What should I use for a yes/no setting?', { comp: ['toggleSwitch'] }],
    ['How do I show a loading state?', { lead: /\bspinner\b/ }],
    ['What do I use for a short message after an action?', { comp: ['snackbar'] }],
    ['What do I use to pick a date?', { comp: ['dateField'] }],
    ['Which component for a password field?', { comp: ['secretField'] }],
    ['What should I use for a search field?', { comp: ['searchField'] }],
    ['What do I use when there are no results?', { comp: ['noResults'] }],
    ['What should I use for a dialog?', { comp: ['dialogBox'] }],
    ['What should I use for tabs?', { comp: ['tabStrip'] }],
    ['What do I use to show a hint on hover?', { comp: ['tooltip'] }],
    ['What do I use to upload a file?', { comp: ['fileDrop'] }],
    ['Which component for the main call to action?', { comp: ['actionButton'] }],
    ['When should I use summaryCard?', { comp: ['summaryCard'] }],
    ['Que componente uso para mostrar uma lista de registos?', { comp: ['dataGrid'], lead: /^Usa / }],
    // One component's own data
    ['What props does actionButton take?', { lead: new RegExp(`actionButton takes ${props('actionButton').length} props`) }],
    ['Does the actionButton have a disabled state?', { lead: /^Yes\. .*disabled/ }],
    ['What sizes does the actionButton come in?', { lead: /\bs, m, l\b/ }],
    ['How do I make the actionButton full width?', { lead: /fullWidth/ }],
    ['Is there a loading state for the actionButton?', { lead: /no prop for a loading state/ }],
    ['dataGrid events', { lead: new RegExp(byName.dataGrid.api.events.join('.*')) }],
    // What it is built from and what is built from it: two answers, never one for the other
    ['What is dataGrid built from?', { comp: ['dataGrid'], lead: new RegExp(`dataGrid is built from ${byName.dataGrid.uses.length} of`), has: new RegExp(byName.dataGrid.uses.join('.*')) }],
    ['What is summaryCard built from?', { lead: new RegExp(`summaryCard is built from ${byName.summaryCard.uses.length} of`), has: new RegExp(byName.summaryCard.uses.join('.*')) }],
    ['What is actionButton built from?', { lead: /actionButton is built from none/ }],
    ['Where is actionButton used?', { comp: ['actionButton'], lead: new RegExp(`\\b${byName.actionButton.usage.length} products? uses? actionButton`), not: /is built from/ }],
    ['Which components are built from actionButton?', { lead: new RegExp(`${mostUsedBy.actionButton} components? of the system`), has: /dataGrid/, not: /is built from/ }],
    ['What is built from searchField?', { lead: /1 component of the system/, has: /dataGrid/ }],
    ['Where is actionButton in Figma?', { lead: /actionButton is in the Figma library/ }],
    ['Where is actionButton in the code?', { lead: /actionButton is in src.components/ }],
    ['Common mistakes with summaryCard', { lead: /mistakes/ }],
    ['Does summaryCard match Figma?', { lead: /agree|differ/ }],
    ['Accessibility issues on dialogBox', { lead: /issue/ }],
    ['Which components have accessibility issues?', { lead: /accessibility issue/ }],
    ['Who made the latest change to the toggleSwitch?', { lead: new RegExp(esc(latest('toggleSwitch').by)) }],
    ['Quem fez a última alteração ao toggleSwitch?', { lead: new RegExp(esc(latest('toggleSwitch').by) + ' fez a última alteração') }],
    ['Which products use the dataGrid?', { lead: new RegExp(`^${byName.dataGrid.usage.length} products use`) }],
    ['Which components are only in Figma?', { has: /orbitDial.*pebbleChart|pebbleChart.*orbitDial/s }],
    // Tokens
    ['Which token is the error text colour?', { lead: new RegExp(esc(negative.var)) }],
    ['Qual a cor de erro?', { lead: new RegExp(esc(negative.var)) }],
    ['What is the primary brand colour?', { lead: new RegExp(esc(primary.var)) }],
    [`What is ${negative.values[0]}?`, { lead: new RegExp(esc(negative.values[0])) }],
    ['Which spacing token for small gaps?', { lead: /--fj-gap-(s|xs)\b/ }],
    ['What font does the system use?', { lead: new RegExp(`uses ${esc(font)}`) }],
    ['Que tipo de letra usa o sistema?', { lead: new RegExp(`usa ${esc(font)}`) }],
    ['Which tokens are not used?', { lead: /aren’t used by any component/ }],
    // The system as a whole
    ['Do we have dark mode?', { lead: new RegExp(`^Yes\\. ${esc(D.title)} has Light and Dark`) }],
    ['Temos modo escuro?', { lead: /^Sim\. .* temas Claro e Escuro/ }],
    ['What are the most used components?', { lead: new RegExp(`${mostUsed} is the most used component`) }],
    ['Which product uses the most components?', { lead: new RegExp(`${esc(biggest.name)} uses the most components: ${biggest.components.length}`) }],
    ['Which products use the system?', { lead: new RegExp(`${D.productList.length} products use ${esc(D.title)}`) }],
    ['What changed recently?', { lead: /^The latest changes/ }],
    ['What is the construction score?', { lead: new RegExp(`scores ${D.construction.score.score} of 100`) }],
    ['How much figma vs code debt do we have?', { lead: new RegExp(`${D.differences.total} values? differ`) }],
    ['How is the system doing?', { lead: /components match Figma/ }],
    ['Which differences are kept on purpose, and why?', { lead: /No difference is kept on purpose/ }],
    // The checks that fire most, ranked from checkFires
    ['Which checks fire the most?', { lead: /by feature/ }],
    ['Which parity gates fire the most?', { lead: new RegExp(`fires most|${esc(fires('measure-figma-code-parity').says)}`) }],
    ['Quais são as verificações que mais falham?', { lead: /por funcionalidade/ }],
    // Nothing to guess
    ['How do I make a pizza?', { lead: /won’t guess/ }],
    ['Conta-me uma piada', { lead: /não vou adivinhar/ }],
  ];
}
