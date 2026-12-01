// feature-checks.mjs - the checks of every feature beyond the four the README counts, each one proved.
//
// Some features count their checks (check-counts.mjs), and each of those checks is tried against a mistake planted on
// purpose. The other features run checks too - Code Connect mappings held to the contracts, guidelines read against
// each other, a decision that points at nothing, the control center's own links, an agent's edit refused - and were
// counted nowhere, so "every check is tested with a mistake planted on purpose" was proved for four features only.
//
// Here each of those checks is named once: the feature it belongs to, the module that finds it, the kind of finding
// it gives (or, for a module whose findings are sentences with no kind, a label its proof gives them), and what it
// says in one line. test/every-check-proved.test.mjs then holds each one to a planted fault it
// must find and a clean case it must pass (test/check-proofs/*.mjs), and fails when:
//   • a check here has no proof, or its proof does not find it, or finds it in the clean case;
//   • a module here gives a kind of finding that is neither a check here nor in NOT_FAULTS with its reason, so a new
//     check cannot be added to a module without its proof;
//   • a feature on the features page is in none of FEATURE_CHECKS, USES and NO_CHECKS.
// A feature that only runs another feature's checks (Turn Figma into code runs the parity gates on what it built)
// says so in USES and counts none of its own. Whether these counts are shown on the README is the owner's call; the
// four badges stay check-counts.mjs's.
//
//   FEATURE_CHECKS                  → { feature: [[module, kind, says]] }
//   USES                            → { feature: [the counted features whose checks it runs] }
//   NO_CHECKS                       → { feature: why it has none of its own }
//   NOT_FAULTS                      → { module: { kind: why it is not a fault } }
//   featureCounts()                 → { feature: n } each feature's own checks
//   checkId(module, kind)           → 'module:kind', the key a proof is filed under
import { fileURLToPath } from 'node:url';

