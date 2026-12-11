// truth-clues.mjs - what the engine can already tell about which side came first, shown as facts while the team has
// not said which source is right.
//
// truth.mjs asks the team once which source is right, and never infers it. A team asked that question with nothing in
// front of it answers from memory. So while it is open, the report lists what the engine has already read that bears
// on it, each as a fact with its count, and suggests nothing: a clue says which side is ahead or which side moved,
// never which side is right, and the answer stays the team's. Nothing here is written anywhere, and no difference's
// side or wording changes.
//
//   onlyFigma   Figma components no code file is paired with                 (component-pairing.mjs, status none)
//   onlyCode    component files no Figma component is paired with            (component-pairing.mjs, codeOnly)
//   codeProps   props the code has and Figma does not, and in how many components  (the Code → design drift records)
//   codeFirst   token values the code changed since Figma was last read      (code-led-tokens.mjs, from git)
//   rounded     token values where one side reads as the other's, rounded    (the token check's own record of both)
//
//   roundedPairs(fails)              → [{ token, figma, css, copy: 'figma'|'code' }]  the side that reads as the copy
//   propsFromDrift(records)          → { props, components }
//   cluesOf({ … })                   → { onlyFigma, onlyCode, codeProps, codeFirst, rounded, unread }
//   clueLines(clues)                 → lines | []                         said under the question, facts only
//   gatherClues(ROOT, cfg, records)  → clues                              read from the project, each part on its own

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { OUT_DIR, PROJECT } from './names.mjs';
import { lengthPx } from './css-values.mjs';

const num = (v) => {
  const s = String(v ?? '').trim();
  if (!/^-?\d*\.?\d+(px|rem|em)?$/.test(s)) return null;
  const n = lengthPx(s, { unitless: true });
  return Number.isFinite(n) ? n : null;
};
const whole = (n) => Math.abs(n - Math.round(n)) < 1e-6;

// One value is the other rounded to a whole pixel, and the other is not whole: the whole one reads as the copy. Two
// whole values, or two that are further apart than rounding moves one, tell nothing.
export function roundedPairs(fails = []) {
  const out = [];
  for (const f of fails ?? []) {
    if (f?.figma == null || f?.css == null) continue;
    const a = num(f.figma), b = num(f.css);
    if (a == null || b == null || a === b) continue;
    if (whole(a) && !whole(b) && Math.round(b) === a) out.push({ token: f.token, figma: f.figma, css: f.css, copy: 'figma' });
    else if (whole(b) && !whole(a) && Math.round(a) === b) out.push({ token: f.token, figma: f.figma, css: f.css, copy: 'code' });
  }
  return out;
}

// The Code → design drift records say "<component>: <n> (<prop>, <prop>, …)".
export function propsFromDrift(records = []) {
  let props = 0;
  const components = new Set();
  for (const r of records ?? []) {
    if (!/Code → design drift/.test(r?.check ?? '')) continue;
    const m = /:\s*(\d+)\b/.exec(String(r.evidence ?? ''));
    if (!m) continue;
    props += Number(m[1]);
    const c = r.component ?? String(r.evidence).split(':')[0].trim();
    if (c) components.add(c);
  }
  return { props, components: components.size };
}

export function cluesOf({ onlyFigma = null, onlyCode = null, codeProps = null, codeFirst = null, rounded = null } = {}) {
  const unread = [];
  if (onlyFigma == null || onlyCode == null) unread.push('which components are only on one side (the components are not paired yet)');
  if (codeFirst == null) unread.push('which token values the code changed since Figma was read (no git history of the theme, or Figma not read)');
  return { onlyFigma, onlyCode, codeProps, codeFirst, rounded, unread };
}

const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function clueLines(c) {
  if (!c) return [];
  const facts = [];
  if (c.onlyFigma != null && c.onlyCode != null && (c.onlyFigma || c.onlyCode)) facts.push(`${s(c.onlyFigma, 'component')} only in Figma, ${c.onlyCode} only in the code.`);
  if (c.codeProps?.props) facts.push(`The code has ${s(c.codeProps.props, 'prop')} Figma does not, in ${s(c.codeProps.components, 'component')}.`);
  if (c.codeFirst?.changed) facts.push(`${s(c.codeFirst.changed, 'token value')} changed in the code since Figma was last read${c.codeFirst.since ? ` (${c.codeFirst.since})` : ''}.`);
  if (c.rounded?.length) {
    const byCopy = { figma: c.rounded.filter((r) => r.copy === 'figma'), code: c.rounded.filter((r) => r.copy === 'code') };
    const eg = (r) => `${r.token}: Figma ${r.figma}, the code ${r.css}`;
    if (byCopy.figma.length) facts.push(`${s(byCopy.figma.length, 'token value')} in Figma read${byCopy.figma.length === 1 ? 's' : ''} as the code's, rounded (${eg(byCopy.figma[0])}).`);
    if (byCopy.code.length) facts.push(`${s(byCopy.code.length, 'token value')} in the code read${byCopy.code.length === 1 ? 's' : ''} as Figma's, rounded (${eg(byCopy.code[0])}).`);
  }
  const lines = ['🔎 What the engine can tell so far, to help your team choose (facts, not a suggestion):'];
  if (facts.length) for (const f of facts) lines.push(`   • ${f}`);
  else lines.push('   • Nothing yet that shows which side came first.');
  lines.push('   Not read yet: when each component first appeared in Figma.');
  for (const u of c.unread) lines.push(`   Not read: ${u}.`);
  return lines;
}

// Each part read on its own: one that cannot be read is said as not read, never as nothing found.
export async function gatherClues(ROOT, cfg = {}, records = [], { outDir = OUT_DIR } = {}) {
  const readJ = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const parts = { codeProps: propsFromDrift(records) };
  try {
    const { loadPairing } = await import('./component-pairing.mjs');
    const p = loadPairing(ROOT, cfg);
    if (p.names?.length) { parts.onlyFigma = p.summary().none.length; parts.onlyCode = p.codeOnly().length; }
  } catch { /* not paired */ }
  const result = readJ(PROJECT.checkResult.now);
  if (result) parts.rounded = roundedPairs(result.fail);
  try {
    const L = await import('./code-led-tokens.mjs');
    const { loadCssSources } = await import('./css-source.mjs');
    const { allModes } = await import('./mode-resolver.mjs');
    const { resolveNamingSpec, tokenToVar, varToToken } = await import('./naming-convention.mjs');
    const vsnap = readJ(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
    const read = vsnap?._updated ?? null;
    if (vsnap && read) {
      const modes = allModes(cfg);
      const theme = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();
      const now = L.codeValues(loadCssSources(ROOT, theme).files, modes);
      let then = null;
      const at = L.themeAt(ROOT, theme, read);
      if (at) then = L.codeValues(loadCssSources(ROOT, theme, { exists: () => true, read: (f) => at.files.find((x) => resolve(ROOT, x.file) === resolve(f))?.text ?? '' }).files, modes);
      else then = L.codeAtRead(ROOT, outDir, read);
      if (then) {
        const spec = resolveNamingSpec(cfg);
        const plan = L.codeLedPlan({ figma: L.figmaValues(vsnap, modes), codeNow: now, codeThen: then, aliases: vsnap.aliases ?? {},
          toVar: (n) => tokenToVar(n, spec), toToken: (c) => { try { return varToToken(c, spec); } catch { return null; } } });
        parts.codeFirst = { changed: (plan.counts.changes ?? 0) + (plan.counts.created ?? 0), since: String(read).slice(0, 10) };
      }
    }
  } catch { /* the code at Figma's read cannot be read */ }
  return cluesOf(parts);
}

