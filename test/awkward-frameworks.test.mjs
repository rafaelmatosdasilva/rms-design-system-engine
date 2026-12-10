// A library built to be awkward (test/awkward.mjs). The test projects were small and tidy, the stand-ins polite and a
// failed drawing quiet, so a large library met problems no test had: an answer past the browser connection's limit,
// names Figma marks with a status and a note, a video player in every variant. This one has them all, in each
// framework the engine draws, and is built under the limit Node 24 has, whatever Node runs the tests.
//
// It uses the build tools CI lays in gitignored folders (npm ci --prefix test/.vue-tools, .react-tools, .lit-tools,
// .angular-tools).
//
// This file: React, Lit and Angular, each drawn whole and each break said.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budget } from './helpers.mjs';
import { NODE24_LIMIT, awkwardReact, awkwardLit, awkwardAngular } from './awkward.mjs';
import { CHROME, ready, copy, underLimit, build, drawnWhole } from './awkward-run.mjs';

test('React: a large, untidy library is drawn whole from its code under the limit Node 24 has; a break is said as one', { skip: ready('react', 'vite', 'react'), timeout: budget(900000) }, async () => {
  const { renderedReact } = await import('../lib/react-harness.mjs');
  const dir = copy('beacon-react', 'react', 'aw-react-');
  const { names, locate } = awkwardReact(dir);
  const cfg = { name: 'Beacon', paths: { themeCSS: 'src/styles/tokens.css' } };
  drawnWhole(await underLimit(NODE24_LIMIT, () => renderedReact(dir, cfg, names, { locate, chromePath: CHROME, max: 2 })), names);
  const small = await underLimit(4096, () => renderedReact(dir, cfg, names.slice(0, 6), { locate, chromePath: CHROME, max: 2 }));
  assert.equal(small.broke, true, 'a drawing lost once started is a break, not a project with nothing to draw with');
});

test('Lit: a large, untidy library is drawn whole from its code under the limit Node 24 has; a break is said as one', { skip: ready('lit', 'vite', 'lit'), timeout: budget(900000) }, async () => {
  const { renderedLit } = await import('../lib/lit-harness.mjs');
  const dir = copy('acme-lit', 'lit', 'aw-lit-');
  const { names, locate } = awkwardLit(dir);
  const cfg = { name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } };
  drawnWhole(await underLimit(NODE24_LIMIT, () => renderedLit(dir, cfg, names, { locate, max: 2 })), names);
  const small = await underLimit(4096, () => renderedLit(dir, cfg, names.slice(0, 6), { locate, max: 2 }));
  assert.equal(small.broke, true, 'a drawing lost once started is a break, not a project with nothing to draw with');
});

test('Angular: a large, untidy library is drawn whole from its code under the limit Node 24 has; a break is said as one', { skip: ready('angular', '@angular/core', '@angular/compiler-cli', '@angular/platform-browser', '@angular/build'), timeout: budget(900000) }, async () => {
  const { renderedAngular } = await import('../lib/angular-harness.mjs');
  const dir = copy('acme-angular', 'angular', 'aw-angular-');
  const { names, locate } = awkwardAngular(dir);
  const cfg = { name: 'Acme', paths: { themeCSS: 'src/styles/tokens.css' } };
  drawnWhole(await underLimit(NODE24_LIMIT, () => renderedAngular(dir, cfg, names, { locate, max: 2 })), names);
  const small = await underLimit(4096, () => renderedAngular(dir, cfg, names.slice(0, 6), { locate, max: 2 }));
  assert.equal(small.broke, true, 'a drawing lost once started is a break, not a project with nothing to draw with');
});
