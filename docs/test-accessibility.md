# Accessibility

How the engine tests the accessibility of every component, and of your products' pages, in a real browser. What each part promises, and what to ask for it, is on the [features page](features.md). All pages: [technical documentation](README.md).

**On this page**

- [Test accessibility](#test-accessibility)
  - [Your team's own accessibility lint](#your-teams-own-accessibility-lint)
  - [The Accessibility page](#the-accessibility-page)
  - [Pages and flows](#pages-and-flows)
  - [Beyond A and AA](#beyond-a-and-aa)
  - [Translated words and a reversed page](#translated-words-and-a-reversed-page)
  - [Video and sound](#video-and-sound)
  - [Judgement calls, pre-sorted](#judgement-calls-pre-sorted)
  - [What a screen reader actually says](#what-a-screen-reader-actually-says)
  - [A second rule engine](#a-second-rule-engine)
  - [Checked against the W3C's own cases](#checked-against-the-w3cs-own-cases)
  - [Which browser answered it](#which-browser-answered-it)

## Test accessibility

The check is against WCAG 2.2 at level A and AA. axe-core's rules run in the same check, and every control is tried hovered, focused and pressed, so one run covers all of it (see [what it cannot tell you](#what-it-cannot-tell-you)). Every problem comes with its fix in plain words.

### Where it runs

- **Your own stories, when you keep them.** If the project has Storybook and no target is named, the check runs on
  the stories themselves — every component in every state your team decided mattered, with the content it really
  carries, on the page that runs its own script. A finding is said as the component and the state you named it
  (`Button · Disabled`), not as a story URL. A Storybook you build to files (`storybook build`, into
  `storybook-static` or the folder `storybook.static` names) is found and served for the run with nothing set up,
  and the run says the date it was built, since a build older than your code checks the code as it was then.
- **Each story as the variant it shows.** A story's args, read from the page Storybook drew, are matched to the
  component's Figma properties however the code spells them (`tone: 'danger'` is `Tone=Danger`, `disabled: true`
  is `State=Disabled`). A story that shows what Figma has no variant for is named: an option Figma does not list
  (`size: 'xl'`), or a state Figma never draws (`loading: true`). Either nobody designed what it draws, or Figma is
  behind the code.
- **Behaviours, on the page that runs them.** A behaviour (a disclosure opening on a click, a switch flipping) needs the
  component's own script, which a story runs. Every behaviour tried is recorded with the page it was tried on and
  whether it worked, the ones that passed too, so a behaviour never tried never reads as one that worked.
- **Your play functions, as written.** A story's `play` function is your own script of a person using the component
  (typing, clicking, waiting for a result). Each one is run in Chrome and recorded as a behaviour tried. One that fails
  is a behaviour that breaks, said with its own words: *the Closes On Escape story's play function fails: Escape did
  not close the disclosure.*
- **Across your system, not its first corner.** When there are more stories than the check will open in one run, it
  takes one state of each component before a second of any, so a cap covers the system rather than whichever
  components the index lists first. The run says how many components it reached.
- **Components it can find even when nothing lists them.** The engine learns your components from your Figma
  capture, your structure contract or your config. A published library often has none of those, and its own code is
  then the list, the same one your control center's pages are built from. A file that draws nothing of its own (a
  context, a provider, a feature-flag holder) is not a component. The run says how many it read that way.
- **Your tests are never findings.** A test is known by its name (`Card.test.tsx`, `card.spec.ts`, `Card-test.tsx`) or
  by its folder (`__tests__`, `tests`, `e2e`), and is neither drawn as a component nor read for faults. A component
  whose own name says test (`speed-test.ts`) stays a component: its code decides, not its name.
- **Your React, not an imitation of it.** React components are drawn with the React and the build your project has
  installed (its Vite, or its webpack), so a component that keeps state, reads a context or renders through a portal
  behaves here as it does in your product. Without React installed, a smaller stand-in draws what it can and the run
  says what it left out. A file it cannot read is named, and costs only the components that import it.
- **Every variant, beside your pages.** Your Vue, React, Lit, Angular or plain Web Components are drawn in each of
  their variants on a page of their own and checked beside your control center and your pages, on every run. A
  variant no page shows is still tried. Before, React, Lit, Angular and Web Components systems had their components
  drawn this way only when there was no control center. A system set up as code only, with no Figma file, is checked
  on that page alone, so building its control center never changes what the next audit says.
- **Inside shadow roots, everywhere.** On any page that draws components inside open shadow roots (a Lit system's
  control center, its own page of variants), every check reaches into them and finds their parts by the same
  selectors.
- **Your Lit, Angular or plain Web Component, too.** A component written as a class is drawn by your own Vite and
  read where it really lives, through its shadow root. Each case is set the way its framework reads it: a property
  for Lit, an input for Angular, and for a custom element written with no library, each watched attribute under its
  own name, its class found by the tag it defines where it exports none.
- **A part inside its parent.** A part written for its parent's context (an autocomplete's option, a list's item)
  throws or draws nothing on its own. When it does, it is drawn again inside the component its name says it belongs
  to (`ActionListItem` inside `ActionList`).
- **A React part with no page of its own.** One shown only inside a whole (a table's cell, a header's panel) is drawn
  with the props and the context your stories give it there, without the whole round it.
- **Only the component itself.** When a component's own code cannot be drawn, the control center shows what it can read
  of it, says it is not drawn and why, and tests nothing on it: a finding there would be about the stand-in. One that
  shows nothing as it is set (a closed panel) says that too.
- **What only its page can give.** A component drawn alone is not blamed for its place: a tree's item with no tree round
  it, or a password field that takes its `autocomplete` from the page that uses it. One that cannot take it still is. Nor is a search
  field closed to its icon, which its script opens as it takes the focus: that is said, to check where it is used.
- **Why a React component did not draw.** What it threw while React drew it is said, and so is a case that drew
  nothing with the props it was given (a closed dialog, tabs with no tabs), each with how many of its cases it hits.
- **Your components.** On a page you name, your control center or your built pages. React and Vue components with no page to open are rendered straight from their own code, in each Figma variant, with no dev server.
- **Each left as it was found.** What a component writes on the page as it is tried (a theme picker's colours, a class, a locked scroll) is taken back, so the next one and the next theme are read as they are. One the check could not finish is said as not checked.
- **First as a person meets them.** Each starts at rest, then each state is drawn on its own. A set whose first option is `disabled` is still tried enabled, so Tab, focus and the keys are tested where people use it.
- **What your app gives them.** A Vue component that reads a Pinia store or links with Vue Router gets your project's own, when your `package.json` lists it and it is installed.
- **What your entry installs.** Whatever your `main.js` puts on the app goes on each component too, however it does it: `app.use`, a property set on every component (a translation function), `app.provide`, a mixin, or a setup function handed the app.
- **The data a page would pass.** A component drawn alone gets what a page would give it. A value it hands on to a child takes the child's type: a number for an amount the child does sums on, an icon for the child's icon. One the child has its own fallback for is left unset.
- **Lists inside its data.** The items of a list inside an object get the fields the code reads of them, and those a child it hands each item to reads. A list inside an item gets items too, three levels down, so a tree ends.
- **A field it only tests.** A field the code only checks (`v-if="item.badge"`) is off, so it does not turn on for every item.
- **The route it reads.** A component that reads the current route is drawn at a path its code expects, such as a name of the table it looks the path up in. The params, query and route name it reads are given too, and a router of the project's own that it imports is moved to the same place. When none can be read, its reason says so.
- **An icon of its own folder.** An icon that loads from a folder its code lists gets the name of a file in that folder.
- **One that cannot draw says why.** Its reason is given once, with how many of its cases it hits, such as a method called on an element it does not draw in that case, the input that was missing when it read a field of nothing, a list method called on what is not a list, or a date that is not one. The raw error follows it. It is reported as not checked, and the rest of the page is still kept for the next run.

### Your team's own accessibility lint

- **Counted beside the engine's checks.** When your ESLint uses eslint-plugin-jsx-a11y (React),
  eslint-plugin-vuejs-accessibility (Vue), angular-eslint's template rules (Angular) or eslint-plugin-lit-a11y (Lit),
  the check runs your own ESLint on the design system's component files and lists what those rules report, with the
  file and line.
- **Angular's templates too.** A component's `.html` template, named by its `templateUrl`, is linted with it. Only
  the plugin's accessibility rules count, never its other template rules.
- **Plain custom elements.** Their markup is written in strings no lint reads, so the engine's checks in the browser
  are the whole answer for them, and the check says so.
- **Your ESLint, as installed.** It runs from your project's `node_modules`, never fetched. A plugin your config names
  but nobody installed is said to be, and nothing runs.
- **Proposed, never installed.** A team with none is told the one that fits its framework. Nothing is added to
  your project or your config.

### What it tries

- **Every state and colour mode.** Each control is measured again while hovered, focused and pressed, in every colour mode, its text and its edge.
- **High contrast mode and reduced motion.** Each is tried as well, and reported apart from AA (see [beyond A and AA](#beyond-a-and-aa)).
- **The keyboard.** The Tab key is followed through the page. It finds an element a mouse can click that Tab never reaches, a keyboard trap, focus that jumps back up the page and focus that lands where no one can see it. A date field has a few stops of its own, so passing through it is no trap. A modal dialog must keep the focus inside.
- **Reading order.** On each variant, the words, images and controls come in the code in the order they are seen, with one control or none as well as many (WCAG 1.3.2). Content hidden from screen readers is left out.
- **A control by what it does.** A `<div>` that answers a click with no role and no tab stop is a control no keyboard reaches, on its component's page too, not a part that needs no focus.
- **Screen readers.** Each press that shows something is heard as a screen reader hears it, so a toast or an error that appears with nothing said is found. A tag or a badge that names a state (`Ready`, `Draft`) is a label, not a message, so it is not asked to be announced. Nor is a banner that shows a picture, which is part of the page. The report prints what a screen reader says for each component (`checkbox, Remember me, not checked`), so you can judge the words without opening VoiceOver or NVDA.
- **Contrast.** Measured against what is really painted behind the text, see-through text and colours in `oklch()` included. An icon that carries meaning and a control's edge are held to 3:1 in every colour mode. A line under a field counts as its edge, whatever draws it. A switch or a box nobody can change only has to show its state. Each colour mode is measured on its own page background: when a mode is switched by a class or an attribute (a dark theme), the system's page background token is painted behind the components, on the control center's stages and on a page that paints none, so a dark theme is never read on a white page. The page background is the variable the system's own CSS paints its page with (`html { background: var(--…) }`), whatever it is called, else the one named for the page (`--surface-page`, `--background`). The control center's own check in each component's page measures the same way: a text on a stage is read on that page colour in the mode being tried, never on the stage behind it, and a change to how it measures tries every component again.
- **Touch and small screens.** Target size is measured in every mode, at the page's width and again on a 320 pixel screen. Each tip is tapped with a touch screen emulated. A control under the comfortable 44 pixels gets advice.
- **Words in another language.** Each component and state is measured again with its words made longer, with one long word, with a taller script and, where the system supports it, with the page reversed (see [translated words and a reversed page](#translated-words-and-a-reversed-page)).
- **Reading needs.** Wider text spacing, zoom, Windows high-contrast mode and colour blindness. Two variants told apart only by red and green are found.
- **Roles from Figma.** Each component is held to the role in your Figma annotations, what it must expose (a toggle's pressed state, a field's label, a stepper's value) and what a person can do with it (Space flips a toggle, ArrowUp steps a stepper).
- **Hidden components.** A modal, menu or popover kept behind a button is opened first, never with a button that deletes, sends or submits. One that nothing opens is said not checked, never clean.
- **Signing in and dragging.** A password field that refuses paste or a password manager is found, and so is something moved only by dragging.
- **An id used twice.** A label's `for`, a table cell's `headers`, an input's `list` or an `aria-*` reference that points at an id two elements share is found. The reference lands on the first one, which may be another copy of the component, so a click on the label ticks a box somewhere else. It is checked with axe-core or without it (WCAG 4.1.2).

### Each check it runs

Each kind of finding the browser check and the check of the code alone can raise, counted once where both raise it. Each gives the same answer every time. The one that leans on a model, a judgement of a screen, runs only when you ask.

- Text below the contrast WCAG AA asks for, measured against what is really painted behind it, in every colour mode.
- Text that passes contrast but falls below it for people with a colour vision deficiency.
- An icon that carries meaning below 3:1 against what is behind it.
- A control whose edge is below 3:1 against what is behind it, so its shape cannot be seen.
- A control whose edge falls below 3:1 when it is hovered, focused or pressed.
- A control with no accessible name, or an icon-only button named only by its title.
- A control named only by its title, a tooltip no one sees on a touch screen or with the keyboard.
- A control whose state (pressed, checked, expanded) a screen reader is never told.
- A control that takes focus inside something hidden from screen readers with aria-hidden.
- A component whose role is not the one its kind of control has.
- A component that does not expose what its Figma accessibility annotation says it must.
- A component that does not do what its role promises, such as Space flipping a toggle or ArrowUp stepping a stepper.
- A state that does not follow the prop that sets it.
- An id that a label, a table header or an aria reference points at, used by two elements.
- Something a press shows, such as a toast or an error, that a screen reader never says.
- A story whose play function, the script the team wrote of a person using it, fails.
- A control a mouse can click that the keyboard never reaches, or a positive tabindex in the code.
- A positive tabindex on the page, which breaks the order the keyboard moves in.
- A keyboard trap: Tab goes round some controls and never leaves them.
- A modal dialog that lets Tab leave it for the page behind it, or opens without taking the focus.
- A dialog or popover that Escape does not close.
- A dialog or popover that, once closed, does not give the focus back to what opened it.
- A menu, list, tab list or radio group whose arrow keys do not move the focus inside it.
- A control that Enter or Space does not activate.
- Focus that jumps back up the page as Tab moves on.
- Focus that lands on something no one can see.
- A style that removes the focus outline with nothing to put one back.
- A focused control hidden under something else on the page, such as a bar that stays on screen.
- A control that shows no focus in Windows high-contrast mode.
- Text or an icon that falls below contrast in Windows high-contrast mode.
- A state drawn only by colours that Windows high-contrast mode replaces, so it looks like the rest.
- A control whose edge disappears in Windows high-contrast mode.
- Text cut off when a reader sets the wider line, letter and word spacing WCAG allows.
- Text cut off when the page is zoomed to 200%, or a viewport that blocks zoom.
- Something that disappears when the page is zoomed.
- Something that cannot be narrower than a 320 pixel screen, so the page scrolls sideways.
- A field whose message sits out of the view a magnifier gives of the field.
- A component whose text is cut, runs out of its box or overlaps with longer words, one long word or a taller script.
- A component that does not turn with a right-to-left page, or turns what never turns, such as a clock or a tick.
- What a control shows on hover that never shows on a tap.
- A control that acts when pressed, before the pointer is released.
- An animation that keeps moving when the reader asked for reduced motion, or with no reduced-motion alternative.
- A page with no main heading, or with more than one.
- A page with no language set, so a screen reader cannot pick the voice.
- A single-key shortcut on the whole page, which fires by mistake for voice control.
- Something that closes by itself too soon for people who read slowly.
- An action that needs two fingers or more, with no one-finger way to do it.
- An action on shaking or tilting the device, with no other way to do it.

### What you get

- Every problem with its fix in plain words, named after the component it is in.
- How many texts, icons and controls were measured, and every element with its verdict.
- One verdict line, such as `Verdict: 1 blocker · 2 warnings · 1 advisory · WCAG 2.2 AA`.

`--no-axe` and `--no-states` leave a part out, and then the result says not all of it was checked.

### The Accessibility page

The control center has a page of its own for accessibility, under Documentation in the menu, as Rules and Documentation have theirs.

- **One table for every component.** Each row is one criterion of one component, the same row its own Accessibility area shows, under the same task number.
- **The same panel.** A row opens the panel it opens on the component's page, with what to do first, and under it a link to where the fix is made: See in Figma on a task in Figma, See in code (the component's file) on one in the code, then the component it is on (a link to its page) and where it was read, then the criterion's level and its principle (Level AA · Operable).
- **Only A and AA.** The criteria WCAG 2.2 AA asks for, and nothing else. What the engine looks at beyond them (high contrast mode, reduced motion, AAA advice) and a Figma note no check reads stay on each component's own Accessibility area.
- **Filters.** A chip for each status (Issues, Review, Met) and one for what differs by browser, then the level and where it is fixed. They combine, and each says how many rows it would leave. The component is in each row, and the principle and what a criterion depends on are in its panel.
- **A card a level.** Level A and Level AA, each the share of its criteria the system meets, with a bar for each principle (perceivable, operable, understandable, robust). The tip at each card's top right gives the sum in plain words.
- **Drawn at once.** The table shows as the page opens, with every result already known (tried when the page was built, or kept by this browser).
- **Being tried in this browser.** A component not tried yet has its rows say so, with a grey dot. When its try ends, each of its rows is drawn again where it is: nothing moves and nothing is sorted again while you read. The cards count only what is known. A try waits while you type in a field or have a list or menu open, and goes on the moment you leave it. A focus that only rests somewhere (a row a closed panel returned it to, a page's title, a button you pressed) never holds it up.
- **A try that could not finish.** Its rows are under Review and say the try could not finish, or in how many variants it could not be made. They never read as met, and this browser tries that component again the next time the page opens.
- **The same table on a component's page.** Its Accessibility area is this table, built by the same code and limited to that component.
- **On the Status page.** Its Accessibility card counts the criteria that pass in one browser and fail in another, and opens this page with that filter on.

**How the percentage is worked out.** The engine checks for WCAG 2.2 AA, and AA asks for every criterion of level A and of level AA. The numbers count criteria, never rows or components, the way an audit reads WCAG, and none is an average.

| A criterion is | When |
|---|---|
| Met | No component fails it, and none waits on a review |
| To review | No component fails it, but at least one waits on a person's check |
| Failing | At least one component fails it |

- **Level A.** The level A criteria met ÷ all level A criteria.
- **Level AA.** The level A and level AA criteria met ÷ all of them. Levels build on each other, as WCAG conformance does: a system meets AA only when it meets every criterion of both, so the AA card counts both. 100% there means the system meets AA.
- **On the Status page.** Its Accessibility card is the same number as Level AA here, worked out by the same code.
- **Rounded down.** Every number, so 100% only ever means all of them are met.
- **In each card's tip.** The sum in plain words, such as *Level A criteria met ÷ all level A criteria, rounded down*. The counts themselves are at each card's foot (12 of 22 met).
- **The bold bar.** One bar a card splits its criteria into met, to review and failing, each as wide as its share. Under it, a line for each state with anything left.
- **Why not rows.** A row is one criterion on one component. Counted that way, the many simple components that pass would hide the few that fail, and a system with no component meeting level A could still read 75%.
- **What is left out.** A criterion that does not apply to a component (video and sound on a button) is not counted for it. What is looked at beyond A and AA (high contrast mode, reduced motion, AAA advice) is on each component's own Accessibility area, never on this page or in its numbers.

### Two parts

- **From the code, always.** No browser and no page needed. It finds a button or link with only an icon and no label, an image whose alt is a file name, a removed focus outline, a mouse-only control, a hidden element that still takes focus, a misspelled `aria-*`, a page with no language or no main heading, zoom blocked and animations with no reduced-motion option. `"a11yStatic": false` turns this part off.
- **In the browser, when a page can be opened.** It goes deeper. A dialog or menu that Escape does not close, or that leaves focus somewhere other than the control that opened it. A modal dialog that lets Tab leave it. A tip a tap never shows. A message that appears with nothing said to a screen reader. A state lost in high-contrast mode. Variants told apart only by a colour some people cannot see.

### Contrast

- Measured against what is really painted behind each text, the layers at its centre in paint order, so text over a sibling or a `::before` is measured on that.
- **Only what a person sees.** A label hidden until hover, the words of a disabled button and text kept in a closed dialog
  are not judged.
- **On the right surface.** A variant made for a dark background is drawn on the system's own dark surface, in every mode.
- **Over a gradient, a shadow or with opacity.** A gradient is measured where the text sits, on every colour it
  paints there and not only on its stops: grey text can pass at both ends of a white to black bar and vanish in the
  middle. A gradient on the section around the text counts as well. A text shadow is read as what the letters are read
  against, and opacity fades the colour as it is drawn.
- **In any colour space.** Colours are read however the browser writes them (`oklch()`, `lab()`, `color(display-p3 …)`).
  One outside sRGB looks different from screen to screen, so it is measured both as an ordinary screen draws it and as
  a wide-gamut one does. The worse result counts, and the finding says so.
- **On a shape a component draws.** Words over an SVG's filled shape are measured on that shape's colour, or on its pixels
  when it is a gradient or see-through.
- **Another site's page is shown, then held still.** An embedded animation draws for a moment and stops, so it leaves the
  time to check the components around it. What is inside it is that site's own and is not judged.
- **What is put inside is told apart.** When an option changes the component around a button or a link, and the one put
  inside keeps a colour of its own, the pair is advice and no blocker: the check put them together. A component's own
  parts are always judged in full. It is read the same way in web
  components, React, Vue and Angular. Where both look the same, the fault and the advice are listed apart.
- **Over an image, read from the pixels.** Text on a photo or a pattern has no one colour behind it. The engine hides
  only that text, captures the box its letters sit in as the browser draws it, and measures against the worst stretch
  of those pixels (the 10th or 90th percentile of brightness, whichever reads worse). A dark corner counts, and a stray
  sparkle does not.
  - **Wherever the image comes from.** It can be the text's own background, one on the section around it, one drawn by a
    `::before`, or an `<img>` or a video laid under the text, seen through a scrim or not. Text on an opaque card over
    a photo is measured on the card. On one page, up to 100 texts over an image around them are read, and the rest are
    said as not measured.
  - **In a wide window too.** Many components put the picture above the words on a narrow screen and under them on a wide
    one. Words that gain a picture behind them at 1280 pixels are read there as well.
  - **On a light picture and a dark one.** A component drawn from its code that takes a picture (an option such as
    `imgSrc`) is given two sample pictures, because words that read well over one can be lost over the other. This is
    done alike for Vue, React, Angular, Svelte and Web Components.
  - **One line for each text and theme.** The same words over several examples are one finding, said at the worst reading.
  - **Said as a measurement.** The finding says it was read from the pixels, with the median colour and the worst.
  - **A warning, never a blocker on its own.** WCAG asks for 4.5:1 and says nothing of how a photo is read, so this is
    the engine's measurement rather than a standard's.
  - **Not measured when it cannot be captured.** Text that cannot be drawn on screen is said as not measured, never as passing.
  - **A focus ring around an image too.** A ring is measured against what is around the control. Where that is a
    photo or a pattern, a band just outside the control is captured with it not focused, and the ring has to reach
    3:1 (WCAG 1.4.11) against the worst stretch of those pixels, said the same way.
- **A theme that follows the colour scheme is measured in dark too.** Values written as `light-dark(light, dark)`,
  as Angular Material's themes are, change with the page's `color-scheme`, not with a media query or a class. The
  engine reads them as a dark mode of its own (and a class that only switches `color-scheme`, as one more mode). For a
  system that declares no dark mode, that dark is implied. It is switched by setting the colour scheme to dark, for the
  contrast checks, and the control center's Dark switch draws it the same way.
- A text colour is checked against its background token by name (`badge/label/warning` on `badge/background/warning`).
- **In each brand, in every mode.** A brand (Figma's extended collections, or a stylesheet of its own) changes the colours each mode draws, and whatever points at what it changes follows, a component's token included. So every pair is measured again in each brand × mode, and a pair that fails only in a brand is said with the brand and the mode (`[Coast · Dark]`). A failure the system's own colours have is said once, by the system's check.
- **Each pair named by its tokens.** A failure measured in the browser keeps the colours it read, and each is named by the token that holds it in that theme (from Figma's variables, else the code's own tokens), or kept as its value when none does. The Figma colour pairs are named by their variables already.
- **Answered with a colour the system already has, never a new one.** Each failing colour is tried against every colour token the system has that can do its job, on every background it was measured on, in every mode.
  - **In this order:** the component's own other tokens first, then a semantic token of the same role (for a colour no token holds, one named for its job: text, icon or border), the next step on its own scale and another semantic token named for the job, then another component's own token, marked as borrowed, and last a raw colour of the system (`grey/900`, `primitives/Neutral 100`). Each is tried only when nothing before it passes. Within each, the closest by how it looks on its background.
  - **A raw colour only through a token.** While the construction rule *A component's colours use no raw colour (primitive) directly* holds, a primitive is never put in a component's place: the failing token keeps its name and is pointed at it ("point `text/secondary` at `grey/900` at 90%"), so the component still reads a semantic or its own token. The rule is on unless your team turns it off; then a raw colour is offered as it is, still last. A failing token that is itself a raw colour gets a semantic token instead.
  - **Never another job's token.** A background or border token is never proposed for a text: a label pointing at a surface is a finding of its own.
  - **At the opacity that keeps the look.** Each token is drawn at the opacity, in steps of 5%, that passes on every background in every mode and looks closest to what was there: a grey that fails becomes black at 60%, not solid black. At 100% no opacity is said.
  - **Borrowed, only when nothing else passes.** A token made for another component, for the same job, said as borrowed from it, since it changes when that component is restyled.
- **Each change shown before it runs.** Every failing pair is one swap: the token now and what it sits on, the contrast now, the token proposed and the contrast after, in every mode, and the components it reaches. The browser's are in `a11y.json` under `swaps`, and the control center holds the browser's and Figma's together for the review of a colour fix. A swap with a token to put in is ticked by default. A contrast measured on a background no token holds, in a mode whose surfaces are tokens, proposes no swap: the page behind it was not the theme's own, or the component paints a colour of its own. It is said apart, under `offGround`, with the colours read and the components it reaches. Each text is measured on the fill it sits on (a badge's number on the badge's own colour, not the page), and a token proposed must pass on every fill its colour is drawn on in that run, not only the one that failed: where none does, nothing is ticked and the other fills are listed with the swap.
  - **In Figma:** the variable to bind on the component's layers, at its opacity when it has one, in the finding and the control center's task, in short words with each token a pill ("Use `text/primary` at 60% instead of `text/secondary`").
  - **In the code:** a patch at the line that sets the text colour (a token at an opacity is written `rgb(from var(--token) r g b / 60%)`), `.design-system-engine-out/handback/contrast-changes.diff`, applied with `git apply` (and undone with `git apply -R`). Nothing is applied for you.
  - **One colour for each mode.** A system whose colours flip with the mode can have no single token that passes in both, on a background that does not flip (a yellow badge). Then the failing token keeps its name and each mode's value is pointed at a colour the system has that passes there: "Point `badge/label` at `Neutral 100` in light and at `Neutral 1000` in dark". A change to the variable in Figma, with no code patch.
  - **No colour passes at any opacity:** it says so plainly, with the closest one, and asks nothing more. Never a new value, and never a colour to add.
- **Each pair seen on its own.** In the control center, each line of a contrast task's What to do is one failing pair's change in plain words, what to use instead of what, with that pair's pictures shown under it. They show the text, icon or edge on its background in each mode, as it is now and with the colour proposed at its opacity, with the contrast under each. A pair no colour of the system passes shows only how it is now. Each token is named as the side the task is on names it: Figma's name for a designer, the code's variable for a developer. A colour criterion that fails in the code of a system that has Figma is two tasks, fixed in two stages: the colours in Figma first, by a designer, then in the code, by a developer, each with only its own What to do. Each task's Fix in Figma or Fix in code button sends the fix to the agent chosen in the control center: in Figma it shows each change and asks before writing anything, and the code's change comes back as a patch for a person to apply. Beside it, Don't fix keeps the colours as they are, on purpose: the agent asks the person why, in their own words. Either choice is recorded as a decision (`--decision`), with who made it and when. The Accessibility table keeps one row per criterion and side, and the criterion's count is unchanged.
- **The system's own opacities.** When the system has opacity variables in Figma, a colour is offered only at one of them, named by it (`text/primary` at `opacity/strong`, 70%). With none, it is offered at the closest 5% step that passes.
- **Only the modes that fail change.** A mode where the pair already passes keeps its colour, so a fix never makes it worse there. The pair says so (Stays as it is). A patch to the code's own declaration still changes every theme, since one declaration holds one colour for all of them.
- A background Figma draws see-through (a badge's tint at 8%, on its frame or on a `Background` layer) is measured as it is drawn: at its opacity, over each surface of the page, in each mode, never as the solid colour. A proposal for it passes on those same mixed colours.
- Where the code paints the background as a tint (a `color-mix` or an opacity), only the rendered contrast decides. A tint is measured in every colour mode over each surface the system defines (Figma colour tokens with `/surface/` in the name, or `a11y.surfaces`), and the worst is reported with its surface.
- The pairs follow what Figma draws. The capture records, for each text and icon colour, the fill of the layer right under it.
- A border token a control shows itself by (an input's outline, a tile you pick) is held at 3:1 against the page by its border or its fill, as WCAG 1.4.11 asks of the boundary, even where borders are otherwise not paired. One that a control and something decorative (a card, a divider) both use is named as doing two jobs, with a control border of its own proposed. Advisory: `.design-system-engine-out/token-jobs.json`.

### Target size

Measured by the WCAG circle in every mode, at the page's own width and again on a 320 pixel screen, where a control that shrinks is caught (`320px wide`).

### Focus

A focus outline taken off a class counts as put back when a more specific rule shows focus on every element the class is put on (`button:focus-visible` for a class used only on buttons).

### A control's parts

A control's parts are checked with it: the label tied to its field, the error joined by `aria-describedby` while it shows (with `aria-invalid` set), the hint joined the same way, the indicator (a check, a chevron) silent for screen readers, the + and - of a stepper each with a name. Figma's layer annotations say which layer is which part ("role: label"); where nobody annotated them, the layers' own names say it (Label, Error message, Helper text, Chevron, Plus), and the finding says it was read from the name. The accessibility spec offered to Figma lists the parts the code's markup shows, so annotating them is one approval away. Before any browser, a field's own source is read for the same wiring (a `<label>` tied with `for` or wrapping the field, the error and hint joined with `aria-describedby`, `aria-invalid` while the error shows, an indicator with `aria-hidden`), and what is missing is said with the role check.

- **A field in error says so itself.** A component set as invalid (`invalid`, `error` or `data-invalid`) whose own input has no `aria-invalid="true"` is reported, with the input inside its shadow root or beside it: a screen reader reads the input, never the component round it.
- **On the build sheet.** A component still to build lists its parts: each with its role, what it owes the control, and where that is checked once it exists (read in its source, then tried in the browser, or tried in the browser only).
- **A label across a shadow root.** A label outside another component, whose control sits inside that component's shadow root, cannot be tied by any id: browsers do not reach into a shadow root yet. It is said apart, as wiring no browser makes yet (an advisory, in the source check and in the browser), never as a plain failure.

### Products' pages

Run on the control center, it also opens each product's built page whole, with every rule, axe-core's heading order and landmarks among them. On a whole page the Tab walk also says when the focus goes back up the page within a column (2.4.3) and when it lands on a control no one can see (2.4.7). `a11y.products: false` leaves the products out.

Findings are named after the product and listed on the Status page under Products.

### Inside Web Components

A page given by its address (`--url`, `a11y.urls`, a page on the dev server) is checked inside its components too: what a custom element draws in its open shadow root is read as any other part of the page is, and what is put in a slot is measured on what the component paints behind it. While it is checked, each component's own code runs as it does for a person. A closed shadow root cannot be read by any page script, so what it holds is not checked.

### Pages and flows

Some WCAG criteria belong to a page, not to a component. They are tried on each product page the check opens (a product's built page, a page given with `--url` or `a11y.urls`, a page found on the dev server), and across the pages of one product. Pages of two products are never compared.

| Criterion | What is tried | How it can end |
|---|---|---|
| 2.4.2 Page Titled | A title on each page, not the same on two pages | Passes, to fix, or a person checks two pages that share a title |
| 3.1.1 Language of Page | A `lang` on the page, written as a language tag | Passes or to fix |
| 2.4.1 Bypass Blocks | A main landmark, or a skip link that lands on the page | Passes or to fix. A long header with no skip link is advice |
| 3.2.3 Consistent Navigation | Each navigation, by its name, keeps the items it shares in the same order | Passes or to fix |
| 3.2.4 Consistent Identification | A link to the same place, in a header, navigation or footer, reads the same on each page | To fix, or a person checks the buttons and icons |
| 3.2.6 Consistent Help | Help (a help page, a contact, a chat) stays in the same part of the page, among the same things | Passes or to fix |
| 3.3.7 Redundant Entry | A field a later page of a flow asks for again, empty when it opens | A person checks; passes or to fix once the flow is walked through |
| 3.3.4 Error Prevention | A form whose button reads as paying, signing or deleting, with or without a way to review or undo it | A person checks |
| 1.3.4 Orientation | What in the page's own styles or scripts locks it to one orientation | Passes, to fix, or a person reads words that ask for a rotation |
| 2.4.5 Multiple Ways | How many ways the product offers of finding a page | Passes or to fix |

- **Flows.** Name each flow in `ds-config.json` → `a11y.flows`, its pages in order: `[{ "name": "Checkout", "pages": ["cart.html", "/checkout/address", "/checkout/pay"] }]`. A page is matched by its address or the end of it. With no flow named, 3.3.7 is a person's to check.
- **A flow walked through.** `a11y.walkFlows: true` fills each step in with values of its own and sends it, then reads what the next step asks for. A field asked again after the flow was really given it is a fail, not a question for a person. It types into your running product, so:
  - nothing is walked unless you ask for it;
  - nothing is ever typed into a password field, or one that asks for a card, an account or a government number;
  - it stops before a step whose button reads as paying, signing, ordering or deleting, and says how far it got;
  - it stops when a step does not move on, since the made-up values may have been refused;
  - the last step is read, never sent.
- **Orientation.** 1.3.4 is read from each page's own style sheets and inline scripts: a rule inside an `(orientation: …)` query that hides the page or turns it on its side, and `screen.orientation.lock()`, are the page's to fix; words asking the reader to rotate the device are a person's to read, since only a person knows whether the page is one the standard excepts (a game, a piano keyboard). A style sheet from another origin cannot be read, and the pass says how many were left out.
- **More than one way.** 2.4.5 counts the ways one product offers of finding a page: its menu, a search, a sitemap, breadcrumbs, and links between its own pages. Two or more pass. A product whose pages are all steps of one named flow is the process the criterion excepts, and passes with that said.
- **What a person decides.** Without a walk the pages are opened one by one and never filled in, so a field a flow fills once it runs looks empty here. Whether a step really commits money or data, and whether its review lets people correct it, is read from words only. These end as A person checks, never as Passes.
- **One page alone.** 3.2.3, 3.2.4 and 3.2.6 need two pages of the product. With one, the check says so and asks for more pages.
- **Where it shows.** The check prints each criterion with how it stands and the pages it was tried on, and `--json` keeps them under `pages`. On the control center's Status page, each one left to fix or to check is a row under Accessibility, with its pages.

### Beyond A and AA

Five things the check looks at are not asked for by WCAG 2.2 at level A or AA. Each is a row of its own on a component's Accessibility area, named in words, listed after the criteria and always advisory — no criterion is marked as failing for them:

- **Forced colours.** In Windows high contrast mode the browser throws your colours away and paints with the reader's own. The check looks for an icon or a text the mode makes vanish, a state that then looks like the rest (an error marked only by a red border included, unless a message says it in words), a focus ring that was only a shadow, and the edge of a field, checkbox, radio or switch that read at rest and is gone there (a box-shadow, or a background colour standing in for a border). An edge already too faint at rest is 1.4.11's own finding and is not counted twice.
- **Reduced motion.** Under `prefers-reduced-motion: reduce`, anything that still transitions or animates.
- **Zoom and magnification.** What someone zoomed in or using a screen magnifier meets:
  - **Zoomed to 200% and 400%** (a page drawn 640px and 320px wide), a main action (Save, Submit, Continue) that a
    bar staying on screen covers when it takes the focus, or bars that take half the screen or more. Run on pages.
  - **With a magnifier** (a 4x lens shows about 320 by 200 pixels), a field's error message too far from the field
    to be seen with it in one view.
- **Translated words** and **Right to left.** What breaks in a component the day its words are translated, below.

A run that finds none of these says none were found, never that the page is accessible.

All five are the audit's: they are tried in the browser the audit opens, never by the control center's own page, so each row says to run the audit until one has. Right to left is listed only once a run has tried it.

Why apart: an icon that disappears in high contrast mode used to be reported as WCAG 1.4.11 failing, and a focus ring as 2.4.7. That told a team an AA criterion was broken where the standard asks for nothing at all — and a conformance claim has to be true about the standard, not about everything worth fixing.

### Translated words and a reversed page

A component can pass every check with the words it was designed with and break with others. On the page the check has already open, each component and state is measured with its own words first, then again:

- **Longer words.** Its own words with four letters and a third of their length added, so a short label grows by much more than a paragraph.
- **One long word.** Its longest word grown to 24 letters in a label and 32 in a longer text, with nowhere to break. Where the system's CSS hyphenates, the word can be hyphenated.
- **A taller script.** The same words in Devanagari, whose letters stand higher and lower than Latin ones. Tried only where the browser has a font for it.
- **The page reversed.** `dir="rtl"` on the page, only where the system says it supports it: `"rtl": true` in `ds-config.json`, or a rule of its own CSS for a right-to-left page that reaches one of its components. `"rtl": false` turns it off.

What it finds: words cut off with no way to read the rest, words running out of their box, two parts on top of each other, a focus ring cut off, an icon pressed out of shape or pushed out of its box. With the page reversed it also finds an arrow that still points the old way, an icon left on its old side, and what should never turn and did: a clock, a tick, a media control, the words themselves. Each finding names the component, the variant, the condition and the change to make in the code.

What is left alone: a part that scrolls, words whose full text is given another way (a title, a description, a control that shows the rest), numbers, codes, addresses and initials, code, an icon font's letters, dates and the names of days and months, a bar that stays in place while the rest scrolls under it, and a part with a direction of its own. A fault already there with the component's own words is said once, as that, and not again for each condition.

Whole product pages are not tried, only components. A condition that could not be tried is listed as not checked, never as passed.

### Video and sound

A component that plays video or sound runs the media criteria (1.2.1 to 1.2.5, 1.4.2) and no other component does. A video with no captions track (1.2.2) and sound that starts by itself (1.4.2) are found in the browser; what only a person can judge — whether a transcript is accurate, whether live captions keep up, whether what the picture shows is described — is a row with the steps to check it. A component that plays nothing leaves all of these out.

### Judgement calls, pre-sorted

Three criteria are a person's to settle and no machine's: whether a heading or a label says what follows it (2.4.6),
whether an error message says how to put it right (3.3.3), and whether a link's own words say where it goes (2.4.4).
The checks find what a pattern can find — an empty heading, a name that says little, a "click here" — and the rest is
a reading. An auditor goes through every heading and every message in turn, and most of them are fine.

Ask for it and a model reads the words first:

```bash
rms-design-system-engine --judge-a11y
```

- **It reads words, nothing else.** Each component's own code gives its headings and labels, its link words and what
  it shows as an error. The model sees those lines and the question each criterion asks — not the component, not its
  props, not its look.
- **It decides nothing.** Every wording comes back *likely*, *unclear* or *fine*, with one short reason. No criterion
  passes or fails on it: the row keeps the status the checks gave it, and the list sits under it as what to look at
  first. *Unclear* is a real answer — a label that reads oddly on its own may be clear beside what it labels.
- **It never writes the words.** The reason says what it read, never a replacement: the words are the team's.
- **It runs only when you ask, and once per wording.** It spends your model tokens through your own command
  (`a11yJudgement.cmd`), and an answer is kept by the words themselves, so the same heading is never paid for twice.

### What a screen reader actually says

What a screen reader says is read from Chrome's accessibility tree on every run. That is what the browser hands over,
not what a person hears. Ask for it and the engine listens with a real one:

```bash
rms-design-system-engine --hear
```

- **The computer's own reader.** VoiceOver on a Mac, NVDA on Windows, driven through Guidepup. `--reader nvda` or
  `--reader voiceover` names one, and `--component menu` hears one component.
- **Each control, as Tab reaches it.** Each component the control center draws opens in a browser window in front.
  Tab is pressed through the reader itself, from the control before, and everything it says for that Tab is
  recorded. A control Tab does not reach is marked as skipped.
- **Held against the browser.** The name, the role and every state the browser gives must be in what was said, in
  that reader's own words ("dimmed" is VoiceOver's "unavailable"). A state it drops, or a name it never says, is
  listed with what it left out.
- **A measurement, and advisory.** It is shown on the component's 4.1.2 row with the reader and the day. No criterion
  passes or fails on it, since a reader's quirk is not the component's failure. Once the component changes, the row
  says to hear it again.
- **It speaks aloud and changes nothing.** The reader talks while it runs. A reader that cannot be driven yet is said
  with what to turn on (on a Mac: "Allow VoiceOver to be controlled with AppleScript" in VoiceOver Utility), and the
  engine never turns it on itself.
- **Kept in one file.** `.design-system-engine-out/heard-by-reader.json`, which the control center reads.
- **Heard for real in the engine's own CI.** Every week, and on each change to the screen reader code, GitHub runs
  VoiceOver on a macOS machine and NVDA on a Windows machine over the two fictional demo systems
  (`.github/workflows/screen-readers.yml`). Guidepup's own setup lets each reader be driven there. The run fails
  when a reader cannot start, a component is not heard, or the reader is silent on every control. What each reader
  said is kept as the run's record for 90 days.
- **A reader that will not start says why.** The cause Guidepup gives comes with it, and on a Mac the one-time
  steps are `npx @guidepup/setup` and then `npx @guidepup/setup install`.
- **Windows finds its own Chrome.** Chrome under Program Files or the person's AppData is found without the PATH.

### Which browser answered it

Engines differ in layout, fonts, form controls and focus rings, so a run in one browser answers some criteria for
all of them and others for that browser alone. Each criterion says which it is, and its row says so under what was
found:

| What it depends on | Criteria | What the row says |
|---|---|---|
| The code, the markup or your own values | A missing alternative text, contrast from the tokens, an orientation lock in the page's CSS, a title, a language | *Same in every browser* |
| The browser | What Tab reaches, where the focus shows and whether anything hides it, reflow at 320px, zoom, text spacing, what an input does when it changes, dragging, target size | Each browser's result, *Chrome ✓ · Firefox ✓ · WebKit ✕*, where the other browsers tried it |
| Chrome's accessibility tree | What a screen reader hears (4.1.2) | *Chrome only* — no other engine exposes one, and a tool that works it out itself reads the same everywhere |

**Tried in Firefox and WebKit too.** Fifteen of the criteria a browser decides are tried again in the other browsers,
on each component the control center draws:

- **From the page's layout.** What Tab reaches (2.1.1), whether the focus shows when it gets there (2.4.7), reflow at
  320px (1.4.10; wide content in an area of its own that scrolls sideways fits), text spacing (1.4.12), zoom to 200% (1.4.4) and target size (2.5.8).
- **From the same Tab walk.** A focus the component never lets go of (2.1.2), a positive `tabindex` that takes a
  control out of the page's order (2.4.3; columns beside each other are read each from top to bottom), and a control hidden behind something when the focus is on it (2.4.11). A
  trap counts for a component only when it holds that component's own controls.
- **From using it.** What shows on hover or focus (1.4.13), a control that acts as soon as it is pressed (2.5.2),
  something moved only by dragging (2.5.7), what taking the focus or changing a value changes (3.2.1, 3.2.2), and a
  password field that stops a password manager (3.3.8). Each is said only where the component has something to try: a
  component with no password field is not said to pass 3.3.8 in any browser.
- **Still in Chrome alone.** Whether what shows on hover also shows on a tap (part of 1.4.13), which needs a touch
  screen emulated.
- **The same measurements.** They are plain scripts run in the page, with real Tab presses. Chrome is measured by the
  same code in the same pass, so a difference is never two ways of measuring.
- **Only what differs is said.** A fault in Chrome is reported once, by the Chrome run. One that only another browser
  has is a finding of its own on the row, *Fails in WebKit only: no visible focus when Tab reaches it,
  button.icon*, and the row keeps the worst status across browsers.
- **Firefox by default, Safari when asked.** Firefox runs whenever it is installed. Safari opens a window of its own,
  so it runs when `a11y.browsers` names `webkit`, and `a11y.browsers: false` turns the pass off
  ([config](../reference/config.md)).
- **WebKit by default with Playwright.** When [Playwright](setup.md#playwright-when-it-is-here) is here with its
  WebKit, WebKit runs headless beside Firefox on macOS, Linux and Windows, so nobody sees a window and nothing has to
  be turned on in Safari.
- **Option+Tab in Safari.** Safari moves Tab between text fields only, unless a person turns on "Press Tab to
  highlight each item". The pass presses Option+Tab in WebKit, which reaches every control, and the row says so.
  Playwright's WebKit on Windows reaches no link from the keyboard at all, so there what Tab reaches and whether the
  focus shows (2.1.1, 2.4.7) are left to the other browsers, and the run says so.
- **The Safari it opens is closed again.** Safari keeps the copy a session started running after the session ends,
  one more for every session. The engine quits exactly the copies it started, when it is done or stopped. Your own
  Safari is never touched.
- **A browser that is missing is said.** The run names it rather than passing over it, and the rows keep saying
  *Tried in Chrome*.
- **Each browser is named with its version.** A row says *Tried in Chrome 131 ✓ · Firefox 133 ✕ · WebKit 18.2 ✓*,
  what fails in one browser only says *Fails in Firefox 133 only*, and where a row was read says *Tested in Chrome 131,
  Firefox 133 and WebKit 18.2*. A row tried on the page itself names the reader's own browser: *Tested in this browser
  (Safari 18.2)*. A run saved before versions were kept names the browser alone.

Rendered parity and the drawn prototypes are tried in the same
browsers (see [Measure Figma-code parity](audit.md#in-the-browser) and [In Firefox and WebKit too](creation.md#in-firefox-and-webkit-too)), through the same drivers.

### A second rule engine

IBM's Equal Access Checker (Apache 2.0) has rules of its own. Install it once, then turn it on with
`"a11y": { "ibm": true }` in `ds-config.json` (or `--ibm`), and it runs on the same pages as axe-core and the engine's
own checks:

```bash
node lib/a11y-check.mjs --fetch-ibm
```

- **Confirmed.** When it raises the same element under the same criterion as another check, that problem counts as
  confirmed. That is the strongest automated evidence there is.
- **Only IBM.** What only it finds is listed under its own rules, marked as IBM's. A failure only it raises is a
  warning, and one it asks a person to verify is an advisory, so it never stops a run on its own.
- **Only the others.** The run says how many problems the engine or axe-core raised and IBM did not.
- **Optional, and asked for.** It runs only when turned on, from the engine's own cache or `a11y.ibmPath`, never
  fetched during a run, so the same project gives the same report on every computer. The pinned version's SHA-384
  must match, and the check is whole without it.

### Checked against the W3C's own cases

The W3C publishes, for each Accessibility Conformance Testing (ACT) rule, pages that must pass, pages that must fail,
and pages the rule does not apply to. The engine's own checks run on every case of each rule they stand for, with
axe-core left out, so only the engine's code answers.

- **Every case agrees, or is listed with why.** A disagreement nobody has explained fails the run.
- **Run in CI.** `.github/workflows/act-rules.yml` runs every case on each change to the checks, and once a week.
- **Run it yourself.** `node lib/act-rules.mjs fetch`, then `node lib/act-rules.mjs run`. `node lib/act-rules.mjs rules`
  lists the rules mapped, and why the others are not.

### How sure each finding is

- **Blocker.** Measured on the page against WCAG 2.1 A or AA.
- **Warning.** Read from the code, a contract or a Figma note, and can be wrong.
- **Advisory.** Beyond AA, or for a person to judge.

The check ends with one line, `Verdict: 1 blocker · 2 warnings · 1 advisory · WCAG 2.2 AA`. A must-pass check (`"a11yStrict": true`) never stops on an advisory.

<a id="who-acts-on-each-finding"></a>
### Where each finding is fixed

A criterion is not a task. One criterion often needs work in more than one place, and a single finding can owe a step
in two: a colour pair is picked in Figma, then used in the code. Each task says the place, never a person, because
whoever works there does it, an agent included.

| Where | What is done there |
|---|---|
| In Figma | Colour pairs, focus states, target sizes, a visible label, a role not stated yet |
| In the code | Markup, ARIA, keyboard, focus, ids, reading order, and the words and pages the code holds: alternative text, a label, a heading, a page title, captions |
| By hand | What no machine decides: whether a heading describes its section, whether an error says how to put it right |

- **The same words everywhere.** The check in the terminal, every page of the control center and the comparison of
  Figma with the code use these. A difference where either side could be right says `In Figma or in the code`.
- **It comes from the finding, not the criterion.** Each kind of finding names the places it owes work in, and what
  is done in each. A kind that names none is in the code, in one step.
- **Two places, in order.** Where a finding owes a step in Figma and one in the code, each is a task of its own and
  the second says which step it is (`2/2`), so a task read on its own still says it follows another. A system with no
  Figma has one task, in the code.
- **It travels with the result.** Every finding in `a11y.json` carries its tasks, each with its place (`figma`, `code`
  or `person`), so an agent reading the file knows where to work.
- **Where it shows.** The check prints the tasks under each finding, and ends with a count per place. On the
  Accessibility page and on a component's Accessibility area each criterion is one row per place, with a **Where**
  column and a filter by place.

### What a person checks by hand

Nine criteria only a person can decide, and two more the checks try but a person settles. The engine says what to
look at, **how to look at it**, and keeps the answer only while it is still true.

- **A few short steps, per criterion.** Each one says the two or three things to do before judging: zoom the page to
  200% and see whether the text blurs, make the field fail and read the message, walk the flow from its first step.
  They are the same for everyone, so two people checking the same criterion check the same way.
- **What to do when it fails.** The last step says to leave it unchecked and whose task it becomes, rather than
  pretending every check ends in a pass.
- **Say you checked it.** `rms-design-system-engine --checked <component> <criterion> --by "<name>"
  --with "<browser and screen reader>"`. `--with` is free text, said back as it was written: a closed list would be
  wrong the day a new version ships.
- **Why `--with` matters.** A criterion read out loud is only checked for the pair that read it. A check made in
  VoiceOver says nothing about NVDA, and the page no longer lets one stand for the other.
- **It expires on its own.** The record keeps the component as it was (its CSS rules, its contract entry, its source
  file). Change any of them and the row reads *To check again*, saying who checked it before and with what.
- **It is their word, and the page says so.** Nothing confirms the screen reader was running, or that it said what
  the person reports. The row reads *Done* — their word is what the criterion asks for — and says whose word it is,
  what they checked with (or that they did not say), and that the engine measured none of it. Where every other row
  names the measurement it came from, this one reads *A person's word (QA, 5 Nov)*.
- **What meeting the standard rests on.** When a component meets WCAG 2.2 at A and AA, the badge adds how many of
  its criteria rest on a person's word, so nobody reads the claim as measured throughout. A conformance report has to
  know the difference, and this is where it comes from.

### Only what changed is tried again

- **Each page's results are kept.** They are saved under what the page rests on: its components and your CSS, your settings, and the check itself.
- **A token change tries only the components that use it.** Each component is signed with its own CSS rules and the tokens they reach, through `var()` and in every brand. A colour changed in Figma tries again only the components that show it.
- **A token the whole page shares tries every component.** That is a token the control center's frame or your global CSS uses (a page background, the body text).
- **An unchanged page is not opened again.** The next run puts its results back, and the report says how many pages it reused. When nothing changed, no browser opens and the check takes seconds.
- **An engine update tries again only what it could have changed.** Results are signed by what decides them: the
  checks, the thresholds, the rules they run and the in-page script. What a finding is called, why it matters,
  what to do about it and who does it are words, kept apart and left out of the signature, so a reworded finding
  never makes a whole system check itself again. A comment on a line of its own is left out too; one after code
  is kept, because finding where it really begins means reading the strings around it, and a signature that
  guessed wrong would put back results the engine should have checked again.
- **A change is tried at once.** A control center is checked a few components a page, so a change to one component tries only its page again.
- **An engine update re-checks only what it changes.** The check is signed by the parts of the engine that measure: a new page in the control center, or how the browser is driven, keeps every result. A component whose name is not valid CSS is said not checked once, and its page is still kept.
- **A change to your CSS's comments or spacing keeps every result.** Only the rules count.
- **A change to the control center's own screens keeps every result.** The Status table, the Documentation panel and the other screens around the components never reach what the check measures. When only that CSS changed, each part's page is opened just long enough to read what surrounds its components, and its results are put back. A change around a component (its stage, the page behind it) still tries it again.
- **The report says why a page was tried again:** the check changed, the CSS every component shares changed, which components changed and the tokens that moved them, or it was never checked before.
- **Several pages are tried at once.** When many need trying, a few browsers share them out (`a11y.parallel`, by default a quarter of the computer's cores, and only as many as its memory holds: one browser on 16 GB, so that run tries every page itself). A browser that ends with nothing kept is said in the report, with its last line. One that closes while it checks a part costs only that part: the line says what failed, how Chrome ended and the memory free, and a new browser goes on with the next, and the report is the same as one browser's.
- **A large library fits in Node's usual memory.** The page cut in parts is read once for all of them, in the run and in each browser's copy. A run that still comes close to Node's limit stops and says so in plain words, with the size to give it (`node --max-old-space-size=8192 …`), and so does a browser's copy that ran out; the size given to the run reaches its copies too.
- **Each part lays out only its own components.** The control center's own screens (Status, Activity, Documentation) are left out of a part's page. They hold a copy of every component, and on a big guide laying them out made each part slow, until the browser stopped answering.
- **A run stays inside its time.** The browsers that share the parts, and then the run itself, each stop on their own before `a11y.timeoutSec` runs out. What they checked is kept, so the next run goes on from there.
- **Each page gets time for each component it draws.** That holds for a part of the control center, and for the page your own build draws with every component in each variant. On a large system that page used to get one page's time, so it was stopped halfway on every run, even a run of one component.
- **Your build's page is checked beside the parts.** It gets a browser of its own and its own time, while the parts are shared out. Your build is started once, never once per browser.
- **Firefox and WebKit take the time that is left.** Their pass reloads the page for each component in each browser, so on a large guide it may not reach every component in one run. It starts none past the run's time, keeps what an earlier run found for the rest, and the next run tries those first.
- **A stopped run says where it was.** It names the page it was on and how many of that page's checks were done, so a slow system is told apart from a stuck check.
- **A check of a few components opens only their parts.** `--component` no longer goes through the whole guide to reach them.
- **Live pages are always tried.** A page from a dev server or a link can change without the engine knowing, so it is never reused.
- `--fresh` (or `a11y.reuse: false`) tries every page again.

### What a score was read from

A score can go up because a problem was fixed, or because the part with the problem was not checked. Each result now says which.

- **With each score**, how many components, states, themes, pages and WCAG criteria it was read from. You see it in the report, in the summary for your merge request, in `--health`, and in the Info panel of the Status and Accessibility pages (the i beside the title).
- **When a run read less than the one before**, it says so with the score. It names what was left out and why, and counts the blockers again on what both runs read.
- **A component you removed is not left out.** The engine looks at your Figma file and your code. When neither has the component any more, it is said apart. When that list cannot be read, the component counts as left out.
- **A run that stopped halfway never replaces a whole one.** Neither does a run of a few components (`--component`). The last whole result stays, with its date, and the Info panel says the later run is not counted.
- **Results kept before this was recorded** say nothing of what they read. The next run says the two cannot be compared, and never assumes they match.

### Accessibility never gets worse

A conformance claim holds only if the next release keeps it. So a merge request (GitLab) or pull request (GitHub) can fail when it adds an accessibility problem the last build did not have.

- **What it compares.** This run's accessibility result with the one the last build on the base branch kept.
- **Only blockers count.** A warning or an advisory never fails it.
- **Only components and products' pages.** A finding on the page around them is left out, and so are prototypes.
- **Old problems are not new.** A blocker the base branch already had is ignored, even when its measured value moves.
- **Each blocker is keyed the same way every time.** By its component or product page, the element and its variant, the state, the colour mode, the WCAG criterion and the kind of problem.

What you get:

| Situation | Exit | What it says |
|---|---|---|
| A new blocker | 1 | Each one, such as `new: cardTile, disabled (Light), 1.4.3 contrast 3.1:1` |
| No new blocker | 0 | That, and each blocker fixed since, as good news |
| No build kept a result yet | 0 | That there is nothing to compare, so it passes |
| This run has no result of its own | 2 | That the check did not measure anything, so nothing can be compared |

- **Anything this run did not read** (a component, a theme, a state) is listed as not checked, never as fixed.
- **A component you removed** takes its blockers with it. They are listed as removed, never as fixed.
- **A record kept before builds said what they read** cannot tell fixed from not checked, so its missing blockers are listed as not found.
- **`--record` keeps the better record.** A build that stopped halfway, or checked a few components only, leaves the last one in place and says so.
- **It only reports.** It never changes your code. Your pipeline decides what a failing exit stops.

#### Set it up in CI

Two steps, both after the audit:

1. **On the base branch**, keep each build's result: `rms-design-system-engine --a11y-no-worse --record`. It writes `.design-system-engine-out/a11y-last-build.json`.
2. **On each merge request or pull request**, compare: `rms-design-system-engine --a11y-no-worse`.

The pipeline carries the file from the base branch to each merge request: as the last job's artifact on GitLab, in the cache on GitHub.

GitLab (`.gitlab-ci.yml`):

```yaml
.a11y:
  image: node:24-bookworm
  variables:
    CHROME_PATH: /usr/bin/chromium
  before_script:
    - apt-get update -qq && apt-get install -y -qq chromium > /dev/null
    - git clone --depth 1 https://github.com/rafaelmatosdasilva/rms-design-system-engine.git ../engine

a11y-keep:
  extends: .a11y
  script:
    - node ../engine/audit.mjs --only accessibility || true
    - node ../engine/audit.mjs --a11y-no-worse --record
  artifacts:
    paths: [.design-system-engine-out/a11y-last-build.json]
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

a11y-no-worse:
  extends: .a11y
  script:
    - mkdir -p .design-system-engine-out
    - 'curl -fsSL -H "JOB-TOKEN: $CI_JOB_TOKEN" -o .design-system-engine-out/a11y-last-build.json "$CI_API_V4_URL/projects/$CI_PROJECT_ID/jobs/artifacts/$CI_DEFAULT_BRANCH/raw/.design-system-engine-out/a11y-last-build.json?job=a11y-keep" || true'
    - node ../engine/audit.mjs --only accessibility || true
    - node ../engine/audit.mjs --a11y-no-worse
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
```

GitLab keeps the artifact of the latest successful job on each branch, so the merge request reads the base branch's last one. Before the first, nothing is fetched and the check passes, saying so.

GitHub (`.github/workflows/a11y-no-worse.yml`):

```yaml
name: accessibility never gets worse
on:
  push:
    branches: [main]
  pull_request:
jobs:
  a11y:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: git clone --depth 1 https://github.com/rafaelmatosdasilva/rms-design-system-engine.git ../engine
      - uses: actions/cache/restore@v4
        with:
          path: .design-system-engine-out
          key: a11y-main-${{ github.sha }}
          restore-keys: a11y-main-
      - run: node ../engine/audit.mjs --only accessibility || true
      - if: github.event_name == 'pull_request'
        run: node ../engine/audit.mjs --a11y-no-worse
      - if: github.event_name == 'push'
        run: node ../engine/audit.mjs --a11y-no-worse --record
      - if: github.event_name == 'push'
        uses: actions/cache/save@v4
        with:
          path: .design-system-engine-out
          key: a11y-main-${{ github.sha }}
```

GitHub's runners already have Chrome. A pull request can read the caches its base branch saved, and the cache also lets the check reuse the pages that did not change. Name your base branch where it says `main`.

### What the Figma file is missing

Some problems belong to the Figma file. They are found in Figma alone, before any code exists, and listed for whoever keeps it.

- **Contrast.** Each text colour on each surface it is drawn on, in every mode: 4.5:1 for text, 3:1 for an icon or large text.
- **What it is drawn on.** The fill painted right under the text, looked for inside the layers before it too, so a button's fill on the `Background` inside its state instance counts.
- **Pairs the system makes.** A text colour is also measured on the background its name pairs it with, and on every surface when nothing is drawn under it.
- **Not measured, said.** A text on nothing its own component paints, when no surface is known, is said to be unmeasured, never passed. The surfaces are the colours named as one (`surface/…`, `background/…`, an app's own background such as `appBackground`), or the ones `a11y.surfaces` in `ds-config.json` names.
- **Focus.** An interactive component with no focus state, so the code has to invent the focus ring.
- **Focus inside a component made of parts.** An accordion or a time picker is focused on a part inside it. When that part draws its focus, nothing is asked. When the layers inside were not read, it is said as advice, to check, never as a missing state.
- **Focus on each item of a group.** Tabs, radios, segments and a menu's items take focus one by one, so the focus state belongs on the item. An item with no focus state is found, named with the group it is in, even when its name says no control. A group whose items all draw focus needs no focus state of its own.
- **Focus ring.** A ring drawn in the focus state is held to 3:1 against every surface, in every mode.
- **A control's edge.** A field, a dropdown, a checkbox, a radio, a switch or a slider is found by its edge, not its words. A name that could mean something else (a toggle, a stepper, a field shown read-only) counts only when the code confirms an input. The capture reads these edges for the components whose name says they take input, so the answers Figma sends stay small. In each variant that is not disabled, at least one of its layers (its fill or its border) must reach 3:1 against what is painted under it, in every mode (WCAG 1.4.11). On nothing of its own, it is held against every surface the system defines. A button or a chip with its own words needs no edge.
- **Target size.** A control under 24 by 24 pixels in any variant a person can use. Both sides are measured, and the finding says both when both are short. A width that stretches to fill its parent is the parent's to set, so it is left out.
- **Which components are controls.** Figma's `Role:` note says it first. Then the code, once the browser has measured it: a component that is itself a control there (Tab reaches it, or it has a control's role) is one, whatever its name. A measurement never rules one out: it may have tried a disabled variant, and a dialog's facts are its first button's. Otherwise its name says it:
  - a control's name (`iconButton`, `textField`), or the type first (`buttonBold`, `fieldPlain`);
  - the last part of a path (`nav/TabCompact` is a tab);
  - a row of what opens to pick from is what is picked (`dropdownPickerRow` is an option, `menuRow` a menu item);
  - a segmented control is a radio group;
  - a group or a part of controls is not one (`checkboxStack`, `tabBar`), nor a spacer, nor a layer painted behind a control and drawn hovered at most (`glowLayerField`);
  - a name that starts with a container and ends on a control names the container (`dialogLink` is a dialog);
  - a word that names other things too (a stepper, a toggle, a field shown read-only) counts only when the code confirms it;
  - last, its states: a component drawn hovered, pressed, focused or disabled is something a person operates, whatever its name (a menu entry, a card that opens), unless its name ends on a part (a row's background, a label).
- **Role.** A control with no `Role:` note: the note says which role the code gives it.
- **Name.** A control that shows no words and has no note naming it (`aria-label: "Close"`).
- **Error.** An error state with no message, so the error is shown by colour alone.
- **Advice, apart from WCAG's failures.** What the code needs to be told and Figma does not say, listed after the failures and on a frame of its own on the design team's to do page ("Advice for the Figma file"):
  - text smaller than the system allows (`a11y.minTextPx` in `ds-config.json`, 12 pixels when unset), in any variant, with its layer named;
  - an image with no note for its alt text, or to say it is decorative;
  - a disabled variant that says nowhere why it is disabled (no note, no helper or tooltip text);
  - a control with no hover, pressed or disabled state, and no error state for one that takes input;
  - a control with no accessibility note at all, and nothing about it in its description.
- **What passed, and by how much.** A check with no failure says the pass nearest to failing, with its value: the smallest control at 24 pixels or more, the smallest text at the least size, and the colour pair nearest its ratio. A pass by a hair is seen before it becomes a failure.
- **Reading order.** Words placed by hand in another layer order than they are seen in, so the code built from the layers reads in another order (WCAG 1.3.2). A frame in auto layout is always in order, artwork is never read, and labels that share no row or column (round a chart) have no order to keep.

Each gap reaches the design team:

- **In the control center.** A gap of a component with no page of its own is a row of the Accessibility page, called what it is about: the criterion it fails, or what the advice is about (`Figma, states not drawn`). The row names the part and opens it in Figma. Advice is there to review, never an issue.
- **In Figma.** `--figma-edits` puts each one on the page "Design system to do", in a frame "Accessibility the design owes": one card per gap, with its WCAG criterion and its fix. It is written only after you say yes, and afresh each time, so what is fixed clears.
- **On the control center.** Each one is on its component's Accessibility list and on the Status page, as a task in Figma.

The same contrast and target-size checks reach the screens your team designs too, not only the components, once they are read (`--figma-a11y`).

- **A task each.** Each problem on a screen is a task on the control center, for whoever keeps the Figma file, under its WCAG criterion and its screen.
- **What was measured.** The panel says what the check found, such as the two colours and their ratio.
- **Its layer, one click away.** See in Figma opens the layer it is on, in a tab of its own, so it is fixed there like any other Figma task.

Meanwhile Claude writes a visible focus ring and leaves the words of an error message or a name to you. `"designA11y": false` in `ds-config.json` turns this off.

### What it cannot tell you

An automated check finds many failures, but it cannot show that a product meets WCAG.

- **Meaning.** Whether a label, an error message or a heading makes sense is for a person to judge.
- **Whole tasks.** Whether someone using a screen reader or only a keyboard can finish a flow from start to end is tried by a person.
- **Where it shows.** These are listed as By hand on the Accessibility page, and a row stays open until someone says it was checked.
