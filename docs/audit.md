# Audit

How the engine checks your Figma library, lints your code and compares Figma with the code. What each part promises, and what to ask for it, is on the [features page](features.md). All pages: [technical documentation](README.md).

**On this page**

- [Check your Figma library](#check-your-figma-library-rules)
- [Lint your codebase](#lint-your-codebase-rules)
- [Compare Figma and code](#measure-figma-code-parity)
- [What a check actually is](#what-a-check-actually-is)
- [What is measured, and where it stops](#what-is-measured-and-where-it-stops)

## Check your Figma library rules

These read the Figma file for whoever keeps it, and never fail a run.

| Check | What it finds | How to turn it off |
|---|---|---|
| The Figma file itself | Values with no token, detached instances, missing auto layout or descriptions | `"figmaHygiene": false` |

### The Figma file itself

For whoever keeps the Figma file, it lists a colour, radius, padding, gap or text with no token or style, an instance detached from its component, an empty frame that draws nothing (a spacer is the auto layout's gap), a variant with no auto layout, a variant option named by its look (`Color=Blue` where a role belongs), a spacing or size token off the grid the library keeps (8px or 4px, mined from its own values), a mode spelled two ways across collections, a status colour family missing where the others are there, a colour scale step that reaches 4.5:1 in one colour and not in another at the same number, a component with no description, an instance whose layer spells its component's name another way, a property bound to a token meant for other properties, and tokens left on all scopes. Only what is drawn counts: the shapes a boolean operation merges are painted with the operation's own fill, a layer hidden with no property to show it is never seen, a mask's own colour never shows, and padding does nothing outside auto layout, so their values are left out.

Code can only match what Figma states, so the summary says first when the file is not reliable enough to compare.

The count under this part on the README is these checks and the rules below together, each listed in [What the library is checked for](#what-the-library-is-checked-for).

- Under 90% of its values bound to a token or style, or of its variants in auto layout, it is only partly reliable.
- Under 60%, a match or a difference can be chance, and the least reliable components are named.

### What the library is checked for

Each of these is a finding about the Figma file: first its own readiness, then the rules it is held to (how it builds, names, lays out and binds its components, its families built alike, its token names and layers). Each gives the same answer every time and is tested with a mistake planted on purpose.

- A fill, stroke, spacing, radius or type value in a component with no variable or style bound to it.
- A layer detached from the component instance it was.
- An empty frame in a component, which draws nothing.
- A component variant with no auto layout.
- An instance renamed to something other than its component, so an agent reading the file writes the wrong name.
- A component with no description.
- A property bound to a variable that is not scoped to that property.
- A variable offered for every property (all scopes), not scoped to the properties it is for.
- A component missing a variant for a combination of its options.
- A variant property that mixes two kinds of thing (sizes with states, how many can be picked with what the item shows), with the variants a split would make.
- A component whose variant properties multiply into far more variants than most of the system's have, with where the count comes from and what would carry each choice instead.
- An axis a family shares that takes other options than most of the family takes.
- A component of a family that starts on another option than most of the family starts on.
- A component of a family that lists its shared properties in another order than most of the family.
- A component of a family that sizes its frame another way than most of the family (hug, fill or fixed).
- A component of a family missing an interactive state most of the family answers.
- A component of a family that fits its text another way than most of the family (grows or truncates).
- A component of a family that aligns its content another way than most of the family.
- A component of a family that lets another part fill its frame than the one most of the family lets.
- A component of a family that binds other padding than most of the family binds at the same size.
- A component of a family that sets another minimum or maximum than most of the family at the same size.
- A component of a family that binds its frame's fill another way than most of the family (its own token, a shared one or none).
- A component of a family missing an annotation most of the family carries (Accessibility, Content).
- A component of a family padded or spaced in pixels at a size unlike most of the family.
- A part of a component shown or hidden another way than the rest of its family shows it.
- A property of a component that changes other parts than the same property changes across its family.
- A layer whose bound corners do not all bind one variable.
- An opacity under 1 typed in as a number instead of bound to a variable.
- A border whose weight is typed in instead of bound to a variable.
- A border that sits elsewhere on its layer than most borders sit (inside, centre or outside).
- A text style with no description saying what it is for.
- A text style no component uses.
- A text style whose description names a component that sets no text in that style.
- An instance of a component is named differently from how most of the library names it.
- Two parts side by side sit in a different order from the one most of their family uses.
- A component holds a family of components that no other component of its own family holds.
- An icon beside a label is a different size from the one most of the library puts beside that text style.
- A swap or slot property lists no components it prefers.
- A property starts on a value that most of its uses change.
- A component's words are written in a different case from the one most components use.
- A shadow changes between variants in a different way from most components.
- A hover or press shows in a different way from the one most components use.
- A component at one size has a different minimum height from most components at that size.
- A component at one size holds a different icon size from most components at that size.
- A property for one kind of content is a slot where most of that name are instance swaps, or the reverse.
- Two parts side by side are spaced by a different variable from the one most frames holding them bind.
- A component that nothing places on a page or holds inside another component.
- A component that is another component with an option that other one already takes.
- A component the code builds that no product's code uses.
- A text property that every use sets starts on words that read as real instead of placeholder words.
- A text that grows on one line and runs past four words in its uses has no ellipsis or maximum width.
- An icon-only use leaves its hidden label unset, so a screen reader has no name for the control.
- A component whose name is not written in the case most component names use.
- Two components that name the same idea with different property names, such as label and text.
- A property that offers other choices than most components give a property of that name.
- A yes/no property whose name is not written in the case most yes/no properties use.
- A boolean property that does not begin with the word most boolean properties begin with.
- A boolean property that does not end with the word most boolean properties end with.
- A text property whose name is not written in the case most text properties use.
- A text property that does not begin with the word most text properties begin with.
- A text property that does not end with the word most text properties end with.
- An instance swap property whose name is not written in the case most swap properties use.
- An instance swap property that does not begin with the word most swap properties begin with.
- An instance swap property that does not end with the word most swap properties end with.
- A slot property whose name is not written in the case most slot properties use.
- A slot property that does not begin with the word most slot properties begin with.
- A slot property that does not end with the word most slot properties end with.
- A variant property whose name is not written in the case most variant properties use.
- A variant property that does not begin with the word most variant properties begin with.
- A variant property that does not end with the word most variant properties end with.
- A variant option that is not written in the case most variant options use.
- A yes/no variant whose options are True and False where most write true and false, or the other way round.
- A layer inside a component still carrying a name Figma gave it, such as Frame 12.
- A layer whose name is not written in the case most layer names use.
- A component, a variant or a row of content inside one that is placed by hand instead of with auto layout.
- A component whose colours bind its own variables where most bind the shared ones, or the other way round.
- A component whose spacing, gaps or radii bind its own variables where most bind the shared ones, or the other way round.
- A component whose colours bind a raw colour (a primitive, `grey/900`) directly, instead of a semantic or its own variable. This one is a rule from the start, whatever most components do, until your team turns it off (`--construction colour-no-primitive no`).
- A component whose padding sits on its own frame where most put it on a layer inside, or the other way round.
- A yes/no variant that only shows or hides a layer, which a boolean property would do.
- A component with no description in Figma, or one that says nothing past its name.
- A text layer inside a component that uses no text style.
- A shadow or blur inside a component that uses no effect style.
- A hidden layer inside a component that no property ever shows.
- A boolean, text or swap property that drives no layer.
- A text layer that no text property writes, so each use edits the layer by hand.
- An icon inside a component that no swap property picks, so each use swaps it by hand.
- An icon drawn as a vector inside a component instead of an instance of an icon component.
- A layer placed absolutely, outside the auto layout flow.
- A component drawn again inside another instead of nested as an instance of it.
- A nested component that comes from another library instead of this file.
- A component that binds variables from another library instead of this file.
- A component that pins a variable mode of its own instead of following where it is placed.
- A component whose variants are built with different layer structures.
- A component with a hover or pressed state that no prototype reaction reaches.
- A swap property that lists none of the components it takes.
- A component that sits on its page outside any section.
- A component with no dev resource linking it to its code.
- A component whose top layers come in another order than most components hold them.
- A component that sits on another page than the rest of its family.
- A component built in another shape than most of its family.
- A state variant that keeps another token where the system has that state its own.
- A component that binds a token another component owns.
- A text layer coloured with a surface or background token instead of a text one.
- A component that binds a token from the base layer instead of one above it.
- A component that rounds its frame with another radius token than the rest of its family.
- A token in a shared layer that only one component binds.
- A component token that no component binds and no token points at.
- A token in a layer that skips the layer below it, points up, or points at another component's token.
- A base token that points up at a token of a layer that sits on it.
- An alias chain longer than most of the system's, or one that comes back on itself.
- A token whose name begins like another collection's names rather than its own.
- A component colour that points at a colour made for another job (a label at a background colour), in light or dark, with the one of its own job that holds the same value.
- A Figma variable alias that points at a variable no longer in the file.
- A Figma variable alias that comes back on itself in any mode, so it never reaches a value.
- A text layer over other text or an icon, or a part cut off by a clipping frame or sitting outside its parent.
- An auto-layout frame not named after the code's layout part it is laid out as.
- An auto-layout frame the code has a layout part for whose gap is bound to no spacing variable.
- A boolean, text or swap property whose name does not say which layer it drives.
- Two components built in the same shape and given the same properties.
- A token that points where its declared tier in ds-config.json does not allow.
- A nested component that keeps its own properties out of the parent's properties panel.
- A variant property with one option, which offers no choice.
- An option of a variant property that draws exactly as another of its options does.
- A part of a token name written in another case than most of the system's names use.
- A token name that uses a second word for one idea, such as pressed where most names say press.
- A token name whose size is on another scale than most sizes, such as medium where most say m.
- A set of size tokens where a larger step holds a smaller value than the step below it.
- An interactive role that lacks a state most interactive roles of the system have, such as hover.
- A state of a role with no value in a mode where the role at rest has one, such as a hover with no dark value.
- A token name whose state or size sits in another place than most names put it.
- A token name whose category word, such as color or radius, sits where most names holding it do not.
- A token name that puts a colour's state and what it is for in the other order from most names.
- A token name that puts a colour's variant and what it is for in the other order from most names.
- A spacing or radius token whose value falls between the steps of the system's own scale.
- A surface colour token with no text or icon colour beside it for what sits on it.

### How your system builds a component in Figma

Every run reads your components and writes down how they are built: how components, properties and variant options are named, whether layers have names of their own (every layer of every variant, `Frame 12` or a `Union` left as Figma named it, or a text layer Figma names after its words), auto layout everywhere (a variant's own frame, and each row of words or controls inside it placed by hand, such as a divider and its label set side by side; a chart, a map or an image's overlay is drawn freely on purpose and left out), whether a component binds its own variables or the shared ones, whether its colours bind a raw colour (a primitive) directly, a description on each. Nothing is a rule until every component follows it: each line is a rule, to fix (most follow it, or your team decided it) or to decide. It reads how each component is built inside too: every variant's layers, auto layout, what each property drives, styles, nesting and slots, and the shape each family (the buttons, the cards) is built in. The control center's Rules page lists them; each fix copies into Claude Code, and renames are made in Figma for you ([how to ask](features.md#check-your-figma-library-rules)).

It also finds a component drawn again inside another: a frame named after one of the library's components, or built with the same layers in the same order, that is not an instance of it. It looks right and takes none of the component's changes.

What it hands you for the fixes it finds:

- **A name for each layer Figma named itself.** `Frame 12` comes with a name from what it is and holds: `label` for a text, the component's name for an instance, `row`, `stack` or `content` for a frame, `chipList` for a frame of chips. It is written in the case your layers already use, never twice beside its siblings, and renamed only after your yes.
- **A description that says nothing counts as none.** One that only repeats the component's name and the words every description shares is flagged with the rest.
- **The properties a component lacks.** A text written anew in each use with no text property, an icon swapped by hand with no swap property, and a hidden layer with no boolean to show it. Each comes as a property wired to its layer, held for a sign-off because it adds to the system.

Two more things it reads of every layer, which make a rule about *which* token possible rather than only about whether there is one:

- **What each variant binds, layer by layer.** For every variant, each of its layers and the variable each field of that layer binds. A component can bind a variable everywhere and still bind the wrong one; until now the component was read as a whole, so nothing could say that a disabled button takes the default's text colour.
- **How each text layer grows and truncates.** What it resizes on, whether it ends in an ellipsis, and after how many lines. A label that truncates at one line and one that grows are different things to build.

From what each variant binds come three rules about the token itself. Like every rule here, each is what most of your components already do:

- **A state binds its own token.** A disabled button that keeps the default's text colour is flagged, but only when your system has a disabled colour for it to use.
- **A component uses its own tokens and the shared ones.** A chip that binds a button's token is flagged.
- **A text layer uses a text colour.** A label bound to a background or surface colour is flagged. `on-surface` counts as a text colour.

How your tokens are named is read from the names themselves, the way most of them are written:

- **One case.** A name part written another way, such as `text-color` where the rest is camelCase.
- **One word for one idea.** `pressed` where the system says `press`, or `bg` beside `background`.
- **One scale for sizes.** `medium` where every other size is `m`.
- **Sizes in order.** A set where `m` is larger than `l`.
- **The usual states.** An interactive role missing the hover or press most roles have. A selected and an unselected colour don't need a hover, so they're left out.
- **Parts in their usual place.** A state placed earlier in a name than most names place it, `color` at the start of a name where most names end with it, `hover/background` where most names say `background/hover`, or `negative/text` where most say `text/negative`.
- **Values on your scale.** A spacing of 18 where every other spacing and radius is a step of 4. Hairlines (1 or 2px) and pill radii are left out.
- **Something to sit on a surface.** A role with a background colour and no text or icon colour beside it.

How your tokens are layered is read from the tokens themselves, so you never have to declare it:

- **The layers come from the aliases.** A group of tokens that point at nothing is a base; one that mostly points at another sits on it. Layers can be collections of their own (Primitives, Semantic) or groups of names inside one collection (`primitives/…`, `semantic/…`).
- **A token that skips its layer is flagged.** For example, a component token pointing straight at a primitive where the rest go through a semantic token.
- **So is a long or circular alias chain.** Longer than most of your system's, or one that comes back on itself.
- **A base token never points up.** A primitive that points at a semantic token makes the layer below move with the one above.
- **A component token keeps to its own role.** `button/label` pointing at `surface/inverse` in Dark looks right until the surfaces are restyled, and the label changes with them. Every mode is read; an icon in the text colour is one colour, not one borrowed.
- **A component token never points at another component's.** `chip/bg` pointing at `card/bg` changes the chip whenever the card changes. Only names of your library's own components count, so one semantic group pointing at another is fine.
- **And a token named like another collection's.** For example, `primitives/…` sitting in Semantic.
- **Nothing is imposed.** A group of tokens that points in every direction has no clear layer, so it gets no rule.

When your code has its own names for how things are laid out, each auto-layout frame is checked against them:

- **The code's layout parts are read from its CSS.** A class named after a layout (`l-stack`, `o-cluster`, `ds-grid`) that lays out its children, with what it sets: its direction, gap, wrap and alignment.
- **Each frame is named after the part it is laid out as.** A vertical frame called `Frame 47` is the code's Stack, so the fix says to name it Stack. A row that wraps is a Cluster, and one that does not wrap is not.
- **Its gap is bound to a spacing variable.** A frame the code has a part for, with a gap typed by hand, is listed with that gap.
- **Nothing is guessed.** With no layout parts in the code, there is nothing to name a frame after, and no rule.

With the layers known, four more checks on what components bind:

- **No base token on a component.** A primitive bound directly, where the rest of your system binds a semantic or component token.
- **A family rounds its corners alike.** One button on a different radius token from the others of its size.
- **A shared token is shared.** A token in a shared layer that only one component uses belongs to that component.
- **A component's own token is used.** One that nothing binds and no token points at is left over.

### Components of one type, built the same way

The components of one type in Figma (every button, every input) are compared with each other, not only with the code.

- **States set the same way.** Disabled is a property of its own on most buttons and an option of State on a few: those few are named, with the way most of them do it.
- **One thing, one name.** `labelContent` on most buttons and `Label` on one: that one is named.
- **What most of them have.** Most inputs have a label and a required mark: one without them is listed to check.
- **Every combination built.** A variant missing from a component's grid of options, such as no `Size=m, State=press`.
- **The same options and default.** `buttonPrimary` takes sizes `l, m, s` where the other buttons take `m, s`, or starts on another size. A state axis is each component's own, so it's left out of this one.
- **The same order and sizing.** Properties listed in another order, or a frame that fills where the family hugs.
- **The same states.** A button without the press state the other buttons have.
- **Text that fits the same way.** A label that truncates where the family's grow.
- **Aligned, filled and padded alike.** Among the members of a family built from the same parts: a card centred where the others start at the top, a title that fills where the others let the body fill, padding on `space/l` where the others use `space/m` at the same size, a minimum height the others don't set, 10px of padding at size m where the others have 8px, an icon shown by a variant where the others use a yes/no property, a Size property that also changes the label's text style when on the others it changes only the padding, or a card whose fill uses a shared token when the others use a card token.

More readings of the library:

- **Annotated like its family.** A tab with no Accessibility annotation when almost every other tab has one.
- **Nested properties within reach.** A badge inside a card whose own properties don't show in the card's properties panel, when most nested components show theirs. An agent can only set what the panel shows.
- **A property that offers a choice.** A `Type` property whose one option is `Default` asks a question with one answer: remove it and keep what it draws.
- **An option that changes something.** A `State` whose `Focus` draws exactly as `Default` does, on every variant the two make: remove it, or make it draw differently. It's judged only where the capture holds everything a variant draws with, so a component with a colour no variable or style holds, a fixed text, artwork, a picture or a fixed size no variable holds is left out rather than guessed at, and a capture that doesn't record how far each layer is turned waits for a fresh read.
- **A property says what it drives.** The properties panel is all an agent sees of a component, so `showExtra` driving a layer called Dot is flagged.
- **Components no product uses.** One your code builds that no product's code uses, read from the contracts' catalog. Your control center's own pages don't count as a product.
- **Components nothing uses.** One that isn't placed on any page of your file and that no other component holds. It's for someone to check, never removed.
- **A component that repeats an option.** `buttonLarge` beside a `button` whose Size already takes `large`.
- **Two components that do one job.** Built the same and given the same properties, like `badgeInfo` and `badgeNote`. It's a pair to look at; the engine never merges them.
- **One name for one part.** The icon is called `Icon` in most components and `Glyph` in one.
- **Parts in the usual order.** One button with its label before its icon, where the other buttons put the icon first. It is checked inside a family only, so a trailing icon elsewhere is not flagged.
- **The icon that goes with a label.** An `xs` icon beside an `s/strong` label, where almost every `s/strong` label in your library has an `m` icon.
- **What a family holds.** A button holding an avatar when no other button does. It's flagged for someone to check, since some nestings are legitimate.
- **Corners, opacity and borders on variables.** A frame with two corners on another radius variable, an opacity of 40% typed in, or a border weight typed in, when most of your library uses variables for these.
- **Borders on the same side.** A border outside its layer when most borders sit inside.
- **Text styles that explain themselves.** A text style with no description when most have one, and a text style no component uses.
- **Text styles used as they say.** A description that names *Chip Labels* as an example, when no chip sets a text in that style. Only the components a description names are read, never what a layer happens to be called.
- **Swaps and slots say what goes in them.** A slot or swap property that lists no preferred components, when most do.
- **Defaults your examples use.** A button that starts disabled when every example in your file shows it enabled. Uses inside other components' examples count too.
- **Words in one case.** Tabs labelled in Title Case when most components' examples are in Sentence case.
- **What a use must fill in.** A text property every example replaces, which starts on words that read as real (`42%`) rather than a placeholder (`Label`), so a use left on it looks finished. Agents also get the list of text properties a use must set.
- **Room for long words.** A label that grows on one line with nothing to stop it, when its examples run past four words. Ending in an ellipsis or a maximum width gives it room.
- **Icon-only uses keep their name.** An icon-only button whose hidden label is left on `Label`. Those words are what a screen reader calls it.
- **Shadows change one way.** A card whose hover shows a separate shadow layer, when most cards change their own effect.
- **One size scale.** At size `s`, a component 32px tall when most are 40px, or one holding an `xl` icon at size `m` where most hold an `m` icon. With the scale written down, a new size can be built from it instead of copied.
- **Hover shown one way.** A button that shows its hover with an overlay layer when most change their own fill.
- **A slot or a swap, consistently.** An `Icon` property that is a slot in one component and an instance swap in most.
- **The gap between two parts.** An icon and a label spaced by `space/m` in one chip and by `space/xs` in most, at the same size.
- **Nothing overlaps or spills.** A label drawn over its icon, a part cut off by a frame that clips, or one sitting outside its parent, named with its layer and variant. A fault is never a style, so it is always to fix. It needs a Figma read taken since this check came in.
- **Your declared tiers.** If `ds-config.json` declares `tiers`, a token pointing where its tier may not now shows on the Rules page, not only in the audit summary.

Each is a decision for your team in Figma, and keeping it as it is, as a known exception, is always an option.

### One Rules page for Figma and the code

How your system is built, on both sides, is one page in the control center's menu, called Rules. It is the clean base an AI builds on: what is broken there gets copied into everything built next.

- **How far along each side is.** Above the filters, a card for Figma and one for the code, the Status page's own cards:
  - The share done, big, and under it one bold bar in the colour of each state: done, to decide, to fix.
  - Under the bar, a line for each state with anything left (12 decide, 4 fix), and at the card's foot how many are done (20 of 37 done).
- **One table, a row per rule.** Each row says its side (Figma or Code), how many follow it, and who owns it: Design, Engineering, or both. A rule nothing breaks says so. A rule read on both sides is two rows, each side with its own status and its own panel. On a phone, where the Source column has no room, those two say In Figma or In the code under the name.
- **Sort it your way.** Every column head sorts by it, and again for the other way round.
- **Filter by any column.** A chip for each status, with its colour, so what is to fix is one click away; beside them a list for Source and one for Area. Each says how many rules your other choices would leave, they combine, and Clear filters drops them.
- **A check that has not run says so.** A new check that reads something your last Figma scan doesn't have yet finds nothing until Figma is read again. Rather than look done, its row says **Not run**, and its panel says what it reads, with the request to read Figma again. The Figma card says **Out of date**, with a button that asks for that scan ([how it knows](collaboration.md#what-changed-since-the-last-scan)). The summary of the rules says it as well.
- **What to do first, and where.** A row opens in the side panel, with its own link to share. What to do comes first, and right under it every component or place it changes, then its status, owner and why.
- **In your pipeline.** A ready-made GitHub Action runs the check on every pull request: an error for a rule your team decided, which stops the merge, and a warning for every other rule a component does not follow. One line in your workflow adds it ([how](../cookbook/ci-and-hooks.md)).
- **A list you can read row by row.** One component or place a row, a line between rows, in columns labelled once at the top:
  - A rename shows the name now and the name it takes. A token renamed whole shows its full new name (`typography/xxxs/lineHeight`).
  - Anything else says what to do on that row, such as the scopes a variable is bound with ("Scope it to text fill").
  - Long names stay whole and break only between their `/` parts.
- **Checked where it lives.** A Figma rule has **See in Figma** under What to do: the component's node when it is one, the file when there are several. Each component in its list opens at its own node too, marked with Figma's icon. The engine never changes Figma for you: a person makes the change there. A rule about the code links to the component's page instead.
- **In Figma.** The rules above, what the file check finds (values with no token or style, detached instances, layers named unlike their component, variables used outside their scope), components of one type compared, and your tokens: named by role, described, layered where their value changes, and what each brand overrides.
- **In the code.** [How your code builds a component](#how-your-system-builds-a-component-in-the-code), and what [Lint your codebase](#lint-your-codebase-rules) finds: values written by hand, aliases to deleted tokens, invented variables, hand-built components and near copies in your products.
- **The code is never changed for you.** A code fix is handed back as a patch to apply.

To keep it out of the menu, set `controlCenter.construction` to `"unlisted"` ([all options](../reference/config.md)).

### Taking a change in Figma back

The engine only reads Figma, unless you say yes to a change: a rename, a description, the design team's to do page. Every change it writes there can be taken back.

- **Every write records what it replaced.** Once the change has run, the engine writes the way back beside it.
- **You see it before it runs.** The engine lists what the way back puts back, step by step, and runs it only after you say yes.
- **All or nothing.** If part of a change cannot be put back, the way back changes nothing and says why. A file put back halfway looks undone when it is not.
- **Its own frames are written again.** The to do page is simply drawn afresh on the next run.

The full list of options is in the reference (`--reference usage`, *--figma-edits* and *The way back from a Figma write*).

### A score for your library's rules

- **One number**, on the Rules page's Figma card: how closely your library follows the rules your team keeps, by area, with its trend.
- **How it is counted.** The rules every component already follows, out of all the rules read from Figma, rounded down. A rule still to decide, or one your team set aside, counts for nothing.
- **The code has the same number**, counted the same way ([A score for your code's health](#a-score-for-your-codes-health)).

## Lint your codebase rules

Two kinds of finding, one for each part of your code: the system's own tokens and themes, and the apps that use them.

What it finds is shown as rules too. Each check's findings become rows on the control center's Rules page, beside Figma's, so both sides of how your system is built read as one list.

### What it finds

Each of these runs today and gives the same answer every time. What is still to come is on the [features page](features.md#lint-your-codebase-rules).

- Tokens named by look (blue-500) or after a product, instead of by role.
- Aliases that point at a removed token, with the change that removed it.
- Tokens in a layer where they never change, that could live a layer up.
- What breaks only in a combination of modes, such as dark on a phone.
- What each variation of your system may change (a brand, dark mode, a density, less motion, a language, a screen size), and each token one sets outside that, with the order two that set the same token apply in.
- Brands that pin a value they should inherit from the brand they extend.
- Two components whose own rules are nearly the same.
- Tokens that give nothing: a component's token that only repeats the token it points at, everywhere, and a token used once whose name says no role, counted per component.
- Token names held to the system's own words: a mode or a short form nobody can read inside a name, and a word the team's own lists lack, offered as a proposal for them.
- How far a change to the tokens reaches before it merges: how many brand and mode combinations it moves, and whether it adds a name, moves a value every variation inherits or touches one variation's own.
- Holds the token files your team wrote to the W3C token format they are written in, each break with its file, its line and the section of the specification.
- Finds the token files your build writes that were edited by hand, each value with its line, the value the source gives and the source line to change instead.
- Flags a new use of a token you keep out of new work, with the token to write instead, while every place that used it already passes.
- Holds a token removed since your last release without being marked deprecated first, with the products that still use it and where, and a deprecation set in one mode only, taken back without a word, or given to a new token.
- A health number per area on the control center's Status page.
- Writes down the rules your code already follows and lists what breaks them, on the control center's Construction page, beside Figma's.
- Lists each story and example that still sets a value its component no longer takes, such as a size the system dropped.
- Keeps every exception honest: a reason that says something, an owner and a date, for kept differences, excused values and accepted debt.
- Holds a rule once every component follows it, so the next break fails, and gives a deprecation one release before its uses fail.
- Says which layer each finding belongs to (a rule, guidance a model read, or taste), and what is left for the reviewer.
- Names who may sign off each kind of change, from your config or your `CODEOWNERS`, and refuses anyone else.
- Holds every component to one name and one set of values for one idea, in Figma and in the code, and answers a guessed prop name with the system's.
- Finds an option of a component's prop that changes nothing, draws exactly as another of its options, or was never given its styles (a danger button that draws an ordinary one), in Vue, React, Angular and Web Components alike.
- Checks that each state uses the system's state token, in every mode, in Figma, in the code and as an agent edits.
- Names the token for each value written by hand (the exact one, else the nearest), and writes the fix for you to apply, in the code and in Figma.
- Spots a product screen or an AI edit that builds its own copy of a system component.
- Finds a component that writes its own focus trap, outside-click dismissal, placement beside its control or arrow keys where a library your project already installs gives it, with the name to use and the lines to drop.
- Reads the package you publish as a product receives it: import paths that open nothing, missing types, styles or custom elements a build would drop, a second copy of the framework, and anything only your repository has, each with the setting that fixes it.
- Draws each prototype and product page at each of your system's own breakpoints (a phone's, a tablet's and a desktop's width when it names none), in light and dark, and finds what only a browser shows: a shadow or focus ring an ancestor cuts, content past a rounded corner, one text over another, a font the browser stood in for, and the errors a page reports. Each check first finds its own fault on a planted page, or is left out of that run.
- Measures alignment on each prototype and product page as drawn: a block a few pixels off the layout grid the tokens name, the same part of each card in a row at a different height, and a panel's content off its title's edge or its close button's. Advice only, and only a near miss, never a block placed far from the grid on purpose.
- Scrolls each page with the browser's own wheel to find a list that traps the page, a scroller too small to use, and the page's end hidden under a bar fixed to the bottom.
- Reads the details that make a screen feel unfinished, on each prototype and product page, as advice: a corner inside a rounded box whose radius does not follow from the outer one, a hover look a touch screen keeps after a tap, figures that shift width as they change, a transition on every property, light and dark switched by two mechanisms at once, and a component that sets a margin on its own root.
- Counts colours and sizes written by hand, with the token to use instead, and keeps the count going down.
- Holds each `var()` fallback to its token in every mode, and names the value to write or no fallback at all, in Vue, React, Angular and Web Components alike.
- Finds classes your markup uses that nothing styles, and styles nothing uses, each with its file and line.
- Gives each product its own health report, beside the system's, from its folder and its built pages.
- Draws a product's screens from the system's components, each region marked the system's, the product's own or a stand-in, and says which screens drifted.
- Reads dates, numbers and money as part of the system: format tokens complete in every market, and code that formats by hand.
- Reads Lit, Angular and plain Web Components as it reads Vue and React: their styles, `:host` as their root, their template's parts.
- Gives your code one health number from its own rules, by area, with the change since the last build.
- Flags CSS variables and text casing the design never asked for.
- Finds a control laid over a component, a sign it is missing an option. The same one built three times is a gap in the system.
- Sorts each gap and each proposed change into local (it stays in one product) or shared (it changes what other products get), with the reason in one line. Only the shared ones wait on the person who decides.
- Checks Tailwind classes against Figma.
- Tries each patch it hands back on a copy of your code first, and holds back one that does not apply, does not fix what it was for, or breaks another check.
- Finds a media query written with a width none of your breakpoints holds, with the nearest one.
- Finds a CSS variable that comes back to itself through `var()`, which a browser drops without a word.
- Warns at a commit and stops a push, only for what the change uses: a value written by hand, a name the system does not have, or a difference in a component it uses. The rest of the system's debt never slows a commit.
- Measures what a product uses of the system from its running pages, at a desktop's and a phone's width, when its code is out of reach or to check what its build adds: the system's components on the page, and each value the system's or typed by hand, beside what its code read says.
- Hands a renamed prop or value back with its way across: the old name kept as a deprecated alias, a patch for each product and the version that removes it.
- Finds the same job built differently across products, such as a create flow, and asks whether each difference is earned.
- Drafts a proposal when two or more products work around the same thing, such as overriding a component's padding or detaching it in Figma, and keeps each rejected one with its reason.
- Offers back to its product a system component only one product uses, or one whose own code carries a product's words, with who uses it and since when, to promote, send back or keep. Every proposal, either way, asks the same four questions.
- Says how healthy your system is in sixteen questions, from Facts to Evaluation, each answered from its evidence with what changed since last time.

A control center or a Storybook build kept in your project is passed over, whatever its folder is called. Only your own code is counted.

### Each value, patch, loop, token file and behaviour check

Six of the lines above are many checks, each tested on its own with a mistake planted on purpose: the values written by hand, the patches handed back, the CSS variables that loop or borrow another job's colour, your own token files against the token format and against your last release, what each variation may change, and behaviour an installed library gives.

A colour that borrows another job's on purpose (a badge's icon drawn in the badge's own background) can be kept as it is, with the reason in your words: **Keep them as they are** on its rule in the control center. From then on it no longer counts, and it opens again once it points at something else.

- A patch handed back that does not apply to the code as it is now, held back with why.
- A patch handed back that applies but leaves what it was for in place, held back with why.
- A patch handed back that applies and fixes its finding but breaks another check on the styles it touches, held back.
- A colour written by hand where a token holds it, or one no token of the system holds.
- A padding, margin or gap written by hand where the theme names its spacing.
- A corner radius written by hand, with the token that holds it when one does.
- A font size written by hand, with the token that holds it when one does.
- A transition or animation time written by hand, with the token that holds it when one does.
- A z-index other than -1, 0 or 1 written by hand, with the layer token when one holds it.
- A shadow written out by hand, with the token that holds it when one does.
- A media query width that is none of the theme's breakpoints, with the nearest one.
- A CSS variable that comes back to itself through var(), said in the census of the file it starts in.
- A component's custom property set from one made for another job, said in the census of its file with the token of its own job that holds the same value.
- A component's custom property set from one made for another job (a label at a background colour), in the theme, a mode or its own styles, with each file and line.
- A loop of CSS variables across the theme and a mode laid over it, with each file and line.
- A var() fallback that is none of its token's values in any mode, with the value to write or no fallback at all.
- A token file that names a token or group with a character the token format keeps for references.
- A token file that uses a property the token format reserves for something else, such as an unknown $ name.
- A token file where one path is a token and a group at once, or a name is written twice.
- A token file whose reference points at no token, inside a border or a shadow too, or whose references or groups go round in a loop.
- A token in a token file with no type, a type the format lacks, or a reference to a token of another type.
- A token in a token file whose value has another shape than its type, such as a colour written as text.
- A token in a token file marked deprecated with nothing named to use instead.
- A token gone since the last release that no release said was deprecated, with the products that still use it and where.
- A deprecated token taken out before the time the team said it would be kept.
- A token marked deprecated in the file of one mode and not in the file of another.
- A token deprecated in the last release and not now, with nothing that says it is back.
- A token new since the last release that is already deprecated.
- A token only a deprecated component uses that is not marked deprecated with it.
- A place that started using a token after the team kept it out of new work, with the token to write instead.
- A token kept out of new work with no token of the system named to use instead.
- A brand, mode, density or other variation that sets a token outside what it may change, such as a density that changes a colour.
- A variation that writes a value by hand where the base points at a token and the rest of the variation does too.
- A variation that points a token at one made for another job or holding another kind of value, where the base does not.
- A variation that sets a token under a name the system does not have, one slip away from one it does.
- Two variations the stylesheet applies in the other order than the team wrote.
- A value in a token file a build writes that its source does not give, so the next build erases it.
- A component that keeps the focus inside itself on Tab by hand where a library the project installs gives it.
- A component that closes itself on a click outside by hand where a library the project installs gives it.
- A component that places a panel beside its control by hand where a library the project installs gives it.
- A component that moves the focus with the arrow keys by hand where a library the project installs gives it.
- An import path the published package or its docs name that opens no file in the package.
- An import path of a published package written in TypeScript that has no types beside it.
- A stylesheet or a custom element's registration of the published package that a product's build may drop.
- A framework the published package brings itself, so a product runs two copies of it.
- A file, a short path or a package the published package reaches for that only the system's repository has.

### How your system builds a component in the code

Every run reads your system's own component files the way it reads Figma, and writes down how they are written. Nothing is a rule until every component follows it: each line is a rule, to fix (most follow it, or your team decided it) or to decide. The rules sit on the Rules page under Code, beside Figma's, and in `contracts/construction.json`.

What it reads, as rules:

- **The framework and the files.** What a component is written in (a Vue file, a React one, a Lit or an Angular class), where its file sits (`src/components/<family>/`) and how the file is named.
- **The props.** How each kind of prop is named (a yes/no, a choice of options, a text, a number), the word a yes/no begins or ends with (`is…`, `show…`), and how an option is written (`in-progress` or `inProgress`).
- **Options that do something.** Each option of a prop has styles of its own. One left with none while most of its siblings have theirs is named with what a person gets for choosing it: the bare component, or the same as choosing nothing. One plain on purpose is left alone: Figma draws it as the bare component, or the prop's description says so ("quiet is the bare component"), in the code or in `contract.authored.json` (`propDescriptions`).
- **What says what it is for.** A comment on each component and on each prop.
- **The way to Figma.** Each component Figma has, joined to it by a Code Connect file, and each Figma property mapped to a prop or a slot.
- **Stories that still hold.** Each value a component's stories and examples set is one its prop still takes: a story's args (`args: { size: 'xs' }`) and each call of the component written in a story or examples file (`<Button size="xs" />`), its literal values only. Both ways Storybook lays a story file out are read alike: the older one, where the file's own args are its `export default` and each story is an exported object, and the factory form Storybook now recommends, where the meta comes from `preview.meta({ … })` and each story from `meta.story({ … })`. A story builds whatever it sets, so a size the system dropped keeps showing in every story that used it, and everyone who copies the story copies it. This one is a rule from the first component with stories, not a habit most follow: every break is to fix, with its file, line and story, and `--construction-check` fails on it unless your team says no.
- **States.** How each state is written, state by state: a pseudo-class (`:disabled`), a class (`.is-disabled`), a data attribute or an ARIA attribute.
- **Class names.** How a part's class is named (`button__label`, `button-label` or `label`), and a variant's (`button--large`).
- **Tokens.** Whether a component's styles use custom properties made for it (`--button-…`) or the shared tokens directly. Which way is your team's to say, so it waits for the answer.
- **Its look.** A shadow, a border colour, an opacity, the corners and the text, each written with a token rather than by hand, and whether the corners share one radius token.
- **Its own API.** Whether a component declares custom properties of its own for what may be overridden.
- **Its words.** The words a component shows when given none (a text prop's default, a slot's fallback) and the words in its stories, in the case most components use. And no words written straight into its markup, such as `<span>Close</span>` or `alt="picture"`, which nobody using the component can change or translate.

A rule your team already wrote into its linter counts as decided:

- **Read from your configs.** Your stylelint and ESLint configs, such as `vue/prop-name-casing`, `selector-class-pattern`, `color-no-hex` or `declaration-strict-value`.
- **Shown as your team's.** The rule's panel on the Rules page says where it was written (`eslint.config.js:72`) and how many findings your own linter reports for that setting, so there is one list, not two.
- **Only when it agrees.** A setting decides a rule only when it says what the rule says. One that is turned off decides nothing.
- **Your linter, run locally.** It runs from your project's own `node_modules` only, and is never installed for you.

Your linters also run for everything they report, not only the settings that decide a rule:

- **Your config as it is.** A config that only extends a preset (`next/core-web-vitals`, `plugin:vue/recommended`) is still your team's choice of rules. Each linter with a config runs on the component files and reports its findings by rule, such as `react-hooks/purity (1)`.
- **Said when it cannot run.** When your setup cannot start (a config your installed version cannot load, a plugin missing, the linter not installed), the engine says so in the linter's own words, such as `ESLint 8.57.1 could not run: TypeError: …`. It never runs another version in its place.
- **Where you see it.** Under the code's rules when you ask about them, and in `--construction-check`, as information that never fails the check. Its `--json` holds every finding with its file and line.

Beside the rules, each component's anatomy, read as deeply as Figma's:

- **Each state** and how it is written, with its file and line.
- **Its parts** with their element and class, in the order the markup writes them, and whether each is shown only on a condition.
- **Which prop changes what.** The class a prop puts on, and every declaration that class sets, on the component or on a part.
- **Each shadow** with the attributes it writes (offsets, blur, spread, colour, inset) and how it is turned off. A shadow with four attributes in Figma and three in the CSS is then a difference that can be named.
- **Borders, the radius of each corner and opacity**, with the token each uses.
- **How it wraps and sizes.** `flex-wrap`, the row gap against the column gap, the minimum width, and whether it hugs its content or fills its space.
- **The text each part sets.**
- **What only the code has.** The custom properties it declares and reads (its own API, safe to override), and those it reads from the theme.

It reads the code capture when there is one (its props come from the compiler and the Code Connect files), else the component files themselves, with each Vue or Svelte file's own styles and the stylesheets a React file imports. The engine changes no code: a component to fix is handed back as a patch to apply. Your team decides a rule the same way as Figma's ([how to ask](features.md#lint-your-codebase-rules)), and `--construction-check` fails on a decided rule a component breaks.

**In CI.** Beside those errors, a rule nobody has decided yet that components already break is a **warning**: said, never a failure, so a pipeline shows the work ahead without blocking on it. `--warnings-as-errors` fails on both, and `--json` writes the same as data for a job that posts it. The step to copy is in [the CI recipe](../cookbook/ci-and-hooks.md).

### One prop vocabulary across the system

The family rules hold a family to one name and one set of options. These hold every component to them, in Figma and in the code:

- **One idea, one name.** A button's words come through `label`, a chip's through `text`: the name most components use is the one kept, and each other is listed.
- **One word for a prop and its tokens.** Every component says `inset` while the tokens that prop turns on say `sunken`: the two are paired by use, never by a list of synonyms. It is asked in the code, and an old name kept beside the new one is said as an alias.
- **One set of values.** A size that runs S to L on most components and sm to lg on one is listed, said as another scale where it is one.
- **The catalog answers with the system's name.** Each prop carries the names an agent would guess for it. A prototype that writes `text` on a button is told the system calls it `label`, and `--query text` says the same.

### A state the others have

- **What it asks.** A button with no loading state, an upload with no error, a table with nothing for an empty one: a state its kind usually has, and this one has nowhere in its props or its rules.
- **Where usual comes from.** Most of your own components of that kind have it, or products usually need it of that kind. The line says which.
- **Your answer decides.** It is a question and never fails. Yes makes it your rule (`--construction code-state-button-loading yes`), and no keeps it from being asked again.
- **One component can be left out.** A play button never waits, so it needs no loading state: `--construction code-state-button-loading no --component PlayButton` leaves it out, and the others are still held to your answer. `yes` with the same name takes that back.
- **A yes reaches the component's page.** In your intent layer, the state is drafted under Required states on the page of each component that lacks it. Once your team approves the draft, every audit holds Figma and the code to it.

### States use the system's state tokens

- **In every mode.** A role's states (hover, pressed) are set in every mode its rest is: a hover with no dark value is listed.
- **In Figma.** A variant for a state binds that state's own token. Keeping the rest token, or a step picked by hand (`blue/700`), is listed where the state token exists.
- **In the code.** A component's `:hover`, `:active`, `:focus` or `:disabled` rule writes the system's state token where one exists. A primitive, a colour by hand or the rest token is listed with the token to write. It holds from the first component that has one, unless your team says no.
- **As an agent edits.** The edit check says the same, with the token to write, on the line it added.

### Classes nothing styles, and styles nothing uses

The checks above read what your styles *do* with the system's values, so they see a colour written by hand and miss the debt that has no styles at all. This reads your two lists of classes against each other, in both directions:

- **A class your markup puts on an element that no stylesheet styles.** Usually a style that was deleted and left the class behind. It is the oldest thing in a product and the cheapest to delete.
- **A class a stylesheet defines that no markup ever puts on.** A rule nothing can reach.

Both appear on the control center's Rules page under Code, each with its file and line. The engine deletes nothing: each one is handed back for a person to decide.

Nothing is guessed:

- A class your code builds at runtime (`` `card--${kind}` ``) is never called unused, nor are the ones a router or a transition puts on.
- An id is not a class, and a dot inside a comment, an attribute selector or a `url()` is not a class either.
- A bound class is its quoted names, never the props that decide them: `:class="{ 'error': errorState }"` puts on `error`.

### A score for your code's health

Your Figma library gets one number from the rules your team keeps. Your code now gets the same number, from its own rules, because the two checks are one idea on different material: read what the thing is built on, then say how closely it is followed.

- **One number a side**, on the Rules page's Figma and Code cards: how closely the rules are followed, across everything they read.
- **Classified by area**, so you can see which part is weakest.
- **How it is counted, in its tip.** The mark at each card's top right says what its bar counts: the rules every component already follows, out of all the rules read from that side, rounded down.
- **With its trend**: the change since the last day the page was built. Each side keeps its own history.

A rule still to decide, or one your team set aside, counts for nothing. The bar on each card still says how many rules are done, which is a different thing, so neither number stands for the other.

### In your tokens and themes

Advice on keeping the system healthy as it grows, never a failure.

| Check | What it finds | How to turn it off |
|---|---|---|
| System health | Risks as the system grows, such as tokens named after a product | `"systemHealth": false` |
| Mode combinations | What breaks only in a combination of modes, such as Dark on a phone | `modeCombinations: false` |
| What each variation may change | A brand, a mode or a density that sets a token it is not for | `"variations": false` |
| Text for agents | A description, page or comment that orders an agent about, held back from what agents are given ([how](security.md#text-written-to-steer-an-agent)) | `"plantedText": false` |

#### System health

Advice on keeping the system's own token layer healthy as it grows (`🧭 System health`), never a failure.

- Semantic tokens with no description in Figma. What a token is for is what an agent reads to pick it.
- Two components whose own rules are nearly the same.
- Colour tokens a person cannot tell apart, in every mode they share, offered as one merge each: which one stays, which would point at it, and the components the merge reaches. Two neighbouring steps of a grey scale stay apart, two colours with different jobs (white text on a button, a white surface) stay apart, a token named after a component is never the one kept over a shared one, and a token that already points at another is that one.
- Two tokens the team keeps apart on purpose are never offered as one, and the lines say how many pairs were held back. Equal is often chance, and the question that decides a merge is one: if one changed, would the other have to? When not, `--apart <a>,<b> --reason "<why>"` keeps the pair apart (a kept note, with the reason, who and when), or either variable's description in Figma names the other (`kept apart from text/primary`), and the offer never comes back while the mark holds.
- One value held by tokens of two families (a space and a type size both 16px, a radius and a padding both 8px) is said to be chance, never offered as a merge: two decisions that agree today.
- Tokens named by look (`blue-500`) rather than role, or after a product or brand (`harborNotes/accent`).
- Aliases to a removed token, with the commit that removed it.
- Tokens that give nothing, counted per component, so a system where every component writes every token again shows as it is:
  - A component's token that says `var(--x)` with the same `--x` in every block that writes it (each mode, brand and variant) only repeats that token under a second name. One that differs anywhere is a handle, and stays.
  - A token read in one place only, whose name says no role (`hero-special` rather than `hero-gap`), is one value with an official-looking name. A primitive (a colour step, a spacing step) is there to be pointed at, and is never one.
- Token names held to the system's own words for what a token is for, its category and what tells two apart (`tokenWords` in `ds-config.json`):
  - A mode inside a name (`text/dark`). A mode is switched in its collection, so the name says the role and each mode gives its value.
  - A short form nobody can read (`brdr`, `clr`). The short forms every system shares (`bg`, `fg`, `sm`, `md`) are fine.
  - A word no list has, offered as a proposal for the list, never an error, so the list grows on purpose. Only with `tokenWords` stated: a list nobody wrote is no list to hold a name to.
  - A second word for one the list has (`cta` beside `action`, `muted` beside `subtle`) is the library's own rule, one idea one name.
- A colour token the code mixes at 0%, so it never shows. A `color-mix()` gives all of the mix to the other colour, often an opacity token given to the wrong side. It is read through a stylesheet function that returns one, such as a Sass `@function`.
- The token budget, the same colour written by hand in two tokens instead of one primitive (a pair kept apart on purpose is never one group), and tokens only one component uses.
- The common set a system lacks:
  - It lists the system against the 23 components nearly every product builds with (button, link, text input, select, checkbox, radio, switch, form field, dialog, menu, tabs, table, card, alert, toast, tooltip, avatar, badge, icon, pagination, progress, skeleton, empty state).
  - Three columns: Figma, the code and the intent layer. A side the engine has nothing to read from is left out, never counted as missing.
  - It matches by meaning, not exact name: a modal is a dialog, a snackbar a toast, a TextField a text input, an IconButton a button.
  - It names each one missing on every side, and each that is on some sides only.
  - It counts the five token categories (colour, spacing, radius, elevation, typography) that have tokens, and how many values of an untokenised one the styles write by hand.
  - A gap the team leaves on purpose (`commonSet.leaveOut` in `ds-config.json`) is said as kept, with its reason, never as missing.
- Governance on paper, held against what happened:
  - It reads the team's own contribution guide, release process and changelog for the rules they state.
  - It holds each breaking change in the last five releases to those rules: a major version, a changelog entry that names it, and a migration note.
  - A breaking change is one its commit marks (`!:`, a `BREAKING CHANGE:` footer) or one the engine recorded when it published the contracts.
  - A rule the documents do not state is never checked. With no such documents, it says nothing.
  - It says when commits stop following Conventional Commits, when the guide asks for them.
  - Where the engine keeps the team's issues on GitLab, it names open issues left past the guide's own stale or duplicate limit, in days.

What a *product* does with the system is a product leaving it, so it is said under the drift check instead (`🪢 Drift from the system`), not here. Each part does what its line on the [features page](features.md) says:

- A colour mode set below a product's root, so part of the page draws in another mode.
- A product that brings in two of the system's themes, one overriding the other by load order.
- A Storybook preview stylesheet that styles a component, so the catalogue shows it right while products draw it as the code does.
- A class a product styles almost as one of the system's components, as a decision, never a drift.
- A product that has quietly left the system gets one block of its own:
  - **Stopped upgrading:** how many majors and minors it is behind the system's latest version, and, when the system's version tags give the dates, for how long, counted from the version after its own.
  - **Copied and changed:** a class in its folder that nearly copies one of the system's components, with what differs.
  - **Built its own:** a component it defines beside the system's, by the same name, by its own name before it (ShopButton), or by a known alias (Modal for a dialog). A wrapper that draws the system's component of that name, followed through its imports, is not one, and a component that only imports something else of the system's still is.
  - Each line says where it is (file and line) and is a need the system does not meet yet. Ask the product's team what it needed.
  - The version a product uses is the one its lockfile pinned (package-lock, yarn or pnpm), before the range its package.json accepts.
- The same job done differently across products:
  - It reads each product's pages and says what job each one does: a create flow, an edit form, a detail page, a list or table page, a search, a settings page, a sign-in or the navigation.
  - The job comes from the file's name or its folder's (`CreateOrder.jsx`, `orders/[id]`), else from what the page is built from (a table makes a list page).
  - It groups the pages that do the same job in two or more products and says what differs: the system components that carry it, their order, and where the main action sits.
  - Each difference is a question for the teams: is it earned? Align the products, or keep it.
  - A job kept different on purpose (`sameJobs.keep` in `ds-config.json`) is said as kept, with its reason.

A component only the code has is written to `handback/figma-to-build.md` with its props and tokens, to build it in Figma.

#### Proposals from how the system is used

What two or more products work around is the system asking for a change (`rms-design-system-engine --proposals`).

- **Overrides in the code:** a rule of a product's own that styles a system component's class or its element (`acme-button`), or an inline style on its tag, read in Vue, React, Angular and Web Components alike, their styles written in a script included. A product's own class is not one, and neither is a custom property. A product may be a folder beside the system or an app inside its repository.
- **Detaches in Figma:** a frame in a product's screen detached from a system component, read from the screens capture (`--figma-screens`).
- When the same override (one component's one property) or the same detach repeats in two or more products, it becomes a proposal: what to change, where it was seen (file and line, or the screen) and the products that use the component, which the change would reach.
- A person decides each one: `--proposal <id> --accept`, `--reject "<why>"` or `--research`, always with `--by "<who>"`. A rejection needs its reason.
- Decisions are kept in `design-system-engine-proposals.json`. A rejected proposal is said in one line with its reason, never drafted again as new.
- **The way back.** In a project with two products or more, a system component only one product uses (and that no other system component holds) is listed with that product and the date it began using it, from the history: promote it for a second product, send it back, or keep it. So is a component whose own code carries a product's name in its words, classes or keys. Accepting one sends it back to its product. A rejection keeps it in the system, its reason saying for whom. `proposals.wayBack: false` turns this part off.
- Every proposal, either way, asks the same four questions: can what it knows of one product come out of it and be passed in, is it made of the system's tokens and components alone, would a second product use it as it is, and who keeps it once it is the system's.
- The full check says in one line, under the drift check, how many are open, and in a second line how many components serve one product. The proposals are written to `handback/proposals.md`.

**The components people go around, ranked.** A component that is imported and then overridden is adopted in name only, and nothing in the adoption figure shows it. The full check joins every way of going around a component into one ranking per component: the overrides above, the detaches above, a near-copy of its styles in a product, a component a product built beside it, and a wrapper that only changes how it looks (a product's own component whose template is the system's component with a class, a style or a style block of its own, and nothing it does itself). Each component says how many of the products that use it go around it, by which of these, what they change (the properties overridden or set, what a copy differs in: Figma keeps no diff of a detach), and its trend against the run a week or more earlier, kept run by run in `gone-around-history.json`. The ranking is written to `gone-around.json` and shown under the Products page's list. It directs the system's attention to the component whose option, slot or default the products reach for most. It ranks components, never product teams: a product is named only as the place a sign was seen. `"goneAround": false` turns it off.

#### What the products ask of the system

Three lists say what the system owes its products: the [requests](collaboration.md#requests) from prototypes and pages, the [proposals](#proposals-from-how-the-system-is-used), and the lines an [adoption plan](#a-products-way-onto-the-system) answers **Ask the system**. `rms-design-system-engine --needs` gathers them, one entry a need.

- Each need says which products have it, whether it was seen in their design or their code, and in how many places.
- The need most products share comes first, then the one with the most places. Decided needs come last.
- Two lists are joined only on something the engine can name, and the entry says what it was:
  - **A value:** the same colour, spacing, corner radius, font size or duration, however it is written. 13px of padding and a 13px corner are two needs.
  - **An option:** the same property of the same component.
  - **A detach:** the same component taken apart in the screens.
  - **A token:** the same variable name.
  - **A duplicate:** your tracker says one request repeats another.
- An override joins a value only when every product that makes it sets that same value, and a request or a plan already asks for it.
- Anything else stays apart. Words that only sound alike are never joined, and nobody is asked to settle it.
- A product that has a need in too few places to ask for it is still named under it, once another product asks.
- `--need "<id>" --decide out|product|for-now|system --by "<who>"` answers a need in all three lists at once, and answers whatever joins it later. Keeping one out needs `--why`, and accepting one for now needs `--look-again <date>`.
- A decision on a request counts for its need. One on a proposal that only shares a need's value answers that proposal alone.
- Decisions are kept in `design-system-engine-requests.json`, and agents are told them. The list is written to `.design-system-engine-out/handback/needs.md`.

#### System health report

Ask how healthy your design system is and the engine answers from what it already found (`rms-design-system-engine --health`). Run the full check first: the report reads its results.

- Sixteen questions, grouped by the engine's four layers:
  - **Facts**, is the picture right: is what the engine read current, do Figma and the code agree, does each part have one name, do the styles use tokens, can one colour stand in for another at the same step.
  - **Contracts**, does the code hold: the team's own rules, accessibility in every theme, tests and stories.
  - **Intent**, is it whole and explained: the parts nearly every product builds with, each component's purpose and when to use it, releases against the team's own documents.
  - **Evaluation**, is it used: products on the system and keeping up, whether the checks are still trusted or worked around, whether an agent can learn it, whether the corrections the team makes stay fixed, and whether what agents build with it passes.
- Each answer is good, mixed or poor, with the evidence behind it, such as "9 of 12 checks pass".
- Each says what the engine did not see, such as a browser that is not installed.
- An agent can reach the system through an MCP server whose file is there, or an instruction file that names the system. The report says which of the two is missing, and which servers it could not check.
- A question with no evidence is left unanswered. It says why and names the command that would answer it, and never guesses.
- A question that waits for something you have not given, such as the Figma file or the system's own repository, says what it needs. It is counted apart from the ones the engine could answer.
- A published package leaves its tests and stories behind, so having none there is said as not seen and never rated poor. A Storybook already built beside it is read.
- Each names what only the team can tell, such as who decides what goes into the system.
- Each report is kept, so the next one says which answers got better or worse.
- An answer that went up because less was read is never called better. The report says so, and says the same when the earlier report did not keep what it read.
- The report is written to `.design-system-engine-out/system-health.md`. `--inspection` is the command's earlier name and still works.

#### A product's own health report

Ask how a product is doing and the engine answers for that product, beside the system's report (`rms-design-system-engine --health --product <name>`). It reads the product's folder and its built pages, and never runs or changes them.

- Nine questions, in the same four layers:
  - **Facts**: is it built from the system rather than beside it, do its pages read in order (one main heading, no level skipped), do its pages draw whole (below), and which other hosts does its code load from or send to.
  - **Contracts**: do its pages work for everyone (from an accessibility run on its pages), and does it test itself.
  - **Intent**: is it on the system's latest release.
  - **Evaluation**: how much a page of it loads from its own folder, and whether it measures how it is used.
- **Its pages opened in a browser.** With Chrome on the computer, each built page is opened in it too: every request to another host, and the time to the first thing drawn and to everything loaded, once on a normal network and once on a slow one (400 ms, 400 kbit/s). `--no-browser` reads the files only.
- Each answer has its evidence, what the engine did not see (what a page sends once a person signs in, how it opens in Firefox or Safari), the command that answers it, and what only the product's team can tell.
- It is written to `.design-system-engine-out/product-health-<name>.md`, and kept, so the next report says what got better or worse.

#### What only a drawn page shows

Every token and code check can pass while the page a person opens is broken in ways only a browser shows. The engine draws each prototype page (`--prototype`) and each product's built pages (`--health --product <name>`) at a phone's, a tablet's and a desktop's width, in light and in dark, and reads:

- **A shadow or a focus ring cut by an ancestor** that clips (`overflow: hidden`), with the side it is cut on. Each control is focused as the keyboard would, so its real ring is the one measured.
- **Content past a rounded corner**: a square image or fill in the corner of a box that is rounded but does not clip.
- **One text drawn over another**, from two different elements. An open tooltip covers what is under it, so it counts only when it has no ground of its own.
- **One control drawn over another**, so one of them cannot be read or pressed. A clear button inside its field, a menu, a tooltip and a bar fixed in the window are meant to lie over what is under them and are left out. So is a chip in a row that scrolls clear of the button over it.
- **A font the browser stood in for**: the family a page names, against the font Chrome says it really drew with. A font linked from a font service this computer can't reach is not judged.
- **The errors the page reports** as it draws.

It measures alignment where a slip shows, as advice that never fails a page, and says only a near miss:

- **A block off the layout grid**: the grid is read from the tokens (a `--…grid-columns` or `--…layout-columns` count and a `--…gutter`, with a margin if one is named), laid over the page's widest container held to a max-width. A block as wide as whole columns whose edge misses a column edge by more than 1.5px and less than half a gutter is said, with how far. A page whose tokens name no grid is never read against one.
- **Cards that are not level**: in a row of cards of one class and one width, a part each card holds once (by its class) that sits at a different height in each.
- **A panel's content off its edges**: in a dialog, drawer or sheet with a title, content whose left edge misses the title's by less than 12px, or whose right edge misses the close button's.
- The control center's own pages are not measured for alignment: their layout is the template's.

It also scrolls each page with Chrome's own wheel, never a script:

- **A scroll trap**: a list that keeps the wheel once it reaches its end, so the page below it cannot be reached from there.
- **A scroller too small to use**: less than two of its own lines shown, with more inside it.
- **The page's end under a fixed bar**: its last words still hidden by a bar fixed to the bottom, however far it is scrolled.

And it reads the details that make a screen feel unfinished, none of which fails a rule the engine holds elsewhere. They are advice: said under their own line, after the faults, and they never fail a page or rate a product's health.

- **A corner inside a corner** whose radius does not follow from the outer one less the gap between them (16px outside, 12px in, 4px inside), so the two curves are not one curve.
- **A hover look set outside a hover-capable media query** (`@media (hover: hover)`), which a touch screen keeps after a tap.
- **Figures that shift width as they change**: a table column, a price or a counter set in digits of unequal width, measured in the element's own font, where tabular figures would hold still.
- **A transition on every property** (`transition: all`), so a colour scheme switch or a layout change moves too.
- **Light and dark switched by two mechanisms at once**: a `prefers-color-scheme` rule beside a switch on the root (`data-theme`, a dark class), so where they disagree part of the page draws in the other mode. A scheme rule written only for a page with no switch set (`:root:not([data-theme])`) is the two working as one.
- **A component that sets a margin on its own root**: a rule of one class with a margin that is neither 0 nor auto, so the parent that lays it out cannot own the gaps between its children.

They are read on a team's pages: the control center's own pages, whose look is the template's, are not read for them.

**Each check proves itself first.** Before a page is read, every check is tried on a page planted with exactly its fault. A check that misses its own fault is said as not proved on that run, and what it found is left out rather than shown as a pass.

#### A product's screens, drawn from the system

Ask to see a product's screens built from the system and the engine redraws each built page (`rms-design-system-engine --product-screens <product>`).

- **Each region marked.** Every part of a header, a navigation or a section is the system's own component, the product's own built where the system has one, or a stand-in where the system has none.
- **Drawn in the engine's workshop.** Each screen is written as a composition in `.design-system-engine-out/workshop/<product>/`, which `--prototype <file>` draws. Nothing is written into your Storybook or the product.
- **What drifted.** Each run keeps the marks, so the next one says which screens moved: a part that was the system's and is now the product's own, a region added or gone.
- **In your own Storybook too.** Add `--stories` and each screen is also written as a story, drawn exactly as the workshop draws it, in `.design-system-engine-out/workshop/<product>/stories/`. The engine never writes into your Storybook: it says the one line to add to `stories` in `.storybook/main`, and the screens show under Product screens, beside your components.
  - Each story shows the drawn page in a frame of its own, so it imports nothing and your Storybook's styles never reach into it.
  - Written for the framework your Storybook names: Vue, React, or HTML and web components. Another framework is said plainly, and no story is written.
  - Each run writes them again, and a screen the product no longer has loses its story. Files of your own in that folder are left alone.

#### Dates, numbers and money

When your system keeps its formats as tokens, in a collection whose modes are its markets (`en-GB`, `pt-BR`, or a Market collection), they are read like any other mode:

- **In every market.** A format token with no value in one market is listed.
- **Not by hand.** Code that writes a locale (`Intl.DateTimeFormat('en-US')`, `toLocaleDateString('pt-BR')`), gives a date library a pattern (`format('DD/MM/YYYY')`) or joins a currency symbol to a number is listed with the system's format tokens. The edit check says the same as an agent writes it.
- A system with no format tokens is told nothing: there is nothing to hold the code to.

#### A product's way onto the system

Ask for an adoption plan and the engine turns what it found about a product into the steps that bring it onto the system (`rms-design-system-engine --adoption-plan <product>`). Run the full check first: it reads the product's copies, own components and version from it.

- Every finding gets one of four answers, each with who acts:
  - **Use the system's**: the system has the token or component. The product's team switches.
  - **Ask the system**: the system lacks it, such as a value used in three places with no token. The system's team answers, in Figma first and then in code. Once it has, the plan says its answer and no longer asks.
  - **Keep, with a reason**: a person decides it stays.
  - **Move up a version**: the product runs an older version.
- Values are read from the product's style files and from the styles its scripts write, such as an Angular component's or a Lit component's.
- Each item lists its places, file and line, and a size from how many places it touches (S, M or L).
- The steps put what needs no decision first, so the product's count falls at once.
- Each step ends on the engine check that goes quiet once it is done, such as the census listing no value a token says.
- The engine changes nothing in the product: the plan is written to `.design-system-engine-out/handback/adoption-<product>.md`.
- When its running pages were read (below), the plan says beside it how much of what the product sets on its pages comes from the system, and how much of what the code writes. The figure is worked out again from the reading, so it is always the one below.

#### What a running product uses

Give a product's address and the engine reads its running pages (`rms-design-system-engine --running <product>`), for a product whose code is out of reach, or to see what its build adds or drops. Write the address as `products.<name>.url` in `ds-config.json`: a test environment by preference, the live product otherwise.

- Each page is opened at a desktop's width (1280px) and a phone's (390px) in a throwaway Chrome profile, read, and closed. Nothing is changed or sent.
- **The system's components on the page**: each one drawn with the system's class or tag, counted where it shows.
- **Web components**: what is inside an open shadow root is read like the rest of the page, its components and its values. A closed one cannot be read.
- **Its values**: each colour, spacing, corner radius and font size the product sets, as one of the system's values (in any of its modes) or typed by hand. Of those typed by hand, it says how many are written on the element itself. A value the browser draws on its own, such as a button's grey, was typed by nobody and is left out.
- **What the system's components draw is counted apart**: the product wrote none of those values, so they are in neither side of its share, and using more of the system never lowers it. What the product puts inside a component, or sets on one from outside, is still the product's. An outside class on the component's own element counts as the product's too, except in a Tailwind project, where a component is written in the same classes.
- **Beside what the code says**: the components the product's code uses, and the values its styles take from the system's variables or type by hand. The share that comes from the system is given for each side. A product that sets no value of its own has no share on its pages, and the report says so.
- **What only one side shows**: a component only on the page (the build adds it, or the code that draws it was not read), or only in the code (not on these pages, or the build drops it).
- A page that does not open says so. A page that sends the browser elsewhere, such as a sign-in or another site, is left out of every figure, the values most often typed by hand included. The report says where it landed and how many pages were left out, and gives no share when none remain.
- One reading goes through 5,000 elements at most. When a page has more, the report says the reading stopped there.
- A live address is read, and said as live: a test environment is better.
- The figures are written to `.design-system-engine-out/running.json`, which the adoption plan reads.

#### Browser support

Advice on the web features your code uses, against the browsers your team supports (`🌐 Browser support`), never a failure.

- It reads the browsers your team supports from `supportedBrowsers` in `ds-config.json`, then `browserslist` in `package.json`, then `.browserslistrc`.
- Only explicit minimums are read (`chrome >= 111`, `safari 16.4`). A query like `last 2 versions` needs usage data, so the audit asks you for explicit minimums instead.
- With no targets anywhere, it says nothing. It never guesses which browsers you support.
- Each CSS, HTML or JavaScript feature a supported browser does not run is listed with its line, the first version that runs it, and how to keep it working.
- A feature you already guard is left out: inside `@supports`, after a fallback value in the same rule, or behind a check in a script.
- Old patterns the platform now replaces (`-webkit-box`, `-ms-` prefixes, `keyCode`, `document.write()`) are named with their replacement.
- The system's own code and each product's code are listed apart.
- Which browser version runs what comes from [web-features](https://github.com/web-platform-dx/web-features), the data the browser vendors keep behind Baseline. The engine keeps one pinned copy in its own cache, downloaded once and checked against its pinned hash, never put in your project.
- With the data, a feature no list of the engine's names is checked too: each CSS property, selector and at-rule, and each HTML element, the data knows. A version that changed is right the day the data says so.
- With no copy (offline before the first download) or with the data turned off (`"webFeatures": { "data": false }`), the engine's own table checks the features it lists. The line says which one it used.

#### A token in the right layer

A token belongs in the first layer where its value can change. A collection with modes (Light and Dark, a brand) is where values change with them; a token in it defined the same way in every mode (the same alias or value) never uses them, and can live in a layer without modes that aliases this one, following every mode through it. The audit says how many of a moded collection's tokens are like that, by family. Advice only: Figma's collections are your team's design.

#### A colour scale step means the same in every colour

A system with colour scales (blue 100 to 900, red 100 to 900) numbers its steps so a designer can swap one colour for another at a step and keep the look. That only holds when each step is about as light in every colour. A yellow is much lighter than a blue at the same number, so its 600 may fail as text where blue's 600 passes.

- **The scales are read from the names.** A family, then a number: `blue/600`, `Neutral 600` or `red-600`. A family needs three steps or more.
- **Each mode reads its own.** A dark mode whose scales run the other way is measured as it is.
- **A step that splits is listed.** On the system's own page surface, in each mode, a step that reaches 4.5:1 in some colours and falls under it in others, with how light each one looks (OKLCH lightness).
- **So is a swap that would break.** A text colour or a surface that points at a step today and passes, and would fall under its ratio at the same step of another colour, with the colours that break it.
- **Both are to decide, never to fix.** Even out the steps, or say in the intent layer which colours may not stand in for each other.
- **Where a colour is picked.** The control center's colour page shows each step the scales share, every colour's token at it with its contrast on the page in each mode, and each step's card says whether it reads in every colour, in none, or splits, with the colours that fall short.
- **In the health report.** "Can one colour stand in for another at the same step?" is answered from the same lists.
- A system with a single scale (a neutral grey) has nothing to compare, so the Rules page, the colour page and the health report show none of it.

#### Mode combinations

The gates check each mode on its own. When you have two collections that switch (Light and Dark, Desktop and Phone), every combination is also opened in the browser, such as Dark on a phone or Light on a desktop.

- Each token is compared with Figma's value in that combination.
- Each text and background pair the system uses is measured for contrast.

Only what is wrong together and right in each mode alone is listed, with the combination. A phone rule that sets a colour, so Dark on a phone keeps Light's, is a typical case. These show on the control center's Status page, under The system.

The collections that switch (a colour mode by media, class or attribute, a sizing mode by breakpoint) are combined, up to 64 combinations (`🎛`). Each is set at once on a page holding only the theme, and every root token is read. A token that differs from Figma's value only in that combination is listed with the combination (`Dark with Phone`), and so is a text and background pair that falls below its WCAG ratio only there. They go to the Status page under The system.

#### What each variation may change

A variation is one thing your system can be switched to: a brand, light or dark, more contrast, a density, less motion, a language, a screen size. Each has a list of the kinds of token it may set again. A token set outside that list is a question for your team. It fails no full check, and nothing is changed for you.

Ask for every list with `rms-design-system-engine --variations`:

```
What each variation may change: 2 variations read, 2 changes to settle. Each is a question for your team, and nothing was changed.
  Dark mode: may change colours, shadows, opacity and font weights (read from @media (prefers-color-scheme: dark)). It sets 3 tokens again: 3 colours.
  Compact density: may change sizes, font weights and shadows (read from [data-density="compact"]). It sets 2 tokens again: 1 size and 1 colour.
  Dark mode
    ? --acme-color-surface is #14161a, written by hand, where the base points it at --acme-grey-50 (theme.css:9). --acme-grey-900 holds that value: point it there, or keep it by hand on purpose.
  Compact density
    ? --acme-color-border is a colour, set to #cccccc (theme.css:11). May compact density change it? Add it to that list, or take it out of compact density.
  Dark mode and compact density both set --acme-color-border. Compact density applies last (theme.css:11).
```

**Where a list comes from.** What switches a variation on says what it is for: a media query, an attribute such as `data-density`, a class, a file's name, or the name of a mode in Figma.

| Variation | What it may change |
|---|---|
| A brand, or a theme with a name of its own | Anything |
| Light or dark | Colours, shadows, opacity, font weights |
| More contrast | The same, and sizes such as a border's width |
| A density | Sizes, font weights, shadows |
| Less motion | Motion, sizes, opacity |
| A language or a direction | Fonts, sizes, font weights, text |
| A screen size | Sizes, font weights, fonts, shadows, motion |

**What is asked about.**

- A token outside the list, such as a padding changed in dark.
- A value written by hand where the base points at a token, when the rest of that variation points at tokens. When a token holds the same value, it is named.
- A token pointed at one made for another job, such as a text colour at a background, or at another kind of value. A token that holds a value of its own, such as `--acme-ink`, can serve any job.
- A name the system does not have, one slip away from one it does.

**What is said as not known.** When nothing says what a variation is for, when most of what it sets is something else, or when nothing shows whether its values are meant to be by hand, it says so and lists nothing.

**Two variations on one token.** The list names the tokens both set and which one applies last, from the stylesheet's own rules. In Figma a brand applies last, since it has a value of its own for each mode. When nothing read says which is last, it says that.

**Writing a list yourself.** Put it in `ds-config.json`, by a variation's name (`dark`, `compact`, `acme`) or by what it is for (`brand`, `mode`, `contrast`, `density`, `motion`, `locale` for a language, `screen`). It replaces the one read from the system:

```json
"variations": {
  "lists": {
    "dark": { "may": ["colours", "shadows", "--acme-logo-*"], "byHand": true },
    "brand": { "never": ["--acme-color-error"] }
  },
  "order": ["brand", "mode"]
}
```

- `may` and `never` take kinds (`colours`, `shadows`, `opacity`, `sizes`, `weights`, `fonts`, `motion`, `text`, or `anything`) and token names, with `*` for any ending. A name in Figma works too.
- `byHand` says whether its values may be written by hand.
- `order` says which applies last: the last one named. A stylesheet that does otherwise is listed.
- `--variations` ends with 1 when a list or an order your team wrote is broken, so a pipeline can hold it. A list read from the system never fails.

**One token on purpose.** Keep it with its reason: `--keep --match <the token> --reason "<why>"`.

**Where it is read.** Your theme's stylesheets, each brand's own, token files with one file for each variation, and Figma's modes and brands. It works the same in Vue, React, Angular and Web Components, `:host([data-theme="dark"])` included. The questions are also on the control center's Rules page, one rule for Figma and one for the code.

#### Who owns what

Each task's panel says who owns what it is about, in an Owner line, with where that was read ("Cards team · From CODEOWNERS `/src/components/tile*/`"). The tables never say it: they say where the work is. For a component the engine reads, in order:

1. `owners` in `ds-config.json`, when a key names the component: its name, a glob (`"tile*"`) or an area. The team's own word overrides everything else.
2. Else the repository's code owners for the component's file (`CODEOWNERS`, `.github/`, `.gitlab/` or `docs/`), the last rule that matches it, as GitHub and GitLab read them. A team that changes is changed where the team already keeps it, and the next build says the new team.
3. Else `"*"` in `owners`. Nothing fits: no Owner line.

A task about a token or a layer reads `owners` alone: `{ "primitives/": "Brand team", "semantic/": "Design system team", "tileCard": "Cards team", "*": "Product teams" }`, the longest key that fits first.

- A key can be a pattern: `"tile*"` covers every tile, `"patterns/"` every pattern page.
- The owner is also who decides what waits on a person about it: a proposal, a page's drafts, a page to review again, a change held for sign-off.
- When the person who decides is not the team's name, give both: `"tileCard": { "team": "Cards team", "decides": "QA lead" }`.

See [Who decides](documentation.md#who-decides) for what the Documentation page does with it.

#### Brands, Figma against the code

For a system whose brands are in Figma (its extended collections, read with `--figma-brands`) and in the code (each brand's own stylesheet, listed in `brands.css`), the full check compares the two. The values those stylesheets give the tokens are the brand itself, so none is counted as a value written by hand. Each variable a brand sets in Figma, in each mode, is looked for in its stylesheet, under the name the code gives it:

- **A brand the code lacks:** in Figma, with no stylesheet.
- **A value it does not set:** the stylesheet leaves the variable as the system has it.
- **A value it sets otherwise:** a different colour, or a variable that points somewhere else. A colour is compared as a colour, so `#9A9A9A` and `#9a9a9a` are the same.

A mode written as a class (`:root.theme-dark`) is read as that mode, as one written as a data attribute or a media query is. Advice, never a failure. When the brands snapshot was read from the stylesheets themselves, there is no Figma side, and the check says so.

#### Brands that pin what they inherit

For a system with brands (Figma's extended collections), System health lists each value a brand sets exactly as it inherits it from the brand it extends. It changes nothing today, and pins the value: the brand no longer follows when its parent changes it. Keep each the brand must hold and remove the rest. A brand may set any variable, a component's own and ones nothing reads yet included; that is never listed. Advice, never a failure.

#### Your token files against the token format

The engine writes its own tokens in the finished W3C token format, DTCG 2025.10. A token file your team wrote, or had another tool write, is held to the same format, so one tool cannot read a value that another reads differently.

- **Which files.** Every `.tokens` and `.tokens.json` file of your code, and each JSON file in a `tokens` folder that holds `$value`. Name them yourself with `paths.tokenFiles`. The engine's own output is never read.
- **Read together.** A reference may point into another file, and the same path written as a token in one file and a group in another is a clash.
- **What it finds.** A name the format keeps for references, a reserved property used for something else, one path that is a token and a group at once, a name written twice, a reference to nothing or in a loop, a token with no type or one lost along its references, a value whose shape does not fit its type, and a deprecated token with nothing named to use instead.
- **Each finding** has its file, its line and the section of the specification it breaks, such as 8.2 for a dimension or the Color module's 4.1 for a colour.
- **Only the finished version.** A colour written as text, the draft's shape, is a finding like any other. A draft's rules are never measured.
- **Where it shows.** Every full check gives the totals as advice, `--token-files` lists each line, and the control center's Rules page lists each break for a developer. It fails no run.

#### Built token files edited by hand

A build turns your token source into files for each platform: CSS custom properties, SCSS or Less variables, JSON. When one of those files is in the repository, a fix made in it looks right until the next build writes the source's value back over it. So each built file is built again from its source, in the engine's own reading, and compared.

- **Which files.** Every file a Style Dictionary configuration writes (its `buildPath` and `destination`), and every CSS, SCSS or Less file whose first lines say it was generated, such as "Do not edit directly". Name them yourself with `paths.builtTokenFiles`. In a git repository only the files it tracks are read. The engine's own exports are left out, since the export run already refuses to write over one changed by hand.
- **The source.** Your token files (the ones above), and the source a Style Dictionary configuration reads, in DTCG or in the older shape with `value`.
- **Matched by name.** Each built value is matched to the token it was built from, whatever prefix the build put before every name: `--acme-color-brand`, `$color-brand` and `ColorBrand` all meet `color.brand`.
- **Compared as values.** `#0066FF` and `rgb(0 102 255)` are one colour, `1rem` and `16px` one size, `0.12s` and `120ms` one duration, so only a real change is a finding.
- **Each finding** has the built file, its line, the value written there, the value the source gives, and the source file and line to change instead.
- **Left alone.** A name no source token has, a value the build computed, a composite such as a typography, an alias built as an alias (the token it names is said on its own line), and a value any of the source's files gives, since a theme's file gives a mode's value.
- **Where it shows.** Every full check gives the total as advice, and `--token-files` lists each line. It fails no run. `"tokenFiles": false` leaves both out.
- **The engine's own exports.** When `--export-tokens` finds a file it wrote changed by hand since, it still writes nothing, and now names each value changed with its line and the value the export writes there.

#### A token removed without warning

A product finds out that a token is gone on its next upgrade. So your token files are compared with the ones in your last release, before the next one goes out. A token your last release had marked deprecated had its warning, and taking it out is fine.

- **What is held.**
  - A token that is gone and was never marked deprecated, with each product that still uses it, by file and line.
  - A deprecated token removed before the time your team says it is kept.
  - A token deprecated in one mode's file and not in another's.
  - A token that was deprecated and no longer is, with nothing that says so. A line in your changelog or a changeset that names it is enough, or `"$deprecated": false` on the token.
  - A new token that is already deprecated.
- **What is only offered.** When a component is deprecated, each token nothing else uses is offered for deprecation with it.
- **What passes.** A token renamed with its old name kept, one announced and then removed in time, and one that only moved to another file.
- **How long a name is kept.** Say it in `ds-config.json`, as `"deprecatedFor": "90 days"` (or `"6 months"`, `"2 releases"`, `"1 minor"`, `"1 major"`). A deprecation can say it too: "removed in 4.0.0" or "until 2027-03-01". Where nothing is said, no time is made up.
- **Your last release** is the newest version tag of your branch: `v1.2.0`, or `@acme/tokens@1.2.0` in a repository with several packages. On the release's own commit, it is the release before.
- **Which tokens.** The token files above, your system's own and never a product's. With none, the custom properties of your theme's stylesheet are read, each deprecated when a comment on its line, or alone on the line above, says so, or when its Figma description did.
- **Nothing to compare with.** With no version tag, or a file that cannot be read, it says so and never counts as passed. In a pipeline, fetch the tags and the whole history.
- **Where it shows.** A full check fails while one is held. `--token-removals` lists every one: it ends with 1 when one is held, and with 2 when not everything could be compared. Keep one that is on purpose with `--keep --match <the token> --reason "<why>"`. `"tokenRemovals": false` leaves it out of the full check.

#### A token on its way out

Marking a token deprecated warns everyone who uses it at once, so it is often put off while new screens go on using it. There is a step before that: say it is not for new work, and name the token to use instead. Every place that uses it today is fine. One added from that day on is flagged, with what to write in its place.

- **How you say it.** Write "Not for new work" and the token to use where you already write a deprecation. `@not-for-new-work` and `@use-instead` say the same.

  ```json
  "ink": { "$type": "color", "$value": "#112233", "$description": "Not for new work, use {acme.text} instead." }
  ```

  ```css
  --acme-ink: #112233; /* Not for new work, use --acme-text */
  ```

  A Figma variable says it in its description, and a group in a token file says it for every token in it.
- **What is kept.** The first run on your computer writes `design-system-engine-leaving.json`: the places that use the token that day, by product and file. Commit it. A pipeline never writes it.
- **Old and new.** A file may use the token as many times as it did. Moving a line, laying the file out again, renaming it or putting it in another folder changes nothing, and neither does moving a rule to another file of the same product. So a use taken out and another added in the same file count as one that stayed.
- **Where it looks.** Your system's own code and each product's: CSS, Sass, Less, Tailwind classes, and styles and templates in Vue, React, Angular and Web Components.
- **What an agent sees.** An edit that adds a use is answered with the token to write, and the token on its way out is never suggested, for a value, a name or a contrast fix.
- **What it could not read.** A product whose code is not on your computer, or that was not read on the first day, is named and never counted as passed. `--token-leaving --record` takes it up as it is now. It never lets in a new use it has already found.
- **Nothing to use instead.** A token that names none, or names one that is not in the system, is deprecated or is on its way out with nothing after it, is said as well.
- **Where it shows.** A full check lists new uses as advice and never fails on them. `--token-leaving` ends with 1 on a new use, and with 2 when it could not tell. Keep one that is on purpose with `--keep --match <the token> --reason "<why>"`. `"tokenLeaving": false` leaves it out of the full check.
- **The next step.** Once the token is marked deprecated, [the checks for a deprecation](#a-token-removed-without-warning) take over and its record goes.

#### The package you publish, as a product receives it

In your repository every file is there. A product gets only what the package holds, so a break between the two shows after the release, in someone else's project. Every full check lists the package as npm would pack it, publishing and running nothing, and follows what a product can import.

- **Import paths.** Each path in `exports` (or `main`, `module`, `style`), and each one your docs tell people to import, opens a file in the package.
- **Types.** In a package written in TypeScript, each path has its types beside it. `types` outside `exports` is not read once `exports` is there.
- **Styles and custom elements.** `sideEffects` tells a build what it may drop. A stylesheet, a Vue component with styles or a file that registers a custom element has to be listed there, or it can vanish from a product.
- **One framework.** Vue, React or Angular is asked of the product (`peerDependencies`), never brought along or built in, so a product never runs two copies. Lit is meant to be a dependency, and is left alone.
- **Nothing left behind.** No file the package leaves out, no short path only your build knows (`@/utils`), no package listed for development only, and no private package of the repository.

Each finding says the setting that fixes it. It is advice and fails no run, in the full check (`📦`) and on the control center's Rules page. A package marked `private` is never checked, a workspace's published packages each are, and Angular's is the folder its build writes. When the build is not there, it says so instead of passing. `"packageCheck": false` in `ds-config.json` leaves it out.

### How far a change to the tokens reaches

The same edit is cheap in one place and costly in another, and this says which before it merges.

```bash
rms-design-system-engine --change-reach [--base <ref>] [--markdown <file>]
```

- **Read twice.** The theme as it was at the base (your branch's, else the last commit) and as it is now.
- **Each combination on its own.** Every brand by every mode, and each breakpoint or media layer, is resolved with every `var()` followed to its value. A component's own block is the component's, not a variation.
- **Counted.** How many of those resolved sets have a value that moved.
- **One of three kinds**, each with what it asks for:
  - It adds, renames or removes a name every variation has to answer, or a variation itself: announce it, and give it a version.
  - It moves a value every variation inherits: test each combination it reaches.
  - It touches only the values one variation sets for itself: it goes through as usual.
- **The trend.** Each change read is kept with its kind. When most of the recent ones add, rename or remove names, it says the alias layer is unfinished, since changes keep reaching every variation.
- `--judge-change` says the same first, before the second model's answers, and `--markdown` writes it for the pull request. Counted, never asked of a model, and it never fails a run.

### In your apps' code

These run beside the gates. Most give advice and never fail a run, and each can be turned off in `ds-config.json`.

| Check | What it finds | How to turn it off |
|---|---|---|
| Instructions for AI agents | Wrong names in `AGENTS.md`, `CLAUDE.md`, `DESIGN.md`, Cursor and Copilot rules | `"steering": false` |
| Primitives written by hand | A `<span>` styled as your Text component, a flex `<div>` with the system's gap | Runs only when `primitives` is set |
| Workarounds | A control laid over a component, a sign of a missing slot or prop | `"workarounds": false` |
| Gone around | The components the products go around most, ranked: overrides, detaches, copies, their own in its place, wrappers that only change a look | `"goneAround": false` |
| Copies not recorded | A component outside the system that matches one of its own, several releases old, with nothing that says why it exists | `"unrecorded": false` |
| Tailwind | Classes that differ from Figma, and values in brackets outside the theme | `"tailwind": false` |
| Values written by hand | Every value a token should carry, with the token to use | `"census": false` (a run fails when a file's count grows) |
| A commit warns, a push refuses | What a commit or a push uses that has a finding | `--remove-hooks`, or `"hooks": false` |

#### Near copies of a component

A product that builds a component by hand, or styles a class almost like one of yours, comes back to you as a decision. Use the component, with a new option if it needs one, or add the new one to the system on purpose.

#### Copies nobody recorded

A copy can be right: a team needed something the system did not have. What costs you later is a copy nobody wrote down. The audit lists those apart from its findings (`🗂`), and the control center shows them in each product's panel and on the component's page, so you can choose for each one: record why it exists, or use the system's component instead.

- **What counts as a copy.** The name alone is never enough. A component with a system component's name also has to share at least two props and half of the shorter list, or an element that says what it is (a dialog, a tab list), or 60% of its lines, or nearly the same styles. Under another name, it has to share 70% of its lines or nearly the same styles.
- **What is left out.** A wrapper that draws the system's component, a whole copy of the system's folder ([listed with its version](#a-copy-of-the-system-inside-a-product)), tests, mocks and packages.
- **How old.** Three releases of your system, or 90 days while it has fewer than three. The age comes from the git history of the product. When the history cannot tell (no repository, or only the latest commits fetched), the copy is listed and its age is said to be not known. A copy newer than that is only counted.
- **What records one.** Any of these, and it is never listed again: a decision that names it, a request about it, or `--keep` with your reason:

```bash
rms-design-system-engine --keep --component Card --match "../shop/src/ShopCard.vue" --reason "Certified with the payment provider as it is"
```

It reads Vue, React, Angular and Web Components, asks nobody, never says who wrote a copy, and never fails a run. The full list is in `.design-system-engine-out/unrecorded.json`. `"unrecorded": { "releases": 5 }` waits for more releases, and `"unrecorded": false` turns it off.

#### Local or shared

Every gap the engine finds and every change an agent proposes is sorted into one of two kinds, with the reason in one line.

- **Local.** It stays in one product: its own screen, its own CSS, its version, its pages. Its team acts, and it waits on no one.
- **Shared.** It changes what other products get: a shared component's options or props, a token, a contract, a component in Figma. It waits on the person who decides for it, from `owners` in `ds-config.json` ([Who owns what](#who-owns-what)).

How it is judged:

| What | How |
|---|---|
| Where it lives | The system (its theme, its components and their contracts, its Figma file) or one product. One the engine cannot place counts as shared until someone says. |
| Effect on other products | How many products' code uses the component, from the usage map. |
| How hard it is to undo | A removal, a rename or a breaking change is hard. A changed value is less so. An addition is easy. |
| Ambiguity | A decision between Figma and the code, or a place the engine could not tell. |

The last three set its risk (high, medium or low), which the reason says. For example: "Shared: cardTile's size=xs is the system's: 3 products use it (Northwind, Acme shop, Acme admin); hard to undo, high risk."

Where you see it:

- **The control center's Status page.** Each task says Local or Shared beside where it is fixed, and the reason when you open it. A task whose files are all one product's is that product's.
  - A component only one side has is counted too. Only in Figma, not built yet: shared, the system's to build. Only in one product's code (the usage map): local, that product's own.
- **The intent layer's proposals.** Each Fix, Add, Move and review says which, with its reason, on the Documentation page and in `--intent-decide`. One about a component's page (or a template's, a pattern's, a foundation's) is shared. One about a product's flow or page is local.
- **The issues the engine opens.** Each issue's body has one line: "Shared: waits on Cards lead — the reason" or "Local: the product team's own — the reason". A difference in a product's own files is local: a control its screen builds by hand, or anything else whose files are all that product's (the same reading as the usage map). Any other difference is the system's. The list of open issues by the fix each needs counts them too.
- **The edit check.** After an AI edit, its message ends with whether the file is the product's own or the system's, and on whom a shared one waits.
- **A change held for sign-off.** The guard says why it is shared and who decides it.
- **A change in Figma.** `--figma-change` prints it, and the Activity page shows it, a row a change.

#### Instructions for AI agents

`AGENTS.md`, `CLAUDE.md`, `DESIGN.md`, Cursor and Copilot rules and skills are found on their own. Every component, prop value and token they name must exist, with each prop written the way the code writes it (`Tone=` where the code has `tone` is flagged). A wrong name there makes every agent that reads it build the wrong thing.

A file that only says what not to use is noted too. Saying that the design system is installed and its components are the ones to use is what moves agents onto it.

#### Components built from scratch

A component built from scratch copies none of your system's styles, so nothing that compares values sees it. The engine reads what the markup says the element is for instead, the way a browser and a screen reader read it:

- **A table of divs** (`role="table"` or `grid`), **a search field** (`type="search"`, `role="search"`), **tabs** (`role="tablist"`), **a dialog**, **a switch**, **a menu**, **a list to choose from**, **a group of options**, **a progress bar**, **a tooltip**, **pagination** and **a breadcrumb** (by their `aria-label`), **a disclosure** (`<details>`).
- **Only when your system has a component for it.** It is found by its name (DataTable, SearchBar, Tabs), the whole and never one of its parts (Tabs, not Tab).
- **Each finding says what it read**, so nobody has to trust a guess: "`<div>` builds a table by hand (read from `role="table"`), and the system's DataTable is for that".
- **Only raw HTML.** A component's tag is the system already, and your system's own component files are never flagged.
- **Where you see it.** The edit check, on the lines an edit adds, and every check that runs it (the git hooks, `--edit-check`, a prototype's check).

#### Behaviour an installed library already gives

Keyboard and focus code written by hand is where accessibility faults come from, and the tested version is often already in your project. The engine reads each component's own code for four behaviours and the libraries your `package.json` lists:

- **What it reads.** Tab kept inside a panel, a listener on the document that closes the component on a click outside, a panel placed from its control's box, and arrow keys moving the focus through a list.
- **Only what you have.** A library counts only when your `package.json` lists it and its installed copy exports the name that gives the behaviour. The engine never proposes adding a library.
- **Only for its framework.** A Vue library for a Vue component, an Angular one for Angular, a library with no framework for any: Vue, React, Angular, Lit and plain custom elements are read alike.
- **Each finding** names the library, the name to use, and the lines the component would drop: "menuButton closes itself on a click outside (lines 5 to 7), and the project installs @vueuse/core, whose onClickOutside does it".
- **A component that already imports** a library that gives the behaviour says nothing.
- **Advice, never a failure.** It shows in every full check (`🧰`), on the control center's Rules page as a change to make, and in the edit check on the lines an edit adds, where a push never refuses it.
- **Or keep its own.** A component may have its reason: Keep its own code on the Rules page, or `--keep --component <name> --match "<what it does>" --reason "<why>"`, keeps it on purpose with the reason in the person's own words, and the advice leaves it out from then on (`✋`).

#### Primitives written by hand

Once the library owner declares which styling means which component (`primitives` in `ds-config.json`), the engine spots it written by hand. A `<span>` given the body text style and the secondary colour is `<Text size="medium" color="secondary">`, and a flex `<div>` with the system's gap is its `Stack`. No token check sees these, since their values are the system's own. The audit lists each one, the edit check hands it back when an AI adds one, and `llms.txt` gives generators the table.

#### The names your agents actually invent

The catalog rejects names by meaning: a system whose values are `error` and `warn` tells an agent that `danger` means `error`. That catches what a reasonable agent would guess.

It does not catch what *your* agents guessed. `--check-ui` already knows them — every time it says `"Pill" is not in the catalog (did you mean Chip?)`, an agent invented a name and the check knew the right one. Those are now kept (`.design-system-engine-out/invented.json`, local and cumulative) and fed back into the catalog, so the next agent reads them beside the real values instead of finding out after writing the page. A name invented once will be invented again, by the same model reading the same documentation.

Only inventions the check could correct go into the catalog: an entry that cannot say what to write instead would send an agent nowhere. The rest are still counted, because knowing a name gets invented is worth something on its own.

The same names are written into each component's contract (`invented`, with the right name and how often) and beside the component in `llms.txt` ("agents here wrote: prop showFooters → showFooter"), so an agent reads them whichever file it opens. They come from both checks, `--check-ui` and the check of pages written as code, props, values and events alike.

#### Workarounds around a component

A screen that lays its own control over a component (a clear button over a text field, actions over a list row) is doing what the component cannot. It is reported to the design system as a missing slot or prop, not as the screen's mistake.

**Once is an oddity; three times is a gap.** When the same thing is built by hand around the same component in more than one file, the run says so separately: that is a piece the design system does not have, and documentation does not fix it — the component does. Prototypes count alongside product screens, because an agent drawing a page meets what a component lacks before any product does. The list is also written to `.design-system-engine-out/missing-apis.json`, for whoever owns the component.

#### Tailwind

- Each component's own classes are compared with what Figma states for it (`h-9` against a 36px height, `px-3 py-2` against its padding tokens), and a difference names the class to write. What is compared:
  - height, padding, corner, gap, and the fill, text and border colours;
  - text size, weight and line height, and border width;
  - shadow, from Figma's effects, and motion: a hover that Figma animates needs `transition` with its duration and easing.
- **Each variant on its own.** The classes each option writes are read (`cva` and `tailwind-variants`, a map of option to classes, a conditional on the prop), so Figma's Large is compared with the Large classes, not with every class in the file.
- **Each state.** `hover:`, `active:`, `focus-visible:`, `disabled:` and `aria-`/`data-` classes are compared with the colour Figma binds in that state. A state Figma draws differently with no class for it is named, with the class to add.
- **Each mode.** In dark mode (or a brand), each colour is checked as the theme's override block or a `dark:` class draws it, against the value Figma gives that variable in the mode.
- **Tailwind v3 too.** A `tailwind.config` theme (and its `extend`) is read as text, never run, so its colours, spacing, corners, type, shadows and durations name the utility to write, as a v4 `@theme` does.
- **A variable's shorthand reads as its utility.** `p-(--spacing-xl)` draws what `p-xl` draws, so it is compared as `p-xl`. A variable outside the utility's namespace (`w-(--card-width)`) is kept as written, and is never a literal value.
- A class with a value in brackets (`rounded-[4px]`, `bg-[#b42318]`) steps outside the theme. When your `@theme` has the same value, it names the utility to write. Otherwise it says the value is not in the design system.
- `--init` sees a Tailwind theme and sets `"namingConvention": { "preset": "tailwind" }`. Figma's token names are then matched to the theme's own (`surface/base/color` to `--color-surface-base`), and a theme variable used through its utility counts as used.
- The first capture also reads a CSS whose variables all start with one word (`--acme-…`), and Figma folders that only group (`Edge/edge-calm` is `--acme-edge-calm`). It sets `prefix` and `dropRestatedFolders` in `namingConvention`. A folder the name does not say again is kept, so `Chip/Mint/chip-ink` is never read as `--acme-chip-ink`.
- Figma's Code Connect files are read in both of their forms. In the newer one, a file may give the selected instance a name, choose a value from two properties, and write one example for loading and another for the component: each Figma property is still paired with the prop it fills.
- React, Lit, Angular and Vue components are drawn with the props their Code Connect files give Figma's, in the code's own words (Style=Primary as kind="primary"), and a property the code does not take is not handed to it.
- A prop's values are read from the file's own types and constants, a list written once and used by name included.

#### shadcn/ui

A shadcn/ui system is read as its own kind of React, from its `components.json`:

- **Its components are its ui folder.** The folder `components.json` names (through your `@/` alias in `tsconfig.json`) holds the components, each file named in kebab case and read by the name it exports: `dropdown-menu.tsx` is `DropdownMenu`.
- **A registry is read from its `registry.json`.** A project that publishes a shadcn registry keeps its library in the folder its `registry:ui` items list. That folder is read, not the ui folder `components.json` names, which holds only what its own site installed.
- **Its slots name its parts.** A component says what it is in `data-slot`, and each element's slot is its name: `menu-content` is a part of `menu`, the family a file is named for. Tailwind's utilities (`flex-1`, `bg-border`) are never read as a part. A component built with Base UI's `useRender` passes its slot in its props (`"data-slot": "badge"`) and is read the same way.
- **Its variants are its props.** A component that takes `VariantProps<typeof buttonVariants>` has a prop for each axis of that `cva` call, with its options and the default `cva` gives it. `tailwind-variants`' `tv` is read the same way. Figma's variants are then compared with these props like any other.
- **`asChild` is composition.** A component that hands its element to its child (Radix's `Slot`) takes `asChild`, said as a yes/no prop and never drawn on its own, since it needs a child to draw.
- **Radix's and Base UI's states are drawn too.** A component that renders a primitive's `Root`, passes its props on (`{...props}`) and styles a state the library sets takes the prop it is set from. Radix's (`data-[state=checked]:bg-primary`, or shadcn 4's `data-checked:`): `checked`, `pressed` (`data-state="on"`), `open`, and `disabled` for `data-[disabled]`. Base UI's, the library of shadcn's default base-nova style, with attributes of its own: `checked` (`data-checked`, `data-unchecked`, `data-indeterminate`), `pressed` (`data-pressed`), `open`, `disabled` and `readOnly` (`data-readonly`), on a `Root` or a primitive used whole, like its toggle. A class written for Radix's `data-state` in a Base UI component is no state, since Base UI never sets it. Each is drawn as a case of its own, so its look is compared with Figma's Checked or Pressed variant. In the default case it is left to the library, so a switch still switches.
- **On its control center page too.** The page carries the Tailwind your build compiles, so each component looks as it ships there. Tailwind's reset (its preflight and your own base rules) applies only where components are drawn, never to the guide around them. A component is known by its `data-slot` (`data-slot="switch"`), since its classes are Tailwind's. Any Tailwind system whose theme file is Tailwind's entry (`@import "tailwindcss"`) gets the same.
- **Drawn as it ships.** With React and Vite installed, the components are drawn by your own Vite config, so its alias and its Tailwind plugin compile the classes and Radix runs: a switch switches, and its `data-[state=checked]` classes follow.

#### Lit, Angular, Svelte and Web Components

A component written as a class is read the way a Vue or React one is, into the same props, slots and events. This is
the engine's one reading of a component, not the lint's own: what it finds here is what parity, the accessibility
check, the control center, the playground, Code Connect drafts, contracts and stories all work from.

- **Known by its imports.** A class that extends `LitElement`, or carries `@Component` from `@angular/core`, is a component, whatever its file is called. A spec or a story file is never one. An Angular service is not either.
- **Named by its file.** `acme-button.ts` is `acme-button`, and `badge.component.ts` is `badge`. An Angular app's root component (`app.ts`, `app.component.ts`) is the app, never one of its system's components.
- **What it takes.** Lit's reactive properties, decorated (`@property() tone = 'primary'`) or listed in `static properties`, with the defaults its constructor gives. Angular's inputs, decorated (`@Input()`, with an alias, `required`, a getter or a setter) or signals (`input()`, `input.required()`, `model()`). A union of strings (`'s' | 'm' | 'l'`) gives a prop's options, even one a formatter wrapped over several lines.
- **What it inherits.** The props and events of the class it extends, when that class is your own (imported from `./…`), up to three classes up. A prop the component declares itself wins.
- **What it keeps to itself.** Lit's internal state (`@state()`, `state: true`) is no prop, as a Vue component's data is not.
- **What it sends.** Lit's events (`new CustomEvent('acme-press')`, or a base class's `this.emit('acme-press')`), and those its doc comment names (`@event`, `@fires`). Angular's outputs (`@Output()`, `output()`), and a model's own `<name>Change`.
- **What it holds.** Lit's `<slot>`, and those its doc comment names (`@slot`). Angular's `<ng-content>`, named by the attribute its `select` asks for (`[icon]`, `[slot=icon]`), else its class (`.icon`). What a select rules out (`:not(…)`) never names it. An Angular template in its own file (`templateUrl`) is read too.
- **Its class.** An Angular component's `host` class, else the first class its template's first element carries, a `<slot>` aside. Lit's `classMap({ menu: true, … })` gives the class it always sets. A class written with `${…}` is a modifier, never the component's name.
- **Used by its tag.** A component another one puts in its template as a custom element (`<acme-icon-button>`) counts as used.
- **The code first, a generated file for the rest.** A Custom Elements Manifest or a docgen report (`react-docgen`, `vue-docgen-api`) is written from the code, and goes out of date when the code changes.
  - What a component takes comes from its code: each prop, its default, its options, its type, whether it is required, and its slots.
  - The generated file fills what the code does not say: descriptions, events, and a component whose source is not in the repository.
  - Each place the two disagree is listed, with both values and the file to generate again. The prop check, the contracts and the code capture all say it. It never fails a run.
  - What the code could not be read for (a mixin, a base class or a type from another file) is kept from the generated file, and the run says why.
  - A default its own type cannot hold (a yes or no whose default is a word) is listed too.
- **A Web Component with no library.** A class of the platform's own elements (`extends HTMLElement`) that `customElements.define` names is a component too. Its props are the attributes it watches (`observedAttributes`), a yes or no where its accessor asks `hasAttribute`, and its public accessors. Its events, its slots and its tag are read as Lit's are, from what it writes into itself (`innerHTML`). It is drawn the way Lit's are, by your own Vite with no Lit needed, each watched attribute set by its own name, its class found by its tag where it exports none.
- **In the codebase rules too.** A Lit component's styles are read where it keeps them, in its own file or in the module it imports them from (`./button.styles.js`). An Angular component's are read from its `styles` and from the files its `styleUrl` or `styleUrls` name, a `.css` its build compiles read from the `.scss` of the same name. A Web Component written without a library has its styles read from the `<style>` in the template it writes into its shadow root (`template.innerHTML`), where they stand. One with no styles at all is said to have none, since the page it sits in styles it. Where the styles reach the component's own element through `:host`, that element is the root: `:host([disabled])` and `:host(:hover)` are its states, `::slotted()` reaches inside it, and `::ng-deep` is looked through. Its parts are read from its template only, so the code around it is never taken for elements.
- **Proven on real code.** A public Lit library of 58 components and a public Angular library of 77 were read this way: 42 and 67 of them with their class (the rest draw no element of their own), with their options, defaults, descriptions, events and slots.
- **The codebase rules proven too.** On the same Lit library, 54 of its 58 components are read with their parts and states (42 before, with none of their states), and on Angular Material's buttons, chips, checkbox and slide toggle, 8 of 11 have their states (none before). On a public set of seven plain Web Components, written without a library, 6 have their root and states (`:host([checked])`, `:host([disabled])`, none before), and the seventh is said to have no styles of its own.
- **Lit drawn as it ships.** With Lit and Vite installed, each Lit component is drawn by your own Vite in a real browser, in each of its cases, each value set as a property as Lit reads it. Its tag is the one it defines, or the one a file beside it registers. The accessibility check and the browser measurements read through its shadow root.
- **On the control center too.** Each case is kept as a declarative shadow root, with the styles Lit adopted inside it, so the page shows it as Lit drew it without running Lit. `controlCenter.renderLit: false` leaves them undrawn.
- **Your own build only.** A Lit library built without Vite (with Rollup or the web dev server alone) is said so, and its components get the checks that read code.
- **Angular compiled by your own compiler.** With Angular installed, its compiler (`@angular/compiler-cli`, the one `ng build` runs) compiles each Angular component ahead of time, with your own tsconfig, its template and its stylesheets inside it. A stylesheet in Sass is compiled by your own Sass, as your builder does. What the compiler refuses (a template naming what the component lacks) is said with its own error.
- **Angular drawn as it ships.** Your own Vite (yours, or the one `@angular/build` installs) serves the compiled components, and your own Angular draws each in each of its cases, on the element its selector names. Each value is set as an input by the name a template uses (an alias among them), what a person puts in it is projected into its `<ng-content>`, and a library that ships partly compiled (Angular Material) is finished by your own `@angular/compiler`. No zone.js is needed from Angular 18 on, and before that your own zone.js runs. The accessibility check and the browser measurements read it drawn.
- **On the control center too.** Each case is kept as Angular drew it, with the styles Angular scoped to it and a library's own styles beside it. `controlCenter.renderAngular: false` leaves them undrawn.
- **Proven on a real app.** An app the Angular CLI made (Angular 22, SCSS, no zone.js) with Angular Material had all three of its components drawn in all ten of their cases: Material's buttons and slide toggle among them, its theme and its styles kept.
- **Svelte drawn as it ships.** With Svelte, its plugin for Vite (`@sveltejs/vite-plugin-svelte`) and Vite installed, each Svelte component is built by your own Svelte and drawn in a real browser, in each of its cases. Svelte 5 mounts it and Svelte 3 and 4 make it, as each of them does, and what a person puts in it goes in as its content. Your `svelte.config.js` is read by your own plugin, as it always is. A SvelteKit app's own Vite config starts its router, so it is left out, and `$lib` points at `src/lib`. The accessibility check and the browser measurements read it drawn.
- **Svelte 5's props.** What `$props()` is taken apart into is its props, with their defaults (`let { size = 'm' } = $props()`), and the content it renders (`{@render children()}`, a named snippet) is what it holds. Svelte 3 and 4's `export let` are read as before. A Svelte file's props are read from its script only, so a selector in its styles (`[aria-pressed='true']`) is never a default.
- **On the control center too.** Each case is kept as Svelte drew it, with the styles Svelte scoped to it. `controlCenter.renderSvelte: false` leaves them undrawn.
- **Every case can draw.** A prop a component requires (`input.required()`) is given in every case, never only in its own, since without it the component refuses to draw. This holds for every framework.

#### A component made of named parts

Many systems export one name that holds its parts (`Foldout.Root`, `Foldout.Item`) and cannot be drawn by that
name alone. It is read part by part, in Vue, React, Angular, Lit and plain Web Components.

- **Found as your code puts it together.** An object of parts (`{ Root, Item }`), a folder handed on under one name (`export * as Foldout`), parts hung on the component (`Card.Header = …`), an Angular list its products import, and elements of their own (`acme-foldout`, `acme-foldout-item`) that an example puts inside one another.
- **Each part with its own props.** The contract, the catalog, `llms.txt` and the page check give each part its props, its events, its slots and the call as it is written. The outer name takes nothing unless it draws something itself.
- **What goes inside what comes from your own examples.** A story, an example or a docs page that shows a part inside another is named with its file and line. A part no example shows is said to have none: ask, never guess.
- **Written alone, it is an error.** A page or a prototype that places `<Foldout>` where that name draws nothing is told which parts to write.
- **Counted once.** `<Foldout.Root>` with its items is one use of Foldout, and how many of each part a product places is listed beside it.
- **On the control center.** The component's page shows the code that puts its parts together, and says that its parts take the props.

#### Values written by hand

The census (`🧮`) counts each colour, spacing, radius, font size, duration, layer and shadow a token should carry, with the token to use when one has that value, the files that guess most first. `rms-design-system-engine --census` lists each one and keeps the count, so it only falls. A file with more than before fails the run.

- **The token for each one.** A colour no token holds is named with the nearest colour token by how it looks, with how far it is. Past a small difference, the system has no colour near it, and it says so. A semantic token is named before a primitive that holds the same value.
- **A fix, when you ask.** `rms-design-system-engine --census --fix` writes a patch that puts each exact token where its value was. You apply it, and the engine changes nothing itself. A nearest one is named and left for you to choose.
- **In Figma too.** The Figma file's hygiene report names the variable for each fill, stroke, radius, gap, padding side and border that has none, and writes the bindings for the exact ones. Only a variable whose Figma scopes allow that field is offered, so a padding is never offered a width variable. Where two layers of a variant share a name, each binding names the node it was read on, so it never lands on the other. `--figma-change` takes them, behind its sign-off. Refresh Figma once for the capture to keep each node.
- **The whole library at once.** `--figma-binds` gathers every component's exact bindings into one list. You say yes once, and one run binds them all, with a way back.
- **Layers you keep out.** A layer named with a leading `_` or `.` (a logo, an illustration) is left out of the value check, with all it holds.
- **Fallbacks held to their tokens.** A `var(--text-strong, #333)` shows `#333` exactly where the theme did not load (a shadow root it does not reach, an embed). The census reads each fallback against its token in every mode, in style files and in the styles a Vue, React, Angular or Web Component writes in its code, and names the file, the line and the token's values. It proposes the token's value, or no fallback at all. It is advice, outside the count.
- **The semantic token first.** Where a semantic token and a primitive hold the same value, the census, the edit check and the fixes all name the semantic one first.
- **Media query widths.** A width a media query is written with (`min-width`, `max-width`, a range) that is none of the theme's breakpoints is a finding, with the nearest one. CSS cannot use a variable in a media query, so a width equal to a breakpoint, or a pixel below it (the `max-width` that meets its `min-width`), is the system's own and no finding. A system that names no breakpoints gets none. The edit check says the same on the line an agent adds.
- **A CSS variable that comes back to itself.** A custom property written with another (`--a: var(--b)`) whose chain comes back to it, in `:root` or a mode laid over it, is a finding with each file and line of the loop. A browser drops every property in such a loop, so what they style falls back without a word. The edit check says the same when an agent's edit closes a loop, with the theme's own variables.

#### A commit warns, a push refuses

`--install-hooks` also adds git hooks to the project, and so does `--init` in a repository people share (one with a remote or a second author). A repository one person works in alone gets them on the first run after it is shared ([Working alone](setup.md#working-alone)). Two check what your change uses: `pre-commit` and `pre-push`. Three build your local control center again after a change: `post-commit`, `post-merge` and `post-rewrite` ([Built again after each commit](collaboration.md#see-a-change-in-seconds)).

- **A commit warns.** It lists what the commit adds that has a finding, and always goes ahead.
- **A push refuses.** While one of those findings is left, the push stops with the list. Fix them and push again.
- **A push refuses a file the checks have not seen as it is now.** The accessibility and rendered-page checks open a browser, so no hook can run them for you: a push reads what the last run left behind. Each of those checks now writes down which files it read and what was in them as it passed, and a push that sends one of those files changed since is held until the check has seen it. Only a file one of those checks reads is held this way, it is the content that is held and not the file's name or date, and a check that has never run holds nothing — so a project that has not started is never stopped by a record it has had no chance to write.
- **Only what the change uses.** The lines the commit or push adds, read against what they replace. The rest of the system's differences never stop either one.
- **What counts.** What the edit check finds on those lines: a value written by hand, a token declared nowhere, a prop a component does not take. And a difference the last full audit found in a component or token those lines use.
- **What never counts.** A difference you accepted as debt, one you keep on purpose, or one that is Figma's work alone.
- **A finding marked wrong** (`--wrong`) is shown, but never stops a push.
- **Nothing slow.** The two checks never open a browser or reach the network. They read the audit's findings as the last full run left them, so run the audit again once a change fixes one.
- **Your own hooks stay yours.** The hooks go in `.git/hooks`, never committed. When the project already has a hook of the same name (its own `pre-commit`, `post-commit`, …), or keeps its hooks in a committed folder, the engine changes nothing and prints the one line to add there.
- `--remove-hooks`, or `"hooks": false` in `ds-config.json`, turns them off with the others.


### A copy of the system inside a product

Some teams copy the system's components into their own repository at a release and import from the copy. Read as it is, a copy passes for the system. So each file of it is held to the same file of the system at the release the product pinned (`--prototype --pin`), else the copy's own `release`.

- **The same** as the release: nothing to do.
- **From an older release:** bring the copy up to the release.
- **From a later release:** content a newer release already has, named. Move the pin to that release rather than ask the system for it.
- **Changed in the copy:** content the system never had. A fix made there, an accessibility one most of all, reaches no other product, and is lost when the product is built from the system. Each one is listed by the commit that made it, as one request for the system to take or refuse.
- **Missing from the copy**, or **only in the copy**, said too.

`rms-design-system-engine --prototype --copies` checks every copy.

- **The patch that brings the copy to its release.** The files from an older release and the ones missing from the copy are handed back as one patch (`.design-system-engine-out/handback/copy-<copy>.diff`), applied in the product with `git apply`. The changes made inside the copy are never in it: they are requests.
- **Read in a moment.** Files are compared by their git object ids, and what each was found to be is kept by its content, so the next check reads again only what changed. A page that imports from a copy is held to the system's component it copies.

```json
"copies": [{ "dir": "../acme-shop/src/library", "from": "components" }]
```

## Measure Figma-code parity

Every run compares your code with Figma and reports in plain words, through 25 checks called gates. To run just one, see [Compare Figma and code](features.md#measure-figma-code-parity) on the Commands page.

The engine reads what your design system defines in Figma, its tokens and each component's parts, states and options. Then it checks your code against it, value by value and in a real browser. It is not a screenshot comparison.

### The gates

| # | Gate | What it looks at |
|---|---|---|
| 1 | Data is up to date | You are comparing with today's Figma, not an old copy |
| 2 | Figma frame unchanged | The design still looks like the version you approved |
| 3 | Token values match Figma | Colours, sizes and fonts, in every mode |
| 4 | Tokens used in screens exist | Nothing a screen uses is missing from the code |
| 5 | Every mode is covered | Things that should change between modes really do |
| 6 | Exception lists are valid | Your "ignore this" notes still point at real things |
| 7 | No invented CSS variables | Every variable in the code comes from a Figma token, under that token's name |
| 8 | Docs tell the truth | Your docs mention only things that exist |
| 9 | No invented text casing | No forced UPPERCASE the design did not ask for |
| 10 | No hand-built DS components | Screens use the real component, and no product draws its own copy of one |
| 11 | Clean CSS | Nothing unused, nothing that contradicts Figma |
| 12 | Nested components keep their styles | One component's look does not leak into another |
| 13 | Structure matches | Heights, spacing, corners, widths and alignment, measured in a browser at each breakpoint and colour mode |
| 14 | All states are built | Hover, disabled, selected and the rest, in every mode |
| 15 | Component props match Figma | The same names, defaults and choices, written one way across the system |
| 16 | Sub-components match Figma | The parts inside a component are the right ones |
| 17 | Templates compose the right components | Each page is built from what Figma shows |
| 18 | Markup matches | Classes, icons and every control the design shows |
| 19 | Required pieces are in place | Icon slots, component slots and form fields |
| 20 | Icons match Figma | From the shared set, drawn the same way |
| 21 | Transitions match | Durations and easing |
| 22 | Motion matches | When your design defines it |
| 23 | Shadows match | When your design defines them |
| 24 | Renders correctly in a browser | Checked on the real page, not only in the code, every text style and mode included |
| 25 | What this audit actually checked | Which components and states were covered, and which were skipped |

### What it compares

- **Tokens.** Colours, sizes, fonts, shadows and durations, in every mode (Light and Dark, Desktop and Phone).
- **Components.** Props, defaults and options, every state (hover, focus, pressed, disabled, selected), heights, spacing, corners and markup.
  - A prop's options come from a union of strings (`'s' | 'm' | 'l'`, even one a formatter wrapped over several lines), or from a Vue validator that takes one of a list (`validator: (v) => ['s', 'm'].includes(v)`).
  - Code written inside a string, and a type nested inside a prop's own type (`onPick: (item: { id: string }) => void`), are never read as props.
- **Slots.** A Figma slot is paired with the code's slot of the same word (Figma's slotBody is the code's sheet-body), and an on/off that shows it with the slot being filled. When each side has one slot named otherwise, they are paired and the name difference is said.
- **Icons.** From the shared set, drawn the same way as in Figma, whether the code keeps them in one sprite or as one SVG file each (Figma's icons matched to the files by Code Connect's links).
- **Motion and effects.** How each component moves, and what it draws beyond its colours (both below).
- **Product screens.** Where each product puts each component (below).
- **Against one Figma file.** Each run compares with the file `figmaFileKey` names, and says first when agents' rules, a contract or the intent layer name another one for the system ([One Figma file for the system](setup.md#one-figma-file-for-the-system)).

- **Parts.** Each part of a component is paired with the element that draws it, and measured on its own element.
  - Paired by its name (Label with `.btn__label`).
  - Or by the Figma layer's own id, written on the element (`data-figma-node="12:34"`), for a part whose class says nothing of its name.
  - Or, for a part that is another component (an icon), by that component's class, when the file puts it on one element only.
  - Its gap and padding are compared with the frame of that name in Figma, and its text with the text style Figma sets that layer in.
  - A difference names the part (`chip › Label font weight`) with the rule and the line that set it.
  - A turned part (a chevron) is compared at its angle. Figma turns counter-clockwise and CSS clockwise, so Figma's 90° is the code's `rotate(-90deg)`, and -90° and 270° are the same turn.
- **Icons are two sizes.** The icon's box and the glyph drawn inside it (16 inside 24) are each compared, so a glyph stretched to fill its box is found.
- **One font face, however it is named.** Figma's Inter in Semi Bold, a file called `Inter-SmBld.otf` and the CSS's `Inter SemiBold` are the same face, so none of them is reported as a different or missing font.
- **How it is put together.** Figma's anatomy against the code's, part by part, each with the line to patch:
  - a part Figma always shows that the code renders only on a condition, or one a Figma property shows that the code always renders;
  - a part's text set by hand where Figma sets a text style;
  - corners on one variable in Figma and several values in the code, or the other way round;
  - a different number of shadow layers, and a frame that wraps on one side only.
  Your parity score may fall at first: these differences were always there, and now they are seen.
- **Sub-frames in the structure contract.** A frame the contract names whose gap or padding differs is said with the file and line of the rule that sets it.

Every difference comes with its fix in plain words and where it is made, in Figma or in the code.

### How the code's CSS is read

Every gate reads your theme and app CSS through one reader, so they all see the same tokens.

- **`@import` is followed.** A token file your theme pulls in is read as if it were written there, in the order the browser applies it.
- **Tailwind's `@theme` counts as `:root`.** Variables in `@theme`, `@theme inline` or `@theme inline reference` are tokens, and an alias to one resolves.
- **Any variable name.** A name that starts with a digit (`--2xs`, `--3xl`) is read like any other.
- **A use is a use however it is written.** `var(--x)` is one, and so is a utility class's shorthand (`p-(--spacing-xl)`, `bg-(color:--brand)`).

### Data and tokens

- **Data is up to date.** You are checking against today's Figma, not an old copy.
- **Figma frame unchanged.** The design still looks like the version you approved.
- **Token values match.** Colours, sizes and fonts, in every mode. A colour in a collection that also holds sizes is compared as a colour, so `#0037fa`, `#0037FA` and `#0037faff` are the same.
  - **A missing name is not a wrong colour.** The count says apart how many tokens have another value and how many have no variable of their name.
  - **The same colour under another name.** A Figma colour the code has no variable for is told which variable has that colour in every mode, when at least half of the words in the variable's name are in the token's. It stays a difference until a person maps the two.
- **Text styles match.** Every field of every text style is compared with the code: size, weight, line height, letter spacing and case.
  - A field bound to a token in Figma is paired with the code's token of the same name, by the naming convention. Every style that binds it is compared, with no map entry.
  - A `TYPO` entry in `design-system-engine-map.mjs` still wins. It may name one style (`'s/regular'`), a scale whose every style it feeds (`'s'`), or a list.
  - A field whose token changes with a breakpoint is compared in every breakpoint, against the CSS each one resolves to.
  - The family is compared once for all the styles that use it: with the token they bind, else with the font your page text uses. A difference is one finding.
  - A field nothing names is listed as not compared, never passed.
- **Tokens used in screens exist.** Nothing a screen uses is missing from the code.
- **Figma's names, as CSS can write them.** A Figma name with a space, a comma or brackets (`heading 1/font-size`, `space/0,75`) is paired with the CSS variable it can become: each such character is a hyphen (`--heading-1-font-size`, `--space-0-75`). A name CSS can already write is unchanged.
- **Every mode is covered.** Things that should change between modes really do. Gate [5] (Every mode is covered) finds where the theme sets each mode, in an `@media`, a `[data-…]` or a class block. A mode the code never implements fails with every value it owes.
- **Exception lists are valid.** Your "ignore this" notes still point at real things.
- **No invented tokens.** Every token in the code traces back to a real Figma token.
- **Docs tell the truth.** They mention only things that actually exist.
- **No invented text casing.** No forced UPPERCASE the design never asked for.

A collection whose values change with a mode (a sizing collection per breakpoint) is captured and checked in every mode, even when `ds-config.json` names no collections. Each breakpoint is measured in every colour mode too, and each state's rule is traced in every mode, so a dark hover that differs names the dark rule.

### Components

- **What Figma does not publish is no component of yours, but its construction is checked.** A component whose name starts with a dot or an underscore (`.tableCell`, `_base`), with or without a status mark in front of it (`🟡 .tableCell`), is private to the library: a building block of other components, not one of your system. Your code is never asked for it, it is not counted as missing, and it gets no page in the control center. How it is built is still checked: its layers Figma named (`Frame 3`) and the values typed by hand in it are listed with the others, under its own name.
- **A status mark or a note in a name is Figma's, not the code's.** A component named `🟡 cardTile (deprecated, to be removed in 2030)` is looked for in your code as `cardTile`: a mark it leads with and a note in brackets it ends with, after a space, are left out. A bracket with no space before it is part of the name (`grid/Slot/toggle(spacer)`). In the control center, a name that is no valid class never stops the page: its playground draws without it.
- **No hand-built DS components.** A screen uses the real component, not a hand-styled copy.
  - A product's own version of a system component is listed too, as advice. It is found by what it draws (a class that loops the same animation as a component's part, `.spinner` beside the loader's `.loader-spinner`) or by its name (a class of its own that starts with a component's name and says nothing more, `loading-state`).
  - A class beside a system class on the same element dresses the component and is left alone.
  - A component a screen draws only as another component's part (a status bar's divider) belongs to that component.
  - `"Product/component"` in `knownReimplementations` keeps one on purpose.
- **Clean CSS.** Nothing unused, nothing that contradicts Figma. A focus ring's outline, which Figma has no value for, is listed apart, not failed.
- **Nested components keep their own styles.** One component's look does not leak into another. It also catches a component that loses its own hover, press or focus to the component around it: a chip whose `.chip .button { background: none }` comes after the button's hover, so the button never shows it.
- **Structure.** The right height, spacing and corners, from the design.
  - A stroke Figma draws inside the box may be an inset ring in the code (`box-shadow: inset 0 0 0 1.5px …`), which adds no size and counts as that stroke.
  - A border, outline or background the code draws on a component Figma draws with none, in any variant, fails (focus rules aside). This holds for the system's rules and a product's alike, on the component itself, its `::before` or its `::after`.
  - A paint made only of the tokens of a component Figma nests inside (a divider drawn as a `::after` line) belongs to that part. `knownPhantomFillExceptions` names a selector allowed one.
- **All states are built.** Hover, disabled, selected and the rest, each with the right values.
- **Component props match Figma.** The same names, defaults and choices, spelled exactly the same.
  - **Under another name.** Before a property is called missing, the check looks for a prop that says the same in other words (Figma's `Error text`, the code's `invalidText`) and can hold what Figma's holds. It is offered as a yes or a no and never counts as a match.
  - **On a part beside it.** A property the component's own code lacks may be on a component it is used with (a picker's label on its input). The row names that component, and it stays a difference.
  - `Size` and `size` are two prop names, and the finding shows the letters that differ (`letter case S → s`).
  - `L` and `large` are two values, and the finding says which code value it most likely is.
  - The catalog tells AI tools the right name for each wrong one they are likely to guess (`error` → `danger`).
  - What each may hold is compared too. Figma's `label` text property takes words, and a code `label: ReactNode` takes anything, an icon or a spinner included. A swap that takes only some components is held against a code type that names them (`typeof Icon | typeof Spinner`).
  - When your team says which is right (`holds` in `contract.authored.json`), the contract names the side to change.
- **Sub-components match Figma.** The parts Figma nests are the ones the code uses.
- **Templates compose the right components.** Each page uses the components Figma composes.
- **Markup.** Ids, classes and icons match, and every control the design shows is built.
- **Required pieces are in place.** Icon slots, component slots and form controls.
- **Icons.** From the shared set, drawn the same as Figma.

### Motion and effects

- **Transitions.** The durations and easings from the design.
- **Motion.** Movement values match Figma, when your design defines them.
- **Shadows.** They match Figma, when your design defines them.
- **A motion of several parts.** A sequence your motion variables keep, such as a modal's backdrop fading in and then its card rising, is held to the code part by part: each part's duration, curve and delay.
  - **Named by the component, the motion and the part.** For example `modal/open/backdrop/duration` and `modal/open/card/delay`, with `motion/` or any other prefix before them. The motion is `open` or `close`.
  - **Its reduced form.** The same names under `reduced` (`modal/open/reduced/card/duration`). A part the reduced form leaves out, or gives `0ms`, must stop under `prefers-reduced-motion`, and one it still moves must not.
  - **Matched to the code by name.** A part is the component's class with the part's name (`.modal-card`). The part that starts first is the component's own element, when no class names it.
- **What a motion token is for.** A duration or a curve can say which size of change it is for, and a component that moves with one meant for another size is named.
  - **Written where the token comes from.** A token from Figma says it in its own description (`@for small`, `@for medium` or `@for large`). A token only the code has says it on the intent layer's motion page, beside its name (`--duration-fast` … `@for small`).
  - **A component's size is its box in Figma.** Up to 100 by 100 is small, up to 200 by 200 medium, anything larger large.
  - **Where it shows.** On the motion page, under For the system, and as a task for the code in the component's Motion area: "button is large (320 by 130 in Figma) and moves with `--motion-quick`, which is for small changes."
  - **Nothing written, nothing said.** A token with no `@for`, or a component with no box in Figma, is never checked.

### In the browser

- **Renders correctly in a browser.** Checked on the real result, not just the code on paper. A component the page holds but does not draw on load (in a closed panel) is measured from its sample markup, the rule's `probe`.
- **On your own stories.** With a Storybook built to files (`storybook build`), each story is a page the values are measured on, after your control center and your apps: a component drawn nowhere else is measured on its story, with its real content and its own script, rather than as a bare element of its class. A state a story draws is found there as drawn. The capture reads one story of each component before a second of any, up to 40 (`codeReading.storyPages`). Proven on Storybook 10 and Storybook 11 side by side, since teams move to a new major at their own pace.
  - **Each story against its own variant.** A story's args say which Figma variant it shows (`size: 'Large'` is `size=Large`). The component's base values are measured on a story that shows Figma's default variant, and every other story is measured as drawn and held to the variant it shows: *`button` → `height (size=Large, story Large)`: Figma `44`, the code `36px`*.
  - **A story Figma has nothing for is named,** never compared: an option Figma does not list, or a state it never draws.
  - **Never read as your code.** The built Storybook is Storybook's own bundle: the lint and every other reader of your code pass over it, as they do `dist`.
- **With your own React.** A React system with React installed has its components drawn by your own build, every Figma variant on one page, with their state, context and portals run: a component drawn nowhere else is measured as React draws it, in every mode, rather than from its JSX read as text. One that shows nothing alone (a list with no items, a table with no rows) is drawn as its own Storybook story shows it.
- **With your own Lit, Angular or custom elements.** The same holds for a Lit, Angular or plain Web Components system: its own build draws every Figma variant on a page of its own, and each component is measured as it draws, with or without a control center built.
  - A Lit component or a custom element is measured inside its shadow root.
  - **A large library, whole.** What the browser drew is read back a piece at a time, so a library whose cases and styles come to many megabytes is measured as drawn, never quietly read from its templates instead.
  - **A drawing that breaks is never quiet.** When your own build started and drawing the components then broke, the control center build fails, says why in a line of its own, and is not published, so the page your team opens keeps the last one drawn from your code. When more than a tenth of them are drawn from their templates, the build says how many, apart from the count.
  - The rule that draws it is found where its file writes it: a Lit `css` block, a custom element's `<style>`, or an Angular component's inline styles or `styleUrl` file, with Angular's scoping attributes set aside.
  - **Your build, whichever it is.** Your `vite.config`, else your `webpack.config` with the loader that compiles your JSX (Babel's, TypeScript's, SWC's or esbuild's), else the webpack config Next.js or Create React App makes for your app, else Vite with React's plugin. The same order Vue's components are built in.
  - **Next.js and Create React App.** Neither has a build config of its own: the engine asks the framework for the one it makes, as `next dev` or `react-scripts start` would (Next's own compiler for components, your `next.config` read). Proven on Next.js 15 and Next.js 16 side by side, since teams move to a new major at their own pace, and on react-scripts 5 with React 18 and React 19 side by side. A version whose build cannot be made says so, with its version, and its components are read from their JSX.
  - **With what your app gives them.** Each component is drawn inside the providers your app wraps it in, so one that needs a theme, a router or a store draws as it does in your product:
    - read from your entry (`createRoot(…).render(<ThemeProvider…><App/>…)`), your Next.js layout or `_app`, and your Storybook preview's decorators, then imported from where your code imports them;
    - a provider whose props use something the engine cannot trace to an import or a plain value in that file is left out, and the run says which and why.
  - **With your pages' data.** A list or an object your own pages pass a component (`<Table rows={rows}/>` with `const rows = [...]`) is given to it too, read as data and never run, as Vue's pages are read.
  - **Without React or a build for it,** the JSX is read as before, and the run says why. `codeReading.harness: false` turns it off.
- **With or without a structure contract.** What the browser measured is compared with Figma whenever there is a fresh code capture and Figma's structure snapshot. A hand-written structure contract adds its own checks on top, and a system read straight from Figma and its code gets the measured comparison without one.
- **Each mode on what was drawn.** A colour is compared in every mode with Figma's value in that mode. A rule that names Figma's variable counts as a match only where that variable is what draws the colour: a dark theme's own rule that paints over it is named, with the rule that should carry the variable.
- **The same in Firefox and Safari.** Each value is drawn again in Firefox whenever it is installed, and in WebKit, Safari's engine, when Playwright drives it ([Playwright, when it is here](setup.md#playwright-when-it-is-here)) or when you ask for Safari (`rendered.browsers` in `ds-config.json`). Only what differs from Chrome is said: *in Firefox, `.toolbar` → `height` is `54px` (Chrome draws `56px`)*.
  - Chrome stays the browser the contract is held to. A difference in another browser is advisory: yours to decide, never a failure.
  - Nothing is installed for it but the browser. Firefox is driven headless through WebDriver BiDi, and Safari through the WebDriver macOS ships.
  - Safari opens a window while it runs and draws in your Mac's own appearance, so it is off unless you turn it on. Turn on its remote automation once with `safaridriver --enable`.
  - Playwright's WebKit runs headless on any computer and draws in light and dark alike, so it is on by default when it is here.
  - The full list of options is in [`reference/config.md`](../reference/config.md).
- **What this audit covered.** So you can see nothing slipped through.

### Each component against its own last build

A change to a shared token can move a component in a dark or a high-contrast mode, and nobody looks there. The visual compare holds the code to Figma, in one mode and the default state. This holds the code to itself, everywhere it is drawn:

- **Pictures of every mode and state.** With `codeReading.pictures: true`, the capture pictures each component in every mode and every state it already puts on (hover, focus, pressed, disabled, selected, a class or an attribute), beside the snapshot in `.design-system-engine-out/pictures`.
- **What drew them, kept with them.** The browser and its version, the fonts the page loaded, the pixel ratio and the system.
- **The base branch keeps its pictures.** After the audit there, `rms-design-system-engine --pictures --record`. The pipeline keeps `.design-system-engine-out/pictures-last-build` in its cache, as it keeps the accessibility result.
- **Each pull request says what changed.** After the audit, `rms-design-system-engine --pictures` names each component that draws differently, in which mode and state, and by how much: past 0.2% of a picture's pixels (`codeReading.picturesThreshold`), or its size. Where it changed is marked in `.design-system-engine-out/pictures-diff`.
- **Binding when the team says.** Advice until `codePicturesStrict: true`, then a component that changed with nobody's sign-off fails the step. A change meant is signed off: `--sign-off "new pictures of <component>" --by "<who>"`, given after the base kept its pictures.
- **A browser update is not a change.** When another browser, system, pixel ratio or set of fonts drew the pictures, none is held against the change, and the step says to keep them as the new references.
- **Pictured elsewhere is not compared.** A component pictured on another page, or found another way (an instance, a copy, a bare element), is named and left out, so a move is never read as a change.

Exit 0: nothing held, or no base kept yet. Exit 1: a change past the threshold, while binding. Exit 2: this run has no pictures.

### Brands change values, not structure

For a system with brands, each component is read in every brand as the browser draws it: the elements it draws, how each is laid out and which show. A brand should change only values, such as colours, fonts, corners and sizes. When a rule for one brand hides a part, adds one or lays one out another way, the audit names the component, the brand and what changed, against the first brand. A fix made for one brand then cannot quietly break another. Advice, never a failure: whoever keeps the brand decides.

### Every difference in one list

A full audit writes `.design-system-engine-out/differences.md` and `differences.json`.

- Each difference between Figma and the code, grouped by the component it names.
- Under each component, where it lives (the products that use it and what it sits inside), so you see how far a fix reaches.
- Marked new when the last run did not have it. One whose line number only moved is not new.
- Each check that did not run is named at the top, so a difference it would have found is never mistaken for a pass.
- Lines that only point at a difference (a Figma link, who last changed it, what was skipped) stay in the audit and out of the list.
- **Why each one is there, where the engine can read it.** Where it is fixed follows from the cause:
  - **the code got it wrong:** the record of what Figma and the code last agreed on says the code moved since, or that Figma moved and the code has not followed;
  - **a product is on an older version:** the product's pinned version of the system is behind the system's own, so moving it up may settle it;
  - **kept on purpose:** the team's kept differences, listed apart.
  - Any other is **not sorted**, with the question that would settle it, never a guess. Whether the spec never said, or the system disagrees with itself, is not read yet.

- **"Change it to match Figma" names what to change.** A difference that names no component says the file it names, else "the component", never another word of the line.

Under its verdict, the summary of a full audit counts the components that pass, drift (an open difference) and were not checked, with the names when there are few. Beside them, `findings.json` holds every finding of every check as one record, with its rule in plain words, its evidence and its verdict.

It is written whether or not you have a control center, and the summary of every check says where it is.

### The same findings where you already review code

A finding on a page of its own is read less than one beside the line it is about. Add one flag to the audit in your
pipeline and the findings arrive in the surface your team already uses.

| Host | Flag | What you add to the job | What you see |
|---|---|---|---|
| GitHub | `--sarif` | Upload `findings.sarif` with `github/codeql-action/upload-sarif` | Each finding on its line in the pull request, under Code scanning, with a check a branch rule can wait on |
| GitLab | `--code-quality` | Name `code-quality.json` as the job's `artifacts.reports.codequality` | Each finding in the merge request's widget and on the line |

The recipes are in the [CI cookbook](../cookbook/ci-and-hooks.md).

**How a finding finds its line.** From the file and line its own words name, else from the file the catalog says that
component lives in. Some findings are about the system and not a file at all — "3 of 3 semantic tokens have no
description" — and those keep no line. They are carried in the SARIF without one, left out of GitLab's report, which
has no entry without a path, and **counted in the line the run prints**, so a report with fewer findings than the run
found is never mistaken for all of them.

**Severity is the verdict, not a new opinion.** A check that fails is an error, one that only advises is a warning.
What blocks a merge stays your own CI rule.

### Two runs compared only on what both read

Each full check is kept in your project's history, with the components, themes and checks it read. `--trend` shows it.

- **A check that did not run is not a pass.** It is counted apart, and never said to be fixed, in the history, in `--trend` and in the chat message.
- **A run that read less says so.** It names what was left out and why, and counts again on the checks both runs ran.
- **A run of a few components** is compared with the last run of the same ones, never with a whole one.
- **A finding on a part this run did not read** is not listed as gone. It is kept for the next run that reads it.
- **A component you removed** is said apart from one that was left out.

### The run's result in your team's chat

A scheduled run finishes at night and only the person who looks finds out. Add `--notify` and it posts one line —
what failed, what changed since the run before, what is open, where to read the whole of it, and a link to the job.

- **What changed since the last run** comes first after the count: the checks that fail now and passed before
  ("worse since the last run"), then the ones fixed, read from the project's parity history. An old failure is said
  as old ("no check changed since the last run"), so a new one stands out.
- **A control center build** with `--notify` (`--control-center --notify`) says when it ends: built or not, what the page
  holds, whether its own check found a problem, and whether it went to the page your team opens.

- Put the address in your CI's secrets as `DSE_CHAT_WEBHOOK`. It must be `https`.
- It is read from there and nowhere else. Never `ds-config.json`, never a file, never printed, so a public repository
  cannot carry it.
- It posts one field, `{ "text": "…" }`, which is what most chat services read. If yours reads another, name it:
  `DSE_CHAT_FORMAT=content`. The engine keeps no list of vendors' addresses, so a chat you host yourself works the
  same as a hosted one.
- With the variable unset, the run says what to set and posts nothing.

### Which one is right

When Figma, the code and the docs disagree, one of them has to be right, or every difference becomes a debate. Your team says which, once:

| Choice | What it means |
|---|---|
| `figma` | Figma is right. The code changes to match. |
| `code` | The code is right. Figma changes to match. |
| `split` | Figma is right about names and structure (components, props, variants, layers, slots). The code is right about values and behaviour (sizes, spacing, colours, type, effects, motion, states). |
| `docs` | The documentation is right. Figma and the code change to match it. |

- **Say it in your own words**, such as "the code is right" or "split". It is saved as `truth` in `ds-config.json` (`--truth <choice>` in the terminal, and `--truth` alone says the current one).
- **Nothing is asked up front.** Until your team chooses, the engine works as it always has: Figma leads, unless its record shows the code changed since they last agreed. Every report with a difference says this is assumed, and asks once which one is right.
- **Once chosen, each difference goes to the side that is wrong**, whatever moved. The differences list, the hand-back files and the control center's tasks all follow it.
- **It is never guessed.** The engine sees what changed between two of its reads, never in what order people worked, so it does not infer your workflow.
- **Two things still decide on their own.** A difference you keep on purpose with `--truth figma|code` keeps its own answer. And WCAG 2.2 at level AA is the floor whichever side is right: a colour pair short of contrast is fixed where it fails.
- **No clear owner** (a fact that keeps switching sides) says what your choice decided, instead of asking you to decide.

### Differences you keep on purpose

Some differences are decisions, not mistakes. When your team decides to keep one, [tell Claude](features.md#measure-figma-code-parity) and give the reason.

- It is recorded in `design-system-engine-kept.json` with the reason, who decided and when, and who owns it (`--owner`, else you). Commit it.
- The reason has to say something. One that is too short, only says it is on purpose (intentional, by design), repeats another kept difference's words, or is short and names nothing the difference is about is refused, and you write it again.
- Add `--truth figma` or `--truth code` to say which side is right, and `--review 90d` (or a date) to look at it again later.
- A kept difference never fails a check. It is listed under Kept on purpose, in the differences list and on the component's Parity area, with its reason.
- It is that exact difference that is kept. If Figma or the code changes its value, the difference is open again.
- Only you keep a difference. The AI asks you first, and it never writes a reason for you.
- `--keep` alone lists what is kept. `--unkeep --match <words>` takes one back.

This is not debt. Debt (`--baseline`) is a difference you will fix later. A kept difference is one you decided to keep.

### Every exception says why, and whose

Three things stop a finding from failing a run: a difference kept on purpose, a value `ds-config.json` excuses (`knownHardcodedExceptions`), and debt accepted with `--baseline`. Each is a decision, so each says why it exists, who answers for it and since when.

- **Kept differences** need a reason that says something, and record an owner (`--owner`, else whoever kept it).
- **Excused values** are written `{ "file", "pattern", "reason", "owner", "since" }`. Each run lists the ones with no reason, owner or date, or with a reason that says nothing.
- **Accepted debt** keeps `--reason` and `--owner` on each line it accepts. Each run lists the lines with neither.
- **Adding to any of these waits for you.** The AI asks first, and it never writes a reason for you.

### A check people have stopped trusting

A check that raises findings nobody acts on gets muted, one finding at a time, until it says nothing and still reads as green. The full check counts, for each check, how often it is muted and by whom:

- **Switched off** in `ds-config.json` (`"workarounds": false`), with who wrote it there and when, from the file's history.
- **Accepted whole as debt** with `--baseline`, so the check no longer fails at all.
- **Its findings accepted as debt** with `--baseline --findings`, each with who accepted it.
- **Its differences kept on purpose** with `--keep`.
- **Its values excused** in `ds-config.json`'s exception lists, each with its owner and since when.

The checks are ranked least trusted first: a check switched off or accepted whole says nothing any more, so it comes first, then by how many mutes it carries. The ranking is written to `check-trust.json`, and answers the health report's question "Are the checks still trusted, or worked around?". A check people keep going around is one to make right, or to retire. `"checkTrust": false` turns the count off.

**A new check starts as advice.** When the engine gains a check, or a project turns one on, what it finds on its first run fails nothing: it is said, marked Advice in the summary. Each of those findings binds once it is fixed, so it fails if it comes back, and a finding the check had not found on its first run fails at once. A team is never handed a wall of red it did not cause, and every place converted to the check stays converted. The checks the project runs, and what a new one still has open, are kept in `design-system-engine-checks.json`, committed. `--baseline` creates it, with every check the project has as binding; each full run after that updates it when it changes. A project without it binds every check, as before. `"advisoryFirst": false` makes every check bind at once.

### Which checks fire on your system

Every check is proved on a mistake planted on purpose, but that says nothing about which ones your team actually meets. So each check counts what it finds, every time it runs, wherever it runs: the audit, the hook on an edit, a tool an agent calls. A check added to the engine later is counted the moment it is registered, with nothing to set up.

- **Where.** `.design-system-engine-out/check-fires.json`, one line per check, written once as each run ends.
- **What each line holds.** The part the check belongs to and what it finds, in the same words as `node lib/feature-checks.mjs`; how many times it found something in the last run that ran it, and when; how many runs ran it and everything it found across them; and the last 20 runs, each with its count.
- **Zero counts too.** A check that ran and found nothing is kept with 0, so the file answers which checks fire on every run, which fire now and then, and which have never fired on your system.
- **Every feature.** The checks each feature registers, the construction grammar's rules, each parity gate (its finding lines, 0 when it passes) and each kind of accessibility issue, from the browser and from the code.
- **Nothing is sent to anyone.** The engine sends no number anywhere. The file holds only the engine's own names for its checks and the counts, never a name or a value from your project.
- **In the control center.** The same list, most found first, is part of the data the control center is built with.
- **Beside the published page.** When your team publishes its control center, the publishing job's copy step (`control-center-files.mjs`) puts the file next to the page, as `data/check-fires.json`. A job that starts from a fresh checkout can fetch it back into `.design-system-engine-out/` before it builds, so a page built without running the audit still carries the counts.
- **Turning it off.** `DESIGN_SYSTEM_ENGINE_NO_FIRES=1`. A folder the engine has never written to is left as it was.

### A rule that reached zero stays at zero

A code or Figma rule most components follow is a warning until your team decides it. Once every component follows it, it is **held**: the next break fails `--construction-check`, as a rule your team decided does. The date it was first followed by all is kept in `contracts/construction.json`, so commit it. Where that file is not on disk (a pipeline that builds the contracts fresh), the check reads the version your repository last committed, and says when it found neither, so a run that holds nothing is seen to. A rule your team answered no to is never held.

### A deprecation has one release of grace

A component or token marked deprecated with a date (`@since 2026-11-01`) or a version (`@since 2.4.0`) warns while products move off it. Once two releases of the system (its git tags) have shipped since then, every place that still uses it fails the run, each one named with what replaces it. A deprecation with no date only warns.

### Which layer each finding belongs to

A change is checked three ways, and the report keeps them apart:

- **Rules.** The engine answers yes or no, the same every time. Every gate is one.
- **Guidance.** A model reads the change against what your team wrote (`--judge-a11y`), for a person to confirm.
- **Taste.** How it looks and reads. Only a person in a review can call it.

#### Error or gap

Each finding on a product's page says whether your system has the answer, so a team deciding a handoff never guesses:

- **An error.** The system has what was meant: the finding names it (`use`), such as the token to write or the component to use.
- **A gap.** The system has nothing for it, such as a colour no token holds or a new token Figma has no variable for. It is kept as a request (Requests, on the Collaboration page) and never counts against the page: `--edit-check` passes a file whose findings are all gaps, and a prototype is not held for one.
- **Unsure.** The system has something near, not the same (the nearest colour, a prop's other values). The finding names it, for a person to say.

Where you see it:

- **The edit check** marks gaps and unsure ones on its lines.
- **`rms-design-system-engine --edit-check <files> --json`** gives each finding with its `ds` (error, gap or unsure), `use` and `gap`.
- **`.design-system-engine-out/edit-findings.json`.** Every edit check, in the hooks and `--edit-check`, keeps what it found there, by file: each finding's line, its kind (one of the checks listed above), its words, its `ds`, `use` and `gap`, the line it is on and when it was first found. It holds what stands in each file now, so a team's tooling can build its list of what the system lacks from it:
  - A finding leaves once its line is no longer in the file, fixed or taken out.
  - A finding whose line moved follows it.
  - A finding found again keeps when it was first found.
  - A file with nothing left, or that is gone, leaves the list.
- **`findings.json`.** A finding about a product's files carries the same `ds`, `use` and `gap`. Your system's own findings carry none.
- **Prototypes in the full run.** Each prototype page is read whole by the edit check, and its findings go into `findings.json` under the check Prototype pages, named for the product its folder says (`prototypes/<Product>/`).
- **The git hooks.** A push is never refused for a gap: it is shown, marked as kept for a request. So a team with gaps still to decide keeps its pre-push hook.

Each finding in `findings.json` says its `layer`, and what its check did with it (`does`): **prevents** (the hook held the edit), **catches** (it fails the run) or **advises** (it is said, and stops nothing). The end of each run's summary says what each layer answered and what is left for the reviewer.

### Nothing passes by accident

- A check that had nothing to read shows **Not run** with the reason, never Pass.
- What a check cannot see is listed as not comparable, with the reason, not as a difference.
- Every check is tested with a mistake planted on purpose, in every feature: the four that count their checks, and every other feature's own checks too, each held to a planted fault it must find and a clean case it must pass. `node lib/feature-checks.mjs` lists them by feature.
- The engine run twice on the same project, nothing changed between, writes the same files: the contracts and every view beside them, the token exports and the control center. Only the times it stamps differ.
- Every patch the engine hands back is tried first, with `git apply`, on a copy of the files it touches. A patch that no longer applies, applies and leaves its finding in place, or breaks another check on the styles it touches (a loop of CSS variables, a value written by hand), is not offered: the run says why, and its findings stay to fix by hand.
- Every check that can be written another way is tested with legal work written that way too: a colour as `rgb()`, a hover guarded with `:not(:disabled)`, a transition in its longhands, a time in seconds, a shadow without its zeros. It must say the same as it does of the usual way. A check that refuses legal work is fixed, never the work.

### When a check is wrong

Not every finding is right. A check that raises things it should not is the quietest failure the engine can have: people stop reading its lines, and then miss the true one.

`rms-design-system-engine --wrong --match <words> --why "<what the check misread>"` records a finding of the last full audit as wrong, with why it is wrong, who said so and when, in `design-system-engine-wrong.json` (commit it); `--wrong` alone lists them and `--unwrong --match <words>` takes one back. A check called wrong more than once is named in every run afterwards, however few findings it raised that day, because the thing to fix is the check. Each finding marked wrong is also a case its check must pass: every full run says which it still raises, and which its check no longer raises, so you know when a fix took and the mark can go.

**A marked finding is never hidden.** Silencing a line because someone once called it wrong would turn one person's judgement into everybody's blind spot, and a check that misreads one project may be right in the same words in another. The record exists to get the check fixed. It is also not the same as keeping a difference (`--keep`): keeping one says the engine was right and the team chose otherwise; marking one wrong says the engine was wrong.

## What a check actually is

Every check is tried against a fault on purpose: each one passes a clean project and names the mistake in a broken one. That proves a check *works*. It does not tell you what it **is** — and the same finding is advice on one project and a refused merge on the next.

Fifteen checks change behaviour with a setting in `ds-config.json`, and the two kinds look identical from outside.

**Advice until you ask for more.** Off unless you turn them on. The finding prints as `ℹ️` and the run still passes, so an agent may ignore it. Set the key to `true` to make it stop the merge:

| Setting | What it decides |
|---|---|
| `codePicturesStrict` | a component that draws differently from its last build, with nobody's sign-off |
| `coverageStrict` | a component no check models at all |
| `deadCssStrict` | CSS no rule uses any more |
| `fillCoverageStrict` | a background nothing asserts, so a missing fill would ship unseen |
| `htmlCompositionStrict` | a sub-component Figma nests that the code does not use |
| `htmlRealizationStrict` | a prop Figma has that the code does not realise |
| `orphanUsedStrict` | a token bound in Figma that no CSS variable carries |
| `reimplementationStrict` | a component built by hand where the system has one |
| `renderedModeStrict` | a rendered assertion that covers some modes and not all |
| `templateCompositionStrict` | a page missing a component its Figma template composes |
| `unreadFilesStrict` | a file the usage counts could not read, so a count may miss what it uses (see [The files behind the count](documentation.md#the-files-behind-the-count)) |
| `versionLockStrict` | a Figma file saved again since its snapshot was taken |
| `screenElementStrict` | an element on a screen the code never builds |

**Stops the merge until you ask for less.** On unless you turn them off. Set the key to `false` to make the finding advice:

| Setting | What it decides |
|---|---|
| `renderedParityStrict` | what the browser draws against what the design says |
| `screenComponentsStrict` | a designed screen built from something other than the system |

Every other check always fails on its fault, and nothing in your configuration excuses it.

**Why this is written down.** A check nobody tried against a fault is a promise, not a check — and a check whose strength nobody recorded is a promise of unknown size. Teams plan around what a gate will stop; the honest answer is sometimes "advice, until you ask for more". The table is read from the code itself, so a new setting cannot be added without appearing here.

### The rails an agent meets while it works

The checks above judge a run. The rails judge an agent's edit as it is made, and each one is tried the same way: an edit that is right, which must pass, and one built to break it.

| Rail | What it is | Tried against | Gone around by |
|---|---|---|---|
| The guard | **Holds the edit** before it is made, until a person answers | a token the theme did not declare · an option a component does not have · a shared token's value changed · a Figma capture written by hand | `hooks: false` |
| The edit check | **Notices**, once the edit is made | a colour no token holds · a prop value no component takes · a check switched off in a comment | `hooks: false` · `editCheck: false` |
| Its accessibility rules | **Notices** | a button with only an icon and no name | the two above · `a11yStatic: false` |
| Its copies | **Notices** | a component copied rather than used | the two above · `systemHealth: false` |
| The stop check | **Notices**, before the agent's answer goes out, twice at most | a value the system does not have left in a changed file | `hooks: false` |

Only the guard stops anything. The rest tell the agent at once, and the edit is already in the file. The settings that go around a rail are read from the rails' own code too, so a new one cannot be added without appearing here.

## What is measured, and where it stops

What people most often ask the engine is whether it looks at something at all. Each row says what a check reads, whether it is measured, and where it stops, so a "no" is said as plainly as a "yes". The control center's Ask answers from this table.

| Check | What it reads | Measured | Where it stops |
|---|---|---|---|
| Examples use the props a component takes | The code blocks on guideline pages, in Markdown and MDX, and the story and example files beside each component | Yes | A colour or size written by hand in an example is not looked for, only names and values. |
| Examples render | Each example on a guideline page, drawn by the project's own framework | Yes | An example that renders but looks wrong is not caught. |
| Values written by hand in documentation examples | Colours, sizes, inline styles and invented classes inside examples and stories | No | Not measured: values written by hand are looked for in the code, not in its examples. |
| Values written by hand in the code | Each edit an agent makes, and the code's styles (`--census`) | Yes | Story files are left out of the edit check. |
| Variables named in the docs | The doc pages listed in `docs.surfaces` in `ds-config.json` | Partly | Only when `docs.surfaces` is set: a variable or token path that does not exist fails, and a value written by hand is left alone. |
| Whether each component is documented | Each component's intent layer page and code comments: what it is for, when to use it, its props and an example | Yes | It says whether an example is there, not whether it is a good one. |
| Whether an agent can learn the system | Whether `llms.txt`, the contracts and the intent layer are there for an agent to read, and whether an MCP server or an instruction file leads an agent to them | Yes | It says whether they are there. A server that runs from a package or on another address is said as not checked. `llms.txt` is written by the engine from the checked facts, so it is not checked again. |
| Screens an agent builds | In an evaluation run, per screen: values written by hand, invented variables, inline styles and the system's components it uses | Yes | It runs when you start an evaluation, not on every build. |
| Where a deviation in an agent's screen came from | The evaluation runs, with and without each kind of guidance | No | Not measured: a single value is not traced to the example it was copied from. Comparing the runs shows which kind of guidance helps. |
| Component performance | Load time, bundle size and drawing speed | No | Not measured. |
| Quality of the pages agents build | Each prototype and product page as drawn: alignment, accessibility in every state and mode, and whether it is built from the system's components | Yes | Alignment is advice only, never a failed check. |
| Checks while an agent edits | Each edit an agent makes: a guard before it, a check after it, and a last check before the agent answers | Yes | Only the guard stops an edit. The others tell the agent at once, with the edit already in the file. |
| Motion and animations | The code's transitions, durations and curves beside the motion Figma defines, and times written by hand | Yes | Only motion your design defines is compared. Whether an animation feels right is a person's call. |
| Tokens and components only in the code | The code's variables and components beside Figma's, and the code as it was when Figma was last read | Yes | A token the code added since that read is offered as a new Figma variable, written only once someone says yes. One that was already out of step is listed, never written, since nobody can tell which side is right. |
| Each finding names the exact drift | Every finding: the token or component, both values and the mode, or the state that is missing, with the fix | Yes | A health answer with no evidence behind it is left unanswered, never guessed. |
| Checks people have stopped trusting | How often each check is muted: switched off, accepted as debt, kept on purpose or excused | Yes | The least trusted come first. Whether to fix one or retire it is the team's call. |
| Rules on when to use each component | Your guideline pages, Figma's descriptions and the code's comments: what each component is for, when to use it and when not | Yes | They are checked for being there, checkable, telling components apart and current. Whether a rule is the right one is a person's call. |
| Reasons for differences kept on purpose | Each difference kept on purpose, value excused and debt accepted: its reason, its owner and its date | Yes | A reason that only says it is on purpose, such as "by design", is refused. The engine never writes one for you. |
| Whether writing reasons gets easier | The reasons refused and accepted over time | No | Not measured: a refused reason is shown, then not kept. |
| Components that pass their accessibility check | Each component in a real browser, in every state and colour mode, against WCAG 2.2 A and AA: contrast, focus, keyboard use and touch targets included | Yes | Automated checks cannot prove full conformance, so what only a person can judge comes with steps to check by hand. |
| Decisions still open | The decisions your team records, each with its status: draft, proposed, accepted, rejected, deprecated or superseded | Yes | How long a decision stays open is not measured. |
| Screens built from the system | The pages of each product you connect, from its code or its running pages: the system's components on each, and each value written by hand | Yes | Only for products you connect. |
| A monthly line of health numbers | One line a month with the system's main numbers | No | Not measured as one line. The numbers are on the Status page and in `--health`, and `--trend` shows the runs over time. |
| Faults that come back | Faults seen more than once in a month, against the month before, and whether the guard put on each one stopped it | Yes | It counts faults from the lessons a team keeps. |
| Time to close a finding | The days from a finding to its fix, then to the docs and the decision | No | Not measured: faults that come back and pages older than their component are, but not the time each step took. |
