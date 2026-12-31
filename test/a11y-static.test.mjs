// accessibility checks that need no browser. What they find, and the look-alikes they leave alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markupFindings, scriptFindings, cssFindings, styleOnly, staticA11y, focusIndex, classTags } from '../lib/a11y-static.mjs';
import { makeFixture, budget } from './helpers.mjs';

const kinds = (xs) => xs.map((x) => [x.line, x.kind]);

test('a control with no accessible name', () => {
  assert.deepEqual(kinds(markupFindings('<button class="x"><svg viewBox="0 0 1 1"/></button>')), [[1, 'name']]);
  assert.deepEqual(kinds(markupFindings('<button aria-label="Close"><svg/></button>')), []);
  // An icon named only by its title: a tooltip that touch and keyboard users never see.
  const tip = markupFindings('<button title="Dark mode"><svg/></button>\n<a href="/up" title="Upload tokens"><svg/></a>\n<button title="Save">Save</button>');
  assert.deepEqual(kinds(tip), [[1, 'name'], [2, 'name']]);
  assert.match(tip[0].desc, /named only by its title/);
  assert.match(tip[0].fix, /words beside the icon/);
  // A sprite icon in one fixed colour of its own stays that colour in the dark theme; currentColor and a logo are fine.
  const sprite = markupFindings('<svg><symbol id="icon-info"><path fill="#333" d="M0"/></symbol>\n<symbol id="icon-ok"><path fill="currentColor" d="M0"/></symbol>\n<symbol id="logo"><path fill="#f00" d="M0"/><path fill="#00f" d="M1"/></symbol>\n<symbol id="icon-line" stroke="none"><path style="stroke: #222" d="M0"/></symbol></svg>');
  assert.deepEqual(kinds(sprite), [[1, 'contrast'], [4, 'contrast']]);
  assert.match(sprite[0].desc, /icon-info paints itself #333/);
  // A clip path, a mask and what <defs> holds are never drawn: an export's white clip rectangle is no colour of the icon's,
  // while a path that does paint white is still one.
  const clipped = markupFindings('<svg><symbol id="m-spin"><g clip-path="url(#c)"><path fill="var(--neutral800)" d="M0"/></g><defs><clipPath id="c"><rect width="24" height="24" fill="white"/></clipPath></defs></symbol>\n<symbol id="m-mask"><mask id="k"><rect fill="#fff"/></mask><path fill="currentColor" mask="url(#k)" d="M0"/></symbol>\n<symbol id="m-white"><path fill="white" d="M0"/><clipPath id="d"><rect fill="black"/></clipPath></symbol></svg>');
  assert.deepEqual(kinds(clipped), [[3, 'contrast']], 'only the icon that draws in white');
  assert.match(clipped[0].desc, /m-white paints itself white/);
  assert.deepEqual(kinds(markupFindings('<button type="button"><span aria-hidden="true"></span><span>Save</span></button>')), []);
  assert.deepEqual(kinds(markupFindings('<button onClick={f}>{label}</button>')), []);           // text from a prop
  assert.deepEqual(kinds(markupFindings('<button {...props}><Icon /></button>')), []);           // attributes from outside
  assert.deepEqual(kinds(markupFindings('<button><slot></slot></button>')), []);
  assert.deepEqual(kinds(markupFindings('<button id="go"><span id="frame-name"></span></button>')), []);   // filled by a script
  assert.deepEqual(kinds(markupFindings('<img src="a.png">\n<img src="b.png" alt="">')), [[1, 'name']]);
  assert.deepEqual(kinds(markupFindings('<input type="text">\n<label>Name <input type="text"></label>\n<input id="q"><input type="hidden">')), [[1, 'name']]);
});

test('keyboard and aria mistakes', () => {
  assert.deepEqual(kinds(markupFindings('<a tabindex="3" href="#">x</a>\n<div tabIndex={0}>ok</div>')), [[1, 'keyboard']]);
  assert.deepEqual(kinds(markupFindings('<div onClick={go}>Open</div>\n<div role="button" tabIndex={0} onClick={go}>Open</div>')), [[1, 'keyboard']]);
  assert.deepEqual(kinds(markupFindings('<div @click="go">x</div>')), [[1, 'keyboard']]);
  assert.deepEqual(kinds(markupFindings('<span aria-lable="x" aria-label="y" aria-pressed="false"></span>')), [[1, 'aria']]);
});

test('links, image alts, hidden focusable elements, the page language and zoom', () => {
  assert.deepEqual(kinds(markupFindings('<a href="/x"><svg/></a>\n<a href="/y">Home</a>\n<a href="/z"><img alt="Home" src="h.png"></a>\n<a name="top"></a>')), [[1, 'name']]);
  assert.deepEqual(kinds(markupFindings('<a href="/x" aria-label="Close"><svg/></a>\n<a :href="u">{{ label }}</a>')), []);
  assert.deepEqual(kinds(markupFindings('<button><img src="x.svg" alt="Close"></button>\n<button><svg><title>Close</title></svg></button>')), []);   // named inside
  assert.deepEqual(kinds(markupFindings('<img src="a.png" alt="hero-banner.png">\n<img src="b.png" alt="A harbour at dawn">')), [[1, 'name']]);
  assert.deepEqual(kinds(markupFindings('<button aria-hidden="true">x</button>\n<span aria-hidden="true">x</span>\n<a href="#" aria-hidden="true" tabindex="-1">x</a>\n<div aria-hidden={true} tabIndex={0}>x</div>')), [[1, 'aria'], [4, 'aria']]);
  assert.deepEqual(kinds(markupFindings('<!doctype html>\n<html>\n<p>set it on <html> in prose</p>')), [[2, 'language']]);
  assert.deepEqual(kinds(markupFindings('<!doctype html><html lang="en">\n<p>a <html> in prose is not a page</p>')), []);
  assert.deepEqual(kinds(markupFindings('<meta name="viewport" content="width=device-width, user-scalable=no">\n<meta name="viewport" content="width=device-width, maximum-scale=5">')), [[1, 'zoom']]);
});

test('a page has one main heading; an app shell its scripts fill and a component are not pages', () => {
  const page = (body) => `<!doctype html>\n<html lang="en">\n<body>\n${body}\n</body>\n</html>`;
  assert.deepEqual(kinds(markupFindings(page('<main><button>Save</button></main>'))), [[2, 'heading']]);
  assert.deepEqual(kinds(markupFindings(page('<h1>Orders</h1>\n<h1>Again</h1>'))), [[5, 'heading']]);
  assert.match(markupFindings(page('<h1>Orders</h1>\n<h1>Again</h1>'))[0].desc, /2 main headings/);
  assert.deepEqual(kinds(markupFindings(page('<h1 class="sr-only">Orders</h1><p>x</p>'))), []);
  assert.deepEqual(kinds(markupFindings(page('<div role="heading" aria-level="1">Orders</div>'))), []);
  // A web component may draw it: told to, or named for it. One that says neither draws none.
  assert.deepEqual(kinds(markupFindings(page('<acme-text tag-name="h1">Orders</acme-text>'))), []);
  assert.deepEqual(kinds(markupFindings(page('<acme-page-header heading="Orders"></acme-page-header>'))), []);
  assert.deepEqual(kinds(markupFindings(page('<acme-card>Orders</acme-card>'))), [[2, 'heading']]);
  assert.deepEqual(kinds(markupFindings(page('<div id="root"></div>\n<script type="module" src="/main.js"></script>'))), []);   // an app shell
  assert.deepEqual(kinds(markupFindings(page('<nav>Home</nav>\n{% block content %}{% endblock %}'))), []);                        // a template: its content comes from elsewhere
  assert.deepEqual(kinds(markupFindings('<button>Save</button>')), []);                                                          // a component
  assert.equal(markupFindings(page('<p>x</p>'))[0].fix, 'add one <h1> that names the page (it can be visually hidden)');
});

test('an animation needs a reduced-motion alternative somewhere in the project', () => {
  const run = (files) => staticA11y(makeFixture(files)).findings.filter((f) => f.kind === 'motion').map((f) => `${f.file}:${f.line}`);
  assert.deepEqual(run({ 'a.css': '.x { animation: none; }\n.m {\n  animation: pop 0.2s both;\n}' }), ['a.css:3']);
  assert.deepEqual(run({ 'a.css': '.m { animation: pop 0.2s; }', 'b.css': '@media (prefers-reduced-motion: reduce) { .m { animation: none; } }' }), []);
  assert.deepEqual(run({ 'a.css': '.m { animation: pop 0.2s; }', 'm.js': "matchMedia('(prefers-reduced-motion: reduce)')" }), []);
  assert.deepEqual(run({ 'a.css': '.m { transition: opacity 0.2s; }' }), []);   // a transition is not an animation
});

test('a removed focus outline must be put back somewhere', () => {
  assert.deepEqual(kinds(cssFindings('.btn { outline: none; }')), [[1, 'focus']]);
  assert.deepEqual(kinds(cssFindings('.btn { outline: none; }\n.btn:focus-visible { box-shadow: 0 0 0 2px blue; }')), []);
  assert.deepEqual(kinds(cssFindings('.btn:focus { outline: 0; box-shadow: 0 0 0 2px blue; }')), []);   // replaced in the same rule
  assert.deepEqual(kinds(cssFindings('.field__input { outline: 0; }\n.field:focus-within { border-color: blue; }')), []);   // shown on the field
  assert.deepEqual(kinds(cssFindings('/* .x { outline: none } */\n.y { outline-offset: 2px; }')), []);
  assert.deepEqual(kinds(cssFindings('.b:hover { outline: none; }\n.b:disabled:hover { outline: none; }')), []);   // not focus
  assert.deepEqual(kinds(cssFindings('.searchInput { outline: 0; }\n.searchBox:not(.ro):focus-within { border-color: blue; }')), []);
  assert.deepEqual(kinds(cssFindings('.menu { outline: 0; }\n.card:focus-within { border-color: blue; }')), [[1, 'focus']]);   // an unrelated wrapper
  assert.deepEqual(kinds(cssFindings('.a { outline: none; }', '.a { outline: none; }\n.a:focus-visible { outline: 2px solid; }')), []);   // put back in another file
  assert.deepEqual(kinds(cssFindings('@media (min-width: 1px) {\n  .b { outline: none; }\n}')), [[2, 'focus']]);
});

test('a component file keeps its own line numbers', () => {
  const vue = '<template>\n<div/>\n</template>\n<style>\n.c { outline: none; }\n</style>\n';
  assert.deepEqual(kinds(cssFindings(styleOnly(vue))), [[5, 'focus']]);
});

test('an outline taken off a class is put back by a more specific rule for every element of its kind', () => {
  const css = '.quiet { outline: none; }\nbutton:focus-visible { outline: 2px solid; }';
  const on = (markup) => kinds(cssFindings('.quiet { outline: none; }', focusIndex(css, { tags: classTags([markup]) })));
  assert.deepEqual(on('<button class="quiet">Go</button>'), []);                                   // button:focus-visible beats one class
  assert.deepEqual(on('<div class="quiet" tabindex="0">Go</div>'), [[1, 'focus']]);                 // a div gets no button rule
  assert.deepEqual(on('<button class="quiet">Go</button><a class="quiet" href="/">Go</a>'), [[1, 'focus']]);   // not every element it is put on
  assert.deepEqual(on('const b = `<button class="${size} quiet">Go</button>`;'), []);              // markup a script writes
  assert.deepEqual(kinds(cssFindings('.quiet { outline: none; }', focusIndex(css))), [[1, 'focus']]);   // which element is not known
  // As specific or more: the rule taking the outline off wins, and is reported.
  const tie = '.quiet { outline: none; }\n:focus-visible { outline: 2px solid; }';
  assert.deepEqual(kinds(cssFindings('.quiet { outline: none; }', focusIndex(tie, { tags: classTags(['<button class="quiet">Go</button>']) }))), [[1, 'focus']]);
  assert.deepEqual(kinds(cssFindings('button.quiet { outline: none; }', focusIndex('button.quiet { outline: none; }\nbutton:focus-visible { outline: 2px solid; }'))), [[1, 'focus']]);
  // A rule that takes it off on focus itself is never put back by the element-wide one.
  assert.deepEqual(kinds(cssFindings('.quiet:focus-visible { outline: none; }', focusIndex('.quiet:focus-visible { outline: none; }\nbutton:focus-visible { outline: 2px solid; }', { tags: classTags(['<button class="quiet">Go</button>']) }))), [[1, 'focus']]);
  // Read across the project: the class's markup in a page, the rules in the theme.
  const dir = makeFixture({ 'src/theme.css': css, 'src/page.html': '<main><h1>T</h1><button class="quiet">Go</button></main>' });
  assert.deepEqual(staticA11y(dir).findings.filter((f) => f.kind === 'focus'), []);
});

test('the whole project: files found on their own, build output and dependencies skipped', () => {
  const dir = makeFixture({
    'src/Icon.jsx': 'export const X = () => <button><svg/></button>;',
    'src/theme.css': '.btn { outline: none; }',
    'node_modules/pkg/a.html': '<img src="x">',
    'dist/app.html': '<img src="x">',
  });
  const r = staticA11y(dir);
  assert.deepEqual(r.findings.map((f) => [f.file, f.kind]).sort(), [['src/Icon.jsx', 'name'], ['src/theme.css', 'focus']]);
});

test('a built page with its source beside it is read once, from the source', () => {
  const page = '<main><h1>T</h1><button><svg></svg></button></main>';
  const dir = makeFixture({ 'app/ui.src.html': page, 'app/ui.html': page, 'other/page.html': page });
  assert.deepEqual(staticA11y(dir).findings.map((f) => f.file).sort(), ['app/ui.src.html', 'other/page.html']);
});

test('a name written after a spread replaces the one the caller passes; before it, or falling back, it does not', () => {
  const after = 'export function Field({ label, ...inputProps }) {\n  return (\n    <input\n      type="text"\n      {...inputProps}\n      onChange={(e) => change(e)}\n      aria-label={label}\n    />\n  );\n}';
  const f = markupFindings(after).filter((x) => /after \{\.\.\.inputProps\}/.test(x.desc));
  assert.equal(f.length, 1);
  assert.equal(f[0].line, 3);
  assert.match(f[0].desc, /aria-label=\{label\} after \{\.\.\.inputProps\} replaces the aria-label the caller passes/);
  assert.match(f[0].fix, /put aria-label before the spread/);
  for (const ok of ['<input aria-label={label} {...inputProps} />', '<input {...rest} aria-label={label ?? rest["aria-label"]} />', '<input {...rest} aria-label="Search" />'])
    assert.deepEqual(markupFindings(ok).filter((x) => /after \{\.\.\./.test(x.desc)), [], ok);
});

test('a long stretch with no brace (a blanked inline image) is read in one pass, and the project\'s styles once', async () => {
  const { focusIndex } = await import('../lib/a11y-static.mjs');
  const blank = `${' '.repeat(300000)}\n.btn { outline: none; }`;
  const t = Date.now();
  assert.deepEqual(kinds(cssFindings(blank)), [[2, 'focus']]);
  assert.ok(Date.now() - t < 2000, 'linear: a pattern took minutes here');
  // The index of what puts focus back answers as the text it is read from.
  const all = '.btn { outline: none; }\n.btn:focus-visible { box-shadow: 0 0 0 2px blue; }\n.field__in { outline: 0; }\n.field:focus-within { border-color: blue; }';
  for (const part of ['.btn { outline: none; }', '.field__in { outline: 0; }', '.other { outline: none; }']) {
    assert.deepEqual(cssFindings(part, focusIndex(all)), cssFindings(part, all));
  }
});

test('a scoped run lists only the findings about the component: its own file, or an element that carries its class', { timeout: budget(120000) }, async () => {
  const { spawnSync } = await import('node:child_process');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
  const dir = makeFixture({
    'ds-config.json': { paths: { themeCSS: 'theme.css' }, codeReading: { capture: 'off' } },
    'theme.css': ':root { --a: #fff; }',
    // The component's own file: its first element carries its class; the icon inside has no alt.
    'src/buttons/Primary.vue': '<template>\n  <button class="button-primary">\n    <img src="icon.svg">\n  </button>\n</template>\n',
    // A page that uses it, and hand-styles one: only the hand-built one is about the component.
    'src/pages/Login.vue': '<template>\n  <main>\n    <div @click="go">Go</div>\n    <button\n      class="button-primary"><svg/></button>\n  </main>\n</template>\n',
  });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--component', 'ButtonPrimary', '--only', 'accessibility'], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1', NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' }, timeout: budget(100000) });
  const out = r.stdout + r.stderr;
  assert.match(out, /src\/buttons\/Primary\.vue:3 {2}an image with no alt/, out.slice(-2500));
  assert.match(out, /src\/pages\/Login\.vue:4 {2}a button with only an icon inside/, 'a hand-built one carries the class: it is about the component');
  assert.doesNotMatch(out, /Login\.vue:3 {2}a clickable <div>/, 'the page\'s own div is the page\'s');
  assert.match(out, /… 1 finding\(s\) outside ButtonPrimary - not audited in this scoped run/);
});

test('the outline taken off for the pointer alone is left alone, and puts nothing back for the keyboard', () => {
  assert.deepEqual(kinds(cssFindings('.btn:focus { outline: 2px solid blue; }\n.btn:focus:not(:focus-visible) { outline: none; }')), []);
  assert.deepEqual(kinds(cssFindings('.btn { outline: none; }\n.btn:focus:not(:focus-visible) { box-shadow: 0 0 0 2px blue; }')), [[1, 'focus']]);
});

test('a module that holds all its code and never reads the second finger does nothing with two', () => {
  const hands = (s) => scriptFindings(s).filter((f) => f.kind === 'gesture').length;
  // A library built into the file: it asks for a second finger, and when a pinch starts, only to leave it alone.
  const leaves = "var held = (e) => e.touches && e.touches.length > 1 && (off = !0);\non(el, 'gesturestart', held);\nexport {\n  a as draw\n};\n";
  assert.equal(hands(leaves), 0);
  assert.equal(hands(leaves.replace('off = !0', 'pinch(e.touches[0], e.touches[1])')), 1, 'it reads where the second finger is');
  assert.equal(hands(leaves.replace('gesturestart', 'gesturechange')), 1, 'it follows the pinch');
  assert.equal(hands("import { zoom } from './zoom.js';\n" + leaves), 1, 'what it hands the touch to is in another file');
  assert.equal(hands(leaves.replace('length > 1', 'length === 2')), 1, 'a tap with two fingers');
});
