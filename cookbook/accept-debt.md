# Accept known differences

**Use when.** the person wants known differences to stop failing while everything else stays strict, or says the team keeps a difference on purpose.

## Steps

1. A difference the team decided to keep (on purpose, intentional, by design): `rms-design-system-engine --keep --match <words>` with `--component <name>` when they name one, and `--reason "<their words>"`. Ask for the reason when they gave none, and never write one for them. Never `--baseline` for it: debt is what will be fixed. `--keep` alone lists what is kept; `--unkeep --match <words>` takes one back. Two tokens that hold one value and are two decisions (a spacing step and a root font size that agree by chance, "keep them apart", "not the same decision"): `rms-design-system-engine --apart <a>,<b> --reason "<their words>"`, never `--keep` (nothing differs between Figma and the code), and no merge is offered for the pair again. Ask which two tokens when they named none, and for the reason when they gave none.
2. One difference or a few, as debt to fix later: `rms-design-system-engine --baseline --findings` (each failing line accepted on its own), with `--component <name>` when the person names a component (it adds to the file and keeps every other accepted line), and `--match <word>` when they name the kind of difference (`--match radi` for the radius): only those lines are accepted, and the rest keeps failing. Never narrow `design-system-engine-baseline.json` by hand. Whole gates: `rms-design-system-engine --baseline`.
3. Only when the person asks. Say that `design-system-engine-kept.json` holds what is kept and `design-system-engine-baseline.json` the debt; commit them only when they ask.

Always: relay the SUMMARY block as it is, then follow its `NEXT:` line. Change code, config or snapshots only when the person asks for that change.

## Read more

- `rms-design-system-engine --reference usage`: *Adoption baseline / ratchet*, *Kept on purpose*

```recipe-check
rms-design-system-engine --summary
```
