# Collaboration

How the engine publishes the living control center and the playground, answers questions, and follows how products use your system. What each part promises, and what to ask for it, is on the [features page](features.md). All pages: [technical documentation](README.md).

**On this page**

- [Publish a living control center](#publish-a-living-control-center)
- [Try components in a playground](#try-components-in-a-playground)
- [Ask your system in plain language](#ask-your-system-in-plain-language)
- [Track adoption across your products](#track-adoption-across-your-products)

## Publish a living control center

[The control center](features.md#publish-a-living-control-center) is one page with every token and component, from what Figma and the code agree on, in `.design-system-engine-out/control-center/index.html`.

**[See an example](https://rafaelmatosdasilva.github.io/rms-design-system-engine-demo/)**, the RMS Design System's control center with two themes of its own, built by this engine from that design system and published by a repository of its own, rebuilt within ten minutes of every change, so it shows what the engine makes today.

- **One component at a time.** A page for one component checks it first, against Figma and for accessibility, then shows it and the components it nests, `control-center/modal.html`.
- **One link for the team.** Publishing writes the CI job that publishes it on every push, to GitHub Pages or GitLab Pages, so everyone opens the same page built from what is merged. A local run stays a preview.
- **It updates on its own.** The job builds again in three cases, so a change anywhere reaches the page:
  - On every push to the design system's default branch.
  - At once, when the intent layer's own repository says it changed. Publishing writes that repository's small job to `.design-system-engine-out/intent-layer-job.yml`, with the token to add once.
  - Every hour, when the intent layer, a store, the Figma file or the engine moved since the last build. An hour with nothing new stops in seconds. On GitLab, add the hourly schedule once (Build → Pipeline schedules).
- **A guide published to your team's store** updates by itself too. Publishing to the store also writes a job for the store's own project (`.design-system-engine-out/control-center-store-job.yml`), for teams whose code is in a repository they may only read, written for the store's own default branch, never one assumed to be `main`:
  - it builds from your company's profile, which says where the code, the intent layer, the stores and Figma are;
  - it runs every hour when something moved, and at once when the intent layer's job starts it;
  - it never runs on a push to the store, since the page it sends is one;
  - it sends the page with the project's own access token, and GitLab decides what that token may do.
  - **A token that may write but not read is refused, not guessed at.** Sending the page reads the project's files first: that is how the engine tells what is already there from what is new. A token your host lets commit but not read the repository (a fine-grained token without **Repository: Read**) stops the publish and says so, rather than sending every file as new and leaving the store between two builds.
- **Your own copy is rebuilt when you ask.** A round, the build that publishes, never starts by itself: no job is installed on your computer and nothing runs on a schedule. Ask for a round (`--auto`, or [in words](features.md#publish-a-living-control-center)) and it reads what moved since the last build - your design system's code, Figma, the intent layer, your team's stores and profile, the engine itself - and runs only the steps those feed, publishing to your team's store only a page that changed ([Rebuilt when you ask](#rebuilt-when-you-ask)).
- **The page on your computer keeps up with your git, the engine and the code.** After each commit and each pull, or at the end of a Claude Code turn once the engine or the code it reads moved, it is built again quickly and never published ([See a change in seconds](#see-a-change-in-seconds)).
- **Built in one place only.** The guide is built from your design system's own project, and published to your team's control center store. Never inside another store:
  - Asked to build or publish a guide inside one of your stores (your intent layer's repository, your snapshots'), the engine stops. It says what that folder keeps and where the guide is built, and builds nothing there.
  - Only if you mean it, `--here` builds it in that folder anyway. A pipeline is never stopped.
  - The README of each store that does not keep the guide says where it is, so a person or an agent working there opens the real one instead of building a copy that has none of your setup.
- **A job written before** builds only on a push to the system. Publishing says so when your intent layer lives elsewhere, and leaves your job as it is: take the new triggers from `--publish-control-center --print`.
- **Easy to host.** The page keeps its styles, code, fonts and data in an `assets` folder beside it, each file named by what it holds. To open it on your computer, download `index.html` and the `assets` folder. A host serves them once and a browser keeps them, so after a rebuild a visitor downloads only the page and its data, and the component panel opens from what is already there. It still opens from disk, double-clicked.
- **Read by machines too.** Every build writes the page's twin in text beside it, from the same data the page is drawn from: an index and one file per component ([Read by machines too](#read-by-machines-too)).
- **The first screen loads first.** What only a component's own page reads (its code, its whole changelog, its Code Connect, its Figma images) is a small file of its own in `assets`, loaded when that component opens. The Status page, the menu and the overview show without waiting for it.
- **Four more load when first used.**
  - The brands' embedded fonts, when a brand is chosen.
  - The drawings of the prototypes from Figma, when the Prototypes page or one of their cards is shown.
  - What the agents read of each intent layer page, when its row opens on the Documentation page.
  - Each product's own page, when someone opens it from the Products page.
  - An address that shows one at once (a brand already chosen, `#prototypes`, `#documentation`) loads it with the page.
- **A publish lands as one commit.** A store whose own CI deploys on every push never sees half a control center:
  - Through GitLab's API, every file (and every file removed) is one commit, however large. A merge request is one commit on its own branch too.
  - With your own git access (GitHub, or GitLab with no token), it is one commit, pushed once.
  - A folder store gets every file first and the marker last.
  - The marker is `publish-complete.json`, beside the page. It is there whenever the store holds one whole publish.
- **Parts only when GitLab refuses the size.** When GitLab turns the one commit down for its size (it answers 413 or 5xx, and the commit did not land), the publish goes in parts: its pictures first, then its data, then the page that links them.
  - The first part deletes `publish-complete.json` and the last writes it again, so a job that deploys on every push can wait for it (`test -f publish-complete.json || exit 0`).
  - Every part but the last says `[skip ci]`, which GitLab and GitHub both read, so a CI that knows nothing of the marker does not run on a half-published page either.
  - If someone else commits in between, the rest waits for the next round, and the run says how many parts landed.
- **The component panel downloads nothing twice.** The panel is the page again, in a frame. It takes the data the page around it already holds, so a host that sends no cache header costs no second download.
- **One template for every project.** Every project fills the same template (`templates/control-center.template.html`) with its own data, so an improvement there reaches every design system on its next run. A project can still use its own (`controlCenter.template` in `ds-config.json`).
- **The template comes in parts.** Its file is the page's frame; its styles and its script are parts of their own under `templates/control-center/` (`css/` and `js/`, one area of the page each, such as the Overview, the Tokens page or the Status page), joined in order when the page is built. A change is reviewed and tested one area at a time, and the page they make is the same. A project's own template can be one file, or use parts the same way (a line `/*@part …*/` in its styles, `//@part …` in its script).
- **Its pages in one table.** Every page of the control center is listed once, at the top of its script: its address, its name in the menu, its area and its order there, and when it is built. The parts that build a page name it by its address, and the menu is laid out from the table, so adding, moving or renaming a page is a change to that table alone.

### Rebuilt when you ask

Some teams have no CI runner, so no pipeline ever rebuilds their guide. A round on a person's own computer does it instead: `--auto` builds one now and stops. Nothing is installed and nothing runs on a schedule - a round happens because someone asked for one - and because it runs only what the change reached, asking costs a fraction of a whole build.

- **It runs only what the change feeds.** One table in `lib/auto-build.mjs` says which steps each source feeds:

  | What moved | What runs |
  |---|---|
  | The intent layer | The contracts and the design intent, then the control center, its check and the publish. No audit. |
  | The themes | The control center, its check and the publish |
  | The code, Figma, the snapshots, the team's decisions or the profile | The audit, then everything after it |
  | The engine | Everything, since its output may differ. Each step's own caches keep it short. |

- **It publishes only a page that changed.** With a control center store set, the published `built-from.json` keeps the page's fingerprint, so a build that made the same page sends only that record.
- **It tells a CI your git host cannot reach.** A CI on a company network often polls the store, because the git host may not send webhooks into that network, so a published page waits for the next poll. Your computer is inside that network, so the engine can call the CI itself once the write has landed. Name the links under the part's store, in `ds-config.json` or your team's profile:

  ```json
  "stores": { "controlCenter": { "write": "https://gitlab.acme.test/design/site",
                              "notify": { "url": "https://ci.acme.test/job/control-center/build", "authEnv": "ACME_CI_AUTH" } } }
  ```

  - `notify` is a link, `{ "url", "method", "authEnv" }` (`method` is `POST` unless you say `PUT` or `GET`), or a list of them. Any CI with a trigger link works: a remote build with a user's API token, a generic webhook. Every part's store takes one, not only the control center's.
  - **The credential stays in `.env`.** `authEnv` names its variable: `user:token` is sent as Basic, anything else as a Bearer token. Not set yet? The run says which variable to add and calls nothing.
  - **Only a write that landed.** A commit or a push on the branch, or a folder written. Never a merge request (nothing is on the branch until someone merges it), a store that already had the files, a refused write, or an `--offline` run.
  - **Never another token.** A variable the engine uses for something else (`GITLAB_TOKEN`, `GITLAB_WRITE_TOKEN`, `GITHUB_TOKEN`, `FIGMA_TOKEN`, a store's `tokenEnv`) is refused, so a profile can never send one of your tokens to a host it was not made for. Only `https` links are called (`http` only on `localhost`), and a link with a password in it is refused: put the password in `.env`.
  - **One line per link:** `🔔 Control center: told ci.acme.test/job/control-center/build (201)`. The line never shows the link's query or a credential. A CI that refuses, or does not answer in 10 seconds, gets a line of its own, and the write still counts.
- **Never from a branch of your own.** A checkout on another branch than its remote's default is built, never published.
- **A failed step is never published.** The round says where it failed, and the next round tries it again.
- **One round at a time.** A lock file stops a second round while one runs.
- **A round never waits for ever.** A step still running after 90 minutes (`controlCenter.stepMinutes`) is stopped with its browsers, and the log says so.
- **One line a round** in `.design-system-engine-out/watch.log`: what moved, what ran, how long, and whether it published.
- **A scheduler of your own.** `--auto` is one round and an exit code, so a cron entry or a CI job of your own can call it on whatever rhythm you choose. The engine never writes one for you.
- **Never two at once.** An audit, a build or a publish you start while a round runs waits for it to end first, so the two never write the same files or share the computer.
- **No token is stored.** Each step reads them from the project's `.env`, as every run does.
- **`--guide-status`** says whether the control center the team opens is behind what it is built from, and what this folder's last round did.

### See a change in seconds

A full build tries every component's accessibility in a browser, so it takes minutes on a large system. While you work, a quick build shows your change in seconds and keeps what the last full build found.

- **`--control-center --quick` builds the page for you to look at.** On a system of 174 components and 5 themes it took about 20 seconds, against 11 minutes for a full build.
- **What it keeps.** The accessibility saved by the last full build, and the prototypes from Figma as it last measured them. A component changed since is tried by the browser that opens the page.
- **What it leaves out.** No accessibility tried while building, no pictures of the guide's own pages, and nothing read from or sent to your team's stores.
- **One component, faster still.** Add `--component` with its name for a page of that component and the ones it nests. Its audit is not run first, as it is for a full build.
- **`--control-center --watch` builds again on each save.** It follows your project, the control center's template and the engine, and builds a moment after you save. Several files saved together make one build. Ctrl+C stops it.
- **Built again after each commit and each pull.** Once you have built the page here, your git builds it again quickly after a commit, a merge or a pull, and a rebase. Your copy stays as your git is, with no command of yours.
  - **Git never waits.** The build runs on its own and ends with the page. A commit goes ahead at once.
  - **Never unasked.** Nothing is built where no page was built yet, nothing on CI, and nothing with `"hooks": false`.
  - **One build at a time.** Several commits close together make one build, then one more for what came in meanwhile.
  - **What it printed** is in `.design-system-engine-out/control-center-rebuild.log`.
  - **It comes by itself.** A project set up with the engine's hooks gets these on its next run ([A commit warns, a push refuses](audit.md#a-commit-warns-a-push-refuses)).
- **Built again where there is no git too.** A project whose code the engine takes from GitLab, in a folder that is no git repository, has no commit to follow. There, the page is held to what it was built from: at the end of each Claude Code turn in the project, it is built again, quickly, when the engine updated or the code moved since.
  - **Once each.** The page says which engine and which code it was built from, so it is built again only when one of them changed.
  - **Never by an older engine.** With two engines on one computer, neither builds over the other's newer page.
  - **Still nothing in the background.** A turn of yours is what asks; no job and no schedule.
- **Built again when the engine updates.** Every page this computer built is built again, quickly, the moment the engine gets a new version: a merge pulled in, or its daily update. You do not need to open the project.
  - **Only the pages it left behind.** A page built by the new engine already, or with `"hooks": false` in its project, stays as it is.
  - **Its own list.** The engine keeps the folders where it built a page in `~/.claude/.rms-design-system-engine-pages.json`, on this computer only. A folder that is gone leaves the list. Pages built in a temporary folder, by a test or on CI are never on it.
  - **The installed engine only.** The engine's own git hook does it, and it is written only into the copy Claude Code runs, on `main`. A clone you develop the engine in never builds your pages.
  - **Your own scripts too.** A page you build with a script of your own, and not with the engine, is never on its list. Put the script, executable, in `~/.config/rms-engine/after-update.d/`, and it runs each time as well, with `RMS_ENGINE` set to the engine that moved on. The folder stays on your computer.
- **Never published.** A quick page carries a mark, and no store takes it. Build the full guide (`--control-center`) before you publish.
- **Its times are kept apart.** `--timing` says where the time went, and `timing.json` keeps them under `control-center --quick`, so they never replace the full build's.

### What changed since the last scan

The page is built from what the engine last read: Figma, the intent layer, the contracts and the code. When one of them has moved on since, the cards counted from it say so.

- **Out of date, on the card.** A card on Rules, Documentation or Accessibility counted from an out-of-date source keeps its colours but sinks into the page, with a dashed edge and faint hatching. Its top right says **Out of date**, beside the button that reads it again. In a narrow card the words go under its title, and in the narrowest only the button stays. Both always stay inside the card. The rest of the card stays where it was, in line with the cards beside it.
- **The reason, on the tag.** Point at the tag to read why: what changed, and when the source was last read.
- **Accessibility reads Figma too.** Both its levels hold criteria checked in the Figma file, so its two cards go out of date with Figma.
- **One button to fix it.** Beside the tag, a small button sends the request that reads the source again: **Rescan with your agent** for Figma, **Read again with your agent** for the intent layer, **Update with your agent** for the contracts.
- **Measured by real change, not by age.** Each source says it the surest way it can:

  | Source | How the card knows |
  |---|---|
  | Figma, with a token | The file's own last edit, asked when the page is built |
  | Figma, without one | A quick look through your agent's Figma connection: the names of its components and variables, against the last scan. An answer of no change holds for 14 days. When the names can't be matched, the scan's day decides |
  | Figma, neither yet | Only the scan's day. After 14 days the card asks your agent whether Figma changed, which takes seconds |
  | Intent layer | Its latest commit against the one it was read at |
  | Contracts | Whether they were written before the latest Figma scan, or before a change to a component's or a token's file. Any other commit leaves them current |
  | Code | Read on every build, so always current |

- **No token is needed.** A `FIGMA_TOKEN` only makes Figma's answer exact to the day. Without one, ask "check whether Figma changed since the last scan" and your agent compares in seconds (`--figma-changed`, [all options](../reference/usage.md)).
- **A token Figma no longer accepts is said.** When your `FIGMA_TOKEN` has expired, or was revoked, the Status page says so above its cards, with the day Figma was last read and where the new token goes. The terminal says it too. The notice goes on the first build with a token Figma accepts.
- **A check that cannot run yet says so too.** When a Rules check needs something the last Figma scan did not keep, its row on Rules says Not run, and the Figma card on Rules says Out of date. The other pages don't use those checks, so their cards stay as they are.
- **A scan that kept only its day.** When Figma was edited that same day, nobody can tell which came first, so the card never calls it a change. The file's version settles it when the scan kept it.

### What's in it

| Area | What you find there |
|---|---|
| Governance | How the system is kept: Status (how far it has come, in one number and by area, and everything still open with where it is fixed and what to do), Rules, Accessibility, Documentation and Activity (everything that changed or was decided, as a table or a timeline) |
| Brand | How the brand looks and feels: Visuals (the system at a glance), Personality (what its tokens say about it, in light and dark), Voice (the words your team chose, read from the [list in your writing guide](documentation.md#the-copy-held-to-your-content-guidance), coming soon until there is one) and Themes (every theme of the system side by side, and the ones you make from it) |
| Foundations | Tokens, Components (a table, a grid or a map of the components, each opening its own page, in areas you switch between), Templates (a card for each page template, each opening its own page: what it is made of and the frame it comes from, when you list templates), Typography, Iconography and Motion |
| Adoption | What is made with the system (Prototypes), what it is asked for (Requests) and where it is used (Usage) |

What every page shares:

- **The top of the menu.** Your logo, when `controlCenter.logo` names one. With none named, the logo your team keeps in its store's `setup/` folder (`setup/logo.svg`), taken once and kept, so every person's guide and every quick rebuild shows it. With no logo anywhere, your system's own name, as `name` in `ds-config.json` gives it, over "Living control center". Never another system's name or mark. No version: a version read from the code says nothing about the Figma file the same guide shows.
- **The menu marks the page you are on.** A component's or a template's page lights nothing, since it is not in the menu; its area stays open. On a phone the menu opens from the three-line button, with the search first in it.
- **A page's title stays put on a smaller screen.** It stands beside the menu button from the start and never moves or shrinks as you scroll. On a phone it says only what the page belongs to, such as Components, and every page has one **More** button. It holds the theme, About, and what the page downloads or creates, the longer lists under a row that opens them.
- **One count for the components.** The menu's Components number is the Code card's Built number. The menu lists every component the Status table counts as built, a part inside its component however deep it sits, and a component only the code has too.
- **Every table sorts.** Click a column's name to sort by it, and again for the other way round.
- **Filters in one order.** All first, then the filters (Where), then the statuses, all as far apart as each other.
- **Column widths by what they hold.** Each column has its share of the table, so leaving one out never squeezes the rest. A column with nothing in any row is left out.
- **A row's panel reads as text.** Every line in one colour and weight, and never a table or a box drawn like one: what a table would say is said as labelled values.
- **Every panel in one order.** What to do comes first, with See in Figma or See in code when it has one. Then what it changes or where (the components, the places), then its Status, then the rest: where it is fixed, why, where it was read and when it was last checked. A panel says each date once.
- **What to do is the action only.** It says what to do, each name or value in it a pill. What was found is in Why, or is the value inside the action.
- **Every panel has its own link.** A rule's, a task's, a documentation row's, a change in Figma's and a token's: copy the address and it opens again.
- **A panel says what it is.** A small label over its title names the kind of panel (Details, Edit value, Theme). When one panel opens over another, its back link names the one under it.
- **Pages open in one piece.** A page shows once its menu is built and its fonts are in, so nothing appears, moves or disappears as it opens.
- **The chosen one is outlined.** In a segmented control and in every dropdown list, the chosen item has an outline. The other items are quieter until you point at them. Choosing what is already chosen does nothing.
- **Activity's timeline stays short.** Each component is a row and each source (Code, Figma, Products) one line in it. Changes too close together to read are one mark that says how many, such as "Code · 76 updates", or "Code · 92 changes" when they are not all the same. Press it to open them under it, and again to close them.
- **Sort it by name.** Press Affects to list the rows A to Z, then Z to A, then with the latest changed first again.
- **Closer shows more.** Seen in days, every change has a mark of its own. The versions released on one day are always one mark.
- **Changes in Figma say what to do.** In Activity, a change waiting to be made, or made but not as said, opens on what to do in Figma, with See in Figma.
- **A token's naming rule says the new name.** A token whose parts are out of the system's order (its state, its size, its kind's word) is listed with the whole name it takes, beside the name it has. The rule's title is one short sentence. Its panel says, under What to do, where most names put each part, with one of your own names that does.

### Status

One page for how the system stands and what is left. It is second in the list, under the index.

- **Four cards at the top.** Parity, Code, Documentation and Accessibility: how many components are done in each, and what is left. A card with nothing to count is left out, and so is a column of the table that is empty in every row, with its filter. Built from the code alone, with no Figma yet, that leaves Accessibility, and Documentation when the code says how to use a component. Code is left out then too, unless some component is only a class in the CSS.
- **Each number says how it was measured.** The (i) beside a card's name opens how it is counted, in a sentence, and under it three facts: what it was counted from, when that side was last read, and what the number could not see. A number with no method behind it is trusted blindly or not at all.
- **One table of the components.** A row for each component, with its state in Figma, Code, Parity, Accessibility and Documentation, and when it was last checked. A row opens the component's page in a side panel. Filters narrow the table by state, and a link keeps what you chose. How the table works is in [The Status table](#the-status-table).
- **Tokens, under the components.** What is wrong with the tokens themselves, such as one that points at a token that no longer exists or a colour that never shows, one row each with what to do and who acts. The Tokens page only shows your tokens. The section is there only while something is wrong.

Every row says what to do and where.

- **In Figma.** A change to make in the Figma file, a colour that fails contrast included.
- **In the code.** Done by whoever your team chooses: a developer, or an agent such as Claude given the task numbers (do 3 and 7). The page's words never assume which.
- **A known exception.** Wherever only one side has something, keeping it on purpose is an option too, with its reason.
- **In Figma or in the code.** Each side has a case. Decide which is right, then change the other.
- **By hand.** What only a person can judge. Once you have, [tell Claude](features.md#test-accessibility) and the row is Done, with your name and the date, until the component changes.

Each row also shows its status (To fix, To check, New in the last audit), when it was last updated and where it was read. The system's own items come first. Under The system you find what the tokens owe, such as descriptions to write in Figma, a token named after a product, an alias that points nowhere, and a retired token still in use.

Accessibility is tried while the page is built and kept in it, so the page opens with the final results and nothing runs while you read. A component the build could not try is tried in your browser instead. The build gives it an hour by the clock: a page that stops answering is counted as not done, never waited on, and the components it did not reach are named and tried in your browser. Video players a component embeds are not loaded while it is tried, since the check reads the frame, never the player inside it. A page whose own script fails is never published, so the last good page stays. What each page has measured is read every minute while it works, so a build that runs out of time keeps what it measured. A build's results go over the saved ones and never replace them: a theme that gave nothing this time keeps what an earlier build measured, and the build names it. The colours Figma holds are checked in each theme too, light and dark: a contrast failure only one theme has shows while that theme is chosen, drawn in its own colours, and in no other. Choose another theme and what your browser had not tried in it is tried then. Each component's page is let go once it has been tried, so a library of hundreds tries its last component as fast as its first, in the build and in your browser alike.

The build also reads the page's own pages the way a product's are read: each one in the menu, at each of your system's own breakpoints, in light and dark. They come from Figma, else from your code. A phone's or a desktop's width is added when your system names none that narrow or that wide, and one that names no breakpoint is read at a phone's, a tablet's and a desktop's. Three pages are read at a time, each in a window of its own, and what they find is the same as reading one after another (`DESIGN_SYSTEM_ENGINE_PAGE_TABS=1` reads them that way). When the page takes more than five seconds to open, a very large library's or on a busy computer, one more window is tried first: only if that one is slow too is the page read in one window. It gives that ten minutes by the clock: the page's own pages come first, then each component's, and any component page left over is named as not read. The time holds inside a page too: once it is up no further width is read, and a page read at some widths only counts as not read. Only the first page may go on past it, for as long again, so a build on a slow computer still reads one. The next build starts with those, the pages read longest ago first, so on a library of hundreds of components every page is read over a few builds, each of which still ends on time. The line says since when every component page has been read.

Each of the page's own pages is also held to one structure, the same for every system:

- **Its parts are all there, in one order.** A part is left out only when your system has nothing to show in it. If your system has motion tokens and Visuals shows no motion, the build says so.
- **A token never says two things at once.** The token map says a token leads nowhere only when Figma gives no value for it. A token of a library, in a Figma file of its own, is drawn as one and marked From a library.
- **Every page holds together on a phone.** Each one is opened at a phone's size: nothing runs past the screen's edge, the menu button stands level with the title and clear of it, a filter's list shows all its items, a row that goes on to the side fades there, a component's picture is whole in its card, the first filter starts on the page's margin, the dots under the cards keep one distance on every page, and a table's rows say what they are and that they open.
- **Every picture on the Components page can be seen.** Each one is measured by what it draws: something to see, nothing cut, room all round, in the middle of its tile, and no button left empty. A component that shows nothing on its own says so in its tile, and the build names it apart, as no fault. A Web Component whose stories are not beside its code (a published package) is filled with what your built Storybook (`storybook-static`) puts in it: a table's rows, a card's title, a menu's items.
- **The icons and text samples can be seen.** On the Iconography page, each icon is in the colour of the words unless its file names its own, at the size of an icon and inside its cell. On the Typography page, a sample too large for its first four words shares its row with no more than its size. On the Visuals page, the icon drawn large has a line to see.
- **Inspect draws what the preview draws.** The copy it lays out to pick parts in holds the same elements and words, those in a Web Component's shadow root too.

A page with other themes is then read in each of them: the page's own pages and one component's, at the narrowest and the widest of those widths, in light and dark. The windows are shared out among the themes, and each build starts with the theme and the pages read longest ago, so every theme is read over a few builds. When each was read is kept in `.design-system-engine-out/pages-read.json`: a build that starts from an empty folder each time, as on a CI runner, has to bring that file from the build before.

### Prototypes

Each prototype is a part of its own, with a page of its own. The Prototypes page lists every prototype your team has made, as a grid (each one's screen in small) or a table, with a switch beside the title. With none yet, it says so, and copies the request that makes the first.

- **Filters.** A chip for each status, in the page's own words: Fix (its check found something), Missing (the system lacks something it needs), Not checked, Done. A Product list chip beside them, as the Rules page's Area. They filter the grid and the table alike.
- **The table.** Prototype, Product, System version, Asked by, Asked on and Status, each column sortable, what needs doing first by default.
- **A folder per product.** Keep prototypes in `prototypes/<Product>/`: the folder names the product the page filters by. Everything about a prototype sits beside it: its check, comments, handoff notes and versions, and its screens (`<name>.screens/`).
- **Who asked, and what.** The prompt a prototype was made from is kept with it, with who asked (the name Git has for them, never typed by hand) and when. A prototype with no recorded asker is named by the commit that added it.
- **Checked at every build.** Each prototype is checked against the version its product builds on (its pin, else the latest). Only the ones whose page, pin or system moved are checked again. `controlCenter.checkPrototypes: false` turns it off.
- **Shared through a repository.** Name one once (`rms-design-system-engine --store prototypes=<GitLab or GitHub link>`) and every prototype travels whole through it, product folders included. Until then, each check says the prototypes are on this computer only and asks for one.

- **Three sources.** A Source column and filter tell them apart: **Figma** (a screen the design team drew, written with the system's own components in your `showroom/` folder, or read with `--prototype --from-screens`), **Prompt** (asked of an agent in words) and **Page** (an existing page rebuilt from the system with `--prototype --from-page`). Each says where it came from in its own file, so nothing new is written for it.
- **A prototype from Figma has a page of its own** (`#prototypes/<Screen>`), as the Showroom had: the screen drawn by your project's own build at Figma's size, its differences from Figma pinned on it, a full browser view, its page review and, when asked, a model's judgement. Old `#showroom` links open it there.
- **None yet.** With no prototype, the page shows its mark large in a dashed space and says what it will hold. Asking your agent for one from the page is coming soon, so it shows a Coming soon label and no request to copy.

A row or a card from a prompt or a page opens the prototype's page in the side panel.

- **Made from,** under What to do: where it came from (the prompt as it was written, or the page it was rebuilt from) and what it is held to.
- **What to do.** Continuing a prototype from the page is coming soon: a Coming soon label stands where its request will be. Asked in your agent, the engine already hands the agent everything about it: each ask so far, what its check found and what people said.
- **What was asked.** Each ask in order, with who and when: the one that made it, then each that changed it.
- **What its last check found,** each finding with its component. Copying the request that fixes one is coming soon, shown by a Coming soon label beside it. The copy is part of that check: each word held to your team's content guidance ([The copy, held to your content guidance](documentation.md#the-copy-held-to-your-content-guidance)).
- **Status,** with when it was checked, against which release of the system, at which commit or tag, and each screen width it was drawn at, fitting or with how many problems. That result is kept in its `<name>.check.json` (`widths`), so a team's own exit criterion (Phone and Desktop, say) reads it rather than working it out.
- **Its screens,** one width at a time (and each state it was pictured in), what the system lacks for it, the components it uses, its handoff's versions with what changed, its notes with their owners, and the comments on it.

A component's page links each prototype that uses it to that prototype's own page. The page reads what is kept beside each prototype and changes none of it.

### Each component's page

At the top, the component's name and how a product imports it, with buttons to copy it or download its file. Under it, its version and its class as the code writes it, and beside it links to See in Figma, See in code and your team's own pages. Then how far a change to it reaches, as a button that opens Dependencies (`Reaches 12 components and 3 products`). When it last changed is in its Info panel. Then one area at a time, under five tabs named as the main menu's areas: Playground, Audit (Parity, Rules, Accessibility, Documentation), Build (Dependencies, Parts, Motion, Code), Activity (Decisions, History) and Adoption (Products, Prototypes, Requests).

- **A tab with a list.** A tab that holds more than one area opens its list, the arrow after its name. Once chosen, it says the area after its name, as a filter chip says its choice: `Audit Parity`.
- **A tab of one area.** It opens that area at once, and says it after its name once chosen: `Adoption Products`.
- **Its dot.** Parity, Accessibility and Documentation carry their Status dot (N/A none), from the same rules as the Status table, so a word or a rule changed once changes everywhere. A tab shows the worst dot of what it holds. A closed tab shows red and yellow, what is left to do; a done one shows on the tab open, under the pointer, and always on a phone or a touch screen.
 Their chips and each row's status use the Status words too: Parity Differs, Unsure, Match; Accessibility Issues, Review, Met; Documentation Missing, Review, Done. An area with nothing to show is left out: Parity and Documentation when nothing is compared or written for it (always the case when the page is built from the code alone), History when no change names it, Products until your products' pages are read. Motion says so when nothing moves, and Products when no product uses it or has its own version of it.

| Area | What it shows |
|---|---|
| Playground | The component drawn from your own markup and CSS, with every state and your modes, in three columns, each side as wide as you drag its line, either side down to 240 pixels (double-click to reset). In a narrow tokens column each value goes under its property, so a token's name stays whole. At the left its properties alone (Figma's props as dropdowns and switches), their names as wide as the longest of them. In the middle the stage, its tools in one column down its left side, each a square button with its icon, outlined while it is on: the size mode, drawn from the system's own sizing modes (none or one: no button; more: one button showing the size now, a small triangle in its corner, that lists every size with its icon and the width your code sets for it, where a breakpoint sets one); then Resize, Inspect and, where the component has them, Slots and Figma beside the code. What only some components have sits in a corner: what the component does at the top right (one action plays at once; more, the same kind of button lists them), the colour mode at the bottom left. A component with variants has Variant at the top of that column, a dropdown like the page's others saying the variant in the Playground (Custom when the properties set match none): it lists each set of properties already put together, by its name, its combinations first and then each prop's options under the prop's name, in the page's own list, the one in the Playground checked at its right; a click sets it and the component shows it at its real size, the properties under it to tune it. Its width is set on the component itself, with a handle on each side that Resize shows; grabbing one leaves the component as wide as it was and where it was. At the stage's bottom right the zoom, in above out, from 100% to 400% (Ctrl or Cmd + 0 back to 100%); a trackpad's pinch, or Ctrl or Cmd with the wheel, zooms smoothly at the pointer, the point under it staying there; on the live component, at a chosen width and in Inspect alike, the component always at its own width, drawn larger and never laid out again, so its text never wraps differently; picking a part in Inspect never moves it. At the right, one at a time, chosen with three icons: its layers (its parts as a tree), the tokens behind what is drawn, and the code to copy (all three follow the part picked in Inspect); the tokens' names, like the properties', as wide as the longest of them. In a narrow window the stage comes first, the properties and the rest under it |
| Specs | Its parts, paddings and gaps |
| Variants | Variant, above the properties in the Playground, chooses any variant by its name. Where Figma's variants are read part by part, this area shows What each option changes: a row for each part, a column for each option, and in each cell the values that option changes on that part in Figma (a fill, a padding, a text style, whether it shows), against where the component starts. A binding lost in that variant is marked, and so is a value Figma changes that your code draws the same, measured in the browser. Choose a cell to see the part drawn both ways, outlined |
| Parity | Every prop, token and value compared with Figma, each marked Done, To fix, To check or Not compared. Open since says the day each open one was first found, once a full build has kept a record: sort by it to read what has waited longest first. A row opens its panel; a token there is listed with the components that use it |
| Rules | The Rules page's own table, filtered to the rules that change this component, in Figma or in the code, to fix or to decide. The same columns, filters and sorting, and each row opens the same panel as on the Rules page, with its own link. Shown only when a rule changes it |
| Accessibility | The Accessibility page's own table, limited to this component's criteria at A and AA: its task number, the criterion, its level, where it is fixed, its status and when it was last checked (the Component column left out, every row being this one). The same filters and sorting, and each row opens the same panel as on the Accessibility page, with its own link. Under it, in a table of its own, what the page leaves out: what is looked at beyond A and AA and the Figma notes no check reads. Drawn at once with every result already known, a row still being tried in this browser saying so until its try ends |
| Documentation | The Documentation page's own table, filtered to the rows it has for this component: one row that lists everything its page in the intent layer asks for, or the page still to write. The same columns, filters (Source, Area) and status words (Missing, Review, Done), and each row opens the same panel as on the Documentation page, with its own link. Its tab's dot counts those rows: Done when none is open, Missing when every one is still to write, else Review. What it is, when to use it, Do and Don't pictures, its role, an example and what is still to write are in that panel |
| Motion | Everything that moves in it: when and what changes in the table, the code's timing beside Figma's and what to do in each row's panel |
| Dependencies | What it is built from, what uses it and how far a change reaches, as a map: what it holds at the left, the component in the middle, then what uses it, what uses those, and the products, templates and prototypes reached. Choose a card to light its path, and its arrow to open it. A count (`×2`) is how many times the code places it. **Source** keeps the links the code has, or the ones Figma has, where the two differ anywhere in the system. Under the map: what could not be read, a component that holds itself, what its stories show beside it (never counted), and the tokens it reads, each opening the token map |
| Parts | The components placed only inside it (a dropdown's row, a table's cell), each with its own documentation, written in this component's page. Under Also uses, the system's components it is made of, read from its own code. When that code cannot be read whole, the list says so and why |
| Products | The Products page's own view, limited to the products that use it or built their own version of it, which is named beside the product: its grid of pictures or its table, the same chips, and each product opening the same panel |
| Prototypes | The prototypes from Figma built with it |
| Requests | The Requests page's own table, filtered to what teams ask for that names this component, with the same chips, each row opening the same panel. Shown only when a request names it |
| Activity | The Activity page's own table and timeline, filtered to the changes that affect this component: each code commit (its issues and release), each Figma change and comment, each intent layer commit, each contract change, each page written about it, each decision and the first time a product used it, with who did it and when. The same columns, filters and sorting. Under it, when Figma was last read for it and code not committed yet |

Each area has its own link (`#c-chip/accessibility`). The address also keeps what you set in the Playground (`#c-chip?Size=L&width=phone`), so a link opens that exact variant.

The Playground is its own part: see [Try components in a playground](#try-components-in-a-playground).

Also on each component.

- **API.** The props, events and slots your code declares, required ones marked, each with what its comment says it is for. A prop written in HTML under another name (`aria-pressed`) shows it. The CSS properties a page may set on a component (`@cssprop`) are listed too. A plain HTML and CSS system has no API to read, so it is left out.
- **Code.** Its head stays in view as you scroll, with Copy code as a plain underlined button. Exactly what the Playground shows, as a product writes it (`<Chip size="l" />`), or the HTML with only the classes your CSS styles.
- **A token's panel.** Click any token to see its value in each mode, the components that use it, and a button to copy it. A token your code has is named everywhere by the code's own name (`--base-radius-shelfItem`), with its Figma path under it; only a token the code lacks is named as the export would write it.
- **Not agreed yet.** A prop only one side has, a different default or a token that differs is left out and counted at the top, so you decide each one first.
- **Only in the code.** A component only your code has keeps its own page and its place in the menu, marked Only in the code, with its file and its props. Its Status row says Figma is Missing, with what to do in an i: add it to Figma, or remove it from the code. Its Parity is N/A, so its page has no Parity area. `controlCenter.showCodeOnly: false` leaves these off the pages, a task each.
- **Coverage.** How much of its file your tests cover, beside its Code Connect.
- **Its stage is a task, not a label on its page.** Your team sets it as `status` in `contract.authored.json`, as `Status: beta` in its Figma description, or with `@deprecated` in the comment on the component itself in its code (one on a prop retires the prop alone). The Status page asks for it:
  - With no stage set, a Stage task says what the page measures, in the Status table's words: Stable when Parity is Match, Accessibility Met and Documentation Written (with at least 80% of its lines covered when your tests report coverage), Beta otherwise, with what is left.
  - With a stage that differs from what the page measures, the task says both, to keep it or change it.
  - A component being retired names what replaces it: `supersededBy` in `contract.authored.json`, `@use-instead` in Figma, or a line such as "use button instead" in Figma or in its code. See [When a component is being retired](documentation.md#when-a-component-is-being-retired).

### Templates

A template is a page frame in Figma made of your system's components, such as a settings page or a list with a side panel. List yours under `templates` in `ds-config.json` and the control center gets a Templates page. List none and Templates says Coming soon, with what it will show once frames are listed, and nothing to press.

- **What it is made of.** The components Figma places in it, in Figma's order. Each one with a page of its own is linked.
- **Whether the code uses each one.** Each component says In the code, Not in the code, Kept out on purpose or In progress. It is the same answer the template check gives (Gate [17]).
- **Its code file.** The file it is built in, and how many of its components that file uses. With no file found, it says so and nothing is compared.
- **The frame it comes from.** A picture of the frame from Figma, beside the list, and a link to see it in Figma. The picture comes from your reference images, or from Figma with `FIGMA_TOKEN`.
- **The order.** When the code places the components in another order than Figma, it says so. It is a note, never a failure.

### The intent layer

Your intent layer (why each piece exists and how to use it) is read on every run: DSDS or Markdown (MDX) pages, in a GitLab project, a GitHub repository or a folder of your project, pages kept in Notion or Confluence, or the guideline files your Figma library keeps. On a Markdown page, written for people, only a line that tells what to do is one of its rules; a line that only describes (what the variants are, how it is laid out) stays on its documentation for people, so agents are not handed every paragraph. Links between its pages lead to those pages where the layer lives, and images, lines of links and HTML entities are left out. Each component's Documentation shows it beside Figma, the code and the contract, each line with where it came from and a link to its page; agents get it in the contracts, `llms.txt` and the prototypes, so they can compose a page that has no Figma layout yet. The Documentation page (once the Intent layer page) reviews every page with one decision (Delete, Move, Rename, Name, Write, Improve, Keep, Add), why, and each change to make in the layer, and gathers what is still to write about each component from every source, with where to write it (Figma, the intent layer). It also flags Remove on each component whose Figma annotations or code notes no agent reads: a note that repeats the description, is only a link, or is past the three an agent is shown. A note in the code that only says how the component is built, or repeats another, is left alone: it is there for developers.

- **A family's page covers its variants.** A page named Dropdown is also the page of `Dropdown - Fluid` and `Dropdown/Fluid`, unless a variant has a page of its own.
- **Folders say what a page is.** When your pages have a `components` folder, a page outside it is never read as a component. In a folder called `elements`, colour, type, spacing, motion, icons and grid are foundations.

When the layer changes, the control center follows.

- **A change the engine makes is published at once.** A fix copied from the control center and run in Claude Code (an answer to a proposal, drafts approved, changed or dropped, a part named, lines drafted), or one the engine makes on its own (`intentLayer.autoFix`), is committed to the layer. The same command then:
  - builds the control center again from the layer as it is now;
  - checks the new page: built from that commit, with the pages the change was about;
  - publishes it where your team's guide lives: its store (set in `ds-config.json` or your company's profile), else your publish job on GitHub or GitLab, started with your token (`GITHUB_TOKEN`, or `GITLAB_WRITE_TOKEN`). Without one, it gives the link to start the job by hand.
- **A change made in the layer by hand** builds the page again on its own too. See It updates on its own, above.
- **Each build says what moved.** It names the pages that changed since the layer was last read, and checks the whole layer again: names that do not exist, the guidance rating and rules that contradict Figma or the code.
- **A private layer needs a token.** The job reads it with `INTENT_LAYER_TOKEN` (GitHub) or `GITLAB_TOKEN` (GitLab). Without one it cannot read the layer: it builds from the copy kept in the project, if there is one, and says so in its log.

Each rule on a page is said as what holds it. The page's Documentation panel and `--check-intent` count them: how many rules, how many checked, checkable and judgment.

| Status | What it means |
| --- | --- |
| Checked | A check the engine already runs enforces it, and the check is named: the edit check's colours, sizes, prop values or imports, the static accessibility check, the nesting rules, or a guard you said yes to before. |
| Checkable | A guard could hold it on every edit: a component never inside another, a prop value or combination not allowed, a token never to write, a prop or slot always there, an import replaced, at most so many of a component on one screen. |
| Judgment | A person judges it, or a model judging the page. |

- **A checkable rule proposes its guard.** Say yes or no on the Documentation page, or with `--intent-decide <key> yes`. A yes writes the guard into `contract.authored.json` (an import into `ds-config.json`), and the rule is checked from then on, linked to it. A no is kept, and the rule stays one agents read.
- **A vague rule gets a rewrite.** One that names no component, prop, value, token or count ("use it appropriately") is given one sentence a reviewer can check, from what the page says. A yes drafts it under Rules for your review.
- **A rewrite keeps what the rule means.** Every word the rule is about is still in it, or no rewrite is proposed. Two rules are never given the same sentence. A label in the rule ("Put Secondary, Cancel, Clear or Back before Primary") is a name, not a vague word.
- **Each rule is about its own component.** A page that documents two components often writes each name as a heading among its rules. That line is not a rule, and the rules under it are about that component. A count of something inside it ("a maximum of 2 visible buttons" under a footer bar) is not a count of the bar on a screen, so it gets no guard.
- **A guard never contradicts the component.** A value its code takes is never forbidden outright, nor a setting the page's own lines use. Such a rule means something else, and stays one a person judges.
- **Agents are held to them.** Each rule in a contract carries its status. Checked and checkable rules are hard constraints.
- **Each says how it is verified, in DSDS's words.** Every rule in a contract and in the DSDS view says how it is held:
  by a check (pointing at that check), by a model that judged your screens (`--judge-pages`) with a person still making
  the call, or by a person. From DSDS 0.25.0 each of its `checks` carries that as its `kind`: `programmatic` for the
  engine's own check, `generative` for the model with a `manual` check beside it for the person, and `manual` alone.
  Before 0.25.0 the rule says it once, as `checkedBy`. What never goes together is a `combo` in the view, which DSDS
  gives no checks, so its note names the check that holds it.
- **Each rule kept as a decision.** A rule without the decision behind it is argued again by every agent. So each
  says how strongly it binds (its level), the wrong move it exists to stop (its example, which for a must-not shows
  what not to do, or words such as "instead of" or "never"), and the decision that settled it (a link to a decision
  record, an ADR number, or a DSDS ref). `--check-intent` lists each rule missing one of them, with what it lacks, and
  never fails on it.
- **A rule the team turned down stays a decision.** A no to a proposed guard or rewrite is kept in the decisions log
  for the page it is about, so no one proposes it again.
- **A promise with no check behind it is named.** A must or must-not rule that nothing checks reads exactly like one
  a check enforces, to a person and to an agent. `--check-intent` lists them, and the Documentation panel marks each
  one ("Must, no check behind it") and counts them.
- **English and Portuguese.** The same rule, written in either, is read the same way.

### The questions your documentation leaves open

What a component's role raises and nothing written about it answers is a question nobody answered yet: where the focus
goes when a combobox's list closes, what a long label does, whether there is a loading state, what closes a dialog.
An agent that builds or reviews fills such a gap with a guess, and two agents guess differently.

```bash
rms-design-system-engine --open-questions
```

- **Read from what is already written.** The component's page in the intent layer, its description, its notes, its
  props and their options, and its states. A `loading` prop answers whether it has a loading state.
- **Given to agents as questions.** Each contract lists its `openQuestions`: an agent asks the person before building
  or reviewing what one touches, and never answers it itself.
- **An answer is a decision with its owner.** `--intent-answer <key> "<answer>"` keeps the person's words with who
  gave them and when, and the next contracts give agents the answer (`decided`) instead of the question.

With no intent layer, every row can still be finished.

- **Do and don't.** Write lines that start with `Do:` or `Don't:` in its Figma description, in the comment above its CSS rule, or in `contract.authored.json` under `guidance.doDont`. Agents get them with its pictures.
- **Properties.** The contract the engine writes from Figma and the code is the one agents read, so there is nothing to publish.
- **Text styles.** A text style's description in Figma counts as its token's, like a variable's. It shows whatever case you name your styles in: `XL/Regular` and `xl/regular` are one style.
- **Role.** A component whose root is a plain element (a `span`, a `div`) with nothing to press, type in or go to has no role, read from its code: nobody has to decide it.

### Guidance for agents

Agents read your guidelines and Figma's descriptions to pick and use each component. [Ask Claude](features.md#maintain-usage-guidelines) to rate them, and each component gets a class.

| Class | What it means |
|---|---|
| Ready | An agent can pick it and use it from what you wrote |
| Partial | Some of it is there |
| Thin | Little or nothing is there |

- **What it looks for.** A section headed with the component's exact name, what it is, when to use it, when not to, its role and an example. Its properties are not asked for: its contract carries them from Figma and the code.
- **Names that mislead.** A token, property or component named in the text that the system does not have is listed first, to rename or take out. A name with a `*` (`--card-*`) is a family, there when one of the system's names starts with it.
- **Where you see it.** In the panel of each component's row on the Documentation page (the same row its Documentation area shows), one item per piece (Example; Properties, done, naming the contract file that holds them; Names that do not exist; beside What it is and When to use), and on the Status page's tasks under Documentation while something is missing.
- **A test with a model, when you ask.** A model answers questions from your guidance alone, such as the options of each property, and the engine scores the answers against the real ones. It uses your model tokens.
- **The whole document** gets a class too, from how many of its components are ready.
- **What a screen meets first.** Each component's documentation also asks what its page leaves open at the edges: what it does when its content does not fit (it scrolls, wraps, is cut or grows), and, for a component with two actions, what it shows with one. Asked only where it applies, and no more once the page says it.

### Foundations

A table is in the mode you chose at the top of the page, with its values in one column and whether the others differ in the next. What the page has no choice for keeps a column for each, side by side: the breakpoints from Phone to Desktop. Each row has its name as in Figma, the code's name under it, then its values. The columns line up from one table to the next, the header row stays in view as you scroll, and a narrow window wraps the names instead of scrolling sideways.

- **Brand kit.** The system at a glance, for the brand chosen: its main hues with its family set large, the primitive ramps, its colour names and values running across the page, its type set for effect, semantic pairs with their contrast, its shapes, motion samples that move as the system does, and its icons lighting up in a grid. Every value is one of its tokens.
- **Several brands.** In a system with more than one, the choice beside a page's title lists each brand as a row that opens onto its themes, its own values first as its Standard. A theme is named with its brand wherever it stands alone (Acme · Summer). Without brands, the list is of themes alone.
  - Which theme belongs to which brand is read in this order: what your team declares, what is linked (an extended collection in Figma, or a stylesheet that extends or imports another), then folders and names.
  - Folders and names are only a guess, and the build says so when it goes by them. To settle it, declare the brands in `ds-config.json`: `"brands": { "tree": { "Acme": ["Summer", "Winter"] } }`.
  - A **Brand** filter keeps one brand's own on Themes, Products, Usage and Activity. A product counts under the brand of the theme it uses, and a change under the brand of the theme it was made in. A link keeps the brand chosen.
  - A theme that nothing links to a brand stands by itself, and light and dark are never taken for brands.
  - Where Figma and the code put a theme under different brands, the full check says both.
- **Tokens.** Every token Figma has, as Figma keeps them: a Collection filter (Figma's own collections, never one made up), the groups as a tree you open and close, and a table for each collection with its own modes as columns. Filter chips at the top show only Colors, Typography, Spacing, Radii or Motion. Each row has a mark for its kind, its name and its values. An alias shows as Figma's pill and opens the token it points at. The arrow at the end of a row opens its details: what it styles, its name in the code with Copy, what it is for, its values and the components that use it. Three buttons beside the title save every token in a format your own tools read: **DTCG**, the W3C standard, with every mode and each alias as a reference. **Tokens Studio**, each collection a set and each other mode a set and a theme of its own. **WordPress**, a `theme.json` with the colours, font sizes, families, spacing, radii and shadows as its presets, everything else under `custom`, and font sizes fluid when Figma has a value per screen width. It holds each token's first look. [The WordPress view](documentation.md#the-whole-system-in-a-wordpress-theme) beside the contracts also has the other looks as style variations and your components as its styles, with no page built. See [the tokens in DTCG's official version](documentation.md#the-tokens-in-dtcgs-official-version).
  - **With only code, too.** A system with no Figma variables gets the same page and the same three files, from its own token files: every custom property they declare at their root, in each mode your `ds-config.json` sets (a mode's class, attribute or media query), each in the collection of the file it is declared in, and a token that is only another's `var()` as an alias of it. A project that sets no modes has one value per token.
  - **Table or Map.** A switch at the start of the filters line shows the tokens as the table or as a map of what a change to one reaches, cards joined by lines. The page always opens on the table, and the address names the view (`view=table` or `view=map`). The filters belong to the table, so the map hides them and keeps their line.
  - **In the theme or mode you chose.** The table shows the values of the one chosen at the top of the page, under its name in Figma, and the column beside it says whether the token changes in the others (`Same in all 15`, `Differs in 4`, `Not set in 3`, or `Same` and `Differs` when there is one other). Both use your team's own word for them, the name of their collection in Figma. A token's panel lists its value in every one.
  - **What uses a token** is read from the stylesheets and from the styles a component keeps in its own file (Lit, Angular and plain custom elements), in a published package too.
    - **The first column lists every token**, in the table's order. Until you pick one, the map says so, and it says so too when nothing points at the one you pick. The one you pick stays in view as its list scrolls, and the list runs to the window's edge.
    - **Scrolling moves the page first**, until the columns fill the window, then the column under the pointer. The title and the filters stay at the top, as on every page.
    - **A token** shows every token aliased to it, however many steps away, then every component they affect, in code or in Figma, so the map never counts fewer than the token's panel. **A component** shows the tokens bound to it.
    - **Each column has its own search**, in its head. The first column's finds any token or component, the ones that reach the most first.
    - **Each card opens its details** in the side panel, a token's as the table opens it and a component's page as the Status table does. A component with no page of its own is named but not a link.
    - **Its own address.** `#tokens?view=map&token=<name>` or `&component=<name>` opens the map on that one. An old `#dependencies` link opens it the same way.
  - **Every token's panel says what it points at and what points at it**, each name opening that token, with **Open in the map** to see the rest.
  - **Try a new value.** A token's panel can open **Edit value**, with its own address, so Back returns to it. Its value is set for each mode or breakpoint it has, and the components it reaches are drawn with it, in the same grid as the Components page, before and after. Every mode and breakpoint of the system has its own switch, whether the token varies by it or not, since its components can still look different there, except breakpoints for a colour token, which is the same on every screen unless it differs by breakpoint itself; each view names its breakpoint and mode at its corner. A component whose default look does not show the token is drawn in the first variant or state that does (the button's saved state for its saved icon colour), named on its card's head; one that no state shows is left out when another listed component shows the change. At a breakpoint each component is drawn inside a screen as wide as the system says that breakpoint is (its viewport width variable, `viewport/min-width` or `viewport/minWidth`: Phone 360px), so what fills, hugs, wraps or runs past the room shows, not only bigger or smaller text. Each card zooms on its own: at **Fit** a component is at its real size, smaller only when wider than its card; the **−** and **+** at the right of the card's name (or a pinch, or Ctrl or Cmd with the wheel over the card) zoom that card only, 10% at a time, from a quarter of its Fit to ten times it, inside the card, which keeps its size; the % between them is the scale the component is really drawn at (37% when a desktop screen is fitted into the card). **Highlight**, beside the switch between before and after, outlines every part the token paints, so a 1px border or a divider is seen; it works on the after side, where the change is. The editor has the theme editor's frame: the preview at the left, the value at the right, and **Undo changes** and **Done** at the foot. It opens in the page's own light or dark, and one button shows **Light**, **Dark** or both side by side (**Split**). A click on the % or Ctrl or Cmd with 0 takes the card back to Fit, and **Fit all** above the cards takes every one back. The tiles here are for looking, not for opening: drag a component to pan it when it is larger than its tile, and use the arrow after its name to open its page. The tiles sit side by side, as many as fit a row at the zoom chosen, so zooming out shows more at once. A component the change cannot be drawn on says why: **Only on hover or focus**, or **No part shows it**; one **Not used in the code** (Figma binds it, the code paints it with another token) is left out, as is one no state shows, when another component shows the change.
- **Components, as a map.** The switch on the Components page has a Map beside Table and Grid. The first column lists every component, the one a change reaches furthest first, with how many components it reaches. Choose one to see what it is built from, what uses it, and the products, templates and prototypes a change to it reaches.
  - **Show** keeps the ones nothing uses, or the ones that hold themselves. `No use found` is there when something that could use them was not read: the page never calls those unused.
  - **Its own address.** `#components?view=map&component=<name>` opens it on that one, and `&show=unused` (or `unknown`, `loops`) and `&source=code` (or `figma`) keep a filter.
  - **Source** keeps the links the code has, or the ones Figma has, and counts again with those alone. It is there only when the two differ somewhere. Products and prototypes are code, and templates are Figma's.
  - **The same links as the contracts.** What counts as a link is in [How far a change reaches](documentation.md#how-far-a-change-reaches).
- **Typography.** The system's font family, then each text style, largest first: its name, a sample drawn in it, and a column each for its size, line height and weight. A value that changes by breakpoint reads from the widest screen to the narrowest (19px → 17px), and one that does not is said once. A row opens the style in the side panel: the sample at each breakpoint, its values at each, and the token behind each value, which opens that token's own details. With no text style in Figma, the ones your CSS variables name are listed, with the size each has at each breakpoint when your own type package says it. A variable that points at another is read through to its value, a style named again for a screen (`headline-lg-mobile`) is shown as that style on that screen, and each family your styles use is shown with how many use it. When a sample is too large to say its first words, the line height, weight, letter spacing and case leave the table to give it their room, and stay in the row's panel. A size set by its container is drawn by the sample's own room, never by the window.
- **Colours, type, spacing and radii** have no page of their own: Visuals draws them, and Tokens lists each one in every mode. An old link to one of those pages opens Tokens.
- **Motion.** The durations and easings, each played when you press Play, each easing's curve drawn, and what the system does for someone who asks for less motion.
  - A system with no motion token in its CSS or in Figma, and a motion package of its own (such as `@acme/motion` beside `@acme/react`), has that package's durations and easings drawn in Visuals.
- **What Visuals shows.** The same blocks for every system, in one order: its main colours, its greys, its status colours, its values, corners, type, motion, depth and an icon.
- **The pills in Visuals.** They have the corners of your own tag, chip or badge. With none in Figma, they take your largest radius token.
  - A block whose values your system does not have is left out. Nothing is added to fill the page.
  - The page also decides how much of each it shows, such as six durations and four easing curves. The rest stays on the Tokens page.
  - Depth shows the surfaces your system stacks on a page, shadow or not: cards, bars, panels, menus, toasts and dialogs, whatever you call them (a tile, a drawer, a snackbar). They come from your tokens, else from your components' CSS, in the order your `z-index` gives. It is an example, not one of your pages: the bar and the cards sit where your products' pages usually put them, and in a plain arrangement when there is no page to read.
  - Type comes from your text styles in Figma, else from your CSS variables (`--heading-07-font-size` with its weight and line height). When they use more than one typeface, the Typography page shows each side by side, with how many styles use it.
  - The type scale draws each size as it is, in its style's own font, and always includes the body size. Where the words do not fit, they give way to the font's name, then to "Aa", and the block grows. A sample still too large is drawn smaller, and its row says at what share.
  - A size that follows the box it is in (`10cqi`) is no step of the scale: it stands under it, with its range.
  - The words the control center writes, such as a scale's title, a layer's name and the values in the running strip, are in its own type. Only a sample of the system's type is in the system's.
  - Greys are the only ramp. When your colours in Figma point at primitives kept in another file, they come from your own colour package.
- **A corner written by hand.** When a component's corner is bound to no token, and its value is one of the radii your own package exports, Visuals names that radius and says the component is not linked to it.
- **Iconography.** Grouped by size, shown at the size Figma gives them, with their stroke widths. Without one, a size is taken from the drawing only when enough of your icons share it, so an icon drawn on a much larger canvas shows at the usual size. An icon whose file names no colour takes the colour of the words, as it does in your products. **Export** saves one SVG per icon (a .zip, each file named as in Figma) or the sprite sheet, which shows every icon when it is opened.
  - **Pictograms and illustrations.** Those a package of your own scope keeps as SVG files (`@acme/pictograms`) follow the icons, the first hundred and the rest at once.
  - From your sprite, or from a folder of SVG files, one icon each (such as `src/assets/icons`), found on its own. `controlCenter.iconSource` names either one.
  - With neither, from the icon package your code imports (such as `@acme/icons`): only the icons it uses, drawn by your own React or Vue, or read from the markup or shapes the package keeps, as most Lit and Angular icon packages do. An icon that only draws itself as an Angular component or a custom element is not read.

A page with nothing to show stays in the menu and says so: what it will hold, and how to fill it where the engine can (a request for your agent), else nothing to do but wait.

A token shows only when the token check finds it equal to Figma in every mode. Anything named after a component, its colours or sizes, is shown in that component instead.

### One look, around your system

The page has one look of its own, the same on every system. Your system is what it shows.

- **The page's own.** Its colours, text sizes, weights, lines, corners, spacing and layout. Its words are in Schibsted Grotesk, and its labels, names, values and numbers in JetBrains Mono. None of it comes from your tokens, so its chips, counts, rows and cards look the same in every brand.
- **Yours.** Every component, token and preview it shows, drawn in your own font and look, your logo or your name, and the size of your icons.
- **Its controls.** A segmented control, buttons, fields, cards and one tooltip used everywhere (the Status page's i and a WCAG criterion's name alike). A chosen filter, an open dropdown and a field you type in share one look: the page's background, outlined.
- **Status colours.** Green for done, yellow for to check and red for to fix, the page's own on every system, so a bar always reads as its status.
- **Dates and times in your own time zone.** The engine stores every time with its zone, and the page shows it in the time zone of whoever opens it, so a change made late in the evening in one city reads as the next morning in another. A day with no time, such as the day of a decision, is that day everywhere.
- **The check.** The engine fails the page when it sets a look of its own anywhere else: a colour, size, weight, corner or space written outside the template's own values, or a font that is neither its two nor yours.

### The page is checked too

The control center is held to what a page owes the people who read it, as a product's page is.

- **Every file it links to is there.** A script, a style sheet or a picture the page names that is missing fails the check, so a page with a hole is never published.
- **Its size is shown.** Every build says how much the page and its files weigh, with the largest files. Past 25 MB it warns, since the page is slow to open on a phone.
- **Its own pages are compared between builds.** A build that opens the page in a browser takes a picture of each page in the menu: Status, the foundations and each component, 40 at most. It compares each one with the picture from the last build.
  - Only in a folder that keeps its builds: the first build there takes none, and a CI run, which throws its folder away, takes none either.
  - Words are hidden in the pictures, so a date or a count that changes every build is not a change.
  - A page that changed is named, with how much of it changed, and a picture marking what changed is in `.design-system-engine-out/control-center-shots/diff`.
  - It never fails the build. A change you meant is fine; one nobody meant is a fault in the page.

### Modes

Each component and foundation has its own switch for each mode collection, and the page has one for colour. By default everything follows your device (Dark when it is set to dark, Phone sizes in a narrow window) until you pick a mode. A mode your code has no CSS for yet is shown as such, never drawn with Figma's values.

### Requests for your agent

Every button that asks your agent for something (approve the drafts, answer a question, refresh Figma) sends the request to it.

- **Claude Code opens with the request written in.** In its app, or in a terminal in your project's clone. Nothing is sent by itself: you read the request and press Enter there. A request too long for the link is copied instead.
- **You choose once, at the button.** The first click asks where, in a small Send to menu under it: Claude Code, Claude Code in a terminal, or Copy only. Your choice is kept in your browser, and the line under the buttons says what a click does ("Opens in Claude Code"), with Switch to change it. Alt-click (Option on a Mac) asks again.
- **Only the agents the engine supports in full.** Claude Code today. Codex and Cursor join the menu once they run every feature; until then, Copy only puts a request on your clipboard for any agent.
- **A page opened from its file opens the agent in your project.** A page served from anywhere else names no folder: the page may be published.
- **Your team can choose for everyone.** `controlCenter.agent` in `ds-config.json` sets where requests go when nobody has chosen in their browser: `"claude"` (the Claude app), `"claude-terminal"` (a terminal) or `"copy"`. Unset, the first click asks. Each person's own choice wins.

### Save what you write into your project

Some of what you write on the control center can wait for the engine's next run instead of going to an agent now. Today that is **Add a product**: beside **Send to agent**, its panel has **Save to project**.

- **Pick the folder once.** The first save asks for the `design-system-engine-written` folder in your project. Make it in the same window if it is not there. Your browser remembers it, and may ask you to allow it again on a later visit.
- **One small file for each thing.** Saving the same thing again replaces its file. Commit the folder when you want your team to see what is waiting.
- **The engine reads it on its next run.** An audit and a control center build list what is waiting, each in quotes, with the day and the file. Nothing is added until you say yes. Once it is, the file is said to be answered, and you can delete it.
- **Files that do not fit are refused, with why.** One of another kind, too large, unreadable, written for another system, or a link to somewhere else.
- **No Chrome or Edge? Download it.** Where the browser cannot write to a folder, the button says **Download file**. Put the file in the same folder.
- **Nothing you wrote is lost.** When a save does not go through, the page says so, and your text stays in its fields, also after you close the page.

What the page may write, and where, is in [Security](security.md#what-the-control-center-may-write).

### The keyboard

The whole control center is reachable without a pointer, and a change of view never leaves you nowhere.

- **A key opens the search, from any page.** `/`, or Ctrl K (Cmd K on a Mac). A `/` typed in a field of your own stays a `/`.
- **A new page takes the focus to its title.** Open a page and you are at its title, which is where a screen reader starts reading it.
- **A side panel takes it to the panel, and gives it back.** Close the panel and the focus is on the row or the button you opened it from.
- **Back lands where you were reading.** Each address keeps how far down it was, so going back to a long table returns to the row you left, while a page opened afresh still opens at its top.

### It works on a phone and a tablet

Every page fits a 320 pixel screen (WCAG 1.4.10).

A table with no room for a column that tells its rows apart says it under the row's name: on Documentation, which page the row is about, with its path when two pages share a name.

- **The control center's light and dark, and your system's modes.** They are two things and never change each other:
  - **The sun and moon button** in the menu turns the control center itself light or dark. It is on every page, whatever modes your system has.
  - **Your system's modes** are in the theme menu, at the top of the pages that draw your system. They have your team's own word, the name of their collection in Figma (Colour, Appearance), or **Mode** when Figma names none or calls it Theme, the word for the themes beside them. Picking one changes what is drawn from your system, and no colour of the control center.
  - **Light or dark is read from the mode's own page background** when its name does not say, so its components stand on a stage that suits them. To correct it, add `"scheme": "dark"` (or `"light"`) to that mode in `ds-config.json`, under `figma.modes`.
  - Both open as your device asks, light or dark.
- **The theme menu.** Your themes at the left and your modes at the right, so you pick both in one go. Each theme stands under the one it extends, at any depth.
  - When your modes are themes themselves, more than a light and a dark, there is one list: your system's own themes, and each one made here under the one it starts from. The Themes page lists the same ones.
  - With up to ten themes, all of them are in view. With more, only the branch of the theme you are in is open, and a search shows.
  - The search reads a theme's name and the names of what it extends, with or without accents and with its words in any order. Enter picks the first one found.
  - With one theme, the menu holds only the modes. **Manage themes**, at its foot, opens the Themes page.
- **The system's name.** With no `name` in `ds-config.json`, the page takes the full name from the package's description, the README's title or the Figma file's name (Acme Design System), and only one that shares a word with the package's own name. Else it is the package's name, without its scope's signs. A `name` you set always wins.
- **The keyboard covers nothing you need.** With a phone's keyboard open, a question, a side panel and the search end over it, so their buttons stay in sight, and the field you type in stands clear of what sticks around it, with its label. A list or an editor never opens the keyboard by itself: it comes when you tap a field. A question answered by typing (Rename), the search and Ask open ready to type. Enter answers a question. The page's own fields tell the browser and password managers that they hold nothing of yours to fill in.
- **The top bar.** At 1100 pixels or narrower it is one line: a menu button with three lines and, where the theme changes the page, a More button that holds the theme menu. The menu slides in over the page, so the page keeps the whole width. The search, the control center's light and dark and the system's name are in the menu.
- **One type scale.** Four text sizes, the same on every screen: 12, 14, 16 and 20 pixels, and a page's title beside a phone's menu button is 22. Three display sizes for the largest words (a page's title, a card's number): 30, 48 and 60 pixels on a laptop or a desktop, a step smaller on a tablet (721 to 1100 pixels) and two on a phone, with tighter padding.
- **Tables.** On any screen, a table keeps its first column and the arrow that opens a row, and drops its other columns, least important first, only while they do not fit, so nothing in a cell ever runs into the next one. A smaller screen shows fewer columns, and a table that fits looks as it was drawn. Nothing scrolls sideways. Every column, shown or not, is in the side panel a row opens, and the arrow that opens it is always the row's last item.
- **The cards at the top.** Four side by side only when each says its number and its foot on one line, else two, else one. On a phone they sit side by side and swipe, the next one showing at the edge, which fades, with a dot for each under them, 16 pixels under the cards and 24 over what comes next.
- **Filters.** On a phone they stay on one line that swipes, the first starting on the page's margin, and a filter's list opens in full under it. At each side where more of them are the line fades and shows an arrow that moves it on, on any screen the filters do not fit.
- **Tabs.** A component's tabs swipe with no scroll bar, as the filters do, with the same fade and arrow where more of them are.
- **One overlay.** A side panel, the menu and a dialog dim the page behind them alike, and come in and go out with the same motion.

### Install it as an app

People can install the control center from Chrome (Install in the address bar, or the menu's Cast, save and share) and open it from their Dock or taskbar like any app, under your system's name.

- **Its icon comes with it.** Every control center has the same icon, drawn by the engine, so there is nothing to set up. It installs from Chrome on a computer (macOS, Windows, Linux).
- **Your own, if you want one.** `controlCenter.installIcon` names a square PNG in your project, 512 × 512 pixels, to use instead. A PNG also lets Chrome on a phone install it. One that is not a PNG, not square, or smaller than 144 × 144 pixels (the least Chrome takes) is said, with why, and the control center's own icon is used.
- **It keeps itself up to date.** The page asks your host when its newest copy was published: when it opens, every ten minutes, and each time you come back to it. Opening, a newer one opens at once. Left open (an installed one stays open for days), it moves to the newer one while its window is hidden, or once it was left alone for five minutes, never while you type in a field or have a side panel open. It stays on the page you were on.
- **A tab open on an older build still works.** Each build keeps the files of the build before it, on your computer and in your team's store, and removes only older ones. So a component opened in a tab left open since then still loads.
- **A missing file opens the page again.** When a component's details can't be loaded, the page opens again once, on the same component, and reads the newest files. If they are still missing, the component's page says which file is missing.
- **Its icon is in the tab too.** The browser's tab shows the same icon.
- **Where it opens.** The published page, over https or on `localhost`. A page opened from a folder on disk (`file://`) can never be installed.

### Read by machines too

Every build writes the page's twin in text beside it, from the same object the page itself is drawn from, so an agent handed only the page's address gets the system's own answers rather than the most common button on the internet. Written by the build, never by hand, so it cannot drift from the page beside it.

- **Where it is.** `llms.txt` beside `index.html`, and one file per component in `c/`. A component's file is named as the page names its section, so `index.html#c-modal` and `c/modal.md` are the same component.
- **What the index holds.** A line per component: whether it is being retired and what to use instead, what it is, its props, what to avoid, its parts, what it composes with, and whether its design and code differ. Then the token families, how many variables the code uses, and how many WCAG criteria are checked. Last, the questions teams ask most about the engine itself, each with a short answer and a link to the section of these docs that says it in full. A part is listed under its root, never as a component to choose.
- **How each is written, and what it takes.** Its line gives the tag the code uses where that is not the component's name, and each option with the values it takes, so an agent that reads only the index does not guess them. More than 30 values are left to the component's file.
- **Every token by name.** `tokens.md`, beside the index, lists every token as the code writes it, by kind, with its value and the one it points at. Those made for a use come first. For a system read from its code alone, `contracts/tokens.md` has the same list for an agent in your repository.
- **What a component's file holds.** First, whether it is being retired and what to use instead, when the system says what replaces it, and whether it is a part placed only inside another. Then how to write it (its import line, its tag, its syntax), its props with their types, defaults and values, its events and slots, what it is for, when to use it and when not to, its rules, the mistakes made with it, what it cannot do, its parts, what it is built from and what is built from it, the tokens it uses, its accessibility, where its design and code differ, and where it came from.
- **Nothing is invented.** A fact the data does not hold is a line that is not written, and a heading with nothing under it is left out.
- **Published with the page.** The job that publishes the control center publishes the twin with it, so one address serves both readers. A component the system no longer holds leaves with its file.
- **Not the same as the local index.** For an agent working in your repository the engine also writes `contracts/llms.txt` and `contracts/catalog.json`, with the catalog for checking generated UI. Those stay beside the contracts, where only somebody who can run the engine reaches them. This twin is the published page's.

### The Status table

One row for each component, with one word per state. The cards above the table and the filter chips use the same words.


| Column | States |
|---|---|
| Figma | Found, Missing |
| Code | Built, Unsure, Missing |
| Parity | Match, Partial, Differs, Unsure |
| Accessibility | Met, Issues, Review, Untested |
| Documentation | Done, Review, Missing |

- **Cards.** Parity, Code, Documentation and Accessibility, all over the same whole: everything the table lists. The big number is the share of the work done, in the table's word (51% Match). Under it one bold bar, each state as wide as its share: done in green, what waits for a person in yellow and what is to fix in red. Under the bar, a line for each state with anything left, its share in the table's words (30% Review, 19% Missing). At its foot: how many are complete, the same count the filter shows for the done word (14 of 36 complete). It says complete, not the big number's word, because it counts whole components while the big number counts the work.
  - **Parity** counts every property, token and value compared, in what the code has built.
  - **Code** counts the rows themselves: built, unsure or missing.
  - **Documentation** counts what people write. Its page existing and its properties, which the engine writes itself, are not counted.
  - **Accessibility** counts WCAG 2.2 AA criteria over the whole system, those of level A included. A criterion is met when nothing fails it, to review when only a check by hand is left, and failing when anything fails it. It is not an average of the components. It is the same number as the Level AA card on the [Accessibility page](test-accessibility.md#the-accessibility-page), levels A and AA together, and its tip gives the sum.
- **Parts.** A Figma name with a slash (`chartBars/bar`) is a part, not a row: its parent's row counts what it has left, and the parent's details list it under Parts. A part of a part counts in the row of the component at the top, never in a row of its own.
- **Every link is a pill.** A link to a component, a token or a page of the control center is a pill, its name then an arrow, wherever it stands: a table, a details panel, a card's words, a line of text. A link out of the control center (a commit, a page on GitLab) stays underlined, and the menu, tabs and trail are the page's own way around.
- **Opening a component.** A row, or its arrow, opens the component's page in a panel from the right, with its tabs. A Parity, Accessibility or Documentation cell with something left opens that area, filtered to what is to fix or decide.
- **N/A and Untested.** N/A has no dot and no arrow, since there is nothing to open. N/A and Untested carry an i that says why. A component only one side has says what to do in an i on the side that lacks it.
- **Sorting.** Every column sorts both ways, Parity first.
- **Filters.** One chip per column, named only until a state is chosen, so nothing looks applied. Each opens a list of All and the column's states, with how many rows each would show. Chips combine (Code: Built and Documentation: Missing is what is built and undocumented), each list counting beside the others' choices. Choosing a state sorts by its column; Clear filters drops them all.
- **The address.** It keeps the view, the filters and the open panel with its tab (`#status/parity?code=Missing&doc=Missing&open=c-chip/accessibility`), so a link opens the page as it was. `#health` and `#tasks` open the Status page too.

### How each number is counted

Every number on the control center is worked out the same way each time it is built. This is how, card by card, so a team can check a figure and know what it leaves out.

#### Two kinds of card

- **The Status page's cards** count the work. The big number is what is done, divided by everything counted, always rounded down: 99.9% shows as 99%, so 100% only ever means all done. What is left is split between waiting on a person (yellow) and to fix (red), by how many of each. A share above zero that rounds to nothing shows as <1%.
- **Their footer counts components.** "N of M complete" is how many rows of the Status table are done in full for that card, out of every row. The big number and the footer can look far apart: 48% of the checks can match while no single component matches in every check (0 of 270 complete).
- **The cards on the Rules, Documentation and Accessibility pages** count one thing each. The big number is done divided by everything, rounded down. The words beside it are counts, not shares (7 review · 40 missing), and the footer is the same count as the big number.
- **A difference kept on purpose counts as done**, until its review date passes.

#### Status cards

| Card | What it counts | Done | Waiting on a person | To fix |
|---|---|---|---|---|
| Parity | Each property, token and value compared, in components both Figma and the code have | Match: the same on both sides, or a difference kept on purpose | Unsure: a kept difference past its review date, a pairing of a Figma property with a code prop to confirm, an effect only the code has | Differs: another value, name, default or content type, a property only one side has, a Figma property the code does not build, a motion difference |
| Code | The rows themselves, one per component | Built: the code has a file for it, or only the code has it | Unsure: a file the engine suggests, still to confirm | Missing: no file in the code, or only a CSS class |
| Documentation | What people write for each component: what it is, when to use it and not, mistakes, limits, do and don't, its role, an example, its tokens' and props' descriptions | Done: written | Review: written but too thin, a drafted example to approve, two sources that disagree | Missing: not written anywhere the engine reads |
| Accessibility | WCAG 2.2 criteria at A and AA, over the whole system | Met: no component fails it | Review: none fails it, a check by hand is left | Issues: a component fails it |

- **Parity leaves out** a component only one side has, and a pair the token check could not compare. It is read from Figma's properties, the code's components, the build's token check and the last audit's differences.
- **What counts as a component only the code has.** With Figma beside the code, a component your library's entry file exports counts even when its class is put together while it runs. One that lives in an `examples` or `demos` folder and is not exported never does. When an old file shares its name, its props are read from the file it was found in.
- **Documentation leaves out** what the engine writes itself (that a page exists, and its properties), and a component only the code has. It is read from Figma's descriptions, the code's comments, the contracts and the intent layer, pulled again at each build.
- **Accessibility is not an average of the components.** One failure anywhere means the criterion is not met, as an audit reads WCAG. Criteria that do not apply to a component (left to the page, media only, controls it does not have) and AAA advice are left out. A component not tried yet shows as Untested and is not counted.
- **In the table**, Parity says Match when every check matches, Partial when some do, Unsure when only decisions are open, and Differs when nothing matches and something is to fix. A family takes its worst part's state.

#### Rules cards

- **Each card counts rules**, one for the rules read from Figma and one for the code's. A Figma rule is only judged once at least three components have what it is about.
- **Done** when nothing breaks the rule.
- **To fix** when something breaks it and 80% or more follow it, the team said it is the rule, or everything followed it before and something now breaks it.
- **To decide** when fewer than 80% follow it and the team has not said whether it is the rule. A rule the team said no to is left out.
- **Follow it**, on each row, is how many of the items the rule was read on follow it, out of all of them, rounded to the nearest whole number.

#### Documentation cards

- **Each card counts pages**: each page of the intent layer, a row for each component with no page, the tokens and the system. A page counts on each source it is written in, so one page can count on Intent layer and on Figma.
- **Done** when nothing is open in that source, **Review** when something waits on a person, **Missing** when something is still to write.
- **These differ from the Status card** because the unit differs: pages in each source here, what each component's documentation holds there. The intent layer can be 97% done while few components are complete.

#### Accessibility cards

- **Level A** counts the level A criteria. **Level AA** counts A and AA together, as WCAG conformance does, so it is the same number as the Status page's Accessibility card.
- Each criterion's state is the one the whole system gives it, as on the Status card. A criterion counts once its result is known.

#### Numbers on other pages

- **Components**, its Status column: Ready to fix when anything in Parity, Accessibility or Documentation is to fix, Needs a decision when something waits on a person, Done otherwise. The number in brackets is everything open.
- **Products**: a release is Behind, Up to date or Not known (no release, or the system's newest is not known or was read earlier). The newer release is said under Behind, dimmed.
- **Requests**: Asked by counts the prototypes that asked for it.
- **Usage, Decisions and Tokens** list what there is. They have no score.

### What the page is checked for

Each of these is a finding that gives the same answer every time, and is tested with a mistake planted on purpose:

- A file the control center page links to that is not there beside it.
- A colour, text size, weight, line height, radius or space the page writes outside the template's own values, or a font that is neither the page's two nor the system's.
- A theme editor whose preview would open empty, though the system's code draws components.
- An accessibility problem in the markup of the control center page itself.
- A figure the page shows that the files the engine wrote do not bear out, counted again by a second path.
- A shadow on one of the control center's own pages cut by a box around it that clips, at a width or in a colour mode.
- A focus ring on one of the control center's own pages cut by a box around it that clips, so the keyboard's place is hard to see.
- Content on one of the control center's own pages that fills a rounded box's corner squarely, past its rounding.
- Words on one of the control center's own pages drawn over other words.
- A control on one of the control center's own pages drawn over another.
- Words on one of the control center's own pages drawn in a font the browser stood in for, because the font named did not load.
- A scrolling box on one of the control center's own pages too small to scroll through.
- A scrolling box on one of the control center's own pages that keeps the wheel at its end, so the page below cannot be reached.
- The end of one of the control center's own pages left under a bar fixed to the bottom, however far it is scrolled.
- An error one of the control center's own pages reports as it opens.
- A part of one of the control center's pages that is not there, though the system has something to show in it.
- Two parts of one of the control center's pages out of the order they have on every system.
- A part of one of the control center's pages drawn with nothing in it.
- A token the map says leads nowhere though Figma gives its value, or one nothing uses sorted before those in use.
- A theme in the theme menu that the Themes page does not list.
- A product the theme editor's Preview menu leaves out with no reason given.
- A component the theme editor's preview draws that its Components list leaves out.
- A panel of the theme editor that opens with nothing in it.
- Activity starting where this copy of the repository begins, later than the system's own history, and not saying so.
- Something on one of the control center's own pages drawn past a phone's edge, with no way to scroll to it.
- The menu button on a phone over a page's title, or not level with it, at the top or once scrolled.
- A filter's list on a phone with its search over its first item, cut by the row it opens from, or running under the foot of the screen or past its edge.
- Rows of a table that read the same on a phone, because the column that tells them apart is left out.
- A table's rows that open on a phone with no arrow to say so.
- A column of a table on a phone with most of its values cut short.
- A row of a page cut at its side on a phone with no fade to say there is more, or that loses its fade while one of its lists is open.
- A component's picture cut by its own edge on a phone, when drawn smaller it shows whole.
- A page's first filter on a phone starting off the page's margin, where the rows under it start.
- The dots under a page's cards on a phone at another distance from the cards, or from what comes next, than on every other page.
- A filter's list that brings the keyboard up over it as it opens on a phone, before its search is tapped.
- A component's picture on the Components page that shows nothing.
- A component's picture on the Components page cut by the edge of its tile.
- A component's picture on the Components page with too little room round it.
- A component's picture on the Components page that sits off the middle of its tile.
- A component's picture on the Components page with a button holding nothing, or without the words or the picture nearly all its other cases have.
- A component's picture on the Components page with an image of its own that never loaded.
- A component's picture on the Components page with words drawn under another of its parts.
- An icon on the Iconography page whose file names no colour, drawn in another colour than the words beside it.
- An icon on the Iconography page drawn far larger than an icon, or past the edge of its cell.
- The system's icon drawn large on the Visuals page with no line to see.
- A sample on the Typography page too large to say its first four words, with columns of values still beside it.
- A menu, title, filter bar, table head or notice that stays in place while one of the control center's own pages scrolls, and is see-through, so the rows are read through it.
- A colour or size on one of the control center's own pages taken from a variable that has no value there.
- Words on one of the control center's own pages in the colour of what is behind them, or a preview standing on the ground of another theme.
- A component's preview with a tall band where nothing is drawn.

The last thirty-one are read from the pages themselves. A full build (`--control-center`) opens each page its menu links to, as a person does, at each of your system's breakpoints, in light and dark. Then it reads them again in each other theme the page offers, at the narrowest and the widest of them, with one component's page for them all. The page is served as your team opens it, never read from the disk. Each check is first tried on a page planted with its own fault, and one that misses it is said as not proved on that run rather than read. It needs Chrome, and turning off the browser's checks of the control center (`"a11y": { "controlCenter": false }`) turns these off too.

## Try components in a playground

Each component's page opens on its Playground: the component drawn from your own markup and CSS, with Figma's props as dropdowns, every state and your modes. Its properties are at the left, with Variant above them. The stage's tools run down its left side (the size mode, Resize, Inspect, Slots where there are any), its own actions (Open, Play) sit at its top right, the colour mode at its bottom left and the zoom at its bottom right. Each tool is an icon named on hover. At the right, one at a time, the tokens behind what is drawn (open at first), its layers and the code to copy.

- **Live from your Storybook.** With a Storybook built to files, the Playground draws each component as its story does, its own script running: a disclosure opens, a menu drops down, a switch switches. The controls set the story's args through Storybook itself, so the story is never reloaded and nothing flickers. The Storybook is published beside the control center, in its `storybook/` folder.
- **Or from where you host it.** With no build beside the code, `storybook.url` in `ds-config.json` names the address your Storybook is published at. The Playground draws each story from there, its controls still setting the story's args through Storybook's own channel. Inspect reads the control center's own copy of the component there, since a page at another address cannot be read.
- **On a narrow page.** The columns stack under the stage, and one switch under it shows one of them at a time: Properties (open at first), Tokens, Layers and Code. Wide, Properties keeps its own column and the switch has the other three, Tokens first and open.
- **Layers.** Beside Properties, Tokens and Code, a fourth view shows the component's parts as a tree, named as Figma names them (else by their class). The pointer on a layer outlines it in the stage; a click picks it in Inspect. A part that is another component of your system (a Button in a modal) is marked with the menu's component mark, opens one level and links to its own page: it is edited there, never here.
- **Inspect.** Outlines each part, padding and gap. Click one (in the stage or in Layers) and the column follows it: its name at the top, large, under its path (a click there, Escape, the empty stage or the top layer go back to the whole; another component of yours shows its mark and a link pill to its page), Layers selects it, Tokens shows its values (`padding · --padding-s · 8px`) and Code the rules of your CSS that draw it. Properties never change with what is picked, and can still be set while you inspect. Click inside a part to go one level deeper. Zoom in or out at the bottom right (− the value +, and an arrow back to 100% once changed), or with Ctrl or Cmd and the scroll wheel (a trackpad's pinch); Done inspecting puts it back to 100%. Hold Space and drag over the stage to move around it, as in Figma (never while typing in a field). The Slots button shows or hides the slots here too. The stage's own background shows through. A live story is inspected where it is drawn, with the styles only its own page has, and is not zoomed. A Web Component is read through its shadow root, in the stage and in Layers alike.
- **Figma beside the code.** Off unless `controlCenter.figmaCompare` is `true` in `ds-config.json`. Then a Figma button shows Figma's image of the variant you set, beside the component or over it with a slider. The images come from `.design-system-engine-refs/` or, with `FIGMA_TOKEN` in `.env`, straight from Figma.
- **Width.** Set on the component itself. Resize, in the controls at the top of the stage, shows a handle on either side; drag one to make it wider or narrower. A drag near a breakpoint your Figma file gives (Phone 350, Desktop 1680, else the ones your code names, else 375, 768 and 1280 pixels) lands on it. The handles stand on what the component draws, never at the stage's sides when its parts have a width of their own, and on everything a web component draws, not only the words put in it. Over a live story, they set the width of the story's own frame. Once the width is changed, Reset width under the component puts it back to Fit, as a double-click on a handle or turning Resize off does. Resize works while you inspect too: the handles sit on the inspected component.
- **Breakpoint.** When your tokens have no mode for each breakpoint, a menu in the stage's tools draws the component at each one your system names. They come from Figma or from your code, so a system with no Figma has them too: your tokens (`--breakpoint-md`), a `breakpoints` map in your JavaScript or Sass, a package of your own that exports one (such as `@acme/layout`), else the widths your media queries share. Your media queries apply at each.
- **Size modes.** When your tokens do have a mode for each breakpoint, choosing one also draws a component whose layout follows the window (a dialog, a page header) in a window that wide, scaled to fit the stage. A component no width query reaches stays as it is. A size Figma has and your code has only as a breakpoint can be chosen too.
- **Slots.** A component with a slot has a button for it in the stage's tools, under Inspect: a dashed box with a plus, shown pressed while slots are marked. An empty slot shows as a dashed box with its name, and the button hides that mark while keeping its room. A slot your markup already fills is marked only while the button is on, and in Inspect. Your media queries apply, and the address keeps the width.
- **The stage's mode.** The stage, its checks, the controls on it and a width's frame follow the mode you preview in, Light or Dark, whatever the page's own.
- **A stage you can size.** The component is drawn on a stage of a fixed height. Drag the grip at its foot to make it taller or shorter.
- **It works as in your products.** Your system's own scripts run (`systemScripts` in `ds-config.json`), a selection moves when you click it, and an overlay opens with its own animation.
- **Every framework's own motion.** A Vue component enters and leaves with its `<transition>`, an Angular one with the classes its `animate.enter` and `animate.leave` name, and a Lit component or a plain custom element with the animations on its `:host`. Hide, Show, Play entry and Play exit play each one.
- **A control for every prop, or why not.** Beside each option, on/off prop and text, two kinds have a control of their own:
  - **An icon.** Any of your system's icons, each shown beside its name, put where the component draws its own.
  - **A slot.** Sample text, nothing, or one of your system's components. The ones Figma prefers for that slot come first, and only those are offered when Figma says so. What you choose lands where your component puts it, what your example puts in its other slots stays, and the code writes it as your framework takes it (`<template #icon>`, `icon={…}`, `slot="icon"`).
  - **Words that come with a switch.** An error text or a warning text is a field. It shows once its switch is on, and waits for it. A field never waits for a switch the page has not got: it waits for the one option that brings its words, or is free.
  - **An option of a component inside.** Some of Figma's options are written, in your Code Connect file, on a component yours holds: a date picker's size is its field's size. Each is a control too, in React, Vue, Angular, Lit and plain Web Components. Choosing it draws the one inside that way, with the rest of what your story puts there as it was, and the code writes it where it goes (`<DatePicker><DateField size="s" />{…}</DatePicker>`). It opens on what your story shows, not on Figma's default. When the drawing holds no such component, its row says so. One that shows only beside another (tabs that fill their row, once they are contained) waits for that one. When your file writes the parts of one component and your page draws another that takes it all itself, the part's option is the drawn one's own, by its name (`label` on the header is the dialog's `dialogLabel`).
  - **A prop with no control** keeps its row, with a word or two and the reason in its i: it changes behaviour only, it takes a list or an object, your build left it out of the drawing. A switch that takes a value away says when the component then shows words of its own. A Figma property says which other control sets it, that using the component shows it, that the code has a prop of a like name nobody paired with it (**Not paired**: Figma's Alignment, the code's `align`), or that only Figma has it. The engine never pairs two by their likeness: your Code Connect file does. One its own build draws the same way every time says so, and is no control. A choice the drawing was given nothing for opens on **Not set**. A number the code takes offers 0, 1, 10 and 100, those of them that change what is drawn.
- **Its parts, as your own story shows them.** A component that holds others (tabs, a table, a menu) says little drawn alone. In React, Vue, Angular, Lit and plain Web Components it is drawn with the parts your own Storybook story puts in it. So is one that takes nothing between its tags and only has places with names (a panel's today and footer). The options stay the ones you pick, and a story is only read, never changed.
- **A dialog as it opens.** One your code sends to the page's body is drawn in its own stage, open, in all of them, never as the button that opens it.
- **A closed layer starts open.** A panel or a dialog that shows nothing while it is closed is opened the first time you see it, with its `open` switch on, so its Playground never starts empty, also when it fades away as its page opens. Switch it off and it stays closed, and the link you copy keeps it so. A menu or a list that shows its button closed starts closed.
- **Options said by name.** In Lit and Angular, an option your code writes as a name from another file (`TILE_SIZE.LARGE`) is listed by its real value.
- **Pictures too.** An image a component imports from your project is copied into the page, so it shows wherever the page is opened.
- **Two options together, as the component draws them.** Your own build draws each pair of options (a large size that is also disabled), in Vue, React, Angular, Lit and plain Web Components alike, up to 24 pairs a component and about 600 in all, so a large library's build stays short. Every option is in one pair before any gets a second. A mix your build did not draw is put together from each option's own drawing, and a line under the controls says so.
- **The lists a case needs.** A bar's tabs, a list's items: read from the component's own loop (Vue's `v-for`, Angular's `@for` and `*ngFor`, a Lit template's `map`), so it is never drawn empty. Its code writes them as that framework binds them (`:tabs`, `[tabs]`, `.tabs=${…}`, `tabs={…}`).

### What the Playground is checked for

Each of these is said when the control center is built, gives the same answer every time, and is tested with a mistake planted on purpose:

- A prop Figma or the code gives a component that its Playground has no control for, and no reason why.
- An option of a Playground control that its build drew other options of, never this one, so choosing it shows nothing new.
- A Playground control that opens on a value that is none of its own options.
- Two options of one Playground control that draw the same markup, so the code does nothing with the choice.
- Two options set together that the Playground does not show as the component itself draws them.
- A component that Inspect draws otherwise than the preview does, its parts or its styles left out.
- Code the Playground shows that, drawn by the component, is not what the preview beside it shows.
- A preview that says NaN, [object Object] or Invalid Date, where the component was given a value of another kind than its code reads.
- A token the Playground lists behind its drawing that, given another value, moves nothing the drawing shows.
- A value the Playground lists as bare that a token sets, so changing that token changes it.

The first four are read from the controls and from what your build drew. An option of a component drawn from its own markup and CSS is set on the page itself, in Chrome, and so is every icon and slot control. Two options are said to draw the same only when they look alike at rest, under the pointer, with the focus and with each other option on.

The code beside the preview is drawn again and compared: a component's tag by your own framework, given what the tag says, and HTML on the page. Where a tag leaves something for your product to give (`<Card>{…}</Card>`), what your own example puts there is used, so the rest of the tag is still checked. A tag that writes the same prop twice is a fault, named on the component's page. A component written before it (`<Card><Tile size="s" />{…}</Card>`) is the one your example already holds, set that way. What only the page decides is no difference: the side a tip opens to by itself, where a layer landed, a time shown or a document still loading. One your examples give nothing for is counted apart and never called a fault. The build says how many components each check read, how many pairs were drawn and what was left out.

The last two are about the tokens listed. With the options set on the page, the pairs and the code, they are read in Chrome, on each component's page as it opens, with the control center's own page checks: a full `--control-center` build runs them, and `"a11y": { "controlCenter": false }` turns them off with those. Each token listed is given another value on every element of the drawing, and something drawn must change. A bare value that a variable holds is tried the same way: when it changes, the list should have named that token.

## Ask your system in plain language

Early development. The control center's search answers questions as well as finding names. Search, first in the menu, opens a panel over the page with one field. Type a name and what it finds is listed as you type: components, tokens, rules and decisions. Type a question and an Ask button shows in the field: press it, or Enter, and the answer takes the place of the results. Before anything is typed, the panel suggests questions made from your own system's data, only ones it can answer, and Other ideas shows more.

- **In the page, with nothing sent.** It runs no model, downloads nothing and calls no server. It matches the question's words against what the page already holds, so it works offline and on a page opened from disk. The questions it could not answer are kept in that browser alone (its local storage), for the person to clear.
- **The system, from the page's own data.** Which component to use for a job, its props, its tokens, its accessibility, where it differs from Figma, its decisions, its history, whether it is being retired and what replaces it, and the products and components that use it. What only a component's file holds (what it is for, its rules, its mistakes) is read from the page's text twin beside it ([Read by machines too](#read-by-machines-too)). A browser lets a page opened from disk read no file beside it, so there those answers say less than on the published page.
- **The engine, from its own docs as the build read them.** Each build reads the README and every page under `docs/`, by heading, with the features page's parts, their stages and their checks, and the setup and audit pages' lists (what the engine needs, the gates it runs, the ways it reads Figma). It writes them into the page (`lib/ask-data.mjs`), so a count or a step it gives is what the docs said that day, and each answer links to the section it comes from.
- **Questions written for each section.** `templates/control-center/ask/section-questions.json` holds, for each heading of the docs, the questions people ask of it in their own words. A heading renamed or removed leaves its questions pointing at nothing, and `node lib/ask-data.mjs` lists them. A few answers are written by hand (`templates/control-center/js/40-ask-answers.js`), each linking to the docs that say the same.
- **The checks that fire most.** When the page's data counts how often each check fired, every feature is ranked from those counts. Otherwise the four it can count from the page are: parity, accessibility, the codebase rules and the Figma library rules. It is drawn with the page's own bars and counts.
- **Short answers.** A title of 25 words at most, then three sentences at most, as one paragraph or as bullets. A list of names, values or counts is never cut. An answer from the system's data ends with the date that data was read.
- **English and Portuguese.** A question in Portuguese is answered in Portuguese, its names and values as the data writes them.
- **For any system.** Nothing in it names one system: the components, tokens and words it knows are the page's own. `test/ask.test.mjs` asks a built control center the engine's questions and questions made from the system's own data, and a larger invented system's data its own questions.

## Track adoption across your products

How much of your system the products use, which release each one is on, and what they ask for. Three pages of the control center show it: Usage, Products and Requests. All of it is read from the products' code and git history, and nothing in a product is ever changed.

### What adoption is checked for

Each of these gives the same answer every time, and is tested with a mistake planted on purpose:

- A product on an older release of the system than its newest.
- A component of the system a product copied the styles of and then changed.
- A component a product built beside one the system already has.
- A file of the system's a product carries a copy of and changed.
- A token the system's theme has that a product's own theme lacks.
- A token a product's theme writes in another letter case or with another separator than the system's.

None of them is an error in the product. Each one is a need to ask about, or a decision to record.

### Usage

How much of your system the products use, and what nobody uses, so your team knows what matters most. Read from the same data as each component's Used in, so the page and a component never disagree.

- **Always in the menu,** below Requests. Until the products' code is read (each product named in `ds-config.json`), it says so in the empty state every page has.
- **Which products.** Every product on the Products page, whether its page is one file of the project (`paths.plugins`) or it is a whole repository of its own (`products.json`, or checked out beside the system). A repository's numbers are the very ones the Products page shows, and `--control-center --only products` updates both.
  - **What is counted.** How many times it uses each component, in Vue, React, Angular and Web Components alike, which files use it the most, and which release of the system it is on. The tokens it types too, in its stylesheets and its code: by custom property (`var(--ink)`), and by Sass name (`layout.$space-2`) in a file that loads one of your system's packages. A variable the product declares itself is its own, whatever its name.
  - **What it makes without the system.** Its hardcoded values, custom pieces and rebuilt components, each with its file and line, today and day by day, by the rules a product with one page is counted by. The options it sets on each component are counted for today.
    - A value counts only where it is written as a style (a stylesheet, a `<style>` block, a Lit `css` template, an Angular component's styles) and a token of the system holds it for that kind of property.
    - A class is led to its style through the file's own imports, else to the nearest stylesheet. Only a plain element counts (a `div`, a `button`). What a class does on a component is said in no file, so it is left out.
    - Files a product installs, builds, minifies, generates, copies from a library or tests with are never read.
  - **What is not counted.** Hardcoded values, when no token in the system's code has a value. Rebuilt components, when no component of the system is known by a class in its theme. The page says Not counted there, or leaves that card, filter or file out. It never shows 0 or Never for something nobody counted. An option the code decides as it runs is said that way, never as not set.
  - **With products of both kinds,** a card says how many products its number leaves out.
- **Filters.** Three on top: Date (from the day counting began, or any dates picked from a list or on a calendar), Product (all, or one) and Components and tokens. A switch at the top of the last one says what it is about: both, components or tokens, and the filter takes that name (Tokens: Unused). The list under it offers what fits: used, unchanged, changed (by a product), unused, rarely used (once or twice in all the products) and hardcoded for tokens, and for components also rebuilt (a product's own version of one), deprecated, custom (a piece of the product's own) and detached (in Figma), each once there is one. The cards, the chart, the table, the panels and the files use these same words. The left and right keys move the switch. With the switch on Both, a status only a component can have leaves the tokens out. The cards, the chart and the table follow all of them, except that the table always counts today. The address keeps them all.
- **The cards.** Four, each the same card as on the Status page: components, tokens, products and what is outside the system. The big number is the total: components used, tokens used, products using components, things found outside the system. It has no colour of its own. The bar under it, the one every card has, gives each part its share, and the words under that say every part (20 unchanged, 11 changed, 5 unused; for products, how many times each uses components). The foot says how the total changed over the range. With only tokens chosen, the products card counts token uses. The bar is always the number over it, whole: with Used picked, it is the used ones, unchanged and changed. A number with nothing to split, such as the unused ones, stands alone with no bar. A component is changed when a product styles it, a token when a product gives it another value of its own. A token is used when a product types it, or uses a component that carries it. A token a component in use brings with it is never rarely used.
- **Outside.** What the products make without it: hardcoded values (typed where a token of the system holds the same value), custom pieces a product drew itself, components of the system a product rebuilt as its own version (rebuilt), and layers detached from their component in Figma. A piece is a class of the product's own that gives an element a look (two of a background, a border, rounded corners and a shadow, and one set to nothing is none) with none of the system's classes on it. One that only places things is layout and is not counted. It is a lead, not a fault: a piece can make sense in one product only. The detached layers come from the screens read into the screen layout snapshot, inside the components they hold too. Until those screens are read again with this version, the row is left out rather than shown as 0. Figma keeps no history of them, so the engine reads the past from your repository: the snapshot is committed, and each reading in its git history gives that day's number, product by product. Days before the first reading that looked for them have no number, never 0. Run `--figma-screens` and commit the snapshot to add one. The card's change still leaves them out.
- **The chart.** What the cards count, day by day, read from each product's git history: a strip for each card, with the card's own colours and words. Each part is a line, with a square on each day it changed. The days outside the dates chosen go on beside it to the edges of the page, in the same colours but with no bars under them: after today, where the last 30 days were heading, and before the first day counted, level with the number it began with. A part with nothing on any of those days is left out. A component or a token several products use counts once. The days before today are read with the components' tokens as they are now. Point at a day to light it on every strip: the bubble beside it gives the numbers of the strip you are on, and a click opens that day in the side panel, with what changed since the day before first. On a touch screen, a tap shows the day, a finger dragged sideways takes it along the days, and the bubble's arrow opens it. Closed again, the day is still chosen. With the keyboard, the left and right keys move along the days, up and down between the strips, Enter opens the day and Escape lets it go. The dates stay under the filters as you scroll. Rarely used and deprecated are not counted day by day, so they have no chart.
- **The past of a product in its own repository.** Read from the history the engine keeps of it (about a year), with the same count as today's number, so the last day always matches the table. Each day is counted in the files that day had, and each import is followed there.
  - **A day a week for large products.** When counting every day would read more than 200,000 files in all, the chart has the last day of each week and today, for every product. The calendar offers only the days that were counted, and says so.
  - **Only the newest commit.** When a repository's history could not be fetched, the product has today's number and no change. It is never shown as if it had just begun to use your components.
  - **Files with no history.** A product given as a plain folder (an export, a download) has no past to read. Each build keeps that day's count in `.design-system-engine-out/usage-readings.json`, and the chart shows the days it was counted. Until there are two, the page says the day it was counted and that the chart starts with the next one. A count made by older rules of the engine is left out, since beside today's it would show a change nobody made.
  - **Counted once.** Each day's count is kept by its commit in `.design-system-engine-out/usage-days`, so the first build takes longer and the next ones count only the new days.
- **Export.** Saves CSV files for the product and the time range chosen: every day's counts (what is used, unchanged, changed, unused, rebuilt, hardcoded, custom and detached, and how many times each product uses components and tokens), a row for each product, component or token with the range's first and last day side by side, or everything outside the system.
- **Components and tokens.** One table for everything, sorted by name at first. Click Times used for the most used first. Times used is how many times it appears in the products' code. Used by names the products, the one that uses it the most first. A token that only comes inside a component shows a dash there, and names the component. Version is the release a component last changed in, as on its own page. When products are on different releases of the system, it says how many are behind, and the row's panel gives the version each product has. A component your system deprecated (its `status`, its Figma description or `@deprecated` in its code) says so beside its name, and the row's panel names what to use instead and the products still on it. Changed by names the products that change a component's look instead of using it as it is, or built their own version. The row's panel lists, for each product, each style it changes, from the system's value to its own, and where in its code. A style your system does not set says Not set, and one on something the product put inside the component says Added by the product. A product that repeats the system's own value changes nothing. It is read by the last full check. The name column has a search, and a name opens that component's or token's own details in the side panel. A component nobody uses says until when it was used, or Never. A row opens every use, what it is for, with a link to its line of code. For a component it also lists its options, and how many times the products set each. One nobody sets says Never set, and one the page decides as it runs says so, because the code alone cannot tell. A component counts each time it is put on an element, never for a rule in the styles or a comment.

### Products

The Products page lists every product that uses your system: the ones `ds-config.json` names, and any checked out beside the system. It shows them as a grid or a table, with a switch beside the title.

- **Each card.** The thumbnail of its hosted page (see Its picture), its name, the release of the system it builds with, and an **Open** button that opens the product in a new tab.
- **The table.** Product, Theme, Release, Version and Last updated, each column sortable. The components a product uses and what was found in its files are in its panel. They are counted by following each import to your component, so another library's component of the same name is never counted as yours. A product of several packages shows the oldest release any of them asks for.
- **Its theme.** For a system with themes of its own, each product says which one it uses, as a link to the system drawn in that theme. The engine reads it from what the product's code names, or from the values it was built with. When neither settles it, it says Not known, and you can write it once as `"theme"` beside the product's repository in `products.json` (one name or a list).
- **Its links.** The panel links to everywhere the product lives, its repository first. The engine finds the ones the product's own files prove are its own: its Figma Community page, its npm package, its page in the VS Code Marketplace or the Chrome Web Store, and the website in its `package.json`. Add any other in `products.json`, with the name you want: `"links": { "Documentation": "https://docs.example.com/lab" }`. What you write wins over what was found, and `false` takes one out.
- **Up to date or behind.** A product that builds with an older release than your newest is Behind. One whose release is not known says so.
- **When no version is written.** A product may install the system from a folder, from its own repository or by a moving tag such as `latest`. The Version column says which, never a version read out of it: A copy on one computer, Same repository, or Whatever is latest. The panel says the same in a sentence. One installed from a folder outside its repository is not ready to ship, and What to do says so.
- **A copy of the system.** Some teams copy the system's component files into each product to freeze it at a release, instead of installing it. The engine finds that copy by file, so it reads the same for Vue, React, Angular and Web Components.
  - **How it finds it.** It looks in the product for the folder that holds the system's component files at the same paths, and compares each file's content.
  - **Same file.** The product uses that component at the system's version.
  - **Changed file.** The product has its own changed copy. It shows in the product's components and in the component's Used in as drawn on its own, and counts as drift. The engine never changes the product's code.
  - **Which release.** The version the product records itself comes first (a `designSystem` field in its `package.json`). Otherwise the engine compares the copy with the system's tagged releases (its git tags) and names the closest, with how many files differ from it. When the folder the project is built from is no git checkout (a plain copy of the system's files), the engine asks the system's own remote for its tags (`git ls-remote --tags`, with the `GITLAB_TOKEN` or `GITHUB_TOKEN` in `.env` for that host, the same way a product is fetched), reads them into a cache under `.design-system-engine-out/system-releases` (one shallow fetch, trees only, nothing pushed and nothing written to the system's folder) and names the closest from there. The remote is the folder's git `origin`, else the GitLab project the engine fetched the folder from. When it cannot be reached, the panel says so and why (no network, a token not accepted), never a guessed release; an earlier read of its tags still serves. A system that has no tags says so, and only the product's own record is read.
- **What the upgrade changes.** For a product behind a release that broke something, its panel says what to do in the code, why, and where, each with its file and line, instead of every file that names the component. The ones to check by hand are a list of their own. `--products` says the same in the terminal, with which release's files the product's agents read and what changed in them since ([Carried inside each release](documentation.md#carried-inside-each-release)).
  - **A default that changed** touches only the uses that leave the option unset.
  - **An option, a value or a state taken away** touches only the uses that set it.
  - **Options replaced together** touch only the uses that set all of them.
  - **Nothing to change** is said in so many words, so the product can move as it is.
  - **Could not tell.** A value known only when the page runs, or options passed on from elsewhere, is listed apart with the reason. It is never counted as safe.
  - **No answer yet.** A combination your products use that nothing says how to replace says so in its row, so you can answer it once for everyone. The row then says what to write instead (see [What to write instead](documentation.md#what-to-write-instead)).
  - Read the same way in Vue, React, Angular and Web Components (Lit and plain custom elements).
- **A theme behind the system's.** A product that carries a copy usually carries a generated token file of its own, which follows the system only when it is generated again. The panel's **Theme** section compares the custom properties the product declares (every CSS or SCSS file of it, not the copied component files) with the ones the system's theme declares.
  - **Behind.** Tokens in the system and not in the product's theme, with the count and the first names. A change to those tokens in the system does not reach the product until its theme is generated again.
  - **Written another way.** Pairs that differ only by letter case or a separator. CSS treats them as different tokens.
  - **Only in the product.** Tokens its theme has and the system's does not.
  - **Used and not declared.** Custom properties its code uses with `var()` that neither side declares. They are said as not declared by the theme files read, never as an error, since some are set in scripts or per component.
  - **Nothing said.** A product with no copy, no custom properties of its own, or a system whose theme declares none. The comparison is by name and the same for Vue, React, Angular and Web Components. It is part of the Products data, so `--control-center --only products` fills it.
- **Refresh only this page.** `--control-center --only products` fetches the listed products, reads their copies and releases again, and writes the new list into the last built page. It takes seconds and runs no audit, no accessibility step and no other page. The component usage counts and the pictures are the last full build's, so a product added since has no picture until the next full build. With no control center built yet it says so and asks for the full build once. `--add-product` runs it for you when a page is already built.
- **Private products.** A product on a private GitLab or GitHub is fetched with the `GITLAB_TOKEN` or `GITHUB_TOKEN` in your `.env`. It is sent only to that product's host, through git's environment, and is never written anywhere or printed.
- **The components it uses.** Its code's uses, each followed through its imports to the system's own component (see How a use is found in [Documentation](documentation.md#how-a-use-is-found)): a Button imported under another name counts, the product's own Button does not, and an Angular component chosen by an attribute counts too.
- **The files behind it.** A product with files the engine could not read says how many in its panel, by cause, with what fixes each under What to do (see [The files behind the count](documentation.md#the-files-behind-the-count)).
- **Its panel.** A row or a card opens the product's panel: its thumbnail at the top, the same as on its card, the **Open** button, what it builds with, the components it uses (most used first) and how many edit-check findings stand in its files.
- **Its own versions.** A product that built its own version of a component the system already has, with nothing that says why, lists each one in its panel (see [Copies nobody recorded](audit.md#copies-nobody-recorded)): which component it stands in for, its file, since when and why it matches, with two choices, **Record why** or **Use the system's**. A product read from its repository shows no choices, since its code here is only a copy the engine reads: its team makes the change in its own repository. One with a reason recorded leaves the list. None counts as a finding.

#### Its own page

- **Found by itself.** A web build of its own (`web/index.html`) comes first. Then a Figma plugin's interface (the one its `manifest.json` names), then a framework's build (`dist/index.html`, an Angular `dist/<app>/browser/index.html`). Its source is never shown.
- **Opened in a tab of its own.** Open shows the page alone, the whole tab wide. The page runs in a sandbox: it reaches nothing of the control center's.
- **A plugin on the web.** A Figma plugin built for the web answers what it would ask Figma from your system's own data, so it opens whole. One built only for Figma waits on what Figma would answer.

#### Its picture

- **From its hosted page, when it has one.** Many teams host every prototype on one internal page. Give a product its link as `url` in `products.json`, beside its repository (`--add-product <repository> --url <link>` writes it, and a link alone is never taken as the product). The thumbnail is that page opened in Chrome at its address, in light and in dark, in one window size for every product (1000 by 620) at twice its size so it stays sharp. The card shows the one of the light or dark mode chosen for the system, on a background that follows the control center's own light or dark. A product with a link is pictured from that page only, since a local build of its source differs from the page that is deployed, and the engine never builds or installs a product's code.
- **Taken by the full build.** The full `--control-center` build asks each hosted page, or opens each product's own web page, and takes the picture. A Products-only refresh shows the pictures already kept and takes none.
- **A page that did not answer.** The panel says "the page did not answer" and why (a status of 400 or more, a host that is down, no answer in time), and the last picture of the same address stays, with its date. A new address is another page, so the old picture is let go.
- **A page that sends the browser elsewhere.** An address that ends on another site or on a sign-in did not answer with the product's page, so what answers is never kept as its picture. The panel says where it went. Choose a picture for that product instead (below).
- **No link: its own web page.** A product with no link is pictured from its own web page as it opens (`web/index.html`, the web build its own scripts leave), the same way, and its panel says so and where to give the link. With no web page either, it has no thumbnail, and its card shows a window's outline. A cover a product keeps of itself (`docs/preview.png`) is never taken for it.
- **A picture you choose.** For a product nobody can open without signing in, or with no page at all, give it a `picture` in `products.json`: an image in the product's repository, one beside `products.json`, or an image's address. It comes before its page's own picture, and fills the same window from its top left corner. A product listed by its folder in `ds-config.json` names its `picture`, and its page's `url`, in its entry there (`"products": { "gallery": { "dir": "../gallery", "picture": "shots/home.png" } }`). Its panel says it was chosen, since it is not the product as it is now.
- **Where Open goes.** A product with a link opens at that address, where your team hosts it (GitHub, GitLab or anywhere else). One with no link opens at a fixed address on the control center itself (`?product=` and its key), which you can reload, keep and send to anyone who can open the control center.
- **Tinted by its own app.** The window sits on a backdrop tinted with the colour the app shows most. An app that shows only greys gets the page's own.
- **Kept outside your repository.** The pictures and when each was taken are kept in the engine's output folder (`product-pictures`), never in the product's repository.

### Requests

What teams ask your system for, and what your team decided. Status is what the system owes itself. Requests is what others ask it for.

- **Always in the menu,** below Prototypes, since a prototype's check is where a request comes from. With none yet, the page says what it will hold, in the same empty state as Prototypes.
- **One request a need.** When a prototype needs something your system lacks (a component, an option, a token, an icon, a layout, a pattern), the check records it. Asked by ten prototypes, it is one request with ten askers, the most asked first.
- **From product pages too.** A gap the edit check finds on a product's page (a value your system has no token for) is kept as a request under that page's path, with no prototype needed. It leaves when the value leaves the page, or the page is gone.
- **Missing style values too.** When a component asks for style values none of your stylesheets declares, the prototype's check keeps them as one request for that component, with every value listed. It leaves when a prototype is drawn again and they are there.
- **Why it is asked.** A request's panel shows the reason each prototype wrote and what it looked at first.
- **Your team decides.** Each request is New until someone decides it: kept out of the system (with its reason), accepted in the product, accepted for now (with a day to look again), or brought into the system. `rms-design-system-engine --request "<key>" --decide out --why "…" --by "<who>"` records it in `design-system-engine-requests.json`, to commit.
- **Deciding from the page is coming soon.** A request's panel says what to decide, with a Coming soon label where its command will be.
- **One decision, three lists.** The same need can also stand in the proposals and the adoption plans. `rms-design-system-engine --needs` lists it once, and a decision there answers the request too ([What the products ask of the system](audit.md#what-the-products-ask-of-the-system)).
- **It closes by itself.** A request brought into the system is Built once no prototype or page lacks it any more. One accepted for now comes back on its day.
- **Agents are told.** A need kept out of the system is a decision every agent reads before it asks, so nobody asks for it again.
- **On its component's page too.** A request that names a component, as the nearest thing your system has or the thing a prototype uses meanwhile, shows in that component's Requests area: the Requests page's own table, chips and panel.
- **GitHub and GitLab need no tooling of yours.** Name the project in `ds-config.json` (`requests.issues`, else your `issues` project) and `--requests` opens one issue per open request there, with its key in the body. It looks for an open issue a person already wrote for the same need first, and takes that one instead of opening another. Each issue's state comes back as the answer: closed, or declined when it is closed as not planned (or labelled won't fix, on GitLab). An issue the engine opened for a request that is built, or that nobody asks for any more, is closed with the reason said. Issues are opened only where `writes.issues` lets the engine, never on CI. The token is `GITHUB_TOKEN` or `GITLAB_TOKEN` in your `.env`.
- **Your tracker stays yours.** The engine never talks to a tracker it does not know. `rms-design-system-engine --requests` writes the open requests, each with its key, to `.design-system-engine-out/requests/requests.json`. Your own tooling takes them to your tracker and writes its answers by key to `design-system-engine-requests.answers.json`: the state (open, closed, declined, or a duplicate of another key), the ticket's link and a reason. A request leaves the list when your tracker closes or declines it, or when no prototype lacks it, whichever comes first. A decline is kept as a decision, with its reason.

### A plan for each product

What the engine finds about a product becomes something its team can act on:

- [A product's way onto the system](audit.md#a-products-way-onto-the-system): the steps that bring it onto the system, each with who acts.
- [What the products ask of the system](audit.md#what-the-products-ask-of-the-system): one list of needs, from the requests, the proposals and the plans.
- [What a running product uses](audit.md#what-a-running-product-uses): the same questions asked of its running pages, when its code is out of reach.
- [A product's own health report](audit.md#a-products-own-health-report): how it is doing, each answer with its evidence.
