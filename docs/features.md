# Features and capabilities

What the engine does for design and product teams. Every part reads the same knowledge about your system, so what one learns, the others use. Each part says what to ask Claude Code for it, in its **What to ask** table, and [Set up](#set-up) has the requests that set the engine up. How each part works is in the [technical documentation](README.md). The page is also the roadmap: the parts marked Coming soon are what comes next.

**On this page**

| Feature | What it does | Status |
|---|---|---|
| [Publish a living control center](#publish-a-living-control-center) | Everything your system holds in one place, its status, accessibility, docs, activity and the products using it, with who acts on each. | Ready to use |
| [Check your Figma library rules](#check-your-figma-library-rules) | The patterns, architecture and rules your Figma library is built on, each break listed, with a score for how well you follow them. | Ready to use |
| [Lint your codebase rules](#lint-your-codebase-rules) | The patterns, architecture and rules your codebase is built on, each break listed, with a score for how well you follow them. | Ready to use |
| [Measure Figma-code parity](#measure-figma-code-parity) | Every difference between Figma and the code in colours, sizes, states and spacing, in every mode, with who fixes it. | Ready to use |
| [Test accessibility](#test-accessibility) | Contrast, keyboard focus, touch targets and zoom on every component and state, each failure tied to its WCAG criterion. | Ready to use |
| [Write component specs](#write-component-specs) | One contract per component, its props, states, tokens and decisions, that developers and AI agents build from without guessing. | Ready to use |
| [Maintain usage guidelines](#maintain-usage-guidelines) | The intent layer, why each component exists and when to use it, kept current where your docs live, with drafts for the gaps. | Ready to use |
| [Follow your team's activity](#follow-your-teams-activity) | Every change to Figma, code, docs and products, with its author, date and release, and every decision with its reason, checked for being still true, followed and without contradiction. | Ready to use |
| [Try components in a playground](#try-components-in-a-playground) | A component's props changed live, in every state and theme, as the code draws it, for design review and visual and functional QA. | Ready to use |
| [Ask your system in plain language](#ask-your-system-in-plain-language) | Questions about your components, tokens, status and the engine, asked in the control center or your terminal and answered on the spot, with nothing sent. | Ready to use |
| [Design themes over your system](#design-themes-over-your-system) | A new theme over your system's tokens, its colours, type, corners and spacing, set live in light and dark and kept readable. | Ready to use |
| [Track adoption across your products](#track-adoption-across-your-products) | Which components and tokens your products use, change or rebuild, day by day, with the version each product is on and what it asks of your system. | Early development |
| [Turn Figma into code](#turn-figma-into-code) | A Figma-only system turned into code, piece by piece, from Figma's exact names and values, with each piece checked once built. | Coming soon |
| [Turn code into Figma](#turn-code-into-figma) | A component, pattern or template that exists only in your code, drawn in Figma from your own variables and components, for review. | Coming soon |
| [Build from your documentation](#build-from-your-documentation) | Your variables, text styles and components with their variants, built in Figma and in code from your docs, the same every time. | Coming soon |
| [Generate in Figma from a prompt](#generate-in-figma-from-a-prompt) | Anything your system holds, a component, pattern, template or foundation, described by you and drawn in Figma from its rules. | Coming soon |
| [Generate in code from a prompt](#generate-in-code-from-a-prompt) | Anything your system holds, a component, pattern, template or foundation, described by you and written in code from its rules. | Coming soon |
| [Prototype with your real components](#prototype-with-your-real-components) | Prototypes built by AI from your real components, each edit checked as it is made, so nothing invented gets past the checks. | Coming soon |

## Set up

Copy a request into Claude Code, or say it in your own words. Each part below has its own **What to ask** table; these set the engine up.

Name a component the way your system does (button primary, Button Primary and primary button all work). When a word fits several components, such as *button* in a system with buttonPrimary and iconButton, Claude asks which one first.

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine set up this project` | Asks where your code and Figma are, then sets the project up |
| `/rms-design-system-engine check the install` | Each problem with the install, and its fix |
| `/rms-design-system-engine use these guidelines <link>` | Your written guidelines from Notion or GitLab, read on every run. A Figma library's link reads its guideline files |
| `/rms-design-system-engine use this intent layer <link or folder>` | Your intent layer (DSDS or Markdown pages on GitLab, GitHub or in a folder of your project, or pages in Notion or Confluence) read into each component's documentation, its contract and `llms.txt`, and a page that says what agents use from it |
| `/rms-design-system-engine refresh the Figma data` | Figma read again, the best way available |
| `/rms-design-system-engine take the hosted token stylesheets again` | The stylesheets your product loads its token values from, downloaded again into one local file, every mode of them, with the address kept so a later run does it by itself |
| `/rms-design-system-engine scan from this Figma branch <Figma link>` | The branch read instead of the main file, so edits on main do not restart a scan |

## Publish a living control center

**Ready to use** · **Why it matters:** Design, engineering and product see the same status, with no doc going stale.

[50 deterministic checks](collaboration.md#what-the-page-is-checked-for)

[How it works](collaboration.md#publish-a-living-control-center)

*Today: it shows only what Figma and the code agree on. Anything still different is a task, not drawn.*

- One site with every token and component of your system.
- For each component: its specs, every variant, parity, accessibility and history. Its playground is [a part of its own](#try-components-in-a-playground).
- A status page: how far each component is in Figma, code, accessibility and documentation.
- An Accessibility page: every WCAG A and AA criterion of every component in one table, filtered by status, level and where it is fixed, with the share of WCAG criteria met at level A and at level AA ([how it is counted](test-accessibility.md#the-accessibility-page)).
- A task list that says where each fix is made and which team owns each component or token layer.
- An Activity page: every change and every decision, with who made it, [a part of its own](#follow-your-teams-activity).
- Foundations: colours, type, spacing, corners, motion and icons, every mode side by side.
- A Templates page: each page template, the components it is made of in Figma's order, whether its code uses each one, and its frame from Figma. A link to the frames your pages are built from fills it (`--templates-from`).
- Products, Usage and Requests pages: who uses your system, how much of it and what they ask for, [a part of its own](#track-adoption-across-your-products).
- One look of its own on every system, with every component, token and preview drawn in your own font and look.
- Read by machines too: the same page as text beside it, an index and one file per component, so an agent given only its address gets the system's own answers.
- Its search answers questions too, in plain words, from the page's own data ([a part of its own](#ask-your-system-in-plain-language)).
- Publishes to GitHub Pages or GitLab Pages on every push, and works on a phone.
- Updates on its own when the intent layer changes: a fix you copy from it into Claude Code is on the published page minutes later, and so is a change made by hand, even in another repository.
- The copy on your computer keeps up with your git, the engine and the code. Once you have built it there, it is built again after each commit and each change you pull in, and after a Claude Code turn once the engine updated or the code it reads moved. It is the quick build, for you to look at, and is never published.
- A team with no CI runner asks for a round when it wants one. It runs only what the change feeds, and publishes to your team's store only a page that changed.
- The page is checked like a product. Every file it links to must be there, its size is shown, and each build compares pictures of its own pages with the last build's.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine build the control center` | The living control center |
| `/rms-design-system-engine check the modal and show it in the control center` | One component's page |
| `/rms-design-system-engine publish the control center for the team` | The job that publishes it on every push |
| `/rms-design-system-engine rebuild my control center` | Your own copy built again, only the parts the change reached |

## Check your Figma library rules

**Ready to use** · **Why it matters:** Every other result is only as good as the file it compares against.

[136 deterministic checks](audit.md#what-the-library-is-checked-for)

[How it works](audit.md#check-your-figma-library-rules)

*Today: it only reads Figma. Renames are applied after you say yes. Every other fix is for your design team to make.*

- Finds values with no token or style, detached instances, missing auto layout and missing descriptions.
- Writes down how your system builds components and tokens (names, properties, layers, variables) and lists the ones that break it, on the control center's Rules page, beside the code's.
- Fixes a component's construction, such as renaming its layers, after you say yes.
- Compares components of one kind, so every button sets its states and names its options the same way.
- Names each auto-layout frame after the code's own layout part it is laid out as (a stack, a cluster), so `Frame 47` comes back into code as what it is.
- Says when the file is not reliable enough to compare, before any result.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine how does our system build a component in Figma?` | Its construction rules (names, properties, variants, layers, auto layout, variables), each with how many components follow it, and the questions only your team can answer |
| `/rms-design-system-engine fix the construction of the chip in Figma` | What the chip must change to follow how your system builds components, renamed in Figma after you say yes |
| `/rms-design-system-engine take back the last change in Figma` | What the way back puts back, and once you say yes, the file as it was before |

## Lint your codebase rules

**Ready to use** · **Why it matters:** The token layer is where a system ages badly, and shortcuts in products pile up. Both are cheapest to put right early.

[54 deterministic checks](audit.md#what-it-finds)

[How it works](audit.md#lint-your-codebase-rules)

*Today: everything here is advice and fails no run, except values written by hand, whose count may only go down, a push whose change uses something with a finding, a story that sets a value its component no longer takes, a rule every component once followed, a deprecation past its one release of grace, and a token removed or its deprecation changed without warning since your last release.*

**In your tokens and themes**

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

**In your apps' code**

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
- Names faults in a component's own code that show only when a screen uses it, such as a click that fires twice. *(Coming soon)*
- Keeps what the system lacks on a list for your design team, and sends it to Figma as to-do cards after you say yes. *(Coming soon)*
- Renames a token everywhere in one change, with a patch for each product. *(Coming soon)*
- Lists every place still using a retired component or token, with what to use instead. *(Coming soon)*
- Tells each product which system version it runs, and what a newer one changes for it, in its code and its docs. *(Coming soon)*
- Names a product late to move on the Status page, for its own team. *(Coming soon)*
- Opens one issue per difference in your tracker, and closes it once it is fixed. *(Coming soon)*
- Reviews the screens a product builds with the system as pages, and scores each out of 10. *(Coming soon)*
- Reads products kept in their own repositories. *(Coming soon)*
- Plans a product's move onto the system: each value typed by hand, copied style and own version of a component, and the version it runs, answered as use the system's, ask the system, keep with a reason, or move up a version, with who acts, a size, and steps that each end on the check that says done. *(Coming soon)*
- Measures what a product uses of the system from its running pages, at a desktop's and a phone's width, when its code is out of reach or to check what its build adds: the system's components on the page, and each value the system's or typed by hand, beside what its code read says.
- Hands a renamed prop or value back with its way across: the old name kept as a deprecated alias, a patch for each product and the version that removes it.
- Finds the same job built differently across products, such as a create flow, and asks whether each difference is earned.
- Drafts a proposal when two or more products work around the same thing, such as overriding a component's padding or detaching it in Figma, and keeps each rejected one with its reason.
- Offers back to its product a system component only one product uses, or one whose own code carries a product's words, with who uses it and since when, to promote, send back or keep. Every proposal, either way, asks the same four questions.
- Says how healthy your system is in sixteen questions, from Facts to Evaluation, each answered from its evidence with what changed since last time.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine does the engine flag tokens nothing uses, or near duplicates?` | A short, plain answer for each, from what the engine keeps written down: what is checked, what is left alone, whether it fails a check or is only advice, and the page that says it in full |
| `/rms-design-system-engine write the generated UI to ui.json and check it against the design system` | Each component, prop or value the generated UI uses that your system does not have |
| `/rms-design-system-engine what do our products keep working around?` | Each override or detach that repeats in two or more products, drafted as a proposal with where it was seen and what it would reach, for a person to accept, reject or send to research |
| `/rms-design-system-engine what do our products need from the design system?` | Everything your products ask of the system in one list, from the requests, the shared workarounds and the adoption plans: each need once, with the products that have it, whether it is in their design or their code and in how many places, the one most products share first. A decision on a need answers it everywhere |
| `/rms-design-system-engine how healthy is our design system?` | An answer to each of sixteen questions (is the data current, do Figma and the code agree, is each component explained, do the corrections you make stay fixed, do agents build with it well and more), with its evidence, the command for any it could not answer, and what changed since the last report |
| `/rms-design-system-engine how is shop doing?` | The shop product's own health: nine questions (built from the system, pages in order, pages drawn whole, other hosts, accessibility, tests, release, page weight, measuring), each with its evidence and what was not seen |
| `/rms-design-system-engine draw shop's screens from the system` | Each of shop's built pages drawn from the system's components, each region's parts marked the system's, the product's own or a stand-in, and the screens that drifted since last time |
| `/rms-design-system-engine make an adoption plan for shop` | What it takes to bring that product onto the system, in steps, each item with who acts, its size and its places, and the check that says each step is done |
| `/rms-design-system-engine what does shop use of the system on its running pages?` | The system's components shop's pages show at a desktop's and a phone's width, the values that are the system's and the ones typed by hand, beside what shop's code says, and what only one side shows |
| `/rms-design-system-engine how does our code build a component?` | Its construction rules in the code (files, props, states, class names, tokens, shadows and corners), each with how many components follow it and which do not |

## Measure Figma-code parity

**Ready to use** · **Why it matters:** No more visual QA by eye. Drift is caught before release, not by users.

[25 deterministic checks](audit.md#the-gates)

[How it works](audit.md#measure-figma-code-parity)

*Today: each component is measured in a real browser. Components with no page to open are drawn straight from their own code, which works for most React and Vue components, not yet for all. One that cannot be drawn says why.*

- Compares every colour, size, font, shadow and duration with Figma, in every mode (light and dark, phone and desktop).
- Checks each component's options, defaults and states: hover, focus, pressed, disabled and selected.
- Measures heights, spacing, corners and alignment as a browser draws them, not with a screenshot.
- Finds the code file of each Figma component on its own, so nobody writes a map.
- Checks icons, slots and the parts inside each component.
- Compares what each property may hold, so a Figma text that takes words and a code prop that takes anything are a difference, not a match.
- Compares a turned part at its angle, an icon's box and its glyph as two sizes, and a font by its face, however each side names it.
- Reads Tailwind classes as fully as CSS: each variant, state and mode, type, shadow and motion, from a v4 `@theme` or a v3 `tailwind.config`.
- Checks that a brand changes only values, never which parts a component draws or how they are laid out.
- Compares each brand in Figma with the brand's own stylesheet in the code, variable by variable and mode by mode: a brand the code lacks, a value it does not set, and one it sets otherwise.
- Warns when a Figma frame changed since the version you approved.
- Puts every difference in one list, with where it is fixed: in Figma or in the code.
- Works out which one is right when Figma, the code and the docs disagree, without asking anyone: from which side had each component first (your team's record of Figma reads and git, with no token; sharper with a Figma token) and from token values one side holds rounded from the other's, it takes Figma, the code, or split (Figma for names and structure, the code for values and behaviour), and every report says which side it took and the facts behind it. When those facts do not point one way, Figma leads as before and the report says it is the engine's default, then lists what the audit shows about each side, by names and structure, values and behaviour, and activity and use: components and props on one side only, names off the system's own pattern, variables one side has and the other lacks, modes the code fills with another mode's value, Figma values the code wrote by hand, values one side changed first or rounded, how often each side changed, and whether the products use the code. A team can still write its own choice (Figma, the code, split or the docs), which comes first.
- Looks at a system as it is, untidy or never set up, and says where Figma, the code and the docs already disagree, with nothing written in your project.
- Runs 25 checks, called gates, each listed in the [technical documentation](audit.md#the-gates).
- Compares how components move and what they draw beyond their colours, such as shadows and blurs.
- Holds each component to its own last build on your main branch, as pictures in every mode and state: a pull request says which changed and by how much, and fails past your threshold once you make it binding. A browser update is told apart from a change in a component.
- Checks each product page against its Figma screen: which components, their order, spacing and alignment. *(Coming soon)*

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine check everything` | Every check, a summary and every difference in `differences.md` |
| `/rms-design-system-engine check the button` | The same, for one component |
| `/rms-design-system-engine check the button against Figma, without accessibility` | Every check against Figma, without accessibility |
| `/rms-design-system-engine run only the token values check` | One check, by number or name |
| `/rms-design-system-engine which component should I fix first?` | The component with the most left to fix |
| `/rms-design-system-engine what did the last audit find?` | The last run's summary again, with nothing run anew |
| `/rms-design-system-engine accept the chip radius as known debt` | One known difference accepted, the rest still checked |
| `/rms-design-system-engine keep the chip height on purpose because the product needs a larger tap target` | One difference kept with your reason, never failing a check |
| `/rms-design-system-engine look at my system without changing anything` | Where Figma, the code and the docs already disagree, what to fix first and who would change it, with nothing written in your project, not even its setup |
| `/rms-design-system-engine the code is right` | Your team's answer to which one is right, saved once: every difference then says which side changes |

## Test accessibility

**Ready to use** · **Why it matters:** Problems are fixed once, in the component, not in every screen later.

[48 deterministic checks](test-accessibility.md#each-check-it-runs)

[How it works](test-accessibility.md#test-accessibility)

*Today: automated checks against WCAG 2.2 A and AA. They find many failures, but they cannot prove a product meets WCAG or judge whether its words make sense. What a screen reader says is read from the browser, and from VoiceOver or NVDA themselves only when you ask.*

- Tries every component in a real browser, in every state and colour mode.
- Measures contrast against what is really painted behind the text.
- Answers each contrast failure with the system's own colour that passes in every mode, its own scale first: the variable to bind in Figma, and a patch at the line in the code. When no colour passes, it says so, as a gap for the design team.
- Measures every text and background pair in each brand, in every mode, in the colours the brand gives, and says a pair that fails only in a brand.
- Follows the Tab key through each page to find traps, lost focus and controls a keyboard never reaches.
- Measures touch targets, on the page and again on a small 320 pixel screen.
- Checks reading needs: text spacing, zoom, high-contrast mode and colour blindness.
- Says how sure each finding is: blocker, warning or advisory, in one verdict per component.
- Turns each finding into a task that says where it is done: in Figma, in the code, or by hand. One criterion often needs two of them (a colour pair is picked in Figma, then used in the code), so each is its own task, in order. The control center filters by place, so a team sees only the work it does there.
- Tells a person how to check what no machine can decide: a few short steps per criterion (zoom to 200%, try to select the text), the command that records it, and who checked, when and with which browser and screen reader. The record expires on its own when the component changes, and the page says it is to check again. It is shown as their word, not a measurement, and what meets the standard says how much of it rests on one.
- Sorts the judgement calls for whoever checks them, when you ask: a model reads your headings, labels, link words and error messages and lists the ones worth looking at first, with why. It decides nothing — no criterion passes or fails on it.
- Listens with a real screen reader when you ask: VoiceOver on a Mac or NVDA on Windows is moved through each control of each component, and what it said is held against the name, role and states the browser gives. A measurement of one reader, shown on the 4.1.2 row. It never turns a setting of your computer on.
- Tries what a browser decides in Firefox and Safari as well as Chrome: what Tab reaches, whether the focus shows, reflow, zoom, text spacing and target size. Only what differs from Chrome is said, and each row says which browser answered it.
- Tries what belongs to a page across your products' own pages: a title and a language, a page that works both ways up, a skip link, the same navigation and help in the same place, more than one way of finding a page, and a flow that never asks twice. What only a person can decide, such as a payment step, is left to a person.
- Walks a flow for real when you ask it to: each step filled in and sent, so a field asked twice is a finding and not a question. It never types a password or a card number, and stops before a step that pays, signs or deletes.
- Checks the Figma file alone, before any code exists: text contrast in every mode, a focus ring, 24 pixel targets, and a note for each role and name.
- Puts each gap the Figma file has on the design team's to do list in Figma, once you say yes.
- Tries again only what changed, so a second run takes seconds.
- Fails a merge request or pull request that adds an accessibility blocker the last build did not have, and says what it fixed.
- Checks your designed screens in Figma for contrast and target size. *(Coming soon)*

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine check the accessibility of the button` | WCAG 2.2 A and AA in a real browser, with axe-core |
| `/rms-design-system-engine check the accessibility of our pages and flows` | What belongs to a page, tried across your product's own pages |
| `/rms-design-system-engine walk our checkout flow and check nothing is asked twice` | The flow filled in and sent step by step, with what it asks for again |
| `/rms-design-system-engine badge 1.3.3 is checked` | A criterion marked as checked by a person |
| `/rms-design-system-engine judge the wordings of our components` | The headings, labels, links and error messages a person should look at first |
| `/rms-design-system-engine listen to our components with VoiceOver` | What VoiceOver said on each control, and each one said apart from what the browser gives |

## Write component specs

**Ready to use** · **Why it matters:** Developers and AI tools build from the same spec, and nobody keeps it up to date by hand.

[21 deterministic checks](documentation.md#what-the-specs-are-checked-for)

[How it works](documentation.md#write-component-specs)

*Today: contracts are rewritten on every run. A component with no description is listed, since a description is what an agent reads first.*

- Writes a contract for each component: its props, variants, states, tokens and the components it nests, from Figma and the code.
- Writes the one file AI tools read, with what to use, what each token is for and what was already decided against.
- Pairs each text colour with the surface it was made for, so nobody picks a different grey on every card.
- Publishes the contracts to a shared repository.
- Packs the contracts, `llms.txt`, the tokens and the rules into each release of your package, as a patch you apply. A product's agent then reads the version that product installed, never a newer one.
- Writes the whole system in the DSDS format for teams that document their system that way: components, tokens and themes, the patterns and foundations of your pages, and the rules they share, in the DSDS version your pages use.
- Writes the contracts in the open component specs format too: each component's parts, props, slots and the tokens each part uses.
- Exports your tokens straight from a Figma file, with no project, as CSS, SCSS, DTCG JSON, Style Dictionary, Tokens Studio or a WordPress `theme.json`: every mode, and aliases kept as references.
- Gives each theme back in your own token files too: same names, order, comments and units, with only the values you changed different.
- Checks each export against its own format's rules, then reads it back into your tokens, and names any token it lost, changed or dropped a mode of.
- Writes your system as a WordPress theme, only what `theme.json` can say: your tokens as presets the editor offers, your button, link, headings, caption, citation, divider, quote, table and disclosure as its styles, a style variation for each other look, and a patch that brings your theme in line, or applied to it when you choose.
- Records each breaking change as a release of the system, so products know what moved.
- Shows on a merge request or pull request what it changes in each contract, what breaks and which products use the component.
- Checks your Figma Code Connect mappings against the contracts.
- Finds an option typed as any text where the component only answers to a few values, and offers the closed list to write, in Vue, React, Angular and Web Components alike.
- Drafts a Figma Code Connect file for each component that has none, from what its contract pairs. A person checks it and publishes it.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine which props does the badge take?` | A component's props and where it is used, or a token's values |
| `/rms-design-system-engine draft the Code Connect files` | A draft Code Connect file for each component that has none, from its contract, in the engine's own folder, with a TODO for what a person decides |
| `/rms-design-system-engine pack the agent files into our releases` | A patch that adds one folder to what your package publishes, the list of every file that would ship and everything left out. You apply it with the release |
| `/rms-design-system-engine point Shop's agents at the release it installed` | The short block for the product's own instruction file, as a patch for its team |
| `/rms-design-system-engine export the tokens from Figma as SCSS` | `tokens/_tokens.scss` with every token and every mode, read from the Figma file as it is now. Nothing is set up, and only the link is asked |
| `/rms-design-system-engine export the tokens from Figma in every format` | The same tokens as CSS, SCSS, DTCG JSON, Style Dictionary, Tokens Studio and a WordPress `theme.json`, in `tokens/` |
| `/rms-design-system-engine export the Figma tokens to WordPress` | Figma's variables and components read again, then a `theme.json` with your components as its styles and a style variation per mode, with no control center built. In a folder with nothing set up, only the Figma link is asked |
| `/rms-design-system-engine export the Figma tokens to our WordPress theme in <folder>` | The same, after you are asked whether to change the theme itself or only get a patch that brings its own files in line, for you to apply |

## Maintain usage guidelines

**Ready to use** · **Why it matters:** What designers know becomes something teammates and agents can read.

[43 deterministic checks](documentation.md#what-the-guidelines-are-checked-for)

[How it works](documentation.md#maintain-usage-guidelines)

*Today: it reads DSDS or Markdown and MDX pages from GitLab, GitHub (Enterprise too) or a folder in your project, pages kept in Notion or Confluence, and the guideline files a Figma library keeps. Its own fixes go back where the layer lives, in its own format: a commit or a merge request on GitLab, a commit or a pull request on GitHub, or the pages in your folder rewritten for you to commit. Notion, Confluence and Figma are only read: each fix is listed for a person to make there. The engine writes only what it is sure of. Everything else is a draft for a person to approve.*

- Reads your documentation where it already lives: a docs folder, a documentation site's pages, the `.mdx` beside each component, a Notion or Confluence page and the pages under it, or the guideline files of your Figma library. A component's usage, accessibility and style tabs become one page, and Do and Don't examples become when to use it and when not.
- Reads what your engineers wrote in the code too: a component's own comment and the doc comments above its props, used where your pages and Figma say nothing.
- Shows why each component exists, when to use it and when not, beside Figma and the code.
- Writes what it is sure of, such as the element a component renders, and drafts the rest, such as an example, for a person to approve.
- Drafts an example on each page that shows none: the call the products write most, in the code's own syntax, with only what the contract has and where it came from.
- Lists the components with no page, most used first, and starts pages for the first ones, with what they are for and when to use them drafted from their contracts.
- Keeps every decision in one history: differences kept on purpose, proposals answered, what was ruled out and why.
- Marks a page to review again when its component changes after the page was written: what changed and since when. Agents still read the page, with a note beside it. A person confirms it, or edits it.
- Does the same for the team's answers: a decision whose component changed since is marked to review again, confirmed or withdrawn by a person.
- Shows each proposal with every answer it could take and the evidence for each: where it comes from (Figma, the code, the products, your pages, past decisions) and how strong it is.
- Names who decides each thing that waits on a person, from the owners you set, and counts what waits on each.
- Reads your guidelines against each other: rules that contradict, rules written twice and rules nothing can check. Where two sources document the same component (your repository's pages and your Figma library's guideline files), it says where one tells the opposite of the other.
- Says what holds each rule on a page: a check that already enforces it, a guard the edit check could hold it with (written once you say yes), or a person's judgment. A rule too vague to check gets a rewrite a reviewer can check, drafted for your review. Read in English and Portuguese.
- Holds how two components sit together once you say yes: which comes first, what goes between them, and which are never side by side. Read from your pages, decisions and stories.
- Lets you decide each change to a page on its own: new text for the page, changes to rules and the other proposals, each in its own group. Each group has three actions under it, Approve all, Change and Drop all, each copying its decision for Claude Code, and each section gets one draft at most.
- Shows each draft beside where it comes from: the code's prop, the line it says again, or a name only Figma has, flagged so it is not taken for a prop.
- Offers a rewrite for a draft that names a property only Figma has, saying what carries it in the code.
- Holds your good examples, code samples and stories to your own rules, and shows each clash side by side for a person to settle: words your writing rules rule out, code a rule forbids, or two limits for the same thing.
- Flags lists copied into the layer that will go stale, and names the generated file to link instead.
- Reads who each DSDS section is for, where each page came from and the links inside it: what is for agents alone stays off your pages, a page a tool wrote and nobody reviewed counts for less, and a link to something renamed or deleted is flagged.
- Rates how ready your guidance is for AI agents, component by component.
- Gives agents the mistakes that look right, each with why it fails and what to use instead, and suggests the ones your pages leave out, such as a status shown by colour alone.
- Reads how much damage each destructive action does, and checks your screens against it: undo for what can be undone, how long when it is only for a while, and a confirmation with the safe option selected for what is permanent.
- Never overwrites a sentence a person wrote.
- A change to the layer reaches the published control center on its own, checked on the pages it was about.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine the row is a part of the tile list, it is never used on its own` | Recorded on the tile list's page in the intent layer: the row shown and documented inside it, and agents told to place the list |
| `/rms-design-system-engine which mistakes should our docs warn agents about?` | For each component, the mistakes its kind is known for that its page does not say, and each one it says without why it fails or what to use instead |
| `/rms-design-system-engine read the guidelines in our Figma library` | Each of the library's guideline files read as a page of your intent layer, matched to its component, with the files whose changes are not published yet |
| `/rms-design-system-engine rate our guidelines for agents` | How much an agent can take from your guidance: ready, partial or thin, for each component, with what to add |
| `/rms-design-system-engine rate our guidelines and test extraction with a model` | The same, plus a test where a model answers questions from your guidance alone (uses your model tokens) |

<a id="record-design-decisions"></a>

## Follow your team's activity

**Ready to use** · **Why it matters:** Anyone can see what changed, who changed it and why, and nobody rebuilds what the team already ruled out.

[22 deterministic checks](documentation.md#what-it-checks)

[How it works](documentation.md#follow-your-teams-activity)

- Every change in one place: a commit to the code, a read of Figma, a page of your docs, a contract, a theme, and a product that moved to another version.
- Who made each one, when, and the release it shipped in. A change that is in no release yet shows none.
- What it changed: each token's value before and after, and the components it touched.
- As a table or on a timeline, for the whole system or on one component's page, filtered by source, by person and by what it affects.
- Every decision in four kinds: a choice, an option ruled out, an exception kept on purpose or for now, and a decision confirmed after a change.
- Made where you already work: answered in the control center, said to Claude Code, or written in your docs and decision records.
- Saved in your own docs as decision records, one file each, replaced by a newer one and never edited.
- Every decision in Activity, and in each component's own Activity: each decision in one plain sentence, what it affects, its kind, when and who, with what was ruled out leading its card.
- The reason shown beside the prop, token or rule it is about.
- An option already ruled out shows its decision before anyone asks for it again, and is found the moment it comes back in Figma or the code.
- Agents read every decision before they build.
- A value with a recorded reason is held before an agent changes it: the hook shows the decisions that name it, its description in Figma and the last change to it, and the edit waits for your yes.
- The reasons left in commits, merged pull requests, Figma comments and named Figma versions, each offered for you to accept as a decision, so what somebody once explained stops living only in the history.
- Two decisions that contradict each other are shown together, for you to keep one or say that both hold.
- A choice that Figma, the code or a product does not follow says where, with the change to make.
- A reason with a number in it (a contrast, a size, a count of uses) is measured again, and says when it stopped being true.
- A correction you keep says where it holds and where it does not, and one that asks the opposite of another is caught before either is used.
- A decision that names nothing the engine can check says so, and is never guessed.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine record that the tile has no large size, we ruled out a size per page because no screen needs it` | One decision on the tile's page in the intent layer, with what was ruled out and why, in Activity, and given to agents |
| `/rms-design-system-engine find the reasons we never wrote down, in the history` | Every reason somebody wrote in a commit, a pull request, a Figma comment or a named Figma version, with what it is about and who wrote it, each for you to accept as a decision |

## Try components in a playground

**Ready to use** · **Why it matters:** Anyone can try a component in each of its options and themes before using it, with no code to write.

[10 deterministic checks](collaboration.md#what-the-playground-is-checked-for)

[How it works](collaboration.md#try-components-in-a-playground)

*Today: a component your project's own build cannot run is drawn from the markup its source holds, so an icon or a slot there may say it has no place to go.*

- Draws each component from your own markup and CSS, with Figma's props as its controls.
- Every prop has a control or says why not: an icon is chosen from your system's icons, and a slot is filled with sample text or one of your components.
- Two options set together are drawn by the component itself, and the code beside the preview is drawn again to prove it gives the same.
- A Vue, React, Lit, Angular, Svelte or Web Component is drawn by your project's own build, every variant as it renders: its hooks, context, portals and shadow roots run, a custom element written with no library is drawn as Lit's are and needs no Lit, and an Angular one is compiled by your own Angular compiler first (`controlCenter.renderVue`, `controlCenter.renderReact`, `controlCenter.renderLit`, `controlCenter.renderAngular` or `controlCenter.renderSvelte: false` reads the source instead).
- A component whose build cannot run is still shown, from the markup its own source holds: a Vue template, a React return, or a Lit, Angular or plain custom element's own template. The run says which components it could not draw and why.
- Every state, every theme and every breakpoint your Figma file gives.
- Inspect outlines each part, its padding and gap, with the token behind each value.
- It behaves as in your products: your system's own scripts run, a selection moves when you click it, and an overlay opens with its own animation.
- A link keeps what you set, so it opens that exact variant.

## Ask your system in plain language

**Ready to use** · **Why it matters:** Anyone on the team gets an answer about the system in seconds, without knowing which page holds it or waiting for the design system team.

[How it works](collaboration.md#ask-your-system-in-plain-language)

*Today: it answers from what the control center holds and from the engine's own docs. Its answers are as good as what your system documents, and a question worded in an unusual way can still be misread. When it is not certain, it says so.*

- Type a question in the control center's search: Ask comes first, and Enter opens its answer beside the page.
- Which component to use for a job, its props, its tokens, its accessibility, where it differs from Figma, its decisions, its history, whether it is being retired and what replaces it, and the products and components that use it, from the control center's own data.
- The team's written guidance, whole: each component's page and contract, and the pages of no one component (how to write, loading, colours, templates), each line told with the page it stands on. Drafts are left out.
- What a component and each of its props is for in your code's own words, where no guidance is written yet, said as a description and never as guidance.
- Offers up to four questions while you type, made from what is recorded about the component you name, so each one has an answer.
- When it is not certain, it says so and shows the two to four nearest facts it holds, each with the component it is about, instead of one answer that may be wrong.
- Where nothing approved is written about a component, an answer that speaks of something else than what was asked is shown as the nearest it has, never as the answer.
- What changed since the last check: what is new, what is no longer found and what changed, for the whole system or one component, with the components changed meanwhile.
- Offers components with their picture when several could fit a need, so the right one is seen at once.
- Says no when a written rule settles it, with the rule under it.
- Keeps the component of the question before, so "which tokens does it use?" needs no name, and on a component's own page the empty search already offers its questions.
- Says what your documentation lacks for each component: what it is for, when not to use it, its limits, props with no description. Worked out from your own files, never from what people ask.
- Knows what a slot and an event are for, in your code's own words (`@slot`, `@event`, a custom elements manifest), and reads the examples in your stories.
- Learns your team's words for a component: list them once, and "wobbler" finds the component you call that. See [Your team's words](setup.md#your-teams-words-for-a-component).
- Remembers the suggestion you picked and answers the same question with it next time, in your browser only. One click undoes it.
- Tests itself: `--ask --check` asks it questions made from your own data and lists the ones it gets wrong.
- Gives the same answers in a terminal, with `--ask "<question>"` or the question alone, and to an agent, with the MCP server's `ask` tool, both read from the control center already built.
- Offers up to two other questions beside an answer that chooses a component, so the right one is a click away when the first is not what you meant.
- How the engine works and how to do something with it, from the engine's docs as they were when the page was built, each answer linking to where the docs say it.
- Counts and rankings as the page shows them: how many components, tokens and icons there are, and which checks fire most, drawn with the page's own bars.
- Short answers: a title, then three sentences at most. A list of names or values is never cut, and an answer from your data says when that data was read.
- In English and in Portuguese, as you type it.
- Runs in the page, with no model and no account: nothing you ask leaves your computer. The questions it could not answer stay in your browser, for you to clear.

## Design themes over your system

**Ready to use** · **Why it matters:** A team can see its system as a new brand, or a product's own theme, before anyone writes a token.

[How it works](creation.md#design-themes-over-your-system)

- Opens from the **+** on the control center's Themes page, from another theme, a Figma file, a tokens file or scratch.
- Fills the editor in from that file, each token matched to your system's by its name. A note says how many tokens the file gives and how many stay as your system has them.
- Sets the colours, the font, the corners, the spacing, the borders and the shadows, with a preview beside them taking each change live.
- Previews every system on a specimen of its own components, as your code renders them, each checked against the catalog so nothing is invented.
- Works out dark from light the way your system does, so a new colour keeps each step of a scale as light as yours, and every text it sits under stays readable (WCAG AA).
- Click a component on the screen to see the tokens it really draws with, then change one of them alone.
- A theme you make is applied across the whole guide, kept as a file in your own themes folder, and named in the link, so the link opens it.
- Gives a theme you made or changed as the file your system already keeps themes in, ready to drop into your code.
- It changes no code: a theme is tokens over your system, and the team's themes store shares it with everyone.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine make a new theme in the control center` | The control center built, with the **+** that makes a new theme on its Themes page |

## Track adoption across your products

**Early development** · **Why it matters:** The team works on what products use most, and hears what is missing before a product builds its own.

[6 deterministic checks](collaboration.md#what-adoption-is-checked-for)

[How it works](collaboration.md#track-adoption-across-your-products)

*Today: it counts what a product's code shows. A product whose code is not named in the project, or not on this computer, is not counted.*

- How many components and tokens your products use, change, rebuild or never use, day by day, from each product's own git history.
- The version of the system each product is on, how far behind it is, and what an upgrade changes in its code, with the file and line.
- A Products page: each product that uses your system, its version and the components it uses, whether it installs the system or carries a copy of its component files, and under them the components the products go around most, ranked, with what they change. Add one with its repository's link from the page: the engine fetches its code, read-only, with your token when it is private, and keeps it up to date.
- What the products make without your system: values typed by hand, pieces of their own, and components taken apart in Figma.
- What they ask of it: each need once, with every product that has it, the most shared first, for your team to answer.
- A plan to bring one product onto the system, in steps, each with who acts and how it is known to be done.
- What a running product shows, read from its pages in Chrome, when its code is out of reach.
- Saved as CSV files, for one product or all of them, over the dates you choose.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine make an adoption plan for shop` | The steps that bring that product onto the system, each with its places, its size and who acts |
| `/rms-design-system-engine what do the products ask of the system?` | Every need the products share, the most shared first, each waiting for your team's answer |
| `/rms-design-system-engine how is shop doing?` | That product's own health report, each answer with its evidence |
| `/rms-design-system-engine add a product from its repository: github.com/acme/shop` | The product on the Products page, its code fetched and kept up to date |

## Turn Figma into code

**Coming soon** · **Why it matters:** Engineering starts from the designed system, not an interpretation of it.

[How it works](creation.md#turn-figma-into-code)

- With no code yet, lists what to build, in order, instead of failing.
- Gives Claude Figma's exact names and values before it writes the code.
- Writes each component's starting file from what is exact in Figma, as a patch you apply, with what Figma does not say listed in the file.
- Checks every piece once it is built.

## Turn code into Figma

**Coming soon** · **Why it matters:** A component that exists only in code gets a Figma home, so designers can fine-tune it and Figma and the code can be compared.

[How it works](creation.md#turn-code-into-figma)

- Draws a component that exists only in code as a Figma component: its props as properties and variants, its tokens as variables, its parts as layers.
- Starts from the components the control center marks Only in the code.
- Draws a template or a pattern too, as a frame made of the system's own components.
- Uses only the system's own variables, text styles and components. It never makes up a value.
- Shows you every change first. Nothing is written to Figma until you say yes.

## Build from your documentation

**Coming soon** · **Why it matters:** The system lives on as long as it is written down: Figma today, another tool tomorrow, built from the same files.

[How it works](creation.md#build-from-your-documentation)

- Builds your whole library in Figma from your written docs: collections, modes and variables, text styles, and every component with its variants, properties and bound variables.
- Gives each component its own page, with its documentation drawn beside it.
- Writes the same docs as code too: the tokens' CSS and each component's file, the way your components are written.
- Follows the same description every time, so it gives the same library every time. No AI is used in the build, and no AI credit is spent.
- A second run changes only what your docs changed, and nothing when nothing did.
- Lists what your docs do not say exactly, instead of guessing it.
- Checks the library and the code against your docs once built.

## Generate in Figma from a prompt

**Coming soon** · **Why it matters:** A new piece of the system follows its rules from the start, drawn in Figma rather than described in a ticket.

[How it works](creation.md#generate-in-figma-from-a-prompt)

- The AI builds a new component from your description ("a tag like the chip"), starting from the one it is most like.
- Reads the rest of the same sentence ("with a size XL like L", "without the icon"), and asks about any part it could not read instead of dropping it.
- Changes an existing one ("add a size XL to the chip"), with where it is used and what the change breaks.
- Uses only the system's own variables, components, text styles and names. It never makes up a value.
- Works in a product file too: the system's variables come from its published library, imported by the key the Figma MCP finds for each.
- Asks whatever the system cannot answer, instead of guessing. When the original has variables of its own, it names the shared variable each one points at, so one answer binds them all. It never proposes binding a component straight to a primitive.
- Grows the component set to hold new variants, so none is clipped.
- Builds a pattern, a template, a page or a flow from your own one it is like, and a foundation as a new variable beside the one it is like.
- Says when a layer runs beyond a box of a fixed size, instead of choosing a new size.
- Asks what a new bigger size changes, which part a new setting shows, and what makes a copy different, instead of building the literal reading.
- Keeps every copied variant wired to its properties, and never adds a property that would drive nothing.
- Follows how your system builds components: names, properties, layers and auto layout.
- Writes nothing until someone signs it off and you say yes, then checks the result.

## Generate in code from a prompt

**Coming soon** · **Why it matters:** The same prompt reaches the code, written the way your own components already are.

[How it works](creation.md#generate-in-code-from-a-prompt)

- Written the way your components already are: your framework, file layout, props, tokens and names, with nothing the system does not have.
- Follows the construction rules read from your own code, not a general idea of how components are written.
- Built in both from the same prompt, the two are checked against each other before anyone signs off, so they start out matching.
- You choose where it is built: in Figma, in code, or both.
- Writes nothing until someone signs it off and you say yes, then checks the result.

## Prototype with your real components

**Coming soon** · **Why it matters:** AI builds fast but invents components. This keeps it on your real system, in your product's code and in prototypes.

[How it works](creation.md#prototype-with-your-real-components)

*Today: the live checks run in Claude Code. Other tools get the same rules, and a check you run by hand. Prototypes are coming soon.*

**In your product's code**

- Checks each UI edit the AI makes, as it makes it, and hands back anything the system does not have.
- Gives agents the real component names, what each token is for and the decisions already made.
- Remembers names agents invent, and tells the next agent the right one.
- Stops the AI from making a check pass on its own.
- Never lets the agent that made a change to the system sign it off. A person does, or, if you allow it, a second agent that runs the engine's checks on the change again.
- Keeps each correction you make to what an AI made as a lesson, with your reason, and turns it into the strongest guard that holds it once you say yes: a check, a step agents read, or a rule for your guidelines.
- Notices a line an AI wrote that a person changed since, and asks whether it was a correction.
- Proposes a rule when the same finding comes back on three screens or in three edits.
- Has a model judge each prototype from Figma on its screenshot and its code, when you ask: the right component, one main action, nothing destructive in front, laid out as its brief says. Advisory, shown beside the page review, with what it cost.
- Says when a lesson comes back, and which guard did not hold.
- Measures whether your guidance actually helps agents build better.
- Adds the same rules to the instruction files of Cursor, Copilot and other agents. *(Coming soon)*

**Prototypes with real components** *(Coming soon)*: user tests and reviews run on the real product, and what passes can ship without being redrawn.

What it makes:

- Clickable screens built only with your coded components, their real props and tokens, in light and dark.
- Each state (empty, error, loading) at each screen size.
- Pages linked, so you can click through a flow.
- A hand-over page, and review comments kept with the prototype.
- A page made outside the system (an AI tool's page, a file or a link) rebuilt from your components: what each part is for read from its markup, the counts of hand-typed values and styles of its own before and after, and every part the system lacks on the gaps list. Its links, fields, handlers, test ids and the elements its scripts look up stay with it, and the check fails when one is lost. The page itself is never changed.
- A catalog for A2UI agents written from your contracts, for the A2UI version you declare, and A2UI's own messages checked against it.
- Any prototype drawn as plain text to paste into code review, a ticket or a thread, every box one of your components with its options, and a numbered mark on anything the check found wrong or the system lacks.

How it checks the agent's work, in a loop, before you see it:

- Checks the agent's plan before anything is drawn. A component or option the system does not have is refused, with the reason.
- Reviews each page's layout and scores it out of 10: alignment, spacing, one main action, a clear heading, readable lines. Claude fixes what scores low.
- Tries every state at every screen size, with text 40% longer, and lists text that spills or targets too small to tap.
- Runs the accessibility check and compares the page with the screen your designers made.
- Holds pages to each other: the same padding, text styles and action names, never Save on one and Submit on another.
- Checks your team's rules, such as one main button per screen, and the flows your guidelines describe.
- Follows what your team already decided, and never uses a retired component.
- Holds a new page to how your product's **real pages** are built, not only to the prototypes drawn so far: which components a page holds and in what order, what each action is called, where the actions go. A project on its first day has no prototypes and no designed screens, but it has its pages. Only what the code says for certain is taken. Spacing and text styles are never guessed from it.

**What the page's own wrapper may use.** We read the transcripts of twelve measured runs looking for why agents invent. The answer was narrow and the same every time: **every invented value was in the page's own wrapper, and never in a component.** A page width written as `400px`, a line between rows as `#e0e0e0`, an empty state as an `<svg>` drawn by hand, each of them in the same tag as a `var(--padding-m)` the same agent had got right.

It used a token wherever it had been shown one, and invented wherever it had not. The catalog showed spacing and nothing else, while the theme had `--surface-page`, `--text-primary` and `--stroke-default` all along.

So the catalog now names them: what the wrapper may use, and nothing else. What a component owns stays that component's: a `--radii-button` is the button's, and a wrapper reaching for it borrows a look it was not given. A colour, a line, a corner or a width the theme does not name is a need the system lacks, and goes in the page as a gap for the design team, never as a value of the agent's own.

**A state the page owes is not a note.** A page that shows a list owes an empty state, and one that takes input owes an error state. The engine worked both out and said so, as advice, and advice gets skipped. We measured it: given the documentation alone, with those very lines in the page's own instructions, agents skipped the empty list and the form-with-a-mistake more often than anything except inventing.

So the page is now **drawn and not ready**. Drawn, because the page somebody still has to finish is exactly the one worth looking at: every size, every state, the pictures, the review. Not ready, because the run comes back unfinished and names the state.

There is an honest way out, which there has to be, and it costs a reason:

- in a composition, `"states": { "empty": "this list always has the three plans" }`: a state written as a sentence is one this page does not need, and the sentence is why.
- in a page of code, `data-no-empty="this list always has the three plans"`.

A reason too thin to be one is not taken. *A check a page cannot satisfy honestly is a check people turn off.* A starting point read from a designed screen is excused everything: it is incomplete on purpose, and failing it for not being finished is the same mistake pointing the other way.

**Every finding says which part it is about.** Watched in a measured run: an agent was told `"undefined" is not in the catalog`, could not tell which of the page's parts it meant, ran the check seventeen more times, searched the project for a schema, deleted the page, started over, and ran out of turns with nothing finished.

Both halves of that were the engine's. The finding carried the part's id all along and the report never printed it, and a part you gave no id was keyed `node-7`, a number in walk order that is findable in nothing. Now a finding opens with where it is: `Page › children[1] › children[0]`, or `"actions" (Page › children[0])` for a part you named. That is a route you can follow with the file open.

And a part with no component at all is no longer quoted as a component called `undefined`. It says what it is: a part that was never finished.

**A file in the wrong shape is told so once, not symptom by symptom.** An agent wrote a format of its own invention, `{ name, layout, gap, components: [{ type, label }] }`, and the engine answered with ten findings: the root is not a component, `"undefined"` is not in the catalog, the id `"undefined"` is used in three places. Every one true, and not one of them the thing that was wrong.

Ten symptoms of one mistake read as ten mistakes. The agent fixed them one at a time for thirty turns and was never told the file was the wrong shape. Now it gets one sentence, the shape itself, and the keys its file has instead, so it can map one onto the other.

And where your components are code, it is told something better than the shape of a composition: **which file this project writes.** The catalog of such a project says twice that a page here is a `.jsx`, and the agent wrote a `.json` anyway. Sending it off to write a *better composition* would only send it back to the wrong kind of file. So it now reads: your components are code, a page here is written in that code, write `prototypes/<Name>.jsx`.

**Each prototype carries its own evaluation.** What every check found used to live in one place, in the engine's output folder: good for counting across a project, no use to the prototype itself. A prototype is a part of its own now: read from your team's store into `prototypes/` and sent back from it. The page travelled, its handoff travelled, what people said about it travelled, and nothing about whether it holds up did.

Now `prototypes/<name>.check.json` sits beside the page, as the handoff and the comments do: which components it used and how often, the mistakes with why each happened, what the system lacked for it, the states it owes. The store carries it, and so does every file the engine keeps beside a page, named deliberately rather than left to the extensions, because the check record travelled only because it happens to be JSON and the handoff did not travel at all.

It records what was found, never a verdict of its own. And where a check never worked out whose fault each mistake was, it says nothing rather than zero: *the documentation owed none of them* is a different statement from *nobody worked it out*.

**Each component's page shows the prototypes built with it**, from those records: how often it is used in each, which ones passed their last check and which are still not ready. The page said what agents got wrong with a component and never what has been built with it, so a designer could not see, from the component, where it is actually used.

**Is it actually getting better?** Ask `are our prototypes getting better?` and the whole loop is on one screen:

1. The **patterns** a new page is held to.
2. The **mistakes**, split into the half your documentation owed and the half the agent did not follow.
3. What was **written** into the intent layer, and what is still owed.
4. What is **left for a person**, with where to write it.
5. Whether it is **improving**: mistakes a page, early against late, and whether the documentation's share of them is falling. That last number is the loop working.
6. Whether agents are **reading** a component's card before using it.

Two things it will not do. It never shows a zero where it means *not yet*: a step with nothing yet says what to run instead, because a zero and *not yet* look the same and mean opposite things. And under twelve checks it refuses to draw a trend and says so: two runs are not a trend, and a tool that draws one from two runs is a tool that says the opposite next week.

### What to ask

| Ask in Claude Code | What you get |
|---|---|
| `/rms-design-system-engine remember this lesson: the clock button was put inside the tile, because a tile holds one action` | Your correction kept with your reason, and the strongest guard that can hold it (a check, a step agents read, or a rule for your guidelines), written once you say yes |
| `/rms-design-system-engine show the lessons` | Every lesson and what it became, the rules proposed from findings that repeat, and the lines an AI wrote that a person changed since |
| `/rms-design-system-engine are our prototypes getting better?` | The whole loop on one screen: the patterns a new page is held to, what agents got wrong and whose fault each was, what was written, what is left for a person, and whether the number is falling |
| `/rms-design-system-engine rebuild landing.html from our design system` | The page rebuilt from your components as a prototype, with each part's match and why, the counts before and after, and what the system lacks |
| `/rms-design-system-engine draw prototypes/settings.json as a text wireframe` | The prototype as plain text to paste anywhere, every box a real component, with a note for each part the check marked |
| `/rms-design-system-engine judge the screens from Figma with a model` | Each screen judged on its screenshot and its code: the right component, one main action, nothing destructive in front, laid out as its brief says. Advisory, with what it cost (uses your model tokens) |

## Works with your tools

Your tools stay as they are, and the engine fits around them.

- Checks in a real browser: Chrome for every check, and Firefox and Safari for the match with Figma and six accessibility checks. Firefox runs whenever it is installed, Safari when you ask, and only what differs from Chrome is said.
- Reads your Storybook: each story is a page the browser checks run on and held to the Figma variant it shows, its descriptions, tags and stories go into the specs and guidelines, its play functions run as behaviour tests, and the Playground draws it live, from a build beside the code or from where you host it.
- Writes and reads DSDS, and tries each new DSDS release before moving to it.
- Reads code straight from GitHub or GitLab, on their own sites or your own host, without a clone.
- Follows a Figma branch, so edits on the main file do not restart a long scan.
- Reads very large Figma files in checked pieces, and only what changed on the next refresh.
- Reads Figma the way you choose: figma-cli, Figma Console MCP or the Figma tool of your Claude session, every read through the one you set (or, left to the engine, the first that answers, the Figma API among them).
- Answers agents that have no terminal, such as prototyping tools, through MCP: look up a component or token, read the catalog, check generated screens, list the engine's rules and checks, read the decision records, check the guidelines and run the audit, the same text the terminal gives.

## What you can count on

**Why it matters:** You can trust what it reports.

- It never changes code people wrote. It flags what it finds and hands back a patch.
- It only reads Figma, unless you say yes to a change, and every change it makes there can be taken back.
- A check that could not run says Not run, never Pass.
- Every check is tested with a mistake planted on purpose.
- A difference your team decides to keep is kept, with its reason, and stops failing.
