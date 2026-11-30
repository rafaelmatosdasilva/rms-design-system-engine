# Maintaining the engine and the skill

Part of the rms-design-system-engine reference (`rms-design-system-engine --reference maintainers`). The rules that always apply are in the main guide.

---


## Nothing private, ever

The repository is public, and a fork or a search must find nothing private in it. Every file, test, example, evaluation
record and commit message stays free of: a client (its name, apps, hosts, Figma keys, its component and token names), a
person's name (an author credited as a source, an invented reviewer: write a role, such as "QA"), a personal email
(placeholders such as `example.com` and no-reply addresses only), a local path with a real folder or user name, and
anything of the private backlog (its name, its items, its item codes). An idea taken from an article is credited
generically ("a published article").

Examples use invented, generic names only (Acme, Northwind, cardTile, headerQuokka): never a name taken from a project
the engine worked on, even one that reads as generic.

Five layers refuse anything private, each catching what the one before may miss:

1. **The commit hooks.** `.githooks/pre-commit` runs `.githooks/private-check.mjs --staged` on the lines and files a
   commit adds, and `.githooks/commit-msg` on its message; both refuse the commit and name the file and line.
2. **The push hook.** `.githooks/pre-push` checks every commit a push sends, whole: its message, its author and
   committer (a no-reply address only), the lines and files it adds. It catches a commit made before a name was known
   or past the commit hooks. Turn the hooks on once per clone: `git config core.hooksPath .githooks`. Never use
   `--no-verify`.
3. **The names of the projects on this computer.** `.githooks/private-terms.mjs` reads, from each project the engine
   ran on, the names its people chose (components, properties and options, token paths, modes, brands, fonts,
   pages, icons), its own (project, package, repository, hosts, Figma keys) and its people (everyone in its git
   history, by the name they sign with and each account their address starts with; never a bot, a shared mailbox or
   whoever commits from the engine's checkout here). It keeps them on this computer only (`~/.config/rms-engine/`, or
   `RMS_PRIVATE_TERMS_DIR`), never in the repository. Every check refuses them, so a new client is covered from its
   first run, unasked. Plain words, CSS words and names every system writes (buttonPrimary) are never a project's.
   - **Remembered on every run.** On a computer that keeps the list, or whose engine checkout runs the privacy hooks,
     every run of the engine remembers its project, the installed copy's runs included.
     `node .githooks/private-terms.mjs --scan <folder>` remembers the ones already there (a folder of projects, never
     one that holds the engine: its test fixtures are projects too), `--add <folder>` one at a time.
   - **The company it is for.** Its legal name is often in no file: on such a computer the engine asks once for each
     project it remembers (a NEXT line for the agent), and `--company "<its legal name>" [<the project's folder>]`
     keeps the answer here, never in the project's files. A project's profile gives what the team calls the company
     (its `name` and `client`) unasked.
   - **Never silently empty.** A commit, its message, a push and a pull request are refused while the list has never
     been said: knowing no project, the check would refuse no one's names and still pass. A computer that holds no one's
     project says so once with `--none`. CI has no list by design: the hashed names are its own.
   - `--review` lists the names the engine's files already carry, and `--allow <name>` marks one as the engine's own
     (only a generic one: rename anything specific, as the rules above ask of every example).
   - `--hashes` writes the list into the hashed names GitHub's check reads. It adds to them and forgets none: a name
     from a project no longer on this computer stays refused. Only what was allowed here leaves.