export const FEATURE_CHECKS = {
  'write-component-specs': [
    ['codeconnect-check.mjs', 'no-contract', 'A Code Connect mapping that points at a Figma node no contract has'],
    ['codeconnect-check.mjs', 'unknown-prop', 'A Code Connect mapping that reads a Figma property its contract does not have'],
    ['codeconnect-check.mjs', 'unknown-option', 'A Code Connect enum option that is not one of the options its contract lists'],
    ['export-check.mjs', 'export-format', 'A token export that breaks its format, such as a DTCG colour written as text or a theme.json preset with no slug'],
    ['export-check.mjs', 'export-broken-ref', 'A token export that refers to something it does not hold, such as var(--x) that no rule declares'],
    ['export-check.mjs', 'export-lost', 'A token of the system that a token export does not carry'],
    ['export-check.mjs', 'export-changed', 'A token a token export carries with another value than the system has'],
    ['export-check.mjs', 'export-mode-lost', 'A value in another mode that a token export able to hold modes does not carry'],
  ],
  'maintain-usage-guidelines': [
    ['rule-checks.mjs', 'rewrite', 'A team rule too vague for a reviewer to check, with a checkable rewrite drafted from the page'],
    ['intent-truth.mjs', 'name', 'A name a page writes as code that no component, prop, token or file of the system has'],
    ['intent-truth.mjs', 'claim', 'A page that sets a prop to a value it does not take, or says what the code or the accessibility check contradicts'],
    ['intent-truth.mjs', 'stale', 'A page whose component changed after the page was last edited or confirmed'],
    ['intent-truth.mjs', 'twin', 'Two components whose pages say the same, so an agent cannot tell when to use which'],
    ['intent-truth.mjs', 'link', 'A DSDS link to a page or a part of one that was renamed or deleted'],
    ['example-draw.mjs', 'drawn', 'An example on a page that throws or draws nothing when the system\'s own build draws it'],
    ['figma-links.mjs', 'link', 'A link on a page to a Figma node or file that Figma says is no longer there'],
    ['intent-truth.mjs', 'page-link', 'A link on a page to a page of the layer, or to a heading on one, that is no longer there'],
    ['intent-truth.mjs', 'example-other-component', 'An example on a page that gives another system component a prop or value it does not take'],
    ['copied-lists.mjs', 'copy', 'A list of props, components or tokens copied into the layer that will go out of date'],
    ['content-guidance.mjs', 'term', 'Copy that uses a word the content guidance says to avoid'],
    ['content-guidance.mjs', 'verb', 'A button whose label does not start with a verb where the guidance asks for one'],
    ['content-guidance.mjs', 'blame', 'An error message that blames the person where the guidance rules it out'],
    ['content-guidance.mjs', 'case', 'Copy in title case where the guidance asks for sentence case, or the other way round'],
    ['destructive.mjs', 'destructive-kind', 'A destructive action built against its kind: no confirmation when permanent, or no undo when undoable'],
    ['doc-coverage.mjs', 'page', 'A component with no page in the intent layer'],
    ['doc-coverage.mjs', 'purpose', 'A component page that does not say what the component is for'],
    ['doc-coverage.mjs', 'example', 'A component page that shows no example of it in use'],
    ['doc-coverage.mjs', 'prop', 'A prop that no code comment and no page line describes'],
    ['doc-coverage.mjs', 'fields', 'A list or object prop whose items no comment describes'],
    ['doc-coverage.mjs', 'field', 'A field the product gives a prop that no comment lists'],
    ['doc-coverage.mjs', 'values', 'A prop with several values where nothing says which one to choose'],
    ['doc-coverage.mjs', 'keyboard', 'A component page that never says what the keyboard does in it'],
    ['doc-coverage.mjs', 'overflow', 'A component that holds content where nothing says what it does when it does not fit'],
    ['doc-coverage.mjs', 'oneAction', 'A component with two actions where nothing says what it shows with one only'],
    ['doc-coverage.mjs', 'event', 'An event nothing says when it is sent or what it carries'],
    ['doc-coverage.mjs', 'slot', 'A named slot nothing says what goes in'],
    ['doc-coverage.mjs', 'apart', 'Two components with names alike whose pages say nothing that tells them apart'],
    ['rules-sweep.mjs', 'contradiction', 'Two rules of the same authority that say opposite things about the same component'],
    ['rules-sweep.mjs', 'said-twice', 'One rule written twice in different words in two places'],
    ['rules-sweep.mjs', 'names-nothing', 'A rule that names nothing the system has and that no check can read'],
    ['mistakes.mjs', 'mistake-partial', 'A common mistake written without why it fails or what to use instead'],
  ],
  'lint-your-codebase-rules': [
    ['patch-proof.mjs', 'patch-does-not-apply', 'A patch handed back that does not apply to the code as it is now, held back with why'],
    ['patch-proof.mjs', 'patch-leaves-finding', 'A patch handed back that applies but leaves what it was for in place, held back with why'],
    ['patch-proof.mjs', 'patch-breaks-other', 'A patch handed back that applies and fixes its finding but breaks another check on the styles it touches, held back'],
    ['raw-census.mjs', 'colour', 'A colour written by hand where a token holds it, or one no token of the system holds'],
    ['raw-census.mjs', 'spacing', 'A padding, margin or gap written by hand where the theme names its spacing'],
    ['raw-census.mjs', 'radius', 'A corner radius written by hand, with the token that holds it when one does'],
    ['raw-census.mjs', 'font size', 'A font size written by hand, with the token that holds it when one does'],
    ['raw-census.mjs', 'duration', 'A transition or animation time written by hand, with the token that holds it when one does'],
    ['raw-census.mjs', 'z-index', 'A z-index other than -1, 0 or 1 written by hand, with the layer token when one holds it'],
    ['raw-census.mjs', 'shadow', 'A shadow written out by hand, with the token that holds it when one does'],
    ['raw-census.mjs', 'breakpoint', 'A media query width that is none of the theme\'s breakpoints, with the nearest one'],
    ['raw-census.mjs', 'var loop', 'A CSS variable that comes back to itself through var(), said in the census of the file it starts in'],
    ['var-loops.mjs', 'var-loop', 'A loop of CSS variables across the theme and a mode laid over it, with each file and line'],
  ],
  'record-design-decisions': [
    ['decision-status.mjs', 'self', 'A component marked as superseded by itself'],
    ['decision-status.mjs', 'unknown-target', 'A component superseded by a name that is not a component of the system'],
    ['decision-status.mjs', 'chain', 'A component superseded by a replacement that is itself deprecated'],
    ['decision-status.mjs', 'not-legible', 'A deprecated component with neither a replacement nor a reason'],
    ['decision-status.mjs', 'guidance-to-deprecated', 'A live component whose guidance says to use a deprecated one instead'],
    ['decision-status.mjs', 'composes-deprecated', 'A live component that still composes a deprecated one'],
    ['decision-records.mjs', 'edited-in-place', 'An accepted decision record whose decision was edited in place after the first release'],
    ['ruled-out-returns.mjs', 'returned', 'An option, prop, component or token a standing decision ruled out that is back in Figma or the code'],
    ['ruled-out-returns.mjs', 'gone', 'A standing decision about a component the system no longer has'],
    ['edit-check.mjs', 'ruled-out', 'An edit that writes a value or token back that a standing decision ruled out'],
    ['decisions.mjs', 'look-again', 'An answered proposal whose component changed since it was decided, marked to look at again'],
    ['decisions.mjs', 'ruled-out-shown', 'A component asked about whose option a decision ruled out, shown that decision'],
  ],
  'publish-a-living-control-center': [
    ['styleguide-check.mjs', 'missing-file', 'A file the control center page links to that is not there beside it'],
    ['styleguide-check.mjs', 'off-system', 'A colour, font, text style, radius or space on the page that is not one of the system tokens'],
    ['styleguide-check.mjs', 'page-accessibility', 'An accessibility problem in the markup of the control center page itself'],
    ['styleguide-check.mjs', 'low-contrast', 'Page text on its own background below 4.5 to 1 in a mode'],
  ],
  'build-from-your-documentation': [
    ['spec-to-code.mjs', 'nopart', 'A layer the docs describe has no part in the code written from them'],
    ['spec-to-code.mjs', 'noprop', 'A property or variant axis the docs describe has no prop in the code written from them'],
  ],
  'prototype-with-your-real-components': [
    ['edit-check.mjs', 'breakpoint', 'An edit that writes a media query with a width none of the theme\'s breakpoints holds'],
    ['edit-check.mjs', 'var loop', 'An edit that declares a CSS variable which comes back to itself through var(), with the theme\'s own'],
    ['edit-check.mjs', 'silencer', 'An edit that adds a comment switching a check off, such as eslint-disable or @ts-ignore'],
    ['edit-check.mjs', 'import', 'An edit that imports from the library the system replaced or reaches inside the system past its exports'],
    ['edit-check.mjs', 'a11y', 'An edit that adds markup the static accessibility rules fail, such as an image with no alt'],
    ['edit-check.mjs', 'nesting', 'An edit that puts a component inside one the system says it must never go in'],
    ['edit-check.mjs', 'copy', 'An edit that adds a class rule nearly copying a system component instead of using it'],
    ['edit-check.mjs', 'pair', 'An edit that puts a text colour on a surface it was not made for'],
    ['edit-check.mjs', 'format', 'An edit that formats a date, number or price by hand where the system keeps formats per market'],
    ['edit-check.mjs', 'lesson', 'An edit that writes what a lesson or a team rule held as a guard rules out'],
    ['edit-check.mjs', 'state token', 'An edit that styles a hover, press, focus or disabled state without the state token the system has for it'],
    ['edit-check.mjs', 'colour-by-hand', 'An edit that writes a colour by hand where a token holds that value'],
    ['edit-check.mjs', 'colour-not-in-system', 'An edit that writes a colour no token of the system holds, as hex, a colour function or a name'],
    ['edit-check.mjs', 'undeclared-variable', 'An edit that uses a CSS variable declared nowhere'],
    ['edit-check.mjs', 'prop-name', 'An edit that writes a system component\'s prop under a name the code does not use'],
    ['edit-check.mjs', 'prop-value', 'An edit that gives a system component\'s prop a value it does not take'],
    ['edit-check.mjs', 'tailwind-arbitrary', 'An edit that writes a Tailwind arbitrary value outside the theme'],
    ['edit-check.mjs', 'figma-new-token', 'An edit that declares a new token with a value of its own Figma has no variable for'],
    ['edit-check.mjs', 'size-by-hand', 'An edit that writes a spacing, radius or font size by hand where the theme has sizes of that kind'],
    ['edit-check.mjs', 'primitive-by-hand', 'An edit that styles a plain element by hand as one of the system\'s declared primitives'],
    ['sign-off.mjs', 'token', 'An edit that adds a token the theme did not declare, held for a person to sign it off'],
    ['sign-off.mjs', 'option', 'An edit that gives a component an option its contract does not have, held for a person to sign it off'],
    ['sign-off.mjs', 'value', 'An edit that changes the value of a token the theme already declares, held for a sign-off'],
    ['sign-off.mjs', 'signs-own-change', 'A sign-off by the same agent session that made the change is refused'],
    ['sign-off.mjs', 'agent-signs-as-person', 'A sign-off that gives an agent\'s name where a person\'s name goes is refused'],
    ['sign-off.mjs', 'same-name-signs', 'A sign-off by the same person who made the change is refused'],
    ['sign-off.mjs', 'no-reviewer', 'A sign-off that names no reviewer at all is refused'],
    ['guard.mjs', 'value', 'The guard denies an agent\'s edit that changes a shared token\'s value and records it as held'],
    ['guard.mjs', 'new-colour', 'The guard denies an edit that brings a colour into the theme that no token or Figma variable holds'],
    ['guard.mjs', 'system-addition', 'The guard denies an edit that adds a token or a component option until a named person signs it off'],
    ['guard.mjs', 'snapshot-edit', 'The guard denies a hand edit of a Figma snapshot, which would fake a refresh'],
    ['guard.mjs', 'snapshot-shell', 'The guard denies a shell command that writes over a Figma snapshot'],
    ['guard.mjs', 'config-edit', 'The guard asks before an agent edits ds-config.json, the project\'s parity setup'],
    ['guard.mjs', 'config-shell', 'The guard asks before a shell command writes ds-config.json'],
    ['guard.mjs', 'held-file-edit', 'The guard denies a hand edit of the record of what it held for a sign-off'],
    ['guard.mjs', 'signoffs-edit', 'The guard denies a hand edit of the record of who signed off what'],
    ['guard.mjs', 'engine-file-shell', 'The guard denies a shell command that writes the engine\'s sign-off records'],
    ['guard.mjs', 'debt-file', 'The guard asks before an agent edits the accepted debt the person never asked to accept'],
    ['guard.mjs', 'agreed-file', 'The guard denies an edit of the record of what Figma and the code last agreed on'],
    ['guard.mjs', 'kept-file', 'The guard asks before an agent edits the differences the team kept on purpose'],
    ['guard.mjs', 'checked-file', 'The guard asks before an agent edits the record of what a person checked by hand'],
    ['guard.mjs', 'lessons-file', 'The guard asks before an agent edits the record of what people corrected'],
    ['guard.mjs', 'grades-file', 'The guard asks before an agent edits the grades a reviewer gave'],
    ['guard.mjs', 'exceptions-file', 'The guard asks before an agent edits the map of names and exceptions that can hide a finding'],
    ['guard.mjs', 'names-file', 'The guard asks before an agent edits the authored contract\'s bindings that can make a prop pass'],
    ['guard.mjs', 'pictures-file', 'The guard asks before an agent changes an approved reference picture'],
    ['guard.mjs', 'baseline-flag', 'The guard asks before the engine accepts debt the person did not ask to accept'],
    ['guard.mjs', 'signoff-flag', 'The guard asks before a sign-off is recorded that the person did not give'],
    ['guard.mjs', 'keep-flag', 'The guard asks before a difference is kept that the person did not say to keep'],
    ['guard.mjs', 'checked-flag', 'The guard asks before a check is marked done by hand that the person did not say they made'],
    ['guard.mjs', 'grade-flag', 'The guard asks before a grade is recorded that the person did not give'],
    ['guard.mjs', 'lesson-answer-flag', 'The guard asks before a lesson is answered that the person did not answer'],
    ['guard.mjs', 'agent-rules-flag', 'The guard asks before the engine\'s rules are written into an instruction file without a yes'],
    ['ui-catalog.mjs', 'unknown-component', 'A plan that places a component the catalog does not have is refused'],
    ['ui-catalog.mjs', 'empty-part', 'A plan with a part that names no component at all is refused'],
    ['ui-catalog.mjs', 'unknown-prop', 'A plan that gives a component a prop it does not have is refused'],
    ['ui-catalog.mjs', 'prop-misplaced', 'A plan that writes a part\'s id, children or component inside its props is refused'],
    ['ui-catalog.mjs', 'bad-option', 'A plan that gives an enum prop a value that is not one of its options is refused'],
    ['ui-catalog.mjs', 'not-boolean', 'A plan that gives a boolean prop something other than true or false is refused'],
    ['ui-catalog.mjs', 'retired', 'A plan that uses a retired component is told what replaces it'],
    ['ui-catalog.mjs', 'duplicate-id', 'A plan that uses the same part id twice is refused'],
    ['ui-catalog.mjs', 'missing-root', 'A flat plan whose root names no part in it is refused'],
    ['ui-catalog.mjs', 'no-root-id', 'A plan sent as A2UI messages with no part whose id is root is refused'],
    ['ui-catalog.mjs', 'missing-child', 'A plan whose part lists a child that does not exist is refused'],
    ['ui-catalog.mjs', 'two-parents', 'A plan that puts one part under two parents is refused'],
    ['ui-catalog.mjs', 'cycle', 'A plan with a part inside itself through its own children is refused'],
    ['ui-catalog.mjs', 'detached', 'A plan with a part attached to nothing in the tree is warned about'],
    ['ui-catalog.mjs', 'never-combine', 'A plan that puts a component inside one it must never combine with is refused'],
    ['ui-catalog.mjs', 'never-nested', 'A plan that puts a component inside one the system never puts it in is warned about'],
    ['ui-catalog.mjs', 'card-unread', 'A plan that uses a component whose card the agent never read is warned about'],
    ['product-conventions.mjs', 'page-layout', 'A page whose padding, section gap, width or alignment differs from the other pages of the product'],
    ['product-conventions.mjs', 'heading-style', 'A page heading set in another text style than the other pages use'],
    ['product-conventions.mjs', 'text-style', 'Body text or section headings set in another text style than the other pages use'],
    ['product-conventions.mjs', 'action-placement', 'A page that puts or lines up its actions differently from the other pages'],
    ['product-conventions.mjs', 'page-frame', 'A page missing the bar or panel every other page of the product is framed by'],
    ['product-conventions.mjs', 'action-words', 'An action called one thing here and another on the other pages, such as Submit where they say Save'],
    ['product-conventions.mjs', 'action-component', 'An action made with another component than the other pages use for it'],
    ['product-conventions.mjs', 'need-answer', 'A need the system lacks answered another way than the other pages answer it'],
    ['prototype-flows.mjs', 'flow', 'A flow that does not hold: a page not drawn, a step with no page or two steps that do not link'],
    ['prototype-states.mjs', 'state', 'A prototype that owes an empty, error or loading state and neither draws it nor says why not'],
    ['page-quality.mjs', 'empty', 'A page in code that shows a list and nothing for when it has no items'],
    ['page-quality.mjs', 'error', 'A page in code that takes input and shows no error at the field'],
    ['page-quality.mjs', 'loading', 'A page in code that loads its data and shows nothing while it waits'],
    ['page-wiring.mjs', 'wiring', 'A rebuilt page that lost a link, field, handler, test id or looked-up part of the page it came from'],
    ['page-check.mjs', 'prop', 'A page that gives a component a prop it does not have, or leaves out a required one'],
    ['page-check.mjs', 'event', 'A page that listens to an event the component never emits'],
    ['page-check.mjs', 'model', 'A page that binds two ways to a value the component does not hold'],
    ['page-check.mjs', 'slot', 'A page that fills a slot the component does not have'],
    ['page-check.mjs', 'file', 'A page written in a file the check cannot read as Vue, Svelte, JSX or HTML'],
    ['a2ui-catalog.mjs', 'version-mismatch', 'A2UI messages that say another protocol version than the one the team declared'],
    ['a2ui-catalog.mjs', 'version-not-written', 'A declared A2UI version the engine writes no catalog for, said and never rounded'],
    ['a2ui-catalog.mjs', 'version-missing', 'An A2UI setting in ds-config.json that names no version'],
    ['a2ui-catalog.mjs', 'unfit-name', 'A component or property whose name A2UI cannot carry, left out of the catalog and said'],
    ['page-quality.mjs', 'nested', 'A card or tile placed inside another card, a box drawn in a box'],
    ['page-quality.mjs', 'primary', 'More than one main action in view on a page'],
    ['page-quality.mjs', 'destructive', 'A destructive action styled as the main action of the page'],
    ['page-quality.mjs', 'stacked', 'A dialog opened over another dialog'],
    ['page-quality.mjs', 'dialog-primary', 'A dialog with more than one main action in it'],
    ['page-quality.mjs', 'dialog-destructive', 'A dialog whose destructive main action is styled like any other action'],
    ['page-quality.mjs', 'heading', 'A heading outline with two main headings, a skipped level or a first heading too deep'],
    ['page-quality.mjs', 'placeholder', 'A field labelled only by its placeholder, which goes once someone types'],
    ['page-quality.mjs', 'alerts', 'Several alerts or banners competing for attention on one page'],
    ['page-quality.mjs', 'flat', 'Three or more sections and no heading to lead them, every part at one weight'],
    ['page-check.mjs', 'component', 'A page element or imported component that is not one of the system\'s components'],
    ['page-check.mjs', 'value', 'A prop given a value that is not one of its options, or a boolean written as text'],
    ['page-check.mjs', 'gap', 'A gap marked on the page that names no need, or one the system has a component for'],
    ['page-check.mjs', 'style', 'A style of the page\'s own, written on an element or in a style block'],
    ['page-check.mjs', 'shape', 'A list or object prop given fields the component does not take, or missing ones every use gives'],
    ['page-check.mjs', 'controlled', 'A component that emits a new value of its own prop used with neither the value nor its event bound'],
    ['page-check.mjs', 'rule', 'A page that breaks what the documentation says, such as more of a component than the guidelines allow'],
    ['page-check.mjs', 'icon', 'An icon the page names that the code does not have, so it draws nothing'],
    ['page-check.mjs', 'width', 'A component whose least or most width in the design differs from what its code gives'],
    ['page-check.mjs', 'behaviour', 'A behaviour such as filtering or sorting wired on a component when no rule describes it'],
    ['prototype-visual.mjs', 'align', 'The parts of a column that do not start on one line'],
    ['prototype-visual.mjs', 'rhythm', 'One arrangement whose parts are spaced by different amounts'],
    ['prototype-visual.mjs', 'touching', 'Two parts of one of the engine\'s arrangements with no space between them'],
    ['prototype-visual.mjs', 'spacings', 'A drawn page that uses more than four different spaces between parts'],
    ['prototype-visual.mjs', 'primary', 'More than one part styled as the primary action in view on the drawn page'],
    ['prototype-visual.mjs', 'hierarchy', 'A main heading that is not the largest text, or a heading that looks like body text'],
    ['prototype-visual.mjs', 'reading', 'A line of body text longer than about 90 characters'],
    ['prototype-render.mjs', 'page', 'A drawn page whose width, padding or section spacing differs from its designed screen'],
    ['prototype-render.mjs', 'place', 'A part drawn further from what comes before it, or out of line with it, than on the designed screen'],
    ['prototype-render.mjs', 'text', 'A text drawn at another size than the same text on the designed screen'],
    ['prototype-render.mjs', 'size', 'A component drawn at another height or width than its instance on the designed screen'],
    ['prototype-render.mjs', 'wide', 'A part that runs past the edge of the screen at one of the widths tried'],
    ['prototype-render.mjs', 'cut', 'A text cut off or ended with an ellipsis by the box that holds it'],
    ['prototype-render.mjs', 'spill', 'A text that runs out of the component that holds it'],
    ['prototype-render.mjs', 'wraps', 'A control whose label breaks onto two lines'],
    ['prototype-render.mjs', 'target', 'A control smaller than 24 by 24 pixels to tap on a phone'],
    ['prototype-render.mjs', 'opens-nothing', 'A part that is meant to open an overlay and opens nothing when clicked'],
    ['prototype-render.mjs', 'focus-outside', 'An overlay that opens without the focus inside it'],
    ['prototype-render.mjs', 'no-escape', 'An overlay that does not close when Escape is pressed'],
    ['prototype-render.mjs', 'focus-not-back', 'An overlay that closes without giving the focus back to what opened it'],
    ['prototype-render.mjs', 'field-no-typing', 'A text field on the drawn page that takes no typing'],
    ['prototype-render.mjs', 'toggle-stuck', 'A toggle that does not turn on and off when it is clicked'],
    ['prototype-render.mjs', 'shows-nothing', 'A disclosure control that does not show and hide the part it controls'],
    ['prototype-render.mjs', 'acts-nothing', 'A control that changes nothing on the page when it is clicked'],
  ],
  'try-components-in-a-playground': [
    ['playground-check.mjs', 'option-not-drawn', 'An option of a Playground control that its build drew other options of, never this one, so choosing it shows nothing new'],
    ['playground-check.mjs', 'default-not-option', 'A Playground control that opens on a value that is none of its own options'],
    ['playground-check.mjs', 'same-drawing', 'Two options of one Playground control that draw the same markup, so the code does nothing with the choice'],
  ],
};

