// contrast-fix-code.mjs - a rendered state under its contrast, answered in the code: the system's own colour that
// passes in every mode (contrast-fix.mjs), written as a change to the declaration that sets the text colour, at its
// file and line, the way a parity difference is handed back (handback.mjs). Nothing is applied: the patch is kept for
// a person to read and apply with `git apply`, and a wrong one is undone with `git apply -R`.
//
//   contrastFixes(ROOT, cfg, cap, findings) → { lines, patched, file, fixes }
//     cap       the fresh code capture (code-capture.mjs): each component's colours per mode and state
//     findings  stateContrastFindings' failures
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { nearestPassing, fixWords } from './contrast-fix.mjs';

const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The backgrounds one state was drawn on, in every mode the capture drew it in.
export function groundsOf(cap, component, state) {
  const c = cap?.components?.[component];
  if (!c) return [];
  const st = state === 'default' ? null : c.states?.[state];
  return Object.entries(c.colors ?? {}).map(([mode, base]) => ({ mode, colour: st?.colors?.[mode]?.backgroundColor ?? st?.changed?.backgroundColor?.value ?? base?.backgroundColor })).filter((g) => g.colour);
}

// The system's colour tokens per mode, under the capture's own mode names, with the CSS variable each one is in the
// code. A token the code has no variable for is not offered: the change has to be writable.
export function codePalette(vars, cap, varOf) {
  const capModes = Object.keys(Object.values(cap?.components ?? {}).find((c) => Object.keys(c.colors ?? {}).length)?.colors ?? {});
  const figModes = Object.keys(vars?.color ?? {});
  const palette = {}, toVar = {};
  for (const m of capModes) {
    const fm = figModes.find((f) => key(f) === key(m)) ?? (figModes.length === 1 ? figModes[0] : null);
    if (!fm) continue;
    palette[m] = {};
    for (const [t, v] of Object.entries(vars.color[fm] ?? {})) {
      const cv = toVar[t] ?? varOf(t);
      if (!cv || (cap?.tokens && !cap.tokens[cv])) continue;
      toVar[t] = cv;
      palette[m][t] = v;
    }
  }
  return { palette, toVar };
}

export async function contrastFixes(ROOT, cfg, cap, findings = []) {
  const { OUT_DIR } = await import('./names.mjs');
  const { colorVarOf, loadParityMaps } = await import('./capture-compare.mjs');
  const { resolveNamingSpec } = await import('./naming-convention.mjs');
  const { codePatch, codePatchProof } = await import('./handback.mjs');
  let vars = null;
  try { vars = JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotVars ?? 'figma-vars.snapshot.json'), 'utf8')); } catch { /* no Figma variables: the code's own tokens are not read here */ }
  if (!vars?.color) return { lines: [], patched: 0, file: null, fixes: [] };
  const spec = resolveNamingSpec(cfg), maps = await loadParityMaps(ROOT, cfg);
  const { palette, toVar } = codePalette(vars, cap, (t) => colorVarOf(t, spec, maps));
  const fromVar = Object.fromEntries(Object.entries(toVar).map(([t, v]) => [v, t]));
  const primitives = (await import('./primitive-rule.mjs')).primitivesAllowedIn(ROOT, cfg), leaving = (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, cfg);
  const fixes = [], lines = [], seen = new Set();
  for (const f of findings) {
    const k = `${f.component}|${f.state}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const grounds = groundsOf(cap, f.component, f.state).filter((g) => palette[g.mode]);
    if (!grounds.length) continue;
    const failing = f.fgVar ? fromVar[f.fgVar] ?? null : null;
    const colours = Object.fromEntries(grounds.map((g) => [g.mode, f.fg]));
    const fix = nearestPassing({ primitives, leaving, failing, colours, grounds, threshold: f.threshold, palette, components: Object.keys(cap?.components ?? {}), component: f.component,
      // A declaration holds one colour for every theme, so its patch changes every mode: keeping a mode that passes
      // would need a rule of its own for that theme, which this patch does not write yet.
      keepPassing: false });
    const v = fix.token ? toVar[fix.token] : null;
    const where = f.fgAt ?? null;
    // The pair named, for the review of a colour fix: the token now and the one under it (contrast-swaps.mjs).
    fixes.push({ ...f, fgToken: failing ?? f.fgVar ?? null, bgToken: f.bgVar ? fromVar[f.bgVar] ?? f.bgVar : null, fix, var: v });
    lines.push(`${f.component} [${f.state}]: ${fix.gap ? fixWords(fix) : `${fixWords({ ...fix, token: v ? `var(${v})` : fix.token }, { failing: f.fgVar ? `var(${f.fgVar})` : failing })}${where ? `, at ${where}` : ''}`}`);
  }
  // A token at an opacity is written as the colour drawn at it, its own alpha replaced: `rgb(from var(--x) r g b / 80%)`.
  const diffs = fixes.filter((x) => x.var && x.fgAt).map((x) => ({ at: x.fgAt, field: 'color', ...(x.fix.opacity != null ? { figmaValue: `rgb(from var(${x.var}) r g b / ${Math.round(x.fix.opacity * 100)}%)` } : { expectedVar: x.var }), rule: x.fgRule }));
  const made = codePatch(ROOT, diffs);
  const { diff } = made;
  // Tried before it is offered: it applies, and each line it changes then holds the passing token (patch-proof.mjs).
  const proof = codePatchProof(ROOT, made, 'contrast-changes.diff');
  const patched = proof.offer ? made.patched : 0;
  if (proof.line) lines.push(proof.line.trim());
  let file = null;
  if (patched) {
    const dir = join(ROOT, OUT_DIR, 'handback');
    mkdirSync(dir, { recursive: true });
    file = join(OUT_DIR, 'handback', 'contrast-changes.diff');
    writeFileSync(join(ROOT, file), diff);
  }
  return { lines, patched, file, fixes };
}
