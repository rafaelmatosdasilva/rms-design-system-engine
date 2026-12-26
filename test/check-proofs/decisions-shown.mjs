// Follow your team's activity: the two of its counted checks that live in the decisions log itself (decisions.mjs). Each
// gives sentences or flags rather than a kind, so each is named here by a label, and what it gives is mapped to it.
import { decisionsFrom, decisionView, ruledOutLines } from '../../lib/decisions.mjs';

const answered = (answer) => ({ 'add:cardTile': { answer, proposal: 'Write its page.', by: 'QA', at: '2026-03-01' } });
const note = 'To review again: cardTile changed on 5 Mar 2026: new props `glow`, after this decision was recorded.';
const toReview = (stale) => decisionsFrom({ answered: answered('no'), stale }).filter((d) => d.review).map(() => 'look-again');
const shown = (answer) => ruledOutLines(decisionView(decisionsFrom({ answered: answered(answer) })), 'cardTile').map(() => 'ruled-out-shown');

export const proofs = {
  'decisions.mjs:look-again': {
    planted: () => toReview({ 'add:cardTile': { note } }),
    clean: () => toReview({}),
  },
  'decisions.mjs:ruled-out-shown': {
    planted: () => shown('no'),
    clean: () => shown('yes'),
  },
};
