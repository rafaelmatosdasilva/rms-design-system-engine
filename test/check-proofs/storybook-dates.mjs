// Write component specs (storybook-docs.mjs): what a team wrote in its Storybook, held to the code and Figma it
// describes. Maintain usage guidelines (writing-formats.mjs): the dates the code writes, held to the writing rules.
// Each fault is planted on a Storybook or a helper that agreed with its other side before one detail moved.
import { storybookPart } from '../../lib/storybook-docs.mjs';
import { writingFindings } from '../../lib/writing-formats.mjs';

const codeProps = { size: { type: 'enum', options: ['s', 'm'], default: 's' }, label: { type: 'string' } };
const figmaProps = { Size: { type: 'VARIANT', variantOptions: ['s', 'm'], defaultValue: 's' } };
const argTypes = (more = {}) => ({ size: { options: ['s', 'm'], default: 's' }, label: { description: 'The words on it' }, ...more });
const sb = (a) => (storybookPart({ title: 'Chip', argTypes: a }, { codeProps, figmaProps })?.differs ?? []).map((d) => d.kind);

const RULES = 'Dates are written `d mmm yyyy`, the month in lowercase: 5 jun 2025.';
const helper = (name, body) => `export const ${name} = (d) => ${body};\n`;
const dates = (...helpers) => writingFindings({ rules: RULES, files: [{ file: 'src/dates.js', text: helpers.join('') }] }).map((f) => f.kind);
const CLEAN = helper('shortDate', "dayjs(d).format('D MMM YYYY')");
// The month given a capital of its own, the date written in its three pieces.
const CAPITAL = "`${dayjs(d).format('D')} ${dayjs(d).format('MMM').charAt(0).toUpperCase()}${dayjs(d).format('MMM').slice(1)} ${dayjs(d).format('YYYY')}`";

export const proofs = {
  'storybook-docs.mjs:not-in-code': {
    planted: () => sb(argTypes({ tone: { description: 'How loud it is' } })),
    clean: () => sb(argTypes()),
  },
  'storybook-docs.mjs:option-not-there': {
    planted: () => sb(argTypes({ size: { options: ['s', 'm', 'l'], default: 's' } })),
    clean: () => sb(argTypes()),
  },
  'storybook-docs.mjs:option-not-listed': {
    planted: () => sb(argTypes({ size: { options: ['s'], default: 's' } })),
    clean: () => sb(argTypes()),
  },
  'storybook-docs.mjs:other-default': {
    planted: () => sb(argTypes({ size: { options: ['s', 'm'], default: 'm' } })),
    clean: () => sb(argTypes()),
  },
  'writing-formats.mjs:format': {
    planted: () => dates(helper('shortDate', "dayjs(d).format('YYYY MMM D')")),
    clean: () => dates(CLEAN),
  },
  'writing-formats.mjs:case': {
    planted: () => dates(helper('shortDate', CAPITAL)),
    clean: () => dates(CLEAN),
  },
  'writing-formats.mjs:unlike': {
    planted: () => dates(CLEAN, helper('longDate', CAPITAL)),
    clean: () => dates(CLEAN, helper('longDate', "dayjs(d).format('D MMM YYYY')")),
  },
};
