// @ts-check
// capture-waits.mjs - the Figma checks that wait on a fresh read of Figma, and what each needs.
//
// A rule that reads what only a newer capture keeps (each layer's bindings, its opacity and border, a nested
// component's exposure, the designer's annotations) finds nothing on a capture taken before it, and silence reads as a
// library with nothing wrong. So the skeleton snapshot says what its capture keeps (_keeps, written on import), and
// what a rule needs that it does not keep is said instead: which checks wait, and what to ask for.
//
//   KEEPS                      the fields the current recipe keeps (skeletonOf in cookbook/refresh-figma.md)
//   captureWaits(skeleton)     → [{ field, what, rules: [rule ids] }], empty when the capture keeps all of it
//   waitLine(waits)            → one line for a summary, or null
//   notRunRows(waits, have)    → a Not run row for each waiting check not already among have (rule ids)
//
// Pure: nothing is read or written here.

export const KEEPS = ['binds', 'looks', 'exposed', 'notes', 'boxes', 'turns'];

// What each field is, in words, and the rules that read it.
const NEEDS = {
  binds: { what: 'what each layer binds', rules: ['state-tokens', 'own-tokens', 'text-colour-tokens', 'no-base-tokens', 'family-radius', 'shared-tokens-shared', 'own-tokens-used', 'corners-one-variable', 'part-gap', 'family-padding', 'family-fill'] },
  looks: { what: 'each layer\'s opacity and border', rules: ['opacity-bound', 'border-bound', 'border-align'] },
  exposed: { what: 'whether a nested component shows its properties in the parent\'s panel', rules: ['nested-exposed'] },
  notes: { what: 'the designer\'s own annotations', rules: ['family-annotated'] },
  boxes: { what: 'where each layer sits in a frame that clips or has a fixed size', rules: ['layout-faults'] },
  turns: { what: 'how far each layer is turned', rules: ['variant-option-draws-alike'] },
};
// Each waiting check as the Rules page names it, for the row it shows while it waits: a check that waits finds nothing,
// so its own module never makes a rule of it, and the row is said here, with the area its module gives it. Where the
// module's sentence names what it found (a layer's name, a border's side), this is that sentence without it.
const SAYS = {
  'state-tokens': ['variables', 'A variant for a state binds that state\'s own token, where the system has one'],
  'own-tokens': ['variables', 'A component binds its own tokens and the shared ones, never another component\'s'],
  'text-colour-tokens': ['variables', 'A text layer\'s colour is a text colour, never a surface or background one'],
  'no-base-tokens': ['variables', 'A component binds a token above the base layer, never one of its own'],
  'family-radius': ['variables', 'A family\'s components bind one radius token on their frame, as most of the family does'],
  'shared-tokens-shared': ['variables', 'A token in a shared layer is bound by more than one component'],
  'own-tokens-used': ['variables', 'A component\'s own token is bound by a component or pointed at by a token'],
  'corners-one-variable': ['variables', 'A layer whose corners are bound binds one variable for all four'],
  'part-gap': ['variables', 'Two parts side by side are spaced by the variable most frames holding them bind'],
  'family-padding': ['architecture', 'A component of a family binds the padding most of the family binds at the same size'],
  'family-fill': ['architecture', 'A component of a family binds its frame\'s fill the way most of the family does (its own token, a shared one or none)'],
  'opacity-bound': ['variables', 'An opacity under 1 is a variable, never a number typed in'],
  'border-bound': ['variables', 'A border\'s weight is a variable'],
  'border-align': ['layout', 'A border sits where most borders sit on their layer'],
  'nested-exposed': ['wiring', 'A nested component with properties of its own shows them in the parent\'s properties panel'],
  'family-annotated': ['architecture', 'A component of a family carries the annotations most of the family carries (Accessibility, Content)'],
  'layout-faults': ['layout', 'No text overlaps other text or an icon, and no part is cut off by a frame that clips or sits outside its parent'],
  'variant-option-draws-alike': ['architecture', 'Each option of a variant property draws differently from the others'],
};
export const REFRESH = 'rms-design-system-engine refresh the Figma data';   // with no agent's prefix: every agent routes it (guard.mjs)

export function captureWaits(skeleton = {}) {
  const comps = Object.entries(skeleton ?? {}).filter(([n, s]) => !n.startsWith('_') && s?.trees?.length).map(([, s]) => s);
  if (!comps.length) return [];
  const keeps = Array.isArray(skeleton._keeps) ? new Set(skeleton._keeps) : null;
  // A capture from before _keeps was written: what it holds shows in the components themselves, where it can show.
  const has = (field) => (keeps ? keeps.has(field) : field === 'binds' ? comps.some((s) => s.binds) : field === 'looks' ? comps.some((s) => s.looks) : false);
  return Object.entries(NEEDS).filter(([field]) => !has(field)).map(([field, n]) => ({ field, what: n.what, rules: n.rules }));
}

export function waitLine(waits = []) {
  if (!waits.length) return null;
  const n = waits.reduce((k, w) => k + w.rules.length, 0);
  return `${n} Figma check${n === 1 ? '' : 's'} wait on a fresh read of Figma, which the last capture predates (${waits.map((w) => w.what).join('; ')}): ask "${REFRESH}".`;
}

// The waiting checks no rule stands for yet, each a row that says Not run and what it waits for, so the Rules page lists
// every check the library has and none reads as passing on nothing. have: the ids of the rules already shown.
export function notRunRows(waits = [], have = new Set()) {
  const seen = new Set(have), rows = [];
  for (const w of waits) for (const id of w.rules) {
    if (seen.has(id) || !SAYS[id]) continue;
    seen.add(id);
    rows.push({ id, area: SAYS[id][0], says: SAYS[id][1], follows: 0, of: 0, share: 0, toFix: [], status: 'notrun', by: 'majority', waits: w.what });
  }
  return rows;
}
