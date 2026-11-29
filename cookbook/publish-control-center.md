# Publish the control center

**Use when.** the person wants the control center shared with the team: one link everyone opens, rebuilt from what is merged ("publish the control center", "a link for the team", "put it on GitLab Pages").

## Steps

1. Run `rms-design-system-engine --publish-control-center`. It writes the CI job for the project's host, as its git remote says: `.github/workflows/control-center.yml` for GitHub Pages, or a `pages` job for GitLab Pages (in `.gitlab-ci.yml`, or `.gitlab/control-center.gitlab-ci.yml` to include when the project already has a pipeline). `--host github` or `--host gitlab` chooses when the remote says neither; `--print` shows the job without writing it.
2. The job, on every push to the default branch: checks out the engine and the products beside the system (`products.json`), builds the control center, runs the audit (a failing audit still publishes; the page shows the differences), builds the page again, checks it against the system (a page that fails is not published) and publishes `public/`. It also builds at once when the intent layer's own repository says it changed (the small job written to `.design-system-engine-out/intent-layer-job.yml`, with the token to add there once), and every hour when the intent layer, a store, the Figma file or the engine moved since the last build (on GitLab, the hourly schedule is added once: Build, Pipeline schedules).
3. Tell the person what the printed lines say to do once: turn Pages on (GitHub: Settings, Pages, Source: GitHub Actions), and who can open the page. A GitHub Pages site is public even from a private repository (only GitHub Enterprise Cloud keeps it private); GitLab Pages can be kept to project members (Settings, General, Visibility, Pages).
4. A job already there is never overwritten; commit the new one only when the person asks. A local `--control-center` stays a preview.
5. A team that keeps the page in a store of its own (`stores.controlCenter` in `ds-config.json`, often from the company's profile): `--publish-control-center` sends the page built last there (with what it links to, never the rest of its folder) instead of writing a job, as a commit or a merge request, only when GitLab lets this person write it; relay its line. It also writes `.design-system-engine-out/control-center-store-job.yml`, the job for the store's own project that rebuilds the page every hour when something moved: relay where to add it.
6. A person who wants their own copy rebuilt, or a team with no CI runner (its job never runs): `rms-design-system-engine --auto` builds one round now from this computer - only the steps the change reached - and sends it to the team's store when there is one and the page changed. Nothing rebuilds by itself: no job is installed and nothing runs on a schedule, so a round happens when someone asks. A scheduler of their own can call `--auto` on whatever rhythm they choose.

Always: relay the SUMMARY block as it is, then follow its `NEXT:` line. Change code, config or snapshots only when the person asks for that change.

## Read more

- `rms-design-system-engine --reference usage`: *The living control center*

```recipe-check
rms-design-system-engine --publish-control-center --print
```
