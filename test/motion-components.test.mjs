// how each component moves on its own, Figma's against the code's. A spinner turning (a loop), a panel, a modal or a
// toast opening and closing: the code's @keyframes and transitions, Figma's Motion keyframes, animation styles and the
// overlays its prototype opens. One Figma animates and the code does not is Claude's; one the code animates and Figma
// does not is for whoever keeps Figma; both with another duration or curve, Claude's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animationsOf, keyframesWhat, keyframesIn, codeMotions, figmaMotions, componentMotionFindings, componentMotionRows, componentTransitions, motionSpec, motionOverview } from '../lib/motion-components.mjs';
import { MOTION_CAPTURE_JS, motionCaptureScript, motionSnapshot } from '../lib/motion-parity.mjs';

const CSS = [{ file: 'theme.css', text: `:root { --modal-duration: 280ms; --modal-easing: cubic-bezier(0.22, 1, 0.36, 1); --modal-offset: 8px; }
/* The spinner; a comment with { braces } and ; never splits a rule */
.loader-spinner { width: 14px; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes modal-in { from { opacity: 0; transform: translateY(var(--modal-offset)); } to { opacity: 1; transform: translateY(0); } }
@keyframes modal-out { from { opacity: 1; } to { opacity: 0; transform: translateY(var(--modal-offset)); } }
@keyframes bg-in { from { opacity: 0; } to { opacity: 1; } }
.modal-overlay { animation: bg-in var(--modal-duration) var(--modal-easing) both; }
.modal-card { animation: modal-in var(--modal-duration) var(--modal-easing) both; }
.modal.is-closing .modal-card { animation: modal-out 160ms ease-in both; }
.drawer { transform: translateX(100%); transition: transform 300ms ease-out; }
.drawer.is-open { transform: none; }
.drawer:hover { transition: none; }
.panel--resizable { transition: width 0.18s ease; }
.panel--resizable.resizing { transition: none; }
.tabs button .tab-label { transition: width 220ms ease; }
.button { transition: background 0.15s ease; }
@media (prefers-reduced-motion: reduce) { .loader-spinner { animation: none; } }` }];

test('the code\'s animations: the shorthand and the longhands, a custom property read, what the keyframes do in words', () => {
  assert.deepEqual(animationsOf([{ prop: 'animation', value: 'spin 0.8s linear infinite' }]), [{ name: 'spin', ms: 800, delay: 0, easing: 'linear', infinite: true }]);
  assert.deepEqual(animationsOf([{ prop: 'animation-name', value: 'fade' }, { prop: 'animation-duration', value: '.2s' }, { prop: 'animation-iteration-count', value: 'infinite' }]), [{ name: 'fade', ms: 200, delay: 0, easing: 'ease', infinite: true }]);
  assert.deepEqual(animationsOf([{ prop: 'animation', value: 'none' }]), []);
  const frames = keyframesIn(CSS, (v) => v.replace('var(--modal-offset)', '8px'));
  assert.equal(keyframesWhat(frames.get('spin')), 'turns a full circle');
  assert.equal(keyframesWhat(frames.get('modal-in')), 'fades in and slides in from below');
  assert.equal(keyframesWhat(frames.get('modal-out')), 'fades out and slides out to below');
});

test('how the code moves a component: its loop, its opening, its closing, from an animation or a transition its states play', () => {
  const said = (c) => codeMotions(CSS, c).map((m) => [m.motion, m.what, m.ms, m.easing, m.selector]);
  assert.deepEqual(said('loader'), [['loop', 'turns a full circle', 800, 'linear', '.loader-spinner']], 'its spinner, a part of it; less motion is not its answer');
  assert.deepEqual(said('modal'), [
    ['open', 'fades in', 280, 'cubic-bezier(0.22, 1, 0.36, 1)', '.modal-overlay'],
    ['open', 'fades in and slides in from below', 280, 'cubic-bezier(0.22, 1, 0.36, 1)', '.modal-card'],
    ['close', 'fades out and slides out to below', 160, 'ease-in', '.modal.is-closing .modal-card'],
  ]);
  assert.deepEqual(said('drawer'), [['open', 'slides in', 300, 'ease-out', '.drawer'], ['close', 'slides out', 300, 'ease-out', '.drawer']], 'a transition the open state plays, both ways; a hover is not it');
  assert.deepEqual(said('panel'), [['open', 'widens', 180, 'ease', '.panel--resizable'], ['close', 'narrows', 180, 'ease', '.panel--resizable']], 'a side panel its script widens and narrows');
  assert.deepEqual(said('button'), [], 'a hover or a colour change is not its own motion');
  assert.deepEqual(said('tabs'), [], 'a label inside it changing its width does not open or close it');
});