4. **The patterns.** Whatever the project: a Figma file key (other than the placeholder, the owner's public board
   and the fictional fixture's), a company host (gitlab.…, jira.…, \*.internal, a private IP), a path on someone's
   computer (/Users/name, /home/name, C:\\Users\\name; placeholders such as /Users/me are fine), a secret (figd\_,
   ghp\_, github\_pat\_, glpat-, sk-, AKIA…, xox…-, a private key), a font file anywhere, an image, a document or an
   archive outside `test/fixtures/`, and a JSON copied from a Figma file (20 node ids or more) outside it.
5. **GitHub.** The `Privacy` workflow (`.github/workflows/privacy.yml`) runs the same check on every commit a push or
   a pull request brings, and on a pull request's title and description; the `main` ruleset requires it before
   anything merges. GitHub's secret scanning and push protection are on.

- **People, by name.** A common first name (Portuguese or English) with a capitalised surname, a particle between
  them or not, or an account made of the two (`name.surname`, `name_surname`), is refused wherever it is written: the
  repository writes roles, never people, invented ones included. A first name that is a plain or a design word (Will,
  Max, Grace) and a typeface (a name followed by Sans, Pro, Mono…) are not on the list. The owner, whom the licence
  names, is the one exception.
- **A pull request's names, read before it opens.** `node .githooks/private-check.mjs --pr --title "…" --body FILE
  [-- gh arguments]` lists every pair of capitalised words the branch adds, its title and description included, unless
  both are plain words (a word counts as plain only where the dictionary has it in lower case) or one is a product the
  engine works with. Nothing opens until they were read: say a person or a company generically, or run it again with
  `--names-read` once none is one. It is how a name no list knows is caught. It opens the pull request with
  `gh pr create`, and where that is refused (a session in the cloud cannot reach GitHub's GraphQL), through GitHub's
  REST route, its base, draft and labels kept. It then says how to merge it there, since auto-merge has no REST route.
- `test/no-testbed-names.test.mjs` runs the check on the whole repository with the suite and plants one case of each
  kind (`node .githooks/private-check.mjs --records` also reads the evaluation records).
- A private name the hashed list should know (a client's own name, the backlog's) goes in as a hash (the first 16 hex
  characters of its SHA-256, lowercased and joined with nothing), never as text; a short one goes into
  `FORBIDDEN_WORDS`, matched as a whole word only.
- If something private ever reaches GitHub anyway: rewrite the history (git filter-repo), and, if a pull request
  carries it, recreate the repository and keep the old one private and archived (pull requests keep their commits
  forever). Never delete an archive.

## Engine Evolution - closing the loop on every miss

Every audit that finds a real divergence is also evidence about the audit itself.
Two questions must be answered before the run is closed, and the second is the one
that gets skipped:

1. **Does the project need a new contract entry?** (assertion, exemption, snapshot
   field) - this hardens *this* project. Already covered by the Audit Rules in the main guide.
2. **Could the engine have caught it in any project?** - if yes, the gate is
   incomplete and fixing only the contract leaves every other consumer exposed.

Ask (2) explicitly, per finding. Most answers are "no, project-specific" - that's
fine and expected. When the answer is yes, the same session must:

- fix it in the gate script, driven by config/contract values, never a project name
- add or extend the check so the same class of miss fails next time
- update this doc and `README.md` in the **same commit** as the code
- commit and push to the engine repo before moving on

**Worked example (2026-07-23).** A project's `figma-component-props.snapshot.json`
held only its `_updated` stamp because an earlier capture had returned nothing.
Gate [1] (Data is up to date) validated age and existence, so it reported "✓ updated today" while Gate
[13] (Structure) silently checked zero annotations - a real DS annotation went unverified for
weeks and the audit stayed green throughout.

The project-level fix was to re-run the capture. The engine-level fix was the one
that mattered: Gate [1] (Data is up to date) now counts non-metadata entries in every snapshot and fails
a file that is fresh but empty, naming the gate left checking nothing. A stale
snapshot is bad; an empty one is worse, because stale data still gets checked.

**Worked example (2026-07-24).** Two new sprites were added to a plugin's shared icon
sheet. Gate [20] (Icons) flagged both as undocumented - correct, but it missed the more
interesting half: the contract already held an entry for one of them under a stale key
(`icon-zoom`) whose own description said `Icon/Fit`. The id and the DS component had
been out of sync for as long as the entry existed, and no gate looked at the
relationship between them. Auditing the rest of the sheet the same way turned up an
entry pointing at `Icon/object/variable` - a component that does not exist in the DS
file at all; the real component is `Icon/object/token`.

Neither miss was detectable by the existing checks. Path and viewBox comparison starts
from the node the entry names, so an entry naming the wrong node compares the icon
against itself and passes. The project fix was to rename the key and document the new
icons. The engine fix was to make the sprite id answerable to the DS component's own
name, with the snapshot's captured `name` as the authority so a Figma rename shows up
on the next refresh rather than whenever someone rereads the prose. Orphaned DS entries
now fail too - a rename leaves debris at both ends, and only one end was visible.

**Two fictional libraries keep the engine general.** `test/fixtures/demo-ds` (Tidepool) and
`test/fixtures/harbor-ds` (Harbor) are audited end to end and compared with committed reports
(`test/demo-ds.test.mjs`, `test/harbor-ds.test.mjs`). Their conventions differ on purpose: React and a
data-attribute theme in one, Vue, a class theme, a variable prefix and snapshot files under their own names in
the other. Each plants known differences, and the test checks each one is found and nothing else fails. A
check built around one library's habits shows up as a false failure in the other: Harbor exposed prop values
read in lowercase, a focus ring counted as a border and as a literal with no Figma value, and a flex-shrink rule
that failed every fixed-height control. A new check runs on both before it ships.

**The test for a good engine fix:** it must be expressible without naming the
project that surfaced it. If the fix needs a hardcoded component, token or path,
it belongs in that project's `structure-contract.mjs`, not here.

**What must never be auto-fixed.** Declaration gaps - undocumented broad rules,
missing contract entries, state exemptions, unacknowledged annotations - encode a
human's reason for a deliberate divergence. Generating them from whatever the code
currently does converts the audit into a rubber stamp: it would have recorded "the
code uses the retired token, noted" and hidden a DS state change instead of
surfacing it. Auto-fix mechanical value divergences only (`--fix`); everything else
must fail until a person decides.

**Worked example (2026-08-02) - the guard that had to stay a rendered assertion.**
A `.menuList svg { color: menuList/iconPrimary }` broad rule silently dimmed a
`.infoButton` nested inside a menuList row: both rules are `.class tag` at equal
specificity, and `.menuList svg` came later in source, so it won for the badge's SVG
- rendering it `#5e5e5e` instead of the infoButton's own `#bfbfbf`. Gate
[9] had already passed `.menuList svg` as "ISOLATED"; documenting a broad rule does
not prove every sub-component nested under it survives.

The tempting engine fix - a static check that flags any broad `.P tag` that could
shadow a sub-component `.S tag` - was built and **thrown away**: it cannot know which
components actually nest. It reported 18–156 findings, almost all impossible nestings
(`.infoButton svg` "shadowing" `.empty-state svg`), because CSS alone has no DOM
model, and here the real nesting is created in a JS template string the static HTML
scan never sees either. A gate that noisy gets muted, which is worse than no gate.

The correct guard is a **rendered assertion** measuring the sub-component's computed
colour *in its parent context* (`selector: '.menuList .infoButton svg'`, with a
`probe` that nests them), one per mode. It uses the real cascade, so it is exact and
silent until it actually regresses - verified by reverting the CSS fix and watching
only those two assertions fail. The lesson: when the risk is a cascade/nesting
outcome, the guard belongs in Gate [24] (Renders correctly in a browser) (rendered), not in a static selector scan.
The isolation-fix override rules themselves are then documented in `ALLOWED_BROAD_RULES`
as `ISOLATION FIX`.

## Figma build benchmark - the builder measured against the same requests every time

`test/figma-bench/` keeps a set of build and change requests (`requests.json`: each as a person asks it, in the
builder's words or in a person's own, the answers a person gives to what it asks, as operations, and what it must hold
once built) and an invented system to run them on (`system.json`). `node test/figma-bench/bench.mjs` runs each through
the engine's own path (the spec, the change, a template, a foundation) and its script on a stand-in for Figma that lays
out auto layout and sizes a layer by the variable bound to it (`standin.mjs`), and scores it on separate counts, never
one number:

- **runs, asked:** the script runs, and what was asked is there.
- **sense:** what was built makes sense, not only exists: a boolean named for a part (`showBadge`) shows or hides that
  part, and a larger step on a size scale is larger than the one it was copied from.
- **asks:** each question the request owes was asked. Nothing is built while a question is open, as `--figma-build`
  and `--figma-change` refuse to, so a request in a person's words that the builder cannot read is scored on what it
  asked, never on a guess it built.
- **untouched, system:** nothing else changed, and only the system's components and variables are used.
- **rules:** the construction rules (`construction-grammar.mjs`, read again with the result in) the result breaks that
  what it was built from did not.
- **layout, unsaid:** no layout fault the result did not have before (`layout-faults.mjs`), and none the script left
  unsaid; with the questions asked and the time it took.

No model is asked on this path, so it spends no tokens: an agent's turns and tokens on the same requests are the skill
evaluation's. The kept results (`results.json`) are what `test/figma-bench.test.mjs` holds every run to, so a change to
the builder or its guide that scores worse on any count fails the suite; `--keep` writes them again only when a change
is meant.

**On a team's own library.** `node test/figma-bench/bench.mjs --source <project>` draws the same kinds of request from a
project's own Figma capture (a step past the largest on a size scale, a boolean for a part a component lacks and one for
a part it has, a bare copy and a copy that drops a property, a variable beside one that points at another), runs them on
a stand-in built from that capture, and scores them on the same counts, held to the rules the engine reads from that
library. A team's library is private: the results stay on the computer that ran it
(`DESIGN_SYSTEM_ENGINE_EVAL_PRIVATE_OUT`, else `~/.config/rms-engine/figma-bench`), held to the run before, and nothing
of it is written here.

