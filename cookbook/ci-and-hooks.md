# CI, webhooks and hooks

**Use when.** the person asks about CI, Figma webhooks, git hooks, or the project's Claude Code hooks.

## Steps

1. The project's Claude Code hooks: `--install-hooks`, `--remove-hooks`, or `"hooks": false` (the main guide's rule). `--install-hooks` also writes git's `pre-commit` and `pre-push` hooks, which run `rms-design-system-engine --git-check commit|push`: a commit only warns, a push refuses while a finding is left, both only for the components and tokens the change uses (accepted debt, kept differences and Figma's own work never count). It writes `post-commit`, `post-merge` and `post-rewrite` too, which run `--git-rebuild`: the person's own control center built again quickly after each commit and pull, in a process of its own so git never waits, only where a page was built, never published. A project with hooks of its own gets the line to add instead. They also route each `/rms-design-system-engine` request before the agent reads it, check each UI edit when it is made (`"editCheck": false` turns that part off), let a Figma write through only as the engine's own `--figma-edits` script once the person said yes, and, when the route gave a line the person has to hear (the Figma snapshots were not refreshed, the skill does not change Figma), send the agent back once if its final reply leaves it out.
2. CI and webhooks: the sections below.

Always: relay the SUMMARY block as it is, then follow its `NEXT:` line. Change code, config or snapshots only when the person asks for that change.

## Read more

- `rms-design-system-engine --reference config`: *More settings*

```recipe-check
rms-design-system-engine --doctor
```

---


## Webhook Automation

Once deployed, the webhook server auto-triggers parity checks on every DS change without manual invocation:

```bash
# Start the server (keep running)
node ~/.claude/skills/rms-design-system-engine/lib/webhook-server.mjs

# Register with Figma once (public URL required)
FIGMA_TOKEN=xxx node ~/.claude/skills/rms-design-system-engine/lib/setup-webhook.mjs --url https://your-host.com/webhook

# Manage webhooks
node ~/.claude/skills/rms-design-system-engine/lib/setup-webhook.mjs --list
node ~/.claude/skills/rms-design-system-engine/lib/setup-webhook.mjs --delete <id>
```

Configure `webhook.port` and `webhook.secret` in `ds-config.json`. The passcode is required: the server will not start, and setup will not register, without one, and setup offers a fresh one to paste. The server listens on this computer only (`127.0.0.1`), so Figma reaches it through a tunnel or a proxy in front of it; set `webhook.host` (`"0.0.0.0"`) only where it is meant to be reached directly. Events closer together than a run takes are one run (`webhook.minIntervalSec`, 60 by default).

---


## CI Setup