const ROT = (ms, ease = { type: 'LINEAR' }) => ({ base: 0, duration: 2, op: 'SET', keyframes: [{ t: 0, v: 0, e: ease }, { t: ms / 1000, v: 360.00001, e: ease }] });
const SNAP = {
  version: 2,
  components: { pulse: [
    { from: { Frame: '1' }, to: { Frame: '2' }, trigger: 'AFTER_TIMEOUT', timeout: 0.1, type: 'SMART_ANIMATE', duration: 0.4, easing: { type: 'EASE_IN_AND_OUT' } },
    { from: { Frame: '2' }, to: { Frame: '1' }, trigger: 'AFTER_TIMEOUT', timeout: 0.1, type: 'SMART_ANIMATE', duration: 0.4, easing: { type: 'EASE_IN_AND_OUT' } },
  ] },
  motion: {
    loader: [{ layer: 'loader/Spinner', variant: null, tracks: { ROTATION: ROT(600) }, styles: [] }],
    toast: [{ layer: 'toast', variant: 'Type=Success', tracks: {}, styles: [{ styleId: 'Opacity', name: 'motion.preset_name.opacity', type: 'FIGMA', duration: 0.2, props: { type: 'fadeIn', easing: { type: 'EASE_OUT' } } }] }],
  },
  overlays: [{ component: 'drawer', frame: 'Settings drawer', from: 'buttonPrimary', trigger: 'ON_CLICK', navigation: 'OVERLAY', transition: { type: 'MOVE_IN', direction: 'LEFT', duration: 0.3, easing: { type: 'EASE_OUT' } } }],
};

test('Figma\'s motion for a component: a Rotation track, an animation style, an overlay opened and played backwards, variants in a loop', () => {
  assert.deepEqual(figmaMotions(SNAP, 'loader').map((m) => [m.motion, m.what, m.ms, m.easing]), [['loop', 'turns a full circle', 600, 'linear']]);
  assert.deepEqual(figmaMotions(SNAP, 'toast').map((m) => [m.motion, m.what, m.ms, m.easing]), [['open', 'fade in', 200, 'ease-out']]);
  assert.deepEqual(figmaMotions(SNAP, 'drawer').map((m) => [m.motion, m.what, m.ms, m.easing, !!m.reversed]), [['open', 'slides in moving left', 300, 'ease-out', false], ['close', 'slides out moving back right', 300, 'ease-out', true]]);
  assert.deepEqual(figmaMotions(SNAP, 'pulse').map((m) => [m.motion, m.what, m.ms, m.easing]), [['loop', 'repeats its 2 variants', 1000, 'ease-in-out']], 'one round: each delay and each transition');
});

test('each component\'s own motion, Figma\'s against the code\'s, and who acts on each', () => {
  const classFor = (n) => `.${n}`;
  const found = componentMotionFindings(SNAP, CSS, classFor, ['modal', 'panel']);
  assert.deepEqual(found.map((f) => [f.component, f.motion, f.kind]), [
    ['loader', 'loop', 'duration'],
    ['toast', 'open', 'none'],
    ['pulse', 'loop', 'none'],
    ['modal', 'open', 'figma-none'],
    ['modal', 'close', 'figma-none'],
    ['panel', 'open', 'figma-none'],
    ['panel', 'close', 'figma-none'],
  ]);
  assert.match(found[0].message, /^loader turns a full circle, repeating: the code takes 800ms \(\.loader-spinner, theme\.css:3\), Figma 600ms$/);
  assert.match(found[1].message, /^toast opens: Figma animates it \(fade in, 200ms, ease-out, its animation style Opacity\); the code opens it at once$/);
  assert.match(found[3].message, /^modal opens: the code animates it \(fades in and slides in from below, 280ms, cubic-bezier\(0\.22, 1, 0\.36, 1\), \.modal-card, theme\.css:9\); Figma has no motion for it$/, 'the card, not the backdrop behind it');
  assert.ok(!found.some((f) => f.component === 'drawer'), 'the drawer opens and closes as Figma has it, closing as its opening played backwards');
  // Before Figma's Motion is read (a capture from before), the code's motion is not said to be missing in Figma.
  assert.deepEqual(componentMotionFindings({ components: {} }, CSS, classFor, ['modal']), []);
  const rows = componentMotionRows({ components: {} }, CSS, classFor, ['loader', 'button']);
  assert.deepEqual(rows.map((r) => [r.component, r.motion, r.status]), [['loader', 'loop', 'unread']]);
});

