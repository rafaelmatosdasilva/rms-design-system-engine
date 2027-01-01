# The pages every rule is held to

Small design systems, all invented, each with one finished page. `test/page-systems.test.mjs` runs `--prototype` on every one: nothing may be said about a finished page, and a copy with one fault put in it must be told that fault and nothing else.

A rule about pages is easy to get right for the system it was written for and wrong for the next. Trying it on every real system takes hours. This takes about a minute, and runs with the other tests.

## When a new design system is tried

Every system the engine is tried on leaves something here, in the same pull request as the fix it led to:

1. **What it has that none here has** (a framework, a way to write themes, a kind of page, a density): a new system, or the page of one of these changed to have it.
2. **Something wrong the engine said about it**: put what it was said about into a finished page. The test fails until the engine is right.
3. **A fault the engine missed**: a new entry in that system's `faults`.

A failure that is not about a page (a token read wrong, a component drawn empty) gets its test beside the module that had it.

Everything is invented. No name, colour list or code of a real system goes in: only what made it different.

## `set.json`

| | |
|---|---|
| `holds` | what this system has that the others do not |
| `tools` | the folder of build tools it is drawn with (`test/.<tools>-tools`) |
| `page` | its finished page |
| `faults` | each fault: `put`, the piece of the page and what takes its place, and `said`, a piece of each line it must be told |
| `notes` | lines that are right to say about the finished page |
| `still` | true for a page with nothing to press |
