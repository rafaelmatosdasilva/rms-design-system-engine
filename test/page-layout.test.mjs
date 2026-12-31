// A page may arrange itself with the system's own spaces, widths and text styles, and with nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { declarations, keptLayout, layoutLines, reachingVars, readLayout, styleFindings } from '../lib/page-layout.mjs';
import { lookLines, warnedIn } from '../lib/prototype.mjs';
import { columnExample, namesExample, barExample, groupsExample, generalSpace } from '../lib/page-layout.mjs';

const values = {
  vars: new Map([['--acme-space-m', '16px'], ['--acme-text-quiet', '#555']]),
  sizes: new Map([[16, ['var(--acme-space-m)']], [24, ['space06']], [8, ['--acme-tile-space']]]),
  screens: [{ name: 'small', px: 320 }, { name: 'medium', px: 672 }],
  exports: new Map([['space06', { value: '1.5rem', from: '@acme/layout' }], ['heading05', { value: 'text style', from: '@acme/type' }]]),
};
const imports = new Map([['space06', '@acme/layout'], ['heading05', '@acme/type'], ['mine', './mine.js']]);
const said = (value, { raw = 'style', bindings = {} } = {}) => styleFindings({ raw, value }, values, { imports, bindings, scope: '@acme' });

test('a style that only arranges, with the system\'s own values, is the page\'s to write in each framework', () => {
  for (const [raw, value] of [
    ['style', "{{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--acme-space-m)', padding: space06, margin: '0 auto', maxWidth: '672px' }}"],
    ['style', '{{ ...heading05, maxWidth: \'70ch\', flex: 1, order: 2 }}'],
    ['style', 'max-width: 672px; margin: 0 auto; padding: var(--acme-space-m)'],
    [':style', "{ paddingInline: 'var(--acme-space-m)', minHeight: '100vh', color: 'var(--acme-text-quiet)' }"],
    ['style:gap', 'var(--acme-space-m)'],
    ['style', "{{ paddingTop: `calc(100% - ${space06})`, width: open ? '50%' : '100%' }}"],
  ]) assert.deepEqual(said(value, { raw }), [], value);
  assert.deepEqual(said('{column}', { bindings: { column: "{ maxWidth: '672px', margin: '0 auto' }" } }), [], 'written once in the script and used by name');
});