test('everything that moves in a component, in one list: when it plays, the part, the code\'s timing and rule, Figma\'s and where, less motion', () => {
  const css = [{ file: 'theme.css', text: `:root { --fast: 100ms; }
.list { color: #000; transition: color var(--fast) ease; }
.list::before { transition: background 100ms ease; }
.list:hover { color: red; } .list:hover::before { background: #eee; } .list:focus-visible { color: blue; }
.modal-overlay { animation: bg-in 280ms ease-out both; } .modal-card { animation: modal-in 280ms ease-out both; }
.modal.is-closing .modal-card { animation: modal-out 160ms ease-in both; }
@keyframes bg-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes modal-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes modal-out { from { opacity: 1; } to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .modal-card, .modal-overlay { animation: none; } }` }];
  assert.deepEqual(componentTransitions(css, 'list').map((t) => [t.selector, t.prop, t.ms, t.vars.join(), t.calm, t.at]), [['.list', 'color', 100, '--fast', false, 'theme.css:2'], ['.list::before', 'background', 100, '', false, 'theme.css:3']]);
  const snap = { version: 2, components: { list: [{ from: { State: 'Default' }, to: { State: 'Hover' }, trigger: 'ON_HOVER', type: 'SMART_ANIMATE', duration: 0.3, easing: { type: 'EASE_OUT' } }] }, motion: {}, overlays: [] };
  const said = (cls, name) => motionSpec(snap, css, cls, name).map((r) => [r.when, r.what, r.part, r.code && `${r.code.ms} ${r.code.easing}`, r.figma && `${r.figma.ms} ${r.figma.easing} ${r.figma.from}`, r.code && r.code.calm, r.status]);
  assert.deepEqual(said('list', 'list'), [
    ['On hover and focus', 'color changes', '.list', '100 ease', '300 ease-out its prototype, State Default to Hover', false, 'differs'],
    ['On hover', 'background changes', '.list::before', '100 ease', '300 ease-out its prototype, State Default to Hover', false, 'differs'],
  ], 'each part that plays on hover against the transition Figma\'s prototype gives it');
  assert.deepEqual(said('modal', 'modal'), [
    ['Opens', 'fades in and slides in from below', '.modal-card', '280 ease-out', null, true, 'figma-none'],
    ['Opens', 'fades in', '.modal-overlay', '280 ease-out', null, true, 'figma-none'],
    ['Closes', 'fades out', '.modal.is-closing .modal-card', '160 ease-in', null, false, 'figma-none'],
  ], 'the card and its backdrop, each; stopped for less motion where a reduced-motion rule says so');
  assert.deepEqual(motionSpec(null, css, 'list', 'list').map((r) => r.status), ['unread', 'unread'], 'before Figma is read');
});

test('the system\'s motion as its fundamentals: each timing from the fastest, what it is for, who uses it, and what the system could do', () => {
  const m = (component, when, what, part, ms, easing, vars = [], status = 'figma-none') => ({ component, when, what, part, code: { ms, easing, delay: 0, vars, at: 'theme.css:1', calm: true }, figma: null, status });
  const moves = [
    m('loader', 'Repeats', 'turns a full circle', '.loader-spinner', 800, 'linear'),
    m('toast', 'Repeats', 'turns a full circle', '.toast-spinner', 800, 'linear'),
    m('modal', 'Opens', 'fades in', '.modal-card', 280, 'cubic-bezier(0.22, 1, 0.36, 1)', ['--modal-duration']),
    m('toast', 'Opens', 'fades in', '.toast', 220, 'cubic-bezier(0.16,0.84,0.44,1)'),
    { component: 'list', when: 'On hover and focus', what: 'color changes', part: '.list', code: { ms: 100, easing: 'ease', delay: 0, vars: [], calm: false }, figma: { ms: 300, easing: 'ease-out', from: 'its prototype' }, status: 'differs' },
  ];
  const rows = motionOverview(moves, { durations: [{ var: '--modal-duration', figma: 'motion/modal', ms: 280 }, { var: '--slow', figma: null, ms: 400 }], easings: [] });
  assert.deepEqual(rows.map((r) => [r.ms, r.purposes.join(), r.uses.map((u) => u.component).join(), r.figma, r.shared, r.values, r.alsoTimed.map((a) => a.purpose + a.timings).join(), !!r.unused]), [
    [100, 'On hover', 'list', 'differs', 1, true, '', false],
    [220, 'Opens', 'toast', 'none', 1, true, 'Opens2', false],
    [280, 'Opens', 'modal', 'none', 1, false, 'Opens2', false],
    [400, '', '', 'none', 0, false, '', true],
    [800, 'Repeats', 'loader,toast', 'none', 2, true, '', false],
  ]);
  assert.deepEqual(rows[2].vars, [{ var: '--modal-duration', figma: 'motion/modal' }], 'its variable with its Figma name');
});