export const USES = {
  'turn-figma-into-code': ['measure-figma-code-parity'],
  'build-from-your-documentation': ['measure-figma-code-parity'],
  'generate-in-figma-from-a-prompt': ['check-your-figma-library-rules', 'lint-your-codebase-rules'],
  'generate-in-code-from-a-prompt': ['measure-figma-code-parity'],
  'design-themes-over-your-system': ['prototype-with-your-real-components'],
};

export const NO_CHECKS = {
  'turn-code-into-figma': 'it draws in Figma only after a yes, and runs no check of its own on what it drew',
};

export const NOT_FAULTS = {
  'decisions.mjs': {
    answered: 'a kind of decision the log keeps, which the checks above read, not a finding',
    checked: 'a kind of decision the log keeps, which the checks above read, not a finding',
    debt: 'a kind of decision the log keeps, which the checks above read, not a finding',
    gap: 'a kind of decision the log keeps, which the checks above read, not a finding',
    kept: 'a kind of decision the log keeps, which the checks above read, not a finding',
    layer: 'a kind of decision the log keeps, which the checks above read, not a finding',
    signed: 'a kind of decision the log keeps, which the checks above read, not a finding',
    written: 'a kind of decision the log keeps, which the checks above read, not a finding',
  },
  'guard.mjs': {
    agent: 'who made a held edit, recorded so that session never signs it off: an author, not a finding',
    prompt: 'the hook event the guard answers when a request is submitted, not a finding',
    post: 'the hook event the guard answers after a tool ran, not a finding',
    stop: 'the hook event the guard answers when the agent stops, not a finding',
  },
  'page-check.mjs': {
    directive: 'how the markup reader files a framework directive on an element, which the check skips by design',
    slotTarget: 'how the markup reader files a slot an element fills (Svelte, web components), not a finding',
    part: 'a gap the page marks on a component it uses (data-gap), listed for the design team, not a fault',
  },
  'page-wiring.mjs': {
    link: 'an entry of what a part is wired to (its href), the list the check holds the rebuilt page to',
    form: 'an entry of what a part is wired to (its form action), the list the check holds the rebuilt page to',
    field: 'an entry of what a part is wired to (the name a field sends), the list the check holds the rebuilt page to',
    handler: 'an entry of what a part is wired to (an inline handler), the list the check holds the rebuilt page to',
    lookup: 'an entry of what a part is wired to (a selector a script looks it up by), the list the check holds the page to',
    heading: 'a heading the page said, kept so a lost one is warned about under the wiring check',
    figure: 'an image the page said, kept so a lost one is warned about under the wiring check',
    'test id': 'an entry of what a part is wired to (the test id a test finds it by), the list the check holds the page to',
  },
  'prototype-render.mjs': {
    opens: 'the record of trying a part that opens an overlay, judged into the opens-nothing, focus and Escape checks',
    field: 'the record of trying a field, judged into the field-no-typing check',
    toggle: 'the record of trying a toggle, judged into the toggle-stuck check',
    shows: 'the record of trying a disclosure control, judged into the shows-nothing check',
    acts: 'the record of clicking a control, judged into the acts-nothing check (one that threw is said as unproven, not a fault)',
  },
  'prototype-visual.mjs': {
    system: 'a limit of the system (no heading text style larger than its body text), said as a gap and never taken off the score',
  },
  'rule-checks.mjs': {
    guard: 'a proposal to hold a checkable rule as a guard for a person to say yes or no to, not a fault in the rule',
    pairing: 'the shape of the guard a rule is written as (a component never inside another), enforced by the edit check as a lesson',
    import: 'the shape of the guard a rule is written as (an import replaced), enforced by the edit check\'s imports',
    max: 'the shape of the guard a rule is written as (at most n of a component), enforced by the edit check as a lesson',
    props: 'the shape of the guard a rule is written as (a prop combination ruled out), enforced by the edit check as a lesson',
    requires: 'the shape of the guard a rule is written as (a prop or slot always given), enforced by the edit check as a lesson',
    value: 'the shape of the guard a rule is written as (a value never written), enforced by the edit check as a lesson',
  },
  'sign-off.mjs': {
    agent: 'an agent as the author or reviewer of a change, recorded so a refusal can be judged: who, not a finding',
    person: 'a person as the reviewer of a change, the sign-off the engine asks for: who, not a finding',
  },
};

export const checkId = (module, kind) => `${module}:${kind}`;

export function featureCounts() {
  return Object.fromEntries(Object.entries(FEATURE_CHECKS).map(([f, list]) => [f, list.length]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const counts = featureCounts();
  for (const [f, n] of Object.entries(counts)) console.log(`${f}: ${n} deterministic check${n === 1 ? '' : 's'}`);
  for (const [f, uses] of Object.entries(USES)) console.log(`${f}: runs the checks of ${uses.join(', ')}`);
  for (const [f, why] of Object.entries(NO_CHECKS)) console.log(`${f}: none of its own (${why})`);
  console.log(`${Object.values(counts).reduce((a, b) => a + b, 0)} checks named here, each proved by a planted fault`);
}
