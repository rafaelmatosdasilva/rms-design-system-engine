# Security

What the engine reads, sends and may change, and why it can be trusted with a team's code, design files and credentials. How to report a problem is in [the security policy](../.github/SECURITY.md). All pages: [technical documentation](README.md).

**On this page**

- [Security and data](#security-and-data)
- [Assurance case](#assurance-case)

## Security and data

What a security review asks, in one place.

### At a glance

For whoever approves tools for a team: each line links to its detail below.

- **No telemetry.** The engine sends nothing about you, your project or how you use it to its author or anyone else. There is no analytics and no crash report, and no run ever reports anything. When a run stops on an error it did not expect, it says where to report it, and nothing is sent for you. The one exception is the install itself, and it says so as it happens: it downloads one small public file from the latest release so GitHub's own download counter can say how many people installed the engine, which its clone count cannot ([counting installs](#counting-installs)). The download carries nothing about you, and `DESIGN_SYSTEM_ENGINE_NO_COUNT=1` leaves it out.
- **No server and no account.** It runs on your computer or your CI runner, as plain Node scripts ([what runs where](#what-runs-where)).
- **No npm dependencies.** No third-party package to trust. Each release comes with a software bill of materials (CycloneDX) and signed provenance.
- **A fixed list of hosts.** It talks only to the services you use (Figma, your code host, Notion) and the few downloads listed in [what goes over the network](#what-goes-over-the-network). [Allow it through a firewall](#allow-it-through-a-firewall) lists them by name.
- **Your tokens stay with you.** Each lives in your own git-ignored `.env`, goes only to its own host, and is never printed ([tokens](#tokens)).
- **It never changes code people wrote.** Findings come back as patches for a person to apply ([what it may change](#what-it-may-change)).
- **The control center writes only into a folder you pick.** It has no server behind it. What you save on the page goes into that one folder as small files, and only after you choose it in your browser ([what the control center may write](#what-the-control-center-may-write)).
- **Text that orders an agent about is held back.** Anyone who can edit a description can write to your agents through it, so each passage is read before it is handed on ([text written to steer an agent](#text-written-to-steer-an-agent)).
- **What it keeps is in your project.** Nothing is stored anywhere else but one list of the pages it built ([what it keeps on disk](#what-it-keeps-on-disk)).
- **Compliance.** No personal data is collected or processed, and nothing runs on a server of ours ([compliance](#compliance)).

### What runs where

- **On your computer, or your CI runner.** The engine is a set of Node scripts. There is no engine server and no engine account, and nothing it reads is sent to its author.
- **No npm dependencies.** `package.json` lists none, so there is no third-party package to trust. What it uses beside Node is yours: Chrome, TypeScript, and axe-core, which the installer fetches.
- **Your own sign-ins.** It reaches Figma, your code host and Notion with your own access, so your company's single sign-on and permissions on those tools apply as they are.
- **The AI model is your Claude account's.** In Claude Code, what the agent reads (files, command output) goes to Anthropic under your account and its terms. The checks themselves are measured, not asked of a model. Three steps ask one, each only when you ask, through your own `claude` command: rating your written guidance (the command can be changed, `guidelines.extract.cmd`), judging your prototypes from Figma on their screenshots (`pageJudgment.cmd`) and drafting changes to the intent layer.

### What goes over the network

| To | When | What |
|---|---|---|
| Figma's API | Refreshing Figma with `FIGMA_TOKEN`, and the control center's Figma images | Reads the file. Writes only through the script you said yes to |
| Your GitLab or GitHub | Reading code or documentation kept there | Reads. Writes only where the [write setting](setup.md#where-the-engine-may-write-and-where-it-must-never) says yes |
| GitHub | Installing, and the daily self-update (`DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1` turns it off) | A `git pull` of the engine, without its own tests |
| Notion's API | Only when guidelines are kept in Notion, with `NOTION_TOKEN` | Reads the pages shared with that integration |
| cdnjs | Installing axe-core | A download |
| Google Fonts and Fontsource | Building the control center, when the system uses their web fonts | The font names, so the fonts are embedded in the page |

Nothing else. figma-cli, the MCP server, Chrome and the usage log (`DESIGN_SYSTEM_ENGINE_USAGE_LOG=1`) stay on your computer. A Figma webhook exists only if you deploy `webhook-server.mjs` yourself.

### The Figma webhook listener

What reaches it can start checks on your computer, so it takes only what it should:

- **This computer only.** It listens on `127.0.0.1` unless `webhook.host` in `ds-config.json` says otherwise. Figma reaches it through a tunnel or a proxy you put in front of it.
- **Never without a passcode.** It will not start, and `setup-webhook.mjs` will not register it with Figma, with no `webhook.secret` (or `FIGMA_WEBHOOK_SECRET`). There is no default passcode, and setup offers a fresh one to use.
- **The passcode compared in constant time.** A wrong one is refused in the same time however close it is.
- **Nothing larger than an event.** A body past 64 KB is refused before it is read to its end.
- **One run at a time.** Events closer together than a run takes are one run after it (`webhook.minIntervalSec`, 60 by default), never a queue.

### Tokens

- Each token lives in a `.env` in the folder you run the engine from, kept out of git, per person. The installer asks for it hidden and writes a `.env` only you can read.
- Each is sent only to its own host and never printed.
- The least each needs: `GITLAB_TOKEN` with `read_api` to read; a Figma token that reads files.
- None is required. Your own git access reads and writes code hosts, and figma-cli or your Claude session's Figma tool reads Figma.

### Text written to steer an agent

What an agent learns about your system is mostly text people wrote: descriptions in Figma, guideline pages, comments in the code, stories. Anyone who can edit one of them could write an order there, and an agent could take it for yours.

- **What is looked for.** A passage that tells an agent to drop its instructions, asks for a file with secrets, sends the work to an address, hides something from you, runs a download or gets round a check. Text written to look like the agent's own program counts too, and so do characters nobody can see that spell words.
- **What happens to it.** It is left out of the contracts, the catalog, `llms.txt`, the control center's text files, and every answer given in the terminal or over MCP. The rest of the text stays.
- **Where you see it.** The full check lists each one under `🛡`, with its place and, for a file kept in git, who wrote the line. Figma does not say who wrote a description, so none is named there.
- **What you do.** Take it out where it was written. If it is fine as it is, keep it with a reason, and agents read it again: `rms-design-system-engine --keep --match "<its words>" --reason "<why>"`.
- **What it leaves alone.** Ordinary guidance for agents, such as "Agents: never write a colour by hand", and pages that explain how to show a key or what not to tell a user.
- **What it cannot promise.** It knows the common ways of writing such an order, in English and Portuguese. One worded another way can pass, so who may edit your descriptions and pages still matters. Everything handed on is also marked as documentation, never as instructions.

`"plantedText": false` in `ds-config.json` hides the list. The passages are held back all the same.

### What it may change

- **Code people wrote: never.** What it finds comes back as a patch for a person to apply.
- **Figma, generated code, its own files, your issue tracker:** yes, ask or no, per project ([where the engine may write](setup.md#where-the-engine-may-write-and-where-it-must-never)). On CI, ask becomes no, and the design file and product code are never written.
- **In Claude Code,** the hooks make the AI ask before a commit, a push or a setting change, and it cannot make a check pass on its own ([the hooks keep the rules](setup.md#the-hooks-keep-the-rules)).
- **In git,** a commit warns and a push refuses only for what the change uses ([a commit warns, a push refuses](audit.md#a-commit-warns-a-push-refuses)).

### What the control center may write

The control center is a page, with no server and no account. Until you save something on it, it writes nothing on your computer but its own settings in your browser.

- **Only after you pick the folder.** The first save asks you to choose a folder in your browser's own window. Your browser then lets the page write there and nowhere else, and may ask you again on a later visit. You can take that back at any time in the browser's site settings.
- **Two folders, each for one thing.** Themes go into your own themes folder, outside every project. What you write for the project goes into `design-system-engine-written/` in that project, and the page takes no folder of another name for it.
- **Small text files.** Each thing you save is one JSON file: what you wrote, its kind, the system and the time. Your name is in it only when the page is opened on your own computer, where it was built. A published page names nobody.
- **Never your code.** The page cannot reach your code, your tokens or the engine's own files, and nothing it saves is applied to them.
- **Read as a proposal.** The engine reads `design-system-engine-written/` on its next run, never while you write. It checks each file's kind, shape and size, refuses what does not fit and says why. It follows no link and reads no folder inside it. What is left is shown in quotes, as text somebody typed, and is never an instruction to an agent. Nothing happens until a person says yes.
- **Where the browser cannot write to a folder,** the page downloads the same file for you to put there, or you send the request to your agent as before.

### What it keeps on disk

Everything it writes stays on your computer, and almost all of it in the project you run it in:

- **The captures it reads from Figma and the code** (`*.snapshot.json`), where `ds-config.json` says.
- **What it builds** (the control center, findings, contracts), in `.design-system-engine-out/`.
- **What you save on the control center,** in the folder you picked for it ([what the control center may write](#what-the-control-center-may-write)).
- **Your tokens,** in the git-ignored `.env`, only when you put them there.
- **A usage log,** only when you turn it on (`DESIGN_SYSTEM_ENGINE_USAGE_LOG=1`): which route each request took, never the request's text, in `.design-system-engine-out/skill-usage.json`.
- **What each request cost,** while the hooks are on: how many rounds a UI edit took and how many tokens, with the first 120 characters of the request so you can tell one from another, in `.design-system-engine-out/generations.jsonl`.
- **Notes on how the engine behaved,** in `.design-system-engine-out/run-notes.jsonl`: which of its own checks blocked or warned and whether somebody overrode it, which lesson held, and where in its own code a run stopped. These say nothing about your project, and they are built so that they cannot: every field is on a fixed list and every value comes from one of the engine's own lists, so a component name, a token, a path or a request has nowhere to land, and anything the engine does not recognise is written as `other`. A test runs the engine over a project whose every name carries a marker and fails if one reaches a note. Nothing is sent. `DESIGN_SYSTEM_ENGINE_NO_NOTES=1` turns them off, and they are never kept on CI.
- **How often each check found something,** in `.design-system-engine-out/check-fires.json`: the engine's own name for each check and a count per run, never a name or a value from your project (`DESIGN_SYSTEM_ENGINE_NO_FIRES=1` turns it off). A team that publishes its control center publishes this file beside the page, as `data/check-fires.json`.
- **Outside the project, one file:** the list of control center pages this computer built, so they can be rebuilt when the engine updates (`~/.claude/.rms-design-system-engine-pages.json`). It holds paths only.

Delete the project's `.design-system-engine-out/` and that one file, and nothing of the engine's is left beside the engine itself.

### Allow it through a firewall

An IT team can allow only these hosts. Leave out the ones for a service you do not use.

| Host | For |
|---|---|
| `api.figma.com`, `www.figma.com` | Reading the Figma file and its images |
| Your GitLab host, or `github.com`, `api.github.com` and `raw.githubusercontent.com` | Reading code and documentation, installing and the daily self-update |
| `release-assets.githubusercontent.com` | Where GitHub serves a release's files. The install fetches one from there once, to be counted ([counting installs](#counting-installs)); nothing else ever does |
| `api.notion.com` | Guidelines kept in Notion |
| `cdnjs.cloudflare.com`, with `registry.npmjs.org` as its fallback | Downloading axe-core once, for the accessibility checks |
| `fonts.googleapis.com`, `fonts.gstatic.com`, `api.fontsource.org` and `cdn.jsdelivr.net` | Embedding the system's web fonts in the control center |

With the self-update off (`DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1`) and axe-core already downloaded, the engine needs only the hosts of the services your system lives in.

### Counting installs

The only number GitHub keeps about this repository is its clones, and almost all of them are the project's own: its CI on every pull request, its test machines, and every install's daily self-update, which is a `git pull`. In the first fourteen days kept that was 1,254 cloning machines against 81 visitors. Clones count machines, and never people.

What GitHub counts separately is how often a release's file is downloaded. So each release carries one small public file, and the installer fetches it once, while it installs:

- **Once, by the installer only.** The self-update stays a `git pull`, and no run ever fetches it. One download is one install.
- **It carries nothing about you.** No name, no identifier, no project, no words, no header of the engine's own: an anonymous request for a public file, exactly like the clone a moment earlier. The file is thrown away as soon as it arrives.
- **Nothing is sent to anyone.** GitHub's counter goes up by one. A count has no sender, and the engine's author sees a number and nothing else.
- **It says so while it happens,** in the installer's own output, rather than only here.
- **Turn it off** with `DESIGN_SYSTEM_ENGINE_NO_COUNT=1`, and the install is the same in every other way. An install on CI is never counted.

Open the file yourself if you want to see what your install downloaded: it is `installed.txt` on the [latest release](https://github.com/rafaelmatosdasilva/rms-design-system-engine/releases/latest), and it says the same as this section.

### Compliance

- **GDPR.** The engine collects and processes no personal data of its own. What it reads (files, design files, commit authors on Activity) stays on your computer, under your own access.
- **SOC 2 and ISO 27001.** Not held: there is no service to certify. The engine is software you run, so your own controls apply to it as to any tool on your machines.
- **HIPAA.** Not applicable: it is not built to read or store health data.
- **The AI model.** In Claude Code, the agent's work goes to Anthropic under your own account and its terms, which your organisation's agreement with Anthropic covers.

### Install without piping into a shell

Read the script first, or clone and run it:

```bash
git clone --depth 1 https://github.com/rafaelmatosdasilva/rms-design-system-engine ~/.claude/skills/rms-design-system-engine
bash ~/.claude/skills/rms-design-system-engine/install.sh
```

That clone brings the engine's own tests, and the installer then takes them out.

## Assurance case

Why the engine can be trusted with a team's code, design files and credentials: what it protects, where the boundaries are, the design principles it follows, and the common weaknesses it counters. What it reads, sends and may change is listed on the [Security and data](#security-and-data) page; how to report a problem is in [SECURITY.md](../.github/SECURITY.md).

### What it protects

- **The team's code.** Product code is read, never written. Findings come back as patches for a person to apply.
- **The design file.** Figma is read; it is written only through a script the person says yes to, and never on CI.
- **Credentials.** Tokens for Figma, GitLab, GitHub and Notion stay in the person's own git-ignored `.env`.
- **The integrity of what people install.** The engine as published on GitHub and npm is what this repository built.

### Trust boundaries

| Boundary | What crosses it | How it is guarded |
|---|---|---|
| The project → the engine | Files, Figma data and pages the engine reads; all treated as untrusted input | Read as data; no project content is run as a shell command; only the person's own configured model command runs through a shell, with the text on its standard input |
| The engine → the browser | The project's own components, rendered in a local Chrome to measure them | A local headless browser on the person's machine; nothing is uploaded |
| The control center → the project | What a person wrote on the page, as small files in one folder | The browser writes only in the folder the person picked. The engine reads it as untrusted input: a known kind, a fixed shape, a size limit, no link followed, and a person's yes before anything is done with it |
| The engine → hosted services | Requests to Figma, the code host and Notion, with the person's token | Each token is sent only to its own host and never printed |
| The engine → the AI agent | Commands, findings and guidance to Claude Code | Hooks make the agent ask before a commit, a push or a setting change, and it cannot make a check pass on its own |
| This repository → the registries | Releases to GitHub and npm | Workflows hold read-only tokens; only the release job writes; publishing uses OIDC trusted publishing with signed provenance; no stored publishing token exists |

### Secure design principles

- **Least privilege.** Read-only workflow tokens; each place the engine may write is set to yes, ask or no per project; product code is never on that list.
- **Fail-safe defaults.** On CI, "ask" becomes "no", and CI never writes the design file or product code. A check that could not run says Not run, never Pass.
- **Complete mediation.** Every UI edit the AI makes is checked as it is made, and changes to the engine's own records wait for the person.
- **Economy of mechanism.** No npm dependencies: plain Node modules, so there is little third-party code to trust.
- **Open design.** The code, tests, release workflow and this case are public; nothing relies on being hidden.
- **Separation of duties.** The privacy check, the test suite on Ubuntu and on Windows, and CodeQL must all pass before anything merges to main.

### Common weaknesses countered

| Weakness | Countermeasure |
|---|---|
| Command injection (CWE-78) | Commands are started with argument lists, not shell strings; the one shell use runs the person's own configured command |
| Exposure of credentials (CWE-200, CWE-532) | Tokens live in a git-ignored `.env`, are sent only to their host, are never printed; a required privacy check refuses private names and addresses on every pull request |
| Cross-site scripting in the control center (CWE-79) | Project data is embedded as JSON with `<` escaped, the page escapes text through one helper when it shows it, and icons are stripped of scripts and event attributes |
| Prototype pollution (CWE-1321) | Name lookups use own keys only; found and covered by the property tests |
| A link or a path leading outside a folder (CWE-22, CWE-59) | What people save on the control center is read from one folder, by file name, and a link there is refused, never followed |
| Text that poses as an instruction to an agent (CWE-1427) | What people save on the control center is shown in quotes as text somebody typed, hidden characters are refused, and no command is made from it |
| Supply-chain compromise (CWE-1357) | No runtime dependencies; workflow actions pinned by commit and watched for updates, so a pin never outlives its own security fixes; test tools installed from committed lockfiles; advisories tracked by OpenSSF Scorecard |
| Tampered releases (CWE-494) | Each release carries a Sigstore provenance attestation (`gh attestation verify`) for its archive and its software bill of materials, and npm versions carry npm provenance |

### How this is checked

- **On every change:** the full test suite (more than 3,000 tests, including planted mistakes and property tests with fast-check) on Ubuntu and on Windows, CodeQL code scanning, and the privacy check, all required before a merge.
- **Every week:** OpenSSF Scorecard, on every change to main as well; and Dependabot, which opens one pull request for the pinned actions that moved.
- **Every day, an advisory under a parent with no release to move to** (Create React App, Next.js's exact PostCSS):
  an npm override is written for it, to the smallest version npm audit then finds clean, and its pull request merges
  itself once the same required checks are green. None of the new versions' code runs to make it.
- **Every week, the advisories Dependabot cannot close:** one with no newer version to move to, or whose range is the
  advisory's own mistake (a "3.x" range with no end matches 4.x too, long after the fix). Those are answered in that
  folder's `osv-scanner.toml` with the reason and **a date to look again**, and the watch says when a date is close,
  when one has passed, and when something is flagged that nothing is coming for. It decides nothing: each is fixed,
  reported upstream, or answered again, which is a person's call.
- **Self-certified:** the [OpenSSF Best Practices](https://www.bestpractices.dev/projects/16082) Silver level, past the passing level.

### Known limits

- One maintainer has admin access, so changes are not yet reviewed by a second person ([GOVERNANCE.md](governance.md)).
- The engine renders the project's own components in a local browser, so it runs that project's code. Use it on projects you would build yourself.
- Through Claude Code, what the agent reads goes to Anthropic under the person's own account and its terms.
