// truth.mjs - which source is right when Figma, the code and the documentation disagree.
//
// Three sources with equal standing give three truths and a referee, so one of them is right. No one is asked: the
// engine works it out from what it reads that says which side was copied from which (fromEvidence below), uses it, and
// says which side it took and the facts behind it. When those facts do not point one way, it works as it always has
// (Figma leads, unless its record shows the code changed since they last agreed) and says that this is its default. A
// `truth` a team writes in ds-config.json comes first.
//
//   figma  Figma is right; the code follows.
//   code   The code is right; Figma follows.
//   split  Figma is right about names and structure (components, props, variants, layers, slots); the code is right
//          about values and behaviour (sizes, spacing, colours, type, effects, motion, states).
//   docs   The documentation is right; Figma and the code both follow it. Never worked out: only a team writes it.
//
// What says who copied whom, and nothing else: how much each side has, how tidy its names are or how often it changes
// says which side is ahead or kept up, never which one the other was drawn from.
//   which side had each component first (first-seen.mjs)     names and structure, and values and behaviour
//   a token value one side holds rounded from the other's    values and behaviour: the rounded one is the copy
// A kind points one way when it has at least MIN such facts and SHARE of them agree. Names one way and values the other
// gives split when it is Figma's names and the code's values; the other way round has no setting, so it is not clear.
//
// One kept difference's own `--truth figma|code` (kept.mjs) still decides that difference. WCAG 2.2 at level AA is the
// floor whichever side is right: a contrast or another accessibility finding is fixed where it fails.
//
//   truthOf(cfg, { root })     → { truth, decided, evidence?, why? }   the team's, else the evidence's, else Figma's default
//   fromEvidence(facts)        → { truth, clear, why, names, values }   worked out, kept by the audit in TRUTH_FROM_EVIDENCE
//   kindOf(text)               → 'name' | 'structure' | 'value' | 'behaviour' | null
//   rightSide(truth, kind)     → 'figma' | 'code' | 'docs'            the side that is right for that kind
//   truthLine(t)               → line | null                          said once under a report with differences, never a question
//   truthSaid(t)               → words                                what the choice means, for a report

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT_DIR } from './names.mjs';

export const TRUTH_FROM_EVIDENCE = `${OUT_DIR}/truth-from-evidence.json`;
export const MIN = 5, SHARE = 0.75;

export const TRUTHS = ['figma', 'code', 'split', 'docs'];

const SAID = {
  figma: 'Figma is right; the code follows',
  code: 'the code is right; Figma follows',
  split: 'Figma is right about names and structure, the code about values and behaviour',
  docs: 'the documentation is right; Figma and the code follow it',
};

export function truthOf(cfg = {}, { root = process.cwd() } = {}) {
  const t = String(cfg?.truth ?? '').trim().toLowerCase();
  if (TRUTHS.includes(t)) return { truth: t, decided: true };
  let kept = null;
  try { kept = JSON.parse(readFileSync(join(root, TRUTH_FROM_EVIDENCE), 'utf8')); } catch { /* not worked out yet */ }
  if (kept?.clear && ['figma', 'code', 'split'].includes(kept.truth)) return { truth: kept.truth, decided: true, evidence: true, why: kept.why ?? null };
  return { truth: 'figma', decided: false, why: kept?.why ?? null };
}

export const truthSaid = ({ truth, decided, evidence } = {}) =>
  `${SAID[truth] ?? SAID.figma}${evidence ? ' (worked out from what the audit reads)' : decided ? '' : ' (the engine\'s default: what the audit reads does not point one way)'}`;

// One kind's side from its facts: { code, figma } counts of facts that say that side came first.
export function sideOf({ code = 0, figma = 0 } = {}) {
  const n = code + figma;
  if (n < MIN) return null;
  return code / n >= SHARE ? 'code' : figma / n >= SHARE ? 'figma' : null;
}

// facts: { firstSeen: first-seen.mjs's result, rounded: truth-clues.mjs's roundedPairs }. Either may be missing.
export function fromEvidence({ firstSeen = null, rounded = null } = {}) {
  const fc = firstSeen?.counts?.code ?? 0, ff = firstSeen?.counts?.figma ?? 0;
  const rc = (rounded ?? []).filter((r) => r.copy === 'figma').length, rf = (rounded ?? []).filter((r) => r.copy === 'code').length;
  const names = { code: fc, figma: ff, side: sideOf({ code: fc, figma: ff }) };
  const values = { code: fc + rc, figma: ff + rf, side: sideOf({ code: fc + rc, figma: ff + rf }) };
  const facts = [];
  if (fc + ff) facts.push(`${fc} of ${fc + ff} components dated on both sides were in the code first, ${ff} in Figma first`);
  if (rc + rf) facts.push(`${rc} of ${rc + rf} rounded token values are Figma's copies of the code's, ${rf} the code's copies of Figma's`);
  const truth = names.side === 'code' && values.side === 'code' ? 'code'
    : names.side === 'figma' && values.side === 'figma' ? 'figma'
    : names.side !== 'code' && values.side === 'code' ? 'split' : null;
  const why = facts.length ? facts.join('; ') : 'nothing read yet says which side was copied from which';
  return { truth: truth ?? 'figma', clear: !!truth, why, names, values };
}

// What a difference is about, from its check's name and its own words. Names and structure are what a thing is called
// and what it is made of; values and behaviour are how it looks and what it does. null: neither can be told.
const NAME = /\b(renam\w*|named differently|the code names it|prop(erty|erties)? names?|option names?|naming|Component props match Figma|is named)\b|\bprops? (missing|extra)\b/i;
const STRUCTURE = /\b(Sub-components|Templates compose|Markup|Required pieces|variants?|slots?|layers?|sub-component|nests?|anatomy|built differently)\b/i;
const BEHAVIOUR = /\b(All states are built|states?\b|hover|pressed|focus|disabled|interaction|clicks?|transitions?|motion|easing|duration)\b/i;
const VALUE = /\b(Token values|Shadows|Structure|MEASURED|padding|gap|radius|height|width|font( size| weight)?|line height|letter spacing|colou?r|border|stroke|opacity|shadow|spacing|size)\b|Figma .+?, (rendered|the code writes) /i;

export function kindOf(text = '') {
  const s = String(text);
  if (NAME.test(s)) return 'name';
  if (BEHAVIOUR.test(s) && !/: Figma .+?, (rendered|the code writes) /.test(s)) return 'behaviour';
  if (STRUCTURE.test(s) && !/: Figma .+?, (rendered|the code writes) /.test(s)) return 'structure';
  if (VALUE.test(s)) return 'value';
  return null;
}

export function rightSide(truth = 'figma', kind = null) {
  if (truth === 'split') return kind === 'value' || kind === 'behaviour' ? 'code' : 'figma';
  return truth === 'code' ? 'code' : truth === 'docs' ? 'docs' : 'figma';
}

// Said once under a report with differences in it, unless the team wrote its own: which side the engine took, and why.
// Never a question.
export function truthLine(t = {}) {
  if (t.decided && !t.evidence) return null;
  if (t.evidence) return `⚖️ Which one is right: ${SAID[t.truth]}, worked out from what the audit reads${t.why ? ` (${t.why})` : ''}. Every difference says who changes it.`;
  return `⚖️ Which one is right: Figma, the engine's default, because what the audit reads does not point one way${t.why ? ` (${t.why})` : ''}. Figma leads unless the code changed since they last agreed.`;
}
