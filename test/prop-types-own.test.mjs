// React's propTypes are read a prop at a time: what an object one of them takes holds is none of the component's props, and
// one that takes a component is never handed a yes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractReact, extractHolds, propTypesOf } from '../lib/component-source.mjs';
import { asCode } from '../lib/component-harness.mjs';

const CODE = `export const AcmeShelf = React.forwardRef(function AcmeShelf({ action, picture, size = 'm', ...rest }, ref) { return <div />; });
AcmeShelf.propTypes = {
  /** A button, below: its words, and more. */
  action: PropTypes.shape({ words: PropTypes.string.isRequired, look: PropTypes.oneOf(['calm', 'loud']), icon: PropTypes.oneOfType([PropTypes.func, PropTypes.object]) }),
  /** An address, or a component { drawn as it is }. */
  picture: PropTypes.oneOfType([PropTypes.string, PropTypes.elementType]),
  'aria-label': PropTypes.string,
  // the size, s or m
  size: PropTypes.oneOf(['s', 'm']),
};
`;

test('the fields of an object a prop takes are no props of the component', () => {
  assert.deepEqual([...propTypesOf(CODE).keys()], ['action', 'picture', 'aria-label', 'size']);
  const names = [...extractReact(CODE)];
  for (const n of ['action', 'picture', 'size']) assert.ok(names.includes(n), n);
  for (const n of ['words', 'look', 'icon']) assert.ok(!names.includes(n), n);
});

test('a prop that takes a component is never given a yes', () => {
  const holds = extractHolds(CODE);
  assert.equal(holds.get('picture')?.kind, 'component');
  assert.equal(holds.has('size'), false);
  const api = { props: { picture: { holds: holds.get('picture') }, size: { options: ['s', 'm'] } } };
  assert.deepEqual(asCode({ Picture: true, Size: 's' }, api), { size: 's' });
  assert.deepEqual(asCode({ Picture: true, picture: true, Size: 's' }, api), { size: 's' });
  assert.deepEqual(asCode({ picture: '/shelf.svg' }, api), { picture: '/shelf.svg' });
});
