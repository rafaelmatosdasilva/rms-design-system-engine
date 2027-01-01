// The stylesheets a product loads are read from its own code: an address a test or a story only tries out is never one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stylesheetsLoaded } from '../lib/stylesheet-urls.mjs';

const at = (files, fn) => {
  const d = mkdtempSync(join(tmpdir(), 'sheets-'));
  try { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return fn(d); } finally { rmSync(d, { recursive: true, force: true }); }
};
const loads = (host) => `const link = document.createElement('link');\nlink.href = 'https://${host}.example.com/tokens.css';\n`;
const SETS = {
  Vue: { own: 'src/Card.vue', test: 'src/Card.spec.ts', story: 'src/Card.stories.ts', write: (h, f) => (f.endsWith('.vue') ? `<script setup>\n${loads(h)}</script>\n<template><div class="card"/></template>` : loads(h)) },
  React: { own: 'src/Card.tsx', test: 'src/__tests__/Card.tsx', story: 'src/Card.stories.tsx', write: loads },
  Angular: { own: 'src/card.component.ts', test: 'src/card.component.spec.ts', story: 'src/card.stories.ts', write: loads },
  'Web Components': { own: 'src/acme-card.js', test: 'test/acme-card.test.js', story: 'stories/acme-card.stories.js', write: loads },
};
for (const [framework, { own, test: tried, story, write }] of Object.entries(SETS)) test(`${framework}: an address written in a component, a test and a story is the component's alone`, () => {
  at({ [own]: write('live', own), [tried]: write('tried', tried), [story]: write('story', story) }, (d) => {
    assert.deepEqual(stylesheetsLoaded(d), { said: ['https://live.example.com/tokens.css'], urls: ['https://live.example.com/tokens.css'] });
  });
});

test('a <link> and a template address in a test or a story are left out too, and a component named like a test is kept', () => {
  at({
    'src/speed-test.ts': loads('speed'),
    'tests/page.html': '<link id="theme" rel="stylesheet">',
    'src/theme.test.js': 'const href = `/themes/${name}.css`;',
    'stories/theme-wrapper.js': loads('wrapper'), 'stories/Theme.stories.js': '',
  }, (d) => assert.deepEqual(stylesheetsLoaded(d).said, ['https://speed.example.com/tokens.css']));
});
