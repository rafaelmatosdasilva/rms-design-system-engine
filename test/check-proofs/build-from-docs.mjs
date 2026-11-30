// Build from your documentation: each component written from the docs is read back with the code's own reader and held
// against what the docs say (spec-to-code.mjs, checkAgainstSpec). Its findings are sentences, so each check is named
// here by a label of its own, and the sentences it gives are mapped to it.
import { checkAgainstSpec } from '../../lib/spec-to-code.mjs';
import { predict } from '../../lib/figma-ops.mjs';

const model = predict(null, [
  { op: 'create', name: 'acmePill', axes: [{ name: 'size', options: ['s', 'm'] }], layout: { dir: 'HORIZONTAL' } },
  { op: 'addLayer', parent: '', layer: { type: 'instance', name: 'Icon', of: 'acmeIcon' } },
  { op: 'addLayer', parent: '', layer: { type: 'text', name: 'Label', style: 'label/s', text: 'Active' } },
  { op: 'addProperty', name: 'showIcon', kind: 'boolean', default: true, layer: 'Icon' },
  { op: 'addProperty', name: 'label', kind: 'text', default: 'Active', layer: 'Label' },
], { props: { acmeIcon: { properties: {} } }, varNames: {} });

const parts = (...classes) => ({ parts: classes.map((c) => ({ class: c })) });
const label = (lines) => lines.map((l) => (/has no part in the code/.test(l) ? 'nopart' : /has no prop in the code/.test(l) ? 'noprop' : l));
const whole = parts('acme-pill__icon', 'acme-pill__label');
const props = ['size', 'showIcon', 'label'];

export const proofs = {
  'spec-to-code.mjs:nopart': {
    planted: () => label(checkAgainstSpec(model, {}, parts('acme-pill__icon'), props)),
    clean: () => label(checkAgainstSpec(model, {}, whole, props)),
  },
  'spec-to-code.mjs:noprop': {
    planted: () => label(checkAgainstSpec(model, {}, whole, ['showIcon', 'label'])),
    clean: () => label(checkAgainstSpec(model, {}, whole, props)),
  },
};