test('a value of its own is refused, and the system\'s nearest is said', () => {
  assert.match(said("{{ padding: '13px' }}")[0], /13px is not a space the system has: the nearest are --acme-tile-space \(8px\) or var\(--acme-space-m\) \(16px\)/);
  assert.match(said("{{ gap: '16px' }}")[0], /written by hand: use var\(--acme-space-m\)/);
  assert.match(said('{{ gap: 24 }}')[0], /use space06 from @acme\/layout/);
  assert.match(said("{{ maxWidth: '700px' }}")[0], /a width of the page's own: .*320px, 672px/);
  assert.match(said("{{ background: 'blue' }}")[0], /may only arrange/);
  assert.match(said("{{ color: '#123456' }}")[0], /colour tokens/);
  assert.match(said("{{ fontSize: '2rem' }}")[0], /text tokens/);
  assert.match(said("{{ gap: 'var(--acme-nope)' }}")[0], /no token of the system/);
  assert.match(said("{{ padding: 'var(--acme-tile-space)' }}")[0], /only inside one of the system's components/);
  assert.match(said('{{ padding: mine }}')[0], /mine is not a value the system names/);
  assert.match(said('{column}', { bindings: { column: "{ width: '312px' }" } })[0], /312px/, 'read where the script wrote it');
  assert.match(said("{{ maxWidth: '120ch' }}")[0], /90ch at most/);
});

test('a variable set inside a component does not reach a page, and one set for a theme does', () => {
  const css = ':root{--acme-a:4px}.acme--night{--acme-b:8px}.acme--tile{--acme-c:12px}@media (min-width:1px){html{--acme-d:16px}}';
  assert.deepEqual([...reachingVars(css, new Set(['.acme--night'])).keys()], ['--acme-a', '--acme-b', '--acme-d']);
  assert.deepEqual(declarations('style', "{{ // stays over the top\n padding: a, /* b: c */ gap: 'url(https://x.test/d)' }}").map((d) => [d.prop, d.value]), [['padding', 'a'], ['gap', 'url(https://x.test/d)']]);
  assert.deepEqual(declarations('style', "{{ gap: 'a, b', ...x }}").map((d) => [d.prop, d.value]), [['gap', 'a, b'], [null, 'x']]);
});

test('the catalog names the system\'s layout components first, then its spaces and widths', () => {
  const lines = layoutLines(values, ['Tile', 'Grid', 'Stack', 'Shelf']).join('\n');
  assert.match(lines, /layout components, first: Grid, Stack /); assert.match(lines, /var\(--acme-space-m\) \(16px\)/); assert.match(lines, /import \{ space06 \} from '@acme\/layout'/); assert.match(lines, /small 320px, medium 672px/); assert.match(lines, /import \{ heading05 \}/);
});

test('the check that reads the code alone knows the same values once they are kept', () => {
  const back = readLayout(JSON.parse(JSON.stringify(keptLayout(values))));
  const opts = { imports, bindings: {}, scope: '@acme' };
  for (const value of ["{{ gap: 'var(--acme-space-m)', padding: space06, maxWidth: '672px' }}", "{{ padding: '13px' }}"]) assert.deepEqual(styleFindings({ raw: 'style', value }, back, opts), styleFindings({ raw: 'style', value }, values, opts));
  assert.equal(readLayout(undefined), null);
});

test('a page that passes is still looked at, on the widest screen and the phone, and a fault of its design is one to fix', () => {
  const lines = lookLines(['out/Orders@small.png', 'out/Orders@large.png', 'out/Orders-gaps@large.png']).join('\n');
  assert.match(lines, /open out\/Orders@large\.png and out\/Orders@small\.png/); assert.deepEqual(lookLines([]), []);
  assert.deepEqual(warnedIn({ findings: [] }, { lines: [], visual: [{ kind: 'edge' }] }).where, ['🎨']);
});

test('a page told to stand in the middle is shown how, in the system\'s own values and in its own language', () => {
  const v = { vars: new Map([['--gap-l', '48px']]), sizes: new Map([[16, ['space4', 'var(--space-m)']], [48, ['space9', 'var(--space-l)']]]), screens: [], exports: new Map([['space4', { value: '1rem', from: '@acme/sizes' }], ['space9', { value: '3rem', from: '@acme/sizes' }]]) };
  assert.equal(columnExample(v), "<main style={{ maxWidth: '60ch', margin: '0 auto', padding: `${space9} ${space4}` }}>, with import { space9, space4 } from '@acme/sizes'");
  assert.equal(columnExample(v, 'vue'), '<main style="max-width: 60ch; margin: 0 auto; padding: var(--space-l) var(--space-m)">');
  assert.equal(columnExample(null), '');
});

test('a name and its explanation are shown in the system\'s own text styles', () => {
  const style = (from) => ({ value: 'text style', from });
  const v = { vars: new Map([['--acme-text-quiet-secondary', '#555']]), sizes: new Map(), screens: [], exports: new Map([['heading05', style('@acme/type')], ['headingCompact01', style('@acme/type')], ['helperText01', style('@acme/type')]]) };
  assert.equal(namesExample(v), "<div style={{ ...headingCompact01 }}>Name</div> <div style={{ ...helperText01, color: 'var(--acme-text-quiet-secondary)' }}>What explains it</div>, with import { headingCompact01, helperText01 } from '@acme/type'");
  assert.equal(namesExample(v, 'vue'), ''); assert.equal(namesExample({ ...v, exports: new Map() }), '');
});

test('a part of the page\'s own may be drawn with the system\'s colours; a component, or a colour of its own, may not', () => {
  const v = { vars: new Map([['--acme-interactive', '#06f'], ['--acme-border-strong', '#888'], ['--acme-spacing-05', '1rem']]), sizes: new Map([[16, ['var(--acme-spacing-05)']]]), screens: [], exports: new Map() };
  const said = (value, own) => styleFindings({ raw: 'style', value }, v, { own });
  assert.deepEqual(said("{{ background: 'var(--acme-interactive)', borderTop: '1px solid var(--acme-border-strong)', width: '72%' }}", true), []);
  assert.equal(said("{{ background: 'var(--acme-interactive)' }}", false).length, 1, 'never on a component');
  assert.match(said("{{ background: '#f0f' }}", true)[0], /the page's own/); assert.match(said("{{ background: 'var(--acme-lost)' }}", true)[0], /no token/);
  assert.equal(said("{{ borderTop: '4px solid var(--acme-border-strong)' }}", true).length, 1); assert.equal(said("{{ boxShadow: '0 1px 2px var(--acme-border-strong)' }}", true).length, 1);
  assert.match(barExample(v), /height: var\(--acme-spacing-05\), /); assert.match(barExample(v), /var\(--acme-interactive\) for the one that matters, var\(--acme-border-strong\)/); assert.equal(barExample({ vars: new Map() }), '');
});

test('tokens set only inside a theme are said, with how the page takes it', () => {
  const v = { vars: new Map([['--acme-interactive', '#06f']]), sizes: new Map(), screens: [], exports: new Map(), themed: { by: '.acme-light', names: ['--acme-interactive'] } };
  assert.match(layoutLines(v).join('\n'), /only inside a theme \(var\(--acme-interactive\) among them\): put the whole page in className="acme-light"/);
  assert.match(layoutLines(v, ['Theme']).join('\n'), /the system's Theme \(--detail Theme\)/);
  assert.doesNotMatch(layoutLines({ ...v, themed: null }).join('\n'), /inside a theme/); assert.deepEqual(readLayout(keptLayout(v)).themed, v.themed);
});

test('what a choice asks is no value of the page: only what it picks is held to the system', () => {
  const v = { vars: new Map(), sizes: new Map(), screens: [], exports: new Map([['spacing05', { value: '1rem', from: '@acme/layout' }]]) }, imports = new Map([['spacing05', '@acme/layout']]);
  const said = (value) => styleFindings({ raw: 'style', value }, v, { imports, bindings: { phone: "useMedia('x')", small: "useMedia('y')", own: "'13px'" } });
  assert.deepEqual(said("{{ padding: phone ? spacing05 : small ? spacing05 : 0, width: phone && !small ? '100%' : '50%' }}"), []);
  assert.equal(said('{{ padding: phone ? own : spacing05 }}').length, 1);
  assert.deepEqual(said("{late ? { padding: spacing05 } : undefined}"), []);
  assert.equal(said("{late ? { padding: '13px' } : { padding: spacing05 }}").length, 1, 'each of the two is read');
});

test('the frame is written with the spaces of the system, never one a component keeps for itself', () => {
  const vars = new Map([['--tile-gap', '8px'], ['--space-s', '8px'], ['--form-gap', '48px'], ['--space-m', '16px'], ['--space-l', '32px'], ['--tile-divider-border', '#ccc']]);
  const layout = { vars, exports: new Map(), sizes: new Map([[8, ['var(--tile-gap)', 'var(--space-s)']], [16, ['var(--space-m)']], [32, ['var(--space-l)']], [48, ['var(--form-gap)']]]), screens: [{ name: 'a', px: 360 }, { name: 'b', px: 768 }] };
  const said = groupsExample(layout, 'vue').join('\n');
  assert.match(said, /var\(--space-s\)/); assert.match(said, /max-width: 768px/); assert.match(said, /minmax\(min\(100%, 360px\), 1fr\)/);
  assert.doesNotMatch(said, /tile-gap|form-gap/);
  const own = generalSpace(new Map([['--ac-space-1', ''], ['--ac-tile-gap', ''], ['--ac-text', ''], ['--ac-link', '']]));
  assert.deepEqual([own('--ac-space-1'), own('--ac-tile-gap')], [true, false]);
});
