// A tokens file read as a theme of a system (lib/theme-from-file.mjs): each of its tokens matched to one of the system's,
// what matches nothing handed back, and nothing added or made up. Every name below is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTheme, fitValue } from '../lib/theme-from-file.mjs';
import { makerSource } from '../lib/token-maker.mjs';
import { exportFiles, NS } from '../lib/token-exports.mjs';

const V = (figma, values, o = {}) => ({ figma, var: '--' + figma.split('/').join('-').replace(/\s+/g, '-').toLowerCase(), modes: values.length > 1 ? ['Light', 'Dark'] : ['Value'], values, aliases: [], collection: values.length > 1 ? 'Colour' : 'Base', type: /^#/.test(values[0]) ? 'COLOR' : /^(true|false)$/.test(values[0]) ? 'BOOLEAN' : 'FLOAT', ...o });
const VARS = [
  V('color/brand/primary', ['#2b5cff', '#88a9ff']), V('color/brand/soft', ['#dde6ff', '#1b2a55']), V('color/text', ['#111111', '#eeeeee'], { aliases: ['color/brand/primary', 'color/brand/primary'] }),
  V('spacing/s', ['8px']), V('radius/card', ['12px']), V('motion/fast', ['120ms']), V('font/weight', ['400']), V('font/family', ['Inter'], { type: 'STRING' }), V('shadow/on', ['true']), V('opacity/muted', ['0.5']),
];
const SYS = { vars: VARS, axes: [[{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'data:theme=dark' }]], themes: [{ key: '', name: 'Standard' }, { key: 'harbour', name: 'Harbour' }] };
const css = (text, o) => readTheme([{ path: 'tokens.css', text }], SYS, o), json = (x, o) => readTheme([{ path: 'tokens.json', text: JSON.stringify(x) }], SYS, o);
const got = (r) => Object.fromEntries(r.filled.map((f) => [f.var, f.all ?? f.modes]));

test('CSS: a token is the system\'s by its name, in each mode, whatever the file switches the mode by', () => {
  const r = css(':root { --color-brand-primary: #E11D48; --spacing-s: 10px; --radius-card: var(--spacing-s); } [data-scheme="dark"] { --color-brand-primary: rgb(251 113 133); }');
  assert.deepEqual(got(r), { '--color-brand-primary': { Light: '#e11d48', Dark: '#fb7185' }, '--spacing-s': '10px', '--radius-card': 'var(--spacing-s)' });
  assert.deepEqual([r.unmatched.length, r.unread.length, r.oneMode, r.leftModes], [0, 0, false, []]);
  assert.deepEqual(got(css('.theme-dark { --color-brand-primary: #fff; }')), { '--color-brand-primary': { Dark: '#ffffff' } });
  assert.deepEqual(got(css('@media (prefers-color-scheme: dark) { :root { --color-brand-primary: #fff; } }')), { '--color-brand-primary': { Dark: '#ffffff' } });
});

test('a file with no dark values says so, and gives none', () => {
  const r = css(':root { --color-brand-primary: #e11d48; --color-text: var(--color-brand-primary); }');
  assert.equal(r.oneMode, true);
  assert.deepEqual(got(r), { '--color-brand-primary': { Light: '#e11d48' }, '--color-text': { Light: 'var(--color-brand-primary)', Dark: 'var(--color-brand-primary)' } }, 'a link holds in both modes, a colour only in the one it was given for');
});

test('a token the system does not have is handed back, never added, and takes the unit of the one it is placed on', () => {
  const r = css(':root { --corner-big: 1.5rem; --brand-sea: teal; --radius-card: 4px; }');
  assert.deepEqual(got(r), { '--radius-card': '4px' });
  assert.deepEqual(r.unmatched.map((u) => [u.label, u.value]), [['--corner-big', '1.5rem'], ['--brand-sea', 'teal']]);
  assert.deepEqual(r.unmatched[0].place('--radius-card'), { all: '24px', modes: {}, left: [] });
  assert.deepEqual(r.unmatched[1].place('--color-brand-soft').modes, { Light: '#008080' });
  const no = r.unmatched[1].place('--radius-card');
  assert.deepEqual([no.all, no.left[0].why], [undefined, 'Not a number, as the system has it']);
  assert.equal(r.unmatched[1].place('--not-there'), null);
});

test('a value that cannot be read is said with its reason, never guessed', () => {
  const r = css(':root { --color-brand-primary: color-mix(in srgb, red, blue); --spacing-s: calc(4px * 2); --radius-card: 2em; --motion-fast: .2s; --font-weight: Bold; --shadow-on: maybe; --opacity-muted: 40%; --color-text: var(--gone); }');
  assert.deepEqual(got(r), { '--motion-fast': '200ms', '--font-weight': '700', '--opacity-muted': '0.4' });
  assert.deepEqual(r.unread.map((u) => `${u.label}: ${u.why}`), ['--color-brand-primary: Not a colour this can read', '--spacing-s: A sum, which only its own tool works out', '--radius-card: In em, where the system says it in px', '--shadow-on: Not on or off, as the system has it', '--color-text: Points at a token that is not in the file']);
  assert.equal(fitValue('color(display-p3 1 0 0)', VARS[0]).why, 'A colour outside sRGB, which the editor cannot hold');
  assert.deepEqual(fitValue('16', { figma: 'x', values: ['1rem'] }), { v: '1rem' }, 'a bare number is pixels');
});

test('what another token of the file comes to is followed when the system has not that one', () => {
  const r = css(':root { --sea-500: #0f766e; --color-brand-primary: var(--sea-500); --loop: var(--loop); --spacing-s: var(--loop); --radius-card: var(--none, 6px); }');
  assert.deepEqual(got(r), { '--color-brand-primary': { Light: '#0f766e' }, '--radius-card': '6px' });
  assert.ok(r.unread.some((u) => u.label === '--spacing-s' && u.why === 'Points at itself'));
});

test('DTCG and plain JSON: the modes beside a token, its references, and its name whatever the case', () => {
  const r = json({ color: { Brand: { Primary: { $type: 'color', $value: { colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' }, $extensions: { any: { modes: { Light: '#ff0000', Dark: '#00ff00' } } } } }, text: { $type: 'color', $value: '{color.Brand.Primary}' } }, spacing: { s: { $type: 'dimension', $value: { value: 1, unit: 'rem' } } } });
  assert.deepEqual(got(r), { '--color-brand-primary': { Light: '#ff0000', Dark: '#00ff00' }, '--color-text': { Light: 'var(--color-brand-primary)', Dark: 'var(--color-brand-primary)' }, '--spacing-s': '16px' });
  assert.deepEqual(got(json({ 'acme-color-brand-soft': '#abc', 'acme-spacing-s': '3px', 'acme-radius-card': '5px' })), { '--color-brand-soft': { Light: '#aabbcc' }, '--spacing-s': '3px', '--radius-card': '5px' }, 'the word every name starts with is the team\'s');
});

test('every format the engine writes comes back as it went out', () => {
  const vars = VARS.map((v) => ({ ...v })), out = exportFiles(vars, { name: 'Acme' });
  const files = { 'tokens.json': JSON.stringify(out.dtcg), 'tokens.css': out.css, 'tokens-studio.json': JSON.stringify(out.tokensStudio) };
  for (const [path, text] of Object.entries(files)) {
    const r = readTheme([{ path, text }], SYS);
    assert.deepEqual(r.unmatched.map((u) => u.label), [], `${path}: nothing left to place`); assert.deepEqual(r.unread, [], `${path}: nothing unread`);
    assert.deepEqual(r.filled.map((f) => f.var).sort(), VARS.map((v) => v.var).sort(), `${path}: every token`);
    const at = got(r); assert.deepEqual(at['--color-brand-primary'], { Light: '#2b5cff', Dark: '#88a9ff' }, path);
    assert.deepEqual([at['--spacing-s'], at['--font-weight'], at['--shadow-on'], at['--motion-fast'], at['--opacity-muted'], at['--font-family']], ['8px', '400', 'true', '120ms', '0.5', 'Inter'], path);
  }
});

test('Tokens Studio: a set for a mode this system has not is left out and said, and its themes are told apart', () => {
  const t = (v) => ({ color: { brand: { primary: { value: v, type: 'color' } } } });
  const r = json({ 'Colour/Light': t('#111111'), 'Colour/Dark': t('#222222'), 'Colour/Dim': t('#333333'), $themes: [], $metadata: { tokenSetOrder: ['Colour/Light', 'Colour/Dark', 'Colour/Dim'] } });
  assert.deepEqual([got(r), r.leftModes], [{ '--color-brand-primary': { Light: '#111111', Dark: '#222222' } }, ['Dim']]);
  const many = { seabed: t('#000000'), reef: t('#ff7f50'), moss: t('#556b2f'), $themes: [{ name: 'Reef', selectedTokenSets: { seabed: 'source', reef: 'enabled' } }, { name: 'Moss', selectedTokenSets: { seabed: 'source', moss: 'enabled' } }], $metadata: { tokenSetOrder: ['seabed', 'reef', 'moss'] } };
  assert.deepEqual(json(many).themes.map((x) => x.name), ['Reef', 'Moss', 'Values of no theme']);
  assert.deepEqual(got(json(many, { theme: 'moss' })), { '--color-brand-primary': { Light: '#556b2f' } });
});

// A theme that extends another says its own values alone: the ones it takes from the theme under it stay that theme's.
test('a file of several themes gives only the chosen one\'s own values, and says which of the system\'s it is over', () => {
  const r = css(':root { --color-brand-primary: #000; --spacing-s: 4px; } [data-brand="reef"] { --color-brand-primary: #ff7f50; } [data-brand="harbour"] { --spacing-s: 9px; }');
  assert.deepEqual([r.theme, r.name, got(r)], ['reef', 'Reef', { '--color-brand-primary': { Light: '#ff7f50' } }]);
  const tree = { color: { brand: { primary: { $type: 'color', $value: '#000' } } }, $extensions: { [NS]: { themes: [
    { key: 'harbour', name: 'Harbour', parent: null, tokens: { 'spacing.s': { '': '9px' } } }, { key: 'reef', name: 'Reef', parent: 'harbour', tokens: { 'color.brand.primary': { Light: '#ff7f50', Dark: '#ffa07a' } } },
    { key: 'atoll', name: 'Atoll', parent: 'reef', tokens: { 'radius.card': { '': '2px' } } }] } } };
  const reef = json(tree, { theme: 'reef' }), atoll = json(tree, { theme: 'atoll' });
  assert.deepEqual([reef.parent, got(reef)], ['harbour', { '--color-brand-primary': { Light: '#ff7f50', Dark: '#ffa07a' } }]);
  assert.deepEqual([atoll.parent, got(atoll)], ['harbour', { '--radius-card': '2px', '--color-brand-primary': { Light: '#ff7f50', Dark: '#ffa07a' } }], 'what a theme the system has not sets is the theme\'s too');
});

// A collection whose modes are the themes themselves, as a Figma file with a mode for each brand has.
test('modes that are themes are each one to choose, and a light or a screen this system has not is never one', () => {
  const leaf = (collection, modes) => ({ $type: 'color', $value: Object.values(modes)[0], $extensions: { [NS]: { collection, modes } } });
  const r = json({ color: { brand: { primary: leaf('Brand', { Reef: '#ff7f50', Moss: '#556b2f' }), soft: leaf('Screen', { Phone: '#111111', Desktop: '#222222' }) } } }, { theme: 'moss' });
  assert.deepEqual([r.themes.map((t) => t.name), got(r), r.leftModes], [['Reef', 'Moss', 'Values of no theme'], { '--color-brand-primary': { Light: '#556b2f' } }, ['Phone', 'Desktop']]);
});

test('two tokens of the file at one of the system\'s are left to a person, and a file that holds none is said', () => {
  const r = json({ radius: { card: { $value: '4px' } }, 'radius-card': { $value: '5px' } });
  assert.deepEqual([r.filled.length, r.unmatched.length], [0, 2]);
  assert.deepEqual(readTheme([{ path: 'a.json', text: '{ nope' }, { path: 'b.css', text: 'p { color: red }' }], SYS).notRead, ['a.json', 'b.css']);
});

test('the page reads with the same code', () => {
  const make = new Function(makerSource())(), r = make.read([{ path: 'x.css', text: ':root { --spacing-s: 3px }' }], SYS);
  assert.deepEqual(got(r), { '--spacing-s': '3px' });
});