**A pipeline no webhook can start.** When the pipeline lives in a repository of its own (the control center's, the team's)
and the code repository may only be read (no webhook, no job there), run it on a schedule (every hour) and start it
with `rms-design-system-engine --ci-changed`: it asks each source for its latest commit (the code, each store read from
GitLab, the intent layer, the profile), Figma for its file's version (with `FIGMA_TOKEN`) and the engine for its own,
and exits 3 when none moved since the last build, so the job stops in seconds; 0 names what moved. After a build that
succeeded, `--ci-changed --record` keeps what it was made from in `.design-system-engine-out/ci-last-build.json` (keep that
file in the pipeline's cache). A source that cannot be read counts as moved: a build too many, never a change missed.

**Accessibility never gets worse.** On a merge request or pull request, after the audit, `rms-design-system-engine
--a11y-no-worse` fails (exit 1) on an accessibility blocker the base branch's last build did not have, naming each; exit 0
is no new blocker (or no base kept yet), exit 2 that this run measured nothing. On the base branch, after the audit,
`--a11y-no-worse --record` keeps the base. The GitLab and GitHub jobs that carry it from one to the other are in the
engine's `docs/test-accessibility.md`, under *Accessibility never gets worse*; the options are in `--reference usage`.

**Each component against its last build.** With `codeReading.pictures: true`, the audit pictures each component in every
mode and state. On the base branch, `rms-design-system-engine --pictures --record` keeps them
(`.design-system-engine-out/pictures-last-build`, in the pipeline's cache, as the accessibility result). On a pull
request, `--pictures` names each component that draws differently and by how much, marked in
`.design-system-engine-out/pictures-diff`. Exit 1 only with `codePicturesStrict: true` and a change nobody signed off
(`--sign-off "new pictures of <component>"`), 0 otherwise or with no base kept, 2 with no pictures. Pictures another
browser drew are never held against the change: it says to keep them as the new references.


**The findings on the line they are about.** The audit writes them in the file each host already reads, so a reviewer
meets a finding in the diff rather than on a page of its own.

GitHub, after the audit step in the same job:

```yaml
      - run: rms-design-system-engine --sarif
      - uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: .design-system-engine-out/findings.sarif
```

GitLab, in the audit's job:

```yaml
    script:
      - rms-design-system-engine --code-quality
    artifacts:
      reports:
        codequality: .design-system-engine-out/code-quality.json
```

A check that fails is an error, one that only advises a warning, and what blocks a merge stays the team's own rule. A
finding about the system rather than a file keeps no line, and the run says how many of those there are, so a shorter
report is never read as every finding.

**The result in the team's chat.** Add `--notify` to a scheduled run and it posts one line saying what failed, what got
worse or was fixed since the run before, what is open, where to read it and which job said so; on a control center build
it says whether the page was built and published. The address goes in the job's secrets as `DSE_CHAT_WEBHOOK` and is read
from there alone, never from `ds-config.json` and never printed, and it must be `https`. It posts `{ "text": "…" }`,
which is what most chat services read; one that reads another field is named with `DSE_CHAT_FORMAT=content`. With
`DSE_CHAT_WEBHOOK` unset the run says so and posts nothing.

**The construction rules on every pull request, in one line.** After `actions/checkout@v4`, add
`- uses: rafaelmatosdasilva/rms-design-system-engine/templates/actions/construction-check@main`. It fails on a component
that breaks a rule the team decided and warns on the rest, each as an annotation on the pull request; it reads the
committed Figma capture and the component files, needs no token, and changes nothing.

To run the engine on every PR/push via GitHub Actions, add `.github/workflows/design-system-engine.yml` to your project:

```yaml
name: Design system engine
on:
  push:
    branches: [main]
  pull_request:
jobs:
  design-system-engine:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v3
        with:
          version: 9
      - run: pnpm install
      - run: pnpm design-system-engine
        env:
          FIGMA_TOKEN: ${{ secrets.FIGMA_TOKEN }}
          FIGMA_FILE_KEY: ${{ vars.FIGMA_FILE_KEY }}
```

To check the construction rules on their own, add this step:

```yaml
      - run: pnpm design-system-engine --construction-check
```

It exits 1 when a component breaks a rule the team decided, and 0 otherwise. A rule nobody has decided yet that
components already break is a **warning**: said and never failing the run, so a pipeline shows the work ahead without
blocking on it. `--warnings-as-errors` fails on both, and `--json` writes the same as data (`errors`, `warnings`,
`counts`), for a job that posts it as a comment.

**Prerequisites:**
- `ds-config.json` must be **committed** (it contains no secrets - only paths and the public Figma file key). If it's in `.gitignore`, CI will fail immediately with a clear message.
- `structure-contract.mjs` must be committed (it's safe to commit - no secrets).
- `FIGMA_TOKEN` must be added to GitHub Secrets.
- `FIGMA_FILE_KEY` can optionally be set as a GitHub Variable (used for logging context; `ds-config.json` is the actual source).

With `FIGMA_TOKEN` set, `pnpm design-system-engine` is fully self-contained: it auto-refreshes the snapshots it can via any-plan endpoints. The bound-token and state snapshots come from the Phase 1 Plugin API walk and are committed.
