# Setup

How to install the engine, keep it up to date and run it, what it adds to Claude Code and how other AI tools reach it, and the files and settings it uses. What each part promises, and what to ask for it, is on the [features page](features.md#set-up). All pages: [technical documentation](README.md).

**On this page**

- [Install and update](#install-and-update)
- [Run it](#run-it)
- [Inside Claude Code](#inside-claude-code)
- [In other AI tools](#in-other-ai-tools)
  - [What the command line and MCP reach](#what-the-command-line-and-mcp-reach)
- [The files it creates](#the-files-it-creates)
- [Good to know](#good-to-know)
- [Environment variables](#environment-variables)

## Install and update

### What the engine needs on your machine

Two things are required. The installer refuses to go on without them.

| Required | Why |
|---|---|
| **Git** | The install is a clone, so updates are a pull and never a re-download. |
| **Node.js 22 or newer** | The engine talks to Chrome over Node's built-in WebSocket, which older versions do not have. |

Four more are optional, and each decides how much a run can see. The installer checks for them and prints the one line that installs whatever is missing.

| Optional | What you lose without it | How to get it |
|---|---|---|
| **Google Chrome** | Nothing is measured as a browser draws it: rendered parity, the accessibility check and every picture are skipped. | [Install Chrome](https://google.com/chrome), or point `CHROME_PATH` at the one you already keep. |
| **Firefox** | Rendered parity, the accessibility criteria a browser decides and the drawn prototypes are tried in Chrome alone, so what Firefox draws differently goes unseen. | [Install Firefox](https://www.mozilla.org/firefox/), or point `FIREFOX_PATH` at the one you keep. Safari needs nothing installed: turn its remote automation on once with `safaridriver --enable`. |
| **TypeScript 5** | Your components' JSX and props are read from their text alone, so fewer components are understood. | A project with its own `typescript` 5 is already fine. Otherwise `npm i -g typescript@5`. |
| **Playwright** | Nothing: the engine's own drivers open Chrome, Firefox and Safari. With it, WebKit runs headless on Linux and Windows too, Safari's engine on any computer, with no setting to turn on. | `node lib/playwright.mjs --fetch --browsers` in the engine's folder keeps a pinned copy in the engine's own cache and installs its Firefox and WebKit. A project's own `playwright` is used as it is. See [Playwright, when it is here](#playwright-when-it-is-here). |

> **Ask for TypeScript 5 by name.** A plain `npm i -g typescript` installs version 7, the rewrite, which reads no JSX. The engine treats it as no TypeScript at all rather than failing midway through a run, and says so.

### Playwright, when it is here

The engine opens every browser with its own small drivers, which need nothing but the browser. [Playwright](https://playwright.dev/) is free and open source (Apache 2.0), and when it is here it opens the browsers it has instead. Every check runs the same either way and gives the same answers.

- **Where it is found.** The project's own `playwright` or `playwright-core` comes first. After that the engine looks for its pinned copy (Playwright 1.65.2), kept in `~/.cache/rms-design-system-engine` and checked against its SHA-512. Nothing is put in your project.
- **What it drives.** Chrome is always the one on your computer. Firefox and WebKit are Playwright's own builds for its version, so they count only once they are installed (`--browsers`).
- **What you gain.** WebKit, Safari's engine, runs headless on macOS, Linux and Windows and can be put in light or dark. Rendered parity and the accessibility criteria a browser decides are then tried in WebKit by default, beside Firefox.
- **What a run says.** Its browser lines name the driver: `Playwright 1.65.2 (the engine's pinned copy): drives Chrome, Firefox and WebKit`.
- **When your computer's operating system is too old.** Playwright builds its Firefox and WebKit only for the systems it supports, and refuses the rest by name (`Playwright does not support firefox on mac12`). `--browsers` says so and leaves with nothing to fix: no download, no permission and no later attempt changes it, only a newer operating system or an older Playwright. Chrome is still Playwright's to drive, and the engine's own drivers open Firefox and Safari where they are, giving the same answers.
- **Turning it off.** `DESIGN_SYSTEM_ENGINE_PLAYWRIGHT=none` keeps the engine's own drivers, wherever Playwright is. A browser named by its own setting (`FIREFOX_PATH`, `WEBKIT_PATH`) is always opened by the engine's own driver.

### On Windows

Install from PowerShell, with no administrator needed:

```powershell
irm https://raw.githubusercontent.com/rafaelmatosdasilva/rms-design-system-engine/main/install.ps1 | iex
```

- **The same install as on a Mac or Linux.** The engine goes into `%USERPROFILE%\.claude\skills\rms-design-system-engine`, the skill's guide where Claude Code finds it, and the terminal command `rms-design-system-engine` into `%USERPROFILE%\.local\bin`, which is put on your PATH. Open a new terminal for the command to be found.
- **Chrome or Edge.** The engine finds either where Windows installs them (Program Files or your AppData). Edge draws pages with the same engine as Chrome.
- **A company's setup** passes its two values: `& ([scriptblock]::Create((irm <the installer's link>))) -Client <team> -Profile <the profile's link>`.
- **PowerShell, the command prompt and Git Bash** all run the command it writes. Git Bash is the shell Claude Code runs its commands in on Windows, so the installer puts a bash script beside the `.cmd` for it.
- **WSL** is Linux: inside it, run the bash installer above, as on Linux.
- **Proven on every change, and required.** The full suite runs on six Windows machines beside Ubuntu's for every pull request, and all six must pass before anything merges, as Ubuntu's do. The run fails if a single test is skipped. The tests that need Playwright run in a job of their own, on Windows too, and that job fails on any skip. The same run installs the engine from PowerShell, and from the bash installer inside WSL, and starts the terminal command (from PowerShell and Git Bash), the MCP server and the hooks.
- **The skill evaluation on Windows.** The guide's tasks run in Claude Code on a Windows runner (the Skill evaluation on Windows workflow, started by hand), scored as on a Mac. Its first full run passed 82 of 82 (22 November 2026).

### A company's own setup

A team whose setup lives in a profile installs everything with one line: the engine, the team's own command, a work folder and the token to reach their projects.

```bash
curl -fsSL <the installer> | bash -s -- --client <team> --profile <the profile's link>
```

- **It asks for your GitLab token** and keeps it only in that folder's `.env`, read without showing on screen. Nothing is passed on the command line.
- **The folder** is `~/<team>-design-system`, or wherever `--folder` says.
- **It ends where the work starts.** Your token lives in that folder and the engine reads it from where it runs, so the installer opens Claude Code there for you — or, with no terminal to ask in, writes out the line that gets there. It never leaves you to guess which folder to open.

### Staying up to date

The skill updates itself. Once a day, before an audit, it pulls the latest version and says so in one line.

- It only does this when the install is on `main` with no local changes, and never on CI.
- `DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1` turns it off.
- `rms-design-system-engine --update` updates it by hand, and `--version` tells you if you are behind.
- A new version is published on GitHub once a week when something changed, listing everything that went into it. A security fix, or a fix for a problem that stops people, comes out at once. Your install does not wait for either: it follows the latest code once a day, so a change reaches you the day after it is merged. Watch the repository (**Watch → Custom → Releases**) to hear about each version.
- `rms-design-system-engine --doctor` checks the install, axe-core included, and in a project says how many [layers of the agent harness](#which-layers-keep-an-agent-inside-your-system) are on. The install fetches axe-core, so the first accessibility check needs no network.

The install holds the engine without its own tests: about 30 MB on disk instead of 290.

- **Nothing is lost.** No check and no page reads the tests, and the install runs the same without them.
- **An older install drops them by itself,** at its next update, and says so in one line.
- **Your own work is never touched.** A copy with changes, another branch, a worktree or a stash keeps its tests, and so does any copy outside `~/.claude/skills/rms-design-system-engine`.
- **To have them there anyway,** run `git -C ~/.claude/skills/rms-design-system-engine sparse-checkout disable`. They stay from then on.

Keep a single copy. Link anything that needs the skill's files to `~/.claude/skills/rms-design-system-engine`, the folder that updates itself, instead of keeping a clone of your own.

## Run it

### Set up a project

The first time in a project, set it up once. It asks a couple of quick questions. The Figma file is optional: press Enter to set up from the code alone, and add it later with `rms-design-system-engine --init --figma-url=<link>`.

It writes your `ds-config.json`. A full example of its settings is in [ds-config.example.json](ds-config.example.json), and every setting is explained in `reference/config.md`.

```bash
cd my-project
rms-design-system-engine --init
```

Setup also adds the engine's [hooks](#the-hooks-keep-the-rules). To set up without them, add `--no-hooks`:

```bash
rms-design-system-engine --init --no-hooks
```

`"hooks": false` in `ds-config.json` keeps them off too. `rms-design-system-engine --install-hooks` adds them at any time, and `--remove-hooks` takes them out.

Setup ends with a first result, so you see what the engine is for before learning anything else:

- **One component, checked.** The one Figma and your code pair most fully, compared with Figma (`--first-result`, or `--first-result <component>` for another).
- **Its three main findings.** What fails first, one per check, each with what to do and where.
- **What to ask next.** Three requests to try, such as showing that component in the control center.
- With no Figma data yet, it says to run the first audit, which reads Figma, then shows the first result.
- With no Figma file, the first audit checks the code alone.

### Working alone

The engine runs the same checks for one designer as for a team. What only a team needs stays out until you ask for it:

- **No git hooks.** In a repository with no remote and one author, setup adds only the [hooks that keep the rules](#the-hooks-keep-the-rules) in Claude Code. The git hooks that warn before a commit and refuse a push come in by themselves on the first run after the project gains a remote or a second author. `rms-design-system-engine --install-hooks` adds them at any time.
- **No hooks at all, if you prefer.** `rms-design-system-engine --init --no-hooks` sets up without the Claude Code hooks either.
- **No control center until you ask.** Nothing builds one by itself. Ask for it when you want to see your system on one page.
- **One update a day.** The engine [updates itself](#staying-up-to-date) before a check, once a day, and only to code that passed the full test suite.

The installer ends by saying what it installed and what runs by itself. It installs no browser: the checks that draw components use the Chrome already on your computer.

### Which layers keep an agent inside your system

Access alone does not keep an agent inside your system. Five layers do, and each has to be switched on in the project. `rms-design-system-engine --harness` reads the project and lists them in the order they run, each on or off, with the one command or line that turns on what is missing.

1. **It looks before it builds.** The contracts and the component catalog an agent reads first, and each request routed to its recipe by the Claude Code hook.
2. **A way to ask.** `--query` and `--catalog` from a terminal, or the MCP server for a tool without one. Either is enough. It also says whether an instruction file (`AGENTS.md`, `CLAUDE.md`, Cursor's rules and the like) leads an agent to the system.
3. **Each edit checked.** The hooks in each agent tool the project uses (Claude Code, Cursor, Codex), and the git hooks at each commit and push.
4. **A second judge.** A model, apart from the agent that wrote the work, reads a change or a screen when you ask. It needs a model's command on your machine.
5. **A gate a person approves.** The engine's job on each pull request, and a change to the system held until someone else signs it off.

How it decides, the same way the [system health report](audit.md#system-health-report) does:

- **An MCP server counts when its file is there.** It is looked for in `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.gemini/settings.json` and `.codex/config.toml`, and the file each one names has to exist.
- **Some servers cannot be checked.** One that runs from a package (`npx`), in a container or on another address is said as not checked, never as missing.
- **An instruction file counts when it names the system.** It names the engine, the contracts, the design system in words, or one of its components in code (`<Button>`). One that only says "use tabs" does not count.

It only reads: nothing is installed or changed. `--harness --json` gives the same list as data, and `--doctor` says how many layers are on.

### A shadcn/ui project

- **Found from its `components.json`.** Setup says it is a shadcn/ui project and where its components are.
- **A registry too.** When the project publishes a registry, its components are the folder its `registry.json` lists.
- **Its tokens are the stylesheet it names.** The CSS `components.json` names (`tailwind.css`, such as `src/index.css`), with its `--primary` kind of variables, is taken as your tokens, with nothing asked.
- **Only when it holds tokens.** That stylesheet passes the same test as any other: custom properties in `:root`. One that only imports Tailwind is not taken, setup says so, and the files it found are asked instead.

### Tokens your product loads at runtime

Some systems do not declare their token values in a file in the repository: the product fetches a stylesheet per mode as it starts (`light_desktop.css`, `dark_phone.css`). Setup downloads every one it can reach and merges them into one local file, `src/styles/tokens.hosted.css`, each mode in its own block, and `paths.themeCSS` in `ds-config.json` names it.

Everything the engine measures is compared against those values, so that one file matters more than any other:

- **The address is kept.** `paths.themeCSSFrom` records where the stylesheets came from. One mode's address is enough — the engine asks for the rest by itself.
- **Only what your product loads.** An address written in a test or a story is never taken for one of them.
- **A run that measures finds it gone and takes it again.** The file is the engine's own, so it rebuilds it rather than measuring against nothing. A command that reads no token values (writing a CI job, adding a guidelines link) is not held up by it.
- **A run that cannot take it again stops.** Without the token values, every token reads as undeclared and every component as different from Figma: a page that says your system is broken when nothing is. The run says which file is missing instead.
- **The stylesheets are kept as they are published too**, in `src/styles/tokens.hosted.snapshot.json`, so [Download tokens](documentation.md#a-theme-in-your-own-token-files) gives you back the files you publish and not the merged copy.
- **Every scan checks them.** A code scan and a control center build ask for the published stylesheets again:

  | What the scan finds | What it does |
  |---|---|
  | The same files and values | Nothing, and says nothing. |
  | A value changed, or a mode added | Takes them and names the tokens that changed. |
  | Published another way (eight files that are now two, one file for everything, other names or another address) | Finds the files published now, reads how they are laid out, takes them and keeps their addresses in `ds-config.json`. It says what changed, and names any mode no file has any more. |
  | The files are gone and nothing answers in their place | Keeps the last values and says so, for you to give the new address. |
  | No answer (no network, a login page) | Nothing. The copy stays as it is. |
- **How the new files are found.** By the same name in other modes, by shorter names (`light_desktop.css` → `light.css`), and at the addresses your product's code loads. A stylesheet counts only when at least half of its tokens are yours.
- **Modes inside a file are read.** A dark mode by its selector or the computer's own setting, a size by its name. A width in a media query is told by its values: the block that says what your phone file said is the phone's. One nothing can tell is named, and its values are not read.
- **A system built from Figma is exempt.** When your tokens are written from Figma (`build: true`), the file they go into is not there until they are written, and the gate for it already lists what to write.
- **Ask for it any time** ([ask in Claude Code](features.md#set-up)), for instance when the hosted values changed and you want them now.

A file **you** named in `paths.themeCSS` is yours, not the engine's: if it is missing, the run says so and changes nothing.

### A Figma branch

- A branch link (`figma.com/design/<file>/branch/<branch>/...`) names the branch. Every read then follows the branch, which stays as it is while the main file changes.
- On a project already set up, `rms-design-system-engine --init --figma-url=<link>` changes only `figmaFileKey`. Refresh the Figma data next, so the snapshots come from the new file.
- Branches need a Figma Organization or Enterprise plan. A duplicate of the file works the same way on any plan.

### One Figma file for the system

The checks read the file `figmaFileKey` names. An agent may be told to build from another one, and then nothing it builds matches what is checked. Setup and every full run say when the project names more than one file for its system, with where each was named.

- **Where it looks.** `ds-config.json`, the instruction files agents read (`AGENTS.md`, `CLAUDE.md`, Cursor's rules, Copilot's and Windsurf's) and their MCP settings, each contract's Figma file, and the intent layer.
- **What counts as the same file.** A branch of it, and the upstream file `figmaSourceKey` names.
- **What it leaves out.** A link from an intent-layer page to one frame. It is an example, often a product's screen, and never names the system's file.
- **What to do.** Decide which file is the system's, then point every place the warning lists at it.

### Code on GitLab

The code can be read straight from GitLab instead of a folder, on gitlab.com or a company-hosted GitLab.

```bash
rms-design-system-engine --init --project=https://<your GitLab>/<group>/<project>
```

Add `/-/tree/<branch>` for a branch other than the default one.

- **Always the latest commit.** It keeps a mirror of the branch's latest commit beside where it runs, through the GitLab API, with no git, no clone and no SSH key. Every run asks GitLab for the latest commit first and fetches again only when the branch has moved.
- **You see what was checked.** The summary names the commit, `Code checked: GitLab <project> @ <branch> <commit>`, and says GitHub for a project read from GitHub.
- **Private projects.** Put `GITLAB_TOKEN` (a personal access token with the `read_api` scope) in a `.env` in the folder you run it from. For a company host, add `GITLAB_HOST=<host>` beside it. A run started inside the mirror finds them there too, in the folder that holds the mirror. The token is only sent to gitlab.com or that host, and never printed.
- **A Figma read is sent at once.** When Figma is read again (`--refresh-figma`, `--from-figma-cli`, or a whole capture through the session's Figma tool), the snapshots go to the team's snapshots store in the same run, so everyone's next run reads them and the control center's History lists the read. `--keep-snapshots` keeps them in this folder; `--refresh-snapshots` sends them later. A read that failed sends nothing (see Reading Figma, your way, under Good to know).
- **A shared store can live on GitHub too.** Point a store at a GitHub repository (`{ "github": "https://github.com/<owner>/<repo>", "path": "snapshots" }`) and the engine reads it with git, the same way you clone it yourself — no second API, no token of the engine's own. Writing back works the same way: there is no second API and no token of the engine's own, so what you may push is what GitHub already lets you push — your key, the branch's protection, your role. With no branch named, it writes to the repository's default branch.
- **Each commit says whose run made it.** A shared store is usually written with the team's own token, so without this every change looks like that token. The commit now carries the person who ran it as its author (the name their git uses, or `--by "<name>"`), while the token's owner stays the committer — so GitLab's roles and audit trail are untouched and you can still tell three people's runs apart.
- **No token? Your own git access is enough to read.** If you already clone your team's projects — over SSH, or with a credential helper — the engine reads the shared files that way and you need no token at all. It only does this where there is no token, so nothing changes if you have one, and it never stops to ask you for a password: if git cannot get in by itself, the run says what is missing and carries on. **Writing works the same way.** The engine builds the commit inside that mirror and pushes it, without checking anything out, so your folders are untouched. What you may push is still your host's to decide. On GitLab, a protected branch gets a merge request instead, as it does with a token: the engine pushes to a branch of its own and asks GitLab, through its push options, to open the merge request for a Maintainer to merge. On GitHub, a protected branch refuses exactly as it would from your terminal, and the run tells you what it said.
- **History without git.** The mirror has no git history, so the history the engine shows (each component's changelog, the reason a line changed, the commit an agreement records) comes through the same API. It is kept per commit in `.gitlab-history.json`, so a later run asks only for the files that moved. A team that keeps its snapshots in a store has each read of Figma there: every refresh it sent is one commit of the store, and each component's History lists the ones that changed it, linked to that commit (kept in `.design-system-engine-out/snapshots-history.json`, each commit read once).
- **When GitLab is down.** The run checks the mirror already there and says which commit it is.

Files the engine writes in the mirror (`ds-config.json`, snapshots, its output) are kept from one refresh to the next. Commands that only print (`--version`, `--route`, `--recipe`) never call GitLab.

**Your setup apart from the code.** Set `DESIGN_SYSTEM_ENGINE_WORKSPACE` to a folder and the engine's own files (the setup, the snapshots, the contracts, the history, the hand-back, the output) live there, per host and project, instead of inside the mirror. Each run puts them into the mirror before it reads anything and takes back what it wrote when it ends, so the mirror is only a copy of the code that you can keep in a cache (`DESIGN_SYSTEM_ENGINE_MIRRORS`) or delete. The first run with the setting moves in what your mirror already holds. If a run stops before the end, nothing is lost: the next run keeps the newer copy.

### Ask in Claude Code

The easy way is to ask in plain language. Every request is on the [Commands](features.md) page.

How a component's name is read.

- Spaces, capitals, dashes and word order do not matter, so *primary button* finds buttonPrimary.
- A word only one component has scopes the run to that one.
- A plural (*the buttons*) scopes it to every component with that word.
- A word several components share (*the button*, with buttonPrimary and iconButton) is asked about first, and nothing runs until you answer. Words for an aspect of the check (text, icon, state) never name a component.

When you ask.

- **One component, its own findings.** When you check one component, accessibility findings are listed only when they are about that component, in its own file or on an element that carries its class. A page that only uses it keeps its findings to itself.
- **The browser part needs your packages.** When the project's packages are not installed, the run tells you. Install them and run again.

### From the terminal

You can use the engine from any terminal, in two ways.

- **With your agent in the terminal.** Claude Code (`claude`), Codex or Cursor's agent, set up with the engine as above. Everything works as it does in its desktop window, because the agent is the same.
- **With the engine's own command, no agent at all.** Ask in plain words, as you would in Claude Code. This suits people who want no AI in the loop, and scripts.

```bash
rms-design-system-engine "check the button"
rms-design-system-engine "what does the badge do"
```

With no agent, nothing spends AI tokens: every check, every answer and the control center are the engine's own code. What needs an agent is said when you ask for it: applying a fix for you beyond the patch the engine offers, or generating something new (code, designs in Figma, guidelines). Figma is read through a tool the engine runs itself, figma-cli with Figma Desktop open or Figma Console MCP, both free. A `FIGMA_TOKEN` in `.env` reads the components and pictures the Figma API gives, never the variables.

To see what the engine holds a design system to, without asking in words, list its rules and checks:

```bash
rms-design-system-engine --rules
rms-design-system-engine --rules figma
rms-design-system-engine --rules contrast --json
```

The first lists the engine's own rules and every check, by part. A word keeps what mentions it (a part's name, or a thing a check finds), several words keep what mentions any of them, and `--json` gives the same list for a script. A word nothing mentions lists the parts that hold checks and leaves with an error. Your team's own rules, read against each other, are `--prototype --rules`.

To ask what the engine checks, give it the whole question, in quotes:

```bash
rms-design-system-engine --rules "does the engine flag tokens nothing uses?"
rms-design-system-engine --rules "does it flag near duplicates, or only values that drift from the code?"
```

It needs no project and no setup. Questions the engine has a written answer for get it in a few plain sentences, with the page that says it in full, however they are worded, in English or Portuguese. Other questions get the few checks that mention their words. A question nothing answers says so, and leaves with an error. In Claude Code, asking it in your own words does the same.

With the engine's own command:

- **The same road as in Claude Code.** The request is routed to the same recipe and the same command an agent would run.
- **It asks what it needs**, one question at a time, with the default shown, and puts your answer where the command needs it (a Figma link, a folder).
- **Enter leaves out what is optional.** A question that may be left out says so. With no Figma link, setup goes on from the code alone and says how to add Figma later: `rms-design-system-engine --init --figma-url=<link>`. With no link to written documentation, it goes on without one.
- **A question it cannot do without is asked again** when the answer is empty, such as where the code is. After three empty answers it stops. Ctrl+C or Ctrl+D stops it at any question. Either way it runs nothing more and prints the command to run yourself.
- **It follows each next step by itself**: when a command's next step is another of the engine's commands, it runs it.
- **A question gets an answer, not an audit.** "How many components are there?" is answered by the control center's Ask, from the page already built. When it does not know, it says so and starts nothing.
- **It stops where you decide**: a commit, an approval, a fix to make, or a step in Figma, said in plain words.
- **It shows a fix as a patch** and applies it with `git apply` only on your yes. When your request asked for that one change ("fix it in the code"), the request is the yes, as in Claude Code. A patch with more than one change is always asked about.
- **It changes Figma only on your yes**, and only through a Figma tool the engine runs itself (Figma Console MCP, set up in the project or for you). It then writes the way back and reads Figma again. With no such tool, it says what to connect.
- **New code written from words goes to your agent.** Building a component from Figma or a page from a sentence needs a model, and the engine has none. So that step is handed to the agent you set up with the engine (Claude Code, then Codex, then Cursor), on your yes, or with your request as the yes when it asked for that code (a build, a prototype, a file to write). The engine then checks what the agent wrote. A file your request asks to have written is written before the step that checks it. It never installs an agent. Claude Code there needs a login of its own the first time (`claude setup-token`). With none set up, it says what to build and how to check it. `DESIGN_SYSTEM_ENGINE_AGENT=claude|codex|cursor|none` picks one, or none.
- **Words to write go to your agent too.** A request to write a component's usage guidelines or its documentation runs the engine's check, then hands the writing to your agent the same way. With none set up, it says so, and names what the engine drafts on its own: `--pages-to-write` lists the pages still to write, and `--prop-descriptions` drafts a line for each prop that says nothing.
- **It says what is left.** A request it cannot finish without an agent ends by saying so, never on a check as if that were the answer. A step that needs Figma names the ways a terminal reaches it (figma-cli, Figma Console MCP or `FIGMA_TOKEN` in `.env`), and a check of one component hands back a patch for that component only.
- With no terminal to answer in (a script, CI), it takes each default and leaves out what is optional. At the first question it cannot do without, it stops with an error and prints the command that takes the answer, such as `--init --project=.`.

The same requests as terminal commands, for scripts and CI.

```bash
rms-design-system-engine                       # the whole design system
rms-design-system-engine --component input     # one component (or a few: input,button)
rms-design-system-engine --check-ui ui.json     # check a UI an AI tool generated against your components
rms-design-system-engine --query badge          # one component or token, names written exactly; a colour by its look or meaning (--query green, --query success) lists the system's tokens that are that colour, or says it has none; a token says what it is for (its Figma description), a text colour also lists the surfaces it can be read on; a name it does not know finds the closest by spelling, by its words and by what each is for ("main action"), and says what to ask next
rms-design-system-engine --component chip --baseline --findings --match radi   # accept one known difference (the chip's radius) as debt; everything else keeps failing
rms-design-system-engine --keep --component chip --match height --reason "the product needs a larger tap target"   # keep a difference on purpose, with its reason
rms-design-system-engine --only accessibility   # only the accessibility check
rms-design-system-engine --only parity          # every check against Figma, without accessibility
rms-design-system-engine --only 3               # one gate by number, or by name: --only "token values", --only states,props
rms-design-system-engine --a11y-no-worse        # after the audit on a merge request: fails on an accessibility blocker the base branch did not have
rms-design-system-engine --pictures             # after the audit on a merge request: which components draw differently from the base branch's last build
rms-design-system-engine --contract-changes     # on a merge request: what it changes in each component's contract, failing on a breaking change nobody accounted for
rms-design-system-engine --code-connect-draft   # a draft Code Connect file for each component that has none, in .design-system-engine-out/code-connect-drafts
rms-design-system-engine --agent-files          # what an agent reads, inside each release: one folder for the package, as a patch
```

- `--only` runs that part and nothing else, and the summary says so, so a part never reads as the whole system passing. A word it does not know prints the list of gates.
- `--baseline` needs the whole run.
- Every option is in `reference/usage.md` (`rms-design-system-engine --reference usage`).

`rms-design-system-engine --help` lists every command, each with what it does, and checks nothing.

### Figma quota

A Figma seat has a limited number of API calls a day or a month.

- Each refresh says how many calls it made, and asks each thing once.
- It is skipped when the Figma file has not changed since the last complete refresh (one call to check). `FIGMA_REFRESH=force` refreshes anyway.
- When Figma answers with a limit, the refresh stops at once, says how long to wait, and keeps the snapshots as they were.

## Inside Claude Code

The engine makes the decisions, not the AI model, so it behaves the same on a small model as on a large one.

### Every request is routed

`--init` adds project hooks (`.claude/settings.local.json`, never committed). With them, each `/rms-design-system-engine` request arrives already matched to the right recipe and the exact command to run, with the words to use for what the tool cannot do. It never changes a value in Figma and never fakes a Figma refresh. The one write to Figma is the engine's own `--figma-edits` script, run only after you say yes.

### The hooks keep the rules

- A Figma snapshot is never edited by hand.
- The AI asks you before a commit, a push, a `ds-config.json` edit, or a code change you did not ask for.
- When a request needs a sentence said as it is (the Figma data was not refreshed) and the AI's reply leaves it out, the hook sends it back once to add it.
- **The AI cannot make a check pass on its own.** Accepting a difference as debt (`--baseline`, or editing `design-system-engine-baseline.json`), keeping one on purpose (`--keep`, or editing `design-system-engine-kept.json`), adding an exception to `design-system-engine-map.mjs`, or replacing an approved picture in `.design-system-engine-refs/` waits for you, unless your latest message asked for it. `design-system-engine-agreed.json` is written by the audit alone.
- **A grade is yours.** A prototype's problems get a grade proposed, and only a reviewer, by name, gives one (`--grade`). The AI asks before it writes one you did not give.
- **A lesson's answer is yours.** `--lesson-answer`, or an edit to `design-system-engine-lessons.json`, waits for your yes or no.
- **A change to the system waits for a sign-off.** An edit that adds a token to the theme, an option to a component or a new component is held until someone signs it off. The agent that made it never does: see [A second reviewer](#a-second-reviewer).
- **A new component is shown beside the ones you have.** A new component file written where your components live (Vue, React, Angular, Lit or a plain custom element), or a new component in a Figma spec (`--spec`, `--figma-build`), is held with two things to see before the yes:
  - the components you already have that overlap it: the same parts (the components it holds), the same purpose (what its markup is for, or the words of its page) or most of the same options;
  - the states it lacks that its kind owes: a field's error state, a switch's on state, and any state most of your components of that kind have.
  - A file that only places your components, with no prop and no style of its own, is a page, not a new component. One that reads as a part of another is said to be one.
  - `--sign-off` alone lists both under each change still waiting, and a sign-off keeps what it was given knowing.
- **A shared token keeps its value until someone decides.** An agent fixing one button can change a token's value and recolour every card that uses it. An edit that gives an existing token another value is held too, and the hold says:
  - what the token reaches: the components the last control center build saw using it, directly or through another token, and the products that use those;
  - the way out for one component: the component's own token, when it has one, so the shared one stays as it is;
  - how to sign it off when the change is meant for all of them.
- **What passes.** A value Figma gives that token (the parity fix the audit asks for), and a token one component at most uses. Before the first control center build the engine cannot say what a token reaches, so it holds the edit and says so.

### A second reviewer

The agent that made a change to the system never signs it off. Someone else reviews it first.

- **Who made it is written down.** When the hook holds the edit, it keeps the agent's session with it (`.design-system-engine-out/held-for-sign-off.json`, the engine's own file). A change in Figma keeps who asked for it the same way.
- **A person signs it off.** `rms-design-system-engine --sign-off "<what>" --by "<who>"`, with the name the person gives.
- **The author is refused.** A sign-off is refused, with the reason, when the reviewer is the one who made the change: the same name, the same agent session, or an agent's own name where a person's goes.
- **Or a second agent reviews it.** `rms-design-system-engine --second-review "<what>"`, run from another agent session, runs the engine's checks on the change again: the edit check on what it adds, a token whose value the theme already has, an option the component already has written another way, a new component that overlaps one you have or lacks a state its kind owes, and what a change in Figma still has to answer or breaks. It records itself as the reviewer.
- **Some changes always wait for a person.** A removal, a rename, a breaking change or one of high risk, whatever the setting.

`review` in `ds-config.json` sets who may review:

| `review.second` | Who signs it off |
|---|---|
| `"person"` (the default) | A person. A second review still runs, and its findings wait for them. |
| `"agent-or-person"` | A person, or a second agent review that finds nothing. |

**Who may sign each kind of change.** `review.approvers` names them per kind: a new token, a component's new option, a new component (`component`), a new value for a shared token, an exception, a new reference picture, or any change an agent made. Without it, your repository's `CODEOWNERS` decides for the file that changed. Anyone else is refused, and the run's summary lists each change still waiting with who may sign it. The full list is in [the configuration reference](../reference/config.md).

The sign-offs keep who made each change and who reviewed it (`design-system-engine-signoffs.json`). `--sign-off` alone lists them, and the control center's Activity shows both names on each one, and on each change in Figma.

### Every UI edit is checked as it is made

After the AI edits a style, markup or component file, the hook reads only what that edit added and hands back anything the design system does not have, with the right name.

- A colour written by hand (hex, `rgb()`, `hsl()`, `oklch()` or a name like `green`), with the token that has it.
- A padding, gap, radius or font size written by hand, with the token that has the value or the nearest ones.
- A token declared nowhere, and a prop name or value a component does not take.
- In a Tailwind project, a class with a value in brackets.
- An accessibility problem it added, such as an icon-only button with no name, an image with no alt, a clickable div or a removed focus outline.
- A comment that switches a check off (`eslint-disable`, `@ts-ignore`), with the rules it names.
- An import from the library your system replaced, or from inside the system's package (`imports` in `ds-config.json`), with the import to write.
- A component put inside another the way your system never does, with where it goes instead.
- A class rule that nearly copies one of your components.
- A focus trap, a dismissal on a click outside, a panel placed beside its control or arrow keys written by hand where a library your project already installs gives it, in a component's script too (Angular, Lit, a custom element). Advice: a push never refuses it.
- What a [lesson](creation.md#lessons-a-correction-becomes-a-guard) became a check for: a prop combination or a value a person corrected before.
- What a rule of your intent layer became a check for, once you said yes: also a prop or slot a component always has, and at most so many of a component on one screen.
- An option your team [ruled out](documentation.md#ruled-out-and-back-again), written back: a value added to its component's own file, or a token declared again, with the decision, when and who. The AI asks you before writing it.
- A token other than the one your team [chose](documentation.md#still-true-followed-and-without-contradiction) for that part of a component, with the decision, when and who.

It reads the files of your system and of each product listed beside it (`pluginDirs` or `products`), and knows each component by the tag your code gives it (`AcmeButton` for `button`).

The AI fixes it before moving on. The check is silent when the edit is clean, and never flags your own components, token definitions, comments or data. `"editCheck": false` turns it off.

**A loop goes to you.** When the AI edits the same file three times in a row and the check answers the same way each time, its fix and the check do not agree. The third time the hook stops saying "fix it": the AI hands the finding to you instead, with each finding, what it tried in each round and what the check answered, and never changes the code only to make the check pass. A round whose findings changed is progress, and starts the count again.

**What each generated change cost.** Each request that makes a UI edit is kept, on this computer only (`.design-system-engine-out/generations.jsonl`):

- the rounds it took (each UI edit checked is one) and the time from the request to the end of the turn;
- the tokens the conversation's transcript reports, when it reports them;
- whether its first check passed, and whether its last one did.

`rms-design-system-engine --generations` gives each week's total beside the share that passed, first time and by the end. A request that took five rounds or more, or never passed, is listed: it says the system lacks something, not only that the request was expensive. It works the same in Cursor and Codex.

### A short guide, recipes on demand

The AI reads a short guide, then only the recipe the task needs (`rms-design-system-engine --recipe` lists them). Measured on 20 real requests, every one was done right on both a large and a small model, at about a fifth of the cost of the old one-file guide (results in `test/skill-evals/RESULTS.md`).

- `rms-design-system-engine --guide classic` switches to the old one-file guide, and `--guide current` switches back.
- `--remove-hooks`, or `"hooks": false` in `ds-config.json`, turns the hooks off. Projects set up before a hook existed get it on their next run.
- `DESIGN_SYSTEM_ENGINE_USAGE_LOG=1` records which recipes and commands ran, in `.design-system-engine-out/skill-usage.json`. It is local only, and nothing is ever sent anywhere.

## In other AI tools

The engine is built for Claude Code, but its answers and checks work in any AI tool. Install it as usual (the installer puts it in `~/.claude/skills/rms-design-system-engine` and the `rms-design-system-engine` command on your PATH), then connect your tool one of two ways.

**What you get, and what you don't.**

- **You get** the answers about your system (each component's props, each token and what it is for), the check of a UI an AI tool built, and every audit the command line runs.
- **In Cursor and Codex you also get** the guide and the [hooks that keep the rules](#the-hooks-keep-the-rules), set up as below.
- **Measured in Claude Code and Codex.** The skill evaluation runs the same tasks in both. In Codex the guide in `AGENTS.md` passed 52 of 54 runs of the 18 guide tasks (Codex CLI 0.171.0). Cursor's measurement has started (see below), and how well the other tools follow it is not measured yet.

### In Cursor and Codex

Both read the guide and run the same guard as Claude Code, as their own hooks.

- **In Codex the whole guide is a skill.** When Codex is set up on your computer, the installer also puts the engine's guide where Codex reads skills (`~/.codex/skills/rms-design-system-engine`), and the engine keeps it current. Ask for it the way Codex asks for a skill: `$rms-design-system-engine audit the chip`. The engine routes a request asked that way just as it routes `/rms-design-system-engine` in Claude Code.
- **One request for every agent.** A request that starts with the engine's name alone (`rms-design-system-engine audit the chip`) is routed in each of them too: by the hooks in Claude Code and Codex, and by the guide in Cursor. That is the form the control center copies, so a request copied from it works in whichever agent you paste it, and the page never asks which one you use.

In the project, run:

```bash
rms-design-system-engine --agent-rules --write
rms-design-system-engine --install-hooks --tool cursor,codex
```

- **The guide.** The first command writes the engine's section into the instruction files the project already has, or into `AGENTS.md`, which both tools read, when it has none. A project with a `.cursor/rules` folder also gets `.cursor/rules/design-system.mdc`. To choose the file yourself, use `--write=AGENTS.md`. It tells the agent to route each request first (`--route`) and follow what it prints, the same recipes Claude Code follows.
- **The guard.** The second writes `.cursor/hooks.json` and `.codex/hooks.json`. Name only the tools you use. A project that already has a `.cursor` or `.codex` folder gets them with every `--install-hooks`. Hooks you wrote there are kept, and both files are added to `.gitignore`, since they hold this machine's path to the engine.
- **Trust them once.** Cursor runs a project's hooks in a trusted workspace, in the editor. Its command-line agent (`cursor-agent`) ran none in our test, project or user hooks alike, so there the guide in `AGENTS.md` works alone. Codex needs two trusts, in this order:
  1. **The project.** Open `codex` in the project and choose "Trust and continue". Until the project is trusted, Codex skips its `.codex` folder with only a warning, so no hook runs and nothing is checked.
  2. **The hooks.** Type `/hooks` and trust each one.
- **Trust a new one after an update.** Codex remembers each hook by its place and a fingerprint of what it runs, and skips any hook it has not trusted. Interactive Codex says so when it opens ("Hooks need review"), but `codex exec` skips them without a word. An engine update leaves the hooks you trusted exactly as they were and adds a new one beside them, so everything you trusted keeps working. Open `/hooks` and trust the new one, or that check alone is skipped. Codex may also ask about the folder again, and saying yes keeps what you trusted before.
- **Let the engine leave Codex's sandbox.** By default Codex runs commands in a sandbox with no network, where Chrome cannot start, so nothing is measured in a browser and Figma cannot be reached. The engine then starts no browser at all, and its `NEXT:` line asks the agent to run the same command again outside the sandbox. Approve that request when Codex asks.
- **Shell edits are checked too.** Codex often edits a file with a shell command such as `sed -i` rather than `apply_patch`. The guard judges such a command the same way as a patch, and the check after an edit runs on each file the command wrote.
- **The engine's report is read whole.** Its summary, and the differences a browser measured, come at its end. So the guard refuses an engine command piped into `head` or `tail`, in every tool, and asks for the same command without it.

**Where they differ from Claude Code.**

- **Neither can ask you before a file edit.** Where Claude Code would ask, Cursor and Codex hold the edit and tell the agent why. Ask for the change in your own words and the agent can try again. Cursor still asks you before a command, such as a push.
- **Cursor routes from the guide, not the hook.** Its hooks cannot add the route to your message, so the line in `AGENTS.md` does it.
- **Measured in Codex, started in Cursor.** In Codex the 18 guide tasks passed 52 of 54 runs, with the short guide in `AGENTS.md`. The other sets (building from Figma, prototypes, the held-out tasks), and Codex with the whole guide as a skill, are still to be measured. The two misses were a browser finding left out of a reply, each time on a task that passed its other two runs. The run measured the guide alone: Codex runs no hook it was not told to trust, so the guard is checked separately, against what Codex really sends. In Cursor's agent the first 23 runs of the 18 guide tasks all passed, until its free plan's usage limit stopped the evaluation. The full measurement follows.

### Another tool with a terminal

Windsurf, Gemini CLI and VS Code's agent, like Cursor and Codex, can run commands, so they use the command line directly, as in [from the terminal](#from-the-terminal). Add this to the tool's own instructions for the project (`AGENTS.md`, `.cursor/rules`, `GEMINI.md` or `.github/copilot-instructions.md`), so the agent asks the system before it guesses:

```text
This project has a design system checked by rms-design-system-engine.
Before using a component or token, run: rms-design-system-engine --query <its name>
After building a UI, check it: rms-design-system-engine --check-ui <the file>
Never invent a component, prop or token the query does not list.
```

### What the command line and MCP reach

The command line reaches every feature. It is how an agent with a terminal, such as Claude Code, fixes your code and the Figma file, the fixes the control center sends it included. MCP answers and checks, and never changes your code or the Figma file. Its `audit` tool writes the engine's own outputs and, where `intentLayer.autoFix` is `"commit"`, commits the documentation fixes it is sure of, as the audit does at a terminal.

| Feature | Command line | MCP |
|:---|:---|:---|
| [Publish a living control center](features.md#publish-a-living-control-center) | Yes | No |
| [Check your Figma library rules](features.md#check-your-figma-library-rules) | Yes | Yes, in `audit` |
| [Lint your codebase rules](features.md#lint-your-codebase-rules) | Yes | One page at a time, with `check_ui` |
| [Measure Figma-code parity](features.md#measure-figma-code-parity) | Yes | Yes, with `audit` and `summary` |
| [Test accessibility](features.md#test-accessibility) | Yes | Yes, in `audit` |
| [Write component specs](features.md#write-component-specs) | Yes | No |
| [Maintain usage guidelines](features.md#maintain-usage-guidelines) | Yes | Checked, with `check_guidelines`; not written |
| [Follow your team's activity](features.md#follow-your-teams-activity) | Yes | Its decisions read, with `decisions`; not recorded |
| [Try components in a playground](features.md#try-components-in-a-playground) | Yes | No |
| [Ask your system in plain language](features.md#ask-your-system-in-plain-language) | Yes | Yes, with `ask` |
| [Design themes over your system](features.md#design-themes-over-your-system) | Yes | No |
| [Track adoption across your products](features.md#track-adoption-across-your-products) | Yes | No |

`rules` lists, through either way, what the engine checks.

### A tool through MCP

A tool with no terminal, or one you would rather connect through MCP, starts the engine's MCP server. It answers with nine tools: `ask`, `query`, `catalog`, `check_ui`, `rules`, `decisions`, `check_guidelines`, `audit` and `summary` (what each returns is in `reference/usage.md`, under The same answers through MCP). `rules` lists what the engine holds a design system to: its own rules for an agent and every check it runs, by part, each in one line. Give it words (`figma`, `contrast`, `variant`) to keep what mentions them. It is the same text `rms-design-system-engine --rules` prints, so an agent with no terminal reads what one with a terminal reads. `decisions` gives the team's decision records, their chain and any accepted record edited in place, and `check_guidelines` checks the intent layer's pages against the system (give it a page or a folder to check before it joins). `audit` runs the full audit and gives its report: it reads Figma and the code, may open a browser and can take several minutes, so give `only` to run some gates and `offline` to fetch nothing. It writes the engine's own outputs, never your code or the Figma file; where `intentLayer.autoFix` is `"commit"`, it also commits the documentation fixes it is sure of to the intent layer, as a terminal run does (`offline` commits nothing). It refuses in a project that is not set up, since setup asks questions: run the engine once in a terminal first. In each snippet, replace `<engine>` with the install folder (`~/.claude/skills/rms-design-system-engine` written out in full, since these files do not expand `~`) and `<project>` with your project's folder.

Claude Desktop (`claude_desktop_config.json`), Cursor (`.cursor/mcp.json`), Windsurf (`~/.codeium/windsurf/mcp_config.json`) and Gemini CLI (`.gemini/settings.json`) share one format:

```json
{
  "mcpServers": {
    "design-system": {
      "command": "node",
      "args": ["<engine>/mcp.mjs", "--project=<project>"]
    }
  }
}
```

VS Code (`.vscode/mcp.json`):

```json
{
  "servers": {
    "design-system": {
      "type": "stdio",
      "command": "node",
      "args": ["<engine>/mcp.mjs", "--project=<project>"]
    }
  }
}
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.design-system]
command = "node"
args = ["<engine>/mcp.mjs", "--project=<project>"]
```

Claude Code itself, when you want the server there too:

```bash
claude mcp add design-system -- node ~/.claude/skills/rms-design-system-engine/mcp.mjs --project="$PWD"
```

Restart the tool, then ask it something only the engine knows, such as "Use the design-system query tool to look up the button", to check it is connected.

## The files it creates

Commit the files it creates, so your whole team and CI check against the same design.

### What setup writes

Setup writes only what it can read. Before Figma is captured it cannot know which collection holds your colours or your sizes, your colour modes, or how your CSS names Figma's tokens. It lists them in `ds-config.json` (`figma.fromCapture`), and the first capture fills each one and says what it set.

It also looks beside the project for products that use the system. When the folder above holds more than 2,000 entries (a temporary or home folder), it skips that look and says so, and you name any products in `ds-config.json` → `pluginDirs`.

The CSS naming is found by trying each way on your tokens, a group word Figma's names carry kept or not, camelCase split or not, and `/color` or `/default` kept (`--button-background-default-color`) or dropped.

### How Figma's values are kept

The capture keeps Figma's values as Figma resolves them.

- A token that points at a library's token is followed into the library. One whose target was deleted is reported as a broken alias.
- A colour with its own opacity keeps its alpha wherever it sits. The opacity may be a number or a variable, the file's own or a library's, read in each mode.
- A value Figma gave nothing readable for is refused by name, and the snapshot before it stays.
- A duration is kept in ms. A number token is read as seconds below 10 (0.3 is 300ms) and as ms from 10 up. A number that is not a duration (a scale, a spring's stiffness) stays a number.
- Each text style is kept under its full name, so `xl/regular` and `m/regular` stay two styles, in Figma's order, with its family.
- A text style field bound to a token takes the token's value in the mode your code's root shows (the mode `ds-config.json` sets on `root`). The value Figma keeps on the style is only the mode it last drew. The style records which variable each field binds (`vars`).
- A weight or an opacity is a plain number, never `500px`: its scopes say so, or a text style binds it as its weight.
- A collection `ds-config.json` names in `figma.collections` keeps its numbers and strings in `sizing` too, each in its root mode, so a value that is the same at every breakpoint is not lost.
- A component whose size is bound to a scale's token (`typography/s/font-size`) records the scale. Its contract uses that scale's style its weight names, else the regular one (`s/regular`).
- A collection that holds both colours and sizes keeps its colour modes' names for its sizes.

### Large Figma files

Nobody copies a value by hand. The engine writes a read-only script for one chunk at a time, small enough for the Figma tool's answer.

- `--capture-script vars 0` reads the tokens, text styles and effect styles.
- `--capture-script components sums` reads the components' checksums, then `--capture-script components next` reads the components, one call at a time. Each component is put together in Figma with the recipes' own functions: sizes, padding, gaps, colours, every variant, the props, every raw value and the variables each state is bound to.
- Every answer passes through the agent twice, read and then saved, so each one is compact and near the Figma tool's cap of 20,480 bytes:
  - A token is a short record: an alias is the token's id, a colour its hex, a number the shortest decimal that reads back to Figma's exact value.
  - The components' facts travel compressed, since they repeat their token, layer and variant names. Each read takes as many as fit.
  - On a file of about 1,900 tokens and 200 components, that is about ten calls for the tokens and twenty for the components, where it was over a hundred and over two hundred.
- The engine reads each answer back into what Figma holds, so the snapshots are the ones the full answers gave, byte for byte.
- Each answer carries a checksum Figma computed over what it holds. The components' checksums are one per component, so one added while the capture runs moves no other.
- A large file's checksums come in several pages, each short enough for the Figma tool, and a component too large for one answer comes in several.
- Answers saved before this compact form still read. When new checksums no longer match them, the import says which to read again.
- `--capture-import` checks every saved answer against it, names a chunk cut or changed while it was saved, and once all are there builds the snapshots: the structure, the props, the raw values, and the state tokens and bindings.
- A component's facts the capture does not read are kept. A component no longer in Figma is taken out, and the import names it.
- Each component's Figma page comes from the checksums. When the answers name none (answers saved before the checksums did), the page the file already held is kept, and the import names once the components left with none, whose specs then name no page.
- On a refresh only the checksums are asked, and only the components that changed are read again.
- Every path these commands print is the whole path, so it is right from the folder you ran them in, even when that folder only points to the project (`.design-system-engine-project`). The same holds for the other Figma reads that write a script (`--figma-effects`, `--figma-motion`, `--figma-examples`, `--figma-brands`, `--figma-screens`, `--figma-a11y`, `--screen-ready`, `--annotation-categories`).
- No script switches Figma's page: switching it is saved with the file, so a capture that only reads would still change it.
- You choose which pages are read:
  - `figma.componentsPage` names the page of your components, or a list of pages. Only those are read.
  - `figma.excludePages` names pages never read, such as an archive. They are not even loaded.
  - Both are in `reference/config.md`.
- With figma-cli connected, the engine runs the same scripts through it, so both ways of reading Figma give the same snapshots.
  - Browser Mode (`figma-cli connect`) is the way that needs least: it opens Figma in Chrome with a profile of its own, you sign in once and open the file. No plugin is needed and the Figma app is never changed.
  - Safe Mode needs figma-cli's plugin to reach this computer. Figma Desktop can refuse that (seen on 126.13.7), and the plugin's window then stays on *Scanning…*. Use Browser Mode there. When figma-cli is installed and Figma does not answer it, the engine says so.
  - figma-cli stops a script after 25 s in Safe Mode and 30 s in Browser Mode, and cuts an answer at 20,000 characters. The engine leaves a long read of the components running in Figma, asks for it until it is done, and fetches the answer in parts, so neither limit bounds what is read.
  - A call never starts a component when the slowest one it has read so far would take it past that time, so one heavy component set read last cannot run it over.
  - The first read of a file takes each component once, its checksum and what it holds together. A later read asks only the checksums, then what changed. This holds for every way of reading Figma, the Figma tool of your session and Figma Console MCP too: figma-cli is faster, never needed.
  - A read stopped part-way goes on from where it was when it is asked again within two hours.
  - One heavy component never ends the read. What no call can finish is read again without its layer tree, and if that is still too much it is left out, named, with what was saved of it kept. Every other component is read whole.
  - When figma-cli still stops a call for time, the call is asked again with half the time, down to one second, and the calls after it keep the shorter time. Each call still reads at least one component.
  - A busy Figma can make figma-cli lose its own daemon for a moment, after which the daemon refuses every call. The engine tries such a call again with longer pauses, and restarts the daemon once when it refuses figma-cli's token. Its plugin reconnects within seconds, with nothing to click.
  - figma-cli's plugin can also drop for a minute or more. On a large file, `figma-cli snapshot` reads every page in one script, which can run past those 25 s and take the plugin down. figma-cli then prints a line of its own (`✗ fetch failed`, `Plugin not connected`) instead of an answer.
  - Each call waits for the plugin to come back: it is asked again after 5, 10, 20 and 40 s, then every minute, for up to five minutes. Past that the read stops and says what figma-cli printed.
  - Only an answer is saved, never a line figma-cli printed instead of one. A chunk saved as an error would be asked for again and again.
- With [Figma Console MCP](https://www.npmjs.com/package/figma-console-mcp) set up in the project or for you, the engine runs the same scripts through it too, so there is no chunk to copy by hand:
  - It starts the server an MCP config names, for that read only, and stops it after.
  - The project's config is read first: `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.gemini/settings.json` or `.codex/config.toml`.
  - Then your own, where Claude Code, Cursor, Gemini CLI and Codex keep a server set up for every project: `~/.claude.json` (user scope, or this project's local scope, which comes first), `~/.cursor/mcp.json`, `~/.gemini/settings.json` and `~/.codex/config.toml` (or `$CODEX_HOME/config.toml`).
  - Found in none of them, the read says so and names every place it looked.
  - Its Desktop Bridge plugin, open in Figma Desktop, finds the server on its own within a few seconds, beside the one your Claude session runs.
  - Every script runs in the file `figmaFileKey` names, so another file open in Figma is never read.
  - No Figma token and no figma-cli are needed, and the snapshots are the ones every other route writes.
  - It works with the server's version 2 as it is, with no toolset to switch on: the engine only runs scripts (`figma_execute`), which stays on when that version leaves its other tools off.
  - It needs version 1.42.1 or later, since older ones stop every script after 30 s and a real file's components take longer. An older server is refused before anything is read, with what to do.
  - After updating the server to a new major version, import its Desktop Bridge plugin again: `npx figma-console-mcp --print-path` says where its manifest is.

### Every output says what it was built from

Every snapshot, the contracts and the control center record the code's commit (and whether it had uncommitted changes), Figma's file version or when Figma was read, and the engine's commit.

A run whose inputs are older than those of the output already there keeps that output and says so. `--force` replaces it. A run from the same inputs, or from two branches that cannot be ordered, writes as before.

### Where the engine may write, and where it must never

Until now the answer was the same in every project, and it was always the most cautious one: write a script, show it, ask again. One setting in `ds-config.json` now says it per place, and the whole engine reads the same answer:

| Place | What it holds |
|---|---|
| The design file | What Figma shows: a role, a name, an annotation, a component |
| The code the engine generated | The tokens, the contracts, the control center |
| The engine's own files | The authored contract, the structure contract's notes, the kept differences |

**Your product's code is not on that list, and never will be.** The engine does not change code people wrote. What it finds there comes back as a patch for a person to apply and as the difference on that component's page in the control center. At most it writes the intent layer; everything else it flags.

Each gets **yes** (write it, and say what changed), **ask** (show the exact change and wait for a yes, every time) or **no** (never: the change goes on the Status page, for whoever owns that place). A place with no answer is asked about once, and the answer is recorded, so every session and every run read the same one. `rms-design-system-engine --writes` shows them; `--writes figma ask` sets one.

Two things the setting cannot override. On CI there is nobody to answer, so **ask** becomes **no**. And CI never writes the design file or the product's code, whatever the setting says: a run nobody is watching changing what people wrote is how a team stops trusting the engine.

A project that says never gets the list of Figma changes and no script to run. A script nobody may run is a loaded gun left on the table.

## Good to know

- **Figma stays as it is.** It only reads Figma. It tells you what to change there, and a person makes that change.
- **Reading Figma, your way.** You choose one of three, and the engine uses that one for every Figma read: the variables and components, the effects, the motion, the examples, the brands, the screens and their accessibility, and the notes' categories.
  - **figma-cli:** [figma-cli](https://github.com/silships/figma-cli) against Figma Desktop. No API key, no rate limit, every mode.
  - **Figma Console MCP:** the server your MCP config names (the project's or your own), through its Desktop Bridge plugin open in Figma Desktop. No API key and no figma-cli.
  - **The Figma tool of your Claude session:** the engine writes each read-only script and your session runs it, an answer at a time.
  - Set it with `figmaRoute` in `ds-config.json`: `figma-cli`, `console` or `mcp`. `DESIGN_SYSTEM_ENGINE_FIGMA_ROUTE` does the same for one run and wins.
  - Leave it out (or set `auto`) and the engine asks in turn: a `design.json` newer than the saved data, figma-cli, Figma Console MCP, the Figma API with a token, then the Figma tool of your session.
  - A route you chose that does not answer stops the read and says why. The engine never reads through another one in its place.
  - With figma-cli or Figma Console MCP, the engine runs every script and takes every answer itself, so there is nothing to copy. After you run `figma-cli snapshot`, the next check reads its `design.json` on its own.
  - `design.json` never replaces the components a capture read. A capture holds every variant and every prop, and `design.json` holds the first variant of each set and its variant props only. So its heights, default variants and props would change with nothing changed in Figma. The variables are still read from it.
  - When `--refresh-figma` through figma-cli cannot read the components and a capture's are saved, the read failed. The line says so, the capture is kept as it was, and nothing is sent to the snapshots store.
  - Each components snapshot records how it was read (`_readBy`: `capture` or `design.json`). One saved before that is known by its `_source`.
  - A figma-cli with no `snapshot` command (or one that fails) still reads Figma. The engine reads the variables, styles and components through figma-cli's `eval` alone, as it does through Figma Console MCP. The line it prints says `design.json` was not written, so what only that file gives (the Figma file's name) is missing.
- **Which TypeScript reads your components.** Your project's own, else one installed for the whole machine (a global npm folder, `NODE_PATH`, `tsc` on the PATH). The global folder is found even when `npm` is not on the PATH, as in an agent's shell that skips the profile setting up nvm or Volta. Set `DESIGN_SYSTEM_ENGINE_TYPESCRIPT=project` to use only the project's own. `DESIGN_SYSTEM_ENGINE_CHROME=none` reads the code with no browser, even where Chrome is installed.

## Your team's words for a component

People often call a component something its name does not say. List those words in `ds-config.json` and the control center's Ask reads each one as the component's name:

```json
{ "controlCenter": { "ask": { "words": { "drawer": ["side sheet", "flyout"], "inputCode": ["sms code"] } } } }
```

Words are matched whole, in upper or lower case, and a plural too. A component the system does not have is named in the build and its words are left out.

## Environment variables

| Variable | What it does |
|---|---|
| `FIGMA_TOKEN` | Reads Figma through its API, and lets the control center fetch Figma's images |
| `FIGMA_REFRESH=force` | Refreshes from Figma even when the file has not changed |
| `GITLAB_TOKEN` | Reads a private GitLab project (a personal access token with `read_api`) |
| `GITLAB_HOST` | The host of a company GitLab |
| `DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1` | Turns off the daily self-update |
| `DESIGN_SYSTEM_ENGINE_NO_COUNT=1` | Leaves out the one download the installer makes to be counted ([counting installs](security.md#counting-installs)) |
| `DESIGN_SYSTEM_ENGINE_NO_NOTES=1` | Keeps no notes on how the engine behaved ([what it keeps on disk](security.md#what-it-keeps-on-disk)) |
| `DESIGN_SYSTEM_ENGINE_TYPESCRIPT=project` | Uses only the project's own TypeScript |
| `DESIGN_SYSTEM_ENGINE_CHROME=none` | Reads the code with no browser, even where Chrome is installed |
| `DESIGN_SYSTEM_ENGINE_FIGMA_CLI=none` | Never asks figma-cli, even where it is installed and Figma answers |
| `DESIGN_SYSTEM_ENGINE_FIGMA_CONSOLE=none` | Never starts Figma Console MCP, even where an MCP config sets it up |
| `DESIGN_SYSTEM_ENGINE_FIGMA_ROUTE=<route>` | Reads Figma only that way for this run: `figma-cli`, `console`, `mcp` or `auto` (wins over `figmaRoute`) |
| `DESIGN_SYSTEM_ENGINE_MIRRORS=<folder>` | Keeps every project mirror in one folder on this computer (for example `~/.cache/rms-engine/mirrors`), per host and project, instead of beside the work |
| `DESIGN_SYSTEM_ENGINE_WORKSPACE=<folder>` | Keeps the engine's own files of a GitLab project (setup, snapshots, contracts, history, hand-back, output) in that folder, per host and project, apart from the mirror of its code |
| `DESIGN_SYSTEM_ENGINE_USAGE_LOG=1` | Records which recipes and commands ran, locally |

Put tokens in a `.env` in the folder you run the engine from.

### A first look, with nothing written

To see what the engine says about your system before you set anything up, ask:

```text
/rms-design-system-engine look at my system without changing anything
```

In the terminal it is `rms-design-system-engine --look`.

- **Nothing is written in your project.** Not its setup, not a report, not a snapshot. The engine copies the project to a folder of its own outside it (a copy-on-write clone where the disk supports one, so it is quick and takes no room) and runs there.
- **No questions.** The copy is set up from what the project holds. Add `--figma-url=<link>` to compare Figma too, and `--documentation=<link or folder>` for your docs.
- **Your token CSS too.** Add `--theme-css=<file>` when setup should read a stylesheet it would not find, and `--figma-source-url=<link>` for an upstream Figma file. The look keeps what you gave it for the next one.
- **Set up again when it matters.** A later look sets the copy up again when you give `--theme-css`, when another option differs from the last look, or when one of the project's stylesheets changed since then. A project with a `ds-config.json` of its own is always read with it.
- **What you get.** Where Figma, the code and the docs already disagree, grouped and ranked, what to fix first, and who would change each one. A source it could not read is named, and the rest is still reported.
- **With no Figma file, it says so first.** Nothing is compared until there are two sources, so the look opens with that, never with "no disagreement", and gives what the code alone shows: the accessibility findings in your markup and styles, and in a browser when your components can be opened in one.
- **Your own themes.** Each theme your CSS holds is read under its own name, however many there are and whatever they are called. A theme is told by what it sets (most of the colours the others set), never by a word in its name.
- **Proved, not promised.** Every file of the project is checked before and after. The run ends by saying all of them are as they were, or names any that changed.
- **The copy stays outside the project** (`~/.cache/rms-design-system-engine/look/`, or `DESIGN_SYSTEM_ENGINE_LOOK_DIR`), with the full list in `first-look.md`. A second look copies only what changed and reuses what it read of Figma.

### Looking without leaving anything behind

Deciding whether to use the engine means running it on your own system to see what it says. That read used to put three files in your project's root before printing a word — the prop check's result, the parity check's result, the GitLab history — and clear two of them first. On a folder with no git behind it there is nothing to undo that with.

```bash
rms-design-system-engine --prototype --catalog --read-only
```

Every write **and every delete** inside your project is skipped, and the run says at the end what a full one would have written:

```
👁  READ ONLY  nothing was written into this project. A full run would have written 3 file(s):
   component-prop-result.json
   design-system-engine-check-result.json
   .gitlab-history.json
   Run it again without --read-only to let it write them.
```

Two details worth knowing:

- **Deleting counts.** The audit clears its last results before the gates run. Skipping only the writes would have taken two of your files away and put nothing back — worse than the problem.
- **Caches outside your project still work.** What is protected is your project, not the engine's own folder; a cache rebuilt on every look would make looking slow enough that nobody does it twice.

It is a property of the run, not of the project, so it is a flag rather than a setting in `ds-config.json` — `writes` says what this project lets the engine change, and this says this particular run changes nothing whatever the project allows.

### When a host refuses

A refusal used to say only that something failed, and one status code has several different fixes behind it. Each one now names the permission that is missing and where it is given:

| Host | What the token needs | Where you add it |
|---|---|---|
| Figma | `file_content:read`, `file_versions:read` for who changed what and when each component was made, `file_comments:read` for comments (and `file_dev_resources:read` for Code Connect) | figma.com → Settings → Security → Personal access tokens |
| GitHub | Read access to the repository (Contents: Read) | github.com → Settings → Developer settings → Personal access tokens |
| GitLab | The `read_api` scope | your GitLab → Preferences → Access tokens |
| Notion | Read content, **and the page shared with the integration** | notion.so/profile/integrations → your integration → Capabilities |
| Confluence | Read permission for the space. None for a site anyone can read: the page is asked for with no sign-in first | id.atlassian.com → Security → API tokens (Atlassian's cloud, with your email); your Confluence → Profile → Personal access tokens (a site you host) |

Three things look alike and are not, so each is said apart:

- **401** — the token is wrong, expired or revoked. Reissue it.
- **403** — the token is fine; it lacks the permission, or the thing was never shared with it. Notion's most common cause is the second: an integration cannot see a page until someone adds it under **Connections**.
- **404** — the link may be wrong, *or* it is private and your token cannot reach it. A private page with no access looks exactly like one that does not exist, so both are named rather than sending you to check a link that was right.

**A Figma file that is not yours.** A design system's site often links the file its own team uses, which opens for nobody else. The copy for everyone is another file, on Figma's community.

- **What works.** Open the public or community file with your own account, duplicate it to your drafts, and give the engine the copy's link.
- **When you hear it.** A link to a community page is recognised before anything runs, by setup, the first look and a token export. A file that refuses your token (403 or 404) says the same, and so does the agent when its Figma tool has no access.

The token itself is never printed.