test('the capture reads every page, Motion keyframes and overlays too, and changes nothing; the snapshot keeps them', () => {
  assert.match(motionCaptureScript(), /^const PAGE_IDS = null;/m);
  assert.match(motionCaptureScript('1-439'), /^const PAGE_IDS = \["1:439"\];/m);
  assert.match(MOTION_CAPTURE_JS, /n\.animations/);
  assert.match(MOTION_CAPTURE_JS, /a\.navigation === 'OVERLAY'/);
  assert.doesNotMatch(MOTION_CAPTURE_JS, /\.(remove|resize|setProperties|appendChild|applyAnimationStyle|applyManualKeyframeTrack)\(|\.reactions\s*=|loadAllPagesAsync/, 'read only');
  const snap = motionSnapshot(JSON.stringify(SNAP));
  assert.deepEqual([snap.version, Object.keys(snap.motion), snap.overlays.length], [2, ['loader', 'toast'], 1]);
  assert.equal(motionSnapshot(JSON.stringify({ components: {} })).motion, undefined, 'an older capture stays as it was');
});

test('a Vue component\'s scoped rules are its own by their mark: a loader with no class of its name keeps its loop, and another component\'s class prefix never takes it', () => {
  const css = `.loader-wrapper .circles:nth-of-type(1)[data-v-dfd388cb] { animation: spin 1840ms cubic-bezier(0.7, -0.4, 0.4, 1.4) infinite; }
.login-loader-wrapper .text-wrapper[data-v-0a67d2d6] { animation: rise 2600ms ease-out; }
@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
  const sources = [{ file: 'loaders.css', text: css }];
  const known = new Set(['dfd388cb', '0a67d2d6']);
  const loader = componentTransitions(sources, 'loaderSpin', { scope: { own: 'dfd388cb', known } });
  assert.deepEqual(loader.map((t) => [t.via, t.ms, t.infinite]), [['animation', 1840, true]]);
  assert.equal(codeMotions(sources, 'loaderSpin', { scope: 'dfd388cb' })[0]?.motion, 'loop');
  // The line the animation or the transition is written on, not the rule's first (found on a real file).
  const LONG = [{ file: 'theme.css', text: '@keyframes spin { to { transform: rotate(360deg); } }\n.spinner {\n  width: 16px;\n  animation: spin 0.8s linear infinite;\n}\n.drawer {\n  width: 240px;\n  transition: width 0.2s ease;\n}\n' }];
  assert.equal(codeMotions(LONG, 'spinner')[0]?.line, 4);
  assert.equal(codeMotions(LONG, 'drawer')[0]?.line, 8);
  assert.deepEqual(componentTransitions(sources, 'text', { scope: { own: null, known } }), [], 'the text component, its own mark unknown, leaves the loader\'s .text-wrapper alone');
  assert.equal(componentTransitions(sources, 'text').length, 1, 'with no marks known, the classes still decide');
});

// A large system's motion page took minutes: each of its components read every selector of every sheet again. What a
// selector says is read once, however many components ask it, and the answers are each component's own.
test('each selector is read once, however many components ask whether it is theirs', () => {
  const names = Array.from({ length: 60 }, (_, i) => `acme-part${i}`);
  const text = names.map((n, i) => `.${n}{transition:opacity ${100 + i}ms}.${n}:hover{opacity:.5}.${n}.is-open{opacity:1}.${n}__icon{animation:spin 1s infinite}`).join('') + '@keyframes spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.acme-part3{transition:none}}';
  const asked = (some) => {
    // A sheet of its own each time: one already read is kept by its text.
    const sheets = [{ file: 'parts.css', text: `${text}.asked-by-${some.length}{color:red}` }], real = String.prototype.matchAll;
    let read = 0;
    String.prototype.matchAll = function (re) { if (String(re.source).includes('data-v-')) read++; return real.call(this, re); };
    try { return { rows: some.map((n) => [motionSpec(null, sheets, n, n), componentMotionRows(null, sheets, () => n, [n])]), read: () => read }; } finally { String.prototype.matchAll = real; }
  };
  const few = asked(names.slice(0, 2)), all = asked(names);
  assert.ok(few.read() > 0, 'the selectors are read');
  assert.equal(all.read(), few.read(), 'sixty components read them no more often than two');
  assert.deepEqual(all.rows.slice(0, 2), few.rows, 'and each has the same answer whoever else is asked');
  assert.deepEqual(all.rows.map(([rows]) => rows.find((r) => r.when === 'Opens' || r.when === 'On hover').code.ms), names.map((_, i) => 100 + i), 'its own timing, never another\'s');
  assert.equal(all.rows[3][0].find((r) => r.code.ms === 103).code.calm, true);
  assert.equal(all.rows[4][0].find((r) => r.code.ms === 104).code.calm, false);
});
