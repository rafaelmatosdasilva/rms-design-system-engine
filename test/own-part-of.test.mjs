// A file of several components gives each only its own props and defaults (component-source.mjs, ownPartOf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownPartOf, textComponentApi } from '../lib/component-source.mjs';

const FILE = `import React from 'react';
export interface ShelfProps { title?: string; flush?: boolean; }
export const Shelf = ({ title, flush = false }: ShelfProps) => <div>{title}</div>;
Shelf.propTypes = { title: PropTypes.string };

export interface FoldingShelfProps { title?: string; folded?: boolean; depth?: number; }
export const FoldingShelf = ({ title, folded = true, depth = 4 }: FoldingShelfProps) => {
  return <details>{title}</details>;
};
`;
const props = (text, name) => Object.keys(textComponentApi('Shelf.tsx', ownPartOf(text, name)).props).sort();

test('each component of a file has its own props, never those of the one beside it', () => {
  assert.deepEqual(props(FILE, 'Shelf'), ['flush', 'title']);
  assert.deepEqual(props(FILE, 'folding shelf'), ['depth', 'folded', 'title']);
});

test('a name the file does not declare reads it whole, and so does a file of one', () => {
  assert.equal(ownPartOf(FILE, 'Drawer'), FILE);
  const one = 'export interface ShelfProps { title?: string }\nexport const Shelf = ({ title }: ShelfProps) => null;\n';
  assert.equal(ownPartOf(one, 'Shelf'), one);
});

test('one whose type takes in another\'s keeps it', () => {
  const taken = FILE.replace('interface FoldingShelfProps {', 'interface FoldingShelfProps extends ShelfProps {').replace('{ title?: string; folded', '{ folded').replace('({ title, folded', '({ folded');
  assert.deepEqual(props(taken, 'FoldingShelf'), ['depth', 'flush', 'folded', 'title']);
});
