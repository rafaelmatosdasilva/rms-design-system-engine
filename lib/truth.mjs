// truth.mjs - which source is right when Figma, the code and the documentation disagree: one choice, the team's.
//
// Three sources with equal standing give three truths and a referee. So a team says once which one is right, and every
// difference then says which side changes to match it. The engine never infers it: what it sees is only what changed
// between two of its reads, never in what order the people worked, so a guess would be a guess. Until the team says,
// the engine works as it always has (Figma leads, unless its record shows the code changed since they last agreed),
// and says that this is assumed, not decided.
//
//   figma  Figma is right; the code follows.
//   code   The code is right; Figma follows.
//   split  Figma is right about names and structure (components, props, variants, layers, slots); the code is right
//          about values and behaviour (sizes, spacing, colours, type, effects, motion, states).
//   docs   The documentation is right; Figma and the code both follow it.
//
// One kept difference's own `--truth figma|code` (kept.mjs) still decides that difference. WCAG 2.2 at level AA is the
// floor whichever side is right: a contrast or another accessibility finding is fixed where it fails.
//
//   truthOf(cfg)               → { truth, decided }                   the team's choice, or Figma assumed
//   kindOf(text)               → 'name' | 'structure' | 'value' | 'behaviour' | null
//   rightSide(truth, kind)     → 'figma' | 'code' | 'docs'            the side that is right for that kind
//   truthLine(t, { cmd })      → line | null                          the one question, while nothing is decided
//   truthSaid(t)               → words                                what the choice means, for a report

export const TRUTHS = ['figma', 'code', 'split', 'docs'];

const SAID = {
  figma: 'Figma is right; the code follows',
  code: 'the code is right; Figma follows',
  split: 'Figma is right about names and structure, the code about values and behaviour',
  docs: 'the documentation is right; Figma and the code follow it',
};

export function truthOf(cfg = {}) {
  const t = String(cfg?.truth ?? '').trim().toLowerCase();
  return TRUTHS.includes(t) ? { truth: t, decided: true } : { truth: 'figma', decided: false };
}

export const truthSaid = ({ truth, decided } = {}) => `${SAID[truth] ?? SAID.figma}${decided ? '' : ' (assumed: the team has not chosen yet)'}`;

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

// The one question, said at the end of a report with differences in it, until the team has chosen.
export function truthLine({ decided } = {}, { cmd = 'rms-design-system-engine' } = {}) {
  if (decided) return null;
  return `❓ Which one is right when Figma, the code and the docs disagree? Until your team says, Figma is assumed. Say "Figma is right", "the code is right", "split" (Figma for names and structure, the code for values and behaviour) or "the docs are right", and every difference says who changes it (${cmd} --truth figma|code|split|docs).`;
}
