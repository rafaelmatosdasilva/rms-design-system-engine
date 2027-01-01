// Turn Figma into code: one screen in Figma, checked before an agent builds from it (screen-ready.mjs). The saved
// answer of its script is stood in for: an invented screen (Orders) with one fault planted, and the same one in order.
import { readySnapshot, readyFindings } from '../../lib/screen-ready.mjs';

const screen = (more = {}, { count = {}, hygiene = {} } = {}) => readySnapshot({ screenReady: 1, id: '1:1', name: 'Orders', type: 'FRAME', layers: 12, size: [360, 640], ...more, count: { own: 0, hand: 0, over: 0, texts: 0, ...count }, hygiene: { values: 10, rawCount: 0, raw: [], detached: [], ...hygiene } });
const at = (name) => [{ id: '2:1', name }];
const found = (s) => readyFindings(s, { limit: 25000 });
const clean = () => found(screen());

export const proofs = {
  'screen-ready.mjs:too-large': { planted: () => found(screen({ layers: 900 })), clean },
  'screen-ready.mjs:detached-copy': { planted: () => found(screen({}, { hygiene: { detached: ['Orders/Card'] } })), clean },
  'screen-ready.mjs:self-named-layer': { planted: () => found(screen({ own: at('Frame 12') }, { count: { own: 1 } })), clean },
  'screen-ready.mjs:loose-value': { planted: () => found(screen({}, { hygiene: { rawCount: 1, raw: [{ field: 'fill', value: '#123456', at: 'Orders/Card' }] } })), clean },
  'screen-ready.mjs:placed-by-hand': { planted: () => found(screen({ hand: at('Header') }, { count: { hand: 1 } })), clean },
};
