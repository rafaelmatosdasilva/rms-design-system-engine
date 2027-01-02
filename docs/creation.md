# Creation

How the engine makes new themes of your system, and builds prototypes with your real components. What each part promises, and what to ask for it, is on the [features page](features.md). All pages: [technical documentation](README.md).

**On this page**

- [Design themes over your system](#design-themes-over-your-system)
- [Prototype with your real components](#prototype-with-your-real-components)
- [Turn Figma into code](#turn-figma-into-code)
- [Turn code into Figma](#turn-code-into-figma)
- [Build from your documentation](#build-from-your-documentation)
- [Generate in Figma from a prompt](#generate-in-figma-from-a-prompt)
- [Generate in code from a prompt](#generate-in-code-from-a-prompt)

## Design themes over your system

The theme editor is on in every control center the engine builds, and needs no extra install.

### Where it opens

- From the **+** on the Themes page, in every system. It has four starts: from another theme, with your themes listed, from a Figma file, from a tokens file, or from scratch.
- The theme menu at the top of the page only lists what you can view, the themes you made among them. **Manage themes**, at its foot, opens the Themes page, where you make, edit and delete them.

### The Themes page

**Brand › Themes** lists every theme of the system, as a grid or a table. A system with one theme shows that one, to start others from, and a system with no tokens yet says so. Where some themes are dark and others light, each one's picture stands on its own background.

- **A picture of each.** Drawn from the theme's own tokens: its main colour, secondary and neutrals, letters, corners, shadow, selected state, and the colours for yes and no. It turns with the page's light and dark. A line, a shadow or a corner shows only where your system has a token for it.
- **What it changes.** The number of tokens that differ from the system's own. Click it for the list, each value before and after.
- **Its products.** The products that use it, when they say their theme.
- **Its tokens as files.** Any theme's, without choosing it first, in the formats the Tokens page gives. The first is [your own file](documentation.md#a-theme-in-your-own-token-files), with what you changed in it, ready to take the old one's place.

The page also makes and keeps themes:

- The table shows each theme under the one it extends, at any depth. The arrow before a name folds what is under it, as in the theme menu, and sorting keeps each theme in its place. Where your system's themes are its color modes, none extends another, so they stand side by side, and only a theme made from one is under it.
- **New theme** (the **+** button) starts from a theme you have, a Figma file, a tokens file, or from scratch.
- **Rename** and **Delete** are for the themes made here, never for the ones your system's code gives. **Undo** brings back a theme you deleted.
- **Edit** opens any theme. One your system already has keeps its name and its place, with the number of changes beside it.
- **See changes**, on a theme your system has, lists each token you changed, with what the system says and what you want.
  - **Download patch** gives you those changes as a patch of that theme's own stylesheet, for a developer to apply. The engine never changes that file itself.
  - Where the theme's stylesheet cannot be patched (a theme read from Figma alone, or a stylesheet at an address), you get the values as CSS.
  - The changes stay in this browser. Each clears by itself once the code says the same and the control center is built again.
  - **Discard changes** puts the theme back to what the system says, with an **Undo**.
- **New theme from this** opens the form with what that theme sets. The new one remembers which theme it came from, and follows nothing of it afterwards.

<a id="the-four-starts"></a>

### The four starts

| Start | What it opens |
|---|---|
| From another theme | The form below, with what that theme sets |
| From a Figma file | The form below, filled in from the variables of the file you paste the link of |
| From a tokens file | The form below, filled in from the file |
| From scratch | The form below, with your system's own values |

**From a tokens file.** Choose one file, several, or a `.zip` of them: DTCG or Tokens Studio JSON, CSS or SCSS variables, or your system's own token files. The page reads them itself, so they stay on your computer.

**From a Figma file.** Paste the file's link and press **Read from Figma**. Your agent opens with the request written in: press Enter there, and the editor opens filled in, in a new tab. Until then, a note stands where the preview will be, as it does before a tokens file is read.

- **Its variables only.** Colours, sizes and their modes. Its components and screens are not read.
- **No agent needed to read it.** The agent only starts one command, and the engine does the reading, the same way every time. As with every request, you choose where it goes: Claude Code, a terminal, or only a copy of it.
- **Any way you read Figma.** The Figma MCP server, Figma Console MCP or figma-cli, whichever you have. The Figma MCP server needs your agent. When figma-cli has another file open, the next one reads yours.
- **Several themes in one file.** When the file extends its collections, you are asked which theme to open. A theme your system already has under it is the one it starts from. One your system does not have gives its values too.

Either way:

- **The same name first.** Each token is matched to your system's own by its name. A reference to one of your tokens stays a reference.
- **Then a similar one.** What is left is matched by what its name says: the component, whether it is the primary one, its part, its state and what it tells. So a file of another system still fills yours in: its `Dialog / Stroke` is your `modal/border`, and the colour it calls primary is your main button's. All of these must agree, so a hover never stands for a rest state. Two that fit as well and differ are both left out.
- **Scales that count the other way.** When 100 is the darkest step in your system and the lightest in the file, the steps are matched by how light they are.
- **Text stays readable.** Where a similar name would leave text or an icon too close to the colour behind it, that component keeps your system's colours.
- **What the file does not say.** A note at the top of the editor says how many tokens come from the file, how many of them by a similar name, and how many use your system's own theme. A theme your system already has by that name gives them instead.
- **What is left out.** The same note counts the tokens of the file your system has none like, and the values that could not be read. No token is added to your system, and no value is guessed.

### What the form sets

The editor takes the whole screen: the preview at the left and the fields in a column at the right, which you can widen from its edge. Only the preview takes the theme while you work, so the rest of the guide stays as your system draws it. On a tablet or a phone the preview stands above the fields.

The top says where the theme comes from and its name, as you type it. From scratch starts with your system's own values, whichever theme the page is in. The fields are in three tabs:

- **Basics:** the name (the only thing asked for), the font and the settings that move many tokens at once, listed below.
- **Tokens:** every token the system shares, by group. A group opens as a level of its own.
- **Components:** each component with tokens of its own, in every state it has. The one you open is shown alone in the preview.

Inside a component or a group, **Undo changes** and **Done** are about that one alone. **Reset**, **Cancel** and **Create theme** (or **Save changes**) are about the theme.

- **Name** and **font family**: the families your system uses, common web fonts, or any other by name. A font your computer lacks is loaded from Google Fonts, so what you pick is what you see. Point at a font or a colour to try it in the preview, and click to choose it. When each text style has a family of its own, the setting is your body text's, and every style that follows it changes too.
- **Primary and secondary colours**, the **app background**, the **header background** (every header's own background token, one setting for them all), and each **gradient** your system gives in stops (a part's `background/start` and `background/end` tokens).
- **Button and card roundness** (the card's also reaches the other surfaces with corners of their own: a bar, a panel, a sheet, a modal), **spacing** (every gap, padding and margin, scaled together), **border thickness**, **shadows** on or off and their **blur**.
- **Text size** and **density**, for a system whose CSS reads tokens its list does not hold (see below). Text size runs from 85% to 115%. Density runs from 85% to 100%, so components only get tighter.

With no token called primary or app background, they are your brand or accent background and your default one. Each setting reaches the tokens named for it and every token that follows them, so the whole chain changes and nothing else does.

- **Only what the screens use.** A setting is listed only when the screens on show draw with its token, so every setting changes something you see. When the font, the roundness, the spacing or the shadows are left out, a line under the settings says they are fixed in the system's CSS and are changed in its code. Where the font family comes from a Sass setting the engine can tell for certain, that line names it.
- **Tokens the CSS reads.** Published CSS often reads a token with a value to fall back on, such as `font-size: var(--acme-body-size, 14px)`, that Figma and the token list do not have. The engine finds these for text sizes, weights, line heights, letter spacing, corners, heights and inner padding (`lib/read-tokens.mjs`).
  - They are ordinary settings: **Text size**, **Density** and **Button roundness** in Basics, and each one on its own in the Tokens tab.
  - Under Text size and Density, a list names every token they move, its value now and its new one.
  - A theme sets them under the name the CSS already has, inside components' shadow roots too. They go in the theme's files with its other tokens. The system's own files stay as they were.
  - One is offered only when giving it a value changes something in the preview. A value a component sets on itself is left out, as no theme reaches it. So is one that a web component on the screens gives itself again, or some parts would change and others not.
  - The two percentages stop where components still hold: past them, text ran over what was under it and buttons lost their edges.
- **Spacing says what it changes.** Under its percentage, a list of each spacing token the screens use, its size now and at the percentage chosen (`spacing/gap/l 16px → 20px`), in whole pixels. Hovering one outlines what draws with it.
- **A shadow colour** for every shadow at once (the system gives each component its own), and the shadow settings locked while shadows are off.
- **Shadows off reaches every component with a shadow**: components draw their shadow from its colour token, never from the system's on-off switch, so off sets every shadow's colour to transparent, besides the switch.
- **Shadows on shows every shadow**: turned on, every shadow takes the shadow colour and blur, since the system draws some transparent or with no blur (a button's, a white card's).
- **Undo and reset.** Each colour, and each slider's number, has a reset arrow back to where it started, shown only while the value differs from it, and **Reset**, at the foot, puts the whole editor back as it opened and keeps the preview where it was. It stays disabled until something changes, and asks before it resets.
- **Number fields** have − and + on either side, and take whole pixels.

### The preview

The preview opens on **Components**, a screen the engine builds from your own system, so every system has something to preview: its font, its main colours and neutrals, its text sizes, and its components grouped by what they do. The list at the top left also has your products. One the page holds the screens of is drawn with the theme, and one read from its repository is listed with the reason it cannot be.

- **Click a component to edit it.** In the preview of the components, a click opens that component's own tokens. In a product, turn **Inspect** on first, so a click still does what it does in the product until you ask. There it opens the tokens the one you clicked draws with, at its own size and kind, and a change shows on the product at once.
- **The mode and the breakpoint.** The editor opens in the page's light or dark. A system whose themes are classes on the page is drawn in the theme it starts from, on that theme's own ground, and each colour is named by that theme. Changing the size of one breakpoint shows that breakpoint.
- **Nothing invented.** The build plans the specimen (`lib/specimen.mjs`) and checks every component it places against the component catalog, with the same check prototypes, `--check-ui` and the MCP `check_ui` tool use. A component the check refuses, or one the code does not render, is left off. With no catalog yet (no audit has run), there is no specimen.
- **Full screen.** The button at the end of the preview's bar shows it at the screen's real size. Escape brings the form back. It is for trying the screens: nothing is outlined or named there, and a click does what it does in the app.
- **No scroll bars.** A screen still scrolls, as a phone does, but shows no bar of its own.
- **Zoom and pan.** The **+** and **−** at the corner zoom, and a third button puts the preview back. Drag it, or scroll, to move around.
- **Every screen scrolls.** A new screen shows only once the theme is on it, so your original brand never flashes first.
- **Screens side by side.** A page built for showing the editor can ask for its screens in a row, with no list to choose from (`row: true` in its data, as `enabled` is): phone screens shown together, centred, the panel's own background around them.

### Light and dark

- A colour is given in light. Its dark value is worked out the way your system moves its own: the same step of the scale, in the new hue.
- A new colour's ramp keeps each step as light as the system's own step, with its colour strongest at its own lightness.
- Every text and icon drawn on a colour is held to WCAG AA (4.5:1). When the worked-out colour falls short, the nearest shade that reads is taken instead.
- You can set a dark value by hand. The reset button beside it goes back to the worked-out one.

### One component's tokens

Click a component on the screen. The innermost one under the pointer is picked (a button in a card is the button); clicked again, it goes a layer deeper toward where you clicked (a table, its rows, a row, a cell, its text). A component is found by the Figma name a prototype from Figma marks it with (`data-figma`), else by its classes, or a web component's own tag; what a web component keeps in its shadow root is read like any other part. A component the system gives only semantic tokens (`semantic/avatar/…`) is found by that name too.

- **What you edit is named.** A label with its name sits above the part picked, in the guide's own tooltip colours, and nothing outlines it, so nothing sits on what you are judging. Hovering shows what the next click picks. The head of the card starts at the component clicked, even one inside another (a tag in a table is the tag), and goes down through the layers picked in it, each step a click back to that level.
- **Text of its own.** A text in no component is picked by its text style, named on hover.
- **Only its own tokens.** A layer picked (a card's text) shows only what that layer draws with, never its component's other tokens. The form shows the tokens that part really draws with, as the browser's cascade decides, its hover, focus and press included. Hovering a token outlines the parts that draw with it.
- **Values as they are now.** Each token shows its value with the theme on it, in light and dark, and follows as you change the theme.
- **Units from how a token is used.** A token its rules use as `calc(var(…) * 1%)` reads as a percentage, an opacity from 0 to 1 as a percentage, a size in pixels as px, and anything else as a plain number.
- **Linked tokens, as Figma shows them.** A token that follows another shows that token's name in its field (a colour's with its swatch) instead of a value, and a button to detach it. Detached, it takes a value of its own, and a reset in its field links it again. A token linked to another of its own component (its corners on one radius) follows it as it changes.
- **The system's colours.** A colour's chip, or the button beside a detached colour, opens every base, semantic and primitive colour of the system, searchable, each swatch as this theme draws it. The list opens over the panel, below its field or above it when there is more room, and only the list scrolls; a click outside it, or Escape, closes it. One chosen links the token to it, its dark value following that colour's own.
- **Only real tokens.** Everything a part offers is one of the system's own tokens: its corners are its radius tokens, never a value of the editor's own.
- **A colour that never shows.** When the code mixes a colour token at 0%, its field says so: a change there never shows, and the task is for the code, on the Status page.
- **Text style.** A text shows the text style it is drawn in, and that style's own size and line height at the breakpoints the screens on show are at (phones: Phone), its breakpoint named under each value. The values are the token's own breakpoint modes. A change is the style's token's, so every text in that style follows.
- A change there wins over the theme's wider settings. **Done** brings the theme's own settings back.

### Where a theme is kept

| Place | What it holds |
|---|---|
| This browser | A working copy of each theme, and the one in use, kept per system so a theme made on one guide never shows on another |
| Your themes folder | One file per theme, `<name>.theme.json`, in a folder per system: `~/.claude/rms-design-system-engine-themes/<system>/` unless `controlCenter.themes` names another |
| The team's themes store | Every theme the team made, when `stores.themes` is set: each build sends yours that it lacks |

- The first save asks for the folder once (Chrome and Edge write into it from then on). Other browsers download the file, to be put there by hand. A file that could not be written is said, and you can pick another folder or download it.
- The next build reads the folder back into the page. A newer file replaces the browser's copy, and a theme you deleted is not brought back.
- The address always says the theme on screen (`?theme=coral-reef`), so a copied link opens with it. The system's own look adds nothing to it.
- An older link that names a theme as a brand (`?brand=coral-reef`) still opens it, and the address is corrected. A name nothing has opens the system's own look.

### What it never does

- It changes no code. A theme is tokens over your system, never a change to the system or to a product.
- It is kept outside every project, so nothing you try lands in a repository by accident.

The settings are in [the configuration reference](../reference/config.md).

## Prototype with your real components

### What it writes for agents

`contracts/llms.txt` says what to use, not only what exists. It opens by telling an agent three things.

- The design system is part of the project.
- Build nothing by hand that a component covers.
- Ask `--query` before guessing a name.

**A colour asked for by how it looks or what it means** (`--query green`, `--query success`) is read from the tokens' own values in every mode, and from the names they carry. The answer lists the system's tokens that are that colour, or says plainly that the system has none, so an agent asked for "a small green Saved" uses the system's green or says there is none, instead of writing a hex value. A request for new UI that names a colour asks for it on its own.

Each component's line names its props as the code takes them. Where Figma and the code call the same prop by different names, the code's name is the one printed, because what the agent writes is code and the Figma name is one the code refuses.

The index also says when a list is every prop the component takes, and under a component whose list is not, what could not be read. Values a type only suggests are printed as such: `tone (primary, danger, any other text)`.

**It also notices when an agent did not read.** `--catalog` remembers which components' cards it handed over, and `--check-ui` says which components the generated page used without one. It is a warning, never a refusal — a card can reach an agent another way — and a project where nothing has been handed over yet says nothing at all rather than flagging everything. Agents that skip a component's card are where most layout and prop mistakes start, so this names the cause instead of the symptoms.

Then it says which source decides when two disagree. The goal of the people who use the product first, then verified research, then the system's documented standards, then accepted past decisions, then general heuristics, with this system's own source named at each level and WCAG 2.2 AA as the floor. Under the tokens it says what each is for in your team's own words, from the descriptions you write on the variables in Figma, the brand's first, so an agent picks a colour by its purpose and not by its name alone. The notes your team writes in Figma outside any component (on its foundations, brand and pattern pages) are said too, by page, once the annotation categories are read (`--annotation-categories`); a note for whoever draws the file (Authoring) is left out. It stays small enough to read whole. For a large system the full catalog stays in `catalog.json`.

### A request held against your rules before it is built

The hooks read each request as it arrives. When it asks for something your team's rules rule out, the agent stops before it builds anything and asks the person which way to go.

- **What it reads.** The rules on your intent layer's pages, what a page says a component is not for, the guards in the authored contract, the option pairs a component never takes and what it never contains.
- **What it catches.** A second main action on a screen, a component on a small screen its page rules out, a pair of options no variant draws, a component inside one it never goes in. Only what the request's own words ask for, and only for components the system has.
- **What the agent says.** The rule, where it is written, and three ways on:
  - keep to the rule, with the way that does (one primary button and the rest secondary, a sheet instead of a dialog);
  - make an exception for this screen, recorded with the person's reason (`--decision`);
  - propose changing the rule to whoever decides for it (`ds-config.json` owners), drafted for the team to review (`--draft`).
- **Nothing is built first.** An edit to the code waits until the person answers. Their next message is read the same way, and an answer that names one of the three ways lets the work go on.

It works the same in Claude Code and Codex. Cursor adds nothing to a request, so there the agent hears it from the first edit it tries.

### An edit held until the agent has read the component

An agent can place a component from memory, with the props it remembers. Before a UI edit that places or changes one of your system's components, the hooks look at what the session has read.

- **What counts as a read.** The component's contract or its page, the whole catalog (`catalog.json`, `llms.txt`), the engine's `--query` or `--catalog`, or the engine's MCP `query` and `catalog` tools.
- **When there is none.** The edit is held, with the one command that reads it: `rms-design-system-engine --query <the components>`. The second try passes.
- **Every framework alike.** A Vue or React tag (`<OrbitCard>`), an Angular or Web Components tag (`<acme-orbit-card>`, a Lit template), or the tag the catalog gives as its selector. HTML's own elements (`<button>`) and the component's own file never count.
- **Precise before complete.** Only components the catalog knows, and only a tag the edit adds or changes. A project with no catalog yet, or a session with nothing to read, is not held.

In Cursor and Codex, which give the hooks no transcript, the shell commands and MCP calls the hooks saw are what the session read.

### An edit held when the design arrived only as a picture

A design read can fail without anyone noticing. The frame is too large and the answer is cut, Figma sends an outline in place of the data, or the agent only takes a screenshot. The code is then written from a picture, and every size, colour and component in it is a guess. Before a UI edit, the hooks look at what each Figma read of the session brought back.

- **What counts as read.** The design's data, whole or frame by frame, a saved answer the agent then opened, a script run in Figma, or the engine's own facts of that component.
- **When there is only a picture.** The edit is held once, and the agent hears what went wrong and the exact call that reads the design. When the frame is too large, that is the smaller frames [the screen check](#a-screen-checked-before-it-is-built) lists.
- **When it cannot be read.** The same edit passes the second time, and the agent's reply has to say the code was written from a picture.
- **Code Connect.** A component in the frame that has a Code Connect file, whose example Figma did not send, is named in the reply with its file, unless the agent opened that file.
- **Precise before complete.** A session that read no design is never held, nor is a file that draws nothing, such as a test or a helper. `"hooks": false` turns it off.

**In each agent:**

- **Claude Code:** read from the session's own record.
- **Codex and Cursor:** the engine keeps what a hook is told after each Figma call, so a project set up before gets that new hook on its next run, and Codex asks you to trust it once.
- **Not yet seen running.** The Codex and Cursor parts follow what each tool's documentation says its hooks receive, and were tested with made-up calls, not in the tools themselves. Where a hook is not told the answer, nothing is held.

### An edit held to what the request names

A request to change one card should not change three screens. Before a UI edit, the hooks put the file against what the person's request names.

- **What a request names.** Its components, found the way the router finds them, the screens its words name, and any file it gives by path.
- **Where a file belongs.** Read from its path, the same way in every framework: `Card.vue`, `Card/index.tsx`, `card.component.html`, `acme-card.ts`. A component's own story, test, styles and template carry its name, so they follow from it and pass.
- **When it is held.** An edit to another component, or to a screen the request did not name. The agent hears what the request covered, and asks the person before widening the change. A helper or a style sheet that is no component and no screen is not held, and a request that names nothing holds nothing to it.
- **A fault found on the way.** An older bug in a neighbour is told to the person as an item of its own, never fixed inside the change that was asked for.
- **A limit said once holds.** "Not the header", "only the card", "only the tokens" and "no new components" hold for every later message of the session, in English or Portuguese. A later message that names the header again lifts that limit, and one that names more widens an "only".

It works the same in Claude Code, Codex and Cursor, and only in a project the engine is set up in.

### A catalog for A2UI agents

An agent building generative UI with [A2UI](https://a2ui.org) may place only the components its host registered in a catalog. The engine writes that catalog from your contracts, so there is no second list to keep up by hand.

- **Only for the version you declare.** Set it in `ds-config.json`: `"a2ui": { "version": "1.0" }`. It writes 0.9 (0.9.1) and 1.0, whose catalog shapes are published in full, and never guesses the newest.
- **Where it goes.** `contracts/a2ui-catalog.json`, beside `catalog.json`, written again with the contracts.
- **What it holds.** Your real components with their allowed values and defaults, under the names your code takes. A component you removed is left out, and one on its way out says what replaces it. Its retired props and values are left out.
- **Its id.** `"a2ui": { "catalogId": "…" }` names your own. Without one it is `urn:<your system>:a2ui-catalog:<version>`, and the run says so.
- **Names A2UI cannot carry.** A name with a space (a Figma property with no code name) is left out and listed, never renamed.

`--check-ui` reads A2UI's own messages too: one `updateComponents` message, a list of them, or a JSONL stream.

- A later message replaces a part with the same id, as a host does.
- The top part must have the id `root`.
- A value bound to the data model (`{ "path": "/user/name" }`) and what A2UI gives every part (`action`, `weight`, `accessibility`) are left to the host.
- Messages in another version than the one you declared fail the check.

### In your system's own framework

A prototype page is written the way your own components are, and drawn and measured the same way whichever framework that is.

You do not have to say "prototype". "I need a screen to see invoices" or "design the home page a customer sees" is read as one. "Add a page to the app" is not: that is your product's own code.

A page in code is read the way a person meets it. The check says when nothing on it is a heading, when a field has no room before the next one, and when a line of text is too long to read. What the page keeps out of sight, such as a closed menu, is left out. Two pages of one project can be checked at the same time: the second waits for the first, so each answer is about its own page.

- **Vue, React, Angular, Lit or plain Web Components.** A Vue page is drawn by your own build, a React page by your own React, an Angular page compiled and drawn by your own Angular, and a Lit page or a custom element by your own Lit.
- **Named in your framework.** The route tells the agent to write `<name>.component.ts` in an Angular system and `<name>.ts` or `<name>.js` in a Lit one, as your components are, never a `.jsx` page. When your web components arrive already built, from a published package, the page is a plain `.html` file that uses their tags: it is drawn with the package's own code and its own scripts run. The fonts its components name are put on the page from the system's own files, or from those an earlier control center build kept, and a font neither has is named. A paragraph or a link goes inside a component whose own styles dress it.
- **Its template is what is checked.** An Angular page's inline template or its `templateUrl` file, with `[prop]`, `(event)` and `[(model)]` read as Angular writes them, and a Lit page's `html` templates or a custom element's shadow root markup, with `.prop` and `@event`.
- **Inside shadow roots too.** A control inside a Lit component is named by the words slotted into it, and its text is measured at every width like any other. Words kept for a screen reader alone are not reported as cut, a control named by a label beside it is tapped on that label, and a field takes typing wherever it sits.
- **What your code says of a component.** With no documentation page of its own, a component's card says what the comment on its code says: what it is for, when to use it, and what not to use it for.

### In a product beside your system

A product checked out beside your system imports it by its package name, as products do: `import { AcmeButton } from '@acme/ds'`. A team that gives each piece of work a repository of its own (a prototype per feature) clones each one next to the system's project:

```
projects/
  acme-ds/          your system, where the engine is set up
  proto-feature-a/  installs @acme/ds: a product beside it
```

Nothing to set up in the product:

- **It is found by where it is.** A folder next to your system whose `package.json` depends on its package (by its name or its repository) is read as one of its products or prototypes. `pluginDirs` and `products` in `ds-config.json` still name the ones that sit elsewhere.
- **A prototype or a product, never guessed from its name.** Listed in `pluginDirs` or `products`, it is a product. Holding the pin (`design-system-pin.json`), it is a prototype. Named by a pattern in `prototype.beside` (`"beside": ["proto-*"]`), it is a prototype. Anything else is a product. A prototype's use of a component is said apart from the products' (`in prototypes:`), so what ships and what is only being tried are never counted together. The same holds for the prototypes in your system's own prototype folder.
- **What a product makes stays the product's.** A component only a product or a prototype has gets no contract, no place in the catalog and no count as the system's, in Vue, React, Angular and Web Components alike. It holds whether the product was fetched, sits beside the system, or is named in `pluginDirs`, `products`, `codeRoots` or `paths.plugins`, in the same repository too. A file named in `componentFiles`, a folder in `componentSrcDirs` and the folder that holds your theme stay the system's.
- **An app in the same repository is known by what it installs.** Nobody has to list it. It is a product's when its `package.json` depends on your system, it runs by itself (a page or a start script) and nothing in it is made to be imported. A package of yours that installs another of your packages, your docs site and your Storybook stay the system's. So does an app that installs only your tokens or your tools, until you name it in `pluginDirs`.
- **The engine works from its folder.** Run there, any command works on your system and reads a file you name as the product's own (`--edit-check src/Page.vue`). Only setting up (`--init`) stays where it is run, since a new system may install another.
- **The hooks follow.** The first time the engine runs in the product, or runs in your system, the product gets the same hooks your system has, so an agent working in the product's folder has each edit checked against your system. `--install-hooks` does it at once. The product's git hooks stay its own team's.
- **What it finds stays with your system** (`edit-findings.json`, Requests), never in the product.

- **Its components are your system's.** The page check follows the package's entry to each component's file, so a named import, a renamed one (`AcmeBadge as Pill`) and a default one all count.
- **A name the package does not have is said as such**, with the nearest one it has.
- **The edit check reads the product's files too**, each against its last commit in the product's own repository.
- **Each card gives the import that works where the prototypes are.** In your system's folder, its own path. With `prototype.dir` set to a folder in the product, the package's name.

The package's name is `imports.system` in `ds-config.json`, else the `name` in your system's own `package.json`.

### It clicks the page, not only draws it

A page can look finished and do nothing. A menu toggle that never opens, a close button with no hover, a sortable header that sorts nothing — all of them photograph perfectly, and all of them cost a reviewer the time the check should have spent.

So the check uses the page it drew. It reads what each control says about itself, and then it clicks the rest:

| What it tries | What it expects |
|---|---|
| A part that opens another (a dialog, a menu) | It shows, the focus moves inside, Escape closes it, the focus comes back |
| A field | It takes what is typed |
| A toggle (a switch, a toggle button) | It flips, and flips back |
| A part with `aria-expanded` | It shows what it controls, and hides it again |
| Everything else clickable — a row, a sortable header, a checkbox over a list, load more | Clicking it changes something on the page |

That last line is the one that catches most. A row or a column header says nothing about itself in its markup, so there is no attribute to check: the page is simply watched while the control is clicked, and a control that changes no element, no attribute and no text anywhere is named.

**Three ways a page moves.** A prototype's pages lead to each other, and most of them never touch the address bar, so the check watches for all three: something changed on the page, the address changed, or the router the page was drawn with moved. A page drawn on its own is given a router that knows every route your own router knows, by name and by path, so a control that calls `router.push({ name: 'OrderDetail' })` reaches a route instead of throwing. The router itself is never installed — only what it knows is.

**Wired, and not the same as inert.** When a control's own handler throws, the app catches it and nothing shows, which used to read as a control that does nothing and sent people looking for a missing handler that was there all along. The check now listens for that too, and names it as what it is: wired, and untried here because it needs something this page was drawn without.

This runs for a page written in your product's own code as well as for a composition. The page is drawn fresh for it, so a control is judged on the page as a person meets it, not on one the size checks have already stretched.

### The code's own width, beside the design's

A card used to say what the design drew and nothing about what your code does with it. That is half the story, and the missing half is the one that breaks a layout: an agent kept filter buttons at the width the design gave them, laid three beside a search bar the code lets fill the row, and every label was cut to a letter.

So each card now carries both:

```
width:             fixed at 90px, never under 200px
width in the code: fixed at 90px, never under 70px
```

Where the two disagree, the page check says so — naming both sides and the rule in your code that decided it, so you can go straight to it.

**It reads your code's capture, never a component's own file.** A width usually lives in a rule several components share (a dropdown's 280–500 in its base, through tokens), and reading one file alone would call it missing.

**A difference is a finding, not a gap.** A gap means your design system lacks something and the design team must decide — that list writes into Figma. A width the code and the design disagree about is neither: it is a fact about the code, reported where the other page findings are.

**Every reading says how sure it is.** A value read from one source alone, or one your two readings disagreed on, is marked as such rather than printed as plain fact; a width the capture could not read is said out loud, because silence would read as "the code constrains nothing" — the opposite.
### Several directions, not the first one that fits

A request used to get one answer. The catalog named the components it touched, whoever read it picked a shell that fit, and a page got built. That is one direction out of several your system already supports — chosen by whoever read first, and invisible to everyone afterwards.

So the directions are named before anything is written:

```
3 DIRECTIONS  each built on the system, to compare before one is chosen:
   1. BoardPage — Records in columns by status, dragged between them. (the request names it)
      built from: DataTable, Button
   2. ListPage — A list of records starts here. (another shell the documentation offers)
      built from: DataTable, Button
   Build each as its own prototype and compare them; the components are the same, the shell is what differs.
```

Each direction starts from a shell your documentation actually describes, says what that shell is for in your documentation's own first sentence, and is built from the same components. **What differs is the shell, never whether the page is the system's.**

Two things it will not do:

- **It never invents a direction to reach a number.** A system with one documented shell gets one direction, and says so plainly: *"Another direction would be invented, not the system's."* Three made-up alternatives would be worse than the single honest answer they replaced, because each would read to a reviewer as something your team had decided.
- **It never offers a panel, a drawer or a dialog as a way to build a page.** Those live *inside* a page. A shell is excluded by what its name says and by what your documentation says it is for.

A shell your documentation says nothing about still appears, and says it has none — being undocumented is worth seeing, not worth hiding.

### Documentation that is there and says nothing

An empty description is visibly empty. A sentence that restates the name is not — and an agent choosing between those components has exactly what the names gave it.

So the catalog names them:

```
📝 DOCUMENTED IN NAME ONLY  2 of 275 component(s): orbitCard, fileWell
   Their description repeats the name and the words every description here shares, so it says nothing about
   what they are for: choosing between them gives an agent what the name gives and no more.
   One sentence each, saying when to use it, is what this asks for.
```

This is not a house-style opinion. It reads whether a sentence carries anything past three things:

- **The component's own name**, however it is spelled — `fileWell` and "file well" are the same word here.
- **The words your own descriptions share.** These are read from your system, never configured: if half of them open "Use for … content", then "use" and "content" are your house phrasing and say nothing about any one component. Your library's name, your framework's and your team's turn of phrase differ per system, and nothing outside your system knows them.
- **The language every design system's documentation uses** — component, library, element, widget.

What is left has to be two words of its own. One is usually the name said again in other letters.

Two things it leaves alone:

- **A field with nothing in it.** That is already shown as empty, and asking twice for the same sentence helps nobody.
- **A small system.** Under eight written descriptions, a shared word is a coincidence rather than a pattern, so nothing is taken away.

On a real system of 275 components this found two. It is meant to: a check that flags a tenth of your library is measuring your writing style, not finding a gap.

### A request in your team's own language

Your documentation may be in one language and the request in another. Asked in the documentation's words, a request finds its components. Asked in the person's own words, it used to find nothing, and the catalog said only that nothing matched what the components are for. That reads as a vague request, when the engine simply could not read it.

So the catalog tells the two apart:

```
FOR THIS REQUEST  "uma página de configurações onde a pessoa liga ou desliga as notificações"
  IN THE SYSTEM'S WORDS: none of the request's words is in the system's documentation, which describes its
  components at length. It is most likely written in another language than the documentation, not a vague request.
    its components: acmeButton, acmeTextField, acmeToggle, …
    the words its documentation describes them with: action, form, people, setting, …
    Put the request again in these terms, keeping what the person meant, and run the catalog with it and --reworded.
```

- **How it knows.** Every word of the request is looked up in what your system wrote: component names, what each is for, the guidelines, the designed screens. None of them found, or one in five at most, in a system that documents its components at length, means another language. A vague request in the documentation's language still meets its common words.
- **It knows no language.** There is no word list and no setting for which language your team speaks, so it works for any two. Words in any script count, so a request in Greek or Japanese is read too.
- **A small system says nothing.** With a handful of components and a line each, meeting nothing is what an ordinary request does too.
- **The agent puts the request again.** It reads both languages, and the terms it lands on are your team's own, which no dictionary would reach. Then it runs the catalog with `--reworded`.
- **Nothing is matched by a guess.** On that second pass the catalog names every word it still could not place, so a poor rewording shows.
- **The person hears their own words.** What the agent says back stays in the language they wrote in.

### The words you write are the words it draws

Your components are captured under the names your design file uses (`Label`, `Disabled`). Your catalog hands an agent the names your code uses (`label`, `disabled`) — because that is what a developer writes. The drawn page used to match those exactly, so a page written from the catalog matched none of them: **the words were dropped and the component's placeholder drew instead.**

Every check passed. A prototype could read `Save` on every button, and nothing said so — the component was yours, the prop was real, nothing was invented. It took a model reading the pictures to notice.

A prop is now found by the component whatever your catalog called it, for text, choices, switches and slots alike.

### The page itself, not just a report about it

A page written the way your product writes its pages was drawn in a browser to be measured, and then thrown away. The one thing a designer hands to a client or a developer — the thing itself — existed nowhere, and the run told you about a page you could not look at.

It is kept now: one picture a width, beside the page.

```
📱 EVERY SIZE  Phone (375px), Tablet (768px), Desktop (1280px) · the words as written and 40% longer: 4
   the page, as a person sees it: .design-system-engine-out/prototypes/ApproveOrder@phone.png, …@tablet.png, …@desktop.png
```

**With no product to copy from.** Where no product's page is found, the catalog says so and offers what the system alone tells: for each need a request implies without naming it (someone types, a day is chosen, an amount against a goal), the components for it, and on each card the fields a list or an object takes, read from its type. A page whose script or component throws as it draws is not ready, and the report names the component.

**A gap is drawn where you can see it.** A need your system has nothing for is written as an empty `div` carrying `data-missing`, which is exactly nothing on screen: the engine's own canvas drew it as a labelled box, and a page running in your product drew air. A prototype shown to a client then hid the one thing your design team has to decide. The box is drawn for the picture only, in the page the engine is holding — nothing of your code is touched, and the words come from the need you already wrote.

The picture is taken on a fresh draw, before anything clicks the page: a control that leads somewhere takes the page with it, and a picture taken afterwards is of wherever it went.

**A picture nobody has given yet is not a gap.** The system has the component for it, and only the file is missing. It is written as `<div data-to-come="a picture of the harbour"></div>` in the place it goes, drawn as a box that says so, and never listed for the design team.

**A card says when an option does not do what its name promises.** An option the component takes and its code never reads is marked on the card, and a page that gives it is told which options of the same kind do work. A label that is only read out by screen readers says so too, so the page writes its own beside it. An icon component lists the names of its icons. `--detail` with no request prints those cards alone.

**The request is read for what it needs, not only for its words.** An alarm leads to the alert, "asks to confirm" to the dialog, a switch to the toggle and a slider to the range field, whatever the system calls them. A use the documentation rules out counts only when one part of the request says it.

### In Firefox and WebKit too

The same widths, states and longer words are tried in Firefox, and in WebKit when Playwright is here. Fonts, form controls and line breaks differ between browsers, so a label that fits in Chrome can wrap in WebKit.

- **Only what differs is said.** A problem Chrome has is said once, above. One only another browser has gets a line of its own, with the browsers it happens in.
- **A picture of each width.** Each browser keeps its own, in a folder named for it, so the control center's pictures stay Chrome's.
- **Which browsers.** `prototype.browsers` in `ds-config.json` names them, and `false` turns it off ([config](../reference/config.md)).

```
📱 EVERY SIZE  Phone (375px), Tablet (768px), Desktop (1280px) · the words as written and 40% longer, all fit
   In Firefox and WebKit too: 1 problem(s) Chrome does not have
   ⚠️  "Send the report" in button wraps onto two lines at tablet, in WebKit only
```

### Only what the code has

A prototype written in code uses the design system in your codebase. Figma is not read for it: no size, no value, no screen and no guidance about Figma reaches the agent or the check. The screen widths come from your code too.

- **What the code lacks is flagged.** It is marked on the page and listed as a request to the system's team. Nothing is made up in its place.
- **Give a Figma screen to build from it.** Put its link in the request, or in a comment on the page, and Figma is read again: the check then says where the design and the code differ.

### Values the stylesheets lack

A component can ask for a variable that none of the system's stylesheets declares. The part then draws without its margin, border or shadow, and it reads as the page's mistake. The engine names each one and the part it is on.

- **The page is your code and nothing else.** No value is added in its place. Each component that lacks values becomes a request on the control center's [Requests page](collaboration.md#requests).
- **Built from a Figma screen**, the line also says which values exist in Figma and not in the code.

A system can keep each width's values under an attribute in its stylesheets, such as `:root[data-size="phone"]`, and leave setting it to the product. The engine sets it from the window's width, so a phone is drawn with the values your code has for a phone.

### Each width really drawn

Each width is drawn at the browser's own width, never in a box inside a wider window. A media query reads the window, so a box alone would leave every width drawn as the widest, and every check passing.

The control center's Showroom does the same: each screen is drawn in a frame of its own, as wide as the screen, so its media rules, its `vw` and its fixed parts read the screen's width, never the control center's window. Its pins, its full browser view and the build's measurements of it all work inside that frame.

At each width the engine also reads which of your CSS's media rules hold, and how the page is laid out. Two neighbouring widths drawn the same, though a rule holds at one and not the other, are listed:

```
⚠️  Phone and Tablet are drawn the same, though the CSS has rules for one and not the other (@media (min-width: 768px)): what the rules say does not change the page between them
```

- **Only rules for parts the page has.** Your system's CSS holds rules for components this page never uses, and those change nothing here.
- **Any change counts.** A rule that only recolours a part keeps two widths apart, as one that moves it does.
- **A container query reads the box around a part**, not the window, and the line says when the page has any.

### A check that did not run says so

A section of the report that the browser measures is printed when it has something to say. Printed only that way, it is missing in two different cases: it ran and found nothing, and it never ran at all. From the outside the two look the same, and the reassuring reading is the wrong one — a report with no `📱` section reads as a page that fits at every width.

So each one now says which it is:

```
⏭  📏 AGAINST THE DESIGNED SCREEN · ♿ ACCESSIBILITY OF THE DRAWN PAGE · 🎨 DESIGN REVIEW · 📱 EVERY SIZE AND STATE  Not run: the browser was not asked for (--no-browser)
```

- **One line a reason.** Sections that did not run for the same reason are named together, and the reason is said once.
- **The reason is the run's own.** The browser was not asked for, the page has errors so nothing was drawn, or the browser itself said why. Nothing is guessed: a wrong reason is worse than the silence it replaced.
- **No designed screen is not a match.** A page your product has designed no screen for says there was nothing to hold it against, instead of quietly showing you a picture.
- **Nothing to click is not a pass.** A page with no control to try says that, rather than leaving the section out.

This is the same thing the audit's gates have always done: a gate that could not run says **Not run** and never Pass.

### The flow is told to you, not asked for

A designer is building a journey, not a page. So every time a page is drawn, you are told what it did to the flow it belongs to — no command to remember:

```
🔗 IN THE FLOW  3 page(s), 4 link(s)
   approve → done, orders
   ends: done (nothing leads on: the end of a flow, or a page owed a way on or back)
```

A page that leads nowhere says so the moment you draw it:

```
   lonely leads nowhere
```

and a link to a page nobody has drawn is named as an error, where you are drawing.

A folder with one page in it says nothing at all: there is no flow to speak of yet, and a number there would be noise. `--prototype --flow` still gives you the whole picture when you want it; you no longer have to know it exists to find out a page is stranded.

### A prototype is the journey, not a screen

You take a prototype to a user test, hand it to a development team and show it to a client. Isolated pages fail all three — so a folder of pages that do not link is a failure, not a partial success.

The engine already knew which pages were joined and never said anything about the ones that were not. Now it does:

```
⚠️  3 prototypes and no link between any of them (orders, detail, settings): this is a
    folder of pages, not a prototype. Give the part that leads on "goesTo": "<page>", so
    it can be clicked through in a user test and handed on as one thing
```

And for a page left out of an otherwise joined-up prototype:

```
⚠️  nothing leads to "settings" and it leads nowhere: it is drawn beside the prototype
    rather than in it. Give the part that reaches it "goesTo": "settings", or say it is
    a page of its own
```

Three things it deliberately stays quiet about:

- **One page.** One page is not a flow, and saying so would be noise.
- **A page your own written flow already names.** The step that fails to link to it says the same thing; one mistake should not read as two.
- **A page that is reached and stops.** `--prototype --flow` already names it under `ends:`, beside the start and the links, which reads better than the same fact alone in a list of faults.
### A page's own navigation

The flow check reads what leads from page to page. It knew nothing of what moves *inside* one — so ask for "a page with a tab for each section of the account" and the page comes back with a tab strip, four tabs, one panel, and every check calls it whole. In a user test the second tab does nothing, and the person running the test finds it rather than the engine.

A composition already says how something moves inside a page: a part carries `opens` with the id of the part a click shows. So the reading is narrow:

```
⚠️  "account" has TabStrip (3 choices) and nothing on the page opens anything: in a
    user test the second choice does nothing. Give each choice "opens" with the id of
    the part it shows, or say the page is one view and the choices lead elsewhere
```

Tabs, segmented controls, steppers, side rails, accordions and pagination all count. **One choice is not navigation** and says nothing.

**What it deliberately does not ask:** whether the right panel sits behind the right tab. A composition does not say which choice shows which part, so one `opens` anywhere on the page is enough. Guessing the pairing would be an opinion with nothing under it — which is the thing this check exists to catch.

### A page made elsewhere, rebuilt from the system

A page an AI tool or a person made with styles of its own is rebuilt from your components (`--prototype --from-page <page.html or link>`).

- **What each part is for comes from its markup, never its looks.** Its landmarks, roles, headings and controls, and the names the page gave its own parts: a class called `promo-card` is a card, whatever it is painted.
- **Each part becomes your component for that job**, with the page's words in it and an option its class already says, such as a primary button.
- **What the system lacks stays visible.** It becomes a Missing box or a marked stand-in and goes on the gaps list, never a part styled for the occasion.
- **Before and after, in numbers.** Values typed by hand, style rules, inline styles, classes and fonts of its own, against what the rebuild holds.
- **The page itself is never changed.** The rebuild is a starting point in `prototypes/`, checked and drawn like any prototype.
- **The page keeps its wiring.** Each link, form, field name, event handler and test id stays on the part that does it. So does each element the page's own scripts look up by id, class or attribute.
  - A part taken out later, or a script left looking for a part that is gone, fails the prototype check.
  - A loss you mean goes in the prototype's `wiringDropped`, with its reason, and passes.
  - A heading or a figure that went missing is said, never failed.
  - Scripts the page loads from elsewhere are named, not read, so what they look up is not kept.

### A prototype as text

Any prototype can be drawn as plain text to paste into code review, a ticket or a thread (`--prototype <file> --text`).

- Every box is one of your components with its name, its words and its options.
- A part the check found wrong, or one the system lacks, carries a numbered mark, with a note under the drawing.
- It is drawn from the checked composition, so a name your system does not hold can never look like one of its parts.

### A grade proposed for each problem, for the reviewer to confirm

A team's exit criterion can ask for no Blocker and no Major in a prototype's UX. Each problem the check finds gets a grade proposed for it, with why, so a reviewer starts from a proposal instead of a blank page:

| Grade | When it is proposed | Examples |
|---|---|---|
| Blocker | The task stops there | A control that does not do what it shows |
| Major | A person gets through with real trouble, or some people cannot | Two main actions in view, a target under 24px, a part past the screen's edge, a state the page owes, a dialog that keeps the focus out |
| Minor | The page reads less well, and nothing is stopped | Alignment, spacing, hierarchy, long lines, a problem only with the words 40% longer |

- **The grade is the reviewer's.** `rms-design-system-engine --grade <prototype> <id> <Blocker|Major|Minor> --by "<name>"` confirms or changes one, with `--why` for the reason. It is kept in `design-system-engine-grades.json` as theirs.
- **An agent never grades.** The hooks hold a grade the person did not give, and an agent's own edit of that file.
- **It stays with the problem.** A problem found again keeps its id, so its grade stays. A changed problem is graded again.
- **Kept with the prototype.** The check record beside the page (`<name>.check.json`) holds each problem, its proposal and the reviewer's grade. `--grade <prototype>` alone lists them.
- **Shown on its page.** In the control center, the prototype's panel has a UX grades card: each problem worst first, at the reviewer's grade with who gave it, else at the one proposed with why. Confirming or changing a grade from the page is coming soon.

### What a prototype only pretends

A prototype is meant to pretend: nothing is sent, and the data is made up. What goes wrong is when that is not said. The check says each of these, and the record beside the prototype keeps the list:

- **A success with nothing sent.** A part that leads to a state or a page called saved, done or confirmed. A form that shows "Saved" reads as a form that saves.
- **A figure nobody gave.** Money, a share, a count like 12,400 or 3k, a rating. A step number or a year is not one.
- **A quote nobody gave.** Words in quotation marks long enough to be somebody's sentence, which reads as a real customer's.
- **A logo nobody gave.** A company's mark reads as that company's agreement.

A figure, a quote or a logo the request gave is left alone. They are warnings, never errors: a prototype may pretend, as long as nobody is fooled by it.

### What a prototype still owes a developer

Your prototypes are meant to reach production — handed to the development team as the starting point, not as a picture to rebuild. What that needs was written down nowhere, so the handoff was a conversation each time, and the parts obvious to whoever drew the page were the parts that got missed.

At the end of a run, the engine says what is left:

```
🤝 BEFORE A DEVELOPER TAKES "Orders" FORWARD  4 of 4 thing(s) the product does,
   that this page does not yet:
   • a route — the product declares its pages with a router (src/router), and nothing
     here registers this page: a developer has to wire it before anyone can reach it
   • its data from the store — the product keeps state in a store (src/stores), and
     this page carries its own: the numbers on screen are the ones somebody typed
   • its words as translations — the product has translated words (src/locales), and
     the words here are written into the page: they would ship in one language
   • a test — the product has tests, and this page has none
```

**Every convention is read from your product, never assumed.** No router in your dependencies and nothing asks for a route. No translations and nobody mentions hardcoded words. A list of good practice your project never adopted would be noise — and worse, it would read as your team's own rules.

Two more limits worth knowing:

- **A store and translations are only owed where the page actually carries words of its own.** A page with nothing hardcoded has nothing to move yet, and asking would be inventing work.
- **The engine says these, it never does them.** It does not write your product's code, so no route is registered and no translation key is created. This is the list a person works through, in their own project.
### Handed over at a fixed point

What you hand over is a tag, and whoever receives it should get the same answer when they check it again. So a prototype says once what it is built on, and every check can be held to it.

- **Pin it before the first screen.** `rms-design-system-engine --prototype --pin` writes `design-system-pin.json` in the prototypes' own repository: the system's release (its tag, or `--system v2.3.0`), the intent layer's commit when it is a folder, and the commit the work starts from. Commit it with the prototypes. A second run keeps it, unless you name a new release.
- **Pinned to what the building team uses.** With no `--system`, the pin takes the release your products build with, read from each product's lockfile, its `package.json` or `products.uses` in `ds-config.json`, and matched to the system's own tag. When products use different releases, it asks you to name one.
- **Each edit checked against the pinned release.** While you build, the edit check, the git hooks and the prototype check read the system at the release the work pinned, not as it is today. A release made in the middle of the work brings no findings that do not apply to it yet. The release is read out of git once, into the engine's own folder, and each check says which release it read. Props the release does not keep (the engine's own code snapshot) come from today's system, and the check says so.
- **Told when the pin falls behind.** A pin that a product has moved past is said on every check and every `--pin`. A release newer than the pinned one is said when the work starts (`--prototype --catalog`), with how many prototypes it would break, so moving is decided before a page is built on the old one.
- **Renamed, not missing.** An icon or a token the system renamed is said by its new name ("the system renamed this icon to `bag`"), read from the system's own history: an icon's file renamed, or a token's declaration moved to a new name with the same value. Nothing is guessed from the names.
- **Check it at its tag.** `--prototype prototypes/Orders.vue --at handoff/orders/v1` reads the page as the tag has it, not as the folder has it today.
- **Evidence or a draft.** The report opens by saying which. It is evidence only at a tag, with the system and the intent layer in front of it the ones pinned. Otherwise it says what is missing, such as "the system here is v2.2.0, the prototype pinned v2.3.0", or the files changed by hand in the system's folder, each named.
- **What it added.** Every dependency the project's `package.json` gained or moved since the work began, with its version, for the building team to accept or refuse. One that names no version says what it is instead: a copy on one computer (not ready to ship), a package of the same repository, or whatever is newest on the day it installs.
- **Its demonstration code.** With your convention set, the check keeps the product's code apart from code that only simulates a service or stages the demonstration. A file named as demonstration code among the product's is a finding. A product file with demonstration branches lists the lines to take out.
- **The copy of the system it holds**, held to the release it pinned. See [A copy of the system inside a product](audit.md#a-copy-of-the-system-inside-a-product).
- **Which release it was held to.** The record kept beside each prototype (`<name>.check.json`) and its handoff page name the system's release and the commits read, so a pass opened months later never reads as a current one.
- **A handoff in versions.** A handoff made at a tag is kept beside the prototypes (`<name>.handoffs/`), and the next one opens on what changed since: components used, findings fixed or new, gaps, dependencies, the copy of the system, what people wrote. A draft is compared with the last version, never kept as one.
- **Each version as it was given.** At a tag, the whole page is kept as `<name>.handoffs/<tag>.md` and never rewritten. Checking the same tag again leaves it as it is and says so, so months later the team that built the feature reads exactly what it was given.
- **What only people can say.** The first handoff writes `<name>.handoff-notes.md` beside the prototype, once. From then on it is yours, and the engine never writes it again. It has six parts, each with an owner line (`Owner: not assigned · Date: —` until someone takes it):
  - **Off the happy path:** what each screen does when something fails, while it waits, when there is nothing to show, on a slow connection.
  - **Data that shows each state:** the accounts and records to open each of those with.
  - **Where each rule is decided:** in the screen, or in a service the screen only shows.
  - **Decided on purpose:** where it departs from the system or the designed screen, and why, so nobody puts it back.
  - **Open questions:** what is not decided yet, and who answers each.
  - **Before it ships:** what looks simple here and is not.

  The handoff page carries what you wrote, with who stands behind each part, and says which parts are still empty and which have no owner. The file travels with the prototype, so the next version starts from what this one said. Given at a tag, it is read as the tag holds it.
- **Before moving to another release.** `rms-design-system-engine --prototype --against v2.4.0` holds every prototype to that release, read from git into a folder of its own, and lists what it would break in each page and what it would fix. Nothing in the system's folder or the prototypes' is changed.

### What the product can install today

A prototype is drawn with the system as it is now, and the product that receives it may be several releases behind. So the handoff page says, for each component, option, token and icon the prototype uses, where the product can get it:

- **In the release it has installed**, ready to build with.
- **Only in a newer release**, with the first one that has it.
- **In no release**, said apart when it is in the system and not released yet.

Above them stands the release to move to: the first that has everything a release can give this page. When moving there would lose something the page uses, that is said too.

**Which product it is.** The one the prototype already names: its folder (`prototypes/<Product>/`), or the product whose own folder holds it. A prototype that names none is handed over without this part.

**What is read.** The files the installed release carries for agents, and the system's own repository at that version's tag. The page says which of the two it was. When neither can be read, it says so and lists nothing, rather than answer with today's system. A product that links to the system's folder has no release, and is told what that folder has.

Something the reading cannot settle is listed as not told, such as an icon when only the release's files were read. Tokens are the custom properties the page writes (`var(--…)`). Nothing is written in the product. It works the same for Vue, React, Angular and Web Components.

All of it goes on the handoff page (`--handoff`), written beside the prototypes, under Where it was checked, What the people who made it say, The copy of the system, What the product can install, Product and demonstration code and What it added to the project.

The convention is yours. With none set, nothing is said about demonstration code:

```json
"prototype": {
  "dir": "../acme-shop/prototypes",
  "demo": { "simulated": ["src/mocks"], "staging": ["src/demo"], "marker": "ACME_DEMO", "words": ["mock", "fixture"] }
}
```

### The shapes a flow comes in

Ask for a multi-step operation — sign in, a one-time code, a confirmation, a success page — and the engine used to check only that the pages linked. It knew nothing of the shapes, so a code step with no way to ask for another code passed, and so did a journey that quietly stopped halfway.

Four shapes are read from the pages themselves — their name, their title, the words on their parts — and each owes something:

| The page looks like | and owes |
|---|---|
| A sign-in step | a way out for somebody who cannot get in |
| A one-time code step | a way to ask for another code, and a way back to change where it was sent |
| A destructive step | a way out that is not the destructive one |
| A success page | a way on to whatever comes after it |

```
⚠️  "code" is a one-time code step and is missing a way to ask for another code:
    a person who needs it here has nowhere to go. Add it from the system, or say
    why this flow does not need it
```

**It also settles a question nothing else could answer.** `--prototype --flow` names the pages a journey ends on and has to leave it open — *"the end of a flow, or a page that needs a way on"*. A shape decides it:

```
⚠️  the journey ends on "code", which is a one-time code step and not an ending:
    the page after it was never drawn
```

A success page is an ending and is never asked what comes next. A page of no known shape leaves the question open rather than guessing.

Two things it will not do. **It never writes the missing part** — a shape is a reading, not an instruction, and the engine does not invent. And **it reads the pages, never the request**: what you asked for and what was drawn are the two things being compared, so taking the shape from the request would compare the request with itself.
### A judgement made again and again is a rule you never wrote down

Judging one prototype tells you about that prototype. The fourth time a model says the same thing about a different flow, it is not telling you about the flow any more — it is telling you your team has a rule nobody has written down.

So the four decisions are counted across prototypes, and once the same one has broken enough times it is proposed as a guideline:

```
📏 JUDGED THE SAME WAY AGAIN  1 rule(s) this keeps asking for:
   "Every control a person reaches for in a prototype leads somewhere or changes something: nothing is drawn and dead."
      — 3 time(s) across 3 prototypes; it would go in the intent layer, the System page, under Rules, as a draft
   Written down, it stops being judged again: the team decides each one, and a no is remembered.
```

This is the same loop a correction goes through — a lesson becomes the strongest guard that can hold it — with a model's judgement as the source instead of a person's correction.

Three things it is careful about:

- **A flow is one place, not one per page.** A flow of four pages judged broken once is one count. Counting it per page would say a single judgement was four mistakes, and a rule would fall due on the first prototype anyone judged.
- **Prototype judgements and screen judgements never mix.** A rule proposed from whole flows is counted apart from one proposed from the control center's screens: they are judged on different things, and a proposal should never cite the other as its evidence.
- **It proposes, and remembers a no.** The rule is drafted for your team to accept or turn down. Turned down, it is not asked again until the evidence has grown.

A decision that holds is never counted. Only the four fixed decisions are, because a rule is only worth proposing where the answer should be the same every time.

### Which shell your request starts from

A prototype starts from a shell — the whole-page layout everything else is laid inside — and which one it starts from is the decision every other decision sits under.

The engine ranks them by counting the words your request and a shell's description share. That works only where you happen to use your documentation's own vocabulary. Ask for a page to **browse orders** when the shell is documented for **inquiry and list** screens and the count is zero for every shell, so the order falls back to the alphabet and the catalog says the honest thing a count can say: *these are the shells, and that choice is yours.*

Which shell a request starts from is judgement, so a model can be asked:

```bash
rms-design-system-engine --prototype --catalog --judge-shell --for "a page to browse orders"
```

```
🧭 WHICH SHELL  ReportPage · $0.01
   ReportPage — the request is a list a person looks something up in, which is what inquiry means here
   could also: DetailPage — a row could open as one record shown in full
   Advisory: a model read the documentation, not a person. The counted order above stands on its own.
```

Three things it is held to, and they are why this is worth more than asking a model in a chat window:

- **It chooses only from your shells.** A name that is not one of them is dropped and named, never quietly swapped for the nearest. The engine's promise to a prototype is that nothing else exists, and a shell invented here would be the one place that promise broke.
- **It says where its reason came from.** Each reason is read back against that shell's own description. One that rests on nothing your documentation says is still shown, marked *(not from the documentation: the model read the name)* — so you can see which reasons came from your system and which from the model's idea of what a name means.
- **It can answer that none of them fits.** A ranking that always produces a winner cannot tell you your system is missing a shell. This one says so, and says it is worth telling the design team.

A system with one shell is not asked at all: there is nothing to choose between.

Advisory, never a failure, and never asked unless you ask — it spends your model tokens, and the counted order is a whole answer without it. Kept by your request's and your shells' hashes, so the same question is never paid for twice.

### Did what you asked for come out whole

Everything else the engine checks about a prototype is structure — the components are the system's, the pages link, a shape owes what it owes, the page still owes a route. **All of it can hold while the thing is useless.** You asked for a way to approve an order, got a page where the approve button leads nowhere, and every check passes because nothing it measures is wrong.

Whether a request came out whole is judgement, so a model is asked:

```bash
rms-design-system-engine --prototype --judge --for "a way to approve an order"
```

```
⚖️  THE REQUEST, JUDGED  2 of 4 decision(s) break · $0.08:
   ❌ Nothing drawn but dead: Approve on orders leads nowhere
      check: click Approve and see that nothing follows
   ⚠️  Fit to put in front of someone: the flow ends on the orders page
      check: there is no confirmation after approving
```

Four decisions, fixed and named — a judgement nobody can repeat is an opinion:

| | |
|---|---|
| **It does what was asked** | the flow carries out the thing the request describes, end to end |
| **Nothing drawn but dead** | every control a person reaches for leads somewhere or changes something |
| **What is missing is shown as missing** | a gap, not something faked to look finished |
| **Fit to put in front of someone** | usable in a user test with nothing explained away |
| **Nothing nobody asked for** | every part is there because you asked for it, or because your documentation says a page of this kind has it |

**The last one is the one that saves you taking things out by hand.** An agent adds a default nobody asked for — a shadow on every card, an extra confirmation step, a search box on a page that lists four things — and you notice it in review, take it out, and get it again in the next prototype. Judged, it is named with what was added and where; judged the same way three times, it becomes a constraint your team can accept, and then it stops.

It is judged against **your documentation**, not against what a model supposes a page needs: the shells your system documents are given with the question, so a component your system requires is never read as something added on top. A system that documents no shell is given none — nothing is invented to fill the gap.

**It will not judge the pages against themselves.** With no `--for`, it refuses rather than marking its own work — what was asked and what was drawn are the two things being compared.

Advisory, never a failure. Asked only when you ask, because it spends your model tokens. Kept by the pictures' hashes and the request's, so a flow that has not changed is never paid for twice. And every finding carries a **check** — one sentence you can verify on the pages yourself, so the model's word is never the last one.

### Did what you asked for come out whole

Everything else the engine checks about a prototype is structure — the components are the system's, the pages link, a shape owes what it owes, the page still owes a route. **All of it can hold while the thing is useless.** You asked for a way to approve an order, got a page where the approve button leads nowhere, and every check passes because nothing it measures is wrong.

Whether a request came out whole is judgement, so a model is asked:

```bash
rms-design-system-engine --prototype --judge --for "a way to approve an order"
```

```
⚖️  THE REQUEST, JUDGED  2 of 4 decision(s) break · $0.08:
   ❌ Nothing drawn but dead: Approve on orders leads nowhere
      check: click Approve and see that nothing follows
   ⚠️  Fit to put in front of someone: the flow ends on the orders page
      check: there is no confirmation after approving
```

Four decisions, fixed and named — a judgement nobody can repeat is an opinion:

| | |
|---|---|
| **It does what was asked** | the flow carries out the thing the request describes, end to end |
| **Nothing drawn but dead** | every control a person reaches for leads somewhere or changes something |
| **What is missing is shown as missing** | a gap, not something faked to look finished |
| **Fit to put in front of someone** | usable in a user test with nothing explained away |

**It will not judge the pages against themselves.** With no `--for`, it refuses rather than marking its own work — what was asked and what was drawn are the two things being compared.

Advisory, never a failure. Asked only when you ask, because it spends your model tokens. Kept by the pictures' hashes and the request's, so a flow that has not changed is never paid for twice. And every finding carries a **check** — one sentence you can verify on the pages yourself, so the model's word is never the last one.

### A behaviour has to rest on a rule

Someone asked for nested rows that select with their parent. The agent built exactly that — and no rule in the system covered it, while the system's own helper did it differently. The prototype taught the team a pattern nobody had decided.

A review request is a **question about your documentation**, not an instruction. So when a page wires one of these behaviours and nothing in your documentation describes it, the check says so:

| Behaviour | Wired as |
|---|---|
| selection | `select`, `selected`, `v-model`, `checked` |
| sorting | `sort`, `sortBy`, `order` |
| expansion | `expand`, `expanded`, `toggle`, `collapse` |
| filters | `filter`, `filters` |

```
Table wires selection (update:selected) and no rule describes it:
leave it as the code does it, and put the question to the team
```

Each card says which behaviours your documentation already covers, so an agent knows before it wires one — and says nothing where it covers none, since most components select, sort, expand and filter nothing and a line on every card saying so is noise.

A rule counts as covering a behaviour when the component's own documentation describes it, or when a product rule names that component. A rule about a gallery does not license sorting on a table.

Said once per component and behaviour, never once per use. And when no documentation has been read at all, nothing is held to a rule — reporting every behaviour on every page because nothing was loaded would be worse than saying nothing.

### What a template's body holds

A template is the shell of a page; what goes inside it is the page. The check read whether a page **started** from a template and never read what the template was **filled with**.

In one run the agent put radio buttons inside a filters panel. The team uses dropdowns — and nothing in the documentation says which control a filter takes, so the check had nothing to hold the page to and said nothing. The prototype reached review teaching a control nobody had chosen.

Now the body is read against what the documentation says it holds:

- **The documentation describes the body, and the page put something else in it.** Named as this prototype's choice, so a reviewer knows it was not decided.
- **The documentation never says what the body holds.** Said once for the template, listing what went into it — not once for every component.

```
FiltersPanel's documentation says what its body holds and never names RadioGroup:
it is this prototype's choice. Keep it and put the question to the team, or use
what the documentation names
```

A **warning**, never an error. What the page does may well be right; what is wrong is that nobody decided it. Said once per template, with a long body counted rather than listed. With no documentation read at all, nothing is held to a body — a page questioned because nothing was loaded would be worse than silence.

### A pointer nobody can follow is not documentation

A page whose whole documentation reads *"See the Filters family spec"* — where there is no Filters spec — counts as **documented** to every check that asks. It is not: nobody can follow it.

So a page whose documentation is only such a pointer becomes an open question instead, reaching whoever makes a page the same way the intent layer's own questions do:

```
Orders: its documentation is only a pointer to Filters, and there is no Filters
to read: nothing says what this page is for or what goes on it. What should it say?
```

A page that says anything of its own is documented, however thin — only a pointer and nothing else counts as none.

### A part you build by hand again and again

Every prototype keeps what your system had nothing for, in `.design-system-engine-out/prototypes/gaps.json`. One prototype's gap is its own business. The same part built by hand in four prototypes is your system asking for a component.

It could not tell you that, because needs were counted on their exact words — and you write the need in your own words every time. "A top bar", "the bar at the top", "top bars": three needs, each seen once, and the thing worth knowing stayed invisible however many prototypes built it.

Now the needs are gathered by what they say:

```
🧱 BUILT BY HAND AGAIN  2 part(s) the system had nothing for in more than one prototype:
   a top bar — built by hand in 3 prototypes: Orders, Settings, Billing; closest in the system: pageHeader
      also written as: the bar at the top
   empty states — built by hand in 3 prototypes: Orders, Profile, Billing
      also written as: an empty state
   Each is the design team's to decide: a component of its own, an option on one that exists, or left as it is.
```

You are told this wherever you are already being shown what your system lacks: after a prototype is drawn, under **--flow** when you look at the whole journey, and in the report that turns Figma screens into starting points. The same lines are in `gaps.json` under `repeated`, so you can read it without running anything.

**It builds nothing.** It does not create a component, name one, or write anything into your system — it counts, and hands you the count. Whether your system grows a component is yours to decide, as everything on that list already is.

**A rewording, never a renaming.** "A top bar" and "the bar at the top" are gathered: the words about the part are the same two. "A top bar" and "page header bar" are not, because *header* and *page* are things one says of the part and the other does not. Reading those as one would take a guess, and a wrong guess tells you a part repeats when it does not — the one mistake this must not make. Every wording gathered is shown under **also written as**, so you can see what was grouped and say it was grouped wrongly.

Two prototypes is the least that counts as again: one is the prototype that needed it, and that gap is already on your list.

### A gap reaches the team by itself

A prototype finds what your system does not have — a component it lacks, an option, a token. Those used to sit in a file and a chat, and someone had to remember to carry them to the people who decide. On the run this came from, they were only written up after being asked for twice.

Now the check drafts them itself, on the page each one belongs to:

```
3 gaps drafted for the team, on 2 pages:
   Button - Options: 1
   System - When to use: 2
   Written here only. They reach the team's drafts with --commit:
   the intent layer is theirs, not the engine's.
```

**Each gap goes where it would be answered.** One naming a component of your system goes on that component's page, under the section that would answer it (an option under Options, a token under Tokens). One naming nothing your system has is the System page's — it is a thing your system does not have yet. A page is never guessed from the words of the need: only a component name your system actually has counts.

**Nothing is sent until you ask.** The intent layer is your repository. The drafts are written locally and reach the team's Drafts to review with `--commit` — the same gate `--draft` has always used.

Each line says what was needed, what the prototype did meanwhile, and which prototype asked, so whoever reads it can go and look.

### A preview to review it in

The route writes a prototype in your product's own code and checks it — and used to leave nowhere to look at it. On the run this came from, the agent built a viewer by hand, and reviewing the page in it is where most of what the check missed was found. Every team would otherwise build that same thing.

```
rms-design-system-engine --prototype prototypes/settings.vue --preview
```

It is **the page the check measured**, served by your project's own build — not a second rendering that might differ. Each gap is outlined where it sits and labelled with what is needed, so a need the system does not meet is visible rather than buried in a list:

```
Preview: http://localhost:5173/…
   2 gaps are drawn on it where they sit: each is a need the system does not meet.
```

Only when you ask for it. A server nobody wants is a server nobody closes; Ctrl-C ends it.

### Icons are held to the ones your code has

A prototype uses your code's icons, never Figma's. An icon that exists only in the Figma library — or one an agent invented from a name it saw there — renders as **nothing** in the product: a blank where a control should be, on a page that otherwise looks finished.

So every icon a page passes is held against the symbols your code actually defines, and one it does not have is an error, with the nearest name your code does have:

```
Button icon="searc": the code has no such icon, so it draws nothing (its nearest is "icon-search")
```

The name is compared bare, so `chevron-down` and `icon-chevron-down` are the same icon however your project writes it.

Two things it deliberately does not do. A value the page decides at runtime is left alone — the check cannot know what the data holds, and guessing would be worse than silence. And a project whose icon sources it could not read says nothing at all, rather than calling every icon on the page missing.

### Lessons: a correction becomes a guard

When you correct what an AI made, the correction is usually said once, in a chat, and lost. The next agent makes the same mistake. A lesson keeps it.

**Keep one.** [Tell Claude](features.md#prototype-with-your-real-components) what was wrong and why, or run `rms-design-system-engine --lesson "<what was wrong>" --why "<your reason>"` (add `--component <name>` when it is about one component).

- It is kept in `design-system-engine-lessons.json`, beside your other decisions, with who said it and when. Commit it.
- Why is required. The AI asks you for it and never writes one for you.
- The same lesson told again is not a second lesson: it is the first one coming back.

**Each lesson is proposed in the strongest form that holds it.** The engine says which, and where a yes writes it:

| Form | When | Where a yes writes it |
|---|---|---|
| A check | The engine can measure it: a component inside another, a prop combination, a value written by hand, an import with what replaces it | The authored contract (`neverCombineWith`, `onlyInside`, `useFor`, or its `guards`), or `imports` in `ds-config.json`. The edit check holds it from the next edit |
| A step agents read | It is about how the agent works, such as asking before adding a token | Said to the agent with every request in Claude Code, and in the engine's section of `AGENTS.md` and the other instruction files that have it |
| A rule for your guidelines | Anything else | One sentence a reviewer can check, drafted on the component's page or the System page of your intent layer, for your team to approve |

Answer with `--lesson-answer <id> yes` or `no`. `--rule "<sentence>"` gives a step or a rule in your own words. Only your answer writes anything: the hooks ask you first.

**Each one says where it holds.** A rule with no place is followed where it should not be. So a yes needs two things, in your words:

- **Where it holds** (`--where`, more than once for more places): a component, inside another component, a width ("below 600px"), a theme, a file or folder, a screen, a product, or `everywhere`. A lesson starts where it was said, so one about a component already has its place.
- **The nearest case where it must not** (`--except`). A yes without it is refused, and the engine says what is missing.

The edit check holds a guard only in its place, and leaves its exceptions. Where a place is something the code cannot show ("when a person is in a hurry"), the finding says to check the place first.

- **Tried before you answer.** A guard is run on the screens and prototypes already built, and the proposal lists what it would have flagged.
- **Two that disagree are caught.** A lesson that asks the opposite of one already kept for the same place, or of a decision, is not written. Both are shown side by side with who and when, and you choose: keep the new one (`--instead-of <id>`), keep the one kept, narrow one, or join them into one rule (`--join <id> --rule "<both>"`). A check the engine turns on by itself follows the same rule and stays a question.
- **A one-off guards nothing.** `--lesson-answer <id> no --one-off` keeps it as the exception it was.
- **A step for one place stays there.** Every agent is given it once the same case comes back, or when you widen it.
- **Change its place later.** `--lesson-place <id> --where "<place>" --except "<case>"`. A new exception is added to the ones it has.
- **Retired, never lost.** A lesson nothing matched for 180 days is offered for retirement. `--retire <id>` takes it out of use and keeps it, and `--retire <id> no` keeps it on. When the case of a retired one comes back, it is offered for a second look.

**Write where a component goes yourself.** A composition rule needs no lesson first. In `contract.authored.json`, under the component:

- `"neverCombineWith": ["Card"]`: it is never put inside a Card.
- `"onlyInside": ["Toolbar"]`: it goes only inside a Toolbar. Every component around it counts, so a search bar in a row of a toolbar is inside the toolbar.

The edit check holds both from the next edit, in the hooks, `--edit-check` and a prototype's check. A component placed in a file of its own that is only ever used inside the right one is the one case it cannot see: mark that finding wrong.

How two components sit together (their order, what goes between them, which are never neighbours) is [read from your pages](documentation.md#how-two-components-sit-together) and held once you say yes.

**Write which component serves a purpose.** Under the component that serves it:

- `"useFor": [{ "purpose": "list", "on": "Report", "instead": ["List"] }]` under `Table`: a list on a Report page is a Table. A `<ul>`, an element with `role="list"` or the system's own `List` there is a finding that names Table.
- `"useFor": ["read-only value"]` under `StaticText`: a value nobody can edit is a StaticText. Any element or component marked read-only (`readonly`, `:readonly="true"`, `[readonly]="true"`, `readOnly={true}`, `aria-readonly="true"`) is a finding. A disabled field is not one, since it can be edited at another moment.

What each part means:

- `purpose`: one the engine reads from the markup: `list`, `read-only value`, and every purpose the check for [components built from scratch](audit.md#components-built-from-scratch) reads (`table`, `search field`, `tabs`, `dialog`, `switch`, `menu`, `choice from a list`, `group of options`, `progress bar`, `tooltip`, `pagination`, `breadcrumb`, `disclosure`). Another word is left out, never guessed.
- `on` (optional): the kind of page the rule is for. It holds on a page whose path has that word as a folder or file name, or that uses a component whose name starts with it (`ReportTemplate`).
- `instead` (optional): the system's own components the rule replaces for that purpose.

Where a team names a component for a purpose, its rule answers that purpose: the engine's own guess by name stands back. Each finding says the rule, and the page's error is to use the named component, or to mark the finding wrong where the rule does not hold.

- Each proposal shows what it rests on: the screens, files or edits it was seen in, and when.
- It also shows where a yes would write it: a check, a step in the agent rules, or a rule for your guidelines.
- A proposal with no recorded cases can't be approved yet. The engine says what is missing.
- When you say no, you can also say what would change your mind with `--would-accept more`, `new` or `narrower`: more cases, a new kind of case, or a narrower wording (given with `--rule`).
- The proposal then waits until that is there, and comes back telling you what changed since your no.
- A no with nothing added is final, and the same proposal is not made again.

**Where corrections come from.**

- **What you say.** Any correction, recorded as above.
- **A line you changed.** The hook remembers the lines an AI writes. A line that is gone without an AI edit taking it was changed by a person. `--lessons` lists it, with what it reads now, and `--lesson --edit <n> --why "<reason>"` makes it a lesson. It is never one until you give why, and `--unlesson --edit <n>` takes it off the list when it was no correction. A file rewritten or reformatted as a whole is not read as corrections.
- **A finding marked wrong.** A [finding you mark wrong](audit.md#when-a-check-is-wrong), a page review's among them, is a correction of the engine. Its guard is already written: the case its check must pass.

**Findings that repeat become proposed rules.** The same page-review finding on three prototypes from Figma, the same decision [a model judged](#a-model-judges-each-screen-when-you-ask) broken on three screens, or the same edit-check finding in three edits, is proposed as one sentence (`R-page-primary`, `R-judge-primary`, `R-edit-colour`):

- A page review's becomes a rule for your guidelines, such as "Each screen has one primary action in view".
- A model's judgment becomes one too, such as "A destructive action never looks more prominent than the main decision".
- An edit check's becomes a step agents read, such as "Write every colour as one of the system's colour tokens". The check already catches it; the step tells the agent before it writes.
- Only decisions that should be the same every time are named. A judgement, such as which section of a page matters most, never is.
- A finding that stays on one screen is counted once. Fixed and made again, it counts again.

**A lesson that comes back is said.** When the same mistake is found again after its guard was written, `--lessons` and the run say so, with the guard that did not hold. A check that caught it held; the agent was still not told before it wrote.

**What keeps coming back, ranked.** `--lessons` also lists the faults seen more than once in the last month, most first: how many times, when each was last seen, and whether that is more or fewer than the month before. A fault first seen inside the window reads as new rather than rising, since there is nothing to compare it with.

**Proof that a guard holds.** For every lesson you turned into a guard, the run counts its fault before the guard was written and since. A guard with nothing after it held; one its fault walked straight past is listed with both counts and the date it was written, so a guard that never stopped anything no longer looks like one that did.

**Where you see them.**

- Every full run ends with one line: how many lessons hold and as what, what waits for your yes, and what came back.
- `--lessons` lists each lesson with what it became, the proposed rules and the changed lines. `--unlesson <id>` takes one back.
- The control center shows them with the decisions, on the Activity page and on each component's Activity, with what each became.
- Agents are told what a lesson ruled out, the same way they are told every other decision.

The page review reads each screen's structure. It also holds the rules you approved on [how two components sit together](documentation.md#how-two-components-sit-together). How a page looks, rather than how it is built, is judged only when you ask a model to (below), and a lesson about it is kept as a rule for your guidelines.

### A second reader for an agent's change, when you ask

The checks that give the same answer every time already run on each edit. A change can pass all of them and still be
wrong as a whole: it builds a table by hand where your catalog has one, or it does something near what was asked.
Only a reader of the whole diff, beside the request, sees that.

```bash
rms-design-system-engine --judge-change --request "Show the orders with their status"
```

- **A second model, with its own context.** Your own command (by default `claude -p`) runs as a process of its own,
  never the session that made the change, which would be marking its own work. It reads the diff (your branch
  against its base, else what is not committed), the request (`--request`, or `--request-file` with a pull request's
  description) and each component of your system with what it is for.
- **How far it reaches, first.** Before the model is asked, the change to the tokens is counted: how many brand and mode combinations it moves, and whether it adds a name, moves an inherited value or touches one variation's own ([How far a change to the tokens reaches](audit.md#how-far-a-change-to-the-tokens-reaches)).
- **Two answers, apart.** *It stayed inside the system*: the component made for each job, nothing rebuilt that the
  catalog has, tokens rather than values. *It did what was asked*: the whole of the request, and nothing it did not
  ask for. Each comes with its evidence from the diff and what to check.
- **Advice, never a gate.** It always exits 0, and neither answer passes or fails the change on its own.
  `--markdown <file>` writes it for the pull request.
- **Paid once.** It spends your model tokens, so it runs only when you ask, and the same change with the same request
  is never paid for twice.

### A model judges each screen, when you ask

The page review measures what it can: one main action, nothing destructive in front, no card in a card, headings in order. Some decisions can't be measured. Is this the right component for what the part does? Does one action really read first, as the screen is drawn? `--judge-pages` asks a model, and only when you run it.

**What the model gets, for each prototype from Figma.**

- Its screenshot. A picture kept beside the screen (`showroom/<Screen>.png`) is used as it is; otherwise it is taken from the built control center, at Figma's size, in the screen's brand and mode.
- Its code, as a short outline: each component and element, the props that decide how it looks, its words and its line.
- The components it uses, each with what your intent layer (or Figma's description) says it is for.
- Its brief, when one is known: `"brief"` in its `<Screen>.json`, or a `<Screen>.brief.md` beside it.

**What it judges.** A short, fixed list of named decisions, the same on every screen and every run:

| Decision | What holds |
|---|---|
| `component` | Each part uses the component made for what it does |
| `primary` | One action reads first; every other looks secondary |
| `destructive` | A destructive action never looks louder than the main decision |
| `layout` | The screen is arranged as its brief says. Not judged when the screen has no brief |

- `pageJudgment.decisions` in `ds-config.json` judges fewer of them. A name the engine doesn't know is said and left out.
- Anything not on the list is left unjudged, so pages keep room to differ.

**What comes back.** For each decision: holds, breaks or unclear, how much it matters (high, medium, low), what the model saw, and one sentence a reviewer can check on the screen.

- It is advisory. It never fails a run.
- The control center shows it on each prototype from Figma's own page, beside the page review, headed "Judged by a model".
- The run ends with one line: what broke, and what it cost. Each full run repeats the last judgment's line, with what it cost then. Nothing is asked again.
- A decision judged broken on three screens becomes a [proposed rule](#lessons-a-correction-becomes-a-guard), like the page review's.

**What it costs.** It spends your model tokens: one request per screen, through your own command.

- The default is `claude -p`, allowed to read only the screenshot, with its answer and its price printed as JSON. `pageJudgment.cmd` changes it: any command that reads the prompt on stdin and prints the answer. A command that doesn't print a price is said to.
- Each answer is kept by the screenshot's hash and the rubric's (the decisions asked, their words and the brief). A screen that didn't change is never paid for twice; change the screen, the brief or the decisions, and it is asked again.
- Everything stays in the engine's own folder: `.design-system-engine-out/page-judgment.json` (the last run), `page-judgment-cache.json` and the screenshots it took.

### Does your guidance help your AI tools?

`node lib/eval-run.mjs --levels bare,steering,parity` runs the same generation tasks three ways, with the prompt alone, with your own instruction files (`AGENTS.md`, `CLAUDE.md`, rules), and with what this skill writes for agents (`contracts/llms.txt`). Each is scored by the same checks, design-system tokens and classes and accessibility, so you see what each kind of guidance adds or costs.

- **Finding the component is part of the test.** A case names the component it expects (`"component": "chip"`), and the agent never sees it. A result that builds its own instead fails. A prompt that names a component is flagged before the run.
- **A web component is held to its own component.** Where the system's components are used by tag, the evaluation, the edit check and `--check-ui` read each tag with the options of the component it names. A tag the system does not have, an option that component does not take and a value that option does not take are each a finding, even when another component takes them. A plain `<button>` never counts as the system's button, and a component a script makes (`createElement`) counts as used. A value only the running code knows is left alone.
- **Type checks.** When results are `.tsx` or `.jsx` and a TypeScript compiler is at hand, each one is type-checked against your components' props (`"evals": { "compile": false }` turns it off).
- **What it needs.** Your own generate command in `ds-config.json` (`evals.generate.cmd`). It spends your model tokens and never gates the repo. With `--ci` it fails when a run is worse than the last one.

### Is your guidance ready for agents?

`rms-design-system-engine --guidance-rating` rates the guidelines files and Figma's descriptions for what an agent can take from each component, and writes `.design-system-engine-out/guidance-rating.json`.

- **Per component.** Ready, partial or thin, from its own section (headed with its exact name), what it is, when to use it and when not, its role, an example, and its properties named as Figma names them.
- **Stale names.** A name in backticks that is no token, property or component of the system is listed to rename or take out.
- **The extraction test.** `--extract` asks a model, through `guidelines.extract.cmd` (`claude -p` by default), the options of each property from the guidance alone, and scores the answers. It uses your model tokens.
- **The guidance evaluation.** `guidelines` is a level of `eval-run.mjs --levels`, so you see whether agents build better with your guidelines.
- **In the control center.** Each component's rating sits in its Documentation area.

### What a prototype is checked for

Each of these runs on a prototype, a page or an edit an agent makes, gives the same answer every time, and is tested with a mistake planted on purpose.

- An edit that writes a media query with a width none of the theme's breakpoints holds.
- An edit that declares a CSS variable which comes back to itself through var(), with the theme's own.
- An edit that adds a comment switching a check off, such as eslint-disable or @ts-ignore.
- An edit that imports from the library the system replaced or reaches inside the system past its exports.
- An edit that adds markup the static accessibility rules fail, such as an image with no alt.
- An edit that puts a component inside one the system says it must never go in.
- An edit that adds a class rule nearly copying a system component instead of using it.
- An edit that writes by hand a focus trap, an outside-click dismissal, a placement or arrow keys that an installed library gives.
- An edit that builds by hand what a system component is for, such as a table of divs or a search field of its own.
- An edit that builds or shows something with another component than the one the team's rule names for that purpose.
- An edit that puts a text colour on a surface it was not made for.
- An edit that formats a date, number or price by hand where the system keeps formats per market.
- An edit that writes what a lesson or a team rule held as a guard rules out.
- An edit that styles a hover, press, focus or disabled state without the state token the system has for it.
- An edit that writes a colour by hand where a token holds that value.
- An edit that writes a colour no token of the system holds, as hex, a colour function or a name.
- An edit that takes up a token the team keeps out of new work is answered with the token to use instead.
- An edit that uses a CSS variable declared nowhere.
- An edit that writes a web component's tag a letter or two off one of the system's.
- An edit that writes a system component's prop under a name the code does not use.
- An edit that writes a prop, or a value of one, the code marks as on its way out is answered with what replaces it.
- An edit that gives a system component's prop a value it does not take.
- An edit that writes a Tailwind arbitrary value outside the theme.
- An edit that declares a new token with a value of its own Figma has no variable for.
- An edit that writes a spacing, radius or font size by hand where the theme has sizes of that kind.
- An edit that styles a plain element by hand as one of the system's declared primitives.
- An edit that adds a token the theme did not declare, held for a person to sign it off.
- An edit that gives a component an option its contract does not have, held for a person to sign it off.
- An edit that adds a new component where the system keeps its components, held for a sign-off beside the components that overlap it and the states its kind owes.
- An edit that changes the value of a token the theme already declares, held for a sign-off.
- A sign-off by the same agent session that made the change is refused.
- A sign-off that gives an agent's name where a person's name goes is refused.
- A sign-off by the same person who made the change is refused.
- A sign-off that names no reviewer at all is refused.
- The guard denies an agent's edit that changes a shared token's value and records it as held.
- The guard denies an edit that brings a colour into the theme that no token or Figma variable holds.
- The guard denies an edit that adds a token, a component option or a new component until a named person signs it off.
- The guard denies a hand edit of a Figma snapshot, which would fake a refresh.
- The guard denies a shell command that writes over a Figma snapshot.
- The guard asks before an agent edits ds-config.json, the project's parity setup.
- The guard asks before a shell command writes ds-config.json.
- The guard denies a hand edit of the record of what it held for a sign-off.
- The guard denies a hand edit of the record of who signed off what.
- The guard denies a shell command that writes the engine's sign-off records.
- The guard asks before an agent edits the accepted debt the person never asked to accept.
- The guard denies an edit of the record of what Figma and the code last agreed on.
- The guard asks before an agent edits the differences the team kept on purpose.
- The guard asks before an agent edits the record of what a person checked by hand.
- The guard asks before an agent edits the record of what people corrected.
- The guard asks before an agent edits the grades a reviewer gave.
- The guard asks before an agent edits the map of names and exceptions that can hide a finding.
- The guard asks before an agent edits the authored contract's bindings that can make a prop pass.
- The guard asks before an agent changes an approved reference picture.
- The guard holds a code edit while the request asks for what a team rule rules out and the person has not chosen a way.
- The guard holds a UI edit that places a system component the session never read the contract, guidance or catalog answer of.
- The guard holds a UI edit written from a picture of a Figma design whose data never arrived, with the call that reads it.
- A component in the design read that has a Code Connect file whose example Figma did not send is named.
- The guard holds a UI edit to a component or screen the request did not name, or one an earlier message of the session ruled out.
- The guard asks before the engine accepts debt the person did not ask to accept.
- The guard asks before a sign-off is recorded that the person did not give.
- The guard asks before a difference is kept that the person did not say to keep.
- The guard asks before a check is marked done by hand that the person did not say they made.
- The guard asks before a grade is recorded that the person did not give.
- The guard asks before a lesson is answered that the person did not answer.
- The guard asks before the engine's rules are written into an instruction file without a yes.
- A plan that places a component the catalog does not have is refused.
- A plan with a part that names no component at all is refused.
- A plan that gives a component a prop it does not have is refused.
- A plan that writes a part's id, children or component inside its props is refused.
- A plan that gives a component a prop, or a value of one, on its way out is answered with what replaces it.
- A plan that gives an enum prop a value that is not one of its options is refused.
- A plan that gives a boolean prop something other than true or false is refused.
- A plan that uses a retired component is told what replaces it.
- A plan that uses the same part id twice is refused.
- A flat plan whose root names no part in it is refused.
- A plan sent as A2UI messages with no part whose id is root is refused.
- A plan whose part lists a child that does not exist is refused.
- A plan that puts one part under two parents is refused.
- A plan with a part inside itself through its own children is refused.
- A plan with a part attached to nothing in the tree is warned about.
- A plan that puts a component inside one it must never combine with is refused.
- A plan that puts a component inside one the system never puts it in is warned about.
- A plan that uses a component whose card the agent never read is warned about.
- A page whose padding, section gap, width or alignment differs from the other pages of the product.
- A page heading set in another text style than the other pages use.
- Body text or section headings set in another text style than the other pages use.
- A page that puts or lines up its actions differently from the other pages.
- A page missing the bar or panel every other page of the product is framed by.
- An action called one thing here and another on the other pages, such as Submit where they say Save.
- An action made with another component than the other pages use for it.
- A need the system lacks answered another way than the other pages answer it.
- A flow that does not hold: a page not drawn, a step with no page or two steps that do not link.
- A prototype that owes an empty, error or loading state and neither draws it nor says why not.
- A page in code that shows a list and nothing for when it has no items.
- A page in code that takes input and shows no error at the field.
- A page in code that loads its data and shows nothing while it waits.
- A rebuilt page that lost a link, field, handler, test id or looked-up part of the page it came from.
- A page that gives a component a prop it does not have, or leaves out a required one.
- A page that listens to an event the component never emits.
- A page that binds two ways to a value the component does not hold.
- A page that fills a slot the component does not have.
- A page that imports a name its file does not give, so nothing on it would draw.
- A page written in a file the check cannot read as Vue, Svelte, JSX or HTML.
- A2UI messages that say another protocol version than the one the team declared.
- A declared A2UI version the engine writes no catalog for, said and never rounded.
- An A2UI setting in ds-config.json that names no version.
- A component or property whose name A2UI cannot carry, left out of the catalog and said.
- A card or tile placed inside another card, a box drawn in a box.
- More than one main action in view on a page.
- A destructive action styled as the main action of the page.
- A dialog opened over another dialog.
- A dialog with more than one main action in it.
- A dialog whose destructive main action is styled like any other action.
- A heading outline with two main headings, a skipped level or a first heading too deep.
- A field labelled only by its placeholder, which goes once someone types.
- Several alerts or banners competing for attention on one page.
- A place to give a file that nothing on the page hears.
- An action written off for good, with nothing that turns it on.
- Two components in an order, or side by side, in a way a rule the team approved rules out.
- Three or more sections and no heading to lead them, every part at one weight.
- A page element or imported component that is not one of the system's components.
- A prop given a value that is not one of its options, or a boolean written as text.
- A gap marked on the page that names no need, or one the system has a component for.
- A style of the page's own or an element its script makes, whether written in the page, set by its script or brought by a style sheet it links: anything but arranging parts with the system's own spaces, widths and text styles.
- A list or object prop given fields the component does not take, or missing ones every use gives.
- A component that emits a new value of its own prop used with neither the value nor its event bound.
- A page that breaks what the documentation says, such as more of a component than the guidelines allow.
- An icon the page names that the code does not have, so it draws nothing.
- A component whose least or most width in the design differs from what its code gives.
- A behaviour such as filtering or sorting wired on a component when no rule describes it.
- A part of the drawn page whose size or colour comes from a variable none of the system's stylesheets declares.
- A component or a script that throws as the page draws, which leaves a part of it missing or empty.
- The parts of a column that do not start on one line.
- One arrangement whose parts are spaced by different amounts.
- Two parts of one of the engine's arrangements with no space between them, or a field on a page in code with none before what follows it.
- A page in the product's own code with no heading on it when it is drawn.
- A drawn page that uses more than four different spaces between parts.
- More than one part styled as the primary action in view on the drawn page.
- A main heading that is not the largest text, or a heading that looks like body text.
- Words or a field of a page in code against the window's edge, on the widest screen or the narrowest.
- A field of a page in code stretched past 800px.
- A whole page of code on one side of a wide screen.
- Cards side by side that end at different heights.
- Amounts in a table column that do not line up.
- Names and the words that explain them looking the same.
- Headings inside a page as large as its title.
- A message narrower than the parts under it.
- A list that starts under the first screen on a phone.
- A part coloured by a token that has no value outside a theme.
- Words with a tag drawn right against them.
- The lines of a wrapped text drawn into one another.
- A tag stretched across its column.
- Several heavy buttons on one page.
- A table with empty room where columns were.
- A bar drawn against the words that name it.
- A message drawn dark on a light page.
- The same words said twice, one close under the other.
- Groups with no room between them.
- A page title that starts left of everything under it.
- A long page a phone wide on a wide screen.
- Names as near the item before them as their own.
- Boxes that stop short of the line above them.
- What a table row holds touching the row's lines.
- A side panel that starts below the top with nothing above it.
- A state's page that draws the same as the page it is made from.
- A message that stops short of the cards under it.
- A control drawn in the browser's own look.
- The same bordered button repeated on item after item.
- Several buttons that all say one bare word.
- Words and links among the shapes of what is still loading.
- Column titles over a table with no rows.
- Table rows on a phone so tall that few are seen at once.
- A card whose title is as large as its figure.
- A product's shell with an empty top bar or a navigation of words alone.
- Columns of a page's table out of sight, on the widest screen or the narrowest.
- A line of body text longer than about 90 characters.
- A drawn page whose width, padding or section spacing differs from its designed screen.
- A part drawn further from what comes before it, or out of line with it, than on the designed screen.
- A text drawn at another size than the same text on the designed screen.
- A component drawn at another height or width than its instance on the designed screen.
- A part that runs past the edge of the screen at one of the widths tried.
- A text cut off or ended with an ellipsis by the box that holds it.
- A text that runs out of the component that holds it.
- A control whose label breaks onto two lines.
- Two groups of choices one under the other where both would fit on one row.
- A word broken in its middle, where the box it is in is narrower than the word.
- A control smaller than 24 by 24 pixels to tap on a phone, with another too close beside it.
- A part that is meant to open an overlay and opens nothing when clicked.
- An overlay that opens without the focus inside it.
- An overlay that does not close when Escape is pressed.
- An overlay that closes without giving the focus back to what opened it.
- A field on the drawn page whose panel breaks as it opens.
- A text field on the drawn page that takes no typing.
- A toggle that does not turn on and off when it is clicked.
- A disclosure control that does not show and hide the part it controls.
- A control that changes nothing on the page when it is clicked.

## Turn Figma into code

A system that exists only in Figma, built in code piece by piece, each piece checked against Figma once it exists.

### What it does with no code yet

- **Says what to build, in order.** Your tokens first, then each component after the ones it holds. Something still to build is never a failure.
- **Gives the exact lines.** Each component's build sheet names its class, its sizes and variables, the selector of each state and option, its role and its props, as the checks will read them.
- **Writes the starting files, when you ask.** Each component as a file and a stylesheet of its own, written from those exact lines, and handed back as a patch for you to apply.

### What a starting file holds

- **Its element and its props.** A button is a real `<button>`, and its props are named as Figma names them.
- **Every rule of its build sheet.** Its sizes, spacing and colours as your variables, a class for each option that changes its look, and its own height where an option changes it.
- **What is still yours.** What Figma does not say exactly, such as what a state is wired to or a focus ring the design does not draw, is listed at the top of the file, never made up.

- **The Angular, Lit or plain Web Components way.** In a project with Angular or Lit installed, or one whose `ds-config.json` says `"framework": "web component"`, each component is written in that framework's own words, with its styles inside the file as that framework keeps them.
  - **Angular:** a standalone component with its selector, an `@Input` for each prop, and its template bound with `[class]`, `[disabled]` and `{{ }}`.
  - **Lit:** a `LitElement` with its properties and their defaults, and its `html` template bound with `${this.…}` and `?disabled`.
  - **A plain custom element:** an element that draws into its own shadow root, each prop an attribute it watches, and everything it writes escaped.
  - **Your names.** The file, the class and the tag are named as your own components are (`acme-chip.component.ts`, `AcmeChipComponent`, the `acme-` prefix your tags share). A tag with no dash, which a custom element cannot have, is listed as yours to name.
- **The shadcn/ui way, in a shadcn/ui project.** Each component is a `.tsx` in the ui folder `components.json` names, its options a `cva` call, joined with `cn()` from your utils alias, its root named by `data-slot`, and `asChild` through Radix's `Slot` when your project has it. A state Figma draws on the element (Disabled) is Tailwind's prefix for it (`disabled:`), and each value is written as the utility that reads its variable (`px-(--space-m)`), never as a value in brackets.

### A screen checked before it is built

A link to a screen in Figma says what it looks like, not whether it can be built from. Ask about it, or ask to build it, and the engine answers that first:

```bash
rms-design-system-engine --screen-ready "<link to the screen>"
```

- **A plain answer.** Yes, yes once a few things are settled, or not as one frame.
- **How much it takes.** About how much of an agent's context the whole frame fills. When it does not fit in one answer, the smaller frames to give the agent instead, each with its link.
- **What to settle in Figma.** The layers, values and parts an agent would have to guess, each with a link to the layer.
- **What your contracts say.** The states the screen does not draw, the keys and the role of each component in it, taken from that component's contract.
- **What nothing says.** Long text, an empty list, loading and errors, as questions for the designer. The engine never answers them for you.
- **What it could not read.** A component with no contract is listed as not read, never passed.

It only reads. With Figma's tools connected it writes a read-only script for them and then reads the answer. A project with no setup gets the same check, without the contracts.

The size is an estimate from the number of layers, measured on real frames. It takes Claude Code's limit for one answer, or the one in `MAX_MCP_OUTPUT_TOKENS`.

### What a screen is checked for

- A frame too large for an agent to read in one answer is named, with the smaller frames that fit.
- A copy detached from its component is named, since an agent cannot tell which component it is.
- A layer with the name Figma gave it is named, since it says nothing of what it is.
- A colour, size or text style with no variable or style behind it is named.
- Parts placed by hand are named, since nothing says how they stretch and wrap.

### What it never does

- **Write into your code.** The files come back as a patch, and a file you already have is left out.
- **Choose for you.** What your components are written in, and where they go, come from your project or are asked.

The full options are in [the reference](../reference/usage.md) (*Build mode*, `--scaffold`).

## Turn code into Figma

A component that exists only in your code, drawn into Figma from what the engine reads of it.

### What it reads

- **Its props.** Each prop with options becomes a variant axis with the same options.
- **Its parts.** Each part becomes a layer, in the order your markup writes them: another of your components becomes an instance of it, a part that writes a prop's words becomes a text layer, anything else a frame.
- **What each prop drives.** A part a prop shows or hides becomes a boolean property on that layer, and a prop whose words a part writes becomes a text property.
- **Its look.** Its own base rule's background, padding, gap, border and corners, each bound to the variable it is written with. A hover's or an option's value belongs to that variant, so it is not the component's own.
- **What it is for.** Its own comment becomes its description in Figma.

### What it never does

- **Make up a value.** A size written by hand, a part's text with no text style of your system's, or a nested component Figma doesn't have is a question for you, never a guess.
- **Write without you.** It goes through the same path as a component described in words: the spec is checked against your system, held for someone to sign it off, and built in Figma only through the script you say yes to.

### A template or a pattern too

Give it a file instead of a component name, and it draws that page as a Figma frame made of your components.

- **Its layout.** Each element that holds others becomes a frame, laid out in the direction its own style sets.
- **Your components.** Each one the page uses becomes an instance of it, found through what the file itself imports.
- **Its texts.** Each one is set in the text style its class uses.
- **Its spacing.** Each gap, padding, background and corner is bound to the variable it is written with.
- **A frame, not a component.** It takes no variants. A component the page uses that Figma doesn't have is a question.

### The system's tokens

A system with no Figma at all starts from its tokens. `rms-design-system-engine --build-library` reads the custom properties your own stylesheets declare and shows what each becomes, before anything is written:

- **Variables.** A collection for each kind (colour, spacing, corners, type, motion) and a mode for each theme your code sets. A token that points at another stays pointing at it. Each variable says where it applies and carries the code's own name, so Dev Mode shows `var(--color-primary)`.
- **Text styles.** One for each class that sets only type, or for each step of your type scale when there are no such classes.
- **Effect styles.** One for each shadow, its colour bound to the variable it is written with.
- **What needs you.** A font your code leaves to the computer, or a value a theme never gives, is a question. A size that depends on where it is used (`%`, `em`, `vw`) or a gradient is listed, since a Figma variable holds neither.

It is one script, or several when the system is large, run in an empty Figma file once you say yes. Run it again after a change and it writes only what your code changed. Each write has its way back. It never removes a variable your code no longer has.

The full options are in [the reference](../reference/usage.md) (`--spec-from-code`).

## Build from your documentation

Your whole library built from your written docs alone, in Figma and in code, the same every time. What it promises is on the [features page](features.md#build-from-your-documentation).

### What it reads

The system as the engine writes it down, read back as the source:

- **The DSDS view** (`contracts/dsds/system.dsds.json`) and every file it points at.
- **The tokens** in the W3C format, each value from the file its entry points at, in every theme.
- **Each component's contract**: its variants and properties, its anatomy (padding, gap, corners, height, text style) and what each variant paints with.

Nothing else goes in: no model, and no AI credit spent.

### What it builds in Figma

One plugin script, run only once you say yes:

- **Variables**: a collection for each kind (colour, size, number), a mode for each theme, and each value or the variable it points at.
- **Text styles**: their size and line height.
- **Components**: each on a page of its own name, a variant for each combination of its options, its text properties driving its text, and its frame bound to the variables its contract names.

Each piece is found by its name. Run it again and it changes only what your docs changed, and nothing when nothing did. Each write records what it replaces, so it has a way back.

Each component's documentation is drawn beside it afterwards, by the same step as for any system (`--figma-specs`), once the engine has read the file again.

### What it writes in code

- **The tokens** as custom properties, one block a mode, where the code has none yet.
- **Each component** the code does not have yet, written the way your own components are (the same writer as a spec's).

It is all one patch you apply with `git apply`. A file the code already has is compared, never written over. Each new component is read back with the code's own reader and held against your docs.

### What it is checked for

What it writes is checked against the documentation it was written from. Each gives the same answer every time and is tested with a mistake planted on purpose.

- A layer the docs describe has no part in the code written from them.
- A property or variant axis the docs describe has no prop in the code written from them.

### What it never does

- It never guesses what your docs do not say exactly. A font family, a part with no kind, a property that needs another component, the direction a component lays out: each is listed for a person.
- It never writes to Figma or the code without your yes.

The full options are in [the reference](../reference/usage.md) (`--build-library`).

## Generate in Figma from a prompt

You describe what you need, and the engine draws it in Figma from your system's own rules.

### Not only components

- **A component.** Started from the one it is most like ("a tag like the chip").
- **A pattern, a template or a page.** A frame made of your components, started from your own one it is like ("a template like settings").
- **A flow.** Its pages side by side, each made the way your system makes it.
- **A foundation.** A new variable beside the one it is like, pointing at one of your variables.

The kinds are your intent layer's own, so nothing new is invented to say what a thing is.

### Your rules for each kind

- **Read from your own.** What every one of your templates holds is a rule, and what most hold is a fix, the way the engine reads how you build components.
- **Asked, never assumed.** A new one that lacks what every one of yours holds is a question for you.
- **A box that is too small.** A layer that runs beyond a box of a fixed size is said, for you to decide: grow the box, or shorten the layer.
- **Asked, not built literally.** A bigger size copied from a smaller one is asked what it changes, a setting for a part the component lacks is asked which part, and a copy that changes nothing is asked what makes it different, where your rules allow no twins.

### Measured every time

- **A kept set of requests.** The same build and change requests run again whenever the builder or its guide changes, some in the builder's words and some in a person's own.
- **Separate counts, never one number.** Whether the script runs, whether what was asked is there, whether anything else changed, whether only your components and variables are used, and whether it made a layout fault.
- **Whether it makes sense.** A setting named for a part shows that part, and a bigger size is bigger, not only there.
- **Your rules.** Each result is held to how your system builds components, and it can run on your own library, its results kept on your computer.
- **Checked by a person, in Figma.** A sample is built in a Figma file, before and after, for someone to say whether the counts hold.

The full options are in [the reference](../reference/usage.md) (`--spec`).

## Generate in code from a prompt

The same spec Figma is built from, written as a component file the way your own components are.

### Not only components

A template, a pattern or a page is written too, its tags nested the way the spec nests them, and each part that is one of your components is written as its own tag.

### What it follows

- **Your construction rules.** Your framework, the folder and file name, how parts and options are named, and how props are written, all read from your own code.
- **Your framework, whichever it is.** Vue, React, Angular, Lit or plain Web Components, told from your own components, else from what your project installs, else from `framework` in `ds-config.json`. Build from your documentation writes with the same writer.
- **Your tokens.** Each value is the custom property your naming convention gives the variable.
- **Your text styles.** Each text is set the way your components set it, with your mixin or your class.
- **Your components.** A part that is another of your components is written as its own tag.

### What it never does

- **Change your code.** The file comes back as a patch for you to apply, never written straight into your project.
- **Skip the check.** What it wrote is read back with the code's own reader and held against the spec, so the two start out matching.

The full options are in [the reference](../reference/usage.md) (`--code-build`).

