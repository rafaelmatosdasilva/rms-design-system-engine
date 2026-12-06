// Check your Figma library rules: the file's own readiness (figma-hygiene.mjs). Each fault planted on one component of
// a small invented snapshot, and the same component with it mended.
import { hygieneFindings } from '../../lib/figma-hygiene.mjs';

const scopes = { 'v:fill': { name: 'surface/fill', scopes: ['FRAME_FILL'] }, 'v:gap': { name: 'space/gap', scopes: ['GAP'] } };
const run = (hygiene, all = scopes) => hygieneFindings({ button: { hygiene: { description: true, binds: { 'v:fill': { FRAME_FILL: 'Button' } }, ...hygiene } } }, { scopes: all });

export const proofs = {
  'figma-hygiene.mjs:raw': { planted: () => run({ raw: [{ field: 'fill', value: '#ff0000', at: 'Button' }], rawCount: 1 }), clean: () => run({}) },
  'figma-hygiene.mjs:detached': { planted: () => run({ detached: ['Button/Icon'] }), clean: () => run({ detached: [] }) },
  'figma-hygiene.mjs:empty': { planted: () => run({ empty: ['Button/Spacer'] }), clean: () => run({ empty: [] }) },
  'figma-hygiene.mjs:layout': { planted: () => run({ noAutoLayout: ['Size=s'] }), clean: () => run({ noAutoLayout: [] }) },
  'figma-hygiene.mjs:renamed': { planted: () => run({ renamed: [{ at: 'Button/Thing', component: 'Icon', layer: 'Thing' }] }), clean: () => run({ renamed: [] }) },
  'figma-hygiene.mjs:description': { planted: () => run({ description: false }), clean: () => run({ description: true }) },
  'figma-hygiene.mjs:scope': { planted: () => run({ binds: { 'v:gap': { FRAME_FILL: 'Button' } } }), clean: () => run({ binds: { 'v:fill': { FRAME_FILL: 'Button' } } }) },
  'figma-hygiene.mjs:allScopes': { planted: () => run({}, { ...scopes, 'v:any': { name: 'blue/500', scopes: ['ALL_SCOPES'] } }), clean: () => run({}) },
};
