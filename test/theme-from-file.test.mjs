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

test('a token the system does not have is handed back, never added', () => {
  const r = css(':root { --corner-big: 1.5rem; --brand-sea: teal; --radius-card: 4px; }');
  assert.deepEqual(got(r), { '--radius-card': '4px' });
  assert.deepEqual(r.unmatched.map((u) => [u.label, u.value]), [['--corner-big', '1.5rem'], ['--brand-sea', 'teal']]);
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
    assert.deepEqual(r.unmatched.map((u) => u.label), [], `${path}: every name matched`); assert.deepEqual(r.unread, [], `${path}: nothing unread`);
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

// Another team's file: the same things under other names, and a ramp that counts the other way. Every name is invented.
const N = (n, light, dark) => V(`primitives/Neutral ${n}`, [light, dark]);
const OURS = { ...SYS, vars: [
  N(1000, '#ffffff', '#1c1c1c'), N(700, '#d6d6d6', '#303030'), N(400, '#595959', '#878787'), N(200, '#2b2b2b', '#dbdbdb'), N(100, '#0a0a0a', '#f5f5f5'),
  V('awTilePrimary/fill/color', ['#2b2b2b', '#dbdbdb'], { aliases: ['primitives/Neutral 200', 'primitives/Neutral 200'] }), V('awTilePrimary/words/color', ['#ffffff', '#1c1c1c'], { aliases: ['primitives/Neutral 1000', 'primitives/Neutral 1000'] }),
  V('awTilePrimary/fill/hover/color', ['#0a0a0a', '#f5f5f5']), V('modal/border/color', ['#d6d6d6', '#303030']), V('toast/background/success/color', ['#00804b', '#0cdf88']), V('awHint/fill/color', ['#ffffff', '#1c1c1c']), V('awHint/words/color', ['#0a0a0a', '#f5f5f5']),
  V('radii/card', ['12px']), V('icon/fill', ['#e3e3e3', '#e3e3e3']), V('font-family', ['inter'], { type: 'STRING' }),
] };
const two = (light, dark) => ({ $type: 'color', $value: light, $extensions: { [NS]: { collection: 'Mode', modes: { Light: light, Dark: dark } } } }), one = ($value) => ({ $value });
const THEIRS = {
  Theme: { Primary: two('#7a1fa2', '#ce7bff'), Secondary: one('{Primitives.Neutral 000}') },
  Primitives: { 'Neutral 000': two('#ffffff', '#19161c'), 'Neutral 100': two('#f7f4f9', '#151216'), 'Neutral 300': two('#e2d9e8', '#3e3743'), 'Neutral 400': two('#d9cbe0', '#504757'), 'Neutral 700': two('#7c5591', '#7e7089'), 'Neutral 1000': two('#392743', '#d4cfd8') },
  Components: {
    AwTilePrimary: { Default: { Background: one('{Theme.Primary}'), Content: one('{Primitives.Neutral 100}') } }, Dialog: { Stroke: one('{Primitives.Neutral 300}') }, ToastPositive: { Background: two('#2e8f20', '#55d455') },
    Card: { Radius: one('32px') }, 'Card backup': { Radius: one('2px') }, AwHint: { Background: two('#111111', '#eeeeee') },
  },
  Semantic: { Content: { Background: one('{Primitives.Neutral 100}') } }, Typography: { 'Font-Family': one('Work Sans') },
};

test('another team\'s names: the same name first, then one that means the same', () => {
  const r = readTheme([{ path: 'tokens.json', text: JSON.stringify(THEIRS) }], OURS), x = got(r), by = Object.fromEntries(r.filled.map((f) => [f.var, f]));
  assert.deepEqual(x['--awtileprimary-fill-color'], { Light: '#7a1fa2', Dark: '#ce7bff' }, 'the main tile is the colour the file calls primary, in both modes');
  assert.deepEqual([x['--radii-card'], x['--font-family']], ['32px', 'Work Sans'], 'a set-aside copy is not read');
  assert.ok(x['--modal-border-color'] && x['--toast-background-success-color'], 'a dialog is a modal, a stroke a border, positive a success');
  assert.ok(r.filled.filter((f) => !f.var.includes('neutral')).every((f) => f.similar), 'each says it came by a similar name');
  assert.equal(x['--awtileprimary-fill-hover-color'], undefined, 'a rest state never stands for a hover');
  assert.equal(x['--icon-fill'], undefined, 'a part alone says too little');
  assert.equal(by['--awhint-fill-color'], undefined, 'a fill its words could no longer be read on is not taken');
});

test('a ramp that counts the other way is matched by how light its steps are', () => {
  const x = got(readTheme([{ path: 'tokens.json', text: JSON.stringify(THEIRS) }], OURS));
  assert.deepEqual([x['--primitives-neutral-1000'], x['--primitives-neutral-100']], [{ Light: '#ffffff', Dark: '#19161c' }, { Light: '#392743', Dark: '#d4cfd8' }], 'the lightest is the lightest, the darkest the darkest');
  assert.deepEqual([x['--primitives-neutral-700'].Light, x['--primitives-neutral-400'].Light], ['#e2d9e8', '#d9cbe0'], 'the one nearest in lightness, each used once and in order');
  assert.deepEqual(x['--primitives-neutral-200'], { Light: '#7c5591', Dark: '#7e7089' }, 'a step only the system has is not left with its old colour');
  assert.deepEqual(x['--modal-border-color'], { Light: 'var(--primitives-neutral-700)', Dark: 'var(--primitives-neutral-700)' }, 'what points at a step follows it to its new place');
  const same = got(readTheme([{ path: 'tokens.json', text: JSON.stringify({ primitives: Object.fromEntries([1000, 700, 400, 200, 100].map((n, i) => ['Neutral ' + n, two(['#fefefe', '#cccccc', '#666666', '#333333', '#111111'][i], '#777777')])) }) }], OURS));
  assert.equal(same['--primitives-neutral-1000'].Light, '#fefefe', 'one that counts the same way is matched by its numbers');
});

test('two that fit as well and differ are neither', () => {
  const r = readTheme([{ path: 'tokens.json', text: JSON.stringify({ Dialog: { Stroke: two('#111111', '#222222'), Outline: two('#333333', '#444444') } }) }], OURS);
  assert.deepEqual([r.filled.length, r.unmatched.length], [0, 2]);
});
