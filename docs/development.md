# Working on the engine

How the repository is laid out, how to run the tests, and what a change has to satisfy before it merges.

This page is for whoever is changing the engine itself: the maintainer, or anyone who has forked it. It is not an invitation to send the change back here. [CONTRIBUTING.md](../.github/CONTRIBUTING.md) says how to take part, and [GOVERNANCE.md](governance.md) how decisions are made.

**On this page**

- [Where things are](#where-things-are)
- [Run the tests](#run-the-tests)
- [What a change needs](#what-a-change-needs)
- [Coding standards](#coding-standards)
- [Keeping up with DSDS](#keeping-up-with-dsds)
- [Every other standard the engine pins](#every-other-standard-the-engine-pins)
- [When a pull request stops merging](#when-a-pull-request-stops-merging)
- [Release labels](#release-labels)
- [What a release asks of you](#what-a-release-asks-of-you)

## Where things are

The engine's modules are in `lib/`. Four files stay at the root because people's setups name them:

| File | What names it |
|---|---|
| `audit.mjs` | the `rms-design-system-engine` command |
| `guard.mjs` | the Claude Code hooks |
| `mcp.mjs` | the MCP server |
| `control-center-files.mjs` | the control center publishing job |

Each one only loads its module from `lib/`.

The guide Claude reads is `rms-design-system-engine.md`, with `cookbook/` and `reference/` beside it. The public documentation is `README.md` and `docs/`. The tests are in `test/`.

## Run the tests

The browser tests need Chrome on your `PATH`, or `CHROME_PATH` set. Install the test tools, fetch the DSDS releases once (the pinned one and each older one the view is written in) and WordPress's `theme.json` schema, then run the tests your change reaches and the docs check:

```bash
node test/tools.mjs
node lib/dsds-release.mjs fetch
node lib/wp-schema.mjs fetch
node --test --test-concurrency=4 --test-timeout=600000 $(node test/affected.mjs --no-browser) 2>&1 | tee test.log
node test/skips.mjs test.log
node lib/sync-docs.mjs --check
```

- **`test/tools.mjs`** installs the test tool folders the suite needs from their lockfiles once per computer, in `~/.cache/rms-design-system-engine/test-tools` (or `RMS_TEST_TOOLS_CACHE`), and copies them into each checkout. A lockfile that moves is a new install.
- **`test/skips.mjs`** reads the run and says what did not run, the two kinds apart: what is waiting on something to install, each with the command, and what this machine cannot run at all, each with the machine that can. The gate is met when the first list is empty; the second is met on CI, which has those machines. One count for both is how a run short of a tool came to look exactly like a run on the wrong machine. It is also a reporter (`--test-reporter=./test/skips.mjs`), for a run you are watching rather than saving.
- **`test/affected.mjs`** prints the test files your change needs, against `origin/main`: the ones it touches, imports or names, every quick file and the lint. `--why` says why each was picked. When the change reaches most of the suite, it prints all of it. `--no-browser` leaves out the files that drive Chrome, by their own code or through a module of the test folder they import, except those your change adds or edits: they are most of the suite's time, and GitHub runs them on the pull request. Four files at a time (`--test-concurrency=4`) keeps several checkouts testing at once from filling the computer, and `--test-timeout` stops a test that hangs.
- **The whole suite** (`node --test test/*.test.mjs`, about seventy minutes of test time) runs on every pull request, and nothing merges until it is green. Run it here to reproduce what a pull request's run found.
- **The awkward library** (`test/awkward.mjs`) is a test project built to be untidy, for any test to use: two hundred generated components whose styles together pass the browser connection's limit, names with a status mark and a note, and video players in every variant, written for Vue, React, Lit and Angular into each one's fixture (`awkwardVue`, `awkwardReact`, `awkwardLit`, `awkwardAngular`). `awkwardTokens` gives any fixture's copy a large system's tokens: about fifteen hundred (a ramp of twelve hues, semantic tokens pointing at it, component tokens pointing at those, sizes) in Figma's snapshot and the code's CSS alike, a few with untidy names, and four brands over the system in each of its modes. `test/awkward-*.test.mjs` builds each under the limit Node 24 has, whatever Node runs it: `DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE` (bytes) closes the browser connection on a larger message, as that Node's own WebSocket does. A problem a large library meets goes into it, with any stand-in behaving as the real tool does (an error printed with a success exit included), so every test after it meets that problem too.
- **The pages every rule is held to** (`test/page-systems`) are eight small invented systems, in React, Vue, Angular, Lit, plain custom elements and a package that comes already built, each with a finished page nothing may be said about and copies with one fault each, which must be found. It tells in about a minute whether a rule written for one system is wrong on another. Each system the engine is tried on adds what it has that none here has, and each wrong or missed finding adds its case: [how](../test/page-systems/README.md).

GitHub runs twenty jobs at a time for this repository, and a pull request starts about seventeen, so what slows a merge is more often the wait for a machine than the run itself. Two things keep that wait short without leaving anything out:

- **A newer commit cancels its pull request's older run** of the suite, Windows and CodeQL: only the newest commit can merge. A run of `main` that is running is never cancelled; of the merges that arrive while it runs, only the newest is tested next, so a merge another followed within minutes does not run the whole suite for itself.
- **The DSDS releases are kept between runs** (`actions/cache`), keyed by the releases fetched and by `lib/dsds-release.mjs`. A pull request reads what `main` kept and never writes where another run reads.

On a pull request, CI runs the suite on six machines at once, on Ubuntu and on Windows alike, each a sixth of the files. `test/shard.mjs` splits them so each machine gets about a sixth of the time, by how long each file took when last measured on that system: `test/shard-weights.json` holds Ubuntu's seconds and `test/shard-weights-windows.json` Windows', where some files take several times longer. A machine starts its files longest first, four at a time on Ubuntu and three on Windows (four made Windows' slowest machine slower, 14 December 2026), so the last to finish is a short one; `test/shard.mjs run` starts them itself, because `node --test` sorts the files it is given by name. A test file runs on one core, so a machine's time never falls under its longest file: no file may take longer than a sixth of the suite, about eight minutes, and one that grows past that is split (13 December 2026: three files of fifteen minutes each held one machine at 25 minutes while the others took 13). Every run measures them again and keeps each machine's as `weights-<n>.json` in its count artifact. Once a week `shard-weights.yml` reads the latest green run of `main` on each system back into the two tables and opens a pull request when a machine's share has drifted past a tenth over its mean; `workflow_dispatch` runs it at once. To refresh a table by hand:

```bash
node test/shard.mjs merge test/shard-weights.json weights-*.json
```

Every file also counts one second for its start, which the measured seconds leave out, so the many quick files are dealt out evenly too.

All six (`windows 1/6` to `windows 6/6`) are required before anything merges, as the Ubuntu suite is: the engine promises Windows, and while they were optional a Windows-only bug merged twice in two days with every required check green. They were made required once Windows was steady on `main`, and steady is read as a rate, never as a streak: at most one failed run in the last twenty, and no single check failing twice in that window. A streak measures luck as readily as health — four green Windows runs stood in a row one afternoon while three known faults were still in `main`, unfixed and simply not triggered, and would have read as ready. Twenty runs cannot be carried by luck, and the second half catches what the rate alone misses: a check that fails one run in ten looks fine as a rate and would hold every merge once it is required.

```bash
node lib/windows-steady.mjs
```

says where the window stands and writes nothing (exit 1 while it is not steady). A cancelled run is not a failure, and a run still going is not an answer. The `install` and `wsl` jobs run in the same workflow and are not among the six. Should the six ever have to come off, the same window says when they go back on — never take them off to land one pull request.

`sync-docs.mjs --check` exits non-zero if the gate counts or gate labels in `README.md`, the pages in `docs/` or the guide no longer match `lib/audit.mjs`. Run it without `--check` to patch them.

## What a change needs

- **A test for new behaviour,** one that fails without the change. A new check is tested with a mistake planted on purpose, so it is known to catch what it claims. A check of a feature beyond the four that count theirs is named in `lib/feature-checks.mjs`, with its proof in `test/check-proofs/`: a planted fault it must find and a clean case it must pass. `test/every-check-proved.test.mjs` fails on a check with no proof, and on a kind of finding its module gives that nothing names. Its module counts what it finds by passing its findings through `noteFired` (`lib/check-fires.mjs`) where it finds them, so every caller is counted alike; the same test fails on a registered module that does not, and on a check whose planted fault was not counted.
- **A test for a fixed bug,** one that reproduces it.
- **Every test passing,** none skipped for want of Chrome or the test tools. The browser tests need the tool folders
  installed (`node test/tools.mjs`) — each skips rather than fails without them, so a run can read as clean while missing
  whole groups.
- **No new npm dependency.** The engine has none, and that is part of what it promises.
- **Nothing private.** No client, product, person, host or token name, in code, tests, examples or messages. Examples use invented names (Acme, cardTile). The required Privacy check refuses anything else.
- **Docs that match.** A change people can see updates the README, `docs/` or the guide files in the same change.

A change to the guide files (`rms-design-system-engine.md`, `cookbook/`, `reference/`) also needs a fresh skill evaluation, recorded in `test/skill-evals/RESULTS.md`. The evaluation (`node test/skill-evals/continuous.mjs`, with `--changed` to run only the tasks a changed recipe serves) runs on your Claude plan's login, billed against its usage limits. With `ANTHROPIC_API_KEY` set, it runs through the Agent SDK instead (`npm ci --prefix test/.eval-tools` first), billed to that key's API credits, which include the monthly credits a Max or Team plan comes with. Those credits don't cover Claude Code.


Each run also says what following the guide cost it before it did anything (`test/skill-evals/procedure.mjs`), and `report.mjs` prints it per model beside the pass rates, never as part of the rule:

- **What it was handed:** the input tokens of its first message, which hold the guide a skill loads with it.
- **How far in the first write came:** the call it was, and the input tokens spent by then. A transcript has no clock, so this is counted in calls and tokens, never in seconds.
- **What it read before that:** the files and the guide pages, and their size.
- **What it read twice:** each file read more than once in the run.

A row recorded before this has none of it, and is left out of the summary rather than read as zero.

Main takes no direct push. A pull request merges when the privacy check, the test suite and CodeQL pass.

### The README's live badges and check counts

Every image in the README is an SVG this project hosts itself, and that is on purpose. GitHub serves no README image from its own origin: each one is fetched through a proxy of its own, and an image the proxy cannot reach in about four seconds shows as a broken icon for everybody, cached that way for a while. The tests and Scorecard badges used to be drawn by an outside renderer, which made them the only two images GitHub proxied, and so the only two that broke.

Both are now drawn by `lib/badge-svg.mjs` and written to the `badges` branch, an orphan branch holding nothing else:

- **Tests.** The run that counts the tests writes the badge as it finishes (`tests.yml`), so the number is what the last run on `main` really reported. A failing run says only that it failed, never a count that would read as that many failures.
- **Scorecard.** `badges.yml` reads the score from the public OpenSSF API that this repository's own `scorecard.yml` publishes to, when that workflow finishes and again daily.
- **Check counts.** The line under each feature saying how many deterministic checks it runs is drawn by `lib/check-counts.mjs` and written by `badges.yml` on every push to `main`, light and dark, so the merge that changes a count draws it. Each file is named without its count, so until that run finishes the row shows the count before, never a broken image. They used to be copied by hand to the owner's profile, and one count that was never copied showed a broken image on `main`.

Neither fetches anything when the README is read, so there is nothing left to time out. A badge is rewritten only when it would actually change, so the branch takes no commit a push.

Drawing them here moves one risk, and it is worth naming. An outside renderer that fails shows a broken image, which anybody can see; a writer that fails leaves the last badge sitting there, still a badge, quietly out of date. So `badges.yml` also asks the state the way `release-due.yml` does — does the Scorecard badge still say what the API says, has the suite's badge been written lately, does each count say what the code counts, and does every image the README shows still load, wherever it is hosted? — and opens one issue when one does not. `node lib/badges.mjs report` asks the same from a terminal and writes nothing.

### The public example, and whether it is still being rebuilt

The README shows one screen of real output: a control center this engine builds, published from the design system's own repository. Every merge here is meant to reach it, so what the README shows is what the engine does today.

Nothing in this repository could see whether it did. It is the same quiet failure as the badges above, and it happened: the example sat six days behind `main` and no run anywhere went red, because a page that stops being rebuilt does not break. It keeps answering 200 with the last thing that was built, still a page, quietly describing an engine from last week.

`example-fresh.yml` and `lib/example-fresh.mjs` ask the state daily. Every control center carries a build stamp in its head (`lib/stamp.mjs`), naming the engine commit it was built from, so the question is read from the published page itself: **how far behind `main` is the engine that built it, and since when?**

- Asking the page, rather than the other repository's runs, is the point. When this went wrong, the build workflow had been disabled after failing, so it had no failing runs left to find — and the failures underneath it were GitHub Pages never having been configured there at all. Two layers deep, and neither visible from a run list.
- A lag has to last to count: a merge that landed an hour ago is the example not having rebuilt yet, not a fault. The age is measured from the first commit the page missed, not the newest, so the question is how long it has been behind.
- One issue, kept current while it lasts and closed when it comes right.

`node lib/example-fresh.mjs report` asks the same from a terminal and writes nothing.

### When main itself goes red

Main's ruleset does not make a branch catch up before it merges (`strict` is off). It was on from 1 to 13 December 2026, with a queue (`update-behind.yml`) merging `main` into each pull request in turn. Every such merge cancelled that pull request's running suite, and with the suite taking about an hour and `main` moving about as often, a pull request could restart all day: #995 restarted six times on 13 December. So the rule went off again, and this watcher is what stands in for it.

What changed its mind was a pair of changes that are each right alone and wrong together. On 24 November 2026, #701's run started against main as it then stood; #699 merged ninety seconds later, adding a badge to the README; #701's quarters finished green having never seen it, and auto-merge landed #701 against a list that did not know about the badge. Main was red from that moment and stayed red through two more merges, found only because somebody ran the suite locally for an unrelated reason.

`.github/workflows/main-red.yml` and `lib/main-red.mjs` watch for that, in the same way everything else here watches: by asking the state rather than listening for an event. The question is **how many runs in a row has each of main's suites failed**, Tests and Windows each on its own, so a break that shows only on Windows is said too.

It deliberately does not speak for a single red run. Of main's last 25 runs, four failed on their own and were green again on the very next one — the browser checks on Windows lose their browsing context now and then, and a quarter of the suite has flaked too. A watcher that spoke for each of those would be noise, and a noisy watcher gets turned off.

What tells a breakage apart is not which job failed — the genuinely broken quarter and one of the flakes were the same job — but that it does not stop:

- **Three runs in a row** (`RED_RUNS`) opens one issue. No flake in those 25 runs ever reached three; the one real breakage passed it on its third.
- **Two that have stood for `RED_HOURS`** opens it as well, because a red main is a reason to stop merging, and the streak would otherwise stop growing exactly when it matters.
- **One red run never speaks**, however long it stands.

The issue names each failing job with the number of the streak's runs it appeared in, rather than a verdict on which is flaking — a streak that opens with a flake would otherwise show the real cause as the intermittent one. It closes itself when a run on main goes green. `node lib/main-red.mjs report` asks the same from a terminal and writes nothing.

Actions are pinned by commit, so they are updated on purpose rather than by drift. Dependabot watches them and opens one grouped pull request a week when any has moved (`.github/dependabot.yml`); it arrives labelled `release: patch` and goes through the same gate as any other change.

The test tools under `test/` are watched the same way, in three grouped pull requests a day, an hour apart: the frameworks and tools the suite proves the engine against (their majors left out), the TypeScript tools, and the rest. Fifteen pull requests at the same minute, one a folder, held every other pull request in GitHub's queue for up to twenty minutes. Every folder with a lockfile is in one of them, and `test/test-tool-majors.test.mjs` fails when one is not. A security fix still comes at once, on its own.

Their majors are left out of those bumps. Each framework's folder is the app the suite proves the engine against (Vue, Nuxt, React, Next.js, Create React App, Angular, Lit, Storybook), and a new major is another app to prove, beside the one before, since teams move on at their own pace. So it is a pull request of its own, never a bump. The older app stays in its folder and the new one gets a folder of its own (Next.js 15 in `test/.next-tools`, Next.js 16 in `test/.next16-tools`; Create React App on React 18 in `test/.cra-tools`, on React 19 in `test/.cra19-tools`; Storybook 10 in `test/.storybook-tools`, Storybook 11 in `test/.storybook11-tools`), each pair drawn by the same test; the older folder names the newer one in `lib/test-tool-majors.mjs` (`beside`), so what both pin is asked of the newer one only and the major kept on purpose is never reported as unproven. The same holds for a new major of ESLint, which changes the rules the engine's code is held to, and of TypeScript, whose 7 has no JavaScript API for the engine to read JSX and Props with.

Left out, a major would never be seen again. So `lib/test-tool-majors.mjs` asks the npm registry every Monday for every dependency of those folders, in a job of its own in `.github/workflows/pinned-standards.yml`, and keeps one issue current while any has a major the suite does not prove. Run it by hand with `node lib/test-tool-majors.mjs` (it exits 1 when one is behind). The folders it asks about and the ones Dependabot leaves majors out for are one list, held together by its test. Svelte's folder is the one exception: it keeps its fixes, and nothing asks about its majors while Svelte is parked. A major no pull request here can move to, because what it needs is outside the engine, is held with its reason (`HELD` in the same file) and listed on a line of its own that keeps no issue open: TypeScript 7, which has no JavaScript compiler API for the engine to read JSX and Props with, and which Angular's compiler does not yet accept. A hold covers that one major only, so the next is asked again.

Dependabot fixes an advisory by moving the package that brings it in, so one under a parent with no release to move to stays open: Create React App is no longer maintained, and Next 15 pins PostCSS exactly. `lib/override-fix.mjs` writes the npm override for those, every day after Dependabot's run (`.github/workflows/overrides.yml`). Only for a package that is not a folder's own dependency and whose advisory no `osv-scanner.toml` has answered, and only to a version npm audit then finds clean: the newest of the major the affected copies run first, then each newer major's. A copy the advisory does not reach counts for nothing: when other copies are installed too, the override sits under the packages the affected ones are installed for, and each other copy beneath them is held to the range its own package asks for, so only the affected copies move. The lockfile is resolved again with `--ignore-scripts`, so none of the new code runs there. Its pull request is pushed and opened with the owner's `UPDATE_BEHIND_TOKEN`, so the checks `main` requires start as on any push of theirs (opened with the default token, they wait for an approval and the pull request never merges), and it merges itself once they are green. A package no release fixes yet is left for the advisories watch. Run it by hand with `node lib/override-fix.mjs fix`, which edits the folders in place. While its pull request is open it proposes nothing more, unless that one conflicts with `main`: then it is made again from `main`, in the same pull request.

Dependabot's pull requests quote each package's release notes, changelog and commits, which name people, and a squash merge writes a description into the commit message. So the auto-merge workflow keeps only Dependabot's own lines (what it bumps, from which version to which) before turning auto-merge on (`lib/dependabot-body.mjs`), and the privacy check reads that. A package quoted at its version (`pinia@4.1.0`) is not an address to that check either, since a domain ends in letters and a version in a number. An address beside one is still found.

### When someone is waiting on an answer

The repository makes hundreds of pull requests and thousands of workflow runs a month, nearly all its own, so a person's one comment arrives among them with a bot's weight. A person once offered to help on a sister project and waited five weeks, because the notification was one of thousands.

`.github/workflows/waiting-answer.yml` and `lib/waiting-answer.mjs` watch for that the way main-red does: by the state, never the event. The question is **which issues, pull requests and discussions end with a post from someone who is not the maintainer**.

- It runs whenever a person writes, and daily at 08:23, so a missed run is caught the next morning.
- While anything is waiting it keeps one issue open, titled *Someone is waiting on an answer*. The issue names the maintainer, so GitHub tells them, and lists each item with how long it has waited, the longest first.
- A new item joining the list gets a comment, so it is said again. The list being brought up to date is not.
- A reply from the maintainer takes an item off. Bots neither wait nor answer, and two posts in a row are one wait, counted from the first.
- Only the maintainer can open a pull request (the repository's setting), and workflows from any fork wait for approval. Should one from outside still arrive, it is closed when it is opened, with a note pointing to issues. Nothing of it is checked out or run.

`node lib/waiting-answer.mjs report` asks the same and writes nothing.

### When a job never got a machine

A run can go red with every test passing: a job waits for a GitHub machine that never comes and is cancelled before
its first step, and the job that adds up the results counts that as a failure. On 24 November 2026 that took main,
and the README's tests badge, red for the macOS Playwright job alone.

- `.github/workflows/rerun-unstarted.yml` reads each failed run of the suite, on Ubuntu and on Windows (`lib/unstarted.mjs`).
- When every job that ran passed, and the only red is a job with no step run, the failed jobs run again: up to four
  attempts in all, and before each try after the second it waits ten minutes. Once was not enough on 21 December 2026,
  when GitHub was short of macOS arm64 machines and the macOS Playwright job got none on two tries in a row.
- The same holds for a job cut off from the internet while it was being set up: it failed in GitHub's own setup or in an
  action's `uses:` step, and its log says the network failed (apt's "Connection failed", curl's "Could not resolve host",
  npm's `ECONNRESET`). A step of ours that fails is still a result, whatever its log says.
- A job that ran and failed is a result, and is never run again here.

A shortage can outlast four attempts, as it did on 23 December 2026. So the same workflow also sweeps, every half hour
and whenever a suite passes:

- It reads the newest Tests and Windows run of every open pull request that is not a draft, and of main.
- One that is red only for jobs that never started has its failed jobs run again, for as long as the pull request is open.
- It leaves a run for the next sweep when it finished less than 30 minutes ago, or when other jobs have already waited
  five minutes for the same kind of machine. One sweep starts three runs at most, the longest waiting first.
- GitHub runs one run again at most 50 times, within 30 days. After 15 attempts the tries go 18 hours apart, so they
  last about that long. A run past either limit needs a new commit, and the sweep says so.

`gh workflow run rerun-unstarted.yml` starts a sweep by hand.

### When Dependabot's description is trimmed

Dependabot quotes release notes that name people, so `.github/workflows/dependabot-auto-merge.yml` trims its description
to its own words. The privacy check may have read the quotes first, and an edit made by a workflow starts no new check.

- `.github/workflows/privacy.yml` reads the title and description as they are now, never as they were when it started.
- A check that failed before the trim is run again by the trim's last step. One that fails after it is run again by
  `.github/workflows/privacy-again.yml`. Both use `lib/privacy-again.mjs`, and neither holds a machine waiting.
- It is run again once. A second failure is a result, and stays red.

## Coding standards

The engine's code follows ESLint's recommended rules for JavaScript, and `test/lint.test.mjs` runs ESLint over `lib/`, the root entries and the git hooks on every test run, so a change that breaks them fails the suite. ESLint is a test tool in `test/.lint-tools`, as TypeScript is in `test/.ci-tools`: the engine itself still has no dependency.

A few patterns the engine uses on purpose are stated once, with why, in `test/.lint-tools/eslint.config.mjs`:

- **An empty `catch {}`** is how a step degrades safely: a file it cannot read, a browser that closed. Any other empty block is a mistake.
- **Control characters in a pattern** are matched on purpose, in text read from terminals and other tools.
- **A function's parameters** are its signature, which callers rely on by position, so one it no longer reads stays.
- **Code built from text and run** is refused unless the line above says why.

Beyond what ESLint checks:

- **One module per job** in `lib/`, with a header comment that says what it does and what it never does.
- **Plain modules**, `import` and `export`, run by Node 22 with no build step.
- **A comment says why**, not what the next line does.
- **A line that turns a rule off names the rule** and says why on the line above. The test refuses one that does not.

To run ESLint on its own:

```bash
node test/.lint-tools/node_modules/eslint/bin/eslint.js -c test/.lint-tools/eslint.config.mjs .
```

## When a pull request stops merging

Every pull request here merges itself: it is opened, labelled, auto-merge goes on, and GitHub merges it the moment
its checks are green. Nobody watches one afterwards — until it cannot merge, and then it looks exactly like one
that is about to.

Three ways that happens, all of them silent:

| What stopped it | What it looks like | The fix |
|---|---|---|
| It conflicts with main | Green ticks, auto-merge on | Rebase the branch onto main |
| A required check failed | Auto-merge still on, waiting | Push the fix |
| Auto-merge was never turned on | Nothing at all | `gh pr merge <n> --auto --squash` |

`.github/workflows/merge-stalled.yml` asks daily and keeps **one** issue current while any is stuck. A pull request
younger than six hours is not stalled, it is new — saying otherwise would teach everyone to ignore the issue.

See them from your own machine:

```bash
node lib/merge-stalled.mjs
```

## Keeping up with DSDS

The engine writes and reads [DSDS](https://designsystemdocspec.org), pinned to one version (`DSDS_VERSION` in `lib/contract-dsds.mjs`). DSDS is before 1.0, and a minor release may break, so the pin never moves by itself. The view is also written in the older releases it has been tried against (`DSDS_TRIED_OLDER`), for a team whose intent layer declares one, and the tests hold it to each one's own schema. Add the version a pin moved from there once its tests pass.

- **Every Monday**, the DSDS release workflow (`.github/workflows/dsds-release.yml`) asks DSDS's repository for its newest release.
- **When it is newer than the pin**, a read-only job fetches that release's schema, conformance suite and examples. It moves the pin in its own copy, runs the DSDS tests, and runs DSDS's own reference validator over the view of a sample system, every file in one run so a pointer into another file is checked too.
- **Then a second job opens a pull request** (`dsds/v<version>`) that moves the pin, with what passed and what did not. It is a draft when something failed. That job runs none of DSDS's code.
- **DSDS's files are fetched, never committed.** Its licence and its comments name people and companies, and this repository names none. They go in `test/.dsds/`, which git ignores, and the Tests workflow fetches each release the view is written in before the suite runs.
- **It starts the test suite on the branch**, since a pull request a workflow opens starts no other workflow by itself.

Before running the DSDS tests on your computer, fetch the releases once: the pinned one and each older one the view is written in. A DSDS test with nothing fetched fails and says this command:

```bash
node lib/dsds-release.mjs fetch
```

To see whether a newer release is out, and to try one by hand:

```bash
node lib/dsds-release.mjs check
```

```bash
node lib/dsds-release.mjs update 0.24.0
```

`fetch` and `update` turn DSDS's YAML examples into JSON with Ruby, which macOS and the CI runner have. The tests then hold the view, and the validator in `lib/json-schema.mjs`, to that release: every example DSDS publishes as valid passes, and every fixture its suite says the schema rejects is rejected.

## Every other standard the engine pins

DSDS has a watch of its own because it moves often and may break in a minor release. The engine pins other outside
facts too, and until November 2026 nothing asked about any of them — which is how a pin goes stale unseen.

`lib/pinned-standards.mjs` is the one list of them: what each is, which file holds the pin, and how its source is
asked. See them all, with what their sources say now:

```bash
node lib/pinned-standards.mjs
```

The tools the engine runs are on the same list, pinned at the newest version a real run proved: Figma Console MCP
(`CONSOLE_PROVEN` in `lib/figma-console.mjs`), figma-cli (`FIGMA_CLI_PROVEN` in `lib/figma-source.mjs`), Code Connect and
the shadcn CLI. A tool no run has proven yet is pinned `'none'` and stays behind until one does, so the issue says what is
left to prove. Moving one is a run on the new version, then the line: Figma Console MCP 2 came out in November 2026
and nothing said so, because only the standards were asked about.

A version a real run tried and could not prove is held back: its entry names it with why (`held` in
`lib/pinned-standards.mjs`). It is not counted as behind, so the issue does not stay open for it, and the run lists
it apart. The pin is behind again as soon as its source has anything newer, and that version is tried then.

Every integration the README shows (`lib/integrations.mjs`) is watched one way, written in `WATCHED_BY`: a pin on this
list, a `test/.<x>-tools` folder Dependabot moves (with its majors asked by `lib/test-tool-majors.mjs`), or why nothing
has a version to ask. An integration added with none fails `test/pinned-standards.test.mjs`.

It exits 1 when one is behind. `.github/workflows/pinned-standards.yml` runs it every Monday and keeps **one** issue
current while anything is behind, closing it when nothing is. A new issue each week for the same standard is how a
watch gets muted.

**The issue proposes nothing; a pull request does.** Moving a pin changes what the engine writes or checks — a newer
accessibility rule set finds different things — so a person decides it, through a pull request that says what passed.
DSDS's own watch opens one, proved against its conformance suite. The pins the npm registry is asked about (axe-core,
IBM's checker, web-features, Playwright) get the same from `.github/workflows/pin-move.yml`, every Monday after the ask:

- Each is pinned twice: its version, and the hash of the file the engine fetches for it, which the engine checks before
  it runs any of it. `lib/pin-move.mjs` moves the two together, the hash worked out from the registry's own package.
- A job that can write nothing moves the pin in its own copy and runs the tests that use that tool. The new version's
  code runs only there.
- A second job runs none of it: it moves the pin, commits, opens one pull request a pin (a draft when the tests
  failed) with the report, and starts the whole suite on its branch.

`node lib/pin-move.mjs behind` lists the ones behind, and `node lib/pin-move.mjs hash <pin> <version>` prints the hash
a move would write.

Three kinds of pin, because they go stale in different ways:

| Kind | How it is asked | Example |
|---|---|---|
| A version with a registry | Its newest published version | `axe-core`, the accessibility rules the browser checks run |
| A version with a repository | Its newest tag that is a version | DSDS |
| A date | How many months since it was read | The table of which browser version runs which web feature |

A pin nothing can ask about stays in the list and is reported as unwatched, rather than left out. "Nothing can ask
about this" is the finding, not a reason to hide it — and the list is what says the engine pins it at all.

**The README's pictures of the control center are taken again by themselves.** They are pictures of the public demo
(`rafaelmatosdasilva/rms-design-system-engine-demo`), and they live there, beside the list of what to take: the engine
names no design system and keeps no picture. After each of the demo's builds (which follow every engine change within
minutes), its `readme-pictures` workflow opens the page it just published with `lib/readme-shot.mjs`: a 1920 x 1080
window drawn 2000 x 1125, dark, the rail's icons alone, the clock stopped and every animation off, so the same page is
the same picture. Only pictures whose pixels changed are proposed, in a pull request there that merges itself; the
same page proposes nothing. It can be started by hand (`gh workflow run readme-pictures.yml -R
rafaelmatosdasilva/rms-design-system-engine-demo`).

**When you add a pin**, add it to `PINNED` in the same change. A test reads every entry against the engine's own
files, so a pin whose line is renamed fails the suite rather than silently reading nothing.

## Release labels

Every pull request carries exactly one, and it decides the version the release workflow publishes:

| Label | For |
|---|---|
| `release: patch` | a fix, docs or internal work |
| `release: minor` | a new capability |
| `release: major` | people already using the engine have to do something to keep working, such as change a setting or a command. The owner decides it, and behaving differently alone is not one |

A version is published once a week when something changed, and the biggest label in that week sets the step. A change with no label counts as a patch. So a label decides the step of the week a change lands in, not a release of its own, and a change can wait for the week to end. People do not wait for it either way: an install follows the latest code once a day.

## What a release asks of you

A release used to list the changes it carried and never say whether you had to do anything about them. Most of the time you don't — your install follows the latest code once a day — but a few changes do want something, and they read exactly like the rest.

So every pull request also carries one `after:` label, and the release's notes gather those at the top, before the list of changes:

| Label | What the notes say |
|---|---|
| `after: nothing` | Nothing to do. Almost always the answer, and what a pull request with no `after:` label counts as. |
| `after: refresh figma` | Refresh Figma, so the engine reads your library again. |
| `after: run setup` | Run setup again, so your configuration takes what changed. |
| `after: build the control center` | Build the control center again, so its pages show what changed. |

Each line names the changes that ask it. A release that asks nothing says so in one line rather than staying silent — silence reads as nobody having written it down.
