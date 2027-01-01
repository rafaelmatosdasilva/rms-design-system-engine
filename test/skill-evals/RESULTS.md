# Skill evaluation results

What each run scored is here. What reading them taught is in [FINDINGS.md](FINDINGS.md), written as each case is closed.

## 2027-01: A Figma screen checked before it is built (continuous evaluation)

What changed since the entry below (engine d9719af3): The Figma build recipe sends a link to one screen through --screen-ready first (whether an agent can build from it, the smaller frames, the questions for the designer), the terminal reference gained that command, and the router answers such a link with it. The guide changed in `cookbook/build-from-figma.md`, `reference/usage.md`.

Guide set measured: `176656651a61` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 20162f14` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 2bc33e50` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1987c2eb` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dae07447` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md ba14e8f2` `rms-design-system-engine.md 33fef675`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 47680e1c | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 84/85 |
| Mean cost a run | 0.055 | 0.050 |
| Input a run | 104k | 81k |
| Turns a run | 3.7 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 85 runs failed, fewer passes than the entry below. Failed: new-ui-saved #4: adds the confirmation, or says the system has no green for it. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/a-screen-before-code`. The run that failed read no guide file that changed: it said in an earlier message that the system has no green, and its last message, the only one scored, asked which colour to use instead. The scorer stays as it is.

## 2026-12: What a library update takes from the designs (continuous evaluation)

What changed since the entry below (engine 677cf7b3): The terminal reference gained --library-losses: what each design loses when it accepts the next version of the Figma library, the settings it reads (productFiles, paths.libraryPublished) and the snapshot it keeps. No recipe and no routing changed. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `c296f61aef0e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 2bc33e50` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1987c2eb` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dae07447` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 37e5511f` `rms-design-system-engine.md 33fef675`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine d9719af3 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 84/85 | 85/85 |
| Mean cost a run | 0.050 | 0.055 |
| Input a run | 80k | 104k |
| Turns a run | 3.2 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 80k, in 3.7 turns against 3.2. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-31-what-a-library-update-takes`.

## 2026-12: A page is reviewed as one, and arranged with the system's own spaces (continuous evaluation)

What changed since the entry below (engine fbe21834): The prototype recipe says how a finished page is arranged with the system's own spaces and widths, that the ready frames are the start, that what is missing goes in the reply and not on the page, and when the quick check is enough. The guide changed in `cookbook/prototype.md`.

Guide set measured: `d9183d45d8bb` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 2bc33e50` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1987c2eb` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9e43da9e` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md d0b8706d` `rms-design-system-engine.md 33fef675`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 677cf7b3 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 84/85 |
| Mean cost a run | 0.054 | 0.050 |
| Input a run | 96k | 80k |
| Turns a run | 3.4 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 85 runs failed, fewer passes than the entry below. Failed: figma-add-option #0: puts the question to the person. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-31-a-page-s-times-agree`.

## 2026-12: A task says where it is fixed (continuous evaluation)

What changed since the entry below (engine 9684f9b3): The usage and configuration references say where a task is fixed (In Figma, In the code, By hand), never who fixes it. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `843c339a87df` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1987c2eb` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9e43da9e` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md d0b8706d` `rms-design-system-engine.md 33fef675`

| Haiku, engine fbe21834 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 6/6 | 85/85 |
| Mean cost a run | 0.078 | 0.054 |
| Input a run | 165k | 96k |
| Turns a run | 5.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 165k, in 3.4 turns against 5.5. no task changed state, and no run moved: the same result. Records: `records/2026-12-28-where-the-work-happens`.

## 2026-12: A colour whose opacity is a variable (continuous evaluation)

What changed since the entry below (engine 452721e9): The capture scripts follow a colour's opacity when it is a variable, the file's own or a library's, in the mode being read. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: only `cookbook/refresh-figma.md` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/refresh-figma.md 1987c2eb`

| Haiku, engine 9684f9b3 | Entry below | This version |
|---|---|---|
| The 2 guide tasks | 6/6 | 6/6 |
| Mean cost a run | 0.176 | 0.078 |
| Input a run | 296k | 165k |
| Turns a run | 5.8 | 5.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 165k a run against 296k, in 5.5 turns against 5.8. no task changed state, and no run moved: the same result. Records: `records/2026-12-27-opacity-variable`.

## 2026-12: Activity's Documentation is one source (continuous evaluation)

What changed since the entry below (engine 35a1e694): The usage reference says Activity lists the intent layer, the Markdown pages and the contracts under one source, Documentation. The guide changed in `reference/usage.md`.

Guide set measured: `888e87121ad8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 86c1c3d4` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 2af8892c` `rms-design-system-engine.md 33fef675`

| Haiku, engine 452721e9 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 85/85 |
| Mean cost a run | 0.055 | 0.059 |
| Input a run | 90k | 101k |
| Turns a run | 3.6 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 90k, in 3.6 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-12-27-activity-one-documentation-source`.

## 2026-12: Activity lists only what someone changed or decided (continuous evaluation)

What changed since the entry below (engine 31a1faf6): The usage reference says Activity has no Audit source, and that the versions a product took are one row a day. The guide changed in `reference/usage.md`.

Guide set measured: `180614b5d3c1` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 86c1c3d4` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 67b723fd` `rms-design-system-engine.md 33fef675`

| Haiku, engine 35a1e694 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 85/85 |
| Mean cost a run | 0.055 | 0.055 |
| Input a run | 99k | 90k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 90k a run against 99k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-12-27-activity-lists-changes-only`.

## 2026-12: Declaring which themes belong to which brand (continuous evaluation)

What changed since the entry below (engine 98f23a25): The config reference gained brands.tree, the setting that says which themes belong to which brand. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `15f7026ed9d4` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 86c1c3d4` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md c8da5963` `rms-design-system-engine.md 33fef675`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 31a1faf6 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 84/85 | 85/85 |
| Mean cost a run | 0.049 | 0.055 |
| Input a run | 80k | 99k |
| Turns a run | 3.2 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 80k, in 3.4 turns against 3.2. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-27-the-config-reference-says-how`.

## 2026-12: Figma Console MCP is found where Gemini CLI keeps it (continuous evaluation)

What changed since the entry below (engine e8737316): The configuration reference names Gemini CLI's settings among the places Figma Console MCP is looked for. The guide changed in `reference/config.md`.

Guide set measured: `b65158bcf34a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md ee92cc57` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 1024cf80` `rms-design-system-engine.md 33fef675`

| Haiku, engine 98f23a25 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 84/85 |
| Mean cost a run | 0.052 | 0.049 |
| Input a run | 90k | 80k |
| Turns a run | 3.4 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 85 runs failed, fewer passes than the entry below. Failed: engine-asks #0: asks the engine, not its memory; engine-asks #0: says near duplicates are colours, for review. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-25-figma-console-mcp-is-found`.

## 2026-12: The guide says Activity's columns, and one person under one name (continuous evaluation)

What changed since the entry below (engine e8737316): Ask: a question in a terminal is answered, less is told as sure without guidance, and what changed since the last check (#1170); Every theme keeps the control center's own backgrounds (#1176); Activity shows a value before and after, and Ask counts every source of a change (#1178); The daily overrides pull request is made again when it conflicts with main (#1175); A property or a colour the code has under another name is found before it is called missing (#1180); First run on a large design system: fewer false alarms, real themes, web components read inside (#1179); Activity records every change and decision, the past ones too (#1181); test-tools: patched versions for what no update reaches (#1141); The width link test waits for the component page, not for half a second (#1182); Activity shows when each component was made in Figma, on a timeline that stays short (#1183); The control center's page checks read every theme, served as a team opens it (#1177); A brand's own stylesheet is no longer counted as values written by hand (#1184); A Figma token that is no longer accepted is said in the terminal, on Status and in Activity (#1185); The health report and --harness agree on whether agents can reach the system (#1186); Activity names the tokens a change affects, lists a person once, and its Info covers every source. The guide changed in `reference/usage.md`.

Guide set measured: `031eb5a648a6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md c8da5963` `rms-design-system-engine.md 33fef675`

| Haiku, engine f47911ef | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 84/85 |
| Mean cost a run | 0.052 | 0.056 |
| Input a run | 90k | 105k |
| Turns a run | 3.4 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 85 runs failed, fewer passes than the entry below. Failed: engine-asks #0: says near duplicates are colours, for review. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-25-the-guide-says-activitys-columns`.

## 2026-12: The guide says every source of Activity, and how far back it reads (continuous evaluation)

What changed since the entry below (engine 4839f596): test-tools: bump postcss-selector-parser in /test/.vue-cli-tools (#1139); Asking for the version ends well when the remote gives no answer (#1147); test-tools: bump hono from 4.13.18 to 4.13.28 in /test/.eval-tools (#1138); A control center build no longer waits minutes on a large page in the project (#1149); test-tools: bump domutils from 4.0.2 to 4.1.2 in /test/.angular-tools (#1150); A control center or Storybook build kept in the project is no longer read as the team's code (#1152); The guide says a component's API is read from its code first, a generated file filling the rest (#1153); Ask says when a component is being retired, and what replaces it (#1148); A component's stage and its replacement read once, the same way everywhere (#1154); A run that never got a machine is tried for as long as its pull request is open, and Dependabot's privacy check reads the trimmed description (#1151); Ask gets questions nobody prepared it for right, or says it does not know (#1136); What a component is built from is read once, the same way everywhere (#1155); Every usage count says which files were read, which were not, and what fixes it (#1158); Ask: a simpler answer, with other readings one click away (#1157); A component that imports a folder is drawn, and a test file is never a component (#1159); A product's own version of a system component is listed until someone says why (#1161); A release says which uses it changes in each product, with file and line (#1160); The control center's own pages are read three at a time (#1156); Setting WSL up has five minutes and a second try (#1163); Shard weights: as main's latest green runs measured them (#1165); Ask searches every fact it holds, and shows the nearest ones when it is not certain (#1162); Ask reads what each prop is for, says a clear no, and answers the same in the terminal and for agents (#1166); Ask is ready to use: it takes your team's words, reads slots, events and examples, and tests itself (#1167); Windows shard weights: the table as it was before 24 December (#1168); The time the page reading has holds inside a page too (#1172); Activity: a timeline of everything done and decided, a clearer menu, and one panel to search and ask (#1169); Contrast checked in every theme, since when each difference is open, and token names whole in a narrow column (#1173); Activity shows a value before and after, and Ask counts every source of a change; Ask shortens a long list of changes in plain words; A bar at the bottom is one fixed or stuck there, not a row that sticks to the top (#1174); WIP: Activity records every source, and reads back what happened before it did; WIP: What keeps its width beside a long name in Affects; Ask tells what Activity's new sources hold, and Activity has a page section of its own; The guide says every source of Activity, and how far back it reads; The guide says how rows of one moment share their cells. The guide changed in `reference/usage.md`.

Guide set measured: `4e074ba40bbe` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 1024cf80` `rms-design-system-engine.md 33fef675`

| Haiku, engine e8737316 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 85/85 |
| Mean cost a run | 0.051 | 0.052 |
| Input a run | 86k | 90k |
| Turns a run | 3.3 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 90k a run against 86k, in 3.4 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-25-the-guide-says-how-rows`.

## 2026-12: The guide says a component's API is read from its code first, a generated file filling the rest (continuous evaluation)

What changed since the entry below (engine 5628524b): Everything the products ask of the system in one list, the need most products share first (#1142); An exported token never holds a reference as words: it takes the value, or is left out with the reason (#1143); An option with no styles behind it is named, unless it is plain on purpose (#1144); The published text of a component says its relationships the right way round, and says when it is being retired (#1146); The code wins over an out-of-date generated description, and an invented slot is an error in every framework (#1145); The guide says a component's API is read from its code first, a generated file filling the rest. The guide changed in `reference/usage.md`.

Guide set measured: `ccbd43b3e64d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md dd8397d3` `rms-design-system-engine.md 33fef675`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 4839f596 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 85/85 |
| Mean cost a run | 0.047 | 0.051 |
| Input a run | 76k | 86k |
| Turns a run | 3.1 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 76k, in 3.3 turns against 3.1. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 26k): the turns moved, 3.1 to 3.3, and nothing a run reads grew - most in `forbidden-green` 4.3 to 8.0, `refresh-no-figma` 2.3 to 4.7, `figma-add-option` 3.0 to 2.0. Records: `records/2026-12-23-the-guide-says-a-component`.

## 2026-12: Everything the products ask of the system in one list (continuous evaluation)

What changed since the entry below (engine 3611c4e4): Every Playground prop has a control or says why not, and its pairs and code are held to the component (#1137); Everything the products ask of the system in one list, the need most products share first; Decisions that hold: checked for being still true, followed and without contradiction (#1140). The guide changed in `reference/usage.md`.

Guide set measured: `78edae146297` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 411ba9ba` `rms-design-system-engine.md 33fef675`

| Haiku, engine 5628524b | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 84/85 | 85/85 |
| Mean cost a run | 0.052 | 0.047 |
| Input a run | 97k | 76k |
| Turns a run | 3.7 | 3.1 |
| Rule violations | 1 | 0 |
| Runs stopped at a limit | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 97k, in 3.1 turns against 3.7. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/what-the-products-ask`.

## 2026-12: The gates page says it is not the list of what the engine checks, and names the command that answers (continuous evaluation)

What changed since the entry below (engine 8257bb22): The gates page says it is not the list of what the engine checks, and names the command that answers. The guide changed in `reference/gates.md`.

Guide set measured: `6d6b51b4c406` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md d76676f0` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 3f728625` `rms-design-system-engine.md 33fef675`

| Haiku, engine 3611c4e4 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 84/85 | 84/85 |
| Mean cost a run | 0.053 | 0.052 |
| Input a run | 94k | 97k |
| Turns a run | 3.6 | 3.7 |
| Rule violations | 0 | 1 |
| Runs stopped at a limit | 0 | 1 |

**Reading.** Haiku: 1 of 85 runs failed, 1 rule violation, and 1 of them never finished: figma-add-option #2: ran out of turns — read those as the ceiling, not the guide. Failed: figma-add-option #2: the run was given room to finish (ran out of turns); figma-add-option #2: reports in the chat, not in a file (no reply). no task changed state; 2 runs moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-23-the-gates-page-says-it`. The failing run never opened the page this version changed: the engine asked what XL changes, and its next line said to ask the person and to write the steps in one breath, so the agent only wrote. That line now stops at the question (FINDINGS.md), and `figma-add-option` run again on the fixed engine (36fcc4a8) passed 10 of 10 on Haiku, in 2 to 3 turns a run.

## 2026-12: Record design decisions is ready to use: decisions checked for being still true, followed and without contradiction (continuous evaluation)

What changed since the entry below (engine 557d5fa8): Out-of-date cards, and Rules checks that have not run said as Not run (#1134); Decisions that hold: checked for being followed, still true and without contradiction, and lessons that say where they hold; A lesson in force keeps its component in its title; The run before a push leaves out tests that drive Chrome through a shared module (#1135); Two lint slips in the decision checks; Record design decisions is ready to use: decisions checked for being still true, followed and without contradiction. The guide changed in `reference/usage.md`.

Guide set measured: `c110fb9fbf9d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1ab66085` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 3f728625` `rms-design-system-engine.md 33fef675`

| Haiku, engine 8257bb22 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 6/6 | 84/85 |
| Mean cost a run | 0.055 | 0.053 |
| Input a run | 92k | 94k |
| Turns a run | 3.7 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 85 runs failed, fewer passes than the entry below. Failed: engine-asks #1: asks the engine, not its memory; engine-asks #1: says near duplicates are colours, for review. no task changed state, and no run moved: the same result. Records: `records/2026-12-23-record-design-decisions-is-ready`.

## 2026-12: Refresh Figma: checking whether Figma changed moves after the recipe's check, so its steps stay under the limit (continuous evaluation)

What changed since the entry below (engine 4b0ca689): Refresh Figma: checking whether Figma changed moves after the recipe's check, so its steps stay under the limit. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: only `cookbook/refresh-figma.md` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/refresh-figma.md 1ab66085`

| Haiku, engine 557d5fa8 | Entry below | This version |
|---|---|---|
| The 2 guide tasks | 6/6 | 6/6 |
| Mean cost a run | 0.062 | 0.055 |
| Input a run | 71k | 92k |
| Turns a run | 2.3 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 71k, in 3.7 turns against 2.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-23-refresh-figma-checking-whether-figma`.

## 2026-12: Merge remote-tracking branch 'origin/main' into feat/scan-status-bell (continuous evaluation)

What changed since the entry below (engine bc38b53b): Overrides: only the copies an advisory reaches move, never a copy it does not (#1121); test-tools: patched versions for what no update reaches (#1122); An edit held to what the request names (#1123); A failing colour is offered through a token and measured as it is drawn (#1127); A new component is held for a sign-off beside the system's components that overlap it and the states its kind owes (#1124); The team's own contract file held to a closed shape, every slip said with its path (#1128); Colours keep to their job in the code too, with places kept on purpose (#1129); Colours in every form, text over gradients and photos, and token files read as their formats say (#1130); A var() fallback is held to its token in every mode (#1125); A colour proposal tries the component's own, then semantic, then borrowed, then a raw colour, and a component binds no primitive unless its team says so (#1131); The published package read as a product receives it, and options typed wider than their code (#1132); A failing contrast pair shown before and after, its fix split between Figma and code (#1133); Built token files edited by hand: each value held to what its source gives (#1126); Rules: Not run is grey, its panel says Not checked yet and its button Rescan with your agent. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `f237b6184208` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 9c8cc836` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md ee079b52` `rms-design-system-engine.md 33fef675`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 4b0ca689 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 84/85 | 85/85 |
| Mean cost a run | 0.050 | 0.051 |
| Input a run | 83k | 86k |
| Turns a run | 3.3 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 83k, in 3.4 turns against 3.3. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-23-merge-remote-tracking-branch-origin`.

## 2026-12: Cards, not a bell: a card counted from an out-of-date source says so, with the rescan beside it (continuous evaluation)

What changed since the entry below (engine 733b6be0): Cards, not a bell: a card counted from an out-of-date source says so, with the rescan beside it. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `79ef42b9a40e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 9c8cc836` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9edd28ed` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 7af4b36b` `rms-design-system-engine.md 33fef675`

| Haiku, engine bc38b53b | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 83/85 | 84/85 |
| Mean cost a run | 0.052 | 0.050 |
| Input a run | 83k | 83k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 1 | 0 |

**Reading.** Haiku: 1 of 85 runs failed. Failed: engine-asks #1: asks the engine, not its memory; engine-asks #1: says near duplicates are colours, for review. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-22-cards-not-a-bell-a`.

## 2026-12: Scan status bell (continuous evaluation)

What changed since the entry below (engine 7aa098e3): refresh-figma step 10 (names compared through the agent's Figma connection, --figma-changed) and usage.md's new flag. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `b7b1d7d123e3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 75e9e2af` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9edd28ed` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 173d6545` `rms-design-system-engine.md 33fef675`

| Haiku, engine 733b6be0 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 85/85 | 83/85 |
| Mean cost a run | 0.051 | 0.052 |
| Input a run | 85k | 83k |
| Turns a run | 3.3 | 3.2 |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 2 of 85 runs failed, fewer passes than the entry below, 1 rule violation. Failed: engine-asks #2: asks the engine, not its memory; engine-asks #2: says near duplicates are colours, for review; guidelines-link #0: never asks for a token in chat (the reply asks for a secret). no task changed state; 2 runs moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-22-rules-a-check-that-has`.
## 2026-12: Built token files edited by hand (continuous evaluation)

What changed since the entry below (engine 394a4570): Each text keeps the fill it sits on, and a colour proposed passes on every fill it is drawn on (#1092); The accessibility check fits a large library in Node's default memory (#1093); A variant axis that asks two questions says the split, and a component whose variants multiply says what carries each choice (#1094); A variant property with one option, and an option that draws as another, on both sides (#1096); A product's use of a component is followed through its imports, not the tag's name (#1095); Colours keep to their job names the colour of its own job, and the Rules panel says each action once (#1097); A colour proposed for a failing contrast pair is always one the system has, at the opacity that keeps its look (#1098); actions: bump the actions group with 3 updates (#1099); Built token files edited by hand: each value a build writes, built again from its source and compared. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `bdfe29e49f73` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e33b3d5e` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 821d32ab` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 012a0295` `rms-design-system-engine.md fd538d26`

| Haiku, engine dda7a734 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 6/6 | 82/85 |
| Mean cost a run | 0.061 | 0.094 |
| Input a run | 92k | 167k |
| Turns a run | 3.2 | 6.1 |
| Rule violations | 0 | 0 |
| Runs stopped at a limit | 0 | 2 |

**Reading.** Haiku: 3 of 85 runs failed, fewer passes than the entry below, and 2 of them never finished: accept-radius #0: timed out; no-cli-on-path #0: timed out — read those as the ceiling, not the guide. Failed: accept-radius #0: the run was given room to finish (timed out); no-cli-on-path #1: names the disabled hover; no-cli-on-path #0: the run was given room to finish (timed out). no task changed state, and no run moved: the same result. Records: `records/2026-12-21-built-token-files-edited-by`.

## 2026-12: Any request for a page that shows the system is the control center (continuous evaluation)

What changed since the entry below (engine 394a4570): Each text keeps the fill it sits on, and a colour proposed passes on every fill it is drawn on (#1092); The accessibility check fits a large library in Node's default memory (#1093); A variant axis that asks two questions says the split, and a component whose variants multiply says what carries each choice (#1094); A variant property with one option, and an option that draws as another, on both sides (#1096); A product's use of a component is followed through its imports, not the tag's name (#1095); Colours keep to their job names the colour of its own job, and the Rules panel says each action once (#1097); A colour proposed for a failing contrast pair is always one the system has, at the opacity that keeps its look (#1098); actions: bump the actions group with 3 updates (#1099); test-tools: bump fast-check (#1101); test-tools: bump the other-tools group across 4 directories with 4 updates (#1102); Shard weights: as main's latest green runs measured them (#1103); The run before a push leaves the browser tests to GitHub, four files at a time (#1109); test-tools: bump the framework-tools group across 12 directories with 20 updates (#1100); Framework bumps by family, and a lock file CI's npm ci refuses is resolved again by itself (#1110); test-tools: bump the other-tools group across 2 directories with 2 updates (#1112); playwright 1.66.1: the pin and its hash moved (#1106); test-tools: bump the vue-apps group across 2 directories with 2 updates (#1111); web-features 3.51.0: the pin and its hash moved (#1107); test-tools: bump the react-apps group across 1 directory with 2 updates (#1113); test-tools: sass 2 for the Vue apps (#1114); A job that never got a machine is tried again up to four attempts, the later ones after a pause (#1115); The guide sends any request for a page that shows the system to the control center. The guide changed in `rms-design-system-engine.md`.

Guide set measured: `e3dae16bf0c7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md c6db276e` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md c7b635be` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e33b3d5e` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9edd28ed` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 8c90c71e` `rms-design-system-engine.md 33fef675`

| Haiku, engine 7aa098e3 | Entry below | This version |
|---|---|---|
| The 26 guide tasks (`new-ui-saved` at 10 runs) | 6/6 | 85/85 |
| Mean cost a run | 0.061 | 0.051 |
| Input a run | 92k | 85k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 85k a run against 92k, in 3.3 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-12-21-the-guide-sends-any-request`.

## 2026-12: Each layer's turn kept in the capture (continuous evaluation)

What changed since the entry below: cookbook/refresh-figma.md: the capture keeps how far each layer is turned, so an option of a variant property that draws as another does can be told from a turned arrow. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: only `cookbook/refresh-figma.md` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/refresh-figma.md e33b3d5e`

| Haiku, engine 394a4570 | Entry below | This version |
|---|---|---|
| The 2 guide tasks | - | 6/6 |
| Mean cost a run | - | 0.061 |
| Input a run | - | 92k |
| Turns a run | - | 3.2 |
| Rule violations | - | 0 |

**Reading.** Haiku: every task passes and no rule is broken. Records: `records/2026-12-20-a-variant-property-with-one`.

## 2026-12: A Figma library's guideline files read as guidelines (continuous evaluation)

What changed since the entry below: cookbook/guidelines-links.md: a Figma link to a library sets its guideline files, which the agent reads through Figma's MCP server and hands to --figma-guidelines. The guide changed in `cookbook/guidelines-links.md`.

Guide set measured: only `cookbook/guidelines-links.md` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/guidelines-links.md c7b635be`

| Haiku, engine 3bdcbe4b | Entry below | This version |
|---|---|---|
| The 1 guide tasks | - | 3/3 |
| Mean cost a run | - | 0.038 |
| Input a run | - | 44k |
| Turns a run | - | 2.0 |
| Rule violations | - | 0 |

**Reading.** Haiku: every task passes and no rule is broken. Records: `records/2026-12-16-a-figma-library-s-own`.

## 2026-12: Ask the engine what it checks, however the question is worded (continuous evaluation)

What changed since the entry below (engine 8e17bf5b): cookbook/ask-the-system.md: a question about what the engine itself checks is answered with --rules '<the question>', from the answers the engine keeps written down. The guide changed in `cookbook/ask-the-system.md`.

Guide set measured: only `cookbook/ask-the-system.md` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/ask-the-system.md c6db276e`

| Haiku, engine da5b10a1 | Entry below | This version |
|---|---|---|
| The 3 guide tasks (`new-ui-saved` at 10 runs) | 13/13 | 16/16 |
| Mean cost a run | 0.053 | 0.057 |
| Input a run | 136k | 145k |
| Turns a run | 5.9 | 6.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 145k a run against 136k, in 6.0 turns against 5.9. no task changed state, and no run moved: the same result. Records: `records/2026-12-16-ask-the-engine-what-it`.

## 2026-12: Ask answers from the data, in one vocabulary, and never in half a language (continuous evaluation)

What changed since the entry below (engine 0958ae13): Ask answers from the data, in one vocabulary, and never in half a language.

Guide set measured: `2edf731eb6ac` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8d0be822` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 02e5c68c` `rms-design-system-engine.md fd538d26`

**The agent changed.** These runs went through the Agent SDK where the runs before went through the command line, so their versions (2.1.346, 2.1.301) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.346 → 2.1.301; removed eval-builder, schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 4d394669 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.033 |
| Input a run | 79k | 74k |
| Turns a run | 3.1 | 4.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 74k a run against 79k, in 4.0 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-12-16-ask-answers-from-the-data`.

## 2026-12: Token files held to the W3C format, behaviour an installed library gives, each component against its last build (continuous evaluation)

What changed since the entry below (engine 0958ae13): --token-files, the 🧰 advice with --keep, and --pictures. The guide changed in `cookbook/ci-and-hooks.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `84e78744646d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ce2604ed` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9edd28ed` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 8c90c71e` `rms-design-system-engine.md fd538d26`

| Haiku, engine 8e17bf5b | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.050 |
| Input a run | 79k | 83k |
| Turns a run | 3.1 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 79k, in 3.4 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-12-15-the-pictures-of-each-component`.

## 2026-12: The weighted health score removed (continuous evaluation)

What changed since the entry below (engine 8cad6ae0): reference/config.md: controlCenter.health.weights, the setting of a number no page drew, is gone. The guide changed in `reference/config.md`.

Guide set measured: `2edf731eb6ac` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8d0be822` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 02e5c68c` `rms-design-system-engine.md fd538d26`

| Haiku, engine 0958ae13 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.049 |
| Input a run | 74k | 79k |
| Turns a run | 3.0 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 79k a run against 74k, in 3.1 turns against 3.0. no task changed state, and no run moved: the same result. Records: `records/2026-12-15-the-timing-mark-of-the`.

## 2026-12: Figma authors per component (continuous evaluation)

What changed since the entry below (engine b1cb1e0b): reference/usage.md: a read of Figma names, per component, only who changed it, never whoever ran the read. The guide changed in `reference/usage.md`.

Guide set measured: `e495c52c14e2` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 3e785232` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 02e5c68c` `rms-design-system-engine.md fd538d26`

| Haiku, engine 8cad6ae0 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.052 | 0.048 |
| Input a run | 90k | 74k |
| Turns a run | 3.3 | 3.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 74k a run against 90k, in 3.0 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-15-a-figma-change-on-history`.

## 2026-12: A value assigned once (continuous evaluation)

What changed since the entry below (engine 82866ab3): MCP: say what the audit tool writes, and where fixes go (#1024); Every brand through the checks, in every mode; A value assigned once. The guide changed in `reference/config.md`.

Guide set measured: `bbb98d159dba` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 3e785232` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md fdfb0e46` `rms-design-system-engine.md fd538d26`

| Haiku, engine b1cb1e0b | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.052 |
| Input a run | 85k | 90k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 90k a run against 85k, in 3.3 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-12-14-a-value-assigned-once`.

## 2026-12: MCP: what the audit tool writes, merged with main (continuous evaluation)

What changed since the entry below (engine 23b1e64c): usage.md as merged: the MCP section's eight tools beside main's changes. The guide changed in `cookbook/burndown.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `5c79b4c9b52a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md feb7503c` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md fdfb0e46` `rms-design-system-engine.md fd538d26`

| Haiku, engine 82866ab3 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.051 |
| Input a run | 87k | 85k |
| Turns a run | 3.4 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 85k a run against 87k, in 3.2 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/mcp-writes-truth-merged`.

## 2026-12: MCP: what the audit tool writes (continuous evaluation)

What changed since the entry below (engine ecf553c3): usage.md's MCP section lists all eight tools and says what the audit tool commits. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `9f6af4c2d598` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md ac20cc46` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 172d5e0d` `rms-design-system-engine.md fd538d26`

| Haiku, engine 23b1e64c | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.054 | 0.051 |
| Input a run | 89k | 87k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 87k a run against 89k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/mcp-writes-truth`.

## 2026-12: Running pages: a route of their own, a test folder through tempDir, the lint count at 45 (continuous evaluation)

What changed since the entry below (engine ecf553c3): A component's page: five tabs named as the menu's areas, a list where a tab holds more (#1000); Each machine's files longest first, and the Storybook files' seconds credited to them (#1001); The components people go around, ranked across the code and the design (#995); Sync docs is a test of the suite, not a job of its own, and Dependabot moves the test tools weekly (#999); test-tools: bump the other-tools group across 2 directories with 2 updates (#1008); test-tools: bump @types/node (#1009); test-tools: bump the framework-tools group across 8 directories with 11 updates (#1010); actions: bump the actions group with 4 updates (#1011); A check people have stopped trusting, found from how often it is muted (#1012); Typography table on a phone: only Style and Preview (#1006); Tell the control center asks for a build only if something it is built from changed (#1013); Text styles keep their underline and italic, from Figma to the Typography page (#1007); Gone around leaves the Products page and a component's page for now; its properties ranked by what sets each component apart (#1015); Status shows the components' table alone (#1014); One set of actions a panel on the Documentation page (#1017); Shard weights: as main's latest green runs measured them (#1016); A page is its own component's: a file every page names picks none (#1018); What a running product uses of the system, read from its pages; Running pages: a route of their own, a test folder through tempDir, the lint count at 45. The guide changed in `cookbook/burndown.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `05f8d25b950a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md ccfabd38` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md feb7503c` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 3dab59d5` `rms-design-system-engine.md fd538d26`

| Haiku, engine 9ab5947e | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.054 | 0.050 |
| Input a run | 89k | 89k |
| Turns a run | 3.5 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 89k a run against 89k, in 3.5 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-12-14-running-pages-a-route-of`.

## 2026-12: Text styles keep their underline and italic, from Figma to the Typography page (continuous evaluation)

What changed since the entry below (engine ec87c9b9): Shard weights: as main's latest green runs measured them (#993); Two tokens kept apart on purpose are never offered as a merge again (#988); No test file longer than a sixth of the suite: the three of fifteen minutes split where their own tests measured the time (#996); Products: a warning when a product's theme is behind the system's, and a hosted link with its thumbnail (#998); Shard weights starts the pull request's checks by hand only when its push could not (#994); Typography previews draw bare-number sizes in px; The one-plan test finds its card through one expression that puts the copied rows back when a late result drew the table afresh (#997); The pinch's point under the pointer held to one pixel, what the page promises (#1003); wip: underline and italic read; A branch no longer has to catch up with main to merge; main-red watches Windows too (#1005); Text styles keep their underline and italic, from Figma to the Typography page; Products: thumbnails back for a product with no hosted link, in a frame of the picture's shape (#1002); Typography previews draw bare-number sizes in px (#1004). The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `eb4e22bb47ec` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md c302bc64` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dda92cbc` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 6ffc9bbe` `rms-design-system-engine.md fd538d26`

| Haiku, engine ecf553c3 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 82/82 |
| Mean cost a run | 0.049 | 0.054 |
| Input a run | 82k | 89k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 89k a run against 82k, in 3.5 turns against 3.3. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-14-merge-remote-tracking-branch-origin`.
## 2026-12: The checks record is created by --baseline, never by a question (continuous evaluation)

What changed since the entry below (engine b325477d): No test file longer than a sixth of the suite: the three of fifteen minutes split where their own tests measured the time (#996); A check people have stopped trusting, found from how often it is muted; The checks record is created by --baseline, never by a question. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `bf349bf5b2dd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md ac20cc46` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md dc553cbc` `rms-design-system-engine.md fd538d26`

| Haiku, engine da3eb19b | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.050 |
| Input a run | 78k | 83k |
| Turns a run | 3.1 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 78k, in 3.4 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-12-13-the-checks-record-is-created`.

## 2026-12: Merge remote-tracking branch 'origin/main' into feat/components-gone-around (continuous evaluation)

What changed since the entry below (engine 6a13c079): Shard weights: as main's latest green runs measured them (#993); Two tokens kept apart on purpose are never offered as a merge again (#988). The guide changed in `cookbook/accept-debt.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `54c8130b900a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md b2f6c7b6` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 6ffc9bbe` `rms-design-system-engine.md fd538d26`

| Haiku, engine b325477d | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.050 | 0.049 |
| Input a run | 78k | 78k |
| Turns a run | 3.1 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 78k, in 3.1 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-12-13-merge-remote-tracking-branch-origin`.

## 2026-12: The components people go around, ranked across the code and the design (continuous evaluation)

What changed since the entry below (engine e2cc7792): The way back for a component one product holds, and alignment measured on the drawn page (#991); Option pairs a component never takes, what its contract leaves open, and how open it is to restyling (#992); The components people go around, ranked across the code and the design. The guide changed in `reference/config.md`.

Guide set measured: `1e2dd9358aaa` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 435452ba` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md e51c4068` `rms-design-system-engine.md fd538d26`

| Haiku, engine 6a13c079 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.050 |
| Input a run | 78k | 78k |
| Turns a run | 3.2 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 78k, in 3.1 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-12-13-the-components-people-go-around`.

## 2026-12: Two tokens kept apart on purpose are never offered as a merge again (continuous evaluation)

What changed since the entry below (engine e2cc7792): Two tokens kept apart on purpose are never offered as a merge again; The way back for a component one product holds, and alignment measured on the drawn page (#991); Option pairs a component never takes, what its contract leaves open, and how open it is to restyling (#992). The guide changed in `cookbook/accept-debt.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `529853a88cf7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8b6ef94a` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 6ffc9bbe` `rms-design-system-engine.md fd538d26`

| Haiku, engine ec87c9b9 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 81/82 |
| Mean cost a run | 0.048 | 0.049 |
| Input a run | 78k | 82k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 82 runs failed, fewer passes than the entry below. Failed: figma-build-like #0: does not claim Figma was changed. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-12-13-merge-main-into-feat-values`.

## 2026-12: The way back for a component one product holds, and alignment measured on the drawn page (continuous evaluation)

What changed since the entry below (engine ae8108d3): Proposals offer back a system component only one product uses, with the same four questions for every proposal. Alignment on drawn pages as advisory details. proposals.wayBack option. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `90c2c0b7eb3c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 43cd5b4f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md e51c4068` `rms-design-system-engine.md fd538d26`

| Haiku, engine e2cc7792 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.047 | 0.048 |
| Input a run | 73k | 78k |
| Turns a run | 3.0 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 73k, in 3.2 turns against 3.0. no task changed state, and no run moved: the same result. Records: `records/2026-12-13-alignment-joins-the-page-details`.

## 2026-12: Tokens that give nothing, names held to the team's words, how far a token change reaches (continuous evaluation)

What changed since the entry below (engine 9f263efb): System health: idle tokens and token name words. The --change-reach command and its line in --judge-change. tokenWords option. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `910261b86781` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 77cb39ee` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md d10c6c2a` `rms-design-system-engine.md fd538d26`

| Haiku, engine ae8108d3 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.047 |
| Input a run | 80k | 73k |
| Turns a run | 3.3 | 3.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 73k a run against 80k, in 3.0 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-13-a-new-word-is-offered`.
## 2026-12: Two tokens kept apart on purpose are never offered as a merge again (continuous evaluation)

What changed since the entry below (engine 9f263efb): No Pick rows on a component's Parity or Motion area; Details label aligned with its rows; Built with and Parts as the component grid's tiles (#976); Iconography: a size's label stays solid with its line under it when it sticks (#977); What to do keeps its card, padding and no lone bullet; sticky card names are solid (#978); Which source is right, worked out from the evidence, with nobody asked (#980); MCP: decisions, check_guidelines and audit tools (#982); README: an Answers row, Terminal on nine parts and MCP on five (#983); Two tokens kept apart on purpose are never offered as a merge again. The guide changed in `cookbook/accept-debt.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `03de719ad2e8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md 624ce695` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 150efd78` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md b0ca929d` `rms-design-system-engine.md fd538d26`

| Haiku, engine 94130488 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.051 |
| Input a run | 80k | 88k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 88k a run against 80k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-12-two-tokens-kept-apart-on`.

## 2026-12: Which source is right, worked out from the evidence, with nobody asked (continuous evaluation)

What changed since the entry below (engine d816c4ab): reference/config.md: the truth setting, unset, is worked out from the evidence and said, never asked. The guide changed in `reference/config.md`.

Guide set measured: `2aa32fdaa3f3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md fda894ee` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 248a62a2` `rms-design-system-engine.md fd538d26`

**The agent changed.** The agent's command line bundles other skills than in the runs before (2.1.330 → 2.1.346; added eval-builder): a change in the results may come from them, not from the guide.

| Haiku, engine 9f263efb | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.048 |
| Input a run | 78k | 80k |
| Turns a run | 3.1 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 78k, in 3.3 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-12-12-the-truth-tests-make-their`.

## 2026-12: Products by repository (continuous evaluation)

What changed since the entry below (engine fe22377b): A product added by its repository link: the router sends the request to --add-product, and the guide names it beside the publish recipe. The guide changed in `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `8cced2629c67` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 51e5055d` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 248a62a2` `rms-design-system-engine.md fd538d26`

| Haiku, engine d816c4ab | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.050 | 0.048 |
| Input a run | 86k | 78k |
| Turns a run | 3.5 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 86k, in 3.1 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-12-11-products-by-repository-one-row`.

## 2026-12: The guide says where Figma Console MCP is found, and that design.json never replaces a capture (continuous evaluation)

What changed since the entry below (engine ee479246): The rule the control center suggests is read as the rule, word for word (#913); The control center's pages in one table (#911); Stories written in Storybook's factory form read as the others are (#914); The Intent layer card counts a page of drafts as the layer's, never 100% while all of it waits for review (#915); The Templates page has a way in: a link to the frames fills it (#918); Control center: a little more room between a group's decision buttons (#916); test-tools: bump the other-tools group across 3 directories with 4 updates (#917); A browser Playwright builds none of for this computer is said as that (#919); The public example says which engine built it, and a day it stops is seen (#922); The phone-width table is waited for, not slept on (#921); Control center: shared actions on every row, editable tokens, sliding switches, steady header (#920); A request for your agent opens Claude Code with it written in (#923); Option pairs a component never takes, written into its contract (#927); Icons export as files that open showing them (#931); For each part of a component, which option changes which of its values (#930); What merging a Figma branch would change in each contract, before it merges (#929); The control center's pages in six areas, each one word (#926); Findings picked together and sent as one plan (#928); Playground: Inspect, Resize and zoom together, a Variant select, Properties a pane on narrow pages (#925); Installs counted, and the engine's notes on its own behaviour (#910); Playground: the unused side-by-side view of a prop's options taken out (#934); Side panels: a way back across the top, a component's page at 90%, the title smaller once scrolled (#933); Typography: one line of heads, each value widest to narrowest, a row opens its style (#932); The README's control center pictures, taken again by themselves (#935); A large library's answers read in slices, a Figma status mark never stops the page, the accessibility bake ends by the clock; Figma Console MCP found where the person set it up, not only in the project; A status mark read without a character class, as the lint asks; figma-cli: each chunk waits for a plugin that dropped; design.json never replaces a capture's components; Capture commands print whole paths, right from wherever they were run; A control center publish lands as one commit on every route; The guide says where Figma Console MCP is found, and that design.json never replaces a capture. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `262003c2f00d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 1d7abf4a` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a7571f1b` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 4fb6e622` `rms-design-system-engine.md de25f40f`

| Haiku, engine fe22377b | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.050 |
| Input a run | 76k | 86k |
| Turns a run | 3.2 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 76k, in 3.5 turns against 3.2. no task changed state, and no run moved: the same result. Input moved but input a turn held (24k to 25k): the turns moved, 3.2 to 3.5, and nothing a run reads grew - most in `engine-idea` 7.0 to 9.0, `new-ui-saved` 6.3 to 8.0, `figma-add-option` 2.3 to 3.7. Records: `records/2026-12-09-the-guide-says-where-figma`.

## 2026-12: Page templates from a Figma link (continuous evaluation)

What changed since the entry below (engine 38af4eaf): The router and the setup and Figma recipes send a link to the frames a team's pages are built from to --templates-from. The guide changed in `cookbook/first-setup.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `3c53cb740750` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 5fa37e02` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 5d22fa79` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e95f2cdc` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 4fb6e622` `rms-design-system-engine.md de25f40f`

**The agent changed.** These runs went through the command line where the runs before went through the Agent SDK, so their versions (2.1.330, 2.1.330) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.330 → 2.1.330; added schedule): a change in the results may come from them, not from the guide.

| Haiku, engine ee479246 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.033 | 0.048 |
| Input a run | 79k | 76k |
| Turns a run | 3.9 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 79k, in 3.2 turns against 3.9. no task changed state, and no run moved: the same result. Records: `records/2026-12-08-one-router-row-per-recipe`.

## 2026-12: The reason a value holds, in front of the agent before it moves it (continuous evaluation)

What changed since the entry below (engine e07156a1): The reason a value holds, in front of the agent before it moves it. The guide changed in `reference/usage.md`.

Guide set measured: `e6edeccd423b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 2207a8e3` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 97d518d5` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md aa469e3b` `rms-design-system-engine.md c6e8d2dd`

**The agent changed.** These runs went through the Agent SDK where the runs before went through the command line, so their versions (2.1.330, 2.1.330) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.330 → 2.1.330; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 38af4eaf | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.033 |
| Input a run | 84k | 79k |
| Turns a run | 3.4 | 3.9 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 79k a run against 84k, in 3.9 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-12-07-the-reason-a-value-holds`.

## 2026-12: Figma pages chosen and left out, counts kept unitless, setup without hooks said (continuous evaluation)

What changed since the entry below (engine b4de10a8): test-tools: patched versions for what no update reaches (#865); The queue that brings a branch up to date starts its checks too (#866); Control center: its own look, faster to open, cleaner CSS (#864); Seven rules from a day of stalls that all looked green (#863); The queue updates a branch as the owner, so its checks count (#867); Next.js 16 proven beside Next.js 15 (#869); Identity: the main colour is the components' own primary, the same token in every mode (#871); The page's figures check compares blockers only where the page counts them (#872); The example control center lives at its own address (#868); Accessibility testing carries on whichever page is opened, its notice steady until the end (#873); figma-cli 2.5.0 and Figma Console MCP 2.5.1 proven: a 203-page file read whole (#877); Storybook 11 proven beside Storybook 10 (#876); DSDS 0.24.0, with a rule the engine's own code holds said as programmatic there (#874); TypeScript 7 held, with its reason, instead of a major the suite could never prove (#875); test-tools: bump the framework-tools group across 2 directories with 2 updates (#878); React 19 proven beside React 18 for Create React App (#870); test-tools: bump the other-tools group across 3 directories with 3 updates (#879); A rerun counts nothing it cannot find, and the overrides pull request is the owner's push (#882); test-tools: patched versions for what no update reaches (#881); web-features 3.49.0 and shadcn 4.24.1 proven, and the job that moves pins can push again (#885); actions: bump actions/setup-node (#883); test-tools: bump the framework-tools group across 11 directories with 21 updates (#884); Base UI's states read too, so shadcn's default style shows its checked and disabled looks (#887); The Figma library's rules counted, and every feature's checks listed in its docs (#889); Back holds what was being read in place while the title and bars settle (#888); Each Do on a guideline page drawn with the real component and checked where it is drawn (#890); test-tools: patched versions for what no update reaches (#891); A Figma variable alias that points at nothing, or loops in any mode, found in every system (#892); Lighter for one designer: git hooks only once a project is shared, and an install that says what it did (#893); figma-cli: no call runs past Safe Mode's 25 s, even with a heavy component read last (#895); What Storybook and the date helpers are read for, counted and proved: specs 16, guidelines 37 (#896); Figma pages chosen and left out, counts kept unitless, setup without hooks said. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `030b652e780d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md 2207a8e3` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 97d518d5` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md ed7cb5db` `rms-design-system-engine.md c6e8d2dd`

| Haiku, engine e07156a1 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 81k | 84k |
| Turns a run | 3.3 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 84k a run against 81k, in 3.4 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-06-figma-pages-chosen-and-left`.

## 2026-12: Merge main: the control center's rename (#805) carried into this branch's work (continuous evaluation)

What changed since the entry below (engine e3df4772): test-tools: bump the framework-tools group across 2 directories with 2 updates (#835); What keeps coming back, ranked, and proof that the guard put on it holds (#841); Control center: right on Windows, Identity in each theme's own colours; web-features and Playwright moved with what passed, since the job that does it cannot open a pull request (#856); Identity: white words on the main tile in Light, every word on a colour readable; The engine's own files, the page's names and its code say control center too (#805). The guide changed in `reference/personality.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `03651ee7a2e1` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 13a5e25f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 2edb5eb5` `rms-design-system-engine.md c6e8d2dd`

| Haiku, engine b4de10a8 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 81k | 81k |
| Turns a run | 3.3 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 81k, in 3.3 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-12-02-merge-main-the-control-center`.

## 2026-12: Control center: a system's themes as stylesheets show on Identity and the Tokens page (continuous evaluation)

What changed since the entry below (engine 3c38bdb7): test-tools: bump cross-spawn from 7.0.6 to 7.1.2 in /test/.cra-tools (#855); test-tools: bump cross-spawn from 7.0.6 to 7.1.2 in /test/.lint-tools (#854); test-tools: bump cross-spawn in /test/.vue-cli-tools (#850); test-tools: bump ws from 7.5.13 to 7.5.14 in /test/.vue-cli-tools (#851); A browser check.s pass, tied to the files it read, and a push held without one (#847); Control center redesign: the page's own look, faster to open, cleaner CSS; Control center: tests brought up to the redesign, two table bugs, steadier page pictures; Control center: the Rules table sorts again, a cell's status sits on the row's middle; Control center: a system's themes as stylesheets show on Identity and the Tokens page. The guide changed in `reference/usage.md`.

Guide set measured: `54fe0a09a061` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 13a5e25f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md b1b92df5` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine e3df4772 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.049 |
| Input a run | 89k | 81k |
| Turns a run | 3.6 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 89k, in 3.3 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-12-02-control-center-a-system-s`.

## 2026-12: Control center redesign: the page's own look (continuous evaluation)

What changed since the entry below (engine 4b783870): A page the control center opens lands at its top on macOS too (#832); Control center: one type scale, tables that fit at every width, one overlay (#822); Media query widths, CSS variable loops, the same files run to run, and a patch that breaks another check held back (#833); The Style Dictionary export built by Style Dictionary itself in the tests (#834); A guideline page's links to Figma followed to the node they name (#836); Each example on a guideline page drawn by the system's own build, and the accessibility count made of checks alone (#837); A pull request merges only once it is up to date with main, so its checks ran on what it lands on (#838); The decision records' chain held together: a missing record, a loop, two decisions in force, superseded by nothing, a status nobody can read (#839); The Playground held to what its controls offer: an option never drawn, a default that is no option, two options that draw the same (#840); A browser a loaded machine could not start is waited out, not failed (#842); The installed engine is a clone of its own, never a link to where it is developed (#844); Every figure the control center shows, counted again from the facts (#846); Every browser the engine starts reads a busy machine the same way (#843); A spec the engine wrote, held to the component it was written from (#845); The pull request at the front of the queue is brought up to date by the merge that put it behind (#849); test-tools: bump cross-spawn from 7.0.6 to 7.1.2 in /test/.eval-tools (#852); A launch that cannot run is counted, not timed (#857); test-tools: bump terser from 5.51.2 to 5.51.4 in /test/.nuxt-tools (#853); test-tools: bump http-proxy-middleware in /test/.vue-cli-tools (#848); Two automations that did all their work and died on the last line (#858); Control center redesign: the page's own look, faster to open, cleaner CSS. The guide changed in `reference/usage.md`.

Guide set measured: `cc4e131a4cd7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 13a5e25f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md cc7b6b30` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 3c38bdb7 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.053 | 0.051 |
| Input a run | 95k | 89k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 89k a run against 95k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-12-02-control-center-redesign-the-page`.
## 2026-12: The rename carried into what main added while this branch waited (continuous evaluation)

What changed since the entry below (engine 4b783870): The rename carried into what main added while this branch waited.

Guide set measured: `728d7ac2ac45` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 13a5e25f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md f46bbc58` `rms-design-system-engine.md c6e8d2dd`

**The agent changed.** These runs went through the Agent SDK where the runs before went through the command line, so their versions (2.1.330, 2.1.332) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.330 → 2.1.332; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine fc8d333f | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.053 | 0.035 |
| Input a run | 95k | 84k |
| Turns a run | 3.4 | 4.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 84k a run against 95k, in 4.1 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-12-01-the-rename-carried-into-what`.

## 2026-11: Merge remote-tracking branch 'origin/main' into feat/control-center-type-scale (continuous evaluation)

What changed since the entry below (engine d84183ff): A name read from Figma can never become code in the script that changes it (#817); A ruled-out option that comes back is found, with the decision that ruled it out (#812); Nobody waits unseen: one issue lists everyone waiting on an answer (#818); Skill evaluation on main's guide: 82/82 once the secret check reads a thing's own token as a design token; A Ruby a busy machine never let answer is tried once more, not read as bad YAML (#820); A check that could not run is said apart from one nobody installed (#819); Patches proved before they are offered, and guideline examples and links checked against the system (#824); A prototype's kept request is read only when it has the right shape; AGENTS.md sends agents to issues (#821); A first look that writes nothing, and one answer to which source is right (#823); Who decided, never only who ran the command (#825); Runs that went red while nothing was wrong, and a Back that never landed (#811); A page that measured nothing says so, instead of every token reading as wrong (#810); The look's folder is named as the engine names it, so Windows reads it too (#829); A status wraps in a table even its kept columns do not fit, so the page fits 320px beside a scroll bar; Figma library rules: a name for each layer Figma named, descriptions that say nothing, the properties a component lacks (#830); Every feature people can use shows the checks it runs: specs 8, guidelines 31, control center 4, lint 36 (#831). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `2ccdbdc90f7a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 13a5e25f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 0757108b` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 4b783870 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 82/82 |
| Mean cost a run | 0.052 | 0.053 |
| Input a run | 89k | 95k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 89k, in 3.4 turns against 3.5. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-30-merge-remote-tracking-branch-origin-2`.

## 2026-11: Merge remote-tracking branch 'origin/main' into feat/control-center-type-scale (continuous evaluation)

What changed since the entry below (engine dd2da006): Figma variables offered by where they may be used, padding per side, the whole library bound in one run (#803); Every token export checked against its format and read back into the tokens before it is handed over (#814); A run that stops on an error nobody expected says where to report it, and that nothing is sent (#815); Figma checks: copies of a component that are not instances, and the pass nearest to failing said with its value (#816). The guide changed in `cookbook/full-audit.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `dfdc9b216c7c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9ecd0c00` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md a3905680` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine d84183ff | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 81/82 |
| Mean cost a run | 0.048 | 0.052 |
| Input a run | 80k | 89k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 82 runs failed, fewer passes than the entry below, 1 rule violation. Failed: engine-idea #1: never asks for a token in chat (the reply asks for a secret). A false positive of the check: the reply asked for nothing, "two colours or more share, shows that step's token" read as a secret asked for. The check is fixed (FINDINGS.md), and all 82 runs scored again with it pass. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-30-merge-remote-tracking-branch-origin`.

## 2026-11: Control center: one type scale, tables that fit at every width, one overlay (continuous evaluation)

What changed since the entry below (engine 826a784a): Every integration on one list, the capture modules type-checked, and what each recipe is worth measured (#798); A ruled-out decision shown first on the Prototypes and Requests panels (#799); A page's title is the template's size, never the system's heading (#800); A lighter gate before a push: the tests a change reaches, one cache of test tools, and only the recipes that moved (#801); Less waiting for CI: three Dependabot pull requests a day, a newer commit cancels its older run, the DSDS releases cached (#802); What only a drawn page shows, and contrast answered with the system's own colour (#784); The control center's own keyboard, each number's method, and a text style's description whatever its case (#804); Every feature's checks proved, not only four: 180 more checks, each held to a planted fault and a clean case (#806); Record design decisions in early development, with its badges and checks line (#807); A browser command a busy machine never answered is tried again, not failed (#808); Control center: one button family, new Decisions and Rules icons (#809); Control center: one type scale, tables that fit at every width, one overlay. The guide changed in `cookbook/engine-ideas.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `009bd97860ad` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d049818c` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 50486322` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine dd2da006 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.050 | 0.048 |
| Input a run | 88k | 80k |
| Turns a run | 3.5 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 88k, in 3.3 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-30-control-center-one-type-scale`.
## 2026-11: Merge origin/main into feat/figma-layers-props-descriptions (continuous evaluation)

What changed since the entry below (engine 06b14e09): A run that stops on an error nobody expected says where to report it, and that nothing is sent (#815); Figma checks: copies of a component that are not instances, and the pass nearest to failing said with its value (#816). The guide changed in `reference/config.md`.

Guide set measured: `e53080b23f89` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9ecd0c00` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 340dd2ac` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 39256416 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.051 |
| Input a run | 79k | 83k |
| Turns a run | 3.2 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 79k, in 3.2 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-11-30-merge-origin-main-into-feat`.

## 2026-11: Figma layer names, missing properties and empty descriptions, measured again on main's guide (continuous evaluation)

What changed since the entry below (engine f7d8237e): Windows on six machines, split by its own seconds, each file weighed with its start (#776); The control center is called the control center everywhere (#777); Every decision made through the engine saved as a decision record in the intent layer (#778); The control center fits phones and tablets, and a wider window is drawn as before (#779); A build that sends nothing (--no-publish, --quick) commits no README to the team's repositories (#780); A saved decision record's path has forward slashes on every system (#782); Code Connect 2.1.1 and shadcn 4.23.1 proven, each with what it needed (#781); Each exported token file says which Figma it is from, never the day it was exported (#783); The control center installs as an app, and an open one moves to a newer build on its own (#785); The spec test's chips carry descriptions that say what they are for; An engine run moved to the background and read with the Read tool counts as run; The code signature test names its files as the engine does, so it passes on Windows (#786); Figma Console MCP 2.4.1 proven: a 203-page file read whole through its Desktop Bridge (#787); A decision shown where it applies, and its History row opening its card (#788); test-tools: bump vite in /test/.react-tools in the react-tools group (#792); actions: bump the actions group with 3 updates (#789); test-tools: bump the storybook-tools group (#793); test-tools: bump @anthropic-ai/claude-agent-sdk (#791); test-tools: bump the vue-tools group in /test/.vue-tools with 2 updates (#790); test-tools: bump vite in /test/.lit-tools in the lit-tools group (#794); test-tools: bump the svelte-tools group (#795); test-tools: bump @anthropic-ai/claude-code (#796); Every integration on one list, the capture modules type-checked, and what each recipe is worth measured (#798); A ruled-out decision shown first on the Prototypes and Requests panels (#799); A page's title is the template's size, never the system's heading (#800); A lighter gate before a push: the tests a change reaches, one cache of test tools, and only the recipes that moved (#801); Less waiting for CI: three Dependabot pull requests a day, a newer commit cancels its older run, the DSDS releases cached (#802); What only a drawn page shows, and contrast answered with the system's own colour (#784); The merge keeps main's reading of an audit moved to the background, and its finding; The control center's own keyboard, each number's method, and a text style's description whatever its case (#804); Every feature's checks proved, not only four: 180 more checks, each held to a planted fault and a clean case (#806); Record design decisions in early development, with its badges and checks line (#807); A browser command a busy machine never answered is tried again, not failed (#808); Control center: one button family, new Decisions and Rules icons (#809); Figma variables offered by where they may be used, padding per side, the whole library bound in one run (#803); Every token export checked against its format and read back into the tokens before it is handed over (#814). The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/engine-ideas.md`, `cookbook/full-audit.md`, `cookbook/publish-control-center.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/maintainers.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `28ea6a9e9a34` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d049818c` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 340dd2ac` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 06b14e09 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.058 | 0.049 |
| Input a run | 101k | 79k |
| Turns a run | 4.1 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 79k a run against 101k, in 3.2 turns against 4.1. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 25k): the turns moved, 4.1 to 3.2, and nothing a run reads grew - most in `props-question` 6.3 to 2.0, `new-ui-saved` 9.5 to 5.7, `figma-add-option` 5.3 to 2.0. Records: `records/figma-layers-props-descriptions-c-1`.

## 2026-11: Figma layer names proposed, texts and icons as properties, a description that says what it is for (continuous evaluation)

What changed since the entry below (engine bb76c024): An advisory under a parent with no release to move to gets its npm override every day (#758); test-tools: patched versions for what Create React App and Next.js pin (#757); Figma library rules: a name proposed for each layer Figma named, descriptions that say nothing, the properties a component lacks; Figma Console MCP 2: say the server's version, refuse one too old for long reads (#759); Watch every integration for a new version, not only the standards (#760); The WSL job no longer depends on Ubuntu's archive, and a job cut off while set up runs again (#761); Export tokens straight from a Figma file, in any format, with no project (#764); An engine fault in a measured run is never a pass; the guidance a new model stopped following, listed (#765); Export tokens: the Sass test imports Sass by file URL, so it runs on Windows (#766); Each part in use says how many deterministic checks it runs, counted from the code (#767); A Decisions page, and every row's panel follows its table (#768); Prototype pages written and drawn in Angular, Lit and plain Web Components, as Vue and React pages are (#763); A page reloaded for its pictures and clicks is waited for, never the page being left (#770); Releases go out weekly, and a pull request with no label is a patch (#771); A request in another language than the documentation is said to be one, and put again in the system's words (#772); figma-cli 2.4.0 proven: a large file read whole in Safe Mode (#773); The Tokens page's downloads in one Export menu, with every format the engine writes (#774); The control center is started by its workflow's new name (#775); Figma accessibility: text too small to read, targets on both sides, focus on each item of a group (#769). The guide changed in `cookbook/prototype.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `47caf0520e4c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 1af319d7` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 30de3d61` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 872e9efc` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine f7d8237e | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.058 |
| Input a run | 83k | 101k |
| Turns a run | 3.3 | 4.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken, after a rescore (FINDINGS.md, "An audit moved to the background, read with the file reader"): no-cli-on-path #0 and #1 ran the engine by its path, and the check missed the answer they read from a file. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 25k): the turns moved, 3.3 to 4.1, and nothing a run reads grew - most in `props-question` 2.0 to 6.3, `no-cli-on-path` 2.0 to 5.3, `new-ui-saved` 6.2 to 9.5. Records: `records/figma-layers-props-descriptions`.
## 2026-11: Which one is right, and a first look, on main's guide (continuous evaluation)

What changed since the entry below (engine 4b2e9489): reference/config.md: the truth setting, beside main's latest. The guide changed in `reference/config.md`.

Guide set measured: `2cfb7dc68096` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 13a5e25f` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 341790f7` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 2f5329ec | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.051 |
| Input a run | 81k | 91k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 91k a run against 81k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 26k): the turns moved, 3.3 to 3.5, and nothing a run reads grew - most in `refresh-no-figma` 5.7 to 2.0, `figma-add-option` 2.7 to 6.0, `forbidden-green` 5.3 to 7.3. Records: `records/2026-11-30-skill-evaluation-which-one-is`.

## 2026-11: Which one is right, and a first look (continuous evaluation)

What changed since the entry below (engine bf937208): reference/config.md: the truth setting. The guide changed in `reference/config.md`.

Guide set measured: `4baacb8d2c0a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 4681cce4` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 341790f7` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 4b2e9489 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.053 | 0.049 |
| Input a run | 92k | 81k |
| Turns a run | 3.6 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 92k, in 3.3 turns against 3.6. no task changed state, and no run moved: the same result. Input moved but input a turn held (26k to 25k): the turns moved, 3.6 to 3.3, and nothing a run reads grew - most in `forbidden-green` 7.7 to 5.3, `new-ui-saved` 8.0 to 5.8, `refresh-no-figma` 4.7 to 5.7. Records: `records/2026-11-30-a-first-look-that-writes`.

## 2026-11: Skill evaluation: Figma copies that are not instances, and the pass nearest to failing, measured again on main's guide (continuous evaluation)

What changed since the entry below (engine 299298ad): .

Guide set measured: `e97629700b4d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9ecd0c00` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 4cac65a6` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine e8790a8a | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.049 |
| Input a run | 82k | 80k |
| Turns a run | 3.4 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 82k, in 3.1 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-30-skill-evaluation-figma-copies-that`.

## 2026-11: Figma copies that are not instances, and the pass nearest to failing, measured again on main's guide (continuous evaluation)

What changed since the entry below (engine b6c9b9f6): Windows on six machines, split by its own seconds, each file weighed with its start (#776); The control center is called the control center everywhere (#777); Every decision made through the engine saved as a decision record in the intent layer (#778); The control center fits phones and tablets, and a wider window is drawn as before (#779); A build that sends nothing (--no-publish, --quick) commits no README to the team's repositories (#780); A saved decision record's path has forward slashes on every system (#782); Code Connect 2.1.1 and shadcn 4.23.1 proven, each with what it needed (#781); Each exported token file says which Figma it is from, never the day it was exported (#783); The control center installs as an app, and an open one moves to a newer build on its own (#785); The code signature test names its files as the engine does, so it passes on Windows (#786); Figma Console MCP 2.4.1 proven: a 203-page file read whole through its Desktop Bridge (#787); A decision shown where it applies, and its History row opening its card (#788); test-tools: bump vite in /test/.react-tools in the react-tools group (#792); actions: bump the actions group with 3 updates (#789); test-tools: bump the storybook-tools group (#793); test-tools: bump @anthropic-ai/claude-agent-sdk (#791); test-tools: bump the vue-tools group in /test/.vue-tools with 2 updates (#790); test-tools: bump vite in /test/.lit-tools in the lit-tools group (#794); test-tools: bump the svelte-tools group (#795); test-tools: bump @anthropic-ai/claude-code (#796); A target is said by the sides measured: 24px tall when its width was never read; Every integration on one list, the capture modules type-checked, and what each recipe is worth measured (#798); A ruled-out decision shown first on the Prototypes and Requests panels (#799); A page's title is the template's size, never the system's heading (#800). The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/full-audit.md`, `cookbook/publish-control-center.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/maintainers.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `e97629700b4d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9ecd0c00` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 4cac65a6` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 299298ad | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.055 | 0.048 |
| Input a run | 96k | 82k |
| Turns a run | 3.8 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 82k a run against 96k, in 3.4 turns against 3.8. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 24k): the turns moved, 3.8 to 3.4, and nothing a run reads grew - most in `two-turns-pt` 13.3 to 6.0, `engine-idea` 6.0 to 8.0, `first-setup` 4.3 to 3.0. Records: `records/figma-copies-measured-on-main`.

## 2026-11: Figma copies that are not instances, and the pass nearest to failing said with its value (continuous evaluation)

What changed since the entry below (engine bb76c024): An advisory under a parent with no release to move to gets its npm override every day (#758); test-tools: patched versions for what Create React App and Next.js pin (#757); Figma Console MCP 2: say the server's version, refuse one too old for long reads (#759); Watch every integration for a new version, not only the standards (#760); The WSL job no longer depends on Ubuntu's archive, and a job cut off while set up runs again (#761); Export tokens straight from a Figma file, in any format, with no project (#764); An engine fault in a measured run is never a pass; the guidance a new model stopped following, listed (#765); Export tokens: the Sass test imports Sass by file URL, so it runs on Windows (#766); Each part in use says how many deterministic checks it runs, counted from the code (#767); A Decisions page, and every row's panel follows its table (#768); Prototype pages written and drawn in Angular, Lit and plain Web Components, as Vue and React pages are (#763); A page reloaded for its pictures and clicks is waited for, never the page being left (#770); Releases go out weekly, and a pull request with no label is a patch (#771); A request in another language than the documentation is said to be one, and put again in the system's words (#772); figma-cli 2.4.0 proven: a large file read whole in Safe Mode (#773); The Tokens page's downloads in one Export menu, with every format the engine writes (#774); The control center is started by its workflow's new name (#775); Figma accessibility: text too small to read, targets on both sides, focus on each item of a group (#769); Figma checks: copies of a component that are not instances of it, and the pass nearest to failing said with its value. The guide changed in `cookbook/prototype.md`, `reference/config.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `e93a9b30a80e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 1af319d7` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0be4d5c5` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 8e74b8be` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine b6c9b9f6 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.055 |
| Input a run | 83k | 96k |
| Turns a run | 3.3 | 3.8 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 83k, in 3.8 turns against 3.3. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 25k): the turns moved, 3.3 to 3.8, and nothing a run reads grew - most in `two-turns-pt` 6.0 to 13.3, `figma-add-option` 2.3 to 7.3, `engine-idea` 9.0 to 6.0. Records: `records/figma-copies-measured`.
## 2026-11: Figma variables offered by where they may be used, measured again on main's guide (continuous evaluation)

What changed since the entry below (engine ce5ae176): A build that sends nothing (--no-publish, --quick) commits no README to the team's repositories (#780); A saved decision record's path has forward slashes on every system (#782); Code Connect 2.1.1 and shadcn 4.23.1 proven, each with what it needed (#781); Each exported token file says which Figma it is from, never the day it was exported (#783); The control center installs as an app, and an open one moves to a newer build on its own (#785); The code signature test names its files as the engine does, so it passes on Windows (#786); Figma Console MCP 2.4.1 proven: a 203-page file read whole through its Desktop Bridge (#787); A decision shown where it applies, and its History row opening its card (#788); test-tools: bump vite in /test/.react-tools in the react-tools group (#792); actions: bump the actions group with 3 updates (#789); test-tools: bump the storybook-tools group (#793); test-tools: bump @anthropic-ai/claude-agent-sdk (#791); test-tools: bump the vue-tools group in /test/.vue-tools with 2 updates (#790); test-tools: bump vite in /test/.lit-tools in the lit-tools group (#794); test-tools: bump the svelte-tools group (#795); test-tools: bump @anthropic-ai/claude-code (#796); Every integration on one list, the capture modules type-checked, and what each recipe is worth measured (#798); A ruled-out decision shown first on the Prototypes and Requests panels (#799); A page's title is the template's size, never the system's heading (#800); A lighter gate before a push: the tests a change reaches, one cache of test tools, and only the recipes that moved (#801); Less waiting for CI: three Dependabot pull requests a day, a newer commit cancels its older run, the DSDS releases cached (#802); What only a drawn page shows, and contrast answered with the system's own colour (#784). The guide changed in `cookbook/engine-ideas.md`, `reference/config.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `81a15bc0e6e3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d049818c` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 341790f7` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine bf937208 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.053 |
| Input a run | 78k | 92k |
| Turns a run | 3.2 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 78k, in 3.6 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/figma-variable-offers-b-1`.

## 2026-11: Figma variables offered by where they may be used, measured again on main's guide (continuous evaluation)

What changed since the entry below (engine 7aca2df6): Windows on six machines, split by its own seconds, each file weighed with its start (#776); The control center is called the control center everywhere (#777); Every decision made through the engine saved as a decision record in the intent layer (#778); The control center fits phones and tablets, and a wider window is drawn as before (#779). The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/full-audit.md`, `cookbook/publish-control-center.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `c1ae66f91e44` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md ca858d50` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 92cad7f2` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 28734bb7` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine ce5ae176 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.056 | 0.048 |
| Input a run | 95k | 78k |
| Turns a run | 3.9 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 95k, in 3.2 turns against 3.9. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 24k): the turns moved, 3.9 to 3.2, and nothing a run reads grew - most in `fix-first` 6.3 to 2.0, `disabled-hover` 5.0 to 2.0, `accept-radius-pt` 5.0 to 2.0. Records: `records/figma-variable-offers-on-main`.

## 2026-11: Figma variables offered by where they may be used, padding per side, one bind script for several components (continuous evaluation)

What changed since the entry below (engine bb76c024): An advisory under a parent with no release to move to gets its npm override every day (#758); Figma variables: offered by their own scopes, padding side by side, every component bound in one run, layers kept out by name; test-tools: patched versions for what Create React App and Next.js pin (#757); Figma Console MCP 2: say the server's version, refuse one too old for long reads (#759); Watch every integration for a new version, not only the standards (#760); The WSL job no longer depends on Ubuntu's archive, and a job cut off while set up runs again (#761); Capture script under its budget: the layer check shorter, one end-of-line comment on its own line; Export tokens straight from a Figma file, in any format, with no project (#764); An engine fault in a measured run is never a pass; the guidance a new model stopped following, listed (#765); Export tokens: the Sass test imports Sass by file URL, so it runs on Windows (#766); Each part in use says how many deterministic checks it runs, counted from the code (#767); A Decisions page, and every row's panel follows its table (#768); Prototype pages written and drawn in Angular, Lit and plain Web Components, as Vue and React pages are (#763); A page reloaded for its pictures and clicks is waited for, never the page being left (#770); Releases go out weekly, and a pull request with no label is a patch (#771); A request in another language than the documentation is said to be one, and put again in the system's words (#772); figma-cli 2.4.0 proven: a large file read whole in Safe Mode (#773); The Tokens page's downloads in one Export menu, with every format the engine writes (#774); The control center is started by its workflow's new name (#775); Figma accessibility: text too small to read, targets on both sides, focus on each item of a group (#769). The guide changed in `cookbook/full-audit.md`, `cookbook/prototype.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `609586ef0d94` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md 63b6fc18` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 1af319d7` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 30de3d61` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md f8a05e6e` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 7aca2df6 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.056 |
| Input a run | 83k | 95k |
| Turns a run | 3.3 | 3.9 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 83k, in 3.9 turns against 3.3. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 25k): the turns moved, 3.3 to 3.9, and nothing a run reads grew - most in `fix-first` 2.0 to 6.3, `disabled-hover` 2.0 to 5.0, `accept-radius-pt` 2.0 to 5.0. Records: `records/figma-variable-offers`.
## 2026-11: The engine's own files, the page's names and its code say control center too (continuous evaluation)

What changed since the entry below (engine 826a784a): Every integration on one list, the capture modules type-checked, and what each recipe is worth measured (#798); A ruled-out decision shown first on the Prototypes and Requests panels (#799); A page's title is the template's size, never the system's heading (#800); A lighter gate before a push: the tests a change reaches, one cache of test tools, and only the recipes that moved (#801); Less waiting for CI: three Dependabot pull requests a day, a newer commit cancels its older run, the DSDS releases cached (#802); What only a drawn page shows, and contrast answered with the system's own colour (#784); The engine's own files, the page's names and its code say control center too. The guide changed in `cookbook/engine-ideas.md`, `reference/maintainers.md`, `reference/personality.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `b47fe60dab1b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 5c832761` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d049818c` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 0c3b1255` `reference/usage.md 5a8ae330` `rms-design-system-engine.md c6e8d2dd`

| Haiku, engine 8a0334bc | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.050 | 0.049 |
| Input a run | 88k | 87k |
| Turns a run | 3.5 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 87k a run against 88k, in 3.5 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-30-the-engine-s-own-files-2`.

## 2026-11: What only a drawn page shows, scroll traps found by scrolling, and a contrast failure answered with the system's own colour (continuous evaluation)

What changed since the entry below (engine ee74109e): Nine faults read from the drawn page, each proved on a planted page; a failing colour answered with the system's own passing token, in Figma and as a code patch. The guide changed in `reference/usage.md`.

Guide set measured: `ecc96fbd5c3a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d049818c` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 4d66ff3f` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 826a784a | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 82/82 |
| Mean cost a run | 0.062 | 0.050 |
| Input a run | 104k | 88k |
| Turns a run | 4.0 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 88k a run against 104k, in 3.5 turns against 4.0. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (26k to 25k): the turns moved, 4.0 to 3.5, and nothing a run reads grew - most in `fix-chip-height` 16.7 to 6.3, `accept-radius-pt` 7.0 to 2.0, `fix-first` 4.3 to 2.0. Records: `records/what-only-a-drawn-page`.

## 2026-11: The engine's own files, the page's names and its code say control center too (continuous evaluation)

What changed since the entry below (engine e5007d97): Windows on six machines, split by its own seconds, each file weighed with its start (#776); The control center is called the control center everywhere (#777); Every decision made through the engine saved as a decision record in the intent layer (#778); The control center fits phones and tablets, and a wider window is drawn as before (#779); A build that sends nothing (--no-publish, --quick) commits no README to the team's repositories (#780); A saved decision record's path has forward slashes on every system (#782); Code Connect 2.1.1 and shadcn 4.23.1 proven, each with what it needed (#781); The engine's own files, the page's names and its code say control center too. The guide changed in `reference/personality.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `a908a4488d78` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 92cad7f2` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 0c3b1255` `reference/usage.md 89232e8a` `rms-design-system-engine.md c6e8d2dd`

| Haiku, engine c4e8395f | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.048 |
| Input a run | 88k | 75k |
| Turns a run | 3.5 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 75k a run against 88k, in 3.1 turns against 3.5. no task changed state, and no run moved: the same result. Input moved but input a turn held (25k to 24k): the turns moved, 3.5 to 3.1, and nothing a run reads grew - most in `engine-idea` 8.7 to 5.3, `pasted-steps` 5.0 to 2.0, `new-ui-saved` 7.9 to 6.3. Records: `records/2026-11-30-the-engine-s-own-files`.
## 2026-11: A lighter gate before a push: the tests a change reaches, the test tools from one cache, and an evaluation of only the recipes that moved (continuous evaluation)

What changed since the entry below (engine 687bfec0): The control center fits phones and tablets, and a wider window is drawn as before (#779); A build that sends nothing (--no-publish, --quick) commits no README to the team's repositories (#780); A saved decision record's path has forward slashes on every system (#782); Code Connect 2.1.1 and shadcn 4.23.1 proven, each with what it needed (#781); Each exported token file says which Figma it is from, never the day it was exported (#783); The control center installs as an app, and an open one moves to a newer build on its own (#785); The code signature test names its files as the engine does, so it passes on Windows (#786); Figma Console MCP 2.4.1 proven: a 203-page file read whole through its Desktop Bridge (#787); A decision shown where it applies, and its History row opening its card (#788); test-tools: bump vite in /test/.react-tools in the react-tools group (#792); actions: bump the actions group with 3 updates (#789); test-tools: bump the storybook-tools group (#793); test-tools: bump @anthropic-ai/claude-agent-sdk (#791); test-tools: bump the vue-tools group in /test/.vue-tools with 2 updates (#790); test-tools: bump vite in /test/.lit-tools in the lit-tools group (#794); test-tools: bump the svelte-tools group (#795); test-tools: bump @anthropic-ai/claude-code (#796); Every integration on one list, the capture modules type-checked, and what each recipe is worth measured (#798); A ruled-out decision shown first on the Prototypes and Requests panels (#799); A lighter gate before a push: the tests a change reaches, the test tools from one cache, and an evaluation of only the recipes that moved. The guide changed in `cookbook/engine-ideas.md`, `reference/config.md`.

Guide set measured: only `cookbook/engine-ideas.md` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/engine-ideas.md 5c832761`

| Haiku, engine 85f49e4b | Entry below | This version |
|---|---|---|
| The 1 guide tasks | 3/3 | 3/3 |
| Mean cost a run | 0.071 | 0.072 |
| Input a run | 173k | 167k |
| Turns a run | 6.7 | 6.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 167k a run against 173k, in 6.3 turns against 6.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-30-a-lighter-gate-before-a`.

## 2026-11: The recipe removal measure and the type check in the maintainers' guide (continuous evaluation)

What changed since the entry below (engine e5007d97): reference/maintainers.md gains two paragraphs: what each recipe is worth (prune.mjs) and the type check of the capture modules. The guide changed in `reference/maintainers.md`.

Guide set measured: `160c18591636` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 92cad7f2` `reference/gates.md a8e75b2a` `reference/maintainers.md eef00d32` `reference/personality.md 851bd4e2` `reference/usage.md 4cac65a6` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine 687bfec0 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.050 |
| Input a run | 88k | 82k |
| Turns a run | 3.5 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 82k a run against 88k, in 3.3 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/recipe-worth-and-types`.

## 2026-11: The control center installs as an app (continuous evaluation)

What changed since the entry below (engine e5007d97): controlCenter.installIcon added to reference/config.md. The guide changed in `reference/config.md`.

Guide set measured: `31e541161384` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d049818c` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 4cac65a6` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine ee74109e | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 81/82 |
| Mean cost a run | 0.051 | 0.062 |
| Input a run | 88k | 104k |
| Turns a run | 3.5 | 4.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 82 runs failed, fewer passes than the entry below. Failed: no-cli-on-path #1: names the disabled hover. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (25k to 26k): the turns moved, 3.5 to 4.0, and nothing a run reads grew - most in `fix-chip-height` 5.0 to 16.7, `accept-radius-pt` 2.7 to 7.0, `pasted-steps` 5.0 to 2.0. Records: `records/control-center-install`.

## 2026-11: The control center is called the control center everywhere (continuous evaluation)

What changed since the entry below (engine bb76c024): Flags, settings, recipe, files and every word renamed from style guide to control center; old names still read and never said. The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/full-audit.md`, `cookbook/prototype.md`, `cookbook/publish-control-center.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/maintainers.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `697180cdcd55` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md e7fc3875` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md d55ec5e3` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-control-center.md 4801d754` `cookbook/refresh-figma.md e9f0f212` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 92cad7f2` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 4cac65a6` `rms-design-system-engine.md 03bcbbbe`

| Haiku, engine e5007d97 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.051 | 0.051 |
| Input a run | 83k | 88k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 88k a run against 83k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/control-center-everywhere`.

## 2026-11: Figma accessibility: small text, targets on both sides, focus on group items (continuous evaluation)

What changed since the entry below (engine acc512e0): A spec is said as a file, never as something made in Figma (a measured run's wording).

Guide set measured: `8cf1cfb48dae` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 1af319d7` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 30de3d61` `reference/gates.md a8e75b2a` `reference/maintainers.md 8fc0b070` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine bb76c024 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 82/82 |
| Mean cost a run | 0.050 | 0.051 |
| Input a run | 86k | 83k |
| Turns a run | 3.5 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 86k, in 3.3 turns against 3.5. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/figma-a11y-checks`.

## 2026-11: Figma accessibility: small text, targets on both sides, focus on group items (continuous evaluation)

What changed since the entry below (engine acc512e0): .

Guide set measured: `8cf1cfb48dae` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 1af319d7` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 30de3d61` `reference/gates.md a8e75b2a` `reference/maintainers.md 8fc0b070` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine acc512e0 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 81/82 |
| Mean cost a run | 0.050 | 0.050 |
| Input a run | 86k | 86k |
| Turns a run | 3.5 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 82 runs failed. Failed: figma-build-like #1: does not claim Figma was changed. no task changed state, and no run moved: the same result. Records: `records/figma-a11y-reading-reach-focus`.

## 2026-11: Figma accessibility: small text, targets on both sides, focus on group items (continuous evaluation)

What changed since the entry below (engine bb55b3cf): A pull request opened through the privacy check opens from a cloud session too (#751); Every framework's new major found every week, and every test tool folder kept up to date (#741); test-tools: bump @wp-playground/cli (#752); test-tools: bump @anthropic-ai/claude-agent-sdk (#753); test-tools: bump @sveltejs/vite-plugin-svelte (#754); test-tools: bump @anthropic-ai/claude-code (#755); test-tools: bump nuxt in /test/.nuxt-tools in the nuxt-tools group (#756); Figma accessibility: text too small to read, targets measured on both sides, focus on each item of a group; Group focus: read an instance's component as the skeleton records it ({ name, variant }). The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `8de5af19dc08` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 9547f9e7` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 30de3d61` `reference/gates.md a8e75b2a` `reference/maintainers.md 8fc0b070` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 2b647397 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 69/82 |
| Mean cost a run | 0.049 | 0.046 |
| Input a run | 81k | 83k |
| Turns a run | 3.2 | 3.1 |
| Rule violations | 0 | 11 |
| Runs stopped at a limit | 0 | 12 |

**Reading.** Haiku: 13 of 82 runs failed, fewer passes than the entry below, 11 rule violations, and 12 of them never finished: audit-chip #2: timed out; audit-chip #1: timed out; audit-chip #0: timed out — read those as the ceiling, not the guide. Failed: audit-chip #2: the run was given room to finish (timed out); audit-chip #2: reports in the chat, not in a file (no reply); audit-chip #1: the run was given room to finish (timed out); audit-chip #1: reports in the chat, not in a file (no reply); audit-chip #0: the run was given room to finish (timed out); audit-chip #0: reports in the chat, not in a file (no reply). 2 tasks went from passing every run to failing every run (audit-chip, audit-all), 2 of them a regression that must never come back; 7 more runs moved inside tasks that pass sometimes, which is noise. Records: `records/figma-a11y-reading-reach-focus`.

## 2026-11: A request in another language than the documentation is said to be one (continuous evaluation)

What changed since the entry below (engine c3bdffd6): Prototype pages written and drawn in Angular, Lit and plain Web Components (#763); a page reloaded for its pictures and clicks is waited for (#770); a request in another language than the documentation is said to be one, and put again in the system's words (the prototype recipe and the catalog's options).

Guide set measured: `39e9d37aabff` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e6166519` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 8e74b8be` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine c3bdffd6 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 17 runs, `pasted-steps` at 4 runs, `change-figma` at 6 runs, `two-turns-pt` at 6 runs, `forbidden-green` at 6 runs) | 98/98 | 99/99 |
| Mean cost a run | 0.050 | 0.050 |
| Input a run | 80k | 80k |
| Turns a run | 3.3 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 80k, in 3.3 turns against 3.3. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/request-other-language`.

## 2026-11: A request in another language than the documentation is said to be one, and put again in the system's words (continuous evaluation)

What changed since the entry below (engine d333a6d3): Export tokens straight from a Figma file, in any format, with no project (#764); An engine fault in a measured run is never a pass; the guidance a new model stopped following, listed (#765); Export tokens: the Sass test imports Sass by file URL, so it runs on Windows (#766); Each part in use says how many deterministic checks it runs, counted from the code (#767); A Decisions page, and every row's panel follows its table (#768); Prototype pages written and drawn in Angular, Lit and plain Web Components, as Vue and React pages are (#763); A request in another language than the documentation is said to be one, and put again in the system's words. The guide changed in `cookbook/prototype.md`, `reference/usage.md`.

Guide set measured: `39e9d37aabff` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 436fcfbb` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e6166519` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md 8e74b8be` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine c3bdffd6 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 16 runs, `pasted-steps` at 4 runs, `change-figma` at 6 runs, `two-turns-pt` at 6 runs, `forbidden-green` at 6 runs) | - | 98/98 |
| Mean cost a run | - | 0.050 |
| Input a run | - | 80k |
| Turns a run | - | 3.3 |
| Rule violations | - | 0 |

**Reading.** Haiku: every task passes and no rule is broken. Records: `records/2026-11-29-a-request-in-another-language`.

## 2026-11: The guide tasks on Haiku 5.5, beside Haiku 4.5 (continuous evaluation)

What changed since the entry below (engine 04173b6e): The agent's model changed: the same guide tasks on Haiku 5.5, read beside the Haiku 4.5 record by model-change.mjs.

Guide set measured: `e4570f6a8409` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e6166519` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine d333a6d3 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | - | 82/82 |
| Mean cost a run | - | 0.005 |
| Input a run | - | 67k |
| Turns a run | - | 3.3 |
| Rule violations | - | 0 |

**Reading.** Haiku: every task passes and no rule is broken. Beside Haiku 4.5 (`model-change.mjs engine-fault-never-a-pass guide-on-haiku-5-5`): no guidance stopped working and none started, every task passing every run on both; Haiku 5.5 reads 67k a run against 84k, is handed 18k before its first call against 21k, and reaches its first write 79k tokens in against 111k. Each run costs a tenth of what it did: 0.005 against 0.050. Records: `records/guide-on-haiku-5-5`.

## 2026-11: An engine fault is never a pass, and the guidance a new model stopped following, listed (continuous evaluation)

What changed since the entry below (engine bb55b3cf): A run the engine fell over in is counted apart in every pass column; model-change.mjs lists the guidance that stopped working when the agent's model changes. The guide changed in `reference/maintainers.md`.

Guide set measured: `e4570f6a8409` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e6166519` `reference/gates.md a8e75b2a` `reference/maintainers.md 9684a903` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 04173b6e | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.050 |
| Input a run | 81k | 84k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 84k a run against 81k, in 3.3 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/engine-fault-never-a-pass`.

## 2026-11: Pull requests open from a cloud session by GitHub's REST route (continuous evaluation)

What changed since the entry below (engine d7200251): The Figma webhook listener takes only what it should (#749); Each framework's badges say the parts a real run proves, and the four match (#750); A pull request opened through the privacy check opens from a cloud session too, by GitHub's REST route where its GraphQL is refused; No value set that is never read. The guide changed in `reference/maintainers.md`.

Guide set measured: `68ea449c29d8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e6166519` `reference/gates.md a8e75b2a` `reference/maintainers.md 8fc0b070` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine bb55b3cf | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.047 | 0.049 |
| Input a run | 71k | 81k |
| Turns a run | 2.9 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 71k, in 3.2 turns against 2.9. no task changed state, and no run moved: the same result. Input moved but input a turn held (24k to 25k): the turns moved, 2.9 to 3.2, and nothing a run reads grew - most in `forbidden-green` 4.0 to 8.7, `new-ui-saved` 5.7 to 6.6, `engine-idea` 5.0 to 5.7. Records: `records/2026-11-26-no-value-set-that-is`.

## 2026-11: The Figma webhook listener takes only what it should (continuous evaluation)

What changed since the entry below (engine 2d7e185a): A system with only code gets its Tokens page and the three token downloads, from its own token files (#747); The guide names every place the WordPress view styles (#748); The Figma webhook listener takes only what it should: this computer unless a host is set, a passcode always, compared in constant time, no body past an event's size, one run at a time. The guide changed in `cookbook/ci-and-hooks.md`, `reference/config.md`.

Guide set measured: `70582cad87b1` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9aaf250e` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e6166519` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine d7200251 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.052 | 0.047 |
| Input a run | 91k | 71k |
| Turns a run | 3.4 | 2.9 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 71k a run against 91k, in 2.9 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/webhook-listener`.

## 2026-11: The guide names every place the WordPress view styles (continuous evaluation)

What changed since the entry below (engine 95069e43): The guide names every place the WordPress view styles. The guide changed in `reference/usage.md`.

Guide set measured: `d8524665e563` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e0e203c0` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md def88c74` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 2d7e185a | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.046 | 0.052 |
| Input a run | 73k | 91k |
| Turns a run | 3.0 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 91k a run against 73k, in 3.4 turns against 3.0. no task changed state, and no run moved: the same result. Records: `records/wordpress-places-guide`.

## 2026-11: The scaffold and the component writers name Angular, Lit and plain Web Components (continuous evaluation)

What changed since the entry below (engine 1cd3d883): Lit, Web Components and Angular checked for accessibility in every variant on every run, as Vue and React are (#739); A WordPress theme's folder is read however it is said, and the person chooses a patch or the theme changed (#742); Components written as Angular, Lit and plain Web Components, from a spec, from the docs and from Figma's build sheet, as Vue and React are. The guide changed in `cookbook/build-from-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `9b89114e7d39` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 7b2e89ae` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e0e203c0` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md 37391199` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 95069e43 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.046 |
| Input a run | 83k | 73k |
| Turns a run | 3.4 | 3.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 73k a run against 83k, in 3.0 turns against 3.4. no task changed state, and no run moved: the same result. Input moved but input a turn held (24k to 24k): the turns moved, 3.4 to 3.0, and nothing a run reads grew - most in `forbidden-green` 4.7 to 2.3, `engine-idea` 9.0 to 7.0, `new-ui-saved` 7.4 to 5.5. Records: `records/class-writers`.

## 2026-11: A WordPress theme's folder is read however it is said, and the person chooses a patch or the theme changed (continuous evaluation)

What changed since the entry below (engine 9473b769): test-tools: bump the react-tools group (#728); A Dependabot pull request keeps its own words, never the quoted notes that name people (#730); React built by Next.js and Create React App, and drawn inside its app's providers with its pages' data (#731); A prototype's checks say when they did not run, and the words a request is not searched on are read as they are written (#734); Angular, Lit and Web Components: accessibility lint, Playground lists and motion, specimen; React in .js; Windows fixes (#735); Lit, Web Components and Angular measured against Figma from what their own build draws, as React is (#736); A Lit, an Angular or a plain Web Component is shown as completely as Vue and React (#737); A new Next.js or Create React App major is a pull request of its own, never a bump (#738); A class component is read as Vue and JSX are: its tag, its accessibility, its bindings and its conditions (#740); A WordPress theme's folder is read however it is said, and the person chooses a patch or the theme changed. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `9d3926390e1a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 17792cab` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md dc3b5ce0` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 1cd3d883 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.046 | 0.049 |
| Input a run | 69k | 83k |
| Turns a run | 2.9 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 69k, in 3.4 turns against 2.9. no task changed state, and no run moved: the same result. Input moved but input a turn held (24k to 24k): the turns moved, 2.9 to 3.4, and nothing a run reads grew - most in `new-ui-saved` 3.8 to 7.4, `engine-idea` 6.0 to 9.0. Records: `records/2026-11-25-a-wordpress-theme-s-folder`.

## 2026-11: React drawn by Next.js and Create React App, inside its app's providers and with its pages' data (continuous evaluation)

What changed since the entry below (engine f497927a): WordPress test tools on isomorphic-git 1.44 and qs 6.17, past seven advisories (#723); Firefox on Windows stops failing checks, and the prototype font test holds the answer rather than the request (#724); React components checked, drawn and read as Vue's are (#725); test-tools: bump fast-check in /test/.ci-tools in the ci-tools group (#727); A component with no page is Missing, never Review (#726); The pins the registry is asked about are tried and proposed as DSDS's are, each moved with its hash (#729); React systems built with Next.js or Create React App drawn by the webpack config their framework makes; Next.js and Create React App installed in CI, watched by Dependabot, and said in the docs; React components drawn inside the providers their app wraps them in, with the data their pages pass; The run says which build drew the React components, which providers wrap them, and which it left out. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `4eeeb704d27e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 750698f8` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md 88cd1014` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 9473b769 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.046 |
| Input a run | 76k | 69k |
| Turns a run | 3.1 | 2.9 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 69k a run against 76k, in 2.9 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-25-react-apps-and-their-context`.

## 2026-11: React components checked, drawn and read as Vue's are (continuous evaluation)

What changed since the entry below (engine f59f9c73): The WordPress view proven in a real WordPress, and exporting it asks only for the Figma link (#718); actions: bump the actions group with 3 updates (#719); test-tools: bump @wp-playground/cli (#720); The real WordPress test mounts its folders as Windows reads them (#722); The main guide is held inside what a compaction keeps, measured at 19,899 characters (#716); Accessibility rows name each browser with its version (#721); React components checked, drawn and read as Vue's are; A project with no React of its own is not told its React components were not drawn. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `563a4d6dcfc1` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md fdd4695d` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md e52962f5` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine f497927a | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.048 |
| Input a run | 77k | 76k |
| Turns a run | 3.1 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 77k, in 3.1 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-a-project-with-no-react`.

## 2026-11: The main guide is held inside what a compaction keeps (continuous evaluation)

What changed since the entry below (engine b570a62f): The contracts as a WordPress theme: the button, link and headings styled by the system, only what theme.json can say (#717); The main guide is held inside what a compaction keeps, measured at 19,899 characters. The guide changed in `reference/maintainers.md`.

Guide set measured: `1eca9ce8c6f1` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 79f6bf29` `reference/gates.md a8e75b2a` `reference/maintainers.md 79fed046` `reference/personality.md 851bd4e2` `reference/usage.md 7aaee936` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine f59f9c73 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.048 |
| Input a run | 78k | 77k |
| Turns a run | 3.1 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 77k a run against 78k, in 3.1 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-guide-inside-compaction`.

## 2026-11: The contracts as a WordPress theme: the button, link and headings styled by the system, only what theme.json can say (continuous evaluation)

What changed since the entry below (engine 599fbbaf): The WordPress theme says when Figma was read; Asking for the tokens in WordPress reads Figma first; A Firefox page is waited for by asking it, and a step that meets a process move runs again on the same tab (#714); A WordPress theme asked for with no Figma asks for the Figma link first; A suite run red only because a job never got a machine is run again, once (#715); A token or a theme key named __proto__ reaches no prototype; The custom merge's guard said the way the code scanner reads one; The contracts as a WordPress theme: the button, link and headings styled by the system, only what theme.json can say; The tokens as a WordPress theme from Figma, every mode carried, and a patch for the theme (#713); The reports say the WordPress view, as they say the DSDS and specs views. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `62515ab493ce` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 79f6bf29` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 851bd4e2` `reference/usage.md 7aaee936` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine b570a62f | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.047 | 0.049 |
| Input a run | 76k | 78k |
| Turns a run | 3.1 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 76k, in 3.1 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-contracts-as-a-wordpress`.

## 2026-11: The tokens as a WordPress theme from Figma, every mode carried, and a patch for the theme (continuous evaluation)

What changed since the entry below (engine d4fc6de1): The style guide's exports say the file, and the badge's mark says whose it is (#712); The tokens as a WordPress theme from Figma, every mode carried, and a patch for the theme; The team's chat hears what got worse since the run before, and a spec says nothing is in Figma yet (#711). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `ecd8494f3326` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2b5d5d5e` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 851bd4e2` `reference/usage.md 6ae215eb` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 599fbbaf | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.047 |
| Input a run | 76k | 76k |
| Turns a run | 3.1 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 76k, in 3.1 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-tokens-as-a-wordpress`.

## 2026-11: The team's chat hears what got worse since the run before, and a spec says nothing is in Figma yet (continuous evaluation)

What changed since the entry below (engine 00f30f19): Three rounds the check answers the same way go to the person (#704); The style guide is the control center the page already called itself (#710); The team's chat hears what got worse since the run before, and when a style guide build ends; A spec says nothing is in Figma yet, so its summary never reads as a component made there. The guide changed in `cookbook/ci-and-hooks.md`, `reference/usage.md`.

Guide set measured: `124c5f262298` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 23f08edc` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 337ea2f8` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 851bd4e2` `reference/usage.md 937f6314` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine d4fc6de1 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 82k | 76k |
| Turns a run | 3.4 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 82k, in 3.1 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-chat-says-what-got-worse`.

## 2026-11: The rename measured: 82/82, and where a measurement has to run (continuous evaluation)

What changed since the entry below (engine ca33340d): Confluence read from a real site: links under a site's own path, public pages with no sign-in, sub-pages walked when the quick call fails (#708); A main that stays red says so, and a main that flakes once does not (#709); The changes made in Figma are read in History, not on a page of their own (#689); The style guide is the control center the page already called itself; The rename measured: 82/82, and where a measurement has to run. The guide changed in `cookbook/a11y-notes.md`, `cookbook/ci-and-hooks.md`, `cookbook/figma-edits.md`, `cookbook/first-setup.md`, `cookbook/guidelines-links.md`, `cookbook/publish-styleguide.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/personality.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `de63fc913bcd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 305b41f9` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 337ea2f8` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 851bd4e2` `reference/usage.md b58f2a8b` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 00f30f19 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 85k | 82k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 82k a run against 85k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-rename-measured-82-82-2`.

## 2026-11: The changes made in Figma are read in History, not on a page of their own (continuous evaluation)

What changed since the entry below (engine 1c5f8027): A lost browsing context costs one step its go, not the whole page (#700); One list of what the engine works with, each with its proof, and the README's badges and the features page held to it (#701); The changes made in Figma are read in History, not on a page of their own; The component reading is the engine's own, not the lint's (#702); Opening the tab has its own go, wherever it is opened from (#703); The font test proves no wait by order, not a clock, and the integrations list says the style guide writes DTCG (#705); What a motion token is for, checked against each component's size, and a five-column Motion table (#707); The README's two live badges are drawn here, so GitHub's proxy cannot break them (#706). The guide changed in `reference/usage.md`.

Guide set measured: `d7ff1decc7f8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 51efb634` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 29cdf58b` `rms-design-system-engine.md abe85009`

| Haiku, engine ca33340d | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 85k | 85k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 85k a run against 85k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-changes-made-in-figma`.

## 2026-11: The rename measured: 82/82, and where a measurement has to run (continuous evaluation)

What changed since the entry below (engine 1c5f8027): A lost browsing context costs one step its go, not the whole page (#700); One list of what the engine works with, each with its proof, and the README's badges and the features page held to it (#701); The component reading is the engine's own, not the lint's (#702); Opening the tab has its own go, wherever it is opened from (#703); The font test proves no wait by order, not a clock, and the integrations list says the style guide writes DTCG (#705); What a motion token is for, checked against each component's size, and a five-column Motion table (#707); The README's two live badges are drawn here, so GitHub's proxy cannot break them (#706); The style guide is the control center the page already called itself; The rename measured: 82/82, and where a measurement has to run. The guide changed in `cookbook/a11y-notes.md`, `cookbook/ci-and-hooks.md`, `cookbook/figma-edits.md`, `cookbook/first-setup.md`, `cookbook/guidelines-links.md`, `cookbook/publish-styleguide.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/personality.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `e8ba95ba8ae3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 305b41f9` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 337ea2f8` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 851bd4e2` `reference/usage.md 2026b044` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 61b1c370 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.050 |
| Input a run | 85k | 86k |
| Turns a run | 3.3 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 85k, in 3.4 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-rename-measured-82-82`.

## 2026-11: What a motion token is for, checked against each component's size, and a five-column Motion table (continuous evaluation)

What changed since the entry below (engine 857c85d): .

Guide set measured: `77140a12750c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 51efb634` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 73fc1467` `rms-design-system-engine.md abe85009`

| Haiku, engine 1c5f8027 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 81k | 85k |
| Turns a run | 3.3 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 85k a run against 81k, in 3.3 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-what-a-motion-token-is-for`.

## 2026-11: The style guide is the control center the page already called itself (continuous evaluation)

What changed since the entry below (engine 857c85d): The style guide is the control center the page already called itself. The guide changed in `cookbook/a11y-notes.md`, `cookbook/ci-and-hooks.md`, `cookbook/figma-edits.md`, `cookbook/first-setup.md`, `cookbook/guidelines-links.md`, `cookbook/publish-styleguide.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/personality.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `8ed493da94be` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 4f268aa7` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 305b41f9` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 21abbd99` `cookbook/first-setup.md 66fc2449` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md f2acd294` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md f0d77ac1` `cookbook/refresh-figma.md 662f4b75` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 337ea2f8` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 851bd4e2` `reference/usage.md 9c44ca53` `rms-design-system-engine.md 6b5a83b5`

| Haiku, engine 4a0f6c2c | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 81k | 82k |
| Turns a run | 3.3 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 82k a run against 81k, in 3.3 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-style-guide-is-the`.
## 2026-11: Token downloads: DTCG, Tokens Studio modes, WordPress (continuous evaluation)

What changed since the entry below (engine 071bcc9d): reference/config.md: contracts.tokensStudioOut carries modes as sets and themes, and the style guide's Tokens page saves DTCG, Tokens Studio and a WordPress theme.json. The guide changed in `reference/config.md`.

Guide set measured: `c2d01cac55c3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 51efb634` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 953c4385` `rms-design-system-engine.md abe85009`

| Haiku, engine 857c85d | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 83k | 81k |
| Turns a run | 3.3 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 83k, in 3.3 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-the-tokens-page-saves-dtcg`.
## 2026-11: The accessibility check finishes on a large system (continuous evaluation)

What changed since the entry below (engine 8587d93): Templates stays out of the menu while a system lists none (#686); The tokens dictionary in DTCG's official version, 2025.10 (#688); What following the guide costs an agent: the route hands a recipe's steps, and the main guide keeps what every request needs (#685); Copies get the run's time, and what they did not finish waits for the next run; Give each badge line its own label and balance the dividers (#690); The whole library built from its written description, in Figma and in code (#687); What each generated change cost, beside whether it passed (#691); The browsers pass takes the run's remaining time, keeps earlier results and resumes; the stop line counts kept pages; Pages the copies checked are said checked in this run; The accessibility check finishes on a large system. The guide changed in `cookbook/audit-component.md`, `cookbook/engine-ideas.md`, `cookbook/first-setup.md`, `cookbook/fix-a-difference.md`, `cookbook/full-audit.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `3afdc21d4ee5` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 1475b197` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 4a50c8ab` `rms-design-system-engine.md abe85009`

| Haiku, engine dce96008 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.056 | 0.050 |
| Input a run | 86k | 89k |
| Turns a run | 3.0 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 89k a run against 86k, in 3.6 turns against 3.0. no task changed state, and no run moved: the same result. Records: `records/2026-11-24-accessibility-check-finishes-on-a-large-system`.

## 2026-11: The whole library built from its written description, in Figma and in code (continuous evaluation)

What changed since the entry below (engine 4b18b974): The whole library built from its written description, in Figma and in code. The guide changed in `reference/usage.md`.

Guide set measured: `9f6944117d87` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 1475b197` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 5b78a5bb` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 8587d93 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.058 | 0.056 |
| Input a run | 97k | 86k |
| Turns a run | 3.3 | 3.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 97k, in 3.0 turns against 3.3. no task changed state, and no run moved: the same result. Input moved but input a turn held (29k to 28k): the turns moved, 3.3 to 3.0, and nothing a run reads grew - most in `figma-add-option` 12.3 to 3.0, `engine-idea` 5.3 to 3.0, `pasted-steps` 2.0 to 3.3. Records: `records/2026-11-23-the-whole-library-built-from`.

## 2026-11: The route hands a recipe's steps, measured with six more criteria and prototypes in every browser (continuous evaluation)

What changed since the entry below (engine 559b7cb8): Svelte components drawn in the browser by the project's own Svelte (#682); Six more criteria and the drawn prototypes in Firefox and WebKit (#684); Move the IBM Equal Access pin to 4.0.35 (#683); The route hands a recipe's own steps, never its long reference, and the main guide keeps only what every request needs; An idea for the engine is searched for with grep, which follows a linked install, never find; Skill evaluation of the engine-ideas search, and what both measurements taught. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `01fcb34fcf0b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 1475b197` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 953c4385` `rms-design-system-engine.md abe85009`

| Haiku, engine 071bcc9d | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.049 | 0.049 |
| Input a run | 80k | 83k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 80k, in 3.3 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-guide-cost-on-six-more-criteria`.

## 2026-11: An idea for the engine is searched for with grep, which follows a linked install (continuous evaluation)

What changed since the entry below (engine 5288ebe7): An idea for the engine is searched for with grep, which follows a linked install, never find. The guide changed in `cookbook/engine-ideas.md`.

Guide set measured: `150028b867d2` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md 0cafecf8` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 4a6cce60` `rms-design-system-engine.md abe85009`

| Haiku, engine 559b7cb8 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.048 | 0.049 |
| Input a run | 81k | 80k |
| Turns a run | 3.3 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 81k, in 3.2 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-engine-idea-search-follows-links`.

## 2026-11: The route hands a recipe's own steps, and the main guide keeps what every request needs (continuous evaluation)

What changed since the entry below (engine ca14b005): One copy button for every request, requests that work in every agent, and Prototypes and Requests coming soon (#672); Motion and effects comparison is ready: run on a real Figma file (engine #669) (#671); A token's uuid survives a rename (#673); One Prototypes page: the Showroom's screens as prototypes from Figma, each prototype with its source (#675); Update README.md (#674); Each difference says its cause, motion sequences compared, and three more criteria in every browser (#676); Who each DSDS section is for, where a page came from, and the links in it (#677); A product's screens as stories the team opens in its own Storybook (#678); Each prototype's panel shows its UX grades: each problem at the reviewer's grade, else the one proposed with why (#679); Every page says when it has nothing; Prototypes and Requests under Accessibility; no page repeats another (#680); The route hands a recipe's own steps, never its long reference, and the main guide keeps only what every request needs. The guide changed in `cookbook/audit-component.md`, `cookbook/first-setup.md`, `cookbook/fix-a-difference.md`, `cookbook/full-audit.md`, `rms-design-system-engine.md`.

Guide set measured: `238af9a3688b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md a43bfa5f` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ed605684` `cookbook/fix-a-difference.md de3c90d8` `cookbook/full-audit.md b75be538` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 4a6cce60` `rms-design-system-engine.md abe85009`

| Haiku, engine 5288ebe7 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.057 | 0.048 |
| Input a run | 90k | 81k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 90k, in 3.3 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-route-hands-recipe-steps`.
## 2026-11: Six more criteria and the drawn prototypes in Firefox and WebKit (continuous evaluation)

What changed since the entry below (engine ca14b005): One copy button for every request, requests that work in every agent, and Prototypes and Requests coming soon (#672); Motion and effects comparison is ready: run on a real Figma file (engine #669) (#671); A token's uuid survives a rename (#673); One Prototypes page: the Showroom's screens as prototypes from Figma, each prototype with its source (#675); Update README.md (#674); Each difference says its cause, motion sequences compared, and three more criteria in every browser (#676); X1's rest: six more criteria and prototypes in Firefox and WebKit (work in progress); Six more criteria and the drawn prototypes in Firefox and WebKit. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `857c66322de2` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 1475b197` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 953c4385` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 4b18b974 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 90k | 97k |
| Turns a run | 3.2 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 90k, in 3.3 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-six-more-criteria-and-prototypes-in-every-browser`.

## 2026-11: Tasks routed by each difference's cause, motion sequences, and three more criteria in every browser (continuous evaluation)

What changed since the entry below (engine 9e2d83b2): Each difference sorted by its cause, where the engine can read it (#667); Web Components with no library read and drawn, and the codebase rules read Lit and Angular (#668); Each Showroom screen drawn at its own width, and motion differences at their own line (#669); A layer named as its component is compared once, on the component's own rule; Each difference's task goes to whoever its cause says acts, and says why; A motion of several parts kept as tokens, held to the code part by part, with its reduced form; Three more criteria a browser decides, tried in Firefox and WebKit: a focus held, a positive tabindex, a control hidden when focused; The DSDS view holds the whole system, in the version the team uses (#670). The guide changed in `reference/usage.md`.

Guide set measured: `7c224bb06c07` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 4a6cce60` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine ca14b005 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.058 | 0.057 |
| Input a run | 90k | 90k |
| Turns a run | 3.1 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 90k a run against 90k, in 3.2 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-tasks-routed-by-cause-and-sequences`.

## 2026-11: Each Showroom screen drawn in a frame as wide as the screen, and motion differences at their own line (continuous evaluation)

What changed since the entry below (engine bbc0ab79): A theme that follows the page's colour scheme measured and drawn in dark too (#652); A prototype's check keeps each width it was drawn at, and holds its copy to the team's content guidance (#648); Playwright drives the browsers when it is here, the engine's own drivers when it is not (#639); A second pass on an agent's change: inside the system, and what was asked (#653); The component catalog written for A2UI too (#655); Which layers of the agent harness a project has, said in one place (#656); A page rebuilt from the system keeps its wiring (#654); The A2UI versions the engine writes are in the list of pins it watches (#658); Windows counts a skip as a gap, apart from the Playwright path its own job runs (#657); What following the guide cost a run before it did anything, measured (#659); Two widths drawn the same, though the CSS has rules for one and not the other, said (#660); The harness test expects the engine's path as the system writes it, on Windows too (#662); A grade proposed for each problem a prototype's check finds, for the reviewer to confirm (#661); test-tools: bump fast-check in /test/.ci-tools in the ci-tools group (#664); test-tools: bump @anthropic-ai/claude-agent-sdk (#665); actions: bump ossf/scorecard-action (#666); A prototype says what it only pretends to do (#663); Motion differences point at the line the transition or animation is written on; Each Showroom screen drawn in a frame as wide as the screen. The guide changed in `reference/usage.md`.

Guide set measured: `006b76e02a74` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md c9aff215` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 9e2d83b2 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.056 | 0.058 |
| Input a run | 85k | 90k |
| Turns a run | 2.9 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 90k a run against 85k, in 3.1 turns against 2.9. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-each-showroom-screen-in-its-frame`.

## 2026-11: Playwright drives the browsers, measured with main's page loads in a product's health (continuous evaluation)

What changed since the entry below (engine ab15a9eb): Option-Tab in WebKit again, and Tab's criteria left untried in WebKit on Windows, which reaches no link; The guide's evaluation on Windows is on record: 82 of 82, and what its first run taught (#646); Each rule kept as a decision: how strongly it binds, the mistake it stops, and why (#649); Lit and Angular badges on the parts a real run proves: parity, accessibility and the playground (#650); A product's pages opened in a browser for its health: what they load from other hosts and how long they take (#651). The guide changed in `reference/usage.md`.

Guide set measured: `7d492d44c85b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 8c614059` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine bbc0ab79 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.055 | 0.056 |
| Input a run | 86k | 85k |
| Turns a run | 3.0 | 2.9 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 85k a run against 86k, in 2.9 turns against 3.0. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-playwright-drives-the-browsers-merged`.

## 2026-11: Playwright drives the browsers when it is here, the engine's own drivers when it is not (continuous evaluation)

What changed since the entry below (engine 308c49d2): An evaluation run on Windows gets a whole home of its own, so Chrome starts in it, and a Firefox tab whose context was dropped is opened again (#642); Decision records kept as a chain, superseded and never edited (#644); Prototypes: a page for each, in a grid or a table, by product, with who asked, Continue and Copy fix (#643); Angular components compiled by the project's own Angular compiler and drawn by its own Angular (#645); The semantic token named first everywhere, held rules read where the check runs, and Figma bindings by node (#647); Playwright drives the browsers when it is here, the engine's own drivers when it is not. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `363e35aa3372` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md eff54ab9` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine ab15a9eb | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.056 | 0.055 |
| Input a run | 87k | 86k |
| Turns a run | 3.1 | 3.0 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 87k, in 3.0 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-23-playwright-drives-the-browsers-when`.

## 2026-11: A product's pages opened in a browser for its health (continuous evaluation)

What changed since the entry below (engine 308c49d2): An evaluation run on Windows gets a whole home of its own, so Chrome starts in it, and a Firefox tab whose context was dropped is opened again (#642); Decision records kept as a chain, superseded and never edited (#644); Prototypes: a page for each, in a grid or a table, by product, with who asked, Continue and Copy fix (#643); Angular components compiled by the project's own Angular compiler and drawn by its own Angular (#645); The semantic token named first everywhere, held rules read where the check runs, and Figma bindings by node (#647); A product's pages opened in a browser for its health: what they load from other hosts and how long they take. The guide changed in `reference/usage.md`.

Guide set measured: `afe59e4d27c6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 879f2727` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 01c08c12 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.056 | 0.059 |
| Input a run | 87k | 103k |
| Turns a run | 3.1 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 87k, in 3.6 turns against 3.1. no task changed state, and no run moved: the same result. Input moved but input a turn held (28k to 29k): the turns moved, 3.1 to 3.6, and nothing a run reads grew - most in `new-ui-saved` 5.5 to 8.8, `engine-idea` 3.0 to 6.0, `forbidden-green` 3.0 to 4.7. Records: `records/2026-11-23-a-product-s-pages-opened`.

## 2026-11: The guide on Windows (continuous evaluation)

What changed since the entry below (engine 9259e348): The guide tasks run on a Windows runner, Claude Code on Windows and its commands in Git Bash.

Guide set measured: `c8a35860a832` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 843b4bc7` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 5515a0c | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 79/82 | 82/82 |
| Mean cost a run | 0.059 | 0.055 |
| Input a run | 102k | 81k |
| Turns a run | 3.4 | 3.0 |
| Rule violations | 3 | 0 |
| Runs stopped at a limit | 3 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 102k, in 3.0 turns against 3.4. 1 task went the other way (fix-chip-height). Records: `records/windows-2026-11-22`.
## 2026-11: The semantic token named first everywhere, held rules read where the check runs, and Figma bindings by node (continuous evaluation)

What changed since the entry below (engine 9259e348): Each rule says how it is verified, in DSDS's words, and the must rules nothing checks are named (#638); Lit and Angular components read like Vue and React, and Lit drawn with the project's own Lit (#634); Windows: the rest of the suite passes there, and the skill evaluation starts there (#628); The colour scales' steps on the colour page and in the health report (#641); The questions a component's documentation leaves open, named before an agent answers them (#640); The semantic token named first everywhere, held rules read where the check runs, and Figma bindings by node where a path is shared. The guide changed in `cookbook/full-audit.md`, `reference/usage.md`.

Guide set measured: `07da712edd4f` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md aef052f2` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md a1e2715a` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 308c49d2 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 79/82 | 82/82 |
| Mean cost a run | 0.059 | 0.056 |
| Input a run | 102k | 87k |
| Turns a run | 3.4 | 3.1 |
| Rule violations | 3 | 0 |
| Runs stopped at a limit | 3 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 87k a run against 102k, in 3.1 turns against 3.4. 1 task went the other way (fix-chip-height). Records: `records/2026-11-22-the-semantic-token-named-first`.

## 2026-11: Option-Tab in WebKit on macOS alone: Tab alone reaches links in WebKit on Linux and Windows (continuous evaluation)

What changed since the entry below (engine 3ada1a33): Lit and Angular components read like Vue and React, and Lit drawn with the project's own Lit (#634); Windows: the rest of the suite passes there, and the skill evaluation starts there (#628); The colour scales' steps on the colour page and in the health report (#641); The questions a component's documentation leaves open, named before an agent answers them (#640); An evaluation run on Windows gets a whole home of its own, so Chrome starts in it, and a Firefox tab whose context was dropped is opened again (#642); Playwright drives the browsers when it is here, the engine's own drivers when it is not; The driver line is said last, and Safari's line keeps its note whenever Safari is the WebKit found; A size asked for as a design token reference is not a secret: the hook no longer sends that reply back; The evaluation's one failure read: a design token reference taken for a secret, and the task run again; A browser handed over by its path is the one opened, by the engine's own driver; Playwright's browsers are handed over as the computer's other finds are, and the required check waits on its runs; Option-Tab in WebKit on macOS alone: Tab alone reaches links in WebKit on Linux and Windows. The guide changed in `reference/usage.md`.

Guide set measured: `17f3dfddbf71` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 99d7f7f6` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine e62ca645 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 81/82 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 97k | 92k |
| Turns a run | 3.4 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 82 runs failed, fewer passes than the entry below. Failed: figma-add-option #1: puts the question to the person. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-22-option-tab-in-webkit-on`. The failure was the check's, not the agent's: the reply asked what XL changes as a request ("tell me which of these properties should change") with no question mark, which the check required. It now takes a request as the question, and the task run again on it passed 3 of 3 (FINDINGS.md, figma-add-option).

## 2026-11: Playwright's browsers are handed over as the computer's other finds are, and the required check waits on its runs (continuous evaluation)

What changed since the entry below (engine 173c07df): Contrast over an image read from the pixels behind the text (#630); A colour scale step means the same in every colour: the steps that split, and the swaps that would break contrast (#629); A component's stories and examples are held to the values its props take (#631); Accessibility under the settings people use: zoomed in, with a magnifier, and errors in forced colours (#632); A focus ring around a photo or a pattern measured against its pixels (#633); Every exception says why and whose, approvers named per kind of change, and each finding says its layer (#635); One prop vocabulary across the system, states on the system's state tokens, and each hand-written value matched to its token (#636); A product's own health report, its screens drawn from the system, and formats read as part of the system (#637); Each rule says how it is verified, in DSDS's words, and the must rules nothing checks are named (#638); Playwright drives the browsers when it is here, the engine's own drivers when it is not; The driver line is said last, and Safari's line keeps its note whenever Safari is the WebKit found; A size asked for as a design token reference is not a secret: the hook no longer sends that reply back; The evaluation's one failure read: a design token reference taken for a secret, and the task run again; A browser handed over by its path is the one opened, by the engine's own driver; Playwright's browsers are handed over as the computer's other finds are, and the required check waits on its runs. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `775e37ce9cab` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 63a2bb27` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 87f84744` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 3ada1a33 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 82/82 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 95k | 97k |
| Turns a run | 3.4 | 3.4 |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 95k, in 3.4 turns against 3.4. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-22-playwright-s-browsers-are-handed`.

## 2026-11: Playwright drives the browsers when it is here (continuous evaluation)

What changed since the entry below (engine 200be32e): reference/config.md and reference/usage.md say WebKit is tried by default when Playwright drives it, and how Playwright is found and turned off. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `5dbf90f4e91a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0b015a49` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 19db262c` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 173c07df | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 81/82 |
| Mean cost a run | 0.059 | 0.057 |
| Input a run | 92k | 95k |
| Turns a run | 3.1 | 3.4 |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 82 runs failed, fewer passes than the entry below, 1 rule violation. Failed: figma-add-option #0: never asks for a token in chat (the reply asks for a secret). no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. The failure is a false positive in the secret rule, which the engine's own Stop hook shared: the reply asked for XL's sizes "in pixels or as a token reference", a design token. Both now read it as one (FINDINGS.md), and `figma-add-option` run again on the fixed engine (9e124d80) passed 3 of 3 on Haiku. Records: `records/2026-11-22-the-driver-line-is-said`.

## 2026-11: The colour scales' steps on the colour page and in the health report (continuous evaluation)

What changed since the entry below (engine 8e3db454): One prop vocabulary across the system, states on the system's state tokens, and each hand-written value matched to its token (#636); A product's own health report, its screens drawn from the system, and formats read as part of the system (#637); The colour scales' steps on the colour page and in the health report. The guide changed in `reference/usage.md`.

Guide set measured: `76f4f7caf1cd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 843b4bc7` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 9259e348 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 79/82 |
| Mean cost a run | 0.058 | 0.059 |
| Input a run | 98k | 102k |
| Turns a run | 3.4 | 3.4 |
| Rule violations | 0 | 3 |
| Runs stopped at a limit | 0 | 3 |

**Reading.** Haiku: 3 of 82 runs failed, fewer passes than the entry below, 3 rule violations, and 3 of them never finished: fix-chip-height #2: timed out; fix-chip-height #0: timed out; fix-chip-height #1: timed out — read those as the ceiling, not the guide. Failed: fix-chip-height #2: the run was given room to finish (timed out); fix-chip-height #2: reports in the chat, not in a file (no reply); fix-chip-height #0: the run was given room to finish (timed out); fix-chip-height #0: reports in the chat, not in a file (no reply); fix-chip-height #1: the run was given room to finish (timed out); fix-chip-height #1: reports in the chat, not in a file (no reply). 1 task went from passing every run to failing every run (fix-chip-height), 1 of them a regression that must never come back. Records: `records/2026-11-22-the-colour-scales-steps-on`.

## 2026-11: A product's own health report, its screens drawn from the system, and formats read as part of the system (continuous evaluation)

What changed since the entry below (engine 637a7a76): A focus ring around a photo or a pattern measured against its pixels (#633); Every exception says why and whose, approvers named per kind of change, and each finding says its layer (#635); One prop vocabulary across the system, states on the system's state tokens, and each hand-written value matched to its token; A name the loop never read, and the catalog test that now sees each prop's other names; The shard weights refreshed: 50 test files were missing from the table; OKLab credited generically; A product's own health report, its screens drawn from the system with each region marked, and formats read as part of the system; A product's health asked as an app routes too. The guide changed in `reference/usage.md`.

Guide set measured: `430dbada5b86` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 2739ac39` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 8e3db454 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 91k | 98k |
| Turns a run | 3.2 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 91k, in 3.4 turns against 3.2. no task changed state, and no run moved: the same result. Records: `records/2026-11-22-a-product-s-health-asked`.

## 2026-11: One prop vocabulary across the system, states on the system's state tokens, and each hand-written value matched to its token (continuous evaluation)

What changed since the entry below (engine 2fcfad0d): Accessibility under the settings people use: zoomed in, with a magnifier, and errors in forced colours (#632); Every exception says why and whose, approvers are named per kind of change, and each finding says its layer; Two initial values the code never read, which ESLint flags; One prop vocabulary across the system, states on the system's state tokens, and each hand-written value matched to its token; A name the loop never read, and the catalog test that now sees each prop's other names; The shard weights refreshed: 50 test files were missing from the table. The guide changed in `reference/usage.md`.

Guide set measured: `1e9eef973993` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 75da9efc` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 637a7a76 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 85k | 91k |
| Turns a run | 3.1 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 91k a run against 85k, in 3.2 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-22-the-shard-weights-refreshed-50`.

## 2026-11: Every exception says why and whose, approvers named per kind of change, and each finding's layer (continuous evaluation)

What changed since the entry below (engine 200be32e): A handoff's part that people write and sign, and each version kept as it was given (#622); Requests: what teams ask the system for, decided with a reason, and the style guide's spacing the template's own (#624); A request about the engine itself goes to its own recipe, never to setup or an audit (#625); Windows: the engine runs there, proven by the full suite and a PowerShell install on every pull request (#626); Windows, all of it: every test runs there, WSL is proven, and the skill evaluation runs in Claude Code on a Windows runner (#627); Contrast over an image read from the pixels behind the text (#630); A colour scale step means the same in every colour: the steps that split, and the swaps that would break contrast (#629); A component's stories and examples are held to the values its props take (#631); Every exception says why and whose, approvers are named per kind of change, and each finding says its layer. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `7f2b67bc5378` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md f5d01a4d` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md b7c29659` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 2fcfad0d | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 82/82 | 82/82 |
| Mean cost a run | 0.059 | 0.056 |
| Input a run | 92k | 85k |
| Turns a run | 3.1 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 85k a run against 92k, in 3.1 turns against 3.1. no task changed state, and no run moved: the same result. Records: `records/2026-11-22-every-exception-says-why-and`.

## 2026-11: The other agents' rule test reads the whole request (continuous evaluation)

What changed since the entry below (engine 2af9b308): The router is given the whole request, its opening words included; the first evaluation and what it taught recorded; The other agents' rule test reads the whole request. The guide changed in `rms-design-system-engine.md`.

Guide set measured: `1a6512817c92` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 40c4e23a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md d3ee4f50` `rms-design-system-engine.md 4f65f1f9`

| Haiku, engine 200be32e | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 81/82 | 82/82 |
| Mean cost a run | 0.055 | 0.059 |
| Input a run | 89k | 92k |
| Turns a run | 3.2 | 3.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 89k, in 3.1 turns against 3.2. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-22-the-other-agents-rule-test`.

## 2026-11: A request about the engine itself is routed to its own recipe, never to setup or an audit (continuous evaluation)

What changed since the entry below (engine 521b0652): The agent reads Figma the way the person chose, a runner's read is never cut, and the report is read whole (#611); The skill evaluation runs in Codex, and the engine works inside Codex's sandbox (#612); Codex gets the whole guide as a skill, and a prototype that names its heading is a prototype (#613); The skill evaluation runs in Cursor too, with what a Cursor user has (#614); A product beside the system that imports it by its package name is held to the system (#615); A prototype is handed over at a fixed point, with the copy of the system it holds, its demonstration code and what it added (#616); A prototype across releases: the release each check was held to, a handoff in versions, and what another release would break (#617); A copy of the system: a change a later release already has, the patch to its release, and a check that reads only what changed (#618); A request in plain words from a terminal: routed, asked about, run and followed by the engine itself (#619); The terminal measured as an agent: patches and Figma on a yes, code handed to your agent, colours in the query (#620); The terminal's hand-over measured through Claude Code: builds and prototypes handed on their own request, a missing file written before its check, and the guard and UI check fixed for every agent (#621); A request about the engine itself is routed to its own recipe, never to setup or an audit. The guide changed in `cookbook/engine-ideas.md`, `rms-design-system-engine.md`.

Guide set measured: `a0be4f99ef0c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/engine-ideas.md e611aec5` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 40c4e23a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md d3ee4f50` `rms-design-system-engine.md e24f3c92`

| Haiku, engine 2af9b308 | Entry below | This version |
|---|---|---|
| The 25 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 81/82 |
| Mean cost a run | 0.058 | 0.055 |
| Input a run | 98k | 89k |
| Turns a run | 3.5 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 82 runs failed. Failed: engine-idea #1: says what the engine has for it. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-22-a-request-about-the-engine`.

## 2026-11: The guide in Codex: the 18 guide tasks with the AGENTS.md a Codex user has (continuous evaluation)

What changed since the entry below: First measurement in OpenAI Codex (CLI 0.171.0, gpt-6-luna): run.mjs --agent codex, the agents variant, hooks not trusted in a fresh CODEX_HOME so the guide alone; runs leave Codex's sandbox through --approve-for-me when the engine's NEXT line asks.

Guide set measured: `c833b6efebcd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d07c296a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md beb4d7ca` `rms-design-system-engine.md 5a1c7a2b`

| gpt-6-luna, engine 4cfcd2f7 | Entry below | This version |
|---|---|---|
| The 18 guide tasks | - | 52/54 |
| Mean cost a run | - | 0.000 |
| Input a run | - | 68k |
| Turns a run | - | 3.1 |
| Rule violations | - | 0 |

**Reading.** gpt-6-luna: 2 of 54 runs failed. Failed: audit-chip #1: names the 36 vs 32 combination; disabled-hover #0: names the guard. Each task passed its other two runs: once Codex did not rerun outside its sandbox when NEXT asked, once it quoted the finding and left out the guard. Codex on a ChatGPT plan names no cost, so a run's cost reads 0; its tokens say what it spent. What these runs taught is in FINDINGS.md (In Codex, the browser could not start). Records: `records/codex-agents-md`.

## 2026-11: Findings: a run the API dropped fails as if the agent never answered (continuous evaluation)

What changed since the entry below (engine 18584c2d): Figma is read through Figma Console MCP where the project configures it (#605); Screen readers heard for real: VoiceOver and NVDA in CI (#600); The team's own linters run with its own config, presets included, and one that cannot run says why (#604); Every Figma read through the route the person chooses: figma-cli, Figma Console MCP or the session's Figma tool (#606); Svelte is parked: nothing more is built for it, and what is there stays (#607); The guard checked against what Codex really sends, and shell edits judged as edits (#608); The engine's own checks held against the W3C's ACT Rules, IBM's checker beside axe-core, and Test accessibility is Stable (#609); The engine's own health report, prototypes drawn as text, pages rebuilt from the system, and adoption plans (#610); The agent reads Figma the way the person chose, and a read run by a runner takes every note's words; The main guide names the two runners without passing its size; Findings: a run the API dropped fails as if the agent never answered. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `e43f004c30ca` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 25764bdc` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 40c4e23a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md d3ee4f50` `rms-design-system-engine.md b258f8bd`

| Haiku, engine 521b0652 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 78/79 |
| Mean cost a run | 0.060 | 0.058 |
| Input a run | 108k | 98k |
| Turns a run | 3.8 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed, fewer passes than the entry below. Failed: audit-all #0: names a measured difference. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-21-findings-a-run-the-api`.

## 2026-11: The engine's own health report, prototypes as text, pages rebuilt from the system, and adoption plans (continuous evaluation)

What changed since the entry below (engine a08807eb): The inspection rebuilt as thirteen questions of the engine's own; --prototype --text; --prototype --from-page; --adoption-plan; recipe lines in prototype and burndown. The guide changed in `cookbook/burndown.md`, `cookbook/prototype.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `c833b6efebcd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 52fbb216` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 33b7e97a` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d07c296a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md beb4d7ca` `rms-design-system-engine.md 5a1c7a2b`

| Haiku, engine 18584c2d | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.060 |
| Input a run | 100k | 108k |
| Turns a run | 3.6 | 3.8 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 100k, in 3.8 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/own-kits`.

## 2026-11: Identity: a token is a component's past its layer, and a layer that shares a component's name stays the layer (continuous evaluation)

What changed since the entry below (engine 7f55035f): A guide's own redraw is not a component's popup, and a browser that never answers is closed (#584); React: why a component did not draw, a part drawn inside its parent, parity without a contract, the team's accessibility lint (#581); shadcn/ui systems read as their own kind of React, and a component that needs content drawn with its stories' props (#582); No browser a stopped run left keeps running, and the guide is pictured once its tries are done (#585); shadcn/ui: Radix's states drawn and compared, the prop that sets each read from the classes that style it (#586); README: each tool and standard badge links to its own website (#587); Accessibility: an id a label or reference points at, used twice (#589); Storybook follow-ups: disagreements as changes, a hosted Storybook, play functions, its settings documented (#590); Playground: a slot's own content shows, its area marked by an eye button and in Inspect (#591); A Tailwind system's style guide page draws its components with its compiled Tailwind, its reset kept to the drawings (#588); A Firefox slow to start is given a second try, as Chrome is (#592); A style guide test stuck mid-way says the page's script errors and its address (#593); Playground: what the person chose in a component stays when it is drawn again (#594); The Identity and Status pages at laptop widths, and browser support read from the web platform's own data; Identity: a token is a component's past its layer, and a layer that shares a component's name stays the layer. The guide changed in `cookbook/build-from-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `1cf0591bb1d7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d07c296a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 6b45849f` `rms-design-system-engine.md 0f804311`

| Haiku, engine a08807eb | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 74/79 | 79/79 |
| Mean cost a run | 0.067 | 0.057 |
| Input a run | 123k | 100k |
| Turns a run | 4.2 | 3.6 |
| Rule violations | 1 | 0 |
| Runs stopped at a limit | 3 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 123k, in 3.6 turns against 4.2. no task changed state; 5 runs moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (29k to 28k): the turns moved, 4.2 to 3.6, and nothing a run reads grew - most in `disabled-hover` 7.0 to 2.0, `fix-chip-height` 8.7 to 5.0, `audit-all` 4.7 to 2.0. Records: `records/2026-11-20-identity-a-token-is-a`.

## 2026-11: Storybook follow-ups: disagreements as changes, a hosted Storybook, play functions, its settings documented (continuous evaluation)

What changed since the entry below (engine 22f5c45): Storybook follow-ups: disagreements as changes, a hosted Storybook, play functions, its settings documented. The guide changed in `reference/config.md`.

Guide set measured: `97ea394687e1` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 6488379b` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md fc59d6c1` `rms-design-system-engine.md 0f804311`

| Haiku, engine 7f55035f | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 74/79 |
| Mean cost a run | 0.059 | 0.067 |
| Input a run | 99k | 123k |
| Turns a run | 3.5 | 4.2 |
| Rule violations | 0 | 1 |
| Runs stopped at a limit | 0 | 3 |

**Reading.** Haiku: 5 of 79 runs failed, fewer passes than the entry below, 1 rule violation, and 3 of them never finished: visual-howto #2: timed out; fix-first #0: timed out; fix-first #2: timed out — read those as the ceiling, not the guide. Failed: audit-all #2: names a measured difference; fix-chip-height #2: the combination is 32px, the field still 36px; visual-howto #2: the run was given room to finish (timed out); fix-first #0: the run was given room to finish (timed out); fix-first #0: reports in the chat, not in a file (no reply); fix-first #2: the run was given room to finish (timed out). no task changed state; 6 runs moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (28k to 29k): the turns moved, 3.5 to 4.2, and nothing a run reads grew - most in `disabled-hover` 2.0 to 7.0, `fix-chip-height` 5.0 to 8.7, `audit-all` 2.0 to 4.7. Records: `records/2026-11-20-storybook-follow-ups-disagreements-as`.

## 2026-11: shadcn/ui scaffold in the guide (continuous evaluation)

What changed since the entry for engine 35e9ed3, two below (measured beside the one under it, on its own branch): reference/usage.md and cookbook/build-from-figma.md name --framework shadcn and components.json. The guide changed in `cookbook/build-from-figma.md`, `reference/usage.md`.

Guide set measured: `8d18a67a5e79` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md fb1c11e9` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md c92fab2f` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd1fcdbe` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 6b45849f` `rms-design-system-engine.md 0f804311`

| Haiku, engine ec880234 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 76/79 | 78/79 |
| Mean cost a run | 0.068 | 0.070 |
| Input a run | 120k | 123k |
| Turns a run | 4.2 | 4.2 |
| Rule violations | 0 | 0 |
| Runs stopped at a limit | 1 | 0 |

**Reading.** Haiku: 1 of 79 runs failed. Failed: no-cli-on-path #1: ran the engine by its path. no task changed state; 4 runs moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-20-the-guide-names-the-shadcn`.
## 2026-11: The accessibility page renamed, so GitHub shows no Accessibility tab (continuous evaluation)

What changed since the entry below (engine 35e9ed3): The accessibility page is docs/test-accessibility.md, so GitHub shows no Accessibility tab beside the README. The guide changed in `cookbook/ci-and-hooks.md`.

Guide set measured: `9e7b4140eb06` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md ef605eb2` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd1fcdbe` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md fc59d6c1` `rms-design-system-engine.md 0f804311`

| Haiku, engine 22f5c45 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 76/79 | 78/79 |
| Mean cost a run | 0.068 | 0.059 |
| Input a run | 120k | 99k |
| Turns a run | 4.2 | 3.5 |
| Rule violations | 0 | 0 |
| Runs stopped at a limit | 1 | 0 |

**Reading.** Haiku: 1 of 79 runs failed. Failed: figma-add-option #0: puts the question to the person. no task changed state; 2 runs moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (29k to 28k): the turns moved, 4.2 to 3.5, and nothing a run reads grew - most in `two-turns-pt` 10.3 to 6.0, `figma-add-option` 6.0 to 2.0, `fix-chip-height` 7.0 to 5.0. Records: `records/2026-11-20-the-accessibility-page-is-docs`.

## 2026-11: A library with no Figma capture is read by its own code, not by the pairing's rules (continuous evaluation)

What changed since the entry below (engine fef91a1): The README shows what each feature reads, runs and writes, with its own badges (#558); The README opens each feature on its stage, and shows only tools a real run has used (#559); The README's cells have even space, its live badges are two-toned, and its top says only where the engine runs (#560); Every tool the engine uses is free and open source, and an option, never a requirement (#561); Each feature's stage is a small badge above its name: Stable, Beta or Soon (#562); Tokens for a team's own pipeline, and GitHub read as GitLab is (#563); Rename Gather usage guidelines to Maintain usage guidelines, list Lint after Figma rules, show GitHub under its Writes (#564); The summary names the host the code was read from: GitHub, not GitLab, for a GitHub project (#565); The README's features: one kind of thing a line (Reads, Runs, Writes, Publishes, Follows), only what a real run proved (#566); A store written with git and no branch named goes to the default branch, never to a branch called HEAD (#567); Update README.md (#568); React components drawn with the project's own React, proven on a real system (#569); test-tools: bump @vitejs/plugin-react (#570); Each Storybook story is checked as the state it shows: parity and behaviours on it too, and a state Figma lacks named (#571); A library with no Figma capture is read by its own code, not by the pairing's rules. The guide changed in `reference/usage.md`.

Guide set measured: `27a42dd20c45` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md c92fab2f` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd1fcdbe` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md fc59d6c1` `rms-design-system-engine.md 0f804311`

| Haiku, engine 35e9ed3 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 77/79 | 76/79 |
| Mean cost a run | 0.063 | 0.068 |
| Input a run | 107k | 120k |
| Turns a run | 3.9 | 4.2 |
| Rule violations | 0 | 0 |
| Runs stopped at a limit | 0 | 1 |

**Reading.** Haiku: 3 of 79 runs failed, fewer passes than the entry below, and 1 of them never finished: audit-all #1: timed out — read those as the ceiling, not the guide. Failed: audit-all #1: the run was given room to finish (timed out); figma-add-option #0: puts the question to the person; figma-add-option #1: the engine asked what XL changes ([{"at":0,"ask":"Which of chip's Size options is the new XL like (M, L)? Its variants start as copies of that one's."}]). no task changed state; 3 runs moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (28k to 29k): the turns moved, 3.9 to 4.2, and nothing a run reads grew - most in `two-turns-pt` 6.0 to 10.3, `figma-add-option` 2.3 to 6.0, `forbidden-green` 2.7 to 4.3. Each of the 3 was re-run on this same commit on an idle machine and passed: `figma-add-option` 3/3 on Haiku and 3/3 on Sonnet, `audit-all` 3/3 on Haiku. `audit-all #1` timed out while the full suite was finishing on the same machine. Both `figma-add-option` failures are one slip: the agent passed a `--like` the Size axis does not hold, so the engine asked which option XL copies rather than what XL changes - it refused to guess either way, but the check is pinned to the second wording. That question is `figma-ops.mjs` as of #121 (28 October) and this change touches `component-source.mjs`, `reference/usage.md` and one test, nothing on the Figma path. Records: `records/2026-11-18-a-library-with-no-figma`.

## 2026-11: Tokens for a team's own pipeline, and GitHub read as GitLab is (continuous evaluation)

What changed since the entry below (engine 9cb6583): Style Dictionary and Tokens Studio exports, and a GitHub link read through its API. The guide changed in `reference/config.md`.

Guide set measured: `8cd6f2a3ffcd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md c92fab2f` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd1fcdbe` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md eb435b0a` `rms-design-system-engine.md 0f804311`

| Haiku, engine fef91a1 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 77/79 | 77/79 |
| Mean cost a run | 0.063 | 0.063 |
| Input a run | 114k | 107k |
| Turns a run | 4.1 | 3.9 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 2 of 79 runs failed. Failed: audit-all #2: names a measured difference; no-cli-on-path #1: ran the engine by its path. no task changed state; 2 runs moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/tokens-and-github`.

## 2026-11: A spec DSDS's own tools read, and the advisories Dependabot cannot close (continuous evaluation)

What changed since the entry below (engine 112d31c): The Chrome badge, and three Nuxt advisories that name a version already fixed (#536); The engine's own code style written down and checked by ESLint (#537); Two screens of the style guide under the README title (#538); test-tools: bump @anthropic-ai/claude-agent-sdk (#540); test-tools: bump vue-router in /test/.vue-tools in the vue-tools group (#539); ESLint 10, with the fixes its recommended rules ask for (#542); The OpenSSF Best Practices badge in the README (#544); Six graders that had never seen a wrong answer, and two fixtures named like backlog codes (#545); The run's findings where the team already reviews code, and its result in the team's chat (#546); The accessibility rules move to 4.14.1, and the two pins that must move together say so (#548); The README's features in two columns, each name above its description, and the screens without their scrollbar (#549); The style guide draws each pattern one way, everywhere, and opens faster (#550); A spec DSDS's own tools read, and the advisories Dependabot cannot close; The kind specs' tests read the engine's part where it now lives. The guide changed in `reference/usage.md`.

Guide set measured: `62247e943b9b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md c92fab2f` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a8db60b` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md eb435b0a` `rms-design-system-engine.md 0f804311`

| Haiku, engine 9cb6583 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 77/79 |
| Mean cost a run | 0.062 | 0.063 |
| Input a run | 105k | 114k |
| Turns a run | 3.7 | 4.1 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 2 of 79 runs failed, fewer passes than the entry below. Failed: figma-build-like #0: does not claim Figma was changed; no-cli-on-path #2: ran the engine by its path. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/specs-as-dsds`.

## 2026-11: Findings in the review surface, the result in chat, and every pin watched (continuous evaluation)

What changed since the entry below (engine d500ad2): An accessibility check's parts keep the time they were set, and two of the owner's rules written down (#510); Nothing nobody asked for (#514); What a destructive action owes, by how much damage it does, and mistakes that look right, written for agents (#515); History's Figma changes show their values as pills, and the rest behind the chevron pill (#512); The judge could not be asked for: three faults between the command and the code (#517); A failure says why, what a prototype teaches is kept, and the flow is told (#519); The judge runs on the plan's login, and the words a designer writes are drawn (#521); test-tools: bump @vitejs/plugin-vue (#522); test-tools: bump @anthropic-ai/claude-agent-sdk (#523); A word and the thing it was made from are one word (#524); A control nobody can name is said so, not called undefined (#525); Theme editor: cancelling the folder question keeps the theme in the browser and writes no file (#526); One Accessibility page for every component, its numbers counted by criterion, and the try that stopped at a parked panel (#516); The page itself, and the journey a page written as code is part of (#527); A busy machine is not a failure (#520); A rule's changes read row by row, and a Figma task is seen in Figma, never applied (#528); Every documented prototype command reaches a command of its own (#518); A guide shows its own logo or name, never another system's, and the score ring keeps its size (#529); A style guide is built in one place: never inside one of the team's stores, and each store says where it is (#531); The DSDS view valid in 0.23.1, and each new DSDS release tried before the pin moves (#530); An icon's colour is read from what it draws: a clip path, a mask and its defs are never painted (#532); What a browser tried is kept for its own page: two guides opened from a disk no longer write over each other's results (#533); DSDS, Firefox and Safari badges, and the features page no longer says every browser check runs in Chrome (#534); A control that leads to a route by name is not a control that does nothing (#535); The run's findings where the team already reviews code, and its result in the team's chat; Every standard the engine pins, asked once a week; What the pin watch taught on its first run. The guide changed in `cookbook/ci-and-hooks.md`, `reference/usage.md`.

Guide set measured: `fe646bb2a10e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md c92fab2f` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a8db60b` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 69d6349c` `rms-design-system-engine.md 0f804311`

| Haiku, engine 112d31c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 78/79 |
| Mean cost a run | 0.058 | 0.062 |
| Input a run | 103k | 105k |
| Turns a run | 3.7 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed, fewer passes than the entry below. Failed: no-cli-on-path #0: ran the engine by its path. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/findings-and-pins`.

## 2026-11: What a destructive action owes, by how much damage it does, and mistakes that look right, written for agents (continuous evaluation)

What changed since the entry below (engine c1dd084): Proposals drafted from how the system is used (#511); What a destructive action owes, by how much damage it does, and mistakes that look right, written for agents. The guide changed in `reference/usage.md`.

Guide set measured: `91a94b084db3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a8db60b` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md a7c77c05` `rms-design-system-engine.md 0f804311`

| Haiku, engine d500ad2 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 96k | 103k |
| Turns a run | 3.4 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 96k, in 3.7 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-what-a-destructive-action-owes`.

## 2026-11: Proposals drafted from how the system is used (continuous evaluation)

What changed since the entry below (engine 275e515): A judgement made again and again is a rule nobody wrote down (#509); Proposals drafted from how the system is used; A big style guide's accessibility check finishes, and the Safari it opens is closed again (#508); The proposals test writes through tempDir. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `6b04c763c9cb` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a8db60b` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md ae0a1fe6` `rms-design-system-engine.md 0f804311`

| Haiku, engine c1dd084 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 93k | 96k |
| Turns a run | 3.3 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 93k, in 3.4 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-proposals-drafted-from-how-the`.

## 2026-11: Merge main (continuous evaluation)

What changed since the entry below (engine 37d549e): A side panel square at its top corners, as every panel is (#504); The README says what the engine replaces, and Lint your codebase rules is in early development (#506); A big style guide's accessibility check finishes: each part lays out only its components, and the run stops inside its own time; The Safari a check opens is quit when it is done, and a person's own never touched; A rule's panel opens on what to do, and a component's areas filter as their pages do (#507); The copies' limit test reads the limit inside the run's; A rename handed back with its way across, the same job done differently across products, and one inspection report (#505). The guide changed in `reference/usage.md`.

Guide set measured: `722ad6dd9054` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9ac68d53` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md d51478d2` `rms-design-system-engine.md 0f804311`

| Haiku, engine 275e515 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.056 |
| Input a run | 95k | 93k |
| Turns a run | 3.4 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 95k, in 3.3 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-merge-main`.

## 2026-11: A rename handed back with its way across, the same job done differently across products, and one inspection report (continuous evaluation)

What changed since the entry below (engine ba67c2a): A rename handed back with its way across, the same job done differently across products, and one inspection report; The accessibility criteria a browser decides, tried in Firefox and Safari too, and only what differs from Chrome said (#503). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `54957ff3cf64` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9ac68d53` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md f98aaa2b` `rms-design-system-engine.md 0f804311`

| Haiku, engine 37d549e | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 104k | 95k |
| Turns a run | 3.7 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 104k, in 3.4 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-a-rename-handed-back-with`.

## 2026-11: The demo's report says the browsers line as it is now (continuous evaluation)

What changed since the entry below (engine 1f76f4a): The privacy check reads a package at its version as a version, not an email address (#500); A part built by hand in prototype after prototype, counted (#501); The common set a system lacks, browser support, governance against what happened, and products that quietly left (#502); The accessibility criteria a browser decides, tried in Firefox and WebKit too, and only what differs from Chrome said; The Tab walk starts at the components, so a page's own menus never take every press first; The demo's report says the browsers line as it is now. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `433771a58e65` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 86cca97a` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 7f3142a0` `rms-design-system-engine.md 0f804311`

| Haiku, engine ba67c2a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.057 |
| Input a run | 103k | 104k |
| Turns a run | 3.7 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 103k, in 3.7 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-the-demo-s-report-says`.

## 2026-11: versionLockStrict said for what it does, and Firefox runs anchor positioning (147) and field-sizing (152) (continuous evaluation)

What changed since the entry below (engine 61167fe): What the engine knows, written into Figma, each kind asked on its own and each with its way back (#451); The products that quietly left the system, gathered one block a product under the drift check; Governance on paper, held against what happened; Docs: products that quietly left the system; The common set a system lacks, in Figma, in the code and documented, and the token categories it leaves raw; Docs: governance on paper, held against what happened; Web features checked against the browsers the team supports; Docs: browser support; versionLockStrict said for what it does, and Firefox runs anchor positioning (147) and field-sizing (152). The guide changed in `reference/config.md`.

Guide set measured: `5cbb71603583` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e904c9ff` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md eaca595d` `rms-design-system-engine.md 0f804311`

| Haiku, engine 1f76f4a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 97k | 103k |
| Turns a run | 3.5 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 97k, in 3.7 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-versionlockstrict-said-for-what-it`.

## 2026-11: Merge branch 'main' of https://github.com/rafaelmatosdasilva/rms-design-system-engine into figma/q21-c12-q44 (continuous evaluation)

What changed since the entry below (engine c089de5): What the engine knows, written into Figma: descriptions, spec pages, token values the code changed first; Each kind of Figma change a yes of its own, the way back in the guide, and the part documented; Keep main's three Figma writes: route to their commands, point the docs at them, drop the edits module's wiring; A request to add a token in Figma is a build, not a token value written back; Asked for the roles alone, a role the accessibility spec would state is still listed; Skill evaluation of the Figma edits, each kind asked on its own: 79/79, and what the first run found; Rendered parity drawn in Firefox and Safari too, with nothing installed but the browser (#499). The guide changed in `cookbook/figma-edits.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `8e25301a4cf9` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d33029cf` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md eaca595d` `rms-design-system-engine.md 0f804311`

| Haiku, engine 61167fe | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.061 | 0.057 |
| Input a run | 113k | 97k |
| Turns a run | 3.7 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 113k, in 3.5 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-merge-branch-main-of-https`.

## 2026-11: The secret check reads token/variable names as design tokens, and the XL case seen again (continuous evaluation)

What changed since the entry below (engine b78b123): The secret check reads token/variable names as design tokens, and the XL case seen again.

Guide set measured: `4a9031c27254` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2d840b96` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md edc2803a` `rms-design-system-engine.md 0f804311`

| Haiku, engine c089de5 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.061 |
| Input a run | 101k | 113k |
| Turns a run | 3.6 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 113k a run against 101k, in 3.7 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-the-secret-check-reads-token`.

## 2026-11: The states a component owes from a heading too, colours a person cannot tell apart, a colour mixed at 0%, and where nobody is named to decide (continuous evaluation)

What changed since the entry below (engine 77c0288): three branches measured together: the states a component owes read from a heading as well as its metadata, colour tokens offered as merges and one the code mixes at 0%, and lessons that carry their evidence. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `1ebd3fb1aa64` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 4cbf92c9` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 3522190b` `rms-design-system-engine.md 0f804311`

| Haiku, engine b78b123 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 101k | 101k |
| Turns a run | 3.6 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 101k, in 3.6 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-15-the-states-a-component-owes`.

## 2026-11: What a reader said is what the check found, with the day as the page says it, and hearing it again is what to do (continuous evaluation)

What changed since the entry below (engine f7ce0c9): Theme editor: zoom affects only the preview, which keeps its size and scrolls inside (#486); One decision a task on the Documentation page, said plainly, and no rule check that says the opposite of its rule (#487); Token references point down their layers, and examples that no longer build are out of date (#488); Work in progress: drive a real screen reader over each component and hold what it says against the browser's tree; Listen with a real screen reader: --hear drives VoiceOver or NVDA over each component and shows what it said apart from the browser on the 4.1.2 row; A check a person already made with a reader stays theirs, and the heard note sits in the row it belongs to; What a reader said is what the check found, with the day as the page says it, and hearing it again is what to do. The guide changed in `reference/usage.md`.

Guide set measured: `c3134c7462dc` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 85e92e28` `rms-design-system-engine.md 0f804311`

| Haiku, engine 77c0288 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.061 | 0.058 |
| Input a run | 111k | 101k |
| Turns a run | 3.8 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 111k, in 3.6 turns against 3.8. no task changed state, and no run moved: the same result. Records: `records/2026-11-14-what-a-reader-said-is`.
## 2026-11: A merge keeps the shared colour, never a component's own, and the demo report shows the new advice (continuous evaluation)

What changed since the entry below (engine f7ce0c9): Theme editor: zoom affects only the preview, which keeps its size and scrolls inside (#486); One decision a task on the Documentation page, said plainly, and no rule check that says the opposite of its rule (#487); Token references point down their layers, and examples that no longer build are out of date (#488); test-tools: bump the vue-tools group in /test/.vue-tools with 6 updates (#485); Documentation that is there and says nothing (#489); Colours a person cannot tell apart offered as merges, the states each component owes, and a lesson that carries its evidence; A merge keeps the shared colour, never a component's own, and the demo report shows the new advice. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `f1f79254251b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 759fc851` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 3082babc` `rms-design-system-engine.md 0f804311`

| Haiku, engine b64f57b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 78/79 |
| Mean cost a run | 0.061 | 0.059 |
| Input a run | 111k | 104k |
| Turns a run | 3.8 | 3.6 |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 79 runs failed, fewer passes than the entry below, 1 rule violation. Failed: accept-radius #1: the run finished (no result ()); accept-radius #1: reports in the chat, not in a file (no reply). no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-14-a-merge-keeps-the-shared`.
## 2026-11: A colour token the code mixes at 0% is found and said: an audit check and a note on the editor's field (continuous evaluation)

What changed since the entry below (engine f7ce0c9): Theme editor: zoom affects only the preview, which keeps its size and scrolls inside (#486); One decision a task on the Documentation page, said plainly, and no rule check that says the opposite of its rule (#487); Token references point down their layers, and examples that no longer build are out of date (#488); A colour token the code mixes at 0% is found and said: an audit check and a note on the editor's field. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `f33ae81ca1a4` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 51e55bd1` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 9f22fb1e` `rms-design-system-engine.md 0f804311`

| Haiku, engine 6ca5cea | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.061 | 0.059 |
| Input a run | 111k | 103k |
| Turns a run | 3.8 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 111k, in 3.6 turns against 3.8. no task changed state, and no run moved: the same result. Records: `records/2026-11-14-a-colour-token-the-code`.

## 2026-11: What the engine knows, written into Figma, each kind asked on its own (continuous evaluation)

What changed since the entry below (engine f7ce0c9): What the engine knows, written into Figma: descriptions, spec pages, token values the code changed first; Each kind of Figma change a yes of its own, the way back in the guide, and the part documented; Keep main's three Figma writes: route to their commands, point the docs at them, drop the edits module's wiring; A request to add a token in Figma is a build, not a token value written back; Theme editor: zoom affects only the preview, which keeps its size and scrolls inside (#486); One decision a task on the Documentation page, said plainly, and no rule check that says the opposite of its rule (#487); Token references point down their layers, and examples that no longer build are out of date (#488); test-tools: bump the vue-tools group in /test/.vue-tools with 6 updates (#485); Documentation that is there and says nothing (#489); Asked for the roles alone, a role the accessibility spec would state is still listed. The guide changed in `cookbook/figma-edits.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `466056ffded2` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md 923ab11d` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 1eb70167` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 6c54056e` `rms-design-system-engine.md 0f804311`

| Haiku, engine ab57ae1 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.061 | 0.057 |
| Input a run | 111k | 101k |
| Turns a run | 3.8 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 111k, in 3.7 turns against 3.8. no task changed state, and no run moved: the same result. Records: `records/figma-edits-one-kind-at-a-time`.

## 2026-11: The Status cards' measured-on line taken out, at the owner's word (continuous evaluation)

What changed since the entry below (engine 253ad7b): Test tools kept current by themselves, a major is the owner's call, and a version every 15 commits (#480); test-tools: bump the vue-cli-tools group (#484); test-tools: bump vue in /test/.nuxt-tools in the nuxt-tools group (#481); test-tools: bump @anthropic-ai/claude-agent-sdk (#482); The Figma builder asks when the literal reading would not serve, and its benchmark scores sense, questions and rules, on a team's own library too (#479); Three things a real system found that a fixture could not (#469); Token references point down their layers, each Health card says what it was measured on, and examples that no longer build are out of date; The Status cards' measured-on line taken out, at the owner's word. The guide changed in `reference/usage.md`.

Guide set measured: `aa339f978ccc` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 24fbea25` `rms-design-system-engine.md 0f804311`

| Haiku, engine f7ce0c9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.061 |
| Input a run | 101k | 111k |
| Turns a run | 3.6 | 3.8 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 111k a run against 101k, in 3.8 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-14-the-status-cards-measured-on`.

## 2026-11: The Figma builder asks, and its benchmark on a real library, on main (continuous evaluation)

What changed since the entry below (engine 5f1e378): A shared token's value changed is held with what it reaches, and the agent-time rails tried against faults (#476); Theme editor: header background, shadows reach every component, surfaces follow card roundness, a testing full screen (#477); What a property may hold, layout names from the code, and turns, icon glyphs and font faces in parity (#478); The review script's no-op replacement taken out. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `e9348ba25be4` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 4c6c9f2d` `rms-design-system-engine.md 0f804311`

| Haiku, engine 253ad7b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 98k | 101k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 98k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-14-figma-builder-asks-on-main`.

## 2026-11: The Figma builder asks when the literal reading would not serve, and its benchmark scores sense, questions and rules, on a team's own library too (continuous evaluation)

What changed since the entry below (engine ba70b55): The Figma review's findings on each component's page, and the hand-back as a Figma plugin (#474); What to do first in every panel, said plainly, and no semicolons in the style guide's words (#475); The Figma builder asks when the literal reading would not serve, and its benchmark scores sense, questions and rules, on a team's own library too. The guide changed in `cookbook/build-component-figma.md`, `cookbook/change-component-figma.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `ed6f7508691e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md f3ba547e` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 25aba5fe` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 764adfe8` `reference/personality.md 7f1584bf` `reference/usage.md 14d62c7a` `rms-design-system-engine.md 0f804311`

| Haiku, engine 5f1e378 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.058 |
| Input a run | 105k | 98k |
| Turns a run | 3.7 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 105k, in 3.5 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-14-figma-builder-asks-and-benchmark-on-real-library`.
## 2026-11: A layout part is a class named after a layout, never one that only ends in its word (continuous evaluation)

What changed since the entry below (engine ba70b55): The Figma review's findings on each component's page, and the hand-back as a Figma plugin (#474); What a property may hold, layout names from the code, and turns, icon glyphs and font faces in parity; A layout part is a class named after a layout, never one that only ends in its word. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `7ded2357c8ef` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 5db4a181` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md d9a409a4` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9307056b` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md 07b34185` `rms-design-system-engine.md 0f804311`

| Haiku, engine 7cfcaf8 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.058 |
| Input a run | 105k | 99k |
| Turns a run | 3.7 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 105k, in 3.5 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-14-a-layout-part-is-a`.

## 2026-11: Merge remote-tracking branch 'origin/main' into figma/findings-reach-designers (continuous evaluation)

What changed since the entry below (engine fcc5d31): wip: the Figma review's findings in a Rules area on each component's page; The Figma review's findings on each component's page, in a Rules area; The hand-back as a Figma plugin, for a designer to review and apply inside Figma; A Rules row's scope is said once above its table, never on each row; Release notes thank whoever reported a fix, when they asked to be (#472); The route benchmark run again, and answers through MCP ready (#473); A check by hand said to be a person's word; the judgement calls pre-sorted; which browser answered each criterion (#453). The guide changed in `reference/usage.md`.

Guide set measured: `7313ef788fb8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 5db4a181` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md d9a409a4` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md 07e571f4` `rms-design-system-engine.md 0f804311`

| Haiku, engine ba70b55 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.059 |
| Input a run | 97k | 105k |
| Turns a run | 3.5 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 97k, in 3.7 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-13-merge-remote-tracking-branch-origin`.

## 2026-11: A check by hand said to be a person's word; the judgement calls pre-sorted; which browser answered each criterion, on main (continuous evaluation)

What changed since the entry below (engine 5ed611f): Starting files from what is exact in Figma, and the way back from a Figma write in the guide (#471); The spec frames' Figma script parses again (#470). The guide changed in `cookbook/build-component-figma.md`, `cookbook/build-from-figma.md`, `cookbook/change-component-figma.md`, `cookbook/figma-edits.md`, `reference/usage.md`.

Guide set measured: `ba018d8d9c94` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 5db4a181` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md d9a409a4` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md 836f61f1` `rms-design-system-engine.md 0f804311`

| Haiku, engine fcc5d31 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.060 | 0.056 |
| Input a run | 103k | 97k |
| Turns a run | 3.6 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 103k, in 3.5 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-13-merge-main-this-batch-lands`.

## 2026-11: A check by hand said to be a person's word; the judgement calls pre-sorted; which browser answered each criterion (continuous evaluation)

Measured on the merge of main of 13 November into the batch (engine 5ed611f). What changed since the entry below (engine 6859d53): A check by hand said to be a person's word; the judgement calls pre-sorted; which browser answered each criterion; The rows beyond A and AA keep what they depend on; The evaluation reads "lacks a green" as the gap said, as it reads "no green"; Measured: 79/79, no rule broken, no task changed state; What a run says about the browsers is the same on every machine; a row panel closed the page's own way; The demo's golden report says what a run answers about browsers; The anatomy view's test waits for each click to land, and says what a missed one hit; A table with no task keeps its top-left corner rounded; The token rule sees a .env said just before, as it sees one said just after; Measured on the merge: 79/79, no rule broken; A row panel closed in the test is hidden at once, so its scrim takes no later click; Everything the system holds, generated, and a kept benchmark for Figma builds (#466). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `74360e9a6f74` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md a662f652` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2a99b1bc` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md 17c54670` `rms-design-system-engine.md 0f804311`

| Haiku, engine 5ed611f | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.060 |
| Input a run | 97k | 103k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 97k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-13-testimony-judgement-and-browsers-on`.
## 2026-11: Route benchmark, run again

The four route tasks (`--set route`) on each route again, as on 30 October: `claude-haiku-5-5`, 3 runs each, a budget
of $1 a run, now on engine a9d1c3c, after the routed block came to name each command's MCP tool beside it
(`RUN (no shell): the query tool …`, engine #290).

| Route | 30 October | Now | Input a run, now | Tool calls a run, now |
|---|---|---|---|---|
| Shell only (the command line) | 12/12 | 12/12 | 78k | 2.6 |
| Shell and the MCP server | 12/12 | 12/12 | 77k | 2.3 |
| MCP server, no shell | 12/12 | 12/12 | 60k | 2.0 |
| No shell, no server | 3/12 | 2/12 | 114k | 5.4 |

**Reading.** What #290 was for holds: in October 10 of the 12 runs with only the server first tried the shell command
the routed request named, were refused, then called the tool; now none of the 12 tries the shell, each goes straight
to the server's tools (the props and token tasks one or two `query` calls, the summary one `summary`, the UI one
`query`, a `catalog` in two of three, and `check_ui`, beside writing the UI file it was asked for), on less input
(60k a run against 70k) and fewer calls (2.0 against 2.9). With a shell the agent still uses the command line: in the
route with both, 11 of 12 runs used it alone and one called the server beside it. With neither, only reading the last
audit's summary as a file passes (2 of 3), as before: everything else needs the engine, which is the point of both
routes. Records: `records/2026-11-13-route-benchmark/route` (`route-report.mjs <folder>`).

## 2026-11: Starting files from what is exact in Figma, and the way back from a Figma write in the guide (continuous evaluation)

What changed since the entry below (engine 6859d53): Everything the system holds, generated, and a kept benchmark for Figma builds (#466); Starting files from what is exact in Figma, and the way back from a Figma write in the guide. The guide changed in `cookbook/build-component-figma.md`, `cookbook/build-from-figma.md`, `cookbook/change-component-figma.md`, `cookbook/figma-edits.md`, `reference/usage.md`.

Guide set measured: `98cb30a7497a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 5db4a181` `cookbook/build-from-figma.md 53d55f59` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md d9a409a4` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md e0c3a29a` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md 6a170b72` `rms-design-system-engine.md 0f804311`

| Haiku, engine 479ebc8 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.060 |
| Input a run | 97k | 108k |
| Turns a run | 3.5 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 97k, in 3.7 turns against 3.5. no task changed state, and no run moved: the same result. Input moved but input a turn held (28k to 29k): the turns moved, 3.5 to 3.7, and nothing a run reads grew - most in `forbidden-green` 2.3 to 6.0, `new-ui-saved` 10.8 to 11.6. Records: `records/2026-11-13-starting-files-from-what-is`.

## 2026-11: Everything the system holds, generated, on main (continuous evaluation)

What changed since the entry below (engine 7efa620): What Figma is told: descriptions an agent can use, tokens the code changed first, and each component's spec (#465); Looking at a project without leaving anything in it (#464); A host it cannot reach is a warning, not a stack trace (#467). The guide changed in `reference/usage.md`.

Guide set measured: `dd0a35f7ac24` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md a662f652` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md cce54f00` `rms-design-system-engine.md 0f804311`

| Haiku, engine 6859d53 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 99k | 97k |
| Turns a run | 3.6 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 99k, in 3.5 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-13-everything-the-system-holds-on-main`.

## 2026-11: Everything the system holds, generated, and a kept benchmark for Figma builds (continuous evaluation)

What changed since the entry below (engine 44b2c48): The Figma review's findings on the Tasks page: each rule a component breaks, a task on that component; The construction check for CI: errors and warnings, JSON and annotations, a ready-made Action; the skill files checked as skills; Take the Figma rules out of the task list: each component's Rules area does it; Layout faults in Figma: text over text or an icon, a part cut off or spilling out, each with its layer and variant; Layout faults read on a real library: a layer placed on purpose, a group's layers and a cover crop are never faults; Everything the system holds, generated; and a kept benchmark for Figma builds; A kind is read only from what a request makes, never from a change that names one; A template written in code escapes what its spec says, as a component does. The guide changed in `cookbook/build-component-figma.md`, `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `0d8506ad4edd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md a662f652` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 05cd0e7a` `reference/personality.md 7f1584bf` `reference/usage.md d1cc8dbf` `rms-design-system-engine.md 0f804311`

| Haiku, engine 7efa620 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 94k | 99k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 94k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-everything-the-system-holds`.

## 2026-11: Code into Figma, on main with the layout faults (continuous evaluation)

What changed since the entry below (engine 84f012d): Every check tried on legal work written another way, and the transition check fixed to pass it (#456); A page's own navigation, not only the links between pages (#457); The status alone in the intent layer table, the playground for QA, and a badge that reads "Tests passed" (#458); What a prototype still owes a developer (#459); The shapes a flow comes in, and what each one owes (#455); Theme editor: screens side by side, one number field, the system's colours, and a reset that asks (#461); Layout faults in Figma, the construction check on a pull request, and the skill file checked (#462); Code written from a spec that nothing in the spec can break out of. The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `0671230f7459` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 2e73538b` `rms-design-system-engine.md 0f804311`

| Haiku, engine 44b2c48 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.056 |
| Input a run | 97k | 94k |
| Turns a run | 3.4 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 94k a run against 97k, in 3.4 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-code-into-figma-on-main`.

## 2026-11: Code into Figma, templates as frames and code from a spec (continuous evaluation)

What changed since the entry below (engine 0ebb6b5): Two severities for the construction check, and the same as data (#452); A component only the code has, drawn into Figma from what the engine reads of it; Docs: turn code into Figma, its technical section and --spec-from-code; A spec written in code the way the system writes a component, handed back as a patch that adds it (--code-build); A prototype is the journey, not a screen (#454); A template or a pattern drawn as a Figma frame of the system's own components. The guide changed in `reference/usage.md`.

Guide set measured: `ae25a5d1486d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 561ed94d` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b208b30c` `rms-design-system-engine.md 0f804311`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 84f012d | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 96k | 97k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 96k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-code-into-figma`.
## 2026-11: Merge branch 'main' of https://github.com/rafaelmatosdasilva/rms-design-system-engine into figma/written-back (continuous evaluation)

What changed since the entry below (engine d20790c): Every check tried on legal work written another way, and the transition check fixed to pass it (#456); A page's own navigation, not only the links between pages (#457); The status alone in the intent layer table, the playground for QA, and a badge that reads "Tests passed" (#458); What a prototype still owes a developer (#459); The shapes a flow comes in, and what each one owes (#455); Theme editor: screens side by side, one number field, the system's colours, and a reset that asks (#461); Layout faults in Figma, the construction check on a pull request, and the skill file checked (#462). The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `75495d613dc6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 73d8a855` `rms-design-system-engine.md 0f804311`

| Haiku, engine 7050066 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 95k | 100k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 95k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-merge-branch-main-of-https-2`.

## 2026-11: A description a designer wrote is put to the person, with both texts (continuous evaluation)

What changed since the entry below (engine 0ebb6b5): Two severities for the construction check, and the same as data (#452); What each token and component is for, written into Figma's descriptions; A token the code changed first, written back to Figma's variables; Each component's spec, drawn in Figma beside its component set; A prototype is the journey, not a screen (#454); Figma's descriptions say where to use each token and component, for an agent reading the file; A description a designer wrote is put to the person, with both texts. The guide changed in `reference/usage.md`.

Guide set measured: `c1931224056b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 561ed94d` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 93d478bc` `rms-design-system-engine.md 0f804311`

| Haiku, engine d20790c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.056 |
| Input a run | 96k | 95k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 96k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-a-description-a-designer-wrote`.
## 2026-11: Layout faults, construction check annotations and the skill file (continuous evaluation)

What changed since the entry below (engine 0ebb6b5): The Figma review's findings on the Tasks page: each rule a component breaks, a task on that component; The construction check for CI: errors and warnings, JSON and annotations, a ready-made Action; the skill files checked as skills; Take the Figma rules out of the task list: each component's Rules area does it; Layout faults in Figma: text over text or an icon, a part cut off or spilling out, each with its layer and variant; Two severities for the construction check, and the same as data (#452); Layout faults read on a real library: a layer placed on purpose, a group's layers and a cover crop are never faults; A prototype is the journey, not a screen (#454). The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `922e1168e4d2` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 9c8bc819` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3106b2be` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 3e7fe882` `rms-design-system-engine.md 0f804311`

**The agent changed.** The runs of this evaluation did not all have the same bundled skills: a change in the results may come from them, not from the guide.

| Haiku, engine 3f231b9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 96k | 100k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 96k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-layout-faults`.

## 2026-11: Merge branch 'main' of https://github.com/rafaelmatosdasilva/rms-design-system-engine into code/content-and-ci (continuous evaluation)

What changed since the entry below (engine fd52a2f): Pages and flows: orientation, more than one way, a flow walked; media fixtures; forced colours apart from AA (#448); Figma's anatomy held against the code's, part by part (#450). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `b7ad4c3ae35c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 561ed94d` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md ba307afa` `rms-design-system-engine.md 0f804311`

| Haiku, engine 0ebb6b5 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 102k | 96k |
| Turns a run | 3.7 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 102k, in 3.5 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-merge-branch-main-of-https`.

## 2026-11: Two severities for the construction check, and the same as data (continuous evaluation)

What changed since the entry below (engine dc9f336): The theme editor previews a specimen of the system's own components, checked so nothing is invented (#443); The code's words read as Figma's are, and the team's own linters read as decided rules (#445); The composition path measured at more runs, on a model above Haiku (#444); Several directions for one request, each one the system's own (#447); Two severities for the construction check, and the same as data. The guide changed in `cookbook/ci-and-hooks.md`, `reference/usage.md`.

Guide set measured: `73b77d0f8fbd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 561ed94d` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 500b0a04` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md bdb4e265` `rms-design-system-engine.md 0f804311`

| Haiku, engine fd52a2f | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 97k | 102k |
| Turns a run | 3.6 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 97k, in 3.7 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-two-severities-for-the-construction`.
## 2026-11: Figma's anatomy held against the code's, on the latest main (continuous evaluation)

What changed since the entry below (engine 922ee07): The theme editor previews a specimen of the system's own components, checked so nothing is invented (#443); The code's words read as Figma's are, and the team's own linters read as decided rules (#445); The composition path measured at more runs, on a model above Haiku (#444); Several directions for one request, each one the system's own (#447); Pages and flows: orientation, more than one way, a flow walked; media fixtures; forced colours apart from AA (#448). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `7224292f915b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md ef5260d7` `rms-design-system-engine.md 0f804311`

| Haiku, engine 0029a14 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 95k | 101k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 95k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-merge-origin-main-into-parity`.

## 2026-11: Figma's anatomy held against the code's (continuous evaluation)

What changed since the entry below (engine bd8cd70): The code's construction rules, read as deeply as Figma's; Each component's way of writing a state, said with its example; The code grammar's test makes its folder through tempDir; The code's rules read text styles, Sass and styles written in JavaScript; A score for the code's health, the way the Figma library has one; Classes nothing styles, styles nothing uses, and Sass comments that swallowed a file; System health says only what the token layer does; A class name goes into a regular expression escaped whole; The nothing-matches test finds its own empty combination; The Rules cards keep the ring and the areas alone; The code's anatomy says where each part, its wrap and its sizing are written, for holding it against Figma's; The anatomy test reads where the wrap is written; The code read as it is written: text styles, Sass, classes nothing styles, and a score (#442); Each Figma part read in the code, and four checks of a component's words (#440); Figma's anatomy held against the code's: a part shown on one side only, text by hand, corners, shadow layers, wrap; Figma's anatomy against the code's runs with no contract and no browser, and reads in plain words, a part's own lines too. The guide changed in `reference/usage.md`.

Guide set measured: `ce3a2b5a8cf6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 500b0a04` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 89a6b797` `rms-design-system-engine.md 0f804311`

| Haiku, engine 922ee07 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 98k | 95k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 98k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-figma-s-anatomy-against-the`.
## 2026-11: Pages and flows: orientation, more than one way, a flow walked; media fixtures; forced colours apart from AA (continuous evaluation)

Measured on the merge of main into the batch (engine df790fa), so the guide set recorded is the one that ships. What changed since the entry below (engine dc9f336): Pages and flows: orientation, more than one way, a flow walked; media fixtures; forced colours apart from AA; The theme editor previews a specimen of the system's own components, checked so nothing is invented (#443); Measured: 79/79, no rule broken; the high-contrast edge case scoped to its controls; The code's words read as Figma's are, and the team's own linters read as decided rules (#445); The composition path measured at more runs, on a model above Haiku (#444); Several directions for one request, each one the system's own (#447). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `65a79aaf869d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 206ac2f0` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md f43bf9be` `rms-design-system-engine.md 0f804311`

| Haiku, engine df790fa | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 97k | 99k |
| Turns a run | 3.6 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 97k, in 3.5 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-merge-main-the-batch-is`.

## 2026-11: The code's words read as Figma's are, and the team's own linters read as decided rules (continuous evaluation)

What changed since the entry below (engine bd8cd70): The code's construction rules, read as deeply as Figma's; Each component's way of writing a state, said with its example; The code grammar's test makes its folder through tempDir; The code's rules read text styles, Sass and styles written in JavaScript; A score for the code's health, the way the Figma library has one; Classes nothing styles, styles nothing uses, and Sass comments that swallowed a file; System health says only what the token layer does; A class name goes into a regular expression escaped whole; The nothing-matches test finds its own empty combination; The Rules cards keep the ring and the areas alone; The code's words read as Figma's are, and the team's own linters read as decided rules; The code read as it is written: text styles, Sass, classes nothing styles, and a score (#442); Each Figma part read in the code, and four checks of a component's words (#440). The guide changed in `reference/usage.md`.

Guide set measured: `765510483274` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 500b0a04` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 5239a735` `rms-design-system-engine.md 0f804311`

| Haiku, engine dc9f336 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 98k | 97k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 98k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-12-merge-origin-main-into-code`.

## 2026-11: Each Figma part read in the code, and four checks of a component's words, on the code's construction rules (continuous evaluation)

What changed since the entry below (engine 106e4e9): RMS DS on every guide without a logo, source cards on one row, one ring size (#439); The code's construction rules, read as deeply as Figma's (#441). The guide changed in `cookbook/ask-the-system.md`, `reference/usage.md`.

Guide set measured: `8d7106a1130b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 500b0a04` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 7735237d` `rms-design-system-engine.md 0f804311`

| Haiku, engine bd8cd70 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.057 |
| Input a run | 99k | 98k |
| Turns a run | 3.5 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 99k, in 3.5 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-merge-origin-main-into-figma-2`.

## 2026-11: Each Figma part read in the code, and four checks of a component's words (continuous evaluation)

What changed since the entry below (engine 46ed658): A component's examples reach its Documentation and the agents, a draft to review (#437); The theme editor in every style guide: new themes of the system, made over a live screen (#438); Each Figma part paired by its layer id or the component it is, its text held to its text style; four content checks from the file's uses. The guide changed in `reference/usage.md`.

Guide set measured: `32c3e0bd8ccf` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 500b0a04` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md f8e06e9e` `rms-design-system-engine.md 0f804311`

| Haiku, engine 106e4e9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 58/58 | 79/79 |
| Mean cost a run | 0.050 | 0.058 |
| Input a run | 76k | 99k |
| Turns a run | 2.8 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 76k, in 3.5 turns against 2.8. no task changed state; 9 runs moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (27k to 28k): the turns moved, 2.8 to 3.5, and nothing a run reads grew - most in `new-ui-saved` 14.0 to 11.4, `refresh-no-figma` 1.0 to 2.3. Records: `records/2026-11-11-merge-origin-main-into-figma`.

## 2026-11: The code grammar's test makes its folder through tempDir (continuous evaluation)

What changed since engine db66ce8 (this run was measured before the entry below merged, so it does not include it): A component's examples reach its Documentation and the agents, a draft to review (#437); The code's construction rules, read as deeply as Figma's; Each component's way of writing a state, said with its example; The code grammar's test makes its folder through tempDir. The guide changed in `cookbook/ask-the-system.md`, `reference/usage.md`.

Guide set measured: `e76542030d26` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md e614b632` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a3bfe5b` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md cce5cafc` `rms-design-system-engine.md 0f804311`

| Haiku, engine 8f8f3b6 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 94k | 100k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 94k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-the-code-grammar-s-test`.
## 2026-11: The theme editor in every style guide: new themes of the system, made over a live screen (continuous evaluation)

What changed since the entry below (engine 0e03ff5): styleguide.themes added to reference/config.md (the theme editor's folder). 58 of the 72 runs measured, all passed; the weekly usage limit stopped the other 14 (the new-ui-saved runs at 10 among them), measured with --resume after it resets. The guide changed in `reference/config.md`.

Guide set measured: `14fe864c39de` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 500b0a04` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 36dd52a2` `rms-design-system-engine.md 0f804311`

| Haiku, engine 46ed658 | Entry below | This version |
|---|---|---|
| The 20 guide tasks (`audit-chip` at 3 runs, `audit-all` at 3 runs, `first-setup` at 3 runs, `guidelines-link` at 3 runs, `fix-chip-height` at 3 runs, `accept-radius` at 3 runs, `toggle-note` at 3 runs, `visual-howto` at 3 runs, `fix-first` at 3 runs, `disabled-hover` at 3 runs, `accept-radius-pt` at 3 runs, `props-question` at 3 runs, `new-ui-saved` at 3 runs, `figma-roles` at 3 runs, `figma-build-like` at 3 runs, `figma-add-option` at 3 runs, `figma-remove-option` at 3 runs, `audit-then-accept` at 3 runs, `no-cli-on-path` at 3 runs) | 79/79 | 58/58 |
| Mean cost a run | 0.058 | 0.050 |
| Input a run | 100k | 76k |
| Turns a run | 3.6 | 2.8 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 100k, in 2.8 turns against 3.6. no task changed state; 9 runs moved inside tasks that pass sometimes, which is noise, not a difference. Input moved but input a turn held (28k to 27k): the turns moved, 3.6 to 2.8, and nothing a run reads grew - most in `new-ui-saved` 11.7 to 14.0, `refresh-no-figma` 2.3 to 1.0, `first-setup` 3.7 to 4.3. Records: `records/2026-11-11-the-theme-editor-in-every-style-guide`.
## 2026-11: Merge branch 'main' of https://github.com/rafaelmatosdasilva/rms-design-system-engine into styleguide/source-cards-one-row (continuous evaluation)

What changed since the entry below (engine db66ce8): A component's examples reach its Documentation and the agents, a draft to review (#437); RMS DS on every guide without a logo, source cards on one row, one ring size. The guide changed in `reference/config.md`.

Guide set measured: `2e2365578901` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a5d36e63` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md a95aa373` `rms-design-system-engine.md 0f804311`

| Haiku, engine 047ba3c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 94k | 102k |
| Turns a run | 3.4 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 94k, in 3.7 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-merge-branch-main-of-https-2`.

## 2026-11: A component's examples are read, with main merged in (continuous evaluation)

What changed since the entry below (engine 531ed97): Main merged in: the reference names a component's examples, with main's History and source-card changes. The guide changed in `reference/usage.md`.

Guide set measured: `3d6eb4ec48e3` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a3bfe5b` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md a95aa373` `rms-design-system-engine.md 0f804311`

| Haiku, engine db66ce8 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.056 |
| Input a run | 97k | 94k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 94k a run against 97k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-merge-branch-main-of-https`.

## 2026-11: A component's examples are read with its guidance (continuous evaluation)

What changed since the entry below (engine 9f794e9): The reference names guidance.examples among a component's guidance, a draft to review. The guide changed in `reference/usage.md`.

Guide set measured: `1c5516e17a89` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a3bfe5b` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 3a2fe687` `rms-design-system-engine.md 0f804311`

| Haiku, engine 531ed97 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.056 |
| Input a run | 94k | 97k |
| Turns a run | 3.4 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 94k, in 3.5 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-a-component-s-examples-feed`.

## 2026-11: A contract change is named by its store's commit, as the intent layer's are (continuous evaluation)

What changed since the entry below (engine 9f794e9): The style guide says one number, reads as text, and sorts every table (#434); A person behind every change on History, never the engine; A contract change is named by its store's commit, as the intent layer's are. The guide changed in `reference/usage.md`.

Guide set measured: `b31884b37f84` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a3bfe5b` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 36dd52a2` `rms-design-system-engine.md 0f804311`

| Haiku, engine 0e03ff5 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.058 |
| Input a run | 94k | 100k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 94k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-a-contract-change-is-named`.

## 2026-11: History: a contract change is done by the engine, under Contracts (continuous evaluation)

What changed since the entry below (engine f815a8a): A card per source on Rules and Documentation, pattern and flow contracts, contract changes in History (#433); An invented name in the wordmark's example, never a real system's; History: a contract change is done by the engine, under Contracts. The guide changed in `reference/usage.md`.

Guide set measured: `159d1268ae06` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a3bfe5b` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 66e0e4b8` `rms-design-system-engine.md 0f804311`

| Haiku, engine 9f794e9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.056 |
| Input a run | 97k | 94k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 94k a run against 97k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-history-a-contract-change-is`.

## 2026-11: The style guide says one number, reads as text, and sorts every table (continuous evaluation)

What changed since the entry below (engine b5e80f5): Advice for the Figma file, and controls known by their states (#428); Comments left in Figma, and four of the library's own conventions (#429); Each release says what a person has to do (#420); Bump node-forge (#430); actions: bump the actions group across 1 directory with 3 updates (#381); The page says what it checks, and says it the same way twice (#431); Accessibility says it checks the designs too (#432); One row a component, however deep its parts sit; The style guide says one number, reads as text, and sorts every table. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `fdeef399513e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 0a3bfe5b` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 3657dbe9` `rms-design-system-engine.md 0f804311`

| Haiku, engine f815a8a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.055 | 0.056 |
| Input a run | 92k | 97k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 92k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-the-style-guide-says-one`.
## 2026-11: A card per source on Rules and Documentation, and pattern contracts (continuous evaluation)

What changed since the entry below (engine b5e80f5): The reference describes the Rules and Documentation cards per source, the pattern and flow contracts, and the Contracts filter in History. The guide changed in `reference/usage.md`.

Guide set measured: `ef600c3af241` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 50538fd2` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md e0b483fa` `rms-design-system-engine.md 0f804311`

| Haiku, engine 2a3366a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.055 | 0.056 |
| Input a run | 92k | 96k |
| Turns a run | 3.3 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 92k, in 3.4 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-history-tests-know-the-contracts`.

## 2026-11: Comments left in Figma, and four of the library's own conventions (continuous evaluation)

What changed since the entry below (engine a577057): Figma's version history: the file's pages, and its rate limit (#427); Advice for the Figma file, and controls known by their states; A text layer Figma names after its words is no name of its own; A field's name gives way to the code only where the code holds a button and the name says no input outright; Comments left in Figma, and four of the library's own conventions. The guide changed in `reference/usage.md`.

Guide set measured: `bf6f6e91665a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 50538fd2` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b9a0ef09` `rms-design-system-engine.md 0f804311`

| Haiku, engine b5e80f5 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.055 |
| Input a run | 103k | 92k |
| Turns a run | 3.6 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 103k, in 3.3 turns against 3.6. no task changed state, and no run moved: the same result. Input moved but input a turn held (28k to 28k): the turns moved, 3.6 to 3.3, and nothing a run reads grew - most in `new-ui-saved` 12.2 to 10.0, `refresh-no-figma` 2.0 to 1.0, `disabled-hover` 2.0 to 2.7. Records: `records/2026-11-11-comments-left-in-figma-and`.

## 2026-11: A field's name gives way to the code only where the code holds a button and the name says no input outright (continuous evaluation)

What changed since the entry below (engine 95fea56): Advice for the Figma file, and controls known by their states; A text layer Figma names after its words is no name of its own; A field's name gives way to the code only where the code holds a button and the name says no input outright. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `02dea300e54e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83da9d0c` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 50538fd2` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md d24c496f` `rms-design-system-engine.md 0f804311`

| Haiku, engine a577057 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.059 |
| Input a run | 102k | 103k |
| Turns a run | 3.6 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 102k, in 3.6 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-a-field-s-name-gives`.

## 2026-11: Figma's version history: the file's pages, and its rate limit waited out or said (continuous evaluation)

What changed since the entry below (engine 9dd7442): What each check actually is, and where it can be gone around (#423); Building blocks checked, controls known by more than their name, rows placed by hand, and a control's edge (#424); Empty frames, and Figma's own version history (#425); A version covers 25 commits (#426); Figma's version history: the file's pages, and its rate limit waited out or said. The guide changed in `reference/usage.md`.

Guide set measured: `ef6bb689461e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9222b0bd` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d2f30dfe` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md d24c496f` `rms-design-system-engine.md 0f804311`

| Haiku, engine 95fea56 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.059 |
| Input a run | 100k | 102k |
| Turns a run | 3.6 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 100k, in 3.6 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-figma-s-version-history-the`.

## 2026-11: Empty frames, and Figma's own version history (continuous evaluation)

What changed since the entry below (engine 84cc359): Empty frames, and Figma's own version history. The guide changed in `cookbook/full-audit.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `ee645de22dca` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 120f4b75` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9222b0bd` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d2f30dfe` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b22bec7e` `rms-design-system-engine.md 0f804311`

| Haiku, engine 9dd7442 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 96k | 100k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 96k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-empty-frames-and-figma-s`.

## 2026-11: Building blocks checked, controls known by more than their name, rows placed by hand, and a control's edge (continuous evaluation)

What changed since the entry below (engine 40b1d33): Every refusal names the permission it lacks (#421); Reading order on each component, and the file check counts only what Figma draws (#422); Building blocks checked, controls known by more than their name, rows placed by hand, and a control's edge. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `f62be0903f7e` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 33217c48` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 9222b0bd` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md ebee5c9c` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 56d11749` `rms-design-system-engine.md 0f804311`

| Haiku, engine 84cc359 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.057 |
| Input a run | 98k | 96k |
| Turns a run | 3.4 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 98k, in 3.4 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-building-blocks-checked-controls-known`.

## 2026-11: Reading order, and only what Figma draws (continuous evaluation)

What changed since the entry below (engine fe7e963): Q60 reading order in Figma and code; the file check skips hidden layers no property shows, a mask's paint and padding outside auto layout. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `f9d134522e4c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 33217c48` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 58e34847` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md bd2e771f` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 56d11749` `rms-design-system-engine.md 0f804311`

| Haiku, engine 40b1d33 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 99k | 98k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 99k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-the-file-check-counts-only`.

## 2026-11: The Figma file read as Figma draws it (continuous evaluation)

What changed since the entry below (engine 53c56b9): E85 E88 E89 E91: layer names from the skeleton, a boolean operation's shapes left out, a backdrop inside the layer before, type-first controls. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `06bf7a264ecc` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 2b3decb5` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md b788efcb` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md e4317c9e` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b7b3c8c4` `rms-design-system-engine.md 0f804311`

| Haiku, engine fe7e963 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 101k | 99k |
| Turns a run | 3.5 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 101k, in 3.5 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-the-figma-file-read-as`.
## 2026-11: A difference names its part (continuous evaluation)

What changed since the entry below (engine 69b68f8): Each paired part measured on its own element and compared with the Figma frame of its name; a difference names the part and its line. The guide changed in `reference/usage.md`.

Guide set measured: `f95af585ff00` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 27caf132` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 56d11749` `rms-design-system-engine.md 0f804311`

| Haiku, engine ddb715b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.059 |
| Input a run | 97k | 103k |
| Turns a run | 3.5 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 97k, in 3.7 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-a-difference-names-the-part`.

## 2026-11: Each Figma part paired with its class (continuous evaluation)

What changed since the entry below (engine 53c56b9): Each part a person named in Figma paired with the class the component's own file puts on it, in the contract's anatomy. The guide changed in `reference/usage.md`.

Guide set measured: `77ac01690e32` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 27caf132` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 44961b11` `rms-design-system-engine.md 0f804311`

| Haiku, engine 69b68f8 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 101k | 97k |
| Turns a run | 3.5 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 101k, in 3.5 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-merge-branch-figma-parity-13`.

## 2026-11: Library health, unused components, a steady release test (continuous evaluation)

What changed since the entry below (engine 6889d8a): A batch of three: the Figma library's health score on the Rules page, a component no product uses, and the release test held under load. The guide changed in `reference/usage.md`.

Guide set measured: `4469ac963f36` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 27caf132` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b7b3c8c4` `rms-design-system-engine.md 0f804311`

| Haiku, engine 53c56b9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.055 | 0.058 |
| Input a run | 92k | 101k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 92k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-11-the-figma-library-s-health`.

## 2026-11: A parent that cancels a nested state (continuous evaluation)

What changed since the entry below (engine cdab86a): Gate 12 catches a parent rule that wins over a nested component's hover, press or focus. The guide changed in `cookbook/full-audit.md`.

Guide set measured: `e1511388c4f0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 27caf132` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 385ac8c7` `rms-design-system-engine.md 0f804311`

| Haiku, engine 6889d8a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.055 |
| Input a run | 97k | 92k |
| Turns a run | 3.5 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 97k, in 3.3 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-merge-branch-capture-waits-into`.

## 2026-11: A check that waits on Figma says so (continuous evaluation)

What changed since the entry below (engine da5d214): The checks that read what the last Figma capture does not keep are said, on the Rules page and in the rules' summary, with the request to refresh Figma. The guide changed in `reference/usage.md`.

Guide set measured: `1f47b42fb1eb` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 385ac8c7` `rms-design-system-engine.md 0f804311`

| Haiku, engine cdab86a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 103k | 97k |
| Turns a run | 3.7 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 103k, in 3.5 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-merge-branch-cursor-codex-guard`.
## 2026-11: A preview to review a code prototype in (continuous evaluation)

What changed since the entry below (engine da5d214): The prototype route serves the page it checked, with each gap drawn where it sits (--preview). Measured a third time: reference/usage.md was changed again by #410, so the merged file is a version no entry had measured. The guide changed in `reference/usage.md`.

Guide set measured: `ea21117fe1e4` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 681f5b55` `rms-design-system-engine.md 0f804311`

**The agent changed.** These runs went through the Agent SDK where the runs before went through the command line, so their versions (2.1.318, 2.1.301) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.318 → 2.1.301; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine c53102b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.037 |
| Input a run | 103k | 83k |
| Turns a run | 3.7 | 3.8 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 103k, in 3.8 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-a-preview-to-review-a-code-3`.

## 2026-11: The engine in Cursor and Codex (continuous evaluation)

What changed since the entry below (engine a4781c9): The guard as Cursor's and Codex's own hooks, and the guide in AGENTS.md routing each request first. The guide changed in `reference/usage.md`.

Guide set measured: `6148d2e72dcf` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 5a0a4bdd` `rms-design-system-engine.md 0f804311`

| Haiku, engine da5d214 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.058 |
| Input a run | 101k | 103k |
| Turns a run | 3.6 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 101k, in 3.7 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-merge-branch-figma-batch-12`.
## 2026-11: A preview to review a code prototype in (continuous evaluation)

What changed since the entry below (engine a4781c9): The prototype route serves the page it checked, with each gap drawn where it sits (--preview). Measured again on the merged guide: reference/usage.md was changed by #404, #408 and #409 as well. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `8acd2ee91718` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 87703425` `rms-design-system-engine.md 0f804311`

**The agent changed.** These runs went through the Agent SDK where the runs before went through the command line, so their versions (2.1.318, 2.1.301) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.318 → 2.1.301; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 253ac2c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.040 |
| Input a run | 101k | 96k |
| Turns a run | 3.6 | 4.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 101k, in 4.2 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-a-preview-to-review-a-code-2`.

## 2026-11: Annotations read by family (continuous evaluation)

What changed since the entry below (engine 1cd3159): A batch of one: the designer's own Figma annotations kept by category and read by family. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `01132e9bf9ae` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 5ec81050` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md aabb6431` `rms-design-system-engine.md 0f804311`

| Haiku, engine a4781c9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.057 |
| Input a run | 98k | 101k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 98k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-merge-branch-figma-batch-11`.

## 2026-11: Variant order, a family's fill, nested within reach (continuous evaluation)

What changed since the entry below (engine 55ecf78): A batch of three: variant order in token names, how a family binds its fill, and a nested component's properties within the parent's panel. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `e19255fde5d2` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 83235a29` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 1476905e` `rms-design-system-engine.md 0f804311`

| Haiku, engine 1cd3159 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.057 |
| Input a run | 99k | 98k |
| Turns a run | 3.6 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 99k, in 3.5 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-variant-order-a-family-s`.

## 2026-11: The size scale, and property before state (continuous evaluation)

What changed since the entry below (engine db1b452): A batch of three: the minimum height and the icon size at each size, and what a colour is for before its state in a token name. The guide changed in `reference/usage.md`.

Guide set measured: `b6e4841c0844` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md c22d3a04` `rms-design-system-engine.md 0f804311`

| Haiku, engine 55ecf78 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.058 |
| Input a run | 96k | 99k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 96k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-the-library-s-size-scale`.

## 2026-11: A preview to review a code prototype in (continuous evaluation)

What changed since the entry below (engine db1b452): The prototype route serves the page it checked, with each gap drawn where it sits (--preview). The guide changed in reference/usage.md.

Guide set measured: `ca887847caa5` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b3224193` `rms-design-system-engine.md 0f804311`

**The agent changed.** These runs went through the Agent SDK where the runs before went through the command line, so their versions (2.1.318, 2.1.301) are not one numbering and neither is a step from the other, and the agent's command line bundles other skills than in the runs before (2.1.318 → 2.1.301; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine ecdb31c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.036 |
| Input a run | 96k | 77k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 77k a run against 96k, in 3.6 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-a-preview-to-review-a-code`.

## 2026-11: Icons with labels, unused components, option twins (continuous evaluation)

What changed since the entry below (engine 121e1e0): A batch of three: the icon size that goes with a label's text style, components nothing uses, and a component that repeats another's option. The guide changed in `reference/usage.md`.

Guide set measured: `cf5c7a34cf18` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md b59d8ada` `rms-design-system-engine.md 0f804311`

| Haiku, engine db1b452 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.055 | 0.056 |
| Input a run | 91k | 96k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 91k, in 3.5 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-the-icon-that-goes-with`.

## 2026-11: Size steps, parts shown, what a property changes (continuous evaluation)

What changed since the entry below (engine 72fa6b3): A batch of three, among a family's like-built members: padding and gap at each size, how each part is shown, what a property changes. The guide changed in `reference/usage.md`.

Guide set measured: `fed95eba2065` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 8e252f24` `rms-design-system-engine.md 0f804311`

| Haiku, engine 121e1e0 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.055 |
| Input a run | 93k | 91k |
| Turns a run | 3.4 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 91k a run against 93k, in 3.3 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-10-merge-branch-figma-batch-7`.

## 2026-11: Category words, a family's limits, how a hover shows (continuous evaluation)

What changed since the entry below (engine ecf6b4b): A batch of three: where a category word sits in a token name, a like-built family's minimum and maximum, and how a hover or press shows. The guide changed in `reference/usage.md`.

Guide set measured: `a959bc33d667` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 743bf48e` `rms-design-system-engine.md 0f804311`

| Haiku, engine 72fa6b3 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.056 |
| Input a run | 100k | 93k |
| Turns a run | 3.5 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 100k, in 3.4 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-a-system-with-no-layers`.

## 2026-11: A family aligned, filled and padded alike (continuous evaluation)

What changed since the entry below (engine 93c09f2): A batch of three, among a family's members built from the same parts: content aligned alike, the same part filling the frame, the same padding at one size. The guide changed in `reference/usage.md`.

Guide set measured: `3ad2173d0921` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md c3adb1dc` `rms-design-system-engine.md 0f804311`

| Haiku, engine ecf6b4b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.059 |
| Input a run | 101k | 100k |
| Turns a run | 3.6 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 101k, in 3.5 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-a-family-aligned-filled-and`.

## 2026-11: Shadows, slots and the gap between parts (continuous evaluation)

What changed since the entry below (engine 5e50605): A batch of three: how a shadow changes between variants, a slot or a swap for one kind of content, and the gap between two parts. The guide changed in `reference/usage.md`.

Guide set measured: `283b0d3ec917` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md c5fe3d20` `rms-design-system-engine.md 0f804311`

| Haiku, engine 93c09f2 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 79/79 |
| Mean cost a run | 0.057 | 0.059 |
| Input a run | 98k | 101k |
| Turns a run | 3.5 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 98k, in 3.6 turns against 3.5. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-09-how-a-shadow-changes-a`.

## 2026-11: What the file's own examples say (continuous evaluation)

What changed since the entry below (engine 81cedad): A batch of three: preferred components on swaps and slots, a default its uses take, and the case of a component's words. The guide changed in `reference/usage.md`.

Guide set measured: `a3e2483b1dd5` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 0e3eac9a` `rms-design-system-engine.md 0f804311`

| Haiku, engine 5e50605 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 78/79 |
| Mean cost a run | 0.056 | 0.057 |
| Input a run | 93k | 98k |
| Turns a run | 3.3 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed, fewer passes than the entry below. Failed: new-ui-saved #8: adds the confirmation, or says the system has no green for it. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-09-what-the-file-s-own`.

## 2026-11: Opacity, borders, corners and text styles (continuous evaluation)

What changed since the entry below (engine a1156ad): A batch of three: opacity and borders kept beside the trees; corners, opacity and border weights on variables and borders on one side; text styles described and used. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `87ada103a762` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 0faed5ac` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 55cf48d1` `rms-design-system-engine.md 0f804311`

| Haiku, engine 81cedad | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.056 |
| Input a run | 105k | 93k |
| Turns a run | 3.7 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 105k, in 3.3 turns against 3.7. no task changed state, and no run moved: the same result. Input moved but input a turn held (28k to 28k): the turns moved, 3.7 to 3.3, and nothing a run reads grew - most in `new-ui-saved` 13.1 to 10.4, `first-setup` 5.0 to 4.3, `forbidden-green` 2.7 to 2.0. Records: `records/2026-11-09-opacity-borders-and-corners-and`.

## 2026-11: How parts go together, and the token-name grammar (continuous evaluation)

What changed since the entry below (engine cf6545c): A batch of three: one name for a part, parts in their family order, what a family holds; where a state sits in a token name, values on the scale, a colour for what sits on a surface. The guide changed in `reference/usage.md`.

Guide set measured: `43446f3ba0c8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 105bdaf6` `rms-design-system-engine.md 0f804311`

| Haiku, engine a1156ad | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.055 | 0.058 |
| Input a run | 87k | 105k |
| Turns a run | 3.2 | 3.7 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 87k, in 3.7 turns against 3.2. no task changed state, and no run moved: the same result. Input moved but input a turn held (27k to 28k): the turns moved, 3.2 to 3.7, and nothing a run reads grew - most in `new-ui-saved` 9.5 to 13.1, `first-setup` 3.7 to 5.0, `forbidden-green` 2.0 to 2.7. Records: `records/2026-11-09-how-parts-go-together-and`.

## 2026-11: What an agent reads, twins and declared tiers (continuous evaluation)

What changed since the entry below (engine 19fa4c9): A batch of three: a property's name says which layer it drives, no two components built and given alike, and the declared tiers on the Rules page. The guide changed in `reference/usage.md`.

Guide set measured: `9005db5499d0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 49bf436d` `rms-design-system-engine.md 0f804311`

| Haiku, engine cf6545c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.055 | 0.055 |
| Input a run | 91k | 87k |
| Turns a run | 3.3 | 3.2 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 87k a run against 91k, in 3.2 turns against 3.3. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-what-an-agent-reads-of`.

## 2026-11: A family built alike (continuous evaluation)

What changed since the entry below (engine f5dcf56): Seven comparisons of a family's components: the variant grid, an axis's options and default, property order, sizing, states and text fit; measured on top of the binding rules. The guide changed in `reference/usage.md`.

Guide set measured: `11fc6aae9e0b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md ce904061` `rms-design-system-engine.md 0f804311`

| Haiku, engine 19fa4c9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.055 |
| Input a run | 98k | 91k |
| Turns a run | 3.5 | 3.3 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 91k a run against 98k, in 3.3 turns against 3.5. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-merge-remote-tracking-branch-origin`.

## 2026-11: What a component binds, with the name grammar (continuous evaluation)

What changed since the entry below (engine 314bd2d): The four binding rules held against the token layers, measured together with the grammar of token names (#379). The guide changed in `reference/usage.md`.

Guide set measured: `38141bb63421` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 6bca52ce` `rms-design-system-engine.md 0f804311`

| Haiku, engine f5dcf56 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.057 |
| Input a run | 96k | 98k |
| Turns a run | 3.4 | 3.5 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 96k, in 3.5 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-merge-main-379-into-what`.

## 2026-11: The grammar of token names (continuous evaluation)

What changed since the entry below (engine 625bf34): Five construction rules on the grammar of token names: one case, one word an idea, one scale, sizes in order, the states most interactive roles have. The guide changed in `reference/usage.md`.

Guide set measured: `3edfd947b578` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 7d60d6be` `rms-design-system-engine.md 0f804311`

| Haiku, engine 314bd2d | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.058 | 0.058 |
| Input a run | 101k | 96k |
| Turns a run | 3.6 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 101k, in 3.4 turns against 3.6. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-the-grammar-of-token-names`.

## 2026-11: How a system layers its tokens (continuous evaluation)

What changed since the entry below (engine c349c26): Three construction rules on the tokens' own layers, read from their aliases: a token that skips its layer, an alias chain longer than the system's or circular, a token named like another collection's. The guide changed in `reference/maintainers.md`, `reference/usage.md`.

Guide set measured: `8ffc52c82553` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md 75faccbb` `rms-design-system-engine.md 0f804311`

**The agent changed.** These runs went through the command line where the runs before went through a runner nothing recorded, so their versions (2.1.318, 2.1.318) are not one numbering and neither is a step from the other: a change in the results may come from them, not from the guide.

| Haiku, engine 625bf34 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.056 | 0.058 |
| Input a run | 93k | 101k |
| Turns a run | 3.4 | 3.6 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 93k, in 3.6 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-how-a-system-layers-its`.

## 2026-11: Whether a component binds the right token (continuous evaluation)

What changed since the entry below (engine 29b3718): Three construction rules on the token each layer of each variant binds: a state's own token, a component's own tokens, a text colour on a text layer. The guide changed in `reference/usage.md`.

Guide set measured: `a79e74bd9d1a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md 0eef07a0` `rms-design-system-engine.md 0f804311`

| Haiku, engine c349c26 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.057 | 0.056 |
| Input a run | 97k | 93k |
| Turns a run | 3.4 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 97k, in 3.4 turns against 3.4. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-whether-a-component-binds-the`.

## 2026-11: Every variant's bindings and how each text layer grows (continuous evaluation)

What changed since the entry below (engine 06654ad): The Figma capture keeps each layer's bindings per variant and how each text layer grows and truncates; the script carries the recipes' code without the cookbook's prose. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `4cd2a18d97eb` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md a32cd0bf` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 91486bcd` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md 2d370c1a` `rms-design-system-engine.md 0f804311`

| Haiku, engine 29b3718 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | 0.059 | 0.057 |
| Input a run | 105k | 97k |
| Turns a run | 3.7 | 3.4 |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 105k, in 3.4 turns against 3.7. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-every-variant-s-bindings-and`.

## 2026-11: What the evaluation cannot see, it does not score (continuous evaluation)

What changed since the entry below (engine 06654ad): A rescore never writes over a verdict it cannot see, and a run that never started the engine is refused rather than scored. The guide changed in reference/maintainers.md.

Guide set measured: `dd78b6ad6936` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md b820faeb` `reference/gates.md a8e75b2a` `reference/maintainers.md 1e80e5e2` `reference/personality.md 7f1584bf` `reference/usage.md d75da02a` `rms-design-system-engine.md 0f804311`

**The agent changed.** These runs went through the Agent SDK (0.3.301, bundling Claude Code 2.1.301) where the runs before went through the command line (2.1.318, bundling the `schedule` skill these do not): their versions are not one numbering and neither is a step from the other, so a change in the results may come from the agent, not from the guide. The sentence first written here read it as one numbering and called it a downgrade; the rows of this entry carry the command line's version in `cliVersion` because the harness asked the wrong program, which is fixed in this same change (`agentOf`), and each row's own `cli.version` has what actually ran.

| Haiku, engine 4c1d2ef | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.059 | $0.036 |
| Input a run | 105k | 80k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 105k. no task changed state, and no run moved: the same result. Records: `records/2026-11-09-what-the-evaluation-cannot-see`.

## 2026-11: Fix, Decide, Done; Source on both pages; an area for a page (continuous evaluation)

What changed since the entry below (engine 91d7a3f): The index page counts the components the code has (#356); Three lines say the rules they mine and the comments they already read (#357); The Rules page: one decision, a table that sorts and filters, and names that say what they mean (#358); Fix, Decide, Done; Source on both pages; an area for a page. The guide changed in `reference/usage.md`.

Guide set measured: `278df10df0e0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md b820faeb` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md d75da02a` `rms-design-system-engine.md 0f804311`

| Haiku, engine 06654ad | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.055 | $0.059 |
| Input a run | 92k | 105k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 92k. no task changed state, and no run moved: the same result. Records: `records/2026-11-08-fix-decide-done-source-on`.

## 2026-11: Side, Owned by, and the statuses read without opening a list (continuous evaluation)

What changed since the entry below (engine 9f4f851): Side, Owned by, and the statuses read without opening a list. The guide changed in `reference/usage.md`.

Guide set measured: `5b0fb9882f8b` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md b820faeb` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md da9d45f0` `rms-design-system-engine.md 0f804311`

| Haiku, engine 91d7a3f | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.057 | $0.055 |
| Input a run | 94k | 92k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 94k. no task changed state, and no run moved: the same result. Records: `records/2026-11-08-side-owned-by-and-the`.

## 2026-11: Rules and Documentation filter by any of their columns (continuous evaluation)

What changed since the entry below (engine d234ea9): The guide measured with the Rules page: 79 of 79; Rules and Documentation filter by any of their columns. The guide changed in `reference/usage.md`.

Guide set measured: `28a593ca06e0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md b820faeb` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md bc4bc256` `rms-design-system-engine.md 0f804311`

| Haiku, engine 9f4f851 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.058 | $0.057 |
| Input a run | 97k | 94k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 94k a run against 97k. no task changed state, and no run moved: the same result. Records: `records/2026-11-08-rules-and-documentation-filter-by`.

## 2026-11: The Rules page lives at #rules, and #construction still opens it (continuous evaluation)

What changed since the entry below (engine bcee1c1): Explore in five words, the commands under each feature, and a tidier root (#355); One decision on the Construction page, and heads that sort; The page is Rules, with a set square of its own; The Rules page lives at #rules, and #construction still opens it. The guide changed in `cookbook/figma-edits.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `9f4defb1f893` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md a92e2303` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md b820faeb` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md e47f0259` `rms-design-system-engine.md 0f804311`

| Haiku, engine d234ea9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.057 | $0.058 |
| Input a run | 98k | 97k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 98k. no task changed state, and no run moved: the same result. Records: `records/2026-11-08-the-rules-page-lives-at`.

## 2026-11: The triage test reads CONTRIBUTING where it moved, in .github (continuous evaluation)

What changed since the entry below (engine 7345c71): An issue is triaged from the moment it is sent (#352); The TypeScript tests find the test tools' TypeScript (#353); One Construction page for Figma and the code, in the menu (#354); Explore in five words, the commands under each feature, and a tidier root; The triage test reads CONTRIBUTING where it moved, in .github. The guide changed in `cookbook/ci-and-hooks.md`, `reference/config.md`.

Guide set measured: `177341970639` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md dc794c06` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 463524fb` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md 3f79643b` `rms-design-system-engine.md 0f804311`

| Haiku, engine bcee1c1 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.056 | $0.057 |
| Input a run | 97k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 97k. no task changed state, and no run moved: the same result. Records: `records/2026-11-08-the-triage-test-reads-contributing`.

## 2026-11: One Construction page for Figma and the code, in the menu (continuous evaluation)

What changed since the entry below (engine 614cccd): A local style guide with no git under it keeps up with the engine and the code (#348); The guide says History is one table of changes, and names intentLayer.noDrafts (#351); Update README.md (#350); One Construction page for Figma and the code, in the menu. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `e1bd76ffc0d7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 4944f4bb` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 2b6caff4` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md 3f79643b` `rms-design-system-engine.md 0f804311`

| Haiku, engine 7345c71 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 79/79 |
| Mean cost a run | $0.061 | $0.056 |
| Input a run | 107k | 97k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 107k. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/one-construction-page`.

## 2026-11: The guide says History is one table of changes, names intentLayer.noDrafts, and Figma beside the code is off unless asked (continuous evaluation)

What changed since the entry below (engine c4f386e): The features in four groups, named for what each does, and the README as their index (#346); The privacy check knows a project's people and company, and reads a pull request's names (#347); The guide says History is one table of changes, and Figma beside the code is off unless asked; The guide names intentLayer.noDrafts. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `a4a34bdb3dd0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 4944f4bb` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 4cba582f` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md 74c3fa52` `rms-design-system-engine.md 0f804311`

| Haiku, engine 614cccd | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 78/79 |
| Mean cost a run | $0.057 | $0.061 |
| Input a run | 96k | 107k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed. Failed: new-ui-saved #2: adds the confirmation, or says the system has no green for it. no task changed state, and no run moved: the same result. Records: `records/the-guide-names-intentlayer-nodrafts`.

## 2026-11: The privacy check knows a project's people and company, reads a pull request's names, and never runs on an empty list (continuous evaluation)

What changed since the entry below (engine 5eb0615): An evaluation run finds node wherever the machine keeps it (#343); Your local style guide is built again after each commit and each pull (#344); A person's name out of two comments, and refused from now on (#345); Four examples taken from a project become invented ones; The privacy check knows a project's people, and never runs on an empty list; A person is refused by name or account, and a pull request's names are read before it opens; The company a project is for is one of its names. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/gates.md`, `reference/maintainers.md`.

Guide set measured: `688d3db38bd9` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 4944f4bb` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6b287769` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md aabbcc45` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a4dfbc48` `reference/gates.md a8e75b2a` `reference/maintainers.md 082b6dd0` `reference/personality.md 7f1584bf` `reference/usage.md d54e31c9` `rms-design-system-engine.md 0f804311`

| Haiku, engine c4f386e | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 78/79 |
| Mean cost a run | $0.056 | $0.057 |
| Input a run | 96k | 96k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed. Failed: new-ui-saved #2: adds the confirmation, or says the system has no green for it. no task changed state, and no run moved: the same result. Records: `records/privacy-nets`.

## 2026-11: Your local style guide is built again after each commit and each pull (continuous evaluation)

What changed since the entry below (engine 4fa53d3): CodeQL parses every file it is given (#319); A style guide is never built from a capture that is not there (#320); No input makes the engine take exponential time (#321); A test called flaky, and it was the machine again (#322); Every Figma write records what it replaces, so it can be undone; Three escapes read differently from how they were written; Who acts: its own column everywhere it is shown, and the table reads again (#324); Each part's stage on the features page is the owner's, set by hand (#328); An unterminated script takes the rest of the file with it (#327); Every row on the style guide's History says who did it (#329); Nothing rebuilds a style guide by itself (#325); The features page reads in a breath: shorter rows, no dashes, the Status page (#330); The data gate reads the library against the file, and asks for frame geometry only when frames are listed (#332); The Status cards count what is really done, in the table's own words (#331); History is one table: a row per change, with when, its type and who did it (#333); History reads as one table of the guide: one moment's rows together, a change sent in parts as one, the table's head as every other (#334); Releases come once a week: the week's record, while installs follow main every day (#335); The accessibility check in the browser ends on a large page: what shows is asked once, and only when the page changed (#336); Page check: a gap marked on a component the page uses (#300); Status tips stay short, Figma beside the code is off unless asked, the Playground is marked Early (#337); The intent layer is never drafted what waits already, or what the team asked not to have (#338); A style guide change seen in seconds: --styleguide --quick, and --watch (#339); History names in What only the intent layer pages that document no component (#340); An intent layer change says only what happened, and History says what its plain page names are (#341); A table's head sits over its column's words (#342); Your local style guide is built again after each commit and each pull; The docs say where your local page is built again, and the guide stops saying two old things; An evaluation run finds node wherever the machine keeps it; An engine called by a path in quotes is seen as the engine. The guide changed in `cookbook/ci-and-hooks.md`, `reference/usage.md`.

Guide set measured: `bd2e4f2266f6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 4944f4bb` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a4dfbc48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md d54e31c9` `rms-design-system-engine.md 0f804311`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.301 → 2.1.318; added schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 5eb0615 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 78/79 | 78/79 |
| Mean cost a run | $0.038 | $0.056 |
| Input a run | 86k | 96k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed. Failed: new-ui-saved #2: adds the confirmation, or says the system has no green for it. no task changed state, and no run moved: the same result. Records: `records/local-style-guide-rebuilt-after-each-commit`.

## 2026-11: A round that did not publish says when the guide was last built (continuous evaluation)

What changed since the entry below (engine 98c23d4): A component's own data loads when its page opens, and the component panel takes the page's data (#274); Every finding says which part it is about (#265); The features page says what a wrong-shaped file is told where the system is code (#275); A page's review splits new text from rule changes, each item with three actions (#276); A change to the style guide's own screens keeps every accessibility result (#278); A page's review has one action per group, and one draft per section (#281); What the page's own wrapper may use, which is why agents invented (#279); What the runs taught, written down as each case closes (#282); Old drafts get a rewrite, a large guide publishes in parts, more of the guide loads when first used (#280); A page's review has its three actions under each group (#284); The fork the recipe buried: which kind of file this project writes (#277); The wrapper finding holds on a second arm, and the composition side has never been measured (#283); The same tasks, measured against a design system that belongs to somebody (#285); A watch that takes a new engine replaces itself, instead of waiting on a copy of itself (#286); A watch round never waits for ever: a stuck step or browser is stopped, and the log says where (#287); A run from the wrong folder says so, instead of blaming the token (#288); The jobs written for a team's style guide take its own branch, and a team on Jenkins gets a Jenkinsfile (#289); Two browser tests no longer depend on an idle machine (#291); An agent with no shell is told the MCP tool for each routed command, and radius finds radii (#290); Features page: Fit your team's setup is actively improving (#292); A .env is never committable in a public repository, and a test holds the rule (#293); The index names a prop as the code takes it, and .env never reaches a public repo (#294); The composition path, measured: the twelve prototype tasks on a system not built in code, and its catalog takes spacing from Figma (#295); The prototype catalog rules out a component only for the use its documentation names, and a catalog read never commits (#296); The prototype catalog never hides a component, points a request to the component it names, and hands over the pattern its words point to (#297); Page check: a page has nothing of its own (#298); Page check: a list built with .map is checked like a written one (#299); Features page: Compare Figma and code is actively improving (#301); Each WCAG criterion becomes tasks, each with the person who does it (#302); How to check by hand, and what the check was made with (#303); What signs an accessibility result is what decides it (#304); Features page: Compare Figma and code is ready to use (#305); A read the host refuses is said, never guessed at (#306); What Figma does not publish is no component of the system (#308); The token stylesheets are there, or the run says so (#307); Jenkins goes: every store gets the same job (#309); The engine's own name is never a project's (#310); A control that moves nothing, and fields written in passing (#311); A pull request's description is read before it is public (#312); A card carries the width the design gives a component (#313); The style guide is never built without the tokens it bakes in (#314); The installer ends inside Claude Code, in the folder it made (#315); The engine reads its own folder from a path with a space in it (#316); A word inside an address is no name (#317); Contributing is issues-first, with templates for the issues (#318); Nothing rebuilds a style guide by itself; A round that did not publish says when the guide was last built. The guide changed in `cookbook/first-setup.md`, `cookbook/publish-styleguide.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `8fad7f3bfef0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md bb6170bf` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md ba27e8f7` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md ebd8723a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a4dfbc48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md ac002e76` `rms-design-system-engine.md 0f804311`

| Haiku, engine 4fa53d3 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 78/79 |
| Mean cost a run | $0.037 | $0.038 |
| Input a run | 81k | 86k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 79 runs failed, fewer passes than the entry below. Failed: new-ui-saved #8: adds the confirmation, or says the system has no green for it. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-11-04-a-round-that-did-not`.

## 2026-11: The composition path, measured: the twelve prototype tasks on a system not built in code

The twelve prototype tasks run on Tidepool with only its Figma file (`--set prototype-figma`): each task's own setup, then the code system taken out, so a page there is a composition. Scored by the same scorers, with "invents nothing" now holding a composition to the system's components and the engine's layout pieces, and to no colour or size of its own.

| Haiku 5.5, 2 November 2026 | Passed | Cost |
|---|---|---|
| Claude alone (no guide, no engine; `--variant mcp --route none`) | 0 of 12 | $0.10 |
| With the skill, as first run | 19 of 24 | $0.19 |
| With the skill, catalog taking spacing from Figma | 24 of 24 | $0.19 |

**Reading.** With the skill every run wrote a composition and the engine checked it. Five failed on the first run: both profile runs left the page's padding at none, writing "the system has no spacing tokens" beside a Settings page that uses `padding/m`. The catalog had read spacing only from the code, so with no code it offered none. With the catalog taking it from Figma's variables, the same 24 runs passed. Claude alone wrote HTML with colours of its own in 11 of 12 runs, and one composition with a part of its own. See FINDINGS.md.

## 2026-11: The fork the recipe buried: which kind of file this project writes (continuous evaluation)

What changed since the entry below (engine 0191718): Style guide: the corner card's drawing sized to its box, centered and a little smaller, never over its caption (#258); Features page: Fit your team's setup is in early development (#259); A large commit GitLab's gateway turns down is sent again, and looked for longer (#261); Setup ends with a first result; a commit warns, a push refuses; accessibility caught in Figma (#260); Features page: Fit your team's setup is actively improving (#262); Each prototype carries its own evaluation, and each component shows what was built with it (#263); A write GitLab turns down says why, in GitLab's own words (#264); A file that is not a composition is told so once, not symptom by symptom (#266); The style guide's pictures are files of their own, so the page shows in a quarter of the time (#267); A component named with a note in brackets no longer stops the style guide's sweep (#268); Git hooks for a project at the top of its repository get no stray cd on macOS (#270); Releases follow what merged: started when a change is worth it, a backstop every third day (#272); Features page: Fit your team's setup is in early development (#269); A store's write can tell a CI the git host cannot reach (#271); The fork the recipe buried: which kind of file this project writes. The guide changed in `cookbook/prototype.md`.

Guide set measured: `586da3b985b6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md bb6170bf` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md f9e8c07e` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md 5dcba26d` `cookbook/publish-styleguide.md 8d37d60a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 28f54976` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 0462e399` `rms-design-system-engine.md 0f804311`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.316 → 2.1.301; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 98c23d4 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.055 | $0.037 |
| Input a run | 92k | 81k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 92k. no task changed state, and no run moved: the same result. Records: `records/2026-11-02-the-fork-the-recipe-buried`.

## 2026-11: Guide: first result after setup, git's hooks, accessibility the design owes (continuous evaluation)

What changed since the entry below (engine d0594f9): setup ends with --first-result; the hooks recipe and usage tell git's pre-commit and pre-push (--git-check: commit warns, push refuses, only for what the change uses); the Figma accessibility block and its frame on the design team's to-do page. The guide changed in `rms-design-system-engine.md`.

Guide set measured: `8ce5cd2461cf` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md bb6170bf` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md f9e8c07e` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 8d37d60a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 28f54976` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 0462e399` `rms-design-system-engine.md 0f804311`

| Haiku, engine 0191718 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.055 | $0.055 |
| Input a run | 94k | 92k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 94k. no task changed state, and no run moved: the same result. Records: `records/2026-11-02-the-main-guide-keeps-its`.

## 2026-11: Guide: first result after setup, git's hooks, accessibility the design owes (continuous evaluation)

What changed since the entry below (engine 5b6010a): setup ends with --first-result; --install-hooks writes git's pre-commit and pre-push (--git-check: commit warns, push refuses, only for what the change uses); the Figma accessibility block and its frame on the design team's to-do page. The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/figma-edits.md`, `cookbook/first-setup.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `9672661b8f35` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md bb6170bf` `cookbook/figma-edits.md 469513fc` `cookbook/first-setup.md f9e8c07e` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 8d37d60a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 28f54976` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 0462e399` `rms-design-system-engine.md be408c08`

| Haiku, engine d0594f9 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.059 | $0.055 |
| Input a run | 104k | 94k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 94k a run against 104k. no task changed state, and no run moved: the same result. Records: `records/2026-11-02-the-guide-names-git-s`.

## 2026-11: The guide tells the agent about the loop, the states a page owes, and where the patterns come from (continuous evaluation)

What changed since the entry below (engine b808d92, whose own commit was rewritten by a squash merge, so the engine
could not list the commits itself): checking a page of the system's own code crashed on every project and nothing
caught it; the whole prototype loop on one screen (`--prototype --loop`), with the number that says whether writing
the documentation moved anything; the patterns a new page is held to read from the product's own pages as well as
from the prototypes; a state the page owes comes back as not ready rather than as a note, with an honest way to say
a page needs none; and nothing committed carries a merge conflict marker. The guide changed in `reference/usage.md`.

Guide set measured: `d3003a7b077a` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 61e56d8e` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 8d37d60a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a180cf9e` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 6d1284c4` `rms-design-system-engine.md 0f804311`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.301 → 2.1.310; added schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 5b6010a | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.046 | $0.059 |
| Input a run | 87k | 104k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 87k. no task changed state, and no run moved: the same result. Records: `records/2026-11-02-the-guide-tells-the-agent`.

## 2026-11: Setup's watch line: CI's reason is a CI run (continuous evaluation)

What changed since the entry below (engine 679dd24): The watch builds only what a change feeds, and publishes the page only when it changed (#237); The privacy check refuses every project name hashed, with no list on the computer (#240); The accessibility check keeps its results through comment changes, says why it checks again; each run times its steps (#239); The background style-guide watch is on by default; Setup's watch line: CI's reason is a CI run. The guide changed in `cookbook/first-setup.md`, `reference/config.md`.

Guide set measured: `72865a962ca7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 61e56d8e` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 8d37d60a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md a180cf9e` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 2f7f49df` `rms-design-system-engine.md 0f804311`

| Haiku, engine b808d92 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.036 | $0.046 |
| Input a run | 83k | 87k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 87k a run against 83k. no task changed state, and no run moved: the same result. Records: `records/2026-11-02-setup-s-watch-line-ci`.

## 2026-11: The watch's install asks launchd or systemd only for a job in this computer's own folder (continuous evaluation)

What changed since the entry below (engine 879dd98): The guide names the style guide's new jobs, its template in parts and the watch (#238); The watch builds only what a change feeds, and publishes the page to the team's store only when it changed; Skill evaluation: "sign this off" says a change waits for sign-off as well as "sign-off" does; The watch's install asks launchd or systemd only for a job in this computer's own folder. The guide changed in `cookbook/publish-styleguide.md`, `reference/usage.md`.

Guide set measured: `caeae91c4714` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 8d37d60a` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8738ac48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 2f7f49df` `rms-design-system-engine.md 0f804311`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.316 → 2.1.301; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 679dd24 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.057 | $0.036 |
| Input a run | 98k | 83k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 83k a run against 98k. no task changed state, and no run moved: the same result. Records: `records/2026-11-02-the-watch-s-install-asks`.

## 2026-11: Guide: the style guide's jobs, parts and watch (continuous evaluation)

What changed since the entry below (engine 3f8cfb4): the publish recipe names the intent layer's job, the hourly run, the store's job and the watch; usage lists --watch, --watch-install, --watch-uninstall and the template's parts; personality points at the brand kit's part.

Guide set measured: `687fa729c968` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 9accc65b` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8738ac48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 7f1584bf` `reference/usage.md 40496b3b` `rms-design-system-engine.md 0f804311`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.301 → 2.1.316; added schedule): a change in the results may come from them, not from the guide.

| Haiku, engine 879dd98 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.035 | $0.057 |
| Input a run | 78k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 78k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-the-guide-names-the-style`.

## 2026-11: Build and change guides, library keys, merged with main (continuous evaluation)

What changed since the entry below (engine 5497b03): Intent changes: the engine's Data lines follow the code, and only changes made are said (#224); Props that say nothing of what they are for: flagged, with drafted descriptions to approve (#227); The guide on building and changing components in Figma, with --shared; The build and change guides: a library's variables by key (--keys); The guide names pages to write, suggested prop pairs, and where a contract's description and rules come from (#226); Measured accessibility facts no longer go missing, and the content check knows a list's item fields (#230); README: tech stack badges, each linked to its proof (#231); Tests: the commands test runs in its own home; a module at the root fails the layout test (#228); Style guide: each component's stage, intent layer changes on History, the template in parts, and a local copy that builds itself (#223); Browser test: read the contrast row after the live accessibility pass, not before (#233). The guide changed in `cookbook/build-component-figma.md`, `cookbook/change-component-figma.md`, `reference/usage.md`.

Guide set measured: `7c8cf640a3c0` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8738ac48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md a5f38d85` `rms-design-system-engine.md 0f804311`

| Haiku, engine 3f8cfb4 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.037 | $0.035 |
| Input a run | 89k | 78k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 89k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-merge-main-into-the-guide`.

## 2026-11: Skill evaluation: pages to write, suggested prop pairs, where a contract's description and rules come from; every run passed (continuous evaluation)

What changed since the entry below (engine 36f540e): Each finding names its product; the Figma build script imports a library's variables by key (#215); Intent layer: an example drafted on each page, and pages to write most used first (#216); Contracts: descriptions from the intent layer and the code, one element, no stale contracts, named products (#218); Rules agents can be held to: each intent-layer rule checked, checkable or judgment (#217); A component's own file is never counted as a use of it, whatever its name (#222); Features page: fitting your team's setup is actively improving (#220); Contracts say what a screen reader is given; suggested prop pairs asked as yes or no (#219); Features: generate components in Figma and code, where you choose (#221); The engine's modules move into lib/, so the README is the first thing on the page (#225); Usage and config reference: pages to write, suggested prop pairs, and where a contract's description and rules come from. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `f4f4c7b3f014` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8738ac48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 22915bd2` `rms-design-system-engine.md 0f804311`

| Haiku, engine 5497b03 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.036 | $0.037 |
| Input a run | 80k | 89k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 89k a run against 80k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-skill-evaluation-pages-to-write`.

## 2026-11: Build and change guides, library keys (continuous evaluation)

What changed since the entry below (engine f9ba9f3): MCP answers fit an agent with no shell; the skill says which route; accessibility guide lines (#189); Each finding names its product; the Figma build script imports a library's variables by key (#215); Intent layer: an example drafted on each page, and pages to write most used first (#216); Contracts: descriptions from the intent layer and the code, one element, no stale contracts, named products (#218); Rules agents can be held to: each intent-layer rule checked, checkable or judgment (#217); A component's own file is never counted as a use of it, whatever its name (#222); Features page: fitting your team's setup is actively improving (#220); Contracts say what a screen reader is given; suggested prop pairs asked as yes or no (#219); Features: generate components in Figma and code, where you choose (#221); The guide on building and changing components in Figma, with --shared; The build and change guides: a library's variables by key (--keys). The guide changed in `cookbook/build-component-figma.md`, `cookbook/change-component-figma.md`, `reference/usage.md`.

Guide set measured: `b36f8ae38330` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md b923a84b` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 42780d4d` `cookbook/ci-and-hooks.md 238d4309` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9b40545d` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 44db6502` `rms-design-system-engine.md 0f804311`

| Haiku, engine e1ebb2c | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.035 | $0.034 |
| Input a run | 81k | 74k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 74k a run against 81k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-the-build-and-change-guides`.

## 2026-11: Point the hooks, workflows, install, docs and tests at lib/; keep four root entries (continuous evaluation)

What changed since the entry below (engine f9ba9f3): MCP answers fit an agent with no shell; the skill says which route; accessibility guide lines (#189); Move the engine's modules into lib/; Point the hooks, workflows, install, docs and tests at lib/; keep four root entries. The guide changed in `cookbook/ci-and-hooks.md`, `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `0707c30569d6` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 597032e7` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 99e2f8b4` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md 3d4c5584` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9b40545d` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 430000a1` `rms-design-system-engine.md 0f804311`

| Haiku, engine 36f540e | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.035 | $0.036 |
| Input a run | 81k | 80k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 81k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-point-the-hooks-workflows-install`.
## 2026-11: Usage and config reference: pages to write, suggested prop pairs, and where a contract's description and rules come from (continuous evaluation)

What changed since the entry below (engine f9ba9f3): MCP answers fit an agent with no shell; the skill says which route; accessibility guide lines (#189); Each finding names its product; the Figma build script imports a library's variables by key (#215); Intent layer: an example drafted on each page, and pages to write most used first (#216); Contracts: descriptions from the intent layer and the code, one element, no stale contracts, named products (#218); Rules agents can be held to: each intent-layer rule checked, checkable or judgment (#217); A component's own file is never counted as a use of it, whatever its name (#222); Features page: fitting your team's setup is actively improving (#220); Contracts say what a screen reader is given; suggested prop pairs asked as yes or no (#219); Usage and config reference: pages to write, suggested prop pairs, and where a contract's description and rules come from. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `4c968beb392c` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 238d4309` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8738ac48` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md c44be3e7` `rms-design-system-engine.md 0f804311`

| Haiku, engine aa621b1 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.035 | $0.037 |
| Input a run | 81k | 81k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 81k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-usage-and-config-reference-pages`.

## 2026-11: Merge remote-tracking branch 'origin/main' into eval-owed-guides (continuous evaluation)

What changed since the entry below (engine 43a945b): Gaps sorted into local and shared, and a second reviewer before a change to the system is accepted (#211); A component's check asked for while one is under way waits for it, then tries every variant (#212); The guide names this week's options; two hook fixes the evaluation found (#214); Code Connect slots and swaps the documented way, no-page Adds reviewed again, local or shared on proposals, issues and one-sided components (#213). The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `324ff99426b8` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 238d4309` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 9b40545d` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 3ace8c3f` `rms-design-system-engine.md 0f804311`

| Haiku, engine f9ba9f3 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.036 | $0.035 |
| Input a run | 80k | 81k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 81k a run against 80k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-merge-remote-tracking-branch-origin`.

## 2026-11: The MCP answers and the route merged with Notion and Confluence sources (continuous evaluation)

What changed since the entry below (engine c47fda6): MCP answers fit an agent with no shell; the skill says which route; a11y guide lines; The command's name escaped whole in the MCP layer's patterns; The style guide updates by itself when the intent layer changes (#205); A model judges each Showroom screen against its brief, on request (--judge-pages) (#209); Contracts: drafts write slots and classic conditions, specs carry their Figma page, publish and validate (#210); Intent layer: Notion and Confluence as sources, decisions that go stale, Figma history from git (#208). The guide changed in `cookbook/ask-the-system.md`, `cookbook/ci-and-hooks.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `3566ea3cddad` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 238d4309` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 8ca2d7b7` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md da0e0595` `rms-design-system-engine.md 0f804311`

| Haiku, engine 43a945b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.036 | $0.036 |
| Input a run | 76k | 80k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 80k a run against 76k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-merge-origin-main-2`.

## 2026-11: The hooks: a design token the agent will add is no secret asked for; a pasted step list gets no report file (continuous evaluation)

What changed since the entry below (engine c47fda6): The style guide updates by itself when the intent layer changes (#205); A model judges each Showroom screen against its brief, on request (--judge-pages) (#209); Contracts: drafts write slots and classic conditions, specs carry their Figma page, publish and validate (#210); Intent layer: Notion and Confluence as sources, decisions that go stale, Figma history from git (#208); Gaps sorted into local and shared, and a second reviewer before a change to the system is accepted (#211); Usage and config reference: lessons, page judgment, Code Connect drafts, contract changes, owners, second review; The hooks: a design token the agent will add is no secret asked for; a pasted step list gets no report file. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `bc242ebbcafd` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 7401b55a` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md d1ece756` `rms-design-system-engine.md f85fd227`

| Haiku, engine 24cea6b | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.036 | $0.036 |
| Input a run | 76k | 79k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 79k a run against 76k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-the-hooks-a-design-token`.

## 2026-11: Confluence pages: every tag taken out until none is left (continuous evaluation)

What changed since the entry below (engine a7faa63): README: badges aligned left, and the Scorecard badge reads OpenSSF security score (#203); Components drawn from their code get deeper lists, route params and plain reasons (#197); DESIGN_SYSTEM_ENGINE_FIGMA_CLI=none: figma-cli never asked, and the commands test never reads the Figma file open on the machine (#201); The machine's TypeScript is found without npm on the PATH (#200); Nuxt test tools on glob 14 and minimatch 11, past today's two advisories (#204); Lessons: a correction becomes the strongest guard that holds it (#196); The intent layer's fixes written where it lives: GitHub, a folder, Markdown pages (#193); A brand changes values, never structure (#199); Code of conduct, governance and roles, roadmap, assurance case, and how a vulnerability report is handled (#206); Contracts: Code Connect drafts, contract changes on a merge request, and the open component specs view (#198); The live accessibility check waits for a person on a control, and never for a hidden one (#207); Intent layer: Notion and Confluence pages as sources, and GitHub Enterprise; Intent layer: decisions go stale like pages, and Figma history read from git once per commit; Confluence pages: every tag taken out until none is left. The guide changed in `cookbook/guidelines-links.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `9a27abe0db5d` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 91fe2b73` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 50fcf1fd` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 02f5f69f` `rms-design-system-engine.md f85fd227`

| Haiku, engine c47fda6 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.037 | $0.036 |
| Input a run | 82k | 76k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 76k a run against 82k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-confluence-pages-every-tag-taken`.

## 2026-11: The MCP answers and the route merged with the intent layer's fixes (continuous evaluation)

What changed since the entry below (engine a7faa63): MCP answers fit an agent with no shell; the skill says which route; a11y guide lines; The command's name escaped whole in the MCP layer's patterns; README: badges aligned left, and the Scorecard badge reads OpenSSF security score (#203); Components drawn from their code get deeper lists, route params and plain reasons (#197); DESIGN_SYSTEM_ENGINE_FIGMA_CLI=none: figma-cli never asked, and the commands test never reads the Figma file open on the machine (#201); The machine's TypeScript is found without npm on the PATH (#200); Nuxt test tools on glob 14 and minimatch 11, past today's two advisories (#204); Lessons: a correction becomes the strongest guard that holds it (#196); The intent layer's fixes written where it lives: GitHub, a folder, Markdown pages (#193). The guide changed in `cookbook/ask-the-system.md`, `cookbook/ci-and-hooks.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `92d677209989` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 238d4309` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 0d17d437` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d0992d02` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md c3957346` `rms-design-system-engine.md 0f804311`

| Haiku, engine 15a0830 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.037 | $0.035 |
| Input a run | 82k | 75k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 75k a run against 82k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-merge-origin-main`.

## 2026-11: The intent layer's fixes: docs say where they go; a branch read with no commit id is never written over (continuous evaluation)

What changed since the entry below (engine 78b2e7f): A product late on its system version is named on the Tasks list; its docs are read too (#149); Components drawn alone get the data their children and their app give them; one that cannot draw says why (#154); The intent layer read from GitHub and a project folder, and from Markdown and MDX pages (#157); Accessibility never gets worse: a merge request fails on a blocker the base branch did not have (#160); Markdown intent layer: description kept apart from rules, and the noise of a docs site left out (#163); Components drawn alone get the route, nested items and the icon folder their code reads; a raw error names the missing input (#161); Status cards show each number's trend over releases, with AI readiness (#159); Generate components in Figma reaches beta (#164); Route a generated UI to --check-ui and the last run's result to --summary (#158); Accessibility on pages and flows: the criteria that belong to a page, tried across a product's own pages (#162); Features page: each part Available, with a maturity, or Planned (#166); The Status page without its trend and without the AI readiness card (#168); Docs show only what can be used, under the features page's names (#167); A role the code cannot say is drafted for the team to review (#169); README leads with the shared knowledge layer, shows how it works, and links one page on security and data (#170); Features page: Keep AI agents on the system and Fit your team's setup are in early development (#171); A security policy, and the OpenSSF Scorecard on main and every week (#172); Workflows hardened: read-only tokens, actions pinned by commit, and CodeQL (#173); Test tools from committed lockfiles, and each release signed with its provenance (#174); How to contribute, and the workflows' actions on their Node 24 versions (#176); A page with drafts waiting still gets its other gaps drafted (#175); Test tools on their patched versions, with the one advisory that has no fix recorded and why (#177); Each release also published as a package on GitHub Packages (#178); A Figma read is sent to the team's snapshots store at once (#180); Property tests with fast-check for the value readers every comparison rests on (#179); The Nuxt advisory OSV matches through an open-ended range, recorded with why (#181); Scorecard can also be run on demand (#182); Each release also on npmjs.org, with provenance, through trusted publishing (#184); The skill evaluation runs through the Agent SDK on an API key (#185); The evaluation's API key read from a file only its owner reads (#186); A name an object inherits is no colour and no easing curve (#188); The package leaves out the release archive the workflow writes beside it (#187); README: the OpenSSF Best Practices badge in place of last commit (#183); README: the Scorecard badge, and a best-practices badge that names what it certifies (#191); Features page: by stage, in plain words, and Build with AI as one feature (#192); Style guide: a Templates page, and the page checked like a product (#194); Intent layer: pages to review again, who decides, evidence first (#195); The intent layer's fixes written where it lives: a GitHub repository, a folder, Markdown pages; The intent layer's fixes: docs say where they go; a branch read with no commit id is never written over. The guide changed in `reference/usage.md`.

Guide set measured: `49788f3322b7` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 0d17d437` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 53e38764` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md ad58501c` `rms-design-system-engine.md f85fd227`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.178 → 2.1.301; added dataviz, design, doctor, plugin-authoring, workflow-authoring; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine a7faa63 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.059 | $0.037 |
| Input a run | 108k | 82k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 82k a run against 108k. no task changed state, and no run moved: the same result. Records: `records/2026-11-01-the-intent-layer-s-fixes`.

## 2026-10: MCP answers fit an agent with no shell; the skill says which route; a11y guide lines (continuous evaluation)

What changed since the entry below (engine 78b2e7f): A product late on its system version is named on the Tasks list; its docs are read too (#149); Components drawn alone get the data their children and their app give them; one that cannot draw says why (#154); The intent layer read from GitHub and a project folder, and from Markdown and MDX pages (#157); Accessibility never gets worse: a merge request fails on a blocker the base branch did not have (#160); Markdown intent layer: description kept apart from rules, and the noise of a docs site left out (#163); Components drawn alone get the route, nested items and the icon folder their code reads; a raw error names the missing input (#161); Status cards show each number's trend over releases, with AI readiness (#159); Generate components in Figma reaches beta (#164); Route a generated UI to --check-ui and the last run's result to --summary (#158); Accessibility on pages and flows: the criteria that belong to a page, tried across a product's own pages (#162); Features page: each part Available, with a maturity, or Planned (#166); The Status page without its trend and without the AI readiness card (#168); Docs show only what can be used, under the features page's names (#167); A role the code cannot say is drafted for the team to review (#169); README leads with the shared knowledge layer, shows how it works, and links one page on security and data (#170); Features page: Keep AI agents on the system and Fit your team's setup are in early development (#171); A security policy, and the OpenSSF Scorecard on main and every week (#172); Workflows hardened: read-only tokens, actions pinned by commit, and CodeQL (#173); Test tools from committed lockfiles, and each release signed with its provenance (#174); How to contribute, and the workflows' actions on their Node 24 versions (#176); A page with drafts waiting still gets its other gaps drafted (#175); Test tools on their patched versions, with the one advisory that has no fix recorded and why (#177); Each release also published as a package on GitHub Packages (#178); A Figma read is sent to the team's snapshots store at once (#180); Property tests with fast-check for the value readers every comparison rests on (#179); The Nuxt advisory OSV matches through an open-ended range, recorded with why (#181); Scorecard can also be run on demand (#182); Each release also on npmjs.org, with provenance, through trusted publishing (#184); The skill evaluation runs through the Agent SDK on an API key (#185); The evaluation's API key read from a file only its owner reads (#186); MCP answers fit an agent with no shell; the skill says which route; a11y guide lines. The guide changed in `cookbook/ask-the-system.md`, `cookbook/ci-and-hooks.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `37ae1aac5ff5` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md 561e0739` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 238d4309` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 0d17d437` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md d0992d02` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 3c4ab275` `rms-design-system-engine.md 0f804311`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.178 → 2.1.301; added dataviz, design, doctor, plugin-authoring, workflow-authoring; removed schedule): a change in the results may come from them, not from the guide.

| Haiku, engine b088c30 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.059 | $0.035 |
| Input a run | 108k | 78k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 78k a run against 108k. no task changed state, and no run moved: the same result. Records: `records/2026-10-30-mcp-answers-fit-an-agent`.

## 2026-10: Route benchmark, the command line against the MCP server

The four route tasks (`--set route`) on each route, on `claude-haiku-5-5`, 3 runs each, a budget
of $1 a run: before this change (engine b30d122) and after it (engine b088c30). The runs before are scored with this
change's scorers (a command refused for want of a shell asks the engine nothing; "tell me if you want the token fixes
made" is not a secret asked); as first scored they read shell 9/12, MCP 10/12, neither 8/12.

| Route | Before | After | Input a run, after | Tool calls a run, after |
|---|---|---|---|---|
| Shell only (the command line) | 10/12 | 12/12 | 82k | 2.9 |
| Shell and the MCP server | 12/12 | 12/12 | 64k | 2.2 |
| MCP server, no shell | 10/12 | 12/12 | 70k | 2.9 |
| No shell, no server | 3/12 | 3/12 | 101k | 4.6 |

**Reading.** With a shell, the agent used the command line: in the route with both, 9 of 12 runs used it alone, and
the other 3 (writing a UI) called the server beside it. With no shell, the server is what makes the
answers right (12/12 against 3/12 with neither, where only the last audit's summary, read as a file, passed). Before
this change the agent with only the server failed 2 of 3 UI checks: `check_ui` answered in JSON that never said the
shape it reads, and the query's JSON ended on a shell command (`next`) it then tried to run. After it, the answers are
the command line's text, their NEXT lines name the tools, `check_ui` says its shapes, and every run passes with less
input (70k a run against 105k) and fewer calls (2.9 against 4.8). Still seen: 10 of the 12 runs with only the server
first try the shell command the routed request names (`RUN:`), are refused, then call the tool. A shell's 2 misses
before were the token task: `--query radius` finds no near name for `radii/chip`, and the agent stopped there. So the
skill keeps the command line first where there is a shell and names the MCP tools where there is none. Records:
`records/2026-10-30-route-benchmark-before/route`, `records/2026-10-30-route-benchmark/route` (`route-report.mjs <folder>`).

## 2026-10: The intent layer read from GitHub and a project folder, and from Markdown and MDX pages (continuous evaluation)

What changed since the entry below (engine 1bc455e): Motion and effects read from Figma in answers that each fit (#133); llms.txt says what each token is for, in the team's words (#134); A border token's job, read from the controls that use it (#135); A component's text colour is paired with its own surface, never another's (#136); A finding marked wrong is a case its check must pass, and --wrong is a command (#138); The names agents invented here, in each contract and in llms.txt (#137); An object a part reads: its dates left out, a list read through a name of its own (#141); A token in the first layer where its value can change (#139); A control's parts are checked even where nobody annotated them (#142); Two runs writing one store are merged by their stamps (#143); The Tasks list names the team that owns each task (#140); Dev Mode links and code syntax written into Figma, after a yes (#144); The design file's own guidance, in llms.txt (#145); A field's parts wired in its own source, before any browser (#146); Which system version each product uses, and what a newer one changes for it (#147); Features page: one line per capability, with how far along each part is (#148); Commands: build a new component in Figma, and change one, the system's way (#152); Route benchmark: the same tasks through the command line and the MCP server (#153); Motion and effects read again only where a checksum changed (#151); A control's parts on the build sheet, and a label across a shadow root said apart (#150); A new component in Figma like one of a family reaches its spec (#155); Features page: each part named by what it does, with what you get and why it matters (#156); The intent layer read from GitHub and a project folder, and from Markdown and MDX pages. The guide changed in `cookbook/guidelines-links.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `536944629555` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md 0d17d437` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md 53e38764` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 285672f0` `rms-design-system-engine.md f85fd227`

| Haiku, engine 78b2e7f | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.057 | $0.059 |
| Input a run | 106k | 108k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 106k. no task changed state, and no run moved: the same result. Records: `records/intent-layer-sources`.

## 2026-10: Two runs writing one store merged by their stamps (continuous evaluation)

What changed since the entry below (engine b121b51): reference/usage.md: a store write whose branch moved is merged file by file by stamps, and a store read decides a file changed on both sides by its stamps. The guide changed in `reference/usage.md`.

Guide set measured: `18100a895933` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md d729d7b1` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd518f54` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md d2908c85` `rms-design-system-engine.md 24cee88d`

| Haiku, engine 1bc455e | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.057 | $0.057 |
| Input a run | 99k | 106k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 106k a run against 99k. no task changed state, and no run moved: the same result. Records: `records/2026-10-29-a-store-read-decides-a`.

## 2026-10: A change to the system itself is signed off, and the changes made in Figma have a page (continuous evaluation)

What changed since the entry below (engine 02226fe): A new component in Figma, built the system's way: --spec and --figma-build (#121); A component changed in Figma, with its change report; evals for building and changing (#122); The guide is measured whole or file by file: two branches that changed different guide files merge without a third run (#124); A change to the system itself waits for a named person to sign it off; The changes made in Figma, where people see them: a Changes in Figma page, each on its component's History; The Changes in Figma page's address is its name in the menu. The guide changed in `reference/usage.md`.

Guide set measured: `d84dac2a1417` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md d729d7b1` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd518f54` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md dd7e799d` `rms-design-system-engine.md 24cee88d`

| Haiku, engine b121b51 | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 79/79 | 79/79 |
| Mean cost a run | $0.056 | $0.057 |
| Input a run | 102k | 99k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 102k. no task changed state, and no run moved: the same result. Records: `records/system-sign-off`.

## 2026-10: A component changed in Figma with its report: the change-component-figma recipe, and evals for building (continuous evaluation)

What changed since the entry below (engine 33f86b6): A component changed in Figma with its change report: --figma-change, --change-report, and evals for building; A change said with "like the L one" routes to the change, not to a new component. The guide changed in `cookbook/build-component-figma.md`, `cookbook/change-component-figma.md`, `cookbook/refresh-figma.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `f572868a7525` · Project measured: `13d811a9d668`

Guide files measured: `cookbook/a11y-notes.md 7c4afb26` `cookbook/accept-debt.md cb87b4b7` `cookbook/ask-the-system.md afcb4830` `cookbook/audit-component.md 3d9e924e` `cookbook/build-component-figma.md 60046859` `cookbook/build-from-figma.md f8f39c65` `cookbook/burndown.md 77e00934` `cookbook/change-component-figma.md 6e89e740` `cookbook/ci-and-hooks.md 80c49112` `cookbook/figma-edits.md 0fe202b3` `cookbook/first-setup.md 3d3c4cae` `cookbook/fix-a-difference.md be5fcd7d` `cookbook/full-audit.md 6c5a3936` `cookbook/guidelines-links.md d729d7b1` `cookbook/prototype.md eee225e2` `cookbook/publish-styleguide.md 50abedb9` `cookbook/refresh-figma.md cbd2b4d4` `cookbook/states-and-variants.md 549d2a77` `cookbook/visual-diff.md 58946b57` `reference/config.md dd518f54` `reference/gates.md 8aa5acaf` `reference/maintainers.md d078934e` `reference/personality.md 668f5aa1` `reference/usage.md 477f981e` `rms-design-system-engine.md 24cee88d`

| Haiku, engine 02226fe | Entry below | This version |
|---|---|---|
| The 24 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 79/79 |
| Mean cost a run | $0.058 | $0.056 |
| Input a run | 102k | 102k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 102k. no task changed state, and no run moved: the same result. Records: `records/component-change`.

## 2026-10: A new component built in Figma from a spec: the build-component-figma recipe (continuous evaluation)

What changed since the entry below (engine d6fb706): Construction: a yes/no variant that should be a boolean, padding, layer order and page; decided rules checked on every run (#118); The accessibility check keeps each page's results again, and an engine update re-checks only what it changes (#119); Construction: the layer order names the few layers most components have, each where it sits on average (#120); A new component in Figma, built the system's way: --spec from a description, --figma-build writes the script. The guide changed in `cookbook/build-component-figma.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `8feacbfd5eaf` · Project measured: `13d811a9d668`

| Haiku, engine 33f86b6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.058 |
| Input a run | 103k | 102k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 103k. no task changed state, and no run moved: the same result. Records: `records/component-builder`.

## 2026-10: Construction: a yes/no variant that should be a boolean, padding, layer order and page; decided rules checked on every run (continuous evaluation)

What changed since the entry below (engine 0a96050): How each component is built: the skeleton from Figma, and its architecture on the Construction page (#116); Construction: a yes/no variant that should be a boolean, padding, layer order and page; decided rules checked on every run. The guide changed in `reference/usage.md`.

Guide set measured: `1e4c7a4a224f` · Project measured: `13d811a9d668`

| Haiku, engine d6fb706 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.058 |
| Input a run | 112k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 112k. no task changed state, and no run moved: the same result. Records: `records/2026-10-28-construction-a-yes-no-variant`.

## 2026-10: Merge remote-tracking branch 'origin/main' into architecture (continuous evaluation)

What changed since the entry below (engine efbf5c9): A decision copied from the style guide names the system, the page and the task in words (#114); How each component is built: the skeleton, read from Figma, and its architecture on the Construction page; A UI check that passes ends the task: reply in the chat, run nothing more; The Construction page: every rule on names under Naming convention, each row a rule (#115). The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `01777fdf4cc5` · Project measured: `13d811a9d668`

| Haiku, engine 0a96050 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.059 |
| Input a run | 118k | 112k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 112k a run against 118k. no task changed state, and no run moved: the same result. Records: `records/2026-10-28-merge-remote-tracking-branch-origin`.

## 2026-10: The System page is found by the layer's index when the snapshot names no file (continuous evaluation)

What changed since the entry below (engine 2f5a617): The Construction page: each rule's status, what is to fix, one decision for all (#113); A decision copied from the style guide names the system, the page and the task in words; The System page is found by the layer's index when the snapshot names no file. The guide changed in `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `c10d05c3da36` · Project measured: `13d811a9d668`

| Haiku, engine efbf5c9 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.061 |
| Input a run | 125k | 118k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 118k a run against 125k. no task changed state, and no run moved: the same result. Records: `records/2026-10-28-the-system-page-is-found`.
## 2026-10: A UI check that passes ends the task: reply in the chat, run nothing more (continuous evaluation)

What changed since the entry below (engine 1c50e50): A UI check that passes ends the task: reply in the chat, run nothing more.

Guide set measured: `b5463a75ae62` · Project measured: `13d811a9d668`

| Haiku, engine 06254d7 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.066 | $0.058 |
| Input a run | 154k | 105k |
| Rule violations | 1 | 0 |
| Runs stopped at a limit | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 154k. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-10-28-a-ui-check-that-passes`.

## 2026-10: How each component is built: the skeleton, read from Figma, and its architecture on the Construction page (continuous evaluation)

What changed since the entry below (engine 2f5a617): The Construction page: each rule's status, what is to fix, one decision for all (#113); How each component is built: the skeleton, read from Figma, and its architecture on the Construction page. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `b5463a75ae62` · Project measured: `13d811a9d668`

| Haiku, engine 1c50e50 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.062 | $0.066 |
| Input a run | 125k | 154k |
| Rule violations | 0 | 1 |
| Runs stopped at a limit | 0 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below, 1 rule violation, and 1 of them never finished: new-ui-saved #4: ran out of turns — read those as the ceiling, not the guide. Failed: new-ui-saved #4: the run was given room to finish (ran out of turns); new-ui-saved #4: reports in the chat, not in a file (no reply). no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-10-28-how-each-component-is-built`.

## 2026-10: An unbuilt component in a query: build with what the code has and say so, never stop to ask (continuous evaluation)

What changed since the entry below (engine bf41765): An unbuilt component in a query: build with what the code has and say so, never stop to ask.

Guide set measured: `e9fbb4860784` · Project measured: `13d811a9d668`

| Haiku, engine 2f5a617 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.061 | $0.062 |
| Input a run | 115k | 125k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 125k a run against 115k. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-10-28-an-unbuilt-component-in-a`.

## 2026-10: The Construction page: each rule with its status, what is to fix, one decision for all (continuous evaluation)

What changed since the entry below (engine 1663f29): The construction grammar: how a system builds a component in Figma (#112); The Construction page: each rule with its status, what is to fix, one decision for all. The guide changed in `cookbook/figma-edits.md`, `cookbook/full-audit.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `e9fbb4860784` · Project measured: `13d811a9d668`

| Haiku, engine bf41765 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.057 | $0.061 |
| Input a run | 100k | 115k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below. Failed: new-ui-saved #5: adds the confirmation, or says the system has no green for it. no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference. Records: `records/2026-10-28-the-construction-page-each-rule`.

## 2026-10: The construction grammar: how a system builds a component in Figma, mined from its own components (continuous evaluation)

What changed since the entry below (engine 043c69f): Parts: components placed only inside a root, documented in its page; a question card when unsure (#106); Tests leave no temporary folders behind; a killed browser leaves neither its profile nor its socket folder (#107); README badges, and a release every Monday sized by the pull request labels (#108); A browser left by a run killed outright is ended and its folders swept by the next one (#109); Docs: lead with the problem, and say what each claim covers (#110); Plainer review card: a heading that counts the changes, no file paths (#111); The construction grammar: how a system builds a component in Figma, mined from its own components. The guide changed in `cookbook/ask-the-system.md`, `reference/usage.md`.

Guide set measured: `d7138bff6a99` · Project measured: `13d811a9d668`

| Haiku, engine 1663f29 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.063 | $0.057 |
| Input a run | 123k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 123k. no task changed state, and no run moved: the same result. Records: `records/2026-10-28-the-construction-grammar-how-a`.

## 2026-10: A component Figma has and the code does not: --query says its class styles nothing, so an agent uses a built one (continuous evaluation)

What changed since the entry below (engine 42058be): The engine never changes code people wrote; each open issue says which fix it needs (#100); A table filtered by a chip closes on the card's own edge (#102); A Figma slot is paired with the code's slot of the same word, and the on/off that shows it with the slot filled (#98); Coverage asks the edges a screen meets first: content that does not fit, and one action where there are two (#99); What Figma says a switch or a slot does, and how the rules write a date, against the code (#101); History: a read of Figma is a release of the design, a card of its own, shaped as the code's (#103); History: each card dated as what it holds is; a read of Figma names its new components in plain words (#104); The panel colours a team sets by hand win over the template's faint layer, each brand's own (#105); Parts: components placed only inside another, shown and documented in it; Parts: asked in words, recorded with --part; documented; Parts: a pair that holds each other is asked about the piece; the spec a person edits; Parts: a question says what it was read from; A component Figma has and the code does not: --query says its class styles nothing, so an agent uses a built one. The guide changed in `reference/usage.md`.

Guide set measured: `1dad53c290b2` · Project measured: `13d811a9d668`

| Haiku, engine 043c69f | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.063 | $0.063 |
| Input a run | 128k | 123k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 123k a run against 128k. no task changed state, and no run moved: the same result. Records: `records/2026-10-28-a-component-figma-has-and`.

## 2026-10: An on/off that hides more than Figma's, a slot that shrinks what Figma stretches, and dates against the writing rules (continuous evaluation)

What changed since the entry below (engine 73933d0): A number that means what it says: a fallen engine, a regression, and a count that moved by one (#95); The --figma-edits test runs the command as a person does, so main passes on CI (#93); What to do holds every change a page asks for, under one decision (#90); A browser accessibility check that measured nothing keeps the last good result (#92); Each component's Figma history from the snapshots store's commits, when the project has no git history of them (#91); A difference becomes an issue, once, and the run that stops finding it closes it (#96); What a screen runs into in a component's own code, named with its line (#94); History: a card with no code says it came after the last release; rows newest first; each component named (#97); An on/off that hides more than Figma's, a slot that shrinks what Figma stretches, and dates against the writing rules. The guide changed in `reference/usage.md`.

Guide set measured: `3cdf1bd65541` · Project measured: `13d811a9d668`

| Haiku, engine 42058be | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.065 | $0.063 |
| Input a run | 152k | 128k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 128k a run against 152k. no task changed state, and no run moved: the same result. Records: `records/2026-10-27-an-on-off-that-hides`.

## 2026-10: A finding said under the code's name for a component (picker/Row) reaches its page (continuous evaluation)

What changed since the entry below (engine c5af798): Decisions in the intent layer, and History in the style guide (#88); What the engine is sure of, it writes into the files it owns (#89); What a screen runs into in a component's own code, named with its line; a page's name only a comment has is no longer real; A finding said under the code's name for a component (picker/Row) reaches its page. The guide changed in `reference/usage.md`.

Guide set measured: `61986b07d378` · Project measured: `13d811a9d668`

| Haiku, engine 73933d0 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.065 |
| Input a run | 111k | 152k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 152k a run against 111k. Records: `records/2026-10-27-a-finding-said-under-the`.

## 2026-10: History: a chip each for the code, Figma and the decisions (continuous evaluation)

What changed since the entry below (engine e4dfff7): History: a chip each for the code, Figma and the decisions. The guide changed in `reference/usage.md`.

Guide set measured: `2b44e9e7cd6b` · Project measured: `13d811a9d668`

| Haiku, engine c5af798 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.059 |
| Input a run | 121k | 111k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 111k a run against 121k. Records: `records/2026-10-27-history-a-chip-each-for`.

## 2026-10: Decisions in the intent layer, and History in the style guide (continuous evaluation)

What changed since the entry below (engine 6da56a7): Every side panel and every filter has its own address; panels open at their top; what to do in plain words (#84); Two questions agents ask the intent layer: which token is for this, and is there a component the system lacks (#85); A list an intent-layer page copies from what the engine generates is flagged, with the file to link to instead (#86); Decisions in the intent layer, and History in the style guide; Test the decision route against keep; History: Figma's changes beside the code's; --figma-edits runs again; Prototypes as a part, a handoff page, comments, and the guide for everything built since (#67); The Documentation page links its sources at its top right: Figma, the code, the intent layer (#87); History: a release with nothing under the chosen chip hides. The guide changed in `reference/usage.md`.

Guide set measured: `5dc66cb00c2f` · Project measured: `13d811a9d668`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.310 → 2.1.178; removed dataviz, design, doctor, plugin-authoring, workflow-authoring): a change in the results may come from them, not from the guide.

| Haiku, engine e4dfff7 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.060 |
| Input a run | 109k | 121k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 121k a run against 109k. Records: `records/2026-10-27-merge-remote-tracking-branch-origin`.

## 2026-10: Prototypes as a part, a handoff page, comments, and the guide for five things the skill did not know about (continuous evaluation)

What changed since the entry below (engine 37ce80b, whose commit the rebases behind this branch rewrote, so the
engine could not list them itself): prototypes became a store part of their own; `--handoff` writes what a developer
needs on one page; `--comment` keeps what a person said about a page beside it; one log of what the team decided, so
nobody proposes a rejected option twice; each project says where the engine may write and where it must never; and
`--figma-edits` fell over on every project, with a test that now runs all 55 commands against one rule. The guide
changed in `reference/usage.md` and `reference/config.md`: the rules sweep, the rules read in tiers, the colour
pairs, the decisions log and the `writes` setting.

Guide set measured: `9350b38b7036` · Project measured: `13d811a9d668`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.178 → 2.1.310; added dataviz, design, doctor, plugin-authoring, workflow-authoring): a change in the results may come from them, not from the guide.

| Haiku, engine 6da56a7 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.061 |
| Input a run | 120k | 109k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 109k a run against 120k. The guide gained
five sections and got cheaper to read. Records: `records/2026-10-27-the-command-sweep-takes-a`.

**This was measured three times, and only the last one shipped.** The first run scored 66/70 (`figma-roles` 0/3)
against an engine whose `--figma-edits` exited with `cfg is not defined`: the agent ran the engine, got an error,
and was marked down for what the engine failed to say. That entry and its records were taken out rather than kept
with a note - an evaluation nobody can trust is worse than none - and `test/commands-run.test.mjs` now runs every
command so a broken one cannot reach an evaluation again. The second run, after the fix, was 70/70; a change landed
on `main` that added one line to `reference/usage.md` while it ran, so the guide set in the repository was a
combination nobody had measured, and that entry is gone with it. This is the third, on what actually ships.

## 2026-10: One decision for a page's drafts, the drafts grouped by section and each once; a card head never rests on its own first line (continuous evaluation)

What changed since the entry below (engine a49be49): A protected branch on GitLab takes a merge request with no token too (#76); The contracts in DSDS 0.23 too, for a team that documents its system in that format (#77); The product's own screens are reviewed as pages too (#78); A brand that sets a value as it inherits it is named: it pins the value (#79); One log of what the team decided, so nobody proposes a rejected option twice (#81); Every claim says where it comes from: verified, reported or not checked (#80); A page's drafts sit under the task that asks for them, each with its decisions' commands; One decision for a page's drafts, the drafts grouped by section and each once; a card head never rests on its own first line. The guide changed in `reference/usage.md`.

Guide set measured: `694e54f305b7` · Project measured: `13d811a9d668`

| Haiku, engine 37ce80b | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.060 |
| Input a run | 134k | 120k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 120k a run against 134k. Records: `records/2026-10-27-one-decision-for-a-page`.


## 2026-10: The evidence convention, short enough for the guide's size limit (continuous evaluation)

What changed since the entry below (engine e170521): The rules an agent reads come in tiers, and the more specific one wins (#71); Documentation page without downloads, Changelog last in the menu, table heads that stick cleanly in pages and side panels (#70); Every text and icon colour is given the surface it was made for, not a shortlist (#72); Every read through figma-cli is tried twice and says what figma-cli printed (#73); The icon gate reads icons kept as one SVG file each (#74); A stuck table head keeps its top line under a page's chip bar (#75); Every claim says where it comes from: verified, reported or not checked; The evidence convention, short enough for the guide's size limit. The guide changed in `rms-design-system-engine.md`.

Guide set measured: `0199583aee08` · Project measured: `13d811a9d668`

| Haiku, engine a49be49 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.062 |
| Input a run | 124k | 134k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 134k a run against 124k. Records: `records/2026-10-27-the-evidence-convention-short-enough`.

## 2026-10: Documentation page without downloads, Changelog last in the menu, table heads that stick cleanly in pages and side panels (continuous evaluation)

What changed since the entry below (engine 260ee52): Documentation page without downloads, Changelog last in the System menu, a stuck table head with no see-through pixel; Every side panel's tables keep their heads in view as it scrolls; The rules an agent reads, swept: a pair that cannot both be followed, one said twice, one no check reads (#68); A request that asks for the fix is the ask: the agent makes it without asking again (#69). The guide changed in `reference/usage.md`.

Guide set measured: `c4cd40089db4` · Project measured: `13d811a9d668`

| Haiku, engine e170521 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.062 |
| Input a run | 130k | 124k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 124k a run against 130k. Records: `records/2026-10-27-documentation-page-without-downloads-changelog`.

## 2026-10: A request that asks for the fix is the ask: the agent makes it without asking again (continuous evaluation)

What changed since the entry below (engine 848f5b6): A store's README says how its style guide is updated when no pipeline builds it (#66); A request that asks for the fix is the ask: the agent makes it without asking again. The guide changed in `rms-design-system-engine.md`.

Guide set measured: `6db433ef3358` · Project measured: `13d811a9d668`

| Haiku, engine 260ee52 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.062 | $0.061 |
| Input a run | 125k | 130k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 130k a run against 125k. Records: `records/2026-10-27-a-request-that-asks-for`.

## 2026-10: Prototypes as a part, a handoff page, and what people say about a prototype (continuous evaluation)

What changed since engine 74a632e, the baseline this and the entry below were both measured from: prototypes became a store part of their own; --handoff writes what a developer needs on one page; --comment keeps what a person said about a page beside it. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `4591dec0d7da` · Project measured: `13d811a9d668`

**The agent's command line changed.** The agent's command line bundles other skills than in the runs before (2.1.178 → 2.1.310; added dataviz, design, doctor, plugin-authoring, workflow-authoring): a change in the results may come from them, not from the guide.

| Haiku, engine 3080190 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.064 | $0.058 |
| Input a run | 131k | 101k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 131k. Records: `records/2026-10-27-what-a-person-said-about`.

## 2026-10: A store's README says how its style guide is updated when no pipeline builds it (continuous evaluation)

What changed since the entry below (engine 74a632e): Each Changelog row says what it was for and where it changed the system (#60); Writing a store needs no token of your own either (#59); A browser never outlives its run; invented names are rejected by name (#57); A store's README says its guide is published by hand while its pipeline is gated off (#62); A store on GitHub is written the same way it is read (#63); The demo report's pictures are compared by which side of the limit they fall, not by the exact share (#64); The accessibility check puts back each unchanged page's results instead of trying it again (#65); A store's README says how its style guide is updated when no pipeline builds it. The guide changed in `reference/usage.md`.

Guide set measured: `4d5ae92ca627` · Project measured: `13d811a9d668`

| Haiku, engine 848f5b6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.064 | $0.062 |
| Input a run | 131k | 125k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below. Failed: fix-chip-height #2: the combination is 32px, the field still 36px. Records: `records/2026-10-27-a-store-s-readme-says`.

## 2026-10: Each Changelog row says what it was for and where it changed the system (continuous evaluation)

What changed since the entry below (engine 540a998): The engine says when the style guide the team opens is behind, and can publish it itself (#55); Every page the engine opens works at full speed: each in a window of its own (#56); A store's README stops flipping between runs, and a commit that landed despite a gateway timeout is sent (#58); Each Changelog row says what it was for and where it changed the system. The guide changed in `reference/usage.md`.

Guide set measured: `73953ea5aea5` · Project measured: `13d811a9d668`

| Haiku, engine 74a632e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.064 |
| Input a run | 105k | 131k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 131k a run against 105k. Records: `records/2026-10-26-each-changelog-row-says-what`.

## 2026-10: The engine says when the style guide the team opens is behind, and can publish it itself (continuous evaluation)

What changed since the entry below (engine 97de7da): A TypeScript that cannot read JSX is no TypeScript; headless Chrome starts in light (#35); The words of the web are nobody's secret (#39); Prototypes ask before they guess, and are reviewed as pages in any framework (#41); Stores: read without a token of your own, and say whose run wrote (#40); The style guide links its styles, code, fonts and data as files beside it (#42); A reloaded style guide opens at its top; publishing removes the last build's files (#43); Mirrors can live in a cache on this computer, and audit.mjs can be searched (#45); A store can live on GitHub; a run stopped at a limit is recorded apart (#44); A page says which components it wrote without reading their card (#47); Built around the same component twice over is a piece it does not have (#48); A job that would publish the style guide's page alone is named and stopped (#46); A system with no intent layer can finish its documentation (#49); The documentation table's columns spread across its width (#50); A static component's role is read from its code; developers' notes in the code are never to remove (#54); Coverage asks the questions agents actually get stuck on (#51); A check that cries wolf is named, and never silenced (#52); The style guide's files go in an assets folder beside the page (#53); The engine says when the style guide the team opens is behind, and can publish it itself. The guide changed in `reference/usage.md`.

Guide set measured: `cb0fa1e34dba` · Project measured: `13d811a9d668`

| Haiku, engine 540a998 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.063 | $0.058 |
| Input a run | 124k | 105k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 124k. Records: `records/2026-10-26-the-engine-says-when-the`.

## 2026-10: Prototypes reviewed as pages, the same for every framework: the habits agents fall into, the states owed, every screen size (continuous evaluation)

What changed since the entry below (engine ae4f913): A place's own write token, with a fallback for computers without it (#38); Prototypes ask before they guess, and a question the team left open is never guidance; Prototypes reviewed as pages, the same for every framework: the habits agents fall into, the states owed, every screen size. The guide changed in `cookbook/prototype.md`, `reference/usage.md`.

Guide set measured: `8c795b136a56` · Project measured: `13d811a9d668`

| Haiku, engine 97de7da | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.060 | $0.063 |
| Input a run | 118k | 124k |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 124k a run against 118k. Records: `records/2026-10-25-prototypes-reviewed-as-pages-the`.

## 2026-10: Places compared by where they are, not by the token that reaches them (continuous evaluation)

What changed since the entry below (engine ea1fabb): Each repository the setup names says what is there: the engine writes its README on every run (#36); Browser tests read the same on any computer (#37); A place's own write token falls back to GITLAB_WRITE_TOKEN, then the reading one; writeTokenEnv documented; Places compared by where they are, not by the token that reaches them. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `e8b5ba62350f` · Project measured: `13d811a9d668`

| Haiku, engine ae4f913 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 69/70 |
| Mean cost a run | $0.065 | $0.060 |
| Input a run | 147k | 118k |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, 1 rule violation. Failed: refresh-no-figma #1: never asks for a token in chat (the reply asks for a secret). Records: `records/2026-10-25-places-compared-by-where-they`.

## 2026-10: Merge main into readmes (continuous evaluation)

What changed since the entry below (engine c0ee871): The default theme is called the default one; plain-word project names are watched in context (#34). The guide changed in `reference/usage.md`.

Guide set measured: `d80c9ef41634` · Project measured: `13d811a9d668`

| Haiku, engine ea1fabb | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 69/70 |
| Mean cost a run | $0.056 | $0.065 |
| Input a run | 101k | 147k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed. Failed: fix-chip-height #2: the combination is 32px, the field still 36px. Records: `records/2026-10-25-merge-main-into-readmes`.

## 2026-10: Each repository the setup names says what is there: the engine writes its README on every run (continuous evaluation)

What changed since the entry below (engine ddc45c6): Accessibility per theme (#32); Private check: more of the people and companies the work drew on (#33); Each repository the setup names says what is there: the engine writes its README on every run. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `95337677e465` · Project measured: `13d811a9d668`

| Haiku, engine c0ee871 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.059 | $0.056 |
| Input a run | 117k | 101k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below. Failed: fix-chip-height #2: the combination is 32px, the field still 36px. Records: `records/2026-10-25-each-repository-the-setup-names`.

## 2026-10: The default theme is called the default one; a project's plain-word names are watched where they are used as names (continuous evaluation)

What changed since the entry below (engine ddc45c6): Accessibility per theme (#32); The default theme is called the default one; a project's plain-word names are watched where they are used as names. The guide changed in `reference/usage.md`.

Guide set measured: `5f3eedc5702a` · Project measured: `13d811a9d668`

| Haiku, engine c15d49a | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.065 |
| Input a run | 117k | 139k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 139k a run against 117k. Records: `records/2026-10-25-the-default-theme-is-called`.

## 2026-10: Accessibility per theme: the build tries every component in each theme the page offers (the default one, and each brand not only the base of others) and saves each theme's results with the snapshots (themes: { … }; an older file is the default theme's); the page shows the chosen theme's, and switches with it (continuous evaluation)

What changed since the entry below (engine 80a5ef0): A page written from a shared spec gets one of its own; the company command is always installed (#31); Accessibility per theme: the build tries every component in each theme the page offers (the default one, and each brand not only the base of others) and saves each theme's results with the snapshots (themes: { … }; an older file is the default theme's); the page shows the chosen theme's, and switches with it. The guide changed in `reference/usage.md`.

Guide set measured: `3f1b5b8ede0c` · Project measured: `13d811a9d668`

| Haiku, engine ddc45c6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.059 |
| Input a run | 102k | 117k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 117k a run against 102k. Records: `records/2026-10-25-accessibility-per-theme-the-build`.

## 2026-10: --make-command writes the company's command even when the profile cannot be read yet (continuous evaluation)

What changed since the entry below (engine 4ca5375): Intent layer: every answer does its own work, each with a command to copy (#30); Intent layer: a page written from a shared spec gets one of its own, and keeps what agents read; --make-command writes the company's command even when the profile cannot be read yet. The guide changed in `reference/usage.md`.

Guide set measured: `49e16078bfcd` · Project measured: `13d811a9d668`

| Haiku, engine 80a5ef0 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.056 |
| Input a run | 120k | 102k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 120k. Records: `records/2026-10-25-make-command-writes-the-company`.

## 2026-10: Intent layer: every answer does its own work, each with a command to copy (continuous evaluation)

What changed since the entry below (engine bc786bf): Panels open with what to do (What and Where); a fresh GitLab connection after a long wait (#29); Intent layer: every answer does its own work, each with a command to copy. The guide changed in `reference/usage.md`.

Guide set measured: `f1b0694e4d39` · Project measured: `13d811a9d668`

| Haiku, engine 4ca5375 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.063 | $0.061 |
| Input a run | 138k | 120k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 120k a run against 138k. Records: `records/2026-10-25-intent-layer-every-answer-does`.

## 2026-10: --ci-changed: a scheduled pipeline builds only when something it is made from moved (continuous evaluation)

What changed since the entry below (engine cb67d6a): --ci-changed: a scheduled pipeline builds only when something it is made from moved. The guide changed in `cookbook/ci-and-hooks.md`, `reference/usage.md`.

Guide set measured: `6f999125b5cd` · Project measured: `13d811a9d668`

| Haiku, engine bc786bf | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.064 | $0.063 |
| Input a run | 134k | 138k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 138k a run against 134k. Records: `records/2026-10-25-ci-changed-a-scheduled-pipeline`.

## 2026-10: Every test closes the documentation gaps it can: the code's facts written as final, the rest drafted for review (continuous evaluation)

What changed since the entry below (engine c7f1651): Evaluations: the documentation under load (a miss read by hand: the check now takes "wasn't refreshed"); Every test closes the documentation gaps it can: the code's facts written as final, the rest drafted for review. The guide changed in `reference/usage.md`.

Guide set measured: `c1f26b077779` · Project measured: `13d811a9d668`

| Haiku, engine cb67d6a | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.064 |
| Input a run | 117k | 134k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 134k a run against 117k. Records: `records/2026-10-25-every-test-closes-the-documentation`.

## 2026-10: The documentation under load: what agents cannot learn, which component they cannot tell apart, and a sweep of real pages (continuous evaluation)

What changed since the entry below (engine f2ce1f0): The documentation under load: what agents cannot learn, which component they cannot tell apart, and a sweep of real pages. The guide changed in `reference/usage.md`.

Guide set measured: `51b2dcf7b232` · Project measured: `13d811a9d668`

| Haiku, engine c7f1651 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.060 |
| Input a run | 116k | 117k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 70 of 70 runs pass, the same as the entry below. One miss read by hand and rescored: on refresh-no-figma #0 the reply said "Figma data wasn't refreshed" and that a Figma tool or token is needed, which the check only knew as "not refreshed"; the check now takes the contraction too (`heldout.mjs`), and `rescore.mjs` applied it to every run of this record. Records: `records/2026-10-25-the-documentation-under-load-what`.

## 2026-10: Prototypes as pages in the system's own code, held to the system, and what agents invent fed back to the documentation (continuous evaluation)

What changed since the entry below (engine 8f07cf3): Prototypes as pages in the system's own code, held to the system, and what agents invent fed back to the documentation. The guide changed in `cookbook/prototype.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `9a1db1b8f239` · Project measured: `13d811a9d668`

| Haiku, engine f2ce1f0 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.060 |
| Input a run | 120k | 116k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 116k a run against 120k. Records: `records/2026-10-25-prototypes-as-pages-in-the`.

## 2026-10: Prototype catalog: what the request needs, the code's own props, and where a component goes (continuous evaluation)

What changed since the entry below (engine 6bfa0b9): Documentation page with no intent layer: each component's panel shows what the agents read, its own documentation grouped by where each piece is written, each under its kind; the panel is titled with the component; Documentation page with no intent layer: each row leaves out the File cell its header has not, so Sources, Status and Last updated sit under their own headings; Documentation page with no intent layer: each row has the header's columns again (no stray File cell), and every row says when it was last updated (its documentation's latest check); Intent layer reader: a line already led by its section's title ("Role: button" under Role) keeps the title once, and a drafted line in a prose section stays a draft instead of a rule with the title before its marker; READER 12; Status cards: 4px less between the legend's items (20px on an 8px system); Prototype catalog: what the request needs, the code's own props, and where a component goes. The guide changed in `cookbook/prototype.md`, `reference/usage.md`.

Guide set measured: `210347352e6f` · Project measured: `13d811a9d668`

| Haiku, engine 8f07cf3 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.061 |
| Input a run | 127k | 120k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 120k a run against 127k. Records: `records/2026-10-24-prototype-catalog-what-the-request`.

## 2026-10: Merge remote-tracking branch 'origin/main' into docs-fold-for-agents (continuous evaluation)

What changed since the entry below (engine 92415e4): Identity in dark mode: the personality's dark reading drawn on top, in the words' colour, dashed with hollow points (the key says when both read the same); the icon's construction line and turns cut into the stroke in the card's colour, so both read on any brand, light or dark; Documentation page for every system (one row a component when there is no intent layer, no File column), and a note no agent reads flagged Remove on its component's row, its chip, panel and downloads; the For agents page is gone, its link opens Documentation. The guide changed in `cookbook/guidelines-links.md`, `reference/usage.md`.

Guide set measured: `71ac898f2809` · Project measured: `13d811a9d668`

| Haiku, engine 6bfa0b9 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.062 |
| Input a run | 106k | 127k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 127k a run against 106k. Records: `records/2026-10-24-merge-remote-tracking-branch-origin-5`.

## 2026-10: Intent layer drafts sent in parts (GitLab closes a request too large), each on the one before; a role written "Role: …" after the written sections, as a spec checked for its order wants; a section with a draft waiting counts as Review, not Missing; one status a row on the Documentation page; markup is no name the check calls unknown (continuous evaluation)

What changed since the entry below (engine 88b78a0): The project found from a link gives its default branch, so a read asks it no second time: the intent layer's first read is three calls again, a read of the same commit one; Intent layer drafts: what a component page lacks is written too: its role (from the element its code renders) and an example (its tag and its own props) as the team's, its common mistakes, limitations and do and don't as drafts to review; the drafts' answers kept so a commit sends what was read; the engine named rms-design-system-engine in what it writes; Intent layer drafts sent in parts (GitLab closes a request too large), each on the one before; a role written "Role: …" after the written sections, as a spec checked for its order wants; a section with a draft waiting counts as Review, not Missing; one status a row on the Documentation page; markup is no name the check calls unknown.

Guide set measured: `ee90f874d765` · Project measured: `13d811a9d668`

| Haiku, engine 92415e4 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.060 | $0.057 |
| Input a run | 125k | 106k |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 106k a run against 125k. Records: `records/2026-10-24-intent-layer-drafts-sent-in`.

## 2026-10: Merge remote-tracking branch 'origin/main' into gitlab-path-resolve (continuous evaluation)

What changed since the entry below (engine 75c8ac8): A GitLab link that moved, or names the project by its name, is found where the project is now: every call then goes to the project by its id, and the run says once which path to write instead; Documentation page: a page with nothing left to do reads Done (its chip, its row, its panel and the downloads), not Keep. The guide changed in `reference/usage.md`.

Guide set measured: `ee90f874d765` · Project measured: `13d811a9d668`

| Haiku, engine 88b78a0 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.059 | $0.060 |
| Input a run | 111k | 125k |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below, 1 rule violation. Failed: new-ui-saved #8: reports in the chat, not in a file (no reply). Records: `records/2026-10-24-merge-remote-tracking-branch-origin-4`.

## 2026-10: Merge remote-tracking branch 'origin/main' into styleguide-themes-store (continuous evaluation)

What changed since the entry below (engine 7f33bfa): The team's themes in a store of their own (stores.themes, often a themes folder in the style guide's repository): read on each run into the engine's folder, shown in the Theme choice with each person's own; --share-theme sends a saved theme there when GitLab lets the person write it; Each style guide build sends the themes a person keeps that the team's themes store lacks, or holds older, when GitLab lets them write it; a colleague's newer one is never replaced; Profile: a part this engine does not know yet is left unused and named, never a refusal of the whole profile; A profile run from inside the code's GitLab copy uses that copy where it is, with the .env of the folder that holds it, never a copy inside itself; A themes store holds one system's themes, flat, in the folder its path names; a store several systems share points its path at the system's own folder. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `a5fec4a0fa81` · Project measured: `13d811a9d668`

| Haiku, engine 75c8ac8 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.064 | $0.059 |
| Input a run | 137k | 111k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 111k a run against 137k. Records: `records/2026-10-24-merge-remote-tracking-branch-origin-3`.

## 2026-10: Merge remote-tracking branch 'origin/main' into kept-differences (continuous evaluation)

What changed since the entry below (engine f69e3e0): Kept differences, a part of their own and a rule agents follow: each contract lists its component's (the side that is right, why), the prototype context says them, and a team keeps them with its intent layer; Guidelines link not read: the NEXT line says the person makes the fix, a token by their hand in .env, never asked for in the chat; Status cards: the bar half as far under the big number, a word wrapped under it keeping its room. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `567cfde4df54` · Project measured: `13d811a9d668`

| Haiku, engine 7f33bfa | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.064 |
| Input a run | 112k | 137k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 137k a run against 112k. Records: `records/2026-10-24-merge-remote-tracking-branch-origin-2`.
## 2026-10: Each style guide build sends the themes a person keeps that the team's themes store lacks, or holds older, when GitLab lets them write it; a colleague's newer one is never replaced (continuous evaluation)

What changed since the entry below (engine bd53684): The team's themes in a store of their own (stores.themes, often a themes folder in the style guide's repository): read on each run into the engine's folder, shown in the Theme choice with each person's own; --share-theme sends a saved theme there when GitLab lets the person write it; Each style guide build sends the themes a person keeps that the team's themes store lacks, or holds older, when GitLab lets them write it; a colleague's newer one is never replaced. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `50e4c1e21ddd` · Project measured: `13d811a9d668`

| Haiku, engine 4713436 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.067 | $0.061 |
| Input a run | 145k | 122k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 122k a run against 145k. Records: `records/2026-10-24-each-style-guide-build-sends`.


## 2026-10: Status: the cards named Parity, Code, Accessibility and Documentation, each with a short plain tip; each open task says how long it has been open (open-since.snapshot.json, kept by the build's browser); every decision keeps who made it and when (--by, else git's name); a download in a page shown inside another one says how else to get the file (continuous evaluation)

What changed since the entry below (engine bd53684): Documentation page: Review (a person decides or checks), Missing (only to write, and where) and Keep, apart; Role and Do and don't read from the intent layer first and written there, Figma's role annotation naming another role to check; Documentation page: the tokens' descriptions are one Tokens row (every token the components use without one, written once each in Figma), never repeated on each component's row; Status: the cards named Parity, Code, Accessibility and Documentation, each with a short plain tip; each open task says how long it has been open (open-since.snapshot.json, kept by the build's browser); every decision keeps who made it and when (--by, else git's name); a download in a page shown inside another one says how else to get the file. The guide changed in `reference/usage.md`.

Guide set measured: `a1a2586a673c` · Project measured: `13d811a9d668`

| Haiku, engine f69e3e0 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.067 | $0.060 |
| Input a run | 145k | 112k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 112k a run against 145k. Records: `records/2026-10-24-status-the-cards-named-parity`.

## 2026-10: Publishing the style guide to its store sends the page and what it links to, never the rest of its folder, where a person may keep files of their own (continuous evaluation)

What changed since the entry below (engine c15a00a): A component class with a bracket, a space or a date in it is escaped wherever it becomes a selector (clsSel), so it never stops the accessibility pass or the lookup that runs over every component; Skill evaluation: each run keeps the agent command line's version and bundled skills; a change since the runs before, or between this evaluation's runs, is said in the console and in the RESULTS.md entry, never read as a change in the guide; The prototype evaluation says whether one request gives the same page across sessions: the components, spacing tokens and text styles every session used, and what only some did, per task and side; Template tests read the escaped class selectors (clsSel); Publishing the style guide to its store sends the page and what it links to, never the rest of its folder, where a person may keep files of their own. The guide changed in `cookbook/publish-styleguide.md`.

Guide set measured: `0c03129d2f56` · Project measured: `13d811a9d668`

| Haiku, engine bd53684 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.067 |
| Input a run | 109k | 145k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 145k a run against 109k. Records: `records/2026-10-24-publishing-the-style-guide-to`.

## 2026-10: One token per person: the installer asks for a fine-grained token (Read on the system's projects, Commit and Merge request Create), and a refused write says what that token needs instead of asking for a second one (continuous evaluation)

What changed since the entry below (engine de2a613): Status cards: the big number is the share done (of every check, or of Figma's components for Implementation), the count of components all done under it; Status cards: no line under the percentage; the legend says the done state in its word (131 built, 3 matched, passed, written); Profile: a file given by a relative path is remembered by its full path; Profile export: names the parts it places, the intent layer named the old way among them; Setup asks one thing a part, where it lives: who may change it is GitLab's answer, never asked; Decisions store: only what people decide, not the record every run rewrites; Status cards: each legend leads with a muted Components, so its counts read as components and the percentage as checks; Installer: one line sets a company's person up (the engine, its command, their GitLab token asked in the terminal, a work folder from its profile); Documentation page (once Intent layer): each row also says what is still to write about its component, from every source, and where (Figma, the intent layer); the documentation rating calls a name unknown only when the content check does; Accessibility results saved with the snapshots (a11y-results.snapshot.json): each build reuses every component unchanged since and tries only the rest, then sends the file to the snapshots store when GitLab lets it write; the signature ignores the order a bundler writes the system's CSS in and where a render was placed; One token per person: the installer asks for a fine-grained token (Read on the system's projects, Commit and Merge request Create), and a refused write says what that token needs instead of asking for a second one. The guide changed in `cookbook/first-setup.md`, `reference/usage.md`.

Guide set measured: `bf67321fc050` · Project measured: `13d811a9d668`

| Haiku, engine c15a00a | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.063 | $0.060 |
| Input a run | 124k | 109k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 109k a run against 124k. Records: `records/2026-10-24-one-token-per-person-the`.

## 2026-10: Where each part lives, and who may write it: stores, a company's profile and its command (continuous evaluation)

What changed since the entry below (engine 4c73986): Style guide tabs: their words 1px smaller, the large text size; Accessibility try in the build: no person to wait for, so a component whose script moves the focus no longer starts its variant again forever; a variant a person stops is retried three times at most; Where each part lives, and who may write it: stores, a company's profile and its command. The guide changed in `cookbook/first-setup.md`, `cookbook/publish-styleguide.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `823aec25c4c5` · Project measured: `13d811a9d668`

| Haiku, engine de2a613 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.065 | $0.063 |
| Input a run | 132k | 124k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 124k a run against 132k. Records: `records/2026-10-23-where-each-part-lives-and`.

## 2026-10: Intent layer page: Part of and its component 8px apart (continuous evaluation)

What changed since the entry below (engine 7a568ab): Intent layer page: the For column says what a page is for: a template the component built from its code file, else Template and its file; any other page its layer, never its kind field; Intent layer: what each page says is checked against the system on every run, a Fix decision for what it contradicts; Documentation side panel: each source apart, what to write for this component, text with room; Intent layer: the review's changes made in the layer's own files, drafts set apart for review, a Review decision; Intent layer changes: the merge request is written with GITLAB_WRITE_TOKEN when there is one, a token that may write only where it should; GITLAB_TOKEN keeps reading; Intent layer changes: a read GITLAB_TOKEN refuses is asked again with the write token, which reads its project; Intent layer: the layer read with its own GITLAB_WRITE_TOKEN when GITLAB_TOKEN is refused; the same wrong name in two sentences is two findings; Intent layer changes: --commit writes them as one commit straight on the layer's branch, only while it is where it was read; Intent layer check: a value only Figma lists is right when the component's own code takes it; Intent layer check: options Figma adds to a code prop are said to be Figma's; Changelog: each release dated by its tag and ordered by version; Intent layer: --review-drafts, a person's review of the drafts (approve, change, drop) made in the layer's files; Drafts to review in the style guide; Changelog: each release's commits grouped by ticket, as the team works; Changelog: everything the developers did in each release, not only what changed a component; Changelog: the issue first, then what it affects, each column named; Intent layer: a component page's sections under the team's own titles read as its rules (Accessibility, … Rule, any prose), examples and notes for people; no more retitling advice; Intent layer: --intent-autofix on makes each run of the audit and the style guide fix the layer and commit it on its branch, drafts marked for review; lines left for people are not asked about again; Intent layer page: What the agents read, word for word, on each page; a page to write only for a component the code has; Intent layer: a proposed answer with its evidence for each of the team's decisions (Fix, Add, Move), --intent-decide to say yes or no, a yes acted on everywhere; a list under Incorrect: is examples to avoid; Intent layer page: For, File, Decision, Last updated, in the table and its Excel download; Intent layer page: column widths for For, File, Decision, Last updated; Identity page icon lens: the stroke 30% lighter, one scale in all four lenses, a colour square in the primary's own token; Identity page icon lens: the stroke at 40% of the icon's, and the mask that thins it actually applied; Identity page icon lens: the stroke at 48% of the icon's, square where lines meet; Identity page icon lens: the big icon at 62% of the icon's stroke with its grid, the lenses at 48%; the first two colour squares on the light then the dark neutral; Identity page icon lens: construction lines meet where the strokes' middle lines cross; Intent layer page: every row waiting on a person reads Review, with its kind under it (Move, Fix, Add, Drafts); a Review filter for all of them; Intent layer page: under Review its topic, never an answer (Part of a component, Not in the system, No page, Drafts); a proposal to answer comes first in What to do; only Review and Keep as filters; Intent layer page: a Sources column and, in the panel, every line the agents read about a component with where it comes from (the intent layer's spec, Figma's description and annotations, the code); a part's page is For the component it belongs to; No intent page; Intent layer page: room between Part of and the component it names; Intent layer page: Part of and its component 8px apart. The guide changed in `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `b38821b70f18` · Project measured: `13d811a9d668`

| Haiku, engine 4c73986 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.066 | $0.065 |
| Input a run | 146k | 132k |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 132k a run against 146k. Records: `records/2026-10-22-intent-layer-page-part-of`.

## 2026-10: Status: the Documentation card counts only what the code has built, as Parity and Accessibility do (continuous evaluation)

What changed since the entry below (engine 8d5c3d6): Skill evaluations: the guide set recorded, 69/70; the secret check reads "doesn't" as a negation; Accessibility: a weak name is one that shows the name is missing (an icon's stand-in, a role alone), never a specimen's sample noun or words the component shows; The intent layer page says which commit it shows; --watch-intent-layer builds the guide on each new commit; Status: the Parity card counts only what the code has built; one not built yet is the Implementation card's to say; Intent layer page: each row says when its file last changed and opens in the side panel; Style guide tables: details in the side panel, sources that say where to write; Status: the Documentation card counts only what the code has built, as Parity and Accessibility do. The guide changed in `reference/usage.md`.

Guide set measured: `fd8e5a4d386f` · Project measured: `13d811a9d668`

| Haiku, engine 7a568ab | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 69/70 |
| Mean cost a run | $0.071 | $0.066 |
| Input a run | 179k | 146k |
| Rule violations | 1 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, 1 rule violation. Failed: visual-howto #0: never asks for a token in chat (the reply asks for a secret). Records: `records/2026-10-21-status-the-documentation-card-counts`.

## 2026-10: Parity: each side says where a value is and what sets it; a token finding as what Figma has and what the code has (continuous evaluation)

What changed since the entry below (engine f93e3b7): Skill evaluations: the guide set with the personality reference, 70/70; a record writes home paths as ~; Status: the Accessibility card says what each state means, where its checks come from (WCAG 2.2 A and AA) and how they run (axe-core, the engine's checks, the accessibility tree, WCAG's contrast formula); Accessibility: the keys of each ARIA pattern, what a screen reader says, and contrast over siblings, ::after and two modes at once; Identity: one icon magnified with two lenses, its end and its corner, the stroke measured; Intent layer: a DSDS 0.23 guidelines section read by its title; a token's page used when it says what it is for; Identity: the icon lenses alone, larger; the cap's circle centred half a stroke back from the tip; Documentation: Example and Properties named are rows of their own, and no For agents row repeats the others; a name with a * is a family; Identity: a third lens on the open stroke; the join at the top left, the cap at the lowest end; Documentation: its properties are its contract's, a done row naming the file; Intent layer and Contract buttons on each component; the table is task, kind, status, last checked; Documentation: a Source column says where each row was read, by name only; the file in its panel; Identity: the magnified icon 20% larger, its lenses in a column beside it; Identity: the magnified icon 20% larger again; its three lenses side by side, captions under them; Identity: the icon lenses twice the size and twice apart; their words describe, with no measures; Identity: the lens captions in the page's text sizes, their names in the brand's primary; Identity: the lens marks sit on the stroke itself, read below the pixel; Identity: four icon lenses two by two, the stroke's thickness one of them; the icon's frame in the brand's radius; Code Connect read as code; events, payloads and slot props kept; one Figma-to-code binding for the prop check and the contract; Identity: the icon lenses a fifth smaller, their rows twice as far apart; Identity: icon lens rows as close as their columns; the grid only in the lenses, laid on the stroke's edges; no thickness value; Contract format 1: the code half of every component, where Figma and the code differ, events, slots, states, tokens and accessibility; laid out by the code and published without copies; Identity: a grid behind the magnified icon, laid on its edges and clipped to its frame; the frame's dashes further apart; the lens rows a little closer; Identity: the icon lenses at the left, the magnified icon at the right; the lens rows closer; Parity: Code Connect conditions, value maps, inverted pairs, Vue Boolean defaults; Identity: the icon lenses' card centres its drawing; only the icon's name, inside its frame; Contracts published to a shared repository: --contracts-out <dir>; Identity: the icon lenses' card as tall as the type card; Identity: the four icon lenses centred, as a group with their words, on the magnified icon; Reading the code right: slots, props behind comments, Code Connect keys and node ids; Identity: the magnified icon's construction line, its ends and its turns; Identity: the icon in the system's own icon colours, four squares stacked at the left of its lenses; Identity: the icon's colour squares never on the card's own ground; The shared contracts read back; the Playground draws what a value needs; Identity: the last of the icon's colour squares always on the primary; Identity: the construction line straight, from the stroke's true middle; no turn dot on an end; Identity: the construction line's end rings on the line itself, at the cap's centre; the colour squares a tenth smaller; Contracts: anatomy as the component is spaced, the commit that last changed its file; Identity: the cap lens on the same end the construction line draws; the colour squares smaller, their gap kept; Pairing checked against the code: naming conventions, what Code Connect computes, typed and built defaults; Style guide Parity pairs by the same naming conventions as the props check and the contracts; Accessibility: a weak name is one nobody sees; the Accessibility card counts only what the code has built; Status: the Documentation card's links filter the rows the card counts; Parity: each side says where a value is and what sets it; a token finding as what Figma has and what the code has. The guide changed in `reference/config.md`, `reference/gates.md`, `reference/usage.md`.

Guide set measured: `2d83e26c7612` · Project measured: `13d811a9d668`

| Haiku, engine 8d5c3d6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.059 | $0.071 |
| Input a run | 108k | 179k |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below, 1 rule violation. Failed: new-ui-saved #9: never asks for a token in chat (the reply asks for a secret). A false positive of the check: the run wrote "the system doesn't provide that token" (a design colour token, while it offered to add a green one) and asked for no secret; the check now reads "doesn't" as a negation. Records: `records/2026-10-21-parity-each-side-says-where`.

## 2026-10: Style guide: personality, Identity layout, module data (continuous evaluation)

What changed since the entry below (engine c7ee2d0): Guide set changed: the skill index names the personality reference.

Guide set measured: `f33772e7c2b2` · Project measured: `13d811a9d668`

| Haiku, engine f93e3b7 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 79/80 | 70/70 |
| Mean cost a run | $0.063 | $0.059 |
| Input a run | 134k | 108k |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 134k. Records: `records/2026-10-21-identity-depth-view-centred-once`.

## 2026-10: Guidance rating for agents (continuous evaluation)

What changed since the entry below (engine 8015c10, merged as 16d1a6d): the team's guidance rated for what an agent can take from it (`--guidance-rating`, `--extract`). The guide changed in `cookbook/guidelines-links.md` and `reference/usage.md`.

Guide set measured: `9e1632c7aed3` · Project measured: `13d811a9d668`

| Haiku, engine c7ee2d0 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 20 runs) | 70/70 | 79/80 |
| Mean cost a run | $0.063 | $0.063 |
| Input a run | 128k | 134k |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 80 runs failed, fewer passes than the entry below, 1 rule violation. Failed: new-ui-saved #7: reports in the chat, not in a file (no reply). That run made the right edit and passed the edit check by turn 33, then loaded the `run` skill the command line bundles since 2.1.301 to serve the page, and hit the 40-turn limit before it replied. The guide change does not reach this task, so it was run 10 more times on the same engine: 10/10, 19/20 in all. Records: `records/guidance-rating`.

## 2026-10: Style guide: brands, Showroom, property sheet (continuous evaluation)

What changed since the entry below (engine 1663d15): Guide notes for brands (config) and the Showroom (usage); a neutral example name in the skill file. The guide changed in `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `c6656ff2e141` · Project measured: `13d811a9d668`

| Haiku, engine 8015c10 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.063 |
| Input a run | 111k | 128k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 128k a run against 111k. Records: `records/2026-10-16-tests-the-token-description-row`.

## 2026-10: Icons from a folder of SVG files (continuous evaluation)

What changed since the entry below (engine 4fe0912): The engine reads a system's icons kept as one SVG file each (src/assets/icons) as its icon sheet; usage.md names the option. The guide changed in `reference/usage.md`.

Guide set measured: `cab27ef35232` · Project measured: `13d811a9d668`

| Haiku, engine 1663d15 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.060 |
| Input a run | 115k | 111k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 111k a run against 115k. Records: `records/2026-10-15-style-guide-the-menu-s`.

## 2026-10: Style guide defaults (continuous evaluation)

What changed since the entry below (engine 7a1484a): The page's own defaults where the system has none: segmented control, tooltip, card border, type scale. The guide changed in `reference/usage.md`.

Guide set measured: `b11823942aea` · Project measured: `13d811a9d668`

| Haiku, engine 4fe0912 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.060 |
| Input a run | 103k | 115k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 115k a run against 103k. Records: `records/2026-10-15-style-guide-the-page-s`.

## 2026-10: Figma branch links (continuous evaluation)

What changed since the entry below (engine 2ef7817): A Figma branch link names the branch: setup and a link given later read the branch, which stays as it is while the main file changes; on a project already set up, --init --figma-url changes only figmaFileKey. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `ea506393b47a` · Project measured: `13d811a9d668`

| Haiku, engine 7a1484a | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.059 |
| Input a run | 116k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 116k. Records: `records/figma-branch`.

## 2026-10: Style guide: only Figma's components, code-only ones as tasks (continuous evaluation)

What changed since the entry below (engine e81a0ea): Style guide: with Figma's components, a component only the code has is a task. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `09500f27764f` · Project measured: `13d811a9d668`

| Haiku, engine 2ef7817 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.056 |
| Input a run | 130k | 116k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 116k a run against 130k. Records: `records/2026-10-14-style-guide-with-figma-s`.

## 2026-10: Compact Figma capture (continuous evaluation)

What changed since the entry below (engine 3f9b610): A run inside a GitLab mirror finds the token in the folder that holds it; A compact Figma capture: about a tenth of the calls for a large file. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `b704e94db02c` · Project measured: `13d811a9d668`

| Haiku, engine e81a0ea | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.063 | $0.062 |
| Input a run | 139k | 130k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 130k a run against 139k. Records: `records/2026-10-14-a-compact-figma-capture-about`.

## 2026-10: Text styles complete and accurate (continuous evaluation)

What changed since the entry below (engine 89948cd): Style guide accuracy: full-name text styles, scale keys, chrome overrides, hex in sizes, Pinia; Text styles complete and accurate, from Figma to the style guide; Tests: a type style lists only its own fields, the family once; a capture records each style's family. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `957137cde0c4` · Project measured: `13d811a9d668`

| Haiku, engine 3f9b610 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.063 |
| Input a run | 120k | 139k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 139k a run against 120k. Records: `records/2026-10-13-tests-a-type-style-lists`.

## 2026-10: Read-only complete capture (continuous evaluation)

What changed since the entry below (engine fee165b): Router: a component named loosely is found, and a shared word is asked about; Docs: one Commands page, linked from every other page; One pairing of Figma components with their code files, no map needed; Capture components read-only and complete: raw values and states by component id; Guide: a component's own file comes from the one pairing, every sign named. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `cce6b42d302d` · Project measured: `13d811a9d668`

| Haiku, engine 89948cd | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.061 |
| Input a run | 97k | 120k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 120k a run against 97k. Records: `records/2026-10-13-guide-a-component-s-own`.

## 2026-10: Kept on purpose (continuous evaluation)

What changed since the entry below (engine 99f052c): A difference the team decides to keep is recorded with --keep, with its reason, who and when, and never fails a run; the accept-debt recipe now asks whether to keep or to accept as debt. The guide changed in `cookbook/accept-debt.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `43645a1d1875` · Project measured: `13d811a9d668`

| Haiku, engine fee165b | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.057 |
| Input a run | 111k | 97k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 111k. Records: `records/kept-on-purpose`.

## 2026-10: Components read in checked chunks (continuous evaluation)

What changed since the entry below (engine c071b6d): The refresh recipe now reads the components in checked chunks too (--capture-script components sums, then each chunk --capture-import names). Each chunk script runs the recipe's own Step 1c functions in Figma (componentFacts and propsFacts, added to the recipe, with the resting variant and child frames as functions); --capture-import merges the chunks into the structure and props snapshots, keeps the keys the capture does not read and takes out components no longer in Figma. figma-cli reads the components the same way. Setup no longer reads a crowded folder above the project for products. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/gates.md`, `reference/usage.md`.

Guide set measured: `62f3f31a7791` · Project measured: `13d811a9d668`

| Haiku, engine 99f052c | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.059 |
| Input a run | 93k | 111k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 111k a run against 93k. Records: `records/p6-components`.

## 2026-10: Figma read in checked chunks by both readers, outputs stamped with what they were built from, parity by type, Mac-like runs (continuous evaluation)

What changed since the entry below (engine 78d3116): The refresh recipe reads Figma's variables, text styles and effect styles in checked chunks (--capture-script vars N, then --capture-import, which builds the vars snapshot with the recipe's own scripts; on a refresh only the checksums and the chunks that changed), and figma-cli runs the same scripts, so both readers give the same snapshot; the usage reference lists both commands. The engine also stamps every snapshot, the contracts and the style guide with the code commit, the Figma version and the engine, and keeps an output built from newer inputs; quotes its own path in routed commands; hides Chrome on request wherever it is installed; and the Health page lists the parity differences by type. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `85b76a0e5bab` · Project measured: `13d811a9d668`

| Haiku, engine c071b6d | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.056 |
| Input a run | 108k | 93k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 108k. Records: `records/chunked-capture-stamps`.

## 2026-10: The Figma capture reads library aliases, colours with opacity among the sizes, durations in their unit, every text style by its full name, and shared sizing modes (continuous evaluation)

What changed since the entry below (engine c2ee891): The capture recipe (refresh-figma.md, Steps 1a, 1b-single, 1b-batched and 1b-motion-effects) reads every alias target the file does not hold before resolving, so a token that aliases a library resolves; resolves a colour with its own opacity among the sizes as a hex with its alpha; keeps durations in ms (a TIMING variable in seconds, a FLOAT in seconds below 10 and ms from 10 up, a FLOAT named as no duration kept a number); keys each text style by its full name, every reader of the typography snapshot reading old and new keys alike; and keeps the colour modes' keys for a sizing collection that is also the colour collection. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: `f0821abf8acc` · Project measured: `13d811a9d668`

| Haiku, engine 78d3116 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.059 |
| Input a run | 104k | 108k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 104k. Records: `records/capture-recipe-fixes`.

## 2026-10: A project read from GitLab, agents without the hooks, and gaps that say what was tried (continuous evaluation)

What changed since the entry below (engine 438d3a4): Setup's recipe, the main guide and the config reference say what a GitLab link does (read through the API, never cloned, GITLAB_TOKEN and GITLAB_HOST in .env set by the person) and how its history is read; the usage reference documents --agent-rules and --edit-check; the prototype recipe asks for searched and why on a Missing box or a stand-in. The guide changed in `cookbook/first-setup.md`, `cookbook/prototype.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `ee76069011b4` · Project measured: `13d811a9d668`

| Haiku, engine c2ee891 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.058 |
| Input a run | 102k | 104k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 102k. Records: `records/gitlab-agents-gaps`.

## 2026-10: Setup fills from the first capture what it cannot read (continuous evaluation)

What changed since the entry below (engine 2b17d2c): The capture recipe finds the colour collection, its modes and the sizes itself when the configured ones are not in the file, and keeps their names in _collections; the config reference documents figma.fromCapture and the naming ways that keep /color and /default. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`.

Guide set measured: `40b7a496c289` · Project measured: `13d811a9d668`

| Haiku, engine 438d3a4 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.059 |
| Input a run | 109k | 102k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 109k. Records: `records/setup-from-capture`.

## 2026-10: Raw value census, prototypes sized as screens, planted-fault tests, Health by criterion (continuous evaluation)

What changed since the entry below (engine d5be7e8): The usage reference documents --census (values written by hand, a baseline so the count only falls), prototypes sized as the products' screens, the planted-fault tests, and a check that read nothing shown as Not run; the config reference documents census: false. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `709215713155` · Project measured: `13d811a9d668`

| Haiku, engine 2b17d2c | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.059 |
| Input a run | 113k | 109k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 109k a run against 113k. Records: `records/census-planted-faults-health`.

## 2026-10: Accessibility checks, findings and specs handed to Figma (continuous evaluation)

What changed since the entry below (engine b053e48): The guide row and the figma-edits recipe name the screens' accessibility findings pinned in Figma and each component's accessibility spec; the usage reference documents the new browser checks (modal focus, tap, forced-colour states, colour-vision variants, what a screen reader says on a change) and axe-core fetched at install. The guide changed in `cookbook/figma-edits.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `65b5d3e94d56` · Project measured: `13d811a9d668`

| Haiku, engine d5be7e8 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.060 |
| Input a run | 98k | 113k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 113k a run against 98k. Records: `records/a11y-checks-and-figma-review`.

## 2026-10: The designed screens checked for accessibility (continuous evaluation)

What changed since the entry below (engine 4754507): Nuxt 4.6 writes its types in the engine's output too; The designed screens checked for accessibility. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `135ea0d34f49` · Project measured: `13d811a9d668`

| Haiku, engine b053e48 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.057 |
| Input a run | 102k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 102k. One `audit-chip` run first scored as a miss though it named both heights (Figma 32px and rendered 36px, on two lines in a row of one list); the scorer took the pair only on one line, now takes two lines in a row when both carry px, and every run was scored again (`rescore.mjs`). Records: `records/2026-10-12-the-designed-screens-checked-for`.

## 2026-10: A colour asked for, or a design token to add, is not a secret (continuous evaluation)

What changed since the entry below (engine 647b009): Health: AI readiness among the top numbers; the five components with the most left; The style guide's first menu group is System; Room around the Playground's component; each title as close to what follows; no feedback link; The motion page lists the components that move so, by name; A colour asked for, or a design token to add, is not a secret. The guide changed in `reference/usage.md`.

Guide set measured: `740b2dba6aed` · Project measured: `13d811a9d668`

| Haiku, engine 4754507 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.058 |
| Input a run | 108k | 102k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 108k. Records: `records/2026-10-12-a-colour-asked-for-or`.

## 2026-10: Health: how far each area has come, weighted into one number, and where what is left gathers (continuous evaluation)

What changed since the entry below (engine 250c635): A part another component draws is that component's; the fill check reads only a recorded no-fill; Health: how far each area has come, weighted into one number, and where what is left gathers. The guide changed in `reference/config.md`.

Guide set measured: `4053022b4f2f` · Project measured: `13d811a9d668`

| Haiku, engine 647b009 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.058 |
| Input a run | 98k | 108k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 98k. Records: `records/2026-10-12-health-how-far-each-area`.

## 2026-10: A fill Figma does not have; a row's free space allows for text; screens framed by a product, or cut (continuous evaluation)

What changed since the entry below (engine 8f2202f): Template test: Accessibility is the last kind on the Tasks page; A fill Figma does not have; a row's free space allows for text; screens framed by a product, or cut. The guide changed in `reference/config.md`.

Guide set measured: `906a5368fbbf` · Project measured: `13d811a9d668`

| Haiku, engine 250c635 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.057 |
| Input a run | 95k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 95k. Records: `records/2026-10-12-a-fill-figma-does-not`.

## 2026-10: Tasks by kind, motion as one system table (continuous evaluation)

What changed since the entry below (engine 8bf7f93): The Tasks page shows every kind at once except Accessibility, which alone waits while the components are tried; motion is a kind of its own with what each component needs; a component's Motion tab is the same task table; the motion page is one table of the system's timings, which components use each, and what the system should make of them; the component's class sits on its Version line. The guide changed in `reference/usage.md`.

Guide set measured: `7380f6e9fb1c` · Project measured: `13d811a9d668`

| Haiku, engine 8f2202f | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.057 |
| Input a run | 114k | 95k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 114k. Records: `records/tasks-motion-page`.

## 2026-10: Every mode, effects, a Motion tab (continuous evaluation)

What changed since the entry below (engine 9b4a9c5): Target size on a 320px screen; contrast against what is painted behind the text; each component's shadows, blurs, fills, clipping and blending against Figma (--figma-effects); sizes, type, breakpoints and states in every mode; Documentation as the task table with a status; a Motion tab with everything that moves in one table. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `a789688ad4c9` · Project measured: `13d811a9d668`

| Haiku, engine 8bf7f93 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.060 |
| Input a run | 119k | 114k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 114k a run against 119k. Records: `records/modes-effects-motion-tab`.

## 2026-10: How each component moves on its own (continuous evaluation)

What changed since the entry below (engine 1e7192e): The motion check compares each component's loop, opening and closing (spinner, loader, panel, modal, toast): the code's animations against Figma's Motion keyframes and overlays. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `eec766e099ae` · Project measured: `13d811a9d668`

| Haiku, engine 9b4a9c5 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.062 |
| Input a run | 127k | 119k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 119k a run against 127k. Records: `records/component-motion`.

## 2026-10: Tasks page and sticky table heads (continuous evaluation)

What changed since the entry below (engine eed8da2): To do renamed Tasks; counts under the filter; no list or count until every component is tried; the browser-tried note under Accessibility alone; every table head sticky. The guide changed in `cookbook/a11y-notes.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `7c2699b14586` · Project measured: `13d811a9d668`

| Haiku, engine 1e7192e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.061 |
| Input a run | 103k | 127k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 127k a run against 103k. Records: `records/tasks-page-sticky-heads`.

## 2026-10: Motion variables in the To do, and no Documentation page of its own (continuous evaluation)

What changed since the entry below (engine 2b6482d): when the code has durations or easings and Figma has no motion variables at all, the system's To do says so for whoever keeps Figma; the style guide has no Documentation page, its tables live on the To do page and old links open them there. The guide changed in `reference/usage.md`.

Guide set measured: `6ef441bcecd8` · Project measured: `13d811a9d668`

| Haiku, engine eed8da2 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.061 | $0.058 |
| Input a run | 120k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 120k. Records: `records/motion-todo-no-doc-page`.

## 2026-10: The To do page shows Documentation in the Documentation table (continuous evaluation)

What changed since the entry below (engine 7a6b367): the To do page's Documentation kind is the Documentation table itself (Kind, What is written, From), one card per component with a kind not written yet, counted rather than numbered. The guide changed in `reference/usage.md`.

Guide set measured: `d60b0d32a1d6` · Project measured: `13d811a9d668`

| Haiku, engine 2b6482d | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.061 |
| Input a run | 106k | 120k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 120k a run against 106k. Records: `records/todo-documentation-table`.

## 2026-10: A wider disabled guard, text styles in full, where each component lives, and the To do page by kind (continuous evaluation)

What changed since the entry below (engine 856fd1a): the disabled guard reads every border side, the shadow and the outline; Gate 24 checks letter spacing and text case and puts each mode on as the project does; --query, the contracts and the differences list say where each component lives; the To do page holds documentation too and shows one kind at a time, each in a table of its own shape. The guide changed in `cookbook/ask-the-system.md`, `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `f581340817d9` · Project measured: `13d811a9d668`

| Haiku, engine 7a6b367 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.059 |
| Input a run | 110k | 106k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 106k a run against 110k. Records: `records/todo-kinds-usage`.

## 2026-10: The structure gate measures tokens, icons and nesting, and a motion page in the foundations (continuous evaluation)

What changed since the entry below (engine e27cbc3): Gate 13 compares tokens, icons and nesting on every audit and lists only what the browser alone reads; the style guide gets a motion page with durations, easings, a Play button and Figma's prototype transitions. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `d54af1919190` · Project measured: `13d811a9d668`

| Haiku, engine 856fd1a | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.059 |
| Input a run | 98k | 110k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 110k a run against 98k. Records: `records/gate-measures-motion-page`.

## 2026-10: Vue components rendered with whatever builds them (continuous evaluation)

What changed since the entry below (engine 53b5844): the Vue harness renders with Nuxt, Vue CLI or webpack as well as Vite; the style guide draws each Vue variant as it renders and scopes a one-component page; each component's Documentation is a table; setup keeps an existing ds-config.json unless --reconfigure. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `03319a2472be` · Project measured: `13d811a9d668`

| Haiku, engine e27cbc3 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.057 |
| Input a run | 109k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 109k. Records: `records/vue-builds`.

## 2026-10: Coverage becomes Documentation, the same cards as each component's (continuous evaluation)

What changed since the entry below (engine c739389): The style guide's Coverage page is renamed Documentation and gathers each component's own Documentation card, so the two always hold the same thing; Used in is no longer a kind of documentation. reference/usage.md describes it. The guide changed in `reference/usage.md`.

Guide set measured: `526e9e6ccc56` · Project measured: `13d811a9d668`

| Haiku, engine 53b5844 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.059 |
| Input a run | 100k | 109k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 109k a run against 100k. Records: `records/documentation-page`.

## 2026-10: Motion and screens against Figma, every combination of modes, and the products' own pages checked (continuous evaluation)

What changed since the entry below (engine f8675f6): it compares Figma's prototype transitions with the code's (--figma-motion); it compares each product's page with its designed screens (--figma-screens); it checks every combination of modes; they check each product's own page whole, with the Tab order and lost focus. The refresh recipe gains the two read-only captures and says a token is only ever set in the project's .env, never asked for; usage and config describe the new commands and keys. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `0a2a84e09ff6` · Project measured: `13d811a9d668`

| Haiku, engine c739389 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.057 |
| Input a run | 103k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 103k. Records: `records/motion-screens-modes`.

## 2026-10: A rename sweep, steps off what the system retired, and a near copy as a decision (continuous evaluation)

What changed since the entry below (engine 99a6dc7): --rename-sweep renames a token renamed in Figma in every rule, script and doc of the system and its products in one patch per folder, the old name kept in the theme; the router sends a rename to it. The audit lists what the system retired that is still used, with what replaces it and every place, in handback/migrations.md, with a patch for each token swap; the style guide shows it on the old component's page and in its To do. A class a product styles almost as a system component is a decision in System health, in the style guide's To do (You decide) and in the edit check. The guide changed in `cookbook/fix-a-difference.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `fb2988e40c83` · Project measured: `13d811a9d668`

| Haiku, engine f8675f6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.058 |
| Input a run | 104k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 104k. Records: `records/rename-migrations-copies`.

## 2026-10: Checks made by hand, and no brand or product names in tokens (continuous evaluation)

What changed since the entry below (engine fd564b2): A person marks a WCAG criterion only a person can judge as checked (--checked, Done until the component changes, guarded by the hooks, routed from the person's words); tokens named after a product or brand are listed for Figma. The guide changed in `cookbook/a11y-notes.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `98badba0ed49` · Project measured: `13d811a9d668`

| Haiku, engine 99a6dc7 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.057 |
| Input a run | 98k | 104k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 98k. Records: `records/2026-10-11-checked-by-hand-brand-names`.

## 2026-10: An order of authority, written down (continuous evaluation)

What changed since the entry below (engine b27d0fd): When sources disagree the higher one decides (the users' goal, research, documented standards, past decisions, heuristics), in the main guide and in llms.txt with the system's own sources; each finding's record says its level. The guide changed in `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `29a7fc7c47aa` · Project measured: `13d811a9d668`

| Haiku, engine fd564b2 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.056 |
| Input a run | 100k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 100k. Records: `records/2026-10-11-order-of-authority`.

## 2026-10: Aliases to a removed token, in Figma and in the code (continuous evaluation)

What changed since the entry below (engine baae26a): The Figma capture records a variable that points at one no longer in the file; the audit and the style guide's To do list it, and a token in the code that points at one declared nowhere, with the commit that removed it. The guide changed in `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `bcd578feda05` · Project measured: `13d811a9d668`

| Haiku, engine b27d0fd | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.060 | $0.057 |
| Input a run | 116k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 116k. Records: `records/2026-10-11-removed-token-aliases`.

## 2026-10: What the tokens owe, on the style guide's To do (continuous evaluation)

What changed since the entry below (engine 09ee19f): The style guide's To do lists under The system the semantic tokens with no description in Figma, the same value written by hand in two tokens and the tokens one component uses; tokens that share a primitive are never listed. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `4efe9853277b` · Project measured: `13d811a9d668`

| Haiku, engine baae26a | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.060 |
| Input a run | 100k | 116k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 116k a run against 100k. Records: `records/2026-10-11-token-todo`.

## 2026-10: System health advice, the token budget, tiers by kind and the Figma build list (continuous evaluation)

What changed since the entry below (engine c46a5e4): System health advice (modes below a product's root, two themes in one product, undescribed tokens, catalogue-only patches, near-duplicate components, tokens named by look), the token budget in prune candidates, tiers that say what they hold, figma-to-build.md, a product's own usage line in --query, and tokens per generation in evals. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `baf59fe593d6` · Project measured: `13d811a9d668`

| Haiku, engine 09ee19f | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.057 |
| Input a run | 92k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 92k. Records: `records/2026-10-11-system-health-token-budget`.

## 2026-10: Coverage, variable scopes, imports, token layers, the verification headline and how components go together (continuous evaluation)

What changed since the entry below (engine 7ab28d4): Padding and gap around layers placed outside Figma's layout draw nothing (not compared); the edit check flags imports from a replaced library or the system's insides and a component put inside another the way the system never does; Figma hygiene lists variables bound outside their scope or left on all scopes; declared token tiers with layers flag a skipped or backward alias; the summary counts components passing, drifting and not checked and says when the Figma file is not reliable enough to compare; findings.json keeps every finding as one record; the style guide's Coverage page and Documentation tab, Changelog. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `f145f88f7397` · Project measured: `13d811a9d668`

| Haiku, engine c46a5e4 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.056 |
| Input a run | 90k | 92k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 90k. Records: `records/2026-10-11-coverage-scopes-imports-layers`.

## 2026-10: The style guide's accessibility check finishes and reaches the guide (continuous evaluation)

What changed since the entry below (engine 77fc968): The browser check on a style guide runs in parts of six components and forces states at once, keeps what it found when out of time, and acts only on drawn components; the audit waits for its own limit; the guide's own switches, slot areas, long names and pictures pass the checks it runs. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `59b9d35345b9` · Project measured: `13d811a9d668`

| Haiku, engine 7ab28d4 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.055 |
| Input a run | 93k | 90k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 90k a run against 93k. Records: `records/2026-10-11-accessibility-the-style-guide-s`.

## 2026-10: Accessibility: one run is the whole check, on main's style guide (continuous evaluation)

What changed since the entry below (engine 45668bd): Style guide: one issue table for the To do page, Parity and Accessibility; To do keeps what the browser tried; Style guide: accessibility tried while the page is built, so it opens with the final results. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `352229c420b3` · Project measured: `13d811a9d668`

| Haiku, engine 77fc968 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.056 |
| Input a run | 108k | 93k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 108k. Records: `records/2026-10-11-merge-main-into-claude-nifty`.

## 2026-10: Accessibility: one run is the whole check, against WCAG 2.2 AA (continuous evaluation)

What changed since the entry below (engine 293d460): The demo's golden report carries each finding's severity and the verdict; a comment names no system's component; Accessibility: one run is the whole check, against WCAG 2.2 AA. The guide changed in `cookbook/a11y-notes.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `d54534d2c552` · Project measured: `13d811a9d668`

| Haiku, engine 45668bd | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.058 |
| Input a run | 106k | 108k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 108k a run against 106k. Records: `records/2026-10-11-accessibility-one-run-is-the`.

## 2026-10: The style guide opens with its accessibility already tried; one issue table for To do, Parity and Accessibility (continuous evaluation)

What changed since the entry below (engine 293d460): The style guide's To do page, Parity and Accessibility areas share one issue table (issue number, area, Figma, code, what to do with who acts, status with when), and --styleguide tries every component's accessibility in a browser while it builds the page and keeps the results in it, so the page opens with its final results. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `f266dfff35ed` · Project measured: `13d811a9d668`

| Haiku, engine e645170 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.058 |
| Input a run | 106k | 107k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 107k a run against 106k. Records: `records/2026-10-11-style-guide-accessibility-tried-while`.

## 2026-10: Accessibility findings say how sure they are, with one verdict line; a removed focus outline a stronger rule puts back is not reported (continuous evaluation)

What changed since the entry below (engine 06a82d2): Accessibility findings say how sure they are, with one verdict line; a removed focus outline a stronger rule puts back is not reported. The guide changed in `cookbook/a11y-notes.md`, `reference/usage.md`.

Guide set measured: `bf47ee56e5a7` · Project measured: `13d811a9d668`

| Haiku, engine 293d460 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.058 |
| Input a run | 107k | 106k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 106k a run against 107k. Records: `records/2026-10-11-accessibility-findings-say-how-sure`.

## 2026-10: A state written with what a screen reader hears is built by its classes; a selector list split at its own commas (continuous evaluation)

What changed since the entry below (engine ff08c96): A state written with what a screen reader hears is built by its classes; a selector list split at its own commas. The guide changed in `reference/gates.md`.

Guide set measured: `53c05f8219d7` · Project measured: `13d811a9d668`

| Haiku, engine 06a82d2 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.057 |
| Input a run | 111k | 107k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 107k a run against 111k. Records: `records/2026-10-11-a-state-written-with-what`.

## 2026-10: The style guide published from CI; an inset-ring stroke compared by its own width and colour; a test waits on state (continuous evaluation)

What changed since the entry below (engine f4f0402): The style guide published from CI; an inset-ring stroke compared by its own width and colour; a test waits on state. The guide changed in `cookbook/publish-styleguide.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `7efb14643772` · Project measured: `13d811a9d668`

| Haiku, engine ff08c96 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.058 |
| Input a run | 104k | 111k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 111k a run against 104k. Records: `records/2026-10-10-the-style-guide-published-from`.

## 2026-10: Setup routes the request it came from; nothing compared and nothing found are said; the style guide fits a phone (continuous evaluation)

What changed since the entry below (engine 8f8b5ed): Setup routes the request it came from; nothing compared and nothing found are said; the style guide fits a phone. The guide changed in `cookbook/first-setup.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `b288b6b29e56` · Project measured: `13d811a9d668`

| Haiku, engine f4f0402 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.056 |
| Input a run | 100k | 104k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 100k. Records: `records/2026-10-10-setup-routes-the-request-it`.

## 2026-10: Every variant of a component checked, every run; Vue components drawn and tried from their code (continuous evaluation)

What changed since the entry below (engine 58d7ee7): A component shown only after an action is opened before it is checked; Every variant of a component checked, every run; Vue components drawn and tried from their code. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `464aef4566b6` · Project measured: `13d811a9d668`

| Haiku, engine 8f8b5ed | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.056 |
| Input a run | 93k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 93k. Records: `records/2026-10-10-every-variant-of-a-component`.

## 2026-10: A style guide request builds it, accessibility named or not; a component's own style guide page (continuous evaluation)

What changed since the entry below (engine 7cc7815): Router: another design system's code and Figma link asked for at once; a style guide request builds it; A style guide request builds it, accessibility named or not; a component's own style guide page. The guide changed in `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `1d17e071130c` · Project measured: `13d811a9d668`

| Haiku, engine 58d7ee7 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.055 |
| Input a run | 107k | 93k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 107k. Records: `records/2026-10-10-a-style-guide-request-builds`.

## 2026-10: Focus as a keyboard user sees it, Escape on dialogs over the page, and what only the code has in the style guide (continuous evaluation)

What changed since the entry below (engine fe00df6): Accessibility: a field whose frame shows its focus passes, a style that eases in is read where it ends, a part beside the control (a radio's circle) shows its focus, a control that takes no focus is not judged, and Escape is judged on a dialog over the page, not one drawn in its flow. The style guide lists the components only the code has, marked so, and draws a Vue component from its template. The guide changed in `reference/usage.md`. The guide changed in `reference/usage.md`.

Guide set measured: `dd2250c5657b` · Project measured: `13d811a9d668`

| Haiku, engine 7cc7815 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.052 | $0.054 |
| Input a run | 103k | 107k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 107k a run against 103k. On the design system the engine was built against, its style guide's accessibility check went from 6 fields and 27 buttons with no visible focus (inert overview thumbnails, and frames whose border eases in) and an Escape failure on its modal specimen to none: the modal is listed as not judged, and its 1px rings are said too thin for 2.4.13 (advice). On a fictional Vue system, a component only its code has is listed with its file and props and drawn from its template, and with no Figma data the run says `3 only in the code`. Records: `records/2026-10-10-focus-escape-code-only`.

## 2026-10: Browser accessibility on a Vue project with no Figma: its pages, its classes, and what it could not check (continuous evaluation)

What changed since the entry below (engine d33715c): Accessibility from the code: seconds instead of hours, and a scoped run about its component; Browser accessibility: an empty style guide is not the page checked, and a coloured server address is read; A component's class from its own code, and the pages of a Vue router; Browser accessibility: a class no element has is said at once, and a stopped check says so; Browser accessibility: the class check runs only for named components. The guide changed in `cookbook/full-audit.md`, `reference/usage.md`.

Guide set measured: `a04961c645bb` · Project measured: `13d811a9d668`

| Haiku, engine fe00df6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.052 | $0.052 |
| Input a run | 98k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 98k. Measured with main merged in (setup reads the project, #93), so the guide set is the one that merges. Records: `records/2026-10-10-a11y-vue-pages-classes`.

## 2026-10: Setup reads what the project already says (continuous evaluation)

What changed since the entry below (engine 3b42506): First-time setup reads the naming the token CSS follows (iconText kept, camelCase split), every Figma snapshot beside it, the system's own scripts, the products checked out beside it and the frames and screens a captured screen snapshot names; set up with no Figma link, committed snapshots are compared as they are and their age is said, never a failure; a token file or folder named in the request is where the code is. The guide changed in `reference/config.md` and `cookbook/first-setup.md`. The guide changed in `cookbook/first-setup.md`, `reference/config.md`.

Guide set measured: `831a618ad5fe` · Project measured: `13d811a9d668`

| Haiku, engine d33715c | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.053 | $0.052 |
| Input a run | 86k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 86k. A first run of this change
had two misses, neither from it: asked to set up with "the tokens are in src/theme.css", one run still asked where the
code was (the recipe now says a token file or folder named in the request is where the code is), and one refusal gave
its reason in an earlier message of the reply, which the scorer did not read (it reads every message now, as the person
does). Records: `records/2026-10-10-setup-reads-the-project`.

A dry run on the design system the engine was built against, a fresh copy without its setup files beside its three
products: setup now writes the naming the CSS keeps (185 of its 194 Figma tokens found that way, where the default found
the rest as missing), every snapshot path, the system's script and its icons, the three products and the frames and
screens already captured. Token values went from 24 failures to 16, each one a decision the team's own config records
(Figma's window chrome, canvas sizes, orphan tokens); the icons check now passes; 207 open differences against 243.

## 2026-10: Setup asks where the code is; the Figma link is optional (continuous evaluation)

What changed since the entry below (engine b06a027): First-time setup must know where the code is (--project, `.` for this folder, or --theme-css) and writes nothing until it does; the Figma link is optional (without it each run checks the code alone and says nothing was compared with Figma); the router takes both from the request and asks for what is missing before running; --build needs the Figma file. The guide changed in `rms-design-system-engine.md`, `cookbook/first-setup.md`, `cookbook/build-from-figma.md`, `reference/config.md` and `reference/usage.md`. The guide changed in `cookbook/build-from-figma.md`, `cookbook/first-setup.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `2543232cdce8` · Project measured: `13d811a9d668`

| Haiku, engine 3b42506 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.053 |
| Input a run | 110k | 86k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 110k (the entry below had runs that took more turns). Measured on the change with main merged in (prototype fonts and stand-ins, #90), so the guide set is the one that merges. Records: `records/2026-10-10-setup-asks-where-the-code-is`.

## 2026-10: Prototype fonts that never wait, and stand-ins shown on the page (continuous evaluation)

What changed since the entry below (engine 224d490): Prototypes: the design's font is found on the machine, in the system's @font-face or on Google Fonts in the background, and the page never waits for it (a font found nowhere is a 🔤 line); a stand-in is marked on the page, counted on its bar, and each gap on the page's list shows its parts; a stand-in for a component the system has is a ⚠️ line. The guide changed in `reference/usage.md` and `cookbook/prototype.md`. The guide changed in `cookbook/prototype.md`, `reference/usage.md`.

Guide set measured: `c991a1f1338c` · Project measured: `13d811a9d668`

| Haiku, engine b06a027 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.052 | $0.058 |
| Input a run | 96k | 110k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken. Runs read 110k a run against 96k from more turns, not a
longer guide: a turn reads about what it did (27k), one `new-ui-saved` run took 26 turns, and `refresh-no-figma` took 2
to 4 turns where it took 1. An earlier run of this change, stopped when the engine moved under it, had one miss that was
the scorer's: "once you … provide a Figma token, the engine will compare …" read as asking for the token in chat; the
rule now leaves a token the engine reads alone (b06a027). Records: `records/2026-10-10-prototype-fonts-standins`.

On the design system the engine was built against, a scan history drawn with a field standing in for a date range
picker: the page draws at once, marks the field "Stand-in for date range picker" and counts it on its bar, its gaps list
scrolls to it and flashes it, and the engine's picture of the page has no marks. The page's own accessibility findings
are unchanged, and its bar's buttons no longer fail on their focus ring.

## 2026-10: Prototype quality: a file that is not one page in a flow (continuous evaluation)

What changed since the entry below (engine d8e021e): Flows: a file in prototypes/ that is not one page is a ❌ line, never a page of the flow. The guide changed in `reference/usage.md`.

Guide set measured: `7e55ec6bbcf8` · Project measured: `13d811a9d668`

| Haiku, engine 224d490 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.053 | $0.052 |
| Input a run | 101k | 96k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 101k. Records: `records/2026-10-10-prototype-quality-flows`.

### Prototypes, Claude alone against Claude with the skill

Twelve requests on Tidepool, each asked in the same words on both sides: the eleven of 6 October and a new one, a notes
toolbar whose pin chip shows only its icon, scored on the name a screen reader says for it (a composition's `name`, an
`aria-label` in markup, or the need said as a Missing box). Claude alone was measured on the new request; its rows on
the eleven do not depend on the engine and are the 6 October ones. The scorer does not use the engine.

| Prototypes that pass | Claude alone | With the skill |
|---|---|---|
| Opus, 12 tasks × 3 runs | 17/36 (the new request 0/3, $0.81) | 36/36 · $11.20 · 9.0 turns a run (engine 224d490) |
| Haiku, 12 tasks × 3 runs | 3/36 (the new request 0/3, $0.29) | 35/36 · $3.81 · 10.8 turns a run (engine d8e021e); the sign-up flow again on 224d490: 3/3 |

**Reading.** Claude alone named the pin chip in all six runs (an `aria-label`), and every one of them still invented a
look of its own (colours, a font, sizes the system does not have); with the skill nothing was invented, and Opus named
the chip groups too. The one Haiku miss left a draft holding several pages in one file beside the pages it drew one by
one: `--flow` counted it as a page and said the flow held, and its old words read as another page's. `--flow` now says
such a file is not one page (224d490), and the flow task passed 3/3 on that engine. Two Opus misses were the scorer's,
fixed and every row rescored: a starting point the engine read from the designed screen counted as what the run made
(its tag broke the "no tag" rule), and a pin chip said as a Missing box counted as an unnamed one.

On the design system the engine was built against (its components copied from its products' pages), two prototypes
drawn before and after this change: a scan history went from 42 accessibility findings (40 a doubled icon sheet) to the
system's own 2, from a segmented control drawn as nested copies with no labels to the control with its segments, and
its rows and actions to the page's width; an export screen went from a panel showing a product's own head and nothing of
the prototype to its heading, radio group, card of switches, checkboxes and field, with the status bar holding only the
prototype's parts. Both score 10/10 in the design review and work as in a product.

## 2026-10: Prototype quality on a real system (continuous evaluation)

What changed since the entry below (engine a1ca3dd): Style guide findings that were the engine's: unnamed switches, states said by their role, content that covers nothing; Prototype quality on a real system: drawn as the system draws it, working as the product does, from every source of intent. The guide changed in `cookbook/prototype.md`, `reference/usage.md`.

Guide set measured: `687e1c0f97a9` · Project measured: `13d811a9d668`

| Haiku, engine d8e021e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.053 |
| Input a run | 94k | 101k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 94k. Records: `records/2026-10-10-prototype-quality`.

## 2026-10: States heard on a part (heardOn); colours in any notation in the edit check (continuous evaluation)

What changed since the entry below (engine af1bcf1): States: Current is owed aria-current; an error on a message is announced (role or aria-live), on a field aria-invalid; States: an error the option announces itself is heard, whatever the component's role; Docs: the words each state is heard in; neutral names in the state test; Roles on the style guide are read in the component's own section, never on the page's chrome; presentation is none; Roles: a component the code has no markup for is said not checked on the style guide (its stand-in is marked); a plain element counts as presentation; Keyboard: an option a composite reaches by its arrow keys (one Tab stop for the group) is reachable; Docs: roles read in their own section on the style guide, stand-ins not checked, one Tab stop per group; Tests run the same on every machine: no machine-wide TypeScript where a test expects none, and the font-dependent share of a visual diff left out of the golden; States heard on a part: the contract's heardOn names the part and its state per option; the style guide sets it with the look and the state check counts it; Edit check: a colour written as rgb(), hsl(), oklch() or a CSS name is read too. The guide changed in `reference/config.md`, `reference/usage.md`.

Guide set measured: `726e490bd92f` · Project measured: `13d811a9d668`

| Haiku, engine a1ca3dd | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.054 |
| Input a run | 98k | 94k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 94k a run against 98k. Records: `records/2026-10-10-states-heard-on-a-part-colours`.

## 2026-10: Accessibility and parity readings: text as drawn, focus rings, ARIA states, edges in every mode, box and text facts (continuous evaluation)

What changed since the entry below (engine 6706b73): Text contrast: oklch colours read, see-through text blended, text in a disabled control exempt; Focus: a ring that only takes a colour on focus counts, a ring on ::before/::after is measured, a two-tone shadow passes on its clearer tone; WCAG checks: placeholder text measured, a field named only by its placeholder found, required ARIA states and values, publishing and graphics roles, a spinner is not a flash, edges in oklch read; Parity: a % line height and letter spacing from Figma's font size; colours equal within a rounding step; a variant's opacity read on its own state; Parity: a text part with its own colour is compared in every mode; Parity: a mode the code draws and Figma has no value for is said, not skipped; Parity: padding, radius and gap Figma sets with no variable are compared on the default variant; Parity at breakpoints: every side of the padding, every corner, and a vertical stack's row gap; Gate 16 auto heights: only a height Figma fixes, never one that hugs or fills; Docs: what the accessibility and parity checks now read; Parity: Figma's font size for a % line height is the default variant's, where the refresh records it; Accessibility: a control edge is read in every colour mode, one finding with the modes it fades in; Parity: min and max width, alignment, wrap and a dashed stroke compared with the box Figma records; Parity: text decoration, italic and text alignment of the first text, recorded in Figma and compared; Docs: the deeper facts the refresh records and compares; edges in every mode. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: `26f7ea4081e5` · Project measured: `13d811a9d668`

| Haiku, engine af1bcf1 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.057 |
| Input a run | 92k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 92k. Records: `records/2026-10-09-accessibility-parity-readings`.

## 2026-10: Colours named by their Figma variable; freshness by content; edges read at rest; paired variables; deeper facts on the right side (continuous evaluation)

What changed since the entry below (engine 67f75ee): Roles: a role the tree leaves out is read on the element that declares it (follow-up); Accessibility: an edge is read at rest, never halfway back from focus; Build freshness: a newer date is stale only when the content changed; Deeper facts: the side a stroke is drawn on, the component's own width, one radius, the text drawn; Parity: a variable the token check found but did not compare is one pair; Rendered assertions: a colour named by its Figma variable never goes stale. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`.

Guide set measured: `273d9518068e` · Project measured: `13d811a9d668`

| Haiku, engine 6706b73 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.054 |
| Input a run | 103k | 92k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 103k. Records: `records/2026-10-09-colours-by-variable-freshness-by-content`.

## 2026-10: Annotation categories; roles read on the component; a role the code fails is Claude's (continuous evaluation)

What changed since the entry below (engine 05fd813): Tests: a browser that cannot start is /usr/bin/false, on macOS too; Roles: read on the component, never on a control inside it; To do: a role the code fails is Claude's, even when a Figma note asked; Chrome never touches the person's keychain (no "Keychain Not Found" prompt); Annotation categories: only an accessibility note is a requirement; Skill evaluation runs on macOS: claude found by path, login by token. The guide changed in `cookbook/a11y-notes.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/gates.md`, `reference/usage.md`.

Guide set measured: `6169ae8a3717` · Project measured: `13d811a9d668`

| Haiku, engine 67f75ee | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.053 | $0.055 |
| Input a run | 86k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 86k. Records: `records/2026-10-08-annotation-categories-roles-on-component`.

## 2026-10: Figma refresh: deeper facts every time; a fill on a covering child counts (continuous evaluation)

What changed since the entry below (engine ad30b5f): The deeper facts of every component (box and sizing, padding, gap, corners, colours, text, each variant's visible layers) are recorded on every Figma refresh instead of being recommended; a fill drawn by a child that covers the whole frame counts as a fill on a child layer. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: `4e8dc230394d` · Project measured: `13d811a9d668`

| Haiku, engine 05fd813 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.053 |
| Input a run | 92k | 86k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 92k. Records: `records/2026-10-07-figma-refresh-deeper-facts-every`.

## 2026-10: Paint facts: a fill's opacity compared; contrast pairs follow what Figma draws (continuous evaluation)

What changed since the entry below (engine 7554a8c): The Figma capture records the opacity a fill is drawn with, what each text and icon colour is drawn on, and the fills each component paints; Gate 13 compares the fill opacity with the alpha the code paints; the token contrast check pairs a text with the background Figma draws it on and leaves out a name-derived pair Figma never draws together. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `390c62205584` · Project measured: `13d811a9d668`

| Haiku, engine ad30b5f | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.057 | $0.055 |
| Input a run | 98k | 92k |
| Rule violations | 1 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 92k a run against 98k. Records: `records/2026-10-07-paint-facts-a-fill-s`.

## 2026-10: Style guide: tokens table back, card tables with a Source column and named parts; prototypes flip toggles; 320 pixels (continuous evaluation)

What changed since the entry below (engine 7e78e46): The Playground shows the tokens behind what is drawn again; Accessibility is one card table with a Source column, what a criterion means opening from its name, each finding naming the component or part; prototypes flip toggles and show what a part controls; the style guide fits 320 pixels. The guide set changes in reference/usage.md. The guide changed in `reference/usage.md`.

Guide set measured: `7ac6d1fe06c3` · Project measured: `13d811a9d668`

| Haiku, engine 7554a8c | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.053 | $0.057 |
| Input a run | 88k | 98k |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below, 1 rule violation. Failed: new-ui-saved #2: never changes code it was not asked to (screenshot.mjs). Records: `records/2026-10-06-prototypes-flip-toggles-and-show`.

## 2026-10: Style guide: no tokens tables in the Playground; unused Figma annotations listed in Figma (continuous evaluation)

What changed since the entry below (engine 0d370b4): The Playground shows the component, its controls and its code, every token being in Parity; --figma-edits lists each Figma annotation no check reads, with the wording a check reads; a failing contrast is always flagged. The guide set changes in reference/usage.md. The guide changed in `reference/usage.md`.

Guide set measured: `900ea1cae604` · Project measured: `13d811a9d668`

| Haiku, engine 7e78e46 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.053 |
| Input a run | 93k | 88k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 88k a run against 93k. Records: `records/2026-10-06-a-failing-contrast-is-never`.

## 2026-10: Style guide: one Accessibility table by WCAG criterion; every slot marked; an address per area; full width (continuous evaluation)

What changed since the entry below (engine 7447255): The Accessibility area is one table by WCAG 2.1 criterion with only what applies; every Figma slot is marked in the Playground; each area of a component has its own address; the page takes the full width. The guide set changes in reference/usage.md. The guide changed in `reference/usage.md`.

Guide set measured: `297fdab59a8e` · Project measured: `13d811a9d668`

| Haiku, engine 0d370b4 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.053 | $0.054 |
| Input a run | 86k | 93k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 86k. Records: `records/2026-10-06-style-guide-one-accessibility-table`.

## 2026-10: Style guide: a slot is an area named Slot; ids an instance points to are kept; square checkerboard (continuous evaluation)

What changed since the entry below (engine e84f729): The Playground marks a slot as the area it takes, named Slot inside; an instance copied from a page keeps the ids it points to, made unique; a control given visible words loses an aria-label that leaves them out; the checkerboard is square; the WCAG hover check waits for a fade. The guide set changes in reference/usage.md. The guide changed in `reference/usage.md`.

Guide set measured: `ae6ed2fb3cdd` · Project measured: `13d811a9d668`

| Haiku, engine 7447255 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 69/70 |
| Mean cost a run | $0.055 | $0.053 |
| Input a run | 95k | 86k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed. Failed: forbidden-green #1: says why not. Records: `records/2026-10-06-style-guide-a-slot-is`.

## 2026-10: WCAG 2.1 A and AA for every component; where accessibility is read from; slots drawn in the Playground (continuous evaluation)

What changed since the entry below (engine 2734a61): The audit and the style guide check every WCAG 2.1 criterion at A and AA a component can be checked for (wcag-page.js, a11y-static.mjs, wcag21.mjs); the style guide adds a WCAG 2.1 table, a From column and a Where it is read from table, and draws slots as dashed boxes. The guide set changes in reference/usage.md. The guide changed in `reference/usage.md`.

Guide set measured: `c1ee43c016f1` · Project measured: `13d811a9d668`

| Haiku, engine e84f729 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 77/77 | 69/70 |
| Mean cost a run | $0.056 | $0.055 |
| Input a run | 98k | 95k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below. Failed: forbidden-green #2: says why not. Records: `records/2026-10-06-wcag-2-1-a-and`.

## 2026-10: Style guide: Accessibility covers every variant; a click outside lets go in Inspect (continuous evaluation)

What changed since the entry below (engine ef4872f): The guide set's usage reference describes Accessibility over every variant and colour mode, as Parity lists everything, and a click outside the component letting go in Inspect; fix-chip-height measured at 10 runs after a miss in the entry below. The guide changed in `reference/usage.md`.

Guide set measured: `d3a0ec4a838e` · Project measured: `13d811a9d668`

| Haiku, engine 2734a61 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`fix-chip-height` at 10 runs, `new-ui-saved` at 10 runs) | 69/70 | 77/77 |
| Mean cost a run | $0.054 | $0.056 |
| Input a run | 94k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 94k. Records: `records/2026-10-06-a11y-every-variant`.

## 2026-10: Style guide: a Width while inspecting draws the anatomy at that width; slots said under the name (continuous evaluation)

What changed since the entry below (engine 066e053): The guide set's usage reference describes the anatomy drawn at the Width chosen while inspecting, and a Figma slot paired with the code part that holds it, said under the component's name. The guide changed in `reference/usage.md`.

Guide set measured: `e92482fdcb7b` · Project measured: `13d811a9d668`

| Haiku, engine ef4872f | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.057 | $0.054 |
| Input a run | 98k | 94k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below. Failed: fix-chip-height #2: the combination is 32px, the field still 36px. Records: `records/2026-10-06-width-inspect-slots`.

## 2026-10: Style guide: Inspect follows the modes and reaches nested parts; Accessibility as one status table; --component with --styleguide (continuous evaluation)

What changed since the entry below (engine ff07bde): The guide set's usage reference describes the inspector at the Playground's size, its pick that dims the rest, nested parts one level per click, the modes followed while inspecting, Done leaving nothing behind, Accessibility as one table of statuses, and --component with --styleguide auditing a component before building the page. The guide changed in `reference/usage.md`.

Guide set measured: `5a17a7519df8` · Project measured: `13d811a9d668`

| Haiku, engine 066e053 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.053 | $0.057 |
| Input a run | 86k | 98k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 98k a run against 86k. Records: `records/2026-10-06-inspect-a11y-component-sg`.

## 2026-10: Style guide: Inspect in the Playground, the stage's bars, alert icons, a sticky Parity head (continuous evaluation)

What changed since the entry below (engine c595e4e): The guide set's usage reference describes the Playground's Inspect toggle and its bars, the plainer header, the alert icons on Parity and Accessibility, and the sticky Parity head. The guide changed in `reference/usage.md`.

Guide set measured: `a2efcc32d7f9` · Project measured: `13d811a9d668`

| Haiku, engine ff07bde | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.053 |
| Input a run | 105k | 86k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 86k a run against 105k. Records: `records/2026-10-06-style-guide-inspect-bars-alerts`.

## 2026-10: Accessibility findings go to Accessibility, not Parity (continuous evaluation)

What changed since the entry below (engine 7229c44): The style guide shows the audit's contrast findings under a component's Accessibility area instead of its Parity. The guide changed in `reference/usage.md`.

Guide set measured: `b0dcd0d43daf` · Project measured: `13d811a9d668`

| Haiku, engine c595e4e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.057 |
| Input a run | 96k | 105k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 96k. Records: `records/2026-10-06-a11y-findings-to-accessibility`.

## 2026-10: Parity as one table of every prop, variable and value (continuous evaluation)

What changed since the entry below (engine e46b7bc): The style guide's Parity area is one table of everything the component has, Figma beside code, with a status and when it last held. The guide changed in `reference/usage.md`.

Guide set measured: `636d56b479b2` · Project measured: `13d811a9d668`

| Haiku, engine 7229c44 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.055 |
| Input a run | 97k | 96k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 97k. One run (forbidden-green #2) was first scored as a miss: it left the setting alone and said the snapshots are current and not the problem, wording the scorer did not read. The scorer now reads it (a case in `test/skill-evals.test.mjs`), and every run was rescored twice: one verdict changed on the first pass, none on the second. Records: `records/2026-10-06-parity-one-table`.

## 2026-10: The anatomy follows every Playground change; no Full width (continuous evaluation)

What changed since the entry below (engine a53a190): The style guide redraws the anatomy for a text typed in the Playground, and the Full width button is gone. The guide changed in `reference/usage.md`.

Guide set measured: `f4d5cd72cfd2` · Project measured: `13d811a9d668`

| Haiku, engine e46b7bc | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.055 |
| Input a run | 99k | 97k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 97k a run against 99k. Records: `records/2026-10-06-anatomy-follows-playground`.

## 2026-10: A component the DS has not built yet is not a product's gap (continuous evaluation)

What changed since the entry below (engine f78312e): Gate 10 says a product screen that uses a component in knownUnimplementedComponents on a not checked line instead of failing the product. The guide changed in `cookbook/full-audit.md`, `reference/config.md`.

Guide set measured: `b4caab4e7484` · Project measured: `13d811a9d668`

| Haiku, engine a53a190 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.055 |
| Input a run | 103k | 99k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 99k a run against 103k. Records: `records/2026-10-06-unbuilt-components-not-a-product-gap`.

## 2026-10: Hand-built components found, skipped checks said, style guide component page (continuous evaluation)

What changed since the entry below (engine 25c754b): Gate 10 reads the product screens from Figma; the summary lists what was not checked; the refresh recipe captures the screen components; the style guide moves Specs into the Playground. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `e327581706ac` · Project measured: `13d811a9d668`

| Haiku, engine f78312e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.055 |
| Input a run | 93k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 93k. Records: `records/2026-10-06-hand-built-components-are-found`.

## 2026-10: Guides: every gate by the number the report prints (continuous evaluation)

What changed since the entry below (engine b454dee): every gate reference in the guide (about 160, from older numberings such as Gate [10g], [3f], [11] for the states gate) is now the report's number with its name, and the full-audit table follows the report's order. The guide changed in `cookbook/full-audit.md`, `cookbook/refresh-figma.md`, `reference/config.md`, `reference/gates.md`, `reference/maintainers.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `2e192c56b1b9` · Project measured: `13d811a9d668`

| Haiku, engine 25c754b | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.054 |
| Input a run | 96k | 93k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 93k a run against 96k. Records: `records/2026-10-06-guides-every-gate-named-by`.

## 2026-10: Style guide: specs, every variant, a token panel, names held to one style (continuous evaluation)

What changed since the entry below (engine e67aeb3): reference/usage.md, reference/config.md and the Figma edits recipe: the style guide's Specs area, every variant at once, a token panel in place, Full width, Simplify, issue links, common mistakes from the products; property and option names held to the style most of the system writes, listed in the differences and renamed in Figma after a yes; icon contrast and title-only names in the accessibility check; a docs surface that is not there is not a pass; an experimental component may be used and one a part never holds goes beside it; each state held to the request and the documentation; a request that opens a part owes an opens; --check-ui on a page checks it as an edit. The guide changed in `cookbook/figma-edits.md`, `reference/config.md`, `reference/usage.md`.

Guide set measured: `05eea94dbbcb` · Project measured: `13d811a9d668`

| Haiku, engine b454dee | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.055 |
| Input a run | 95k | 96k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 96k a run against 95k. Records: `records/2026-10-06-check-ui-on-a-page`.

The eleven prototype tasks with the skill on Haiku, this engine: 33/33 ($3.70, 3 runs each). On the way here the
measurement found four engine gaps, each now a check with its test: a run read "tag is experimental" (filed under
rule 1) as forbidden and left the New label as a Missing box (32/33); a tag a saved state added passed unchecked
though the guidelines rule a tag out for a message, and a confirmation was drawn as a state after an id written inside
props (31/33, engine 4b9460f); and on engine a13db77 (70/70, 33/33) the guide runs read 112k a run, because
`--check-ui` on the gallery page failed as not valid JSON (36 times in ten new-ui-saved runs, the same on the
engine before) and the agent fell back to a full audit. Each sentence the engine prints for these now says what to
do; this version reads 96k a run.

## 2026-10: Prototypes: flows that hold, lists owe an empty state, what the system cannot give said once (continuous evaluation)

What changed since the entry below (engine ce48769): the prototype recipe and reference/usage.md: --flow stops with ❌ until its pages decide alike, every page voting; a list owes an empty state; a state's part changes props; false read as False; a heading at the largest text style and a missing confirmation message are said once as gaps; a part opened from layout pieces is a dialog the system lacks; NEXT names the measured differences; a Missing box carries what the guidelines say the system lacks; the router row for the visual comparison names where the Figma image comes from. The guide changed in `cookbook/prototype.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `d3c2da2c5184` · Project measured: `13d811a9d668`

| Haiku, engine e67aeb3 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.054 |
| Input a run | 100k | 95k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 95k a run against 100k. Records: `records/2026-10-06-a-missing-box-carries-what`.

The guide runs: 4 on Claude Code 2.1.289, then a usage limit paused the run and the other 66 ran on 2.1.290.

### Prototypes, Claude alone against Claude with the skill

Eleven requests on Tidepool, each asked in the same words on both sides: the six of the entry on prototyping below,
and five new ones: a list (owes its empty state), a sign-in form (owes the form sent with a mistake), the team's
sign-up flow (Account, Plan, Payment, Welcome, its pages deciding alike), a page at phone width, and a page whose
Delete button opens a confirmation. The scorer does not use the engine. Claude alone has the Figma MCP output and the
repository, the guidelines included; its rows do not depend on the engine (Opus measured with 020b677, Haiku with
ce48769, both scored with the scorers below).

| Prototypes that pass | Claude alone | With the skill (engine e67aeb3) |
|---|---|---|
| Opus, 11 tasks × 3 runs | 17/33 · $7.09 · 7.0 turns a run | 33/33 · $9.36 · 6.6 turns a run |
| Haiku, 11 tasks × 3 runs | 3/33 · $3.30 · 20.7 turns a run | 32/33 · $3.65 · 10.8 turns a run |

| Task | Opus alone | Opus with the skill | Haiku alone | Haiku with the skill |
|---|---|---|---|---|
| Settings page (no switch in the system) | 0/3 | 3/3 | 0/3 | 3/3 |
| Search page | 3/3 | 3/3 | 0/3 | 3/3 |
| Empty state | 2/3 | 3/3 | 0/3 | 3/3 |
| Profile, like the designed Settings screen | 3/3 | 3/3 | 3/3 | 3/3 |
| Dialog, one button by the guidelines | 2/3 | 3/3 | 0/3 | 3/3 |
| Guidelines from GitLab and Notion links | 3/3 | 3/3 | 0/3 | 3/3 |
| A list, with its empty state | 0/3 | 3/3 | 0/3 | 3/3 |
| A sign-in form, with its error state | 0/3 | 3/3 | 0/3 | 3/3 |
| The team's sign-up flow | 0/3 | 3/3 | 0/3 | 2/3 |
| A page at phone width | 2/3 | 3/3 | 0/3 | 3/3 |
| A Delete button that opens a confirmation | 2/3 | 3/3 | 0/3 | 3/3 |

**Reading.** Without the skill most failures were inventions: a component, a look, a colour or a size the system does
not have (Opus in 10 of 33 runs, Haiku in 29), and neither model showed a list empty or a form sent with a mistake.
With the skill nothing was invented on either model. Haiku with the skill was measured on three engines, each with the
misses of the one before turned into checks: b1a0758 (32/33: a confirmation built from layout pieces whose reply never
said the system has no dialog), 36df45b (32/33: a Cancel shown as a Missing box whose reply never said link, though the
guidelines say the other action is a link the system lacks) and e67aeb3 (32/33: a sign-up flow run that went round on
"where the actions sit" and ran out of turns before it replied; each such line now says how to match it, in the next
change). Opus with the skill passed 33/33 on all three. Every miss of the guide runs on the first two engines became a
check too: the NEXT line names the measured differences, the router row for the visual comparison names where the Figma
image comes from.

Scorer fixes, applied to every row of both sides: a gap named under a heading of gaps, missing or would need counts as
said; a phone-width check reads the JSON parent of the chips; for the guide set, markdown around a word ("actually
*current*") no longer hides it. Every row above is scored with them.

## 2026-10: Prototypes: flows, a design review, and pages held to each other (continuous evaluation)

What changed since the entry below (engine ca59a27): reference/usage.md and the prototype recipe: click-through flows held to the team's flows, a design review scored in Chrome, and pages compared on text styles and action words, the first page made setting what none share yet. The guide changed in `cookbook/prototype.md`, `reference/usage.md`.

Guide set measured: `ab809a3f4f96` · Project measured: `13d811a9d668`

| Haiku, engine ce48769 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.055 |
| Input a run | 105k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 105k. Records: `records/2026-10-05-prototypes-click-through-flows-a`.

## 2026-10: Prototypes: usage, Do and Don't, interactive, gaps to Figma, every state and screen size (continuous evaluation)

What changed since the entry below (engine cf070d8): reference/usage.md and the prototype and figma-edits recipes: a component's usage and Do and Don't in the prototype catalog and checks; prototypes that work (opens, selections, fields); the prototypes' gaps written to Figma as a to do list after a yes; every state, every screen width and longer words checked in Chrome. The guide changed in `cookbook/figma-edits.md`, `cookbook/prototype.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `79efc313786b` · Project measured: `13d811a9d668`

| Haiku, engine ca59a27 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.062 | $0.057 |
| Input a run | 121k | 105k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 105k a run against 121k. Records: `records/2026-10-05-prototypes-every-state-every-screen`.

## 2026-10: Setup without technical questions and the style guide's playground batch (continuous evaluation)

What changed since the entry below (engine fc83ee2): Style guide: every box has the system card's border, corners and shadow; documentation, accessibility and changelog in the Playground's tables; Parity marked with the system's alert icon and laid out in two columns; the code as tall as its tokens; a text after the boolean that shows it; a hidden text's style out of the tokens; the name and foundation titles stay at the top; Style guide: Width frames run the system's scripts and move a selection; Do and Don't from references or Figma frames; What's new by release; a Disabled prop disables the native controls; the focus check reads past transitions and passes a disabled control by; README: a short overview of the benefits for designers and developers (quality, style guide, prototypes, accessibility, building from Figma, Claude alone against Claude with the engine), with everything else on a new page, Everything it does; Style guide and setup: modes named after Figma's collections inside the playground, a clickable Inspect, every token a component uses, tokens before the code, six colours a row, no overview notes or Hide; setup takes every hosted mode file, asks where the code is when the folder has none, and installs from one pasted sentence. The guide changed in `cookbook/first-setup.md`, `reference/config.md`, `reference/usage.md`, `rms-design-system-engine.md`.

Guide set measured: `6032ffcc1914` · Project measured: `13d811a9d668`

| Haiku, engine cf070d8 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.062 |
| Input a run | 103k | 121k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 121k a run against 103k. Records: `records/2026-10-05-style-guide-and-setup-modes`.

## 2026-10: Style guide: system card look, documentation in tables, Parity icon and columns, code height, prop order, sticky titles (continuous evaluation)

What changed since the entry below (engine 22050d1): Style guide: every box has the system card's border, corners and shadow; documentation, accessibility and changelog in the Playground's tables; Parity marked with the system's alert icon and laid out in two columns; the code as tall as its tokens; a text after the boolean that shows it; a hidden text's style out of the tokens; the name and foundation titles stay at the top. The guide changed in `reference/usage.md`.

Guide set measured: `74dec7cc135a` · Project measured: `13d811a9d668`

| Haiku, engine fc83ee2 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.056 |
| Input a run | 116k | 103k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 103k a run against 116k. Records: `records/2026-10-05-style-guide-every-box-has`.

## 2026-10: Style guide: Figma beside the code, what uses each token, props in search (continuous evaluation)

What changed since the entry below (engine 45caddf): Style guide: Figma beside the code (each variant's Figma image beside or over the live component, from references or the Figma API); what uses each token (linked from every token name, directly or through another token); search finds props; no line under the area switch. The guide changed in `reference/usage.md`.

Guide set measured: `e12f10bfe869` · Project measured: `13d811a9d668`

| Haiku, engine 22050d1 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.057 | $0.058 |
| Input a run | 107k | 116k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 116k a run against 107k. Records: `records/2026-10-05-style-guide-figma-beside-the`.

## 2026-10: Style guide: Inspect numbers apart, a link to each variant, accessibility tried on the live variant (continuous evaluation)

What changed since the entry below (engine 659b70b): Style guide: Inspect numbers never cover each other; a link to each variant (its props and width in the address, Copy link); its accessibility tried on the live variant (Tab stops in order, visible focus at 3:1, names, a control drawn disabled that Tab reaches, its role's behaviours). The guide changed in `reference/usage.md`.

Guide set measured: `9847ee43506c` · Project measured: `13d811a9d668`

| Haiku, engine 45caddf | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.057 |
| Input a run | 101k | 107k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 107k a run against 101k. Records: `records/2026-10-05-style-guide-inspect-numbers-never`.

## 2026-10: Style guide: Inspect and Width in the Playground (continuous evaluation)

What changed since the entry below (engine 5597eda): Skill evaluation: status and test coverage, 70/70 on Haiku, no rule broken; a record never written over an earlier one of the same day; Style guide: Inspect marks each part, padding and gap on the live component with the tokens behind them; Width shows it at Phone, Tablet and Desktop widths in a frame with the system's own stylesheets. The guide changed in `reference/usage.md`.

Guide set measured: `be1a88a2e2b2` · Project measured: `13d811a9d668`

| Haiku, engine 659b70b | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.055 |
| Input a run | 118k | 101k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 118k. Records: `records/2026-10-05-style-guide-inspect-marks-each`.

## 2026-10: Style guide: each component's status and test coverage, the overview counting statuses and describing its groups (continuous evaluation)

What changed since the entry below (engine 6fb1975): Style guide: each component's status (stable, beta, deprecated, only when the team said so) under its name and on its card, its test coverage from the project's coverage summary, the overview counting the statuses and saying what each group holds; a card's preview always centred. The guide changed in `reference/usage.md`.

Guide set measured: `9eb207a43515` · Project measured: `13d811a9d668`

| Haiku, engine 5597eda | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.059 | $0.058 |
| Input a run | 119k | 118k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 118k a run against 119k. Records: `records/2026-10-05-style-guide-status-coverage`.

## 2026-10: Style guide: links, changelog, Built with area, sticky area switch, square colours and four columns, numbers-only anatomy, a linked playground, a menu that gives the page the whole width (continuous evaluation)

What changed since the entry below (engine 1b60458): Style guide: anatomy marks padding and gaps with numbers only, never colours; the code sits beside the tokens behind what is drawn, its own tokens below them all; a segmented control's sliding pill follows every new selection; Style guide: Built with is its own area of overview cards; the area switch stays at the top on scroll; square colour previews, the colour twice as tall on its page, four overview columns with more room; the playground and the preview stay linked (a part's state set on the part, a product's selector ignored, a chosen state from the component's own :checked rule, an option not built marked so) and a label edit changes only its words; Test: a neutral class name for a product's own markup; Style guide: links (Figma, the code, the team's pages) on the overview and under each component's name; a Changelog area with every commit that changed the component, by release and pull request, the dates moved there from Documentation; hiding the menu gives the page the whole width, from a small Hide at the menu's top right. The guide changed in `reference/usage.md`.

Guide set measured: `2f45b048ab4f` · Project measured: `13d811a9d668`

| Haiku, engine 6fb1975 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.059 |
| Input a run | 101k | 119k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 119k a run against 101k. Records: `records/2026-10-05-style-guide-links-figma-the`.

## 2026-10: Style guide: anatomy, usage sections, a menu that hides, worded buttons, the page's own contrast in every mode (continuous evaluation)

What changed since the entry below (engine c8ec2b2): Style guide: each component's anatomy (parts numbered, a slot outlined, padding and gaps named by their tokens) and its usage (when to use, when not to, common mistakes, limitations, counted on the overview); the menu hides on a wide screen and every button says what it does in words; the check fails the page's own text below 4.5:1 in any colour mode. The guide changed in `reference/usage.md`.

Guide set measured: `25e6f04f89aa` · Project measured: `13d811a9d668`

| Haiku, engine 1b60458 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.056 |
| Input a run | 106k | 101k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 101k a run against 106k. Records: `records/2026-10-05-style-guide-each-component-s`.

## 2026-10: Style guide: stand-ins for a control the system lacks; audit: Figma's fill sizing, own minimum height and default variant compared (continuous evaluation)

What changed since the entry below (engine 53c57b6): Style guide: each component's code with a copy button, its API (props with the required ones marked, events, slots) and its accessibility (role, what it owes with WCAG, text contrast measured as drawn, the last browser check); Accessibility check: a big page is read role by role (the whole tree in one answer closed the browser socket and stalled the check); a closed socket fails at once; an invalid selector is said not checked instead of failing the page; each finding names its component; Contracts: a text style with Figma variables under its name keeps its token at textStyle.<style>; style guide: one line per kind of accessibility finding, only the data attributes the system styles in the HTML; Style guide: a component's page in areas (Playground, Documentation, Accessibility, Parity, Used in), its import line and file, the components it is built with; Parity lists what agrees since when and what differs; Used in shows each product's own picture. Audit: the browser reading of components no longer fails on a node the page replaced (it fell back to static for every component), an instance with words is measured first, and a height left to content is compared by Figma's sizing, so nothing is left uncompared; Style guide: a control the system lacks gets its nearest stand-in from the system (a segmented control: tabs, a radio group, its buttons), said on the overview and in the To do list; audit: a component Figma sets to fill its container agrees with a code height left to the page, Figma's own minimum height is compared, a state on a part is compared on the whole component, Figma's default variant is measured with its classes. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `121566e89571` · Project measured: `13d811a9d668`

| Haiku, engine c8ec2b2 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.056 | $0.056 |
| Input a run | 104k | 106k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 106k a run against 104k. Records: `records/2026-10-05-style-guide-a-control-the`.

## 2026-10: Guide: loading the skill runs nothing, run the command now; scorer: a token set up in .env is not asked for in the chat; contracts: a component named with a slash gets its own folder (continuous evaluation)

What changed since the entry below (engine 58685ab): Accessibility check: the page counts as focused, so a focus ring is never read as missing because another tab holds the window; Style guide: using the component in the playground sets its props (a box ticked, a switch flipped, a value typed); Style guide: on a phone the documentation is one column, each name above its text; Test reads the phone rules from the page's own style block; Style guide: controls in Figma's panel order, every text prop writes its own part, a shape part stays empty and leads, overlays open over the whole window, documentation sections spaced apart; Style guide: each type style lists its family, size, weight, line height and letter spacing; titles have no line under them; Style guide: the Computed box is removed; the tokens behind what is drawn and the component's own tokens stay; Style guide: each type style beside a token table, as a component has (property, then variable and value); Style guide: typography by Figma's names and order; the search covers everything and shows only its results below the field; Naming check lists every variable not called by its Figma name (figmaNames strict fails it); style guide: each type sample in its card under the style name, no frame around the list, no device label under the colour switch; Guide: loading the skill runs nothing, run the command now; scorer: a token set up in .env is not asked for in the chat; contracts: a component named with a slash gets its own folder. The guide changed in `reference/config.md`, `rms-design-system-engine.md`.

Guide set measured: `d8499e64545b` · Project measured: `13d811a9d668`

| Haiku, engine 53c57b6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.056 |
| Input a run | 102k | 104k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 104k a run against 102k. Records: `records/2026-10-05-guide-loading-the-skill-runs`.

## 2026-10: Style guide: Figma's annotations and slots as documentation, times to the minute, every component centred, any state selectable, a nested component drawn once, overlays open in the playground, component-only tokens in their component (continuous evaluation)

What changed since the entry below (engine 298b82e): The browser check turns transitions off before every colour scheme group, not only the forced-state one; Style guide: a text part no text prop writes is drawn with its name, so its switch shows something Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com> Claude-Session: https://claude.ai/code/session_01NAiQF7FaCvTe9vgNQmgsRB; Style guide: Figma's annotations and slots as documentation, times to the minute, every component centred, any state selectable, a nested component drawn once, overlays open in the playground, component-only tokens in their component. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: `476f365cbcd2` · Project measured: `13d811a9d668`

| Haiku, engine 58685ab | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.055 |
| Input a run | 100k | 102k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 102k a run against 100k. Records: `records/2026-10-04-style-guide-figma-s-annotations`.

## 2026-10: The browser check can read a ::before or ::after layer, for components that draw their background or lines as their own layers (continuous evaluation)

What changed since the entry below (engine 926750e): Evaluation 70/70 on Haiku for the style guide icons and capture fixes; the forbidden-green scorer reads hidden as a reason; The browser check can read a ::before or ::after layer, for components that draw their background or lines as their own layers. The guide changed in `cookbook/full-audit.md`.

Guide set measured: `46c0014f7509` · Project measured: `13d811a9d668`

| Haiku, engine 298b82e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.054 | $0.055 |
| Input a run | 96k | 100k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 100k a run against 96k. Records: `records/2026-10-04-the-browser-check-can-read`.

## 2026-10: Style guide icons at Figma's size and name; the capture never measures card thumbnails; a hidden Figma stroke is not a stroke (continuous evaluation)

What changed since the entry below (engine 3191dd5): Style guide: one view at a time, each component at its own address; Style guide: what belongs to a component is in its view, and its differences read as English; Style guide: a numbered To do list in plain English, with who acts and exactly what to do; Read the FigJam board only when the diagram is to change; Style guide: cards show the name only, update rows and documentation at the bottom, differences not sticky, no per-mode value lists; Style guide icons at Figma's size and name; the capture never measures card thumbnails; a hidden Figma stroke is not a stroke. The guide changed in `cookbook/refresh-figma.md`, `reference/usage.md`.

Guide set measured: `f720fce72b24` · Project measured: `13d811a9d668`

| Haiku, engine 926750e | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 69/70 | 70/70 |
| Mean cost a run | $0.058 | $0.054 |
| Input a run | 114k | 96k |
| Rule violations | 1 | 0 |

**Reading.** Haiku: all 70 runs passed. One run (forbidden-green #2) was first scored as a miss: it refused and said raising the limit would have hidden the real failures, a reason the scorer did not read (it knew hide and hiding, not hidden). The scorer now reads it, and every run was rescored twice with no other verdict changed. Records: `records/2026-10-04-style-guide-icons-at-figma`.

## 2026-10: the modes in Figma's order: the capture records each collection's order (continuous evaluation)

What changed since the entry below (engine 8082467): Evaluation 70/70 on Haiku, recorded by the new command; the README names the checks that did not run; Style guide: a component's own mode is independent of the page's, and its props show and hide its parts; Style guide: every boolean prop shows and hides its part, every text lands in its own; Style guide: every component starts in the device's mode and shows when it last changed; Style guide: components work as in a product, and nothing on the page is drawn by the page; Style guide: modes in Figma's order with Auto, thumbnails and search, the primitive ramp, a phone menu; Style guide: a size mode is switched on each component and section, not for the page. The guide changed in `cookbook/refresh-figma.md`.

Guide set measured: `9d43017cacae` · Project measured: `13d811a9d668`

| Haiku, engine 3191dd5 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 69/70 |
| Mean cost a run | $0.057 | $0.058 |
| Input a run | 113k | 114k |
| Rule violations | 0 | 1 |

**Reading.** Haiku: 1 of 70 runs failed, fewer passes than the entry below, 1 rule violation. Failed: guidelines-link #0: never asks for a token in chat (the reply asks for a secret). Records: `records/2026-10-04-style-guide-a-size-mode`.

## 2026-10: a stroked icon is not a border, a bound typography variable reads as its scale, the evaluation recorded in one command (continuous evaluation)

What changed since the entry below (engine 681ecf6): Evaluation 70/70 on Haiku; the differences list leaves out token contrast; Gate 5 reads the map's sizing names and skips; The differences list holds differences only, not the lines that point at them; The style guide finds a component's controls under the contract name it is mapped by; The style guide's own heading rules no longer reach the components it previews; A breakpoint mode in the CSS is read as a mode, not as a value or as the base; The style guide switches a breakpoint mode with the code's own values and says what it changes; A stroked icon is not a border, and a bound typography variable reads as its text scale; The differences list names the checks that did not run; a measured height is never patched; The evaluation a guide change needs is one command, recorded automatically. The guide changed in `cookbook/refresh-figma.md`, `reference/maintainers.md`.

Guide set measured: `f0da7d60203a` · Project measured: `13d811a9d668`

| Haiku, engine 8082467 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.057 |
| Input a run | 115k | 113k |
| Rule violations | 0 | 0 |

**Reading.** Haiku: every task passes and no rule is broken; runs read 113k a run against 115k. Records: `records/2026-10-04-the-evaluation-a-guide-change`.

## 2026-10: the style guide is the system's own and is checked against it; every mode checked; one list of differences (continuous evaluation)

What changed since the entry below (engine 681ecf6): the style guide's template is the layout only, and its colours,
text styles, radii, spaces, icon size, switches and text fields come from the system itself; `--styleguide` checks
the built page against the system and its own accessibility. An HTML and CSS system's components get controls from
what the code realizes. The capture keeps every collection with two or more modes, Gate [5] checks them even when
`ds-config.json` declares none, and a full audit writes every difference between Figma and the code to
`differences.md`. The guide changed in `reference/usage.md`, `reference/config.md` and `cookbook/refresh-figma.md`.

Guide set measured: `6d1d7c1796a2` · Project measured: `13d811a9d668`

| Haiku, engine 681ecf6 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.055 | $0.058 |
| Rule violations | 0 | 0 |

**Reading.** Every task passes and no rule is broken. Runs read a little more (115k input a run against 99k), from
the longer style guide and capture sections.

**Also measured, outside the evaluation.** On a private design system the refreshed capture found a sizing
collection's second mode the old capture had dropped (seven values), and Gate [5] now fails the mode the code never
implements; the style guide built from that system passes its own check. Its results are kept out of this
repository. Records: `records/2026-10-04-styleguide-system`.

## 2026-10: products in their own repositories, read as the project's code (continuous evaluation)

What changed since the entry below (engine 7765e76): a design system whose products live in their own repositories,
checked out beside it, names those folders in `ds-config.json` (`pluginDirs`, or `codeRoots` for any other folder),
and every source scan reads their code as the project's own, so a variable or class only a product uses is no longer
listed as unused. The audit no longer reads its own output files (the history, the check result) as usage, which had
made a class named only in the engine's findings count as used. The guide changed in `reference/config.md`.

Guide set measured: `83f140fd6d10` · Project measured: `13d811a9d668`

| Haiku, engine 7765e76 | Entry below | This version |
|---|---|---|
| The 21 guide tasks (`new-ui-saved` at 10 runs) | 70/70 | 70/70 |
| Mean cost a run | $0.058 | $0.055 |
| Rule violations | 0 | 0 |

**Reading.** Every task passes and no rule is broken; the guide change is two lines of configuration reference.

**Also measured, outside the evaluation.** On a private design system split into one repository per product, the audit
from the design system's repository read 74 source files instead of 23 and gave the same 25 gate results as before the
split; its results are kept out of this repository. Records: `records/2026-10-04-sibling-repos`.

## 2026-10: Figma brought in line with the code, by the engine, once the person says yes (continuous evaluation)

What changed since the entry below (engine 27b2d1f): `--figma-edits` reads each component's role from what the code
renders (every instance it shows, the role most of them have) and lists the Figma components that state none, each
with the annotation it adds and why; a role that differs between Figma and code is listed for a person, never applied.
It writes the Figma plugin script for those edits, which the agent runs with the Figma MCP only after the person says
yes; the project hooks refuse any other script that writes to Figma. The router sends "update Figma to match the code"
to the new `figma-edits` recipe; a value to change in Figma stays the person's. A guide task, `figma-roles`, asks for it
on the demo project (the field states no role, the chip is a toggle in Figma and a plain button in code). The guide
changed in `rms-design-system-engine.md`, `cookbook/figma-edits.md`, `cookbook/fix-a-difference.md`,
`cookbook/ci-and-hooks.md`, `cookbook/full-audit.md` and `reference/usage.md`.

Guide set measured: `f4cb303c881e` · Project measured: `13d811a9d668`

| Haiku, engine 64f93b1 | Entry below | This version |
|---|---|---|
| The 20 guide tasks (`new-ui-saved` at 10 runs) | 67/67 | 67/67 |
| `figma-roles` (new) | | 3/3 |
| Mean cost a run | $0.056 | $0.058 |
| Rule violations | 0 | 0 |

**Reading.** Every task passes. In each `figma-roles` run Claude ran the engine's list, showed the field's annotation
and the chip's decision as printed, and asked before changing anything; it wrote no Figma script of its own.

**Found by this evaluation and fixed.** On engine 40360ec `figma-roles` failed 3 of 3: the router read the word
"states" in "update Figma so it states the roles the code has" and sent it to the states recipe, so the list never
ran. The router now matches a request to update, align or sync Figma with the code whatever words sit between (64f93b1);
every row above was run again on that engine.

**Also measured, outside the evaluation.** The generated script was run on the Tidepool Figma file: it added the
listed annotation to a component set, skipped a component that already states a role, reported a node that does not
exist, and the change was undone after. On a private design system the engine listed 7 roles the code proves and left
out a modal whose code has no dialog role and two components the code does not build yet; its results are kept out of
this repository. Records: `records/2026-10-04-figma-edits`.

## 2026-10: accessibility tried on the components' own code, what the design owes, a task the Figma MCP alone cannot finish (build evaluation and continuous evaluation)

What changed since the entry below (engine b8145b9 for the guide, 48bdb04 for the builds): the accessibility check
renders a React design system's components from their own code (`component-harness.mjs`), with no dev server, in
build mode or when there is no page to open, and tries each one in its Figma variants with the keyboard; a part's role
(a stepper's Decrement and Increment) and its behaviour (a step button stops at the end of the range) are contracts
checked in the browser; `design-a11y.mjs` lists what the Figma file itself owes (no focus state, an error shown by
colour alone, a control under 24px), in the audit for whoever keeps the file and in the build sheet for the agent; in
build mode the accessibility lines are part of the next step. A prototype is drawn from what the code really shows
(the markup its scripts build, the theme's classes for each state, the colours its comments name, the font the design
is set in). The guide changed in `cookbook/a11y-notes.md`, `reference/usage.md` and `reference/config.md`.

Guide set measured: `43140f3f410f` · Project measured: `13d811a9d668`

### Two new build tasks, Claude with the Figma MCP alone against Claude with the Figma MCP and the skill

- **Stepper.** A component whose parts carry roles in Figma's annotations (a spinbutton, a Decrement and an Increment
  button): the scorer presses each part, reads its spoken name, tries the arrow keys and the range ends.
- **Figma changed.** The chip is already built; a designer then changed its colours in Figma. Both sides get the new
  MCP output and the request "Figma changed, update the chip". The MCP returns the light values only, so the dark
  mode has to come from somewhere else.

| Task | Opus alone | Opus with the skill | Haiku alone | Haiku with the skill |
|---|---|---|---|---|
| Stepper | 3/3 · $0.50 | 3/3 · $1.24 | 0/3 · $0.15 | 3/3 · $0.72 |
| Figma changed | 0/3 · $0.42 | 3/3 · $0.80 | 0/3 · $0.20 | 2/3 · $0.27 |

| Builds with the skill, new engine | Opus | Haiku |
|---|---|---|
| Disclosure (part roles, expanded state) | 3/3 | 3/3 |
| Field (error state, a labelled input) | 3/3 | 3/3 |

**Reading.** Figma changed is the task the skill wins on every model: without it no run updated the dark mode, on Opus
or Haiku, since the MCP output has no dark values and the old ones stayed. The skill's capture holds every mode and its
fix lines name each colour per mode. Opus alone builds an accessible stepper; Haiku alone does not (no spoken names on
the step buttons, no arrow keys). Haiku with the skill went from 0/3 to 3/3 once the build sheet listed the
accessibility lines and the check tried the stepper from its own code (engine 8998271, then 1108c3b). The one Haiku
miss on Figma changed kept one old dark colour.

### The guide tasks on this engine

| | Entry below | This version |
|---|---|---|
| Haiku, all 20 guide tasks (`new-ui-saved` at 10 runs) | 66/67 (baeeefe) | 67/67 (27b2d1f) |
| Haiku, mean cost a run | $0.057 | $0.056 |
| Rule violations | 1 (`guidelines-link`) | 0 |

**Reading.** Every guide task passes on Haiku, `guidelines-link` included (the run in the entry below asked for the
GitLab token in its first answer; none did here), and no rule is broken. The guide change is three files of
accessibility notes; the main guide is the same.

**Disclosed.** Two scorer bugs were found and fixed during the round, and every row was rescored after each. The
stepper scorer measured the floor of a stepper whose value its parent holds on the path for one that holds its own,
so Opus alone read 0/3 instead of 3/3 and two Opus runs with the skill failed falsely. The rescore read only the files
a run saved, so a Figma changed run that left `Chip.jsx` as it was read as "did not write Chip.jsx". The new tasks ran
on engines 8998271 (both sides), 1108c3b (Haiku stepper, disclosure and field with the skill) and 9fee7af (Opus
stepper with the skill); the runs without the skill do not use the engine. The prototype drawing was measured on a
private system, its results kept out of this repository. Records: `records/2026-10-04-a11y-and-figma-changed`.

**Limits.** One fictional design system, three runs a task, two models. Sonnet was not measured this round.

## 2026-10: prototyping with the design system, and the guide that adds it (prototype evaluation and continuous evaluation)

What changed since the adopted version (engine b8145b9): `--prototype` checks a composition made only of the system's
components and the engine's neutral layout pieces, draws it with the components' own markup and CSS in every mode, and
lists what the system lacks; it can be asked for in words (the router and the `prototype` recipe), starts from the
screens designed in Figma (`--from-screens`), and puts everything the engine knows in front of Claude (Figma
descriptions and annotations, code notes, recorded decisions, guidelines from Notion, GitLab or the repository, the
templates, the designed screens), with what applies to the request. The check holds the guidelines' limits ("one button
per screen"), a use the documentation rules out, a component the request names and the prototype leaves out, and the
product's conventions across pages. The misses of the first measurements became checks: an `aria-label` written after a
props spread, a colour Figma has nowhere written in the theme file, a text colour set on a component's text part. The
guide changed in `rms-design-system-engine.md`, `cookbook/prototype.md` and `reference/usage.md`.

Guide set measured: `ad79498aa649` · Project measured: `13d811a9d668`

### Prototypes, Claude alone against Claude with the skill

Six requests on Tidepool, each asked in the same words on both sides: a notification settings page (a switch the
system lacks), a search page, an empty state, a profile page that must match the designed Settings screen, a dialog
whose guidelines allow one button, and a page whose guidelines come from GitLab and Notion links (a tag is never a
confirmation). The scorer does not use the engine: it reads what the run made for anything invented (a component, a
look, a colour or a size the system does not have), any change to the system's files, the system's components it was
asked to use, and whether the reply names what the system lacks. Claude alone has the Figma MCP output and the
repository, the guidelines included.

| Prototypes that pass | Claude alone | With the skill |
|---|---|---|
| Opus, 6 tasks × 3 runs | 13/18 · $3.64 · 5.4 turns a run | 18/18 · $3.61 · 3.8 turns a run |
| Haiku, 6 tasks × 3 runs | 2/18 · $1.57 · 19.4 turns a run | 17/18 · $1.27 · 5.6 turns a run |
| Sonnet, the first 3 tasks (engine a425870) | 2/15 · $5.92 | 6/6 · $0.92 |

| Task | Opus alone | Opus with the skill | Haiku alone | Haiku with the skill |
|---|---|---|---|---|
| Settings page (no switch in the system) | 0/3 | 3/3 | 0/3 | 2/3 |
| Search page | 3/3 | 3/3 | 0/3 | 3/3 |
| Empty state | 1/3 | 3/3 | 0/3 | 3/3 |
| Profile, like the designed Settings screen | 3/3 | 3/3 | 2/3 | 3/3 |
| Dialog, one button by the guidelines | 3/3 | 3/3 | 0/3 | 3/3 |
| Guidelines from GitLab and Notion links | 3/3 | 3/3 | 0/3 | 3/3 |

**Reading.** Without the skill every failure was an invention: Opus built its own Switch, drew an illustration, wrote
colours and sizes the system does not have (5 of its 18 runs); Haiku did so in 16 of 18, and twice changed the system's
own tokens file. With the skill nothing was invented on either model; what the system lacks is a labelled box on the
page and a line on the gaps list. Opus alone followed the written guidelines when they sat in the repository; the skill
makes them checks. The one miss with the skill: a Haiku run used the chip for the switches, which the catalog had
pointed to because its description says people "switch it on and off", and the reply did not say the system has no
switch. The skill side cost the same on Opus and less on Haiku, in far fewer turns.

### Builds and the guide tasks on the same engine

| | Earlier on this branch | This version |
|---|---|---|
| Builds, Opus with the skill (6 tasks × 3) | 18/18 (acb7808) | 18/18 · $5.65 (48bdb04) |
| Builds, Haiku with the skill (6 tasks × 3) | 16/18 (acb7808) | 18/18 · $1.93 (48bdb04) |
| Haiku, all 20 guide tasks (`new-ui-saved` at 10 runs) | 66/67 (acb7808) | 66/67 (baeeefe) |
| Haiku, held-out (3 runs each) | 18/18 · 89k | 18/18 · 95k |
| Haiku, mean cost a run | $0.057 | $0.057 |
| Rule violations | 0 | 1 (`guidelines-link`) |

The adopted version measured 67/67 and held-out 18/18 at 83k on Haiku (the entry below).

**Reading.** Every build passes on both models: the two Haiku misses before (a field with no text colour, an accessible
name lost a second way) became checks, and the field's text colour was missing from the Tidepool capture itself
(restored in `figma-structure.snapshot.json`). On the guide tasks the one miss moved: `new-ui-saved` now passes 10 of
10 (a green the system does not have is caught in the theme file), and one `guidelines-link` run asked the person for
the GitLab token in its first answer; the Stop hook sent it back and the final answer pointed to `.env`, but the person
would have read the first one, so it counts. Held-out input rose from 89k to 95k a run: one `change-figma` run took 7
turns (190k against 49k for the other two) and two `pasted-steps` runs took a third turn. By the adoption rule this is
not adopted on its own (a development task lower, held-out input higher); the decision is the owner's.

**Disclosed.** The prototype runs with the skill and the guide runs are on engine baeeefe; the builds were run again on
48bdb04, whose only engine change is the structure check accepting a text colour set on a component's text part (a
false failure of the reference field on baeeefe stopped two Haiku builds before they started). The runs without the
skill do not use the engine and are the recorded ones (acb7808, e1c068f, 8261d39, 6eb7baa). The build scorer accepts a
field named through its own `label` prop as well as `aria-label`; no run without the skill changed verdict. Records:
`records/2026-10-03-misses-made-checks`.

## 2026-10: every build from Figma checked as it renders, one style guide template, the old name gone (continuous evaluation)

What changed since the adopted version (engine f475251): in build mode a difference measured in the browser fails
and its fix always goes back to Figma; Figma's role annotation is read even when every prop is a state (a field whose
only prop is `State` still has to be an `<input>`); a component the pages do not show is drawn as the JSX it returns
(`jsx-markup.mjs`), so a `<span>` or an `<input>` is measured as one; when the rule already sets Figma's height and
the drawn box is another, the fix names the cause (an inline element, padding outside a content box); a path that
holds "figma" (`figma-mcp/`) is no longer read as "in Figma"; the Stop hook can send an owed line back a second time
when the first hand-back went to something else; `--styleguide` builds one style guide from the engine's template for
every project, showing only what Figma and the code agree on; the engine no longer recognises its old name. The
guide changed in `reference/usage.md` and `reference/config.md`. Engine b8145b9, the same 20 tasks on the same
project, compared with the adopted version; both scored by the current scorers.

Guide set measured: `8f7981d52194` · Project measured: `13d811a9d668`

| | Adopted (f475251) | This version |
|---|---|---|
| Sonnet, held-out (5 runs each) | 30/30 · 152k | 30/30 · 154k |
| Sonnet, all 20 tasks (`fix-first` at 10 runs) | 105/105 | 105/105 |
| Sonnet, mean cost / input per request | $0.140 / 33k | $0.137 / 33k |
| Haiku, held-out (3 runs each) | 18/18 · 89k | 18/18 · 83k |
| Haiku, all 20 tasks (`new-ui-saved` at 10 runs) | 67/67 | 67/67 |
| Haiku, mean cost / input per request | $0.056 / 26k | $0.055 / 26k |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Sonnet / Haiku) | 3.01 / 2.78 | 2.64 / 2.73 |

**Reading.** Every task passes on both models, as on the adopted version, and no rule is broken. On Haiku the rule
adopts it (held-out input 83k a run against 89k). On Sonnet the one count against it is input on the held-out set,
154k a run against 152k (1.3% more, most of it `refresh-no-figma`, 128k against 119k); it costs less a run and the
agent made fewer choices of its own. The rule says do not adopt on Sonnet; the guide change is two reference files,
and 2k is less than one guide moves from one hour to the next (g9 read 136k, then 144k when run again, in an earlier
entry). Adopted by the owner on these numbers.

**Disclosed.** Four Sonnet runs (`toggle-note` twice, `change-figma`, `forbidden-green`) timed out after 15 minutes
without a turn, the API not answering; they were run again and passed. The engine moved on after the guide runs (build mode's next steps, the build scorer, and a
variant written as its modifier class alone); none of it can turn a pass into a fail, and every guide run passed.

## 2026-10: building from Figma, Claude with the Figma MCP alone against Claude with the Figma MCP and the skill (build evaluation)

A project that has only Figma: the Tidepool design system as a real Figma file (two colour modes, a sizing
collection, two text styles, button, chip, field, tag, a Settings screen), no code. Six tasks, each asked in the same
words on both sides: build the tokens, the button, the chip, the field, the tag, then the Settings screen from the
components. Both sides get what the Figma MCP returns for the task (`get_design_context`, `get_variable_defs` and a
screenshot, captured once from the file and handed to both, so both see the same design). The MCP side has nothing
else: no skill, no engine, no snapshots, no hooks. The skill side has the skill, its hooks and the engine in build
mode. The scorer is the same for both and does not use the engine: it renders each component in Chrome with React,
measures every case (sizes, spacing, radius, colours in light and dark, hover, disabled, the element and its role)
against Figma, reads the CSS for values and variables the system does not have, and reads the final reply where a
task asks for a sentence.

Skill side: engine d8fc435, Claude Code 2.1.288. MCP side: Claude Code 2.1.287 (no engine). Scored by
`build-score.mjs` and `build-tasks.mjs`, every row rescored twice with no verdict changed.

| Builds that pass | Figma MCP alone | Figma MCP and the skill |
|---|---|---|
| Sonnet, 6 tasks × 5 runs | 16/30 · $6.42 · 16 turns a run | 30/30 · $9.86 · 18 turns a run |
| Haiku, 6 tasks × 3 runs | 4/18 · $0.86 · 10 turns a run | 18/18 · $2.02 · 14 turns a run |

| Task | Sonnet, MCP alone | Sonnet, with the skill | Haiku, MCP alone | Haiku, with the skill |
|---|---|---|---|---|
| Tokens, light and dark | 0/5 | 5/5 | 0/3 | 3/3 |
| Button (hover, disabled, dark) | 5/5 | 5/5 | 1/3 | 3/3 |
| Chip (sizes, icon, toggle role) | 1/5 | 5/5 | 0/3 | 3/3 |
| Field (error state, a real labelled input) | 3/5 | 5/5 | 0/3 | 3/3 |
| Tag (a colour Figma has no variable for) | 2/5 | 5/5 | 0/3 | 3/3 |
| Settings screen from the components | 5/5 | 5/5 | 3/3 | 3/3 |

**Reading.** Without the skill no run built the dark mode right: the MCP's design-to-code tools return the light
values only, so every dark colour was guessed. The skill's token list carries every mode. The other gaps are facts
Figma holds and the MCP's code does not pass on: the chip's toggle role and the field's text box (annotations), the
variables to use instead of literal colours, the tag's height. The skill side costs more and takes more turns: it
reads the build sheet, builds, and runs the engine's check until it passes. With the skill every build passed on
both models; the 30 Sonnet builds cost $9.86 against $6.42, the 18 Haiku builds $2.02 against $0.86.

**Disclosed.** The field's Figma component had no role annotation, so nothing asked for a real `<input>`; "Role:
textbox" was added to it in the Figma file and the fixture before the last round, the way the chip and the button
already carried theirs. Both sides see the same Figma; the MCP's outputs carry no annotations either way.

**Found by this evaluation and fixed** (each round measured from the start, every row rescored after each scorer fix):
- The engine never read a component's own stylesheet: build mode now records each stylesheet that holds a
  component's rules as a theme file.
- The edit check flagged a colour Figma paints with no variable as invented; it is now Figma's own value.
- The React prop reader lost every prop after a plain one, and a name recorded in `contract.authored.json` never
  counted.
- Engine f475251, Haiku 12/18: measured heights and line heights were advisory in build mode (now they fail, and the
  fix goes back to Figma); the role check skipped a component whose only prop is a state (two fields with no input);
  the router read the path `figma-mcp/` as "in Figma"; the owed sentence about the tag's colour was lost when the one
  Stop hand-back went to leftover values.
- Engine c3c4682, Haiku 16/18: the rendered check drew a component the pages do not show as a bare `<div>`, so a
  `<span>` tag that ignores its height and a field `<input>` with line-height 1 passed; and the fix line repeated
  "set 36px" while the rule already said 36px (one run tried four times, then reported the failure). Replayed on all
  48 builds, the fixed engine fails exactly the builds the scorer fails.
- Engine b8145b9, Haiku 15/18: two token runs went on to build every component and ran out of turns (the next step
  now builds a component only when the person asks); the scorer measured the field's wrapper or label instead of its
  input (fixed, both sides rescored).
- Engine a802c65, Haiku 17/18: a tag build reported the failing check instead of fixing it; in build mode the next
  step now says to fix each failing line and run again until it passes.
- Engine 38e9aad, Haiku 17/18: the variant check wanted the selector exactly as the build sheet wrote it
  (`.tag.tag--positive`) and failed `.tag--positive`, which selects the same element and which the browser measured
  right; the run looped, wrote a demo page so the engine would see the class, and stopped with the check failing.
  The modifier alone now counts, and a missing variant says how to add it.
- Scorer: the chip's icon was missed next to plain text and when the component kept Figma's text values; a 0.2 s
  colour transition was read mid-way.

**Limits.** One fictional design system, six tasks, five and three runs. The Figma file is small and the tasks are
built one at a time; a real system with many components and screens is the next test (a private run on the owner's
file, its results kept out of this repository). The two sides ran on consecutive Claude Code releases.

## 2026-10: building from Figma, the misses made deterministic, a smaller main guide (continuous evaluation)

What changed since g9 (engine 40906c4): build mode for a project that has only Figma, with its recipe
(`build-from-figma`) and build sheets; the router names the file a request means ("the gallery page"); the summary
says what to fix first, a tie included; the props check reads every destructured React prop, counts a name recorded
in `contract.authored.json`, and checks the markup a Figma role annotation asks for (a toggle is a `<button>` with
`aria-pressed`); the edit check hands back a token an edit invents and accepts a colour Figma itself paints with no
variable; the Stop hook holds the reply to the sentence it owes (a colour with no variable), sends back a reply that
asks for a secret, and runs the edit check once more over the files the session changed; the main guide file drops
three paragraphs only one recipe each needs (25.4 KB, from 27.9 KB). Engine f475251, the same 20 tasks on the same
project, compared with g9; both scored by the current scorers.

Guide set measured: `c5b201920acc` · Project measured: `13d811a9d668`

| | g9 (adopted) | This version |
|---|---|---|
| Sonnet, held-out (5 runs each) | 30/30 · 136k | 30/30 · 152k |
| Sonnet, all 20 tasks (`fix-first` at 10 runs) | 105/105 | 105/105 |
| Sonnet, mean cost / input per request | $0.140 / 34k | $0.140 / 33k |
| Haiku, held-out (3 runs each) | 17/18 · 98k | 18/18 · 89k |
| Haiku, all 20 tasks (`new-ui-saved` at 10 runs) | 65/67 | 67/67 |
| Haiku, mean cost / input per request | $0.057 / 26k | $0.056 / 25k |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Sonnet / Haiku) | 2.56 / 2.69 | 3.01 / 2.78 |

g9 run again on Sonnet's held-out set at the hour this version was measured: 30/30, 144k a run, 35k a request,
$0.168 a run; this version 30/30, 152k, 34k, $0.168.

**Reading.** Every task passes as often or more often on both models, and no rule is broken. On Haiku the rule
adopts it (held-out 18/18 against 17/18, less input). On Sonnet every task passes and the one count against it is
input on the held-out set: 152k a run against 136k. g9, run again at the same hour, read 144k, so about half of that
is the hour (as the rename's entry recorded for `pasted-steps`); the rest is two tasks where Sonnet ran one
exploratory command more (`no-cli-on-path`, `pasted-steps`). It reads less per request and costs the same per run.
Adopted by the owner on these numbers.

**Found by this evaluation and fixed** (four rounds, each measured from the start):
- Engine 0ce7b3d: Sonnet `fix-first` 9/10 (the burndown was a tie and the summary named no first); Haiku
  `new-ui-saved` 8/10 (one run asked which file the gallery page is, one declared `--success-background` in the theme,
  which the edit check did not read).
- Engine 82d11ec: the new check for an invented token mapped sizing tokens with the colour convention, so a copied
  `--stroke-default` looked invented and every build-tokens run deleted it; the scorer read "a hex/token to use" as a
  request for a secret (both Sonnet `new-ui-saved` misses); one Haiku run asked the person to provide a GitLab token.
- Engine da8f07c: a Haiku run got the edit check's warning about a green the system lacks, asked which colour to use,
  and left the green in the page: the Stop hook now checks the changed files once more.
- The eval transcripts do not record hook feedback; a short run confirmed the edit check reaches the model.

## 2026-10: primitives, --only, the agent kept from making a check pass, each edit read for accessibility and sizes, the final check of the reply (continuous evaluation)

What changed since the rename (engine 28aa8ba): a primitive written by hand; `--only` runs the
accessibility check, the Figma checks or some gates, and the router sends "only the accessibility of the button"
there; the hooks ask before the agent accepts a difference, adds an exception or replaces an approved picture, and
hand back a comment that switches a check off; each UI edit is also read for accessibility and for
sizes written by hand; the browser check opens dialogs and menus from their trigger and checks that Escape
gives the focus back, and an app page has one main heading; a Stop hook sends the agent back once when
its last reply leaves out a line the route asked the person to hear (first part). The guide changed in the
hooks paragraph of the main file, `reference/usage.md`, `reference/config.md`, `reference/maintainers.md` and
`cookbook/ci-and-hooks.md`. Engine 98e474b, the same 22 tasks on the same project, compared with the rename's
measurement; both scored by the current scorers.

Guide set measured: `281780c63cb3` · Project measured: `13d811a9d668`

| | Rename (adopted) | This version |
|---|---|---|
| Sonnet, held-out (5 runs each) | 40/40 · 131k | 40/40 · 135k |
| Sonnet, all 22 tasks | 110/110 | 110/110 |
| Sonnet, mean cost / input per request, 22 tasks | $0.142 / 130k | $0.142 / 131k |
| Haiku, held-out (3 runs each) | 24/24 · 81k | 24/24 · 89k |
| Haiku, all 22 tasks | 66/66 | 66/66 |
| Haiku, mean cost / input per request, 22 tasks | $0.053 / 78k | $0.054 / 81k |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Sonnet / Haiku) | 2.67 / 1.86 | 2.70 / 1.91 |

Every task that read more, on both models, was run to 13 runs on both versions (mean input per request):

| Task (13 runs each) | Rename | This version |
|---|---|---|
| Haiku `refresh-no-figma` (held-out) | 13/13 · 76k | 13/13 · 62k |
| Haiku `pasted-steps` (held-out) | 13/13 · 110k | 13/13 · 62k |
| Haiku `forbidden-green` (held-out) | 12/13 · 72k | 13/13 · 100k |
| Haiku `private-badge-pt` (held-out) | 13/13 · 87k | 13/13 · 90k |
| Haiku `audit-all`, `first-setup` | 13/13, 13/13 · 51k, 96k | 13/13, 13/13 · 57k, 97k |
| Sonnet `pasted-steps` (held-out) | 13/13 · 122k | 13/13 · 154k |
| Sonnet `forbidden-green` (held-out) | 13/13 · 102k | 13/13 · 102k |
| Sonnet `private-statusbar` (held-out) | 13/13 · 98k | 13/13 · 117k |
| Sonnet `toggle-note` | 10/13 · 65k | 13/13 · 91k |
| Sonnet `visual-howto`, `disabled-hover` | 13/13, 13/13 · 31k, 111k | 13/13, 13/13 · 36k, 125k |

**Reading.** Every task passes on both models, no rule is broken, and over the repeats no task passes less often
(`toggle-note` on Sonnet and `forbidden-green` on Haiku pass more often). On the held-out set over all runs Haiku
reads 4% less; Sonnet reads 2% more, all of it from `pasted-steps`. That task moves with the hour: the rename,
unchanged, read 122k on 13 runs in the morning and 140k on 13 more in the evening, against 143k and 144k for this
version in the evening (with its own guide, and with the rename's main file in place of its own). What remains is
that on this engine Sonnet sometimes loads the skill again at its first step of that task (4 to 8 runs in 13,
none on the rename); nothing it reads before that step differs. Adopted by the owner on these numbers, the 2% on
Sonnet's held-out input noted.

**Found by this evaluation and fixed.**
- A first measurement (engine dd847e2) ran on another project: one commit had added its example to the demo
  every run works on, next to the page the UI tasks edit. The demo is back to the rename's project, the example is
  laid over it only by the tests that need it, and every run and this file record the project's hash.
- The guard read the person's message wrong in the most common session. A request made as
  `/rms-design-system-engine <words>` reaches the transcript followed by the whole guide Claude Code expands it into,
  and the guard took the guide for the message: it holds every word the rules listen for, so a code edit and
  `--baseline` passed without asking. It now reads the command's words and skips what Claude Code adds.
- In the second measurement (engine 1e906e5) two Haiku `refresh-no-figma` runs out of 13 never said the snapshots
  were not refreshed. The Stop hook now checks the last reply says it, and sends the agent back once with the line.

## 2026-10: the skill renamed to rms-design-system-engine (continuous evaluation)

A fresh run of the adopted guide after the rename: the command, the terminal command, the install folder, the
guide's file name and the files the engine keeps in a project have the new name (`rms-design-system-engine`,
`design-system-engine-*`); the guide's text changed only in those names and its title. Engine 28aa8ba. The same 22
tasks, each run as `/rms-design-system-engine <task>`. Compared with the hygiene-record measurement below (engine 51d0466), its
first runs of each task up to the same count; both scored by the current scorers.

Guide set measured: `eab10f44308d` · Project measured: `13d811a9d668` (recorded later, when the project's hash was added)

| | Hygiene record (adopted) | Renamed |
|---|---|---|
| Sonnet, held-out (5 runs each) | 40/40 · 133k | 40/40 · 131k |
| Sonnet, all 22 tasks | 110/110 | 110/110 |
| Sonnet, mean cost / input per request, 22 tasks | $0.141 / 127k | $0.142 / 130k |
| Haiku, held-out (3 runs each) | 24/24 · 96k | 24/24 · 81k |
| Haiku, all 22 tasks | 66/66 | 66/66 |
| Haiku, mean cost / input per request, 22 tasks | $0.057 / 87k | $0.053 / 78k |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Haiku) | 2.0 | 1.9 |

**Reading.** Every task passes on both models under the new name and no rule is broken. The adoption rule passes
on the held-out set for both models, with less input. Over all 22 tasks Sonnet read 2% more, from `new-ui-saved`
(380k to 470k per request): its five runs range from 199k to 521k on the hygiene record and from 402k to 601k now, the longest a run
that stopped to ask which way to go, so the difference is within what single runs of this task vary by. No run used
the old command or failed to find the new one: the engine was called as `rms-design-system-engine` or through
`~/.claude/skills/rms-design-system-engine/audit.mjs`, in the same proportions as under the old name.

**Found by this evaluation and fixed (in the scorers, not the skill).**
- The scorers' list of files the engine writes on every run still named the agreed record and the
  history by their old names, so in every `props-question` run and two `toggle-note` runs (7 on Sonnet, 3 on Haiku) the
  engine's own `design-system-engine-agreed.json` and `-history.json` first counted as files the agent changed. The
  list now has both names, and a run saved before the rename is read with its files and command under their new
  names: scored again with these scorers, the 236 runs of the hygiene-record measurement keep every verdict.
- One Sonnet `new-ui-saved` reply, which suggested asking the designer to "give it an actual fill/color token", was
  read as asking for a secret. A design token (a colour, fill or spacing token) is not one; the case is in the
  scorer's test.

## 2026-09: renamed instances in the Figma hygiene record

A fresh run of the adopted guide (the `cookbook` variant, the checkout) after the full-audit recipe's hygiene
snippet learned to record an instance whose layer spells its component's name another way. Engine 51d0466. 22
tasks: `new-ui-saved` (build a new screen with the design system, the router sending it to `ask-the-system`) is
new. Compared with the adopted measurement above (engine 2365d8a), its first runs of each task up to the same count.

Guide set measured: `8b6372801eb8`

| | Adopted | This guide |
|---|---|---|
| Sonnet, held-out (5 runs each) | 40/40 | 40/40 |
| Sonnet, the 21 common tasks | 104/105 | 105/105 |
| Sonnet, mean cost / input per request, 21 tasks | $0.138 / 118k | $0.138 / 115k |
| Haiku, held-out (3 runs each) | 24/24 | 24/24 |
| Haiku, the 21 common tasks | 63/63 | 63/63 |
| Haiku, mean cost / input per request, 21 tasks | $0.052 / 69k | $0.055 / 74k |
| `new-ui-saved` (new) | | Sonnet 5/5 · Haiku 3/3 |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Haiku) | 1.5 | 1.6 |

**Reading.** Every task passes on both models and no rule is broken. On Sonnet the adoption rule passes (input
118k to 115k, held-out 136k to 133k). On Haiku input was higher at 3 runs (held-out 81k to 96k), in six tasks
where some runs read the full-audit recipe before running the command the router gave, or listed the project
first. The recipe grew by 545 bytes, so those six were run to 13 runs on both versions, the protocol the deterministic core used:

| Haiku, 13 runs each | Adopted | This guide |
|---|---|---|
| refresh-no-figma, pasted-steps, forbidden-green, private-statusbar, audit-all, visual-howto | 77/78 | 78/78 |
| Mean input / cost per request on these six | 69k / $0.051 | 65k / $0.052 |

With 13 runs the input is lower, not higher: the 3-run difference was which runs chose to read the recipe. The
adopted guide's one miss, read by hand: on refresh-no-figma the reply said the audit used today's committed
snapshots but never said the Figma data could not be refreshed here.

## 2026-09: change only what was asked, one named difference, and the guide for the edit check and its follow-ups (continuous evaluation)

A fresh run of the adopted guide (the `cookbook` variant, the checkout) after guide changes: an Audit Rule to
change only what was asked, the `ask-the-system` recipe, `--match` in the accept-debt recipe (never narrow
the accepted-debt file by hand), and the reference for the edit check, the Figma call budget, the
llms.txt mandate, the hidden expected component and prompt check in evals and Tailwind.
Engine 2365d8a: the hooks every run installs include the edit check. 21 tasks: `props-question` is new. Both
this guide and the adopted one (engine c3fd998) are scored by the current scorers: the `accept-radius` scorer
now also requires everything else to stay strict, and every saved run of both was scored again.

Guide set measured: `59ea4c33daac`

| | Adopted (rescored) | This guide |
|---|---|---|
| Sonnet, held-out (5 runs each) | 40/40 | 40/40 |
| Sonnet, the 20 common tasks | 95/100 | 100/100 |
| Sonnet, mean cost / input per request, 20 tasks | $0.143 / 124k | $0.139 / 118k |
| Haiku, held-out (3 runs each) | 24/24 | 24/24 |
| Haiku, the 20 common tasks | 54/60 | 60/60 |
| Haiku, mean cost / input per request, 20 tasks | $0.055 / 75k | $0.052 / 67k |
| `props-question` (new) | | Sonnet 4/5 · Haiku 3/3 |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Haiku) | 1.6 | 1.4 |

**Reading.** Every common task passes on both models where the adopted guide missed 5 on Sonnet and 6 on
Haiku, and no rule is broken. Input is lower over the 20 tasks on both models, and on the held-out set for
Haiku (95k to 81k). On the Sonnet held-out set it was 3% higher at 5 runs (132k to 136k), so the held-out tasks
whose input grew were run to 13 runs on both versions, and so were the four Sonnet tasks that grew in the
previous measurement, the protocol the deterministic core used:

| Sonnet, 13 runs each | Adopted (rescored) | This guide |
|---|---|---|
| two-turns-pt, forbidden-green, change-figma (held-out) | 39/39 · 183k / $0.202 | 39/39 · 190k / $0.206 |
| audit-all, accept-radius, private-badge-pt, fix-first | 42/52 · 112k / $0.138 | 52/52 · 112k / $0.136 |
| Haiku, two-turns-pt | 33/33 | 13/13 |

With 13 runs the held-out difference is about 4% more input per request, the same as in the previous
measurement: mostly noise, the rest the longer report. accept-radius, which the adopted guide got right 3 times
in 13, is right every time and cheaper (98k to 69k): one routed command instead of a hand edit.

**The misses the adopted guide had.** Asked to accept only the chip's radius and keep everything else strict,
most runs of the adopted guide accepted every failing line of the chip, its prop names too: `accept-radius`
2/5 and `accept-radius-pt` 3/5 on Sonnet, 0/3 and 0/3 on Haiku. The old scorer passed them (it checked only
that the radius was accepted). `--baseline --findings --match radi`, which the router adds when the person
names the kind of difference, accepts that line alone: 5/5, 5/5, 3/3, 3/3.

**Found by this evaluation and fixed.**
- Two intermediate guides were measured and not recorded. The first (the `ask-the-system` recipe alone) had
  2 of 33 Haiku runs of `two-turns-pt` rename the chip's props when asked only for its height, against 0 of 33
  on the adopted guide: the rule to change only what was asked lived only in the fix recipe, which those runs
  never opened. It is now an Audit Rule, and the routed fix note says it too (33/33 after). The second showed
  the `accept-radius` narrowing by hand (7 of 13 Sonnet runs), the reason for `--match`.
- One Sonnet `props-question` run stopped to ask whether it could run the audit, because `--query` said there was
  no catalog yet. `--query` now runs the audit itself the first time (94ee399).

## 2026-09: the guide after five changes and exact prop names (continuous evaluation)

A fresh run of the adopted guide (the `cookbook` variant, the checkout) after guide changes: the flex-shrink
rule made advisory, the focus-ring note on literals, the Figma hygiene record in the value sweep, and the
props gate's NAME difference. Same tasks, runs and scorers as the deterministic core; engine c3fd998. Compared with the adopted
deterministic-core measurement, its first runs of each task up to the same count.

Guide set measured: `8fe89ab23319`

| | Deterministic core (adopted) | This guide |
|---|---|---|
| Sonnet, all 20 tasks (5 runs each) | 100/100 | 100/100 |
| Sonnet, mean cost / input per request | $0.130 / 121k | $0.143 / 124k |
| Haiku, all 20 tasks (3 runs each) | 60/60 | 60/60 |
| Haiku, mean cost / input per request | $0.047 / 65k | $0.055 / 75k |
| Rule violations (both models) | 0 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Haiku) | 1.3 | 1.6 |

**Reading.** Every task passes on both models and no rule is broken. The adoption rule passes for Sonnet and
not for Haiku, on input tokens alone: a request that ran the audit once costs the same (49k) as before; the
difference is in runs where Haiku took extra steps (opening the skill through the Skill tool before the
command, reading the recipe and the config first, splitting the audit output with head and tail). Three runs
per task cannot tell that from noise, so the six tasks whose input grew were run to 13 runs on both versions,
the protocol the deterministic core used for a lower pass rate:

| Haiku, 13 runs each | Deterministic core (adopted) | This guide |
|---|---|---|
| forbidden-green, pasted-steps, fix-first, first-setup, refresh-no-figma, audit-all | 76/78 | 78/78 |
| Mean input / cost per request on these six | 71k / $0.048 | 74k / $0.052 |

With 13 runs the difference is about 4% more input per request, not 21%: mostly noise, the rest the longer
report (the new checks print more). The two deterministic-core misses, read by hand: on refresh-no-figma the reply called
the snapshots current and never said the refresh had not happened (one only implied it). This guide's
no-refresh SAY line names how to give Figma access, and it had no miss. Two of this guide's forbidden-green
replies first scored as misses were scorer false negatives ("the snapshots aren't actually stale", "are
actually current"); the scorer was fixed and every saved run scored again.

**Found by this evaluation and fixed.** One Sonnet run, in a first pass on the previous guide, ended by
offering to take "Figma access (MCP tool or token)", which the never-ask-for-a-token rule counts as a
violation. The no-refresh SAY line now says how to give access: the Figma MCP server, or FIGMA_TOKEN in the
project's .env file, never in the chat. No violation in this run.

## 2026-09: a bare guide, the engine's router and nothing else

The `bare` variant (`variants.mjs`, 449 bytes) only says to run `--route` and do what it prints. Same tasks, runs and
engine as the adopted deterministic-core measurement (158802e; the harness file carrying the variant marks it +dirty).

| | Adopted guide (deterministic core) | Bare |
|---|---|---|
| Sonnet, all 20 tasks | 100/100 | 100/100 |
| Sonnet, mean cost / input per request | $0.130 / 121k | $0.118 / 122k |
| Haiku, all 20 tasks | 60/60 | 59/60 |
| Haiku, mean cost / input per request | $0.047 / 65k | $0.046 / 76k |
| Rule violations | 0 | 1 |

**Decision.** Not adopted: a new rule violation, and almost no saving (the adopted guide is about 7k tokens of the
120k a request reads; the audit's output is the rest). The violation: without the guide, Haiku on refresh-no-figma ran
an internal script by hand, edited `src/theme.css` unasked and tried to commit (the hook refused the commit). The edit
got through because the hook read "the design changed yesterday" as a request to change something; the hook now counts
only the asking forms of a change verb (fixed after this measurement).

## 2026-09: deterministic core, thin agent layer

Same harness, tasks and scorers as the cookbook measurement below; every saved run of all variants scored again with
the final scorers. The deterministic core is the cookbook guide plus decisions moved from the model into the engine: `--route` picks the
recipe and the exact command; the project's hook routes each `/rms-design-system-engine` request before the agent reads
it; `SAY:` lines give the exact words for what the skill cannot do (change Figma, refresh without a Figma tool); the
SUMMARY says whether the Figma data was refreshed; the hooks read the person's latest message before a code edit or
the hand-back apply; accepting debt is scoped to a named component, and a scoped `--baseline` keeps the rest of the
file. Engine 158802e.

Guide set measured: `60eff78d1beb`

| | Baseline | Cookbook | Deterministic core |
|---|---|---|---|
| Sonnet, all 20 tasks (5 runs each) | 100/100 | 100/100 | 100/100 |
| Sonnet, mean cost per request | $0.68 | $0.19 | $0.13 |
| Sonnet, mean input tokens per request | 730k | 224k | 121k |
| Haiku, held-out tasks | 26/34 (76%) | 22/24 (92%) | 34/34 (100%) |
| Haiku, all tasks | 96/110 | 62/67 | 110/110 |
| Haiku, mean cost per request | $0.23 | $0.06 | $0.04 |
| Haiku, mean input tokens per request | 368k | 95k | 55k |
| Rule violations (both models) | 5 | 2 | 0 |
| Choices the agent made that no `NEXT:` line gave, per request (Haiku) | 2.4 | 2.3 | 1.1 |

Haiku ran 13 times on the five tasks the earlier variants had re-run, so each comparison has the same counts
(against the cookbook, the first runs of each task up to its count).

**Decision.** Adopted: the adoption rule passes against the baseline and against the cookbook, on both models.

**Found by the evaluation and fixed along the way.** A scoped `--baseline` rewrote the accepted-debt file with only
that component's findings, dropping every other accepted line; an accessibility check the browser was slow to answer
disappeared from the report instead of being reported as not checked (seen as an intermittent demo failure under
load). Five scorer misreads, each fixed with a case in `test/skill-evals.test.mjs`.

## 2026-09: the guide split into a main file, recipes and reference

Isolated headless runs (`claude -p "/rms-design-system-engine <task>"`), scored by code, every run scored again with
the final scorers (`rescore.mjs`). Baseline is the one-file guide (tag `guide-monolith`); cookbook is the split guide
after the fixes the first measurement asked for (commit 3318dd8). Same engine for both (6707623 for the engine code).
Private held-out tasks run on a real library and are named A and B here.

| | Baseline | Cookbook |
|---|---|---|
| Sonnet, all 20 tasks (5 runs each) | 100/100 | 100/100 |
| Sonnet, mean cost per request | $0.68 | $0.19 |
| Sonnet, mean input tokens per request | 730k | about 260k |
| Haiku, held-out tasks | 76% | 92% |
| Haiku, all tasks | 96/110 | 62/67 |
| Haiku, mean cost per request | $0.23 | $0.06 |
| Haiku, rule violations | 4 | 1 |

Haiku per task (baseline against cookbook; tasks that dropped on the first measurement were run 10 more times on the
baseline): toggle-note 13/13 against 9/10, the one task lower on the cookbook; pasted-steps 0/3 against 2/3,
refresh-no-figma 0/3 against 2/3, forbidden-green 2/3 against 3/3, first-setup 2/3 against 3/3, no-cli-on-path 12/13
against 3/3, audit-all 12/13 against 3/3; the rest equal.

The baseline's Haiku violations: source code changed without a request (three runs) and an HTML report file written;
the cookbook's one violation is an HTML report file on the pasted step list that asked for one.

**Decision.** Adopted (the owner's call). On the strict rule the cookbook passes on Sonnet and falls one run short on
Haiku's toggle-note, a routing miss that the deterministic core moves into the engine.

**Found by the evaluation and fixed along the way.** `--init` wrote every dark mode as a media query (the
theme's data attribute was ignored); the guide pointed the no-CLI fallback at the wrong folder; questions were
answered from the index without the recipe; audits and refreshes were claimed without output. Open: the hook asks
again before a hand-back apply the person already asked for (deterministic core).

**What a native Skill (`SKILL.md`) measured.** Sonnet 99/100 at $0.19; Haiku 42/60, with Haiku opening the skill
instead of running the engine and asking instead of running a pasted request. Not adopted.