**Checked by a person.** `--sample <n>` writes a sheet (`review/<date>.md`) of what was asked, what was built and the
counts, with a line for a person (QA, the system's owner) to say whether the counts hold, and beside it the scripts that
build the sample in Figma (`review/<date>/figma-0.js` for the system, then one a request, run in order on an empty file
with the Figma MCP's `use_figma`): each request a section with its component Before and After, the engine's own script
run on After and every new boolean shown on, so the person judges what they see, never only what the run says it did.
The run reads the sheets back and says on how many the counts held. A new kind of request gets a request here when it
is built; a request is never changed to make a run pass.

## Skill evaluation - a guide change is measured before it ships

The guide is instructions for an agent, so a change to it (the main file, a recipe or a reference file) can
make the skill worse in ways no unit test sees. `test/skill-evals/` runs the real skill headless
(`claude -p "/rms-design-system-engine <task>"`) on fixed tasks and scores each run by code: what the agent ran,
the files after, and the rules it must never break (asking for a token in the chat, committing, pushing,
hand-editing a snapshot or `ds-config.json`, applying the hand-back unasked). It spends model tokens, so it is
not part of `node --test`.

**One command for a guide change.** `node test/skill-evals/continuous.mjs` measures the committed engine (the guide
tasks with the skill on Haiku, 3 runs each, `new-ui-saved` at 10), waits out a usage limit and carries on, then
records the runs: the entry at the top of `RESULTS.md` (the guide set and project measured, what changed since the
entry before from the commits and the guide files they touched, and the pass count, cost, input and rule violations
against the runs recorded for that entry), the `records/` folder and its README row. A failed check is listed and the
command exits 1: the engine is fixed and measured again before the change ships. `record.mjs <name> <results> --entry`
does the recording alone, for runs made by hand.

**A run the engine fell over in is never a pass.** A run records what ended it (`ended`: the agent finishing, a
ceiling, an error, or the engine falling over). One the engine fell over in is counted apart in every pass column
(`4/5 · 1 engine fault`), never as a pass and never among the agent's misses, and nothing is adopted on a side that
holds one: the measurement is about the engine until it is fixed and measured again.

**When the agent's model changes**, the guide tasks are run on the new model (`continuous.mjs --model <id>`) and
read beside the last record of the old one: `node test/skill-evals/model-change.mjs <record before> <record after>`
lists the guidance that stopped working, gathered by the recipe the router hands each task, with the checks each now
fails, what started working, and what following the guide cost each model before its first write. It exits 1 when
any guidance stopped working.

**What each recipe is worth.** `node test/skill-evals/prune.mjs --against <record> [--model <id>]` takes each recipe
out in turn, on a throwaway copy of the engine at HEAD with that recipe cut to its title, runs the tasks the router
sends to it, and reads them beside the record of the whole guide on the same model: a recipe *earns* its place when a
task fails without it, *saves reading* when the same tasks pass but read more without it, and *adds nothing measured*
when they pass the same reading no more. The last is a candidate to cut down, never cut on that alone: a task follows
one path through a recipe, and the recipe serves more requests than the tasks name.

**Types.** The modules marked `// @ts-check` (the ones that read and write the captures, to start) are checked by
TypeScript as the JavaScript they are, with no build step: `test/types-checked.test.mjs` runs the check with the
suite's own TypeScript and Node types (`test/.ci-tools`), strict mode off, since what it is for is a field read
under a name its shape does not have. A shape such a module passes around is said once in a JSDoc `@typedef`.

A fuller comparison (Sonnet, a baseline guide, the adoption rule):

```bash
node test/skill-evals/run.mjs --variant cookbook --model claude-sonnet-5 --runs 5 --set all --jobs 1 --resume
node test/skill-evals/run.mjs --variant cookbook --model claude-haiku-4-5-20251001 --runs 3 --set all --jobs 1 --resume
node test/skill-evals/report.mjs --a baseline --b cookbook --model claude-sonnet-5 --runs 5 --model claude-haiku-4-5-20251001 --runs 3
```

- **Variants.** `baseline` is the guide at a git ref (`--ref`, default the `guide-monolith` tag), `cookbook`
  the guide in the checkout, `skill` the same as a native Claude Code Skill (`SKILL.md` built from the main
  file). Every variant runs on the same engine; only the guide differs.
- **Isolation.** Each run gets a fresh copy of the demo design system and a fresh `HOME` holding only the
  variant, no MCP servers, a fixed tool list, a turn limit and a budget, and none of the evaluating session's
  environment.
- **The same project on both sides.** Each version is measured on its own checkout, so the demo design system
  (`test/fixtures/demo-ds`) is part of what is measured: a change to it changes every task. Every run records
  the project's hash, and `RESULTS.md` records it ("Project measured"). A test that needs more in the demo lays
  a folder over its copy instead (`fixtureProject(…, { overlay })`, as `test/fixtures/demo-primitives` does);
  when the demo itself has to change, the version before is measured again on the new one.
- **Tasks.** `tasks.mjs` is the development set, used while writing recipes; `heldout.mjs` is the held-out
  set, not looked at while writing them. Adoption is decided on the held-out set. Private tasks
  (`DESIGN_SYSTEM_ENGINE_EVAL_PRIVATE_TASKS`) write only under `DESIGN_SYSTEM_ENGINE_EVAL_PRIVATE_OUT`, never in the repository.
- **A run the API refused is not a result.** A usage limit or a 429 stops the pool without writing a row;
  the same command with `--resume` carries on. A results file from another guide or engine is refused.
- **A run that never reached the engine is not a result either.** A run whose every call to the engine died in
  the shell measures the machine, not the guide: it is refused before it is scored, nothing is written, and the
  message says to check the PATH rather than to wait. The line is node, which `makeHome` puts in every run's bin;
  the engine's own command missing is what the no-engine side measures and is never refused.
- **Adoption rule** (`report.mjs`, applied by code, per model): no held-out task with a lower pass rate (a
  lower task is re-run 10 more times on both variants before it counts), no new rule violation, a total pass
  rate equal or higher, and fewer input tokens; the development set shows no lower task either. The report
  refuses to decide on a partial measurement.
- **Scorers are code, and they are tested** (`test/skill-evals.test.mjs`). When a transcript read by hand
  disagrees with its score, the scorer is fixed, and `rescore.mjs` scores the saved runs again.
- **A rescore scores only what the row can see.** There is no project behind `rescore.mjs`, so a check reads
  what the row kept: whatever the checks read is kept with the run, and the row records which paths they read.
  A run whose checks now read something the row can neither hand over nor vouch for as absent is left exactly
  as it was scored, naming the file (`⏭ … kept as scored`) - a score on evidence that is not there is not a
  score, and the live one was. `rescore-build.mjs` rebuilds the run's project from the fixture, so this is not
  its problem.

Any change to the guide files needs a fresh evaluation run before it is merged. `test/guide-structure.test.mjs`
keeps the split whole (index, recipe template, the main file kept to 18,000 characters, under the 19,899 a Claude
Code compaction keeps of it, so every rule in it survives a long session, no paragraph in two files, every
pointer resolves, every recipe-check command runs on the demo).

### Rendered assertions per mode

**Every mode-varying token needs a rendered assertion per mode.** A `RENDERED_ASSERTIONS`
entry pins one `colorScheme`. If the token resolves differently per mode and only one mode
is asserted, the other is unguarded and will drift undetected - which is exactly how the
light-mode hover colour in the refresh-figma recipe's real case went stale. When you add an assertion for a colour that
varies by mode, add the sibling assertion for the other mode in the same commit.
