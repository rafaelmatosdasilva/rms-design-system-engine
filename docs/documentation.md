# Documentation

How the engine writes each component's contract, gathers the intent layer, and keeps every change and decision. What each part promises, and what to ask for it, is on the [features page](features.md). All pages: [technical documentation](README.md).

**On this page**

- [Write component specs](#write-component-specs)
- [Maintain usage guidelines](#maintain-usage-guidelines)
- [Follow your team's activity](#follow-your-teams-activity)

## Write component specs

Each component gets a contract, rewritten from Figma and the code on every run: its props, variants, states, tokens and the components it nests. `contracts/llms.txt` is the one file AI tools read.

### What a contract says it is for

A contract's `description` comes from the first source that says what the component is for:

1. Your own words in `contract.authored.json`.
2. Its page in your intent layer: the first paragraph of what it is for.
3. Its code: the comment on the component in its own file. That is a Vue file's opening `<!-- … -->` or the doc comment above its `export default`, Svelte's `<!-- @component … -->`, or the doc comment right above a React or TypeScript component.
4. Its description in Figma.

That comment also says how to use the component when the team writes it in tags: `@useWhen` (or `@use`, `@when`), `@dontUse` (or `@notWhen`, `@avoid`), `@mistake`, `@limitation` and `@a11y`. The contract keeps them in `codeGuidance`, and the control center shows them as When to use and When not to use, from the code. In a system with no Figma file, these tags are its documentation: the Documentation page has a row for each component, read from its comment, its contract and the first element it draws. With no such tag anywhere, the page has nothing to show and is left out.

`descriptionFrom` says which one it was: `authored`, `intent`, `code` or `figma`.

- **Nothing says?** The description is a placeholder ("captured from Figma") and there is no `descriptionFrom`. The audit counts it as a component with no description and lists it.
- **Published into the intent layer?** The page is linked, never copied back as the description.
- **Licences and lint switches** at the top of a file are not a description.

Each prop says what it is for the same way. A Figma property paired with a code prop takes its `description` from:

1. Your words in `contract.authored.json` (`propDescriptions`).
2. The code: the doc comment (or the `//` lines) right above the prop, in a Vue props object, a `defineProps` type or a TypeScript interface. Else what the component's own comment says of it (`@size {String} …`), or docgen's description.
3. Figma, when the code says nothing.

A prop only the code has (`codeOnly`) carries the code's description too.

**Which file is read.** The component's own, never an index that only hands on what other files hold, even when two components share a root class.

**Whether the list is whole.** A component often takes more than its own file says: its props type builds on another, or it hands on whatever it is given. The engine follows both through your project's files, in Vue, React, Angular and Web Components alike. Where a type comes from a library, it asks the TypeScript your project already has. The contract then says which it is (`propList`):

- `"whole": true`: every prop it takes is listed. With `elements`, it takes that HTML element's attributes too (`<button>`'s `disabled`).
- `"whole": false`: some could not be read, and `why` says what. A prop that is not listed is then a note in the checks, not an error.

A type that names some values and takes others (`'primary' | 'danger' | (string & {})`) keeps its names as suggestions, with `open` beside them, and no other text is refused.

### What your Storybook already says

A team with Storybook has already written much of a spec there. With a Storybook built to files (`storybook build`), the engine reads each story file as you wrote it, never Storybook's generated props table, which only repeats the code.

- **Prop descriptions.** A prop the code leaves undescribed takes its description from the story's `argTypes`, marked as Storybook's. The code's props, types and defaults still come first.
- **The component's description.** `parameters.docs.description.component`, when the code has no comment of its own.
- **Its status.** A `deprecated` tag marks it deprecated, and `beta`, `alpha` or `experimental` marks it experimental, when nothing else sets one.
- **Its stories.** Each one is kept in the contract with the args it is drawn with, as a worked example.
- **Where they disagree.** A prop Storybook describes that the code no longer has, an option one side lists and the other does not, or a default that differs. Each is said with both sides: *`label`, a different default (Storybook says `Go`, the code has `Continue`)*.
- **Each disagreement, a change to make.** On the component's Documentation, each one is a change in the story file or the component, open until the two say the same, and counted with the rest of what its documentation needs. One with Figma in it asks you which side is right first.
- **Read once a build.** The reading is kept in the engine's output folder until the Storybook is built again. `storybook.docs: false` in `ds-config.json` turns it off.

### Props that say nothing, and drafts to approve

A prop none of those sources describes is listed, with where its description goes.

- **Where it is listed.** On the component's Documentation area in the control center (What each prop is for), and in the audit's contract completeness line. `--contract-completeness` lists each one.
- **Where it goes.** The comment above the prop in its code file, with the file and line. A Figma property no code prop is goes in `contract.authored.json` (`propDescriptions`).
- **A draft for each code prop.** One plain sentence from what the engine knows for sure: its type and values, its default, the Figma property it pairs with, the Figma properties that set it, and how often its uses set it. Nothing more: "Size of the chip: s, m or l. Default m."
- **As a patch.** The drafts are written to `.design-system-engine-out/handback/prop-descriptions.diff`. Each one goes above its prop in the file's own style: a doc comment in a Vue props object, a `defineProps` type or a TypeScript interface, or a line in the component's own comment when that is where its props are described (`@size {String} …`).
- **You approve.** The Documentation area shows the drafts as Drafted, to approve, with the request to send to your agent. The patch is applied only when you ask. The next run reads the comments back into the contract.
- **From the terminal.** `rms-design-system-engine --prop-descriptions` lists every prop that says nothing, with its draft, and writes the patch. Add component names to list only those.

### Its element, said once

`semantics.element` and `accessibility.element` always name the same element: yours from `contract.authored.json`, else the one the code's markup starts with. Where it was read is in `accessibility.element.from`. A role you write as `semantics.aria.role` is `accessibility.role` too.

### Where it lives

`livesIn.products` lists the products whose code uses the component, each with a name:

1. The product's name in `ds-config.json` (`products` with a `dir`, `pluginDirs`, or `paths.plugins` for `apps/<app>`).
2. Else its folder, for an app or package nobody listed (`apps/`, `plugins/`, `products/`, `packages/`). A package that holds the system's own components is the system's.
3. Else `this project`, marked `own: true`: the files outside every product.

A product whose imports lead to the system's package also says `package` and `version`: the version it has installed, else `wants`, the range its `package.json` asks for.

#### How a use is found

A use is followed to the component it really is, never taken from the tag's name alone:

| Framework | What counts as a use |
| --- | --- |
| React and Vue | A tag the file imports, followed through the product's path aliases, its own re-exports and its workspace packages to the system's component. `<Btn>` counts when `Btn` is the system's Button, and a product's own `<Button>` never counts. Vue's kebab-case tags and auto-imported components (`components.d.ts`) are followed too. |
| Angular | The selector the system's component declares, an element or an attribute (`<button acme-button>`), in a template whose component imports it. A component declared in a module has no imports list, so its selectors count wherever they are written. |
| Web Components | The tag the system's own file registers (`customElements.define`, `@customElement`), wherever it is written. |

- **A tag no import names** (one registered once for the whole app) is counted by its name, as before.
- **A use that cannot be followed** (a package not installed, an import that leads to no file, a component passed in from outside) is listed under `livesIn.unfollowed` with why. It is still counted by its name, so a gap never reads as no use.
- **A file that could not be read at all** is not a use: see below.
- **What it is made of.** `livesIn.holds` lists the system's components this one places, and `livesIn.inside` the ones that place it. Both are read from its own code the same way: by its tags and its imports, with a template in its own file. A browser's own `<button>`, a comment, a string or a name that only begins the same never counts.
- **Through its own pieces.** A file the component places that is not one of the system's components is followed too: what that piece places, the component is made of.
- **Picked when it runs.** Some components pick what they place by name (a button type, an icon). The ones seen in its drawing are listed, and `livesIn.holdsUnread` says that the rest is only known when it runs.
- **No code of its own.** A component written as CSS classes is read from its drawn markup, and one the code does not have from Figma. Where Figma nests a component and the code does not, it is listed under `livesIn.insideInFigma`.
- **When its code cannot be read whole** (a template that is not there, an import that leads to no file), `livesIn.holdsUnread` says why, so a short list never reads as a complete one.
- **One answer everywhere.** The control center, the text it publishes, Ask, the contracts, the catalog, `--query` and the MCP server all give this one.
- **The same reading** finds a product's own component built beside the system's, a wrapper that only changes a look, and the places a retired component is still used.

#### How far a change reaches

Each contract and the catalog also say how the components hang together, from links that were read and never guessed:

| Field | What it says |
| --- | --- |
| `livesIn.builtFrom` | The components this one is built from, each with where the link was read (`in`): `code` (its own code places it), `drawn` (its drawn markup holds it), `figma` (Figma nests it), `slot` (a Figma slot holds it by default). `times` is how many tags its own file writes, left out when it is also handed on as a value or placed by a piece of its own |
| `livesIn.usedBy` | The same links from the other end: the components built from this one |
| `livesIn.reach` | Every component a change gets to, through all the ones in between, by how many steps away. Then the products that use it directly (`products`), the ones reached only through another component (`productsThrough`), the prototypes and the templates |
| `livesIn.loop` | The shortest way round, when a component leads back to itself |
| `livesIn.unused` | `true` when nothing read uses it. `not known` when something that could use it was not read |
| `livesIn.beside` | What its own stories show with it. A story is never a link and never counts in the reach |

- **What was not read is said.** `reach.notRead` is how many other components could not be read whole, so the reach may be longer.
- **A link only one side has** carries `only: "figma"` or `only: "code"`. It is said only when the other side was read whole and does not have the link through another component either. One accepted in `knownCompositionExceptions` carries nothing. The Sub-components match Figma check reports the same differences.
- **Where the reach is read.** The control center draws it: on each component's page (Build, Dependencies) and as the Map on the Components page. `--query` prints it. So do the report of a change made in Figma (`--figma-change`) and the comparison of the contracts (`--contract-changes`). Whether a change is local or shared counts the products reached through another component too.
- **The same in React, Vue, Angular and Web Components**, Lit and plain custom elements alike.

#### The files behind the count

A count is only as good as the files behind it. Every full run says how many of each product's files were read and how many were not, in the terminal, in `summary.md` and on the product's panel in the control center. A file counts when it can use a component. Tests, stories, prototypes, builds and installed packages are left out on purpose.

A file is not read when none of the imports it draws with could be followed, or when it is written in a way the engine does not read. Those files are grouped by cause, each with what fixes it:

| Cause | What fixes it |
| --- | --- |
| A path alias the settings lack | Add it to `paths` in the settings file the line names, or to `resolve.alias` in the Vite config. When the settings extend a file or a package that is not here, the line says to put that in place |
| A package not installed | Install the product's packages |
| An import that leads to no file | Correct the import, or make the file |
| A way of writing the engine does not read | Write it the way the line says: JSX in a `.jsx` file instead of `.js`, tags instead of `h()` or `createElement()` calls, HTML instead of Pug, markup in a template string instead of quotes |
| A file that cannot be opened | Let whoever runs the engine open it |
| Past what one run reads | Raise `usage.depth` (folders deep, 8 by default) or `usage.files` (files of each product, 4000 by default) in `ds-config.json` |

- **The same for React, Vue, Angular and Web Components**, Lit and plain custom elements alike.
- **Aliases are read wherever the settings keep them.** That covers the product's own `tsconfig.json` or `jsconfig.json`, the files it extends (a path, a list or a package), the projects it references, its Vite config with the shared files that one imports, and `imports` in its `package.json`. An import written from `baseUrl`, with no alias, is followed too.
- **Settings above a product** hold for it when it has none of its own and they take its folder in.
- **One use, or a whole file.** A use that could not be followed in a file otherwise read stays under `livesIn.unfollowed`, and its file counts as read.
- **For an agent.** `contracts/catalog.json` carries the same as `filesRead`, and `--query` says it under where a component lives.
- **To make it stop a run.** `unreadFilesStrict: true` in `ds-config.json` fails a full run while any file goes unread. Off by default.

### Contracts of components that are gone

A run of every component takes out the contracts it wrote earlier for components it no longer writes: gone from Figma and the code, renamed, or written before contracts had a `name`. Left there, they read as components the system still has.

- **A run of some components** (`contracts.only`) leaves the others alone.
- **A contract written by hand** in the same folder stays: only the engine's own files (they carry `x-design-system-engine`) are taken out.

### Colour pairs, not a shortlist

For every text and icon colour, the engine works out the one surface it was made for, reading the names (`content/on-interactive` goes with `surface/interactive`) and confirming it against the values. The pair goes into the contract, into `llms.txt` and into `--query`, so an agent is given the answer instead of every surface that would work: given only a shortlist, it picks a different grey on every card. An edit that puts a colour on another surface is told so at once, with the contrast the two actually give. And a pair whose names promise what its values break (white on a warning yellow) is reported as what it is: the system's own words against its own numbers.

### What a screen reader is given

Each contract's `accessibility` says what a screen reader gets from the component, so an agent builds it right the first time. A web component is measured by what its shadow root draws, never by its own tag, and what holds other things (a dialog, a table, a navigation) is said as itself, never as the first button in it.

- **Its role.** What it is announced as: `button`, `link`, `textbox`.
- **Its name.** How it is given: `content` (what it holds), `prop:label` (the words of that prop), `aria-label`, `labelledby`, `label`, `alt` or `title`.
- **Its states.** The ones it announces: `aria-expanded`, `aria-pressed`, `disabled`.
- **Its focus and keys.** Whether Tab reaches it (`focusable`), and the keys it answers (`keyboard`: `Enter`, `Space`, `Escape`).
- **Each state that differs.** `byState` lists a state whose facts are not the rest's, with what tells it apart (`Disabled: True`: Tab passes it by, no keys).

Each fact says where it came from, and none is guessed:

| `from` | What it means |
|---|---|
| `measured` | The control center's build tried every variant in a browser. |
| `code` | Read from the component's own markup, with no browser. |
| `figma` | Its role annotation in Figma. |
| `authored` | Written in `contract.authored.json`. |

- **The browser first.** It is what the code really gives. The team's own word on the role (`authored`) still comes first.
- **Nothing lost.** Where another source says otherwise, it is kept beside it (`differs`): a toggle button in Figma that the browser finds a plain button says both.
- **The code makes the name exact.** The browser says a button is named by its content; the code says that content is the `label` prop, so the name is `prop:label`.
- **Where it is kept.** The build writes what it measured to `.design-system-engine-out/a11y-facts.json`, and the next contract build reads it. `measuredAt` says the day.
- **Without a browser.** The facts come from the markup alone, marked `code`. What the markup cannot say (a root that is another component, a role set by an expression) is left out.

### Pairs the engine suggests, for you to confirm

A Figma property that no code prop is paired with may still have a near name in the code: Figma's `Content` and the code's `contentList`. The engine never pairs them on its own. It asks.

- **Where it asks.** `rms-design-system-engine --prop-pairs` lists each pair, and the component's Parity area shows it on the Figma property's row, with a yes and a no to send to your agent.
- **A yes.** `--prop-pair <component> "<Figma property>" yes` writes the pair into `contract.authored.json` (the component's `bindings`). The next contract pairs them, with the code prop's type, description and default, and its values mapped where both sides write them with the same letters (`Large` and `large`).
- **A no.** `--prop-pair <component> "<Figma property>" no` keeps the answer there too (`declinedPairs`), so the same pair is never asked again, in the contract or by the props check.

### The tokens, in DTCG's official version

The contracts' tokens are one dictionary, `contracts/tokens.json`, in the W3C Design Tokens format. It follows that format's official version, [2025.10](https://www.designtokens.org/tr/2025.10/), the first stable one, published on 28 October 2025.

| Type | Written as | For example |
|---|---|---|
| Colour | its colour space, its components, an alpha when it is see-through, and a hex fallback | `{ "colorSpace": "srgb", "components": [0.0392, 0.5176, 1], "hex": "#0a84ff" }` |
| Dimension | a number and its unit, px or rem | `{ "value": 24, "unit": "px" }` |
| Typography | the font size as a dimension, the weight as a number, the line height as a multiple of the font size | `{ "fontSize": { "value": 16, "unit": "px" }, "fontWeight": 600, "lineHeight": 1.5 }` |

- **A value no format of 2025.10 holds is kept as written.** A colour CSS spells another way (`color-mix()`), and a size in `%` or `em`, are left as the design file gives them.
- **A reference stays a reference** (`{color.blue}`).
- **A token and a group of the same name.** One file cannot hold both (`xs` a token, and `xs/raised` a token inside a group `xs`). The first is kept, and the audit names both, each with its Figma collection, so you know which to rename in Figma.
- **What you read is unchanged.** Whatever the engine shows you or an agent says the value as CSS writes it: `#0a84ff`, `24px`. The Style Dictionary and Tokens Studio files carry the same text their formats always held.
- **The same tokens from the control center.** The Tokens page's **Export** button opens a menu that starts with [your own token file](#a-theme-in-your-own-token-files), then the six standard formats `--export-tokens` writes, each with its mark. Those six are made from one dictionary when the page is built:

| Export | What it holds |
|---|---|
| Your own file | The file the theme is kept in, under its real name, ready to take its place. |
| DTCG | Every token of Figma's variables, at its Figma name's path. An alias is the reference to its token. Every mode of its collection, its collection, what it styles and its name in the code are under `$extensions` (`com.rms.design-system-engine`). A word or a yes or no, which DTCG has no type for, keeps its value with no `$type`. |
| CSS | Each token as a custom property in `:root`, and each other mode a block of what differs in it, as [the command](#the-tokens-straight-from-figma-with-no-project) writes it. |
| SCSS | A `$variable` per token, and every mode in a map. |
| Style Dictionary | Style Dictionary's own JSON, in the first mode of each token. |
| Tokens Studio | A set per collection. A collection with modes has its first mode in its own set, a set per other mode with only what differs in it (`Theme/Dark`), and a theme per mode that turns them on. |
| WordPress | A `theme.json` (version 3): colours, font sizes, font families, spacing, radii and shadows as presets, each named by the code's variable when there is one. A border, a duration and every other token go under `settings.custom`. A font size with a value per screen width is fluid. The other looks (Dark) are style variations, which [the WordPress view](#the-whole-system-in-a-wordpress-theme) writes beside it, with your components as its styles. |

- **The theme you are looking at.** With a theme chosen in the page's theme menu, Export gives that theme's values, in every format and every mode. Each file has the theme's name in its own (`tokens-classic.css`), so two themes' files sit side by side. Only what the theme changes differs from the system's own files.
- **Opacity is kept.** A translucent colour is written with its opacity (`#2b2b2be0`), and never as a value that is none. A token with no value that could be read is left out, and each format's hint names it.
- **A wrong value is stopped where it comes in.** A theme's stylesheet or Figma collection with a value that is none (`NaN`, `#12345`) is refused when it is read, with the theme, the variable and the mode.
- **Each file is checked before you get it.** Every file is read back and compared with the values the Tokens page shows. A build stops when a value is lost, changed or is none, and names the token and the file. The page checks a chosen theme's file the same way as it makes it, and never saves one with a wrong value.
- **What a format has no place for is written another way.** A dot in a name is a dash (`space/1.5` is `space.1-5`). In `tokens.json`, a text, a percentage or a size in `em` is kept under `$extensions`, since DTCG has no type for it. A colour in another space (`oklch()`, `hsl()`) keeps its own numbers.
- **A see-through colour keeps its transparency.** A colour that points at another but is more or less see-through than it is written as its own value, since a reference would paint it solid.
- **A group named `value`.** Style Dictionary and Tokens Studio read `value` as the word for a token's own value, and lose what is under a group of that name (`input/value/filled`). Those two files write it `Value`, and each one's hint says so.
- **Two tokens at one name.** A token where another one's group already is (or the same name in two collections) cannot be in one file. It is left out of the files, and each format's hint in the menu names it. A token that pointed at it holds the value itself, in each mode, and is named too.
- **Two names that come out as one.** `Text Default` and `text-default` are two tokens in the other files and one name in CSS and SCSS. The second is left out of those two, and [a token that points at it](#the-tokens-straight-from-figma-with-no-project) still gets its value. The CSS and SCSS hints name both.
- **Watched like the other standards.** Its version is pinned in `lib/dtcg.mjs`. A newer one moves the writer through a pull request.

### A theme in your own token files

The first choice in **Export** (Tokens page) and in **Download tokens** (each theme's menu on the Themes page) is the file your system already keeps that theme in. It has the file's real name, so you drop it over the old one.

The rule, for every system: **you get your tokens back the way you keep them.** One file comes back as one file, eight as eight, with the same names, folders and format.

- **Only what changed is different.** The file keeps its names, selectors, order, comments, spacing and units. A theme nobody edited comes back byte for byte, and one changed value changes that value's line in each mode it was changed in. A hex colour stays hex, a size in `rem` stays in `rem`.
- **An alias stays an alias.** A token that points at another still does, unless you gave it a value of its own.
- **CSS, SCSS and JSON.** JSON means DTCG, the Style Dictionary shape, or plain names and values. Themes can share one file, or one theme can be split into several (`light` and `dark`). Several files come as a .zip with their folders.
- **A new theme** is a file of its own, written like the theme it starts from (or like your system's own) and holding only what it changes. To use it, put it in your project, add it to `brands.css` in `ds-config.json` and run `--brands-css`.
- **The source, never what a build wrote.** When a build makes your stylesheets, you get the token files it makes them from. They are found by comparing every value, so the folder's name does not matter.
- **Published files too.** When your product loads its tokens from an address, one stylesheet per mode (`light_desktop.css`, `dark_phone.css`), you get a .zip with those same stylesheets. A change goes to the files of its mode, and a value written as it is in them stays a value, never a link to another token. A size or a dark mode kept inside a file is changed in its own block. A new theme is a whole set in a folder of its own, because a product loads one of these files at a time.
- **Checked at every scan.** Files in your project are read again each time the control center is built, and published ones are asked for again. When you publish them another way, eight files that become two, the next download has two ([how that is found](setup.md#tokens-your-product-loads-at-runtime)).
- **Read back first.** The result is read again before you get it. When a value was lost, changed or moved to another mode, nothing is saved and the page names the token.

Some files cannot be given back. The choice then stays in the menu, turned off, with the reason under it:

| Reason | What it means |
|---|---|
| Made by a build | The files are built, and their source was not found in the project. |
| Worked out by a script | A script computes most of the values, so no file says them. When a script computes only some, you get the file, and a change to one of those is refused by name. |
| Published at an address | The project keeps no copy of the published files yet. The next scan takes one. |
| No file | The project has no token file for this theme. |

A token the theme sets and your files do not have is left out, and the page says which. Token files in JavaScript or TypeScript are not read yet.

### The tokens straight from Figma, with no project

One command gets your tokens out of a Figma file in the format your code reads. It needs no project: no `ds-config.json`, no `package.json`, no git.

```bash
rms-design-system-engine --export-tokens "<Figma link>" --as css
```

`--as` takes one format, several (`--as css,scss`) or `all`:

| `--as` | Files in `./tokens/` | What they hold |
|---|---|---|
| `own` | `own/` and the file's own path | [Your project's own token files](#a-theme-in-your-own-token-files) with Figma's values where they differ. It needs the project of that Figma file: anywhere else the run says why it wrote none. |
| `css` | `tokens.css` | Each token as a custom property in `:root`, in its first mode. Each other mode is a block of what differs in it, switched with a data attribute named after its collection (`[data-theme="dark"]`). A dark mode also follows the reader's own setting (`prefers-color-scheme`) until the page picks one. |
| `scss` | `_tokens.scss` | A `$variable` per token in its first mode, each after the ones it refers to. A collection with several modes is also a map of maps (`$theme-modes: (light: (…), dark: (…))`), for your own mixin to loop over. |
| `json` | `tokens.json` | The DTCG dictionary above. A Figma boolean, which DTCG 2025.10 has no type for, is kept under `$extensions` with its value in each mode, so a strict DTCG tool still reads the file. |
| `style-dictionary` | `style-dictionary.json` | Style Dictionary's own JSON. It has no place for a second mode, and the run says how many tokens have one. The engine's tests build it with Style Dictionary itself. |
| `tokens-studio` | `tokens-studio.json` | A set per collection and a theme per mode. |
| `theme` | `theme-tokens.json` | The DTCG dictionary with the themes the file's extended collections give, each with only its own values, to [start a theme from](creation.md#the-four-starts) in the control center. `all` leaves it out. With `--open <the control center's address>`, the theme editor opens filled in with it, and the files go to a temporary folder. |
| `wordpress` | `wordpress/theme.json`, `wordpress/styles/<mode>.json` | Your tokens as presets, and a style variation per other mode. Your components' styles come from your code, so they are left out here: `--wordpress` in a project adds them. |

- **One dictionary, every format.** Each file is a view of the same DTCG dictionary, so a token has one name and one value everywhere. Its name is its Figma path in kebab case (`color/text/primary` becomes `--color-text-primary` and `$color-text-primary`). A token your code already has under its own name keeps that name, case and all (`tile/shelfItem/background` stays `--tile-shelfItem-background`), so an export never renames a variable the code uses. A token the code only reaches through another token's variable is still named from its own path.
- **Aliases stay aliases.** A variable that points at another is `var(--color-neutral-900)` in CSS and `$color-neutral-900` in SCSS, never the value copied in. Two cases differ, in CSS and SCSS alike, and the run names each token:
  - *It points at a token left out*, because two names came out as one. It takes what that token holds, in every mode. When that changes with a collection's mode, so does the token, even with no modes of its own.
  - *Its reference ends nowhere*, at a name no token has or in a loop, in any mode. The token is left out, with the reason, and so is every token that points at it.
- **Each file says which Figma it is from.** The Figma file's name and key, and, with a `FIGMA_TOKEN`, its version and the day that version was saved: in the header of `tokens.css` and `_tokens.scss`, under `$extensions` in `tokens.json`, and under `$metadata` in the Style Dictionary and Tokens Studio files. `theme.json` has no place for it. The date of the export is never written, so exporting tokens that did not change gives the same files, byte for byte, and no change in your history. The control center's Export menu says the same, from the version its last capture recorded.
- **Figma read as it is now.** It is read the way every other command reads it: through figma-cli, else Figma Console MCP, else the Figma tool of your agent's session. In that last case, the command writes read-only scripts for the agent to run and says to run it again. Each later export reads again only the part of the file that changed.
- **Each file checked before it is handed over.** Every file is held to its own format's rules and read back into the dictionary it was written from:
  - a file that breaks its format: a DTCG token with no type it can be read as, or a colour in a shape DTCG 2025.10 has no place for; a Style Dictionary leaf with no `value`; a `theme.json` preset with no slug, or a custom value that is neither text nor a number;
  - a reference to something the file does not hold: `var(--x)` no rule declares, an SCSS variable used before it is set, `{a.b}` that names no token, or a stylesheet holding those words as text;
  - a token the file does not carry, carries with another value, or carries without its value in another mode the format can hold;
  - a value that is none: `NaN`, `undefined`, or an object put into words.

  Each is said under the files written, with its file and its token. The files are still written. What a format has no place for (Style Dictionary's second mode) is said as it always was, never as a fault.
- **`theme.json` as WordPress reads it.** It names the schema of WordPress's latest release, never the one still being written, and the engine's tests check every `theme.json` it writes against that schema.
- **Your files are never written over.** A file in the folder that no export wrote, or one changed by hand since, stops the run, and nothing is written. Export to another folder with `--out <folder>`.
- **Already captured.** `--from <snapshot.json>` exports a variables snapshot the engine saved before, without reading Figma.

### The whole system in a WordPress theme

Beside the contracts, `contracts/wordpress/` holds your system as a WordPress theme's files, for a team whose site is a WordPress theme. Like the DSDS and open specs views, it is written again on every run. It holds only what `theme.json` can say: no PHP, and no block of its own.

- **The tokens** come from the same dictionary as the Tokens page's downloads, so both give the same answer.
- **The components** come from their contracts, the same facts the other views read.

What it writes:

| File | What it holds |
|---|---|
| `theme.json` | Each token's first mode. Colours, font sizes, font families, spacing, radii and shadows are presets the block editor offers by name. Everything else goes under `settings.custom`, as `--wp--custom--…` variables. Each preset's slug is the code's own variable when there is one. Your button, link, headings, caption and citation are WordPress's own elements (`styles.elements`), and your divider, quote, table and disclosure its own blocks (`styles.blocks`), each styled with those presets. |
| `styles/<mode>.json` | A style variation for each other mode a site switches to: Dark, High contrast, a second brand. It holds only what differs in that mode. A list it holds (the palette) is whole, because a variation's list replaces the theme's. The Site Editor offers each one under Styles. |
| `styles/blocks/<name>.json` | A style of a block (WordPress 6.6) for each other look of a button, a divider, a quote, a table or a disclosure (Outline, Secondary), and for each such component after the first. The editor offers each one by name. |

How a component becomes a style:

- **Where it goes.** Each component goes where WordPress keeps that thing, read from the element its contract says:

  | Element | WordPress's place |
  |---|---|
  | `button`, `a`, `h1` to `h6` | its button, link and heading elements |
  | `figcaption` or `caption`, `cite` | its caption and cite elements |
  | `hr` (or a `separator` role), `blockquote`, `table`, `details` | its Separator, Quote, Table and Details blocks |

  A button and a link with no element in the contract are known by their name (`buttonPrimary`). Every other place is read from the element alone, so a `quoteCard` that is a `div` is never taken for a quote.
- **What it holds.** Its padding, corner radius and type style from its anatomy, and its fill, text and border colours from what its default variant paints with. Each token is the theme's own preset (`var:preset|color|brand-fill`), else its `--wp--custom--…` variable, else its value. So a change in Figma reaches every style through its token.
- **Its states.** Hover, focus and pressed become `:hover`, `:focus` and `:active`, holding only what changes. A link's visited state becomes `:visited`. `theme.json` takes a state on the button and the link only, so a state of any other place is said rather than written where WordPress would not read it.
- **What has no place is said.** A chip, a tab or a field has no core block or element in WordPress, a disabled state has no place in `theme.json`, and neither does a height. The run lists each one with why, and nothing is dropped in silence.
- **One place among several is not none.** A `pre` is WordPress's Code block or its Preformatted one, and an `img` its Image block or its Avatar. The element does not say which, so the run says WordPress has both and the choice is the team's, and never that there is no place for it.

How modes are carried:

- **A look is a style variation.** Light and Dark, or two brands, are modes a site switches between, so each other mode gets a file of its own.
- **A screen width is fluid.** Modes named for screens (Phone, Tablet, Desktop, or a number of pixels) are one value growing with the screen. A font size gets `fluid` from its narrowest screen's value to its widest's, so WordPress scales it between them. Every other font size says `fluid: false`, since turning fluid on would scale them all.
- **What no file carries is counted.** A spacing with a value per screen has no fluid form in `theme.json`, so the first screen's value is written and the run says how many there are.
- **Radii need WordPress 6.9.** That is the version that added radius presets (`settings.border.radiusSizes`).
- **Proven in a real WordPress.** The suite loads the view into WordPress itself (WordPress Playground, the pinned version in `test/wordpress-real.test.mjs`) and reads back what it resolved: the presets, the style variations, the Button block's styles, and the CSS it writes for the button, its hover, a fluid size and an Outline look.

Making it on request:

- **Asked in Claude Code, Figma is read first.** "Export the Figma tokens to WordPress" reads Figma's variables and components again, then makes the view. When Figma cannot be read in that session, you are told, and the view comes from the last capture.
- **Only Figma is needed.** The view is made from Figma alone, so a folder with nothing set up needs one answer: the Figma link, never asked when the request gives it. Setup then runs in that folder (built from Figma when it holds no code) and the view is made right after. A folder named in the request is the theme's, for the patch. Say it as you like: in quotes, with a space (`~/Local Sites/acme/…`), from `wp-content/`, or as its `theme.json`. In a project set up from its code alone, you are asked for the link before anything runs, and only the Figma file the engine reads changes.
- **A system built from Figma alone keeps its colours.** With no code to read, each component's colours per variant come from the Figma capture itself, so its button still gets its fill, its text and its hover.
- **The command alone reads the capture.** `rms-design-system-engine --wordpress` makes the contracts and the view again from the Figma variables the engine last captured, and the run says their date. After a change in Figma, read it again first (`--refresh-figma`).

Your theme is changed only when you choose it. Give the command the theme's folder, or set `wordpress.theme` in `ds-config.json` (see [the configuration](../reference/config.md)), and it compares the theme's own `theme.json` and `styles/` with these files:

- **You are asked which you want.** Asked in Claude Code with a theme's folder, you are asked every time whether to change the theme itself or only get the patch, whatever words the request used.
- **A patch to apply.** `contracts/wordpress/theme.diff` brings the theme in line. Apply it in the theme's folder with `git apply`.
- **Or applied for you.** With `--apply`, the theme's files get what the patch says, and the patch stays as the record: `git apply -R` with it, in the theme's folder, puts the theme back as it was.
- **Everything else is kept.** Templates, layout, a font's files, the names the theme gave its presets and every style the system does not write stay as they are. The theme's own indent and line ends are kept too, so the patch holds only what changed.
- **What only the theme has stays.** A preset Figma does not have is kept and named in the run's lines, for a person to add to Figma or remove.
- **Every audit checks it.** With `wordpress.theme` set, every audit writes the view and the patch again, and never applies it. A theme in line with Figma gets no patch.

### The whole system in DSDS too

Beside the contracts, `contracts/dsds/` holds your system in [DSDS](https://designsystemdocspec.org), for a team that documents its system in that format. It says what the engine knows and links the rest, as DSDS asks: the contract as each component's spec, the code file as its source, the Figma component, and your own pages, whose guidance is never copied back.

What it holds:

| File | What is in it |
|---|---|
| `system.dsds.json` | The index: your system, the platforms it ships on, where its code is (`sourceRoot`), the shared rules, and a link to every other file. |
| `components/<id>.dsds.json` | One file per component: its variants and states, what it nests and the tokens it paints with, what to use instead, what never goes with it, and its status. |
| `tokens.dsds.json` | One entry per token, pointing at its place in `tokens.json` (its value is never copied), and one theme per mode. |
| `patterns/`, `flows/`, `foundations/` | One file per page of your intent layer, linking the page and naming the components it uses. |

Each part, in DSDS's own terms:

- **Tokens.** Each points at its place in the DTCG file with a JSON Pointer (`../tokens.json#/text/primary`). A text colour lists the surfaces it reads on at 4.5:1 or more as a `combo`, and the one it was made for.
- **Themes.** One per mode, when your system has two or more. The first holds each token's own value, and each other one `extends` it. Light and dark say their `colorScheme`.
- **What never goes together** is a `combo` on the component, at `must-not`, where the other component has an entry. One the view has none for stays a sentence in its guidelines.
- **Shared rules.** How your system builds a component in Figma and in the code (`contracts/construction.json`) is written once, in the index's `shared` list. A rule every component follows is a `must`, one most follow or your team decided is a `should`, and one still to decide is left out.
- **The status on each platform.** A component Figma has and your code does not yet is `planned` on each platform the system ships on, beside its own status.
- **A uuid that survives a rename.** Each component, page, theme and token gets one, made from what stays when a name changes: the Figma node, the code file, the page's file, Figma's own id for a variable or text style. When one of those changes too, the uuid the last build wrote is kept while any other still matches. A token gets its uuid once Figma is read again with this version (the read keeps each variable's id, and `tokens.json` carries it), and a token read through a route that gives no id has none.

Every file it writes passes DSDS's own schema for the version it is written in, and DSDS's own reference validator over the whole view:

- **A deprecated component or token** says why (`deprecationNotice`), and a component names what replaces it (`replacedBy`).
- **Each link** uses a `rel` DSDS names: `design` for the Figma component, `relates-to` for your page, `file` from the index.
- **Each pointer resolves.** A component's `uses`, a combo and a pattern's components name only entries the view has.
- **Each value of a variant** is an object of its own, with a description.
- **An id** is in the form DSDS allows. A Figma name with a space keeps its words, joined by a dash (`Show icon` becomes `Show-icon`).
- **The engine's own fields** sit under one namespaced key in `$extensions`.

**Written in your version.** Your intent layer is read in the DSDS version its files declare, never asked to move. The view is written in that version too when the engine has been tried against it: 0.25.1 (the version it is pinned to), 0.24.0, 0.23.1, 0.23.0 and 0.22.0. A version before 0.23.1 has no `uuid` field, so the uuid is kept under the engine's key there. Any other version gets 0.25.1, and the run says so in one line, since tools made for it may not read the view.

**A new DSDS release is tried before the engine moves to it.** DSDS is before 1.0, so a minor release may break. Once a week a job looks for a new release, tests the engine against it and opens a pull request. Until a person merges it, nothing changes. See [Keeping up with DSDS](development.md#keeping-up-with-dsds).

### The contracts in the open component specs format

`contracts/specs/` holds the same components in the open component specs format (schema 0.39), for a team that specifies its components that way. One spec per component, and `index.json`. `--contracts-out` publishes it too, in `specs/` beside the contracts.

Each spec says only what the contract knows:

- **Where Figma holds it.** Its page and node, and whether it is a set of variants or one component. The page comes from the Figma capture; a component captured before the engine read pages gets it on the next capture.
- **Its anatomy.** The frame, the frames inside it that Figma lays out, the text layer each text property writes, the instance each swap swaps, and each slot.
- **Each part's class in the code.** A part named in Figma (Label, Icon leading) is paired with the class the component's own file puts on it, when one class is that name (`.label`, `.btn__icon-leading`). A part with no such class, or two, stays unpaired rather than guessed.
- **Its props.** Each with its type, its values and its default. A variant of False and True is a boolean. What the code calls the prop, and how it writes Figma's values, sits beside it.
- **Its styles, as tokens.** The frame's padding, gap, corner radius, height and type style. Its fill and stroke in the default, and what each variant paints differently. A text colour goes on the text only when the component has one text property.

- **Held to the system each time.** The specs already on disk are read before they are written again, against the components and tokens the system has now: a prop the component no longer takes, an option a prop no longer has, a token nobody declares any more, and a spec whose component is gone altogether. Each is named with the spec's own file and line. A team that committed its specs, or built from them since the last run, has been reading a component that may have changed shape underneath — and the run that says so has just put them right.

Anything else is left out, never guessed: where a part sits, a part whose kind the contract does not know, a text colour with several texts to choose from. The index says what each spec leaves out. It also links each spec to its contract, its code file and its Figma component, so nothing is copied twice.

A test holds every spec the demo builds to a schema written from the format's published types, where each prop must read as exactly one kind.

### Sent to GitHub or GitLab

`--contracts-out` with no folder sends the contracts to the team's contracts store (`--store contracts.write=<GitHub or GitLab link>`), as one commit.

- **One per component.** Published, the contracts are one per code file. A system that keeps several components in one file sets `contracts.layout` to `"name"`, for one per component name.
- **The default branch, unless you name one.** With no branch in the setup, they go to the repository's default branch, by the name the host gives it.
- **What you may push is the host's to say.** On GitLab, a protected branch gets a merge request. On GitHub, it refuses as it would from your terminal, and the run says what it said.

### Carried inside each release

The contracts and `llms.txt` say what your system is today. A product on an older release needs what **that** release has. So the engine can put what an agent reads into the package you publish, and a product reads the copy it installed.

```bash
rms-design-system-engine --agent-files
```

**What goes in.** One folder, `agent-files/`, in each package that holds components:

| File | What it is |
|---|---|
| `llms.txt` | The index: each component, when to use it and where its contract is |
| `<name>.contract.json` | One contract per component |
| `tokens.md`, `tokens.json`, `tokens.css` | Each token by the name the code writes, with its value in each mode |
| `rules.md` | The rules to hold what was written to |
| `catalog.json`, `checks.json` | What the checks read when they run in a product |
| `release.json` | The version, and a fingerprint of every file |

**It is a patch.** The engine writes nothing in your system and publishes nothing. It prints every file that would ship, everything it left out and the command that applies the patch. Set the release's version first, then apply the patch and commit it with the release. Run again with nothing changed, it says the folder is up to date.

**How the folder gets into the package** depends on how your package says what it publishes:

| Your package has | What the patch changes |
|---|---|
| `files` in `package.json` | The folder is added to the list |
| No `files` | Nothing, every folder is published |
| A map of paths in `exports` | The folder's path is added, so it can be imported |
| `ng-package.json` (an Angular library) | The folder is added to `assets`, and to `files` when there is one |
| Several packages in one repository | Each one gets the components its own folder holds |
| A folder another build fills (`publishConfig.directory`, `npm publish ./dist`), or `ng-package.js` | Only the folder. What to add by hand is said |

The result is then tried with `npm pack` in a scratch copy, so a file an ignore list would still leave out is found before you publish.

**What never ships.** The team's notes, decisions and open questions, people, the products and their files, Figma links and node ids, and the differences between Figma and the code. A Figma link, an email address or a folder on somebody's computer written inside a description is taken out, and the run says where.

To keep a component, a token or a page home too, do any of these:

- Write `@internal` in its description in Figma, in its code or on its page.
- Write `"internal": true` under the component in `contract.authored.json`.
- Name it in `ds-config.json`: `"agentFiles": { "internal": ["lab/*", "betaCard"] }`. `*` stands for anything.
- Start its name in Figma with `.` or `_`, Figma's own way to leave it out of a library.

When somebody's words still name something kept home, the run says which files to read before they go out.

**What changed between two versions.** `design-system-engine-releases.json` keeps each version's fingerprints, so the run says which contracts, tokens or rules changed since the version before. `--products` says the same for each product, from the release it has.

#### In a product

Run from a product, `--query`, `--edit-check` and `--check-ui` are answered by the release in its `node_modules`, and say which one: *Read against @acme/ui 1.4.0, the release this product has installed.* It works alike in Vue, React, Angular and Web Components, and for Claude Code, Codex and Cursor, with the system's repository beside the product or not on that computer at all. The check each edit gets and the one before a commit read it too when the system is beside the product.

When the installed release carries no such files, that is said, with what was read instead:

1. The system's own repository at that version, when it has the tag.
2. The system as it is today, which may have names the product does not.

A prototype that pinned a release keeps reading its pin. A product linked to the system's own folder has no release of its own, so it reads the system as it is, and says so.

`--ask` and the prototype catalog answer from the system as it is today. Asked from a product on another version, they say so first.

**The block in its instructions.** An agent told only that the files exist mostly never opens them. So the product's own instruction file gets a short block that names the work that calls for each one: building a screen, choosing a component, writing a colour.

```bash
rms-design-system-engine --agent-files --product Shop
```

It is a patch for the product's team, for `AGENTS.md`, `CLAUDE.md` or the Cursor rules the product already has. With none, it is a new `AGENTS.md` and a `CLAUDE.md` that points at it. Run in the product's own folder, `--product` is not needed. It is not offered while the installed release carries no files, since it would point at nothing.

### Code Connect drafts

The engine reads the Figma Code Connect files your project commits: each code prop and the Figma property it reads, a property that only decides whether another is written (in either form), and, in the template form, what fills a slot between the component's tags. A text or a swapped instance written into a slot the code has pairs with that slot. For a component that has a contract but no Code Connect file, it can draft one: `rms-design-system-engine --code-connect-draft` (see [Commands](features.md#write-component-specs)).

- **From what the contract pairs.** Each Figma property's code prop, an enum's values as Figma and the code write them, the booleans, the texts, the instances it swaps, and a switch that decides whether another prop is written.
- **Slots filled.** In the template form, what fills a slot is written between the component's tags: the default slot's content as it is, a named slot's in the element its framework uses (`slot="icon"` for a web component, `<template #icon>` for Vue), guarded by the property that decides whether it is filled.
- **React's named slots are props.** In a React draft, a named slot is written as the prop it is (`<Card header={…}>`), in either form, and the property that decides it wraps it or guards it.
- **Swapped instances and Figma slots, the documented way.** A swapped instance is `figma.instance('Icon')` in the classic form, and in the template form `getInstanceSwap('Icon')`, written as what its own Code Connect renders (`icon?.executeTemplate().example`; `renderProp` for a React prop). A Figma slot property is `figma.slot('Body')` or `getSlot('Body')`. Both need a recent Code Connect CLI.
- **Conditions in the classic form too.** A property that decides whether a prop is written wraps the call that fills it: `figma.boolean('Show caption', { true: figma.string('Caption'), false: undefined })`, the other way round when it decides it off, or an enum on the option it decides it under.
- **In the form you already use.** The classic `figma.connect` form or the template form, whichever your own files are in. With none yet, React gets the classic form and Vue, Svelte and web components the template form. `--form=classic` or `--form=template` picks one.
- **Marked as a draft.** Its first lines say so. Whatever the contract does not settle is a TODO comment where it goes: a value the code does not list, a Figma property no code prop is, the import.
- **Never in your code.** The drafts go to `.design-system-engine-out/code-connect-drafts/`, in the same folders as each component's file. A person checks each one, moves it beside its component and publishes it with their own Code Connect tooling.
- **Read back before it is written.** Each draft reads back through the same reader the engine uses for your Code Connect files, to the same pairs it was written from (a test holds it to that).

### Variable names in Dev Mode

Each Figma variable can be given its name in the code (its CSS custom property), so a developer inspecting a frame in Dev Mode reads the token they will write. It is written once you say yes, and can be taken back. Components reach their code through [Code Connect](#code-connect-drafts).

### Contract changes on a merge request

A merge request (GitLab) or pull request (GitHub) can show what it changes in the component contracts, before anyone merges it.

- **What it compares.** The contracts built from the merge request's code with the base branch's. The base is what the last build on the base branch kept, or the contracts you published last (`--base <folder>`).
- **Per component.** The props, options, states, slots, code props, events and tokens added, removed or changed.
- **What breaks.** A prop, an option or a state removed, a default changed, or a whole component removed. These are the same rules the engine uses to record a release.
- **Who uses it.** The products that use each changed component, with how many files, and the system version each product is on.

A breaking change is accounted for when any of these is true:

- A person signed it off: `rms-design-system-engine --sign-off "breaking change to shelfItem" --by "<who>"`.
- It is recorded as a release in `design-system-engine-releases.json`, newer than the base.
- The component's own version has a new major in `contract.authored.json`.

What you get:

| Situation | Exit | What it says |
|---|---|---|
| A breaking change nothing accounts for | 1 | Each change, such as `− prop Size options: L (breaking)`, and how to account for it |
| Changes, none of them breaking, or every one accounted for | 0 | Each change, and who signed it off or which release holds it |
| Nothing kept from the base branch yet | 0 | That there is nothing to compare, so it passes |
| No contract could be built from this code | 2 | That nothing can be compared |

- **How strict.** `ds-config.json` `contractChanges.failOn`, or `--fail-on`: `unaccounted` (the default), `breaking` (any breaking change fails) or `never` (it only reports).
- **For the merge request.** The same report is written to `.design-system-engine-out/contract-changes.md`, ready to post as a comment.
- **A rename, with its way across.** A prop gone and a prop new holding the same type, options and default are read as one prop renamed, and a value moved in place in a prop's options as one value renamed. For each:
  - the system keeps the old name as a deprecated alias, with a warning, until its next major version, which removes it
  - each product that still writes the old name gets a patch that writes the new one (`handback/renames-<product>.diff`), and the system's own pages get `handback/renames.diff`
  - `handback/renames.md` counts the places each product still has on the old name
  - nothing is applied: a person applies each patch in its own folder
- **It only reports.** It never changes your code. Your pipeline decides what a failing exit stops.

#### Set it up in CI

Two steps:

1. **On the base branch**, keep each build's contracts: `rms-design-system-engine --contract-changes --record`. It writes `.design-system-engine-out/contracts-last-build.json`.
2. **On each merge request or pull request**, compare: `rms-design-system-engine --contract-changes`.

GitLab (`.gitlab-ci.yml`):

```yaml
.contracts:
  image: node:24-bookworm
  before_script:
    - git clone --depth 1 https://github.com/rafaelmatosdasilva/rms-design-system-engine.git ../engine

contracts-keep:
  extends: .contracts
  script:
    - node ../engine/audit.mjs --contract-changes --record
  artifacts:
    paths: [.design-system-engine-out/contracts-last-build.json]
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

contract-changes:
  extends: .contracts
  script:
    - mkdir -p .design-system-engine-out
    - 'curl -fsSL -H "JOB-TOKEN: $CI_JOB_TOKEN" -o .design-system-engine-out/contracts-last-build.json "$CI_API_V4_URL/projects/$CI_PROJECT_ID/jobs/artifacts/$CI_DEFAULT_BRANCH/raw/.design-system-engine-out/contracts-last-build.json?job=contracts-keep" || true'
    - node ../engine/audit.mjs --contract-changes
  artifacts:
    when: always
    paths: [.design-system-engine-out/contract-changes.md]
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
```

Before the base branch keeps its first build, nothing is fetched and the check passes, saying so.

GitHub (`.github/workflows/contract-changes.yml`):

```yaml
name: contract changes
on:
  push:
    branches: [main]
  pull_request:
jobs:
  contracts:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: git clone --depth 1 https://github.com/rafaelmatosdasilva/rms-design-system-engine.git ../engine
      - uses: actions/cache/restore@v4
        with:
          path: .design-system-engine-out/contracts-last-build.json
          key: contracts-main-${{ github.sha }}
          restore-keys: contracts-main-
      - if: github.event_name == 'pull_request'
        run: node ../engine/audit.mjs --contract-changes
      - if: github.event_name == 'push'
        run: node ../engine/audit.mjs --contract-changes --record
      - if: github.event_name == 'push'
        uses: actions/cache/save@v4
        with:
          path: .design-system-engine-out/contracts-last-build.json
          key: contracts-main-${{ github.sha }}
```

Name your base branch where it says `main`. To post the report on the pull request, add a step that reads `.design-system-engine-out/contract-changes.md`.

### What a Figma branch would change, before it merges

A Figma branch merges, and the code finds out after which contracts it moved. Ask before it merges, with the branch's link (in Figma, open the branch and copy its link):

```bash
rms-design-system-engine --figma-branch "<the branch's link>" --name "<what the branch is>"
```

- **The branch is read into a folder of its own.** `.design-system-engine-out/figma-branch/<branch>/figma` starts with the main file's snapshots and names the branch as the Figma file, with no store, so nothing read from the branch reaches your team's snapshots. Your own snapshots and contracts are left as they are.
- **Read the way you read Figma.** figma-cli or Figma Console MCP read it straight away, with the branch open in Figma. With the Figma tool of your agent's session, the engine says which folder to read it into, then compares with `--read`. A `design.json` made from the branch works too: `--design <file>`.
- **Compared from your own code.** The contracts are built twice, on the main file's snapshots and on the branch's, and compared the way a merge request's are: each option, state, slot, token and default that moves, what breaks in the code, and which products use the component.
- **Said, never blocked.** The run always passes: the person decides whether the branch merges, or whether the code changes with it.
- **Where the team reviews.** The report is written to `.design-system-engine-out/figma-branch-changes.md`, to paste into the branch's review in Figma and into the merge request. The engine reads Figma and never writes to it, so it posts no comment there itself.
- **On the control center.** Activity lists each contract the branch would change, under Documentation as a contract proposed, the branch named, from the next build.

### What a library update takes from the designs, before it is published

A text layer split in two or a property made a slot looks like a small change in the library. In each design that uses it, the words typed there and the icon picked there go when the update is accepted. Ask before you publish:

```bash
rms-design-system-engine --library-losses
```

- **Keep what is published now.** Run `--library-losses --published` right after each publish, and commit the snapshot it writes. An earlier version is read from Figma's history with a `FIGMA_TOKEN`: `--published <version id or date>`.
- **Name the files that use the library.** List them in `ds-config.json`: `"productFiles": [{ "name": "Checkout", "figma": "<the file's link>" }]`.
- **Each loss, where it happens.** The component, what changed in it, the file, the screen and what was set there: the words typed, the component swapped in, the value picked, what fills a slot. A screen that set nothing on what changed is not listed.
- **A rename is asked, never guessed.** One that Figma's own ids confirm is listed as at risk. A name gone with a new one beside it is a question for whoever changed the library, answered with `--answer "Card/layer/Heading=Title"`.
- **Old and new names as a map.** `library-renames.json` keeps each pair and who confirmed it, for whatever puts the settings back.
- **What was not read is said.** A file nobody could open is listed as not read, never as safe.
- **It only reads.** Without a token it writes a read-only script to run in Figma, one file at a time. No model is used, and the same readings give the same report.

### Which option changes which part

A developer read which option moves which part from the list of variants, one at a time, and a binding lost in a variant nobody opened stayed hidden. Each contract now carries `optionParts`, read from how Figma builds each variant:

- **Each option against where the component starts.** For every option of every variant axis, the variant that differs from the resting one on that axis alone, layer by layer.
- **Every value Figma has on a layer.** Each variable it binds, its opacity, border width, text size and style, padding and gap, whether it shows, and what it sets on an instance it holds.
- **A binding lost.** A value bound to a variable where the component starts and to none in the option is marked, with the layer it is on.
- **An option not drawn.** One no variant draws beside the resting options is listed as such.
- **Beside the code's.** The component's Variants area shows it as a grid and measures your code's drawing of each part in the browser, so a value Figma changes and the code draws the same is marked.

### Contracts for patterns and flows

A component's contract says how to use one piece of code. A pattern (Save, Error, Empty) or a flow (Settings) is how several are put together, and that lived only as prose in the intent layer. Each one now gets a contract of its own, written from its page:

- **The components it uses,** only names your system has, in their own spelling.
- **Its rules, each at its level:** must or should.
- **When to use it, when not, and the mistakes to avoid.**
- **Where it came from:** the page it was read from. Edit the page, never the file.

They are written beside the components' contracts, in `patterns/` and `flows/`, as `<page>.pattern.json`: never `.contract.json`, which every reader takes for a component's. A pattern your intent layer no longer has loses its file on the next run. Templates already have contracts of their own, from their code.

### Contract changes in Activity

Each build of the control center compares the contracts with the ones the last build read, and the Activity page lists what changed under Documentation, each row saying it is a contract:

- **A component's contract:** a property, option, state, slot, event or token added or removed, a default changed. A change that breaks a product says so.
- **A pattern's or a flow's:** a rule added or removed at its level, a component it uses added or removed.
- **Only real changes.** A build that writes the same contracts again adds nothing, and the first build only records what it read.
- **Done by a person, never the engine.** Where your contracts are kept in a GitLab store (`stores.contracts`, a project and a path in it, your intent layer's repository included), the author GitLab recorded on the store's newest commit there: the person whose run wrote them, named as your intent layer's commits are. Without a store: in a pipeline, whoever pushed or started it; on your computer, the GitLab account whose token the engine reads with (the token needs the `read_user` scope to say whose it is), else your git name (`git config --global user.name`). A scheduled build names the schedule.

### Options a component never takes together

An agent that sees `Size="M"` and `Icon="true"` in a contract will put both on one instance, even when no variant in Figma has both. The engine writes such pairs into the contract as `neverTogether`:

- From Figma: each option is drawn in some variant, but no variant draws the two together. When the pair empties more than one variant of the grid, the variant-grid check stops calling those a missing variant. One empty cell of a two-axis grid could be either, so it is still asked about, and other gaps still are.
- From the code: a props type made of several combinations, where no combination takes both (`{ variant: 'link'; size?: never } | { variant: 'solid'; size?: 'm' | 'l' }`), in Vue's `defineProps` and React's props alike. A check the component makes as it runs, that throws or warns when the two are set together (`if (this.size === 'xs' && this.icon) throw …`), in Angular, Lit, a plain custom element or React.
- From your stories: a control shown only on a condition of another (`argTypes.icon.if = { arg: 'size', neq: 'xs' }`).
- From your written page: a line that says never, don't or avoid and names two options in the code's form (``Never use `size="xs"` with `icon`.``).
- From your team: list them in `contract.authored.json` as `"neverTogether": [{ "props": { "Size": "M", "Icon": "true" }, "why": "the icon does not fit" }]`.

Each pair says where it was read, and your team's word comes first. The pair goes everywhere an agent looks: under the component in `llms.txt`, in its `--query` answer, in `--check-ui` and in the edit check, which names the pair in the code's own prop names (Vue, React, Angular and Web Components alike). In the control center, the Playground greys out an option that would make the pair.

### How two components sit together

An agent can use each component right and still put them together wrong: the main button first in its row, or a toast beside a banner. Where your team has written how two components sit together, the engine turns the sentence into a rule it can hold:

- **Order.** "In a row of actions the main one comes last", "`SearchField` comes before `FilterButton`".
- **What goes between.** "A `Divider` goes between a `SearchField` and a `FilterButton`".
- **Never neighbours.** "Never place a `Toast` next to a `Banner`".
- **Only in one place.** "The primary `Button` always comes last in the `Toolbar`".

Where the rules come from:

- **Your own words.** The engine reads a page's rules, its common mistakes, its other sections and its decisions. It also reads `DECISIONS.md`, your decision records, and the comments and descriptions in your stories. English and Portuguese are both read.
- **Drafted, with its place.** Each rule is proposed like any other rule of a page (`--check-intent` and the Documentation page of the control center list them), with where it was read. It appears on the page of a component it names. If none of them has a page, it is not drafted.
- **Nothing is held before a yes.** `--intent-decide "<key>" yes` writes it into `contract.authored.json`, under `guards`. A no after a yes takes it out.
- **Never half read.** A sentence with a condition or an exception ("unless the toolbar is full"), or one about left and right, stays a rule for a person to judge.
- **A name that is not there is a finding.** When a rule places a component the system does not have, `--check-intent` says so.

Where a rule is held, in Vue, React, Angular and Web Components alike:

- **The edit check** flags an edit that breaks it. It reads only what the edit wrote, so a divider taken out is caught by the page review.
- **The page review** of a prototype holds the whole page to it.

How the order is judged:

- **The order the page is read in.** That is the order in the code, which screen readers and the Tab key follow. A row that turns around in a right-to-left page, or stacks on a phone, breaks nothing.
- **Only what is certain.** The two sides of a condition are never compared. A property set by a variable is never called wrong.

Agents read each approved rule before they place anything: in the contract of every component it names (`placement`), in `llms.txt`, in the `--query` answer and in the prototype catalog. A pattern's contract marks the rule with how it is held.

### What to write instead

When a release takes an option away, your team can write what replaces it, once, in `contract.authored.json` under the component:

```json
"replacements": [
  { "from": { "variant": "outline", "size": "xs" }, "to": { "look": "quiet" }, "why": "the small outline was too faint" }
]
```

- **`from`** is the combination a product has today. `"*"` stands for any value.
- **`to`** is what to write in its place, and **`why`** is optional.
- A `from` with two options or more matches only the uses that set all of them.

The contract carries them as `replacements`. A product behind the release is then told only about the combinations it uses that still have no answer (see [Products](collaboration.md#products)).

### What a contract leaves open

A contract is finished when two people building from it, each on their own, would end with the same component. Wherever it says nothing, each of them decides, and so does an agent. The engine lists those places in the contract as `leftOpen`, read from what the contract and the code say. Nobody is asked anything.

- **No default:** a prop that takes one of several options and names none as the default.
- **Open value:** a prop that takes any text or number, with no set of values, and is not content such as a label.
- **State not listed:** a state its role is built with (a button's focus and disabled, a field's invalid) that the contract does not list.
- **Behaviour not said:** what its role raises that nothing written answers, such as where the focus goes when it closes.
- **No limit:** a slot or a label with no length, number of lines or overflow said.
- **Option not explained:** an option that nothing written says when to pick.
- **Rule without a reason:** a rule of its page that gives no reason and points at no decision.

The run counts them by kind. `llms.txt` and `--query` list them under the component, and tell an agent to say which way it chose rather than choose silently.

### How open a component is to restyling

A free input hands one of the system's decisions to every place that uses the component: a class name, a style, a colour or a padding taken as text, or every other prop passed on to its root (React's `{...rest}`, Vue's `v-bind="$attrs"`). A closed input keeps the decision in the system: one of a set of named options, or on and off. Closed inputs are also what lets a type check refuse a value nobody designed.

- **Counted per component** from its own code, in Vue, React, Angular and Web Components alike, into its contract as `restyle`.
- **Warned about** when a component accepts almost anything: two free inputs or more, and no fewer than its named options.
- **Kept with a reason** where a component needs one: `"freeInputs": { "className": "placed by the page grid" }` under it in `contract.authored.json`. It is still counted, never warned about.
- **Seen over time:** each run keeps one point a day in `restyle-openness.json`, the library's free and closed inputs and each component's free ones.

`llms.txt` and `--query` name each component's free inputs and tell an agent to prefer its named options.

### Options typed wider than the code

`size: string` accepts `"medium"` in a component that only knows `s`, `m` and `l`: nothing refuses it, and nothing is drawn for it. The full check reads what the code does with each such option, in Vue, React, Angular and Web Components alike, and offers the closed list to write.

- **Where the list comes from:** the map the value is looked up in, the values it is compared with, and the classes and attribute selectors the styles have for it.
- **Said with it:** a value a story or Figma uses that the code has nothing for.
- **Left alone:** an option shown as text, handed to a plain element (`href`, `placeholder`), used as a measure, or passed on when the map has no entry for it. One you keep open on purpose goes in `freeInputs`, with its reason.
- **Where it shows:** as advice in the full check (`🎚️`) and on the control center's Rules page. The catalog an agent reads, and `--query`, give the values the code answers to, so an agent never guesses one. `"openOptions": false` in `ds-config.json` leaves it out.

### Your contract file, held to its shape

`contract.authored.json` is the one file of the contracts your team writes by hand. A slip in it used to switch a rule off without a word: `useInsted` was read as nothing, so the component it named was never offered instead. Every run now holds the whole file to one closed shape.

- **A key it has no place for.** Said with the key it was most likely meant to be (`unknown key "useInsted" (did you mean "useInstead"?)`). This holds at every level: the top of the file, each component, a binding, `guidance`, a `neverTogether` pair, a guard.
- **A value of the wrong kind.** A list where one sentence goes, a word where a list goes.
- **A name that points at nothing.** A component the system does not have, in a component's own name, `useInstead`, `neverCombineWith`, `onlyInside` or `useFor`'s `instead`, or in a guard on how two components sit together. A Figma property or option that component does not have, in `bindings`, `propDescriptions`, `holds`, `declinedPairs` or `neverTogether`. A purpose `useFor` cannot read, or a behaviour `behaviourExceptions` does not know.

What counts as a name is what the run read: components from Figma and the code alike (Vue, React, Angular and Web Components), each one's Figma properties and options. A name the run had no way to read is never guessed at.

Every problem is said in one run, each with the place of its key (`components.acmePanel.bindings.Size`), right after the contracts are built. Nothing stops the audit for it: each one is read as nothing until it is fixed, so the rule it carries is off until then.

### What the specs are checked for

Each of these is a finding that gives the same answer every time, and is tested with a mistake planted on purpose:

- A Code Connect mapping that points at a Figma node no contract has.
- A Code Connect mapping that reads a Figma property its contract does not have.
- A Code Connect enum option that is not one of the options its contract lists.
- A token export that breaks its format, such as a DTCG colour written as text or a theme.json preset with no slug.
- A token export that refers to something it does not hold, such as var(--x) that no rule declares.
- A token of the system that a token export does not carry.
- A token a token export carries with another value than the system has.
- A value in another mode that a token export able to hold modes does not carry.
- A value in a token export that is none, such as a colour written as #NaNNaNNaN.
- A written spec whose component the system does not have any more.
- A prop a written spec names that its component does not take any more.
- An option a written spec says a prop takes that the prop does not take any more.
- A token a written spec styles a part with that the system does not declare any more.
- A prop a Storybook describes that the code does not have.
- An option a Storybook lists for a prop that the code or Figma does not have.
- An option the code or Figma has for a prop that its Storybook does not list.
- A default a Storybook gives a prop that is not the code's, or Figma's where the code gives none.
- A key in the team's contract file that it has no place for, with the known key it was most likely meant to be.
- A value in the team's contract file of the wrong kind, such as a list where one name goes.
- A name the team's contract file points at that the system does not have: a component, a Figma property or option, a purpose or a behaviour.
- An option typed as any text, or not typed, in a component whose code only answers to a few values, with the closed list to write.

## Maintain usage guidelines

The intent layer says why each component exists, when to use it and when not, and what was decided. It gathers from three places: your own pages wherever they live, Figma's descriptions and notes, and the comments your engineers wrote in the code. The engine writes what it is sure of; what needs judgement is a draft, and a person reviews and approves it.

### How far along each source is

Above the Documentation page's filters, a card for each source its pages come from, in the order of the Source filter: the intent layer, Figma, the contract, the code. A source no page comes from has no card, and no link at the page's top either.

A page comes from the contract or the code when its component's documentation has something written there: its guidance in `contract.authored.json`, a role its contract gives, a comment above a prop. A page has an intent-layer source only from what the page itself holds.

- **The share done, big,** and under it one bold bar of the pages that source documents, each state in its colour: done, to review, missing.
- **What is left, in words.** Under the bar, a line for each state with anything left (5 review, 12 missing), and at the card's foot how many are done (20 of 37 done).
- **How it is counted, in its tip.** The mark at the card's top right says it in a few words: the pages documented in that source with nothing left to write there, out of all of them, rounded down.
- **Each source judged on its own part.** A component's documentation is a list of things, each with the place it belongs: its text in the intent layer, its properties in its contract, its tokens' descriptions in Figma. A page is complete in a source when everything that belongs there is written. A page with no such list (a template, a flow) keeps its own state.

### What the engine is sure of, it writes

A project with no intent layer gets everything the Documentation page finds as a list and nothing else, and most of those lines are never carried into a file by hand. Some of them the engine is not guessing at:

- **The element a component renders.** It read the code: a Vue template, JSX, a Lit template, an Angular template or what a plain custom element writes into itself. A component whose root is a `div` is left alone — a box says nothing — and one your team already answered for keeps its answer.
- **A note that repeats the description.** An agent is shown both and reads the same thing twice, which is how a card that could have said something new says nothing.
- **Your product's own first use of a component**, as an example. Certain that the code is real; a judgement that it is the one to show, so it is written as a draft for a person to approve.

These go into `contract.authored.json` — the engine's own file and no other — and only where the project says it may (the `writes` setting above). What needs a person stays a task: a role that is a choice rather than a reading, Figma's annotations, words only a designer can give.

Two lines are never crossed. What is certain is written as final and what is judgement is written as a **Draft:**, never read as your team's word. And nothing a person wrote is ever overwritten: the engine fills what is empty and removes what repeats, and a sentence somebody chose stays as they chose it.

A component's role in the intent layer follows the same line: written as final when its code renders an element that has one (`<button>` is a button), drafted from what the component does when it renders a plain `div` or `span`, and only ever one of the ARIA roles.

A part your team does not want drafted for now is named in `intentLayer.noDrafts` in `ds-config.json` (`["role"]`, by the name your pages head it with). A page that has the part keeps it. Only the drafting stops, until you take it off the list. A draft already waiting is known by what it says too, so a "Role: button" kept under Rules is never offered a second time.

What each list holds (a page's Data lines) is the engine's own, written from the code:

- **It follows the code.** When the code changes what a list's items hold, the old line comes out and the code's new one goes in, as final, in the Markdown spec and the DSDS page alike. It is never drafted for a person.
- **The changes say only what was made.** A line planned for a page that none of its files holds is listed as not found, in the run's summary and in `CHANGES.md`, never counted as changed.

### An example on every page

Rules tell an agent what to do; an example shows it. A page with none gets one, drafted from how the products use the component.

- **The call the products write most.** The engine reads the files the usage map names for it and finds every call. The form most of them take is the example.
- **In the code's own syntax.** Vue, Svelte, JSX, Angular's bindings, Lit's or a plain custom element's attributes, as the component's contract says.
- **Wherever a product writes it.** A custom element's tag counts in a page, an Angular template or a Lit template alike.
- **Only what the contract has.** Each prop, event and slot in it is one the contract names. A class, a directive or a prop the component does not take is left out.
- **None of a product's own data.** A value the prop takes stays. A product's words become `…`, and an expression is named after its prop.
- **Where it came from.** The line above it says how many of the uses take this form, and the file, line and product it was taken from.
- **Your own story, when no product uses it.** A component with a Storybook story and no use in a product takes its first story as the example, with the story's args, said as the team's own story.
- **A draft.** It goes under Examples, in the page's own format: a code block in a Markdown page, a block of text titled Examples in a DSDS page. Dropped, it goes whole, code and all. A component no product uses keeps the example written from its own code.

### Deciding a page's changes

The Documentation page has one row for each component. Everything its pages ask for is listed in that row, each thing on a line under its status. The most urgent status comes first: Missing, then Review, then Remove. Done shows only when nothing is open. A part's page, and a page about no component, keep a row of their own.

The row opens one panel. When it asks for several things, the panel has a tab for each, and each tab asks for one answer, with one set of actions and a link of its own.

| Tab | What is in it |
| --- | --- |
| Move | A part's page, to move into its component's |
| Text to fix | Its drafts that name something the code does not have, or could say it better |
| New text | Its drafts ready to approve, each once, under its section |
| Rule checks | The guards and rewrites its rules propose |
| Optional checks | The rule checks only the engine's own reading backs, off until you turn them on |
| Decisions | Its other proposals: a page to write, a name to keep, a part's page, a page or a decision to review again |
| Other changes | What is still to write, notes no agent reads |

- **One set of actions at a time.** Approve all, Change and Drop all, for everything the tab proposes. Each sends its decision in plain words to your agent ([Requests for your agent](collaboration.md#requests-for-your-agent)): "Approve all 3 drafts". No item has an action of its own, and no tab has two sets. What you leave stays as it is.
- **A line to fix is never approved as it is.** Its tab's first action is Use the suggested wording, for each line the engine offers one for. A line with none offered is yours to Change.
- **A component with no page is asked about first.** While the engine still asks whether it gets a page of its own, its panel holds that question alone. What its page would say shows once you answer.
- **One draft per section.** The engine drafts one line for each section a page lacks, never a second for the same section, and never a line the page already says.
- **Each draft beside its source.** The props it names, as the code has them (its file and the values each takes), and the line it says again, on the page or in Figma's notes or the code's comment.
- **A name only Figma has is flagged.** A Figma property the code does not take, written as a prop, is shown as a warning on its draft. The engine's own drafts never write one: they say what the code does, or call it Figma's.
- **A rewrite is offered for it.** A draft written before that names one gets a proposed rewrite. It calls the property Figma's and says what carries it in the code: a prop of the same name, or the prop or field the code's own comment says shows it. The review shows it under the draft, and listing the drafts in Claude Code shows it too, ready to take as it is or edit.

### Pages to write, most used first

A component with no page gives agents nothing to read. The engine ranks those components by how far they reach: how many products use them, in how many files, how many times.

- **The list.** `rms-design-system-engine --pages-to-write` prints it, most used first. On the Documentation page, each of those components is a row with the status Missing, never Review: its page is still to write. Under Missing they come in the same order, and each row's panel says its rank and where it is used.
- **Filter the page.** Beside the status chips, one for Source (the intent layer, Figma, your contract), one for Status (Missing, Review, Remove, Done) and one for who a row waits on. Each shows All until you choose, says how many rows your other choices would leave, and they combine; Clear filters drops them.
- **Documented elsewhere is left out.** A component documented in another page, a part of another component, and an icon or sub-part that only sits inside a documented component are listed apart, with why.
- **The first ones are started.** Each run that writes the layer starts pages for the first 10 the products use (`intentLayer.startPages`, `0` for none), beside their siblings, as a yes to writing a page would.
- **Drafted from the contract.** What it is for comes from its description, wherever that was read: your own words, the component's own comment in its code, or Figma ([what a contract says it is for](#what-a-contract-says-it-is-for)). When to use it comes from the products that use it, the values its props take, its states and what it holds. Each line is a draft, never your team's words, and each passes the content check first.

### Parts are not components

Some components exist only as pieces of another: a dropdown's row, a table's cell, a chart's legend. Figma and the code keep each one as a component, but nobody places one on its own. Listed beside the others, they read as more components to choose from, and each asks for documentation of its own.

The engine finds them when two things agree. Either the name sits under the other's in Figma (`grid/Row`), or the name carries the other's and the other holds it. One that components across the system hold is a component of its own, whatever its name begins with. A part is shown inside its root, in a Parts area, and leaves the menu and the counts. Its documentation goes in the root's page, under Parts, one section per part, so it can say how that piece is used. Agents are told to place the root.

When only one thing agrees, the engine asks instead of guessing: a card on the component with an answer to send to your agent. [Tell Claude](features.md#maintain-usage-guidelines) and it records the answer in your intent layer, so it is never asked again.

### The copy, held to your content guidance

The engine always checked a prototype's words against the system's own writing rules. Now it also checks them against the content guidance your team writes in its intent layer: a page about content, voice, tone, writing, terminology or wording, or a Writing section on any page. Pages and lines can be in English or Portuguese (voz, tom, escrita, conteúdo, terminologia, linguagem, glossário, microcopy). Each rule is your team's own, in your words. The engine adds none.

A line becomes a check when one can hold it:

| Your page says | The check |
|---|---|
| Use "sign in", not "log in" · Avoid "see", use "view" instead · Avoid "please" and "simply" | A term to avoid, and what to say instead |
| No exclamation marks · No emoji · Use "and", not "&" · No full stop at the end of a button | The mark itself, in the parts the line names |
| Buttons start with a verb | A button or link that starts with an article, a possessive, a yes or a no |
| Errors never blame the person | An error, alert or toast that says "you entered", "invalid", "wrong" |
| Write in sentence case (or title case) | A heading or label in the other case |

**In Portuguese**, European or Brazilian, the same checks come from lines such as:

| Your page says | The check |
|---|---|
| Use "iniciar sessão", não "fazer login" · Evite "clique aqui" · Não use "ups", use "erro" | A term to avoid, and what to say instead |
| Sem pontos de exclamação · Não use emojis · Os botões não terminam com ponto final | The mark itself, in the parts the line names |
| Os botões começam com um verbo | Verb first |
| Os erros nunca culpam a pessoa | No blame |
| Use maiúscula apenas na primeira palavra | Sentence case |

How a line is read, in both languages:

- **The word to avoid goes in quotes,** straight or curly. Without them, "avoid jargon" is a kind of writing, and no check can hold it.
- **The word to say is never flagged,** even when it holds the one to avoid: with Use "email address", not "email", the label "Email address" passes.
- **The marks a rule can name** are exclamation marks, question marks, emoji, ampersands, semicolons, ellipses and full stops. A full stop is looked for at the end of a text.
- **A rule about a mark** can be for buttons, links or errors. One for another part, such as headings, is not checked.
- **A sentence with a condition,** such as Avoid "please" unless you ask for something hard, is not checked. In a list of words, below, a condition can be.

Copy is read in both languages, whichever one the rule is written in.

**A list of words, kept as a table,** is read too. Each row is a rule, with its condition:

| Word | Use | Instead | Notes |
|---|---|---|---|
| log in | Avoid | sign in | |
| utilise | Avoid | use | On screens. Fine in documentation |
| setup | Avoid | set up | As a verb |
| fatal | Avoid | | Only for serious errors |
| whitelist | Avoid | allowlist | When talking to partners |
| simply | Take care | | It can sound dismissive |

- **The columns** can be in any order, under the names teams usually give them, in English or Portuguese (Palavra, Estado, Em vez disso, Notas). Two columns are enough: Avoid and Say instead.
- **A condition a check can read** names a screen or documentation, a button, a link or an error, serious errors, or a verb or a noun. The word is held there and nowhere else: "Setup" on a button is found, "Your setup is ready" is not.
- **A word kept for some places,** such as Only for serious errors, shows as Take care on the Voice page, and is still an error everywhere else.
- **A condition no check can read,** such as When talking to partners, makes the row a note. So does a word to take care with. The check shows it with ℹ️ for a person to decide, never as an error.
- **A word that could be either,** such as "setup" in "Setup guide", is a note too.
- **A list on a component's page** holds for that component only.
- **Any other table** is left alone: one about tokens, components or properties, a Do and Don't, or a glossary of meanings.

The list is on the control center's **Voice** page, and Ask answers from it: "which word do we use for log in?", "dizemos sign in ou log in?". When your products say one thing in two ways, such as "email" and "e-mail", and the list has neither, Voice suggests a row to add, in your table's own columns. Add this row and Not needed each send a request to your agent. Not needed is kept as a decision, so it is not suggested again. Suggestions come from what your products write in labels, titles, placeholders, buttons and links.

Each prototype check prints a ✍️ COPY section. Each finding names its rule and the page it comes from, for example: `"Log in" says "log in", which Content says to avoid: say "sign in"`. The findings go into the prototype's check, so the Prototypes page shows it as Fix, each one with a Copy fix. A line no check can hold (sound like a helpful colleague) is never guessed at, nor counted as held: the check says how many are not checked and shows the first ones, for whoever reviews the copy. When no line can be held, it says that nothing was checked.

Both kinds of prototype are checked: a composition, word by word, and a page of your code, from what its components show (label, text, title, placeholder, and the words inside a button or a link). With no content guidance in the intent layer, the check says nothing. A rule that does not fit a screen is the team's to change on its page, never the prototype's to ignore.

### The states each component owes

- A component's page can list the states it must have, such as error, loading, success, disabled or read-only.
- Write them in front matter as `states: [error, loading, read-only]`, or as a list under `states:`. In a DSDS file, use the entity's `metadata.states`.
- Or write them as a section, if your pages are prose rather than metadata: a heading that says they are required — **Required states**, **States it must have** — and the list under it is read the same way. A plain **States** heading is left alone: that is the list of the states a component *has*, copied from Figma or the code, not the ones it owes.
- Both are read, so a page may use either or both, and a state named twice is counted once.
- The engine looks for each state in Figma and in the code, by what it means and not only by its name.
- In Figma it finds a variant value such as `State=Loading`, or a property that turns the state on, such as `isReadOnly`.
- In the code it finds a prop such as `loading` or `readOnly`, or a rule or attribute the component reacts to, such as `:disabled`, `aria-busy` or `.is-loading`, in the component's own file.
- A state one side lacks becomes a task for that side, on the component's page and in the Tasks, with what the engine looked at.

### Pages to review again

A page is right when it is written. Then its component changes: a prop is added, a value is dropped, a token is renamed. The page still says what was true before.

- **Comments left in Figma.** With `FIGMA_TOKEN` (and its File comments scope), each read of Figma also reads the comments people left in the file. Each thread pinned on a component shows on Activity and on that component's changelog: what it says, its replies, who wrote them, and whether it is open or resolved. A comment on no component is left out. The engine only reads them; it never posts or deletes one.
- **Figma's own history, asked for.** `--figma-history <component>` says what changed in it between two versions of the file and who saved the versions between; `--figma-blame <component> --property <name>` (or `--layer`) finds the version that brought one in, with its day and author. Both read Figma's versions with `FIGMA_TOKEN` ([the options](../reference/usage.md)).
- **The engine notices.** It keeps each component's props, the values they take and its tokens from run to run. It also reads the code's history and the history of your Figma snapshots, from the snapshots store or from the commits of your own repository. Each commit is read once and kept, so a run reads only the new ones. It never asks Figma or GitLab again for this. The first read of Figma is not a change.
- **The page is marked, not removed.** On the Documentation page its status is Review, Changed since written, with what changed and since when. Agents still read every line, with a note beside it: check it against the contract.
- **A removed name is said.** When the page still names a prop or token the component no longer has, the page says which.
- **Its examples are checked too.** Each call of a system component in the page's code blocks, the page's own or any other, may set only props it has today, to values they take. An example is what an agent copies, so one written for an older version is marked Out of date, with the prop or value it no longer has. An expression, an event and a directive are left alone.
- **And drawn.** When you check the layer, each example is drawn by your system's own build (Vue, React, Lit or Angular), as the accessibility check draws every component. An example that throws, or draws nothing, is a finding at its page and line, with why. Only what it writes literally is drawn: a value in an expression is the product's, so that prop keeps the component's default.
- **A person settles it.** Edit the page, or say it still holds. The answer is kept with who gave it and when. The page is not marked again until the component changes again.
- **Decisions too.** An answer the team gave (a part documented in its parent's page, a name kept, a page kept where it is) is dated the same way. When its component changes after it, the decision is marked to review again on its page and in History, and agents read it with the same note. It still stands until a person says. Say it still holds, and it is kept with who and when; withdraw it, and its question is asked again.
- **A component with no page is reviewed too.** When the team answered that a component needs no page of its own, and it changes, the Documentation page gives it a row: Review, Decision to review again, with the same answers. One documented in another page is reviewed on that page's row.

### Examples written on the system

Agents copy an example as it is written. One example that writes a padding by hand becomes the same padding on every screen built from it. So every example is held to what your system has, with the same checks the edit check runs on an agent's edits.

- **Where it reads.** The code blocks of your intent layer's pages, and the story and example files beside each component (`TileOne.stories.ts`, `TileOne.examples.vue`). A page you write or change is checked on its own, and the whole layer with its story and example files.
- **A value your theme has a token for.** A colour, padding, margin, gap, corner radius or font size written by hand, where a token holds that same value. The finding names the token to write. A value no token holds is left to the edit check.
- **An inline style.** However the framework writes it: `style="…"` and `:style` in Vue, `style={{…}}` in React, `[style.padding.px]` and `[ngStyle]` in Angular, `styleMap()` in Lit.
- **A class your system does not define.** Only when the engine can know every class your style sheets define. It never judges classes in a Tailwind project, where a sheet builds its selectors (`#{…}`), or where it imports another package's sheet. A class bound to an expression is never judged.
- **A value in brackets.** In a Tailwind project, a utility such as `rounded-[4px]`, with the theme's utility to write when it has that value.
- **Against its own page first.** An example that breaks a rule written on the same page (a padding by hand beside "use the spacing tokens") quotes that rule, and comes first among the page's findings.
- **What not to do is left alone.** An example under Don't, Incorrect or Avoid, or marked so in a comment, is there to break a rule. So is a Storybook decorator's frame around a story.
- **Where you see it.** `--check-intent` lists each one as Off the system, with its page or file, its line and the fix. On the control center it is one of the page's findings on the Documentation page, under Fix.
- **The usage line `--query` shows.** The line of real product code shown as a component's usage (`--query` and the MCP's `query` tool) is held to the same checks, with the props the component has and the values they take. The first line with nothing off the system is shown, and none at all rather than one written off it. A product's own classes are its own there, and are not judged.

### Examples that follow your own rules

Guidelines can say one thing and show another. Agents copy the example, so the wrong one spreads. `--check-intent` holds your good examples to your own rules, whatever page each is on.

- **Words.** A good example that uses a word, a mark or a way of writing your content guidance rules out. It reads the words in code samples, in stories and quoted under a Do.
- **Code.** A sample that does what a rule forbids: one component inside another, a prop value never to use, a prop or slot always needed, an import that was replaced or a token not to write. Samples in Vue, React, Angular and Web Components are read alike.
- **Limits.** Two lines that give different limits for the same thing, such as a button label of at most 3 words on one page and 5 on another.
- **Both sides, side by side.** You see the rule and the example, each with its page. Either one may be the old one, so a person settles it.
- **Advice only.** It never fails the check, marks a page or changes a score.
- **What is left alone.** An example shown as what not to do, a rule with a condition or an exception, a draft, and a rule whose check your team turned down. So is how many of a component fit on one screen, since a sample is not a screen.

### Evidence first

When the engine proposes an answer to a decision (a page to write, a part to document in its parent's page, a name to keep, a page to review), it lists every answer it could take, each with what speaks for it:

| Where it comes from | For example |
|---|---|
| Figma | Its name sits under another component's |
| The code | Only one other file uses it |
| Products | Two products place it on its own, from the usage map |
| Your pages | The layer already documents other parts in their parent's page |
| Past decisions | The team kept the same name on another page |

Each piece is strong, some or weak. The answer with the most behind it is proposed. When another answer has as much, the proposal says the evidence is split and a person decides.

- **A change to a rule needs more than the engine.** A guard or a rewrite with nothing behind it but the engine's own reading is never proposed as a yes. It is shown with the rest, under a line saying the engine has no ground for it, with No as its answer until you say otherwise. A rule your page marks as a must, or a yes the team gave to one like it before, is proposed as usual.

### Who decides

Everything that waits on a person names the person: from `owners` in `ds-config.json`, by component or by area, with `*` for the rest ([Who owns what](audit.md#who-owns-what)).

- **On the Documentation page,** each row to review says "Waits on" and the name. A chip for each person shows only theirs: "Waiting on Cards team 3".
- **In the audit,** one line counts them: "3 waiting on Cards team, 1 waiting on QA lead".
- **An answer records who gave it.** When that is not the owner, the page and the command say so. The answer still stands; nothing is blocked.

### Your rules, read against each other

Everything written for an agent reaches it at once: your guidelines, each layer of your intent, every component's page and your project's `AGENTS.md`. Written at different times by different people, they start to disagree. The engine reads them side by side and hands you three lists:

- **Pairs that cannot both be followed.** Two rules about the same component where one allows what the other rules out, two counts of it (exactly one, against several), or two places it may only go. Whichever the agent reads last wins, so each pair is a decision nobody has made yet.
- **A rule written twice.** The same rule in two places in different words: two rules to read, one rule to follow.
- **Rules nothing can check.** A rule that names nothing your system has and that no check reads. It may still be good advice, but the agent carries it into every request and nothing can say whether an agent's work followed it.

Nothing is rewritten. Each line comes with both sentences and where each came from, for the person who owns the words, and each component's Documentation page lists the ones about it.

### Your Figma library's guideline files

A Figma library can keep guideline files beside its components: one text file per subject, such as a component, a foundation or what never to do. The engine reads them as one more source of your intent layer, beside your other pages.

- **Read through an agent.** Only Figma's own MCP server reaches these files. No Figma token, figma-cli or Figma Console MCP does. So `rms-design-system-engine --guidelines <the library's Figma link>` sets the library (`figmaGuidelines` in `ds-config.json`, `true` for the system's own file), and the agent reads the files with Figma's library guidelines tools, saves each answer as it came under `.design-system-engine-out/figma-capture/`, then runs `rms-design-system-engine --figma-guidelines <each answer>`. A terminal with no agent is told it needs one. Every run uses the files read last, kept in `figma-guidelines.snapshot.json`.
- **Each file to what it covers.** A file named for a component, by its name or its title, is that component's page, with the system's prefix left aside (Button is `acme-button`), in Vue, React, Angular and Web Components alike. One named for a foundation (colour, spacing, type) is that foundation's. Any other is guidance for the whole system. Two files for one component make one page. Each is read by the same Markdown reader as your other pages, so its sections become when to use it, when not, its rules and its Do and Don't.
- **Published is what counts.** What the library has published is what its users see, so it is the guidance agents get. When the library has changes not yet published, the files that changed, were added or were removed are named, on the run and on each page they touch.
- **Held to your other pages.** Where your repository's pages and the library's files both document a component, the first is the one agents read, and every line of it that the other contradicts is a finding: one says to use it for something the other rules out, or they give it another status. The words are measured as the rules sweep measures any two rules.

### Two questions agents ask your intent layer

Which token is for this? A token counts as answered when Figma's description, its own entry in the layer or a page that names it says what it is for. An entry that only repeats the token's name, its modes or what it points to is no answer. Is there a component the system doesn't have? The layer must say what to do when none fits, in one rule for every case, or an agent asked for a toast builds its own. Both show on the Documentation page, the second also in the audit's advice.

### Mistakes that look right

The most common mistakes are the plausible ones: a status shown by colour alone, a skeleton that does not match what loads, a submit button disabled with no reason.

- Each line under a page's **Common mistakes** is read as three parts: the wrong use, why it fails, and what to use instead.
- `llms.txt` carries the first two of each component's, whole, beside what to avoid.
- `rms-design-system-engine --mistakes` lists, for each component, the mistakes its kind is known for that its page does not say yet, and each written mistake that leaves out why it fails or what to use instead.
- Those are suggestions to write in your own pages. The engine writes none of them, and no agent reads one until your page says it.

### What a destructive action owes

How much damage an action does decides how it is built:

| Kind | What it owes |
|---|---|
| Can be undone | Runs at once and offers undo, with no confirmation in front of it |
| Can be undone for a while | The same, and says how long |
| Permanent | Asks first, with the safe option selected |

- Write each kind on any page of the intent layer, under a section titled **Destructive actions**, or in a line of its rules: "Deleting a project is permanent", "Archiving a board can be undone for 30 days".
- `llms.txt` lists each one with what it owes, so an agent builds it that way.
- The page review of your product's screens checks each button that does one of them against its kind.
- The same review checks what any reviewer would on any page: no dialog opened over another, one main action in a dialog, and a destructive main action styled as destructive.

### Purposes written into Figma

An agent that reads only the Figma file never sees your intent layer. So the engine can write what each component and token is for into its Figma description, once you say yes.

- **Only what the team approved.** Never a draft, and never a line repeated on every page.
- **Never over a designer's words.** A description Figma already has is kept. If it says something else, you see both.
- **Asked on its own.** Nothing else is written with it, and it can be taken back like any change in Figma ([Taking a change in Figma back](audit.md#taking-a-change-in-figma-back)).

### Lists your intent layer copies

A prop table copied from the code, a whole token family listed by name, or a catalog of components written out on a page is flagged, right today or not, because it goes stale and agents take it for the whole list. Each says which generated file to link to instead: the component's contract, the file its tokens come from, or the contracts. A table that says what each token is for, an order of components, or a few picked out with a rule is guidance and left alone.

### Who each section is for

A DSDS page says who each section is written for: everyone, people or agents (`for`).

- **For agents alone.** Agents get it: in the contracts, the design intent and the checks. The control center's pages leave it out, since it is written for a machine.
- **For people alone.** It shows on the control center's pages, and agents get it too. DSDS says an agent reads everything.
- **For everyone.** Both, as any page without the mark.

### Links inside your pages

A DSDS page can link to another entry inside its text: `[focus visible](dsds:shared-a11y#focus-visible)`, or `<dsds:button>`.

- **Written as words.** Agents and the control center read the link's own words, or the name of what it points at for `<dsds:…>`. Nothing reaches them as a link that leads nowhere outside the layer.
- **Checked like any other reference.** A link to an entry the layer no longer has, or to a part it no longer has (an item, a trait or one of its values), is a finding with its page and where it is: Links to nothing. A rename never leaves your guidance pointing at nothing without anyone noticing. `--check-intent` lists it, and the control center shows it on the page.

A Markdown page's own links are checked the same way:

- **A link to another page of the layer** (`./badge.md`) that no page is any more, because it was renamed, moved or deleted.
- **A link to a heading** (`./badge.md#sizes`, or `#sizes` on the same page) that the page no longer has.

- **A link to a Figma node** (`figma.com/design/<file>/…?node-id=12-34`) on any page, asked of Figma itself: one call per file, for only the nodes the pages link to, when `FIGMA_TOKEN` is set. It runs when Figma is read and when you check the layer. A node or a file Figma says is gone is a finding. A link nobody could ask about (no token, no access to the file, Figma unreachable) is no finding, and the run says how many were not followed.

A web address and a link outside the layer's folder are not judged: the layer alone cannot say they are gone.

### Where each page came from

A DSDS page can say how it was written (`metadata.origin`: by a person, with help, or generated) and who reviewed it and when (`metadata.reviewed`).

- **Agents weigh it.** A page a tool or model wrote that no person has reviewed reaches agents with a note: where Figma, the code or a page a person wrote says otherwise, follow them.
- **Your approvals are kept.** When you approve or rewrite drafts on a DSDS page (`--review-drafts`), the page says it was written with help and records your review: who (`human:<your git name>`, or `--by`) and the day. A page a tool wrote stays marked generated, reviewed. A dropped draft is no review.
- **The engine's own view says it too.** Every entry of the DSDS view under `contracts/dsds/` says the engine wrote it from Figma, the code and your pages, and a component's says which of its guidelines are your own words.

### What the guidelines are checked for

Each of these is a finding that gives the same answer every time, and is tested with a mistake planted on purpose:

- A team rule too vague for a reviewer to check, with a checkable rewrite drafted from the page.
- A name a page writes as code that no component, prop, token or file of the system has.
- A page that sets a prop to a value it does not take, or says what the code or the accessibility check contradicts.
- A page whose component changed after the page was last edited or confirmed.
- Two components whose pages say the same, so an agent cannot tell when to use which.
- Two sources of the guidelines that tell the opposite of one component, or give it another status.
- A DSDS link to a page or a part of one that was renamed or deleted.
- An example on a page that throws or draws nothing when the system's own build draws it.
- A Do example that, drawn with the real component, breaks an accessibility check: text or an icon below contrast, a control the keyboard never reaches, or text cut off.
- A link on a page to a Figma node or file that Figma says is no longer there.
- A link on a page to a page of the layer, or to a heading on one, that is no longer there.
- An example on a page that gives another system component a prop or value it does not take.
- An example, on a page or in a story or example file, that writes a colour or a size by hand where a token holds it, an inline style, a class the system does not define, or a value in brackets.
- A good example, on a page or in a story, that uses words or marks the content guidance rules out.
- A code sample, on a page or in a story, that does what a rule on any page of the guidelines forbids.
- Two lines of the guidelines that give different limits for the same thing.
- A list of props, components or tokens copied into the layer that will go out of date.
- Copy that uses a word the content guidance says to avoid.
- Copy with a mark the content guidance rules out: an exclamation mark, an emoji, an ampersand, or a full stop at the end of a button.
- A button whose label does not start with a verb where the guidance asks for one.
- An error message that blames the person where the guidance rules it out.
- Copy in title case where the guidance asks for sentence case, or the other way round.
- A destructive action built against its kind: no confirmation when permanent, or no undo when undoable.
- A component with no page in the intent layer.
- A component page that does not say what the component is for.
- A component page that shows no example of it in use.
- A prop that no code comment and no page line describes.
- A list or object prop whose items no comment describes.
- A field the product gives a prop that no comment lists.
- A prop with several values where nothing says which one to choose.
- A component page that never says what the keyboard does in it.
- A component that holds content where nothing says what it does when it does not fit.
- A component with two actions where nothing says what it shows with one only.
- An event nothing says when it is sent or what it carries.
- A named slot nothing says what goes in.
- Two components with names alike whose pages say nothing that tells them apart.
- Two rules of the same authority that say opposite things about the same component.
- One rule written twice in different words in two places.
- A rule that names nothing the system has and that no check can read.
- A common mistake written without why it fails or what to use instead.
- A date the code writes in an order or padding the writing rules do not give.
- A month the code writes with a capital where the writing rules write it in lowercase, or the other way.
- Two helpers of the code that write the month two ways, one with a capital and one without.

<a id="record-design-decisions"></a><a id="follow-every-change-in-activity"></a>

## Follow your team's activity

Activity is the control center's page for everything that changed or was decided, under Governance (its address is `#history`). Each component's Activity area lists the changes to that component, with the same two views and filters.

Every choice, exception and ruled-out option is kept in your own docs as a decision record, and shown where people and agents look: the control center, the components it affects, and what agents read before they build.

### Where each change comes from

| Source | What it lists |
|---|---|
| Code | Each commit, with its release and the value before and after of every token it moved. A release is said on its own day. |
| Figma | The day each component was created, what each read of Figma changed in a component or a token, comments left in the file, and changes made as asked. |
| Documentation | Each change to your intent layer, to the Markdown pages kept with the code and to the [contracts](#contract-changes-in-activity). |
| Decisions | What your team decided, and the rules it answered. |
| Requests | A request made of the system, and the day it was built. |
| Products | The versions each product took, a row a day (Adopted the first time, Updated after it), and the first time it used a component. |
| Themes | A brand or a theme made, renamed, taken out or moved to another brand, and each token whose value changed in one: which theme, which brand, which mode, and the value before and after. |

- **A commit that wrote pages and code is two rows,** one under Code and one under Documentation. One that only wrote pages is a single row.
- **Documentation says which part changed.** Each row reads "Page updated", "Intent layer updated" or "Contract updated". A description edited in Figma stays under Figma, and a comment in the code under Code.
- **Each source has a colour.** Figma is purple, Code green, Documentation orange, Requests yellow, Decisions blue, Products pink and Themes grey. The stronger tint is for what was created or released.
- **What an audit finds is not listed.** It is no change anyone made: the checks and the open tasks are on the Status and Rules pages.
- **A source with nothing recorded has no filter.** It shows once there is something to list.

### How far back it goes

Most of it is read from records that were already there, so the first build shows the past too:

- **From git:** up to 2,000 commits of the system, the last 100 reads of Figma saved in the repository, and the commits of each product kept beside the system on the same computer.
- **From Figma's version history:** with `FIGMA_TOKEN`, the day each component was created and who saved that version. It is the first version that holds the component as it is now, so one drawn again from nothing has the later day. One older than the versions Figma keeps says before which day. Each is looked up once and kept in `figma-created.snapshot.json`, beside your other snapshots. Figma takes only a few of these requests a minute, so a file with many versions adds a minute or so to its first audits, and each one finds some more.
- **Only from the first build on:** a change to a contract, a theme, a request, or a token in code that no commit holds. That build records what it read, and the next one can say what moved.
- **From a GitLab store:** the last 10 releases, since each one is asked for over the network.

### Brands and themes

- **A theme kept as a stylesheet** is read from that file's commits: the day it was made, renamed, changed or taken out, and who did it.
- **A theme made or changed on the Themes page** is listed as soon as it is saved, renamed or deleted, and so is one token edited alone. What happened to it is kept with the theme, in its theme file. Undo takes the deletion back out.
- **A theme of the system changed in place** is listed under that theme, and so is discarding those changes. They stay in the browser they were made in until the code has them.
- **Who did it** is the Git user of the computer the page was built and opened on. On a published page nobody can be told, so nobody is named.
- **The Brand filter** works in the table and in the timeline. A theme taken out is still found under the brand it had.

### When a change does not show

- **It is not committed or read yet.** Code shows once it is committed, and Figma once it is read again.
- **It is older than the limits above,** or its history was cut short. A shallow clone, as many pipelines make, holds only the last commits.
- **Nothing moved.** A line of CSS that only changed place, or a read that found the same values, is no change.
- **The product is somewhere else.** Its versions are read from its own git folder on this computer.

### Values before and after

- **A token in Figma,** under Figma, dated by the read that brought it in: `text/default/color` in Dark `#e7edf3` → `#fafafa`, one added, one removed. A component's own variables are on that component's rows, where your project keeps its Figma reads in git or in a store.
- **A token in the code,** under Code, on the commit that moved it. One no commit explains is said by the build that found it, followed to the value it comes to in each mode.
- **A token in a theme,** under Themes, one line a mode: `--button-background` in Light `#c2410c` → `#d9480f`, in the *Harbor · Summer* theme. A token a theme starts to set shows the value the theme drew it with before. The system's own tokens say the base theme's name when the system has other themes.

A change a read of Figma brought in names its author when one person alone saved the file between that read and the one before. When several did, it says how many and names nobody.

A build finds some changes and does not make them, so their Author is empty, and the commit beside them says who did. What builds found is kept in `values-history.json`, in the engine's output.

### The table and the timeline

- **The table** has a row per change, newest first. Its columns are Date (the release under it), Source, Action (what was done: Updated, Released, Decided), Affects and Author. A row opens its change in a side panel, which says exactly what changed.
- **Affects** names the components and the tokens a change touched, the first five of each, with the rest behind "N more". A component links to its page and a token to its own panel. A token the system no longer has is named with no link.
- **Filters:** Source shows one source, Affects shows the changes to one component or one token, and Author shows one person's. Affects lists both at first, or only Components or only Tokens, and its search finds a token by its name in the code or in Figma.
- **An issue with several commits** says how many in the change's panel, and a click shows them alone.
- **A change that moved tokens and a component** is found under both.
- **A commit no release held yet** is asked about again once a day, so a release tagged later shows.
- **The timeline** puts the same changes on their dates, a row for each component, one for the tokens and one for the system as a whole. Each tag says its source, then what was done (Figma · Updated, Code · Released v2.5.0), in the colour and with the mark the table uses. Drag it, scroll it sideways or click a date to move in time. Its bar shows more or less time, from days to months, and Today brings it back. By keyboard, the arrow keys move between changes, + and - change the scale and T goes to today.
- **What led to what** is drawn as an arrow from one change to the next, where the engine knows it: a replaced decision to the one after it, a change to the release it shipped in.
- **A tag opens its change,** in a side panel: what, why (when it is kept), author and date, then what it came from, what it led to, what it affects and where it is. A row opens everything that ever happened to that component.

### What a row says, and who did it

- **An intent layer change** is a row of its own: what it added apart from what it changed, each on one line, the commit that made it, and the components those pages document. Pages are counted by kind (component pages, other pages named while they are few, token pages), every name a click away (Show all). The engine keeps the last 50 changes it read, in the layer's snapshot.
- **What kind of row it is** (a Decision, a Lesson, a Comment) is said by its Source and its Action.
- **Every row names who did it.** A decision already says who answered it. A row that is work instead (a commit to the code, a read of Figma, a change to the intent layer) says who did it, in the same place:
  - **One person:** the commit's author.
  - **Somebody else brought it in:** the author, *pushed by* the committer, when the commit's committer is not its author, as when a maintainer merges, rebases or cherry-picks someone else's work. A commit pushed exactly as it was written keeps its author as its committer, so it shows one name: git does not keep who pushed.
  - **A pipeline:** a run started by a push, by hand or by a merge request names the person who started it. A scheduled run has nobody behind it, and GitLab names whoever owns the schedule, so the engine never takes that name: its commit says `Run-by: schedule`, and its row says *Scheduled automation*.
  - **An account:** a host's merge button, an app or an access token's bot is said as *Automation*, never as if it were a person, and the row's side panel says that an automatic job made the change.
  - **A read of Figma:** each component's row names the designers who changed that component in Figma, never whoever ran the read or rebuilt the control center. A read only brings the change in.
    - Figma keeps a version at every save, each with its author, but never says which component a save changed. The engine compares the component across the versions saved since the read before and credits the people whose versions changed it.
    - When one person saved every version, they are named without any extra read.
    - When the versions cannot be told apart (only the component's variables changed, or the read ran out of calls), nobody is named: the row says who changed it is not known, and how many people saved the file in that window. Saves Figma makes itself are never counted as a person.
    - This needs `FIGMA_TOKEN`. A read through the session's Figma tool names nobody rather than guessing.
    - When a read brings in changes by different people, each component's row shows its own people.
  - **A name only**, never an address: the guide is shared with the whole team.
- **One person is listed once,** however many names their computers and hosts sign with:
  - Names that share an email in git are one person, shown by the name they sign with most.
  - Names that only look alike are never joined: two people can share a name.
  - Somebody with several emails is joined only when your repository says so, in git's own `.mailmap` file.
  - An address many people share (a host's or a machine's no-reply) joins nobody. Emails are compared while the page is built and never written to it.

### Ask about it

Ask counts the same sources. Asked what changed last, on a component or in the whole system, it gives the newest change and says where it was made. What a product took changes nothing in the system, so Ask tells it when you ask for it: "which products updated last?".

### What it checks

Each of these is a finding with the decision it is about, gives the same answer every time, and is tested with a mistake planted on purpose:

- **A ruled-out option that is back.** An option, prop, component or token a standing decision ruled out that is back in Figma or the code.
- **A ruled-out option written back in an edit.** An edit that writes a value or token back that a standing decision ruled out.
- **A decision about something gone.** A standing decision about a component the system no longer has.
- **A choice nobody follows.** A choice a standing decision made that Figma, the code or a product does not follow.
- **Another token than the one chosen.** An edit that gives a component a token other than the one a standing decision chose for it.
- **A reason that stopped being true.** A decision whose reason states a contrast, a size or a count of uses that is no longer true.
- **Two decisions that contradict.** Two standing decisions about the same thing that contradict each other.
- **A correction against another.** A correction about to be kept that asks the opposite of one already kept for the same place.
- **A decision to look at again.** An answered proposal whose component changed since it was decided, marked to look at again.
- **An option already ruled out, asked for.** A component asked about whose option a decision ruled out, shown that decision.
- **A record edited in place.** An accepted decision record whose decision was edited in place after the first release.
- **A record that is not there.** A decision record that says it supersedes, or is superseded by, a record not in the folder.
- **Records that overrule each other in a loop.** Decision records that supersede each other round in a loop, so none of them is in force.
- **Two decisions in force.** A decision record another one supersedes that still says Accepted, so two decisions are in force.
- **Superseded by nothing.** A decision record that says Superseded with no record that supersedes it.
- **A status nobody can read.** A decision record whose status is none of the lifecycle's.
- **A replacement that does not exist.** A component superseded by a name that is not a component of the system.
- **A component replaced by itself.** A component marked as superseded by itself.
- **A replacement that is retired too.** A component superseded by a replacement that is itself deprecated.
- **A retirement with no why.** A deprecated component with neither a replacement nor a reason.
- **Guidance that sends people to a retired component.** A live component whose guidance says to use a deprecated one instead.
- **A component built on a retired one.** A live component that still composes a deprecated one.

### When a component is being retired

A component's stage is read once, the same way everywhere: its page in the control center, the text published beside it, Ask, the contracts, `llms.txt`, `--query` and the MCP server never tell two stories.

- **Where it is read, first to last.** `status` and `supersededBy` in `contract.authored.json`, then Figma's description and annotations (a tag such as `@deprecated` and `@use-instead`, or a line such as `Status: deprecated`), then the comment on the component itself in its code, then its Storybook tags. Each piece comes from the first place that says it.
- **Only the component itself.** A `@deprecated` on one of its props, a method or another export of its file is about that alone, never the component. It is kept as [a retired prop or value](#when-a-prop-or-a-value-is-being-retired).
- **What replaces it.** Named by `supersededBy` or `@use-instead`, or by a line that names one of your components: "use chip instead", "replaced by chip", "in favour of chip", "migrate to chip", a linked `{@link Chip}` or a tag `<Chip />`. A name your system does not have is never guessed, and none is said only when none is written.

### When a prop or a value is being retired

A prop, or one value of it, marked `@deprecated` in the code is a fact of its own in the contract, in Vue, React, Angular and Web Components alike.

- **What is kept.** On the prop, `retired` says since when, what to use instead and why, each only when the comment says it. A value goes under `retiredValues`, by its name.
- **Never offered.** An agent does not see it among the props and values to choose from, in the catalog or in a suggestion. `llms.txt` lists it apart, as never to be written.
- **Still known.** A use of it is answered with what replaces it, while an agent writes, in a plan, in a page check and in `--query`. It is never called a prop that does not exist.

### What the replacement cannot do yet

A team retires a component and names its replacement, then finds out product by product that the new one cannot do something the old one did. `rms-design-system-engine --replacement-gaps` says it before anyone moves. Add a component's name to ask about that one alone, and `--json` for a script to read. No AI model is asked, and the same code gives the same answer.

**The two contracts, side by side.** Each option, value, state, slot and event of the old one is one of these in the new one:

- **The same.** The same name, taking the same values.
- **Renamed.** Another name or value, where your team said so.
- **No equivalent.** Nothing in the new one does it.
- **A question.** Something in the new one may do it, and nobody has said so. Two names that sound alike are never paired by themselves.

**Your team answers once**, in `contract.authored.json`. The engine writes the questions out ready to fill in, each with a `"?"`:

```json
{
  "components": {
    "OldCard": {
      "status": "deprecated",
      "supersededBy": "Card",
      "equivalents": {
        "options": {
          "kind": { "to": "tone", "values": { "ghost": "quiet" } },
          "dense": null,
          "legacy": { "drop": true }
        },
        "slots": { "header": "top" },
        "events": { "close": "dismiss" },
        "needs": { "label": "Details" }
      }
    }
  }
}
```

- **A name** is what does it in the new one, and `values` pairs the values that changed.
- **`null`** means nothing does it. Add `instead` to an answer to say how to do without.
- **`drop`** means it goes, and nothing is lost.
- **`needs`** is what to write for an option the new one cannot be used without.

**Every use in your products** is read against that list, in Vue, React, Angular and Web Components alike:

- **It can move.** Everything it uses has an equivalent, so the engine writes a patch: the tag, its options, its slots, its events and its import. A default that differs is written out, so the use stays as it was.
- **It is held back.** Something it uses has no equivalent or is still a question. These are listed under what holds them, the most used first, so your team can add it, retire it or say how to do without.
- **It needs a person.** Its options come from an object, a value or a name is worked out as the page runs, or a reference holds on to it. It is never patched by a guess.

**What it writes**, in `.design-system-engine-out/handback/`: `replacements.md` with the lists and the questions, `replacements.diff` for the system's own repository and `replacements-<product>.diff` for a product in another one. The patches are never applied for you. Uses in Markdown and MDX pages are not read.

### What the team already decided

Every decision somebody makes is recorded where it is made: a difference kept on purpose with its reason, a proposal answered yes or no, a difference accepted for now, a component checked by hand, a need nothing in the system fitted with what was looked at and why. Nothing gathered them, so a decision was only ever seen by whoever ran the command that made it.

Now they come together in one log, written to `DECISIONS.md` in the output folder. A `DECISIONS.md` your team wrote by hand is read as one more source and never rewritten.

**Your decision records** are read too, one file each in `docs/decisions`, `docs/adr` or `adr` (or the folder set in
`ds-config.json` → `decisionRecords.dir`), each with its status, context, decision and consequences. Both common
shapes are read: those four headings, or MADR's (Context and Problem Statement, Decision Outcome, its status in the
file's front matter).

```bash
rms-design-system-engine --decision-records
```

- **Kept as a chain.** A record that says "Superseded by" a later one, or a record that "Supersedes" an earlier one,
  links the two. The old one is kept, said as overruled by the new one, and an agent is told it no longer holds.
- **Superseded, never edited.** Once the system has a first release (its oldest git tag), an accepted record whose
  decision was rewritten in place is a finding, with each commit that did it. Moving its status on, or adding the
  link to the record that replaced it, is the lifecycle working and is not a finding. A record written after the
  release is a new decision, not an edit.
- **The chain holds.** A link to a record that is not in the folder, records that supersede each other in a loop, a
  record superseded that still says Accepted, one that says Superseded and nothing supersedes, and a status outside the
  lifecycle are each a finding. A link to a page elsewhere (an address) is not read as a record.
- **A record links its contracts, never holds them.** The contracts can change while the decision holds still.

**Ruled out before, shown before anyone asks again.** When a prototype lacks something, or a request asks for it, and a
decision already ruled it out, its side panel on the Prototypes or Requests page shows that decision first, right after
What to do: the decision, why, and who decided it and when. The decision opens its card. Agents
were already told it before they build, and now people see it too. A decision counts when it shares two words with the
need (or every word of a shorter one), on the same component when both name one.

**Every decision made through the engine is saved as a record too.** A difference kept on purpose, a proposal answered,
a request decided, a change signed off and a criterion checked by hand each get a record of their own, so your team
keeps its decisions with its docs and can move them with them.

- **Where.** The folder your team keeps its records in, else a `decisions` folder in an intent layer kept in this
  project, else `docs/decisions`. Each file is numbered after the last one there, yours included.
- **What it says.** A title, its status, the day, who decided, its outcome (We do this, We don't do this, Exception or Confirmed),
  what it is about, the decision, what was ruled out and why, and a last line saying the engine saved it and from what.
- **Changed, never edited.** When the same decision changes (a difference kept for another reason, a request decided
  again), a new record supersedes the last one. One taken back (a kept difference dropped, a check removed) is a record
  that says "Taken back", with the status deprecated.
- **Read once.** The engine's own entry keeps a pointer to its record, and the log reads each decision from the entry
  while that file is there, saying where it is saved. If that file is gone, the records are the decisions.
- **Yours to commit.** Nothing is committed for you: the records are part of your docs, as every page of your intent
  layer is.

A decision a person makes on purpose lives in your intent layer, on the page it is about: a component's, a pattern's, a template's, a flow's, a foundation's or the system's own. It sits under a Decisions heading, one line each: what was decided, what was ruled out, why, who and when. [Tell Claude](features.md#maintain-usage-guidelines) and it writes the line for you to read first, and sends it to the layer only when you ask.

The control center shows them in **Activity**, under Governance, with everything else that happened to the system. Choose Decisions in its Source filter to see only them (the old `#decisions` address opens it that way), and each component's Activity shows the ones about it:

- **Four outcomes a person reads, as its action.** We do this (a choice), We don't do this (ruled out), an Exception (it differs on purpose, or for now) and Confirmed (checked, and it still holds). A rule or a proposal found from repeated findings is a suggestion until someone says yes, so its row says so. So does an answer about the documentation itself (whether a component gets a page of its own, or is documented in another's): it is the Documentation page's.
- **One plain title each**, in the same shape whatever file it came from: "Don't add a Large size", "Keeps the code's corner radius", "Rating stars stays out of the system". The component is never repeated in it: the Affects column names it. An answer about a page of your intent layer (a rule on it, a name kept on it, the page checked again) affects the component that page documents, else what the page is (a pattern, a template, a foundation), and never the system as a whole. A page's name that says its last word twice, as a layer that names each page by its folder and its file does ("Select Plain Plain"), is said once.
- **Whether it still holds** is said beside it: In force, Look at it again, or No longer in force. A Status filter shows once Source says Decisions.
- **Only what the title does not say, under it:** what was ruled out, the day an exception is looked at again, or that its component changed since it was decided.
- **A replaced decision stays,** on its own date, saying it is no longer in force, so nobody brings it back. Its card opens the one that replaced it, and that one's card opens it.
- **A row opens one card:** what was decided, why, its author and its date first, then whether it still holds, what was ruled out, what it affects and where it is saved. A component's name opens its page.
- **Filter by who decided.** An Author filter beside Source and Affects, once more than one person made a change.
- **Find a name in the Affects list.** The Affects filter's list has a search of its own: type a few letters and only the components, pages and patterns that hold them stay. All is no result of a search, so it is back once the search is cleared with its X. The arrow keys move through what is left and Enter picks.
- **Only what a person comes for.** The decisions listed answer why things are the way they are: the team's own decisions (what it chose, ruled out, kept on purpose or confirmed) and each rule now checked on every change, newest first. A rule the team chose not to check changes nothing a person works with, so its answer is not listed there: it is said under the rule on its Documentation page, with who decided and when, and agents still read it. An answer on a rule check is the team's decision too, given by answering the engine's question.
- **A check the engine is sure of is on by itself.** When a page marks a rule *must*, the rule itself says "do not wrap, put or use …", and that same clause names everything the check holds, every control center build turns that check on, with no one asked. The edit check holds it from then on. The rule's page shows it under *Done by itself*, with **Turn off**, which answers no, takes the check back out and never turns it on again. Rules marked *should*, or read only by the engine, are still asked. A project whose `ds-config.json` sets `writes.engine` to no gets nothing turned on.
- **An answer on a rule reads as what was decided.** A rule the engine offered to hold as a check, or to rewrite, and the team answered, is titled by what holds, its subject first, by the names the system gives its components: "tile always has its label set", "toolbar is never put inside panel", "field never sets its gap token by hand", "At most one tile on one screen". A check the engine cannot say that way keeps the rule's first words, eight at most. Its outcome is said in plain words on its card, never in the title: Checked on every change, Not checked automatically, Rewritten or Not rewritten. The page's data carries it beside the title, so anything that reads the decisions says the yes or no too. Its card says, in this order: What was decided, what it does in practice ("any code or prototype that puts toolbar inside panel is flagged", or that nobody checks it and it is left to the people and agents who follow it); Affects, the exact part the check names (a prop, a token, or one component inside another); then the rule whole as the team wrote it, with the page it is written on when that is not the component's own. The Affects column names the same components, so filtering by one finds every check that uses it.
- **Each decision says its area.** On its card: where its question came from, Rules (a rule's check or rewording), Documentation (a page to write, fix or recheck), Accessibility (a WCAG criterion checked by hand), Components, Prototypes, Requests, or Team records for what the team wrote down itself. It comes from where the decision was made, never from its words.
- **One check is one decision.** The same check answered the same way on more than one page (two rules that both keep a toolbar out of a panel) is listed once, by its first answer. Its card lists every rule it came from, each with its page and who answered it, and agents are told every rule too. Answered differently, the answers stay apart.
- **The words kept with an answer never say the other answer.** Words that are only a yes kept with a no ("Yes, as proposed"), or the reverse, are never shown, and the answer command refuses them. Words that say more are the person's own and are kept.
- **Every name a check uses is found where the system has it, never guessed.** A component of the system opens its page. A name the component list leaves out opens the page the documentation has for it: by its name ("Drawer Template" for Drawer), or by the code file ds-config.json → componentFiles gives it. A part (toolbar/Search) opens its component. A name the system has only in Figma, or only as tokens, is plain text, saying so when pointed at. Each link is a pill, in the table and on the card alike. A check naming something the system has nowhere can never flag anything, and its card says so.
- **Shown where it applies, too.** A decision that names one of a component's props or options gets a mark beside it in the Playground, asking in the decision's own words ("Why no Large size?"). One that repeats a rule's words gets "Why this rule?" on its row of the Rules page. One that names a token is said in that token's details panel, under Decisions, in plain words with why and who decided it and an Open decision button, and never on its row of the Tokens list, and only when the decision is about the token itself: an answer on a rule of the intent layer (held as a check, or rewritten) only quotes what the rule names, and a name inside quoted words does not count. Each mark, and that button, opens the decision's card. A replaced decision marks nothing.

The part that pays is what agents get. A card now carries what was already ruled out and why, and `llms.txt` lists it under Decided against: an agent that does not know a thing was considered and rejected will propose it again, confidently, every time it is asked.

### Ruled out, and back again

A decision only shown on a page is overruled by the next edit that never opened the page. So every decision that rules an option out, and still holds, is read against the system as it is now:

- **Back in the system.** An option of its component (a Large size), a prop of it named alone (a badge prop), another component named alone, or a token named with a separator, there again in Figma or the code. Each is a finding that quotes the decision, when and who, and asks for a new decision that replaces it, or for the option to go back out.
- **Back in an edit.** The [edit check](setup.md#every-ui-edit-is-checked-as-it-is-made) says it as it is made: a ruled-out value written into its component's own file, or a ruled-out token declared again. The AI asks you before writing it.
- **About something gone.** A decision that still stands for a component the system no longer has is said too, so it is retired or moved on to what replaced it.
- **Precise before complete.** A name counts only as whole words of what was ruled out, and a word as common as `on` or `none` never on its own. A replaced decision rules nothing out.

The audit says them under the log of decisions, and `rms-design-system-engine --decisions` after the list. Nothing is taken out or retired for you.

### Still true, followed and without contradiction

A decision can fail in other ways than an option coming back. Every run also asks three things of each decision in force, with no model:

- **Is it followed?** A choice that names something the system has is held against Figma, the code and the products that use the system. The token chosen for a part, a default, a size, an option, or a component kept out of another: where one side does something else, the line says the decision, who made it, and what each side does now.
- **Is its reason still true?** A reason often states a fact: "only 3.2:1", "its height is 24px", "no product uses it". Contrast, sizes and counts of uses are measured again, and one that stopped being true is said with the number then and the number now. The decision still stands until somebody decides again, and agents are told both.
- **Does another decision say the opposite?** Two decisions in force on the same thing, one choosing what the other rules out or each choosing a different value, are shown side by side with who and when. An exception that says where it holds never contradicts the rule it leaves.

How they read:

- **Precise before complete.** Only what a component draws at rest is compared, never a state or an option of it. Each side is judged only where it can be read. Uses are counted in your products, never in a prototype.
- **Never guessed.** A decision that names nothing the engine can check is counted as that, and its card says a person has to say whether it is followed.
- **While an edit is made.** The [edit check](setup.md#every-ui-edit-is-checked-as-it-is-made) says it when an edit gives a component a token other than the one chosen for it.
- **In Activity.** A quiet line under the decision says what was found. Its card opens on what to do, with buttons to fix it, decide again or keep it as it is.
- **Kept as it is, on purpose.** `--keep --match <its id> --reason "<why>"` records that somebody looked and decided to leave it, with who and when. It is open again when what was measured changes.

### Who decided

Each decision says who made it, and that is the person who decided, not only whoever ran the command:

- **Named with `--by`.** Every decision command takes `--by "<name>"` (or `"<name> and <name>"`), for a decision agreed in a meeting and recorded by someone else.
- **Asked when it is somebody else.** When your message to Claude Code says somebody else decided (the team agreed in the review, a person named, "decided by"), the command waits until Claude asks you who and names them.
- **Said when nobody is named.** A decision recorded with no `--by` takes the name your git uses, and the command says so, with how to name who decided instead.
- **Read from a record's history.** A decision record that does not say who decided is the decision of whoever wrote it: the author of the commit that first added it, never whoever edited it since.

### The reason, before the value moves

A token's value outlives every migration; its reason does not. Somebody darkens a border to clear 4.5:1, writes why in the commit, and a year later an agent tidying the palette moves it back to the step it looks like it belongs to. Nothing was hidden — and none of it was anywhere the agent looked at the moment it typed the value.

So the hook that runs before an edit reads the system's own theme file, and when an edit moves a value it already holds, it puts in front of the agent everything that is known about why:

- **The decisions that name it**, from the decisions log, strongest first.
- **Its description in Figma**, as the variable's own words.
- **The last change to it**, from the commit behind that line: what the person said and who they were.

A value with any of those is not an agent's to change alone. The edit waits for your yes, and the agent says what it is bending if it goes ahead.

It speaks where nothing else already held the edit. A value on a token the system shares is held first, and harder: it waits for a named person to sign it off, whatever anyone once wrote about it. What the reason catches is the case that rule deliberately lets through — a token one component is drawn with, which is that component's to change, and where the only thing that should stop an agent is the reason somebody left.

Three things keep this quiet enough to live with:

- **Only a value that moves counts.** A token renamed, reordered or merely mentioned is not a value change, and a token this edit introduces has no value to move away from.
- **A token nobody explained says nothing at all.** Silence is the common case, and it costs nothing.
- **A commit message of filler is not a reason.** "update tokens", "fix styles", "wip" say what changed and never why, and are judged on the whole line, not the first word.

Nothing is read over the network here, and a reader that is not there is one source fewer rather than a failure: the hook must never be the thing that stops an edit by breaking.

### The reasons left in the history

The other way round. A team writes down why in the places agents never read: a commit message, a merged pull request, a comment on the Figma file, a named version of it. Ask for them:

```
rms-design-system-engine --reasons-in-history
```

It reads all four, keeps only the messages that give a cause rather than describe the change, and names what each one is about from the system's own tokens and components, whole, so `discard` is never the `Card`. Each is printed for a person to read.

Nothing is recorded on the engine's own say. A message is evidence that somebody once had a reason, not evidence that the team still stands behind it, so each one waits for you:

```
rms-design-system-engine --accept-reason "--border-strong" --by "<who>"
```

That writes a decision record in your own decisions folder, in the words you were shown and never retyped, with where it was found, who wrote it and who accepted it. From there it is a decision like any other: agents read it before they change the value, and it shows on the Decisions page and on the component's own.

`gh` and a Figma token are optional, as everywhere else. Without them it reads the git log alone.
