// Follow your team's activity (choices-followed.mjs, decision-reasons.mjs, decision-conflicts.mjs, lesson-clash.mjs): a
// choice nobody follows, an edit that gives a chosen part another token, a reason that stopped being true, two decisions
// that contradict, and a correction against one already kept, each planted on purpose and the same input put right.
import { notFollowed, editChoices, chosenEdits } from '../../lib/choices-followed.mjs';
import { lapsedReasons } from '../../lib/decision-reasons.mjs';
import { conflicts } from '../../lib/decision-conflicts.mjs';
import { measuresFrom } from '../../lib/decision-measures.mjs';
import { keptAsks, asksOf, clashWith } from '../../lib/lesson-clash.mjs';

const facts = { components: { chip: { file: 'src/Chip.vue', props: { size: { options: ['small', 'large'], from: 'the code' } } } }, tokens: new Set(['text/primary/color', 'text/subtle/color', 'surface/page/color']) };
const COLOURS = { light: { 'text/primary/color': '#111111', 'text/subtle/color': '#767676', 'surface/page/color': '#ffffff' } };
const view = (...d) => ({ all: d.map((x, i) => ({ key: `d${i}`, kind: 'record', reads: 'choice', status: 'holds', component: 'chip', what: x.title, ruledOut: [], why: null, by: 'QA', at: '2026-11-02', ...x })) });
const measured = (text) => measuresFrom({ vars: { color: COLOURS }, structure: { chip: { h: 24, colors: { text: { token: text } } } }, styles: () => [{ file: 'src/Chip.vue', text: '.chip { height: 24px }' }], classesOf: () => ['chip'] });
const kinds = (found) => found.map((f) => f.kind);
const CHOSE = view({ title: 'Use text/primary/color for the text' });
const edited = (token) => { const css = `.chip {\n  color: var(--${token});\n}`; const m = measured('text/primary/color'); return chosenEdits(css.split('\n'), css, 'src/Chip.vue', editChoices(CHOSE, facts, m), m.sameToken).map(() => 'not-chosen'); };
const reason = (why) => kinds(lapsedReasons(view({ title: 'Never use text/subtle/color', why }), facts, measured('text/primary/color')).found);
const guard = (value) => ({ kind: 'props', component: 'chip', props: { size: value } });
const kept = () => keptAsks({ authored: { guards: [{ rule: 'Chip never takes the Large size', ...guard('large') }] }, facts });

export const proofs = {
  'choices-followed.mjs:not-followed': {
    planted: async () => kinds(notFollowed(CHOSE, facts, measured('text/subtle/color'))),
    clean: async () => kinds(notFollowed(CHOSE, facts, measured('text/primary/color'))),
  },
  'edit-check.mjs:not-chosen': {
    planted: async () => edited('text-subtle-color'),
    clean: async () => edited('text-primary-color'),
  },
  'decision-reasons.mjs:reason-lapsed': {
    planted: async () => reason('text/subtle/color is only 3.2:1 on surface/page/color'),
    clean: async () => reason('text/subtle/color is only 4.54:1 on surface/page/color'),
  },
  'decision-conflicts.mjs:contradicts': {
    planted: async () => kinds(conflicts(view({ title: 'Use the Large size' }, { title: 'Never use the Large size' }), facts)),
    clean: async () => kinds(conflicts(view({ title: 'Use the Large size' }, { title: 'Never use the Large size below 600px' }), facts)),
  },
  'lesson-clash.mjs:opposite': {
    planted: async () => kinds(clashWith(kept(), { claims: asksOf({ text: 'Use the Large size', component: 'chip' }, facts) })),
    clean: async () => kinds(clashWith(kept(), { claims: asksOf({ text: 'Use the Small size', component: 'chip' }, facts) })),
  },
};
