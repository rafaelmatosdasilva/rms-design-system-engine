// var-fallbacks.mjs: a var() fallback held to its token in every mode, across Vue, React, Angular and Web Components.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fallbackUses, fallbackFindings, tokenValues, themeModes, fallbacksOf, fallbackLines } from '../lib/var-fallbacks.mjs';
import { tempDir } from './helpers.mjs';

const THEME = `:root {
  --acme-ink: #1a1a1a;
  --acme-text-strong: var(--acme-ink);
  --acme-gap: 8px;
  --acme-font: Inter, sans-serif;
}
:root[data-theme="dark"] {
  --acme-text-strong: #f5f5f5;
}
`;
const values = () => tokenValues([{ file: 'theme.css', text: THEME }], themeModes(THEME));
const find = (text) => fallbackFindings(fallbackUses(text), values());

test('reads each var() with a value written out as its fallback, with its line', () => {
  const uses = fallbackUses('.a {\n  color: var(--acme-text-strong, #333);\n  padding: var(--acme-gap);\n  border-color: var(--acme-edge, var(--acme-ink));\n  box-shadow: 0 0 0 1px var(--acme-ring, rgb(0 0 0 / 0.5));\n}');
  assert.deepEqual(uses.map((u) => [u.line, u.token, u.fallback]), [[2, '--acme-text-strong', '#333'], [5, '--acme-ring', 'rgb(0 0 0 / 0.5)']]);
});

test('a fallback that is none of the token\'s values is a finding, with every mode\'s value and what to write', () => {
  const [f, ...rest] = find('.a { color: var(--acme-text-strong, #333); }');
  assert.equal(rest.length, 0);
  assert.equal(f.token, '--acme-text-strong');
  assert.deepEqual(f.values.map((v) => [v.mode, v.value]), [['base', '#1a1a1a'], ['dark', '#f5f5f5']]);
  assert.equal(f.use, '#1a1a1a');
  assert.match(f.text, /falls back to #333, which is none of --acme-text-strong's values \(base #1a1a1a · dark #f5f5f5\)/);
  assert.match(f.text, /Write #1a1a1a, its base value, as the fallback, or no fallback at all/);
  assert.doesNotMatch(f.text, /;/);
});

test('a fallback equal to the token in one mode, written another way, is no finding', () => {
  assert.deepEqual(find('.a { color: var(--acme-text-strong, #F5F5F5); background: var(--acme-text-strong, rgb(26, 26, 26)); }'), []);
  assert.deepEqual(find('.a { gap: var(--acme-gap, 0.5rem); font-family: var(--acme-font, Inter,sans-serif); }'), []);
});

test('a token every mode agrees on proposes its one value', () => {
  const [f] = find('.a { gap: var(--acme-gap, 12px); }');
  assert.match(f.text, /Write 8px as the fallback, or no fallback at all/);
});

test('left alone: a token the theme does not declare, a chained fallback, a comment, a string put together', () => {
  assert.deepEqual(find('.a { color: var(--acme-own, #333); border: var(--acme-ink, var(--acme-gap)); }\n/* var(--acme-ink, #000) */'), []);
  assert.deepEqual(find("const c = 'var(--acme-ink, ' + x + ')';\nconst d = `var(--acme-ink, ${x})`;"), []);
});

test('a theme of light-dark() values counts both sides', () => {
  const t = ':root { color-scheme: light dark; --acme-bg: light-dark(#ffffff, #000000); }';
  const v = tokenValues([{ file: 't.css', text: t }], themeModes(t));
  assert.deepEqual(fallbackFindings(fallbackUses('.a { background: var(--acme-bg, #000); }'), v), []);
  assert.equal(fallbackFindings(fallbackUses('.a { background: var(--acme-bg, #eee); }'), v).length, 1);
});

test('the modes ds-config.json names are the ones resolved', () => {
  const modes = themeModes(THEME, { figma: { modes: [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'data:theme=dark' }] } });
  assert.deepEqual(modes.map((m) => m.name), ['Light', 'Dark']);
});

// One project, one component each way the four frameworks write a style, each with a fallback that drifted.
test('the whole project: Vue, React, Angular, Lit and a plain custom element alike, the theme\'s file and line', () => {
  const dir = tempDir('var-fallbacks-');
  const put = (p, t) => { mkdirSync(join(dir, dirname(p)), { recursive: true }); writeFileSync(join(dir, p), t); };
  put('src/theme.css', THEME);
  put('src/AcmeTile.vue', '<template>\n  <div class="tile" :style="{ gap: \'var(--acme-gap, 4px)\' }"></div>\n</template>\n<style scoped>\n.tile { color: var(--acme-text-strong, #333); }\n</style>\n');
  put('src/AcmeTile.tsx', 'export const AcmeTile = () => (\n  <div style={{ color: "var(--acme-text-strong, #222)" }} />\n);\n');
  put('src/acme-tile.component.ts', "@Component({\n  selector: 'acme-tile',\n  styles: [`:host { color: var(--acme-text-strong, #444); }`],\n})\nexport class AcmeTileComponent {}\n");
  put('src/acme-lit.ts', "static styles = css`\n  :host { gap: var(--acme-gap, 10px); }\n`;\n");
  put('src/acme-el.js', "this.shadowRoot.innerHTML = `<style>:host { color: var(--acme-text-strong, #555); }</style>`;\n");
  put('src/fine.css', '.ok { color: var(--acme-text-strong, #1a1a1a); }\n');
  const found = fallbacksOf(dir, { paths: { themeCSS: 'src/theme.css' } });
  assert.deepEqual(found.map((x) => `${x.file}:${x.line} ${x.fallback}`), [
    'src/acme-el.js:1 #555', 'src/acme-lit.ts:2 10px', 'src/acme-tile.component.ts:3 #444', 'src/AcmeTile.tsx:2 #222', 'src/AcmeTile.vue:2 4px', 'src/AcmeTile.vue:5 #333',
  ]);
  const lines = fallbackLines(found, { top: 2 });
  assert.match(lines[0], /^6 var\(\) fallbacks in 5 files say something other than the token/);
  assert.equal(lines.at(-1), '  and 4 more');
  assert.deepEqual(fallbackLines([]), []);
});

test('no theme, nothing read', () => {
  assert.deepEqual(fallbacksOf(tempDir('var-fallbacks-none-'), {}), []);
});
